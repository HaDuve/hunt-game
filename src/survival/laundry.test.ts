import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { markOf } from './flow';
import { NOBODY, bagAt, bagHere, bagSpots, carrying, collectLaundry, dropOffs, laundryGoal } from './laundry';
import { bagReady, newSim, queue, spotsNear, tick, type SimState } from './sim';
import { doorOf } from './simCore';
import { centre, dist } from './world';

const calm = (seed: number) => { const s = newSim(seed); s.hunters = []; s.ping.next = 1e9; s.clues = []; return s; };
const run = (s: SimState, min: number) => { for (let i = 0; i < min * 2; i++) { s.runner.needs = { thirst: 90, hunger: 90, energy: 90 }; tick(s, 0.5); } };
const siteOf = (s: SimState, kind: 'store' | 'container') => dropOffs(CITY[s.d]).findIndex((q) => q.kind === kind);

describe('laundry is part of the city (decision 218)', () => {
  it('every laundromat and clothes container is a drop-off you can reach; one bag stands inside each laundromat, none in the street', () => {
    for (const seed of [1, 2, 3, 9]) {
      const s = calm(seed);
      for (const d of CITY) {
        const g = d.grid, drops = dropOffs(d);
        expect(drops.length).toBe(g.spots('l').length + g.spots('K').length);
        drops.forEach((q, i) => {
          expect(g.walkable(q.bag) && g.walkable(q.stand)).toBe(true);
          expect(dist(q.bag, q.stand)).toBeLessThan(5);
          expect(g.path(d.streets[0], q.stand).length).toBeGreaterThan(0);
          s.d = d.id; s.npcs = s.people[d.id];
          const offered = (p: { x: number; y: number }) => spotsNear(s, p).some((o) => o.spot === 'bags');
          if (q.kind === 'container') { expect(bagAt(s, d.id, i)).toBeNull(); expect(offered(q.stand)).toBe(false); return; }
          expect(g.cellAt(q.bag)).toBe('l');
          expect(bagAt(s, d.id, i)).not.toBeNull();
          // Act looks from the middle of each cell round you. Through the wall, from the street, there is nothing to take.
          expect(offered(centre(q.cell))).toBe(true);
          expect(offered({ x: centre(q.cell).x, y: centre(q.cell).y + 8 })).toBe(false);
        });
      }
    }
  });

  it('a load goes from home to the laundromat, waits there, and goes home again with its owner', () => {
    const s = calm(1), site = siteOf(s, 'store'), n = s.npcs.find((x) => x.laundry?.site === site)!;
    s.laundry![s.d][site] = null;
    for (const x of s.npcs) if (x !== n) x.laundry = undefined;
    n.pos = { ...doorOf(n) }; n.path = []; n.laundry = { site, leg: 'drop', until: 0 };
    const legs: string[] = [];
    for (let i = 0; i < 1500 && legs[legs.length - 1] !== 'rest'; i++) {
      run(s, 0.5);
      const w = n.laundry!;
      if (legs[legs.length - 1] !== w.leg) legs.push(w.leg);
      // The bag is on them or on the floor, never both.
      expect(bagAt(s, s.d, site) === n.id).toBe(w.leg === 'wash' || w.leg === 'fetch');
      expect(carrying(n)).toBe(w.leg === 'drop' || w.leg === 'home');
    }
    expect(legs).toEqual(['drop', 'wash', 'fetch', 'home', 'rest']);
  });

  it('while one bag stands there the next loads go into a machine, and their owners get them back', () => {
    const s = calm(1), site = siteOf(s, 'store'), n = s.npcs.find((x) => x.laundry?.site === site)!;
    for (const x of s.npcs) if (x !== n) x.laundry = undefined;
    s.laundry![s.d][site] = NOBODY;
    n.laundry = { site, leg: 'drop', until: 0 }; n.pos = { ...laundryGoal(n)! }; n.path = []; run(s, 0.5);
    expect(n.laundry.leg).toBe('wash');
    expect(bagAt(s, s.d, site)).toBe(NOBODY);
    n.laundry.until = s.t; run(s, 1);
    expect(n.laundry.leg).toBe('home');
    expect(n.suspiciousUntil).toBeLessThanOrEqual(s.t);
    expect(bagAt(s, s.d, site)).toBe(NOBODY);
  });

  it('a bag given to a container goes through the flap: nothing is left in the street', () => {
    const s = calm(1), site = siteOf(s, 'container'), n = s.npcs.find((x) => x.laundry?.site === site)!;
    n.laundry = { site, leg: 'drop', until: 0 }; n.pos = { ...laundryGoal(n)! }; n.path = []; run(s, 0.5);
    expect(n.laundry.leg).toBe('rest');
    expect(bagAt(s, s.d, site)).toBeNull();
    collectLaundry(s);
    expect(bagAt(s, s.d, site)).toBeNull();
  });

  it('you can take the bag for a sure new outfit; then none stands there until somebody leaves one', () => {
    const s = calm(2), q = bagSpots(s)[0], thing = { kind: 'spot' as const, spot: 'bags', p: q.bag, ref: { spot: 'bags', p: q.bag } };
    for (const n of s.npcs) n.laundry = undefined;
    s.runner.pos = { ...q.stand };
    expect(markOf(s, thing)?.step.id).toBe('take');
    // From the room itself it comes before the dryers, which may be empty.
    s.runner.needs.thirst = 90;
    const room = { kind: 'spot' as const, spot: 'laundry', p: centre(q.cell) };
    expect(markOf(s, room)?.step.id).toBe('take');
    queue(s, { kind: 'spot', at: q.bag, spot: 'bags', verb: 'take' }); run(s, 12);
    expect(s.runner.look).not.toBe('hacker');
    expect(bagHere(s, q.bag)).toBeNull();
    expect(markOf(s, thing)).toBeNull();
    collectLaundry(s);
    expect(bagHere(s, q.bag)?.owner).toBe(NOBODY);
  });

  it('somebody whose laundry you took comes back for it and is wary', () => {
    const s = calm(1), site = siteOf(s, 'store'), n = s.npcs.find((x) => x.laundry?.site === site)!, q = dropOffs(CITY[s.d])[site];
    for (const x of s.npcs) if (x !== n) x.laundry = undefined;
    s.laundry![s.d][site] = n.id;
    n.laundry = { site, leg: 'wash', until: s.t + 30, out: true }; n.pos = { ...q.stand };
    s.runner.pos = { ...q.stand };
    queue(s, { kind: 'spot', at: q.bag, spot: 'bags', verb: 'take' }); run(s, 10);
    expect(bagAt(s, s.d, site)).toBeNull();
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
