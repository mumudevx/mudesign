import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { isolate, FIXTURES, makeZip, tempDir } from './helpers.mjs';
import { hasDep } from '../src/deps.mjs';

const ING = path.join(FIXTURES, 'ingest');
const { ingestMarkdown, ingestPdf, ingestEpub, ingestUrl, ingestExample, ingestSite, ingestImage, imageSize } = await import('../src/ingest.mjs');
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
    } else if (req.url.startsWith('/gated')) {
      // A page with a counting loader, then a cover that locks scrolling until it is clicked
      // (anywhere, or only on a small button when ?stubborn=1).
      const stubborn = req.url.includes('stubborn');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html lang="en"><head><title>Main</title><style>
        html,body{margin:0;font-family:Georgia,serif} html.locked,html.locked body{overflow:hidden}
        #cover{position:fixed;inset:0;background:#f4ced3;display:grid;place-items:center;cursor:pointer;z-index:9}
        section{height:100vh;display:grid;place-items:center;font-size:80px}
        #enter{position:fixed;right:20px;bottom:20px;z-index:10}
      </style></head><body>
        <div id="cover"><p id="pct">Loading 0%</p></div>${stubborn ? '<button id="enter">Enter</button>' : ''}
        <section style="background:#fff">One</section><section style="background:#afd8fb">Two</section>
        <section style="background:#f6f6ed">Three</section><section style="background:#2b6786;color:#fff">Four</section>
        <script>
          document.documentElement.classList.add('locked');
          let n = 0; const t = setInterval(() => { n += 20; pct.textContent = n < 100 ? 'Loading ' + n + '%' : 'Click to enter'; if (n >= 100) clearInterval(t); }, 250);
          const open = () => { cover.remove(); document.documentElement.classList.remove('locked'); };
          ${stubborn ? "enter.addEventListener('click', open);" : "cover.addEventListener('click', () => { if (n >= 100) open(); });"}
        </script></body></html>`);
    } else if (req.url.startsWith('/damped')) {
      // A smooth-scroll page: wheel input moves it only a little and keeps easing, and a
      // direct jump made while it is easing is overwritten.
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html lang="en"><head><title>Damped scroll shop</title><style>
        html,body{margin:0;font-family:Georgia,serif} section{height:100vh;display:grid;place-items:center;font-size:80px}
      </style></head><body>
        <div id="banner" style="position:fixed;right:20px;bottom:20px;width:300px;padding:20px;background:#111;color:#fff">
          We use cookies to count visits. <button onclick="banner.remove()">Allow</button> <button onclick="banner.remove()">No thanks</button></div>
        <a href="#" style="position:absolute;top:20px;left:20px">Accept</a>
        <section style="background:#acd084">One</section><section style="background:#fef7e6">Two</section>
        <section style="background:#ffd372">Three</section><section style="background:#88c1f8">Four</section>
        <script>
          let target = 0, cur = 0, easing = false;
          addEventListener('wheel', (e) => { e.preventDefault(); target += Math.sign(e.deltaY) * 40; }, { passive: false });
          addEventListener('scroll', () => { if (!easing) target = cur = scrollY; });
          (function tick() {
            easing = Math.abs(target - cur) > 0.5;
            if (easing) { cur += (target - cur) * 0.05; scrollTo(0, cur); }
            requestAnimationFrame(tick);
          })();
        </script></body></html>`);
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

/** A PNG header with the given size; `seed` makes the bytes (and so the hash) differ. */
function fakePng(width, height, seed = 0) {
  const b = Buffer.alloc(40, seed);
  b.writeUInt32BE(0x89504e47, 0);
  b.writeUInt32BE(0x0d0a1a0a, 4);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}

test('image sizes are read from PNG, GIF and JPEG headers', () => {
  assert.deepEqual(imageSize(fakePng(1440, 900)), { width: 1440, height: 900 });
  const gif = Buffer.alloc(12);
  gif.write('GIF89a', 0, 'ascii');
  gif.writeUInt16LE(320, 6);
  gif.writeUInt16LE(200, 8);
  assert.deepEqual(imageSize(gif), { width: 320, height: 200 });
  // SOI, an APP0 segment to skip, then a baseline frame header.
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 11, 8, 0x03, 0x20, 0x05, 0x00, 3, 0, 0, 0]);
  assert.deepEqual(imageSize(jpg), { width: 1280, height: 800 });
  assert.equal(imageSize(Buffer.from('not an image at all')), null);
});

test('ingest image with a note is searchable, listed as its own type and removable', async () => {
  const env = isolate();
  try {
    const dir = tempDir();
    const img = path.join(dir, 'Pricing_table-dark.png');
    fs.writeFileSync(img, fakePng(1440, 900, 1));
    const notes = path.join(dir, 'note.md');
    fs.writeFileSync(
      notes,
      '## What it is\n\nA three-tier pricing table on a near-black background where the middle plan is lifted and outlined.\n\n## What makes it work\n\nOnly the recommended plan carries the accent colour, so the eye lands there first; prices use tabular figures and align on a shared baseline.\n\n## When to use\n\nSaaS pricing with one plan to steer people toward.\n'
    );
    const r = await ingestImage(img, { notes, element: 'pricing section', topics: 'dark,saas', scope: 'project' });
    assert.equal(r.added.length, 1);
    const item = r.added[0];
    assert.equal(item.id, 'references/pricing-table-dark');
    assert.deepEqual(item.size, { width: 1440, height: 900 });
    assert.equal(item.described, true);
    assert.ok(fs.existsSync(item.image));
    const note = fs.readFileSync(item.note, 'utf8');
    assert.match(note, /kind: image-reference/);
    assert.match(note, /topics: \[pricing section, dark, saas\]/);
    assert.match(note, /`image\.png` \(1440×900\)/);
    assert.doesNotMatch(note, /Not written yet/);
    const s = await search('recommended plan accent colour pricing', { k: 3 });
    assert.equal(s.results[0].id, 'references/pricing-table-dark');
    assert.equal(s.results[0].type, 'image-reference');
    assert.ok(s.results[0].files.some((f) => f.endsWith('image.png')));
    const byAlias = await search('pricing', { k: 3, type: 'reference' });
    assert.equal(byAlias.results[0].id, 'references/pricing-table-dark');
    assert.deepEqual(libraryList({ scope: 'project', type: 'image-reference' }).items.map((i) => i.id), ['references/pricing-table-dark']);
    // The same picture is not added twice.
    const again = await ingestImage(img, { scope: 'project' });
    assert.equal(again.added.length, 0);
    assert.equal(again.skipped[0].existing, 'references/pricing-table-dark');
    await libraryRemove('references/pricing-table-dark', { scope: 'project' });
    assert.ok(!fs.existsSync(item.path));
    await assert.rejects(() => ingestImage(img, { notes: img, scope: 'project' }), /too short/);
  } finally {
    env.restore();
  }
});

test('ingest image takes a folder, keeps subfolder names as hints and skips what it already has', async () => {
  const env = isolate();
  try {
    const dir = tempDir();
    fs.mkdirSync(path.join(dir, 'sections', 'hero'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'components'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'sections', 'hero', 'split-hero.png'), fakePng(1200, 800, 2));
    fs.writeFileSync(path.join(dir, 'components', 'split-hero.png'), fakePng(400, 300, 3));
    fs.writeFileSync(path.join(dir, 'components', 'notes.txt'), 'not an image');
    fs.writeFileSync(path.join(dir, '.hidden.png'), fakePng(1, 1, 4));
    const r = await ingestImage(dir, {});
    assert.equal(r.scope, 'global');
    assert.deepEqual(r.added.map((a) => [a.id, a.folder]), [
      ['references/split-hero', 'components'],
      ['references/split-hero-2', 'sections/hero'],
    ]);
    assert.ok(r.added.every((a) => !a.described));
    assert.match(fs.readFileSync(r.added[1].note, 'utf8'), /folder: sections\/hero/);
    assert.match(fs.readFileSync(r.added[1].note, 'utf8'), /Not written yet/);
    fs.writeFileSync(path.join(dir, 'components', 'toggle.png'), fakePng(200, 100, 5));
    const again = await ingestImage(dir, {});
    assert.deepEqual(again.added.map((a) => a.id), ['references/toggle']);
    assert.equal(again.skipped.length, 2);
    const none = await ingestImage(dir, {});
    assert.equal(none.added.length, 0);
    assert.equal(none.index, null);
    await assert.rejects(() => ingestImage(dir, { title: 'x' }), /cannot be used with a folder/);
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
    assert.equal(r.cover, null);
    assert.ok(r.frames.desktop.length >= 1 && r.frames.mobile.length >= 1);
    assert.match(note, /desktop-01\.png/);
  } finally {
    env.restore();
  }
});

test('ingest site waits out a loader, opens an entry cover and captures frames while scrolling', { skip: !browserOk && 'Chromium not installed' }, async () => {
  const env = isolate();
  try {
    const r = await ingestSite(`${base}/gated`, {});
    // The page title is "Main", which says nothing, so the host names the reference.
    assert.equal(r.title, '127.0.0.1');
    assert.match(r.cover, /opened by a click/);
    assert.equal(r.settled, true);
    assert.ok(r.frames.desktop.length >= 3, `frames: ${r.frames.desktop.length}`);
    const sizes = new Set(r.frames.desktop.map((f) => fs.readFileSync(path.join(r.path, f)).length));
    assert.ok(sizes.size >= 3, 'frames should show different parts of the page');
    const facts = JSON.parse(fs.readFileSync(path.join(r.path, 'facts.json'), 'utf8'));
    assert.match(facts.cover, /opened/);
    const locked = await ingestSite(`${base}/gated?stubborn=1`, { title: 'Stubborn cover' });
    assert.equal(locked.cover, 'locked');
    assert.match(locked.note, /--click/);
    const forced = await ingestSite(`${base}/gated?stubborn=1`, { title: 'Stubborn cover', click: '#enter', force: true });
    assert.match(forced.cover, /opened by clicking #enter/);
  } finally {
    env.restore();
  }
});

test('ingest site reaches every scroll stop on a page that damps wheel input', { skip: !browserOk && 'Chromium not installed' }, async () => {
  const env = isolate();
  try {
    const r = await ingestSite(`${base}/damped`, {});
    assert.equal(r.cover, null);
    // The cookie banner is closed with its decline button, not the page's own links.
    assert.equal(r.consent, 'No thanks');
    assert.equal(r.frames.desktop.length, 4);
    const sizes = new Set(r.frames.desktop.map((f) => fs.readFileSync(path.join(r.path, f)).length));
    assert.equal(sizes.size, 4, 'each frame should show a different section');
  } finally {
    env.restore();
  }
});
