// The city: four of seven districts per run, built from block templates, linked by gates, subway and vans.
// Each district's layout is fixed (seeded by kind), so players can learn it; which four and where changes per run.
import { Cell, Grid, Pos, SCALE, centre } from './world';

/** Cells per district side: streets every 4th row/column, 3×3 cell blocks between them, and a one-cell ring of buildings
 *  round the edge that the road-out pockets cut into (QA notes). */
export const BLOCKS_X = 5, BLOCKS_Y = 7;
/** The ring of edge buildings, in cells. Streets and blocks start one cell in. */
export const EDGE = 1;
const CW = BLOCKS_X * 4 + 1 + 2 * EDGE, CH = BLOCKS_Y * 4 + 1 + 2 * EDGE;

const T: Record<string, string[][]> = {
  homes: [['HH#', '#.H', 'HH#'], ['H#H', 'H.H', '#b#'], ['#HH', 'H.#', '#HH']],
  // A café with its terrace (playtest feedback): the room (c) with its door onto the umbrella tables (C).
  cafe: [['bc#', 'CdC', 'C.C'], ['C.C', 'CdC', '#cb']],
  office: [['OOO', '#.#', 'OOO'], ['O#O', 'O.O', 'O#O']],
  park: [['PPP', 'PBP', 'PPP'], ['PBP', 'PPP', 'PPP'], ['PPP', 'PPP', 'BPP']],
  fountainPark: [['PPP', 'PFP', 'PBP']],
  plaza: [['B.b', '.F.', '...']],
  alley: [['#.#', '..b', '#.#'], ['#..', '#b#', '..#']],
  solid: [['###', '###', '###'], ['###', '###', '###'], ['##.', '###', '.##']],
  ware: [['WW#', 'W.W', '#WW'], ['###', 'WWW', 'WbW']],
  vanBay: [['###', 'WWW', 'WVW']],
  station: [['#S#', '...', '#.#']],
  // Indoors: a little shop with walls all round and one door to the street.
  shop: [['###', '#i#', '#d#'], ['#d#', '#i#', '###'], ['###', 'di#', '###'], ['###', '#id', '###']],
  cafeIn: [['###', '#c#', '#d#'], ['###', 'dc#', '###']],
  laundromat: [['###', '#l#', '#d#'], ['###', '#ld', '###']],
  library: [['#d#', '#y#', '###'], ['###', 'dy#', '###']],
  shelter: [['###', '#z#', '#d#'], ['###', '#zd', '###']],
  // Fenced gardens: a quiet bench out of sight, a gate to walk in, fences to hop.
  garden: [['fdf', 'fBf', 'fff'], ['fff', 'fBd', 'fff'], ['fff', 'dBf', 'fff']],
  alleyFence: [['#.#', 'f.K', '#.#'], ['#f#', '..T', '#.#']],
  plaza2: [['T.N', '.F.', 'B..'], ['N.b', '.F.', '..K']],
};

export type Side = 'N' | 'E' | 'S' | 'W';
export type Role = 'worker' | 'cleaner' | 'visitor' | 'local';
export type DistrictKey = 'oldtown' | 'downtown' | 'harbor' | 'riverside' | 'market' | 'campus' | 'station';
/** A kind of district (decision 79): seven exist, four are played each run, wired up at random. */
export type DistrictDef = {
  key: DistrictKey; kind: number; name: string; icon: string; blurb: string;
  /** What this district is good for, one line for the briefing and the unlock card. */
  edge: string;
  /** Block template counts (padded with solid blocks). */
  mix: Record<string, number>;
  roles: Role[];
};

export const KINDS: DistrictDef[] = [
  {
    key: 'oldtown', kind: 0, name: 'Old Town', icon: '🏘️', blurb: 'Homes, cafés, friendly locals', edge: 'Friendly faces: couches and food',
    mix: { homes: 9, cafe: 3, park: 2, fountainPark: 1, plaza: 1, alley: 2, station: 1, office: 1, shop: 2, garden: 2, alleyFence: 2, plaza2: 1, cafeIn: 2, laundromat: 1, library: 1, shelter: 1 },
    roles: ['local', 'local', 'local', 'local', 'local', 'local', 'visitor', 'visitor', 'visitor', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'local', 'visitor', 'worker', 'local'],
  },
  {
    key: 'downtown', kind: 1, name: 'Downtown', icon: '🏙️', blurb: 'Offices, busy workers, plazas', edge: 'Crowds to vanish in, vans out',
    mix: { office: 10, cafe: 3, plaza: 1, alley: 2, station: 1, vanBay: 1, park: 1, homes: 1, shop: 2, garden: 1, alleyFence: 2, plaza2: 1, cafeIn: 2, laundromat: 1, library: 2, shelter: 1 },
    roles: ['worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'cleaner', 'visitor', 'visitor', 'visitor', 'local', 'local', 'worker', 'worker'],
  },
  {
    key: 'harbor', kind: 2, name: 'Harbor', icon: '⚓', blurb: 'Warehouses, delivery vans, few eyes', edge: 'Few eyes, many vans',
    mix: { ware: 8, vanBay: 2, alley: 3, homes: 3, cafe: 2, station: 1, plaza: 1, park: 1, shop: 2, garden: 1, alleyFence: 2, plaza2: 1, cafeIn: 1, laundromat: 2, library: 1, shelter: 2 },
    roles: ['worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'local', 'local', 'local', 'visitor', 'worker', 'worker'],
  },
  {
    key: 'riverside', kind: 3, name: 'Riverside', icon: '🌳', blurb: 'Big parks, benches, fountains', edge: 'Water everywhere, hidden benches',
    mix: { park: 10, fountainPark: 2, homes: 5, cafe: 2, alley: 2, plaza: 1, shop: 2, garden: 2, alleyFence: 1, plaza2: 1, cafeIn: 2, laundromat: 1, library: 2, shelter: 1 },
    roles: ['local', 'local', 'local', 'local', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'cleaner', 'cleaner', 'worker', 'worker', 'local', 'visitor', 'local'],
  },
  {
    key: 'market', kind: 4, name: 'Market', icon: '🏮', blurb: 'Stalls, food courts, haggling crowds', edge: 'Food on every corner, loud crowds',
    mix: { cafe: 6, cafeIn: 3, shop: 4, plaza: 2, plaza2: 2, alley: 3, homes: 4, laundromat: 1, garden: 1, alleyFence: 2, fountainPark: 1, station: 1, shelter: 1, vanBay: 1 },
    roles: ['visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'local', 'local', 'local', 'local', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'visitor', 'local', 'visitor'],
  },
  {
    key: 'campus', kind: 5, name: 'Campus', icon: '🎓', blurb: 'Libraries, lawns, students', edge: 'Quiet libraries, lawns to nap on',
    mix: { library: 4, park: 5, fountainPark: 1, office: 3, cafe: 3, cafeIn: 2, homes: 3, garden: 2, plaza: 1, plaza2: 1, alley: 1, alleyFence: 1, laundromat: 1, shop: 1 },
    roles: ['visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'local', 'local', 'local', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'visitor', 'visitor'],
  },
  {
    key: 'station', kind: 6, name: 'Central Station', icon: '🚉', blurb: 'Platforms, shelters, night trains', edge: 'Metro hub, shelters and vans',
    mix: { station: 2, vanBay: 2, ware: 3, office: 3, plaza: 2, plaza2: 2, shelter: 2, alley: 3, alleyFence: 2, cafe: 2, shop: 2, laundromat: 1, homes: 2, cafeIn: 1 },
    roles: ['worker', 'worker', 'worker', 'worker', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'cleaner', 'cleaner', 'cleaner', 'local', 'local', 'worker', 'visitor'],
  },
];
export const kindOf = (k: DistrictKey) => KINDS.find((d) => d.key === k)!;
/** The four you start with; the other three are unlocked between runs. */
export const STARTER: DistrictKey[] = ['oldtown', 'downtown', 'harbor', 'riverside'];

/** Four map slots and the roads between them. Which district sits where changes every run. */
const SLOTS: { map: Pos; gates: Partial<Record<Side, number>> }[] = [
  { map: { x: 0.32, y: 0.5 }, gates: { N: 1, E: 2, S: 3 } },
  { map: { x: 0.58, y: 0.18 }, gates: { S: 0, E: 2 } },
  { map: { x: 0.78, y: 0.55 }, gates: { W: 0, N: 1, S: 3 } },
  { map: { x: 0.42, y: 0.84 }, gates: { N: 0, E: 2 } },
];

/** Roads out (QA notes): three on each side that has a neighbour, each a one-cell pocket cut into the edge buildings,
 *  opening onto the border street at a quarter, half and three quarters of the way along. */
const lanes = (n: number) => [Math.round(n * 0.2), Math.round(n * 0.5), Math.round(n * 0.8)].map((k) => EDGE + k);
const IW = CW - 2 * EDGE, IH = CH - 2 * EDGE;
export const GATES: Record<Side, Pos[]> = {
  N: lanes(IW - 1).map((x) => ({ x, y: 0 })), S: lanes(IW - 1).map((x) => ({ x, y: CH - 1 })),
  W: lanes(IH - 1).map((y) => ({ x: 0, y })), E: lanes(IH - 1).map((y) => ({ x: CW - 1, y })),
};
/** The middle road out on each side. */
export const GATE_CELL: Record<Side, Pos> = { N: GATES.N[1], S: GATES.S[1], W: GATES.W[1], E: GATES.E[1] };
/** Which way is out on each side, in cells. */
export const OUTWARD: Record<Side, Pos> = { N: { x: 0, y: -1 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 }, E: { x: 1, y: 0 } };
/** The border street cell a pocket opens onto. */
export const gateStreet = (side: Side, lane: number): Pos => ({ x: GATES[side][lane].x - OUTWARD[side].x, y: GATES[side][lane].y - OUTWARD[side].y });
export const OPPOSITE: Record<Side, Side> = { N: 'S', S: 'N', E: 'W', W: 'E' };

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function layout(def: DistrictDef, gates: Partial<Record<Side, number>>): string[] {
  // Seeded by kind, so a district looks the same every run and players can learn it.
  const r = rng(1234 + def.kind * 977);
  const blocks: string[] = [];
  for (const [k, n] of Object.entries(def.mix)) for (let i = 0; i < n; i++) blocks.push(k);
  while (blocks.length < BLOCKS_X * BLOCKS_Y) blocks.push('solid');
  for (let i = blocks.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  }
  const inside = (x: number, y: number) => x >= EDGE && y >= EDGE && x < CW - EDGE && y < CH - EDGE;
  const g: Cell[][] = Array.from({ length: CH }, (_, y) => Array.from({ length: CW }, (_, x) => (inside(x, y) && ((x - EDGE) % 4 === 0 || (y - EDGE) % 4 === 0) ? '.' : '#') as Cell));
  blocks.forEach((kind, i) => {
    const bx = i % BLOCKS_X, by = Math.floor(i / BLOCKS_X);
    const opts = T[kind];
    const t = opts[Math.floor(r() * opts.length)];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) g[EDGE + by * 4 + 1 + y][EDGE + bx * 4 + 1 + x] = t[y][x] as Cell;
  });
  for (const side of Object.keys(gates) as Side[]) for (const c of GATES[side]) g[c.y][c.x] = 'G';
  return g.map((row) => row.join(''));
}

export type District = DistrictDef & {
  /** Index in CITY this run (0..3). */
  id: number;
  gates: Partial<Record<Side, number>>;
  /** Position on the city map, 0..1. */
  map: Pos;
  grid: Grid; streets: Pos[]; patrol: Pos[]; hasSubway: boolean; hasVans: boolean;
};

// Busier streets: each district's cast plays twice over (different homes, jobs and parks).
for (const d of KINDS) d.roles = [...d.roles, ...d.roles.slice(0, Math.ceil(d.roles.length / 2))];

/** This run's four districts, by slot. Rebuilt in place by buildCity so every import sees the same array. */
export const CITY: District[] = [];
/** Walking links, each once. */
export const ROADS: [number, number][] = [];
export const SUBWAY: number[] = [];
const grids = new Map<string, Grid>();
/** Lay out this run's city: four district kinds in slot order, optionally mirrored left to right. */
export function buildCity(keys: DistrictKey[], mirror = false) {
  const flip: Record<Side, Side> = mirror ? { N: 'N', S: 'S', E: 'W', W: 'E' } : { N: 'N', S: 'S', E: 'E', W: 'W' };
  CITY.length = 0; ROADS.length = 0; SUBWAY.length = 0;
  keys.forEach((key, id) => {
    const def = kindOf(key), slot = SLOTS[id];
    const gates: Partial<Record<Side, number>> = {};
    for (const [side, to] of Object.entries(slot.gates) as [Side, number][]) gates[flip[side]] = to;
    const sig = `${key}|${Object.keys(gates).sort().join('')}`;
    let grid = grids.get(sig);
    if (!grid) { grid = new Grid(layout(def, gates)); grids.set(sig, grid); }
    const streets = grid.spots('.');
    CITY.push({
      ...def, id, gates, grid, streets,
      map: { x: mirror ? 1 - slot.map.x : slot.map.x, y: slot.map.y },
      patrol: [...streets, ...grid.spots('P')],
      hasSubway: grid.cells('S').length > 0,
      hasVans: grid.cells('V').length > 0,
    });
  });
  for (const d of CITY) for (const to of Object.values(d.gates)) if (to! > d.id) ROADS.push([d.id, to!]);
  for (const d of CITY) if (d.hasSubway) SUBWAY.push(d.id);
}
buildCity(STARTER);

/** Where you arrive in district `to` when you come from `from` on foot: on the street in front of the matching road in
 *  (the same lane you left by), never inside the pocket, so you don't walk straight back out. */
export function gateArrival(to: number, from: number, lane = 1): Pos {
  const d = CITY[to];
  const side = (Object.keys(d.gates) as Side[]).find((k) => d.gates[k] === from) ?? 'N';
  return d.grid.nearestWalkable(centre(gateStreet(side, lane)));
}
/** The road out at tile `p`: its side and lane, or null. */
export const gateAt = (d: number, p: Pos): { side: Side; lane: number } | null => {
  const c = { x: Math.floor(p.x / SCALE), y: Math.floor(p.y / SCALE) };
  for (const side of Object.keys(GATES) as Side[]) {
    if (CITY[d].gates[side] === undefined) continue;
    const lane = GATES[side].findIndex((k) => k.x === c.x && k.y === c.y);
    if (lane >= 0) return { side, lane };
  }
  return null;
};
export const sideOfGate = (d: number, p: Pos): Side | null => gateAt(d, p)?.side ?? null;
/** How far into a road-out pocket tile `p` is, 0 at the street to 1 at the far end (QA notes: 0.75 sets off). */
export function gateDepth(d: number, p: Pos): number {
  const at = gateAt(d, p);
  if (!at) return 0;
  const o = OUTWARD[at.side], c = GATES[at.side][at.lane];
  // Tiles walked past the pocket's open edge, counting the one you stand on.
  const lx = Math.floor(p.x) - c.x * SCALE, ly = Math.floor(p.y) - c.y * SCALE;
  const k = o.x > 0 ? lx + 1 : o.x < 0 ? SCALE - lx : o.y > 0 ? ly + 1 : SCALE - ly;
  return k / SCALE;
}
