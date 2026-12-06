// `library list | remove | validate`

import fs from 'node:fs';
import path from 'node:path';
import { SCOPES, scopeRoot } from './paths.mjs';
import { scanScope } from './library.mjs';
import { buildIndex } from './indexer.mjs';

function scopesFrom(opts) {
  return opts.scope ? String(opts.scope).split(',') : SCOPES;
}

export function libraryList(opts = {}) {
  const items = [];
  const errors = [];
  const type = opts.type ? String(opts.type).toLowerCase() : null;
  for (const scope of scopesFrom(opts)) {
    const root = scopeRoot(scope, opts);
    if (!fs.existsSync(root)) continue;
    const r = scanScope(root);
    errors.push(...r.errors.map((e) => `${scope}: ${e}`));
    for (const d of r.docs) {
      if (type && d.type !== type && d.kind !== type) continue;
      items.push({ scope, id: d.id, type: d.type, kind: d.kind || undefined, title: d.title, tags: d.tags, path: d.path });
    }
  }
  return { items, errors };
}

export async function libraryRemove(id, opts = {}) {
  if (!id) throw new Error('Usage: library remove <id> --scope global|project');
  const scope = opts.scope;
  if (!['global', 'project'].includes(scope)) throw new Error('library remove needs --scope global or --scope project (bundled items are removed from the plugin repo itself).');
  const root = scopeRoot(scope, opts);
  const { docs } = scanScope(root);
  const doc = docs.find((d) => d.id === id || d.id === id.replace(/\.md$/, ''));
  if (!doc) throw new Error(`No item "${id}" in the ${scope} library. Run \`library list --scope ${scope}\` to see ids.`);
  const target = doc.type === 'example' || doc.type === 'site-reference' ? doc.path : doc.files[0];
  if (!path.resolve(target).startsWith(path.resolve(root) + path.sep)) throw new Error('Refusing to delete outside the library folder.');
  fs.rmSync(target, { recursive: true, force: true });
  const r = await buildIndex(scope, opts);
  return { removed: { scope, id: doc.id, path: target }, index: { docs: r.docs, chunks: r.chunks, mode: r.mode } };
}

export function libraryValidate(opts = {}) {
  const report = [];
  for (const scope of scopesFrom(opts)) {
    const root = scopeRoot(scope, opts);
    if (!fs.existsSync(root)) continue;
    const r = scanScope(root);
    report.push({ scope, docs: r.docs.length, errors: r.errors });
  }
  return { valid: report.every((r) => r.errors.length === 0), scopes: report };
}

export async function libraryCommand(sub, rest, opts) {
  switch (sub) {
    case 'list':
    case undefined:
      return libraryList(opts);
    case 'remove':
      return libraryRemove(rest[0], opts);
    case 'validate': {
      const r = libraryValidate(opts);
      if (!r.valid) process.exitCode = 1;
      return r;
    }
    default:
      throw new Error('library needs one of: list, remove, validate');
  }
}

export function formatLibrary(sub) {
  return (d) => {
    if (sub === 'remove') return `Removed ${d.removed.id} from the ${d.removed.scope} library (${d.removed.path}). Index now has ${d.index.docs} docs.`;
    if (sub === 'validate') return d.scopes.map((s) => `${s.scope}: ${s.docs} docs, ${s.errors.length ? s.errors.length + ' error(s):\n  - ' + s.errors.join('\n  - ') : 'ok'}`).join('\n');
    const lines = [];
    let last = null;
    for (const it of d.items) {
      if (it.scope !== last) {
        lines.push(`${it.scope}:`);
        last = it.scope;
      }
      lines.push(`  ${it.id.padEnd(46)} ${(it.kind || it.type).padEnd(16)} ${it.title}`);
    }
    if (!d.items.length) lines.push('No library items found.');
    for (const e of d.errors) lines.push(`error: ${e}`);
    return lines.join('\n');
  };
}
