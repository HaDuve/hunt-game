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
// and when the hunters got an HQ to start from, a car, prisoners to bring in and breaks to take (338, every seed),
// and when a friend could have a drone after them instead of a bag, which the bot shakes off (340),
// and when things began to be used from the side you come to (343, every seed but 2 and 7),
// and when a speedhunt began to start with its first ping and to leave the roads open (348, every seed that lives to see one),
// and when a chase began to go on in the next district, for you and for the other hackers (349, every seed but 2 and 7),
// and when running and climbing in good clothes began to take hunters a moment (352, seeds 3 and 5),
// and when hunters between two close pings began to look at everyone there (359, seeds 1, 4, 6 and 11),
// and when a run got two days, one speedhunt a day and Dragnet on its second day (360, seeds 3, 6 and 11),
// and when every van bay got one van that stands there all day (361, seeds 3, 4, 5, 6 and 11),
// and when everybody got a front door of their own and nobody appeared out of thin air any more (368, every seed),
// and when getting on the metro began to take no time and to keep your cover (369, seed 6, the one that rides it),
// and when hunters with a reason began to go into places and look (370, every seed but 3, 4):
// same seed, same end, down to the dice. A change to the normal game's rules is expected to change them; record them again
// then, and say so in the pull request.
const RECORDED: [seed: number, days: number, result: string, t: number, rng: number, x: number, y: number, shards: number, level: number][] = [
  [1, 1, 'timeout', 2640, 1279410620, 71, 21, 0, 6],
  [2, 1, 'timeout', 2640, 1069103633, 40, 120, 0, 6],
  [3, 1, 'timeout', 2640, 1227291228, 43, 172, 2, 8],
  [4, 1, 'caught', 1219, 3338265436, 169, 25, 0, 4],
  [5, 1, 'timeout', 2640, 1493963115, 29, 125, 0, 6],
  [6, 1, 'timeout', 2640, 1283656128, 29, 189, 0, 4],
  [7, 4, 'caught', 3002, 3077340442, 113, 87, 0, 5],
  [11, 4, 'caught', 1850, 821829860, 124, 168, 0, 4],
];

describe('normal runs', () => {
  it.each(RECORDED)('seed %i over %i days ends as recorded', (seed, days, result, t, rng, x, y, shards, level) => {
    let s!: SimState;
    const run = playRun(seed, days, (now) => { s = now; });
    expect([run.result, Math.round(s.t), s.rng, s.runner.pos.x, s.runner.pos.y, s.runner.clues, s.rpg!.level]).toEqual([result, t, rng, x, y, shards, level]);
  }, 30000);
});
