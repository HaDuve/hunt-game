import type * as THREE from 'three';
import type { Tier } from '../tiers';
/** What the harness needs from a scene. Thread 3/4/6 scenes implement this to be measured. */
export type BenchScene = {
  name: string;
  /** The renderer the scene draws with (the harness reads its GL context for timer queries and info). */
  renderer: THREE.WebGLRenderer;
  /** Current tier; with tier=auto the scene's own auto-scaler moves it (poc/render AutoScaler). */
  readonly tier: Tier;
  /** Tier changes so far, for the report. */
  readonly changes: { atMs: number; from: string; to: string; why: string }[];
  /** Step down a tier now (measured GPU memory broke the budget). */
  forceDown(tMs: number, why: string): void;
  /** Canvas size in CSS pixels. */
  resize(w: number, h: number): void;
  /** Update and render one frame at time `t` (ms since start), `dt` ms since the last. Must be deterministic in `t`. */
  frame(t: number, dt: number): void;
  dispose(): void;
};
export type SceneFactory = (canvas: HTMLCanvasElement, tier: Tier | 'auto') => BenchScene | Promise<BenchScene>;
