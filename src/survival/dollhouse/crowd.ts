// The city's people: the twelve citizens of cast.ts as real people (folk.ts), a woman and a man each, and what tells one from the next at
// street size: a helmet pushed up, a top hat, a guitar, a camera, a box on the back. Most of their clothes keep the colours they were scanned in.
import type { Paint, V3 } from './clay';
import * as THREE from 'three';
import { finest } from './clay';
import { lay, type Cast } from './crew';

import { B, glow, trim } from './people';
import { PAL } from './look';
import type { Sculpt } from './sculpt';
import { beanie, both, brass, brim, cans, goggles, hat, inky, leather, lock, steel, steelArm, visor } from './wear';

type Gear = NonNullable<Cast['gear']>;
/** Two people for one part: a woman and a man, same trade, same gear. */
export type Pair = { f: Cast; m: Cast };
export const pair = (f: Cast['who'], m: Cast['who'], c: Omit<Cast, 'who'>, x: { f?: Partial<Cast>; m?: Partial<Cast> } = {}): Pair => ({ f: { who: f, ...c, ...x.f }, m: { who: m, ...c, ...x.m } });
/** Work in the right hand's frame: figure units, hand at the origin. */
export const inHand = (k: Sculpt, draw: () => void) => { k.b = B.prop; k.toy(draw); };

/** Office workers: a bag on a strap, an earpiece. */
const office: Gear = (k, f) => { f.sling(k, -1, 0.026, 0.005, leather); k.b = B.hips; k.box(-0.27, -0.08, 0.76, -0.19, 0.11, 0.94, { ...leather, r: 0.014 }); k.box(-0.278, -0.03, 0.84, -0.268, 0.04, 0.87, brass); f.eyes(k, () => { k.drum([0.1, 0.016, -0.004], [0.116, 0.016, -0.004], 0.018, inky, 10); k.drum([0.114, 0.016, -0.004], [0.121, 0.016, -0.004], 0.01, glow(), 8); }); };
/** Couriers: a lit cool box on the back as wide as they are. */
const courier: Gear = (k, f) => {
  f.straps(k, 0.036, 0.008, inky); k.b = B.chest; const box = trim({ foot: 0.8, r: 0.02 }); k.box(-0.2, 0.13, 0.98, 0.2, 0.43, 1.4, { ...box, under: true, hi: 0.35 }); k.box(-0.205, 0.125, 1.3, 0.205, 0.435, 1.33, inky); both((s) => k.box(s * 0.2 - 0.004, 0.2, 1.04, s * 0.2 + 0.004, 0.36, 1.24, glow())); k.box(-0.13, 0.428, 1.05, 0.13, 0.437, 1.25, inky); k.box(-0.1, 0.434, 1.1, 0.1, 0.442, 1.2, glow());
  f.arm(k, -1, 1.0, () => lay(k, 0.05, 0.08, 0.012, inky)); f.arm(k, -1, 1.0, () => k.box(-0.02, -0.032, 0.01, 0.02, 0.032, 0.016, glow()));
};
/** Medics: a bag with a lit cross-stroke, the same mark on the arm. */
const medic: Gear = (k, f) => { f.sling(k, 1, 0.034, 0.006, { c: '#f07a2a' }); k.b = B.hips; k.box(0.17, -0.12, 0.8, 0.3, 0.12, 0.98, { c: '#f07a2a', r: 0.018, hi: 0.35 }); k.box(0.298, -0.05, 0.87, 0.306, 0.05, 0.9, glow()); k.box(0.298, -0.015, 0.835, 0.306, 0.015, 0.935, glow()); f.arm(k, 1, 1.2, () => { k.box(-0.03, -0.01, 0, 0.03, 0.01, 0.008, glow()); k.box(-0.01, -0.03, 0, 0.01, 0.03, 0.008, glow()); }); };
/** Noodle cooks: a paper cap, a neckerchief, a towel over the shoulder, a ladle. */
export const cook: Gear = (k, f) => {
  f.hat(k, () => { const white: Paint = { c: '#f2ece2', foot: 0.85 }; hat(k, [[0.134, 0.07], [0.136, 0.12], [0.13, 0.155], [0.08, 0.16]], white); hat(k, [[0.138, 0.066], [0.14, 0.092]], trim()); });
  k.b = B.chest; k.loft([[0, 0.004, 1.385], [0, 0.0, 1.425]], [[0.088, 0.088], [0.074, 0.076]], trim(), { rings: 3, seg: 18, cap: [false, false] }); f.front(k, 0.0, 1.37, () => { k.ball(0, 0, 0.012, 0.018, 0.014, 0.012, trim(), 8, 6); for (const s of [-1, 1]) k.box(s * 0.018 - 0.01, -0.055, 0.004, s * 0.018 + 0.01, -0.005, 0.012, trim()); });
  f.belt(k, 0.99, 0.03, 0.006, leather); inHand(k, () => { k.tube([[0, 2.6, 0], [0, -3.4, 0]], 0.13, steel, 6); k.lathe(0, 0, [[0.2, -3.9], [0.75, -3.6], [0.85, -3.0], [0.75, -3.05]], steel, 12); });
};
/** Ripperdocs: magnifier goggles on the brow, a chrome forearm, a roll of tools at the belt. */
const ripper: Gear = (k, f) => { steelArm(k, f, 1, glow()); f.belt(k, 0.97, 0.036, 0.006, leather); for (const [x, c] of [[-0.13, '#c9562c'], [-0.1, PAL.steelLight], [-0.07, '#35a8a0']] as const) f.front(k, x, 0.955, () => { k.box(-0.012, -0.05, 0, 0.012, 0.02, 0.018, leather); k.tube([[0, 0.015, 0.009], [0, 0.055, 0.009]], 0.006, { c }, 6); }); f.eyes(k, () => k.at([0, 0, 0.066], () => goggles(k, 0, glow({ gloss: 0.8 }), leather, steel, 0.036), [-0.12, 0, 0]), 0.86); };
/** Welders: a mask pushed up over the brow, a tool belt, a spanner. */
const welder: Gear = (k, f) => {
  f.hat(k, () => { hat(k, [[0.13, 0.066], [0.132, 0.1]], inky); k.frame(new THREE.Matrix4().makeRotationX(-0.8).setPosition(0, -0.092, 0.138), () => { k.loft([[0, 0.03, -0.12], [0, 0.0, -0.05], [0, 0.0, 0.05], [0, 0.03, 0.13]], [[0.075, 0.05], [0.118, 0.08], [0.124, 0.084], [0.09, 0.06]], { c: '#5b6078', gloss: 0.6, sway: 1 }, { rings: 9, seg: 18, n: 2.8, round: 0.3 }); k.box(-0.075, -0.094, 0.0, 0.075, -0.072, 0.055, inky); k.box(-0.064, -0.1, 0.008, 0.064, -0.09, 0.047, glow()); }); });
  f.belt(k, 0.985, 0.044, 0.007, leather); for (const x of [0.12, -0.12]) f.front(k, x, 0.945, () => lay(k, 0.062, 0.085, 0.034, leather));
  inHand(k, () => { k.tube([[-3.4, 0, 0], [3.4, 0, 0]], 0.36, steel, 8); for (const s of [-1, 1]) k.box(3.2, -0.95 * s - 0.36, -0.32, 5.1, -0.95 * s + 0.36, 0.32, { ...steel, r: 0.1, under: true }); k.box(2.9, -1.2, -0.32, 3.7, 1.2, 0.32, { ...steel, r: 0.12, under: true }); k.tube([[-3.5, 0, 0], [-0.6, 0, 0]], 0.46, { c: '#c9562c' }, 8); });
};
/** Press: a camera on the chest, a pass on a yellow band. */
const press: Gear = (k, f) => {
  both((s) => f.line(k, [[s * 0.085, 1.4], [s * 0.075, 1.3], [s * 0.05, 1.2]], 0.014, 0.005, leather, false, 10));
  f.front(k, 0, 1.15, () => { k.box(-0.068, -0.045, 0, 0.068, 0.05, 0.062, { ...inky, r: 0.01, under: true }); k.drum([0, 0, 0.058], [0, 0, 0.115], 0.038, inky, 16); k.drum([0, 0, 0.112], [0, 0, 0.122], 0.028, { c: '#7ac8e6', gloss: 1, glow: '#28505e' }, 14); k.drum([0, 0, 0.1], [0, 0, 0.11], 0.04, brass, 16); k.box(-0.055, 0.05, 0.015, -0.015, 0.07, 0.045, steel); });
  f.front(k, 0.11, 1.03, () => { lay(k, 0.06, 0.085, 0.006, { c: '#e8c030' }); k.box(-0.02, -0.005, 0.004, 0.02, 0.028, 0.009, inky); k.box(-0.02, -0.03, 0.004, 0.02, -0.018, 0.009, inky); }); f.arm(k, -1, 1.2, () => undefined); f.cuff(k, -1, 1.18, 0.05, 0.005, { c: '#e8c030' });
};
/** Fixers: dark glasses with a lit rim, a violet scarf edge, a case chained to the wrist. */
const fixer: Gear = (k, f) => { f.eyes(k, () => visor(k, 0.004, { c: '#14101c', gloss: 1 }, glow(), 1.0, 0.018), 0.82); f.cuff(k, -1, 0.915, 0.02, 0.006, steel); inHand(k, () => { k.box(-2.6, -5.2, -0.55, 2.6, -1.4, 0.55, { c: '#2a2434', r: 0.2, hi: 0.4, under: true }); k.box(-2.65, -3.4, -0.6, 2.65, -3.1, 0.6, trim()); k.bend([[-0.7, -1.4, 0], [-0.6, -0.5, 0], [0.6, -0.5, 0], [0.7, -1.4, 0]], 0.16, steel, 8, 6); for (const x of [-1.6, 1.6]) k.box(x - 0.2, -2.0, -0.62, x + 0.2, -1.5, 0.62, brass); }); };
/** Nobles: a top hat with a gold band (a wide brim on her), a monocle, a lit cane. */
const noble = (her: boolean): Gear => (k, f) => {
  f.hat(k, () => { const silk: Paint = { c: her ? '#efe6d6' : '#33284a', gloss: 0.5, foot: 0.8 }; if (her) { brim(k, 0.25, 0.092, silk, 0.03); hat(k, [[0.134, 0.088], [0.133, 0.14], [0.118, 0.185], [0.05, 0.2]], silk); } else { brim(k, 0.19, 0.092, silk, -0.006); hat(k, [[0.132, 0.086], [0.128, 0.2], [0.137, 0.34], [0.132, 0.352]], silk); } hat(k, [[0.1365, 0.1], [0.135, 0.132]], { c: '#d4a83a', gloss: 0.5 }); });
  if (her) for (let i = 0; i < 9; i++) { const q = i / 8 - 0.5; f.front(k, q * 0.15, 1.36 - 0.07 * (1 - 4 * q * q), () => k.ball(0, 0, 0.004, 0.009, 0.009, 0.009, { c: '#f4eee4', gloss: 0.8 }, 8, 6)); } else f.eyes(k, () => { k.drum([0.041, -0.12, 0], [0.042, -0.132, 0], 0.026, brass, 14); k.drum([0.042, -0.131, 0], [0.042, -0.135, 0], 0.02, glow(), 12); k.pipe([[0.062, -0.12, -0.01], [0.085, -0.09, -0.12], [0.08, -0.1, -0.2]], 0.003, brass, 4); });
  k.b = B.prop; k.toy(() => { k.tube([[0, -12.1, 0], [0, 0.8, 0]], 0.24, { c: '#2a1c20', gloss: 0.5 }, 8); k.ball(0, 1.15, 0, 0.55, 0.55, 0.55, glow({ gloss: 1 }), 12, 8); k.lathe(0, 0, [[0.26, 0.3], [0.42, 0.45], [0.42, 0.75], [0.3, 0.85]], brass, 12); k.lathe(0, 0, [[0.3, -12.2], [0.3, -11.3]], brass, 9); });
};
/** Buskers: a guitar across the back, a knitted cap or headphones. */
const busker = (her: boolean): Gear => (k, f) => {
  if (her) f.hat(k, () => cans(k, trim(), glow()), B.head, 0.88); else f.hat(k, () => beanie(k, trim(), trim({ c: '#d8d0d4' }))); f.sling(k, 1, 0.03, 0.005, leather);
  k.b = B.chest; k.frame(new THREE.Matrix4().makeRotationY(0.5).setPosition(0, 0.21, 1.16), () => {
    const wood: Paint = { c: PAL.wood, gloss: 0.5, hi: 0.3 }; for (const [z, r] of [[-0.14, 0.15], [0.055, 0.112]]) { k.drum([0, -0.045, z], [0, 0.045, z], r, wood, 20); k.drum([0, 0.043, z], [0, 0.05, z], r * 0.93, { c: PAL.woodLight, hi: 0.3 }, 20); }
    k.drum([0, 0.049, -0.03], [0, 0.053, -0.03], 0.04, inky, 14); k.box(-0.022, 0.03, 0.12, 0.022, 0.056, 0.5, { c: PAL.woodDark }); k.box(-0.034, 0.024, 0.49, 0.034, 0.052, 0.59, { c: PAL.woodLight, r: 0.008 }); k.box(-0.045, 0.05, -0.21, 0.045, 0.06, -0.19, inky); if (finest() >= 1) for (const x of [-0.012, -0.004, 0.004, 0.012]) k.pipe([[x, 0.062, -0.2], [x, 0.062, 0.52]], 0.0014, steel, 3);
  });
};
/** Cyber monks: a string of heavy beads, a red sash across the robe, a lit ring round the shaved head. */
const monk: Gear = (k, f) => {
  for (let i = 0; i < 13; i++) { const q = i / 12 - 0.5; f.front(k, q * 0.22, 1.36 - 0.2 * (1 - 4 * q * q), () => k.ball(0, 0, 0.008, 0.015, 0.015, 0.015, i === 6 ? glow() : { c: '#6e3a24', gloss: 0.5 }, 10, 7)); }
  for (const back of [false, true]) f.line(k, [[0.12, 1.38], [0.07, 1.26], [-0.04, 1.08], [-0.14, 0.95]], 0.1, 0.01, trim(), back, 14); f.belt(k, 0.975, 0.05, 0.008, trim());
  f.hat(k, () => k.pipe(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return [Math.sin(a) * 0.122, 0.026 - Math.cos(a) * 0.146, 0.072] as V3; }), 0.009, glow(), 6, 0.009, 25));
};
/** Brawlers: a headband with loose ends, wrapped fists, a chrome forearm, a heavy belt. */
const brawler: Gear = (k, f) => { f.hat(k, () => { hat(k, [[0.129, 0.05], [0.131, 0.088]], trim()); for (const x of [-0.02, 0.02]) lock(k, [[x, 0.165, 0.07], [x * 1.6, 0.21, 0.02], [x * 2.4, 0.21, -0.1]], 0.02, 0.006, trim({ c: '#e0d8d8' }), 0.7, x * 50); }); steelArm(k, f, 1, glow()); for (let i = 0; i < 4; i++) f.cuff(k, -1, 0.9 + i * 0.026, 0.024, 0.004, { c: i % 2 ? '#e8dcc8' : '#d4c6ae' }); f.belt(k, 0.985, 0.05, 0.008, leather); f.front(k, 0, 0.985, () => lay(k, 0.1, 0.066, 0.016, brass)); };

/** Coats, jackets and skirts of ordinary people: warm and muted, so violet and cyan stay yours. */
const COATS = ['#6b5a4e', '#4a5568', '#7a5a48', '#5c6650', '#84706a', '#3f4452'], SHIRTS = ['#a8584a', '#c39248', '#7d8f6c', '#b96a42', '#8a93a6', '#c4929c'], JEANS = ['#3f4c66', '#4a4a52', '#5a5146', '#33405a'];
export const CROWD = {
  office: pair('suitF', 'suitM', { gear: office, top: [COATS, 0.85], legs: [JEANS, 0.5] }),
  courier: pair('hoodieF', 'track', { gear: courier, top: ['#b8cc3a', 0.9], trim: ['#d8569a'] }),
  medic: pair('medicF', 'medicM', { gear: medic }),
  cook: pair('chefF', 'chefM', { gear: cook, top: [['#a8501e', '#8a3f24'], 0.92], trim: ['#e8dcc8'], tuck: 0.07 }),
  ripper: pair('tunicF', 'scrubsM', { gear: ripper, top: ['#6a8a8a', 0.9], legs: ['#3a3a32', 0.8] }),
  welder: pair('vestF', 'workM', { gear: welder, tuck: 0.07 }, { f: { trim: ['#b0783a', 0.9] }, m: { top: ['#9a8a5a', 0.9], legs: ['#6e5a3e', 0.9] } }),
  press: pair('pressF', 'pressM', { gear: press, top: [['#4a5f86', '#7a6a58'], 0.8] }),
  fixer: pair('dressF', 'hoodM', { gear: fixer, top: ['#1f5a5a', 0.9], trim: ['#7a3aa8'], legs: ['#25232e', 0.8] }),
  noble: pair('skirtF', 'blackM', { tuck: 0.07 }, { f: { gear: noble(true), top: ['#ece6d6', 0.9], legs: ['#b89a5a', 0.9] }, m: { gear: noble(false), top: ['#3a3158', 0.8] } }),
  busker: pair('longF', 'teeM', { top: [SHIRTS, 0.85], trim: [SHIRTS] }, { f: { gear: busker(true) }, m: { gear: busker(false), tuck: 0.06 } }),
  monk: pair('robeF', 'robeM', { gear: monk, top: [['#e0a030', '#d88a2a'], 0.95], trim: ['#9a2a2a'] }),
  brawler: pair('tankF', 'sleevesM', { gear: brawler, top: [['#7a9a4a', '#a8584a'], 0.85], trim: ['#c23a34'] }),
} as const satisfies Record<string, Pair>;
/** Guests of a room: the same people with their bags, helmets and boxes left at the door. */
export const GUESTS = {
  guestCoat: pair('suitF', 'suitM', { top: [COATS, 0.85], legs: [JEANS, 0.5] }),
  guestHood: pair('hoodieF', 'track', { top: [SHIRTS, 0.85], trim: [SHIRTS] }),
  guestTee: pair('longF', 'teeM', { top: [SHIRTS, 0.85], trim: [SHIRTS] }),
  guestBare: pair('tankF', 'sleevesM', { top: [SHIRTS, 0.85], trim: [COATS] }),
} as const satisfies Record<string, Pair>;
/** What a guest wears, from the look they rolled. */
export const guestOf = (a: { skin: number; hair: number; len: number }) => { const k = Object.keys(GUESTS) as (keyof typeof GUESTS)[]; return k[(a.skin * 7 + a.hair * 5 + a.len * 2) % k.length]; };
