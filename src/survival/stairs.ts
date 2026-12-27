// The way down to the metro (owner, Dec 2026: "a 3d entrance animation where the player model enters the metro station from above
// (steps downwards)"). The shape of the stairwell and where somebody on it stands, for whatever draws it. Drawing only: the rules
// keep everyone on their tile (sim.ts runOnboard).
import type { Onboard, SimState } from './sim';
import { onboardK } from './sim';
import type { Pos } from './world';

/** In cells from the corner of the entrance's cell; `y` is up, the steps go down away from us. `mouth`: where they pass under the
 *  house, `sill`: how deep they are there (shallow enough that the camera sees the steps and not only the wall beside them). Inside they
 *  go on, steeper, to `floor` at `end`. `lintel`: the top of the opening, over the tallest head (hair and antennas too), `back`: how far back the house reaches. */
export const STAIR = { x0: 0.2, x1: 0.8, top: 0.94, mouth: 0.25, sill: -0.22, steps: 5, floor: -0.66, inner: 6, end: -0.5, lintel: 0.6, back: 0.06, roof: 0.78 } as const;
/** The lit M on its mast over the entrance (cells, `z` in storeys), behind the steps so it never hangs in front of who walks down them. */
export const METRO_SIGN = { x: 0.5, y: 0.2, z: 4.0, r: 0.17 } as const;
/** How deep the steps are (cells up, ≤ 0) at `z` cells from the corner. Feet follow the edges of the steps, so it is a slope. */
export function stairDepth(z: number): number {
  const { top, mouth, sill, floor, end } = STAIR;
  return z >= mouth ? sill * Math.max(0, (top - z) / (top - mouth)) : sill + (floor - sill) * Math.min(1, (mouth - z) / (mouth - end));
}
/** How far below the street somebody at (x, y) cells stands: 0 unless that is on the stairs of a metro cell. */
export function stairsUnder(rows: readonly string[], x: number, y: number): number {
  const cx = Math.floor(x), cy = Math.floor(y);
  if (rows[cy]?.[cx] !== 'S') return 0;
  const u = x - cx, w = y - cy;
  if (w < STAIR.mouth || w > STAIR.top) return 0;
  // Stepping in over a side you come down over a few centimetres, not at once.
  const side = Math.min(1, Math.max(0, Math.min(u - STAIR.x0, STAIR.x1 - u) / 0.08 + 0.5));
  return stairDepth(w) * side;
}

/** The walk down (or up): from the pavement before the first step, down under the house and round to the right, where its wall hides you.
 *  Straight on, your head would go through the back wall. `y` up in cells, `yaw` where you face, `alpha` as the dark takes you. */
export type StairWalk = { x: number; z: number; y: number; yaw: number; alpha: number; down: boolean; /** 0..1 how far down. */ k: number };
const FROM = 1.0, BEND = 0.19, ASIDE = 0.78, GONE = [0.68, 0.77] as const;
/** The way itself, `k` 0..1 from the street: straight down for three quarters, then the turn. */
function wayDown(k: number) {
  const u = Math.max(0, (k - 0.7) / 0.3), x = 0.5 + (ASIDE - 0.5) * (0.4 * u + 0.6 * u * u), z = Math.max(BEND, FROM + ((BEND - FROM) * k) / 0.78);
  return { x, z, y: stairDepth(z) - 0.35 * (x - 0.5) };
}
export function stairWalk(s: SimState, o: Onboard, cell: Pos): StairWalk | null {
  if (o.mode !== 'subway' || o.phase === 'drive') return null;
  const t = onboardK(s, o), down = o.phase === 'in', k = down ? t : 1 - t, p = wayDown(k), a = wayDown(Math.max(0, k - 0.02)), b = wayDown(Math.min(1, k + 0.02)), way = down ? 1 : -1;
  return { x: cell.x + p.x, z: cell.y + p.z, y: p.y, yaw: Math.atan2((b.z - a.z) * way, (b.x - a.x) * way), alpha: Math.min(1, Math.max(0, (GONE[1] - p.x) / (GONE[1] - GONE[0]))), down, k };
}
/** How long the walk takes to watch (seconds), whatever the speed key says; the rules count the same few minutes. */
export const STAIR_SECS = { down: 2.4, up: 1.9 } as const;
export type StairShot = { x: number; y: number; /** How big: times the size of a cell that fills the shot. */ zoom: number; /** 0..1: how much of the shot is this close-up and not the street's own camera. */ k: number };
/** The camera on that walk: it cuts to the entrance from above and closes in as you go down; coming up it lets go into the street again. */
export function stairShot(w: StairWalk, cell: Pos, calm: boolean): StairShot {
  const e = w.k * w.k * (3 - 2 * w.k), back = Math.min(1, Math.max(0, (w.k - 0.05) / 0.45));
  return { x: cell.x + 0.5, y: cell.y + 0.55 - (calm ? 0 : 0.18 * e), zoom: calm ? 1 : 0.9 + 0.35 * e, k: w.down ? 1 : back * back * (3 - 2 * back) };
}
/** The entrance you are going down or coming up (its cell), or null. */
export const stairCell = (o: Onboard | null | undefined): Pos | null => (o?.mode === 'subway' ? { x: Math.floor((o.door.x + 0.5) / 8), y: Math.floor((o.door.y + 0.5) / 8) } : null);
