// Roofs (decision 174): a second level above the street. The buildings of a block join into roof islands you can walk;
// ladders (0 to 3 a block, spread out) are the only way up, and cables run downhill from a higher roof to a lower one or
// down to the street (decision 209: no leaps, hatches, skylights, rain barrels or roof gardens any more).
// Pure geometry, deterministic per district layout: the sim and both renderers read the same answers.
import { EDGE } from './city';
import { storiesAt } from './heights';
import { hash } from './props';
import { roofSight } from './sight';
import { Fov, Grid, INDOOR, Pos, SCALE, VIEW, centre, dist, roomAt, type Cell } from './world';

/** A ladder up a building's south or east wall: climb from `foot` (street) to `top` (roof). */
export type Ladder = { id: number; cell: Pos; face: 'S' | 'E'; top: Pos; foot: Pos; island: number };
/** A cable slung downhill: ride from `from` (a roof) to `to`, a lower roof (`toIsland` >= 0) or the street (-1). */
export type Cable = { id: number; from: Pos; fromCell: Pos; fromH: number; to: Pos; toCell: Pos; toH: number; island: number; toIsland: number };
export type Roofs = {
  /** Walkable roof tiles (every tile of every roof cell); everything else is solid. Same tile coordinates as the street. */
  grid: Grid;
  CW: number; CH: number;
  /** Per cell: storeys of a roof you can stand on (0: none) and its island (-1: none). */
  h: Uint8Array; island: Int16Array; islands: number;
  /** Per cell: storeys of whatever is built there, roofs nobody can stand on too (0: open ground). It is what blocks a view. */
  st: Uint8Array;
  ladders: Ladder[]; cables: Cable[];
  /** Per tile: for a roof tile at the edge, the street tile right below it (key), else -1. From the street you see onto a roof only there. */
  foot: Int32Array;
  /** Per island: a ladder reaches it (so nobody is ever stuck up there). */
  down: Uint8Array;
};

/** Gameplay numbers for roofs. */
export const ROOF = {
  /** Game minutes a storey takes on a ladder (up or down), at the pace of somebody in a hurry: two to three rungs a second.
   *  Getting on and stepping over the edge is one storey more (`climbTime`). Hunters are slower. */
  climb: 5, hunterClimb: 10,
  /** Cable ride speed (tiles per game minute) and how long a cable stays hot after a ride. */
  cableSpeed: 9, cableCool: 30,
  /** Tiles from a roof's edge that someone in the street can see onto. */
  edge: 2,
  /** From a roof you see this much further than on the street. */
  overlook: 1.25,
} as const;

/** Game minutes up or down a ladder `storeys` high, at `pace` minutes a storey. */
export const climbTime = (storeys: number, pace: number = ROOF.climb) => pace * (storeys + 1);
/** The parts of a climb, in storeys' worth of time: taking hold at the foot; over the edge at the top, which starts with your feet
 *  `below` storeys under the roof. In between it is rung after rung. */
export const CLIMB = { on: 0.4, over: 1.2, below: 0.6 } as const;
/** Where somebody is `k` (0..1) of the way along a ladder `storeys` high: how high their feet are (storeys), how far they have hold
 *  of it (`on`, 0..1) and how far they are over the edge (`over`, 0..1). Down is up backwards. */
export function climbAt(k: number, storeys: number, up: boolean): { h: number; on: number; over: number } {
  const t = Math.min(1, Math.max(0, up ? k : 1 - k)) * (storeys + 1), edge = storeys - CLIMB.below, over = Math.max(0, Math.min(1, (t - CLIMB.on - edge) / CLIMB.over));
  // Most of the last push is done before you walk in over the edge.
  const r = Math.min(1, over / 0.62), rise = r * r * (3 - 2 * r);
  return { h: Math.max(0, Math.min(edge, t - CLIMB.on)) + CLIMB.below * rise, on: Math.min(1, t / CLIMB.on), over };
}

type Src = { kind: number; grid: Grid; looks?: Uint8Array };
const cache = new WeakMap<Grid, Roofs>();
/** Ladders a block wants: 0 to 3, weighted to 1 (owner: not every block needs one; QA: 30% fewer ladders). */
const LADDERS = [0.2, 0.62, 0.88];
/** No two ladder feet closer than this many tiles (two and a half roof cells), so they spread over the district. */
export const LADDER_GAP = 20;
/** Roof groups (neighbours over a one-cell gap) this many cells or bigger always get a ladder. */
const MIN_GROUP = 2;
/** Small buildings get no ladder (decision 211): under `storeys` high, or a roof of one cell under `lone` storeys. */
export const SMALL = { storeys: 2, lone: 4 };

const inBlock = (x: number, y: number, CW: number, CH: number) =>
  x >= EDGE && y >= EDGE && x < CW - EDGE && y < CH - EDGE && (x - EDGE) % 4 !== 0 && (y - EDGE) % 4 !== 0;
const blockOf = (x: number, y: number) => ({ bx: Math.floor((x - EDGE) / 4), by: Math.floor((y - EDGE) / 4) });
const OPEN = (c: string | undefined) => !!c && c !== '#' && c !== 'f' && c !== 'G' && c !== 'd' && !INDOOR.has(c as Cell);

/** The roofs of a district, built once per layout. */
export function roofsOf(d: Src): Roofs {
  const hit = cache.get(d.grid);
  if (hit) return hit;
  const g = d.grid, rows = g.rows, CW = g.CW, CH = g.CH;
  const h = new Uint8Array(CW * CH), island = new Int16Array(CW * CH).fill(-1);
  const LOOK_NO = new Set([5, 6]); // tents and overpass pillars: nothing to stand on
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) {
      if (!inBlock(x, y, CW, CH)) continue;
      const c = rows[y][x];
      if (c !== '#' && roomAt(rows, x, y) === '') continue;
      if (c === '#' && LOOK_NO.has(d.looks?.[y * CW + x] ?? 0)) continue;
      const st = storiesAt(d, x, y);
      if (st > 0) h[y * CW + x] = st;
    }
  // Islands: roof cells joined side by side.
  let islands = 0;
  for (let i = 0; i < CW * CH; i++) {
    if (!h[i] || island[i] >= 0) continue;
    const st = [i]; island[i] = islands;
    while (st.length) {
      const k = st.pop()!, x = k % CW, y = (k / CW) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, n = ny * CW + nx;
        if (nx < 0 || ny < 0 || nx >= CW || ny >= CH || !h[n] || island[n] >= 0) continue;
        island[n] = islands; st.push(n);
      }
    }
    islands++;
  }
  const roof = (x: number, y: number) => x >= 0 && y >= 0 && x < CW && y < CH && h[y * CW + x] > 0;
  const isl = (x: number, y: number) => (roof(x, y) ? island[y * CW + x] : -1);
  const roofRows = rows.map((row, y) => [...row].map((_, x) => (roof(x, y) ? 'R' : '#')).join(''));
  const grid = new Grid(roofRows, 0);
  const W = g.W;

  const blocks = new Map<string, { x: number; y: number }[]>();
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (roof(x, y) && rows[y][x] === '#') {
    const b = blockOf(x, y), k = `${b.bx},${b.by}`;
    (blocks.get(k) ?? blocks.set(k, []).get(k)!).push({ x, y });
  }
  // Neighbours: roofs a one-cell gap apart, at most a storey higher or lower. They share a ladder.
  const pairsOf: [number, number][] = [];
  const pairs = new Set<string>();
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
    if (!roof(x, y)) continue;
    const gx = x + dx, gy = y + dy, bx = x + 2 * dx, by = y + 2 * dy;
    if (roof(gx, gy) || !roof(bx, by) || rows[gy]?.[gx] === 'G') continue;
    const ia = isl(x, y), ib = isl(bx, by), key = ia < ib ? `${ia}:${ib}` : `${ib}:${ia}`;
    if (ia === ib || pairs.has(key) || Math.abs(h[y * CW + x] - h[by * CW + bx]) > 1) continue;
    pairs.add(key);
    pairsOf.push([ia, ib]);
  }

  // Ladders (decision 181): 0 to 3 a block, on a south or east wall above open street (the two walls the camera sees).
  // 30% fewer than before, so each one goes where it opens up new roof: first onto roofs no other ladder reaches (by
  // ladder), never within LADDER_GAP of another ladder's foot; then one more onto any roof group still left out.
  const ladders: Ladder[] = [];
  const group = new Int32Array(islands).map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
  for (const [a, b] of pairsOf) group[root(a)] = root(b);
  const laddered = new Set<number>();
  const spaced = (l: Ladder) => ladders.every((o) => dist(o.foot, l.foot) >= LADDER_GAP);
  const take = (l: Ladder) => { ladders.push({ ...l, id: ladders.length }); laddered.add(root(l.island)); };
  const cellsOf = new Int32Array(islands);
  for (let k = 0; k < h.length; k++) if (h[k]) cellsOf[island[k]]++;
  const small = (c: Pos) => { const st = h[c.y * CW + c.x]; return st < SMALL.storeys || (cellsOf[island[c.y * CW + c.x]] === 1 && st < SMALL.lone); };
  const spare: Ladder[] = [];
  for (const [k, cells] of [...blocks].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const [bx, by] = k.split(',').map(Number), r = hash(bx, by, 900 + d.kind);
    const want = r < LADDERS[0] ? 0 : r < LADDERS[1] ? 1 : r < LADDERS[2] ? 2 : 3;
    const cands: Ladder[] = [];
    for (const c of cells) if (!small(c)) for (const face of ['S', 'E'] as const) {
      const nx = c.x + (face === 'E' ? 1 : 0), ny = c.y + (face === 'S' ? 1 : 0);
      if (roof(nx, ny) || !OPEN(rows[ny]?.[nx])) continue;
      const u = 2 + Math.floor(hash(c.x, c.y, face === 'S' ? 901 : 902) * 4);
      const foot = face === 'S' ? { x: c.x * SCALE + u, y: ny * SCALE } : { x: nx * SCALE, y: c.y * SCALE + u };
      const top = face === 'S' ? { x: foot.x, y: c.y * SCALE + SCALE - 2 } : { x: c.x * SCALE + SCALE - 2, y: foot.y };
      if (!g.walkable(foot)) continue;
      cands.push({ id: 0, cell: c, face, top, foot, island: island[c.y * CW + c.x] });
    }
    cands.sort((a, b) => hash(a.cell.x, a.cell.y, a.face === 'S' ? 903 : 904) - hash(b.cell.x, b.cell.y, b.face === 'S' ? 903 : 904));
    let n = 0;
    // New roof first, then other islands of this block; always spaced out.
    for (const pass of [0, 1]) for (const l of cands) {
      if (n >= want) break;
      if (!spaced(l) || (pass === 0 && laddered.has(root(l.island)))) continue;
      if (pass === 1 && ladders.slice(ladders.length - n).some((t) => t.island === l.island)) continue;
      take(l); n++;
    }
    spare.push(...cands);
  }
  // Every roof group of two cells or more still without a way up gets one ladder (spaced out if it can be); a
  // small building stays out of reach.
  const size = new Int32Array(islands);
  for (let k = 0; k < h.length; k++) if (h[k]) size[root(island[k])]++;
  for (const strict of [true, false]) for (const l of spare)
    if (!laddered.has(root(l.island)) && size[root(l.island)] >= MIN_GROUP && (!strict || spaced(l))) take(l);

  // Which islands have a way down (a ladder): cables only land there.
  const down = new Uint8Array(islands);
  for (const l of ladders) down[l.island] = 1;
  // Reachable from the street at all (a ladder, or a cable from such a roof): a cable must start somewhere you can get to.
  const up = new Uint8Array(islands);
  for (const l of ladders) up[l.island] = 1;

  // Cables (owner: longer, and always downhill): from a roof at least two storeys up, straight across open ground (or
  // over lower roofs) to a lower roof three to six cells away, or down to the street three to six cells away.
  const cables: Cable[] = [];
  const perBlock = new Map<string, number>();
  const cand: (Cable & { score: number; blk: string })[] = [];
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    if (!roof(x, y) || rows[y][x] !== '#') continue;
    const hA = h[y * CW + x];
    if (hA < 2) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (roof(x + dx, y + dy)) continue; // the anchor sits at a roof's edge
      for (let k = 2; k <= 6; k++) {
        const cx = x + k * dx, cy = y + k * dy;
        if (cx < EDGE || cy < EDGE || cx >= CW - EDGE || cy >= CH - EDGE) break;
        // Everything under the line must sit below it.
        let clear = true;
        for (let j = 1; j < k; j++) {
          const ix = x + j * dx, iy = y + j * dy, ch = h[iy * CW + ix], line = hA - ((hA - 0.5) * j) / k;
          if (ch && ch >= line - 0.6) { clear = false; break; }
          if (rows[iy][ix] === 'G') { clear = false; break; }
        }
        if (!clear) break;
        const blk = `${blockOf(x, y).bx},${blockOf(x, y).by}`;
        const from = { x: x * SCALE + SCALE / 2 + dx * (SCALE / 2 - 1), y: y * SCALE + SCALE / 2 + dy * (SCALE / 2 - 1) };
        if (roof(cx, cy)) {
          const hB = h[cy * CW + cx], ib = isl(cx, cy);
          if (hB <= hA - 1 && ib !== isl(x, y) && down[ib] && k >= 3) {
            const to = { x: cx * SCALE + SCALE / 2 - dx * (SCALE / 2 - 1), y: cy * SCALE + SCALE / 2 - dy * (SCALE / 2 - 1) };
            cand.push({ id: 0, from, fromCell: { x, y }, fromH: hA, to, toCell: { x: cx, y: cy }, toH: hB, island: isl(x, y), toIsland: ib, score: k + (hA - hB) * 0.5, blk });
          }
          break;
        }
        if (k >= 3 && OPEN(rows[cy][cx]) && rows[cy][cx] !== 'G') {
          const to = g.nearestWalkable(centre({ x: cx, y: cy }));
          if (dist(to, centre({ x: cx, y: cy })) <= 3)
            cand.push({ id: 0, from, fromCell: { x, y }, fromH: hA, to, toCell: { x: cx, y: cy }, toH: 0, island: isl(x, y), toIsland: -1, score: k * 0.8 + hA * 0.3, blk });
        }
      }
    }
  }
  // The longest per block, at most one per block, and only from roofs someone can get onto.
  cand.sort((a, b) => b.score - a.score || hash(a.fromCell.x, a.fromCell.y, 920) - hash(b.fromCell.x, b.fromCell.y, 920));
  const usedCell = new Set<string>();
  for (const c of cand) {
    const n = perBlock.get(c.blk) ?? 0, ck = `${c.fromCell.x},${c.fromCell.y}`;
    if (n >= 1 || usedCell.has(ck) || hash(c.fromCell.x, c.fromCell.y, 921 + d.kind) > 0.5) continue;
    if (cables.some((o) => o.toCell.x === c.toCell.x && o.toCell.y === c.toCell.y)) continue;
    perBlock.set(c.blk, n + 1); usedCell.add(ck);
    const { score: _s, blk: _b, ...cb } = c;
    cables.push({ ...cb, id: cables.length });
  }
  // A cable's start must be reachable: its island has a ladder, or a cable from one that has.
  for (let changed = true; changed;) {
    changed = false;
    for (const c of cables) if (up[c.island] && c.toIsland >= 0 && !up[c.toIsland]) { up[c.toIsland] = 1; changed = true; }
  }
  const live = cables.filter((c) => up[c.island]).map((c, i) => ({ ...c, id: i }));

  // Edge tiles: where someone in the street sees onto the roof, and the street tile right below.
  const foot = new Int32Array(g.W * g.H).fill(-1);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    if (!roof(x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (roof(x + dx, y + dy)) continue;
      for (let i = 0; i < SCALE; i++) for (let j = 0; j < ROOF.edge; j++) {
        const tx = dx ? (dx > 0 ? x * SCALE + SCALE - 1 - j : x * SCALE + j) : x * SCALE + i;
        const ty = dy ? (dy > 0 ? y * SCALE + SCALE - 1 - j : y * SCALE + j) : y * SCALE + i;
        const fx = dx ? (dx > 0 ? x * SCALE + SCALE : x * SCALE - 1) : tx, fy = dy ? (dy > 0 ? y * SCALE + SCALE : y * SCALE - 1) : ty;
        if (fx < 0 || fy < 0 || fx >= g.W || fy >= g.H || g.blocksSight({ x: fx, y: fy })) continue;
        foot[ty * W + tx] = fy * W + fx;
      }
    }
  }

  const st = new Uint8Array(CW * CH);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) st[y * CW + x] = storiesAt(d, x, y);
  const out: Roofs = { grid, CW, CH, h, st, island, islands, ladders, cables: live, foot, down };
  cache.set(d.grid, out);
  return out;
}

/** The roof island under tile `p`, or -1. */
export const islandAt = (R: Roofs, p: Pos) => {
  const x = Math.floor(p.x / SCALE), y = Math.floor(p.y / SCALE);
  return x >= 0 && y >= 0 && x < R.CW && y < R.CH ? R.island[y * R.CW + x] : -1;
};
/** Storeys under tile `p` (0 off the roofs). */
export const storeysAt = (R: Roofs, p: Pos) => {
  const x = Math.floor(p.x / SCALE), y = Math.floor(p.y / SCALE);
  return x >= 0 && y >= 0 && x < R.CW && y < R.CH ? R.h[y * R.CW + x] : 0;
};

/**
 * Sight across levels (z 0 street, 1 roof). From a roof you see over lower buildings onto the street (not into rooms)
 * and across every roof; from the street you see onto a roof only along its edge, where the street below is in sight.
 * Street to street is the caller's own line of sight.
 */
export function seesAcross(R: Roofs, g: Grid, a: Pos, az: number, b: Pos, bz: number, range: number): boolean {
  if (dist(a, b) > range) return false;
  if (!az && !bz) return g.lineOfSight(a, b);
  if (az && bz) return true;
  if (az) return !INDOOR.has(g.cellAt(b)) && g.cellAt(b) !== '#';
  const k = R.foot[Math.round(b.y) * g.W + Math.round(b.x)];
  if (k < 0) return false;
  const f = g.fromKey(k);
  return dist(a, f) <= 1.5 || g.lineOfSight(a, f);
}

const fovCache = new WeakMap<Roofs, Map<number, Fov>>();
/** What you see from a roof tile: every roof and every open street tile within VIEW (not into rooms). */
export function roofFov(R: Roofs, g: Grid, p0: Pos): Fov {
  const px = Math.round(p0.x), py = Math.round(p0.y), pk = py * g.W + px;
  let m = fovCache.get(R);
  if (!m) fovCache.set(R, (m = new Map()));
  const hit = m.get(pk);
  if (hit) return hit;
  const out = new Fov(g.W, px, py);
  for (let y = py - VIEW; y <= py + VIEW; y++)
    for (let x = px - VIEW; x <= px + VIEW; x++) {
      if (x < 0 || y < 0 || x >= g.W || y >= g.H || (x - px) ** 2 + (y - py) ** 2 > VIEW * VIEW) continue;
      const c = g.cellAt({ x, y });
      if (R.grid.walkable({ x, y }) || (c !== '#' && !INDOOR.has(c))) out.add(x, y);
    }
  if (m.size > 200) m.clear();
  m.set(pk, out);
  return out;
}

const lookCache = new WeakMap<Roofs, { key: string; map: Uint8Array }>();
/** What lies open to you from tile `p`, `h` storeys up (sight.ts `roofSight`): two samples a cell each way, 255 in sight. The last
 *  answer is kept, and read only. */
export function overlook(R: Roofs, p: Pos, h: number): Uint8Array {
  const x = Math.round(p.x), y = Math.round(p.y), up = Math.round(h * 2) / 2, key = `${x},${y},${up}`, hit = lookCache.get(R);
  if (hit?.key === key) return hit.map;
  const map = roofSight(R.st, R.CW, R.CH, { x: (x + 0.5) / SCALE, y: (y + 0.5) / SCALE }, up, new Uint8Array(R.CW * R.CH * 4));
  lookCache.set(R, { key, map });
  return map;
}

/** The nearest ladder by the island it reaches (or any island when `island` is -1), measured from `p` at its foot or top. */
export function nearestLadder(R: Roofs, p: Pos, island: number, end: 'foot' | 'top'): Ladder | null {
  let best: Ladder | null = null, bd = Infinity;
  for (const l of R.ladders) {
    if (island >= 0 && l.island !== island) continue;
    const d = dist(l[end], p);
    if (d < bd) { bd = d; best = l; }
  }
  return best;
}
/** A roof tile's world height in storeys at the tile (for drawing people on roofs). */
export const standHeight = storeysAt;

/** Masts hold a cable this many storeys above the roof (or the street) at both ends: a rider hangs from it by the hands. */
export const CABLE_MAST = 2.3;
/** Feet below the cable for someone riding it (hands up on the line). */
export const CABLE_HANG = 2.2;
/** A point along cable `c`, `k` 0 (high end) .. 1 (low end): cell coordinates and the line's height in storeys. It runs
 *  downhill all the way, sagging a little in the middle (decision 174: cables decline by storeys, never flat). */
export function cableAt(c: Cable, k: number): { x: number; y: number; h: number } {
  const ax = c.from.x / SCALE, ay = c.from.y / SCALE, bx = c.to.x / SCALE, by = c.to.y / SCALE;
  const len = Math.hypot(bx - ax, by - ay), drop = c.fromH - c.toH, sag = Math.min(0.22 * drop, 0.06 * len + 0.1);
  return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, h: c.fromH + CABLE_MAST - drop * k - sag * 4 * k * (1 - k) };
}
