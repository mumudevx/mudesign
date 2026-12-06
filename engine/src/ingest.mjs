// Adding knowledge to a library scope.
//
//   ingest md <file>        markdown note        -> sources/<slug>.md
//   ingest pdf <file>       PDF text, per page   -> sources/<slug>.md
//   ingest epub <file>      book, by chapter     -> sources/<slug>.md
//   ingest url <url>        readable article     -> sources/<slug>.md
//   ingest example <dir>    UI example           -> examples/<type>/<id>/
//   ingest site <url>       live-site reference  -> references/<slug>/ (screenshots + measured facts)
//   ingest image <file|dir> picture of a UI      -> references/<slug>/ (the image + a written note)
//
// Everything lands in the global scope (~/.mudesign/library) unless --scope project.
// After writing, the scope's index is refreshed so the new item is searchable at once.
//
// `ingest site` never copies the site's code or text. It records measurements
// (fonts, sizes, colours, spacing) and screenshots; the written observations are
// added afterwards by Claude in its own words.

import fs from 'node:fs';
import crypto from 'node:crypto';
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

/**
 * Wait until the page stops changing: its text and height hold still for a moment.
 * Many sites open with a preloader or an intro animation; capturing before it ends
 * records the loader, not the site.
 */
async function waitForSettle(page, { timeout = 20000, quietMs = 1200 } = {}) {
  const sample = () =>
    page.evaluate(() => `${document.documentElement.scrollHeight}:${(document.body?.innerText || '').length}:${document.querySelectorAll('*').length}`).catch(() => '');
  const start = Date.now();
  let last = await sample();
  let quietSince = Date.now();
  while (Date.now() - start < timeout) {
    await page.waitForTimeout(300);
    const now = await sample();
    if (now !== last) {
      last = now;
      quietSince = Date.now();
    } else if (Date.now() - quietSince >= quietMs) return true;
  }
  return false;
}

/** Wait until the page stops scrolling (smooth-scroll libraries keep easing after the input). */
async function waitForScrollRest(page, timeout = 4000) {
  const start = Date.now();
  let last = await page.evaluate(() => window.scrollY);
  let still = 0;
  while (Date.now() - start < timeout) {
    await page.waitForTimeout(150);
    const now = await page.evaluate(() => window.scrollY);
    still = Math.abs(now - last) < 1 ? still + 1 : 0;
    last = now;
    if (still >= 3) break;
  }
  return last;
}

/**
 * Bring the page to a scroll position. Wheel input comes first, because that is what
 * smooth-scroll libraries and scroll-driven scenes listen to. Some of them damp the
 * wheel heavily, or ignore it in a headless browser, so a direct jump follows once the
 * easing has come to rest (a jump made mid-ease is overwritten by the library).
 */
async function scrollToStop(page, target, viewport) {
  const near = (y) => Math.abs(y - target) <= viewport / 4;
  const current = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, target - current);
  let y = await waitForScrollRest(page);
  for (let attempt = 0; attempt < 3 && !near(y); attempt++) {
    await page.evaluate((to) => window.scrollTo(0, to), target);
    y = await waitForScrollRest(page);
  }
  // Give reveal animations triggered by the new position time to play.
  await page.waitForTimeout(700);
  return y;
}

/**
 * Scroll through the page the way a visitor would and save what is on screen at each
 * stop. A single full-page image misses content that only appears on scroll (reveals,
 * pinned scenes, lazy images); the frames show the site as it is actually seen.
 * Uses wheel events so smooth-scroll libraries respond.
 */
async function captureFrames(page, dir, prefix, maxFrames) {
  const { height, viewport } = await page.evaluate(() => ({ height: document.documentElement.scrollHeight, viewport: window.innerHeight }));
  const stops = Math.max(1, Math.min(maxFrames, Math.ceil(height / viewport)));
  const step = stops > 1 ? (height - viewport) / (stops - 1) : 0;
  const files = [];
  let lastY = -1;
  for (let i = 0; i < stops; i++) {
    const target = Math.round(i * step);
    if (i > 0) await scrollToStop(page, target, viewport);
    const y = await page.evaluate(() => Math.round(window.scrollY));
    if (y === lastY) break; // the page did not move: nothing new to see
    lastY = y;
    const name = `${prefix}-${String(files.length + 1).padStart(2, '0')}.png`;
    await page.screenshot({ path: path.join(dir, name) });
    files.push(name);
  }
  return files;
}

/** True when the page is taller than the screen but does not move when scrolled. */
async function scrollIsLocked(page) {
  const tall = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 80);
  if (!tall) return false;
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(200, 200);
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(900);
  let moved = await page.evaluate(() => window.scrollY > 0);
  if (!moved) {
    await page.evaluate(() => window.scrollTo(0, 400));
    await page.waitForTimeout(300);
    // A page that scrolls programmatically but keeps `overflow: hidden` is still showing a cover.
    moved = await page.evaluate(() => window.scrollY > 0 && ![document.documentElement, document.body].some((el) => getComputedStyle(el).overflowY === 'hidden'));
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  return !moved;
}

/**
 * Cookie and consent banners sit over every frame, and on a phone they cover a third
 * of the screen. Press the banner's own button: "decline" when it has one, otherwise
 * "accept". Only buttons inside a fixed or sticky layer are considered, so a call to
 * action in the page itself is never pressed. Returns the label pressed, or null.
 */
async function dismissConsent(page) {
  const label = await page
    .evaluate(() => {
      const decline = /^(no,? thanks?|reject( all)?|decline( all)?|deny|refuse( all)?|disagree|(only |use )?(necessary|essential)( cookies)?( only)?|continue without accepting)$/i;
      const accept = /^(accept( all)?( cookies)?|allow( all)?( cookies)?|agree|i agree|got it|ok(ay)?|understood)$/i;
      const overlaid = (el) => {
        for (let n = el; n && n !== document.body; n = n.parentElement) {
          const pos = getComputedStyle(n).position;
          if (pos === 'fixed' || pos === 'sticky') return /cookie|consent|privacy|analytics|gdpr/i.test(n.innerText || '');
        }
        return false;
      };
      const buttons = [...document.querySelectorAll('button, [role="button"], a')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && overlaid(el);
      });
      const text = (el) => (el.innerText || '').replace(/\s+/g, ' ').trim();
      const pick = buttons.find((el) => decline.test(text(el))) || buttons.find((el) => accept.test(text(el)));
      if (!pick) return null;
      pick.click();
      return text(pick);
    })
    .catch(() => null);
  if (label) await page.waitForTimeout(600);
  return label;
}

/**
 * Some sites open on a cover that waits for the visitor ("click to enter", an intro
 * to dismiss) and lock scrolling until then. Try what a visitor would try. Returns
 * null when there was no cover, a short description when one was opened, or 'locked'
 * when nothing worked.
 */
async function openEntryCover(page, clickSelector) {
  if (clickSelector) {
    await page.locator(String(clickSelector)).first().click({ timeout: 8000 });
    await page.waitForTimeout(1500);
    await waitForSettle(page, { timeout: 12000 });
    return (await scrollIsLocked(page)) ? 'locked' : `opened by clicking ${clickSelector}`;
  }
  if (!(await scrollIsLocked(page))) return null;
  const size = page.viewportSize();
  const attempts = [
    ['a click in the middle of the screen', () => page.mouse.click(size.width / 2, size.height / 2)],
    ['the Enter key', () => page.keyboard.press('Enter')],
    ['the Space key', () => page.keyboard.press('Space')],
  ];
  for (const [what, act] of attempts) {
    await act().catch(() => {});
    await page.waitForTimeout(1500);
    await waitForSettle(page, { timeout: 12000 });
    if (!(await scrollIsLocked(page))) return `opened by ${what}`;
  }
  return 'locked';
}

async function openPage(page, url) {
  // `load` can hang on sites that keep streaming media; the DOM being ready is enough to go on.
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForLoadState('load', { timeout: 30000 }).catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  return waitForSettle(page);
}

// Page titles that say nothing about the site; the hostname is a better name.
const GENERIC_TITLE = /^(main|home|homepage|index|welcome|untitled|loading\b.*|document)?$/i;

export async function ingestSite(url, opts = {}) {
  const scope = targetScope(opts);
  if (!/^https?:\/\//.test(url)) throw new Error('ingest site needs an http(s) URL');
  const browser = await launchChromium();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const settled = await openPage(page, url);
    const cover = await openEntryCover(page, opts.click);
    const consent = await dismissConsent(page);
    const host = new URL(url).hostname.replace(/^www\./, '');
    const pageTitle = await page.title().catch(() => '');
    const title = String(opts.title || (GENERIC_TITLE.test(pageTitle.trim()) ? host : pageTitle.trim()));
    const dir = path.join(scopeRoot(scope, opts), 'references', slugify(opts.slug || title));
    if (fs.existsSync(dir) && !opts.force) throw new Error(`A reference named "${path.basename(dir)}" exists. Use --slug or --force.`);
    ensureDir(dir);

    // Walk the page first: this also triggers lazy content, so the measurements and the
    // full-page image that follow see the finished page.
    const desktopFrames = await captureFrames(page, dir, 'desktop', 12);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    const facts = await page.evaluate(collectFacts);
    await page.screenshot({ path: path.join(dir, 'desktop.png'), fullPage: true, timeout: 30000 }).catch(async () => {
      await page.screenshot({ path: path.join(dir, 'desktop.png') });
    });

    // A fresh page at phone size, so the site lays itself out for mobile from the start.
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    let mobileFrames = [];
    try {
      await openPage(phone, url);
      await openEntryCover(phone, opts.click).catch(() => null);
      await dismissConsent(phone);
      await phone.screenshot({ path: path.join(dir, 'mobile.png') });
      mobileFrames = await captureFrames(phone, dir, 'mobile', 6);
    } finally {
      await phone.close();
    }

    fs.writeFileSync(path.join(dir, 'facts.json'), JSON.stringify({ url, capturedAt: new Date().toISOString(), settled, cover, consent, ...facts }, null, 2) + '\n');
    const body = [
      `# ${title}`,
      '',
      `Reference captured from ${url}.`,
      '',
      `- \`desktop-01.png\` … \`desktop-${String(desktopFrames.length).padStart(2, '0')}.png\`: what is on screen at ${desktopFrames.length} stops while scrolling, 1440 wide. Start here; they show the site as a visitor sees it.`,
      `- \`mobile-01.png\` … \`mobile-${String(mobileFrames.length).padStart(2, '0')}.png\`: the same at 390 wide. \`mobile.png\` is the first screen.`,
      '- `desktop.png`: the whole page in one image. Content that only appears while scrolling can be missing from it.',
      '',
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
      settled,
      cover,
      consent,
      files: ['reference.md', 'facts.json', 'desktop.png', 'mobile.png', ...desktopFrames, ...mobileFrames].map((f) => path.join(dir, f)),
      frames: { desktop: desktopFrames, mobile: mobileFrames },
      note:
        'Next: look at the desktop-NN.png and mobile-NN.png frames in order and write the "Observations" section of reference.md in your own words, then run `index build`.' +
        (cover === 'locked'
          ? ' The site opens on a cover that did not respond to a click or a key press, so the frames may only show that cover. Look at desktop-01.png, find what a visitor has to press, and run again with --click "<selector or text=Label>" --force.'
          : cover
            ? ` The site opens on a cover (${cover}); the frames show what comes after it.`
            : '') +
        (consent ? ` A cookie banner was closed with its "${consent}" button.` : '') +
        (settled ? '' : ' The page was still changing when it was captured (an endless animation or a slow loader); check that the frames show real content.'),
      index: await refresh(scope, opts),
    };
  } finally {
    await browser.close();
  }
}

// ---------------------------------------------------------------- image

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

/** Pixel size of a PNG, JPEG, GIF or WebP, read from its header. Null if unknown. */
export function imageSize(buf) {
  try {
    if (buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (buf.toString('ascii', 0, 3) === 'GIF') return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
    if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const kind = buf.toString('ascii', 12, 16);
      if (kind === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      if (kind === 'VP8L') {
        const b = buf.readUInt32LE(21);
        return { width: 1 + (b & 0x3fff), height: 1 + ((b >> 14) & 0x3fff) };
      }
    }
    if (buf.readUInt16BE(0) === 0xffd8) {
      let off = 2;
      while (off + 9 < buf.length) {
        if (buf[off] !== 0xff) return null;
        const marker = buf[off + 1];
        // Start-of-frame markers carry the size; skip the ones that are not frames.
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { width: buf.readUInt16BE(off + 7), height: buf.readUInt16BE(off + 5) };
        }
        off += 2 + buf.readUInt16BE(off + 2);
      }
    }
  } catch {
    /* fall through */
  }
  return null;
}

function listImages(dir, base = dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (ent.name.startsWith('.')) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...listImages(p, base));
    else if (IMAGE_EXT.has(path.extname(ent.name).toLowerCase())) out.push({ file: p, folder: path.relative(base, dir).split(path.sep).join('/') });
  }
  return out;
}

/** Image hashes already in a scope, so a folder can be ingested again as it grows. */
function knownImages(root) {
  const known = new Map();
  const refs = path.join(root, 'references');
  if (!fs.existsSync(refs)) return known;
  for (const ent of fs.readdirSync(refs, { withFileTypes: true })) {
    const note = path.join(refs, ent.name, 'reference.md');
    if (!ent.isDirectory() || !fs.existsSync(note)) continue;
    const { data } = parseFrontmatter(fs.readFileSync(note, 'utf8'));
    if (data.image_sha) known.set(String(data.image_sha), `references/${ent.name}`);
  }
  return known;
}

const IMAGE_NOTE_STUB = [
  '## What it is',
  '',
  '_Not written yet._',
  '',
  '<!-- Written after looking at the image, in our own words. Suggested sections:',
  '## What it is — the kind of element or screen and what it is for.',
  '## Layout — structure, alignment, proportions, spacing rhythm, density.',
  '## Typography — families or their character, scale, weight contrast, case.',
  '## Colour — palette roles, contrast, where the accent is spent.',
  '## What makes it work — the two or three decisions that give it its quality.',
  '## When to use — concrete situations where this approach fits.',
  '## When not to use — where it would fail.',
  'Describe the design; do not transcribe its copy. -->',
  '',
].join('\n');

function writeImageReference(file, scope, opts, known, folder = '') {
  const root = scopeRoot(scope, opts);
  const buf = fs.readFileSync(file);
  const sha = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
  if (known.has(sha) && !opts.force) return { skipped: true, reason: 'already in the library', existing: known.get(sha), file };
  const ext = path.extname(file).toLowerCase();
  const base = path.basename(file, path.extname(file));
  const title = String(opts.title || base.replace(/[-_]+/g, ' ').trim());
  let dir = path.join(root, 'references', slugify(opts.slug || title));
  if (fs.existsSync(dir) && !opts.force) {
    let n = 2;
    while (fs.existsSync(`${dir}-${n}`)) n++;
    dir = `${dir}-${n}`;
  }
  ensureDir(dir);
  const imageName = `image${ext}`;
  fs.copyFileSync(file, path.join(dir, imageName));
  const size = imageSize(buf);
  let notes = null;
  if (opts.notes) {
    notes = parseFrontmatter(fs.readFileSync(path.resolve(String(opts.notes)), 'utf8')).body.trim();
    if (notes.split(/\s+/).length < 30) throw new Error('--notes file is too short to be a useful description (write at least a few sentences).');
    notes = notes.replace(/^#\s+.+\n+/, '');
  }
  const body = [
    `# ${title}`,
    '',
    `Picture of a UI kept as a reference: \`${imageName}\`${size ? ` (${size.width}×${size.height})` : ''}. Open the image to see it; the note below is what search reads.`,
    '',
    notes || IMAGE_NOTE_STUB,
    '',
  ].join('\n');
  const element = opts.element ? String(opts.element) : undefined;
  fs.writeFileSync(
    path.join(dir, 'reference.md'),
    stringifyFrontmatter(
      {
        title,
        kind: 'image-reference',
        element,
        source: opts.source ? String(opts.source) : path.basename(file),
        topics: [...new Set([...(element ? [element] : []), ...list(opts.topics)])],
        folder: folder || undefined,
        image: imageName,
        width: size?.width,
        height: size?.height,
        image_sha: sha,
        captured: new Date().toISOString().slice(0, 10),
      },
      body
    )
  );
  known.set(sha, `references/${path.basename(dir)}`);
  return {
    id: `references/${path.basename(dir)}`,
    title,
    path: dir,
    image: path.join(dir, imageName),
    note: path.join(dir, 'reference.md'),
    folder: folder || undefined,
    size,
    described: Boolean(notes),
  };
}

export async function ingestImage(target, opts = {}) {
  const scope = targetScope(opts);
  const abs = path.resolve(target);
  if (!fs.existsSync(abs)) throw new Error(`No such file or folder: ${target}`);
  const known = knownImages(scopeRoot(scope, opts));
  const next = 'Next: open each image, write its note in reference.md in your own words (replace the "Not written yet" stub), then run `index build`.';
  if (fs.statSync(abs).isDirectory()) {
    if (opts.title || opts.notes || opts.slug) throw new Error('--title, --slug and --notes describe one image; they cannot be used with a folder.');
    const images = listImages(abs);
    if (!images.length) throw new Error('No images (png, jpg, webp, gif) in that folder.');
    const results = images.map((i) => writeImageReference(i.file, scope, opts, known, i.folder));
    const added = results.filter((r) => !r.skipped);
    return {
      type: 'image-reference',
      scope,
      added,
      skipped: results.filter((r) => r.skipped),
      note: added.length ? next : 'Nothing new: every image in the folder is already in the library.',
      index: added.length ? await refresh(scope, opts) : null,
    };
  }
  if (!IMAGE_EXT.has(path.extname(abs).toLowerCase())) throw new Error('ingest image accepts png, jpg, webp and gif files.');
  const r = writeImageReference(abs, scope, opts, known);
  if (r.skipped) return { type: 'image-reference', scope, added: [], skipped: [r], note: `This image is already in the library as ${r.existing}. Use --force to add it again.`, index: null };
  return { type: 'image-reference', scope, added: [r], skipped: [], note: r.described ? 'Added with its note; it is searchable now.' : next, index: await refresh(scope, opts) };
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
    case 'image':
      if (!target) throw new Error('Usage: ingest image <file | folder>');
      return ingestImage(target, opts);
    default:
      throw new Error('ingest needs one of: md, pdf, epub, url, example, site, image');
  }
}
