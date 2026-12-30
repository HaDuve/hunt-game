// Whatever you sit, lie or climb on, you walk to first (owner, Dec 2026: "the model walks to the correct place to then play the correct
// animation"): round to the front of the bench, up to the café stool, between the desks, to the foot of the bed. There you turn, sit down on
// the thing itself, and you get up again before you walk on. City people do the same. On grass you sit on the ground.
// Render-only, like a phone booth (booth.ts): the sim has you on the tile where you stopped the whole time, so who sees you and walking away
// work as they always did. The seats are where the models have theirs: props.ts (BENCH, TERRACE) and places.ts (`Sit`, BED).
import { DROP, LIE, type PoseState, SIT_DROP, WL, ease } from './pose';
import { BED, PIECES, type PieceId, pieceFor, sitOf, yourBed } from './places';
import { BENCH, TERRACE, terraceAt } from './props';
import { BIN_FOOT, type SimState, district, grid, onRoof, roofs, placeAt as kindAt, roomIn, shelterBed } from './sim';
import { npcPart, placeAt } from './street';
import { DEN } from './roofs';
import { type Grid, type Pos, SCALE, cellOf, dist, doorFacing } from './world';

/** Tiles a real second on the way to the seat, and when you leave in a hurry; behind the sim, faster than it moves by `CATCH`. */
const WALK = 9, DASH = 22, CATCH = 1.8;
/** How far you have to be up again before you walk off, and before you run. */
const UP = 0.15, BOLT = 0.6;
/** Further than this in one frame (tiles) the sim put you somewhere else altogether. */
const ELSEWHERE = SCALE * 1.5;
/** What somebody sits on: `h` cells up (0: the ground). */
export type Perch = { h: number; /** How far down on it they are, and how far lying back (0..1). */ k: number; lie: number };
/** A thing to sit, lie or climb on, in cells: where you stand before it, where the hips go, the way you look and how high it is. */
export type Seat = {
  /** The bench, table or piece it belongs to: whoever sits there already doesn't move when somebody takes the place beside them. */
  id: string; front: Pos; hip: Pos; yaw: number; h: number;
  /** Where the hips go and the head points away from, lying down. */
  lie?: { hip: Pos; yaw: number };
  /** The way there from `at`, up to `front`, for what has something in the way. */
  way?: (at: Pos) => Pos[];
  /** A dumpster: you climb over its edge. */
  bin?: boolean;
};
/** `seat` null: the ground where they are. */
export type Rest = { seat: Seat | null; lie: boolean };
export type SeatView = {
  /** Where they stand before it, or on the way there (tiles). */
  stand: Pos;
  /** There, so the pose may begin. */
  ready: boolean;
  /** Not on the way anywhere just now, so their legs belong to the pose. */
  still: boolean;
  seat: Seat | null; lie: boolean;
  /** Which way they turn before they sit down. */
  yaw?: number;
};
/** `route`: what is left of the way (tiles); `back`: on it to where the sim has them; `k`: how far down they are, as last drawn. */
type Way = { seat: Seat | null; lie: boolean; pos: Pos; route: Pos[]; back: boolean; k: number; was: Pos; v: number; dt: number };
const WAYS = new Map<string, Way>();
export const resetSeats = () => WAYS.clear();

export const benchAt = (g: Grid, p: Pos): Pos | null => (g.cellAt(p) === 'B' ? cellOf(p) : null);
const same = (a: Seat | null, b: Seat | null) => a?.id === b?.id;
const eq = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
const tile = (c: Pos): Pos => ({ x: c.x * SCALE - 0.5, y: c.y * SCALE - 0.5 });
const cell = (t: Pos): Pos => ({ x: (t.x + 0.5) / SCALE, y: (t.y + 0.5) / SCALE });

// ---------- the seats ----------
/** The two places on the bench of cell `c`, yours first. From behind it they come round its nearer end. */
export function benchSeats(c: Pos): Seat[] {
  const at = (u: number, v: number): Pos => ({ x: c.x + u, y: c.y + v });
  const way = (p: Pos) => { const u = p.x - c.x, v = p.y - c.y, end = u < 0.5 ? 0.12 : 0.88; return v < 0.62 ? [at(end, Math.max(v, 0.3)), at(end, BENCH.front)] : []; };
  return BENCH.seats.map((u) => ({ id: `B${c.x},${c.y}`, front: at(u, BENCH.front), hip: at(u, BENCH.hip), yaw: Math.PI / 2, h: BENCH.h, lie: { hip: at(...BENCH.lie), yaw: 0 }, way }));
}
/** The stools of the café terrace on cell `c`, yours first. */
export const terraceSeats = (c: Pos): Seat[] => terraceAt(c.x, c.y).stools.map(({ u, w, yaw }) => {
  const hip = { x: c.x + u, y: c.y + w };
  return { id: `C${c.x},${c.y}`, hip, front: { x: hip.x + Math.cos(yaw) * TERRACE.front, y: hip.y + Math.sin(yaw) * TERRACE.front }, yaw, h: TERRACE.h };
});
/** What you sit on at a piece of the room at cell `c`. */
export function pieceSeat(g: Grid, c: Pos, id: PieceId): Seat | null {
  const f = doorFacing(g.rows, c.x, c.y), q = f && sitOf(id, f, c.x, c.y);
  return q ? { id: `${id}${c.x},${c.y}`, ...q } : null;
}
/** Your bed in the shelter at cell `c`: you sit down on its foot and lie back, head on the pillow. */
export function bedSeat(c: Pos): Seat {
  const y = c.y + yourBed(c.x), x = (u: number): Pos => ({ x: c.x + u, y });
  return { id: `z${c.x},${c.y}`, front: x(BED.foot + 0.12), hip: x(BED.foot - 0.05), yaw: 0, h: BED.h, lie: { hip: x(BED.pillow + 0.27), yaw: 0 } };
}
/** The mattress in the den on roof cell `c`: you sit down on its edge and lie back, head by the hut. */
export const denSeat = (c: Pos): Seat => {
  const at = ([u, w]: readonly [number, number]): Pos => ({ x: c.x + u, y: c.y + w });
  return { id: `D${c.x},${c.y}`, front: at(DEN.front), hip: at(DEN.hip), yaw: Math.PI / 2, h: DEN.h, lie: { hip: at(DEN.hip), yaw: 0 } };
};
/** The sofa bed of the home at cell `c` (dollhouse/rooms.ts `home`), and the way to it from the door (`homeWay`). */
export const HOME_BED = (c: Pos, way: Pos[]): Seat => ({ id: `home${c.x},${c.y}`, front: { x: c.x + 0.62, y: c.y + 0.84 }, hip: { x: c.x + 0.62, y: c.y + 0.61 }, yaw: Math.PI / 2, h: 0.135, lie: { hip: { x: c.x + 0.68, y: c.y + 0.57 }, yaw: 0 }, way: () => way });
/** In at the door of the home at cell `c`: from the doorstep, or, where a wall stands between, from just inside it; then round the sofa. */
export function homeWay(c: Pos, door: Pos): { from: Pos; way: Pos[] } {
  const u = door.x - c.x - 0.5, v = door.y - c.y - 0.5, at = (a: number, b: number): Pos => ({ x: c.x + a, y: c.y + b });
  if (Math.abs(u) > Math.abs(v)) return u > 0 ? { from: door, way: [at(1.04, 0.86)] } : { from: at(0.17, 0.84), way: [at(0.3, 0.86)] };
  return v > 0 ? { from: door, way: [at(0.96, 0.94)] } : { from: at(0.93, 0.14), way: [at(0.98, 0.45), at(1, 0.8)] };
}
/** The dumpster of the cell `bin` (tiles) is in, from where you stand by it. */
function binSeat(bin: Pos, at: Pos): Seat {
  const c = cellOf(bin), [x0, y0, x1, y1] = BIN_FOOT, front = cell(at), hip = { x: c.x + (x0 + x1) / 2, y: c.y + (y0 + y1) / 2 };
  return { id: `b${c.x},${c.y}`, front, hip, yaw: Math.atan2(hip.y - front.y, hip.x - front.x), h: 0, bin: true };
}

// ---------- who wants one ----------
/** The seat you walked up to: the one you stand before (`at`, tiles). */
const seatBy = (seats: Seat[], at: Pos): Seat => seats.reduce((a, q) => (dist(tile(q.front), at) < dist(tile(a.front), at) - 0.01 ? q : a));
/** What you are about to sit or lie down on, or do already. */
export function yourRest(s: SimState): Rest | null {
  const r = s.runner, a = r.current?.action, spot = a?.kind === 'spot' ? a : null;
  if (onRoof(s) && !s.travel && (spot?.spot === 'den' || (!a && r.sleep))) {
    const n = roofs(s).dens.reduce<{ cell: Pos; at: Pos } | null>((q, m) => (q && dist(q.at, r.pos) <= dist(m.at, r.pos) ? q : m), null);
    return n && { seat: denSeat(n.cell), lie: true };
  }
  if (s.travel || s.stay || onRoof(s)) return !a && !r.sleep && !r.idle && !r.hiding && s.scout ? { seat: null, lie: false } : null;
  const g = grid(s), room = roomIn(s), bed = shelterBed(s) ?? (spot?.verb === 'bed' ? room : null);
  if (bed) return { seat: bedSeat(bed), lie: true };
  const bin = r.hiding ? r.bin : spot?.verb === 'hide' && g.cellAt(spot.at) === 'b' ? spot.at : null;
  if (bin) return { seat: binSeat(bin, r.pos), lie: false };
  if (r.hiding) return null;
  const napping = !a && r.sleep?.until !== undefined, verb = spot ? spot.verb : a ? null : r.sleep ? (napping ? 'nap' : r.sleep.quality === 'rough' ? 'sleep' : null) : r.idle?.verb;
  const act = verb === 'act' ? (spot ? spot.act : r.idle?.act) : null, sits = verb === 'sit' || act === 'sit', lies = verb === 'sleep' || verb === 'relax', bench = benchAt(g, r.pos), by = spot?.at ?? r.idle?.at ?? r.pos;
  if (bench && (sits || verb === 'sleep')) return { seat: seatBy(benchSeats(bench), by), lie: verb === 'sleep' };
  if (room && (sits || verb === 'watch' || verb === 'crowd' || verb === 'nap')) {
    const k = kindAt(district(s), room), id = (spot ? spot.piece : r.idle?.piece) ?? (k && verb ? pieceFor(k, verb) : null), seat = id && PIECES[id].sit ? pieceSeat(g, room, id) : null;
    return seat && { seat, lie: false };
  }
  if ((sits || act === 'cup') && placeAt(g, r.pos) === 'cafe') { const seats = terraceNear(g, r.pos); return seats ? { seat: seatBy(seats, by), lie: false } : null; }
  return (sits && placeAt(g, r.pos) === 'park') || lies || (!a && !r.sleep && !r.idle && s.scout) ? { seat: null, lie: lies } : null;
}
const terraceNear = (g: Grid, p: Pos): Seat[] | null => (g.cellAt(p) === 'C' ? terraceSeats(cellOf(p)) : null);
/** Which way you look on a laundromat's bench: into the room, its back is to the wall. Null: you are not on one. */
export function benchFace(s: SimState): 1 | -1 | null {
  const r = s.runner, c = r.sleep?.until !== undefined || (r.idle?.verb === 'sit' && r.idle.piece === 'bench') ? roomIn(s) : null;
  const f = c && kindAt(district(s), c) === 'laundromat' ? doorFacing(grid(s).rows, c.x, c.y) : null;
  return f && (f[0] ? -1 : 1);
}
/** Where a city person sits, on the bench, at the terrace or on the grass; null: it is taken, or they don't, so they stand. Lying down you take all of a bench. */
export function npcSeat(s: SimState, id: number): Rest | null {
  const n = s.npcs[id], part = npcPart(s, n);
  if (part?.act !== 'sit' && part?.act !== 'cup') return null;
  const g = grid(s), c = cellOf(n.pos), bench = benchAt(g, n.pos), seats = bench ? benchSeats(bench) : part.act === 'cup' ? terraceNear(g, n.pos) : null;
  if (!seats) return part.act === 'sit' ? { seat: null, lie: false } : null;
  const you = yourRest(s), mine = !!you?.seat && you.seat.id === seats[0].id;
  if (mine && you!.lie) return null;
  let before = 0;
  for (const m of s.npcs) if (m.id < id && eq(cellOf(m.pos), c) && npcPart(s, m)?.act === part.act) before++;
  // They leave you the first place for as long as there is another, and whichever one you took.
  const yours = (q: Seat) => mine && eq(q.hip, you!.seat!.hip), free = [...seats.slice(1), seats[0]].filter((q) => !yours(q));
  return free[before] ? { seat: free[before], lie: false } : null;
}

// ---------- getting there and back ----------
/** Along what is left of the way, `len` tiles. */
function go(w: Way, len: number) {
  while (w.route.length) {
    const to = w.route[0], l = dist(w.pos, to);
    if (l > len) { w.pos = { x: w.pos.x + ((to.x - w.pos.x) * len) / l, y: w.pos.y + ((to.y - w.pos.y) * len) / l }; return; }
    w.pos = { ...to }; len -= l; w.route.shift();
  }
}
const wayTo = (q: Seat, from: Pos): Pos[] => [...(q.way?.(cell(from)) ?? []).map(tile), tile(q.front)];
/** `key` is on `seat` already, without the walk: how a night begins that was going on before this was drawn. */
export function settle(key: string, seat: Seat, at: Pos) { WAYS.set(key, { seat, lie: true, pos: tile(seat.front), route: [], back: false, k: 0, was: { ...at }, v: 0, dt: 0 }); }

/** Advance `key` by `dt` real ms towards what they want to sit or lie on (null: nothing), or back to where the sim has them (`at`, tiles).
 *  They get up before they go, in a `hurry` only just. Null: they are where the sim has them. */
export function seatStep(key: string, want: Rest | null, at: Pos, dt: number, hurry: boolean): SeatView | null {
  let w = WAYS.get(key);
  if (w && dist(w.was, at) > ELSEWHERE) { WAYS.delete(key); w = undefined; }
  if (!w && !want) return null;
  if (!w) WAYS.set(key, (w = { seat: want!.seat, lie: want!.lie, pos: { ...at }, route: want!.seat ? wayTo(want!.seat, at) : [], back: false, k: 0, was: { ...at }, v: 0, dt }));
  w.v += ((dt > 0 ? (dist(w.was, at) * 1000) / dt : 0) - w.v) * Math.min(1, dt / 120); w.was = { ...at }; w.dt = dt;
  const down = w.k > UP, moved = want && (!same(w.seat, want.seat) || (!!w.seat && !!want.seat && (!eq(w.seat.hip, want.seat.hip) || dist(w.seat.front, want.seat.front) > 0.05)));
  if (want && (!down || same(w.seat, want.seat))) w.lie = want.lie;
  if (want && moved && !down) { w.seat = want.seat; w.route = want.seat ? wayTo(want.seat, w.pos) : [{ ...at }]; w.back = false; }
  else if (want && w.back && same(w.seat, want.seat)) { w.back = false; w.route = w.seat && !down ? wayTo(w.seat, w.pos) : []; }
  if (want && same(w.seat, want.seat)) go(w, (WALK * dt) / 1000);
  else {
    if (!w.back) { w.back = true; w.route = (w.seat?.way?.(cell(at)) ?? []).map(tile).reverse(); }
    if (dist(w.route[w.route.length - 1] ?? w.pos, at) > 0.5) w.route.push({ ...at });
    if (w.k <= (hurry ? BOLT : UP)) go(w, (Math.max(hurry ? DASH : WALK, w.v * CATCH) * dt) / 1000);
    if (!w.route.length && w.k <= UP && dist(w.pos, at) <= 0.6) { WAYS.delete(key); return null; }
  }
  const still = w.back ? w.k > (hurry ? BOLT : UP) : !w.route.length, there = !w.route.length || (w.route.length === 1 && dist(w.pos, w.route[0]) < 1);
  return { stand: w.pos, ready: !!want && !w.back && !w.route.length, still, seat: w.seat, lie: w.lie, yaw: w.seat && (w.back ? down : there) ? w.seat.yaw : undefined };
}

/** Down onto the seat or up from it takes at least this long (ms), whatever the pose does: running off cuts it short. */
const SLIDE = 220;
const eased = (w: Way | undefined, k: number) => { if (w) { const m = w.dt / SLIDE; k = Math.max(w.k - m, Math.min(w.k + m, k)); w.k = k > 0.001 ? k : 0; } return k; };
/** How far over the edge and into the dumpster you are (0 beside it, 1 in it) while you climb in or out. */
function inBin(ps: PoseState | null | undefined): number {
  const u = ps?.u ?? 0;
  switch (ps?.clip?.name) {
    case 'hide': return 0.45 * ease(0, (u - 0.5) / 0.5);
    case 'hideIn': return 0.45 + 0.55 * ease(0, u / 0.4);
    case 'hidden': return 1;
    case 'emerge': return 1 - ease(0, (u - 0.4) / 0.34);
    default: return 0;
  }
}
/** Where the hips are (cells), which way they face and what they rest on, from the pose they are in: they go down onto the seat as they
 *  bend, and turn along it as they lie back. `cc`: where they stand. `ps`: what plays, for climbing into a dumpster. */
export function onSeat(key: string, P: Float32Array | null | undefined, cc: Pos, view: SeatView | null, ps?: PoseState | null): { x: number; y: number; yaw?: number; perch?: Perch } | null {
  const w = WAYS.get(key), seat = view?.seat ?? null;
  if (seat?.bin) {
    const k = eased(w, inBin(ps));
    return k > 0.001 ? { x: cc.x + (seat.hip.x - cc.x) * k, y: cc.y + (seat.hip.y - cc.y) * k, yaw: ps?.clip?.name === 'emerge' ? seat.yaw + Math.PI : seat.yaw } : null;
  }
  const lie = P ? P[LIE] : 0, bent = P ? Math.min(1, P[DROP] / SIT_DROP) * P[WL] : 0, k = eased(w, seat ? bent : Math.min(1, bent + lie * 1.3));
  if (!view || !P) return null;
  // On the ground too the hips go down first and the body lies back about them, so you can sit up and lie down again.
  if (!seat) return k > 0.001 ? { ...cc, perch: { h: 0, k, lie } } : null;
  if (k <= 0.001) return null;
  const on = seat.lie, l = on ? lie : 0, hx = seat.hip.x + ((on?.hip.x ?? 0) - seat.hip.x) * l, hy = seat.hip.y + ((on?.hip.y ?? 0) - seat.hip.y) * l;
  return { x: cc.x + (hx - cc.x) * k, y: cc.y + (hy - cc.y) * k, yaw: seat.yaw + ((on?.yaw ?? 0) - seat.yaw) * l, perch: { h: seat.h, k, lie: l } };
}
