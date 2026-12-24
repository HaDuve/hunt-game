import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when climbing got slow and hunters began to sprint (decision 210):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 1680, 4288892382, 69, 15, 1, 6],
  [2, 1, 'caught', 664, 2071263297, 91, 91, 0, 1],
  [3, 1, 'caught', 1043, 829406152, 157, 97, 0, 5],
  [4, 1, 'caught', 888, 179087086, 162, 214, 0, 3],
  [5, 1, 'timeout', 2640, 173012172, 40, 89, 2, 8],
  [6, 1, 'caught', 2616, 2421861165, 160, 89, 1, 6],
  [7, 4, 'caught', 668, 1311545238, 86, 137, 0, 2],
  [11, 4, 'caught', 2507, 3640989416, 15, 101, 0, 6],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
