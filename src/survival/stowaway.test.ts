// The courier van you hide in (decision 359): one van all the way, its driver, and you at its back doors.
import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { newSim, queue, runnerHidden, tick, type SimState } from './sim';
import { DRIVER, STOW, courierApp, crewAt, onVan, stowAt } from './stowaway';
import { TRAFFIC, VEH, bayOf, fillTraffic, vanDoors, type Vehicle } from './traffic';
import { SCALE, dist } from './world';

const SEC = 4, STEP = 0.1;
const vans = (s: SimState) => s.traffic!.cars.filter((v) => v.kind === 'van');
const myVan = (s: SimState): Vehicle => s.traffic!.cars.find((v) => v.id === s.onboard?.car)!;
/** Into the van of a bay, on the way to a district with a bay or without one. */
function aboard(seed: number, bayThere: boolean): SimState {
  const s = newSim(seed);
  s.hunters = []; s.ping.next = 1e12;
  s.d = CITY.findIndex((c) => c.hasVans); s.npcs = s.people[s.d];
  const g = CITY[s.d].grid, bay = g.spots('V')[0];
  s.runner.pos = g.nearestWalkable(bay);
  tick(s, STEP);
  queue(s, { kind: 'spot', at: { ...bay }, spot: 'van', verb: 'go' });
  for (let i = 0; i < 400 && !s.onboard; i++) tick(s, STEP);
  expect(s.onboard?.mode).toBe('van');
  const to = CITY.findIndex((c) => c.id !== s.d && c.hasVans === bayThere);
  if (to >= 0) s.onboard!.to = to;
  return s;
}
const until = (s: SimState, f: () => boolean, max = 8000) => { for (let i = 0; i < max && !f(); i++) tick(s, STEP); expect(f()).toBe(true); };

describe('the courier van you hide in', () => {
  it('every bay has one van, and you use it from behind', () => {
    newSim(1);
    for (const D of CITY) {
      const cells = D.grid.cells('V'), cars = fillTraffic(D.id, 12 * 60, 3).cars.filter((v) => v.bay);
      expect(cars.length).toBe(cells.length);
      for (const c of cells) {
        const mine = cars.filter((v) => { const b = bayOf(D.id, v.pos); return b && b.x === c.x && b.y === c.y; });
        expect(mine.length).toBe(1);
        const v = mine[0], u = { x: Math.cos(v.dir), y: Math.sin(v.dir) }, at = vanDoors(D.id, c);
        for (const p of at) expect((p.x - v.pos.x) * u.x + (p.y - v.pos.y) * u.y).toBeLessThan(-VEH.van.len / 2);
        expect(at.length).toBeGreaterThan(0);
      }
    }
  });

  for (const bayThere of [true, false]) it(`it is the same van to a district ${bayThere ? 'with' : 'without'} a van bay, and it stays there`, () => {
    const s = aboard(5, bayThere), start = myVan(s), { id, paint } = start;
    expect(start.bay).toBe(true);
    until(s, () => s.onboard?.phase === 'drive');
    // The one you got into drives off: its bay is empty.
    expect(myVan(s).id).toBe(id);
    expect(vans(s).some((v) => v.id !== id && dist(v.pos, start.pos) < 1)).toBe(false);
    until(s, () => !!s.travel); until(s, () => !s.travel);
    expect(myVan(s).paint).toBe(paint);
    until(s, () => s.onboard?.phase === 'out');
    const v = myVan(s), at = { ...v.pos };
    if (CITY[s.d].grid.cells('V').length) expect(vans(s).filter((o) => dist(o.pos, at) < SCALE).length).toBe(1);
    until(s, () => !s.onboard);
    for (let i = 0; i < 300; i++) tick(s, STEP);
    expect(s.traffic!.cars.find((o) => o.id === v.id)).toMatchObject({ paint, pos: at });
  });

  it('there is room to pass it: it stands with two wheels on the sidewalk', () => {
    newSim(1);
    const d = CITY.findIndex((c) => c.hasVans), v = fillTraffic(d, 12 * 60, 3).cars.find((x) => x.bay)!;
    const clear = TRAFFIC.kerb + TRAFFIC.swerve;
    expect(clear).toBeGreaterThan((VEH.van.wid + VEH.car.wid) / 2);
    const c = { x: Math.floor((v.pos.x + 0.5) / SCALE), y: Math.floor((v.pos.y + 0.5) / SCALE) }, mid = { x: c.x * SCALE + 3.5, y: c.y * SCALE + 3.5 };
    expect((v.pos.x - mid.x) * -Math.sin(v.dir) + (v.pos.y - mid.y) * Math.cos(v.dir)).toBeCloseTo(TRAFFIC.lane.van + TRAFFIC.kerb);
  });

  it('the driver gets out first; a second after their door has shut you open yours', () => {
    const s = aboard(5, false);
    until(s, () => !!s.travel); until(s, () => !s.travel); until(s, () => s.onboard?.phase === 'out');
    const v = { ...myVan(s) }, o = { ...s.onboard! }, crew = { way: 'out' as const, at: o.since };
    let opened = 0, cabShut = 0, was = 0;
    for (let t = 0; t < STOW.out.ms; t += 0.02) {
      const tm = o.since + t * SEC, cab = t < DRIVER.shut ? crewAt(s.d, { ...v, crew }, tm)!.cab : 0, me = stowAt(o, v, tm)!;
      if (was > 0 && cab === 0) cabShut = t; was = cab;
      if (!opened && me.doors > 0) opened = t;
      expect(me.hidden).toBe(me.doors === 0 && t < STOW.out.crack);
    }
    expect(opened - cabShut).toBeGreaterThan(0.9); expect(opened - cabShut).toBeLessThan(1.2);
    // The driver walks off as anybody does, away from the back doors.
    const back = onVan(v, -VEH.van.len / 2 - 1.4, 0);
    expect(runnerHidden(s)).toBe(true);
    until(s, () => !!s.walkers?.some((w) => w.crew === v.id));
    expect(s.walkers!.find((w) => w.crew === v.id)!.app).toEqual(courierApp(v.paint));
    until(s, () => !s.onboard);
    for (let i = 0; i < 80; i++) { tick(s, STEP); const w = s.walkers!.find((x) => x.crew === v.id); if (w) expect(dist(w.pos, back)).toBeGreaterThan(2); }
  });

  it('at a bay the driver walks off too, comes back to the parcels later, and to the wheel when you hide again', () => {
    const s = aboard(5, true);
    until(s, () => !!s.travel); until(s, () => !s.travel); until(s, () => s.onboard?.phase === 'out');
    const v = myVan(s), at = s.onboard!.since;
    expect(v.bay).toBe(true);
    until(s, () => !!s.walkers?.some((w) => w.crew === v.id));
    expect(v.crew?.way).toBe('off');
    const off = v.crew!.at;
    expect(crewAt(s.d, v, off + 10 * SEC)).toBeNull();
    expect(crewAt(s.d, v, off + (DRIVER.away + 1) * SEC)).toMatchObject({ works: true, alpha: 1 });
    expect(off).toBeGreaterThan(at);
    const again = { ...v, crew: { way: 'in' as const, at: 0, away: true as const } };
    expect(crewAt(s.d, again, 0)).toBeNull();
    expect(crewAt(s.d, again, 1.5 * SEC)).toMatchObject({ works: false, alpha: 1 });
    expect(crewAt(s.d, again, DRIVER.in * SEC)).toBeNull();
  });

  it('with hunters after you it takes one second', () => {
    const s = aboard(5, false), o = { ...s.onboard!, quick: true }, v = myVan(s);
    expect(stowAt(o, v, o.since)!.clip).toBe('stow:dive');
    expect(stowAt({ ...o, phase: 'out' }, v, o.since)!.clip).toBe('stow:leap');
    expect(STOW.rush.ms).toBeLessThan(1.1);
  });
});
