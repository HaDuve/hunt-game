// What the perks do, by the words on their cards (decision 276).
import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { type PerkKey, type RunSummary, featText, newMeta, planRun, settle } from './meta';
import { LOCKDOWN, LOOP, PERK_TUNING, PING, SPRINT, START, dayOf, loopRisk, newSim, pingEvery, queue, setSprint, tick, type SimState } from './sim';
import { dist } from './world';

const run = (s: SimState, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
const withPerks = (perks: PerkKey[], seed = 3) => newSim(seed, { ...newSim(seed).setup, perks });
const ended = (o: Partial<RunSummary> = {}): RunSummary => ({ kind: 'caught', cause: null, start: 'oldtown', catcher: null, nemesisInPlay: false, days: 1, shards: 0, loyal: [], ...o });

/** A hunter two steps off who is sure of you, on an open street. */
function sureOf(s: SimState) {
  const h = s.hunters[0], g = CITY[s.d].grid, r = s.runner;
  r.look = 'hacker';
  for (const x of s.hunters) if (x !== h) x.district = (s.d + 1) % CITY.length;
  const near = [[3, 0], [0, 3], [-3, 0], [0, -3]].map(([x, y]) => g.nearestWalkable({ x: r.pos.x + x, y: r.pos.y + y })).find((p) => g.lineOfSight(p, r.pos))!;
  Object.assign(h, { district: s.d, pos: { ...near }, path: [], mode: 'patrol', blindUntil: 0, suspicion: 100 });
  return h;
}

describe('Alibi chip', () => {
  it('once a day a hunter about to chase you walks on; the second one does not', () => {
    const s = withPerks(['streetsmarts']), h = sureOf(s);
    tick(s, 0.25);
    expect(h.mode).not.toBe('chase');
    expect(s).toMatchObject({ wanted: 0, chase: null, alibiDay: dayOf(s.t) });
    expect(s.toasts.some((x) => x.text.startsWith('🧠 Your alibi holds'))).toBe(true);
    h.blindUntil = 0; sureOf(s); tick(s, 0.25);
    expect(h.mode).toBe('chase');
  });
  it('without it they chase at once', () => {
    const s = withPerks([]), h = sureOf(s);
    tick(s, 0.25);
    expect(h.mode).toBe('chase');
  });
});

describe('Signal jammer', () => {
  it('the first ping of a day lands far from you, the next one of that day does not, and tomorrow it works again', () => {
    const s = withPerks(['jammer']);
    s.hunters.forEach((h) => { h.blindUntil = 1e9; });
    const ping = () => { s.runner.needs = { thirst: 100, hunger: 100, energy: 100 }; s.ping.next = s.t; tick(s, 0.25); return s.ping.last!; };
    const first = ping();
    expect(first.jammed).toBe(true);
    expect(dist(first.at, s.runner.pos)).toBeGreaterThan(first.r * 2);
    const second = ping();
    expect(second.jammed).toBeUndefined();
    expect(dist(second.at, s.runner.pos)).toBeLessThan(second.r * 1.5);
    s.t += 24 * 60;
    expect(ping().jammed).toBe(true);
  });
});

describe('Spring soles', () => {
  it('a full sprint lasts twice as long', () => {
    const lasts = (perks: PerkKey[]) => {
      const s = withPerks(perks), g = CITY[s.d].grid; s.hunters = [];
      const far = g.nearestWalkable({ x: g.W - 20, y: g.H - 20 }), t0 = s.t;
      queue(s, { kind: 'walk', to: far }); setSprint(s, true);
      while ((s.runner.breath ?? 100) > 40 && s.t - t0 < 200) { if (!s.runner.queue.length) queue(s, { kind: 'walk', to: s.runner.pos.x < 60 ? far : g.nearestWalkable({ x: 20, y: 20 }) }); tick(s, 0.25); }
      return s.t - t0;
    };
    const plain = lasts([]);
    expect(plain).toBeGreaterThan(SPRINT.lasts * 0.5);
    expect(lasts(['lightfeet']) / plain).toBeCloseTo(PERK_TUNING.sprint, 0);
  });
});

describe('Cloned pass', () => {
  it('no ticket check ever gets you', () => {
    const ride = { mode: 'subway', loop: { passed: 5 } } as never, a = withPerks([]), b = withPerks(['transit']);
    a.travel = ride; b.travel = ride;
    expect(loopRisk(a)).toBe(LOOP.risk[5]);
    expect(loopRisk(b)).toBe(0);
  });
});

describe('the strong perks are earned (Burner deck, Squat keycard)', () => {
  const keys = (m: ReturnType<typeof newMeta>) => (m.offer?.cards ?? []).map((c) => (c.kind === 'slot' ? 'slot' : c.key));
  it('the feat alone does it, even in run 1: it leads the pick right after, once', () => {
    const m = newMeta();
    settle(m, ended({ feats: { jacks: 3, couches: 2 } }), 1);
    expect(keys(m).slice(0, 2)).toEqual(['burner', 'safehouse']);
    expect(featText(m, 'burner')).toBeNull();
    settle(m, ended({ feats: { jacks: 3 } }), 2); // left on the table and done again: districts have their turn
    expect(m.offer!.cards.map((c) => c.kind)).toEqual(['district', 'district', 'district']);
  });
  it('without the feat they never come up, however many runs you end', () => {
    const m = newMeta();
    for (let i = 0; i < 40; i++) { settle(m, ended({ feats: { jacks: 2, couches: 1 } }), i); expect(keys(m)).not.toContain('burner'); expect(keys(m)).not.toContain('safehouse'); }
    expect(featText(m, 'safehouse')).toBe('Sleep 2 nights on a local’s couch in one run.');
    expect(featText(newMeta(), 'burner')).toBe('Finish 3 jack-ins at terminals in one run.');
  });
  it('a run is told which feats are still to do', () => {
    expect(planRun(newMeta(), 1).feats).toEqual(['hobo', 'burner', 'safehouse']);
    expect(planRun({ ...newMeta(), feats: ['hobo'], perks: ['burner'] }, 1).feats).toEqual(['safehouse']);
  });
});

describe('pings late in a run', () => {
  it('never come closer together than an hour, however wanted you are', () => {
    const s = withPerks([]);
    s.wanted = 3; s.rpg!.lockdown = true; s.t = START + 6 * 24 * 60;
    expect(PING.every - PING.perDay * 6 - LOCKDOWN.ping).toBeLessThan(PING.least);
    expect(pingEvery(s)).toBe(PING.least);
  });
});
