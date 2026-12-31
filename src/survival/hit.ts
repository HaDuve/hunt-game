// Pointing at things (QA, Dec 2026: "make the ladders themselves interactable, not the tile on which they stand").
// Every object you can use in the street or on a roof has a hit shape made from its own drawn model: the boxes its prop
// function draws (props share them with the 3D scene, so 2D and 3D agree), a ladder's rails up the wall, a cable's mast
// and line. Hover, taps, the Act/controller glow and its rim all use that shape, not the
// ground cell the object stands on. Places that are the floor itself (a park's grass, a room, a gap between roofs) keep
// the tile.
import { METRO_SIGN } from './stairs';
import type { Pos } from './world';
import { SCALE, cellOf } from './world';
import type { District } from './city';
import { type Facing, PIECES, PLACES, ROOM_SPOTS, type PieceId, type PlaceKind, boxOf } from './places';
import { VEH, bayCurb, partCorners } from './traffic';
import { DEN, type Roofs, cableAt } from './roofs';
import { type View, propBoxes, toScreen, wallStands } from './render';
import type { Backdoor } from './door';
import { LINES, type WashLine } from './washline';
import { DOOR } from './endfilm';
import { INTERIOR } from './props';
import { dollhouse } from './dollhouse/look';
import { type Badge, type Loops, backdoorOutline, denOutline, ladderOutline, mastOutline, pieceOutline, propOutline, vanOutline, washlineOutline } from './dollhouse/outline';

/** A box in cell units on the ground, `b` and `h` its base and height in stories (the same as render.ts `box`). */
export type HitBox = { x0: number; y0: number; x1: number; y1: number; b: number; h: number };
/** A point in cell units, `z` in stories. */
export type P3 = { x: number; y: number; z: number };
/** Who the object is to the rules: `spot` and, for roof gear, its id (`dest`). `p` is the tile its steps are asked for. */
export type ObjRef = { spot: string; p: Pos; dest?: number; /** A room's piece of furniture. */ piece?: PieceId };
export type HitObj = ObjRef & {
  /** 'street': usable from the street; 'roof': only up there, on roof island `island`. */
  level: 'street' | 'roof'; island: number;
  /** One convex part each (a hull of its points on screen): a prop is one part, a cable its mast plus its line. */
  parts: P3[][];
  /** Draw order (bigger is in front), as the renderer sorts it. */
  depth: number;
  /** Dollhouse look: the drawn model's own edge and the point (cell units, stories) it is measured from. Made on first use.
   *  `whole`: the edge is also what a pointer hits (props; gear keeps its wider parts, a rail is too thin to point at). */
  art?: () => { at: P3; loops: Loops }; whole?: boolean;
};

/** Street objects drawn as props in their cell, and the spot name the rules give them (sim.ts spotsNear). */
export const PROP_SPOT: Record<string, string> = { F: 'fountain', b: 'bin', T: 'phone', N: 'board', K: 'clothes', B: 'bench', S: 'subway', V: 'van', C: 'cafe' };
/** Spots that are an object with a shape: pointing at the ground they stand on does nothing. The rest (park grass, rooms,
 *  the sidewalk) are the floor itself, so the tile is the thing. */
const PROP_SPOTS = new Set(Object.values(PROP_SPOT));
export const OBJECT_SPOTS = new Set([...Object.values(PROP_SPOT), 'ladder', 'cable', 'den', 'clue', 'bags', 'line', 'exit', 'tapes']);

const corners = (b: HitBox): P3[] => {
  const out: P3[] = [];
  for (const z of [b.b, b.b + b.h]) for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) out.push({ x, y, z });
  return out;
};
/** The centre of cell (x, y) as a tile: what spotsNear is asked for a cell's prop. */
export const cellTile = (x: number, y: number): Pos => ({ x: x * SCALE + SCALE / 2, y: y * SCALE + SCALE / 2 });

/** Ladder rails as the renderers draw them (decision 177): two rails a little off the wall, from the street to the roof
 *  edge and a little over it, 0.09 cell either side of the foot. */
export function ladderBox(l: Roofs['ladders'][number], storeys: number): HitBox {
  const u = (l.face === 'S' ? l.foot.x : l.foot.y) / SCALE, w = 0.11, wall = (l.face === 'S' ? l.cell.y : l.cell.x) + 1;
  return l.face === 'S'
    ? { x0: u - w, x1: u + w, y0: wall, y1: wall + 0.06, b: 0, h: storeys + 0.3 }
    : { x0: wall, x1: wall + 0.06, y0: u - w, y1: u + w, b: 0, h: storeys + 0.3 };
}

/** One storey in world units (render3d.ts SH). */
const SH = 0.2 / 0.61237;
const once = <T>(make: () => T) => { let v: T | undefined; return () => (v ??= make()); };
/** The round signs the renderer hangs on a prop (render.ts scene3D, dollhouse look; sized as render3d.ts draws them). */
const badgesOf = (tm: string): Badge[] => {
  const r = (size: number) => size * 0.675 * (43 / 48);
  return tm === 'T' ? [{ x: 0.5, y: 0.5, z: 3.37 * SH, r: r(0.14) }] : tm === 'K' ? [{ x: 0.57, y: 0.55, z: 1.85 * SH, r: r(0.13) }] : tm === 'S' ? [{ x: METRO_SIGN.x, y: METRO_SIGN.y, z: METRO_SIGN.z * SH, r: r(METRO_SIGN.r) }] : [];
};
/** A ladder's edge sinks with its wall, so it is traced again when the wall has moved. */
function ladderArt(d: District, l: Roofs['ladders'][number], storeys: number) {
  let f = -1, loops: Loops = [];
  const at = l.face === 'S' ? { x: l.foot.x / SCALE, y: l.cell.y + 1, z: 0 } : { x: l.cell.x + 1, y: l.foot.y / SCALE, z: 0 };
  return () => { const now = Math.round(wallStands(d, l.cell.x, l.cell.y) * 50) / 50; if (now !== f) { f = now; loops = f < 0.02 ? [] : ladderOutline(l.face, storeys * SH, f); } return { at, loops }; };
}
/** The sagging line as one thin closed loop, in cell widths on screen from the mast's foot. */
function lineLoop(c: Roofs['cables'][number]): XY[] {
  const n = 16, t = 0.0085 * 0.61237, up: XY[] = [], down: XY[] = [], fx = c.from.x / SCALE, fy = c.from.y / SCALE;
  for (let i = 0; i <= n; i++) { const q = cableAt(c, i / n), x = (q.x - fx - (q.y - fy)) / 2, y = (q.x - fx + q.y - fy) / 4 - (q.h - c.fromH) * 0.2; up.push({ x, y: y - t }); down.unshift({ x, y: y + t }); }
  return [...up, ...down];
}
/** The courier van of bay (x, y), where it stands (traffic.ts bayCurb): its body and cab as two boxes. */
function vanObject(d: District, x: number, y: number): HitObj {
  const at = bayCurb(d.id, { x, y }), { len, wid } = VEH.van, w = wid / 2 + 0.2, part = (a0: number, a1: number, h: number): P3[] => partCorners(at.pos, at.dir, { a0, a1, c0: -w, c1: w, b: 0, h, top: '', side: '' }).flatMap((q) => [{ ...q, z: 0 }, { ...q, z: h }]);
  const c = { x: (at.pos.x + 0.5) / SCALE, y: (at.pos.y + 0.5) / SCALE };
  return { spot: 'van', p: cellTile(x, y), level: 'street', island: -1, parts: [part(-len / 2 - 0.1, len / 2, 1.28)], depth: c.x + c.y, whole: true, art: once(() => ({ at: { ...c, z: 0 }, loops: vanOutline(at.dir) })) };
}
const cache = new WeakMap<District, HitObj[]>();
/** Every usable object of a district that never moves: street props, then roof gear (ladders count twice: climb from the
 *  street, climb down from their roof). Built once per district. */
export function staticObjects(d: District, R: Roofs): HitObj[] {
  const hit = cache.get(d);
  if (hit) return hit;
  const out: HitObj[] = [], rows = d.grid.rows;
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
    const spot = PROP_SPOT[rows[y][x]];
    if (!spot) continue;
    // The van you hide in stands in the street before its bay.
    if (spot === 'van') { out.push(vanObject(d, x, y)); continue; }
    const boxes = propBoxes(d, x, y);
    if (!boxes.length) continue;
    out.push({ spot, p: cellTile(x, y), level: 'street', island: -1, parts: [boxes.flatMap(corners)], depth: x + y + 1, whole: true, art: once(() => ({ at: { x, y, z: 0 }, loops: propOutline(rows[y][x], x, y, badgesOf(rows[y][x])) })) });
  }
  const st = (c: Pos) => R.h[c.y * R.CW + c.x] ?? 0;
  for (const l of R.ladders) {
    const part = corners(ladderBox(l, st(l.cell))), depth = l.cell.x + l.cell.y + 1.45, art = ladderArt(d, l, st(l.cell));
    out.push({ spot: 'ladder', dest: l.id, p: l.foot, level: 'street', island: -1, parts: [part], depth, art });
    out.push({ spot: 'ladder', dest: l.id, p: l.top, level: 'roof', island: l.island, parts: [part], depth, art });
  }
  for (const c of R.cables) {
    // The mast you set off from, and the line down from it (you grab it at the top; the low end is the landing).
    const a = cableAt(c, 0), fc = { x: c.from.x / SCALE, y: c.from.y / SCALE }, m = 0.08;
    const parts: P3[][] = [corners({ x0: fc.x - m, x1: fc.x + m, y0: fc.y - m, y1: fc.y + m, b: c.fromH, h: a.h - c.fromH + 0.25 })];
    const n = 6;
    for (let i = 0; i < n; i++) {
      const p = cableAt(c, (i / n) * 0.6), q = cableAt(c, ((i + 1) / n) * 0.6), t = 0.12;
      parts.push([{ x: p.x, y: p.y, z: p.h - t }, { x: p.x, y: p.y, z: p.h + t }, { x: q.x, y: q.y, z: q.h - t }, { x: q.x, y: q.y, z: q.h + t }]);
    }
    out.push({ spot: 'cable', dest: c.id, p: c.from, level: 'roof', island: c.island, parts, depth: c.fromCell.x + c.fromCell.y + 1.6, art: once(() => ({ at: { ...fc, z: c.fromH }, loops: [...mastOutline((a.h - c.fromH) * SH), lineLoop(c)] })) });
  }
  const bed = once(denOutline);
  for (const n of R.dens) {
    const { x, y } = n.cell, b = st(n.cell);
    out.push({ spot: 'den', dest: n.id, p: n.at, level: 'roof', island: n.island, parts: [corners({ x0: x + DEN.x0, y0: y + DEN.y0, x1: x + DEN.x1, y1: y + DEN.y1, b, h: 1.15 })], depth: x + y + 1.5, whole: true, art: () => ({ at: { x, y, z: b }, loops: bed() }) });
  }
  cache.set(d, out);
  return out;
}

/** A clue's dead drop (render.ts deadDrop): a small case on the ground. */
export function clueObject(at: Pos): HitObj {
  const c = { x: (at.x + 0.5) / SCALE, y: (at.y + 0.5) / SCALE }, r = 0.12;
  return { spot: 'clue', p: at, level: 'street', island: -1, parts: [corners({ x0: c.x - r, x1: c.x + r, y0: c.y - r, y1: c.y + r, b: 0, h: 0.5 })], depth: c.x + c.y };
}

let lastDoor: { d: Backdoor; o: HitObj } | null = null;
/** The backdoor in its wall (dollhouse/backdoor.ts): frame, lintel and leaf, and the shed where it has one. `at`: the street
 *  tile before it, which is what the rules call the exit. */
export function doorObject(d: Backdoor, at: Pos): HitObj {
  if (lastDoor?.d === d) return lastDoor.o;
  const w = DOOR.half + 0.075, back = d.shed ? -0.41 : 0, out = 0.17, h = (DOOR.h + (d.shed ? 0.29 : 0.12)) / SH;
  const box = d.nx ? { x0: d.x + back, x1: d.x + out, y0: d.y - w, y1: d.y + w } : { x0: d.x - w, x1: d.x + w, y0: d.y + back, y1: d.y + out };
  const o: HitObj = { spot: 'exit', p: at, level: 'street', island: -1, parts: [corners({ ...box, b: 0, h })], depth: d.x + d.y, whole: true, art: once(() => ({ at: { x: d.x, y: d.y, z: 0 }, loops: backdoorOutline(d) })) };
  lastDoor = { d, o };
  return o;
}

/** The pieces of the room at cell (x, y) (decision 223): only those of the room you are in can be pointed at. `at`: where
 *  you stand for each. */
export function roomObjects(spot: string, kind: PlaceKind, x: number, y: number, f: Facing): HitObj[] {
  return PLACES[kind].pieces.map((piece) => {
    const [x0, y0, x1, y1] = boxOf(piece, f), h = PIECES[piece].box[4];
    return { spot, piece, p: cellTile(x, y), level: 'street', island: -1, parts: [corners({ x0: x + x0, x1: x + x1, y0: y + y0, y1: y + y1, b: 0, h })], depth: x + y + (x0 + x1 + y0 + y1) / 2, art: () => ({ at: { x, y, z: 0 }, loops: pieceOutline(x, y, piece, f) }) };
  });
}
/** The one laundry bag on a laundromat's floor (dollhouse/toys.ts `laundry`). */
export function bagObject(at: Pos): HitObj {
  const c = { x: (at.x + 0.5) / SCALE, y: (at.y + 0.5) / SCALE }, r = 0.12;
  return { spot: 'bags', p: at, level: 'street', island: -1, parts: [corners({ x0: c.x - r, x1: c.x + r, y0: c.y - r, y1: c.y + r, b: 0, h: 0.24 })], depth: c.x + c.y };
}

/** The shelf with the camera tapes in the hunters' HQ (dollhouse/hq.ts), used from tile `at`. */
export function shelfObject(at: Pos): HitObj {
  const c = cellOf(at), [x0, y0, x1, y1] = INTERIOR.a[0];
  return { spot: 'tapes', p: at, level: 'street', island: -1, parts: [corners({ x0: c.x + x0, x1: c.x + x1, y0: c.y + y0, y1: c.y + y1, b: 0, h: 1.6 })], depth: c.x + c.y + (x0 + y0 + x1 + y1) / 2 };
}

const hung = new Map<string, HitObj>();
/** A washing line on its wall, `full` or empty (dollhouse/washing.ts). */
export function lineObject(q: WashLine, full: boolean): HitObj {
  const key = `${q.x},${q.y},${q.face},${q.at.x},${full}`, had = hung.get(key);
  if (had) return had;
  const [a, b] = LINES.span, d = LINES.out + 0.03, low = (LINES.high - (full ? 0.25 : 0.13)) / SH, h = (LINES.high + 0.03) / SH - low;
  const box = q.face === 'S' ? { x0: q.x + a, x1: q.x + b, y0: q.y + 1, y1: q.y + 1 + d } : { x0: q.x + 1, x1: q.x + 1 + d, y0: q.y + a, y1: q.y + b }, at = q.face === 'S' ? { x: q.x + 0.5, y: q.y + 1, z: 0 } : { x: q.x + 1, y: q.y + 0.5, z: 0 };
  const o: HitObj = { spot: 'line', p: q.at, level: 'street', island: -1, parts: [corners({ ...box, b: low, h })], depth: at.x + at.y + 0.1, whole: true, art: once(() => ({ at, loops: washlineOutline(q.face, full) })) };
  hung.set(key, o);
  return o;
}

/** The objects you can use from where you stand: street ones from the street, your own roof's gear up there. */
export function objectsFor(all: HitObj[], onRoof: boolean, island: number): HitObj[] {
  return all.filter((o) => (onRoof ? o.level === 'roof' && o.island === island : o.level === 'street'));
}

type XY = { x: number; y: number };
/** Screen point of a model point (render.ts: a storey is 0.2 cell widths up). */
export const project = (v: View, q: P3): XY => { const p = toScreen(v, q.x, q.y); return { x: p.x, y: p.y - q.z * v.tw * 0.2 }; };
/** Convex hull (monotone chain), counter-clockwise on screen. */
export function hull(pts: XY[]): XY[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: XY, a: XY, b: XY) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: XY[] = [], hi: XY[] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}
/** An object's outline on screen: the edge of its drawn model in the dollhouse look, else one convex polygon per part. */
export const silhouette = (v: View, o: HitObj): XY[][] => {
  if (!o.art || !dollhouse()) return hulls(v, o);
  const { at, loops } = o.art(), p = project(v, at);
  if (!loops.length) return hulls(v, o);
  return loops.map((l) => l.map((q) => ({ x: p.x + q.x * v.tw, y: p.y + q.y * v.tw })));
};
const hulls = (v: View, o: HitObj): XY[][] => o.parts.map((part) => hull(part.map((q) => project(v, q))));

/** How far (px) point `pt` is outside polygon `poly` (0 inside). */
export function outside(poly: XY[], pt: XY): number {
  if (poly.length < 3) return poly.reduce((m, q) => Math.min(m, Math.hypot(q.x - pt.x, q.y - pt.y)), Infinity);
  let inside = false, best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1, k = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / L));
    best = Math.min(best, Math.hypot(a.x + dx * k - pt.x, a.y + dy * k - pt.y));
  }
  return inside ? 0 : best;
}

/** How far (px) `pt` is outside an object's outline: 0 on it, Infinity far off. */
function offBy(v: View, o: HitObj, pt: XY): number {
  const q = project(v, o.parts[0][0]), far = v.tw * 6;
  if (Math.abs(q.x - pt.x) > far || Math.abs(q.y - pt.y) > far) return Infinity;
  let d = Infinity;
  for (const poly of hulls(v, o)) d = Math.min(d, outside(poly, pt));
  // The drawn edge decides where there is one; it is only traced for things the pointer is near.
  if (o.whole && dollhouse() && d < v.tw * 0.5) { d = Infinity; for (const poly of silhouette(v, o)) d = Math.min(d, outside(poly, pt)); }
  return d;
}
/** The object drawn under screen point `pt`: the front-most one whose outline holds it, or failing that the closest
 *  outline within `pad` px (a finger is wider than a ladder rail). Null over nothing usable. */
export function objectAt(v: View, objs: HitObj[], pt: XY, pad: number): HitObj | null {
  return objectsAt(v, objs, pt, pad)[0]?.o ?? null;
}

/** Every object drawn under `pt` (within `pad` px of its outline), front-most first; one hit squarely (`d` 0) beats a near miss. */
export function objectsAt(v: View, objs: HitObj[], pt: XY, pad: number): { o: HitObj; d: number }[] {
  const out: { o: HitObj; d: number }[] = [];
  for (const o of objs) { const d = offBy(v, o, pt); if (d <= pad) out.push({ o, d }); }
  return out.sort((a, b) => a.d - b.d || b.o.depth - a.o.depth);
}
/** How far (cells) ground point `c` is from what an object stands on: 0 on it. A cable is its mast. */
export function groundGap(o: HitObj, c: XY): number {
  const xs = o.parts[0].map((q) => q.x), ys = o.parts[0].map((q) => q.y);
  return Math.hypot(Math.max(Math.min(...xs) - c.x, 0, c.x - Math.max(...xs)), Math.max(Math.min(...ys) - c.y, 0, c.y - Math.max(...ys)));
}
/** How far (px) `pt` is outside somebody drawn with their feet at `feet`: 0 on them. A figure is about 28 px
 *  tall and 12 wide at 64 px a cell; `scale`: the zoom, 1 there. */
export function offBody(feet: XY, pt: XY, scale: number): number {
  const y = Math.max(feet.y - 23 * scale, Math.min(feet.y - 5 * scale, pt.y));
  return Math.max(0, Math.hypot(feet.x - pt.x, y - pt.y) - 6 * scale);
}

/** Does spot option `x` (sim.ts spotsNear) belong to object `ref`? Its flow holds only those. */
export function belongs(ref: ObjRef, x: { spot: string; at: Pos; dest?: number; piece?: PieceId }): boolean {
  if (x.spot !== ref.spot) return false;
  if (ref.piece || ROOM_SPOTS.has(ref.spot)) return !ref.piece || x.piece === ref.piece;
  if (ref.dest !== undefined) return x.dest === ref.dest;
  // Things without an id (dead drops) are told apart by where they are; a cell's prop is its cell's only one.
  if (!PROP_SPOTS.has(ref.spot)) return Math.abs(x.at.x - ref.p.x) + Math.abs(x.at.y - ref.p.y) < 2;
  return true;
}

/** The object a spot option is, given the tile it was found from (for Act and the controller). */
export function refOf(x: { spot: string; at: Pos; dest?: number; piece?: PieceId }, from: Pos): ObjRef {
  if (x.piece) { const c = cellOf(from); return { spot: x.spot, p: cellTile(c.x, c.y), piece: x.piece }; }
  if (!PROP_SPOTS.has(x.spot)) return { spot: x.spot, p: x.at, dest: x.dest };
  const c = cellOf(from);
  return { spot: x.spot, p: cellTile(c.x, c.y) };
}
/** The hit object a reference names. A dead drop has no id: matched by where it is. */
export function findObject(objs: HitObj[], ref: ObjRef, clues: Pos[] = []): HitObj | null {
  const same = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 2;
  if (ref.spot === 'clue') { const c = clues.find((q) => same(q, ref.p)); return c ? clueObject(c) : null; }
  return objs.find((o) => o.spot === ref.spot && o.piece === ref.piece && (ref.dest !== undefined && o.dest !== undefined ? o.dest === ref.dest : same(o.p, ref.p))) ?? null;
}
