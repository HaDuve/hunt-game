// A house that stands before a hunter you see goes down, however calm they are (decision 355); up on a roof it stays.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CITY } from './city';
import { drawWorld, isShop, renderState as RS, resetRender, setLayerFactory, tileToCell, wallStands, type View } from './render';
import { roofsOf } from './roofs';
import { newSim, seesHunter, type SimState } from './sim';
import type { Pos } from './world';

/** Anything the picture asks of a canvas or of the 3D host: it draws nothing. */
const blank: any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : blank), apply: () => blank, set: () => true });

/** A hunter right behind a plain low house, `me` further down their street, too far off for the house to go down for you. */
const scenes = (kind: 'street' | 'roof') => {
  const out: { d: number; h: Pos; me: Pos; house: Pos }[] = [];
  CITY.forEach((c, d) => {
    const g = c.grid, R = roofsOf(c), st = (x: number, y: number) => R.st[y * R.CW + x] ?? 0;
    for (let y = 5; y < g.CH - 6; y++) for (let x = 5; x < g.CW - 6; x++) {
      const h = { x: x * 8 + 5, y: y * 8 + 5 }, house = { x: x + 1, y: y + 1 };
      if (st(x, y) || !st(house.x, house.y) || isShop(c, house.x, house.y) || g.rows[house.y][house.x] !== '#' || !g.walkable(h)) continue;
      for (const [a, b] of [[4, 0], [0, 4]]) {
        const me = { x: (x + a) * 8 + 5, y: (y + b) * 8 + 5 };
        if (kind === 'street' ? !st(x + a, y + b) && g.walkable(me) && g.lineOfSight(h, me) : R.h[(y + b) * R.CW + x + a] > 0) out.push({ d, h, me, house });
      }
    }
  });
  return out;
};
const put = (q: { d: number; h: Pos; me: Pos }, z: 0 | 1): SimState => {
  const s = newSim(5); s.d = q.d; s.t = 1440 + 13 * 60; s.npcs = []; s.rivals = []; s.clues = [];
  Object.assign(s.runner, { pos: { ...q.me }, z, path: [], queue: [], current: null, sleep: null, hiding: false });
  s.hunters = [s.hunters.find((h) => !h.op)!]; Object.assign(s.hunters[0], { district: q.d, pos: { ...q.h }, mode: 'patrol', path: [], road: undefined, base: undefined, z: 0 });
  return s;
};
const frames = (s: SimState, from: number, n = 20) => {
  const cam = tileToCell(s.runner.pos), v = { w: 1280, h: 800, tw: 128, cam, cy: 400, top: 0, bottom: 800, calm: true } as unknown as View;
  for (let i = 0; i < n; i++) drawWorld(blank, v, s, from + i * 50, 50, []);
  return from + n * 50;
};

describe('a house before a hunter you see', () => {
  beforeEach(() => setLayerFactory(() => blank));
  afterEach(() => { RS.R3 = null; resetRender('run'); RS.wallF.clear(); RS.wallN.clear(); });

  it('goes down on the street, though they are calm, and comes back up once they are gone', () => {
    let n = 0;
    for (const q of scenes('street').filter((_, i) => i % 9 === 0).slice(0, 12)) {
      resetRender('run'); RS.wallF.clear(); RS.R3 = blank;
      const s = put(q, 0); if (!seesHunter(s, s.hunters[0])) continue;
      n++;
      const t = frames(s, 1000), at = `${CITY[q.d].key} ${q.house.x},${q.house.y}`;
      expect(wallStands(CITY[q.d], q.house.x, q.house.y), at).toBeLessThan(0.05);
      s.hunters[0].pos = { x: 2, y: 2 }; s.hunters[0].district = (q.d + 1) % CITY.length;
      frames(s, t, 30); expect(wallStands(CITY[q.d], q.house.x, q.house.y), at).toBe(1);
    }
    expect(n).toBeGreaterThan(4);
  });

  it('stays up while you are on a roof', () => {
    for (const q of scenes('roof').filter((_, i) => i % 9 === 0).slice(0, 12)) {
      RS.wallF.clear(); RS.R3 = blank;
      frames(put(q, 1), 1000); expect(wallStands(CITY[q.d], q.house.x, q.house.y)).toBe(1);
    }
  });
});
