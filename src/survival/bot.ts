// A bot that plays the survival sim like a decent but imperfect human, for balance runs.
// It only uses what a player can see: tiles in view, its own needs, the clock, and the HUD.
import {
  Action, CLUES, Npc, SimState, exitOpen, hour, mood, newSim, npcVerbs, outOfCharacter, queue, tick, START, DAY, SURVIVE_DAYS,
} from './sim';
import { FLOOR, Pos, dist, fov, key, lineOfSight, spots } from './world';

export type Loop =
  | 'copy' | 'drink' | 'bin' | 'askFood' | 'askWater' | 'chat' | 'loyal' | 'couch' | 'roughSleep'
  | 'clue' | 'escape' | 'spotted' | 'questioned' | 'calledIn' | 'flee' | 'refused' | 'wokenByHunter';
export type RunStats = {
  seed: number; result: 'win' | 'caught' | 'collapsed' | 'timeout'; cause: string; day: number; minutes: number;
  loops: Record<Loop, number>;
  log: string[];
};

const FOUNTAINS = spots('F');
const BINS = spots('b');
const BEDS = [...spots('B'), ...spots('P')];

type Mind = {
  rng: number; nextThink: number; seenClues: Map<number, Pos>; goal: string; explore: Pos | null;
  friends: Map<number, number>; // npc id -> successful chats we think we had
  lastSeen: Map<number, { pos: Pos; t: number; alert: boolean }>;
};

function r01(m: Mind) {
  m.rng = (m.rng * 1664525 + 1013904223) >>> 0;
  return m.rng / 4294967296;
}

const visibleNpcs = (s: SimState) => {
  const v = fov(s.runner.pos);
  return s.npcs.filter((n) => v.has(key(n.pos)));
};
const nearest = <T extends { pos: Pos }>(from: Pos, xs: T[]) => xs.slice().sort((a, b) => dist(a.pos, from) - dist(b.pos, from))[0];
const nearestPos = (from: Pos, xs: Pos[]) => xs.slice().sort((a, b) => dist(a, from) - dist(b, from))[0];

/** Hunters the player can see on screen, and whether one is closing in. */
function threat(s: SimState, m: Mind) {
  const v = fov(s.runner.pos);
  for (const h of s.hunters) if (v.has(key(h.pos))) m.lastSeen.set(h.id, { pos: { ...h.pos }, t: s.t, alert: h.mode !== 'patrol' });
  // Players remember where they last saw a hunter for a few minutes.
  const close = [...m.lastSeen.values()].filter((h) => s.t - h.t < 8 && (h.alert || dist(h.pos, s.runner.pos) < (outOfCharacter(s) ? 45 : 18)));
  return { close };
}

/** Pick a tile far from every hunter and out of their sight. */
function hideSpot(s: SimState, m: Mind): Pos {
  let best = s.runner.pos, score = -1;
  for (let i = 0; i < 60; i++) {
    const p = FLOOR[Math.floor(r01(m) * FLOOR.length)];
    if (dist(p, s.runner.pos) > 50) continue;
    const hs = [...m.lastSeen.values()].map((h) => h.pos);
    if (!hs.length) return best;
    const dh = Math.min(...hs.map((h) => dist(h, p)));
    // Run away from them, not past them.
    const r = s.runner.pos;
    const away = hs.every((h) => (p.x - r.x) * (h.x - r.x) + (p.y - r.y) * (h.y - r.y) < 0);
    const sc = dh - (hs.some((h) => lineOfSight(h, p)) ? 30 : 0) + (away ? 40 : 0) - dist(p, s.runner.pos) * 0.2;
    if (sc > score) { score = sc; best = p; }
  }
  return best;
}

const willing = (s: SimState, n: Npc) => ['friendly', 'loyal', 'neutral', 'tired'].includes(mood(s, n));

function think(s: SimState, m: Mind, stats: RunStats) {
  const r = s.runner;
  const N = r.needs;
  const h = hour(s.t);
  const night = h >= 21 || h < 6;
  const set = (goal: string, a: Action) => { m.goal = goal; queue(s, a, true); };
  const busyWith = (goal: string) => m.goal === goal && (r.queue.length > 0 || r.sleep);

  for (const [k, c] of [...m.seenClues]) if (!s.clues.some((x) => x.x === c.x && x.y === c.y)) m.seenClues.delete(k);
  const v = fov(r.pos);
  for (const c of s.clues) if (v.has(key(c))) m.seenClues.set(key(c), c);

  // 1. Danger: run and hide (players react to hunters on screen).
  const { close } = threat(s, m);
  if (close.length && !(r.sleep?.quality === 'couch')) {
    if (!busyWith('flee')) { stats.loops.flee++; set('flee', { kind: 'walk', to: hideSpot(s, m) }); }
    return;
  }
  if (r.sleep) return; // let sleep run its course

  const people = visibleNpcs(s);
  // 2. Disguise first.
  if (r.look === 'hacker') {
    const n = nearest(r.pos, people);
    if (n) { if (!busyWith('copy')) set('copy', { kind: 'npc', npc: n.id, verb: 'copy' }); return; }
    // Go where people are (players can guess: cafés, parks, offices).
    if (!busyWith('findPeople')) set('findPeople', { kind: 'walk', to: nearest(r.pos, s.npcs)!.pos });
    return;
  }
  // 3. Thirst.
  if (N.thirst < 45) {
    if (busyWith('thirst')) return;
    const n = nearest(r.pos, people.filter((p) => willing(s, p) && dist(p.pos, r.pos) < 25));
    if (n && r01(m) < 0.5) return set('thirst', { kind: 'npc', npc: n.id, verb: 'water' });
    const f = nearestPos(r.pos, FOUNTAINS);
    return set('thirst', { kind: 'spot', at: f, spot: 'fountain', verb: 'drink' });
  }
  // 4. Hunger.
  if (N.hunger < 40) {
    if (busyWith('hunger')) return;
    const n = nearest(r.pos, people.filter((p) => willing(s, p) && dist(p.pos, r.pos) < 30));
    if (n && (N.hunger > 15 || r01(m) < 0.6)) return set('hunger', { kind: 'npc', npc: n.id, verb: 'food' });
    if (N.hunger < 25 || r01(m) < 0.3) return set('hunger', { kind: 'spot', at: nearestPos(r.pos, BINS), spot: 'bin', verb: 'search' });
  }
  // 5. Sleep: a friend's couch if we can get one, else a bench or park.
  if (N.energy < 25 || (night && N.energy < 65)) {
    if (busyWith('sleep')) return;
    const host = nearest(r.pos, people.filter((p) => npcVerbs(s, p).includes('couch') && (mood(s, p) === 'loyal' || mood(s, p) === 'friendly' || mood(s, p) === 'tired')));
    if (host && dist(host.pos, r.pos) < 30) return set('sleep', { kind: 'npc', npc: host.id, verb: 'couch' });
    const loyal = s.npcs.find((p) => p.loyal);
    if (loyal && night && r01(m) < 0.5) return set('sleep', { kind: 'npc', npc: loyal.id, verb: 'couch' });
    const b = nearestPos(r.pos, BEDS);
    return set('sleep', { kind: 'spot', at: b, spot: b && BEDS.indexOf(b) < spots('B').length ? 'bench' : 'park', verb: 'sleep' });
  }
  // 6. Exit once it opens and we have the clues.
  if (r.clues >= CLUES && exitOpen(s)) {
    if (!busyWith('exit')) set('exit', { kind: 'spot', at: s.exit, spot: 'exit', verb: 'leave' });
    return;
  }
  // Top up while things are calm (a careful player does this).
  if (N.thirst < 60 && dist(nearestPos(r.pos, FOUNTAINS), r.pos) < 25 && !busyWith('thirst'))
    return set('thirst', { kind: 'spot', at: nearestPos(r.pos, FOUNTAINS), spot: 'fountain', verb: 'drink' });
  // 7. Clues we've seen.
  if (r.clues < CLUES && m.seenClues.size && !night) {
    if (busyWith('clue')) return;
    const c = nearestPos(r.pos, [...m.seenClues.values()]);
    return set('clue', { kind: 'spot', at: c, spot: 'clue', verb: 'pickup' });
  }
  // 8. Make friends (needed for couches and so people don't talk).
  // Players go back to people who already smile at them (🙂), and are sometimes careless about moods.
  const near = people.filter((p) => dist(p.pos, r.pos) < 25);
  const pal = r01(m) < 0.15 ? nearest(r.pos, near)
    : nearest(r.pos, near.filter((p) => mood(s, p) === 'friendly')) ?? nearest(r.pos, near.filter((p) => ['neutral', 'tired'].includes(mood(s, p))));
  if (pal && r01(m) < 0.5) {
    if (!busyWith('chat')) set('chat', { kind: 'npc', npc: pal.id, verb: 'chat' });
    return;
  }
  // 9. Explore for clues, or loiter.
  if (busyWith('explore')) return;
  if (r.clues < CLUES || r01(m) < 0.3) {
    const p = FLOOR[Math.floor(r01(m) * FLOOR.length)];
    set('explore', { kind: 'walk', to: p });
  }
}

/** Count events from the toasts the game shows. */
function readToasts(s: SimState, from: number, stats: RunStats) {
  const L = stats.loops;
  for (const t of s.toasts) {
    if (t.t < from) continue;
    const x = t.text;
    if (x.includes('You now look like')) L.copy++;
    else if (x.includes('drank from the fountain')) L.drink++;
    else if (x.includes('Found scraps')) L.bin++;
    else if (x.includes('shared some food')) L.askFood++;
    else if (x.includes('gave you water')) L.askWater++;
    else if (x.includes('Nice chat')) L.chat++;
    else if (x.includes('really like you')) { L.chat++; L.loyal++; }
    else if (x.includes('crash on their couch')) L.couch++;
    else if (x.includes('You lie down')) L.roughSleep++;
    else if (x.includes('Clue') || x.includes('All clues')) L.clue++;
    else if (x.includes('been spotted')) L.spotted++;
    else if (x.includes('questioned someone')) L.questioned++;
    else if (x.includes('called the corp')) L.calledIn++;
    else if (x.includes('said no') || x.includes('busy') || x.includes('Get lost')) L.refused++;
    else if (x.includes('hunter woke you')) L.wokenByHunter++;
    else if (x.includes('You lost them')) L.escape++;
  }
}

export function playRun(seed: number, maxDays = SURVIVE_DAYS + 1, onTick?: (s: SimState, goal: string) => void): RunStats {
  const s = newSim(seed);
  const m: Mind = { rng: seed ^ 0x9e3779b9, nextThink: 0, seenClues: new Map(), goal: '', explore: null, friends: new Map(), lastSeen: new Map() };
  const loops = Object.fromEntries(
    ['copy', 'drink', 'bin', 'askFood', 'askWater', 'chat', 'loyal', 'couch', 'roughSleep', 'clue', 'escape', 'spotted', 'questioned', 'calledIn', 'flee', 'refused', 'wokenByHunter']
      .map((k) => [k, 0])) as Record<Loop, number>;
  const stats: RunStats = { seed, result: 'timeout', cause: '', day: 1, minutes: 0, loops, log: [] };
  const end = START + maxDays * DAY + 12 * 60;
  let lastToast = s.t;
  while (!s.result && s.t < end) {
    // A human glances at the screen every few game minutes (about every half second at 1×).
    if (s.t >= m.nextThink || s.runner.queue.length === 0 && !s.runner.sleep) {
      think(s, m, stats);
      m.nextThink = s.t + 3 + r01(m) * 4;
    }
    for (let i = 0; i < 4; i++) tick(s, 0.25);
    onTick?.(s, m.goal);
    readToasts(s, lastToast, stats);
    lastToast = s.t + 1e-9;
  }
  stats.log = s.toasts.slice(-8).map((t) => `${Math.round(t.t - START)} ${t.text}`);
  stats.log.push(`end look=${s.runner.look} ooc=${s.t < s.runner.oocUntil} wanted=${s.wanted} hunters=${s.hunters.map((h) => h.mode + ':' + Math.round(h.suspicion)).join(',')} goal=${m.goal}`);
  stats.result = s.result ? s.result.kind : 'timeout';
  stats.cause = s.result?.text ?? '';
  stats.minutes = s.t - START;
  stats.day = Math.floor((s.t - START) / DAY) + 1;
  return stats;
}
