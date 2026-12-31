// The sim's kernel (architecture review #4): the dice, the clock, the grid you're on, toasts and the log, and how people
// step and walk among solid bodies. Shared by sim.ts and rivals.ts; sim.ts re-exports what was public before the split.
// Cycles back to sim.ts are `import type` only, so loading order never matters.
import type { Hunter, LogEntry, LogKind, Mover, Npc, SimState, Toast } from './sim';
import { CITY, District, EDGE } from './city';
import { guestAt } from './guests';
import { DIRS8, Grid, Pos, SCALE, dist, stepLength } from './world';
import { BOSS, ROOKIE, type Rank } from './ranks';
import { ROOF, roofsOf, seesAcross, type Roofs } from './roofs';
import { vehicleAt, vehicleHides } from './traffic';
import { stowedAway } from './stowaway';
import { within } from './places';
import { hash } from './props';
import { rules } from './custom';
import { t } from './i18n';

// ---------- tuning the kernel and rivals.ts share ----------
export const DAY = 24 * 60;
/** Hunters patrolling each district at the start (Old Town, where you start, gets one more). */
export const HUNTERS_PER_DISTRICT = 2;
export const GRAB_RANGE = 2;
/** How far up or down a grab reaches, in storeys: from the street, your feet on the first rungs of a ladder. */
export const GRAB_HEIGHT = 0.6;
/** Pings (decision 149): every `every` min on day 1, `perDay` min sooner each day after (8h, 7h, 6h, 5h), `perStar` sooner per
 *  wanted ★, warned `warn` min ahead. At 1× that is about 2 real minutes between day-1 pings, about 1.75 on day 2. */
/** `least`: pings never come closer together than this, however late and however wanted. `blur`: how far from the middle of the
 *  circle you can be, as a share of its radius. */
export const PING = { every: 480, least: 60, perDay: 60, perStar: 30, warn: 60, radius: 14, blur: 0.6, search: 30, shrinkPerStar: 0.2, minRadius: 8, hunters: 2, coveredMul: 2, shown: 60 };

// ---------- helpers ----------
export function rand(s: SimState): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let tm = s.rng;
  tm = Math.imul(tm ^ (tm >>> 15), tm | 1);
  tm ^= tm + Math.imul(tm ^ (tm >>> 7), tm | 61);
  return ((tm ^ (tm >>> 14)) >>> 0) / 4294967296;
}
/** Tiles from the map's edge to its first street (the ring of edge buildings). */
export const IN = EDGE * SCALE;
export const pick = <T>(s: SimState, a: T[]) => a[Math.floor(rand(s) * a.length)];
/** Fisher-Yates. A random sort comparator would depend on the engine's sort algorithm (V8, JavaScriptCore and Hermes differ), so runs would not replay the same everywhere. */
export const shuffled = <T>(s: SimState, xs: readonly T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const hour = (tm: number) => Math.floor(tm / 60) % 24;
export const dayOf = (tm: number) => Math.floor(tm / DAY) + 1;
/** "06:40". */
export const hhmm = (tm: number) => `${String(hour(tm)).padStart(2, '0')}:${String(Math.floor(tm % 60)).padStart(2, '0')}`;
export const clock = (tm: number) => t('Day {0} · {1}:{2}', dayOf(tm), String(hour(tm)).padStart(2, '0'), String(Math.floor(tm % 60)).padStart(2, '0'));
export const toast = (s: SimState, text: string, at?: Pos, who?: Toast['who'], say?: string) => {
  s.toasts.push({ t: s.t, text, at: at && { ...at }, who, say });
  if (s.toasts.length > 30) s.toasts.shift();
};
export const district = (s: SimState): District => CITY[s.d];
export const grid = (s: SimState): Grid => CITY[s.d].grid;
export const huntersHere = (s: SimState) => s.hunters.filter((h) => h.district === s.d);
/** Free to follow orders: not the operator, not on a break or at the desk in the HQ, nobody in their grip (corp.ts). */
export const onDuty = (h: Hunter) => !h.op && !h.base && h.holds === undefined;
/** The hunters here who follow orders. */
export const crewHere = (s: SimState) => huntersHere(s).filter(onDuty);
/** This district's roofs (decision 174). */
export const roofs = (s: SimState): Roofs => roofsOf(district(s));
/** Up on a roof. */
export const onRoof = (s: SimState) => (s.runner.z ?? 0) === 1;
/** Asleep in a den (decision 330): under a little roof of its own, so neither the street nor a drone finds you, only who comes up. */
export const inDen = (s: SimState) => onRoof(s) && !!s.runner.sleep;
/** The grid you walk on now: the roofs while you're up there. */
export const rgrid = (s: SimState): Grid => (onRoof(s) ? roofs(s).grid : grid(s));
export const hz = (h: Hunter): 0 | 1 => h.z ?? 0;
export const rankOf = (h: Hunter): Rank => h.rank ?? ROOKIE;
/** The boss, wherever they are. */
export const bossOf = (s: SimState) => s.hunters.find((h) => rankOf(h) === BOSS) ?? null;
/** The ping whose circle is on the street: the newest, regular or a speedhunt's. */
export const streetPing = (s: SimState) => { const a = s.ping.last, b = s.ping.speed; return b && b.t > (a?.t ?? -1) ? b : a; };
/** A speedhunt is on (speedHunt.ts). */
export const huntOn = (s: SimState) => !!s.speed?.hunt;
/** A speedhunt has shut every way out (a Custom Mode setting): no road, metro or van leaves any district. Hunters still pass. */
export const roadsShut = (s: SimState) => huntOn(s) && rules(s).speedShuts;
/** Whether someone at `p` (on level `pz`) has you in sight within `range` (from a roof a little further). */
export function eyesOn(s: SimState, p: Pos, pz: 0 | 1 = 0, range = Infinity, at: Pos = s.runner.pos): boolean {
  const r = s.runner, rz = r.z ?? 0;
  if (!pz && !rz) return dist(p, at) <= range && grid(s).lineOfSight(p, at) && !vehicleHides(s.traffic ?? undefined, p, at);
  if (!pz && inDen(s)) return false;
  return seesAcross(roofs(s), grid(s), p, pz, at, rz, pz ? range * ROOF.overlook : range);
}
/** Random walkable tile inside a cell, near its middle. */
// ±2 tiles, so a spot in a walled room (decision 137) never rounds onto its wall and snaps outside.
export const inCell = (s: SimState, g: Grid, c: Pos): Pos => g.nearestWalkable({ x: c.x + (rand(s) - 0.5) * 4, y: c.y + (rand(s) - 0.5) * 4 });

export function step(m: Mover, speed: number, dt: number) {
  if (!m.path.length) { m.progress = 0; return; }
  m.progress += speed * dt;
  // A diagonal step is √2 long, so walking speed is the same in every direction.
  while (m.path.length && m.progress >= stepLength(m.pos, m.path[0])) {
    m.progress -= stepLength(m.pos, m.path[0]);
    m.pos = m.path.shift()!;
  }
}
/** Where a walker is drawn: part of the way to the next tile, by how much of that step they've done. The rules only know
 *  whole tiles; at the calm clock (decision 199) a step takes a quarter second, so drawing whole tiles would stutter. */
export function glide(m: Mover): Pos {
  const n = m.path[0], e = m.drift;
  if (!n || !(m.progress > 0) || Math.abs(n.x - m.pos.x) > 1.5 || Math.abs(n.y - m.pos.y) > 1.5) return e ? { x: m.pos.x + e[1].x, y: m.pos.y + e[1].y } : m.pos;
  const k = Math.min(1, m.progress / stepLength(m.pos, n)), ex = e ? e[0].x + (e[1].x - e[0].x) * k : 0, ey = e ? e[0].y + (e[1].y - e[0].y) * k : 0;
  return { x: m.pos.x + (n.x - m.pos.x) * k + ex, y: m.pos.y + (n.y - m.pos.y) * k + ey };
}
/** Solid people (owner, Dec 2026): locals and the other hackers each stand on their own tile. You can't walk through or
 *  shove them, and bumping into one is not an event (no reaction, no mood): you slide round them, and they wait for you or
 *  for each other. Held up `side` minutes, a walker steps round; after `pass` minutes (a dead end, two people face to face
 *  in a doorway) they squeeze past, so nobody is ever stuck. Hunters and runners (you and the other hackers) are solid to
 *  each other too (owner QA, Dec 2026); a grab still lands, since GRAB_RANGE reaches past the tile next to you. `car`: a vehicle
 *  in traffic is solid this far round its outline (tiles). `jam`: minutes of stepping round each other before someone
 *  squeezes past anyway, draining at `jamDrain` a minute while they walk freely. `hostJam`: the same for somebody showing
 *  you the way, who you stand and wait for: they step round you once, then squeeze past. */
export const BODIES = { side: 0.6, pass: 4, car: 0.35, jam: 3, hostJam: 0.7, jamDrain: 0.1 };
const onTile = (a: Pos, b: Pos) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;
/** Hunters standing on the street in this district (not mid-climb): solid to runners. */
const streetHunters = (s: SimState) => huntersHere(s).filter((h) => !hz(h) && !h.climb);
const runnerHere = (s: SimState) => !onRoof(s) && !runnerHidden(s) && !s.runner.sleep;
/** Someone other than `self` stands on tile `p` (you count too, unless you're `self`). Hunters only block runners. */
export function solidAt(s: SimState, p: Pos, self?: Mover): boolean {
  const r = s.runner;
  // Up on a roof nobody stands in your way, and you're in nobody's.
  if (self === r && onRoof(s)) return false;
  if (self !== r && runnerHere(s) && onTile(r.pos, p)) return true;
  // Traffic (owner QA, Dec 2026): nobody walks through a car; people wait at the curb while it passes.
  if (s.traffic && vehicleAt(s.traffic, p, BODIES.car)) return true;
  // The guests of a club or a lecture (guests.ts), while it is open.
  if (guestAt(grid(s), p, hour(s.t))) return true;
  // The people who block a step here: awake locals out on the street (not the one you spend the night with) and the other
  // hackers' bodies in this district.
  // Whoever works in a room lets you squeeze past: its aisles are one tile wide (decision 223).
  const lets = (n: Npc) => self === r && !!n.staff && onShift(n, s.t) && dist(n.pos, n.staff.post) < 10;
  for (const n of s.npcs) if (n && n !== self && onTile(n.pos, p) && !lets(n) && s.stay?.npc !== n.id && !npcInBed(s, n)) return true;
  for (const x of s.rivals ?? []) if (x.d === s.d && x.body && x.body !== self && onTile(x.body.pos, p)) return true;
  const runs = self === r || (!!self && (s.rivals ?? []).some((x) => x.body === self));
  return runs && streetHunters(s).some((h) => onTile(h.pos, p));
}
/** For a hunter on the street: a runner stands on tile `p` (you, or another hacker's body here). Cars are handled apart. */
export function runnerAt(s: SimState, p: Pos): boolean {
  if (runnerHere(s) && onTile(s.runner.pos, p)) return true;
  return (s.rivals ?? []).some((x) => x.d === s.d && !!x.body && !x.body.z && x.body.caughtAt === undefined && onTile(x.body.pos, p));
}
/** A free neighbouring tile that still heads for `to`, for stepping round someone in the way. */
function sidestep(g: Grid, m: Mover, to: Pos, solid: (p: Pos) => boolean): Pos | null {
  let best: Pos | null = null, bd = Infinity;
  for (const d of DIRS8) {
    const n = { x: m.pos.x + d.x, y: m.pos.y + d.y };
    if (!g.canStep(m.pos, n) || solid(n)) continue;
    const k = dist(n, to);
    if (k < dist(m.pos, to) + 1 && k < bd) { bd = k; best = n; }
  }
  return best;
}
/** `step`, for someone solid among solid people: held up by whoever stands on the next tile, they step round, and squeeze
 *  past only once they've waited BODIES.pass. Someone on the last tile of the walk: they're there (as close as it gets). */
export function walk(s: SimState, m: Mover, speed: number, dt: number, solid: (p: Pos) => boolean = (p) => solidAt(s, p, m)) {
  if (m.path.length && solid(m.path[0])) {
    if (m.path.length === 1) { m.path = []; m.progress = 0; m.blocked = 0; return; }
    m.blocked = (m.blocked ?? 0) + dt;
    // Two who keep stepping round each other in a narrow spot (each wants where the other stands) build up `jam`,
    // which only drains slowly, so one of them squeezes past in the end instead of dancing all night.
    m.jam = (m.jam ?? 0) + dt;
    const host = !!s.escort && s.escort.npc !== null && m === s.npcs[s.escort.npc];
    if (m.blocked < BODIES.pass && m.jam < (host ? BODIES.hostJam : BODIES.jam)) {
      m.progress = 0;
      if (m.blocked >= BODIES.side) {
        const g = m === s.runner ? rgrid(s) : grid(s), end = m.path[m.path.length - 1], side = sidestep(g, m, m.path[1], solid);
        if (side) { m.path = [side, ...g.path(side, end)]; m.blocked = 0; step(m, speed, dt); }
      }
      return;
    }
  }
  m.blocked = 0;
  if (m.jam) m.jam = Math.max(0, m.jam - dt * BODIES.jamDrain);
  step(m, speed, dt);
}
// Progress carries over a re-plan (hunters re-plan every game minute mid-chase), so no partial step is lost.
export const goTo = (g: Grid, m: Mover, to: Pos) => { m.path = g.path(m.pos, g.nearestWalkable(to)); if (!m.path.length) m.progress = 0; };
/** Behind the locked door of a restroom (decision 223). */
export const inRestroom = (s: SimState) => s.runner.idle?.verb === 'restroom';
export const runnerHidden = (s: SimState) => !!s.stay || s.runner.sleep?.quality === 'couch' || s.runner.hiding || inRestroom(s) || !!s.travel || s.onboard?.phase === 'drive' || stowedAway(s.onboard, s.t);
/** Hunters who chased you are still on their way into the district you are in, or ride the metro with you (follow.ts). */
export const followed = (s: SimState) => !!s.follow?.by.length;
export const inChase = (s: SimState) => followed(s) || s.hunters.some((h) => h.district === s.d && h.mode === 'chase');
/** The one answer to "are they still after me?": a hunter has you in sight, one hunts you but can't see you, one is getting
 *  suspicious, or nobody is after you. While any hunter here chases it is never `safe`, whatever their suspicion says. */
export type Threat = 'hunted' | 'dodging' | 'watched' | 'safe';
export function threat(s: SimState): Threat {
  let top: Threat = followed(s) ? 'dodging' : 'safe';
  for (const h of s.hunters) {
    if (h.district !== s.d) continue;
    if (h.mode === 'chase') { if (h.saw) return 'hunted'; top = 'dodging'; } else if (h.suspicion >= 50 && top === 'safe') top = 'watched';
  }
  return top;
}
/** Bedtime (22:00–07:00): people walk to their own door and go in. Inside they can't be seen, met, or questioned. */
export const bedtime = (tm: number) => { const h = hour(tm); return h >= 22 || h < 7; };
/** Not everybody gets up at once: the last one steps out this long after seven (game minutes). */
export const RISE = 50;
/** In bed, or on the way there: from ten till they get up. */
export const nightFor = (n: Npc, tm: number) => bedtime(tm) || (((tm % DAY) + DAY) % DAY) - 7 * 60 < Math.floor(hash(n.id, n.district, 71) * RISE);
/** At work: whoever runs a room is at their post, and not in bed, for as long as it says (decision 223). */
export const onShift = (n: Npc, tm: number) => !!n.staff && within((((tm / 60) % 24) + 24) % 24, n.staff.shift);
/** A worker's day (decision 223): minutes at the door before opening, stepping out before closing, and locking up after it. */
export const ROUTINE = { early: 10, out: 18, lock: 5, pace: 0.7 };
/** Out of the house for work: from setting off for it until the door is locked behind them. */
export const working = (n: Npc, tm: number) => {
  if (!n.staff) return false;
  const [a, b] = n.staff.shift, lead = Math.min(n.staff.lead + ROUTINE.early, 1435 - (((b - a) * 60 + 1440) % 1440));
  return (((tm - a * 60 + lead) % DAY) + DAY) % DAY < lead + (((b - a) * 60 + 1440) % 1440 || 1440) + (n.staff.step ? ROUTINE.lock : 0);
};
/** The street tile at a person's front door (home is the house cell itself). */
const doors = new WeakMap<Npc, { home: Pos; door: Pos }>();
export const doorOf = (n: Npc) => {
  const c = doors.get(n);
  if (c && c.home === n.home) return c.door;
  const door = CITY[n.district].grid.nearestWalkable(n.home);
  doors.set(n, { home: n.home, door });
  return door;
};
/** Indoors at home: everybody at night, and whoever runs a room until they leave for work again. */
export const npcInBed = (s: SimState, n: Npc) => (nightFor(n, s.t) || !!n.staff || (!!n.inside && s.t >= n.inside[0] && s.t < n.inside[1])) && !working(n, s.t) && dist(n.pos, doorOf(n)) < (n.inside ? 3 : 1.5) && s.escort?.npc !== n.id && s.goal?.npc !== n.id && s.stay?.npc !== n.id && s.talk?.npc !== n.id;
export function note(s: SimState, kind: LogKind, text: string, extra: Partial<LogEntry> = {}) {
  s.log.push({ t: s.t, d: s.d, kind, text, ...extra });
}
