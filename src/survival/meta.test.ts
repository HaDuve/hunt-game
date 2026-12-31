import { describe, expect, it } from 'vitest';
import { BARRIERS, CITY, KINDS, OPPOSITE, ROADS, Side, planCity } from './city';
import { cleanAlias, typingAlias, ALIAS_MAX, claim, districtCount, FEATS, featBest, featText, finalePending, lockedPerks, nextFeats, PERKS, type PerkKey, LEAKS, newGamePlus, newMeta, nextStep, parseMeta, planRun, rivalCrew, settle, rngOf, RunSummary } from './meta';
import { debriefData } from './story';
import { cleanName, LIMITS } from '../../backend/leaderboard/src/board';
import { districtLight, newSim, pingEvery, PING, handSize, tick, useJoker, jokerWait, jokerRunning, JOKER_TIME, PERK_TUNING, npcInBed, hour, RIVALS, rivalsLeft } from './sim';
import { doorOf } from './simCore';
import { postOf } from './corp';
import { dist } from './world';

const sum = (o: Partial<RunSummary> = {}): RunSummary => ({ kind: 'caught', cause: 'ping', start: 'oldtown', catcher: { name: 'Vex', app: { skin: 1, hair: 2, len: 1, beard: false }, nemesis: false }, nemesisInPlay: false, loyal: [], days: 1, shards: 0, ...o });

describe('end screens show, not tell', () => {
  it('marks a new personal best by how much it beat the old one, from the second run on', () => {
    const m = newMeta();
    expect(settle(m, sum({ days: 1, shards: 1 }), 1).best).toEqual({});
    expect(settle(m, sum({ days: 2, shards: 1 }), 2).best).toEqual({ days: 1 });
    expect(settle(m, sum({ days: 1, shards: 3 }), 3).best).toEqual({ shards: 2 });
    expect(settle(m, sum({ days: 2, shards: 3 }), 4).best).toEqual({});
    expect(parseMeta(JSON.stringify(m)).best).toEqual({ days: 2, shards: 3 });
  });
  it('end buttons lead to the pick while one is open, otherwise straight into the next run', () => {
    expect(nextStep([{ kind: 'perk', key: 'jammer' }, { kind: 'perk', key: 'transit' }], 1)).toBe('pick');
    expect(nextStep([{ kind: 'slot' }], 0)).toBe('run');
    expect(nextStep([], 0)).toBe('run');
  });
  it('folds the numbers and the rest into the full case file, each with an icon and a word', () => {
    const s = newSim(1, planRun(newMeta(), 1));
    s.result = { kind: 'collapsed', text: '' };
    const d = debriefData(s);
    expect(d.stats.every((x) => x.icon && x.label && x.value)).toBe(true);
    expect(d.card.fix).toBeTruthy();
    // decision 153: every list says what it is
    expect(d.more.every((x) => x.heading && x.rows.length)).toBe(true);
  });
  it('calls an escape a close shave only when a hunter came within 6 steps', () => {
    const s = newSim(1, planRun(newMeta(), 1));
    s.result = { kind: 'win', text: '' };
    const scene = (near: number) => {
      s.log = [near + 5, near].map((n) => ({ t: 8 * 60, d: 0, kind: 'spotted', text: '', near: n })) as never;
      const x = debriefData(s).card;
      return [x.title, x.text];
    };
    expect(scene(6)[0]).toBe('Close shave');
    expect(scene(18)).toEqual(['Kept your distance', `The nearest hunter got within 18 steps. Day 1 · 08:00, ${CITY[0].name}.`]);
  });
  it('leaves the emoji of a hack out of the full case file, where the row has its own icon', () => {
    const s = newSim(1, planRun(newMeta(), 1));
    s.result = { kind: 'caught', text: '' };
    s.log = [{ t: 8 * 60, d: 0, kind: 'joker', text: 'Ran 💨 smoke.exe' }] as never;
    expect(debriefData(s).log[0].entries[0].text).toBe('Ran smoke.exe');
  });
});

describe('meta-progression', () => {
  it('starts the first run at 08:00 and later runs at any time of day', () => {
    const m = newMeta();
    expect(planRun(m, 1).startAt).toBe(8 * 60);
    expect(newSim(1, planRun(m, 1)).t).toBe(8 * 60);
    m.runs = 1;
    const hours = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const p = planRun(m, 500 + i * 7), s = newSim(i, p);
      expect(s.t).toBe(p.startAt);
      expect(s.t).toBeGreaterThanOrEqual(0); expect(s.t).toBeLessThan(24 * 60);
      expect(s.ping.next).toBe(s.t + PING.every + RIVALS.split * RIVALS.count);
      hours.add(hour(s.t));
    }
    expect(hours.size).toBeGreaterThan(12);
  });
  it('never starts in one of the last three start districts', () => {
    const m = { ...newMeta(), unlocked: KINDS.map((k) => k.key) };
    for (let i = 0; i < 40; i++) {
      const p = planRun(m, 1000 + i * 31);
      const start = p.keys[p.start];
      expect(m.starts.slice(0, 3)).not.toContain(start);
      expect(new Set(p.keys).size).toBe(p.keys.length);
      m.starts = [start, ...m.starts].slice(0, 3);
    }
  });
  it('wires every run as one connected city on a street map, all twelve kinds playable', () => {
    const m = { ...newMeta(), runs: 8, unlocked: KINDS.map((k) => k.key) };
    const seen = new Set<string>();
    const step: Record<Side, [number, number]> = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
    for (let i = 0; i < 30; i++) {
      const p = planRun(m, 77 + i * 13);
      const s = newSim(5 + i, p);
      p.keys.forEach((k) => seen.add(k));
      expect(s.d).toBe(p.start);
      expect(CITY.length).toBe(p.keys.length);
      // A tree at least, never a road between every pair.
      expect(ROADS.length).toBeGreaterThanOrEqual(CITY.length - 1);
      expect(ROADS.length).toBeLessThan((CITY.length * (CITY.length - 1)) / 2);
      // Everything reachable on foot.
      const reach = new Set([0]);
      for (let k = 0; k < CITY.length; k++) for (const d of CITY) if (reach.has(d.id)) for (const to of Object.values(d.gates)) reach.add(to!);
      expect(reach.size).toBe(CITY.length);
      for (const d of CITY) {
        expect(d.key).toBe(p.keys[d.id]);
        expect(d.grid.spots('F').length + d.grid.spots('i').length).toBeGreaterThan(0);
        for (const [side, to] of Object.entries(d.gates) as [Side, number][]) {
          // The road on a district's north side leads to the square drawn north of it, and comes back from the south.
          const o = CITY[to].cell!, c = d.cell!;
          expect([o.x - c.x, o.y - c.y]).toEqual(step[side]);
          expect(CITY[to].gates[OPPOSITE[side]]).toBe(d.id);
        }
      }
      for (const b of BARRIERS) expect(Object.values(CITY[b.a].gates)).not.toContain(b.b);
    }
    expect(seen.size).toBe(KINDS.length);
  });
  it('plans 3 to 9 districts, more on later runs, never more than unlocked', () => {
    const avg = (runs: number, unl = 12) => { let t = 0; for (let i = 0; i < 400; i++) { const n = districtCount(runs, unl, rngOf(i * 7 + runs)); expect(n).toBeGreaterThanOrEqual(3); expect(n).toBeLessThanOrEqual(Math.min(9, unl)); t += n; } return t / 400; };
    expect(avg(0)).toBeLessThan(4.2);
    expect(avg(5)).toBeGreaterThan(avg(0) + 1.2);
    expect(avg(12)).toBeGreaterThan(7);
    expect(avg(12, 5)).toBeLessThanOrEqual(5);
    const big = new Set<number>(); for (let i = 0; i < 300; i++) big.add(districtCount(20, 12, rngOf(i)));
    expect(big.has(9)).toBe(true);
  });
  it('makes the new districts play differently: dark yards, a bright strip, an extra patrol in the civic quarter', () => {
    const run = (key: (typeof KINDS)[number]['key']) => {
      const s = newSim(9, { run: 2, keys: ['oldtown', key, 'harbor'], mirror: false, layout: planCity(3, rngOf(1)), start: 0, perks: [], nemesis: null, nemesisAt: 1, contacts: [] });
      const lamps = districtLight(1, 23 * 60).sources.filter((x) => x.kind === 'lamp').length;
      return { lamps, hunters: s.hunters.filter((h) => h.district === 1).length };
    };
    const base = run('downtown'), yards = run('yards'), strip = run('strip'), civic = run('civic');
    expect(yards.lamps).toBeLessThan(base.lamps * 0.7);
    expect(strip.lamps).toBeGreaterThan(base.lamps * 1.5);
    expect(civic.hunters).toBe(base.hunters + 1);
  });
  it('lays a city out on at most 3×3 squares, each square once', () => {
    for (let n = 3; n <= 9; n++) for (let i = 0; i < 40; i++) {
      const l = planCity(n, rngOf(n * 1000 + i));
      expect(l.cells.length).toBe(n);
      expect(new Set(l.cells.map((c) => `${c.x},${c.y}`)).size).toBe(n);
      for (const c of l.cells) { expect(c.x).toBeGreaterThanOrEqual(0); expect(c.x).toBeLessThan(3); expect(c.y).toBeGreaterThanOrEqual(0); expect(c.y).toBeLessThan(3); }
      for (const [a, b] of l.links) expect(Math.abs(l.cells[a].x - l.cells[b].x) + Math.abs(l.cells[a].y - l.cells[b].y)).toBe(1);
    }
  });
  it('adds what a contact did this run to their record; new contacts keep what they did on the run you met them', () => {
    const m = newMeta();
    const app = { skin: 1, hair: 2, len: 1 as const, beard: false };
    settle(m, sum({ loyal: [{ name: 'Mo', role: 'cleaner', app, key: 'harbor', since: 1, help: { runs: 1, food: 1 } }] }), 1);
    expect(m.contacts[0].help).toEqual({ runs: 1, food: 1 });
    settle(m, sum({ met: [{ name: 'Mo', key: 'harbor', favours: { tips: 1, food: 2 } }] }), 2);
    expect(m.contacts[0].help).toEqual({ runs: 2, food: 3, tips: 1 });
    // Met but asked for nothing: one more run on record, no made-up favours.
    settle(m, sum({ met: [{ name: 'Mo', key: 'harbor' }] }), 3);
    expect(m.contacts[0].help).toEqual({ runs: 3, food: 3, tips: 1 });
    // A namesake in another district is someone else.
    settle(m, sum({ met: [{ name: 'Mo', key: 'market', favours: { lift: 1 } }] }), 4);
    expect(m.contacts[0].help?.lift).toBeUndefined();
  });
  it('puts a new district into the next run', () => {
    const m = newMeta();
    claim(m, { kind: 'district', key: 'campus' });
    for (let i = 0; i < 10; i++) expect(planRun(m, i).keys).toContain('campus');
  });
  it('turns your catcher into a nemesis, promotes them, and retires them when you escape', () => {
    const m = newMeta();
    const a = settle(m, sum(), 1);
    expect(a.nemesis?.kind).toBe('new');
    expect(m.nemesis?.traits).toEqual(['bloodhound']);
    // Catching you made them your nemesis and an elite (owner QA, Dec 2026).
    expect(m.nemesis?.rank).toBe(1);
    const b = settle(m, sum({ cause: 'outrun', catcher: { ...sum().catcher!, nemesis: true } }), 2);
    expect(b.nemesis?.kind).toBe('promoted');
    expect(m.nemesis?.rank).toBe(2);
    expect(m.nemesis?.traits).toEqual(['bloodhound', 'sprinter']);
    const c = settle(m, sum({ kind: 'win', cause: null, catcher: null, nemesisInPlay: true }), 3);
    expect(c.nemesis?.kind).toBe('beaten');
    expect(m.nemesis).toBeNull();
  });
  it('every other run brings three districts to choose from, whatever caught you; the runs between bring nothing by themselves', () => {
    const m = newMeta(), kinds = () => m.offer?.cards.map((c) => c.kind) ?? null;
    settle(m, sum({ cause: 'hacker' }), 1); expect(kinds()).toBeNull();
    settle(m, sum({ cause: 'hacker' }), 2); expect(kinds()).toEqual(['district', 'district', 'district']);
    claim(m, m.offer!.cards[0]);
    settle(m, sum(), 3); expect(kinds()).toBeNull();
    expect(m.perks).toEqual([]);
  });
  it('the third perk slot opens by itself from run 3', () => {
    const m = newMeta();
    expect(settle(m, sum(), 1).slot).toBe(false);
    settle(m, sum(), 2);
    expect(settle(m, sum(), 3).slot).toBe(true);
    expect(m.slots).toBe(3);
  });
  it('keeps loyal people as contacts who are loyal from the start next run', () => {
    const m = newMeta();
    settle(m, sum({ loyal: [{ name: 'Mara', role: 'local', app: { skin: 0, hair: 0, len: 2, beard: false }, key: 'oldtown', since: 1 }] }), 5);
    const p = { ...planRun(m, 9), keys: ['oldtown', 'downtown', 'harbor', 'riverside'] as const };
    const s = newSim(9, { ...p, keys: [...p.keys], contacts: m.contacts });
    const mara = s.people[0].find((n) => n.contact)!;
    expect(mara.name).toBe('Mara');
    expect(mara.loyal).toBe(true);
  });
  it('applies perks at the start of a run', () => {
    const base = newSim(3);
    const s = newSim(3, { ...base.setup, perks: ['bottle', 'burner', 'gobag', 'jammer', 'pockets'] });
    expect(s.runner.needs.hunger).toBe(100);
    expect(s.jokers.length).toBe(base.jokers.length + 1);
    expect(s.runner.look).not.toBe('hacker');
    expect(pingEvery(s)).toBe(PING.every + RIVALS.split * rivalsLeft(s).length);
    expect(handSize(s)).toBe(4);
  });
  it('Nutri-stims: never hungry; Burner jokers recharge instead of running out; Safehouse key adds a safehouse', () => {
    const base = newSim(3);
    const s = newSim(3, { ...base.setup, perks: ['bottle', 'burner', 'safehouse'] });
    expect(s.jokers[0]).toBe('safehouse');
    expect(base.jokers).not.toContain('safehouse');
    for (const h of s.hunters) h.district = (s.d + 1) % 4; // nobody about: this is about the perks, not a chase
    const thirst = s.runner.needs.thirst;
    for (let i = 0; i < 4 * 170; i++) tick(s, 0.25);
    expect(s.runner.needs.hunger).toBe(100);
    expect(s.runner.needs.thirst).toBeLessThan(thirst);
    s.jokers[1] = 'rations'; // an instant hack: its recharge starts right away
    const n = s.jokers.length, j = s.jokers[1];
    useJoker(s, 1);
    expect(s.jokers.length).toBe(n); // kept
    expect(jokerWait(s, j)).toBe(PERK_TUNING.jokerRecharge);
    useJoker(s, 1); // still recharging: nothing happens
    expect(jokerWait(s, j)).toBe(PERK_TUNING.jokerRecharge);
  });
  it('Burner hacks start recharging only once their effect ends (owner QA, Dec 2026)', () => {
    const base = newSim(3);
    const s = newSim(3, { ...base.setup, perks: ['burner'] });
    for (const h of s.hunters) h.district = (s.d + 1) % 4;
    // A timed hack: 10 h off the grid, then the 6 h recharge.
    s.jokers = ['regen', 'decoy'];
    useJoker(s, 0);
    expect(jokerRunning(s, 'regen')).toBe(true);
    expect(jokerWait(s, 'regen')).toBe(JOKER_TIME.regen + PERK_TUNING.jokerRecharge);
    for (let i = 0; i < 4 * 60; i++) tick(s, 0.25);
    expect(jokerWait(s, 'regen')).toBe(JOKER_TIME.regen - 60 + PERK_TUNING.jokerRecharge);
    // An open-ended one: the decoy holds until a ping hits it, then the hunters' calm runs out, then it recharges.
    s.offGridUntil = 0;
    useJoker(s, 1);
    expect(jokerRunning(s, 'decoy')).toBe(true);
    tick(s, 0.25);
    expect(jokerRunning(s, 'decoy')).toBe(true); // planted, waiting for the ping
    s.ping.next = s.t + 2;
    let t = 0;
    while (s.ping.decoy && t++ < 4 * 60 * 24) tick(s, 0.25);
    expect(s.ping.decoy).toBeNull();
    const hit = s.t;
    expect(jokerRunning(s, 'decoy')).toBe(true);
    const calm = s.jokerLive!.decoy! - hit;
    expect(calm).toBeGreaterThan(0);
    while (jokerRunning(s, 'decoy') && t++ < 4 * 60 * 24) tick(s, 0.25);
    expect(s.result).toBeFalsy();
    expect(jokerWait(s, 'decoy')).toBeGreaterThan(PERK_TUNING.jokerRecharge - 1);
    expect(jokerWait(s, 'decoy')).toBeLessThanOrEqual(PERK_TUNING.jokerRecharge);
  });
  it('Burner safehouse recharges only after you leave it', () => {
    const base = newSim(3);
    const s = newSim(3, { ...base.setup, perks: ['burner', 'safehouse'] });
    for (const h of s.hunters) h.district = (s.d + 1) % 4;
    useJoker(s, 0);
    expect(s.escort).toBeTruthy();
    expect(jokerRunning(s, 'safehouse')).toBe(true);
    let t = 0;
    while (!s.stay && t++ < 4 * 60 * 6) tick(s, 0.25);
    expect(s.stay?.npc).toBeNull();
    expect(jokerRunning(s, 'safehouse')).toBe(true);
    while (s.stay && t++ < 4 * 60 * 30) tick(s, 0.25);
    expect(s.stay).toBeNull();
    tick(s, 0.25);
    expect(jokerRunning(s, 'safehouse')).toBe(false);
    expect(jokerWait(s, 'safehouse')).toBe(PERK_TUNING.jokerRecharge);
  });
  it('places your nemesis in the planned district with their face', () => {
    const m = newMeta();
    settle(m, sum(), 1);
    const p = planRun(m, 11);
    const s = newSim(11, p);
    const h = s.hunters.find((x) => x.nemesis)!;
    expect(postOf(h)).toBe(p.nemesisAt); // they start at the HQ (338), and drive there
    expect(h.name).toBe('Vex');
    expect(p.nemesisAt).not.toBe(p.start);
  });
});

describe('every perk is earned with a feat (decision 282)', () => {
  /** Exactly enough for these perks. */
  const feats = (...ks: PerkKey[]) => Object.fromEntries(ks.map((k) => [FEATS[k].stat, FEATS[k].need]));
  const cards = (m: ReturnType<typeof newMeta>) => m.offer?.cards.map((c) => c.kind === 'slot' ? 'slot' : c.key) ?? null;
  it('no feat, no perk and no pick', () => {
    const m = newMeta();
    const almost = Object.fromEntries(Object.values(FEATS).map((f) => [f.stat, f.need - 1]));
    const got = settle(m, sum({ feats: almost }), 1);
    expect([m.perks, m.offer, got.got]).toEqual([[], null, []]);
  });
  it('one feat: the perk is yours and on for the next run, with nothing to pick', () => {
    const m = newMeta(), done = settle(m, sum({ feats: feats('jammer') }), 1);
    expect(done.got).toEqual([{ kind: 'perk', key: 'jammer' }]);
    expect(m.offer).toBeNull();
    expect(planRun(m, 5).perks).toEqual(['jammer']);
    expect(settle(m, sum({ feats: feats('jammer') }), 3).got).toEqual([]);
  });
  it('several feats: you keep one, and the rest have to be earned again', () => {
    const m = newMeta(), done = settle(m, sum({ feats: feats('burner', 'hobo', 'gobag') }), 1);
    expect(done.got).toEqual([]);
    expect(cards(m)).toEqual(['gobag', 'hobo', 'burner']);
    claim(m, m.offer!.cards[2]);
    expect([m.perks, m.offer]).toEqual([['burner'], null]);
    settle(m, sum(), 3); expect(m.perks).toEqual(['burner']);
    settle(m, sum({ feats: feats('hobo') }), 5); expect(m.perks).toEqual(['burner', 'hobo']);
  });
  it('one perk and new districts come together; a pick between perks pushes the districts back one run', () => {
    const m = newMeta(); m.runs = 1;
    expect(settle(m, sum({ feats: feats('hobo') }), 2).got).toHaveLength(1);
    expect(m.offer!.cards.map((c) => c.kind)).toEqual(['district', 'district', 'district']);
    const n = newMeta(); n.runs = 1;
    settle(n, sum({ feats: feats('hobo', 'gobag') }), 2); expect(cards(n)).toEqual(['gobag', 'hobo']);
    claim(n, n.offer!.cards[0]);
    settle(n, sum(), 3); expect(n.offer!.cards.map((c) => c.kind)).toEqual(['district', 'district', 'district']);
    claim(n, n.offer!.cards[0]);
    settle(n, sum(), 4); settle(n, sum(), 5); expect(n.offer).toBeNull();
  });
  it('the last district is simply yours', () => {
    const m = newMeta(); m.runs = 1; m.unlocked = KINDS.slice(1).map((k) => k.key);
    expect(settle(m, sum(), 2).got).toEqual([{ kind: 'district', key: KINDS[0].key }]);
    expect([m.unlocked.length, m.offer]).toEqual([KINDS.length, null]);
  });
  it('every perk has its own feat, and a run is told which are still to do, easiest first', () => {
    expect(Object.keys(FEATS).sort()).toEqual(Object.keys(PERKS).sort());
    expect(new Set(Object.values(FEATS).map((f) => f.stat)).size).toBe(Object.keys(PERKS).length);
    expect(planRun({ ...newMeta(), perks: ['gobag', 'burner'] }, 1).feats).toEqual(['lightfeet', 'jammer', 'hobo', 'pockets', 'bottle', 'streetsmarts', 'transit', 'safehouse', 'speedhack', 'bosstap']);
  });
  it('the list remembers your best run at each feat you have not managed yet', () => {
    const m = newMeta();
    settle(m, sum({ feats: { chases: 2 } }), 1); settle(m, sum({ feats: { chases: 1, jacks: 1 } }), 3);
    expect([featText('lightfeet'), featBest(m, 'lightfeet'), featBest(m, 'burner'), featBest(m, 'hobo')]).toEqual(['Shake off 4 chases', 2, 1, 0]);
    settle(m, sum({ feats: feats('gobag', 'lightfeet') }), 5);
    // Done, but another perk was kept: a "best" of 4 out of 4 next to a lock would read like a bug.
    expect(featBest(m, 'lightfeet')).toBe(0);
  });
  it('a run counts the three feats you are closest to', () => {
    expect(nextFeats(lockedPerks(newMeta()), {}).map((f) => f.k)).toEqual(['gobag', 'lightfeet', 'jammer']);
    expect(nextFeats(['gobag', 'hobo', 'burner', 'safehouse'], { jacks: 2, searches: 20, looks: 1 })).toEqual([
      { k: 'hobo', need: 8, have: 8 }, { k: 'burner', need: 3, have: 2 }, { k: 'gobag', need: 3, have: 1 }]);
  });
  it('saves keep what they own once a run has ended; an untouched save gives the old starter perks back', () => {
    const had = { ...newMeta(), perks: ['bottle', 'burner', 'safehouse'], loadout: ['bottle', 'burner'] };
    expect(parseMeta(JSON.stringify(had))).toMatchObject({ perks: [], loadout: [] });
    expect(parseMeta(JSON.stringify({ ...had, runs: 1 }))).toMatchObject({ perks: had.perks, loadout: had.loadout });
    expect(parseMeta(JSON.stringify({ ...newMeta(), runs: 1, perks: ['jammer'] })).perks).toEqual(['jammer']);
  });
  it('an old save that was owed two picks gets one', () => {
    expect(parseMeta(JSON.stringify({ ...newMeta(), offer: { cards: [], picks: 2 } })).offer?.picks).toBe(1);
  });
  it('saves from before decision 131 get an empty handle and the classic hoodie', () => {
    const { you: _, ...pre } = newMeta();
    expect(parseMeta(JSON.stringify(pre)).you).toEqual({ alias: '', hood: 0 });
  });
});

describe('bedtime (playtest feedback)', () => {
  it('people walk to their own door and go inside; by 02:00 nobody is left out on the street', () => {
    const s = newSim(8);
    s.hunters = [];
    for (let i = 0; i < 4 * 60 * 20 && hour(s.t) !== 2; i++) { s.runner.needs = { thirst: 100, hunger: 100, energy: 100 }; tick(s, 0.25); }
    const here = s.npcs.filter((n) => n.district === s.d);
    // Whoever fetched their laundry from the far end of the district may be on their last steps.
    expect(here.filter((n) => !npcInBed(s, n) && dist(n.pos, doorOf(n)) > 4)).toEqual([]);
    expect(here.filter((n) => !npcInBed(s, n)).length).toBeLessThan(2);
    for (let i = 0; i < 4 * 60 * 6 && hour(s.t) !== 9; i++) { s.runner.needs = { thirst: 100, hunger: 100, energy: 100 }; tick(s, 0.25); }
    expect(here.some((n) => !n.staff && npcInBed(s, n))).toBe(false); // up and out by 09:00
  });
});

describe('the end of the campaign (decision 151)', () => {
  const win = (o: Partial<RunSummary> = {}) => sum({ kind: 'win', cause: null, catcher: null, days: 4, shards: 3, ...o });
  it('each escape gets one copy of the evidence out under your handle; the third breaks the story', () => {
    const m = newMeta();
    m.you = { alias: 'Moth', hood: 2 };
    expect(settle(m, sum(), 1).leak).toBeUndefined();
    expect(m.crew).toEqual([]);
    expect(settle(m, win(), 2).leak).toBe(1);
    expect(m.crew).toEqual([{ alias: 'Moth', hood: 2, run: 2 }]);
    expect(finalePending(m)).toBe(false);
    m.you = { alias: 'Wren', hood: 4 };
    settle(m, win(), 3);
    const third = settle(m, win(), 4);
    expect(third.leak).toBe(LEAKS);
    expect(third.finale).toBe(true);
    expect(finalePending(m)).toBe(true);
    // A reload keeps the ending waiting.
    expect(finalePending(parseMeta(JSON.stringify(m)))).toBe(true);
  });
  it('New Game+ keeps what you earned, arrests the nemesis and lets the old crew run beside you', () => {
    const m = newMeta();
    m.unlocked.push('market'); m.perks.push('jammer'); m.slots = 3;
    m.contacts = [{ name: 'Rosa', role: 'local', app: { skin: 1, hair: 1, len: 1, beard: false }, key: 'harbor', since: 2 }];
    m.nemesis = { name: 'Vex', app: { skin: 1, hair: 1, len: 1, beard: false }, rank: 2, traits: ['eagle'], caught: 3, since: 1 };
    m.crew = [{ alias: 'Moth', hood: 2, run: 3 }, { alias: 'Moth', hood: 2, run: 5 }, { alias: 'Wren', hood: 4, run: 9 }];
    m.runs = 9; m.wins = 3;
    const arrested = newGamePlus(m);
    expect(arrested?.name).toBe('Vex');
    expect(m).toMatchObject({ ng: 1, crew: [], nemesis: null, runs: 9, wins: 3, slots: 3 });
    expect(m.unlocked).toContain('market');
    expect(m.perks).toContain('jammer');
    expect(m.contacts.map((c) => c.name)).toEqual(['Rosa']);
    expect(m.lastCrew.map((c) => c.alias)).toEqual(['Moth', 'Moth', 'Wren']);
    expect(finalePending(m)).toBe(false);
    // The other hackers are your old crew (one each, never the handle you run as now).
    m.you = { alias: 'Wren', hood: 0 };
    expect(rivalCrew(m)).toEqual([{ alias: 'Moth', hood: 2 }]);
    const plan = planRun(m, 7);
    expect(plan.ng).toBe(1);
    expect(plan.crew).toEqual([{ alias: 'Moth', hood: 2 }]);
    expect(planRun(newMeta(), 7).ng).toBe(0);
  });
  it('old saves load with no leak yet and no New Game+', () => {
    const old = JSON.stringify({ ...newMeta(), crew: undefined, lastCrew: undefined, ng: undefined });
    expect(parseMeta(old)).toMatchObject({ crew: [], lastCrew: [], ng: 0 });
  });
});

describe('a typed alias', () => {
  it('follows the shared leaderboard\'s name rules exactly, so the board never changes or refuses it', () => {
    expect(ALIAS_MAX).toBe(LIMITS.name);
    for (const x of ['  <b>Rook</b>  ', '🙂', 'x'.repeat(40), 'Zé_Ro.9 -x', 'a\t\tb', 'ｆｕｌｌ', '', 7, null, 'Night Owl ']) expect(cleanAlias(x)).toBe(cleanName(x));
  });
  it('while typing drops what the board would, but keeps a trailing space for the next word', () => {
    expect(typingAlias(' Night ')).toBe('Night ');
    expect(typingAlias('a  b<>!')).toBe('a b');
    expect(typingAlias('x'.repeat(40))).toHaveLength(ALIAS_MAX);
  });
});
