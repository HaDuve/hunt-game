// The opening (intro and hideout, played in the 3D world) and the end-of-run debrief (decision 66).
import { CITY } from './city';
import * as sfx from './audio';
import { CLUES, CatchScene, exitAt, LogEntry, SURVIVE_DAYS, SimState, clock, dayOf, hour } from './sim';
import { t, localize } from './i18n';
import { lineAt, type Beat, type Line, type Script } from './cinescript';

export const esc = (tm: string) => tm.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const HACKER = '#d42bb8';

// ---------- the crew (decision 154) ----------
/** How a run opens, by how the last one ended (the first intro tells how it all began). */
export type RunScene = 'first' | 'caught' | 'nemesis' | 'collapsed' | 'won' | 'last' | 'again' | 'plain';
/** Where it opens. `van`: at night the crew stops the corp van you are in and breaks you out. `couch`: you wake up in the
 *  hideout, where they carried you. `street`: a corp news drone hovers over the street, and the crew answers it. */
export type RunSet = 'van' | 'couch' | 'street';
export const RUN_SET: Record<RunScene, RunSet> = { first: 'street', caught: 'van', nemesis: 'van', collapsed: 'couch', won: 'street', last: 'street', again: 'street', plain: 'street' };
/** What is on the corp's screen: whose picture it is (the crew's own hack, the crime forecast or the news), two rows of headline
 *  (both empty: only faces, big), a time, whether the four faces are next to it, and whether it flashes. */
export type News = { channel: 'hack' | 'forecast' | 'news'; head: [string, string]; faces: 'all' | 'none'; time: string; hit: boolean };
/** The headline on the news drone, for the openings on the street. */
export const RUN_NEWS: Partial<Record<RunScene, { head: [string, string]; channel: News['channel'] }>> = localize({
  first: { channel: 'forecast', head: ['4 HACKERS WILL', 'BE CAUGHT TODAY'] },
  won: { channel: 'news', head: ['LEAKED FILES', '"ALL FAKE"'] },
  last: { channel: 'news', head: ['SECOND LEAK', 'CORP IN PANIC'] },
  again: { channel: 'news', head: ['CORP IS BACK', 'WITH A NEW NAME'] },
  plain: { channel: 'news', head: ['4 HACKERS', 'STILL FREE'] },
});
/** Each scene's exchanges: the first line says what happened, the second what they do about it. Someone who has never seen the
 *  intro has to get both from the picture. In the van the corp's radio speaks first, on the street the newsreader, at the couch
 *  one of the crew; the crew always answers. `{0}` is the hunter who knows your face. */
export const RUN_LINES: Record<RunScene, [string, string][]> = localize({
  /** Your first run, when the intro was skipped. */
  first: [['Four hackers will be caught today.', 'Then we prove it wrong.']],
  /** They caught you last time. */
  caught: [
    ['One hacker on board. Three to go.', 'We leave nobody behind. Come on!'], ['We have one. Now find the others.', "You found us. Let our friend go!"], ['One prisoner. Not a coin on them.', "They have us. Let's go home!"],
  ],
  nemesis: [['{0} got one. Three to go.', 'Tell {0} we want our friend back!'], ['One prisoner, caught by {0}.', 'Not for long. Come with us!']],
  /** You ran dry last time. */
  collapsed: [['You collapsed. We carried you here.', "They still hunt us. Can you walk?"], ['You collapsed. The fridge is empty.', 'Then we look outside. Come on.'], ['You slept all night. Feeling better?', 'Good. Eat, and we go back out.']],
  /** You got a copy of the evidence out: one can be buried. */
  won: [['The corp calls the leak a fake.', 'Then we send more proof.'], ['Nobody believes the leaked files.', 'Then we leak the files again.']],
  /** Two are out. */
  last: [['A second leak. The corp is in panic.', 'One more leak and we win.']],
  /** Your old crew, back for New Game+ (decision 151). */
  again: [['The corp is back with a new name.', 'Then we win again.']],
  /** Nothing to report (saves from before the last run was kept). */
  plain: [['The hackers got away again.', "They'll say that tomorrow too."], ['They cannot even pay for a meal.', 'People share. You will see.']],
});
/** On the street, before the countdown: somebody counts you in. */
export const CAMS_LINES = localize(['Ready? In three…', 'Hoods up. In three…', 'We split up in three…', 'Stay in the crowd. Three…', 'On my count. Three…', "Don't get caught. Three…"]);
/** What a run's opening knows about the run before it. `old`: your old crew is back (New Game+). `copies`: how many got out. */
export type RunPast = { runs: number; last?: 'win' | 'caught' | 'collapsed'; copies: number; old: boolean; nemesis?: string };
/** This run's scene and lines, from its past and its seed (no dice of the game's): what matters most is said first. */
export function runScene(seed: number, past: RunPast): { kind: RunScene; set: RunSet; news: News | null; lines: [string, string, string] } {
  const roll = (k: number, n: number) => (Math.abs(Math.imul(seed + k, 0x9e3779b1)) >>> 7) % n;
  const kind: RunScene = past.runs === 0 && !past.old ? 'first'
    : past.old && past.copies === 0 && past.last === 'win' ? 'again'
    : past.last === 'win' ? (past.copies >= 2 ? 'last' : 'won')
    : past.last === 'collapsed' ? 'collapsed'
    : past.last === 'caught' ? (past.nemesis && roll(5, 3) === 0 ? 'nemesis' : 'caught') : 'plain';
  const [a, b] = RUN_LINES[kind][roll(1, RUN_LINES[kind].length)], fill = (x: string) => x.replace('{0}', past.nemesis ?? ''), news = RUN_NEWS[kind];
  return { kind, set: RUN_SET[kind], news: news ? { ...news, faces: 'none', time: '', hit: false } : null, lines: [fill(a), fill(b), CAMS_LINES[roll(3, CAMS_LINES.length)]] };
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

// ---------- the crew and their room ----------
/** Local units are map cells with the origin at the spot just inside the hideout's door (`hideout.inside`). */
/** Where the four stand, left to right, behind the table (you are second). */
export const HIDEOUT_SEATS: [number, number][] = [[-4.75, -4.5], [-3.85, -4.5], [-2.95, -4.5], [-2.05, -4.5]];
/** The server-room table local cells: its drawn top and its height. stage3d draws it from this. */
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
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeIO = (x: number) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x));

// ---------- a run's opening as one take (decisions 159, 213) ----------
type XZ = [number, number];
/** One of the crew this frame. `alpha`: how solid (you are not there until the van opens), `lift`: how high off the floor
 *  (cells), `yaw`: the way they lie, `act`: the clip they play (pose.ts). */
export type RunSeat = { x: number; z: number; face: 1 | -1; moving: boolean; alpha?: number; lift?: number; yaw?: number; /** Their name shows out on the street too. */ tag?: boolean; act?: 'sleep' | null };
/** Where it plays, relative to the origin: the four spots the street part starts from (seat order), the side the door is on,
 *  the street outside it and the way the van comes down it (a unit step). */
export type RunPlace = { exits: XZ[]; side: DoorSide; out: XZ; dir: XZ };
export const RUN_PLACE: RunPlace = { exits: [[0.25, -0.25], [0, 0.25], [0, -0.25], [0.25, 0]], side: 'e', out: [2, 0], dir: [0, 1] };
/** Each opening's length and when its two lines are up, by whom. */
export const RUN_TAKES: Record<RunSet, { ms: number; lines: Omit<Line, 'text'>[] }> = {
  van: { ms: 5800, lines: [{ who: 'corp', at: 200, to: 2150 }, { who: 2, at: 2350, to: 4300 }] },
  couch: { ms: 6000, lines: [{ who: 0, at: 1000, to: 3050 }, { who: 2, at: 3200, to: 5200 }] },
  street: { ms: 5200, lines: [{ who: 'tv', at: 400, to: 2450 }, { who: 2, at: 2600, to: 4300 }] },
};
/** A run's opening as a script, for the check (cinescript.ts). */
export const runScript = (kind: RunScene, k = 0): Script => { const id = RUN_SET[kind], T = RUN_TAKES[id]; return { name: `run:${kind}${k + 1}`, beats: [{ id, ms: T.ms, link: 'open', lines: T.lines.map((l, i) => ({ ...l, text: RUN_LINES[kind][k][i] })) }] }; };
/** The van: when it stands still, when its door flies open, when they all run for the hideout; how far it comes (cells) and
 *  how far short of the crew it stops. */
export const RUN_VAN = { stop: 2100, open: 2700, home: 4000, len: 4.5, short: 0.95 };
/** The couch: it is dark until you open your eyes, then when you sit up, when everybody goes. You lie on it, then stand beside it; the others wait round you. */
export const RUN_COUCH = { dark: 850, up: 3200, go: 4600, lie: [-5.5, 0.4] as XZ, stand: [-4.95, 0.5] as XZ, by: [[-4.9, -0.6], null, [-4.1, -0.5], [-3.3, -0.3]] as (XZ | null)[], lift: 0.28 };
/** The news drone: how high it hovers over the hideout (cells), and when it flies off. */
export const RUN_DRONE = { y: 2.3, off: 3200 };
export type RunFrame = {
  id: RunSet; ms: number;
  cam: { x: number; z: number; zoom: number };
  alarm: boolean;
  /** 0..1 the hideout's door is open, and 0 the room stands, 1 it has sunk into the street under the camera. */
  leave: number; sink: number;
  seats: RunSeat[];
  /** The corp van: its middle, heading (radians, 0 along x), how solid it is, and its hazards once they have stopped it. */
  van: { x: number; z: number; dir: number; alpha: number; hazard: boolean } | null;
  /** The news drone: its middle and height (cells). */
  drone: { x: number; z: number; y: number } | null;
  /** How dark the picture is, 1 black: your eyes are shut. */
  dark: number;
  /** 0 the middle of the night, 1 the hour the run starts at. */
  dawn: number;
  /** Who speaks (`runScene`'s first two lines) and how solid the line is, or null. */
  say: { line: 0 | 1; who: Line['who']; op: number } | null;
  /** The last frame: the street takes over. */
  done: boolean;
};
/** A run's opening `set` at `ms`. Reduced motion: the camera holds still on the scene, then on the street. */
export function runFrame(set: RunSet, ms: number, place: RunPlace = RUN_PLACE, reducedMotion = false): RunFrame {
  const T = RUN_TAKES[set], tm = Math.min(T.ms, Math.max(0, ms)), { exits, side, out: O, dir: d } = place;
  const li = T.lines.findIndex((l) => tm >= l.at && tm < l.to), L = T.lines[li];
  const say = L ? { line: li as 0 | 1, who: L.who, op: clamp01(Math.min((tm - L.at) / 160, (L.to - tm) / 160)) } : null;
  const f: RunFrame = { id: set, ms: tm, cam: { x: 0, z: 0, zoom: 1.5 }, alarm: false, leave: 1, sink: 1, seats: [], van: null, drone: null, dark: 0, dawn: 1, say, done: tm >= T.ms };
  const walk = (r: XZ[], w: number, face: 1 | -1 = 1): RunSeat => { const p = alongRoute(r, w); return { x: p.x, z: p.z, face: w > 0 && w < 1 ? (p.dx < 0 ? -1 : 1) : face, moving: w > 0 && w < 1 }; };
  let keys: CamKey[];
  if (set === 'van') {
    // `p`: across the street, on the side the camera looks from. The van keeps to the middle of the road.
    const p: XZ = [Math.abs(d[1]), Math.abs(d[0])], at = (a: number, c: number): XZ => [O[0] + d[0] * a + p[0] * c, O[1] + d[1] * a + p[1] * c];
    const u = clamp01(tm / RUN_VAN.stop), v = at(-RUN_VAN.short - RUN_VAN.len * (1 - u) * (1 - u), 0);
    f.van = { x: v[0], z: v[1], dir: Math.atan2(d[1], d[0]), alpha: 1 - clamp01((tm - 4900) / 700), hazard: tm >= RUN_VAN.stop };
    // They run out in front of it and stand there; you jump out of its side; then home, all together.
    const block = [at(-0.12, -0.33), null, at(-0.12, 0.33), at(0.4, 0)], home = (k: number) => clamp01((tm - RUN_VAN.home - [0, 80, 160, 0][k]) / 1500);
    f.seats = exits.map((e, k) => {
      const b = block[k];
      if (!b) {
        const inn = at(-RUN_VAN.short, 0.05), side = at(-RUN_VAN.short, 0.36), w = easeIO(clamp01((tm - RUN_VAN.open) / 450));
        return tm < RUN_VAN.home + 80 ? { ...walk([inn, side], w), alpha: clamp01((tm - RUN_VAN.open) / 200), tag: true } : walk([side, at(0, 0.3), O, e], home(k));
      }
      return tm < RUN_VAN.home ? walk([e, O, b], easeIO(clamp01((tm - 500 - k * 120) / 1150)), k ? -1 : 1) : walk([b, O, e], home(k));
    });
    f.dawn = easeIO(clamp01((tm - 4700) / 1100));
    const s = at(-RUN_VAN.short / 2, 0), far = at(-RUN_VAN.short - RUN_VAN.len * 0.6, 0);
    keys = [[0, far[0], far[1], 1.7], [RUN_VAN.stop, s[0], s[1], 2.4], [RUN_VAN.home, s[0], s[1], 2.6], [T.ms, 0, 0, 1.5]];
  } else if (set === 'couch') {
    const C = RUN_COUCH, lv = easeIO(clamp01((tm - C.go) / (T.ms - C.go)));
    f.dark = 1 - easeIO(clamp01((tm - C.dark) / 600));
    f.leave = lv; f.sink = easeIO(clamp01((tm - T.ms + 850) / 780));
    f.seats = exits.map((e, k) => {
      const b = C.by[k], w = clamp01(lv * 1.4 - k * 0.12);
      if (b) return walk([b, doorSpot(side, k), e], w, k ? -1 : 1);
      if (w > 0) return walk([C.stand, [-4.1, 0.15], doorSpot(side, k), e], w);
      const s = easeIO(clamp01((tm - C.up - 300) / 500));
      return { x: C.lie[0] + (C.stand[0] - C.lie[0]) * s, z: C.lie[1] + (C.stand[1] - C.lie[1]) * s, face: 1, moving: false, lift: C.lift * (1 - s), yaw: tm < C.up + 300 ? -Math.PI / 2 : undefined, act: tm < C.up ? 'sleep' : null };
    });
    keys = [[0, -4.8, -0.2, 2.05], [3000, -4.7, -0.35, 1.95], [C.go, -4.4, -0.5, 1.9], [T.ms, 0, 0, 1.5]];
  } else {
    // The drone hangs over the street and says its piece; from the open hideout under it the four of you answer; it flies off.
    const o = easeIO(clamp01((tm - RUN_DRONE.off) / 1100)), y = RUN_DRONE.y + 2.4 * o, k = 1.1 * RUN_DRONE.y;
    f.drone = { x: 0.4 + 3.4 * o, z: 0.4 - 3.4 * o, y };
    f.seats = exits.map((e, i) => ({ x: e[0], z: e[1], face: i < 2 ? 1 : -1, moving: false }));
    keys = [[0, 0.4 - k, 0.4 - k, 1.5], [1900, 0.4 - k * 0.85, 0.4 - k * 0.85, 1.45], [3200, -0.6, -0.6, 1.4], [T.ms, 0, 0, 1.5]];
  }
  f.cam = camAlong(keys, reducedMotion ? (tm < T.ms - 900 ? (set === 'van' ? RUN_VAN.home : 2600) : T.ms) : tm);
  // Nobody stands inside anybody (you are not there until the van opens).
  const here = f.seats.filter((q) => q.alpha !== 0), apart = separate(here, CREW_GAP, f.sink < 1 ? tableBox() : null);
  f.seats = f.seats.map((q) => apart[here.indexOf(q)] ?? q);
  return f;
}

// ---------- the intro as one take (decision 162, reworked) ----------
/** How long the lockdown beat stops for the frozen accounts (ms): the ticket they can't pay for is how the player learns that
 *  the crew has no money (decision 224). Everything after it in the beat moves by this. */
export const INTRO_BROKE = 2400;
/** How the hunt began, told once, in six beats by one camera that never cuts. The crew is hacking MegaCorp when its crime
 *  forecast takes over the screen: four hackers will be arrested tonight, and the faces are theirs. The forecast is never
 *  wrong, but they have just found out why: the corp rigs it. So they run with the evidence before the city is locked; but
 *  camera 7 sees them at the door, and the corp makes its forecast true; so they go back in and wait for daylight and a crowd,
 *  which is the game. Why each beat is there: docs/cinematics.md. Pure data of the ms since the intro began; tests step
 *  through it. Local units are map cells around the spot just inside the hideout's door. */
export type IntroBeat = Beat & { id: 'forecast' | 'doubt' | 'lockdown' | 'cam7' | 'hunt' | 'plan' };
export const INTRO_SHOTS: IntroBeat[] = localize([
  { id: 'forecast', ms: 6400, link: 'open', lines: [
    { who: 'sub', at: 300, to: 2100, text: "23:47. You're hacking MegaCorp." },
    { who: 'tv', at: 2400, to: 4550, text: 'Four hackers will be arrested tonight.' },
    { who: 'tv', at: 4700, to: 6350, text: 'The charge: hacking MegaCorp.' } ] },
  { id: 'doubt', ms: 5600, link: 'but', lines: [
    { who: 3, at: 150, to: 1850, text: "That's us. How do they know?" },
    { who: 2, at: 2050, to: 3750, text: 'The forecast is never wrong.' },
    { who: 0, at: 4200, to: 5550, text: 'It will be tonight.' } ] },
  { id: 'lockdown', ms: 6600 + INTRO_BROKE, link: 'therefore', lines: [
    { who: 0, at: 150, to: 2250, text: 'They rig it. We have the evidence.' },
    { who: 2, at: 2350, to: 3900, text: 'I book us a flight. Now.' },
    { who: 2, at: 4600, to: 6000, text: 'My card is dead!' },
    { who: 3, at: 4000 + INTRO_BROKE, to: 6050 + INTRO_BROKE, text: 'They lock the city at midnight. Run!' } ] },
  { id: 'cam7', ms: 5600, link: 'but', lines: [
    { who: 'corp', at: 700, to: 2200, text: 'Camera 7. There they are.' },
    { who: 'corp', at: 2300, to: 4100, text: 'The forecast says we have them.' },
    { who: 0, at: 4200, to: 5550, text: 'Camera! Back inside!' } ] },
  { id: 'hunt', ms: 6200, link: 'therefore', lines: [
    { who: 'corp', at: 200, to: 2100, text: 'Then make it true. Get all four.' },
    { who: 'sub', at: 2600, to: 6000, text: 'So you wait for daylight, and a crowd to vanish into.' } ] },
  { id: 'plan', ms: 5400, link: 'therefore', lines: [
    { who: 'sub', at: 400, to: 5200, text: `${CLUES} key shards open the way out. Stay free until ${exitAt()}.` } ] },
]);
/** The intro's words on the screen: the hack, the forecast, their money gone, and then the way out closing. */
export const INTRO_NEWS: Record<'hack' | 'arrest' | 'broke' | 'lock', [string, string]> = localize({ hack: ['EVIDENCE', 'FOUND'], arrest: ['4 HACKERS WILL BE', 'ARRESTED TONIGHT'], broke: ['ALL ACCOUNTS', 'FROZEN'], lock: ['WHOLE CITY', 'LOCKED DOWN'] });
export const introScript = (): Script => ({ name: 'intro', beats: INTRO_SHOTS });
/** When beat k begins, from the start of the intro. */
export const introStart = (k: number) => INTRO_SHOTS.slice(0, Math.max(0, k)).reduce((a, b) => a + b.ms, 0);
export const INTRO_MS = introStart(INTRO_SHOTS.length);
/** The four hoods of the comic when no run is set up: you (magenta), then Ice, Acid and Gold. */
export const INTRO_CREW = [HACKER, '#2bb3d4', '#7fcf2b', '#d4a12b'];
/** Where the street beats play: the four street spots (seat order) and where the hunters are, both relative to the origin. */
export type IntroPlace = { exits: [number, number][]; hunt: [number, number]; side?: DoorSide };
const INTRO_PLACE: IntroPlace = { exits: [[1.5, -1], [2, 0], [1.5, 1], [1, 0.5]], hunt: [4, 2], side: 'e' };
export type IntroFrame = Pick<RunFrame, 'cam' | 'alarm' | 'leave' | 'sink'> & {
  seats: { x: number; z: number; face: 1 | -1; moving: boolean }[];
  id: IntroBeat['id']; shot: number; ms: number; u: number;
  /** The big screen: the hack, the forecast, the news. */
  news: News;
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
/** The camera's keys for a place: in from the room to the faces on the screen, back to the table as they decide, out of the
 *  door with them, in on camera 7's lock, then up and out over the district as they go to ground. */
export function introCam(p: IntroPlace = INTRO_PLACE): CamKey[] {
  const c = p.exits.reduce((a, e) => [a[0] + e[0] / p.exits.length, a[1] + e[1] / p.exits.length], [0, 0]);
  const S = (k: number) => introStart(k), wide = ixy([c[0], c[1]], p.hunt, 0.6), far = ixy([c[0], c[1]], p.hunt, 0.8);
  return [
    [0, -3.2, -4, 0.95], [S(0) + 3600, -3.6, -4.8, 1.2], [S(1) + 2200, -4.5, -6.4, 1.32], [S(1) + 4400, -4.4, -6.25, 1.35], [S(2) + 1800, -3.6, -5.3, 1.3], [S(2) + 4400, -4.1, -6, 1.34],
    [S(2) + 4300 + INTRO_BROKE, -3.3, -5.2, 1.3], [S(2) + 5900 + INTRO_BROKE, -0.6, -0.8, 1.7], [S(3) + 500, c[0] * 0.3, c[1] * 0.3, 2.1],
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
  let seats = HIDEOUT_SEATS.map((_, i) => seat(i)), sink = 0, alarm = false, door = 0;
  // Your four faces, and when.
  let news: News = { channel: 'forecast', head: ['', ''], faces: 'all', time: '00:00', hit: false };
  let lock = { k: 1.6, op: 0 }, crew = 1, hunters = 0, night = 0.4, hour = STAGE_HOUR_, plan = 0;
  if (sh.id === 'forecast') {
    // The hack finds what it came for; the forecast cuts in over it, first the words, then whose faces they are about.
    const pct = Math.floor(10 * clamp01((tm - 200) / 1500)) * 10;
    if (tm < 2300) news = { channel: 'hack', head: [INTRO_NEWS.hack[0], pct < 100 ? `${pct}%` : INTRO_NEWS.hack[1]], faces: 'none', time: '', hit: false };
    else if (tm < 4650) news = { ...news, head: INTRO_NEWS.arrest, faces: 'none', time: '' };
  } else if (sh.id === 'doubt') {
    // The time of the arrest flashes: thirteen minutes.
    news = { ...news, hit: true };
  } else if (sh.id === 'lockdown') {
    // The next headline shuts the way out, at the same minute: that is what makes them run. The room sinks into the night
    // street under the camera.
    const T2 = tm - INTRO_BROKE;
    alarm = T2 >= 3800 && T2 < 6100;
    // Before that, the corp answers the ticket: their accounts.
    if (T2 < 3800 && tm >= 4000) news = { channel: 'news', head: INTRO_NEWS.broke, faces: 'none', time: '', hit: true };
    if (T2 >= 3800) news = { channel: 'news', head: INTRO_NEWS.lock, faces: 'none', time: '00:00', hit: true };
    door = clamp01((T2 - 4200) / 500);
    const lv = easeIO(clamp01((T2 - 4900) / 1450));
    seats = HIDEOUT_SEATS.map(([x, z], i) => {
      const w = clamp01(lv * 1.4 - i * 0.12), to = doorSpot(place.side ?? 'e', i), p = alongRoute(routeAroundTable([x, z], to), w);
      return { x: p.x, z: p.z, face: (w > 0 ? (p.dx < 0 ? -1 : 1) : i < 2 ? 1 : -1) as 1 | -1, moving: w > 0 && w < 1 };
    });
    sink = easeIO(clamp01((T2 - 5300) / 1250)); night = 0.4 + 0.5 * sink;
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
  return { id: sh.id, shot: k, ms: tm, u, cam, alarm, leave: door, seats, sink, news, shards: 0, door, lock, crew, hunters, night, hour, plan };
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
  if (sc.hunters >= 2 && sc.sides >= 2) out.push({ key: 'surrounded', icon: '🎯', title: t('Surrounded'), text: t('{0} hunters closed in from {1} sides. Every way out was covered.', sc.hunters, sc.sides), tip: t('When a second hunter shows up, break off: a corner, a door or smoke.'), avoidable: false });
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
  kind: 'win' | 'caught' | 'collapsed' | 'late'; heading: string; hint: string; sections: DebriefSection[];
  stats: { value: string; label: string; icon: string }[]; days: DebriefDay[];
};

/** Days survived (never more than the run asks for) and shards found: the debrief's first two numbers and the personal bests. */
export function runTally(s: SimState): { days: number; shards: number } {
  return { days: s.result?.kind === 'win' ? SURVIVE_DAYS : Math.min(SURVIVE_DAYS, dayOf(s.t) - 1), shards: s.runner.clues };
}

/** A hunter this near (steps) makes an escape a close shave. */
export const CLOSE_SHAVE = 6;

/** The end screen as data: one scene, whether it was fair, and what to try next run. */
export function debriefData(s: SimState): Debrief {
  const res = s.result!, log = s.log, end = [...log].reverse().find((e) => e.kind === 'end');
  const spots = log.filter((e) => e.kind === 'spotted');
  const escapes = log.filter((e) => e.kind === 'escaped');
  const chaseMin = escapes.reduce((a, e) => a + (e.mins ?? 0), 0) + (end?.scene?.chaseMin ?? 0);
  const heading = { win: 'ESCAPED', caught: 'CAUGHT', collapsed: 'COLLAPSED', late: t('TOO LATE') }[res.kind];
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
      : close && close.near! > CLOSE_SHAVE
        ? { kind: 'scene', icon: '😎', title: t('Kept your distance'), text: t('The nearest hunter got within {0}. {1}, {2}.', steps(close.near!), clock(close.t), where(close)) }
        : { kind: 'scene', icon: '😰', title: t('Close shave'), text: close ? t('{0} in {1}: a hunter got within {2} of you.', clock(close.t), where(close), steps(close.near!)) : t('Spotted {0} times and still out.', spots.length) });
    const best = [...spots].sort((a, b) => (a.near ?? 99) - (b.near ?? 99))[0];
    if (best?.lead) sections.push({ kind: 'facts', heading: t('Their best move'), rows: [{ icon: '🎯', title: t('They found you through {0}', leadText(best.lead)), sub: leadAdvice(best.lead) }] });
  }
  // A habit worth knowing about: the same thing behind most spottings.
  const habits = tally(spots.map((e) => e.doing ?? '').filter((d) => d && ![t('walking'), t('standing around')].includes(d)));
  if (habits[0] && habits[0][1] >= 3) sections.push({ kind: 'facts', heading: t('Your habit'), rows: [{ icon: '🔁', title: t('{0} of your {1} spottings came while {2}', habits[0][1], spots.length, habits[0][0]) }] });

  const days = [...new Set(log.map((e) => dayOf(e.t)))].map((d) => {
    const es = log.filter((e) => dayOf(e.t) === d && e.kind !== 'ping');
    return { day: d, spotted: es.filter((e) => e.kind === 'spotted').length, clues: es.filter((e) => e.kind === 'clue').length, entries: es.map((e) => ({ time: time(e.t), icon: ICON[e.kind], text: plain(e.text), where: where(e) })) };
  });
  const rt = runTally(s);
  const stats = [
    { value: `${rt.days}/${SURVIVE_DAYS}`, label: t('days'), icon: 'calendar' },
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
/** A log line without the emoji in it (a hack's icon): its row has a painted icon already. */
const plain = (text: string) => text.replace(/\p{Extended_Pictographic}\uFE0F? /gu, '');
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
