// One outdoor city district for the survival PoC. Pure data + geometry, no DOM.
// Coarse cells are scaled SCALE× per side into a fine walkable grid.
// Legend:
//   # building (blocks movement and sight)   . street / sidewalk
//   P park grass (sleep spot)                F fountain (drink)
//   B bench (sleep spot)                     b bin (search for scraps)
//   H home (NPCs sleep here)                 C café (NPCs eat here)
//   O office (NPCs work here)
export const DISTRICT = [
  '#############',
  '#H.H#...#C.C#',
  '#...#.b.#...#',
  '#H.H#...#C.C#',
  '##.###.###.##',
  '#...........#',
  '#.##.PPP.##.#',
  '#.##.PFP.##.#',
  '#.b..PBP..b.#',
  '#.##.PPP.##.#',
  '#.##.....##.#',
  '#...........#',
  '##.###.###.##',
  '#H.H#.B.#O.O#',
  '#...#...#...#',
  '#H.H#.b.#O.O#',
  '##.###.###.##',
  '#...........#',
  '#.B..PPP..B.#',
  '#....PPP....#',
  '#############',
];

export const SCALE = 8;
export const CW = DISTRICT[0].length;
export const CH = DISTRICT.length;
export const W = CW * SCALE;
export const H = CH * SCALE;

export type Pos = { x: number; y: number };
export type Cell = '#' | '.' | 'P' | 'F' | 'B' | 'b' | 'H' | 'C' | 'O';

export const key = (p: Pos) => p.y * W + p.x;
export const fromKey = (k: number): Pos => ({ x: k % W, y: Math.floor(k / W) });
export const inBounds = (p: Pos) => p.x >= 0 && p.y >= 0 && p.x < W && p.y < H;
export const cellOf = (p: Pos): Pos => ({ x: Math.floor(p.x / SCALE), y: Math.floor(p.y / SCALE) });
export const cellAt = (p: Pos): Cell => (inBounds(p) ? (DISTRICT[Math.floor(p.y / SCALE)][Math.floor(p.x / SCALE)] as Cell) : '#');
export const walkable = (p: Pos) => cellAt(p) !== '#';
export const centre = (c: Pos): Pos => ({ x: c.x * SCALE + SCALE / 2, y: c.y * SCALE + SCALE / 2 });
export const eq = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
export const dist = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.y - b.y);

export function cells(t: Cell): Pos[] {
  const out: Pos[] = [];
  DISTRICT.forEach((row, y) => [...row].forEach((c, x) => c === t && out.push({ x, y })));
  return out;
}
/** Centres of every cell of a kind: the interaction spots. */
export const spots = (t: Cell) => cells(t).map(centre);
export const FLOOR: Pos[] = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (walkable({ x, y })) FLOOR.push({ x, y });

const DIRS = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];
const neighbors = (p: Pos) => DIRS.map((d) => ({ x: p.x + d.x, y: p.y + d.y })).filter(walkable);

/** Shortest path (excluding `from`). [] if unreachable. */
export function path(from: Pos, to: Pos): Pos[] {
  if (eq(from, to) || !walkable(to)) return [];
  const prev = new Map<number, number>([[key(from), -1]]);
  const q: Pos[] = [from];
  const goal = key(to);
  for (let i = 0; i < q.length; i++) {
    if (key(q[i]) === goal) break;
    for (const n of neighbors(q[i])) {
      const k = key(n);
      if (prev.has(k)) continue;
      prev.set(k, key(q[i]));
      q.push(n);
    }
  }
  if (!prev.has(goal)) return [];
  const out: Pos[] = [];
  for (let k = goal; k !== key(from); k = prev.get(k)!) out.push(fromKey(k));
  return out.reverse();
}

/** Nearest walkable tile to p. */
export function nearestWalkable(p: Pos): Pos {
  const q = { x: Math.max(0, Math.min(W - 1, Math.round(p.x))), y: Math.max(0, Math.min(H - 1, Math.round(p.y))) };
  if (walkable(q)) return q;
  let best = FLOOR[0];
  for (const f of FLOOR) if (dist(f, q) < dist(best, q)) best = f;
  return best;
}

/** No building strictly between a and b (Bresenham). */
export function lineOfSight(a: Pos, b: Pos): boolean {
  let x = Math.round(a.x), y = Math.round(a.y);
  const bx = Math.round(b.x), by = Math.round(b.y);
  const dx = Math.abs(bx - x), dy = -Math.abs(by - y);
  const sx = x < bx ? 1 : -1, sy = y < by ? 1 : -1;
  let err = dx + dy;
  while (!(x === bx && y === by)) {
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
    if (x === bx && y === by) break;
    if (cellAt({ x, y }) === '#') return false;
  }
  return true;
}

export const VIEW = 40;
const fovCache = new Map<number, Set<number>>();
/** Tiles visible from p within VIEW (cached per tile). */
export function fov(p0: Pos): Set<number> {
  const p = { x: Math.round(p0.x), y: Math.round(p0.y) };
  const hit = fovCache.get(key(p));
  if (hit) return hit;
  const out = new Set<number>();
  for (let y = p.y - VIEW; y <= p.y + VIEW; y++)
    for (let x = p.x - VIEW; x <= p.x + VIEW; x++) {
      const t = { x, y };
      if (inBounds(t) && (x - p.x) ** 2 + (y - p.y) ** 2 <= VIEW * VIEW && lineOfSight(p, t)) out.add(key(t));
    }
  if (fovCache.size > 300) fovCache.clear();
  fovCache.set(key(p), out);
  return out;
}
