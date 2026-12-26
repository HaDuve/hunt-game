// Sculpt: clay for people. The comic-chrome cast is modelled in metres on a person standing upright (x to their left, y to their
// back, z up) and lands in figure units. On top of the kit in clay.ts it adds swept, folded cloth (`loft`) and things that lie on it.
import * as THREE from 'three';
import { Clay, cut, finest, type Paint, type V3 } from './clay';

/** Figure units in a metre. */
export const K = 15.4;
/** Marks a surface for the shader (`Paint.sway`, which people don't use otherwise): chrome (half of it is skin, which shades in flat planes). */
export const CHROME = 1;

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
/** Ribs that run along the cloth: knitwear, cuffs, hoses. */
export const ribs = (amp: number, k: number): Fold => (u) => amp * Math.abs(Math.cos(u * k * Math.PI));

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
  /** Vertices that follow a second bone, and its share: things that lie on real cloth (fit.ts). */
  also = new Map<number, [number, number]>();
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
  /** A strap or a stripe lying along a loft. */
  strap(l: Loft, uv: readonly (readonly [number, number])[], w: number, h: number, o: Paint, steps = 14) {
    const n = Math.max(3, cut(steps)), ups: THREE.Vector3[] = [], q = curve(uv as [number, number][], n).map(([u, v]) => this.spot(l, u, v, 0.001)), V: THREE.Vector3[] = [], F: number[] = [];
    q.forEach(({ p, n: up }, i) => { const t = new THREE.Vector3().subVectors(q[Math.min(n - 1, i + 1)].p, q[Math.max(0, i - 1)].p).normalize(), s = new THREE.Vector3().crossVectors(t, up).normalize(); for (const [a, b] of [[-0.5, -0.4], [-0.44, 1], [0.44, 1], [0.5, -0.4]]) V.push(p.clone().addScaledVector(s, a * w).addScaledVector(up, b * h)), ups.push(up); });
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j; F.push(a, a + 5, a + 1, a, a + 4, a + 5); }
    this.skin(V, F, o, (i) => (i % 4 === 1 || i % 4 === 2 ? 1.06 : 0.7), l.bone, undefined, undefined, (i) => ups[i]);
  }
  /** A pipe between points, given in metres. */
  pipe(pts: readonly V3[], r: number, o: Paint, sides = 6, r1 = r, n = pts.length > 2 ? 9 : 2) { this.tube((pts.length > 2 ? curve(pts, Math.max(3, cut(n))) : pts) as V3[], r, o, sides, r1, false); }
  /** The same in plain figure units (`toy`). */
  pipeToy(pts: readonly V3[], r: number, o: Paint, r1 = r) { this.tube(curve(pts, 5) as V3[], r, o, 4, r1, false); }
  /** A drum from `a` to `b`. */
  drum(a: V3, b: V3, r: number, o: Paint, sides = 12, r1 = r) {
    const A = vec(a), d = vec(b).sub(A), h = d.length(), e = Math.min(r * 0.18, h * 0.3), m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).setPosition(A);
    this.frame(m, () => this.lathe(0, 0, [[0, 0], [r - e, 0], [r, e], [r1, h - e], [r1 - e, h], [0, h]], { foot: 0.9, ...o }, sides));
  }
}
