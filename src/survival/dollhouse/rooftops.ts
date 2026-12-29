// What breaks the skyline. Roofs nobody can climb to get a real shape: tiles, sheds, glasshouses, a storey set back. Roofs you
// can walk stay flat and open, and carry their shape along the two back edges, where it hides nothing and nobody walks.
import { blend } from '../neon';
import { PAL } from './look';
import type { Clay, Paint, V3 } from './clay';
import type { Quarter } from './districts';
import { DEN } from '../roofs';

export type Top = 'gable' | 'hip' | 'mansard' | 'saw' | 'vault' | 'glass' | 'step' | 'hut';
/** All in a cell's own frame, y 0 on the roof, 0.34 at most: no shape reaches past the roof's far corner on screen, so none hides more street. */
export function topOff(k: Clay, kind: Top, q: Quarter, wall: string, tile: string, turn: boolean, seed: number) {
  const trim = blend(q.trim, wall, 0.25), T: Paint = { c: tile, r: 0.006, hi: 0.3, foot: 0.86 }, dark = blend(tile, PAL.ink, 0.3), lit = seed % 3 > 0;
  const pane = (a: V3, b: V3, c: V3, d: V3, on = lit) => k.panel(a, b, c, d, { c: on ? blend(PAL.glass, PAL.room, 0.35) : blend(PAL.glassDark, PAL.glass, 0.35), glow: on ? PAL.room : undefined, gloss: 0.8 }, [0.75, 0.75, 1.1, 1.1]);
  k.at([0.5, 0, 0.5], () => k.at([-0.5, 0, -0.5], () => {
    if (kind === 'gable') {
      const h = 0.33; k.slab([[1.01, 0.04], [0.5, h], [-0.01, 0.04]], 0.0, 1.0, { c: wall, r: 0.005, foot: 0.95 });
      for (const s of [-1, 1]) {
        const e = 0.5 + s * 0.57, y = 0.02, n: [number, number][] = [[e, y], [e, y + 0.035], [0.5, h + 0.04], [0.5, h]]; k.slab(s > 0 ? n : [...n].reverse(), -0.045, 1.045, T);
        // Rows of tiles: a shadow line under each course.
        for (let i = 1; i < 6; i++) { const t = i / 6, u = e + (0.5 - e) * t, v = y + 0.037 + (h + 0.005 - y) * t; k.panel([u, v, -0.045], [u, v, 1.045], [u - s * 0.018, v + 0.012, 1.045], [u - s * 0.018, v + 0.012, -0.045], { c: dark, out: [s * 0.4, 1, 0] }); }
      }
      k.tube([[0.5, h + 0.035, -0.05], [0.5, h + 0.035, 1.05]], 0.022, { c: blend(tile, PAL.cream, 0.3) }, 6, 0.022, true);
      // A round attic light in the gable end.
      k.at([0.5, 0.17, 1.0], () => { k.lathe(0, 0, [[0.075, 0], [0.075, 0.014], [0.055, 0.02]], { c: trim }, 14); k.lathe(0, 0, [[0.055, 0.012], [0, 0.013]], { c: PAL.glassDark, glow: lit ? PAL.room : undefined, foot: 1 }, 12); }, [Math.PI / 2, 0, 0]);
      if (seed % 2) k.block(0.74, 0.12, 0.24, 0.12, 0.26, 0.12, { c: blend(wall, PAL.clay, 0.4), top: PAL.plum, r: 0.012 });
    } else if (kind === 'hip' || kind === 'mansard') {
      const m = kind === 'mansard', h = m ? 0.27 : 0.34, i = m ? 0.17 : 0.499, o = -0.05, P = (u: number, y: number, w: number): V3 => [u, y, w], n = m ? 4 : 5;
      for (let j = 0; j < n; j++) {
        // Courses of tiles, each a little proud of the one above.
        const a = o + (i - o) * (j / n), b = o + (i - o) * ((j + 1) / n) + 0.012, ya = 0.03 + h * (j / n), yb = 0.03 + h * ((j + 1) / n), c: Paint = { c: blend(tile, j % 2 ? PAL.cream : PAL.ink, 0.05), hi: 0.1, foot: 1 };
        k.panel(P(a, ya, 1 - a), P(1 - a, ya, 1 - a), P(1 - b, yb, 1 - b), P(b, yb, 1 - b), { ...c, out: [0, 0.6, 1] }, [0.82, 0.82, 1.06, 1.06]); k.panel(P(1 - a, ya, 1 - a), P(1 - a, ya, a), P(1 - b, yb, b), P(1 - b, yb, 1 - b), { ...c, out: [1, 0.6, 0] }, [0.82, 0.82, 1.06, 1.06]);
        k.panel(P(a, ya, a), P(1 - a, ya, a), P(1 - b, yb, b), P(b, yb, b), { ...c, out: [0, 0.6, -1] }); k.panel(P(a, ya, 1 - a), P(a, ya, a), P(b, yb, b), P(b, yb, 1 - b), { ...c, out: [-1, 0.6, 0] });
      }
      for (const [u, w, s, z] of [[o, o, i, i], [1 - o, o, 1 - i, i], [o, 1 - o, i, 1 - i], [1 - o, 1 - o, 1 - i, 1 - i]]) k.tube([[u, 0.035, w], [s, h + 0.035, z]], 0.016, { c: blend(tile, PAL.cream, 0.28) }, 5);
      if (!m) { k.lathe(0.5, 0.5, [[0.035, h + 0.01], [0.04, h + 0.04], [0.012, h + 0.06], [0.022, h + 0.09], [0, h + 0.13]], { c: PAL.amber, gloss: 0.8 }, 8); return; }
      k.box(i - 0.02, h + 0.02, i - 0.02, 1 - i + 0.02, h + 0.06, 1 - i + 0.02, { c: trim, top: dark, r: 0.012, hi: 0.3 });
      for (const f of [0, 1]) k.at([0.5, 0, 0.5], () => { k.box(-0.13, 0.06, 0.34, 0.13, 0.25, 0.49, { c: trim, r: 0.012 }); pane([-0.085, 0.09, 0.493], [0.085, 0.09, 0.493], [0.085, 0.215, 0.493], [-0.085, 0.215, 0.493], (seed + f) % 2 > 0); k.box(-0.16, 0.245, 0.32, 0.16, 0.275, 0.52, { c: dark, r: 0.01 }); k.box(-0.007, 0.09, 0.488, 0.007, 0.215, 0.502, { c: trim, r: 0.003 }); }, [0, f * Math.PI / 2, 0]);
    } else if (kind === 'saw') {
      for (const a of [0, 0.5]) {
        k.slab([[a + 0.5, 0.03], [a + 0.5, 0.29], [a, 0.05], [a, 0.03]], 0.0, 1.0, { ...T, c: blend(wall, PAL.steelLight, 0.25) }); k.slab([[a + 0.52, 0.28], [a + 0.52, 0.31], [a - 0.005, 0.075], [a - 0.005, 0.045]], -0.03, 1.03, T);
        for (let i = 0; i < 4; i++) pane([a + 0.503, 0.07, 0.96 - i * 0.235], [a + 0.503, 0.07, 0.765 - i * 0.235], [a + 0.503, 0.255, 0.765 - i * 0.235], [a + 0.503, 0.255, 0.96 - i * 0.235], (seed + i) % 4 > 0);
      }
    } else if (kind === 'vault' || kind === 'glass') {
      const g = kind === 'glass', arc = (R: number, h: number): [number, number][] => Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI; return [0.5 + Math.cos(a) * R, 0.035 + Math.sin(a) * h] as [number, number]; });
      k.slab(arc(0.5, 0.3), 0.01, 0.99, g ? { c: '#a9dcd6', glow: blend(PAL.leafLight, '#000000', 0.35), gloss: 0.9, r: 0.004, foot: 0.9 } : { ...T, r: 0.004 });
      for (const z of [0, 0.25, 0.5, 0.75, 1]) k.tube(arc(0.51, 0.31).map(([u, v]) => [u, v, z] as V3), g ? 0.013 : 0.018, { c: g ? PAL.cream : blend(tile, PAL.cream, 0.3) }, 5);
      if (g) { for (const u of [0.2, 0.5, 0.8]) k.tube([[u, 0.04 + 0.31 * Math.sqrt(1 - ((u - 0.5) / 0.51) ** 2), 0], [u, 0.04 + 0.31 * Math.sqrt(1 - ((u - 0.5) / 0.51) ** 2), 1]], 0.009, { c: PAL.cream }, 4); for (let i = 0; i < 5; i++) k.ball(0.18 + i * 0.16, 0.1 + (i % 2) * 0.05, 1.0, 0.07, 0.07 + (i % 2) * 0.03, 0.02, { c: i % 2 ? PAL.leaf : PAL.leafLight }, 7, 5); }
      else k.at([0.5, 0.14, 0.995], () => { k.lathe(0, 0, [[0.13, 0], [0.13, 0.014], [0.1, 0.02]], { c: trim }, 16); k.lathe(0, 0, [[0.1, 0.012], [0, 0.013]], { c: PAL.glassDark, glow: lit ? PAL.room : undefined, foot: 1 }, 14); }, [Math.PI / 2, 0, 0]);
    } else if (kind === 'step') {
      k.box(0.13, 0, 0.13, 0.87, 0.3, 0.87, { c: blend(wall, PAL.cream, 0.12), r: 0.012, foot: 0.85 }); k.box(0.1, 0.28, 0.1, 0.9, 0.335, 0.9, { c: trim, top: tile, r: 0.014, hi: 0.3 });
      for (const f of [0, 1]) k.at([0.5, 0, 0.5], () => { for (const u of [-0.24, 0, 0.24]) { k.box(u - 0.1, 0.05, 0.36, u + 0.1, 0.25, 0.38, { c: trim, r: 0.006 }); pane([u - 0.08, 0.07, 0.382], [u + 0.08, 0.07, 0.382], [u + 0.08, 0.23, 0.382], [u - 0.08, 0.23, 0.382], (seed + f + Math.round(u * 5)) % 3 !== 0); } }, [0, f * Math.PI / 2, 0]);
      for (let i = 0; i < 4; i++) { k.ball(0.2 + i * 0.2, 0.03, 0.94, 0.05, 0.05, 0.035, { c: i % 2 ? PAL.leaf : PAL.leafLight, foot: 0.6 }, 7, 5); k.ball(0.94, 0.03, 0.14 + i * 0.2, 0.035, 0.05, 0.05, { c: i % 2 ? PAL.leafLight : PAL.leafDark, foot: 0.6 }, 7, 5); }
    } else hut(k, 0.12, 0.12, wall, tile, trim, seed);
  }), [0, turn && kind !== 'saw' ? Math.PI / 2 : 0, 0]);
}
/** The top of a stairwell: a little house with a lean-to roof, its door towards you. */
function hut(k: Clay, u: number, w: number, wall: string, tile: string, trim: string, seed: number) {
  k.at([u, 0, w], () => {
    k.slab([[0.46, 0], [0.46, 0.24], [0, 0.34], [0, 0]], 0, 0.42, { c: blend(wall, PAL.cream, 0.14), r: 0.008, foot: 0.85 }); k.slab([[0.51, 0.215], [0.51, 0.245], [-0.03, 0.37], [-0.03, 0.34]], -0.03, 0.47, { c: tile, r: 0.006, hi: 0.35 });
    k.box(0.1, 0, 0.41, 0.28, 0.21, 0.432, { c: [PAL.teal, PAL.clay, PAL.amber][seed % 3], r: 0.01 }); k.ball(0.25, 0.1, 0.436, 0.01, 0.01, 0.01, { c: PAL.cream }, 5, 4); k.box(0.33, 0.12, 0.41, 0.42, 0.2, 0.428, { c: trim, r: 0.006 });
    k.ball(0.19, 0.25, 0.44, 0.016, 0.016, 0.016, { c: '#ffe3ae', glow: PAL.bulb }, 6, 4);
  });
}
/** A den (roofs.ts): the hut of a stairwell whose tin roof runs on over a mattress somebody left there. */
export function den(k: Clay, wall: string, tile: string, trim: string, seed: number) {
  const { x0, y0, x1, y1, hut: u, bed: [a, w0, b, w1], h } = DEN, wood: Paint = { c: PAL.wood, r: 0.006, foot: 0.8 }, cloth = [PAL.clay, PAL.teal, '#e3a23a'][seed % 3], side = blend(wall, PAL.cream, 0.14);
  const roof = (x: number) => 0.385 - 0.1 * x;
  k.slab([[u, 0], [u, roof(u)], [x0, roof(x0)], [x0, 0]], y0, y1 - 0.02, { c: side, r: 0.008, foot: 0.85 });
  k.box(x0 + 0.05, 0, y1 - 0.022, x0 + 0.21, 0.24, y1 - 0.002, { c: [PAL.teal, PAL.clay, PAL.amber][(seed + 1) % 3], r: 0.01 }); k.ball(x0 + 0.18, 0.12, y1 + 0.002, 0.01, 0.01, 0.01, { c: PAL.cream }, 5, 4);
  // Boards at the back keep the wind out, two posts hold the tin.
  for (let i = 0; i < 4; i++) k.box(u, 0.015 + i * 0.07, y0, x1 - 0.01, 0.075 + i * 0.07, y0 + 0.016, { ...wood, c: i % 2 ? PAL.wood : PAL.woodLight });
  for (const w of [y0 + 0.02, y1 - 0.015]) k.tube([[x1 - 0.02, 0, w], [x1 - 0.02, roof(x1), w]], 0.011, { c: PAL.woodDark, foot: 0.8 }, 5);
  k.slab([[x1 + 0.04, roof(x1 + 0.04)], [x1 + 0.04, roof(x1 + 0.04) + 0.024], [x0 - 0.03, roof(x0 - 0.03) + 0.024], [x0 - 0.03, roof(x0 - 0.03)]], y0 - 0.03, y1 + 0.03, { c: tile, r: 0.006, hi: 0.35, under: true });
  for (let i = 0; i <= 8; i++) { const x = x0 + ((x1 - x0) * i) / 8; k.tube([[x, roof(x) + 0.028, y0 - 0.025], [x, roof(x) + 0.028, y1 + 0.025]], 0.007, { c: blend(tile, PAL.cream, 0.25) }, 4); }
  // The bed: a pallet, a mattress, a pillow by the hut and a blanket pushed down to the foot.
  k.box(a, 0, w0, b, 0.022, w1, wood); k.box(a + 0.008, 0.02, w0 + 0.008, b - 0.008, h, w1 - 0.008, { c: PAL.cream, r: 0.014, hi: 0.3 }); k.box(a + 0.015, h - 0.004, w0 + 0.03, a + 0.1, h + 0.024, w1 - 0.03, { c: '#f4e3c8', r: 0.014, hi: 0.35 });
  k.box(b - 0.16, h - 0.028, w0, b + 0.002, h + 0.01, w1 + 0.003, { c: cloth, r: 0.01, hi: 0.3 }); for (const x of [b - 0.12, b - 0.05]) k.box(x, h - 0.029, w0 - 0.001, x + 0.022, h + 0.012, w1 + 0.005, { c: PAL.cream, r: 0.004 });
  // A lamp under the tin, so you find it at night.
  k.tube([[u + 0.03, roof(u), y1 - 0.02], [u + 0.03, roof(u) - 0.045, y1 - 0.02]], 0.004, { c: PAL.plum }, 3); k.ball(u + 0.03, roof(u) - 0.06, y1 - 0.02, 0.02, 0.024, 0.02, { c: '#ffe3ae', glow: PAL.bulb, power: 1.4, foot: 1 }, 7, 5);
  k.box(x0 - 0.004, roof(x0) - 0.05, y1 - 0.004, u + 0.01, roof(x0) - 0.035, y1 + 0.002, { c: trim, r: 0.004 });
}
/** One slim tall thing on a far roof corner, where it stands in nobody's way: a striped stack, a tank on legs, or a lattice mast. */
export function spike(k: Clay, kind: number, tile: string, accent: string) {
  if (kind === 0) {
    k.lathe(0, 0, [[0.085, 0], [0.085, 0.05], [0.062, 0.06], [0.05, 0.78]], { c: PAL.steelLight, foot: 0.8 }, 12); for (const y of [0.3, 0.52, 0.74]) k.can(0, y, 0, 0.062, 0.07, { c: accent, hi: 0.3 }, 12); k.can(0, 0.8, 0, 0.058, 0.025, { c: PAL.plum }, 12);
  } else if (kind === 1) {
    for (const [u, w] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.tube([[u * 0.12, 0, w * 0.12], [u * 0.085, 0.42, w * 0.085]], 0.014, { c: PAL.plum, foot: 0.8 }, 5);
    k.tube([[-0.11, 0.12, 0.11], [0.09, 0.36, 0.09]], 0.008, { c: PAL.plum }, 4); k.tube([[0.11, 0.12, 0.11], [0.09, 0.36, -0.09]], 0.008, { c: PAL.plum }, 4);
    k.lathe(0, 0, [[0.02, 0.4], [0.15, 0.42], [0.155, 0.7]], { c: PAL.wood, foot: 0.8 }, 14); for (const y of [0.47, 0.62]) k.can(0, y, 0, 0.16, 0.022, { c: PAL.steel }, 14); k.lathe(0, 0, [[0.18, 0.69], [0.17, 0.71], [0, 0.85]], { c: tile, hi: 0.3 }, 14);
  } else {
    for (const [u, w] of [[-1, 0.6], [1, 0.6], [0, -1]]) k.tube([[u * 0.1, 0, w * 0.1], [0, 0.86, 0]], 0.011, { c: accent, foot: 0.8 }, 4);
    for (let i = 1; i < 5; i++) { const y = i * 0.16, q = 0.1 * (1 - y / 0.86), P: V3[] = [[-q, y, q * 0.6], [q, y, q * 0.6], [0, y, -q], [-q, y, q * 0.6]]; k.tube(P, 0.007, { c: PAL.cream }, 4); }
    k.ball(0, 0.88, 0, 0.026, 0.026, 0.026, { c: PAL.magenta, glow: PAL.magenta, foot: 1 }, 9, 6);
  }
}
/** The back edge of a roof you can walk: a false front with a district's own outline. Drawn along u 0..1, up from the roof. */
export function crest(k: Clay, kind: Top, wall: string, trim: string, seed: number) {
  const P: [number, number][] = kind === 'gable' || kind === 'hip' ? [[1, 0], [0.98, 0.07], [0.72, 0.07], [0.5, 0.23], [0.28, 0.07], [0.02, 0.07], [0, 0]]
    : kind === 'step' || kind === 'saw' ? [[1, 0], [1, 0.07], [0.8, 0.07], [0.8, 0.14], [0.64, 0.14], [0.64, 0.21], [0.36, 0.21], [0.36, 0.14], [0.2, 0.14], [0.2, 0.07], [0, 0.07], [0, 0]]
      : [[1, 0], ...Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI; return [0.5 + Math.cos(a) * 0.4, 0.06 + Math.sin(a) * 0.16] as [number, number]; }), [0, 0]];
  k.slab(P, -0.03, 0.03, { c: wall, r: 0.006, foot: 0.85 }); const top = P.slice(1, -1).map(([u, v]) => [u, v + 0.006, 0] as V3); k.tube(top, 0.024, { c: trim, hi: 0.3 }, 5);
  k.at([0.5, 0.1, 0.03], () => { k.lathe(0, 0, [[0.05, 0], [0.05, 0.012], [0.034, 0.018]], { c: trim }, 12); k.lathe(0, 0, [[0.034, 0.01], [0, 0.012]], { c: seed % 2 ? PAL.amber : PAL.tealLight, glow: seed % 2 ? '#8a5a1c' : '#1f6f78', foot: 1 }, 10); }, [Math.PI / 2, 0, 0]);
}
export { hut };
/** A skirt of tiles round the top of a wall, outside it: the roof above stays as open to walk as it was. Wall frame, u 0..1. `ends`: does it turn a corner there? */
export function eave(k: Clay, H: number, tile: string, trim: string, tin: boolean, ends: [boolean, boolean]) {
  const d = 0.115, h = tin ? 0.1 : 0.17, n = tin ? 1 : 3, y1 = H + 0.05, a = ends[0] ? 1 : 0, b = ends[1] ? 1 : 0;
  for (let j = 0; j < n; j++) {
    const t0 = j / n, t1 = (j + 1) / n, z0 = 0.02 + d * (1 - t0), z1 = 0.02 + d * (1 - t1) - 0.006, v0 = y1 - h * (1 - t0), v1 = y1 - h * (1 - t1), c = blend(tile, j % 2 ? PAL.cream : PAL.ink, 0.06);
    k.panel([-a * z0, v0, z0], [1 + b * z0, v0, z0], [1 + b * z1, v1 + 0.006, z1], [-a * z1, v1 + 0.006, z1], { c, out: [0, 0.6, 1] }, [0.8, 0.8, 1.1, 1.1]);
  }
  k.box(-a * (d + 0.02), y1 - h - 0.02, -0.01, 1 + b * (d + 0.02), y1 - h + 0.006, d + 0.026, { c: trim, r: 0.007, hi: 0.35, under: true });
  if (tin) for (let i = 0; i <= 8; i++) k.tube([[i / 8, y1 - h + 0.004, d + 0.022], [i / 8, y1, 0.02]], 0.007, { c: blend(tile, PAL.cream, 0.3) }, 4);
  if (b) k.tube([[1 + d + 0.02, y1 - h, d + 0.02], [1.02, y1, 0.02]], 0.014, { c: blend(tile, PAL.cream, 0.28) }, 5);
}
/** A cable's mast from its foot at `y0` to its top at `y1`. */
export function cableMast(k: Clay, y0: number, y1: number) {
  const iron: Paint = { c: blend(PAL.plumMid, PAL.plumLight, 0.6), hi: 0.3, foot: 0.75 }; k.lathe(0, 0, [[0.05, y0], [0.05, y0 + 0.03], [0.018, y0 + 0.055], [0.011, y1 - 0.02], [0, y1]], iron, 7);
  k.tube([[-0.06, y1 - 0.05, 0.06], [0.06, y1 - 0.05, -0.06]], 0.009, iron, 4); for (const s of [-1, 1]) k.lathe(s * 0.055, -s * 0.055, [[0.014, y1 - 0.045], [0.018, y1 - 0.03], [0.01, y1 - 0.015], [0, y1 - 0.012]], { c: PAL.cream, foot: 0.9 }, 6);
  k.ball(0, y1 + 0.012, 0, 0.017, 0.017, 0.017, { c: PAL.bulb, glow: PAL.bulb }, 6, 4);
}
