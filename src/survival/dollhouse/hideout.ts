// The crew's hideout as a dollhouse room: the same set as stage3d.ts (same table, screen, door and path to it), lived in. Racks of
// blinking servers share the walls with bookshelves, bunks, a kitchenette and a sofa; everything keeps to the walls and corners, so
// the crew's way round the table and out stays clear. The set is drawn unlit, so its light is baked here: warm lamps, violet shade.
import { Clay, type Paint, type V3 } from './clay';
import { PAL } from './look';
import { blend } from '../neon';
import { ICONS } from './signs';
import { HIDEOUT_SEATS } from '../story';
import type { Part, StageParts } from '../stage3d';

/** Lamps in the room: where, colour (linear), reach in cells. */
const LAMPS: [V3, V3, number][] = [
  [[-3.4, 1.6, -3.4], [1.25, 0.82, 0.42], 3.4], [[-1.6, 1.4, -0.9], [0.8, 0.5, 0.3], 2.6], [[-5.3, 1.0, 0.3], [1.1, 0.6, 0.3], 2.4], [[0.2, 1.2, -5.2], [0.95, 0.6, 0.3], 1.7],
  [[-3.4, 1.2, -5.6], [0.1, 0.5, 0.55], 1.7], [[-5.6, 0.9, -3.4], [0.15, 0.55, 0.45], 1.5], [[0.4, 1.45, 0], [0.7, 0.4, 0.12], 1.6], [[-5.7, 1.5, -1.6], [0.75, 0.1, 0.5], 1.6],
];
/** Clay to a plain coloured part with the light in it. `lit` 0 keeps the paint as it is (LEDs, the door's frame). */
function bake(k: Clay, lit = 1): Part {
  const col: number[] = [];
  for (let i = 0; i < k.pos.length / 3; i++) {
    const j = i * 3, p = [k.pos[j], k.pos[j + 1], k.pos[j + 2]], n = [k.nor[j], k.nor[j + 1], k.nor[j + 2]], up = n[1] * 0.5 + 0.5, key = Math.max(0, n[0] * 0.35 + n[1] * 0.8 + n[2] * 0.5);
    const l = [0.2 + 0.1 * up + 0.2 * key, 0.17 + 0.1 * up + 0.17 * key, 0.3 + 0.16 * up + 0.2 * key];
    for (const [at, c, reach] of LAMPS) {
      const d = [at[0] - p[0], at[1] - p[1], at[2] - p[2]], q = Math.hypot(d[0], d[1], d[2]) || 1e-3, f = Math.max(0, 1 - q / reach) ** 1.5 * (0.35 + 0.65 * Math.max(0, (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / q));
      for (let c3 = 0; c3 < 3; c3++) l[c3] += c[c3] * f * 2.3;
    }
    for (let c3 = 0; c3 < 3; c3++) col.push(k.col[j + c3] * (lit ? l[c3] : 1) + (lit ? k.glow[j + c3] : 0));
  }
  return { pos: k.pos, col, idx: k.idx };
}
const glow = (c: string, o: Partial<Paint> = {}): Paint => ({ c, glow: c, r: 0.01, hi: 0, foot: 1, ...o });

/** Books, jars and boxes along a shelf that runs in z, spines to +x. */
function shelf(k: Clay, x: number, y: number, z0: number, z1: number, seed: number) {
  let z = z0, i = seed; const C = [PAL.clay, PAL.teal, PAL.cream, PAL.wood, '#8a5a9c', PAL.leaf, PAL.amber, PAL.plumLight];
  while (z < z1 - 0.06) { const w = 0.035 + ((i * 7) % 5) * 0.009, h = 0.17 + ((i * 5) % 4) * 0.022; if (i % 9 === 4) { k.can(x + 0.1, y, z + 0.05, 0.045, 0.13, { c: C[i % 8] }, 9); z += 0.12; } else { k.box(x, y, z, x + 0.17, y + h, z + w, { c: C[(i * 3) % 8], r: 0.008 }); z += w + 0.006; } i++; }
}
function pot(k: Clay, x: number, y: number, z: number, s: number, c: string, tall = false) {
  k.lathe(x, z, [[0.09 * s, y], [0.13 * s, y + 0.2 * s], [0.14 * s, y + 0.22 * s], [0, y + 0.2 * s]], { c }, 12);
  if (tall) for (let i = 0; i < 9; i++) { const a = i * 0.75, r = 0.26 * s; k.bend([[x, y + 0.2 * s, z], [x + Math.cos(a) * r * 0.5, y + (0.62 + (i % 3) * 0.12) * s, z + Math.sin(a) * r * 0.5], [x + Math.cos(a) * r * 1.2, y + (0.6 + (i % 3) * 0.16) * s, z + Math.sin(a) * r * 1.2]], 0.045 * s, { c: i % 2 ? PAL.leaf : PAL.leafLight }, 5, 5, 0.012 * s, true); }
  else { const from = k.mark; for (let i = 0; i < 26; i++) { const a = i * 2.4, q = 0.05 + (i % 5) * 0.028, h = 0.3 + (1 - q * 5) * 0.12 + (i % 3) * 0.05; k.at([x + Math.cos(a) * q * s, y + h * s, z + Math.sin(a) * q * s], () => k.ball(0, 0, 0, 0.066 * s, 0.022 * s, 0.036 * s, { c: [PAL.leaf, PAL.leafLight, PAL.leafDark][i % 3] }, 9, 5), [0, -a, 0.5]); } k.melt(from, x, y + 0.26 * s, z, 1, 0.45); }
}

/** The set, in the pieces stage3d.ts blinks, opens and lifts on their own. */
export function hideoutParts(): StageParts {
  const k = new Clay(), ledA = new Clay(), ledB = new Clay(), door = new Clay(), doorS = new Clay(), beacon = new Clay(), X0 = -6, X1 = 1, Z0 = -6, Z1 = 1, H = 1.9;
  // Floor: warm boards laid in short lengths so the lamps' light falls off along them, on a plinth you see at the cut edges.
  k.box(X0 - 0.2, -0.24, Z0 - 0.2, X1 + 0.06, -0.012, Z1 + 0.06, { c: PAL.plum, r: 0.03 });
  for (let i = 0; i < 28; i++) for (let j = 0; j < 7; j++) { const z = Z0 + i * 0.25, x = X0 + j + (i % 2) * 0.5; if (x >= X1) continue; const c = blend(blend(PAL.wood, PAL.plumMid, 0.35), [PAL.woodLight, PAL.woodDark, PAL.wood][(i * 5 + j * 3) % 3], 0.3); k.box(Math.max(X0, x), -0.03, z + 0.006, Math.min(X1, x + 1) - 0.01, 0, z + 0.244, { c, r: 0.006, hi: 0.08 }); if (j === 0 && i % 2) k.box(X0, -0.03, z + 0.006, X0 + 0.49, 0, z + 0.244, { c, r: 0.006, hi: 0.08 }); }
  // Walls in panels: brick at the back, teal plaster on the left, a timber dado and a cream top edge.
  const brick = blend(PAL.clay, PAL.plumMid, 0.42), plaster = blend(PAL.tealDark, PAL.plumMid, 0.3);
  k.box(X0 - 0.16, 0, Z0 - 0.16, X1, H, Z0 - 0.02, { c: blend(brick, PAL.plum, 0.35), top: PAL.creamShade, r: 0.03 }); k.box(X0 - 0.16, 0, Z0 - 0.02, X0 - 0.02, H, Z1, { c: plaster, top: PAL.creamShade, r: 0.03 });
  for (let r = 0; r < 15; r++) for (let i = 0; i < 18; i++) { const x = X0 + i * 0.4 - (r % 2) * 0.2, y = 0.38 + r * 0.1; if (x + 0.39 > X1 || x < X0 - 0.01 || (i * 7 + r * 5) % 11 === 0) continue; k.box(x, y, Z0 - 0.03, x + 0.385, y + 0.088, Z0, { c: blend(brick, (i * 3 + r) % 4 ? PAL.clay : PAL.creamShade, 0.16 + ((i + r) % 3) * 0.05), r: 0.01, hi: 0.1 }); }
  for (let i = 0; i < 14; i++) { k.box(X0 - 0.03, 0.37, Z0 + i * 0.5, X0, H - 0.04, Z0 + i * 0.5 + 0.494, { c: plaster, r: 0.004, hi: 0 }); k.box(X0 - 0.02, 0, Z0 + i * 0.5, X0 + 0.02, 0.34, Z0 + i * 0.5 + 0.488, { c: PAL.woodDark, r: 0.012 }); k.box(X0 + i * 0.5, 0, Z0 - 0.02, X0 + i * 0.5 + 0.488, 0.34, Z0 + 0.02, { c: PAL.woodDark, r: 0.012 }); }
  k.box(X0, 0.34, Z0, X1, 0.385, Z0 + 0.045, { c: PAL.woodLight, r: 0.012 }); k.box(X0, 0.34, Z0, X0 + 0.045, 0.385, Z1, { c: PAL.woodLight, r: 0.012 });
  // The big screen in a fat housing on a console, with speakers, keyboards, mugs and a tangle of cable.
  k.box(-5.26, 0.7, Z0, -1.54, 1.8, Z0 + 0.03, { c: PAL.plum, r: 0.015 }); for (const [a, b, c, d] of [[-5.28, 1.655, -1.52, 1.79], [-5.28, 0.71, -1.52, 0.845], [-5.28, 0.71, -5.105, 1.79], [-1.695, 0.71, -1.52, 1.79]]) k.box(a, b, Z0, c, d, Z0 + 0.12, { c: PAL.plumMid, r: 0.04, hi: 0.35 });
  for (const x of [-5.0, -1.8]) k.can(x, 1.7, Z0 + 0.12, 0.018, 0.02, glow(PAL.magenta), 8);
  k.box(-5.3, 0, Z0 + 0.02, -1.5, 0.38, Z0 + 0.46, { c: PAL.plumMid, r: 0.03 }); k.box(-5.36, 0.38, Z0 + 0.02, -1.44, 0.43, Z0 + 0.54, { c: PAL.woodLight, r: 0.02, hi: 0.3 });
  for (let i = 0; i < 6; i++) { k.box(-5.2 + i * 0.63, 0.06, Z0 + 0.455, -4.66 + i * 0.63, 0.34, Z0 + 0.475, { c: i % 2 ? PAL.plum : PAL.tealDark, r: 0.015 }); k.box(-4.98 + i * 0.63, 0.26, Z0 + 0.47, -4.88 + i * 0.63, 0.285, Z0 + 0.49, { c: PAL.amber, r: 0.008 }); }
  for (const [x, c] of [[-4.6, PAL.cyan], [-3.1, PAL.mint], [-2.1, PAL.magenta]] as const) { k.box(x - 0.24, 0.43, Z0 + 0.3, x + 0.24, 0.452, Z0 + 0.48, { c: PAL.ink, r: 0.01 }); for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) k.box(x - 0.215 + i * 0.054, 0.452, Z0 + 0.32 + r * 0.05, x - 0.172 + i * 0.054, 0.464, Z0 + 0.36 + r * 0.05, (i + r * 3) % 7 ? { c: PAL.cream, r: 0.004 } : glow(c, { r: 0.004 })); }
  for (const [x, c] of [[-3.75, PAL.clay], [-2.6, PAL.teal], [-5.1, PAL.cream]] as const) { k.lathe(x, Z0 + 0.38, [[0.036, 0.43], [0.042, 0.52], [0.034, 0.52], [0, 0.505]], { c }, 10); k.bend([[x + 0.036, 0.51, Z0 + 0.38], [x + 0.07, 0.48, Z0 + 0.38], [x + 0.036, 0.45, Z0 + 0.38]], 0.008, { c }, 5, 4); }
  // The desk is planks, and somebody has worked here for days: a small monitor, takeaway, papers, sticky notes, a coil of cable.
  for (let i = 1; i < 4; i++) k.box(-5.35, 0.4295, Z0 + 0.03 + i * 0.13, -1.45, 0.4315, Z0 + 0.036 + i * 0.13, { c: blend(PAL.woodLight, PAL.woodDark, 0.6), r: 0.001 });
  for (let i = 0; i < 7; i++) k.box(-5.0 + i * 0.52, 0.4295, Z0 + 0.03 + (i % 4) * 0.13, -4.994 + i * 0.52, 0.4315, Z0 + 0.16 + (i % 4) * 0.13, { c: blend(PAL.woodLight, PAL.woodDark, 0.6), r: 0.001 });
  k.can(-4.0, 0.43, Z0 + 0.2, 0.07, 0.016, { c: PAL.plum }, 12); k.box(-4.015, 0.44, Z0 + 0.17, -3.985, 0.54, Z0 + 0.19, { c: PAL.plum, r: 0.005 }); k.box(-4.2, 0.5, Z0 + 0.185, -3.8, 0.745, Z0 + 0.215, { c: PAL.cream, r: 0.014, hi: 0.3 }); k.panel([-4.18, 0.52, Z0 + 0.2155], [-3.82, 0.52, Z0 + 0.2155], [-3.82, 0.725, Z0 + 0.2155], [-4.18, 0.725, Z0 + 0.2155], { c: PAL.ink, out: [0, 0, 1] });
  for (let i = 0; i < 6; i++) k.box(-4.155 + (i % 2) * 0.03, 0.695 - i * 0.028, Z0 + 0.216, -4.03 + ((i * 5) % 4) * 0.045, 0.707 - i * 0.028, Z0 + 0.219, glow(i % 3 ? PAL.cyan : PAL.magenta, { r: 0.001 }));
  k.lathe(-2.86, Z0 + 0.24, [[0.045, 0.43], [0.07, 0.53], [0, 0.525]], { c: PAL.cream }, 4); k.box(-2.93, 0.528, Z0 + 0.17, -2.79, 0.536, Z0 + 0.31, { c: PAL.clay, r: 0.003 }); k.tube([[-2.9, 0.52, Z0 + 0.25], [-2.78, 0.62, Z0 + 0.2]], 0.005, { c: PAL.woodDark }, 4); k.tube([[-2.88, 0.52, Z0 + 0.22], [-2.75, 0.61, Z0 + 0.18]], 0.005, { c: PAL.woodDark }, 4);
  for (const [x, z, a] of [[-3.42, 0.36, 0.3], [-3.36, 0.3, -0.2], [-4.98, 0.18, 0.5]] as const) k.at([x, 0.431, Z0 + z], () => { k.box(-0.075, 0, -0.1, 0.075, 0.003, 0.1, { c: PAL.cream, r: 0.001 }); for (let i = 0; i < 5; i++) k.box(-0.055, 0.003, -0.075 + i * 0.032, 0.02 + (i % 3) * 0.018, 0.004, -0.066 + i * 0.032, { c: PAL.plumLight, r: 0.0005 }); }, [0, a, 0]);
  for (let i = 0; i < 4; i++) k.at([-2.42 + i * 0.012, 0.43 + i * 0.012, Z0 + 0.22], () => k.tube(Array.from({ length: 15 }, (_, j) => [Math.cos((j / 14) * 6.2832) * 0.07, 0.008, Math.sin((j / 14) * 6.2832) * 0.07] as V3), 0.009, { c: i % 2 ? PAL.teal : PAL.plum }, 5));
  for (let i = 0; i < 4; i++) k.box(-1.66 + (i % 2) * 0.065, 0.9 + i * 0.1, Z0 + 0.12, -1.6 + (i % 2) * 0.065, 0.96 + i * 0.1, Z0 + 0.124, { c: [PAL.amber, '#e08aaa', PAL.tealLight, PAL.cream][i], r: 0.001 });
  pot(k, -1.62, 0.43, Z0 + 0.25, 0.8, PAL.clay);
  // String lights along both walls, sagging between hooks; a neon sign over the bunks.
  const bulbs = (a: V3, b: V3, sag: number, n: number) => { const P = Array.from({ length: n + 1 }, (_, i): V3 => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]; }); k.tube(P, 0.007, { c: PAL.ink }, 4); P.forEach((p, i) => { if (i % 2) { k.can(p[0], p[1] - 0.022, p[2], 0.011, 0.024, { c: PAL.plum }, 8); k.ball(p[0], p[1] - 0.042, p[2], 0.024, 0.026, 0.024, glow(i % 4 === 1 ? '#ffd08a' : '#ffb35c'), 14, 9); } }); };
  for (let i = 0; i < 4; i++) bulbs([X0 + 0.3 + i * 1.65, 1.86, Z0 + 0.1], [X0 + 1.95 + i * 1.65, 1.86, Z0 + 0.1], 0.06, 14); for (let i = 0; i < 4; i++) bulbs([X0 + 0.1, 1.84, Z0 + 0.2 + i * 1.65], [X0 + 0.1, 1.84, Z0 + 1.85 + i * 1.65], 0.14, 14);
  // Left wall: racks of servers in twos with a bookshelf between, then the bunks.
  for (const z0 of [-5.75, -4.85, -2.95]) {
    k.box(X0 + 0.04, 0, z0, X0 + 0.62, 1.42, z0 + 0.82, { c: PAL.plum, r: 0.03, hi: 0.35 }); k.box(X0 + 0.6, 0.06, z0 + 0.06, X0 + 0.64, 1.36, z0 + 0.76, { c: PAL.ink, r: 0.02 }); for (const z of [z0 + 0.08, z0 + 0.74]) k.can(X0 + 0.58, 0, z, 0.03, 0.02, { c: PAL.steel }, 7);
    for (let r = 0; r < 7; r++) { const y = 0.1 + r * 0.18; k.box(X0 + 0.62, y, z0 + 0.09, X0 + 0.665, y + 0.15, z0 + 0.73, { c: r % 3 === 1 ? PAL.plumLight : PAL.plumMid, r: 0.012, hi: 0.3 }); for (let c = 0; c < 5; c++) (((r + c) & 1) ? ledA : ledB).box(X0 + 0.663, y + 0.085, z0 + 0.14 + c * 0.055, X0 + 0.674, y + 0.115, z0 + 0.175 + c * 0.055, { c: [PAL.mint, PAL.cyan, PAL.amber][(r * 2 + c) % 3], r: 0.004, hi: 0 }); for (let c = 0; c < 4; c++) k.box(X0 + 0.663, y + 0.03 + c * 0.028, z0 + 0.48, X0 + 0.67, y + 0.044 + c * 0.028, z0 + 0.69, { c: PAL.ink, r: 0.002 }); }
    for (const [dz, c] of [[0.2, PAL.magenta], [0.32, PAL.cyan], [0.44, PAL.clay]] as const) k.bend([[X0 + 0.3, 1.42, z0 + dz], [X0 + 0.34, 1.6, z0 + dz + 0.06], [X0 + 0.1, 1.72, z0 + dz + 0.2], [X0 + 0.02, 1.9, z0 + dz + 0.2]], 0.016, { c }, 8, 4);
  }
  k.box(X0 + 0.68, 1.42, -5.7, X0 + 0.7, 1.43, -5.6, { c: PAL.cream }); pot(k, X0 + 0.32, 1.42, -2.35, 0.9, PAL.teal);
  k.box(X0 + 0.02, 0, -3.9, X0 + 0.06, 1.5, -3.08, { c: PAL.woodDark, r: 0.01 }); for (const z of [-3.92, -3.08]) k.box(X0 + 0.02, 0, z, X0 + 0.34, 1.54, z + 0.05, { c: PAL.wood, r: 0.012 }); for (let r = 0; r < 5; r++) { k.box(X0 + 0.03, 0.04 + r * 0.32, -3.88, X0 + 0.34, 0.075 + r * 0.32, -3.06, { c: PAL.woodLight, r: 0.01 }); if (r < 4) shelf(k, X0 + 0.1, 0.075 + r * 0.32, -3.84, -3.12, r * 3 + 1); } pot(k, X0 + 0.18, 1.35, -3.45, 0.7, PAL.cream);
  // Bunks: one unmade, one with a cat on it.
  { const z0 = -1.95, z1 = -0.35, x1 = X0 + 0.95; for (const x of [X0 + 0.05, x1 - 0.06]) for (const z of [z0, z1 - 0.06]) k.box(x, 0, z, x + 0.06, 1.24, z + 0.06, { c: PAL.woodDark, r: 0.012 });
    [[0.2, PAL.clay], [0.86, PAL.tealLight]].forEach(([y, c], i) => { const Y = y as number, C = c as string; k.box(X0 + 0.06, Y, z0 + 0.03, x1, Y + 0.09, z1 - 0.03, { c: PAL.wood, r: 0.02 }); k.box(X0 + 0.09, Y + 0.08, z0 + 0.08, x1 - 0.03, Y + 0.19, z1 - 0.08, { c: PAL.cream, r: 0.04 }); k.box(X0 + 0.08, Y + 0.13, z0 + 0.55, x1 - 0.01, Y + 0.225, z1 - 0.06, { c: C, r: 0.045, hi: 0.3 }); for (let s = 0; s < 3; s++) k.box(X0 + 0.075, Y + 0.14, z0 + 0.7 + s * 0.24, x1 - 0.005, Y + 0.23, z0 + 0.78 + s * 0.24, { c: blend(C, PAL.cream, 0.6), r: 0.045 }); k.box(X0 + 0.14, Y + 0.17, z0 + 0.12, x1 - 0.12, Y + 0.26, z0 + 0.42, { c: i ? PAL.amber : '#fff4e2', r: 0.045 }); });
    for (let r = 0; r < 4; r++) k.tube([[x1 + 0.02, 0.18 + r * 0.26, z1 - 0.42], [x1 + 0.02, 0.18 + r * 0.26, z1 - 0.12]], 0.018, { c: PAL.woodLight }, 5); for (const z of [z1 - 0.42, z1 - 0.12]) k.tube([[x1 + 0.02, 0, z], [x1 + 0.02, 1.24, z]], 0.02, { c: PAL.woodDark }, 5);
    k.ball(X0 + 0.55, 1.14, z1 - 0.42, 0.13, 0.075, 0.17, { c: PAL.plumMid }, 12, 8); k.ball(X0 + 0.64, 1.18, z1 - 0.6, 0.07, 0.065, 0.065, { c: PAL.plumMid }, 10, 7); for (const s of [-1, 1]) k.lathe(X0 + 0.64 + s * 0.035, z1 - 0.6, [[0.022, 1.22], [0, 1.275]], { c: PAL.plumMid }, 5); k.bend([[X0 + 0.5, 1.12, z1 - 0.26], [X0 + 0.66, 1.1, z1 - 0.2], [X0 + 0.75, 1.1, z1 - 0.36]], 0.024, { c: PAL.plumLight }, 6, 5); }
  // Neon over the bunks: the crew's heart.
  k.at([X0 + 0.035, 1.5, -1.15], () => { k.box(-0.32, -0.24, -0.02, 0.32, 0.24, 0.0, { c: PAL.ink, r: 0.01 }); const set = ICONS.heart; set.forEach((strokes, i) => strokes.forEach((s) => k.tube(s.map(([x, y]) => [x * 0.42, y * 0.42, 0.03] as V3), 0.016, glow(i ? PAL.cyan : PAL.magenta), 6, 0.016, true))); }, [0, Math.PI / 2, 0]);
  // Front left corner: a sofa on a rug, a floor lamp, a crate for a table, a beanbag.
  { const C = '#3f8f96'; k.lathe(-4.55, 0.0, [[0.98, 0.002], [0.98, 0.014], [0, 0.014]], { c: '#a8485a', hi: 0 }, 32); k.lathe(-4.55, 0.0, [[0.8, 0.014], [0.8, 0.02], [0, 0.02]], { c: PAL.cream, hi: 0 }, 32); k.lathe(-4.55, 0.0, [[0.7, 0.02], [0.7, 0.025], [0, 0.025]], { c: '#a8485a', hi: 0 }, 32); k.lathe(-4.55, 0.0, [[0.3, 0.025], [0.3, 0.03], [0, 0.03]], { c: PAL.amber, hi: 0 }, 24);
    k.box(X0 + 0.1, 0.05, -0.12, X0 + 0.78, 0.2, 0.92, { c: C, r: 0.05, hi: 0.3 }); k.box(X0 + 0.08, 0.05, -0.16, X0 + 0.32, 0.48, 0.96, { c: C, r: 0.07, hi: 0.35 }); for (const z of [-0.2, 0.84]) k.box(X0 + 0.1, 0.05, z, X0 + 0.8, 0.32, z + 0.16, { c: C, r: 0.06, hi: 0.35 }); for (const z of [-0.02, 0.42]) k.box(X0 + 0.32, 0.18, z, X0 + 0.8, 0.28, z + 0.41, { c: blend(C, PAL.cream, 0.12), r: 0.045, hi: 0.3 });
    k.at([X0 + 0.42, 0.36, 0.14], () => k.box(-0.05, -0.12, -0.14, 0.06, 0.14, 0.14, { c: PAL.amber, r: 0.045 }), [0, 0.3, 0.3]); k.at([X0 + 0.42, 0.36, 0.62], () => k.box(-0.05, -0.12, -0.14, 0.06, 0.14, 0.14, { c: PAL.clay, r: 0.045 }), [0, -0.3, 0.3]);
    k.box(-4.72, 0.02, -0.18, -4.36, 0.2, 0.18, { c: PAL.wood, r: 0.02 }); k.box(-4.76, 0.2, -0.22, -4.32, 0.235, 0.22, { c: PAL.woodLight, r: 0.014 }); k.box(-4.68, 0.235, -0.12, -4.42, 0.25, 0.1, { c: PAL.ink, r: 0.008 }); k.box(-4.66, 0.25, -0.1, -4.44, 0.254, 0.08, glow(PAL.cyan, { c: '#1f5a6a', glow: '#2a90a0' })); k.lathe(-4.4, 0.14, [[0.03, 0.235], [0.036, 0.3], [0.028, 0.3], [0, 0.29]], { c: PAL.clay }, 9);
    k.lathe(-5.65, -0.28, [[0.1, 0], [0.1, 0.02], [0.014, 0.04], [0.014, 0.95]], { c: PAL.woodDark }, 12); k.lathe(-5.65, -0.28, [[0.17, 0.9], [0.1, 1.12], [0, 1.12]], glow('#ffcf8a', { glow: '#c88a40' }), 14);
    k.lathe(-3.95, 0.62, [[0.2, 0.0], [0.26, 0.06], [0.25, 0.16], [0.12, 0.27], [0, 0.29]], { c: '#8a5a9c', hi: 0.25 }, 16); }
  // Back right corner: the kitchenette, a round-shouldered fridge, noodles for later.
  { const z1 = Z0 + 0.62; k.box(-0.98, 0, Z0 + 0.03, 0.36, 0.4, z1 - 0.05, { c: PAL.leaf, r: 0.02 }); k.box(-1.02, 0.4, Z0 + 0.03, 0.4, 0.45, z1, { c: PAL.woodLight, r: 0.015, hi: 0.3 }); for (let i = 0; i < 3; i++) { k.box(-0.94 + i * 0.43, 0.06, z1 - 0.06, -0.55 + i * 0.43, 0.36, z1 - 0.035, { c: blend(PAL.leaf, PAL.cream, 0.25), r: 0.015 }); k.box(-0.8 + i * 0.43, 0.28, z1 - 0.04, -0.69 + i * 0.43, 0.3, z1 - 0.02, { c: PAL.amber, r: 0.006 }); }
    k.box(0.44, 0, Z0 + 0.04, 0.96, 1.15, Z0 + 0.62, { c: PAL.clay, r: 0.07, hi: 0.35 }); k.box(0.47, 0.74, Z0 + 0.6, 0.93, 0.75, Z0 + 0.63, { c: PAL.clayDark, r: 0.003 }); for (const [a, b] of [[0.5, 0.7], [0.8, 0.98]]) k.box(0.51, a, Z0 + 0.62, 0.54, b, Z0 + 0.66, { c: PAL.steelLight, r: 0.01 }); for (const [x, y, c] of [[0.68, 0.94, PAL.cream], [0.8, 0.86, PAL.amber], [0.72, 0.55, PAL.tealLight]] as const) k.box(x, y, Z0 + 0.615, x + 0.09, y + 0.09, Z0 + 0.628, { c, r: 0.004 });
    k.lathe(-0.7, Z0 + 0.32, [[0.11, 0.45], [0.14, 0.58], [0.145, 0.6], [0.12, 0.59], [0, 0.575]], { c: PAL.steelLight, gloss: 0.5 }, 14); k.tube([[-0.56, 0.57, Z0 + 0.36], [-0.32, 0.6, Z0 + 0.42]], 0.016, { c: PAL.woodDark }, 5); for (const [x, c] of [[-0.18, PAL.clay], [0.0, PAL.amber]] as const) k.lathe(x, Z0 + 0.34, [[0.04, 0.45], [0.06, 0.56], [0.064, 0.57], [0, 0.565]], { c }, 10); k.box(0.12, 0.45, Z0 + 0.14, 0.34, 0.68, Z0 + 0.34, { c: PAL.steel, r: 0.03, hi: 0.4 }); k.box(0.15, 0.5, Z0 + 0.335, 0.28, 0.63, Z0 + 0.35, glow('#3a2a1c', { glow: '#6a3a14' }));
    k.box(-0.95, 1.05, Z0 + 0.02, 0.3, 1.08, Z0 + 0.24, { c: PAL.woodLight, r: 0.01, under: true }); for (let i = 0; i < 7; i++) k.can(-0.88 + i * 0.17, 1.08, Z0 + 0.13, 0.045, 0.1 + (i % 3) * 0.03, { c: [PAL.cream, PAL.clay, PAL.teal, PAL.amber][i % 4] }, 9); k.lathe(-0.35, Z0 + 0.4, [[0.13, 0.98], [0.05, 1.08], [0, 1.09]], glow('#ffcf8a', { glow: '#a8703a', under: true }), 12); }
  // Boxes and a bike against the right end, out of everyone's way.
  for (const [x, y, z, w, c] of [[0.6, 0, -4.95, 0.36, PAL.wood], [0.64, 0.3, -4.92, 0.28, '#c79a62'], [0.62, 0, -4.5, 0.3, '#c79a62']] as const) { k.box(x, y, z, x + w, y + w * 0.82, z + w, { c, r: 0.015 }); k.box(x + w * 0.42, y + w * 0.82 - 0.004, z - 0.002, x + w * 0.58, y + w * 0.82 + 0.004, z + w + 0.004, { c: PAL.cream, r: 0.002 }); }
  // The table everyone stands round: a door on trestles, maps, a lamp hanging low over it.
  const T = { x0: -5.3, x1: -1.5, z0: -3.95, z1: -3.25, h: 0.36 }; k.box(T.x0, T.h - 0.055, T.z0, T.x1, T.h, T.z1, { c: PAL.woodLight, r: 0.02, hi: 0.3 }); for (let i = 1; i < 5; i++) k.box(T.x0 + 0.01, T.h - 0.001, T.z0 + i * 0.14 - 0.004, T.x1 - 0.01, T.h + 0.001, T.z0 + i * 0.14 + 0.004, { c: PAL.wood, r: 0.001 });
  for (const x of [T.x0 + 0.35, T.x1 - 0.35]) { for (const s of [-1, 1]) for (const z of [T.z0 + 0.1, T.z1 - 0.1]) k.tube([[x, T.h - 0.05, z], [x + s * 0.14, 0, z]], 0.026, { c: PAL.woodDark }, 6); k.tube([[x, 0.17, T.z0 + 0.1], [x, 0.17, T.z1 - 0.1]], 0.02, { c: PAL.woodDark }, 5); }
  k.at([-3.4, T.h + 0.004, -3.55], () => { k.box(-0.42, 0, -0.2, 0.42, 0.006, 0.22, { c: PAL.cream, r: 0.002 }); for (let i = 0; i < 4; i++) { k.box(-0.36, 0.004, -0.15 + i * 0.1, 0.36, 0.009, -0.14 + i * 0.1, { c: PAL.tealLight, r: 0.001 }); k.box(-0.32 + i * 0.2, 0.004, -0.17, -0.31 + i * 0.2, 0.009, 0.19, { c: PAL.tealLight, r: 0.001 }); } k.ball(0.16, 0.012, 0.04, 0.02, 0.01, 0.02, glow(PAL.magenta), 7, 4); }, [0, 0.08, 0]);
  k.lathe(-5.0, -3.42, [[0.034, T.h], [0.04, T.h + 0.08], [0.032, T.h + 0.08], [0, T.h + 0.07]], { c: PAL.teal }, 10); k.box(-1.92, T.h, -3.5, -1.7, T.h + 0.05, -3.34, { c: PAL.clay, r: 0.012 }); k.box(-1.9, T.h + 0.05, -3.48, -1.72, T.h + 0.085, -3.35, { c: PAL.teal, r: 0.012 });
  // Stools pushed under it, a rug beneath.
  k.box(T.x0 - 0.25, 0.001, T.z0 - 0.15, T.x1 + 0.25, 0.012, T.z1 + 0.35, { c: PAL.cream, r: 0.004 }); k.box(T.x0 - 0.19, 0.003, T.z0 - 0.09, T.x1 + 0.19, 0.017, T.z1 + 0.29, { c: blend(PAL.tealDark, PAL.plumMid, 0.3), r: 0.004 }); for (let i = 0; i < 9; i++) k.box(T.x0 - 0.05 + i * 0.46, 0.005, T.z1 + 0.1, T.x0 + 0.1 + i * 0.46, 0.02, T.z1 + 0.2, { c: i % 2 ? PAL.amber : PAL.clay, r: 0.004 });
  // Four sticks, one before each of them; the three key shards on their stands.
  const sticks = HIDEOUT_SEATS.map(([x], i) => { const p = new Clay(); p.box(x - 0.13, T.h, -3.7, x + 0.05, T.h + 0.05, -3.52, { c: [PAL.amber, PAL.clay, PAL.tealLight, '#b06ac0'][i], r: 0.02, hi: 0.4 }); p.box(x + 0.05, T.h + 0.01, -3.665, x + 0.13, T.h + 0.04, -3.555, { c: PAL.steelLight, r: 0.006 }); p.ball(x - 0.07, T.h + 0.052, -3.61, 0.022, 0.012, 0.022, glow(PAL.mint), 8, 4); return bake(p); });
  const shards = [0, 1, 2].map((i) => { const p = new Clay(), x = -4.5 + i * 1.1; p.lathe(x, -3.65, [[0.12, T.h], [0.12, T.h + 0.03], [0.07, T.h + 0.05], [0, T.h + 0.05]], { c: PAL.plumMid, hi: 0.4 }, 12); p.at([x, T.h + 0.22, -3.65], () => p.lathe(0, 0, [[0, -0.15], [0.075, -0.02], [0.05, 0.12], [0, 0.17]], glow('#3fd8f0', { glow: '#1fa8c8' }), 6), [0.1, i, 0.12]); return bake(p); });
  // The way out: a lit frame in the open near side, a mat before it. The one in use is shown.
  for (const [d, turn] of [[door, 0], [doorS, -Math.PI / 2]] as const) d.at([0, 0, 0], () => { const x = X1 - 0.12; for (const s of [-1, 1]) d.box(x, 0, s * 0.56 - 0.06, x + 0.08, 1.25, s * 0.56 + 0.06, { c: '#ffc24a', r: 0.02 }); d.box(x, 1.25, -0.62, x + 0.08, 1.33, 0.62, { c: '#ffc24a', r: 0.02 }); }, [0, turn, 0]);
  // Alarm lamps in wire cages, high in the corners.
  for (const x of [X0 + 0.26, X1 - 0.4]) { beacon.lathe(x, Z0 + 0.18, [[0.1, 1.56], [0.1, 1.68], [0.06, 1.75], [0, 1.77]], { c: '#ff5a5a' }, 12); k.lathe(x, Z0 + 0.18, [[0.12, 1.5], [0.12, 1.56], [0, 1.56]], { c: PAL.plum, under: true }, 12); }
  const grid = new Clay(); return { solid: bake(k), ledA: bake(ledA, 0), ledB: bake(ledB, 0), door: bake(door, 0), doorS: bake(doorS, 0), beacon: bake(beacon, 0), sticks, floorGrid: bake(grid), shards };
}
