// A quick play run (decision 296): the same city and hunters, without hacks, level-ups, perks and what they bring.
import { describe, expect, it } from 'vitest';
import { CITY, KINDS } from './city';
import { stepsOf } from './flow';
import { FEATS, quickPlay, newMeta, parseMeta, planRun, settle, type RunSummary } from './meta';
import { QUICK_SCORE, dealContracts, gainXp, runCover, runScore, runSummary } from './rpg';
import { parseEntry } from '../../backend/leaderboard/src/board';
import { CHATTER, DAY, START, SURVIVE_DAYS, canTrail, exitOpen, loot, newSim, queue, runDays, tick, type SimState } from './sim';
import { runTally } from './story';

const run = (s: SimState, min: number) => { for (let t = 0; t < min && !s.result; t += 0.25) tick(s, 0.25); };
const quickRun = (seed = 7) => newSim(seed, planRun(newMeta('hardcore'), seed));
const sum = (o: Partial<RunSummary> = {}): RunSummary => ({ kind: 'caught', cause: 'ping', start: 'oldtown', catcher: null, nemesisInPlay: false, loyal: [], met: [], ...o } as RunSummary);

describe('quick play: the save', () => {
  it('keeps its mode; a save from before the choice is story', () => {
    expect(parseMeta(JSON.stringify(newMeta('hardcore'))).mode).toBe('hardcore');
    expect(parseMeta(JSON.stringify(newMeta())).mode).toBeUndefined();
    expect(quickPlay(quickRun())).toBe(true);
    expect(quickPlay(newSim(7, planRun(newMeta(), 7)))).toBe(false);
  });
  it('plays the same city as story, without perks', () => {
    const story = newMeta(), quick = newMeta('hardcore');
    for (const m of [story, quick]) { m.perks = ['bottle']; m.loadout = ['bottle']; }
    const a = planRun(story, 11), h = planRun(quick, 11);
    expect([h.keys, h.layout, h.start, h.startAt]).toEqual([a.keys, a.layout, a.start, a.startAt]);
    expect(a.perks).toEqual(['bottle']); expect(h.perks).toEqual([]);
  });
  it('earns no perk, slot or pick, however well you ran; a new district every other run', () => {
    const m = newMeta('hardcore'), feats = Object.fromEntries(Object.values(FEATS).map((f) => [f.stat, f.need]));
    for (let i = 1; i <= 6; i++) {
      const was = m.unlocked.length, got = settle(m, sum({ feats }), i);
      expect(got.slot).toBe(false); expect(got.speedKit).toBeUndefined();
      expect(got.got.every((r) => r.kind === 'district')).toBe(true);
      expect(m.unlocked.length - was).toBe(i % 2 === 0 && was < KINDS.length ? 1 : 0);
      expect([m.offer, m.perks, m.slots]).toEqual([null, [], 2]);
    }
  });
});

describe('quick play: the run', () => {
  it('starts without a hack, and a shard neither promises nor offers one', () => {
    const s = quickRun();
    expect(s.jokers).toEqual([]);
    const c = s.clues[0];
    s.d = c.d; s.npcs = s.people[c.d]; s.hunters = [];
    s.runner.pos = CITY[c.d].grid.nearestWalkable(c.at);
    expect(stepsOf(s, { kind: 'spot', spot: 'clue', p: c.at }).map((x) => x.gain)).toEqual(['Get the shard']);
    queue(s, { kind: 'spot', at: c.at, spot: 'clue', verb: 'pickup' });
    run(s, 20);
    expect(s.runner.clues).toBe(1);
    expect(s.draft).toBeNull(); expect(s.jokers).toEqual([]);
  });
  it('pays no XP and deals no jobs, so there is never a level to pick', () => {
    const s = quickRun(), rp = s.rpg!;
    expect(gainXp(s, 500)).toBe(0);
    runCover(s, 60, { ooc: false, chased: false, paused: false });
    dealContracts(s, 2);
    run(s, 30);
    expect([rp.xp, rp.level, rp.picks, rp.contracts]).toEqual([0, 1, 0, []]);
  });
  it('finds only food, water and rest; nobody trades and nobody carries a keycard', () => {
    const s = quickRun();
    for (let i = 0; i < 60; i++) expect(loot(s, 3)).toBe(0);
    expect(s.jokers).toEqual([]); expect(s.rpg!.picks).toBe(0);
    expect(Object.keys(s.rpg!.fixers ?? {})).toEqual([]);
    expect(s.hunters.some((h) => h.card)).toBe(false);
    s.exit.known = true;
    expect(canTrail(s)).toBe(false);
  });
});

describe('quick play: two days', () => {
  it('opens the backdoor on the morning after them; a run saved with four keeps its four', () => {
    const s = quickRun(), old = quickRun(); delete old.setup.days;
    expect([runDays(s), runDays(old)]).toEqual([2, SURVIVE_DAYS]);
    s.t = START + 2 * DAY - 1; expect(exitOpen(s)).toBe(false);
    s.t = old.t = START + 2 * DAY; expect([exitOpen(s), exitOpen(old)]).toEqual([true, false]);
  });
  it('scores hours, shards and close calls, an escape on top and more for one nobody saw; the backend takes every score', () => {
    const at = (h: number, o: { shards?: number; close?: number; won?: boolean; seen?: number } = {}) => {
      const s = quickRun(); s.t = START + h * 60; s.runner.clues = o.shards ?? 0; s.rpg!.stats.close = o.close ?? 0;
      for (let i = 0; i < (o.seen ?? 0); i++) s.log.push({ kind: 'spotted', t: s.t, d: 0, text: '' } as never);
      s.result = { kind: o.won ? 'win' : 'caught', text: '' } as never;
      const t = runTally(s), e = { player: 'abcdefgh-1', name: 'Moth', score: runScore(s), level: runSummary(s).level, days: o.won ? SURVIVE_DAYS : t.days, shards: t.shards, won: !!o.won, close: s.rpg!.stats.close, grade: null, seed: 1, v: 1001 };
      expect(parseEntry(e)).toMatchObject({ score: e.score, v: 1001 });
      return e.score;
    };
    expect(at(0)).toBe(0); expect(at(10)).toBe(10 * QUICK_SCORE.hour);
    expect(at(10, { shards: 1 })).toBeGreaterThan(at(20)); expect(at(90)).toBe(at(48)); // staying past the last day pays nothing
    expect(at(49, { shards: 3, won: true, seen: 2 })).toBeLessThan(at(49, { shards: 3, won: true }));
    for (const h of [1, 23, 24, 47, 60]) at(h, { shards: 3, close: 60 });
    at(60, { shards: 3, close: 60, won: true });
  });
});

describe('quick play: the crew', () => {
  it('pulls apart with a word each, never with a tip', () => {
    const said = (mode?: 'hardcore') => [1, 5, 9].flatMap((seed) => { const s = newSim(seed, planRun(newMeta(mode), seed)), out: string[] = []; for (let i = 0; i < 48; i++) { tick(s, 0.25); for (const x of s.toasts) if (x.who?.kind === 'rival' && x.say) out.push(x.say); } return out; });
    const tips = (xs: string[]) => xs.filter((x) => CHATTER.partTips.includes(x));
    const quick = said('hardcore');
    expect(quick.length).toBeGreaterThan(0); expect(tips(quick)).toEqual([]);
    expect(tips(said()).length).toBeGreaterThan(0);
  });
});
