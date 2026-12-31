// Making the districts without a frozen picture (decision 358): a few milliseconds of work in every frame, ahead of time wherever the
// game knows where you are going. Only if a district is needed before it is done does the game wait, and then it says so (WorldWait.tsx).
import { CITY } from '../../../src/survival/city';
import type { SimState } from '../../../src/survival/sim';
import { ownDoor, prepareDistrict, warmWorld } from '../../../src/survival/render';

/** Milliseconds of work a frame may carry. `boot`: the loading screen moves by itself. `wait`: so does the curtain. `cover`: a menu hides
 *  the city. `trip`: only the map moves. `title`: nothing
 *  is at stake. `play`: you are steering, or watching a shot. */
export const WORK_MS = { boot: 28, wait: 22, cover: 9, trip: 9, title: 6, play: 3 } as const;
/** A wait shorter than `quiet` isn't worth a word; one that has been announced stays long enough to be read as more than a flicker. */
export const WAIT = { quiet: 160, least: 520 } as const;
/** Milliseconds between two things made ahead (people, the hideout). */
const WARM_EVERY = 90;
/** How far along a trip may be shown while the district at its end is `k` made: the trip is its own progress bar, and never stands still at the door. */
export const tripShare = (k: number) => (k >= 1 ? 1 : 0.2 + 0.75 * k);

type Prepare = (id: number, s: SimState, ms: number) => number;
const make: Prepare = (id, s, ms) => prepareDistrict(CITY[id], ownDoor(s, CITY[id]), ms);

export class WorldLoad {
  /** The district you are in isn't made yet: how far it is, since when, and whether the player is told. */
  wait: { d: number; k: number; since: number; shown: number | null } | null = null;
  /** How far the district you are on your way to is; 1 when there is none. */
  next = 1;
  constructor(private prepare: Prepare = make, private warm: () => boolean = warmWorld) {}
  private warmAt = 0;
  /** Once a frame. True when what the player is told has changed. */
  tick(now: number, s: SimState, at: 'boot' | 'cover' | 'trip' | 'title' | 'play'): boolean {
    const was = this.wait, k = this.prepare(s.d, s, was ? (at === 'cover' ? WORK_MS.cover : at === 'boot' ? WORK_MS.boot : WORK_MS.wait) : WORK_MS[at]);
    const hidden = at === 'boot' || at === 'cover';
    if (k < 1 || (was?.shown != null && !hidden && now - was.shown < WAIT.least)) {
      const since = was?.d === s.d ? was.since : now, shown = hidden ? null : was?.shown ?? (now - since >= WAIT.quiet ? now : null);
      this.wait = { d: s.d, k, since, shown }; this.next = 1;
      return shown !== null && (was?.shown == null || Math.round(k * 50) !== Math.round(was.k * 50));
    }
    this.wait = null;
    const to = s.travel?.to ?? s.onboard?.to ?? null;
    this.next = to === null || to === s.d || !CITY[to] ? 1 : this.prepare(to, s, WORK_MS[at]);
    // Nothing to build: something a run will need, one at a time, and never while you play.
    if (this.next === 1 && at !== 'play' && at !== 'trip' && at !== 'boot' && now - this.warmAt > WARM_EVERY) { this.warmAt = now; this.warm(); }
    return !!was;
  }
}
