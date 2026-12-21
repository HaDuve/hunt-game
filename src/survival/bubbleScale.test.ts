import { describe, expect, it } from 'vitest';
import { bubbleScale, BUBBLE_SCALE, baseTw } from './render';

describe('chat bubble size (QA, Dec 2026)', () => {
  it('does not grow with a desktop camera zoom', () => {
    const desk = (baseTw(1440, 900) * 1.4) / 64, phone = (baseTw(390, 844) * 1.4) / 64;
    expect(desk).toBeGreaterThan(2); // the camera alone would have doubled the words
    expect(bubbleScale(desk)).toBe(BUBBLE_SCALE.max);
    expect(bubbleScale(phone)).toBe(BUBBLE_SCALE.max);
    expect(12 * bubbleScale(desk)).toBeLessThanOrEqual(14); // about the HUD's base text (14 pt)
  });
  it('keeps a floor when zoomed far out', () => {
    expect(bubbleScale(0.3)).toBe(BUBBLE_SCALE.min);
  });
});
