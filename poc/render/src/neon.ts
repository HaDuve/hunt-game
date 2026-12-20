// NeonRenderer: the one entry point thread 6 (vertical slice) uses. It owns the WebGL2 renderer, the post pipeline,
// the reflection probe, the weather and the auto-scaler; the game hands it a scene and a camera each frame.
import * as THREE from 'three';
import { NeonPipeline } from './pipeline';
import { Weather } from './rain';
import { AutoScaler, BUDGET, TIER, plan, type Plan, type TierName } from './tiers';
import { assetBytes, type Block } from './scene';

export type NeonOpts = {
  canvas: HTMLCanvasElement;
  /** 'auto' starts at `start` and lets the scaler move; a tier name pins it. */
  quality: TierName | 'auto';
  start?: TierName;
  /** Override the device pixel ratio (tests). */
  dpr?: number;
};

export type FrameStats = {
  tier: TierName; resScale: number; dpr: number; width: number; height: number; samples: number;
  calls: number; sceneCalls: number; tris: number; frameMs: number; cpuMs: number; gpuMB: number; targetsMB: number; assetsMB: number;
};

export class NeonRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly pipe: NeonPipeline;
  readonly weather = new Weather();
  readonly scaler: AutoScaler;
  readonly auto: boolean;
  block: Block | null = null;
  scene = new THREE.Scene();
  plan!: Plan;
  stats!: FrameStats;
  private probeRT: THREE.WebGLCubeRenderTarget | null = null;
  private probeCam: THREE.CubeCamera | null = null;
  private assetsMB = 0;
  private cssW = 0; private cssH = 0;
  /** Callbacks for tier changes (the HUD shows them). */
  onChange: ((p: Plan, why: string) => void) | null = null;

  constructor(private o: NeonOpts) {
    this.renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the composite pass encodes sRGB itself
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.pipe = new NeonPipeline(this.renderer);
    this.auto = o.quality === 'auto';
    this.scaler = new AutoScaler(o.quality === 'auto' ? o.start ?? 'mid' : o.quality);
    this.scene.add(this.weather.group);
  }

  setBlock(b: Block) {
    if (this.block) this.scene.remove(this.block.root);
    this.block = b; this.scene.add(b.root);
    this.weather.setCones(b.cones);
    for (const o of [this.weather.group]) o.traverse((x) => x.layers.set(1));
    for (const o of b.noProbe) o.traverse((x) => x.layers.enable(1));
    this.assetsMB = assetBytes(b.root) / (1024 * 1024);
    this.applyTier('init');
  }

  resize(cssW: number, cssH: number) { this.cssW = cssW; this.cssH = cssH; this.applyTier('resize'); }

  private deviceDpr() { return this.o.dpr ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1); }

  private applyTier(why: string) {
    if (!this.cssW || !this.block) return;
    const name = this.scaler.tier, t = TIER[name];
    const p = plan(name, this.cssW, this.cssH, this.deviceDpr(), this.scaler.resScale, this.assetsMB + this.probeMB(t.probe), this.pipe.hdr);
    this.plan = p;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(p.width, p.height, false);
    this.pipe.configure(name, p.width, p.height, p.samples);
    // Shadows.
    const sh = t.shadow > 0;
    this.renderer.shadowMap.enabled = sh;
    const moon = this.block.moon;
    moon.castShadow = sh;
    if (sh && moon.shadow.mapSize.x !== t.shadow) { moon.shadow.map?.dispose(); moon.shadow.map = null; moon.shadow.mapSize.set(t.shadow, t.shadow); }
    this.weather.setTier(t.rain, t.splashes, t.cones);
    this.block.U.uSSR.value = t.ssr ? 1 : 0;
    this.pipe.look.ssrStrength = t.ssr ? 1 : 0;
    // Probe: rebuilt when its size changes.
    if (!this.probeRT || this.probeRT.width !== t.probe) this.buildProbe(t.probe);
    this.onChange?.(p, why);
  }

  private probeMB(size: number) { return (6 * size * size * (8 * 4 / 3 + 4) + 6 * 256 * 256 * 8 * 4 / 3) / (1024 * 1024); }

  /** Render the box-projected reflection probe once (static: the signs' flicker is not worth 6 scene renders a frame). */
  buildProbe(size: number) {
    const b = this.block!;
    this.probeRT?.dispose();
    this.probeRT = new THREE.WebGLCubeRenderTarget(size, { type: this.pipe.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.probeCam = new THREE.CubeCamera(0.1, 120, this.probeRT);
    this.probeCam.position.copy(b.probePos);
    this.probeCam.layers.set(0);
    for (const c of this.probeCam.children) c.layers.set(0);
    b.setEnv(null);
    // Objects on layer 1 (rain, cones, the ground) are hidden from layer-0-only cameras by disabling layer 0 on them.
    const hidden: THREE.Object3D[] = [];
    this.scene.traverse((x) => { if (x.layers.isEnabled(1)) { hidden.push(x); x.layers.disable(0); } });
    const bg = this.scene.background; this.scene.background = new THREE.Color(0.03, 0.02, 0.06);
    this.probeCam.update(this.renderer, this.scene);
    this.scene.background = bg;
    for (const x of hidden) x.layers.enable(0);
    b.setEnv(this.probeRT.texture);
  }

  /** Draw one frame. `dtMs` is the time since the last frame (for the auto-scaler). */
  frame(camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, timeS: number, dtMs: number, focus: THREE.Vector3) {
    if (!this.block) return;
    const t0 = performance.now();
    const b = this.block, L = this.pipe.look;
    b.U.uTime.value = timeS; b.U.uWet.value = L.wet; b.U.uRain.value = L.rain;
    this.weather.update(timeS, focus, camera, L.rain);
    this.renderer.info.reset();
    this.pipe.render(this.scene, camera, timeS);
    const cpuMs = performance.now() - t0;
    if (this.auto) {
      const ev = this.scaler.sample(dtMs, timeS);
      if (ev) this.applyTier(ev.kind === 'tier' ? `tier -> ${ev.tier}` : `res ${ev.resScale}`);
    }
    const p = this.plan;
    this.stats = {
      tier: this.scaler.tier, resScale: this.scaler.resScale, dpr: p.dpr, width: p.width, height: p.height, samples: p.samples,
      calls: this.pipe.stats.calls, sceneCalls: this.pipe.stats.sceneCalls, tris: this.pipe.stats.tris,
      frameMs: this.scaler.frameMs || dtMs, cpuMs, targetsMB: p.targetsMB, assetsMB: this.assetsMB,
      gpuMB: p.targetsMB + this.assetsMB + this.probeMB(TIER[this.scaler.tier].probe) - (6 * TIER[this.scaler.tier].probe ** 2 * (8 * 4 / 3 + 4)) / (1024 * 1024),
    };
  }

  budget() {
    const s = this.stats;
    return { frame: s.frameMs <= BUDGET.frameMs + 0.7, calls: s.calls <= BUDGET.drawCalls, gpu: s.gpuMB <= BUDGET.gpuMB };
  }
}
