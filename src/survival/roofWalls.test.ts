// Walls down up on the roofs (QA, decision 174): the city stayed sunk around you on a roof (your waypoints and the people
// on the street below kept clearing the buildings, a shop's roof lifted while you stood on it), so roof play was blind.
import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { isShop, wallTarget, type Foci, type View } from './render';
import { storiesAt } from './heights';
import { roofsOf, storeysAt } from './roofs';
import { otherHalf, SCALE, type Pos } from './world';

const view = (cam: Pos): View => ({ w: 1280, h: 800, tw: 64, cam, cy: 400, top: 0, bottom: 0 }) as View;
const cell = (p: Pos) => ({ x: (p.x + 0.5) / SCALE, y: (p.y + 0.5) / SCALE });
/** Every building cell within `r` cells of `c`, with its height. */
function around(d: (typeof CITY)[number], c: Pos, r: number) {
  const out: { x: number; y: number; st: number; shop: boolean }[] = [];
  for (let y = Math.floor(c.y) - r; y <= Math.floor(c.y) + r; y++)
    for (let x = Math.floor(c.x) - r; x <= Math.floor(c.x) + r; x++) {
      const t = d.grid.rows[y]?.[x];
      if (t === undefined) continue;
      const shop = t !== '#' && isShop(d, x, y);
      if (t === '#' || shop) out.push({ x, y, st: storiesAt(d, x, y), shop });
    }
  return out;
}

describe('walls down while up on the roofs', () => {
  it('keeps your roof, every roof no taller and all shops standing, whatever is on the street', () => {
    let checked = 0;
    for (const d of CITY) {
      const R = roofsOf(d);
      for (const l of R.ladders) {
        const me = cell(l.top), z = storeysAt(R, l.top);
        // A waypoint up on the same roof, people and the ladder's foot down on the street (the old bug: they all cleared).
        const wp = { x: me.x + 0.6, y: me.y - 0.6 };
        const F: Foci = { at: [me, wp, cell(l.foot), { x: me.x + 1.5, y: me.y + 1.5 }, { x: me.x - 2, y: me.y + 2 }], z: [z, storeysAt(R, { x: wp.x * SCALE, y: wp.y * SCALE }), 0, 0, 0], hero: 2 };
        const v = view(me), low = Math.min(...F.z.filter((h) => h > 0));
        for (const b of around(d, me, 6)) {
          // A building taller than a roof you (or your waypoint) stand on may still sink when it is in front of it.
          if (b.st > low) continue;
          expect(wallTarget(v, d, b.x, b.y, b.shop, b.st, F), `${d.key} ladder ${l.id}: ${b.shop ? 'shop' : 'building'} ${b.x},${b.y} (${b.st} up, you ${z})`).toBe(1);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(500);
  });

  it('never lifts the roof of a shop you are standing on', () => {
    let n = 0;
    for (const d of CITY) {
      const R = roofsOf(d);
      for (let ty = 0; ty < R.grid.H && n < 40; ty += 2)
        for (let tx = 0; tx < R.grid.W && n < 40; tx += 2) {
          const p = { x: tx, y: ty }, c = cell(p), x = Math.floor(c.x), y = Math.floor(c.y);
          if (!R.grid.walkable(p) || d.grid.rows[y][x] === '#' || !isShop(d, x, y)) continue;
          const F: Foci = { at: [c], z: [storeysAt(R, p)], hero: 1 };
          expect(F.z[0]).toBeGreaterThan(0);
          expect(wallTarget(view(c), d, x, y, true, storiesAt(d, x, y), F), `${d.key} shop ${x},${y}`).toBe(1);
          n++;
        }
    }
    expect(n).toBeGreaterThan(0);
  });

  it('never sinks anything while you are up there, not even a taller building in front of you; on the ladder it still does', () => {
    let hit = 0;
    for (const d of CITY) {
      const R = roofsOf(d);
      for (const l of R.ladders) {
        const me = cell(l.top), z = storeysAt(R, l.top), v = view(me), F: Foci = { at: [me], z: [z], hero: 1 };
        for (const b of around(d, me, 4)) {
          expect(wallTarget(v, d, b.x, b.y, b.shop, b.st, { ...F, up: true }), `${d.key} ladder ${l.id}: ${b.x},${b.y}`).toBe(1);
          if (b.st > z + 1 && wallTarget(v, d, b.x, b.y, b.shop, b.st, F) === 0) hit++;
        }
      }
    }
    expect(hit).toBeGreaterThan(0);
  });

  it('keeps the roof on a locked place you are not in, whoever is in it or behind it', () => {
    let opens = 0;
    for (const d of CITY) for (let y = 0; y < d.grid.CH; y++) for (let x = 0; x < d.grid.CW; x++) {
      if (d.grid.rows[y][x] === '#' || !isShop(d, x, y)) continue;
      const st = storiesAt(d, x, y);
      for (const at of [{ x: x + 0.5, y: y + 0.5 }, { x: x - 0.5, y: y + 0.5 }]) {
        const F: Foci = { at: [at], z: [0], hero: 1 };
        if (wallTarget(view(at), d, x, y, true, st, F) === 0) opens++;
        expect(wallTarget(view(at), d, x, y, true, st, F, true)).toBe(1);
      }
    }
    expect(opens).toBeGreaterThan(40);
  });

  it('lowers a locked place before a hunter you see, but not over one who is in it (decision 355)', () => {
    let down = 0, halves = 0;
    for (const d of CITY) for (let y = 1; y < d.grid.CH; y++) for (let x = 1; x < d.grid.CW; x++) {
      if (d.grid.rows[y][x] === '#' || !isShop(d, x, y)) continue;
      const st = storiesAt(d, x, y), me = { x: x + 4.5, y: y + 0.5 }, F = (h: { x: number; y: number }): Foci => ({ at: [me, h], z: [0, 0], hero: 1, hunters: [1, 2] });
      const o = otherHalf(d.grid.rows, x, y);
      if (wallTarget(view(me), d, x, y, true, st, F({ x: x - 0.5, y: y - 0.5 }), true) === 0) {
        down++;
        // Its other half goes with it.
        if (o) { halves++; expect(wallTarget(view(me), d, o.x, o.y, true, storiesAt(d, o.x, o.y), F({ x: x - 0.5, y: y - 0.5 }), true)).toBe(0); }
      }
      expect(wallTarget(view(me), d, x, y, true, st, F({ x: x + 0.5, y: y + 0.5 }), true)).toBe(1);
      expect(wallTarget(view(me), d, x, y, true, st, { ...F({ x: x - 0.5, y: y - 0.5 }), up: true }, true)).toBe(1);
    }
    expect(down).toBeGreaterThan(20); expect(halves).toBeGreaterThan(20);
  });

  it('on the street, the buildings in front of you still go down and a shop you are in still lifts', () => {
    let sunk = 0, lifted = 0;
    for (const d of CITY) {
      const R = roofsOf(d);
      for (const l of R.ladders) {
        const me = cell(l.foot), v = view(me), F: Foci = { at: [me], z: [0], hero: 1 };
        for (const b of around(d, me, 3)) if (b.x + b.y > Math.floor(me.x) + Math.floor(me.y) + 1 && wallTarget(v, d, b.x, b.y, b.shop, b.st, F) < 1) sunk++;
      }
      for (let y = 0; y < d.grid.CH; y++) for (let x = 0; x < d.grid.CW; x++) {
        if (d.grid.rows[y][x] === '#' || !isShop(d, x, y)) continue;
        const me = { x: x + 0.5, y: y + 0.5 };
        if (wallTarget(view(me), d, x, y, true, storiesAt(d, x, y), { at: [me], z: [0], hero: 1 }) === 0) lifted++;
      }
    }
    expect(sunk).toBeGreaterThan(50);
    expect(lifted).toBeGreaterThan(20);
  });
});
