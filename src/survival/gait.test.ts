// Nobody's feet slide (decision 235): the foot that is down stays put on the ground, whoever it belongs to and however fast they go.
import { beforeEach, describe, expect, it } from 'vitest';
import { HUNTER_KITS } from './cast';
import { posed, type Person } from './dollhouse/actors';
import { B, JOINT } from './dollhouse/people';
import { anims, animate } from './figure';
import { SOLE, dutyAt, footAt, strideAt } from './gait';
import type { Appearance } from './meta';
import { CHASE_RUN, MIN_PER_SEC, SPEED, SPRINT } from './sim';
import { SCALE } from './world';

const walk = SPEED.runner * MIN_PER_SEC, sprint = walk * SPRINT.speed;
beforeEach(() => anims.clear());

describe('strides', () => {
  it('get longer and quicker with speed; a walk keeps a foot down, a run flies', () => {
    for (const [v, run] of [[SPEED.npc * MIN_PER_SEC, 0], [walk, 0], [walk * CHASE_RUN, 1], [sprint, 1]]) {
      const d = strideAt(v, run), more = strideAt(v * 1.1, run);
      expect(more).toBeGreaterThanOrEqual(d); expect((v * 1.1) / more).toBeGreaterThan(v / d);
      if (run) expect(dutyAt(d, run)).toBeLessThan(0.5); else expect(dutyAt(d, run)).toBeGreaterThan(0.5);
    }
  });
  it('your sprint takes the 180 steps a minute of a runner', () => { expect((sprint / strideAt(sprint, 1)) * 120).toBeCloseTo(180, -1); });
  it('a foot moves without a jump all the way round', () => {
    for (const run of [0, 0.5, 1]) {
      let was = { ...footAt(0, 11, 0.4, run, { x: 0, y: 0, p: 0, air: 0 }) };
      for (let q = 0.01; q < Math.PI * 2 + 0.01; q += 0.01) { const f = { ...footAt(q, 11, 0.4, run, { x: 0, y: 0, p: 0, air: 0 }) }; expect(Math.hypot(f.x - was.x, f.y - was.y)).toBeLessThan(0.2); expect(Math.abs(f.p - was.p)).toBeLessThan(0.1); was = f; }
    }
  });
});

describe('feet on the ground', () => {
  const app = (kit = 0) => ({ skin: 1, hair: 1, len: 1, kit }) as unknown as Appearance;
  /** How far (tiles) the ball of a foot drifts, and how far it leaves the ground (tiles), while it is down. */
  function slide(who: Pick<Person, 'look' | 'seed' | 'o'>, v: number, running: boolean, dir = 0) {
    const dt = 1000 / 60, at = { x: 40, y: 40 }, set: Record<number, number[] | null> = {}; let drift = 0, off = 0, steps = 0;
    for (let i = 0; i < 260; i++) {
      at.x += (Math.cos(dir) * v * dt) / 1000; at.y += (Math.sin(dir) * v * dt) / 1000;
      const a = animate('w', at, dt, running); if (i < 120) continue;
      const { row } = posed({ ...who, x: a.x / SCALE, y: a.y / SCALE, a: { ...a }, o: who.o });
      for (const s of [-1, 1]) {
        const b = s < 0 ? B.footL : B.footR, d = dutyAt(a.stride!, a.run), u = ((((a.phase + (s < 0 ? Math.PI : 0)) / (Math.PI * 2) + (d - 1) / 2) % 1) + 1) % 1 / d;
        if (u >= 1 || u < 0.2) { set[s] = null; continue; } // in the air, or still rolling off the heel
        const q = [SOLE.ball, 0, s * JOINT.legZ], p = [0, 1, 2].map((r) => row[b * 12 + r * 4] * q[0] + row[b * 12 + r * 4 + 1] * q[1] + row[b * 12 + r * 4 + 2] * q[2] + row[b * 12 + r * 4 + 3]);
        const from = set[s]; if (!from) { set[s] = p; steps++; continue; }
        drift = Math.max(drift, Math.hypot(p[0] - from[0], p[2] - from[2]) * SCALE); off = Math.max(off, Math.abs(p[1]) * SCALE);
      }
    }
    expect(steps).toBeGreaterThan(4);
    return { drift, off };
  }
  const still = (r: { drift: number; off: number }) => { expect(r.drift).toBeLessThan(0.03); expect(r.off).toBeLessThan(0.03); };
  it('you: walking, sprinting, sprinting from a hunter, along either street, and in fast forward', () => {
    for (const [v, run] of [[walk, false], [sprint, true], [walk * CHASE_RUN, true], [sprint * CHASE_RUN, true], [walk * 3, false], [sprint * 3, true]] as const)
      for (const dir of [0, Math.PI / 2]) still(slide({ look: 'hacker', seed: 0.3, o: {} }, v, run, dir));
  });
  it('locals of every build', () => { for (let seed = 0.05; seed < 1; seed += 0.1) still(slide({ look: 'local', seed, o: { app: app() } }, SPEED.npc * MIN_PER_SEC, false)); });
  it('hunters of every build: on patrol, in a chase and sprinting', () => {
    HUNTER_KITS.forEach((_, kit) => { for (const [v, run] of [[SPEED.patrol, false], [SPEED.chase * CHASE_RUN, true], [SPEED.chase * CHASE_RUN * SPRINT.hunter, true]] as const) still(slide({ look: 'hunter', seed: 0.3, o: { app: app(kit) } }, v * MIN_PER_SEC, run)); });
  });
});
