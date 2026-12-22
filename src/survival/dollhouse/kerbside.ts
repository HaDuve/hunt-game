// The smaller fixtures of a street: the metro stair, the notice board, and what people leave against a wall.
// Footprints and rolls come from props.ts (FOOT, wallJunk), so nothing here changes where you can walk.
import { blend } from '../neon';
import { hash, type WallJunk } from '../props';
import { Clay, type Paint } from './clay';
import { PAL } from './look';

const iron: Paint = { c: PAL.plum, r: 0.01, hi: 0.4, foot: 0.75 };
/** Metro entrance: a lit stair going down behind a tiled back wall, a curved glass brim, the pole that carries the M. */
export function metro(k: Clay) {
  const q = (x0: number, z0: number, x1: number, z1: number, y: number, c: string, glow?: string) => k.panel([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], { c, glow, out: [0, 1, 0] });
  // The stairwell is painted flat (you walk onto it): steps that darken as they go down, light coming up from the platform.
  q(0.17, 0.26, 0.83, 0.83, 0.004, PAL.ink);
  for (let i = 0; i < 6; i++) { const z = 0.8 - i * 0.088, t = i / 5; q(0.21, z - 0.075, 0.79, z, 0.007, blend('#b9a8bd', '#4a3a5e', t), i > 3 ? blend(PAL.room, '#000000', 0.62 - (i - 4) * 0.2) : undefined); q(0.21, z - 0.012, 0.79, z, 0.009, i ? blend(PAL.amber, PAL.plumMid, 0.25 + t * 0.4) : PAL.amber); }
  for (const u of [0.185, 0.815]) q(u - 0.02, 0.27, u + 0.02, 0.82, 0.011, PAL.kerb);
  // Back wall: glazed tiles under a band of blue light, a map and a poster.
  k.box(0.15, 0, 0.15, 0.85, 0.42, 0.25, { c: '#3b6f9e', top: PAL.kerb, r: 0.014, hi: 0.35, foot: 0.65 });
  for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) if ((i * 3 + j * 5) % 7) k.box(0.168 + i * 0.084, 0.05 + j * 0.076, 0.245, 0.243 + i * 0.084, 0.118 + j * 0.076, 0.256, { c: (i + j) % 5 ? '#d8e2ea' : '#6fa8cf', r: 0.004, foot: 0.95 });
  k.box(0.15, 0.36, 0.246, 0.85, 0.4, 0.262, { c: '#7ab8ff', glow: '#3f8dff', power: 1.3, r: 0.004, foot: 1 }); k.box(0.846, 0.36, 0.16, 0.858, 0.4, 0.25, { c: '#7ab8ff', glow: '#3f8dff', power: 1.3, r: 0.004, foot: 1 });
  k.box(0.56, 0.1, 0.25, 0.74, 0.31, 0.268, { ...iron }); k.box(0.572, 0.112, 0.262, 0.728, 0.298, 0.272, { c: PAL.cream, glow: '#6b5a3c', r: 0.002, foot: 1 });
  for (const [c, a, b, d] of [[PAL.clay, 0.26, 0.2, 0.16], [PAL.teal, 0.16, 0.24, 0.27], [PAL.amber, 0.2, 0.14, 0.22]] as const) k.tube([[0.585, a, 0.275], [0.65, b, 0.275], [0.715, d, 0.275]], 0.005, { c, foot: 1 }, 4);
  // Brim: ribs and panes curling out over the first step.
  for (const u of [0.17, 0.5, 0.83]) k.bend([[u, 0.4, 0.2], [u, 0.66, 0.2], [u, 0.74, 0.3], [u, 0.75, 0.46]], 0.013, iron, 8, 5);
  const arc: [number, number][] = [[0.56, 0.19], [0.68, 0.215], [0.738, 0.3], [0.752, 0.46]];
  for (let i = 0; i < 3; i++) for (const [a, b] of [[0.18, 0.49], [0.51, 0.82]]) k.panel([a, arc[i][0], arc[i][1]], [b, arc[i][0], arc[i][1]], [b, arc[i + 1][0], arc[i + 1][1]], [a, arc[i + 1][0], arc[i + 1][1]], { c: blend(PAL.glass, PAL.cream, 0.25 + i * 0.15), glow: '#1f3a55', gloss: 0.9, out: [0, 1, 0.3] });
  k.box(0.15, 0.735, 0.445, 0.85, 0.77, 0.475, { ...iron, under: true }); k.box(0.17, 0.742, 0.474, 0.83, 0.76, 0.482, { c: PAL.cream, glow: PAL.bulb, r: 0.003, foot: 1 });
  // The pole for the M (its disc is a sign the renderer hangs there).
  k.lathe(0.855, 0.855, [[0.034, 0], [0.034, 0.02], [0.016, 0.04], [0.013, 0.7]], iron, 7); k.can(0.855, 0.12, 0.855, 0.02, 0.05, { c: PAL.amber }, 7);
}
/** Notice board: two posts, a cork panel under a little shingle roof, papers on pins, a lamp. */
export function board(k: Clay, x: number, y: number) {
  const wood = (c: string): Paint => ({ c, r: 0.008, hi: 0.3, foot: 0.75 });
  for (const u of [0.28, 0.72]) { k.box(u - 0.022, 0, 0.5, u + 0.022, 0.76, 0.545, wood(PAL.woodDark)); k.box(u - 0.035, 0, 0.485, u + 0.035, 0.04, 0.565, wood(PAL.plumLight)); }
  k.box(0.27, 0.36, 0.505, 0.73, 0.71, 0.545, { ...wood(PAL.wood), under: true }); k.box(0.295, 0.385, 0.54, 0.705, 0.685, 0.549, { c: '#c99a68', r: 0.003 });
  const roof: Paint = { c: PAL.clay, r: 0.006, hi: 0.35, foot: 0.8, under: true };
  k.at([0.5, 0.79, 0.525], () => { for (const s of [-1, 1]) k.at([0, 0, 0], () => { for (let i = 0; i < 3; i++) k.box(-0.29, -0.01 - i * 0.004, i * 0.04, 0.29, 0.012 - i * 0.004, (i + 1) * 0.045, { ...roof, c: i % 2 ? PAL.clayDark : PAL.clay }); }, [s * 0.62, s < 0 ? Math.PI : 0, 0]); });
  [['#fff1c4', 0.33, 0.56, 0.07, 0.1], ['#f4b9ae', 0.42, 0.53, 0.075, 0.075], ['#bfe0ea', 0.52, 0.57, 0.065, 0.09], ['#fbf4e6', 0.61, 0.52, 0.075, 0.11], ['#ffd98a', 0.36, 0.43, 0.085, 0.07], ['#fbf4e6', 0.48, 0.41, 0.06, 0.08], ['#d7b8e6', 0.59, 0.41, 0.07, 0.07]].forEach(([c, u, v, w, h], i) => {
    k.at([(u as number) + (w as number) / 2, (v as number) + (h as number) / 2, 0.551], () => { const a = (w as number) / 2, b = (h as number) / 2; k.box(-a, -b, 0, a, b, 0.004, { c: c as string, r: 0.001, foot: 0.97 }); for (let j = 0; j < 3; j++) k.box(-a * 0.7, b * 0.4 - j * b * 0.4, 0.004, a * (0.7 - (j % 2) * 0.4), b * 0.5 - j * b * 0.4, 0.006, { c: blend(c as string, PAL.plumMid, 0.55), r: 0.0005, foot: 1 }); k.ball(0, b * 0.85, 0.006, 0.007, 0.007, 0.005, { c: [PAL.clay, PAL.teal, PAL.amber][i % 3], foot: 1 }, 5, 3); }, [0, 0, (hash(x + i, y, 961) - 0.5) * 0.3]);
  });
  k.bend([[0.5, 0.78, 0.55], [0.5, 0.8, 0.62], [0.5, 0.76, 0.65]], 0.006, iron, 5, 4); k.lathe(0.5, 0.65, [[0.03, 0.735], [0.018, 0.76], [0, 0.765]], { ...iron, c: PAL.teal }, 8); k.ball(0.5, 0.735, 0.65, 0.016, 0.012, 0.016, { c: PAL.bulb, glow: PAL.bulb, foot: 1 }, 6, 4);
}
/** What leans against a wall: `a` runs along it, `b` out from it (props.ts JUNK). */
export function junk(k: Clay, kind: WallJunk, x: number, y: number) {
  if (kind === 'bin') {
    const c = hash(x, y, 324) < 0.5 ? PAL.leaf : PAL.tealDark, o: Paint = { c, r: 0.012, hi: 0.35, foot: 0.6 };
    k.box(0.006, 0.014, 0.028, 0.124, 0.18, 0.126, o); k.box(-0.004, 0.176, 0.016, 0.134, 0.202, 0.136, { ...o, c: blend(c, PAL.ink, 0.35), hi: 0.45 }); k.tube([[0.01, 0.196, 0.018], [0.12, 0.196, 0.018]], 0.008, iron, 4);
    for (const u of [0.02, 0.11]) k.at([u, 0.022, 0.04], () => k.lathe(0, 0, [[0.022, -0.008], [0.022, 0.008], [0, 0.008]], { c: PAL.rubber, foot: 1 }, 7), [0, 0, Math.PI / 2]); k.box(0.04, 0.09, 0.124, 0.09, 0.13, 0.129, { c: PAL.cream, r: 0.002 });
  } else if (kind === 'boxes') {
    const card = (u0: number, v0: number, b0: number, u1: number, v1: number, b1: number, c: string) => { k.box(u0, v0, b0, u1, v1, b1, { c, r: 0.006, hi: 0.3, foot: 0.72 }); k.box((u0 + u1) / 2 - 0.009, v1 - 0.002, b0, (u0 + u1) / 2 + 0.009, v1 + 0.002, b1 + 0.001, { c: PAL.cream, r: 0.001 }); };
    card(0, 0, 0.02, 0.14, 0.098, 0.13, '#c08d5a'); card(0.02, 0.098, 0.03, 0.12, 0.17, 0.11, '#d0a06a'); card(0.17, 0, 0.02, 0.27, 0.065, 0.1, '#b57f4e');
  } else if (kind === 'hydrant') {
    k.lathe(0.025, 0.075, [[0.032, 0], [0.032, 0.012], [0.02, 0.02], [0.02, 0.085], [0.028, 0.09], [0.026, 0.108], [0.012, 0.126], [0, 0.13]], { c: PAL.amber, hi: 0.3, foot: 0.65 }, 8); k.at([0.025, 0.066, 0.075], () => k.can(0, -0.032, 0, 0.011, 0.064, { c: PAL.teal }, 6), [0, 0, Math.PI / 2]); k.ball(0.025, 0.066, 0.098, 0.013, 0.013, 0.01, { c: PAL.teal }, 6, 4);
  } else if (kind === 'sacks') {
    const bag = (u: number, w: number, s: number, c: string) => { k.lathe(u, w, [[0.45 * s, 0], [s, 0.42 * s], [0.95 * s, 0.9 * s], [0.4 * s, 1.4 * s], [0.13 * s, 1.6 * s], [0.28 * s, 1.85 * s], [0, 1.75 * s]], { c, gloss: 0.35, foot: 0.6 }, 8); k.lathe(u, w, [[0.2 * s, 1.52 * s], [0.2 * s, 1.66 * s]], { c: PAL.amber, foot: 1 }, 5); };
    bag(0, 0.08, 0.06, PAL.plumMid); bag(0.1, 0.07, 0.05, '#3a4a63'); if (hash(x, y, 325) < 0.5) bag(0.05, 0.13, 0.043, PAL.plumLight);
  } else {
    for (const b of [0.02, 0.078, 0.136]) k.box(0, 0, b, 0.2, 0.014, b + 0.024, { c: PAL.woodDark, r: 0.003 }); for (let i = 0; i < 5; i++) k.box(i * 0.041, 0.012, 0.02, i * 0.041 + 0.034, 0.026, 0.16, { c: i % 2 ? PAL.woodLight : PAL.wood, r: 0.003, hi: 0.35 });
    k.box(0.03, 0.026, 0.035, 0.16, 0.124, 0.14, { c: PAL.steelLight, r: 0.01, hi: 0.35, foot: 0.75 }); k.box(0.028, 0.06, 0.033, 0.162, 0.074, 0.142, { c: PAL.clay, r: 0.002 }); k.box(0.05, 0.085, 0.138, 0.08, 0.11, 0.144, { c: PAL.mint, glow: PAL.mint, r: 0.002 });
  }
}
