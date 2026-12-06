import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { isolate, CLI } from './helpers.mjs';

function cli(env, ...args) {
  const r = spawnSync(process.execPath, [CLI, ...args, '--json'], { env: { ...process.env, ...env }, encoding: 'utf8' });
  return { status: r.status, data: JSON.parse(r.stdout || '{}'), stderr: r.stderr };
}

test('cli: doctor reports scopes and search mode as JSON', () => {
  const env = isolate();
  try {
    const r = cli(env.env, 'doctor');
    assert.equal(r.data.searchMode, 'keyword');
    assert.equal(r.data.scopes.bundled.exists, true);
    assert.ok(r.data.problems.some((p) => /keyword-only/.test(p)));
  } finally {
    env.restore();
  }
});

test('cli: search, index build and errors are machine readable', () => {
  const env = isolate();
  try {
    const s = cli(env.env, 'search', 'spacing scale base unit', '--k', '2');
    assert.equal(s.status, 0);
    assert.equal(s.data.results[0].id, 'principles/spacing-rhythm');
    const b = cli(env.env, 'index', 'build', '--scope', 'bundled');
    assert.equal(b.data.results[0].docs, 5);
    const bad = cli(env.env, 'nonsense');
    assert.equal(bad.status, 1);
    assert.match(bad.data.error, /Unknown command/);
  } finally {
    env.restore();
  }
});
