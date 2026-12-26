import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when laundry got its routine (decision 216):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'timeout', 2640, 1644574405, 146, 175, 2, 8],
  [2, 1, 'caught', 1807, 3842218710, 148, 32, 1, 5],
  [3, 1, 'timeout', 2640, 595455558, 79, 202, 2, 9],
  [4, 1, 'caught', 985, 2729158666, 105, 95, 0, 3],
  [5, 1, 'timeout', 2640, 2317622376, 117, 137, 2, 8],
  [6, 1, 'caught', 705, 3350087241, 47, 103, 0, 2],
  [7, 4, 'caught', 1182, 3891007312, 39, 84, 0, 3],
  [11, 4, 'caught', 733, 2150357103, 32, 200, 0, 3],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
