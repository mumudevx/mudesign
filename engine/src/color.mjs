// Colour parsing and WCAG contrast maths, dependency-free.
//
// Accepts the colour forms generated projects use: hex (#rgb, #rgba, #rrggbb,
// #rrggbbaa), rgb()/rgba(), hsl()/hsla(), oklch(), oklab(), color(srgb …), and DTCG
// colour objects ({ colorSpace, components, alpha, hex }). Everything is converted
// to linear sRGB so relative luminance can be computed. Colours outside the sRGB
// gamut are clipped, which is what a browser does on an sRGB screen.

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function num(token, scale = 1) {
  const t = String(token).trim();
  if (t === 'none') return 0;
  if (t.endsWith('%')) return (parseFloat(t) / 100) * scale;
  return parseFloat(t);
}

function hue(token) {
  const t = String(token).trim();
  if (t.endsWith('turn')) return parseFloat(t) * 360;
  if (t.endsWith('rad')) return (parseFloat(t) * 180) / Math.PI;
  if (t.endsWith('grad')) return parseFloat(t) * 0.9;
  return parseFloat(t);
}

function splitArgs(inner) {
  // supports "r g b / a" and "r, g, b, a"
  const [main, alpha] = inner.split('/');
  const parts = main.trim().split(/[\s,]+/).filter(Boolean);
  if (alpha !== undefined) parts.push(alpha.trim());
  return parts;
}

function oklabToLinearSrgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function hslToSrgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

/** Parse a colour into { r, g, b, a } with r,g,b as *gamma-encoded* sRGB 0..1. Returns null if unsupported. */
export function parseColor(input) {
  if (input && typeof input === 'object') return parseDtcgColor(input);
  const s = String(input).trim().toLowerCase();
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (s === 'white') return { r: 1, g: 1, b: 1, a: 1 };
  if (s === 'black') return { r: 0, g: 0, b: 0, a: 1 };
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const v = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
    return { r: v(0), g: v(2), b: v(4), a: h.length === 8 ? v(6) : 1 };
  }
  m = s.match(/^(rgba?|hsla?|oklch|oklab|color)\((.*)\)$/);
  if (!m) return null;
  const fn = m[1];
  const args = splitArgs(m[2]);
  if (fn.startsWith('rgb')) {
    const [r, g, b, a = '1'] = args;
    return { r: clamp01(num(r, 255) / 255), g: clamp01(num(g, 255) / 255), b: clamp01(num(b, 255) / 255), a: clamp01(num(a)) };
  }
  if (fn.startsWith('hsl')) {
    const [h, sat, l, a = '1'] = args;
    const [r, g, b] = hslToSrgb(hue(h), num(sat, 1) > 1 ? num(sat) / 100 : num(sat, 1), num(l, 1) > 1 ? num(l) / 100 : num(l, 1));
    return { r, g, b, a: clamp01(num(a)) };
  }
  if (fn === 'oklch' || fn === 'oklab') {
    const [L0, x, y, a = '1'] = args;
    const L = String(L0).endsWith('%') ? num(L0, 1) : parseFloat(L0);
    let A;
    let B;
    if (fn === 'oklch') {
      const C = String(x).endsWith('%') ? num(x, 0.4) : parseFloat(x);
      const H = (hue(y) * Math.PI) / 180;
      A = C * Math.cos(H);
      B = C * Math.sin(H);
    } else {
      A = String(x).endsWith('%') ? num(x, 0.4) : parseFloat(x);
      B = String(y).endsWith('%') ? num(y, 0.4) : parseFloat(y);
    }
    const lin = oklabToLinearSrgb(L, A, B).map(clamp01);
    return { r: toGamma(lin[0]), g: toGamma(lin[1]), b: toGamma(lin[2]), a: clamp01(num(a)) };
  }
  if (fn === 'color') {
    const [space, r, g, b, a = '1'] = args;
    if (space !== 'srgb') return null;
    return { r: clamp01(num(r, 1)), g: clamp01(num(g, 1)), b: clamp01(num(b, 1)), a: clamp01(num(a)) };
  }
  return null;
}

function parseDtcgColor(obj) {
  if (obj.hex) {
    const c = parseColor(obj.hex);
    if (c && obj.alpha !== undefined) c.a = obj.alpha;
    return c;
  }
  const comps = obj.components || [];
  const alpha = obj.alpha ?? 1;
  switch (obj.colorSpace) {
    case 'srgb':
      return { r: comps[0], g: comps[1], b: comps[2], a: alpha };
    case 'oklch':
      return parseColor(`oklch(${comps[0]} ${comps[1]} ${comps[2]} / ${alpha})`);
    case 'oklab':
      return parseColor(`oklab(${comps[0]} ${comps[1]} ${comps[2]} / ${alpha})`);
    case 'hsl':
      return parseColor(`hsl(${comps[0]} ${comps[1]}% ${comps[2]}% / ${alpha})`);
    default:
      return null;
  }
}

/** CSS text for a DTCG colour object (strings pass through). */
export function colorToCss(value) {
  if (typeof value === 'string') return value;
  if (value.hex && (value.alpha === undefined || value.alpha === 1)) return value.hex;
  const a = value.alpha !== undefined && value.alpha !== 1 ? ` / ${value.alpha}` : '';
  const c = value.components || [];
  switch (value.colorSpace) {
    case 'oklch':
      return `oklch(${c[0]} ${c[1]} ${c[2]}${a})`;
    case 'oklab':
      return `oklab(${c[0]} ${c[1]} ${c[2]}${a})`;
    case 'hsl':
      return `hsl(${c[0]} ${c[1]}% ${c[2]}%${a})`;
    case 'srgb':
      return `color(srgb ${c[0]} ${c[1]} ${c[2]}${a})`;
    default:
      return value.hex || 'black';
  }
}

/** Alpha-composite fg over an opaque bg. */
export function over(fg, bg) {
  const a = fg.a ?? 1;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}

export function luminance(c) {
  return 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b);
}

export function contrastRatio(fg, bg) {
  const L1 = luminance(fg);
  const L2 = luminance(bg);
  const [hi, lo] = L1 > L2 ? [L1, L2] : [L2, L1];
  return (hi + 0.05) / (lo + 0.05);
}

export function toHex(c) {
  const h = (x) =>
    Math.round(clamp01(x) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
}
