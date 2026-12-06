// Screenshots at standard viewports, plus the checks a reviewer would do first.
//
//   shot <url | file.html | dir> [--viewports mobile,tablet,desktop | 1280x800]
//        [--out dir] [--name base] [--path /route] [--full false] [--selector css]
//        [--theme dark] [--reduced-motion]
//
// A directory is served by a tiny static server (with index.html fallback, so built
// single-page apps work). Before each screenshot the page is scrolled to the bottom
// and back, so scroll-triggered reveal animations have run; otherwise a full-page
// shot would show sections still hidden. Each shot also reports horizontal overflow
// (the most common mobile bug), console errors and failed requests.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ensureDir, slugify } from './paths.mjs';
import { launchChromium } from './browser.mjs';

export const VIEWPORTS = {
  // isMobile stays off: with it, Chromium shrinks pages that overflow to fit the screen,
  // which hides exactly the horizontal-overflow bugs these shots are meant to show.
  mobile: { width: 390, height: 844, hasTouch: true, deviceScaleFactor: 2 },
  tablet: { width: 834, height: 1194, hasTouch: true, deviceScaleFactor: 2 },
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1 },
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain',
};

/** Serve a folder on 127.0.0.1. Unknown paths fall back to index.html (SPA routing). */
export function serveDir(dir) {
  const root = path.resolve(dir);
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(root, urlPath);
    if (!file.startsWith(root)) {
      res.writeHead(403);
      return res.end();
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
    if (!fs.existsSync(file)) {
      const looksLikeAsset = path.extname(urlPath) !== '';
      if (looksLikeAsset) {
        res.writeHead(404);
        return res.end('not found');
      }
      file = path.join(root, 'index.html');
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` })));
}

function parseViewports(v) {
  const names = String(v || 'mobile,tablet,desktop').split(',').map((s) => s.trim()).filter(Boolean);
  return names.map((n) => {
    if (VIEWPORTS[n]) return { name: n, ...VIEWPORTS[n] };
    const m = n.match(/^(\d+)x(\d+)$/);
    if (m) return { name: n, width: Number(m[1]), height: Number(m[2]), deviceScaleFactor: 1 };
    throw new Error(`Unknown viewport "${n}". Use mobile, tablet, desktop or WIDTHxHEIGHT.`);
  });
}

async function scrollThrough(page) {
  await page.evaluate(async () => {
    // Smooth scrolling would leave the page mid-scroll at capture time (sticky headers then
    // appear halfway down the shot), so force instant scrolling while we move around.
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    const step = Math.max(200, Math.floor(innerHeight * 0.7));
    const delay = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      scrollTo(0, y);
      await delay(90);
    }
    scrollTo(0, document.documentElement.scrollHeight);
    await delay(250);
    scrollTo(0, 0);
    await delay(150);
    root.style.scrollBehavior = previous;
  });
  await settleAnimations(page);
}

/** Wait (max 3 s) for finite CSS/WAAPI animations, e.g. reveal-on-scroll entrances, to finish. */
async function settleAnimations(page) {
  await page.evaluate(async () => {
    const finite = () => document.getAnimations().filter((a) => {
      const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
      return a.playState === 'running' && t && Number.isFinite(t.endTime);
    });
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      const running = finite();
      if (!running.length) break;
      await Promise.race([Promise.all(running.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 400))]);
    }
  });
}

export async function shot(target, opts = {}) {
  let url = target;
  let served = null;
  let name = opts.name;
  if (!/^https?:\/\//.test(target)) {
    const abs = path.resolve(target);
    if (!fs.existsSync(abs)) throw new Error(`Nothing at ${abs}`);
    if (fs.statSync(abs).isDirectory()) {
      served = await serveDir(abs);
      url = served.url + (opts.path || '/');
      name ||= slugify(opts.path && opts.path !== '/' ? opts.path : path.basename(abs));
    } else {
      url = pathToFileURL(abs).href;
      name ||= slugify(path.basename(abs, path.extname(abs)));
    }
  } else {
    name ||= slugify(new URL(target).pathname.replace(/\/$/, '') || new URL(target).hostname);
  }
  const outDir = ensureDir(path.resolve(opts.out || path.join('.mudesign', 'shots')));
  const fullPage = String(opts.full ?? 'true') !== 'false';
  const viewports = parseViewports(opts.viewports);
  const browser = await launchChromium();
  const shots = [];
  const consoleErrors = [];
  const failedRequests = [];
  try {
    for (const vp of viewports) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: opts.scale ? Number(opts.scale) : vp.deviceScaleFactor,
        isMobile: Boolean(vp.isMobile),
        hasTouch: Boolean(vp.hasTouch),
        colorScheme: opts.theme === 'dark' ? 'dark' : 'light',
        reducedMotion: opts.reducedMotion ? 'reduce' : 'no-preference',
      });
      const page = await context.newPage();
      page.on('console', (m) => m.type() === 'error' && consoleErrors.push(`[${vp.name}] ${m.text()}`));
      page.on('pageerror', (e) => consoleErrors.push(`[${vp.name}] ${e.message}`));
      page.on('response', (r) => r.status() >= 400 && failedRequests.push(`[${vp.name}] ${r.status()} ${r.url()}`));
      await page.goto(url, { waitUntil: 'load', timeout: 45000 });
      await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
      if (opts.theme === 'dark') await page.evaluate(() => { document.documentElement.classList.add('dark'); document.documentElement.dataset.theme = 'dark'; });
      await page.evaluate(() => document.fonts?.ready);
      if (fullPage && !opts.selector) await scrollThrough(page);
      await page.waitForTimeout(Number(opts.wait) || 500);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        height: document.documentElement.scrollHeight,
      }));
      const file = path.join(outDir, `${name}-${vp.name}${opts.theme === 'dark' ? '-dark' : ''}.png`);
      if (opts.selector) {
        // Bring the element into view first so scroll-triggered reveals run, and let them finish.
        await page.locator(opts.selector).first().scrollIntoViewIfNeeded({ timeout: 15000 });
        await page.waitForTimeout(150);
        await settleAnimations(page);
        // Sticky/fixed bars would be painted over the element while Playwright scrolls it into view.
        await page.evaluate((sel) => {
          const target = document.querySelector(sel);
          for (const el of document.querySelectorAll('body *')) {
            const pos = getComputedStyle(el).position;
            if ((pos === 'sticky' || pos === 'fixed') && target && !el.contains(target) && !target.contains(el)) el.style.visibility = 'hidden';
          }
        }, opts.selector);
        await page.locator(opts.selector).first().screenshot({ path: file, timeout: 15000 });
      }
      else await page.screenshot({ path: file, fullPage, timeout: 45000 });
      shots.push({
        viewport: vp.name,
        width: vp.width,
        height: fullPage ? metrics.height : vp.height,
        file,
        overflowX: metrics.scrollWidth > metrics.clientWidth + 1,
        scrollWidth: metrics.scrollWidth,
      });
      await context.close();
    }
  } finally {
    await browser.close();
    served?.server.close();
  }
  return { url, shots, consoleErrors, failedRequests };
}
