// The cast in 3D (owner moodboards, Dec 2026): detailed models of the hackers and the eight corp hunter kits for the portrait
// snapshots (portraitGL.ts). Built from a small set of primitives, toon-shaded in three bands with an ink outline (inverted hull),
// neon parts unlit so they glow, props in hand. Units are head units (skull radius 1), feet at y = 0, +x where the face looks,
// +z towards the camera's side. A snapshot is drawn once per look and cached, so the mesh count costs nothing per frame.
import * as THREE from 'three';
import { Citizen, GasMask, HACKERS, HUNTER_KITS, Hacker, HunterKit, hackerMask, hunterMask } from './cast';

type V3 = [number, number, number];
const INK = '#07080c';
/** Outline thickness, head units. */
const W = 0.055;

/** A painted edge light: surfaces turning away from the view catch a cool sheen, so dark armour and cloth keep their form. */
function rimLit(m: THREE.MeshToonMaterial) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>',
      'float rimF = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));\n' +
      'gl_FragColor.rgb += vec3(0.30, 0.32, 0.38) * smoothstep(0.45, 0.95, rimF);\n#include <dithering_fragment>');
  };
  m.customProgramCacheKey = () => 'castRim';
  return m;
}
/** Shared resources of one build: geometries, materials (by colour) and the toon ramp. `dispose` frees them all. */
class Kit {
  readonly box = new THREE.BoxGeometry(1, 1, 1);
  readonly sph = new THREE.SphereGeometry(1, 20, 14);
  /** The skull and jaw as one smooth form (headGeo): no seam or bulge where a separate jaw ball used to stick out under the face. */
  readonly head = headGeo();
  private geos: THREE.BufferGeometry[] = [this.box, this.sph, this.head];
  private mats = new Map<string, THREE.Material>();
  readonly ramp: THREE.DataTexture;
  /** A painted grain: soft blotches and fine speckle, multiplied into every cloth and skin colour (the moodboards are painted, not flat). */
  readonly grain: THREE.DataTexture;
  constructor() {
    // Lights facing away contribute nothing (else the neon rim from behind tints every front face); then a mid band and full.
    const d = new Uint8Array([0, 0, 120, 205, 255].flatMap((v) => [v, v, v, 255]));
    this.ramp = new THREE.DataTexture(d, 5, 1, THREE.RGBAFormat);
    this.ramp.minFilter = this.ramp.magFilter = THREE.NearestFilter; this.ramp.needsUpdate = true;
    const N = 64, px = new Uint8Array(N * N * 4);
    const h = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
    const soft = (x: number, y: number, f: number) => {
      const fx = (x / N) * f, fy = (y / N) * f, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const w = (a: number) => a * a * (3 - 2 * a), q = (i: number, j: number) => h(((i % f) + f) % f, ((j % f) + f) % f);
      return (q(ix, iy) * (1 - w(tx)) + q(ix + 1, iy) * w(tx)) * (1 - w(ty)) + (q(ix, iy + 1) * (1 - w(tx)) + q(ix + 1, iy + 1) * w(tx)) * w(ty);
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = 0.86 + 0.08 * soft(x, y, 4) + 0.05 * soft(x, y, 16) - (h(x + 0.5, y + 0.25) > 0.93 ? 0.06 : 0);
      const b = Math.round(255 * Math.min(1, v)), i = (y * N + x) * 4;
      px[i] = b; px[i + 1] = b; px[i + 2] = Math.round(b * 0.985); px[i + 3] = 255;
    }
    this.grain = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
    this.grain.wrapS = this.grain.wrapT = THREE.RepeatWrapping; this.grain.magFilter = THREE.LinearFilter; this.grain.colorSpace = THREE.NoColorSpace; this.grain.needsUpdate = true;
  }
  geo<T extends THREE.BufferGeometry>(g: T): T { this.geos.push(g); return g; }
  mat(c: string, kind: 'toon' | 'glow' | 'ink' | 'holo' | 'glass' = 'toon', side: THREE.Side = THREE.FrontSide): THREE.Material {
    const k = `${kind}|${c}|${side}`;
    let m = this.mats.get(k);
    if (!m) {
      if (kind === 'glow') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.25), side });
      else if (kind === 'ink') m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
      else if (kind === 'glass') m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
      else if (kind === 'holo') m = rimLit(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: this.ramp, side, map: this.grain }));
      else {
        // Near-black cloth and armour would read as flat silhouettes: lift dark colours towards a cool slate, as the paintings do.
        const col = new THREE.Color(c), hsl = { h: 0, s: 0, l: 0 }; col.getHSL(hsl);
        if (hsl.l < 0.22) col.setHSL(hsl.h, hsl.s, hsl.l + (0.22 - hsl.l) * 0.35);
        m = rimLit(new THREE.MeshToonMaterial({ color: col, gradientMap: this.ramp, side, map: this.grain }));
      }
      this.mats.set(k, m);
    }
    return m;
  }
  dispose() { for (const g of this.geos) g.dispose(); for (const m of this.mats.values()) m.dispose(); this.ramp.dispose(); this.grain.dispose(); }
}

type Opt = { glow?: boolean; ink?: boolean; rot?: V3; side?: THREE.Side; holo?: boolean; glass?: boolean };
/** Draws primitives into one parent. `sub` gives a child frame (props, held at an angle). */
/** The head is modelled at a cartoon size and then shrunk about the neck, so the figures stand six heads tall like the moodboards. */
export const HEAD_K = 0.72, NECK: V3 = [0, 6.45, 0];
/** Legs are modelled short and stretched afterwards: below the hips heights grow by LEG_K, everything above moves up with them. */
export const HIP = 3.2, LEG_K = 1.38;
export const remapY = (y: number) => (y < HIP ? y * LEG_K : y + HIP * (LEG_K - 1));
/** The body is slimmer than it is modelled: the whole figure is scaled sideways by SLIM_Z (radii too, so arms stay clear of the torso); the head is not. */
export const SLIM_Z = 0.84;
const onHead = (a: V3) => a[1] >= 6.6 && Math.abs(a[0]) <= 1.4 && Math.abs(a[2]) <= 1.4;
const mapV = (v: V3, _anchor: V3 = v): V3 => [v[0], remapY(v[1]), v[2]];
class Rig {
  /** Parts placed on the head (decided by where they sit) go here: a group scaled by HEAD_K about the neck. */
  private hg: THREE.Group | null = null;
  constructor(readonly k: Kit, readonly at: THREE.Object3D, private top = true) {}
  private m(v: V3, anchor: V3 = v): V3 { return this.top ? mapV(v, anchor) : v; }
  sub(pos: V3, rot: V3 = [0, 0, 0]): Rig { const g = new THREE.Group(); g.position.set(...this.m(pos)); g.rotation.set(...rot); this.home(pos).add(g); return new Rig(this.k, g, false); }
  /** Wear the head of another figure instead of your own. */
  behead(o: Rig) { if (this.hg) this.at.remove(this.hg); this.hg = o.hg; if (o.hg) this.at.add(o.hg); }
  /** Where a top-level part goes: the head group if it sits on the head (anchor: a rod's root, else the part's centre). */
  /** Add a ready-made object where a part at `anchor` would go. */
  place(o: THREE.Object3D, anchor: V3) { if (this.top) o.position.set(...mapV([o.position.x, o.position.y, o.position.z], anchor)); this.home(anchor).add(o); }
  private home(anchor: V3, ring = false): THREE.Object3D {
    if (!this.top) return this.at;
    if (!onHead(anchor) || ring) return this.at;
    if (!this.hg) {
      // The head keeps its size whatever the build scale of the figure (this.at.scale): shrink by HEAD_K about the neck.
      const S = this.at.scale, sh: V3 = [HEAD_K / S.x, HEAD_K / S.y, HEAD_K / S.z];
      this.hg = new THREE.Group(); this.hg.scale.set(...sh);
      const n: V3 = [NECK[0], remapY(NECK[1]), NECK[2]]; this.hg.position.set(n[0] * (1 - sh[0]), n[1] * (1 - sh[1]), n[2] * (1 - sh[2])); this.at.add(this.hg);
    }
    return this.hg;
  }
  private put(g: THREE.BufferGeometry, c: string, pos: V3, scale: V3, o: Opt, inkScale?: V3, q?: THREE.Quaternion, anchor?: V3, ring = false) {
    const kind = o.glow ? 'glow' : o.holo ? 'holo' : o.glass ? 'glass' : 'toon';
    const m = new THREE.Mesh(g, this.k.mat(c, kind, o.side));
    m.position.set(...pos); m.scale.set(...scale);
    if (q) m.quaternion.copy(q); else if (o.rot) m.rotation.set(...o.rot);
    const home = this.home(anchor ?? pos, ring);
    home.add(m);
    if (!o.glow && !o.glass && o.ink !== false && inkScale) {
      const h = new THREE.Mesh(g, this.k.mat(INK, 'ink'));
      h.position.copy(m.position); h.quaternion.copy(m.quaternion); h.scale.set(...inkScale);
      home.add(h);
    }
    return m;
  }
  box(c: string, pos: V3, s: V3, o: Opt = {}) { return this.put(this.k.box, c, this.m(pos), s, o, [s[0] + 2 * W, s[1] + 2 * W, s[2] + 2 * W], undefined, pos); }
  sph(c: string, pos: V3, s: V3, o: Opt = {}) { return this.put(this.k.sph, c, this.m(pos), s, o, [s[0] + W, s[1] + W, s[2] + W], undefined, pos); }
  /** A ready-made geometry in unit space, placed and scaled like a sphere (the head, a beard shell). */
  shape(g: THREE.BufferGeometry, c: string, pos: V3, s: V3, o: Opt = {}) { return this.put(g, c, this.m(pos), s, o, o.ink === false ? undefined : [s[0] + W, s[1] + W, s[2] + W], undefined, pos); }
  /** A flat strip between two curves lying on the face (an open mouth, teeth): `top` and `bot` are point lists of equal length. */
  ribbon(c: string, top: V3[], bot: V3[], o: Opt = {}) {
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i < top.length; i++) pos.push(...this.m(top[i], top[0]), ...this.m(bot[i], top[0]));
    for (let i = 0; i < top.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = this.k.geo(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return this.put(g, c, [0, 0, 0], [1, 1, 1], { ...o, ink: false, side: THREE.DoubleSide }, undefined, undefined, top[0]);
  }
  /** A tapered rod from `a` to `b`: radius r0 at a, r1 at b. Open, partial (`arc` radians, the gap facing +x) for coats and capes. */
  rod(c: string, a0: V3, b0: V3, r0: number, r1 = r0, o: Opt & { segs?: number; open?: boolean; arc?: number; kx?: number } = {}) {
    const a = this.m(a0), b = this.m(b0, a0);
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length() || 1e-3;
    const arc = o.arc ?? Math.PI * 2, start = Math.PI / 2 + (Math.PI * 2 - arc) / 2; // the gap centred on +x (three's theta 0 is +z)
    const g = this.k.geo(new THREE.CylinderGeometry(r1, r0, 1, o.segs ?? 14, 1, o.open ?? false, start, arc));
    // Straight down, three turns about z and the gap of an open rod would face backwards: turn about x instead.
    const q = d.y / len < -0.999 ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI) : new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const rr = Math.max(r0, r1, 0.05), ink = 1 + W / rr;
    const kx = o.kx ?? 1;
    return this.put(g, c, mid, [kx, len, 1], o, o.open ? undefined : [kx + W / rr, len + 2 * W, ink], q, a0);
  }
  /** An upper and a lower limb through a joint, rounded at the ends. */
  limb(c: string, a: V3, j: V3, b: V3, r0: number, r1 = r0 * 0.88, c2 = c) {
    this.rod(c, a, j, r0, (r0 + r1) / 2); this.sph(c, j, [(r0 + r1) / 2, (r0 + r1) / 2, (r0 + r1) / 2]);
    this.rod(c2, j, b, (r0 + r1) / 2, r1); this.sph(c, a, [r0, r0, r0]);
  }
  /** A faceted skirt, poncho or cape: a cone of flat panels, each in one of `pal`'s colours (holo foil, camo). */
  facets(pal: string[], a0: V3, b0: V3, r0: number, r1: number, segs = 9, rows = 3, seed = 1, arc = Math.PI * 2) {
    const a = this.m(a0), b = this.m(b0, a0);
    const start = Math.PI / 2 + (Math.PI * 2 - arc) / 2;
    const g0 = new THREE.CylinderGeometry(r1, r0, 1, segs, rows, true, start, arc), g = this.k.geo(g0.toNonIndexed()); g0.dispose();
    g.computeVertexNormals();
    const n = g.getAttribute('position').count, col = new Float32Array(n * 3), C = new THREE.Color();
    for (let t = 0; t < n / 3; t++) {
      C.set(pal[Math.floor(Math.abs(Math.sin((t + 1) * 12.9898 * seed) * 43758.5453)) % pal.length]);
      for (let v = 0; v < 3; v++) col.set([C.r, C.g, C.b], (t * 3 + v) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    this.put(g, '#ffffff', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [1, d.length(), 1], { holo: true, side: THREE.DoubleSide }, undefined, q, a0);
    // A back-side ink shell, a touch larger, so the cape has an outline like everything else.
    const h = new THREE.Mesh(g, this.k.mat(INK, 'ink'));
    h.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); h.quaternion.copy(q);
    h.scale.set(1 + W / Math.max(r0, r1), 1, 1 + W / Math.max(r0, r1)); this.at.add(h);
  }
  /** A cable or hose along points. */
  tube(c: string, pts: V3[], r: number, o: Opt & { head?: boolean } = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...this.m(p))));
    const g = this.k.geo(new THREE.TubeGeometry(curve, 24, r, 6, false));
    // `head`: a line drawn on the face (brows, lips) goes into the head group and shrinks with the head like every other head part.
    return this.put(g, c, [0, 0, 0], [1, 1, 1], { ...o, ink: false }, undefined, undefined, o.head ? pts[0] : [0, 0, 0]);
  }
  /** A thin glowing ring lying flat (hems, collars). */
  ring(c: string, y: number, r: number, t = 0.045, at: V3 = [0, 0, 0], segs = 24) {
    const g = this.k.geo(new THREE.TorusGeometry(r, t, 4, segs));
    return this.put(g, c, this.m([at[0], y, at[2]]), [1, 1, 1], { glow: true, rot: [Math.PI / 2, 0, 0] }, undefined, undefined, [at[0], y, at[2]], r > 0.6);
  }
}

// ---------- the body ----------
type Arm = { el: V3; hand: V3 };
type BodyOpt = {
  skin: string; top: string; sleeve?: string; glove?: string; thigh: string; shin?: string; boot: string;
  bulk?: number; near?: Arm; far?: Arm; noTorso?: boolean; neck?: string; bootSize?: V3; nearArm?: string; farArm?: string; head?: boolean;
  /** How far apart the feet are (head units added each side) and how much the knees bend forward: a stance, not a mannequin. */
  spread?: number; bend?: number;
};
const HEAD_Y = 7.3, SH_Y = 5.7;
const HANG = (z: number): Arm => ({ el: [0.05, 4.4, z * 1.32], hand: [0.15, 3.25, z * 1.38] });
/** Legs, hips, torso, arms, neck and skull: rounded forms (a chest, a waist, hips) rather than boxes. Returns the hand positions for props. */
function body(r: Rig, o: BodyOpt) {
  const b = o.bulk ?? 1, shin = o.shin ?? o.thigh, sleeve = o.sleeve ?? o.top, glove = o.glove ?? o.skin, sp = o.spread ?? 0.25, bend = o.bend ?? 0.15;
  for (const z of [-1, 1]) {
    const hz = z * 0.5 * b, kz = z * (0.56 * b + sp * 0.5), az = z * (0.58 * b + sp);
    r.limb(o.thigh, [0, 3.15, hz], [0.12 + bend, 1.75, kz], [0, 0.45, az], 0.37 * b, 0.27 * b, shin);
    const bs = o.bootSize ?? [1.25, 0.5, 0.68];
    r.box(o.boot, [0.22, bs[1] / 2, az], [bs[0] * b, bs[1], bs[2] * b], { rot: [0, -z * 0.18, 0] });
    r.box(shade(o.boot, 0.6), [0.24, 0.05, az], [bs[0] * b + 0.08, 0.1, bs[2] * b + 0.06], { rot: [0, -z * 0.18, 0] });
  }
  r.sph(o.thigh, [0, 3.35, 0], [0.62 * b, 0.55, 0.95 * b]);
  if (!o.noTorso) {
    r.rod(o.top, [0, 3.55, 0], [0, 4.7, 0], 0.8 * b, 0.86 * b, { kx: 0.68 });
    r.sph(o.top, [0.02, 5.05, 0], [0.64 * b, 0.95, 1.02 * b]);
    r.rod(o.top, [0, 5.4, 0], [0, 5.95, 0], 0.95 * b, 0.78 * b, { kx: 0.62 });
  }
  for (const z of [-1, 1]) r.sph(o.top, [0, SH_Y, z * 1.02 * b], [0.42 * b, 0.4 * b, 0.42 * b]);
  const near = o.near ?? HANG(1), far = o.far ?? HANG(-1);
  for (const [arm, z] of [[far, -1], [near, 1]] as const) {
    const s: V3 = [0, SH_Y - 0.05, z * 1.15 * b];
    const metal = z === 1 ? o.nearArm : o.farArm, c = metal ?? sleeve;
    r.limb(c, s, arm.el, arm.hand, 0.27 * b, 0.21 * b);
    // A hand: palm and a thumb, not a ball.
    const hc = metal ?? glove, d = [arm.hand[0] - arm.el[0], arm.hand[1] - arm.el[1], arm.hand[2] - arm.el[2]], n = Math.hypot(d[0], d[1], d[2]) || 1;
    const tip: V3 = [arm.hand[0] + (d[0] / n) * 0.22, arm.hand[1] + (d[1] / n) * 0.22, arm.hand[2] + (d[2] / n) * 0.22];
    r.sph(hc, arm.hand, [0.24, 0.26, 0.2]); r.sph(hc, tip, [0.2, 0.22, 0.17]); r.sph(hc, [arm.hand[0] + 0.15, arm.hand[1] + 0.02, arm.hand[2] - z * 0.12], [0.1, 0.1, 0.1]);
  }
  r.rod(o.neck ?? o.skin, [0, 5.95, 0], [0, 6.6, 0], 0.34, 0.32);
  if (o.head !== false) r.shape(r.k.head, o.skin, [0, HEAD_Y, 0], HEAD_S);
  return { near: near.hand, far: far.hand };
}
// ---------- the head and face ----------
/** The skull's radii (head units) about [0, HEAD_Y, 0]. */
const HEAD_S: V3 = [0.95, 1.04, 0.9];
/** How the unit sphere becomes a head at height y (-1..1): below the middle the jaw is a little longer, narrower at the cheeks,
 *  the back of the skull tucks in towards the neck, and the front comes forward into a chin. One closed form, so nothing bulges. */
function headWarp(y: number) {
  if (y >= 0) return { ky: 1, kz: 1, front: 1, back: 1 };
  const t = -y;
  return { ky: 1.08, kz: 1 - 0.22 * t * t, front: 1 - 0.06 * t + 0.24 * t * (1 - t), back: 1 - 0.3 * t };
}
function headGeo(phiStart = 0, phiLength = Math.PI * 2, thetaStart = 0, thetaLength = Math.PI) {
  const g = new THREE.SphereGeometry(1, 32, 24, phiStart, phiLength, thetaStart, thetaLength), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = headWarp(y);
    p.setXYZ(i, x * (x > 0 ? w.front : w.back), y * w.ky, z * w.kz);
  }
  g.computeVertexNormals();
  return g;
}
/** The front of the head's surface (x) at height Y and depth Z, head units before the head shrinks: features sit exactly on it. */
function faceX(Y: number, Z: number) {
  const yd = (Y - HEAD_Y) / HEAD_S[1];
  const y = yd < 0 ? yd / headWarp(-1e-6).ky : yd, w = headWarp(y), z = Z / HEAD_S[2] / w.kz;
  return HEAD_S[0] * w.front * Math.sqrt(Math.max(0, 1 - y * y - z * z));
}
/** Points along the face from depth z0 to z1 at heights y(t) (t 0..1), `lift` in front of the skin. */
function onFace(z0: number, z1: number, y: (t: number) => number, lift: number, n = 9): V3[] {
  return Array.from({ length: n }, (_, i) => { const t = i / (n - 1), z = z0 + (z1 - z0) * t, Y = y(t); return [faceX(Y, z) + lift, Y, z] as V3; });
}
/** A shell on the head's own shape, cut along an edge: `edge(a)` is the polar angle (0 the crown, PI the chin) of the cut at angle
 *  `a` round the head (0 the face, PI the nape). `above` keeps the part over the edge (hair), else the part under it (a beard).
 *  Points past the edge are pulled onto it, so the edge is one clean line instead of a sphere poking through the skin. */
function shellGeo(edge: (a: number) => number, above: boolean) {
  const g = new THREE.SphereGeometry(1, 40, 28), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), st = Math.hypot(x, z);
    if (st < 1e-6) { if (!above && y > 0) p.setXYZ(i, 0, -1, 0); continue; }
    const th = Math.acos(Math.max(-1, Math.min(1, y))), e = edge(Math.atan2(Math.abs(z), x)), t = above ? Math.min(th, e) : Math.max(th, e);
    if (t !== th) p.setXYZ(i, (x / st) * Math.sin(t), Math.cos(t), (z / st) * Math.sin(t));
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = headWarp(y);
    p.setXYZ(i, x * (x > 0 ? w.front : w.back), y * w.ky, z * w.kz);
  }
  g.computeVertexNormals();
  return g;
}
const mixA = (f: number, b: number, a: number, k = 1) => f + (b - f) * ((1 - Math.cos(a)) / 2) ** k;
/** A beard or stubble over the jaw: under the nose at the front, up to the ears at the sides (sideburns), none at the back. */
const beardGeo = () => shellGeo((a) => (a > Math.PI * 0.62 ? Math.PI : mixA(Math.PI * 0.62, Math.PI * 0.5, Math.min(a * 1.6, Math.PI))), false);
/** Hair on the skull: a hairline high on the forehead, over the temples, down to the nape. */
const hairGeo = (front = 0.3, back = 0.66) => shellGeo((a) => mixA(Math.PI * front, Math.PI * back, a, 0.8), true);
/** A cap of hair `t` head units thick over the skull (a short cut, the base of every longer style). */
function hairShell(r: Rig, c: string, t = 0.07, front?: number, back?: number) {
  r.shape(r.k.geo(hairGeo(front, back)), c, [0, HEAD_Y, 0], [HEAD_S[0] + t, HEAD_S[1] + t, HEAD_S[2] + t]);
}
const mix = (a: string, b: string, t: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
type FaceOpt = {
  eyes?: boolean; brows?: boolean; mouth?: 'line' | 'grin' | 'none'; ears?: boolean; iris?: string;
  /** Off under a gas mask (the default when there is no mouth to draw). */
  nose?: boolean;
  /** Lip colour (painted lips); the default is a darker shade of the skin. */
  lips?: string;
  /** A beard or stubble in this colour over the jaw, `full` thick and bushy. */
  beard?: string; full?: boolean;
};
/** Eyes (white, iris, pupil, a catch light and a lash line), arched brows, a nose, a mouth and ears, all lying on the skull's surface. */
function face(r: Rig, skin: string, brow: string, o: FaceOpt = {}) {
  const EY = 7.36, EZ = 0.33;
  if (o.eyes !== false) for (const z of [-1, 1]) {
    const ez = z * EZ, sx = faceX(EY, ez), cx = sx - 0.06;
    r.sph('#f6f2ea', [cx, EY, ez], [0.09, 0.115, 0.15], { ink: false });
    r.sph(o.iris ?? '#5a3a24', [cx + 0.075, EY - 0.005, ez], [0.03, 0.085, 0.08], { ink: false });
    r.sph('#0d0a08', [cx + 0.093, EY - 0.005, ez], [0.02, 0.045, 0.042], { ink: false });
    // A catch light, so the eyes look alive and not painted on.
    r.sph('#ffffff', [cx + 0.106, EY + 0.03, ez + 0.03], [0.012, 0.024, 0.022], { glow: true });
    // Upper lash line hugging the top of the eye, a fainter crease above it.
    r.tube(shade(skin, 0.35), onFace(ez - z * 0.16, ez + z * 0.16, (t) => EY + 0.075 + 0.04 * Math.sin(Math.PI * t), 0.012, 7), 0.02, { head: true });
    r.tube(shade(skin, 0.8), onFace(ez - z * 0.12, ez + z * 0.13, (t) => EY + 0.15 + 0.03 * Math.sin(Math.PI * t), 0.004, 7), 0.012, { head: true });
  }
  if (o.brows ?? o.eyes !== false) for (const z of [-1, 1]) {
    // Arched, a little thicker on the inside, from above the inner corner out past the eye.
    r.tube(brow, onFace(z * 0.12, z * 0.52, (t) => 7.6 + 0.06 * Math.sin(Math.PI * (0.25 + 0.75 * t)) - 0.04 * t, 0.025), 0.045, { head: true });
    r.tube(brow, onFace(z * 0.12, z * 0.3, (t) => 7.61 + 0.045 * t, 0.03, 5), 0.055, { head: true });
  }
  // The nose: a bridge from between the eyes to a rounded tip, with soft wings.
  const tipY = 7.04, tipX = faceX(tipY, 0) + 0.11;
  if (o.nose ?? o.mouth !== 'none') {
  r.rod(shade(skin, 0.95), [faceX(7.36, 0) - 0.03, 7.36, 0], [tipX - 0.03, tipY + 0.04, 0], 0.055, 0.085, { ink: false, segs: 10 });
  r.sph(shade(skin, 0.95), [tipX - 0.03, tipY, 0], [0.085, 0.075, 0.095], { ink: false });
  for (const z of [-1, 1]) r.sph(shade(skin, 0.9), [faceX(tipY, z * 0.1) + 0.02, tipY - 0.01, z * 0.1], [0.05, 0.05, 0.06], { ink: false });
  }
  const lift = o.beard ? (o.full ? 0.07 : 0.035) : 0;
  if (o.beard) r.shape(r.k.geo(beardGeo()), o.beard, [0, HEAD_Y, 0], [HEAD_S[0] + lift, HEAD_S[1] + lift * 0.6, HEAD_S[2] + lift], { ink: false });
  const MY = 6.84, lip = o.lips ?? shade(skin, 0.5);
  if (o.mouth === 'grin') {
    // An open smile: a dark mouth, a row of upper teeth, lips round it, all on the skin.
    const W2 = 0.25, top = (t: number) => MY + 0.05 + 0.02 * (2 * t - 1) ** 2, bot = (t: number) => MY + 0.05 - 0.13 * Math.sin(Math.PI * t) ** 0.8;
    const teeth = (t: number) => top(t) - 0.055 * Math.sin(Math.PI * t) ** 0.6;
    r.ribbon('#3a1418', onFace(-W2, W2, top, lift + 0.006, 13), onFace(-W2, W2, bot, lift + 0.006, 13));
    r.ribbon('#f4eee4', onFace(-W2 * 0.85, W2 * 0.85, (t) => top(0.075 + 0.85 * t), lift + 0.011, 13), onFace(-W2 * 0.85, W2 * 0.85, (t) => teeth(0.075 + 0.85 * t), lift + 0.011, 13));
    r.tube(o.lips ?? shade(skin, 0.6), onFace(-W2, W2, top, lift + 0.012, 11), 0.018, { head: true });
    r.tube(o.lips ?? shade(skin, 0.72), onFace(-W2 * 0.9, W2 * 0.9, (t) => bot(0.05 + 0.9 * t) - 0.012, lift + 0.012, 11), 0.026, { head: true });
  } else if (o.mouth !== 'none') {
    // A closed mouth: a thin line, corners turned up a touch, a soft lower lip below.
    r.tube(lip, onFace(-0.22, 0.22, (t) => MY + 0.025 * (2 * t - 1) ** 2, lift + 0.01, 9), 0.018, { head: true });
    r.tube(o.lips ?? shade(skin, 0.82), onFace(-0.12, 0.12, (t) => MY - 0.055 - 0.01 * Math.sin(Math.PI * t), lift + 0.005, 7), 0.03, { head: true });
  }
  if (o.ears !== false) for (const z of [-1, 1]) r.sph(skin, [-0.05, 7.25, z * 0.9], [0.16, 0.26, 0.12]);
}
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0');
  return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

// ---------- the four hackers ----------
/** A glowing wireframe cube (holograms). */
function wireCube(r: Rig, c: V3, s: number, glow: string) {
  const h = s / 2, P = (x: number, y: number, z: number): V3 => [c[0] + x * h, c[1] + y * h, c[2] + z * h];
  for (const [a, b] of [[[-1, -1, -1], [1, -1, -1]], [[-1, 1, -1], [1, 1, -1]], [[-1, -1, 1], [1, -1, 1]], [[-1, 1, 1], [1, 1, 1]],
    [[-1, -1, -1], [-1, 1, -1]], [[1, -1, -1], [1, 1, -1]], [[-1, -1, 1], [-1, 1, 1]], [[1, -1, 1], [1, 1, 1]],
    [[-1, -1, -1], [-1, -1, 1]], [[1, -1, -1], [1, -1, 1]], [[-1, 1, -1], [-1, 1, 1]], [[1, 1, -1], [1, 1, 1]]] as [V3, V3][])
    r.rod(glow, P(...a), P(...b), 0.022, 0.022, { glow: true, segs: 4 });
  r.box(glow, c, [s * 0.98, s * 0.98, s * 0.98], { glass: true });
}
/** Wide goggles or a visor over both eyes: a dark frame and a glowing lens. */
function visor(r: Rig, frame: string, lens: string, o: { y?: number; w?: number; h?: number; split?: boolean } = {}) {
  const y = o.y ?? 7.4, w = o.w ?? 1.6, hh = o.h ?? 0.42;
  r.box(frame, [0.84, y, 0], [0.3, hh + 0.1, w]); r.box('#191b20', [0.35, y, 0], [0.9, 0.2, 2.05]);
  if (o.split) for (const z of [-1, 1]) r.box(lens, [1.0, y, z * w * 0.25], [0.04, hh * 0.75, w * 0.42], { glow: true });
  else r.box(lens, [1.0, y, 0], [0.04, hh * 0.75, w * 0.9], { glow: true });
}
function headphones(r: Rig, c: string, glow: string) {
  for (const z of [-1, 1]) { r.rod(c, [-0.05, 7.3, z * 0.88], [-0.05, 7.3, z * 1.18], 0.4, 0.38); r.ring(glow, 7.3, 0.24, 0.04, [-0.05, 0, z * 1.2]).rotation.set(0, 0, 0); }
  const band = new THREE.Mesh(r.k.geo(new THREE.TorusGeometry(1.12, 0.08, 6, 20, Math.PI)), r.k.mat(c));
  band.position.set(-0.1, 7.35, 0); band.rotation.set(0, 0, 0.05); r.place(band, [-0.1, 7.35, 0]);
}
/** The gas mask (cast.ts GasMask), one piece for every wearer: a faceplate over nose, mouth and jaw with straps to the ears, a snout
 *  filter and/or twin side canisters capped in glowing rings, and (full mask) two round glowing lenses over the eyes. Everything
 *  sits at y >= 6.6 so it shrinks with the head. */
function gasMask(r: Rig, m: GasMask) {
  const sh = m.shell, dk = shade(sh, 0.62), g = m.glow;
  r.sph(sh, [0.5, 6.95, 0], [0.6, 0.55, 0.84]);
  for (const z of [-1, 1]) r.rod(dk, [0.45, 7.05, z * 0.72], [-0.05, 7.35, z * 0.93], 0.07, 0.07, { ink: false });
  if (m.lenses) {
    r.sph(sh, [0.42, 7.32, 0], [0.62, 0.42, 0.92]);
    for (const z of [-1, 1]) {
      r.rod(dk, [0.78, 7.38, z * 0.36], [1.0, 7.38, z * 0.38], 0.22, 0.21);
      r.rod(g, [0.99, 7.38, z * 0.38], [1.03, 7.38, z * 0.38], 0.16, 0.16, { glow: true });
    }
  }
  if (m.filters !== 'twin') {
    r.rod(dk, [0.82, 6.86, 0], [1.16, 6.78, 0], 0.26, 0.22);
    r.rod(g, [1.15, 6.78, 0], [1.19, 6.78, 0], 0.17, 0.17, { glow: true });
    r.rod(dk, [1.18, 6.78, 0], [1.22, 6.78, 0], 0.08, 0.08, { ink: false });
  }
  if (m.filters !== 'snout') for (const z of [-1, 1]) {
    r.rod(dk, [0.72, 6.84, z * 0.46], [1.0, 6.68, z * 0.8], 0.19, 0.22);
    r.rod(g, [0.99, 6.68, z * 0.79], [1.03, 6.66, z * 0.84], 0.15, 0.15, { glow: true });
  }
  if (m.filters === 'twin') r.box(g, [1.01, 6.86, 0], [0.04, 0.06, 0.28], { glow: true });
  if (m.trim) r.box(m.trim, [0.98, 7.08, 0], [0.05, 0.07, 0.7], { glow: true });
}
function cipher(r: Rig, h: Hacker) {
  // One hand up, a cluster of holo-cubes spinning over it; the other forward, a wrist screen lit.
  const near: Arm = { el: [0.55, 5.05, 1.95], hand: [1.55, 6.35, 1.6] }, far: Arm = { el: [0.5, 4.45, -1.7], hand: [1.55, 4.75, -0.9] };
  body(r, { skin: h.skin, top: '#16171f', sleeve: h.top, glove: '#1a1b22', thigh: h.legs, boot: h.boots, near, far, bootSize: [1.4, 0.6, 0.72], spread: 0.45, bend: 0.2 });
  // Tech jacket: purple, a high split collar, cyan circuit traces, a black tee, a wide belt.
  r.rod(h.top, [0, 3.65, 0], [0, 5.75, 0], 0.92, 1.0, { kx: 0.72, open: true, side: THREE.DoubleSide, arc: Math.PI * 1.55 });
  r.rod(shade(h.top, 0.6), [0, 5.55, 0], [0, 5.98, 0], 1.0, 0.85, { kx: 0.72 });
  r.rod(h.top, [0, 5.85, 0], [0, 6.6, 0], 0.66, 0.82, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.3 });
  r.rod(h.glow2, [0, 5.88, 0], [0, 6.55, 0], 0.63, 0.79, { open: true, side: THREE.BackSide, arc: Math.PI * 1.3 });
  for (const z of [-1, 1]) {
    r.box(h.trim, [0.68, 4.9, z * 0.52], [0.03, 1.5, 0.04], { glow: true }); r.box(h.trim, [0.68, 5.6, z * 0.7], [0.03, 0.04, 0.36], { glow: true });
    r.box(h.trim, [0.6, 4.3, z * 0.85], [0.03, 0.5, 0.04], { glow: true }); r.box(h.trim, [0.0, 5.4, z * 1.42], [0.6, 0.05, 0.05], { glow: true });
    r.box(shade(h.top, 1.3), [0.1, 5.75, z * 1.15], [0.85, 0.3, 0.6], { rot: [z * 0.3, 0, 0] });
  }
  r.box('#2a2c36', [0, 3.7, 0], [1.25, 0.28, 2.0]); r.box('#9aa6b4', [0.64, 3.7, 0], [0.05, 0.22, 0.34]); r.box('#2a2c36', [0.4, 3.3, -0.85], [0.35, 0.6, 0.35]);
  // Leg seams in magenta, knee armour, magenta-soled sneakers.
  for (const z of [-1, 1]) {
    const L = legAt(z, 1, 0.45, 0.2);
    r.box('#2c2e3a', [L.knee[0] + 0.32, L.knee[1], L.knee[2]], [0.2, 0.55, 0.45], { rot: [0, 0, -0.2] }); r.sph(h.trim, [L.knee[0] + 0.43, L.knee[1], L.knee[2]], [0.05, 0.05, 0.05], { glow: true });
    r.box(h.glow2, [0.45, 2.4, L.knee[2] * 0.8 + z * 0.33], [0.03, 1.1, 0.04], { glow: true, rot: [0, 0, -0.1] });
    r.box(h.glow2, [0.22, 0.08, L.ankle[2]], [1.45, 0.12, 0.76], { glow: true, rot: [0, -z * 0.18, 0] });
  }
  // Forearm guards: a lit wrist screen on the far arm.
  for (const a of [near, far]) r.rod('#2a2c36', [a.el[0] * 0.45 + a.hand[0] * 0.55, a.el[1] * 0.45 + a.hand[1] * 0.55, a.el[2] * 0.45 + a.hand[2] * 0.55], a.hand, 0.27, 0.25);
  r.box(h.trim, [far.hand[0] - 0.35, far.hand[1] + 0.2, far.hand[2] - 0.1], [0.4, 0.05, 0.3], { glow: true, rot: [0, 0, -0.25] });
  face(r, h.skin, '#2a1c14', { eyes: false, mouth: 'line' });
  // Swept-up brown hair with a fringe, a wide visor, headphones.
  hairShell(r, h.hair, 0.08);
  for (const [b, t, rad] of [[[0.3, 8.0, 0.2], [0.95, 8.55, 0.45], 0.32], [[0.0, 8.15, -0.2], [0.6, 8.75, -0.35], 0.34], [[-0.35, 8.1, 0.25], [-0.2, 8.8, 0.3], 0.3], [[-0.6, 7.9, -0.3], [-1.1, 8.3, -0.4], 0.3]] as [V3, V3, number][]) r.rod(h.hair, b, t, rad, 0.03, { segs: 6 });
  visor(r, '#14151c', h.trim, { w: 1.75, h: 0.46 });
  headphones(r, '#2a2c36', h.glow2);
  // The hologram: a cloud of mint light, three wire cubes linked by threads.
  const hc: V3 = [1.45, 7.2, 2.45];
  r.sph(h.glow, hc, [0.95, 0.85, 0.95], { glass: true }); r.sph(h.glow, [hc[0] - 0.2, hc[1] - 0.25, hc[2] + 0.25], [0.6, 0.55, 0.6], { glass: true });
  wireCube(r, hc, 0.62, h.glow); wireCube(r, [hc[0] + 0.1, hc[1] - 0.55, hc[2] - 0.6], 0.42, h.glow); wireCube(r, [hc[0] - 0.15, hc[1] + 0.55, hc[2] + 0.55], 0.36, h.glow);
  r.rod(h.glow, [near.hand[0] + 0.1, near.hand[1] + 0.2, near.hand[2]], hc, 0.015, 0.015, { glow: true });
}
function relic(r: Rig, h: Hacker) {
  // Both hands on a chunky old keyboard at the waist, a cigarette in the mouth.
  const near: Arm = { el: [0.35, 4.45, 1.7], hand: [1.45, 4.35, 0.8] }, far: Arm = { el: [0.35, 4.45, -1.7], hand: [1.45, 4.35, -0.8] };
  body(r, { skin: h.skin, top: '#4a4a34', sleeve: h.top, glove: '#1c1c1e', thigh: h.legs, boot: h.boots, near, far, bootSize: [1.4, 0.8, 0.75], spread: 0.35, bend: 0.12 });
  // The long worn coat, open over an olive shirt, magenta piping on the edges, a strap across the chest.
  r.rod(h.top, [0, 1.0, 0], [0, 4.0, 0], 1.3, 1.05, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.55, segs: 18 });
  r.rod('#3a2830', [0, 1.05, 0], [0, 3.95, 0], 1.26, 1.02, { open: true, side: THREE.BackSide, arc: Math.PI * 1.55, segs: 18 });
  r.rod(h.top, [0, 3.9, 0], [0, 5.9, 0], 1.02, 1.08, { kx: 0.74, open: true, side: THREE.DoubleSide, arc: Math.PI * 1.6 });
  r.rod(h.top, [0, 5.85, 0], [0, 6.55, 0], 0.66, 0.82, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.2 });
  for (const z of [-1, 1]) {
    r.box(h.trim, [0.52, 2.6, z * 0.9], [0.03, 3.0, 0.04], { glow: true, rot: [z * 0.07, 0, 0] }); r.box(h.trim, [0.66, 5.0, z * 0.52], [0.03, 1.8, 0.04], { glow: true, rot: [z * 0.12, 0, 0] });
    r.box(shade(h.top, 1.35), [0.05, 5.8, z * 1.12], [0.9, 0.32, 0.6], { rot: [z * 0.25, 0, 0] });
  }
  r.box('#4a3020', [0.66, 4.9, 0], [0.05, 2.6, 0.22], { rot: [0.75, 0, 0] }); r.box('#2a2622', [0, 3.75, 0], [1.2, 0.26, 1.9]);
  r.box('#3a3a30', [0.45, 5.2, -0.25], [0.2, 0.4, 0.3]); r.sph(h.glow, [0.57, 5.25, -0.25], [0.05, 0.05, 0.05], { glow: true });
  // Knee pads, cyan rings round the boots.
  for (const z of [-1, 1]) { const L = legAt(z, 1, 0.35, 0.12); r.box('#3a3a3c', [L.knee[0] + 0.32, L.knee[1], L.knee[2]], [0.2, 0.55, 0.45], { rot: [0, 0, -0.15] }); r.ring(h.glow2, 0.8, 0.5, 0.05, [0.1, 0, L.ankle[2]], 14); }
  // Grey stubble over the jaw, a hard mouth, the cigarette in its corner.
  face(r, h.skin, '#9a968e', { eyes: false, mouth: 'line', beard: mix(h.skin, h.hair, 0.55), lips: '#6a4030' });
  r.rod('#f2eee4', [0.9, 6.86, 0.14], [1.45, 6.85, 0.4], 0.045); r.sph('#ff7a2a', [1.47, 6.85, 0.41], [0.06, 0.06, 0.06], { glow: true });
  // Grey hair swept back, cables plugged in at the temple and running down behind.
  hairShell(r, h.hair, 0.06, 0.28); r.sph(h.hair, [-0.55, 7.35, 0], [0.7, 0.7, 0.92]);
  for (let i = 0; i < 4; i++) r.rod(h.hair, [0.45, 8.0, -0.45 + i * 0.3], [-0.6, 8.25, -0.55 + i * 0.36], 0.16, 0.06, { segs: 5 });
  r.tube('#2ab86a', [[-0.4, 7.9, 0.75], [-1.0, 7.0, 0.95], [-0.8, 5.6, 1.05], [-0.5, 4.2, 1.15]], 0.045);
  r.tube(h.glow2, [[-0.6, 7.7, -0.7], [-1.05, 6.8, -0.9], [-0.9, 5.4, -1.05]], 0.035, { glow: true });
  r.tube('#4a8a4a', [[-0.2, 8.0, 0.5], [-0.9, 7.5, 0.4], [-1.2, 6.2, 0.55]], 0.035);
  // Code goggles: two green panes in a heavy frame, an ear unit.
  visor(r, '#2a2a2e', h.glow, { w: 1.55, h: 0.38, split: true });
  r.rod('#3a3a3e', [-0.05, 7.3, 0.88], [-0.05, 7.3, 1.12], 0.32, 0.3); r.sph(h.glow2, [-0.05, 7.3, 1.14], [0.07, 0.07, 0.07], { glow: true });
  // The keyboard: beige, scuffed, a green readout; cables spilling to the floor.
  const kb = r.sub([1.6, 4.25, 0], [0, 0, 0.25]);
  kb.box('#8a7e66', [0, 0, 0], [1.05, 0.34, 2.8]); kb.box('#2e2c28', [0.02, 0.18, -0.15], [0.75, 0.04, 2.2]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 10; j++) kb.box('#3c3a36', [-0.24 + i * 0.16, 0.22, -1.15 + j * 0.2], [0.12, 0.06, 0.15], { ink: false });
  kb.box(h.glow, [0.3, 0.2, 1.15], [0.3, 0.04, 0.4], { glow: true }); kb.box('#ff4a3a', [0.45, 0.2, -1.3], [0.08, 0.05, 0.1], { glow: true });
  r.tube('#2ab86a', [[1.6, 4.0, 1.3], [1.7, 2.6, 1.6], [1.2, 1.6, 1.4]], 0.04); r.tube(h.glow2, [[1.5, 4.0, 1.1], [1.9, 3.0, 1.2], [1.8, 2.0, 1.5]], 0.03, { glow: true });
  r.rod('#4a3020', [0.3, 5.95, 0.7], [1.5, 4.4, 1.35], 0.06); // the keyboard strap
}
function glitch(r: Rig, h: Hacker) {
  // A tablet held out low on the far side throwing a floating screen; the near hand (a cyber arm) at the hip.
  const near: Arm = { el: [0.15, 4.4, 1.5], hand: [0.4, 3.35, 1.6] }, far: Arm = { el: [0.5, 4.4, -1.6], hand: [1.5, 4.55, -1.15] };
  body(r, { skin: h.skin, top: '#15161e', sleeve: h.top, glove: '#1a1a22', thigh: h.legs, boot: h.boots, near, far, nearArm: '#8a6ad8', bulk: 0.92, bootSize: [1.35, 0.6, 0.7], spread: 0.4, bend: 0.18 });
  // Bare midriff, a black crop top, a cropped yellow jacket with magenta and cyan accents and a tall collar.
  r.rod(h.skin, [0, 3.95, 0], [0, 4.6, 0], 0.76, 0.8, { kx: 0.66 });
  r.rod(h.top, [0, 4.7, 0], [0, 5.9, 0], 1.02, 1.1, { kx: 0.74, open: true, side: THREE.DoubleSide, arc: Math.PI * 1.45 });
  r.rod(h.top, [0, 5.8, 0], [0, 6.5, 0], 0.62, 0.84, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.2 });
  r.rod(h.glow, [0, 5.82, 0], [0, 6.45, 0], 0.6, 0.81, { open: true, side: THREE.BackSide, arc: Math.PI * 1.2 });
  r.box(h.trim, [0.0, 4.72, 0], [1.4, 0.1, 1.6], { glow: true, rot: [0, 0, 0] });
  for (const z of [-1, 1]) { r.box(h.trim, [0.58, 5.3, z * 0.62], [0.03, 0.9, 0.05], { glow: true }); r.box('#2a2a36', [0.1, 5.4, z * 1.42], [0.5, 0.4, 0.1]); r.sph(h.glow, [0.1, 5.4, z * 1.48], [0.08, 0.08, 0.03], { glow: true }); }
  r.box(h.glow, [0.62, 5.0, 0], [0.03, 0.5, 0.25], { glow: true }); // a cyan cut-out on the crop top
  // Low-slung belts, holster, black joggers with magenta seams, knee pads, neon sneakers.
  r.box('#2a2a30', [0, 3.75, 0], [1.15, 0.22, 1.8], { rot: [0.12, 0, 0] }); r.box('#9aa6b4', [0.6, 3.7, 0], [0.05, 0.2, 0.3]);
  r.box('#2a2a30', [0.2, 3.25, 1.0], [0.4, 0.7, 0.3]);
  for (const z of [-1, 1]) {
    const L = legAt(z, 0.92, 0.4, 0.18);
    r.rod(h.legs, L.hip, L.knee, 0.42, 0.38); r.rod(h.legs, L.knee, L.ankle, 0.38, 0.3); r.sph(h.legs, L.knee, [0.38, 0.38, 0.38]);
    r.rod(h.trim, [L.ankle[0], L.ankle[1] + 0.1, L.ankle[2]], [L.ankle[0], L.ankle[1] + 0.3, L.ankle[2]], 0.32, 0.32, { glow: true });
    r.box('#2c2a38', [L.knee[0] + 0.32, L.knee[1], L.knee[2]], [0.2, 0.55, 0.42], { rot: [0, 0, -0.18] });
    r.box(h.trim, [0.42, 2.5, L.knee[2] * 0.85 + z * 0.3], [0.03, 1.0, 0.04], { glow: true, rot: [0, 0, -0.1] });
    r.box(h.glow, [0.22, 0.08, L.ankle[2]], [1.4, 0.12, 0.72], { glow: true, rot: [0, -z * 0.18, 0] }); r.box(h.trim, [0.6, 0.45, L.ankle[2]], [0.3, 0.15, 0.6], { glow: true, rot: [0, -z * 0.18, 0] });
  }
  // The cyber arm: purple plates with glowing joints.
  for (const p of [near.el, near.hand]) r.ring(h.trim, p[1], 0.26, 0.04, [p[0], 0, p[2]], 14);
  face(r, h.skin, '#3a1a3a', { eyes: false, mouth: 'line' });
  r.box('#c0406a', [0.92, 6.84, 0], [0.04, 0.07, 0.3], { ink: false });
  // Side-cut mohawk: shaved sides, a purple crest swept back, a cyan visor.
  r.sph(shade(h.skin, 0.8), [-0.3, 7.55, 0], [0.8, 0.85, 0.96]);
  r.sph(h.hair, [-0.1, 7.95, 0], [0.92, 0.5, 0.55]);
  for (const [b, t, rad] of [[[0.6, 8.05, 0], [1.2, 8.55, -0.2], 0.3], [[0.2, 8.3, 0], [0.5, 9.1, 0.1], 0.32], [[-0.3, 8.3, 0], [-0.5, 9.0, 0], 0.32], [[-0.75, 8.0, 0], [-1.4, 8.3, 0], 0.3], [[0.6, 7.9, -0.3], [1.0, 7.4, -0.8], 0.22]] as [V3, V3, number][]) r.rod(h.hair, b, t, rad, 0.03, { segs: 6 });
  r.rod(shade(h.hair, 1.3), [0.2, 8.4, 0.05], [0.45, 8.95, 0.12], 0.12, 0.02, { segs: 5 });
  visor(r, '#1a2a36', h.glow, { w: 1.7, h: 0.34 });
  for (const z of [-1, 1]) r.sph(h.trim, [-0.05, 7.1, z * 0.92], [0.06, 0.08, 0.06], { glow: true });
  // The tablet and the screen it throws.
  const t = r.sub([1.75, 4.65, -1.0], [0.35, 0, -0.25]);
  t.box('#262a36', [0, 0, 0], [1.0, 0.1, 1.45]); t.box(h.glow, [0, 0.06, 0], [0.85, 0.02, 1.25], { glow: true }); t.box(h.trim, [0.48, 0, 0], [0.02, 0.06, 1.1], { glow: true });
  const sc = r.sub([1.95, 5.75, -1.25], [0, 0.35, 0.1]);
  sc.box(h.glow, [0, 0, 0], [0.02, 0.85, 1.15], { glass: true });
  for (let i = 0; i < 4; i++) sc.box(h.glow, [0.02, 0.28 - i * 0.18, -0.1 + (i % 2) * 0.15], [0.01, 0.06, 0.7 - (i % 2) * 0.2], { glow: true });
  r.tube('#2a2c36', [[far.hand[0], far.hand[1] - 0.1, far.hand[2]], [1.2, 3.8, -1.3], [0.5, 3.6, -1.0]], 0.035);
}
function static_(r: Rig, h: Hacker) {
  // A radio held up in the far hand, the near hand on the scanner at the hip.
  const near: Arm = { el: [0.3, 4.4, 1.65], hand: [0.9, 3.75, 1.75] }, far: Arm = { el: [0.6, 4.65, -1.55], hand: [1.55, 5.2, -0.85] };
  // Antennas off the back, a pack.
  r.box('#2a2c30', [-0.95, 4.9, 0], [0.7, 1.9, 1.5]);
  for (const [b, t] of [[[-1.0, 5.8, 0.55], [-1.5, 8.6, 1.1]], [[-1.1, 5.8, 0.2], [-1.35, 9.2, 0.35]], [[-1.1, 5.8, -0.3], [-1.6, 8.3, -0.8]], [[-1.0, 5.8, -0.6], [-1.2, 7.8, -1.5]]] as [V3, V3][]) { r.rod('#2a2c30', b, t, 0.05, 0.03); r.sph('#3a3c42', t, [0.08, 0.08, 0.08]); }
  r.sph(h.glow2, [-1.35, 9.25, 0.35], [0.06, 0.06, 0.06], { glow: true });
  body(r, { skin: h.skin, top: '#1a1b20', sleeve: h.top, glove: '#1a1b20', thigh: h.legs, boot: h.boots, near, far, bulk: 1.05, bootSize: [1.45, 0.95, 0.78], spread: 0.35, bend: 0.12 });
  // The lime jacket, hip-long and loose, pink glyphs and patches, a hood behind, cuffs.
  r.rod(h.top, [0, 2.9, 0], [0, 5.9, 0], 1.15, 1.05, { kx: 0.8, open: true, side: THREE.DoubleSide, arc: Math.PI * 1.84 });
  r.rod(shade(h.top, 0.55), [0, 2.95, 0], [0, 5.85, 0], 1.12, 1.02, { kx: 0.8, open: true, side: THREE.BackSide, arc: Math.PI * 1.84 });
  r.rod(h.top, [0, 5.8, 0], [0, 6.45, 0], 0.7, 0.82, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.3 });
  r.sph(h.top, [-0.6, 6.3, 0], [0.75, 0.6, 1.0]);
  const glyphs: [number, number, number, number][] = [[5.2, 0.62, 0.2, 0.25], [4.6, 0.65, 0.15, 0.35], [3.9, 0.7, 0.25, 0.2], [3.4, -0.72, 0.2, 0.3], [4.9, -0.6, 0.3, 0.2], [5.5, 1.25, 0.15, 0.2], [4.3, -1.2, 0.2, 0.15]];
  for (const [y, z, a, b] of glyphs) r.box(Math.abs(z) > 1 ? h.trim : (y > 4.5 ? h.trim : '#e8442a'), [0.8 - Math.abs(z) * 0.18, y, z], [0.03, a, b], { ink: false, rot: [z * 0.25, 0, 0] });
  r.box(h.glow, [0.68, 5.5, -0.55], [0.03, 0.25, 0.25], { glow: true }); r.box('#1a1b20', [0.8, 4.4, 0], [0.05, 2.8, 0.3]);
  for (const a of [near, far]) r.rod(shade(h.top, 0.75), [a.el[0] * 0.2 + a.hand[0] * 0.8, a.el[1] * 0.2 + a.hand[1] * 0.8, a.el[2] * 0.2 + a.hand[2] * 0.8], [a.el[0] * 0.08 + a.hand[0] * 0.92, a.el[1] * 0.08 + a.hand[1] * 0.92, a.el[2] * 0.08 + a.hand[2] * 0.92], 0.29, 0.29);
  // Strap across the chest, a utility belt, knee pads, laced combat boots.
  r.box('#2a2622', [0.72, 4.75, 0], [0.06, 2.6, 0.2], { rot: [-0.7, 0, 0] }); r.box('#2a2622', [0, 3.6, 0], [1.25, 0.26, 2.0]);
  for (const z of [-1, 1]) { const L = legAt(z, 1.05, 0.35, 0.12); r.sph('#2e3036', [L.knee[0] + 0.22, L.knee[1], L.knee[2]], [0.3, 0.34, 0.32]); r.rod(h.boots, [L.ankle[0], 0.5, L.ankle[2]], [L.ankle[0] + 0.05, 1.3, L.ankle[2]], 0.36, 0.33); }
  // The screen helmet: a dark shell, a black glass face with green code rain, ear units, a short antenna.
  r.rod('#1a1b20', [0, 5.95, 0], [0, 6.7, 0], 0.42, 0.4);
  r.sph('#2e3036', [-0.05, 7.4, 0], [1.08, 1.12, 1.04]); r.box(shade('#2e3036', 1.3), [0.1, 8.35, 0], [1.2, 0.12, 0.3]);
  r.sph('#08090c', [0.42, 7.25, 0], [0.72, 0.92, 0.88]);
  for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) if ((i * 3 + j * 5) % 4 !== 0) r.box(j === 0 && i % 2 ? '#b8ffd0' : h.glow, [1.12, 7.75 - j * 0.28 - (i % 3) * 0.06, -0.54 + i * 0.18], [0.02, 0.16, 0.06], { glow: true });
  for (const z of [-1, 1]) { r.rod('#3a3c42', [-0.05, 7.3, z * 0.95], [-0.05, 7.3, z * 1.2], 0.38, 0.36); r.ring(h.glow2, 7.3, 0.22, 0.04, [-0.05, 0, z * 1.22]).rotation.set(0, 0, 0); }
  r.rod('#2a2c30', [-0.4, 8.2, 0.6], [-0.6, 9.0, 0.7], 0.035);
  // The dish and scanner on the near hip, cabled up.
  const ds = r.sub([0.55, 3.0, 2.0], [0, 0, 0]);
  ds.box('#8a929c', [0, 0, 0], [0.5, 0.9, 0.75]); ds.box(h.glow, [0.26, 0.1, 0], [0.02, 0.4, 0.5], { glow: true }); ds.sph('#ff9a2a', [0.26, -0.3, 0.2], [0.06, 0.06, 0.06], { glow: true });
  const dish = r.sub([0.6, 3.3, 2.75], [0, 0, -1.2]); dish.rod('#c6ccd3', [0, 0, 0], [0, 0.3, 0], 0.08, 0.72, { segs: 18 }); dish.rod('#e0662f', [0, 0.05, 0], [0, 0.55, 0], 0.03);
  r.tube('#e0662f', [[0.6, 3.5, 1.9], [0.9, 4.2, 1.6], [0.6, 5.0, 1.2]], 0.035); r.tube(h.glow2, [[0.4, 2.7, 1.9], [0.2, 2.4, 1.5], [0.4, 3.3, 1.1]], 0.03, { glow: true });
  // The radio: a box with dials, a whip antenna.
  const rd = r.sub([1.7, 5.35, -0.75], [0, 0, 0.15]);
  rd.box('#5a6068', [0, 0, 0], [0.45, 0.8, 0.6]); rd.box(h.glow, [0.23, 0.15, 0], [0.02, 0.25, 0.4], { glow: true });
  for (const z of [-0.15, 0.15]) rd.rod('#2a2c30', [0.22, -0.2, z], [0.32, -0.2, z], 0.07);
  rd.rod('#2a2c30', [0, 0.4, 0.2], [-0.1, 1.4, 0.25], 0.03);
}
/** Where body() puts a knee and an ankle for a stance, so costumes can follow the legs. */
function legAt(z: number, b: number, sp: number, bend: number) {
  return { hip: [0, 3.15, z * 0.5 * b] as V3, knee: [0.12 + bend, 1.75, z * (0.56 * b + sp * 0.5)] as V3, ankle: [0, 0.45, z * (0.58 * b + sp)] as V3 };
}
function tinker(r: Rig, h: Hacker) {
  // Hunched over the keyboard, knees bent in a wide stance, mid-laugh.
  const near: Arm = { el: [0.3, 4.35, 1.75], hand: [1.5, 4.25, 0.75] }, far: Arm = { el: [0.3, 4.35, -1.75], hand: [1.5, 4.25, -0.75] };
  const sp = 0.85, bend = 0.55;
  // The rig on the back: a crate, boxes and dials, a dish and two antennas, cables round to the keyboard.
  r.box('#7a5a3a', [-1.05, 4.85, 0], [0.95, 2.5, 1.95]); r.box('#5a4028', [-1.06, 6.05, 0], [1.0, 0.12, 2.0]);
  r.box('#8f969e', [-1.5, 4.2, 0.85], [0.5, 0.9, 0.55]); r.box('#5e6670', [-1.55, 5.4, -0.8], [0.55, 0.8, 0.6]); r.box('#4a5058', [-1.6, 5.6, 0.55], [0.45, 0.6, 0.5]);
  r.box('#2f8f8a', [-1.55, 3.85, -0.55], [0.4, 0.45, 0.5]); r.rod('#c6ccd3', [-1.75, 5.6, 0.55], [-1.85, 5.6, 0.55], 0.15, 0.15);
  for (const [p, c] of [[[-1.2, 4.3, 1.15], '#ff4a3a'], [[-1.25, 5.5, -1.12], h.glow], [[-1.83, 5.75, 0.4], h.glow], [[-1.78, 4.4, 1.0], h.glow2], [[-1.77, 3.9, -0.4], '#ff4a3a']] as [V3, string][]) r.sph(c, p, [0.08, 0.08, 0.08], { glow: true });
  r.rod('#59606a', [-1.2, 6.1, -0.6], [-1.3, 9.0, -0.65], 0.045); r.sph('#ff4a3a', [-1.3, 9.05, -0.65], [0.07, 0.07, 0.07], { glow: true });
  r.rod('#59606a', [-1.4, 6.1, -0.2], [-1.6, 7.6, -0.35], 0.035); r.sph(h.glow, [-1.6, 7.65, -0.35], [0.06, 0.06, 0.06], { glow: true });
  r.rod('#59606a', [-1.1, 6.1, 0.2], [-1.45, 8.1, 0.45], 0.05);
  const dish = r.sub([-1.5, 8.25, 0.5], [0.5, 0, 0.7]);
  dish.rod('#c6ccd3', [0, 0, 0], [0, 0.32, 0], 0.08, 0.72, { segs: 18 }); dish.rod('#59606a', [0, 0.1, 0], [0, 0.65, 0], 0.03);
  r.tube('#c8303a', [[-1.3, 3.9, 0.9], [-0.6, 2.9, 1.7], [0.9, 3.4, 1.6], [1.6, 4.05, 0.9]], 0.05);
  r.tube('#2a2d3a', [[-1.4, 3.8, -0.9], [-0.6, 3.0, -1.6], [1.0, 3.5, -1.4], [1.6, 4.05, -0.9]], 0.05);
  r.tube('#3a6ad0', [[-1.6, 4.0, 0.7], [-1.9, 3.0, 0.9], [-1.5, 2.4, 1.2]], 0.04);
  body(r, { skin: h.skin, top: h.top, sleeve: h.top, glove: '#2a2622', thigh: h.legs, boot: h.boots, near, far, bulk: 1.05, bootSize: [1.35, 0.6, 0.72], spread: sp, bend });
  // Baggy jumpsuit legs over the stance: wide thighs, teal shin panels, rust knee pads, rolled cuffs over the boots.
  for (const z of [-1, 1]) {
    const L = legAt(z, 1.05, sp, bend);
    r.rod(h.legs, L.hip, L.knee, 0.5, 0.46); r.sph(h.legs, L.knee, [0.46, 0.46, 0.46]); r.rod(h.legs, L.knee, L.ankle, 0.46, 0.42);
    const mid: V3 = [(L.knee[0] + L.ankle[0]) / 2, (L.knee[1] + L.ankle[1]) / 2, (L.knee[2] + L.ankle[2]) / 2];
    r.rod(h.trim, [mid[0], mid[1] + 0.3, mid[2]], [L.ankle[0], L.ankle[1] + 0.35, L.ankle[2]], 0.52, 0.5);
    r.box('#b9653a', [L.knee[0] + 0.38, L.knee[1], L.knee[2]], [0.2, 0.62, 0.55], { rot: [0, 0, -0.25] });
    r.rod('#4a3020', [L.ankle[0], L.ankle[1] + 0.05, L.ankle[2]], [L.ankle[0], L.ankle[1] + 0.3, L.ankle[2]], 0.47, 0.47);
    r.box('#3a2a1e', [0.2, 0.55, L.ankle[2]], [0.9, 0.12, 0.76]);
  }
  // Jumpsuit panels: teal yoke and cuffs, a zip, a belt with pouches, straps over the shoulders, a patch.
  for (const z of [-1, 1]) {
    r.box(h.trim, [0.05, 5.55, z * 0.95], [1.2, 0.5, 0.55]); r.box('#5a3a24', [0.25, 4.9, z * 0.62], [1.2, 2.2, 0.22]);
    const a = z === 1 ? near : far, cuff: V3 = [a.el[0] * 0.4 + a.hand[0] * 0.6, a.el[1] * 0.4 + a.hand[1] * 0.6, a.el[2] * 0.4 + a.hand[2] * 0.6];
    r.rod(h.trim, cuff, a.hand, 0.25, 0.24);
  }
  r.box('#c8cdd2', [0.6, 4.7, 0.15], [0.03, 1.6, 0.05], { ink: false }); r.box('#c8303a', [0.55, 5.1, 0.7], [0.04, 0.3, 0.35]);
  r.box('#5a3a24', [0, 3.72, 0], [1.25, 0.28, 2.05]); r.box('#c6ccd3', [0.64, 3.72, 0], [0.05, 0.22, 0.3]);
  r.box('#7a5a3a', [0.55, 3.45, 0.85], [0.4, 0.55, 0.45]); r.box('#7a5a3a', [0.5, 3.45, -0.9], [0.4, 0.55, 0.45]);
  face(r, h.skin, '#6a3a1e', { eyes: false, mouth: 'grin' });
  for (const z of [-1, 1]) r.sph('#6a3a1e', [-0.15, 7.0, z * 0.82], [0.3, 0.38, 0.25]);
  for (let i = 0; i < 4; i++) r.rod('#6a3a1e', [0.5, 7.95, -0.6 + i * 0.4], [0.75, 7.6, -0.75 + i * 0.5], 0.14, 0.04, { segs: 5 });
  // Ribbed beanie, a folded brim, and a wide goggle visor glowing green.
  r.sph(h.hair, [-0.06, 7.85, 0], [1.05, 0.9, 1.03]); r.rod(shade(h.hair, 0.82), [-0.02, 7.55, 0], [-0.02, 7.95, 0], 1.07, 1.05);
  for (let i = -3; i <= 3; i++) r.box(shade(h.hair, 0.86), [0.78, 8.3, i * 0.24], [0.04, 0.55, 0.04], { ink: false, rot: [0, 0, -0.5] });
  r.box('#191b20', [0.35, 7.38, 0], [0.9, 0.22, 2.05]);
  r.box('#2c3038', [0.86, 7.4, 0], [0.3, 0.5, 1.6]); r.box(h.glow, [1.02, 7.42, 0], [0.04, 0.34, 1.4], { glow: true }); r.box('#ffffff', [1.04, 7.52, 0.35], [0.02, 0.06, 0.35], { glow: true });
  // The keyboard on its strap, held low in both hands.
  const kb = r.sub([1.55, 4.15, 0], [0, 0, 0.3]);
  kb.box('#9aa0a8', [0, 0, 0], [1.0, 0.28, 2.7]); kb.box('#3a3f46', [0.02, 0.15, 0], [0.72, 0.04, 2.35]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 10; j++) kb.box('#d7dbe0', [-0.24 + i * 0.16, 0.19, -1.05 + j * 0.21], [0.11, 0.05, 0.15], { ink: false });
  kb.box(h.glow, [0.4, 0.17, 0.9], [0.1, 0.05, 0.35], { glow: true }); kb.box('#ff4a3a', [0.4, 0.17, -0.95], [0.1, 0.05, 0.12], { glow: true });
  r.rod('#5a3a24', [0.3, 5.95, 0.7], [1.45, 4.3, 1.3], 0.06); r.rod('#5a3a24', [0.3, 5.95, -0.7], [1.45, 4.3, -1.3], 0.06);
}
function oracle(r: Rig, h: Hacker) {
  // The laptop open on the near hand, the chrome arm hanging on the far side.
  const near: Arm = { el: [0.35, 4.55, 1.6], hand: [1.35, 5.0, 1.15] }, far: Arm = { el: [0.05, 4.4, -1.45], hand: [0.2, 3.2, -1.55] };
  body(r, { skin: h.skin, top: h.top, sleeve: h.top, glove: '#1a1f27', thigh: h.legs, boot: h.boots, near, far, farArm: '#b8c2cc', bootSize: [1.2, 0.7, 0.6], spread: 0.3, bend: 0.1 });
  // Fitted leggings with knee armour and cyan seams; tall boots.
  for (const z of [-1, 1]) {
    const L = legAt(z, 1, 0.3, 0.1);
    r.box('#2b3644', [L.knee[0] + 0.3, L.knee[1], L.knee[2]], [0.2, 0.55, 0.42], { rot: [0, 0, -0.1] });
    r.rod(h.boots, [L.ankle[0], 0.4, L.ankle[2]], [L.ankle[0] + 0.05, 1.3, L.ankle[2]], 0.34, 0.32); r.box(h.trim, [0.32, 1.0, L.ankle[2] - z * 0.05], [0.03, 0.5, 0.04], { glow: true });
  }
  // The long coat: two panels open down the front so the legs show, a fitted bodice, a cyan lining, seams and hem.
  r.rod(h.top, [0, 3.9, 0], [0, 1.15, 0], 0.98, 1.22, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.2, segs: 18 });
  r.rod('#0f6f80', [0, 3.85, 0], [0, 1.2, 0], 0.95, 1.18, { open: true, side: THREE.BackSide, arc: Math.PI * 1.2, segs: 18 });
  r.rod(h.top, [0, 3.6, 0], [0, 5.95, 0], 0.84, 0.92, { kx: 0.68 });
  r.rod(h.top, [0, 5.9, 0], [0, 6.7, 0], 0.62, 0.8, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.25 });
  r.rod(h.trim, [0, 5.95, 0], [0, 6.65, 0], 0.6, 0.77, { open: true, side: THREE.BackSide, arc: Math.PI * 1.25 });
  for (const z of [-1, 1]) {
    r.box(h.trim, [0.6, 4.75, z * 0.32], [0.04, 1.9, 0.05], { glow: true, rot: [z * 0.12, 0, 0] });
    r.box(h.trim, [0.58, 2.5, z * 0.78], [0.04, 2.6, 0.05], { glow: true, rot: [z * 0.09, 0, 0] });
    r.box(shade(h.top, 1.4), [0.2, 5.75, z * 1.05], [0.9, 0.35, 0.5], { rot: [z * 0.25, 0, 0] });
  }
  r.box('#0d1118', [0.6, 4.4, 0], [0.04, 1.4, 0.45]); r.box('#2b3644', [0, 3.75, 0], [1.2, 0.22, 1.85]); r.box('#9aa6b4', [0.62, 3.75, 0], [0.05, 0.2, 0.3]);
  r.box('#2b3644', [0.3, 3.3, 0.85], [0.4, 0.55, 0.3]);
  // Chrome arm: a shoulder cap, joints and glowing rings, three fingers.
  r.sph('#5a6470', [0, SH_Y, -1.2], [0.46, 0.43, 0.46]); r.sph(h.trim, [0.35, SH_Y, -1.35], [0.08, 0.08, 0.08], { glow: true });
  for (const [p, rr] of [[far.el, 0.3], [far.hand, 0.27]] as [V3, number][]) r.ring(h.glow, p[1], rr, 0.04, [p[0], 0, p[2]], 16);
  for (const dz of [-0.1, 0, 0.1]) r.rod('#b8c2cc', [far.hand[0] + 0.1, far.hand[1] - 0.1, far.hand[2] + dz], [far.hand[0] + 0.3, far.hand[1] - 0.5, far.hand[2] + dz * 1.4], 0.05);
  face(r, h.skin, '#120c08', { mouth: 'line', lips: '#8a3a3a' });
  // Short dreads tied back from the crown, thin, with cyan beads.
  hairShell(r, h.hair, 0.06); r.sph(h.hair, [-0.4, 8.3, 0], [0.4, 0.36, 0.42]);
  for (let i = 0; i < 14; i++) {
    const a = (-0.95 + (i / 13) * 1.9) * Math.PI * 0.5, z = Math.sin(a) * 0.95, x = -Math.cos(a) * 0.7 - 0.1, top: V3 = [x + 0.05, 7.95, z * 0.9];
    const end: V3 = [x - 0.25 + (i % 2) * 0.15, 6.75 + (i % 3) * 0.2, z * 1.2];
    r.rod(h.hair, top, end, 0.075, 0.06, { segs: 5 });
    r.rod(h.glow, [end[0] + (top[0] - end[0]) * 0.3, end[1] + (top[1] - end[1]) * 0.3, end[2] + (top[2] - end[2]) * 0.3], [end[0] + (top[0] - end[0]) * 0.38, end[1] + (top[1] - end[1]) * 0.38, end[2] + (top[2] - end[2]) * 0.38], 0.09, 0.09, { glow: true, segs: 6 });
  }
  for (let i = 0; i < 5; i++) r.rod(h.hair, [0.3, 8.0, -0.65 + i * 0.32], [0.65, 8.35, -0.8 + i * 0.4], 0.075, 0.06, { segs: 5 });
  // Eyepiece over the near eye, a band to the ear.
  r.rod('#c4ccd6', [0.78, 7.4, 0.34], [0.98, 7.4, 0.34], 0.27, 0.27); r.rod(h.glow, [0.97, 7.4, 0.34], [1.01, 7.4, 0.34], 0.2, 0.2, { glow: true });
  r.box('#c4ccd6', [0.35, 7.4, 0.86], [0.8, 0.1, 0.08]); r.box(h.glow, [0.05, 7.5, 0.93], [0.25, 0.05, 0.04], { glow: true });
  // The open laptop on the near hand, its lid towards the camera.
  const lp = r.sub([1.6, 5.08, 0.75], [0, 0.35, 0.1]);
  lp.box('#aeb6c0', [0, 0, 0], [1.05, 0.08, 1.55]); lp.box('#aeb6c0', [-0.5, 0.52, 0], [0.07, 1.05, 1.55], { rot: [0, 0, -0.3] }); lp.box(h.glow, [-0.45, 0.55, 0], [0.04, 0.3, 0.3], { glow: true, rot: [0, 0, -0.3] });
}
function riot(r: Rig, h: Hacker) {
  // The near hand hangs, the far one holds the rig out to the side.
  const far: Arm = { el: [0.35, 4.6, -1.55], hand: [1.0, 4.9, -1.75] };
  r.box('#3a3f46', [-0.95, 4.9, 0], [0.7, 1.8, 1.5]); r.rod('#2a2d33', [-1.1, 5.8, 0.5], [-1.2, 8.2, 0.55], 0.04); r.sph(h.glow, [-1.2, 8.25, 0.55], [0.07, 0.07, 0.07], { glow: true });
  body(r, { skin: h.skin, top: h.top, sleeve: h.top, glove: '#1a1a1a', thigh: h.legs, shin: h.legs, boot: h.boots, far, bulk: 1.12, bootSize: [1.4, 0.75, 0.75], spread: 0.3, bend: 0.12 });
  // Puffy red jacket, open over a black tee: dark yoke, zip, quilting, acid chevrons, ribbed cuffs and hem.
  r.rod(h.top, [0, 3.65, 0], [0, 5.55, 0], 0.95, 1.05, { kx: 0.72 });
  r.box('#141518', [0.66, 4.75, 0], [0.08, 2.0, 0.62]); for (const z of [-1, 1]) r.box('#c8cdd2', [0.7, 4.7, z * 0.34], [0.02, 1.9, 0.04], { ink: false });
  r.rod(shade(h.top, 0.55), [0, 5.45, 0], [0, 5.95, 0], 1.05, 0.85, { kx: 0.72 });
  for (const y of [4.15, 4.6, 5.05]) for (const z of [-1, 1]) r.box(shade(h.top, 0.78), [0.66, y, z * 0.68], [0.03, 0.05, 0.5], { ink: false, rot: [z * 0.2, 0, 0] });
  for (const z of [-1, 1]) for (const dy of [0, 0.22]) r.box(h.trim, [0.68, 5.25 - dy, z * 0.65], [0.04, 0.09, 0.42], { glow: true, rot: [z * 0.55, 0, 0] });
  for (const z of [-1, 1]) { r.box(h.trim, [0.1, 5.35, z * 1.42], [0.5, 0.09, 0.1], { glow: true, rot: [0, 0, 0.5] }); r.box(h.trim, [0.1, 5.15, z * 1.42], [0.5, 0.09, 0.1], { glow: true, rot: [0, 0, 0.5] }); }
  r.rod('#2a1a1a', [0, 3.6, 0], [0, 3.85, 0], 1.0, 1.0, { kx: 0.72 });
  r.rod(h.top, [0, 5.9, 0], [0, 6.55, 0], 0.72, 0.88, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.45 });
  for (const a of [far.hand, [0.15, 3.25, 1.38] as V3]) r.sph('#2a1a1a', [a[0] - 0.1, a[1] + 0.35, a[2]], [0.25, 0.18, 0.25]);
  // Belt with pouches and gadgets, cargo pockets, knee and shin armour.
  r.box('#2a2622', [0, 3.5, 0], [1.25, 0.25, 2.1]); r.box('#c8cdd2', [0.65, 3.5, 0], [0.05, 0.2, 0.35]);
  for (const z of [-0.85, 0.75]) { r.box('#3a3326', [0.55, 3.2, z], [0.3, 0.5, 0.35]); }
  r.box('#2e3238', [0.6, 3.15, 0.35], [0.2, 0.45, 0.25]); r.box(h.glow, [0.71, 3.25, 0.35], [0.02, 0.15, 0.15], { glow: true });
  for (const z of [-1, 1]) {
    r.box(shade(h.legs, 0.85), [0.15, 2.4, z * 0.9], [0.6, 0.65, 0.3]);
    r.box('#5b5f66', [0.42, 1.8, z * 0.66], [0.42, 0.85, 0.66], { rot: [0, 0, -0.08] }); r.sph(h.glow, [0.65, 1.95, z * 0.66], [0.06, 0.06, 0.06], { glow: true });
    r.box('#5b5f66', [0.36, 1.0, z * 0.68], [0.3, 0.75, 0.56]); r.box(h.glow, [0.52, 0.95, z * 0.68], [0.02, 0.4, 0.05], { glow: true });
  }
  // The gas mask over the face (QA, Dec 2026; it used to hang at the throat): acid lenses and filters. Heavy brows above it.
  face(r, h.skin, '#1d1a18', { mouth: 'none', eyes: false, brows: true });
  gasMask(r, hackerMask(h)!);
  hairShell(r, shade(h.skin, 0.75), 0.02, 0.36, 0.64); hairShell(r, h.hair, 0.08, 0.3, 0.42); r.sph(h.hair, [0.2, 8.15, 0], [0.7, 0.32, 0.5]);
  for (const z of [-1, 1]) { r.rod('#3a3f46', [-0.05, 7.3, z * 0.88], [-0.05, 7.3, z * 1.2], 0.42, 0.4); r.ring(h.glow, 7.3, 0.25, 0.04, [-0.05, 0, z * 1.22]).rotation.set(0, 0, 0); }
  const band = new THREE.Mesh(r.k.geo(new THREE.TorusGeometry(1.1, 0.09, 6, 20, Math.PI)), r.k.mat('#2a2d33'));
  band.position.set(-0.05, 7.4, 0); band.rotation.set(0, Math.PI / 2, 0); r.place(band, [-0.05, 7.4, 0]);
  // The handheld rig: rugged frame, green screen, cable to the belt.
  const t = r.sub([1.2, 5.35, -1.75], [0, 0.35, -0.25]);
  t.box('#2e3238', [0, 0, 0], [0.3, 1.5, 1.0]); t.box('#4a5058', [0, 0.78, 0], [0.32, 0.12, 1.05]); t.box(h.glow, [0.16, 0.1, 0], [0.02, 1.0, 0.72], { glow: true });
  t.box(shade(h.glow, 0.5), [0.175, 0.2, 0.1], [0.01, 0.06, 0.45], { glow: true }); t.box('#ff5a3a', [0.16, -0.58, 0.28], [0.02, 0.1, 0.1], { glow: true });
  r.tube('#1a1a1a', [[1.1, 4.6, -1.7], [0.9, 3.6, -1.4], [0.6, 3.3, -0.9]], 0.04);
  // The spider drone beside you.
  const d = r.sub([1.2, 0.5, -2.3], [0, -0.6, 0]);
  d.box('#7d848c', [0, 0.25, 0], [0.8, 0.45, 0.85]); d.sph('#9aa1a9', [-0.05, 0.52, 0], [0.34, 0.22, 0.36]); d.sph(h.glow, [0.42, 0.28, 0], [0.13, 0.13, 0.13], { glow: true });
  d.rod('#2a2d33', [0, 0.6, 0.15], [-0.1, 1.3, 0.15], 0.03); d.sph(h.glow, [-0.1, 1.33, 0.15], [0.05, 0.05, 0.05], { glow: true });
  for (const [x, z] of [[0.3, 1], [0.3, -1], [-0.3, 1], [-0.3, -1]]) d.limb('#4a5058', [x * 0.9, 0.25, z * 0.35], [x * 1.6, 0.65, z * 0.85], [x * 1.9, -0.5, z * 1.05], 0.06, 0.04);
}

// ---------- the eight hunter kits ----------
/** A gun along +x in its own frame: receiver, barrel, magazine, stock, optional scope. */
function gun(r: Rig, len: number, c: string, glow: string, o: { scope?: boolean; fat?: number } = {}) {
  const f = o.fat ?? 1;
  r.box(c, [0, 0, 0], [len * 0.5, 0.32 * f, 0.22 * f]); r.rod('#0d0e12', [len * 0.25, 0.04, 0], [len * 0.75, 0.04, 0], 0.07 * f);
  r.box(c, [-len * 0.35, -0.05, 0], [len * 0.28, 0.26 * f, 0.18 * f]); r.box('#0d0e12', [0.05, -0.35 * f, 0], [0.22, 0.45 * f, 0.15]);
  r.box(glow, [0, 0.1 * f, 0.12 * f], [len * 0.3, 0.05, 0.02], { glow: true });
  if (o.scope) { r.rod('#0d0e12', [-0.15, 0.32, 0], [0.45, 0.32, 0], 0.09); r.rod(glow, [0.45, 0.32, 0], [0.48, 0.32, 0], 0.06, 0.06, { glow: true }); }
}
/** A helmet over the skull: shell, a faceplate, glowing eyes or a visor. */
function helmet(r: Rig, shell: string, glow: string, kind: 'eyes' | 'visor' | 'slit' | 'vee', mask?: GasMask) {
  // Gorget over the neck, the shell with a brow ridge and a crest, ear cups, and a rounded faceplate down over the jaw.
  r.rod(shade(shell, 0.85), [0, 5.9, 0], [0, 6.75, 0], 0.55, 0.45);
  r.sph(shell, [-0.03, 7.45, 0], [1.08, 1.1, 1.03]); r.box(shade(shell, 1.25), [0.1, 8.35, 0], [1.3, 0.14, 0.32]);
  r.box(shade(shell, 0.9), [0.78, 7.78, 0], [0.32, 0.16, 1.7]);
  for (const z of [-1, 1]) { r.rod(shade(shell, 0.8), [-0.05, 7.25, z * 0.9], [-0.05, 7.25, z * 1.12], 0.42, 0.38); r.sph(glow, [-0.05, 7.25, z * 1.13], [0.06, 0.06, 0.06], { glow: true }); }
  if (mask) gasMask(r, mask);
  else {
    r.sph(shade(shell, 0.78), [0.55, 6.95, 0], [0.55, 0.62, 0.78]);
    for (const z of [-1, 1]) r.box('#0d0e12', [1.0, 6.85, z * 0.2], [0.06, 0.25, 0.06], { ink: false });
  }
  if (kind === 'eyes') for (const z of [-1, 1]) { r.rod('#0d0e12', [0.85, 7.4, z * 0.35], [1.05, 7.4, z * 0.35], 0.2); r.sph(glow, [1.06, 7.4, z * 0.35], [0.1, 0.13, 0.13], { glow: true }); }
  if (kind === 'visor') { r.box('#0d0e12', [0.85, 7.42, 0], [0.4, 0.45, 1.5]); r.box(glow, [1.04, 7.42, 0], [0.04, 0.3, 1.3], { glow: true }); }
  if (kind === 'slit') { r.box('#0d0e12', [0.95, 7.4, 0], [0.3, 0.3, 1.25]); r.box(glow, [1.08, 7.4, 0], [0.04, 0.12, 1.05], { glow: true }); }
  if (kind === 'vee') for (const z of [-1, 1]) r.box(glow, [1.0, 7.35, z * 0.25], [0.05, 0.08, 0.45], { glow: true, rot: [z * -0.35, 0, 0] });
}
/** Armoured shins and knee caps that follow the legs of body() (same bulk, spread and bend). */
function greaves(r: Rig, c: string, b = 1, o: { sp?: number; bend?: number; line?: string; thigh?: string } = {}) {
  for (const z of [-1, 1]) {
    const L = legAt(z, b, o.sp ?? 0.25, o.bend ?? 0.15), k = L.knee, a = L.ankle;
    r.rod(c, [k[0] * 0.85 + a[0] * 0.15, k[1] * 0.85 + a[1] * 0.15, k[2] * 0.85 + a[2] * 0.15], [a[0] + 0.06, a[1] + 0.35, a[2]], 0.33 * b, 0.3 * b, { kx: 1.15 });
    r.sph(c, [k[0] + 0.15, k[1] + 0.05, k[2]], [0.3 * b, 0.34 * b, 0.32 * b]);
    if (o.line) r.box(o.line, [k[0] * 0.5 + a[0] * 0.5 + 0.38 * b, (k[1] + a[1]) / 2, (k[2] + a[2]) / 2], [0.03, 0.45, 0.06], { glow: true });
    if (o.thigh) r.rod(o.thigh, [L.hip[0] * 0.3 + k[0] * 0.7 + 0.1, L.hip[1] * 0.3 + k[1] * 0.7 + 0.35, L.hip[2] * 0.3 + k[2] * 0.7 + z * 0.05], [k[0] * 0.9 + 0.1, k[1] + 0.35, k[2]], 0.36 * b, 0.34 * b, { kx: 1.1 });
  }
}
function shoulderPad(r: Rig, c: string, bulk: number, size = 1) {
  for (const z of [-1, 1]) r.sph(c, [0, 5.75, z * 1.15 * bulk], [0.62 * size, 0.42 * size, 0.6 * size]);
}
function hunter(r: Rig, k: HunterKit, skin: string, hair: string, nemesis: boolean) {
  // Every hunter wears the gas mask on the face, lit red (cast.ts hunterMask).
  const g = k.glow, M = hunterMask(k);
  switch (k.key) {
    case 'rifle': {
      const near: Arm = { el: [0.6, 4.4, 1.4], hand: [1.3, 4.5, 0.6] }, far: Arm = { el: [0.5, 4.9, -1.35], hand: [1.2, 5.25, -0.5] };
      body(r, { skin, top: k.armor, glove: '#0d0e12', thigh: k.legs, boot: '#121317', near, far, bulk: 1.1 });
      r.rod('#34373e', [0, 3.75, 0], [0, 5.65, 0], 1.0, 1.08, { kx: 0.72 }); r.box(k.plate, [0.77, 5.0, 0], [0.05, 0.5, 0.5]); r.box(k.accent, [0.78, 5.0, 0], [0.02, 0.2, 0.2], { glow: true });
      shoulderPad(r, k.plate, 1.1);
      greaves(r, k.plate, 1.1, { thigh: '#3a3c42' }); for (const z of [-1, 1]) r.box(k.accent, [0, 5.4, z * 1.5], [0.4, 0.15, 0.08], { glow: true });
      r.box('#121317', [0, 3.75, 0], [1.3, 0.3, 2.1]); for (const z of [-0.6, 0, 0.6]) r.box('#2a2c31', [0.62, 3.6, z], [0.25, 0.45, 0.35]);
      for (const a of [near, far]) r.rod(k.plate, [a.el[0] * 0.75 + a.hand[0] * 0.25, a.el[1] * 0.75 + a.hand[1] * 0.25, a.el[2] * 0.75 + a.hand[2] * 0.25], [a.el[0] * 0.15 + a.hand[0] * 0.85, a.el[1] * 0.15 + a.hand[1] * 0.85, a.el[2] * 0.15 + a.hand[2] * 0.85], 0.27, 0.25);
      r.box(k.plate, [0.78, 5.35, 0], [0.04, 0.35, 0.7]); r.box('#3a3c42', [0.75, 4.3, 0], [0.06, 0.6, 1.4]);
      helmet(r, '#2a2c33', g, 'eyes', M); r.rod('#2a2c31', [-0.3, 7.8, 0.85], [-0.4, 9.0, 0.9], 0.04);
      gun(r.sub([1.35, 4.75, 0], [0.5, -Math.PI / 2, 0]), 2.8, '#16171b', g);
      break;
    }
    case 'heavy': {
      const near: Arm = { el: [0.6, 4.3, 1.75], hand: [1.15, 3.7, 1.7] }, far: Arm = { el: [0.3, 4.2, -1.75], hand: [0.8, 3.3, -1.75] };
      body(r, { skin, top: k.armor, glove: '#1a1b20', thigh: k.legs, boot: '#16171b', near, far, bulk: 1.45, bootSize: [1.4, 0.7, 0.8] });
      greaves(r, k.plate, 1.45, { line: k.accent, thigh: k.plate });
      r.rod(k.plate, [0, 3.6, 0], [0, 5.85, 0], 1.3, 1.45, { kx: 0.68, segs: 10 }); r.box(k.armor, [0.98, 4.9, 0], [0.05, 1.2, 1.4]); r.box(k.accent, [1.0, 4.35, 0], [0.03, 0.15, 0.5], { glow: true });
      for (const z of [-1, 1]) {
        r.box(k.plate, [0, 5.85, z * 1.65], [1.3, 0.8, 1.0], { rot: [z * 0.25, 0, 0] }); r.box(k.accent, [0.66, 5.95, z * 1.65], [0.03, 0.12, 0.6], { rot: [z * 0.25, 0, 0] });
      }
      helmet(r, '#2c2e33', g, 'slit', M); r.box(k.plate, [-0.1, 6.6, 0], [1.4, 0.5, 2.0]);
      // A riot shield on the near side, a cannon in the far hand.
      const sh = r.sub([1.55, 3.6, 1.55], [0, -0.35, 0]);
      sh.box('#26282d', [0, 0, 0], [0.28, 4.4, 2.1]); sh.box(g, [0.16, 1.3, 0], [0.04, 0.5, 1.2], { glow: true }); sh.box(k.accent, [0.16, -0.2, 0], [0.04, 0.6, 0.6]);
      const cn = r.sub([0.9, 3.1, -1.85], [0, 0, -1.25]); cn.rod('#1c1d22', [-0.6, 0, 0], [1.4, 0, 0], 0.3, 0.28); cn.ring(g, 0.6, 0.31, 0.05, [0, 0, 0]).rotation.set(0, 0, Math.PI / 2); cn.rod('#0d0e12', [1.4, 0, 0], [1.7, 0, 0], 0.2);
      break;
    }
    case 'runner': {
      const near: Arm = { el: [0.35, 4.45, 1.5], hand: [0.6, 3.4, 1.65] }, far: Arm = { el: [0.15, 4.4, -1.45], hand: [0.5, 3.3, -1.6] };
      body(r, { skin, top: k.plate, glove: '#1a1b20', thigh: k.plate, boot: k.armor, near, far, spread: 0.45, bend: 0.25 });
      greaves(r, k.armor, 1, { sp: 0.45, bend: 0.25, line: k.accent, thigh: k.armor });
      r.rod(k.armor, [0, 4.1, 0], [0, 5.7, 0], 0.9, 1.0, { kx: 0.7 }); r.box(k.accent, [0.72, 4.5, 0], [0.03, 0.9, 0.08], { glow: true });
      shoulderPad(r, k.armor, 1, 0.9);
      for (const z of [-1, 1]) {
        r.box(k.armor, [0.35, 3.9, z * 1.45], [0.35, 0.8, 0.35]);
      }
      r.sph('#ff8a2a', [-0.8, 4.6, 0.6], [0.18, 0.25, 0.18], { glow: true });
      helmet(r, k.armor, g, 'vee', M); r.box(k.accent, [0.1, 8.3, 0], [1.0, 0.08, 0.1], { glow: true });
      const d = r.sub([-0.4, 8.7, -1.75], [0, 0.6, 0.1]);
      d.box('#3a3c42', [0, 0, 0], [0.55, 0.25, 0.55]); d.sph(g, [0.3, 0, 0], [0.09, 0.09, 0.09], { glow: true });
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { d.rod('#2a2c31', [0, 0, 0], [x * 0.5, 0.1, z * 0.5], 0.04); d.rod('#55585f', [x * 0.5, 0.12, z * 0.5], [x * 0.5, 0.16, z * 0.5], 0.25, 0.25); }
      break;
    }
    case 'trench': {
      const near: Arm = { el: [0.1, 4.4, 1.5], hand: [0.35, 3.2, 1.6] }, far: Arm = { el: [0.2, 4.35, -1.45], hand: [0.55, 3.25, -1.55] };
      body(r, { skin, top: '#1d1e24', glove: '#0d0e12', thigh: k.legs, boot: '#0d0e12', near, far, nearArm: k.accent });
      r.rod(k.armor, [0, 4.2, 0], [0, 0.6, 0], 1.0, 1.5, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.5, segs: 18 });
      r.rod(k.plate, [0, 4.15, 0], [0, 0.65, 0], 0.97, 1.46, { open: true, side: THREE.BackSide, arc: Math.PI * 1.5, segs: 18 });
      r.rod(k.armor, [0, 5.7, 0], [0, 7.0, 0], 0.85, 1.15, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.35 });
      r.rod(k.plate, [0, 5.72, 0], [0, 6.95, 0], 0.82, 1.12, { open: true, side: THREE.BackSide, arc: Math.PI * 1.35 });
      r.box('#2a2c31', [0.6, 4.7, 0], [0.05, 1.5, 0.6]); r.box('#111216', [0, 3.75, 0], [1.15, 0.22, 1.8]);
      for (const p of [near.el, near.hand]) r.sph('#3a3d44', p, [0.22, 0.22, 0.22]);
      r.ring(g, near.el[1], 0.27, 0.035, [near.el[0], 0, near.el[2]], 12);
      gun(r.sub([0.8, 3.0, -1.6], [0, 0, -1.2]), 1.6, '#16171b', g);
      face(r, skin, '#14110f', { mouth: 'none' });
      hairShell(r, '#14110f', 0.07); r.sph('#14110f', [0.35, 8.05, 0.1], [0.55, 0.32, 0.7]);
      gasMask(r, M);
      r.box('#8a929c', [0.72, 7.45, 0.38], [0.3, 0.45, 0.42]); r.sph(g, [0.9, 7.42, 0.34], [0.11, 0.11, 0.11], { glow: true });
      break;
    }
    case 'handler': {
      const near: Arm = { el: [0.5, 4.4, 1.5], hand: [1.1, 3.9, 1.4] };
      body(r, { skin, top: k.armor, glove: '#16171b', thigh: k.legs, boot: '#1a1410', near, bootSize: [1.3, 0.75, 0.7] });
      shoulderPad(r, k.armor, 1, 0.95); for (const z of [-1, 1]) r.box(k.accent, [0.1, 5.95, z * 1.15], [0.9, 0.06, 0.5]);
      for (const z of [-1, 1]) r.box(k.plate, [0.58, 4.8, z * 0.4], [0.06, 2.2, 0.2], { rot: [z * 0.35, 0, 0] });
      r.box('#3a3530', [0.6, 4.4, 0], [0.25, 0.7, 1.1]); r.box(k.plate, [0, 3.75, 0], [1.2, 0.25, 1.95]); r.box(k.accent, [0.62, 3.75, 0], [0.05, 0.2, 0.3]);
      for (const z of [-1, 1]) { const L = legAt(z, 1, 0.25, 0.15); r.sph('#4a4d55', [L.knee[0] + 0.18, L.knee[1], L.knee[2]], [0.3, 0.34, 0.32]); }
      face(r, skin, '#3a2616', { mouth: 'none' });
      hairShell(r, '#3a2616', 0.06);
      gasMask(r, M);
      r.rod('#2e3138', [0.75, 7.4, 0.34], [0.98, 7.4, 0.34], 0.2); r.rod(g, [0.97, 7.4, 0.34], [1.0, 7.4, 0.34], 0.15, 0.15, { glow: true });
      for (const z of [-1, 1]) r.rod(k.accent, [-0.05, 7.3, z * 0.88], [-0.05, 7.3, z * 1.15], 0.36, 0.34);
      // The robo-dog and its leash.
      const d = r.sub([1.6, 0, 1.75], [0, -0.45, 0]);
      d.box('#1d1e23', [0, 1.55, 0], [1.6, 0.75, 0.75]); d.box(k.accent, [0.1, 1.75, 0], [1.0, 0.3, 0.8]); d.sph(g, [0.2, 1.55, 0.4], [0.1, 0.1, 0.05], { glow: true });
      d.box('#1d1e23', [1.05, 2.15, 0], [0.7, 0.5, 0.5], { rot: [0, 0, 0.2] }); d.box('#1d1e23', [1.4, 2.0, 0], [0.4, 0.25, 0.35]);
      for (const z of [-1, 1]) { d.rod('#1d1e23', [0.95, 2.4, z * 0.15], [0.85, 2.85, z * 0.2], 0.12, 0.01, { segs: 4 }); d.sph(g, [1.32, 2.2, z * 0.18], [0.06, 0.05, 0.05], { glow: true }); }
      for (const [x, z] of [[0.6, 1], [0.6, -1], [-0.6, 1], [-0.6, -1]]) d.limb('#2a2c31', [x, 1.3, z * 0.3], [x + 0.1, 0.7, z * 0.32], [x - 0.05, 0.1, z * 0.32], 0.13, 0.09, k.accent);
      d.rod('#2a2c31', [-0.8, 1.7, 0], [-1.3, 2.2, 0], 0.06, 0.03);
      r.tube(k.accent, [[1.15, 3.85, 1.4], [1.6, 3.0, 1.6], [2.1, 2.55, 1.6], [2.25, 2.2, 1.75]], 0.035);
      break;
    }
    case 'flamer': {
      const near: Arm = { el: [0.45, 4.3, 1.5], hand: [1.1, 3.9, 0.85] }, far: Arm = { el: [0.3, 4.25, -1.5], hand: [0.75, 3.75, -0.7] };
      for (const z of [-0.55, 0.55]) { r.rod('#5a5d64', [-1.0, 3.8, z], [-1.0, 6.3, z], 0.42); r.ring(k.plate, 5.6, 0.44, 0.06, [-1.0, 0, z], 12); r.sph('#3a3d44', [-1.0, 6.4, z], [0.3, 0.2, 0.3]); }
      r.tube('#2a2c31', [[-1.0, 6.4, 0.55], [-0.6, 7.0, 1.4], [0.4, 5.2, 1.6], [1.2, 3.9, 0.7]], 0.07);
      body(r, { skin, top: k.armor, glove: '#16171b', thigh: k.legs, boot: '#121317', near, far, bulk: 1.2, bootSize: [1.35, 0.7, 0.75], spread: 0.35 });
      greaves(r, k.plate, 1.2, { sp: 0.35, line: k.accent });
      r.rod(k.plate, [0, 3.85, 0], [0, 5.75, 0], 1.08, 1.18, { kx: 0.72, segs: 10 }); r.box('#55585f', [0.87, 5.1, 0], [0.05, 0.8, 1.0]);
      shoulderPad(r, '#3a3c42', 1.2);
      for (const z of [-1, 1]) { r.box(k.plate, [0.1, 4.0, z * 1.55], [0.6, 0.9, 0.5]); }
      helmet(r, '#2a2c31', g, 'visor', M);
      const fl = r.sub([1.4, 3.95, -0.3], [-0.15, 0.9, 0]);
      fl.rod('#2a2c31', [-0.9, 0, 0], [0.9, 0, 0], 0.26); fl.rod('#0d0e12', [0.9, 0, 0], [1.5, 0, 0], 0.22, 0.28);
      for (const x of [-0.2, 0.3]) fl.ring(g, x, 0.28, 0.05).rotation.set(0, 0, Math.PI / 2);
      fl.rod(g, [1.5, 0, 0], [1.56, 0, 0], 0.18, 0.18, { glow: true }); fl.box('#3a3d44', [-0.2, -0.4, 0], [0.3, 0.55, 0.2]);
      break;
    }
    case 'sniper': {
      const near: Arm = { el: [0.55, 4.6, 1.45], hand: [1.15, 4.95, 0.6] }, far: Arm = { el: [0.6, 4.3, -1.3], hand: [1.1, 4.3, -0.45] };
      body(r, { skin, top: k.armor, glove: '#2a261e', thigh: k.legs, boot: '#4a3a28', near, far });
      for (const z of [-1, 1]) { const L = legAt(z, 1, 0.25, 0.15); r.sph('#5a5a48', [L.knee[0] + 0.2, L.knee[1], L.knee[2]], [0.3, 0.34, 0.32]); }
      const camo = ['#7e1f28', '#6a1a22', '#8f2a30', '#5a161d', '#9a3a34', '#702028', '#4a1218', '#a8443a'];
      r.facets(camo, [0, 6.45, 0], [0, 5.7, 0], 0.75, 1.85, 14, 2, 3.1);
      r.facets(camo, [0, 5.72, 0], [0, 3.1, 0], 1.85, 2.05, 14, 4, 2.3, Math.PI * 1.7);
      r.ring(k.accent, 3.1, 2.05, 0.05, [0, 0, 0], 14); r.rod('#7e1f28', [0, 6.0, 0], [0, 6.7, 0], 0.95, 0.7);
      face(r, skin, '#2a1c12', { mouth: 'none' });
      gasMask(r, M);
      r.sph('#6a1a22', [-0.03, 7.65, 0], [1.05, 0.78, 1.02]); r.box('#5a161d', [0.6, 7.95, 0], [0.7, 0.12, 1.6]);
      r.box('#1a1b20', [0.8, 7.75, 0], [0.3, 0.3, 1.0]);
      for (const z of [-1, 1]) { r.rod('#1a1b20', [0.9, 7.55, z * 0.3], [1.25, 7.55, z * 0.3], 0.14); r.rod(g, [1.24, 7.55, z * 0.3], [1.28, 7.55, z * 0.3], 0.1, 0.1, { glow: true }); }
      gun(r.sub([1.35, 4.7, -0.2], [-0.3, Math.PI / 2, 0]), 3.6, '#202126', g, { scope: true });
      break;
    }
    case 'desk': {
      // No armour: a shirt with a red lanyard and the badge on it, a tablet in one hand, the other at the headset.
      const near: Arm = { el: [0.6, 4.3, 1.45], hand: [1.35, 4.35, 0.75] }, far: Arm = { el: [0.35, 5.0, -1.75], hand: [0.35, 6.95, -1.35] };
      body(r, { skin, top: k.armor, glove: skin, thigh: k.legs, boot: '#121317', near, far });
      for (const z of [-1, 1]) r.box(k.accent, [0.74, 5.35, z * 0.24], [0.03, 1.0, 0.09], { rot: [z * -0.28, 0, 0], ink: false });
      r.box('#e9e9ec', [0.8, 4.7, 0], [0.04, 0.42, 0.32]); r.box(k.accent, [0.83, 4.8, 0], [0.02, 0.1, 0.24], { ink: false });
      r.box('#111216', [0, 3.75, 0], [1.15, 0.2, 1.8]);
      r.box('#16171b', [1.55, 4.5, 0.55], [0.12, 0.75, 1.05], { rot: [0, 0, -0.5] }); r.box(g, [1.49, 4.53, 0.55], [0.04, 0.6, 0.9], { rot: [0, 0, -0.5], glow: true });
      face(r, skin, hair, { mouth: 'none' }); hairShell(r, hair, 0.07);
      r.ring(k.plate, 7.6, 1.02, 0.1, [0, 0, 0], 20); for (const z of [-1, 1]) { r.sph(k.plate, [0, 7.45, z * 1.02], [0.34, 0.4, 0.2]); r.sph(g, [0, 7.45, z * 1.2], [0.14, 0.14, 0.05], { glow: true }); }
      gasMask(r, M);
      break;
    }
    case 'blade': {
      const near: Arm = { el: [0.55, 4.3, 1.6], hand: [1.15, 3.85, 1.65] }, far: Arm = { el: [0.15, 4.4, -1.5], hand: [0.6, 3.5, -1.55] };
      body(r, { skin, top: k.armor, glove: '#0d0e12', thigh: k.legs, boot: '#0d0e12', near, far, spread: 0.6, bend: 0.35 });
      greaves(r, k.plate, 1, { sp: 0.6, bend: 0.35, line: g });
      r.rod('#2c2e35', [0, 4.1, 0], [0, 5.7, 0], 0.88, 0.98, { kx: 0.7 }); for (const y of [4.4, 4.75, 5.1]) r.box(g, [0.71, y, 0], [0.03, 0.04, 0.7], { glow: true });
      for (const z of [-1, 1]) { r.box(k.plate, [0, 5.95, z * 1.2], [1.1, 0.35, 0.75], { rot: [z * 0.4, 0, 0] }); r.box(k.plate, [0.2, 4.0, z * 1.45], [0.4, 0.7, 0.35]); }
      r.box(k.accent, [0, 3.75, 0], [1.2, 0.28, 1.9]); r.box(k.plate, [0.62, 3.75, 0], [0.05, 0.24, 0.3]);
      r.box(k.accent, [-0.6, 3.6, 1.2], [0.08, 0.9, 0.15], { rot: [0.5, 0, 0.3] }); r.box(k.accent, [-0.6, 3.5, 1.0], [0.08, 0.8, 0.15], { rot: [0.3, 0, 0.4] });
      helmet(r, '#2a2c33', g, 'vee', M); r.box(k.plate, [0.2, 8.25, 0], [1.4, 0.12, 0.15]);
      for (const dy of [0, 0.25]) r.box(k.accent, [-1.0, 7.3 - dy, 0.2], [1.0, 0.1, 0.06], { rot: [0, 0.3, -0.5 - dy] });
      // Katana in the near hand, a second sheathed at the hip.
      const kt = r.sub([1.2, 3.85, 1.7], [0, 0, -0.75]);
      kt.box('#1a1b20', [-0.3, 0, 0], [0.55, 0.13, 0.13]); kt.box(k.plate, [0.02, 0, 0], [0.06, 0.3, 0.3]); kt.box(g, [1.35, 0, 0], [2.6, 0.12, 0.04], { glow: true }); kt.box('#ffd0a0', [1.35, 0.03, 0], [2.5, 0.03, 0.05], { glow: true });
      r.rod('#1a1b20', [-0.6, 4.0, -1.2], [0.9, 2.6, -1.35], 0.08);
      break;
    }
  }
  if (nemesis) { r.ring(NEMESIS_GLOW, 4.9, 0.36, 0.06, [0, 0, -1.3], 14); r.sph(NEMESIS_GLOW, [0.85, 5.6, 0.5], [0.12, 0.12, 0.05], { glow: true }); }
}
const NEMESIS_GLOW = '#ff3b5c';

// ---------- the twelve citizens ----------
function hairCap(r: Rig, hair: string, len: number) {
  if (len === 0) { hairShell(r, shade(hair, 0.8), 0.03, 0.32, 0.62); return; }
  hairShell(r, hair, 0.08); r.sph(hair, [0.35, 8.05, 0.15], [0.55, 0.3, 0.75]);
  if (len >= 2) r.sph(hair, [-0.55, len === 3 ? 6.5 : 6.95, 0], [0.6, len === 3 ? 1.6 : 1.1, 0.95]);
}
function stripes(r: Rig, c: string, x: number, y: number, z: number, n: number) { for (let i = 0; i < n; i++) r.box(c, [x, y - i * 0.28, z], [0.03, 0.12, 0.7], { rot: [0.5, 0, 0], ink: false }); }
function citizen(r: Rig, c: Citizen, skin: string, hair: string, len: number) {
  const g = c.glow;
  switch (c.key) {
    case 'office': {
      const near: Arm = { el: [0.1, 4.4, 1.45], hand: [0.25, 3.2, 1.55] }, far: Arm = { el: [0.6, 4.5, -1.3], hand: [1.2, 5.0, -0.6] };
      body(r, { skin, top: c.top, glove: skin, thigh: c.legs, boot: c.boots, near, far });
      r.box(c.trim, [0.56, 4.9, 0], [0.04, 1.8, 0.6]); r.box(c.top, [0.58, 4.6, 0], [0.04, 1.4, 0.14]); r.box('#3a4a6a', [0.6, 4.7, 0.38], [0.04, 0.8, 0.12], { ink: false });
      for (const z of [-1, 1]) r.box(shade(c.top, 1.2), [0.56, 5.3, z * 0.42], [0.05, 0.9, 0.22], { rot: [z * 0.4, 0, 0] });
      r.box('#e8eef5', [0.6, 4.4, 0.28], [0.03, 0.35, 0.22], { ink: false });
      r.rod('#e0662f', [0.1, 6.2, -0.75], [0.1, 6.2, 0.75], 0.45, 0.45, { open: true, arc: Math.PI * 1.2, side: THREE.DoubleSide });
      for (const z of [-1, 1]) r.sph('#e0662f', [0.2, 6.05, z * 0.75], [0.25, 0.3, 0.2]);
      face(r, skin, hair, { mouth: 'line' }); hairCap(r, hair, Math.min(len, 1));
      const bc = r.sub([0.25, 2.55, 1.7]); bc.box('#3a3f48', [0, 0, 0], [1.3, 1.0, 0.35]); bc.box(g, [0.1, 0.05, 0.19], [0.5, 0.08, 0.02], { glow: true }); bc.box('#2a2d33', [0, 0.6, 0], [0.5, 0.15, 0.12]);
      r.rod('#f2efe8', [1.2, 5.1, -0.6], [1.2, 5.65, -0.6], 0.17, 0.2); r.rod('#3a7a4a', [1.2, 5.3, -0.6], [1.2, 5.45, -0.6], 0.2, 0.205, { ink: false });
      break;
    }
    case 'courier': {
      const near: Arm = { el: [0.55, 4.5, 1.45], hand: [1.3, 4.9, 0.9] };
      r.box('#e0662f', [-1.2, 5.0, 0], [1.3, 1.9, 2.0]); r.box('#2a2c31', [-0.5, 4.2, 0], [0.12, 0.3, 2.0]);
      stripes(r, '#ffd24a', -1.86, 4.7, 0.5, 3);
      body(r, { skin, top: c.top, sleeve: c.top, glove: '#2a2c31', thigh: c.legs, shin: skin, boot: c.boots, near, bootSize: [1.3, 0.55, 0.7] });
      r.box(c.trim, [0.05, 5.0, 0], [1.2, 0.5, 1.85]); r.box(c.trim, [0.05, 3.85, 0], [1.2, 0.25, 1.8]);
      for (const z of [-1, 1]) { r.box(c.trim, [0.3, 3.8, z * 1.35], [0.35, 0.3, 0.35]); r.sph('#2a2c31', [0.35, 1.75, z * 0.58], [0.3, 0.32, 0.3]); r.box('#5a4a6a', [0.1, 5.0, z * 0.6], [1.2, 2.0, 0.2]); }
      r.box('#2a2c31', [0.62, 4.5, -0.1], [0.35, 0.45, 0.8], { rot: [0.5, 0, 0] });
      face(r, skin, hair, { eyes: false, mouth: 'line' });
      r.sph(c.top, [-0.05, 7.7, 0], [1.04, 0.72, 1.02]); r.sph(c.trim, [0.0, 7.95, 0], [0.6, 0.45, 1.03]); r.box(c.top, [0.95, 7.62, 0], [0.9, 0.1, 1.2]);
      r.box('#2a2c31', [0.6, 7.38, 0], [0.55, 0.42, 1.9]); r.box(g, [0.89, 7.4, 0], [0.04, 0.28, 1.6], { glass: true });
      const ph = r.sub([1.45, 5.05, 0.75], [0, 0, -0.3]); ph.box('#16171b', [0, 0, 0], [0.12, 0.95, 0.55]); ph.box(g, [0.07, 0, 0], [0.02, 0.8, 0.45], { glow: true });
      break;
    }
    case 'medic': {
      const near: Arm = { el: [0.5, 4.4, 1.5], hand: [1.25, 4.2, 1.2] };
      r.box('#d8dde3', [-1.0, 4.9, 0], [0.8, 2.2, 1.6]); r.rod(g, [-1.35, 4.2, 0.85], [-1.35, 6.0, 0.85], 0.25, 0.25, { glass: true }); r.rod(g, [-1.35, 4.4, 0.85], [-1.35, 5.7, 0.85], 0.15, 0.15, { glow: true });
      r.tube('#e0262a', [[-1.2, 6.0, 0.6], [-0.5, 6.4, 1.4], [0.3, 4.5, 1.6]], 0.05);
      body(r, { skin, top: c.legs, glove: '#25282e', thigh: c.legs, boot: c.boots, near, bootSize: [1.3, 0.6, 0.72] });
      r.box(c.top, [0.08, 4.9, 0], [1.25, 1.6, 1.9]); r.box(c.trim, [0.72, 4.5, 0], [0.04, 0.15, 1.6]);
      r.box('#e0262a', [0.72, 5.2, 0], [0.04, 0.45, 0.14], { ink: false }); r.box('#e0262a', [0.72, 5.2, 0], [0.04, 0.14, 0.45], { ink: false });
      for (const z of [-1, 1]) { r.sph(c.top, [0, 5.75, z * 1.1], [0.6, 0.42, 0.6]); r.box(c.trim, [0.25, 5.55, z * 1.45], [0.4, 0.12, 0.3], { glow: true }); r.box(c.top, [0.35, 1.0, z * 0.6], [0.4, 1.1, 0.55]); r.box(c.trim, [0.3, 2.2, z * 0.6], [0.45, 0.5, 0.55]); }
      face(r, skin, hair, { eyes: false, mouth: 'line' });
      hairShell(r, c.top, 0.12, 0.4, 0.7); r.box(c.trim, [0.0, 8.35, 0], [1.2, 0.12, 0.25]);
      r.box('#2a2c31', [0.7, 7.45, 0], [0.5, 0.45, 1.6]); r.box(g, [0.96, 7.45, 0], [0.04, 0.32, 1.4], { glow: true });
      const inj = r.sub([1.4, 4.15, 1.15], [0, 0, -0.25]); inj.box('#e8ecf0', [0, 0, 0], [0.9, 0.35, 0.3]); inj.box('#25282e', [-0.2, -0.35, 0], [0.22, 0.5, 0.22]); inj.rod('#b8c2cc', [0.45, 0, 0], [0.95, 0, 0], 0.05, 0.02); inj.box(g, [0.1, 0.18, 0.15], [0.4, 0.05, 0.02], { glow: true });
      break;
    }
    case 'cook': {
      const near: Arm = { el: [0.15, 4.4, 1.5], hand: [0.5, 3.4, 1.6] }, far: Arm = { el: [0.55, 4.6, -1.4], hand: [1.3, 5.1, -0.9] };
      body(r, { skin, top: c.top, glove: '#3a3326', thigh: c.legs, boot: c.boots, near, far, nearArm: '#a8b0b8', bulk: 1.12, bootSize: [1.3, 1.1, 0.72] });
      r.box(c.trim, [0.62, 3.9, 0], [0.06, 3.0, 1.5]); r.box(c.trim, [0.6, 5.5, 0], [0.05, 0.9, 1.0]); r.box(shade(c.trim, 0.8), [0.66, 4.4, 0.3], [0.03, 0.5, 0.5], { ink: false });
      r.box('#e8e4dc', [0.1, 6.0, 0.7], [0.5, 0.2, 0.9], { rot: [0.6, 0, 0] }); r.box('#5a3a22', [0, 3.75, 0], [1.3, 0.22, 2.1]);
      r.rod('#e0262a', [0.5, 3.0, 1.1], [0.5, 3.6, 1.1], 0.1); r.rod('#ffd02a', [0.5, 3.0, 1.35], [0.5, 3.55, 1.35], 0.1);
      r.ring(g, near.el[1], 0.3, 0.035, [near.el[0], 0, near.el[2]], 12);
      const sp = r.sub([0.75, 3.1, 1.75], [0, 0, -0.9]); sp.rod('#3a2a1a', [-0.5, 0, 0], [0.2, 0, 0], 0.05); sp.box('#b8c2cc', [0.45, 0, 0], [0.5, 0.05, 0.35]);
      face(r, skin, hair, { mouth: 'grin' }); hairCap(r, hair, Math.min(len, 1));
      r.box('#2a2c31', [0.5, 7.5, 0.6], [0.6, 0.12, 0.5], { rot: [0, -0.3, 0] }); r.rod('#5a6470', [0.8, 7.4, 0.36], [1.0, 7.4, 0.36], 0.22); r.rod(g, [0.99, 7.4, 0.36], [1.02, 7.4, 0.36], 0.16, 0.16, { glow: true });
      const nb = r.sub([1.45, 5.45, -0.85]); nb.rod('#f4f1ea', [0, -0.35, 0], [0, 0.35, 0], 0.28, 0.4, { segs: 4 }); nb.box('#c8303a', [0.3, 0, 0], [0.02, 0.25, 0.25], { ink: false });
      for (const z of [-0.1, 0.1]) nb.rod('#c89a5a', [0, 0.2, z], [0.15, 0.9, z + 0.05], 0.025);
      r.sph('#ffffff', [1.5, 6.4, -0.85], [0.3, 0.25, 0.3], { glass: true }); r.sph('#ffffff', [1.4, 6.8, -0.75], [0.22, 0.2, 0.22], { glass: true });
      break;
    }
    case 'ripper': {
      const near: Arm = { el: [0.5, 4.9, 1.45], hand: [0.95, 6.0, 1.3] }, far: Arm = { el: [0.1, 4.4, -1.45], hand: [0.35, 3.2, -1.6] };
      body(r, { skin, top: c.top, glove: '#3a2a1a', thigh: c.legs, boot: c.boots, near, far, nearArm: '#9aa4ae' });
      r.box(c.trim, [0.6, 4.0, 0], [0.06, 3.2, 1.5]); r.sph('#e8c22a', [0.65, 4.4, 0], [0.04, 0.35, 0.35], { ink: false }); r.sph('#2a2a1a', [0.67, 4.4, 0], [0.03, 0.12, 0.12], { ink: false });
      for (const z of [-1, 1]) r.box('#4a3020', [0.55, 4.9, z * 0.45], [0.05, 2.0, 0.15]);
      r.box('#4a3020', [0, 3.6, 0], [1.25, 0.25, 2.0]);
      for (let i = 0; i < 4; i++) { r.rod(['#ff5a8a', '#5aff9a', '#5ad8ff', '#ff9a3a'][i], [0.62, 3.45, -0.75 + i * 0.22], [0.62, 2.95, -0.75 + i * 0.22], 0.05, 0.05, { glow: true }); }
      r.ring(g, near.el[1], 0.28, 0.035, [near.el[0], 0, near.el[2]], 12);
      for (const dz of [-0.12, 0, 0.12]) r.rod('#9aa4ae', [0.95, 6.1, 1.3 + dz], [1.05, 6.65, 1.3 + dz * 1.5], 0.04);
      r.box(g, [1.1, 6.6, 1.15], [0.03, 0.9, 0.03], { glow: true, rot: [0.3, 0, 0] });
      const lt = r.sub([0.4, 2.5, -1.65]); lt.rod('#5a6470', [0, -0.55, 0], [0, 0.55, 0], 0.32); lt.rod(g === '#ff3a4a' ? '#4ff0ff' : g, [0, -0.4, 0], [0, 0.4, 0], 0.27, 0.27, { glow: true }); lt.rod('#3a3f46', [0, 0.55, 0], [0, 0.8, 0], 0.15);
      face(r, skin, hair, { mouth: 'line' }); hairCap(r, '#8a8a8a', 0);
      r.box('#2a2c31', [0.3, 7.7, 0], [1.6, 0.18, 2.0]);
      for (const dz of [0.3, 0.55]) { r.rod('#5a6470', [0.85, 7.55 + (dz - 0.3), dz], [1.15, 7.55 + (dz - 0.3), dz], 0.13); r.rod('#4ff0ff', [1.14, 7.55 + (dz - 0.3), dz], [1.17, 7.55 + (dz - 0.3), dz], 0.09, 0.09, { glow: true }); }
      break;
    }
    case 'welder': {
      const near: Arm = { el: [0.5, 4.4, 1.5], hand: [1.2, 4.0, 1.1] };
      r.box('#5a6a3a', [-1.05, 4.9, 0], [0.9, 2.3, 1.7]); r.rod('#3a3f46', [-1.2, 6.0, -0.5], [-1.3, 8.6, -0.55], 0.04); r.sph('#ff9a2a', [-1.3, 8.65, -0.55], [0.07, 0.07, 0.07], { glow: true });
      r.tube('#2a2c31', [[-1.0, 4.0, 0.9], [-0.2, 3.0, 1.6], [0.9, 3.4, 1.5], [1.3, 3.9, 1.1]], 0.07);
      body(r, { skin, top: c.top, glove: '#5a3a22', thigh: c.legs, shin: '#6a5a3a', boot: c.boots, near, bulk: 1.08, bootSize: [1.35, 1.0, 0.75] });
      r.box(c.top, [0.05, 4.4, 0], [1.3, 2.4, 2.0]); r.box('#5a7a9a', [0.68, 4.8, 0.45], [0.04, 0.6, 0.5], { ink: false }); r.box('#8a4a3a', [0.68, 3.9, -0.4], [0.04, 0.5, 0.5], { ink: false });
      for (const z of [-1, 1]) { r.box('#5a3a22', [0.4, 4.9, z * 0.5], [0.8, 2.2, 0.18], { rot: [z * 0.3, 0, 0] }); r.box('#8a929c', [0.35, 1.85, z * 0.62], [0.35, 0.7, 0.6]); r.sph('#6a6a5a', [0, 5.8, z * 1.15], [0.5, 0.4, 0.5]); }
      r.box('#5a3a22', [0, 3.6, 0], [1.35, 0.25, 2.1]); r.rod('#6a3a2a', [0.2, 6.2, 0], [0.2, 6.6, 0], 0.75, 0.6);
      face(r, skin, hair, { mouth: 'line' }); hairCap(r, hair, 0); r.box('#8a3a2a', [0.0, 7.85, 0], [2.05, 0.3, 2.05]);
      const mk = r.sub([0.2, 8.35, 0], [0, 0, 0.7]); mk.box(c.trim, [0, 0, 0], [1.4, 0.35, 1.9]); mk.box('#1a1b20', [0.55, 0.1, 0], [0.3, 0.2, 1.2]);
      const tc = r.sub([1.45, 3.9, 1.05], [0, 0, -0.5]); tc.box('#5a6470', [0, 0, 0], [0.9, 0.3, 0.25]); tc.rod('#8a929c', [0.45, 0, 0], [1.1, -0.2, 0], 0.06); tc.sph('#ff9a2a', [1.15, -0.22, 0], [0.12, 0.12, 0.12], { glow: true }); tc.sph('#fff0c0', [1.18, -0.22, 0], [0.06, 0.06, 0.06], { glow: true });
      break;
    }
    case 'press': {
      const near: Arm = { el: [0.55, 4.6, 1.45], hand: [1.25, 5.2, 1.0] }, far: Arm = { el: [0.3, 6.1, -1.5], hand: [0.6, 6.9, -1.25] };
      r.box('#3a3f46', [-1.0, 4.9, 0], [0.75, 1.8, 1.5]); r.rod('#3a3f46', [-1.1, 5.8, 0.5], [-1.2, 8.0, 0.55], 0.04); r.sph(g, [-1.2, 8.05, 0.55], [0.08, 0.08, 0.08], { glow: true });
      body(r, { skin, top: c.top, glove: '#1a1b20', thigh: c.legs, boot: c.boots, near, far });
      r.box(c.trim, [0.05, 4.1, 0], [1.2, 0.25, 1.85]); for (const z of [-1, 1]) { r.box(c.trim, [0, 5.55, z * 1.0], [1.0, 0.2, 0.55]); r.sph('#3a3f46', [0.35, 1.8, z * 0.58], [0.32, 0.35, 0.32]); }
      r.box('#16171b', [0.58, 4.8, 0], [0.04, 1.5, 0.55]); r.box('#f2efe8', [0.62, 4.85, 0.55], [0.03, 0.22, 0.5], { ink: false }); r.box('#e0262a', [0.62, 4.85, -0.55], [0.03, 0.22, 0.4], { ink: false });
      face(r, skin, hair, { mouth: 'grin' }); hairCap(r, hair, Math.min(len, 1));
      for (const z of [-1, 1]) r.rod('#2a2c31', [-0.05, 7.3, z * 0.88], [-0.05, 7.3, z * 1.12], 0.36, 0.34);
      r.box('#1a1b20', [0.88, 7.4, 0], [0.06, 0.25, 1.2]); r.box(g, [0.92, 7.4, 0], [0.03, 0.16, 1.05], { glass: true });
      const cam = r.sub([0.2, 7.25, -1.45]); cam.box('#2a2c31', [0, 0, 0], [1.6, 0.8, 0.65]); cam.rod('#1a1b20', [0.8, 0, 0], [1.4, 0, 0], 0.32, 0.36); cam.rod(g, [1.4, 0, 0], [1.44, 0, 0], 0.26, 0.26, { glow: true }); cam.box('#e0262a', [-0.3, 0.45, 0], [0.12, 0.1, 0.12], { glow: true });
      const mic = r.sub([1.4, 5.4, 0.95], [0, 0, 0.3]); mic.rod('#1a1b20', [0, -0.4, 0], [0, 0.3, 0], 0.08); mic.sph('#1a1b20', [0, 0.45, 0], [0.2, 0.22, 0.2]); mic.box('#e0262a', [0, 0.05, 0], [0.22, 0.2, 0.22]);
      break;
    }
    case 'fixer': {
      const near: Arm = { el: [0.5, 4.3, 1.5], hand: [1.1, 3.8, 1.3] }, far: Arm = { el: [0.6, 4.7, -1.35], hand: [1.35, 5.2, -0.7] };
      body(r, { skin, top: '#3a2a5a', glove: skin, thigh: c.legs, boot: c.boots, near, far });
      r.rod(c.top, [0, 4.3, 0], [0, 0.55, 0], 1.05, 1.5, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.5, segs: 18 });
      r.rod(c.trim, [0, 4.25, 0], [0, 0.6, 0], 1.02, 1.46, { open: true, side: THREE.BackSide, arc: Math.PI * 1.5, segs: 18 });
      r.ring('#9a9088', 0.6, 1.5, 0.12, [0, 0, 0], 18); r.ring(g, 2.0, 1.3, 0.03, [0, 0, 0], 18);
      for (const z of [-1, 1]) { r.sph('#9a9088', [0.15, 5.9, z * 0.85], [0.6, 0.55, 0.7]); r.sph('#9a9088', [0, 6.3, z * 0.4], [0.5, 0.55, 0.5]); const w = z === 1 ? near : far; r.sph('#9a9088', [w.el[0] * 0.35 + w.hand[0] * 0.65, w.el[1] * 0.35 + w.hand[1] * 0.65, w.el[2] * 0.35 + w.hand[2] * 0.65], [0.34, 0.3, 0.34]); }
      r.box(c.trim, [0.6, 4.6, 0], [0.04, 1.6, 0.45]); r.box('#d4a83a', [0.64, 5.1, 0], [0.03, 0.05, 0.3], { ink: false });
      face(r, skin, hair, { eyes: false, mouth: 'grin' }); hairCap(r, '#2a1a3a', 1);
      r.box('#0d0e12', [0.85, 7.42, 0], [0.12, 0.28, 1.15]); r.sph('#d4a83a', [-0.05, 7.05, 0.95], [0.08, 0.08, 0.08]);
      r.rod('#d4a83a', [1.15, 3.8, 1.3], [1.35, 0.05, 1.35], 0.07); r.sph('#d4a83a', [1.15, 3.9, 1.3], [0.2, 0.2, 0.2]);
      const bk = r.sub([1.6, 5.4, -0.55], [0, 0, 0.5]); bk.box('#3a2a5a', [0, 0, 0], [0.08, 0.9, 1.2]); bk.box(g, [0.06, 0, 0], [0.02, 0.75, 1.05], { glow: true });
      break;
    }
    case 'noble': {
      const near: Arm = { el: [0.5, 4.3, 1.5], hand: [1.05, 3.8, 1.35] };
      body(r, { skin, top: c.legs, glove: c.trim, thigh: c.legs, boot: c.boots, near, nearArm: c.trim });
      r.rod(c.top, [0, 4.3, 0], [0, 1.4, 0], 1.0, 1.25, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.6, segs: 18 });
      r.rod(c.trim, [0, 1.45, 0], [0, 1.4, 0], 1.26, 1.26, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.6, segs: 18 });
      r.box(c.top, [0.08, 4.9, 0], [1.25, 1.9, 1.85]); r.box(c.trim, [0.7, 4.9, 0.2], [0.04, 1.8, 0.06]);
      for (let i = 0; i < 4; i++) r.sph(c.trim, [0.72, 5.5 - i * 0.4, -0.15], [0.06, 0.06, 0.06]);
      r.rod(c.top, [0, 5.9, 0], [0, 6.45, 0], 0.66, 0.78, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.3 }); r.ring(c.trim, 6.45, 0.78, 0.035, [0, 0, 0], 18);
      for (const z of [-1, 1]) r.box(c.trim, [0, 5.75, z * 1.1], [0.9, 0.08, 0.6]);
      face(r, skin, hair, { mouth: 'line' }); r.sph('#1a1418', [-0.12, 7.65, 0], [1.0, 0.78, 0.98]); r.sph('#e8e4dc', [-0.1, 7.75, 0.55], [0.7, 0.55, 0.5]);
      r.box(c.trim, [0.55, 7.3, 0.75], [0.35, 0.06, 0.25], { glow: true });
      r.rod(c.trim, [1.05, 3.8, 1.35], [1.25, 0.05, 1.4], 0.06); r.sph(c.trim, [1.05, 3.95, 1.35], [0.2, 0.2, 0.2]);
      const d = r.sub([-0.3, 8.6, -1.6]); d.sph(c.trim, [0, 0, 0], [0.4, 0.3, 0.35]); d.sph(g, [0.35, 0, 0], [0.1, 0.1, 0.1], { glow: true });
      for (const z of [-1, 1]) { d.box(c.trim, [-0.1, 0.25, z * 0.35], [0.5, 0.06, 0.3], { rot: [z * 0.5, 0, 0] }); d.rod(c.trim, [0, -0.2, z * 0.15], [0.1, -0.55, z * 0.25], 0.04); }
      break;
    }
    case 'busker': {
      const near: Arm = { el: [0.5, 4.5, 1.5], hand: [1.0, 4.2, 0.8] }, far: Arm = { el: [0.6, 5.0, -1.4], hand: [1.2, 5.25, -0.7] };
      body(r, { skin, top: '#3a3a3a', sleeve: skin, glove: '#2a2c31', thigh: c.legs, boot: c.boots, near, far });
      for (const z of [-1, 1]) r.box(c.top, [0.08, 4.9, z * 0.55], [1.25, 2.1, 0.7]);
      for (const [y, z, col] of [[5.3, 0.6, '#e0262a'], [4.9, 0.75, '#ffd02a'], [5.1, -0.6, '#4ff0ff']] as [number, number, string][]) r.sph(col, [0.72, y, z], [0.04, 0.1, 0.1], { ink: false });
      r.box('#5a3a22', [0.3, 5.0, 0], [0.9, 0.18, 2.0], { rot: [0.7, 0, 0] });
      const gt = r.sub([1.05, 4.55, 0.2], [-0.75, 0, 0]); gt.sph('#8a5a2a', [0, -0.3, 0], [0.25, 0.75, 0.65]); gt.sph('#8a5a2a', [0, 0.35, 0], [0.22, 0.55, 0.5]); gt.sph('#2a1a10', [0.2, 0.05, 0], [0.04, 0.2, 0.2], { ink: false });
      gt.box('#3a2a1a', [0.05, 1.6, 0], [0.12, 1.9, 0.18]); gt.box('#2a1a10', [0.05, 2.6, 0], [0.14, 0.3, 0.25]);
      r.box('#3a3f46', [0.35, 3.0, -1.5], [0.6, 0.75, 0.5]); r.sph(c.glow, [0.66, 3.05, -1.5], [0.04, 0.12, 0.12], { glow: true }); r.tube('#1a1b20', [[0.35, 3.4, -1.5], [0.8, 3.2, -0.6], [1.0, 4.0, 0.2]], 0.03);
      face(r, skin, hair, { mouth: 'line' }); hairCap(r, '#7a3ab8', 2); r.sph('#3ab87a', [-0.3, 7.2, 0.85], [0.35, 0.6, 0.2]);
      r.sph('#4a5a3a', [-0.08, 7.75, 0], [1.06, 0.85, 1.05]); r.rod(shade('#4a5a3a', 0.85), [-0.02, 7.45, 0], [-0.02, 7.75, 0], 1.07, 1.06);
      break;
    }
    case 'monk': {
      const near: Arm = { el: [0.5, 4.5, 1.5], hand: [1.05, 5.0, 1.3] }, far: Arm = { el: [0.3, 4.6, -1.45], hand: [0.9, 4.2, -1.1] };
      body(r, { skin, top: c.top, sleeve: c.top, glove: '#9aa4ae', thigh: '#5a4030', boot: c.boots, near, far, nearArm: c.top });
      r.rod(c.top, [0, 4.0, 0], [0, 0.4, 0], 1.0, 1.4, { segs: 12 }); r.rod(c.trim, [0.05, 4.0, -0.3], [0.05, 0.7, -0.6], 0.75, 1.0, { open: true, side: THREE.DoubleSide, arc: Math.PI * 0.8, segs: 10 });
      r.box(c.trim, [0.05, 4.9, -0.3], [1.22, 2.0, 0.9]); r.box('#5a3a22', [0, 3.85, 0], [1.25, 0.3, 2.0]);
      for (let i = 0; i < 12; i++) { const a = (i / 11) * Math.PI; r.sph('#6a3a1a', [0.62 * Math.sin(a) + 0.05, 6.1 - Math.sin(a) * 1.0, Math.cos(a) * 0.7], [0.09, 0.09, 0.09], { ink: false }); }
      for (let i = 0; i < 3; i++) r.box(g, [0.64, 4.2 + i * 0.45, -0.3], [0.03, 0.04, 0.6], { glow: true });
      face(r, skin, hair, { eyes: false, mouth: 'line' }); r.sph(shade(skin, 0.95), [-0.05, 7.4, 0], [0.97, 1.02, 0.92]);
      r.box('#1a1b20', [0.8, 7.42, 0], [0.25, 0.3, 1.6]); r.box(g, [0.93, 7.42, 0], [0.03, 0.12, 1.35], { glow: true });
      for (let i = 0; i < 3; i++) r.sph(g, [-0.3 + i * 0.3, 8.25 - Math.abs(i - 1) * 0.1, 0], [0.05, 0.05, 0.05], { glow: true });
      r.rod('#6a4a2a', [1.05, 0.05, 1.3], [1.05, 8.5, 1.3], 0.07); const tip = r.sub([1.05, 8.6, 1.3]); tip.box('#5a6470', [0, 0, -0.2], [0.12, 0.8, 0.1]); tip.box('#5a6470', [0, 0, 0.2], [0.12, 0.8, 0.1]); tip.box(g, [0, 0.05, 0], [0.06, 0.55, 0.12], { glow: true });
      const cs = r.sub([0.95, 2.7, -1.1]); cs.sph('#b8902a', [0, 0, 0], [0.32, 0.3, 0.32]); cs.sph(g, [0.2, 0, 0], [0.06, 0.06, 0.06], { glow: true }); cs.rod(g, [0, 0.3, 0], [0, 1.45, 0], 0.015, 0.015, { glow: true });
      break;
    }
    case 'brawler': {
      const near: Arm = { el: [0.6, 4.6, 1.75], hand: [1.1, 5.6, 1.45] }, far: Arm = { el: [0.3, 4.4, -1.75], hand: [0.8, 3.6, -1.75] };
      body(r, { skin, top: skin, sleeve: skin, glove: '#5a6470', thigh: c.legs, shin: skin, boot: c.boots, near, far, bulk: 1.35, bootSize: [1.3, 0.75, 0.75] });
      r.box(shade(skin, 0.9), [0.72, 4.75, 0], [0.04, 1.3, 0.06], { ink: false }); for (const y of [4.3, 4.75]) r.box(shade(skin, 0.88), [0.72, y, 0], [0.04, 0.04, 1.0], { ink: false });
      r.box(c.top, [0.05, 5.4, 0], [1.4, 0.9, 2.4]); for (const z of [-1, 1]) { r.sph(c.top, [0, 5.85, z * 1.5], [0.7, 0.55, 0.65]); for (const dx of [-0.25, 0.25]) r.rod('#8a929c', [dx, 6.25, z * 1.55], [dx, 6.7, z * 1.6], 0.12, 0.01, { segs: 6 }); }
      r.box(c.trim, [0.05, 3.85, 0], [1.5, 0.6, 2.4]); r.box(shade(c.trim, 1.2), [0.82, 3.85, 0], [0.05, 0.45, 0.9]);
      for (const [p, z] of [[near.hand, 1], [far.hand, -1]] as [V3, number][]) { r.box('#5a6470', [p[0], p[1], p[2]], [0.75, 0.75, 0.7]); r.box(g, [p[0] + 0.39, p[1], p[2]], [0.03, 0.4, 0.4], { glow: true }); r.rod('#3a3f46', [p[0] - 0.1, p[1] - 0.2 * z, p[2]], [near.el[0] * 0 + p[0] - 0.4, p[1] - 0.9, p[2]], 0.32); }
      for (const z of [-1, 1]) r.box('#8a929c', [0.45, 1.8, z * 0.7], [0.45, 0.7, 0.7]);
      face(r, skin, hair, { mouth: 'grin', beard: shade(hair, 0.9), full: true }); hairCap(r, hair, 0);
      break;
    }
  }
}

/** The cast models, or null for anyone who isn't in the cast (bystanders keep the plain portrait body). */
export type CastWho = { look: 'hacker'; hood?: string } | { look: 'hunter'; kit: number; skin: string; hair: string; nemesis: boolean } | { look: 'citizen'; c: Citizen; skin: string; hair: string; len: number; /** A hacker in these clothes: their own head on them. */ hood?: string };
export function buildCast(who: CastWho, hackerIndex: (c?: string) => number) {
  const kit = new Kit(), group = new THREE.Group(), slim = new THREE.Group(), r = new Rig(kit, slim);
  // Hackers and citizens are slim; the corp hunters are armoured, broad and a touch shorter.
  if (who.look === 'hunter') slim.scale.set(1.12, 0.93, 1.06); else slim.scale.z = SLIM_Z;
  group.add(slim);
  const hacker = (r: Rig, hood?: string) => {
    const h = HACKERS[hackerIndex(hood)];
    ({ cipher, tinker, oracle, riot, relic, glitch, static: static_, moth: cipher, relay: oracle } as const)[h.key](r, h); // Moth and Relay are drawn for the new look (dollhouse/crew.ts); here they borrow a build
  };
  if (who.look === 'hacker') hacker(r, who.hood);
  else if (who.look === 'citizen') {
    citizen(r, who.c, who.skin, who.hair, who.len);
    if (who.hood) { const spare = new THREE.Group(), own = new Rig(kit, spare); spare.scale.copy(slim.scale); hacker(own, who.hood); r.behead(own); }
  }
  else hunter(r, HUNTER_KITS[who.kit % HUNTER_KITS.length], who.skin, who.hair, who.nemesis);
  // The centre of the (shrunk) head in the figure's frame: the neck scaled with the build, the head offset from it by HEAD_K.
  const neck = remapY(NECK[1]), headY = neck * slim.scale.y + (remapY(HEAD_Y) - neck) * HEAD_K;
  return { group, headY, dispose: () => kit.dispose() };
}
