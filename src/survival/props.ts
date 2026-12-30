// What you see is what you get (collision audit, owner Dec 2026): where every drawn thing stands, as boxes in cell units
// (0..1 across a cell), shared by the renderers (which draw them) and the walkable grid (which stamps them solid once, when a
// district is built). Nothing here runs per frame. The test in props.test.ts checks these boxes against what the 3D scene
// really draws, so a prop that moves or grows on screen without moving here fails the build.
import type { Cell } from './world';
import { FITS, type PlaceKind, turnBox } from './places';

/** A box on the ground, in cell units: x0, y0, x1, y1. */
export type Box = readonly [number, number, number, number];

/** A stable 0..1 number per (a, b, c): props are placed with it so every run and every renderer agrees. */
export const hash = (a: number, b: number, c = 0) => {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** The ring of edge buildings, in cells (city.ts EDGE; not imported, since city.ts builds on world.ts, which reads this file). */
const EDGE = 1;
/** Street lamps on block corners (decision 130): 2 on every crossing, 1 every other one, 0.5 every fourth. */
export const lampAt = (x: number, y: number, lamps = 1) => {
  if ((x - EDGE) % 4 !== 0 || (y - EDGE) % 4 !== 0) return false;
  const i = (x - EDGE) / 4, j = (y - EDGE) / 4;
  return lamps >= 2 ? true : lamps < 1 ? i % 2 === 0 && j % 2 === 0 : (i + j) % 2 === 0;
};

const at = (rows: readonly string[], x: number, y: number) => rows[y]?.[x] ?? '';
const INDOOR = 'iclyz';
/** The rooms of the hunters' HQ (world.ts HQ). */
const HQ = 'hoajue';
/** A door that opens into a room (not a garden gate). */
const roomDoor = (rows: readonly string[], x: number, y: number) =>
  at(rows, x, y) === 'd' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => INDOOR.includes(at(rows, x + dx, y + dy) || '_'));
/** Fences next to a bench, a gate or another fence are hedges (decision 67). */
export const isHedge = (rows: readonly string[], x: number, y: number) =>
  [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => ['f', 'B', 'd'].includes(at(rows, x + dx, y + dy)));
/** A fence's runs through the cell centre, joining neighbouring fences, gates and walls (decision 67), as x0, y0, x1, y1. */
export function fenceLinks(rows: readonly string[], x: number, y: number) {
  const joins = (c: string) => c === 'f' || c === 'd' || c === '#';
  let ew = [joins(at(rows, x - 1, y)), joins(at(rows, x + 1, y))], ns = [joins(at(rows, x, y - 1)), joins(at(rows, x, y + 1))];
  if (!ew[0] && !ew[1] && !ns[0] && !ns[1]) ew = [true, true];
  // A lone stub reaches across the whole cell so the run still reads as a fence line.
  if ((ew[0] || ew[1]) && !ns[0] && !ns[1]) ew = [true, true];
  if ((ns[0] || ns[1]) && !ew[0] && !ew[1]) ns = [true, true];
  const segs: [number, number, number, number][] = [];
  if (ew[0] || ew[1]) segs.push([ew[0] ? 0 : 0.5, 0.5, ew[1] ? 1 : 0.5, 0.5]);
  if (ns[0] || ns[1]) segs.push([0.5, ns[0] ? 0 : 0.5, 0.5, ns[1] ? 1 : 0.5]);
  return segs;
}
/** Half the thickness of a fence run: a hedge, or a picket fence's posts (its rails are thinner). */
export const FENCE_HALF = { hedge: 0.13, picket: 0.045 };
/** A garden gate's passage runs north–south when its fence runs east–west. */
export const gateRunsNS = (rows: readonly string[], x: number, y: number) => at(rows, x - 1, y) === 'f' || at(rows, x + 1, y) === 'f';
/** The hedge posts either side of a garden gate's path. */
export const gatePosts = (ns: boolean): Box[] => (ns ? [[0.04, 0.3, 0.26, 0.7], [0.74, 0.3, 0.96, 0.7]] : [[0.3, 0.04, 0.7, 0.26], [0.3, 0.74, 0.7, 0.96]]);

/** A road-out pocket's street sign (render.ts `gateSign`): its pole stands this far from the cell's middle, back toward
 *  the street, on the lane's middle line. People walk round it (owner, Dec 2026: nobody clips through the signs). */
export const GATE_POLE = { back: 0.35, r: 0.035 };
/** Where a pocket's sign pole stands in its cell (cell units), from which edge of the map the cell is on; null if none. */
export function gatePole(rows: readonly string[], x: number, y: number): readonly [number, number] | null {
  if (at(rows, x, y) !== 'G') return null;
  const o = x === 0 ? [-1, 0] : y === 0 ? [0, -1] : x === (rows[0]?.length ?? 0) - 1 ? [1, 0] : y === rows.length - 1 ? [0, 1] : null;
  return o && [0.5 - o[0] * GATE_POLE.back, 0.5 - o[1] * GATE_POLE.back];
}
/** Street furniture with one fixed footprint per cell kind (what the renderers draw at ground level). */
export const FOOT = {
  bench: [0.25, 0.42, 0.75, 0.6],
  dumpster: [0.23, 0.36, 0.9, 0.84],
  fountain: [0.15, 0.15, 0.85, 0.85],
  phone: [0.38, 0.38, 0.62, 0.62],
  board: [0.25, 0.5, 0.75, 0.55],
  clothes: [0.4, 0.4, 0.75, 0.7],
  /** Under the parasol: the table you can't walk through, not the parasol you walk under. Or the noodle cart that stands there (`terraceAt`). */
  cafeTable: [0.2, 0.2, 0.38, 0.38], noodleCart: [0.1, 0.18, 0.6, 0.46],
  van: [0.15, 0.3, 0.85, 0.65],
  subwayRail: [0.15, 0.15, 0.85, 0.25],
  /** The rails down both sides of the steps: you go down from the front, not through them. */
  subwayLeft: [0.15, 0.25, 0.2, 0.86], subwayRight: [0.8, 0.25, 0.85, 0.86],
  subwayPole: [0.84, 0.84, 0.87, 0.87],
  crateA: [0.55, 0.5, 0.85, 0.8],
  crateB: [0.2, 0.6, 0.45, 0.85],
} as const satisfies Record<string, Box>;
/** A street bench as people use it (seat.ts), in cells from its cell's corner: the top of its slats, where hips go when you sit and
 *  lie down, the two places along it (yours first), and where you stand before it. dollhouse/props.ts models it. */
export const BENCH = { h: 0.15, hip: 0.515, seats: [0.6, 0.4], lie: [0.645, 0.53], front: 0.8 } as const;
/** What stands on a café terrace's cell: one in five is a noodle cart, the rest a table at `at` (cells from the corner). `stools`: where
 *  its stools are and which way you sit on each (never with your back to the camera), yours first. dollhouse/props.ts models it, seat.ts sits on it. */
export const TERRACE = { at: 0.29, h: 0.16, front: 0.15 } as const;
export function terraceAt(x: number, y: number): { cart: boolean; stools: readonly { u: number; w: number; yaw: number }[] } {
  if (hash(x, y, 808) < 0.22) return { cart: true, stools: [0.24, 0.46].map((u) => ({ u, w: 0.64, yaw: Math.PI / 2 })) };
  const kind = hash(x, y, 807), spin = (Math.floor(kind * 4) * Math.PI) / 2, c = Math.cos(spin), n = Math.sin(spin);
  const stools = [[-0.2, 0.12], [0.2, 0.16], [0.02, -0.22]].slice(0, kind > 0.6 ? 3 : 2).map(([a, b]) => {
    const du = a * c - b * n, dw = a * n + b * c, side = du - dw >= 0 ? -1 : 1;
    // Side on to the table: the one of the two sides that faces the camera.
    return { u: TERRACE.at + du, w: TERRACE.at + dw, yaw: Math.atan2(-du * side, dw * side) };
  });
  return { cart: false, stools: stools.sort((p, q) => q.u + q.w - p.u - p.w) };
}
/** The phone booth as it is built: its walls in the cell (both ways, its door on the far one), its floor's height, and the middle of the
 *  receiver on its hook (across, up, in). */
export const BOOTH = { a: 0.345, b: 0.655, floor: 0.05, hook: [0.6, 0.51, 0.44] } as const;
/** The van's wheels, along its body from its left end, on its front edge. */
export const VAN_WHEELS = [0.15, 0.55] as const;
/** A planter's corner in its cell (home fronts and office forecourts), and its size. */
export const PLANTERS: Partial<Record<Cell, readonly (readonly [number, number])[]>> = { H: [[0.2, 0.2]], O: [[0.15, 0.6], [0.6, 0.15]] };
export const PLANTER = 0.22;
/** Which crates stand on a warehouse floor cell. */
export const cratesAt = (x: number, y: number) => ({ a: hash(x, y, 13) < 0.5, b: hash(x, y, 14) < 0.4 });
/** Trees in a park cell: one or two, in the middle half. */
export function treesAt(x: number, y: number): { u: number; w: number; seed: number }[] {
  if (hash(x, y, 1) >= 0.85) return [];
  const n = 1 + Math.floor(hash(x, y, 2) * 2), out: { u: number; w: number; seed: number }[] = [];
  for (let i = 0; i < n; i++) out.push({ u: 0.25 + hash(x, y, 20 + i) * 0.5, w: 0.25 + hash(x, y, 30 + i) * 0.5, seed: hash(x, y, 40 + i) });
  return out;
}
/** A park cell's rock and bush, if it has them (the 3D scene draws them). */
export function parkClutter(x: number, y: number): { rock?: { u: number; w: number; r: number }; bush?: { u: number; w: number; r: number } } {
  const h = (i: number) => hash(x, y, 300 + i), out: ReturnType<typeof parkClutter> = {};
  if (h(0) < 0.3) out.rock = { u: 0.15 + h(2) * 0.7, w: 0.15 + h(3) * 0.7, r: 0.05 + h(1) * 0.05 };
  if (h(5) < 0.35) out.bush = { u: 0.15 + h(7) * 0.7, w: 0.15 + h(8) * 0.7, r: 0.09 + h(6) * 0.05 };
  return out;
}
/** Things left against a building's wall on the street side: wheelie bins, boxes, hydrants, sacks, pallets. */
export type WallJunk = 'bin' | 'boxes' | 'hydrant' | 'sacks' | 'pallet';
/** What leans against the wall behind this cell on `side` (0: the building at y-1, 1: the one at x-1), and how far along. */
export function wallJunk(rows: readonly string[], x: number, y: number, side: 0 | 1): { kind: WallJunk; u: number } | null {
  if (!(side === 0 ? at(rows, x, y - 1) === '#' : at(rows, x - 1, y) === '#')) return null;
  const r = hash(x, y, 320 + side), u = 0.15 + hash(x, y, 322 + side) * 0.55;
  const kind: WallJunk | null = r < 0.06 ? 'bin' : r < 0.1 ? 'boxes' : r < 0.125 ? 'hydrant' : r < 0.16 ? 'sacks' : r < 0.19 ? 'pallet' : null;
  return kind && { kind, u };
}
/** Each kind of wall junk's pieces as drawn, along the wall (a0, a1 from u) and out from it (b0, b1); the third sack only
 *  when `hash(x, y, 325) < 0.5`. */
const JUNK: Record<WallJunk, readonly (readonly [number, number, number, number])[]> = {
  bin: [[0, 0.13, 0.02, 0.13], [-0.008, 0.138, 0.012, 0.138]],
  boxes: [[0, 0.14, 0.02, 0.13], [0.17, 0.27, 0.02, 0.1]],
  hydrant: [[0, 0.05, 0.05, 0.1], [-0.007, 0.057, 0.043, 0.107]],
  sacks: [[-0.06, 0.06, 0.02, 0.14], [0.05, 0.15, 0.02, 0.12], [0.005, 0.095, 0.085, 0.175]],
  pallet: [[0, 0.2, 0.02, 0.16]],
};
/** Cells that get wall junk: plain paving and streets, not grass, buildings, rooms or cells with props of their own. */
export function junkCell(rows: readonly string[], x: number, y: number): boolean {
  const t = at(rows, x, y);
  if (t === 'P' || t === 'F' || t === 'B' || t === '#' || INDOOR.includes(t) || HQ.includes(t)) return false;
  if (t === 'd') return false; // a room door is a room; a garden gate is grass
  if (t === 'f' && isHedge(rows, x, y)) return false;
  return !'TNKSVWbBCFHO'.includes(t);
}
/** Furniture inside rooms (seen once the roof lifts). */
export const INTERIOR: Record<string, Box[]> = {
  i: [[0.08, 0.08, 0.92, 0.22], [0.55, 0.5, 0.85, 0.65]],
  c: [[0.08, 0.1, 0.2, 0.9], ...[[0.45, 0.3], [0.75, 0.3], [0.45, 0.7], [0.75, 0.7]].map(([u, w]) => [u - 0.08, w - 0.08, u + 0.08, w + 0.08] as const)],
  l: [...[0, 1, 2, 3].map((i) => [0.1 + i * 0.2, 0.08, 0.27 + i * 0.2, 0.25] as const), [0.3, 0.6, 0.85, 0.7]],
  y: [...[0, 1, 2].map((i) => [0.1, 0.12 + i * 0.28, 0.22, 0.3 + i * 0.28] as const), [0.45, 0.4, 0.85, 0.62]],
  z: [...[0.12, 0.42, 0.72].map((w) => [0.1, w, 0.45, w + 0.18] as const), [0.6, 0.3, 0.9, 0.5]],
  // The hunters' HQ (hq.ts, dollhouse/hq.ts): the operator's desk and the servers, the tape shelves, the bars, the canteen's table,
  // bunk and machine, the lockers in the hall.
  o: [[0.26, 0.13, 0.74, 0.34], [0.13, 0.13, 0.24, 0.5]],
  a: [[0.13, 0.13, 0.86, 0.24]],
  j: [[0.13, 0.13, 0.74, 0.48]],
  u: [[0.13, 0.26, 0.36, 0.6], [0.13, 0.76, 0.48, 0.87], [0.76, 0.13, 0.87, 0.24]],
  h: [],
};
/** The tall rack in the HQ's archive: the one piece of furniture in there you can hide behind. */
export const HQ_RACK: Box = [0.13, 0.51, 0.4, 0.62];

/** Every box a cell's drawn things stand on, in cell units from the cell's corner (a box may reach a little past the cell's
 *  edge, as fence posts do): `emit` is called once per drawn piece, with `screen` set for what also blocks sight (fences). Buildings and room walls are not
 *  here (the grid makes those whole cells and wall strips); street furniture, fences, trees, clutter and furniture are. */
export function cellFootprint(rows: readonly string[], x: number, y: number, lamps: number, emit: (x0: number, y0: number, x1: number, y1: number, screen?: boolean) => void, places?: ReadonlyMap<number, PlaceKind>) {
  const t = at(rows, x, y);
  const put = (b: Box) => emit(b[0], b[1], b[2], b[3]);
  const disc = (u: number, w: number, r: number) => emit(u - r, w - r, u + r, w + r);
  switch (t) {
    case 'B': put(FOOT.bench); break;
    case 'b': put(FOOT.dumpster); break;
    case 'F': put(FOOT.fountain); break;
    case 'T': put(FOOT.phone); break;
    case 'N': put(FOOT.board); break;
    case 'K': put(FOOT.clothes); break;
    case 'C': put(terraceAt(x, y).cart ? FOOT.noodleCart : FOOT.cafeTable); break;
    case 'V': put(FOOT.van); for (const u of VAN_WHEELS) disc(FOOT.van[0] + u, FOOT.van[3], 0.055); break;
    case 'S': put(FOOT.subwayRail); put(FOOT.subwayLeft); put(FOOT.subwayRight); put(FOOT.subwayPole); break;
    case 'W': { const c = cratesAt(x, y); if (c.a) put(FOOT.crateA); if (c.b) put(FOOT.crateB); break; }
    case 'H': case 'O': for (const [u, w] of PLANTERS[t]!) emit(u, w, u + PLANTER, w + PLANTER); break;
    case 'P': {
      for (const tr of treesAt(x, y)) disc(tr.u, tr.w, 0.02);
      const k = parkClutter(x, y);
      if (k.rock) disc(k.rock.u, k.rock.w, k.rock.r);
      if (k.bush) disc(k.bush.u, k.bush.w, k.bush.r);
      break;
    }
    case 'f': {
      const hedge = isHedge(rows, x, y), half = hedge ? FENCE_HALF.hedge : FENCE_HALF.picket;
      for (const [a, b, c, e] of fenceLinks(rows, x, y)) {
        emit(Math.min(a, c) - (a === c ? half : 0), Math.min(b, e) - (b === e ? half : 0), Math.max(a, c) + (a === c ? half : 0), Math.max(b, e) + (b === e ? half : 0), true);
        // A picket fence's end posts stand on the run's ends, so on the cell's edge they reach a little into the next cell.
        if (!hedge) for (const [u, w] of [[a, b], [c, e]]) emit(u - FENCE_HALF.picket, w - FENCE_HALF.picket, u + FENCE_HALF.picket, w + FENCE_HALF.picket, true);
      }
      break;
    }
    case 'G': { const p = gatePole(rows, x, y); if (p) disc(p[0], p[1], GATE_POLE.r); break; }
    case 'd': if (!roomDoor(rows, x, y)) for (const p of gatePosts(gateRunsNS(rows, x, y))) put(p); break;
    default: {
      if (!INTERIOR[t]) break;
      // What a place adds to its room, and the furniture of the front area before it (places.ts FITS).
      const kind = places?.get(y * rows[0].length + x), fit = kind && FITS[kind], door = [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([dx, dy]) => at(rows, x + dx, y + dy) === 'd');
      for (const b of fit?.room ?? INTERIOR[t]) put(b);
      if (t === 'a') emit(HQ_RACK[0], HQ_RACK[1], HQ_RACK[2], HQ_RACK[3], true);
      if (fit && door) for (const b of fit.turned) put(turnBox(b, door as [number, number]));
    }
  }
  if (t === '.' && lampAt(x, y, lamps)) disc(0.15, 0.15, 0.035);
  if (junkCell(rows, x, y)) for (const side of [0, 1] as const) {
    const j = wallJunk(rows, x, y, side);
    if (!j) continue;
    JUNK[j.kind].forEach(([a0, a1, b0, b1], i) => {
      if (j.kind === 'sacks' && i === 2 && hash(x, y, 325) >= 0.5) return;
      if (side === 0) emit(j.u + a0, b0, j.u + a1, b1); else emit(b0, j.u + a0, b1, j.u + a1);
    });
  }
}
