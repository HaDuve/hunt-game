// Debrief tone, choose-your-edge flips, dossier, wanted stars and radio flashes (#61): the pure decisions.
import { describe, expect, it } from 'vitest';
import { DEBRIEF_TONE, FLIP_MS, GLOW_MS, debriefNotes, debriefTone, dossierData, flipPlan, glowMs, isRadio, starPoints, starViews } from '../src/ui/debrief';
import { beatMeaning } from '../src/ui/slamPlan';


describe('debrief tone', () => {
  it('has one tone per kind: danger, good, neutral (and neutral for the street test running out of day)', () => {
    expect(debriefTone('caught').meaning).toBe('danger');
    expect(debriefTone('win').meaning).toBe('good');
    expect(debriefTone('collapsed').meaning).toBe('neutral');
    expect(debriefTone('late').meaning).toBe('neutral');
    expect(Object.keys(DEBRIEF_TONE).sort()).toEqual(['caught', 'collapsed', 'late', 'win']);
  });
  it('agrees with the slam meanings; only escaped leaves the city; only collapsed is grey', () => {
    expect(debriefTone('caught').meaning).toBe(beatMeaning('caught'));
    expect(debriefTone('win').meaning).toBe(beatMeaning('win'));
    expect(debriefTone('collapsed').meaning).toBe(beatMeaning('collapsed'));
    expect(Object.values(DEBRIEF_TONE).filter((t) => t.leaving)).toHaveLength(1);
    expect(debriefTone('win').leaving).toBe(true);
    expect(Object.values(DEBRIEF_TONE).filter((t) => t.grey)).toEqual([debriefTone('collapsed')]);
  });
});

describe('choose your edge: card flips', () => {
  it('flips every card in, staggered', () => {
    const p = flipPlan(false, 3, 200);
    expect(p.every((c) => c.flip && c.ms === FLIP_MS)).toBe(true);
    expect(p.map((c) => c.delay)).toEqual([200, 310, 420]);
  });
  it('reduced motion skips the flips: no flip, no delay, no duration, and no glow animation', () => {
    const p = flipPlan(true, 3, 200);
    expect(p).toHaveLength(3);
    for (const c of p) expect(c).toEqual({ flip: false, delay: 0, ms: 0 });
    expect(glowMs(true)).toBe(0);
    expect(glowMs(false)).toBe(GLOW_MS);
  });
});

describe('nemesis dossier', () => {
  it('names the file, rank, catches and every trait', () => {
    const d = dossierData({ name: 'Voss', rank: 2, traits: ['eagle', 'sprinter'], caught: 3 });
    expect(d.file).toMatch(/^FILE \d{4}$/);
    expect(d.rankN).toBe(3);
    expect(d.caught).toBe(3);
    expect(d.traits.map((t) => t.key)).toEqual(['eagle', 'sprinter']);
    expect(d.traits.every((t) => t.name && t.icon)).toBe(true);
    expect(dossierData({ name: 'Voss', rank: 0, traits: [], caught: 1 }).file).toBe(d.file);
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

describe('case file notes (end-screen overlays)', () => {
  const sections = [
    { kind: 'scene' as const, icon: 'eye', title: 'Caught red-handed', text: 'They surprised you.' },
    { kind: 'facts' as const, heading: 'Also against you', rows: [{ icon: 'run', title: 'Run down', sub: 'On your heels for 29 min', tip: 'Break line of sight.' }] },
    { kind: 'facts' as const, heading: 'The turning point', rows: [{ icon: '⏱️', title: 'Day 2 · 23:59 · Riverside', sub: 'A hunter spotted you.' }] },
    { kind: 'tips' as const, heading: 'Next run', tips: ['Check for hunters first.', 'Break line of sight.'] },
  ];
  it('turns every fact row into a chip: a mistake by its name, anything else by its section', () => {
    const { notes } = debriefNotes({ sections });
    expect(notes.map((n) => [n.label, n.against])).toEqual([['Run down', true], ['The turning point', false]]);
    expect(notes[0]).toMatchObject({ title: 'Run down', text: 'On your heels for 29 min', tip: 'Break line of sight.' });
  });
  it('shows in full only the tips no chip card carries', () => {
    expect(debriefNotes({ sections }).tips).toEqual(['Check for hunters first.']);
    expect(debriefNotes({ sections: [sections[3]] }).tips).toHaveLength(2);
  });
});
