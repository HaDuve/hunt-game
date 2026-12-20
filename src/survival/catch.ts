// The catch sequence and the ping ring (decision 163), pure data so the Game and the tests share one script.
// A catch is a freeze frame, a cold grey grade, a red target lock, then the slam headline (meaning danger).
// The old pink wash is gone. Times are milliseconds since the catch; the run still ends at the same moment as before.
import { NEON } from './neon';

export type CatchPhase = 'freeze' | 'grade' | 'lock' | 'headline';
/** Length of each phase before the headline, which then stays up until the end card. */
export const CATCH = { freeze: 300, grade: 700, lock: 700 } as const;
export const CATCH_PHASES: readonly { phase: CatchPhase; from: number }[] = [
  { phase: 'freeze', from: 0 },
  { phase: 'grade', from: CATCH.freeze },
  { phase: 'lock', from: CATCH.freeze + CATCH.grade },
  { phase: 'headline', from: CATCH.freeze + CATCH.grade + CATCH.lock },
];
/** Which phase the catch is in `ms` after it happened. */
export function catchPhase(ms: number): CatchPhase {
  let p: CatchPhase = 'freeze';
  for (const x of CATCH_PHASES) if (ms >= x.from) p = x.phase;
  return p;
}
/** 0..1: how far the cold grey grade has come in (0 through the freeze, eased over the grade phase, 1 after). post3d.ts and the 2D filter read it. */
export function catchGrade(ms: number): number {
  const k = Math.min(1, Math.max(0, (ms - CATCH.freeze) / CATCH.grade));
  return k * k * (3 - 2 * k);
}
/** 0..1 progress of the red target lock (closing in over the lock phase). */
export function lockProgress(ms: number): number {
  return Math.min(1, Math.max(0, (ms - CATCH.freeze - CATCH.grade) / CATCH.lock));
}

/** How the ping's ring is stroked: an outline with a soft edge (a wider, fainter stroke under the sharp line) and no fill, in the danger red. */
export type PingRing = { stroke: string; fill: null; rx: number; ry: number; alpha: number; lineWidth: number; edge: { lineWidth: number; alpha: number }; dash: [number, number]; dashOffset: number };
/** Draw parameters of the ping ring: `rx`, `ry` the ellipse radii in px, `fade` 1 → 0 over the ping's life, `now` in ms. */
export function pingRing(rx: number, ry: number, fade: number, now: number): PingRing {
  const a = Math.max(0, Math.min(1, fade));
  return { stroke: NEON.danger, fill: null, rx, ry, alpha: 0.95 * a, lineWidth: 2, edge: { lineWidth: 9, alpha: 0.22 * a }, dash: [8, 6], dashOffset: now / 50 };
}
