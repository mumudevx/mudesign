import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { isolate, FIXTURES } from './helpers.mjs';
import { hasDep } from '../src/deps.mjs';

const ING = path.join(FIXTURES, 'ingest');
const { ingestMarkdown, ingestPdf, ingestUrl, ingestExample, ingestSite } = await import('../src/ingest.mjs');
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
