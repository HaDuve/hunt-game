// Quality tiers, the GPU memory plan and the auto-scaler. Pure logic: no three.js, no DOM, so it is unit tested.
//
// Budgets (PoC brief): < 16 ms per frame, < 150 draw calls, < 50 MB GPU memory, on a 3-year-old mid-range phone.
// The plan keeps memory under budget by construction: per tier a cap on rendered pixels, and MSAA only where it fits.

export type TierName = 'low' | 'mid' | 'high';
export const TIERS: TierName[] = ['low', 'mid', 'high'];

export type Tier = {
  name: TierName;
  /** Upper limit on the pixel ratio of everything we draw (canvas included). The canvas is upscaled by CSS above it. */
  maxDpr: number;
  /** Upper limit on rendered pixels (width x height), whatever the screen. Keeps memory and fill rate bounded on 4K / retina. */
  maxPixels: number;
  /** Wanted MSAA samples on the HDR scene target; the memory plan lowers it if it does not fit. */
  msaa: number;
  /** Bloom chain levels (each half the last, starting at 1/4 resolution). */
  bloomLevels: number;
  /** Screen-space reflections on wet ground (half resolution). Off: the cube probe alone. */
  ssr: boolean;
  /** SSR march steps (only if ssr). */
  ssrSteps: number;
  /** Cube probe face size in pixels (box-projected reflections on low and mid, fallback for SSR misses on high). */
  probe: number;
  /** Rain streaks and splash rings (instances). */
  rain: number; splashes: number;
  /** Moon shadow map size; 0 = no shadow map (contact darkening is baked into the ground). */
  shadow: number;
  /** Fake volumetric light cones under lamps and signs. */
  cones: boolean;
  /** Film grain and colour fringe (cheap, but skipped on low). */
  lens: boolean;
};

export const TIER: Record<TierName, Tier> = {
  low: { name: 'low', maxDpr: 1, maxPixels: 0.55e6, msaa: 0, bloomLevels: 4, ssr: false, ssrSteps: 0, probe: 64, rain: 1800, splashes: 120, shadow: 0, cones: true, lens: false },
  mid: { name: 'mid', maxDpr: 1.5, maxPixels: 1.0e6, msaa: 0, bloomLevels: 5, ssr: false, ssrSteps: 0, probe: 128, rain: 3500, splashes: 260, shadow: 1024, cones: true, lens: true },
  high: { name: 'high', maxDpr: 2, maxPixels: 2.1e6, msaa: 4, bloomLevels: 5, ssr: true, ssrSteps: 24, probe: 128, rain: 6000, splashes: 400, shadow: 2048, cones: true, lens: true },
};

export const BUDGET = { frameMs: 16, drawCalls: 150, gpuMB: 50 };

/** Bytes per pixel of the formats we use. */
const HDR_BPP = 8; // RGBA16F
const LDR_BPP = 4;
const DEPTH_BPP = 4; // DEPTH_COMPONENT24 / 32F, also the MSAA depth renderbuffer per sample
const CANVAS_BPP = 8; // RGBA8 front + back buffer (no depth, no MSAA on the canvas)

export type Plan = {
  tier: TierName;
  /** Pixel ratio actually used for the renderer and every target. */
  dpr: number;
  width: number; height: number;
  samples: number;
  /** Estimated GPU memory of the render targets and canvas, in MB (scene assets are added by the caller). */
  targetsMB: number;
};

/** MB of every render target the pipeline allocates for a w x h drawing buffer. Mirrors pipeline.ts. */
export function targetsMB(t: Tier, w: number, h: number, samples: number, hdr = true, probeFaces = 6): number {
  const px = w * h, bpp = hdr ? HDR_BPP : LDR_BPP;
  let b = px * CANVAS_BPP;
  b += px * (bpp + DEPTH_BPP); // resolved scene colour + depth texture
  if (samples > 0) b += px * samples * (bpp + DEPTH_BPP); // MSAA renderbuffers
  // Bloom: down levels + (levels - 1) up levels, starting at 1/4 x 1/4 (1/16 of the pixels), each a quarter of the last.
  let lvl = px / 16, bloom = 0;
  for (let i = 0; i < t.bloomLevels; i++) { bloom += lvl * (i < t.bloomLevels - 1 ? 2 : 1); lvl /= 4; }
  b += bloom * bpp;
  if (t.ssr) b += (px / 4) * bpp; // half-res SSR
  // Cube probe: colour + depth while rendering, plus mips (x 4/3) for the rough lookups.
  b += probeFaces * t.probe * t.probe * (bpp * (4 / 3) + DEPTH_BPP);
  if (t.shadow) b += t.shadow * t.shadow * DEPTH_BPP;
  return b / (1024 * 1024);
}

/**
 * The drawing-buffer plan for a canvas of cssW x cssH CSS pixels on a screen with `deviceDpr`, at `resScale`
 * (dynamic resolution, 0.5..1). Lowers MSAA first and then pixels until targets + `assetsMB` fit the GPU budget.
 */
export function plan(name: TierName, cssW: number, cssH: number, deviceDpr: number, resScale = 1, assetsMB = 0, hdr = true, budgetMB = BUDGET.gpuMB): Plan {
  const t = TIER[name];
  let dpr = Math.min(deviceDpr, t.maxDpr) * Math.max(0.3, Math.min(1, resScale));
  const cap = Math.sqrt(t.maxPixels / Math.max(1, cssW * cssH));
  dpr = Math.min(dpr, cap);
  let samples = t.msaa;
  const size = () => [Math.max(1, Math.floor(cssW * dpr)), Math.max(1, Math.floor(cssH * dpr))];
  let [w, h] = size();
  // Leave 10% headroom for driver overhead and things we do not count.
  const room = budgetMB * 0.9 - assetsMB;
  while (targetsMB(t, w, h, samples, hdr) > room && samples > 0) samples = samples > 2 ? 2 : 0;
  while (targetsMB(t, w, h, samples, hdr) > room && dpr > 0.25) { dpr *= 0.9; [w, h] = size(); }
  return { tier: name, dpr, width: w, height: h, samples, targetsMB: targetsMB(t, w, h, samples, hdr) };
}

export type ScaleEvent = { kind: 'res'; resScale: number } | { kind: 'tier'; tier: TierName; resScale: number } | null;

export type AutoScaleOpts = {
  /** Frame time to hold, ms. 16.67 for 60 Hz. */
  targetMs: number;
  /** Dynamic-resolution floor before the tier drops. */
  minRes: number;
  /** Seconds of over-budget frames before stepping down, and of comfortable frames before stepping up. */
  downAfter: number; upAfter: number;
  /** Seconds a tier that had to be left stays blocked from being retried. */
  blockFor: number;
};

/**
 * Keeps the frame time at the target: first by dynamic resolution (steps of 0.1), then by changing tier.
 * Frame time comes from requestAnimationFrame deltas (or GPU timer queries when the browser has them). Because a
 * v-synced display never shows headroom, stepping up is a probe: if the next tier misses the target it is
 * reverted and blocked for `blockFor` seconds, so the scaler does not oscillate.
 */
export class AutoScaler {
  tier: TierName;
  resScale = 1;
  private ema = 0;
  private over = 0;
  private under = 0;
  private blocked: Partial<Record<TierName, number>> = {};
  private probing: { from: TierName; at: number } | null = null;
  readonly o: AutoScaleOpts;

  constructor(start: TierName, o: Partial<AutoScaleOpts> = {}) {
    this.tier = start;
    this.o = { targetMs: 1000 / 60, minRes: 0.7, downAfter: 1, upAfter: 6, blockFor: 30, ...o };
  }

  /** Smoothed frame time, ms. */
  get frameMs() { return this.ema; }

  /** Feed one frame. `dtMs`: this frame's time; `now`: seconds. Returns what to change, or null. */
  sample(dtMs: number, now: number): ScaleEvent {
    if (!(dtMs > 0) || dtMs > 250) return null; // tab switch, breakpoint: ignore
    const dt = dtMs / 1000;
    this.ema = this.ema ? this.ema + (dtMs - this.ema) * 0.1 : dtMs;
    const T = this.o.targetMs;
    // Over: clearly slower than the target (a 60 Hz frame that slipped to 2 v-blanks). Comfortable: hitting it.
    if (this.ema > T * 1.12) { this.over += dt; this.under = 0; } else if (this.ema < T * 1.04) { this.under += dt; this.over = 0; } else { this.over = 0; this.under = 0; }

    if (this.over >= this.o.downAfter) {
      this.over = 0; this.ema = T;
      // A probe that failed: go straight back and block the tier.
      if (this.probing) {
        this.blocked[this.tier] = now + this.o.blockFor;
        this.tier = this.probing.from; this.probing = null; this.resScale = 1;
        return { kind: 'tier', tier: this.tier, resScale: this.resScale };
      }
      if (this.resScale > this.o.minRes + 1e-6) {
        this.resScale = Math.max(this.o.minRes, +(this.resScale - 0.1).toFixed(2));
        return { kind: 'res', resScale: this.resScale };
      }
      const i = TIERS.indexOf(this.tier);
      if (i > 0) {
        this.blocked[this.tier] = now + this.o.blockFor;
        this.tier = TIERS[i - 1]; this.resScale = 1;
        return { kind: 'tier', tier: this.tier, resScale: 1 };
      }
      return null;
    }
    if (this.under >= this.o.upAfter) {
      this.under = 0;
      if (this.probing && now - this.probing.at > this.o.upAfter) this.probing = null; // the probe held
      if (this.resScale < 1 - 1e-6) {
        this.resScale = Math.min(1, +(this.resScale + 0.1).toFixed(2));
        return { kind: 'res', resScale: this.resScale };
      }
      const i = TIERS.indexOf(this.tier), next = TIERS[i + 1];
      if (next && !((this.blocked[next] ?? 0) > now)) {
        this.probing = { from: this.tier, at: now };
        this.tier = next; this.resScale = 1;
        return { kind: 'tier', tier: next, resScale: 1 };
      }
    }
    return null;
  }
}

/** Starting tier from what the device tells us, before any frame is measured. Conservative: the scaler steps up. */
export function guessTier(d: { mobile: boolean; cores: number; memoryGB?: number; webgpu?: boolean; maxTexture?: number }): TierName {
  if (d.mobile) return (d.memoryGB ?? 4) >= 6 && d.cores >= 8 ? 'mid' : 'low';
  return d.cores >= 8 || d.webgpu ? 'high' : 'mid';
}
