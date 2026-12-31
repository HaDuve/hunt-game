// Somebody's front door (homes.ts): a panelled timber door in a painted frame, with a letter slot, a house number and a mat. Dark and
// unlit, because it isn't a door you can use (STYLE.md, 7); the light of the house shows only while somebody goes through it. Behind it is
// a real little hallway: the wall has a hole there while the door is open (town.ts). Origin at the middle of the threshold, +x out of the
// wall, +z along it. Bones: the frame, the leaf, and the hallway for a wall that faces south and for one that faces east (you look into
// them from opposite sides).
import { Clay, type Paint, type V3 } from './clay';
import { PAL } from './look';
import { SLOT } from './people';

/** Half the opening's width and its height (cells). */
export const FRONT = { half: 0.17, h: 0.6 } as const;
/** Leaf and frame, by house. Never clay red and amber: those are the doors you can use. */
export const FRONT_PAINT = [[PAL.tealDark, PAL.creamShade], [PAL.woodDark, PAL.creamShade], [PAL.leafDark, PAL.woodDark], [PAL.plumMid, PAL.steel], ['#3f5578', PAL.creamShade], ['#6b4a63', PAL.steel]] as const;
/** The hole in the wall behind the frame. */
export const HOLE = { half: FRONT.half + 0.01, h: FRONT.h + 0.005 } as const;
/** The hallway (cells): how deep, how far it goes on along the wall on the side you look towards, how high. */
export const HALL = { deep: 0.28, far: 0.4, h: 0.68 } as const;
/** Wallpaper and the coat on the hook, by house. */
export const HALL_PAINT = [['#d9a765', PAL.teal], ['#8fae93', PAL.clayDark], ['#c98f7a', '#3f5578'], ['#a99bc4', PAL.leafDark], ['#d8bd7c', PAL.plumMid], ['#7fa9b0', '#a8582f']] as const;
const W = '#ffffff';
/** A hallway you see from the street: boards and a runner, panelling and wallpaper, coats over boots, a cabinet with a lamp and a picture.
 *  `s`: which way along the wall you look into it. Its own light is painted in, strongest round the lamp. */
function hallway(k: Clay, s: 1 | -1) {
  const { deep: D, far: F, h: H } = HALL, n = -FRONT.half - 0.03, lit = (c: string, power = 0.42, o: Partial<Paint> = {}): Paint => ({ c, glow: c, power, r: 0.004, foot: 0.75, ...o }), wood = PAL.woodDark, paper = (o: Partial<Paint> = {}): Paint => ({ c: W, glow: W, power: 0.42, slot: SLOT.legs, ...o });
  k.at([0, 0, 0], () => {
    // The floor: boards that run in, and a runner with a border.
    for (let i = 0; i < 6; i++) { const w = (F - n) / 6, z = n + i * w; k.panel([-D, 0.02, z], [-0.004, 0.02, z], [-0.004, 0.02, z + w], [-D, 0.02, z + w], lit(i % 2 ? PAL.wood : '#a96c37', 0.5, { out: [0, 1, 0] }), [0.8, 0.62, 0.66, 0.95]); }
    k.box(-D + 0.03, 0.02, -0.1, -0.012, 0.027, 0.13, lit(PAL.creamShade, 0.4)); k.box(-D + 0.045, 0.024, -0.082, -0.026, 0.031, 0.112, lit(PAL.clayDark, 0.5));
    // The two walls you see: panelling below a rail, wallpaper above it, in the corner's shade.
    const wall = (a: V2, b: V2, out: V3, ka: number, kb: number) => {
      const q = (y0: number, y1: number, o: Paint, lo: number, hi: number) => k.panel([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], { ...o, out }, [ka * lo, kb * lo, kb * hi, ka * hi]);
      q(0.02, 0.15, lit(PAL.creamShade, 0.36), 0.7, 0.95); q(0.15, H, paper(), 1.02, 0.86);
    };
    wall([-D, n], [-D, F], [1, 0, 0], 0.72, 1); wall([-D, F], [-0.008, F], [0, 0, -1], 0.92, 0.6);
    k.box(-D, 0.143, n, -D + 0.014, 0.16, F, lit(wood, 0.35)); k.box(-D, 0.02, n, -D + 0.01, 0.042, F, lit(wood, 0.35));
    k.box(-D, 0.143, F - 0.014, -0.01, 0.16, F, lit(wood, 0.35)); k.box(-D, 0.02, F - 0.01, -0.01, 0.042, F, lit(wood, 0.35));
    for (let z = 0.0; z < F - 0.03; z += 0.075) k.box(-D, 0.05, z, -D + 0.006, 0.135, z + 0.052, lit(PAL.cream, 0.34, { r: 0.003 }));
    // Hooks with a coat, a scarf and a hat, and boots below them.
    k.box(-D, 0.318, 0.16, -D + 0.012, 0.338, 0.275, lit(wood, 0.35));
    k.box(-D + 0.012, 0.14, 0.172, -D + 0.05, 0.32, 0.232, { c: W, glow: W, power: 0.3, slot: SLOT.boots, r: 0.014, foot: 0.65 }); k.box(-D + 0.046, 0.15, 0.2, -D + 0.053, 0.31, 0.205, lit(PAL.plum, 0.15, { r: 0.001 }));
    k.box(-D + 0.012, 0.19, 0.246, -D + 0.034, 0.325, 0.27, lit(PAL.amber, 0.3, { r: 0.008 }));
    k.at([-D + 0.045, 0.335, 0.202], () => k.lathe(0, 0, [[0.042, 0], [0.042, 0.006], [0.024, 0.01], [0.022, 0.034], [0, 0.038]], lit(PAL.plumMid, 0.3), 10));
    for (const z of [0.176, 0.208]) { k.box(-D + 0.018, 0.02, z, -D + 0.044, 0.075, z + 0.024, lit(PAL.woodDark, 0.3, { r: 0.007 })); k.box(-D + 0.02, 0.02, z, -D + 0.075, 0.04, z + 0.024, lit(PAL.woodDark, 0.3, { r: 0.007 })); }
    // The cabinet, its lamp, and a picture over it.
    k.box(-D, 0.05, 0.288, -D + 0.075, 0.15, F - 0.015, lit(PAL.tealDark, 0.35, { r: 0.007 })); k.box(-D, 0.148, 0.281, -D + 0.082, 0.16, F - 0.008, lit(PAL.woodLight, 0.45));
    for (const z of [0.294, F - 0.035]) k.box(-D + 0.055, 0.02, z, -D + 0.068, 0.052, z + 0.012, lit(wood, 0.3));
    k.ball(-D + 0.08, 0.1, 0.337, 0.006, 0.006, 0.006, lit(PAL.bulb, 0.6), 6, 4);
    k.at([-D + 0.042, 0.16, 0.316], () => { k.lathe(0, 0, [[0.016, 0], [0.006, 0.008], [0.006, 0.04]], lit(PAL.steelLight, 0.4), 8); k.lathe(0, 0, [[0.03, 0.036], [0.017, 0.078], [0, 0.079]], { c: PAL.cream, glow: PAL.bulb, power: 1.25, foot: 1 }, 10); });
    k.ball(-D + 0.045, 0.182, 0.366, 0.017, 0.021, 0.017, lit(PAL.leaf, 0.4), 8, 5); k.at([-D + 0.045, 0.16, 0.366], () => k.lathe(0, 0, [[0.011, 0], [0.016, 0.02]], lit(PAL.clay, 0.4), 8));
    k.box(-D, 0.262, 0.3, -D + 0.012, 0.342, 0.385, lit(wood, 0.35)); k.box(-D + 0.008, 0.271, 0.309, -D + 0.015, 0.333, 0.376, lit(PAL.tealLight, 0.45, { r: 0.002 })); k.box(-D + 0.012, 0.271, 0.309, -D + 0.017, 0.293, 0.376, lit(PAL.leafDark, 0.4, { r: 0.001 })); k.ball(-D + 0.015, 0.315, 0.36, 0.004, 0.009, 0.009, lit(PAL.bulb, 0.8), 7, 5);
  }, [0, 0, 0], [1, 1, s]);
}
type V2 = readonly [number, number];
export function frontDoorMesh() {
  const k = new Clay(), { half: w, h } = FRONT, frame = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.trim, r: 0.008, hi: 0.25, foot: 0.75, ...o });
  k.b = 0;
  // Two posts, a lintel, a step with a mat, and the number beside it.
  for (const s of [-1, 1]) k.box(0, 0, s * (w + 0.022) - 0.024, 0.05, h + 0.005, s * (w + 0.022) + 0.024, frame());
  k.box(0, h, -w - 0.06, 0.07, h + 0.045, w + 0.06, frame());
  k.box(0, 0, -w - 0.03, 0.11, 0.022, w + 0.03, { c: PAL.steelLight, r: 0.008, foot: 0.8 });
  k.box(0.125, 0, -w * 0.72, 0.225, 0.01, w * 0.72, { c: PAL.plumLight, r: 0.004, foot: 0.9 });
  k.box(0, 0.4, w + 0.075, 0.016, 0.47, w + 0.135, { c: PAL.plum, r: 0.005 });
  k.box(0.014, 0.42, w + 0.095, 0.02, 0.45, w + 0.115, { c: PAL.creamShade, r: 0.002 });
  // The leaf: two panels below, a dark pane above, a letter slot and a knob on the side away from the hinge (both sides carry one).
  k.b = 1;
  const leaf = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.top, r: 0.008, hi: 0.25, foot: 0.75, ...o });
  k.box(0.018, 0.024, -w + 0.004, 0.042, h - 0.004, w - 0.004, leaf());
  for (const s of [-1, 1]) k.box(0.038, 0.07, s * 0.075 - 0.052, 0.05, 0.24, s * 0.075 + 0.052, leaf({ r: 0.006, hi: 0.4 }));
  k.box(0.038, 0.4, -w + 0.05, 0.047, h - 0.05, w - 0.05, { c: PAL.glassDark, r: 0.005, gloss: 0.9, foot: 1 });
  k.box(0.04, 0.4, -0.006, 0.052, h - 0.05, 0.006, leaf({ r: 0.002 }));
  k.box(0.04, 0.3, -0.05, 0.05, 0.325, 0.05, { c: PAL.steelLight, r: 0.003, gloss: 0.8 });
  for (const s of [-1, 1]) k.ball(0.055, 0.3, s * (w - 0.035), 0.012, 0.012, 0.012, { c: PAL.steelLight, gloss: 1 }, 7, 5);
  k.b = 2; hallway(k, 1); k.b = 3; hallway(k, -1);
  return k;
}
