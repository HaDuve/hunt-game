import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when rooms got opening hours, pieces, staff and furnished front areas (decision 223) and phone booths were used from their door (233), on top of rarer favours and acts that cost hearts (219, 222), and again when everyone got 10% faster (235) and when
// rooms got guests, staff who stay in them and furniture you walk around (246), when hacks got an upload (272), and when a
// lift's car came to stand one or two blocks away (273, seeds 1 and 4), and
// when the metro became a ring whose legs always take their 12 minutes (278, seeds 1, 2 and 7, the ones that ride it), and when
// rumours could be about the backdoor (284, seeds 3, 4 and 7), and when the boss could call a speedhunt (288, every seed that
// lives to see one; with none called they still end as before), and when ticket.exe joined the hacks (291, seed 7), and
// when hunters began to wait where your last pings point (297, every seed but 5 and 6):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 1484, 2717336860, 156, 199, 1, 7],
  [2, 1, 'caught', 1474, 2916736752, 15, 132, 0, 3],
  [3, 1, 'caught', 1904, 189994182, 9, 61, 0, 4],
  [4, 1, 'timeout', 2640, 4293724567, 100, 196, 2, 9],
  [5, 1, 'timeout', 2640, 1212138630, 129, 114, 1, 6],
  [6, 1, 'caught', 614, 2868862865, 51, 37, 0, 1],
  [7, 4, 'caught', 3252, 402717265, 90, 98, 1, 9],
  [11, 4, 'caught', 3543, 253020681, 167, 232, 1, 8],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
