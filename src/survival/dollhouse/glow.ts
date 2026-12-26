// What glows works, what is dark gives nothing (decision 223). Every vertex of a shop front and a room carries its place's
// hours in the `aOn` attribute (negative, so the neon signs' switch-on hours are left alone), and the shader reads the clock:
// a whole street of shops opens and closes with no redraw. Only the room you are in is told apart piece by piece, by what is
// still left for you to use there.
import { type Facing, PLACES, type PieceId, type PlaceKind, boxOf, stateAt, turnBox } from '../places';

/** `front`: signs, windows and the door frame, bright by day too. `mode`: always there, or only while closed (shutters,
 *  chairs on tables), only while the night hatch is on, only while open. `piece`: 1 to 3, the furniture of that piece. */
export type Tag = { front?: boolean; mode?: 'always' | 'closed' | 'hatch' | 'open'; piece?: number };
const MODES = ['always', 'closed', 'hatch', 'open'];
export function glowCode(kind: PlaceKind, o: Tag = {}): number {
  const { hours: [from, to], hatch } = PLACES[kind];
  return -(1 + from + 32 * to + 1024 * MODES.indexOf(o.mode ?? 'always') + 4096 * (o.front ? 1 : 0) + 8192 * (hatch ? 1 : 0) + 16384 * (o.piece ?? 0));
}
/** Which piece of this room a point of its furniture belongs to (cell units from the room cell's corner, `y` in world
 *  units; `f`: the way its door faces), 1 to 3, or 0. */
export function pieceAt(kind: PlaceKind, f: Facing, x: number, y: number, z: number): number {
  if (y < 0.02) return 0;
  // The walls round the room and its front area belong to nobody.
  const [w0, n0, e0, s0] = turnBox([0, 0, 2, 1], f);
  if (x < w0 + 0.052 || z < n0 + 0.052 || x > e0 - 0.052 || z > s0 - 0.052) return 0;
  return 1 + PLACES[kind].pieces.findIndex((id: PieceId) => { const [x0, y0, x1, y1] = boxOf(id, f), m = 0.05; return x > x0 - m && x < x1 + m && z > y0 - m && z < y1 + m; });
}
/** How brightly a place's sign icon shows: full, flickering in the last hour, half for a night hatch, dark when closed. */
export function signLevel(kind: PlaceKind, hour: number, now: number): number {
  const st = stateAt(kind, hour);
  return st === 'open' ? 1 : st === 'closing' ? (flicker(now / 1000) ? 1 : 0.4) : st === 'night' ? 0.55 : 0.22;
}
/** The same stutter in the shader and here: mostly on, with short dips. */
const flicker = (t: number) => { const v = Math.sin(Math.floor(t * 7) * 12.9898) * 43758.5453; return v - Math.floor(v) > 0.3; };

/** GLSL: `glowRead(aOn, hour, time)` sets gL (how lit, 0..1), gFront, gPiece, and gGone (1: this is not there now). */
export const ROOM_GLOW = `
  uniform float uRoomGlow; uniform vec4 uRoomAt; uniform vec4 uPieces;
  float gL; float gFront; float gPiece; float gGone;
  void glowRead(float on, float h, float tm, vec2 cell) {
    float c = -on - 0.5, from = mod(floor(c), 32.0); c = floor(c / 32.0);
    float to = mod(c, 32.0); c = floor(c / 32.0);
    float mode = mod(c, 4.0); c = floor(c / 4.0);
    gFront = mod(c, 2.0); c = floor(c / 2.0);
    float hatch = mod(c, 2.0); gPiece = floor(c / 2.0);
    bool day = to - from > 23.5;
    float open = day ? 1.0 : from < to ? step(from, h) * (1.0 - step(to, h)) : max(step(from, h), 1.0 - step(to, h));
    gL = open;
    if (gFront > 0.5 && open > 0.5 && !day && mod(to - h + 24.0, 24.0) < 1.0) { float v = sin(floor(tm * 7.0) * 12.9898) * 43758.5453; gL = fract(v) > 0.3 ? 1.0 : 0.4; }
    gGone = mode < 0.5 ? 0.0 : mode < 1.5 ? open : mode < 2.5 ? 1.0 - (1.0 - open) * hatch : 1.0 - open;
    if (mode > 1.5 && mode < 2.5) gL = 1.0;
    if (gPiece > 0.5 && (all(lessThan(abs(cell - uRoomAt.xy), vec2(0.5))) || all(lessThan(abs(cell - uRoomAt.zw), vec2(0.5))))) gL = gPiece < 1.5 ? uPieces.x : gPiece < 2.5 ? uPieces.y : uPieces.z;
  }`;
