// What makes a room its trade (indoor audit): the walls' colours, and one big object on the back wall that no other place has.
// All in the room cell's own units (x, height, z), like rooms.ts; the front area by the street is in fronts.ts. What is
// solid here is in props.ts INTERIOR, or places.ts FITS where a place differs from it.
import { blend } from '../neon';
import { hash } from '../props';
import type { PlaceKind } from '../places';
import type { Clay, Paint } from './clay';
import { PAL } from './look';
import { icon } from './signs';
import { cup, stool } from './props';
import type { Lit } from './rooms';

/** The colours of a room: walls and their cap, the panels low on them, the rug, the counter, and what you sit on. */
export type Theme = { wall: string; top: string; panel: string; rug: string; counter: string; seat: [string, string] };
const NIGHT = '#4a3566';
/** The cafés: the cup, the heart and the cat of their signs, then the same three in other colours, so six in a district all differ. */
export const CAFE_LOOKS: readonly Theme[] = [
  { wall: '#e9c79c', top: PAL.teal, panel: PAL.teal, rug: PAL.clay, counter: PAL.teal, seat: [PAL.clay, PAL.teal] },
  { wall: '#e8b0a8', top: '#a8485a', panel: '#c86a78', rug: '#d98aa8', counter: '#a8485a', seat: ['#d98aa8', '#f4e3c8'] },
  { wall: '#c3cfa0', top: PAL.woodDark, panel: PAL.leaf, rug: PAL.amber, counter: PAL.wood, seat: [PAL.amber, PAL.leafLight] },
  { wall: '#a9c4d6', top: '#3f6f9c', panel: '#3f6f9c', rug: '#3f6f9c', counter: PAL.woodDark, seat: [PAL.cream, '#3f6f9c'] },
  { wall: '#d2b4d8', top: '#7a4a8c', panel: '#8a5a9c', rug: '#8a5a9c', counter: '#7a4a8c', seat: ['#8a5a9c', '#d98aa8'] },
  { wall: '#e8bd8a', top: '#b8483a', panel: '#b8643a', rug: '#b8483a', counter: '#8f3f34', seat: ['#b8483a', PAL.amber] },
];
const LOOKS: Partial<Record<PlaceKind, Theme>> = {
  bakery: { wall: '#f3deb4', top: PAL.woodDark, panel: PAL.woodLight, rug: PAL.amber, counter: PAL.wood, seat: [PAL.amber, PAL.cream] },
  foodHall: { wall: '#dfe3d4', top: '#e8953a', panel: '#9fb8b0', rug: '#e8953a', counter: PAL.steel, seat: ['#e8953a', PAL.teal] },
  lobbyBar: { wall: '#b9828c', top: PAL.amber, panel: '#6a3350', rug: '#7a2f3c', counter: '#5a2f52', seat: ['#a8485a', PAL.amber] },
  club: { wall: '#7a5a9a', top: PAL.magenta, panel: NIGHT, rug: NIGHT, counter: '#5a2f6a', seat: [PAL.magenta, PAL.cyan] },
  boutique: { wall: '#f0dac4', top: '#a03a5e', panel: '#b65a78', rug: '#d98aa8', counter: '#8a3f5a', seat: ['#d98aa8', PAL.cream] },
  arcade: { wall: '#8f78b4', top: PAL.magenta, panel: NIGHT, rug: NIGHT, counter: NIGHT, seat: [PAL.magenta, PAL.cyan] },
  ticketHall: { wall: '#c4d8e2', top: '#3f7fa8', panel: '#3f7fa8', rug: '#3f7fa8', counter: '#3f7fa8', seat: [PAL.teal, PAL.teal] },
};
export const isCafeKind = (k?: PlaceKind) => k === 'cafe' || k === 'cafeIn' || k === 'coffeeKiosk';
/** The colours of a place, or null where the room's own (rooms.ts ROOMS) do. `look`: which of the three cafés it is. */
export const themeOf = (k: PlaceKind | undefined, look = 0): Theme | null => (isCafeKind(k) ? CAFE_LOOKS[look % CAFE_LOOKS.length] : (k && LOOKS[k]) ?? null);

const glow = (c: string, g = blend(c, '#000000', 0.35)): Paint => ({ c, glow: g, r: 0.003, foot: 1 });
const BACK = 0.05;
const cloth = [PAL.clay, PAL.teal, PAL.amber, '#8a5a9c', PAL.cream, PAL.leaf, '#d98aa8', '#3f6f9c'];

/** The counter down the west side: panelled front, a top, in the room's own colour. */
const counter = (k: Clay, lit: Lit, t: Theme, topC: string = PAL.woodLight) => {
  k.box(0.1, 0, 0.12, 0.25, 0.2, 0.9, lit(t.counter)); for (let i = 0; i < 4; i++) k.box(0.245, 0.04, 0.15 + i * 0.187, 0.26, 0.17, 0.295 + i * 0.187, lit(blend(t.counter, PAL.cream, 0.22)));
  k.box(0.085, 0.2, 0.1, 0.275, 0.224, 0.92, lit(topC, 0.55));
};
const till = (k: Clay, lit: Lit, z = 0.8) => k.at([0.17, 0.224, z], () => { k.box(-0.045, 0, -0.05, 0.05, 0.05, 0.05, lit(PAL.plumMid)); k.at([0, 0.05, 0], () => k.box(-0.008, 0, -0.045, 0.004, 0.065, 0.045, { c: PAL.cyan, glow: '#1c8ea0', r: 0.004 }), [0, 0, 0.35]); });
const espresso = (k: Clay, lit: Lit, c: string) => k.at([0.17, 0.224, 0.27], () => { k.box(-0.06, 0, -0.09, 0.05, 0.11, 0.09, lit(c, 0.6, { r: 0.016, hi: 0.45, gloss: 0.5 })); k.box(-0.055, 0.108, -0.08, 0.04, 0.122, 0.08, lit(PAL.steelLight)); for (const w of [-0.045, 0.045]) { k.tube([[0.045, 0.06, w], [0.07, 0.055, w]], 0.01, lit(PAL.steel), 5); cup(k, 0.068, 0, w, PAL.cream, '#5a4a38'); } for (const w of [-0.045, 0, 0.045]) k.can(-0.01, 0.12, w, 0.017, 0.022, lit(PAL.cream), 7); k.ball(0.052, 0.09, 0, 0.012, 0.012, 0.012, { c: PAL.mint, glow: PAL.mint }, 5, 4); });
const cakes = (k: Clay, lit: Lit) => k.at([0.175, 0.224, 0.55], () => { k.box(-0.06, 0, -0.13, 0.07, 0.02, 0.13, lit(PAL.wood)); for (let i = 0; i < 6; i++) { const w = -0.09 + (i % 3) * 0.09, u = i < 3 ? 0.03 : -0.025; if (i % 2) k.lathe(u, w, [[0.026, 0.02], [0.03, 0.036], [0.01, 0.046], [0, 0.04]], lit('#d98aa8', 0.5), 8); else k.ball(u, 0.034, w, 0.02, 0.016, 0.03, lit(PAL.woodLight, 0.5), 7, 5); } for (const u of [-0.058, 0.066]) for (const w of [-0.126, 0.126]) k.tube([[u, 0.02, w], [u, 0.1, w]], 0.005, lit(PAL.amber), 4); k.box(-0.064, 0.098, -0.132, 0.072, 0.106, 0.132, lit('#cfe6ea', 0.6, { gloss: 1 })); });
/** Bottles in a row from `x0`, lit from behind. */
const bottles = (k: Clay, lit: Lit, x0: number, x1: number, y: number, z: number, n: number, seed: number) => { for (let i = 0; i < n; i++) { const x = x0 + ((i + 0.5) * (x1 - x0)) / n, h = 0.05 + 0.022 * hash(seed, i, 701), c = [PAL.leaf, PAL.amber, '#a8485a', PAL.cyan, PAL.cream, '#8a5aff'][Math.floor(hash(seed, i, 702) * 6)]; k.lathe(x, z, [[0.015, y], [0.015, y + h * 0.6], [0.006, y + h * 0.8], [0.006, y + h], [0, y + h]], glow(c, blend(c, '#000000', 0.5)), 7); if (i % 2) k.box(x - 0.011, y + h * 0.2, z + 0.012, x + 0.011, y + h * 0.45, z + 0.017, lit(PAL.cream, 0.4, { r: 0.001 })); } };

/** What hangs over a café's back wall: a sign as big as the room is high, and what its regulars come for under it. */
function cafeWall(k: Clay, lit: Lit, look: number, t: Theme) {
  if (look === 0) {
    // The cup: the whole menu on one board, a big cup steaming beside it.
    k.box(0.1, 0.17, BACK, 0.38, 0.37, BACK + 0.014, lit('#2e3340', 0.8)); for (let i = 0; i < 5; i++) for (const [a, w] of [[0.12, 0.1 + 0.03 * (i % 2)], [0.31, 0.04]] as const) k.tube([[a, 0.34 - i * 0.034, BACK + 0.016], [a + w, 0.34 - i * 0.034, BACK + 0.016]], 0.0045, lit(i ? PAL.cream : PAL.amber, 0.3), 3);
    k.at([0.52, 0.27, BACK + 0.018], () => icon(k, 'cup', 0, 0, 0.17, PAL.cyan, PAL.magenta, 0, 0.0075));
  } else if (look === 1) {
    // The heart: neon over a shelf of pink cups, bunting along the wall.
    k.at([0.36, 0.29, BACK + 0.018], () => icon(k, 'heart', 0, 0, 0.19, PAL.magenta, '#ff9ab8', 0, 0.0085));
    k.box(0.1, 0.17, BACK, 0.62, 0.182, BACK + 0.06, lit(PAL.cream, 0.55, { under: true })); for (let i = 0; i < 8; i++) if (Math.abs(i - 3.5) > 1.2 || i % 2) cup(k, 0.13 + i * 0.066, 0.182, BACK + 0.032, i % 2 ? PAL.cream : '#d98aa8', '#5a4a38');
    for (let i = 0; i < 9; i++) k.at([0.12 + i * 0.062, 0.355 - 0.02 * Math.sin((i / 8) * Math.PI), BACK + 0.006], () => k.box(-0.018, -0.03, 0, 0.018, 0, 0.004, lit([t.rug, PAL.cream, PAL.amber][i % 3], 0.4, { r: 0.002 })));
  } else {
    // The cat: shelves for cats to climb, one of them on top, and its neon cousin.
    k.at([0.22, 0.27, BACK + 0.018], () => icon(k, 'cat', 0, 0, 0.18, PAL.amber, PAL.cyan, 0, 0.008));
    for (const [x, y] of [[0.36, 0.13], [0.46, 0.21], [0.55, 0.29]] as const) { k.box(x - 0.05, y, BACK, x + 0.05, y + 0.014, BACK + 0.075, lit(PAL.woodLight, 0.5, { under: true })); k.box(x - 0.04, y + 0.014, BACK + 0.008, x + 0.04, y + 0.022, BACK + 0.068, lit(t.rug, 0.5, { r: 0.006 })); }
    const fur = lit('#4a4652', 0.5); k.ball(0.55, 0.337, BACK + 0.038, 0.036, 0.026, 0.024, fur, 10, 7); k.ball(0.587, 0.356, BACK + 0.046, 0.02, 0.019, 0.019, fur, 9, 6); for (const w of [-0.01, 0.01]) k.lathe(0.587, BACK + 0.046 + w, [[0.007, 0.37], [0, 0.386]], fur, 5); k.tube([[0.52, 0.33, BACK + 0.05], [0.505, 0.3, BACK + 0.075], [0.512, 0.255, BACK + 0.08]], 0.007, fur, 5);
    for (const [y, r] of [[0.0, 0.05], [0.03, 0.02]] as const) k.can(0.36, y, BACK + 0.05, r, y ? 0.1 : 0.03, lit(y ? '#c9a57a' : PAL.woodDark, 0.55), 9);
  }
}

/** Which look each café, bar or bakery cell has (its front cell too): cafés take theirs in turn, so no two in a district are alike. */
export function barLooks(rooms: { x: number; y: number; tm: string; room: string; open: number; kind: PlaceKind }[]): Map<string, number> {
  const out = new Map<string, number>(); let own = 0, other = 0;
  for (const r of rooms) if (r.room === 'c' && r.tm === 'c') {
    const q = isCafeKind(r.kind) ? own++ % CAFE_LOOKS.length : other++ % 3; out.set(`${r.x},${r.y}`, q);
    for (const [dx, dy, b] of [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]) if (r.open & b) out.set(`${r.x + dx},${r.y + dy}`, q);
  }
  return out;
}
/** The room cell of a place with a counter: its panels, its big object, its counter, and the tables. `up` draws something only while the place is open or only while it is closed. */
export function barRoom(k: Clay, kind: PlaceKind, look: number, lit: Lit, seed: number, up: (mode: 'open' | 'closed', draw: () => void) => void) {
  const t = themeOf(kind, look) ?? CAFE_LOOKS[0], e = BACK, own = isCafeKind(kind);
  k.box(e, 0, e, 1 - e, 0.13, e + 0.01, lit(t.panel)); k.box(e, 0.13, e, 1 - e, 0.142, e + 0.018, lit(blend(t.panel, PAL.cream, 0.3)));
  if (own) { cafeWall(k, lit, look % 3, t); counter(k, lit, t); espresso(k, lit, look % 3 === 1 ? PAL.cream : PAL.clay); cakes(k, lit); till(k, lit); }
  else if (kind === 'bakery') {
    // Bread from the floor to the ceiling, and a floury table where the counter would be.
    k.box(0.1, 0, e, 0.63, 0.4, e + 0.018, lit(PAL.woodDark, 0.7)); for (const x of [0.1, 0.36, 0.616]) k.box(x, 0, e, x + 0.014, 0.41, e + 0.1, lit(PAL.wood, 0.6));
    for (let r = 0; r < 4; r++) { const y = 0.03 + r * 0.095; k.box(0.1, y, e + 0.01, 0.63, y + 0.012, e + 0.1, lit(PAL.woodLight, 0.52)); for (let i = 0; i < 9; i++) { const x = 0.135 + i * 0.056 + (i > 4 ? 0.012 : 0); if (r === 3) k.at([x, y + 0.05, e + 0.055], () => k.ball(0, 0, 0, 0.014, 0.05, 0.014, lit('#d9944e', 0.38), 7, 5), [0.35, 0, (i % 3 - 1) * 0.12]); else k.ball(x, y + 0.034, e + 0.058, 0.026, r === 1 ? 0.02 : 0.026, 0.036, lit(['#b8743a', '#e0a85e', '#c98444'][(i + r) % 3], 0.38), 8, 5); } }
    k.box(0.1, 0.02, 0.12, 0.25, 0.17, 0.9, lit(PAL.wood, 0.62)); k.box(0.085, 0.17, 0.1, 0.275, 0.2, 0.92, lit(PAL.cream, 0.48));
    for (const [x, z] of [[0.17, 0.22], [0.2, 0.36], [0.15, 0.46]]) k.ball(x, 0.215, z, 0.038, 0.024, 0.038, lit('#f4e3c8', 0.36), 9, 6); k.at([0.18, 0.215, 0.62], () => k.can(0, -0.06, 0, 0.014, 0.12, lit(PAL.woodLight, 0.45), 8), [Math.PI / 2, 0, 0]); k.ball(0.17, 0.202, 0.6, 0.06, 0.004, 0.09, lit('#ffffff', 0.35), 9, 4); till(k, lit, 0.8);
  } else if (kind === 'foodHall') {
    // The pass: pans over the stoves along the wall, the cook behind a counter of trays under heat lamps.
    k.box(0.1, 0.02, 0.12, 0.25, 0.17, 0.9, lit(PAL.steel, 0.55)); k.box(0.085, 0.17, 0.1, 0.275, 0.19, 0.92, lit(PAL.ink, 0.8)); for (let i = 0; i < 4; i++) { const z = 0.2 + i * 0.2, c = [PAL.clay, PAL.steelLight, PAL.teal, PAL.steelLight][i]; k.lathe(0.18, z, [[0.066, 0.19], [0.066, 0.194]], glow('#ff8a4a', '#b8401a'), 12); k.lathe(0.18, z, [[0.05, 0.196], [0.055, 0.25 + 0.02 * (i % 2)], [0.046, 0.25], [0, 0.24]], lit(c, 0.5), 12); k.ball(0.18, 0.31 + 0.02 * (i % 2), z, 0.018, 0.03, 0.018, lit('#ffffff', 0.55), 7, 5); k.can(0.255, 0.07, z, 0.013, 0.014, glow(PAL.amber), 6); }
    k.tube([[0.1, 0.37, e + 0.03], [0.63, 0.37, e + 0.03]], 0.007, lit(PAL.steelLight, 0.4), 5); for (let i = 0; i < 7; i++) { const x = 0.14 + i * 0.075; k.tube([[x, 0.37, e + 0.03], [x, 0.31, e + 0.03]], 0.0045, lit(PAL.woodDark, 0.5), 4); if (i % 3 === 2) k.ball(x, 0.285, e + 0.034, 0.014, 0.022, 0.012, lit(PAL.steelLight, 0.4), 7, 5); else k.at([x, 0.275, e + 0.03], () => k.lathe(0, 0, [[0.033, 0], [0.037, 0.018], [0, 0.014]], lit(i % 2 ? PAL.clay : PAL.ink, 0.5), 11), [Math.PI / 2, 0, 0]); }
    k.box(0.27, 0, 0.3, 0.5, 0.17, 0.38, lit('#e8953a', 0.58)); for (let i = 0; i < 3; i++) k.box(0.28 + i * 0.075, 0.03, 0.378, 0.342 + i * 0.075, 0.14, 0.388, lit(PAL.cream, 0.5)); k.box(0.26, 0.17, 0.285, 0.51, 0.19, 0.4, lit(PAL.steelLight, 0.5));
    for (let i = 0; i < 2; i++) { const x = 0.28 + i * 0.118; k.box(x, 0.19, 0.3, x + 0.092, 0.198, 0.385, lit([PAL.clay, PAL.teal, PAL.amber][i], 0.42)); k.lathe(x + 0.034, 0.345, [[0.014, 0.198], [0.03, 0.214], [0, 0.21]], lit(PAL.cream, 0.38), 9); k.ball(x + 0.034, 0.218, 0.345, 0.02, 0.01, 0.02, glow('#e8a24a', '#7a4a18'), 7, 5); k.can(x + 0.074, 0.198, 0.33, 0.01, 0.034, lit(cloth[i + 5], 0.4), 6); }
  } else if (kind === 'lobbyBar') {
    // Bottles up to the ceiling, lit from behind, over a plum counter with a brass rail.
    k.box(0.1, 0.14, e, 0.63, 0.41, e + 0.014, glow('#7a4a2a', '#5a2f14')); k.box(0.095, 0.4, e, 0.635, 0.42, e + 0.075, lit(PAL.amber, 0.5)); for (const x of [0.095, 0.36, 0.622]) k.box(x, 0.13, e, x + 0.013, 0.41, e + 0.07, lit('#3f2038', 0.6));
    for (const [r, y] of [0.15, 0.24, 0.33].entries()) { k.box(0.1, y - 0.01, e, 0.63, y, e + 0.07, lit('#3f2038', 0.55, { under: true })); bottles(k, lit, 0.11, 0.355, y, e + 0.04, 5, seed + r); bottles(k, lit, 0.378, 0.62, y, e + 0.04, 5, seed + r + 7); }
    counter(k, lit, t, PAL.woodDark); k.tube([[0.285, 0.05, 0.13], [0.285, 0.05, 0.89]], 0.008, lit(PAL.amber, 0.4), 6); for (let i = 0; i < 4; i++) k.lathe(0.21, 0.42 + i * 0.09, [[0.014, 0.224], [0.004, 0.228], [0.004, 0.252], [0.02, 0.268], [0.012, 0.29]], glow(i % 2 ? '#e8a24a' : '#d98aa8', i % 2 ? '#8a5210' : '#7a3a52'), 8);
    k.at([0.16, 0.224, 0.24], () => { k.can(0, 0, 0, 0.02, 0.1, lit(PAL.amber, 0.45), 9); for (const w of [-0.03, 0, 0.03]) k.tube([[0, 0.1, w], [0.012, 0.15, w]], 0.007, lit(PAL.woodDark, 0.5), 5); k.can(0, 0.09, 0, 0.012, 0.012, lit(PAL.amber, 0.45), 8); k.box(-0.012, 0.09, -0.04, 0.012, 0.105, 0.04, lit(PAL.amber, 0.45)); }); till(k, lit);
  } else if (kind === 'club') {
    // A wall of speakers with bars of light between them; the plum bar runs down the side.
    for (const x of [0.1, 0.5]) { k.box(x, 0, e, x + 0.14, 0.42, e + 0.08, lit(PAL.ink, 0.75, { r: 0.01 })); for (const [y, r] of [[0.09, 0.05], [0.22, 0.05], [0.34, 0.034]] as const) k.at([x + 0.07, y, e + 0.08], () => { k.lathe(0, 0, [[r, 0], [r * 0.96, 0.01], [r * 0.4, 0.002], [0, 0.006]], lit(PAL.steel, 0.55), 14); k.lathe(0, 0, [[r * 1.12, 0], [r * 1.12, 0.008], [r, 0.008]], glow(PAL.magenta, PAL.magenta), 14); }, [Math.PI / 2, 0, 0]); }
    for (let i = 0; i < 7; i++) { const h = 0.06 + 0.2 * hash(seed, i, 703), c = [PAL.cyan, '#8a5aff', PAL.magenta][i % 3]; k.box(0.258 + i * 0.034, 0.15, e, 0.28 + i * 0.034, 0.15 + h, e + 0.014, glow(c, c)); }
    counter(k, lit, t, PAL.ink); k.box(0.262, 0.185, 0.12, 0.27, 0.197, 0.9, glow(PAL.magenta, PAL.magenta)); bottles(k, lit, 0.11, 0.2, 0.224, 0.2, 3, seed); bottles(k, lit, 0.11, 0.2, 0.224, 0.28, 3, seed + 4); for (let i = 0; i < 3; i++) k.lathe(0.2, 0.42 + i * 0.11, [[0.012, 0.224], [0.018, 0.27], [0, 0.262]], glow(PAL.cyan, '#1c8ea0'), 8); till(k, lit);
    return; // the dance floor is there
  }
  // Round tables with a lamp each, stools pulled out, a rug.
  k.lathe(0.55, 0.56, [[0.24, 0.009], [0.24, 0.014], [0.2, 0.015]], lit(t.rug, 0.62), 20); k.lathe(0.55, 0.56, [[0.2, 0.0145], [0, 0.0145]], lit(PAL.creamShade, 0.62), 20);
  for (const [u, w, c] of ([[0.83, 0.3, t.seat[0]], [0.83, 0.74, t.seat[1]]] as const).slice(0, own ? 2 : 1)) {
    k.lathe(u, w, [[0.055, 0.012], [0.05, 0.022], [0.014, 0.03], [0.014, 0.17], [0.095, 0.18], [0.1, 0.188], [0.096, 0.198], [0, 0.198]], lit(PAL.woodLight, 0.55), 14);
    k.can(u - 0.02, 0.198, w - 0.03, 0.006, 0.05, lit(PAL.amber), 5); k.lathe(u - 0.02, w - 0.03, [[0.036, 0.24], [0.02, 0.28], [0, 0.28]], { c: '#ffe7bd', glow: '#ffcf8a', foot: 1 }, 9); cup(k, u + 0.045, 0.198, w + 0.03, PAL.cream, '#5a4a38');
    // Stools at the cup, chairs with a back at the heart, cushions on low boxes at the cat. Closed: they are up on the table.
    const chair = () => { if (own && look % 3 === 1) { for (const x of [-0.035, 0.035]) for (const z of [-0.035, 0.035]) k.can(x, 0, z, 0.007, 0.1, lit(PAL.cream, 0.5), 5); k.box(-0.05, 0.1, -0.05, 0.05, 0.13, 0.05, lit(c, 0.5, { r: 0.016 })); k.box(-0.05, 0.12, -0.056, 0.05, 0.25, -0.036, lit(c, 0.5, { r: 0.014 })); } else if (own && look % 3 === 2) { k.box(-0.055, 0, -0.055, 0.055, 0.075, 0.055, lit(PAL.woodDark, 0.6, { r: 0.008 })); k.ball(0, 0.095, 0, 0.06, 0.028, 0.06, lit(c, 0.45), 12, 7); } else stool(k, 0, 0, c, 0.13, blend(c, '#000000', 0.7)); };
    up('open', () => { k.at([u - 0.01, 0, w + 0.15], chair, [0, Math.PI, 0]); k.at([u - 0.17, 0, w + 0.01], chair, [0, Math.PI / 2, 0]); });
    up('closed', () => k.at([u, 0.335, w], chair, [Math.PI, 0, 0]));
  }
}

/** A cabinet as tall as the wall, somebody's score on its screen. */
const bigCabinet = (k: Clay, lit: Lit, x: number, c: string, s: string, seed: number) => {
  k.box(x, 0, 0.07, x + 0.22, 0.44, 0.15, lit(c, 0.5, { r: 0.014 })); k.box(x, 0, 0.12, x + 0.22, 0.17, 0.225, lit(c, 0.5, { r: 0.012 })); k.box(x + 0.02, 0.2, 0.145, x + 0.2, 0.35, 0.158, glow('#1a1036', '#120a2a'));
  for (let i = 0; i < 9; i++) { const u = x + 0.034 + 0.02 * Math.floor(hash(seed, i, 704) * 7.5), y = 0.215 + 0.022 * Math.floor(hash(seed, i, 705) * 5.5); k.box(u, y, 0.156, u + 0.014, y + 0.014, 0.162, glow(i % 3 ? s : PAL.cream, i % 3 ? s : PAL.cream)); }
  k.box(x, 0.375, 0.14, x + 0.22, 0.435, 0.168, glow(s, s)); k.box(x + 0.01, 0.17, 0.15, x + 0.21, 0.178, 0.235, lit(PAL.ink, 0.6)); k.can(x + 0.055, 0.178, 0.195, 0.004, 0.03, lit(PAL.steelLight, 0.4), 5); k.ball(x + 0.055, 0.213, 0.195, 0.011, 0.011, 0.011, glow(PAL.clay), 6, 4); for (const [d, q] of [[0.11, PAL.cyan], [0.14, PAL.mint], [0.17, PAL.amber]] as const) k.ball(x + d, 0.18, 0.195, 0.01, 0.006, 0.01, glow(q, q), 6, 4);
};
/** The rooms that would be a shop, or a library, if their trade had not cleared it. */
export function arcadeRoom(k: Clay, lit: Lit, seed: number) {
  for (const [i, c] of ['#5a3f86', '#2f6f8c', '#8a3f5a'].entries()) bigCabinet(k, lit, 0.1 + i * 0.285, c, [PAL.magenta, PAL.cyan, PAL.amber][i], seed + i * 11);
  k.box(0.3, 0.009, 0.34, 0.92, 0.015, 0.9, lit('#3a2a5e', 0.6)); for (let i = 0; i < 10; i++) { const u = 0.35 + (i % 5) * 0.115, w = 0.42 + Math.floor(i / 5) * 0.26 + 0.05 * (i % 2); k.box(u, 0.0155, w, u + 0.04, 0.018, w + 0.04, lit([PAL.magenta, PAL.cyan, PAL.amber][i % 3], 0.4, { r: 0.001 })); }
}
/** A shirt or a coat on a hanger, seen from its side: `x` along the rail, its shoulders under the bar at height `y`. */
const hung = (k: Clay, lit: Lit, x: number, y: number, z: number, h: number, c: string) => { k.box(x - 0.02, y - h, z - 0.05, x + 0.02, y - 0.03, z + 0.05, lit(c, 0.5, { r: 0.014, hi: 0.3 })); k.box(x - 0.017, y - 0.055, z - 0.034, x + 0.017, y - 0.014, z + 0.034, lit(c, 0.5, { r: 0.014, hi: 0.3 })); k.tube([[x, y - 0.018, z], [x, y + 0.006, z]], 0.004, lit(PAL.steel, 0.4), 4); };
export function boutiqueRoom(k: Clay, lit: Lit, seed: number) {
  // A long rail on the back wall, shoes under it, hats on the board over it.
  const bar = lit(PAL.steelLight, 0.45); for (const x of [0.1, 0.5, 0.9]) k.tube([[x, 0, 0.15], [x, 0.3, 0.15]], 0.008, bar, 5); k.tube([[0.09, 0.3, 0.15], [0.91, 0.3, 0.15]], 0.009, bar, 5);
  for (let i = 0; i < 15; i++) { const x = 0.135 + i * 0.052; if (Math.abs(x - 0.5) > 0.022) hung(k, lit, x, 0.3, 0.15, 0.15 + 0.06 * hash(seed, i, 711), cloth[Math.floor(hash(seed, Math.floor(i / 2), 712) * cloth.length)]); }
  for (let i = 0; i < 6; i++) for (const w of [-0.016, 0.016]) k.ball(0.17 + i * 0.13 + w, 0.02, 0.17, 0.012, 0.016, 0.032, lit([PAL.woodDark, PAL.clay, PAL.plumMid][i % 3], 0.5), 7, 5);
  k.box(0.08, 0.365, 0.05, 0.92, 0.379, 0.17, lit(PAL.woodLight, 0.52, { under: true })); for (const [x, c] of [[0.2, PAL.amber], [0.42, '#3f6f9c'], [0.76, PAL.clay]] as const) { k.lathe(x, 0.11, [[0.058, 0.38], [0.058, 0.387], [0.034, 0.392], [0.032, 0.42], [0, 0.426]], lit(c, 0.5), 12); }
  // The tall mirror on the other wall, a round rug before it, and the till.
  k.box(0.055, 0.03, 0.42, 0.075, 0.42, 0.66, lit(PAL.wood, 0.5, { r: 0.01 })); k.box(0.074, 0.05, 0.44, 0.08, 0.4, 0.64, { c: '#d4ecf2', glow: '#4a6f8a', gloss: 1, r: 0.003, foot: 1 }); k.tube([[0.082, 0.12, 0.47], [0.082, 0.32, 0.55]], 0.004, { c: '#ffffff', glow: '#8fb8d8', foot: 1 }, 3);
  k.lathe(0.26, 0.6, [[0.17, 0.009], [0.17, 0.016], [0, 0.016]], lit('#d98aa8', 0.6), 20); k.lathe(0.26, 0.6, [[0.12, 0.0165], [0, 0.0175]], lit(PAL.cream, 0.6), 20);
  k.box(0.55, 0, 0.5, 0.85, 0.18, 0.65, lit('#8a3f5a')); for (let i = 0; i < 4; i++) k.box(0.565 + i * 0.07, 0.03, 0.645, 0.62 + i * 0.07, 0.15, 0.658, lit(blend('#8a3f5a', PAL.cream, 0.25))); k.box(0.535, 0.18, 0.485, 0.865, 0.2, 0.668, lit(PAL.woodLight, 0.55));
  k.box(0.74, 0.2, 0.53, 0.83, 0.25, 0.62, lit(PAL.plumMid)); k.at([0.785, 0.25, 0.56], () => k.box(-0.035, 0, -0.008, 0.035, 0.05, 0.004, { c: PAL.mint, glow: '#1c7a55', r: 0.003 }), [-0.3, 0, 0]); for (let i = 0; i < 3; i++) k.box(0.575 + i * 0.003, 0.2 + i * 0.018, 0.53, 0.675 - i * 0.003, 0.218 + i * 0.018, 0.62, lit([PAL.teal, PAL.cream, PAL.amber][i], 0.5, { r: 0.007, hi: 0.3 }));
}
export function ticketRoom(k: Clay, lit: Lit, seed: number) {
  // The departure board fills the wall; the machine you buy at stands under it, a bench on either side.
  k.box(0.12, 0.2, 0.05, 0.92, 0.45, 0.085, lit(PAL.ink, 0.8, { r: 0.01 })); k.box(0.14, 0.405, 0.084, 0.9, 0.436, 0.09, glow('#3f7fa8', '#2f6f98')); k.box(0.16, 0.413, 0.089, 0.3, 0.427, 0.093, glow(PAL.cream, PAL.cream));
  for (let r = 0; r < 5; r++) { const y = 0.372 - r * 0.036, late = hash(seed, r, 706) < 0.3; k.box(0.14, y - 0.005, 0.084, 0.9, y + 0.022, 0.087, lit('#2a2440', 0.75)); for (const [x0, w] of [[0.15, 0.07], [0.25, 0.2 + 0.12 * hash(seed, r, 707)], [0.66, 0.05]] as const) k.box(x0, y, 0.086, x0 + w, y + 0.015, 0.09, glow(PAL.amber, PAL.amber)); k.box(0.76, y, 0.086, 0.86, y + 0.015, 0.09, glow(late ? '#ff6a5a' : PAL.mint, late ? '#c8343c' : PAL.mint)); }
  k.box(0.42, 0, 0.09, 0.62, 0.19, 0.21, lit('#3f7fa8', 0.52, { r: 0.012 })); k.box(0.445, 0.1, 0.208, 0.54, 0.165, 0.216, glow(PAL.cyan, PAL.cyan)); k.box(0.56, 0.12, 0.208, 0.6, 0.155, 0.216, lit(PAL.ink, 0.7)); k.box(0.47, 0.04, 0.208, 0.57, 0.06, 0.224, glow(PAL.amber, PAL.amber));
  for (const x of [0.12, 0.68]) { k.box(x, 0.05, 0.1, x + 0.24, 0.08, 0.2, lit(PAL.woodLight, 0.52, { r: 0.008 })); for (const u of [x + 0.02, x + 0.2]) k.box(u, 0, 0.11, u + 0.02, 0.05, 0.19, lit(PAL.steel, 0.5)); }
}
export function courtRoom(k: Clay, lit: Lit, seed: number) {
  // A wall of filing cabinets, one drawer left open.
  for (let i = 0; i < 5; i++) { const z = 0.12 + i * 0.156, c = blend(i % 2 ? '#7f8a96' : '#8f9aa6', PAL.leaf, 0.12); k.box(0.08, 0, z, 0.22, 0.34, z + 0.148, lit(c, 0.52, { r: 0.007 })); for (let r = 0; r < 4; r++) { const y = 0.02 + r * 0.08, out = r === 2 && i === Math.floor(hash(seed, 1, 708) * 5) ? 0.06 : 0; k.box(0.2, y, z + 0.01, 0.228 + out, y + 0.07, z + 0.138, lit(blend(c, PAL.cream, 0.18), 0.5, { r: 0.004 })); k.box(0.228 + out, y + 0.04, z + 0.05, 0.234 + out, y + 0.058, z + 0.098, lit(PAL.cream, 0.36)); k.box(0.228 + out, y + 0.018, z + 0.055, 0.238 + out, y + 0.026, z + 0.093, lit(PAL.amber, 0.4)); if (out) for (let j = 0; j < 5; j++) k.box(0.225 + j * 0.011, y + 0.05, z + 0.02, 0.231 + j * 0.011, y + 0.095, z + 0.128, lit(j % 2 ? PAL.cream : '#e0c48a', 0.4, { r: 0.001 })); } }
  // The judge's table on its step: a dark front with the scales on it, the gavel, the case, and the flag behind.
  k.box(0.4, 0.009, 0.34, 0.9, 0.03, 0.68, lit('#7a2f3c', 0.6, { r: 0.006 })); k.box(0.46, 0.03, 0.42, 0.84, 0.18, 0.6, lit(PAL.woodDark, 0.55, { r: 0.01 })); k.box(0.44, 0.18, 0.4, 0.86, 0.2, 0.62, lit(PAL.wood, 0.5)); k.box(0.5, 0.05, 0.598, 0.8, 0.16, 0.608, lit(PAL.wood, 0.55));
  for (const s of [-1, 1]) { k.tube([[0.65, 0.135, 0.612], [0.65 + s * 0.05, 0.135, 0.612], [0.65 + s * 0.05, 0.105, 0.612]], 0.005, glow(PAL.amber), 5); k.ball(0.65 + s * 0.05, 0.098, 0.612, 0.024, 0.008, 0.006, glow(PAL.amber), 8, 4); } k.tube([[0.65, 0.145, 0.612], [0.65, 0.07, 0.612]], 0.006, glow(PAL.amber), 5);
  k.at([0.74, 0.215, 0.5], () => { k.can(0, -0.012, 0, 0.024, 0.01, lit(PAL.woodDark, 0.5), 10); k.at([0, 0.014, 0], () => k.can(0, -0.028, 0, 0.016, 0.056, lit(PAL.wood, 0.42), 9), [0, 0, Math.PI / 2]); k.tube([[0, 0.014, 0], [0.01, 0.018, 0.08]], 0.006, lit(PAL.woodLight, 0.45), 5); });
  for (let i = 0; i < 3; i++) k.box(0.5 + i * 0.004, 0.2 + i * 0.012, 0.45, 0.6 + i * 0.004, 0.211 + i * 0.012, 0.56, lit(i % 2 ? '#e0c48a' : PAL.cream, 0.4, { r: 0.002 }));
  k.can(0.42, 0, 0.13, 0.045, 0.02, lit(PAL.amber, 0.45), 12); k.can(0.42, 0, 0.13, 0.008, 0.46, lit(PAL.amber, 0.45), 7); k.ball(0.42, 0.47, 0.13, 0.014, 0.014, 0.014, lit(PAL.amber, 0.35), 7, 5); k.box(0.426, 0.22, 0.12, 0.58, 0.44, 0.14, lit('#3f6f9c', 0.4, { r: 0.008 })); k.box(0.426, 0.3, 0.117, 0.582, 0.36, 0.143, lit(PAL.cream, 0.36, { r: 0.008 }));
}
