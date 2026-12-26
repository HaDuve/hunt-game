import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { markOf } from './flow';
import { LAUNDRY, NOBODY, bagSpots, bagsAt, carrying, collectLaundry, dropOffs, laundryGoal } from './laundry';
import { bagReady, newSim, queue, spotsNear, tick, type SimState } from './sim';
import { doorOf } from './simCore';
import { cellOf, centre, dist } from './world';

const calm = (seed: number) => { const s = newSim(seed); s.hunters = []; s.ping.next = 1e9; s.clues = []; return s; };
const run = (s: SimState, min: number) => { for (let i = 0; i < min * 2; i++) { s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; tick(s, 0.5); } };
const siteOf = (s: SimState, kind: 'store' | 'container') => dropOffs(CITY[s.d]).findIndex((q) => q.kind === kind);

describe('laundry is part of the city (decision 216)', () => {
  it('every laundromat and clothes container is a drop-off, with bags beside it that you can reach', () => {
    for (const seed of [1, 2, 3, 9]) {
      const s = calm(seed);
      for (const d of CITY) {
        const g = d.grid, drops = dropOffs(d);
        expect(drops.length).toBe(g.spots('l').length + g.spots('K').length);
        drops.forEach((q, i) => {
          expect(g.walkable(q.bags) && g.walkable(q.stand)).toBe(true);
          expect(dist(q.bags, q.stand)).toBeLessThan(5);
          expect(g.path(d.streets[0], q.stand).length).toBeGreaterThan(0);
          expect('iclyz#').not.toContain(g.cellAt(q.bags));
          // Act looks from the middle of each cell round you: the pile has to answer from its own.
          s.d = d.id; s.npcs = s.people[d.id];
          expect(spotsNear(s, centre(cellOf(q.bags))).some((o) => o.spot === 'bags' && dist(o.at, q.bags) < 1)).toBe(true);
          expect(bagsAt(s, d.id, i).length).toBeGreaterThan(0);
        });
      }
    }
  });

  it('a load goes from home to the laundromat, waits there, and goes home again with its owner', () => {
    const s = calm(1), site = siteOf(s, 'store'), n = s.npcs.find((x) => x.laundry?.site === site)!;
    s.laundry![s.d][site] = [NOBODY];
    for (const x of s.npcs) if (x !== n) x.laundry = undefined;
    n.pos = { ...doorOf(n) }; n.path = []; n.laundry = { site, leg: 'drop', until: 0 };
    const legs: string[] = [];
    for (let i = 0; i < 1500 && legs[legs.length - 1] !== 'rest'; i++) {
      run(s, 0.5);
      const w = n.laundry!;
      if (legs[legs.length - 1] !== w.leg) legs.push(w.leg);
      // The bag is on them or on the pile, never both.
      expect(bagsAt(s, s.d, site).includes(n.id)).toBe(w.leg === 'wash' || w.leg === 'fetch');
      expect(carrying(n)).toBe(w.leg === 'drop' || w.leg === 'home');
    }
    expect(legs).toEqual(['drop', 'wash', 'fetch', 'home', 'rest']);
  });

  it('a bag given to a container stays there; a full one takes no more, and it is emptied every morning', () => {
    const s = calm(1), site = siteOf(s, 'container'), n = s.npcs.find((x) => x.laundry?.site === site)!;
    for (const x of s.npcs) if (x !== n) x.laundry = undefined;
    const drop = () => { n.laundry = { site, leg: 'drop', until: 0 }; n.pos = { ...laundryGoal(n)! }; n.path = []; run(s, 0.5); };
    s.laundry![s.d][site] = [];
    for (let i = 0; i < LAUNDRY.full + 2; i++) { drop(); expect(n.laundry!.leg).toBe('rest'); }
    expect(bagsAt(s, s.d, site)).toEqual(Array(LAUNDRY.full).fill(NOBODY));
    collectLaundry(s);
    expect(bagsAt(s, s.d, site)).toHaveLength(1);
  });

  it.each(['store', 'container'] as const)('you can take a bag at a %s for a sure new outfit; the pile shrinks', (kind) => {
    const s = calm(2), q = bagSpots(s).find((x) => x.kind === kind)!, before = bagsAt(s, s.d, q.site).length, thing = { kind: 'spot' as const, spot: 'bags', p: q.bags, ref: { spot: 'bags', p: q.bags } };
    for (const n of s.npcs) n.laundry = undefined;
    s.runner.pos = { ...q.stand };
    expect(markOf(s, thing)?.step.id).toBe('take');
    queue(s, { kind: 'spot', at: q.bags, spot: 'bags', verb: 'take' }); run(s, 12);
    expect(s.runner.look).not.toBe('hacker');
    expect(bagsAt(s, s.d, q.site)).toHaveLength(before - 1);
    s.laundry![s.d][q.site] = [];
    expect(markOf(s, thing)).toBeNull();
  });

  it('somebody whose laundry you took comes back for it and is wary', () => {
    const s = calm(1), site = siteOf(s, 'store'), n = s.npcs.find((x) => x.laundry?.site === site)!, q = dropOffs(CITY[s.d])[site];
    for (const x of s.npcs) if (x !== n) x.laundry = undefined;
    s.laundry![s.d][site] = [n.id];
    n.laundry = { site, leg: 'wash', until: s.t + 30 }; n.pos = { ...q.stand };
    s.runner.pos = { ...q.stand };
    queue(s, { kind: 'spot', at: q.bags, spot: 'bags', verb: 'take' }); run(s, 10);
    expect(bagsAt(s, s.d, site)).toHaveLength(0);
    for (let i = 0; i < 400 && n.laundry!.leg !== 'rest'; i++) run(s, 0.5);
    expect(n.suspiciousUntil).toBeGreaterThan(s.t);
  });

  it('people with laundry are out all day and nobody carries it at night', () => {
    const s = calm(3); let day = 0;
    for (let h = 0; h < 12; h++) { run(s, 60); day += s.npcs.filter((n) => bagReady(s, n)).length; }
    expect(day / 12).toBeGreaterThan(2);
    run(s, 180);
    expect(s.npcs.filter((n) => bagReady(s, n))).toHaveLength(0);
  });
});
