// Somebody's front door (homes.ts): a panelled timber door in a painted frame, with a letter slot, a house number and a mat. Dark and
// unlit, because it isn't a door you can use (STYLE.md, 7); the light of the house shows only while somebody goes through it. Origin
// at the middle of the threshold, +x out of the wall, +z along it. Bones: the frame, and the leaf.
import { Clay, type Paint } from './clay';
import { PAL } from './look';
import { SLOT } from './people';

/** Half the opening's width and its height (cells). */
export const FRONT = { half: 0.17, h: 0.6 } as const;
/** Leaf and frame, by house. Never clay red and amber: those are the doors you can use. */
export const FRONT_PAINT = [[PAL.tealDark, PAL.creamShade], [PAL.woodDark, PAL.creamShade], [PAL.leafDark, PAL.woodDark], [PAL.plumMid, PAL.steel], ['#3f5578', PAL.creamShade], ['#6b4a63', PAL.steel]] as const;
const W = '#ffffff';
export function frontDoorMesh() {
  const k = new Clay(), { half: w, h } = FRONT, frame = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.trim, r: 0.008, hi: 0.25, foot: 0.75, ...o });
  k.b = 0;
  // The hall behind it, two posts, a lintel, a step with a mat, and the number beside it.
  k.box(0.004, 0.02, -w, 0.012, h, w, { c: W, slot: SLOT.glow, glow: W, r: 0.002, foot: 1 });
  // In the hall: its floor, a dado along the wall and coats on their hooks.
  k.box(0.011, 0.02, -w, 0.0135, 0.1, w, { c: PAL.woodDark, r: 0.001, foot: 1 }); k.box(0.011, 0.1, -w, 0.0135, 0.24, w, { c: PAL.wood, r: 0.001, foot: 0.9 });
  for (const [z, c, l] of [[-0.09, PAL.teal, 0.17], [-0.03, PAL.clayDark, 0.21]] as const) k.box(0.012, 0.45 - l, z - 0.024, 0.017, 0.45, z + 0.024, { c, r: 0.004, foot: 0.7 });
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
  return k;
}
