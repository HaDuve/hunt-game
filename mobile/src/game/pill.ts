// When the mark on the city says its words (HUD audit, problem 3). Past every shop front a full pill came and went, so while
// you walk it is only its circle: the icon in the edge colour, which takes the same tap. The words come once you stand, or at
// once when they matter.
import { huntersHere, type Need, type SimState } from '../../../src/survival/sim';
import type { GameMark } from './game';

/** How long you stand (real ms) before the circle opens into the pill. */
export const PILL_STILL_MS = 400;
/** At or below this a need is low: its tube shows on the console, and a step that fills it says so at once. */
export const NEED_LOW = 55;
/** Below this many design points of screen height the pill stands beside you, not over your head. */
export const PILL_BESIDE = 420;

/** A hunter looks at you or is after you. */
const watched = (s: SimState) => huntersHere(s).some((h) => h.mode === 'chase' || !!h.check || h.suspicion > 5);
const low = (s: SimState, k: Need) => s.runner.needs[k] <= NEED_LOW;
/** `still`: ms since your last step on the street. */
export function pillFull(s: SimState, m: Pick<GameMark, 'on' | 'hover' | 'chat' | 'progress' | 'going' | 'step' | 'stay'>, still: number): boolean {
  const p = m.step.preview;
  // The way out of what you are in the middle of (decision 247) never hides behind a circle.
  if (m.stay || m.step.id === 'up' || m.step.id === 'flee') return true;
  return !m.on || !!m.hover || !!m.chat || (m.progress !== null && !m.going) || still >= PILL_STILL_MS
    || (!!p?.need && low(s, p.need)) || (!!p?.also && low(s, 'hunger')) || watched(s);
}
