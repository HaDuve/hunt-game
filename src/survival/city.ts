// The city: four districts built from block templates, linked by gates, subway and vans.
// Layouts are fixed (seeded), so players can learn the city.
import { Cell, Grid, Pos, SCALE, centre } from './world';

/** Cells per district side: streets every 4th row/column, 3×3 cell blocks between them. */
export const BLOCKS_X = 5, BLOCKS_Y = 7;
const CW = BLOCKS_X * 4 + 1, CH = BLOCKS_Y * 4 + 1;

const T: Record<string, string[][]> = {
  homes: [['HH#', '#.H', 'HH#'], ['H#H', 'H.H', '#b#'], ['#HH', 'H.#', '#HH']],
  cafe: [['CC#', 'C.b', '#CC'], ['#C#', 'CCC', 'b.#']],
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
export type DistrictDef = {
  id: number; name: string; icon: string; blurb: string;
  /** Block template counts (padded with solid blocks). */
  mix: Record<string, number>;
  gates: Partial<Record<Side, number>>;
  /** Position on the city map, 0..1. */
  map: Pos;
  roles: ('worker' | 'cleaner' | 'visitor' | 'local')[];
};

export const DISTRICT_DEFS: DistrictDef[] = [
  {
    id: 0, name: 'Old Town', icon: '🏘️', blurb: 'Homes, cafés, friendly locals', map: { x: 0.32, y: 0.5 },
    mix: { homes: 9, cafe: 3, park: 2, fountainPark: 1, plaza: 1, alley: 2, station: 1, office: 1, shop: 2, garden: 2, alleyFence: 2, plaza2: 1, cafeIn: 2, laundromat: 1, library: 1, shelter: 1 },
    gates: { N: 1, E: 2, S: 3 },
    roles: ['local', 'local', 'local', 'local', 'local', 'local', 'visitor', 'visitor', 'visitor', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'local', 'visitor', 'worker', 'local'],
  },
  {
    id: 1, name: 'Downtown', icon: '🏙️', blurb: 'Offices, busy workers, plazas', map: { x: 0.58, y: 0.18 },
    mix: { office: 10, cafe: 3, plaza: 1, alley: 2, station: 1, vanBay: 1, park: 1, homes: 1, shop: 2, garden: 1, alleyFence: 2, plaza2: 1, cafeIn: 2, laundromat: 1, library: 2, shelter: 1 },
    gates: { S: 0, E: 2 },
    roles: ['worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'cleaner', 'visitor', 'visitor', 'visitor', 'local', 'local', 'worker', 'worker'],
  },
  {
    id: 2, name: 'Harbor', icon: '⚓', blurb: 'Warehouses, delivery vans, few eyes', map: { x: 0.78, y: 0.55 },
    mix: { ware: 8, vanBay: 2, alley: 3, homes: 3, cafe: 2, station: 1, plaza: 1, park: 1, shop: 2, garden: 1, alleyFence: 2, plaza2: 1, cafeIn: 1, laundromat: 2, library: 1, shelter: 2 },
    gates: { W: 0, N: 1, S: 3 },
    roles: ['worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'local', 'local', 'local', 'visitor', 'worker', 'worker'],
  },
  {
    id: 3, name: 'Riverside', icon: '🌳', blurb: 'Big parks, benches, fountains', map: { x: 0.42, y: 0.84 },
    mix: { park: 10, fountainPark: 2, homes: 5, cafe: 2, alley: 2, plaza: 1, shop: 2, garden: 2, alleyFence: 1, plaza2: 1, cafeIn: 2, laundromat: 1, library: 2, shelter: 1 },
    gates: { N: 0, E: 2 },
    roles: ['local', 'local', 'local', 'local', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'cleaner', 'cleaner', 'worker', 'worker', 'local', 'visitor', 'local'],
  },
];

/** Gate cell on each side (the middle of the border street). */
export const GATE_CELL: Record<Side, Pos> = {
  N: { x: (CW - 1) / 2, y: 0 }, S: { x: (CW - 1) / 2, y: CH - 1 },
  W: { x: 0, y: 12 }, E: { x: CW - 1, y: 12 },
};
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

function layout(def: DistrictDef): string[] {
  const r = rng(1234 + def.id * 977);
  const blocks: string[] = [];
  for (const [k, n] of Object.entries(def.mix)) for (let i = 0; i < n; i++) blocks.push(k);
  while (blocks.length < BLOCKS_X * BLOCKS_Y) blocks.push('solid');
  for (let i = blocks.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  }
  const g: Cell[][] = Array.from({ length: CH }, (_, y) => Array.from({ length: CW }, (_, x) => (x % 4 === 0 || y % 4 === 0 ? '.' : '#') as Cell));
  blocks.forEach((kind, i) => {
    const bx = i % BLOCKS_X, by = Math.floor(i / BLOCKS_X);
    const opts = T[kind];
    const t = opts[Math.floor(r() * opts.length)];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) g[by * 4 + 1 + y][bx * 4 + 1 + x] = t[y][x] as Cell;
  });
  for (const side of Object.keys(def.gates) as Side[]) {
    const c = GATE_CELL[side];
    g[c.y][c.x] = 'G';
  }
  return g.map((row) => row.join(''));
}

export type District = DistrictDef & { grid: Grid; streets: Pos[]; patrol: Pos[]; hasSubway: boolean; hasVans: boolean };

// Busier streets: each district's cast plays twice over (different homes, jobs and parks).
for (const d of DISTRICT_DEFS) d.roles = [...d.roles, ...d.roles.slice(0, Math.ceil(d.roles.length / 2))];

export const CITY: District[] = DISTRICT_DEFS.map((def) => {
  const grid = new Grid(layout(def));
  const streets = grid.spots('.');
  return {
    ...def, grid, streets,
    patrol: [...streets, ...grid.spots('P')],
    hasSubway: grid.cells('S').length > 0,
    hasVans: grid.cells('V').length > 0,
  };
});

/** Where you arrive in district `to` when you come from `from` on foot. */
export function gateArrival(to: number, from: number): Pos {
  const d = CITY[to];
  const side = (Object.keys(d.gates) as Side[]).find((k) => d.gates[k] === from) ?? 'N';
  return d.grid.nearestWalkable(centre(GATE_CELL[side]));
}
export const sideOfGate = (d: number, p: Pos): Side | null => {
  const c = { x: Math.floor(p.x / SCALE), y: Math.floor(p.y / SCALE) };
  return (Object.keys(GATE_CELL) as Side[]).find((k) => GATE_CELL[k].x === c.x && GATE_CELL[k].y === c.y && CITY[d].gates[k] !== undefined) ?? null;
};
/** Walking links, each once. */
export const ROADS: [number, number][] = [];
for (const d of CITY) for (const to of Object.values(d.gates)) if (to! > d.id) ROADS.push([d.id, to!]);
export const SUBWAY = CITY.filter((d) => d.hasSubway).map((d) => d.id);
