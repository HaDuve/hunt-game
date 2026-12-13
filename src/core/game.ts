// Pure grid-mission rules. No DOM, so it ports to native later.
import {
  COFFEE, DESKS, FLOOR, Pos, SCALE, VIEW_RADIUS, cell, centre, cheb, dist, eq, fov, key, path, placeTerminals, reach, tileAt,
  walkable,
} from './map';
import { rng } from './rng';

export const AP = 2;
/** Tiles of movement per AP. The map is SCALE× finer than the room layout. */
export const MOVE_PER_AP = SCALE;
/** Tiles an NPC walks per turn (same pace as 1 AP). */
export const NPC_SPEED = SCALE;
export const BEAM_TURNS = 4; // turns of holding a terminal to push the beam to the uplink
export const BEAMS_TO_WIN = 2;
export const MAX_TURNS = 24;
export const SCAN_RANGE = 2 * SCALE;
export const SCAN_COOLDOWN = 3;
export const STUN_TURNS = 1;
export const COPY_AP = 2;
/** Characters keep this many tiles (Chebyshev) of personal space: one character per spot. */
export const PERSONAL = 4;
/** Copy and grab reach: "next to" someone. */
export const INTERACT = PERSONAL + 2;
/** An NPC counts as at its waypoint within this many tiles. */
export const ARRIVE = PERSONAL + 1;
/** Hacker spawns at least VIEW_RADIUS + this away from every agent. */
export const SPAWN_PADDING = 2 * SCALE;

/** 'hacker' is the hacker's own, unmistakable look before their first Copy. */
export type Role = 'worker' | 'cleaner' | 'tech' | 'visitor' | 'hacker';
export const ROLES: Role[] = ['worker', 'cleaner', 'tech', 'visitor'];

export type Waypoint = { pos: Pos; wait: number };
export type Routine = { wps: Waypoint[]; idx: number; waitLeft: number; stuck?: number };
export const STUCK_SKIP = 3; // turns blocked before an NPC gives up on a waypoint
export type Figure = { id: number; pos: Pos; role: Role; routine: Routine; isHacker: boolean };
export type Agent = { id: number; pos: Pos; scanCooldown: number; stunned: number };
export type Beam = { terminal: number; progress: number };

/** A move carries its planned path; it costs ceil(path length / MOVE_PER_AP) AP. */
export type Move = { type: 'move'; to: Pos; path: Pos[] };
export type HackerAction = Move | { type: 'copy'; target: number } | { type: 'jack' };
export type CorpAction = Move | { type: 'scan'; target: number } | { type: 'grab'; target: number };
export type CorpPlan = Record<number, CorpAction[]>; // agent id -> actions

export type GameEvent =
  | { kind: 'beam'; terminal: number; progress: number }
  | { kind: 'beam-done'; terminal: number }
  | { kind: 'beam-lost'; terminal: number }
  | { kind: 'scan'; agent: number; target: number; isHacker: boolean | null } // null = out of range
  | { kind: 'grab'; agent: number; target: number; outcome: 'caught' | 'wrong' | 'missed' }
  | { kind: 'copy'; role: Role; hidden: true };

export type GameState = {
  turn: number;
  /** Terminal positions (centre tiles), placed randomly per game. */
  terminals: Pos[];
  figures: Figure[];
  agents: Agent[];
  beam: Beam | null;
  completed: number[];
  /** Figures the corp has scanned clean this game (they still know which). */
  knownClean: number[];
  /** Figure the corp has scanned as the hacker, if any. */
  knownHacker: number | null;
  /** Messages for the hacker's next planning phase. */
  alerts: string[];
  result: null | 'hacker' | 'corp';
  seed: number;
};

/** Each character's walked tiles this turn, start included. Keys: `f<id>` and `a<id>`. */
export type Trails = Record<string, Pos[]>;

const cloneRoutine = (r: Routine): Routine => ({ wps: r.wps, idx: r.idx, waitLeft: r.waitLeft, stuck: r.stuck ?? 0 });

/** Tiles inside the personal space of the given positions. */
export function footprint(positions: Pos[]): Set<number> {
  const out = new Set<number>();
  for (const p of positions)
    for (let y = p.y - PERSONAL; y <= p.y + PERSONAL; y++) for (let x = p.x - PERSONAL; x <= p.x + PERSONAL; x++) out.add(key({ x, y }));
  return out;
}

/** Walk along `steps` (up to `max`), stopping before the first blocked tile. Returns the walked tiles. */
function walk(steps: Pos[], max: number, blocked: Set<number>): Pos[] {
  const out: Pos[] = [];
  for (const p of steps.slice(0, max)) {
    if (!walkable(p) || blocked.has(key(p))) break;
    out.push(p);
  }
  return out;
}

/** What a routine does next from `pos`, never entering a `blocked` tile. Pure. */
export function routineStep(r0: Routine, pos: Pos, blocked: Set<number> = new Set()): { pos: Pos; routine: Routine; trail: Pos[] } {
  const r = cloneRoutine(r0);
  if (r.waitLeft > 0) {
    r.waitLeft--;
    return { pos, routine: r, trail: [] };
  }
  let target = r.wps[r.idx];
  if (cheb(pos, target.pos) <= ARRIVE) {
    r.idx = (r.idx + 1) % r.wps.length;
    target = r.wps[r.idx];
  }
  const trail = walk(path(pos, target.pos, blocked), NPC_SPEED, blocked);
  if (!trail.length) {
    r.stuck = (r.stuck ?? 0) + 1;
    if (r.stuck >= STUCK_SKIP) {
      r.stuck = 0;
      r.idx = (r.idx + 1) % r.wps.length;
    }
    return { pos, routine: r, trail };
  }
  r.stuck = 0;
  const end = trail[trail.length - 1];
  if (cheb(end, target.pos) <= ARRIVE) {
    r.waitLeft = target.wait;
    r.idx = (r.idx + 1) % r.wps.length;
  }
  return { pos: end, routine: r, trail };
}

function makeRoutine(role: Role, n: number, rand: () => number, terminals: Pos[]): Routine {
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];
  let wps: Waypoint[];
  switch (role) {
    case 'worker':
      wps = [
        { pos: DESKS[n % DESKS.length], wait: 3 },
        { pos: COFFEE, wait: 1 },
      ];
      break;
    case 'cleaner': {
      const loop = [
        { x: 1, y: 5 },
        { x: 9, y: 5 },
        { x: 9, y: 11 },
        { x: 1, y: 11 },
      ].map(centre);
      const off = n % loop.length;
      wps = loop.map((_, i) => ({ pos: loop[(i + off) % loop.length], wait: 1 }));
      break;
    }
    case 'tech': {
      const order = [...terminals].sort(() => rand() - 0.5);
      wps = order.map((pos) => ({ pos, wait: 2 }));
      break;
    }
    case 'visitor':
    case 'hacker':
      wps = Array.from({ length: 6 }, () => ({ pos: pick(FLOOR), wait: Math.floor(rand() * 3) }));
      break;
  }
  return { wps, idx: 0, waitLeft: Math.floor(rand() * 2) };
}

const CAST: Role[] = ['worker', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'tech', 'tech', 'visitor', 'visitor', 'visitor'];

export function newGame(seed = Date.now() % 1e9): GameState {
  const rand = rng(seed);
  const counts: Record<Role, number> = { worker: 0, cleaner: 0, tech: 0, visitor: 0, hacker: 0 };
  const terminals = placeTerminals(rand);
  const agents: Agent[] = [
    { id: 0, pos: centre({ x: 4, y: 11 }), scanCooldown: 0, stunned: 0 },
    { id: 1, pos: centre({ x: 6, y: 11 }), scanCooldown: 0, stunned: 0 },
  ];
  const placed: Pos[] = agents.map((a) => a.pos);
  const free = (p: Pos) => placed.every((q) => cheb(p, q) > PERSONAL);
  const pickSpot = (ok: (p: Pos) => boolean) => {
    const pool = FLOOR.filter((p) => ok(p) && free(p));
    const p = pool[Math.floor(rand() * pool.length)];
    placed.push(p);
    return p;
  };
  const figures: Figure[] = CAST.map((role, id) => {
    const routine = makeRoutine(role, counts[role]++, rand, terminals);
    const pos = pickSpot((p) => p.y < 11 * SCALE && dist(p, agents[0].pos) > 3 * SCALE);
    return { id, pos, role, routine, isHacker: false };
  });
  // The hacker starts in their own clearly visible look and must Copy someone fast.
  // They spawn out of every agent's sight, with padding.
  const hpos = pickSpot((p) => agents.every((a) => dist(a.pos, p) > VIEW_RADIUS + SPAWN_PADDING && !fov(a.pos).has(key(p))));
  figures.push({ id: figures.length, pos: hpos, role: 'hacker', routine: { wps: [{ pos: hpos, wait: 0 }], idx: 0, waitLeft: 999 }, isHacker: true });
  return { turn: 1, terminals, figures, agents, beam: null, completed: [], knownClean: [], knownHacker: null, alerts: [], result: null, seed };
}

export const hacker = (s: GameState) => s.figures.find((f) => f.isHacker)!;
/** A terminal is the whole room cell around its centre tile. */
export const terminalIndex = (s: GameState, p: Pos) => s.terminals.findIndex((t) => eq(cell(t), cell(p)));

// ---------- fog of war ----------
/** Tiles the hacker can see. */
export const hackerView = (s: GameState) => fov(hacker(s).pos);
const corpViewCache = new WeakMap<GameState, Set<number>>();
/** Tiles the corp can see: union of all agents' sight. */
export function corpView(s: GameState): Set<number> {
  const hit = corpViewCache.get(s);
  if (hit) return hit;
  const out = new Set<number>();
  for (const a of s.agents) for (const k of fov(a.pos)) out.add(k);
  corpViewCache.set(s, out);
  return out;
}

/** Personal-space tiles of every character except the given ones. */
export function occupied(s: GameState, except?: { figure?: number; agent?: number }, onlyVisible?: Set<number>): Set<number> {
  const ps: Pos[] = [];
  const keep = (p: Pos) => !onlyVisible || onlyVisible.has(key(p));
  for (const f of s.figures) if (f.id !== except?.figure && keep(f.pos)) ps.push(f.pos);
  for (const a of s.agents) if (a.id !== except?.agent && keep(a.pos)) ps.push(a.pos);
  return footprint(ps);
}
/** Character standing nearest to `p`, within `r` tiles. */
export function figureNear(s: GameState, p: Pos, r = 3, visible?: (q: Pos) => boolean) {
  let best: { f: Figure; d: number } | null = null;
  for (const f of s.figures) {
    const d = cheb(f.pos, p);
    if (d <= r && (!visible || visible(f.pos)) && (!best || d < best.d)) best = { f, d };
  }
  return best?.f;
}

const ghostCache = new WeakMap<GameState, Pos>();
/** Where the hacker's copied routine would take them next. */
export function ghostStep(s: GameState): Pos {
  const hit = ghostCache.get(s);
  if (hit) return hit;
  const h = hacker(s);
  const g = routineStep(h.routine, h.pos, occupied(s, { figure: h.id })).pos;
  ghostCache.set(s, g);
  return g;
}

// ---------- plan validation (used by UI) ----------

const moveAp = (m: Move) => Math.ceil(m.path.length / MOVE_PER_AP);
export const apUsedHacker = (plan: HackerAction[]) =>
  plan.reduce((n, a) => n + (a.type === 'jack' ? 2 : a.type === 'copy' ? COPY_AP : moveAp(a)), 0);
export const apUsedAgent = (plan: CorpAction[]) => plan.reduce((n, a) => n + (a.type === 'grab' ? 2 : a.type === 'scan' ? 1 : moveAp(a)), 0);

export function hackerPlanPos(s: GameState, plan: HackerAction[]): Pos {
  let p = hacker(s).pos;
  for (const a of plan) if (a.type === 'move') p = a.to;
  return p;
}

/** Where the hacker can still walk this turn: tile key -> steps. Only blockers the hacker sees count. */
export function hackerReach(s: GameState, plan: HackerAction[]): Map<number, number> {
  const left = AP - apUsedHacker(plan);
  if (left <= 0 || plan.some((a) => a.type === 'jack')) return new Map();
  const h = hacker(s);
  return reach(hackerPlanPos(s, plan), left * MOVE_PER_AP, occupied(s, { figure: h.id }, hackerView(s)));
}
/** Plan a hacker move to `to`, or null if it is out of reach. */
export function planHackerMove(s: GameState, plan: HackerAction[], to: Pos): Move | null {
  if (!hackerReach(s, plan).has(key(to))) return null;
  const h = hacker(s);
  const p = path(hackerPlanPos(s, plan), to, occupied(s, { figure: h.id }, hackerView(s)));
  return p.length ? { type: 'move', to, path: p } : null;
}
export function canCopy(s: GameState, plan: HackerAction[], target: number) {
  const f = s.figures.find((x) => x.id === target);
  if (!f || f.isHacker || apUsedHacker(plan) + COPY_AP > AP || plan.some((a) => a.type === 'jack' || a.type === 'copy')) return false;
  return cheb(hackerPlanPos(s, plan), f.pos) <= INTERACT;
}
export function canJack(s: GameState, plan: HackerAction[]) {
  const t = terminalIndex(s, hacker(s).pos);
  return plan.length === 0 && t >= 0 && !s.completed.includes(t);
}

export function agentPlanPos(s: GameState, agentId: number, plan: CorpAction[]): Pos {
  let p = s.agents[agentId].pos;
  for (const a of plan) if (a.type === 'move') p = a.to;
  return p;
}
export function canAgentAct(s: GameState, agentId: number, plan: CorpAction[], cost: number) {
  return s.agents[agentId].stunned === 0 && apUsedAgent(plan) + cost <= AP;
}
function agentBlocked(s: GameState, cplan: CorpPlan, agentId: number) {
  const b = occupied(s, { agent: agentId }, corpView(s));
  const others = s.agents.filter((a) => a.id !== agentId).map((a) => agentPlanPos(s, a.id, cplan[a.id] ?? []));
  for (const k of footprint(others)) b.add(k);
  return b;
}
/** Where an agent can still walk this turn: tile key -> steps. */
export function agentReach(s: GameState, cplan: CorpPlan, agentId: number): Map<number, number> {
  const plan = cplan[agentId] ?? [];
  const left = AP - apUsedAgent(plan);
  if (s.agents[agentId].stunned || left <= 0 || plan.some((a) => a.type === 'grab')) return new Map();
  return reach(agentPlanPos(s, agentId, plan), left * MOVE_PER_AP, agentBlocked(s, cplan, agentId));
}
export function planAgentMove(s: GameState, cplan: CorpPlan, agentId: number, to: Pos): Move | null {
  if (!agentReach(s, cplan, agentId).has(key(to))) return null;
  const p = path(agentPlanPos(s, agentId, cplan[agentId] ?? []), to, agentBlocked(s, cplan, agentId));
  return p.length ? { type: 'move', to, path: p } : null;
}
export function canScan(s: GameState, agentId: number, plan: CorpAction[], target: number) {
  const f = s.figures.find((x) => x.id === target);
  if (!f || s.agents[agentId].scanCooldown > 0 || plan.some((a) => a.type === 'scan')) return false;
  return canAgentAct(s, agentId, plan, 1) && dist(agentPlanPos(s, agentId, plan), f.pos) <= SCAN_RANGE && corpView(s).has(key(f.pos));
}
export function canGrab(s: GameState, agentId: number, plan: CorpAction[], target: number) {
  const f = s.figures.find((x) => x.id === target);
  if (!f || plan.length > 0) return false;
  return canAgentAct(s, agentId, plan, 2) && cheb(s.agents[agentId].pos, f.pos) <= INTERACT && corpView(s).has(key(f.pos));
}

// ---------- resolution ----------

export function resolve(s0: GameState, hplan: HackerAction[], cplan: CorpPlan): { state: GameState; events: GameEvent[]; trails: Trails } {
  const s: GameState = structuredClone(s0);
  const events: GameEvent[] = [];
  const trails: Trails = {};
  s.alerts = [];
  const h = hacker(s);

  // Hacker's ghost is computed before anyone moves, like the hint the player saw.
  const ghost = routineStep(h.routine, h.pos, occupied(s0, { figure: h.id }));

  // 1. NPCs follow routines, keeping personal space.
  for (const f of s.figures) {
    if (f.isHacker) continue;
    const r = routineStep(f.routine, f.pos, occupied(s, { figure: f.id }));
    trails[`f${f.id}`] = [f.pos, ...r.trail];
    f.pos = r.pos;
    f.routine = r.routine;
  }

  // 2. Hacker acts. Moves follow the planned path and stop at anyone in the way.
  let copied = false;
  let jacked = false;
  const htrail = [h.pos];
  for (const a of hplan) {
    if (a.type === 'move') {
      const walked = walk(a.path, a.path.length, occupied(s, { figure: h.id }));
      htrail.push(...walked);
      if (walked.length) h.pos = walked[walked.length - 1];
      if (walked.length < a.path.length) break; // bumped: the rest of the plan's moves fail
    }
    if (a.type === 'copy') {
      const t = s.figures.find((f) => f.id === a.target);
      if (t) {
        h.role = t.role;
        h.routine = cloneRoutine(t.routine);
        copied = true;
        events.push({ kind: 'copy', role: t.role, hidden: true });
      }
    }
    if (a.type === 'jack') {
      const t = terminalIndex(s, h.pos);
      if (t >= 0 && !s.completed.includes(t)) {
        jacked = true;
        if (s.beam && s.beam.terminal === t) s.beam.progress++;
        else {
          if (s.beam) events.push({ kind: 'beam-lost', terminal: s.beam.terminal });
          s.beam = { terminal: t, progress: 1 };
        }
        events.push({ kind: 'beam', terminal: t, progress: s.beam.progress });
        if (s.beam.progress >= BEAM_TURNS) {
          s.completed.push(t);
          events.push({ kind: 'beam-done', terminal: t });
          s.beam = null;
        }
      }
    }
  }
  trails[`f${h.id}`] = htrail;
  if (!jacked && s.beam) {
    events.push({ kind: 'beam-lost', terminal: s.beam.terminal });
    s.beam = null;
  }
  // Following your role's routine keeps the routine in sync; deviating pauses it.
  if (!copied && cheb(h.pos, ghost.pos) <= 2) h.routine = ghost.routine;

  // 3. Agents move, then scan/grab against post-move positions.
  for (const ag of s.agents) {
    const t = [ag.pos];
    if (ag.stunned === 0)
      for (const a of cplan[ag.id] ?? []) {
        if (a.type !== 'move') continue;
        const walked = walk(a.path, a.path.length, occupied(s, { agent: ag.id }));
        t.push(...walked);
        if (walked.length) ag.pos = walked[walked.length - 1];
        if (walked.length < a.path.length) break;
      }
    trails[`a${ag.id}`] = t;
  }
  for (const ag of s.agents) {
    if (ag.stunned > 0) {
      ag.stunned--;
      continue;
    }
    for (const a of cplan[ag.id] ?? []) {
      if (a.type === 'move') continue;
      const f = s.figures.find((x) => x.id === a.target);
      if (!f) continue;
      if (a.type === 'scan') {
        ag.scanCooldown = SCAN_COOLDOWN + 1;
        if (dist(ag.pos, f.pos) > SCAN_RANGE) {
          events.push({ kind: 'scan', agent: ag.id, target: f.id, isHacker: null });
        } else {
          events.push({ kind: 'scan', agent: ag.id, target: f.id, isHacker: f.isHacker });
          if (f.isHacker) s.knownHacker = f.id;
          else if (!s.knownClean.includes(f.id)) s.knownClean.push(f.id);
        }
      }
      if (a.type === 'grab') {
        if (cheb(ag.pos, f.pos) > INTERACT) {
          events.push({ kind: 'grab', agent: ag.id, target: f.id, outcome: 'missed' });
        } else if (f.isHacker) {
          events.push({ kind: 'grab', agent: ag.id, target: f.id, outcome: 'caught' });
          s.result = 'corp';
        } else {
          events.push({ kind: 'grab', agent: ag.id, target: f.id, outcome: 'wrong' });
          ag.stunned = STUN_TURNS;
          s.alerts.push(`Agent ${ag.id + 1} grabbed a civilian and is stuck for ${STUN_TURNS} turn.`);
        }
      }
    }
    if (ag.scanCooldown > 0) ag.scanCooldown--;
  }

  // 4. End checks.
  if (!s.result && s.completed.length >= BEAMS_TO_WIN) s.result = 'hacker';
  if (!s.result && s.turn >= MAX_TURNS) s.result = 'corp';
  if (!s.result) s.turn++;
  return { state: s, events, trails };
}

export { tileAt };
