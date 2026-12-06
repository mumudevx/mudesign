// Flat-file index store: chunks.jsonl + vectors.bin (Float32, row-major) + manifest.json.
//
// No database and no native modules. A few thousand chunks fit easily in memory and
// brute-force cosine over them takes milliseconds.

import fs from 'node:fs';
import path from 'node:path';
import { ensureDir } from './paths.mjs';

export const FORMAT = 1;

export function readIndex(dir) {
  const manifestFile = path.join(dir, 'manifest.json');
  if (!fs.existsSync(manifestFile)) return null;
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  if (manifest.format !== FORMAT) return null;
  const chunksFile = path.join(dir, 'chunks.jsonl');
  const chunks = fs.existsSync(chunksFile)
    ? fs
        .readFileSync(chunksFile, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];
  let vectors = null;
  const vecFile = path.join(dir, 'vectors.bin');
  if (manifest.model && fs.existsSync(vecFile)) {
    const buf = fs.readFileSync(vecFile);
    const all = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
    const dims = manifest.model.dims;
    if (all.length === dims * chunks.length) {
      vectors = chunks.map((_, i) => all.subarray(i * dims, (i + 1) * dims));
    }
  }
  return { manifest, chunks, vectors };
}

export function writeIndex(dir, { manifest, chunks, vectors }) {
  ensureDir(dir);
  const tmp = (name) => path.join(dir, `.${name}.tmp`);
  fs.writeFileSync(tmp('chunks.jsonl'), chunks.map((c) => JSON.stringify(c)).join('\n') + (chunks.length ? '\n' : ''));
  if (vectors && manifest.model) {
    const dims = manifest.model.dims;
    const all = new Float32Array(chunks.length * dims);
    vectors.forEach((v, i) => all.set(v, i * dims));
    fs.writeFileSync(tmp('vectors.bin'), Buffer.from(all.buffer));
  }
  fs.writeFileSync(tmp('manifest.json'), JSON.stringify({ ...manifest, format: FORMAT }, null, 2) + '\n');
  fs.renameSync(tmp('chunks.jsonl'), path.join(dir, 'chunks.jsonl'));
  if (vectors && manifest.model) fs.renameSync(tmp('vectors.bin'), path.join(dir, 'vectors.bin'));
  else fs.rmSync(path.join(dir, 'vectors.bin'), { force: true });
  fs.renameSync(tmp('manifest.json'), path.join(dir, 'manifest.json'));
}
