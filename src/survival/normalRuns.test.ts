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
// when hunters began to wait where your last pings point (298, seeds 2, 3, 5, 6 and 7), and when hunters who see you sprint or change clothes got suspicious (313, seeds 3 and 4), and when
// hunters began to sprint in three ways (316, every seed), and when hunters began to see twice as far (319, every seed but 1),
// and when they got a cone of view with three zones and a table of how odd each act is (320, every seed),
// and when two close pings sent those same hunters through the hiding places between them (318 and 320 together, seed 4),
// and when hunters began to see 25% less far (325, every seed but 2),
// and when nine districts got a clothes shop and all of them washing lines, which the bot uses (331, every seed),
// and when a step in height ended a roof, which moved ladders and cables (330, every seed),
// and when you could explain yourself to a local, which the bot does (335, seeds 3, 4, 5 and 7),
// and when a friend could send you for a bag, which the bot fetches (337, seeds 1, 2, 3 and 6),
// and when hunters began to take turns on ladders and to reach you on them (336, seeds 1 and 3),
// and when a friend could have a drone after them instead of a bag, which the bot shakes off (338, seeds 1, 2 and 6):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'timeout', 2640, 3147943227, 131, 15, 0, 7],
  [2, 1, 'caught', 1675, 2510360670, 120, 40, 0, 5],
  [3, 1, 'caught', 2148, 904254446, 104, 126, 1, 6],
  [4, 1, 'caught', 1126, 1683370614, 52, 39, 0, 4],
  [5, 1, 'caught', 1446, 1581547918, 92, 8, 0, 4],
  [6, 1, 'caught', 1423, 1499123325, 152, 82, 0, 5],
  [7, 4, 'timeout', 6960, 2970357536, 105, 48, 2, 9],
  [11, 4, 'caught', 614, 1101238254, 51, 232, 0, 1],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
