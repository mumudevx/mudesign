// Heading-aware chunker for markdown and plain text.
//
// Strategy: split the document into sections at headings (ignoring "#" inside code
// fences), remember the heading trail for each section, then pack paragraphs into
// chunks of at most `maxChars`, carrying `overlap` characters of the previous chunk
// forward so a sentence cut at a boundary is still findable. Each chunk keeps its
// heading trail, which is prepended at embedding time to give the vector context.

export const DEFAULT_CHUNK = { maxChars: 1200, overlap: 150, minChars: 40 };

export function splitSections(markdown) {
  const lines = String(markdown).replace(/\r\n/g, '\n').split('\n');
  const sections = [];
  const trail = [];
  let current = { heading: '', trail: [], lines: [] };
  let inFence = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const h = !inFence && line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
    if (h) {
      if (current.lines.join('').trim()) sections.push(current);
      const level = h[1].length;
      trail.length = level - 1;
      trail[level - 1] = h[2].trim();
      current = { heading: h[2].trim(), trail: trail.filter(Boolean), lines: [] };
      continue;
    }
    current.lines.push(line);
  }
  if (current.lines.join('').trim()) sections.push(current);
  return sections.map((s) => ({ heading: s.heading, trail: s.trail, text: s.lines.join('\n').trim() }));
}

function splitParagraphs(text) {
  // Keep fenced code blocks whole as a single paragraph.
  const out = [];
  let buf = [];
  let inFence = false;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (!inFence && line.trim() === '') {
      if (buf.length) out.push(buf.join('\n'));
      buf = [];
    } else buf.push(line);
  }
  if (buf.length) out.push(buf.join('\n'));
  return out;
}

function hardSplit(paragraph, maxChars) {
  if (paragraph.length <= maxChars) return [paragraph];
  const parts = [];
  const sentences = paragraph.split(/(?<=[.!?])\s+/);
  let cur = '';
  for (const s of sentences) {
    if ((cur + ' ' + s).length > maxChars && cur) {
      parts.push(cur);
      cur = s;
    } else cur = cur ? cur + ' ' + s : s;
    while (cur.length > maxChars) {
      parts.push(cur.slice(0, maxChars));
      cur = cur.slice(maxChars);
    }
  }
  if (cur) parts.push(cur);
  return parts;
}

export function chunkMarkdown(markdown, opts = {}) {
  const { maxChars, overlap, minChars } = { ...DEFAULT_CHUNK, ...opts };
  const chunks = [];
  for (const section of splitSections(markdown)) {
    const paras = splitParagraphs(section.text).flatMap((p) => hardSplit(p, maxChars));
    let cur = '';
    const flush = () => {
      if (cur.trim().length >= minChars || (cur.trim() && chunks.length === 0)) {
        chunks.push({ heading: section.trail.join(' > '), text: cur.trim() });
      }
    };
    for (const p of paras) {
      if (cur && (cur + '\n\n' + p).length > maxChars) {
        flush();
        const tail = cur.slice(-overlap);
        const cut = tail.indexOf(' ');
        cur = (cut >= 0 ? tail.slice(cut + 1) : tail) + '\n\n' + p;
      } else cur = cur ? cur + '\n\n' + p : p;
    }
    if (cur.trim()) {
      if (cur.trim().length < minChars && chunks.length && chunks[chunks.length - 1].heading === section.trail.join(' > ')) {
        chunks[chunks.length - 1].text += '\n\n' + cur.trim();
      } else flush();
    }
  }
  return chunks;
}

/**
 * Text pulled out of PDFs and books includes passages that are not prose: type
 * specimen pages ("abcdefghijklmnopqrstuvwxyz 1234567890"), tables of figures, running
 * headers, lone page numbers. Indexed, they match queries by accident and push real
 * passages down. This reports why a chunk is noise, or null when it reads as prose.
 *
 * The checks are about shape, not vocabulary, so they work in any language.
 */
export function noiseReason(text) {
  const tokens = String(text).split(/\s+/).filter(Boolean);
  if (!tokens.length) return 'empty';
  // A word: letters (with inner apostrophes or hyphens), optional surrounding punctuation.
  const words = tokens
    .map((t) => t.replace(/^[("'“‘[]+|[)"'”’\].,;:!?…]+$/g, ''))
    .filter((t) => /^\p{L}[\p{L}\p{M}'’-]*$/u.test(t) && t.length <= 24);
  const real = words.filter((w) => w.length >= 3);
  if (real.length < 8) return 'too little text';
  if (words.length / tokens.length < 0.5) return 'mostly numbers or symbols';
  const distinct = new Set(real.map((w) => w.toLowerCase())).size;
  if (real.length >= 20 && distinct / real.length < 0.3) return 'repeated words';
  // Specimen lines are long unbroken letter runs or strings of one- and two-letter pairs.
  const runs = tokens.filter((t) => t.length > 24 && !/^https?:|[/@]/.test(t)).length;
  if (runs / tokens.length > 0.08) return 'letter runs';
  if ((words.length - real.length) / words.length > 0.6) return 'letter pairs';
  return null;
}

/** Drop lines that are only a page number, which PDFs leave between paragraphs. */
export function stripPageNumbers(text) {
  return String(text).replace(/^[ \t]*\d{1,4}[ \t]*$\n?/gm, '');
}
