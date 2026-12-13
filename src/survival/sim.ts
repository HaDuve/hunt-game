// Real-time survival sim for one district. Pure TS, no DOM: the UI calls tick(state, gameMinutes).
import { FLOOR, H, Pos, VIEW, W, cellAt, cellOf, cells, centre, dist, eq, fov, key, lineOfSight, nearestWalkable, path, spots } from './world';

// ---------- tuning ----------
export const START = 8 * 60; // day 1, 08:00
export const SURVIVE_DAYS = 4;
export const DAY = 24 * 60;
/** Game minutes per real second at 1× speed. */
export const MIN_PER_SEC = 8;
export const SPEED = { runner: 1.2, npc: 0.8, patrol: 0.9, investigate: 1.1, chase: 1.15 }; // tiles per game minute
/** Game minutes for each need to drain from full to empty while awake. */
export const DRAIN = { thirst: 8 * 60, hunger: 12 * 60, energy: 18 * 60 };
/** Energy per game hour asleep. */
export const SLEEP_GAIN = { rough: 12, couch: 18 };
/** Game minutes you survive with a need at zero. */
export const LETHAL: Record<'thirst' | 'hunger' | 'energy', number> = { thirst: 6 * 60, hunger: 24 * 60, energy: 48 * 60 };
/** Walking speed multiplier while a need is at zero (they stack). */
export const EMPTY_SLOW: Record<'thirst' | 'hunger' | 'energy', number> = { thirst: 0.75, hunger: 0.85, energy: 0.65 };
/** Each empty need makes you look rough: hunters notice your disguise from this much further. */
export const EMPTY_NOTICE = 0.25;
export const REACH = 6; // tiles: close enough to interact
export const DISGUISED_RANGE = 10; // hunters only notice a disguised runner this close
export const MEMORY = 240; // game minutes an NPC remembers you
export const CLUES = 3;
/** Suspicion per game minute a hunter gains when it sees you: base + close·(1 − d/range). Disguised players fill far slower. */
export const SUSPICION = { ooc: { base: 10, close: 40 }, disguised: { base: 0, close: 20 }, decay: 8 };
/** Each wanted star makes hunters see further and move faster by these fractions. */
/** Suspicion a hunter keeps after losing you. */
export const LOST_SUSPICION = 0;
/** Game minutes after losing you during which a hunter can't pick you out again. */
export const LOST_COOLDOWN = 15;
/** Base length of a chase in game minutes (longer per wanted star). */
export const CHASE_MINUTES = 12;
export const WANTED_BOOST = { sight: 0.2, speed: 0.05 };
/** Game minutes a chase must run before a hunter can grab you: the warning window. */
export const GRAB_AFTER = 2;
/** Calm game minutes before a wanted star drops. */
export const WANTED_DECAY = 240;
export const GRAB_RANGE = 2;

export type Role = 'worker' | 'cleaner' | 'visitor' | 'local';
export type Look = Role | 'hacker';
export type Mood = 'friendly' | 'neutral' | 'busy' | 'tired' | 'suspicious' | 'hostile' | 'loyal';
export const MOOD_ICON: Record<Mood, string> = { friendly: '🙂', neutral: '😐', busy: '⏳', tired: '😴', suspicious: '🤨', hostile: '😠', loyal: '😍' };
export type Need = 'thirst' | 'hunger' | 'energy';

export type NpcVerb = 'chat' | 'food' | 'water' | 'couch' | 'copy';
export type SpotKind = 'fountain' | 'bin' | 'bench' | 'park' | 'clue' | 'exit';
export type SpotVerb = 'drink' | 'search' | 'sleep' | 'pickup' | 'leave';
export type Action =
  | { kind: 'walk'; to: Pos }
  | { kind: 'npc'; npc: number; verb: NpcVerb }
  | { kind: 'spot'; at: Pos; spot: SpotKind; verb: SpotVerb };

export const VERB_LABEL: Record<NpcVerb | SpotVerb, string> = {
  chat: 'Chat', food: 'Ask for food', water: 'Ask for water', couch: 'Ask for a couch', copy: 'Copy look',
  drink: 'Drink', search: 'Search for scraps', sleep: 'Sleep', pickup: 'Pick up clue', leave: 'Escape',
};
const DURATION: Record<NpcVerb | SpotVerb, number> = { chat: 10, food: 8, water: 5, couch: 5, copy: 6, drink: 5, search: 12, sleep: 0, pickup: 3, leave: 1 };
/** Chance an NPC in a given mood says yes. */
const ODDS: Record<'chat' | 'food' | 'water' | 'couch', Record<Mood, number>> = {
  chat: { friendly: 1, neutral: 0.8, tired: 0.6, busy: 0, suspicious: 0.2, hostile: 0, loyal: 1 },
  food: { friendly: 0.7, neutral: 0.35, tired: 0.3, busy: 0, suspicious: 0, hostile: 0, loyal: 1 },
  water: { friendly: 0.8, neutral: 0.45, tired: 0.4, busy: 0, suspicious: 0, hostile: 0, loyal: 1 },
  couch: { friendly: 0.7, neutral: 0, tired: 0.6, busy: 0, suspicious: 0, hostile: 0, loyal: 1 },
};

type Mover = { pos: Pos; path: Pos[]; progress: number };
export type Npc = Mover & {
  id: number; role: Role; home: Pos; work: Pos; cafe: Pos; park: Pos;
  idleUntil: number; affinity: number; loyal: boolean;
  suspiciousUntil: number; hostileUntil: number; calledAt: number;
  memory: { at: Pos; t: number } | null;
};
export type Hunter = Mover & {
  id: number; mode: 'patrol' | 'investigate' | 'chase'; target: Pos | null; suspicion: number;
  repathAt: number; giveUpAt: number; chaseStart: number; chaseUntil: number; blindUntil: number;
};
export type Runner = Mover & {
  look: Look; needs: Record<Need, number>; queue: Action[];
  current: { action: Action; left: number } | null;
  sleep: null | { quality: 'rough' | 'couch' };
  oocUntil: number; clues: number;
  /** When each need hit zero, or null while it's above zero. */
  emptySince: Record<Need, number | null>;
};
export type Toast = { t: number; text: string; at?: Pos };
export type SimState = {
  t: number; rng: number; runner: Runner; npcs: Npc[]; hunters: Hunter[];
  wanted: number; calmSince: number; clues: Pos[]; exit: Pos; toasts: Toast[];
  result: null | { kind: 'win' | 'caught' | 'collapsed'; text: string };
};

// ---------- helpers ----------
function rand(s: SimState): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(s: SimState, a: T[]) => a[Math.floor(rand(s) * a.length)];
export const hour = (t: number) => Math.floor(t / 60) % 24;
export const dayOf = (t: number) => Math.floor(t / DAY) + 1;
export const clock = (t: number) => `Day ${dayOf(t)} · ${String(hour(t)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const toast = (s: SimState, text: string, at?: Pos) => {
  s.toasts.push({ t: s.t, text, at });
  if (s.toasts.length > 30) s.toasts.shift();
};
/** Random walkable tile inside a cell, near its middle. */
const inCell = (s: SimState, c: Pos): Pos => nearestWalkable({ x: c.x + (rand(s) - 0.5) * 5, y: c.y + (rand(s) - 0.5) * 5 });

function step(m: Mover, speed: number, dt: number) {
  if (!m.path.length) { m.progress = 0; return; }
  m.progress += speed * dt;
  while (m.progress >= 1 && m.path.length) {
    m.pos = m.path.shift()!;
    m.progress -= 1;
  }
}
const goTo = (m: Mover, to: Pos) => { m.path = path(m.pos, nearestWalkable(to)); m.progress = 0; };

export const exitOpen = (s: SimState) => s.t >= START + SURVIVE_DAYS * DAY;
/** Speed multiplier from needs at zero. */
export const runnerSlow = (s: SimState) => (Object.keys(EMPTY_SLOW) as Need[]).reduce((m, k) => (s.runner.needs[k] <= 0 ? m * EMPTY_SLOW[k] : m), 1);
const emptyCount = (s: SimState) => (Object.keys(s.runner.needs) as Need[]).filter((k) => s.runner.needs[k] <= 0).length;
export const runnerHidden = (s: SimState) => s.runner.sleep?.quality === 'couch';
export const outOfCharacter = (s: SimState) => s.runner.look === 'hacker' || s.t < s.runner.oocUntil;

// ---------- setup ----------
const ROLES: Role[] = ['worker', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'visitor', 'visitor', 'visitor', 'local', 'local', 'local', 'local', 'worker'];

export function newSim(seed = Date.now() % 1e9): SimState {
  const s = { t: START, rng: seed >>> 0 } as SimState;
  const homes = spots('H'), offices = spots('O'), cafes = spots('C'), parks = [...spots('P'), ...spots('B')];
  s.hunters = [
    { id: 0, pos: centre({ x: 1, y: 17 }), path: [], progress: 0, mode: 'patrol', target: null, suspicion: 0, repathAt: 0, giveUpAt: 0, chaseStart: 0, chaseUntil: 0, blindUntil: 0 },
    { id: 1, pos: centre({ x: 11, y: 5 }), path: [], progress: 0, mode: 'patrol', target: null, suspicion: 0, repathAt: 0, giveUpAt: 0, chaseStart: 0, chaseUntil: 0, blindUntil: 0 },
  ];
  s.npcs = ROLES.map((role, id) => {
    const n: Npc = {
      id, role, home: homes[id % homes.length], work: offices[id % offices.length], cafe: cafes[id % cafes.length], park: pick(s, parks),
      pos: { x: 0, y: 0 }, path: [], progress: 0, idleUntil: 0, affinity: 0, loyal: false,
      suspiciousUntil: 0, hostileUntil: 0, calledAt: -999, memory: null,
    };
    n.pos = inCell(s, scheduleTarget(n, START));
    return n;
  });
  const safe = FLOOR.filter((p) => s.hunters.every((h) => dist(h.pos, p) > VIEW + 15 && !lineOfSight(h.pos, p)));
  s.runner = {
    pos: pick(s, safe), path: [], progress: 0, look: 'hacker', needs: { thirst: 70, hunger: 70, energy: 80 },
    queue: [], current: null, sleep: null, oocUntil: 0, clues: 0, emptySince: { thirst: null, hunger: null, energy: null },
  };
  const far = FLOOR.filter((p) => dist(p, s.runner.pos) > 50);
  s.clues = Array.from({ length: CLUES }, () => pick(s, far));
  s.exit = pick(s, [centre({ x: 1, y: 5 }), centre({ x: 11, y: 11 }), centre({ x: 1, y: 19 }), centre({ x: 11, y: 17 })]);
  s.wanted = 0;
  s.calmSince = START;
  s.toasts = [];
  s.result = null;
  return s;
}

// ---------- NPC schedules and moods ----------
const STREETS = spots('.');
/** Where an NPC wants to be at time t (Sims-like daily schedule). */
export function scheduleTarget(n: Npc, t: number): Pos {
  const h = hour(t);
  if (h < 7 || h >= 22) return n.home;
  switch (n.role) {
    case 'worker': return h < 12 || (h >= 13 && h < 17) ? n.work : h < 13 || h < 19 ? n.cafe : n.home;
    case 'cleaner': return h < 20 ? STREETS[(Math.floor(t / 45) + n.id * 3) % STREETS.length] : n.home;
    case 'visitor': return h < 11 ? n.cafe : h < 20 ? n.park : n.cafe;
    case 'local': return h < 10 ? n.cafe : h < 16 ? n.park : h < 19 ? n.cafe : n.home;
  }
}
const busy = (n: Npc, t: number) => {
  const h = hour(t);
  return (n.role === 'worker' && ((h >= 8 && h < 12) || (h >= 13 && h < 17)) && dist(n.pos, n.work) < 6) || (n.role === 'cleaner' && h >= 7 && h < 20);
};
export function mood(s: SimState, n: Npc): Mood {
  if (n.loyal) return 'loyal';
  if (n.hostileUntil > s.t) return 'hostile';
  if (n.suspiciousUntil > s.t) return 'suspicious';
  const h = hour(s.t);
  if (h >= 22 || h < 6) return 'tired';
  if (busy(n, s.t)) return 'busy';
  if (n.affinity >= 1) return 'friendly';
  return 'neutral';
}

// ---------- runner actions ----------
/** Do an action now: it replaces whatever you were doing (no queue). */
export function queue(s: SimState, a: Action) {
  const r = s.runner;
  if (r.sleep) wake(s, 'You got up.');
  r.queue = [a];
  r.current = null;
  r.path = [];
}
export function cancel(s: SimState, i: number) {
  const r = s.runner;
  if (i === 0) { r.current = null; r.path = []; if (r.sleep) wake(s, 'You got up.'); }
  r.queue.splice(i, 1);
}
function wake(s: SimState, why: string) {
  s.runner.sleep = null;
  if (s.runner.queue[0]?.kind === 'spot' && (s.runner.queue[0] as { verb: string }).verb === 'sleep') s.runner.queue.shift();
  toast(s, why);
}
const targetPos = (s: SimState, a: Action): Pos =>
  a.kind === 'walk' ? a.to : a.kind === 'spot' ? a.at : s.npcs[a.npc].pos;

/** Spots the runner can use near a tapped tile. */
export function spotsNear(s: SimState, p: Pos): { at: Pos; spot: SpotKind; verb: SpotVerb }[] {
  const out: { at: Pos; spot: SpotKind; verb: SpotVerb }[] = [];
  const c = cellAt(p);
  const at = centre(cellOf(p));
  if (c === 'F') out.push({ at, spot: 'fountain', verb: 'drink' });
  if (c === 'b') out.push({ at, spot: 'bin', verb: 'search' });
  if (c === 'B') out.push({ at, spot: 'bench', verb: 'sleep' });
  if (c === 'P') out.push({ at: p, spot: 'park', verb: 'sleep' });
  for (const cl of s.clues) if (dist(cl, p) < 6) out.push({ at: cl, spot: 'clue', verb: 'pickup' });
  if (s.runner.clues >= CLUES && dist(s.exit, p) < 6) out.push({ at: s.exit, spot: 'exit', verb: 'leave' });
  return out;
}
export function npcVerbs(s: SimState, n: Npc): NpcVerb[] {
  const v: NpcVerb[] = ['chat', 'food', 'water', 'copy'];
  const h = hour(s.t);
  if (h >= 20 || h < 6 || mood(s, n) === 'loyal') v.splice(3, 0, 'couch');
  return v;
}

function witnessOOC(s: SimState) {
  const r = s.runner;
  r.oocUntil = Math.max(r.oocUntil, s.t + 30);
  for (const n of s.npcs) if (dist(n.pos, r.pos) < 20 && lineOfSight(n.pos, r.pos)) n.suspiciousUntil = s.t + 180;
}

function finish(s: SimState, a: Action) {
  const r = s.runner;
  if (a.kind === 'spot') {
    if (a.verb === 'drink') { r.needs.thirst = Math.min(100, r.needs.thirst + 60); toast(s, '💧 You drank from the fountain.'); }
    if (a.verb === 'search') { r.needs.hunger = Math.min(100, r.needs.hunger + 25); witnessOOC(s); toast(s, '🗑️ Found scraps. Anyone watching found that odd.'); }
    if (a.verb === 'pickup') {
      const i = s.clues.findIndex((c) => eq(c, a.at));
      if (i >= 0) { s.clues.splice(i, 1); r.clues++; toast(s, r.clues >= CLUES ? '🧩 All clues! The exit is marked on your map.' : `🧩 Clue ${r.clues}/${CLUES}`); }
    }
    if (a.verb === 'leave') {
      if (exitOpen(s)) s.result = { kind: 'win', text: `You slipped out of the city after ${SURVIVE_DAYS} days.` };
      else toast(s, `🚪 The exit opens on day ${SURVIVE_DAYS + 1}. Hold out until then.`);
    }
    return;
  }
  if (a.kind !== 'npc') return;
  const n = s.npcs[a.npc];
  const m = mood(s, n);
  n.memory = { at: { ...r.pos }, t: s.t };
  if (a.verb === 'copy') { r.look = n.role; toast(s, `🪞 You now look like a ${n.role}.`); return; }
  const yes = rand(s) < ODDS[a.verb][m];
  const icon = MOOD_ICON[m];
  if (!yes) {
    if (m === 'neutral') n.affinity = Math.max(0, n.affinity - 1);
    if (m === 'suspicious' && s.wanted >= 1) n.hostileUntil = s.t + 120;
    if (m === 'busy') toast(s, `${icon} "Not now, I'm busy."`, n.pos);
    else if (m === 'hostile') toast(s, `${icon} "Get lost!"`, n.pos);
    else toast(s, `${icon} They said no.`, n.pos);
    return;
  }
  if (a.verb === 'chat') {
    n.affinity++;
    if (n.affinity >= 3 && !n.loyal) { n.loyal = true; toast(s, '😍 They really like you now. They won’t talk to hunters.', n.pos); }
    else toast(s, `${icon} Nice chat.`, n.pos);
  }
  if (a.verb === 'food') { r.needs.hunger = Math.min(100, r.needs.hunger + 45); toast(s, `${icon} They shared some food.`, n.pos); }
  if (a.verb === 'water') { r.needs.thirst = Math.min(100, r.needs.thirst + 45); toast(s, `${icon} They gave you water.`, n.pos); }
  if (a.verb === 'couch') {
    r.pos = nearestWalkable(n.home);
    r.path = [];
    r.sleep = { quality: 'couch' };
    toast(s, `${icon} You crash on their couch. Hunters can't see you inside.`, n.pos);
  }
}

function runRunner(s: SimState, dt: number) {
  const r = s.runner;
  if (r.sleep) return;
  if (r.current) {
    r.current.left -= dt;
    if (r.current.left <= 0) {
      const a = r.current.action;
      r.current = null;
      r.queue.shift();
      finish(s, a);
    }
    return;
  }
  const a = r.queue[0];
  if (!a) return;
  const tp = targetPos(s, a);
  const close = a.kind === 'walk' ? eq(r.pos, nearestWalkable(tp)) : dist(r.pos, tp) <= (a.kind === 'spot' && a.spot === 'park' ? 1.5 : REACH);
  if (!close) {
    const goal = r.path[r.path.length - 1];
    if (!goal || dist(goal, tp) > (a.kind === 'npc' ? REACH : 2)) goTo(r, tp);
    if (!r.path.length) { r.queue.shift(); toast(s, 'Can’t get there.'); return; }
    step(r, SPEED.runner * runnerSlow(s), dt);
    return;
  }
  r.path = [];
  if (a.kind === 'walk') { r.queue.shift(); return; }
  if (a.kind === 'spot' && a.verb === 'sleep') {
    r.sleep = { quality: 'rough' };
    witnessOOC(s);
    toast(s, '💤 You lie down. Sleeping outside looks odd and you wake easily.');
    return;
  }
  r.current = { action: a, left: DURATION[a.verb] };
}

// ---------- needs ----------
function runNeeds(s: SimState, dt: number) {
  const r = s.runner;
  const slow = r.sleep ? 0.5 : 1;
  r.needs.thirst -= (100 / DRAIN.thirst) * dt * slow;
  r.needs.hunger -= (100 / DRAIN.hunger) * dt * slow;
  if (r.sleep) {
    r.needs.energy = Math.min(100, r.needs.energy + (r.sleep.quality === 'couch' ? SLEEP_GAIN.couch : SLEEP_GAIN.rough) * (dt / 60));
    if (r.needs.energy >= 99) wake(s, '☀️ You woke up rested.');
  } else r.needs.energy -= (100 / DRAIN.energy) * dt;
  for (const k of Object.keys(r.needs) as Need[]) {
    if (r.needs[k] > 0) { r.emptySince[k] = null; continue; }
    r.needs[k] = 0;
    if (r.emptySince[k] === null) {
      r.emptySince[k] = s.t;
      toast(s, { thirst: `⚠️ Parched! You're slower. ${LETHAL.thirst / 60}h until you collapse.`, hunger: `⚠️ Starving! You're slower. ${LETHAL.hunger / 60}h until you collapse.`, energy: `⚠️ Exhausted! You're slower. ${LETHAL.energy / 60}h until you collapse.` }[k]);
    } else if (s.t - r.emptySince[k]! >= LETHAL[k]) {
      s.result = { kind: 'collapsed', text: { thirst: 'You collapsed from thirst.', hunger: 'You collapsed from hunger.', energy: 'You collapsed from exhaustion.' }[k] };
    }
  }
}

// ---------- NPCs ----------
function runNpcs(s: SimState, dt: number) {
  for (const n of s.npcs) {
    const goal = scheduleTarget(n, s.t);
    const there = dist(n.pos, goal) < 6;
    if (!n.path.length && (!there || s.t >= n.idleUntil)) {
      goTo(n, there ? inCell(s, goal) : goal);
      n.idleUntil = s.t + 15 + rand(s) * 30;
    }
    step(n, SPEED.npc, dt);
    if (n.memory && s.t - n.memory.t > MEMORY) n.memory = null;
    const r = s.runner;
    // Suspicious people who spot you while you're wanted recognise you from the alerts.
    if (s.wanted >= 1 && n.suspiciousUntil > s.t && !n.loyal && n.hostileUntil <= s.t && !runnerHidden(s) && dist(n.pos, r.pos) < 20 && lineOfSight(n.pos, r.pos))
      n.hostileUntil = s.t + 60;
    // Hostile people call the corp when they see you.
    if (mood(s, n) === 'hostile' && !runnerHidden(s) && s.t - n.calledAt > 180 && dist(n.pos, r.pos) < 25 && lineOfSight(n.pos, r.pos)) {
      n.calledAt = s.t;
      const h = nearestHunter(s, r.pos);
      if (h.mode !== 'chase') { h.mode = 'investigate'; h.target = { ...r.pos }; h.repathAt = 0; h.giveUpAt = s.t + 60; }
      toast(s, '📞 😠 Someone called the corp on you!', n.pos);
    }
  }
}
const nearestHunter = (s: SimState, p: Pos) => s.hunters.reduce((a, b) => (dist(a.pos, p) <= dist(b.pos, p) ? a : b));

// ---------- hunters ----------
const PATROL = [...spots('.'), ...spots('P')];
/** Hunters learn your tricks: the disguised notice range grows this much per day. */
export const DAILY_SHARPEN = 0.15;
export const noticeRange = (s: SimState) =>
  (outOfCharacter(s) ? VIEW : DISGUISED_RANGE * (1 + DAILY_SHARPEN * (dayOf(s.t) - 1)) * (1 + EMPTY_NOTICE * emptyCount(s))) * (1 + WANTED_BOOST.sight * s.wanted);

function runHunters(s: SimState, dt: number) {
  const r = s.runner;
  for (const h of s.hunters) {
    const d = dist(h.pos, r.pos);
    const sees = !runnerHidden(s) && d <= VIEW * (1 + WANTED_BOOST.sight * s.wanted) && lineOfSight(h.pos, r.pos);
    const range = noticeRange(s);
    if (sees && d <= range && s.t >= h.blindUntil) {
      const k = outOfCharacter(s) ? SUSPICION.ooc : SUSPICION.disguised;
      h.suspicion = Math.min(100, h.suspicion + (k.base + k.close * (1 - d / range)) * dt);
      if (r.sleep && d < 25) wake(s, '⚠️ A hunter woke you up!');
    } else h.suspicion = Math.max(0, h.suspicion - SUSPICION.decay * dt);

    if (h.suspicion >= 100 && sees) {
      if (h.mode !== 'chase') {
        s.wanted = Math.min(3, s.wanted + 1);
        toast(s, `🚨 You've been spotted! Wanted ${'★'.repeat(s.wanted)}`);
        // A chase can't last forever: they lose you in the crowd, sooner at low wanted levels.
        h.chaseStart = s.t;
        h.chaseUntil = s.t + CHASE_MINUTES * (1 + 0.5 * s.wanted);
      }
      h.mode = 'chase';
      h.target = { ...r.pos };
      h.giveUpAt = Math.min(s.t + 30, h.chaseUntil);
      s.calmSince = s.t;
    } else if (h.mode === 'patrol' && h.suspicion >= 50 && sees) {
      h.mode = 'investigate';
      h.target = { ...r.pos };
      h.repathAt = 0;
      h.giveUpAt = s.t + 45;
    }

    // Questioning: people who met you tell hunters where (unless they like you).
    if (h.mode !== 'chase')
      for (const n of s.npcs) {
        if (!n.memory || dist(n.pos, h.pos) > 8) continue;
        const m = mood(s, n);
        if (m === 'loyal' || m === 'friendly') continue;
        h.mode = 'investigate';
        h.target = n.memory.at;
        h.repathAt = 0;
        h.giveUpAt = s.t + 60;
        n.memory = null;
        if (fov(r.pos).has(key(n.pos))) toast(s, '💬 A hunter questioned someone you met.', n.pos);
      }

    // Movement
    if (h.mode === 'patrol') {
      if (!h.path.length) goTo(h, pick(s, PATROL));
    } else if (h.target && (s.t >= h.repathAt || !h.path.length)) {
      goTo(h, h.target);
      h.repathAt = s.t + (h.mode === 'chase' ? 1 : 5);
    }
    const spd = (h.mode === 'chase' ? SPEED.chase : h.mode === 'investigate' ? SPEED.investigate : SPEED.patrol) * (1 + WANTED_BOOST.speed * s.wanted);
    step(h, spd, dt);
    if (h.mode !== 'patrol' && (!sees || (h.mode === 'chase' && s.t >= h.chaseUntil)) && (s.t >= h.giveUpAt || (h.target && dist(h.pos, h.target) < 2 && !h.path.length))) {
      // Lost you: they calm down a bit, so breaking line of sight is a real escape.
      if (h.mode === 'chase') toast(s, '😮‍💨 You lost them.');
      h.mode = 'patrol';
      h.target = null;
      h.path = [];
      h.suspicion = Math.min(h.suspicion, LOST_SUSPICION);
      h.blindUntil = s.t + LOST_COOLDOWN;
      goTo(h, pick(s, PATROL));
    }

    if (d <= GRAB_RANGE && !runnerHidden(s) && ((h.mode === 'chase' && s.t >= h.chaseStart + GRAB_AFTER) || r.look === 'hacker')) {
      s.result = { kind: 'caught', text: 'A corp hunter grabbed you.' };
    }
  }
  if (s.wanted > 0 && s.t - s.calmSince > WANTED_DECAY) {
    s.wanted--;
    s.calmSince = s.t;
    toast(s, s.wanted ? `Wanted level dropped to ${'★'.repeat(s.wanted)}` : 'The heat is off. Wanted level gone.');
  }
}

/** Advance the world by `dt` game minutes (call in small slices). */
export function tick(s: SimState, dt: number) {
  if (s.result) return;
  s.t += dt;
  runRunner(s, dt);
  runNeeds(s, dt);
  runNpcs(s, dt);
  runHunters(s, dt);
}

export const sees = (s: SimState) => fov(s.runner.pos);
export { W, H, cells };
