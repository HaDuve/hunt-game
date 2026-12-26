import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when rooms got opening hours, pieces and staff (decision 216):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 680, 1416698726, 117, 134, 0, 2],
  [2, 1, 'timeout', 2640, 2568226952, 53, 33, 0, 6],
  [3, 1, 'caught', 634, 2966440056, 160, 206, 0, 1],
  [4, 1, 'timeout', 2640, 1639414199, 36, 126, 1, 5],
  [5, 1, 'caught', 1579, 1682455909, 118, 87, 1, 5],
  [6, 1, 'timeout', 2640, 4204638381, 56, 218, 1, 7],
  [7, 4, 'caught', 640, 1319121538, 98, 206, 0, 2],
  [11, 4, 'caught', 725, 2695522676, 160, 164, 0, 1],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
