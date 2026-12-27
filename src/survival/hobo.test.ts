// The Hobo perk (decision 275): search enough bins in one run to unlock it, then sleep in dumpsters.
import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { markOf, takeStep, type Thing } from './flow';
import { FEATS, PERKS, type PerkKey, type RunSummary, claim, featText, newMeta, planRun, rewards, settle } from './meta';
import { START, cancel, climbOut, newSim, peek, queue, spotsNear, tick, type SimState } from './sim';
import { runnerHidden } from './simCore';
import { cellOf, centre } from './world';

const run = (s: SimState, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
const NEED = FEATS.hobo!.need;
const ended = (o: Partial<RunSummary> = {}): RunSummary => ({ kind: 'caught', cause: null, start: 'oldtown', catcher: null, nemesisInPlay: false, days: 1, shards: 0, loyal: [], ...o });

/** Under the lid of a dumpster, tired and not hungry, no hunters about. */
function inBin(perks: PerkKey[]) {
  const s = newSim(13), g = CITY[s.d].grid, p = centre(cellOf(g.spots('b')[0])), bin = { kind: 'spot', spot: 'bin', p } as Thing;
  s.hunters = []; s.perks = perks; s.runner.look = 'local'; s.runner.needs = { thirst: 95, hunger: 95, energy: 40 };
  s.runner.pos = g.nearestWalkable(p);
  expect(takeStep(s, bin)?.id).toBe('hide');
  run(s, 5);
  expect(s.runner.hiding).toBe(true);
  return { s, bin };
}

describe('Hobo: sleeping in dumpsters', () => {
  it('without the perk the lid is only a hiding place', () => {
    const { s, bin } = inBin([]);
    expect(markOf(s, bin)).toBeNull();
  });
  it('with it the next tap sleeps: nobody sees you, nothing looks odd, and you wake up rested under the lid', () => {
    const { s, bin } = inBin(['hobo']);
    expect(markOf(s, bin)!.step).toMatchObject({ id: 'sleep', seen: 'cover', loss: '' });
    s.runner.oocUntil = 0;
    takeStep(s, bin);
    run(s, 6);
    expect(s.runner).toMatchObject({ hiding: true, sleep: { quality: 'rough' }, oocUntil: 0 });
    expect(runnerHidden(s)).toBe(true);
    run(s, 6 * 60);
    expect(s.runner.needs.energy).toBeGreaterThan(95);
    expect(s.runner).toMatchObject({ hiding: true, sleep: null });
  });
  it('peeking or climbing out wakes you; stop wakes you first and leaves the lid shut', () => {
    const asleep = () => { const { s, bin } = inBin(['hobo']); takeStep(s, bin); run(s, 6); expect(s.runner.sleep).not.toBeNull(); return s; };
    const a = asleep(); peek(a, 0); expect(a.runner).toMatchObject({ sleep: null, peek: 0, hiding: true });
    const b = asleep(); climbOut(b, 0); expect(b.runner).toMatchObject({ sleep: null, hiding: false });
    const c = asleep(); cancel(c, 0); expect(c.runner).toMatchObject({ sleep: null, hiding: true });
    const d = asleep(); queue(d, { kind: 'walk', to: { ...d.runner.pos } }); expect(d.runner).toMatchObject({ sleep: null, hiding: false });
  });
  it('woken up under the lid, you can doze off again', () => {
    const { s, bin } = inBin(['hobo']);
    for (let i = 0; i < 3; i++) {
      expect(markOf(s, bin)!.step.word).toBe('Sleep');
      takeStep(s, bin); run(s, 6);
      expect(s.runner.sleep).not.toBeNull();
      expect(markOf(s, bin)).toBeNull();
      peek(s, 0);
    }
  });
  it('a hunter who chased you there still pulls you out', () => {
    const { s, bin } = inBin(['hobo']);
    takeStep(s, bin); run(s, 6);
    const h = newSim(1).hunters[0];
    Object.assign(h, { district: s.d, mode: 'chase', pos: { ...s.runner.pos }, path: [], target: { ...s.runner.pos }, suspicion: 100, blindUntil: 0, chaseUntil: s.t + 60 });
    s.hunters = [h];
    run(s, 1);
    expect(s.result?.kind).toBe('caught');
  });
});

describe('Hobo: unlocked by searching bins', () => {
  it('counts every search and says so the moment you have enough, once', () => {
    const s = newSim(13, planRun(newMeta(), 13)), g = CITY[s.d].grid, p = centre(cellOf(g.spots('b')[0]));
    s.hunters = []; s.runner.pos = g.nearestWalkable(p);
    const said = () => s.toasts.filter((x) => x.text.startsWith('🔓')).length;
    for (let i = 0; i < NEED + 2; i++) {
      expect(said()).toBe(i >= NEED ? 1 : 0);
      s.used = {}; s.toasts = s.toasts.filter((x) => x.text.startsWith('🔓')); s.runner.needs = { thirst: 90, hunger: 90, energy: 90 };
      queue(s, { kind: 'spot', ...spotsNear(s, p).find((o) => o.verb === 'search')! });
      run(s, 16);
    }
    expect(s.rpg!.stats.searches).toBe(NEED + 2);
    expect(s.t).toBeGreaterThan(START);
  });
  it('is never on offer before the feat', () => {
    const m = newMeta();
    for (let i = 0; i < 60; i++) {
      const cards = rewards(m, ended({ feats: { searches: NEED - 1 } }), () => (i * 0.137) % 1);
      expect(cards.some((c) => c.kind === 'perk' && c.key === 'hobo')).toBe(false);
    }
  });
  it('leads the pick right after the run you did it in, even when districts were due', () => {
    const m = newMeta();
    settle(m, ended(), 1); claim(m, m.offer!.cards[0]);
    settle(m, ended({ feats: { searches: NEED } }), 2); // the second run would bring districts
    expect(m.offer!.cards[0]).toMatchObject({ kind: 'perk', key: 'hobo' });
    expect(m.offer!.cards.map((c) => c.kind)).toEqual(['perk', 'perk', 'perk']);
    expect(m.feats).toEqual(['hobo']);
    expect(planRun(m, 3).feats).toEqual(['burner', 'safehouse']);
    claim(m, m.offer!.cards[0]);
    expect(m.perks).toContain('hobo');
  });
  it('left on the table it joins the other perks, and the locked list says how to get it', () => {
    const m = { ...newMeta(), feats: ['hobo'] as PerkKey[], perks: (Object.keys(PERKS) as PerkKey[]).filter((k) => k !== 'hobo'), unlocked: newMeta().unlocked };
    m.runs = 1;
    const seen = Array.from({ length: 6 }, (_, i) => rewards({ ...m, runs: i }, ended(), Math.random)).flat();
    expect(seen.every((c) => c.kind !== 'perk' || c.key === 'hobo')).toBe(true);
    expect(featText(newMeta(), 'hobo')).toBe(`Search bins ${NEED} times in one run.`);
    expect(featText(m, 'hobo')).toBeNull();
    expect(featText(m, 'gobag')).toBeNull();
  });
});
