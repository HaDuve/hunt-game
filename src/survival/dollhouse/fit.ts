// Where a real body is: rays against a scanned person (folk.ts) in their rest pose, so badges, straps, belts and lit seams lie on the
// cloth they actually wear instead of on a guess. Metres on the upright person of sculpt.ts: x to their left, y to their back, z up.
import * as THREE from 'three';
import type { Paint, V3 } from './clay';
import type { Scan } from './folk';
import { B, JOINT } from './people';
import { K, curve, type Sculpt } from './sculpt';

export type Hit = { p: THREE.Vector3; n: THREE.Vector3; bone: number; also: number; share: number };
const TRUNK: readonly number[] = [B.hips, B.chest], FRONT: V3 = [0, 1, 0], BACK: V3 = [0, -1, 0];
/** Eye height in the rest pose: every head was baked to it. */
export const EYES = 1.606;
/** The skull under the hair, round the crown: half width, half depth, height over the eyes. */
const SKULL = [0.081, 0.103, 0.118] as const;
/** Hair that a hat covers lies flat under it: everything above `z` (metres over the eyes) is pressed to the skull. In figure units, in place. */
export function tuck(pos: Float32Array, bone: ArrayLike<number>, n: number, brow: number, z: number) {
  const cy = brow + 0.1;
  for (let i = 0; i < n; i++) {
    if (bone[i] !== B.head) continue;
    const x = -pos[i * 3 + 2] / K, y = -pos[i * 3] / K - cy, h = pos[i * 3 + 1] / K - EYES, on = Math.min(1, (h - z) / 0.025); if (on <= 0) continue;
    const g = Math.hypot(x / SKULL[0], y / SKULL[1], Math.max(0, h - 0.045) / (SKULL[2] - 0.045)); if (g <= 1) continue;
    const q = 1 - on + on / g; pos[i * 3 + 2] *= q; pos[i * 3] = -(y * q + cy) * K; if (h > 0.045) pos[i * 3 + 1] = (EYES + 0.045 + (h - 0.045) * q) * K;
  }
}
/** The bones of one arm or leg. */
const limb = (s: 1 | -1, leg = false): readonly number[] => (leg ? (s > 0 ? [B.legL, B.shinL] : [B.legR, B.shinR]) : s > 0 ? [B.armL, B.foreL] : [B.armR, B.foreR]);

export class Fit {
  private P: Float32Array; private N: Float32Array;
  /** Triangles by height, one list for every two centimetres: every ray here is level, and phones have no time for the rest. */
  private rows: number[][] = [];
  /** How far back the eyes and the brow are (women's heads sit further back over the neck). */
  readonly eye: number; readonly brow: number;
  constructor(readonly s: Scan) {
    const n = s.n; this.P = new Float32Array(n * 3); this.N = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i += 3) for (const [a, b, k] of [[this.P, s.pos, K], [this.N, s.nor, 1]] as const) { a[i] = -b[i + 2] / k; a[i + 1] = -b[i] / k; a[i + 2] = b[i + 1] / k; }
    for (let t = 0; t < s.idx.length; t += 3) { const z = [0, 1, 2].map((j) => this.P[s.idx[t + j] * 3 + 2]); for (let r = Math.floor(Math.min(...z) * 50); r <= Math.floor(Math.max(...z) * 50); r++) (this.rows[r + 5] ??= []).push(t); }
    const at = (x: number, z: number) => [x, -x].map((q) => this.ray([q, -0.5, EYES + z], FRONT, [B.head])?.p.y ?? -0.11).reduce((a, b) => (a + b) / 2);
    this.eye = at(0.033, 0); this.brow = at(0.02, 0.035);
  }
  /** The first piece of the person a level ray meets, of these bones if any are named. */
  ray(o: V3, d: V3, bones?: readonly number[]): Hit | null {
    const { idx, bone, also } = this.s, P = this.P, N = this.N; let best = Infinity, at = -1, U = 0, V = 0;
    for (const t of this.rows[Math.floor(o[2] * 50) + 5] ?? []) {
      const a = idx[t], i = a * 3, j = idx[t + 1] * 3, k = idx[t + 2] * 3; if (bones && !bones.includes(bone[a])) continue;
      const ex = P[j] - P[i], ey = P[j + 1] - P[i + 1], ez = P[j + 2] - P[i + 2], fx = P[k] - P[i], fy = P[k + 1] - P[i + 1], fz = P[k + 2] - P[i + 2];
      const px = d[1] * fz - d[2] * fy, py = d[2] * fx - d[0] * fz, pz = d[0] * fy - d[1] * fx, det = ex * px + ey * py + ez * pz; if (Math.abs(det) < 1e-12) continue;
      const tx = o[0] - P[i], ty = o[1] - P[i + 1], tz = o[2] - P[i + 2], u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue;
      const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
      const w = (fx * qx + fy * qy + fz * qz) / det; if (w > 1e-4 && w < best) { best = w; at = t; U = u; V = v; }
    }
    if (at < 0) return null;
    const [a, b, c] = [idx[at], idx[at + 1], idx[at + 2]], n = new THREE.Vector3(...[0, 1, 2].map((r) => N[a * 3 + r] * (1 - U - V) + N[b * 3 + r] * U + N[c * 3 + r] * V) as V3).normalize(), near = U > 0.5 ? b : V > 0.5 ? c : a;
    if (n.x * d[0] + n.y * d[1] + n.z * d[2] > 0) n.negate();
    return { p: new THREE.Vector3(o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best), n, bone: bone[near], also: also[near * 2], share: also[near * 2 + 1] };
  }
  /** Draw in a frame that stands on the body where a ray meets it: z out of the cloth, y up. */
  on(k: Sculpt, o: V3, d: V3, draw: () => void, x: { bones?: readonly number[]; turn?: number; up?: V3; out?: number } = {}) {
    const h = this.ray(o, d, x.bones); if (!h) return;
    const was = k.b; k.b = h.bone; k.frame(k.basis(h.p.addScaledVector(h.n, x.out ?? 0), h.n, new THREE.Vector3(...(x.up ?? [0, 0, 1])), x.turn ?? 0), draw); k.b = was;
  }
  /** On the chest or the belly, on the back, on the outside of an arm. */
  front(k: Sculpt, x: number, z: number, draw: () => void, turn = 0) { this.on(k, [x, -0.6, z], FRONT, draw, { bones: TRUNK, turn }); }
  back(k: Sculpt, x: number, z: number, draw: () => void, turn = 0) { this.on(k, [x, 0.6, z], BACK, draw, { bones: TRUNK, turn }); }
  arm(k: Sculpt, s: 1 | -1, z: number, draw: () => void, a = 0) { const [X, Y] = this.mid(limb(s), z), dx = s * Math.cos(a), dy = -Math.sin(a); this.on(k, [X + dx * 0.4, Y + dy * 0.4, z], [-dx, -dy, 0], draw, { bones: limb(s) }); }
  /** The middle of a limb at a height. */
  private mid(bones: readonly number[], z: number): [number, number] {
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (let i = 0; i < this.s.n; i++) { if (Math.abs(this.P[i * 3 + 2] - z) > 0.035 || !bones.includes(this.s.bone[i])) continue; x0 = Math.min(x0, this.P[i * 3]); x1 = Math.max(x1, this.P[i * 3]); y0 = Math.min(y0, this.P[i * 3 + 1]); y1 = Math.max(y1, this.P[i * 3 + 1]); }
    return x1 < x0 ? [((bones[0] === B.armR || bones[0] === B.legR ? -1 : 1) * JOINT.shZ) / K, 0] : [(x0 + x1) / 2, (y0 + y1) / 2];
  }
  /** Where an arm (or a leg) is at a height and how thick, sleeve and all. */
  limb(s: 1 | -1, z: number, leg = false) { const [x, y] = this.mid(limb(s, leg), z), far = (d: V3) => { const h = this.ray([x + d[0] * 0.13, y + d[1] * 0.13, z], [-d[0], -d[1], 0], limb(s, leg)); return h ? Math.hypot(h.p.x - x, h.p.y - y) : 0.04; }; return { x, y, z, rx: Math.max(far([1, 0, 0]), far([-1, 0, 0])), ry: Math.max(far([0, 1, 0]), far([0, -1, 0])) }; }
  /** Draw in a frame for the head, metres with the eyes at the origin, made for a skull as wide as wear.ts draws its hats and goggles: `eyes`
   *  stands on the face, `hat` round the crown. `bone`: hats that come and go have their own. */
  eyes(k: Sculpt, draw: () => void, g = 0.8, bone: number = B.head) { k.b = bone; k.at([0, this.eye + 0.115 * g, EYES], draw, [0, 0, 0], g); }
  hat(k: Sculpt, draw: () => void, bone: number = B.head, g = 0.73) { k.b = bone; k.at([0, this.brow + 0.1 - 0.026 * g, EYES + 0.004], draw, [0, 0, 0], [g, g, 0.86]); }
  /** A ribbon through places on the body, one for each ray. */
  tape(k: Sculpt, rays: readonly (readonly [V3, V3])[], w: number, h: number, o: Paint, bones?: readonly number[]) {
    const q = rays.map(([a, d]) => this.ray(a, d, bones)).filter((x): x is Hit => !!x), n = q.length; if (n < 2) return;
    const V: THREE.Vector3[] = [], F: number[] = [], ups: THREE.Vector3[] = [], from = k.pos.length / 3;
    q.forEach((c, i) => { const t = new THREE.Vector3().subVectors(q[Math.min(n - 1, i + 1)].p, q[Math.max(0, i - 1)].p).normalize(), s = new THREE.Vector3().crossVectors(t, c.n).normalize(); for (const [a, b] of [[-0.5, -0.5], [-0.42, 1], [0.42, 1], [0.5, -0.5]]) { V.push(c.p.clone().addScaledVector(s, a * w).addScaledVector(c.n, b * h)); ups.push(c.n); } });
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j; F.push(a, a + 5, a + 1, a, a + 4, a + 5); }
    k.skin(V, F, o, (i) => (i % 4 === 1 || i % 4 === 2 ? 1.06 : 0.75), undefined, undefined, undefined, (i) => ups[i]);
    // The ribbon bends with the cloth under it.
    for (let i = 0; i < V.length; i++) { const c = q[i >> 2]; k.bone[from + i] = c.bone; k.also.set(from + i, [c.also, c.share]); }
  }
  /** A line down the front (or the back) through these places, x and height. */
  line(k: Sculpt, pts: readonly (readonly [number, number])[], w: number, h: number, o: Paint, back = false, n = pts.length * 4) {
    this.tape(k, curve(pts as [number, number][], n).map(([x, z]) => [[x, back ? 0.6 : -0.6, z], back ? BACK : FRONT] as const), w, h, o, TRUNK);
  }
  /** A right-angled run with a node at its end: circuits. */
  wire(k: Sculpt, pts: readonly (readonly [number, number])[], w: number, o: Paint, back = false) {
    const P: [number, number][] = []; for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < 4; j++) P.push([pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * j) / 4, pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * j) / 4]); const e = pts[pts.length - 1]; P.push([e[0], e[1]]);
    this.tape(k, P.map(([x, z]) => [[x, back ? 0.6 : -0.6, z], back ? BACK : FRONT] as const), w, 0.003, o, TRUNK); this[back ? 'back' : 'front'](k, e[0], e[1], () => k.box(-w * 1.6, -w * 1.6, -0.004, w * 1.6, w * 1.6, 0.005, o));
  }
  /** A band right round the trunk at a height: belts, sashes. `tilt`: how much lower it sits on their left. */
  belt(k: Sculpt, z: number, w: number, h: number, o: Paint, tilt = 0, n = 26) { this.tape(k, Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2, x = Math.sin(a), y = -Math.cos(a); return [[x * 0.6, y * 0.6, z - tilt * x], [-x, -y, 0]] as const; }), w, h, o, TRUNK); }
  /** A band round an arm (or a leg) at a height. */
  cuff(k: Sculpt, s: 1 | -1, z: number, w: number, h: number, o: Paint, leg = false) { const [X, Y] = this.mid(limb(s, leg), z); this.tape(k, Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2, x = Math.sin(a), y = -Math.cos(a); return [[X + x * 0.13, Y + y * 0.13, z], [-x, -y, 0]] as const; }), w, h, o, limb(s, leg)); }
  /** Down the outside of a sleeve or a trouser leg. */
  stripe(k: Sculpt, s: 1 | -1, z0: number, z1: number, w: number, o: Paint, leg = false) { this.tape(k, Array.from({ length: 9 }, (_, i) => { const z = z0 + ((z1 - z0) * i) / 8, [X, Y] = this.mid(limb(s, leg), z); return [[X + s * 0.4, Y, z], [-s, 0, 0]] as const; }), w, 0.003, o, limb(s, leg)); }
  /** A strap from a shoulder across to the other hip, front and back. `s`: the hip it ends on. */
  sling(k: Sculpt, s: 1 | -1, w: number, h: number, o: Paint) { for (const back of [false, true]) this.line(k, [[-s * 0.1, 1.39], [-s * 0.055, 1.3], [s * 0.05, 1.12], [s * 0.15, 0.97]], w, h, o, back, 14); }
  /** Shoulder straps for something carried on the back. */
  straps(k: Sculpt, w: number, h: number, o: Paint) { for (const s of [1, -1]) this.line(k, [[s * 0.1, 1.4], [s * 0.105, 1.3], [s * 0.125, 1.16], [s * 0.15, 1.06]], w, h, o, false, 11); }
}
