// Clay: the dollhouse look's modelling kit. Every asset is built from these few forms, so they share one bevel, one baked
// shading recipe and one set of vertex attributes. Shapes are merged into the district's single static mesh (props, café) or
// into an actor's instanced mesh (people, vehicles), so detail costs vertices, never draw calls.
import * as THREE from 'three';
import { drain, type Steps } from '../work';

export type V3 = [number, number, number];
export type Paint = {
  /** Colour, and a different one for the top face of a block. */
  c: string; top?: string;
  /** Emissive colour at night (always on for actors); `on`: the hour a neon sign switches on (dressing.ts). */
  glow?: string; on?: number; /** Multiplies the glow; above 1 blooms. */ power?: number;
  /** Sky sheen 0..1; wind sway 0..1 (below zero: left out of what water mirrors, props.ts fountain). */
  gloss?: number; sway?: number;
  /** Bevel radius; how much lighter the top bevel is (worn, sun-caught edges); brightness at the foot (baked occlusion). */
  r?: number; hi?: number; foot?: number;
  /** Palette slot tinted per instance (actors only). */
  slot?: number;
  /** Draw the underside too (things you see from below or that tilt). */
  under?: boolean;
  /** Panels: a direction the panel must face (else its corners' winding decides). */
  out?: V3;
};
const cache = new Map<string, THREE.Color>();
const col = (h: string) => { let c = cache.get(h); if (!c) { c = new THREE.Color(h); cache.set(h, c); } return c; };

/** Vertex arrays in the static mesh's layout (render3d.ts Geo). */
export type GeoSink = { pos: number[]; nor: number[]; col: number[]; alt: number[]; glow: number[]; cell: number[]; mat: number[]; on: number[]; idx: number[] };

/** How finely round things are cut: 1 as drawn, more for a portrait, less for the phone set (`withDetail`). */
let detail = 1;
/** The level of detail in force: models leave small things out below 1. */
export const finest = () => detail;
export const cut = (n: number) => (detail === 1 ? n : detail < 1 ? Math.max(Math.min(n, 5), Math.round(n * detail)) : Math.round(n * detail));
/** The phone set: about half the triangles. Round things get fewer sides and trinkets lose their bevels; outlines stay. */
export const PHONE_DETAIL = 0.62;
/** Model something at another level of detail. */
export function withDetail<T>(k: number, make: () => T): T { const was = detail; detail = k; try { return make(); } finally { detail = was; } }

export class Clay {
  pos: number[] = []; nor: number[] = []; col: number[] = []; glow: number[] = []; mat: number[] = []; on: number[] = []; cells: number[] = [];
  bone: number[] = []; slot: number[] = []; idx: number[] = [];
  /** Current building cell and hide mode (render3d VERT_FAC), and current bone. */
  cell: V3 = [-1, -1, 0]; b = 0;
  /** Night light caught by top edges (added to every lighter top bevel), so shapes keep an outline after dark. */
  edge: V3 = [0, 0, 0];
  protected m = new THREE.Matrix4(); private stack: THREE.Matrix4[] = [];
  private p = new THREE.Vector3(); private n = new THREE.Vector3(); protected nm = new THREE.Matrix3();

  /** Draw inside a local frame: moved, then turned (Euler XYZ), then scaled. */
  at(pos: V3, draw: () => void, rot: V3 = [0, 0, 0], scale: number | V3 = 1) {
    this.stack.push(this.m.clone());
    const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(s[0], s[1], s[2])));
    this.nm.getNormalMatrix(this.m); draw(); this.m = this.stack.pop()!; this.nm.getNormalMatrix(this.m);
  }
  /** Draw inside any local frame. */
  frame(f: THREE.Matrix4, draw: () => void) { this.stack.push(this.m.clone()); this.m.multiply(f); this.nm.getNormalMatrix(this.m); draw(); this.m = this.stack.pop()!; this.nm.getNormalMatrix(this.m); }
  protected v(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color, k: number, o: Paint) {
    this.p.set(x, y, z).applyMatrix4(this.m); this.n.set(nx, ny, nz).applyMatrix3(this.nm).normalize();
    this.pos.push(this.p.x, this.p.y, this.p.z); this.nor.push(this.n.x, this.n.y, this.n.z);
    this.col.push(c.r * k, c.g * k, c.b * k);
    const g = o.glow ? col(o.glow) : null, w = o.power ?? 1; this.glow.push(g ? g.r * w : 0, g ? g.g * w : 0, g ? g.b * w : 0);
    this.mat.push(o.gloss ?? 0, o.sway ?? 0); this.on.push(o.on ?? 0); this.cells.push(...this.cell); this.bone.push(this.b); this.slot.push(o.slot ?? 0);
    return this.pos.length / 3 - 1;
  }
  /** How many vertices there are so far: a mark for `melt`. */
  get mark() { return this.pos.length / 3; }
  /** Set what everything made since `from` listens to (`on`), by where it is; it is told what is set already. */
  tag(from: number, f: (x: number, y: number, z: number, on: number) => number) { for (let i = from; i < this.on.length; i++) this.on[i] = f(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2], this.on[i]); }
  /** Light everything made since `from` as one round mass about a centre, so balls pushed into each other (a tree crown) lose their seams. */
  melt(from: number, x: number, y: number, z: number, squash: number, t = 0.7) {
    this.p.set(x, y, z).applyMatrix4(this.m); const { x: cx, y: cy, z: cz } = this.p, N = this.nor, P = this.pos;
    for (let i = from * 3; i < N.length; i += 3) {
      this.n.set(P[i] - cx, (P[i + 1] - cy) * squash, P[i + 2] - cz).normalize();
      this.n.set(N[i] * (1 - t) + this.n.x * t, N[i + 1] * (1 - t) + this.n.y * t, N[i + 2] * (1 - t) + this.n.z * t).normalize();
      N[i] = this.n.x; N[i + 1] = this.n.y; N[i + 2] = this.n.z;
    }
  }
  protected tri(a: number, b: number, c: number) {
    // Wind every triangle to agree with its vertex normals, so shapes can be mirrored and turned freely.
    const P = this.pos, N = this.nor, ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-18) return;
    const d = nx * (N[a * 3] + N[b * 3] + N[c * 3]) + ny * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + nz * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]);
    if (d >= 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  protected quadI(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d); }

  /** A soft-edged block from corner to corner. Face normals run over the bevel (weighted normals), so 30 triangles read as rounded;
   *  the top bevel is its own lighter strip. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: Paint) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, r = Math.min(o.r ?? 0.018, w * 0.45, h * 0.45, d * 0.45);
    const c = col(o.c), tc = o.top ? col(o.top) : c, foot = o.foot ?? 0.78, X = [x0, x1], Y = [y0, y1], Z = [z0, z1], under = !!o.under;
    if (detail < 1 && Math.max(w, h, d) < 0.3) {
      // Phone set, small trinket: plain faces, the top as light as its bevel was.
      const face = (p: V3[], n: V3, q: THREE.Color, k: number[]) => { const i = p.map((a, j) => this.v(a[0], a[1], a[2], n[0], n[1], n[2], q, k[j], o)); this.quadI(i[0], i[1], i[2], i[3]); }, up = tc.clone().lerp(col('#fff4e2'), (o.hi ?? 0.16) * 0.5), s4 = [foot, foot, 1.02, 1.02];
      for (const x of X) face([[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], [x === x1 ? 1 : -1, 0, 0], c, s4);
      for (const z of Z) face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, z === z1 ? 1 : -1], c, s4);
      face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], up, [1.06, 1.06, 1.06, 1.06]);
      if (under) face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], c, [foot * 0.7, foot * 0.7, foot * 0.7, foot * 0.7]);
      return;
    }
    // id[corner][axis]: the corner's vertex on its x, y and z face.
    const id: number[][] = [];
    for (let i = 0; i < 8; i++) {
      const a = i & 1, b = (i >> 1) & 1, e = (i >> 2) & 1, sx = a ? 1 : -1, sy = b ? 1 : -1, sz = e ? 1 : -1;
      const yi = b || under ? Y[b] - sy * r : Y[b], k = b ? 1.02 : foot;
      id.push([
        this.v(X[a], yi, Z[e] - sz * r, sx, 0, 0, c, k, o),
        b || under ? this.v(X[a] - sx * r, Y[b], Z[e] - sz * r, 0, sy, 0, b ? tc : c, b ? 1.06 : foot * 0.7, o) : -1,
        this.v(X[a] - sx * r, yi, Z[e], 0, 0, sz, c, k, o),
      ]);
    }
    const f = (i: number, j: number, k: number, l: number, ax: number) => this.quadI(id[i][ax], id[j][ax], id[k][ax], id[l][ax]);
    f(1, 3, 7, 5, 0); f(0, 2, 6, 4, 0); f(4, 5, 7, 6, 2); f(0, 1, 3, 2, 2); f(2, 3, 7, 6, 1); if (under) f(0, 1, 5, 4, 1);
    // Upright edges.
    for (const [i, j] of [[0, 2], [1, 3], [4, 6], [5, 7]]) this.quadI(id[i][0], id[j][0], id[j][2], id[i][2]);
    if (under) { for (const [i, j] of [[0, 1], [4, 5]]) this.quadI(id[i][2], id[j][2], id[j][1], id[i][1]); for (const [i, j] of [[0, 4], [1, 5]]) this.quadI(id[i][0], id[j][0], id[j][1], id[i][1]); for (const i of [0, 1, 4, 5]) this.tri(id[i][0], id[i][1], id[i][2]); }
    // Top bevel: its own lighter vertices.
    const hc = tc.clone().lerp(col('#fff4e2'), o.hi ?? 0.16), cp = (vi: number) => {
      const q = vi * 3, j = this.pos.length / 3;
      this.pos.push(this.pos[q], this.pos[q + 1], this.pos[q + 2]); this.nor.push(this.nor[q], this.nor[q + 1], this.nor[q + 2]); this.col.push(hc.r, hc.g, hc.b);
      this.glow.push(this.glow[q] + this.edge[0], this.glow[q + 1] + this.edge[1], this.glow[q + 2] + this.edge[2]); this.mat.push(this.mat[vi * 2], this.mat[vi * 2 + 1]); this.on.push(this.on[vi]); this.cells.push(...this.cell); this.bone.push(this.b); this.slot.push(o.slot ?? 0);
      return j;
    };
    const t = [2, 3, 6, 7].map((i) => [i, cp(id[i][0]), cp(id[i][1]), cp(id[i][2])]), g = (i: number) => t.find((q) => q[0] === i)!;
    for (const [i, j] of [[2, 3], [6, 7]]) this.quadI(g(i)[3], g(j)[3], g(j)[2], g(i)[2]);
    for (const [i, j] of [[2, 6], [3, 7]]) this.quadI(g(i)[1], g(j)[1], g(j)[2], g(i)[2]);
    for (const q of t) this.tri(q[1], q[2], q[3]);
  }
  /** Block by centre and size: the way props are thought about. `y` is the base. */
  block(x: number, y: number, z: number, w: number, h: number, d: number, o: Paint) { this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, o); }

  /** A turned form round the y axis: `prof` is [radius, height] from bottom to top. Joints flatter than 50° shade smoothly. */
  lathe(x: number, z: number, prof: [number, number][], o: Paint, sides = 10, squash = 1) {
    const segs = cut(sides);
    const c = col(o.c), hc = c.clone().lerp(col('#fff4e2'), o.hi ?? 0.1), y0 = prof[0][1], y1 = prof[prof.length - 1][1], foot = o.foot ?? 0.8;
    const N = prof.slice(1).map((q, i) => { const dr = q[0] - prof[i][0], dy = q[1] - prof[i][1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; });
    const mixN = (i: number, j: number) => { const a = N[i], b = N[j]; if (!b || a[0] * b[0] + a[1] * b[1] < 0.64) return a; const u = a[0] + b[0], v = a[1] + b[1], l = Math.hypot(u, v) || 1; return [u / l, v / l]; };
    for (let i = 0; i < N.length; i++) {
      const rows = [[prof[i], mixN(i, i - 1)], [prof[i + 1], mixN(i, i + 1)]].map(([q, n]) => {
        const k = foot + (1.03 - foot) * ((q[1] - y0) / (y1 - y0 || 1)), cc = N[i][1] > 0.35 ? (o.top ? col(o.top) : hc) : c;
        return Array.from({ length: segs + 1 }, (_, s) => { const a = (s / segs) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); return this.v(x + ca * q[0], q[1], z + sa * q[0] * squash, ca * n[0], n[1], sa * n[0], cc, k, o); });
      });
      for (let s = 0; s < segs; s++) this.quadI(rows[0][s], rows[0][s + 1], rows[1][s + 1], rows[1][s]);
    }
  }
  /** An upright post or can with softened rims. */
  can(x: number, y: number, z: number, r: number, h: number, o: Paint, segs = 10, r1 = r) {
    const e = Math.min(o.r ?? 0.012, r * 0.4, h * 0.4);
    this.lathe(x, z, [[r, y], [r1, y + h - e], [r1 - e, y + h], [0, y + h]], o, segs);
  }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, o: Paint, sides = 10, loops = 7) {
    const segs = cut(sides), rings = Math.max(3, cut(loops));
    const c = col(o.c), foot = o.foot ?? 0.8, id: number[][] = [];
    for (let j = 0; j <= rings; j++) {
      const t = (j / rings) * Math.PI, y1 = Math.cos(t), s1 = Math.sin(t);
      id.push(Array.from({ length: segs + 1 }, (_, s) => { const a = (s / segs) * Math.PI * 2, u = Math.cos(a) * s1, w = Math.sin(a) * s1; return this.v(x + u * rx, y + y1 * ry, z + w * rz, u / rx, y1 / ry, w / rz, c, foot + (1.05 - foot) * (y1 * 0.5 + 0.5), o); }));
    }
    for (let j = 0; j < rings; j++) for (let s = 0; s < segs; s++) this.quadI(id[j][s], id[j][s + 1], id[j + 1][s + 1], id[j + 1][s]);
  }
  /** A pipe, cable or neon tube through points; `r1` tapers it. `caps` closes the ends with a dome. */
  tube(pts: V3[], r: number, o: Paint, sides = 6, r1 = r, caps = false) {
    const segs = Math.max(3, detail < 1 ? Math.min(cut(sides), 5) : cut(sides)), c = col(o.c), P = pts.map((q) => new THREE.Vector3(...q)), rows: number[][] = [], foot = o.foot ?? 1;
    let side = new THREE.Vector3();
    P.forEach((q, i) => {
      const t = new THREE.Vector3().subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
      if (i === 0) side = Math.abs(t.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      side.addScaledVector(t, -side.dot(t)).normalize();
      const up = new THREE.Vector3().crossVectors(t, side), rr = r + (r1 - r) * (i / (P.length - 1)), k = foot + (1 - foot) * (i / (P.length - 1));
      rows.push(Array.from({ length: segs + 1 }, (_, s) => { const a = (s / segs) * Math.PI * 2, n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)); return this.v(q.x + n.x * rr, q.y + n.y * rr, q.z + n.z * rr, n.x, n.y, n.z, c, k * (0.93 + 0.07 * n.y), o); }));
    });
    for (let i = 0; i < rows.length - 1; i++) for (let s = 0; s < segs; s++) this.quadI(rows[i][s], rows[i][s + 1], rows[i + 1][s + 1], rows[i + 1][s]);
    if (caps) { const a = P[0], b = P[P.length - 1]; this.ball(a.x, a.y, a.z, r, r, r, { ...o, foot }, sides, 4); this.ball(b.x, b.y, b.z, r1, r1, r1, { ...o, foot: 1 }, sides, 4); }
  }
  /** A smooth pipe through a few control points. */
  bend(pts: V3[], r: number, o: Paint, n = 10, segs = 6, r1 = r, caps = false) {
    this.tube(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))).getPoints(Math.max(2, cut(n))).map((q) => [q.x, q.y, q.z] as V3), r, o, segs, r1, caps);
  }
  /** One flat panel, corners in order round it, facing `n` if given (else by the corners' winding). `k`: corner brightness. */
  panel(a: V3, b: V3, c: V3, d: V3, o: Paint, k: [number, number, number, number] = [1, 1, 1, 1]) {
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(), cc = col(o.c);
    if (o.out && n.x * o.out[0] + n.y * o.out[1] + n.z * o.out[2] < 0) n.negate();
    const i = [a, b, c, d].map((q, j) => { const w = this.v(q[0], q[1], q[2], n.x, n.y, n.z, cc, k[j], o); if (o.glow) for (let g = w * 3; g < w * 3 + 3; g++) this.glow[g] *= Math.min(1, k[j]); return w; }); this.quadI(i[0], i[1], i[2], i[3]);
  }
  /** How many triangle corners there are so far: a mark for `opening`. */
  get corners() { return this.idx.length; }
  /** Cut a rectangle out of what was made since `from` (a `corners` mark), straight through along the other axis: `axis` 0 or 2 is the
   *  one the rectangle runs along (`u0`..`u1`), up is `v0`..`v1`, all in the model's own space. What lies inside stays as pieces of its
   *  own, with the hide mode `mode` tells for theirs, so that a wall can be whole until its door opens. */
  opening(from: number, axis: 0 | 2, u0: number, u1: number, v0: number, v1: number, mode: (z: number) => number) {
    type P = number[]; const lists: [number[], number][] = [[this.pos, 3], [this.nor, 3], [this.col, 3], [this.glow, 3], [this.mat, 2], [this.on, 1], [this.cells, 3], [this.bone, 1], [this.slot, 1]], CELL = 17;
    const read = (i: number): P => lists.flatMap(([a, n]) => a.slice(i * n, i * n + n)), add = (q: P) => { let o = 0; for (const [a, n] of lists) for (let j = 0; j < n; j++) a.push(q[o++]); return this.pos.length / 3 - 1; };
    // The part of a polygon on one side of a line (`s` 1: above `at`).
    const side = (poly: P[], ax: number, at: number, s: 1 | -1) => poly.flatMap((a, i) => { const b = poly[(i + 1) % poly.length], da = (a[ax] - at) * s, db = (b[ax] - at) * s, out = da >= 0 ? [a] : []; if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); out.push(a.map((q, j) => q + (b[j] - q) * t)); } return out; });
    const fan = (poly: P[]) => { if (poly.length < 3) return; const id = poly.map(add); for (let i = 2; i < id.length; i++) this.idx.push(id[0], id[i - 1], id[i]); };
    const T = this.idx.splice(from);
    for (let t = 0; t < T.length; t += 3) {
      const ids = [T[t], T[t + 1], T[t + 2]], U = ids.map((i) => this.pos[i * 3 + axis]), V = ids.map((i) => this.pos[i * 3 + 1]);
      if (Math.max(...U) <= u0 || Math.min(...U) >= u1 || Math.max(...V) <= v0 || Math.min(...V) >= v1) { this.idx.push(...ids); continue; }
      let rest = ids.map(read);
      for (const [ax, at, s] of [[axis, u0, -1], [axis, u1, 1], [1, v0, -1], [1, v1, 1]] as const) { fan(side(rest, ax, at, s)); rest = side(rest, ax, at, s > 0 ? -1 : 1); }
      fan(rest.map((q) => { const w = q.slice(); w[CELL] = mode(q[CELL]); return w; }));
    }
  }
  /** A side profile (x, y points, counter-clockwise) extruded across z with bevelled cheeks: van and car bodies, awnings, arrows. */
  slab(prof: [number, number][], z0: number, z1: number, o: Paint, r = 0.02) {
    const c = col(o.c), n = prof.length, foot = o.foot ?? 0.78, ys = prof.map((q) => q[1]), lo = Math.min(...ys), hi = Math.max(...ys);
    const en = prof.map((q, i) => { const w = prof[(i + 1) % n], dx = w[0] - q[0], dy = w[1] - q[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
    const vn = prof.map((_, i) => { const a = en[(i + n - 1) % n], b = en[i], u = a[0] + b[0], v = a[1] + b[1], l = Math.hypot(u, v) || 1; return [u / l, v / l, Math.min(1.6, 2 / (l || 1))]; });
    const inn = prof.map((q, i) => [q[0] - vn[i][0] * r * vn[i][2], q[1] - vn[i][1] * r * vn[i][2]] as [number, number]);
    const k = (y: number) => foot + (1.03 - foot) * ((y - lo) / (hi - lo || 1)), tc = o.top ? col(o.top) : c, hc = tc.clone().lerp(col('#fff4e2'), o.hi ?? 0.12);
    // The band round the profile; neighbours flatter than 40° share a normal.
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, e = en[i], nrm = (a: number, q: number) => (e[0] * en[a][0] + e[1] * en[a][1] > 0.76 ? vn[q] : e), n0 = nrm((i + n - 1) % n, i), n1 = nrm(j, j), cc = e[1] > 0.6 ? tc : c;
      const q = [this.v(prof[i][0], prof[i][1], z0 + r, n0[0], n0[1], 0, cc, k(prof[i][1]), o), this.v(prof[j][0], prof[j][1], z0 + r, n1[0], n1[1], 0, cc, k(prof[j][1]), o), this.v(prof[j][0], prof[j][1], z1 - r, n1[0], n1[1], 0, cc, k(prof[j][1]), o), this.v(prof[i][0], prof[i][1], z1 - r, n0[0], n0[1], 0, cc, k(prof[i][1]), o)];
      this.quadI(q[0], q[1], q[2], q[3]);
      for (const [z, zi, s] of [[z0, z0 + r, -1], [z1, z1 - r, 1]] as const) {
        const bc = e[1] > 0.2 ? hc : c;
        const w = [this.v(prof[i][0], prof[i][1], zi, n0[0], n0[1], 0, bc, k(prof[i][1]), o), this.v(prof[j][0], prof[j][1], zi, n1[0], n1[1], 0, bc, k(prof[j][1]), o), this.v(inn[j][0], inn[j][1], z, 0, 0, s, bc, k(prof[j][1]), o), this.v(inn[i][0], inn[i][1], z, 0, 0, s, bc, k(prof[i][1]), o)];
        this.quadI(w[0], w[1], w[2], w[3]);
      }
    }
    const tris = THREE.ShapeUtils.triangulateShape(inn.map((q) => new THREE.Vector2(q[0], q[1])), []);
    for (const [z, s] of [[z0, -1], [z1, 1]] as const) { const id = inn.map((q) => this.v(q[0], q[1], z, 0, 0, s, c, k(q[1]), o)); for (const t of tris) this.tri(id[t[0]], id[t[1]], id[t[2]]); }
  }
  /** Copy another model into the current frame, its palette slots tinted: how a rigged model becomes scenery. Its lights stay off. */
  stamp(m: Clay, tint: Record<number, string>) {
    const i0 = this.pos.length / 3;
    for (let i = 0; i < m.pos.length / 3; i++) {
      const [x, y, z] = m.pos.slice(i * 3, i * 3 + 3), [nx, ny, nz] = m.nor.slice(i * 3, i * 3 + 3), t = tint[m.slot[i]];
      const c = new THREE.Color(m.col[i * 3], m.col[i * 3 + 1], m.col[i * 3 + 2]); if (t) c.multiply(col(t));
      this.v(x, y, z, nx, ny, nz, c, 1, { c: '', gloss: m.mat[i * 2] });
    }
    for (const i of m.idx) this.idx.push(i0 + i);
  }
  /** Append to the district's static mesh. The world camera never turns, so triangles facing away from it are left out: that
   *  halves the vertices. Shadows then come from the faces that are left (render3d.ts draws them double-sided).
   *  `both`: keep the faces turned away too, for a piece that swings (a booth's door). */
  into(g: GeoSink, both = false) { drain(this.pour(g, both)); }
  /** `into` in slices: a whole town is a few hundred thousand corners. */
  *pour(g: GeoSink, both = false): Steps {
    const P = this.pos, N = this.nor, C = this.col, G = this.glow, L = this.cells, M = this.mat, O = this.on, I = this.idx, map = new Int32Array(P.length / 3).fill(-1);
    let n = g.pos.length / 3;
    for (let t = 0; t < I.length; t += 3) {
      if (t % 6144 === 6141) yield;
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      if (!both && (uy * vz - uz * vy) * 0.61237 + (uz * vx - ux * vz) * 0.5 + (ux * vy - uy * vx) * 0.61237 <= 0) continue;
      for (let j = 0; j < 3; j++) {
        const i = I[t + j];
        if (map[i] < 0) {
          map[i] = n++;
          const q = i * 3;
          g.pos.push(P[q], P[q + 1], P[q + 2]); g.nor.push(N[q], N[q + 1], N[q + 2]); g.col.push(C[q], C[q + 1], C[q + 2]); g.alt.push(C[q], C[q + 1], C[q + 2]);
          g.glow.push(G[q], G[q + 1], G[q + 2]); g.cell.push(L[q], L[q + 1], L[q + 2]); g.mat.push(M[i * 2], M[i * 2 + 1]); g.on.push(O[i]);
        }
        g.idx.push(map[i]);
      }
    }
  }
  get tris() { return this.idx.length / 3; }
}
