// The opening (intro and hideout, played in the 3D world) and the end-of-run debrief (decision 66).
import { CITY } from './city';
import * as sfx from './audio';
import { CLUES, CatchScene, exitAt, LogEntry, SURVIVE_DAYS, SimState, clock, dayOf, hour } from './sim';
import { t, localize } from './i18n';
import { lineAt, type Beat, type Line, type Script } from './cinescript';

export const esc = (tm: string) => tm.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const HACKER = '#d42bb8';

// ---------- the crew (decision 154) ----------
/** Every run starts in the crew's hideout: four hackers, four identical sticks, one of them real. Nobody says whose, so
 *  nobody caught can give it away, and the corp has to hunt all four. The first intro tells why; a run's opening never tells
 *  it again. It is a shell game and two lines about what happened last time (docs/cinematics.md), then the street. */
export type RunScene = 'first' | 'caught' | 'nemesis' | 'collapsed' | 'won' | 'last' | 'again' | 'shuffle';
/** Each scene's exchanges: one asks or jabs, another turns it. `{0}` is the hunter who knows your face. */
export const RUN_LINES: Record<RunScene, [string, string][]> = localize({
  /** Your first run, when the intro was skipped: the one rule you need. */
  first: [["One's real. Three are blank.", "Whose? Don't tell me."]],
  /** They caught you last time: they got a blank, so the crew goes again. The one scene where you answer. */
  caught: [
    ['They let you go?', 'They only wanted the stick.'], ['So what did they get?', "A blank. You're welcome."], ['Did you talk?', 'I know nothing. Handy.'],
    ['You owe me a stick.', 'You owe me a lawyer.'], ['How was the van?', 'Smelled of feet. Shuffle.'], ['That was a short trip.', 'Longer one today.'],
  ],
  nemesis: [['{0} asked about you.', 'Then be somebody else.'], ['{0} has your photo up.', 'Wear a better face.'], ['{0} says hi.', 'Say nothing back.']],
  /** You ran dry last time. */
  collapsed: [['You fainted. In the street.', 'Drink something. Then run.'], ['Did you eat today?', 'Coffee is not food.'], ['We carried you home.', 'You snore. Pack water.']],
  /** You got a copy out: it has to happen again. */
  won: [['It got out. They buried it.', 'Then we send another.'], ['One paper ran it. Page nine.', 'Get us page one.']],
  /** Two are out. */
  last: [['Two out. One more breaks it.', 'So today they try harder.'], ['Nobody can bury three.', "Then don't drop it."]],
  /** Your old crew, back for New Game+ (decision 151). */
  again: [['Missed me?', 'Missed your cooking? No.'], ['We were supposed to retire.', 'From what? This is fun.'], ['Same four idiots.', 'Bigger city this time.']],
  /** Nothing to talk about: the shell game itself. */
  shuffle: [['Watch the sticks.', "Better: don't."], ['Now even I lost it.', "That's the idea."], ['Lucky one goes first.', 'Nobody knows who that is.'], ['Loser buys noodles.', 'Loser buys bail.']],
});
/** On the street, before the countdown: the loop on camera 7 runs out. */
export const CAMS_LINES = localize(['Cams loop back in three…', 'Street cams back in three…', 'Loop ends in three…', 'Blind spot closes in three…', 'Drones up in three. Ready?', 'Feed comes back in three…', 'On my count. Three…']);
/** What a run's opening knows about the run before it. `old`: your old crew is back (New Game+). `copies`: how many got out. */
export type RunPast = { runs: number; last?: 'win' | 'caught' | 'collapsed'; copies: number; old: boolean; nemesis?: string };
/** This run's scene and lines, from its past and its seed (no dice of the game's): what matters most is said first. */
export function runScene(seed: number, past: RunPast): { kind: RunScene; lines: [string, string, string]; answers: number; back: boolean } {
  const roll = (k: number, n: number) => (Math.abs(Math.imul(seed + k, 0x9e3779b1)) >>> 7) % n;
  const kind: RunScene = past.runs === 0 && !past.old ? 'first'
    : past.old && past.copies === 0 && past.last === 'win' ? 'again'
    : past.last === 'win' ? (past.copies >= 2 ? 'last' : 'won')
    : past.last === 'collapsed' ? 'collapsed'
    : past.last === 'caught' ? (past.nemesis && roll(5, 3) === 0 ? 'nemesis' : 'caught') : 'shuffle';
  const [a, b] = RUN_LINES[kind][roll(1, RUN_LINES[kind].length)], fill = (x: string) => x.replace('{0}', past.nemesis ?? '');
  // Caught or carried home: you come in through the door to the others at the table.
  return { kind, answers: kind === 'caught' ? 1 : 2, lines: [fill(a), fill(b), CAMS_LINES[roll(3, CAMS_LINES.length)]], back: past.last === 'caught' || past.last === 'collapsed' };
}

// ---------- one moving camera (intro rework) ----------
/** A camera key: [ms, x, z, zoom]. */
export type CamKey = [number, number, number, number];
/** The camera along its keys as one move with no stops: a cubic Hermite through every key, its speed there set by the keys
 *  either side (zoom in log space), at rest only at the first and the last key. No cuts, no stop-and-go at the beats. Pure. */
export function camAlong(keys: CamKey[], ms: number): { x: number; z: number; zoom: number } {
  const n = keys.length, tm = Math.min(keys[n - 1][0], Math.max(keys[0][0], ms));
  let i = 0;
  while (i < n - 2 && tm >= keys[i + 1][0]) i++;
  const P = (k: number) => [keys[k][1], keys[k][2], Math.log(keys[k][3])];
  const tan = (k: number) => k <= 0 || k >= n - 1 ? [0, 0, 0] : P(k + 1).map((v, j) => (v - P(k - 1)[j]) / (keys[k + 1][0] - keys[k - 1][0]));
  const h = keys[i + 1][0] - keys[i][0] || 1, s = (tm - keys[i][0]) / h, s2 = s * s, s3 = s2 * s;
  const a = P(i), b = P(i + 1), ma = tan(i), mb = tan(i + 1);
  const v = a.map((_, j) => (2 * s3 - 3 * s2 + 1) * a[j] + (s3 - 2 * s2 + s) * h * ma[j] + (-2 * s3 + 3 * s2) * b[j] + (s3 - s2) * h * mb[j]);
  return { x: v[0], z: v[1], zoom: Math.exp(v[2]) };
}

// ---------- the hideout as one take (decision 159, intro rework) ----------
/** The server room plays as one camera move in the world renderer (stage3d.ts), then the camera walks out into the street
 *  with no cut. Everything here is pure data of the clock `ms` since the hideout began; tests step through it.
 *  Local units are map cells with the origin at the spot just inside the door (`hideout.inside`). */
export const HIDEOUT_MS = 4200;
/** The beats of the take (named for what it is on; the camera never cuts between them). */
export type HideoutShot = { id: 'shuffle' | 'loop' | 'grab' | 'door'; from: number; to: number };
export const HIDEOUT_SHOTS: HideoutShot[] = [
  { id: 'shuffle', from: 0, to: 1750 }, { id: 'loop', from: 1750, to: 2650 }, { id: 'grab', from: 2650, to: 3000 }, { id: 'door', from: 3000, to: HIDEOUT_MS },
];
/** When its two lines are up, and which seat says them: two of the crew, or you (seat 1) when it is you they ask (`answers`). */
export const HIDEOUT_LINES: Omit<Line, 'text'>[] = [{ who: 0, at: 150, to: 1750 }, { who: 2, at: 1850, to: 3500 }];
/** A run's opening as a script, for the check (cinescript.ts). */
export const hideoutScript = (kind: RunScene, k = 0): Script => ({ name: `run:${kind}${k + 1}`, beats: [{ id: 'hideout', ms: HIDEOUT_MS, link: 'open', lines: HIDEOUT_LINES.map((l, i) => ({ ...l, text: RUN_LINES[kind][k][i] })) }] });
/** The camera's keys, the other way round from the intro's: it opens on the hands over the table and pulls back until the
 *  loop runs on the big screen, then goes out of the door onto the street's opening camera (zoom 1.5, on the door). */
export const HIDEOUT_CAM: CamKey[] = [
  [0, -4.1, -4.5, 2.4], [1300, -3.9, -4.5, 2.0], [2400, -3.4, -4.7, 1.35], [3000, -2.6, -3.3, 1.3], [HIDEOUT_MS, 0, 0, 1.5],
];
/** Where the four stand, left to right, behind the table (you are second), and the table's sticks. */
export const HIDEOUT_SEATS: [number, number][] = [[-4.75, -4.5], [-3.85, -4.5], [-2.95, -4.5], [-2.05, -4.5]];
/** The server-room table (the one with the USB sticks), local cells: its drawn top and its height. stage3d draws it from this. */
export const HIDEOUT_TABLE = { x0: -5.3, x1: -1.5, z0: -3.95, z1: -3.25, h: 0.36 };
/** How far a figure keeps from the table's edge (its body half-width, about what a street prop's footprint keeps). */
export const TABLE_CLEAR = 0.28;
/** The table as a collision box: its footprint grown by a body's half-width, so a figure's centre never comes nearer. */
export const tableBox = (m = TABLE_CLEAR) => ({ x0: HIDEOUT_TABLE.x0 - m, x1: HIDEOUT_TABLE.x1 + m, z0: HIDEOUT_TABLE.z0 - m, z1: HIDEOUT_TABLE.z1 + m });
type Box2 = { x0: number; x1: number; z0: number; z1: number };
/** Does the segment a→b pass through the inside of box b (touching an edge or corner doesn't count)? */
export function crossesBox(a: [number, number], b: [number, number], q: Box2): boolean {
  const e = 1e-6, dx = b[0] - a[0], dz = b[1] - a[1];
  let t0 = 0, t1 = 1;
  // Liang-Barsky against the box shrunk by e, so a walk along an edge or round a corner is clear.
  for (const [p, d0] of [[-dx, a[0] - q.x0 - e], [dx, q.x1 - e - a[0]], [-dz, a[1] - q.z0 - e], [dz, q.z1 - e - a[1]]]) {
    if (Math.abs(p) < 1e-12) { if (d0 < 0) return false; continue; }
    const r = d0 / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t1 - t0 > 1e-9;
}
const dist2 = (a: [number, number], b: [number, number]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** The shortest walk from a to b that keeps out of the table's collision box: straight when it can, else round its corners. */
export function routeAroundTable(a: [number, number], b: [number, number], q: Box2 = tableBox()): [number, number][] {
  if (!crossesBox(a, b, q)) return [a, b];
  const nodes: [number, number][] = [a, b, [q.x0, q.z0], [q.x1, q.z0], [q.x1, q.z1], [q.x0, q.z1]];
  const n = nodes.length, d = nodes.map(() => Infinity), prev = nodes.map(() => -1), done = nodes.map(() => false);
  d[0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && d[i] < Infinity && (u < 0 || d[i] < d[u])) u = i;
    if (u < 0 || u === 1) break;
    done[u] = true;
    for (let v = 0; v < n; v++) if (!done[v] && !crossesBox(nodes[u], nodes[v], q)) {
      const w = d[u] + dist2(nodes[u], nodes[v]);
      if (w < d[v]) { d[v] = w; prev[v] = u; }
    }
  }
  if (prev[1] < 0) return [a, b];
  const out: [number, number][] = [];
  for (let i = 1; i >= 0; i = prev[i]) out.unshift(nodes[i]);
  return out;
}
/** How close two of the crew may stand, centre to centre, in cells: about a body's width plus a hand, so nobody clips. */
export const CREW_GAP = 0.5;
/** Keeps the crew apart (a few rounds of pushing every pair that is too close apart, half each way) and, when given, out
 *  of a collision box. Pure and smooth in its inputs, so figures ease apart instead of jumping. Returns new points. */
export function separate<T extends { x: number; z: number }>(pts: T[], gap = CREW_GAP, box: Box2 | null = null): T[] {
  const out = pts.map((p) => ({ ...p }));
  const outOfBox = (p: { x: number; z: number }) => {
    if (!box || p.x <= box.x0 || p.x >= box.x1 || p.z <= box.z0 || p.z >= box.z1) return;
    const d = [p.x - box.x0, box.x1 - p.x, p.z - box.z0, box.z1 - p.z], m = Math.min(...d);
    if (m === d[0]) p.x = box.x0; else if (m === d[1]) p.x = box.x1; else if (m === d[2]) p.z = box.z0; else p.z = box.z1;
  };
  for (let round = 0; round < 24; round++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j];
      let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= gap - 1e-9) continue;
      // Standing on the same spot: split them along x by seat order, so it is the same every frame.
      if (d < 1e-6) { dx = 1; dz = 0.37; d = Math.hypot(dx, dz); }
      const push = (gap - d) / 2 + 1e-4, ux = dx / d, uz = dz / d;
      a.x -= ux * push; a.z -= uz * push; b.x += ux * push; b.z += uz * push; moved = true;
    }
    out.forEach(outOfBox);
    if (!moved) break;
  }
  return out;
}
/** Where a figure is `w` (0..1) of the way along a route, and which way it faces (1 right, -1 left) on that leg. */
export function alongRoute(r: [number, number][], w: number): { x: number; z: number; dx: number } {
  const L = r.slice(1).reduce((s, p, i) => s + dist2(r[i], p), 0);
  let left = Math.max(0, Math.min(1, w)) * L;
  for (let i = 1; i < r.length; i++) {
    const l = dist2(r[i - 1], r[i]);
    if (left <= l || i === r.length - 1) { const e = l > 0 ? Math.min(1, left / l) : 1; return { x: r[i - 1][0] + (r[i][0] - r[i - 1][0]) * e, z: r[i - 1][1] + (r[i][1] - r[i - 1][1]) * e, dx: r[i][0] - r[i - 1][0] }; }
    left -= l;
  }
  return { x: r[0][0], z: r[0][1], dx: 0 };
}
/** Which near wall of the set the door is in: 'e' the near right (+x), 's' the near left (+z). The set's back walls are -x
 *  and -z, so a hideout whose real door faces either of those still gets the near right (sim.ts prefers 'e' and 's'). */
export type DoorSide = 'e' | 's';
/** The side for a door facing (door cell minus the cell inside it). */
export const doorSide = (f: [number, number] | null | undefined): DoorSide => (f && f[0] === 0 && f[1] > 0 ? 's' : 'e');
/** Where seat k lines up at the door before stepping out: just inside it, one behind the other along the way out. */
export const doorSpot = (side: DoorSide, k: number): [number, number] => { const d = 0.1 - k * CREW_GAP * 1.1; return side === 's' ? [0, d] : [d, 0]; };
/** Where they end up when the shot is over: just inside the door (the game swaps in the real street spots). */
export const HIDEOUT_EXITS: [number, number][] = [[0.5, -0.5], [0, 0], [0.5, 0.5], [-0.5, 0.5]];
export type HideoutFrame = {
  ms: number; shot: number; id: HideoutShot['id']; u: number;
  cam: { x: number; z: number; zoom: number };
  /** The corp trace on the big screen (the intro's alarm; a run has none). */
  trace: number; alarm: boolean;
  /** The big screen: the loop going onto camera 7. */
  screen: { title: string; pct: number; note: string } | null;
  /** Sticks still on the table (the four of you grab one each), and where the shell game has moved each one. */
  sticks: boolean[]; stickAt: [number, number][];
  /** 0..1 the crew heading for the door. */
  leave: number;
  seats: { x: number; z: number; face: 1 | -1; moving: boolean }[];
  /** Who speaks (seat index) and how loud the bubble is, or null. Lines are `runScene`'s first two. */
  say: { line: 0 | 1; seat: number; op: number } | null;
  /** 0 the room stands, 1 it has sunk into the street under the camera. */
  sink: number;
  /** The last frame: the street takes over. */
  done: boolean;
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeIO = (x: number) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x));
/** The shell game: which two places swap, and when. Nobody could follow it, which is the point. */
const SWAPS: [number, number][] = [[0, 1], [2, 3], [1, 2], [0, 3], [1, 2]];
const SWAP_MS = 300, SWAP_FROM = 150;
/** The shell game at `ms`: how far each stick is from its own place ([x, z] in cells) and the place it is at or going to. Pure. */
export function shuffleAt(ms: number): { at: [number, number][]; slot: number[] } {
  const slot = [0, 1, 2, 3], X = HIDEOUT_SEATS.map((p) => p[0]), at = slot.map((): [number, number] => [0, 0]);
  SWAPS.forEach(([a, b], n) => {
    const u = clamp01((ms - SWAP_FROM - n * SWAP_MS) / SWAP_MS);
    if (u <= 0) return;
    const i = slot.indexOf(a), j = slot.indexOf(b), e = easeIO(u), arc = Math.sin(u * Math.PI) * 0.16;
    at[i] = [X[a] + (X[b] - X[a]) * e - X[i], arc]; at[j] = [X[b] + (X[a] - X[b]) * e - X[j], -arc];
    slot[i] = b; slot[j] = a;
  });
  return { at, slot };
}
/** The hideout at `ms`. `exits`: the four spots they leave to (seat order), relative to the origin. `back`: you only come in
 *  now (they had you, or you were carried home), to the three at the table. */
export function hideoutFrame(ms: number, exits: [number, number][] = HIDEOUT_EXITS, side: DoorSide = 'e', back = false): HideoutFrame {
  const tm = Math.min(HIDEOUT_MS, Math.max(0, ms));
  const shot = Math.max(0, HIDEOUT_SHOTS.findIndex((x) => tm < x.to));
  const sh = HIDEOUT_SHOTS[tm >= HIDEOUT_MS ? HIDEOUT_SHOTS.length - 1 : shot], u = clamp01((tm - sh.from) / (sh.to - sh.from));
  const cam = camAlong(HIDEOUT_CAM, tm);
  const leave = easeIO(clamp01((tm - 3000) / 1200));
  const seats = HIDEOUT_SEATS.map(([x, z], k) => {
    if (back && k === 1 && leave <= 0) {
      const w = easeIO(clamp01(tm / 1900)), p = alongRoute(routeAroundTable(doorSpot(side, 0), [x, z]), w);
      return { x: p.x, z: p.z, face: (w < 1 ? (p.dx < 0 ? -1 : 1) : 1) as 1 | -1, moving: w > 0 && w < 1 };
    }
    // Round the table to the door, then out of it to their spot.
    const w = clamp01(leave * 1.4 - k * 0.12), to = exits[k] ?? HIDEOUT_EXITS[k], p = alongRoute([...routeAroundTable([x, z], doorSpot(side, k)), to], w);
    return { x: p.x, z: p.z, face: (w > 0 ? (p.dx < 0 ? -1 : 1) : k < 2 ? 1 : -1) as 1 | -1, moving: w > 0 && w < 1 };
  });
  const apart = separate(seats, CREW_GAP, tableBox());
  const line = HIDEOUT_LINES.findIndex((l) => tm >= l.at && tm < l.to), L = HIDEOUT_LINES[line];
  const say = L ? { line: line as 0 | 1, seat: L.who as number, op: clamp01(Math.min((tm - L.at) / 160, (L.to - tm) / 160)) } : null;
  const mix = shuffleAt(tm), pct = Math.round(100 * easeIO(clamp01((tm - 500) / 1800)));
  return {
    ms: tm, shot: tm >= HIDEOUT_MS ? HIDEOUT_SHOTS.length - 1 : shot, id: sh.id, u, cam,
    trace: 0, alarm: false, screen: { title: 'cam07.loop', pct, note: pct >= 100 ? t('LOOPED') : '' },
    // Each takes the stick that ended up in front of them.
    sticks: mix.slot.map((at) => !(tm > 2650 + at * 90)), stickAt: mix.at, leave, seats: apart, say,
    sink: sh.id === 'door' ? easeIO(clamp01((u - 0.4) / 0.55)) : 0, done: tm >= HIDEOUT_MS,
  };
}

// ---------- the intro as one take (decision 162, reworked) ----------
/** How the hunt began, told once, in six beats by one camera that never cuts. The story is the crew's, not the narrator's:
 *  they open a file that shouldn't exist, their own four names are the last on it, so they take it with them on four sticks;
 *  but camera 7 sees them at the door, and nobody can tell who has it, so the corp hunts all four; so they wait for daylight
 *  and a crowd, which is the game. Why each beat is there: docs/cinematics.md. Pure data of the ms since the intro began;
 *  tests step through it. Local units are map cells around the spot just inside the hideout's door. */
export type IntroBeat = Beat & { id: 'file' | 'names' | 'copy' | 'cam7' | 'hunt' | 'plan' };
export const INTRO_SHOTS: IntroBeat[] = localize([
  { id: 'file', ms: 5600, link: 'open', lines: [
    { who: 'sub', at: 300, to: 3600, text: "23:47. You open a file the corp swears doesn't exist." },
    { who: 0, at: 3800, to: 5400, text: 'Names. Hundreds of names.' } ] },
  { id: 'names', ms: 5600, link: 'but', lines: [
    { who: 2, at: 150, to: 1750, text: 'All of them erased.' },
    { who: 3, at: 2700, to: 4100, text: 'Wait. The last four…' },
    { who: 0, at: 4200, to: 5550, text: "That's us." } ] },
  { id: 'copy', ms: 6600, link: 'therefore', lines: [
    { who: 2, at: 150, to: 1750, text: 'Midnight. Thirteen minutes.' },
    { who: 0, at: 1950, to: 3750, text: 'Four sticks. One gets the file.' },
    { who: 3, at: 4100, to: 5600, text: "Don't say whose. Run!" } ] },
  { id: 'cam7', ms: 5600, link: 'but', lines: [
    { who: 'corp', at: 700, to: 2300, text: 'Camera 7. Four of them.' },
    { who: 'corp', at: 2450, to: 4050, text: 'Which one has the file?' },
    { who: 0, at: 4200, to: 5550, text: 'Camera! Back inside!' } ] },
  { id: 'hunt', ms: 6200, link: 'therefore', lines: [
    { who: 'corp', at: 200, to: 1900, text: "Can't tell. Hunt all four." },
    { who: 'sub', at: 2600, to: 6000, text: 'So you wait for daylight, and a crowd to vanish into.' } ] },
  { id: 'plan', ms: 5400, link: 'therefore', lines: [
    { who: 'sub', at: 400, to: 5200, text: `${CLUES} key shards open the way out. Stay free until ${exitAt()}.` } ] },
]);
export const introScript = (): Script => ({ name: 'intro', beats: INTRO_SHOTS });
/** The file on the big screen: people the corp has erased, by last name, and how many of them scroll past before you. */
export const ERASED = ['Okafor', 'Lindqvist', 'Marchetti', 'Haddad', 'Novak', 'Ferreira', 'Tanaka', 'Weiss', 'Dubois', 'Kowalski', 'Osei', 'Petrov', 'Yilmaz', 'Sorensen', 'Castillo', 'Nguyen', 'Brandt', 'Moreau', 'Silva', 'Adeyemi'];
/** Rows the screen shows at once. */
export const LIST_ROWS = 4;
/** When beat k begins, from the start of the intro. */
export const introStart = (k: number) => INTRO_SHOTS.slice(0, Math.max(0, k)).reduce((a, b) => a + b.ms, 0);
export const INTRO_MS = introStart(INTRO_SHOTS.length);
/** The four hoods of the comic when no run is set up: you (magenta), then Ice, Acid and Gold. */
export const INTRO_CREW = [HACKER, '#2bb3d4', '#7fcf2b', '#d4a12b'];
/** Where the street beats play: the four street spots (seat order) and where the hunters are, both relative to the origin. */
export type IntroPlace = { exits: [number, number][]; hunt: [number, number]; side?: DoorSide };
const INTRO_PLACE: IntroPlace = { exits: [[1.5, -1], [2, 0], [1.5, 1], [1, 0.5]], hunt: [4, 2], side: 'e' };
export type IntroFrame = Pick<HideoutFrame, 'cam' | 'trace' | 'alarm' | 'sticks' | 'leave' | 'seats' | 'sink'> & {
  id: IntroBeat['id']; shot: number; ms: number; u: number;
  /** The file on the big screen: its first row up, and whether it has stopped on the four of you. */
  list: { row: number; hit: boolean } | null;
  /** The big screen's text when it is neither the file nor the trace: the copy. */
  screen: { title: string; pct: number; note: string } | null;
  /** Shards on the table (none in this cut: the plan is told over the city) and how open the door is. */
  shards: number; door: number;
  /** Camera 7: the lock box scale (1.6 → 1) and opacity, 0 outside that beat. */
  lock: { k: number; op: number };
  /** The crew's opacity (they go to ground behind the shop) and the hunters fading in, 0..1. */
  crew: number; hunters: number;
  /** The light: night 0..1 and the clock it is set to (the night runs to morning as the camera climbs out). */
  night: number; hour: number;
  /** 0..1 the plan card (shards, the backdoor, the days) coming up over the city. */
  plan: number;
};
const ixy = (a: [number, number], b: [number, number], e: number): [number, number] => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
/** On the street the four walk out one by one until camera 7's beat reaches `INTRO_TURN` ms, then run back in. */
export const INTRO_TURN = 4300;
/** The camera's keys for a place: in from the room to the names on the screen, back to the table as they decide, out of the
 *  door with them, in on camera 7's lock, then up and out over the district as they go to ground. */
export function introCam(p: IntroPlace = INTRO_PLACE): CamKey[] {
  const c = p.exits.reduce((a, e) => [a[0] + e[0] / p.exits.length, a[1] + e[1] / p.exits.length], [0, 0]);
  const S = (k: number) => introStart(k), wide = ixy([c[0], c[1]], p.hunt, 0.6), far = ixy([c[0], c[1]], p.hunt, 0.8);
  return [
    [0, -3, -3.4, 0.95], [S(0) + 3600, -3.6, -4.8, 1.2], [S(1) + 2200, -4.6, -6.7, 1.4], [S(1) + 4400, -4.6, -6.65, 1.45], [S(2) + 1800, -3.4, -4.6, 1.6],
    [S(2) + 4400, -3, -4, 1.5], [S(2) + 5900, -0.6, -0.8, 1.7], [S(3) + 500, c[0] * 0.3, c[1] * 0.3, 2.1],
    [S(3) + 3400, c[0] + 0.1, c[1] + 0.1, 2.5], [S(4) + 600, c[0] * 0.6, c[1] * 0.6, 2.1], [S(4) + 4600, wide[0], wide[1], 1.05], [INTRO_MS, far[0], far[1], 0.95],
  ];
}
/** Intro beat `shot` at `ms` since it began (clamped to its hold). `place`: where the street beats play. */
export function introFrame(shot: number, ms: number, reducedMotion = false, place: IntroPlace = INTRO_PLACE): IntroFrame {
  const k = Math.max(0, Math.min(INTRO_SHOTS.length - 1, shot)), sh = INTRO_SHOTS[k], tm = Math.min(sh.ms, Math.max(0, ms));
  const u = clamp01(tm / sh.ms), T = introStart(k) + tm;
  // Reduced motion: the camera holds still for the beat (on its middle); everything else plays.
  const cam = camAlong(introCam(place), reducedMotion ? introStart(k) + sh.ms * 0.5 : T);
  const seat = (i: number) => ({ x: HIDEOUT_SEATS[i][0], z: HIDEOUT_SEATS[i][1], face: (i < 2 ? 1 : -1) as 1 | -1, moving: false });
  let seats = HIDEOUT_SEATS.map((_, i) => seat(i)), sink = 0, trace = 0, alarm = false, door = 0;
  let screen: IntroFrame['screen'] = null, list: IntroFrame['list'] = null;
  let lock = { k: 1.6, op: 0 }, crew = 1, hunters = 0, night = 0.4, hour = STAGE_HOUR_, plan = 0;
  const sticks = [false, false, false, false], N = ERASED.length;
  if (sh.id === 'file') {
    // The file opens and the names start to run.
    list = { row: Math.floor(8 * clamp01((tm - 1200) / 4400) ** 1.5), hit: false };
  } else if (sh.id === 'names') {
    // They run out, and it stops on the four of you.
    const e = clamp01(tm / 2300);
    list = { row: Math.min(N, 8 + Math.floor((N - 8) * (1 - (1 - e) ** 2) + 1e-6)), hit: tm >= 2400 };
  } else if (sh.id === 'copy') {
    // So it goes onto a stick, among three blanks; the copy is what trips the alarm. One each, and out; the room sinks into
    // the night street under the camera.
    const pct = Math.round(100 * easeIO(clamp01((tm - 300) / 3200)));
    alarm = tm >= 3900 && tm < 6100; trace = alarm ? 100 : 0;
    if (!alarm) screen = { title: 'erased.list', pct, note: pct >= 100 ? t('COPIED') : '' };
    sticks.forEach((_, i) => { sticks[i] = tm > 1900 + i * 200 && !(tm > 4300 + i * 120); });
    door = clamp01((tm - 4200) / 500);
    const lv = easeIO(clamp01((tm - 4600) / 1500));
    seats = HIDEOUT_SEATS.map(([x, z], i) => {
      const w = clamp01(lv * 1.4 - i * 0.12), to = doorSpot(place.side ?? 'e', i), p = alongRoute(routeAroundTable([x, z], to), w);
      return { x: p.x, z: p.z, face: (w > 0 ? (p.dx < 0 ? -1 : 1) : i < 2 ? 1 : -1) as 1 | -1, moving: w > 0 && w < 1 };
    });
    sink = easeIO(clamp01((tm - 5300) / 1250)); night = 0.4 + 0.5 * sink;
  } else {
    sink = 1; door = 1;
    // Out on the street, one after the other, until they see the camera; then back in the way they came.
    const T3 = T - introStart(3);
    seats = HIDEOUT_SEATS.map((_, i) => {
      const w = easeIO(clamp01((T3 - i * 350) / 2600)) * (1 - easeIO(clamp01((T3 - INTRO_TURN - i * 120) / 1800))), from = doorSpot(place.side ?? 'e', i), to = place.exits[i] ?? from;
      return { x: from[0] + (to[0] - from[0]) * w, z: from[1] + (to[1] - from[1]) * w, face: 1 as const, moving: w > 0 && w < 1 };
    });
    night = 0.9;
    if (sh.id === 'cam7') {
      const lk = clamp01((tm - 1500) / 500);
      lock = { k: 1.6 - 0.6 * lk, op: clamp01(lk / 0.6) * (1 - clamp01((tm - INTRO_TURN + 100) / 250)) };
    } else {
      // Up and out over the district: they have gone to ground, the hunters come out, and the night runs to morning.
      const T4 = T - introStart(4), e = easeIO(clamp01((T4 - 800) / 4600));
      crew = 1 - clamp01((T4 - 900) / 700);
      hunters = clamp01((T4 - 1200) / 1400);
      night = 0.9 * (1 - e); hour = (STAGE_HOUR_ + (32.2 - STAGE_HOUR_) * e) % 24;
      if (sh.id === 'plan') plan = clamp01(tm / 500);
    }
  }
  // Nobody stands inside anybody, or (while the room stands) inside the table.
  seats = separate(seats, CREW_GAP, sink < 1 ? tableBox() : null);
  return { id: sh.id, shot: k, ms: tm, u, cam, trace, alarm, sticks, leave: door, seats, sink, screen, list, shards: 0, door, lock, crew, hunters, night, hour, plan };
}
/** The line up in intro beat `shot` at `ms`, or null in a silence. */
export const introLine = (shot: number, ms: number) => (INTRO_SHOTS[shot] ? lineAt(INTRO_SHOTS[shot], ms) : null);
/** The stage's late-night hour (render.ts STAGE_HOUR, kept here so the story needs no renderer). */
const STAGE_HOUR_ = 23.8;

// ---------- outro: the case file ----------
const ICON: Record<LogEntry['kind'], string> = {
  spotted: '🚨', escaped: '😮‍💨', ping: '📡', called: '📞', questioned: '💬', tracked: '🛡️', clue: '💾', joker: '💽', move: '📍', couch: '🛋️', empty: '⚠️', end: '🏁', rumour: '📶', rival: '🕶️',
};
const time = (tm: number) => `${String(hour(tm)).padStart(2, '0')}:${String(Math.floor(tm % 60)).padStart(2, '0')}`;
const where = (e: LogEntry) => CITY[e.d]?.name ?? '';
const steps = (n: number) => t('{0} step{1}', n, n === 1 ? '' : 's');

export type Factor = { key: string; icon: string; title: string; text: string; tip: string; avoidable: boolean };
/** Every way this catch can be read, most telling first (decision 76). */
export function factors(s: SimState, end: LogEntry | undefined): Factor[] {
  const last = [...s.log].reverse().find((e) => e.kind === 'spotted');
  const sc: CatchScene = end?.scene ?? { hunters: 0, sides: 0, doing: last?.doing, chaseMin: 0, asleep: false, hiding: false, indoors: false, empty: [], wanted: s.wanted, look: s.runner.look, lead: last?.lead, why: last?.why ?? [] };
  const out: Factor[] = [];
  const doing = sc.doing ?? '';
  const odd = doing && ![t('walking'), t('standing around'), t('walking to a couch'), t('asleep indoors')].includes(doing);
  if (sc.drone) out.push({ key: 'zapped', icon: '🛸', title: t('Zapped on the roof'), text: t('You stayed up too long. A drone found you and a hunter climbed up.'), tip: t('Roofs are a route, not a home. Get down before the drones come.'), avoidable: true });
  else if (sc.roof) out.push({ key: 'roof', icon: '🪜', title: t('Cornered on a roof'), text: t('A hunter climbed up after you and you ran out of roof.'), tip: t('Up top, keep a ladder, a gap or a cable between you and them.'), avoidable: true });
  if (end?.text === t('Pulled out of the dumpster')) out.push({ key: 'dumpster', icon: '🗑️', title: t('Trapped in a dumpster'), text: t('A hunter watched you climb in, then simply opened the lid.'), tip: t('Break line of sight first. In view, a dumpster is a cage.'), avoidable: true });
  if (sc.look === 'hacker' || [t('still in your hacker look'), t('walked right up to them in your hacker look')].includes(end?.why?.[0] ?? '')) out.push({ key: 'hacker', icon: '🕶️', title: t('Recognised on sight'), text: t('You were still in your hacker clothes: every hunter has your photo.'), tip: t('Copy a local\'s look in the first minutes. Disguised, hunters only notice you up close.'), avoidable: true });
  if (sc.hunters >= 2 && sc.sides >= 2) out.push({ key: 'surrounded', icon: '🎯', title: t('Surrounded'), text: t('{0} hunters closed in from {1} sides. Every way out was covered.', sc.hunters, sc.sides), tip: t('When a second hunter shows up, break off: a corner, a door, or 💨 smoke.'), avoidable: false });
  if (doing === t('asleep out in the open') || (sc.asleep && !sc.indoors)) out.push({ key: 'asleep', icon: '💤', title: t('Caught napping'), text: t('They found you asleep out in the open.'), tip: t('Sleep where eyes can\'t reach: a shelter bed, a couch, or a bench behind a garden fence.'), avoidable: true });
  else if (odd) out.push({ key: 'redhanded', icon: '🫢', title: t('Caught red-handed'), text: t('They surprised you {0}.', doing), tip: t('Check for hunters before anything odd. A shop browse makes you normal again.'), avoidable: true });
  if (sc.lead === 'a ping') out.push({ key: 'ping', icon: '📡', title: t('The ping found you'), text: t('A ping sent them straight to your area while you were out in the open.'), tip: t('Ping coming? Get under a roof: the trace blurs.'), avoidable: true });
  if (sc.lead && /local|someone you|shopkeeper/.test(sc.lead)) out.push({ key: 'ratted', icon: '📞', title: t('Ratted out'), text: t('They came because of {0}.', t(sc.lead)), tip: t('Grumpy locals talk. Keep clear of them while wanted.'), avoidable: true });
  if (sc.lead?.startsWith('a trace')) out.push({ key: 'traced', icon: '🛡️', title: t('Followed'), text: t('They tracked you here: {0}.', sc.lead.slice('a trace ('.length, -1)), tip: t('Leave districts when no hunter sees you, and avoid the metro at ★★ or more.'), avoidable: true });
  if (sc.empty.length) out.push({ key: 'slow', icon: '🐢', title: t('Too weak to run'), text: t('Running on empty ({0}) slowed you down.', sc.empty.map((k) => ({ thirst: t('water'), hunger: t('food'), energy: t('sleep') } as Record<string, string>)[k]).join(', ')), tip: t('Top up before a shard hunt. A couch night refills everything.'), avoidable: true });
  if (sc.wanted >= 2) out.push({ key: 'wanted', icon: '★', title: t('Wanted {0}', '★'.repeat(sc.wanted)), text: t('Each star makes hunters see further and run faster.'), tip: t('After a chase, lie low for 2 calm hours and the star drops.'), avoidable: true });
  if (sc.chaseMin >= 15 && !out.some((f) => f.key === 'surrounded')) out.push({ key: 'outrun', icon: '🏃', title: t('Run down'), text: t('They stayed on your heels for {0} min.', sc.chaseMin), tip: t('Open streets lose chases. Break line of sight: corners, doors, fences.'), avoidable: false });
  if (!out.length) out.push({ key: 'luck', icon: '🎲', title: t('Wrong corner'), text: t('A patrol turned the corner right onto you while you were {0}.', doing || t('walking')), tip: t('Move with the crowd. Patrols turn corners when you least expect.'), avoidable: false });
  return out;
}

/** The main reason for a catch (factor key), for the nemesis trait and the mod (perk) it teaches. */
export function mainCause(s: SimState): string {
  const end = [...s.log].reverse().find((e) => e.kind === 'end');
  return factors(s, end)[0].key;
}

/** One line in a list: icon, title, optional small text. */
export type Row = { icon: string; title: string; sub?: string; tip?: string };
/** A debrief section (decision 76), as data so the browser and the React Native port render the same thing. */
export type DebriefSection =
  | { kind: 'scene'; icon: string; title: string; text: string; verdict?: { tone: 'fair' | 'luck'; text: string; mistakes: number; why?: string[] } }
  | { kind: 'facts'; heading?: string; rows: Row[] }
  | { kind: 'tips'; heading?: string; tips: string[] };
export type DebriefDay = { day: number; spotted: number; clues: number; entries: { time: string; icon: string; text: string; where: string }[] };
export type Debrief = {
  kind: 'win' | 'caught' | 'collapsed'; heading: string; hint: string; sections: DebriefSection[];
  stats: { value: string; label: string; icon: string }[]; days: DebriefDay[];
};

/** Days survived and shards found: the debrief's first two numbers and the personal bests. */
export function runTally(s: SimState): { days: number; shards: number } {
  const d = dayOf(s.t) - 1;
  return { days: s.result?.kind === 'win' || d >= SURVIVE_DAYS ? Math.max(SURVIVE_DAYS, d) : d, shards: s.runner.clues };
}

/** The end screen as data: one scene, whether it was fair, and what to try next run. */
export function debriefData(s: SimState): Debrief {
  const res = s.result!, log = s.log, end = [...log].reverse().find((e) => e.kind === 'end');
  const spots = log.filter((e) => e.kind === 'spotted');
  const escapes = log.filter((e) => e.kind === 'escaped');
  const chaseMin = escapes.reduce((a, e) => a + (e.mins ?? 0), 0) + (end?.scene?.chaseMin ?? 0);
  const heading = { win: 'ESCAPED', caught: 'CAUGHT', collapsed: 'COLLAPSED' }[res.kind];
  const sections: DebriefSection[] = [];

  if (res.kind === 'caught') {
    const fs = factors(s, end), main = fs[0], also = fs.slice(1, 3);
    const mistakes = fs.filter((f) => f.avoidable);
    const verdict = mistakes.length
      ? { tone: 'fair' as const, text: t('⚖️ Fair catch · {0} avoidable mistake{1}', mistakes.length, mistakes.length > 1 ? 's' : ''), mistakes: mistakes.length, why: mistakes.map((f) => f.title) }
      : { tone: 'luck' as const, text: t('🎲 Tough luck · you played it clean'), mistakes: 0 };
    sections.push({ kind: 'scene', icon: main.icon, title: main.title, text: main.text, verdict });
    if (also.length) sections.push({ kind: 'facts', heading: t('Also against you'), rows: also.map((f) => ({ icon: f.icon, title: f.title, sub: f.text, tip: f.tip })) });
    const first = [...spots].reverse()[0];
    if (first) sections.push({ kind: 'facts', heading: t('The turning point'), rows: [{ icon: '⏱️', title: `${clock(first.t)} · ${where(first)}`, sub: t('A hunter{0} spotted you {1}{2}.', first.lead ? t(' sent by {0}', leadText(first.lead)) : t(' on patrol'), first.doing ?? '', extra(first)) }] });
    sections.push({ kind: 'tips', heading: t('Next run'), tips: [main, ...also].map((f) => f.tip) });
  } else if (res.kind === 'collapsed') {
    const need = end?.why?.[0] ?? t('a need ran empty');
    sections.push({ kind: 'scene', icon: '🥀', title: t('Ran dry'), text: t('{0}{1}. No hunter needed.', need[0].toUpperCase(), need.slice(1)), verdict: { tone: 'fair', text: t('⚖️ Avoidable'), mistakes: 1 } });
    sections.push({ kind: 'tips', heading: t('Next run'), tips: [t('Drink before you set off, and keep water in reach.'), t('Ask a friendly local for a couch at night: one night refills every need.')] });
  } else {
    const close = [...spots, ...escapes].filter((e) => e.near !== undefined).sort((a, b) => a.near! - b.near!)[0];
    sections.push(spots.length <= 1
      ? { kind: 'scene', icon: '😎', title: t('Clean getaway'), text: !spots.length ? t('Not a single hunter ever got onto you.') : close ? t('Seen once: {0} in {1}, {2} away. Never again.', clock(close.t), where(close), steps(close.near!)) : t('Seen once. Never again.') }
      : { kind: 'scene', icon: '😰', title: t('Close shave'), text: close ? t('{0} in {1}: a hunter got within {2} of you.', clock(close.t), where(close), steps(close.near!)) : t('Spotted {0} times and still out.', spots.length) });
    const best = [...spots].sort((a, b) => (a.near ?? 99) - (b.near ?? 99))[0];
    if (best?.lead) sections.push({ kind: 'facts', heading: t('Their best move'), rows: [{ icon: '🎯', title: t('They found you through {0}', leadText(best.lead)), sub: leadAdvice(best.lead) }] });
  }
  // A habit worth knowing about: the same thing behind most spottings.
  const habits = tally(spots.map((e) => e.doing ?? '').filter((d) => d && ![t('walking'), t('standing around')].includes(d)));
  if (habits[0] && habits[0][1] >= 3) sections.push({ kind: 'facts', heading: t('Your habit'), rows: [{ icon: '🔁', title: t('{0} of your {1} spottings came while {2}', habits[0][1], spots.length, habits[0][0]) }] });

  const days = [...new Set(log.map((e) => dayOf(e.t)))].map((d) => {
    const es = log.filter((e) => dayOf(e.t) === d && e.kind !== 'ping');
    return { day: d, spotted: es.filter((e) => e.kind === 'spotted').length, clues: es.filter((e) => e.kind === 'clue').length, entries: es.map((e) => ({ time: time(e.t), icon: ICON[e.kind], text: e.text, where: where(e) })) };
  });
  const rt = runTally(s);
  const stats = [
    { value: rt.days >= SURVIVE_DAYS ? String(rt.days) : `${rt.days}/${SURVIVE_DAYS}`, label: t('days'), icon: 'calendar' },
    { value: `${rt.shards}/${CLUES}`, label: t('shards'), icon: 'shard' },
    { value: String(spots.length), label: t('spotted'), icon: 'eye' },
    { value: `${(chaseMin / 60).toFixed(1)}h`, label: t('on the run'), icon: 'hourglass' },
  ];
  return { kind: res.kind, heading, hint: `${clock(s.t)} · ${end ? where(end) : ''}`, sections, stats, days };
}

/** The end screen as HTML (browser build). */
export function debrief(s: SimState): string {
  const d = debriefData(s);
  const scene = (icon: string, title: string, text: string, badge?: string) =>
    `<div class="scene"><div class="sicon">${icon}</div><div><b>${esc(title)}</b><p>${esc(text)}</p>${badge ?? ''}</div></div>`;
  const tip = (tm: string) => `<li><b>💡</b><span>${esc(tm)}</span></li>`;
  const sections = d.sections.map((x) => x.kind === 'scene'
    ? scene(x.icon, x.title, x.text, x.verdict ? `<span class="verdict ${x.verdict.tone}">${x.verdict.text}</span>` : undefined)
    : x.kind === 'facts'
      ? `${x.heading ? `<h3>${x.heading}</h3>` : ''}<ul class="facts">${x.rows.map((r) => row(r.icon, r.title, r.sub)).join('')}</ul>`
      : `${x.heading ? `<h3>${x.heading}</h3>` : ''}<ul class="tips">${x.tips.map(tip).join('')}</ul>`);
  const tl = d.days.map((day) => `<details><summary>Day ${day.day} <span>${day.spotted}🚨 · ${day.clues}💾</span></summary><ol class="story">${day.entries.map((e) => `<li><time>${e.time}</time><b>${e.icon}</b><span>${esc(e.text)} <small>${esc(e.where)}</small></span></li>`).join('')}</ol></details>`).join('');
  return `<div class="dossier ${d.kind}">
    <div class="stamp">${d.heading}</div>
    <p class="hint">${d.hint}</p>
    ${sections.join('')}
    <div class="stats">
      ${d.stats.map((x) => `<div><b>${x.value}</b><small>${x.label}</small></div>`).join('\n      ')}
    </div>
    ${s.log.length ? `<details class="casefile"><summary>📁 Full case file</summary><div class="timeline">${tl}</div></details>` : ''}
  </div>`;
}
/** The reasons behind a spotting that the "doing" text doesn't already say. */
const extra = (e: LogEntry) => { const w = (e.why ?? []).filter((x) => x !== t('just unlucky: they got close') && !(e.doing ?? '').includes(x)); return w.length ? `, ${w.join(', ')}` : ''; };
/** A hunter's lead (kept in English, sim.ts) as the player reads it; a trace keeps its reason, already in their language. */
const leadText = (lead: string) => lead.startsWith('a trace (') ? t('a trace ({0})', lead.slice('a trace ('.length, -1)) : t(lead);
const leadAdvice = (lead: string): string =>
  lead === 'a ping' ? t('Get under a roof before a ping.') : /out at night/.test(lead) ? t('After dark, keep off empty streets or stay out of sight.') : /local|someone you|shopkeeper/.test(lead) ? t('Unfriendly people talk to hunters.') : t('Leave districts unseen.');
const tally = (xs: string[]) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const row = (icon: string, title: string, sub?: string) =>
  `<li><b>${icon}</b><div><span>${esc(title)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div></li>`;
