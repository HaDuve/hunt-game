// The message lane (overlay audit, problem 4): every short word the run says to you stands in one place, right under the
// status bar, never over the runner. At most two lines at once: danger on top and at once, rewards wait their turn.
// Pure, so it unit-tests without the presenter.
import type { Pop } from './presenter';

/** How long a line stays (ms): a word or three; warnings hold longer. */
export const LANE_MS = { small: 1800, big: 2400 } as const;
/** Lines shown at once, how long a reward waits before it is old news, and how long the sign of a hunter spotting you has
 *  the screen to itself. */
export const LANE_MAX = 2, LANE_WAIT_MS = 6000, SPOT_QUIET_MS = 1600;
export type LaneLine = { id: number; text: string; icon?: string; tone: Pop['tone']; /** Said this many times (drawn as ×n). */ n: number; danger: boolean; /** Raised (waiting) or shown since (ms). */ at: number; ms: number };

export class Lane {
  lines: LaneLine[] = [];
  private queue: LaneLine[] = [];
  private ran = 0;
  /** Nothing shows before this time (ms). */
  quietUntil = 0;

  clear() { this.lines = []; this.queue = []; this.quietUntil = 0; this.ran = 0; }
  /** A menu is open: everything waits `ms` longer. */
  hold(ms: number) { this.ran += this.ran ? ms : 0; for (const l of [...this.lines, ...this.queue]) l.at += ms; if (this.quietUntil) this.quietUntil += ms; }
  get idle() { return !this.lines.length && !this.queue.length; }
  /** A warning is up or waiting. */
  get danger() { return [...this.lines, ...this.queue].some((l) => l.danger); }

  /** `big` with a bad tone is danger: it goes on top and pushes a reward out. The same words again only count up. */
  add(now: number, id: number, text: string, tone: Pop['tone'], icon?: string, big = false) {
    const same = [...this.lines, ...this.queue].find((l) => l.text === text && l.tone === tone);
    if (same) { this.lines = this.lines.map((l) => (l === same ? { ...l, n: l.n + 1, at: now } : l)); this.queue = this.queue.map((l) => (l === same ? { ...l, n: l.n + 1, at: now } : l)); return; }
    this.queue.push({ id, text, icon, tone, n: 1, danger: tone === 'bad' && big, at: now, ms: big ? LANE_MS.big : LANE_MS.small });
  }
  /** One frame. `free`: the slot under the status bar is not taken by a card or a headline. True when the lines changed. */
  run(now: number, free: boolean): boolean {
    // A card or a headline has the slot: what waits behind it doesn't grow old.
    if ((!free || now < this.quietUntil) && this.ran) for (const l of this.queue) l.at += Math.max(0, now - this.ran);
    this.ran = now;
    const was = this.lines;
    const up = was.filter((l) => now - l.at < l.ms);
    this.queue = this.queue.filter((l) => l.tone === 'bad' || now - l.at < LANE_WAIT_MS);
    if (free && now >= this.quietUntil) {
      const rank = (l: LaneLine) => (l.danger ? 0 : l.tone === 'bad' ? 1 : 2);
      for (const l of [...this.queue].sort((a, b) => rank(a) - rank(b) || a.at - b.at)) {
        if (up.length >= LANE_MAX) {
          // Bad news doesn't wait behind a reward: the reward goes back in line.
          const out = up.map(rank).lastIndexOf(2);
          if (rank(l) === 2 || out < 0) break;
          this.queue.push({ ...up.splice(out, 1)[0], at: now });
        }
        this.queue = this.queue.filter((x) => x !== l);
        up.push({ ...l, at: now });
      }
      up.sort((a, b) => rank(a) - rank(b));
    }
    if (up.length === was.length && up.every((l, i) => l === was[i])) return false;
    this.lines = up;
    return true;
  }
}
