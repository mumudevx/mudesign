import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isolate, realModelsDir } from './helpers.mjs';

const { search } = await import('../src/search.mjs');
const { buildIndex } = await import('../src/indexer.mjs');
const { scanScope } = await import('../src/library.mjs');

test('scan reads every document type and validates examples', () => {
  const env = isolate();
  try {
    const { docs, errors } = scanScope(env.bundled);
    assert.deepEqual(errors, []);
    const types = docs.map((d) => d.type).sort();
    assert.deepEqual(types, ['example', 'principle', 'principle', 'source', 'stack-rule']);
    // A broken meta.json is reported, not thrown.
    const bad = path.join(env.bundled, 'examples', 'sections', 'broken');
    fs.mkdirSync(bad);
    fs.writeFileSync(path.join(bad, 'meta.json'), JSON.stringify({ type: 'pages', name: 'x' }));
    const again = scanScope(env.bundled);
    assert.equal(again.docs.length, docs.length);
    assert.match(again.errors[0], /broken\/meta.json/);
  } finally {
    env.restore();
  }
});

test('keyword-only fallback works without a model and finds the expected file in the top 3', async () => {
  const env = isolate({ withModels: false });
  try {
    const r = await search('button contrast ratio', { k: 5 });
    assert.equal(r.mode, 'keyword');
    const top3 = r.results.slice(0, 3).map((x) => x.id);
    assert.ok(top3.includes('principles/color-contrast'), `top3 was ${top3}`);
    assert.ok(!fs.existsSync(path.join(env.bundled, 'index', 'vectors.bin')));
  } finally {
    env.restore();
  }
});

test('filters by type, kind and tags', async () => {
  const env = isolate();
  try {
    const sections = await search('hero call to action', { type: 'sections' });
    assert.ok(sections.results.length >= 1);
    assert.ok(sections.results.every((x) => x.kind === 'sections'));
    assert.ok(sections.results[0].files.some((f) => f.endsWith('example.html')));
    const tagged = await search('contrast spacing pastry', { tags: 'accessibility' });
    assert.deepEqual(tagged.results.map((x) => x.id), ['principles/color-contrast']);
    const none = await search('contrast', { type: 'stack-rule' });
    assert.equal(none.results.length, 0);
  } finally {
    env.restore();
  }
});

test('project and global scopes are searched alongside bundled', async () => {
  const env = isolate();
  try {
    const projLib = path.join(env.project, '.mudesign', 'library', 'principles');
    fs.mkdirSync(projLib, { recursive: true });
    fs.writeFileSync(path.join(projLib, 'brand-voice.md'), '---\ntitle: Brand voice\n---\n\nOur brand voice is warm, plain and never shouts.');
    const r = await search('brand voice warm', {});
    assert.equal(r.results[0].scope, 'project');
    const onlyBundled = await search('brand voice warm', { scope: 'bundled' });
    assert.ok(onlyBundled.results.every((x) => x.scope === 'bundled'));
  } finally {
    env.restore();
  }
});

const models = realModelsDir();

test('hybrid search: Turkish query finds English content (needs EmbeddingGemma)', { skip: !models && 'no local EmbeddingGemma model (set MUDESIGN_TEST_MODELS)' }, async () => {
  const env = isolate({ withModels: true });
  try {
    const built = await buildIndex('bundled', {});
    assert.equal(built.mode, 'hybrid');
    assert.ok(fs.existsSync(path.join(env.bundled, 'index', 'vectors.bin')));
    const r = await search('butonlarda yazı ile arka plan arasındaki renk farkı ne kadar olmalı', { k: 3 });
    assert.equal(r.mode, 'hybrid');
    assert.equal(r.results[0].id, 'principles/color-contrast', JSON.stringify(r.results.map((x) => [x.id, x.similarity])));
    const r2 = await search('hamur işi tarifi', { k: 3 });
    assert.equal(r2.results[0].id, 'sources/pastry');

    // Incremental rebuild: touching one file re-embeds only that document.
    fs.appendFileSync(path.join(env.bundled, 'principles', 'spacing-rhythm.md'), '\nUse multiples of the base unit.\n');
    const again = await buildIndex('bundled', {});
    assert.equal(again.reused, 4);
    assert.ok(again.embedded >= 1 && again.embedded <= 2);
  } finally {
    env.restore();
  }
});
