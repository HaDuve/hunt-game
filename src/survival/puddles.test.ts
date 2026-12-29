// Puddles (decision 332): the picture and the sound share them.
import { describe, expect, it } from 'vitest';
import { PUDDLES, puddleDepth, underWater } from './puddles';

/** The share of a big piece of ground that is under water. */
const share = (surf: number, wet: number) => { let n = 0; for (let i = 0; i < 120; i++) for (let j = 0; j < 120; j++) if (underWater(puddleDepth(i / 4 + 0.1, j / 4 + 0.1, surf), wet)) n++; return n / 14_400; };
describe('puddles', () => {
  it('stand here and there in the rain, fewer at night, none when it is dry, and never on grass or indoors', () => {
    expect(share(0, 1)).toBeGreaterThan(0.15); expect(share(0, 1)).toBeLessThan(0.5);
    expect(share(0, 0.7)).toBeLessThan(share(0, 1) / 2); expect(share(1, 1)).toBeLessThan(share(0, 1));
    for (const surf of [0, 1]) expect(share(surf, 0)).toBe(0);
    for (const surf of [2, 3, 4]) expect(share(surf, 1)).toBe(0);
  });
  it('are the same every time you come back', () => { expect(puddleDepth(12.3, 4.5, 0)).toBe(puddleDepth(12.3, 4.5, 0)); expect(PUDDLES).toBeLessThan(1); });
});
