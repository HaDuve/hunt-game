// What the close camera shows (decision 216): the street you can see is lit, the rest falls into the dark, and indoors only
// your room is lit. Pure data, two samples per cell each way; render3d.ts smooths it over the world.
import { HQ, INDOOR, openSides, roomAt, type Cell } from './world';
import { HQ_SIZE, hqAt } from './hq';

/** `far`: cells from you at which the last light goes. `street`, `room`: how much light is left out of sight (0..1), on the street
 *  and round a room you are in (owner: outside darkens, it doesn't disappear). `dim`: light (0..255) in a room whose window you look out of. `ms`: how fast light follows you.
 *  `roof`: how dark it gets out of sight while you are up on a roof (0..1, the street is 1), and `reach`, `storey`: how many cells you see from up there, and how many more for each storey. */
export const SIGHT = { far: 4.4, street: 0.05, room: 0.13, dim: 90, ms: 170, roof: 0.5, reach: 6, storey: 1 } as const;
/** Cells x0..x1, y0..y1 (the far edge not included). */
export type RoomBox = { x0: number; y0: number; x1: number; y1: number };

/** The room at cell (x, y) with its door cell, or null outdoors. */
export function roomBox(rows: string[], x: number, y: number): RoomBox | null {
  // The hunters' HQ is one building: all of its rooms open up at once.
  if (HQ.has(rows[y]?.[x] as Cell)) { const c = hqAt(rows)!; return { x0: c.x, y0: c.y, x1: c.x + HQ_SIZE, y1: c.y + HQ_SIZE }; }
  if (roomAt(rows, x, y) === '') return null;
  // A door stands on the open side of its room (world.ts openSides: N 1, E 2, S 4, W 8), and the room on the open side of its door.
  const door = rows[y][x] === 'd';
  let ox = x, oy = y;
  for (const [dx, dy, bit] of [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]) {
    const c = rows[y + dy]?.[x + dx] as Cell | undefined;
    if (!c || !(openSides(rows, x, y) & bit) || !(door ? INDOOR.has(c) : c === 'd')) continue;
    ox = x + dx; oy = y + dy; break;
  }
  return { x0: Math.min(x, ox), y0: Math.min(y, oy), x1: Math.max(x, ox) + 1, y1: Math.max(y, oy) + 1 };
}

const SOLID = new Set(['#', 'f', 'd', ...INDOOR, ...HQ]);
/** Samples a wall looks toward you for ground you can see: enough to cross one building cell, so the front row is lit and what is behind it isn't. */
const WALL_STEPS = 3;
/** Light per half cell (255 seen, 0 not). `seen(i, j)` says if ground sample (i, j) is in your sight, `blocks(i, j)` if something
 *  you can't see past stands there; `me` is in cells.
 *  You see a building by the ground in front of it: its samples take the light of the first open ground toward you. */
export function sightMap(rows: string[], seen: (i: number, j: number) => boolean, me: { x: number; y: number }, out: Uint8Array, blocks: (i: number, j: number) => boolean = () => false): Uint8Array {
  const W = rows[0].length * 2, H = rows.length * 2, solid = (i: number, j: number) => SOLID.has(rows[j >> 1]?.[i >> 1] ?? '') || blocks(i, j);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let lit = seen(i, j);
    if (!lit && solid(i, j)) {
      const dx = me.x * 2 - i - 0.5, dy = me.y * 2 - j - 0.5, l = Math.hypot(dx, dy) || 1;
      for (let k = 1; k <= WALL_STEPS && k < l + 1 && !lit; k++) {
        const a = Math.floor(i + 0.5 + (dx / l) * k), b = Math.floor(j + 0.5 + (dy / l) * k);
        if (!solid(a, b)) { lit = seen(a, b); break; }
      }
    }
    out[j * W + i] = lit ? 255 : 0;
  }
  return out;
}
/** Cells you see from `h` storeys up: the higher, the further. */
export const roofReach = (h: number) => SIGHT.reach + SIGHT.storey * h;
/** `sightMap` from a roof (`h` storeys up at `me`, cells): every street and every roof no higher than you lies open, as far as
 *  `roofReach`. Only a building taller than you stands in the way: you see its front and nothing behind it. `st`: storeys per cell. */
export function roofSight(st: Uint8Array, CW: number, CH: number, me: { x: number; y: number }, h: number, out: Uint8Array): Uint8Array {
  const W = CW * 2, H = CH * 2, far = roofReach(h), taller = (x: number, y: number) => x >= 0 && y >= 0 && x < CW && y < CH && st[Math.floor(y) * CW + Math.floor(x)] > h + 0.01;
  out.fill(0);
  for (let j = Math.max(0, Math.floor((me.y - far) * 2)); j < Math.min(H, (me.y + far) * 2); j++) for (let i = Math.max(0, Math.floor((me.x - far) * 2)); i < Math.min(W, (me.x + far) * 2); i++) {
    const x = (i + 0.5) / 2, y = (j + 0.5) / 2, l = Math.hypot(me.x - x, me.y - y), dx = (me.x - x) / (l || 1), dy = (me.y - y) / (l || 1);
    if (l > far) continue;
    let at = 0;
    while (at < l && at <= WALL_STEPS / 2 && taller(x + dx * at, y + dy * at)) at += 0.25;
    let open = at >= l || !taller(x + dx * at, y + dy * at);
    for (let k = at; open && k < l; k += 0.2) open = !taller(x + dx * k, y + dy * k);
    if (open) out[j * W + i] = 255;
  }
  return out;
}
/** Turns the light in a room down to a glimmer (you sit at its window and look out). */
export function dimBox(map: Uint8Array, CW: number, r: RoomBox) {
  for (let j = r.y0 * 2; j < r.y1 * 2; j++) for (let i = r.x0 * 2; i < r.x1 * 2; i++) map[j * CW * 2 + i] = Math.min(map[j * CW * 2 + i], SIGHT.dim);
}
/** Light eases to where you look now, so nothing pops as you walk. True while anything still changes. */
export function easeSight(cur: Uint8Array, want: Uint8Array, dt: number): boolean {
  const k = 1 - Math.exp(-dt / SIGHT.ms); let moved = false;
  for (let i = 0; i < cur.length; i++) {
    const d = want[i] - cur[i]; if (!d) continue;
    const s = d * k; cur[i] += Math.abs(s) < 1 ? Math.sign(d) : Math.round(s); moved = true;
  }
  return moved;
}

/** Whether a point stands between the camera and the room you are in, so it would cover the room (indoor audit). The camera is
 *  orthographic, so the way to it is a constant. `pad`: how far the thing reaches round its point. GLSL: `overRoom(p)`. */
export const overRoom = (r: RoomBox, x: number, y: number, z: number, pad = 0) => {
  const D = 0.61237, into = Math.max((x - r.x1 - pad) / D, (y - 0.42 - pad) / 0.5, (z - r.y1 - pad) / D), out = Math.min((x - r.x0 + pad) / D, (y + pad) / 0.5, (z - r.y0 + pad) / D);
  return into > 0.0008 && out > into + 0.03;
};

/** GLSL `overRoom(p)`, 1 for a pixel that would cover the room you are in, and `sightLight(p)`: how much light is left at world point `p` (y up, cells). Needs a `uniform vec2 uGrid` before it, and uSight, uEye, uRoom, uRoomK (render3d.ts U). */
export const SIGHT_GLSL = `uniform sampler2D uSight; uniform vec4 uEye; uniform vec4 uRoom; uniform float uRoomK;
  float overRoom(vec3 p) {
    if (uRoomK <= 0.5) return 0.0;
    vec3 d = vec3(0.61237, 0.5, 0.61237), a = (p - vec3(uRoom.z, 0.42, uRoom.w)) / d, b = (p - vec3(uRoom.x, 0.0, uRoom.y)) / d;
    float into = max(a.x, max(a.y, a.z)), out_ = min(b.x, min(b.y, b.z));
    return step(0.0008, into) * step(into + 0.03, out_);
  }
  float sightLight(vec3 p) {
    if (uEye.z <= 0.0 && uRoomK <= 0.0) return 1.0;
    float r = distance(p.xz, uEye.xy), v = max(texture2D(uSight, p.xz / uGrid).r, 1.0 - smoothstep(0.35, 0.6, r));
    v = smoothstep(0.2, 0.75, v) * (1.0 - smoothstep(uEye.w * 0.6, uEye.w, r));
    vec2 a = p.xz - uRoom.xy - 0.002, b = uRoom.zw - 0.002 - p.xz; // a neighbour's wall stands right on the edge: not part of the room
    float inside = step(0.0, min(min(a.x, a.y), min(b.x, b.y))) * step(p.y, 0.42);
    return mix(mix(1.0, mix(${SIGHT.street.toFixed(3)}, 1.0, v), uEye.z), mix(${SIGHT.room.toFixed(3)}, 1.0, inside), uRoomK);
  }`;
