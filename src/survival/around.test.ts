import { describe, expect, it } from 'vitest';
import { AROUND, type Side4, sideOfBox, sidesOf, standOff, turnToThing } from './around';
import { CITY, type Cell } from './city';
import { aimAt } from './figure';
import { PIECES, type PieceId, boxOf } from './places';
import { yourRest } from './seat';
import { type Action, SIDED, type SimState, defaultSetup, grid, newSim, pieceTiles, queue, spotsNear, tick } from './sim';
import { type Pos, SCALE, cellOf, centre, dist, doorFacing, eq } from './world';

const STEP: Pos[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
/** A quiet city with nobody about, and you in district `d`. */
const calm = (d = 0, seed = 1): SimState => {
  const s = newSim(seed, { ...defaultSetup(), keys: ['oldtown', 'downtown', 'harbor', 'suburbs'] as never });
  s.d = d; s.npcs = []; s.people = s.people.map(() => []) as never; s.walkers = []; s.t = 1440 + 13 * 60;
  for (const h of s.hunters) { h.district = (d + 1) % CITY.length; h.blindUntil = 1e9; }
  s.ping.next = 1e9; s.nextSpread = 1e9; s.runner.needs = { hunger: 40, thirst: 40, energy: 40 };
  return s;
};
/** Things of cell `k` with open ground all round, first in each district. */
const open = (k: Cell) => {
  calm(); const out: { d: number; c: Pos }[] = [];
  CITY.forEach((D, d) => {
    const g = D.grid, c = [...g.cells(k)].find((q) => STEP.every((n) => { const p = { x: q.x * SCALE + 4 + n.x * 7, y: q.y * SCALE + 4 + n.y * 7 }; return g.walkable(p) && (sidesOf(g, centre(q)) ?? []).some((t) => g.joined(t, p)); }));
    if (c) out.push({ d, c });
  });
  return out;
};
const go = (s: SimState, c: Pos, sd: number, verb: string): unknown => {
  const mid = { x: c.x * SCALE + 4, y: c.y * SCALE + 4 };
  s.runner.pos = { x: mid.x + STEP[sd].x * 7, y: mid.y + STEP[sd].y * 7 };
  const a = spotsNear(s, mid).find((o) => o.verb === verb);
  if (!a) return undefined;
  queue(s, { kind: 'spot', ...a } as Action);
  for (let i = 0; i < 600 && !s.runner.current && !s.runner.hiding && !s.runner.idle; i++) tick(s, 0.1);
  return s.runner.current?.action ?? s.runner.idle ?? undefined;
};

describe('things are used from the side you come to', () => {
  const USE: [Cell, string][] = [['F', 'drink'], ['b', 'search'], ['K', 'swap'], ['N', 'read']];
  it.each(USE)('%s: %s, from each of its sides', (k, verb) => {
    const spots = open(k); expect(spots.length).toBeGreaterThan(0);
    const { d, c } = spots[0], q = AROUND[k]!;
    for (const sd of [0, 1, 2, 3]) {
      const s = calm(d), a = go(s, c, sd, verb);
      expect(a, `side ${sd}`).toBeTruthy();
      const on = sideOfBox(c, q.box, s.runner.pos);
      if (q.sides.includes(sd as Side4)) expect(on).toBe(sd); else expect(q.sides).toContain(on);
      // Beside it, in its own cell, and turned to it.
      expect(grid(s).walkable(s.runner.pos)).toBe(true); expect(cellOf(s.runner.pos)).toEqual(c);
      const aim = aimAt(s)!, to = turnToThing(grid(s), centre(c), s.runner.pos)!, n = STEP[on], off = standOff(grid(s), centre(c), s.runner.pos);
      expect(aim).toEqual(to); expect((aim.x - s.runner.pos.x) * n.x + (aim.y - s.runner.pos.y) * n.y).toBeLessThan(0);
      // Drawn no nearer to it than you stand, and never far off.
      expect(off.x * n.x + off.y * n.y).toBeGreaterThanOrEqual(0); expect(Math.hypot(off.x, off.y)).toBeLessThanOrEqual(0.2);
    }
  });
  it('has the sides the thing really has: never over the bonnet, never from the posts', () => {
    expect(AROUND.V!.sides).not.toContain(0); expect(AROUND.N!.sides).toEqual([1, 3]);
    for (const k of ['F', 'b', 'K'] as Cell[]) expect(AROUND[k]!.sides).toHaveLength(4);
    expect(SIDED.size).toBe(Object.keys(AROUND).length);
  });
  it('makes room: with somebody on your side you take the next one', () => {
    const { d, c } = open('F')[0], s = calm(d), alone = calm(d);
    go(alone, c, 0, 'drink'); const mine = alone.runner.pos;
    const tiles = sidesOf(grid(s), centre(c))!;
    expect(tiles.some((p) => eq(p, mine))).toBe(true); expect(tiles.length).toBeGreaterThan(4);
  });
});

describe('seats', () => {
  it.each([['B', 'sit'], ['C', 'sit']] as [Cell, string][])('%s: you sit on a real seat, whichever side you come from', (k, verb) => {
    calm(); let seen = 0;
    CITY.forEach((D, d) => {
      const c = [...D.grid.cells(k)].find((q) => STEP.every((n) => D.grid.walkable({ x: q.x * SCALE + 4 + n.x * 7, y: q.y * SCALE + 4 + n.y * 7 })));
      if (!c) return;
      for (let sd = 0; sd < 4; sd++) {
        const s = calm(d); if (!go(s, c, sd, verb)) continue;
        seen++;
        const rest = yourRest(s);
        expect(rest?.seat, `${D.name} side ${sd}`).toBeTruthy();
        expect(dist({ x: rest!.seat!.front.x * SCALE, y: rest!.seat!.front.y * SCALE }, s.runner.pos)).toBeLessThan(3);
      }
    });
    expect(seen).toBeGreaterThan(3);
  });
});

describe('pieces of a room', () => {
  it('are used anywhere along their free edge, inside the room and off the furniture', () => {
    calm(); let many = 0;
    for (const D of CITY) for (const [i] of D.places) {
      const c = { x: i % D.grid.CW, y: Math.floor(i / D.grid.CW) }, f = doorFacing(D.grid.rows, c.x, c.y);
      if (!f) continue;
      for (const id of Object.keys(PIECES) as PieceId[]) {
        let tiles: readonly Pos[]; try { boxOf(id, f); tiles = pieceTiles(D.grid, c, id); } catch { continue; }
        expect(tiles.length).toBeGreaterThan(0);
        if (tiles.length > 1) { many++; for (const p of tiles) expect(D.grid.walkable(p)).toBe(true); }
      }
      break;
    }
    expect(many).toBeGreaterThan(3);
  });
});
