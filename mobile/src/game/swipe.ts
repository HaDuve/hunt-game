// The right thumb's swipes (decision 205): one finger on the empty right side, read into one of six things. A tap acts, a
// hold lists everything near, up and held sprints, and left, right and down are hacks, map and back. Plain numbers in design
// points, so it is tested on its own (test/swipe.test.ts); Thumbs.tsx feeds it touches.

export type Swipe = 'act' | 'near' | 'sprint' | 'hacks' | 'map' | 'back';
/** `far`: how far a thumb travels before it is a swipe (short of it, a sloppy tap is still a tap). `still`: how far it may
 *  drift and still count as held. `holdMs`: how long a hold is. */
export const SWIPE = { far: 26, still: 12, holdMs: 380 };

export class SwipeReader {
  private from: { x: number; y: number; at: number } | null = null;
  private done: Swipe | null = null;
  private drift = 0;
  /** The thumb is down and up-swiped: sprinting until it lifts. */
  get sprinting() { return this.done === 'sprint'; }
  get down() { return this.from !== null; }
  start(x: number, y: number, now: number) { this.from = { x, y, at: now }; this.done = null; this.drift = 0; }
  /** The thumb moved: the swipe it just became, once, as soon as it has gone far enough. */
  move(x: number, y: number): Swipe | null {
    if (!this.from || this.done) return null;
    const dx = x - this.from.x, dy = y - this.from.y, d = Math.hypot(dx, dy);
    this.drift = Math.max(this.drift, d);
    if (d < SWIPE.far) return null;
    return (this.done = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'hacks' : 'map') : dy < 0 ? 'sprint' : 'back');
  }
  /** Time passed with the thumb down: a hold, once. */
  tick(now: number): Swipe | null {
    if (!this.from || this.done || this.drift > SWIPE.still || now - this.from.at < SWIPE.holdMs) return null;
    return (this.done = 'near');
  }
  /** The thumb lifted: a tap if it became nothing else. */
  end(): Swipe | null {
    const tap = !!this.from && !this.done;
    this.cancel();
    return tap ? 'act' : null;
  }
  cancel() { this.from = null; this.done = null; }
}
