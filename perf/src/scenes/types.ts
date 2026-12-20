import type { TierCfg } from '../tiers';
/** What the harness needs from a scene. Thread 3/4/6 scenes implement this to be measured. */
export type BenchScene = {
  name: string;
  /** Apply a quality tier (called at start and by the auto-scaler). */
  setTier(cfg: TierCfg): void;
  /** Canvas size in CSS pixels. */
  resize(w: number, h: number): void;
  /** Update and render one frame at time `t` (ms since start). Must be deterministic in `t`. */
  frame(t: number): void;
  dispose(): void;
};
