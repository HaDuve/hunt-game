// The city: three to nine of twelve districts per run, built from block templates, linked by roads, the metro and vans.
// Each district's layout is fixed (seeded by kind), so players can learn it; which ones, how many and where changes per run.
// Decision 130: districts sit on a 3×3 street map and a road only ever joins two that touch, so a road out on a
// district's north side always leads to the district drawn north of it. Not every pair that touches has a road (a canal,
// a rail cut or an expressway is in the way); only the metro and the vans skip the map.
import { DISTRICT_NEON } from './neon';
import { Cell, Grid, INDOOR, Pos, RoadAxis, SCALE, centre } from './world';
import { type PlaceKind, kindOf as placeKind } from './places';
import { HQ_BLOCK, HQ_OVER, HQ_SIZE } from './hq';
import { t, localize } from './i18n';

/** Cells per district side: streets every 4th row/column, 3×3 cell blocks between them, and a one-cell ring of buildings
 *  round the edge that the road-out pockets cut into (QA notes). */
export const BLOCKS_X = 5, BLOCKS_Y = 7;
/** The ring of edge buildings, in cells. Streets and blocks start one cell in. */
export const EDGE = 1;
const CW = BLOCKS_X * 4 + 1 + 2 * EDGE, CH = BLOCKS_Y * 4 + 1 + 2 * EDGE;

// Decision 137: every room's door faces south or east (the two walls the camera sees), so you always see where you go in.
// A room has walls of its own, so it can stand on a plaza, a terrace or a lawn; only its door side lets you in.
// Each template is also used transposed (south doors become east ones), so each list counts double.
const T: Record<string, string[][]> = {
  homes: [['HH#', '#.H', 'HH#'], ['H#H', 'H.H', '#b#'], ['#HH', 'H.#', '#HH']],
  // A café with its terrace (playtest feedback): the room (c) with its door onto the umbrella tables (C).
  cafe: [['bc#', 'CdC', 'C.C'], ['CCC', 'cd.', '#Cb']],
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
  shop: [['###', '#i#', '#d#'], ['###', '#id', '###'], ['#.#', '.i.', '#d#'], ['H#H', '#id', 'H#H']],
  cafeIn: [['###', '#c#', '#d#'], ['#C#', '#cd', '#C#']],
  laundromat: [['###', '#l#', '#d#'], ['###', '#ld', '###']],
  boutique: [['###', '#i#', '#d#'], ['###', '#id', '###']],
  library: [['###', '#y#', '#d#'], ['###', '#yd', '#.#']],
  shelter: [['###', '#z#', '#d#'], ['###', '#zd', '###']],
  // Fenced gardens: a quiet bench out of sight, a gate to walk in, fences to hop.
  garden: [['fdf', 'fBf', 'fff'], ['fff', 'fBd', 'fff'], ['fff', 'dBf', 'fff']],
  alleyFence: [['#.#', 'f.K', '#.#'], ['#f#', '..T', '#.#']],
  plaza2: [['T.N', '.F.', 'B..'], ['N.b', '.F.', '..K']],

  // Decision 137: more blocks everyone shares.
  rowHomes: [['HHH', '...', '###'], ['###', 'H.H', 'H.H']],
  courtyard: [['#H#', 'HPH', '#H#'], ['#H#', 'HBH', '#.#']],
  cornerShop: [['H#H', '#i#', 'Hd.'], ['#H#', 'Hi#', '.d#']],
  pocketPark: [['#P#', 'PBP', '#P#'], ['P#P', 'BP.', 'P#P']],
  busStop: [['#.#', 'BTB', '#.#'], ['...', 'BNB', '###']],
  openLot: [['...', '.b.', '...'], ['#..', '..b', '..#']],
  backAlley: [['#b#', '#.#', '#.#'], ['##.', '#.b', '.##']],
  kiosk: [['...', '.i.', '.d.'], ['B..', '.c.', '.d.']],
  cafeCourt: [['#C#', 'CFC', '#C#'], ['C.C', '.F.', 'C.C']],
  walledGarden: [['fff', 'fPd', 'fff'], ['fdf', 'fPf', 'fff']],
  // District blocks (decision 137): only built in the district named in the comment; `LOOK` below draws their buildings.
  // Old Town: half-timber rows, a bakery, a church square.
  timberRow: [['###', 'H.H', '###'], ['#H#', '#.#', '#H#']],
  bakery: [['H#H', '#c#', '#dH'], ['H##', '#cd', 'H##']],
  churchSquare: [['###', '#N#', '.F.'], ['##.', '#.F', '.NB']],
  // Downtown: glass towers, atrium plazas, a lobby coffee bar.
  tower: [['###', '###', '###'], ['###', '###', '##.']],
  atrium: [['O.O', '.F.', 'O.O'], ['OOO', '.F.', 'B.B']],
  lobbyBar: [['OOO', 'Oc#', 'Od#'], ['O#O', '#cd', 'O#O']],
  // Harbor: container stacks, a fish market, a drydock.
  containers: [['###', '.W.', '###'], ['#.#', '#W#', '#.#']],
  fishMarket: [['CCC', 'C.C', 'bWb'], ['CbC', 'W.W', 'CbC']],
  drydock: [['WWW', 'W#W', 'WWW'], ['W#W', 'W#W', 'W.W']],
  // Riverside: boat club, river walk, reed garden.
  boatClub: [['PPP', 'P#P', 'BPF'], ['P#P', 'PPP', 'FPB']],
  riverWalk: [['BPB', '...', 'PFP'], ['P.P', 'B.F', 'P.P']],
  reedGarden: [['fff', 'fBd', 'fPf'], ['fPf', 'fBf', 'fdf']],
  // Market: stall rows, a night market, a food hall.
  stalls: [['CbC', 'C.C', 'CbC'], ['C.C', 'CbC', 'C.C']],
  nightMarket: [['C.C', '.T.', 'C.C'], ['CNC', '...', 'CKC']],
  foodHall: [['#C#', '#c#', '#d#'], ['C##', 'Ccd', 'C##']],
  // Campus: quad, lecture hall, dorms, labs.
  quad: [['P.P', '.F.', 'P.P'], ['PBP', '...', 'PBP']],
  lectureHall: [['###', '#y#', '#d.'], ['#.#', '#yd', '###']],
  dorms: [['HHH', 'H#H', 'HHH'], ['H#H', '...', 'H#H']],
  labs: [['O#O', 'O.O', 'O#O'], ['###', 'O.O', 'OOO']],
  // Central Station: platforms, a ticket hall, a bus depot.
  platform: [['BBB', '...', '###'], ['#.B', '#.B', '#.B']],
  ticketHall: [['#S#', '.i.', '.d.'], ['#.#', 'Si.', '.d.']],
  busDepot: [['WVW', '...', 'BTB'], ['###', 'WVW', '...']],
  // Rail Yards: sidings, freight sheds, a signal box, a container yard.
  sidings: [['###', '...', '###'], ['#.#', '#.#', '#.#']],
  freightShed: [['WWW', '###', 'WWW'], ['W#W', 'W#W', 'W#W']],
  signalBox: [['f#f', 'f.f', 'fbf'], ['fff', '#.b', 'fff']],
  containerYard: [['#.#', '#.#', '#.#'], ['###', 'W.W', '###']],
  // Suburbs: cul-de-sac, backyards, a hedge maze.
  culDeSac: [['H.H', '.F.', 'H.H'], ['HHH', '.B.', 'H.H']],
  backyards: [['HfH', 'fBf', 'HdH'], ['HfH', 'fPd', 'HfH']],
  hedgeMaze: [['f.f', '.B.', 'f.f'], ['ff.', 'fB.', '..f']],
  // Neon Strip: arcade, club, karaoke bar, neon alley.
  arcade: [['###', '#i#', '#d#'], ['###', '#id', '#.#']],
  club: [['#c#', '#d#', 'T.T'], ['##T', 'cd.', '##T']],
  neonAlley: [['#.#', 'T.b', '#.#'], ['#T#', '...', '#b#']],
  // Civic Quarter: ministries, a monument square, a courthouse, a colonnade.
  ministry: [['###', '###', '###'], ['###', '..#', '###']],
  monument: [['.N.', '.F.', 'B.B'], ['B.B', '.F.', '.N.']],
  courthouse: [['###', '#y#', '#d#'], ['###', '#yd', '###']],
  colonnade: [['#.#', '...', '#.#'], ['#B#', '...', '#B#']],
  // Underpass: tent camp, overpass pillars, soup kitchen, a squat.
  tentCamp: [['#.#', '.K.', '#.#'], ['#.#', 'b.K', '#.#']],
  pillars: [['#.#', '.b.', '#.#'], ['#.#', '...', '#.#']],
  soupKitchen: [['###', '#z#', '#d#'], ['#K#', '#zd', '###']],
  squat: [['#H#', '...', 'bKb'], ['H.b', '#.#', 'H.K']],
};
/** How a block's buildings look (decision 137), for the renderers: 0 the district's usual houses. */
export const LOOKS = ['', 'tower', 'container', 'shed', 'stone', 'tent', 'pillar', 'neon', 'timber'] as const;
export type Look = (typeof LOOKS)[number];
const LOOK: Record<string, Look> = {
  timberRow: 'timber', bakery: 'timber', tower: 'tower', lobbyBar: 'tower', containers: 'container', drydock: 'container',
  containerYard: 'container', freightShed: 'shed', sidings: 'shed', signalBox: 'shed', ministry: 'stone', courthouse: 'stone',
  colonnade: 'stone', tentCamp: 'tent', squat: 'tent', pillars: 'pillar', arcade: 'neon', club: 'neon', neonAlley: 'neon',
  labs: 'tower', lectureHall: 'stone', platform: 'shed', boatClub: 'timber',
};
/** Every template and its transpose (decision 137): a south door becomes an east one, so doors stay on the seen sides. */
const VARIANTS: Record<string, string[][]> = Object.fromEntries(Object.entries(T).map(([k, ts]) => {
  const all = [...ts];
  for (const t of ts) { const tr = [0, 1, 2].map((x) => [0, 1, 2].map((y) => t[y][x]).join('')); if (!all.some((u) => u.join() === tr.join())) all.push(tr); }
  return [k, all];
}));
/** Block kinds and their layouts, for tests and the PR's count. */
export const BLOCK_TEMPLATES: Readonly<Record<string, string[][]>> = VARIANTS;

export type Side = 'N' | 'E' | 'S' | 'W';
export type Role = 'worker' | 'cleaner' | 'visitor' | 'local';
export type DistrictKey = 'oldtown' | 'downtown' | 'harbor' | 'riverside' | 'market' | 'campus' | 'station'
  | 'yards' | 'suburbs' | 'strip' | 'civic' | 'underpass';
/** A kind of district (decisions 79, 130): twelve exist, three to nine are played each run. */
export type DistrictDef = {
  key: DistrictKey; kind: number;
  /** Its colour on the city map (#54): a neon outline, distinct from every other kind. */
  color: string; name: string; icon: string; blurb: string;
  /** What this district is good for, one line for the briefing and the unlock card. */
  edge: string;
  /** Block template counts (padded with solid blocks). */
  mix: Record<string, number>;
  roles: Role[];
  /** Street lamps (decision 130): 2 on every crossing (bright all night), 1 every other one, 0.5 every fourth (dark). */
  lamps?: number;
  /** Hunters posted here on top of the usual ones (decision 130). */
  watch?: number;
};

export const KINDS: DistrictDef[] = localize<DistrictDef[]>([
  {
    key: 'oldtown', kind: 0, color: DISTRICT_NEON.oldtown, name: 'Old Town', icon: '🏘️', blurb: 'Homes, cafés, friendly locals', edge: 'Friendly faces: couches and food',
    mix: { homes: 5, rowHomes: 1, courtyard: 1, timberRow: 2, bakery: 1, cafe: 3, park: 1, pocketPark: 1, fountainPark: 1, plaza: 1, churchSquare: 1, alley: 1, backAlley: 1, station: 1, office: 1, shop: 1, cornerShop: 1, garden: 1, walledGarden: 1, alleyFence: 2, plaza2: 1, cafeIn: 1, laundromat: 1, library: 1, shelter: 1, busStop: 1, boutique: 1 },
    roles: ['local', 'local', 'local', 'local', 'local', 'local', 'visitor', 'visitor', 'visitor', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'local', 'visitor', 'worker', 'local'],
  },
  {
    key: 'downtown', kind: 1, color: DISTRICT_NEON.downtown, name: 'Downtown', icon: '🏙️', blurb: 'Offices, busy workers, plazas', edge: 'Crowds to vanish in, vans out',
    mix: { office: 6, tower: 3, atrium: 1, lobbyBar: 1, cafe: 3, plaza: 1, alley: 1, backAlley: 1, station: 1, vanBay: 1, park: 1, homes: 1, shop: 1, kiosk: 1, garden: 1, alleyFence: 2, plaza2: 1, cafeIn: 1, laundromat: 1, library: 2, shelter: 1, busStop: 1, openLot: 1, boutique: 1 },
    roles: ['worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'cleaner', 'visitor', 'visitor', 'visitor', 'local', 'local', 'worker', 'worker'],
  },
  {
    key: 'harbor', kind: 2, color: DISTRICT_NEON.harbor, name: 'Harbor', icon: '⚓', blurb: 'Warehouses, delivery vans, few eyes', edge: 'Few eyes, many vans',
    mix: { ware: 5, containers: 2, drydock: 1, fishMarket: 1, vanBay: 2, alley: 2, backAlley: 1, homes: 2, rowHomes: 1, cafe: 1, station: 1, plaza: 1, park: 1, shop: 1, cornerShop: 1, garden: 1, alleyFence: 2, plaza2: 1, cafeIn: 1, laundromat: 2, library: 1, shelter: 2, openLot: 1 },
    roles: ['worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'local', 'local', 'local', 'visitor', 'worker', 'worker'],
  },
  {
    key: 'riverside', kind: 3, color: DISTRICT_NEON.riverside, name: 'Riverside', icon: '🌳', blurb: 'Big parks, benches, fountains', edge: 'Water everywhere, hidden benches',
    mix: { park: 6, boatClub: 1, riverWalk: 2, reedGarden: 1, pocketPark: 1, fountainPark: 2, homes: 3, courtyard: 1, rowHomes: 1, cafe: 1, cafeCourt: 1, alley: 2, plaza: 1, shop: 1, kiosk: 1, garden: 1, alleyFence: 1, plaza2: 1, cafeIn: 2, laundromat: 1, library: 2, shelter: 1, boutique: 1 },
    roles: ['local', 'local', 'local', 'local', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'cleaner', 'cleaner', 'worker', 'worker', 'local', 'visitor', 'local'],
  },
  {
    key: 'market', kind: 4, color: DISTRICT_NEON.market, name: 'Market', icon: '🏮', blurb: 'Stalls, food courts, haggling crowds', edge: 'Food on every corner, loud crowds',
    mix: { cafe: 3, stalls: 2, nightMarket: 1, foodHall: 1, cafeCourt: 1, cafeIn: 2, shop: 2, kiosk: 1, cornerShop: 1, plaza: 2, plaza2: 2, alley: 2, backAlley: 1, homes: 3, rowHomes: 1, laundromat: 1, garden: 1, alleyFence: 2, fountainPark: 1, station: 1, shelter: 1, vanBay: 1, boutique: 1 },
    roles: ['visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'local', 'local', 'local', 'local', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'visitor', 'local', 'visitor'],
  },
  {
    key: 'campus', kind: 5, color: DISTRICT_NEON.campus, name: 'Campus', icon: '🎓', blurb: 'Libraries, lawns, students', edge: 'Quiet libraries, lawns to nap on',
    mix: { library: 2, lectureHall: 2, quad: 2, park: 3, fountainPark: 1, office: 1, labs: 2, cafe: 2, cafeCourt: 1, cafeIn: 1, kiosk: 1, homes: 1, dorms: 2, garden: 1, walledGarden: 1, plaza: 1, plaza2: 1, alley: 1, alleyFence: 1, laundromat: 1, shop: 1, busStop: 1, boutique: 1 },
    roles: ['visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'local', 'local', 'local', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'visitor', 'visitor'],
  },
  {
    key: 'station', kind: 6, color: DISTRICT_NEON.station, name: 'Central Station', icon: '🚉', blurb: 'Platforms, shelters, night trains', edge: 'Metro hub, shelters and vans',
    mix: { station: 1, ticketHall: 1, platform: 2, vanBay: 1, busDepot: 1, ware: 2, containers: 1, office: 2, tower: 1, plaza: 2, plaza2: 2, shelter: 2, alley: 2, backAlley: 1, alleyFence: 2, cafe: 2, shop: 1, kiosk: 1, laundromat: 1, homes: 2, cafeIn: 1, busStop: 1, boutique: 1 },
    roles: ['worker', 'worker', 'worker', 'worker', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'cleaner', 'cleaner', 'cleaner', 'local', 'local', 'worker', 'visitor'],
  },
  // Decision 130: five more, each built to play differently from the rest.
  {
    // Dark, empty and full of vans: easy to vanish at night, nobody to blend in with or ask for food.
    key: 'yards', kind: 7, color: DISTRICT_NEON.yards, name: 'Rail Yards', icon: '🚂', blurb: 'Freight sheds, sidings, dark lots', edge: 'Pitch dark at night, vans everywhere, nobody around',
    mix: { ware: 3, freightShed: 2, sidings: 2, containerYard: 2, signalBox: 1, vanBay: 3, alleyFence: 3, alley: 2, backAlley: 1, station: 1, shelter: 1, shop: 1, homes: 2, cafeIn: 1, laundromat: 1, plaza2: 1, openLot: 2 },
    roles: ['worker', 'worker', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'local'],
    lamps: 0.5,
  },
  {
    // Fences and hedges everywhere: hop out of sight, sleep in gardens, but food is scarce and the locals stare.
    key: 'suburbs', kind: 8, color: DISTRICT_NEON.suburbs, name: 'Suburbs', icon: '🏡', blurb: 'Lawns, fenced gardens, nosy neighbours', edge: 'Hedges to hop, gardens to sleep in, little food',
    mix: { homes: 7, culDeSac: 2, backyards: 2, hedgeMaze: 1, rowHomes: 1, courtyard: 1, garden: 4, walledGarden: 1, park: 1, pocketPark: 1, fountainPark: 1, cornerShop: 1, cafe: 1, laundromat: 1, alleyFence: 3, plaza2: 1, busStop: 1, boutique: 1 },
    roles: ['local', 'local', 'local', 'local', 'local', 'local', 'local', 'local', 'visitor', 'cleaner', 'worker', 'local'],
  },
  {
    // Never dark, never empty: crowds and food at every hour, but no shadow to hide in.
    key: 'strip', kind: 9, color: DISTRICT_NEON.strip, name: 'Neon Strip', icon: '🎰', blurb: 'Bars, arcades, crowds all night', edge: 'Food and crowds at every hour, no dark corners',
    mix: { cafe: 3, cafeIn: 2, club: 2, arcade: 2, neonAlley: 2, nightMarket: 1, kiosk: 1, plaza2: 3, plaza: 2, alley: 3, shop: 2, laundromat: 1, alleyFence: 1, homes: 2, station: 1, backAlley: 1, openLot: 1, boutique: 1 },
    roles: ['visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'visitor', 'local', 'local', 'local', 'worker', 'worker', 'worker', 'cleaner', 'cleaner', 'visitor', 'visitor', 'local'],
    lamps: 2,
  },
  {
    // Open squares, bright lamps and an extra hunter, but libraries and fountains to live on.
    key: 'civic', kind: 10, color: DISTRICT_NEON.civic, name: 'Civic Quarter', icon: '🏛️', blurb: 'Ministries, open squares, patrols', edge: 'Libraries and fountains, but one more hunter',
    mix: { office: 3, ministry: 3, colonnade: 2, monument: 2, courthouse: 1, plaza: 2, plaza2: 2, fountainPark: 2, library: 2, garden: 1, walledGarden: 1, station: 1, cafe: 1, cafeIn: 1, kiosk: 1, park: 1, pocketPark: 1, busStop: 1, boutique: 1 },
    roles: ['worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'worker', 'visitor', 'visitor', 'visitor', 'cleaner', 'cleaner', 'local', 'worker'],
    lamps: 2, watch: 1,
  },
  {
    // Shelters, soup and clothes swaps down dark, fenced alleys: a place to recover, short on sightlines.
    key: 'underpass', kind: 11, color: DISTRICT_NEON.underpass, name: 'Underpass', icon: '🌉', blurb: 'Overpasses, shelters, tight alleys', edge: 'Shelters and clothes swaps down dark alleys',
    mix: { shelter: 2, soupKitchen: 1, tentCamp: 2, pillars: 2, squat: 2, alley: 3, backAlley: 2, alleyFence: 4, laundromat: 2, ware: 2, homes: 2, shop: 1, cafe: 1, vanBay: 1, plaza2: 2, openLot: 1 },
    roles: ['local', 'local', 'local', 'local', 'local', 'cleaner', 'cleaner', 'cleaner', 'worker', 'worker', 'visitor'],
    lamps: 0.5,
  },
], ['mix', 'roles']);
export const kindOf = (k: DistrictKey) => KINDS.find((d) => d.key === k)!;
/** How a district plays, as short tags for the maps and the unlock card (decision 130). Glyph names from the UI's icon set. */
export function districtTags(d: DistrictDef): { icon: string; label: string }[] {
  const out: { icon: string; label: string }[] = [];
  if ((d.lamps ?? 1) < 1) out.push({ icon: 'blackout', label: t('Dark at night') });
  if ((d.lamps ?? 1) > 1) out.push({ icon: 'bulb', label: t('Lit all night') });
  if (d.watch) out.push({ icon: 'shield', label: t('Extra patrol') });
  return out;
}
/** The four you start with; the rest are unlocked between runs. */
export const STARTER: DistrictKey[] = ['oldtown', 'downtown', 'harbor', 'riverside'];

/** The classic four-district city (tests, the bot and balance runs): hand-placed spots and the roads between them. */
const SLOTS: { map: Pos; gates: Partial<Record<Side, number>> }[] = [
  { map: { x: 0.32, y: 0.5 }, gates: { N: 1, E: 2, S: 3 } },
  { map: { x: 0.58, y: 0.18 }, gates: { S: 0, E: 2 } },
  { map: { x: 0.78, y: 0.55 }, gates: { W: 0, N: 1, S: 3 } },
  { map: { x: 0.42, y: 0.84 }, gates: { N: 0, E: 2 } },
];

/** A run's street map (decision 130): each district's square on a grid of at most 3×3, and the roads between squares
 *  that touch. A road's side follows from where the squares sit, so signs and the map always agree. */
export type CityLayout = { cells: Pos[]; links: [number, number][] };
/** Most districts in one run, and the fewest. */
export const MAX_DISTRICTS = 9, MIN_DISTRICTS = 3;
const N4: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const sideOf = (a: Pos, b: Pos): Side => (b.y < a.y ? 'N' : b.y > a.y ? 'S' : b.x > a.x ? 'E' : 'W');
/** Lay out `n` districts: grow a compact patch of squares within 3×3, join them all with a random tree of roads, then
 *  open a few more roads between squares that touch (about two in five), so there are loops but never a road
 *  between every pair. */
export function planCity(n: number, r: () => number): CityLayout {
  n = Math.max(MIN_DISTRICTS, Math.min(MAX_DISTRICTS, Math.round(n)));
  const cells: Pos[] = [{ x: 0, y: 0 }];
  const at = (x: number, y: number) => cells.findIndex((c) => c.x === x && c.y === y);
  while (cells.length < n) {
    const cand: { p: Pos; w: number }[] = [];
    for (const c of cells) for (const [dx, dy] of N4) {
      const p = { x: c.x + dx, y: c.y + dy };
      if (at(p.x, p.y) >= 0 || cand.some((q) => q.p.x === p.x && q.p.y === p.y)) continue;
      const xs = [...cells.map((q) => q.x), p.x], ys = [...cells.map((q) => q.y), p.y];
      if (Math.max(...xs) - Math.min(...xs) > 2 || Math.max(...ys) - Math.min(...ys) > 2) continue;
      // Squares that touch more of the city are likelier: a compact city, the odd arm.
      const touch = N4.filter(([ex, ey]) => at(p.x + ex, p.y + ey) >= 0).length;
      cand.push({ p, w: touch * touch });
    }
    let k = r() * cand.reduce((a, c) => a + c.w, 0), pick = cand[cand.length - 1].p;
    for (const c of cand) { k -= c.w; if (k < 0) { pick = c.p; break; } }
    cells.push(pick);
  }
  const x0 = Math.min(...cells.map((c) => c.x)), y0 = Math.min(...cells.map((c) => c.y));
  for (const c of cells) { c.x -= x0; c.y -= y0; }
  const touching: [number, number][] = [];
  cells.forEach((c, i) => { for (const [dx, dy] of N4.slice(1, 3)) { const j = at(c.x + dx, c.y + dy); if (j >= 0) touching.push([i, j]); } });
  // A random spanning tree, so every district can be walked to.
  const joined = new Set([0]), links: [number, number][] = [], rest = [...touching];
  while (joined.size < n) {
    const edge = rest.filter(([a, b]) => joined.has(a) !== joined.has(b));
    const e = edge[Math.floor(r() * edge.length)];
    rest.splice(rest.indexOf(e), 1);
    links.push(e); joined.add(e[0]); joined.add(e[1]);
  }
  for (const e of rest) if (r() < 0.4) links.push(e);
  // Leave at least one pair that touches unjoined once the city has a loop to spare (the river, rails or highway).
  if (links.length === touching.length && links.length > n - 1) links.pop();
  return { cells, links };
}

/** Why two districts that touch have no road between them, drawn on the map (decision 130). */
export type Barrier = 'canal' | 'rail' | 'highway';
const barrierFor = (a: DistrictKey, b: DistrictKey): Barrier =>
  [a, b].some((k) => k === 'yards' || k === 'station') ? 'rail' : [a, b].some((k) => k === 'harbor' || k === 'riverside') ? 'canal' : 'highway';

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

type Built = { rows: string[]; looks: Uint8Array; places: Map<number, PlaceKind>; hq?: Pos };
/** `hq`: the hunters' HQ stands here this run, in place of the ordinary block nearest the middle (hq.ts). The rest of the
 *  district is the one you know. */
function layout_(def: DistrictDef, gates: Partial<Record<Side, number>>, hq = false): Built {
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
  const looks = new Uint8Array(CW * CH), places = new Map<number, PlaceKind>();
  blocks.forEach((kind, i) => {
    const bx = i % BLOCKS_X, by = Math.floor(i / BLOCKS_X);
    const opts = VARIANTS[kind];
    const t = opts[Math.floor(r() * opts.length)];
    const look = LOOKS.indexOf(LOOK[kind] ?? '');
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
      const cx = EDGE + bx * 4 + 1 + x, cy = EDGE + by * 4 + 1 + y;
      g[cy][cx] = t[y][x] as Cell;
      looks[cy * CW + cx] = look;
      if (INDOOR.has(t[y][x] as Cell)) places.set(cy * CW + cx, placeKind(t[y][x], kind));
    }
  });
  for (const side of Object.keys(gates) as Side[]) for (const c of GATES[side]) g[c.y][c.x] = 'G';
  let seat: Pos | undefined;
  if (hq) {
    const mid = (i: number) => Math.hypot((i % BLOCKS_X) - (BLOCKS_X - 1) / 2, Math.floor(i / BLOCKS_X) - (BLOCKS_Y - 1) / 2);
    const i = blocks.map((k, j) => ({ k, j })).filter((b) => HQ_OVER.has(b.k)).sort((a, b) => mid(a.j) - mid(b.j) || a.j - b.j)[0].j;
    seat = { x: EDGE + (i % BLOCKS_X) * 4 + 1, y: EDGE + Math.floor(i / BLOCKS_X) * 4 + 1 };
    for (let y = 0; y < HQ_SIZE; y++) for (let x = 0; x < HQ_SIZE; x++) { g[seat.y + y][seat.x + x] = HQ_BLOCK[y][x] as Cell; looks[(seat.y + y) * CW + seat.x + x] = 0; }
  }
  return { rows: g.map((row) => row.join('')), looks, places, hq: seat };
}

/** The street grid (owner QA, Dec 2026: traffic): a column or row of cells every 4th one, inside the edge ring. */
export const onStreetLine = (x: number, y: number) => x >= EDGE && y >= EDGE && x < CW - EDGE && y < CH - EDGE && ((x - EDGE) % 4 === 0 || (y - EDGE) % 4 === 0);
/** Which way a street cell runs (world.ts ROAD): 1 north-south, 2 east-west; 0 at a crossing (people cross there) or off the street. */
export const roadAxis: RoadAxis = (x, y) => {
  if (!onStreetLine(x, y)) return 0;
  const col = (x - EDGE) % 4 === 0, row = (y - EDGE) % 4 === 0;
  return col && row ? 0 : col ? 1 : 2;
};
export type District = DistrictDef & {
  /** Index in CITY this run (0 to n-1). */
  id: number;
  /** Its square on this run's street map, when the run has one (the classic city doesn't). */
  cell?: Pos;
  gates: Partial<Record<Side, number>>;
  /** Position on the city map, 0..1. */
  map: Pos;
  grid: Grid; streets: Pos[]; patrol: Pos[]; hasSubway: boolean; hasVans: boolean;
  /** Per cell (y * CW + x), how its block's buildings look: an index into LOOKS, 0 the district's usual (decision 137). */
  looks: Uint8Array;
  /** What each room is (places.ts), by its cell (y * CW + x). */
  places: Map<number, PlaceKind>;
  /** The corner cell of the hunters' HQ, in the one district that has it (hq.ts). */
  hq?: Pos;
};

// Busier streets: each district's cast plays twice over (different homes, jobs and parks).
for (const d of KINDS) d.roles = [...d.roles, ...d.roles.slice(0, Math.ceil(d.roles.length / 2))];

/** This run's districts. Rebuilt in place by buildCity so every import sees the same array. */
export const CITY: District[] = [];
/** Walking links, each once. */
export const ROADS: [number, number][] = [];
export const SUBWAY: number[] = [];
let ring: number[] = [];
/** The metro line: every district with a station, in the order the trains pass them. They run clockwise round the middle
 *  of the stations and from the last back to the first (with two stations, there and back). */
export const metroRing = (): readonly number[] => ring;
/** Neighbours on the street map with no road between them, and what's in the way. */
export const BARRIERS: { a: number; b: number; kind: Barrier }[] = [];
/** How many columns and rows of squares the map spans (the classic city counts as 3×3). */
export const CITY_SHAPE = { cols: 3, rows: 3 };
const grids = new Map<string, { grid: Grid; looks: Uint8Array; places: Map<number, PlaceKind>; hq?: Pos }>();
/** `ids` sorted clockwise round the middle of their stations, as they lie on the city map. `pitch`: how far apart two
 *  neighbouring districts are there, in plans. */
function ringOf(ids: readonly number[]): number[] {
  const pitch = 1.3, at = ids.map((id) => {
    const d = CITY[id], s = d.grid.cells('S')[0];
    return { id, x: d.map.x * CITY_SHAPE.cols * pitch + s.x / CW, y: d.map.y * CITY_SHAPE.rows * pitch + s.y / CH };
  });
  const mx = at.reduce((n, p) => n + p.x, 0) / at.length, my = at.reduce((n, p) => n + p.y, 0) / at.length;
  const angle = (p: { x: number; y: number }) => Math.atan2(p.y - my, p.x - mx);
  return at.sort((a, b) => angle(a) - angle(b) || a.id - b.id).map((p) => p.id);
}
/** Lay out this run's city: the districts in order, on `layout`'s squares (or the classic four spots), optionally
 *  mirrored left to right. `hq`: the slot of the district with the hunters' HQ (none in runs saved before there was one). */
export function buildCity(keys: DistrictKey[], mirror = false, layout?: CityLayout, hq?: number) {
  const flip: Record<Side, Side> = mirror ? { N: 'N', S: 'S', E: 'W', W: 'E' } : { N: 'N', S: 'S', E: 'E', W: 'W' };
  CITY.length = 0; ROADS.length = 0; SUBWAY.length = 0; BARRIERS.length = 0;
  const cols = layout ? Math.max(...layout.cells.map((c) => c.x)) + 1 : 3, rows = layout ? Math.max(...layout.cells.map((c) => c.y)) + 1 : 3;
  CITY_SHAPE.cols = cols; CITY_SHAPE.rows = rows;
  const cellOf = (id: number) => { const c = layout!.cells[id]; return { x: mirror ? cols - 1 - c.x : c.x, y: c.y }; };
  keys.forEach((key, id) => {
    const def = kindOf(key);
    const gates: Partial<Record<Side, number>> = {};
    let map: Pos, cell: Pos | undefined;
    if (layout) {
      cell = cellOf(id);
      map = { x: (cell.x + 0.5) / cols, y: (cell.y + 0.5) / rows };
      for (const [a, b] of layout.links) if (a === id || b === id) { const o = a === id ? b : a; gates[sideOf(cell, cellOf(o))] = o; }
    } else {
      const slot = SLOTS[id];
      for (const [side, to] of Object.entries(slot.gates) as [Side, number][]) gates[flip[side]] = to;
      map = { x: mirror ? 1 - slot.map.x : slot.map.x, y: slot.map.y };
    }
    const sig = `${key}|${Object.keys(gates).sort().join('')}${id === hq ? '|hq' : ''}`;
    let built = grids.get(sig);
    if (!built) { const l = layout_(def, gates, id === hq); built = { grid: new Grid(l.rows, def.lamps, roadAxis, l.places), looks: l.looks, places: l.places, hq: l.hq }; grids.set(sig, built); }
    const { grid, looks, places } = built;
    // Spots people are put down on directly: on a tile they can stand on, beside a tree or a lamp post standing there.
    const streets = grid.spots('.').map((p) => grid.nearestWalkable(p));
    const entry: District = {
      ...def, id, gates, grid, looks, places, streets, map, cell,
      patrol: [...streets, ...grid.spots('P').map((p) => grid.nearestWalkable(p))],
      hasSubway: grid.cells('S').length > 0,
      hasVans: grid.cells('V').length > 0, hq: built.hq,
    };
    // The words follow the language (i18n.ts): read through to the district's localized definition.
    for (const k of ['name', 'blurb', 'edge'] as const) Object.defineProperty(entry, k, { get: () => def[k], enumerable: true });
    CITY.push(entry);
  });
  for (const d of CITY) for (const to of Object.values(d.gates)) if (to! > d.id) ROADS.push([d.id, to!]);
  for (const d of CITY) if (d.hasSubway) SUBWAY.push(d.id);
  ring = ringOf(SUBWAY);
  if (layout) for (const a of CITY) for (const b of CITY) {
    if (b.id <= a.id || Math.abs(a.cell!.x - b.cell!.x) + Math.abs(a.cell!.y - b.cell!.y) !== 1) continue;
    if (!Object.values(a.gates).includes(b.id)) BARRIERS.push({ a: a.id, b: b.id, kind: barrierFor(a.key, b.key) });
  }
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
