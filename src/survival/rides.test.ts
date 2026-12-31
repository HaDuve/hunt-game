// Rides on screen (owner QA, Dec 2026): "make vans, cars, and metros actually animate drive their way to their goal, with
// real pathfinding and enter and leave animations for the models". A lift or a van you hide in is a vehicle in the
// traffic: you get in at the curb, it drives the streets to the road out and away; at the other end one drives in from
// the road you came by and you get out at the curb. The metro: down the stairs, and up them.
import { describe, expect, it } from 'vitest';
import { CITY, onStreetLine } from './city';
import { crimeWitness, getOff, inputLocked, newSim, outOfCharacter, outfitKnown, queue, runnerHidden, tick, onboardK, TRAVEL_MIN, type SimState } from './sim';
import { COVER, coverMult } from './rpg';
import { RIDE, VEH, bayCurb, curbBeside, drawnAt, driveTo, fillTraffic, parkedAt, stepTraffic, trafficDice, type Vehicle } from './traffic';
import { SCALE, dist } from './world';

const calm = (s: SimState) => { s.hunters = []; s.ping.next = 1e12; };
const cellOfTile = (p: { x: number; y: number }) => ({ x: Math.floor((p.x + 0.5) / SCALE), y: Math.floor((p.y + 0.5) / SCALE) });
const onRoad = (d: number, p: { x: number; y: number }) => { const c = cellOfTile(p); return onStreetLine(c.x, c.y) || CITY[d].grid.rows[c.y]?.[c.x] === 'G'; };
const myCar = (s: SimState): Vehicle | undefined => s.traffic?.cars.find((v) => v.id === s.onboard?.car);

describe('rides on screen (owner QA, Dec 2026)', () => {
  it('pulls up at the curb beside someone, facing the way the lane runs, from any road in', () => {
    newSim(1);
    for (const d of [0, 1, 2]) {
      const g = CITY[d].grid;
      for (const p of g.spots('H').slice(0, 12)) {
        const at = curbBeside(d, p);
        expect(onRoad(d, at.pos)).toBe(true);
        expect(dist(at.pos, p)).toBeLessThan(SCALE * 3);
        // The curb (right of travel) is on their side of the street.
        const u = { x: Math.cos(at.dir), y: Math.sin(at.dir) }, right = { x: -u.y, y: u.x };
        const mid = { x: at.cell.x * SCALE + 3.5, y: at.cell.y * SCALE + 3.5 };
        expect((at.pos.x - mid.x) * right.x + (at.pos.y - mid.y) * right.y).toBeGreaterThan(0);
        const v = driveTo(d, 'car', at, 1, 0, trafficDice(3, p.x, p.y))!;
        expect(v).not.toBeNull();
        expect(v.route.every((q) => onRoad(d, q))).toBe(true);
        const end = v.route[v.route.length - 1], prev = v.route[v.route.length - 2] ?? v.pos;
        expect(dist(end, at.pos)).toBeLessThan(0.01);
        // The last leg runs the curb's way: it pulls up, it doesn't reverse in.
        expect(Math.cos(Math.atan2(end.y - prev.y, end.x - prev.x) - at.dir)).toBeGreaterThan(0.99);
      }
    }
  });

  it('a courier van loads at each van bay; traffic pulls out round anything standing at the curb', () => {
    newSim(1);
    const d = CITY.findIndex((c) => c.hasVans);
    let loading = 0;
    for (let seed = 1; seed < 10; seed++) loading += fillTraffic(d, 12 * 60, seed).cars.filter((v) => v.bay).length;
    expect(loading).toBeGreaterThan(0);
    // A car with a straight run ahead, and a van loading at the curb in its lane: it passes without stopping.
    const tr = fillTraffic(0, 12 * 60, 2);
    const v = tr.cars.find((c) => c.kind === 'car' && c.route.length > 0 && dist(c.pos, c.route[0]) > 20)!;
    tr.cars = [v];
    const u = { x: Math.cos(v.dir), y: Math.sin(v.dir) };
    const van = parkedAt(0, 'van', { pos: { x: v.pos.x + u.x * 12, y: v.pos.y + u.y * 12 }, dir: v.dir, cell: cellOfTile(v.pos) }, 12 * 60, 99, () => 0.5);
    van.stopUntil = 1e9;
    tr.cars.push(van);
    let minV = Infinity, swerved = 0;
    for (let i = 0; i < 6 * 4; i++) {
      stepTraffic(tr, 12 * 60 + i * 0.25, 0.25, 2, []);
      minV = Math.min(minV, v.v);
      swerved = Math.max(swerved, dist(drawnAt(v), v.pos));
    }
    expect(minV).toBeGreaterThan(0.5);
    expect(swerved).toBeGreaterThan(0.8);
  });

  it('hide in a van: in its back doors, it drives the streets out of the district, then one drives you in and you get out', () => {
    const s = newSim(5);
    calm(s);
    const d = CITY.findIndex((c) => c.hasVans);
    s.d = d; s.npcs = s.people[d];
    const g = CITY[d].grid, bay = g.spots('V')[0];
    s.runner.pos = g.nearestWalkable(bay);
    queue(s, { kind: 'spot', at: { ...bay }, spot: 'van', verb: 'go' });
    for (let i = 0; i < 80 && !s.onboard; i++) tick(s, 0.25);
    expect(s.onboard?.mode).toBe('van');
    expect(s.onboard?.phase).toBe('in');
    expect(inputLocked(s)).toBe(true);
    const van = myCar(s)!;
    expect(van.kind).toBe('van');
    expect(dist(van.pos, bay)).toBeLessThan(SCALE * 1.5);
    // Getting in: you walk to its back doors (still seen), then you're in it.
    const start = { ...s.runner.pos };
    tick(s, 1);
    expect(dist(s.runner.pos, s.onboard!.door)).toBeLessThan(dist(start, s.onboard!.door) + 1e-6);
    expect(runnerHidden(s)).toBe(false);
    for (let i = 0; i < 100 && s.onboard?.phase === 'in'; i++) tick(s, 0.25);
    expect(s.onboard?.phase).toBe('drive');
    expect(runnerHidden(s)).toBe(true);
    // It drives the street grid, you inside (the camera follows you), until it turns down a road out.
    let ticks = 0, last = { ...van.pos }, moved = 0;
    while (s.onboard && !s.travel && ticks++ < 600) {
      tick(s, 0.25);
      if (!s.onboard) break;
      expect(onRoad(d, van.pos)).toBe(true);
      expect(dist(s.runner.pos, van.pos)).toBeLessThan(1);
      moved += dist(last, van.pos); last = { ...van.pos };
    }
    expect(s.travel?.mode).toBe('van');
    expect(moved).toBeGreaterThan(SCALE * 2);
    const tr = s.travel!, to = tr.to;
    // The trip still takes about TRAVEL_MIN door to door: the drive out came off the time in between.
    for (let i = 0; i < 2000 && s.travel; i++) tick(s, 0.25);
    expect(s.d).toBe(to);
    // In: a van comes up the road from where you came and pulls up at the curb (the van bay if there is one).
    expect(s.onboard?.phase).toBe('drive');
    const inVan = myCar(s)!;
    expect(inVan.kind).toBe('van');
    for (let i = 0; i < 800 && s.onboard?.phase === 'drive'; i++) { tick(s, 0.25); if (myCar(s)) expect(onRoad(to, myCar(s)!.pos)).toBe(true); }
    expect(s.onboard?.phase).toBe('out');
    expect(inputLocked(s)).toBe(true);
    for (let i = 0; i < 120 && s.onboard; i++) tick(s, 0.25);
    expect(s.onboard).toBeFalsy();
    expect(inputLocked(s)).toBe(false);
    expect(CITY[to].grid.walkable({ x: Math.round(s.runner.pos.x), y: Math.round(s.runner.pos.y) })).toBe(true);
    expect(dist(s.runner.pos, tr.at)).toBeLessThan(SCALE * 2);
    expect(s.t - tr.depart).toBeLessThan(TRAVEL_MIN.van + 120);
  });

  it('the metro: down the stairs, and up them at the other end', () => {
    const s = newSim(23);
    calm(s);
    const to = CITY.find((c) => c.id !== s.d && c.hasSubway)!.id;
    const st = CITY[s.d].grid.spots('S')[0];
    s.runner.pos = CITY[s.d].grid.nearestWalkable(st);
    queue(s, { kind: 'spot', at: { ...st }, spot: 'subway', verb: 'go', dest: to });
    for (let i = 0; i < 40 && !s.onboard; i++) tick(s, 0.25);
    expect(s.onboard?.mode).toBe('subway');
    const o = s.onboard!;
    tick(s, RIDE.board / 2);
    expect(onboardK(s, o)).toBeGreaterThan(0.3);
    for (let i = 0; i < 40 && !s.travel; i++) tick(s, 0.25);
    expect(s.travel?.mode).toBe('subway');
    for (let i = 0; i < 400 && s.travel; i++) { if (s.travel.to === to) getOff(s); tick(s, 0.25); }
    expect(s.onboard?.phase).toBe('out');
    expect(dist(s.runner.pos, s.onboard!.door)).toBeLessThan(1);
    for (let i = 0; i < 40 && s.onboard; i++) tick(s, 0.25);
    expect(s.onboard).toBeFalsy();
  });

  it('the metro: getting on takes no time at the top and keeps your cover, also when somebody sees you without a ticket (decision 369)', () => {
    for (const watched of [false, true]) {
      const s = newSim(23), g = CITY[s.d].grid, st = g.spots('S')[0];
      calm(s);
      s.runner.look = 'local'; s.knownLook = null; s.rpg!.cover = COVER.step * 3; s.rpg!.fx = [];
      s.runner.pos = g.nearestWalkable(st);
      for (const n of s.npcs) { n.pos = CITY[s.d].streets.reduce((a, p) => (dist(p, st) > dist(a, st) ? p : a)); n.path = []; n.idleUntil = 1e9; }
      const w = s.npcs.find((n) => !n.fixer && !n.staff && !n.loyal && !n.contact)!;
      if (watched) w.pos = g.nearestWalkable({ x: s.runner.pos.x + 2, y: s.runner.pos.y });
      expect(!!crimeWitness(s)).toBe(watched);
      queue(s, { kind: 'spot', at: { ...st }, spot: 'subway', verb: 'go' });
      tick(s, 0.25);
      expect(s.onboard).toMatchObject({ mode: 'subway', phase: 'in' }); expect(s.runner.current).toBeNull();
      for (let i = 0; i < 40 && !s.travel; i++) tick(s, 0.25);
      expect(s.travel?.mode).toBe('subway');
      expect(outOfCharacter(s)).toBe(false); expect(outfitKnown(s)).toBe(false);
      expect(coverMult(s)).toBe(4); expect(s.rpg!.fx.some((e) => e.kind === 'coverLost')).toBe(false);
      // Whoever saw you still tells hunters where the train goes.
      expect(s.travel!.loop!.trace?.why).toBe(watched ? 'a witness saw you get on' : undefined);
    }
  });

  it('a lift: the friend\'s car waits at the curb, you both get in, and it drives you off', () => {
    const s = newSim(21);
    calm(s);
    const g = CITY[0].grid;
    s.t += 4 * 60;
    const n = s.npcs[2];
    n.loyal = true;
    n.pos = g.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y }); n.path = [];
    s.talk = { npc: n.id, patience: 99, last: s.t };
    const to = CITY.find((c) => c.id !== s.d)!.id;
    s.pin = to;
    queue(s, { kind: 'npc', npc: n.id, verb: 'lift' });
    for (let i = 0; i < 40 && !s.escort; i++) tick(s, 0.25);
    for (let i = 0; i < 8; i++) tick(s, 0.25);
    const car = s.traffic!.cars.find((v) => v.lift)!;
    expect(car).toBeTruthy();
    expect(dist(car.pos, curbBeside(0, s.escort!.at).pos)).toBeLessThan(0.5);
    expect(car.v).toBe(0);
    for (let i = 0; i < 160 * 4 && !s.onboard; i++) tick(s, 0.25);
    expect(s.onboard?.car).toBe(car.id);
    expect(s.onboard?.driver).toBe(n.id);
    for (let i = 0; i < 40 && s.onboard?.phase === 'in'; i++) tick(s, 0.25);
    expect(dist(n.pos, car.pos)).toBeLessThan(VEH.car.wid + 1);
    expect(car.route.length).toBeGreaterThan(0);
    for (let i = 0; i < 600 && !s.travel; i++) tick(s, 0.25);
    expect(s.travel?.mode).toBe('lift');
  });

  it('a van bay\'s van stands where the bay opens onto the street', () => {
    newSim(1);
    for (const [d, c] of CITY.flatMap((x) => x.grid.cells('V').map((k) => [x.id, k] as const))) {
      const at = bayCurb(d, c);
      expect(onRoad(d, at.pos)).toBe(true);
      expect(Math.abs(at.pos.x - (c.x * SCALE + 3.5))).toBeLessThan(SCALE);
    }
  });
});
