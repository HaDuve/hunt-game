// The ground a hunter watches (decision 319), for the setting that shows it: rays from the hunter in every direction, each cut
// short at the first wall, fence or closed door, by the same tiles the rules' line of sight reads. Pure reads, no drawing.
import { Grid, Pos, SCALE } from './world';

/** Rays all the way round. */
export const AREA_RAYS = 240;
/** Where each ray from `p` ends, in tiles from it, at most `far`. `over`: from up on a roof, where no wall is in the way. */
export function watchRays(g: Grid, p: Pos, far: number, over = false): Float32Array {
  const out = new Float32Array(AREA_RAYS).fill(far);
  if (over) return out;
  // From the middle of their tile, as the rules look. In a doorway they see out both ways.
  const x = Math.round(p.x) + 0.5, y = Math.round(p.y) + 0.5, own = g.cellAt(p) === 'd', cx = Math.floor(x / SCALE), cy = Math.floor(y / SCALE);
  for (let i = 0; i < AREA_RAYS; i++) {
    const a = (i / AREA_RAYS) * Math.PI * 2, dx = Math.cos(a) * 0.5, dy = Math.sin(a) * 0.5;
    let qx = x, qy = y;
    for (let d = 0.5; d < far; d += 0.5) {
      qx += dx; qy += dy;
      if (g.blocksSight({ x: qx, y: qy }) && !(own && Math.floor(qx / SCALE) === cx && Math.floor(qy / SCALE) === cy)) { out[i] = d; break; }
    }
  }
  return out;
}
/** Of all rays only the ones within `half` of `face` (radians): a lamp's light. */
export function wedge(rays: Float32Array, face: number, half: number): Float32Array {
  return rays.map((d, i) => { const a = Math.abs((i / AREA_RAYS) * Math.PI * 2 - face) % (Math.PI * 2); return Math.min(a, Math.PI * 2 - a) <= half ? d : 0; });
}
const cache = new Map<number, { g: Grid; at: number; far: number; over: boolean; rays: Float32Array }>();
/** `watchRays` for a hunter on screen: cast again only when they are on another tile or see further. */
export function raysOf(id: number, g: Grid, p: Pos, far: number, over: boolean): Float32Array {
  const at = g.key({ x: Math.round(p.x), y: Math.round(p.y) }), c = cache.get(id);
  if (c && c.g === g && c.at === at && c.over === over && Math.abs(c.far - far) < 0.5) return c.rays;
  const rays = watchRays(g, p, far, over);
  cache.set(id, { g, at, far, over, rays });
  return rays;
}
