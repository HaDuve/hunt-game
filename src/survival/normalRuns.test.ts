import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import type { SimState } from './sim';

// The normal game must not change by accident. These bot runs were recorded when rooms got opening hours, pieces, staff and furnished front areas (decision 223) and phone booths were used from their door (233), on top of rarer favours and acts that cost hearts (219, 222), and again when everyone got 10% faster (235) and when
// rooms got guests, staff who stay in them and furniture you walk around (246), when hacks got an upload (272), and when a
// lift's car came to stand one or two blocks away (273, seeds 1 and 4), and
// when the metro became a ring whose legs always take their 12 minutes (278, seeds 1, 2 and 7, the ones that ride it), and when
// rumours could be about the backdoor (284, seeds 3, 4 and 7), and when the boss could call a speedhunt (288, every seed that
// lives to see one; with none called they still end as before), and when ticket.exe joined the hacks (291, seed 7), and when you began
// to walk right up to a thing before you use it, and seats, terraces and metro rails became solid where they stand (297, every seed), and
// when hunters began to wait where your last pings point (298, seeds 2, 3, 5, 6 and 7), and when hunters who see you sprint or change clothes got suspicious (313, seeds 3 and 4):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'caught', 650, 270002683, 31, 23, 0, 3],
  [2, 1, 'timeout', 2640, 2637328358, 174, 84, 1, 7],
  [3, 1, 'timeout', 2640, 4100399590, 84, 66, 0, 8],
  [4, 1, 'timeout', 2640, 4179493388, 104.30000000000001, 108.75, 1, 7],
  [5, 1, 'timeout', 2640, 3780693607, 37, 115, 0, 7],
  [6, 1, 'caught', 1778, 502123870, 49, 18, 0, 4],
  [7, 4, 'caught', 2064, 735159759, 63, 28, 0, 4],
  [11, 4, 'caught', 644, 1285485545, 143, 103, 0, 2],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
