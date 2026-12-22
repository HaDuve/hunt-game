// Everything that grows, and what holds it in: trees, bushes, hedges, garden gates, picket fences, planters.
// Footprints come from props.ts, so what you bump into is what you see.
import { blend } from '../neon';
import { gatePosts, hash, PLANTER } from '../props';
import { Clay, type Paint, type V3 } from './clay';
import { PAL } from './look';

const G = [PAL.leaf, PAL.leafLight, PAL.leafDark];
const PETALS = ['#f29bb8', PAL.amber, PAL.cream, '#b79be0'];
/** Foliage families, two greens and an accent a district mixes from (districts.ts picks which). [shade, body, sunlit] */
export const LEAVES = {
  park: ['#2c6b48', '#4a9a55', '#8bc862'], teal: ['#1f5f5c', '#2f8a78', '#6fc29a'], olive: ['#56682f', '#86953f', '#c0bd5a'],
  autumn: ['#a34a2c', '#d9773f', '#f0b04e'], blossom: ['#a8557c', '#e08aaa', '#f9c4cf'],
} as const;
export type Leaves = keyof typeof LEAVES;

/** A tree at the origin. `seed` picks its shape: a cloud of lobes, a tiered fir, or a slim poplar; some wear a string of bulbs. */
export function tree(k: Clay, seed: number, kind: Leaves) {
  const s = 0.16 + seed * 0.06, w = s / 0.70711, h = s / 0.61237, r = (i: number) => hash(Math.round(seed * 9973), i, 940), shape = r(0) < 0.68 ? 0 : r(0) < 0.84 ? 1 : 2, [lo, mid, hi] = LEAVES[shape === 1 ? (kind === 'olive' ? 'park' : 'teal') : kind];
  const bark: Paint = { c: kind === 'blossom' ? '#6b4a52' : PAL.woodDark, foot: 0.6, hi: 0.2 };
  // A breath of light of their own at night, so a crown lifts off dark grass and people stand out between the trunks.
  const leaf = (c: string, sway: number): Paint => ({ c, sway, foot: 0.62, glow: blend(c, '#000000', 0.8) });
  // Root flare and a trunk with a slight lean.
  const lean = (r(1) - 0.5) * 0.05;
  k.lathe(0, 0, [[0.055, 0], [0.034, 0.03], [0.026, 0.09]], bark, 7); k.bend([[0, 0.05, 0], [lean * 0.4, h * 0.7, lean * 0.2], [lean, h * 1.35, 0]], 0.027, bark, 4, 6, 0.02);
  if (shape === 1) {
    // Fir: skirts of needles, each a little lighter than the one under it.
    for (let i = 0; i < 4; i++) { const y = h * (0.62 + i * 0.52), R = w * (0.86 - i * 0.19), c = blend(blend(lo, mid, i / 3), hi, i * 0.12); k.lathe(lean * i * 0.3, 0, [[R * 0.5, y - 0.01], [R, y - 0.035], [R * 0.92, y + 0.015], [R * 0.4, y + h * 0.5], [i === 3 ? 0 : R * 0.3, y + h * 0.66]], { c, sway: 0.25 + i * 0.15, foot: 0.7, hi: 0.14 }, 9); }
    return;
  }
  if (r(2) < 0.7 && shape === 0) k.tube([[lean * 0.5, h * 0.85, 0], [w * 0.4, h * 1.25, w * 0.1]], 0.015, bark, 4, 0.01);
  const slim = shape === 2 ? 0.66 : 1, tall = shape === 2 ? 1.28 : 1;
  const lobes: [number, number, number, number, string, number][] = [
    [0, 1.42, 0, 0.78, mid, 0.45], [-0.5, 1.5, 0.24, 0.5, blend(lo, mid, 0.72), 0.5], [0.52, 1.56, -0.16, 0.5, blend(lo, mid, 0.76), 0.5],
    [0.2, 1.42, 0.48, 0.46, blend(mid, lo, 0.2), 0.5], [-0.14, 2.02, -0.08, 0.56, blend(mid, hi, 0.4), 0.8], [0.26, 2.18, 0.2, 0.36, blend(mid, hi, 0.8), 0.9],
  ];
  const from = k.mark, spin = r(3) * 1.2 - 0.6, cs = Math.cos(spin), sn = Math.sin(spin);
  lobes.forEach(([x, y, z, q, c, sw], i) => { const q1 = q * (0.92 + r(4 + i) * 0.16); k.ball((x * cs - z * sn) * w * slim + lean, y * h * tall, (x * sn + z * cs) * w * slim, q1 * w * slim, q1 * h * 0.98 * tall, q1 * w * slim, leaf(c, sw), i ? 15 : 18, i ? 10 : 11); });
  // A few broad sunlit clumps and, on blossom and fruit trees, dots of colour.
  for (let i = 0; i < 3; i++) { const a = -0.7 + i * 0.95 + r(12 + i) * 0.4, y = 1.55 + (i % 3) * 0.28; k.ball(Math.cos(a) * w * 0.66 * slim + lean, y * h * tall, Math.sin(a) * w * 0.66 * slim, w * 0.3, h * 0.24, w * 0.3, leaf(i % 2 ? hi : blend(mid, hi, 0.5), 0.7), 11, 7); }
  k.melt(from, lean, h * 1.6 * tall, 0, 0.8);
  if (r(20) < 0.12) for (let i = 0; i < 9; i++) { const a = 2.3 - i * 0.42, y = (1.25 + i * 0.11) * h * tall; k.ball(Math.cos(a) * w * 0.82 * slim + lean, y, Math.sin(a) * w * 0.82 * slim, 0.011, 0.014, 0.011, { c: '#ffd890', glow: PAL.bulb, power: 1.3, foot: 1 }, 5, 4); }
}

/** Low bush: a mound with a lit crown and a few flowers. */
export function bush(k: Clay, u: number, w: number, r: number, seed: number, kind: Leaves) {
  const [lo, mid, hi] = LEAVES[kind === 'autumn' || kind === 'blossom' ? 'park' : kind];
  k.ball(u, r * 0.55, w, r, r * 0.72, r, { c: mid, sway: 0.2, foot: 0.5 }, 15, 10);
  for (let i = 0; i < 4; i++) { const a = seed * 6 + i * 1.7; k.ball(u + Math.cos(a) * r * 0.55, r * (0.6 + (i % 2) * 0.3), w + Math.sin(a) * r * 0.55, r * 0.46, r * 0.4, r * 0.46, { c: [lo, hi, mid, blend(mid, hi, 0.5)][i], sway: 0.25, foot: 0.65 }, 12, 8); }
  if (seed < 0.6) { const c = PETALS[Math.floor(seed * 40) % 4]; for (let i = 0; i < 6; i++) { const a = i * 1.1 + seed; k.ball(u + Math.cos(a) * r * 0.7, r * (0.85 + (i % 3) * 0.16), w + Math.sin(a) * r * 0.7, 0.012, 0.011, 0.012, { c, sway: 0.25, foot: 1 }, 5, 3); } }
}
/** Two or three stones leaning together, moss on the big one. */
export function rock(k: Clay, u: number, w: number, r: number, seed: number) {
  const c = blend(PAL.steel, PAL.paverWarm, 0.45), o: Paint = { c, foot: 0.6, hi: 0.2 };
  k.lathe(u, w, [[r * 0.95, 0], [r, r * 0.3], [r * 0.72, r * 0.75], [r * 0.3, r * 0.95], [0, r * 0.9]], o, 7, 0.8); k.lathe(u + r * 0.7, w + r * 0.4, [[r * 0.45, 0], [r * 0.46, r * 0.2], [r * 0.22, r * 0.45], [0, r * 0.44]], { ...o, c: blend(c, PAL.plumLight, 0.25) }, 6);
  if (seed < 0.6) k.ball(u - r * 0.15, r * 0.82, w - r * 0.1, r * 0.4, r * 0.14, r * 0.34, { c: PAL.leaf, foot: 0.9 }, 12, 7);
}
/** A drift of flowers on stalks. */
export function flowers(k: Clay, x: number, y: number) {
  const c = PETALS[Math.floor(hash(x, y, 311) * 4)];
  for (let i = 0; i < 5; i++) {
    const u = 0.2 + hash(x + i, y, 312) * 0.6, w = 0.2 + hash(x, y + i, 313) * 0.6, h = 0.05 + 0.03 * hash(x + i, y + i, 314);
    k.tube([[u, 0, w], [u + 0.006, h, w]], 0.004, { c: PAL.leafDark, sway: 0.2 }, 3); k.lathe(u + 0.006, w, [[0.006, h - 0.006], [0.021, h + 0.006], [0.018, h + 0.01], [0, h + 0.006]], { c, sway: 0.25, foot: 0.9 }, 6); k.ball(u + 0.006, h + 0.01, w, 0.007, 0.005, 0.007, { c: PAL.amber, sway: 0.25, foot: 1 }, 5, 3);
  }
}

/** A clipped hedge along one run (x0, z0, x1, z1), `half` thick: a soft block, leaf clumps breaking its edges, blossoms. */
export function hedge(k: Clay, x0: number, z0: number, x1: number, z1: number, half: number, seed: number, kind: Leaves) {
  const [lo, mid, hi] = LEAVES[kind === 'autumn' || kind === 'blossom' ? 'park' : kind], ew = z0 === z1, L = ew ? x1 - x0 : z1 - z0, H = 0.36;
  const at = (t: number, side: number): [number, number] => (ew ? [x0 + t, z0 + side] : [x0 + side, z0 + t]);
  // The body stops short at joints with the next run, where a clump covers the seam.
  k.box(ew ? x0 : x0 - half, 0, ew ? z0 - half : z0, ew ? x1 : x0 + half, H, ew ? z0 + half : z1, { c: blend(lo, mid, 0.5), top: mid, r: 0.045, hi: 0.1, foot: 0.5, sway: 0 });
  const n = Math.max(2, Math.round(L / 0.125));
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * L, q = hash(Math.round(seed * 99) + i, i, 950), c = q < 0.4 ? mid : q < 0.75 ? blend(mid, hi, 0.55) : blend(mid, lo, 0.25);
    for (const s of [-0.6, 0.6]) { const [u, w] = at(t, s * half); k.ball(u, H - 0.004 + q * 0.012, w, 0.074, 0.038 + 0.012 * q, 0.074, { c: s > 0 ? c : blend(c, mid, 0.4), sway: 0.12, foot: 0.75 }, 7, 4); }
    if (i % 2) { const [u, w] = at(t, half * 0.94); k.ball(u, 0.1 + q * 0.17, w, ew ? 0.062 : 0.026, 0.05, ew ? 0.026 : 0.062, { c: blend(lo, mid, 0.72), sway: 0.05, foot: 0.7 }, 6, 4); }
    if (q > 0.72) { const [u, w] = at(t, half * (i % 2 ? 0.5 : 1.02)); k.ball(u, i % 2 ? H + 0.045 : 0.2 + q * 0.1, w, 0.016, 0.015, 0.016, { c: '#f7e6d2', foot: 1, sway: 0.1 }, 5, 3); }
  }
}
/** Garden gate: clipped posts either side, a timber arch over the path, roses climbing it. */
export function gate(k: Clay, ns: boolean, seed: number, kind: Leaves) {
  for (const [a, b, c, d] of gatePosts(ns)) {
    const L = LEAVES[kind === 'autumn' || kind === 'blossom' ? 'park' : kind]; k.box(a, 0, b, c, 0.34, d, { c: blend(L[0], L[1], 0.5), top: L[1], r: 0.04, hi: 0.1, foot: 0.5 });
    for (let i = 0; i < 6; i++) k.ball(a + 0.045 + (i % 2) * (c - a - 0.09), 0.345, b + 0.05 + Math.floor(i / 2) * ((d - b - 0.1) / 2), 0.075, 0.045, 0.075, { c: i % 3 ? L[1] : blend(L[1], L[2], 0.6), sway: 0.1, foot: 0.75 }, 7, 4);
  }
  k.at([0.5, 0, 0.5], () => {
    for (const z of [-0.075, 0.075]) k.bend([[-0.31, 0.3, z], [-0.31, 0.5, z], [-0.2, 0.68, z], [0, 0.745, z], [0.2, 0.68, z], [0.31, 0.5, z], [0.31, 0.3, z]], 0.016, { c: PAL.woodLight, foot: 0.85 }, 12, 5);
    for (let i = 0; i < 7; i++) { const a = Math.PI * (0.08 + i * 0.14); k.tube([[Math.cos(a) * 0.31, 0.44 + Math.sin(a) * 0.3, -0.1], [Math.cos(a) * 0.31, 0.44 + Math.sin(a) * 0.3, 0.1]], 0.01, { c: PAL.wood }, 4); }
    for (let i = 0; i < 12; i++) { const a = Math.PI * (0.02 + i * 0.087), q = hash(i, Math.round(seed * 99), 951), p: V3 = [Math.cos(a) * 0.325, 0.44 + Math.sin(a) * 0.32, (q - 0.5) * 0.2]; k.ball(p[0], p[1], p[2], 0.036, 0.028, 0.036, { c: G[i % 3], sway: 0.2, foot: 0.8 }, 6, 4); if (i % 2) k.ball(p[0], p[1] + 0.022, p[2] + 0.03, 0.021, 0.019, 0.021, { c: seed < 0.5 ? '#e0607e' : '#f4a6b8', sway: 0.2, foot: 0.85 }, 6, 4); }
    k.tube([[0, 0.72, 0], [0, 0.66, 0]], 0.004, { c: PAL.plum }, 3); k.lathe(0, 0, [[0.012, 0.6], [0.026, 0.615], [0.026, 0.648], [0.012, 0.662]], { c: '#ffd890', glow: PAL.bulb, foot: 1 }, 7);
  }, [0, ns ? 0 : Math.PI / 2, 0]);
}
/** Picket fence along one run: capped posts at its ends, two rails, pointed pickets that don't quite line up. */
export function picket(k: Clay, x0: number, z0: number, x1: number, z1: number, seed: number) {
  const ew = z0 === z1, L = ew ? x1 - x0 : z1 - z0, n = Math.max(2, Math.round(L * 6)), pale = seed < 0.5 ? PAL.cream : PAL.woodLight, o = (c: string): Paint => ({ c, r: 0.007, hi: 0.35, foot: 0.68 });
  k.at([x0, 0, z0], () => {
    for (const v of [0.12, 0.27]) k.box(0, v, -0.02, L, v + 0.034, 0.008, { ...o(blend(pale, PAL.wood, 0.35)), under: true });
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * L, post = i === 0 || i === n, w = post ? 0.036 : 0.026, h = post ? 0.4 : 0.35 + 0.02 * hash(i, Math.round(seed * 99), 952);
      if (post) { k.box(u - w, 0, -w, u + w, h, w, o(PAL.wood)); k.lathe(u, 0, [[0.05, h], [0.05, h + 0.012], [0, h + 0.045]], { c: PAL.woodDark, hi: 0.3 }, 4); }
      else k.at([u, 0, 0.012], () => k.slab([[-w, 0.02], [w, 0.02], [w, h - 0.035], [0, h], [-w, h - 0.035]], -0.006, 0.01, o(pale), 0.004), [0, 0, (hash(i, Math.round(seed * 77), 953) - 0.5) * 0.07]);
    }
  }, [0, ew ? 0 : -Math.PI / 2, 0]);
}
/** Forecourt planter: a square timber tub on feet with a clipped ball, a little fir or a tangle of flowers. */
export function tub(k: Clay, u: number, w: number, seed: number, kind: Leaves) {
  const s = PLANTER / 2, c = [PAL.wood, PAL.teal, PAL.plumLight][Math.floor(seed * 29) % 3], L = LEAVES[kind === 'autumn' || kind === 'blossom' ? 'park' : kind];
  k.at([u + s, 0, w + s], () => {
    k.box(-s + 0.012, 0.012, -s + 0.012, s - 0.012, 0.125, s - 0.012, { c, r: 0.01, foot: 0.6 }); k.box(-s, 0.115, -s, s, 0.142, s, { c: blend(c, PAL.cream, 0.3), top: PAL.woodDark, r: 0.008, hi: 0.35 });
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1]]) k.box(a * (s - 0.02) - 0.014, 0, b * (s - 0.02) - 0.014, a * (s - 0.02) + 0.014, 0.12, b * (s - 0.02) + 0.014, { c: blend(c, PAL.cream, 0.2), r: 0.005 });
    if (seed < 0.4) { k.can(0, 0.13, 0, 0.012, 0.1, { c: PAL.woodDark }, 5); k.ball(0, 0.27, 0, 0.09, 0.082, 0.09, { c: L[1], sway: 0.15, foot: 0.55 }, 14, 10); for (let i = 0; i < 4; i++) k.ball(Math.cos(i * 1.6) * 0.05, 0.31, Math.sin(i * 1.6) * 0.05, 0.036, 0.026, 0.036, { c: L[2], sway: 0.15 }, 6, 4); }
    else if (seed < 0.7) for (let i = 0; i < 3; i++) k.lathe(0, 0, [[0.05 - i * 0.01, 0.15 + i * 0.075], [0.095 - i * 0.024, 0.14 + i * 0.075], [0.03 - i * 0.01, 0.23 + i * 0.075], [0, 0.24 + i * 0.075]], { c: blend(L[0], L[1], 0.3 + i * 0.35), sway: 0.12, foot: 0.7 }, 8);
    else for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.02 + (i % 4) * 0.02, v = 0.15 + ((i * 5) % 4) * 0.026; k.ball(Math.cos(a) * r, v, Math.sin(a) * r, 0.042, 0.04, 0.042, { c: L[i % 3], sway: 0.2, foot: 0.65 }, 6, 5); if (i % 2) k.ball(Math.cos(a) * r * 1.2, v + 0.045, Math.sin(a) * r * 1.2, 0.017, 0.015, 0.017, { c: PETALS[Math.floor(seed * 70 + i / 4) % 4], sway: 0.2, foot: 1 }, 6, 4); }
  });
}
