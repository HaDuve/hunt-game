// The dollhouse look's effects layer: everything the rules point out in the street, drawn in the 3D world instead of as thin
// lines on the canvas above it. Three kinds of thing, each one instanced draw call however many there are:
//   floor   flat paint on the ground: rings, wedges, arrows, footprints (under people, behind walls)
//   bit     small shapes that face the camera: hearts, snow, puffs, sparks (chunky, ink outline, lit from the upper left)
//   toy     little clay models: the coin, the crate, the halo (toys.ts)
// `FxList` is the plain list render.ts and hacks.ts fill each frame; `Marks3D` puts it on the GPU. Nothing here allocates per frame
// once the buffers exist.
import * as THREE from 'three';
import { NEON } from '../neon';
import { PAL } from './look';
import { TOYS, toyMesh, type Toy } from './toys';
import { AREA_RAYS } from '../watchArea';
import { SIGHT_GLSL } from '../sight';
import { VISION } from '../night';
import type { Zones } from '../odd';
import { SCALE } from '../world';

/** One storey in world units (render3d.ts SH). */
export const STOREY = 0.2 / 0.61237;
export const FLOOR = { pool: 0, ring: 1, dashes: 2, wedge: 3, shock: 4, arrow: 5, hazard: 6, frost: 7, foot: 8, plate: 9, corners: 10, dot: 11, gauge: 12 } as const;
export const BIT = { glow: 0, spark: 1, puff: 2, heart: 3, flake: 4, streak: 5, one: 6, zero: 7, arc: 8, block: 9, clover: 10, curl: 11, crumb: 12, bang: 13 } as const;
export type Floor = keyof typeof FLOOR;
export type Bit = keyof typeof BIT;
const MAX_FLOOR = 192, MAX_BIT = 384, MAX_TOY = 48, MAX_FAN = 8, FAN_PTS = 12, MAX_AREA = 8, VIEW_PTS = 16;
const cols = new Map<string, THREE.Color>();
const lin = (h: string) => { let c = cols.get(h); if (!c) { c = new THREE.Color(h); cols.set(h, c); } return c; };

/** What to draw this frame. World cells (x, y) and height `h` in world units; `k` is strength 0..1. */
export class FxList {
  nf = 0; nb = 0; nFan = 0; nArea = 0; nt = {} as Record<Toy, number>;
  readonly fAt = new Float32Array(MAX_FLOOR * 4); readonly fCol = new Float32Array(MAX_FLOOR * 4); readonly fPar = new Float32Array(MAX_FLOOR * 4);
  readonly bAt = new Float32Array(MAX_BIT * 4); readonly bCol = new Float32Array(MAX_BIT * 4); readonly bPar = new Float32Array(MAX_BIT * 4);
  readonly tAt: Record<Toy, Float32Array>; readonly tRot: Record<Toy, Float32Array>; readonly tCol: Record<Toy, Float32Array>;
  readonly fan = new Float32Array(MAX_FAN * FAN_PTS * 4); readonly fanN = new Uint8Array(MAX_FAN);
  /** Peeking out of a dumpster: your view as it lies on the screen, a fan (your eye first, then its far edge in order; -1..1,
   *  up is +y). Flashlights show only inside it. */
  view: readonly { x: number; y: number }[] | null = null;
  /** Per ground a hunter watches: its middle; how far its three zones reach (cells) and where they look (radians); how odd you look
   *  in each (0..1) and strength; and its rays. */
  readonly area = new Float32Array(MAX_AREA * 10); readonly rays: Float32Array[] = [];
  constructor() {
    this.tAt = {} as never; this.tRot = {} as never; this.tCol = {} as never;
    for (const t of TOYS) { this.tAt[t] = new Float32Array(MAX_TOY * 4); this.tRot[t] = new Float32Array(MAX_TOY * 4); this.tCol[t] = new Float32Array(MAX_TOY * 4); this.nt[t] = 0; }
  }
  clear() { this.nf = this.nb = this.nFan = this.nArea = 0; this.view = null; for (const t of TOYS) this.nt[t] = 0; }
  /** Paint on the ground: radius `r` in cells; `a` and `b` are the shape's own numbers (see FLOOR_F); `rot` in radians. */
  floor(kind: Floor, x: number, y: number, h: number, r: number, color: string, k = 1, a = 0, b = 0, rot = 0) {
    if (this.nf >= MAX_FLOOR || k <= 0.01) return;
    const o = this.nf++ * 4, c = lin(color);
    this.fAt[o] = x; this.fAt[o + 1] = h; this.fAt[o + 2] = y; this.fAt[o + 3] = FLOOR[kind];
    this.fCol[o] = c.r; this.fCol[o + 1] = c.g; this.fCol[o + 2] = c.b; this.fCol[o + 3] = Math.min(1, k);
    this.fPar[o] = r; this.fPar[o + 1] = a; this.fPar[o + 2] = b; this.fPar[o + 3] = rot;
  }
  /** A small shape facing the camera: half size `r` in cells, `rot` clockwise, `wide` stretches it, `lit` 0 paint .. 1 light. */
  bit(kind: Bit, x: number, y: number, h: number, r: number, color: string, k = 1, rot = 0, wide = 1, lit = 0) {
    if (this.nb >= MAX_BIT || k <= 0.01) return;
    const o = this.nb++ * 4, c = lin(color);
    this.bAt[o] = x; this.bAt[o + 1] = h; this.bAt[o + 2] = y; this.bAt[o + 3] = BIT[kind];
    this.bCol[o] = c.r; this.bCol[o + 1] = c.g; this.bCol[o + 2] = c.b; this.bCol[o + 3] = Math.min(1, k);
    this.bPar[o] = r; this.bPar[o + 1] = rot; this.bPar[o + 2] = wide; this.bPar[o + 3] = lit;
  }
  /** A clay toy: `s` scales it, `yaw` turns it round, `tip` tilts it toward the camera's right; `color` tints its tinted parts. */
  toy(kind: Toy, x: number, y: number, h: number, color: string, k = 1, yaw = 0, s = 1, tip = 0) {
    const n = this.nt[kind]; if (n >= MAX_TOY || k <= 0.02) return;
    this.nt[kind] = n + 1;
    const o = n * 4, c = lin(color), A = this.tAt[kind], R = this.tRot[kind], C = this.tCol[kind];
    A[o] = x; A[o + 1] = h; A[o + 2] = y; A[o + 3] = s; R[o] = yaw; R[o + 1] = tip; C[o] = c.r; C[o + 1] = c.g; C[o + 2] = c.b; C[o + 3] = Math.min(1, k);
  }
  /** The ground a hunter watches, round (x, y): `rays` are its edge (watchArea.ts), in `unit`s of a cell. */
  watch(x: number, y: number, rays: Float32Array, unit: number, zones: Zones, heat: Zones, face: number, k: number) {
    if (this.nArea >= MAX_AREA || k <= 0.01) return;
    const i = this.nArea++, to = (this.rays[i] ??= new Float32Array(AREA_RAYS));
    this.area.set([x, y, zones[0] * unit, zones[1] * unit, zones[2] * unit, face, ...heat, k], i * 10);
    for (let j = 0; j < AREA_RAYS; j++) to[j] = rays[j] * unit;
  }
  /** A flashlight's reach: the lamp first, then the arc's points in order (cells). `k` strength. */
  beam(pts: readonly { x: number; y: number }[], k: number) {
    if (this.nFan >= MAX_FAN) return;
    const i = this.nFan++, n = Math.min(FAN_PTS, pts.length); this.fanN[i] = n;
    for (let j = 0; j < n; j++) { const o = (i * FAN_PTS + j) * 4; this.fan[o] = pts[j].x; this.fan[o + 1] = pts[j].y; this.fan[o + 2] = k; this.fan[o + 3] = Math.hypot(pts[j].x - pts[0].x, pts[j].y - pts[0].y); }
  }
}

const FLOOR_V = `
  attribute vec4 aAt; attribute vec4 aCol; attribute vec4 aPar; varying vec2 vP; varying vec4 vC; varying vec4 vA;
  void main() {
    // Room for the outline round the shape: a tenth of it, at least a few hundredths of a cell.
    float R = aPar.x * 1.12 + 0.05; vec2 q = position.xy * R; float c = cos(aPar.w), s = sin(aPar.w);
    vP = q / aPar.x; vC = aCol; vA = vec4(aAt.w, aPar.y, aPar.z, aPar.x);
    gl_Position = projectionMatrix * viewMatrix * vec4(aAt.x + q.x * c - q.y * s, aAt.y + 0.016, aAt.z + q.x * s + q.y * c, 1.0);
    // A hair toward the camera, so kerbstones and paving never cut into it.
    gl_Position.z -= 0.00045;
  }`;
/** Shapes in a disc of radius 1. `px` is one cell-hundredth in those units, so lines keep their width at any size. */
const FLOOR_F = `
  varying vec2 vP; varying vec4 vC; varying vec4 vA; uniform float uDim; uniform float uNight;
  float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  float seg(vec2 p, vec2 a, vec2 b) { vec2 u = p - a, w = b - a; return length(u - w * clamp(dot(u, w) / dot(w, w), 0.0, 1.0)); }
  void main() {
    float kind = vA.x, px = 0.01 / vA.w, r = length(vP), ang = atan(vP.y, vP.x), d = 1e3, fill = 0.0, light = 0.0; vec3 paint = vC.rgb;
    // d: signed distance to the painted shape; fill: a see-through wash inside; light: glow that only adds.
    if (kind < 0.5) { light = pow(max(0.0, 1.0 - r), 1.6); }
    else if (kind < 1.5) { d = abs(r - 0.94) - vA.y * px; fill = (1.0 - smoothstep(0.88, 0.96, r)) * vA.z * (0.45 + 0.55 * r * r); }
    else if (kind < 2.5) { float n = vA.y, u = (fract(ang / 6.28318 * n + vA.z) - 0.5) / n * 6.28318 * r; d = box(vec2(u, r - 0.95), vec2(1.75 / n, 2.1 * px), 2.0 * px); }
    else if (kind < 3.5) { float a = mod(ang, 6.28318), w = 1.0 - a / vA.y; fill = a < vA.y && r < 0.94 ? 0.62 * (1.0 - w) * (1.0 - w) * smoothstep(0.05, 0.3, r) : 0.0; float e = a - vA.y, arm = r < 0.94 && cos(e) > 0.0 ? abs(sin(e)) * r - 3.0 * px : 1.0; d = min(abs(r - 0.94) - 5.0 * px, arm); }
    else if (kind < 4.5) { d = abs(r - 0.92) - vA.y * px; fill = smoothstep(0.35, 0.92, r) * step(r, 0.92) * vA.z; }
    else if (kind < 5.5) { vec2 p = vec2(vP.x, abs(vP.y)); d = seg(p, vec2(-0.38, 0.62), vec2(0.42, 0.0)) - 0.27; }
    else if (kind < 6.5) { float s = step(0.5, fract(ang / 6.28318 * 12.0 + vA.z)); d = abs(r - 0.86) - 0.1; fill = 0.12 * step(r, 0.8); if (s < 0.5 && d < 0.0) { gl_FragColor = vec4(vec3(0.03, 0.02, 0.05) * vC.a * uDim, vC.a * uDim); return; } }
    else if (kind < 7.5) { float a = abs(mod(ang + 0.5236, 1.0472) - 0.5236); vec2 p = r * vec2(cos(a), sin(a)); d = min(seg(p, vec2(0.0), vec2(0.9, 0.0)), min(seg(p, vec2(0.58, 0.0), vec2(0.78, 0.2)), seg(p, vec2(0.3, 0.0), vec2(0.45, 0.16)))) - vA.y * px; fill = 0.3 * (1.0 - smoothstep(0.3, 1.0, r)); }
    else if (kind < 8.5) { d = min(length((vP - vec2(0.28, 0.0)) * vec2(0.8, 1.15)) - 0.42, length((vP + vec2(0.58, 0.0)) * vec2(1.0, 1.05)) - 0.3); }
    else if (kind < 9.5) { float b = box(vP, vec2(0.92), 0.2); d = abs(b) - vA.y * px; fill = b < 0.0 ? vA.z * (0.3 + 0.7 * smoothstep(-0.6, 0.0, b)) : 0.0; }
    else if (kind < 10.5) { vec2 p = abs(vP); float b = abs(box(vP, vec2(0.9), 0.3)) - vA.y * px; d = max(b, 0.42 - min(p.x, p.y)); fill = 0.0; }
    else if (kind < 11.5) { d = r - 0.8; }
    else { d = abs(r - 0.9) - 3.4 * px; if (fract(ang / 6.28318) >= vA.y) paint = mix(vec3(0.03, 0.02, 0.06), vC.rgb, vA.z); }
    float aa = fwidth(d) + 1e-4, ink = 1.6 * px, body = 1.0 - smoothstep(-aa, aa, d), edge = 1.0 - smoothstep(-aa, aa, d - ink);
    if (kind < 0.5) body = edge = 0.0;
    // Enamel paint: a thin ink edge and a lighter lip on the lit side.
    vec3 c = mix(vec3(0.014, 0.009, 0.03), paint * (1.0 + 0.55 * uNight) + 0.12 * smoothstep(-3.0 * px, 0.0, d), body);
    float a = max(edge * mix(0.55, 1.0, body), fill) * vC.a * uDim; if (body < 0.01 && edge < 0.01) c = vC.rgb;
    // Behind a wall only the route shows through; big rings nearly vanish.
    if (uDim < 0.99 && kind > 0.5 && kind < 4.5) a *= 0.4;
    float g = light * vC.a * uDim * (0.35 + 0.65 * uNight); if (a + g < 0.004) discard;
    gl_FragColor = vec4(c * a + vC.rgb * g, a);
  }`;

const BIT_V = `
  attribute vec4 aAt; attribute vec4 aCol; attribute vec4 aPar; varying vec2 vP; varying vec4 vC; varying vec3 vA;
  void main() {
    float c = cos(aPar.y), s = sin(aPar.y); vec2 q = position.xy * 1.25; vP = q; vec2 e = vec2(q.x * aPar.z, q.y) * aPar.x; e = vec2(e.x * c + e.y * s, e.y * c - e.x * s);
    vC = aCol; vA = vec3(aAt.w, aPar.w, aPar.z);
    vec3 w = aAt.xyz + vec3(0.70711, 0.0, -0.70711) * e.x + vec3(-0.35355, 0.86603, -0.35355) * e.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }`;
const BIT_F = `
  varying vec2 vP; varying vec4 vC; varying vec3 vA; uniform float uDim; uniform float uNight; uniform vec3 uSky;
  float seg(vec2 p, vec2 a, vec2 b) { vec2 u = p - a, w = b - a; return length(u - w * clamp(dot(u, w) / dot(w, w), 0.0, 1.0)); }
  float bx(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  float shape(vec2 p, float k) {
    if (k < 1.5) { vec2 a = abs(p); return (pow(a.x, 0.62) + pow(a.y, 0.62) - 0.98) * 0.55; }
    if (k < 2.5) return min(min(length(p - vec2(-0.34, -0.12)) - 0.46, length(p - vec2(0.36, -0.16)) - 0.42), min(length(p - vec2(0.04, 0.22)) - 0.56, bx(p + vec2(0.0, 0.34), vec2(0.62, 0.22), 0.2)));
    if (k < 3.5) { p.y += 0.12; p.x = abs(p.x); p *= 1.02; return min(length(p - vec2(0.38, 0.38)) - 0.44, bx(mat2(0.7071, -0.7071, 0.7071, 0.7071) * (p - vec2(0.0, -0.02)), vec2(0.5, 0.5), 0.1) + 0.02); }
    if (k < 4.5) { float r = length(p), a = abs(mod(atan(p.y, p.x) + 0.5236, 1.0472) - 0.5236); p = r * vec2(cos(a), sin(a)); return min(seg(p, vec2(0.0), vec2(0.88, 0.0)), seg(p, vec2(0.5, 0.0), vec2(0.74, 0.25))) - 0.11; }
    if (k < 5.5) return bx(p * vec2(vA.z, 1.0), vec2(vA.z, 0.55), 0.5) ;
    if (k < 6.5) return min(seg(p, vec2(0.0, -0.8), vec2(0.0, 0.8)), seg(p, vec2(0.0, 0.8), vec2(-0.34, 0.46))) - 0.2;
    if (k < 7.5) return abs(bx(p, vec2(0.46, 0.76), 0.42)) - 0.19;
    if (k < 8.5) { float r = length(p + vec2(0.9, 0.0)), a = abs(atan(p.y, p.x + 0.9)); return max(abs(r - 1.55) - 0.17, 0.0) + max(a - 0.55, 0.0) * 1.5 - 0.02 - 0.0 * r; }
    if (k < 9.5) return bx(p * vec2(vA.z, 1.0), vec2(vA.z, 0.9) * 0.95, 0.16);
    if (k < 10.5) { vec2 a = abs(p - vec2(0.0, 0.1)); float l = length(a - vec2(0.36)) - 0.4; return min(l, seg(p, vec2(0.0), vec2(0.18, -0.9)) - 0.1); }
    if (k < 11.5) { float y = p.y, x = p.x - 0.42 * sin(y * 3.4); return abs(x) * 0.62 - 0.17 * (1.0 - y * y * 0.75); }
    if (k < 12.5) return bx(p, vec2(0.7), 0.3);
    return min(bx(p - vec2(0.0, 0.28), vec2(0.2, 0.55), 0.18), length(p + vec2(0.0, 0.72)) - 0.23);
  }
  void main() {
    float k = vA.x;
    if (k < 0.5) { float g = max(0.0, 1.0 - length(vP)); g *= g * vC.a * uDim; if (g < 0.004) discard; gl_FragColor = vec4(vC.rgb * g, 0.0); return; }
    // Flat height field over the shape: its slope gives a bevel lit from the upper left, like everything else in clay.
    float d = shape(vP, k), aa = fwidth(d) + 1e-4, w = k > 1.5 && k < 2.5 ? 0.0 : 0.13;
    float body = 1.0 - smoothstep(-aa, aa, d), edge = 1.0 - smoothstep(-aa, aa, d - w); if (edge * vC.a < 0.01) discard;
    float up = shape(vP + vec2(-0.09, 0.13), k) - d, lit = clamp(up * 5.0, -1.0, 1.0) * smoothstep(-0.34, -0.02, d);
    vec3 day = mix(vec3(1.0), vec3(0.46, 0.44, 0.62) + 0.4 * uSky, uNight * (1.0 - vA.y));
    vec3 c = vC.rgb * day * (0.94 + 0.34 * lit) + vec3(0.16, 0.14, 0.11) * max(lit, 0.0);
    if (w == 0.0) c = vC.rgb * day * (0.78 + 0.3 * smoothstep(-0.5, 0.45, vP.y)) + 0.1 * max(lit, 0.0);
    c += vC.rgb * vA.y * (0.35 + 1.1 * uNight);
    float a = max(body, edge * 0.8) * vC.a * uDim;
    gl_FragColor = vec4(mix(vec3(0.014, 0.009, 0.03), c, body) * a, a);
  }`;

/** Things people carry or leave belong to the street, not to the marks over it: their line is as thin as the one round people (actors.ts). */
const IN_WORLD = new Set<Toy>(['laundry', 'washing']);
const TOY_V = `
  attribute vec3 color; attribute vec3 aGlow; attribute vec2 aMat; attribute float aSlot; attribute vec4 aAt; attribute vec4 aRot; attribute vec4 aTint;
  uniform vec3 uSky; uniform vec3 uGnd; uniform vec3 uSun; varying vec3 vCol; varying vec3 vN; varying vec3 vE; varying vec3 vAmb; varying float vK; varying float vG;
  vec3 turn(vec3 p) { float c = cos(aRot.x), s = sin(aRot.x); p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); c = cos(aRot.y); s = sin(aRot.y); vec3 r = vec3(0.70711, 0.0, -0.70711), f = vec3(0.70711, 0.0, 0.70711); float a = dot(p, r), b = p.y; return f * dot(p, f) + r * (a * c + b * s) + vec3(0.0, b * c - a * s, 0.0); }
  uniform float uNight; uniform float uGrow;
  void main() {
    vec3 t = aSlot > 0.5 ? aTint.rgb : vec3(1.0); vN = turn(normal); vCol = color * t; vE = aGlow * t * (0.75 + 0.7 * uNight); vK = aTint.a; vG = aMat.x;
    vAmb = mix(uGnd, uSky, vN.y * 0.5 + 0.5) + vec3(0.3, 0.27, 0.36) * uNight;
    gl_Position = projectionMatrix * viewMatrix * vec4(aAt.xyz + turn(position) * aAt.w + vN * uGrow, 1.0);
    // The ink hull sits a hair behind its toy.
    if (uGrow > 0.0) gl_Position.z += 0.0002;
  }`;
const TOY_F = `
  varying vec3 vCol; varying vec3 vN; varying vec3 vE; varying vec3 vAmb; varying float vK; varying float vG; uniform vec3 uSunDir; uniform vec3 uSun; uniform float uNight;
  float b2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
  void main() {
    if (vK < 0.98 && vK <= b2(0.5 * gl_FragCoord.xy) * 0.25 + b2(gl_FragCoord.xy)) discard;
    vec3 n = normalize(vN); const vec3 E = vec3(0.61237, 0.5, 0.61237);
    float key = smoothstep(-0.5, 0.95, dot(n, uSunDir)), f = 1.0 - max(dot(n, E), 0.0), sp = pow(max(dot(reflect(-E, n), normalize(vec3(-0.35, 0.8, 0.5))), 0.0), 14.0);
    vec3 c = vCol * (vAmb + uSun * key) + (uSun + vec3(0.2, 0.2, 0.3)) * sp * (0.15 + vG) + vCol * smoothstep(0.55, 0.95, f) * 0.35 + vE;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

/** The ink edge round a toy: its back faces, a line's width bigger. */
const HULL_F = `varying float vK; void main() { if (vK < 0.98) discard; gl_FragColor = vec4(0.014, 0.009, 0.03, 1.0); }`;

// The flashlight: light on the ground and a faint sheet of it in the air, from the hand down to where it lands.
const FAN_V = `attribute vec4 aFan; attribute float aAir; varying vec3 vF; varying float vAir; varying vec2 vAt;
  void main() { vF = aFan.wzy; vF.z = aAir > 0.5 && aFan.w < 0.001 ? 1.0 : 0.0; vAir = aAir; vF.x = aFan.w; vF.y = aFan.z; vF.z = aFan.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_Position.z -= 0.0003; vAt = gl_Position.xy / gl_Position.w; }`;
const FAN_F = `varying vec3 vF; varying float vAir; varying vec2 vAt; uniform vec2 uView[${VIEW_PTS}]; uniform int uViewN;
  bool inView() {
    for (int i = 1; i < ${VIEW_PTS - 1}; i++) {
      if (i + 1 >= uViewN) break;
      vec2 a = uView[i] - uView[0], b = uView[i + 1] - uView[0], q = vAt - uView[0]; float d = a.x * b.y - a.y * b.x;
      if (abs(d) < 1e-6) continue;
      float s = (q.x * b.y - q.y * b.x) / d, t = (a.x * q.y - a.y * q.x) / d;
      if (s >= -0.001 && t >= -0.001 && s + t <= 1.0) return true;
    }
    return false;
  }
  void main() { if (uViewN > 0 && !inView()) discard; float u = clamp(vF.x / 3.4, 0.0, 1.0), side = 1.0 - smoothstep(0.45, 1.0, abs(vF.z)), k = side * vF.y * (vAir > 0.5 ? 0.28 * (1.0 - u) * (1.0 - u) : (0.3 + 0.5 * smoothstep(0.0, 0.3, u)) * (1.0 - smoothstep(0.45, 1.0, u)));
    // A crisp bright lip where the light stops, so you can judge its reach.
    if (vAir < 0.5) k += side * vF.y * 0.12 * smoothstep(0.86, 0.9, u) * (1.0 - smoothstep(0.93, 0.98, u));
    gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * k * 0.85, 0.0); }`;

// The ground a hunter watches: the cone they look into in three zones, near, middle and far, and close round them. Each zone is
// green where nothing you do now bothers them, amber to red where it does; a line ends each. Flat paint, so a wall in front hides
// it and people stand on it. Fainter in the dark out of your own sight.
const AREA_V = `attribute vec2 aOff; attribute vec4 aArea; attribute vec4 aHeat; varying vec2 vO; varying vec4 vW; varying vec4 vH; varying vec3 vP;
  void main() { vO = aOff; vW = aArea; vH = aHeat; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_Position.z -= 0.0002; }`;
const AREA_F = `varying vec2 vO; varying vec4 vW; varying vec4 vH; varying vec3 vP; uniform vec3 uRed; uniform vec3 uWary; uniform vec3 uCalm; uniform vec2 uGrid;
  ${SIGHT_GLSL}
  void main() {
    // How far inside what they see: past the cone's sides, or inside the small ring where they notice anybody.
    vec2 f = vec2(cos(vW.w), sin(vW.w)); float off = abs(atan(f.x * vO.y - f.y * vO.x, dot(f, vO)));
    float r = length(vO), side = r * sin(clamp(${VISION.half.toFixed(4)} - off, -1.5708, 1.5708)), in_ = max(side, ${(VISION.round / SCALE).toFixed(4)} - r);
    float aa = fwidth(r) + 1e-4, line = max(0.022, 1.2 * aa);
    vec3 ends = 1.0 - smoothstep(vec3(line - aa), vec3(line + aa), abs(vec3(r) - vW.xyz + line));
    float heat = r < vW.x ? vH.x : r < vW.y ? vH.y : vH.z, zone = r < vW.x ? 0.34 : r < vW.y ? 0.25 : 0.17;
    vec3 c = heat <= 0.0 ? uCalm : mix(uWary, uRed, smoothstep(0.15, 0.8, heat));
    float edge = 1.0 - smoothstep(line - aa, line + aa, abs(in_ - line));
    float a = max(zone + 0.1 * heat, max(0.85 * ends.x, max(0.65 * ends.y, 0.5 * max(ends.z, edge)))) * smoothstep(-aa, aa, in_) * (1.0 - smoothstep(-aa, aa, r - vW.z)) * vH.w * mix(0.4, 1.0, sightLight(vP));
    gl_FragColor = vec4(c * a, a);
  }`;

/** The GPU side: a handful of instanced meshes, each hidden while it has nothing to show. */
export class Marks3D {
  readonly group = new THREE.Group();
  readonly list = new FxList();
  private floors: THREE.Mesh[]; private bits: THREE.Mesh[]; private toys = {} as Record<Toy, THREE.Mesh[]>; private fan: THREE.Mesh; private areas: THREE.Mesh;
  private uniforms: Record<string, THREE.IUniform>;
  private uView = { uView: { value: Array.from({ length: VIEW_PTS }, () => new THREE.Vector2()) }, uViewN: { value: 0 } };
  constructor(uniforms: Record<string, THREE.IUniform>) {
    this.uniforms = uniforms;
    const L = this.list, quad = (attrs: Record<string, Float32Array>) => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      for (const [n, a] of Object.entries(attrs)) { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); }
      g.instanceCount = 0; return g;
    };
    const mat = (vertexShader: string, fragmentShader: string, dim: number, behind: boolean, late = false) => new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uDim: { value: dim } }, vertexShader, fragmentShader, side: THREE.DoubleSide, depthWrite: false, depthFunc: behind ? THREE.GreaterDepth : THREE.LessEqualDepth,
      // Not `transparent`: these sort with the solid things, so people drawn later stand on the paint instead of under it.
      transparent: late, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    const put = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = order; this.group.add(o); return o; };
    const fg = quad({ aAt: L.fAt, aCol: L.fCol, aPar: L.fPar }), bg = quad({ aAt: L.bAt, aCol: L.bCol, aPar: L.bPar });
    // Twice each: as it is, and faintly where a wall stands in front (before people are drawn, so never through them).
    this.floors = [put(fg, mat(FLOOR_V, FLOOR_F, 0.42, true), 2), put(fg, mat(FLOOR_V, FLOOR_F, 1, false), 3)];
    this.bits = [put(bg, mat(BIT_V, BIT_F, 1, false, true), 7)];
    for (const t of TOYS) {
      const s = toyMesh(t), g = new THREE.InstancedBufferGeometry(), f = (n: string, a: number[], w: number) => g.setAttribute(n, new THREE.BufferAttribute(Float32Array.from(a), w));
      f('position', s.pos, 3); f('normal', s.nor, 3); f('color', s.col, 3); f('aGlow', s.glow, 3); f('aMat', s.mat, 2); f('aSlot', s.slot, 1); g.setIndex(s.idx);
      for (const [n, a] of [['aAt', L.tAt[t]], ['aRot', L.tRot[t]], ['aTint', L.tCol[t]]] as const) { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); }
      g.instanceCount = 0;
      const solid = new THREE.ShaderMaterial({ uniforms: { ...uniforms, uGrow: { value: 0 } }, vertexShader: TOY_V, fragmentShader: TOY_F, side: THREE.DoubleSide });
      this.toys[t] = [put(g, solid, 6)];
      // Wire and cloth have no inside to hide an ink hull.
      if (t !== 'cage' && t !== 'chute' && t !== 'hoop' && t !== 'coil') this.toys[t].push(put(g, new THREE.ShaderMaterial({ uniforms: { ...uniforms, uGrow: { value: IN_WORLD.has(t) ? 0.0045 : 0.0125 } }, vertexShader: TOY_V, fragmentShader: HULL_F, side: THREE.BackSide }), 6));
    }
    const wash = mat(AREA_V, AREA_F, 1, false); wash.uniforms.uRed = { value: lin(NEON.danger) }; wash.uniforms.uWary = { value: lin(PAL.amber) }; wash.uniforms.uCalm = { value: lin(PAL.mint) };
    this.areas = put(this.areaMesh(), wash, 1.5);
    const n = MAX_FAN * (FAN_PTS + 1) * 2, g = new THREE.BufferGeometry(), idx: number[] = [];
    for (const [name, w] of [['position', 3], ['aFan', 4], ['aAir', 1]] as const) { const b = new THREE.BufferAttribute(new Float32Array(n * w), w); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, b); }
    for (let b = 0; b < MAX_FAN * 2; b++) for (let j = 1; j < FAN_PTS - 1; j++) idx.push(b * FAN_PTS, b * FAN_PTS + j, b * FAN_PTS + j + 1);
    g.setIndex(idx);
    this.fan = put(g, new THREE.ShaderMaterial({ uniforms: this.uView, vertexShader: FAN_V, fragmentShader: FAN_F, side: THREE.DoubleSide, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), 6.5);
  }
  /** `MAX_AREA` discs of `AREA_RAYS` slices, a middle and its rim each. */
  private areaMesh() {
    const n = AREA_RAYS + 1, g = new THREE.BufferGeometry(), idx: number[] = [];
    for (const [name, w] of [['position', 3], ['aOff', 2], ['aArea', 4], ['aHeat', 4]] as const) { const b = new THREE.BufferAttribute(new Float32Array(MAX_AREA * n * w), w); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, b); }
    for (let i = 0; i < MAX_AREA; i++) for (let j = 0; j < AREA_RAYS; j++) idx.push(i * n, i * n + 1 + j, i * n + 1 + ((j + 1) % AREA_RAYS));
    g.setIndex(idx);
    return g;
  }
  private setAreas(L: FxList) {
    this.areas.visible = L.nArea > 0;
    if (!L.nArea) return;
    const g = this.areas.geometry, n = AREA_RAYS + 1, P = g.getAttribute('position').array as Float32Array, O = g.getAttribute('aOff').array as Float32Array, W = g.getAttribute('aArea').array as Float32Array, H = g.getAttribute('aHeat').array as Float32Array;
    for (let i = 0; i < L.nArea; i++) for (let j = 0; j < n; j++) {
      const v = i * n + j, o = i * 10, a = ((j - 1) / AREA_RAYS) * Math.PI * 2, d = j ? L.rays[i][j - 1] : 0, x = Math.cos(a) * d, y = Math.sin(a) * d;
      P[v * 3] = L.area[o] + x; P[v * 3 + 1] = 0.014; P[v * 3 + 2] = L.area[o + 1] + y; O[v * 2] = x; O[v * 2 + 1] = y; for (let q = 0; q < 4; q++) { W[v * 4 + q] = L.area[o + 2 + q]; H[v * 4 + q] = L.area[o + 6 + q]; }
    }
    g.setDrawRange(0, L.nArea * AREA_RAYS * 3); for (const a of ['position', 'aOff', 'aArea', 'aHeat']) g.getAttribute(a).needsUpdate = true;
  }
  /** Send this frame's list to the GPU. */
  update() {
    const L = this.list, flush = (ms: THREE.Mesh[], n: number, names: string[]) => {
      const g = ms[0].geometry as THREE.InstancedBufferGeometry; g.instanceCount = n; for (const m of ms) m.visible = n > 0;
      if (n) for (const a of names) { const b = g.getAttribute(a) as THREE.InstancedBufferAttribute; b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true; }
    };
    flush(this.floors, L.nf, ['aAt', 'aCol', 'aPar']); flush(this.bits, L.nb, ['aAt', 'aCol', 'aPar']);
    for (const t of TOYS) flush(this.toys[t], L.nt[t], ['aAt', 'aRot', 'aTint']);
    this.setAreas(L);
    this.fan.visible = L.nFan > 0;
    const seen = this.uView.uView.value, n = L.view ? Math.min(VIEW_PTS, L.view.length) : 0; this.uView.uViewN.value = n;
    for (let i = 0; i < n; i++) seen[i].set(L.view![i].x, L.view![i].y);
    if (L.nFan) {
      const g = this.fan.geometry, P = g.getAttribute('position').array as Float32Array, F = g.getAttribute('aFan').array as Float32Array, A = g.getAttribute('aAir').array as Float32Array;
      for (let i = 0; i < L.nFan; i++) for (let air = 0; air < 2; air++) for (let j = 0; j < FAN_PTS; j++) {
        // Missing points repeat the last one: empty triangles.
        const s = (i * FAN_PTS + Math.min(j, L.fanN[i] - 1)) * 4, v = (i * 2 + air) * FAN_PTS + j;
        P[v * 3] = L.fan[s]; P[v * 3 + 1] = air && j === 0 ? 0.3 : 0.028; P[v * 3 + 2] = L.fan[s + 1]; F[v * 4] = L.fan[s]; F[v * 4 + 1] = j ? (Math.min(j, L.fanN[i] - 1) - 1) / Math.max(1, L.fanN[i] - 2) * 2 - 1 : 0; F[v * 4 + 2] = L.fan[s + 2]; F[v * 4 + 3] = L.fan[s + 3]; A[v] = air;
      }
      g.setDrawRange(0, L.nFan * 2 * (FAN_PTS - 2) * 3); for (const n of ['position', 'aFan', 'aAir']) g.getAttribute(n).needsUpdate = true;
    }
  }
  hide() { for (const m of this.group.children) m.visible = false; }
  dispose() { for (const o of this.group.children as THREE.Mesh[]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } this.group.clear(); }
}
/** Status colours of whatever marks you: safe, watched, hunted. */
export const STATE = { safe: PAL.mint, watched: PAL.amber, dodging: PAL.amber, hunted: NEON.danger } as const;
