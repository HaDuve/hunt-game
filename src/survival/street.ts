// The street test (decision 207): one district, one day, one shard, one exit, to find out whether acting the part is fun.
// Parts, checks and openings are part of the normal game too (decision 208): `checksOn` in sim.ts says when they apply. The
// street test itself (`setup.street`, `bare`) is a kind of run setup, not a fork of the rules: sim.ts asks this module.
// Words (part, check, slip, stale, opening) are defined in CONTEXT.md.
// Cycles back to sim.ts are `import type` only, so loading order never matters.
import type { Hunter, Npc, Runner, SimState } from './sim';
import type { RunSetup } from './meta';
import { rngOf } from './meta';
import { kitFor, ROOKIE } from './ranks';
import { type DistrictKey, type Role, CITY, onStreetLine, roadAxis } from './city';
import { type Cell, type Grid, type Pos, cellOf, centre, dist, eq, stepLength } from './world';
import { errandPart } from './bagSwap';
import { YOU } from './comb';
import { helpHere, sendHelp, speakUp, vouches } from './cover';
import { goTo, grid, hour, hz, note, rand, toast } from './simCore';
import { N_, t } from './i18n';

// ---------- numbers, all in game minutes (4 to a real second) and tiles ----------
export const STREET = {
  /** The day: 08:00 to 20:00, about three real minutes. */
  from: 8 * 60, to: 20 * 60,
  shards: 1, hunters: 3,
  /** A place for your outfit is at most this walk from the shard; the shard and the exit are at least this far apart. */
  fit: 12, startAway: 105, exitAway: 108,
  /** How close a hunter notices you: the same for everyone, so you can learn it. */
  notice: 13,
  /** A check: how long it takes, how long until the next one after a slip, how long nobody else starts one after any
   *  verdict, and how long you must be out of sight for the hunter to drop it. */
  check: 12, recheck: 20, lull: 24, lost: 4,
  /** How sure a slip leaves them. */
  half: 50,
  /** A place is stale until you have been this far from it. */
  fresh: 20,
  /** A passed check: how long that hunter does not watch you. */
  opening: 32,
  /** Taking the shard: how long you stand there with your hands on it. */
  hold: 16,
  /** How long a hunter shows what gave you away. */
  slipShown: 14,
  /** Patrols: this share of a hunter's walks leads to within `near` tiles of a spot `ahead` tiles down your way, so the
   *  day has enough checks in it.
   *  After a check they walk at least `off` tiles on. */
  pull: 0.85, /** The same share in the normal game, which has more hunters and more ways to meet them. */ pullWhole: 0.35, near: 14, ahead: 20, off: 34,
  /** One hunter keeps to where you have to go, the shard and then the exit, within this many tiles of it. */
  guard: 14,
  /** In a chase they run this much faster than in the normal game: you shake them off by breaking their sight, not by
   *  outrunning them down the street. */
  run: 1.6,
  /** After a slip they come no closer than this. */
  stand: 6,
} as const;

// ---------- parts ----------
export type PartPlace = 'cafe' | 'work' | 'sidewalk' | 'park' | 'bench';
/** What someone playing a part is seen doing (pose.ts `act:…`). */
export type PartAct = 'cup' | 'phone' | 'sweep' | 'photo' | 'sit';
/** What city people can be seen doing: a part, or what somebody in the park always does (bagSwap.ts). */
export type Habit = PartAct | 'news' | 'pigeons';
export type PartRow = { look: Role; place: PartPlace; act: PartAct; hours: readonly (readonly [number, number])[] };
/** Who does what, where and when: read by the rules, the city people, the HUD and the bot. Hours are [from, to). */
export const PARTS: readonly PartRow[] = [
  { look: 'worker', place: 'cafe', act: 'cup', hours: [[12, 19]] },
  { look: 'worker', place: 'work', act: 'phone', hours: [[8, 12], [13, 17]] },
  { look: 'cleaner', place: 'sidewalk', act: 'sweep', hours: [[8, 20]] },
  { look: 'visitor', place: 'cafe', act: 'cup', hours: [[8, 11]] },
  { look: 'visitor', place: 'park', act: 'photo', hours: [[11, 20]] },
  { look: 'local', place: 'cafe', act: 'cup', hours: [[8, 10], [16, 19]] },
  { look: 'local', place: 'park', act: 'sit', hours: [[10, 16]] },
  { look: 'local', place: 'bench', act: 'sit', hours: [[10, 16]] },
];
const PLACE: Partial<Record<Cell, PartPlace>> = { C: 'cafe', c: 'cafe', O: 'work', W: 'work', P: 'park', B: 'bench' };
/** What kind of place tile `p` is, for a part: a sidewalk is street ground off the road and off the crossings. */
export function placeAt(g: Grid, p: Pos): PartPlace | null {
  const cell = g.cellAt(p), c = cellOf(p);
  if (cell === '.') return g.onRoad(p) || (onStreetLine(c.x, c.y) && !roadAxis(c.x, c.y)) ? null : 'sidewalk';
  return PLACE[cell] ?? null;
}
const open = (row: PartRow, h: number) => row.hours.some(([a, b]) => h >= a && h < b);
/** The part someone dressed as `look` has at tile `p` at time `tm`, or null: wrong place or hour. */
export function partAt(g: Grid, look: string, p: Pos, tm: number): PartRow | null {
  const place = placeAt(g, p), h = hour(tm);
  return (place && PARTS.find((x) => x.look === look && x.place === place && open(x, h))) || null;
}
/** A city person doing what people like them do here and now (they have to stand still for it). Staff have work to do. */
export function npcPart(s: SimState, n: Npc): PartRow | { act: Habit } | null {
  return errandPart(s, n) ?? (s.errand?.cast.some((x) => x.npc === n.id) ? null : cityPart(s, n));
}
function cityPart(s: SimState, n: Npc): PartRow | null {
  return !s.street || n.staff || n.path.length || s.talk?.npc === n.id ? null : partAt(grid(s), n.role, n.pos, s.t);
}
/** The part you are playing where and when it fits, or null. */
export function inPart(s: SimState): PartRow | null {
  const r = s.runner;
  if (!r.idle?.act || r.queue.length || r.drive) return null;
  const row = partAt(grid(s), r.look, r.pos, s.t);
  return row && row.act === r.idle.act ? row : null;
}
/** You already passed a check at this kind of place and have not been away since. */
export const isStale = (s: SimState, place: PartPlace) => !!s.street?.stale.some((x) => x.place === place);
/** What the HUD shows: in part, playing it at a stale place, or out of part. */
export function partState(s: SimState): 'in' | 'stale' | 'out' {
  const row = inPart(s);
  return !row ? 'out' : isStale(s, row.place) ? 'stale' : 'in';
}

// ---------- the run ----------
/** What gave you away. */
export type Slip = 'walk' | 'idle' | 'place' | 'stale' | 'sprint' | 'shard' | 'change';
export const SLIP_ICON: Record<Slip, string> = { walk: 'steps', idle: 'mask', place: 'pin', stale: 'hourglass', sprint: 'bolt', shard: 'shard', change: 'shirt' };
export type Street = {
  /** Places where you passed a check, until you have been `STREET.fresh` tiles away. */
  stale: { place: PartPlace; at: Pos }[];
  /** The hunter checking you now: only ever one. */
  checker: number | null;
  /** No new check before this (after a verdict). */
  lullUntil: number;
  /** Failed checks since the last pass: the second starts a chase. */
  fails: number;
  /** For the end card and the bot's report. */
  tally: { checks: number; passes: number; slips: Record<Slip, number>; staleChecks: number };
  /** The verdict or slip just given (for sound and tips). */
  last: { kind: 'start' | 'pass' | 'slip'; hunter: number; t: number } | null;
};
/** Where each outfit has the most to do. */
const HOME: Record<Role, DistrictKey> = { worker: 'downtown', cleaner: 'downtown', visitor: 'riverside', local: 'riverside' };
export const STREET_LOOKS: readonly Role[] = ['worker', 'cleaner', 'visitor', 'local'];
/** The outfit a seed starts in: four seeds in a row show all four. */
export const streetLook = (seed: number): Role => STREET_LOOKS[(seed >>> 0) % STREET_LOOKS.length];
/** A street test run: one district without a road out, and its own shard count, opening hour and end. */
export function streetSetup(seed: number): RunSetup {
  return {
    run: 1, keys: [HOME[streetLook(seed)]], mirror: false, layout: { cells: [{ x: 0, y: 0 }], links: [] }, start: 0,
    perks: [], nemesis: null, nemesisAt: 0, contacts: [], startAt: STREET.from,
    street: true, shards: STREET.shards, exitFrom: STREET.from, endsAt: STREET.to,
  };
}
/** Tiles you walk along a path. */
export const walkLength = (from: Pos, path: readonly Pos[]) => { let n = 0, a = from; for (const p of path) { n += stepLength(a, p); a = p; } return n; };
/** Every tile kind of place `look` has a part at, at any hour of the day (or at `tm`), as spots to stand on. */
export function placesFor(g: Grid, look: string, tm?: number): { place: PartPlace; at: Pos }[] {
  const rows = PARTS.filter((x) => x.look === look && (tm === undefined || open(x, hour(tm)))), out: { place: PartPlace; at: Pos }[] = [];
  for (const row of rows) {
    if (row.place === 'sidewalk') { for (const c of g.cells('.')) { const at = sidewalkIn(g, c); if (at) out.push({ place: 'sidewalk', at }); } continue; }
    for (const [cell, place] of Object.entries(PLACE)) if (place === row.place) for (const c of g.spots(cell as Cell)) { const at = g.nearestWalkable(c); if (placeAt(g, at) === place) out.push({ place, at }); }
  }
  return out;
}
/** A spot on the sidewalk of a street cell, near its middle but off the road, or null (a crossing). */
function sidewalkIn(g: Grid, c: Pos): Pos | null {
  const mid = centre(c), x0 = mid.x - 4, y0 = mid.y - 4;
  let best: Pos | null = null;
  for (let y = y0; y < y0 + 8; y++) for (let x = x0; x < x0 + 8; x++) {
    const p = { x, y };
    if (g.walkable(p) && placeAt(g, p) === 'sidewalk' && (!best || dist(p, mid) < dist(best, mid))) best = p;
  }
  return best;
}
/** The walk from the shard to the nearest place that suits your outfit. */
export function shardWalk(s: SimState, shard: Pos): number {
  const g = grid(s);
  let best = Infinity;
  for (const x of placesFor(g, s.runner.look)) {
    if (dist(x.at, shard) > STREET.fit) continue;
    const path = g.path(shard, x.at);
    if (path.length || eq(x.at, shard)) best = Math.min(best, walkLength(shard, path));
  }
  return best;
}
const noStreet = (): Street => ({ stale: [], checker: null, lullUntil: 0, fails: 0, tally: { checks: 0, passes: 0, slips: { walk: 0, idle: 0, place: 0, stale: 0, sprint: 0, shard: 0, change: 0 }, staleChecks: 0 }, last: null });
/** The street test itself, as opposed to acting in the normal game: only your part, the shard and the exit. */
export const bare = (s: SimState) => !!s.setup.street;
/** Acting in the normal game: city people in every district keep to the table, and the checks have their state. */
export function startActing(s: SimState) {
  s.street = noStreet();
  s.people.forEach((ns, d) => castParts(CITY[d].grid, ns));
}
/** Which kinds of place a district has at all (its map never changes). */
const KINDS_OF = new WeakMap<Grid, Set<PartPlace>>();
function kindsOf(g: Grid): Set<PartPlace> {
  let k = KINDS_OF.get(g);
  if (!k) KINDS_OF.set(g, k = new Set(STREET_LOOKS.flatMap((look) => placesFor(g, look).map((x) => x.place))));
  return k;
}
/** What someone dressed as `look` does in this district at this hour, or null: also when it has no such place (no offices,
 *  say), since nobody can ask you for a part you have nowhere to play. */
export const partNow = (g: Grid, look: string, tm: number) => PARTS.find((x) => x.look === look && open(x, hour(tm)) && kindsOf(g).has(x.place)) ?? null;
/** Busy with somebody: chatting, or walking home with a host. Nobody questions that, so a check passes: one per chat. */
const inCompany = (s: SimState) => (!!s.talk && !s.talk.checked) || (!!s.cover && !s.cover.checked) || (!!s.escort && s.escort.npc !== null);
/** City people go where the table says, so there is always someone to copy: a doorway to work in, a lawn for visitors, the
 *  sidewalk (not the road) for cleaners (`streetGoal`). */
function castParts(g: Grid, npcs: Npc[]) {
  const doors = [...g.spots('O'), ...g.spots('W')], lawns = g.spots('P');
  for (const n of npcs) {
    if (n.staff) continue;
    if (n.role === 'worker' && doors.length && placeAt(g, n.work) !== 'work') n.work = doors[n.id % doors.length];
    if (n.role === 'visitor' && lawns.length && placeAt(g, n.park) !== 'park') n.park = lawns[n.id % lawns.length];
  }
}
/** Turn a fresh run into the street test: your outfit on, three ordinary hunters, the shard, the exit, and nothing else. */
export function dressStreet(s: SimState) {
  const g = grid(s), r = s.runner, roll = rngOf((Math.imul(s.rng0, 0x9e3779b1) ^ 0x57ee7) >>> 0), any = <T>(xs: T[]) => xs[Math.floor(roll() * xs.length)];
  r.look = streetLook(s.rng0);
  r.needs = { thirst: 100, hunger: 100, energy: 100 };
  s.rpg = undefined; s.rivals = []; s.jokers = []; s.hideout = null; s.knownLook = null;
  s.ping = { next: Infinity, warned: false, last: null, decoy: null };
  s.hunters = s.hunters.filter((h) => h.district === s.d).slice(0, STREET.hunters);
  for (const h of s.hunters) { h.rank = ROOKIE; h.squad = undefined; h.card = undefined; h.app = { ...h.app, kit: kitFor(ROOKIE, h.id) }; }
  castParts(g, s.npcs);
  // The shard lies on open ground, a short walk from a place that suits you. You start and leave well away from it.
  const safe = (p: Pos) => s.hunters.every((h) => dist(h.pos, p) > STREET.notice + 15);
  const walks = g.spots('.').map((c) => sidewalkIn(g, cellOf(c))).filter((p): p is Pos => !!p && !!g.path(r.pos, p).length);
  const main = placesFor(g, r.look).filter((x) => x.place !== 'cafe'), near = walks.filter((p) => main.some((x) => dist(x.at, p) <= STREET.fit));
  let at = any(near);
  for (let i = 0; i < 400 && shardWalk(s, at) > STREET.fit; i++) at = any(near);
  s.clues = [{ d: s.d, at, hint: { ...at }, r: STREET.fit, known: true }];
  // You start next to people doing what you could do right now, so there is somebody to copy from the first second.
  const now = placesFor(g, r.look, s.t), beside = (ps: { at: Pos }[]) => (p: Pos) => ps.some((x) => dist(x.at, p) <= STREET.fit);
  // As far from the shard as asked, or the furthest there is.
  const far = (ps: Pos[], away: number) => { const ok = ps.filter((p) => dist(p, at) >= away); return ok.length ? any(ok) : ps.reduce((a, b) => (dist(b, at) > dist(a, at) ? b : a)); };
  const starts = walks.filter((p) => safe(p) && beside(now)(p));
  r.pos = { ...far(starts.length ? starts : walks, STREET.startAway) }; r.path = [];
  s.exit = { d: s.d, at: far(walks.filter(beside(main)), STREET.exitAway) };
  s.street = noStreet();
}
/** Where a city person heads in the street test: a cleaner keeps to the sidewalk of the street they are on. */
export function streetGoal(s: SimState, n: Npc, goal: Pos): Pos {
  return s.street && n.role === 'cleaner' && !n.staff ? sidewalkIn(grid(s), cellOf(goal)) ?? goal : goal;
}
/** The part on offer at tile `p`, as a choice: you stand still where you are if you are already there. */
export function partOption(s: SimState, p: Pos): { at: Pos; act: PartAct } | null {
  const g = grid(s), r = s.runner, mine = eq(cellOf(r.pos), cellOf(p)) && partAt(g, r.look, r.pos, s.t);
  if (mine) return { at: { ...r.pos }, act: mine.act };
  // The middle of a street cell can be road while its edge is sidewalk.
  for (const at of [g.nearestWalkable(p), sidewalkIn(g, cellOf(p))]) { const row = at && partAt(g, r.look, at, s.t); if (row) return { at, act: row.act }; }
  return null;
}
/** Once a tick: places you have left are fresh again, and at the end of the day it is over. */
export function runStreet(s: SimState) {
  const st = s.street!;
  st.stale = st.stale.filter((x) => dist(x.at, s.runner.pos) < STREET.fresh);
  if (s.setup.endsAt !== undefined && s.t >= s.setup.endsAt) {
    s.result = { kind: 'late', text: t('The day is over and you are still in the city.') };
    note(s, 'end', t('Too late'));
  }
}

// ---------- checks ----------
const moving = (r: Runner) => !!r.path.length || !!r.drive;
/** What you do right now that nobody could take for your part: it starts a chase, checked or not. */
function exposed(s: SimState, sprinting: boolean): Slip | null {
  const a = s.runner.current?.action;
  if (a?.kind === 'spot' && a.verb === 'pickup') return 'shard';
  return sprinting && moving(s.runner) ? 'sprint' : null;
}
/** What a check would hold against you right now, or null while you are in part. */
export function slipNow(s: SimState): Slip | null {
  if (inCompany(s)) return null;
  const row = inPart(s);
  if (row) return isStale(s, row.place) ? 'stale' : null;
  if (moving(s.runner) || s.runner.queue.length) return 'walk';
  // Standing about where and when your part fits, without playing it, is not the place's fault.
  return partAt(grid(s), s.runner.look, s.runner.pos, s.t) ? 'idle' : 'place';
}
const says = (s: SimState, h: Hunter, say: string) => toast(s, '', h.pos, { kind: 'hunter', id: h.id }, say);
function slipped(s: SimState, h: Hunter, k: Slip) {
  const st = s.street!;
  h.slip = { k, until: s.t + STREET.slipShown };
  st.tally.slips[k] = (st.tally.slips[k] ?? 0) + 1; // a run saved before `change` has no count for it
  st.last = { kind: 'slip', hunter: h.id, t: s.t };
}
/** They saw you do something from afar (sim.ts, `sizeUp`): their check comes as soon as they reach you, whoever else was just
 *  satisfied. `slip`: it counts as your first slip, so the next one starts a chase. */
export function checkNext(s: SimState, h: Hunter, slip: boolean) {
  if (slip) {
    if (h.check) h.check.slip ??= 'change';
    slipped(s, h, 'change'); s.street!.fails = Math.max(s.street!.fails, 1);
  }
  h.recheckAt = s.t;
}
/** They want you: sim.ts turns this into a chase, as for any hunter who is sure. */
function sure(s: SimState, h: Hunter) {
  const st = s.street!;
  if (st.checker === h.id) st.checker = null;
  h.check = undefined; h.recheckAt = undefined; h.suspicion = 100; st.fails = 0;
}
/** A hunter walks on, well away from here. */
function walkOn(s: SimState, h: Hunter) {
  h.mode = 'patrol'; h.target = null; h.lead = null; h.role = undefined; h.path = [];
  goTo(grid(s), h, patrolGoal(s, h, STREET.off));
}
/** Where a patrol leads next: often somewhere near you, never closer than `off`. */
export function patrolGoal(s: SimState, h: Hunter, off = 0): Pos {
  const at = CITY[s.d].patrol, r = s.runner.pos, ok = at.filter((p) => dist(p, r) >= off);
  const key = bare(s) ? s.clues[0]?.at ?? s.exit.at : s.clues.find((c) => c.d === s.d)?.at;
  // The normal game has patrols everywhere: they roam as ever, but for the one who keeps to this district's shard.
  if (!key) return ok[Math.floor(rand(s) * ok.length)] ?? at[0];
  if (!off && h === s.hunters.find((x) => x.district === s.d)) { const post = at.filter((p) => dist(p, key) <= STREET.guard); if (post.length) return post[Math.floor(rand(s) * post.length)]; }
  // Ahead of you, on the way you have to go: hunters come towards you, they do not trail behind.
  const k = Math.min(1, STREET.ahead / Math.max(1, dist(r, key))), front = { x: r.x + (key.x - r.x) * k, y: r.y + (key.y - r.y) * k };
  const near = off ? [] : ok.filter((p) => dist(p, front) <= STREET.near), from = near.length && rand(s) < (bare(s) ? STREET.pull : STREET.pullWhole) ? near : ok;
  return from[Math.floor(rand(s) * from.length)] ?? at[0];
}
/** Whether hunter `h` is stopped to check you (they stand still for it). */
export const checking = (s: SimState, h: Hunter) => s.street?.checker === h.id;
/** What one hunter makes of you this tick, in place of suspicion by distance. `sees`: they have you in sight. */
export function watch(s: SimState, h: Hunter, sees: boolean, d: number, dt: number, sprinting: boolean) {
  const st = s.street!;
  if (h.mode === 'chase') {
    if (st.checker === h.id) st.checker = null;
    h.check = undefined; h.openUntil = undefined;
    h.suspicion = sees ? 100 : Math.max(0, h.suspicion - 8 * dt);
    return;
  }
  // An opening: this one hunter does not watch you.
  if (h.openUntil !== undefined) { if (s.t < h.openUntil) { h.suspicion = 0; return; } h.openUntil = undefined; }
  const near = sees && d <= STREET.notice && s.t >= h.blindUntil && !hz(h);
  const bad = near ? exposed(s, sprinting) : null;
  // Outside the street test a sprint takes them a moment (odd.ts, `EASED`).
  if (bad && (bad !== 'sprint' || bare(s))) { slipped(s, h, bad); sure(s, h); return; }
  const c = h.check;
  if (c) {
    if (near) c.seenAt = s.t;
    c.slip ??= bad ?? slipNow(s) ?? undefined;
    // About to go wrong: whoever believed you comes and greets you half-way through, and the hunter hears it. The check holds that long.
    if (c.slip && !c.known && near && vouches(s)) {
      c.help ??= sendHelp(s);
      const half = s.t - STREET.check / 2;
      if (c.help && s.coming) { if (c.since <= half) { if (helpHere(s)) c.known = speakUp(s); else c.since = half; } }
    }
    // Walking off mid-check is an answer too; losing sight of you while you play your part is none.
    if (s.t - c.seenAt > STREET.lost) { if (c.slip) verdict(s, h, true); else drop(s, h); return; }
    if (s.t - c.since >= STREET.check) verdict(s, h);
    return;
  }
  // Half sure after a slip: they keep you in sight at a distance until they check again, or lose you.
  if (h.recheckAt !== undefined) {
    if (sees) { h.target = d > STREET.stand ? { ...s.runner.pos } : { ...h.pos }; h.giveUpAt = s.t + STREET.recheck; if (d <= STREET.stand) h.path = []; }
    if (h.mode === 'patrol') { h.recheckAt = undefined; h.suspicion = 0; return; }
  }
  // The quiet after a verdict is for the others: whoever saw you slip is back on their own time.
  if (near && st.checker === null && s.t >= (h.recheckAt ?? st.lullUntil)) {
    st.checker = h.id; st.tally.checks++;
    if (slipNow(s) === 'stale') st.tally.staleChecks++;
    h.check = { since: s.t, seenAt: s.t }; h.recheckAt = undefined; h.path = []; h.slip = undefined;
    st.last = { kind: 'start', hunter: h.id, t: s.t };
  }
}
/** Checks are off (sim.ts, `checksOn`): whatever one was making of you is forgotten. */
export function unwatch(s: SimState, h: Hunter) {
  const st = s.street!;
  if (st.checker === h.id) st.checker = null;
  h.check = undefined; h.recheckAt = undefined; h.openUntil = undefined;
}
/** They lost sight of you mid-check: no verdict. */
function drop(s: SimState, h: Hunter) {
  const st = s.street!;
  st.checker = null; h.check = undefined; h.suspicion = 0; st.lullUntil = s.t + STREET.lost;
  walkOn(s, h);
}
/** `left`: you got out of their sight, so nobody can speak up for you there and then. */
function verdict(s: SimState, h: Hunter, left = false) {
  const st = s.street!, { slip, known: heard } = h.check!, row = inPart(s);
  st.checker = null; h.check = undefined; st.lullUntil = s.t + STREET.lull;
  if (left) s.coming = null;
  const known = heard ?? (!left && (slip || !(row || inCompany(s))) && vouches(s) ? speakUp(s) : null);
  if (known || (!slip && (row || inCompany(s)))) {
    st.fails = 0; st.tally.passes++;
    s.comb?.seen?.push(YOU);
    if (!row && s.talk) s.talk.checked = true;
    if (!row && s.cover) s.cover.checked = true;
    if (row && !known) st.stale.push({ place: row.place, at: { ...s.runner.pos } });
    st.last = { kind: 'pass', hunter: h.id, t: s.t };
    h.suspicion = 0; h.openUntil = s.t + STREET.opening;
    // Greeted by somebody they can hear, the hunter just walks on.
    const say = known ? known.hunter : PASS_SAY[(h.id + st.tally.passes) % PASS_SAY.length]();
    if (say) says(s, h, say);
    walkOn(s, h);
    return;
  }
  slipped(s, h, slip ?? 'place');
  if (++st.fails >= 2) { sure(s, h); return; }
  h.suspicion = STREET.half; h.recheckAt = s.t + STREET.recheck;
  h.mode = 'investigate'; h.target = { ...s.runner.pos }; h.repathAt = 0; h.giveUpAt = s.t + STREET.recheck; h.lead = N_('a slip');
  says(s, h, t('Hm. Something is off.'));
}
const PASS_SAY = [() => t('Nobody. Moving on.'), () => t('You belong here. Carry on.'), () => t('Not the one.')];
