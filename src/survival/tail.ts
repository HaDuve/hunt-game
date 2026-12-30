// The drone (decision 338): a corp drone follows a friend home, for it knows how they walk. Walk close to it, out of its light, and
// your phone makes it forget them, one rotor after the other. Now and then it blinks and looks behind itself: get round to its other
// side. If it films you, the corp has your clothes. Once it is yours it comes along to your friend's door, and there you say what it
// does: follow a hunter till morning, or go on your deck. Pure rules: ui/Answers.tsx draws what you can say, dollhouse/signals.ts the drone.
import { CITY } from './city';
import { t } from './i18n';
import { earn } from './rpg';
import { type Npc, SPEED, type SimState, burnOutfit, deckFull } from './sim';
import { DAY, dayOf, goTo, grid, huntersHere, inChase, rand, runnerHidden, toast, walk } from './simCore';
import { VISION } from './night';
import { type Pos, dist } from './world';

export const TAIL = {
  /** Tiles it flies behind them, how close to it you have to be, and how far off: right under it its motors drown out your phone. */
  back: 7, ring: 7, hole: 2.2,
  /** Its light: how far (tiles) and how wide to each side (radians); how fast it turns (radians a game minute). */
  sight: 17, half: VISION.half, turn: 0.5,
  /** Game minutes in the ring until it is yours (on the shortest and the longest way home), and of its light until it knows you. The clock runs at normal speed all the while. */
  need: [62, 92], sure: 4,
  /** What you have linked goes again this fast outside the ring, down to the last rotor that is yours. */
  fade: 0.6, rotors: 4,
  /** It looks ahead this long, blinks this long before it turns, either way, and looks behind itself (game minutes). It stops for
   *  that, and so does your friend. */
  ahead: [10, 15], blink: 4.5, behind: 7,
  /** How long the way home is (tiles): somebody who lives round the corner takes a detour, somebody who lives further off doesn't ask.
   *  `free`: how much faster they walk once it has forgotten them. */
  way: [42, 104], free: 1.5,
  /** It flies in for this long before they speak, and away for this long (game minutes). They are indoors for a while after. */
  come: 4, bye: 7, inside: 180,
  /** They set off once you are under it, or after this long (game minutes): until then its light does you no harm. */
  start: 40,
  /** Further off than this you have let them walk alone (tiles), and how soon they ask again (game minutes). */
  lost: 34, again: 120,
  /** It follows a hunter until this hour. */
  till: 7,
} as const;
export type Tail = {
  d: number;
  /** Whose drone it is. */
  npc: number;
  /** `come`: it flies in, `brief`: they tell you, `go`: on the way, `free`: it is yours, and you go on to their door, `own`: there
   *  they ask what it should do. */
  phase: 'come' | 'brief' | 'go' | 'free' | 'own';
  /** Game minutes in the ring until it is yours. */
  need: number;
  /** Since when (game minutes) it is in this phase: only `come` and the first turn need it. */
  since: number;
  line: number; say: string;
  home: Pos; via: Pos | null;
  /** Where they have walked, a tile a step: it flies after them, not through houses. */
  steps: Pos[];
  drone: Pos; face: number;
  /** Which way it looks, whether it is about to turn, and until when. */
  back: boolean; blink: boolean; until: number;
  /** 0..1: how much of it is yours, how sure it is of you. */
  link: number; sure: number;
  /** Off they go: you were under it once. */
  begun: boolean;
  /** Since when it hears nothing of your phone, and whether they told you why. */
  out: number; called: boolean;
  /** They called out its first turn. */
  warned: boolean;
};
/** It flies away, for the eye only: over to the hunter it follows, down into your hand, or off over the roofs. `film`: it just filmed you. */
export type Bye = { d: number; at: Pos; face: number; t: number; how: 'hunter' | 'hand' | 'off'; mine: boolean; hunter?: number; film?: boolean; /** The door your friend went in at. */ door?: Pos };

/** The next midnight. */
const tomorrow = (s: SimState) => dayOf(s.t) * DAY;
const says = (s: SimState, n: Npc, line: string, text = '') => toast(s, text, n.pos, { kind: 'npc', id: n.id }, line);
/** Nothing else flies here. */
export const tailNow = (s: SimState) => !s.drone && !s.scout;
/** A drone comes down behind them, and they ask you. False if their way home doesn't suit. */
export function startTail(s: SimState, n: Npc): boolean {
  const g = grid(s), home = g.nearestWalkable(n.home), len = (a: Pos, b: Pos) => { const p = g.path(a, b); return p.length ? p.length : Infinity; };
  let via: Pos | null = null, way = 0;
  const straight = len(n.pos, home);
  if (straight > TAIL.way[1]) return false;
  if (straight < TAIL.way[0]) {
    const st = CITY[s.d].streets;
    for (let i = 0; i < 24 && !via; i++) {
      const p = st[Math.floor(rand(s) * st.length)], about = dist(n.pos, p) + dist(p, home);
      if (about < TAIL.way[0] * 0.7 || about > TAIL.way[1]) continue;
      const l = len(n.pos, p) + len(p, home);
      if (l >= TAIL.way[0] && l <= TAIL.way[1]) { via = { ...p }; way = l; }
    }
    if (!via) return false;
  }
  // It hangs on the street beside them, as the screen sees it (across is x - y), so what they say doesn't cover it.
  const r = s.runner.pos, side = (p: Pos) => Math.abs(p.x - p.y - n.pos.x + n.pos.y) + 0.4 * Math.min(6, dist(p, r)), from = g.FLOOR.filter((p) => { const d = dist(p, n.pos); return d >= TAIL.back - 1 && d <= TAIL.back + 1 && g.cellAt(p) === '.' && g.lineOfSight(p, n.pos); }).sort((a, b) => side(b) - side(a))[0] ?? { ...n.pos };
  s.tail = { d: s.d, npc: n.id, phase: 'come', since: s.t, need: TAIL.need[0] + (TAIL.need[1] - TAIL.need[0]) * Math.max(0, ((way || straight) - TAIL.way[0]) / (TAIL.way[1] - TAIL.way[0])), line: 0, say: '', home, via, steps: [{ ...from }, { ...n.pos }], drone: { ...from }, face: Math.atan2(n.pos.y - from.y, n.pos.x - from.x), back: false, blink: false, until: 0, link: 0, sure: 0, begun: false, out: 0, called: false, warned: false };
  s.bye = null; s.tail.say = brief()[0][0];
  return true;
}
/** What your friend tells you, line by line, and what you can say to it. */
const brief = (): [string, string[]][] => [
  [t('Don’t look up. That drone knows my walk. It’s behind me every day.'), [t('How do we lose it?'), t('Not today.')]],
  [t('Stay close behind it, your phone does the rest. It hardly ever looks back.'), [t('Right behind you.')]],
];
/** What it could do for you now. */
const jobs = (s: SimState): ('hunter' | 'keep')[] => [...(prey(s) ? ['hunter' as const] : []), ...(deckFull(s) ? [] : ['keep' as const])];
const prey = (s: SimState) => huntersHere(s).filter((h) => h.mode !== 'chase').sort((a, b) => dist(a.pos, s.runner.pos) - dist(b.pos, s.runner.pos))[0];
export function tailTalk(s: SimState): { npc: number; key: string; say: string; answers: string[] } | null {
  const e = s.tail;
  if (!e || (e.phase !== 'brief' && e.phase !== 'own')) return null;
  return { npc: e.npc, key: `tail${e.phase}${e.line}`, say: e.say, answers: e.phase === 'brief' ? brief()[e.line][1] : jobs(s).map((k) => (k === 'hunter' ? t('Follow a hunter.') : t('Come with me.'))) };
}
export function tailReply(s: SimState, i: number): boolean {
  const e = s.tail, now = tailTalk(s);
  if (!e || !now?.answers[i]) return false;
  const n = s.npcs[e.npc];
  if (e.phase === 'brief') {
    if (i) { over(s, tomorrow(s)); says(s, n, t('Fine. I’ll ask again.')); return true; }
    const next = brief()[++e.line];
    if (next) { e.say = next[0]; return true; }
    e.phase = 'go'; e.until = 1e9; e.out = s.t;
    return true;
  }
  give(s, jobs(s)[i]);
  return true;
}
/** It does what you say, and your friend is loyal. At their door they go in. */
function give(s: SimState, job: 'hunter' | 'keep' | undefined) {
  const e = s.tail!, n = s.people[e.d][e.npc], h = job === 'hunter' ? prey(s) : undefined, near = dist(n.pos, e.home) <= 2.5;
  s.tail = null; delete n.asked;
  s.bye = { d: e.d, at: { ...e.drone }, face: e.face, t: s.t, how: h ? 'hunter' : job === 'keep' ? 'hand' : 'off', mine: true, hunter: h?.id, door: near ? { ...e.home } : undefined };
  if (h) { h.tailUntil = tomorrow(s) + TAIL.till * 60; says(s, n, t('Let them find out how that feels.'), t('🛸 The drone follows {0}. You see where they go till morning.', h.name)); }
  else if (job === 'keep') { s.jokers.push('scout'); says(s, n, t('Be nice to it. It only did its job.'), t('🚁 The drone is on your deck now.')); }
  n.affinity = Math.max(3, n.affinity); n.idleUntil = s.t + 6; n.path = [];
  if (near) goIn(s, n);
  if (!n.loyal) { n.loyal = true; earn(s, 'loyal', s.runner.pos); }
}
/** Over: they ask again from `again` on (game minutes), and it flies off. */
function over(s: SimState, again: number, film = false) {
  const e = s.tail!, n = s.people[e.d][e.npc]; s.tail = null; n.asked = again;
  if (e.d === s.d) s.bye = { d: e.d, at: { ...e.drone }, face: e.face, t: s.t, how: 'off', mine: false, film };
}

/** Does its light fall on you? */
export function lit(s: SimState): boolean {
  const e = s.tail, r = s.runner.pos;
  if (!e || runnerHidden(s)) return false;
  const d = dist(r, e.drone), off = Math.abs(turnBy(e.face, Math.atan2(r.y - e.drone.y, r.x - e.drone.x)));
  return d > 0.5 && d <= TAIL.sight && off <= TAIL.half && grid(s).lineOfSight(grid(s).nearestWalkable(e.drone), r);
}
/** Close enough to it, and not right under it. */
export const under = (s: SimState): boolean => { if (!s.tail || runnerHidden(s)) return false; const d = dist(s.runner.pos, s.tail.drone); return d <= TAIL.ring && d >= TAIL.hole; };
/** The way round from `a` to `b`, -π..π. */
const turnBy = (a: number, b: number) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };

/** Your friend on the way home. True while they are busy with that. */
export function runTail(s: SimState, n: Npc, dt: number): boolean {
  const e = s.tail;
  if (n.inside && s.t < n.inside[0]) { n.path = []; return true; } // at their own door: a last word, then in
  if (!e || e.npc !== n.id || e.d !== s.d) return false;
  if (e.phase !== 'go' && e.phase !== 'free') { n.path = []; return true; }
  if (e.via && dist(n.pos, e.via) <= 2) { e.via = null; n.path = []; }
  if (!n.path.length) goTo(grid(s), n, e.via ?? e.home);
  if (e.phase === 'free') walk(s, n, SPEED.npc * TAIL.free, dt); else if (e.begun && !e.back && !e.blink) walk(s, n, SPEED.npc, dt);
  const last = e.steps[e.steps.length - 1];
  if (dist(last, n.pos) >= 1) e.steps.push({ ...n.pos });
  return true;
}
/** The drone: after them, `back` tiles behind on their own way, looking ahead, blinking, and looking behind itself. */
function fly(s: SimState, e: Tail, n: Npc, dt: number) {
  let left = TAIL.back, to = e.steps[0];
  for (let i = e.steps.length - 1, at = n.pos; i >= 0; i--) {
    const q = e.steps[i], d = dist(at, q);
    if (d >= left) { to = d ? { x: at.x + ((q.x - at.x) * left) / d, y: at.y + ((q.y - at.y) * left) / d } : q; e.steps.splice(0, i); break; }
    left -= d; at = q;
  }
  const d = dist(e.drone, to), v = Math.min(d, SPEED.npc * (e.phase === 'free' ? 1.9 : 1.3) * dt);
  if (d > 0.01) e.drone = { x: e.drone.x + ((to.x - e.drone.x) / d) * v, y: e.drone.y + ((to.y - e.drone.y) / d) * v };
  if (e.phase === 'go' && s.t >= e.until) {
    if (e.blink) e.back = !e.back;
    e.blink = !e.blink;
    e.until = s.t + (e.blink ? TAIL.blink : e.back ? TAIL.behind : TAIL.ahead[0] + (TAIL.ahead[1] - TAIL.ahead[0]) * rand(s));
  }
  const want = Math.atan2(n.pos.y - e.drone.y, n.pos.x - e.drone.x) + (e.back ? Math.PI : 0), by = turnBy(e.face, want), m = TAIL.turn * dt;
  e.face += Math.max(-m, Math.min(m, by));
}
export function tickTail(s: SimState, dt: number) {
  if (s.bye && (s.bye.d !== s.d || s.t - s.bye.t > TAIL.bye * 2)) s.bye = null;
  const e = s.tail;
  if (!e) return;
  const n = s.people[e.d][e.npc], r = s.runner, mine = e.phase === 'free' || e.phase === 'own';
  // It is yours already: whatever comes between, it does what it can for you.
  if (mine && (inChase(s) || e.d !== s.d || s.travel || dist(n.pos, r.pos) > TAIL.lost)) { give(s, deckFull(s) ? (prey(s) ? 'hunter' : undefined) : 'keep'); return; }
  if (inChase(s)) { const told = e.phase === 'go'; over(s, s.t + TAIL.again); if (told) toast(s, t('🛸 Spotted! The drone has to wait.')); return; }
  if (e.d !== s.d || s.travel) { over(s, s.t + TAIL.again); return; }
  if (e.phase === 'come') { if (s.t - e.since >= TAIL.come) e.phase = 'brief'; return; }
  fly(s, e, n, dt);
  if (e.phase === 'free') {
    if (!e.via && dist(n.pos, e.home) <= 2) { e.phase = 'own'; n.path = []; e.say = t('It’s yours! What should it do?'); if (!jobs(s).length) give(s, undefined); }
    return;
  }
  if (e.phase !== 'go') { if (e.phase === 'brief' && dist(n.pos, r.pos) > TAIL.lost / 2) over(s, s.t + 30); return; }
  if (dist(n.pos, r.pos) > TAIL.lost) { over(s, s.t + TAIL.again); toast(s, t('🛸 You lost them. The drone didn’t.')); return; }
  const light = lit(s), near = under(s), close = dist(r.pos, e.drone) < TAIL.hole;
  if (!e.begun) {
    if (!(near && !light) && s.t - e.out < TAIL.start) return;
    e.begun = true; e.until = s.t + TAIL.ahead[1]; e.out = s.t;
  }
  const was = Math.floor(e.link * TAIL.rotors);
  e.sure = Math.max(0, Math.min(1, e.sure + (light ? dt : -0.7 * dt) / TAIL.sure));
  if (near && !light) { e.link = Math.min(1, e.link + dt / e.need); e.out = s.t; e.called = false; }
  // Right under it nothing is lost: you may cut across.
  else if (!close) e.link = Math.max(was / TAIL.rotors, e.link - (TAIL.fade * dt) / e.need);
  if (e.sure >= 1) {
    over(s, tomorrow(s), true);
    const h = huntersHere(s).filter((x) => x.mode === 'patrol').sort((a, b) => dist(a.pos, r.pos) - dist(b.pos, r.pos))[0];
    if (h) { h.mode = 'investigate'; h.target = { ...r.pos }; h.repathAt = 0; h.giveUpAt = s.t + 60; h.path = []; }
    burnOutfit(s, t('filmed by a drone'));
    says(s, n, t('It has you too now. Go!'), t('🛸 The drone filmed you.'));
    return;
  }
  if (e.link >= 1) { e.phase = 'free'; e.back = e.blink = false; e.sure = 0; says(s, n, t('It doesn’t know me any more. Come on!')); return; }
  if (e.blink && !e.back && !e.warned) { e.warned = true; says(s, n, t('It’s turning round!')); }
  else if (was < 2 && Math.floor(e.link * TAIL.rotors) === 2) says(s, n, t('It just forgot my name!'));
  if (!e.called && s.t - e.out > 14) { e.called = true; says(s, n, close ? t('Not right under it! The motors drown out your phone.') : t('Closer! It still knows me.')); }
  // Home: the door shuts, and it stays outside.
  if (!e.via && dist(n.pos, e.home) <= 2) { over(s, tomorrow(s)); goIn(s, n); says(s, n, t('I’m home, and so is it. Tomorrow?')); }
}
/** They go in at their own door and stay there for a while (simCore `npcInBed`). */
function goIn(s: SimState, n: Npc) { n.inside = [s.t + 8, s.t + TAIL.inside]; }
