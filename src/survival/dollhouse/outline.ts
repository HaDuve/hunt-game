// The hover rim of the dollhouse look follows what is drawn: the outer edge of the object's own model as the camera sees it.
// The world camera never turns, so an edge is worked out once per object (model → flat mask → traced loops) and only moves and
// scales with the view after that. Models come from the same functions the town is built with, so the two can't drift apart.
import { ladderPieces, LADDER_BAR } from '../ladder';
import type { Backdoor } from '../door';
import { backdoor } from './backdoor';
import { Clay, withDetail } from './clay';
import { board, metro } from './kerbside';
import { bench, booth, boothDoor, clothesBin, dumpster, dumpsterLid, fountain, terrace, vanShut } from './props';
import { type Facing, PLACES, type PieceId, boxOf } from '../places';
import { cableMast, den } from './rooftops';
import { type Room, ROOMS, fitOut } from './rooms';
import type { Town } from './town';
import { barLooks } from './trades';
import { pegLine, washing } from './washing';

type XY = { x: number; y: number };
/** Closed loops in cell widths on screen, from the screen point of the model's origin. */
export type Loops = XY[][];
/** A round sign the renderer hangs on a prop: its centre and radius, cell units. */
export type Badge = { x: number; y: number; z: number; r: number };

/** Screen pixels per cell width and world height unit (render.ts: a storey, 0.2 / 0.61237 high, is 0.2 cell widths). */
const UP = 0.61237;
/** Mask texels per cell width; loops are smoothed to well under one screen pixel of the model's edge. */
const RES = 256;
let detail = 1;
/** The level of detail the world on screen is built with (render3d.ts). */
export const outlineDetail = (d: number) => { detail = d; };

/** One solid of a model: the box round it, world units. */
export type Body = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };
/** Leaves only the solids of a model that `keep` wants. A solid is whatever hangs together by its faces. */
function only(k: Clay, keep: (b: Body) => boolean) {
  const n = k.pos.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), top = (i: number) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let t = 0; t < k.idx.length; t += 3) { const a = top(k.idx[t]); up[top(k.idx[t + 1])] = a; up[top(k.idx[t + 2])] = a; }
  const bodies = new Map<number, Body>();
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [k.pos[i * 3], k.pos[i * 3 + 1], k.pos[i * 3 + 2]], r = top(i), b = bodies.get(r);
    if (!b) bodies.set(r, { x0: x, y0: y, z0: z, x1: x, y1: y, z1: z });
    else { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.z0 = Math.min(b.z0, z); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); b.z1 = Math.max(b.z1, z); }
  }
  const stays = new Map([...bodies].map(([r, b]) => [r, keep(b)]));
  k.idx = k.idx.filter((_, j) => stays.get(top(k.idx[j - (j % 3)])));
}

/** The outer edges of everything `draw` models, holes filled. */
export function traceModel(draw: (k: Clay) => void, badges: Badge[] = [], keep?: (body: Body) => boolean): Loops {
  const k = new Clay();
  withDetail(detail, () => draw(k));
  if (keep) only(k, keep);
  const P = k.pos, n = P.length / 3, X = new Float32Array(n), Y = new Float32Array(n);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x: number, y: number, r = 0) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
  for (let i = 0; i < n; i++) { X[i] = ((P[i * 3] - P[i * 3 + 2]) / 2) * RES; Y[i] = ((P[i * 3] + P[i * 3 + 2]) / 4 - P[i * 3 + 1] * UP) * RES; grow(X[i], Y[i]); }
  const discs = badges.map((b) => ({ x: ((b.x - b.y) / 2) * RES, y: ((b.x + b.y) / 4 - b.z * UP) * RES, r: b.r * RES }));
  for (const d of discs) grow(d.x, d.y, d.r);
  if (!(x1 > x0)) return [];
  // The mask, with an empty border all round.
  const ox = Math.floor(x0) - 2, oy = Math.floor(y0) - 2, W = Math.ceil(x1) - ox + 3, H = Math.ceil(y1) - oy + 3, m = new Uint8Array(W * H);
  const span = (j: number, a: number, b: number) => { const i0 = Math.ceil(a - 0.5), i1 = Math.floor(b - 0.5); if (i1 >= i0) m.fill(1, j * W + i0, j * W + i1 + 1); };
  for (let t = 0; t < k.idx.length; t += 3) {
    const v = [k.idx[t], k.idx[t + 1], k.idx[t + 2]], [ax, bx, cx] = v.map((i) => X[i] - ox), [ay, by, cy] = v.map((i) => Y[i] - oy);
    // Faces turned away are not drawn (clay.ts into). Screen y runs down, so the ones you see wind the other way round.
    if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) >= 0) continue;
    for (let j = Math.ceil(Math.min(ay, by, cy) - 0.5), e = Math.floor(Math.max(ay, by, cy) - 0.5); j <= e; j++) {
      const y = j + 0.5; let lo = Infinity, hi = -Infinity;
      const cut = (px: number, py: number, qx: number, qy: number) => { if ((py <= y) !== (qy <= y)) { const x = px + ((y - py) * (qx - px)) / (qy - py); lo = Math.min(lo, x); hi = Math.max(hi, x); } };
      cut(ax, ay, bx, by); cut(bx, by, cx, cy); cut(cx, cy, ax, ay);
      if (hi > lo) span(j, lo, hi);
    }
  }
  for (const d of discs) for (let j = Math.ceil(d.y - d.r - oy - 0.5); j + 0.5 <= d.y + d.r - oy; j++) { const h = Math.sqrt(Math.max(0, d.r ** 2 - (j + 0.5 + oy - d.y) ** 2)); span(j, d.x - ox - h, d.x - ox + h); }
  // Everything the outside can't reach is the object: 0 empty, 1 object, 2 outside.
  const stack = [0]; m[0] = 2;
  while (stack.length) {
    const p = stack.pop()!, i = p % W;
    if (i > 0 && !m[p - 1]) { m[p - 1] = 2; stack.push(p - 1); } if (i < W - 1 && !m[p + 1]) { m[p + 1] = 2; stack.push(p + 1); }
    if (p >= W && !m[p - W]) { m[p - W] = 2; stack.push(p - W); } if (p < W * (H - 1) && !m[p + W]) { m[p + W] = 2; stack.push(p + W); }
  }
  const solid = (i: number, j: number) => m[j * W + i] !== 2, seen = new Uint8Array(W * H), out: Loops = [];
  // Walk each outer edge once, the object on the right hand. An edge is started from a texel with nothing above it.
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    if (!solid(i, j) || solid(i, j - 1) || seen[j * W + i]) continue;
    const loop: XY[] = []; let x = i, y = j, d = 0;
    do {
      if (d === 0) seen[y * W + x] = 1;
      loop.push({ x: x + DX[d] / 2, y: y + DY[d] / 2 });
      x += DX[d]; y += DY[d];
      // The two texels ahead of the corner we reached: left and right of the way we are going.
      const l = solid(x + [0, 0, -1, -1][d], y + [-1, 0, 0, -1][d]), r = solid(x + [0, -1, -1, 0][d], y + [0, 0, -1, -1][d]);
      if (l && r) d = (d + 3) % 4; else if (!r) d = (d + 1) % 4;
    } while (x !== i || y !== j || d !== 0);
    // Crumbs (a pin, a cable end) would only be noise.
    const xs = loop.map((q) => q.x), size = loop.length;
    if (size < RES * 0.12 || !xs.length) continue;
    out.push(simplify(loop, 0.7).map((q) => ({ x: (q.x + ox) / RES, y: (q.y + oy) / RES })));
  }
  return out;
}
/** Douglas-Peucker on a closed loop: no point moves further than `eps`. */
function simplify(p: XY[], eps: number): XY[] {
  let far = 0, best = -1;
  p.forEach((q, i) => { const d = Math.hypot(q.x - p[0].x, q.y - p[0].y); if (d > best) { best = d; far = i; } });
  const ring = [...p, p[0]], keep = new Uint8Array(ring.length), todo: [number, number][] = [[0, far], [far, ring.length - 1]];
  keep[0] = keep[far] = 1;
  while (todo.length) {
    const [a, b] = todo.pop()!, A = ring[a], B = ring[b], dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1;
    let at = -1, w = eps;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((ring[i].x - A.x) * dy - (ring[i].y - A.y) * dx) / L; if (d > w) { w = d; at = i; } }
    if (at > 0) { keep[at] = 1; todo.push([a, at], [at, b]); }
  }
  return p.filter((_, i) => keep[i]);
}

/** A street prop's edge, by its cell letter, from its cell's corner. */
export function propOutline(tm: string, x: number, y: number, badges: Badge[]): Loops {
  return traceModel((k) => {
    if (tm === 'b') { dumpster(k, x, y); dumpsterLid(k, x, y); }
    else if (tm === 'T') { booth(k, x, y); boothDoor(k, x, y); } else if (tm === 'B') bench(k, x, y); else if (tm === 'K') clothesBin(k, x, y);
    else if (tm === 'N') board(k, x, y); else if (tm === 'S') metro(k, false);
    else if (tm === 'C') terrace(k, k, x, y, false); else if (tm === 'F') { fountain(k); k.ball(0.5, 1.25 * (0.2 / UP), 0.5, 0.05, 0.12, 0.05, { c: '#ffffff' }); }
  }, badges);
}
/** The courier's van before its bay, from its middle, heading `dir`. */
export const vanOutline = (dir: number) => traceModel((k) => vanShut(k, dir));
/** A den, from its cell's corner. */
export const denOutline = () => traceModel((k) => den(k, '#ffffff', '#ffffff', '#ffffff', 0));
/** A cable mast `h` (world units) tall, from its foot. */
export const mastOutline = (h: number) => traceModel((k) => cableMast(k, 0, h));
/** The backdoor, shut, from the middle of its threshold; turned the way actors.ts hangs it in its wall. */
export const backdoorOutline = (d: Backdoor) => traceModel((k) => k.at([0, 0, 0], () => backdoor(k, !!d.shed), [0, d.nx ? 0 : -Math.PI / 2, 0]));
/** A washing line, `full` or empty, from the middle of its wall's foot. */
export const washlineOutline = (face: 'S' | 'E', full: boolean) => traceModel((k) => k.at([0, 0, 0], () => { pegLine(k); if (full) washing(k); }, [0, face === 'E' ? Math.PI / 2 : 0, 0]));
/** A ladder up a wall `h` high, from its foot on the wall's line. `f`: how far the wall stands (walls down), 1 = all of it. */
export const ladderOutline = (face: 'S' | 'E', h: number, f: number) => traceModel((k) => {
  const { b, d } = LADDER_BAR;
  for (const [a0, a1, y0, y1] of ladderPieces(h)) {
    const u0 = a0 - b, u1 = a1 + b, v0 = Math.max(0, y0 - b) * f, v1 = (y1 + b) * f;
    if (face === 'S') k.box(u0, v0, 0.005, u1, v1, d, { c: '#ffffff', r: 0.001 }); else k.box(0.005, v0, u0, d, v1, u1, { c: '#ffffff', r: 0.001 });
  }
});

let rooms: Town['rooms'] = [], looks = new Map<string, number>();
const traced = new Map<string, Loops>();
/** The rooms of the district on screen (render3d.ts), whose furniture has outlines. */
export const outlineRooms = (r: Town['rooms']) => { rooms = r; looks = barLooks(r); traced.clear(); };
/** The edge of one piece of furniture, from its room cell's corner: every solid of the room that stands in the piece's own
 *  box. Empty for what lies flat (a dance floor) and before the district is built: those keep their box. */
export function pieceOutline(x: number, y: number, piece: PieceId, f: Facing): Loops {
  const key = `${x},${y},${piece}`, had = traced.get(key);
  if (had) return had;
  const r = rooms.find((q) => q.x === x && q.y === y && q.tm !== 'd');
  if (!r || piece === 'floor') return [];
  const m = 0.03, pieces = PLACES[r.kind].pieces, inBox = (id: PieceId, u: number, w: number) => { const [x0, y0, x1, y1] = boxOf(id, f); return u > x0 - m && u < x1 + m && w > y0 - m && w < y1 + m; };
  // The light on the floor round a piece is not the piece, nor is the long counter it stands at.
  const own = boxOf(piece, f), within = (b: Body) => { const w = Math.min(b.x1, own[2] + m) - Math.max(b.x0, own[0] - m), d = Math.min(b.z1, own[3] + m) - Math.max(b.z0, own[1] - m); return w * d >= (b.x1 - b.x0) * (b.z1 - b.z0) * 0.5; };
  const loops = traceModel((k) => fitOut(k, r, (r.room in ROOMS ? r.room : 'i') as Room, f, looks.get(`${x},${y}`) ?? 0, (c) => ({ c })), [],
    (b) => { const u = (b.x0 + b.x1) / 2, w = (b.z0 + b.z1) / 2; return b.y1 > 0.03 && within(b) && pieces.find((id) => inBox(id, u, w)) === piece; });
  traced.set(key, loops);
  return loops;
}
