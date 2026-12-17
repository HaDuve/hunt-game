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
export const SCALE = 8;
export type Pos = { x: number; y: number };
export type Cell = '#' | '.' | 'P' | 'F' | 'B' | 'b' | 'H' | 'C' | 'O' | 'W' | 'S' | 'V' | 'G' | 'f' | 'd' | 'i' | 'T' | 'N' | 'K' | 'c' | 'l' | 'y' | 'z';
/** Indoor room floors, one letter per kind of place. */
export const INDOOR = new Set<Cell>(['i', 'c', 'l', 'y', 'z']);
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
/** Cells you can't walk through. */
export const SOLID = new Set<Cell>(['#', 'f']);
/** Cells that block sight (doors only when you're not standing in them). */
export const OPAQUE = new Set<Cell>(['#', 'f', 'd']);

export const centre = (c: Pos): Pos => ({ x: c.x * SCALE + SCALE / 2, y: c.y * SCALE + SCALE / 2 });
export const cellOf = (p: Pos): Pos => ({ x: Math.floor(p.x / SCALE), y: Math.floor(p.y / SCALE) });
export const eq = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
export const dist = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.y - b.y);
export const VIEW = 40;

/** Eight directions with their step cost (×10): straight 10, diagonal 14 (≈ 10√2). */
const DIRS8 = [
  { x: 0, y: -1, c: 10 }, { x: 1, y: 0, c: 10 }, { x: 0, y: 1, c: 10 }, { x: -1, y: 0, c: 10 },
  { x: 1, y: -1, c: 14 }, { x: 1, y: 1, c: 14 }, { x: -1, y: 1, c: 14 }, { x: -1, y: -1, c: 14 },
];
/** How far one step between neighbouring tiles goes: 1 straight, √2 diagonal. */
export const stepLength = (a: Pos, b: Pos) => (a.x !== b.x && a.y !== b.y ? Math.SQRT2 : 1);

/** Binary min-heap of (key, priority); equal priorities pop lowest key first, the same on every engine.
 *  Allocation-free (playtest feedback: path searches made garbage-collection hitches on phones): `pop` leaves the
 *  popped entry in `topK`/`topP`, and `clear` reuses the storage for the next search. */
class Heap {
  private k: number[] = [];
  private p: number[] = [];
  private n = 0;
  topK = 0;
  topP = 0;
  get size() { return this.n; }
  clear() { this.n = 0; }
  private less(i: number, j: number) { return this.p[i] < this.p[j] || (this.p[i] === this.p[j] && this.k[i] < this.k[j]); }
  private swap(i: number, j: number) { const k = this.k[i], p = this.p[i]; this.k[i] = this.k[j]; this.p[i] = this.p[j]; this.k[j] = k; this.p[j] = p; }
  push(key: number, pri: number) {
    this.k[this.n] = key; this.p[this.n] = pri; this.n++;
    for (let i = this.n - 1; i > 0;) { const up = (i - 1) >> 1; if (!this.less(i, up)) break; this.swap(i, up); i = up; }
  }
  pop() {
    this.topK = this.k[0]; this.topP = this.p[0];
    this.n--;
    if (this.n) {
      this.k[0] = this.k[this.n]; this.p[0] = this.p[this.n];
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < this.n && this.less(l, m)) m = l;
        if (r < this.n && this.less(r, m)) m = r;
        if (m === i) break;
        this.swap(i, m); i = m;
      }
    }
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
  /** Path search scratch, reused: g (distance to the goal) is valid where stamp equals the search's number. */
  private gs: Int32Array;
  private stamp: Uint32Array;
  private search = 0;
  private heap = new Heap();

  constructor(readonly rows: string[]) {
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
        this.solid[y * this.W + x] = SOLID.has(c) ? 1 : 0;
        this.opaque[y * this.W + x] = c === 'd' ? 2 : OPAQUE.has(c) ? 1 : 0;
      }
    // Rooms have walls (decision 137): one tile thick along every side of the room and its door cell except the door's
    // face, so you go in and out only where the door is drawn, and nobody sees in through the back.
    for (let cy = 0; cy < this.CH; cy++)
      for (let cx = 0; cx < this.CW; cx++) {
        const open = openSides(rows, cx, cy);
        if (open === 15) continue;
        const x0 = cx * SCALE, y0 = cy * SCALE, e = SCALE - 1;
        for (let i = 0; i < SCALE; i++) {
          const wall = (fx: number, fy: number) => { const k = (y0 + fy) * this.W + x0 + fx; this.solid[k] = 1; this.opaque[k] = 1; };
          if (!(open & 1)) wall(i, 0);
          if (!(open & 2)) wall(e, i);
          if (!(open & 4)) wall(i, e);
          if (!(open & 8)) wall(0, i);
        }
      }
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (this.walkable({ x, y })) this.FLOOR.push({ x, y });
  }

  key = (p: Pos) => p.y * this.W + p.x;
  fromKey = (k: number): Pos => ({ x: k % this.W, y: Math.floor(k / this.W) });
  inBounds = (p: Pos) => p.x >= 0 && p.y >= 0 && p.x < this.W && p.y < this.H;
  cellAt = (p: Pos): Cell => (this.inBounds(p) ? (this.rows[Math.floor(p.y / SCALE)][Math.floor(p.x / SCALE)] as Cell) : '#');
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
    if (eq(from, to) || !this.walkable(to)) return [];
    // Off-grid (fractional) ends can't index the tables: the plain search handles them.
    if (!Number.isInteger(from.x) || !Number.isInteger(from.y) || !Number.isInteger(to.x) || !Number.isInteger(to.y)) return this.pathPlain(from, to);
    // A* from the goal back to the start, so g is each tile's exact distance to the goal.
    // Integer costs (10 straight, 14 diagonal) keep equal paths exactly equal on every JS engine.
    // Same search as pathPlain, on typed arrays and without allocating (phones hitched on the garbage).
    const W = this.W, H = this.H, fx = from.x, fy = from.y, start = fy * W + fx, goal = to.y * W + to.x;
    const solid = this.solid, gs = this.gs, stamp = this.stamp;
    if (++this.search > 0xfffffff0) { this.search = 1; stamp.fill(0); }
    const id = this.search;
    const h = (k: number) => { const dx = Math.abs(k % W - fx), dy = Math.abs(((k / W) | 0) - fy); return 10 * Math.max(dx, dy) + 4 * Math.min(dx, dy); };
    // A tile you can step onto from (x, y): in bounds, not solid, and no corner cut on a diagonal.
    const step = (x: number, y: number, nx: number, ny: number) =>
      nx >= 0 && ny >= 0 && nx < W && ny < H && !solid[ny * W + nx] && (x === nx || y === ny || (!solid[y * W + nx] && !solid[ny * W + x]));
    gs[goal] = 0; stamp[goal] = id;
    const heap = this.heap;
    heap.clear();
    heap.push(goal, h(goal));
    let best = Infinity;
    while (heap.size) {
      heap.pop();
      const k = heap.topK, f = heap.topP;
      if (f > best) break; // every tile on any shortest path has f <= best: all of them now have exact g
      const gk = gs[k];
      if (f > gk + h(k)) continue; // stale entry
      if (k === start) { best = gk; continue; }
      const x = k % W, y = (k / W) | 0;
      for (let i = 0; i < 8; i++) {
        const d = DIRS8[i], nx = x + d.x, ny = y + d.y;
        if (!step(x, y, nx, ny)) continue;
        const nk = ny * W + nx, ng = gk + d.c;
        if (stamp[nk] === id && gs[nk] <= ng) continue;
        gs[nk] = ng; stamp[nk] = id;
        heap.push(nk, ng + h(nk));
      }
    }
    if (best === Infinity) return [];
    // Walk forward along shortest steps, choosing the one nearest the straight line.
    const lx = to.x - fx, ly = to.y - fy, len = Math.hypot(lx, ly);
    const out: Pos[] = [];
    let cx = fx, cy = fy, gc = best;
    while (!(cx === to.x && cy === to.y)) {
      let px = 0, py = 0, found = false, pickOff = Infinity, pickC = 0;
      for (let i = 0; i < 8; i++) {
        const d = DIRS8[i], nx = cx + d.x, ny = cy + d.y;
        if (!step(cx, cy, nx, ny)) continue;
        const nk = ny * W + nx;
        if (stamp[nk] !== id || gs[nk] + d.c !== gc) continue;
        const o = Math.abs((nx - fx) * ly - (ny - fy) * lx) / len;
        if (o < pickOff - 1e-9) { px = nx; py = ny; found = true; pickOff = o; pickC = d.c; }
      }
      if (!found) return []; // cannot happen with exact g; guards against a loop
      out.push({ x: px, y: py });
      cx = px; cy = py; gc -= pickC;
    }
    return out;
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
        const nk = this.key(n), ng = gk + d.c;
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
        const gn = g.get(this.key(n));
        if (gn === undefined || gn + d.c !== gc || !this.canStep(cur, n)) continue;
        const o = off(n);
        if (o < pickOff - 1e-9) { pick = n; pickOff = o; pickC = d.c; }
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

  /** Tiles visible from p within VIEW (cached per tile). A bitmap around p rather than a Set of thousands of keys:
   *  same answers from `has`, a fraction of the work and memory (phones hitched each time you stepped onto a new tile). */
  fov(p0: Pos): Fov {
    const px = Math.round(p0.x), py = Math.round(p0.y), pk = py * this.W + px;
    const hit = this.fovCache.get(pk);
    if (hit) return hit;
    const out = new Fov(this.W, px, py);
    for (let y = py - VIEW; y <= py + VIEW; y++)
      for (let x = px - VIEW; x <= px + VIEW; x++)
        if (x >= 0 && y >= 0 && x < this.W && y < this.H && (x - px) ** 2 + (y - py) ** 2 <= VIEW * VIEW && this.los(px, py, x, y)) out.add(x, y);
    if (this.fovCache.size > 400) this.fovCache.clear();
    this.fovCache.set(pk, out);
    return out;
  }
}

/** The tiles visible from one tile: `has(key)` like the Set it replaces, with keys from Grid.key. */
export class Fov {
  private bits = new Uint8Array((2 * VIEW + 1) * (2 * VIEW + 1));
  constructor(private readonly W: number, private readonly px: number, private readonly py: number) {}
  add(x: number, y: number) { this.bits[(y - this.py + VIEW) * (2 * VIEW + 1) + (x - this.px + VIEW)] = 1; }
  has(k: number | string): boolean {
    if (typeof k !== 'number' || !Number.isInteger(k) || k < 0) return false;
    const dx = (k % this.W) - this.px, dy = Math.floor(k / this.W) - this.py;
    return dx >= -VIEW && dx <= VIEW && dy >= -VIEW && dy <= VIEW && this.bits[(dy + VIEW) * (2 * VIEW + 1) + dx + VIEW] === 1;
  }
}
