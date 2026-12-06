// Environment report: what works now, what is missing, and what to run to fix it.

import fs from 'node:fs';
import path from 'node:path';
import { SCOPES, scopeRoot, mudesignHome, browsersDir, PLUGIN_ROOT } from './paths.mjs';
import { readConfig } from './config.mjs';
import { resolveDep, depsDirs } from './deps.mjs';
import { MODELS, modelSpec, modelFilesPresent } from './embed.mjs';
import { readIndex } from './store.mjs';
import { indexDirFor, indexIsStale } from './indexer.mjs';

export const OPTIONAL_DEPS = {
  '@huggingface/transformers': 'semantic search (embeddings)',
  unpdf: 'PDF ingest',
  '@mozilla/readability': 'URL ingest',
  linkedom: 'URL ingest',
  turndown: 'URL ingest',
  playwright: 'screenshots and live-site references',
};

export async function browserStatus() {
  const pw = resolveDep('playwright');
  if (!pw) return { installed: false, reason: 'playwright package not installed' };
  if (fs.existsSync(browsersDir())) process.env.PLAYWRIGHT_BROWSERS_PATH ||= browsersDir();
  try {
    const { pathToFileURL } = await import('node:url');
    const mod = await import(pathToFileURL(pw.file).href);
    const chromium = mod.chromium || mod.default?.chromium;
    // Headless screenshots use the headless shell build, so the only reliable check is a launch.
    const browser = await chromium.launch({ headless: true, timeout: 15000 });
    const version = browser.version();
    await browser.close();
    return { installed: true, version, browsersPath: process.env.PLAYWRIGHT_BROWSERS_PATH || 'default' };
  } catch (err) {
    return { installed: false, reason: err.message };
  }
}

export async function doctor(opts = {}) {
  const cfg = readConfig();
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  const deps = Object.fromEntries(
    Object.entries(OPTIONAL_DEPS).map(([name, feature]) => {
      const r = resolveDep(name);
      return [name, { feature, installed: Boolean(r), version: r?.version }];
    })
  );
  const spec = modelSpec(opts.model);
  const models = Object.fromEntries(Object.values(MODELS).map((m) => [m.key, { id: m.id, dims: m.dims, installed: modelFilesPresent(m), approxDownloadMB: m.approxDownloadMB }]));
  const semantic = deps['@huggingface/transformers'].installed && models[spec.key].installed;
  const scopes = {};
  for (const s of SCOPES) {
    const root = scopeRoot(s, opts);
    if (!fs.existsSync(root)) {
      scopes[s] = { root, exists: false };
      continue;
    }
    const dir = indexDirFor(s, opts, semantic ? spec.key : null);
    const idx = readIndex(dir);
    scopes[s] = {
      root,
      exists: true,
      indexDir: dir,
      indexed: Boolean(idx),
      docs: idx ? Object.keys(idx.manifest.docs || {}).length : 0,
      chunks: idx ? idx.chunks.length : 0,
      indexModel: idx?.manifest.model?.key || null,
      stale: indexIsStale(s, opts, semantic ? spec.key : null),
    };
  }
  const browser = await browserStatus();
  const problems = [];
  if (nodeMajor < 20) problems.push(`Node ${process.versions.node} is too old; mudesign needs Node 20.10 or newer.`);
  const missing = Object.entries(deps).filter(([, d]) => !d.installed).map(([n]) => n);
  if (missing.length) problems.push(`Engine dependencies missing: ${missing.join(', ')}. Run /mudesign:setup.`);
  if (!models[spec.key].installed) problems.push(`Embedding model "${spec.key}" is not downloaded; search runs in keyword-only mode. Run /mudesign:setup.`);
  if (!browser.installed) problems.push('Chromium for screenshots is not installed. Run /mudesign:setup.');
  return {
    ok: problems.length === 0,
    node: process.versions.node,
    pluginRoot: PLUGIN_ROOT,
    home: mudesignHome(),
    config: cfg,
    depsSearchPath: depsDirs(),
    deps,
    model: spec.key,
    models,
    searchMode: semantic ? 'hybrid' : 'keyword',
    browser,
    scopes,
    problems,
  };
}

export function formatDoctor(r) {
  const yes = (b) => (b ? 'yes' : 'no');
  const lines = [];
  lines.push(`mudesign doctor — ${r.ok ? 'all good' : `${r.problems.length} problem(s)`}`);
  lines.push(`  node ${r.node}   home ${r.home}`);
  lines.push(`  search mode: ${r.searchMode} (model: ${r.model})`);
  lines.push('  dependencies:');
  for (const [n, d] of Object.entries(r.deps)) lines.push(`    ${d.installed ? 'ok ' : '-- '} ${n}${d.version ? '@' + d.version : ''}  (${d.feature})`);
  lines.push('  models:');
  for (const [k, m] of Object.entries(r.models)) lines.push(`    ${m.installed ? 'ok ' : '-- '} ${k}  ${m.id}  ~${m.approxDownloadMB} MB`);
  lines.push(`  chromium: ${yes(r.browser.installed)}${r.browser.reason ? ' (' + r.browser.reason + ')' : ''}`);
  lines.push('  library scopes:');
  for (const [s, info] of Object.entries(r.scopes)) {
    if (!info.exists) lines.push(`    ${s.padEnd(8)} (none) ${info.root}`);
    else lines.push(`    ${s.padEnd(8)} docs ${info.docs}, chunks ${info.chunks}, vectors ${info.indexModel || 'none'}${info.stale ? ', STALE' : ''}  ${info.root}`);
  }
  if (r.problems.length) {
    lines.push('  problems:');
    for (const p of r.problems) lines.push(`    - ${p}`);
  }
  return lines.join('\n');
}

export function rel(p) {
  return path.relative(process.cwd(), p) || '.';
}
