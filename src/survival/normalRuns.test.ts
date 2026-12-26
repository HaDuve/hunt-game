import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when crimes began to bring hunters (decision 221):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'timeout', 2640, 941221238, 95, 239, 1, 7],
  [2, 1, 'timeout', 2640, 452420563, 148, 156, 0, 3],
  [3, 1, 'caught', 936, 1465487325, 94, 16, 0, 3],
  [4, 1, 'caught', 780, 3150687348, 168, 163, 1, 4],
  [5, 1, 'caught', 837, 1807922212, 69, 233, 0, 3],
  [6, 1, 'caught', 1077, 3402206635, 145, 111, 0, 4],
  [7, 4, 'caught', 1240, 3740396018, 104, 131, 0, 3],
  [11, 4, 'caught', 1116, 1627005724, 21, 114, 0, 4],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
