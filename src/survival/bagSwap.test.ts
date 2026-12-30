// Bag swap (decision 337): who asks and when, who stands in the park, what a wrong one costs, the swap, and what it brings.
import { describe, expect, it } from 'vitest';
import { SWAP, askable, besideThem, carrier, clue, errandGoal, errandTalk, parksOf, reply, startSwap } from './bagSwap';
import { CITY } from './city';
import { askFavour } from './favours';
import { citizenOf } from './cast';
import { markOf, stepsOf, takeStep } from './flow';
import { type Npc, type SimState, callCorp, gpsGoal, newSim, outfitGood, outfitKnown, queue, sees, tick } from './sim';
import { npcPart } from './street';
import { cellOf, dist, eq } from './world';

const run = (s: SimState, min: number, until?: () => boolean) => { for (let i = 0; i < min * 4 && !until?.(); i++) { s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; tick(s, 0.25); } };
const npc = (n: Npc) => ({ kind: 'npc' as const, id: n.id });
/** A calm late morning beside a friend, with hunters out of the way. */
function scene(seed = 5, d?: number) {
  const s = newSim(seed);
  if (d !== undefined) { s.d = d; s.npcs = s.people[d]; }
  const g = CITY[s.d].grid, r = s.runner;
  s.ping.next = 1e9; s.clues = []; s.rivals = []; s.hunters = []; s.t = 10 * 60; r.look = 'worker';
  const park = parksOf(CITY[s.d])[0], far = (p: { x: number; y: number }) => Math.abs(dist(p, park.mid) - 60);
  r.pos = { ...CITY[s.d].streets.reduce((a, p) => (far(p) < far(a) ? p : a)) };
  const n = s.npcs.find((x) => !x.fixer && !x.staff && !x.contact && !x.informant)!;
  Object.assign(n, { pos: g.nearestWalkable({ x: r.pos.x + 2, y: r.pos.y }), path: [], idleUntil: 1e9, affinity: 2, loyal: false, laundry: undefined, favour: 'bag' });
  return { s, n, g };
}
/** Said yes, and stands in the park. */
function there(seed = 5) {
  const q = scene(seed), { s, n } = q;
  expect(askFavour(s, n)).toBe(true);
  for (let i = 0; i < 3; i++) reply(s, 0);
  s.runner.pos = { ...s.errand!.park };
  tick(s, 0.25);
  const who = (role?: string) => s.npcs[s.errand!.cast.find((x) => x.role === role)!.npc];
  return { ...q, bag: who('bag'), corp: who('corp'), other: who(undefined) };
}
const ask = (s: SimState, n: Npc) => { s.runner.pos = CITY[s.d].grid.nearestWalkable({ x: n.pos.x + 1, y: n.pos.y }); expect(takeStep(s, npc(n))?.id).toBe('code'); run(s, 10, () => !s.runner.queue.length && !s.runner.current); };

describe('a friend asks', () => {
  it('once they are a friend', () => {
    const { s, n } = scene(); n.affinity = 1;
    queue(s, { kind: 'npc', npc: n.id, verb: 'chat' });
    run(s, 200, () => !!s.errand); expect(n.affinity).toBe(2);
    expect(s.errand).toMatchObject({ npc: n.id, phase: 'brief' });
    expect(n.loyal).toBe(false);
  });
  it('only while you are calm, by day, once a day, one favour at a time', () => {
    const no = (f: (s: SimState) => void) => { const { s, n } = scene(); f(s); return askFavour(s, n); };
    expect(no(() => undefined)).toBe(true);
    expect(no((s) => { s.t = 18 * 60; })).toBe(false);
    expect(no((s) => { s.wanted = 1; })).toBe(false);
    expect(no((s) => { s.runner.needs.thirst = 40; })).toBe(false);
    expect(no((s) => { s.favourDay = 1; })).toBe(false);
  });
  it('tells you what to look for and what to ask; say no and they ask another day', () => {
    const { s, n } = scene();
    askFavour(s, n);
    const said = [errandTalk(s)!.say]; reply(s, 0); said.push(errandTalk(s)!.say); expect(said[1]).toBe(clue(s.errand!)); reply(s, 0); said.push(errandTalk(s)!.say);
    expect(new Set(said).size).toBe(3);
    reply(s, 0); expect(s.errand!.phase).toBe('find'); expect(gpsGoal(s)).toMatchObject({ at: s.errand!.park, bag: true, live: false });
    const b = scene(); askFavour(b.s, b.n); reply(b.s, 1);
    expect(b.s.errand).toBeNull(); expect(askFavour(b.s, b.n)).toBe(false);
    b.s.t += 1440; expect(askFavour(b.s, b.n)).toBe(true);
  });
  it('until you did it, talk does not make them loyal', () => {
    const { s, n } = scene();
    askFavour(s, n); reply(s, 1);
    queue(s, { kind: 'npc', npc: n.id, verb: 'chat' }); run(s, 300);
    expect(n.loyal).toBe(false); expect(n.affinity).toBeLessThan(3);
  });
});

describe('the park', () => {
  it('has a crowd in every district: two who fit, others who fit half, none in front of your eyes', () => {
    for (let d = 0; d < CITY.length; d++) for (const seed of [3, 8]) {
      const { s, n, g } = scene(seed, d), had = new Map(s.npcs.map((x) => [x.id, { ...x.pos }])), vis = sees(s);
      expect(askFavour(s, n), `${CITY[d].name} ${seed}`).toBe(true);
      const e = s.errand!, garb = (id: number) => citizenOf(s.npcs[id].role, s.npcs[id].app)!.key, fits = e.cast.filter((x) => garb(x.npc) === e.garb && x.habit === e.habit);
      expect(fits.map((x) => x.role).sort()).toEqual(['bag', 'corp']);
      expect(e.cast.some((x) => garb(x.npc) === e.garb && x.habit !== e.habit)).toBe(true);
      expect(e.cast.some((x) => garb(x.npc) !== e.garb && x.habit === e.habit)).toBe(true);
      for (const x of e.cast) { expect(vis.has(g.key(s.npcs[x.npc].pos))).toBe(false); expect(vis.has(g.key(had.get(x.npc)!))).toBe(false); }
    }
  });
  it('they stay there, each at what they always do, and nobody else gets the pin', () => {
    const { s, bag } = there();
    expect(errandGoal(s)).toBeNull();
    const seen = new Set<string>(), spots = new Set<string>();
    run(s, 300, () => { const p = npcPart(s, bag); if (p) { seen.add(p.act); spots.add(`${bag.pos.x},${bag.pos.y}`); } return false; });
    expect([...seen]).toEqual([s.errand!.habit]); expect(spots.size).toBeGreaterThan(1);
    for (const x of s.errand!.cast) expect(dist(s.npcs[x.npc].pos, s.errand!.park)).toBeLessThan(26);
  });
});

describe('the question', () => {
  it('the right one answers right; say so and they go to the bench', () => {
    const { s, bag } = there();
    ask(s, bag);
    expect(errandTalk(s)).toMatchObject({ npc: bag.id }); expect(errandTalk(s)!.answers).toHaveLength(2);
    reply(s, 0);
    expect(carrier(s)).toBe(bag);
    run(s, 60, () => eq(cellOf(bag.pos), cellOf(s.errand!.bench)) && !bag.path.length);
    expect(npcPart(s, bag)?.act).toBe('sit');
  });
  it('the corp’s one answers something else: trust them and they call', () => {
    const { s, corp, n } = there();
    s.hunters = newSim(5).hunters.slice(0, 1); s.hunters[0].district = s.d;
    ask(s, corp);
    const a = errandTalk(s)!.say; reply(s, 1); expect(s.errand!.phase).toBe('find');
    ask(s, corp); expect(errandTalk(s)!.say).toBe(a);
    reply(s, 0);
    expect(s.errand).toBeNull(); expect(outfitKnown(s)).toBe(true); expect(n.loyal).toBe(false); expect(n.asked).toBe(1440);
  });
  it('a stranger finds it odd, the second one reaches for the phone', () => {
    const { s, other } = there();
    ask(s, other);
    expect(s.callWarn).toBeNull(); expect(askable(s, other)).toBeNull(); expect(other.suspiciousUntil).toBeGreaterThan(s.t);
    const two = s.npcs[s.errand!.cast.find((x) => !x.role && !x.asked)!.npc];
    ask(s, two);
    expect(s.callWarn?.npc).toBe(two.id); expect(s.errand).toBeTruthy();
  });
});

describe('the swap', () => {
  function bench(seed = 5) {
    const q = there(seed), { s, bag } = q;
    ask(s, bag); reply(s, 0);
    run(s, 80, () => !bag.path.length && eq(cellOf(bag.pos), cellOf(s.errand!.bench)));
    expect(takeStep(s, npc(bag))?.id).toBe('sitby');
    run(s, 80, () => besideThem(s));
    expect(stepsOf(s, npc(bag)).map((x) => x.id)).toEqual(['bagswap']);
    return q;
  }
  it('new clothes with something to do here, a loyal friend, and the first description leads nowhere', () => {
    const { s, n, bag } = bench(), was = s.runner.look;
    expect(takeStep(s, npc(bag))?.id).toBe('bagswap');
    expect(markOf(s, npc(bag))!.progress).toBe(0);
    run(s, SWAP.takes + 1, () => !s.errand);
    expect(s.errand).toBeNull(); expect(s.runner.look).not.toBe(was); expect(outfitGood(s)).toBe(true); expect(n.loyal).toBe(true);
    s.hunters = newSim(5).hunters.slice(0, 1); s.hunters[0].district = s.d;
    callCorp(s, bag); expect(outfitKnown(s)).toBe(false);
    callCorp(s, bag); expect(outfitKnown(s)).toBe(true);
  });
  it('you end up on the bench from every side, not next to it', () => {
    const { s, bag } = there(), g = CITY[s.d].grid;
    ask(s, bag); reply(s, 0); bag.pos = { ...s.errand!.bench }; bag.path = [];
    for (const [x, y] of [[9, 0], [-9, 0], [0, 9], [0, -9], [7, 7], [-7, -7]]) {
      s.runner.idle = null; s.runner.path = []; s.runner.queue = []; s.runner.pos = g.nearestWalkable({ x: bag.pos.x + x, y: bag.pos.y + y });
      expect(takeStep(s, npc(bag))?.id).toBe('sitby');
      run(s, 40, () => besideThem(s));
      expect(besideThem(s), `${x},${y}`).toBe(true); expect(dist(s.runner.pos, bag.pos)).toBeGreaterThanOrEqual(1);
    }
  });
  it('get up and it waits; a hunter who looks on ends it', () => {
    const { s, n } = bench();
    startSwap(s); run(s, 2); queue(s, { kind: 'walk', to: { ...s.runner.pos } }); run(s, 1);
    expect(s.errand!.phase).toBe('bench');
    const b = bench(), h = newSim(5).hunters[0], g = CITY[b.s.d].grid;
    b.s.hunters = [h];
    const at = g.FLOOR.filter((p) => { const q = dist(p, b.s.runner.pos); return q > 5 && q < 8 && g.lineOfSight(p, b.s.runner.pos); })[0];
    startSwap(b.s); let loss = '';
    for (let i = 0; i < 40 && b.s.errand; i++) { Object.assign(h, { district: b.s.d, pos: { ...at }, path: [], mode: 'patrol', check: undefined, face: Math.atan2(b.s.runner.pos.y - at.y, b.s.runner.pos.x - at.x), blindUntil: 0 }); b.s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; if (i === 1) loss = markOf(b.s, npc(b.bag))!.step.loss; tick(b.s, 0.25); }
    expect(loss).toBe('A hunter is looking');
    expect(b.s.errand).toBeNull(); expect(b.n.loyal).toBe(false); expect(n.loyal).toBe(false); expect(h.mode).not.toBe('patrol');
  });
});

describe('when it has to wait', () => {
  it('a chase, a trip or the evening ends it, and they ask again', () => {
    const a = there(); a.s.hunters = newSim(5).hunters.slice(0, 1); a.s.hunters[0].district = a.s.d; Object.assign(a.s.hunters[0], { mode: 'chase', pos: { ...a.s.runner.pos }, chaseStart: a.s.t, chaseUntil: a.s.t + 60 }); tick(a.s, 0.25);
    expect(a.s.errand).toBeNull(); expect(a.n.asked! - a.s.t).toBeLessThanOrEqual(SWAP.again); expect(a.n.loyal).toBe(false);
    const b = there(); b.s.t = SWAP.leave * 60; run(b.s, 1);
    expect(b.s.errand).toBeNull(); expect(b.n.asked).toBe(1440);
  });
  it('walk off while they talk and nothing is lost', () => {
    const { s, n } = scene(); askFavour(s, n);
    s.runner.pos = { ...CITY[s.d].streets.reduce((x, p) => (dist(p, n.pos) > dist(x, n.pos) ? p : x)) }; run(s, 1);
    expect(s.errand).toBeNull();
  });
});
