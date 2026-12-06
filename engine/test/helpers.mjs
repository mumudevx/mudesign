// Test helpers: every test runs against a throwaway MUDESIGN_HOME and a copy of the
// fixture library, so nothing touches ~/.mudesign or the real bundled library.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
export const FIXTURES = path.join(TEST_DIR, 'fixtures');
export const CLI = path.join(TEST_DIR, '..', 'bin', 'mudesign.mjs');

// Temp dirs live inside the repo (engine/test/.tmp, gitignored) so tests never write
// to the system temp dir or the user's home.
const TMP_ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '.tmp');
export function tempDir(prefix = 'mudesign-test-') {
  fs.mkdirSync(TMP_ROOT, { recursive: true });
  return fs.mkdtempSync(path.join(TMP_ROOT, prefix));
}

/** Where real models can be found for the semantic tests, or null to skip them. */
export function realModelsDir() {
  const candidates = [process.env.MUDESIGN_TEST_MODELS, path.join(os.homedir(), '.mudesign', 'models')].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, 'onnx-community', 'embeddinggemma-300m-ONNX', 'tokenizer.json'))) return c;
  }
  return null;
}

/**
 * Isolated environment. withModels: link real model files in so hybrid search runs.
 * Returns { home, bundled, project, restore }.
 */
export function isolate({ withModels = false } = {}) {
  const base = tempDir();
  const home = path.join(base, 'home');
  const bundled = path.join(base, 'bundled');
  const project = path.join(base, 'project');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(project, { recursive: true });
  fs.cpSync(path.join(FIXTURES, 'library'), bundled, { recursive: true });
  if (withModels) {
    const real = realModelsDir();
    if (real) fs.symlinkSync(real, path.join(home, 'models'));
  }
  const saved = {
    MUDESIGN_HOME: process.env.MUDESIGN_HOME,
    MUDESIGN_BUNDLED_LIBRARY: process.env.MUDESIGN_BUNDLED_LIBRARY,
    MUDESIGN_PROJECT: process.env.MUDESIGN_PROJECT,
  };
  process.env.MUDESIGN_HOME = home;
  process.env.MUDESIGN_BUNDLED_LIBRARY = bundled;
  process.env.MUDESIGN_PROJECT = project;
  return {
    base,
    home,
    bundled,
    project,
    env: { ...process.env },
    restore() {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      fs.rmSync(base, { recursive: true, force: true });
    },
  };
}
