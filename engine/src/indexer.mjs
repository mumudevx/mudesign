// Builds and refreshes the per-scope search index.
//
// Incremental: each document's files are hashed; a document whose hash and model are
// unchanged keeps its old chunks and vectors, so adding one example re-embeds only
// that example. When no embedding model is installed the index is keyword-only
// (chunks without vectors); a later build with a model fills the vectors in.

import fs from 'node:fs';
import path from 'node:path';
import { scopeRoot, cacheDir, exists } from './paths.mjs';
import { scanScope } from './library.mjs';
import { chunkMarkdown, noiseReason, stripPageNumbers } from './chunk.mjs';
import { readIndex, writeIndex } from './store.mjs';
import { Embedder, modelSpec } from './embed.mjs';
import { hasDep } from './deps.mjs';

/** Where a scope's index lives. The bundled index is read-only for users; other models get a cache copy. */
export function indexDirFor(scope, opts = {}, modelKey = null) {
  const committed = path.join(scopeRoot(scope, opts), 'index');
  if (scope !== 'bundled' || opts.writeBundled) return committed;
  const existing = readIndex(committed);
  // No committed index yet (a maintainer checkout) or the committed one matches: use it.
  if (!modelKey || !existing || existing.manifest.model?.key === modelKey) return committed;
  return path.join(cacheDir(), 'bundled-index', modelKey);
}

export function embeddingAvailable(modelKey) {
  if (!hasDep('@huggingface/transformers')) return false;
  try {
    return new Embedder(modelKey).available;
  } catch {
    return false;
  }
}

function stripTitle(heading, title) {
  if (!heading) return '';
  if (heading === title) return '';
  return heading.startsWith(title + ' > ') ? heading.slice(title.length + 3) : heading;
}

// Text extracted from books and web pages carries non-prose passages (specimen pages,
// indexes, contents pages with leader dots). Hand-written notes and examples do not,
// and may legitimately be short or code-heavy, so only extracted kinds are filtered.
const EXTRACTED_KINDS = new Set(['pdf', 'epub', 'web']);
// Bump when the noise rules change, so extracted documents are re-chunked once.
const NOISE_FILTER_VERSION = 1;

function docChunks(doc, root, stats) {
  const rel = path.relative(root, doc.path).split(path.sep).join('/');
  let pieces;
  if (doc.type === 'example') pieces = [{ heading: '', text: doc.text }];
  else if (EXTRACTED_KINDS.has(doc.kind)) {
    const all = chunkMarkdown(doc.kind === 'pdf' ? stripPageNumbers(doc.text) : doc.text);
    pieces = all.filter((p) => !noiseReason(p.text));
    if (stats) stats.skipped += all.length - pieces.length;
  } else pieces = chunkMarkdown(doc.text);
  return pieces.map((p, n) => ({
    doc: doc.id,
    n,
    type: doc.type,
    kind: doc.kind,
    title: doc.title,
    tags: doc.tags,
    summary: doc.summary,
    path: rel,
    heading: stripTitle(p.heading, doc.title),
    text: p.text,
  }));
}

/**
 * Bring a scope's index up to date. Returns stats.
 * opts: { project, model, force, keywordOnly, writeBundled, onProgress, readOnly }
 */
export async function buildIndex(scope, opts = {}) {
  const root = scopeRoot(scope, opts);
  const modelKey = modelSpec(opts.model).key;
  const useVectors = !opts.keywordOnly && embeddingAvailable(modelKey);
  const dir = indexDirFor(scope, opts, useVectors ? modelKey : null);
  const { docs, errors } = scanScope(root);
  const prev = opts.force ? null : readIndex(dir);
  const prevModelOk = prev && useVectors && prev.manifest.model?.key === modelKey && prev.vectors;

  const chunks = [];
  const vectors = [];
  const toEmbed = [];
  const docsManifest = {};
  let reused = 0;
  const stats = { skipped: 0 };
  const filterCurrent = prev?.manifest.noiseFilter === NOISE_FILTER_VERSION;
  for (const doc of docs) {
    const old = prev?.manifest.docs?.[doc.id];
    const canReuse =
      old && old.hash === doc.hash && (!useVectors || prevModelOk) && (filterCurrent || !EXTRACTED_KINDS.has(doc.kind));
    const start = chunks.length;
    if (canReuse) {
      for (let i = old.start; i < old.start + old.count; i++) {
        chunks.push(prev.chunks[i]);
        vectors.push(useVectors ? prev.vectors[i] : null);
      }
      reused++;
    } else {
      for (const c of docChunks(doc, root, stats)) {
        toEmbed.push(chunks.length);
        chunks.push(c);
        vectors.push(null);
      }
    }
    docsManifest[doc.id] = { hash: doc.hash, start, count: chunks.length - start };
  }

  const unchanged =
    prev &&
    toEmbed.length === 0 &&
    Object.keys(prev.manifest.docs || {}).length === docs.length &&
    Boolean(prev.manifest.model) === useVectors;
  if (unchanged) {
    return { scope, dir, docs: docs.length, chunks: chunks.length, embedded: 0, reused, mode: useVectors ? 'hybrid' : 'keyword', errors, changed: false };
  }

  if (useVectors && toEmbed.length) {
    const embedder = new Embedder(modelKey);
    const items = toEmbed.map((i) => ({
      title: chunks[i].heading ? `${chunks[i].title} > ${chunks[i].heading}` : chunks[i].title,
      text: chunks[i].text,
    }));
    const vecs = await embedder.embedDocuments(items, { onProgress: opts.onProgress });
    toEmbed.forEach((ci, k) => (vectors[ci] = vecs[k]));
  }

  const spec = modelSpec(modelKey);
  const manifest = {
    scope,
    builtAt: new Date().toISOString(),
    model: useVectors ? { key: spec.key, id: spec.id, dims: spec.dims } : null,
    docs: docsManifest,
    chunkCount: chunks.length,
    noiseFilter: NOISE_FILTER_VERSION,
  };
  if (!opts.readOnly) writeIndex(dir, { manifest, chunks, vectors: useVectors ? vectors : null });
  return {
    scope,
    dir,
    docs: docs.length,
    chunks: chunks.length,
    embedded: useVectors ? toEmbed.length : 0,
    skipped: stats.skipped,
    reused,
    mode: useVectors ? 'hybrid' : 'keyword',
    errors,
    changed: true,
    index: { manifest, chunks, vectors: useVectors ? vectors : null },
  };
}

/** True if any file in the scope changed since the index was written. Cheap: hashes only. */
export function indexIsStale(scope, opts = {}, modelKey = null) {
  const root = scopeRoot(scope, opts);
  if (!exists(root)) return false;
  const idx = readIndex(indexDirFor(scope, opts, modelKey));
  const { docs } = scanScope(root);
  if (!idx) return docs.length > 0;
  const known = idx.manifest.docs || {};
  if (Object.keys(known).length !== docs.length) return true;
  // An index built before the current noise rules still holds the passages they drop.
  if (idx.manifest.noiseFilter !== NOISE_FILTER_VERSION && docs.some((d) => EXTRACTED_KINDS.has(d.kind))) return true;
  return docs.some((d) => known[d.id]?.hash !== d.hash);
}

export function scopeExists(scope, opts = {}) {
  return fs.existsSync(scopeRoot(scope, opts));
}
