// Where people live: a front door of their own for everybody in a district, in a house wall you can see. They come out of it in the
// morning and go in at it at night, and passers-by who live here use the same doors, so nobody is ever just there or just gone.
import { type District, LOOKS, gateAt } from './city';
import { storiesAt } from './heights';
import { roofsOf } from './roofs';
import { washLines } from './washline';
import { hash } from './props';
import { type Pos, SCALE, dist } from './world';

export type Face = 'S' | 'E';
/** `x`, `y`: the middle of the threshold on the wall (cells), `nx`, `ny`: the way it opens; `cell`, `face`: the house and which of its
 *  walls; `step`: the tile in front of it, on the sidewalk. */
export type FrontDoor = { id: number; x: number; y: number; nx: 0 | 1; ny: 0 | 1; cell: Pos; face: Face; step: Pos };
/** Doors a district has for each of its people, how far apart they are at best and at least (tiles), and how many storeys a house
 *  needs for one. */
export const HOMES = { spare: 4, apart: [20, 14, 10, 7], storeys: 2 } as const;
/** Coming out or going in, in game minutes (about two real seconds): the door is open by `open`, they are through it by `shut` (shares of
 *  `time`). `inside`: how deep in the hallway they start, and `aside`: how far along it, clear of the door as it swings (cells). */
export const DOORWAY = { time: 7, open: 0.2, shut: 0.82, inside: 0.2, aside: 0.18 } as const;
/** Somebody going through a front door: since when, which way, and the tile in front of it. Out, they stand there until it has shut. */
export type Through = { t: number; way: 'out' | 'in'; at: Pos };
/** Still in the doorway? */
export const passing = (th: Through | undefined, now: number) => !!th && now < th.t + DOORWAY.time;
/** How far open the door is (0..1), and where whoever goes through it is drawn (tiles), with `k` 0 in the house and 1 out on `pos`. */
export function doorway(d: District, th: Through, pos: Pos, now: number): { door: FrontDoor; way: Through['way']; open: number; pos: Pos; k: number } | null {
  const door = doorAtStep(d, th.at);
  if (!door) return null;
  const u = Math.min(1, Math.max(0, (now - th.t) / DOORWAY.time)), way = Math.min(1, Math.max(0, (u - DOORWAY.open) / (DOORWAY.shut - DOORWAY.open))), k = th.way === 'out' ? way : 1 - way;
  const open = Math.min(1, u / DOORWAY.open, (1 - u) / (1 - DOORWAY.shut));
  // From beside the coats out over the threshold to the step, and from there to where they stand.
  const at = (out: number, aside = 0): Pos => ({ x: (door.x + door.nx * out - door.ny * aside) * SCALE - 0.5, y: (door.y + door.ny * out - door.nx * aside) * SCALE - 0.5 }), line = [at(-DOORWAY.inside, DOORWAY.aside), at(-0.04, 0.02), at(0.2), pos], legs = [0, 1, 2].map((i) => dist(line[i], line[i + 1]));
  let run = (legs[0] + legs[1] + legs[2]) * k, i = 0;
  while (i < 2 && run > legs[i]) run -= legs[i++];
  const a = line[i], b = line[i + 1], q = legs[i] ? Math.min(1, run / legs[i]) : 1;
  return { door, way: th.way, open: open * open * (3 - 2 * open), pos: { x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q }, k };
}

const NOT_HOMES = new Set(['container', 'tent', 'pillar', 'shed', 'hq']);
const cache = new WeakMap<object, { doors: FrontDoor[]; at: Map<string, FrontDoor> }>();
const wallKey = (x: number, y: number, f: Face) => `${x},${y},${f}`;
function build(d: District) {
  const hit = cache.get(d.grid);
  if (hit) return hit;
  const g = d.grid, rows = g.rows, R = roofsOf(d), lines = washLines(d), all: FrontDoor[] = [];
  const used = new Set([...R.ladders.map((l) => wallKey(l.cell.x, l.cell.y, l.face)), ...lines.map((l) => wallKey(l.x, l.y, l.face))]);
  for (let y = 0; y < g.CH - 1; y++) for (let x = 0; x < g.CW - 1; x++) {
    if (rows[y][x] !== '#' || NOT_HOMES.has(LOOKS[d.looks?.[y * g.CW + x] ?? 0]) || storiesAt(d, x, y) < HOMES.storeys) continue;
    for (const face of ['S', 'E'] as const) {
      const s = face === 'S', front = rows[s ? y + 1 : y][s ? x : x + 1];
      if ((front !== '.' && front !== 'H') || used.has(wallKey(x, y, face))) continue;
      const step = s ? { x: x * SCALE + SCALE / 2, y: (y + 1) * SCALE + 1 } : { x: (x + 1) * SCALE + 1, y: y * SCALE + SCALE / 2 }, on = s ? { x: step.x, y: step.y + 1 } : { x: step.x + 1, y: step.y };
      if (!g.walkable(step) || !g.walkable(on) || !g.canStep(step, on) || gateAt(d.id, step)) continue;
      all.push({ id: 0, x: s ? x + 0.5 : x + 1, y: s ? y + 1 : y + 0.5, nx: s ? 0 : 1, ny: s ? 1 : 0, cell: { x, y }, face, step });
    }
  }
  // Homes first (the yards marked H), then houses all over the district, spread out as far as there is room for.
  const yard = (q: FrontDoor) => rows[q.cell.y + q.ny][q.cell.x + q.nx] === 'H', roll = (q: FrontDoor) => hash(q.cell.x, q.cell.y, (q.face === 'S' ? 640 : 641) + d.kind * 2) - (yard(q) ? 1 : 0);
  const want = d.roles.length + g.cells('c').length * 2 + HOMES.spare, doors: FrontDoor[] = [];
  all.sort((a, b) => roll(a) - roll(b));
  for (const gap of HOMES.apart) for (const q of all) if (doors.length < want && !doors.includes(q) && doors.every((o) => dist(o.step, q.step) >= gap)) doors.push(q);
  doors.forEach((q, id) => { q.id = id; });
  const made = { doors, at: new Map(doors.map((q) => [`${q.step.x},${q.step.y}`, q])) };
  cache.set(d.grid, made);
  return made;
}
/** Passers-by who live here: the share who come out of a front door before and after noon, and who go in at one before and after five. */
export const LOCALS = { out: [0.6, 0.35], in: [0.3, 0.6] } as const;
/** Every front door of a district. */
export const frontDoors = (d: District): readonly FrontDoor[] => build(d).doors;
/** The door this tile is the step of. */
export const doorAtStep = (d: District, p: Pos): FrontDoor | null => build(d).at.get(`${p.x},${p.y}`) ?? null;
/** Is there a front door in that wall? */
export const homeWall = (d: District, x: number, y: number, face: Face) => build(d).doors.some((q) => q.cell.x === x && q.cell.y === y && q.face === face);
