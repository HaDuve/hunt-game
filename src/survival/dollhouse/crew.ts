// The other six hackers. Each keeps the props cast.ts gives them (the moodboards), rebuilt on the dollhouse body of people.ts so the
// crew looks like one family: a big readable shape on the head, one lit thing on the back or in the hand, their own coat.
import { Clay, type Paint, type V3 } from './clay';
import { B, JOINT, arms, boots, comb, face, glow, hackerMesh, hair, held, legs, lit, lock, lower, pair, shoe, top, trim } from './people';
import { PAL } from './look';
import type { Hacker } from '../cast';

const dark: Paint = { c: PAL.plumMid, foot: 0.8, r: 0.25, hi: 0.35 }, ink: Paint = { c: PAL.ink, foot: 0.85, r: 0.2, hi: 0.35 }, steel: Paint = { c: PAL.steelLight, foot: 0.85, r: 0.15, gloss: 0.6 };
const seam = (o: Partial<Paint> = {}): Paint => trim({ glow: '#8c8c8c', foot: 1, ...o });
/** Round caps of hair under everything else. */
const cap = (k: Clay, c = W) => { k.b = B.head; k.ball(-0.7, 22.65, 0, 3.08, 2.85, 3.25, hair({ c }), 18, 11); k.ball(-1.55, 20.9, 0, 1.95, 1.95, 2.8, hair({ c: '#dcd4d0' }), 11, 7); };
const W = '#ffffff';
/** A jacket: `long` puts its hem that far down the thigh. */
function jacket(k: Clay, o: { long?: number; w?: number; collar?: 'high' | 'fur' | 'none' } = {}) {
  const w = o.w ?? 1, y0 = 9.5 - (o.long ?? 0); k.b = B.chest;
  k.lathe(0, 0, [[(2.4 + (o.long ?? 0) * 0.16) * w, y0], [(2.8 + (o.long ?? 0) * 0.12) * w, y0 + 0.35], [2.8 * w, 11.2], [2.75 * w, 13.6], [2.5 * w, 15.6], [1.7, 16.9], [0, 17.2]], top(), 16, 1.22);
  k.lathe(0, 0, [[(2.5 + (o.long ?? 0) * 0.16) * w, y0 - 0.25], [(2.9 + (o.long ?? 0) * 0.14) * w, y0], [(2.92 + (o.long ?? 0) * 0.12) * w, y0 + 0.8], [2.7 * w, y0 + 1.0]], top({ c: '#b4acc0', hi: 0.25 }), 16, 1.22);
  for (const s of [-1, 1]) k.ball(0, 15.5, s * 2.7 * w, 1.6, 1.35, 1.35, top({ foot: 0.95 }), 10, 7);
  if (o.collar === 'high') { k.lathe(-0.25, 0, [[2.3, 15.9], [2.7, 17.0], [2.8, 18.1], [2.5, 18.3]], top({ c: '#e4dcf0', hi: 0.3 }), 14, 1.1); k.lathe(-0.25, 0, [[2.45, 18.15], [2.25, 18.35], [1.9, 17.2]], seam(), 14, 1.1); }
}
const shirt = (k: Clay, c: string, y0 = 9.8) => k.box(1.85, y0, -1.05, 2.97, 16.4, 1.05, { c, r: 0.35, foot: 0.85, hi: 0 });
/** A slab of screen with a lit face, held flat before the chest by the left forearm. */
function deck(k: Clay, keys: boolean) {
  k.b = B.foreL; k.at([1.6, 9.6, -JOINT.shZ + 1.4], () => {
    k.box(-1.3, -0.3, -1.9, 1.5, 0.2, 2.5, { ...ink, under: true });
    if (keys) for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) k.box(-1.0 + r * 0.75, 0.18, -1.55 + i * 0.78, -0.45 + r * 0.75, 0.42, -0.95 + i * 0.78, (r + i) % 4 ? { c: PAL.cream, r: 0.1, hi: 0.2 } : glow({ r: 0.1 }));
    else { k.box(-1.1, 0.18, -1.7, 1.3, 0.3, 2.3, glow({ r: 0.1 })); }
  }, [0, 0.3, 0.12]);
}
/** Tinker: a yellow overall, an orange beanie with goggles on it, and a rig of antennas with a dish. */
function tinker(): Clay {
  const k = new Clay();
  lower(k, 1.1); shoe(k, { c: PAL.cream }, boots(), boots({ c: '#e0d0c8' }), 1.1); pair(k, B.shinL, B.shinR, (s) => k.box(0.55, 4.0, s * JOINT.legZ - 0.95, 1.65, 5.7, s * JOINT.legZ + 0.95, trim({ r: 0.35, hi: 0.3 })));
  jacket(k); k.box(2.1, 10.3, -1.9, 3.1, 14.6, 1.9, trim({ r: 0.35, hi: 0.25 })); k.box(2.95, 11.0, -1.2, 3.35, 12.6, 1.2, trim({ c: '#c8d8d4', r: 0.2 })); for (const [z, c] of [[-0.7, PAL.clay], [0, PAL.steelLight], [0.7, PAL.amber]] as const) k.tube([[3.15, 12.2, z], [3.2, 13.7, z]], 0.2, { c }, 5, 0.2, true);
  for (const s of [-1, 1]) k.bend([[2.9, 14.4, s * 1.5], [1.7, 16.7, s * 1.8], [-1.0, 17.0, s * 1.7], [-2.6, 14.6, s * 1.2]], 0.36, trim({ c: '#e0ece8' }), 8, 5);
  k.box(-4.9, 10.2, -2.2, -2.3, 15.6, 2.2, dark); k.box(-5.2, 11.0, -1.4, -4.8, 12.8, 1.4, glow()); k.tube([[-3.6, 15.4, 1.5], [-3.9, 21.6, 1.9]], 0.18, steel, 5, 0.12); k.ball(-3.9, 21.7, 1.9, 0.4, 0.4, 0.4, lit(PAL.magenta), 6, 5); k.tube([[-3.8, 15.4, 0.3], [-4.3, 18.9, 0.5]], 0.15, steel, 5, 0.1); k.ball(-4.3, 19.0, 0.5, 0.33, 0.33, 0.33, glow(), 6, 4);
  k.tube([[-3.7, 15.4, -1.5], [-4.0, 18.2, -2.1]], 0.2, steel, 5); k.at([-4.0, 18.6, -2.2], () => { k.lathe(0, 0, [[0.2, -0.2], [1.3, 0.35], [1.75, 0.9], [1.2, 0.5], [0, 0.15]], { c: PAL.cream, under: true, foot: 0.9 }, 14); k.tube([[0, 0.1, 0], [0, 1.2, 0]], 0.09, steel, 4); k.ball(0, 1.25, 0, 0.24, 0.24, 0.24, glow(), 6, 4); }, [-0.5, 0, -0.7]);
  arms(k, { r: 1.36, cuff: trim(), glove: { c: PAL.woodDark, foot: 0.9 } }); deck(k, true);
  face(k, { iris: '#5a7a3a', brow: 0.35 }); cap(k); lock(k, [[2.3, 23.9, -1.9], [2.9, 23.3, -0.8], [3.0, 22.9, 0.5]], 0.62, 0.25); for (const s of [-1, 1]) lock(k, [[0.8, 22.9, s * 2.95], [1.1, 21.7, s * 3.2], [0.7, 20.5, s * 3.1]], 0.7, 0.3);
  // The beanie takes the hair's orange.
  k.at([-0.25, 23.4, 0], () => { k.lathe(0, 0, [[3.5, -0.3], [3.75, -0.1], [3.75, 1.0], [3.45, 1.15], [3.3, 2.1], [2.3, 3.4], [0, 3.8]], { c: '#e0682a', foot: 0.75 }, 22); k.lathe(0, 0, [[3.62, -0.35], [3.85, -0.15], [3.85, 0.95], [3.6, 1.1]], { c: '#f08a4a', foot: 0.85 }, 22); }, [0, 0, 0.1]);
  k.at([0, 24.5, 0], () => { k.lathe(0, 0, [[3.72, -0.3], [3.8, 0], [3.72, 0.3]], { c: PAL.woodDark }, 18); for (const s of [-1, 1]) k.at([3.3, 0.3, s * 1.25], () => { k.lathe(0, 0, [[1.1, -0.3], [1.2, 0.6], [0.95, 0.75]], steel, 14); k.lathe(0, 0, [[0.95, 0.55], [0, 0.7]], glow(), 12); }, [0, 0, -1.15]); }, [0, 0, 0.1]);
  held(k); return comb(k);
}
/** Oracle: beaded dreadlocks, an eyepiece, a long dark coat with lit seams, a chrome arm and an open laptop. */
function oracle(): Clay {
  const k = new Clay();
  lower(k, 0.96); shoe(k, { c: PAL.steelLight }, boots(), boots({ c: '#d0c8d8' }), 1.04);
  jacket(k, { long: 3.6, collar: 'high' }); shirt(k, '#8a5a9c', 8.5); for (const s of [-1, 1]) { k.bend([[3.05, 6.4, s * 1.25], [2.95, 10.5, s * 1.2], [2.95, 13, s * 1.25], [2.4, 16, s * 1.5]], 0.2, seam(), 8, 5); k.bend([[-0.2, 6.6, s * 3.85], [0, 11, s * 3.5], [0, 14.2, s * 3.45]], 0.16, seam(), 6, 5); }
  arms(k, { r: 1.26, cuff: seam() }); k.b = B.foreR; const z = JOINT.shZ; k.tube([[0, 12.3, z], [0.05, 11.2, z], [0, 10.2, z]], 1.18, steel, 9, 0.95); k.ball(0.05, 9.15, z, 1.02, 1.14, 0.84, steel, 9, 6); for (const y of [10.6, 11.5]) k.lathe(0, z, [[1.12, y], [1.2, y + 0.1], [1.12, y + 0.22]], glow(), 10);
  k.b = B.foreL; k.at([1.7, 9.7, -JOINT.shZ + 1.5], () => { k.box(-1.3, -0.25, -2.0, 1.3, 0.1, 2.4, { ...ink, under: true }); for (let r = 0; r < 2; r++) k.box(-0.9 + r * 0.8, 0.08, -1.6, -0.35 + r * 0.8, 0.2, 2.0, { c: PAL.plumLight, r: 0.08 }); k.at([1.3, 0, 0], () => { k.box(-0.12, 0, -2.0, 0.16, 2.9, 2.4, { ...ink, under: true }); k.box(-0.2, 0.25, -1.75, -0.1, 2.65, 2.15, glow({ under: true })); k.ball(0.18, 1.5, 0.2, 0.08, 0.5, 0.5, glow(), 8, 5); }, [0, 0, -0.35]); }, [0, 0.3, 0.1]);
  face(k, { iris: '#7a4a1c', brow: 0.15 }); cap(k);
  // Dreads: a ring of ropes from the crown, each with a lit bead.
  for (let i = 0; i < 13; i++) { const a = 0.95 + (i / 12) * (Math.PI * 2 - 1.9), c = Math.cos(a), s = Math.sin(a), long = 15.2 + (i % 3) * 0.9 + (c > 0.2 ? 2.6 : 0); k.bend([[c * 0.8 - 0.5, 25.6, s * 0.9], [c * 2.8 - 0.6, 24.6, s * 2.9], [c * 3.5 - 0.6, 21.3, s * 3.6], [c * 3.2 - 0.9, long, s * 3.4]], 0.62, hair({ c: i % 2 ? '#ffffff' : '#ddd0c8' }), 7, 7, 0.45, true); k.lathe(c * 3.28 - 0.86, s * 3.45, [[0.6, long + 1.0], [0.68, long + 1.15], [0.68, long + 1.75], [0.6, long + 1.9]], i % 2 ? seam({ glow: W }) : { c: PAL.amber, gloss: 0.7 }, 8); }
  k.ball(-0.9, 25.9, 0, 1.7, 1.1, 1.6, hair(), 10, 6); for (const s of [-1, 1]) lock(k, [[1.6, 25.0, s * 0.4], [2.5, 24.5, s * 1.6], [2.0, 23.0, s * 2.7]], 0.6, 0.35);
  k.at([3.35, 21.55, 1.2], () => { k.lathe(0, 0, [[0.95, -0.35], [1.0, 0.35], [0.8, 0.5]], steel, 12); k.lathe(0, 0, [[0.8, 0.4], [0, 0.55]], glow(), 10); }, [0, 0, -Math.PI / 2]); k.tube([[3.2, 21.9, 2.0], [1.4, 22.2, 3.1], [-0.4, 21.6, 3.3]], 0.22, steel, 5);
  held(k); return comb(k);
}
/** Riot: red with acid chevrons, a gas mask and headphones, armoured cargo trousers, a drone at the shoulder. */
function riot(): Clay {
  const k = new Clay();
  lower(k, 1.14); shoe(k, { c: PAL.ink }, boots(), trim(), 1.14); pair(k, B.shinL, B.shinR, (s) => { const z = s * JOINT.legZ; k.box(0.5, 3.9, z - 1.05, 1.85, 5.9, z + 1.05, { ...ink }); k.box(1.8, 4.6, z - 0.6, 1.95, 5.0, z + 0.6, seam({ glow: W })); }); pair(k, B.legL, B.legR, (s) => { const z = s * JOINT.legZ; k.box(-0.9, 5.9, z + s * 1.5 - 0.5, 1.0, 8.1, z + s * 1.5 + 0.5, legs({ c: '#e8e0d0', hi: 0.4, r: 0.25 })); });
  jacket(k, { w: 1.04, collar: 'high' }); k.box(2.65, 9.8, -0.14, 3.12, 16, 0.14, ink); for (const y of [11.0, 13.0]) k.at([3.0, y, 0], () => k.slab([[0, -0.2], [2.4, 1.3], [2.4, 2.2], [0, 0.7], [-2.4, 2.2], [-2.4, 1.3]], -0.5, 0.22, seam({ glow: '#a0a0a0' }), 0.05), [0, Math.PI / 2, 0]);
  k.box(-4.4, 10.6, -1.9, -2.3, 15.4, 1.9, ink); for (const s of [-1, 1]) { k.at([-3.9, 0, s * 1.0], () => k.lathe(0, 0, [[0.75, 11.2], [0.95, 11.5], [0.95, 14.6], [0.5, 15.2], [0, 15.3]], trim({ gloss: 0.5 }), 10)); k.ball(0, 15.95, s * 3.25, 2.0, 1.55, 1.7, { ...ink, hi: 0.4 }, 12, 8); k.bend([[1.9, 15.4, s * 3.6], [0, 15.1, s * 4.95], [-1.9, 15.4, s * 3.6]], 0.24, seam({ glow: W }), 6, 5); }
  arms(k, { r: 1.45, cuff: seam(), glove: { c: PAL.ink, foot: 0.9 } });
  face(k, { iris: '#4a6a1c', brow: -0.2 }); cap(k, '#f4ece8');
  // Spikes swept back, the mask over nose and mouth, big headphones.
  for (let i = 0; i < 5; i++) for (const s of i % 2 ? [-1, 1] : [0]) lock(k, [[1.9 - i * 0.9, 24.6, s * 1.4], [1.5 - i * 1.0, 26.6 - i * 0.2, s * 1.6], [0.3 - i * 1.15, 27.6 - i * 0.5, s * 1.9]], 1.05, 0.15, { hi: 0.3 }); lock(k, [[2.3, 24.0, -1.6], [2.9, 23.9, 0], [2.6, 23.6, 1.8]], 0.6, 0.3);
  k.b = B.head; k.ball(2.15, 19.95, 0, 1.75, 1.45, 1.95, { ...ink, hi: 0.2, gloss: 0.4 }, 14, 9); k.at([3.6, 19.9, 0], () => { k.lathe(0, 0, [[0.85, -0.5], [0.95, 0.2], [0.75, 0.35]], steel, 12); k.lathe(0, 0, [[0.72, 0.25], [0, 0.35]], glow(), 10); }, [0, 0, -Math.PI / 2 - 0.15]);
  for (const s of [-1, 1]) { k.at([2.4, 19.2, s * 1.75], () => { k.lathe(0, 0, [[0.8, -0.5], [1.0, 0.1], [0.95, 0.9], [0.8, 1.0], [0, 1.0]], trim({ gloss: 0.4 }), 12); k.lathe(0, 0, [[0.6, 0.98], [0, 1.08]], ink, 10); }, [s * 0.8, 0, -1.2]); k.at([-0.3, 21.4, s * 3.2], () => { k.lathe(0, 0, [[1.55, -0.4], [1.65, 0.2], [1.3, 0.75], [0, 0.8]], { ...ink, hi: 0.4 }, 14); k.lathe(0, 0, [[0.95, 0.72], [0.9, 0.92], [0.6, 0.92], [0.55, 0.78]], seam({ glow: W }), 12); }, [s * Math.PI / 2, 0, 0]); }
  k.tube(Array.from({ length: 11 }, (_, i) => { const t = -1.35 + i * 0.27; return [-0.4, 21.6 + Math.cos(t) * 4.7, Math.sin(t) * 3.75] as V3; }), 0.42, ink, 6);
  // The spider drone floats where Cipher's cube does.
  k.b = B.charm; k.ball(0, 0, 0, 0.95, 0.75, 0.95, { ...ink, gloss: 0.5 }, 10, 7); k.ball(0.75, 0.1, 0, 0.35, 0.35, 0.45, glow({ glow: W }), 8, 5); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.5; k.bend([[Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7], [Math.cos(a) * 1.5, 0.75, Math.sin(a) * 1.5], [Math.cos(a) * 1.9, -0.8, Math.sin(a) * 1.9]], 0.15, i % 2 ? trim() : dark, 5, 4); }
  held(k); return comb(k);
}
/** Relic: silver hair swept back with cables in it, stubble, green goggles, a worn long coat and a chunky old keyboard. */
function relic(): Clay {
  const k = new Clay();
  lower(k, 1.02); shoe(k, { c: PAL.woodDark }, boots(), boots({ c: '#d0c8c8' }), 1.06);
  jacket(k, { long: 4.2, w: 1.05 }); shirt(k, '#7a8a6a', 8); for (const s of [-1, 1]) { k.at([2.55, 14.4, s * 1.75], () => k.box(-0.5, -1.9, -0.7, 0.5, 1.6, 0.7, top({ c: '#e0d8d0', r: 0.25, hi: 0.45 })), [0, -s * 0.35, 0.18]); k.box(1.9, 8.6, s * 2.6 - 0.9, 3.1, 10.2, s * 2.6 + 0.9, top({ c: '#d0c8c0', r: 0.25, hi: 0.45 })); k.bend([[3.35, 5.6, s * 1.2], [3.1, 10, s * 1.15], [2.95, 13.4, s * 1.3]], 0.17, seam(), 6, 5); }
  k.lathe(-0.1, 0, [[2.0, 16.1], [2.65, 16.9], [2.7, 17.9], [2.1, 18.0]], top({ c: '#e0d8d0', hi: 0.45 }), 14, 1.15);
  arms(k, { r: 1.32, cuff: top({ c: '#d0c8c0', hi: 0.4 }) }); deck(k, true);
  face(k, { iris: '#4a5a6a', brow: -0.12 }); k.b = B.head;
  k.bend([[1.0, 20.6, 2.72], [1.95, 18.95, 1.95], [2.72, 18.55, 0], [1.95, 18.95, -1.95], [1.0, 20.6, -2.72]], 0.62, hair({ c: '#c8c0b8' }), 12, 6, 0.62, true); k.bend([[2.95, 20.35, -0.95], [3.1, 20.5, 0], [2.95, 20.35, 0.95]], 0.24, hair({ c: '#e0d8d0' }), 6, 5, 0.24, true);
  cap(k); lock(k, [[2.2, 24.2, -1.2], [1.0, 25.9, -1.4], [-1.6, 25.7, -1.4], [-3.4, 23.4, -1.2]], 1.25, 0.6); lock(k, [[2.35, 24.3, 0.5], [1.0, 26.2, 0.5], [-1.6, 26.0, 0.4], [-3.7, 23.4, 0.3]], 1.35, 0.6, { hi: 0.3 }); lock(k, [[2.0, 24.0, 1.9], [0.7, 25.4, 2.1], [-1.6, 25.1, 1.8], [-3.3, 22.9, 1.5]], 1.15, 0.5); lock(k, [[-2.6, 22.4, 0], [-3.6, 20.4, 0], [-3.4, 17.6, 0.2]], 1.3, 0.5);
  for (const [z, c] of [[-2.6, 1], [2.7, 0], [2.2, 1]] as const) k.bend([[-1.0, 24.6, z], [-3.2, 23.4, z * 1.1], [-3.7, 20, z], [-3.2, 16.4, z * 0.8]], 0.24, c ? seam({ glow: W }) : { c: PAL.steel }, 8, 5);
  k.at([0, 21.6, 0], () => { k.lathe(0, 0, [[3.3, -0.25], [3.38, 0], [3.3, 0.25]], { c: PAL.woodDark }, 18); for (const s of [-1, 1]) k.at([2.95, 0, s * 1.2], () => { k.lathe(0, 0, [[1.05, -0.3], [1.15, 0.45], [0.92, 0.6]], { c: PAL.amber, gloss: 0.7 }, 14); k.lathe(0, 0, [[0.92, 0.45], [0, 0.55]], glow(), 12); }, [0, 0, -Math.PI / 2]); });
  held(k); return comb(k);
}
/** Glitch: a violet mohawk over a shaved side, a wide visor, a cropped yellow jacket, a cyber arm and a tablet throwing a screen. */
function glitch(): Clay {
  const k = new Clay();
  lower(k, 0.9); shoe(k, { c: PAL.magenta, glow: '#a02880' }, boots(), { c: PAL.cream }, 1.1); pair(k, B.legL, B.legR, (s) => k.lathe(0, s * JOINT.legZ, [[1.45, 6.2], [1.56, 6.35], [1.56, 6.9], [1.45, 7.05]], seam({ glow: W }), 10));
  k.b = B.chest; k.lathe(0, 0, [[2.0, 9.4], [2.15, 10.2], [2.25, 12.4], [2.2, 14], [0, 15]], { c: '#2c2440', foot: 0.85 }, 14, 1.18); k.lathe(0, 0, [[2.05, 9.3], [2.25, 9.5], [2.25, 10.1], [2.05, 10.3]], seam(), 14, 1.18);
  k.lathe(0, 0, [[2.55, 12.0], [2.95, 12.3], [2.95, 13.8], [2.6, 15.7], [1.7, 16.9], [0, 17.2]], top(), 16, 1.24); k.box(1.9, 11.9, -1.15, 3.02, 16.3, 1.15, { c: '#2c2440', r: 0.35, hi: 0 }); for (const s of [-1, 1]) { k.ball(0, 15.6, s * 2.85, 1.75, 1.5, 1.45, top({ foot: 0.95 }), 11, 7); k.bend([[3.05, 12.2, s * 1.25], [3.1, 14, s * 1.3], [2.5, 16, s * 1.6]], 0.24, seam(), 6, 5); } k.lathe(0, 0, [[2.62, 11.75], [3.02, 11.95], [3.02, 12.7], [2.85, 12.8]], top({ c: '#d8c8b0', hi: 0.3 }), 16, 1.24); k.lathe(-0.2, 0, [[2.2, 16.0], [2.75, 16.9], [2.85, 18.2], [2.5, 18.4]], top({ c: '#fff0d0', hi: 0.3 }), 14, 1.12);
  arms(k, { r: 1.36, cuff: seam() }); k.b = B.armR; const z = JOINT.shZ; k.tube([[0, 13.9, z], [0, 12.35, z]], 1.32, { ...ink, gloss: 0.6 }, 10, 1.15); k.b = B.foreR; k.tube([[0, 12.4, z], [0.05, 11.2, z], [0, 10.2, z]], 1.4, { ...dark, gloss: 0.6 }, 10, 1.05); k.ball(0.05, 9.15, z, 1.05, 1.16, 0.86, steel, 9, 6); for (const y of [10.7, 11.7]) k.lathe(0, z, [[1.3, y], [1.42, y + 0.12], [1.3, y + 0.28]], seam({ glow: W }), 10);
  deck(k, false); k.at([2.4, 12.6, -JOINT.shZ + 1.6], () => { k.box(-0.05, -1.3, -1.7, 0.05, 1.3, 1.7, glow({ glow: '#5a5a5a', under: true, r: 0.02 })); for (let i = 0; i < 4; i++) k.box(-0.14, 0.75 - i * 0.55, -1.35, 0.14, 0.95 - i * 0.55, 0.3 + (i * 7 % 4) * 0.3, glow({ under: true, r: 0.02 })); }, [0, 0.3, 0]);
  face(k, { iris: '#8a3a9c', brow: 0.2 }); k.b = B.head; k.ball(-0.7, 22.4, 0, 2.95, 2.7, 3.12, hair({ c: '#8a8090' }), 18, 11);
  for (let i = 0; i < 6; i++) { const x = 2.2 - i * 1.05; lock(k, [[x, 24.2 - Math.max(0, i - 3) * 0.9, -0.5], [x + 0.3, 26.8 - Math.max(0, i - 2) * 0.75, 0.2], [x - 0.5, 28.0 - Math.max(0, i - 1) * 0.95, 1.6]], 1.25, 0.25, { hi: 0.35, c: i % 2 ? '#ffffff' : '#ecd8ff' }); } lock(k, [[2.0, 24.8, 0.2], [3.0, 24.3, 1.8], [2.6, 22.2, 2.9]], 1.0, 0.25, { hi: 0.3 }); lock(k, [[0.6, 25.0, 1.0], [0.9, 23.8, 3.0], [0.2, 20.6, 3.5]], 1.1, 0.3); lock(k, [[-1.6, 24.4, 0.9], [-1.8, 23.0, 2.9], [-1.9, 19.6, 3.0]], 1.2, 0.35);
  k.tube(Array.from({ length: 11 }, (_, i) => { const t = -1.15 + i * 0.23; return [Math.cos(t) * 3.62, 21.55, Math.sin(t) * 3.55] as V3; }), 0.78, glow({ glow: W, gloss: 0.6 }), 7, 0.78, true); k.tube(Array.from({ length: 11 }, (_, i) => { const t = -1.3 + i * 0.26; return [Math.cos(t) * 3.7, 22.4, Math.sin(t) * 3.62] as V3; }), 0.3, ink, 6, 0.3, true); for (const s of [-1, 1]) k.ball(0.1, 21.6, s * 3.35, 0.95, 1.1, 0.5, ink, 9, 6);
  held(k); return comb(k);
}
/** Static: a helmet with a screen for a face and rabbit-ear antennas, a lime jacket, a dish on the back and a radio in the hand. */
function staticMesh(): Clay {
  const k = new Clay();
  lower(k, 1.02); shoe(k, { c: PAL.cream }, boots(), trim(), 1.12); jacket(k, { w: 1.06, collar: 'high' }); shirt(k, '#2c2440');
  for (const s of [-1, 1]) { k.box(2.3, 12.6, s * 2.2 - 0.8, 2.95, 14.2, s * 2.2 + 0.8, top({ c: '#e4e8c8', hi: 0.4, r: 0.25 })); k.bend([[2.95, 10.2, s * 1.2], [3.1, 13, s * 1.25], [2.7, 15.6, s * 1.45]], 0.2, seam(), 6, 5); } k.box(2.92, 13.0, 1.8, 3.05, 13.9, 2.6, seam({ glow: W, r: 0.05 }));
  k.box(-4.6, 10.4, -2.1, -2.3, 15.6, 2.1, dark); k.box(-4.9, 11.2, -1.3, -4.5, 12.6, 1.3, seam({ glow: W })); k.tube([[-3.6, 15.5, 1.2], [-4.0, 18.6, 1.5]], 0.22, steel, 5); k.at([-4.1, 19.0, 1.5], () => { k.lathe(0, 0, [[0.2, -0.2], [1.5, 0.4], [2.0, 1.05], [1.4, 0.6], [0, 0.15]], { c: PAL.cream, under: true, foot: 0.9 }, 16); k.tube([[0, 0.1, 0], [0, 1.4, 0]], 0.1, steel, 4); k.ball(0, 1.45, 0, 0.26, 0.26, 0.26, glow(), 6, 4); }, [0.35, 0, 0.55]);
  arms(k, { r: 1.38, cuff: seam(), glove: { c: PAL.ink, foot: 0.9 } }); k.b = B.foreL; k.box(-0.4, 7.9, -JOINT.shZ + 0.2, 1.9, 11.2, -JOINT.shZ + 1.4, { c: PAL.amber, r: 0.3, hi: 0.3 }); k.box(0.0, 9.6, -JOINT.shZ + 1.38, 1.5, 10.8, -JOINT.shZ + 1.5, glow()); k.tube([[1.5, 11.1, -JOINT.shZ + 0.8], [1.9, 14.6, -JOINT.shZ + 0.7]], 0.12, steel, 4, 0.08);
  // The helmet: an old television set with rounded corners. Its face is drawn in light.
  k.b = B.head; k.tube([[0, 17.2, 0], [0.1, 19.0, 0]], 1.3, { c: PAL.ink }, 9); k.box(-3.4, 18.6, -3.7, 2.9, 25.3, 3.7, { c: PAL.cream, r: 1.1, hi: 0.25, foot: 0.8 }); k.box(2.5, 19.2, -3.15, 3.35, 24.7, 3.15, { ...ink, r: 0.5 }); k.box(3.2, 19.7, -2.65, 3.45, 24.2, 2.65, { c: '#1a3a34', glow: '#0f2c26', r: 0.1 });
  for (const s of [-1, 1]) { k.ball(3.46, 22.3, s * 1.2, 0.08, 0.78, 0.5, glow({ glow: W }), 10, 7); k.at([0, 21.9, s * 3.7], () => { k.lathe(0, 0, [[1.25, -0.2], [1.3, 0.25], [0.9, 0.5], [0, 0.55]], trim(), 12); }, [s * Math.PI / 2, 0, 0]); k.tube([[-0.8, 25.2, s * 0.6], [-1.6, 29.2, s * 3.0]], 0.18, steel, 5, 0.12); k.ball(-1.6, 29.3, s * 3.0, 0.48, 0.48, 0.48, seam({ glow: W }), 7, 5); }
  k.bend([[3.5, 20.9, -0.95], [3.5, 20.45, -0.3], [3.5, 20.45, 0.3], [3.5, 20.9, 0.95]], 0.14, glow({ glow: W }), 8, 5, 0.14, true); for (const y of [20.2, 21.4, 22.6]) k.box(3.44, y, -2.5, 3.47, y + 0.08, 2.5, { c: '#2a6a58', glow: '#143c32', r: 0.005 }); k.ball(-0.8, 25.3, 0, 1.2, 0.6, 1.2, dark, 10, 5); k.box(-2.4, 25.1, 1.4, 0.4, 25.6, 2.4, trim({ r: 0.2 }));
  held(k); return k;
}
/** One mesh per hacker, by cast.ts key. */
export const CREW: Record<Hacker['key'], () => Clay> = { cipher: hackerMesh, tinker, oracle, riot, relic, glitch, static: staticMesh };

