// Local embedding models via @huggingface/transformers (ONNX runtime, CPU).
//
// Two models are supported. Each needs its own prompt format, which is applied here
// so callers only say "this is a query" or "this is a document".
//
//   embeddinggemma (default)  onnx-community/embeddinggemma-300m-ONNX, q8, 768 dims
//                             Uses the model's own `sentence_embedding` output (mean
//                             pooling + projection, already normalized).
//   qwen3                     onnx-community/Qwen3-Embedding-0.6B-ONNX, q8, 1024 dims
//                             Last-token pooling, instruction prefix on queries only.
//
// Models live in ~/.mudesign/models and are only downloaded by `setup model`.
// Search never downloads: if the model files are missing it falls back to keywords.

import fs from 'node:fs';
import path from 'node:path';
import { importDep } from './deps.mjs';
import { modelsDir, ensureDir } from './paths.mjs';
import { readConfig } from './config.mjs';

export const MODELS = {
  embeddinggemma: {
    key: 'embeddinggemma',
    id: 'onnx-community/embeddinggemma-300m-ONNX',
    dtype: 'q8',
    files: ['onnx/model_quantized.onnx', 'onnx/model_quantized.onnx_data'],
    dims: 768,
    approxDownloadMB: 310,
    maxTokens: 2048,
    query: (q) => `task: search result | query: ${q}`,
    document: (text, title) => `title: ${title || 'none'} | text: ${text}`,
  },
  qwen3: {
    key: 'qwen3',
    id: 'onnx-community/Qwen3-Embedding-0.6B-ONNX',
    dtype: 'q8',
    files: ['onnx/model_quantized.onnx'],
    dims: 1024,
    approxDownloadMB: 615,
    maxTokens: 8192,
    query: (q) =>
      `Instruct: Given a design question, retrieve design guidance, UI examples and notes that answer it\nQuery:${q}`,
    document: (text, title) => (title ? `${title}\n${text}` : text),
  },
};

export function modelSpec(key) {
  const k = key || readConfig().model || 'embeddinggemma';
  const spec = MODELS[k];
  if (!spec) throw new Error(`Unknown embedding model "${k}". Choose one of: ${Object.keys(MODELS).join(', ')}`);
  return spec;
}

export function modelFilesPresent(spec) {
  const base = path.join(modelsDir(), spec.id);
  return spec.files.every((f) => fs.existsSync(path.join(base, f))) && fs.existsSync(path.join(base, 'tokenizer.json'));
}

const loaded = new Map();

async function load(spec, { allowDownload = false } = {}) {
  if (loaded.has(spec.key)) return loaded.get(spec.key);
  const tf = await importDep('@huggingface/transformers', 'embeddings');
  tf.env.cacheDir = ensureDir(modelsDir());
  tf.env.allowRemoteModels = allowDownload;
  tf.env.allowLocalModels = true;
  const promise = (async () => {
    if (spec.key === 'embeddinggemma') {
      const tokenizer = await tf.AutoTokenizer.from_pretrained(spec.id);
      const model = await tf.AutoModel.from_pretrained(spec.id, { dtype: spec.dtype });
      return {
        async embed(texts) {
          const inputs = await tokenizer(texts, { padding: true, truncation: true, max_length: spec.maxTokens });
          const out = await model(inputs);
          return out.sentence_embedding.tolist();
        },
      };
    }
    const extractor = await tf.pipeline('feature-extraction', spec.id, { dtype: spec.dtype });
    return {
      async embed(texts) {
        const out = await extractor(texts, { pooling: 'last_token', normalize: true });
        return out.tolist();
      },
    };
  })();
  loaded.set(spec.key, promise);
  try {
    return await promise;
  } catch (err) {
    loaded.delete(spec.key);
    throw err;
  }
}

/** Download (if needed) and load the model once, returning a short timing report. */
export async function ensureModel(key) {
  const spec = modelSpec(key);
  const t0 = Date.now();
  const m = await load(spec, { allowDownload: true });
  const vec = (await m.embed([spec.document('warm up', 'none')]))[0];
  return { model: spec.key, id: spec.id, dims: vec.length, ms: Date.now() - t0 };
}

function normalize(v) {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return Float32Array.from(v, (x) => x / n);
}

export class Embedder {
  constructor(key) {
    this.spec = modelSpec(key);
  }

  get available() {
    return modelFilesPresent(this.spec);
  }

  async embedDocuments(items, { batchSize = 8, onProgress } = {}) {
    const m = await load(this.spec);
    const out = [];
    for (let i = 0; i < items.length; i += batchSize) {
      const batch = items.slice(i, i + batchSize).map((it) => this.spec.document(it.text, it.title));
      const vecs = await m.embed(batch);
      for (const v of vecs) out.push(normalize(v));
      onProgress?.(Math.min(i + batchSize, items.length), items.length);
    }
    return out;
  }

  async embedQuery(query) {
    const m = await load(this.spec);
    const [v] = await m.embed([this.spec.query(query)]);
    return normalize(v);
  }
}

export function cosine(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}
