// The backdoor out of the city: a steel service door in a house wall, lit from behind when it opens (endfilm.ts). Origin at the
// middle of the threshold, +x out of the wall, +z along it. Bones: the frame, the leaf, and the shed it stands in where there is no house.
import { DOOR } from '../endfilm';
import { Clay, type Paint } from './clay';
import { PAL } from './look';
import { SLOT } from './people';

const W = '#ffffff';
export function backdoorMesh() { const k = new Clay(); backdoor(k, true); return k; }
/** The door itself, shut, and the shed behind it if it has one. */
export function backdoor(k: Clay, shed: boolean) {
  const { half: w, h } = DOOR, steel = (o: Partial<Paint> = {}): Paint => ({ c: PAL.plumMid, r: 0.012, hi: 0.3, foot: 0.8, gloss: 0.5, ...o });
  k.b = 0;
  // The light behind it, a lintel, two posts and a step.
  k.box(0.004, 0.03, -w, 0.018, h, w, { c: W, slot: SLOT.glow, glow: W, r: 0.002, foot: 1 });
  for (const s of [-1, 1]) k.box(0, 0, s * (w + 0.03) - 0.032, 0.11, h + 0.04, s * (w + 0.03) + 0.032, steel());
  k.box(0, h, -w - 0.075, 0.14, h + 0.12, w + 0.075, steel({ c: PAL.plum }));
  k.box(0, 0, -w - 0.03, 0.17, 0.03, w + 0.03, steel({ c: PAL.steel }));
  // The lamp over it: amber while it is locked, mint when it lets you out. A cable runs off to a box the crew put there.
  k.box(0.135, h + 0.035, -w * 0.62, 0.152, h + 0.085, w * 0.62, { c: W, slot: SLOT.trim, glow: W, r: 0.006, foot: 1 });
  k.box(0, 0.42, w + 0.1, 0.06, 0.58, w + 0.2, steel({ c: PAL.tealDark })); k.box(0.056, 0.5, w + 0.12, 0.066, 0.55, w + 0.18, { c: W, slot: SLOT.trim, glow: W, r: 0.003, foot: 1 });
  k.bend([[0.03, 0.58, w + 0.15], [0.05, 0.74, w + 0.17], [0.04, h + 0.05, w + 0.13], [0.06, h + 0.07, w + 0.06]], 0.008, { c: PAL.magenta }, 16, 7);
  // The leaf, shut: two pressed panels and a push bar right across.
  k.b = 1;
  k.box(0.07, 0.035, -w + 0.004, 0.098, h - 0.005, w - 0.004, steel({ c: PAL.plumLight }));
  for (const y of [0.09, 0.5]) k.box(0.094, y, -w + 0.05, 0.106, y + 0.27, w - 0.05, steel({ c: PAL.plumMid, r: 0.008 }));
  k.box(0.1, 0.405, -w + 0.04, 0.135, 0.45, w - 0.04, steel({ c: PAL.steelLight, gloss: 0.9 }));
  k.box(0.095, 0.04, -w + 0.03, 0.104, 0.075, w - 0.03, steel({ c: PAL.amber, r: 0.003 }));
  if (!shed) return;
  k.b = 2;
  k.box(-0.36, 0, -w - 0.07, 0.01, h + 0.1, w + 0.07, { c: PAL.creamShade, r: 0.02, hi: 0.3, foot: 0.7 });
  k.box(-0.41, h + 0.1, -w - 0.12, 0.06, h + 0.16, w + 0.12, steel({ c: PAL.plum }));
  k.lathe(-0.2, 0, [[0.05, h + 0.15], [0.05, h + 0.24], [0.075, h + 0.25], [0, h + 0.29]], steel({ c: PAL.steel }), 18);
}
