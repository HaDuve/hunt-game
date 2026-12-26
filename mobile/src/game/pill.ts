// When the mark on the city says its words (HUD audit, problem 3). Past every shop front a full pill came and went, so while
// you walk it is only its circle: the icon in the edge colour, which takes the same tap. The words come once you stand, or at
// once when they matter.
import { huntersHere, type Need, type SimState } from '../../../src/survival/sim';
import type { GameMark } from './game';
import type { Box } from '../../../src/survival/dollhouse/bubbles';

/** How long you stand (real ms) before the circle opens into the pill. */
export const PILL_STILL_MS = 400;
/** At or below this a need is low: its tube shows on the console, and a step that fills it says so at once. */
export const NEED_LOW = 55;
/** Below this many design points of screen height the pill stands beside you, not over your head. */
export const PILL_BESIDE = 420;

/** A hunter looks at you or is after you. */
const watched = (s: SimState) => huntersHere(s).some((h) => h.mode === 'chase' || !!h.check || h.suspicion > 5);
const low = (s: SimState, k: Need) => s.runner.needs[k] <= NEED_LOW;
/** A one-off step is being done right now. A chat, and the way out of what you are in the middle of, are not that. */
export const running = (m: Pick<GameMark, 'chat' | 'progress' | 'going' | 'step' | 'stay'>) => m.progress !== null && !m.going && !m.chat && !m.stay && m.step.id !== 'up' && m.step.id !== 'flee';
type Rect = { x: number; y: number; w: number; h: number };
/** Where the pill goes so it never covers you: its own place when the two don't meet, else sideways to the side its thing is on, the
 *  other side, over your head, or under your feet, whichever is the first with room between `top` and `bottom`. */
export function clearOfMe(pill: Rect, me: Rect, width: number, top: number, bottom: number, gap: number, right: boolean): { x: number; y: number } {
  if (pill.x >= me.x + me.w + gap || pill.x + pill.w <= me.x - gap || pill.y >= me.y + me.h + gap || pill.y + pill.h <= me.y - gap) return { x: pill.x, y: pill.y };
  const l = me.x - gap - pill.w, r = me.x + me.w + gap, fits = (x: number) => x >= gap && x + pill.w <= width - gap;
  for (const x of right ? [r, l] : [l, r]) if (fits(x)) return { x, y: pill.y };
  const up = me.y - gap - pill.h, down = me.y + me.h + gap;
  return { x: pill.x, y: up >= top || down + pill.h > bottom ? Math.max(top, up) : down };
}
/** Where a world cue (its box) goes while the pill is up: over it when the two would meet, or under it where there is no room above. A
 *  cue drifts up by `rise` as it fades, so one below starts that much lower. */
export function cueClear(cue: Rect, pill: Rect | null, top: number, rise: number, gap = 6): number {
  if (!pill || cue.x >= pill.x + pill.w || cue.x + cue.w <= pill.x || cue.y - rise >= pill.y + pill.h + gap || cue.y + cue.h <= pill.y - gap) return cue.y;
  const up = pill.y - gap - cue.h;
  return up - rise >= top ? up : pill.y + pill.h + gap + rise;
}
/** `still`: ms since your last step on the street. */
export function pillFull(s: SimState, m: Pick<GameMark, 'on' | 'hover' | 'chat' | 'progress' | 'going' | 'step' | 'stay'>, still: number): boolean {
  const p = m.step.preview;
  // A step under way needs no words: only its ring, so you see yourself do it (hacking audit, 3).
  if (running(m)) return false;
  // The way out of what you are in the middle of (decision 247) never hides behind a circle.
  if (m.stay || m.step.id === 'up' || m.step.id === 'flee') return true;
  return !m.on || !!m.hover || !!m.chat || still >= PILL_STILL_MS
    || (!!p?.need && low(s, p.need)) || (!!p?.also && low(s, 'hunger')) || watched(s);
}

export const meets = (a: Box, b: Box, gap: number) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
/** Where the pill goes when a hunter with a sign stands where it would. The hunter always wins. */
export type Slot = 'home' | 'left' | 'right' | 'below' | 'far';
/** The pill's place among `hunters` (screen boxes of sign, head and body): its own place `home` if that is free, else beside
 *  its thing, else below it, else beside or under the hunter; null when nothing in `frame` is free, and it waits. `me` is you:
 *  covered only if there is no other way. `thing`: its middle, and the height below it. `was`: the slot it has now, kept while
 *  it fits, so a hunter walking by doesn't make it jump back and forth. Pure. */
export function dodge(home: Box, hunters: readonly Box[], me: Box | null, thing: { x: number; under: number }, frame: Box, gap: number, was: Slot = 'home'): { x: number; y: number; slot: Slot } | null {
  const free = (b: Box, by = gap) => hunters.every((h) => !meets(b, h, by));
  if (free(home, was === 'home' ? gap : gap * 3)) return { x: home.x, y: home.y, slot: 'home' };
  const at = (slot: Slot, x: number, y: number) => ({ slot, box: { x, y, w: home.w, h: home.h } }), side = gap * 2;
  const spots = [at('left', thing.x - side - home.w, home.y), at('right', thing.x + side, home.y)];
  // The side with less of a hunter on it first.
  const mid = hunters.reduce((a, h) => a + h.x + h.w / 2, 0) / hunters.length;
  if (mid < thing.x) spots.reverse();
  spots.push(at('below', home.x, thing.under));
  for (const h of hunters) spots.push(at('far', h.x - gap * 1.5 - home.w, home.y), at('far', h.x + h.w + gap * 1.5, home.y), at('far', home.x, h.y + h.h + gap * 1.5), at('far', home.x, h.y - gap * 1.5 - home.h));
  spots.sort((a, b) => Number(b.slot === was) - Number(a.slot === was));
  const fits = spots.filter(({ box: b }) => b.x >= frame.x && b.y >= frame.y && b.x + b.w <= frame.x + frame.w && b.y + b.h <= frame.y + frame.h && free(b));
  const best = fits.find((s) => !me || !meets(s.box, me, 0)) ?? fits[0];
  return best ? { x: best.box.x, y: best.box.y, slot: best.slot } : null;
}
