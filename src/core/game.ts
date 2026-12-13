// Pure grid-mission rules. No DOM, so it ports to native later.
import { COFFEE, DESKS, FLOOR, Pos, VIEW_RADIUS, dist, eq, fov, key, neighbors, placeTerminals, stepToward, tileAt, walkable } from './map';
import { rng } from './rng';

export const AP = 2;
export const BEAM_TURNS = 4; // turns of holding a terminal to push the beam to the uplink
export const BEAMS_TO_WIN = 2;
export const MAX_TURNS = 24;
export const SCAN_RANGE = 2;
export const SCAN_COOLDOWN = 3;
export const STUN_TURNS = 1;
export const SPAWN_PADDING = 2; // hacker spawns at least VIEW_RADIUS + this away from every agent

/** 'hacker' is the hacker's own, unmistakable look before their first Copy. */
export type Role = 'worker' | 'cleaner' | 'tech' | 'visitor' | 'hacker';
export const ROLES: Role[] = ['worker', 'cleaner', 'tech', 'visitor'];

export type Waypoint = { pos: Pos; wait: number };
export type Routine = { wps: Waypoint[]; idx: number; waitLeft: number; stuck?: number };
export const STUCK_SKIP = 3; // turns blocked before an NPC gives up on a waypoint
export type Figure = { id: number; pos: Pos; role: Role; routine: Routine; isHacker: boolean };
export type Agent = { id: number; pos: Pos; scanCooldown: number; stunned: number };
export type Beam = { terminal: number; progress: number };

export type HackerAction = { type: 'move'; to: Pos } | { type: 'copy'; target: number } | { type: 'jack' };
export type CorpAction = { type: 'move'; to: Pos } | { type: 'scan'; target: number } | { type: 'grab'; target: number };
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
  /** Terminal positions, placed randomly per game. */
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

const cloneRoutine = (r: Routine): Routine => ({ wps: r.wps, idx: r.idx, waitLeft: r.waitLeft, stuck: r.stuck ?? 0 });

/** What a routine does next from `pos`, never entering a `blocked` cell. Pure. */
export function routineStep(r0: Routine, pos: Pos, blocked: Set<string> = new Set()): { pos: Pos; routine: Routine } {
  const r = cloneRoutine(r0);
  if (r.waitLeft > 0) {
    r.waitLeft--;
    return { pos, routine: r };
  }
  if (eq(pos, r.wps[r.idx].pos)) r.idx = (r.idx + 1) % r.wps.length;
  const target = r.wps[r.idx];
  const next = stepToward(pos, target.pos, blocked);
  if (eq(next, pos)) {
    // Blocked: wait, and give up on this waypoint after a few turns.
    r.stuck = (r.stuck ?? 0) + 1;
    if (r.stuck >= STUCK_SKIP) {
      r.stuck = 0;
      r.idx = (r.idx + 1) % r.wps.length;
    }
    return { pos, routine: r };
  }
  r.stuck = 0;
  if (eq(next, target.pos)) {
    r.waitLeft = target.wait;
    r.idx = (r.idx + 1) % r.wps.length;
  }
  return { pos: next, routine: r };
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
      const loop: Pos[] = [
        { x: 1, y: 5 },
        { x: 9, y: 5 },
        { x: 9, y: 11 },
        { x: 1, y: 11 },
      ];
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
  const spawn = FLOOR.filter((p) => p.y <= 11 && p.y >= 1 && !(p.y === 11 && p.x >= 3 && p.x <= 7));
  const figures: Figure[] = CAST.map((role, id) => {
    const routine = makeRoutine(role, counts[role]++, rand, terminals);
    const pos = spawn.splice(Math.floor(rand() * spawn.length), 1)[0]; // one character per tile
    return { id, pos, role, routine, isHacker: false };
  });
  const agents: Agent[] = [
    { id: 0, pos: { x: 4, y: 11 }, scanCooldown: 0, stunned: 0 },
    { id: 1, pos: { x: 6, y: 11 }, scanCooldown: 0, stunned: 0 },
  ];
  // The hacker starts in their own clearly visible look and must Copy someone fast.
  // They spawn out of every agent's sight, with padding.
  const taken = new Set(figures.map((f) => key(f.pos)));
  const safe = FLOOR.filter(
    (p) => !taken.has(key(p)) && agents.every((a) => dist(a.pos, p) > VIEW_RADIUS + SPAWN_PADDING && !fov(a.pos).has(key(p))),
  );
  const hpos = safe[Math.floor(rand() * safe.length)];
  figures.push({ id: figures.length, pos: hpos, role: 'hacker', routine: { wps: [{ pos: hpos, wait: 0 }], idx: 0, waitLeft: 999 }, isHacker: true });
  return { turn: 1, terminals, figures, agents, beam: null, completed: [], knownClean: [], knownHacker: null, alerts: [], result: null, seed };
}

export const hacker = (s: GameState) => s.figures.find((f) => f.isHacker)!;
export const terminalIndex = (s: GameState, p: Pos) => s.terminals.findIndex((t) => eq(t, p));

// ---------- fog of war ----------
/** Tiles the hacker can see. */
export const hackerView = (s: GameState) => fov(hacker(s).pos);
/** Tiles the corp can see: union of all agents' sight. */
export function corpView(s: GameState): Set<string> {
  const out = new Set<string>();
  for (const a of s.agents) for (const k of fov(a.pos)) out.add(k);
  return out;
}

/** Cells holding a figure or agent (one character per tile). */
export function occupied(s: GameState, except?: { figure?: number; agent?: number }): Set<string> {
  const occ = new Set<string>();
  for (const f of s.figures) if (f.id !== except?.figure) occ.add(key(f.pos));
  for (const a of s.agents) if (a.id !== except?.agent) occ.add(key(a.pos));
  return occ;
}
export const figureAt = (s: GameState, p: Pos) => s.figures.find((f) => eq(f.pos, p));
export const agentAt = (s: GameState, p: Pos) => s.agents.find((a) => eq(a.pos, p));

/** Where the hacker's copied routine would take them next. */
export const ghostStep = (s: GameState) => routineStep(hacker(s).routine, hacker(s).pos, occupied(s, { figure: hacker(s).id })).pos;

// ---------- plan validation (used by UI) ----------

export function hackerPlanPos(s: GameState, plan: HackerAction[]): Pos {
  let p = hacker(s).pos;
  for (const a of plan) if (a.type === 'move') p = a.to;
  return p;
}
export const COPY_AP = 2;
export const apUsedHacker = (plan: HackerAction[]) => plan.reduce((n, a) => n + (a.type === 'jack' ? 2 : a.type === 'copy' ? COPY_AP : 1), 0);
export const apUsedAgent = (plan: CorpAction[]) => plan.reduce((n, a) => n + (a.type === 'grab' ? 2 : 1), 0);

export function canHackerMove(s: GameState, plan: HackerAction[], to: Pos) {
  if (apUsedHacker(plan) >= AP || plan.some((a) => a.type === 'jack')) return false;
  const from = hackerPlanPos(s, plan);
  // Only blockers you can see stop a plan; unseen ones bump you at reveal.
  const blocked = occupied(s, { figure: hacker(s).id }).has(key(to)) && hackerView(s).has(key(to));
  return walkable(to) && dist(from, to) === 1 && !blocked;
}
export function canCopy(s: GameState, plan: HackerAction[], target: number) {
  const f = s.figures.find((x) => x.id === target);
  if (!f || f.isHacker || apUsedHacker(plan) + COPY_AP > AP || plan.some((a) => a.type === 'jack' || a.type === 'copy')) return false;
  return dist(hackerPlanPos(s, plan), f.pos) <= 1;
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
export function canAgentMove(s: GameState, agentId: number, plan: CorpAction[], to: Pos) {
  if (!canAgentAct(s, agentId, plan, 1) || plan.some((a) => a.type === 'grab')) return false;
  if (!walkable(to) || dist(agentPlanPos(s, agentId, plan), to) !== 1) return false;
  return !(occupied(s, { agent: agentId }).has(key(to)) && corpView(s).has(key(to)));
}
/** Like canAgentMove, but also keeps clear of the other agents' planned tiles. */
export function canAgentMoveIn(s: GameState, cplan: CorpPlan, agentId: number, to: Pos) {
  if (!canAgentMove(s, agentId, cplan[agentId] ?? [], to)) return false;
  return !s.agents.some((a) => a.id !== agentId && eq(agentPlanPos(s, a.id, cplan[a.id] ?? []), to));
}
export function canScan(s: GameState, agentId: number, plan: CorpAction[], target: number) {
  const f = s.figures.find((x) => x.id === target);
  if (!f || s.agents[agentId].scanCooldown > 0 || plan.some((a) => a.type === 'scan')) return false;
  return canAgentAct(s, agentId, plan, 1) && dist(agentPlanPos(s, agentId, plan), f.pos) <= SCAN_RANGE && corpView(s).has(key(f.pos));
}
export function canGrab(s: GameState, agentId: number, plan: CorpAction[], target: number) {
  const f = s.figures.find((x) => x.id === target);
  if (!f || plan.length > 0) return false;
  return canAgentAct(s, agentId, plan, 2) && dist(s.agents[agentId].pos, f.pos) <= 1 && corpView(s).has(key(f.pos));
}

// ---------- resolution ----------

export function resolve(s0: GameState, hplan: HackerAction[], cplan: CorpPlan): { state: GameState; events: GameEvent[] } {
  const s: GameState = structuredClone(s0);
  const events: GameEvent[] = [];
  s.alerts = [];
  const h = hacker(s);

  const occ = occupied(s);
  const moveTo = (from: Pos, to: Pos): Pos => {
    if (!walkable(to) || dist(from, to) !== 1 || occ.has(key(to))) return from; // bumped: stay put
    occ.delete(key(from));
    occ.add(key(to));
    return to;
  };

  // 2a. Hacker's ghost is computed before anyone moves, like the hint the player saw.
  const ghost = routineStep(h.routine, h.pos, occupied(s, { figure: h.id }));

  // 1. NPCs follow routines, one character per tile.
  for (const f of s.figures) {
    if (f.isHacker) continue;
    occ.delete(key(f.pos));
    const r = routineStep(f.routine, f.pos, occ);
    f.pos = r.pos;
    f.routine = r.routine;
    occ.add(key(f.pos));
  }

  // 2. Hacker acts.
  let copied = false;
  let jacked = false;
  for (const a of hplan) {
    if (a.type === 'move') h.pos = moveTo(h.pos, a.to);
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
  if (!jacked && s.beam) {
    events.push({ kind: 'beam-lost', terminal: s.beam.terminal });
    s.beam = null;
  }
  // Following your role's routine keeps the routine in sync; deviating pauses it.
  if (!copied && eq(h.pos, ghost.pos)) h.routine = ghost.routine;

  // 3. Agents move, then scan/grab against post-move positions.
  for (const ag of s.agents) {
    if (ag.stunned > 0) continue;
    for (const a of cplan[ag.id] ?? []) if (a.type === 'move') ag.pos = moveTo(ag.pos, a.to);
  }
  for (const ag of s.agents) {
    if (ag.stunned > 0) {
      ag.stunned--;
      continue;
    }
    for (const a of cplan[ag.id] ?? []) {
      const f = s.figures.find((x) => x.id === (a as { target?: number }).target);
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
        if (dist(ag.pos, f.pos) > 1) {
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
  return { state: s, events };
}

export { tileAt, neighbors };
