// Find the bug (decision 343): a friend you ask for a couch is being listened to at home. You go there together, and before you sleep
// you look for the bug: the closer your phone is to it, the faster it beats. Somebody outside shines a light through the window now
// and then, and a wrong grip makes a noise. There are two: the first sits in the furniture, the second may
// ride about on the robot, or hide beside a router that beats as well. Once you have both, one still hears you: tell it a lie, or take it along. Your friend is loyal after that, and you sleep.
// Pure rules, in cells of the one room (0..1): ui/Answers.tsx draws what you can do, dollhouse/signals.ts the light and the beat.
import { CITY } from './city';
import { rules } from './custom';
import { t } from './i18n';
import { earn } from './rpg';
import { type Npc, type SimState, deckFull, guestAt, lure } from './sim';
import { dayOf, DAY, grid, huntersHere, rand, toast } from './simCore';
import { type Pos, SCALE, dist } from './world';

export const SWEEP = {
  /** How fast you walk in there, and the robot (cells a game minute). */
  speed: 0.095, robot: 0.045,
  /** The robot with the bug in it sees you this near (cells), and makes off this fast, for so long (game minutes). */
  flee: { near: 0.24, speed: 0.082, for: 5 },
  /** How long a look takes (game minutes), and how near you have to be (cells). */
  look: 3.6, reach: 0.13, catch: 0.17,
  /** Between two beats of your phone, from far off to right at it (game minutes), and how near that is (cells). */
  beats: [6, 4.6, 3.4, 2.2, 1.2], near: [0.62, 0.44, 0.3, 0.17],
  /** The light outside: how long till it comes, how long you see it coming, how long it goes across the room (game minutes); how wide
   *  it is to each side (radians), and how long it has to rest on you. */
  dark: [14, 24], warn: 7, pass: 11, half: 0.2, seen: 1,
  /** So often they may hear or see something before they come in. */
  heard: 3,
  /** So long after you come in they say the first thing (game minutes): the camera is still on its way. */
  hello: 3.5,
  /** Then you have this long to get out the back (game minutes). */
  out: 9,
  /** Your friend talks and is quiet for this long, where a router fools your phone (game minutes). */
  talk: 9, hush: 9,
  /** The hunters believe the lie until this hour, and this many of them go. */
  till: 12, gone: 3,
} as const;
export const HIDES = ['lamp', 'curtain', 'books', 'plant', 'sofa', 'stool', 'rug'] as const;
export type Hide = (typeof HIDES)[number] | 'robot' | 'router';
/** Where the signal comes from, and where you stand to look there. */
export const PLACE: Record<Exclude<Hide, 'robot'>, { at: Pos; stand: Pos[] }> = {
  lamp: { at: { x: 0.15, y: 0.15 }, stand: [{ x: 0.26, y: 0.26 }] },
  curtain: { at: { x: 0.35, y: 0.1 }, stand: [{ x: 0.44, y: 0.2 }] },
  books: { at: { x: 0.1, y: 0.53 }, stand: [{ x: 0.19, y: 0.52 }] },
  plant: { at: { x: 0.1, y: 0.77 }, stand: [{ x: 0.19, y: 0.77 }] },
  sofa: { at: { x: 0.6, y: 0.56 }, stand: [{ x: 0.63, y: 0.8 }] },
  stool: { at: { x: 0.93, y: 0.6 }, stand: [{ x: 0.92, y: 0.76 }] },
  rug: { at: { x: 0.4, y: 0.86 }, stand: [{ x: 0.42, y: 0.89 }] },
  router: { at: { x: 0.92, y: 0.91 }, stand: [{ x: 0.8, y: 0.89 }] },
};
/** What stands in your way (x0, y0, x1, y1): the sofa, the stool with the gap behind it, and the lamp. */
const SOLID = [[0.235, 0.34, 0.915, 0.735], [0.86, 0.34, 1, 0.67], [0, 0, 0.21, 0.21]] as const;
const ROOM = [0.13, 0.13, 0.95, 0.95] as const;
/** Where the robot goes, there and back. */
const ROUND: Pos[] = [{ x: 0.84, y: 0.26 }, { x: 0.3, y: 0.27 }, { x: 0.19, y: 0.36 }, { x: 0.19, y: 0.84 }, { x: 0.7, y: 0.86 }];
/** The light: where it stands outside, and the window it comes in by. */
const LIGHT = { x: 0.54, y: -0.3 }, WINDOW = { x0: 0.36, x1: 0.72, y: 0.07 };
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
  look: { at: Hide; since: number } | null; done: Hide[];
  /** The next beat, how strong the last one was (0..4), and when. */
  beat: number; level: number; beatAt: number;
  /** The light: when it is next at the window, which way it goes, how long it has been on you, and whether it got you this time. */
  pass: number; dir: 1 | -1; lit: number; got: boolean;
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
    me: { x: 0.9, y: 0.9 }, push: null, way: [], robot: { ...ROUND[0] }, leg: 1, back: false, flees: 0, ran: false, look: null, done: [], beat: 0, level: 0, beatAt: -1e9, pass: 0, dir: 1, lit: 0, got: false, heard: 0, talks: 0, told: 0, told0: false, warned: false,
  };
  return true;
}
/** Inside: you look for it. `at`: where you came in. */
export function enterSweep(s: SimState, at: Pos) {
  const e = s.sweep!;
  e.phase = 'hunt'; e.since = s.t; e.me = free(at); e.beat = s.t + 3; e.pass = s.t + 16 + 8 * rand(s); e.dir = rand(s) < 0.5 ? 1 : -1; e.talks = s.t + 10;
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
/** Round the sofa, by the corners: in front of it on the left, behind it, and by the stool. */
const CORNERS: Pos[] = [{ x: 0.19, y: 0.84 }, { x: 0.22, y: 0.27 }, { x: 0.93, y: 0.8 }];
export function wayTo(a: Pos, to: Pos): Pos[] {
  const b = free(to), [f, k, r] = CORNERS, round = [[b], [f, b], [k, b], [f, k, b], [k, f, b]], tries = [...round, [r, b], [f, r, b], [k, f, r, b], ...round.map((w) => [r, ...w])].filter((w) => w.every((q, i) => clear(i ? w[i - 1] : a, q)));
  const len = (w: Pos[]) => w.reduce((sum, q, i) => sum + dist(i ? w[i - 1] : a, q), 0);
  return tries.sort((x, y) => len(x) - len(y))[0] ?? [];
}
/** You push that way (cells; length 0..1), or let go. */
export function pushSweep(s: SimState, v: Pos | null) { const e = s.sweep; if (!e || e.phase !== 'hunt') return; e.push = v; if (v) { e.way = []; e.look = null; } }
/** You tap a spot in the room (cells of the room): there you go. On something to look into, up to it. */
export function tapSweep(s: SimState, p: Pos) {
  const e = s.sweep;
  if (!e || e.phase !== 'hunt') return;
  const on = (Object.keys(PLACE) as Exclude<Hide, 'robot'>[]).filter((k) => e.router || k !== 'router').map((k) => ({ k, d: dist(PLACE[k].at, p) })).sort((a, b) => a.d - b.d)[0];
  const to = on.d < 0.1 ? PLACE[on.k].stand.reduce((a, b) => (wayLen(e.me, b) < wayLen(e.me, a) ? b : a)) : p;
  e.look = null; e.push = null; e.way = wayTo(e.me, to);
}
const wayLen = (a: Pos, b: Pos) => { const w = wayTo(a, b); return w.length ? w.reduce((sum, q, i) => sum + dist(i ? w[i - 1] : a, q), 0) : 9; };
/** What you could look into from where you stand. */
export function atHand(e: Sweep): Hide | null {
  if (!e.done.includes('robot') && dist(e.me, e.robot) <= SWEEP.catch) return 'robot';
  const c = (Object.keys(PLACE) as Exclude<Hide, 'robot'>[]).filter((k) => (e.router || k !== 'router') && !e.done.includes(k)).flatMap((k) => PLACE[k].stand.map((q) => ({ k, d: dist(q, e.me) }))).sort((a, b) => a.d - b.d)[0];
  return c && c.d <= SWEEP.reach ? c.k : null;
}
const WORDS: Record<Hide, () => string> = {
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
  const k = e.look ? null : atHand(e);
  return k ? { npc: e.npc, key: `sweep${k}`, say: '', answers: [WORDS[k]()] } : null;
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
  if (e.phase === 'hunt') { e.look = { at: atHand(e)!, since: s.t }; e.push = null; e.way = []; return true; }
  // It is yours. Your friend is loyal, and you both turn in.
  if (i) { const keep = !noRoom(s); if (keep) s.jokers.push('reveal'); says(s, keep ? t('Good. Let them talk for a change.') : t('Finally. Good night.'), keep ? t('📻 The bug is on your deck: a radio tap.') : ''); }
  else { const d = decoy(s); lure(s, d, SWEEP.gone, dayOf(s.t) * DAY + SWEEP.till * 60); says(s, t('Ha. I can hear them leave.'), t('🐞 They look for you in {0} now, till noon.', CITY[d].name)); }
  s.sweep = null; delete n.asked; delete n.favour;
  n.affinity = Math.max(3, n.affinity);
  if (!n.loyal) { n.loyal = true; earn(s, 'loyal', s.runner.pos); }
  s.stay!.since = s.t; s.stay!.from = { ...s.runner.pos }; s.runner.sleep = { quality: 'couch', since: s.t };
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
  return { at: LIGHT, dir: Math.PI / 2 - a, k: u < 0 ? 0 : Math.min(1, u * 8, (1 - u) * 8) };
}
/** How near the light is to coming in (0..1), for the glow in the window. */
export const coming = (s: SimState) => { const e = s.sweep; return e?.phase === 'hunt' ? Math.max(0, Math.min(1, 1 - (e.pass - s.t) / SWEEP.warn)) * (s.t < e.pass + SWEEP.pass ? 1 : 0) : 0; };
/** The back of the sofa, which the light can't get past (x0, y0, x1, y1). */
const SOFA = [0.3, 0.37, 0.88, 0.46] as const;
/** How far the light gets that way (cells): in by the window, up to the sofa or a wall. */
function reach(a: number): number {
  const c = Math.cos(a), d = Math.sin(a);
  if (d < 0.05) return 0;
  const x = LIGHT.x + (c * (WINDOW.y - LIGHT.y)) / d;
  if (x < WINDOW.x0 || x > WINDOW.x1) return 0;
  const k = (SOFA[1] - LIGHT.y) / d, at = LIGHT.x + c * k, side = c < 0 ? (0.06 - LIGHT.x) / c : c > 0 ? (1 - LIGHT.x) / c : Infinity;
  // Past its arm it can still run into the end of it.
  const end = c > 0 ? (SOFA[0] - LIGHT.x) / c : c < 0 ? (SOFA[2] - LIGHT.x) / c : -1, y = LIGHT.y + d * end;
  return Math.min(at >= SOFA[0] && at <= SOFA[2] ? k : Infinity, end > 0 && y >= SOFA[1] && y <= SOFA[3] ? end : Infinity, side, (0.98 - LIGHT.y) / d);
}
/** The light, for the eye: the lamp outside, then the edge of it round the room (cells of the room). */
export function lightFan(s: SimState): { pts: Pos[]; k: number } | null {
  const b = beam(s), n = 11;
  if (!b?.k) return null;
  // It starts at the glass: nothing of it is seen outside the room.
  const pane = { x: Math.max(WINDOW.x0, Math.min(WINDOW.x1, LIGHT.x + (Math.cos(b.dir) * (WINDOW.y - LIGHT.y)) / Math.sin(b.dir))), y: WINDOW.y };
  return { pts: [pane, ...Array.from({ length: n }, (_, i) => { const a = b.dir + SWEEP.half * ((i / (n - 1)) * 2 - 1), d = reach(a); return d ? { x: LIGHT.x + Math.cos(a) * d, y: LIGHT.y + Math.sin(a) * d } : pane; })], k: b.k };
}
/** Out of its way altogether: behind the sofa, or in a corner. */
export const shaded = (p: Pos) => dist(p, LIGHT) > reach(Math.atan2(p.y - LIGHT.y, p.x - LIGHT.x));
export function lit(s: SimState): boolean {
  const e = s.sweep, b = beam(s);
  return !!e && !!b && b.k > 0 && !shaded(e.me) && Math.abs(Math.atan2(e.me.y - b.at.y, e.me.x - b.at.x) - b.dir) <= SWEEP.half;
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
export const HOST: Pos = { x: 0.95, y: 0.29 };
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
  n.pos = { ...st.door }; n.path = []; n.inside = [s.t, s.t + 600];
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
  e.more = false; e.done.push(was); e.got1 = { at: { ...PLACE[was as Exclude<Hide, 'robot'>].at }, since: s.t };
  e.bug = (kind < 2 && !e.done.includes('robot')) || !free.length ? 'robot' : free[Math.floor(rand(s) * free.length)]; e.router = e.bug !== 'robot' && kind < 4;
  if (e.router) e.talks = s.t + 6;
  says(s, t('Got one. But it still beeps!'));
}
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
  if (e.lit >= SWEEP.seen && !e.got) { e.got = true; noise(s, t('They saw something move!')); if (s.sweep !== e) return; }
  if (s.t > e.pass + SWEEP.pass) { e.pass = s.t + (SWEEP.dark[0] + (SWEEP.dark[1] - SWEEP.dark[0]) * rand(s)) * (1 - 0.2 * e.heard); e.dir = e.dir === 1 ? -1 : 1; e.got = false; }
  // What you look into.
  if (e.look && s.t - e.look.since >= SWEEP.look) {
    const at = e.look.at; e.look = null;
    if (at === e.bug && e.more) { second(s); place(s); return; }
    if (at === e.bug) { e.phase = 'found'; e.say = t('That’s it. And it still hears us.'); e.push = null; e.way = []; place(s); return; }
    e.done.push(at); noise(s, at === 'router' ? t('No, that beeps all day. Listen when I talk!') : t('Not in there. And they heard that!'));
    if (s.sweep !== e) return;
  }
  place(s);
}
/** What your friend says for the bug: a router beats all the time, the bug only while somebody talks. */
const chatter = () => [t('My router beeps too. The bug only sends when I talk.'), t('So the lift got stuck again, and guess who was in it.'), t('My boss wants a talk on Monday. A talk!'), t('And the neighbour sings. Every night. In the shower.')];
