import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when rooms got opening hours, pieces, staff and furnished front areas (decision 218):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 696, 1334274132, 154, 89, 0, 2],
  [2, 1, 'timeout', 2640, 1324868421, 105, 203, 1, 7],
  [3, 1, 'caught', 1409, 4285561587, 72, 176, 1, 5],
  [4, 1, 'timeout', 2640, 854551144, 23, 168, 2, 7],
  [5, 1, 'caught', 1135, 859711354, 104, 159, 0, 4],
  [6, 1, 'caught', 2235, 3167341335, 21, 133, 0, 7],
  [7, 4, 'caught', 5067, 1150613526, 47, 213, 1, 9],
  [11, 4, 'caught', 700, 1710345024, 149, 118, 0, 2],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
