// The right thumb's swipes (src/game/swipe.ts).
import { describe, expect, it } from 'vitest';
import { SWIPE, SwipeReader } from '../src/game/swipe';

const go = (dx: number, dy: number) => { const r = new SwipeReader(); r.start(100, 100, 0); return { r, s: r.move(100 + dx, 100 + dy) }; };

describe('right-thumb swipes', () => {
  it('a tap acts, a sloppy one too', () => {
    const { r, s } = go(SWIPE.far - 2, 0);
    expect(s).toBeNull(); expect(r.end()).toBe('act');
  });
  it('each way is its own thing, once', () => {
    expect(go(-40, 5).s).toBe('hacks'); expect(go(40, 5).s).toBe('map'); expect(go(5, 40).s).toBe('back');
    const { r, s } = go(5, -40);
    expect(s).toBe('sprint'); expect(r.move(200, 100)).toBeNull(); expect(r.sprinting).toBe(true);
    expect(r.end()).toBeNull(); expect(r.sprinting).toBe(false);
  });
  it('a still thumb is a hold, a drifting one is not, and a hold is no tap', () => {
    const r = new SwipeReader(); r.start(0, 0, 0);
    expect(r.tick(SWIPE.holdMs - 1)).toBeNull(); expect(r.tick(SWIPE.holdMs)).toBe('near'); expect(r.end()).toBeNull();
    const { r: d } = go(SWIPE.still + 4, 0);
    expect(d.tick(1e6)).toBeNull(); expect(d.end()).toBe('act');
  });
});
