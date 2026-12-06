// Heavy installs, each run only after the user agreed to the sizes `setup plan` shows.
//
//   setup plan                      what is installed, what is missing, download sizes
//   setup deps --deps-dir <dir>     npm packages into a persistent dir (outside the plugin folder)
//   setup model [--model <key>]     download the embedding model to ~/.mudesign/models
//   setup browser                   Playwright's headless Chromium into ~/.mudesign/browsers
//   setup verify                    rebuild indexes and run a test search

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ENGINE_ROOT, browsersDir, ensureDir, SCOPES, scopeRoot } from './paths.mjs';
import { writeConfig } from './config.mjs';
import { resolveDep } from './deps.mjs';
import { MODELS, modelSpec, modelFilesPresent, ensureModel } from './embed.mjs';
import { doctor } from './doctor.mjs';
import { buildIndex } from './indexer.mjs';
import { search } from './search.mjs';

// Measured on macOS arm64 with the pinned versions (see docs/verified-facts.md).
export const SIZES = {
  deps: { label: 'Engine npm packages (transformers + ONNX runtime, PDF, readability, Playwright library)', approxMB: 510 },
  browser: { label: 'Playwright headless Chromium', approxMB: 210 },
};

export async function setupPlan(opts = {}) {
  const d = await doctor(opts);
  const spec = modelSpec(opts.model);
  const depsMissing = Object.entries(d.deps).filter(([, x]) => !x.installed).map(([n]) => n);
  const items = [
    { step: 'deps', needed: depsMissing.length > 0, ...SIZES.deps, missing: depsMissing },
    { step: 'model', needed: !modelFilesPresent(spec), label: `Embedding model ${spec.key} (${spec.id}, ${spec.dtype})`, approxMB: spec.approxDownloadMB },
    { step: 'browser', needed: !d.browser.installed, ...SIZES.browser },
  ];
  return {
    items,
    totalNeededMB: items.filter((i) => i.needed).reduce((s, i) => s + i.approxMB, 0),
    alternatives: Object.values(MODELS).map((m) => ({ key: m.key, id: m.id, approxMB: m.approxDownloadMB, dims: m.dims })),
    doctor: d,
  };
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: opts.quiet ? 'pipe' : 'inherit', encoding: 'utf8', ...opts });
  if (r.status !== 0) {
    const msg = r.stderr || r.stdout || `exit code ${r.status}`;
    throw new Error(`${cmd} ${args.join(' ')} failed: ${String(msg).slice(-2000)}`);
  }
  return r;
}

export async function setupDeps(opts = {}) {
  const target = opts.depsDir || opts['deps-dir'];
  if (!target) throw new Error('setup deps needs --deps-dir <dir> (the plugin passes its persistent data dir)');
  const dir = ensureDir(path.resolve(target));
  for (const f of ['package.json', 'package-lock.json']) {
    const src = path.join(ENGINE_ROOT, f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dir, f));
  }
  const hasLock = fs.existsSync(path.join(dir, 'package-lock.json'));
  // --ignore-scripts: none of the pinned packages need install scripts on supported platforms.
  const args = [hasLock ? 'ci' : 'install', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error'];
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  run(npm, args, { cwd: dir, quiet: opts.quiet });
  writeConfig({ depsDir: dir });
  return { depsDir: dir, installed: Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).dependencies) };
}

export async function setupModel(opts = {}) {
  const spec = modelSpec(opts.model);
  const r = await ensureModel(spec.key);
  writeConfig({ model: spec.key });
  return r;
}

export async function setupBrowser(opts = {}) {
  const pw = resolveDep('playwright');
  if (!pw) throw new Error('Install engine dependencies first (setup deps).');
  const cli = path.join(pw.dir, 'cli.js');
  ensureDir(browsersDir());
  run(process.execPath, [cli, 'install', '--only-shell', 'chromium'], {
    env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: browsersDir() },
    quiet: opts.quiet,
  });
  return { browsersPath: browsersDir() };
}

export async function setupVerify(opts = {}) {
  const builds = [];
  for (const s of SCOPES) {
    if (!fs.existsSync(scopeRoot(s, opts))) continue;
    const r = await buildIndex(s, opts);
    builds.push({ scope: s, docs: r.docs, chunks: r.chunks, embedded: r.embedded, mode: r.mode, errors: r.errors });
  }
  const probe = await search('accessible color contrast for buttons', { ...opts, k: 3 });
  return { builds, probe: { mode: probe.mode, top: probe.results.map((r) => `${r.scope}:${r.id}`) }, doctor: await doctor(opts) };
}
