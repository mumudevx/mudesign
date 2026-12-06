import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tempDir } from './helpers.mjs';
import { hasDep } from '../src/deps.mjs';

let browserOk = false;
if (hasDep('playwright')) {
  const { browserStatus } = await import('../src/doctor.mjs');
  browserOk = (await browserStatus()).installed;
}
const { shot } = await import('../src/shot.mjs');

test('shot captures three viewports from a folder and flags horizontal overflow', { skip: !browserOk && 'Chromium not installed' }, async () => {
  const site = tempDir();
  fs.writeFileSync(
    path.join(site, 'index.html'),
    `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;font:16px system-ui}.wide{width:900px;height:40px;background:#c33}</style></head>
     <body><h1>Hello</h1><div class="wide"></div><script>console.error('boom')</script></body></html>`
  );
  const out = path.join(site, 'shots');
  const r = await shot(site, { out, name: 'home' });
  assert.deepEqual(r.shots.map((s) => s.viewport), ['mobile', 'tablet', 'desktop']);
  for (const s of r.shots) assert.ok(fs.statSync(s.file).size > 1000, s.file);
  assert.equal(r.shots.find((s) => s.viewport === 'mobile').overflowX, true);
  assert.equal(r.shots.find((s) => s.viewport === 'desktop').overflowX, false);
  assert.ok(r.consoleErrors.some((e) => e.includes('boom')));
  // Full-page shots include overflowing content, so the mobile PNG is wider than 390 * 2;
  // the desktop one is exactly the viewport width at scale 1.
  assert.equal(fs.readFileSync(r.shots[0].file).readUInt32BE(16), 1800);
  assert.equal(fs.readFileSync(r.shots[2].file).readUInt32BE(16), 1440);
});

test('shot accepts a single html file and a custom viewport', { skip: !browserOk && 'Chromium not installed' }, async () => {
  const dir = tempDir();
  const file = path.join(dir, 'page.html');
  fs.writeFileSync(file, '<!doctype html><title>x</title><p>One file</p>');
  const r = await shot(file, { out: dir, viewports: '1000x600', full: 'false' });
  assert.equal(r.shots[0].file, path.join(dir, 'page-1000x600.png'));
  assert.equal(fs.readFileSync(r.shots[0].file).readUInt32BE(20), 600);
});
