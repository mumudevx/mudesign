// Reading EPUB books.
//
// An EPUB is a zip of XHTML chapters plus a package file (OPF) that lists them in
// reading order. Unlike a PDF it keeps the book's structure, so chapter and section
// headings survive and the chunker can cut on them instead of on page boundaries.
//
// The zip reader below is deliberately small: it understands the two storage methods
// EPUB allows (stored and deflate) and nothing else, which avoids a dependency.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { importDep } from './deps.mjs';

const EOCD_SIG = 0x06054b50;
const CEN_SIG = 0x02014b50;
const LOC_SIG = 0x04034b50;

/** Read a zip archive. Returns { names, read(name) -> Buffer | null }. */
export function openZip(buf) {
  // The end-of-central-directory record sits at the end, after an optional comment.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Not a zip archive (no end-of-central-directory record).');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || off === 0xffffffff) throw new Error('Zip64 archives are not supported.');

  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(off) !== CEN_SIG) throw new Error('Corrupt zip central directory.');
    const flags = buf.readUInt16LE(off + 8);
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const local = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
    entries.set(name, { method, compSize, local, encrypted: (flags & 1) === 1 });
    off += 46 + nameLen + extraLen + commentLen;
  }

  return {
    names: [...entries.keys()],
    read(name) {
      const e = entries.get(name);
      if (!e) return null;
      if (e.encrypted) throw new Error(`Zip entry "${name}" is encrypted.`);
      if (buf.readUInt32LE(e.local) !== LOC_SIG) throw new Error('Corrupt zip local header.');
      const start = e.local + 30 + buf.readUInt16LE(e.local + 26) + buf.readUInt16LE(e.local + 28);
      const data = buf.subarray(start, start + e.compSize);
      if (e.method === 0) return Buffer.from(data);
      if (e.method === 8) return zlib.inflateRawSync(data);
      throw new Error(`Zip entry "${name}" uses unsupported compression method ${e.method}.`);
    },
  };
}

function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3]);
  return out;
}

function decodeEntities(s) {
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function dcValue(opf, name) {
  const m = opf.match(new RegExp(`<dc:${name}\\b[^>]*>([\\s\\S]*?)</dc:${name}>`, 'i'));
  return m ? decodeEntities(m[1].replace(/<[^>]+>/g, '')).trim() : '';
}

/** Resolve an href from the package file against the package file's own folder. */
function resolveHref(opfPath, href) {
  const clean = decodeURIComponent(href.split('#')[0]);
  return path.posix.normalize(path.posix.join(path.posix.dirname(opfPath), clean));
}

/** Parse the package: metadata plus the chapters in reading order. */
export function readPackage(zip) {
  const container = zip.read('META-INF/container.xml');
  if (!container) throw new Error('Not an EPUB (META-INF/container.xml is missing).');
  const rootTag = container.toString('utf8').match(/<rootfile\b[^>]*>/i);
  const opfPath = rootTag && attrs(rootTag[0])['full-path'];
  if (!opfPath) throw new Error('EPUB container does not name a package file.');
  const opfBuf = zip.read(opfPath);
  if (!opfBuf) throw new Error(`EPUB package file "${opfPath}" is missing.`);
  const opf = opfBuf.toString('utf8');

  const manifest = new Map();
  for (const m of opf.matchAll(/<item\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if (a.id && a.href) manifest.set(a.id, a);
  }
  const chapters = [];
  for (const m of opf.matchAll(/<itemref\b[^>]*>/gi)) {
    const item = manifest.get(attrs(m[0]).idref);
    if (!item) continue;
    const type = item['media-type'] || '';
    if (!/xhtml|html/.test(type)) continue;
    // The navigation document is a table of contents, not content.
    if (/\bnav\b/.test(item.properties || '')) continue;
    chapters.push(resolveHref(opfPath, item.href));
  }
  return {
    title: dcValue(opf, 'title'),
    author: dcValue(opf, 'creator'),
    language: dcValue(opf, 'language'),
    publisher: dcValue(opf, 'publisher'),
    chapters,
  };
}

/** True when the book's text is DRM-encrypted (font obfuscation alone does not count). */
export function isDrmProtected(zip) {
  const enc = zip.read('META-INF/encryption.xml');
  if (!enc) return false;
  const xml = enc.toString('utf8');
  const algorithms = [...xml.matchAll(/<(?:\w+:)?EncryptionMethod\b[^>]*Algorithm\s*=\s*"([^"]*)"/gi)].map((m) => m[1]);
  // These two are font obfuscation schemes that leave the text readable.
  const harmless = /idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/i;
  return algorithms.some((a) => !harmless.test(a));
}

/**
 * Convert one chapter to Markdown. Headings are pushed down one level so the book
 * title can be the only H1 and chapters nest under it.
 */
async function chapterToMarkdown(html) {
  const { parseHTML } = await importDep('linkedom', 'EPUB ingest');
  const TurndownMod = await importDep('turndown', 'EPUB ingest');
  const TurndownService = TurndownMod.default || TurndownMod;
  // XHTML allows self-closed elements that an HTML parser would read as unclosed;
  // titles and scripts written that way would otherwise swallow the chapter.
  const safe = html.replace(/<\?xml[^>]*\?>/g, '').replace(/<(title|script|style|a|span|div|p)\b([^>]*)\/>/gi, '<$1$2></$1>');
  const { document } = parseHTML(safe);
  const body = document.querySelector('body') || document.documentElement;
  if (!body) return '';
  const td = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
  td.remove(['script', 'style', 'noscript', 'iframe', 'svg', 'nav']);
  // Pictures cannot be searched, and their paths point inside the archive.
  td.addRule('dropImages', { filter: 'img', replacement: () => '' });
  td.addRule('demoteHeadings', {
    filter: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
    replacement(content, node) {
      const text = content.replace(/\s+/g, ' ').trim();
      if (!text) return '';
      const level = Math.min(6, Number(node.nodeName[1]) + 1);
      return `\n\n${'#'.repeat(level)} ${text}\n\n`;
    },
  });
  // Links inside a book point at other files in the archive; keep only their text.
  td.addRule('plainLinks', {
    filter: 'a',
    replacement: (content, node) => (/^https?:/.test(node.getAttribute('href') || '') ? `[${content}](${node.getAttribute('href')})` : content),
  });
  return td
    .turndown(body.innerHTML || '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Read an EPUB file into { title, author, language, chapters, markdown, words }. */
export async function readEpub(file) {
  const zip = openZip(fs.readFileSync(file));
  if (isDrmProtected(zip)) {
    throw new Error('This EPUB is DRM-protected, so its text cannot be read. Use a DRM-free copy.');
  }
  const pkg = readPackage(zip);
  const parts = [];
  for (const name of pkg.chapters) {
    const buf = zip.read(name);
    if (!buf) continue;
    const md = await chapterToMarkdown(buf.toString('utf8'));
    if (md) parts.push(md);
  }
  if (!parts.length) throw new Error('No readable text in this EPUB.');
  const markdown = parts.join('\n\n');
  return {
    title: pkg.title,
    author: pkg.author,
    language: pkg.language,
    publisher: pkg.publisher,
    chapters: parts.length,
    words: markdown.split(/\s+/).filter(Boolean).length,
    markdown,
  };
}
