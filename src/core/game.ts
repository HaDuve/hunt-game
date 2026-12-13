// Pure grid-mission rules. No DOM, so it ports to native later.
import { COFFEE, DESKS, FLOOR, TERMINALS, Pos, dist, eq, neighbors, stepToward, tileAt, walkable } from './map';
import { rng } from './rng';

export const AP = 2;
export const BEAM_TURNS = 4; // turns of holding a terminal to push the beam to the uplink
export const BEAMS_TO_WIN = 2;
export const MAX_TURNS = 24;
export const SCAN_RANGE = 2;
export const SCAN_COOLDOWN = 3;
export const STUN_TURNS = 1;

export type Role = 'worker' | 'cleaner' | 'tech' | 'visitor';
export const ROLES: Role[] = ['worker', 'cleaner', 'tech', 'visitor'];

export type Waypoint = { pos: Pos; wait: number };
export type Routine = { wps: Waypoint[]; idx: number; waitLeft: number };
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

const cloneRoutine = (r: Routine): Routine => ({ wps: r.wps, idx: r.idx, waitLeft: r.waitLeft });

/** What a routine does next from `pos`. Pure. */
export function routineStep(r0: Routine, pos: Pos): { pos: Pos; routine: Routine } {
  const r = cloneRoutine(r0);
  if (r.waitLeft > 0) {
    r.waitLeft--;
    return { pos, routine: r };
  }
  if (eq(pos, r.wps[r.idx].pos)) r.idx = (r.idx + 1) % r.wps.length;
  const target = r.wps[r.idx];
  const next = stepToward(pos, target.pos);
  if (eq(next, target.pos)) {
    r.waitLeft = target.wait;
    r.idx = (r.idx + 1) % r.wps.length;
  }
  return { pos: next, routine: r };
}

function makeRoutine(role: Role, n: number, rand: () => number): Routine {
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
        { x: 2, y: 2 },
        { x: 6, y: 2 },
        { x: 6, y: 9 },
        { x: 2, y: 9 },
      ];
      const off = n % loop.length;
      wps = loop.map((_, i) => ({ pos: loop[(i + off) % loop.length], wait: 1 }));
      break;
    }
    case 'tech': {
      const order = [...TERMINALS].sort(() => rand() - 0.5);
      wps = order.map((pos) => ({ pos, wait: 2 }));
      break;
    }
    case 'visitor':
      wps = Array.from({ length: 6 }, () => ({ pos: pick(FLOOR), wait: Math.floor(rand() * 3) }));
      break;
  }
  return { wps, idx: 0, waitLeft: Math.floor(rand() * 2) };
}

const CAST: Role[] = ['worker', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'tech', 'tech', 'visitor', 'visitor', 'visitor'];

export function newGame(seed = Date.now() % 1e9): GameState {
  const rand = rng(seed);
  const counts: Record<Role, number> = { worker: 0, cleaner: 0, tech: 0, visitor: 0 };
  const spawn = FLOOR.filter((p) => p.y <= 9);
  const figures: Figure[] = CAST.map((role, id) => {
    const routine = makeRoutine(role, counts[role]++, rand);
    const pos = spawn[Math.floor(rand() * spawn.length)];
    return { id, pos, role, routine, isHacker: false };
  });
  figures[Math.floor(rand() * figures.length)].isHacker = true;
  const agents: Agent[] = [
    { id: 0, pos: { x: 2, y: 11 }, scanCooldown: 0, stunned: 0 },
    { id: 1, pos: { x: 6, y: 11 }, scanCooldown: 0, stunned: 0 },
  ];
  return { turn: 1, figures, agents, beam: null, completed: [], knownClean: [], knownHacker: null, alerts: [], result: null, seed };
}

export const hacker = (s: GameState) => s.figures.find((f) => f.isHacker)!;
export const terminalIndex = (p: Pos) => TERMINALS.findIndex((t) => eq(t, p));

/** Where the hacker's copied routine would take them next. */
export const ghostStep = (s: GameState) => routineStep(hacker(s).routine, hacker(s).pos).pos;

// ---------- plan validation (used by UI) ----------

export function hackerPlanPos(s: GameState, plan: HackerAction[]): Pos {
  let p = hacker(s).pos;
  for (const a of plan) if (a.type === 'move') p = a.to;
  return p;
}
export const apUsedHacker = (plan: HackerAction[]) => plan.reduce((n, a) => n + (a.type === 'jack' ? 2 : 1), 0);
export const apUsedAgent = (plan: CorpAction[]) => plan.reduce((n, a) => n + (a.type === 'grab' ? 2 : 1), 0);

export function canHackerMove(s: GameState, plan: HackerAction[], to: Pos) {
  if (apUsedHacker(plan) >= AP || plan.some((a) => a.type === 'jack')) return false;
  const from = hackerPlanPos(s, plan);
  return walkable(to) && dist(from, to) === 1;
}
export function canCopy(s: GameState, plan: HackerAction[], target: number) {
  const f = s.figures.find((x) => x.id === target);
  if (!f || f.isHacker || apUsedHacker(plan) >= AP || plan.some((a) => a.type === 'jack' || a.type === 'copy')) return false;
  return dist(hackerPlanPos(s, plan), f.pos) <= 1;
}
export function canJack(s: GameState, plan: HackerAction[]) {
  const t = terminalIndex(hacker(s).pos);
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
  return walkable(to) && dist(agentPlanPos(s, agentId, plan), to) === 1;
}
export function canScan(s: GameState, agentId: number, plan: CorpAction[], target: number) {
  const f = s.figures.find((x) => x.id === target);
  if (!f || s.agents[agentId].scanCooldown > 0 || plan.some((a) => a.type === 'scan')) return false;
  return canAgentAct(s, agentId, plan, 1) && dist(agentPlanPos(s, agentId, plan), f.pos) <= SCAN_RANGE;
}
export function canGrab(s: GameState, agentId: number, plan: CorpAction[], target: number) {
  const f = s.figures.find((x) => x.id === target);
  if (!f || plan.length > 0) return false;
  return canAgentAct(s, agentId, plan, 2) && dist(s.agents[agentId].pos, f.pos) <= 1;
}

// ---------- resolution ----------

export function resolve(s0: GameState, hplan: HackerAction[], cplan: CorpPlan): { state: GameState; events: GameEvent[] } {
  const s: GameState = structuredClone(s0);
  const events: GameEvent[] = [];
  s.alerts = [];
  const h = hacker(s);

  // 1. NPCs follow routines.
  for (const f of s.figures) {
    if (f.isHacker) continue;
    const r = routineStep(f.routine, f.pos);
    f.pos = r.pos;
    f.routine = r.routine;
  }

  // 2. Hacker acts.
  const ghost = routineStep(h.routine, h.pos);
  let copied = false;
  let jacked = false;
  for (const a of hplan) {
    if (a.type === 'move' && walkable(a.to)) h.pos = a.to;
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
      const t = terminalIndex(h.pos);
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
    for (const a of cplan[ag.id] ?? []) if (a.type === 'move' && walkable(a.to)) ag.pos = a.to;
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
