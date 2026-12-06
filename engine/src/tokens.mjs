// Design tokens: DTCG JSON in, CSS variables and a Tailwind v4 theme out.
//
// tokens.json is the single source of truth. Conventions (full guide in
// references/design-system-spec.md):
//
//   primitive.*   raw palette and scales: color.sand.100, space.4, radius.2 ...
//   semantic.*    roles that components use: color.canvas, color.fg.muted, radius.control
//                 Semantic tokens should reference primitives ("{primitive.color.sand.100}").
//   component.*   optional, per-component decisions that reference semantic tokens.
//   $extensions.mudesign.modes.<mode>   overrides for other themes (e.g. dark), mirroring
//                 the paths they replace: { "semantic": { "color": { "canvas": { "$value": "…" } } } }
//   $extensions.mudesign.contrast       pairs to check: [{ "fg": "semantic.color.fg", "bg": "semantic.color.canvas", "use": "text" }]
//
// CSS variable name = "--ds-" + path without the layer, joined with "-", with a
// trailing "default" dropped:  semantic.color.fg.default -> --ds-color-fg,
// primitive.color.sand.100 -> --ds-color-sand-100, component.button.radius -> --ds-button-radius.
//
// The Tailwind theme (tokens.theme.css) maps semantic tokens into Tailwind
// namespaces with `@theme inline`, so `bg-canvas`, `text-fg-muted`, `rounded-control`,
// `shadow-raised`, `font-display`, `text-body` all read the live CSS variables and
// switch with the theme. The default Tailwind palette is removed on purpose so
// generated code can only use on-system colours.

import fs from 'node:fs';
import path from 'node:path';
import { parseColor, colorToCss } from './color.mjs';

export const LAYERS = ['primitive', 'semantic', 'component'];
export const TYPES = ['color', 'dimension', 'fontFamily', 'fontWeight', 'duration', 'cubicBezier', 'number', 'shadow', 'typography'];
const FONT_WEIGHT_NAMES = ['thin', 'hairline', 'extra-light', 'ultra-light', 'light', 'normal', 'regular', 'book', 'medium', 'semi-bold', 'demi-bold', 'bold', 'extra-bold', 'ultra-bold', 'black', 'heavy', 'extra-black', 'ultra-black'];

const isAlias = (v) => typeof v === 'string' && /^\{[^{}]+\}$/.test(v.trim());
const aliasPath = (v) => v.trim().slice(1, -1);

/** Flatten a token tree into Map<path, token>. Group $type is inherited per DTCG. */
export function flatten(tree, { prefix = [], inheritedType } = {}) {
  const out = new Map();
  const walk = (node, p, type) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    const ownType = node.$type || type;
    if ('$value' in node) {
      out.set(p.join('.'), { path: p, type: ownType, value: node.$value, description: node.$description, extensions: node.$extensions });
      return;
    }
    for (const [k, child] of Object.entries(node)) {
      if (k.startsWith('$')) continue;
      walk(child, [...p, k], ownType);
    }
  };
  walk(tree, prefix, inheritedType);
  return out;
}

export function cssVarName(p) {
  const parts = (LAYERS.includes(p[0]) ? p.slice(1) : p).slice();
  if (parts.length > 1 && parts[parts.length - 1] === 'default') parts.pop();
  return '--ds-' + parts.join('-').replace(/[^a-zA-Z0-9-]/g, '-');
}

function modesOf(doc) {
  return doc?.$extensions?.mudesign?.modes || {};
}

function contrastPairsOf(doc) {
  return doc?.$extensions?.mudesign?.contrast || [];
}

/** Resolve a token's value, following aliases (also inside composite values). */
export function makeResolver(tokens) {
  const resolve = (value, seen = []) => {
    if (isAlias(value)) {
      const target = aliasPath(value);
      if (seen.includes(target)) throw new Error(`circular reference: ${[...seen, target].join(' -> ')}`);
      const t = tokens.get(target);
      if (!t) throw new Error(`broken reference {${target}}`);
      return resolve(t.value, [...seen, target]);
    }
    if (Array.isArray(value)) return value.map((v) => resolve(v, seen));
    if (value && typeof value === 'object' && !('colorSpace' in value)) {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolve(v, seen)]));
    }
    return value;
  };
  return resolve;
}

// ------------------------------------------------------------------ value checks

function checkDimension(v) {
  if (typeof v === 'number') return v === 0 ? null : 'dimension numbers need a unit (use "16px" or {"value":16,"unit":"px"})';
  if (v && typeof v === 'object') return typeof v.value === 'number' && ['px', 'rem', 'em', '%', 'vw', 'vh', 'ch', 'dvh', 'svh'].includes(v.unit) ? null : 'dimension object needs numeric value and unit px|rem|em|%|vw|vh|ch';
  return /^(-?\d*\.?\d+(px|rem|em|%|vw|vh|ch|dvh|svh)|0|clamp\(.+\)|min\(.+\)|max\(.+\)|calc\(.+\))$/.test(String(v).trim()) ? null : `"${v}" is not a dimension`;
}

function checkValue(type, v) {
  switch (type) {
    case 'color':
      return parseColor(v) ? null : `"${typeof v === 'object' ? JSON.stringify(v) : v}" is not a colour the engine can read`;
    case 'dimension':
      return checkDimension(v);
    case 'duration':
      if (v && typeof v === 'object') return typeof v.value === 'number' && ['ms', 's'].includes(v.unit) ? null : 'duration object needs value and unit ms|s';
      return /^\d*\.?\d+(ms|s)$/.test(String(v)) ? null : `"${v}" is not a duration (use "200ms")`;
    case 'cubicBezier':
      return Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === 'number') ? null : 'cubicBezier must be [x1, y1, x2, y2]';
    case 'fontWeight':
      return (typeof v === 'number' && v >= 1 && v <= 1000) || FONT_WEIGHT_NAMES.includes(v) ? null : `"${v}" is not a font weight`;
    case 'fontFamily':
      return typeof v === 'string' || (Array.isArray(v) && v.every((s) => typeof s === 'string')) ? null : 'fontFamily must be a string or list of strings';
    case 'number':
      return typeof v === 'number' ? null : `"${v}" is not a number`;
    case 'shadow': {
      const list = Array.isArray(v) ? v : [v];
      for (const s of list) {
        if (!s || typeof s !== 'object') return 'shadow must be an object or list of objects';
        for (const k of ['color', 'offsetX', 'offsetY', 'blur']) if (s[k] === undefined) return `shadow is missing "${k}"`;
      }
      return null;
    }
    case 'typography': {
      if (!v || typeof v !== 'object') return 'typography must be an object';
      if (v.fontSize === undefined) return 'typography needs fontSize';
      return null;
    }
    default:
      return `unsupported $type "${type}"`;
  }
}

// ------------------------------------------------------------------ validation

export function validateTokens(doc) {
  const errors = [];
  const warnings = [];
  if (!doc || typeof doc !== 'object') return { valid: false, errors: ['tokens file must be a JSON object'], warnings, count: 0 };
  for (const k of Object.keys(doc)) {
    if (!k.startsWith('$') && !LAYERS.includes(k)) warnings.push(`top-level group "${k}" is not a layer (${LAYERS.join(', ')}); it is built but not mapped to Tailwind`);
  }
  if (!doc.semantic) errors.push('missing "semantic" layer: components should only use semantic tokens');
  const tokens = flatten(Object.fromEntries(Object.entries(doc).filter(([k]) => !k.startsWith('$'))));
  const resolve = makeResolver(tokens);
  const names = new Map();
  for (const [p, t] of tokens) {
    if (!t.type) {
      errors.push(`${p}: no $type (set it on the token or a parent group)`);
      continue;
    }
    if (!TYPES.includes(t.type)) {
      errors.push(`${p}: unsupported $type "${t.type}" (supported: ${TYPES.join(', ')})`);
      continue;
    }
    let value;
    try {
      value = resolve(t.value);
    } catch (err) {
      errors.push(`${p}: ${err.message}`);
      continue;
    }
    if (isAlias(t.value)) {
      const target = tokens.get(aliasPath(t.value));
      if (target?.type && target.type !== t.type) errors.push(`${p}: is ${t.type} but references ${aliasPath(t.value)} which is ${target.type}`);
      const fromLayer = t.path[0];
      const toLayer = target?.path[0];
      if (fromLayer === 'primitive' && toLayer !== 'primitive') warnings.push(`${p}: primitives should not reference ${toLayer} tokens`);
      if (fromLayer === 'component' && toLayer === 'primitive') warnings.push(`${p}: component tokens should reference semantic tokens, not primitives`);
    } else if (t.path[0] === 'semantic' && t.type === 'color') {
      warnings.push(`${p}: semantic colour uses a raw value; reference a primitive so the palette stays in one place`);
    }
    const err = checkValue(t.type, value);
    if (err) errors.push(`${p}: ${err}`);
    const name = cssVarName(t.path);
    if (names.has(name)) errors.push(`${p}: CSS variable ${name} collides with ${names.get(name)}`);
    names.set(name, p);
  }
  for (const [mode, overrides] of Object.entries(modesOf(doc))) {
    const flat = flatten(overrides);
    for (const [p, t] of flat) {
      const base = tokens.get(p);
      if (!base) {
        errors.push(`modes.${mode}: ${p} does not exist in the base tokens`);
        continue;
      }
      try {
        const v = resolve(t.value);
        const e = checkValue(t.type || base.type, v);
        if (e) errors.push(`modes.${mode}: ${p}: ${e}`);
      } catch (err) {
        errors.push(`modes.${mode}: ${p}: ${err.message}`);
      }
    }
  }
  for (const pair of contrastPairsOf(doc)) {
    for (const k of ['fg', 'bg']) {
      const t = tokens.get(pair[k]);
      if (!t) errors.push(`contrast pair: ${k} "${pair[k]}" is not a token`);
      else if (t.type !== 'color') errors.push(`contrast pair: ${pair[k]} is not a colour`);
    }
    if (pair.use && !['text', 'large-text', 'ui'].includes(pair.use)) errors.push(`contrast pair ${pair.fg} / ${pair.bg}: use must be text, large-text or ui`);
  }
  return { valid: errors.length === 0, errors, warnings, count: tokens.size };
}

export function readTokens(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`Cannot read ${file}: ${err.message}`);
  }
}

export function validateTokensFile(file) {
  return { file: path.resolve(file), ...validateTokens(readTokens(file)) };
}

// ------------------------------------------------------------------ CSS output

function dimToCss(v) {
  if (typeof v === 'number') return `${v}px`;
  if (v && typeof v === 'object') return `${v.value}${v.unit}`;
  return String(v);
}

function familyToCss(v) {
  const list = Array.isArray(v) ? v : [v];
  const generic = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji'];
  return list.map((f) => (generic.includes(f) || /^["'].*["']$/.test(f) || !/\s/.test(f) ? f : `"${f}"`)).join(', ');
}

/** CSS text for one (possibly alias) value. Aliases become var(--ds-…) to keep the chain live. */
function valueToCss(type, value, tokens) {
  if (isAlias(value)) {
    const target = tokens.get(aliasPath(value));
    return `var(${cssVarName(target.path)})`;
  }
  const sub = (t, v) => valueToCss(t, v, tokens);
  switch (type) {
    case 'color':
      return colorToCss(value);
    case 'dimension':
      return dimToCss(value);
    case 'duration':
      return value && typeof value === 'object' ? `${value.value}${value.unit}` : String(value);
    case 'cubicBezier':
      return `cubic-bezier(${value.join(', ')})`;
    case 'fontFamily':
      return familyToCss(value);
    case 'fontWeight': {
      const map = { thin: 100, hairline: 100, 'extra-light': 200, 'ultra-light': 200, light: 300, normal: 400, regular: 400, book: 400, medium: 500, 'semi-bold': 600, 'demi-bold': 600, bold: 700, 'extra-bold': 800, 'ultra-bold': 800, black: 900, heavy: 900, 'extra-black': 950, 'ultra-black': 950 };
      return String(map[value] ?? value);
    }
    case 'number':
      return String(value);
    case 'shadow': {
      const list = Array.isArray(value) ? value : [value];
      return list
        .map((s) => [s.inset ? 'inset' : '', sub('dimension', s.offsetX), sub('dimension', s.offsetY), sub('dimension', s.blur), s.spread !== undefined ? sub('dimension', s.spread) : '', sub('color', s.color)].filter(Boolean).join(' '))
        .join(', ');
    }
    default:
      return String(value);
  }
}

const TYPO_PARTS = [
  ['fontFamily', 'font-family', 'fontFamily'],
  ['fontSize', 'font-size', 'dimension'],
  ['fontWeight', 'font-weight', 'fontWeight'],
  ['lineHeight', 'line-height', 'number'],
  ['letterSpacing', 'letter-spacing', 'dimension'],
];

/** Declarations for one token: [[name, value], …]. Typography expands into parts. */
function declarations(t, tokens, valueOverride) {
  const name = cssVarName(t.path);
  const value = valueOverride ?? t.value;
  if (t.type === 'typography') {
    if (isAlias(value)) {
      const target = tokens.get(aliasPath(value));
      return TYPO_PARTS.map(([, suffix]) => [`${name}-${suffix}`, `var(${cssVarName(target.path)}-${suffix})`]);
    }
    return TYPO_PARTS.filter(([k]) => value[k] !== undefined).map(([k, suffix, type]) => {
      const v = value[k];
      const lineHeightIsDim = k === 'lineHeight' && typeof v !== 'number' && !isAlias(v);
      return [`${name}-${suffix}`, valueToCss(lineHeightIsDim ? 'dimension' : type, v, tokens)];
    });
  }
  return [[name, valueToCss(t.type, value, tokens)]];
}

export function buildCss(doc, { source = 'tokens.json' } = {}) {
  const tokens = flatten(Object.fromEntries(Object.entries(doc).filter(([k]) => !k.startsWith('$'))));
  const lines = [`/* Generated by mudesign from ${source}. Do not edit by hand: change ${source} and run "tokens build". */`, '', ':root {', '  color-scheme: light;'];
  let lastLayer = null;
  for (const t of tokens.values()) {
    if (t.path[0] !== lastLayer) {
      lines.push(`  /* ${t.path[0]} */`);
      lastLayer = t.path[0];
    }
    for (const [n, v] of declarations(t, tokens)) lines.push(`  ${n}: ${v};`);
  }
  lines.push('}');
  const modes = modesOf(doc);
  for (const [mode, overrides] of Object.entries(modes)) {
    const flat = flatten(overrides);
    lines.push('', `:root.${mode},`, `:root[data-theme="${mode}"] {`);
    if (mode === 'dark') lines.push('  color-scheme: dark;');
    for (const [p, o] of flat) {
      const base = tokens.get(p);
      for (const [n, v] of declarations({ ...base, type: o.type || base.type }, tokens, o.value)) lines.push(`  ${n}: ${v};`);
    }
    lines.push('}');
  }
  return lines.join('\n') + '\n';
}

/** Tailwind v4 theme mapping. Breakpoints are written as literal values because media queries cannot read CSS variables. */
export function buildTailwindTheme(doc, { source = 'tokens.json' } = {}) {
  const tokens = flatten(Object.fromEntries(Object.entries(doc).filter(([k]) => !k.startsWith('$'))));
  const resolve = makeResolver(tokens);
  const pick = (group) => {
    // Prefer the semantic layer; fall back to primitives when semantic has none of this group.
    const sem = [...tokens.values()].filter((t) => t.path[0] === 'semantic' && t.path[1] === group);
    return sem.length ? sem : [...tokens.values()].filter((t) => t.path[0] === 'primitive' && t.path[1] === group);
  };
  const rest = (t) => {
    const parts = t.path.slice(2);
    if (parts.length > 1 && parts[parts.length - 1] === 'default') parts.pop();
    return parts.join('-') || 'default';
  };
  const v = (t, suffix = '') => `var(${cssVarName(t.path)}${suffix})`;
  const out = [];
  const colors = [...tokens.values()].filter((t) => (t.path[0] === 'semantic' || t.path[0] === 'component') && t.type === 'color');
  if (colors.length) {
    out.push('  --color-*: initial;');
    for (const t of colors) {
      const name = t.path[0] === 'component' ? t.path.slice(1).join('-') : rest(t);
      out.push(`  --color-${name.replace(/-default$/, '')}: ${v(t)};`);
    }
  }
  for (const t of pick('font').filter((x) => x.type === 'fontFamily')) out.push(`  --font-${rest(t)}: ${v(t)};`);
  for (const t of pick('text')) {
    if (t.type === 'dimension') out.push(`  --text-${rest(t)}: ${v(t)};`);
    if (t.type === 'typography') {
      const val = resolve(t.value);
      out.push(`  --text-${rest(t)}: ${v(t, '-font-size')};`);
      if (val.lineHeight !== undefined) out.push(`  --text-${rest(t)}--line-height: ${v(t, '-line-height')};`);
      if (val.letterSpacing !== undefined) out.push(`  --text-${rest(t)}--letter-spacing: ${v(t, '-letter-spacing')};`);
      if (val.fontWeight !== undefined) out.push(`  --text-${rest(t)}--font-weight: ${v(t, '-font-weight')};`);
    }
  }
  for (const t of pick('space').filter((x) => x.type === 'dimension')) {
    const name = rest(t);
    if (name === 'unit') out.push(`  --spacing: ${v(t)};`);
    else out.push(`  --spacing-${name}: ${v(t)};`);
  }
  for (const t of pick('radius').filter((x) => x.type === 'dimension')) out.push(`  --radius-${rest(t)}: ${v(t)};`);
  for (const t of pick('shadow').filter((x) => x.type === 'shadow')) out.push(`  --shadow-${rest(t)}: ${v(t)};`);
  const eases = [...tokens.values()].filter((x) => x.type === 'cubicBezier' && x.path[0] === 'semantic');
  for (const t of eases.length ? eases : [...tokens.values()].filter((x) => x.type === 'cubicBezier' && x.path[0] === 'primitive')) {
    const parts = t.path.slice(1).filter((p) => !['motion', 'ease', 'easing'].includes(p));
    out.push(`  --ease-${parts.join('-') || 'default'}: ${v(t)};`);
  }
  for (const t of pick('breakpoint').filter((x) => x.type === 'dimension')) out.push(`  --breakpoint-${rest(t)}: ${dimToCss(resolve(t.value))};`);
  for (const t of pick('container').filter((x) => x.type === 'dimension')) out.push(`  --container-${rest(t)}: ${v(t)};`);
  const dedup = [...new Map(out.map((l) => [l.split(':')[0], l])).values()];
  return [
    `/* Generated by mudesign from ${source}. Tailwind v4 theme mapping; import after "tailwindcss" and tokens.css. */`,
    '',
    '@custom-variant dark (&:where(.dark, .dark *, [data-theme="dark"], [data-theme="dark"] *));',
    '',
    '@theme inline {',
    ...dedup,
    '}',
    '',
  ].join('\n');
}

/**
 * Flattened, display-ready token data for design system pages: every token with its
 * CSS variable, layer, group, resolved CSS value and alias target, plus mode overrides.
 */
export function buildTokenData(doc) {
  const tokens = flatten(Object.fromEntries(Object.entries(doc).filter(([k]) => !k.startsWith('$'))));
  const resolve = makeResolver(tokens);
  const entry = (t, value) => {
    const resolved = resolve(value);
    const css = t.type === 'typography'
      ? Object.fromEntries(declarations({ ...t, value }, tokens).map(([n, v]) => [n.replace(cssVarName(t.path) + '-', ''), v]))
      : valueToCss(t.type, resolved, tokens);
    return {
      path: t.path.join('.'),
      layer: t.path[0],
      group: t.path[1] || null,
      name: t.path.slice(2).join('.') || t.path[1],
      type: t.type,
      cssVar: cssVarName(t.path),
      value: css,
      alias: isAlias(value) ? aliasPath(value) : null,
      description: t.description || null,
    };
  };
  const modes = {};
  for (const [mode, overrides] of Object.entries(modesOf(doc))) {
    modes[mode] = [...flatten(overrides)].map(([p, o]) => entry({ ...tokens.get(p), type: o.type || tokens.get(p).type }, o.value));
  }
  return {
    generatedBy: 'mudesign tokens build',
    description: doc.$description || null,
    tokens: [...tokens.values()].map((t) => entry(t, t.value)),
    modes,
    contrast: contrastPairsOf(doc),
  };
}

const INLINE_CSS = /(\/\* mudesign:tokens:start \*\/)[\s\S]*?(\/\* mudesign:tokens:end \*\/)/;
const INLINE_JSON = /(<script type="application\/json" id="mudesign-tokens">)[\s\S]*?(<\/script>)/;

/** Put tokens.css and token data into a standalone HTML file between the mudesign markers. */
export function inlineIntoHtml(htmlFile, css, data) {
  let html = fs.readFileSync(htmlFile, 'utf8');
  if (!INLINE_CSS.test(html)) throw new Error(`${htmlFile} has no /* mudesign:tokens:start */ … /* mudesign:tokens:end */ markers`);
  html = html.replace(INLINE_CSS, (m, a, b) => `${a}\n${css}${b}`);
  if (INLINE_JSON.test(html)) html = html.replace(INLINE_JSON, (m, a, b) => `${a}${JSON.stringify(data).replace(/</g, '\\u003c')}${b}`);
  fs.writeFileSync(htmlFile, html);
}

export function buildTokensFile(file, { outDir, inline } = {}) {
  const doc = readTokens(file);
  const v = validateTokens(doc);
  if (!v.valid) {
    const e = new Error(`tokens are invalid, fix these first:\n- ${v.errors.join('\n- ')}`);
    e.code = 'INVALID_TOKENS';
    throw e;
  }
  const dir = path.resolve(outDir || path.dirname(file));
  fs.mkdirSync(dir, { recursive: true });
  const source = path.basename(file);
  const cssFile = path.join(dir, 'tokens.css');
  const themeFile = path.join(dir, 'tokens.theme.css');
  fs.writeFileSync(cssFile, buildCss(doc, { source }));
  fs.writeFileSync(themeFile, buildTailwindTheme(doc, { source }));
  const dataFile = path.join(dir, 'tokens.data.json');
  const data = buildTokenData(doc);
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2) + '\n');
  const files = [cssFile, themeFile, dataFile];
  if (inline) {
    const target = path.resolve(inline);
    inlineIntoHtml(target, buildCss(doc, { source }), data);
    files.push(target);
  }
  return { files, count: v.count, modes: Object.keys(modesOf(doc)), warnings: v.warnings };
}

export { modesOf, contrastPairsOf, isAlias };
