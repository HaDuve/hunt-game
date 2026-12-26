import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when rooms got opening hours, pieces and staff (decision 218):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 680, 1416698726, 117, 134, 0, 2],
  [2, 1, 'caught', 1537, 561819560, 41, 230, 0, 3],
  [3, 1, 'caught', 634, 2966440056, 160, 206, 0, 1],
  [4, 1, 'timeout', 2640, 608778747, 92, 116, 2, 7],
  [5, 1, 'timeout', 2640, 559990151, 104, 42, 1, 4],
  [6, 1, 'caught', 1358, 2814914059, 105, 18, 0, 4],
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
