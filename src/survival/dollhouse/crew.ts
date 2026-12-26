// The nine hackers: a real person each (folk.ts), dyed in the colours cast.ts gives them, and the gear that makes them who they are in the
// comic-chrome look (HANNES' pick, Dec 2026: "Street comic" and "Chrome" together). Each keeps one big readable shape on the head, one
// lit thing on the back or in the hand, and one steel part.
import * as THREE from 'three';
import { finest, type Paint, type V3 } from './clay';
import type { Fit } from './fit';
import type { FolkKey } from './folk';
import { B, glow, hair, lit, trim } from './people';
import { PAL } from './look';
import type { Sculpt } from './sculpt';
import { aerial, beanie, both, brass, cans, deck, dish, gasmask, goggles, inky, leather, locs, mohawk, pack, rubber, scarf, steel, steelArm, tablet, visor } from './wear';
import type { Hacker } from '../cast';

/** One model: who stands in it, what they carry and wear on top of their own clothes, and which of those clothes are dyed. */
export type Cast = {
  who: FolkKey; gear?: (k: Sculpt, f: Fit) => void;
  /** Colours for each piece of real cloth, one picked by the wearer; a piece that isn't named keeps the colour it was scanned in. The number is how much of the colour it takes (1 if left out). */
  top?: Dye; legs?: Dye; trim?: Dye; boots?: Dye;
  /** The colour of whatever shines on them. */ glow?: string;
  /** Hair above this height (metres over the eyes) lies flat, under a hat. */ tuck?: number;
  /** They carry something in the left hand, upright, on the charm bone. */ carry?: boolean;
  /** Everybody's hair on this model, where it is thin: a loud colour of their own would look like a cap. */ hair?: string;
};
export type Dye = readonly [string | readonly string[], number?];

const seam = (o: Partial<Paint> = {}): Paint => trim({ glow: '#8c8c8c', foot: 1, ...o });
/** What a trade does for all its people: pairs of one piece of gear and two bodies. */
export const lay = (k: Sculpt, w: number, h: number, d: number, o: Paint) => k.box(-w / 2, -h / 2, -0.006, w / 2, h / 2, d, { r: Math.min(d * 0.5, 0.008), hi: 0.3, foot: 0.85, ...o });

/** Moth: a teal bob, a plum leather jacket, a steel jaw, one lit eye, and a moth drone that lands on nobody. */
function moth(k: Sculpt, f: Fit) {
  f.belt(k, 0.985, 0.036, 0.006, leather); f.front(k, 0, 0.985, () => lay(k, 0.05, 0.042, 0.014, brass)); deck(k, f, -1, glow());
  both((s) => { f.stripe(k, s, 1.3, 1.0, 0.012, seam()); f.cuff(k, s, 0.915, 0.022, 0.004, trim()); });
  f.eyes(k, () => {
    // The lit eye on their left, an earpiece with a whip aerial, a plate along the jaw.
    k.drum([0.041, -0.112, 0.002], [0.043, -0.146, 0.004], 0.027, steel, 12, 0.024); k.drum([0.043, -0.143, 0.004], [0.043, -0.15, 0.004], 0.018, glow(), 12);
    k.pipe([[0.062, -0.12, 0.004], [0.1, -0.07, 0.006], [0.112, 0.0, 0.002]], 0.0065, steel, 5); k.drum([0.1, 0.01, -0.002], [0.128, 0.01, -0.002], 0.026, inky, 12); k.drum([0.126, 0.01, -0.002], [0.132, 0.01, -0.002], 0.015, glow(), 10); aerial(k, [0.12, 0.03, 0.02], [0.13, 0.06, 0.19], lit(PAL.amber), 0.004);
    k.loft([[0.108, -0.01, -0.03], [0.098, -0.05, -0.085], [0.05, -0.106, -0.122], [0, -0.126, -0.13], [-0.05, -0.106, -0.122], [-0.098, -0.05, -0.085], [-0.108, -0.01, -0.03]], Array.from({ length: 7 }, (_, i) => [0.02 - 0.004 * Math.abs(i - 3), 0.009] as [number, number]), steel, { front: [0, 0.3, 1], rings: 15, seg: 8, n: 3 });
  });
  // The drone: a segmented body, amber eyes, two pairs of lit wings.
  k.b = B.charm; k.toy(() => {
    k.at([0, 0, 0], () => { k.ball(0, 0, 0, 0.75, 0.3, 0.3, inky, 9, 6); k.ball(0.75, 0.08, 0, 0.26, 0.24, 0.26, inky, 8, 5); for (const s of [-1, 1]) { k.ball(0.9, 0.14, s * 0.15, 0.1, 0.1, 0.1, lit(PAL.amber), 6, 4); k.pipeToy([[0.9, 0.25, s * 0.1], [1.25, 0.6, s * 0.3], [1.6, 0.62, s * 0.55]], 0.035, brass); } });
    for (const s of [-1, 1]) for (const [pts, up] of [[[[0.35, 0.2], [1.1, 1.1], [1.0, 2.15], [0.35, 2.3], [-0.15, 1.2], [-0.05, 0.2]], 0.55], [[[-0.1, 0.2], [-0.2, 1.1], [-0.75, 1.75], [-1.3, 1.45], [-1.1, 0.7], [-0.4, 0.2]], 0.32]] as [[number, number][], number][]) {
      const q = (x: number, z: number): V3 => [x, 0.12 + z * up, s * z], m = pts.reduce((c, p) => [c[0] + p[0] / pts.length, c[1] + p[1] / pts.length], [0, 0]);
      const P = [q(m[0], m[1]), ...pts.map(([x, z]) => q(x, z))].map((v) => new THREE.Vector3(...v)), F: number[] = []; for (let i = 0; i < pts.length; i++) F.push(0, 1 + i, 1 + ((i + 1) % pts.length));
      for (const o of [1, -1]) k.skin(P.map((p) => p.clone().setY(p.y + o * 0.02)), F, glow({ c: '#4a78c8', glow: '#6a7ad8' }), (i) => (i ? 0.85 : 1.15), undefined, undefined, undefined, () => new THREE.Vector3(0, o, 0));
      for (let i = 0; i < pts.length; i++) k.tube([q(...pts[i]), q(...pts[(i + 1) % pts.length])], 0.045, inky, 4);
      if (finest() >= 1) for (const p of pts) k.tube([q(m[0], m[1]), q(...p)], 0.028, inky, 3);
    }
  });
}
/** Relay: curls under brass goggles, a petrol denim jacket with orange piping, a mustard scarf, a field radio, aerials and a dish on the pack. */
function relay(k: Sculpt, f: Fit) {
  const orange = trim(); f.belt(k, 0.985, 0.036, 0.006, leather); f.front(k, 0, 0.985, () => lay(k, 0.05, 0.042, 0.014, brass)); f.straps(k, 0.036, 0.008, leather);
  both((s) => { f.cuff(k, s, 0.935, 0.05, 0.004, orange); f.stripe(k, s, 1.31, 1.0, 0.018, orange); }); scarf(k, (h) => ({ c: h === '#ffffff' ? '#d8ac34' : h === '#e0dadc' ? '#c0942a' : '#cfa22e' }), { tail: -1 });
  // The pack: a bedroll on top, a dish, two aerials, a side pouch.
  pack(k, { c: '#6a3a4a' }, 0.27, 0.33, 1.04); k.drum([-0.19, 0.2, 1.42], [0.19, 0.2, 1.42], 0.062, { c: '#d9762c', hi: 0.4 }, 12); for (const x of [-0.11, 0.11]) k.drum([x - 0.014, 0.2, 1.42], [x + 0.014, 0.2, 1.42], 0.065, leather, 12); k.box(-0.1, 0.25, 1.09, 0.1, 0.3, 1.24, { ...leather, r: 0.015 }); k.box(-0.05, 0.262, 1.27, 0.05, 0.275, 1.33, glow());
  aerial(k, [-0.12, 0.2, 1.36], [-0.17, 0.24, 1.98], glow(), 0.0075); aerial(k, [-0.08, 0.24, 1.36], [-0.1, 0.27, 1.75], lit(PAL.amber), 0.0065); k.pipe([[0.09, 0.23, 1.36], [0.11, 0.25, 1.62]], 0.009, inky, 6); dish(k, [0.115, 0.245, 1.64], [0.35, -0.55, 0.5], 0.13, { c: '#ece4d8' }, { c: '#d9762c' }, { c: '#d9762c' });
  // The field radio in the left hand.
  tablet(k, () => { k.box(-0.032, -0.06, 0.0, 0.032, 0.085, 0.036, { c: '#e6e2dc', r: 0.008 }); k.box(-0.024, 0.02, 0.03, 0.024, 0.07, 0.04, inky); k.box(-0.018, -0.04, 0.03, 0.018, -0.005, 0.04, glow()); k.tube([[0.02, 0.08, 0.018], [0.024, 0.28, 0.018]], 0.0045, steel, 5, 0.003); k.box(-0.022, 0.085, 0.008, -0.006, 0.1, 0.026, { c: '#d9762c' }); });
  f.eyes(k, () => goggles(k, 0.075, glow({ c: '#3a8a9a', glow: '#3a6a6a', gloss: 0.8 }), leather, brass, 0.039), 0.88);
}
/** Cipher: brown hair, a wide lit visor pushed onto the brow, a purple jacket run through with circuits, a holo-cube at the hand. */
function cipher(k: Sculpt, f: Fit) {
  f.belt(k, 0.985, 0.034, 0.006, inky); f.front(k, 0, 0.985, () => lay(k, 0.05, 0.04, 0.014, steel));
  // Circuits: right-angled runs with a node at each end.
  both((s) => { f.wire(k, [[s * 0.06, 1.06], [s * 0.06, 1.14], [s * 0.085, 1.17], [s * 0.085, 1.29]], 0.008, seam()); f.wire(k, [[s * 0.12, 1.04], [s * 0.12, 1.1], [s * 0.135, 1.13], [s * 0.135, 1.22]], 0.007, seam()); f.wire(k, [[s * 0.05, 1.05], [s * 0.05, 1.12], [s * 0.1, 1.18]], 0.008, seam(), true); f.stripe(k, s, 1.31, 0.99, 0.009, seam()); f.cuff(k, s, 0.92, 0.016, 0.005, seam()); f.cuff(k, s, 0.33, 0.014, 0.005, seam(), true); });
  f.straps(k, 0.032, 0.008, inky); deck(k, f, 1, glow());
  pack(k, inky); k.box(-0.085, 0.262, 1.06, 0.085, 0.285, 1.2, { c: '#a8492f', r: 0.012 }); k.box(-0.07, 0.26, 1.24, 0.07, 0.275, 1.33, glow()); aerial(k, [0.09, 0.2, 1.36], [0.11, 0.24, 1.68], lit(PAL.magenta));
  f.eyes(k, () => k.at([0, 0, 0.062], () => visor(k, 0, trim({ glow: '#a8a8a8', gloss: 0.6 }), inky, 1.2, 0.024), [-0.14, 0, 0]), 0.88);
  k.b = B.charm; k.toy(() => { const e = 0.8; for (const a1 of [-e, e]) for (const b1 of [-e, e]) { k.tube([[-e, a1, b1], [e, a1, b1]], 0.09, glow(), 4); k.tube([[a1, -e, b1], [a1, e, b1]], 0.09, glow(), 4); k.tube([[a1, b1, -e], [a1, b1, e]], 0.09, glow(), 4); } k.box(-0.34, -0.34, -0.34, 0.34, 0.34, 0.34, lit('#eafff8', { under: true })); });
}
/** Tinker: yellow dungarees over a teal shirt, an orange beanie, goggles on it, a rig of aerials with a dish, a keyboard on a strap. */
function tinker(k: Sculpt, f: Fit) {
  f.belt(k, 0.99, 0.036, 0.007, leather); for (const x of [0.13, -0.13, 0.09]) f.front(k, x, 0.955, () => lay(k, 0.05, 0.07, 0.03, leather)); both((s) => { for (const v of [0.55, 0.44]) f.cuff(k, s, v, 0.018, 0.005, inky, true); f.on(k, [s * 0.11, -0.5, 0.495], [0, 1, 0], () => lay(k, 0.085, 0.12, 0.024, trim())); });
  for (const [x, c] of [[-0.03, '#c9583c'], [0, '#c3c1d6'], [0.03, PAL.amber]] as const) f.front(k, x, 1.2, () => k.tube([[0, -0.03, 0.008], [0, 0.045, 0.01]], 0.007, { c }, 6, 0.007, true)); f.straps(k, 0.03, 0.007, leather);
  pack(k, { c: '#4c3f68' }, 0.29, 0.34, 1.02); k.box(-0.09, 0.262, 1.06, 0.09, 0.278, 1.18, glow()); aerial(k, [-0.1, 0.2, 1.34], [-0.13, 0.24, 1.94], lit(PAL.magenta), 0.0075); aerial(k, [-0.03, 0.22, 1.34], [-0.04, 0.26, 1.72], glow()); k.pipe([[0.09, 0.2, 1.34], [0.12, 0.23, 1.6]], 0.01, steel, 6); dish(k, [0.13, 0.235, 1.63], [0.3, -0.6, 0.45], 0.125, { c: '#f0e6d2' }, trim(), glow());
  keyboard(k); f.hat(k, () => beanie(k, { c: '#dd6a2c' }, { c: '#f0884a' })); f.eyes(k, () => k.at([0, -0.006, 0.082], () => goggles(k, 0, glow({ c: '#4aa06a', glow: '#4a6a50', gloss: 0.8 }), leather, steel, 0.037), [-0.1, 0, 0]), 0.88);
}
/** A chunky keyboard on the left forearm, held flat when the arm comes up. */
function keyboard(k: Sculpt) { tablet(k, () => { k.box(-0.075, -0.11, 0.0, 0.075, 0.13, 0.026, { c: '#d8cdb8', r: 0.008 }); if (finest() < 1) { k.box(-0.06, -0.095, 0.02, 0.06, 0.09, 0.034, { c: '#6a6480' }); return; } for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) k.box(-0.063 + r * 0.032, -0.095 + i * 0.032, 0.022, -0.037 + r * 0.032, -0.069 + i * 0.032, 0.036, (r * 5 + i * 3) % 7 ? { c: (r + i) % 3 ? '#f1e8d8' : '#8a849c' } : glow({ glow: '#8a8a8a' })); }); }
/** Oracle: long locs with lit beads, an eyepiece, a long dark coat with lit seams, a chrome arm and an open laptop. */
function oracle(k: Sculpt, f: Fit) {
  both((s) => { f.wire(k, [[s * 0.07, 0.98], [s * 0.07, 1.12], [s * 0.095, 1.16], [s * 0.095, 1.3]], 0.008, seam()); f.wire(k, [[s * 0.08, 0.9], [s * 0.08, 1.1], [s * 0.05, 1.16]], 0.008, seam(), true); }); f.stripe(k, 1, 1.31, 0.99, 0.009, seam()); f.cuff(k, 1, 0.92, 0.016, 0.005, seam()); steelArm(k, f, -1, glow());
  tablet(k, () => { k.box(-0.08, -0.08, 0, 0.08, 0.06, 0.012, { ...inky, under: true }); for (let r = 0; r < 3; r++) k.box(-0.068, -0.066 + r * 0.032, 0.01, 0.068, -0.042 + r * 0.032, 0.016, { c: '#766a96' }); k.at([0, 0.062, 0.006], () => { k.box(-0.08, 0, -0.006, 0.08, 0.115, 0.006, { ...inky, under: true }); k.box(-0.072, 0.008, 0.004, 0.072, 0.107, 0.009, { c: '#0a1a22', glow: '#06303a' }); for (let i = 0; i < 5; i++) k.box(-0.064, 0.02 + i * 0.017, 0.006, -0.02 + ((i * 5) % 4) * 0.02, 0.027 + i * 0.017, 0.012, glow()); k.box(-0.02, 0.045, -0.01, 0.02, 0.07, -0.004, glow()); }, [1.1, 0, 0]); });
  f.hat(k, () => locs(k, (h) => hair({ c: h }), { bead: seam({ glow: '#ffffff' }), n: 17 }));
  f.eyes(k, () => { k.drum([0.041, -0.112, 0.001], [0.042, -0.152, 0.001], 0.027, steel, 12, 0.024); k.drum([0.042, -0.149, 0.001], [0.042, -0.156, 0.001], 0.018, glow(), 12); k.pipe([[0.064, -0.122, 0.004], [0.1, -0.07, 0.012], [0.113, 0.0, 0.006]], 0.0065, steel, 5); });
}
/** Riot: a red jacket with acid chevrons, a full gas mask, headphones, knee armour and a spider drone. */
function riot(k: Sculpt, f: Fit) {
  f.belt(k, 0.985, 0.036, 0.007, inky); f.front(k, 0, 0.985, () => lay(k, 0.05, 0.042, 0.014, steel));
  for (const z of [1.1, 1.2]) f.line(k, [[-0.13, z + 0.06], [-0.06, z + 0.02], [0, z - 0.02], [0.06, z + 0.02], [0.13, z + 0.06]], 0.028, 0.004, seam({ glow: '#707070' })); both((s) => { f.cuff(k, s, 1.18, 0.026, 0.005, seam({ glow: '#606060' })); f.on(k, [s * 0.11, -0.5, 0.495], [0, 1, 0], () => { lay(k, 0.09, 0.13, 0.026, inky); lay(k, 0.05, 0.075, 0.034, seam({ glow: '#5a5a5a' })); }); for (const v of [0.55, 0.44]) f.cuff(k, s, v, 0.018, 0.005, inky, true); });
  f.straps(k, 0.034, 0.008, inky); pack(k, inky); both((s) => k.drum([s * 0.07, 0.275, 1.05], [s * 0.07, 0.275, 1.36], 0.05, trim({ gloss: 0.5 }), 12)); for (const z of [1.12, 1.28]) k.box(-0.13, 0.26, z, 0.13, 0.33, z + 0.022, inky);
  f.eyes(k, () => { gasmask(k, { c: '#3a3f44', gloss: 0.4, foot: 0.9 }, glow()); goggles(k, 0.004, glow({ c: '#8ac84a' }), rubber, { c: '#4a5058', gloss: 0.5 }, 0.036); }, 0.86); f.hat(k, () => cans(k, { c: '#33303e', gloss: 0.3 }, seam({ glow: '#ffffff' })), B.head, 0.86);
  k.b = B.charm; k.toy(() => { k.ball(0, 0, 0, 0.8, 0.6, 0.8, { ...inky, gloss: 0.5 }, 12, 8); k.ball(0.64, 0.08, 0, 0.3, 0.3, 0.38, glow(), 8, 6); k.lathe(0, 0, [[0.5, 0.5], [0.56, 0.6], [0.3, 0.68], [0, 0.7]], trim(), 10); for (let i = 0; i < 6; i++) { const q = i * Math.PI / 3 + 0.5, c = Math.cos(q), s = Math.sin(q); k.tube([[c * 0.6, 0, s * 0.6], [c * 1.25, 0.62, s * 1.25], [c * 1.6, -0.7, s * 1.6]], 0.085, i % 2 ? steel : inky, 5, 0.04); } });
}
/** Relic: grey hair with cables in it, green code goggles, a worn black jacket with lit seams, an old keyboard. */
function relic(k: Sculpt, f: Fit) {
  f.belt(k, 0.985, 0.036, 0.006, leather); both((s) => { f.wire(k, [[s * 0.075, 1.0], [s * 0.075, 1.12], [s * 0.1, 1.15], [s * 0.1, 1.3]], 0.008, seam()); f.cuff(k, s, 0.92, 0.014, 0.005, seam()); }); f.wire(k, [[-0.08, 1.0], [-0.08, 1.2], [0, 1.28]], 0.008, seam(), true); f.wire(k, [[0.08, 1.0], [0.08, 1.12], [0.03, 1.17]], 0.008, seam(), true); keyboard(k);
  f.eyes(k, () => { k.at([0, 0, 0.068], () => goggles(k, 0, glow({ c: '#3a9a5a', glow: '#4a6a50', gloss: 0.8 }), leather, brass, 0.037), [-0.12, 0, 0]); k.drum([0.1, 0.016, -0.004], [0.13, 0.016, -0.004], 0.026, inky, 12); k.drum([0.128, 0.016, -0.004], [0.135, 0.016, -0.004], 0.015, glow(), 10); }, 0.86);
  f.hat(k, () => { for (const [x, i] of [[-0.075, 0], [0.085, 1], [0.05, 2]] as const) k.pipe([[x, 0.03, 0.142], [x * 1.25, 0.14, 0.09], [x * 1.1, 0.17, -0.05], [x, 0.15, -0.24]], 0.0095, i === 1 ? inky : seam({ glow: '#8c8c8c' }), 5); });
}
/** Glitch: a violet mohawk, a lit visor over the eyes, a yellow hoodie, a cyber arm, a tablet throwing a screen. */
function glitch(k: Sculpt, f: Fit) {
  steelArm(k, f, -1, seam()); f.stripe(k, 1, 1.31, 0.99, 0.012, seam()); f.cuff(k, 1, 0.92, 0.018, 0.005, seam({ glow: '#5c5c5c' })); f.belt(k, 0.99, 0.026, 0.006, seam({ glow: '#5a3050' })); both((s) => { f.cuff(k, s, 0.3, 0.014, 0.004, seam(), true); f.cuff(k, s, 0.36, 0.012, 0.004, inky, true); });
  tablet(k, () => { k.box(-0.07, -0.06, 0, 0.07, 0.12, 0.012, { ...inky, under: true }); k.box(-0.06, -0.05, 0.01, 0.06, 0.11, 0.015, glow({ glow: '#8a8a8a' })); k.at([0, 0.03, 0.13], () => { k.box(-0.085, -0.055, -0.002, 0.085, 0.055, 0.002, glow({ glow: '#4a4a4a', under: true })); for (let i = 0; i < 4; i++) k.box(-0.07, 0.03 - i * 0.022, -0.006, -0.02 + ((i * 7) % 4) * 0.024, 0.038 - i * 0.022, 0.006, glow({ under: true })); }, [0.9, 0, 0]); });
  f.hat(k, () => mohawk(k)); f.eyes(k, () => { visor(k, 0.004, glow({ glow: '#d8d8d8', gloss: 0.7 }), inky, 1.15, 0.024); }, 0.86);
}
/** Static: a screen for a face under rabbit-ear aerials, a lime track top with pink glyphs, a dish on the back, a radio in the hand. */
function screen(k: Sculpt, f: Fit) {
  f.belt(k, 0.985, 0.034, 0.006, inky); f.straps(k, 0.032, 0.008, inky); both((s) => { f.cuff(k, s, 0.92, 0.02, 0.005, inky); f.stripe(k, s, 1.31, 1.0, 0.014, seam()); });
  pack(k, { c: '#4c3f68' }, 0.28, 0.33, 1.03); k.box(-0.08, 0.262, 1.07, 0.08, 0.278, 1.17, seam({ glow: '#ffffff' })); k.pipe([[0.06, 0.2, 1.34], [0.08, 0.24, 1.55]], 0.011, steel, 6); dish(k, [0.09, 0.25, 1.58], [0.25, -0.35, 0.8], 0.15, { c: '#f0e6d2' }, trim(), glow());
  tablet(k, () => { k.box(-0.036, -0.06, 0, 0.036, 0.09, 0.04, { c: '#d9a23c', r: 0.008 }); k.box(-0.026, 0.02, 0.034, 0.026, 0.075, 0.045, glow({ glow: '#9a9a9a' })); for (const x of [-0.016, 0.016]) k.drum([x, -0.025, 0.036], [x, -0.025, 0.05], 0.012, inky, 8); k.tube([[0.024, 0.085, 0.02], [0.03, 0.27, 0.02]], 0.0045, steel, 5, 0.003); });
  // The helmet: an old television with rounded corners. Its face is drawn in light.
  k.b = B.chest; k.drum([0, 0.005, 1.4], [0, -0.005, 1.5], 0.062, rubber, 12); k.b = B.head; k.at([0, -0.02, 1.612], () => {
    k.box(-0.128, -0.128, -0.115, 0.128, 0.13, 0.15, { c: '#efe4cc', r: 0.04, hi: 0.3, foot: 0.85, under: true }); k.box(-0.112, -0.15, -0.092, 0.112, -0.1, 0.13, { ...inky, r: 0.018 }); k.box(-0.096, -0.158, -0.074, 0.096, -0.146, 0.114, { c: '#12302a', glow: '#0c2a24' });
    both((s) => { k.box(s * 0.046 - 0.018, -0.165, 0.014, s * 0.046 + 0.018, -0.154, 0.072, glow()); k.drum([s * 0.124, 0.014, 0.014], [s * 0.15, 0.014, 0.014], 0.047, trim(), 14); k.drum([s * 0.148, 0.014, 0.014], [s * 0.154, 0.014, 0.014], 0.028, inky, 12); aerial(k, [s * 0.03, 0.04, 0.146], [s * 0.15, 0.09, 0.36], seam({ glow: '#ffffff' }), 0.006); });
    k.pipe([[-0.048, -0.16, -0.022], [-0.018, -0.16, -0.042], [0.018, -0.16, -0.042], [0.048, -0.16, -0.022]], 0.0065, glow(), 5); if (finest() >= 1) for (let i = 0; i < 6; i++) k.box(-0.092, -0.1595, -0.06 + i * 0.03, 0.092, -0.157, -0.057 + i * 0.03, { c: '#2a6a58', glow: '#123830' }); k.box(-0.05, -0.02, 0.146, 0.05, 0.08, 0.166, { ...inky, r: 0.01 }); k.box(0.055, 0.02, 0.146, 0.1, 0.08, 0.158, trim());
  });
}
/** One person per hacker, by cast.ts key. Their colours come from there too (actors.ts). */
export const CREW: Record<Hacker['key'], Cast> = {
  cipher: { who: 'cipher', gear: cipher }, tinker: { who: 'tinker', gear: tinker, tuck: 0.075, top: ['#2f8f8a'], legs: ['#e6b422'] }, oracle: { who: 'oracle', gear: oracle, tuck: 0.03 }, riot: { who: 'riot', gear: riot }, relic: { who: 'tweed', gear: relic },
  glitch: { who: 'glitch', gear: glitch, tuck: 0.0 }, static: { who: 'track', gear: screen, tuck: -0.1 }, moth: { who: 'moth', gear: moth }, relay: { who: 'relay', gear: relay },
};
