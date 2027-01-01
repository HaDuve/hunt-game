// Custom Mode (owner, Dec 2026): its settings, the defaults that are Quick play's old rules (decision 296), and what every switch does
// to a run.
import { describe, expect, it } from 'vitest';
import { CITY, KINDS } from './city';
import { CUSTOM_RANGE, DEFAULT_CUSTOM, hackFits, isCustom, onRange, parseCustom, perkFits, plain, rules, skillFits, type Custom } from './custom';
import { mayAsk } from './favours';
import { stepsOf } from './flow';
import { hackPool } from './jokers';
import { FEATS, customOf, newMeta, parseMeta, planRun, settle, wornPerks, type RunSummary } from './meta';
import { dealContracts, gainXp, runCover, skillOffer } from './rpg';
import { readRun, writeRun } from './runSave';
import { roadsShut } from './simCore';
import { CHATTER, CLUES, DAY, START, SURVIVE_DAYS, canTrail, exitOpen, loot, newSim, noticeRange, pingEvery, queue, runDays, shardsNeeded, tick, type SimState } from './sim';

const run = (s: SimState, min: number) => { for (let t = 0; t < min && !s.result; t += 0.25) tick(s, 0.25); };
const save = (c: Partial<Custom> = {}) => ({ ...newMeta('hardcore'), custom: { ...DEFAULT_CUSTOM, ...c } });
const custom = (c: Partial<Custom> = {}, seed = 7) => newSim(seed, planRun(save(c), seed));
/** Alone on the street: nothing but the rules under test happens. */
const calm = (s: SimState) => { s.hunters = []; s.rivals = []; return s; };
const sum = (o: Partial<RunSummary> = {}): RunSummary => ({ kind: 'caught', cause: 'ping', start: 'oldtown', catcher: null, nemesisInPlay: false, loyal: [], met: [], ...o } as RunSummary);
const allFeats = Object.fromEntries(Object.values(FEATS).map((f) => [f.stat, f.need]));

describe('Custom Mode: the settings', () => {
  it('are kept with the save; one from Quick play gets the defaults, a story save has none', () => {
    const m = save({ hacks: true, needsRate: 150 });
    expect(parseMeta(JSON.stringify(m)).custom).toEqual(m.custom);
    expect(parseMeta(JSON.stringify(newMeta('hardcore'))).custom).toEqual(DEFAULT_CUSTOM);
    expect(customOf(parseMeta(JSON.stringify(newMeta())))).toBeNull();
  });
  it('a broken or an older one is mended: off the rail comes back on it, nonsense is the default', () => {
    expect(parseCustom({ days: 99, keyShards: 0, xpRate: 130, needs: 'yes', hacks: true, what: 1 })).toEqual({ ...DEFAULT_CUSTOM, days: 7, keyShards: 1, xpRate: 125, hacks: true });
    expect(parseCustom(null)).toEqual(DEFAULT_CUSTOM);
    for (const k of Object.keys(CUSTOM_RANGE) as (keyof typeof CUSTOM_RANGE)[]) expect(onRange(k, DEFAULT_CUSTOM[k])).toBe(DEFAULT_CUSTOM[k]);
  });
  it('go into the next run, and stay what they were in a run under way', () => {
    const m = save({ days: 3, keyShards: 2 }), s = newSim(7, planRun(m, 7));
    m.custom!.days = 5;
    expect([runDays(s), shardsNeeded(s), s.clues.length, isCustom(s)]).toEqual([3, 2, 2, true]);
    expect(isCustom(newSim(7, planRun(newMeta(), 7)))).toBe(false);
  });
});

describe('Custom Mode: the defaults are Quick play', () => {
  const quick = (seed = 7) => custom({}, seed);
  it('and a run left behind as Quick play plays on by them, minute for minute', () => {
    const { custom: _c, speedKit: _k, ...old } = planRun(save(), 7), a = quick(), b = newSim(7, { ...old, hard: true });
    expect(rules(b)).toEqual(rules(a));
    run(a, 400); run(b, 400);
    expect(b.runner).toEqual(a.runner); expect(b.hunters.map((h) => h.pos)).toEqual(a.hunters.map((h) => h.pos));
  });
  it('the same city as story, without mods', () => {
    const story = newMeta(), mine = save();
    for (const m of [story, mine]) { m.perks = ['bottle']; m.loadout = ['bottle']; }
    const a = planRun(story, 11), h = planRun(mine, 11);
    expect([h.keys, h.layout, h.start, h.startAt]).toEqual([a.keys, a.layout, a.start, a.startAt]);
    expect(a.perks).toEqual(['bottle']); expect(h.perks).toEqual([]);
  });
  it('earns no mod, slot or pick, however well you ran; a new district every other run', () => {
    const m = save();
    for (let i = 1; i <= 6; i++) {
      const was = m.unlocked.length, got = settle(m, sum({ feats: allFeats }), i);
      expect(got.slot).toBe(false); expect(got.speedKit).toBeUndefined();
      expect(got.got.every((r) => r.kind === 'district')).toBe(true);
      expect(m.unlocked.length - was).toBe(i % 2 === 0 && was < KINDS.length ? 1 : 0);
      expect([m.offer, m.perks, m.slots]).toEqual([null, [], 2]);
    }
  });
  it('starts without a hack, and a shard neither promises nor offers one', () => {
    const s = quick();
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
    const s = quick(), rp = s.rpg!;
    expect(gainXp(s, 500)).toBe(0);
    runCover(s, 60, { ooc: false, chased: false, paused: false });
    dealContracts(s, 2);
    run(s, 30);
    expect([rp.xp, rp.level, rp.picks, rp.contracts]).toEqual([0, 1, 0, []]);
  });
  it('finds only food, water and rest; nobody trades and nobody carries a keycard', () => {
    const s = quick();
    for (let i = 0; i < 60; i++) expect(loot(s, 3)).toBe(0);
    expect(s.jokers).toEqual([]); expect(s.rpg!.picks).toBe(0);
    expect(Object.keys(s.rpg!.fixers ?? {})).toEqual([]);
    expect(s.hunters.some((h) => h.card)).toBe(false);
    s.exit.known = true;
    expect(canTrail(s)).toBe(false);
  });
  it('opens the backdoor after two days, like Story-Mode; a run saved with four keeps its four', () => {
    const was = quick(); delete was.setup.days;
    const s = quick(), old = readRun(writeRun({ s: was, extra: {} as never }))!.s;
    expect([runDays(s), runDays(newSim(7, planRun(newMeta(), 7))), SURVIVE_DAYS, runDays(old)]).toEqual([2, 2, 2, 4]);
    s.t = START + 2 * DAY - 1; expect(exitOpen(s)).toBe(false);
    s.t = old.t = START + 2 * DAY; expect([exitOpen(s), exitOpen(old)]).toEqual([true, false]);
  });
  it('the crew pulls apart with a word each, never with a tip; with the story they give tips again', () => {
    const said = (c: Partial<Custom>) => [1, 5, 9].flatMap((seed) => { const s = custom(c, seed), out: string[] = []; for (let i = 0; i < 48; i++) { tick(s, 0.25); for (const x of s.toasts) if (x.who?.kind === 'rival' && x.say) out.push(x.say); } return out; });
    const tips = (xs: string[]) => xs.filter((x) => CHATTER.partTips.includes(x));
    expect(said({}).length).toBeGreaterThan(0); expect(tips(said({}))).toEqual([]);
    expect(tips(said({ story: true })).length).toBeGreaterThan(0);
  });
});

describe('Custom Mode: every switch', () => {
  it('hacks: one to start with, traders, a keycard, finds, and never a pick or XP without XP', () => {
    const s = custom({ hacks: true });
    expect(s.jokers).toHaveLength(1);
    expect(Object.keys(s.rpg!.fixers!).length).toBeGreaterThan(0);
    run(s, 1); expect(s.hunters.some((h) => h.card)).toBe(true);
    for (let i = 0; i < 80; i++) { s.jokers = []; expect(loot(s)).toBeLessThan(3); }
    expect([s.rpg!.picks, s.rpg!.xp]).toEqual([0, 0]);
    expect(hackPool(s.setup)).not.toContain('datatape'); expect(hackPool(s.setup)).toContain('smoke');
  });
  it('XP: levels and jobs at the pace you set, and no hack without hacks', () => {
    const paid = (xpRate: number) => { const s = custom({ xp: true, xpRate }); s.rpg!.wear = {}; return gainXp(s, 100); };
    expect([paid(50), paid(100), paid(300)]).toEqual([50, 100, 300]);
    const s = custom({ xp: true }); run(s, 1);
    expect(s.rpg!.contracts).toHaveLength(3); expect(s.jokers).toEqual([]);
    for (let i = 0; i < 80; i++) expect(loot(s)).not.toBe(2);
    expect(s.jokers).toEqual([]);
    for (let i = 0; i < 60; i++) { s.rpg!.picks = 1; s.rpg!.offer = null; for (const o of skillOffer(s)!) expect(['mirror', 'compiler', 'cortex']).not.toContain(o.key); }
  });
  it('mods: worn and earned as in story, but only what is of use, and earned by the rules of the run', () => {
    const m = save({ mods: true, needs: false }); m.perks = ['bottle', 'gobag', 'pockets']; m.loadout = ['bottle', 'gobag'];
    expect(wornPerks(m)).toEqual(['gobag']);
    const plan = planRun(m, 7);
    expect(plan.perks).toEqual(['gobag']); expect(plan.feats).toContain('lightfeet');
    settle(m, sum({ feats: { chases: 99 } }), 1); expect(m.perks).toContain('lightfeet');
    m.custom!.mods = false; settle(m, sum({ feats: { spots: 99 }, mods: true }), 2); expect([...m.perks, ...(m.offer?.cards ?? []).map((c) => (c as { key: string }).key)]).toContain('speedhack');
    expect(perkFits(DEFAULT_CUSTOM, 'speedhack')).toBe(false);
  });
  it('side quests: off, nobody asks for a favour and the crew has no jobs', () => {
    const asked = (quests: boolean) => { const s = calm(custom({ quests, xp: true })); s.t = START + 4 * 60; s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; dealContracts(s, 1); return [s.npcs.some((n) => mayAsk(s, n)), s.rpg!.contracts.length > 0]; };
    expect(asked(true)).toEqual([true, true]); expect(asked(false)).toEqual([false, false]);
  });
  it('needs: off they stay full, else they run down as fast as you set', () => {
    const lost = (c: Partial<Custom>) => { const s = calm(custom(c)), was = { ...s.runner.needs }; s.exit.known = false; run(s, 120); const n = s.runner.needs; return [was.thirst - n.thirst, was.hunger - n.hunger, was.energy - n.energy]; };
    const one = lost({}), two = lost({ needsRate: 200 });
    one.forEach((x, i) => { expect(x).toBeGreaterThan(0); expect(two[i]).toBeCloseTo(2 * x, 3); });
    const s = calm(custom({ needs: false })); run(s, 60); expect(s.runner.needs).toEqual({ thirst: 100, hunger: 100, energy: 100 });
    for (let i = 0; i < 40; i++) loot(s); expect(s.toasts.some((x) => /water|snack|energy drink/.test(x.text))).toBe(false);
  });
  it('pings: off there is never one, else they come as often as you set', () => {
    const s = custom({ pings: false, speed: false }); s.hunters = []; run(s, 26 * 60);
    expect([s.ping.last, s.ping.warned]).toEqual([null, false]);
    const far = (pingHours: number) => pingEvery(custom({ pingHours }));
    expect(far(4)).toBeCloseTo(far(8) / 2); expect(far(16)).toBeCloseTo(far(8) * 2);
  });
  it('a run without pings survives being saved', () => {
    const s = readRun(writeRun({ s: custom({ pings: false }), extra: {} as never }))!.s;
    expect(s.ping.next).toBe(Infinity); run(s, 30); expect(s.ping.last).toBeNull();
  });
  it('speedhunts: none, and on open roads unless you say so', () => {
    const s = custom({ speed: false }); run(s, 60); expect(s.speed).toBeUndefined();
    const hunted = (c: Partial<Custom>) => { const x = custom(c); x.speed = { day: 1, calls: 1, ready: 0, plan: null, judged: {}, hunt: { target: 'you', d: x.d, since: x.t, until: x.t + 400, used: 1, hits: 1, next: x.t + 200 } }; return roadsShut(x); };
    expect([hunted({}), hunted({ speedShuts: true })]).toEqual([false, true]);
    // On by default until Dec 2026, so an older save has it on without anybody having asked for it.
    expect(parseCustom({ days: 3, speedBlocks: true })).toMatchObject({ days: 3, speedShuts: false });
    expect(hackFits(DEFAULT_CUSTOM, 'gatecrash')).toBe(false); expect(hackFits({ ...DEFAULT_CUSTOM, speedShuts: true }, 'gatecrash')).toBe(true); expect(skillFits({ ...DEFAULT_CUSTOM, speed: false }, 'faraday')).toBe(false);
  });
  it('one speedhunt a day unless you say so; a save keeps a number you chose, a run the one it started with', () => {
    expect([rules(custom()).speedDaily, rules(newSim(7, planRun(newMeta(), 7))).speedDaily]).toEqual([1, 1]);
    // `speedPerDay` was 2 for everybody who never touched it.
    expect([{ speedPerDay: 2 }, { speedPerDay: 3 }, { speedPerDay: 2, speedDaily: 2 }].map((c) => parseCustom(c).speedDaily)).toEqual([1, 3, 2]);
    const s = custom(), { speedDaily: _d, ...c } = s.setup.custom!; s.setup.custom = { ...c, speedPerDay: 2 } as never;
    expect(rules(readRun(writeRun({ s, extra: {} as never }))!.s).speedDaily).toBe(2);
  });
  it('one shard unless you say so, in both modes; a save keeps a number you chose, a run the one it started with', () => {
    const story = () => newSim(7, planRun(newMeta(), 7));
    expect([custom(), story(), newSim(7), custom({ keyShards: 3 })].map((s) => [shardsNeeded(s), s.clues.length])).toEqual([[1, 1], [1, 1], [1, 1], [3, 3]]);
    // `shards` was 3 for everybody who never touched it.
    expect([{ shards: 3 }, { shards: 2 }, { shards: 3, keyShards: 3 }].map((c) => parseCustom(c).keyShards)).toEqual([1, 2, 3]);
    const old = story(); delete old.setup.shards;
    expect([old, story()].map((s) => shardsNeeded(readRun(writeRun({ s, extra: {} as never }))!.s))).toEqual([3, 1]);
  });
  it('one shard is the whole key, and it shows the way', () => {
    const s = calm(custom()), c = s.clues[0];
    s.d = c.d; s.npcs = s.people[c.d]; s.runner.pos = CITY[c.d].grid.nearestWalkable(c.at);
    queue(s, { kind: 'spot', at: c.at, spot: 'clue', verb: 'pickup' }); run(s, 20);
    expect(s.exit.known).toBe(true); expect(CLUES).toBe(1);
  });
  it('hunters notice you from as far as you set', () => { expect(noticeRange(custom({ sight: 50 }))).toBeCloseTo(noticeRange(custom()) / 2); });
  it('the story alone makes a run stop for cards', () => { expect([plain(custom()), plain(custom({ story: true })), plain(newSim(7, planRun(newMeta(), 7)))]).toEqual([true, false, false]); });
});
