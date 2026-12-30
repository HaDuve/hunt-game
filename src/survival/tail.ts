// The drone (decision 338): a corp drone follows a friend home, for it knows how they walk. Walk close under it, out of its light, and
// your phone makes it forget them. Now and then it blinks and looks behind itself: get round to its other side. If it films you, the
// corp has your clothes. Once it is yours, you say what it does: follow a hunter till morning, or go on your deck. Pure rules:
// ui/Answers.tsx draws what you can say, dollhouse/signals.ts the drone.
import { CITY } from './city';
import { t } from './i18n';
import { earn } from './rpg';
import { type Npc, SPEED, type SimState, burnOutfit, deckFull } from './sim';
import { DAY, dayOf, goTo, grid, huntersHere, inChase, rand, runnerHidden, toast, walk } from './simCore';
import { VISION } from './night';
import { type Pos, dist } from './world';

export const TAIL = {
  /** Tiles it flies behind them, how close to it you have to be, and right under it, where it never sees you. */
  back: 7, ring: 7, under: 1,
  /** Its light: how far (tiles) and how wide to each side (radians); how fast it turns (radians a game minute). */
  sight: 17, half: VISION.half, turn: 0.5,
  /** Game minutes in the ring until it is yours, and of its light until it knows you. The clock runs at normal speed all the while. */
  need: 66, sure: 4,
  /** What you have linked goes again this fast outside the ring, down to the last third. */
  fade: 0.6,
  /** It looks ahead this long, blinks this long before it turns, either way, and looks behind itself (game minutes). It stops for
   *  that, and so does your friend. */
  ahead: [17, 27], blink: 4.5, behind: 7,
  /** How long the way home is (tiles): somebody who lives round the corner takes a detour. */
  way: [90, 180],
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
  /** `brief`: they tell you, `go`: on the way, `own`: it is yours, and they ask what it should do. */
  phase: 'brief' | 'go' | 'own';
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
  /** Since when you are out of the ring, and whether they called you closer. */
  out: number; called: boolean;
};

/** The next midnight. */
const tomorrow = (s: SimState) => dayOf(s.t) * DAY;
const says = (s: SimState, n: Npc, line: string, text = '') => toast(s, text, n.pos, { kind: 'npc', id: n.id }, line);
/** Nothing else flies here. */
export const tailNow = (s: SimState) => !s.drone && !s.scout;
/** A drone comes down behind them, and they ask you. False if their way home doesn't suit. */
export function startTail(s: SimState, n: Npc): boolean {
  const g = grid(s), home = g.nearestWalkable(n.home), len = (a: Pos, b: Pos) => { const p = g.path(a, b); return p.length ? p.length : Infinity; };
  let via: Pos | null = null;
  const straight = len(n.pos, home);
  if (straight > TAIL.way[1]) return false;
  if (straight < TAIL.way[0]) {
    const st = CITY[s.d].streets;
    for (let i = 0; i < 24 && !via; i++) {
      const p = st[Math.floor(rand(s) * st.length)], about = dist(n.pos, p) + dist(p, home);
      if (about < TAIL.way[0] * 0.7 || about > TAIL.way[1]) continue;
      const l = len(n.pos, p) + len(p, home);
      if (l >= TAIL.way[0] && l <= TAIL.way[1]) via = { ...p };
    }
    if (!via) return false;
  }
  // It hangs on the street beside them, as the screen sees it (across is x - y), so what they say doesn't cover it.
  const r = s.runner.pos, side = (p: Pos) => Math.abs(p.x - p.y - n.pos.x + n.pos.y) + 0.4 * Math.min(6, dist(p, r)), from = g.FLOOR.filter((p) => { const d = dist(p, n.pos); return d >= TAIL.back - 1 && d <= TAIL.back + 1 && g.cellAt(p) === '.' && g.lineOfSight(p, n.pos); }).sort((a, b) => side(b) - side(a))[0] ?? { ...n.pos };
  s.tail = { d: s.d, npc: n.id, phase: 'brief', line: 0, say: '', home, via, steps: [{ ...from }, { ...n.pos }], drone: { ...from }, face: Math.atan2(n.pos.y - from.y, n.pos.x - from.x), back: false, blink: false, until: 0, link: 0, sure: 0, begun: false, out: 0, called: false };
  s.tail.say = brief()[0][0];
  return true;
}
/** What your friend tells you, line by line, and what you can say to it. */
const brief = (): [string, string[]][] => [
  [t('Don’t look up. That drone follows me home every day.'), [t('How do we lose it?'), t('Not today.')]],
  [t('It can’t see behind itself. Stay close under it and your phone makes it forget me.'), [t('And if it turns round?')]],
  [t('It blinks first. Then get to its other side.'), [t('Walk. I’m behind you.')]],
];
/** What it could do for you now. */
const jobs = (s: SimState): ('hunter' | 'keep')[] => [...(prey(s) ? ['hunter' as const] : []), ...(deckFull(s) ? [] : ['keep' as const])];
const prey = (s: SimState) => huntersHere(s).filter((h) => h.mode !== 'chase').sort((a, b) => dist(a.pos, s.runner.pos) - dist(b.pos, s.runner.pos))[0];
export function tailTalk(s: SimState): { npc: number; key: string; say: string; answers: string[] } | null {
  const e = s.tail;
  if (!e || e.phase === 'go') return null;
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
  const job = jobs(s)[i];
  s.tail = null; delete n.asked;
  if (job === 'hunter') { const h = prey(s)!; h.tailUntil = tomorrow(s) + TAIL.till * 60; says(s, n, t('Let them find out how that feels.'), t('🛸 The drone follows {0}. You see where they go till morning.', h.name)); }
  else { s.jokers.push('scout'); says(s, n, t('Be nice to it. It only did its job.'), t('🚁 The drone is on your deck now.')); }
  n.affinity = Math.max(3, n.affinity); n.idleUntil = s.t;
  if (!n.loyal) { n.loyal = true; earn(s, 'loyal', s.runner.pos); }
  return true;
}
/** Over: they ask again from `again` on (game minutes). */
function over(s: SimState, again: number) { const n = s.people[s.tail!.d][s.tail!.npc]; s.tail = null; n.asked = again; }

/** Does its light fall on you? */
export function lit(s: SimState): boolean {
  const e = s.tail, r = s.runner.pos;
  if (!e || runnerHidden(s)) return false;
  const d = dist(r, e.drone), off = Math.abs(turnBy(e.face, Math.atan2(r.y - e.drone.y, r.x - e.drone.x)));
  return d > TAIL.under && d <= TAIL.sight && off <= TAIL.half && grid(s).lineOfSight(grid(s).nearestWalkable(e.drone), r);
}
/** Close enough under it. */
export const under = (s: SimState): boolean => !!s.tail && !runnerHidden(s) && dist(s.runner.pos, s.tail.drone) <= TAIL.ring;
/** The way round from `a` to `b`, -π..π. */
const turnBy = (a: number, b: number) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };

/** Your friend on the way home. True while they are busy with that. */
export function runTail(s: SimState, n: Npc, dt: number): boolean {
  const e = s.tail;
  if (!e || e.npc !== n.id || e.d !== s.d) return false;
  if (e.phase !== 'go') { n.path = []; return true; }
  if (e.via && dist(n.pos, e.via) <= 2) { e.via = null; n.path = []; }
  if (!n.path.length) goTo(grid(s), n, e.via ?? e.home);
  if (e.begun && !e.back && !e.blink) walk(s, n, SPEED.npc, dt);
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
  const d = dist(e.drone, to), v = Math.min(d, SPEED.npc * 1.3 * dt);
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
  const e = s.tail;
  if (!e) return;
  const n = s.people[e.d][e.npc], r = s.runner;
  if (inChase(s)) { over(s, s.t + TAIL.again); if (e.phase !== 'brief') toast(s, t('🛸 Spotted! The drone has to wait.')); return; }
  if (e.d !== s.d || s.travel) { over(s, s.t + TAIL.again); return; }
  fly(s, e, n, dt);
  if (e.phase !== 'go') { if (e.phase === 'brief' && dist(n.pos, r.pos) > TAIL.lost / 2) over(s, s.t + 30); return; }
  if (dist(n.pos, r.pos) > TAIL.lost) { over(s, s.t + TAIL.again); toast(s, t('🛸 You lost them. The drone didn’t.')); return; }
  const light = lit(s), near = under(s);
  if (!e.begun) {
    if (!(near && !light) && s.t - e.out < TAIL.start) return;
    e.begun = true; e.until = s.t + TAIL.ahead[1]; e.out = s.t;
  }
  const was = Math.floor(e.link * 3);
  e.sure = Math.max(0, Math.min(1, e.sure + (light ? dt : -0.7 * dt) / TAIL.sure));
  if (near && !light) { e.link = Math.min(1, e.link + dt / TAIL.need); e.out = s.t; }
  else e.link = Math.max(was / 3, e.link - (TAIL.fade * dt) / TAIL.need);
  if (e.sure >= 1) {
    over(s, tomorrow(s));
    const h = huntersHere(s).filter((x) => x.mode === 'patrol').sort((a, b) => dist(a.pos, r.pos) - dist(b.pos, r.pos))[0];
    if (h) { h.mode = 'investigate'; h.target = { ...r.pos }; h.repathAt = 0; h.giveUpAt = s.t + 60; h.path = []; }
    burnOutfit(s, t('filmed by a drone'));
    says(s, n, t('It has you too now. Go!'), t('🛸 The drone filmed you.'));
    return;
  }
  if (Math.floor(e.link * 3) > was && e.link < 1) says(s, n, was ? t('It just forgot my name!') : t('Look, it’s wobbling.'));
  if (e.link >= 1) { e.phase = 'own'; n.path = []; e.back = e.blink = false; e.sure = 0; e.say = t('It’s yours! What should it do?'); if (!jobs(s).length) { over(s, 0); n.loyal = true; delete n.asked; } return; }
  if (!e.called && s.t - e.out > 14) { e.called = true; says(s, n, t('Closer! It still knows me.')); }
  if (near) e.called = false;
  // Home: the door shuts, and it stays outside.
  if (!e.via && dist(n.pos, e.home) <= 2) { over(s, tomorrow(s)); says(s, n, t('I’m home, and so is it. Tomorrow?')); }
}
