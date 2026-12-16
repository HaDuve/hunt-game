// Grid mission map. Pure data, no DOM.
// The layout is drawn as coarse ROOM cells below and scaled up SCALE× per side,
// so the playable grid is fine-grained (110×170) and 1 AP of movement covers SCALE tiles.
// Legend: # wall (blocks movement and sight), . floor, U uplink, D desk, K coffee.
export const ROOMS = [
  '###########',
  '#....#....#',
  '#.D..#..D.#',
  '#....#....#',
  '##.###.####',
  '#.........#',
  '#.##.K.##.#',
  '#.#.....#.#',
  '#...#.#...#',
  '#.#.....#.#',
  '#.##.U.##.#',
  '#.........#',
  '####.###.##',
  '#....#....#',
  '#.D..#..D.#',
  '#....#....#',
  '###########',
];

export const SCALE = 10;
export const CW = ROOMS[0].length;
export const CH = ROOMS.length;
export const W = CW * SCALE;
export const H = CH * SCALE;

export type Pos = { x: number; y: number };
export type Tile = '#' | '.' | 'U' | 'D' | 'K';

/** Numeric tile id, used as a Set/Map key. */
export const key = (p: Pos) => p.y * W + p.x;
export const fromKey = (k: number): Pos => ({ x: k % W, y: Math.floor(k / W) });
export const inBounds = (p: Pos) => p.x >= 0 && p.y >= 0 && p.x < W && p.y < H;
export const tileAt = (p: Pos): Tile => (inBounds(p) ? (ROOMS[Math.floor(p.y / SCALE)][Math.floor(p.x / SCALE)] as Tile) : '#');
export const walkable = (p: Pos) => tileAt(p) !== '#';
export const eq = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
/** Manhattan distance. */
export const dist = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
/** Chebyshev distance (king moves). */
export const cheb = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/** Which room cell a fine tile belongs to. */
export const cell = (p: Pos): Pos => ({ x: Math.floor(p.x / SCALE), y: Math.floor(p.y / SCALE) });
/** Centre fine tile of a room cell. */
export const centre = (c: Pos): Pos => ({ x: c.x * SCALE + SCALE / 2, y: c.y * SCALE + SCALE / 2 });

const findCells = (t: Tile): Pos[] => {
  const out: Pos[] = [];
  ROOMS.forEach((row, y) => [...row].forEach((c, x) => c === t && out.push({ x, y })));
  return out;
};
export const UPLINK = centre(findCells('U')[0]);
export const DESKS = findCells('D').map(centre);
export const COFFEE = centre(findCells('K')[0]);
export const FLOOR_CELLS = ROOMS.flatMap((row, y) => [...row].flatMap((c, x) => (c === '#' ? [] : [{ x, y }])));
export const FLOOR: Pos[] = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (walkable({ x, y })) FLOOR.push({ x, y });

const DIRS = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];
export function neighbors(p: Pos): Pos[] {
  return DIRS.map((d) => ({ x: p.x + d.x, y: p.y + d.y })).filter(walkable);
}

/** BFS distances from `from`, up to `maxSteps`, never entering `blocked`. */
export function reach(from: Pos, maxSteps: number, blocked: Set<number> = new Set()): Map<number, number> {
  const d = new Map<number, number>([[key(from), 0]]);
  let frontier = [from];
  for (let step = 1; step <= maxSteps && frontier.length; step++) {
    const next: Pos[] = [];
    for (const p of frontier)
      for (const n of neighbors(p)) {
        const k = key(n);
        if (d.has(k) || blocked.has(k)) continue;
        d.set(k, step);
        next.push(n);
      }
    frontier = next;
  }
  return d;
}

/** Shortest path from `from` to `to` (excluding `from`), avoiding `blocked`. [] if none. */
export function path(from: Pos, to: Pos, blocked: Set<number> = new Set()): Pos[] {
  if (eq(from, to)) return [];
  const prev = new Map<number, number>([[key(from), -1]]);
  const q: Pos[] = [from];
  const goal = key(to);
  for (let i = 0; i < q.length; i++) {
    const cur = q[i];
    if (key(cur) === goal) break;
    for (const n of neighbors(cur)) {
      const k = key(n);
      if (prev.has(k) || (blocked.has(k) && k !== goal)) continue;
      prev.set(k, key(cur));
      q.push(n);
    }
  }
  if (!prev.has(goal)) return [];
  const out: Pos[] = [];
  for (let k = goal; k !== key(from); k = prev.get(k)!) out.push(fromKey(k));
  return out.reverse();
}

/** Coarse BFS over room cells, used for the cable drawing. */
function cellPath(from: Pos, to: Pos): Pos[] {
  const ck = (p: Pos) => p.y * CW + p.x;
  const prev = new Map<number, Pos | null>([[ck(from), null]]);
  const q = [from];
  for (let i = 0; i < q.length; i++) {
    const c = q[i];
    if (eq(c, to)) break;
    for (const d of DIRS) {
      const n = { x: c.x + d.x, y: c.y + d.y };
      const t = ROOMS[n.y]?.[n.x];
      if (t === undefined || t === '#' || prev.has(ck(n))) continue;
      prev.set(ck(n), c);
      q.push(n);
    }
  }
  const out: Pos[] = [];
  for (let c: Pos | null = to; c; c = prev.get(ck(c)) ?? null) out.push(c);
  return out.reverse();
}

/** Cable from a terminal to the uplink through room-cell centres. Visual only. */
export const cablePath = (t: Pos): Pos[] => cellPath(cell(t), cell(UPLINK)).map(centre);

/** Room cells at least one cell away from the outer wall, free of furniture. */
export const TERMINAL_CELLS = FLOOR_CELLS.filter((c) => c.x >= 2 && c.x <= CW - 3 && c.y >= 2 && c.y <= CH - 3 && ROOMS[c.y][c.x] === '.');

/** Pick `n` terminal cells spread apart and away from the uplink; returns their centre tiles. */
export function placeTerminals(rand: () => number, n = 4): Pos[] {
  const up = cell(UPLINK);
  for (let minGap = 6; minGap >= 2; minGap--) {
    const pool = TERMINAL_CELLS.filter((p) => dist(p, up) >= 4);
    const out: Pos[] = [];
    while (out.length < n && pool.length) {
      const p = pool.splice(Math.floor(rand() * pool.length), 1)[0];
      if (out.every((o) => dist(o, p) >= minGap)) out.push(p);
    }
    if (out.length === n) return out.map(centre);
  }
  throw new Error('no terminal layout');
}

/** Line of sight: no wall strictly between a and b (Bresenham). */
export function lineOfSight(a: Pos, b: Pos): boolean {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - a.x), dy = -Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
  let err = dx + dy;
  while (!(x === b.x && y === b.y)) {
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
    if (x === b.x && y === b.y) break;
    if (tileAt({ x, y }) === '#') return false;
  }
  return true;
}

export const VIEW_RADIUS = 4 * SCALE;

const fovCache = new Map<number, Set<number>>();
/** Tiles visible from `from` within VIEW_RADIUS (euclidean), blocked by walls. Cached. */
export function fov(from: Pos, radius = VIEW_RADIUS): Set<number> {
  const ck = key(from) * 1000 + radius;
  const hit = fovCache.get(ck);
  if (hit) return hit;
  const out = new Set<number>();
  for (let y = from.y - radius; y <= from.y + radius; y++)
    for (let x = from.x - radius; x <= from.x + radius; x++) {
      const p = { x, y };
      if (!inBounds(p)) continue;
      if ((x - from.x) ** 2 + (y - from.y) ** 2 > radius * radius) continue;
      if (lineOfSight(from, p)) out.add(key(p));
    }
  if (fovCache.size > 400) fovCache.clear();
  fovCache.set(ck, out);
  return out;
}
