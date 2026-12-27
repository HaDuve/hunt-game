// The smaller fixtures of a street: the metro stair, the notice board, and what people leave against a wall.
// Footprints and rolls come from props.ts (FOOT, wallJunk), so nothing here changes where you can walk.
import { blend } from '../neon';
import { hash, type WallJunk } from '../props';
import { Clay, type Paint } from './clay';
import { PAL } from './look';
import { METRO_SIGN, STAIR, stairDepth } from '../stairs';

const iron: Paint = { c: PAL.plum, r: 0.01, hi: 0.4, foot: 0.75 };
/** Metro entrance: steps that really go down into the street (render3d.ts leaves a hole in the ground for them), through a lit mouth
 *  under a tiled wall, into a passage. Then the glass brim and the pole that carries the M. `under`: false leaves out what lies below the street. */
export function metro(k: Clay, under = true) {
  const { x0, x1, top, mouth, steps, inner, floor, lintel, end, back, roof } = STAIR, tile = (i: number, j: number) => ((i + j) % 5 ? '#d8e2ea' : '#6fa8cf');
  const warm = (n: number) => blend(PAL.room, '#000000', n);
  if (under) {
    // Steps: each darker where the one above throws its shade, with an amber edge, so you can count them from above. Warmer further down.
    const flight = (from: number, to: number, n: number, c0: string, c1: string, glow: (t: number) => string) => {
      for (let i = 0; i < n; i++) {
        const z1 = from + ((to - from) * i) / n, z0 = from + ((to - from) * (i + 1)) / n, y = stairDepth(z0), t = i / (n - 1);
        k.panel([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], { c: blend(c0, c1, t), glow: glow(t), out: [0, 1, 0], foot: 1 }, [0.5, 0.5, 1, 1]);
        k.panel([x0, y + 0.003, z0 + 0.024], [x1, y + 0.003, z0 + 0.024], [x1, y + 0.003, z0], [x0, y + 0.003, z0], { c: PAL.amber, glow: blend(PAL.amber, '#000000', 0.5), out: [0, 1, 0], foot: 1 });
      }
    };
    flight(top, mouth, steps, '#d9cbd8', '#c0a9b8', (t) => warm(0.92 - t * 0.12)); flight(mouth, end, inner, '#e2bd96', '#ffdca6', (t) => warm(0.65 - t * 0.35));
    k.panel([x0, floor, end], [x1, floor, end], [x1, 0, end], [x0, 0, end], { c: PAL.cream, glow: warm(0.15), power: 1.2, out: [0, 0, 1], foot: 1 });
    // The wall beside them: quiet tiles under a blue line, warm further in.
    k.panel([x0, floor, end], [x0, floor, top], [x0, -0.001, top], [x0, -0.001, end], { c: '#8fa3ba', glow: warm(0.9), out: [1, 0, 0], foot: 1 });
    for (let j = 0; j < 7; j++) for (let i = 0; i < 12; i++) {
      const z = top - 0.012 - (i + 1) * 0.115, y = -0.04 - (j + 1) * 0.08; if (z < end || y + 0.07 < stairDepth(z)) continue;
      k.panel([x0 + 0.003, y, z], [x0 + 0.003, y, z + 0.108], [x0 + 0.003, y + 0.073, z + 0.108], [x0 + 0.003, y + 0.073, z], { c: z < mouth ? '#ffe0b0' : blend('#aebfce', '#f0d2a8', Math.max(0, 1 - (z - mouth) / 0.4) * 0.7), gloss: 0.4, glow: warm(z < mouth ? 0.6 : 0.9), out: [1, 0, 0], foot: 1 });
    }
    k.panel([x0 + 0.004, -0.034, end], [x0 + 0.004, -0.034, top], [x0 + 0.004, -0.008, top], [x0 + 0.004, -0.008, end], { c: '#3f7fd0', glow: '#12305e', out: [1, 0, 0], foot: 1 });
  }
  // Kerb round the opening, and rails on both sides so it reads as a way down.
  k.box(x0 - 0.045, 0, mouth - 0.01, x0, 0.03, top + 0.01, { c: PAL.kerb, r: 0.008, hi: 0.4 }); k.box(x1, 0, mouth - 0.01, x1 + 0.045, 0.03, top + 0.01, { c: PAL.kerb, r: 0.008, hi: 0.4 });
  for (const x of [x0 - 0.023, x1 + 0.023]) { for (const z of [0.36, 0.62, 0.88]) k.can(x, 0.03, z, 0.008, 0.115, iron, 6); k.tube([[x, 0.145, 0.25], [x, 0.145, 0.89]], 0.01, { c: PAL.amber, gloss: 0.6, foot: 1 }, 6); }
  // The house over them: two piers and a lintel with a row of glazed tiles and a band of blue light; inside it the steps go on down.
  const shell: Paint = { c: '#3b6f9e', top: PAL.kerb, r: 0.014, hi: 0.35, foot: 0.65 }, a = x0 - 0.05, b = x1 + 0.05;
  k.box(a, 0, back, x0 + 0.002, roof, mouth, shell); k.box(x1 - 0.002, 0, back, b, roof, mouth, shell); k.box(a, lintel, back, b, roof, mouth, { ...shell, under: true });
  k.panel([x0, -0.03, back + 0.004], [x1, -0.03, back + 0.004], [x1, lintel, back + 0.004], [x0, lintel, back + 0.004], { c: '#e0a868', glow: warm(0.55), out: [0, 0, 1], foot: 1 });
  k.panel([x0 + 0.003, -0.03, back], [x0 + 0.003, -0.03, mouth], [x0 + 0.003, lintel, mouth], [x0 + 0.003, lintel, back], { c: '#ffd9a0', glow: warm(0.55), out: [1, 0, 0], foot: 1 });
  k.box(x0, lintel - 0.012, mouth - 0.012, x1, lintel + 0.01, mouth + 0.012, { c: PAL.cream, glow: PAL.bulb, r: 0.004, foot: 1, under: true });
  for (let i = 0; i < 8; i++) k.box(a + 0.014 + i * 0.0855, lintel + 0.022, mouth - 0.005, a + 0.09 + i * 0.0855, lintel + 0.092, mouth + 0.006, { c: tile(i, 1), r: 0.004, foot: 0.95 });
  k.box(a, roof - 0.07, mouth - 0.004, b, roof - 0.025, mouth + 0.012, { c: '#7ab8ff', glow: '#3f8dff', power: 1.3, r: 0.004, foot: 1 }); k.box(b - 0.004, roof - 0.07, back + 0.01, b + 0.008, roof - 0.025, mouth, { c: '#7ab8ff', glow: '#3f8dff', power: 1.3, r: 0.004, foot: 1 });
  k.box(b, 0.14, 0.075, b + 0.01, 0.46, 0.235, { ...iron }); k.box(b + 0.006, 0.152, 0.087, b + 0.014, 0.448, 0.223, { c: PAL.cream, glow: '#6b5a3c', r: 0.002, foot: 1 });
  for (const [c, u, v, w] of [[PAL.clay, 0.37, 0.31, 0.25], [PAL.teal, 0.22, 0.34, 0.39], [PAL.amber, 0.29, 0.2, 0.32]] as const) k.tube([[b + 0.017, u, 0.21], [b + 0.017, v, 0.155], [b + 0.017, w, 0.1]], 0.005, { c, foot: 1 }, 4);
  // Brim: ribs and panes curling out over the first step.
  for (const u of [0.17, 0.5, 0.83]) k.bend([[u, roof - 0.02, 0.2], [u, roof + 0.1, 0.2], [u, roof + 0.16, 0.3], [u, roof + 0.17, 0.46]], 0.013, iron, 8, 5);
  const arc: [number, number][] = [[roof + 0.05, 0.19], [roof + 0.115, 0.215], [roof + 0.158, 0.3], [roof + 0.172, 0.46]];
  for (let i = 0; i < 3; i++) for (const [a, b] of [[0.18, 0.49], [0.51, 0.82]]) k.panel([a, arc[i][0], arc[i][1]], [b, arc[i][0], arc[i][1]], [b, arc[i + 1][0], arc[i + 1][1]], [a, arc[i + 1][0], arc[i + 1][1]], { c: blend(PAL.glass, PAL.cream, 0.25 + i * 0.15), glow: '#1f3a55', gloss: 0.9, out: [0, 1, 0.3] });
  k.box(0.15, roof + 0.155, 0.445, 0.85, roof + 0.19, 0.475, { ...iron, under: true }); k.box(0.17, roof + 0.162, 0.474, 0.83, roof + 0.18, 0.482, { c: PAL.cream, glow: PAL.bulb, r: 0.003, foot: 1 });
  // The mast for the M over the house (its disc is a sign the renderer hangs there), and a bollard by the first step.
  k.lathe(METRO_SIGN.x, METRO_SIGN.y, [[0.034, roof], [0.034, roof + 0.02], [0.016, roof + 0.04], [0.013, 1.24]], iron, 7);
  k.lathe(0.855, 0.855, [[0.026, 0], [0.026, 0.02], [0.018, 0.03], [0.018, 0.15], [0.024, 0.16], [0.02, 0.185], [0, 0.19]], iron, 8); k.can(0.855, 0.1, 0.855, 0.02, 0.025, { c: PAL.amber }, 8);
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
