// The Three.js presentation of a run: thread 4's NeonRenderer (post, rain, probe, tiers, auto-scaling) drawing a
// district built from the rules (world3d), the people in it (actors), the follow camera and the map markers.
// Implements the `Renderer` seam of core/src/api.ts: it reads state, never changes it.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { NeonRenderer } from '../../render/src/neon';
import { TIER, type TierName } from '../../render/src/tiers';

// The follow camera only ever needs the moon's shadow 26 m around the runner: a 1024 map is 5 cm per texel there.
// At 2048 the shadow map plus three's depth copy cost 32 MB, which broke the 50 MB budget on high (measured by
// perf/src/gltrack.ts). The plan in tiers.ts doesn't count shadow maps; the street-block demo of thread 4 has the
// same gap (follow-up noted in the PR).
TIER.high.shadow = 1024;
import type { CoreEvent, DeepReadonly, QualityTier, RenderStats, Renderer } from '../../../core/src/api';
import type { District } from '../../../core/src/city';
import { CITY } from '../../../core/src/city';
import { exitOpen, huntersHere, type SimState } from '../../../core/src/sim';
import { nightK } from '../../../core/src/night';
import { Crowd, Runner } from './actors';
import { buildDistrict, disposeDistrict, placeLights, T } from './world3d';
import runnerUrl from '../../assets/dist/runner.glb?url';

type DistrictBlock = ReturnType<typeof buildDistrict>;

/** Map rings on the ground: clue rumours, the exit, the last ping, your walk target. One instanced draw. */
class Rings {
  readonly mesh: THREE.Mesh;
  private geo: THREE.InstancedBufferGeometry;
  private a: THREE.InstancedBufferAttribute; // x, z, radius, hue
  private b: THREE.InstancedBufferAttribute; // strength, pulse, filled, 0
  private U = { uTime: { value: 0 } };
  n = 0;
  constructor() {
    const q = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(32 * 4), 4); this.a.setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(32 * 4), 4); this.b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', this.a); g.setAttribute('aB', this.b); g.instanceCount = 0;
    this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aA, aB; varying vec2 vP; varying vec4 vA; varying vec4 vB;
        void main() { vP = position.xz; vA = aA; vB = aB; vec3 p = vec3(position.x * aA.z + aA.x, 0.22, position.z * aA.z + aA.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vP; varying vec4 vA; varying vec4 vB;
        void main() { float r = length(vP); if (r > 1.0) discard;
          vec3 c = vA.w < 0.0 ? vec3(1.0) : clamp(abs(mod(vA.w * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
          float px = min(0.3, 0.09 / vA.z);
          float ring = smoothstep(1.0, 1.0 - px, r) * smoothstep(1.0 - px * 3.0, 1.0 - px, r);
          float pulse = vB.y > 0.0 ? 0.6 + 0.4 * sin(uTime * 4.0) : 1.0;
          float sweep = vB.y > 0.0 ? smoothstep(0.08, 0.0, abs(fract(uTime * 0.5) - r)) * 0.6 : 0.0;
          float fill = vB.z * 0.12 * (1.0 - r);
          gl_FragColor = vec4(c * (ring + sweep + fill) * vB.x * pulse * 2.0, 1.0); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.name = 'rings';
  }
  begin(t: number) { this.n = 0; this.U.uTime.value = t; }
  add(x: number, z: number, r: number, hue: number, strength = 1, pulse = false, filled = false) {
    if (this.n >= 32) return;
    const i = this.n++, A = this.a.array as Float32Array, B = this.b.array as Float32Array;
    A.set([x, z, r, hue], i * 4); B.set([strength, pulse ? 1 : 0, filled ? 1 : 0, 0], i * 4);
  }
  end() { this.geo.instanceCount = this.n; this.a.needsUpdate = true; this.b.needsUpdate = true; }
}

export const HUE = { cyan: 0.53, green: 0.38, red: 0.0, violet: 0.76, white: -1, amber: 0.09 };

export class Stage implements Renderer<HTMLCanvasElement> {
  readonly neon: NeonRenderer;
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.3, 220);
  readonly focus = new THREE.Vector3();
  readonly crowd = new Crowd();
  readonly rings = new Rings();
  runner: Runner | null = null;
  block: DistrictBlock | null = null;
  private dyn = new THREE.Group();
  private districtRef: unknown = null;
  /** Camera: yaw from the south-east (doors face the camera, decision 137), pitch, distance (zoomable). */
  yaw = Math.PI / 4; pitch = 0.9; dist = 21;
  /** A short close-up when the run ends (catch or escape). */
  private beat: { t0: number; kind: string } | null = null;
  private frameNo = 0;
  private lastLights = 0;
  private pingAt: { x: number; z: number; r: number; t: number } | null = null;
  /** Orbit for the title screen. */
  orbit = false;

  /** Real seconds of frames the auto-scaler ignores after start and after each district load (shader compiles,
   *  Safari's slow first seconds). Without it, iOS auto dropped to low and stayed there (perf harness, PR #72). */
  static GRACE_S = 4;
  private graceUntil = -1;

  constructor(canvas: HTMLCanvasElement, quality: TierName | 'auto', start: TierName, phone = false) {
    // Phones are capped at mid: high measured over 50 MB GPU on phone viewports (perf harness, PR #72).
    if (phone && quality === 'high') quality = 'mid';
    if (phone && start === 'high') start = 'mid';
    this.neon = new NeonRenderer({ canvas, quality, start });
    const sc = this.neon.scaler as unknown as { sample: (dt: number, now: number) => unknown; blocked: Partial<Record<TierName, number>> };
    if (phone) sc.blocked.high = Infinity;
    const sample = sc.sample.bind(sc);
    sc.sample = (dt, now) => {
      if (this.graceUntil < 0) this.graceUntil = now + Stage.GRACE_S;
      return now < this.graceUntil ? null : sample(dt, now);
    };
    this.dyn.add(this.crowd.mesh, this.crowd.beams, this.rings.mesh);
    this.neon.scene.add(this.dyn);
    this.dyn.traverse((o) => o.layers.enable(1));
  }

  /** Load the runner (KTX2 + meshopt, as the asset pipeline ships it). */
  async loadAssets(basisPath: string) {
    const ktx2 = new KTX2Loader().setTranscoderPath(basisPath).detectSupport(this.neon.renderer);
    const loader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
    const gltf: GLTF = await loader.loadAsync(runnerUrl);
    this.runner = new Runner(gltf);
    this.runner.root.traverse((o) => o.layers.enable(1));
    this.dyn.add(this.runner.root);
    ktx2.dispose();
  }

  mount() { /* the canvas is given to NeonRenderer at construction */ }

  loadDistrict(d: DeepReadonly<District>) {
    const old = this.block;
    this.block = buildDistrict(d);
    this.neon.setBlock(this.block);
    if (old) disposeDistrict(old);
    this.districtRef = d;
    this.graceUntil = -1; // restart the grace period: new district, new shaders and probe
  }

  resize(w: number, h: number) { this.neon.resize(w, h); }
  setQuality(t: QualityTier) { this.neon.scaler.tier = t; this.neon.resize(innerWidth, innerHeight); }
  stats(): RenderStats {
    const s = this.neon.stats;
    return { frameMs: s?.frameMs ?? 0, drawCalls: s?.calls ?? 0, triangles: s?.tris ?? 0, gpuBytes: (s?.gpuMB ?? 0) * 1048576, tier: s?.tier ?? 'mid' };
  }
  dispose() { if (this.block) disposeDistrict(this.block); this.neon.renderer.dispose(); }

  zoom(d: number) { this.dist = Math.max(12, Math.min(44, this.dist * (1 + d * 0.08))); }

  /** Draw a frame of the run. `dt` real seconds, `timeS` real clock for shaders. */
  draw(state: DeepReadonly<SimState>, events: readonly CoreEvent[], _alpha = 0, dt = 1 / 60, timeS = 0) {
    const s = state as SimState;
    if (CITY[s.d] !== this.districtRef || !this.block) this.loadDistrict(CITY[s.d]);
    const b = this.block!;
    this.frameNo++;
    for (const e of events) {
      if (e.type === 'ping' && e.d === s.d) this.pingAt = { x: e.at.x * T, z: e.at.y * T, r: e.r * T, t: timeS };
      if (e.type === 'end') this.beat = { t0: timeS, kind: e.kind };
    }
    this.runner?.update(s, dt, this.hood);
    this.crowd.update(s, dt, timeS, this.frameNo);
    const rp = this.runner?.pos ?? new THREE.Vector3(s.runner.pos.x * T, 0, s.runner.pos.y * T);
    if (this.orbit) this.focus.set(b.size.x / 2 + 2, 0, b.size.z / 2 + 2);
    else this.focus.lerp(rp, this.focus.lengthSq() === 0 ? 1 : 1 - Math.exp(-dt * 6));
    // Markers.
    this.rings.begin(timeS);
    for (const c of s.clues) if (c.d === s.d && c.known) this.rings.add(c.hint.x * T, c.hint.y * T, c.r * T, HUE.cyan, 0.7, true, true);
    if (exitOpen(s) && s.exit.d === s.d) this.rings.add(s.exit.at.x * T, s.exit.at.y * T, 3, HUE.green, 1.2, true, true);
    if (this.pingAt && timeS - this.pingAt.t < 6) this.rings.add(this.pingAt.x, this.pingAt.z, this.pingAt.r, HUE.red, 1 - (timeS - this.pingAt.t) / 6, true, true);
    if (s.hideout && s.d === s.setup?.start) this.rings.add(s.hideout.door.x * T, s.hideout.door.y * T, 1.6, HUE.violet, 0.6);
    // You: a ring in your hoodie colour under your feet, so you never lose yourself in a crowd at night.
    if (this.runner && !s.runner.hiding && !s.travel) this.rings.add(this.runner.pos.x, this.runner.pos.z, 0.7, this.hoodHue, 1.0, false, false);
    const q = s.runner.queue[0];
    const goal = q ? (q.kind === 'walk' ? q.to : q.kind === 'spot' ? q.at : null) : null;
    if (goal) this.rings.add(goal.x * T + T / 2, goal.y * T + T / 2, 0.7, HUE.white, 0.8);
    for (const h of huntersHere(s)) if (h.mode === 'chase') { const w = this.crowd.where(`h${h.id}`); if (w) this.rings.add(w.x, w.z, 0.9, HUE.red, 0.9, true); }
    this.rings.end();
    // Look by time of day: the neon noir night, an overcast grey day (rules keep their own clock and light).
    const day = 1 - nightK(s.t);
    this.setDay(day);
    this.place(dt, timeS);
    if (timeS - this.lastLights > 0.25) { this.lastLights = timeS; placeLights(b, this.focus); }
    this.neon.frame(this.camera, timeS, dt * 1000, this.focus);
  }

  hood = '#d42bb8';
  private get hoodHue() { const hsl = { h: 0, s: 0, l: 0 }; new THREE.Color(this.hood).getHSL(hsl); return hsl.s < 0.15 ? -1 : hsl.h; }

  private setDay(day: number) {
    const b = this.block!, L = this.neon.pipe.look;
    b.U.uDay.value = day * 0.45;
    const hemi = b.root.getObjectByName('hemi') as THREE.HemisphereLight | undefined;
    if (hemi) hemi.intensity = 0.55 + day * 1.2;
    b.moon.intensity = 0.35 + day * 0.9;
    L.skyHorizon.setRGB(0.06 + day * 0.18, 0.03 + day * 0.2, 0.09 + day * 0.22);
    L.skyTop.setRGB(0.006 + day * 0.12, 0.006 + day * 0.13, 0.018 + day * 0.16);
    L.fogColor.setRGB(0.018 + day * 0.12, 0.02 + day * 0.13, 0.045 + day * 0.14);
    L.exposure = 1.2 + day * 0.1;
    L.fogDensity = 0.022 * (1 - day * 0.45);
  }

  /** Follow camera from the south-east; a slow close-up when the run ends; a wide orbit on the title. */
  private place(dt: number, timeS: number) {
    const c = this.camera, aspect = innerWidth / Math.max(1, innerHeight);
    c.aspect = aspect; c.fov = aspect < 0.8 ? 58 : 42; c.updateProjectionMatrix();
    let dist = this.dist * (aspect < 0.8 ? 1.15 : 1), pitch = this.pitch, yaw = this.yaw;
    if (this.orbit) { yaw = Math.PI / 4 + timeS * 0.04; dist = 34; pitch = 0.8; }
    if (this.beat) { const k = Math.min(1, (timeS - this.beat.t0) / 1.4); const e = k * k * (3 - 2 * k); dist = this.dist + (9 - this.dist) * e; pitch = this.pitch + (0.45 - this.pitch) * e; yaw += e * 0.5; }
    const target = this.focus.clone().add(new THREE.Vector3(0, 1.0, 0));
    const want = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(target);
    if (this.frameNo <= 2 || this.orbit) c.position.copy(want); else c.position.lerp(want, 1 - Math.exp(-dt * 5));
    c.lookAt(target);
    const b = this.block!;
    b.U.uFocus.value.copy(this.focus); b.U.uCam.value.copy(c.position); b.U.uCut.value = 1;
    // Moon shadows follow the action.
    b.moon.position.copy(this.focus).add(new THREE.Vector3(-20, 40, 15)); b.moon.target.position.copy(this.focus); b.moon.target.updateMatrixWorld();
  }

  resetBeat() { this.beat = null; this.pingAt = null; }

  /** Project a screen point onto the ground (y 0), in tiles. */
  pick(x: number, y: number): { x: number; y: number } | null {
    const ndc = new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.1), p)) return null;
    return { x: Math.floor(p.x / T), y: Math.floor(p.z / T) };
  }
}
