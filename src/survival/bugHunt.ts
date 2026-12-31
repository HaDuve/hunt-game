// Find the bug (decision 344): a friend you ask for a couch is being listened to at home. You go there together, and before you sleep
// you look for the bug: the closer your phone is to it, the faster it beats. Somebody outside shines a light in by one of two windows
// now and then, and a wrong grip makes a noise. The curtain keeps one window dark, and the TV drowns out a wrong grip for a while. There
// are two bugs: the first sits in the furniture, the second may ride about on the robot, or hide while a router beats as well. Once you
// have both, one still hears you: tell it a lie, or take it along. Your friend is loyal after that, and you sleep.
// Pure rules, in cells of the flat (0..2 both ways, the back walls along 0): ui/Answers.tsx draws what you can do, dollhouse/signals.ts
// the light and the beat, dollhouse/rooms.ts `flat` the furniture.
import { CITY } from './city';
import { rules } from './custom';
import { t } from './i18n';
import { earn } from './rpg';
import { type Npc, type SimState, deckFull, guestAt, lure } from './sim';
import { dayOf, DAY, grid, huntersHere, rand, toast } from './simCore';
import { type Pos, SCALE, dist } from './world';

export const SWEEP = {
  /** How fast you walk in there, and the robot (cells a game minute). */
  speed: 0.125, robot: 0.06,
  /** The robot with the bug in it sees you this near (cells), and makes off this fast, for so long (game minutes). */
  flee: { near: 0.26, speed: 0.105, for: 5 },
  /** How long a look takes (game minutes), and how near you have to be (cells). */
  look: 3.6, reach: 0.13, catch: 0.17,
  /** Between two beats of your phone, from far off to right at it (game minutes), and how near that is (cells). */
  beats: [6, 4.6, 3.4, 2.2, 1.2], near: [0.95, 0.62, 0.36, 0.17],
  /** The light outside: how long till it comes, how long you see it coming, how long it goes across the room (game minutes); how wide
   *  it is to each side (radians), how long it has to rest on you, and how long till it counts again if you stay in it. */
  dark: [11, 19], warn: 8, pass: 11, half: 0.23, seen: 0.8, again: 3,
  /** Closing the curtain or turning on the TV takes this long, and the TV runs this long (game minutes). */
  act: 1.6, tv: 30,
  /** So often they may hear or see something before they come in. */
  heard: 3,
  /** So long after you come in they say the first thing (game minutes): the camera is still on its way. */
  hello: 3.5,
  /** Then you have this long to get out the back (game minutes). */
  out: 9,
  /** Your friend talks and is quiet for this long, where a router fools your phone (game minutes). */
  talk: 10, hush: 6,
  /** The hunters believe the lie until this hour, and this many of them go. */
  till: 12, gone: 3,
} as const;
export const HIDES = ['lamp', 'curtain', 'books', 'plant', 'sofa', 'stool', 'rug', 'tv', 'wardrobe', 'beanbag', 'bed', 'box', 'bag', 'table', 'fridge', 'sink', 'oven', 'bin'] as const;
export type Hide = (typeof HIDES)[number] | 'robot' | 'router';
/** What else you can do in there, once each. */
export type Act = 'close' | 'loud';
type Fixed = Exclude<Hide, 'robot'>;
/** How big the flat is (cells, both ways). */
export const FLAT = 2;
/** Where the signal comes from, how high the thing reaches (cells), and where you stand to look there. */
export const PLACE: Record<Fixed, { at: Pos; h: number; stand: Pos[] }> = {
  lamp: { at: { x: 0.15, y: 0.15 }, h: 0.42, stand: [{ x: 0.26, y: 0.26 }] },
  curtain: { at: { x: 0.35, y: 0.1 }, h: 0.38, stand: [{ x: 0.44, y: 0.2 }] },
  books: { at: { x: 0.1, y: 0.53 }, h: 0.34, stand: [{ x: 0.19, y: 0.52 }] },
  plant: { at: { x: 0.1, y: 0.77 }, h: 0.34, stand: [{ x: 0.19, y: 0.77 }] },
  sofa: { at: { x: 0.6, y: 0.56 }, h: 0.1, stand: [{ x: 0.63, y: 0.8 }] },
  stool: { at: { x: 0.93, y: 0.6 }, h: 0.1, stand: [{ x: 0.92, y: 0.76 }] },
  rug: { at: { x: 0.4, y: 0.86 }, h: 0, stand: [{ x: 0.42, y: 0.89 }] },
  tv: { at: { x: 1.33, y: 0.12 }, h: 0.32, stand: [{ x: 1.33, y: 0.29 }] },
  wardrobe: { at: { x: 1.8, y: 0.17 }, h: 0.42, stand: [{ x: 1.8, y: 0.36 }] },
  beanbag: { at: { x: 1.45, y: 0.7 }, h: 0.12, stand: [{ x: 1.45, y: 0.92 }, { x: 1.22, y: 0.7 }, { x: 1.68, y: 0.7 }] },
  bed: { at: { x: 1.45, y: 1.44 }, h: 0.12, stand: [{ x: 1.4, y: 1.1 }, { x: 1.4, y: 1.75 }] },
  box: { at: { x: 1.04, y: 1.5 }, h: 0.3, stand: [{ x: 0.91, y: 1.5 }] },
  bag: { at: { x: 1.78, y: 1.86 }, h: 0.08, stand: [{ x: 1.63, y: 1.88 }] },
  table: { at: { x: 0.64, y: 1.42 }, h: 0.14, stand: [{ x: 0.64, y: 1.66 }, { x: 0.64, y: 1.18 }] },
  fridge: { at: { x: 0.14, y: 1.09 }, h: 0.42, stand: [{ x: 0.32, y: 1.09 }] },
  sink: { at: { x: 0.14, y: 1.42 }, h: 0.2, stand: [{ x: 0.31, y: 1.42 }] },
  oven: { at: { x: 0.14, y: 1.76 }, h: 0.2, stand: [{ x: 0.31, y: 1.76 }] },
  bin: { at: { x: 0.9, y: 1.93 }, h: 0.12, stand: [{ x: 0.75, y: 1.9 }] },
  router: { at: { x: 1.92, y: 0.98 }, h: 0.04, stand: [{ x: 1.8, y: 0.98 }] },
};
/** What stands in your way (x0, y0, x1, y1): the sofa, the stool with the gap behind it, the lamp; the TV, the wardrobe, the beanbag; the
 *  shelf by the bed, the bed; the fridge, the counter, the table; the bin. */
const SOLID = [
  [0.235, 0.34, 0.915, 0.735], [0.86, 0.34, 1, 0.67], [0, 0, 0.21, 0.21], [1.08, 0, 1.58, 0.23], [1.62, 0, 2, 0.29], [1.31, 0.56, 1.59, 0.84],
  [0.98, 1.11, 1.12, 1.74], [1.1, 1.18, 1.82, 1.68], [0, 0.96, 0.25, 1.22], [0, 1.2, 0.25, 1.95], [0.48, 1.26, 0.8, 1.58], [0.83, 1.86, 0.97, 2],
] as const;
const ROOM = [0.13, 0.13, 1.93, 1.93] as const;
/** Where the robot goes, there and back. */
const ROUND: Pos[] = [{ x: 1.86, y: 0.46 }, { x: 1.12, y: 0.46 }, { x: 1.12, y: 0.96 }, { x: 0.38, y: 0.98 }, { x: 0.38, y: 1.82 }, { x: 1.45, y: 1.84 }];
/** The two windows (cells of the flat): over the sofa, and over the kitchen counter. `at`: where the light stands outside, `face`: which way
 *  it points at rest, `pane`: the glass (x0, y0, x1, y1), `mid`: where it glows. */
export const WINDOWS = [
  { at: { x: 0.54, y: -0.3 }, face: Math.PI / 2, pane: [0.36, 0.07, 0.72, 0.07], mid: { x: 0.54, y: 0.1 } },
  { at: { x: -0.3, y: 1.45 }, face: 0, pane: [0.07, 1.27, 0.07, 1.63], mid: { x: 0.1, y: 1.45 } },
] as const;
/** What the light can't get past: the back of the sofa, the wardrobe, the shelf by the bed, the fridge. */
const TALL = [[0.3, 0.37, 0.88, 0.46], [1.65, 0, 2, 0.26], [1, 1.13, 1.09, 1.72], [0, 0.99, 0.22, 1.19]] as const;
export type Sweep = {
  npc: number;
  /** `ask`: on the street, `walk`: on the way there, `hunt`: you look for it, `found`: what now?, `out`: they are at the
   *  door, and you leave by the back. */
  phase: 'ask' | 'walk' | 'hunt' | 'found' | 'out';
  since: number; say: string;
  /** Where the bug is, and whether there is another after it: the first sits in the furniture, the second may ride on the robot, or
   *  hide beside a router that beats too. */
  bug: Hide; more: boolean; router: boolean;
  /** The first one, on its way to you (cells of the room, and when). */
  got1: { at: Pos; since: number } | null;
  /** You in the room (cells of the room), the way you push, and where a tap sends you. */
  me: Pos; push: Pos | null; way: Pos[];
  robot: Pos; leg: number; back: boolean; /** It makes off until then (game minutes), and they told you so. */ flees: number; ran: boolean;
  /** What you look into, and since when; where you looked already. */
  look: { at: Hide | Act; since: number } | null; done: Hide[];
  /** The next beat, how strong the last one was (0..4), and when. */
  beat: number; level: number; beatAt: number;
  /** The light: when it is next at the window, which way it goes, how long it has been on you, and when it last got you. */
  pass: number; win: 0 | 1; dir: 1 | -1; lit: number; got: number;
  /** The curtain is closed, and the TV runs until then (0: nobody turned it on yet). */
  shut: boolean; tv: number;
  /** How often they heard or saw something. */
  heard: number;
  /** Your friend talks from time to time (a router only): since when, and what they have told so far. */
  talks: number; told: number;
  /** They told you what your phone does, once you had a look round, and about the light. */
  told0: boolean; warned: boolean;
};

const says = (s: SimState, line: string, text = '') => { const n = s.npcs[s.sweep!.npc]; toast(s, text, n.pos, { kind: 'npc', id: n.id }, line); };
/** Is there a home to look round in? */
export const bugNow = (s: SimState) => !s.sweep && !s.scout;
/** They have a couch for you, and something on their mind. */
export function startSweep(s: SimState, n: Npc): boolean {
  if (!bugNow(s)) return false;
  const at = HIDES[Math.floor(rand(s) * HIDES.length)];
  s.sweep = {
    npc: n.id, phase: 'ask', since: s.t, say: t('Sure. But at home, somebody hears every word I say.'), bug: at, more: true, got1: null, router: false,
    me: { x: 0.9, y: 0.9 }, push: null, way: [], robot: { ...ROUND[0] }, leg: 1, back: false, flees: 0, ran: false, look: null, done: [], beat: 0, level: 0, beatAt: -1e9, pass: 0, win: 0, dir: 1, shut: false, tv: 0, lit: 0, got: 0, heard: 0, talks: 0, told: 0, told0: false, warned: false,
  };
  return true;
}
/** Inside: you look for it. `at`: where you came in. */
export function enterSweep(s: SimState, at: Pos) {
  const e = s.sweep!;
  e.phase = 'hunt'; e.since = s.t; e.me = free(at); e.beat = s.t + 3; e.pass = s.t + 13 + 6 * rand(s); e.dir = rand(s) < 0.5 ? 1 : -1; e.win = rand(s) < 0.5 ? 0 : 1; e.talks = s.t + 10;
  place(s);
}
/** On the way there, or in there looking for it. */
export const sweeping = (s: SimState) => !!s.sweep && s.sweep.phase !== 'ask' && s.sweep.phase !== 'walk' && !!s.stay;

const inside = (p: Pos) => p.x >= ROOM[0] && p.x <= ROOM[2] && p.y >= ROOM[1] && p.y <= ROOM[3] && !SOLID.some(([a, b, c, d]) => p.x > a && p.x < c && p.y > b && p.y < d);
/** The nearest free spot. */
export function free(p: Pos): Pos {
  if (inside(p)) return { ...p };
  let best = { x: 0.5, y: 0.86 }, far = Infinity;
  for (let x = ROOM[0]; x <= ROOM[2]; x += 0.02) for (let y = ROOM[1]; y <= ROOM[3]; y += 0.02) { const q = { x, y }, d = dist(p, q); if (d < far && inside(q)) { far = d; best = q; } }
  return best;
}
const clear = (a: Pos, b: Pos) => { const n = Math.ceil(dist(a, b) / 0.02) || 1; for (let i = 1; i <= n; i++) if (!inside({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })) return false; return true; };
/** The corners you walk round by, one step off every piece of furniture, and how far each is from each in a straight line. */
const OFF = 0.012;
const CORNERS: Pos[] = SOLID.flatMap(([a, b, c, d]) => [{ x: a - OFF, y: b - OFF }, { x: c + OFF, y: b - OFF }, { x: a - OFF, y: d + OFF }, { x: c + OFF, y: d + OFF }]).filter(inside);
const LINKS: [number, number][][] = CORNERS.map((a, i) => CORNERS.flatMap((b, j): [number, number][] => (i !== j && clear(a, b) ? [[j, dist(a, b)]] : [])));
/** The shortest way round the furniture: corner by corner (cells of the flat). */
export function wayTo(a: Pos, to: Pos): Pos[] {
  const b = free(to);
  if (clear(a, b)) return [b];
  const N = CORNERS.length, far = CORNERS.map((c) => (clear(a, c) ? dist(a, c) : Infinity)), from = new Array<number>(N).fill(-1), done = new Set<number>(), end = CORNERS.map((c) => (clear(c, b) ? dist(c, b) : Infinity));
  for (;;) {
    let i = -1; for (let k = 0; k < N; k++) if (!done.has(k) && far[k] < Infinity && (i < 0 || far[k] < far[i])) i = k;
    if (i < 0) break;
    done.add(i);
    for (const [j, d] of LINKS[i]) if (far[i] + d < far[j]) { far[j] = far[i] + d; from[j] = i; }
  }
  let last = -1; for (let k = 0; k < N; k++) if (far[k] + end[k] < (last < 0 ? Infinity : far[last] + end[last])) last = k;
  if (last < 0) return [];
  const way = [b]; for (let i = last; i >= 0; i = from[i]) way.unshift({ ...CORNERS[i] });
  return way;
}
/** You push that way (cells; length 0..1), or let go. */
export function pushSweep(s: SimState, v: Pos | null) { const e = s.sweep; if (!e || e.phase !== 'hunt') return; e.push = v; if (v) { e.way = []; e.look = null; } }
/** You tap a spot in the flat (cells): there you go. On something to look into, high or low, up to it. */
export function tapSweep(s: SimState, p: Pos) {
  const e = s.sweep;
  if (!e || e.phase !== 'hunt') return;
  // A thing `h` high covers the floor behind it, as you look at it from the front: 1.22 cells back on both axes for each cell of height.
  const off = (k: Fixed) => { const q = PLACE[k], up = q.h * 1.22, u = Math.max(0, Math.min(up, (q.at.x - p.x + q.at.y - p.y) / 2)); return dist({ x: q.at.x - u, y: q.at.y - u }, p); };
  const on = (Object.keys(PLACE) as Fixed[]).filter((k) => e.router || k !== 'router').map((k) => ({ k, d: off(k) })).sort((a, b) => a.d - b.d)[0];
  const to = on.d < 0.11 ? PLACE[on.k].stand.reduce((a, b) => (wayLen(e.me, b) < wayLen(e.me, a) ? b : a)) : p;
  e.look = null; e.push = null; e.way = wayTo(e.me, to);
}
const wayLen = (a: Pos, b: Pos) => { const w = wayTo(a, b); return w.length ? w.reduce((sum, q, i) => sum + dist(i ? w[i - 1] : a, q), 0) : 9; };
/** What you could look into from where you stand. */
export function atHand(e: Sweep): Hide | null {
  if (!e.done.includes('robot') && dist(e.me, e.robot) <= SWEEP.catch) return 'robot';
  const c = (Object.keys(PLACE) as Fixed[]).filter((k) => (e.router || k !== 'router') && !e.done.includes(k)).flatMap((k) => PLACE[k].stand.map((q) => ({ k, d: dist(q, e.me) }))).sort((a, b) => a.d - b.d)[0];
  return c && c.d <= SWEEP.reach ? c.k : null;
}
/** What else you could do there: close the curtain, turn on the TV. */
export function actAt(e: Sweep): Act | null {
  const by = (k: Fixed) => dist(e.me, PLACE[k].stand[0]) <= SWEEP.reach;
  return !e.shut && by('curtain') ? 'close' : !e.tv && by('tv') ? 'loud' : null;
}
/** All you can do from where you stand. */
const options = (e: Sweep): (Hide | Act)[] => (e.look ? [] : [atHand(e), actAt(e)].filter((k): k is Hide | Act => !!k));
const WORDS: Record<Hide | Act, () => string> = {
  close: () => t('Close the curtain'), loud: () => t('Turn on the TV'),
  tv: () => t('Look behind the TV'), wardrobe: () => t('Look in the wardrobe'), beanbag: () => t('Look under the beanbag'), bed: () => t('Look under the mattress'), box: () => t('Look in the box'), bag: () => t('Look in the bag'),
  table: () => t('Look under the table'), fridge: () => t('Look in the fridge'), sink: () => t('Look under the sink'), oven: () => t('Look in the oven'), bin: () => t('Look in the bin'),
  lamp: () => t('Look in the lamp'), curtain: () => t('Look behind the curtain'), books: () => t('Look behind the books'), plant: () => t('Look in the plant pot'),
  sofa: () => t('Look under the cushions'), stool: () => t('Look under the stool'), rug: () => t('Look under the rug'), robot: () => t('Grab the robot'), router: () => t('Open the router'),
};
/** Nowhere to keep it: your deck is full, or this run has no hacks. */
const noRoom = (s: SimState) => deckFull(s) || !rules(s).hacks;
/** Where the lie sends them: next door. */
const decoy = (s: SimState) => { const to = Object.values(CITY[s.d].gates) as number[]; return to[s.sweep!.npc % to.length]; };
export function sweepTalk(s: SimState): { npc: number; key: string; say: string; answers: string[] } | null {
  const e = s.sweep;
  if (!e || e.phase === 'walk' || e.phase === 'out') return null;
  if (e.phase === 'ask') return { npc: e.npc, key: 'sweepask', say: e.say, answers: [t('I’ll find it.'), t('I just need sleep.')] };
  if (!s.stay) return null;
  if (e.phase === 'found') return { npc: e.npc, key: 'sweepfound', say: e.say, answers: [t('“I sleep in {0} tonight.”', CITY[decoy(s)].name), noRoom(s) ? t('Switch it off.') : t('Keep it. Now we listen.')] };
  const now = options(e);
  return now.length ? { npc: e.npc, key: `sweep${now.join()}`, say: '', answers: now.map((k) => WORDS[k]()) } : null;
}
export function sweepReply(s: SimState, i: number): boolean {
  const e = s.sweep, now = sweepTalk(s);
  if (!e || !now?.answers[i]) return false;
  const n = s.npcs[e.npc];
  if (e.phase === 'ask') {
    if (i) { over(s); } else { e.phase = 'walk'; e.since = s.t; }
    guestAt(s, n);
    return true;
  }
  if (e.phase === 'hunt') { e.look = { at: options(e)[i], since: s.t }; e.push = null; e.way = []; return true; }
  // It is yours. Your friend is loyal, and you both turn in.
  if (i) { const keep = !noRoom(s); if (keep) s.jokers.push('reveal'); says(s, keep ? t('Good. Let them talk for a change.') : t('Finally. Good night.'), keep ? t('📻 The bug is on your deck: a radio tap.') : ''); }
  else { const d = decoy(s); lure(s, d, SWEEP.gone, dayOf(s.t) * DAY + SWEEP.till * 60); says(s, t('Ha. I can hear them leave.'), t('🐞 They look for you in {0} now, till noon.', CITY[d].name)); }
  s.sweep = null; delete n.asked; delete n.favour;
  n.affinity = Math.max(3, n.affinity);
  if (!n.loyal) { n.loyal = true; earn(s, 'loyal', s.runner.pos); }
  s.stay!.since = s.t; s.stay!.from = { ...s.runner.pos }; s.stay!.way = wayTo(e.me, { x: 0.62, y: 0.84 }); s.runner.sleep = { quality: 'couch', since: s.t };
  return true;
}
/** Over, without the bug: they ask somebody else, or you, another day. */
function over(s: SimState) { const n = s.npcs[s.sweep!.npc]; s.sweep = null; n.asked = dayOf(s.t) * DAY; delete n.favour; }

/** Where the light is now: from the window into the room, as an angle, and how strong (0..1); null while it is dark. */
export function beam(s: SimState): { at: Pos; dir: number; k: number } | null {
  const e = s.sweep;
  if (!e || e.phase !== 'hunt') return null;
  const u = (s.t - e.pass) / SWEEP.pass;
  if (u < -SWEEP.warn / SWEEP.pass || u > 1) return null;
  const edge = 0.68, a = e.dir * edge * (Math.max(0, u) * 2 - 1);
  const w = WINDOWS[e.win];
  return { at: w.at, dir: w.face - a, k: u < 0 ? 0 : Math.min(1, u * 8, (1 - u) * 8) };
}
/** How near the light is to coming in (0..1), for the glow in the window. */
export const coming = (s: SimState) => { const e = s.sweep; return e?.phase === 'hunt' ? Math.max(0, Math.min(1, 1 - (e.pass - s.t) / SWEEP.warn)) * (s.t < e.pass + SWEEP.pass ? 1 : 0) : 0; };
/** How far the light gets that way (cells): in by the window, up to the first thing it can't get past. */
function reach(win: 0 | 1, a: number): number {
  const { at, pane: [x0, y0, x1, y1] } = WINDOWS[win], c = Math.cos(a), d = Math.sin(a), k = win ? (x0 - at.x) / c : (y0 - at.y) / d, x = at.x + c * k, y = at.y + d * k;
  if (!(k > 0) || (win ? y < y0 || y > y1 : x < x0 || x > x1)) return 0;
  let far = Math.min(c > 0 ? (FLAT - 0.02 - at.x) / c : c < 0 ? (0.06 - at.x) / c : Infinity, d > 0 ? (FLAT - 0.02 - at.y) / d : d < 0 ? (0.06 - at.y) / d : Infinity);
  for (const [a0, b0, a1, b1] of TALL) {
    const u = [(a0 - at.x) / c, (a1 - at.x) / c].sort((p, q) => p - q), v = [(b0 - at.y) / d, (b1 - at.y) / d].sort((p, q) => p - q), near = Math.max(u[0], v[0]);
    if (near > k - 0.02 && near <= Math.min(u[1], v[1])) far = Math.min(far, near);
  }
  return far;
}
/** The light, for the eye: the glass it comes in by, then the edge of it round the flat (cells). */
export function lightFan(s: SimState): { pts: Pos[]; k: number } | null {
  const b = beam(s), n = 25;
  if (!b?.k) return null;
  // It starts at the glass: nothing of it is seen outside the room.
  const w = s.sweep!.win, [x0, y0, x1, y1] = WINDOWS[w].pane, c = Math.cos(b.dir), d = Math.sin(b.dir), k = w ? (x0 - b.at.x) / c : (y0 - b.at.y) / d;
  const pane = { x: Math.max(x0, Math.min(x1, b.at.x + c * k)), y: Math.max(y0, Math.min(y1, b.at.y + d * k)) };
  return { pts: [pane, ...Array.from({ length: n }, (_, i) => { const a = b.dir + SWEEP.half * ((i / (n - 1)) * 2 - 1), l = reach(w, a); return l ? { x: b.at.x + Math.cos(a) * l, y: b.at.y + Math.sin(a) * l } : pane; })], k: b.k };
}
/** Out of the way of a light in that window altogether: behind the sofa or the shelf, or beside the window. */
export const shaded = (p: Pos, win: 0 | 1) => { const l = WINDOWS[win].at; return dist(p, l) > reach(win, Math.atan2(p.y - l.y, p.x - l.x)); };
/** The nearest spot out of the light that comes next. */
export function cover(e: Sweep): Pos {
  let best = e.me, far = Infinity;
  for (let x = ROOM[0]; x <= ROOM[2]; x += 0.06) for (let y = ROOM[1]; y <= ROOM[3]; y += 0.06) { const q = { x, y }, d = dist(e.me, q); if (d < far && inside(q) && shaded(q, e.win)) { const l = wayLen(e.me, q); if (l < far) { far = l; best = q; } } }
  return best;
}
export function lit(s: SimState): boolean {
  const e = s.sweep, b = beam(s);
  return !!e && !!b && b.k > 0 && !shaded(e.me, e.win) && Math.abs(Math.atan2(e.me.y - b.at.y, e.me.x - b.at.x) - b.dir) <= SWEEP.half;
}
/** Your friend is talking right now (it is what the bug sends). */
export const talking = (s: SimState) => { const e = s.sweep; return !!e && s.t >= e.talks && s.t < e.talks + SWEEP.talk; };
/** What your phone hears (0..4). Where you look into something you are right at it. */
function level(s: SimState): number {
  const e = s.sweep!, of = (k: Hide) => { const d = k === 'robot' ? dist(e.me, e.robot) : Math.min(dist(e.me, PLACE[k].at), ...PLACE[k].stand.map((q) => dist(e.me, q) + 0.03)); return SWEEP.near.filter((q) => d < q).length; };
  if (!e.router) return of(e.bug);
  return Math.max(of('router'), talking(s) ? of(e.bug) : 0);
}
/** You and your friend stand in their room, for everything that wants to know where you are. */
function place(s: SimState) {
  const h = s.stay!.house, at = (p: Pos) => ({ x: (h.x + p.x) * SCALE - 0.5, y: (h.y + p.y) * SCALE - 0.5 });
  s.runner.pos = at(s.sweep!.me);
  s.npcs[s.sweep!.npc].pos = at(HOST);
}
/** Your friend waits here, out of the way. */
export const HOST: Pos = { x: 0.92, y: 0.22 };
function noise(s: SimState, line: string) {
  const e = s.sweep!;
  if (++e.heard < SWEEP.heard) { says(s, e.heard === SWEEP.heard - 1 ? t('Once more and they come in!') : line); return; }
  e.phase = 'out'; e.since = s.t; e.look = null; e.push = null; e.way = wayTo(e.me, BACK);
  says(s, t('They’re at the door! Out the back!'));
}
/** Out the back: the corner by the lamp. */
const BACK: Pos = { x: 0.23, y: 0.25 };
/** The couch is off, and so is the plan. */
function leave(s: SimState) {
  const e = s.sweep!, st = s.stay!, n = s.npcs[e.npc], g = grid(s), r = s.runner, away = g.FLOOR.filter((p) => { const d = dist(p, st.door); return d >= 9 && d <= 16 && g.cellAt(p) === '.' && !g.lineOfSight(p, st.door); });
  toast(s, t('🐞 They heard you. The couch is off.')); over(s); s.stay = null; r.sleep = null;
  r.pos = away.length ? { ...away[Math.floor(rand(s) * away.length)] } : { ...st.door };
  n.pos = { ...st.door }; n.path = []; n.inside = [s.t, s.t + 600]; n.indoors = true;
  const h = huntersHere(s).filter((x) => x.mode === 'patrol' && !x.check).sort((a, b) => dist(a.pos, st.door) - dist(b.pos, st.door))[0];
  if (h) { h.mode = 'investigate'; h.target = { ...st.door }; h.repathAt = 0; h.giveUpAt = s.t + 60; h.path = []; }
}
/** On along your way, that far (cells). */
function walkOn(e: Sweep, left: number) {
  while (e.way.length && left > 0) {
    const to = e.way[0], d = dist(e.me, to), v = Math.min(d, left);
    if (d > 1e-4) e.me = { x: e.me.x + ((to.x - e.me.x) / d) * v, y: e.me.y + ((to.y - e.me.y) / d) * v };
    left -= v; if (d - v < 1e-3) e.way.shift(); else break;
  }
}
/** That was one of them. The other is of another kind. */
function second(s: SimState) {
  const e = s.sweep!, was = e.bug, kind = Math.floor(rand(s) * 5), free = HIDES.filter((k) => k !== was && !e.done.includes(k) && (kind === 4 || k !== 'stool'));
  e.more = false; e.done.push(was); e.got1 = { at: { ...PLACE[was as Fixed].at }, since: s.t };
  e.bug = (kind < 2 && !e.done.includes('robot')) || !free.length ? 'robot' : free[Math.floor(rand(s) * free.length)]; e.router = e.bug !== 'robot' && kind < 4;
  if (e.router) e.talks = s.t + 6;
  says(s, t('Got one. But it still beeps!'));
}
/** The next time somebody shines a light in: sooner once they heard something. */
const nextPass = (s: SimState) => s.t + (SWEEP.dark[0] + (SWEEP.dark[1] - SWEEP.dark[0]) * rand(s)) * (1 - 0.2 * s.sweep!.heard);
export function tickSweep(s: SimState, dt: number) {
  const e = s.sweep;
  if (!e) return;
  const n = s.npcs[e.npc], r = s.runner;
  if (e.phase === 'ask') { if (!n || dist(n.pos, r.pos) > 9 || s.travel) over(s); return; }
  // The walk there is the couch's own (sim.ts): if that is off, so is this.
  if (e.phase === 'walk') { if (!s.escort && !s.goal) over(s); return; }
  if (!s.stay) { over(s); return; }
  if (e.phase === 'out') { walkOn(e, SWEEP.speed * 1.6 * dt); place(s); if (s.t - e.since >= SWEEP.out) leave(s); return; }
  if (e.phase !== 'hunt') return;
  // The robot does its round, unless you have hold of it.
  if (e.look?.at !== 'robot' && !e.done.includes('robot')) {
    // With the bug in it somebody else has the controls: it turns round when you come up to it, and runs. It knows only its own way, so
    // you catch it at either end.
    if (e.bug === 'robot' && !e.more && s.t >= e.flees && dist(e.me, e.robot) < SWEEP.flee.near) {
      e.flees = s.t + SWEEP.flee.for;
      const next = ROUND[e.leg], prev = ROUND[e.leg + (e.back ? 1 : -1)] ?? next, away = (p: Pos) => { const l = dist(p, e.robot) || 1, m = dist(e.me, e.robot) || 1; return ((p.x - e.robot.x) * (e.robot.x - e.me.x) + (p.y - e.robot.y) * (e.robot.y - e.me.y)) / l / m; };
      if (away(prev) > away(next)) { e.leg += e.back ? 1 : -1; e.back = !e.back; }
      if (!e.ran) { e.ran = true; says(s, t('It’s running away! Cut it off!')); }
    }
    const to = ROUND[e.leg], d = dist(e.robot, to), v = Math.min(d, (s.t < e.flees ? SWEEP.flee.speed : SWEEP.robot) * dt);
    if (d > 0.001) e.robot = { x: e.robot.x + ((to.x - e.robot.x) / d) * v, y: e.robot.y + ((to.y - e.robot.y) / d) * v };
    if (d - v < 0.004) { if (e.leg === ROUND.length - 1) e.back = true; else if (e.leg === 0) e.back = false; e.leg += e.back ? -1 : 1; }
  }
  // You.
  const left = SWEEP.speed * dt;
  if (e.push) {
    const m = Math.hypot(e.push.x, e.push.y) || 1, x = (e.push.x / Math.max(1, m)) * left, y = (e.push.y / Math.max(1, m)) * left;
    for (const q of [{ x: e.me.x + x, y: e.me.y + y }, { x: e.me.x + x, y: e.me.y }, { x: e.me.x, y: e.me.y + y }]) if (inside(q)) { e.me = q; break; }
  } else walkOn(e, left);
  if (!e.told0 && s.t >= e.since + SWEEP.hello) { e.told0 = true; says(s, t('Your phone picks it up. Follow the beat.')); }
  // The next bit of small talk, for the bug.
  if (s.t >= e.talks + SWEEP.talk + SWEEP.hush) e.talks = s.t;
  if (e.router && talking(s) && s.t - dt < e.talks) says(s, chatter()[e.told++ % 4]);
  if (s.t >= e.beat) { e.level = level(s); e.beatAt = s.t; e.beat = s.t + SWEEP.beats[e.level]; }
  // The light.
  if (s.t >= e.pass - SWEEP.warn && !e.warned) { e.warned = true; says(s, t('Someone’s at the window. Out of the light!')); }
  e.lit = lit(s) ? e.lit + dt : 0;
  if (e.lit >= SWEEP.seen && s.t >= e.got + SWEEP.again) { e.got = s.t; noise(s, t('They saw something move!')); if (s.sweep !== e) return; }
  if (s.t > e.pass + SWEEP.pass) { e.pass = nextPass(s); e.dir = rand(s) < 0.5 ? 1 : -1; e.win = e.shut || rand(s) < 0.5 ? 1 : 0; }
  // The curtain, or the TV.
  if ((e.look?.at === 'close' || e.look?.at === 'loud') && s.t - e.look.since >= SWEEP.act) {
    const at = e.look.at; e.look = null;
    if (at === 'loud') { e.tv = s.t + SWEEP.tv; says(s, t('Good. Now all they hear is the news.')); }
    else { e.shut = true; if (!e.win) { e.win = 1; e.pass = nextPass(s); } says(s, t('Good. But the kitchen has no curtain.')); }
  }
  // What you look into.
  if (e.look && s.t - e.look.since >= SWEEP.look) {
    const at = e.look.at as Hide; e.look = null;
    if (at === e.bug && e.more) { second(s); place(s); return; }
    if (at === e.bug) { e.phase = 'found'; e.say = t('That’s it. And it still hears us.'); e.push = null; e.way = []; place(s); return; }
    e.done.push(at);
    if (s.t < e.tv) { says(s, t('Not in there. Good thing the TV is on.')); place(s); return; }
    noise(s, at === 'router' ? t('No, that beeps all day. Listen when I talk!') : t('Not in there. And they heard that!'));
    if (s.sweep !== e) return;
  }
  place(s);
}
/** What your friend says for the bug: a router beats all the time, the bug only while somebody talks. */
const chatter = () => [t('My router beeps too. The bug only sends when I talk.'), t('So the lift got stuck again, and guess who was in it.'), t('My boss wants a talk on Monday. A talk!'), t('And the neighbour sings. Every night. In the shower.')];
