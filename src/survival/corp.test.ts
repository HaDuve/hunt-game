// The hunters' day (decision 338): start at the HQ, the car, prisoners, breaks, the operator, and the camera tapes.
import { afterAll, describe, expect, it } from 'vitest';
import { type Side, CITY, buildCity, onStreetLine } from './city';
import { BREAK, CORP, ROUND, corpGoal, deskOn, inHq, onTheirWay, operatorOf, postOf, release, spotsOf, takeIn } from './corp';
import { hqSlot } from './hq';
import { markOf, takeStep } from './flow';
import { readRun, writeRun } from './runSave';
import { onDuty } from './simCore';
import { type Npc, type SimState, defaultSetup, gpsGoal, huntersHere, newSim, outfitKnown, tick, tracesOf } from './sim';
import { sayNow, talkNow } from './talkNow';
import { askFavour, mayAsk } from './favours';
import { heistOn } from './tapes';
import { VEH, driveTo, fillTraffic, hqCurb, partCorners, rideOut, rideOver, stepTraffic, curbBeside, trafficDice, type Traffic, type VehPart, type Vehicle } from './traffic';
import { SCALE, dist } from './world';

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

describe("the car's parking spot", () => {
  const k = trafficDice(5, 1, 2), cell = (v: number) => Math.floor((v + 0.5) / SCALE);
  const drive = (d: number, v: Vehicle, each?: () => void) => { const tr: Traffic = { d, cars: [v], next: 1e9, seq: 9 } as unknown as Traffic; let t = 0; for (; t < 90 && v.route.length; t += 0.25) { stepTraffic(tr, t, 0.25, 5, []); each?.(); } return t; };
  it('is on the forecourt, off the street and away from both doors', () => {
    const s = start(), c = s.corp!, at = hqCurb(c.d)!, spots = spotsOf(s)!;
    expect(c.car.at.pos).toEqual(at.pos); expect(onStreetLine(cell(at.pos.x), cell(at.pos.y))).toBe(false);
    for (const door of spots.steps) expect(dist(door, at.pos)).toBeGreaterThan(VEH.corp.len);
    const L = VEH.corp.len / 2, W = VEH.corp.wid / 2;
    for (const p of partCorners(at.pos, at.dir, { a0: -L, a1: L, c0: -W, c1: W } as VehPart)) expect([Math.floor(p.x), Math.floor(p.y)]).toEqual([cell(at.pos.x), cell(at.pos.y)]);
    // Nobody else parks in front of the way in or of the spot.
    for (let seed = 1; seed < 40; seed++) for (const o of fillTraffic(c.d, 600, seed).cars) if (o.parked) for (const p of [spots.steps[0], at.pos, at.bay!.pos]) expect(dist(o.pos, p)).toBeGreaterThan(4);
  });
  it('is backed into from every road in, and driven straight out of', () => {
    const s = start(), d = s.corp!.d, at = hqCurb(d)!, sides = Object.keys(CITY[d].gates) as Side[];
    let ways = 0;
    for (const side of sides) for (const lane of [0, 1, 2]) {
      const v = driveTo(d, 'corp', at, 1, 0, k, side, lane); if (!v) continue;
      ways++;
      let last = Infinity;
      expect(drive(d, v, () => { if (v.route.length && v.route.length <= (v.back ?? 0)) { const n = dist(v.pos, at.pos); expect(n).toBeLessThan(last + 0.4); last = n; } })).toBeLessThan(90);
      expect(dist(v.pos, at.pos)).toBeLessThan(0.1); expect(Math.sin(v.dir)).toBeGreaterThan(0.99);
      expect(rideOut(d, v, (d + 1) % 3, k)).toBe(true); v.mine = undefined;
      const from = { ...v.pos }; stepTraffic({ d, cars: [v], next: 1e9, seq: 9 } as unknown as Traffic, 0, 0.5, 5, []);
      expect(v.pos.y).toBeGreaterThan(from.y); expect(v.back).toBeUndefined();
      expect(drive(d, v)).toBeLessThan(90);
    }
    expect(ways).toBeGreaterThan(5);
  });
  it('and used for a trip inside the district too', () => {
    const s = start(), d = s.corp!.d, at = hqCurb(d)!, far = CITY[d].streets.reduce((a, b) => (dist(b, at.pos) > dist(a, at.pos) ? b : a)), curb = curbBeside(d, far, 'corp');
    const v = { ...driveTo(d, 'corp', at, 1, 0, k)!, pos: { ...at.pos }, dir: at.dir, back: undefined };
    expect(rideOver(d, v, curb)).toBe(true); drive(d, v); expect(dist(v.pos, curb.pos)).toBeLessThan(0.1);
    expect(rideOver(d, v, at)).toBe(true); drive(d, v); expect(dist(v.pos, at.pos)).toBeLessThan(0.1); expect(Math.sin(v.dir)).toBeGreaterThan(0.99);
  });
});

describe('a hacker they caught', () => {
  it('is held, fetched by the car, and ends up in the cells', () => {
    const s = start(); run(s, 250);
    const x = s.rivals!.find((q) => q.caught === null)!, was = s.toasts.length;
    x.d = s.d; x.at = { ...CITY[s.d].streets[5] }; x.caught = s.t;
    expect(takeIn(s, x.id)).toBe(true);
    // The map says it, no message does (decision 362).
    expect(s.toasts.slice(was).some((q) => q.text.startsWith('🚘'))).toBe(false);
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
    run(s, 200, () => h.base?.why === 'rest'); expect(s.toasts.some((q) => q.text.startsWith('🏢') && q.text.includes(h.name))).toBe(false); expect(h.district).toBe(s.corp!.d); expect(onDuty(h)).toBe(false);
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
  it('"Walk on" goes to the way in, then through it to the shelf: never to where you stand', () => {
    for (const way of [0, 1] as const) {
      const s = scene(), n = friend(s), spots = spotsOf(s)!, step = spots.steps[way], out = way ? { x: step.x + 6, y: step.y } : { x: step.x, y: step.y + 6 };
      askFavour(s, n); while (talkNow(s)) sayNow(s, 0);
      s.runner.pos = CITY[s.d].grid.nearestWalkable(out); s.runner.look = 'suit';
      const ends: { x: number; y: number }[] = [];
      while (ends.length < 2) {
        const to = gpsGoal(s)!.at;
        expect(dist(to, s.runner.pos), `press ${ends.length + 1} at way in ${way}`).toBeGreaterThan(3);
        s.runner.queue = [{ kind: 'walk', to }]; go(s, 60, () => !s.runner.queue.length); ends.push({ ...s.runner.pos });
      }
      expect(ends).toEqual([step, spots.tapes]);
      expect(markOf(s, { kind: 'spot', spot: 'tapes', p: spots.tapes })?.step.id).toBe('tapes');
    }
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
