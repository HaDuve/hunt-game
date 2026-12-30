// Find the bug (decision 344): who asks, the room, the beat of your phone, the light from outside, and what comes of it.
import { describe, expect, it } from 'vitest';
import { type Hide, FLAT, HIDES, PLACE, SWEEP, WINDOWS, actAt, atHand, beam, cover, free, lit, pushSweep, shaded, sweepReply, sweepTalk, tapSweep, wayTo } from './bugHunt';
import { CITY } from './city';
import { STORY_RULES } from './custom';
import { askAtHome, talkWins } from './favours';
import { runnerHidden } from './simCore';
import { type SimState, FRIEND, newSim, queue, tick } from './sim';
import { dist } from './world';

const step = (s: SimState, dt = 0.25) => { s.runner.needs = { thirst: 90, hunger: 90, energy: 60 }; tick(s, dt); };
/** A friend with a couch at nine in the evening, no hunter about. */
function scene(seed = 5) {
  const s = newSim(seed), g = CITY[s.d].grid, r = s.runner;
  s.ping.next = 1e9; s.clues = []; s.rivals = []; s.hunters = []; s.t = 21 * 60; r.look = 'worker'; s.nosy = { [s.d]: 99 };
  const n = s.npcs.find((x) => !x.fixer && !x.staff && !x.contact && !x.informant)!;
  r.pos = { ...CITY[s.d].streets[Math.floor(CITY[s.d].streets.length / 2)] };
  Object.assign(n, { pos: g.nearestWalkable({ x: r.pos.x + 2, y: r.pos.y }), path: [], idleUntil: 1e9, affinity: 2, loyal: false, laundry: undefined });
  return { s, n, g };
}
/** In their room, looking for it. */
function inside(seed = 5, bug?: Hide, router = false) {
  const q = scene(seed); expect(askAtHome(q.s, q.n)).toBe(true); expect(sweepReply(q.s, 0)).toBe(true);
  for (let i = 0; i < 1600 && q.s.sweep?.phase === 'walk'; i++) step(q.s);
  expect(q.s.sweep?.phase).toBe('hunt');
  const e = q.s.sweep!; if (bug) { e.bug = bug; e.router = router; e.more = false; }
  return { ...q, e };
}
const until = (s: SimState, f: () => boolean, max = 4000) => { for (let i = 0; i < max && !f(); i++) step(s); return f(); };

describe('a friend with ears in the wall', () => {
  it('asks when you ask for their couch, also after a favour by day, never twice in a row, and no still gets you the couch', () => {
    const { s, n } = scene(); s.favourDay = 1; s.lastFavour = 'bag'; expect(askAtHome(s, n)).toBe(true);
    expect(sweepTalk(s)!.answers).toHaveLength(2);
    sweepReply(s, 1); expect(s.sweep).toBeNull(); expect(s.escort?.npc).toBe(n.id);
    expect(until(s, () => !!s.runner.sleep)).toBe(true); expect(n.loyal).toBe(false);
    expect(askAtHome(s, s.npcs.find((x) => x !== n && !x.staff && !x.fixer && !x.contact && !x.informant)!)).toBe(false);
  });
  it('you look round before you sleep, and nobody outside can find you', () => {
    const { s, e, n } = inside();
    expect(s.runner.sleep).toBeNull(); expect(runnerHidden(s)).toBe(true); expect(s.stay?.npc).toBe(n.id);
    const h = s.stay!.house, x = (s.runner.pos.x + 0.5) / 8 - h.x, y = (s.runner.pos.y + 0.5) / 8 - h.y; expect(Math.min(x, y)).toBeGreaterThan(0); expect(Math.max(x, y)).toBeLessThan(FLAT);
    const rows = CITY[s.d].grid.rows; for (const q of [h, { x: h.x + 1, y: h.y + 1 }]) expect(rows[q.y]?.[q.x], 'on the map').toBeDefined();
    expect(e.heard).toBe(0);
  });
});
describe('the room', () => {
  it('every place to look can be reached from every other', () => {
    const all = Object.values(PLACE).flatMap((p) => p.stand);
    for (const a of all) for (const b of all) if (a !== b) expect(wayTo(a, b).length, JSON.stringify([a, b])).toBeGreaterThan(0);
    for (const k of HIDES) { const { e } = inside(); e.robot = { x: 9, y: 9 }; for (const q of PLACE[k].stand) { e.me = q; expect(atHand(e), k).toBe(k); } }
  });
  it('you never get stuck: from any spot you can stand on there is a way to every place to look', () => {
    const stands = Object.values(PLACE).flatMap((p) => p.stand), stuck: unknown[] = [];
    for (let x = 0.02; x < FLAT; x += 0.08) for (let y = 0.02; y < FLAT; y += 0.08) { const from = free({ x, y }); for (const to of stands) if (dist(from, to) > 0.02 && !wayTo(from, to).length) stuck.push([from, to]); }
    expect(stuck).toEqual([]);
  });
  it('a push moves you and never through the sofa', () => {
    const { s, e } = inside(); e.pass = 1e9; e.me = { x: 0.6, y: 0.9 };
    pushSweep(s, { x: 0, y: -1 }); for (let i = 0; i < 60; i++) step(s);
    expect(e.me.y).toBeGreaterThan(0.73); pushSweep(s, { x: -1, y: 0 }); for (let i = 0; i < 60; i++) step(s);
    expect(e.me.x).toBeLessThan(0.2);
  });
  it('the phone beats faster the closer you are', () => {
    const { s, e } = inside(5, 'lamp'); e.pass = 1e9;
    const at = (p: { x: number; y: number }) => { e.me = { ...p }; e.beat = s.t; step(s); return e.level; };
    expect(at(PLACE.lamp.stand[0])).toBeGreaterThan(at({ x: 0.19, y: 0.52 })); expect(at({ x: 0.19, y: 0.52 })).toBeGreaterThan(at({ x: 1.8, y: 1.8 }));
  });
  it('it beats fastest where the bug is, and at no other place to look', () => {
    for (const bug of HIDES) { const { s, e } = inside(5, bug); e.pass = 1e9; e.robot = { x: 9, y: 9 }; for (const k of HIDES) { e.me = { ...PLACE[k].stand[0] }; e.beat = s.t; step(s); expect(e.level === 4, `${bug} from ${k}`).toBe(k === bug); } }
  });
  it('next to a router only what your friend says gives the bug away', () => {
    const { s, e } = inside(5, 'plant', true); e.pass = 1e9; e.me = { ...PLACE.plant.stand[0] };
    e.talks = s.t - 1; e.beat = s.t; step(s); const loud = e.level;
    e.talks = s.t - SWEEP.talk - 1; e.beat = s.t; step(s);
    expect(loud).toBe(4); expect(e.level).toBeLessThan(2);
  });
});
describe('the light from outside', () => {
  it('finds you by the shelf and in the kitchen, and not behind the sofa, the shelf by the bed or in the corner', () => {
    const { s, e } = inside(); const hit = (p: { x: number; y: number }, win: 0 | 1 = 0) => { e.me = p; e.win = win; for (let u = 0; u <= 1; u += 0.02) { e.pass = s.t - u * SWEEP.pass; if (beam(s)?.k && lit(s)) return true; } return false; };
    expect(hit({ x: 0.19, y: 0.6 })).toBe(true); expect(hit({ x: 0.44, y: 0.2 })).toBe(true);
    expect(hit({ x: 0.58, y: 0.8 })).toBe(false); expect(hit({ x: 0.27, y: 0.25 })).toBe(false);
    expect(hit({ x: 0.31, y: 1.42 }, 1)).toBe(true); expect(hit({ x: 0.64, y: 1.66 }, 1)).toBe(true);
    expect(hit({ x: 1.4, y: 1.75 }, 1)).toBe(false); expect(hit({ x: 1.4, y: 1.1 }, 1)).toBe(false); expect(hit({ x: 0.31, y: 1.42 }, 0)).toBe(false);
    expect(shaded({ x: 0.58, y: 0.8 }, 0)).toBe(true); expect(shaded({ x: 0.5, y: 0.25 }, 0)).toBe(false);
  });
  it('from every place to look there is cover near enough to reach before it comes', () => {
    const { e } = inside();
    for (const win of [0, 1] as const) for (const k of HIDES) for (const q of PLACE[k].stand) { e.me = { ...q }; e.win = win; const way = shaded(q, win) ? [] : wayTo(q, cover(e)); expect(way.reduce((sum, w, i) => sum + dist(i ? way[i - 1] : q, w), 0), `${k} ${win}`).toBeLessThan(SWEEP.speed * SWEEP.warn); }
  });
  it('closed, the curtain keeps one window dark; the kitchen has none', () => {
    const { s, e } = inside(); e.me = { ...PLACE.curtain.stand[0] }; e.win = 0; e.pass = s.t + 1; e.done.push('curtain'); expect(actAt(e)).toBe('close');
    expect(sweepTalk(s)!.answers).toHaveLength(1); sweepReply(s, 0); until(s, () => e.shut); expect(actAt(e)).toBeNull(); expect(e.win).toBe(1); expect(e.pass).toBeGreaterThan(s.t + 5);
    e.me = { x: 1.4, y: 1.75 }; const wins = new Set<number>(); for (let i = 0; i < 1500 && s.sweep; i++) { step(s); wins.add(e.win); } expect([...wins]).toEqual([1]); expect(WINDOWS).toHaveLength(2); expect(e.heard).toBe(0);  });
  it('three times is too often: out the back, no couch, not loyal, and they ask again tomorrow', () => {
    const { s, e, n } = inside(5, 'lamp'); const door = { ...s.stay!.door };
    expect(until(s, () => { if (s.sweep && e.phase === 'hunt') { e.me = { x: 0.19, y: 0.6 }; e.win = 0; } return !s.sweep; })).toBe(true);
    expect(s.stay).toBeNull(); expect(s.runner.sleep).toBeNull(); expect(n.loyal).toBe(false); expect(n.asked).toBeGreaterThan(s.t);
    expect(dist(s.runner.pos, door)).toBeLessThanOrEqual(17); expect(CITY[s.d].grid.walkable(s.runner.pos)).toBe(true);
  });
});
describe('there are two', () => {
  it('the first is in the furniture, the second somewhere else, and only then you are done', () => {
    const kinds = new Set<string>();
    for (let i = 0; i < 24; i++) {
      const { s, e, n } = inside(5); e.pass = 1e9; s.rng = 99 + i * 1234567; const first = e.bug; expect(HIDES).toContain(first); expect(e.router).toBe(false);
      e.look = { at: first, since: s.t - SWEEP.look }; step(s);
      expect(e.phase).toBe('hunt'); expect(e.heard).toBe(0); expect(e.bug).not.toBe(first); expect(e.done).toEqual([first]); expect(n.loyal).toBe(false); kinds.add(e.bug === 'robot' ? 'robot' : e.router ? 'router' : 'still');
      e.look = { at: e.bug, since: s.t - SWEEP.look }; step(s); expect(e.phase).toBe('found');
    }
    expect([...kinds].sort()).toEqual(['robot', 'router', 'still']);
  });
});
describe('you have it', () => {
  const find = (seed: number, i: number, bug: Hide = 'plant') => {
    const q = inside(seed, bug), { s, e } = q; e.pass = 1e9;
    expect(until(s, () => { if (e.phase === 'found') return true; if (!e.look && atHand(e) === bug) sweepReply(s, 0); else if (!e.look && !e.way.length) tapSweep(s, bug === 'robot' ? e.robot : PLACE[bug as Exclude<Hide, 'robot'>].at); return false; })).toBe(true);
    expect(sweepTalk(s)!.answers).toHaveLength(2); s.jokers = [];
    sweepReply(s, i); return q;
  };
  it('kept, it is a radio tap on your deck; your friend is loyal and you sleep till morning', () => {
    const { s, n } = find(5, 1);
    expect(s.jokers).toEqual(['reveal']); expect(n.loyal).toBe(true); expect(s.runner.sleep?.quality).toBe('couch');
    expect(until(s, () => !s.runner.sleep, 6000)).toBe(true); expect(s.stay).toBeNull(); expect(CITY[s.d].grid.walkable(s.runner.pos)).toBe(true); expect(s.runner.needs.energy).toBeGreaterThan(50);
  });
  it('fed a lie, it sends them next door', () => {
    const q = inside(5, 'robot'), { s, e } = q; s.hunters = newSim(5).hunters.slice(0, 3); for (const h of s.hunters) Object.assign(h, { district: s.d, mode: 'patrol', blindUntil: 1e9 });
    e.phase = 'found'; sweepReply(s, 0);
    expect(s.mob?.members.length).toBeGreaterThan(0); expect(s.mob!.d).not.toBe(s.d); expect(q.n.loyal).toBe(true);
  });
  it('the robot stands still once you have hold of it', () => { const { n } = find(6, 1, 'robot'); expect(n.loyal).toBe(true); });
  it('a wrong look costs you, and you do not look there twice', () => {
    const { s, e } = inside(5, 'lamp'); e.pass = 1e9; e.robot = { x: 9, y: 9 }; e.me = { ...PLACE.plant.stand[0] }; sweepReply(s, 0); until(s, () => !e.look);
    expect(e.heard).toBe(1); expect(e.done).toEqual(['plant']); expect(sweepTalk(s)).toBeNull();
  });
});
describe('the TV', () => {
  it('drowns out a wrong look while it runs, once', () => {
    const { s, e } = inside(5, 'lamp'); e.pass = 1e9; e.robot = { x: 9, y: 9 }; e.me = { ...PLACE.tv.stand[0] };
    expect(sweepTalk(s)!.answers).toHaveLength(2); sweepReply(s, 1); until(s, () => e.tv > 0); expect(sweepTalk(s)!.answers).toHaveLength(1);
    e.me = { ...PLACE.wardrobe.stand[0] }; sweepReply(s, 0); until(s, () => !e.look); expect(e.heard).toBe(0); expect(e.done).toEqual(['wardrobe']);
    until(s, () => s.t > e.tv); e.me = { ...PLACE.bag.stand[0] }; sweepReply(s, 0); until(s, () => !e.look); expect(e.heard).toBe(1);
  });
});
describe('loyal', () => {
  it('without side quests nobody asks, and talk is enough again', () => { const { s, n } = scene(); s.setup = { ...s.setup, custom: { ...STORY_RULES, quests: false } } as SimState['setup']; expect(askAtHome(s, n)).toBe(false); expect(talkWins(s)).toBe(true); });
  it('nobody gets loyal by small talk, however long you stay', () => {
    const { s, n } = scene(); s.favourDay = 1; n.affinity = 0; n.asked = 1e9; let most = 0;
    for (let i = 0; i < 12; i++) { n.snubUntil = 0; queue(s, { kind: 'npc', npc: n.id, verb: 'chat' }); for (let k = 0; k < 160; k++) { step(s); if (s.talk) s.talk.patience = 9; } most = Math.max(most, n.affinity); }
    expect(most).toBe(FRIEND); expect(n.loyal).toBe(false);
  });
});
