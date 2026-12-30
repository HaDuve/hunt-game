// The hunters' day (decision 338): start at the HQ, the car, prisoners, breaks, the operator, and the camera tapes.
import { afterAll, describe, expect, it } from 'vitest';
import { CITY, buildCity } from './city';
import { BREAK, CORP, ROUND, corpGoal, deskOn, inHq, onTheirWay, operatorOf, postOf, release, spotsOf, takeIn } from './corp';
import { hqSlot } from './hq';
import { markOf, takeStep } from './flow';
import { readRun, writeRun } from './runSave';
import { onDuty } from './simCore';
import { type Npc, type SimState, defaultSetup, gpsGoal, huntersHere, newSim, outfitKnown, tick, tracesOf } from './sim';
import { sayNow, talkNow } from './talkNow';
import { askFavour, heistOn, mayAsk } from './tapes';
import { dist } from './world';

afterAll(() => { const d = defaultSetup(); buildCity(d.keys, d.mirror, d.layout); });
const plan = () => { const d = defaultSetup(); return { ...d, hq: hqSlot(d.keys, d.start) }; };
const start = (seed = 3) => newSim(seed, plan());
/** You lie low: hidden, fed, and out of everybody's sight, so that only their day runs. */
const run = (s: SimState, min: number, until?: () => boolean) => {
  for (let i = 0; i < min * 2 && !until?.(); i++) { s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; s.ping.next = 1e9; s.runner.hiding = true; for (const h of s.hunters) h.suspicion = Math.min(h.suspicion, 20); tick(s, 0.5); }
};
/** You are in the HQ's district, by the way in. */
const atHq = (seed = 3) => {
  const s = start(seed), c = s.corp!;
  run(s, 200);
  s.d = c.d; s.npcs = s.people[c.d]; s.runner.pos = { ...spotsOf(s)!.steps[0] }; s.runner.path = []; s.runner.queue = []; s.runner.hiding = false; s.runner.look = 'worker';
  return s;
};

describe('the start of a run', () => {
  it('finds every hunter in the hall, the operator at the desk, and nobody on your streets', () => {
    const s = start(), c = s.corp!;
    expect(c.d).not.toBe(s.d);
    for (const h of s.hunters) expect(CITY[c.d].hq && h.district).toBe(c.d);
    expect(huntersHere(s)).toEqual([]);
    expect(operatorOf(s)!.op).toBe(true); expect(deskOn(s)).toBe(operatorOf(s));
  });
  it('they set off, the car takes yours, and everybody gets to their post', () => {
    const s = start(), mine = s.hunters.filter((h) => postOf(h) === s.d).length;
    let aboard = 0;
    run(s, 300, () => { aboard = Math.max(aboard, s.corp!.car.aboard.length); return s.hunters.every((h) => h.op || (!h.base && !h.road)); });
    expect(aboard).toBeGreaterThan(0); expect(aboard).toBeLessThanOrEqual(CORP.seats);
    expect(huntersHere(s).length).toBe(mine);
    for (const h of s.hunters) if (!h.op) expect(h.district).toBe(postOf(h));
  });
  it('a run without an HQ, or saved before there was one, is left alone', () => {
    const s = newSim(3);
    expect(s.corp).toBeUndefined(); expect(huntersHere(s).length).toBeGreaterThan(0);
    run(s, 30); expect(s.hunters.some((h) => h.base || h.road || h.op)).toBe(false);
  });
  it('is saved and comes back as it was', () => {
    const s = start(); run(s, 12);
    const back = readRun(writeRun({ s, extra: {} } as never))!;
    expect(back.s.corp).toEqual(s.corp); expect(back.s.hunters.map((h) => h.road)).toEqual(s.hunters.map((h) => h.road));
    run(back.s, 60);
  });
});

describe('a hacker they caught', () => {
  it('is held, fetched by the car, and ends up in the cells', () => {
    const s = start(); run(s, 250);
    const x = s.rivals!.find((q) => q.caught === null)!, was = s.toasts.length;
    x.d = s.d; x.at = { ...CITY[s.d].streets[5] }; x.caught = s.t;
    expect(takeIn(s, x.id)).toBe(true);
    expect(s.toasts.slice(was).some((q) => q.text.includes(CITY[s.corp!.d].name))).toBe(true);
    const h = s.hunters.find((q) => q.holds === x.id)!;
    expect(onDuty(h)).toBe(false); expect(onTheirWay(s)).toEqual({ id: x.id, car: false });
    let rode = false;
    run(s, 400, () => { rode ||= !!onTheirWay(s)?.car; return s.corp!.cells.includes(x.id); });
    expect(rode).toBe(true); expect(s.corp!.cells).toContain(x.id); expect(onTheirWay(s)).toBeNull();
    run(s, 200); expect(h.holds).toBeUndefined(); expect(h.district === postOf(h) || !!h.road || !!h.base).toBe(true);
  });
});

describe('breaks', () => {
  it('a hungry hunter is sent to the HQ, eats, and comes back', () => {
    const s = start(); run(s, 250);
    const h = huntersHere(s).find((q) => !q.op && q.mode === 'patrol')!, post = postOf(h);
    for (const q of s.hunters) if (q.needs) q.needs = { hunger: 90, energy: 90 };
    h.needs = { hunger: 5, energy: 60 };
    run(s, 200, () => h.base?.why === 'rest'); expect(h.district).toBe(s.corp!.d); expect(onDuty(h)).toBe(false);
    run(s, 300, () => h.district === post && !h.road && !h.base); expect(h.district).toBe(post); expect(h.needs!.hunger).toBeGreaterThan(80);
  });
  it('never too many at once', () => {
    const s = start(); run(s, 250);
    for (const q of s.hunters) if (q.needs) q.needs = { hunger: 20, energy: 20 };
    s.ping.next = 1e9; s.speed = undefined; s.mob = null;
    const crew = s.hunters.filter((h) => !h.op).length;
    run(s, 120, () => { const q = s.hunters.filter((h) => !h.op && (h.road || h.base)); expect(q.length).toBeLessThanOrEqual(Math.max(1, Math.round(crew * BREAK.away))); return false; });
  });
});

describe('inside the HQ', () => {
  it('the operator walks round now and then and goes back to the desk', () => {
    const s = atHq(), o = operatorOf(s)!, seen = new Set<string>();
    s.corp!.round = s.t + 1;
    run(s, 200, () => { seen.add(CITY[s.d].grid.cellAt(o.pos)); return s.t > s.corp!.round - ROUND.every[0] + 20 && s.corp!.room === undefined && dist(o.pos, spotsOf(s)!.desk) < 2 && seen.size > 4; });
    expect([...seen].sort()).toEqual(expect.arrayContaining(['a', 'h', 'j', 'o', 'u']));
    expect(deskOn(s)).toBe(o); expect(corpGoal(s, o)).toBeNull();
  });
  it('being in there at all gives you away', () => {
    const s = atHq(), spots = spotsOf(s)!, h = huntersHere(s).find((q) => !q.op)!;
    release(s, h); h.mode = 'patrol'; h.pos = { x: spots.book.x, y: spots.book.y + 6 };
    for (const q of s.hunters) if (q !== h) { q.pos = { ...CITY[s.d].streets[0] }; q.blindUntil = Infinity; }
    s.runner.pos = CITY[s.d].grid.nearestWalkable({ x: h.pos.x - 6, y: h.pos.y });
    expect(inHq(s, s.runner.pos)).toBe(true);
    const grew = () => { h.suspicion = 0; h.path = []; h.peek = { a: Math.PI, until: s.t + 1 }; tick(s, 0.25); return h.suspicion; };
    expect(grew()).toBeGreaterThan(0);
  });
});

describe('the camera tapes', () => {
  const friend = (s: SimState): Npc => { const n = s.npcs.find((x) => !x.fixer && !x.staff && !x.contact && !x.informant)!; Object.assign(n, { pos: CITY[s.d].grid.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y }), path: [], idleUntil: 1e9, affinity: 2, loyal: false }); return n; };
  /** A calm late morning, nobody about but the operator. */
  const scene = () => { const s = atHq(); s.t = 1440 + 10 * 60; s.corp!.round = 1e9; s.corp!.room = undefined; s.clues = []; for (const h of s.hunters) if (!h.op) { release(s, h); h.district = -1; h.road = { from: 0, to: 0, at: Infinity, why: 'post' }; } s.corp!.jobs = []; s.corp!.breakAt = 1e9; return s; };
  const go = (s: SimState, min: number, until?: () => boolean) => { for (let i = 0; i < min * 4 && !until?.(); i++) { s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; s.ping.next = 1e9; tick(s, 0.25); } };
  it('a friend asks for them, near the HQ always', () => {
    const s = scene(), n = friend(s);
    expect(mayAsk(s, n)).toBe(true); expect(askFavour(s, n)).toBe(true);
    const said = new Set<string>();
    while (talkNow(s)) { said.add(talkNow(s)!.say); expect(sayNow(s, 0)).toBe(true); }
    expect(said.size).toBe(3); expect(heistOn(s)).toBe(true);
    expect(gpsGoal(s)).toMatchObject({ tapes: true });
  });
  it('no is an answer, and costs nothing', () => {
    const s = scene(), n = friend(s);
    askFavour(s, n); sayNow(s, 1);
    expect(s.heist).toBeNull(); expect(n.affinity).toBe(2); expect(mayAsk(s, n)).toBe(false);
  });
  it('take them and get out: no star, no known outfit, no cameras, and a loyal friend; later they find the empty shelf', () => {
    const s = scene(), n = friend(s), spots = spotsOf(s)!;
    askFavour(s, n); while (talkNow(s)) sayNow(s, 0);
    s.wanted = 2; s.calmSince = s.t; s.knownLook = s.runner.look;
    s.runner.pos = { ...spots.tapes };
    const shelf = { kind: 'spot' as const, spot: 'tapes', p: spots.tapes };
    expect(markOf(s, shelf)?.step.id).toBe('tapes');
    takeStep(s, shelf); go(s, 30, () => s.corp!.tapes !== undefined);
    expect(s.corp!.tapes).toBeDefined(); expect(n.loyal).toBe(false); expect(markOf(s, shelf)).toBeNull();
    s.runner.queue = [{ kind: 'walk', to: spots.steps[1] }]; go(s, 30, () => s.corp!.out !== undefined);
    expect(s.corp!.out).toBeDefined(); expect(s.wanted).toBe(0); expect(outfitKnown(s)).toBe(false); expect(n.loyal).toBe(true); expect(s.heist).toBeNull();
    s.wanted = 3; expect(tracesOf(s, 'subway').some((x) => x.kind === 'cameras')).toBe(false); s.wanted = 0;
    s.runner.hiding = true; s.corp!.round = s.t; run(s, 60, () => s.corp!.alarm !== undefined); expect(s.corp!.alarm).toBeDefined();
  });
});
