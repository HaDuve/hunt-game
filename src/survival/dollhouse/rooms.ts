// Rooms with their roof off: the shop, the laundromat, the library, the shelter, and a home for the night. Furniture stands
// where props.ts INTERIOR (and render.ts livingRoom) says; walls, boards and the café itself are in town.ts.
import { blend } from '../neon';
import { hash } from '../props';
import { Clay, type Paint, type V3 } from './clay';
import { PAL } from './look';
import { icon } from './signs';
import { front3, wholeRoom } from './fronts';
import { ALARM_PANEL, BED, BEDS_AT, type Facing, PLACES, type PieceId, type PlaceKind, boxOf, turnBox } from '../places';
import { stool } from './props';
import { type Theme, arcadeRoom, barRoom, boutiqueRoom, courtRoom, themeOf, ticketRoom } from './trades';

/** A colour in the room's own lamplight. */
export type Lit = (c: string, q?: number, o?: Partial<Paint>) => Paint;
export type Room = 'i' | 'c' | 'l' | 'y' | 'z' | 'home';
/** Per room: inside walls, their capping, the two floor tones, and whether the floor is boards or tiles. */
export const ROOMS: Record<Room, { wall: string; top: string; floor: [string, string]; tiles: boolean; accent: string }> = {
  c: { wall: '#e9c79c', top: PAL.teal, floor: [PAL.woodLight, PAL.woodDark], tiles: false, accent: PAL.clay },
  i: { wall: '#f0d8b0', top: PAL.clay, floor: ['#e8d3b4', '#c98a5c'], tiles: true, accent: PAL.clay },
  l: { wall: '#bfdcdc', top: '#3f7fa8', floor: ['#eef0ea', '#8fbccb'], tiles: true, accent: '#3f7fa8' },
  y: { wall: '#cbb58e', top: '#5f4a7a', floor: ['#a86a3c', '#7a4a2c'], tiles: false, accent: '#7a5c8a' },
  z: { wall: '#e8cfa6', top: '#c98a24', floor: ['#c9a57a', '#a9825c'], tiles: false, accent: '#d99a34' },
  home: { wall: '#e6bfa0', top: PAL.teal, floor: [PAL.wood, PAL.woodDark], tiles: false, accent: PAL.teal },
};
const BOOK = [PAL.clay, PAL.teal, PAL.amber, '#8a5a9c', PAL.cream, PAL.leaf, '#d98aa8', '#3f6f9c'];
const lampshade = (k: Clay, x: number, y: number, z: number, r: number) => k.lathe(x, z, [[r, y], [r * 0.6, y + r * 1.1], [0, y + r * 1.1]], { c: '#ffe7bd', glow: '#ffcf8a', foot: 1 }, 10);
/** A row of books from z0 to z1 standing on a shelf at (x, y), spines to the east. */
const books = (k: Clay, lit: Lit, x: number, y: number, z0: number, z1: number, h: number, seed: number) => { for (let z = z0, i = 0; z < z1 - 0.012; i++) { const w = 0.011 + 0.009 * hash(seed, i, 990), t = h * (0.72 + 0.28 * hash(seed, i, 991)); if (hash(seed, i, 992) > 0.08) k.box(x, y, z, x + 0.075, y + t, Math.min(z1, z + w), lit(BOOK[Math.floor(hash(seed, i, 993) * BOOK.length)], 0.55, { r: 0.002 })); z += w + 0.001; } };

export function furnish(k: Clay, room: Exclude<Room, 'c' | 'home'>, lit: Lit, x: number, y: number, kind?: PlaceKind) {
  const has = (id: PieceId) => !kind || PLACES[kind].pieces.includes(id), seed = x * 31 + y * 7;
  if (kind === 'arcade') arcadeRoom(k, lit, seed);
  else if (kind === 'boutique') boutiqueRoom(k, lit, seed);
  else if (kind === 'ticketHall') ticketRoom(k, lit, seed);
  else if (kind === 'courthouse') courtRoom(k, lit, seed);
  else if (room === 'i') {
    // Shelves of tins along the back, a till with a scale, a crate of fruit, a fridge light on the floor.
    k.box(0.08, 0, 0.08, 0.92, 0.32, 0.12, lit(PAL.woodDark, 0.7)); for (const v of [0.02, 0.12, 0.22]) k.box(0.08, v, 0.1, 0.92, v + 0.014, 0.22, lit(PAL.woodLight, 0.55)); for (const u of [0.08, 0.35, 0.63, 0.905]) k.box(u, 0, 0.1, u + 0.016, 0.33, 0.22, lit(PAL.wood, 0.6));
    for (let r = 0; r < 3; r++) for (let i = 0; i < 13; i++) { const u = 0.118 + i * 0.062, c = BOOK[Math.floor(hash(seed + r, i, 994) * 7)]; if (Math.abs(u - 0.36) < 0.02 || Math.abs(u - 0.64) < 0.02) continue; if ((i + r) % 3) k.can(u, 0.034 + r * 0.1, 0.17, 0.02, 0.05 + 0.015 * (i % 2), lit(c, 0.5), 7); else k.box(u - 0.022, 0.034 + r * 0.1, 0.13, u + 0.022, 0.1 + r * 0.1, 0.2, lit(c, 0.5, { r: 0.004 })); }
    k.box(0.55, 0, 0.5, 0.85, 0.18, 0.65, lit(PAL.clay)); for (let i = 0; i < 4; i++) k.box(0.565 + i * 0.07, 0.03, 0.645, 0.62 + i * 0.07, 0.15, 0.658, lit(blend(PAL.clay, PAL.cream, 0.25))); k.box(0.535, 0.18, 0.485, 0.865, 0.2, 0.668, lit(PAL.woodLight, 0.55));
    k.box(0.72, 0.2, 0.53, 0.82, 0.25, 0.62, lit(PAL.plumMid)); k.at([0.77, 0.25, 0.56], () => k.box(-0.04, 0, -0.008, 0.04, 0.055, 0.004, { c: PAL.mint, glow: '#1c7a55', r: 0.003 }), [-0.3, 0, 0]); k.lathe(0.61, 0.57, [[0.03, 0.2], [0.012, 0.215], [0.012, 0.235], [0.045, 0.24], [0.045, 0.248], [0, 0.246]], lit(PAL.steelLight, 0.55), 10);
   
  } else if (room === 'l') {
    for (let i = 0; i < 4; i++) {
      const u = 0.1 + i * 0.2, on = hash(seed, i, 995) < 0.6; k.box(u, 0, 0.08, u + 0.17, 0.26, 0.25, lit('#f2f0e8', 0.6, { r: 0.014, hi: 0.4 })); k.box(u + 0.012, 0.2, 0.245, u + 0.158, 0.245, 0.256, lit('#3f7fa8', 0.6)); k.ball(u + 0.035, 0.222, 0.258, 0.012, 0.012, 0.006, lit(PAL.cream, 0.4), 7, 4); k.box(u + 0.07, 0.212, 0.252, u + 0.14, 0.233, 0.26, { c: on ? PAL.mint : PAL.plum, glow: on ? PAL.mint : undefined, r: 0.002 });
      k.at([u + 0.085, 0.105, 0.25], () => { k.lathe(0, 0, [[0.064, 0], [0.066, 0.012], [0.05, 0.018]], lit(PAL.steelLight, 0.55), 14); k.lathe(0, 0, [[0.051, 0.008], [0, 0.014]], { c: on ? '#7fd0e8' : PAL.glassDark, top: on ? '#7fd0e8' : PAL.glassDark, glow: on ? '#2f7f98' : '#1a2438', foot: 1 }, 12); if (on) for (const [a, b, c] of [[-0.018, 0.012, PAL.clay], [0.016, -0.008, PAL.amber], [0.0, 0.028, PAL.cream]] as const) k.ball(a, 0.014, b, 0.017, 0.006, 0.014, lit(c, 0.35), 6, 3); }, [Math.PI / 2, 0, 0]);
      if (i % 2) k.box(u + 0.03, 0.26, 0.12, u + 0.14, 0.32, 0.21, lit(i > 1 ? '#d98aa8' : PAL.teal, 0.55, { r: 0.016 }));
    }
    k.at([0.5, 0.33, 0.056], () => icon(k, 'washer', 0.3, 0.004, 0.105, PAL.amber, PAL.cyan, 0, 0.006)); k.box(0.3, 0.05, 0.6, 0.85, 0.09, 0.7, lit(PAL.woodLight, 0.55)); for (const u of [0.34, 0.79]) k.box(u, 0, 0.62, u + 0.03, 0.06, 0.68, lit(PAL.plumMid)); for (const [u, c] of [[0.4, PAL.clay], [0.47, PAL.cream]] as const) k.box(u - 0.035, 0.09, 0.62, u + 0.035, 0.118, 0.68, lit(c, 0.5, { r: 0.008 }));
    // The cart every laundromat has: a wire basket on castors, a rail over it, and somebody's shirts on the rail.
    k.at([0.85, 0, 0.84], () => {
      const wire = lit(PAL.steelLight, 0.5, { r: 0.003 });
      for (const u of [-0.08, 0.08]) for (const w of [-0.055, 0.055]) { k.ball(u, 0.014, w, 0.014, 0.014, 0.014, lit(PAL.plum, 0.6), 7, 5); k.tube([[u, 0.02, w], [u * 1.12, 0.14, w * 1.12]], 0.006, wire, 5); }
      for (const [y, q] of [[0.05, 1.03], [0.095, 1.08], [0.14, 1.12]]) k.tube([[-0.08 * q, y, -0.055 * q], [0.08 * q, y, -0.055 * q], [0.08 * q, y, 0.055 * q], [-0.08 * q, y, 0.055 * q], [-0.08 * q, y, -0.055 * q]], 0.0055, wire, 5);
      for (const u of [-0.0895, 0.0895]) k.tube([[u, 0.14, 0], [u, 0.34, 0]], 0.006, wire, 5); k.tube([[-0.0895, 0.34, 0], [0.0895, 0.34, 0]], 0.0065, wire, 5);
      for (const [u, c] of [[-0.045, PAL.tealLight], [0.002, PAL.cream], [0.048, '#d98aa8']] as const) { k.box(u - 0.014, 0.2, -0.045, u + 0.014, 0.318, 0.045, lit(c, 0.5, { r: 0.012, hi: 0.3 })); k.box(u - 0.012, 0.262, -0.066, u + 0.012, 0.312, 0.066, lit(c, 0.5, { r: 0.012, hi: 0.3 })); k.tube([[u, 0.316, 0], [u, 0.346, 0]], 0.004, wire, 4); }
      for (const [u, w, c] of [[-0.04, 0.012, PAL.amber], [0.042, -0.012, PAL.clay], [0.0, 0.03, PAL.cream]] as const) k.ball(u, 0.122, w, 0.052, 0.034, 0.042, lit(c, 0.5), 9, 6);
    });
    // Folded and ready on the bench, with a box of powder.
    [PAL.tealLight, PAL.cream, PAL.amber].forEach((c, i) => k.box(0.584 + i * 0.002, 0.09 + 0.018 * i, 0.622, 0.656 - i * 0.002, 0.108 + 0.018 * i, 0.68, lit(c, 0.5, { r: 0.007, hi: 0.3 })));
    k.box(0.74, 0.09, 0.63, 0.785, 0.16, 0.665, lit(PAL.clay, 0.5, { r: 0.005, hi: 0.3 })); k.box(0.748, 0.108, 0.66, 0.777, 0.138, 0.669, lit(PAL.cream, 0.4, { r: 0.002 }));
   
  } else if (room === 'y') {
    for (let i = 0; i < 3; i++) { const z = 0.12 + i * 0.28; k.box(0.1, 0, z, 0.115, 0.36, z + 0.18, lit(PAL.woodDark, 0.7)); for (const e of [z, z + 0.168]) k.box(0.1, 0, e, 0.22, 0.37, e + 0.012, lit(PAL.wood, 0.6)); for (let r = 0; r < 4; r++) { k.box(0.1, 0.01 + r * 0.09, z, 0.22, 0.02 + r * 0.09, z + 0.18, lit(PAL.wood, 0.58)); if (r < 3) books(k, lit, 0.135, 0.021 + r * 0.09, z + 0.014, z + 0.166, 0.072, seed + i * 9 + r); } k.box(0.095, 0.36, z - 0.005, 0.228, 0.378, z + 0.185, lit(PAL.woodLight, 0.55)); }
    k.box(0.45, 0.13, 0.4, 0.85, 0.152, 0.62, lit(PAL.woodLight, 0.55)); for (const u of [0.48, 0.8]) for (const w of [0.43, 0.57]) k.box(u, 0, w, u + 0.022, 0.13, w + 0.022, lit(PAL.woodDark, 0.65));
    // A green banker's lamp, an open book, a globe.
    k.lathe(0.65, 0.5, [[0.03, 0.152], [0.03, 0.16], [0.006, 0.166], [0.006, 0.22]], lit(PAL.amber, 0.5), 9); k.at([0.65, 0.225, 0.5], () => k.lathe(0, 0, [[0.05, 0], [0.036, 0.034], [0, 0.04]], { c: '#4f9f6a', glow: '#2f7f4a', foot: 1 }, 10), [0, 0, 0], [1.3, 1, 0.8]); for (const s of [-1, 1]) k.at([0.545, 0.155, 0.51], () => k.box(s < 0 ? -0.05 : 0, 0, -0.035, s < 0 ? 0 : 0.05, 0.008, 0.035, lit(PAL.cream, 0.4, { r: 0.002 })), [0, 0, s * 0.14]);
    k.lathe(0.76, 0.51, [[0.024, 0.152], [0.006, 0.165], [0.006, 0.18]], lit(PAL.woodDark, 0.6), 7); k.ball(0.76, 0.212, 0.51, 0.034, 0.034, 0.034, lit('#5fa3c0', 0.45), 10, 7); k.ball(0.772, 0.222, 0.532, 0.018, 0.016, 0.014, lit(PAL.leaf, 0.45), 6, 4);
    k.lathe(0.62, 0.8, [[0.055, 0.01], [0.075, 0.02], [0.08, 0.06], [0.055, 0.085], [0, 0.09]], lit('#8a5a9c', 0.58), 12);
  } else {
    // The shelter: three made beds, each with its own blanket, soup on the table.
    if (has('beds')) BEDS_AT.forEach((z, i) => { const c = BLANKETS[(i + x) % 3]; k.box(0.1, 0.02, z, BED.foot, 0.07, z + 0.18, lit(PAL.wood, 0.62)); k.box(0.1, 0, z, 0.118, 0.17, z + 0.18, lit(PAL.woodDark, 0.65)); k.box(0.118, 0.066, z + 0.008, BED.foot - 0.005, 0.1, z + 0.172, lit(PAL.cream, 0.55, { r: 0.014 })); k.box(0.255, 0.07, z + 0.002, BED.foot + 0.002, 0.115, z + 0.178, lit(c, 0.58, { r: 0.02, hi: 0.3 })); k.box(0.275, 0.112, z + 0.004, 0.302, 0.119, z + 0.176, lit(PAL.cream, 0.5, { r: 0.004 })); for (let j = 0; j < 3; j++) k.box(0.35 + j * 0.06, 0.112, z + 0.02, 0.365 + j * 0.06, 0.1175, z + 0.16, lit(blend(c, PAL.cream, 0.45), 0.55, { r: 0.002 })); k.at([0.158, 0.11, z + 0.09], () => k.box(-0.032, -0.012, -0.06, 0.032, 0.022, 0.06, lit('#fff6e6', 0.45, { r: 0.016 }))); });
    k.box(0.6, 0.145, 0.3, 0.9, 0.167, 0.5, lit(PAL.woodLight, 0.55)); for (const u of [0.62, 0.86]) for (const w of [0.32, 0.46]) k.box(u, 0, w, u + 0.02, 0.146, w + 0.02, lit(PAL.woodDark, 0.65)); k.lathe(0.72, 0.39, [[0.05, 0.167], [0.056, 0.23], [0.06, 0.234], [0.048, 0.236]], lit(PAL.clay, 0.55), 12); k.lathe(0.72, 0.39, [[0.05, 0.226], [0, 0.228]], { c: '#e8a24a', top: '#e8a24a', glow: '#5a3410', foot: 1 }, 10); k.tube([[0.74, 0.225, 0.38], [0.79, 0.29, 0.35]], 0.006, lit(PAL.steelLight, 0.4), 5);
    for (const [u, w] of [[0.83, 0.36], [0.83, 0.44], [0.64, 0.45]]) k.lathe(u, w, [[0.012, 0.167], [0.027, 0.184], [0.022, 0.182], [0, 0.178]], lit(PAL.cream, 0.45), 8); k.at([0.75, 0.33, 0.056], () => icon(k, 'moon', 0, -0.02, 0.1, PAL.amber, PAL.cyan, 0, 0.006));
    k.box(0.62, 0, 0.72, 0.86, 0.1, 0.86, lit(PAL.leaf, 0.62, { r: 0.012 })); k.box(0.61, 0.1, 0.71, 0.87, 0.116, 0.87, lit(blend(PAL.leaf, PAL.cream, 0.3), 0.55)); k.lathe(0.68, 0.79, [[0.026, 0.116], [0.03, 0.15], [0.01, 0.165], [0, 0.16]], lit(PAL.steelLight, 0.45), 8);
  }
}
/** The pieces you can use (decision 223), on top of the room's own furniture: a pool of light on the floor in front of each
 *  while it works, and a model for those the room didn't have before. */
/** All the furniture of a room, its front area too, from its room cell's corner. The town and the furniture's outlines
 *  (outline.ts) both use it, so the two can't drift apart. `up`: see barRoom. */
export function fitOut(k: Clay, r: { x: number; y: number; kind: PlaceKind }, room: Room, f: Facing, look: number, lit: Lit, up: Parameters<typeof barRoom>[5] = (_m, draw) => draw()) {
  const seed = r.x * 31 + r.y * 7;
  // The furniture for the usual guests; closed, the chairs are up on the tables.
  if (room === 'c') barRoom(k, r.kind, look, lit, seed, up);
  else if (!wholeRoom(r.kind)) furnish(k, room as 'i', lit, r.x, r.y, r.kind);
  pieces3(k, r.kind, f, lit, themeOf(r.kind, look));
}
export function pieces3(k: Clay, kind: PlaceKind, f: Facing, lit: Lit, theme: Theme | null = null) {
  const glows = (c: string, glow: string): Paint => ({ c, glow, r: 0.004, foot: 1 });
  for (const id of PLACES[kind].pieces) {
    const [x0, y0, x1, y1] = boxOf(id, f), m = 0.045, [w0, n0, e0, s0] = turnBox([0, 0, 2, 1], f);
    // Its light spills out round its foot: the outline your eye finds first.
    if (id !== 'floor') k.box(Math.max(w0 + 0.055, x0 - m), 0.0205, Math.max(n0 + 0.055, y0 - m), Math.min(e0 - 0.055, x1 + m), 0.0225, Math.min(s0 - 0.055, y1 + m), { c: '#ffd79a', glow: blend(PAL.amber, '#000000', 0.42), r: 0.001, foot: 1 });
    // A place with its own big object lights that one up itself.
    if (!(id === 'shelves' && (kind === 'arcade' || kind === 'ticketHall'))) MODEL[id]?.(k, lit, glows);
  }
  front3(k, kind, f, lit, glows, theme);
  // The alarm panel by the door: a small box with a red lamp. render.ts lights it once you break in.
  const { u, v, y } = ALARM_PANEL, plate = (r: number, d: number, p: Paint) => { const [x0, z0, x1, z1] = turnBox([u - r, v - 0.012, u + r, v + d], f); k.box(x0, y - r, z0, x1, y + r, z1, p); };
  plate(0.036, 0.004, lit(PAL.creamShade, 0.45, { r: 0.008 })); plate(0.014, 0.012, { c: '#c8343c', glow: '#5a1218', r: 0.004, foot: 1 });
}
export type Glows = (c: string, glow: string) => Paint;
const basin = (k: Clay, lit: Lit, glows: Glows, x: number, z: number, f: 1 | 0) => k.at([x, 0, z], () => {
  // A basin with a bent tap and a blue drop of light over it.
  k.box(-0.055, 0.0, -0.08, 0.055, 0.17, 0.08, lit(PAL.teal, 0.6)); k.box(-0.065, 0.17, -0.09, 0.065, 0.195, 0.09, lit(PAL.cream, 0.45)); k.box(-0.035, 0.193, -0.055, 0.045, 0.198, 0.055, glows('#8fdcf0', '#3f9fc0'));
  k.tube([[-0.045, 0.195, 0], [-0.045, 0.275, 0], [-0.01, 0.295, 0], [0.012, 0.265, 0]], 0.011, lit(PAL.steelLight, 0.4), 6);
  k.at([-0.05, 0.37, 0], () => { k.ball(0, 0, 0, 0.034, 0.034, 0.034, glows('#8fe6ff', PAL.cyan), 9, 6); k.lathe(0, 0, [[0.029, 0.018], [0, 0.07]], glows('#8fe6ff', PAL.cyan), 9); });
}, [0, f ? Math.PI / 2 : 0, 0]);
const screen3 = (k: Clay, x: number, y: number, z: number, w: number, h: number, c: string) => { k.box(x - w / 2 - 0.012, y - 0.012, z - 0.03, x + w / 2 + 0.012, y + h + 0.012, z, { c: PAL.ink, r: 0.008 }); k.box(x - w / 2, y, z - 0.004, x + w / 2, y + h, z + 0.004, { c, glow: c, r: 0.003, foot: 1 }); };
const MODEL: Partial<Record<PieceId, (k: Clay, lit: Lit, glows: Glows) => void>> = {
  tap: (k, lit, g) => basin(k, lit, g, 0.115, 0.42, 0), sink: (k, lit, g) => basin(k, lit, g, 0.12, 0.48, 0),
  shelves: (k, _l, g) => k.box(0.09, 0.335, 0.2, 0.91, 0.35, 0.215, g(PAL.bulb, PAL.bulb)),
  bars: (k, lit, g) => { k.box(0.1, 0, 0.62, 0.34, 0.09, 0.86, lit(PAL.wood, 0.62, { r: 0.006 })); for (let i = 0; i < 12; i++) k.box(0.115 + (i % 4) * 0.055, 0.09, 0.645 + Math.floor(i / 4) * 0.07, 0.155 + (i % 4) * 0.055, 0.12 + 0.012 * (i % 2), 0.695 + Math.floor(i / 4) * 0.07, lit(BOOK[(i * 3) % 8], 0.42, { r: 0.005 })); for (const x of [0.11, 0.33]) k.can(x, 0, 0.635, 0.006, 0.2, { c: PAL.steel, r: 0.002 }, 5); k.box(0.1, 0.19, 0.626, 0.34, 0.225, 0.644, g(PAL.bulb, PAL.amber)); },
  stool: (k, _l, g) => { stool(k, 0.34, 0.51, PAL.clay, 0.15, blend(PAL.clay, '#000000', 0.5)); k.lathe(0.34, 0.51, [[0.045, 0.4], [0.02, 0.44], [0, 0.445]], { c: PAL.teal, foot: 0.9 }, 10); k.ball(0.34, 0.398, 0.51, 0.024, 0.018, 0.024, g(PAL.bulb, PAL.bulb), 8, 5); },
  restroom: (k, lit, g) => { k.box(0.68, 0, 0.05, 0.9, 0.52, 0.066, lit(PAL.woodDark, 0.6)); k.box(0.7, 0.01, 0.064, 0.88, 0.45, 0.076, lit('#5f9fc0', 0.4)); k.ball(0.855, 0.2, 0.08, 0.01, 0.01, 0.01, lit(PAL.amber, 0.3), 6, 4); k.box(0.745, 0.3, 0.076, 0.835, 0.4, 0.081, g('#eafcff', '#7fd8e8')); k.box(0.72, 0.468, 0.052, 0.86, 0.502, 0.07, g(PAL.mint, PAL.mint)); },
  oven: (k, lit, g) => { k.box(0.72, 0, 0.62, 0.94, 0.28, 0.88, lit('#b7664d', 0.5, { r: 0.02 })); k.box(0.711, 0.09, 0.68, 0.722, 0.19, 0.82, g('#ffb35a', '#ff8a2e')); k.lathe(0.86, 0.75, [[0.035, 0.28], [0.03, 0.4], [0, 0.4]], lit(PAL.steel, 0.6), 9); for (let i = 0; i < 3; i++) k.ball(0.77, 0.3, 0.68 + i * 0.07, 0.04, 0.026, 0.028, lit('#e0a05a', 0.35), 8, 5); },
  machine: (k, _l, g) => k.box(0.1, 0.262, 0.236, 0.27, 0.28, 0.262, g(PAL.mint, PAL.mint)),
  computer: (k, lit) => { k.box(0.64, 0.13, 0.055, 0.9, 0.15, 0.18, lit(PAL.woodLight, 0.55)); for (const x of [0.65, 0.875]) k.box(x, 0, 0.07, x + 0.02, 0.13, 0.17, lit(PAL.woodDark, 0.6)); screen3(k, 0.77, 0.17, 0.1, 0.14, 0.1, PAL.cyan); k.box(0.71, 0.15, 0.125, 0.83, 0.157, 0.165, lit(PAL.plumMid, 0.5)); },
  records: (k, lit, g) => { for (let i = 0; i < 2; i++) { k.box(0.65 + i * 0.125, 0, 0.055, 0.765 + i * 0.125, 0.32, 0.17, lit(PAL.steel, 0.5, { r: 0.008 })); for (let r = 0; r < 3; r++) k.box(0.68 + i * 0.125, 0.06 + r * 0.095, 0.17, 0.735 + i * 0.125, 0.08 + r * 0.095, 0.178, g(PAL.amber, PAL.amber)); } },
  table: (k, _l, g) => { stool(k, 0.35, 0.51, PAL.teal, 0.13, blend(PAL.teal, '#000000', 0.6)); k.box(0.46, 0.146, 0.618, 0.84, 0.156, 0.626, g(PAL.bulb, PAL.amber)); },
  beds: (k, _l, g) => { for (const z of [0.13, 0.43, 0.73]) k.box(0.1, 0.175, z, 0.12, 0.19, z + 0.16, g(PAL.bulb, PAL.amber)); },
  clothes: (k, lit) => { for (let i = 0; i < 9; i++) k.ball(0.2 + (i % 3) * 0.075, 0.05 + (i > 5 ? 0.06 : 0), 0.3 + Math.floor(i / 3) * 0.13, 0.08, 0.05, 0.075, lit([PAL.clay, PAL.teal, PAL.amber, '#8a5a9c', '#d98aa8', PAL.cream][i % 6], 0.35), 9, 6); },
  soup: (k, _l, g) => { for (let i = 0; i < 3; i++) k.ball(0.72 + (i % 2) * 0.015, 0.27 + i * 0.035, 0.39, 0.02 - i * 0.004, 0.014, 0.02 - i * 0.004, g('#fff4de', '#c89a5a'), 7, 5); k.box(0.61, 0.14, 0.503, 0.89, 0.152, 0.511, g(PAL.bulb, PAL.amber)); },
};
/** The blanket colours of the shelter's beds (places.ts BEDS_AT), which change with the room. */
const BLANKETS = [PAL.teal, PAL.clay, '#8a5a9c'];
/** A blanket over somebody: rises from the chest over the knees and hangs down both sides, its cream edge turned back. Origin: the head end of the bed, on the floor. */
export function blanket(k: Clay) {
  const lit: Lit = (c, q = 0.58, o = {}) => ({ c, glow: blend(blend(c, PAL.room, 0.35), '#000000', q), r: 0.02, hi: 0.3, foot: 0.72, ...o }), w = BED.half + 0.006;
  k.box(0.265, 0.07, -w, BED.foot + 0.008, 0.15, w, lit(BLANKETS[0], 0.58, { r: 0.04 }));
  // Whoever is under it: shoulders, a chest, legs drawn together, and the feet.
  k.at([0.33, 0.14, 0], () => k.ball(0, 0, 0, 0.075, 0.06, 0.076, lit(BLANKETS[0], 0.55), 14, 9)); k.at([0.43, 0.14, 0], () => k.ball(0, 0, 0, 0.12, 0.045, 0.06, lit(BLANKETS[0], 0.55), 14, 9)); k.at([0.53, 0.14, 0], () => k.ball(0, 0, 0, 0.03, 0.045, 0.05, lit(BLANKETS[0], 0.55), 12, 8));
  k.box(0.258, 0.085, -w - 0.002, 0.288, 0.172, w + 0.002, lit(PAL.cream, 0.5, { r: 0.03 }));
}
/** A home for the night (one cell): sofa bed, lamp, a shelf, a window on the city, a rug. Low walls at the back, as today. */
export function home(k: Clay) {
  const R = ROOMS.home, lit: Lit = (c, q = 0.6, o = {}) => ({ c, glow: blend(blend(c, PAL.room, 0.35), '#000000', q), r: 0.008, hi: 0.22, foot: 0.78, ...o });
  for (let i = 0; i < 7; i++) k.box(0, 0.001, i / 7, 1, 0.012, (i + 1) / 7, lit(blend(R.floor[0], i % 2 ? PAL.woodLight : R.floor[1], 0.2), 0.62, { r: 0.003, hi: 0.12 }));
  k.box(0, 0, 0, 1, 0.42, 0.06, lit(R.wall, 0.6, { top: R.top })); k.box(0, 0, 0, 0.06, 0.42, 1, lit(R.wall, 0.6, { top: R.top })); k.box(0.06, 0, 0.06, 1, 0.045, 0.072, lit(PAL.cream, 0.55)); k.box(0.06, 0, 0.06, 0.072, 0.045, 1, lit(PAL.cream, 0.55));
  // Window with the skyline in it, curtains, a shelf of plants, a poster.
  k.box(0.36, 0.17, 0.055, 0.72, 0.38, 0.072, lit(PAL.cream, 0.5)); k.panel([0.38, 0.185, 0.074], [0.7, 0.185, 0.074], [0.7, 0.365, 0.074], [0.38, 0.365, 0.074], { c: '#3a4a86', glow: '#26346a' }, [1.2, 1.2, 0.8, 0.8]); for (const [u, h, c] of [[0.4, 0.07, PAL.magenta], [0.47, 0.11, PAL.cyan], [0.55, 0.06, PAL.amber], [0.62, 0.13, PAL.magenta]] as const) { k.panel([u, 0.185, 0.076], [u + 0.055, 0.185, 0.076], [u + 0.055, 0.185 + h, 0.076], [u, 0.185 + h, 0.076], { c: '#241c40', glow: '#120d24' }); k.box(u + 0.015, 0.2 + h * 0.4, 0.074, u + 0.035, 0.212 + h * 0.4, 0.079, { c, glow: c, r: 0.001 }); }
  k.box(0.54 - 0.006, 0.18, 0.07, 0.54 + 0.006, 0.37, 0.084, lit(PAL.cream, 0.5)); for (const u of [0.33, 0.7]) for (let i = 0; i < 3; i++) k.can(u + i * 0.018, 0.14, 0.088, 0.013, 0.25, lit(PAL.clay, 0.58), 6); k.tube([[0.31, 0.39, 0.088], [0.77, 0.39, 0.088]], 0.007, lit(PAL.woodDark, 0.5), 5);
  k.box(0.06, 0.24, 0.42, 0.15, 0.255, 0.86, lit(PAL.woodLight, 0.55, { under: true })); books(k, lit, 0.07, 0.255, 0.44, 0.66, 0.085, 5); k.lathe(0.105, 0.76, [[0.024, 0.255], [0.032, 0.295], [0, 0.29]], lit(PAL.clay, 0.5), 8); for (let i = 0; i < 5; i++) k.ball(0.105 + Math.cos(i * 1.3) * 0.025, 0.32 + (i % 2) * 0.02, 0.76 + Math.sin(i * 1.3) * 0.025, 0.026, 0.024, 0.026, lit(i % 2 ? PAL.leafLight : PAL.leaf, 0.5), 6, 4);
  // Rug, floor lamp in the corner.
  k.box(0.2, 0.012, 0.35, 0.92, 0.019, 0.9, lit(PAL.cream, 0.6, { r: 0.004 })); k.box(0.225, 0.013, 0.375, 0.895, 0.021, 0.875, lit('#a8485a', 0.6, { r: 0.004 })); for (let i = 0; i < 4; i++) k.box(0.27 + i * 0.16, 0.013, 0.4, 0.3 + i * 0.16, 0.0225, 0.85, lit(i % 2 ? PAL.teal : PAL.amber, 0.6, { r: 0.001 }));
  k.lathe(0.15, 0.15, [[0.05, 0.012], [0.05, 0.022], [0.009, 0.032], [0.009, 0.39]], lit(PAL.woodDark, 0.6), 9); lampshade(k, 0.15, 0.38, 0.15, 0.085);
  // The sofa, made up as a bed: you lie on it.
  const S = '#3f8f96'; for (const u of [0.3, 0.83]) for (const z of [0.43, 0.67]) k.can(u, 0.012, z, 0.014, 0.04, lit(PAL.woodDark, 0.6), 6); k.box(0.28, 0.04, 0.41, 0.87, 0.115, 0.7, lit(S, 0.6, { r: 0.025, hi: 0.3 })); k.box(0.28, 0.04, 0.37, 0.87, 0.27, 0.46, lit(S, 0.6, { r: 0.035, hi: 0.35 })); for (const u of [0.26, 0.835]) k.box(u, 0.04, 0.38, u + 0.06, 0.185, 0.71, lit(S, 0.58, { r: 0.028, hi: 0.35 }));
  k.box(0.32, 0.1, 0.46, 0.83, 0.135, 0.69, lit(PAL.cream, 0.55, { r: 0.016 })); k.box(0.34, 0.125, 0.47, 0.44, 0.165, 0.68, lit('#fff6e6', 0.45, { r: 0.02 }));
  // A stool with tea and a phone charging.
  k.lathe(0.93, 0.6, [[0.05, 0.09], [0.055, 0.1], [0, 0.1]], lit(PAL.woodLight, 0.55), 10); for (let i = 0; i < 3; i++) k.tube([[0.93 + Math.cos(i * 2.1) * 0.04, 0.012, 0.6 + Math.sin(i * 2.1) * 0.04], [0.93, 0.092, 0.6]], 0.008, lit(PAL.woodDark, 0.6), 4); k.lathe(0.92, 0.59, [[0.013, 0.1], [0.018, 0.13], [0, 0.126]], lit(PAL.cream, 0.45), 8); k.box(0.94, 0.1, 0.615, 0.965, 0.105, 0.65, { c: PAL.cyan, glow: PAL.cyan, r: 0.001 });
}
/** All of a friend's home (two cells each way), where you look for a bug: the corner above, then the TV, the wardrobe, a beanbag, the
 *  bed behind a shelf, and the kitchen. Where it all stands is in bugHunt.ts (PLACE, SOLID, TALL, WINDOWS). */
export function flat(k: Clay) {
  home(k);
  const R = ROOMS.home, lit: Lit = (c, q = 0.6, o = {}) => ({ c, glow: blend(blend(c, PAL.room, 0.35), '#000000', q), r: 0.008, hi: 0.22, foot: 0.78, ...o }), dark = lit(PAL.woodDark, 0.6), pale = lit(PAL.woodLight, 0.55), cream = lit(PAL.cream, 0.5);
  // Boards on, tiles in the kitchen, and the two back walls to the end.
  for (let i = 0; i < 14; i++) k.box(i < 7 ? 1 : 0.98, 0.001, i / 7, 2, 0.012, (i + 1) / 7, lit(blend(R.floor[0], i % 2 ? PAL.woodLight : R.floor[1], 0.2), 0.62, { r: 0.003, hi: 0.12 }));
  for (let i = 0; i < 6; i++) for (let l = 0; l < 6; l++) k.box((i * 0.98) / 6, 0.001, 1 + l / 6, ((i + 1) * 0.98) / 6, 0.012, 1 + (l + 1) / 6, lit((i + l) % 2 ? '#e9dcc3' : '#a9c7c4', 0.62, { r: 0.003, hi: 0.12 }));
  k.box(1, 0, 0, 2, 0.42, 0.06, lit(R.wall, 0.6, { top: R.top })); k.box(0, 0, 1, 0.06, 0.42, 2, lit(R.wall, 0.6, { top: R.top })); k.box(1, 0, 0.06, 2, 0.045, 0.072, lit(PAL.cream, 0.55));
  // The TV on its cabinet, a plant beside it, a picture over the lot.
  k.box(1.12, 0.03, 0.075, 1.54, 0.11, 0.2, lit(PAL.wood, 0.58, { r: 0.012 })); for (const u of [1.15, 1.49]) k.box(u, 0, 0.09, u + 0.02, 0.03, 0.19, dark); for (const u of [1.14, 1.34]) k.box(u, 0.045, 0.198, u + 0.18, 0.095, 0.206, pale);
  k.box(1.28, 0.11, 0.115, 1.38, 0.13, 0.155, lit(PAL.plumMid)); k.box(1.17, 0.13, 0.12, 1.49, 0.31, 0.145, { c: PAL.ink, r: 0.01 }); k.box(1.185, 0.145, 0.143, 1.475, 0.297, 0.148, { c: '#1d2a3c', glow: '#0c1420', r: 0.003, foot: 1 }); k.box(1.14, 0.11, 0.15, 1.24, 0.128, 0.19, lit(PAL.plum, 0.5));
  // The wardrobe, one door ajar on somebody's clothes, a suitcase on top.
  k.box(1.66, 0.015, 0.07, 1.96, 0.35, 0.25, lit(PAL.wood, 0.58, { r: 0.012 })); k.box(1.672, 0.03, 0.245, 1.805, 0.335, 0.26, pale); k.box(1.82, 0.03, 0.245, 1.948, 0.335, 0.25, lit(PAL.plum, 0.7)); [PAL.teal, PAL.clay, PAL.amber, '#8a5a9c'].forEach((c, i) => k.box(1.83 + i * 0.027, 0.1, 0.246, 1.852 + i * 0.027, 0.3, 0.256, lit(c, 0.5)));
  k.at([1.948, 0.03, 0.25], () => k.box(-0.008, 0, 0, 0.008, 0.305, 0.12, pale)); k.ball(1.79, 0.18, 0.265, 0.009, 0.009, 0.009, lit(PAL.amber, 0.35), 6, 4); k.box(1.7, 0.35, 0.09, 1.88, 0.4, 0.21, lit(PAL.clay, 0.5, { r: 0.014 }));
  // A beanbag with a dent in it.
  k.ball(1.45, 0.06, 0.7, 0.14, 0.075, 0.135, lit(PAL.amber, 0.5, { hi: 0.35 }), 14, 9); k.ball(1.42, 0.11, 0.665, 0.105, 0.06, 0.1, lit(blend(PAL.amber, PAL.clay, 0.25), 0.5, { hi: 0.35 }), 12, 8);
  // The shelf that hides the bed from the kitchen: books and a box on it.
  k.box(1.0, 0, 1.13, 1.09, 0.012, 1.72, dark); for (const v of [0.012, 0.105, 0.2]) k.box(1.0, v, 1.13, 1.09, v + 0.012, 1.72, pale); for (const z of [1.13, 1.42, 1.708]) k.box(1.0, 0, z, 1.09, 0.212, z + 0.012, pale);
  books(k, lit, 1.01, 0.024, 1.15, 1.41, 0.075, 3); books(k, lit, 1.01, 0.117, 1.44, 1.69, 0.075, 8); books(k, lit, 1.01, 0.117, 1.15, 1.3, 0.075, 6); k.box(1.012, 0.024, 1.46, 1.082, 0.085, 1.66, lit(PAL.teal, 0.5)); k.box(1.0, 0.212, 1.43, 1.085, 0.275, 1.57, lit('#c99a62', 0.5, { r: 0.004 })); k.box(1.002, 0.274, 1.49, 1.083, 0.278, 1.51, cream);
  k.lathe(1.045, 1.22, [[0.026, 0.212], [0.034, 0.25], [0, 0.246]], cream, 8); for (let i = 0; i < 6; i++) k.at([1.045, 0.25, 1.22], () => k.box(-0.005, 0, -0.012, 0.005, 0.085, 0.012, lit(i % 2 ? PAL.leafLight : PAL.leaf, 0.5)), [0.5 * Math.cos(i * 1.05), i, 0.5 * Math.sin(i * 1.05)]);
  // The bed, unmade, on a rug of its own.
  k.box(1.14, 0.012, 1.08, 1.9, 0.018, 1.8, lit('#5d7f9c', 0.6, { r: 0.004 })); k.box(1.17, 0.013, 1.11, 1.87, 0.02, 1.77, lit('#7fa3bd', 0.6, { r: 0.004 }));
  k.box(1.1, 0.03, 1.22, 1.78, 0.075, 1.64, lit(PAL.wood, 0.58, { r: 0.012 })); for (const u of [1.72, 1.13]) for (const z of [1.24, 1.59]) k.box(u, 0.012, z, u + 0.035, 0.035, z + 0.035, dark); k.box(1.11, 0.07, 1.23, 1.77, 0.12, 1.63, lit(PAL.cream, 0.5, { r: 0.02 }));
  for (const z of [1.25, 1.45]) k.box(1.13, 0.115, z, 1.25, 0.155, z + 0.16, lit('#fff6e6', 0.42, { r: 0.022 })); k.box(1.3, 0.1, 1.215, 1.785, 0.142, 1.645, lit('#8a5a9c', 0.52, { r: 0.022, hi: 0.35 })); k.box(1.29, 0.12, 1.212, 1.37, 0.152, 1.648, lit('#b58ac0', 0.5, { r: 0.018 }));
  // A sports bag, open.
  k.box(1.69, 0.012, 1.8, 1.89, 0.085, 1.91, lit(PAL.clay, 0.52, { r: 0.028, hi: 0.35 })); k.box(1.72, 0.08, 1.835, 1.86, 0.089, 1.875, lit(PAL.plum, 0.7)); k.bend([[1.74, 0.07, 1.915], [1.79, 0.14, 1.93], [1.84, 0.07, 1.915]], 0.006, cream, 8, 5);
  // The kitchen along the wall: fridge, counter with a sink under the window, the oven with a pot on it.
  k.box(0.065, 0.01, 1.0, 0.22, 0.35, 1.18, lit('#eef0ea', 0.5, { r: 0.018, hi: 0.4 })); k.box(0.218, 0.225, 1.01, 0.226, 0.232, 1.17, lit(PAL.steel, 0.6)); for (const [v, h] of [[0.12, 0.08], [0.25, 0.06]]) k.box(0.224, v, 1.025, 0.236, v + h, 1.035, lit(PAL.steel, 0.5)); for (const [v, z, c] of [[0.29, 1.09, PAL.magenta], [0.27, 1.13, PAL.amber], [0.18, 1.11, PAL.cyan]] as const) k.box(0.221, v, z, 0.228, v + 0.022, z + 0.02, { c, glow: blend(c, '#000000', 0.5), r: 0.002 });
  k.box(0.065, 0.02, 1.22, 0.2, 0.155, 1.6, lit(PAL.teal, 0.56, { r: 0.006 })); for (const z of [1.235, 1.36, 1.485]) { k.box(0.198, 0.035, z, 0.207, 0.14, z + 0.105, lit(PAL.tealLight, 0.55)); k.box(0.206, 0.115, z + 0.035, 0.212, 0.122, z + 0.07, cream); }
  k.box(0.065, 0.02, 1.6, 0.2, 0.155, 1.93, lit('#eef0ea', 0.5, { r: 0.008 })); k.box(0.06, 0.155, 1.21, 0.215, 0.17, 1.94, pale); k.box(0.198, 0.035, 1.64, 0.207, 0.11, 1.88, { c: '#3a2a24', glow: '#7a3a18', r: 0.004 }); k.box(0.206, 0.12, 1.65, 0.214, 0.128, 1.87, lit(PAL.steel, 0.5));
  k.box(0.09, 0.166, 1.35, 0.19, 0.172, 1.51, lit(PAL.steelLight, 0.45)); k.box(0.1, 0.17, 1.36, 0.18, 0.1735, 1.5, lit(PAL.steel, 0.65)); k.bend([[0.085, 0.17, 1.43], [0.085, 0.225, 1.43], [0.125, 0.225, 1.43], [0.125, 0.2, 1.43]], 0.007, lit(PAL.steelLight, 0.4), 10, 6);
  for (const z of [1.69, 1.83]) k.lathe(0.135, z, [[0.045, 0.17], [0.045, 0.175], [0, 0.175]], { c: PAL.ink, r: 0.002 }, 12); k.lathe(0.135, 1.69, [[0.04, 0.175], [0.044, 0.225], [0.036, 0.225], [0.034, 0.2], [0, 0.2]], lit(PAL.clay, 0.5), 12);
  for (const [z, c] of [[1.25, PAL.amber], [1.29, PAL.clay]] as const) k.lathe(0.1, z, [[0.016, 0.17], [0.018, 0.21], [0, 0.212]], lit(c, 0.5), 8);
  // The kitchen window, the night in it. No curtain.
  k.box(0.055, 0.2, 1.27, 0.072, 0.39, 1.63, cream); k.panel([0.074, 0.215, 1.61], [0.074, 0.215, 1.29], [0.074, 0.375, 1.29], [0.074, 0.375, 1.61], { c: '#3a4a86', glow: '#26346a' }, [1.2, 1.2, 0.8, 0.8]);
  for (const [z, h, c] of [[1.31, 0.09, PAL.amber], [1.39, 0.05, PAL.cyan], [1.47, 0.12, PAL.magenta], [1.55, 0.07, PAL.amber]] as const) { k.panel([0.076, 0.215, z + 0.055], [0.076, 0.215, z], [0.076, 0.215 + h, z], [0.076, 0.215 + h, z + 0.055], { c: '#241c40', glow: '#120d24' }); k.box(0.074, 0.225 + h * 0.4, z + 0.015, 0.079, 0.237 + h * 0.4, z + 0.035, { c, glow: c, r: 0.001 }); }
  k.box(0.07, 0.21, 1.444, 0.084, 0.38, 1.456, cream);
  // The table with breakfast still on it, two chairs, the bin.
  k.box(0.5, 0.13, 1.28, 0.78, 0.15, 1.56, lit(PAL.woodLight, 0.52, { r: 0.012 })); for (const u of [0.52, 0.74]) for (const z of [1.3, 1.52]) k.box(u, 0.012, z, u + 0.02, 0.132, z + 0.02, dark); k.lathe(0.59, 1.37, [[0.036, 0.15], [0.042, 0.158], [0, 0.156]], lit('#fff6e6', 0.42), 12); k.lathe(0.69, 1.47, [[0.014, 0.15], [0.019, 0.185], [0, 0.18]], lit(PAL.clay, 0.45), 8); k.box(0.61, 0.15, 1.45, 0.66, 0.2, 1.485, lit(PAL.amber, 0.45, { r: 0.004 }));
  k.lathe(0.9, 1.93, [[0.04, 0.012], [0.052, 0.13], [0.046, 0.13], [0.04, 0.1], [0, 0.1]], lit(PAL.steel, 0.55), 12); k.ball(0.9, 0.115, 1.93, 0.034, 0.025, 0.034, lit(PAL.cream, 0.5), 8, 5);
}
