import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when every thing got its one flow (decision 209):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 1482, 3720997909, 70, 36, 1, 6],
  [2, 1, 'caught', 664, 2071263297, 91, 91, 0, 1],
  [3, 1, 'caught', 665, 3207052244, 131, 123, 0, 2],
  [4, 1, 'caught', 1021, 2093077493, 100, 200, 0, 4],
  [5, 1, 'caught', 1913, 817584351, 113, 104, 1, 4],
  [6, 1, 'caught', 591, 3037957556, 71, 52, 0, 1],
  [7, 4, 'caught', 799, 2800676166, 126, 218, 0, 2],
  [11, 4, 'caught', 2654, 3414615122, 96, 209, 1, 7],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
