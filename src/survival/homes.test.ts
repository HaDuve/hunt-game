// Nobody is just there or just gone: everybody has a front door of their own, and comes out of it and goes in at it.
import { describe, expect, it } from 'vitest';
import { CITY, KINDS, buildCity } from './city';
import { backdoor, doorSpots, noDoorOn } from './door';
import { DOORWAY, doorAtStep, doorway, frontDoors, passing } from './homes';
import { storiesAt } from './heights';
import { DAY, RISE, bedtime, doorOf, grid, nightFor, npcInBed } from './simCore';
import { guestAt, newSim, tick, type SimState } from './sim';
import { TRANSIT, crowdFor, walkerFade } from './transit';
import { gateAt } from './city';
import { Clay } from './dollhouse/clay';
import { HALL, HOLE, frontDoorMesh } from './dollhouse/frontDoor';
import { SCALE, dist } from './world';

const calm = (seed: number) => { const s = newSim(seed); s.hunters = []; s.ping.next = 1e9; s.fedUntil = 1e9; return s; };
/** Put the clock at `hour` with everybody where they are at that time. */
const at = (s: SimState, hour: number) => { s.t = DAY + hour * 60; };
const run = (s: SimState, minutes: number, each: () => void) => { for (let i = 0; i < minutes * 4 && !s.result; i++) { s.runner.needs = { hunger: 100, thirst: 100, energy: 100 }; tick(s, 0.25); each(); } };

describe('front doors', () => {
  it('every kind of district has one for each of its people, in a wall you can see, on ground you can reach', () => {
    for (const mirror of [false, true]) for (let i = 0; i < KINDS.length; i += 3) {
      buildCity(KINDS.slice(i, i + 3).map((k) => k.key), mirror);
      for (const d of CITY) {
        const all = frontDoors(d), g = d.grid;
        expect(all.length, d.name).toBeGreaterThanOrEqual(d.roles.length + g.cells('c').length * 2);
        for (const q of all) {
          expect(g.rows[q.cell.y][q.cell.x], d.name).toBe('#');
          expect(storiesAt(d, q.cell.x, q.cell.y)).toBeGreaterThan(1);
          expect(q.nx + q.ny).toBe(1);
          expect(g.nearestWalkable(q.step)).toEqual(q.step);
          expect(g.path(q.step, d.streets[0]).length, `${d.name} ${q.step.x},${q.step.y}`).toBeGreaterThan(0);
          for (const o of all) if (o !== q) expect(dist(o.step, q.step), d.name).toBeGreaterThan(SCALE);
        }
        // A wall holds one door: the backdoor is never in the same one.
        const taken = noDoorOn(d);
        for (const p of doorSpots(d)) { const b = backdoor(g.rows, p, taken); expect(all.some((q) => q.x === b.x && q.y === b.y)).toBe(false); }
      }
    }
    newSim(1);
  });
  it('no two people share one, also after somebody takes you home', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = calm(seed), alone = () => { for (const ns of s.people) { const own = ns.map((n) => `${doorOf(n).x},${doorOf(n).y}`); expect(new Set(own).size).toBe(ns.length); for (const n of ns) expect(doorAtStep(CITY[n.district], doorOf(n))).not.toBeNull(); } };
      alone();
      guestAt(s, s.npcs.find((n) => !n.staff)!); alone();
    }
  });
  it('behind it is a hallway with room for them, and it keeps inside its own house', () => {
    const k = frontDoorMesh();
    for (const bone of [2, 3]) {
      const at = k.bone.flatMap((b, i) => (b === bone ? [k.pos.slice(i * 3, i * 3 + 3)] : []));
      expect(at.length).toBeGreaterThan(100);
      for (const [x, , z] of at) { expect(x).toBeLessThan(0.0001); expect(x).toBeGreaterThan(-0.95); expect(Math.abs(z)).toBeLessThan(0.5); }
    }
    expect(DOORWAY.inside).toBeLessThan(HALL.deep - 0.05); expect(DOORWAY.aside).toBeLessThan(HALL.far - 0.1);
  });
  it('the hole for it takes nothing from the wall and leaves nothing hanging in it', () => {
    const k = new Clay(); k.cell = [0.5, 0.5, 1];
    k.box(0, 0.3, -0.02, 1, 0.34, 0.02, { c: '#888888' }); const from = k.corners; k.box(0, 0.5, -0.02, 1, 0.9, 0.02, { c: '#888888' });
    const area = () => { let a = 0; for (let t = 0; t < k.idx.length; t += 3) { const [p, q, r] = [0, 1, 2].map((j) => k.pos.slice(k.idx[t + j] * 3, k.idx[t + j] * 3 + 3)), u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]); a += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; } return a; };
    const was = area(), [u0, u1] = [0.5 - HOLE.half, 0.5 + HOLE.half];
    k.opening(from, 0, u0, u1, 0, HOLE.h, () => 2.6);
    expect(area()).toBeCloseTo(was, 5);
    for (let t = from; t < k.idx.length; t += 3) {
      const ids = [0, 1, 2].map((j) => k.idx[t + j]), mid = (a: number) => ids.reduce((q, i) => q + k.pos[i * 3 + a], 0) / 3, inside = mid(0) > u0 && mid(0) < u1 && mid(1) < HOLE.h;
      for (const i of ids) expect(k.cells[i * 3 + 2]).toBe(inside ? 2.6 : 1);
    }
  });
  it('you walk straight out of the house over the threshold, and the door is shut before and after', () => {
    const s = calm(2), d = CITY[s.d], q = frontDoors(d)[0], look = (way: 'in' | 'out', u: number) => doorway(d, { t: 0, way, at: q.step }, q.step, u * DOORWAY.time)!;
    for (const way of ['in', 'out'] as const) { expect(look(way, 0).open).toBe(0); expect(look(way, 0.5).open).toBe(1); expect(look(way, 1).open).toBe(0); }
    const out = (p: { x: number; y: number }) => ((p.x + 0.5) / SCALE - q.x) * q.nx + ((p.y + 0.5) / SCALE - q.y) * q.ny;
    expect(out(look('out', 0).pos)).toBeCloseTo(-DOORWAY.inside); expect(look('out', 1).pos).toEqual(q.step);
    expect(look('in', 0).pos).toEqual(q.step); expect(out(look('in', 1).pos)).toBeCloseTo(-DOORWAY.inside);
    // Nobody passes a door that is still shut.
    for (let u = 0; u <= 1; u += 0.02) for (const way of ['in', 'out'] as const) { const w = look(way, u); if (Math.abs(out(w.pos)) < 0.03) expect(w.open).toBeGreaterThan(0.9); }
  });
});

describe('coming and going', () => {
  it('in the morning they come out one after another, each at their own door, and wait on the step till it is shut', () => {
    const s = calm(4), g = grid(s); at(s, 6);
    for (const n of s.npcs) if (!n.staff) { n.pos = { ...doorOf(n) }; n.path = []; }
    const seen = new Map<number, number>();
    run(s, 60 + RISE + 5, () => { for (const n of s.npcs) if (n.through && passing(n.through, s.t) && n.through.way === 'out') { if (!seen.has(n.id)) seen.set(n.id, n.through.t); expect(dist(n.pos, doorOf(n))).toBeLessThan(1.5); } });
    const folk = s.npcs.filter((n) => !n.staff);
    expect(folk.every((n) => seen.has(n.id))).toBe(true);
    expect(new Set(folk.map((n) => Math.floor(seen.get(n.id)!))).size).toBeGreaterThan(folk.length / 2);
    expect(g.walkable(folk[0].pos)).toBe(true);
  });
  it('nobody shows up or goes away anywhere but in a doorway', () => {
    for (const hour of [6, 21, 13]) {
      const s = calm(5); at(s, hour);
      for (const n of s.npcs) if (!n.staff && nightFor(n, s.t)) { n.pos = { ...doorOf(n) }; n.path = []; }
      let was: Map<number, boolean> | null = null;
      run(s, 150, () => {
        const now = new Map(s.npcs.map((n) => [n.id, n.indoors ?? npcInBed(s, n)]));
        for (const n of s.npcs) if (was && was.get(n.id) !== now.get(n.id)) { expect(passing(n.through, s.t), `${n.id} at ${s.t}`).toBe(true); expect(dist(n.pos, n.through!.at)).toBeLessThan(3); }
        was = now;
      });
    }
  });
  it('passers-by come in by a road, a front door, the metro or a car, and leave the same ways', () => {
    const from = { road: 0, door: 0, metro: 0, car: 0 }, to = { road: 0, door: 0, metro: 0 };
    for (let seed = 1; seed <= 6; seed++) {
      const s = calm(seed), d = CITY[s.d]; at(s, seed % 2 ? 9 : 18);
      const metros = d.grid.spots('S'), known = new Map<number, { pos: { x: number; y: number }; in: boolean }>();
      run(s, 240, () => {
        const ws = (s.walkers ?? []).filter((w) => w.kind === 'npc');
        for (const w of ws) {
          if (!known.has(w.id)) {
            if (w.through) { from.door++; expect(w.pos).toEqual(w.through.at); expect(doorAtStep(d, w.pos)).not.toBeNull(); }
            else if (w.up) { from.metro++; expect(walkerFade(s.d, { ...w, pos: w.from!, path: [], progress: 0 })).toBe(0); }
            else if (w.from || w.crew !== undefined) from.car++;
            else { from.road++; expect(gateAt(s.d, w.pos)).not.toBeNull(); }
          }
          known.set(w.id, { pos: { ...w.pos }, in: w.through?.way === 'in' });
        }
        for (const [id, w] of known) if (!ws.some((x) => x.id === id)) {
          known.delete(id);
          if (w.in) to.door++; else if (gateAt(s.d, w.pos)) to.road++; else { to.metro++; expect(metros.some((m) => dist(m, w.pos) < SCALE), `${s.t} ${w.pos.x},${w.pos.y}`).toBe(true); }
          known.delete(id);
        }
      });
    }
    for (const n of [...Object.values(from).slice(0, 3), ...Object.values(to)]) expect(n).toBeGreaterThan(0);
    expect(crowdFor(CITY[0], 9).max).toBeGreaterThan(0); expect(TRANSIT.metroFade).toBeGreaterThan(0);
  });
  it('bedtime is the same for everybody, getting up is not', () => {
    const s = calm(1);
    for (const n of s.npcs) { expect(nightFor(n, 22 * 60)).toBe(true); expect(nightFor(n, 6 * 60 + 59)).toBe(true); expect(nightFor(n, 7 * 60 + RISE)).toBe(false); }
    expect(bedtime(7 * 60)).toBe(false);
  });
});
