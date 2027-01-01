// The opening (intro and hideout, played in the 3D world) and the end-of-run debrief (decision 66).
import { CITY } from './city';
import * as sfx from './audio';
import { CatchScene, exitAt, LogEntry, runDays, shardsNeeded, SimState, clock, dayOf, hour } from './sim';
import { doingText, foundYou, isOdd, sawYou } from './casefile';
import { COMB_LEAD } from './comb';
import { percent, t, localize } from './i18n';
import { fmtTrip } from './timeLeft';
import { runSummary } from './rpg';
import { rules } from './custom';
import { lineAt, type Beat, type Line, type Script } from './cinescript';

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

/** The cinema bars: one height and one look in every scene (the intro, a run's opening, a catch), a share of the screen's height. */
export const BARS = 0.08;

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
/** Which near wall of the set the door is in: 'e' the near right (+x), 's' the near left (+z). The set's back walls are -x
 *  and -z, so a hideout whose real door faces either of those still gets the near right (sim.ts prefers 'e' and 's'). */
export type DoorSide = 'e' | 's';
/** The side for a door facing (door cell minus the cell inside it). */
export const doorSide = (f: [number, number] | null | undefined): DoorSide => (f && f[0] === 0 && f[1] > 0 ? 's' : 'e');
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeIO = (x: number) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x));

// ---------- a run's opening as one take (decisions 159, 213) ----------
type XZ = [number, number];
/** One of the crew this frame. `alpha`: how solid (you are not there until the van opens), `lift`: how high off the floor
 *  (cells), `yaw`: the way they lie, `act`: the clip they play (pose.ts). */
export type RunSeat = { x: number; z: number; face: 1 | -1; moving: boolean; alpha?: number; lift?: number; yaw?: number; /** Their name shows out on the street too. */ tag?: boolean; act?: 'sleep' | 'halt' | 'pull' | 'point' | null; /** How much bigger than on the street they are drawn (`ROOM_SIZE`). */ size?: number };
/** The crew are drawn this much bigger inside their room: next to its bunk bed, racks and big screen they read as tiny (owner, Dec 2026). */
export const ROOM_SIZE = 1.4;
/** Where it plays, relative to the origin: the four spots on the street where the run starts (seat order; you are second), the
 *  side the set's door is on, the street outside it, the way the corp's car comes down it (a unit step) and how far that road goes on past it (cells). */
export type RunPlace = { spots: XZ[]; side: DoorSide; out: XZ; dir: XZ; ahead: number };
export const RUN_PLACE: RunPlace = { spots: [[1, -0.6], [1, 0], [1, 0.65], [1.65, 0.1]], side: 'e', out: [2, 0], dir: [0, 1], ahead: 4 };
/** Each opening's length and when its two lines are up, by whom. */
export const RUN_TAKES: Record<RunSet, { ms: number; lines: Omit<Line, 'text'>[] }> = {
  van: { ms: 7000, lines: [{ who: 'corp', at: 200, to: 2150 }, { who: 2, at: 2350, to: 4300 }] },
  couch: { ms: 6700, lines: [{ who: 0, at: 1000, to: 3050 }, { who: 2, at: 3200, to: 5200 }] },
  street: { ms: 5200, lines: [{ who: 'tv', at: 400, to: 2450 }, { who: 2, at: 2600, to: 4300 }] },
};
/** A run's opening as a script, for the check (cinescript.ts). */
export const runScript = (kind: RunScene, k = 0): Script => { const id = RUN_SET[kind], T = RUN_TAKES[id]; return { name: `run:${kind}${k + 1}`, beats: [{ id, ms: T.ms, link: 'open', lines: T.lines.map((l, i) => ({ ...l, text: RUN_LINES[kind][k][i] })) }] }; };
/** The room goes in the dark, not in front of you: the picture dips to black in `out` ms, stays black for `hold`, and comes back on
 *  the street in `back`. (It used to sink through the houses, which flickered; owner, Dec 2026.) */
export const DIP = { out: 280, hold: 160, back: 520 };
/** How dark a dip that begins at `at` is, 0..1. */
export const dipAt = (tm: number, at: number) => Math.min(clamp01((tm - at) / DIP.out), 1 - clamp01((tm - at - DIP.out - DIP.hold) / DIP.back));
/** The corp's car (it still says van here: decision 154): when it stands still, when its back door flies open, when you are out,
 *  when they let it through, and how far it comes (cells). */
export const RUN_VAN = { stop: 2100, open: 2850, out: 3400, go: 5150, len: 4.5 };
/** Along the road and across it (towards the camera) from where the car stops, in cells. */
type OnRoad = [number, number];
/** Who does what when they stop the car: where they wait, then each step they take ([from ms, to ms, where to]). The last place is
 *  where their run starts: the car drives off and the game goes on from there (owner, Dec 2026: "no going to start position").
 *  Seat 0 steps in front of it with both arms out, seat 2 opens its back door, you get out, seat 3 kept watch. */
export const VAN_CREW: { from: OnRoad; steps: [number, number, OnRoad][] }[] = [
  { from: [0.78, 0.46], steps: [[800, 1450, [0.7, 0]], [4650, 5100, [0.74, 0.44]]] },
  { from: [-0.11, 0.13], steps: [[RUN_VAN.out, RUN_VAN.out + 600, [-0.1, 0.44]]] },
  { from: [-0.34, 0.54], steps: [[2250, 2650, [-0.27, 0.28]], [3100, 3420, [-0.64, 0.44]]] },
  { from: [1.05, -0.42], steps: [] },
];
const onRoad = ({ out: O, dir: d }: Pick<RunPlace, 'out' | 'dir'>) => (a: number, c: number): XZ => [O[0] + d[0] * a + Math.abs(d[1]) * c, O[1] + d[1] * a + Math.abs(d[0]) * c];
/** Where the four of you stand once the car is gone. */
export const vanSpots = (place: Pick<RunPlace, 'out' | 'dir'>): XZ[] => VAN_CREW.map((w) => onRoad(place)(...(w.steps[w.steps.length - 1]?.[2] ?? w.from)));
/** The couch: it is dark until you open your eyes, then when you sit up, when the picture goes to the street. You lie on it, then stand beside it; the others wait round you. */
export const RUN_COUCH = { dark: 850, up: 3200, go: 5250, lie: [-5.5, 0.4] as XZ, stand: [-4.9, 0.5] as XZ, by: [[-4.85, -0.65], null, [-4.05, -0.5], [-3.3, -0.3]] as (XZ | null)[], lift: 0.28 };
/** The news drone: how high it hovers over the four of you (cells), and when it flies off. */
export const RUN_DRONE = { y: 2.3, off: 3200 };
export type RunFrame = {
  id: RunSet; ms: number;
  cam: { x: number; z: number; zoom: number };
  alarm: boolean;
  /** 0 the room stands, 1 it has sunk into the street under the camera. */
  sink: number;
  seats: RunSeat[];
  /** The corp's car: its middle, heading (radians, 0 along x), how solid it is, its hazards once they have stopped it, and how far its back door is open (0..1). */
  van: { x: number; z: number; dir: number; alpha: number; hazard: boolean; door: number } | null;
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
  const T = RUN_TAKES[set], tm = Math.min(T.ms, Math.max(0, ms)), { spots, dir: d, ahead } = place, home = spots[1] ?? spots[0];
  const li = T.lines.findIndex((l) => tm >= l.at && tm < l.to), L = T.lines[li];
  const say = L ? { line: li as 0 | 1, who: L.who, op: clamp01(Math.min((tm - L.at) / 160, (L.to - tm) / 160)) } : null;
  const f: RunFrame = { id: set, ms: tm, cam: { x: 0, z: 0, zoom: 1.5 }, alarm: false, sink: 1, seats: [], van: null, drone: null, dark: 0, dawn: 1, say, done: tm >= T.ms };
  const there = (k: number): RunSeat => ({ x: spots[k][0], z: spots[k][1], face: k < 2 ? 1 : -1, moving: false });
  let keys: CamKey[];
  if (set === 'van') {
    const at = onRoad(place), V = RUN_VAN, u = clamp01(tm / V.stop), left = Math.max(0, tm - V.go) / 1000;
    // It comes at a steady speed and brakes hard for the last third; let through, it is gone in a second.
    const come = u < 0.72 ? u / 0.72 * 0.84 : 1 - 0.16 * ((1 - u) / 0.28) ** 2, a = tm < V.stop ? -V.len * (1 - come) : 3.4 * left * left, v = at(a, 0);
    const door = easeIO(clamp01((tm - V.open) / 320)) * (1 - clamp01((tm - V.go) / 260));
    f.van = { x: v[0], z: v[1], dir: Math.atan2(d[1], d[0]), alpha: 1 - clamp01((a - Math.max(1, ahead - 0.6)) / 0.5), hazard: tm >= V.stop && tm < V.go, door };
    const back = Math.atan2(-d[1], -d[0]), kerb = Math.atan2(-Math.abs(d[0]), -Math.abs(d[1]));
    f.seats = VAN_CREW.slice(0, spots.length).map((w, k) => {
      let [x, z] = at(...w.from), moving = false;
      w.steps.forEach(([from, to, [a1, c1]], i) => {
        if (tm < from) return;
        const e = i === w.steps.length - 1 ? spots[k] : at(a1, c1), s = easeIO(clamp01((tm - from) / (to - from)));
        x += (e[0] - x) * s; z += (e[1] - z) * s; moving = tm < to;
      });
      if (!w.steps.length) [x, z] = spots[k];
      const q: RunSeat = { x, z, face: k < 2 ? 1 : -1, moving };
      if (k === 0 && tm < V.go + 500) { q.act = tm >= 1450 && tm < 4650 ? 'halt' : null; if (!moving) q.yaw = back; }
      if (k === 1) { q.alpha = clamp01((tm - V.out) / 120); q.tag = true; q.lift = 0.09 * (1 - easeIO(clamp01((tm - V.out - 150) / 250))); if (!moving && tm < V.out + 600) q.yaw = kerb + Math.PI; }
      if (k === 2 && tm < 3100) { q.act = tm >= 2600 ? 'pull' : null; if (!moving) q.yaw = tm < V.stop ? back : kerb; }
      if (k === 3 && tm < V.go) { q.act = tm >= 250 && tm < 1700 ? 'point' : null; q.yaw = back; }
      return q;
    });
    f.dawn = easeIO(clamp01((tm - V.out) / (T.ms - 300 - V.out)));
    // From the empty road in to the car as it stops, close on its door as you get out, and back out over the four of you.
    keys = [[0, ...at(-0.9, 0), 1.75], [V.stop, ...at(0.28, 0.05), 2.4], [V.out, ...at(-0.05, 0.15), 3.1], [V.go - 300, ...at(0.1, 0.2), 2.7], [T.ms, ...home, 1.5]];
  } else if (set === 'couch') {
    const C = RUN_COUCH, gone = tm >= C.go + DIP.out + DIP.hold / 2;
    f.dark = Math.max(1 - easeIO(clamp01((tm - C.dark) / 600)), dipAt(tm, C.go));
    // While it is black the room gives way to the street, where you already stand.
    f.sink = gone ? 1 : 0;
    f.seats = spots.map((_, k) => {
      if (gone) return there(k);
      const b = C.by[k];
      if (b) return { x: b[0], z: b[1], face: k ? -1 : 1, moving: false, size: ROOM_SIZE };
      const s = easeIO(clamp01((tm - C.up - 200) / 420));
      return { x: C.lie[0] + (C.stand[0] - C.lie[0]) * s, z: C.lie[1] + (C.stand[1] - C.lie[1]) * s, face: 1, moving: false, lift: C.lift * (1 - s), yaw: tm < C.up + 200 ? -Math.PI / 2 : undefined, act: tm < C.up ? 'sleep' : null, size: ROOM_SIZE };
    });
    keys = gone ? [[C.go, ...home, 1.7], [T.ms, ...home, 1.5]] : [[0, -5.725, -0.575, 2.85], [C.up - 300, -5.7, -0.7, 2.75], [C.up + 900, -5.475, -1.025, 2.2], [C.go + 500, -5.4, -1, 2.3]];
  } else {
    // The drone hangs over the four of you on the street and says its piece; you answer; it flies off.
    const o = easeIO(clamp01((tm - RUN_DRONE.off) / 1100)), y = RUN_DRONE.y + 2.4 * o, k = 1.1 * RUN_DRONE.y, [x, z] = home;
    f.drone = { x: x + 0.4 + 3.4 * o, z: z + 0.4 - 3.4 * o, y };
    f.seats = spots.map((_, i) => there(i));
    keys = [[0, x + 0.4 - k, z + 0.4 - k, 1.5], [1900, x + 0.4 - k * 0.85, z + 0.4 - k * 0.85, 1.45], [3200, x - 0.6, z - 0.6, 1.4], [T.ms, ...home, 1.5]];
  }
  f.cam = camAlong(keys, reducedMotion ? (set === 'couch' ? (f.sink ? T.ms : 2600) : tm < T.ms - 900 ? (set === 'van' ? RUN_VAN.out : 2600) : T.ms) : tm);
  // Nobody stands inside anybody (you are not there until the van opens).
  const here = f.seats.filter((q) => q.alpha !== 0), apart = separate(here, CREW_GAP, f.sink < 1 ? tableBox() : null);
  f.seats = f.seats.map((q) => apart[here.indexOf(q)] ?? q);
  return f;
}

// ---------- the intro as one take (decision 162, reworked) ----------
/** How long the lockdown beat stops for the frozen accounts (ms): the ticket they can't pay for is how the player learns that
 *  the crew has no money (decision 224). Everything after it in the beat moves by this. */
export const INTRO_BROKE = 2400;
/** How the hunt began, told once, in five beats by one camera that cuts once, when the lights go out. The crew is hacking MegaCorp when its crime
 *  forecast takes over the screen: four hackers will be arrested tonight, and the faces are theirs. The forecast is never
 *  wrong, but they have just found out why: the corp rigs it. They want to fly out with the evidence, but their money is gone
 *  and the city is locked, so they stay inside; the corp sends its hunters in from every side to make the forecast true; so
 *  they wait for daylight and a crowd, which is the game. Nobody walks in it: out of the door and back in again read as a
 *  mistake (decision 351). Why each beat is there: docs/cinematics.md. Pure data of the ms since the intro began; tests step
 *  through it. Local units are map cells around the spot just inside the hideout's door. */
export type IntroBeat = Beat & { id: 'forecast' | 'doubt' | 'lockdown' | 'hunt' | 'plan' };
export const INTRO_SHOTS: IntroBeat[] = localize([
  { id: 'forecast', ms: 6400, link: 'open', lines: [
    { who: 'sub', at: 300, to: 2100, text: "23:47. You're hacking MegaCorp." },
    { who: 'tv', at: 2400, to: 4550, text: 'Four hackers will be arrested tonight.' },
    { who: 'tv', at: 4700, to: 6350, text: 'The charge: hacking MegaCorp.' } ] },
  { id: 'doubt', ms: 5600, link: 'but', lines: [
    { who: 3, at: 150, to: 1850, text: "That's us. How do they know?" },
    { who: 2, at: 2050, to: 3750, text: 'The forecast is never wrong.' },
    { who: 0, at: 4200, to: 5550, text: 'It will be tonight.' } ] },
  { id: 'lockdown', ms: 7000 + INTRO_BROKE, link: 'therefore', lines: [
    { who: 0, at: 150, to: 2250, text: 'They rig it. We have the evidence.' },
    { who: 2, at: 2350, to: 3900, text: 'I book us a flight. Now.' },
    { who: 2, at: 4600, to: 6000, text: 'My card is dead!' },
    { who: 3, at: 4000 + INTRO_BROKE, to: 5800 + INTRO_BROKE, text: 'The city is locked. Stay inside!' } ] },
  { id: 'hunt', ms: 6200, link: 'therefore', lines: [
    { who: 'corp', at: 200, to: 2400, text: 'Make the forecast come true.' },
    { who: 'sub', at: 2600, to: 6000, text: 'So you wait for daylight, and a crowd to vanish into.' } ] },
  { id: 'plan', ms: 5400, link: 'therefore', lines: [
    { who: 'sub', at: 400, to: 5200, text: `Find the key shard and the hidden backdoor. It opens at ${exitAt()}.` } ] },
]);
/** The intro's words on the screen: the hack, the forecast, their money gone, and then the way out closing. */
export const INTRO_NEWS: Record<'hack' | 'arrest' | 'broke' | 'lock', [string, string]> = localize({ hack: ['EVIDENCE', 'FOUND'], arrest: ['4 HACKERS WILL BE', 'ARRESTED TONIGHT'], broke: ['ALL ACCOUNTS', 'FROZEN'], lock: ['WHOLE CITY', 'LOCKED DOWN'] });
export const introScript = (): Script => ({ name: 'intro', beats: INTRO_SHOTS });
/** When beat k begins, from the start of the intro. */
export const introStart = (k: number) => INTRO_SHOTS.slice(0, Math.max(0, k)).reduce((a, b) => a + b.ms, 0);
export const INTRO_MS = introStart(INTRO_SHOTS.length);
/** The four hoods of the comic when no run is set up: you (magenta), then Ice, Acid and Gold. */
export const INTRO_CREW = [HACKER, '#2bb3d4', '#7fcf2b', '#d4a12b'];
/** Where the hunters close in on, relative to the origin: the middle of the last two beats. */
const INTRO_HUNT: [number, number] = [1.25, 0.75];
export type IntroFrame = Pick<RunFrame, 'cam' | 'alarm' | 'sink' | 'dark'> & {
  seats: { x: number; z: number; face: 1 | -1; moving: boolean }[];
  id: IntroBeat['id']; shot: number; ms: number; u: number;
  /** The big screen: the hack, the forecast, the news. */
  news: News;
  /** Shards on the table (none in this cut: the plan is told over the city). */
  shards: number;
  /** Whether the crew are there (they go with their room) and the hunters fading in, 0..1. */
  crew: number; hunters: number;
  /** The light: night 0..1 and the clock it is set to (the night runs to morning as the camera climbs out). */
  night: number; hour: number;
  /** 0..1 the plan card (shards, the backdoor, the days) coming up over the city. */
  plan: number;
};
/** The lights go out on "Stay inside!": from then on it is the city outside (ms since the intro began). */
export const INTRO_OUT = introStart(2) + 5820 + INTRO_BROKE;
/** The camera's keys. In the room it goes to whoever matters: the crew at work, the headline over them, the faces, Byte and Wisp
 *  asking, Corvid answering, Wisp and the dead card, then all four as the alarm goes. The city, after the lights are out: the
 *  hunters come in towards `hunt`. */
export function introCam(hunt: [number, number] = INTRO_HUNT): { room: CamKey[]; city: CamKey[] } {
  const S = (k: number) => introStart(k), [x, z] = hunt;
  return {
    room: [
      [0, -3.9, -5.1, 2.1], [S(0) + 2200, -3.6, -5.6, 2.1], [S(0) + 3000, -3.5, -5.95, 2.15], [S(0) + 5700, -3.55, -6.05, 2.25],
      [S(1) + 900, -3.4, -5.5, 2.85], [S(1) + 3300, -3.6, -5.3, 3], [S(1) + 4900, -4.625, -5.175, 3.05],
      [S(2) + 1700, -4.55, -5.25, 2.9], [S(2) + 3000, -3.6, -5.5, 2.6], [S(2) + 4300, -3.55, -5.95, 2.2], [S(2) + 5900, -3.55, -5.85, 2.3],
      [S(2) + 3900 + INTRO_BROKE, -3.55, -5.85, 2.15], [INTRO_OUT + 500, -3.6, -5.6, 2.05],
    ],
    city: [[INTRO_OUT, x - 0.3, z - 0.3, 1.5], [S(3) + 2600, x, z, 1.3], [INTRO_MS, x, z, 1.15]],
  };
}
/** Intro beat `shot` at `ms` since it began (clamped to its hold). `hunt`: where the hunters close in on. */
export function introFrame(shot: number, ms: number, reducedMotion = false, hunt: [number, number] = INTRO_HUNT): IntroFrame {
  const k = Math.max(0, Math.min(INTRO_SHOTS.length - 1, shot)), sh = INTRO_SHOTS[k], tm = Math.min(sh.ms, Math.max(0, ms));
  const u = clamp01(tm / sh.ms), T = introStart(k) + tm;
  // Reduced motion: the camera holds still for the beat (on its middle); everything else plays.
  const out = T >= INTRO_OUT + DIP.out + DIP.hold / 2, C = introCam(hunt), cam = camAlong(out ? C.city : C.room, reducedMotion ? introStart(k) + sh.ms * 0.5 : T), dark = dipAt(T, INTRO_OUT);
  // They never leave the table.
  const seats = HIDEOUT_SEATS.map(([x, z], i) => ({ x, z, face: (i < 2 ? 1 : -1) as 1 | -1, moving: false }));
  let sink = 0, alarm = false;
  // Your four faces, and when.
  let news: News = { channel: 'forecast', head: ['', ''], faces: 'all', time: '00:00', hit: false };
  let crew = 1, hunters = 0, night = 0.4, hour = STAGE_HOUR_, plan = 0;
  if (sh.id === 'forecast') {
    // The hack finds what it came for; the forecast cuts in over it, first the words, then whose faces they are about.
    const pct = Math.floor(10 * clamp01((tm - 200) / 1500)) * 10;
    if (tm < 2300) news = { channel: 'hack', head: [INTRO_NEWS.hack[0], pct < 100 ? percent(pct) : INTRO_NEWS.hack[1]], faces: 'none', time: '', hit: false };
    else if (tm < 4650) news = { ...news, head: INTRO_NEWS.arrest, faces: 'none', time: '' };
  } else if (sh.id === 'doubt') {
    // The time of the arrest flashes: thirteen minutes.
    news = { ...news, hit: true };
  } else if (sh.id === 'lockdown') {
    // The next headline shuts the way out, at the same minute: so they stay. Then their lights go out, and it is the night outside.
    const T2 = tm - INTRO_BROKE;
    alarm = T2 >= 3800 && T2 < 5900;
    // Before that, the corp answers the ticket: their accounts.
    if (T2 < 3800 && tm >= 4000) news = { channel: 'news', head: INTRO_NEWS.broke, faces: 'none', time: '', hit: true };
    if (T2 >= 3800) news = { channel: 'news', head: INTRO_NEWS.lock, faces: 'none', time: '00:00', hit: true };
if (out) { crew = 0; sink = 1; night = 0.9; }
  } else {
    // Up over the district: the hunters come in from every side, and the night runs to morning.
    const T3 = T - introStart(3), e = easeIO(clamp01((T3 - 2200) / 3800));
    sink = 1; crew = 0;
    hunters = clamp01((T3 - 300) / 900);
    night = 0.9 * (1 - e); hour = (STAGE_HOUR_ + (32.2 - STAGE_HOUR_) * e) % 24;
    if (sh.id === 'plan') plan = clamp01(tm / 500);
  }
  return { id: sh.id, shot: k, ms: tm, u, cam, alarm, seats, sink, dark, news, shards: 0, crew, hunters, night, hour, plan };
}
/** The line up in intro beat `shot` at `ms`, or null in a silence. */
export const introLine = (shot: number, ms: number) => (INTRO_SHOTS[shot] ? lineAt(INTRO_SHOTS[shot], ms) : null);
/** The stage's late-night hour (render.ts STAGE_HOUR, kept here so the story needs no renderer). */
const STAGE_HOUR_ = 23.8;

// ---------- outro: the case file ----------
const ICON: Record<LogEntry['kind'], string> = {
  spotted: '🚨', escaped: '😮‍💨', ping: '📡', called: '📞', questioned: '💬', tracked: '🛡️', clue: '💾', joker: '💽', move: '📍', couch: '🛋️', empty: '⚠️', end: '🏁', rumour: '📶', rival: '🕶️', door: '🚪', speed: '🚧',
};
const time = (tm: number) => `${String(hour(tm)).padStart(2, '0')}:${String(Math.floor(tm % 60)).padStart(2, '0')}`;
const where = (e: LogEntry) => CITY[e.d]?.name ?? '';
const steps = (n: number) => t('{0} step{1}', n, n === 1 ? '' : 's');

export type Factor = { key: string; icon: string; title: string; text: string; tip: string; avoidable: boolean };
/** Every way this catch can be read: your mistakes first, then what you could not help, each most telling first (decisions 76, 238). */
export function factors(s: SimState, end: LogEntry | undefined): Factor[] {
  const last = [...s.log].reverse().find((e) => e.kind === 'spotted');
  const sc: CatchScene = end?.scene ?? { hunters: 0, sides: 0, doing: last?.doing, chaseMin: 0, asleep: false, hiding: false, indoors: false, empty: [], wanted: s.wanted, look: s.runner.look, lead: last?.lead, why: last?.why ?? [] };
  const out: Factor[] = [];
  const doing = sc.doing ?? '';
  const odd = isOdd(doing);
  if (sc.speed) out.push({ key: 'speedhunt', icon: '🚧', title: t('Speedhunted'), text: t('The boss had you pinged till they got you. It took {0} of {1} pings.', sc.speed.ping, sc.speed.of), tip: t('When one starts, get under a roof. Pings blur in there.'), avoidable: true });
  if (sc.drone) out.push({ key: 'zapped', icon: '🛸', title: t('Zapped on the roof'), text: t('You stayed up too long. A drone found you and a hunter climbed up.'), tip: t('Roofs are a route, not a home. Get down before the drones come.'), avoidable: true });
  else if (sc.roof) out.push({ key: 'roof', icon: '🪜', title: t('Cornered on a roof'), text: t('A hunter climbed up after you and you ran out of roof.'), tip: t('Up top, keep a ladder, a gap or a cable between you and them.'), avoidable: true });
  if (end?.text === t('Pulled out of the dumpster')) out.push({ key: 'dumpster', icon: '🗑️', title: t('Trapped in a dumpster'), text: t('A hunter watched you climb in, then simply opened the lid.'), tip: t('Break line of sight first. In view, a dumpster is a cage.'), avoidable: true });
  if (sc.look === 'hacker' || [t('You were still in your hacker look.'), t('You walked right up to them in your hacker look.')].includes(end?.why?.[0] ?? '')) out.push({ key: 'hacker', icon: '🕶️', title: t('Recognised on sight'), text: t('You were still in your hacker clothes: every hunter has your photo.'), tip: t('Copy a local\'s look in the first minutes. Disguised, hunters only notice you up close.'), avoidable: true });
  if (sc.hunters >= 2 && sc.sides >= 2) out.push({ key: 'surrounded', icon: '🎯', title: t('Surrounded'), text: t('{0} hunters closed in from {1} sides. Every way out was covered.', sc.hunters, sc.sides), tip: t('When a second hunter shows up, break off: a corner, a door or smoke.'), avoidable: false });
  if (doing === 'rough' || (sc.asleep && !sc.indoors)) out.push({ key: 'asleep', icon: '💤', title: t('Caught napping'), text: t('They found you asleep out in the open.'), tip: t('Sleep where eyes can\'t reach: a shelter bed, a couch, or a bench behind a garden fence.'), avoidable: true });
  else if (odd) out.push({ key: 'redhanded', icon: '🫢', title: t('Caught red-handed'), text: t('They saw you {0}.', doingText(doing)), tip: t('Check for hunters before anything odd. A shop browse makes you normal again.'), avoidable: true });
  if (sc.lead === 'a ping') out.push({ key: 'ping', icon: '📡', title: t('The ping found you'), text: t('A ping sent them straight to your area while you were out in the open.'), tip: t('Ping coming? Get under a roof: the trace blurs.'), avoidable: true });
  if (sc.lead === COMB_LEAD) out.push({ key: 'ping', icon: '📡', title: t('Pinged twice in one place'), text: t('Two pings hit the same block, so they looked at everyone and into every hiding place there.'), tip: t('After a ping, leave the block before the next one.'), avoidable: true });
  if (sc.lead && /local|someone you|shopkeeper/.test(sc.lead)) out.push({ key: 'ratted', icon: '📞', title: t('Ratted out'), text: `${foundYou(sc.lead)}.`, tip: t('Grumpy locals talk. Keep clear of them while wanted.'), avoidable: true });
  if (sc.lead?.startsWith('a trace')) out.push({ key: 'traced', icon: '🛡️', title: t('Followed'), text: `${foundYou(sc.lead)}.`, tip: t('Leave districts when no hunter sees you, and avoid the metro at ★★ or more.'), avoidable: true });
  if (sc.empty.length) out.push({ key: 'slow', icon: '🐢', title: t('Too weak to run'), text: t('Running on empty ({0}) slowed you down.', sc.empty.map((k) => ({ thirst: t('water'), hunger: t('food'), energy: t('sleep') } as Record<string, string>)[k]).join(', ')), tip: t('Top up before a shard hunt. A couch night refills everything.'), avoidable: true });
  if (sc.wanted >= 2) out.push({ key: 'wanted', icon: '★', title: t('Wanted {0}', '★'.repeat(sc.wanted)), text: sc.wanted > 2 ? t('Three stars let hunters see you from further away and run faster.') : t('Two stars let hunters see you from further away and run faster.'), tip: t('After a chase, lie low for 2 calm hours and a star drops.'), avoidable: true });
  if (sc.chaseMin >= 15 && !out.some((f) => f.key === 'surrounded')) out.push({ key: 'outrun', icon: '🏃', title: t('Run down'), text: t('They stayed on your heels for {0} min.', sc.chaseMin), tip: t('Open streets lose chases. Break line of sight: corners, doors, fences.'), avoidable: false });
  if (!out.length) out.push({ key: 'luck', icon: '🎲', title: t('Wrong corner'), text: t('A patrol turned the corner right onto you.'), tip: t('Move with the crowd. Patrols turn corners when you least expect.'), avoidable: false });
  // What you could have done differently comes first (endings audit, 8): the reason never says you had no chance when you did.
  return [...out.filter((f) => f.avoidable), ...out.filter((f) => !f.avoidable)];
}

/** The main reason for a catch (factor key), for the nemesis trait and the mod (perk) it teaches. */
export function mainCause(s: SimState): string {
  const end = [...s.log].reverse().find((e) => e.kind === 'end');
  return factors(s, end)[0].key;
}

/** One line in a list: icon, title, optional small text. */
export type Row = { icon: string; title: string; sub?: string; tip?: string };
/** A card of the case file: what happened, and for a catch what to do about it (or that nothing would have helped). */
export type CaseCard = { icon: string; title: string; text: string; fix?: string; luck?: string };
export type DebriefDay = { day: number; spotted: number; clues: number; entries: { time: string; icon: string; text: string; where: string }[] };
/** The case file (decision 238): one card in front; `more` and `days` wait in "Full case file". */
export type Debrief = {
  kind: 'win' | 'caught' | 'collapsed' | 'late'; heading: string; card: CaseCard;
  /** The score line's numbers. */
  days: string; shards: string;
  stats: { value: string; label: string; icon: string }[]; more: { heading: string; rows: Row[] }[]; log: DebriefDay[];
};
/** The word an ending is known by, in the film and on the case file. */
export const endWord = (kind: Debrief['kind']): string => ({ win: t('ESCAPED'), caught: t('CAUGHT'), collapsed: t('COLLAPSED'), late: t('TOO LATE') })[kind];

/** "1/1 shard", "2/3 shards": a count as `runTally` and the debrief write it, with its word. */
export const shardsText = (of: string) => (of.endsWith('/1') ? t('{0} shard', of) : t('{0} shards', of));
/** Days survived (never more than the run asks for) and shards found: the debrief's first two numbers and the personal bests. */
export function runTally(s: SimState): { days: number; shards: number } {
  return { days: s.result?.kind === 'win' ? runDays(s) : Math.min(runDays(s), dayOf(s.t) - 1), shards: s.runner.clues };
}

/** A hunter this near (steps) makes an escape a close shave. */
export const CLOSE_SHAVE = 6;

/** Why you were caught, in one card: the first thing you could have done differently and its fix; without one, tough luck. */
function reason(s: SimState, end: LogEntry | undefined): { card: CaseCard; also: Factor[] } {
  const [main, ...rest] = factors(s, end), sc = end?.scene;
  // How they closed in belongs to the same moment, so it joins the mistake that let them.
  const how = main.key !== 'surrounded' && rest.some((f) => f.key === 'surrounded') ? t('{0} hunters closed in from {1} sides.', sc!.hunters, sc!.sides) : rest.find((f) => f.key === 'outrun')?.text;
  return {
    card: { icon: main.icon, title: main.title, text: main.avoidable && how ? `${main.text} ${how}` : main.text, ...(main.avoidable ? { fix: main.tip } : { luck: t('Tough luck. You played it clean.') }) },
    also: rest.filter((f) => f.avoidable),
  };
}

/** The end screen as data: one card that says why (or how close it was), and everything else for "Full case file". */
export function debriefData(s: SimState): Debrief {
  const res = s.result!, log = s.log, end = [...log].reverse().find((e) => e.kind === 'end');
  const spots = log.filter((e) => e.kind === 'spotted');
  const escapes = log.filter((e) => e.kind === 'escaped');
  const chaseMin = escapes.reduce((a, e) => a + (e.mins ?? 0), 0) + (end?.scene?.chaseMin ?? 0);
  const more: Debrief['more'] = [];
  let card: CaseCard;

  if (res.kind === 'caught') {
    const r = reason(s, end), last = spots[spots.length - 1];
    card = r.card;
    if (r.also.length) more.push({ heading: t('Also against you'), rows: r.also.map((f) => ({ icon: f.icon, title: f.title, sub: f.text, tip: f.tip })) });
    if (last) more.push({ heading: t('The turning point'), rows: [{ icon: '⏱️', title: `${clock(last.t)} · ${where(last)}`, sub: [last.doing ? sawYou(last.lead, last.doing) : last.text, ...(last.why ?? [])].join(' ') }] });
  } else if (res.kind === 'collapsed') {
    const need = end?.why?.[0] ?? t('a need ran empty');
    card = { icon: '🥀', title: t('Ran dry'), text: t('{0}{1}. No hunter needed.', need[0].toUpperCase(), need.slice(1)), fix: t('Drink before you set off, and keep water in reach.') };
    more.push({ heading: t('Also worth a try'), rows: [{ icon: '🛋️', title: t('Ask a friendly local for a couch at night: one night refills every need.') }] });
  } else {
    const close = [...spots, ...escapes].filter((e) => e.near !== undefined).sort((a, b) => a.near! - b.near!)[0];
    card = spots.length <= 1
      ? { icon: '😎', title: t('Clean getaway'), text: !spots.length ? t('Not a single hunter ever got onto you.') : close ? t('Seen once: {0} in {1}, {2} away. Never again.', clock(close.t), where(close), steps(close.near!)) : t('Seen once. Never again.') }
      : close && close.near! > CLOSE_SHAVE
        ? { icon: '😎', title: t('Kept your distance'), text: t('The nearest hunter got within {0}. {1}, {2}.', steps(close.near!), clock(close.t), where(close)) }
        : { icon: '😰', title: t('Close shave'), text: close ? t('{0} in {1}: a hunter got within {2} of you.', clock(close.t), where(close), steps(close.near!)) : t('Spotted {0} times and still out.', spots.length) };
    const best = [...spots].sort((a, b) => (a.near ?? 99) - (b.near ?? 99))[0];
    if (best?.lead) more.push({ heading: t('Their best move'), rows: [{ icon: '🎯', title: foundYou(best.lead), sub: leadAdvice(best.lead) }] });
  }
  // A habit worth knowing about: the same thing behind most spottings.
  const habits = tally(spots.map((e) => e.doing ?? '').filter((d) => d && !['walking', 'standing'].includes(d)));
  if (habits[0] && habits[0][1] >= 3) {
    const [d, n] = habits[0], after = d.startsWith('after.');
    more.push({ heading: t('Your habit'), rows: [{ icon: '🔁', title: after ? t('{0} of your {1} spottings came {2}', n, spots.length, doingText(d)) : t('{0} of your {1} spottings came while {2}', n, spots.length, doingText(d)) }] });
  }

  const days = [...new Set(log.map((e) => dayOf(e.t)))].map((d) => {
    const es = log.filter((e) => dayOf(e.t) === d && e.kind !== 'ping');
    return { day: d, spotted: es.filter((e) => e.kind === 'spotted').length, clues: es.filter((e) => e.kind === 'clue').length, entries: es.map((e) => ({ time: time(e.t), icon: ICON[e.kind], text: plain(e.text), where: where(e) })) };
  });
  const rt = runTally(s), sum = runSummary(s);
  const daysOf = `${rt.days}/${runDays(s)}`, shardsOf = `${rt.shards}/${shardsNeeded(s)}`;
  const stats = [
    { value: String(spots.length), label: t('Times spotted'), icon: 'eye' },
    { value: fmtTrip(Math.round(chaseMin)), label: t('Time on the run'), icon: 'hourglass' },
    { value: String(sum.close), label: t('Close calls'), icon: 'alert' },
    ...(sum.best ? [{ value: sum.best, label: t('Best chase'), icon: 'steps' }] : []),
    // No XP, no level.
    ...(!rules(s).xp ? [] : [{ value: String(sum.level), label: t('Level'), icon: 'star' }]),
  ];
  return { kind: res.kind, heading: endWord(res.kind), card, days: daysOf, shards: shardsOf, stats, more, log: days };
}

/** A log line without the emoji in it (a hack's icon): its row has a painted icon already. */
const plain = (text: string) => text.replace(/\p{Extended_Pictographic}\uFE0F? /gu, '');
/** What to do against that lead next time, when there is something. */
const leadAdvice = (lead: string): string | undefined =>
  lead === 'a ping' ? t('Get under a roof before a ping.') : lead === COMB_LEAD ? t('After a ping, leave the block before the next one.') : /out at night/.test(lead) ? t('After dark, keep off empty streets or stay out of sight.') : /local|someone you|shopkeeper/.test(lead) ? t('Unfriendly people talk to hunters.') : lead.startsWith('a trace') ? t('Leave districts unseen.') : undefined;
const tally = (xs: string[]) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
