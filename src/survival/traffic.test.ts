// Traffic and crowds (decision 188): cars, taxis, vans and bikes drive A to B and across districts, people keep to the
// sidewalks, drivers brake and honk, vans block sight, and you can ride a van out or set a car alarm off.
import { describe, expect, it } from 'vitest';
import { CITY, onStreetLine } from './city';
import { CARS, gawking, newSim, queue, spotsNear, tick, huntersHere, type SimState } from './sim';
import { VEH, fillTraffic, stepTraffic, under, vehicleHides, vehParts, partCorners, type Traffic, type Vehicle } from './traffic';
import { ROAD, SCALE, dist } from './world';

const run = (s: SimState, minutes: number, each?: () => boolean | void) => { for (let i = 0; i < minutes * 4 && !s.result; i++) { tick(s, 0.25); if (each?.()) return true; } return false; };
const blind = (s: SimState) => { s.runner.look = 'local'; for (const h of s.hunters) h.blindUntil = 1e12; s.ping.next = 1e12; };
const cellOfTile = (p: { x: number; y: number }) => ({ x: Math.floor((p.x + 0.5) / SCALE), y: Math.floor((p.y + 0.5) / SCALE) });
const drivable = (d: number, p: { x: number; y: number }) => { const c = cellOfTile(p); return onStreetLine(c.x, c.y) || CITY[d].grid.rows[c.y]?.[c.x] === 'G'; };
const step = (tr: Traffic, t0: number, minutes: number, people: { x: number; y: number }[] = []) => {
  const ev: ReturnType<typeof stepTraffic> = [];
  for (let i = 0; i < minutes * 4; i++) ev.push(...stepTraffic(tr, t0 + i * 0.25, 0.25, 7, people.map((pos, id) => ({ pos, who: 'npc' as const, id }))));
  return ev;
};

describe('traffic (decision 188)', () => {
  it('fills the streets by the hour and keeps every vehicle on the road, on its own side', () => {
    newSim(1);
    const rush = fillTraffic(0, 8 * 60, 3), night = fillTraffic(0, 3 * 60, 3);
    expect(rush.cars.length).toBeGreaterThan(night.cars.length);
    for (const v of rush.cars) {
      expect(drivable(0, v.pos)).toBe(true);
      expect(v.route.every((p) => drivable(0, p))).toBe(true);
    }
    // On a straight stretch a vehicle keeps to the right of the street's middle line.
    const tr = fillTraffic(0, 12 * 60, 5);
    let checked = 0;
    for (let i = 0; i < 40 * 4; i++) {
      stepTraffic(tr, 12 * 60 + i * 0.25, 0.25, 5, []);
      for (const v of tr.cars) {
        const c = cellOfTile(v.pos), ux = Math.round(Math.cos(v.dir)), uy = Math.round(Math.sin(v.dir));
        if (Math.abs(Math.cos(v.dir)) < 0.99 && Math.abs(Math.sin(v.dir)) < 0.99) continue;
        const mid = { x: c.x * SCALE + 3.5, y: c.y * SCALE + 3.5 };
        // Right of travel is (-uy, ux) in tile space.
        const off = (v.pos.x - mid.x) * -uy + (v.pos.y - mid.y) * ux;
        if (Math.abs(ux) + Math.abs(uy) !== 1 || !onStreetLine(c.x, c.y)) continue;
        expect(off).toBeGreaterThan(0);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(50);
  });
  it('drives A to B: some pull up at the curb, others drive on down a road out to the next district', () => {
    newSim(1);
    const tr = fillTraffic(0, 9 * 60, 11);
    const ev = step(tr, 9 * 60, 300);
    const gone = ev.filter((e) => e.kind === 'gone') as Extract<(typeof ev)[number], { kind: 'gone' }>[];
    expect(gone.length).toBeGreaterThan(5);
    expect(new Set(gone.map((e) => e.to)).size).toBeGreaterThan(1);
    for (const e of gone) expect(Object.values(CITY[0].gates)).toContain(e.to);
    expect(ev.some((e) => e.kind === 'stop')).toBe(true);
  });
  it('brakes for someone in the road and honks if they stay, never driving through them', () => {
    newSim(1);
    const tr = fillTraffic(0, 12 * 60, 2);
    // A car with a long straight stretch ahead, and someone standing in its lane 8 tiles on.
    const v = tr.cars.find((c) => c.kind !== 'bike' && c.route.length > 0 && dist(c.pos, c.route[0]) > 14)!;
    const u = { x: Math.cos(v.dir), y: Math.sin(v.dir) }, person = { x: Math.round(v.pos.x + u.x * 8), y: Math.round(v.pos.y + u.y * 8) };
    tr.cars = [v];
    const ev = step(tr, 12 * 60, 12, [person]);
    expect(under(v, person, 0.2)).toBe(false);
    expect(v.v).toBeLessThan(0.5);
    expect(ev.some((e) => e.kind === 'honk')).toBe(true);
  });
  it('never stalemates: two cars stuck nose to nose pass through each other for a moment (owner QA, round 7)', () => {
    const mk = (id: number, x: number, dir: number, to: number): Vehicle => ({ id, kind: 'car', paint: 0, pos: { x, y: 50 }, dir, route: [{ x: to, y: 50 }], v: 0, to: 1, held: 0, honkAt: -1e9, brakeAt: -1e9, born: 0 });
    // Same lane, facing each other, the same age: neither one yields to the other.
    const a = mk(1, 40, 0, 80), b = mk(1, 47, Math.PI, 0);
    const tr: Traffic = { d: 0, cars: [a, b], seq: 2, next: 1e12 };
    for (let i = 0; i < 8 * 4 * 3; i++) stepTraffic(tr, 600 + i * 0.25, 0.25, 7, []);
    // Three seconds on (8 game minutes a second), both are well past where the other stood.
    expect(a.pos.x).toBeGreaterThan(55);
    expect(b.pos.x).toBeLessThan(32);
  });
  it('a car stuck behind one that will not move squeezes past it and drives on', () => {
    const mk = (id: number, x: number): Vehicle => ({ id, kind: 'car', paint: 0, pos: { x, y: 50 }, dir: 0, route: [{ x: 120, y: 50 }], v: 0, to: 1, held: 0, honkAt: -1e9, brakeAt: -1e9, born: 0 });
    const front = mk(1, 50), back = mk(2, 43);
    front.alarm = 1e12;
    const tr: Traffic = { d: 0, cars: [front, back], seq: 2, next: 1e12 };
    for (let i = 0; i < 8 * 4 * 3; i++) stepTraffic(tr, 600 + i * 0.25, 0.25, 7, []);
    expect(back.pos.x).toBeGreaterThan(front.pos.x + VEH.car.len);
  });
  it('a van is tall: it hides you from someone across the street; a car does not', () => {
    const van: Vehicle = { id: 1, kind: 'van', paint: 0, pos: { x: 50, y: 50 }, dir: 0, route: [], v: 0, to: null, held: 0, honkAt: -1e9, brakeAt: -1e9, born: 0 };
    const tr: Traffic = { d: 0, cars: [van], seq: 1, next: 1e9 };
    expect(vehicleHides(tr, { x: 50, y: 44 }, { x: 50, y: 56 })).toBe(true);
    expect(vehicleHides(tr, { x: 40, y: 44 }, { x: 40, y: 56 })).toBe(false);
    van.kind = 'car';
    expect(vehicleHides(tr, { x: 50, y: 44 }, { x: 50, y: 56 })).toBe(false);
  });
  it('every vehicle is drawn from boxes inside its own outline, and its corners turn with it', () => {
    for (const k of Object.keys(VEH) as (keyof typeof VEH)[]) {
      const ps = vehParts(k, 0);
      expect(ps.length).toBeGreaterThan(3);
      for (const p of ps) { expect(Math.abs(p.a0)).toBeLessThanOrEqual(VEH[k].len / 2 + 0.5); expect(Math.abs(p.c1)).toBeLessThanOrEqual(VEH[k].wid / 2 + 0.1); }
    }
    const q = partCorners({ x: 7.5, y: 7.5 }, Math.PI / 2, { a0: 0, a1: 8, c0: 0, c1: 0, b: 0, h: 0, top: '', side: '' });
    expect(q[1].x).toBeCloseTo(1); expect(q[1].y).toBeCloseTo(2);
  });
});

describe('people and traffic (decision 188)', () => {
  it('people keep to the sidewalk: a walk along a block barely touches the road', () => {
    const g = CITY[0].grid;
    // Along the first street line, from one end of a block to the other.
    const y = 1 * SCALE + 1, a = g.nearestWalkable({ x: 1 * SCALE + 12, y }), b = g.nearestWalkable({ x: 1 * SCALE + 36, y });
    const path = g.path(a, b);
    const onRoad = path.filter((p) => g.onRoad(p)).length;
    expect(path.length).toBeGreaterThan(10);
    expect(onRoad).toBeLessThanOrEqual(2);
    expect(ROAD.cost).toBeGreaterThan(0);
  });
  it('you can hitch a ride on the back of a passing van and ride it out of the district', () => {
    const s = newSim(5);
    blind(s);
    let van: Vehicle | undefined;
    run(s, 600, () => { van = s.traffic?.cars.find((v) => v.kind === 'van' && v.to !== null && v.route.length >= 2 && !v.stopUntil); return !!van; });
    expect(van).toBeTruthy();
    const from = s.d;
    s.runner.pos = CITY[s.d].grid.nearestWalkable(van!.pos); s.runner.path = [];
    const o = spotsNear(s, s.runner.pos).find((x) => x.verb === 'hitch' && x.veh === van!.id)!;
    expect(o).toBeTruthy();
    queue(s, { kind: 'spot', ...o });
    let rode = false, said = false;
    run(s, 60, () => { if (s.runner.ride === van!.id) rode = true; if (s.toasts.some((x) => x.text.startsWith('🛻 You grab'))) said = true; return !!s.travel || s.d !== from; });
    expect(rode).toBe(true);
    expect(said).toBe(true);
    run(s, 240, () => s.d !== from && !s.travel);
    expect(s.d).not.toBe(from);
    expect(s.runner.ride ?? null).toBeNull();
  });
  it('a hacked car alarm turns every head on the street and pulls the nearest hunters to look', () => {
    const s = newSim(6);
    blind(s);
    let car: Vehicle | undefined;
    run(s, 600, () => { car = s.traffic?.cars.find((v) => v.kind !== 'bike' && huntersHere(s).some((h) => dist(h.pos, v.pos) < CARS.pull)); return !!car; });
    expect(car).toBeTruthy();
    s.runner.pos = CITY[s.d].grid.nearestWalkable(car!.pos); s.runner.path = [];
    const o = spotsNear(s, s.runner.pos).find((x) => x.verb === 'alarm' && x.veh === car!.id)!;
    queue(s, { kind: 'spot', ...o });
    run(s, 3, () => car!.alarm !== undefined);
    expect(car!.alarm).toBeGreaterThan(s.t);
    expect(huntersHere(s).some((h) => h.lead === 'a car alarm')).toBe(true);
    const near = s.npcs.filter((n) => dist(n.pos, car!.pos) < CARS.gawk);
    if (near.length) expect(near.some((n) => gawking(s, n))).toBe(true);
    // It can't be done again straight away.
    s.runner.pos = CITY[s.d].grid.nearestWalkable(car!.pos);
    expect(spotsNear(s, s.runner.pos).filter((x) => x.verb === 'alarm').every((x) => !!x.wait)).toBe(true);
  });
});
