import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change when the street test does (decision 207). These bot runs were recorded on main at
// eff3eb7, before the street test existed: same seed, same end, down to the dice. A change to the normal game's rules
// is expected to change them; record them again then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 1469, 4161009988, 127, 46, 2, 8],
  [2, 1, 'timeout', 2640, 2158520073, 65, 58, 1, 7],
  [3, 1, 'caught', 2551, 1053036328, 92, 151, 2, 7],
  [4, 1, 'timeout', 2640, 2763381342, 45, 40, 1, 8],
  [5, 1, 'caught', 2266, 1700939306, 52, 234, 1, 4],
  [6, 1, 'caught', 2501, 169681376, 85, 101, 1, 6],
  [7, 4, 'caught', 5724, 722095223, 51, 39, 1, 10],
  [11, 4, 'caught', 607, 126967699, 112, 232, 0, 2],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
