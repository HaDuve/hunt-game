// Indoor places (decision 216): what each room is, when it is open, which pieces of furniture you can use in it and who works
// there. One rule runs through it: what glows works now, what is dark gives nothing. The rules that use this are in sim.ts,
// the words of each step in flow.ts, the glow itself in render3d.ts and dollhouse/rooms.ts.
import { hash } from './props';
import type { SpotKind, SpotVerb } from './sim';

/** Opening hours [from, to), wrapping past midnight. */
export type Hours = readonly [number, number];
export type PlaceKind = 'shop' | 'cornerShop' | 'kiosk' | 'coffeeKiosk' | 'ticketHall' | 'arcade' | 'cafe' | 'cafeIn' | 'bakery' | 'lobbyBar' | 'foodHall' | 'club'
  | 'library' | 'lectureHall' | 'courthouse' | 'laundromat' | 'shelter' | 'soupKitchen';
export type PieceId = 'shelves' | 'tap' | 'snacks' | 'magazines' | 'tickets' | 'cabinet' | 'stool' | 'window' | 'restroom' | 'oven' | 'trays' | 'jacket' | 'floor'
  | 'machine' | 'sink' | 'bench' | 'table' | 'papers' | 'computer' | 'backrow' | 'records' | 'beds' | 'soup' | 'water' | 'clothes';
export type Job = 'barista' | 'server' | 'clerk' | 'attendant' | 'librarian' | 'volunteer';
/** `hatch`: water through the hatch in the door while it is closed. */
export type Place = { hours: Hours; pieces: readonly PieceId[]; job: Job; shift?: Hours; hatch?: boolean };

const DAY: Hours = [0, 24];
/** Three pieces at most in one room, so a finger can tell them apart. */
export const PLACES: Record<PlaceKind, Place> = {
  shop: { hours: [7, 21], pieces: ['shelves', 'tap', 'snacks'], job: 'clerk', hatch: true },
  cornerShop: { hours: [7, 21], pieces: ['shelves', 'tap', 'snacks'], job: 'clerk', hatch: true },
  kiosk: { hours: [6, 24], pieces: ['magazines', 'tap', 'snacks'], job: 'clerk' },
  coffeeKiosk: { hours: [6, 24], pieces: ['stool', 'window', 'restroom'], job: 'barista' },
  ticketHall: { hours: [6, 24], pieces: ['shelves', 'tap', 'tickets'], job: 'clerk' },
  arcade: { hours: [12, 2], pieces: ['shelves', 'tap', 'cabinet'], job: 'clerk' },
  cafe: { hours: [7, 22], pieces: ['stool', 'window', 'restroom'], job: 'barista' },
  cafeIn: { hours: [7, 22], pieces: ['stool', 'window', 'restroom'], job: 'barista' },
  bakery: { hours: [5, 14], pieces: ['stool', 'oven', 'restroom'], job: 'barista' },
  lobbyBar: { hours: [16, 1], pieces: ['stool', 'jacket', 'restroom'], job: 'barista' },
  foodHall: { hours: [11, 23], pieces: ['stool', 'trays', 'restroom'], job: 'barista' },
  club: { hours: [20, 4], pieces: ['stool', 'floor', 'restroom'], job: 'barista' },
  library: { hours: [9, 20], pieces: ['table', 'papers', 'computer'], job: 'librarian' },
  lectureHall: { hours: [9, 18], pieces: ['backrow', 'papers', 'computer'], job: 'librarian' },
  courthouse: { hours: [9, 18], pieces: ['table', 'papers', 'records'], job: 'librarian' },
  laundromat: { hours: DAY, pieces: ['machine', 'sink', 'bench'], job: 'attendant', shift: [8, 20] },
  shelter: { hours: DAY, pieces: ['soup', 'beds', 'water'], job: 'volunteer', shift: [10, 21] },
  soupKitchen: { hours: DAY, pieces: ['soup', 'clothes', 'water'], job: 'volunteer', shift: [10, 21] },
};
/** What a room is without a block that says so (a map laid out by hand). */
const BY_CELL: Record<string, PlaceKind> = { i: 'shop', c: 'cafeIn', l: 'laundromat', y: 'library', z: 'shelter' };
/** What the rules call a room's spots, by its cell. */
export const SPOT_OF: Record<string, SpotKind> = { i: 'shop', c: 'cafeIn', l: 'laundry', y: 'library', z: 'shelter' };
export const ROOM_SPOTS: ReadonlySet<string> = new Set(Object.values(SPOT_OF));
/** The kind of a room cell `cell` standing in a block of kind `block`. */
export const kindOf = (cell: string, block?: string): PlaceKind => (block === 'kiosk' && cell === 'c' ? 'coffeeKiosk' : block && block in PLACES ? (block as PlaceKind) : BY_CELL[cell]);

/** A piece: what you do at it, where it stands (cell units: x0, y0, x1, y1, and its height in storeys) and where the back
 *  room rule leaves it: `self` still works in a closed room with nobody in it. */
export type Piece = { verbs: readonly SpotVerb[]; box: readonly [number, number, number, number, number]; self?: boolean };
export const PIECES: Record<PieceId, Piece> = {
  shelves: { verbs: ['browse'], box: [0.08, 0.08, 0.92, 0.22, 1] },
  magazines: { verbs: ['browse'], box: [0.08, 0.08, 0.92, 0.22, 1] },
  tap: { verbs: ['tap'], box: [0.05, 0.32, 0.17, 0.52, 0.75], self: true },
  snacks: { verbs: ['snack'], box: [0.1, 0.62, 0.34, 0.86, 0.45], self: true },
  tickets: { verbs: ['ticket'], box: [0.08, 0.62, 0.3, 0.84, 1.1], self: true },
  cabinet: { verbs: ['play'], box: [0.08, 0.62, 0.3, 0.84, 1.1], self: true },
  stool: { verbs: ['sit', 'order', 'leftovers'], box: [0.26, 0.42, 0.42, 0.6, 0.5] },
  window: { verbs: ['watch'], box: [0.7, 0.58, 0.96, 0.92, 0.8] },
  oven: { verbs: ['bread'], box: [0.7, 0.58, 0.96, 0.92, 0.9] },
  trays: { verbs: ['trays'], box: [0.7, 0.58, 0.96, 0.92, 0.9] },
  jacket: { verbs: ['jacket'], box: [0.7, 0.58, 0.96, 0.92, 0.8] },
  floor: { verbs: ['crowd'], box: [0.36, 0.36, 0.76, 0.76, 0.1] },
  restroom: { verbs: ['restroom'], box: [0.66, 0.04, 0.92, 0.1, 1.3], self: true },
  machine: { verbs: ['dryer'], box: [0.1, 0.08, 0.27, 0.25, 0.9], self: true },
  sink: { verbs: ['sink'], box: [0.05, 0.38, 0.18, 0.58, 0.75], self: true },
  bench: { verbs: ['sit', 'nap'], box: [0.3, 0.6, 0.85, 0.7, 0.4], self: true },
  table: { verbs: ['sit', 'nap'], box: [0.45, 0.4, 0.85, 0.62, 0.6], self: true },
  backrow: { verbs: ['crowd'], box: [0.45, 0.4, 0.85, 0.62, 0.6] },
  papers: { verbs: ['news'], box: [0.3, 0.05, 0.5, 0.13, 0.9], self: true },
  computer: { verbs: ['jack'], box: [0.64, 0.05, 0.9, 0.17, 0.8], self: true },
  records: { verbs: ['records'], box: [0.64, 0.05, 0.9, 0.17, 0.8], self: true },
  beds: { verbs: ['bed'], box: [0.1, 0.12, 0.45, 0.9, 0.4], self: true },
  clothes: { verbs: ['swap'], box: [0.1, 0.12, 0.45, 0.9, 0.4], self: true },
  soup: { verbs: ['soup'], box: [0.6, 0.3, 0.9, 0.5, 0.9] },
  water: { verbs: ['sink'], box: [0.62, 0.72, 0.86, 0.86, 0.6], self: true },
};
/** The piece of a room you use for `verb` (the first one that has it). */
export const pieceFor = (k: PlaceKind, verb: SpotVerb): PieceId | null => PLACES[k].pieces.find((p) => PIECES[p].verbs.includes(verb)) ?? null;

export const within = (h: number, [a, b]: Hours) => (a < b ? h >= a && h < b : h >= a || h < b);
/** Open, open for less than an hour more, closed but for its hatch, or closed. */
export type RoomState = 'open' | 'closing' | 'night' | 'closed';
/** `h`: the hour with its fraction. */
export function stateAt(k: PlaceKind, h: number): RoomState {
  const { hours, hatch } = PLACES[k];
  if (!within(h, hours)) return hatch ? 'night' : 'closed';
  return hours[1] - hours[0] === 24 || (((hours[1] - h) % 24) + 24) % 24 >= 1 ? 'open' : 'closing';
}
export const openAt = (k: PlaceKind, h: number) => within(h, PLACES[k].hours);
/** When whoever works there is at their post. */
export const shiftOf = (k: PlaceKind): Hours => PLACES[k].shift ?? PLACES[k].hours;

/** Beds in a shelter, and how many are still free at hour `h` of the evening that began on day `night`. They go one by one,
 *  the same way for everybody who looks: on 15% of nights the last one is gone before 22:00, on 40% by 02:00. */
export const BEDS = 3;
export function bedsFree(seed: number, x: number, y: number, night: number, h: number): number {
  const at = h < 12 ? h + 24 : h, r = (i: number) => hash(x + night * 13, y + (seed % 997), 860 + i), u = r(2);
  const last = u < 0.15 ? 20.5 + (u / 0.15) * 1.5 : u < 0.4 ? 22 + ((u - 0.15) / 0.25) * 4 : 99;
  return [20 + r(0) * 1.5, 21 + r(1) * 3, last].filter((g) => at < Math.min(g, last)).length;
}
