// The guests of a room (places.ts FITS): dancers in a club, students in a lecture. They are there while the place is open.
// Nobody you can talk to and no part of the rules but one: like everybody else, they stand in your way.
import { FITS, type PlaceKind, openAt, turn } from './places';
import { type Grid, type Pos, SCALE, doorFacing } from './world';

/** `x`, `y`: cell units on the map. `face`: which way they look on screen, for those who all look the same way. */
export type Guest = { x: number; y: number; act: 'dance' | 'listen'; face: 1 | -1; room: Pos; kind: PlaceKind };
const made = new WeakMap<Grid, { list: Guest[]; tiles: Map<number, PlaceKind> }>();
function all(g: Grid) {
  const hit = made.get(g);
  if (hit) return hit;
  const list: Guest[] = [], tiles = new Map<number, PlaceKind>();
  for (const [i, kind] of g.places ?? []) {
    const room = { x: i % g.CW, y: Math.floor(i / g.CW) }, f = doorFacing(g.rows, room.x, room.y);
    if (!f) continue;
    for (const [u, v, act] of FITS[kind].people ?? []) {
      const [x, y] = turn(u, v, f);
      // Everybody in a lecture looks at the back wall, away from the door.
      list.push({ x: room.x + x, y: room.y + y, act, face: f[1] - f[0] < 0 ? -1 : 1, room, kind });
      tiles.set(Math.floor((room.y + y) * SCALE) * g.W + Math.floor((room.x + x) * SCALE), kind);
    }
  }
  const out = { list, tiles };
  made.set(g, out);
  return out;
}
export const guestsOf = (g: Grid, hour: number): Guest[] => all(g).list.filter((q) => openAt(q.kind, hour));
/** Does a guest's place take tile `p`, whether or not they are there now? */
export const guestSeat = (g: Grid, p: Pos) => all(g).tiles.has(p.y * g.W + p.x);
/** Is a guest standing on tile `p` at `hour`? */
export function guestAt(g: Grid, p: Pos, hour: number): boolean {
  const kind = all(g).tiles.get(p.y * g.W + p.x);
  return !!kind && openAt(kind, hour);
}
