// The rig every person shares: bones, palette slots, joints and paints. The people themselves are in crew.ts (hackers), corps.ts
// (hunters) and crowd.ts (everyone else), cut from the garments in wear.ts, with baked heads from head.ts. Rest pose: standing at the
// origin, limbs straight down, +x where they face, +y up, z across; figure.ts's units, so a person is about 27 tall. Each part belongs
// to one bone of actors.ts. Colours that differ per person use a palette slot; white then means "the slot's colour".
import type { Clay, Paint } from './clay';
import { PAL } from './look';

/** Bones, in the order actors.ts writes them. */
export const B = { hips: 0, chest: 1, head: 2, armL: 3, armR: 4, foreL: 5, foreR: 6, legL: 7, legR: 8, shinL: 9, shinR: 10, footL: 11, footR: 12, held: 13, charm: 14, hatA: 15, hatB: 16, prop: 17, hatC: 18, hatD: 19 } as const;
export const BONES = 20;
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

/** Whatever a pose puts in the hand (cup, phone, food, paper): one friendly takeaway cup, sized per frame. */
export function held(k: Clay) {
  k.b = B.held;
  k.lathe(0, 0, [[0.5, -0.8], [0.68, 0.8], [0, 0.85]], { c: PAL.cream, under: true }, 9);
  k.lathe(0, 0, [[0.61, -0.2], [0.72, 0.32], [0.7, 0.36]], { c: PAL.clay }, 9);
  k.lathe(0, 0, [[0.76, 0.78], [0.76, 1.0], [0.56, 1.15], [0, 1.17]], { c: PAL.plum, hi: 0.3 }, 9);
}
