// Reads a library scope folder into a list of documents.
//
// Folder layout inside any scope root:
//   principles/<topic>.md                      design principle notes
//   stack-rules/<tech>.md                      one-page rules per technology
//   examples/<type>/<id>/meta.json             UI example (+ example.html, screenshot.png)
//   sources/<slug>.md                          ingested PDFs, markdown and web pages
//   references/<slug>/reference.md             live-site reference notes (+ screenshots)
//   index/                                     generated search index (ignored here)

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseFrontmatter } from './frontmatter.mjs';
import { validateMeta, flattenTags, EXAMPLE_TYPES } from './meta-schema.mjs';

export const DOC_TYPES = ['principle', 'stack-rule', 'example', 'source', 'site-reference', 'image-reference'];

function listDir(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => !d.name.startsWith('.'));
  } catch {
    return [];
  }
}

export function hashFiles(files) {
  const h = crypto.createHash('sha1');
  for (const f of files) {
    h.update(path.basename(f));
    try {
      h.update(fs.readFileSync(f));
    } catch {
      h.update('missing');
    }
  }
  return h.digest('hex').slice(0, 16);
}

function asList(v) {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === 'string' && v.trim()) return v.split(',').map((s) => s.trim()).filter(Boolean);
  return [];
}

function firstHeading(body) {
  const m = body.match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : null;
}

function markdownDoc(root, rel, type) {
  const file = path.join(root, rel);
  const raw = fs.readFileSync(file, 'utf8');
  const { data, body } = parseFrontmatter(raw);
  const title = data.title || firstHeading(body) || path.basename(rel, '.md');
  const tags = [...asList(data.topics), ...asList(data.tags)];
  return {
    id: rel.replace(/\.md$/, '').replace(/\/reference$/, ''),
    type,
    kind: data.kind || null,
    title: String(title),
    tags,
    summary: data.summary ? String(data.summary) : '',
    source: data.source ? String(data.source) : null,
    path: file,
    files: [file],
    text: body,
  };
}

/** Plain text of an HTML file: headings and visible copy, scripts and styles removed. */
export function htmlOutline(html, max = 900) {
  return String(html)
    .replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function exampleDoc(root, type, id) {
  const dir = path.join(root, 'examples', type, id);
  const metaFile = path.join(dir, 'meta.json');
  let meta;
  try {
    meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
  } catch (err) {
    return { error: `examples/${type}/${id}/meta.json: ${err.message}` };
  }
  const errors = validateMeta(meta, { folderType: type });
  if (errors.length) return { error: `examples/${type}/${id}/meta.json: ${errors.join('; ')}` };
  const codeFile = path.join(dir, meta.code || 'example.html');
  const shot = meta.screenshot ? path.join(dir, meta.screenshot) : path.join(dir, 'screenshot.png');
  const code = fs.existsSync(codeFile) ? fs.readFileSync(codeFile, 'utf8') : '';
  const tags = flattenTags(meta.tags);
  const text = [
    `# ${meta.name}`,
    meta.summary || '',
    `Example type: ${type}. Tags: ${tags.join(', ')}.`,
    `## When to use\n${meta.when_to_use}`,
    `## When not to use\n${meta.when_not_to_use}`,
    meta.notes ? `## Notes\n${meta.notes}` : '',
    code ? `## Visible content\n${htmlOutline(code)}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
  return {
    id: `examples/${type}/${id}`,
    type: 'example',
    kind: type,
    title: meta.name,
    tags,
    summary: meta.summary || meta.when_to_use,
    source: meta.source || null,
    path: dir,
    codePath: fs.existsSync(codeFile) ? codeFile : null,
    screenshotPath: fs.existsSync(shot) ? shot : null,
    files: [metaFile, codeFile],
    text,
  };
}

/** Scan a scope root. Returns { docs, errors }. Invalid examples are reported, not thrown. */
export function scanScope(root) {
  const docs = [];
  const errors = [];
  for (const [folder, type] of [
    ['principles', 'principle'],
    ['stack-rules', 'stack-rule'],
    ['sources', 'source'],
  ]) {
    for (const ent of listDir(path.join(root, folder))) {
      if (ent.isFile() && ent.name.endsWith('.md')) docs.push(markdownDoc(root, `${folder}/${ent.name}`, type));
    }
  }
  for (const ent of listDir(path.join(root, 'references'))) {
    if (ent.isDirectory() && fs.existsSync(path.join(root, 'references', ent.name, 'reference.md'))) {
      const doc = markdownDoc(root, `references/${ent.name}/reference.md`, 'site-reference');
      // A reference is either a captured live site or a saved picture of a UI.
      if (doc.kind === 'image-reference') doc.type = 'image-reference';
      doc.path = path.join(root, 'references', ent.name);
      doc.notePath = path.join(doc.path, 'reference.md');
      docs.push(doc);
    }
  }
  for (const typeEnt of listDir(path.join(root, 'examples'))) {
    if (!typeEnt.isDirectory()) continue;
    if (!EXAMPLE_TYPES.includes(typeEnt.name)) {
      errors.push(`examples/${typeEnt.name}: unknown example type folder (use ${EXAMPLE_TYPES.join(', ')})`);
      continue;
    }
    for (const ex of listDir(path.join(root, 'examples', typeEnt.name))) {
      if (!ex.isDirectory()) continue;
      const doc = exampleDoc(root, typeEnt.name, ex.name);
      if (doc.error) errors.push(doc.error);
      else docs.push(doc);
    }
  }
  for (const d of docs) d.hash = hashFiles(d.files);
  return { docs, errors };
}
