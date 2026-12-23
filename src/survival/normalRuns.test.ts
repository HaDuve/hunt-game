import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when acting your part joined it (decision 208):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 2035, 3054611536, 95, 105, 1, 6],
  [2, 1, 'timeout', 2640, 3151274025, 111, 67, 0, 6],
  [3, 1, 'timeout', 2640, 1436683510, 90, 163, 2, 5],
  [4, 1, 'timeout', 2640, 1849721187, 80, 153, 1, 5],
  [5, 1, 'caught', 684, 1503368827, 21, 224, 0, 1],
  [6, 1, 'caught', 2523, 655151255, 152, 105, 0, 5],
  [7, 4, 'caught', 1357, 1539420917, 159, 104, 0, 4],
  [11, 4, 'caught', 739, 1521852230, 92, 102, 0, 2],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
