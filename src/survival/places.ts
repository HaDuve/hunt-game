// Indoor places (decision 223): what each room is, when it is open, which pieces of furniture you can use in it and who works
// there. One rule runs through it: what glows works now, what is dark gives nothing. The rules that use this are in sim.ts,
// the words of each step in flow.ts, the glow itself in render3d.ts and dollhouse/rooms.ts.
import { hash } from './props';
import type { SpotKind, SpotVerb } from './sim';

/** Opening hours [from, to), wrapping past midnight. */
export type Hours = readonly [number, number];
export type PlaceKind = 'shop' | 'cornerShop' | 'kiosk' | 'coffeeKiosk' | 'ticketHall' | 'arcade' | 'cafe' | 'cafeIn' | 'bakery' | 'lobbyBar' | 'foodHall' | 'club'
  | 'boutique' | 'library' | 'lectureHall' | 'courthouse' | 'laundromat' | 'shelter' | 'soupKitchen';
export type PieceId = 'shelves' | 'rack' | 'tap' | 'snacks' | 'bars' | 'magazines' | 'tickets' | 'cabinet' | 'stool' | 'window' | 'restroom' | 'oven' | 'trays' | 'jacket' | 'floor'
  | 'machine' | 'sink' | 'bench' | 'table' | 'papers' | 'computer' | 'board' | 'lectern' | 'backrow' | 'records' | 'beds' | 'soup' | 'water' | 'clothes';
export type Job = 'barista' | 'server' | 'clerk' | 'attendant' | 'librarian' | 'lecturer' | 'volunteer';
export type Place = { hours: Hours; pieces: readonly PieceId[]; job: Job; shift?: Hours; /** Where whoever works there stands (u, v), when it isn't the usual spot of their job. */ post?: readonly [number, number] };

const DAY: Hours = [0, 24];
/** Three pieces at most in one room, so a finger can tell them apart. */
export const PLACES: Record<PlaceKind, Place> = {
  shop: { hours: [7, 21], pieces: ['shelves', 'tap', 'snacks'], job: 'clerk' },
  cornerShop: { hours: [7, 21], pieces: ['shelves', 'tap', 'snacks'], job: 'clerk' },
  kiosk: { hours: [6, 24], pieces: ['magazines', 'tap', 'bars'], job: 'clerk' },
  coffeeKiosk: { hours: [6, 24], pieces: ['stool', 'window', 'restroom'], job: 'barista' },
  ticketHall: { hours: [6, 24], pieces: ['shelves', 'tap', 'tickets'], job: 'clerk' },
  arcade: { hours: [12, 2], pieces: ['shelves', 'tap', 'cabinet'], job: 'clerk' },
  boutique: { hours: [10, 20], pieces: ['shelves', 'rack'], job: 'clerk' },
  cafe: { hours: [7, 22], pieces: ['stool', 'window', 'restroom'], job: 'barista' },
  cafeIn: { hours: [7, 22], pieces: ['stool', 'window', 'restroom'], job: 'barista' },
  bakery: { hours: [5, 14], pieces: ['stool', 'oven', 'restroom'], job: 'barista' },
  lobbyBar: { hours: [16, 1], pieces: ['stool', 'jacket', 'restroom'], job: 'barista' },
  foodHall: { hours: [11, 23], pieces: ['stool', 'trays', 'restroom'], job: 'barista' },
  club: { hours: [20, 4], pieces: ['stool', 'floor', 'restroom'], job: 'barista' },
  library: { hours: [9, 20], pieces: ['table', 'papers', 'computer'], job: 'librarian' },
  lectureHall: { hours: [9, 18], pieces: ['backrow', 'board', 'lectern'], job: 'lecturer', post: [0.31, 0.44] },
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
 *  room rule leaves it: `self` still works in a closed room with nobody in it. `turned`: its box is measured along the way to
 *  the street (see `turn`), so it can stand in the front area by the door. `seat`: the point you use it from (measured
 *  as its box is), when that is not simply the nearest free tile. `sit`: what you sit on there. */
export type Piece = { verbs: readonly SpotVerb[]; box: readonly [number, number, number, number, number]; self?: boolean; turned?: boolean; seat?: readonly [number, number]; sit?: Sit;
  /** From which sides (around.ts Side4), when somebody else needs one. */ sides?: readonly (0 | 1 | 2 | 3)[] };
/** A place to sit as it is built (cells; `hip`, `from` and `face` measured as the piece's box is): where your hips go, how high it is, the way
 *  you look, and the free floor you sit down from. You use the piece from there, so you never walk through the seat to get onto it (seat.ts). */
export type Sit = { hip: readonly [number, number]; h: number; face: readonly [number, number]; from: readonly [number, number] };
export type Box = readonly [number, number, number, number];
/** A room and the front area before it are one space, two cells long: u runs from the back wall (0) through the front area
 *  (1 to 2) out to the street, v across it from the tall wall (0) to the low one (1). `f` is the way the door faces. */
export type Facing = readonly [number, number];
export const turn = (u: number, v: number, f: Facing): [number, number] => (f[0] === 1 ? [u, v] : f[1] === 1 ? [v, u] : f[0] === -1 ? [1 - u, v] : [v, 1 - u]);
export function turnBox([u0, v0, u1, v1]: Box, f: Facing): [number, number, number, number] {
  const a = turn(u0, v0, f), b = turn(u1, v1, f);
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
}
/** A piece's box from its room cell's corner, whichever way the door faces. */
export const boxOf = (id: PieceId, f: Facing) => { const { box, turned } = PIECES[id], b: Box = [box[0], box[1], box[2], box[3]]; return turned ? turnBox(b, f) : b; };
export const PIECES: Record<PieceId, Piece> = {
  // Left of the counter, so neither it nor the clerk stands before you.
  shelves: { verbs: ['browse'], box: [0.08, 0.08, 0.92, 0.22, 1], seat: [0.3, 0.34] },
  rack: { verbs: ['shoplift'], box: [1.14, 0.07, 1.6, 0.26, 1.1], self: true, turned: true },
  magazines: { verbs: ['browse'], box: [1.12, 0.07, 1.72, 0.22, 1], turned: true },
  tap: { verbs: ['tap'], box: [0.05, 0.32, 0.17, 0.52, 0.75], self: true },
  snacks: { verbs: ['snack'], box: [1.14, 0.07, 1.52, 0.22, 1], self: true, turned: true },
  bars: { verbs: ['snack'], box: [0.1, 0.62, 0.34, 0.86, 0.45], self: true },
  tickets: { verbs: ['ticket'], box: [1.14, 0.07, 1.36, 0.24, 1.1], self: true, turned: true },
  cabinet: { verbs: ['play'], box: [1.14, 0.07, 1.34, 0.24, 1.1], self: true, turned: true },
  stool: { verbs: ['sit', 'order', 'leftovers'], box: [0.26, 0.42, 0.42, 0.6, 0.5], sit: { hip: [0.34, 0.51], h: 0.16, face: [0, 1], from: [0.34, 0.67] } },
  window: { verbs: ['watch'], box: [1.6, 0.08, 1.92, 0.32, 0.8], turned: true, sit: { hip: [1.69, 0.19], h: 0.1, face: [1, 0], from: [1.69, 0.35] } },
  oven: { verbs: ['bread'], box: [0.7, 0.58, 0.96, 0.92, 0.9] },
  trays: { verbs: ['trays'], box: [1.16, 0.08, 1.78, 0.26, 0.6], turned: true },
  jacket: { verbs: ['jacket'], box: [1.6, 0.1, 1.78, 0.28, 1.45], turned: true },
  floor: { verbs: ['crowd'], box: [0.62, 0.14, 1.94, 0.92, 0.1], turned: true, seat: [1.19, 0.5] },
  restroom: { verbs: ['restroom'], box: [0.66, 0.04, 0.92, 0.1, 1.6], self: true },
  machine: { verbs: ['dryer'], box: [0.1, 0.08, 0.27, 0.25, 0.9], self: true },
  sink: { verbs: ['sink'], box: [0.05, 0.38, 0.18, 0.58, 0.75], self: true },
  bench: { verbs: ['sit', 'nap'], box: [1.14, 0.08, 1.64, 0.26, 0.5], self: true, turned: true, sit: { hip: [1.44, 0.17], h: 0.12, face: [0, 1], from: [1.44, 0.35] } },
  table: { verbs: ['sit', 'nap'], box: [0.45, 0.4, 0.85, 0.62, 0.6], self: true, sit: { hip: [0.35, 0.51], h: 0.14, face: [1, 0], from: [0.35, 0.67] } },
  backrow: { verbs: ['crowd'], box: [1.64, 0.1, 1.9, 0.64, 0.6], turned: true, sit: { hip: [1.82, 0.55], h: 0.09, face: [-1, 0], from: [1.8, 0.7] } },
  papers: { verbs: ['news'], box: [1.16, 0.06, 1.46, 0.2, 1], self: true, turned: true },
  board: { verbs: ['news'], box: [0.16, 0.04, 0.42, 0.13, 1], self: true, turned: true },
  lectern: { verbs: ['jack'], box: [0.22, 0.68, 0.38, 0.86, 0.8], self: true, turned: true },
  computer: { verbs: ['jack'], box: [0.64, 0.05, 0.9, 0.17, 0.8], self: true },
  records: { verbs: ['records'], box: [0.64, 0.05, 0.9, 0.17, 0.8], self: true },
  beds: { verbs: ['bed'], box: [0.1, 0.12, 0.55, 0.9, 0.4], self: true },
  clothes: { verbs: ['swap'], box: [0.1, 0.12, 0.45, 0.9, 0.4], self: true },
  // The volunteer stands behind the pot.
  soup: { verbs: ['soup'], box: [0.6, 0.3, 0.9, 0.5, 0.9], sides: [0, 1, 2] },
  water: { verbs: ['sink'], box: [1.14, 0.08, 1.36, 0.24, 0.9], self: true, turned: true },
};
/** The shelter's beds (cells): where each starts across the room, where they end, half their width, how high you lie, and how far in a pillow is. */
export const BEDS_AT = [0.12, 0.42, 0.72] as const, BED = { foot: 0.55, half: 0.09, h: 0.1, pillow: 0.17 } as const;
/** The middle of the bed you get in the shelter at cell column `x`: the one with the teal blanket, which `blanket` (dollhouse/rooms.ts) lays over you. */
export const yourBed = (x: number) => BEDS_AT[(3 - (x % 3)) % 3] + BED.half;
/** Where you stand to use a piece of the room whose cell has column `x` (cells from its corner), or null: the nearest free tile will do. */
export function pieceFrom(id: PieceId, f: Facing, x: number): readonly [number, number] | null {
  if (id === 'beds') return [BED.foot + 0.12, yourBed(x)];
  const { seat, sit, turned } = PIECES[id], q = sit?.from ?? seat;
  return q ? (turned ? turn(q[0], q[1], f) : q) : null;
}
/** The seat of a piece on the map, in the room at cell (`x`, `y`): see `Sit`. */
export function sitOf(id: PieceId, f: Facing, x: number, y: number): { hip: { x: number; y: number }; front: { x: number; y: number }; yaw: number; h: number } | null {
  const { sit, turned } = PIECES[id];
  if (!sit) return null;
  const at = ([u, v]: readonly [number, number]) => { const [a, b] = turned ? turn(u, v, f) : [u, v]; return { x: x + a, y: y + b }; };
  const hip = at(sit.hip), to = at([sit.hip[0] + sit.face[0], sit.hip[1] + sit.face[1]]);
  return { hip, front: at(sit.from), yaw: Math.atan2(to.y - hip.y, to.x - hip.x), h: sit.h };
}
/** The alarm panel on the tall wall by the street door: its middle, `y` in cells up. */
export const ALARM_PANEL = { u: 1.88, v: 0.06, y: 0.3 };
/** The window by the street. */
const PANE: Box = [1.93, 0.06, 1.97, 0.36];
/** What a guest does: dance, listen to a lecture, sit over a cup or with a book, sit, or stand at a shelf or a machine. */
export type GuestAct = 'dance' | 'listen' | 'cup' | 'read' | 'sit' | 'browse';
/** How high guests sit for what they do (cells); the others stand. */
export const GUEST_SEAT: Partial<Record<GuestAct, number>> = { cup: 0.14, listen: 0.08, sit: 0.12, read: 0.1 };
/** Where a guest is: along the way to the street like the front area, or (`cell`) in the room's own plain cell units like its
 *  furniture. `to`: the point they look at, in the same units. */
export type GuestSpot = readonly [number, number, GuestAct, { cell?: boolean; to: readonly [number, number] }?];
/** Two at the first table; a café with a second table has two more. Nobody sits in the way to the restroom. */
const TABLE: GuestSpot[] = [[0.82, 0.45, 'cup', { cell: true, to: [0.83, 0.3] }], [0.66, 0.31, 'cup', { cell: true, to: [0.83, 0.3] }]];
const TABLES: GuestSpot[] = [...TABLE, [0.66, 0.75, 'cup', { cell: true, to: [0.83, 0.74] }], [0.82, 0.89, 'cup', { cell: true, to: [0.83, 0.74] }]];
/** One at the long shelf, between you and the clerk. */
const SHOPPER: GuestSpot = [0.56, 0.31, 'browse', { cell: true, to: [0.56, 0.1] }];
const SHOP: Fit = { people: [SHOPPER, [1.6, 0.34, 'browse', { to: [1.6, 0.1] }]], turned: [PANE, [1.14, 0.07, 1.52, 0.22], [1.68, 0.1, 1.8, 0.22], [1.2, 0.77, 1.62, 0.9]] };
const CAFE: Fit = { people: TABLES, turned: [PANE, [1.78, 0.1, 1.9, 0.28], [1.15, 0.07, 1.4, 0.2], [1.14, 0.78, 1.26, 0.9]] };
/** What stands in a place besides its room's own furniture (props.ts INTERIOR): solid boxes in `turned` units. `room`
 *  replaces the room's own furniture (plain cell units). `people`: guests who are there while it is open, drawn and solid;
 *  they never want to talk (brushoff.ts). dollhouse/fronts.ts draws all of it. */
export type Fit = { turned: readonly Box[]; room?: readonly Box[]; people?: readonly GuestSpot[] };
export const FITS: Record<PlaceKind, Fit> = {
  shop: SHOP, cornerShop: SHOP,
  kiosk: { people: [SHOPPER, [1.66, 0.34, 'browse', { to: [1.66, 0.1] }]], turned: [PANE, [1.12, 0.07, 1.72, 0.22], [1.5, 0.78, 1.62, 0.9]] },
  ticketHall: { room: [[0.08, 0.08, 0.92, 0.22]], people: [SHOPPER, [1.6, 0.2, 'sit', { to: [1.6, 0.9] }]], turned: [PANE, [1.14, 0.07, 1.36, 0.24], [1.5, 0.1, 1.84, 0.24], [1.6, 0.78, 1.72, 0.9]] },
  arcade: { room: [[0.08, 0.08, 0.92, 0.22]], people: [[1.54, 0.34, 'browse', { to: [1.54, 0.1] }], [1.79, 0.34, 'browse', { to: [1.79, 0.1] }]], turned: [PANE, [1.14, 0.07, 1.34, 0.24], [1.44, 0.07, 1.64, 0.24], [1.7, 0.07, 1.88, 0.24], [1.3, 0.78, 1.7, 0.9]] },
  // The rail by the door, a tailor's dummy at the window, a table of folded shirts.
  boutique: { people: [SHOPPER], turned: [PANE, [1.14, 0.07, 1.6, 0.26], [1.69, 0.1, 1.83, 0.24], [1.2, 0.77, 1.62, 0.9]] },
  cafe: CAFE, cafeIn: CAFE, coffeeKiosk: CAFE,
  bakery: { people: TABLE, turned: [PANE, [1.14, 0.07, 1.66, 0.22], [1.2, 0.78, 1.5, 0.9]] },
  lobbyBar: { people: TABLE, turned: [PANE, [1.14, 0.1, 1.34, 0.3], [1.42, 0.14, 1.5, 0.24], [1.62, 0.12, 1.76, 0.26], [1.14, 0.78, 1.26, 0.9]] },
  // The cook stands between the wall and the counter with the trays.
  foodHall: { room: [[0.08, 0.1, 0.2, 0.9], [0.26, 0.3, 0.5, 0.38], [0.67, 0.22, 0.83, 0.38], [0.67, 0.62, 0.83, 0.78]], people: TABLE, turned: [PANE, [1.16, 0.08, 1.78, 0.26], [1.5, 0.78, 1.62, 0.9]] },
  club: {
    room: [[0.08, 0.1, 0.2, 0.9]], turned: [[1.64, 0.07, 1.92, 0.33]],
    people: [[0.81, 0.69, 'dance'], [1.06, 0.31, 'dance'], [1.31, 0.19, 'dance'], [1.44, 0.34, 'dance'], [1.06, 0.81, 'dance'], [1.36, 0.7, 'dance'], [1.62, 0.82, 'dance'], [1.81, 0.68, 'dance']],
  },
  library: { people: [[0.62, 0.8, 'read', { cell: true, to: [0.9, 0.95] }], [1.7, 0.2, 'read', { to: [1.7, 0.9] }]], turned: [PANE, [1.16, 0.06, 1.46, 0.2], [1.6, 0.1, 1.8, 0.26], [1.25, 0.78, 1.6, 0.9]] },
  // Four rows of desks and benches facing the screen on the back wall, the aisle along the low side.
  lectureHall: {
    room: [], turned: [PANE, [0.22, 0.68, 0.36, 0.86], [0.5, 0.1, 0.6, 0.62], [0.64, 0.1, 0.74, 0.62], [0.92, 0.1, 0.98, 0.62], [1.03, 0.1, 1.12, 0.62], [1.28, 0.1, 1.34, 0.62], [1.4, 0.1, 1.48, 0.62], [1.66, 0.1, 1.72, 0.62], [1.76, 0.1, 1.88, 0.4]],
    people: [[0.69, 0.18, 'listen'], [0.69, 0.4, 'listen'], [1.07, 0.18, 'listen'], [1.07, 0.55, 'listen'], [1.44, 0.3, 'listen'], [1.44, 0.53, 'listen'], [1.81, 0.19, 'listen'], [1.81, 0.36, 'listen']],
  },
  courthouse: { room: [[0.08, 0.12, 0.22, 0.9], [0.45, 0.4, 0.85, 0.62]], people: [[1.63, 0.2, 'sit', { to: [1.63, 0.9] }], [1.8, 0.2, 'read', { to: [1.8, 0.9] }]], turned: [PANE, [1.16, 0.06, 1.46, 0.2], [1.56, 0.1, 1.86, 0.24], [1.2, 0.78, 1.32, 0.9]] },
  laundromat: { people: [[1.24, 0.19, 'sit', { to: [1.24, 0.9] }], [0.72, 0.34, 'browse', { cell: true, to: [0.72, 0.1] }]], turned: [PANE, [1.16, 0.1, 1.35, 0.24], [1.5, 0.1, 1.62, 0.24], [1.7, 0.07, 1.88, 0.24], [1.3, 0.78, 1.62, 0.9]] },
  shelter: { turned: [PANE, [1.14, 0.08, 1.36, 0.24], [1.5, 0.08, 1.84, 0.26], [1.2, 0.78, 1.45, 0.9]] },
  soupKitchen: { turned: [PANE, [1.14, 0.08, 1.36, 0.24], [1.5, 0.1, 1.86, 0.26], [1.2, 0.78, 1.6, 0.9]] },
};
/** The piece of a room you use for `verb` (the first one that has it). */
export const pieceFor = (k: PlaceKind, verb: SpotVerb): PieceId | null => PLACES[k].pieces.find((p) => PIECES[p].verbs.includes(verb)) ?? null;

export const within = (h: number, [a, b]: Hours) => (a < b ? h >= a && h < b : h >= a || h < b);
/** Open, open for less than an hour more, or closed. */
export type RoomState = 'open' | 'closing' | 'closed';
/** `h`: the hour with its fraction. */
export function stateAt(k: PlaceKind, h: number): RoomState {
  const { hours } = PLACES[k];
  if (!within(h, hours)) return 'closed';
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
