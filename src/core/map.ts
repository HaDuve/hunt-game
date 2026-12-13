// Grid mission map. Pure data, no DOM.
// Legend: # wall, . floor, T terminal, U uplink, D desk, K coffee
export const MAP_ROWS = [
  '#########',
  '#T..D..T#',
  '#.......#',
  '#.D...D.#',
  '#.......#',
  '#...K...#',
  '#..#.#..#',
  '#.......#',
  '#.D...D.#',
  '#.......#',
  '#...U...#',
  '#T.....T#',
  '#########',
];

export type Pos = { x: number; y: number };
export type Tile = '#' | '.' | 'T' | 'U' | 'D' | 'K';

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

export const TERMINALS = find('T');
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

/** Next step from `from` toward `to` along a shortest path (BFS). Returns `from` if already there. */
export function stepToward(from: Pos, to: Pos): Pos {
  if (eq(from, to)) return from;
  const prev = new Map<string, Pos | null>([[key(from), null]]);
  const q: Pos[] = [from];
  while (q.length) {
    const cur = q.shift()!;
    if (eq(cur, to)) break;
    for (const n of neighbors(cur)) {
      if (!prev.has(key(n))) {
        prev.set(key(n), cur);
        q.push(n);
      }
    }
  }
  let cur: Pos = to;
  if (!prev.has(key(to))) return from;
  while (true) {
    const p = prev.get(key(cur))!;
    if (p && eq(p, from)) return cur;
    if (!p) return from;
    cur = p;
  }
}

/** Cable path from a terminal to the uplink: vertical first, then horizontal. Visual only. */
export function cablePath(t: Pos): Pos[] {
  const path: Pos[] = [{ ...t }];
  let cur = { ...t };
  while (cur.y !== UPLINK.y) {
    cur = { x: cur.x, y: cur.y + Math.sign(UPLINK.y - cur.y) };
    path.push(cur);
  }
  while (cur.x !== UPLINK.x) {
    cur = { x: cur.x + Math.sign(UPLINK.x - cur.x), y: cur.y };
    path.push(cur);
  }
  return path;
}
