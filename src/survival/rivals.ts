// The other hackers (decisions 133, 151, 154, 174): where they are in the city, their pings and catches, and their bodies
// on your streets. Split out of sim.ts (architecture review #4); sim.ts re-exports the public names.
// Rivals roll their own dice (`rrand`, s.rivalRng), never the game's, so seeded runs replay the same.
// Cycles back to sim.ts are `import type` only.
import type { Hunter, SimState } from './sim';
import { GRAB_RANGE, HUNTERS_PER_DISTRICT, PING, dayOf, district, grid, huntOn, huntersHere, inChase, note, onDuty, roadsShut, roofs, step, toast, walk } from './simCore';
import { HOODS } from './meta';
import { plain } from './custom';
import { CITY, GATES, SUBWAY, Side, gateArrival, gateAt } from './city';
import { pocketEnd, wayIn } from './transit';
import { Pos, SCALE, centre, dist, eq } from './world';
import { ROOF, climbTime } from './roofs';
import { held, takeIn } from './corp';
import { rivalHeldUp, rivalRoom } from './onLadder';
import { t, N_, localize } from './i18n';
import { looksAt } from './night';

/** Other hackers (QA feedback): the corp's crime forecast said all four get arrested (story.ts), so it hunts all of them. Each is pinged
 *  on their own `every`-minute rhythm (staggered). In your district a rival ping pulls `hunters` patrolling hunter(s) to search
 *  it for `search` min. A ping ends in a catch `found` min later with chance (`catchBase` + `catchPerDay` per day after the
 *  first) × hunters in that district / HUNTERS_PER_DISTRICT (clamped to `crowd`). They wander every `move` min, and change
 *  district with chance `travel`. Each hacker still free delays your own
 *  pings by `split` min. */
export const RIVALS = { count: 3, split: 15, every: 240, hunters: 1, search: 30, found: 20, catchBase: 0.04, catchPerDay: 0.03, crowd: [0.5, 2] as const, move: 90, wander: 24, travel: 0.15 };
/** A speedhunt ping on another hacker (speedHunt.ts): the chance it gets them, × the same `crowd` as above. */
const SPEED_CATCH = 0.08;
/** Other hackers in the flesh (decision 154). In your district a hacker is a body on the street: the crew leaves the hideout
 *  together and scatters to the roads out, a pinged hacker bolts for a road out, one passing through walks in from a road
 *  and melts into the crowd. Bodies `run` faster than a hunter in a chase (1.375), so a chase is something you watch, not
 *  a catch; a hacker the dice already doomed runs at `doomed`, is cornered at the road out, and is grabbed in front of you. A patrolling hunter who sees
 *  a body within `notice` tiles takes off after it. A caught hacker stays `held` min, then is led off. `spread`: how far
 *  apart (tiles) the crew stands outside the door; `say`: min between their parting lines. A hacker pinged in a district next to yours runs your way with chance `flee`;
 *  a fleeing hacker picks the road out whose route passes closest to you (`past` per tile of miss), so you get to see it.
 *  After `lull` min with nobody on your streets, a patrol next door spots one of them and they run your way. */
/** What the other hackers and the hunters after them say on your streets (decision 154). Picks never roll the game's dice. */
export const CHATTER = localize({
  /** On GO, one each as the crew pulls apart. */
  part: ['Split!', "Don't look back.", 'See you outside.', 'Make them chase me.', 'Go, go!', "Don't call me. Ever.", 'Prove the forecast wrong!', 'Phones off. Now.', 'See you on the other side.'],
  /** Parting lines that tell you how to play: not in a plain run, which gives no hints. */
  partTips: ['Stay off the main roads.', 'Ditch the hoodie, first chance.', 'Ask for water. People share.'],
  partCrew: ['Like old times. Go!', 'Same plan. Split!', 'See you outside.', 'Same corners as last time?', 'They never learn. Go!', 'Try not to get caught this time.'],
  /** A hacker the ping just lit up, bolting with hunters after them. */
  pinged: ['This way, suits!', 'Catch me if you can!', 'Not today!', 'Keep up!', 'They pinged me!', 'Scanner found me. Gotta go!', "Can't catch what you can't keep up with!", "Don't believe the forecast!"],
  /** Flushed out of the next district by a patrol, running through yours. */
  flushed: ['Coming through!', 'Out of my way!', 'They found my hideout!', 'Two of them on me!', 'Run, run, run!', 'Not this one, not today!'],
  crew: ['Still got it!', 'Just like last time!', 'Keep up, suits!', 'Faster than last year!', 'You again? Bye!'],
  /** The moment a patrol sees one go past. */
  seen: ['Oh no.', 'Busted. Bye!', "Didn't see me!", 'Nope!', 'Gotta fly!', 'Not again!'],
  /** Hunters' radio. */
  radioChase: ['📻 Hoodie on the run!', '📻 Runner! On foot!', '📻 Got a hacker, pursuing!', '📻 Wrong face, still a hacker. After them!', '📻 One of the four, heading for the gate!', '📻 Pursuing. Somebody cut them off!'],
  radioCaught: ['📻 Got one. Find the others.', '📻 One down. The forecast was a bit early.', '📻 One of the four is in the van.', '📻 Caught one. The boss wants all of them.', '📻 Got a hacker. Keep looking for the rest.', '📻 One less to explain on the news.'],
});
/** A line from a pool by hash of the run, the clock and who: varied, and no dice spent. */
const vary = (s: SimState, k: number, xs: string[]) => xs[Math.abs(Math.imul((s.rng0 ^ Math.floor(s.t)) + k * 7919, 0x9e3779b1) >>> 7) % xs.length];
export const BODY = { run: 1.485, doomed: 0.99, walk: 0.99, notice: 22, held: 15, grace: 90, spread: 5, flee: 0.3, past: 0.8, lull: 600, say: 5 };
/** Never one of the player's ALIASES, a hunter's name (meta.ts) or one of the nine hackers (cast.ts): one name, one person. */
export const RIVAL_HANDLES = ['Byte', 'Wisp', 'Lumen', 'Dyno', 'Fennec', 'Corvid', 'Sparrow', 'Velvet'];
export type Rival = {
  id: number; name: string; d: number; at: Pos; next: number; moveAt: number;
  /** Their hoodie colour (index into HOODS): one each, never yours. Marks them on the street and in the crew's row under the map. */
  hood: number;
  /** New Game+ (decision 151): one of your old crew, in the hoodie they escaped in. */
  crew?: boolean;
  /** Their last ping (a ring on your street, never on the map: decision 328), when they will be caught (rolled at a ping), and when they were. */
  last: { d: number; at: Pos; r: number; t: number } | null; doomAt: number | null; caught: number | null;
  /** On the street in your district (decision 154), or null. */
  body?: RivalBody | null;
};
/** A hacker you can see: running for `to` (a district; -1 the metro; your own district: into the crowd) at `exit`.
 *  `hold`: still standing outside the hideout until the clock starts. `chaser`: the hunter on their heels.
 *  `caughtAt`: grabbed, being led off. */
export type RivalBody = { pos: Pos; path: Pos[]; progress: number; exit: Pos; to: number; speed: number; hold?: boolean; sayAt?: number; chaser: number | null; doomed?: boolean; caughtAt?: number; why: 'crew' | 'pinged' | 'passing';
  /** Up on the roofs (decision 174): 1 while up there, the legs of the rooftop route still to run, and the move under way. */
  z?: 0 | 1; roof?: RoofLeg[]; move?: RoofMove };
/** One leg of a hacker's rooftop route: walk to a tile (on the street or the roofs), or a move between them. */
export type RoofLeg = { walk: Pos; z: 0 | 1 } | Omit<RoofMove, 't0' | 'until'> & { dur: number };
export type RoofMove = { verb: 'climb' | 'ride' | 'descend'; from: Pos; to: Pos; h0: number; h1: number; t0: number; until: number; cable?: number };

/** The rivals' own dice: same generator as `rand`, separate state. */
function rrand(s: SimState): number {
  s.rivalRng = ((s.rivalRng ?? 0) + 0x6d2b79f5) >>> 0;
  let tm = s.rivalRng;
  tm = Math.imul(tm ^ (tm >>> 15), tm | 1);
  tm ^= tm + Math.imul(tm ^ (tm >>> 7), tm | 61);
  return ((tm ^ (tm >>> 14)) >>> 0) / 4294967296;
}
const rpick = <T>(s: SimState, a: readonly T[]) => a[Math.floor(rrand(s) * a.length)];
export function makeRivals(s: SimState) {
  s.rivalRng = (Math.imul(s.rng0, 31) + 7) >>> 0;
  const names = [...RIVAL_HANDLES];
  s.rivals = Array.from({ length: RIVALS.count }, (_, id) => {
    const handle = names.splice(Math.floor(rrand(s) * names.length), 1)[0];
    // New Game+: your old crew takes the first places (the dice still roll, so nothing else moves).
    const mate = s.setup.crew?.[id];
    const d = rpick(s, CITY.map((c) => c.id));
    // Staggered: their pings spread across the day, between yours.
    return { id, name: mate?.alias ?? handle, hood: mate?.hood ?? 0, ...(mate ? { crew: true } : {}), d, at: { ...rpick(s, CITY[d].streets) }, next: s.t + Math.round(RIVALS.every * (id + 1) / (RIVALS.count + 1)), moveAt: s.t + RIVALS.move * rrand(s), last: null, doomAt: null, caught: null };
  });
  colourRivals(s, 0);
  // The corp's scanners start out split across all of you.
  s.ping.next += RIVALS.split * RIVALS.count;
  gatherCrew(s);
}
/** The crew outside the hideout (decision 154): everyone on the street around you, each with a road out of their own,
 *  waiting for the clock to start (the first tick lets them go). */
function gatherCrew(s: SimState) {
  const g = grid(s), r = s.runner.pos, h = s.hideout;
  const f = h ? { x: Math.sign(h.out.x - h.door.x), y: Math.sign(h.out.y - h.door.y) } : { x: 0, y: 1 };
  const side = { x: -f.y, y: f.x }, k = BODY.spread;
  const spots = [{ x: side.x * k, y: side.y * k }, { x: -side.x * k, y: -side.y * k }, { x: f.x * k + side.x, y: f.y * k + side.y }];
  const exits = exitsOf(s);
  // Different roads out, sides first: a gate on each side before a second lane or the metro.
  // Tie-free (rank, then shuffled place), so every engine sorts it the same (like `shuffled`: runs replay alike everywhere).
  const order = rshuffle(s, exits).map((e, i) => ({ ...e, i })).sort((a, b) => a.rank - b.rank || a.i - b.i);
  const used = new Set<string>();
  rivalsLeft(s).forEach((x, i) => {
    const pos = g.nearestWalkable({ x: r.x + spots[i % spots.length].x, y: r.y + spots[i % spots.length].y });
    const e = order.find((o) => !used.has(o.key)) ?? order[i % order.length];
    if (!e) return;
    used.add(e.key);
    x.d = s.d; x.at = { ...pos };
    x.body = { pos, path: [], progress: 0, exit: e.far, to: e.to, speed: BODY.run, hold: true, chaser: null, why: 'crew' };
  });
}
/** Every way a hacker can leave your district on foot: each road out (into its pocket) and each metro entrance (to -1).
 *  `rank` 0 for a side's middle lane, 1 for its other lanes, 2 for the metro; `key` keeps a side to one hacker. */
export function exitsOf(s: SimState): { at: Pos; far: Pos; to: number; rank: number; key: string }[] {
  const d = district(s), g = d.grid, out: { at: Pos; far: Pos; to: number; rank: number; key: string }[] = [];
  for (const side of Object.keys(d.gates) as Side[]) {
    const to = d.gates[side];
    if (typeof to !== 'number') continue;
    // `far`: on down the pocket, past the sign, fading out at the map's edge (owner, Dec 2026).
    GATES[side].forEach((c, lane) => out.push({ at: g.nearestWalkable(centre(c)), far: pocketEnd(g, side, lane), to, rank: lane === 1 ? 0 : 1, key: side }));
  }
  g.spots('S').forEach((p, i) => { const at = g.nearestWalkable(p); out.push({ at, far: at, to: -1, rank: 2, key: `S${i}` }); });
  return out;
}
/** Distance from `p` to the segment a–b. */
const segDist = (p: Pos, a: Pos, b: Pos) => {
  const vx = b.x - a.x, vy = b.y - a.y, L = vx * vx + vy * vy || 1, k = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L));
  return Math.hypot(p.x - a.x - vx * k, p.y - a.y - vy * k);
};
const rshuffle = <T>(s: SimState, xs: readonly T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rrand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** With every road shut (a speedhunt), a hacker runs for some street well away from here and from whoever is after them. */
function farStreet(s: SimState, from: Pos, away: Pos | null): Pos {
  const pool = Array.from({ length: 8 }, () => rpick(s, district(s).streets)), score = (p: Pos) => Math.min(dist(p, from), 60) + (away ? dist(p, away) : 0);
  return pool.reduce((a, b) => (score(b) > score(a) ? b : a));
}
/** The roads just shut: every hacker on their way out of your district turns round into its streets. */
export function turnBack(s: SimState) {
  for (const x of s.rivals ?? []) {
    const b = x.body;
    if (!b || b.to === s.d || b.caughtAt !== undefined) continue;
    b.to = s.d; b.exit = farStreet(s, b.pos, null);
    if (!b.roof && !b.move) b.path = grid(s).path(b.pos, b.exit);
  }
  // Passers-by find another door to go in at.
  for (const w of s.walkers ?? []) if (w.kind === 'npc') { const home = rpick(s, s.npcs)?.home; if (home) { w.exit = grid(s).nearestWalkable(home); w.path = []; w.metro = false; w.home = true; } }
}
/** A hacker bolts for a road out of your district: the one furthest from whoever is after them. */
function bolt(s: SimState, x: Rival, from: Pos, away: Pos | null, why: RivalBody['why']) {
  // Never straight back out of the pocket they just ran in by.
  const g = grid(s), inBy = gateAt(s.d, from)?.side, all0 = exitsOf(s), all = all0.some((e) => e.key !== inBy) ? all0.filter((e) => e.key !== inBy) : all0;
  const roads = all.filter((e) => e.rank < 2), exits = roads.length ? roads : all;
  if (!exits.length) return null;
  // Away from the hunter, and past you if it can be: the route's closest pass to you counts against it (decision 154).
  if (roadsShut(s)) {
    const pos = g.nearestWalkable(from), exit = farStreet(s, pos, away);
    x.d = s.d; x.at = { ...pos };
    x.body = { pos, path: g.path(pos, exit), progress: 0, exit, to: s.d, speed: x.doomAt !== null ? BODY.doomed : BODY.run, chaser: null, why, doomed: x.doomAt !== null };
    return x.body;
  }
  const you = s.runner.pos, pass = (e: { at: Pos }) => segDist(you, from, e.at);
  const score = (e: { at: Pos }) => (away ? dist(e.at, away) - dist(e.at, from) * 0.6 : 0) - pass(e) * BODY.past + rrand(s) * 4;
  const e = exits.reduce((a, b) => (score(b) > score(a) ? b : a));
  const pos = g.nearestWalkable(from);
  x.d = s.d; x.at = { ...pos };
  // The doomed are cornered in the pocket, still in sight; the rest run on down it and fade out.
  const exit = x.doomAt !== null ? e.at : e.far;
  x.body = { pos, path: g.path(pos, exit), progress: 0, exit, to: e.to, speed: x.doomAt !== null ? BODY.doomed : BODY.run, chaser: null, why, doomed: x.doomAt !== null };
  return x.body;
}
/** A hacker leaving your district for `to` on foot: a walk to that road's middle lane, past you if you're in the way. */
function leaveOnFoot(s: SimState, x: Rival, to: number) {
  const g = grid(s), d = district(s), side = (Object.keys(d.gates) as Side[]).find((k) => d.gates[k] === to);
  if (!side) { x.d = to; x.at = { ...rpick(s, CITY[to].streets) }; return; }
  const exit = pocketEnd(g, side, 1), pos = g.nearestWalkable(x.at);
  x.body = { pos, path: g.path(pos, exit), progress: 0, exit, to, speed: BODY.walk, chaser: null, why: 'passing' };
  maybeRoofs(s, x);
}
/** A hacker passing through: in by the road from `from`, then into the crowd on some street. */
function passThrough(s: SimState, x: Rival, from: number) {
  const g = grid(s), pos = inFrom(s, from), to = rpick(s, district(s).streets);
  x.body = { pos, path: g.path(pos, to), progress: 0, exit: to, to: s.d, speed: BODY.walk, chaser: null, why: 'passing' };
}
/** Where a hacker coming in from `from` first shows: fading in at the far end of the pocket on that road (owner, Dec 2026). */
const inFrom = (s: SimState, from: number) => wayIn(s.d, from) ?? gateArrival(s.d, from);
/** Where a hacker who left by `to` turns up: the road in from here, a metro station, or (no metro) any street. */
function landRival(s: SimState, x: Rival, to: number) {
  if (to >= 0 && to !== s.d) { x.d = to; x.at = gateArrival(to, s.d); return; }
  const others = (SUBWAY.length > 1 ? SUBWAY : CITY.map((c) => c.id)).filter((d) => d !== s.d);
  x.d = others.length ? rpick(s, others) : s.d;
  const st = CITY[x.d].grid.spots('S');
  x.at = st.length ? CITY[x.d].grid.nearestWalkable(rpick(s, st)) : { ...rpick(s, CITY[x.d].streets) };
}
/** Bodies leave with you: a trip settles every hacker you can see where they were heading. */
function settleBodies(s: SimState) {
  for (const x of s.rivals ?? []) {
    const b = x.body;
    if (!b) continue;
    x.body = null;
    if (b.caughtAt !== undefined || x.caught !== null) continue;
    if (b.to === s.d) x.at = { ...b.exit }; else landRival(s, x, b.to);
  }
  for (const h of s.hunters) h.prey = undefined;
}
/** A hacker grabbed (decision 133), and if it happened in front of you, the hunter's radio tells you it was a fake. */
function catchRival(s: SimState, x: Rival, by?: Hunter) {
  x.caught = s.t; x.doomAt = null;
  const left = rivalsLeft(s).length, where = CITY[x.d];
  const rest = left ? t('{0} other hacker{1} still out there.', left, left === 1 ? '' : 's') : t('You are the last hacker they are hunting.');
  note(s, 'rival', t('{0} was caught in {1}', x.name, where.name), { d: x.d });
  toast(s, t('🚨 {0} was caught in {1} {2}. {3}', x.name, where.icon, where.name, rest), by?.pos, by ? { kind: 'hunter', id: by.id } : undefined, by ? rline(s, CHATTER.radioCaught) : undefined);
  if (x.body && x.d === s.d && by) {
    x.body.caughtAt = s.t; x.body.path = []; x.body.chaser = by.id;
    by.prey = undefined; by.mode = 'investigate'; by.target = { ...by.pos }; by.path = []; by.giveUpAt = s.t + BODY.held; by.repathAt = s.t + BODY.held; by.lead = N_('another hacker\'s ping');
  } else if (x.body) x.body = null;
  // Off to the cells at the HQ (corp.ts).
  takeIn(s, x.id, x.body ? by : undefined);
}
const rline = (s: SimState, xs: string[]) => xs[Math.floor(rrand(s) * xs.length)];
/** Bodies on your streets (decision 154): they run their route, hunters who see one give chase, the doomed get grabbed. */
/** `after`: a hunter on their heels goes with them into the next district (follow.ts). */
export function runBodies(s: SimState, dt: number, after?: (h: Hunter, prey: number, to: number) => void) {
  const g = grid(s), hs = huntersHere(s);
  for (const x of s.rivals ?? []) {
    const b = x.body;
    if (!b) continue;
    s.bodyAt = s.t;
    if (x.d !== s.d) { x.body = null; continue; }
    if (b.caughtAt !== undefined) { if (s.t - b.caughtAt >= BODY.held && !held(s, x.id)) x.body = null; continue; }
    if (b.hold) {
      // The clock starts: off they go, each with a word of their own.
      // One after another as they pull apart, not all at once over one huddle.
      b.hold = false; b.path = g.path(b.pos, b.exit); b.sayAt = s.t + x.id * BODY.say;
    }
    if (b.sayAt !== undefined && s.t >= b.sayAt) {
      const ls = x.crew ? CHATTER.partCrew : plain(s) ? CHATTER.part : [...CHATTER.part, ...CHATTER.partTips];
      toast(s, '', b.pos, { kind: 'rival', id: x.id }, ls[(s.rng0 + x.id) % ls.length]);
      b.sayAt = undefined;
    }
    const was = { ...b.pos };
    if (b.move) {
      if (rivalHeldUp(s, x.id, b)) { b.move.t0 += dt; b.move.until += dt; }
      if (s.t >= b.move.until) { b.pos = { ...b.move.to }; b.z = b.move.h1 > 0 ? 1 : 0; b.move = undefined; b.path = []; b.progress = 0; nextLeg(s, b); }
      x.at = { ...b.pos };
      continue;
    }
    if (b.roof && !b.path.length) nextLeg(s, b);
    if (b.z) step(b, b.speed, dt); else walk(s, b, b.speed, dt);
    x.at = { ...b.pos };
    if (b.roof || b.move) continue;
    if (b.chaser === null && b.why !== 'passing') {
      const h = hs.filter((h) => onDuty(h) && h.mode === 'patrol' && h.prey === undefined && s.t >= h.blindUntil && dist(h.pos, b.pos) <= BODY.notice && looksAt(s, h, b.pos) && g.lineOfSight(h.pos, b.pos)).sort((p, q) => dist(p.pos, b.pos) - dist(q.pos, b.pos))[0];
      if (h) {
        b.chaser = h.id;
        h.prey = x.id; h.mode = 'investigate'; h.target = { ...b.pos }; h.repathAt = 0; h.giveUpAt = s.t + RIVALS.search; h.lead = N_('a hacker on the run');
        toast(s, '', h.pos, { kind: 'hunter', id: h.id }, rline(s, CHATTER.radioChase));
        toast(s, '', b.pos, { kind: 'rival', id: x.id }, vary(s, x.id, CHATTER.seen));
      }
    }
    const ch = b.chaser !== null ? hs.find((h) => h.id === b.chaser && h.prey === x.id) : undefined;
    if (b.chaser !== null && !ch) b.chaser = null;
    if (ch && b.doomed && !ch.z && !ch.climb && dist(ch.pos, b.pos) <= GRAB_RANGE + 0.5) { catchRival(s, x, ch); continue; }
    if (!b.path.length && dist(b.pos, b.exit) < 2) {
      // Doomed with a hunter on their heels: cornered at the road out (a van across it, a locked gate), waiting for the grab.
      if (b.doomed && ch) continue;
      // Gone: down the road, into the metro, or lost in the crowd.
      x.body = null;
      if (ch) { ch.prey = undefined; ch.target = { ...b.pos }; }
      if (b.to === s.d) x.at = { ...b.pos }; else {
        landRival(s, x, b.to);
        if (ch && gateAt(s.d, b.exit)) after?.(ch, x.id, b.to);
        // Just faded out down a road: not straight back in by the same one (owner, Dec 2026).
        x.moveAt = Math.max(x.moveAt, s.t + RIVALS.move * 0.5);
      }
    } else if (!b.path.length && eq(was, b.pos)) b.path = g.path(b.pos, b.exit);
  }
}
/** The next leg of a hacker's rooftop route; with none left, back to the road out. */
function nextLeg(s: SimState, b: RivalBody) {
  // Somebody on the ladder: they wait for room, like everyone.
  const next = b.roof?.[0];
  if (next && !('walk' in next) && !rivalRoom(s, next)) return;
  const leg = b.roof?.shift();
  if (b.roof && !b.roof.length) b.roof = undefined;
  if (!leg) { b.z = 0; b.path = grid(s).path(b.pos, b.exit); return; }
  if ('walk' in leg) { const g = leg.z ? roofs(s).grid : grid(s); b.z = leg.z; b.path = g.path(b.pos, leg.walk); return; }
  b.move = { ...leg, t0: s.t, until: s.t + leg.dur };
}
/** A rooftop way from `b` toward its road out: up the nearest ladders, down a street cable (best) or
 *  another ladder that lands nearer the exit. Null when no such way helps. */
function roofRun(s: SimState, b: RivalBody): RoofLeg[] | null {
  const R = roofs(s), H = (p: Pos) => R.h[Math.floor(p.y / SCALE) * R.CW + Math.floor(p.x / SCALE)] ?? 0;
  const far = dist(b.pos, b.exit);
  let best: { legs: RoofLeg[]; score: number } | null = null;
  for (const l of [...R.ladders].filter((l) => dist(l.foot, b.pos) < 36).sort((p, q) => dist(p.foot, b.pos) - dist(q.foot, b.pos)).slice(0, 3)) {
    const downs: { island: number; at: Pos; to: Pos; verb: 'ride' | 'descend'; cable?: number; h1: number }[] = [
      ...R.cables.filter((c) => c.toIsland < 0).map((c) => ({ island: c.island, at: c.from, to: c.to, verb: 'ride' as const, cable: c.id, h1: 0 })),
      ...R.ladders.filter((o) => o.id !== l.id).map((o) => ({ island: o.island, at: o.top, to: o.foot, verb: 'descend' as const, h1: 0 })),
    ];
    for (const d of downs) {
      const land = dist(d.to, b.exit);
      if (land > far * 0.8) continue;
      if (d.island !== l.island) continue;
      const score = land + dist(l.foot, b.pos) * 0.5 - (d.verb === 'ride' ? 12 : 0);
      if (best && score >= best.score) continue;
      const legs: RoofLeg[] = [{ walk: l.foot, z: 0 }, { verb: 'climb', from: l.foot, to: l.top, h0: 0, h1: H(l.top), dur: climbTime(H(l.top), ROOF.hunterClimb * 0.6) }];
      legs.push({ walk: d.at, z: 1 }, { verb: d.verb, from: d.at, to: d.to, h0: H(d.at), h1: d.h1, dur: d.verb === 'ride' ? dist(d.at, d.to) / ROOF.cableSpeed : climbTime(H(d.at), ROOF.hunterClimb * 0.6), cable: d.cable });
      best = { legs, score };
    }
  }
  return best?.legs ?? null;
}
/** A hacker on foot may take the roofs; the first one always does when a way exists, to show you (decision 174). */
function maybeRoofs(s: SimState, x: Rival) {
  const b = x.body;
  if (!b || (s.roofShown && rrand(s) >= 0.2)) return;
  const legs = roofRun(s, b);
  if (!legs) return;
  b.roof = legs; b.path = [];
  if (!s.roofShown) { s.roofShown = true; toast(s, '', b.pos, { kind: 'rival', id: x.id }, t('🪜 Roofs are quicker. Watch me.')); }
}
/** The hackers, in the order the others get them (never yours, never twice). */
const RIVAL_HOODS = [1, 2, 3, 0, 4, 5, 6, 7, 8];
/** One hoodie colour per other hacker, none of them yours (`youHood`, an index into HOODS). */
export function colourRivals(s: SimState, youHood: number) {
  const xs = s.rivals ?? [];
  // Your old crew keeps the hoodie they escaped in, unless it's yours now or already taken.
  const keep = new Set<number>(), own = new Set<Rival>();
  for (const x of xs) if (x.crew && x.hood !== youHood && HOODS[x.hood] && !keep.has(x.hood)) { keep.add(x.hood); own.add(x); }
  const pool = RIVAL_HOODS.filter((i) => i !== youHood && HOODS[i] && !keep.has(i));
  let k = 0;
  for (const x of xs) if (!own.has(x)) x.hood = pool[k++ % pool.length];
}
/** Dark or white text, whichever reads better on a #rrggbb background. */
export const inkOn = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 140 ? '#05070a' : '#ffffff'; };
/** A hacker's colour as #rrggbb. */
export const rivalColour = (x: Rival) => HOODS[x.hood]?.c ?? '#be78ff';
export const rivalsLeft = (s: SimState) => (s.rivals ?? []).filter((x) => x.caught === null);
/** The other hackers move about, get pinged, and some get caught. Hunters in your district answer their pings too. */
export function runRivals(s: SimState) {
  if (s.travel) settleBodies(s);
  const here = (x: Rival) => x.d === s.d && !s.travel;
  for (const x of rivalsLeft(s)) {
    if (x.doomAt !== null && s.t >= x.doomAt) {
      // Running from a hunter in front of you: the grab happens on screen (runBodies), unless it drags on.
      if (x.body && here(x) && x.body.chaser !== null && s.t < x.doomAt + BODY.grace) continue;
      catchRival(s, x);
      continue;
    }
    if (!x.body && s.t >= x.moveAt && x.doomAt === null) {
      x.moveAt = s.t + RIVALS.move * (0.5 + rrand(s));
      const next = Object.values(CITY[x.d].gates).filter((v): v is number => typeof v === 'number');
      if (next.length && rrand(s) < RIVALS.travel && !roadsShut(s)) {
        const from = x.d, to = rpick(s, next);
        // Through your streets (decision 154): out by the road you can see, or in by one and into the crowd.
        if (here(x)) leaveOnFoot(s, x, to);
        else { x.d = to; x.at = { ...rpick(s, CITY[x.d].streets) }; if (here(x)) passThrough(s, x, from); }
      } else x.at = CITY[x.d].grid.nearestWalkable({ x: x.at.x + (rrand(s) - 0.5) * 2 * RIVALS.wander, y: x.at.y + (rrand(s) - 0.5) * 2 * RIVALS.wander });
    }
    if (s.t < x.next) continue;
    // The sweep waits for a speedhunt to end, for them as for you (sim.ts runPing).
    if (huntOn(s)) { x.next += 30; continue; }
    x.next = s.t + RIVALS.every;
    const at = pingSpot(s, x, PING.radius);
    x.last = { d: x.d, at, r: PING.radius, t: s.t };
    if (rrand(s) < (RIVALS.catchBase + RIVALS.catchPerDay * (dayOf(s.t) - 1)) * crowdOn(s, x)) x.doomAt = s.t + RIVALS.found;
    // Pinged next door, they may run your way (decision 154): in by the road between, hunted across your streets.
    let from = at;
    if (!here(x) && !s.travel && !x.body && Object.values(district(s).gates).includes(x.d) && rrand(s) < BODY.flee) {
      from = inFrom(s, x.d); x.d = s.d;
    }
    // In your district you see it happen (decision 154): the hacker bolts from the ping for a road out, and the nearest
    // patrolling hunter runs after them. One the dice doomed runs slower and is grabbed in front of you.
    if (here(x)) hunted(s, x, from, N_('another hacker\'s ping'));
  }
  // A quiet spell (decision 154): a patrol next door spots one of the crew, and they run your way.
  if (!s.travel && !inChase(s) && !roadsShut(s) && s.t - (s.bodyAt ?? s.t) > BODY.lull) {
    const nb = Object.values(district(s).gates).filter((v): v is number => typeof v === 'number');
    const free = rivalsLeft(s).filter((x) => !x.body && x.doomAt === null && x.d !== s.d);
    const near = free.filter((x) => nb.includes(x.d));
    const x = near.length ? rpick(s, near) : free.length ? rpick(s, free) : null;
    s.bodyAt = s.t;
    if (x && nb.length) { const by = nb.includes(x.d) ? x.d : rpick(s, nb); x.d = s.d; hunted(s, x, inFrom(s, by), N_('a hacker on the run')); }
  }
}
/** Roughly where a ping puts them. */
function pingSpot(s: SimState, x: Rival, radius: number): Pos {
  const a = rrand(s) * Math.PI * 2, k = rrand(s) * radius * 0.6;
  return CITY[x.d].grid.nearestWalkable({ x: x.at.x + Math.cos(a) * k, y: x.at.y + Math.sin(a) * k });
}
/** How much likelier a catch is with this many hunters in their district. */
const crowdOn = (s: SimState, x: Rival) => Math.min(RIVALS.crowd[1], Math.max(RIVALS.crowd[0], s.hunters.filter((h) => h.district === x.d && onDuty(h)).length / HUNTERS_PER_DISTRICT));
/** A speedhunt ping on them. In your district `n` hunters run at them. Its circle shows where they are only if you know it
 *  is after them (`known`); if not, you see your own (speedHunt.ts). */
export function speedPing(s: SimState, x: Rival, n: number, known: boolean) {
  const at = pingSpot(s, x, PING.minRadius);
  if (known) s.ping.speed = { d: x.d, at, r: PING.minRadius, t: s.t, rival: x.id };
  if (rrand(s) < SPEED_CATCH * crowdOn(s, x)) x.doomAt = s.t + RIVALS.found;
  if (x.d === s.d && !s.travel) hunted(s, x, at, N_('a speedhunt ping'), n);
}
/** A hacker running across your district with the nearest patrolling hunter after them (decision 154). */
function hunted(s: SimState, x: Rival, from: Pos, lead: string, n = RIVALS.hunters) {
  const hs = huntersHere(s).filter((h) => onDuty(h) && h.mode === 'patrol').sort((p, q) => dist(p.pos, from) - dist(q.pos, from)).slice(0, n);
  // Already on your streets: that hacker is the one they run after.
  const b = x.body && x.body.caughtAt === undefined && !x.body.hold ? x.body : bolt(s, x, from, hs[0]?.pos ?? null, 'pinged');
  if (b && x.doomAt !== null) {
    b.doomed = true; b.speed = BODY.doomed;
    // Cornered in the pocket where you can still see the grab, not faded out at its far end.
    const ga = gateAt(s.d, b.exit);
    if (ga) { b.exit = grid(s).nearestWalkable(centre(GATES[ga.side][ga.lane])); b.path = grid(s).path(b.pos, b.exit); }
  }
  for (const h of hs) { h.mode = 'investigate'; h.target = b ? { ...b.pos } : grid(s).nearestWalkable({ x: from.x + (rrand(s) - 0.5) * PING.radius, y: from.y + (rrand(s) - 0.5) * PING.radius }); h.repathAt = 0; h.giveUpAt = s.t + RIVALS.search; h.lead = lead; if (b) { h.prey = x.id; b.chaser = h.id; } }
  if (b) toast(s, '', b.pos, { kind: 'rival', id: x.id }, rline(s, x.crew ? CHATTER.crew : lead === N_('another hacker\'s ping') ? CHATTER.pinged : CHATTER.flushed));
}
