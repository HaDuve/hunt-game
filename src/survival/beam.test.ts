import { describe, expect, it } from 'vitest';
import { beamFan, skyAt } from './render';
import { actingPose } from './figure';
import { FX } from './pose';
import { NIGHT, grid, newSim } from './sim';

describe('a flashlight beam (chase audit, problem 15)', () => {
  it('ends at the wall it hits, never behind it', () => {
    let cut = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = newSim(seed), g = grid(s), h = s.hunters[0];
      h.district = s.d; h.pos = g.nearestWalkable({ x: s.runner.pos.x + 6, y: s.runner.pos.y + 2 }); h.climb = undefined;
      for (let a = 0; a < 6.2; a += 0.7) {
        h.heading = a;
        const [lamp, ...arc] = beamFan(s, h);
        for (const p of arc) {
          const far = Math.hypot(p.x - lamp.x, p.y - lamp.y);
          expect(far).toBeLessThanOrEqual(NIGHT.beam.reach + 0.25);
          if (far < NIGHT.beam.reach) cut++;
          // Half a tile before its end the ray is still in the open.
          const k = Math.max(0, far - 0.5) / far, q = { x: Math.floor(h.pos.x + (p.x - lamp.x) * k), y: Math.floor(h.pos.y + (p.y - lamp.y) * k) };
          if (far > 1.5) expect(g.blocksSight(q)).toBe(false);
        }
      }
    }
    expect(cut).toBeGreaterThan(50);
  });
  it('from inside a dumpster it stops where your view does (decision 318)', () => {
    const s = newSim(1), g = grid(s), h = s.hunters[0];
    h.district = s.d; h.pos = g.nearestWalkable({ x: s.runner.pos.x + 6, y: s.runner.pos.y + 2 }); h.climb = undefined;
    let longest = 0, cut = 0;
    for (let a = 0; a < 6.2; a += 0.7) {
      h.heading = a;
      const reach = (fan: { x: number; y: number }[]) => Math.max(...fan.map((p) => Math.hypot(p.x - fan[0].x, p.y - fan[0].y)));
      longest = Math.max(longest, reach(beamFan(s, h)));
      cut = Math.max(cut, reach(beamFan(s, h, (p) => Math.hypot(p.x - h.pos.x, p.y - h.pos.y) < 4.5)));
    }
    expect(longest).toBeGreaterThan(6);
    expect(cut).toBeLessThan(5.1);
  });
});

describe('signs and the corner plates of a wide screen', () => {
  const v = { w: 1440, top: 8, plates: { w: 420, h: 128 } };
  it('go under a plate, and use the free sky between the plates', () => {
    expect(skyAt(v, 700)).toBe(8);
    expect(skyAt(v, 100)).toBe(128);
    expect(skyAt(v, 1025)).toBe(128);
    expect(skyAt({ ...v, plates: null }, 100)).toBe(8);
  });
});

describe('the hunter who spots you (chase audit, problem 5)', () => {
  it('raises an arm at you', () => {
    const a = { x: 0, y: 0, phase: 0, face: 1, moving: 0 };
    actingPose('h1', 'point', a, 1000);
    const P = actingPose('h1', 'point', a, 1600);
    expect(P).not.toBeNull();
    expect(P![FX]).toBeGreaterThan(4); // the hand is out in front
  });
});
