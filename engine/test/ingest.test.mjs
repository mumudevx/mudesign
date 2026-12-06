import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { isolate, FIXTURES, makeZip, tempDir } from './helpers.mjs';
import { hasDep } from '../src/deps.mjs';

const ING = path.join(FIXTURES, 'ingest');
const { ingestMarkdown, ingestPdf, ingestEpub, ingestUrl, ingestExample, ingestSite } = await import('../src/ingest.mjs');
const { search } = await import('../src/search.mjs');
const { libraryList, libraryRemove } = await import('../src/library-cmd.mjs');
const { validateMeta } = await import('../src/meta-schema.mjs');

let browserOk = false;
if (hasDep('playwright')) {
  const { browserStatus } = await import('../src/doctor.mjs');
  browserOk = (await browserStatus()).installed;
}

let server;
let base;
before(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/article') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(path.join(ING, 'article.html')));
    } else {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('meta.json validator catches common mistakes', () => {
  assert.deepEqual(
    validateMeta({ type: 'sections', name: 'Good one', tags: { style: ['calm'] }, when_to_use: 'When it fits well.', when_not_to_use: 'When it does not fit.' }),
    []
  );
  const errs = validateMeta({ type: 'hero', name: 'x', tags: { mood: ['Calm'] }, extra: 1 });
  assert.ok(errs.some((e) => /unknown field "extra"/.test(e)));
  assert.ok(errs.some((e) => /"type" must be one of/.test(e)));
  assert.ok(errs.some((e) => /unknown tag facet "mood"/.test(e)));
  assert.ok(errs.some((e) => /missing required field "when_to_use"/.test(e)));
  assert.ok(errs.some((e) => /"name" must be/.test(e)));
});

test('ingest md into the project scope, find it, list it, remove it', async () => {
  const env = isolate();
  try {
    const r = await ingestMarkdown(path.join(ING, 'note.md'), { scope: 'project' });
    assert.equal(r.scope, 'project');
    assert.ok(r.path.startsWith(path.join(env.project, '.mudesign', 'library', 'sources')));
    const s = await search('what should an empty state say', { k: 3 });
    assert.equal(s.results[0].id, 'sources/empty-state-writing');
    assert.equal(s.results[0].scope, 'project');
    const listed = libraryList({ scope: 'project' });
    assert.deepEqual(listed.items.map((i) => i.id), ['sources/empty-state-writing']);
    await libraryRemove('sources/empty-state-writing', { scope: 'project' });
    assert.equal(libraryList({ scope: 'project' }).items.length, 0);
    const gone = await search('empty state action', { scope: 'project' });
    assert.equal(gone.results.length, 0);
  } finally {
    env.restore();
  }
});

test('ingest pdf extracts text per page into the global scope', { skip: !hasDep('unpdf') && 'unpdf not installed' }, async () => {
  const env = isolate();
  try {
    const r = await ingestPdf(path.join(ING, 'type-scale.pdf'), {});
    assert.equal(r.scope, 'global');
    assert.equal(r.pages, 2);
    assert.equal(r.title, 'Type Scale Field Notes');
    const text = fs.readFileSync(r.path, 'utf8');
    assert.match(text, /## Page 2/);
    assert.match(text, /45 and 75 characters/);
    const s = await search('modular type scale ratio', { k: 3 });
    assert.equal(s.results[0].id, 'sources/type-scale-field-notes');
  } finally {
    env.restore();
  }
});

function epubFiles({ drm = false } = {}) {
  const xhtml = (body) =>
    `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title/></head><body>${body}</body></html>`;
  const files = [
    { name: 'mimetype', data: 'application/epub+zip', store: true },
    {
      name: 'META-INF/container.xml',
      data: '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    },
    {
      name: 'OEBPS/book.opf',
      data: `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Grids &amp; Rhythm</dc:title><dc:creator>Deniz Arı</dc:creator><dc:language>en</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c2" href="text/ch%202.xhtml" media-type="application/xhtml+xml"/><item id="c1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/><item id="img" href="img/a.png" media-type="image/png"/></manifest><spine><itemref idref="nav"/><itemref idref="c1"/><itemref idref="c2"/></spine></package>`,
    },
    { name: 'OEBPS/nav.xhtml', data: xhtml('<nav><ol><li><a href="text/ch1.xhtml">Table of contents entry</a></li></ol></nav>') },
    {
      name: 'OEBPS/text/ch1.xhtml',
      data: xhtml('<h1>Baseline grids</h1><p>A baseline grid aligns every line of text to a shared vertical rhythm of four or eight pixels.</p><img src="../img/a.png" alt="diagram"/><h2>Choosing the unit</h2><p>Pick the unit from the body line height, see <a href="ch%202.xhtml">the next chapter</a>.</p>'),
    },
    {
      name: 'OEBPS/text/ch 2.xhtml',
      data: xhtml('<h1>Column gutters</h1><p>Gutters wider than the line height separate columns; İstanbul&#8217;s signage uses narrow ones.</p>'),
    },
  ];
  if (drm) {
    files.push({
      name: 'META-INF/encryption.xml',
      data: '<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><EncryptedData xmlns="http://www.w3.org/2001/04/xmlenc#"><EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/></EncryptedData></encryption>',
    });
  }
  return files;
}

test('ingest epub keeps chapter structure and reading order', { skip: !hasDep('turndown') && 'turndown not installed' }, async () => {
  const env = isolate();
  try {
    const file = path.join(tempDir(), 'grids.epub');
    fs.writeFileSync(file, makeZip(epubFiles()));
    const r = await ingestEpub(file, { topics: 'grid,layout' });
    assert.equal(r.title, 'Grids & Rhythm');
    assert.equal(r.author, 'Deniz Arı');
    assert.equal(r.chapters, 2);
    const text = fs.readFileSync(r.path, 'utf8');
    assert.match(text, /^# Grids & Rhythm$/m);
    // Chapter headings are pushed one level down, in spine order (not manifest order).
    assert.ok(text.indexOf('## Baseline grids') < text.indexOf('## Column gutters'));
    assert.match(text, /### Choosing the unit/);
    assert.match(text, /İstanbul’s signage/);
    assert.match(text, /see the next chapter\./);
    assert.doesNotMatch(text, /Table of contents entry/);
    assert.doesNotMatch(text, /a\.png|diagram/);
    const s = await search('baseline grid vertical rhythm', { k: 3 });
    assert.equal(s.results[0].id, 'sources/grids-rhythm');
  } finally {
    env.restore();
  }
});

test('ingest epub refuses DRM-protected and non-EPUB files with a clear message', async () => {
  const env = isolate();
  try {
    const dir = tempDir();
    const drm = path.join(dir, 'locked.epub');
    fs.writeFileSync(drm, makeZip(epubFiles({ drm: true })));
    await assert.rejects(() => ingestEpub(drm, {}), /DRM-protected/);
    const notZip = path.join(dir, 'fake.epub');
    fs.writeFileSync(notZip, 'plain text, not an archive at all');
    await assert.rejects(() => ingestEpub(notZip, {}), /Not a zip archive/);
  } finally {
    env.restore();
  }
});

test('noise in extracted sources is kept out of the index; hand-written notes are not filtered', async () => {
  const env = isolate();
  try {
    const dir = path.join(env.home, 'library', 'sources');
    fs.mkdirSync(dir, { recursive: true });
    const specimen = 'aa bb cc AAHHabcdefghijklmnopqrstuvwxyz abcdefghijklmnopqrstuvwxyz 1234567890 1234567890 ABCDEFGHIJKLMN';
    const prose = 'Old-style figures sit comfortably inside running text because they share the rhythm of the lowercase letters around them.';
    fs.writeFileSync(path.join(dir, 'book.md'), `---\ntitle: Figures Book\nkind: pdf\n---\n\n# Figures Book\n\n## Page 1\n\n${prose}\n\n41\n\n## Page 2\n\n${specimen}\n`);
    fs.writeFileSync(path.join(dir, 'note.md'), `---\ntitle: Specimen Note\nkind: markdown\n---\n\n# Specimen Note\n\n${specimen}\n`);
    const { buildIndex, indexIsStale } = await import('../src/indexer.mjs');
    const { readIndex } = await import('../src/store.mjs');
    const r = await buildIndex('global', { keywordOnly: true });
    assert.equal(r.skipped, 1);
    const texts = r.index.chunks.map((c) => `${c.doc}: ${c.text}`);
    assert.ok(texts.some((t) => t.startsWith('sources/book: Old-style figures')));
    assert.ok(!texts.some((t) => t.startsWith('sources/book:') && t.includes('AAHH')));
    assert.ok(!texts.some((t) => /\n41(\n|$)/.test(t)));
    assert.ok(texts.some((t) => t.startsWith('sources/note:') && t.includes('AAHH')));
    // An index written before the filter existed is treated as stale and rebuilt.
    const manifestFile = path.join(r.dir, 'manifest.json');
    const m = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
    assert.equal(indexIsStale('global', {}, null), false);
    delete m.noiseFilter;
    fs.writeFileSync(manifestFile, JSON.stringify(m));
    assert.equal(indexIsStale('global', {}, null), true);
    assert.equal(readIndex(r.dir).manifest.noiseFilter, undefined);
    const again = await buildIndex('global', { keywordOnly: true });
    assert.equal(again.changed, true);
    assert.equal(again.skipped, 1);
  } finally {
    env.restore();
  }
});

test('ingest url extracts the readable article as markdown', { skip: !hasDep('@mozilla/readability') && 'readability not installed' }, async () => {
  const env = isolate();
  try {
    const r = await ingestUrl(`${base}/article`, { topics: 'accessibility,focus' });
    const text = fs.readFileSync(r.path, 'utf8');
    assert.match(text, /^---\ntitle: Designing focus rings that people notice/);
    assert.match(text, /## Contrast for the ring/);
    assert.match(text, /`:focus-visible`/);
    assert.doesNotMatch(text, /Footer text/);
    const s = await search('focus ring thickness offset', { k: 3 });
    assert.equal(s.results[0].id, 'sources/designing-focus-rings-that-people-notice');
  } finally {
    env.restore();
  }
});

test('ingest example validates meta.json and copies code + screenshot', async () => {
  const env = isolate();
  try {
    const src = path.join(env.base, 'my-example');
    fs.mkdirSync(src);
    fs.writeFileSync(path.join(src, 'example.html'), '<!doctype html><title>Pricing</title><h1>Pricing table</h1>');
    fs.writeFileSync(path.join(src, 'screenshot.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    fs.writeFileSync(path.join(src, 'meta.json'), JSON.stringify({ type: 'sections', name: 'Three tier pricing', tags: { industry: ['saas'] }, when_to_use: 'Pricing pages with up to three plans.', when_not_to_use: 'Usage-based pricing with calculators.' }));
    const r = await ingestExample(src, {});
    assert.ok(fs.existsSync(path.join(r.path, 'example.html')));
    assert.ok(fs.existsSync(path.join(r.path, 'screenshot.png')));
    const s = await search('pricing plans', { type: 'sections', tags: 'saas' });
    assert.equal(s.results[0].id, 'examples/sections/three-tier-pricing');
    // invalid meta is rejected with the reasons
    fs.writeFileSync(path.join(src, 'meta.json'), JSON.stringify({ type: 'sections', name: 'No tags' }));
    await assert.rejects(ingestExample(src, { id: 'other' }), /meta.json is invalid[\s\S]*when_to_use/);
  } finally {
    env.restore();
  }
});

test('ingest site records screenshots and measured style facts, no copied text', { skip: !browserOk && 'Chromium not installed' }, async () => {
  const env = isolate();
  try {
    const r = await ingestSite(`${base}/article`, { title: 'Focus ring article' });
    for (const f of r.files) assert.ok(fs.existsSync(f), f);
    const facts = JSON.parse(fs.readFileSync(path.join(r.path, 'facts.json'), 'utf8'));
    assert.equal(facts.headings[0].size, '44px');
    assert.ok(facts.fonts.some((f) => f.value === 'Georgia'));
    assert.ok(facts.radii.some((x) => x.value === '999px'));
    const note = fs.readFileSync(path.join(r.path, 'reference.md'), 'utf8');
    assert.match(note, /## Observations/);
    assert.doesNotMatch(note, /Keyboard users rely/); // body copy is not stored
    const listed = libraryList({ scope: 'global', type: 'site-reference' });
    assert.equal(listed.items[0].id, 'references/focus-ring-article');
  } finally {
    env.restore();
  }
});
