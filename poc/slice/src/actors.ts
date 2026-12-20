// People on the street. The budget decides the split:
//  - you: thread 3's skinned runner (runner.glb: 16 bones, walk + idle, KTX2 + meshopt), 6 draws, casts a shadow;
//  - everyone else (locals, corp hunters, other hackers): ONE instanced draw of a procedural figure, coloured and
//    animated per instance in the vertex shader, plus one instanced draw for the hunters' flashlight beams.
// So a district full of people costs 8 draw calls, not 6 per person.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { DeepReadonly } from '../../../core/src/api';
import type { SimState } from '../../../core/src/sim';
import { huntersHere, mood } from '../../../core/src/sim';
import { torchOn } from '../../../core/src/night';
import { HOODS } from '../../../core/src/meta';
import { T } from './world3d';

const MAX = 128;
const SKIN = [0xf1c9a5, 0xe0ac87, 0xc68863, 0x9a6540, 0x6e4529, 0x4a2e1c].map((c) => new THREE.Color(c));
/** Outfit colour per runner look (locals' clothes you copied) and per role. */
const OUTFIT: Record<string, number> = { worker: 0x3a4a5a, cleaner: 0x2f5a4a, visitor: 0x5a3a4a, local: 0x4a4436, hacker: 0x222226 };

/** Parts of the crowd figure: 0 legs (swing), 1 torso, 2 arms (swing), 3 head, 4 hood/hair, 5 visor (hunters), 6 badge. */
function figure(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, part: number, side = 0) => {
    const n = g.attributes.position.count;
    g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
    g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(n).fill(side), 1));
    if (g.attributes.uv) g.deleteAttribute('uv');
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.075, 0.065, 0.82, 6).translate(s * 0.11, 0.41, 0), 0, s);
  add(new THREE.CylinderGeometry(0.2, 0.26, 0.72, 8).translate(0, 1.18, 0), 1);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.055, 0.05, 0.62, 5).translate(s * 0.27, 1.2, 0), 2, s);
  add(new THREE.SphereGeometry(0.115, 10, 7).scale(1, 1.15, 1).translate(0, 1.7, 0.01), 3);
  add(new THREE.SphereGeometry(0.135, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1, 1.15, 1).translate(0, 1.72, -0.02), 4);
  add(new THREE.BoxGeometry(0.2, 0.035, 0.04).translate(0, 1.72, 0.11), 5);
  add(new THREE.OctahedronGeometry(0.09).scale(1, 1.5, 1).translate(0, 2.15, 0), 6);
  const g = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return g;
}

export type CrowdKind = 0 | 1 | 2; // local, hunter, other hacker

/** Smoothed display state of one mover (the rules step on an 8-way tile grid; the screen glides). */
type Disp = { x: number; z: number; h: number; speed: number; seen: number };

export class Crowd {
  readonly mesh: THREE.Mesh;
  readonly beams: THREE.Mesh;
  private geo: THREE.InstancedBufferGeometry;
  private aOff: THREE.InstancedBufferAttribute; // x, z, heading, phase
  private aCol: THREE.InstancedBufferAttribute; // outfit rgb
  private aSkin: THREE.InstancedBufferAttribute; // skin rgb
  private aMisc: THREE.InstancedBufferAttribute; // kind, speed, badge hue (-1 none), alpha
  private beamGeo: THREE.InstancedBufferGeometry;
  private bOff: THREE.InstancedBufferAttribute;
  private disp = new Map<string, Disp>();
  private U = { uTime: { value: 0 } };
  count = 0;

  constructor() {
    const base = figure();
    const g = new THREE.InstancedBufferGeometry();
    for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
    this.aOff = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.aOff.setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); this.aCol.setUsage(THREE.DynamicDrawUsage);
    this.aSkin = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); this.aSkin.setUsage(THREE.DynamicDrawUsage);
    this.aMisc = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.aMisc.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aOff', this.aOff); g.setAttribute('aCol', this.aCol); g.setAttribute('aSkin', this.aSkin); g.setAttribute('aMisc', this.aMisc);
    g.instanceCount = 0;
    this.geo = g;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.05 });
    const U = this.U;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float aPart, aSide; attribute vec4 aOff, aMisc; attribute vec3 aCol, aSkin;
          uniform float uTime; varying vec3 vCol; varying float vEmit; varying vec3 vEmitC;
          mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }`)
        .replace('#include <begin_vertex>', `
          vec3 transformed = position;
          float kind = aMisc.x, spd = aMisc.y, badge = aMisc.z;
          float swing = sin(uTime * (7.0 + 4.0 * spd) + aOff.w * 6.283) * 0.55 * min(spd, 1.2);
          // Legs and arms swing about the hip / shoulder, opposite sides out of phase.
          if (aPart == 0.0) { float a = swing * aSide; float py = 0.82; transformed.yz = vec2(py + (transformed.y - py) * cos(a) - transformed.z * sin(a), (transformed.y - py) * sin(a) + transformed.z * cos(a)); }
          if (aPart == 2.0) { float a = -swing * aSide * 0.8; float py = 1.5; transformed.yz = vec2(py + (transformed.y - py) * cos(a) - transformed.z * sin(a), (transformed.y - py) * sin(a) + transformed.z * cos(a)); }
          if (aPart == 5.0 && kind != 1.0) transformed *= 0.0;
          if (aPart == 6.0) { if (badge < 0.0) transformed *= 0.0; else transformed.y += 0.06 * sin(uTime * 3.0 + aOff.w * 9.0); }
          transformed.y += abs(swing) * 0.04;
          transformed = rotY(aOff.z) * transformed + vec3(aOff.x, 0.0, aOff.y);
          vCol = aPart == 3.0 ? aSkin : aPart == 4.0 && kind == 0.0 ? aSkin * 0.35 : aCol;
          vEmit = 0.0; vEmitC = vec3(0.0);
          if (aPart == 5.0) { vEmit = 1.0; vEmitC = vec3(4.0, 0.15, 0.2); }
          if (aPart == 6.0) { vEmit = 1.0; vEmitC = clamp(abs(mod(badge * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0) * 3.0; }
          if (aPart == 4.0 && kind == 2.0) { vEmit = 0.25; vEmitC = aCol * 2.0; }`)
        .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal;
          { float c = cos(aOff.z), s = sin(aOff.z); objectNormal = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c) * objectNormal; }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCol; varying float vEmit; varying vec3 vEmitC;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vCol;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vEmitC * vEmit;');
    };
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; this.mesh.name = 'crowd';

    // Flashlight beams: a long thin additive cone from the hand, along the hunter's heading.
    const cone = new THREE.ConeGeometry(1.6, 9, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 4.5);
    const bg = new THREE.InstancedBufferGeometry();
    bg.setAttribute('position', cone.attributes.position); bg.setIndex(cone.index);
    this.bOff = new THREE.InstancedBufferAttribute(new Float32Array(16 * 3), 3); this.bOff.setUsage(THREE.DynamicDrawUsage);
    bg.setAttribute('aOff', this.bOff); bg.instanceCount = 0;
    this.beamGeo = bg;
    this.beams = new THREE.Mesh(bg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aOff; varying float vZ;
        void main() { float c = cos(aOff.z), s = sin(aOff.z); vec3 p = position; vZ = p.z / 9.0;
          p.y *= 0.45; p = vec3(c * p.x + s * p.z, p.y - p.z * 0.09, -s * p.x + c * p.z) + vec3(aOff.x, 1.3, aOff.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'varying float vZ; void main() { gl_FragColor = vec4(vec3(1.0, 0.95, 0.8) * 0.16 * (1.0 - vZ) * smoothstep(0.0, 0.08, vZ), 1.0); }',
    }));
    this.beams.frustumCulled = false; this.beams.name = 'beams'; this.beams.renderOrder = 5;
  }

  /** Track everyone in the district from the rules' state. `dt` in seconds, for the smoothing. */
  update(s: DeepReadonly<SimState>, dt: number, timeS: number, frame: number) {
    this.U.uTime.value = timeS;
    let i = 0, b = 0;
    const k = 1 - Math.exp(-dt * 14);
    const put = (key: string, x: number, y: number, kind: CrowdKind, col: THREE.Color, skin: THREE.Color, badge: number, torch: boolean) => {
      if (i >= MAX) return;
      const wx = x * T + T / 2, wz = y * T + T / 2;
      let d = this.disp.get(key);
      if (!d || Math.hypot(d.x - wx, d.z - wz) > 4) { d = { x: wx, z: wz, h: 0, speed: 0, seen: frame }; this.disp.set(key, d); }
      const dx = wx - d.x, dz = wz - d.z, dist = Math.hypot(dx, dz);
      d.x += dx * k; d.z += dz * k; d.seen = frame;
      const v = dt > 0 ? (dist * k) / dt : 0;
      d.speed += (Math.min(1.5, v / 3) - d.speed) * Math.min(1, dt * 8);
      if (dist > 0.02) { const want = Math.atan2(dx, dz); let dh = want - d.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); d.h += dh * Math.min(1, dt * 10); }
      const o = this.aOff.array as Float32Array, c = this.aCol.array as Float32Array, sk = this.aSkin.array as Float32Array, m = this.aMisc.array as Float32Array;
      o[i * 4] = d.x; o[i * 4 + 1] = d.z; o[i * 4 + 2] = d.h; o[i * 4 + 3] = (key.length * 0.137 + key.charCodeAt(key.length - 1) * 0.031) % 1;
      c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
      sk[i * 3] = skin.r; sk[i * 3 + 1] = skin.g; sk[i * 3 + 2] = skin.b;
      m[i * 4] = kind; m[i * 4 + 1] = d.speed; m[i * 4 + 2] = badge; m[i * 4 + 3] = 1;
      i++;
      if (torch && b < 16) { const bo = this.bOff.array as Float32Array; bo[b * 3] = d.x; bo[b * 3 + 1] = d.z; bo[b * 3 + 2] = d.h; b++; }
    };
    const tmp = new THREE.Color(), corp = new THREE.Color(0x0c0c10);
    if (!s.travel) {
      for (const n of s.npcs) {
        const md = mood(s as SimState, n as never);
        const badge = md === 'hostile' ? 0.0 : md === 'suspicious' ? 0.09 : md === 'loyal' ? 0.38 : md === 'friendly' ? 0.53 : -1;
        tmp.setHex(OUTFIT[n.role] ?? 0x444444).offsetHSL(((n.id * 0.137) % 0.2) - 0.1, 0, ((n.id * 0.07) % 0.1) - 0.05);
        put(`n${n.id}`, n.pos.x, n.pos.y, 0, tmp, SKIN[n.app.skin % SKIN.length], badge, false);
      }
      for (const h of huntersHere(s as SimState)) {
        put(`h${h.id}`, h.pos.x, h.pos.y, 1, corp, SKIN[h.app.skin % SKIN.length], h.mode === 'chase' ? 0.0 : h.mode === 'investigate' ? 0.09 : -1, torchOn(s as SimState, h as never));
      }
      for (const r of s.rivals ?? []) {
        if (r.d !== s.d || (r as { caughtAt?: number }).caughtAt !== undefined) continue;
        put(`r${r.id}`, r.at.x, r.at.y, 2, new THREE.Color(HOODS[r.hood]?.c ?? '#888'), SKIN[r.id % SKIN.length], -1, false);
      }
    }
    for (const [key, d] of this.disp) if (d.seen !== frame) this.disp.delete(key);
    this.count = i;
    this.geo.instanceCount = i; this.beamGeo.instanceCount = b;
    for (const a of [this.aOff, this.aCol, this.aSkin, this.aMisc, this.bOff]) { a.clearUpdateRanges(); a.needsUpdate = true; }
  }

  /** Smoothed screen position of a hunter (for the catch camera). */
  where(key: string) { return this.disp.get(key); }
}

/** You: the skinned GLB runner from the asset pipeline, LOD0 near, walk/idle cross-faded by speed. */
export class Runner {
  readonly root = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private walk: THREE.AnimationAction; private idle: THREE.AnimationAction;
  private hoodie: THREE.MeshStandardMaterial | null = null;
  readonly pos = new THREE.Vector3();
  heading = 0;
  speed = 0;
  private placed = false;

  constructor(gltf: GLTF) {
    const model = cloneSkinned(gltf.scene);
    // Keep LOD0 only: the camera never gets far enough for LOD1/2 to pay off on the hero, and each LOD is 6 draws.
    model.traverse((o) => {
      if (/_LOD[12]$/.test(o.name)) o.visible = false;
      const m = o as THREE.SkinnedMesh;
      if (m.isMesh) {
        m.castShadow = true; m.frustumCulled = false;
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat.name === 'hoodie') { this.hoodie = mat.clone(); m.material = this.hoodie; }
      }
    });
    this.root.add(model);
    this.root.name = 'runner';
    this.mixer = new THREE.AnimationMixer(model);
    const clip = (n: string) => gltf.animations.find((a) => a.name === n) ?? gltf.animations[0];
    this.walk = this.mixer.clipAction(clip('walk')); this.idle = this.mixer.clipAction(clip('idle'));
    this.walk.play(); this.idle.play();
    this.walk.setEffectiveWeight(0); this.idle.setEffectiveWeight(1);
  }

  setHood(hex: string | null) { if (this.hoodie) this.hoodie.color.set(hex ?? '#2a2a30'); }

  update(s: DeepReadonly<SimState>, dt: number, hoodHex: string) {
    const r = s.runner;
    const wx = r.pos.x * T + T / 2, wz = r.pos.y * T + T / 2;
    if (!this.placed || this.pos.distanceTo(new THREE.Vector3(wx, 0, wz)) > 4) { this.pos.set(wx, 0, wz); this.placed = true; }
    const k = 1 - Math.exp(-dt * 14);
    const dx = wx - this.pos.x, dz = wz - this.pos.z, dist = Math.hypot(dx, dz);
    this.pos.x += dx * k; this.pos.z += dz * k;
    const v = dt > 0 ? (dist * k) / dt : 0;
    this.speed += (Math.min(1.6, v / 3) - this.speed) * Math.min(1, dt * 8);
    if (dist > 0.02) { const want = Math.atan2(dx, dz); let dh = want - this.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); this.heading += dh * Math.min(1, dt * 10); }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
    this.root.visible = !r.hiding && !s.travel;
    this.setHood(r.look === 'hacker' ? hoodHex : `#${new THREE.Color(OUTFIT[r.look] ?? 0x333333).getHexString()}`);
    const w = Math.min(1, this.speed * 1.4);
    this.walk.setEffectiveWeight(w); this.idle.setEffectiveWeight(1 - w);
    this.walk.timeScale = 0.6 + this.speed * 0.9;
    this.mixer.update(dt);
  }
}
