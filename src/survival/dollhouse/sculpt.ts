// Sculpt: clay for people. The comic-chrome cast is modelled in metres on a person standing upright (x to their left, y to their
// back, z up) and lands in figure units. On top of the kit in clay.ts it adds swept, folded cloth (`loft`), things that lie on it
// (straps, plates, seams), hands, boots, and baked shade where parts meet.
import * as THREE from 'three';
import { Clay, cut, finest, type Paint, type V3 } from './clay';

/** Figure units in a metre. */
export const K = 15.4;
/** Marks a surface for the shader (`Paint.sway`, which people don't use otherwise): chrome, or skin that shades in flat planes. */
export const CHROME = 1, SKINNY = 0.5;

const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth value noise, -1 to 1. Pure. */
export function noise(x: number, y: number, z: number) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), l = (a: number, b: number, t: number) => a + (b - a) * t;
  const e = (d: number) => l(l(hash(X, Y, Z + d), hash(X + 1, Y, Z + d), u), l(hash(X, Y + 1, Z + d), hash(X + 1, Y + 1, Z + d), u), v);
  return l(e(0), e(1), w) * 2 - 1;
}
/** Points on a smooth curve through `P` (any width of row), `n` of them. */
export function curve(P: readonly (readonly number[])[], n: number): number[][] {
  const k = P.length, at = (i: number) => (i < 0 ? P[0].map((v, j) => 2 * v - P[1][j]) : i >= k ? P[k - 1].map((v, j) => 2 * v - P[k - 2][j]) : P[i]);
  return Array.from({ length: n }, (_, q) => {
    const t = (q / (n - 1)) * (k - 1), i = Math.min(k - 2, Math.floor(t)), f = t - i, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f));
  });
}
const vec = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]), arr = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];

/** Pushes cloth out (+) or in (-): `u` round the limb (0 in front, towards their left), `v` along it, and the point itself. */
export type Fold = (u: number, v: number, p: V3) => number;
/** Creases across a limb round `at`, deepest inside the bend (`back`). */
export const bunch = (at: number, w: number, amp: number, fr = 9, seed = 0, back = 0.5): Fold => (u, v, p) => {
  const s = Math.sin((v * fr * 0.52 + 0.42 * Math.cos(2 * Math.PI * (u - back)) + 0.3 * Math.sin(4 * Math.PI * u + seed) + noise(p[0] * 7 + seed, p[1] * 7, p[2] * 7) * 0.7) * 2 * Math.PI);
  return amp * ((1 - Math.abs(s)) ** 1.25 - 0.4) * Math.exp(-(((v - at) / w) ** 2)) * (0.45 + 0.55 * Math.cos(Math.PI * (u - back)) ** 2);
};
/** Long folds that hang down, growing along `v`. */
export const drape = (amp: number, k = 8, seed = 0): Fold => (u, v, p) => amp * v ** 1.2 * Math.sin((u * k + seed + noise(p[0] * 5, p[1] * 5, v * 1.2 + seed) * 0.5) * 2 * Math.PI);
/** Crumples all over. */
export const rumple = (amp: number, sc = 7, seed = 0): Fold => (_u, _v, p) => amp * ((1 - Math.abs(noise(p[0] * sc + seed, p[1] * sc + seed, p[2] * sc))) ** 3 - 0.25);
/** Ribs that run along the cloth: knitwear, cuffs, hoses. */
export const ribs = (amp: number, k: number): Fold => (u) => amp * Math.abs(Math.cos(u * k * Math.PI));
export const sum = (...f: Fold[]): Fold => (u, v, p) => f.reduce((a, g) => a + g(u, v, p), 0);

export type Loft = { P: THREE.Vector3[][]; A: number[][]; C: THREE.Vector3[]; T: THREE.Vector3[]; v0: number; bone: (p: THREE.Vector3) => number };
type LoftOpt = {
  /** Which way angle 0 faces. */ front?: V3; rings?: number; seg?: number; /** Keep `seg` whatever the level of detail: ribs need two corners each. */ exact?: boolean;
  /** Superellipse power: 2 round, more is boxier. */ n?: number;
  /** Half angle left open in front (radians), along `v`. */ gap?: number | ((v: number) => number);
  /** Close the first and last ring with a dome. */ cap?: [boolean, boolean]; round?: number;
  fold?: Fold; /** Thickness of an open shell, and the lining's paint. */ solid?: number; lining?: Paint;
  /** Extra shade by place. */ shade?: Fold;
  /** Which bone moves a point (else the current one). Rings that part company stretch the cloth between them. */ bone?: (p: THREE.Vector3) => number;
};

export class Sculpt extends Clay {
  constructor() { super(); this.m.set(0, -K, 0, 0, 0, 0, K, 0, -K, 0, 0, 0, 0, 0, 0, 1); this.nm.getNormalMatrix(this.m); }
  /** Draw in plain figure units (x forward, y up): things that hang on a bone of their own, such as what a hand holds. */
  toy(draw: () => void) { this.frame(this.m.clone().invert(), draw); }
  /** Points, triangles and a shade each, smoothed over: every swept or baked surface ends up here. */
  skin(P: readonly THREE.Vector3[], F: readonly number[], o: Paint, k?: (i: number) => number, bone?: (p: THREE.Vector3) => number, N?: readonly THREE.Vector3[], rgb?: (i: number) => V3, out?: (i: number) => THREE.Vector3) {
    const c = new THREE.Color(o.c), nn = N ?? P.map(() => new THREE.Vector3()), a = new THREE.Vector3(), b = new THREE.Vector3(), was = this.b, q = new THREE.Color();
    // `out` says roughly which way is out, for strips whose winding nobody worked out by hand.
    if (!N) {
      for (let t = 0; t < F.length; t += 3) { a.subVectors(P[F[t + 1]], P[F[t]]); b.subVectors(P[F[t + 2]], P[F[t]]); a.cross(b); for (let j = 0; j < 3; j++) nn[F[t + j]].add(a); }
      if (out && nn.reduce((q, n, i) => q + Math.sign(n.dot(out(i))), 0) < 0) { F = F.map((_, i) => F[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]); for (const n of nn) n.negate(); }
    }
    const id = P.map((p, i) => { if (bone) this.b = bone(p); const n = nn[i], x = rgb?.(i); return this.v(p.x, p.y, p.z, n.x || 1e-9, n.y, n.z, x ? q.setRGB(c.r * x[0], c.g * x[1], c.b * x[2]) : c, k ? k(i) : 1, o); });
    this.b = was;
    for (let t = 0; t < F.length; t += 3) { if (N) this.tri(id[F[t]], id[F[t + 1]], id[F[t + 2]]); else this.idx.push(id[F[t]], id[F[t + 1]], id[F[t + 2]]); }
  }
  /** Cloth or flesh swept along a path. `rad`: half width and half depth at each path point. */
  loft(path: readonly V3[], rad: readonly (readonly [number, number])[], o: Paint, x: LoftOpt = {}): Loft {
    const rings = Math.max(3, cut(x.rings ?? 12)), seg = x.exact && finest() >= 1 ? x.seg! : Math.max(5, cut(x.seg ?? 14)), C = curve(path, rings).map(vec), R = curve(rad as [number, number][], rings).map((r) => [Math.max(1e-4, r[0]), Math.max(1e-4, r[1])]);
    const f0 = vec(x.front ?? [0, -1, 0]), T = C.map((_, i) => new THREE.Vector3().subVectors(C[Math.min(rings - 1, i + 1)], C[Math.max(0, i - 1)]).normalize());
    const open = x.gap !== undefined, e = 2 / (x.n ?? 2), P: THREE.Vector3[][] = [], A: number[][] = [], sh: number[] = [], cap = x.cap ?? [!open, !open], cols = seg + (open ? 1 : 0);
    // Path left of front: the same way round whether the path runs up or down.
    const up = T[0].z >= 0 ? 1 : -1;
    for (let j = 0; j < rings; j++) {
      const v = j / (rings - 1), g = typeof x.gap === 'function' ? x.gap(v) : x.gap ?? 0, X = new THREE.Vector3().crossVectors(T[j], f0).multiplyScalar(up).normalize(), Y = new THREE.Vector3().crossVectors(X, T[j]).normalize(); if (Y.dot(f0) < 0) Y.negate();
      const row: THREE.Vector3[] = [], an: number[] = [];
      for (let i = 0; i < cols; i++) {
        const a = open ? g + ((2 * Math.PI - 2 * g) * i) / seg : (2 * Math.PI * i) / seg, ca = Math.cos(a), sa = Math.sin(a), fy = Math.sign(ca) * Math.abs(ca) ** e, fx = Math.sign(sa) * Math.abs(sa) ** e;
        const p = C[j].clone().addScaledVector(X, fx * R[j][0]).addScaledVector(Y, fy * R[j][1]), q = arr(p); let k = 0.98 + 0.09 * noise(q[0] * 24, q[1] * 24, q[2] * 24) + 0.09 * noise(q[0] * 7 + 9, q[1] * 7, q[2] * 7);
        if (x.fold) { const d = x.fold(a / (2 * Math.PI), v, q); p.add(new THREE.Vector3().addScaledVector(X, fx / R[j][0]).addScaledVector(Y, fy / R[j][1]).normalize().multiplyScalar(d)); k *= Math.max(0.42, Math.min(1.34, 1 + d * 44)); }
        if (x.shade) k *= 1 + x.shade(a / (2 * Math.PI), v, q);
        row.push(p); an.push(a); sh.push(k);
      }
      P.push(row); A.push(an);
    }
    const V = P.flat(), F: number[] = [], n = seg, quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (flip) F.push(a, c, b, a, d, c); else F.push(a, b, c, a, c, d); };
    // Angles run front to their left; seen from outside that is anticlockwise going up.
    for (let j = 0; j < rings - 1; j++) for (let i = 0; i < n; i++) { const a = j * cols + i, b = j * cols + (open ? i + 1 : (i + 1) % cols); quad(a, b, b + cols, a + cols, up < 0); }
    if (!open) for (const end of [0, 1]) {
      if (!cap[end]) continue;
      const j = end ? rings - 1 : 0, r = Math.min(R[j][0], R[j][1]) * (x.round ?? 0.5), dir = T[j].clone().multiplyScalar(end ? 1 : -1), flip = end ? up < 0 : up > 0; let prev = P[j].map((_, i) => j * cols + i);
      const steps = finest() < 1 ? 1 : 2;
      for (let s = 1; s <= steps; s++) { const t = (s / (steps + 1)) * Math.PI / 2, cur = P[j].map((p) => { V.push(C[j].clone().lerp(p, Math.cos(t)).addScaledVector(dir, r * Math.sin(t))); sh.push(1); return V.length - 1; }); for (let i = 0; i < cols; i++) quad(prev[i], prev[(i + 1) % cols], cur[(i + 1) % cols], cur[i], flip); prev = cur; }
      V.push(C[j].clone().addScaledVector(dir, r)); sh.push(1); for (let i = 0; i < cols; i++) { const a = prev[i], b = prev[(i + 1) % cols], c = V.length - 1; if (flip) F.push(a, c, b); else F.push(a, b, c); }
    }
    this.skin(V, F, o, (i) => sh[i], x.bone);
    if (open && x.solid) {
      // The lining, and the thickness of the cloth along every edge.
      const I = P.map((row, j) => row.map((p) => p.clone().addScaledVector(new THREE.Vector3().subVectors(p, C[j]).normalize(), -x.solid!))), Q = I.flat(), G: number[] = [], lin = x.lining ?? { ...o, c: '#8a8496' };
      for (let j = 0; j < rings - 1; j++) for (let i = 0; i < n; i++) { const a = j * cols + i; if (up > 0) G.push(a, a + cols + 1, a + 1, a, a + cols, a + cols + 1); else G.push(a, a + 1, a + cols + 1, a, a + cols + 1, a + cols); }
      this.skin(Q, G, lin, () => 0.8, x.bone);
      const edge = (o1: THREE.Vector3[], i1: THREE.Vector3[]) => { const W = [...o1, ...i1], E: number[] = [], m = o1.length; for (let i = 0; i < m - 1; i++) E.push(i, i + 1, m + i + 1, i, m + i + 1, m + i, i, m + i + 1, i + 1, i, m + i, m + i + 1); this.skin(W, E, o, () => 1.12, x.bone, W.map((_, i) => new THREE.Vector3().subVectors(W[i % m], W[m + (i % m)]))); };
      edge(P.map((r) => r[0]), I.map((r) => r[0])); edge(P.map((r) => r[cols - 1]), I.map((r) => r[cols - 1])); edge(P[0], I[0]); edge(P[rings - 1], I[rings - 1]);
    }
    const here = this.b; return { P, A, C, T, v0: 0, bone: x.bone ?? (() => here) };
  }
  /** A point on a loft, with the way out and the way along: `u` 0..1 round from the front towards their left, `v` along. */
  spot(l: Loft, u: number, v: number, out = 0) {
    const J = Math.max(0, Math.min(1, v)) * (l.P.length - 1), j = Math.min(l.P.length - 2, Math.floor(J)), f = J - j, a = (((u % 1) + 1) % 1) * 2 * Math.PI;
    const g = (q: number) => { const row = l.P[q], A = l.A[q], m = row.length; let i = m - 1; while (i > 0 && A[i] > a) i--; const k = (i + 1) % m, w = k ? (a - A[i]) / (A[k] - A[i]) : (a - A[i]) / (2 * Math.PI - A[i] + A[0]); return row[i].clone().lerp(row[k], Math.max(0, Math.min(1, w))); };
    const p = g(j).lerp(g(j + 1), f), c = l.C[j].clone().lerp(l.C[j + 1], f), t = l.T[j], n = p.clone().sub(c); n.addScaledVector(t, -n.dot(t)).normalize(); return { p: p.addScaledVector(n, out), n, t };
  }
  /** A frame at a point: z out along `n`, y along `t`. */
  basis(p: THREE.Vector3, n: THREE.Vector3, t: THREE.Vector3, turn = 0) {
    const y = t.clone().addScaledVector(n, -t.dot(n)).normalize(), x = new THREE.Vector3().crossVectors(y, n), m = new THREE.Matrix4().makeBasis(x, y, n); if (turn) m.multiply(new THREE.Matrix4().makeRotationZ(turn)); return m.setPosition(p);
  }
  /** Something flat on a loft: a plate, pocket or screen, `w` across, `h` along, `d` proud. `draw` adds more in its frame (z out). */
  plate(l: Loft, u: number, v: number, w: number, h: number, d: number, o: Paint, draw?: (d: number) => void, turn = 0) {
    const { p, n, t } = this.spot(l, u, v), was = this.b; this.b = l.bone(p); const y = t.z < 0 ? t.clone().negate() : t;
    this.frame(this.basis(p, n, y, turn), () => { this.box(-w / 2, -h / 2, -0.012, w / 2, h / 2, d, { r: Math.min(d * 0.5, 0.009), hi: 0.3, foot: 0.85, ...o }); draw?.(d); }); this.b = was;
  }
  /** A lower brow (HANNES, Dec 2026: foreheads too high): everything drawn since `from` in the head's frame closes up between the brows and the
   *  crown to `g` of its height, and what sits higher comes down with it. Hair and hats also `drop`, so the hairline moves down the forehead. */
  lower(from: number, g: number, drop = 0) {
    const eye = 1.606 * K, lo = 0.034 * K, hi = 0.2 * K, d = drop * K;
    for (let i = from; i < this.pos.length; i += 3) {
      const y = this.pos[i + 1] - eye; if (y <= lo) continue;
      const q = Math.min(1, (y - lo) / (0.04 * K)); this.pos[i + 1] = eye + lo + (Math.min(y, hi) - lo) * g + Math.max(0, y - hi) - d * q * q * (3 - 2 * q);
      if (y < hi) { const n = this.nor, l = Math.hypot(n[i], n[i + 1] / g, n[i + 2]) || 1; n[i] /= l; n[i + 1] /= g * l; n[i + 2] /= l; }
    }
  }
  /** A pocket: a bag, its flap and a button. */
  pocket(l: Loft, u: number, v: number, w: number, h: number, d: number, o: Paint, btn?: Paint, turn = 0) {
    this.plate(l, u, v, w, h, d, o, () => { this.box(-w * 0.53, h * 0.12, d * 0.6, w * 0.53, h * 0.52, d + 0.006, { ...o, r: 0.004, hi: 0.45 }); if (btn) this.box(-0.007, h * 0.17, d, 0.007, h * 0.17 + 0.014, d + 0.013, { ...btn, r: 0.003 }); }, turn);
  }
  /** A strap or a stripe lying along a loft. */
  strap(l: Loft, uv: readonly (readonly [number, number])[], w: number, h: number, o: Paint, steps = 14) {
    const n = Math.max(3, cut(steps)), ups: THREE.Vector3[] = [], q = curve(uv as [number, number][], n).map(([u, v]) => this.spot(l, u, v, 0.001)), V: THREE.Vector3[] = [], F: number[] = [];
    q.forEach(({ p, n: up }, i) => { const t = new THREE.Vector3().subVectors(q[Math.min(n - 1, i + 1)].p, q[Math.max(0, i - 1)].p).normalize(), s = new THREE.Vector3().crossVectors(t, up).normalize(); for (const [a, b] of [[-0.5, -0.4], [-0.44, 1], [0.44, 1], [0.5, -0.4]]) V.push(p.clone().addScaledVector(s, a * w).addScaledVector(up, b * h)), ups.push(up); });
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j; F.push(a, a + 5, a + 1, a, a + 4, a + 5); }
    this.skin(V, F, o, (i) => (i % 4 === 1 || i % 4 === 2 ? 1.06 : 0.7), l.bone, undefined, undefined, (i) => ups[i]);
  }
  /** A thin line pressed into the cloth: seams, panel lines. Left out of the phone set. */
  seam(l: Loft, uv: readonly (readonly [number, number])[], o: Paint = { c: '#171220' }, r = 0.0022, steps = 10) { if (finest() >= 1) this.strap(l, uv, r * 2, r * 0.5, o, steps); }
  /** A pipe between points, given in metres. */
  pipe(pts: readonly V3[], r: number, o: Paint, sides = 6, r1 = r, n = pts.length > 2 ? 9 : 2) { this.tube((pts.length > 2 ? curve(pts, Math.max(3, cut(n))) : pts) as V3[], r, o, sides, r1, false); }
  /** The same in plain figure units (`toy`). */
  pipeToy(pts: readonly V3[], r: number, o: Paint, r1 = r) { this.tube(curve(pts, 5) as V3[], r, o, 4, r1, false); }
  /** A drum from `a` to `b`. */
  drum(a: V3, b: V3, r: number, o: Paint, sides = 12, r1 = r) {
    const A = vec(a), d = vec(b).sub(A), h = d.length(), e = Math.min(r * 0.18, h * 0.3), m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).setPosition(A);
    this.frame(m, () => this.lathe(0, 0, [[0, 0], [r - e, 0], [r, e], [r1, h - e], [r1 - e, h], [0, h]], { foot: 0.9, ...o }, sides));
  }
  /** A hand hanging down from the wrist (palm to the body), fingers a little curled. `s`: 1 their left, -1 their right. */
  hand(at: V3, s: 1 | -1, o: Paint, curl = 0.4, size = 1) {
    const W = vec(at), P = (x: number, y: number, z: number): V3 => [W.x - s * z * size, W.y - x * size, W.z - y * size]; // x forward (thumb side), y down, z towards the body
    this.loft([P(0, -0.012, 0), P(0, 0.03, 0), P(0.002, 0.07, 0.002), P(0, 0.1, 0.004)], [[0.017 * size, 0.026 * size], [0.018 * size, 0.034 * size], [0.016 * size, 0.041 * size], [0.012 * size, 0.038 * size]], o, { rings: 5, seg: 9, n: 2.4 });
    const fingers = finest() < 1 ? [[0, 0.085, 0.08, 0.036]] : [[0.03, 0.094, 0.084, 0.0112], [0.0102, 0.098, 0.092, 0.0116], [-0.0102, 0.095, 0.086, 0.0112], [-0.029, 0.087, 0.07, 0.0102]];
    fingers.forEach(([x, y, len, r], i) => { const c = curl * (0.8 + i * 0.16), Q: V3[] = [P(x, y - 0.012, 0.002)]; let a = 0, py = y, pz = 0.002; for (const [k, b] of [[0.42, 1.1], [0.32, 1.3], [0.26, 0.9]]) { a += c * b; py += Math.cos(a) * len * k; pz += Math.sin(a) * len * k; Q.push(P(x * (1 + (py - y) * 1.5), py, pz)); } this.loft(Q, [[Math.min(0.0115, r) * size, r * size], [Math.min(0.0118, r) * size, r * size], [Math.min(0.0104, r) * size, r * 0.94 * size], [Math.min(0.009, r) * size, r * 0.8 * size]], o, { rings: 6, seg: 6, cap: [false, true], round: 0.9 }); });
    this.loft([P(0.02, 0.018, 0.006), P(0.043, 0.042, 0.012), P(0.052, 0.072, 0.02), P(0.05, 0.096, 0.026)], [[0.0145 * size, 0.0145 * size], [0.0135 * size, 0.0135 * size], [0.012 * size, 0.012 * size], [0.0092 * size, 0.0092 * size]], o, { rings: 5, seg: 6, cap: [false, true], round: 0.9 });
  }
  /** Soft shade baked where parts come close: under the chin, inside a collar, between arm and coat. `skip`: bones that come and go. */
  settle(skip: readonly number[] = [], strength = 0.6) {
    const S = 0.42, X = 40, Y = 84, Z = 40, g = new Uint8Array(X * Y * Z), P = this.pos, ix = (x: number, y: number, z: number) => { const a = Math.floor(x / S) + X / 2, b = Math.floor(y / S) + 4, c = Math.floor(z / S) + Z / 2; return a < 0 || b < 0 || c < 0 || a >= X || b >= Y || c >= Z ? -1 : (a * Y + b) * Z + c; };
    for (let t = 0; t < this.idx.length; t += 3) {
      const [a, b, c] = [this.idx[t] * 3, this.idx[t + 1] * 3, this.idx[t + 2] * 3]; if (skip.includes(this.bone[a / 3])) continue;
      const m = Math.min(12, 1 + Math.ceil(Math.max(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]), Math.hypot(P[a] - P[c], P[a + 1] - P[c + 1], P[a + 2] - P[c + 2])) / S));
      for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { const u = i / m, v = j / m, w = 1 - u - v, q = ix(P[a] * w + P[b] * u + P[c] * v, P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, P[a + 2] * w + P[b + 2] * u + P[c + 2] * v); if (q >= 0) g[q] = 1; }
    }
    const N = this.nor;
    for (let i = 0; i < P.length; i += 3) {
      if (skip.includes(this.bone[i / 3]) || this.glow[i] + this.glow[i + 1] + this.glow[i + 2] > 0.2) continue;
      const nx = N[i], ny = N[i + 1], nz = N[i + 2], hx = Math.abs(ny) < 0.9 ? 0 : 1, hy = 1 - hx; let ax = hy * nz, ay = -hx * nz, az = hx * ny - hy * nx; const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l; const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax;
      let o = 0;
      for (let k = 0; k < 7; k++) { const c = k ? 0.62 : 1, r = k ? 0.78 : 0, t = k * 1.0472, ca = Math.cos(t) * r, sa = Math.sin(t) * r, dx = nx * c + ax * ca + bx * sa, dy = ny * c + ay * ca + by * sa, dz = nz * c + az * ca + bz * sa; for (const [d, w] of [[0.85, 1], [1.4, 0.7], [2.1, 0.4]]) { const q = ix(P[i] + dx * d, P[i + 1] + dy * d, P[i + 2] + dz * d); if (q >= 0 && g[q]) { o += w * c; break; } } }
      const f = 1 - strength * Math.min(1, (o / 4.72) * 1.15); this.col[i] *= f; this.col[i + 1] *= f * 0.97 + 0.0; this.col[i + 2] *= Math.min(1, f * 1.04);
    }
    return this;
  }
}
