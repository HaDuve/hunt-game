import { beforeEach, describe, expect, it } from 'vitest';
import { FADE, clearFades, fadeOf } from './render';

// Owner QA (Dec 2026): models that slip in and out of sight quickly flickered. Whatever was seen stays 0.5 s, then fades out over
// 0.5 s, and its alpha never jumps, however the line of sight toggles.
const DT = 16;
const run = (key: string, seen: (t: number) => boolean, ms: number) => {
  const out: number[] = [];
  for (let t = 0; t <= ms; t += DT) out.push(fadeOf(key, seen(t), t, DT));
  return out;
};
const maxStep = (xs: number[]) => xs.slice(1).reduce((m, x, i) => Math.max(m, Math.abs(x - xs[i])), 0);

describe('fade at the edge of sight', () => {
  beforeEach(() => clearFades());

  it('holds 0.5 s and fades out over 0.5 s', () => {
    expect(FADE.hold).toBe(500);
    expect(FADE.out).toBe(500);
    const a = run('solid', (t) => t < 1000, 2200);
    const at = (t: number) => a[Math.round(t / DT)];
    expect(at(1000 + 480)).toBe(1); // still fully there just before the hold ends
    expect(at(1000 + 750)).toBeGreaterThan(0.3); // halfway through the fade
    expect(at(1000 + 750)).toBeLessThan(0.7);
    expect(at(1000 + 1040)).toBe(0); // gone once hold + fade have played
  });

  it('a glimpse ends up solid and then plays its whole fade-out', () => {
    const a = run('glimpse', (t) => t < DT, 1300);
    expect(Math.max(...a)).toBe(1);
    expect(a.filter((x) => x > 0).length * DT).toBeGreaterThanOrEqual(900);
    expect(a[a.length - 1]).toBe(0);
  });

  it('never blinks while walking along the edge of sight', () => {
    for (const period of [1, 2, 3, 5, 8, 13, 30]) {
      const a = run(`edge${period}`, (t) => Math.floor(t / DT / period) % 2 === 0, 3000);
      // The fastest a model may change: a full fade-in over 0.3 s, so one frame's step is at most DT / FADE.in.
      expect(maxStep(a)).toBeLessThanOrEqual(DT / FADE.in + 1e-9);
      // Once visible it stays visible while it keeps being seen every few frames.
      expect(a.slice(1).every((x) => x > 0)).toBe(true);
    }
  });
});
