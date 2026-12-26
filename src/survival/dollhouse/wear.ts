// The wardrobe: hair, hats and gear that crew.ts, corps.ts, crowd.ts and staff.ts put on real people. Metres, on the upright person of
// sculpt.ts; what goes on a head is drawn in that head's own frame (fit.ts `eyes`, `hat`). `s` is 1 for the person's left and -1 for their right.
import * as THREE from 'three';
import { finest, type Paint, type V3 } from './clay';
import type { Fit } from './fit';
import { B, JOINT, hair, trim } from './people';
import { CHROME, K, noise, ribs, type Fold, type Sculpt } from './sculpt';

export type Side = 1 | -1;
export const both = (f: (s: Side) => void) => { f(1); f(-1); };
export const inky: Paint = { c: '#262230', foot: 0.9, hi: 0.35 }, leather: Paint = { c: '#4a3024', foot: 0.9, hi: 0.3 }, steel: Paint = { c: '#a9b0c4', foot: 0.95, gloss: 0.8, hi: 0.4, sway: CHROME }, brass: Paint = { c: '#c9994e', foot: 0.95, gloss: 0.7, hi: 0.4, sway: CHROME }, rubber: Paint = { c: '#1b1822', foot: 0.9, hi: 0.25 };
const SH = JOINT.shZ / K;

/** A chrome forearm over their own: a shell in two plates, dark joints, a lit seam, a wrist ring. */
export function steelArm(k: Sculpt, f: Fit, s: Side, seam: Paint) {
  const at = [1.075, 1.03, 0.98, 0.93, 0.895].map((z) => f.limb(s, z)), l = k.loft(at.map((a) => [a.x, a.y, a.z] as V3), at.map((a) => [a.rx + 0.006, a.ry + 0.006] as [number, number]), steel, { rings: 11, seg: 14, bone: () => (s > 0 ? B.foreL : B.foreR), round: 0.15 });
  for (const v of [0.2, 0.55, 0.9]) k.strap(l, [[0, v], [0.25, v], [0.5, v], [0.75, v], [0.999, v]], 0.008, 0.004, inky, 12); for (const u of [0.08, 0.92, 0.25, 0.75]) k.strap(l, [[u, 0.26], [u, 0.5]], 0.01, 0.005, seam, 3); return l;
}
/** Strands: darker and lighter runs along a lock, so it reads as hair and not as a glaze. */
const strands = (seed: number, deep = 0.45): Fold => (u, v) => deep * noise(u * 11 + seed * 3.1, v * 1.4 + seed, seed) + 0.1 * noise(u * 23, v * 2, seed);
/** One lock: a flat, curved clump, `w` wide and `th` thick at the root, narrowing to the tip. */
export function lock(k: Sculpt, pts: V3[], w: number, th: number, o: Paint = hair(), tip = 0.35, seed = pts[0][0] * 91 + pts[1][1] * 57) {
  const m = pts[Math.floor(pts.length / 2)], f: V3 = [m[0], m[1] - 0.02, Math.max(0.01, (m[2] - 0.04) * 0.8)], r = pts.map((_, i) => { const t = i / (pts.length - 1), q = (1 - t) ** 0.8 * (1 - tip) + tip; return [w * q, th * q] as [number, number]; });
  k.loft(pts, r, o, { front: f, rings: 7, seg: 8, round: 0.8, shade: strands(seed) });
}
/** The scalp under a hairstyle that is drawn over the wearer's own. */
export const scalp = (k: Sculpt, o: Paint = hair({ c: '#8a8088' }), g = 1) => k.ball(0, 0.026, 0.05, 0.116 * g, 0.146 * g, 0.094 * g, o, 16, 9);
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
/** A pack on the back; its straps are fit.ts `straps`. */
export function pack(k: Sculpt, o: Paint, w = 0.26, h = 0.34, z = 1.03) { k.b = B.chest; k.box(-w / 2, 0.11, z, w / 2, 0.265, z + h, { r: 0.022, hi: 0.3, ...o, under: true }); }
/** A whip aerial with collars and a lit tip. */
export const aerial = (k: Sculpt, a: V3, b: V3, tip: Paint, r = 0.006) => { k.pipe([a, b], r, inky, 5, r * 0.55); if (finest() >= 1) for (const t of [0.3, 0.6]) { const p = a.map((v, i) => v + (b[i] - v) * t) as V3; k.ball(p[0], p[1], p[2], r * 1.9, r * 1.9, r * 1.9, brass, 6, 4); } k.ball(b[0], b[1], b[2], r * 2.2, r * 2.2, r * 2.2, tip, 7, 5); };
/** A dish on a stalk, looking along `d`. */
export function dish(k: Sculpt, at: V3, d: V3, r: number, o: Paint, rim: Paint, tip: Paint) {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize())).setPosition(...at);
  k.frame(m, () => { k.lathe(0, 0, [[0, -r * 0.42], [r * 0.5, -r * 0.33], [r, 0], [r * 0.96, 0.004]], { ...o, foot: 0.8 }, 16); k.lathe(0, 0, [[r * 0.96, 0.004], [r * 0.5, -r * 0.27], [0, -r * 0.36]], { ...o, foot: 0.95 }, 16); k.lathe(0, 0, [[r * 0.98, -0.007], [r * 1.05, 0], [r * 0.98, 0.008]], rim, 16); k.tube([[0, -r * 0.3, 0], [0, r * 0.5, 0]], r * 0.05, inky, 5); k.ball(0, r * 0.52, 0, r * 0.13, r * 0.13, r * 0.13, tip, 8, 6); });
}
/** A small computer strapped to a forearm: a lit screen with rows of code and three knobs. */
export function deck(k: Sculpt, f: Fit, s: Side, screen: Paint, o: Paint = inky) {
  f.arm(k, s, 0.975, () => {
    k.box(-0.04, -0.075, -0.012, 0.04, 0.075, 0.018, { ...o, r: 0.008, hi: 0.3 }); const d = 0.018;
    k.box(-0.032, -0.042, d - 0.004, 0.032, 0.066, d + 0.003, { c: '#0a1a22', glow: '#06222a' }); if (finest() >= 1) for (let i = 0; i < 6; i++) k.box(-0.026, -0.034 + i * 0.016, d, -0.026 + 0.018 + ((i * 5) % 4) * 0.011, -0.026 + i * 0.016, d + 0.005, screen); else k.box(-0.026, -0.03, d, 0.02, 0.054, d + 0.005, screen);
    for (const x of [-0.02, 0, 0.02]) k.box(x - 0.006, -0.066, d - 0.002, x + 0.006, -0.054, d + 0.009, x ? steel : { c: '#d0602c' });
  }, 0.5);
  for (const z of [1.02, 0.93]) f.cuff(k, s, z, 0.018, 0.005, inky);
}
/** Something flat held up in the left hand: `draw` in a frame lying on the palm side (x across, y up the arm, z out in front). */
export function tablet(k: Sculpt, draw: () => void) { k.b = B.foreL; k.frame(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(SH - 0.03, -0.05, 0.79), draw); }
/** Bulky knitted scarf, two turns and a tail. */
export function scarf(k: Sculpt, o: (c: string) => Paint, x: { tail?: Side; r?: number } = {}) {
  k.b = B.chest; const turnAt = (z: number, r: number, w: number, c: string, t: number) => k.loft(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 2 + t; return [Math.sin(a) * r, 0.01 - Math.cos(a) * r, z + 0.016 * Math.cos(a + 1)] as V3; }), Array.from({ length: 9 }, () => [w * 0.85, w] as [number, number]), o(c), { front: [0, 0.001, 1], rings: 15, seg: 8, cap: [false, false], fold: ribs(0.004, 4) });
  turnAt(1.405, 0.104, 0.038, '#e0dadc', 0.4); turnAt(1.446, 0.092, 0.034, '#ffffff', 1.9);
  if (x.tail) { const s = x.tail, l = k.loft([[s * 0.05, -0.116, 1.41], [s * 0.062, -0.158, 1.3], [s * 0.066, -0.166, 1.15], [s * 0.064, -0.16, 1.02]], [[0.036, 0.014], [0.045, 0.014], [0.049, 0.013], [0.052, 0.012]], o('#f4eef0'), { rings: 9, seg: 12, n: 3.4, fold: ribs(0.004, 9) }); void l; for (let i = 0; i < 6 && finest() >= 1; i++) k.pipe([[s * 0.064 - 0.044 + i * 0.0176, -0.16, 1.022], [s * 0.064 - 0.046 + i * 0.0184, -0.162, 0.972]], 0.0055, o('#d0c8cc'), 4, 0.004); }
}
/** A mohawk swept to one side over a shaved skull. */
export function mohawk(k: Sculpt, o: (c: string) => Paint = (c) => hair({ c })) {
  k.ball(0, 0.034, 0.062, 0.0975, 0.107, 0.1, o('#4a4450'), 14, 9); const n = finest() < 1 ? 6 : 10, tone = ['#ffffff', '#b49cc0', '#e8dcf0'];
  for (let i = 0; i < n; i++) { const q = i / (n - 1), y = -0.092 + 0.2 * q, z = 0.115 + 0.055 * Math.sin(Math.min(1, q * 1.6) * 1.57) - 0.1 * Math.max(0, q - 0.55); for (const d of [0, 1]) lock(k, [[0.022 - d * 0.03, y, z], [0.012 - d * 0.03, y - 0.016 + 0.05 * q, z + 0.07 - 0.02 * d], [-0.05 - d * 0.018, y - 0.022 + 0.06 * q, z + 0.092 - 0.03 * d], [-0.118 - d * 0.008, y - 0.012 + 0.05 * q, z + 0.03 - 0.03 * d], [-0.13, y + 0.04 * q, z - 0.075 - 0.02 * (i % 3)]], 0.027, 0.013, o(tone[(i + d) % 3]), 0.35, i * 2 + d); }
}
/** A gas mask over nose and mouth: a moulded shell, a snout and two filters, with a strap round the head. */
export function gasmask(k: Sculpt, shell: Paint, lens: Paint, ring: Paint = steel) {
  k.loft([[0, -0.02, -0.092], [0, -0.075, -0.078], [0, -0.13, -0.066], [0, -0.178, -0.062]], [[0.098, 0.066], [0.09, 0.064], [0.062, 0.05], [0.032, 0.03]], shell, { front: [0, 0, 1], rings: 7, seg: 14, n: 2.6, round: 0.4 });
  k.drum([0, -0.17, -0.062], [0, -0.198, -0.066], 0.03, ring, 12); for (const z of [-0.076, -0.066, -0.056]) k.box(-0.017, -0.204, z - 0.0024, 0.017, -0.197, z + 0.0024, inky);
  both((s) => { k.drum([s * 0.05, -0.118, -0.076], [s * 0.092, -0.158, -0.094], 0.029, shell, 12); k.drum([s * 0.088, -0.154, -0.092], [s * 0.102, -0.168, -0.099], 0.033, ring, 12); k.drum([s * 0.1, -0.166, -0.098], [s * 0.105, -0.171, -0.1005], 0.023, lens, 12); k.pipe([[s * 0.088, -0.05, -0.05], [s * 0.115, 0.02, -0.02], [s * 0.09, 0.11, 0.0], [0, 0.145, 0.004]], 0.009, rubber, 5); });
}
/** A knitted cap with a rolled brim. */
export function beanie(k: Sculpt, o: Paint, brim: Paint = o) { k.loft([[0, 0.012, 0.07], [0, 0.03, 0.13], [0, 0.046, 0.185], [0, 0.058, 0.215]], [[0.126, 0.152], [0.126, 0.148], [0.096, 0.112], [0.044, 0.05]], o, { rings: 8, seg: 24, exact: true, cap: [false, true], fold: ribs(0.005, 12), round: 0.4 }); k.loft([[0, 0.006, 0.054], [0, 0.012, 0.082], [0, 0.018, 0.108]], [[0.127, 0.152], [0.137, 0.163], [0.131, 0.156]], brim, { rings: 4, seg: 24, exact: true, cap: [false, false], fold: ribs(0.006, 12) }); }
/** A turned hat on the head: rings of [radius, height above the eye line], a little longer front to back than it is wide. */
export const hat = (k: Sculpt, prof: [number, number][], o: Paint, y = 0.026, tip = 0) => k.loft(prof.map(([, z]) => [0, y + tip * (z - 0.1), z] as V3), prof.map(([r]) => [r, r * 1.17] as [number, number]), o, { rings: Math.max(10, prof.length * 2), seg: 22, exact: true, cap: [false, true], round: 0.1 });
/** A brim: a thin flat ring. */
export const brim = (k: Sculpt, r: number, z: number, o: Paint, dip = 0.012, y = 0.02) => { const n = 24, P: THREE.Vector3[] = [], F: number[] = []; for (const [g, d] of [[0.62, 0], [1, -dip], [1.01, -dip + 0.007], [0.62, 0.012]]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; P.push(new THREE.Vector3(Math.sin(a) * r * g, y - Math.cos(a) * r * g * 1.1, z + d + 0.012 * Math.sin(a) ** 2 * (g > 0.9 ? 1 : 0))); } for (let q = 0; q < 3; q++) for (let i = 0; i < n; i++) { const a = q * n + i, b = q * n + ((i + 1) % n); F.push(a, b, b + n, a, b + n, a + n); } k.skin(P, F, o, undefined, undefined, undefined, undefined, (i) => new THREE.Vector3(P[i].x * (i >= n && i < 3 * n ? 1 : 0), P[i].y * (i >= n && i < 3 * n ? 1 : 0), i < 2 * n ? -0.2 : 0.2)); };
