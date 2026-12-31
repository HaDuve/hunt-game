// Everyone who runs a place (sim.ts `staff`), dressed for the job so you can tell from across the street: a woman and a man for each kind of
// work, in a uniform nobody else wears, with a lit name badge and the tool of the trade in hand (decision 234).
import * as THREE from 'three';
import type { Paint, V3 } from './clay';
import { lay, type Cast } from './crew';
import { inHand, pair, type Pair } from './crowd';
import type { Fit } from './fit';
import { B, glow, trim } from './people';
import { PAL } from './look';
import type { Sculpt } from './sculpt';
import { both, brass, cans, hat, inky, leather, rubber, steel } from './wear';

type Gear = NonNullable<Cast['gear']>;
const cream: Paint = { c: '#f2ece2', foot: 0.85 };
/** The badge everybody at work wears: a white card with a lit bar. */
const badge = (k: Sculpt, f: Fit, z = 1.27, x = 0.085) => f.front(k, x, z, () => { lay(k, 0.062, 0.036, 0.007, cream); k.box(-0.024, -0.009, 0.005, 0.024, 0.009, 0.011, glow()); });
/** A bow tie under the chin. */
const bow = (k: Sculpt, f: Fit, o: Paint, z = 1.395) => f.front(k, 0, z, () => { for (const s of [-1, 1]) k.at([s * 0.024, 0, 0.016], () => k.box(-0.022, -0.017, -0.006, 0.022, 0.017, 0.008, { ...o, r: 0.006 }), [0, 0, s * 0.12]); k.box(-0.008, -0.01, 0.006, 0.008, 0.01, 0.028, { ...o, r: 0.004 }); });
/** Reading glasses. */
const glasses = (k: Sculpt, f: Fit, o: Paint = inky) => f.eyes(k, () => { both((s) => { k.pipe(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return [s * 0.041 + Math.sin(a) * 0.026, -0.137 + 0.012 * Math.abs(Math.sin(a)) * (Math.sin(a) * s > 0 ? 1 : 0), -0.002 + Math.cos(a) * 0.021] as V3; }), 0.0036, o, 4, 0.0036, 17); k.pipe([[s * 0.068, -0.126, 0.004], [s * 0.1, -0.06, 0.004], [s * 0.106, 0.01, -0.002]], 0.0034, o, 4); }); k.pipe([[-0.015, -0.139, 0.002], [0.015, -0.139, 0.002]], 0.0036, o, 4); });
/** What the left hand carries, level: figure units, the hand under the origin. */
const carry = (k: Sculpt, draw: () => void) => { k.b = B.charm; k.toy(draw); };
/** A round tray with what is on it. */
const tray = (k: Sculpt, on: () => void, o: Paint = steel) => carry(k, () => { k.lathe(0, 0, [[0, 0], [2.7, 0.05], [2.95, 0.35], [2.8, 0.34], [2.6, 0.16], [0, 0.14]], o, 20); on(); });
const cup = (k: Sculpt, x: number, z: number, o: Paint = cream) => { k.at([x, 0.15, z], () => { k.lathe(0, 0, [[0.4, 0], [0.6, 0.95], [0.52, 0.93], [0, 0.8]], o, 10); k.lathe(0, 0, [[0, 0.82], [0.5, 0.83]], { c: '#4a2a1c' }, 10); }); }, glassOf = (k: Sculpt, x: number, z: number, o: Paint) => k.at([x, 0.15, z], () => { k.lathe(0, 0, [[0.45, 0], [0.4, 0.08], [0.08, 0.14], [0.08, 0.7], [0.45, 1.1], [0.52, 1.7], [0.47, 1.68]], { c: '#cfe4ee', gloss: 1 }, 10); k.lathe(0, 0, [[0.1, 0.78], [0.44, 1.12], [0.47, 1.45], [0, 1.45]], o, 10); });
/** A white apron from the waist to the knee, tied behind. */
const waist = (k: Sculpt, f: Fit, o: Paint, z0 = 0.62) => {
  const rows = [0.99, 0.95, 0.88, 0.8, 0.72, z0], cols = Array.from({ length: 13 }, (_, i) => (i - 6) * 0.0265), P: THREE.Vector3[] = [], F: number[] = [];
  for (const z of rows) { const y = Math.min(...cols.map((x) => f.ray([x, -0.6, z], [0, 1, 0], [B.hips, B.legL, B.legR, B.chest])?.p.y ?? 0)); for (const x of cols) P.push(new THREE.Vector3(x * (1 + (0.99 - z) * 0.35), y - 0.014 + x * x * 2.6, z)); }
  for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < cols.length - 1; c++) { const a = r * cols.length + c; F.push(a, a + cols.length, a + cols.length + 1, a, a + cols.length + 1, a + 1); }
  const bone = (p: THREE.Vector3) => (p.z > 0.86 ? B.hips : p.x > 0 ? B.legL : B.legR);
  k.skin(P, F, o, (i) => 1 - 0.12 * Math.abs(Math.sin(P[i].x * 40)), bone, undefined, undefined, () => new THREE.Vector3(0, -1, 0.1)); k.skin(P.map((p) => p.clone().setY(p.y + 0.004)), F, { ...o, c: '#a89c90' }, undefined, bone, undefined, undefined, () => new THREE.Vector3(0, 1, 0)); f.belt(k, 0.99, 0.026, 0.008, o);
};

/** Baristas: an apron to the knee with a lit cup on the bib, a cloth over the shoulder, coffee on a tray. */
const barista: Gear = (k, f) => {
  f.front(k, 0, 1.2, () => { k.box(-0.036, -0.03, 0, 0.026, 0.022, 0.008, cream); k.box(0.026, -0.018, 0, 0.044, 0.012, 0.006, cream); for (const x of [-0.02, 0.004]) k.box(x - 0.004, 0.032, 0, x + 0.004, 0.056, 0.007, glow()); }); badge(k, f, 1.29, 0.075);
  f.line(k, [[-0.1, 1.24], [-0.105, 1.33], [-0.1, 1.4]], 0.075, 0.014, cream, false, 9); f.line(k, [[-0.1, 1.4], [-0.105, 1.32], [-0.1, 1.2]], 0.075, 0.014, cream, true, 9); f.belt(k, 1.02, 0.02, 0.006, leather);
  tray(k, () => { cup(k, 0.9, 0.7); cup(k, -0.6, -1.0, { c: '#d9a23c' }); k.lathe(-0.9, 1.0, [[0.8, 0.15], [0.9, 0.3], [0, 0.32]], cream, 12); k.ball(-0.9, 0.55, 1.0, 0.55, 0.28, 0.45, { c: '#c8843c' }, 10, 6); }, { c: PAL.wood, hi: 0.3 });
};
/** Waiters and bartenders: a waistcoat, a bow tie, a long white apron, glasses on a silver tray. */
const waiter: Gear = (k, f) => { bow(k, f, { c: '#a3222e' }); waist(k, f, cream); badge(k, f); tray(k, () => { glassOf(k, 0.9, 0.6, { c: '#e0563c', glow: '#4a1408' }); glassOf(k, -0.7, -0.9, { c: '#3ac0c8', glow: '#0a3a40' }); glassOf(k, -0.9, 1.0, { c: '#e8b83a', glow: '#403008' }); }); };
/** Bakers: the tall hat, a red kerchief, loaves on a board, a rolling pin. */
const baker: Gear = (k, f) => {
  f.hat(k, () => { hat(k, [[0.136, 0.06], [0.138, 0.13]], cream); k.loft([[0, 0.03, 0.12], [0, 0.036, 0.2], [0, 0.04, 0.27], [0, 0.044, 0.31]], [[0.136, 0.158], [0.175, 0.19], [0.182, 0.196], [0.12, 0.13]], { ...cream, foot: 0.8 }, { rings: 10, seg: 26, exact: true, cap: [false, true], round: 0.35, fold: (u, v) => 0.009 * Math.sin(u * 2 * Math.PI * 9) * (1 - v * 0.6) }); });
  k.b = B.chest; k.loft([[0, 0.004, 1.385], [0, 0.0, 1.425]], [[0.088, 0.088], [0.074, 0.076]], { c: '#b8322e' }, { rings: 3, seg: 18, cap: [false, false] }); f.front(k, 0, 1.365, () => k.box(-0.02, -0.045, 0.004, 0.02, 0.012, 0.014, { c: '#b8322e', r: 0.006 })); badge(k, f);
  carry(k, () => { k.box(-2.2, 0, -3.1, 2.2, 0.22, 3.1, { c: PAL.woodLight, r: 0.1, hi: 0.3, under: true }); for (const [x, z] of [[-1.0, -1.4], [0.9, -1.0], [-0.3, 1.2]] as const) { k.at([x, 0.75, z], () => { k.ball(0, 0, 0, 0.85, 0.62, 1.5, { c: '#c67c34', hi: 0.3 }, 12, 8); for (const d of [-0.7, 0, 0.7]) k.box(-0.5, 0.5, d - 0.09, 0.5, 0.66, d + 0.09, { c: '#ecc98c' }); }, [0, 0.4 * x, 0]); } });
  inHand(k, () => { k.tube([[-2.6, 0, 0], [2.6, 0, 0]], 0.62, { c: PAL.woodLight, hi: 0.3 }, 10, 0.62, true); for (const s of [-1, 1]) k.tube([[s * 2.6, 0, 0], [s * 3.6, 0, 0]], 0.26, { c: '#b8322e' }, 8, 0.26, true); });
};
/** Food-hall cooks: a red cap and kerchief, steaming bowls on a tray. */
const hall: Gear = (k, f) => {
  const red: Paint = { c: '#c23a34', foot: 0.85 }; f.hat(k, () => { hat(k, [[0.134, 0.066], [0.136, 0.13], [0.12, 0.165], [0.05, 0.175]], red); hat(k, [[0.138, 0.062], [0.14, 0.084]], cream); }); badge(k, f); f.front(k, 0, 1.365, () => k.box(-0.02, -0.05, 0.004, 0.02, 0.012, 0.014, { ...red, r: 0.006 }));
  carry(k, () => { k.box(-2.0, 0, -3.0, 2.0, 0.2, 3.0, { c: '#7a2a2a', r: 0.1, hi: 0.35, under: true }); for (const [z, c] of [[-1.5, '#d8f0ee'], [1.5, '#2c3a56']] as const) k.at([0, 0.2, z], () => { k.lathe(0, 0, [[0.5, 0], [0.6, 0.2], [1.3, 0.95], [1.2, 0.95], [0, 0.7]], { c }, 14); k.lathe(0, 0, [[0, 0.8], [1.15, 0.82]], { c: '#e0a04a' }, 14); for (const x of [-0.3, 0.1]) k.tube([[x, 0.7, 0], [x + 1.3, 1.9, 0.5]], 0.07, { c: PAL.woodDark }, 4); }); });
};
/** Shop clerks: a cap and waistcoat in the shop's red, a scanner in hand. */
const clerk: Gear = (k, f) => {
  f.hat(k, () => { const red = trim(); hat(k, [[0.134, 0.07], [0.135, 0.13], [0.112, 0.18], [0.04, 0.2]], red); k.loft([[0, -0.1, 0.082], [0, -0.17, 0.084], [0, -0.225, 0.07]], [[0.105, 0.008], [0.092, 0.008], [0.056, 0.007]], red, { front: [0, 0, 1], rings: 6, seg: 12, n: 3 }); k.drum([0, -0.118, 0.13], [0, -0.136, 0.13], 0.03, cream, 14); k.drum([0, -0.134, 0.13], [0, -0.141, 0.13], 0.018, glow(), 10); }); badge(k, f); f.front(k, -0.09, 1.24, () => { lay(k, 0.07, 0.06, 0.006, { c: '#f0d060' }); k.box(-0.022, -0.012, 0.004, 0.022, 0.014, 0.009, inky); });
  inHand(k, () => { k.box(-0.45, -1.4, -0.35, 0.45, 0.9, 0.35, { ...inky, r: 0.12, under: true }); k.box(-0.6, 0.7, -0.5, 2.0, 1.7, 0.5, { c: '#e8e2d8', r: 0.14, under: true }); k.box(1.95, 0.85, -0.4, 2.1, 1.55, 0.4, { c: '#ff3b4a', glow: '#ff3b4a' }); });
};
/** The clothes shop: a tape measure round the neck, a chalk-and-pin cushion on the badge side, folded shirts over the arm. */
const tailor: Gear = (k, f) => {
  const tape: Paint = { c: '#f2c84a', foot: 0.9 }; badge(k, f); glasses(k, f, { c: '#8a3f5a', gloss: 0.4 });
  k.b = B.chest; k.loft([[0, 0.004, 1.392], [0, 0.0, 1.42]], [[0.092, 0.092], [0.084, 0.086]], tape, { rings: 3, seg: 18, cap: [false, false] }); both((s) => f.line(k, [[s * 0.075, 1.38], [s * 0.066, 1.24], [s * 0.07, s > 0 ? 1.02 : 1.1]], 0.02, 0.006, tape, false, 14));
  carry(k, () => { let y = 0; for (const [c, w] of [['#3f6f9c', 0], ['#f2ece2', 0.1], ['#d98aa8', -0.08], ['#3f8f86', 0.05]] as const) { k.at([w, y, 0], () => k.box(-1.5, 0, -2.0, 1.5, 0.55, 2.0, { c, r: 0.24, hi: 0.3, under: true })); y += 0.52; } });
};
/** The ticket hall: a peaked cap with a badge, gold on the shoulders, a ticket machine on a strap, a roll of tickets. */
const tickets: Gear = (k, f) => {
  f.sling(k, 1, 0.026, 0.006, leather); badge(k, f); k.b = B.hips; k.box(0.17, -0.13, 0.86, 0.27, 0.03, 1.02, { c: '#c9994e', gloss: 0.6, r: 0.014, hi: 0.4 }); k.box(0.266, -0.1, 0.93, 0.276, 0.0, 0.995, glow()); k.box(0.2, -0.15, 0.89, 0.24, -0.125, 0.94, cream);
  carry(k, () => { k.at([0, 0.9, 0], () => { k.drum([0, 0, -0.5], [0, 0, 0.5], 1.0, { c: '#e8b83a' }, 18); k.drum([0, 0, -0.52], [0, 0, 0.52], 0.4, inky, 12); for (let i = 0; i < 4; i++) k.box(0.92, -0.8 - i * 0.95, -0.45, 1.02, 0.1 - i * 0.95, 0.45, { c: i % 2 ? '#e8b83a' : '#f4d27a' }); }); });
};
/** The arcade: headphones, a headset mike, a lit logo on the shirt, a bucket of tokens. */
const arcade: Gear = (k, f) => {
  f.hat(k, () => cans(k, { c: '#2a2440', gloss: 0.3 }, glow()), B.head, 0.88); f.eyes(k, () => { k.pipe([[0.118, -0.01, -0.02], [0.09, -0.09, -0.07], [0.03, -0.138, -0.074]], 0.0045, inky, 4); k.ball(0.028, -0.14, -0.074, 0.011, 0.011, 0.011, glow(), 8, 6); });
  // A little invader on the chest, drawn in light.
  f.front(k, 0, 1.22, () => { const rows = ['0100010', '0011100', '0110110', '1111111', '1011101', '0100010']; rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '1') k.box((x - 3.5) * 0.017, (2.5 - y) * 0.017, 0, (x - 2.5) * 0.017, (3.5 - y) * 0.017, 0.006, glow()); })); }); badge(k, f, 1.32);
  f.belt(k, 0.99, 0.034, 0.007, inky); f.front(k, -0.12, 0.95, () => lay(k, 0.075, 0.08, 0.036, { c: '#c9994e' })); carry(k, () => { k.lathe(0, 0, [[0, 0], [1.1, 0], [1.5, 2.0], [1.4, 2.0], [0, 1.7]], { c: '#7a3aa8' }, 16); for (const [x, z] of [[0, 0], [0.6, 0.3], [-0.5, 0.5], [0.1, -0.7], [-0.6, -0.3]]) k.drum([x, 1.8, z], [x + 0.1, 2.05, z], 0.42, { c: '#f2c040', gloss: 0.8 }, 10); });
};
/** Librarians: glasses on a chain, an armful of books. */
const books = (k: Sculpt, n: number) => carry(k, () => { const c = ['#8e2436', '#2f5a6a', '#c39248', '#4a5a38', '#5a3a6e']; let y = 0; for (let i = 0; i < n; i++) { const h = 0.55 + (i % 2) * 0.2; k.at([0, y, 0], () => { k.box(-1.35, 0, -1.9, 1.35, h, 1.9, { c: c[i % 5], r: 0.06, hi: 0.35, under: true }); k.box(-1.25, 0.09, -1.8, 1.42, h - 0.09, 1.95, cream); }, [0, 0.12 * Math.sin(i * 5), 0]); y += h; } });
const librarian: Gear = (k, f) => { glasses(k, f, { c: '#7a3a24', gloss: 0.4 }); badge(k, f); both((s) => f.line(k, [[s * 0.085, 1.39], [s * 0.075, 1.3], [s * 0.03, 1.22]], 0.007, 0.004, brass, false, 9)); books(k, 4); };
/** The courthouse: a black robe with white bands, a folder of files with a red seal. */
const court: Gear = (k, f) => { for (const s of [-1, 1]) f.front(k, s * 0.018, 1.33, () => k.box(-0.015, -0.075, 0.002, 0.015, 0.03, 0.01, cream), s * 0.12); k.b = B.chest; k.loft([[0, 0.004, 1.392], [0, 0.0, 1.43]], [[0.08, 0.08], [0.07, 0.072]], cream, { rings: 3, seg: 18, cap: [false, false] }); both((s) => f.line(k, [[s * 0.055, 1.36], [s * 0.05, 1.1], [s * 0.052, 0.8]], 0.02, 0.005, { c: '#a3222e' }, false, 14)); badge(k, f, 1.25, 0.11); carry(k, () => { for (let i = 0; i < 3; i++) k.at([0, i * 0.4, 0], () => { k.box(-1.6, 0, -2.2, 1.6, 0.34, 2.2, { c: ['#c9a27a', '#b98a5c', '#d8b48c'][i], r: 0.05, hi: 0.3, under: true }); }, [0, 0.1 * (i - 1), 0]); k.drum([0, 1.2, 0], [0, 1.32, 0], 0.5, { c: '#c23a34', gloss: 0.5 }, 12); }); };
/** Lecturers: glasses, elbow patches, a pointer with a lit tip, their own book. */
const lecturer: Gear = (k, f) => { glasses(k, f); badge(k, f); both((s) => f.on(k, [s * 0.2, 0.5, 1.055], [0, -1, 0], () => lay(k, 0.06, 0.09, 0.006, leather), { bones: s > 0 ? [B.armL, B.foreL] : [B.armR, B.foreR] })); books(k, 1); inHand(k, () => { k.tube([[0, 0, 0], [7.5, 1.2, 0]], 0.13, { c: PAL.woodDark }, 6, 0.07); k.ball(7.6, 1.22, 0, 0.2, 0.2, 0.2, glow(), 8, 6); }); };
/** The laundromat: an aqua tunic, a basket heaped with washing. */
const laundry: Gear = (k, f) => { badge(k, f); carry(k, () => { k.lathe(0, 0, [[0, -0.6], [1.9, -0.6], [2.5, 1.2], [2.35, 1.2], [1.8, -0.4], [0, -0.4]], { c: '#f0ece4' }, 18); k.lathe(0, 0, [[2.45, 1.05], [2.7, 1.12], [2.7, 1.35], [2.4, 1.35]], { c: '#38a8b8' }, 18); for (const [x, y, z, c] of [[-0.7, 1.1, -0.6, '#e8e2f0'], [0.8, 1.2, 0.3, '#e0705a'], [-0.3, 1.4, 0.9, '#5a86c0'], [0.3, 1.5, -0.9, '#f0c860']] as const) k.ball(x, y, z, 1.1, 0.6, 0.95, { c }, 10, 6); }); };
/** Shelter and soup-kitchen volunteers: a loud vest with a lit heart, rubber gloves at the belt, a pot and a ladle. */
const helper: Gear = (k, f) => {
  f.front(k, 0, 1.24, () => { for (const s of [-1, 1]) k.at([s * 0.017, 0.012, 0], () => k.drum([0, 0, -0.004], [0, 0, 0.01], 0.024, glow(), 14)); k.at([0, -0.006, 0], () => k.box(-0.026, -0.026, -0.004, 0.026, 0.026, 0.0095, glow()), [0, 0, Math.PI / 4]); }); badge(k, f, 1.32, 0.1);
  carry(k, () => { k.lathe(0, 0, [[0, -0.4], [1.7, -0.4], [1.75, 1.6], [1.6, 1.6], [0, 1.2]], steel, 18); k.lathe(0, 0, [[0, 1.32], [1.62, 1.34]], { c: '#d8863a' }, 18); for (const s of [-1, 1]) k.bend([[0, 1.1, s * 1.7], [0, 1.2, s * 2.3], [0, 0.6, s * 2.3], [0, 0.5, s * 1.7]], 0.14, rubber, 6, 5); }); inHand(k, () => { k.tube([[0, 2.6, 0], [0, -3.4, 0]], 0.13, steel, 6); k.lathe(0, 0, [[0.2, -3.9], [0.75, -3.6], [0.85, -3.0], [0.75, -3.05]], steel, 12); });
};

/** Couriers: a name tag, a scanner on the belt, a taped parcel with a label on the arm. */
const courier: Gear = (k, f) => {
  badge(k, f); f.belt(k, 0.99, 0.03, 0.007, inky); k.b = B.hips; k.box(0.17, -0.06, 0.88, 0.22, 0.02, 1.0, { ...inky, r: 0.01, hi: 0.3 }); k.box(0.216, -0.045, 0.94, 0.224, 0.005, 0.985, glow());
  carry(k, () => { k.box(-1.7, -0.2, -2.3, 1.7, 2.6, 2.3, { c: '#c79a62', r: 0.12, hi: 0.3, under: true }); k.box(-1.74, -0.22, -0.35, 1.74, 2.64, 0.35, { c: '#e6cfa0', r: 0.05 }); k.box(1.68, 1.0, 0.7, 1.75, 2.0, 1.9, cream); });
};

export const STAFF = {
  driver: pair('capF', 'capM', { gear: courier, top: ['#7a5230', 0.95], legs: ['#4a3220', 0.95], trim: ['#5c3d24', 0.95], glow: '#ffd24a', carry: true }),
  barista: pair('apronF', 'apronM', { gear: barista, trim: ['#2f7a56', 0.95], top: ['#e8dcc8', 0.9], legs: ['#33302e', 0.9], glow: '#ffd27a', carry: true }),
  waiter: pair('waiterF', 'waiterM', { gear: waiter, top: ['#2a2430', 0.9], trim: ['#f2ece2', 0.95], legs: ['#242028', 0.9], glow: '#ffd27a', carry: true }),
  baker: pair('chefF', 'chefM', { gear: baker, top: ['#f4f0e8', 0.5], glow: '#ffd27a', carry: true, tuck: 0.05 }),
  foodhall: pair('chefF', 'chefM', { gear: hall, top: ['#3a3f52', 0.9], glow: '#ffb23a', carry: true, tuck: 0.06 }),
  clerk: pair('clerkF', 'clerkM', { gear: clerk, trim: ['#c8322e', 0.95], top: ['#ece4d8', 0.9], legs: ['#2f3648', 0.9], glow: '#ffe08a', tuck: 0.07 }),
  tickets: pair('capF', 'capM', { gear: tickets, top: ['#28477e', 0.95], legs: ['#1f2a44', 0.9], trim: ['#28477e', 0.9], glow: '#ffd24a', carry: true }),
  boutique: pair('suitF', 'waiterM', { gear: tailor, top: ['#8a3f5a', 0.9], legs: ['#2f2a3a', 0.9], glow: '#ffb0d0', carry: true }),
  arcade: pair('longF', 'arcadeM', { gear: arcade, top: ['#4a2a86', 0.95], legs: ['#2a2638', 0.8], glow: '#7dff6a', carry: true }),
  librarian: pair('cardiganF', 'argyleM', { gear: librarian, glow: '#ffd27a', carry: true }, { f: { top: ['#7a8a5a', 0.9] }, m: { hair: '#4a382e' } }),
  court: pair('robeF', 'robeM', { gear: court, top: ['#26222e', 0.97], legs: ['#26222e', 0.9], glow: '#ffd27a', carry: true }),
  lecturer: pair('suitF', 'tweed', { gear: lecturer, glow: '#ff5a4a', carry: true }, { f: { top: ['#8a6a4a', 0.9] }, m: { hair: '#8d8984' } }),
  laundry: pair('tunicF', 'tunicM', { gear: laundry, top: ['#4ab8c0', 0.95], legs: ['#eef0f0', 0.9], glow: '#e8ffff', carry: true }),
  helper: pair('vestF', 'vestM', { gear: helper, trim: ['#e87a2a', 0.9], top: ['#4a6a52', 0.9], glow: '#ff5a7a', carry: true }),
} as const satisfies Record<string, Pair>;
/** Which uniform goes with a room (places.ts) or, for whoever serves outside, a job (`Appearance.work`). */
const WORK: Record<string, keyof typeof STAFF> = {
  cafe: 'barista', cafeIn: 'barista', coffeeKiosk: 'barista', server: 'waiter', lobbyBar: 'waiter', club: 'waiter', bakery: 'baker', foodHall: 'foodhall', shop: 'clerk', cornerShop: 'clerk', kiosk: 'clerk', ticketHall: 'tickets', arcade: 'arcade', boutique: 'boutique',
  courier: 'driver', library: 'librarian', courthouse: 'court', lectureHall: 'lecturer', laundromat: 'laundry', shelter: 'helper', soupKitchen: 'helper',
};
export const uniform = (work: string): keyof typeof STAFF => WORK[work] ?? 'clerk';
