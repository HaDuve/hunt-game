import { describe, expect, it } from 'vitest';
import { CITY, KINDS, ROADS } from './city';
import { claim, newMeta, parseMeta, planRun, rewards, settle, RunSummary } from './meta';
import { newSim, pingEvery, PING, handSize, tick, useJoker, jokerWait, PERK_TUNING, npcInBed, hour } from './sim';

const sum = (o: Partial<RunSummary> = {}): RunSummary => ({ kind: 'caught', cause: 'ping', start: 'oldtown', catcher: { name: 'Vex', app: { skin: 1, hair: 2, len: 1, beard: false }, nemesis: false }, nemesisInPlay: false, loyal: [], ...o });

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
      expect(s.ping.next).toBe(s.t + PING.every);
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
      expect(new Set(p.keys).size).toBe(4);
      m.starts = [start, ...m.starts].slice(0, 3);
    }
  });
  it('wires every run as one connected city, all seven kinds playable', () => {
    const m = { ...newMeta(), unlocked: KINDS.map((k) => k.key) };
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const p = planRun(m, 77 + i * 13);
      const s = newSim(5 + i, p);
      p.keys.forEach((k) => seen.add(k));
      expect(s.d).toBe(p.start);
      expect(ROADS.length).toBe(5);
      for (const d of CITY) {
        expect(d.key).toBe(p.keys[d.id]);
        expect(d.grid.spots('F').length + d.grid.spots('i').length).toBeGreaterThan(0);
        for (const to of Object.values(d.gates)) expect(Object.values(CITY[to!].gates)).toContain(d.id);
      }
    }
    expect(seen.size).toBe(KINDS.length);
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
    const b = settle(m, sum({ cause: 'outrun', catcher: { ...sum().catcher!, nemesis: true } }), 2);
    expect(b.nemesis?.kind).toBe('promoted');
    expect(m.nemesis?.rank).toBe(1);
    expect(m.nemesis?.traits).toEqual(['bloodhound', 'sprinter']);
    const c = settle(m, sum({ kind: 'win', cause: null, catcher: null, nemesisInPlay: true }), 3);
    expect(c.nemesis?.kind).toBe('beaten');
    expect(m.nemesis).toBeNull();
    expect(m.offer?.picks).toBe(1);
  });
  it('offers one kind at a time: perks led by the one that answers your catch, then districts the next run', () => {
    const m = newMeta();
    m.runs = 1;
    const cards = rewards(m, sum({ cause: 'hacker' }), () => 0.3);
    expect(cards[0]).toMatchObject({ kind: 'perk', key: 'gobag' });
    expect(cards.length).toBe(3);
    expect(cards.every((c) => c.kind === 'perk')).toBe(true);
    m.runs = 2;
    const next = rewards(m, sum({ cause: 'hacker' }), () => 0.3);
    expect(next.length).toBe(3);
    expect(next.every((c) => c.kind === 'district')).toBe(true);
    m.runs = 0;
    settle(m, sum({ cause: 'hacker' }), 4);
    claim(m, m.offer!.cards[0]);
    expect(m.perks).toContain('gobag');
    expect(m.offer).toBeNull();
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
    expect(s.runner.needs).toEqual({ thirst: 100, hunger: 100, energy: 100 });
    expect(s.jokers.length).toBe(base.jokers.length + 1);
    expect(s.runner.look).not.toBe('hacker');
    expect(pingEvery(s)).toBe(PING.every + 45);
    expect(handSize(s)).toBe(4);
  });
  it('Packed lunch holds needs for 2h; Burner jokers recharge instead of running out; Safehouse key adds a safehouse', () => {
    const base = newSim(3);
    const s = newSim(3, { ...base.setup, perks: ['bottle', 'burner', 'safehouse'] });
    expect(s.jokers[0]).toBe('safehouse');
    expect(base.jokers).not.toContain('safehouse');
    for (const h of s.hunters) h.district = (s.d + 1) % 4; // nobody about: this is about the perks, not a chase
    for (let i = 0; i < 4 * 110; i++) tick(s, 0.25); // 110 min
    expect(s.runner.needs.thirst).toBe(100);
    for (let i = 0; i < 4 * 60; i++) tick(s, 0.25); // past 2h
    expect(s.runner.needs.thirst).toBeLessThan(100);
    const n = s.jokers.length, j = s.jokers[1];
    useJoker(s, 1);
    expect(s.jokers.length).toBe(n); // kept
    expect(jokerWait(s, j)).toBe(PERK_TUNING.jokerRecharge);
    useJoker(s, 1); // still recharging: nothing happens
    expect(jokerWait(s, j)).toBe(PERK_TUNING.jokerRecharge);
  });
  it('places your nemesis in the planned district with their face', () => {
    const m = newMeta();
    settle(m, sum(), 1);
    const p = planRun(m, 11);
    const s = newSim(11, p);
    const h = s.hunters.find((x) => x.nemesis)!;
    expect(h.district).toBe(p.nemesisAt);
    expect(h.name).toBe('Vex');
    expect(p.nemesisAt).not.toBe(p.start);
  });
});

describe('starter perks (decision 94)', () => {
  it('own three, two equipped, safehouse not on by default; old saves get the new one and one pick', () => {
    const m = newMeta();
    expect(m.perks).toEqual(['bottle', 'burner', 'safehouse']);
    expect(m.loadout).toEqual(['bottle', 'burner']);
    const old = parseMeta(JSON.stringify({ ...newMeta(), perks: ['bottle', 'burner'], offer: { cards: [], picks: 2 } }));
    expect(old.perks).toContain('safehouse');
    expect(old.offer?.picks).toBe(1);
  });
  it('saves from before decision 131 get an empty handle and the classic hoodie', () => {
    const { you: _, ...pre } = newMeta();
    expect(parseMeta(JSON.stringify(pre)).you).toEqual({ alias: '', hood: 0 });
  });
});

describe('bedtime (playtest feedback)', () => {
  it('people walk to their own door and go inside; by 02:00 nobody is left out on the street', () => {
    const s = newSim(7);
    s.hunters = [];
    for (let i = 0; i < 4 * 60 * 20 && hour(s.t) !== 2; i++) { s.runner.needs = { thirst: 100, hunger: 100, energy: 100 }; tick(s, 0.25); }
    const here = s.npcs.filter((n) => n.district === s.d);
    expect(here.every((n) => npcInBed(s, n))).toBe(true);
    for (let i = 0; i < 4 * 60 * 6 && hour(s.t) !== 9; i++) { s.runner.needs = { thirst: 100, hunger: 100, energy: 100 }; tick(s, 0.25); }
    expect(here.some((n) => npcInBed(s, n))).toBe(false); // up and out by 09:00
  });
});
