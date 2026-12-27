import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when rooms got opening hours, pieces, staff and furnished front areas (decision 223) and phone booths were used from their door (233), on top of rarer favours and acts that cost hearts (219, 222), and again when everyone got 10% faster (235) and when
// rooms got guests, staff who stay in them and furniture you walk around (246), and once more (run 3) when rumours could be about the backdoor (271):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'timeout', 2640, 3969186397, 35, 156, 2, 9],
  [2, 1, 'caught', 1618, 2950372749, 25, 43, 0, 6],
  [3, 1, 'timeout', 2640, 2964610644, 59, 27, 1, 7],
  [4, 1, 'timeout', 2640, 313631074, 147, 129, 2, 8],
  [5, 1, 'caught', 1303, 2427936079, 99, 30, 1, 6],
  [6, 1, 'timeout', 2640, 975771946, 90, 75, 0, 7],
  [7, 4, 'caught', 1720, 1197900738, 174, 223, 1, 7],
  [11, 4, 'caught', 2472, 2559149276, 138, 203, 0, 5],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
