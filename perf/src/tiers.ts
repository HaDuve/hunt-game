// Quality tiers (low, mid, high) and the auto-scaler that moves between them at runtime.
// Thread 4 (rendering) owns the look; this file owns the knobs the harness measures, so both can share it.

export type Tier = 'low' | 'mid' | 'high';
export const TIERS: Tier[] = ['low', 'mid', 'high'];

export type TierCfg = {
  /** Cap on devicePixelRatio; the biggest single lever on fill rate and render-target memory. */
  dprCap: number;
  /** Post stack: none renders straight to the canvas; bloom runs UnrealBloom at `bloomScale` of the canvas. */
  post: 'none' | 'bloom';
  bloomScale: number;
  /** Rain streaks (one draw call, animated in the vertex shader). */
  rain: number;
  /** Dynamic point lights (neon spill, lamps). Forward shading cost grows with each. */
  lights: number;
  /** Side of the procedural facade/asphalt textures. They are uncompressed RGBA8 stand-ins (4 B/texel); thread 3's
   *  KTX2 assets transcode to ASTC/ETC2/BC7 at ~1 B/texel, so a 512 here costs what a 1024 KTX2 texture will. */
  texSize: number;
  /** Fake volumetric light cones under street lamps (additive, one instanced draw). */
  shafts: boolean;
  antialias: boolean;
};

export const TIER_CFG: Record<Tier, TierCfg> = {
  low: { dprCap: 1, post: 'none', bloomScale: 0, rain: 1500, lights: 2, texSize: 512, shafts: false, antialias: false },
  mid: { dprCap: 1.5, post: 'bloom', bloomScale: 0.5, rain: 4000, lights: 4, texSize: 512, shafts: true, antialias: false },
  high: { dprCap: 2, post: 'bloom', bloomScale: 1, rain: 9000, lights: 8, texSize: 512, shafts: true, antialias: false },
};

/**
 * Moves one tier down when the recent p90 frame cost or interval says the device cannot hold 60 fps,
 * and one tier up after a long stretch of headroom. Hysteresis keeps it from flapping.
 */
export class AutoTier {
  private work: number[] = [];
  private gaps: number[] = [];
  private calm = 0;
  private winStart = -1;
  /** Highest tier allowed; lowered when a raise blew the memory budget. */
  ceiling: Tier = 'high';
  changes: { atMs: number; from: Tier; to: Tier; why: string }[] = [];
  constructor(public tier: Tier, private window = 60) {}

  /** Returns the new tier when it changes, else null. */
  push(nowMs: number, workMs: number, intervalMs: number): Tier | null {
    this.work.push(workMs); this.gaps.push(intervalMs);
    if (this.winStart < 0) this.winStart = nowMs;
    // A window is `window` frames or one second, whichever comes first (slow devices must not wait 10 s to react).
    if (this.work.length < this.window && !(nowMs - this.winStart >= 1000 && this.work.length >= 10)) return null;
    this.winStart = nowMs;
    const p90 = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.9)];
    const w = p90(this.work), g = p90(this.gaps);
    this.work = []; this.gaps = [];
    const i = TIERS.indexOf(this.tier);
    let to: Tier | null = null, why = '';
    if ((w > 13 || g > 18.5) && i > 0) { to = TIERS[i - 1]; why = `p90 cost ${w.toFixed(1)} ms, interval ${g.toFixed(1)} ms`; this.calm = 0; }
    else if (w < 6 && g < 17.5) { if (++this.calm >= 3 && i < TIERS.indexOf(this.ceiling)) { to = TIERS[i + 1]; why = `headroom: p90 cost ${w.toFixed(1)} ms`; this.calm = 0; } }
    else this.calm = 0;
    if (!to) return null;
    this.changes.push({ atMs: Math.round(nowMs), from: this.tier, to, why });
    this.tier = to;
    return to;
  }

  /** The tier just raised to does not fit (e.g. GPU memory): go back down and never try it again. */
  revert(nowMs: number, why: string): Tier {
    const i = TIERS.indexOf(this.tier);
    const to = TIERS[Math.max(0, i - 1)];
    this.ceiling = to;
    this.changes.push({ atMs: Math.round(nowMs), from: this.tier, to, why });
    this.tier = to; this.calm = 0;
    return to;
  }
}
