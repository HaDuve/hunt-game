import { afterAll, describe, expect, it } from 'vitest';
import { CITY, type DistrictKey, STARTER, buildCity } from './city';
import { castOf } from './dollhouse/casting';
import { GUESTS } from './dollhouse/crowd';
import { CAFE_LOOKS, isCafeKind } from './dollhouse/trades';
import type { PlaceKind } from './places';
import { defaultSetup, doorstep, newSim, queue, spotsNear, staffOnPost, tick, whoIs } from './sim';
import { onShift } from './simCore';
import { stranger } from './meta';

afterAll(() => buildCity(STARTER));

const all = ['oldtown', 'downtown', 'harbor', 'riverside', 'market', 'campus', 'station', 'yards', 'suburbs', 'strip', 'civic', 'underpass'] as DistrictKey[];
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
  it('staff are in their own room from opening to closing, all day, in every district (24 h)', () => {
    let on = 0;
    for (let i = 0; i < 12; i += 4) {
      const s = newSim(11, { ...defaultSetup(), keys: all.slice(i, i + 4) });
      for (let d = 0; d < CITY.length; d++) {
        s.d = d; s.npcs = s.people[d]; s.hunters = []; s.ping.next = 1e9; s.t = 1440 * 2 + 5 * 60;
        for (let m = 0; m < 1440; m += 5) {
          s.runner.needs = { hunger: 100, thirst: 100, energy: 100 }; s.runner.pos = { x: 1, y: 1 };
          for (let k = 0; k < 10; k++) tick(s, 0.5);
          for (const n of s.npcs) {
            if (!n.staff?.spots || !onShift(n, s.t)) continue;
            // First they come in (a room that never closes has nobody waiting at its door), and last they walk to the door to lock up.
            const h = (((s.t / 60) % 24) + 24) % 24, [a, b] = n.staff.shift, since = (h - a + 24) % 24, left = (b - h + 24) % 24;
            if (since < (n.staff.step ? 0.25 : 1) || left < 0.25) continue;
            on++; expect(staffOnPost(s, n), `${CITY[d].name} ${n.app.work} ${n.pos.x},${n.pos.y} at ${h}`).toBe(true);
          }
        }
      }
    }
    expect(on).toBeGreaterThan(1000);
  }, 120000);
  it('you get from the street to every piece, past the guests and the staff', () => {
    CITY.forEach((D, d) => {
      const seen = new Set<string>(), g = D.grid;
      for (const [k, kind] of D.places!) {
        if (seen.has(kind)) continue;
        seen.add(kind);
        const c = { x: k % g.CW, y: Math.floor(k / g.CW) }, s = newSim(3), out = doorstep(g, c);
        s.hunters = []; s.d = d; s.npcs = s.people[d]; s.t = 13 * 60; s.runner.pos = { ...out };
        for (let i = 0; i < 8; i++) tick(s, 0.25);
        for (const o of spotsNear(s, { x: c.x * 8 + 5, y: c.y * 8 + 4 }).filter((q) => q.piece)) {
          Object.assign(s.runner, { pos: { ...out }, queue: [], path: [], idle: null, current: null }); s.toasts.length = 0;
          queue(s, { ...o, kind: 'spot' } as never); for (let i = 0; i < 4; i++) tick(s, 0.25);
          expect(s.toasts.map((q) => q.text), `${D.name} ${kind} ${o.piece}`).not.toContain('Can’t get there.');
        }
      }
    });
  }, 30000);
  it('a district has no more cafés than there are looks for them, so no two are alike', () => {
    for (const i of [0, 4, 8]) { buildCity(all.slice(i, i + 4)); for (const D of CITY) expect([...D.places!.values()].filter(isCafeKind).length, D.name).toBeLessThanOrEqual(CAFE_LOOKS.length); }
    expect(new Set(CAFE_LOOKS.map((t) => t.wall)).size).toBe(CAFE_LOOKS.length);
  });
});
