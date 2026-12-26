import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when rooms got opening hours, pieces, staff and furnished front areas (decision 223) and phone booths were used from their door (233), on top of rarer favours and acts that cost hearts (219, 222), and again when everyone got 10% faster (234):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 638, 2733404166, 36, 62, 0, 1],
  [2, 1, 'timeout', 2640, 3562810316, 116, 116, 0, 6],
  [3, 1, 'caught', 1563, 374241473, 70, 33, 1, 7],
  [4, 1, 'caught', 2007, 3528259615, 134, 214, 1, 6],
  [5, 1, 'caught', 1675, 1919737300, 23, 23, 0, 7],
  [6, 1, 'timeout', 2640, 297563770, 63, 193, 0, 7],
  [7, 4, 'caught', 5174, 885443026, 104, 118, 1, 13],
  [11, 4, 'caught', 1282, 3484631234, 19, 133, 0, 3],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
