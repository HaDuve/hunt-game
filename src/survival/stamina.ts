// Hunters sprint too (decision 211). Each has their own breath and spends it by who they are and what is going on.
// Pure rules, no dice and no game state: sim.ts asks `wantsSprint` once a tick and moves the hunter.
import type { HuntRole } from './pursuit';

/** Every chase opens with a sprint, whoever is after you: down to `HUNTER_SPRINT.dash.until`. So does getting really close to
 *  you in one. After that, a hunter spends their breath in their own way, a third of them each (owner, Dec 2026, decision 312).
 *  `aggressive`: always sprints, until they are out of breath.
 *  `careful`: sprints only when they would lose sight of you.
 *  `smart`: sprints down to the last of their breath, then waits until they are rested. Never runs dry. */
export type RunStyle = 'aggressive' | 'careful' | 'smart';
export const RUN_STYLES: readonly RunStyle[] = ['aggressive', 'careful', 'smart'];

/** Distances in tiles, breath as a share of a full chest. */
export const HUNTER_SPRINT = {
  /** The opening sprint: until this much breath is left; really close is within `near` tiles, and counts again once they
   *  have been further than `reset` from you. */
  dash: { until: 0.2, near: 6, reset: 12 },
  /** Smart: from a full chest down to `stop`, then not again before `go`. */
  smart: { stop: 0.1, go: 0.8 },
  /** Careful: they would lose you if your way took you out of their sight within `ahead` game minutes. Already sprinting,
   *  they look further ahead (`on`), so they don't stop and start. */
  ahead: 3, on: 5,
  /** At least this sure it is you (0..100), or tailing you, a hunter sprints to catch up: from `from` tiles away until they
   *  are within `to`. */
  sure: 50, close: { from: 8, to: 4 },
  /** Only looking around: they start with this much breath and always keep the rest for a chase. */
  looking: { from: 0.75, to: 0.5 },
  /** Those run when where they are heading is further than this: a place in the hunt; a ping or a tip. */
  post: 6, lead: 24,
} as const;

export type SprintView = {
  mode: 'patrol' | 'investigate' | 'chase'; role?: HuntRole;
  /** Highly suspicious of you: `HUNTER_SPRINT.sure`, or tailing you. */
  sure: boolean;
  /** Tiles to you and to where they are heading. */
  gap: number; toGo: number;
  /** They have you in sight; they don't, or won't for long. */
  sees: boolean; losing: boolean;
  /** On their opening sprint, or the one up close (`dashes`). */
  dash: boolean;
  /** Breath left (0..1), whether they are getting it back (`needsRest`), and whether they are sprinting already. */
  breath: number; resting: boolean; on: boolean;
};

/** Who runs how: every third hunter, so each district has a mix. */
export const runStyle = (h: { id: number }): RunStyle => RUN_STYLES[h.id % RUN_STYLES.length];

/** Whether a hunter waits for their breath, given whether they did a moment ago. Only smart ones do. */
export const needsRest = (style: RunStyle, breath: number, was: boolean): boolean =>
  style === 'smart' && (was ? breath < HUNTER_SPRINT.smart.go : breath <= HUNTER_SPRINT.smart.stop);

/** Whether a hunter who chases you is on that sprint, given whether they were a moment ago. `starts`: the chase just began, or
 *  they just got really close. */
export const dashes = (was: boolean, starts: boolean, breath: number): boolean => (was || starts) && breath > HUNTER_SPRINT.dash.until;
/** Whether a hunter counts as really close, given whether they did a moment ago. */
export const isClose = (gap: number, sees: boolean, was: boolean): boolean => (was ? gap <= HUNTER_SPRINT.dash.reset : sees && gap <= HUNTER_SPRINT.dash.near);

/** Would this hunter sprint right now, breath allowing? */
export function wantsSprint(style: RunStyle, v: SprintView): boolean {
  const K = HUNTER_SPRINT;
  if (v.mode === 'chase' && v.dash) return true;
  if (v.mode === 'patrol' || v.resting) return false;
  if (v.mode === 'chase' || v.sure) {
    if (v.mode !== 'chase' && (v.sees ? v.gap : v.toGo) <= (v.on ? K.close.to : K.close.from)) return false;
    return style !== 'careful' || v.losing;
  }
  if (style === 'careful' || v.breath <= (v.on ? K.looking.to : K.looking.from)) return false;
  if (v.role && v.role !== 'search') return v.toGo > K.post;
  return !v.role && v.toGo > K.lead;
}
