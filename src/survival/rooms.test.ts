import { afterAll, describe, expect, it } from 'vitest';
import { STARTER, buildCity } from './city';
import { castOf } from './dollhouse/casting';
import { GUESTS } from './dollhouse/crowd';
import type { PlaceKind } from './places';
import { newSim, whoIs } from './sim';
import { stranger } from './meta';

afterAll(() => buildCity(STARTER));

describe('rooms (indoor audit)', () => {
  it('staff go by what their place makes of them', () => {
    const s = newSim(3), n = s.npcs.find((q) => q.staff)!, name = (work: PlaceKind) => { n.app.work = work; return whoIs(n); };
    expect(['club', 'lobbyBar', 'bakery', 'foodHall', 'courthouse'].map((k) => name(k as PlaceKind))).toEqual(['The bartender', 'The bartender', 'The baker', 'The cook', 'The judge']);
  });
  it('guests carry no work gear', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) { let k = i; const app = { ...stranger(() => ((k = (k * 1103515245 + 12345) % 2147483648) / 2147483648)), work: 'guest' as const }; seen.add(castOf('office' as never, { app }).slice(0, -1)); }
    expect([...seen].sort()).toEqual(Object.keys(GUESTS).sort());
  });
});
