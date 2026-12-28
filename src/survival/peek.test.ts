import { describe, expect, it } from 'vitest';
import { PEEK, binEdge, binSide, cancel, climbOut, drive, newSim, peek, peekSees, queue, spotsNear, streetSide, tick } from './sim';
import { CITY } from './city';
import { SCALE, cellOf, centre, dist } from './world';

const run = (s: ReturnType<typeof newSim>, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
/** Into the first dumpster in district 0 with open street on two sides, no hunters about. */
function inBin(seed = 13) {
  const s = newSim(seed), g = CITY[0].grid, rows = g.rows;
  const bin = g.spots('b').map((p) => centre(cellOf(p))).find((p) => {
    const c = cellOf(p);
    return [[1, 0], [0, 1], [-1, 0], [0, -1]].filter(([dx, dy]) => rows[c.y + dy]?.[c.x + dx] === '.').length >= 2;
  })!;
  s.runner.pos = g.nearestWalkable(bin);
  s.runner.look = 'local';
  s.hunters = [];
  queue(s, { kind: 'spot', ...spotsNear(s, bin).find((o) => o.verb === 'hide')! });
  run(s, 5);
  return { s, g, bin };
}

describe('peeking out of a dumpster (decision 173)', () => {
  it('a push maps to the edge it points at; a straight screen push picks the clockwise one', () => {
    expect(binSide({ x: 1, y: 0 })).toBe(0);
    expect(binSide({ x: 0, y: 1 })).toBe(1);
    expect(binSide({ x: -1, y: 0 })).toBe(2);
    expect(binSide({ x: 0, y: -1 })).toBe(3);
    // Screen up is tile (-1,-1), exactly between west and north: always north (screen up-right).
    expect(binSide({ x: -1, y: -1 })).toBe(3);
    // Screen right (1,-1) → east, screen down (1,1) → south, screen left (-1,1) → west.
    expect(binSide({ x: 1, y: -1 })).toBe(0);
    expect(binSide({ x: 1, y: 1 })).toBe(1);
    expect(binSide({ x: -1, y: 1 })).toBe(2);
  });

  it('the view starts on the middle of the dumpster edge, not on you', () => {
    const { s, bin } = inBin();
    expect(s.runner.hiding).toBe(true);
    expect(s.runner.bin).toEqual(bin);
    const c = cellOf(bin);
    for (const side of [0, 1, 2, 3] as const) {
      const e = binEdge(bin, side);
      // On the dumpster's footprint edge (props.ts FOOT.dumpster [0.23, 0.36, 0.9, 0.84]).
      const u = e.o.x / SCALE - c.x, w = e.o.y / SCALE - c.y;
      if (side === 0) expect(u).toBeCloseTo(0.9); if (side === 2) expect(u).toBeCloseTo(0.23);
      if (side === 1) expect(w).toBeCloseTo(0.84); if (side === 3) expect(w).toBeCloseTo(0.36);
      expect(dist(e.o, s.runner.pos)).toBeGreaterThan(0.5);
    }
  });

  it('with the lid down you see nothing; a push peeks without leaving, and only that edge sees out', () => {
    const { s, bin } = inBin();
    const side = streetSide(s, bin), e = binEdge(bin, side), ahead = { x: e.o.x + e.n.x * 8, y: e.o.y + e.n.y * 8 }, behind = { x: bin.x - e.n.x * 10, y: bin.y - e.n.y * 10 };
    expect(peekSees(s, ahead)).toBe(false);
    const pos = { ...s.runner.pos };
    drive(s, { x: e.n.x * 0.3, y: e.n.y * 0.3 });
    expect(s.runner.hiding).toBe(true);
    expect(s.runner.peek).toBe(side);
    run(s, 1);
    expect(s.runner.pos).toEqual(pos);
    expect(peekSees(s, ahead)).toBe(true);
    expect(peekSees(s, behind)).toBe(false);
    // Stop ducks back down first, then climbs out.
    cancel(s, 0);
    expect(s.runner.hiding).toBe(true);
    expect(s.runner.peek).toBeNull();
    cancel(s, 0);
    expect(s.runner.hiding).toBe(false);
  });

  it('climbing out leaves over the edge you push toward', () => {
    for (const side of [0, 1, 2, 3] as const) {
      const { s, g, bin } = inBin();
      peek(s, side);
      climbOut(s);
      expect(s.runner.hiding).toBe(false);
      expect(s.runner.bin).toBeNull();
      expect(g.walkable(s.runner.pos)).toBe(true);
      const e = binEdge(bin, side);
      // Outside that edge (or as near to it as the street allows).
      expect((s.runner.pos.x - bin.x) * e.n.x + (s.runner.pos.y - bin.y) * e.n.y).toBeGreaterThan(0);
    }
  });

  it('you can search for scraps from inside, unseen, and stay hidden', () => {
    const { s, bin } = inBin();
    s.runner.needs.hunger = 20;
    const search = spotsNear(s, bin).find((o) => o.verb === 'search')!;
    queue(s, { kind: 'spot', ...search });
    expect(s.runner.hiding).toBe(true);
    run(s, 20);
    expect(s.runner.hiding).toBe(true);
    expect(s.runner.current).toBeNull();
    expect(s.toasts.some((t) => /Scraps|cardboard|off/.test(t.text))).toBe(true);
    // Nobody saw you dig: nothing odd about you from it.
    expect(s.runner.oocWhat).not.toBe('digging through a bin');
  });

  it('a hunter in front of the edge you peek over can spot your head, but only closer than usual; with the lid down never', () => {
    const { s, g, bin } = inBin();
    const h = newSim(13).hunters[0];
    const side = streetSide(s, bin), e = binEdge(bin, side);
    let at = null as null | { x: number; y: number };
    for (let d = 4; d < VIEW_NEAR; d++) { const p = g.nearestWalkable({ x: Math.round(e.o.x + e.n.x * d), y: Math.round(e.o.y + e.n.y * d) }); if (dist(p, e.o) <= VIEW_NEAR && peekSeesAt(s, p, side)) { at = p; break; } }
    expect(at).not.toBeNull();
    h.district = 0; h.mode = 'patrol'; h.pos = { ...at! }; h.path = []; h.suspicion = 0; h.blindUntil = 0;
    s.hunters = [h];
    // Lid down: invisible however long they stand there.
    run(s, 5);
    expect(h.suspicion).toBe(0);
    h.pos = { ...at! }; h.path = []; h.heading = Math.atan2(-e.n.y, -e.n.x); h.sweepAmp = 0;
    peek(s, side);
    run(s, 0.5);
    expect(h.suspicion).toBeGreaterThan(0);
  });
});
const VIEW_NEAR = 40 * PEEK.seen * 0.9;
function peekSeesAt(s: ReturnType<typeof newSim>, p: { x: number; y: number }, side: 0 | 1 | 2 | 3) { const was = s.runner.peek; s.runner.peek = side; const r = peekSees(s, p); s.runner.peek = was; return r; }
