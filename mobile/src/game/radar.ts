// The radar view (radio.exe): what the camera frames, and where the labels go (hacking audit, 6). Plain numbers in, plain
// numbers out, so four hunters in any arrangement can be tested without a canvas.
import type { Pos } from '../../../src/survival/world';

/** Street kept round you and the hunters, in cells. */
export const RADAR_PAD = 4;
/** It always pulls back at least this far, even with nobody near. */
export const RADAR_MAX = 0.75;
/** The view never pulls out further than this share of the street zoom: a hunter past it gets an arrow at the edge. */
export const RADAR_MIN = 0.26;
type Room = { w: number; h: number };
type Frame = { /** Centre, in cells. */ cam: Pos; tw: number };

/** Frames you and the hunters, nearest first, for as long as people stay big enough to see. `street`: the tile width you play at. */
export function radarFrame(me: Pos, hunters: readonly Pos[], room: Room, street: number): Frame {
  // The city is drawn isometrically: a cell is half a tile width across and a quarter down, along both diagonals.
  const uv = (c: Pos) => ({ u: c.x - c.y, v: c.x + c.y }), a = uv(me);
  let box = { u0: a.u, u1: a.u, v0: a.v, v1: a.v };
  const fit = (b: typeof box) => Math.min(street * RADAR_MAX, room.w / ((b.u1 - b.u0 + RADAR_PAD) / 2), room.h / ((b.v1 - b.v0 + RADAR_PAD) / 4));
  const near = hunters.map((h) => ({ h, d: Math.hypot(h.x - me.x, h.y - me.y) })).sort((x, y) => x.d - y.d);
  for (const { h } of near) {
    const p = uv(h), b = { u0: Math.min(box.u0, p.u), u1: Math.max(box.u1, p.u), v0: Math.min(box.v0, p.v), v1: Math.max(box.v1, p.v) };
    if (fit(b) >= street * RADAR_MIN) box = b;
  }
  const u = (box.u0 + box.u1) / 2, v = (box.v0 + box.v1) / 2;
  return { cam: { x: (u + v) / 2, y: (v - u) / 2 }, tw: fit(box) };
}

/** A ring on the map and the label it wants: `w` 0 has none. */
export type RadarRing = { x: number; y: number; r: number; w: number };
type Box = { x: number; y: number; w: number; h: number };
const meet = (a: Box, b: Box, gap: number) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
/** Centre of each ring's label, the first in the list chosen first: over its ring, under it, or beside it. It never lies on
 *  another ring or label or leaves `area`; null where there is no such place (the ring alone still marks them). */
export function radarLabels(rings: readonly RadarRing[], h: number, area: Box, gap = 4): (Pos | null)[] {
  const taken: Box[] = [];
  return rings.map((o, i) => {
    if (!o.w) return null;
    const at = [{ x: o.x, y: o.y - o.r - gap - h / 2 }, { x: o.x, y: o.y + o.r + gap + h / 2 }, { x: o.x + o.r + gap + o.w / 2, y: o.y }, { x: o.x - o.r - gap - o.w / 2, y: o.y }];
    for (const c of at) {
      const b = { x: c.x - o.w / 2, y: c.y - h / 2, w: o.w, h };
      if (b.x < area.x || b.y < area.y || b.x + b.w > area.x + area.w || b.y + b.h > area.y + area.h) continue;
      if (taken.some((q) => meet(b, q, gap)) || rings.some((q, j) => j !== i && meet(b, { x: q.x - q.r, y: q.y - q.r, w: 2 * q.r, h: 2 * q.r }, 1))) continue;
      taken.push(b);
      return c;
    }
    return null;
  });
}
