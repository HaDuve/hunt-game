import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when laundry got its routine (decision 216):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 2534, 52706074, 169, 196, 1, 7],
  [2, 1, 'caught', 1829, 3871609204, 73, 229, 0, 5],
  [3, 1, 'timeout', 2640, 846974843, 35, 113, 1, 7],
  [4, 1, 'caught', 2073, 4115552191, 36, 184, 1, 6],
  [5, 1, 'timeout', 2640, 2948543340, 51, 115, 1, 6],
  [6, 1, 'timeout', 2640, 2306715280, 66, 188, 2, 9],
  [7, 4, 'caught', 3327, 1290317723, 137, 136, 0, 7],
  [11, 4, 'caught', 1100, 1728828421, 135, 219, 0, 4],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
