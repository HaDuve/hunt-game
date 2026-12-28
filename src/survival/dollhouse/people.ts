// The rig every person shares: bones, palette slots, joints and paints. The people themselves are in crew.ts (hackers), corps.ts
// (hunters) and crowd.ts (everyone else), cut from the garments in wear.ts, with baked heads from head.ts. Rest pose: standing at the
// origin, limbs straight down, +x where they face, +y up, z across; figure.ts's units, so a person is about 27 tall. Each part belongs
// to one bone of actors.ts. Colours that differ per person use a palette slot; white then means "the slot's colour".
import type { Clay, Paint } from './clay';
import { PAL } from './look';

/** Bones, in the order actors.ts writes them. */
export const B = { hips: 0, chest: 1, head: 2, armL: 3, armR: 4, foreL: 5, foreR: 6, legL: 7, legR: 8, shinL: 9, shinR: 10, footL: 11, footR: 12, held: 13, charm: 14, hatA: 15, hatB: 16, prop: 17, hatC: 18, hatD: 19, broom: 20 } as const;
export const BONES = 21;
/** What a hand can hold besides the cup. Hunters never hold any of it, so it rides on the bones their hats use. */
export const ITEM = { phone: B.hatA, book: B.hatB, bag: B.hatC, camera: B.hatD, broom: B.broom } as const;
/** A hunter's rifle or lance: with the right forearm, or across the back while they climb (actors.ts `wear`). */
export const ARM = B.broom;
/** Palette slots: one colour each per person. */
export const SLOT = { skin: 1, hair: 2, top: 3, legs: 4, trim: 5, glow: 6, boots: 7, rim: 8 } as const;
export const SLOTS = 9;
/** Where the joints are in the rest pose: a grown-up's proportions, six heads tall. */
export const JOINT = { hipY: 13.6, kneeY: 7.3, ankleY: 1.5, legZ: 1.7, shY: 20.7, shZ: 3.15, elbowY: 16.2, handY: 12.4, neckY: 21.9 } as const;
/** The poses (pose.ts) were keyed on a shorter body: how much further its legs and its arms reach now. */
export const REACH = { leg: (JOINT.hipY - JOINT.ankleY) / 7.9, arm: (JOINT.shY - JOINT.handY) / 6.1 } as const;

const W = '#ffffff';
export const skin = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.skin, foot: 1, ...o });
export const hair = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.hair, foot: 0.85, ...o });
export const top = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.top, foot: 0.9, ...o });
export const legs = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.legs, foot: 0.9, ...o });
export const trim = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.trim, foot: 0.95, ...o });
export const boots = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.boots, foot: 0.9, ...o });
export const glow = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.glow, glow: W, foot: 1, hi: 0, ...o });
export const lit = (c: string, o: Partial<Paint> = {}): Paint => ({ c, glow: c, foot: 1, hi: 0, ...o });

/** What a pose puts in the hand (pose.ts `Prop`), each on its own bone and shown one at a time (actors.ts): x toward whoever they face,
 *  y up, a little bigger than life so it reads on a phone. */
export function held(k: Clay) {
  k.b = B.held; // a takeaway cup
  k.lathe(0, 0, [[0.5, -0.8], [0.68, 0.8], [0, 0.85]], { c: PAL.cream, under: true }, 9);
  k.lathe(0, 0, [[0.61, -0.2], [0.72, 0.32], [0.7, 0.36]], { c: PAL.clay }, 9);
  k.lathe(0, 0, [[0.76, 0.78], [0.76, 1.0], [0.56, 1.15], [0, 1.17]], { c: PAL.plum, hi: 0.3 }, 9);
  k.b = ITEM.phone; // its screen looks back at them
  k.box(-0.14, -1.35, -0.72, 0.16, 1.35, 0.72, { c: PAL.ink, r: 0.1, hi: 0.4, under: true }); k.box(-0.2, -1.12, -0.58, -0.1, 1.12, 0.58, lit(PAL.cyan, { power: 0.7, under: true }));
  k.b = ITEM.book; // open, the pages to the reader
  for (const s of [-1, 1]) k.at([0, 0, 0], () => { k.box(-0.02, -1.5, s < 0 ? -2.1 : 0, 0.16, 1.5, s < 0 ? 0 : 2.1, { c: PAL.clay, r: 0.05, under: true }); k.box(-0.3, -1.36, s < 0 ? -1.92 : 0.06, -0.02, 1.36, s < 0 ? -0.06 : 1.92, { c: PAL.cream, r: 0.06, under: true }); }, [0, s * 0.3, 0]);
  k.b = ITEM.bag; // food to go, or whatever the search turned up
  k.box(-0.62, -1.1, -0.85, 0.62, 0.75, 0.85, { c: PAL.woodLight, r: 0.16, foot: 0.75, under: true }); k.box(-0.3, 0.7, -0.82, 0.3, 1.25, 0.82, { c: PAL.wood, r: 0.1 });
  k.b = ITEM.camera; // the lens looks out
  k.box(-0.55, -0.75, -1.25, 0.55, 0.75, 1.25, { c: PAL.plum, r: 0.2, hi: 0.35, under: true }); k.box(-0.4, 0.7, -0.5, 0.4, 1.1, 0.5, { c: PAL.steel, r: 0.12 });
  k.at([0.5, 0, 0], () => { k.lathe(0, 0, [[0, 0], [0.66, 0], [0.66, 0.75], [0.5, 0.8], [0, 0.66]], { c: PAL.steel, gloss: 0.6 }, 12); k.ball(0, 0.66, 0, 0.42, 0.22, 0.42, { c: PAL.glass, glow: PAL.glass, power: 0.4, gloss: 1 }, 10, 6); }, [0, 0, -Math.PI / 2]);
  k.b = ITEM.broom; // stands on the ground at the origin
  k.tube([[0, 5.6, 0], [0, 21, 0]], 0.3, { c: PAL.wood }, 7); k.ball(0, 21, 0, 0.42, 0.42, 0.42, { c: PAL.clay }, 7, 5);
  k.lathe(0, 0, [[0, 0], [1.9, 0], [1.4, 2.2], [0.85, 5.4]], { c: PAL.amber, foot: 0.7, hi: 0.2, under: true }, 12); k.lathe(0, 0, [[0.95, 5.2], [0.9, 5.9], [0.5, 7]], { c: PAL.clay }, 10);
}
