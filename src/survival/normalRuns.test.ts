import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when favours got rarer and hostile people stayed hostile longer (decision 219):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 722, 224544883, 104, 38, 0, 2],
  [2, 1, 'timeout', 2640, 2808839140, 95, 8, 1, 5],
  [3, 1, 'caught', 1179, 3070678844, 57, 18, 0, 4],
  [4, 1, 'timeout', 2640, 2775203145, 106, 176, 1, 8],
  [5, 1, 'caught', 1246, 2047619694, 29, 117, 0, 5],
  [6, 1, 'timeout', 2640, 3603107911, 125, 200, 1, 7],
  [7, 4, 'caught', 668, 1311545238, 86, 137, 0, 2],
  [11, 4, 'caught', 2744, 4121299086, 154, 121, 0, 7],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
