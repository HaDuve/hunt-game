// What the two ending films show (decision 244). Caught: the hunter steps up beside you, on the side away from the camera, and
// you turn round with your hands up. Escaped: the backdoor opens, you run into its light and it shuts behind you. Drawn only:
// the run is over and saved, so nothing here changes the sim. Everybody is moved from where the sim left them, by the clock.
import { CATCH } from './catch';
import { ease } from './pose';
import { roofsOf, storeysAt } from './roofs';
import { type SimState, canEscape, grid, huntersHere, traversal } from './sim';
import { type Pos, SCALE, cellOf, dist } from './world';
import { CITY } from './city';

/** Milliseconds from the end of the run. `act`: the freeze is over, everybody moves. `placed`: they stand where they belong.
 *  `through`: you are gone; `shut`: so is the light. `word`: CAUGHT or ESCAPED lands. */
export const FILM = { act: CATCH.freeze, placed: 850, through: 1350, shut: CATCH.freeze + CATCH.grade + CATCH.lock - 50, word: CATCH.freeze + CATCH.grade + CATCH.lock } as const;
/** Facing the camera, as a body's yaw. */
export const TO_CAMERA = Math.PI / 4;
/** The backdoor: the middle of its threshold on the wall (cells) and which way it opens (east or south, the two sides you see). */
export type Backdoor = { x: number; y: number; nx: 0 | 1; ny: 0 | 1; /** No house stands there: it comes with a shed of its own. */ shed?: boolean };
/** Half the opening's width and its height, in cells and world units. */
export const DOOR = { half: 0.23, h: 0.84 } as const;
type Move = { from: Pos; to: Pos; yaw: number };
export type Film = {
  kind: 'caught' | 'win';
  /** You: along `way` (tiles), and how high at either end (storeys). */
  way: Pos[]; h0: number; h1: number;
  /** Everybody else who has to move, by their key in the drawing (`h3`, `n12`). */
  folk: Map<string, Move>; door: Backdoor | null;
  /** Milliseconds since the run ended; the game sets it every frame. */
  ms: number;
};

/** Screen right and away from the camera, along the ground. */
const Q = Math.SQRT1_2, RIGHT = { x: Q, y: -Q }, BACK = { x: -Q, y: -Q };
const off = (p: Pos, side: number, back: number): Pos => ({ x: p.x + RIGHT.x * side + BACK.x * back, y: p.y + RIGHT.y * side + BACK.y * back });

/** Which wall the backdoor of this district is in. The exit is on a corner of the outer streets, so there is a house to the
 *  west or north of it, or round the corner from both; where that corner is a lawn, the door has a shed of its own at its edge. */
export function backdoor(rows: readonly string[], at: Pos, taken: (x: number, y: number, face: 'S' | 'E') => boolean = () => false): Backdoor {
  const c = cellOf(at), wall = (x: number, y: number) => rows[y]?.[x] === '#';
  const spots: [number, number, 'S' | 'E'][] = [[c.x - 1, c.y, 'E'], [c.x, c.y - 1, 'S'], [c.x - 1, c.y - 1, 'S'], [c.x - 1, c.y - 1, 'E']];
  const open = spots.filter(([x, y, f]) => wall(x, y) && !wall(f === 'E' ? x + 1 : x, f === 'S' ? y + 1 : y));
  const [x, y, f] = open.find((q) => !taken(...q)) ?? open[0] ?? [c.x - 1, c.y - 1, 'S'];
  if (!wall(x, y)) return { x: x + 0.5, y: y + 1, nx: 0, ny: 1, shed: true };
  return f === 'E' ? { x: x + 1, y: y + 0.5, nx: 1, ny: 0 } : { x: x + 0.5, y: y + 1, nx: 0, ny: 1 };
}
const doors = new Map<string, { at: Pos; grid: unknown; door: Backdoor }>();
/** This run's backdoor, whatever district you are in. */
export function backdoorOf(s: SimState): Backdoor {
  const g = CITY[s.exit.d].grid, key = `${s.exit.d}`, had = doors.get(key);
  if (had && had.grid === g && had.at.x === s.exit.at.x && had.at.y === s.exit.at.y) return had.door;
  const R = roofsOf(CITY[s.exit.d]), door = backdoor(g.rows, s.exit.at, (x, y, f) => R.ladders.some((l) => l.cell.x === x && l.cell.y === y && l.face === f));
  doors.set(key, { at: { ...s.exit.at }, grid: g, door });
  return door;
}
/** A spot `out` cells in front of the door, in tiles. */
const before = (d: Backdoor, out: number): Pos => ({ x: (d.x + d.nx * out) * SCALE - 0.5, y: (d.y + d.ny * out) * SCALE - 0.5 });

/** The film of this ending, or null where there is nothing to stage (you ran dry, or time ran out). `level`: where you are and how high. */
export function endFilm(s: SimState, level: { pos: Pos; h: number }): Film | null {
  const res = s.result, r = s.runner;
  if (res?.kind === 'win') {
    if (!canEscape(s)) return null;
    const door = backdoorOf(s);
    return { kind: 'win', way: [level.pos, before(door, 0.42), before(door, 0.02)], h0: 0, h1: 0, folk: new Map(), door, ms: 0 };
  }
  if (res?.kind !== 'caught') return null;
  const R = roofsOf(CITY[s.d]), by = huntersHere(s).find((h) => h.id === res.by), up = (p: Pos, z?: 0 | 1) => (z ? storeysAt(R, p) : 0);
  // On a ladder or a cable: whichever end of it the hunter is at.
  let me = level.pos, h1 = level.h;
  const tm = traversal(s);
  if (tm) { const hh = by ? up(by.pos, by.z) : 0, low = Math.abs(tm.fromZ - hh) <= Math.abs(tm.toZ - hh); me = low ? tm.from : tm.to; h1 = low ? tm.fromZ : tm.toZ; }
  const folk = new Map<string, Move>(), g = grid(s), taken: Pos[] = [me];
  const free = (p: Pos, gap = 2) => (h1 > 0 ? storeysAt(R, p) === h1 : g.walkable({ x: Math.round(p.x), y: Math.round(p.y) })) && taken.every((q) => dist(p, q) >= gap);
  const put = (key: string, from: Pos, to: Pos) => { taken.push(to); folk.set(key, { from, to, yaw: Math.atan2(me.y - to.y, me.x - to.x) }); };
  if (by) {
    // Beside you and a little behind, so neither hides the other; on the side they came from if there is room.
    let best: Pos | null = null, cost = Infinity;
    for (let a = -90; a <= 90; a += 15) {
      const p = off(me, Math.sin((a * Math.PI) / 180) * 2.6, Math.cos((a * Math.PI) / 180) * 2.6), c = Math.abs(Math.abs(a) - 70) / 15 + dist(p, by.pos) * 0.5;
      if (c < cost && free(p)) { best = p; cost = c; }
    }
    put(`h${by.id}`, by.pos, best ?? by.pos);
    // Turned half to you, half to the camera.
    const m = folk.get(`h${by.id}`)!; m.yaw = TO_CAMERA + Math.atan2(Math.sin(m.yaw - TO_CAMERA), Math.cos(m.yaw - TO_CAMERA)) * 0.4;
  }
  // Nobody stands in front of the two of you: whoever does takes a step aside.
  const aside = (key: string, pos: Pos, h: number) => {
    const dx = pos.x - me.x, dy = pos.y - me.y, side = dx * RIGHT.x + dy * RIGHT.y, back = dx * BACK.x + dy * BACK.y;
    if (Math.abs(h - h1) > 0.5 || Math.abs(side) > 4 || back > 1.5 || back < -8) return;
    const spots = [5, 6.5, 8].flatMap((q) => [off(me, q, back), off(me, -q, back)]).filter((p) => free(p, 2.4)).sort((a, b) => dist(a, pos) - dist(b, pos));
    if (spots[0]) put(key, pos, spots[0]);
  };
  for (const h of huntersHere(s)) if (h !== by && !h.climb) aside(`h${h.id}`, h.pos, up(h.pos, h.z));
  for (const n of s.npcs) if (n) aside(`n${n.id}`, n.pos, 0);
  void r;
  return { kind: 'caught', way: [level.pos, me], h0: level.h, h1, folk, door: null, ms: 0 };
}

const between = (a: Pos, b: Pos, k: number): Pos => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
/** Where you are drawn, how solid, which way you look and what your body does (a clip of pose.ts). */
export function filmMe(f: Film): { pos: Pos; h: number; alpha: number; yaw: number | undefined; act: string | null; run: boolean } {
  if (f.kind === 'caught') {
    const k = ease(0, (f.ms - FILM.act) / (FILM.placed - FILM.act));
    return { pos: between(f.way[0], f.way[1], k), h: f.h0 + (f.h1 - f.h0) * k, alpha: 1, yaw: f.ms >= FILM.act ? TO_CAMERA : undefined, act: 'surrender', run: false };
  }
  const len = f.way.slice(1).reduce((n, p, i) => n + dist(f.way[i], p), 0), k = Math.min(1, Math.max(0, (f.ms - FILM.act) / (FILM.through - FILM.act)));
  let left = len * k, pos = f.way[f.way.length - 1];
  for (let i = 1; i < f.way.length; i++) { const l = dist(f.way[i - 1], f.way[i]); if (left <= l) { pos = between(f.way[i - 1], f.way[i], l ? left / l : 1); break; } left -= l; }
  return { pos, h: 0, alpha: 1 - Math.min(1, Math.max(0, (f.ms - FILM.through + 60) / 160)), yaw: undefined, act: null, run: len / ((FILM.through - FILM.act) / 1000) > 6 };
}
/** Where somebody else is drawn, or null if they stay where they are. The yaw counts once they stand there. */
export function filmFolk(f: Film | null | undefined, key: string): { pos: Pos; yaw: number | undefined } | null {
  const m = f?.folk.get(key); if (!m || !f) return null;
  const k = ease(0, (f.ms - FILM.act) / (FILM.placed - FILM.act));
  return { pos: between(m.from, m.to, k), yaw: k > 0.8 ? m.yaw : undefined };
}
/** How far the backdoor is open, 0..1. */
export const doorOpen = (f: Film | null | undefined) => (f?.kind === 'win' ? ease(2, f.ms / FILM.act) * (1 - ease(0, (f.ms - FILM.through - 40) / (FILM.shut - FILM.through - 40))) : 0);
/** What the camera looks at (tiles): you with your hands up, or the backdoor. */
export const filmFocus = (f: Film): Pos => (f.door ? before(f.door, 0.35) : f.way[f.way.length - 1]);
