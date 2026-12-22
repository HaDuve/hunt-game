// The rest of the crowd, and what tells one citizen from the next at street size: a cook's apron, a monk's robe, a brawler's
// shoulders, and hats, canes, guitars and cameras. Same body and units as people.ts. Every model carries its extras on three spare
// bones (two hats and a prop), folded to nothing on the people who don't wear them, so twelve roles cost six draw calls.
import { Clay, type Paint, type V3 } from './clay';
import { B, JOINT, SLOT, arms, boots, citizenMesh, comb, face, hair, held, jacketMesh, lock, lower, pair, shoe, skirtMesh, skin, top, trim } from './people';
import { PAL } from './look';

const W = '#ffffff';
/** A short, neat head of hair that fits under a hat. */
function crop(k: Clay, full = 1) {
  k.b = B.head; k.ball(-0.55, 22.5, 0, 3.12, 2.75 * full, 3.24, hair(), 18, 11); k.ball(-1.5, 20.8, 0, 1.95, 1.9, 2.8, hair({ c: '#dcd4d0' }), 10, 6);
  for (const s of [-1, 1]) lock(k, [[0.9, 23.4, s * 2.75], [1.1, 22.2, s * 3.02], [0.75, 21.2, s * 2.95]], 0.55, 0.25);
}
/** A hat's brim and crown in one turned piece, sitting on the hair, tipped a touch back. */
const hat = (k: Clay, b: number, prof: [number, number][], o: Paint, tip = 0.08) => { k.b = b; k.at([-0.25, 23.6, 0], () => k.lathe(0, 0, prof, o, 24), [0, 0, tip]); };

/** Office workers, press and fixers: the long coat. A wide-brimmed hat, a beret, a camera on a strap. */
function coat(): Clay {
  const k = citizenMesh();
  hat(k, B.hatA, [[5.2, -0.35], [5.3, -0.1], [5.1, 0.1], [3.55, 0.12], [3.45, 0.5], [3.2, 2.3], [2.7, 3.0], [1.4, 3.1], [0, 3.05]], trim({ c: '#e8e0e0', foot: 0.8, hi: 0.2, under: true })); k.at([-0.25, 23.6, 0], () => k.lathe(0, 0, [[3.56, 0.14], [3.6, 0.25], [3.52, 0.85], [3.4, 0.9]], { c: PAL.plum }, 24), [0, 0, 0.08]);
  k.b = B.hatB; k.at([-0.9, 24.3, 0.5], () => { k.ball(0, 0.35, 0, 3.7, 1.15, 3.7, trim({ foot: 0.8 }), 16, 7); k.tube([[0, 1.3, 0], [-0.1, 2.0, 0.1]], 0.2, trim(), 5); }, [0.22, 0, 0.16]);
  k.b = B.prop; k.box(2.75, 11.2, -1.35, 4.0, 13.0, 1.35, { c: PAL.ink, r: 0.25, hi: 0.4 }); k.at([4.0, 12.05, 0], () => { k.lathe(0, 0, [[0.75, -0.1], [0.8, 0.8], [0.62, 0.95]], { c: PAL.plumMid, gloss: 0.5 }, 12); k.lathe(0, 0, [[0.6, 0.85], [0, 0.95]], { c: '#8fd0e8', gloss: 1, foot: 1 }, 10); }, [0, 0, -Math.PI / 2]); k.box(3.0, 13.0, -0.5, 3.8, 13.5, 0.5, { c: PAL.cream, r: 0.1 }); for (const s of [-1, 1]) k.bend([[3.0, 12.8, s * 1.3], [2.9, 15, s * 1.9], [0.6, 17.2, s * 1.9]], 0.18, { c: PAL.woodDark }, 6, 5);
  return k;
}
/** Couriers and buskers: the puffer jacket and cap. A guitar across the back. */
function puffer(): Clay {
  const k = jacketMesh();
  k.b = B.prop; k.at([-5.4, 12.5, 0], () => { for (const [y, r] of [[-1.6, 2.7], [1.4, 2.0]]) k.at([0, y, 0], () => k.lathe(0, 0, [[r * 0.94, -0.75], [r, -0.55], [r, 0.55], [r * 0.94, 0.75], [0, 0.78]], { c: PAL.wood, hi: 0.3, under: true }, 18), [0, 0, Math.PI / 2]); k.at([-0.8, -0.3, 0], () => k.lathe(0, 0, [[0.9, 0], [0, 0.05]], { c: PAL.ink }, 12), [0, 0, Math.PI / 2]); k.box(-0.65, 2.8, -0.45, 0.15, 9.2, 0.45, { c: PAL.woodDark, r: 0.12 }); k.box(-0.7, 9.0, -0.75, 0.2, 10.9, 0.75, { c: PAL.woodLight, r: 0.2 }); for (const z of [-0.25, 0, 0.25]) k.box(-0.86, -3, z - 0.03, -0.82, 9.2, z + 0.03, { c: PAL.cream, r: 0.005 }); }, [0.5, 0, 0]);
  return k;
}
/** Knitwear and a full skirt: a straw sun hat or a knitted bobble hat. */
function knit(): Clay {
  const k = skirtMesh();
  hat(k, B.hatA, [[6.0, -0.9], [6.05, -0.7], [3.7, 0.25], [3.5, 0.6], [3.1, 2.0], [1.8, 2.8], [0, 2.95]], { c: '#e6c07c', foot: 0.85, hi: 0.2, under: true }); k.at([-0.25, 23.6, 0], () => k.lathe(0, 0, [[3.72, 0.3], [3.76, 0.45], [3.6, 1.0], [3.5, 1.05]], trim(), 24), [0, 0, 0.08]);
  hat(k, B.hatB, [[3.6, -0.6], [3.85, -0.4], [3.85, 0.7], [3.55, 0.85], [3.35, 1.9], [2.3, 3.0], [0, 3.35]], trim({ foot: 0.8 })); k.ball(-0.5, 27.6, 0, 1.15, 1.1, 1.15, { c: PAL.cream, foot: 0.8 }, 8, 6);
  return k;
}
/** Cooks, medics and ripperdocs: rolled sleeves and a bib apron with things in its pocket. A folded paper cap; loupes on the brow. */
function apron(): Clay {
  const k = new Clay(), bib: Partial<Paint> = { c: '#f6efe6' };
  lower(k, 0.98); shoe(k, { c: PAL.cream }, boots({ c: '#e8d8d0' }), boots(), 1.02);
  k.b = B.hips; k.lathe(0.12, 0, [[2.75, 5.4], [2.85, 5.6], [2.6, 8.2], [2.25, 10.2]], trim(bib), 16, 1.2);
  k.b = B.chest;
  k.lathe(0, 0, [[2.25, 9.4], [2.5, 9.8], [2.6, 11.4], [2.55, 13.9], [2.25, 15.6], [1.45, 16.9], [0, 17.2]], top(), 16, 1.22);
  k.at([2.35, 0, 0], () => { k.box(-0.35, 9.8, -1.95, 0.55, 14.9, 1.95, trim({ ...bib, r: 0.3 })); k.box(0.3, 10.2, -1.35, 0.8, 11.9, 1.35, trim({ c: '#dcd2c8', r: 0.2, hi: 0.3 })); for (const [z, h, c] of [[-0.8, 1.5, PAL.steelLight], [0.1, 1.9, PAL.clay], [0.8, 1.3, PAL.tealLight]] as const) k.tube([[0.6, 11.4, z], [0.65, 11.6 + h, z]], 0.17, { c }, 5, 0.17, true); });
  k.lathe(0, 0, [[2.62, 9.6], [2.78, 9.75], [2.76, 10.3], [2.6, 10.4]], trim({ c: '#cfc4ba' }), 16, 1.22);
  for (const s of [-1, 1]) { k.bend([[2.7, 14.7, s * 1.5], [1.7, 16.6, s * 1.75], [-0.6, 17.1, s * 1.6], [-2.4, 15.2, s * 0.6]], 0.3, trim(bib), 8, 5); k.ball(0, 15.35, s * 2.55, 1.45, 1.25, 1.2, top({ foot: 0.95 }), 10, 7); k.bend([[-2.6, 10.1, 0], [-3.2, 9.4, s * 0.8], [-3.0, 8.0, s * 1.2]], 0.24, trim(bib), 5, 5); }
  k.lathe(0.1, 0, [[1.5, 16.2], [1.85, 16.7], [1.7, 17.4], [1.4, 17.5]], top({ c: '#e0d8d8', hi: 0.3 }), 12, 1.1);
  // Sleeves rolled to the elbow over bare forearms.
  arms(k, { r: 1.15, cuff: skin() });
  pair(k, B.foreL, B.foreR, (s) => { const z = s * JOINT.shZ; k.lathe(0, z, [[1.2, 11.4], [1.42, 11.6], [1.42, 12.3], [1.2, 12.5]], top({ c: '#dcd4d4', hi: 0.3 }), 10); });
  face(k, { iris: '#4a3a24', brow: 0.18 }); crop(k); k.ball(-2.9, 21.8, 0, 1.25, 1.15, 1.3, hair({ c: '#fff0e4' }), 9, 6);
  k.b = B.hatA; k.at([-0.3, 23.9, 0], () => { k.lathe(0, 0, [[3.45, -0.5], [3.6, 0.5], [3.4, 0.55]], { c: PAL.cream, foot: 0.9 }, 20); k.ball(0, 1.6, 0, 3.7, 1.9, 3.6, { c: '#fff4e2', foot: 0.8 }, 14, 8); for (let i = 0; i < 7; i++) { const a = i * 0.9; k.ball(Math.cos(a) * 2.0, 2.4, Math.sin(a) * 2.0, 1.45, 1.1, 1.45, { c: '#fff4e2', foot: 0.85 }, 7, 5); } }, [0, 0, 0.12]);
  k.b = B.hatB; k.at([0, 23.7, 0], () => { k.lathe(0, 0, [[3.42, -0.25], [3.5, -0.1], [3.5, 0.35], [3.42, 0.5]], { c: PAL.plum }, 18); for (const s of [-1, 1]) k.at([3.2, 0.35, s * 1.15], () => { k.lathe(0, 0, [[0.95, -0.2], [1, 0.75], [0.8, 0.85]], { c: PAL.steelLight, gloss: 0.8 }, 12); k.lathe(0, 0, [[0.8, 0.7], [0, 0.8]], { c: W, slot: SLOT.glow, glow: '#a0a0a0', foot: 1 }, 10); }, [0, 0, -1.2]); });
  held(k); return comb(k);
}
/** Nobles and cyber monks: a robe to the ankle under a short cape. A tall hat and cane, or a hood and a string of lit beads. */
function robe(): Clay {
  const k = new Clay();
  lower(k, 0.8, false); shoe(k, { c: PAL.woodDark }, boots(), boots({ c: '#d8d0d0' }), 0.95);
  k.b = B.hips; k.lathe(0, 0, [[3.3, 1.7], [3.45, 1.9], [3.3, 3.2], [2.7, 7.0], [2.2, 10.2]], top({ foot: 0.66 }), 18, 1.12); k.lathe(0, 0, [[3.4, 1.9], [3.52, 2.05], [3.42, 2.8], [3.32, 2.9]], trim(), 18, 1.12);
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.25; k.bend([[Math.cos(a) * 3.2, 2.8, Math.sin(a) * 3.6], [Math.cos(a) * 2.75, 6, Math.sin(a) * 3.1], [Math.cos(a) * 2.15, 9.6, Math.sin(a) * 2.4]], 0.32, top({ c: '#e0d8d4' }), 5, 5, 0.12); }
  k.b = B.chest; k.lathe(0, 0, [[2.25, 9.4], [2.4, 11.4], [2.4, 13.9], [2.1, 15.6], [1.4, 16.8], [0, 17.1]], top(), 16, 1.2); k.lathe(0, 0, [[2.42, 9.5], [2.62, 9.7], [2.62, 10.5], [2.42, 10.7]], trim({ c: '#e8d8c8' }), 16, 1.18);
  k.box(2.0, 9.0, -0.7, 2.75, 16.2, 0.7, trim({ r: 0.3 })); for (const y of [11.8, 13.2, 14.6]) k.ball(2.8, y, 0, 0.26, 0.3, 0.3, { c: PAL.amber, gloss: 0.8 }, 7, 5);
  // The cape: over the shoulders, open in front, longer behind.
  const n = 14, P = (i: number, r: number, y: number): V3 => { const a = 0.62 + (i / n) * (Math.PI * 2 - 1.24), long = 0.5 - 0.5 * Math.cos(a); return [Math.cos(a) * r, y - long * (15.6 - y) * 0.55, Math.sin(a) * r * 1.28]; };
  for (let i = 0; i < n; i++) for (const [r0, y0, r1, y1] of [[3.55, 10.6, 3.25, 13.4], [3.25, 13.4, 2.55, 15.9], [2.55, 15.9, 1.5, 17.2]]) k.panel(P(i, r0, y0), P(i + 1, r0, y0), P(i + 1, r1, y1), P(i, r1, y1), trim({ c: i % 2 ? '#ffffff' : '#ece4e4', under: true }));
  k.bend([[2.2, 16.9, -0.9], [1.3, 17.3, 1.9], [-1.4, 17.6, 2.1], [-2.4, 17.7, 0], [-1.4, 17.6, -2.1], [1.3, 17.3, -1.9], [2.2, 16.9, 0.9]], 0.6, trim({ c: '#f4ecec', foot: 1 }), 14, 7, 0.6, true); k.ball(2.6, 16.6, 0, 0.42, 0.42, 0.42, { c: W, slot: SLOT.glow, glow: W, foot: 1 }, 8, 6);
  arms(k, { r: 1.3, cuff: trim() }); face(k, { iris: '#4a3020', brow: -0.05 }); crop(k, 0.98);
  hat(k, B.hatA, [[4.6, -0.3], [4.7, -0.1], [4.5, 0.12], [3.45, 0.15], [3.35, 0.5], [3.3, 4.2], [3.5, 4.5], [3.2, 4.7], [0, 4.75]], { c: PAL.plumMid, foot: 0.8, hi: 0.25, under: true }, 0.05); k.at([-0.25, 23.6, 0], () => k.lathe(0, 0, [[3.46, 0.2], [3.5, 0.3], [3.46, 1.2], [3.36, 1.25]], { c: PAL.amber }, 24), [0, 0, 0.05]);
  k.b = B.hatB; k.ball(-0.75, 22.2, 0, 3.75, 3.95, 3.8, trim({ foot: 0.7 }), 18, 12); k.bend([[2.0, 25.2, 0], [2.5, 24.0, 2.6], [2.0, 21.0, 3.3], [1.2, 18.8, 2.5]], 0.55, trim({ c: '#e4dcdc' }), 8, 6); k.bend([[2.0, 25.2, 0], [2.5, 24.0, -2.6], [2.0, 21.0, -3.3], [1.2, 18.8, -2.5]], 0.55, trim({ c: '#e4dcdc' }), 8, 6); k.ball(-3.9, 23.6, 0, 1.4, 1.1, 1.1, trim({ c: '#e4dcdc' }), 8, 6);
  k.b = B.prop; k.tube([[0, -9.1, 0], [0, 0.8, 0]], 0.26, { c: PAL.woodDark }, 6); k.ball(0, 1.05, 0, 0.62, 0.55, 0.62, { c: PAL.amber, gloss: 1 }, 9, 6); k.lathe(0, 0, [[0.32, -9.2], [0.32, -8.4]], { c: PAL.steelLight }, 7);
  held(k); return comb(k);
}
/** Welders and brawlers: a barrel chest in a vest, big arms, a tool belt. A welding mask pushed up; a headband. */
function brawn(): Clay {
  const k = new Clay();
  lower(k, 1.14); shoe(k, { c: '#1a1526' }, boots(), boots({ c: '#d0c4bc' }), 1.18);
  pair(k, B.shinL, B.shinR, (s) => k.ball(0.9, 4.8, s * JOINT.legZ, 0.75, 1.05, 1.05, trim({ c: '#d8d0c8' }), 8, 6));
  k.b = B.hips; k.lathe(0, 0, [[2.75, 9.1], [3.0, 9.3], [3.0, 10.2], [2.75, 10.4]], { c: PAL.woodDark, hi: 0.3 }, 14, 1.2); k.box(2.6, 9.2, -0.7, 3.3, 10.4, 0.7, { c: PAL.amber, r: 0.15, gloss: 0.6 }); for (const s of [-1, 1]) k.box(-0.8, 7.6, s * 3.4 - 0.55, 1.2, 9.8, s * 3.4 + 0.55, { c: PAL.wood, r: 0.25, hi: 0.3 }); k.tube([[0.2, 9.4, 3.5], [0.2, 11.0, 3.6]], 0.22, { c: PAL.clay }, 5, 0.22, true);
  k.b = B.chest; k.lathe(0, 0, [[2.5, 9.6], [2.75, 10.4], [3.1, 13.4], [3.0, 15.4], [1.9, 16.9], [0, 17.3]], top(), 16, 1.26);
  k.box(2.0, 10.4, -0.95, 3.2, 16.0, 0.95, { c: PAL.cream, r: 0.5, foot: 0.8 }); for (const s of [-1, 1]) { k.bend([[3.05, 10.4, s * 1.05], [3.3, 13.2, s * 1.15], [2.5, 16.2, s * 1.6]], 0.3, trim(), 6, 5); k.ball(0, 15.5, s * 3.05, 1.75, 1.5, 1.5, skin({ foot: 0.9 }), 11, 8); k.box(2.55, 13.0, s * 2.1 - 0.7, 3.2, 14.2, s * 2.1 + 0.7, top({ c: '#d8d0d0', r: 0.2, hi: 0.35 })); }
  arms(k, { r: 1.5, sleeve: skin({ foot: 0.92 }), cuff: trim(), glove: { c: PAL.woodDark, foot: 0.85 } });
  face(k, { iris: '#3f5a34', brow: -0.22 }); k.b = B.head; k.tube([[-0.2, 17.0, 0], [0, 19.2, 0]], 1.7, skin({ c: '#d8d0cc' }), 10);
  // A flat top, sideburns and a short beard along the jaw.
  crop(k, 0.94); k.box(-2.9, 23.8, -2.4, 2.2, 25.9, 2.4, hair({ r: 0.7, hi: 0.2 })); k.bend([[0.9, 21.0, 2.75], [1.9, 19.0, 2.0], [2.75, 18.55, 0], [1.9, 19.0, -2.0], [0.9, 21.0, -2.75]], 0.78, hair({ c: '#e0d8d4' }), 12, 6, 0.78, true);
  k.b = B.hatA; k.lathe(-0.1, 0, [[3.5, 23.0], [3.62, 23.15], [3.6, 23.9], [3.45, 24.0]], { c: PAL.plum }, 18); k.at([1.4, 25.6, 0], () => { k.box(-1.1, -0.7, -2.6, 1.6, 2.9, 2.6, { c: PAL.steel, r: 0.8, hi: 0.35, under: true }); k.box(1.35, 0.6, -1.7, 1.75, 2.0, 1.7, { c: W, slot: SLOT.glow, glow: '#8a8a8a', r: 0.12, foot: 1 }); }, [0, 0, 0.75]);
  k.b = B.hatB; k.lathe(-0.1, 0, [[3.4, 22.7], [3.52, 22.85], [3.5, 23.6], [3.35, 23.7]], trim(), 18); for (const z of [-0.3, 0.5]) k.bend([[-3.4, 23.1, z], [-4.4, 22.3, z * 1.6], [-4.8, 20.8, z * 2.4]], 0.32, trim({ c: '#e8e0e0' }), 5, 5, 0.12);
  k.b = B.prop; k.at([0, 0, 0], () => { k.tube([[-2.6, 0, 0], [2.6, 0, 0]], 0.36, { c: PAL.steelLight, gloss: 0.6 }, 7); for (const s of [-1, 1]) k.box(2.4, -0.9 * s - 0.35, -0.35, 4.1, -0.9 * s + 0.35, 0.35, { c: PAL.steelLight, r: 0.12, gloss: 0.6, under: true }); });
  held(k); return comb(k);
}
export const CROWD = { citizen: coat, jacket: puffer, skirt: knit, apron, robe, brawn } as const;
export type Citizenry = keyof typeof CROWD;
/** How each role of cast.ts dresses: the bodies it comes in, and which extras. Uncast people take any of the first three. */
type Dress = { kind: Citizenry; hat?: 'hatA' | 'hatB'; prop?: 'chest' | 'cane' | 'tool' };
const WEAR: Record<string, readonly Dress[]> = {
  office: [{ kind: 'citizen' }, { kind: 'skirt' }, { kind: 'citizen', hat: 'hatB' }], courier: [{ kind: 'jacket' }], medic: [{ kind: 'apron' }, { kind: 'apron', hat: 'hatB' }],
  cook: [{ kind: 'apron', hat: 'hatA' }], ripper: [{ kind: 'apron', hat: 'hatB' }], welder: [{ kind: 'brawn', hat: 'hatA', prop: 'tool' }],
  press: [{ kind: 'citizen', hat: 'hatB', prop: 'chest' }, { kind: 'citizen', prop: 'chest' }], fixer: [{ kind: 'citizen', hat: 'hatA' }], noble: [{ kind: 'robe', hat: 'hatA', prop: 'cane' }, { kind: 'skirt', hat: 'hatA' }],
  busker: [{ kind: 'jacket', prop: 'chest' }, { kind: 'skirt', hat: 'hatB' }], monk: [{ kind: 'robe', hat: 'hatB' }], brawler: [{ kind: 'brawn', hat: 'hatB' }, { kind: 'brawn' }],
};
const PLAIN: readonly Dress[] = [{ kind: 'citizen' }, { kind: 'jacket' }, { kind: 'skirt' }];
export const dressOf = (role: string | undefined, seed: number): Dress => { const l = (role && WEAR[role]) || PLAIN; return l[Math.floor(seed * 91.7) % l.length]; };
