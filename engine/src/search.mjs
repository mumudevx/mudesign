// Hybrid search over one or more library scopes.
//
// 1. Each scope's index is refreshed incrementally (or built in memory when no model).
// 2. Metadata filters (--type, --tags) narrow the candidate chunks first.
// 3. BM25 ranks candidates by keywords; cosine similarity ranks them by meaning.
// 4. Reciprocal Rank Fusion merges the two rankings; results are grouped per
//    document (best chunk wins) and the top k documents are returned.
//
// Without an installed model the vector ranking is skipped and the result says
// mode: "keyword", so callers can tell the user that semantic search is off.

import fs from 'node:fs';
import path from 'node:path';
import { SCOPES, scopeRoot } from './paths.mjs';
import { buildIndex, embeddingAvailable } from './indexer.mjs';
import { readIndex } from './store.mjs';
import { BM25, rrf } from './bm25.mjs';
import { Embedder, modelSpec, cosine } from './embed.mjs';

function parseList(v) {
  if (!v) return [];
  return (Array.isArray(v) ? v : String(v).split(','))
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function matches(chunk, types, tags) {
  // `reference` covers both kinds of reference: captured sites and saved pictures.
  const isRef = String(chunk.type).endsWith('-reference');
  if (types.length && !types.includes(chunk.type) && !types.includes(String(chunk.kind || '').toLowerCase()) && !(isRef && types.includes('reference'))) return false;
  if (tags.length) {
    const have = new Set((chunk.tags || []).map((t) => String(t).toLowerCase()));
    if (!tags.every((t) => have.has(t))) return false;
  }
  return true;
}

function snippet(text, max = 280) {
  const t = String(text).replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

export async function loadScopeIndexes(opts = {}) {
  const scopes = parseList(opts.scope).length ? parseList(opts.scope) : SCOPES;
  for (const s of scopes) if (!SCOPES.includes(s)) throw new Error(`Unknown scope "${s}". Use ${SCOPES.join(', ')}`);
  const modelKey = modelSpec(opts.model).key;
  const hybrid = !opts.keywordOnly && embeddingAvailable(modelKey);
  const loaded = [];
  const warnings = [];
  for (const scope of scopes) {
    const root = scopeRoot(scope, opts);
    if (!fs.existsSync(root)) continue;
    const r = await buildIndex(scope, { ...opts, model: modelKey, keywordOnly: !hybrid, readOnly: !hybrid });
    for (const e of r.errors) warnings.push(`${scope}: ${e}`);
    const idx = r.index || readIndex(r.dir);
    if (idx) loaded.push({ scope, root, ...idx });
  }
  return { loaded, hybrid, modelKey, warnings };
}

export async function search(query, opts = {}) {
  if (!query || !String(query).trim()) throw new Error('search needs a query');
  const k = Number(opts.k) || 8;
  const types = parseList(opts.type);
  const tags = parseList(opts.tags);
  const { loaded, hybrid, modelKey, warnings } = await loadScopeIndexes(opts);

  const candidates = [];
  for (const idx of loaded) {
    idx.chunks.forEach((c, i) => {
      if (matches(c, types, tags)) candidates.push({ scope: idx.scope, root: idx.root, chunk: c, vector: idx.vectors?.[i] || null });
    });
  }
  if (!candidates.length) return { query, mode: hybrid ? 'hybrid' : 'keyword', results: [], warnings };

  const bm25 = new BM25(candidates.map((c) => [c.chunk.title, c.chunk.heading, (c.chunk.tags || []).join(' '), c.chunk.kind, c.chunk.text].join(' ')));
  const keywordRank = bm25.search(query).slice(0, 50).map((r) => r.index);

  const lists = [keywordRank];
  let mode = 'keyword';
  const sims = new Map();
  if (hybrid && candidates.some((c) => c.vector)) {
    const q = await new Embedder(modelKey).embedQuery(query);
    const scored = [];
    candidates.forEach((c, i) => {
      if (!c.vector) return;
      const s = cosine(q, c.vector);
      sims.set(i, s);
      scored.push({ i, s });
    });
    scored.sort((a, b) => b.s - a.s);
    lists.push(scored.slice(0, 50).map((x) => x.i));
    mode = 'hybrid';
  }

  const fused = rrf(lists);
  const byDoc = new Map();
  for (const f of fused) {
    const c = candidates[f.id];
    const key = `${c.scope}:${c.chunk.doc}`;
    if (byDoc.has(key)) continue;
    const abs = path.join(c.root, c.chunk.path);
    const result = {
      scope: c.scope,
      id: c.chunk.doc,
      type: c.chunk.type,
      kind: c.chunk.kind || undefined,
      title: c.chunk.title,
      heading: c.chunk.heading || undefined,
      tags: c.chunk.tags,
      path: abs,
      summary: c.chunk.summary || undefined,
      snippet: snippet(c.chunk.text),
      score: Number(f.score.toFixed(5)),
      keywordRank: f.ranks[0],
      vectorRank: f.ranks[1],
      similarity: sims.has(f.id) ? Number(sims.get(f.id).toFixed(4)) : undefined,
    };
    if ((c.chunk.type === 'example' || String(c.chunk.type).endsWith('-reference')) && fs.existsSync(abs)) result.files = fs.readdirSync(abs).map((n) => path.join(abs, n));
    byDoc.set(key, result);
    if (byDoc.size >= k) break;
  }
  return { query, mode, model: mode === 'hybrid' ? modelKey : null, results: [...byDoc.values()], warnings };
}
