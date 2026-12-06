// WCAG 2.x AA contrast check over semantic colour pairs, in every theme mode.
//
// Pairs come from $extensions.mudesign.contrast in tokens.json. On top of that, a
// few pairs are inferred from naming so a forgotten list still catches the worst
// problems:
//   - <group>.fg or <group>.on-* is checked against <group>.default (e.g. accent.fg on accent)
//   - fg / fg.muted are checked against canvas and surface
// Required ratios: text 4.5:1, large-text 3:1 (24px+ or 18.66px+ bold), ui 3:1
// (component boundaries, focus rings, icons that carry meaning — WCAG 1.4.11).

import { flatten, makeResolver, modesOf, contrastPairsOf, readTokens } from './tokens.mjs';
import { parseColor, contrastRatio, over, toHex } from './color.mjs';

export const REQUIRED = { text: 4.5, 'large-text': 3, ui: 3 };

function mergeMode(doc, mode) {
  const base = flatten(Object.fromEntries(Object.entries(doc).filter(([k]) => !k.startsWith('$'))));
  if (!mode) return base;
  const merged = new Map(base);
  for (const [p, t] of flatten(modesOf(doc)[mode] || {})) {
    const b = base.get(p);
    if (b) merged.set(p, { ...b, value: t.value });
  }
  return merged;
}

function inferPairs(tokens) {
  const colors = [...tokens.values()].filter((t) => t.path[0] === 'semantic' && t.type === 'color');
  const has = (p) => tokens.has(p);
  const pairs = [];
  for (const t of colors) {
    const last = t.path[t.path.length - 1];
    if (last === 'fg' || last.startsWith('on-')) {
      const parent = t.path.slice(0, -1).join('.');
      const bg = has(`${parent}.default`) ? `${parent}.default` : has(parent) ? parent : null;
      if (bg) pairs.push({ fg: t.path.join('.'), bg, use: 'text', inferred: true });
    }
  }
  const fgs = ['semantic.color.fg.default', 'semantic.color.fg', 'semantic.color.fg.muted'].filter(has);
  const bgs = ['semantic.color.canvas.default', 'semantic.color.canvas', 'semantic.color.surface.default', 'semantic.color.surface'].filter(has);
  for (const fg of fgs) for (const bg of bgs) pairs.push({ fg, bg, use: 'text', inferred: true });
  return pairs;
}

export function checkContrast(doc, { mode = 'all' } = {}) {
  const modes = mode === 'all' ? ['light', ...Object.keys(modesOf(doc))] : [mode];
  const explicit = contrastPairsOf(doc).map((p) => ({ use: 'text', ...p }));
  const checks = [];
  const warnings = [];
  for (const m of modes) {
    const tokens = mergeMode(doc, m === 'light' ? null : m);
    const resolve = makeResolver(tokens);
    const seen = new Set(explicit.map((p) => `${p.fg}|${p.bg}`));
    const pairs = [...explicit, ...inferPairs(tokens).filter((p) => !seen.has(`${p.fg}|${p.bg}`) && seen.add(`${p.fg}|${p.bg}`))];
    if (!explicit.length && m === modes[0]) warnings.push('no $extensions.mudesign.contrast pairs listed; only inferred pairs were checked');
    const canvasTok = ['semantic.color.canvas.default', 'semantic.color.canvas'].find((p) => tokens.has(p));
    const canvas = canvasTok ? parseColor(resolve(tokens.get(canvasTok).value)) : { r: 1, g: 1, b: 1, a: 1 };
    for (const pair of pairs) {
      const fgT = tokens.get(pair.fg);
      const bgT = tokens.get(pair.bg);
      if (!fgT || !bgT) {
        warnings.push(`[${m}] pair ${pair.fg} / ${pair.bg}: token missing`);
        continue;
      }
      let fg;
      let bg;
      try {
        fg = parseColor(resolve(fgT.value));
        bg = parseColor(resolve(bgT.value));
      } catch (err) {
        warnings.push(`[${m}] ${pair.fg} / ${pair.bg}: ${err.message}`);
        continue;
      }
      if (!fg || !bg) {
        warnings.push(`[${m}] ${pair.fg} / ${pair.bg}: unreadable colour`);
        continue;
      }
      const solidBg = bg.a < 1 ? over(bg, canvas) : bg;
      const solidFg = fg.a < 1 ? over(fg, solidBg) : fg;
      const ratio = contrastRatio(solidFg, solidBg);
      const required = REQUIRED[pair.use] ?? 4.5;
      checks.push({
        mode: m,
        fg: pair.fg,
        bg: pair.bg,
        use: pair.use,
        inferred: Boolean(pair.inferred),
        fgHex: toHex(solidFg),
        bgHex: toHex(solidBg),
        ratio: Math.floor(ratio * 100) / 100,
        required,
        pass: ratio >= required,
      });
    }
  }
  const failures = checks.filter((c) => !c.pass);
  return { pass: failures.length === 0, checks, failures, warnings };
}

export function contrastFile(file, opts = {}) {
  return { file, ...checkContrast(readTokens(file), opts) };
}
