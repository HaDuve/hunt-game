// The hunters' HQ (decision 338): where it stands, and that everything in it can be walked to.
import { afterEach, describe, expect, it } from 'vitest';
import { CITY, type DistrictKey, buildCity } from './city';
import { HQ_BLOCK, HQ_SIZE, hqAt, hqSlot, hqSpots, inHqAt } from './hq';
import { newMeta, planRun } from './meta';
import { defaultSetup } from './sim';
import { dist } from './world';

afterEach(() => { const d = defaultSetup(); buildCity(d.keys, d.mirror, d.layout); });
const KEYS: DistrictKey[] = ['oldtown', 'downtown', 'harbor', 'riverside', 'market', 'campus', 'station', 'yards', 'suburbs', 'strip', 'civic', 'underpass'];

describe('where the HQ is', () => {
  it('never where you start, and where the corp would sit if it can', () => {
    expect(hqSlot(['oldtown', 'downtown', 'harbor'], 0)).toBe(1);
    expect(hqSlot(['oldtown', 'downtown', 'harbor'], 1)).toBe(2);
    for (let start = 0; start < 4; start++) expect(hqSlot(['suburbs', 'harbor', 'civic', 'oldtown'], start)).not.toBe(start);
  });
  it('every run that is planned has one', () => {
    for (const mode of ['quick', 'story'] as const) for (let seed = 1; seed < 20; seed++) { const p = planRun(newMeta(mode as never), seed); expect(p.hq).toBeDefined(); expect(p.hq).not.toBe(p.start); }
  });
  it('one per run', () => {
    const d = defaultSetup();
    buildCity(d.keys, d.mirror, d.layout, 2);
    expect(CITY.map((c) => !!c.hq)).toEqual(CITY.map((c) => c.id === 2));
    expect(CITY.filter((c) => hqAt(c.grid.rows)).length).toBe(1);
    buildCity(d.keys, d.mirror, d.layout);
    expect(CITY.some((c) => c.hq || hqAt(c.grid.rows))).toBe(false);
  });
});

describe('what is in it', () => {
  it.each(KEYS)('%s: the whole block stands, and you can walk to every place in it, from both ways in', (key) => {
    const d = defaultSetup();
    for (const mirror of [false, true]) {
      buildCity([key, ...d.keys.filter((k) => k !== key).slice(0, 3)], mirror, undefined, 0);
      const c = CITY[0].hq!, g = CITY[0].grid, s = hqSpots(c);
      HQ_BLOCK.forEach((row, y) => expect(g.rows[c.y + y].slice(c.x, c.x + HQ_SIZE)).toBe(row));
      const places = [s.desk, s.tapes, s.book, ...s.round, ...s.rest, ...Array.from({ length: 20 }, (_, i) => s.hall(i))];
      for (const p of places) { expect(g.walkable(p), `${key} ${JSON.stringify(p)}`).toBe(true); expect(inHqAt(c, p)).toBe(true); }
      for (const from of s.steps) {
        expect(g.walkable(from)).toBe(true); expect(inHqAt(c, from)).toBe(false);
        for (const p of [s.desk, s.tapes, s.book, s.rest[0]]) { const way = g.path(from, p); expect(way.length, `${key} from ${JSON.stringify(from)} to ${JSON.stringify(p)}`).toBeGreaterThan(0); expect(dist(way[way.length - 1], p)).toBeLessThan(1); }
      }
      // Nobody at the desk sees the shelf with the tapes, and nobody on the street sees either.
      expect(g.lineOfSight(s.desk, s.tapes)).toBe(false);
      for (const from of s.steps) { expect(g.lineOfSight(from, s.tapes)).toBe(false); expect(g.lineOfSight(from, s.desk)).toBe(false); }
    }
  });
});
