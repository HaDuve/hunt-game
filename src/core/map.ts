// Grid mission map. Pure data, no DOM.
// Legend: # wall (blocks movement and sight), . floor, U uplink, D desk, K coffee.
// Terminals are placed per game (see placeTerminals).
export const MAP_ROWS = [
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

export type Pos = { x: number; y: number };
export type Tile = '#' | '.' | 'U' | 'D' | 'K';

export const W = MAP_ROWS[0].length;
export const H = MAP_ROWS.length;

export const tileAt = (p: Pos): Tile => (MAP_ROWS[p.y]?.[p.x] ?? '#') as Tile;
export const walkable = (p: Pos) => tileAt(p) !== '#';
export const eq = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
export const dist = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const key = (p: Pos) => `${p.x},${p.y}`;

export function find(t: Tile): Pos[] {
  const out: Pos[] = [];
  MAP_ROWS.forEach((row, y) => [...row].forEach((c, x) => c === t && out.push({ x, y })));
  return out;
}

export const UPLINK = find('U')[0];
export const DESKS = find('D');
export const COFFEE = find('K')[0];
export const FLOOR = MAP_ROWS.flatMap((row, y) =>
  [...row].map((c, x) => ({ x, y, c })).filter((t) => t.c !== '#').map(({ x, y }) => ({ x, y })),
);

const DIRS = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

export function neighbors(p: Pos): Pos[] {
  return DIRS.map((d) => ({ x: p.x + d.x, y: p.y + d.y })).filter(walkable);
}

/**
 * Next step from `from` toward `to` along a shortest path (BFS), avoiding `blocked` cells.
 * Returns `from` if already there, if no path exists, or if the next cell is blocked.
 */
export function stepToward(from: Pos, to: Pos, blocked: Set<string> = new Set()): Pos {
  if (eq(from, to)) return from;
  const prev = new Map<string, Pos | null>([[key(from), null]]);
  const q: Pos[] = [from];
  while (q.length) {
    const cur = q.shift()!;
    if (eq(cur, to)) break;
    for (const n of neighbors(cur)) {
      if (prev.has(key(n)) || (blocked.has(key(n)) && !eq(n, to))) continue;
      prev.set(key(n), cur);
      q.push(n);
    }
  }
  if (!prev.has(key(to))) return from;
  let cur: Pos = to;
  while (true) {
    const p = prev.get(key(cur))!;
    if (!p) return from;
    if (eq(p, from)) return blocked.has(key(cur)) ? from : cur;
    cur = p;
  }
}

/** Cable from a terminal to the uplink: shortest path over floor. Visual only. */
export function cablePath(t: Pos): Pos[] {
  const path: Pos[] = [t];
  let cur = t;
  for (let i = 0; i < W * H && !eq(cur, UPLINK); i++) {
    cur = stepToward(cur, UPLINK);
    path.push(cur);
  }
  return path;
}

/** Tiles at least one tile away from the outer wall, free of furniture. */
export const TERMINAL_SPOTS = FLOOR.filter(
  (p) => p.x >= 2 && p.x <= W - 3 && p.y >= 2 && p.y <= H - 3 && tileAt(p) === '.',
);

/** Pick `n` terminal spots spread apart and away from the uplink. */
export function placeTerminals(rand: () => number, n = 4): Pos[] {
  for (let minGap = 6; minGap >= 2; minGap--) {
    const pool = TERMINAL_SPOTS.filter((p) => dist(p, UPLINK) >= 4);
    const out: Pos[] = [];
    while (out.length < n && pool.length) {
      const p = pool.splice(Math.floor(rand() * pool.length), 1)[0];
      if (out.every((o) => dist(o, p) >= minGap)) out.push(p);
    }
    if (out.length === n) return out;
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

export const VIEW_RADIUS = 4;

/** Tiles visible from `from` within VIEW_RADIUS (euclidean), blocked by walls. */
export function fov(from: Pos, radius = VIEW_RADIUS): Set<string> {
  const out = new Set<string>();
  for (let y = from.y - radius; y <= from.y + radius; y++)
    for (let x = from.x - radius; x <= from.x + radius; x++) {
      const p = { x, y };
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      if ((x - from.x) ** 2 + (y - from.y) ** 2 > radius * radius + radius) continue;
      if (lineOfSight(from, p)) out.add(key(p));
    }
  return out;
}
