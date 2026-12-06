// Optional dependency loading.
//
// The engine core (keyword search, tokens, contrast, library management) has no
// dependencies. Heavier features (embeddings, PDF, URL extraction, screenshots)
// need npm packages that `setup` installs into a persistent directory outside the
// plugin folder, because the plugin folder is replaced on every plugin update.
//
// Lookup order for a package:
//   1. $MUDESIGN_DEPS_DIR/node_modules
//   2. config.depsDir/node_modules            (written by `setup deps`)
//   3. <engine>/node_modules                  (a developer checkout with `npm install`)

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ENGINE_ROOT } from './paths.mjs';
import { readConfig } from './config.mjs';

export function depsDirs() {
  const dirs = [];
  if (process.env.MUDESIGN_DEPS_DIR) dirs.push(path.resolve(process.env.MUDESIGN_DEPS_DIR));
  const cfg = readConfig();
  if (cfg.depsDir) dirs.push(path.resolve(cfg.depsDir));
  dirs.push(ENGINE_ROOT);
  return [...new Set(dirs)];
}

function pickExport(entry) {
  if (typeof entry === 'string') return entry;
  if (!entry || typeof entry !== 'object') return null;
  for (const key of ['node', 'import', 'module', 'default', 'require']) {
    if (key in entry) {
      const found = pickExport(entry[key]);
      if (found) return found;
    }
  }
  return null;
}

/** Find the entry file of an installed package, or null. */
export function resolveDep(name) {
  for (const dir of depsDirs()) {
    const pkgDir = path.join(dir, 'node_modules', ...name.split('/'));
    const pkgJson = path.join(pkgDir, 'package.json');
    if (!fs.existsSync(pkgJson)) continue;
    const pkg = JSON.parse(fs.readFileSync(pkgJson, 'utf8'));
    let rel = null;
    if (pkg.exports) {
      const root = typeof pkg.exports === 'string' || !('.' in pkg.exports) ? pkg.exports : pkg.exports['.'];
      rel = pickExport(root);
    }
    rel = rel || pkg.main || pkg.module || 'index.js';
    const file = path.join(pkgDir, rel);
    if (fs.existsSync(file)) return { file, version: pkg.version, dir: pkgDir };
  }
  return null;
}

export function hasDep(name) {
  return resolveDep(name) !== null;
}

export class MissingDependencyError extends Error {
  constructor(name, feature) {
    super(
      `The "${feature}" feature needs the npm package "${name}", which is not installed. ` +
        `Run the mudesign setup command (/mudesign:setup) to install engine dependencies.`
    );
    this.code = 'MISSING_DEPENDENCY';
    this.dependency = name;
  }
}

/** Import an optional dependency. Throws MissingDependencyError with a helpful message. */
export async function importDep(name, feature = name) {
  const found = resolveDep(name);
  if (!found) throw new MissingDependencyError(name, feature);
  return import(pathToFileURL(found.file).href);
}
