// Neon: hand-bent tubes on a dark board. One icon language for the café, blade signs and small wall lights.
import { blend } from '../neon';
import { hash } from '../props';
import { Clay, type V3 } from './clay';
import { PAL } from './look';

type Stroke = [number, number][];
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 8, ry = r): Stroke => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });
const { PI } = Math;
/** Icons in a -0.5..0.5 square: [main colour strokes, second colour strokes]. */
export const ICONS: Record<string, [Stroke[], Stroke[]]> = {
  cup: [[[[-0.34, 0.12], [-0.3, -0.24], [-0.16, -0.36], [0.1, -0.36], [0.22, -0.24], [0.26, 0.12], [-0.34, 0.12]], arc(0.26, -0.07, 0.15, PI / 2, -PI / 2, 6)], [[[-0.16, 0.22], [-0.1, 0.3], [-0.18, 0.38], [-0.12, 0.47]], [[0.06, 0.22], [0.12, 0.3], [0.04, 0.38], [0.1, 0.47]]]],
  bowl: [[[[-0.42, 0.02], [0.42, 0.02], ...arc(0, 0.02, 0.4, 0, -PI, 8, 0.36), [-0.42, 0.02]], [[-0.16, -0.4], [0.16, -0.4]]], [[[0.02, 0.06], [0.34, 0.46]], [[0.14, 0.06], [0.44, 0.4]], [[-0.26, 0.1], [-0.18, 0.2], [-0.26, 0.3]]]],
  heart: [[[[0, -0.38], [-0.38, 0.02], [-0.4, 0.22], [-0.24, 0.36], [-0.08, 0.32], [0, 0.18], [0.08, 0.32], [0.24, 0.36], [0.4, 0.22], [0.38, 0.02], [0, -0.38]]], [[[-0.2, 0.0], [-0.08, 0.0], [0, 0.12], [0.08, -0.12], [0.14, 0.0], [0.24, 0]]]],
  cat: [[[[-0.34, -0.1], [-0.34, 0.4], [-0.16, 0.2], [0.16, 0.2], [0.34, 0.4], [0.34, -0.1], [0.2, -0.32], [-0.2, -0.32], [-0.34, -0.1]]], [[[-0.15, 0.1], [-0.15, -0.04]], [[0.15, 0.1], [0.15, -0.04]]]],
  bolt: [[[[0.1, 0.44], [-0.24, -0.04], [0.0, -0.04], [-0.1, -0.44], [0.24, 0.06], [0.0, 0.06], [0.1, 0.44]]], [arc(0, 0, 0.46, PI * 0.75, PI * 1.25, 5), arc(0, 0, 0.46, -PI * 0.25, PI * 0.25, 5)]],
  eye: [[[[-0.44, 0], [-0.22, 0.2], [0, 0.26], [0.22, 0.2], [0.44, 0], [0.22, -0.2], [0, -0.26], [-0.22, -0.2], [-0.44, 0]]], [arc(0, 0, 0.13, 0, PI * 2, 8)]],
  moon: [[[...arc(0, 0, 0.4, PI * 0.35, PI * 1.65, 9), ...arc(0.2, 0, 0.32, PI * 1.6, PI * 0.45, 7), [0.18, 0.36]]], [[[0.22, 0.12], [0.22, -0.12]], [[0.1, 0], [0.34, 0]]]],
  fish: [[[[-0.44, 0], [-0.22, 0.2], [0.06, 0.2], [0.24, 0], [0.06, -0.2], [-0.22, -0.2], [-0.44, 0]], [[0.24, 0], [0.44, 0.2], [0.44, -0.2], [0.24, 0]]], [[[-0.08, 0.1], [0.0, 0], [-0.08, -0.1]], arc(-0.26, 0.04, 0.03, 0, PI * 2, 5)]],
  anchor: [[[[0, 0.2], [0, -0.4]], [[-0.36, -0.1], [-0.28, -0.32], [0, -0.42], [0.28, -0.32], [0.36, -0.1]], arc(0, 0.31, 0.1, 0, PI * 2, 8)], [[[-0.2, 0.1], [0.2, 0.1]]]],
  star: [[Array.from({ length: 11 }, (_, i) => { const a = PI / 2 + (i * PI) / 5, r = i % 2 ? 0.18 : 0.44; return [Math.cos(a) * r, Math.sin(a) * r] as [number, number]; })], [arc(0, 0, 0.07, 0, PI * 2, 6)]],
  note: [[arc(-0.2, -0.28, 0.12, 0, PI * 2, 8), arc(0.24, -0.2, 0.12, 0, PI * 2, 8), [[-0.08, -0.28], [-0.08, 0.3], [0.36, 0.4], [0.36, -0.2]]], [[[-0.08, 0.16], [0.36, 0.26]]]],
  book: [[[[0, -0.26], [0, 0.26], [-0.22, 0.34], [-0.44, 0.26], [-0.44, -0.26], [-0.22, -0.18], [0, -0.26], [0.22, -0.18], [0.44, -0.26], [0.44, 0.26], [0.22, 0.34], [0, 0.26]]], [[[-0.32, 0.1], [-0.12, 0.12]], [[0.12, 0.12], [0.32, 0.1]], [[-0.32, -0.04], [-0.12, -0.02]]]],
  train: [[[[-0.3, -0.26], [-0.3, 0.26], [-0.18, 0.4], [0.18, 0.4], [0.3, 0.26], [0.3, -0.26], [-0.3, -0.26]], [[-0.2, -0.28], [-0.32, -0.44]], [[0.2, -0.28], [0.32, -0.44]]], [[[-0.18, 0.22], [0.18, 0.22], [0.18, 0.02], [-0.18, 0.02], [-0.18, 0.22]], arc(-0.14, -0.13, 0.04, 0, PI * 2, 5), arc(0.14, -0.13, 0.04, 0, PI * 2, 5)]],
  spanner: [[[[-0.36, -0.4], [-0.44, -0.32], [0.08, 0.2], [0.08, 0.36], [0.22, 0.46], [0.22, 0.28], [0.32, 0.2], [0.46, 0.24], [0.36, 0.08], [0.2, 0.08], [-0.36, -0.4]]], [arc(-0.24, 0.24, 0.12, 0, PI * 2, 6)]],
  flower: [[Array.from({ length: 31 }, (_, i) => { const a = (i / 30) * PI * 2, r = 0.27 + 0.12 * Math.cos(a * 5); return [Math.cos(a) * r, 0.1 + Math.sin(a) * r] as [number, number]; })], [arc(0, 0.1, 0.08, 0, PI * 2, 7), [[0, -0.2], [0.02, -0.46]]]],
  crown: [[[[-0.4, -0.3], [-0.44, 0.24], [-0.2, 0.02], [0, 0.36], [0.2, 0.02], [0.44, 0.24], [0.4, -0.3], [-0.4, -0.3]]], [[[-0.3, -0.16], [0.3, -0.16]]]],
  hanger: [[[[-0.02, 0.12], [-0.46, -0.18], [-0.42, -0.28], [0.42, -0.28], [0.46, -0.18], [0.02, 0.12], [0, 0.2], [0.1, 0.27], [0.09, 0.39], [-0.02, 0.42], [-0.1, 0.35]]], [[[-0.24, -0.42], [0.24, -0.42]]]],
  washer: [[[[-0.36, -0.42], [-0.36, 0.42], [0.36, 0.42], [0.36, -0.42], [-0.36, -0.42]], arc(0, -0.08, 0.24, 0, PI * 2, 14)], [[[-0.22, 0.3], [-0.06, 0.3]], [[0.18, 0.3], [0.22, 0.3]], [[-0.13, -0.1], [-0.05, -0.03], [0.04, -0.12], [0.13, -0.05]]]],
  house: [[[[-0.44, 0.02], [0, 0.42], [0.44, 0.02]], [[-0.32, 0.1], [-0.32, -0.38], [0.32, -0.38], [0.32, 0.1]]], [[[-0.08, -0.38], [-0.08, -0.12], [0.08, -0.12], [0.08, -0.38]]]],
};

/** An icon in tubes, standing on the current frame's z = 0 plane, `s` cells tall. */
export function icon(k: Clay, name: string, x: number, y: number, s: number, a: string, b: string, on = 0, r = 0.013) {
  const [m, n] = ICONS[name];
  for (const [set, c] of [[m, a], [n, b]] as const) for (const st of set) k.tube(st.map(([u, v]) => [x + u * s, y + v * s, 0] as V3), r, { c: mix(c), glow: blend(c, '#ffffff', 0.18), power: 1.9, on, foot: 1 }, 5);
}
/** The same icon as paint: flat strokes with no light in them, for stencils and murals. */
export function mark(k: Clay, name: string, s: number, a: string, b: string, r: number) {
  const [m, n] = ICONS[name]; for (const [set, c] of [[m, a], [n, b]] as const) for (const st of set) k.tube(st.map(([u, v]) => [u * s, v * s, 0] as V3), r, { c, foot: 1 }, 3);
}
/** An unlit tube is a slightly paler version of its own colour, so a sign still reads by day. */
const mix = (c: string) => { const n = parseInt(c.slice(1), 16), f = (v: number) => Math.round(v * 0.86 + 255 * 0.09); return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`; };
const second = (c: string) => (c === PAL.cyan ? PAL.magenta : c === PAL.magenta ? PAL.amber : PAL.cyan);

/** A district sign (dressing.ts) in a wall's frame, centred on (u, v): a round-cornered board, or a blade standing out from the wall. */
export function wallSign(k: Clay, u: number, v: number, neon: string, on: number, seed: number, board: boolean, names: readonly string[], face: 0 | 1 = 0) {
  const name = names[Math.floor(hash(seed, 1, 742) * names.length)], b = second(neon), dark = { c: PAL.ink, r: 0.02, hi: 0.25, under: true };
  if (!board) {
    for (const y of [v - 0.15, v + 0.15]) k.tube([[u, y, 0], [u, y, 0.08]], 0.012, { c: PAL.steel }, 4);
    k.box(u - 0.03, v - 0.21, 0.05, u + 0.03, v + 0.21, 0.29, dark);
    k.box(u - 0.018, v - 0.19, 0.285, u + 0.018, v + 0.19, 0.302, { c: mix(neon), glow: neon, on, r: 0.006, foot: 1 });
    // The lit side is the one the camera sees: right on a south wall, left on an east wall.
    k.at([u + (face ? -0.036 : 0.036), v, 0.17], () => { icon(k, name, 0, 0.08, 0.19, neon, b, on, 0.01); for (const [i, w] of [[0, 0.07], [1, 0.05], [2, 0.065]]) k.tube([[-w, -0.06 - i * 0.045, 0], [w, -0.06 - i * 0.045, 0]], 0.009, { c: mix(b), glow: b, on, foot: 1 }, 4); }, [0, face ? -PI / 2 : PI / 2, 0]);
  } else {
    // Four outlines: a square board, a round one, a shield and a wide one with its name in bars.
    const form = Math.floor(hash(seed, 3, 742) * 4), ring = (P: Stroke, back: Stroke) => { k.at([u, v, 0], () => k.slab(back, 0, 0.035, { ...dark, r: 0.012 }, 0.012)); k.tube(P.map(([x, y]) => [u + x, v + y, 0.045] as V3), 0.007, { c: mix(b), glow: b, on, foot: 1 }, 4); };
    if (form === 1) ring(arc(0, 0, 0.18, 0, PI * 2, 18), arc(0, 0, 0.215, 0, PI * 1.9, 17));
    else if (form === 2) ring([[0, -0.21], [0.17, -0.06], [0.17, 0.17], [-0.17, 0.17], [-0.17, -0.06], [0, -0.21]], [[0, -0.255], [0.205, -0.075], [0.205, 0.205], [-0.205, 0.205], [-0.205, -0.075]]);
    else if (form === 3) {
      k.box(u - 0.3, v - 0.15, 0, u + 0.3, v + 0.15, 0.035, { ...dark, r: 0.03 }); k.tube([[u - 0.27, v - 0.12, 0.045], [u + 0.27, v - 0.12, 0.045]], 0.008, { c: mix(b), glow: b, on, foot: 1 }, 4);
      k.at([u - 0.13, v + 0.012, 0.05], () => icon(k, name, 0, 0, 0.2, neon, b, on, 0.011)); for (const [i, w] of [[0, 0.2], [1, 0.14]]) k.tube([[u + 0.03, v + 0.055 - i * 0.07, 0.05], [u + 0.03 + w, v + 0.055 - i * 0.07, 0.05]], 0.013, { c: mix(neon), glow: neon, on, foot: 1 }, 5);
      return;
    } else { k.box(u - 0.19, v - 0.19, 0, u + 0.19, v + 0.19, 0.035, { ...dark, r: 0.03 }); k.tube([[u - 0.16, v - 0.16, 0.045], [u + 0.16, v - 0.16, 0.045], [u + 0.16, v + 0.16, 0.045], [u - 0.16, v + 0.16, 0.045], [u - 0.16, v - 0.16, 0.045]], 0.007, { c: mix(b), glow: b, on, foot: 1 }, 4); }
    k.at([u, v, 0.05], () => icon(k, name, 0, 0, 0.26, neon, b, on, 0.013));
  }
}
/** The lit face of a rooftop board, 0.6 wide: frame, icon in the middle, bars either side. */
export function signFace(k: Clay, neon: string, on: number, seed: number, names: readonly string[]) {
  const b = second(neon), z = 0.042;
  k.tube([[-0.285, 0.145, z], [0.285, 0.145, z], [0.285, 0.375, z], [-0.285, 0.375, z], [-0.285, 0.145, z]], 0.009, { c: mix(neon), glow: neon, on, foot: 1 }, 4);
  k.at([0, 0.26, z], () => icon(k, names[Math.floor(hash(seed, 2, 742) * names.length)], 0, 0, 0.18, neon, b, on, 0.011));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.tube([[s * 0.12, 0.315 - i * 0.055, z], [s * (0.2 + ((seed + i) % 3) * 0.02), 0.315 - i * 0.055, z]], 0.009, { c: mix(b), glow: b, on, foot: 1 }, 4);
}
/** A screen on a wall, half a storey tall: a pale picture by day, the brightest thing in the street at night. */
export function screen(k: Clay, u: number, v: number, w: number, h: number, seed: number, names: readonly string[]) {
  const A = [PAL.cyan, PAL.magenta, PAL.mint][seed % 3], b = second(A), day = blend(A, '#2a2350', 0.62), e = 0.075;
  k.box(u - w / 2 - 0.03, v - h / 2 - 0.03, 0, u + w / 2 + 0.03, v + h / 2 + 0.03, e, { c: PAL.ink, r: 0.018, hi: 0.35, under: true });
  k.panel([u - w / 2, v - h / 2, e + 0.002], [u + w / 2, v - h / 2, e + 0.002], [u + w / 2, v + h / 2, e + 0.002], [u - w / 2, v + h / 2, e + 0.002], { c: day, glow: blend(A, '#1a1440', 0.55), power: 1.1, foot: 1 }, [0.7, 0.8, 1.2, 1.05]);
  for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7, y = v - h / 2 + 0.02, q = (0.12 + 0.3 * hash(seed, i, 743)) * h; k.panel([u - w / 2 + t * w - 0.02, y, e + 0.004], [u - w / 2 + t * w + 0.02, y, e + 0.004], [u - w / 2 + t * w + 0.02, y + q, e + 0.004], [u - w / 2 + t * w - 0.02, y + q, e + 0.004], { c: mix(b), glow: b, foot: 1 }); }
  k.at([u, v + h * 0.12, e + 0.012], () => icon(k, names[seed % names.length], 0, 0, h * 0.58, '#fff4e2', b, 0, 0.012));
  // What feeds it: a fat bundle of cables down to a junction box.
  k.box(u + w / 2 - 0.02, v - h / 2 - 0.2, 0, u + w / 2 + 0.1, v - h / 2 - 0.06, 0.06, { c: '#e0a02f', r: 0.01, hi: 0.4, under: true });
  for (let i = 0; i < 3; i++) k.bend([[u + w / 2 + 0.03, v - h * 0.2 + i * 0.03, 0.05], [u + w / 2 + 0.09 + i * 0.012, v - h * 0.3, 0.06], [u + w / 2 + 0.04 + i * 0.02, v - h / 2 - 0.07, 0.04]], 0.01, { c: [PAL.tealLight, PAL.plum, PAL.clay][i] }, 7, 4);
}
