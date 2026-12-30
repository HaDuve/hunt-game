import { describe, expect, it } from 'vitest';
import { HUNTER_KITS } from './cast';
import { newMeta, parseMeta, planRun, rngOf, settle, type RunSummary } from './meta';
import { BOSS, ELITES, ELITE_RANK, KIT_BOSS, KIT_ELITE, ROOKIE, ROOKIE_KITS, bossOrder, promote, remember, topHabit, type Corps } from './ranks';
import { BOSS_INTEL, bossIntel, bossOf, huntersHere, leaderIn, newSim, radioCall, rankOf, tick, type SimState } from './sim';
import { CITY } from './city';

const corps = (): Corps => ({
  boss: { name: 'Vex', app: { skin: 0, hair: 0, len: 0, beard: false, kit: KIT_BOSS } },
  elites: ['Kane', 'Moss', 'Rook'].map((name) => ({ name, app: { skin: 1, hair: 1, len: 1, beard: false, kit: KIT_ELITE } })),
});
const sum = (o: Partial<RunSummary> = {}): RunSummary => ({ kind: 'caught', cause: 'ping', start: 'oldtown', catcher: { name: 'Pike', app: { skin: 1, hair: 2, len: 1, beard: false }, nemesis: false, rank: 0 }, nemesisInPlay: false, loyal: [], days: 1, shards: 0, ...o });

describe('the chain of command: who holds which rank (owner QA, Dec 2026)', () => {
  it('the boss wears the white kit, elites the heavy one, rookies any other', () => {
    expect(HUNTER_KITS[KIT_BOSS].key).toBe('runner');
    expect(HUNTER_KITS[KIT_ELITE].key).toBe('heavy');
    expect(ROOKIE_KITS).not.toContain(KIT_BOSS);
    expect(ROOKIE_KITS).not.toContain(KIT_ELITE);
  });
  it('every run has one boss, three elites with squads, and an elite where you start', () => {
    for (const seed of [1, 2, 3, 4, 5, 11, 12, 13]) {
      const s = seed > 10 ? newSim(seed, planRun(newMeta(), seed)) : newSim(seed);
      const boss = s.hunters.filter((h) => rankOf(h) === BOSS), elites = s.hunters.filter((h) => rankOf(h) === ELITE_RANK);
      expect(boss.length).toBe(1);
      expect(elites.length).toBe(ELITES);
      expect(boss[0].app.kit).toBe(KIT_BOSS);
      expect(elites.every((e) => e.app.kit === KIT_ELITE && e.squad === e.id)).toBe(true);
      // They all start at the HQ (corp.ts); `post` is the district they patrol.
      const post = (h: (typeof s.hunters)[number]) => h.post ?? h.district;
      expect(s.hunters.some((h) => post(h) === s.d && rankOf(h) === ELITE_RANK)).toBe(true);
      expect(post(boss[0])).not.toBe(s.d);
      const rookies = s.hunters.filter((h) => rankOf(h) === ROOKIE && !h.op);
      expect(rookies.every((h) => ROOKIE_KITS.includes(h.app.kit!) && elites.some((e) => e.id === h.squad))).toBe(true);
      // No rookie shares a name with an officer.
      expect(new Set(s.hunters.map((h) => h.name)).size).toBe(s.hunters.length);
    }
  });
  it('the officers come from the save: same names run after run', () => {
    const m = newMeta();
    settle(m, sum({ kind: 'collapsed', catcher: null }), 1);
    const setup = planRun(m, 9);
    const s = newSim(9, setup);
    expect(bossOf(s)!.name).toBe(m.corps!.boss.name);
    expect(s.hunters.filter((h) => rankOf(h) === ELITE_RANK).map((h) => h.name).sort()).toEqual(m.corps!.elites.map((e) => e.name).sort());
  });
  it('your nemesis keeps their rank: as boss they take the white kit and the boss seat', () => {
    const m = newMeta();
    m.corps = corps();
    m.nemesis = { name: 'Kane', app: { skin: 1, hair: 1, len: 1, beard: false, kit: KIT_ELITE }, rank: BOSS, traits: ['eagle'], caught: 2, since: 0 };
    m.corps.boss = { name: 'Kane', app: m.nemesis.app };
    m.corps.elites[0] = { name: 'Vex', app: { skin: 0, hair: 0, len: 0, beard: false, kit: KIT_ELITE } };
    const s = newSim(4, planRun(m, 4));
    const nem = s.hunters.find((h) => h.nemesis)!;
    expect(rankOf(nem)).toBe(BOSS);
    expect(nem.app.kit).toBe(KIT_BOSS);
    expect(s.hunters.filter((h) => rankOf(h) === BOSS).length).toBe(1);
    expect(s.hunters.filter((h) => rankOf(h) === ELITE_RANK).length).toBe(ELITES);
  });
});

describe('promotion: a catch ranks your nemesis up and someone else down', () => {
  it('a rookie takes an elite seat; that elite drops to rookie', () => {
    const c = corps();
    const ch = promote(c, { name: 'Pike', app: { skin: 0, hair: 0, len: 0, beard: false } }, ROOKIE, () => 0);
    expect(ch).toMatchObject({ from: ROOKIE, to: ELITE_RANK, demoted: { name: 'Kane', from: ELITE_RANK, to: ROOKIE } });
    expect(c.elites.map((e) => e.name)).toEqual(['Pike', 'Moss', 'Rook']);
    expect(c.elites[0].app.kit).toBe(KIT_ELITE);
  });
  it('an elite takes the boss seat; the old boss steps down into the elite slot', () => {
    const c = corps();
    const ch = promote(c, c.elites[1], ELITE_RANK, () => 0);
    expect(ch).toMatchObject({ from: ELITE_RANK, to: BOSS, demoted: { name: 'Vex', from: BOSS, to: ELITE_RANK } });
    expect(c.boss.name).toBe('Moss');
    expect(c.boss.app.kit).toBe(KIT_BOSS);
    expect(c.elites.map((e) => e.name)).toEqual(['Kane', 'Vex', 'Rook']);
  });
  it('the boss is as high as it goes', () => {
    const c = corps();
    expect(promote(c, c.boss, BOSS, () => 0)).toEqual({ from: BOSS, to: BOSS });
    expect(c.boss.name).toBe('Vex');
  });
  it('settle: a rookie catcher becomes your nemesis as an elite; catching you again makes them boss', () => {
    const m = newMeta();
    m.corps = corps();
    const a = settle(m, sum(), 1);
    expect(a.nemesis).toMatchObject({ kind: 'new', change: { from: ROOKIE, to: ELITE_RANK } });
    expect(a.nemesis!.change!.demoted).toBeDefined();
    expect(m.nemesis!.rank).toBe(ELITE_RANK);
    expect(m.corps!.elites.map((e) => e.name)).toContain('Pike');
    const b = settle(m, sum({ catcher: { ...sum().catcher!, nemesis: true, rank: ELITE_RANK } }), 2);
    expect(b.nemesis).toMatchObject({ kind: 'promoted', change: { from: ELITE_RANK, to: BOSS, demoted: { name: 'Vex' } } });
    expect(m.corps!.boss.name).toBe('Pike');
    expect(m.corps!.elites.map((e) => e.name)).toContain('Vex');
    expect(m.corps!.elites.length).toBe(ELITES);
  });
  it('escape a boss nemesis and a new boss takes the seat', () => {
    const m = newMeta();
    m.corps = corps();
    m.nemesis = { name: 'Vex', app: m.corps.boss.app, rank: BOSS, traits: ['eagle'], caught: 3, since: 0 };
    const w = settle(m, sum({ kind: 'win', cause: null, catcher: null, nemesisInPlay: true }), 5);
    expect(w.nemesis?.kind).toBe('beaten');
    expect(w.nemesis?.successor?.name).toBeTruthy();
    expect(m.corps!.boss.name).not.toBe('Vex');
    expect([m.corps!.boss.name, ...m.corps!.elites.map((e) => e.name)].length).toBe(new Set([m.corps!.boss.name, ...m.corps!.elites.map((e) => e.name)]).size);
  });
  it('old saves: four nemesis ranks fold onto three and the nemesis gets their seat', () => {
    const old = { ...newMeta(), nemesis: { name: 'Dray', app: { skin: 0, hair: 0, len: 0 as const, beard: false }, rank: 3, traits: ['eagle'], caught: 4, since: 0 } } as Record<string, unknown>;
    delete old.corps;
    const m = parseMeta(JSON.stringify(old));
    expect(m.nemesis!.rank).toBe(BOSS);
    expect(m.corps!.boss.name).toBe('Dray');
  });
});

describe('what your nemesis remembers', () => {
  it('habits add up over a run, fade over runs, and the strongest one is what they act on', () => {
    const r1 = remember(undefined, { roofs: 3, sprint: 1 });
    expect(topHabit(r1)).toBe('roofs');
    const r2 = remember(r1, { hiding: 4 });
    expect(r2.roofs).toBeCloseTo(1.8);
    expect(topHabit(r2)).toBe('hiding');
    expect(topHabit({ sprint: 1 })).toBeNull();
  });
  it('the run counts what the pings and chases showed, and settle hands it to the nemesis', () => {
    const s = newSim(3);
    s.ping.next = s.t;
    s.runner.hiding = true;
    tick(s, 0.25);
    expect(s.habits?.hiding).toBe(1);
    const m = newMeta();
    settle(m, sum({ habits: { hiding: 3 } }), 1);
    expect(m.nemesis!.reads).toEqual({ hiding: 3 });
  });
  it('an elite nemesis who knows you hide sends a hunter on the ping to the nearest dumpster', () => {
    const m = newMeta();
    m.corps = corps();
    m.nemesis = { name: 'Kane', app: m.corps.elites[0].app, rank: ELITE_RANK, traits: ['eagle'], caught: 1, since: 0, reads: { hiding: 5 } };
    const setup = { ...planRun(m, 6), nemesisAt: 0, hq: undefined };
    setup.start = 0;
    const s = newSim(6, setup);
    const nem = s.hunters.find((h) => h.nemesis)!;
    expect(nem.nemesis!.read).toBe('hiding');
    nem.district = s.d; nem.pos = { ...huntersHere(s)[0].pos };
    // A dumpster near the ping, or there is nothing to send them to.
    s.runner.pos = CITY[s.d].grid.nearestWalkable(CITY[s.d].grid.spots('b')[0]);
    s.ping.next = s.t;
    tick(s, 0.25);
    const bins = CITY[s.d].grid.spots('b').map((p) => CITY[s.d].grid.nearestWalkable(p));
    const sent = s.hunters.filter((h) => h.district === s.d && h.lead === 'a ping');
    expect(sent.some((h) => h.target && bins.some((b) => b.x === h.target!.x && b.y === h.target!.y))).toBe(true);
    expect(s.toasts.some((t) => /dumpster/i.test(t.say ?? ''))).toBe(true);
  });
});

describe('orders flow down, information flows up', () => {
  const onlyRookies = (s: SimState) => { for (const h of s.hunters) if (h.district === s.d) h.rank = ROOKIE; };
  it('with an elite here, responders spread out ahead of you on orders', () => {
    const s = newSim(5);
    const [spotter] = huntersHere(s);
    expect(leaderIn(s)).not.toBeNull();
    s.track = { d: s.d, at: { ...s.runner.pos }, t: s.t, vx: 1.2, vy: 0 };
    radioCall(s, spotter);
    expect(huntersHere(s).filter((h) => h !== spotter).every((h) => h.lead === 'a radio call')).toBe(true);
  });
  it('rookies alone only pass the sighting on: everyone heads for where you were seen', () => {
    const s = newSim(5);
    onlyRookies(s);
    expect(leaderIn(s)).toBeNull();
    const [spotter, ...rest] = huntersHere(s);
    s.track = { d: s.d, at: { ...s.runner.pos }, t: s.t, vx: 1.2, vy: 0 };
    radioCall(s, spotter);
    expect(rest.every((h) => h.lead === 'a sighting' && h.target!.x === s.runner.pos.x && h.target!.y === s.runner.pos.y)).toBe(true);
    expect(s.toasts.some((t) => /rookie calls it in/.test(t.text))).toBe(true);
    // A rookie never gives an order: no names to command in their line.
    const say = s.toasts.find((t) => t.who?.id === spotter.id)!.say!;
    expect(/cut them off|box them in|flank/i.test(say)).toBe(false);
  });
  it('the boss moves a rookie to where the target was last pinged, up to a cap, never emptying a district', () => {
    expect(bossOrder([1, 3, 2], [{ d: 0, heat: 1 }], 3)).toEqual({ from: 1, to: 0 });
    expect(bossOrder([3, 3, 2], [{ d: 0, heat: 1 }], 3)).toBeNull();
    expect(bossOrder([1, 1, 1], [{ d: 0, heat: 1 }], 3)).toBeNull();
    // The quiet district gives one up before one the boss also has an eye on.
    expect(bossOrder([1, 2, 2], [{ d: 0, heat: 1 }, { d: 2, heat: 0.5 }], 3)).toEqual({ from: 1, to: 0 });
    const s = newSim(7);
    s.ping.last = { d: s.d, at: { ...s.runner.pos }, r: 10, t: s.t };
    expect(bossIntel(s)[0]).toEqual({ d: s.d, heat: 1 });
    s.t += BOSS_INTEL.fade;
    expect(bossIntel(s).length).toBe(0);
  });
});

describe('officer skills (owner QA, Dec 2026)', () => {
  it('a catch teaches the corps a skill for the catcher\'s rank; it carries into the next run', async () => {
    const { nextSkill, SKILLS } = await import('./ranks');
    expect(SKILLS[nextSkill([], BOSS)!].who).toBe('boss');
    expect(SKILLS[nextSkill([], ROOKIE)!].who).toBe('elite');
    const all = Object.keys(SKILLS).filter((k) => SKILLS[k as keyof typeof SKILLS].when === 'between');
    expect(nextSkill(all as never, BOSS)).toBeNull();
    const m = newMeta();
    m.corps = corps();
    const a = settle(m, sum({ catcher: { ...sum().catcher!, rank: BOSS } }), 1);
    expect(a.corpSkill).toBe('uplink');
    expect(m.corps!.skills).toEqual(['uplink']);
    const s = newSim(2, planRun(m, 2));
    expect(s.corpSkills).toEqual(['uplink']);
  });
  it('uplink: pings land tighter', async () => {
    const { corpHas } = await import('./sim');
    const a = newSim(3), b = newSim(3);
    b.corpSkills = ['uplink'];
    expect(corpHas(b, 'uplink')).toBe(true);
    a.ping.next = a.t; b.ping.next = b.t;
    tick(a, 0.25); tick(b, 0.25);
    expect(b.ping.last!.r).toBeCloseTo(a.ping.last!.r * 0.85);
  });
  it('run skills unlock mid-run: Dragnet on day 4, Marked for an elite who spots you twice', async () => {
    const { corpHas } = await import('./sim');
    const s = newSim(4);
    expect(corpHas(s, 'dragnet')).toBe(false);
    s.t += 3 * 1440; s.nextSpread = s.t;
    tick(s, 0.25);
    expect(corpHas(s, 'dragnet')).toBe(true);
    expect(s.toasts.some((t) => /unlocked .*Dragnet/.test(t.text))).toBe(true);
    const e = newSim(5), el = huntersHere(e).find((h) => rankOf(h) === ELITE_RANK)!;
    expect(corpHas(e, 'marked', el)).toBe(false);
    for (let i = 0; i < 2; i++) {
      el.mode = 'patrol'; el.suspicion = 100; el.blindUntil = 0;
      el.pos = { ...e.runner.pos }; el.path = [];
      // Force a fresh sighting: the elite stands on you and is sure.
      tick(e, 0.05);
      e.result = null;
    }
    expect(e.spots![el.id]).toBe(2);
    expect(corpHas(e, 'marked', el)).toBe(true);
    expect(corpHas(e, 'marked', huntersHere(e).find((h) => h !== el)!)).toBe(false);
  });
});
