// BM25 keyword scoring with a small, language-tolerant tokenizer.
//
// The tokenizer folds diacritics (so "renk" matches "rènk" and Turkish dotless i
// folds to "i"), lowercases, splits on non-letters, drops one- and two-letter
// tokens and a short English stop list, and applies a light suffix trim so
// "buttons" and "button" meet. It is deliberately simple: the vector side of the
// hybrid search handles meaning; BM25 is for exact names, tags and jargon.

const STOP = new Set(
  'the and for with that this from are was were but not you your have has had can will would should into onto than then them they their there what when where which while who why how all any each its our out use used using also more most other some such only own same very just been being about over under per via'.split(
    ' '
  )
);

export function tokenize(text) {
  return String(text)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !STOP.has(t))
    .map(stem);
}

function stem(t) {
  if (t.length > 5 && t.endsWith('ies')) return t.slice(0, -3) + 'y';
  if (t.length > 4 && t.endsWith('es') && /(ss|sh|ch|x|z)es$/.test(t)) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
  return t;
}

export class BM25 {
  constructor(docs, { k1 = 1.2, b = 0.75 } = {}) {
    this.k1 = k1;
    this.b = b;
    this.docs = docs.map((text) => {
      const tokens = tokenize(text);
      const tf = new Map();
      for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
      return { tf, len: tokens.length };
    });
    this.N = this.docs.length;
    this.avgdl = this.docs.reduce((s, d) => s + d.len, 0) / (this.N || 1);
    this.df = new Map();
    for (const d of this.docs) for (const t of d.tf.keys()) this.df.set(t, (this.df.get(t) || 0) + 1);
  }

  idf(term) {
    const n = this.df.get(term) || 0;
    return Math.log(1 + (this.N - n + 0.5) / (n + 0.5));
  }

  /** Returns [{index, score}] sorted by score desc, only docs with score > 0. */
  search(query, { candidates } = {}) {
    const terms = [...new Set(tokenize(query))];
    const results = [];
    const indices = candidates || this.docs.map((_, i) => i);
    for (const i of indices) {
      const d = this.docs[i];
      let score = 0;
      for (const t of terms) {
        const f = d.tf.get(t);
        if (!f) continue;
        score += (this.idf(t) * f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * d.len) / this.avgdl));
      }
      if (score > 0) results.push({ index: i, score });
    }
    return results.sort((a, b) => b.score - a.score);
  }
}

/**
 * Reciprocal Rank Fusion. Takes several ranked lists of ids and returns
 * [{id, score, ranks}] where score = sum(1 / (k + rank)).
 */
export function rrf(lists, k = 60) {
  const scores = new Map();
  lists.forEach((list, li) => {
    list.forEach((id, rank) => {
      const entry = scores.get(id) || { id, score: 0, ranks: {} };
      entry.score += 1 / (k + rank + 1);
      entry.ranks[li] = rank + 1;
      scores.set(id, entry);
    });
  });
  return [...scores.values()].sort((a, b) => b.score - a.score);
}
