// Adding knowledge to a library scope.
//
//   ingest md <file>        markdown note        -> sources/<slug>.md
//   ingest pdf <file>       PDF text, per page   -> sources/<slug>.md
//   ingest epub <file>      book, by chapter     -> sources/<slug>.md
//   ingest url <url>        readable article     -> sources/<slug>.md
//   ingest example <dir>    UI example           -> examples/<type>/<id>/
//   ingest site <url>       live-site reference  -> references/<slug>/ (screenshots + measured facts)
//
// Everything lands in the global scope (~/.mudesign/library) unless --scope project.
// After writing, the scope's index is refreshed so the new item is searchable at once.
//
// `ingest site` never copies the site's code or text. It records measurements
// (fonts, sizes, colours, spacing) and screenshots; the written observations are
// added afterwards by Claude in its own words.

import fs from 'node:fs';
import path from 'node:path';
import { scopeRoot, ensureDir, slugify } from './paths.mjs';
import { parseFrontmatter, stringifyFrontmatter } from './frontmatter.mjs';
import { validateMeta } from './meta-schema.mjs';
import { importDep } from './deps.mjs';
import { buildIndex } from './indexer.mjs';
import { launchChromium } from './browser.mjs';
import { readEpub } from './epub.mjs';

const USER_AGENT = 'Mozilla/5.0 (compatible; mudesign-library/0.1; local design notes)';

function targetScope(opts) {
  const scope = opts.scope || 'global';
  if (!['global', 'project'].includes(scope)) {
    throw new Error('Ingest writes to --scope global (default) or --scope project. The bundled library is edited by plugin maintainers directly.');
  }
  return scope;
}

function list(v) {
  if (!v) return [];
  return (Array.isArray(v) ? v : String(v).split(',')).map((s) => s.trim()).filter(Boolean);
}

function uniquePath(dir, slug, ext, force) {
  let p = path.join(dir, slug + ext);
  if (force) return p;
  let n = 2;
  while (fs.existsSync(p)) p = path.join(dir, `${slug}-${n++}${ext}`);
  return p;
}

function writeSource(scope, opts, { title, kind, source, topics, body, extra = {} }) {
  const dir = ensureDir(path.join(scopeRoot(scope, opts), 'sources'));
  const file = uniquePath(dir, slugify(opts.slug || title), '.md', opts.force);
  const fm = {
    title,
    kind,
    source,
    topics: topics.length ? topics : undefined,
    ingested: new Date().toISOString().slice(0, 10),
    ...extra,
  };
  fs.writeFileSync(file, stringifyFrontmatter(fm, body.trim() + '\n'));
  return file;
}

async function refresh(scope, opts) {
  const r = await buildIndex(scope, opts);
  return { docs: r.docs, chunks: r.chunks, embedded: r.embedded, skipped: r.skipped || 0, mode: r.mode, errors: r.errors };
}

// ---------------------------------------------------------------- markdown

export async function ingestMarkdown(file, opts = {}) {
  const scope = targetScope(opts);
  const abs = path.resolve(file);
  const raw = fs.readFileSync(abs, 'utf8');
  const { data, body } = parseFrontmatter(raw);
  const heading = body.match(/^#\s+(.+)$/m)?.[1];
  const title = String(opts.title || data.title || heading || path.basename(abs, path.extname(abs)));
  const topics = [...new Set([...list(data.topics), ...list(data.tags), ...list(opts.topics)])];
  const out = writeSource(scope, opts, { title, kind: 'markdown', source: opts.source || path.basename(abs), topics, body });
  return { type: 'source', kind: 'markdown', title, scope, path: out, index: await refresh(scope, opts) };
}

// ---------------------------------------------------------------- pdf

export function cleanPdfText(text) {
  return String(text)
    .replace(/\r/g, '')
    .replace(/([a-z])-\n([a-z])/g, '$1$2') // re-join words hyphenated across lines
    .replace(/[ \t]+\n/g, '\n')
    .replace(/([^\n.:!?])\n(?!\n)([a-z(])/g, '$1 $2') // join soft-wrapped lines inside sentences
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function ingestPdf(file, opts = {}) {
  const scope = targetScope(opts);
  const abs = path.resolve(file);
  const { getDocumentProxy, extractText, getMeta } = await importDep('unpdf', 'PDF ingest');
  const pdf = await getDocumentProxy(new Uint8Array(fs.readFileSync(abs)));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  let metaTitle = null;
  try {
    metaTitle = (await getMeta(pdf))?.info?.Title || null;
  } catch {
    /* metadata is optional */
  }
  const pages = (Array.isArray(text) ? text : [text]).map(cleanPdfText);
  const nonEmpty = pages.filter((p) => p.length > 0).length;
  if (!nonEmpty) throw new Error('No extractable text in this PDF (it may be scanned images). OCR is not supported.');
  const title = String(opts.title || metaTitle || path.basename(abs, '.pdf'));
  const body = `# ${title}\n\n` + pages.map((p, i) => (p ? `## Page ${i + 1}\n\n${p}` : '')).filter(Boolean).join('\n\n');
  const out = writeSource(scope, opts, {
    title,
    kind: 'pdf',
    source: opts.source || path.basename(abs),
    topics: list(opts.topics),
    body,
    extra: { pages: totalPages },
  });
  return { type: 'source', kind: 'pdf', title, scope, path: out, pages: totalPages, index: await refresh(scope, opts) };
}

// ---------------------------------------------------------------- epub

export async function ingestEpub(file, opts = {}) {
  const scope = targetScope(opts);
  const abs = path.resolve(file);
  const book = await readEpub(abs);
  const title = String(opts.title || book.title || path.basename(abs, path.extname(abs)));
  const body = `# ${title}\n\n${book.author ? `_${book.author}_\n\n` : ''}${book.markdown}`;
  const out = writeSource(scope, opts, {
    title,
    kind: 'epub',
    source: opts.source || path.basename(abs),
    topics: list(opts.topics),
    body,
    extra: { author: book.author || undefined, language: book.language || undefined, chapters: book.chapters },
  });
  return {
    type: 'source',
    kind: 'epub',
    title,
    author: book.author,
    scope,
    path: out,
    chapters: book.chapters,
    words: book.words,
    index: await refresh(scope, opts),
  };
}

// ---------------------------------------------------------------- url

export async function htmlToMarkdown(html, url) {
  const { parseHTML } = await importDep('linkedom', 'URL ingest');
  const { Readability } = await importDep('@mozilla/readability', 'URL ingest');
  const TurndownMod = await importDep('turndown', 'URL ingest');
  const TurndownService = TurndownMod.default || TurndownMod;
  const { document } = parseHTML(html);
  const article = new Readability(document, { charThreshold: 200 }).parse();
  if (!article || !article.content) throw new Error(`Could not find readable article content at ${url}`);
  const td = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
  td.remove(['script', 'style', 'noscript', 'iframe', 'form']);
  let md = td.turndown(article.content);
  // Make relative links absolute so the note still works offline.
  md = md.replace(/\]\((?!https?:|mailto:|#)([^)\s]+)\)/g, (m, href) => {
    try {
      return `](${new URL(href, url).href})`;
    } catch {
      return m;
    }
  });
  return { title: article.title?.trim() || url, excerpt: article.excerpt || '', byline: article.byline || '', siteName: article.siteName || '', markdown: md };
}

export async function ingestUrl(url, opts = {}) {
  const scope = targetScope(opts);
  if (!/^https?:\/\//.test(url)) throw new Error('ingest url needs an http(s) URL');
  const res = await fetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' });
  if (!res.ok) throw new Error(`Fetching ${url} failed: HTTP ${res.status}`);
  const type = res.headers.get('content-type') || '';
  if (type.includes('application/pdf')) {
    const tmp = path.join(ensureDir(path.join(scopeRoot(scope, opts), '.tmp')), 'download.pdf');
    fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
    try {
      return await ingestPdf(tmp, { ...opts, source: url });
    } finally {
      fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
    }
  }
  const html = await res.text();
  const art = await htmlToMarkdown(html, res.url || url);
  const title = String(opts.title || art.title);
  const body = `# ${title}\n\n${art.byline ? `_${art.byline.trim()}_\n\n` : ''}${art.markdown}`;
  const out = writeSource(scope, opts, {
    title,
    kind: 'web',
    source: res.url || url,
    topics: list(opts.topics),
    body,
    extra: { site: art.siteName || new URL(url).hostname },
  });
  return { type: 'source', kind: 'web', title, scope, path: out, index: await refresh(scope, opts) };
}

// ---------------------------------------------------------------- example

export async function ingestExample(dirArg, opts = {}) {
  const scope = targetScope(opts);
  const srcDir = dirArg ? path.resolve(dirArg) : null;
  const metaFile = opts.meta ? path.resolve(opts.meta) : srcDir && path.join(srcDir, 'meta.json');
  if (!metaFile || !fs.existsSync(metaFile)) throw new Error('ingest example needs a folder with meta.json, or --meta <file> --code <file>');
  let meta;
  try {
    meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
  } catch (err) {
    throw new Error(`meta.json is not valid JSON: ${err.message}`);
  }
  const errors = validateMeta(meta);
  if (errors.length) {
    const e = new Error(`meta.json is invalid:\n- ${errors.join('\n- ')}`);
    e.code = 'INVALID_META';
    e.details = errors;
    throw e;
  }
  const codeSrc = opts.code ? path.resolve(opts.code) : srcDir && path.join(srcDir, meta.code || 'example.html');
  if (!codeSrc || !fs.existsSync(codeSrc)) throw new Error(`Example code file not found (${codeSrc || 'none given'}). Examples must include working code.`);
  const shotSrc = opts.screenshot ? path.resolve(opts.screenshot) : srcDir && ['screenshot.png', meta.screenshot].filter(Boolean).map((n) => path.join(srcDir, n)).find((p) => fs.existsSync(p));

  const id = slugify(opts.id || meta.name);
  const dest = path.join(scopeRoot(scope, opts), 'examples', meta.type, id);
  if (fs.existsSync(dest) && !opts.force) throw new Error(`An example with id "${id}" already exists at ${dest}. Pass --id <other> or --force.`);
  ensureDir(dest);
  const codeName = meta.code || path.basename(codeSrc);
  fs.copyFileSync(codeSrc, path.join(dest, codeName));
  const outMeta = { ...meta, code: codeName === 'example.html' ? undefined : codeName };
  if (shotSrc) {
    fs.copyFileSync(shotSrc, path.join(dest, 'screenshot.png'));
    outMeta.screenshot = 'screenshot.png';
  }
  fs.writeFileSync(path.join(dest, 'meta.json'), JSON.stringify(outMeta, null, 2) + '\n');
  return { type: 'example', kind: meta.type, title: meta.name, scope, path: dest, index: await refresh(scope, opts) };
}

// ---------------------------------------------------------------- site reference

// Runs inside the page. Collects measurements only; no markup or copy leaves the page
// except the page title.
/* c8 ignore start */
function collectFacts() {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
  };
  const tally = (map, key, weight = 1) => {
    if (!key) return;
    map.set(key, (map.get(key) || 0) + weight);
  };
  const top = (map, n = 8) =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([value, weight]) => ({ value, weight: Math.round(weight) }));
  const fonts = new Map();
  const sizes = new Map();
  const weights = new Map();
  const textColors = new Map();
  const bgColors = new Map();
  const spacing = new Map();
  const radii = new Map();
  const shadows = new Map();
  const maxWidths = new Map();
  const all = [...document.body.querySelectorAll('*')].slice(0, 6000);
  for (const el of all) {
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const ownText = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ');
    if (ownText.length > 1) {
      const w = ownText.length;
      tally(fonts, cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(), w);
      tally(sizes, cs.fontSize, w);
      tally(weights, cs.fontWeight, w);
      tally(textColors, cs.color, w);
    }
    if (cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) tally(bgColors, cs.backgroundColor, (r.width * r.height) / 1000);
    for (const p of ['paddingTop', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginBottom', 'rowGap', 'columnGap']) {
      const v = cs[p];
      if (v && v !== '0px' && v !== 'normal' && v !== 'auto') tally(spacing, v);
    }
    if (cs.borderTopLeftRadius !== '0px') tally(radii, cs.borderTopLeftRadius);
    if (cs.boxShadow && cs.boxShadow !== 'none') tally(shadows, cs.boxShadow);
    if (cs.maxWidth && cs.maxWidth !== 'none' && /px$/.test(cs.maxWidth) && parseFloat(cs.maxWidth) > 320) tally(maxWidths, cs.maxWidth);
  }
  const headings = [...document.querySelectorAll('h1,h2,h3')]
    .filter(visible)
    .slice(0, 12)
    .map((h) => {
      const cs = getComputedStyle(h);
      return { tag: h.tagName.toLowerCase(), font: cs.fontFamily.split(',')[0].replace(/["']/g, ''), size: cs.fontSize, weight: cs.fontWeight, lineHeight: cs.lineHeight, letterSpacing: cs.letterSpacing, transform: cs.textTransform };
    });
  const body = getComputedStyle(document.body);
  const controls = [...document.querySelectorAll('button, a[class*="btn"], a[class*="button"], [role="button"]')]
    .filter(visible)
    .slice(0, 6)
    .map((b) => {
      const cs = getComputedStyle(b);
      return { background: cs.backgroundColor, color: cs.color, radius: cs.borderRadius, padding: cs.padding, font: `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily.split(',')[0].replace(/["']/g, '')}`, border: cs.border };
    });
  return {
    title: document.title,
    viewport: { width: innerWidth, height: innerHeight },
    pageHeight: document.documentElement.scrollHeight,
    body: { font: body.fontFamily, size: body.fontSize, lineHeight: body.lineHeight, color: body.color, background: body.backgroundColor },
    fonts: top(fonts),
    fontSizes: top(sizes, 12),
    fontWeights: top(weights),
    textColors: top(textColors),
    backgroundColors: top(bgColors),
    spacing: top(spacing, 14),
    radii: top(radii),
    shadows: top(shadows, 4),
    maxWidths: top(maxWidths, 5),
    headings,
    controls,
    sectionCount: document.querySelectorAll('section, main > *').length,
  };
}
/* c8 ignore stop */

function factsMarkdown(f) {
  const row = (items) => (items.length ? items.map((x) => `\`${x.value}\` (${x.weight})`).join(', ') : '—');
  return [
    `- Page title: ${f.title || '—'}`,
    `- Measured at ${f.viewport.width}×${f.viewport.height}, page height ${f.pageHeight}px, ${f.sectionCount} top-level sections`,
    `- Body text: ${f.body.font.split(',')[0]} ${f.body.size} / ${f.body.lineHeight}, colour ${f.body.color} on ${f.body.background}`,
    `- Font families by amount of text: ${row(f.fonts)}`,
    `- Font sizes by amount of text: ${row(f.fontSizes)}`,
    `- Font weights: ${row(f.fontWeights)}`,
    `- Text colours: ${row(f.textColors)}`,
    `- Background colours by area: ${row(f.backgroundColors)}`,
    `- Spacing values in use: ${row(f.spacing)}`,
    `- Corner radii: ${row(f.radii)}`,
    `- Shadows: ${row(f.shadows)}`,
    `- Max-width containers: ${row(f.maxWidths)}`,
    '',
    '### Headings',
    ...f.headings.map((h) => `- ${h.tag}: ${h.font} ${h.size}, weight ${h.weight}, line-height ${h.lineHeight}, tracking ${h.letterSpacing}${h.transform !== 'none' ? ', ' + h.transform : ''}`),
    '',
    '### Buttons and button-like links',
    ...(f.controls.length ? f.controls.map((c) => `- ${c.font}; ${c.color} on ${c.background}; radius ${c.radius}; padding ${c.padding}`) : ['- none detected']),
  ].join('\n');
}

export async function ingestSite(url, opts = {}) {
  const scope = targetScope(opts);
  if (!/^https?:\/\//.test(url)) throw new Error('ingest site needs an http(s) URL');
  const browser = await launchChromium();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await page.goto(url, { waitUntil: 'load', timeout: 45000 });
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await page.evaluate(() => document.fonts?.ready);
    const facts = await page.evaluate(collectFacts);
    const title = String(opts.title || facts.title || new URL(url).hostname);
    const dir = path.join(scopeRoot(scope, opts), 'references', slugify(opts.slug || title));
    if (fs.existsSync(dir) && !opts.force) throw new Error(`A reference named "${path.basename(dir)}" exists. Use --slug or --force.`);
    ensureDir(dir);
    await page.screenshot({ path: path.join(dir, 'desktop.png'), fullPage: true, clip: undefined, timeout: 30000 }).catch(async () => {
      await page.screenshot({ path: path.join(dir, 'desktop.png') });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(dir, 'mobile.png'), fullPage: false });
    fs.writeFileSync(path.join(dir, 'facts.json'), JSON.stringify({ url, capturedAt: new Date().toISOString(), ...facts }, null, 2) + '\n');
    const body = [
      `# ${title}`,
      '',
      `Reference captured from ${url}. Screenshots: \`desktop.png\` (full page, 1440 wide) and \`mobile.png\` (390 wide, first screen).`,
      'No code or copy from the site is stored here — only measurements and our own observations.',
      '',
      '## Measured facts',
      '',
      factsMarkdown(facts),
      '',
      '## Observations',
      '',
      '<!-- To be written after looking at the screenshots: what makes this site work (composition, type, colour, rhythm, motion, tone),',
      'what is worth borrowing as an idea, and what would not fit. Use your own words; do not paste site copy. -->',
      '',
      '_Not written yet._',
      '',
    ].join('\n');
    fs.writeFileSync(
      path.join(dir, 'reference.md'),
      stringifyFrontmatter({ title, kind: 'site-reference', source: url, topics: list(opts.topics), captured: new Date().toISOString().slice(0, 10) }, body)
    );
    return {
      type: 'site-reference',
      title,
      scope,
      path: dir,
      files: ['reference.md', 'facts.json', 'desktop.png', 'mobile.png'].map((f) => path.join(dir, f)),
      note: 'Next: look at desktop.png and mobile.png and write the "Observations" section of reference.md in your own words, then run `index build`.',
      index: await refresh(scope, opts),
    };
  } finally {
    await browser.close();
  }
}

export async function ingest(kind, rest, opts) {
  const target = rest[0];
  switch (kind) {
    case 'md':
    case 'markdown':
      if (!target) throw new Error('Usage: ingest md <file>');
      return ingestMarkdown(target, opts);
    case 'pdf':
      if (!target) throw new Error('Usage: ingest pdf <file>');
      return ingestPdf(target, opts);
    case 'epub':
      if (!target) throw new Error('Usage: ingest epub <file>');
      return ingestEpub(target, opts);
    case 'url':
      if (!target) throw new Error('Usage: ingest url <url>');
      return ingestUrl(target, opts);
    case 'example':
      return ingestExample(target, opts);
    case 'site':
      if (!target) throw new Error('Usage: ingest site <url>');
      return ingestSite(target, opts);
    default:
      throw new Error('ingest needs one of: md, pdf, epub, url, example, site');
  }
}
