// Debrief tone, choose-your-edge flips, wanted stars and radio flashes (#61): the pure decisions.
import { describe, expect, it } from 'vitest';
import { DEBRIEF_TONE, FLIP_MS, debriefTone, flipPlan, isRadio, starPoints, starViews } from '../src/ui/debrief';
import { beatMeaning } from '../src/ui/slamPlan';


describe('debrief tone', () => {
  it('has one tone per kind: danger, good, neutral (and neutral for the street test running out of day)', () => {
    expect(debriefTone('caught').meaning).toBe('danger');
    expect(debriefTone('win').meaning).toBe('good');
    expect(debriefTone('collapsed').meaning).toBe('neutral');
    expect(debriefTone('late').meaning).toBe('neutral');
    expect(Object.keys(DEBRIEF_TONE).sort()).toEqual(['caught', 'collapsed', 'late', 'win']);
  });
  it('agrees with the slam meanings; only an escape shows nobody; only collapsed is grey', () => {
    expect(debriefTone('caught').meaning).toBe(beatMeaning('caught'));
    expect(debriefTone('win').meaning).toBe(beatMeaning('win'));
    expect(debriefTone('collapsed').meaning).toBe(beatMeaning('collapsed'));
    expect(Object.values(DEBRIEF_TONE).filter((t) => t.gone)).toHaveLength(1);
    expect(debriefTone('win').gone).toBe(true);
    expect(Object.values(DEBRIEF_TONE).filter((t) => t.grey)).toEqual([debriefTone('collapsed')]);
  });
});

describe('choose your edge: card flips', () => {
  it('flips every card in, staggered', () => {
    const p = flipPlan(false, 3, 200);
    expect(p.every((c) => c.flip && c.ms === FLIP_MS)).toBe(true);
    expect(p.map((c) => c.delay)).toEqual([200, 310, 420]);
  });
  it('reduced motion skips the flips: no flip, no delay, no duration', () => {
    const p = flipPlan(true, 3, 200);
    expect(p).toHaveLength(3);
    for (const c of p) expect(c).toEqual({ flip: false, delay: 0, ms: 0 });
  });
});

describe('wanted stars', () => {
  it('lights the first n of three', () => {
    expect(starViews(0).map((s) => s.lit)).toEqual([false, false, false]);
    expect(starViews(2).map((s) => s.lit)).toEqual([true, true, false]);
    expect(starViews(3).every((s) => s.lit && s.glow)).toBe(true);
  });
  it('is a ten-point star polygon inside its box', () => {
    const pts = starPoints(20).split(' ').map((p) => p.split(',').map(Number));
    expect(pts).toHaveLength(10);
    for (const [x, y] of pts) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(20); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(20); }
  });
});

describe('radio lines', () => {
  it('recognises a hunter radio line', () => {
    expect(isRadio('📻 Hoodie on the run!')).toBe(true);
    expect(isRadio('Coming through!')).toBe(false);
  });
});
