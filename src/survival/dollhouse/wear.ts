// The wardrobe: garments, boots, hands, hair and gear that crew.ts, corps.ts and crowd.ts dress people in. Metres, on the upright
// person of sculpt.ts. `s` is 1 for the person's left and -1 for their right.
import * as THREE from 'three';
import { finest, type Paint, type V3 } from './clay';
import { cap, head, type HeadKey, type HeadOpt } from './head';
import { B, JOINT, boots, hair, skin, trim } from './people';
import { CHROME, K, bunch, drape, noise, ribs, rumple, sum, type Fold, type Loft, type Sculpt } from './sculpt';

export type Side = 1 | -1;
export const both = (f: (s: Side) => void) => { f(1); f(-1); };
export const inky: Paint = { c: '#262230', foot: 0.9, hi: 0.35 }, leather: Paint = { c: '#4a3024', foot: 0.9, hi: 0.3 }, steel: Paint = { c: '#a9b0c4', foot: 0.95, gloss: 0.8, hi: 0.4, sway: CHROME }, brass: Paint = { c: '#c9994e', foot: 0.95, gloss: 0.7, hi: 0.4, sway: CHROME }, rubber: Paint = { c: '#1b1822', foot: 0.9, hi: 0.25 };
const HIP = JOINT.hipY / K, KNEE = JOINT.kneeY / K, ELBOW = JOINT.elbowY / K, LEG = JOINT.legZ / K, SH = JOINT.shZ / K;
const BL = (s: Side) => ({ arm: s > 0 ? B.armL : B.armR, fore: s > 0 ? B.foreL : B.foreR, leg: s > 0 ? B.legL : B.legR, shin: s > 0 ? B.shinL : B.shinR, foot: s > 0 ? B.footL : B.footR });
const legBone = (s: Side) => (p: THREE.Vector3) => (p.z > KNEE ? BL(s).leg : BL(s).shin), armBone = (s: Side) => (p: THREE.Vector3) => (p.z > ELBOW ? BL(s).arm : BL(s).fore);
/** Long skirts and coat tails: the hips carry the top, each half below follows its own leg. */
export const tails = (above: number, shin = false) => (p: THREE.Vector3) => (p.z > 0.97 ? above : p.z > HIP - 0.03 ? B.hips : shin && p.z < KNEE - 0.06 ? (p.x > 0 ? B.shinL : B.shinR) : p.x > 0 ? B.legL : B.legR);

/** Trousers: two legs and a seat. `w`: how wide they are cut. */
export function trousers(k: Sculpt, o: Paint, x: { w?: number; end?: number; crease?: number; seam?: boolean } = {}) {
  const w = x.w ?? 1, c = x.crease ?? 1, end = x.end ?? 0.13, out = {} as Record<Side, Loft>;
  both((s) => {
    out[s] = k.loft([[s * 0.085, 0, 0.93], [s * 0.1, -0.006, 0.7], [s * LEG, -0.014, KNEE], [s * LEG, 0.006, 0.29], [s * LEG, 0.012, end]], [[0.088, 0.102], [0.088 * w, 0.096 * w], [0.074 * w, 0.082 * w], [0.073 * w, 0.082 * w], [0.064 * w, 0.07 * w]], o,
      { rings: 17, seg: 13, bone: legBone(s), cap: [true, false], fold: sum(bunch(0.55, 0.1, 0.013 * c, 11, s + 3), bunch(0.93, 0.13, 0.014 * c, 10, s + 7, 0), bunch(0.1, 0.12, 0.008 * c, 9, s, 0), rumple(0.007 * c, 8, s * 4)) });
    if (x.seam !== false) k.seam(out[s], [[s > 0 ? 0.25 : 0.75, 0.04], [s > 0 ? 0.25 : 0.75, 0.5], [s > 0 ? 0.25 : 0.75, 0.96]]);
  });
  k.b = B.hips; const seat = k.loft([[0, 0.004, 0.83], [0, 0.004, 0.9], [0, 0, 1.0]], [[0.09, 0.09], [0.165, 0.114], [0.145, 0.102]], o, { rings: 6, seg: 16, n: 2.2, fold: rumple(0.004 * c, 9, 3), cap: [true, false] });
  return { ...out, seat };
}
/** A belt with a buckle and, if asked, pouches at these places round it. */
export function belt(k: Sculpt, seat: Loft, o: Paint, buckle: Paint = brass, pouches: readonly number[] = [], v = 0.72) {
  k.strap(seat, Array.from({ length: 13 }, (_, i) => [i / 12 - 0.0001 * i, v] as const), 0.036, 0.007, o, 20); k.plate(seat, 0, v, 0.044, 0.036, 0.014, buckle);
  for (const u of pouches) k.pocket(seat, u, v - 0.12, 0.06, 0.075, 0.034, o, brass);
}
export type Boot = { up?: Paint; sole?: Paint; mid?: Paint; toe?: Paint; cuff?: Paint; lace?: Paint; shaft?: number; big?: number };
/** Heavy boots: a lugged sole, a welt, a toe cap, laces, a cuff. */
export function boot(k: Sculpt, x: Boot = {}) {
  const up = x.up ?? boots(), sole = x.sole ?? rubber, shaft = x.shaft ?? 0.2, g = x.big ?? 1;
  both((s) => {
    const L = (a: number, b: number, c: number): V3 => { const t = s * 0.16, y = b * g; return [s * LEG + (a * g) * Math.cos(t) - y * Math.sin(t), y * Math.cos(t) + a * g * Math.sin(t), c]; }, U: V3 = [0, 0, 1];
    k.b = BL(s).foot;
    k.loft([L(0, 0.085, 0.062), L(0, 0, 0.074), L(0, -0.08, 0.066), L(0, -0.185, 0.05)], [[0.034 * g, 0.036 * g], [0.05 * g, 0.056 * g], [0.055 * g, 0.044 * g], [0.041 * g, 0.027 * g]], up, { front: U, rings: 8, seg: 10, n: 2.5, round: 0.6 });
    k.loft([L(0, 0.104, 0.019), L(0, 0.05, 0.019), L(0, -0.03, 0.019), L(0, -0.11, 0.019), L(0, -0.208, 0.024)], [[0.03 * g, 0.018], [0.052 * g, 0.019], [0.053 * g, 0.019], [0.064 * g, 0.019], [0.034 * g, 0.016]], sole, { front: U, rings: 8, seg: 10, n: 4, round: 0.3 });
    k.loft([L(0, 0.1, 0.04), L(0, 0.05, 0.04), L(0, -0.03, 0.04), L(0, -0.11, 0.041), L(0, -0.206, 0.044)], [[0.031 * g, 0.0065], [0.054 * g, 0.0065], [0.055 * g, 0.0065], [0.0645 * g, 0.0065], [0.035 * g, 0.006]], x.mid ?? { c: '#d8c8a8' }, { front: U, rings: 8, seg: 10, n: 3, round: 0.3 });
    if (x.toe) k.loft([L(0, -0.105, 0.064), L(0, -0.15, 0.056), L(0, -0.193, 0.05)], [[0.0585 * g, 0.043 * g], [0.0585 * g, 0.037 * g], [0.043 * g, 0.029 * g]], x.toe, { front: U, rings: 5, seg: 10, n: 2.5, round: 0.6 });
    // The shaft turns with the foot near the sole and with the shin above it.
    const bone = (p: THREE.Vector3) => (p.z > 0.12 ? BL(s).shin : BL(s).foot), sh = k.loft([[s * LEG, 0.01, 0.07], [s * LEG, 0.012, 0.13], [s * LEG, 0.012, shaft]], [[0.05 * g, 0.06 * g], [0.063 * g, 0.069 * g], [0.071 * g, 0.079 * g]], up, { rings: 6, seg: 12, cap: [false, true], round: 0.1, bone, fold: bunch(0.45, 0.4, 0.005, 5, s) });
    if (x.cuff) k.loft([[s * LEG, 0.012, shaft - 0.022], [s * LEG, 0.012, shaft + 0.012]], [[0.078 * g, 0.086 * g], [0.078 * g, 0.086 * g]], x.cuff, { rings: 3, seg: 12, bone, round: 0.15, fold: ribs(0.004, 12) });
    if (x.lace && finest() >= 1) { const n = 3 + Math.round((shaft - 0.2) / 0.05); for (let i = 0; i <= n; i++) { const t = i / n, z = 0.105 * (1 - t) + (shaft - 0.012) * t, y = -0.092 * (1 - t) ** 2 - (0.077 * g) * (1 - (1 - t) ** 2); k.b = z > 0.12 ? BL(s).shin : BL(s).foot; k.pipe([L(0.026, y / g + 0.012, z), L(0, y / g - 0.007, z + 0.004), L(-0.026, y / g + 0.012, z - 0.004)], 0.0042, x.lace, 4, 0.0042, 4); } }
  });
}
/** Knee armour on a trouser leg. */
export const knees = (k: Sculpt, l: Record<Side, Loft>, o: Paint, face?: Paint, v = 0.555) => both((s) => { k.plate(l[s], 0, v, 0.098, 0.12, 0.028, { ...o, r: 0.012 }); if (face) k.plate(l[s], 0, v - 0.004, 0.06, 0.07, 0.038, { ...face, r: 0.01 }); for (const d of [-0.05, 0.05]) k.strap(l[s], [[0.1, v + d], [0.35, v + d], [0.65, v + d], [0.9, v + d]], 0.016, 0.004, inky, 9); });

/** What is under the coat: a body in cloth, up to the neck. `ribbed` for knitwear. */
export function body(k: Sculpt, o: Paint, x: { w?: number; ribbed?: boolean; neck?: number; fold?: Fold } = {}) {
  const w = x.w ?? 1; k.b = B.chest;
  return k.loft([[0, 0, 0.955], [0, 0, 1.08], [0, -0.012, 1.23], [0, 0, 1.345], [0, 0.008, 1.41]], [[0.142 * w, 0.103 * w], [0.134 * w, 0.102 * w], [0.158 * w, 0.13 * w], [0.14 * w, 0.1 * w], [0.062, 0.062]], o, { rings: 12, seg: x.ribbed ? 28 : 16, exact: x.ribbed, cap: [false, true], n: 2.2, fold: sum(rumple(0.005, 8, 8), x.ribbed ? ribs(0.006, 14) : () => 0, x.fold ?? (() => 0)) });
}
/** A rolled collar on a jumper. */
export const roll = (k: Sculpt, o: Paint, r = 0.08) => { k.b = B.chest; return k.loft([[0, 0.012, 1.375], [0, 0.007, 1.42], [0, 0.004, 1.458]], [[r + 0.006, r + 0.006], [r + 0.002, r + 0.002], [r - 0.004, r - 0.002]], o, { rings: 7, seg: 28, exact: true, cap: [false, false], fold: sum(ribs(0.006, 14), (u, v) => 0.008 * Math.sin(v * Math.PI * 2 + 0.6 * Math.cos(u * 6.28)) ** 2) }); };
export type Coat = { lining?: Paint; /** Hem height. */ hem?: number; /** Half the opening in front, radians at the hem and at the neck. */ open?: [number, number]; w?: number; flare?: number; crease?: number; bone?: (p: THREE.Vector3) => number; fold?: Fold; rings?: number };
/** A jacket or, with a low `hem`, a long coat: an open shell with its lining showing. */
export function coat(k: Sculpt, o: Paint, x: Coat = {}) {
  const w = x.w ?? 1, hem = x.hem ?? 0.965, [g0, g1] = x.open ?? [0.36, 0.66], c = x.crease ?? 1, long = hem < 0.9, f = x.flare ?? 1, down = Math.max(0, 0.98 - hem);
  k.b = B.chest; const path: V3[] = [[0, 0.004, 1.0], [0, 0.006, 1.13], [0, 0.006, 1.25], [0, 0.008, 1.345], [0, 0.012, 1.4]], rad: [number, number][] = [[0.178 * w, 0.146 * w], [0.19 * w, 0.156 * w], [0.205 * w, 0.158 * w], [0.178 * w, 0.136 * w], [0.1, 0.1]];
  if (long) { path.unshift([0, 0.008, hem], [0, 0.006, (hem + 0.98) / 2]); rad.unshift([(0.19 + down * 0.15 * f) * w, (0.158 + down * 0.17 * f) * w], [(0.182 + down * 0.07 * f) * w, (0.15 + down * 0.08 * f) * w]); } else { path.unshift([0, 0.004, hem]); rad.unshift([0.164 * w, 0.132 * w]); }
  return k.loft(path, rad, o, { rings: x.rings ?? (long ? 19 : 14), seg: 22, gap: (v) => g0 + (g1 - g0) * v ** 2, solid: 0.008, lining: x.lining, bone: x.bone ?? (long ? tails(B.chest) : undefined), fold: sum(long ? (u, v, p) => drape(0.016, 5, 0.3)(u, 1 - v, p) : (u, v, p) => drape(0.007, 5, 0.3)(u, 1 - v, p), bunch(long ? 0.52 : 0.2, 0.14, 0.012 * c, 7, 4, 0.25), rumple(0.008 * c, 7, 2), x.fold ?? (() => 0)) });
}
/** The front edges of an open coat, lit or in a second colour. */
export const edges = (k: Sculpt, l: Loft, o: Paint, w = 0.02, v0 = 0.02, v1 = 0.94) => { for (const side of [0, 1]) { const n = l.A.length, uv = Array.from({ length: 9 }, (_, i) => { const v = v0 + ((v1 - v0) * i) / 8, row = l.A[Math.round(v * (n - 1))], a = (side ? row[row.length - 1] : row[0]) / (2 * Math.PI); return [a + (side ? -1 : 1) * 0.008, v] as const; }); k.strap(l, uv, w, 0.006, o, 12); } };
/** A standing collar, open in front. */
export function collar(k: Sculpt, o: Paint, x: { lining?: Paint; h?: number; r?: number; open?: number; flare?: number } = {}) {
  const h = x.h ?? 0.12, r = x.r ?? 0.104, f = x.flare ?? 1.3, g = x.open ?? 0.42; k.b = B.chest;
  return k.loft([[0, 0.012, 1.372], [0, 0.014, 1.372 + h * 0.4], [0, 0.026, 1.372 + h]], [[r, r], [r * (1 + (f - 1) * 0.6), r * (1 + (f - 1) * 0.5)], [r * f, r * f]], o, { rings: 6, seg: 16, gap: (v) => g + 0.25 * v, solid: 0.008, lining: x.lining, fold: rumple(0.006, 9, 7) });
}
/** Sleeves, one swept piece from shoulder to wrist; a short one stops above the elbow and leaves a bare arm. */
export function sleeves(k: Sculpt, o: Paint, x: { w?: number; cuff?: Paint; short?: boolean; bare?: Paint; only?: Side; crease?: number } = {}) {
  const w = x.w ?? 1, c = x.crease ?? 1, out = {} as Record<Side, Loft>;
  both((s) => {
    if (x.only && s !== x.only) return;
    const bone = armBone(s), end: V3 = [s * SH, -0.004, 0.905];
    if (x.short) {
      out[s] = k.loft([[s * 0.148, 0.004, 1.352], [s * 0.196, 0.008, 1.285], [s * 0.212, 0.008, 1.13]], [[0.066 * w, 0.076 * w], [0.078 * w, 0.082 * w], [0.078 * w, 0.082 * w]], o, { rings: 8, seg: 12, bone, cap: [true, true], round: 0.25, fold: sum(bunch(0.9, 0.3, 0.008, 5, s), rumple(0.006, 8, s)) });
      const flesh = x.bare ?? skin(); k.loft([[s * 0.21, 0.008, 1.17], [s * SH, 0.006, ELBOW], [s * SH, -0.002, 0.98], end], [[0.05 * w, 0.052 * w], [0.044, 0.046], [0.045, 0.046], [0.031, 0.034]], flesh, { rings: 10, seg: 10, bone });
    } else out[s] = k.loft([[s * 0.148, 0.004, 1.352], [s * 0.196, 0.008, 1.28], [s * 0.212, 0.008, 1.15], [s * SH, 0.006, ELBOW], [s * SH, -0.002, 0.97], end], [[0.066 * w, 0.076 * w], [0.077 * w, 0.082 * w], [0.073 * w, 0.077 * w], [0.069 * w, 0.073 * w], [0.067 * w, 0.071 * w], [0.05 * w, 0.053 * w]], o, { rings: 17, seg: 13, bone, cap: [true, true], round: 0.25, fold: sum(bunch(0.62, 0.14, 0.016 * c, 10, s * 2 + 1, 0), bunch(0.93, 0.13, 0.017 * c, 9, s * 5 + 2, 0.4), bunch(0.12, 0.12, 0.009 * c, 10, s), rumple(0.007 * c, 9, s * 3)) });
    if (x.cuff && !x.short) k.loft([[s * SH, -0.004, 0.925], [s * SH, -0.004, 0.89]], [[0.051 * w, 0.054 * w], [0.047 * w, 0.05 * w]], x.cuff, { rings: 3, seg: 14, bone, round: 0.15, fold: ribs(0.004, 7) });
  });
  return out;
}
/** Hands. `steelOn`: that arm is a machine from the elbow down. */
export function hands(k: Sculpt, o: Paint = skin(), x: { curl?: number; steelOn?: Side; size?: number } = {}) { both((s) => { k.b = BL(s).fore; k.hand([s * SH, -0.004, 0.888], s, x.steelOn === s ? steel : o, x.curl ?? 0.42, x.size ?? 1.06); }); }
/** A chrome forearm: a shell in two plates, a lit seam, a wrist ring. */
export function steelArm(k: Sculpt, s: Side, seam: Paint) {
  const l = k.loft([[s * SH, 0.006, ELBOW + 0.07], [s * SH, 0.006, ELBOW], [s * SH, -0.002, 0.98], [s * SH, -0.004, 0.895]], [[0.052, 0.054], [0.05, 0.052], [0.052, 0.053], [0.034, 0.036]], steel, { rings: 9, seg: 12, bone: armBone(s) });
  for (const v of [0.34, 0.62, 0.92]) k.strap(l, [[0, v], [0.25, v], [0.5, v], [0.75, v], [0.999, v]], 0.007, 0.004, inky, 12); k.strap(l, [[0.06, 0.4], [0.06, 0.58]], 0.012, 0.005, seam, 3); k.strap(l, [[0.94, 0.4], [0.94, 0.58]], 0.012, 0.005, seam, 3); return l;
}
/** The short hair under what is being drawn: `scalp` asks for it, `face` fits it to the head once it knows which head. */
let under: Paint | null = null;
/** Neck and head, looking straight ahead. `gear` draws in the head's frame: metres, eye line at the origin. */
export function face(k: Sculpt, key: HeadKey, o: Partial<HeadOpt> = {}, gear?: () => void) {
  k.b = B.chest; k.loft([[0, 0.02, 1.36], [0, 0.018, 1.44], [0, 0.012, 1.49]], [[0.058, 0.06], [0.053, 0.056], [0.056, 0.06]], skin({ c: '#d8c8c4' }), { rings: 4, seg: 10, cap: [false, false] });
  k.b = B.head; k.frame(new THREE.Matrix4().makeTranslation(0, -0.004, 1.606), () => { let at = k.pos.length; head(k, key, { skin: skin(), hair: hair(), ...o }); k.lower(at, 0.7); under = o.crop ?? null; if (gear) { at = k.pos.length; gear(); k.lower(at, 0.82, 0.017); } if (under) { at = k.pos.length; cap(k, key, under); k.lower(at, 0.7); under = null; } });
}
/** Work in the head's frame on another bone: hats that come and go. */
export const onHead = (k: Sculpt, b: number, draw: () => void) => { k.b = b; k.frame(new THREE.Matrix4().makeTranslation(0, -0.004, 1.606), () => { const at = k.pos.length; draw(); k.lower(at, 0.82, 0.017); }); };

/** Strands: darker and lighter runs along a lock, so it reads as hair and not as a glaze. */
const strands = (seed: number, deep = 0.45): Fold => (u, v) => deep * noise(u * 11 + seed * 3.1, v * 1.4 + seed, seed) + 0.1 * noise(u * 23, v * 2, seed);
/** One lock: a flat, curved clump, `w` wide and `th` thick at the root, narrowing to the tip. */
export function lock(k: Sculpt, pts: V3[], w: number, th: number, o: Paint = hair(), tip = 0.35, seed = pts[0][0] * 91 + pts[1][1] * 57) {
  const m = pts[Math.floor(pts.length / 2)], f: V3 = [m[0], m[1] - 0.02, Math.max(0.01, (m[2] - 0.04) * 0.8)], r = pts.map((_, i) => { const t = i / (pts.length - 1), q = (1 - t) ** 0.8 * (1 - tip) + tip; return [w * q, th * q] as [number, number]; });
  k.loft(pts, r, o, { front: f, rings: 7, seg: 8, round: 0.8, shade: strands(seed) });
}
/** The scalp under any hairstyle. */
export const scalp = (k: Sculpt, o: Paint = hair({ c: '#8a8088' }), g = 1) => { under = o; k.ball(0, 0.03, 0.09, 0.094 * g, 0.124 * g, 0.082 * g, o, 14, 8); };
/** A smooth bob swept over one eye, longer on one side. */
export function bob(k: Sculpt, o: (c: string) => Paint = (c) => hair({ c }), long = 1) {
  scalp(k, o('#6a626c'));
  const tone = ['#f4f4f4', '#7e7a88', '#b8b4c0'], n = finest() < 1 ? 13 : 25;
  for (let i = 0; i < n; i++) {
    const a = -2.5 + (5 * i) / (n - 1), sx = Math.sin(a), cy = Math.cos(a), end = -0.062 - 0.05 * long - 0.028 * Math.max(0, sx) * long + 0.008 * Math.sin(i * 7), P: V3[] = [[0.018 + sx * 0.02, 0.012 + cy * 0.03, 0.172], [sx * 0.092 + 0.004, 0.018 + cy * 0.1, 0.148], [sx * 0.124, 0.02 + cy * 0.134, 0.07], [sx * 0.129, 0.018 + cy * 0.138, -0.02], [sx * 0.118, 0.012 + cy * 0.124, end]];
    if (cy < -0.5) { P[2] = [sx * 0.13, -0.066, 0.075]; P[3] = [sx * 0.134, -0.062, -0.01]; P[4] = [sx * 0.124, -0.066, end + 0.01]; }
    lock(k, P, n < 20 ? 0.04 : 0.033, 0.0115, o(tone[(i * 2) % 3]), 0.7, i);
  }
  for (let i = 0; i < 9; i++) { const q = i / 8; lock(k, [[0.03 - 0.012 * q, -0.02 + 0.02 * q, 0.176], [0.02 - 0.085 * q, -0.124 + 0.044 * q, 0.156 - 0.006 * q], [-0.004 - 0.1 * q, -0.162 + 0.072 * q, 0.104 - 0.01 * q], [-0.046 - 0.082 * q, -0.158 + 0.084 * q, 0.056 - 0.045 * q], [-0.088 - 0.044 * q, -0.128 + 0.066 * q, 0.014 - 0.08 * q]], 0.026, 0.0095, o(tone[(i + 1) % 3]), 0.4, i + 40); }
  for (let i = 0; i < 4; i++) { const q = i / 3; lock(k, [[0.028, -0.012 + 0.02 * q, 0.176], [0.074 + 0.016 * q, -0.088 + 0.03 * q, 0.146], [0.112 + 0.008 * q, -0.084 + 0.02 * q, 0.082], [0.126, -0.07 + 0.01 * q, -0.005 - 0.02 * q]], 0.02, 0.011, o(tone[i % 3]), 0.4, i + 60); }
}
/** Twisted locs from the crown; `tail` ties them up high, else they hang. */
export function locs(k: Sculpt, o: (c: string) => Paint = (c) => hair({ c }), x: { tail?: boolean; bead?: Paint; n?: number } = {}) {
  scalp(k, o('#7a7078'), 1.02); const n = x.n ?? 15, twist: Fold = (u, v) => 0.45 * Math.sin((v * 4.5 + u) * 2 * Math.PI) - 0.08;
  const rope = (P: V3[], r: number, i: number, tip = 0.8) => k.loft(P, P.map((_, j) => { const q = 1 - ((1 - tip) * j) / (P.length - 1); return [r * q, r * q] as [number, number]; }), o(i % 2 ? '#ffffff' : '#c8bcc0'), { front: [0.31, -0.42, 0.85], rings: finest() < 1 ? 5 : 11, seg: 6, round: 0.8, shade: twist });
  if (x.tail) {
    // Rows drawn back over the skull into a knot, and a fall of ends behind it.
    for (let i = 0; i < 11; i++) { const a = -1.25 + (2.5 * i) / 10, s = Math.sin(a), c = Math.cos(a); rope([[s * 0.094, -0.062 * c - 0.012, 0.09 + 0.012 * c], [s * 0.082, -0.03 * c + 0.02, 0.15 + 0.012 * c], [s * 0.046, 0.05, 0.176], [s * 0.016, 0.084, 0.178]], 0.0165, i); }
    for (let i = 0; i < 9; i++) { const a = -1.3 + (2.6 * i) / 8, s = Math.sin(a), c = Math.cos(a); rope([[s * 0.02, 0.08, 0.182], [s * 0.05, 0.112 + 0.02 * c, 0.224 + 0.012 * c], [s * 0.088, 0.15 + 0.02 * c, 0.18], [s * 0.1, 0.156 + 0.012 * c, 0.09], [s * 0.094, 0.146, 0.01 - 0.03 * c]], 0.0155, i); }
    k.drum([0, 0.07, 0.172], [0, 0.1, 0.2], 0.036, trim(), 10);
  } else for (let i = 0; i < n; i++) {
    const a = 0.82 + (i / (n - 1)) * (Math.PI * 2 - 1.64), s = Math.sin(a), c = -Math.cos(a), end = -0.115 - 0.035 * ((i * 7) % 3), P: V3[] = [[s * 0.03, 0.02 + c * 0.03, 0.176], [s * 0.1, 0.018 + c * 0.118, 0.134], [s * 0.121, 0.022 + c * 0.13, 0.03], [s * 0.112, 0.02 + c * 0.124, end]];
    rope(P, 0.0185, i); if (x.bead) k.drum([P[3][0], P[3][1], end + 0.018], [P[3][0], P[3][1], end + 0.042], 0.0195, i % 2 ? x.bead : brass, 8);
  }
}
/** Round goggles on a strap, worn at height `z` in the head's frame; `up` pushed onto the brow, else over the eyes. */
export function goggles(k: Sculpt, z: number, lens: Paint, band: Paint = leather, rim: Paint = steel, r = 0.034) {
  const R = (a: number, g = 1): V3 => [Math.sin(a) * 0.108 * g, 0.014 - Math.cos(a) * 0.132 * g, z + 0.012 * (1 - Math.cos(a))];
  k.pipe(Array.from({ length: 9 }, (_, i) => R((i / 8) * Math.PI * 2 - 0.0001 * i, 1.02)), 0.0125, band, 6, 0.0125, 17);
  both((s) => { const c: V3 = [s * 0.041, -0.124, z], f = (d: number): V3 => [c[0] + s * d * 0.16, c[1] - d, c[2] + d * 0.05]; k.drum(f(-0.012), f(0.03), r, rim, 14, r * 0.94); k.drum(f(0.024), f(0.034), r * 0.76, lens, 14); }); k.pipe([[-0.014, -0.136, z], [0.014, -0.136, z]], 0.008, rim, 6);
}
/** One wide lens wrapped round the brow or the eyes. */
export function visor(k: Sculpt, z: number, lens: Paint, frame: Paint = inky, a = 1.25, h = 0.021) {
  const R = (t: number, g: number, dz = 0): V3 => [Math.sin(t) * 0.114 * g, 0.012 - Math.cos(t) * 0.153 * g, z + dz], arc = (g: number, m: number, dz = 0) => Array.from({ length: 7 }, (_, i) => R(-m + (2 * m * i) / 6, g, dz));
  k.loft(arc(1.05, a), Array.from({ length: 7 }, () => [h, 0.012] as [number, number]), lens, { front: [0, 0.03, 1], rings: 11, seg: 8, n: 3 }); k.pipe(arc(1.06, a + 0.12, h), 0.0065, frame, 5, 0.0065, 11); k.pipe(arc(1.06, a + 0.12, -h), 0.0055, frame, 5, 0.0055, 11);
  both((s) => k.drum([s * 0.1, 0.006, z], [s * 0.128, 0.006, z], 0.03, frame, 12));
}
/** Headphones: round the neck (`z` low) or over the ears. */
export function cans(k: Sculpt, o: Paint, ring: Paint) { both((s) => { k.drum([s * 0.1, 0.018, -0.004], [s * 0.138, 0.018, -0.004], 0.041, o, 14); k.drum([s * 0.136, 0.018, -0.004], [s * 0.144, 0.018, -0.004], 0.026, ring, 12); }); k.pipe(Array.from({ length: 7 }, (_, i) => { const t = -1.45 + (2.9 * i) / 6; return [Math.sin(t) * 0.132, 0.03, 0.045 + Math.cos(t) * 0.142] as V3; }), 0.0125, o, 6, 0.0125, 13); }
/** A pack on the back, with straps over the shoulders. */
export function pack(k: Sculpt, o: Paint, strapped: Paint | null = inky, w = 0.26, h = 0.34, z = 1.03) {
  k.b = B.chest; k.box(-w / 2, 0.13, z, w / 2, 0.265, z + h, { r: 0.022, hi: 0.3, ...o, under: true });
  if (strapped) both((s) => k.loft([[s * 0.1, 0.14, 1.37], [s * 0.112, 0.02, 1.408], [s * 0.115, -0.115, 1.33], [s * 0.135, -0.15, 1.18], [s * 0.18, -0.06, 1.06]], Array.from({ length: 5 }, () => [0.02, 0.006] as [number, number]), strapped, { front: [0, -0.7, 0.7], rings: 10, seg: 6, n: 3 }));
}
/** A whip aerial with collars and a lit tip. */
export const aerial = (k: Sculpt, a: V3, b: V3, tip: Paint, r = 0.006) => { k.pipe([a, b], r, inky, 5, r * 0.55); if (finest() >= 1) for (const t of [0.3, 0.6]) { const p = a.map((v, i) => v + (b[i] - v) * t) as V3; k.ball(p[0], p[1], p[2], r * 1.9, r * 1.9, r * 1.9, brass, 6, 4); } k.ball(b[0], b[1], b[2], r * 2.2, r * 2.2, r * 2.2, tip, 7, 5); };
/** A dish on a stalk, looking along `d`. */
export function dish(k: Sculpt, at: V3, d: V3, r: number, o: Paint, rim: Paint, tip: Paint) {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize())).setPosition(...at);
  k.frame(m, () => { k.lathe(0, 0, [[0, -r * 0.42], [r * 0.5, -r * 0.33], [r, 0], [r * 0.96, 0.004]], { ...o, foot: 0.8 }, 16); k.lathe(0, 0, [[r * 0.96, 0.004], [r * 0.5, -r * 0.27], [0, -r * 0.36]], { ...o, foot: 0.95 }, 16); k.lathe(0, 0, [[r * 0.98, -0.007], [r * 1.05, 0], [r * 0.98, 0.008]], rim, 16); k.tube([[0, -r * 0.3, 0], [0, r * 0.5, 0]], r * 0.05, inky, 5); k.ball(0, r * 0.52, 0, r * 0.13, r * 0.13, r * 0.13, tip, 8, 6); });
}
/** A small computer strapped to a forearm: a lit screen with rows of code and three knobs. */
export function deck(k: Sculpt, l: Loft, u: number, screen: Paint, o: Paint = inky) {
  k.plate(l, u, 0.77, 0.082, 0.16, 0.03, { ...o, r: 0.008 }, (d) => {
    k.box(-0.032, -0.042, d - 0.004, 0.032, 0.066, d + 0.003, { c: '#0a1a22', glow: '#06222a' }); if (finest() >= 1) for (let i = 0; i < 6; i++) k.box(-0.026, -0.034 + i * 0.016, d, -0.026 + 0.018 + ((i * 5) % 4) * 0.011, -0.026 + i * 0.016, d + 0.005, screen); else k.box(-0.026, -0.03, d, 0.02, 0.054, d + 0.005, screen);
    for (const x of [-0.02, 0, 0.02]) k.box(x - 0.006, -0.066, d - 0.002, x + 0.006, -0.054, d + 0.009, x ? steel : { c: '#d0602c' });
  });
  for (const v of [0.7, 0.85]) k.strap(l, [[0, v], [0.25, v], [0.5, v], [0.75, v], [0.999, v]], 0.018, 0.004, inky, 12);
}
/** Something flat held up in the left hand: `draw` in a frame lying on the palm side (x across, y up the arm, z out in front). */
export function tablet(k: Sculpt, draw: () => void) { k.b = B.foreL; k.frame(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(SH - 0.03, -0.05, 0.79), draw); }
/** Bulky knitted scarf, two turns and a tail. */
export function scarf(k: Sculpt, o: (c: string) => Paint, x: { tail?: Side; r?: number } = {}) {
  k.b = B.chest; const turnAt = (z: number, r: number, w: number, c: string, t: number) => k.loft(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 2 + t; return [Math.sin(a) * r, 0.01 - Math.cos(a) * r, z + 0.016 * Math.cos(a + 1)] as V3; }), Array.from({ length: 9 }, () => [w * 0.85, w] as [number, number]), o(c), { front: [0, 0.001, 1], rings: 15, seg: 8, cap: [false, false], fold: ribs(0.004, 4) });
  turnAt(1.405, 0.104, 0.038, '#e0dadc', 0.4); turnAt(1.446, 0.092, 0.034, '#ffffff', 1.9);
  if (x.tail) { const s = x.tail, l = k.loft([[s * 0.05, -0.116, 1.41], [s * 0.062, -0.158, 1.3], [s * 0.066, -0.166, 1.15], [s * 0.064, -0.16, 1.02]], [[0.036, 0.014], [0.045, 0.014], [0.049, 0.013], [0.052, 0.012]], o('#f4eef0'), { rings: 9, seg: 12, n: 3.4, fold: ribs(0.004, 9) }); void l; for (let i = 0; i < 6 && finest() >= 1; i++) k.pipe([[s * 0.064 - 0.044 + i * 0.0176, -0.16, 1.022], [s * 0.064 - 0.046 + i * 0.0184, -0.162, 0.972]], 0.0055, o('#d0c8cc'), 4, 0.004); }
}
/** A cross-body strap from the right shoulder to the left hip. */
export const sling = (k: Sculpt, o: Paint, s: Side = 1, g = 1) => { k.b = B.chest; k.loft([[-s * 0.1, 0.115 * g, 1.34], [-s * 0.115, 0.01, 1.412], [-s * 0.06, -0.15 * g, 1.3], [s * 0.06, -0.172 * g, 1.14], [s * 0.175 * g, -0.07, 1.0], [s * 0.18 * g, 0.05, 0.965]], Array.from({ length: 6 }, () => [0.019, 0.006] as [number, number]), o, { front: [0, -0.8, 0.5], rings: 12, seg: 6, n: 3 }); };
/** Short hair combed up and over from a parting. */
export function quiff(k: Sculpt, o: (c: string) => Paint = (c) => hair({ c })) {
  scalp(k, o('#8a8288'), 1.03); const n = finest() < 1 ? 5 : 8, tone = ['#ffffff', '#a8a0a8', '#d8d0d4'];
  for (let i = 0; i < n; i++) { const q = i / (n - 1), x = 0.082 - 0.15 * q; lock(k, [[x + 0.012, -0.1 + 0.03 * Math.abs(q - 0.4), 0.092], [x, -0.112 + 0.03 * q, 0.146 - 0.01 * q], [x - 0.025, -0.075, 0.178 - 0.016 * q], [x - 0.036, 0.0, 0.186 - 0.018 * q], [x * 0.7 - 0.02, 0.07, 0.166]], 0.03, 0.016, o(tone[i % 3]), 0.6, i); }
  for (let i = 0; i < n; i++) { const q = i / (n - 1), a = -1.35 + 2.7 * q, s = Math.sin(a), c = Math.cos(a); lock(k, [[s * 0.03, 0.02 + c * 0.04, 0.176], [s * 0.088, 0.03 + c * 0.082, 0.134], [s * 0.104, 0.03 + c * 0.108, 0.05], [s * 0.09, 0.03 + c * 0.092, -0.035]], 0.036, 0.01, o(tone[(i + 1) % 3]), 0.7, i + 20); }
}
/** Hair combed straight back to the nape. */
export function swept(k: Sculpt, o: (c: string) => Paint = (c) => hair({ c }), long = 1) {
  scalp(k, o('#8a8288'), 1.02); const n = finest() < 1 ? 8 : 13, tone = ['#ffffff', '#9c96a0', '#d4ced4'];
  for (let i = 0; i < n; i++) { const a = -1.5 + (3 * i) / (n - 1), s = Math.sin(a), c = Math.cos(a); lock(k, [[s * 0.094, -0.092 * c - 0.024 + 0.03 * Math.abs(s), 0.092 - 0.02 * Math.abs(s)], [s * 0.102, -0.082 * c - 0.012, 0.158 - 0.06 * Math.abs(s)], [s * 0.104, -0.03 * c + 0.006, 0.184 - 0.082 * Math.abs(s)], [s * 0.108, 0.05, 0.18 - 0.09 * Math.abs(s)], [s * 0.1, 0.142, 0.08 - 0.03 * Math.abs(s)], [s * 0.076, 0.142, -0.05 * long - 0.02]], 0.03, 0.012, o(tone[i % 3]), 0.7, i); }
}
/** Long loose hair with a parting, over the shoulders and down the back. */
export function flowing(k: Sculpt, o: (c: string) => Paint = (c) => hair({ c }), end = -0.27) {
  scalp(k, o('#7a727c')); const n = finest() < 1 ? 11 : 19, tone = ['#ffffff', '#928a96', '#ccc4cc'];
  for (let i = 0; i < n; i++) { const a = -2.25 + (4.5 * i) / (n - 1), s = Math.sin(a), c = Math.cos(a), f = c < -0.35 ? 0.05 : 0; lock(k, [[s * 0.014, 0.01 + c * 0.03, 0.174], [s * 0.09, 0.016 + c * 0.102, 0.142], [s * 0.121, 0.02 + c * 0.13 + f, 0.05], [s * 0.127, 0.03 + c * 0.13 + f, -0.06], [s * 0.118, 0.034 + c * 0.128 + f, end + 0.09], [s * 0.105, 0.03 + c * 0.13 + f, end + 0.012 * (i % 3)]], n < 15 ? 0.042 : 0.034, 0.012, o(tone[i % 3]), 0.6, i); }
}
/** A mohawk swept to one side over a shaved skull. */
export function mohawk(k: Sculpt, o: (c: string) => Paint = (c) => hair({ c })) {
  k.ball(0, 0.034, 0.062, 0.0975, 0.107, 0.1, o('#4a4450'), 14, 9); const n = finest() < 1 ? 6 : 10, tone = ['#ffffff', '#b49cc0', '#e8dcf0'];
  for (let i = 0; i < n; i++) { const q = i / (n - 1), y = -0.092 + 0.2 * q, z = 0.115 + 0.055 * Math.sin(Math.min(1, q * 1.6) * 1.57) - 0.1 * Math.max(0, q - 0.55); for (const d of [0, 1]) lock(k, [[0.022 - d * 0.03, y, z], [0.012 - d * 0.03, y - 0.016 + 0.05 * q, z + 0.07 - 0.02 * d], [-0.05 - d * 0.018, y - 0.022 + 0.06 * q, z + 0.092 - 0.03 * d], [-0.118 - d * 0.008, y - 0.012 + 0.05 * q, z + 0.03 - 0.03 * d], [-0.13, y + 0.04 * q, z - 0.075 - 0.02 * (i % 3)]], 0.027, 0.013, o(tone[(i + d) % 3]), 0.35, i * 2 + d); }
}
/** Stiff spikes swept back. */
export function spikes(k: Sculpt, o: (c: string) => Paint = (c) => hair({ c })) {
  scalp(k, o('#8a8288'), 1.02); const tone = ['#ffffff', '#a8a0a8', '#d8d0d4'];
  for (let r = 0; r < 4; r++) for (let i = 0; i < 5 - (r % 2); i++) { const a = (i - (4 - (r % 2)) / 2) * 0.42, s = Math.sin(a), y = -0.082 + r * 0.056, z = 0.118 + 0.05 * Math.cos(a) + (r === 0 ? -0.024 : r === 3 ? -0.034 : 0); lock(k, [[s * 0.094, y, z - 0.012], [s * 0.112, y + 0.008, z + 0.042], [s * 0.128, y + 0.05, z + 0.085 - r * 0.014]], 0.03, 0.022, o(tone[(i + r) % 3]), 0.1, r * 9 + i); }
}
/** A gas mask over nose and mouth: a moulded shell, a snout and two filters, with a strap round the head. */
export function gasmask(k: Sculpt, shell: Paint, lens: Paint, ring: Paint = steel) {
  k.loft([[0, -0.02, -0.092], [0, -0.075, -0.078], [0, -0.13, -0.066], [0, -0.178, -0.062]], [[0.098, 0.066], [0.09, 0.064], [0.062, 0.05], [0.032, 0.03]], shell, { front: [0, 0, 1], rings: 7, seg: 14, n: 2.6, round: 0.4 });
  k.drum([0, -0.17, -0.062], [0, -0.198, -0.066], 0.03, ring, 12); for (const z of [-0.076, -0.066, -0.056]) k.box(-0.017, -0.204, z - 0.0024, 0.017, -0.197, z + 0.0024, inky);
  both((s) => { k.drum([s * 0.05, -0.118, -0.076], [s * 0.092, -0.158, -0.094], 0.029, shell, 12); k.drum([s * 0.088, -0.154, -0.092], [s * 0.102, -0.168, -0.099], 0.033, ring, 12); k.drum([s * 0.1, -0.166, -0.098], [s * 0.105, -0.171, -0.1005], 0.023, lens, 12); k.pipe([[s * 0.088, -0.05, -0.05], [s * 0.115, 0.02, -0.02], [s * 0.09, 0.11, 0.0], [0, 0.145, 0.004]], 0.009, rubber, 5); });
}
