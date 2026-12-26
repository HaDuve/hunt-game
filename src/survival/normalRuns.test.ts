import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when rooms got opening hours, pieces and staff (decision 218):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 1232, 1016984238, 174, 216, 0, 5],
  [2, 1, 'caught', 1629, 1370326221, 111, 79, 0, 4],
  [3, 1, 'timeout', 2640, 2583379553, 95, 112, 3, 10],
  [4, 1, 'timeout', 2640, 454836656, 102, 31, 1, 8],
  [5, 1, 'timeout', 2640, 2301555070, 160, 134, 1, 9],
  [6, 1, 'caught', 818, 1585793422, 152, 100, 0, 2],
  [7, 4, 'caught', 1974, 2693693260, 26, 97, 0, 4],
  [11, 4, 'caught', 573, 2413698191, 40, 188, 0, 1],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
