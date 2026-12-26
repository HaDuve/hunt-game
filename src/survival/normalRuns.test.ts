import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when favours got rarer and odd acts and crimes cost hearts (decisions 219, 222):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'timeout', 2640, 2517022263, 92.75, 7.975000000000072, 1, 7],
  [2, 1, 'timeout', 2640, 4224036480, 36, 91, 0, 5],
  [3, 1, 'caught', 1884, 3382808529, 49, 29, 0, 6],
  [4, 1, 'timeout', 2640, 2680956748, 77, 111, 3, 8],
  [5, 1, 'caught', 837, 1807922212, 69, 233, 0, 3],
  [6, 1, 'caught', 1077, 3402206635, 145, 111, 0, 4],
  [7, 4, 'caught', 1240, 1276994535, 104, 131, 0, 3],
  [11, 4, 'caught', 1116, 1627005724, 21, 114, 0, 4],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
