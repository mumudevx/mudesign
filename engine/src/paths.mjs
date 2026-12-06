// Where mudesign keeps things on disk.
//
// Three library scopes:
//   bundled  -> <plugin root>/library            (ships with the plugin, read-only for users)
//   global   -> ~/.mudesign/library              (survives plugin uninstall)
//   project  -> <project>/.mudesign/library      (lives with one generated project)
//
// The global home can be redirected with MUDESIGN_HOME so tests never touch ~/.mudesign.

import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const ENGINE_ROOT = path.resolve(here, '..');
export const PLUGIN_ROOT = path.resolve(ENGINE_ROOT, '..');

export function mudesignHome() {
  return process.env.MUDESIGN_HOME
    ? path.resolve(process.env.MUDESIGN_HOME)
    : path.join(os.homedir(), '.mudesign');
}

export function modelsDir() {
  return path.join(mudesignHome(), 'models');
}

export function browsersDir() {
  return path.join(mudesignHome(), 'browsers');
}

export function cacheDir() {
  return path.join(mudesignHome(), 'cache');
}

export function configPath() {
  return path.join(mudesignHome(), 'config.json');
}

export function projectDir(opts = {}) {
  return path.resolve(opts.project || process.env.MUDESIGN_PROJECT || process.cwd());
}

export const SCOPES = ['bundled', 'global', 'project'];

export function scopeRoot(scope, opts = {}) {
  switch (scope) {
    case 'bundled':
      return process.env.MUDESIGN_BUNDLED_LIBRARY
        ? path.resolve(process.env.MUDESIGN_BUNDLED_LIBRARY)
        : path.join(PLUGIN_ROOT, 'library');
    case 'global':
      return path.join(mudesignHome(), 'library');
    case 'project':
      return path.join(projectDir(opts), '.mudesign', 'library');
    default:
      throw new Error(`Unknown scope "${scope}". Use one of: ${SCOPES.join(', ')}`);
  }
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function exists(p) {
  try {
    fs.accessSync(p);
    return true;
  } catch {
    return false;
  }
}

export function slugify(text, max = 60) {
  const s = String(text)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
  return s || 'untitled';
}
