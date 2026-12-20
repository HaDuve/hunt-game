// The cast in 3D (owner moodboards, Dec 2026): detailed models of the four hackers and the eight corp hunter kits for the portrait
// snapshots (portraitGL.ts). Built from a small set of primitives, toon-shaded in three bands with an ink outline (inverted hull),
// neon parts unlit so they glow, props in hand. Units are head units (skull radius 1), feet at y = 0, +x where the face looks,
// +z towards the camera's side. A snapshot is drawn once per look and cached, so the mesh count costs nothing per frame.
import * as THREE from 'three';
import { HACKERS, HUNTER_KITS, Hacker, HunterKit } from './cast';

type V3 = [number, number, number];
const INK = '#07080c';
/** Outline thickness, head units. */
const W = 0.055;

/** Shared resources of one build: geometries, materials (by colour) and the toon ramp. `dispose` frees them all. */
class Kit {
  readonly box = new THREE.BoxGeometry(1, 1, 1);
  readonly sph = new THREE.SphereGeometry(1, 20, 14);
  private geos: THREE.BufferGeometry[] = [this.box, this.sph];
  private mats = new Map<string, THREE.Material>();
  readonly ramp: THREE.DataTexture;
  constructor() {
    const d = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]);
    this.ramp = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
    this.ramp.minFilter = this.ramp.magFilter = THREE.NearestFilter; this.ramp.needsUpdate = true;
  }
  geo<T extends THREE.BufferGeometry>(g: T): T { this.geos.push(g); return g; }
  mat(c: string, kind: 'toon' | 'glow' | 'ink' | 'holo' | 'glass' = 'toon', side: THREE.Side = THREE.FrontSide): THREE.Material {
    const k = `${kind}|${c}|${side}`;
    let m = this.mats.get(k);
    if (!m) {
      if (kind === 'glow') m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.25), side });
      else if (kind === 'ink') m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
      else if (kind === 'glass') m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
      else if (kind === 'holo') m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: this.ramp, side });
      else m = new THREE.MeshToonMaterial({ color: c, gradientMap: this.ramp, side });
      this.mats.set(k, m);
    }
    return m;
  }
  dispose() { for (const g of this.geos) g.dispose(); for (const m of this.mats.values()) m.dispose(); this.ramp.dispose(); }
}

type Opt = { glow?: boolean; ink?: boolean; rot?: V3; side?: THREE.Side; holo?: boolean; glass?: boolean };
/** Draws primitives into one parent. `sub` gives a child frame (props, held at an angle). */
class Rig {
  constructor(readonly k: Kit, readonly at: THREE.Object3D) {}
  sub(pos: V3, rot: V3 = [0, 0, 0]): Rig { const g = new THREE.Group(); g.position.set(...pos); g.rotation.set(...rot); this.at.add(g); return new Rig(this.k, g); }
  private put(g: THREE.BufferGeometry, c: string, pos: V3, scale: V3, o: Opt, inkScale?: V3, q?: THREE.Quaternion) {
    const kind = o.glow ? 'glow' : o.holo ? 'holo' : o.glass ? 'glass' : 'toon';
    const m = new THREE.Mesh(g, this.k.mat(c, kind, o.side));
    m.position.set(...pos); m.scale.set(...scale);
    if (q) m.quaternion.copy(q); else if (o.rot) m.rotation.set(...o.rot);
    this.at.add(m);
    if (!o.glow && !o.glass && o.ink !== false && inkScale) {
      const h = new THREE.Mesh(g, this.k.mat(INK, 'ink'));
      h.position.copy(m.position); h.quaternion.copy(m.quaternion); h.scale.set(...inkScale);
      this.at.add(h);
    }
    return m;
  }
  box(c: string, pos: V3, s: V3, o: Opt = {}) { return this.put(this.k.box, c, pos, s, o, [s[0] + 2 * W, s[1] + 2 * W, s[2] + 2 * W]); }
  sph(c: string, pos: V3, s: V3, o: Opt = {}) { return this.put(this.k.sph, c, pos, s, o, [s[0] + W, s[1] + W, s[2] + W]); }
  /** A tapered rod from `a` to `b`: radius r0 at a, r1 at b. Open, partial (`arc` radians, the gap facing +x) for coats and capes. */
  rod(c: string, a: V3, b: V3, r0: number, r1 = r0, o: Opt & { segs?: number; open?: boolean; arc?: number } = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length() || 1e-3;
    const arc = o.arc ?? Math.PI * 2, start = Math.PI / 2 + (Math.PI * 2 - arc) / 2; // the gap centred on +x (three's theta 0 is +z)
    const g = this.k.geo(new THREE.CylinderGeometry(r1, r0, 1, o.segs ?? 14, 1, o.open ?? false, start, arc));
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const rr = Math.max(r0, r1, 0.05), ink = 1 + W / rr;
    return this.put(g, c, mid, [1, len, 1], o, o.open ? undefined : [ink, len + 2 * W, ink], q);
  }
  /** An upper and a lower limb through a joint, rounded at the ends. */
  limb(c: string, a: V3, j: V3, b: V3, r0: number, r1 = r0 * 0.88, c2 = c) {
    this.rod(c, a, j, r0, (r0 + r1) / 2); this.sph(c, j, [(r0 + r1) / 2, (r0 + r1) / 2, (r0 + r1) / 2]);
    this.rod(c2, j, b, (r0 + r1) / 2, r1); this.sph(c, a, [r0, r0, r0]);
  }
  /** A faceted skirt, poncho or cape: a cone of flat panels, each in one of `pal`'s colours (holo foil, camo). */
  facets(pal: string[], a: V3, b: V3, r0: number, r1: number, segs = 9, rows = 3, seed = 1, arc = Math.PI * 2) {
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
    this.put(g, '#ffffff', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [1, d.length(), 1], { holo: true, side: THREE.DoubleSide }, undefined, q);
    // A back-side ink shell, a touch larger, so the cape has an outline like everything else.
    const h = new THREE.Mesh(g, this.k.mat(INK, 'ink'));
    h.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); h.quaternion.copy(q);
    h.scale.set(1 + W / Math.max(r0, r1), 1, 1 + W / Math.max(r0, r1)); this.at.add(h);
  }
  /** A cable or hose along points. */
  tube(c: string, pts: V3[], r: number, o: Opt = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const g = this.k.geo(new THREE.TubeGeometry(curve, 24, r, 6, false));
    return this.put(g, c, [0, 0, 0], [1, 1, 1], { ...o, ink: false });
  }
  /** A thin glowing ring lying flat (hems, collars). */
  ring(c: string, y: number, r: number, t = 0.045, at: V3 = [0, 0, 0], segs = 24) {
    const g = this.k.geo(new THREE.TorusGeometry(r, t, 4, segs));
    return this.put(g, c, [at[0], y, at[2]], [1, 1, 1], { glow: true, rot: [Math.PI / 2, 0, 0] });
  }
}

// ---------- the body ----------
type Arm = { el: V3; hand: V3 };
type BodyOpt = {
  skin: string; top: string; sleeve?: string; glove?: string; thigh: string; shin?: string; boot: string;
  bulk?: number; near?: Arm; far?: Arm; noTorso?: boolean; neck?: string; bootSize?: V3; nearArm?: string; head?: boolean;
};
const HEAD_Y = 7.3, SH_Y = 5.7;
const HANG = (z: number): Arm => ({ el: [0.05, 4.4, z * 1.32], hand: [0.15, 3.25, z * 1.38] });
/** Legs, hips, torso, arms, neck and skull. Returns the hand positions for props. */
function body(r: Rig, o: BodyOpt) {
  const b = o.bulk ?? 1, shin = o.shin ?? o.thigh, sleeve = o.sleeve ?? o.top, glove = o.glove ?? o.skin;
  for (const z of [-1, 1]) {
    const hz = z * 0.5 * b, kz = z * 0.56 * b, az = z * 0.58 * b;
    r.limb(o.thigh, [0, 3.15, hz], [0.12, 1.75, kz], [0, 0.45, az], 0.42 * b, 0.33 * b, shin);
    const bs = o.bootSize ?? [1.25, 0.5, 0.68];
    r.box(o.boot, [0.22, bs[1] / 2, az], [bs[0] * b, bs[1], bs[2] * b]);
  }
  r.box(o.thigh, [0, 3.3, 0], [1.05 * b, 0.8, 1.7 * b]);
  if (!o.noTorso) {
    r.box(o.top, [0, 4.6, 0], [1.1 * b, 2.2, 1.75 * b]);
    r.rod(o.top, [0, 5.4, 0], [0, 5.95, 0], 0.95 * b, 0.8 * b);
  }
  for (const z of [-1, 1]) r.sph(o.top, [0, SH_Y, z * 1.02 * b], [0.46 * b, 0.42 * b, 0.46 * b]);
  const near = o.near ?? HANG(1), far = o.far ?? HANG(-1);
  for (const [arm, z] of [[far, -1], [near, 1]] as const) {
    const s: V3 = [0, SH_Y - 0.05, z * 1.18 * b];
    r.limb(z === 1 && o.nearArm ? o.nearArm : sleeve, s, arm.el, arm.hand, 0.31 * b, 0.26 * b);
    r.sph(z === 1 && o.nearArm ? o.nearArm : glove, arm.hand, [0.3, 0.3, 0.3]);
  }
  r.rod(o.neck ?? o.skin, [0, 5.95, 0], [0, 6.6, 0], 0.34, 0.32);
  if (o.head !== false) r.sph(o.skin, [0, HEAD_Y, 0], [0.95, 1.04, 0.9]);
  return { near: near.hand, far: far.hand };
}
/** Eyes, brows, nose, mouth, ears, on the skull. */
function face(r: Rig, skin: string, brow: string, o: { eyes?: boolean; mouth?: 'line' | 'grin' | 'none'; ears?: boolean } = {}) {
  if (o.eyes !== false) for (const z of [-1, 1]) {
    r.sph('#f4f1ea', [0.82, 7.36, z * 0.32], [0.08, 0.13, 0.16], { ink: false });
    r.sph('#1a1410', [0.88, 7.35, z * 0.32], [0.05, 0.1, 0.08], { ink: false });
    r.box(brow, [0.87, 7.6, z * 0.33], [0.08, 0.08, 0.34], { ink: false, rot: [z * 0.12, 0, 0] });
  }
  r.sph(shade(skin, 0.92), [0.94, 7.12, 0], [0.13, 0.18, 0.12], { ink: false });
  if (o.mouth === 'grin') { r.box('#fff6ec', [0.86, 6.82, 0], [0.1, 0.16, 0.5], { ink: false }); r.box('#5a1e1e', [0.84, 6.76, 0], [0.1, 0.05, 0.42], { ink: false }); }
  else if (o.mouth !== 'none') r.box('#5a2a24', [0.88, 6.82, 0], [0.06, 0.05, 0.3], { ink: false });
  if (o.ears !== false) for (const z of [-1, 1]) r.sph(skin, [-0.05, 7.25, z * 0.9], [0.16, 0.26, 0.12]);
}
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0');
  return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

// ---------- the four hackers ----------
function prism(r: Rig, h: Hacker) {
  const near: Arm = { el: [0.55, 4.55, 1.45], hand: [1.35, 4.75, 0.95] }, far: Arm = { el: [0.75, 5.1, -1.5], hand: [1.35, 6.05, -1.0] };
  body(r, { skin: h.skin, top: '#1b1c26', sleeve: '#1b1c26', glove: '#20222c', thigh: h.legs, shin: h.skin, boot: h.boots, near, far, bootSize: [1.45, 0.62, 0.78] });
  for (const z of [-1, 1]) { r.sph('#1c1d27', [0.3, 1.75, z * 0.58], [0.3, 0.32, 0.3]); r.box('#ffffff', [0.22, 0.08, z * 0.58], [1.5, 0.16, 0.8]); r.box(h.glow, [0.98, 0.42, z * 0.58], [0.04, 0.08, 0.5], { glow: true }); }
  r.tube(h.glow2, [[0.4, 3.0, 0.85], [0.7, 2.4, 1.0], [0.55, 1.9, 0.85]], 0.04, { glow: true });
  r.tube('#6b4bd6', [[-0.2, 3.0, -0.9], [-0.5, 2.2, -1.1], [-0.2, 1.4, -0.8]], 0.05);
  // The holo poncho: faceted foil, a glowing hem, a hood bunched at the neck with drawstrings.
  r.facets(['#c99cff', '#7fe3ff', '#ff9fdc', '#a58cff', '#6fd8f0', '#e2d0ff', '#b77bff', '#8ff5e0'], [0, 6.15, 0], [0, 3.0, 0], 0.95, 2.0, 9, 3, 1.7);
  r.ring(h.glow, 3.0, 2.0, 0.05, [0, 0, 0], 9);
  r.rod('#d9c9ff', [0, 6.0, 0], [0, 6.55, 0], 0.98, 0.78);
  r.sph('#cdb8ff', [-0.45, 6.35, 0], [0.75, 0.55, 1.05]);
  for (const z of [-0.25, 0.25]) r.rod('#f4f1ea', [0.85, 6.1, z], [1.05, 5.2, z * 1.2], 0.03);
  r.box(h.glow2, [1.0, 4.2, 0.5], [0.02, 0.5, 0.35], { glow: true }); r.box(h.glow, [1.05, 4.2, -0.55], [0.02, 0.3, 0.5], { glow: true });
  face(r, h.skin, h.hair, { eyes: false, mouth: 'line' });
  // Hair: a cap and purple spikes, swept back and up.
  r.sph(h.hair, [-0.12, 7.55, 0], [0.98, 0.82, 0.98]);
  for (const [tip, base, rad] of [
    [[-1.7, 8.3, 0], [-0.5, 7.7, 0], 0.42], [[-1.1, 8.85, 0.45], [-0.3, 7.95, 0.2], 0.4], [[-0.3, 9.0, -0.35], [0, 8.0, -0.1], 0.4],
    [[0.55, 8.75, 0.2], [0.2, 7.95, 0.1], 0.38], [[1.15, 8.1, 0.55], [0.45, 7.95, 0.3], 0.3], [[-0.7, 8.25, 1.15], [-0.3, 7.7, 0.6], 0.32], [[-0.7, 8.25, -1.15], [-0.3, 7.7, -0.6], 0.32],
  ] as [V3, V3, number][]) r.rod(h.hair, base, tip, rad, 0.02, { segs: 6 });
  // Visor across the eyes, headphones with an antenna.
  r.box('#14151c', [0.6, 7.4, 0], [0.55, 0.42, 1.95]);
  r.box(h.glow2, [0.89, 7.42, 0], [0.04, 0.26, 1.75], { glow: true }); r.box(h.glow, [0.9, 7.37, 0], [0.04, 0.06, 1.6], { glow: true });
  for (const z of [-1, 1]) { r.rod('#2a2d3a', [-0.05, 7.3, z * 0.9], [-0.05, 7.3, z * 1.15], 0.38, 0.36); r.ring(h.glow, 7.3, 0.22, 0.04, [-0.05, 0, z * 1.17]).rotation.set(0, 0, 0); }
  r.rod('#2a2d3a', [-0.1, 7.6, 1.1], [-0.35, 8.9, 1.15], 0.04); r.sph(h.glow, [-0.35, 8.95, 1.15], [0.08, 0.08, 0.08], { glow: true });
  // Tablet in the near hand, throwing a hologram.
  const t = r.sub([1.55, 4.85, 0.55], [0.35, 0, -0.25]);
  t.box('#262a36', [0, 0, 0], [1.1, 0.1, 1.6]); t.box(h.glow, [0, 0.06, 0], [0.95, 0.02, 1.4], { glow: true }); t.box(h.glow2, [0.56, 0, 0], [0.02, 0.06, 1.2], { glow: true });
  r.rod(h.glow, [1.6, 5.0, 0.5], [1.75, 6.4, 0.3], 0.5, 0.95, { glass: true, open: true });
  const holo = new THREE.Mesh(r.k.geo(new THREE.IcosahedronGeometry(0.55, 0)), new THREE.MeshBasicMaterial({ color: h.glow, wireframe: true }));
  holo.position.set(1.75, 6.55, 0.25); holo.rotation.set(0.4, 0.6, 0.2); r.at.add(holo);
  r.sph(h.glow, [1.75, 6.55, 0.25], [0.12, 0.12, 0.12], { glow: true });
  for (const z of [-1, 1]) r.sph('#f0f4ff', [1.25 + z * 0.05, 6.15 + z * 0.1, -1.0], [0.06, 0.06, 0.06], { glow: true });
}
function tinker(r: Rig, h: Hacker) {
  const near: Arm = { el: [0.45, 4.45, 1.42], hand: [1.3, 4.15, 0.85] }, far: Arm = { el: [0.45, 4.45, -1.42], hand: [1.3, 4.15, -0.85] };
  // The rig on the back: pack, boxes, a dish and antennas, cables round to the keyboard.
  r.box('#7a5a3a', [-1.05, 4.9, 0], [0.95, 2.5, 1.9]); r.box('#8f969e', [-1.45, 4.3, 0.75], [0.5, 0.9, 0.55]); r.box('#5e6670', [-1.5, 5.5, -0.7], [0.55, 0.8, 0.6]);
  r.sph('#ff4a3a', [-1.2, 4.3, 1.05], [0.08, 0.08, 0.08], { glow: true }); r.sph(h.glow, [-1.25, 5.5, -1.02], [0.08, 0.08, 0.08], { glow: true });
  r.rod('#59606a', [-1.2, 6.1, -0.6], [-1.3, 9.0, -0.65], 0.045); r.sph('#ff4a3a', [-1.3, 9.05, -0.65], [0.07, 0.07, 0.07], { glow: true });
  r.rod('#59606a', [-1.1, 6.1, 0.2], [-1.45, 8.1, 0.45], 0.05);
  const dish = r.sub([-1.5, 8.25, 0.5], [0.5, 0, 0.7]);
  dish.rod('#c6ccd3', [0, 0, 0], [0, 0.32, 0], 0.08, 0.72, { segs: 18 }); dish.rod('#59606a', [0, 0.1, 0], [0, 0.65, 0], 0.03);
  r.tube('#c8303a', [[-1.3, 3.9, 0.9], [-0.4, 3.3, 1.5], [0.8, 3.5, 1.3], [1.4, 3.95, 0.9]], 0.05);
  r.tube('#2a2d3a', [[-1.4, 3.8, -0.9], [-0.6, 3.1, -1.4], [0.9, 3.4, -1.3]], 0.05);
  body(r, { skin: h.skin, top: h.top, sleeve: h.top, glove: '#2a2622', thigh: h.legs, boot: h.boots, near, far, bulk: 1.05, bootSize: [1.35, 0.6, 0.72] });
  // Jumpsuit panels: teal yoke and cuffs, brown knee pads, a belt with pouches, straps over the shoulders.
  for (const z of [-1, 1]) {
    r.box(h.trim, [0.05, 5.55, z * 0.95], [1.2, 0.5, 0.55]); r.box('#b9653a', [0.42, 1.8, z * 0.6], [0.35, 0.75, 0.6]);
    r.box(h.trim, [0.1, 0.85, z * 0.6], [0.95, 0.4, 0.82]); r.box('#5a3a24', [0.25, 4.9, z * 0.62], [1.2, 2.2, 0.22]);
  }
  r.box(h.trim, [0.58, 4.7, 0], [0.05, 0.9, 0.9]); r.box('#5a3a24', [0, 3.75, 0], [1.2, 0.28, 1.95]);
  r.box('#7a5a3a', [0.55, 3.55, 0.75], [0.35, 0.5, 0.45]); r.box('#7a5a3a', [0.55, 3.55, -0.75], [0.35, 0.5, 0.45]);
  face(r, h.skin, '#6a3a1e', { eyes: false, mouth: 'grin' });
  for (const z of [-1, 1]) r.sph('#6a3a1e', [-0.15, 7.0, z * 0.82], [0.3, 0.35, 0.25]);
  // Beanie and goggles.
  r.sph(h.hair, [-0.06, 7.75, 0], [1.05, 0.82, 1.03]); r.rod(shade(h.hair, 0.85), [-0.02, 7.45, 0], [-0.02, 7.85, 0], 1.06, 1.04);
  r.box('#191b20', [0.35, 7.38, 0], [0.9, 0.25, 2.0]);
  for (const z of [-1, 1]) { r.rod('#2c3038', [0.72, 7.38, z * 0.38], [1.02, 7.38, z * 0.38], 0.3, 0.3); r.rod(h.glow, [1.0, 7.38, z * 0.38], [1.04, 7.38, z * 0.38], 0.22, 0.22, { glow: true }); }
  // The keyboard on its strap.
  const kb = r.sub([1.4, 4.2, 0], [0, 0, 0.35]);
  kb.box('#9aa0a8', [0, 0, 0], [0.95, 0.28, 2.6]); kb.box('#3a3f46', [0.02, 0.15, 0], [0.7, 0.04, 2.3]);
  for (let i = 0; i < 4; i++) kb.box('#d7dbe0', [-0.24 + i * 0.16, 0.19, 0], [0.1, 0.05, 2.1], { ink: false });
  kb.box(h.glow, [0.4, 0.17, 0.9], [0.1, 0.05, 0.35], { glow: true }); kb.box('#ff4a3a', [0.4, 0.17, -0.95], [0.1, 0.05, 0.12], { glow: true });
}
function oracle(r: Rig, h: Hacker) {
  const near: Arm = { el: [0.1, 4.4, 1.5], hand: [0.35, 3.2, 1.62] }, far: Arm = { el: [0.6, 4.6, -1.3], hand: [1.45, 4.95, -0.6] };
  body(r, { skin: h.skin, top: h.top, sleeve: h.top, glove: '#1a1f27', thigh: h.legs, boot: h.boots, near, far, nearArm: '#b8c2cc', bootSize: [1.25, 0.55, 0.62] });
  // The long coat: open at the front over a dark suit, high collar, cyan seams and hem.
  r.rod(h.top, [0, 4.0, 0], [0, 0.75, 0], 1.0, 1.45, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.55, segs: 18 });
  r.rod('#0f6f80', [0, 3.95, 0], [0, 0.8, 0], 0.97, 1.41, { open: true, side: THREE.BackSide, arc: Math.PI * 1.55, segs: 18 });
  r.rod(h.top, [0, 5.9, 0], [0, 6.95, 0], 0.72, 0.95, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.4 });
  for (const z of [-1, 1]) { r.box(h.trim, [0.56, 4.6, z * 0.45], [0.04, 2.0, 0.06], { glow: true }); r.box(h.trim, [0.45, 2.3, z * 1.1], [0.04, 2.6, 0.05], { glow: true, rot: [z * 0.13, 0, 0] }); }
  r.box('#0d1118', [0.58, 4.4, 0], [0.04, 1.4, 0.7]); r.box('#2b3644', [0, 3.75, 0], [1.15, 0.22, 1.8]); r.box('#9aa6b4', [0.6, 3.75, 0], [0.05, 0.2, 0.3]);
  // Chrome arm: joints and glowing rings, three fingers.
  r.sph('#5a6470', [0, SH_Y, 1.25], [0.48, 0.45, 0.48]);
  for (const [p, rr] of [[near.el, 0.3], [near.hand, 0.27]] as [V3, number][]) r.ring(h.glow, p[1], rr, 0.04, [p[0], 0, p[2]], 16);
  for (const dz of [-0.1, 0, 0.1]) r.rod('#b8c2cc', [near.hand[0] + 0.1, near.hand[1] - 0.1, near.hand[2] + dz], [near.hand[0] + 0.3, near.hand[1] - 0.5, near.hand[2] + dz * 1.4], 0.05);
  face(r, h.skin, '#120c08', { mouth: 'line' });
  // Dreads tied up, falling back past the shoulders, cyan beads.
  r.sph(h.hair, [-0.15, 7.6, 0], [0.95, 0.8, 0.97]); r.sph(h.hair, [-0.55, 8.35, 0], [0.42, 0.4, 0.42]);
  for (let i = 0; i < 11; i++) {
    const a = (-0.95 + (i / 10) * 1.9) * Math.PI * 0.5, z = Math.sin(a) * 0.95, x = -Math.cos(a) * 0.7 - 0.1, top: V3 = [x, 7.95, z];
    const end: V3 = [x - 0.45, 5.9 + (i % 3) * 0.3, z * 1.25];
    r.rod(h.hair, top, end, 0.12, 0.1, { segs: 6 }); if (i % 2) r.sph(h.glow, [end[0] + 0.12, end[1] + 0.4, end[2]], [0.07, 0.07, 0.07], { glow: true });
  }
  for (let i = 0; i < 4; i++) r.rod(h.hair, [0.3, 7.95, -0.55 + i * 0.36], [0.75, 7.75 - (i % 2) * 0.1, -0.7 + i * 0.47], 0.1, 0.08, { segs: 6 });
  // Eyepiece over the near eye.
  r.rod('#c4ccd6', [0.78, 7.4, 0.34], [0.98, 7.4, 0.34], 0.27, 0.27); r.rod(h.glow, [0.97, 7.4, 0.34], [1.01, 7.4, 0.34], 0.2, 0.2, { glow: true });
  r.box('#c4ccd6', [0.35, 7.4, 0.86], [0.8, 0.1, 0.08]); r.box(h.glow, [0.05, 7.5, 0.93], [0.25, 0.05, 0.04], { glow: true });
  // The open laptop in the far hand, its lid towards the camera.
  const lp = r.sub([1.65, 5.02, -0.35], [0, 0, 0.1]);
  lp.box('#aeb6c0', [0, 0, 0], [1.05, 0.08, 1.55]); lp.box('#aeb6c0', [-0.5, 0.52, 0], [0.07, 1.05, 1.55], { rot: [0, 0, -0.3] }); lp.box(h.glow, [-0.45, 0.55, 0], [0.04, 0.3, 0.3], { glow: true, rot: [0, 0, -0.3] });
}
function riot(r: Rig, h: Hacker) {
  const near: Arm = { el: [0.5, 4.55, 1.55], hand: [1.3, 4.75, 1.2] };
  // A small pack with an antenna.
  r.box('#3a3f46', [-0.95, 4.9, 0], [0.7, 1.8, 1.5]); r.rod('#2a2d33', [-1.1, 5.8, -0.5], [-1.2, 8.2, -0.55], 0.04); r.sph(h.glow, [-1.2, 8.25, -0.55], [0.07, 0.07, 0.07], { glow: true });
  body(r, { skin: h.skin, top: h.top, sleeve: h.top, glove: '#1a1a1a', thigh: h.legs, shin: h.legs, boot: h.boots, near, bulk: 1.15, bootSize: [1.35, 0.6, 0.72] });
  // Jacket: puffy, collar up, black shirt in the open front, acid chevrons on the shoulders, darker elbow patches.
  r.box(h.top, [0.05, 4.65, 0], [1.4, 2.1, 2.15]); r.box('#141518', [0.75, 4.75, 0], [0.05, 1.9, 0.55]); r.box('#c8cdd2', [0.79, 4.75, 0.3], [0.02, 1.9, 0.05], { ink: false });
  r.box(shade(h.top, 0.8), [0.1, 4.05, 0], [1.45, 0.12, 2.2], { ink: false }); r.box(shade(h.top, 0.8), [0.1, 5.0, 0], [1.45, 0.1, 2.2], { ink: false });
  r.rod(h.top, [0, 5.95, 0], [0, 6.55, 0], 0.72, 0.85, { open: true, side: THREE.DoubleSide, arc: Math.PI * 1.5 });
  for (const z of [-1, 1]) { for (const dy of [0, 0.25]) r.box(h.trim, [0.2, 5.55 - dy, z * 1.45], [0.5, 0.08, 0.1], { glow: true, rot: [0, 0, z * 0.5] }); }
  r.box('#2a2622', [0, 3.75, 0], [1.25, 0.25, 2.1]); r.box('#c8cdd2', [0.65, 3.75, 0], [0.05, 0.2, 0.35]);
  for (const z of [-1, 1]) {
    r.box('#5b5f66', [0.42, 1.85, z * 0.64], [0.4, 0.8, 0.68]); r.sph(h.glow, [0.64, 1.95, z * 0.64], [0.06, 0.06, 0.06], { glow: true });
    r.box('#5b5f66', [0.36, 1.05, z * 0.66], [0.3, 0.7, 0.56]); r.box(shade(h.legs, 0.85), [0.15, 2.5, z * 0.82], [0.6, 0.55, 0.3]);
  }
  r.box('#3a3f46', [0.45, 3.4, 0.7], [0.3, 0.55, 0.35]); r.rod('#ff5a3a', [0.6, 3.4, 0.7], [0.6, 2.7, 0.7], 0.03);
  face(r, h.skin, '#1d1a18', { mouth: 'none' });
  r.sph(h.hair, [-0.1, 7.62, 0], [0.99, 0.8, 0.96]); r.sph(h.skin, [0.45, 6.72, 0], [0.55, 0.42, 0.65]);
  // Gas mask with acid filters, big headphones.
  r.sph('#3a3f44', [0.68, 6.95, 0], [0.45, 0.42, 0.68]); r.box('#25282d', [0.98, 6.92, 0], [0.12, 0.25, 0.3]);
  for (const z of [-1, 1]) { r.rod('#4a5058', [0.7, 6.85, z * 0.45], [0.95, 6.7, z * 0.85], 0.22, 0.24); r.rod(h.glow, [0.94, 6.7, z * 0.84], [0.98, 6.69, z * 0.9], 0.17, 0.17, { glow: true }); }
  for (const z of [-1, 1]) { r.rod('#3a3f46', [-0.05, 7.3, z * 0.88], [-0.05, 7.3, z * 1.2], 0.42, 0.4); r.ring(h.glow, 7.3, 0.25, 0.04, [-0.05, 0, z * 1.22]); }
  const band = new THREE.Mesh(r.k.geo(new THREE.TorusGeometry(1.08, 0.09, 6, 20, Math.PI)), r.k.mat('#2a2d33'));
  band.position.set(-0.05, 7.4, 0); band.rotation.set(0, Math.PI / 2, 0); r.at.add(band);
  // The handheld rig in the near hand, cable to the belt.
  const t = r.sub([1.5, 4.95, 1.05], [0, 0, -0.25]);
  t.box('#2e3238', [0, 0, 0], [0.28, 1.3, 0.85]); t.box(h.glow, [0.15, 0.1, 0], [0.02, 0.85, 0.62], { glow: true }); t.box('#ff5a3a', [0.15, -0.5, 0.25], [0.02, 0.1, 0.1], { glow: true });
  r.tube('#1a1a1a', [[1.4, 4.4, 1.1], [1.0, 3.6, 1.2], [0.6, 3.7, 0.9]], 0.04);
  // The spider drone at your feet.
  const d = r.sub([1.75, 0.55, 1.6], [0, -0.3, 0]);
  d.box('#7d848c', [0, 0.25, 0], [0.75, 0.42, 0.85]); d.sph('#9aa1a9', [0, 0.5, 0], [0.32, 0.22, 0.34]); d.sph(h.glow, [0.4, 0.28, 0], [0.12, 0.12, 0.12], { glow: true });
  d.rod('#2a2d33', [0, 0.6, 0.1], [-0.1, 1.15, 0.1], 0.03);
  for (const [x, z] of [[0.3, 1], [0.3, -1], [-0.3, 1], [-0.3, -1]]) d.limb('#4a5058', [x * 0.9, 0.25, z * 0.35], [x * 1.6, 0.6, z * 0.85], [x * 1.9, -0.5, z * 1.05], 0.06, 0.04);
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
function helmet(r: Rig, shell: string, glow: string, kind: 'eyes' | 'visor' | 'slit' | 'vee') {
  r.sph(shell, [-0.03, 7.4, 0], [1.08, 1.12, 1.03]);
  r.box(shade(shell, 0.75), [0.75, 7.0, 0], [0.5, 0.75, 1.2]);
  if (kind === 'eyes') for (const z of [-1, 1]) { r.rod('#0d0e12', [0.85, 7.4, z * 0.35], [1.05, 7.4, z * 0.35], 0.2); r.sph(glow, [1.06, 7.4, z * 0.35], [0.1, 0.13, 0.13], { glow: true }); }
  if (kind === 'visor') { r.box('#0d0e12', [0.85, 7.42, 0], [0.4, 0.45, 1.5]); r.box(glow, [1.04, 7.42, 0], [0.04, 0.3, 1.3], { glow: true }); }
  if (kind === 'slit') { r.box('#0d0e12', [0.95, 7.4, 0], [0.3, 0.3, 1.25]); r.box(glow, [1.08, 7.4, 0], [0.04, 0.12, 1.05], { glow: true }); }
  if (kind === 'vee') for (const z of [-1, 1]) r.box(glow, [1.0, 7.35, z * 0.25], [0.05, 0.08, 0.45], { glow: true, rot: [z * -0.35, 0, 0] });
}
function shoulderPad(r: Rig, c: string, bulk: number, size = 1) {
  for (const z of [-1, 1]) r.sph(c, [0, 5.75, z * 1.15 * bulk], [0.62 * size, 0.42 * size, 0.6 * size]);
}
function hunter(r: Rig, k: HunterKit, skin: string, hair: string, nemesis: boolean) {
  const g = k.glow;
  switch (k.key) {
    case 'rifle': {
      const near: Arm = { el: [0.6, 4.4, 1.4], hand: [1.3, 4.5, 0.6] }, far: Arm = { el: [0.5, 4.9, -1.35], hand: [1.2, 5.25, -0.5] };
      body(r, { skin, top: k.armor, glove: '#0d0e12', thigh: k.legs, boot: '#121317', near, far, bulk: 1.1 });
      r.box('#2a2c31', [0.05, 4.7, 0], [1.4, 1.9, 2.0]); r.box(k.plate, [0.77, 5.0, 0], [0.05, 0.5, 0.5]); r.box(k.accent, [0.78, 5.0, 0], [0.02, 0.2, 0.2], { glow: true });
      shoulderPad(r, k.plate, 1.1);
      for (const z of [-1, 1]) { r.box(k.plate, [0.3, 1.2, z * 0.62], [0.45, 1.3, 0.62]); r.box(k.plate, [0.4, 2.05, z * 0.6], [0.4, 0.5, 0.55]); r.box(k.accent, [0, 5.4, z * 1.5], [0.4, 0.15, 0.08], { glow: true }); }
      r.box('#121317', [0, 3.75, 0], [1.3, 0.3, 2.1]); for (const z of [-0.6, 0, 0.6]) r.box('#2a2c31', [0.62, 3.6, z], [0.25, 0.45, 0.35]);
      helmet(r, '#1a1b20', g, 'eyes'); r.rod('#2a2c31', [-0.3, 7.8, 0.85], [-0.4, 9.0, 0.9], 0.04);
      gun(r.sub([1.35, 4.75, 0], [0.5, -Math.PI / 2, 0]), 2.8, '#16171b', g);
      break;
    }
    case 'heavy': {
      const near: Arm = { el: [0.6, 4.3, 1.75], hand: [1.15, 3.7, 1.7] }, far: Arm = { el: [0.3, 4.2, -1.75], hand: [0.8, 3.3, -1.75] };
      body(r, { skin, top: k.armor, glove: '#1a1b20', thigh: k.legs, boot: '#16171b', near, far, bulk: 1.45, bootSize: [1.4, 0.7, 0.8] });
      r.box(k.plate, [0.1, 4.75, 0], [1.75, 2.3, 2.9]); r.box(k.armor, [0.98, 4.9, 0], [0.05, 1.2, 1.4]); r.box(k.accent, [1.0, 4.35, 0], [0.03, 0.15, 0.5], { glow: true });
      for (const z of [-1, 1]) {
        r.box(k.plate, [0, 5.85, z * 1.65], [1.3, 0.8, 1.0], { rot: [z * 0.25, 0, 0] }); r.box(k.accent, [0.66, 5.95, z * 1.65], [0.03, 0.12, 0.6], { rot: [z * 0.25, 0, 0] });
        r.box(k.plate, [0.3, 2.1, z * 0.75], [0.8, 1.1, 0.9]); r.box(k.plate, [0.35, 1.0, z * 0.82], [0.7, 1.0, 0.85]); r.box(k.accent, [0.72, 1.05, z * 0.82], [0.03, 0.12, 0.5]);
      }
      helmet(r, '#2c2e33', g, 'slit'); r.box(k.plate, [-0.1, 6.6, 0], [1.4, 0.5, 2.0]);
      // A riot shield on the near side, a cannon in the far hand.
      const sh = r.sub([1.55, 3.6, 1.55], [0, -0.35, 0]);
      sh.box('#26282d', [0, 0, 0], [0.28, 4.4, 2.1]); sh.box(g, [0.16, 1.3, 0], [0.04, 0.5, 1.2], { glow: true }); sh.box(k.accent, [0.16, -0.2, 0], [0.04, 0.6, 0.6]);
      const cn = r.sub([0.9, 3.1, -1.85], [0, 0, -1.25]); cn.rod('#1c1d22', [-0.6, 0, 0], [1.4, 0, 0], 0.3, 0.28); cn.ring(g, 0.6, 0.31, 0.05, [0, 0, 0]).rotation.set(0, 0, Math.PI / 2); cn.rod('#0d0e12', [1.4, 0, 0], [1.7, 0, 0], 0.2);
      break;
    }
    case 'runner': {
      const near: Arm = { el: [0.35, 4.45, 1.5], hand: [0.6, 3.4, 1.65] }, far: Arm = { el: [0.15, 4.4, -1.45], hand: [0.5, 3.3, -1.6] };
      body(r, { skin, top: k.plate, glove: '#1a1b20', thigh: k.plate, boot: k.armor, near, far });
      r.box(k.armor, [0.05, 4.9, 0], [1.25, 1.6, 1.85]); r.box(k.accent, [0.68, 4.5, 0], [0.03, 0.9, 0.08], { glow: true });
      shoulderPad(r, k.armor, 1, 0.9);
      for (const z of [-1, 1]) {
        r.box(k.armor, [0.3, 2.2, z * 0.58], [0.4, 1.0, 0.55]); r.box(k.armor, [0.28, 1.0, z * 0.6], [0.4, 1.1, 0.55]); r.box(k.accent, [0.5, 1.0, z * 0.6], [0.03, 0.6, 0.06], { glow: true });
        r.box(k.armor, [0.35, 3.9, z * 1.45], [0.35, 0.8, 0.35]);
      }
      r.sph('#ff8a2a', [-0.8, 4.6, 0.6], [0.18, 0.25, 0.18], { glow: true });
      helmet(r, k.armor, g, 'vee'); r.box(k.accent, [0.1, 8.3, 0], [1.0, 0.08, 0.1], { glow: true });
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
      face(r, skin, '#14110f', { mouth: 'line' });
      r.sph('#14110f', [-0.12, 7.62, 0], [0.98, 0.78, 0.97]); r.sph('#14110f', [0.45, 8.0, 0.1], [0.55, 0.32, 0.7]);
      r.box('#8a929c', [0.72, 7.45, 0.38], [0.3, 0.45, 0.42]); r.sph(g, [0.9, 7.42, 0.34], [0.11, 0.11, 0.11], { glow: true });
      break;
    }
    case 'handler': {
      const near: Arm = { el: [0.5, 4.4, 1.5], hand: [1.1, 3.9, 1.4] };
      body(r, { skin, top: k.armor, glove: '#16171b', thigh: k.legs, boot: '#1a1410', near, bootSize: [1.3, 0.75, 0.7] });
      shoulderPad(r, k.armor, 1, 0.95); for (const z of [-1, 1]) r.box(k.accent, [0.1, 5.95, z * 1.15], [0.9, 0.06, 0.5]);
      for (const z of [-1, 1]) r.box(k.plate, [0.58, 4.8, z * 0.4], [0.06, 2.2, 0.2], { rot: [z * 0.35, 0, 0] });
      r.box('#3a3530', [0.6, 4.4, 0], [0.25, 0.7, 1.1]); r.box(k.plate, [0, 3.75, 0], [1.2, 0.25, 1.95]); r.box(k.accent, [0.62, 3.75, 0], [0.05, 0.2, 0.3]);
      for (const z of [-1, 1]) r.sph('#4a4d55', [0.4, 1.8, z * 0.6], [0.32, 0.35, 0.32]);
      face(r, skin, '#3a2616', { mouth: 'none' });
      r.sph('#3a2616', [-0.12, 7.62, 0], [0.97, 0.75, 0.96]);
      r.sph('#2e3138', [0.68, 6.95, 0], [0.45, 0.42, 0.66]); for (const z of [-1, 1]) r.rod('#3a3d44', [0.7, 6.85, z * 0.42], [0.92, 6.7, z * 0.78], 0.2, 0.22);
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
      body(r, { skin, top: k.armor, glove: '#16171b', thigh: k.legs, boot: '#121317', near, far, bulk: 1.2, bootSize: [1.35, 0.7, 0.75] });
      r.box(k.plate, [0.1, 4.8, 0], [1.4, 1.9, 2.3]); r.box('#55585f', [0.82, 5.1, 0], [0.05, 0.8, 1.0]);
      shoulderPad(r, '#3a3c42', 1.2);
      for (const z of [-1, 1]) { r.box(k.plate, [0.3, 1.3, z * 0.7], [0.5, 1.4, 0.7]); for (let i = 0; i < 3; i++) r.box(k.accent, [0.56, 0.9 + i * 0.35, z * 0.7], [0.03, 0.12, 0.6], { rot: [0.6, 0, 0] }); r.box(k.plate, [0.1, 4.0, z * 1.55], [0.6, 0.9, 0.5]); }
      helmet(r, '#2a2c31', g, 'visor'); r.sph('#3a3d44', [0.85, 6.8, 0], [0.35, 0.32, 0.45]); r.rod('#2a2c31', [0.95, 6.7, 0], [1.15, 6.55, 0], 0.14);
      const fl = r.sub([1.4, 3.95, -0.3], [-0.15, 0.9, 0]);
      fl.rod('#2a2c31', [-0.9, 0, 0], [0.9, 0, 0], 0.26); fl.rod('#0d0e12', [0.9, 0, 0], [1.5, 0, 0], 0.22, 0.28);
      for (const x of [-0.2, 0.3]) fl.ring(g, x, 0.28, 0.05).rotation.set(0, 0, Math.PI / 2);
      fl.rod(g, [1.5, 0, 0], [1.56, 0, 0], 0.18, 0.18, { glow: true }); fl.box('#3a3d44', [-0.2, -0.4, 0], [0.3, 0.55, 0.2]);
      break;
    }
    case 'sniper': {
      const near: Arm = { el: [0.55, 4.6, 1.45], hand: [1.15, 4.95, 0.6] }, far: Arm = { el: [0.6, 4.3, -1.3], hand: [1.1, 4.3, -0.45] };
      body(r, { skin, top: k.armor, glove: '#2a261e', thigh: k.legs, boot: '#4a3a28', near, far });
      for (const z of [-1, 1]) r.box('#4a4a3c', [0.35, 1.8, z * 0.58], [0.35, 0.55, 0.55]);
      r.facets(['#7e1f28', '#6a1a22', '#8f2a30', '#5a161d', '#9a3a34', '#702028'], [0, 6.2, 0], [0, 3.0, 0], 1.0, 2.2, 8, 3, 3.1, Math.PI * 1.75);
      r.ring(k.accent, 3.0, 2.2, 0.06, [0, 0, 0], 8); r.rod('#7e1f28', [0, 6.0, 0], [0, 6.7, 0], 0.95, 0.7);
      face(r, skin, '#2a1c12', { mouth: 'line' });
      r.sph('#6a1a22', [-0.03, 7.65, 0], [1.05, 0.78, 1.02]); r.box('#5a161d', [0.6, 7.95, 0], [0.7, 0.12, 1.6]);
      r.box('#1a1b20', [0.8, 7.75, 0], [0.3, 0.3, 1.0]);
      for (const z of [-1, 1]) { r.rod('#1a1b20', [0.9, 7.55, z * 0.3], [1.25, 7.55, z * 0.3], 0.14); r.rod(g, [1.24, 7.55, z * 0.3], [1.28, 7.55, z * 0.3], 0.1, 0.1, { glow: true }); }
      gun(r.sub([1.35, 4.7, -0.2], [-0.3, Math.PI / 2, 0]), 3.6, '#202126', g, { scope: true });
      break;
    }
    case 'blade': {
      const near: Arm = { el: [0.55, 4.3, 1.6], hand: [1.15, 3.85, 1.65] }, far: Arm = { el: [0.15, 4.4, -1.5], hand: [0.6, 3.5, -1.55] };
      body(r, { skin, top: k.armor, glove: '#0d0e12', thigh: k.legs, boot: '#0d0e12', near, far });
      r.box('#24262c', [0.05, 4.9, 0], [1.2, 1.6, 1.8]); for (const y of [4.4, 4.75, 5.1]) r.box(g, [0.66, y, 0], [0.03, 0.04, 0.7], { glow: true });
      for (const z of [-1, 1]) { r.box(k.plate, [0, 5.95, z * 1.2], [1.1, 0.35, 0.75], { rot: [z * 0.4, 0, 0] }); r.box(k.plate, [0.35, 1.1, z * 0.58], [0.4, 0.9, 0.5]); r.box(k.plate, [0.2, 4.0, z * 1.45], [0.4, 0.7, 0.35]); }
      r.box(k.accent, [0, 3.75, 0], [1.2, 0.28, 1.9]); r.box(k.plate, [0.62, 3.75, 0], [0.05, 0.24, 0.3]);
      r.box(k.accent, [-0.6, 3.6, 1.2], [0.08, 0.9, 0.15], { rot: [0.5, 0, 0.3] }); r.box(k.accent, [-0.6, 3.5, 1.0], [0.08, 0.8, 0.15], { rot: [0.3, 0, 0.4] });
      helmet(r, '#2a2c33', g, 'vee'); r.box('#8a929c', [0.8, 7.2, 0], [0.35, 0.9, 0.9]); r.box(k.plate, [0.2, 8.25, 0], [1.4, 0.12, 0.15]);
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

/** The cast models, or null for anyone who isn't in the cast (bystanders keep the plain portrait body). */
export type CastWho = { look: 'hacker'; hood?: string } | { look: 'hunter'; kit: number; skin: string; hair: string; nemesis: boolean };
export function buildCast(who: CastWho, hackerIndex: (c?: string) => number) {
  const kit = new Kit(), group = new THREE.Group(), r = new Rig(kit, group);
  if (who.look === 'hacker') {
    const h = HACKERS[hackerIndex(who.hood)];
    ({ prism, tinker, oracle, riot } as const)[h.key](r, h);
  } else hunter(r, HUNTER_KITS[who.kit % HUNTER_KITS.length], who.skin, who.hair, who.nemesis);
  return { group, dispose: () => kit.dispose() };
}
