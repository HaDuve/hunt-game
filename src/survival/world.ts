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
/** Cells you can't walk through. */
export const SOLID = new Set<Cell>(['#', 'f']);
/** Cells that block sight (doors only when you're not standing in them). */
export const OPAQUE = new Set<Cell>(['#', 'f', 'd']);

export const centre = (c: Pos): Pos => ({ x: c.x * SCALE + SCALE / 2, y: c.y * SCALE + SCALE / 2 });
export const cellOf = (p: Pos): Pos => ({ x: Math.floor(p.x / SCALE), y: Math.floor(p.y / SCALE) });
export const eq = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
export const dist = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.y - b.y);
export const VIEW = 40;

const DIRS = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

/** One district's walkable grid, with pathing, sight and field of view. */
export class Grid {
  readonly CW: number;
  readonly CH: number;
  readonly W: number;
  readonly H: number;
  readonly FLOOR: Pos[] = [];
  private fovCache = new Map<number, Set<number>>();

  constructor(readonly rows: string[]) {
    this.CW = rows[0].length;
    this.CH = rows.length;
    this.W = this.CW * SCALE;
    this.H = this.CH * SCALE;
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (this.walkable({ x, y })) this.FLOOR.push({ x, y });
  }

  key = (p: Pos) => p.y * this.W + p.x;
  fromKey = (k: number): Pos => ({ x: k % this.W, y: Math.floor(k / this.W) });
  inBounds = (p: Pos) => p.x >= 0 && p.y >= 0 && p.x < this.W && p.y < this.H;
  cellAt = (p: Pos): Cell => (this.inBounds(p) ? (this.rows[Math.floor(p.y / SCALE)][Math.floor(p.x / SCALE)] as Cell) : '#');
  walkable = (p: Pos) => !SOLID.has(this.cellAt(p));

  cells(t: Cell): Pos[] {
    const out: Pos[] = [];
    this.rows.forEach((row, y) => [...row].forEach((c, x) => c === t && out.push({ x, y })));
    return out;
  }
  /** Centres of every cell of a kind: the interaction spots. */
  spots = (t: Cell) => this.cells(t).map(centre);

  /** Shortest path (excluding `from`). [] if unreachable. */
  path(from: Pos, to: Pos): Pos[] {
    if (eq(from, to) || !this.walkable(to)) return [];
    const prev = new Map<number, number>([[this.key(from), -1]]);
    const q: Pos[] = [from];
    const goal = this.key(to);
    for (let i = 0; i < q.length; i++) {
      if (this.key(q[i]) === goal) break;
      for (const d of DIRS) {
        const n = { x: q[i].x + d.x, y: q[i].y + d.y };
        if (!this.walkable(n)) continue;
        const k = this.key(n);
        if (prev.has(k)) continue;
        prev.set(k, this.key(q[i]));
        q.push(n);
      }
    }
    if (!prev.has(goal)) return [];
    const out: Pos[] = [];
    for (let k = goal; k !== this.key(from); k = prev.get(k)!) out.push(this.fromKey(k));
    return out.reverse();
  }

  /** Nearest walkable tile to p. */
  nearestWalkable(p: Pos): Pos {
    const q = { x: Math.max(0, Math.min(this.W - 1, Math.round(p.x))), y: Math.max(0, Math.min(this.H - 1, Math.round(p.y))) };
    if (this.walkable(q)) return q;
    let best = this.FLOOR[0];
    for (const f of this.FLOOR) if (dist(f, q) < dist(best, q)) best = f;
    return best;
  }

  /** No building, fence or closed door strictly between a and b (Bresenham). */
  lineOfSight(a: Pos, b: Pos): boolean {
    let x = Math.round(a.x), y = Math.round(a.y);
    const bx = Math.round(b.x), by = Math.round(b.y);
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
      const c = this.cellAt({ x, y });
      if (OPAQUE.has(c)) {
        if (c !== 'd') return false;
        const cc = Math.floor(x / SCALE) + Math.floor(y / SCALE) * 1000;
        if (cc !== ca && cc !== cb) return false;
      }
    }
    return true;
  }

  /** Tiles visible from p within VIEW (cached per tile). */
  fov(p0: Pos): Set<number> {
    const p = { x: Math.round(p0.x), y: Math.round(p0.y) };
    const hit = this.fovCache.get(this.key(p));
    if (hit) return hit;
    const out = new Set<number>();
    for (let y = p.y - VIEW; y <= p.y + VIEW; y++)
      for (let x = p.x - VIEW; x <= p.x + VIEW; x++) {
        const t = { x, y };
        if (this.inBounds(t) && (x - p.x) ** 2 + (y - p.y) ** 2 <= VIEW * VIEW && this.lineOfSight(p, t)) out.add(this.key(t));
      }
    if (this.fovCache.size > 400) this.fovCache.clear();
    this.fovCache.set(this.key(p), out);
    return out;
  }
}
