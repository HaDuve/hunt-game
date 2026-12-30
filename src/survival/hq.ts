// The hunters' HQ (owner, Dec 2026: "Hunter/Megacorp HQ, special building"): one building per run, a whole block, in the
// district where the corp would sit. Pure data and geometry: which district, what stands where inside, who sits where. What
// happens there (the car, the operator, prisoners, rest) is in corp.ts; the model is in dollhouse/hq.ts.
//
//   o a j    o: the operator's room, a: the archive with the camera tapes, j: the cells
//   h h e    h: the hall, e: a way in (east and south)
//   u e .    u: the canteen, where hunters eat and rest; .: the forecourt, where their car parks
import type { DistrictKey } from './city';
import { type Pos, SCALE } from './world';

export const HQ_BLOCK = ['oaj', 'hhe', 'ue.'] as const;
/** Cells per side. */
export const HQ_SIZE = 3;
/** How tall it stands (storeys): over everything but the towers. */
export const HQ_STOREYS = 6;
/** Where the corp would put it, best first. */
const SEAT: DistrictKey[] = ['downtown', 'civic', 'station', 'strip', 'market', 'harbor', 'campus', 'yards', 'underpass', 'riverside', 'suburbs', 'oldtown'];
/** Which of this run's districts has the HQ: never the one you start in. */
export function hqSlot(keys: readonly DistrictKey[], start: number): number {
  const at = keys.map((k, i) => ({ i, n: SEAT.indexOf(k) })).filter((x) => x.i !== start).sort((a, b) => a.n - b.n);
  return at[0].i;
}
/** Blocks it may take the place of: nothing in them that a district would miss (no room, metro, van bay, phone or board). */
export const HQ_OVER = new Set(['tower', 'ministry', 'office', 'solid', 'colonnade', 'ware', 'homes', 'rowHomes', 'dorms', 'labs', 'alley', 'backAlley', 'openLot', 'plaza', 'park', 'containers', 'containerYard', 'sidings', 'freightShed', 'culDeSac', 'timberRow', 'pillars', 'squat', 'stalls', 'pocketPark', 'courtyard']);

const at = (cx: number, cy: number, tx: number, ty: number): Pos => ({ x: cx * SCALE + tx, y: cy * SCALE + ty });
/** Tiles from the block's north-west corner. */
const T = {
  /** The operator's chair, before the screens on the north wall. */
  desk: at(0, 0, 4, 3),
  /** Where you stand to take the tapes off their shelf. */
  tapes: at(1, 0, 4, 2),
  /** Where a hunter hands a prisoner over, in front of the bars. */
  book: at(2, 0, 4, 5),
  /** The operator's round, in order: hall, archive, cells, canteen. */
  round: [at(1, 1, 2, 4), at(1, 0, 4, 5), at(2, 0, 4, 5), at(1, 1, 4, 4), at(0, 2, 4, 3), at(0, 1, 5, 4)],
  /** Places in the canteen: round the table, on the bunk, at the machine. */
  rest: [at(0, 2, 3, 2), at(0, 2, 3, 4), at(0, 2, 1, 1), at(0, 2, 1, 5), at(0, 2, 5, 6), at(0, 2, 6, 2), at(0, 2, 4, 5), at(0, 2, 5, 1)],
};
/** The middle of the bars, in cells from the corner: where prisoners stand (drawn only, nobody walks in there). */
export const HQ_CELLS: readonly (readonly [number, number])[] = [[2.24, 0.32], [2.44, 0.3], [2.64, 0.32]];
/** The HQ's corner cell in a district's rows, or null. */
export function hqAt(rows: readonly string[]): Pos | null {
  for (let y = 1; y < rows.length; y++) { const x = rows[y].indexOf('oaj'); if (x >= 0) return { x, y }; }
  return null;
}
export type HqSpots = { x0: number; y0: number; desk: Pos; tapes: Pos; book: Pos; round: Pos[]; rest: Pos[]; hall: (i: number) => Pos;
  /** On the street in front of each way in: south, then east. */ steps: [Pos, Pos];
  /** The middle of the forecourt: their car's parking spot. */ bay: Pos };
/** Every place in the HQ at corner cell `c`, in the district's tiles. */
export function hqSpots(c: Pos): HqSpots {
  const x0 = c.x * SCALE, y0 = c.y * SCALE, o = (p: Pos): Pos => ({ x: x0 + p.x, y: y0 + p.y });
  return {
    x0, y0, desk: o(T.desk), tapes: o(T.tapes), book: o(T.book), round: T.round.map(o), rest: T.rest.map(o),
    // Ranks across the hall, two tiles apart.
    hall: (i) => o({ x: 3 + (i % 10) * 2, y: SCALE + 2 + (Math.floor(i / 10) % 3) * 2 }),
    steps: [o({ x: SCALE + 4, y: HQ_SIZE * SCALE + 1 }), o({ x: HQ_SIZE * SCALE + 1, y: SCALE + 4 })],
    bay: o({ x: 2.5 * SCALE - 0.5, y: 2.5 * SCALE - 0.5 }),
  };
}
/** Is tile `p` inside the HQ at corner cell `c` (its forecourt is outside)? */
export function inHqAt(c: Pos, p: Pos): boolean {
  const x = Math.floor(p.x / SCALE) - c.x, y = Math.floor(p.y / SCALE) - c.y;
  return x >= 0 && y >= 0 && x < HQ_SIZE && y < HQ_SIZE && HQ_BLOCK[y][x] !== '.';
}
