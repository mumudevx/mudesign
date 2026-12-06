import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chunkMarkdown, splitSections, noiseReason, stripPageNumbers } from '../src/chunk.mjs';
import { BM25, rrf, tokenize } from '../src/bm25.mjs';
import { readIndex, writeIndex } from '../src/store.mjs';
import { parseFrontmatter, stringifyFrontmatter } from '../src/frontmatter.mjs';
import { tempDir } from './helpers.mjs';

test('chunker keeps heading trail and ignores # inside code fences', () => {
  const md = '# Top\n\nIntro text that is long enough to keep around.\n\n## Child\n\n```sh\n# not a heading\necho hi\n```\n\nMore words after the code block here.';
  const sections = splitSections(md);
  assert.equal(sections.length, 2);
  assert.deepEqual(sections[1].trail, ['Top', 'Child']);
  const chunks = chunkMarkdown(md);
  assert.ok(chunks.some((c) => c.heading === 'Top > Child' && c.text.includes('# not a heading')));
});

test('chunker respects max size and carries overlap', () => {
  const para = (n) => `Paragraph ${n} ` + 'word '.repeat(60).trim() + '.';
  const md = '# Long\n\n' + Array.from({ length: 12 }, (_, i) => para(i)).join('\n\n');
  const chunks = chunkMarkdown(md, { maxChars: 600, overlap: 80 });
  assert.ok(chunks.length > 3);
  for (const c of chunks) assert.ok(c.text.length <= 600 + 80 + 2, `chunk too long: ${c.text.length}`);
  // The start of chunk 2 repeats the tail of chunk 1.
  const tail = chunks[0].text.slice(-40).split(' ').slice(1).join(' ');
  assert.ok(chunks[1].text.startsWith(tail.slice(0, 10)) || chunks[1].text.includes(tail.slice(0, 15)));
});

test('frontmatter round trip', () => {
  const text = stringifyFrontmatter({ title: 'A: B', topics: ['x', 'y'], n: 3 }, '# Body');
  const { data, body } = parseFrontmatter(text);
  assert.equal(data.title, 'A: B');
  assert.deepEqual(data.topics, ['x', 'y']);
  assert.equal(data.n, 3);
  assert.equal(body.trim(), '# Body');
  const block = parseFrontmatter('---\ntopics:\n  - one\n  - two\nempty:\n---\nbody');
  assert.deepEqual(block.data.topics, ['one', 'two']);
  assert.equal(block.data.empty, '');
});

test('tokenizer folds diacritics and plurals', () => {
  assert.deepEqual(tokenize('Buttons, Kontrastı!'), ['button', 'kontrasti']);
});

test('BM25 ranks the matching document first', () => {
  const bm = new BM25(['button contrast ratio', 'pastry butter dough', 'spacing scale rhythm']);
  const r = bm.search('contrast for buttons');
  assert.equal(r[0].index, 0);
  assert.equal(r.length, 1);
});

test('RRF fusion rewards items ranked well in both lists', () => {
  const fused = rrf([
    ['a', 'b', 'c'],
    ['b', 'c', 'a'],
  ]);
  assert.equal(fused[0].id, 'b');
  assert.deepEqual(fused[0].ranks, { 0: 2, 1: 1 });
});

test('store round trip keeps chunks and vectors aligned', () => {
  const dir = path.join(tempDir(), 'index');
  const chunks = [{ doc: 'a', text: 'one' }, { doc: 'b', text: 'two' }];
  const vectors = [Float32Array.from([1, 0, 0]), Float32Array.from([0, 1, 0])];
  writeIndex(dir, { manifest: { model: { key: 't', id: 't', dims: 3 }, docs: {} }, chunks, vectors });
  const back = readIndex(dir);
  assert.equal(back.chunks.length, 2);
  assert.deepEqual([...back.vectors[1]], [0, 1, 0]);
  assert.equal(fs.statSync(path.join(dir, 'vectors.bin')).size, 2 * 3 * 4);
  // keyword-only index has no vectors file
  writeIndex(dir, { manifest: { model: null, docs: {} }, chunks, vectors: null });
  assert.equal(readIndex(dir).vectors, null);
  assert.equal(fs.existsSync(path.join(dir, 'vectors.bin')), false);
});

test('noise check flags non-prose passages and leaves prose alone, in any language', () => {
  const prose = [
    'A baseline grid aligns every line of text to a shared vertical rhythm, which keeps columns level across a spread.',
    'Satır uzunluğu kırk beş ile yetmiş beş karakter arasında tutulduğunda göz bir sonraki satırın başını kolayca bulur.',
    'Use 4.5:1 for body text and 3:1 for large text or UI parts; check each pair in both the light and the dark theme.',
    'Set `font-size: clamp(1rem, 2vw, 1.25rem)` on body copy so that it grows with the viewport but never past the cap.',
  ];
  for (const t of prose) assert.equal(noiseReason(t), null, t);
  const noise = [
    'aa bb cc AAHHabcdefghijklmnopqrstuvwxyz abcdefghijklmnopqrstuvwxyz 1234567890 1234567890 ABCDEFGHIJKLMN',
    'Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz Inter Work Sans',
    '344, 346, 348 Caslon, William 255, 355 Caslon Foundry 348, 355 Caspari 226, 256, 264, 265, 335 Cassandre 348',
    'About the Author ������������������������������������������� xvii About the Reviewer ������������������������ xix',
    'Josef Albers Interaction of Color',
    'BLUE BLUE BLUE GREEN GREEN BLUE BLUE GREEN BLUE GREEN GREEN BLUE BLUE BLUE GREEN GREEN BLUE BLUE GREEN BLUE GREEN',
  ];
  for (const t of noise) assert.notEqual(noiseReason(t), null, t);
});

test('page-number lines are stripped without touching numbers inside sentences', () => {
  assert.equal(stripPageNumbers('First paragraph ends.\n\n75\nSecond has 12 columns.\n  9  \nThird.'), 'First paragraph ends.\n\nSecond has 12 columns.\nThird.');
});
