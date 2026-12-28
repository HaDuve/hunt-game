import { describe, expect, it } from 'vitest';
import { AREA_RAYS, watchRays } from './watchArea';
import { grid, hunterSight, huntersHere, newSim, seesHunter, tick, watchOf } from './sim';
import { ODD } from './odd';
import { HUNTER_VIEW, VIEW, dist, type Pos } from './world';

/** A street tile with a clear line to another one `from`..`to` tiles away. */
function clearLine(s: ReturnType<typeof newSim>, from: number, to: number): [Pos, Pos] {
  const g = grid(s), open = g.FLOOR.filter((p) => g.cellAt(p) === '.');
  for (let i = 0; i < open.length; i += 37) for (let j = 0; j < open.length; j += 11) { const d = dist(open[i], open[j]); if (d >= from && d <= to && g.lineOfSight(open[i], open[j])) return [open[i], open[j]]; }
  throw new Error('no such street');
}
/** One hunter at `h` watching you at `r`, you in hacker gear at noon. */
function facing(seed: number, from: number, to: number) {
  const s = newSim(seed), [r, h] = clearLine(s, from, to), one = huntersHere(s)[0];
  for (const x of s.hunters) if (x !== one) x.district = (s.d + 1) % 4;
  s.runner.pos = { ...r }; s.runner.look = 'hacker'; s.t = 12 * 60;
  Object.assign(one, { pos: { ...h }, path: [], mode: 'patrol', suspicion: 0, blindUntil: 0, climb: undefined });
  return { s, one };
}

describe('how far hunters see (decision 319)', () => {
  it('is half again as far as you see the street', () => {
    const s = newSim(3);
    expect(HUNTER_VIEW).toBe(1.5 * VIEW);
    expect(hunterSight(s)).toBe(HUNTER_VIEW);
  });
  it('one between the old range and the new one notices hacker gear, and you see them too', () => {
    const { s, one } = facing(3, VIEW + 4, HUNTER_VIEW - 4);
    expect(seesHunter(s, one)).toBe(true);
    tick(s, 0.25);
    expect(one.suspicion).toBeGreaterThan(0);
  });
  it('one past the new range does not', () => {
    const { s, one } = facing(3, HUNTER_VIEW + 6, HUNTER_VIEW + 40);
    expect(seesHunter(s, one)).toBe(false);
    tick(s, 0.25);
    expect(one.suspicion).toBe(0);
  });
});

describe('the ground a hunter watches', () => {
  it('ends where the rules stop seeing: open to a tile inside it, shut to one behind its edge', () => {
    let inside = 0, wrong = 0, shut = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const s = newSim(seed), g = grid(s), open = g.FLOOR.filter((p) => g.cellAt(p) === '.');
      for (let i = 0; i < open.length; i += Math.ceil(open.length / 12)) {
        const p = open[i], rays = watchRays(g, p, HUNTER_VIEW);
        for (const q of open.filter((_, k) => k % 61 === 0)) {
          const d = dist(p, q); if (d < 2 || d > HUNTER_VIEW) continue;
          const a = Math.atan2(q.y - p.y, q.x - p.x), end = rays[Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * AREA_RAYS) % AREA_RAYS];
          // Within a slice of an edge the drawing may round the other way.
          if (d < end - 3) { inside++; if (!g.lineOfSight(p, q)) wrong++; } else if (d > end + 3) { shut++; if (g.lineOfSight(p, q)) wrong++; }
        }
      }
    }
    expect(inside).toBeGreaterThan(200); expect(shut).toBeGreaterThan(200);
    expect(wrong / (inside + shut)).toBeLessThan(0.03);
  });
  it('from up on a roof no wall cuts it', () => {
    const s = newSim(1);
    expect([...watchRays(grid(s), s.runner.pos, 50, true)].every((d) => d === 50)).toBe(true);
  });
  it('has three zones, one inside the other: hacker gear is odd in all, a disguise only near', () => {
    const { s, one } = facing(3, 20, 30), gear = watchOf(s, one)!;
    expect(gear.zones[0]).toBeLessThan(gear.zones[1]); expect(gear.zones[1]).toBeLessThan(gear.zones[2]);
    expect(gear.zones[2]).toBe(HUNTER_VIEW);
    expect(gear.odds).toEqual(ODD.gear.rate);
    s.runner.look = 'worker'; s.runner.oocUntil = 0;
    const plain = watchOf(s, one)!;
    expect(plain.zones[2]).toBe(HUNTER_VIEW);
    expect(plain.odds[0]).toBeGreaterThan(0); expect(plain.odds.slice(1)).toEqual([0, 0]);
  });
  it('is gone while they watch nobody', () => {
    const { s, one } = facing(3, 20, 30);
    one.blindUntil = s.t + 5;
    expect(watchOf(s, one)).toBeNull();
  });
});
