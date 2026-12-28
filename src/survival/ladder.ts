// Ladder colour (decision 177): one safety-yellow ladder with a near-black outline, salient on every building in every district
// and light. Building walls run from near-black neon fronts to pale limestone, so no single fill can stand out by brightness
// alone: the outline carries the luminance edge on pale walls, the yellow fill carries it on dark ones, and the yellow's hue
// and saturation set it apart from every wall (which are all muted, or red, blue, purple or orange), also for colour-blind
// players. At night the paint glows (reflective safety paint): its strokes are cut out of the night veil, so the ladder
// still reads in the dark.
// The numbers here are the single source for render.ts (2D), render3d.ts (3D) and ladder.test.ts.

/** The ladder: rails and rungs in `fill`, a thin `edge` outline round them, and `glow` as the night self-light. */
export const LADDER = { fill: '#ffee00', edge: '#14101c', glow: '#ffc400' } as const;
/** How much of the ladder's daylight colour comes back over the night veil (2D redraws it at this alpha × night). */
export const LADDER_NIGHT_GLOW = 0.85;
/** The 3D ladder, world units: the backing shows `b` round every piece, and pieces stand `d` off the wall. */
export const LADDER_BAR = { b: 0.012, d: 0.04 } as const;
/** Its rungs, world units: the lowest one, from one to the next (three a storey, a foot apart on somebody this size, as on a real
 *  ladder) and how thick they are. `over`: how far the rails go on past the roof, to hold on to while you step over the edge. */
export const RUNG = { first: 0.12, gap: 0.2 / 0.61237 / 3, thick: 0.018, over: 0.2 } as const;
/** Its pieces up a wall `h` high, each [from, to] along the wall (from the ladder's middle) and [bottom, top]: two rails and the
 *  rungs. render3d.ts builds them; the hover rim traces them (dollhouse/outline.ts); hands and feet hold them (climb.ts). */
export function ladderPieces(h: number): [number, number, number, number][] {
  const w = 0.09, r = 0.02, out: [number, number, number, number][] = [[-w, -w + r, 0, h + RUNG.over], [w - r, w, 0, h + RUNG.over]];
  for (let y: number = RUNG.first; y < h - RUNG.thick; y += RUNG.gap) out.push([-w + r, w - r, y, y + RUNG.thick]);
  return out;
}

/** Thresholds the test holds every wall to, in every light and vision (see ladderSalience). */
export const LADDER_MIN = {
  /** Luminance contrast of the ladder's best edge (fill or outline) against the wall: WCAG 1.4.11 non-text minimum. */
  edge: 3,
  /** Fill against outline, so rails and rungs read as a shape and not a smear: WCAG text minimum. */
  inner: 4.5,
  /** CIEDE2000 colour difference of fill against wall: well past "clearly a different colour" (~10). The closest wall is
   *  Neon Strip's amber front for a deuteranope (~17.7); a warmer safety yellow (#ffd60a) would drop it to ~14.7. */
  dE: 15,
} as const;

export type RGB = [number, number, number];
export const rgbOf = (hex: string): RGB => {
  const m = hex.match(/^rgb\((\d+),(\d+),(\d+)\)$/);
  if (m) return [+m[1] / 255, +m[2] / 255, +m[3] / 255];
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
};
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => { const v = Math.max(0, Math.min(1, c)); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; };
/** WCAG relative luminance of an sRGB colour (0..1 channels). */
export const luminance = (c: RGB) => 0.2126 * toLin(c[0]) + 0.7152 * toLin(c[1]) + 0.0722 * toLin(c[2]);
/** WCAG contrast ratio, 1..21. */
export const contrast = (a: RGB, b: RGB) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** Colour-vision deficiency (Machado, Oliveira and Fernandes 2009, severity 1), applied in linear RGB. */
const CVD: Record<'protanopia' | 'deuteranopia' | 'tritanopia', number[][]> = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
export type Vision = 'normal' | keyof typeof CVD;
/** The visions the thresholds hold for. Tritanopia (about 1 in 10,000) is reported by the test but not held to them. */
export const VISIONS: Vision[] = ['normal', 'deuteranopia', 'protanopia'];
export function simulate(c: RGB, v: Vision): RGB {
  if (v === 'normal') return c;
  const m = CVD[v], l = c.map(toLin);
  return m.map((r) => toSrgb(r[0] * l[0] + r[1] * l[1] + r[2] * l[2])) as RGB;
}

/** CIELAB (D65) of an sRGB colour. */
function lab(c: RGB): RGB {
  const [r, g, b] = c.map(toLin);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047), y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b), z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/** CIEDE2000 colour difference. */
export function deltaE(a: RGB, b: RGB): number {
  const [L1, a1, b1] = lab(a), [L2, a2, b2] = lab(b), rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cm = (C1 + C2) / 2, G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const ap1 = a1 * (1 + G), ap2 = a2 * (1 + G), Cp1 = Math.hypot(ap1, b1), Cp2 = Math.hypot(ap2, b2);
  const hue = (bb: number, aa: number) => { const h = Math.atan2(bb, aa) / rad; return h < 0 ? h + 360 : h; };
  const hp1 = Cp1 ? hue(b1, ap1) : 0, hp2 = Cp2 ? hue(b2, ap2) : 0;
  const dL = L2 - L1, dC = Cp2 - Cp1;
  let dh = Cp1 * Cp2 ? hp2 - hp1 : 0; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh / 2) * rad);
  const Lm = (L1 + L2) / 2, Cpm = (Cp1 + Cp2) / 2;
  let hm = hp1 + hp2; if (Cp1 * Cp2) { hm = Math.abs(hp1 - hp2) > 180 ? (hp1 + hp2 + (hp1 + hp2 < 360 ? 360 : -360)) / 2 : (hp1 + hp2) / 2; }
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const SL = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2), SC = 1 + 0.045 * Cpm, SH = 1 + 0.015 * Cpm * T;
  const RT = -2 * Math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}

const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB;
const mul = (a: RGB, k: number | number[]): RGB => a.map((v, i) => Math.min(1, v * (typeof k === 'number' ? k : k[i]))) as RGB;
const NIGHT_VEIL: RGB = [6 / 255, 10 / 255, 30 / 255];
/** 3D at night: walls as fitted to measured pixels (gain k, lift b); the ladder lit the same plus its glow (the renderer's
 *  night glow gain is 1.35), clipped at white, then under the veil the 3D view keeps (0.74 × 0.45) with its strokes cut
 *  back out of that veil like in 2D. */
const night3 = (w: RGB, l: RGB, g: RGB, k: number[], b: number[]): [RGB, RGB] => {
  const lit = (c: RGB): RGB => c.map((v, i) => k[i] * v + b[i]) as RGB;
  const glow = mul(g, LADDER_NIGHT_GLOW * 1.35), lad = lit(l).map((v, i) => Math.min(1, v + glow[i])) as RGB;
  return [lit(w), mix(mix(lad, NIGHT_VEIL, 0.74 * 0.45), lad, LADDER_NIGHT_GLOW)];
};
/** The lights a ladder is seen in, each mapping (wall, ladder colour) to what reaches the screen. Wall faces in 2D are shaded
 *  0.95 (left face) and 0.78 (right face), a painted plinth band ×0.72 more; the ladder is drawn flat over them. Dusk is
 *  the grade's gold and violet gains on both. Night 2D is the 0.74 night veil over both, the ladder's strokes cut back out
 *  of it. Night 3D is fitted to measured pixels of a cream wall in the 3D renderer at 23:45 (near a street lamp, and away from one), the ladder's glow on top. */
export const LIGHTS: Record<string, (wall: RGB, lad: RGB, glow: RGB) => [RGB, RGB]> = {
  'day, left face': (w, l) => [mul(w, 0.95), l],
  'day, right face': (w, l) => [mul(w, 0.78), l],
  'day, plinth band': (w, l) => [mul(w, 0.72 * 0.78), l],
  'dusk, gold': (w, l) => [mul(mul(w, 0.78), [1.05, 1, 0.94]), mul(l, [1.05, 1, 0.94])],
  'dusk, violet': (w, l) => [mul(mul(w, 0.78), [1.03, 0.96, 1.07]), mul(l, [1.03, 0.96, 1.07])],
  'night 2D': (w, l) => { const v = (c: RGB) => mix(c, NIGHT_VEIL, 0.74); return [v(mul(w, 0.78)), mix(v(l), l, LADDER_NIGHT_GLOW)]; },
  'night 3D, lamp-lit': (w, l, g) => night3(w, l, g, [0.55, 0.5, 0.62], [0.03, 0.03, 0.09]),
  'night 3D, dark street': (w, l, g) => night3(w, l, g, [0.45, 0.42, 0.6], [0.02, 0.02, 0.08]),
};

/** How a ladder stands out on one wall in one light and vision: luminance contrast of fill and of outline against the wall
 *  (the better one is the ladder's edge), fill against outline, and the fill's colour difference from the wall. */
export function ladderSalience(wallHex: string, light: keyof typeof LIGHTS, vision: Vision = 'normal', lad = LADDER) {
  const [w, f] = LIGHTS[light](rgbOf(wallHex), rgbOf(lad.fill), rgbOf(lad.glow));
  const [, e] = LIGHTS[light](rgbOf(wallHex), rgbOf(lad.edge), rgbOf(lad.edge));
  const W = simulate(w, vision), F = simulate(f, vision), E = simulate(e, vision);
  const fill = contrast(F, W), edge = contrast(E, W);
  return { fill, edge, best: Math.max(fill, edge), inner: contrast(F, E), dE: deltaE(F, W) };
}
