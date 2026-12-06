import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FIXTURES, tempDir } from './helpers.mjs';
import { validateTokens, buildCss, buildTailwindTheme, buildTokensFile, cssVarName } from '../src/tokens.mjs';
import { checkContrast } from '../src/contrast.mjs';
import { parseColor, contrastRatio, toHex } from '../src/color.mjs';

const TOKENS = path.join(FIXTURES, 'tokens', 'tokens.json');
const EXPECTED = path.join(FIXTURES, 'tokens', 'expected');
const load = () => JSON.parse(fs.readFileSync(TOKENS, 'utf8'));

function snapshot(name, actual) {
  const file = path.join(EXPECTED, name);
  if (process.env.UPDATE_SNAPSHOTS || !fs.existsSync(file)) fs.writeFileSync(file, actual);
  assert.equal(actual, fs.readFileSync(file, 'utf8'), `snapshot ${name} changed; rerun with UPDATE_SNAPSHOTS=1 if intended`);
}

test('colour parsing and WCAG maths match known values', () => {
  assert.equal(contrastRatio(parseColor('#767676'), parseColor('#fff')).toFixed(2), '4.54');
  assert.equal(contrastRatio(parseColor('#000'), parseColor('white')).toFixed(0), '21');
  assert.equal(toHex(parseColor('oklch(0.6279554 0.2576833 29.2338851)')), '#ff0000');
  assert.equal(toHex(parseColor('rgb(10 20 30 / 50%)')), '#0a141e');
  assert.equal(parseColor('rgba(10, 20, 30, 0.5)').a, 0.5);
  assert.equal(toHex(parseColor('hsl(120 100% 25%)')), '#008000');
  assert.equal(toHex(parseColor({ colorSpace: 'srgb', components: [1, 0.5, 0] })), '#ff8000');
  assert.equal(parseColor('not-a-colour'), null);
});

test('fixture tokens validate and CSS variable names follow the convention', () => {
  const r = validateTokens(load());
  assert.deepEqual(r.errors, []);
  assert.equal(r.count, 35);
  assert.equal(cssVarName(['semantic', 'color', 'fg', 'default']), '--ds-color-fg');
  assert.equal(cssVarName(['component', 'button', 'radius']), '--ds-button-radius');
});

test('tokens build output matches the snapshots', () => {
  snapshot('tokens.css', buildCss(load()));
  snapshot('tokens.theme.css', buildTailwindTheme(load()));
  const out = tempDir();
  const r = buildTokensFile(TOKENS, { outDir: out });
  assert.deepEqual(r.modes, ['dark']);
  assert.ok(fs.readFileSync(path.join(out, 'tokens.css'), 'utf8').includes(':root[data-theme="dark"]'));
});

test('validation catches broken references, cycles, bad values and type mismatches', () => {
  const doc = load();
  doc.semantic.color.broken = { $value: '{primitive.color.nope.500}' };
  doc.semantic.color.loopA = { $value: '{semantic.color.loopB}' };
  doc.semantic.color.loopB = { $value: '{semantic.color.loopA}' };
  doc.semantic.radius.bad = { $value: '12' };
  doc.semantic.radius.wrongType = { $value: '{primitive.color.ink.900}' };
  doc.$extensions.mudesign.modes.dark.semantic.color.ghost = { $value: '#000' };
  const r = validateTokens(doc);
  const all = r.errors.join('\n');
  assert.match(all, /semantic\.color\.broken: broken reference \{primitive\.color\.nope\.500\}/);
  assert.match(all, /circular reference/);
  assert.match(all, /semantic\.radius\.bad: "12" is not a dimension/);
  assert.match(all, /wrongType: is dimension but references primitive\.color\.ink\.900 which is color/);
  assert.match(all, /modes\.dark: semantic\.color\.ghost does not exist/);
  assert.equal(r.valid, false);
});

test('contrast passes the fixture and catches a deliberately bad pair in dark mode', () => {
  const ok = checkContrast(load());
  assert.equal(ok.pass, true, JSON.stringify(ok.failures));
  assert.ok(ok.checks.some((c) => c.mode === 'dark'));

  const doc = load();
  // Muted text far too close to the dark surface: should fail only in dark mode.
  doc.primitive.color.ink['700'] = { $value: '#3a352e' };
  doc.$extensions.mudesign.modes.dark.semantic.color.fg.muted = { $value: '{primitive.color.ink.700}' };
  const bad = checkContrast(doc);
  assert.equal(bad.pass, false);
  const f = bad.failures.find((x) => x.fg === 'semantic.color.fg.muted' && x.bg === 'semantic.color.surface');
  assert.ok(f, JSON.stringify(bad.failures));
  assert.equal(f.mode, 'dark');
  assert.ok(f.ratio < 4.5);
  assert.ok(bad.failures.every((x) => x.mode === 'dark'));
});

test('ui pairs use the 3:1 threshold and alpha colours are composited', () => {
  const doc = load();
  doc.primitive.color.line = { $value: 'rgba(29, 26, 22, 0.35)' };
  doc.semantic.color.line = { $value: '{primitive.color.line}' };
  doc.$extensions.mudesign.contrast = [{ fg: 'semantic.color.line', bg: 'semantic.color.canvas', use: 'ui' }];
  const r = checkContrast(doc, { mode: 'light' });
  assert.equal(r.checks[0].required, 3);
  assert.equal(r.checks[0].fgHex, '#adaaa6');
});

test('tokens build writes token data and fills an HTML page between the markers', () => {
  const dir = tempDir('inline');
  const html = path.join(dir, 'index.html');
  fs.writeFileSync(html, '<style>/* mudesign:tokens:start */old/* mudesign:tokens:end */ body{}</style><script type="application/json" id="mudesign-tokens">{}</script>');
  const r = buildTokensFile(TOKENS, { outDir: dir, inline: html });
  assert.ok(r.files.some((f) => f.endsWith('tokens.data.json')));
  const data = JSON.parse(fs.readFileSync(path.join(dir, 'tokens.data.json'), 'utf8'));
  const canvas = data.tokens.find((t) => t.path === 'semantic.color.canvas');
  assert.equal(canvas.cssVar, '--ds-color-canvas');
  assert.ok(canvas.alias && canvas.alias.startsWith('primitive.color.'));
  assert.ok(data.modes.dark.length > 0 && data.contrast.length === 3);
  const out = fs.readFileSync(html, 'utf8');
  assert.ok(!out.includes('old') && out.includes('--ds-color-canvas') && out.includes(' body{}'));
  const json = out.match(/id="mudesign-tokens">([\s\S]*?)<\/script>/)[1];
  assert.equal(JSON.parse(json).tokens.length, data.tokens.length);
  // Running it twice keeps exactly one copy.
  buildTokensFile(TOKENS, { outDir: dir, inline: html });
  assert.equal(fs.readFileSync(html, 'utf8').split('mudesign:tokens:start').length, 2);
  fs.writeFileSync(html, '<p>no markers</p>');
  assert.throws(() => buildTokensFile(TOKENS, { outDir: dir, inline: html }), /markers/);
});
