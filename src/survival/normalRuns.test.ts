import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when rooms got opening hours, pieces, staff and furnished front areas (decision 223) and phone booths were used from their door (233), on top of rarer favours and acts that cost hearts (219, 222), and again when everyone got 10% faster (235) and when
// rooms got guests, staff who stay in them and furniture you walk around (indoor audit, 244):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'timeout', 2640, 2547327463, 143, 128, 2, 8],
  [2, 1, 'caught', 1618, 2950372749, 25, 43, 0, 6],
  [3, 1, 'timeout', 2640, 3194315735, 26, 213, 2, 9],
  [4, 1, 'timeout', 2640, 313631074, 147, 129, 2, 8],
  [5, 1, 'caught', 1301, 3638573319, 111, 63, 1, 6],
  [6, 1, 'caught', 2424, 2543996671, 142, 171, 0, 7],
  [7, 4, 'caught', 2350, 1362749926, 88, 112, 1, 8],
  [11, 4, 'caught', 2472, 2559149276, 138, 203, 0, 5],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
