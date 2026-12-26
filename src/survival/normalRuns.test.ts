import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when rooms got opening hours, pieces, staff and furnished front areas (decision 223) and phone booths were used from their door (233), on top of rarer favours and acts that cost hearts (219, 222), and again when everyone got 10% faster (235):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 601, 3876769412, 31, 27, 0, 1],
  [2, 1, 'timeout', 2640, 915161542, 172, 201, 0, 5],
  [3, 1, 'timeout', 2640, 3197646532, 53, 164, 3, 11],
  [4, 1, 'timeout', 2640, 4250096179, 63, 28, 1, 6],
  [5, 1, 'caught', 2013, 2288231882, 91, 150, 0, 8],
  [6, 1, 'timeout', 2640, 3818575108, 147, 197, 0, 6],
  [7, 4, 'caught', 2158, 2810668557, 10, 236, 0, 4],
  [11, 4, 'caught', 1282, 3484631234, 19, 133, 0, 3],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
