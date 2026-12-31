// City geometry for the survival PoC. Pure data + geometry, no DOM.
// Each district is a grid of coarse cells, scaled SCALE× per side into a fine walkable grid.
// Legend:
//   # building (blocks movement and sight)   . street / sidewalk
//   P park grass (sleep spot)                F fountain (drink)
//   B bench (sleep spot)                     b bin (search for scraps)
//   H home (NPCs sleep here)                 C café (NPCs eat here)
//   O office (NPCs work here)                W warehouse floor (dock workers)
//   S subway entrance (fare-dodge)           V delivery van bay (stow away)
//   G district gate (walk to the neighbour)    f fence (blocks sight and walking; hop over)
//   d door / garden gate (blocks sight; you walk through)   i indoor floor (walls keep eyes out)
//   T phone booth   N notice board   K clothes donation bin
//   indoor rooms (walls keep eyes out): i corner shop, c café, l laundromat, y library, z night shelter
//   the hunters' HQ (hq.ts): h hall, o operator's room, a archive, j cells, u canteen, e a way in
import { cellFootprint } from './props';
import type { PlaceKind } from './places';
export const SCALE = 8;
export type Pos = { x: number; y: number };
export type Cell = '#' | '.' | 'P' | 'F' | 'B' | 'b' | 'H' | 'C' | 'O' | 'W' | 'S' | 'V' | 'G' | 'f' | 'd' | 'i' | 'T' | 'N' | 'K' | 'c' | 'l' | 'y' | 'z'
  | 'h' | 'o' | 'a' | 'j' | 'u' | 'e';
/** Indoor room floors, one letter per kind of place. */
export const INDOOR = new Set<Cell>(['i', 'c', 'l', 'y', 'z']);
/** The hunters' HQ (hq.ts): one building of several rooms round a hall. Not a place like the others: nobody works, eats or
 *  sleeps here but hunters. */
export const HQ = new Set<Cell>(['h', 'o', 'a', 'j', 'u', 'e']);
/** Under a roof with walls round it: a room of any kind, or the hunters' HQ. */
export const inside = (c: string | undefined) => INDOOR.has(c as Cell) || HQ.has(c as Cell);
/** The hall and the ways in: one open space. The rooms round it have a doorway each. */
const HALL = new Set<Cell>(['h', 'e']);
/** How wide a doorway in the HQ is: these tiles of a room's side (of SCALE). */
export const HQ_GAP = [3, 4, 5] as const;
/** What a side (N, E, S, W) of an HQ cell is: `open`, a `gap` (a wall with a doorway in it), a `wall`, `none` (the room next to it
 *  draws the wall), or the `door` to the street. */
export type HqSide = 'open' | 'gap' | 'wall' | 'none' | 'door';
export function hqSides(rows: readonly string[], x: number, y: number): HqSide[] | null {
  const c = rows[y]?.[x] as Cell;
  if (!HQ.has(c)) return null;
  const at = (o: readonly [number, number]) => rows[y + o[1]]?.[x + o[0]] as Cell;
  return N4.map((o, i) => {
    const n = at(o), across = at([-o[0], -o[1]]);
    if (!HQ.has(n)) return c === 'e' && across === 'h' ? 'door' : 'wall';
    if (HALL.has(c)) return HALL.has(n) ? 'open' : 'none';
    // Between two rooms the one to the west or north has the wall.
    return HALL.has(n) ? 'gap' : i === 1 || i === 2 ? 'wall' : 'none';
  });
}
/** The indoor room a door opens into, or the room itself ('' if neither). */
export function roomAt(rows: string[], x: number, y: number): Cell | '' {
  const c = rows[y]?.[x] as Cell | undefined;
  if (!c) return '';
  if (INDOOR.has(c)) return c;
  if (c !== 'd') return '';
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = rows[y + dy]?.[x + dx] as Cell | undefined; if (n && INDOOR.has(n)) return n; }
  return '';
}
/** Steps to the four neighbours, in the order N, E, S, W. */
const N4: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** The room a door cell belongs to, as its offset from the door; null for a garden gate. */
function doorRoom(rows: string[], x: number, y: number): [number, number] | null {
  if (rows[y]?.[x] !== 'd') return null;
  for (const o of N4) { const n = rows[y + o[1]]?.[x + o[0]] as Cell | undefined; if (n && INDOOR.has(n)) return o; }
  return null;
}
/** Which way a room's door faces (decision 137): the side of the door cell away from the room, as a step [dx, dy].
 *  Given a room cell or its door cell; null for anything else. You go in and out only through that face. */
export function doorFacing(rows: string[], x: number, y: number): [number, number] | null {
  const c = rows[y]?.[x] as Cell | undefined;
  if (c && INDOOR.has(c)) { const d = roomDoorCell(rows, x, y); return d ? doorFacing(rows, d.x, d.y) : null; }
  const r = doorRoom(rows, x, y);
  return r ? [-r[0], -r[1]] : null;
}
/** The door cell of an indoor room cell, or null. */
export function roomDoorCell(rows: string[], x: number, y: number): Pos | null {
  for (const [dx, dy] of N4) if (rows[y + dy]?.[x + dx] === 'd') { const r = doorRoom(rows, x + dx, y + dy); if (r && r[0] === -dx && r[1] === -dy) return { x: x + dx, y: y + dy }; }
  return null;
}
/** The other half of a room building: a room's door cell, or the room behind a door. Null for anything else. */
export function otherHalf(rows: string[], x: number, y: number): Pos | null {
  const r = doorRoom(rows, x, y);
  return r ? { x: x + r[0], y: y + r[1] } : roomDoorCell(rows, x, y);
}
/** The open sides of a room building's cell (decision 137), as a bitmask of N=1, E=2, S=4, W=8: a room only toward
 *  its door, a door toward its room and the way it faces. 15 (no walls) for any other cell. */
export function openSides(rows: string[], x: number, y: number): number {
  const c = rows[y]?.[x] as Cell | undefined;
  if (!c) return 15;
  const bit = (o: [number, number]) => 1 << N4.findIndex((n) => n[0] === o[0] && n[1] === o[1]);
  if (INDOOR.has(c)) { const d = roomDoorCell(rows, x, y); return d ? bit([d.x - x, d.y - y]) : 0; }
  const r = doorRoom(rows, x, y);
  return r ? bit(r) | bit([-r[0], -r[1]]) : 15;
}
/** Cells you can't walk through or land in: buildings, and fences (you hop them). */
export const SOLID = new Set<Cell>(['#', 'f']);
/** Cells solid wall to wall. A fence is only solid along its drawn run (props.ts), so the rest of its cell is ground. */
const FILLED = new Set<Cell>(['#']);
/** Cells that block sight (doors only when you're not standing in them; fences only along their run, see Grid). */
export const OPAQUE = new Set<Cell>(['#', 'f', 'd', 'e']);

export const centre = (c: Pos): Pos => ({ x: c.x * SCALE + SCALE / 2, y: c.y * SCALE + SCALE / 2 });
export const cellOf = (p: Pos): Pos => ({ x: Math.floor(p.x / SCALE), y: Math.floor(p.y / SCALE) });
export const eq = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
export const dist = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.y - b.y);
export const VIEW = 40;
/** How far a hunter sees, in tiles: half again as far as you see the street (decision 325; twice as far in 319). */
export const HUNTER_VIEW = VIEW * 1.5;
/** Sidewalks (owner QA, Dec 2026: traffic): the middle of a street, away from crossings, is the road. Walking a tile of it
 *  costs this much more (on 10 a step), so people keep to the sidewalks and cross at the crossings, and cars mostly
 *  meet them where people look before they cross. `half`: how far either side of the street's middle line the road runs
 *  (tiles); the rest of the cell is sidewalk. */
export const ROAD = { cost: 5, half: 2.5 };
/** Which way a cell's street runs, for `ROAD`: 1 north-south, 2 east-west, 0 not a street (or a crossing). */
export type RoadAxis = (cx: number, cy: number) => 0 | 1 | 2;

/** Eight directions with their step cost (×10): straight 10, diagonal 14 (≈ 10√2). */
export const DIRS8 = [
  { x: 0, y: -1, c: 10 }, { x: 1, y: 0, c: 10 }, { x: 0, y: 1, c: 10 }, { x: -1, y: 0, c: 10 },
  { x: 1, y: -1, c: 14 }, { x: 1, y: 1, c: 14 }, { x: -1, y: 1, c: 14 }, { x: -1, y: -1, c: 14 },
];
/** DIRS8 as flat tables for the hot loop. */
const DX = DIRS8.map((d) => d.x), DK = DIRS8.map((d) => d.y), DC = DIRS8.map((d) => d.c);
/** How far one step between neighbouring tiles goes: 1 straight, √2 diagonal. */
export const stepLength = (a: Pos, b: Pos) => (a.x !== b.x && a.y !== b.y ? Math.SQRT2 : 1);

/** Binary min-heap of (key, priority); equal priorities pop lowest key first, the same on every engine.
 *  Allocation-free (playtest feedback: path searches made garbage-collection hitches on phones): `pop` leaves the
 *  popped entry in `topK`/`topP`, and `clear` reuses the storage for the next search. */
class Heap {
  private k = new Float64Array(1024);
  private p = new Float64Array(1024);
  private n = 0;
  topK = 0;
  topP = 0;
  get size() { return this.n; }
  clear() { this.n = 0; }
  push(key: number, pri: number) {
    if (this.n === this.k.length) { const k = new Float64Array(this.n * 2), p = new Float64Array(this.n * 2); k.set(this.k); p.set(this.p); this.k = k; this.p = p; }
    const K = this.k, P = this.p;
    // Sift up with a hole instead of swaps; ties go to the lower key, the same on every engine.
    let i = this.n++;
    while (i > 0) {
      const up = (i - 1) >> 1, pu = P[up];
      if (pri > pu || (pri === pu && key >= K[up])) break;
      K[i] = K[up]; P[i] = pu; i = up;
    }
    K[i] = key; P[i] = pri;
  }
  pop() {
    const K = this.k, P = this.p;
    this.topK = K[0]; this.topP = P[0];
    const n = --this.n;
    if (!n) return;
    const key = K[n], pri = P[n];
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      if (l >= n) break;
      const r = l + 1;
      const m = r < n && (P[r] < P[l] || (P[r] === P[l] && K[r] < K[l])) ? r : l;
      if (pri < P[m] || (pri === P[m] && key <= K[m])) break;
      K[i] = K[m]; P[i] = P[m]; i = m;
    }
    K[i] = key; P[i] = pri;
  }
}

/** Fewest steps' cost between two tiles `dx`, `dy` apart on open ground: never more than the real path costs. */
const octile = (dx: number, dy: number) => { const x = Math.abs(dx), y = Math.abs(dy); return x > y ? 10 * x + 4 * y : 10 * y + 4 * x; };
/** The path search's queue: a ring of buckets, one per cost. Costs are small whole numbers and the search never goes back
 *  to a cheaper one, so both push and pop take constant time (a heap sifts). Reused, so it allocates only while growing. */
class BucketQueue {
  /** More buckets than one step can add to the cost: a diagonal, the road, and the estimate growing by a diagonal. */
  private static readonly RING = 64;
  private head = new Int32Array(BucketQueue.RING).fill(-1);
  private key = new Int32Array(4096);
  private next = new Int32Array(4096);
  private n = 0;
  private left = 0;
  /** The cost of the entry `pop` just returned. */
  f = 0;
  start(f: number) { this.head.fill(-1); this.n = 0; this.left = 0; this.f = f; }
  push(key: number, f: number) {
    if (this.n === this.key.length) { const k = new Int32Array(this.n * 2), x = new Int32Array(this.n * 2); k.set(this.key); x.set(this.next); this.key = k; this.next = x; }
    const b = f & (BucketQueue.RING - 1);
    this.key[this.n] = key; this.next[this.n] = this.head[b];
    this.head[b] = this.n++; this.left++;
  }
  /** The key with the lowest cost, or -1 when empty. */
  pop(): number {
    if (!this.left) return -1;
    while (this.head[this.f & (BucketQueue.RING - 1)] < 0) this.f++;
    const b = this.f & (BucketQueue.RING - 1), e = this.head[b];
    this.head[b] = this.next[e]; this.left--;
    return this.key[e];
  }
}

/** One district's walkable grid, with pathing, sight and field of view. */
export class Grid {
  readonly CW: number;
  readonly CH: number;
  readonly W: number;
  readonly H: number;
  readonly FLOOR: Pos[] = [];
  private fovCache = new Map<number, Fov>();
  /** Per fine tile (the rows never change): 1 where you can't walk; 0 clear, 1 opaque, 2 a door for sight. */
  private solid: Uint8Array;
  private opaque: Uint8Array;
  /** Summed-area table of tiles that can stop sight (opaque or door), (W+1)×(H+1): a box with none in it needs no ray. */
  private opaqueSum: Int32Array;
  /** Path search scratch, reused: g (distance to the goal) is valid where stamp equals the search's number. */
  private gs: Int32Array;
  private stamp: Uint32Array;
  private search = 0;
  private queue = new BucketQueue();
  /** Per fine tile, which connected piece of the district it belongs to (made at the first search). */
  private isles?: Int32Array;

  /** Per fine tile, the steps you may take from it: bit i set when DIRS8[i] is allowed (in bounds, not solid, no corner
   *  cut). Worked out once with the collision boxes, so a path search tests one bit per neighbour. */
  private steps: Uint8Array;
  /** Per fine tile, what stepping onto it costs on top of the step itself: the road's middle (see ROAD), else 0. */
  private extra: Uint8Array;

  /** `lamps`: the district's street lamp density (lamp posts are solid). `roads`: which cells are streets and which way
   *  they run, so their middles cost more to walk (ROAD); none for roof grids and tests. `places`: what each room is, by its
   *  cell, for the furniture of its kind. `blocked`: more tiles nobody can stand on (roofs.ts). */
  constructor(readonly rows: string[], lamps = 1, roads?: RoadAxis, readonly places?: ReadonlyMap<number, PlaceKind>, blocked: readonly Pos[] = []) {
    this.CW = rows[0].length;
    this.CH = rows.length;
    this.W = this.CW * SCALE;
    this.H = this.CH * SCALE;
    const n = this.W * this.H;
    this.solid = new Uint8Array(n); this.opaque = new Uint8Array(n);
    this.gs = new Int32Array(n); this.stamp = new Uint32Array(n);
    for (let y = 0; y < this.H; y++)
      for (let x = 0; x < this.W; x++) {
        const c = rows[Math.floor(y / SCALE)][Math.floor(x / SCALE)] as Cell;
        this.solid[y * this.W + x] = FILLED.has(c) ? 1 : 0;
        this.opaque[y * this.W + x] = c === 'd' || c === 'e' ? 2 : FILLED.has(c) ? 1 : 0;
      }
    // Rooms have walls (decision 137): one tile thick along every side of the room and its door cell except the door's
    // face, so you go in and out only where the door is drawn, and nobody sees in through the back.
    for (let cy = 0; cy < this.CH; cy++)
      for (let cx = 0; cx < this.CW; cx++) {
        const open = openSides(rows, cx, cy), hq = hqSides(rows, cx, cy);
        if (open === 15 && !hq) continue;
        const x0 = cx * SCALE, y0 = cy * SCALE, e = SCALE - 1;
        for (let i = 0; i < SCALE; i++) {
          const wall = (fx: number, fy: number) => { const k = (y0 + fy) * this.W + x0 + fx; this.solid[k] = 1; this.opaque[k] = 1; };
          if (hq) { hq.forEach((k, j) => { if (k === 'wall' || (k === 'gap' && !(HQ_GAP as readonly number[]).includes(i))) wall(j === 1 ? e : j === 3 ? 0 : i, j === 0 ? 0 : j === 2 ? e : i); }); continue; }
          if (!(open & 1)) wall(i, 0);
          if (!(open & 2)) wall(e, i);
          if (!(open & 4)) wall(i, e);
          if (!(open & 8)) wall(0, i);
        }
      }
    // What you see is what you get (owner, Dec 2026): everything drawn standing in a cell (benches, bins, fences, trees,
    // furniture…) is solid where it stands, from the same boxes the renderers draw (props.ts). A tile is solid when its
    // middle is under a box; a thing thinner than a tile still takes the tile under its middle. Only fences block sight
    // too, along their run, so beside a fence's run you see and are seen as anywhere else.
    for (let cy = 0; cy < this.CH; cy++)
      for (let cx = 0; cx < this.CW; cx++)
        cellFootprint(rows, cx, cy, lamps, (x0, y0, x1, y1, screen) => {
          const ox = cx * SCALE, oy = cy * SCALE, mark = (tx: number, ty: number) => {
            if (tx < 0 || ty < 0 || tx >= this.W || ty >= this.H) return;
            this.solid[ty * this.W + tx] = 1;
            if (screen) this.opaque[ty * this.W + tx] = 1;
          };
          // The tiles whose middles it covers; across a thing thinner than a tile, the row or column under its middle.
          const mx = Math.floor(((x0 + x1) / 2) * SCALE), my = Math.floor(((y0 + y1) / 2) * SCALE);
          let tx0 = Math.ceil(x0 * SCALE - 0.5), tx1 = Math.floor(x1 * SCALE - 0.5), ty0 = Math.ceil(y0 * SCALE - 0.5), ty1 = Math.floor(y1 * SCALE - 0.5);
          if (tx1 < tx0) tx0 = tx1 = mx;
          if (ty1 < ty0) ty0 = ty1 = my;
          mark(ox + mx, oy + my);
          for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) mark(ox + tx, oy + ty);
        }, places);
    for (const p of blocked) this.solid[p.y * this.W + p.x] = 1;
    const SW = this.W + 1;
    this.opaqueSum = new Int32Array(SW * (this.H + 1));
    for (let y = 0; y < this.H; y++)
      for (let x = 0; x < this.W; x++)
        this.opaqueSum[(y + 1) * SW + x + 1] = (this.opaque[y * this.W + x] ? 1 : 0) + this.opaqueSum[y * SW + x + 1] + this.opaqueSum[(y + 1) * SW + x] - this.opaqueSum[y * SW + x];
    this.steps = new Uint8Array(n);
    const W = this.W, H = this.H, solid = this.solid;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let m = 0;
        for (let i = 0; i < 8; i++) {
          const nx = x + DIRS8[i].x, ny = y + DIRS8[i].y;
          if (nx >= 0 && ny >= 0 && nx < W && ny < H && !solid[ny * W + nx] && (x === nx || y === ny || (!solid[y * W + nx] && !solid[ny * W + x]))) m |= 1 << i;
        }
        this.steps[y * W + x] = m;
      }
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (this.walkable({ x, y })) this.FLOOR.push({ x, y });
    this.extra = new Uint8Array(n);
    if (roads)
      for (let cy = 0; cy < this.CH; cy++)
        for (let cx = 0; cx < this.CW; cx++) {
          const ax = roads(cx, cy);
          if (!ax) continue;
          for (let i = 0; i < SCALE; i++) {
            if (Math.abs(i + 0.5 - SCALE / 2) >= ROAD.half) continue;
            for (let j = 0; j < SCALE; j++) this.extra[ax === 1 ? (cy * SCALE + j) * W + cx * SCALE + i : (cy * SCALE + i) * W + cx * SCALE + j] = ROAD.cost;
          }
        }
  }
  /** Whether tile p is the road's middle (ROAD): people keep off it but for crossing. */
  onRoad = (p: Pos) => this.inBounds(p) && this.extra[Math.floor(p.y) * this.W + Math.floor(p.x)] > 0;

  key = (p: Pos) => p.y * this.W + p.x;
  fromKey = (k: number): Pos => ({ x: k % this.W, y: Math.floor(k / this.W) });
  inBounds = (p: Pos) => p.x >= 0 && p.y >= 0 && p.x < this.W && p.y < this.H;
  cellAt = (p: Pos): Cell => (this.inBounds(p) ? (this.rows[Math.floor(p.y / SCALE)][Math.floor(p.x / SCALE)] as Cell) : '#');
  /** Whether a tile stops a beam or a glance: buildings, room walls, fence runs and doorways (tile, not cell, exact). */
  blocksSight = (p: Pos) => !this.inBounds(p) || this.opaque[Math.floor(p.y) * this.W + Math.floor(p.x)] !== 0;
  /** Not a building, fence or room wall (rooms have walls one tile thick, decision 137). */
  walkable = (p: Pos) => this.inBounds(p) && !this.solid[Math.floor(p.y) * this.W + Math.floor(p.x)];

  cells(t: Cell): Pos[] {
    const out: Pos[] = [];
    this.rows.forEach((row, y) => [...row].forEach((c, x) => c === t && out.push({ x, y })));
    return out;
  }
  /** Centres of every cell of a kind: the interaction spots. */
  spots = (t: Cell) => this.cells(t).map(centre);

  /** Shortest path (excluding `from`), walking in eight directions; [] if unreachable.
   *  A diagonal step costs √2 and may not cut a corner. When several paths are equally short,
   *  it takes the one that stays closest to the straight line from `from` to `to`, so a walker
   *  heads the way you pointed instead of zig-zagging along the grid. */
  path(from: Pos, to: Pos): Pos[] {
    // Somebody between two tiles (you, climbing out of a van): from or to the tile they are on. Searching for a spot off the grid never ends.
    if (!Number.isInteger(from.x) || !Number.isInteger(from.y) || !Number.isInteger(to.x) || !Number.isInteger(to.y)) return this.path({ x: Math.round(from.x), y: Math.round(from.y) }, { x: Math.round(to.x), y: Math.round(to.y) });
    if (eq(from, to) || !this.walkable(to)) return [];
    // A* from the goal back to the start, so g is each tile's exact distance to the goal.
    // Integer costs (10 straight, 14 diagonal) keep equal paths exactly equal on every JS engine.
    // Same search as pathPlain, on typed arrays and without allocating (phones hitched on the garbage).
    const W = this.W, fx = from.x, fy = from.y, start = fy * W + fx, goal = to.y * W + to.x;
    const steps = this.steps, gs = this.gs, stamp = this.stamp, ex = this.extra;
    // No way there (a walled-in yard): say so at once instead of searching the whole district first.
    const isle = this.isles ??= this.findIsles();
    if (isle[start] !== isle[goal]) return [];
    if (++this.search > 0xfffffff0) { this.search = 1; stamp.fill(0); }
    const id = this.search;
    // Every step is symmetric (a corner cut is a corner cut both ways), so the goal-side search may read the mask of the
    // tile it expands: bit i says DIRS8[i] is open from there.
    gs[goal] = 0; stamp[goal] = id;
    const queue = this.queue;
    queue.start(octile(goal % W - fx, to.y - fy));
    queue.push(goal, queue.f);
    let best = Infinity;
    for (let k = queue.pop(); k >= 0; k = queue.pop()) {
      const f = queue.f;
      if (f > best) break; // every tile on any shortest path has f <= best: all of them now have exact g
      const gk = gs[k], x = k % W, y = (k - x) / W;
      if (f > gk + octile(x - fx, y - fy)) continue; // stale entry
      if (k === start) { best = gk; continue; }
      const m = steps[k], ek = ex[k];
      for (let i = 0; i < 8; i++) {
        if (!(m & (1 << i))) continue;
        // The step from nk onto k: its length, and k's road cost.
        const nk = k + DK[i] * W + DX[i], ng = gk + DC[i] + ek;
        if (stamp[nk] === id && gs[nk] <= ng) continue;
        gs[nk] = ng; stamp[nk] = id;
        queue.push(nk, ng + octile(x + DX[i] - fx, y + DK[i] - fy));
      }
    }
    if (best === Infinity) return [];
    // Walk forward along shortest steps, choosing the one nearest the straight line.
    const lx = to.x - fx, ly = to.y - fy, len = Math.hypot(lx, ly);
    const out: Pos[] = [];
    let cx = fx, cy = fy, gc = best;
    while (!(cx === to.x && cy === to.y)) {
      let px = 0, py = 0, found = false, pickOff = Infinity, pickC = 0;
      const m = steps[cy * W + cx];
      for (let i = 0; i < 8; i++) {
        if (!(m & (1 << i))) continue;
        const d = DIRS8[i], nx = cx + d.x, ny = cy + d.y;
        const nk = ny * W + nx, c = d.c + ex[nk];
        if (stamp[nk] !== id || gs[nk] + c !== gc) continue;
        const o = Math.abs((nx - fx) * ly - (ny - fy) * lx) / len;
        if (o < pickOff - 1e-9) { px = nx; py = ny; found = true; pickOff = o; pickC = c; }
      }
      if (!found) return []; // cannot happen with exact g; guards against a loop
      out.push({ x: px, y: py });
      cx = px; cy = py; gc -= pickC;
    }
    return out;
  }
  /** Is there a way on foot from tile `a` to tile `b`? */
  joined(a: Pos, b: Pos): boolean { const isle = this.isles ??= this.findIsles(); return isle[this.key(a)] !== 0 && isle[this.key(a)] === isle[this.key(b)]; }
  /** Number the connected pieces of the district: two tiles have a path between them exactly when their numbers match. */
  private findIsles(): Int32Array {
    const W = this.W, isle = new Int32Array(this.steps.length), todo: number[] = [];
    let id = 0;
    for (let k0 = 0; k0 < isle.length; k0++) {
      if (isle[k0] || this.solid[k0]) continue;
      isle[k0] = ++id; todo.push(k0);
      while (todo.length) {
        const k = todo.pop()!, m = this.steps[k];
        for (let i = 0; i < 8; i++) {
          const nk = k + DK[i] * W + DX[i];
          if (m & (1 << i) && !isle[nk]) { isle[nk] = id; todo.push(nk); }
        }
      }
    }
    return isle;
  }
  /** The reference search (Map and object based): `path` must return exactly what this returns. */
  pathPlain(from: Pos, to: Pos): Pos[] {
    if (eq(from, to) || !this.walkable(to)) return [];
    const W = this.W, start = this.key(from), goal = this.key(to);
    const h = (k: number) => { const dx = Math.abs(k % W - from.x), dy = Math.abs(((k / W) | 0) - from.y); return 10 * Math.max(dx, dy) + 4 * Math.min(dx, dy); };
    const g = new Map<number, number>([[goal, 0]]);
    const heap = new Heap();
    heap.push(goal, h(goal));
    let best = Infinity;
    while (heap.size) {
      heap.pop();
      const k = heap.topK, f = heap.topP;
      if (f > best) break;
      const gk = g.get(k)!;
      if (f > gk + h(k)) continue;
      if (k === start) { best = gk; continue; }
      const x = k % W, y = (k / W) | 0;
      for (const d of DIRS8) {
        const n = { x: x + d.x, y: y + d.y };
        if (!this.canStep({ x, y }, n)) continue;
        const nk = this.key(n), ng = gk + d.c + this.extra[k];
        const old = g.get(nk);
        if (old !== undefined && old <= ng) continue;
        g.set(nk, ng);
        heap.push(nk, ng + h(nk));
      }
    }
    if (best === Infinity) return [];
    const lx = to.x - from.x, ly = to.y - from.y, len = Math.hypot(lx, ly);
    const off = (p: Pos) => Math.abs((p.x - from.x) * ly - (p.y - from.y) * lx) / len;
    const out: Pos[] = [];
    let cur = from, gc = best;
    while (!eq(cur, to)) {
      let pick: Pos | null = null, pickOff = Infinity, pickC = 0;
      for (const d of DIRS8) {
        const n = { x: cur.x + d.x, y: cur.y + d.y };
        const gn = g.get(this.key(n)), c = d.c + this.extra[this.key(n)];
        if (gn === undefined || gn + c !== gc || !this.canStep(cur, n)) continue;
        const o = off(n);
        if (o < pickOff - 1e-9) { pick = n; pickOff = o; pickC = c; }
      }
      if (!pick) return [];
      out.push(pick);
      cur = pick; gc -= pickC;
    }
    return out;
  }
  /** One step to a neighbouring tile: diagonals need both side tiles free (no corner cutting). */
  canStep(a: Pos, b: Pos): boolean {
    if (!this.walkable(b)) return false;
    if (a.x !== b.x && a.y !== b.y) return this.walkable({ x: b.x, y: a.y }) && this.walkable({ x: a.x, y: b.y });
    return true;
  }

  /** Nearest walkable tile to p. */
  nearestWalkable(p: Pos): Pos {
    const q = { x: Math.max(0, Math.min(this.W - 1, Math.round(p.x))), y: Math.max(0, Math.min(this.H - 1, Math.round(p.y))) };
    if (this.walkable(q)) return q;
    // Same answer as scanning every floor tile (the first one in FLOOR order at the smallest distance), without the
    // scan: rings around q find the nearest distance, then only tiles that close are compared the old way.
    const W = this.W, H = this.H, solid = this.solid;
    let bestSq = Infinity;
    for (let rad = 1; rad < W + H && rad <= Math.sqrt(bestSq) + 1; rad++)
      for (let y = q.y - rad; y <= q.y + rad; y++) {
        if (y < 0 || y >= H) continue;
        const edge = y === q.y - rad || y === q.y + rad;
        for (let x = q.x - rad; x <= q.x + rad; x += edge ? 1 : 2 * rad) {
          if (x < 0 || x >= W || solid[y * W + x]) continue;
          const d2 = (x - q.x) ** 2 + (y - q.y) ** 2;
          if (d2 < bestSq) bestSq = d2;
        }
      }
    if (bestSq === Infinity) return this.FLOOR[0];
    const R = Math.sqrt(bestSq) + 1;
    let best: Pos | null = null;
    for (let y = Math.max(0, Math.floor(q.y - R)); y <= Math.min(H - 1, Math.ceil(q.y + R)); y++)
      for (let x = Math.max(0, Math.floor(q.x - R)); x <= Math.min(W - 1, Math.ceil(q.x + R)); x++) {
        if (solid[y * W + x]) continue;
        const f = { x, y };
        if (!best || dist(f, q) < dist(best, q)) best = f;
      }
    return best!;
  }
  /** The reference: every floor tile compared. `nearestWalkable` must return exactly what this returns. */
  nearestWalkablePlain(p: Pos): Pos {
    const q = { x: Math.max(0, Math.min(this.W - 1, Math.round(p.x))), y: Math.max(0, Math.min(this.H - 1, Math.round(p.y))) };
    if (this.walkable(q)) return q;
    let best = this.FLOOR[0];
    for (const f of this.FLOOR) if (dist(f, q) < dist(best, q)) best = f;
    return best;
  }

  /** No building, fence or closed door strictly between a and b (Bresenham). */
  lineOfSight(a: Pos, b: Pos): boolean {
    return this.los(Math.round(a.x), Math.round(a.y), Math.round(b.x), Math.round(b.y));
  }
  /** lineOfSight between whole tiles, on the tile table (no allocation). */
  private los(x: number, y: number, bx: number, by: number): boolean {
    const W = this.W, H = this.H, opaque = this.opaque;
    // Standing in a doorway you can see both ways.
    const ca = Math.floor(x / SCALE) + Math.floor(y / SCALE) * 1000, cb = Math.floor(bx / SCALE) + Math.floor(by / SCALE) * 1000;
    const dx = Math.abs(bx - x), dy = -Math.abs(by - y);
    const sx = x < bx ? 1 : -1, sy = y < by ? 1 : -1;
    let err = dx + dy;
    while (!(x === bx && y === by)) {
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
      if (x === bx && y === by) break;
      const o = x >= 0 && y >= 0 && x < W && y < H ? opaque[y * W + x] : 1;
      if (o) {
        if (o === 1) return false;
        const cc = Math.floor(x / SCALE) + Math.floor(y / SCALE) * 1000;
        if (cc !== ca && cc !== cb) return false;
      }
    }
    return true;
  }

  /** Tiles visible from p within VIEW (cached per tile). Each tile's ray is walked the first time someone asks about it:
   *  the sim asks about a few people, not about all 5,000 tiles around you. */
  fov(p0: Pos): Fov {
    const px = Math.round(p0.x), py = Math.round(p0.y), pk = py * this.W + px;
    const hit = this.fovCache.get(pk);
    if (hit) return hit;
    const out = new Fov(this.W, px, py, (x, y) => this.sees(px, py, x, y));
    if (this.fovCache.size > 400) this.fovCache.clear();
    this.fovCache.set(pk, out);
    return out;
  }
  /** Is tile x, y within VIEW of px, py, in bounds and in plain sight? */
  private sees(px: number, py: number, x: number, y: number): boolean {
    const W = this.W, H = this.H;
    if (x < 0 || y < 0 || x >= W || y >= H || (x - px) ** 2 + (y - py) ** 2 > VIEW * VIEW) return false;
    // A Bresenham ray never leaves the box spanned by its two ends, so when that box holds no tile that can stop sight
    // the ray is clear without walking it (same answers as `fovPlain`, a fraction of the work in open streets).
    if (px >= 0 && py >= 0 && px < W && py < H) {
      const S = this.opaqueSum, SW = W + 1, x0 = Math.min(px, x), y0 = Math.min(py, y), x1 = Math.max(px, x), y1 = Math.max(py, y);
      if (S[(y1 + 1) * SW + x1 + 1] - S[y0 * SW + x1 + 1] - S[(y1 + 1) * SW + x0] + S[y0 * SW + x0] === 0) return true;
    }
    return this.los(px, py, x, y);
  }
  /** The reference: one ray per tile, uncached. `fov` must answer `has` exactly as this does. */
  fovPlain(p0: Pos): Fov {
    const px = Math.round(p0.x), py = Math.round(p0.y), out = new Fov(this.W, px, py);
    for (let y = py - VIEW; y <= py + VIEW; y++)
      for (let x = px - VIEW; x <= px + VIEW; x++)
        if (x >= 0 && y >= 0 && x < this.W && y < this.H && (x - px) ** 2 + (y - py) ** 2 <= VIEW * VIEW && this.los(px, py, x, y)) out.add(x, y);
    return out;
  }
}

/** The tiles visible from one tile: `has(key)` like the Set it replaces, with keys from Grid.key. With `look`, a tile is
 *  worked out the first time it's asked about; without, only tiles that were `add`ed are visible. */
export class Fov {
  /** Per tile around p: 0 not looked at yet, 1 visible, 2 not. */
  private bits = new Uint8Array((2 * VIEW + 1) * (2 * VIEW + 1));
  constructor(private readonly W: number, private readonly px: number, private readonly py: number, private readonly look?: (x: number, y: number) => boolean) {}
  add(x: number, y: number) { this.bits[(y - this.py + VIEW) * (2 * VIEW + 1) + (x - this.px + VIEW)] = 1; }
  has(k: number | string): boolean {
    if (typeof k !== 'number' || !Number.isInteger(k) || k < 0) return false;
    const x = k % this.W, y = Math.floor(k / this.W), dx = x - this.px, dy = y - this.py;
    if (dx < -VIEW || dx > VIEW || dy < -VIEW || dy > VIEW) return false;
    const i = (dy + VIEW) * (2 * VIEW + 1) + dx + VIEW;
    if (!this.bits[i] && this.look) this.bits[i] = this.look(x, y) ? 1 : 2;
    return this.bits[i] === 1;
  }
}
