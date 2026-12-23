// The right thumb's swipes (src/game/swipe.ts).
import { describe, expect, it } from 'vitest';
import { SWIPE, SwipeReader } from '../src/game/swipe';

const go = (dx: number, dy: number) => { const r = new SwipeReader(); r.start(100, 100, 0); return { r, s: r.move(100 + dx, 100 + dy) }; };

describe('right-thumb swipes', () => {
  it('a tap acts, a sloppy one too', () => {
    const { r, s } = go(SWIPE.far - 2, 0);
    expect(s).toBeNull(); expect(r.end(100)).toBe('act');
  });
  it('each way is its own thing, once', () => {
    expect(go(-40, 5).s).toBe('hacks'); expect(go(40, 5).s).toBe('map'); expect(go(5, 40).s).toBe('back');
    const { r, s } = go(5, -40);
    expect(s).toBe('sprint'); expect(r.move(200, 100)).toBeNull(); expect(r.sprinting).toBe(true);
    expect(r.end(100)).toBeNull(); expect(r.sprinting).toBe(false);
  });
  it('a thumb that rests on the glass does nothing', () => {
    const r = new SwipeReader(); r.start(0, 0, 0);
    expect(r.end(SWIPE.holdMs + 1)).toBeNull();
    r.start(0, 0, 0); expect(r.end(SWIPE.holdMs)).toBe('act');
  });
});
