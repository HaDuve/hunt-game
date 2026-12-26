// Rooms with their roof off: the shop, the laundromat, the library, the shelter, and a home for the night. Furniture stands
// where props.ts INTERIOR (and render.ts livingRoom) says; walls, boards and the café itself are in town.ts.
import { blend } from '../neon';
import { hash } from '../props';
import { Clay, type Paint, type V3 } from './clay';
import { PAL } from './look';
import { icon } from './signs';
import { PIECES, PLACES, type PieceId, type PlaceKind } from '../places';
import { stool } from './props';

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
const pendant = (k: Clay, x: number, z: number, y: number, c: string) => { k.lathe(x, z, [[0.045, y], [0.02, y + 0.04], [0, y + 0.045]], { c, foot: 0.9, hi: 0.3 }, 10); k.ball(x, y, z, 0.02, 0.014, 0.02, { c: PAL.bulb, glow: PAL.bulb, foot: 1 }, 7, 4); };
/** A row of books from z0 to z1 standing on a shelf at (x, y), spines to the east. */
const books = (k: Clay, lit: Lit, x: number, y: number, z0: number, z1: number, h: number, seed: number) => { for (let z = z0, i = 0; z < z1 - 0.012; i++) { const w = 0.011 + 0.009 * hash(seed, i, 990), t = h * (0.72 + 0.28 * hash(seed, i, 991)); if (hash(seed, i, 992) > 0.08) k.box(x, y, z, x + 0.075, y + t, Math.min(z1, z + w), lit(BOOK[Math.floor(hash(seed, i, 993) * BOOK.length)], 0.55, { r: 0.002 })); z += w + 0.001; } };

export function furnish(k: Clay, room: Exclude<Room, 'c' | 'home'>, lit: Lit, x: number, y: number, kind?: PlaceKind) {
  const has = (id: PieceId) => !kind || PLACES[kind].pieces.includes(id), seed = x * 31 + y * 7;
  if (room === 'i') {
    // Shelves of tins along the back, a till with a scale, a crate of fruit, a fridge light on the floor.
    k.box(0.08, 0, 0.08, 0.92, 0.32, 0.12, lit(PAL.woodDark, 0.7)); for (const v of [0.02, 0.12, 0.22]) k.box(0.08, v, 0.1, 0.92, v + 0.014, 0.22, lit(PAL.woodLight, 0.55)); for (const u of [0.08, 0.35, 0.63, 0.905]) k.box(u, 0, 0.1, u + 0.016, 0.33, 0.22, lit(PAL.wood, 0.6));
    for (let r = 0; r < 3; r++) for (let i = 0; i < 13; i++) { const u = 0.118 + i * 0.062, c = BOOK[Math.floor(hash(seed + r, i, 994) * 7)]; if (Math.abs(u - 0.36) < 0.02 || Math.abs(u - 0.64) < 0.02) continue; if ((i + r) % 3) k.can(u, 0.034 + r * 0.1, 0.17, 0.02, 0.05 + 0.015 * (i % 2), lit(c, 0.5), 7); else k.box(u - 0.022, 0.034 + r * 0.1, 0.13, u + 0.022, 0.1 + r * 0.1, 0.2, lit(c, 0.5, { r: 0.004 })); }
    k.box(0.55, 0, 0.5, 0.85, 0.18, 0.65, lit(PAL.clay)); for (let i = 0; i < 4; i++) k.box(0.565 + i * 0.07, 0.03, 0.645, 0.62 + i * 0.07, 0.15, 0.658, lit(blend(PAL.clay, PAL.cream, 0.25))); k.box(0.535, 0.18, 0.485, 0.865, 0.2, 0.668, lit(PAL.woodLight, 0.55));
    k.box(0.72, 0.2, 0.53, 0.82, 0.25, 0.62, lit(PAL.plumMid)); k.at([0.77, 0.25, 0.56], () => k.box(-0.04, 0, -0.008, 0.04, 0.055, 0.004, { c: PAL.mint, glow: '#1c7a55', r: 0.003 }), [-0.3, 0, 0]); k.lathe(0.61, 0.57, [[0.03, 0.2], [0.012, 0.215], [0.012, 0.235], [0.045, 0.24], [0.045, 0.248], [0, 0.246]], lit(PAL.steelLight, 0.55), 10);
    if (has('snacks')) { k.box(0.1, 0, 0.62, 0.34, 0.09, 0.86, lit(PAL.wood, 0.62, { r: 0.006 })); for (let i = 0; i < 9; i++) k.ball(0.145 + (i % 3) * 0.075, 0.1, 0.665 + Math.floor(i / 3) * 0.075, 0.034, 0.032, 0.034, lit([PAL.clay, '#e8953a', PAL.leafLight][Math.floor(i / 3)], 0.5), 7, 5); pendant(k, 0.5, 0.42, 0.42, PAL.teal); }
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
    pendant(k, 0.4, 0.42, 0.42, '#3f7fa8');
  } else if (room === 'y') {
    for (let i = 0; i < 3; i++) { const z = 0.12 + i * 0.28; k.box(0.1, 0, z, 0.115, 0.36, z + 0.18, lit(PAL.woodDark, 0.7)); for (const e of [z, z + 0.168]) k.box(0.1, 0, e, 0.22, 0.37, e + 0.012, lit(PAL.wood, 0.6)); for (let r = 0; r < 4; r++) { k.box(0.1, 0.01 + r * 0.09, z, 0.22, 0.02 + r * 0.09, z + 0.18, lit(PAL.wood, 0.58)); if (r < 3) books(k, lit, 0.135, 0.021 + r * 0.09, z + 0.014, z + 0.166, 0.072, seed + i * 9 + r); } k.box(0.095, 0.36, z - 0.005, 0.228, 0.378, z + 0.185, lit(PAL.woodLight, 0.55)); }
    k.box(0.45, 0.13, 0.4, 0.85, 0.152, 0.62, lit(PAL.woodLight, 0.55)); for (const u of [0.48, 0.8]) for (const w of [0.43, 0.57]) k.box(u, 0, w, u + 0.022, 0.13, w + 0.022, lit(PAL.woodDark, 0.65));
    // A green banker's lamp, an open book, a globe.
    k.lathe(0.65, 0.5, [[0.03, 0.152], [0.03, 0.16], [0.006, 0.166], [0.006, 0.22]], lit(PAL.amber, 0.5), 9); k.at([0.65, 0.225, 0.5], () => k.lathe(0, 0, [[0.05, 0], [0.036, 0.034], [0, 0.04]], { c: '#4f9f6a', glow: '#2f7f4a', foot: 1 }, 10), [0, 0, 0], [1.3, 1, 0.8]); for (const s of [-1, 1]) k.at([0.545, 0.155, 0.51], () => k.box(s < 0 ? -0.05 : 0, 0, -0.035, s < 0 ? 0 : 0.05, 0.008, 0.035, lit(PAL.cream, 0.4, { r: 0.002 })), [0, 0, s * 0.14]);
    k.lathe(0.76, 0.51, [[0.024, 0.152], [0.006, 0.165], [0.006, 0.18]], lit(PAL.woodDark, 0.6), 7); k.ball(0.76, 0.212, 0.51, 0.034, 0.034, 0.034, lit('#5fa3c0', 0.45), 10, 7); k.ball(0.772, 0.222, 0.532, 0.018, 0.016, 0.014, lit(PAL.leaf, 0.45), 6, 4);
    k.lathe(0.62, 0.8, [[0.055, 0.01], [0.075, 0.02], [0.08, 0.06], [0.055, 0.085], [0, 0.09]], lit('#8a5a9c', 0.58), 12); pendant(k, 0.62, 0.3, 0.46, PAL.leafDark);
  } else {
    // The shelter: three made beds, each with its own blanket, soup on the table.
    if (has('beds')) [0.12, 0.42, 0.72].forEach((z, i) => { const c = [PAL.teal, PAL.clay, '#8a5a9c'][(i + x) % 3]; k.box(0.1, 0.02, z, 0.45, 0.07, z + 0.18, lit(PAL.wood, 0.62)); k.box(0.1, 0, z, 0.118, 0.17, z + 0.18, lit(PAL.woodDark, 0.65)); k.box(0.118, 0.066, z + 0.008, 0.445, 0.1, z + 0.172, lit(PAL.cream, 0.55, { r: 0.014 })); k.box(0.215, 0.07, z + 0.002, 0.452, 0.115, z + 0.178, lit(c, 0.58, { r: 0.02, hi: 0.3 })); k.box(0.235, 0.112, z + 0.004, 0.262, 0.119, z + 0.176, lit(PAL.cream, 0.5, { r: 0.004 })); for (let j = 0; j < 3; j++) k.box(0.3 + j * 0.05, 0.112, z + 0.02, 0.315 + j * 0.05, 0.1175, z + 0.16, lit(blend(c, PAL.cream, 0.45), 0.55, { r: 0.002 })); k.at([0.158, 0.11, z + 0.09], () => k.box(-0.032, -0.012, -0.06, 0.032, 0.022, 0.06, lit('#fff6e6', 0.45, { r: 0.016 }))); });
    k.box(0.6, 0.145, 0.3, 0.9, 0.167, 0.5, lit(PAL.woodLight, 0.55)); for (const u of [0.62, 0.86]) for (const w of [0.32, 0.46]) k.box(u, 0, w, u + 0.02, 0.146, w + 0.02, lit(PAL.woodDark, 0.65)); k.lathe(0.72, 0.39, [[0.05, 0.167], [0.056, 0.23], [0.06, 0.234], [0.048, 0.236]], lit(PAL.clay, 0.55), 12); k.lathe(0.72, 0.39, [[0.05, 0.226], [0, 0.228]], { c: '#e8a24a', top: '#e8a24a', glow: '#5a3410', foot: 1 }, 10); k.tube([[0.74, 0.225, 0.38], [0.79, 0.29, 0.35]], 0.006, lit(PAL.steelLight, 0.4), 5);
    for (const [u, w] of [[0.83, 0.36], [0.83, 0.44], [0.64, 0.45]]) k.lathe(u, w, [[0.012, 0.167], [0.027, 0.184], [0.022, 0.182], [0, 0.178]], lit(PAL.cream, 0.45), 8); k.at([0.75, 0.33, 0.056], () => icon(k, 'moon', 0, -0.02, 0.1, PAL.amber, PAL.cyan, 0, 0.006)); pendant(k, 0.75, 0.42, 0.44, '#d99a34');
    k.box(0.62, 0, 0.72, 0.86, 0.1, 0.86, lit(PAL.leaf, 0.62, { r: 0.012 })); k.box(0.61, 0.1, 0.71, 0.87, 0.116, 0.87, lit(blend(PAL.leaf, PAL.cream, 0.3), 0.55)); k.lathe(0.68, 0.79, [[0.026, 0.116], [0.03, 0.15], [0.01, 0.165], [0, 0.16]], lit(PAL.steelLight, 0.45), 8);
  }
}
/** The pieces you can use (decision 218), on top of the room's own furniture: a pool of light on the floor in front of each
 *  while it works, and a model for those the room didn't have before. */
export function pieces3(k: Clay, kind: PlaceKind, lit: Lit) {
  const glows = (c: string, glow: string): Paint => ({ c, glow, r: 0.004, foot: 1 });
  for (const id of PLACES[kind].pieces) {
    const [x0, y0, x1, y1] = PIECES[id].box, m = 0.045;
    // Its light spills out round its foot: the outline your eye finds first.
    if (id !== 'floor') k.box(Math.max(0.055, x0 - m), 0.0205, Math.max(0.055, y0 - m), Math.min(0.945, x1 + m), 0.0225, Math.min(0.945, y1 + m), { c: '#ffd79a', glow: blend(PAL.amber, '#000000', 0.42), r: 0.001, foot: 1 });
    MODEL[id]?.(k, lit, glows);
  }
}
type Glows = (c: string, glow: string) => Paint;
const basin = (k: Clay, lit: Lit, glows: Glows, x: number, z: number, f: 1 | 0) => k.at([x, 0, z], () => {
  // A basin with a bent tap and a blue drop of light over it.
  k.box(-0.055, 0.0, -0.08, 0.055, 0.17, 0.08, lit(PAL.teal, 0.6)); k.box(-0.065, 0.17, -0.09, 0.065, 0.195, 0.09, lit(PAL.cream, 0.45)); k.box(-0.035, 0.193, -0.055, 0.045, 0.198, 0.055, glows('#8fdcf0', '#3f9fc0'));
  k.tube([[-0.045, 0.195, 0], [-0.045, 0.275, 0], [-0.01, 0.295, 0], [0.012, 0.265, 0]], 0.011, lit(PAL.steelLight, 0.4), 6);
  k.at([-0.05, 0.37, 0], () => { k.ball(0, 0, 0, 0.034, 0.034, 0.034, glows('#8fe6ff', PAL.cyan), 9, 6); k.lathe(0, 0, [[0.029, 0.018], [0, 0.07]], glows('#8fe6ff', PAL.cyan), 9); });
}, [0, f ? Math.PI / 2 : 0, 0]);
const screen3 = (k: Clay, x: number, y: number, z: number, w: number, h: number, c: string) => { k.box(x - w / 2 - 0.012, y - 0.012, z - 0.03, x + w / 2 + 0.012, y + h + 0.012, z, { c: PAL.ink, r: 0.008 }); k.box(x - w / 2, y, z - 0.004, x + w / 2, y + h, z + 0.004, { c, glow: c, r: 0.003, foot: 1 }); };
const MODEL: Partial<Record<PieceId, (k: Clay, lit: Lit, glows: Glows) => void>> = {
  tap: (k, lit, g) => basin(k, lit, g, 0.115, 0.42, 0), sink: (k, lit, g) => basin(k, lit, g, 0.12, 0.48, 0), water: (k, lit, g) => { k.at([0.74, 0.115, 0.79], () => { k.can(0.03, 0, 0, 0.05, 0.13, lit(PAL.steelLight, 0.4), 12); k.ball(0.03, 0.17, 0, 0.026, 0.03, 0.026, g('#8fe6ff', PAL.cyan), 8, 6); }); },
  shelves: (k, _l, g) => k.box(0.09, 0.335, 0.2, 0.91, 0.35, 0.215, g(PAL.bulb, PAL.bulb)),
  magazines: (k, _l, g) => { for (let i = 0; i < 8; i++) k.at([0.15 + i * 0.1, 0.1 + (i % 2) * 0.11, 0.228], () => k.box(-0.035, 0, 0, 0.035, 0.1, 0.008, g([PAL.magenta, PAL.cyan, PAL.amber, PAL.mint][i % 4], blend([PAL.magenta, PAL.cyan, PAL.amber, PAL.mint][i % 4], '#000000', 0.5))), [-0.25, 0, 0]); k.box(0.09, 0.335, 0.2, 0.91, 0.35, 0.215, g(PAL.bulb, PAL.bulb)); },
  snacks: (k, _l, g) => { for (const x of [0.11, 0.33]) k.can(x, 0, 0.635, 0.006, 0.2, { c: PAL.steel, r: 0.002 }, 5); k.box(0.1, 0.19, 0.626, 0.34, 0.225, 0.644, g(PAL.bulb, PAL.amber)); },
  tickets: (k, lit, g) => { k.box(0.1, 0, 0.64, 0.28, 0.36, 0.8, lit('#3f7fa8', 0.55, { r: 0.016 })); screen3(k, 0.19, 0.2, 0.806, 0.12, 0.09, PAL.cyan); k.box(0.14, 0.1, 0.8, 0.24, 0.12, 0.812, g(PAL.amber, PAL.amber)); k.box(0.1, 0.36, 0.64, 0.28, 0.39, 0.8, g(PAL.bulb, PAL.amber)); },
  cabinet: (k, lit, g) => { k.box(0.1, 0, 0.64, 0.28, 0.4, 0.76, lit('#5a3f86', 0.5, { r: 0.016 })); k.box(0.1, 0.0, 0.7, 0.28, 0.17, 0.83, lit('#5a3f86', 0.5, { r: 0.012 })); screen3(k, 0.19, 0.2, 0.768, 0.14, 0.12, PAL.magenta); k.box(0.1, 0.35, 0.755, 0.28, 0.395, 0.775, g(PAL.amber, PAL.amber)); for (const [x, c] of [[0.15, PAL.clay], [0.2, PAL.cyan], [0.24, PAL.mint]] as const) k.ball(x, 0.178, 0.79, 0.012, 0.012, 0.012, g(c, c), 6, 4); },
  stool: (k, _l, g) => { stool(k, 0.34, 0.51, PAL.clay, 0.15, blend(PAL.clay, '#000000', 0.5)); k.lathe(0.34, 0.51, [[0.045, 0.4], [0.02, 0.44], [0, 0.445]], { c: PAL.teal, foot: 0.9 }, 10); k.ball(0.34, 0.398, 0.51, 0.024, 0.018, 0.024, g(PAL.bulb, PAL.bulb), 8, 5); },
  window: (k, _l, g) => k.box(0.95, 0.1, 0.58, 0.965, 0.12, 0.92, g(PAL.bulb, PAL.amber)),
  restroom: (k, lit, g) => { k.box(0.68, 0, 0.05, 0.9, 0.36, 0.066, lit(PAL.woodDark, 0.6)); k.box(0.7, 0.01, 0.064, 0.88, 0.34, 0.076, lit('#5f9fc0', 0.4)); k.ball(0.855, 0.17, 0.08, 0.01, 0.01, 0.01, lit(PAL.amber, 0.3), 6, 4); k.box(0.745, 0.215, 0.076, 0.835, 0.29, 0.081, g('#eafcff', '#7fd8e8')); k.box(0.72, 0.375, 0.052, 0.86, 0.405, 0.07, g(PAL.mint, PAL.mint)); },
  oven: (k, lit, g) => { k.box(0.72, 0, 0.62, 0.94, 0.28, 0.88, lit('#b7664d', 0.5, { r: 0.02 })); k.box(0.711, 0.09, 0.68, 0.722, 0.19, 0.82, g('#ffb35a', '#ff8a2e')); k.lathe(0.86, 0.75, [[0.035, 0.28], [0.03, 0.4], [0, 0.4]], lit(PAL.steel, 0.6), 9); for (let i = 0; i < 3; i++) k.ball(0.77, 0.3, 0.68 + i * 0.07, 0.04, 0.026, 0.028, lit('#e0a05a', 0.35), 8, 5); },
  trays: (k, lit, g) => { for (const x of [0.73, 0.92]) for (const z of [0.61, 0.89]) k.can(x, 0, z, 0.009, 0.32, lit(PAL.steel, 0.5), 5); for (let i = 0; i < 3; i++) { k.box(0.72, 0.07 + i * 0.1, 0.6, 0.93, 0.082 + i * 0.1, 0.9, lit([PAL.clay, PAL.teal, PAL.amber][i], 0.45)); k.lathe(0.8, 0.68 + i * 0.05, [[0.02, 0.082 + i * 0.1], [0.045, 0.11 + i * 0.1], [0, 0.1 + i * 0.1]], lit(PAL.cream, 0.4), 9); } k.box(0.72, 0.32, 0.6, 0.93, 0.335, 0.9, g(PAL.bulb, PAL.amber)); },
  jacket: (k, lit, g) => { k.lathe(0.83, 0.75, [[0.06, 0], [0.05, 0.02], [0.016, 0.03], [0.016, 0.13]], lit(PAL.woodDark, 0.6), 9); k.box(0.76, 0.12, 0.68, 0.92, 0.15, 0.82, lit(PAL.woodLight, 0.55, { r: 0.01 })); k.box(0.89, 0.13, 0.67, 0.92, 0.34, 0.83, lit(PAL.woodLight, 0.55, { r: 0.01 })); k.box(0.875, 0.16, 0.655, 0.935, 0.355, 0.845, lit('#3a4a86', 0.35, { r: 0.025 })); k.box(0.868, 0.24, 0.76, 0.877, 0.29, 0.8, g('#ffffff', PAL.cyan)); },
  floor: (k) => { const C = [PAL.magenta, PAL.cyan, PAL.amber, '#8a5aff']; for (let i = 0; i < 16; i++) { const u = 0.36 + (i % 4) * 0.1, w = 0.36 + Math.floor(i / 4) * 0.1, c = C[(i + Math.floor(i / 4) * 2) % 4]; k.box(u + 0.004, 0.021, w + 0.004, u + 0.096, 0.03, w + 0.096, { c, glow: blend(c, '#000000', 0.35), r: 0.003, foot: 1 }); } k.ball(0.56, 0.5, 0.56, 0.05, 0.05, 0.05, { c: '#e8f4ff', glow: '#8fb8d8', gloss: 1, foot: 1 }, 10, 7); },
  machine: (k, _l, g) => k.box(0.1, 0.262, 0.236, 0.27, 0.28, 0.262, g(PAL.mint, PAL.mint)),
  bench: (k, _l, g) => k.box(0.31, 0.034, 0.703, 0.84, 0.046, 0.711, g(PAL.bulb, PAL.amber)),
  papers: (k, lit, g) => { k.box(0.3, 0.04, 0.052, 0.5, 0.33, 0.068, lit(PAL.woodDark, 0.6)); for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) k.box(0.312 + i * 0.062, 0.06 + r * 0.085, 0.068, 0.366 + i * 0.062, 0.13 + r * 0.085, 0.08, g(PAL.cream, blend(PAL.bulb, '#000000', 0.45))); k.box(0.3, 0.335, 0.052, 0.5, 0.35, 0.09, g(PAL.bulb, PAL.amber)); },
  computer: (k, lit) => { k.box(0.64, 0.13, 0.055, 0.9, 0.15, 0.18, lit(PAL.woodLight, 0.55)); for (const x of [0.65, 0.875]) k.box(x, 0, 0.07, x + 0.02, 0.13, 0.17, lit(PAL.woodDark, 0.6)); screen3(k, 0.77, 0.17, 0.1, 0.14, 0.1, PAL.cyan); k.box(0.71, 0.15, 0.125, 0.83, 0.157, 0.165, lit(PAL.plumMid, 0.5)); },
  records: (k, lit, g) => { for (let i = 0; i < 2; i++) { k.box(0.65 + i * 0.125, 0, 0.055, 0.765 + i * 0.125, 0.32, 0.17, lit(PAL.steel, 0.5, { r: 0.008 })); for (let r = 0; r < 3; r++) k.box(0.68 + i * 0.125, 0.06 + r * 0.095, 0.17, 0.735 + i * 0.125, 0.08 + r * 0.095, 0.178, g(PAL.amber, PAL.amber)); } },
  backrow: (k, _l, g) => { for (let i = 0; i < 4; i++) stool(k, 0.5 + i * 0.1, 0.36, PAL.clay, 0.12, blend(PAL.clay, '#000000', 0.55)); k.box(0.46, 0.153, 0.605, 0.84, 0.16, 0.615, g(PAL.bulb, PAL.amber)); },
  table: (k, _l, g) => k.box(0.46, 0.146, 0.618, 0.84, 0.156, 0.626, g(PAL.bulb, PAL.amber)),
  beds: (k, _l, g) => { for (const z of [0.13, 0.43, 0.73]) k.box(0.1, 0.175, z, 0.12, 0.19, z + 0.16, g(PAL.bulb, PAL.amber)); },
  clothes: (k, lit) => { for (let i = 0; i < 9; i++) k.ball(0.2 + (i % 3) * 0.075, 0.05 + (i > 5 ? 0.06 : 0), 0.3 + Math.floor(i / 3) * 0.13, 0.08, 0.05, 0.075, lit([PAL.clay, PAL.teal, PAL.amber, '#8a5a9c', '#d98aa8', PAL.cream][i % 6], 0.35), 9, 6); },
  soup: (k, _l, g) => { for (let i = 0; i < 3; i++) k.ball(0.72 + (i % 2) * 0.015, 0.27 + i * 0.035, 0.39, 0.02 - i * 0.004, 0.014, 0.02 - i * 0.004, g('#fff4de', '#c89a5a'), 7, 5); k.box(0.61, 0.14, 0.503, 0.89, 0.152, 0.511, g(PAL.bulb, PAL.amber)); },
};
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
