// The catch sequence and the ping ring (decision 163), pure data so the Game and the tests share one script.
// A catch is a freeze frame, a cold grey grade, a red target lock, then the slam headline (meaning danger).
// The old pink wash is gone. Times are milliseconds since the catch; the run still ends at the same moment as before.
import { PAL } from './dollhouse/look';
import { t } from './i18n';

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

/** How the ping's ring is stroked: an outline with a soft edge (a wider, fainter stroke under the sharp line) and no fill, in the pings' white: red is a hunter who has you. */
export type PingRing = { stroke: string; fill: null; rx: number; ry: number; alpha: number; lineWidth: number; edge: { lineWidth: number; alpha: number }; dash: [number, number]; dashOffset: number };
/** Draw parameters of the ping ring: `rx`, `ry` the ellipse radii in px, `fade` 1 → 0 over the ping's life, `now` in ms. */
export function pingRing(rx: number, ry: number, fade: number, now: number): PingRing {
  const a = Math.max(0, Math.min(1, fade));
  return { stroke: PAL.ping, fill: null, rx, ry, alpha: 0.95 * a, lineWidth: 2, edge: { lineWidth: 9, alpha: 0.22 * a }, dash: [8, 6], dashOffset: now / 50 };
}

/** How tall you are drawn, hands up: a share of the cell width on screen. */
export const BODY_TALL = 0.42;
/** The red target lock as a screen-space box (an overlay drawn in the UI layer, never into the filtered 2D canvas):
 *  `x`,`y` its centre, `R` the half size, `k` 0..1 how far it has closed, `label`. null before the lock phase.
 *  `at`: your feet on screen, height included; `tw`: the cell width on screen now. Closed, it is 1.4 times your height and holds
 *  all of you, whatever the camera does. Reduced motion: it appears already closed. */
export type LockBox = { x: number; y: number; R: number; k: number; arm: number; label: string };
export function lockBox(ms: number, at: { x: number; y: number }, tw: number, w: number, h: number, reducedMotion = false): LockBox | null {
  if (ms < CATCH.freeze + CATCH.grade) return null;
  const k = reducedMotion ? 1 : lockProgress(ms), e = 1 - Math.pow(1 - k, 3), tall = tw * BODY_TALL;
  const R = tall * 0.7 + (1 - e) * Math.max(w, h) * 0.4;
  return { x: at.x, y: at.y - tall * 0.54, R, k, arm: R * 0.35, label: k >= 1 ? t('TARGET LOCKED') : t('LOCKING {0}%', Math.round(e * 100)) };
}
