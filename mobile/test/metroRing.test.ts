// The metro line is a closed ring (audit problem 3): the trains go from each station to its neighbour on the drawn line and
// from the last back to the first, so no leg runs through a stop the train doesn't make.
import { afterAll, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());

import { CITY, KINDS, STARTER, buildCity, metroRing, planCity } from '../../src/survival/city';
import { metroPath } from '../src/ui/CityPlan';
import { metroLegs, stationAt, transferRoute } from '../src/ui/mapGeom';

const W = 340, H = 500;
type Pt = { x: number; y: number };
const away = (p: Pt, line: Pt[]) => Math.min(...line.slice(1).map((b, i) => {
  const a = line[i], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
}));
/** Cities of `n` districts, dealt as a run deals them. */
const cities = function* (n: number, count: number) {
  let seed = n; const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  for (let i = 0; i < count; i++) {
    const keys = KINDS.map((k) => ({ k: k.key, at: r() })).sort((a, b) => a.at - b.at).slice(0, n).map((x) => x.k);
    buildCity(keys, i % 2 > 0, planCity(n, r));
    yield metroRing();
  }
};
afterAll(() => buildCity(STARTER));

describe('the metro ring', () => {
  it('stops once at every station', () => {
    for (let n = 3; n <= 9; n++) for (const ring of cities(n, 20)) expect([...ring].sort((a, b) => a - b)).toEqual(CITY.filter((d) => d.hasSubway).map((d) => d.id));
  });
  it('is a closed line, and every leg touches exactly the two stations it joins', () => {
    for (let n = 3; n <= 9; n++) for (const ring of cities(n, 40)) {
      if (ring.length < 3) continue;
      const legs = metroLegs(W, H);
      expect(legs).toHaveLength(ring.length);
      expect(metroPath(W, H)).toMatch(/Z$/);
      legs.forEach((leg, i) => {
        const ends = [ring[i], ring[(i + 1) % ring.length]];
        expect(leg[0]).toEqual(stationAt(ends[0], W, H)); expect(leg[leg.length - 1]).toEqual(stationAt(ends[1], W, H));
        for (const id of ring) if (!ends.includes(id)) expect(away(stationAt(id, W, H), leg)).toBeGreaterThan(8);
      });
    }
  });
  it('the trip from the last stop to the first is one leg, not the whole line backwards', () => {
    for (const ring of cities(8, 20)) {
      if (ring.length < 3) continue;
      const from = ring[ring.length - 1], to = ring[0], start = CITY[from].grid.spots('S')[0], at = CITY[to].grid.spots('S')[0];
      const route = transferRoute({ mode: 'subway', from, to, at }, start, W, H);
      for (const id of ring) if (id !== from && id !== to) expect(away(stationAt(id, W, H), route)).toBeGreaterThan(8);
    }
  });
  it('with two stations the trains go there and back on one line', () => {
    let pairs = 0;
    for (const ring of cities(3, 60)) if (ring.length === 2) { pairs++; const [out, back] = metroLegs(W, H); expect(back).toEqual([...out].reverse()); expect(metroPath(W, H)).not.toMatch(/Z$/); }
    expect(pairs).toBeGreaterThan(0);
  });
});
