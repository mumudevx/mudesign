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

// Rank one pool of candidate chunks for a query and return the best chunk of each
// of the top k documents. `qVector` is the embedded query, or null in keyword mode.
function rank(candidates, query, qVector, k) {
  if (!candidates.length) return [];
  const bm25 = new BM25(candidates.map((c) => [c.chunk.title, c.chunk.heading, (c.chunk.tags || []).join(' '), c.chunk.kind, c.chunk.text].join(' ')));
  const lists = [bm25.search(query).slice(0, 50).map((r) => r.index)];
  const sims = new Map();
  if (qVector) {
    const scored = [];
    candidates.forEach((c, i) => {
      if (!c.vector) return;
      const s = cosine(qVector, c.vector);
      sims.set(i, s);
      scored.push({ i, s });
    });
    scored.sort((x, y) => y.s - x.s);
    lists.push(scored.slice(0, 50).map((x) => x.i));
  }
  const byDoc = new Map();
  for (const f of rrf(lists)) {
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
    Object.defineProperty(result, 'text', { value: c.chunk.text, enumerable: false });
    byDoc.set(key, result);
    if (byDoc.size >= k) break;
  }
  return [...byDoc.values()];
}

async function collect(opts, keep) {
  const { loaded, hybrid, modelKey, warnings } = await loadScopeIndexes(opts);
  const candidates = [];
  for (const idx of loaded) {
    idx.chunks.forEach((c, i) => {
      if (keep(c)) candidates.push({ scope: idx.scope, root: idx.root, chunk: c, vector: idx.vectors?.[i] || null });
    });
  }
  return { candidates, hybrid, modelKey, warnings };
}

async function queryVector(query, candidates, hybrid, modelKey) {
  if (!hybrid || !candidates.some((c) => c.vector)) return null;
  return new Embedder(modelKey).embedQuery(query);
}

export async function search(query, opts = {}) {
  if (!query || !String(query).trim()) throw new Error('search needs a query');
  const k = Number(opts.k) || 8;
  const types = parseList(opts.type);
  const tags = parseList(opts.tags);
  const { candidates, hybrid, modelKey, warnings } = await collect(opts, (c) => matches(c, types, tags));
  if (!candidates.length) return { query, mode: hybrid ? 'hybrid' : 'keyword', results: [], warnings };
  const q = await queryVector(query, candidates, hybrid, modelKey);
  const mode = q ? 'hybrid' : 'keyword';
  return { query, mode, model: q ? modelKey : null, results: rank(candidates, query, q, k), warnings };
}

// What `consult` returns for each kind of material, and what the designer must do with it.
const GROUPS = [
  ['references', (c) => String(c.type).endsWith('-reference')],
  ['guidance', (c) => c.type === 'principle' || c.type === 'source'],
  ['examples', (c) => c.type === 'example'],
];
const PICTURE = /\.(png|jpe?g|webp|gif|avif)$/i;

// The pictures worth opening for a reference: the saved image itself, or for a captured
// site the first desktop and mobile frames (the rest sit beside them in the folder).
function pictures(files = []) {
  const names = files.filter((f) => PICTURE.test(f));
  const pick = (re) => names.find((f) => re.test(path.basename(f)));
  const chosen = [pick(/^image\./i), pick(/^desktop-01\./i) || pick(/^desktop\./i), pick(/^mobile-01\./i) || pick(/^mobile\./i), pick(/^screenshot\./i)].filter(Boolean);
  return chosen.length ? chosen : names.slice(0, 2);
}

// One query, answered separately by each kind of material, so a library full of
// books cannot crowd out the references and examples (and the other way round).
// Used before planning a page, section or component.
export async function consult(query, opts = {}) {
  if (!query || !String(query).trim()) throw new Error('consult needs a query: what you are about to design');
  const n = Number(opts.n) || 3;
  const { candidates, hybrid, modelKey, warnings } = await collect(opts, (c) => c.type !== 'stack-rule');
  const q = await queryVector(query, candidates, hybrid, modelKey);
  const groups = {};
  for (const [name, test] of GROUPS) {
    groups[name] = rank(candidates.filter((c) => test(c.chunk)), query, q, n).map((r) => {
      const base = { scope: r.scope, id: r.id, title: r.title, heading: r.heading, similarity: r.similarity };
      if (name === 'guidance') return { ...base, file: r.path, passage: String(r.text).trim() };
      const note = (r.files || []).find((f) => /(^|\/)(reference\.md|meta\.json)$/.test(f));
      return { ...base, excerpt: snippet(r.text, 400), note, pictures: pictures(r.files), folder: r.path };
    });
  }
  const empty = GROUPS.every(([name]) => !groups[name].length);
  return {
    query,
    mode: q ? 'hybrid' : 'keyword',
    groups,
    next: empty
      ? 'The library has nothing for this. Say so in the plan and rely on your own judgment.'
      : 'Before planning: read each guidance passage; for every reference or example that fits, Read its note and open its pictures. In the plan, name what you took from each source, or say that nothing fitted and why.',
    warnings,
  };
}
