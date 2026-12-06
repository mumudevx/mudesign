// User-level engine config, stored at ~/.mudesign/config.json.
// Holds the chosen embedding model and where `setup` installed the engine dependencies.

import fs from 'node:fs';
import path from 'node:path';
import { configPath, ensureDir } from './paths.mjs';

const DEFAULTS = {
  model: 'embeddinggemma',
  depsDir: null,
};

export function readConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    return { ...DEFAULTS, ...raw };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writeConfig(patch) {
  const next = { ...readConfig(), ...patch };
  ensureDir(path.dirname(configPath()));
  fs.writeFileSync(configPath(), JSON.stringify(next, null, 2) + '\n');
  return next;
}
