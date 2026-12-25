// The right thumb's swipes (decision 205): one finger on the empty right side, read into one of five things. A tap acts, up
// and held sprints, and left, right and down are hacks, map and back; a thumb that just rests there does nothing. Plain
// numbers in design points, so it is tested on its own (test/swipe.test.ts); Thumbs.tsx feeds it touches.

export type Swipe = 'act' | 'sprint' | 'hacks' | 'map' | 'back';
/** `far`: how far a thumb travels before it is a swipe (short of it, a sloppy tap is still a tap). `holdMs`: down
 *  longer than this it was resting, not tapping. */
export const SWIPE = { far: 26, holdMs: 600 };

export class SwipeReader {
  private from: { x: number; y: number; at: number } | null = null;
  private done: Swipe | null = null;
  /** The thumb is down and up-swiped: sprinting until it lifts. */
  get sprinting() { return this.done === 'sprint'; }
  get down() { return this.from !== null; }
  start(x: number, y: number, now: number) { this.from = { x, y, at: now }; this.done = null; }
  /** The thumb moved: the swipe it just became, once, as soon as it has gone far enough. */
  move(x: number, y: number): Swipe | null {
    if (!this.from || this.done) return null;
    const dx = x - this.from.x, dy = y - this.from.y, d = Math.hypot(dx, dy);
    if (d < SWIPE.far) return null;
    return (this.done = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'hacks' : 'map') : dy < 0 ? 'sprint' : 'back');
  }
  /** The thumb lifted: a tap if it became nothing else and was quick. */
  end(now: number): Swipe | null {
    const tap = !!this.from && !this.done && now - this.from.at <= SWIPE.holdMs;
    this.cancel();
    return tap ? 'act' : null;
  }
  cancel() { this.from = null; this.done = null; }
}
