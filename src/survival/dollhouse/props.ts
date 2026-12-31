// Street furniture, each in a cell's own frame: x east, y up, z south, 0..1 is one cell; a person is 0.55 tall.
// Every object keeps the footprint and height of the one it replaces (render.ts), so hit shapes, hiding and paths still fit.
import { blend } from '../neon';
import { BOOTH, TERRACE, hash, terraceAt } from '../props';
import { Clay, type Paint, type V3 } from './clay';
import { PAL } from './look';
import { SLOT } from './people';
import { vanMesh } from './van';

const metal = (c: string, o: Partial<Paint> = {}): Paint => ({ c, r: 0.014, hi: 0.3, foot: 0.72, gloss: 0.2, ...o });
const wood = (c: string = PAL.wood, o: Partial<Paint> = {}): Paint => ({ c, r: 0.01, hi: 0.28, foot: 0.85, ...o });
/** Hiding places keep a breath of their own colour after dark, so you can find them. */
const dusk = (c: string) => blend(c, '#000000', 0.45);
const SHUT = 0.343;

/** Dumpster body: tapered and ribbed, on castors, with what the street has done to it. */
export function dumpster(k: Clay, x: number, y: number) {
  const c = ['#2f7f78', '#3d6f9c', '#8a5a9c'][Math.floor(hash(x, y, 801) * 3)], b = metal(c, { glow: dusk(c) }), flip = hash(x, y, 802) < 0.5;
  for (const u of [0.33, 0.8]) for (const w of [0.46, 0.76]) k.at([u, 0.028, w], () => k.lathe(0, 0, [[0.028, -0.014], [0.03, 0.014], [0, 0.014]], { c: PAL.rubber, foot: 1, hi: 0 }, 8), [0, 0, Math.PI / 2]);
  k.at([0, 0, 0], () => {
    k.box(0.27, 0.04, 0.42, 0.86, 0.32, 0.79, { ...b, foot: 0.55 });
    k.box(0.245, 0.285, 0.375, 0.885, 0.338, 0.825, { ...b, hi: 0.45, top: '#17141f' });
    for (const u of [0.36, 0.5, 0.64, 0.78]) k.box(u - 0.018, 0.06, 0.78, u + 0.018, 0.3, 0.808, b);
    for (const w of [0.52, 0.69]) k.box(0.85, 0.06, w - 0.018, 0.878, 0.3, w + 0.018, b);
    k.box(0.26, 0.055, 0.4, 0.87, 0.085, 0.8, metal(PAL.plum));
    k.box(0.27, 0.305, 0.824, 0.86, 0.318, 0.832, { c: '#ffc86a', glow: PAL.amber, power: 1.2, r: 0.003, foot: 1 }); k.box(0.884, 0.305, 0.4, 0.892, 0.318, 0.8, { c: '#ffc86a', glow: PAL.amber, power: 1.2, r: 0.003, foot: 1 });
    // Fork pockets, a hazard plate and stickers.
    k.box(0.875, 0.2, 0.55, 0.915, 0.255, 0.68, metal(PAL.amber, { hi: 0.4 }));
    k.at([0.43, 0.185, 0.806], () => { k.box(-0.055, -0.045, 0, 0.055, 0.045, 0.006, { c: PAL.cream, r: 0.003 }); for (const i of [-1, 0, 1]) k.panel([i * 0.034 - 0.018, -0.04, 0.008], [i * 0.034, -0.04, 0.008], [i * 0.034 + 0.02, 0.04, 0.008], [i * 0.034 + 0.002, 0.04, 0.008], { c: PAL.clay }); }, [0, 0, 0.08]);
    k.at([0.71, 0.2, 0.804], () => { k.lathe(0, 0, [[0.045, 0], [0.043, 0.008], [0, 0.008]], { c: PAL.magenta, foot: 1 }, 10); k.box(-0.018, 0.008, -0.018, 0.018, 0.012, 0.018, { c: PAL.cream, r: 0.004 }); }, [Math.PI / 2, 0, 0]);
  });
  // What didn't fit: tied bags and a flattened noodle box.
  const bag = (u: number, w: number, s: number, cc: string) => { k.lathe(u, w, [[0.4 * s, 0], [s, 0.45 * s], [0.95 * s, 0.95 * s], [0.45 * s, 1.5 * s], [0.13 * s, 1.72 * s], [0.3 * s, 2.0 * s], [0, 1.9 * s]], { c: cc, gloss: 0.35, foot: 0.6 }, 9); k.lathe(u, w, [[0.2 * s, 1.66 * s], [0.2 * s, 1.78 * s]], { c: PAL.amber, foot: 1 }, 6); };
  bag(flip ? 0.17 : 0.99, 0.72, 0.075, PAL.plumMid); bag(flip ? 0.12 : 0.985, 0.58, 0.058, '#3a4a63');
  k.at([flip ? 0.94 : 0.2, 0, 0.88], () => { k.box(-0.07, 0, -0.05, 0.07, 0.075, 0.05, { ...wood('#c08d5a'), foot: 0.8 }); k.box(-0.012, 0.07, -0.051, 0.012, 0.078, 0.052, { c: PAL.cream, r: 0.002 }); }, [0, 0.4, 0]);
}
/** The lid, in its own mesh so it can lift: two flaps with a grip and a rim. */
export function dumpsterLid(k: Clay, x: number, y: number) {
  const c = metal(PAL.plumMid, { gloss: 0.4, hi: 0.35, under: true });
  for (const [a, b] of [[0.232, 0.561], [0.569, 0.898]]) { k.box(a, SHUT, 0.362, b, SHUT + 0.036, 0.838, { ...c, r: 0.02 }); for (const w of [0.47, 0.6, 0.73]) k.box(a + 0.04, SHUT + 0.03, w - 0.015, b - 0.04, SHUT + 0.044, w + 0.015, c); k.box((a + b) / 2 - 0.05, SHUT + 0.004, 0.835, (a + b) / 2 + 0.05, SHUT + 0.022, 0.862, metal(PAL.steelLight, { under: true })); }
  if (hash(x, y, 803) < 0.6) k.at([0.4, SHUT + 0.046, 0.52], () => { k.lathe(0, 0, [[0.02, 0], [0.026, 0.05], [0.023, 0.055], [0, 0.05]], { c: PAL.cream, foot: 0.9 }, 8); }, [0, 0, 0]);
}

/** Bench: worn slats on cast legs, somebody's coffee still on it, past the armrest so there is room to sit (seat.ts). */
export function bench(k: Clay, x: number, y: number) {
  const iron = metal(PAL.plum, { hi: 0.4 });
  for (const u of [0.29, 0.71]) {
    k.bend([[u, 0, 0.63], [u, 0.07, 0.59], [u, 0.125, 0.6]], 0.016, iron, 5, 5); k.bend([[u, 0, 0.42], [u, 0.12, 0.45], [u, 0.3, 0.405]], 0.016, iron, 6, 5);
    k.bend([[u, 0.13, 0.6], [u, 0.21, 0.615], [u, 0.215, 0.53], [u, 0.2, 0.44]], 0.013, iron, 7, 5); k.box(u - 0.03, 0, 0.39, u + 0.03, 0.02, 0.65, iron);
  }
  const tone = [PAL.wood, PAL.woodLight, '#a96a38'];
  for (let i = 0; i < 4; i++) k.box(0.235, 0.128, 0.445 + i * 0.047, 0.765, 0.15, 0.485 + i * 0.047, wood(tone[(i + x) % 3], { r: 0.008, hi: 0.35 }));
  for (let i = 0; i < 3; i++) k.at([0.5, 0.185 + i * 0.045, 0.435 - i * 0.012], () => k.box(-0.265, 0, -0.01, 0.265, 0.036, 0.01, wood(tone[(i + y) % 3], { hi: 0.4, foot: 0.95 })), [-0.22, 0, 0]);
  if (hash(x, y, 804) < 0.7) { k.can(0.737, 0.15, 0.47, 0.019, 0.05, { c: PAL.cream, foot: 0.9 }, 8, 0.023); k.can(0.737, 0.165, 0.47, 0.0225, 0.018, { c: PAL.teal, foot: 1 }, 8, 0.0235); k.can(0.737, 0.2, 0.47, 0.025, 0.01, { c: PAL.plum }, 8); }
  k.at([0.38, 0.151, 0.53], () => { k.box(-0.055, 0, -0.035, 0.055, 0.006, 0.035, { c: PAL.cream, r: 0.002 }); k.panel([-0.04, 0.0075, 0.02], [0.0, 0.0075, 0.02], [0.0, 0.0075, -0.02], [-0.04, 0.0075, -0.02], { c: PAL.clay, out: [0, 1, 0] }); }, [0, 0.5, 0]);
}

/** Street lamp: a cosy lantern on a hacked city pole. The light sits exactly where the renderer's lamp light is (0, h, 0). */
export function lamp(k: Clay, h: number, seed: number, slim = false) {
  const iron = metal(PAL.plum, { hi: 0.45 });
  k.lathe(0, 0, [[0.075, 0], [0.075, 0.035], [0.05, 0.055], [0.04, 0.13], [0.024, 0.16], [0.018, 0.2]], iron, 8);
  k.can(0, 0.19, 0, 0.0155, h - 0.27, { ...iron, foot: 0.9 }, 8, 0.012); k.lathe(0, 0, [[0.017, 0.42], [0.022, 0.43], [0.022, 0.45], [0.017, 0.46]], metal('#c79a4a'), 8);
  // Lantern: cup, warm glass, brim and cap.
  k.lathe(0, 0, [[0.018, h - 0.1], [0.05, h - 0.075], [0.056, h - 0.055], [0.04, h - 0.05]], iron, 10);
  k.lathe(0, 0, [[0.044, h - 0.052], [0.062, h + 0.0], [0.056, h + 0.045]], { c: PAL.cream, glow: PAL.bulb, foot: 1 }, 10);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; k.tube([[Math.cos(a) * 0.048, h - 0.055, Math.sin(a) * 0.048], [Math.cos(a) * 0.067, h, Math.sin(a) * 0.067], [Math.cos(a) * 0.062, h + 0.045, Math.sin(a) * 0.062]], 0.006, iron, 4); }
  k.lathe(0, 0, [[0.06, h + 0.042], [0.098, h + 0.046], [0.094, h + 0.058], [0.05, h + 0.088], [0.016, h + 0.1], [0.012, h + 0.13], [0, h + 0.135]], { ...iron, foot: 1.1 }, 10);
  if (slim) return;
  // The retrofit: junction box, status light, a cable spiralling down, a little camera, a lost-cat flyer.
  k.box(-0.035, 0.5, 0.012, 0.035, 0.61, 0.06, metal(PAL.tealDark, { hi: 0.5, foot: 0.9 })); k.box(-0.02, 0.575, 0.058, -0.004, 0.59, 0.064, { c: PAL.mint, glow: PAL.mint, r: 0.002 }); k.box(0.004, 0.575, 0.058, 0.02, 0.59, 0.064, { c: PAL.amber, glow: PAL.amber, r: 0.002 });
  k.bend(Array.from({ length: 7 }, (_, i) => { const a = i * 1.5 + seed * 6; return [Math.cos(a) * 0.02, 0.5 - i * 0.05, Math.sin(a) * 0.02] as V3; }), 0.006, { c: PAL.ink }, 18, 4);
  if (seed < 0.5) { k.tube([[0, 0.7, 0], [0.07, 0.715, 0.02]], 0.008, iron, 4); k.at([0.085, 0.71, 0.03], () => { k.box(-0.03, -0.016, -0.016, 0.035, 0.018, 0.016, metal(PAL.cream, { foot: 0.85, under: true })); k.box(0.033, -0.01, -0.01, 0.038, 0.01, 0.01, { c: PAL.ink, r: 0.002 }); }, [0, -0.5, -0.3]); }
  else k.at([0.0, 0.33, 0.024], () => { k.box(-0.03, -0.045, 0, 0.03, 0.045, 0.004, { c: PAL.cream, r: 0.002, foot: 0.95 }); k.box(-0.02, -0.01, 0.003, 0.02, 0.03, 0.006, { c: PAL.clay, r: 0.002 }); }, [0, 0.35, 0.06]);
}

/** Phone booth: glazed timber box with a lit crown, hollow, because you step inside. Its door and receiver move, so they are pieces of their own. */
export function booth(k: Clay, x: number, y: number) {
  const c = metal(PAL.clay, { hi: 0.35, foot: 0.7 }), { a, b } = BOOTH, m = 0.5;
  k.box(a - 0.015, 0, a - 0.015, b + 0.015, BOOTH.floor, b + 0.015, metal(PAL.plumMid));
  for (const u of [a, b]) for (const w of [a, b]) k.box(u - 0.018, 0.04, w - 0.018, u + 0.018, 0.87, w + 0.018, c);
  k.box(a - 0.005, 0.05, a - 0.005, b + 0.005, 0.17, a + 0.02, c); k.box(a - 0.005, 0.05, a, a + 0.02, 0.17, b, c); k.box(b - 0.008, 0.05, a, b + 0.005, 0.17, b, c);
  // Inside: back wall, shelf, phone and a curly cord.
  k.box(a, 0.17, a, b, 0.83, a + 0.02, { c: PAL.cream, glow: '#7a5a34', foot: 0.9 }); k.box(a, 0.17, a, a + 0.02, 0.83, b, { c: PAL.creamShade, glow: '#7a5a34', foot: 0.9 });
  k.at([0, 0.13, 0], () => {
    k.box(m - 0.07, 0.31, a + 0.02, m + 0.07, 0.49, a + 0.075, metal(PAL.tealDark, { foot: 0.9 })); k.box(m - 0.05, 0.415, a + 0.072, m + 0.05, 0.47, a + 0.082, { c: PAL.mint, glow: PAL.mint, r: 0.004 });
    for (let i = 0; i < 9; i++) k.box(m - 0.035 + (i % 3) * 0.026, 0.33 + Math.floor(i / 3) * 0.024, a + 0.072, m - 0.018 + (i % 3) * 0.026, 0.346 + Math.floor(i / 3) * 0.024, a + 0.084, { c: PAL.cream, r: 0.003 });
    k.bend([[m + 0.095, 0.32, a + 0.09], [m + 0.05, 0.25, a + 0.13], [m, 0.27, a + 0.09], [m, 0.31, a + 0.07]], 0.006, { c: PAL.ink }, 8, 4);
  });
  // Glazing bars on the side you see; the door has its own.
  for (const v of [0.33, 0.49, 0.65]) k.box(b - 0.008, v - 0.007, a, b + 0.008, v + 0.007, b, c);
  k.box(b - 0.008, 0.17, m - 0.007, b + 0.008, 0.81, m + 0.007, c);
  // Crown: a lit fascia and a domed cap with an antenna.
  k.box(a - 0.03, 0.81, a - 0.03, b + 0.03, 0.9, b + 0.03, { ...c, r: 0.02, foot: 0.9 });
  k.box(a + 0.01, 0.828, b + 0.026, b - 0.01, 0.882, b + 0.036, { c: PAL.cream, glow: PAL.bulb, r: 0.008, foot: 1 }); k.box(b + 0.026, 0.828, a + 0.01, b + 0.036, 0.882, b - 0.01, { c: PAL.cream, glow: PAL.bulb, r: 0.008, foot: 1 });
  k.at([m, 0.895, m], () => k.lathe(0, 0, [[0.225, 0], [0.2, 0.035], [0.12, 0.062], [0, 0.07]], { ...c, hi: 0.08, foot: 1 }, 4), [0, Math.PI / 4, 0]);
  k.tube([[a + 0.06, 0.91, a + 0.06], [a + 0.05, 1.07, a + 0.05]], 0.007, { c: PAL.ink }, 4); k.ball(a + 0.05, 1.08, a + 0.05, 0.014, 0.014, 0.014, { c: PAL.magenta, glow: PAL.magenta }, 6, 4);
}

/** The booth's door, shut: a glazed leaf with the ad screen on its foot, hung on the left post (render3d.ts swings it). */
export function boothDoor(k: Clay, x: number, y: number) {
  const c = metal(PAL.clay, { hi: 0.35, foot: 0.7 }), { a, b } = BOOTH, m = 0.5, u0 = a + 0.02, u1 = b - 0.02;
  k.box(u0, 0.055, b - 0.008, u1, 0.17, b + 0.005, c); k.box(u0, 0.79, b - 0.008, u1, 0.808, b + 0.008, c);
  for (const u of [u0, u1 - 0.016]) k.box(u, 0.16, b - 0.008, u + 0.016, 0.8, b + 0.008, c);
  for (const v of [0.33, 0.49, 0.65]) k.box(u0, v - 0.007, b - 0.008, u1, v + 0.007, b + 0.008, c);
  k.box(m - 0.007, 0.17, b - 0.008, m + 0.007, 0.8, b + 0.008, c);
  k.box(u1 - 0.014, 0.4, b + 0.006, u1 - 0.002, 0.48, b + 0.022, metal('#c79a4a', { hi: 0.5 }));
  // A little ad screen low on the street side.
  k.box(a + 0.035, 0.065, b, b - 0.035, 0.155, b + 0.012, { c: PAL.ink, r: 0.006 }); k.box(a + 0.047, 0.075, b + 0.01, b - 0.047, 0.145, b + 0.016, { c: '#4fc9d8', glow: PAL.cyan, r: 0.003, foot: 1 }); k.tube([[m - 0.06, 0.095, b + 0.019], [m - 0.02, 0.125, b + 0.019], [m + 0.02, 0.1, b + 0.019], [m + 0.06, 0.13, b + 0.019]], 0.006, { c: PAL.magenta, glow: PAL.magenta, foot: 1 }, 4);
  if (hash(x, y, 805) < 0.8) k.at([0.62, 0.24, b + 0.012], () => { k.box(-0.035, -0.03, 0, 0.035, 0.03, 0.004, { c: PAL.amber, r: 0.002 }); }, [0, 0, -0.15]);
}
/** The receiver on its hook: gone from there while you hold it. */
export function boothReceiver(k: Clay) {
  const { a } = BOOTH, m = 0.5;
  k.bend([[m + 0.095, 0.57, a + 0.09], [m + 0.115, 0.51, a + 0.11], [m + 0.095, 0.45, a + 0.09]], 0.014, metal(PAL.cream, { hi: 0.4 }), 6, 5, 0.014, true);
}

/** Clothes bank: round-shouldered, a hatch, its picture on two sides. */
export function clothesBin(k: Clay, x: number, y: number) {
  const c = metal(PAL.leaf, { hi: 0.4, glow: dusk(PAL.leaf) });
  k.box(0.405, 0.02, 0.405, 0.755, 0.42, 0.705, { ...c, r: 0.05 }); k.box(0.39, 0, 0.39, 0.77, 0.05, 0.72, metal(PAL.plumMid));
  k.box(0.45, 0.26, 0.7, 0.71, 0.36, 0.72, metal(PAL.leafDark)); k.box(0.465, 0.275, 0.712, 0.695, 0.35, 0.732, metal(PAL.steelLight, { hi: 0.2 })); k.box(0.53, 0.262, 0.72, 0.63, 0.28, 0.76, metal(PAL.steel, { under: true }));
  k.box(0.47, 0.09, 0.7, 0.69, 0.2, 0.71, { c: PAL.cream, r: 0.004 }); k.at([0.61, 0.145, 0.712], () => { for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; k.tube([[Math.cos(a) * 0.035, Math.sin(a) * 0.035, 0], [Math.cos(a + 1.5) * 0.035, Math.sin(a + 1.5) * 0.035, 0]], 0.008, { c: PAL.leafDark }, 4); } });
  // A strip of its own light, so it can be found at night.
  k.box(0.43, 0.385, 0.702, 0.73, 0.4, 0.712, { c: '#8fe8b8', glow: PAL.mint, power: 1.3, r: 0.004, foot: 1 }); k.box(0.752, 0.385, 0.43, 0.762, 0.4, 0.68, { c: '#8fe8b8', glow: PAL.mint, power: 1.3, r: 0.004, foot: 1 });
  // The same hatch on the other side you see: it is used from all round.
  k.box(0.745, 0.26, 0.445, 0.765, 0.36, 0.665, metal(PAL.leafDark)); k.box(0.757, 0.275, 0.46, 0.777, 0.35, 0.65, metal(PAL.steelLight, { hi: 0.2 })); k.box(0.765, 0.262, 0.51, 0.805, 0.28, 0.6, metal(PAL.steel, { under: true }));
  k.box(0.75, 0.075, 0.475, 0.762, 0.24, 0.635, { c: PAL.cream, r: 0.004 }); k.at([0.764, 0.16, 0.555], () => k.slab([[-0.03, -0.06], [0.03, -0.06], [0.03, 0.01], [0.05, -0.01], [0.065, 0.02], [0.03, 0.055], [-0.03, 0.055], [-0.065, 0.02], [-0.05, -0.01], [-0.03, 0.01]], 0, 0.006, { c: PAL.clay, foot: 1 }, 0.002), [0, Math.PI / 2, 0], [0.85, 0.85, 1]);
}

/** A terrace corner. People stand in the middle of the cell, so everything sits behind them. One in five is a noodle cart instead of
 *  a table; under a street lamp the table goes without its parasol. */
export function terrace(k: Clay, low: Clay, x: number, y: number, lit: boolean) {
  const { cart: noodles, stools } = terraceAt(x, y);
  if (noodles && !lit) k.at([-0.18, 0, -0.2], () => cart(k, hash(x, y, 809)));
  else k.at([TERRACE.at - 0.5, 0, TERRACE.at - 0.5], () => parasol(k, x, y, lit));
  stools.forEach((s, i) => stool(k, s.u, s.w, [PAL.clay, PAL.teal, PAL.amber][i]));
  if (hash(x, y, 810) < 0.4) planter(low, 0.88, 0.12, 1.2, hash(x, y, 811));
}
/** Noodle cart: two pots under a striped roof, a counter with bowls, paper lanterns, one wheel each side. */
function cart(k: Clay, seed: number) {
  const c = seed < 0.5 ? PAL.clay : PAL.teal, stripe = seed < 0.5 ? PAL.cream : '#e3a23a';
  k.at([0.5, 0, 0.5], () => {
    for (const w of [-0.13, 0.17]) k.at([0.02, 0.07, w], () => { k.lathe(0, 0, [[0.07, -0.012], [0.072, 0.012], [0.055, 0.014], [0.05, 0.006], [0, 0.006]], { c: PAL.woodDark, foot: 1 }, 12); k.lathe(0, 0, [[0.018, 0.006], [0.016, 0.022], [0, 0.022]], { c: PAL.amber }, 7); }, [Math.PI / 2, 0, 0]);
    k.box(-0.24, 0.06, -0.12, 0.24, 0.21, 0.14, wood(c, { hi: 0.35, foot: 0.7 })); for (let i = 0; i < 4; i++) k.box(-0.215 + i * 0.11, 0.085, 0.135, -0.12 + i * 0.11, 0.185, 0.148, wood(blend(c, '#ffffff', 0.14)));
    k.box(-0.27, 0.21, -0.14, 0.27, 0.232, 0.19, wood(PAL.woodLight)); k.box(0.235, 0.085, -0.1, 0.25, 0.185, 0.12, wood(blend(c, '#ffffff', 0.14)));
    for (const [u, q] of [[-0.13, 0], [0.02, 1]] as const) { k.lathe(u, -0.03, [[0.055, 0.23], [0.06, 0.29], [0.063, 0.295], [0.052, 0.297]], metal(PAL.steelLight), 12); k.lathe(u, -0.03, [[0.052, 0.288], [0, 0.289]], { c: q ? '#d9773f' : '#e8c26a', top: q ? '#d9773f' : '#e8c26a', foot: 1 }, 10); }
    for (const [u, w] of [[0.14, 0.11], [0.2, 0.0], [-0.02, 0.13]]) k.lathe(u, w, [[0.016, 0.232], [0.036, 0.255], [0.032, 0.253], [0, 0.248]], { c: PAL.cream, top: '#e0a04a', foot: 0.85 }, 9);
    for (const u of [-0.23, 0.23]) for (const w of [-0.1, 0.13]) k.can(u, 0.22, w, 0.009, 0.36, { c: PAL.woodDark, foot: 0.9 }, 5);
    for (let i = 0; i < 6; i++) { const a = -0.29 + i * 0.0967, e = a + 0.0967, cc = i % 2 ? stripe : c; k.panel([a, 0.565, 0.21], [e, 0.565, 0.21], [e, 0.65, -0.01], [a, 0.65, -0.01], { c: cc, out: [0, 1, 0.4] }, [0.9, 0.9, 1.05, 1.05]); k.panel([a, 0.565, -0.2], [e, 0.565, -0.2], [e, 0.65, -0.01], [a, 0.65, -0.01], { c: cc, out: [0, 1, -0.4] }); k.panel([a, 0.525, 0.21], [e, 0.525, 0.21], [e, 0.565, 0.21], [a, 0.565, 0.21], { c: cc, out: [0, 0, 1] }, [0.8, 0.8, 0.95, 0.95]); }
    k.panel([0.29, 0.565, 0.21], [0.29, 0.565, -0.2], [0.29, 0.65, -0.01], [0.29, 0.65, -0.01], { c, out: [1, 0, 0] });
    for (const u of [-0.17, 0.17]) { k.lathe(u, 0.2, [[0.018, 0.43], [0.038, 0.45], [0.042, 0.475], [0.036, 0.5], [0.018, 0.515], [0, 0.52]], { c: '#e8743c', glow: '#ff9a4a', foot: 1 }, 9); }
  });
}
/** Café table: striped parasol above head height, bistro table, a cup and a cake. */
function parasol(k: Clay, x: number, y: number, bare = false) {
  const pick = [[PAL.clay, PAL.cream], [PAL.teal, PAL.cream], ['#e3a23a', PAL.cream], ['#8a5a9c', PAL.cream]][Math.floor(hash(x, y, 5) * 4)], m = 0.5, iron = metal(PAL.plum, { hi: 0.4 });
  k.lathe(m, m, [[0.085, 0], [0.085, 0.02], [0.03, 0.035], [0.016, 0.05]], iron, 9); k.can(m, 0.03, m, 0.012, bare ? 0.2 : 0.7, { c: PAL.woodLight, foot: 0.8 }, 6);
  k.lathe(m, m, [[0.02, 0.215], [0.135, 0.225], [0.14, 0.232], [0.14, 0.242], [0.132, 0.248], [0, 0.248]], { c: PAL.woodLight, hi: 0.25, foot: 0.8 }, 14);
  // Two in ten are furled, so a row of tables never repeats itself.
  const kind = hash(x, y, 807);
  if (bare) k.can(m - 0.05, 0.248, m, 0.014, 0.075, { c: PAL.teal }, 7);
  else if (kind < 0.22) k.lathe(m, m, [[0.016, 0.36], [0.05, 0.4], [0.062, 0.46], [0.045, 0.6], [0.018, 0.72], [0, 0.76]], { c: pick[0], foot: 0.7, hi: 0 }, 8);
  else {
  // Canopy: eight panels, a scalloped valance and a finial.
  const n = 8, R = 0.29, y0 = 0.575, P = (i: number, r: number, v: number): V3 => { const a = ((i + 0.5) / n) * Math.PI * 2; return [m + Math.cos(a) * r, v, m + Math.sin(a) * r]; };
  for (let i = 0; i < n; i++) {
    const c = pick[i % 2], a = ((i + 1) / n) * Math.PI * 2, out: V3 = [Math.cos(a), 1.6, Math.sin(a)], side: V3 = [Math.cos(a), 0.1, Math.sin(a)];
    k.panel(P(i, R, y0), P(i + 1, R, y0), P(i + 1, 0.13, 0.665), P(i, 0.13, 0.665), { c, out }, [0.86, 0.86, 1, 1]); k.panel(P(i, 0.13, 0.665), P(i + 1, 0.13, 0.665), P(i + 1, 0.004, 0.71), P(i, 0.004, 0.71), { c, out }, [1, 1, 1.08, 1.08]);
    const e = P(i, R, y0), f = P(i + 1, R, y0), mid = [(e[0] + f[0]) / 2, y0 - 0.05, (e[2] + f[2]) / 2] as V3, lo = (q: V3, v: number): V3 => [q[0], v, q[2]];
    k.panel(lo(e, y0 - 0.022), mid, mid, e, { c, out: side }, [0.8, 0.8, 0.8, 0.95]); k.panel(mid, lo(f, y0 - 0.022), f, e, { c, out: side }, [0.8, 0.8, 0.95, 0.95]);
  }
  k.ball(m, 0.725, m, 0.018, 0.022, 0.018, { c: PAL.amber }, 6, 5);
  }
  if (kind > 0.45) k.at([0.54, 0.248, 0.47], () => { k.box(-0.05, 0, -0.035, 0.05, 0.006, 0.035, { c: PAL.steelLight, r: 0.002 }); k.at([0, 0.005, -0.035], () => k.box(-0.05, 0, -0.004, 0.05, 0.065, 0.003, { c: PAL.ink, r: 0.002, glow: '#0e4a55' }), [-0.3, 0, 0]); }, [0, 0.5, 0]);
  cup(k, 0.44, 0.248, 0.57); k.lathe(0.57, 0.56, [[0.035, 0.248], [0.036, 0.254], [0, 0.254]], { c: PAL.cream }, 9); k.box(0.553, 0.254, 0.545, 0.587, 0.28, 0.575, { c: '#8a4b3c', top: '#f3b6c4', r: 0.004 });
}
export function stool(k: Clay, u: number, w: number, c: string, h = 0.15, glow?: string) {
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; k.tube([[u + Math.cos(a) * 0.055, 0, w + Math.sin(a) * 0.055], [u + Math.cos(a) * 0.03, h - 0.02, w + Math.sin(a) * 0.03]], 0.009, { c: PAL.woodDark, glow }, 4); }
  k.lathe(u, w, [[0.045, h - 0.025], [0.058, h - 0.012], [0.058, h], [0.045, h + 0.01], [0, h + 0.012]], { c, glow, hi: 0.2, foot: 0.8 }, 10);
}
export function cup(k: Clay, u: number, v: number, w: number, c: string = PAL.cream, glow?: string) {
  k.lathe(u, w, [[0.028, v], [0.03, v + 0.005], [0, v + 0.005]], { c, glow, foot: 0.95 }, 8); k.lathe(u, w, [[0.011, v + 0.005], [0.019, v + 0.03], [0.016, v + 0.028], [0, v + 0.024]], { c, top: '#6b3f26', glow, foot: 0.9 }, 8);
}
export function planter(k: Clay, u: number, w: number, s = 1, seed = 0, glow?: string) {
  k.lathe(u, w, [[0.045 * s, 0], [0.062 * s, 0.08 * s], [0.07 * s, 0.082 * s], [0.07 * s, 0.1 * s], [0.05 * s, 0.1 * s], [0, 0.09 * s]], { c: PAL.clay, top: PAL.woodDark, glow, foot: 0.7 }, 9);
  const g = [PAL.leaf, PAL.leafLight, PAL.leafDark];
  for (let i = 0; i < 6; i++) { const a = i * 2.4 + seed * 6, r = 0.035 * s + (i % 2) * 0.02 * s; k.ball(u + Math.cos(a) * r, (0.125 + (i % 3) * 0.035) * s, w + Math.sin(a) * r, 0.036 * s, 0.042 * s, 0.036 * s, { c: g[i % 3], sway: 0.25, glow, foot: 0.7 }, 6, 5); }
}
/** `sway` of a fountain's basin: below zero nothing moves in the wind, and the street's shader leaves it out of what water mirrors (water.ts). */
const BASIN = -1;
/** Fountain: an eight-sided basin with a tiled rim, a second bowl and a light ring under the water. */
export function fountain(k: Clay) {
  const stone: Paint = { c: PAL.paverWarm, hi: 0.35, foot: 0.65 }, m = 0.5;
  k.at([m, 0, m], () => {
    k.lathe(0, 0, [[0.4, 0], [0.4, 0.03], [0.37, 0.05], [0.37, 0.12], [0.4, 0.13], [0.4, 0.155], [0.33, 0.158], [0.325, 0.12]], { ...stone, sway: BASIN }, 8);
    k.lathe(0, 0, [[0.33, 0.11], [0, 0.112]], { c: '#5fb3c9', top: '#5fb3c9', gloss: 1, foot: 1 }, 8); k.lathe(0, 0, [[0.29, 0.114], [0.265, 0.1145]], { c: PAL.cyan, top: '#8fd6e2', glow: '#1c8ea0', foot: 1 }, 8);
    k.lathe(0, 0, [[0.07, 0.1], [0.045, 0.16], [0.045, 0.25], [0.16, 0.3], [0.165, 0.325], [0.135, 0.326], [0.03, 0.3]], stone, 8); k.lathe(0, 0, [[0.135, 0.318], [0, 0.32]], { c: '#8fd0de', top: '#8fd0de', gloss: 1, foot: 1 }, 8);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; k.at([Math.cos(a) * 0.372, 0.085, Math.sin(a) * 0.372], () => k.box(-0.004, -0.02, -0.05, 0.006, 0.02, 0.05, { c: i % 2 ? PAL.teal : PAL.clay, r: 0.003, sway: BASIN }), [0, -a, 0]); }
    for (let i = 0; i < 5; i++) { const a = i * 1.257; k.bend([[Math.cos(a) * 0.14, 0.325, Math.sin(a) * 0.14], [Math.cos(a) * 0.2, 0.3, Math.sin(a) * 0.2], [Math.cos(a) * 0.225, 0.115, Math.sin(a) * 0.225]], 0.009, { c: '#cfeef5', glow: '#234a55', foot: 1 }, 5, 4, 0.014); }
  }, [0, Math.PI / 8, 0]);
}
/** What a courier unloads at a van bay: parcels stacked on two pallets, some still on the hand truck. The driver stands at the free
 *  corner in front (stowaway.ts POST); the van itself is out in the street. */
export function parcels(k: Clay, x: number, y: number) {
  const box = (x0: number, y0: number, z0: number, w: number, h: number, d: number, c: string) => {
    k.box(x0, y0, z0, x0 + w, y0 + h, z0 + d, { c, r: 0.006, hi: 0.25, foot: 0.8 }); k.box(x0 + w * 0.42, y0 - 0.001, z0 - 0.002, x0 + w * 0.56, y0 + h + 0.003, z0 + d + 0.002, { c: '#ead7ae', r: 0.002 });
    k.box(x0 + w * 0.64, y0 + h * 0.5, z0 + d - 0.001, x0 + w * 0.9, y0 + h * 0.82, z0 + d + 0.004, { c: '#f4efe4', r: 0.002 });
  };
  const C = ['#c79a62', '#b98a55', '#d9b27c', '#a97c4a'], c = (i: number) => C[Math.floor(hash(x * 7 + i, y, 806) * C.length)];
  for (const u of [0.17, 0.46]) { for (let i = 0; i < 4; i++) k.box(u, 0.022, 0.315 + i * 0.052, u + 0.26, 0.032, 0.355 + i * 0.052, wood(PAL.wood, { r: 0.003 })); for (const w of [0.0, 0.11, 0.22]) k.box(u + w, 0, 0.315, u + w + 0.035, 0.022, 0.51, wood(PAL.woodDark, { r: 0.003 })); }
  box(0.18, 0.032, 0.325, 0.12, 0.1, 0.17, c(1)); box(0.305, 0.032, 0.33, 0.115, 0.13, 0.16, c(2)); box(0.2, 0.132, 0.335, 0.095, 0.08, 0.14, c(3));
  box(0.47, 0.032, 0.325, 0.115, 0.15, 0.17, c(4)); box(0.59, 0.032, 0.33, 0.12, 0.1, 0.16, c(5)); box(0.6, 0.132, 0.335, 0.1, 0.09, 0.13, c(6)); box(0.475, 0.182, 0.34, 0.09, 0.06, 0.12, c(7));
  // The hand truck with its load.
  k.at([0.76, 0, 0.5], () => {
    for (const s of [-1, 1]) { k.at([0, 0.03, s * 0.052], () => k.lathe(0, 0, [[0.03, -0.01], [0.03, 0.01], [0, 0.012]], { c: '#17121f', hi: 0 }, 10), [Math.PI / 2, 0, 0]); k.tube([[0.005, 0.03, s * 0.042], [0.045, 0.31, s * 0.042]], 0.007, { c: PAL.clay, gloss: 0.4 }, 5); }
    k.bend([[0.045, 0.31, -0.042], [0.06, 0.345, 0], [0.045, 0.31, 0.042]], 0.007, { c: PAL.ink }, 6, 5); k.box(-0.095, 0.012, -0.055, 0.01, 0.022, 0.055, { c: PAL.steel, r: 0.003 });
    k.box(-0.09, 0.024, -0.06, -0.004, 0.125, 0.06, { c: c(8), r: 0.006, hi: 0.25 }); k.box(-0.08, 0.127, -0.05, 0.008, 0.2, 0.05, { c: c(9), r: 0.006, hi: 0.25 }); k.box(-0.092, 0.024, -0.01, -0.002, 0.128, 0.01, { c: '#ead7ae', r: 0.002 });
  });
}
/** The courier's van as it stands before its bay with everything shut, for its outline: from its middle, heading `dir`. */
export const vanShut = (k: Clay, dir: number) => k.at([0, 0, 0], () => k.stamp(vanMesh(true), {}), [0, -dir, 0], [0.125, 0.16, 0.125]);
/** Slatted crates; which ones stand where is the same roll as today's (render.ts crates). */
export function crates(k: Clay, x: number, y: number) {
  const crate = (x0: number, z0: number, x1: number, z1: number, h: number, c: string) => {
    k.box(x0 + 0.012, 0, z0 + 0.012, x1 - 0.012, h - 0.01, z1 - 0.012, wood(PAL.woodDark, { r: 0.004 }));
    for (let i = 0; i < 3; i++) { const v = 0.008 + (i * (h - 0.012)) / 3, q = (h - 0.012) / 3 - 0.01; k.box(x0, v, z0, x1, v + q, z1, wood(c, { r: 0.007 })); }
    for (const u of [x0, x1 - 0.03]) k.box(u - 0.004, 0, z1 - 0.026, u + 0.034, h + 0.004, z1 + 0.006, wood(PAL.woodLight, { r: 0.006 })); k.box(x1 - 0.026, 0, z0 - 0.004, x1 + 0.006, h + 0.004, z0 + 0.034, wood(PAL.woodLight, { r: 0.006 }));
    for (let i = 0; i < 3; i++) { const w = (x1 - x0) / 3; k.box(x0 + i * w + 0.004, h - 0.004, z0, x0 + (i + 1) * w - 0.004, h + 0.008, z1, wood(blend3(c, i), { r: 0.004 })); }
  };
  if (hash(x, y, 13) < 0.5) crate(0.55, 0.5, 0.85, 0.8, 0.163, PAL.wood);
  if (hash(x, y, 14) < 0.4) crate(0.2, 0.6, 0.45, 0.85, 0.114, '#5f8fa0');
}
const blend3 = (c: string, i: number) => (i === 1 ? c : c === PAL.wood ? PAL.woodLight : '#79a6b3');
