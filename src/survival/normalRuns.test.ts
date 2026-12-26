import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when rooms got opening hours, pieces, staff and furnished front areas (decision 223) and phone booths were used from their door (231), on top of rarer favours and acts that cost hearts (219, 222):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 696, 1334274132, 154, 89, 0, 2],
  [2, 1, 'caught', 1075, 585463166, 143, 98, 0, 3],
  [3, 1, 'timeout', 2640, 1960034889, 111, 151, 2, 8],
  [4, 1, 'timeout', 2640, 990009838, 111, 139, 1, 5],
  [5, 1, 'caught', 1136, 859711354, 102, 159, 0, 4],
  [6, 1, 'caught', 1651, 2581878171, 35, 109, 0, 5],
  [7, 4, 'caught', 1123, 3699183721, 97, 92, 0, 3],
  [11, 4, 'caught', 700, 1710345024, 149, 118, 0, 2],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
