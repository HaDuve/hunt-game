import { describe, expect, it } from 'vitest';
import { CATCH, CATCH_PHASES, catchGrade, catchPhase, pingRing } from './catch';
import { PAL } from './dollhouse/look';

describe('catch script (decision 163)', () => {
  it('runs freeze, grade, lock, headline in order, with the grade easing in only after the freeze', () => {
    expect(CATCH_PHASES.map((p) => p.phase)).toEqual(['freeze', 'grade', 'lock', 'headline']);
    expect(CATCH_PHASES.map((p) => p.from)).toEqual([...CATCH_PHASES.map((p) => p.from)].sort((a, b) => a - b));
    expect(catchPhase(0)).toBe('freeze');
    expect(catchPhase(CATCH.freeze + 1)).toBe('grade');
    expect(catchGrade(CATCH.freeze - 1)).toBe(0);
    expect(catchGrade(CATCH.freeze + CATCH.grade)).toBe(1);
    expect(catchGrade(CATCH.freeze + CATCH.grade / 2)).toBeGreaterThan(0);
  });
});

describe('the ping ring', () => {
  it('is an outline with no fill, in cream (red is a hunter who has you), with a soft wider edge under the line', () => {
    const r = pingRing(120, 60, 0.8, 1000);
    expect(r.fill).toBeNull();
    expect(r.stroke).toBe(PAL.cream);
    expect(r.edge.lineWidth).toBeGreaterThan(r.lineWidth);
    expect(r.edge.alpha).toBeLessThan(r.alpha);
    expect(pingRing(1, 1, -1, 0).alpha).toBe(0);
  });
});
