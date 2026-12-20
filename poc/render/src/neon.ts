// NeonRenderer: the one entry point thread 6 (vertical slice) uses. It owns the WebGL2 renderer, the post pipeline,
// the reflection probe, the weather and the auto-scaler; the game hands it a scene and a camera each frame.
import * as THREE from 'three';
import { NeonPipeline } from './pipeline';
import { Weather } from './rain';
import { AutoScaler, BUDGET, TIER, plan, type Plan, type TierName } from './tiers';
import { assetBytes, type Block } from './scene';

export type NeonOpts = {
  canvas: HTMLCanvasElement;
  /** Use this renderer instead of creating one on `canvas` (its settings are adjusted for the pipeline). */
  renderer?: THREE.WebGLRenderer;
  /** 'auto' starts at `start` and lets the scaler move; a tier name pins it. */
  quality: TierName | 'auto';
  start?: TierName;
  /** Override the device pixel ratio (tests). */
  dpr?: number;
};

export type FrameStats = {
  tier: TierName; resScale: number; dpr: number; width: number; height: number; samples: number;
  calls: number; sceneCalls: number; shadow: number; fmt: string; tris: number; frameMs: number; cpuMs: number; gpuMB: number; targetsMB: number; assetsMB: number;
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
  private probeSize = 0;
  private assetsMB = 0;
  private cssW = 0; private cssH = 0;
  private born = performance.now();
  /** Callbacks for tier changes (the HUD shows them). */
  onChange: ((p: Plan, why: string) => void) | null = null;

  constructor(private o: NeonOpts) {
    this.renderer = o.renderer ?? new THREE.WebGLRenderer({ canvas: o.canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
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
    const p = plan(name, this.cssW, this.cssH, this.deviceDpr(), this.scaler.resScale, this.assetsMB, this.pipe.fmt);
    this.plan = p;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(p.width, p.height, false);
    this.pipe.configure(name, p.width, p.height, p.samples);
    // Shadows.
    const sh = p.shadow > 0;
    this.renderer.shadowMap.enabled = sh;
    const moon = this.block.moon;
    moon.castShadow = sh;
    // Free the shadow map when it is off or resized (three.js would keep it allocated).
    if (moon.shadow.map && (!sh || moon.shadow.mapSize.x !== p.shadow)) { moon.shadow.map.depthTexture?.dispose(); moon.shadow.map.dispose(); moon.shadow.map = null; }
    if (sh) moon.shadow.mapSize.set(p.shadow, p.shadow);
    this.weather.setTier(t.rain, t.splashes, t.cones);
    this.block.U.uSSR.value = t.ssr ? 1 : 0;
    this.pipe.look.ssrStrength = t.ssr ? 1 : 0;
    // Probe: rebuilt when its size changes.
    if (!this.probeRT || this.probeSize !== t.probe) this.buildProbe(t.probe);
    this.onChange?.(p, why);
  }


  /**
   * Render the box-projected reflection probe once (static: the signs' flicker is not worth 6 scene renders a frame),
   * prefilter it into a PMREM cube, and free the capture target, so only the PMREM stays in GPU memory.
   */
  buildProbe(size: number) {
    const b = this.block!;
    this.probeRT?.dispose(); this.probeRT = null;
    b.setEnv(null);
    const capture = new THREE.WebGLCubeRenderTarget(size, { type: this.pipe.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType });
    const cam = new THREE.CubeCamera(0.1, 120, capture);
    cam.position.copy(b.probePos);
    // Rain, cones and the ground (layer 1) are hidden from the capture.
    const hidden: THREE.Object3D[] = [];
    this.scene.traverse((x) => { if (x.layers.isEnabled(1)) { hidden.push(x); x.layers.disable(0); } });
    const bg = this.scene.background; this.scene.background = new THREE.Color(0.03, 0.02, 0.06);
    cam.update(this.renderer, this.scene);
    this.scene.background = bg;
    for (const x of hidden) x.layers.enable(0);
    const gen = new THREE.PMREMGenerator(this.renderer);
    this.probeRT = gen.fromCubemap(capture.texture) as unknown as THREE.WebGLCubeRenderTarget;
    gen.dispose(); capture.dispose();
    this.probeSize = size;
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
    // The first 3 s are shader compiles and cold-start hitches (Safari on iOS): never judge the device on them.
    if (this.auto && performance.now() - this.born > 3000) {
      const ev = this.scaler.sample(dtMs, timeS);
      if (ev) this.applyTier(ev.kind === 'tier' ? `tier -> ${ev.tier}` : `res ${ev.resScale}`);
    }
    const p = this.plan;
    this.stats = {
      tier: this.scaler.tier, resScale: this.scaler.resScale, dpr: p.dpr, width: p.width, height: p.height, samples: p.samples,
      shadow: p.shadow, fmt: this.pipe.fmt, calls: this.pipe.stats.calls, sceneCalls: this.pipe.stats.sceneCalls, tris: this.pipe.stats.tris,
      frameMs: this.scaler.frameMs || dtMs, cpuMs, targetsMB: p.targetsMB, assetsMB: this.assetsMB,
      gpuMB: p.targetsMB + this.assetsMB,
    };
  }

  /** Step down a tier now (the harness calls this when measured GPU memory breaks the budget). */
  forceDown(timeS: number, why: string) {
    const ev = this.scaler.forceDown(timeS, why);
    if (ev) this.applyTier(`forced: ${why}`);
  }

  budget() {
    const s = this.stats;
    return { frame: s.frameMs < BUDGET.frameMs + 0.7, calls: s.calls < BUDGET.drawCalls, gpu: s.gpuMB < BUDGET.gpuMB };
  }
}
