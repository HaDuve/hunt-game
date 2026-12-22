// The nine hackers in the comic-chrome look (HANNES' pick, Dec 2026: "Street comic" and "Chrome" together). Each keeps what cast.ts
// gives them: one big readable shape on the head, one lit thing on the back or in the hand, their own coat, and one steel part.
import * as THREE from 'three';
import { finest, type Paint, type V3 } from './clay';
import { B, boots, glow, hair, held, legs, lit, skin, top, trim } from './people';
import { PAL } from './look';
import { Sculpt, ribs } from './sculpt';
import { aerial, belt, boot, body, both, bob, brass, cans, coat, collar, deck, dish, edges, face, gasmask, goggles, hands, inky, knees, leather, lock, locs, mohawk, pack, quiff, roll, rubber, scarf, sleeves, sling, spikes, steel, steelArm, swept, tablet, trousers, visor } from './wear';
import type { Hacker } from '../cast';

/** Finish a model: the cup every hand can hold, and the shade where parts meet. */
export const done = (k: Sculpt) => { k.toy(() => held(k)); return k.settle([B.held, B.charm, B.hatA, B.hatB, B.hatC, B.hatD, B.prop]); };
const seam = (o: Partial<Paint> = {}): Paint => trim({ glow: '#8c8c8c', foot: 1, ...o });

/** Moth: a teal bob, a plum bomber over ribbed knit, a steel jaw, one lit eye, and a moth drone that lands on nobody. */
function moth(): Sculpt {
  const k = new Sculpt(), t = trousers(k, legs(), { w: 1.02 }); belt(k, t.seat, leather, brass, [0.13, 0.82]);
  boot(k, { up: boots(), toe: { c: '#c9562c', hi: 0.4 }, cuff: inky, lace: { c: '#d9a23c' }, shaft: 0.235 }); knees(k, t, inky, { c: '#c9562c' });
  k.strap(t[-1], [[0, 0.19], [0.25, 0.2], [0.5, 0.19], [0.75, 0.19], [0.999, 0.19]], 0.024, 0.005, inky); k.pocket(t[-1], 0.78, 0.27, 0.07, 0.12, 0.03, leather, brass); k.pocket(t[1], 0.24, 0.3, 0.08, 0.11, 0.024, legs({ c: '#d8d0c8' }), brass);
  const knit: Paint = { c: '#c9b48e' }; body(k, knit, { ribbed: true }); roll(k, knit);
  const j = coat(k, top(), { lining: trim({ c: '#c8c8c8' }), w: 1.04, open: [0.34, 0.62] }); edges(k, j, trim(), 0.014);
  k.loft([[0, 0.004, 0.945], [0, 0.004, 0.99]], [[0.168, 0.136], [0.178, 0.146]], inky, { rings: 3, seg: 26, gap: 0.42, solid: 0.008, fold: ribs(0.004, 13) });
  both((s) => { k.pocket(j, s > 0 ? 0.135 : 0.865, 0.27, 0.084, 0.1, 0.02, top({ c: '#d8d0e0' }), brass); k.seam(j, Array.from({ length: 8 }, (_, i) => [s > 0 ? 0.12 + i * 0.05 : 0.88 - i * 0.05, 0.63] as const)); });
  k.seam(j, Array.from({ length: 9 }, (_, i) => [0.25 + i * 0.0625, 0.2] as const));
  collar(k, top(), { lining: trim(), h: 0.125, open: 0.44, flare: 1.32 });
  const a = sleeves(k, top(), { w: 1.05, cuff: inky }); hands(k, { c: '#2c242e', hi: 0.4 }); deck(k, a[-1], 0.86, glow());
  k.plate(a[1], 0.2, 0.22, 0.05, 0.06, 0.006, inky, (d) => k.box(-0.016, -0.02, d, 0.016, 0.02, d + 0.004, glow())); k.strap(a[1], [[0.12, 0.4], [0.24, 0.41], [0.36, 0.4]], 0.012, 0.004, trim());
  // A hose from the deck up to the collar.
  k.b = B.chest; k.pipe([[-0.1, 0.13, 1.42], [-0.13, 0.16, 1.32], [-0.1, 0.175, 1.15], [-0.04, 0.17, 1.02]], 0.009, inky, 6);
  face(k, 'moth', { iris: '#b98430', eye: '#35e6ff', brow: { c: '#1d2a33' } }, () => { bob(k); both((s) => s > 0 && (k.drum([0.122, 0.024, 0.0], [0.15, 0.024, 0], 0.03, inky, 14), k.drum([0.148, 0.024, 0], [0.154, 0.024, 0], 0.017, glow(), 10), aerial(k, [0.143, 0.045, 0.02], [0.148, 0.062, 0.16], lit(PAL.amber), 0.0035))); });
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
  return done(k);
}
/** Relay: locs tied high under brass goggles, a petrol coat with an orange lining, a field radio, aerials and a dish on the pack. */
function relay(): Sculpt {
  const k = new Sculpt(), t = trousers(k, legs(), { w: 1.0 }); belt(k, t.seat, leather, brass, [0.86]); boot(k, { up: boots(), mid: { c: '#c9a878' }, lace: { c: '#d9b23c' }, shaft: 0.25 }); knees(k, t, legs({ c: '#c8b8b0' }));
  const shirt = body(k, { c: '#1f2338' }, { w: 0.98 }); for (const v of [0.35, 0.52, 0.7]) k.plate(shirt, 0, v, 0.016, 0.016, 0.008, brass);
  const orange = trim(), c = coat(k, top(), { hem: 0.56, lining: trim({ c: '#e8d8d0' }), open: [0.46, 0.7], w: 1.02 }); edges(k, c, orange, 0.02);
  both((s) => { k.pocket(c, s > 0 ? 0.165 : 0.835, 0.4, 0.1, 0.11, 0.022, top({ c: '#d4dce0' }), brass); k.plate(c, s > 0 ? 0.15 : 0.85, 0.8, 0.07, 0.03, 0.012, orange); k.seam(c, Array.from({ length: 7 }, (_, i) => [s > 0 ? 0.2 : 0.8, 0.04 + i * 0.05] as const)); });
  collar(k, top(), { lining: orange, h: 0.075, r: 0.112, open: 0.7, flare: 1.5 }); scarf(k, (h) => ({ c: h === '#ffffff' ? '#d8ac34' : h === '#e0dadc' ? '#c0942a' : '#cfa22e' }), { tail: -1 });
  sleeves(k, top(), { w: 1.04, cuff: orange, crease: 1 }); hands(k, { c: '#2a2430', hi: 0.4 }, { steelOn: 1 });
  sling(k, leather, -1, 1.04);
  // The pack: a bedroll on top, a dish, two aerials, a side pouch.
  pack(k, { c: '#6a3a4a' }, null, 0.27, 0.33, 1.04); k.drum([-0.19, 0.2, 1.42], [0.19, 0.2, 1.42], 0.062, { c: '#d9762c', hi: 0.4 }, 12); for (const x of [-0.11, 0.11]) k.drum([x - 0.014, 0.2, 1.42], [x + 0.014, 0.2, 1.42], 0.065, leather, 12); k.box(-0.1, 0.25, 1.09, 0.1, 0.3, 1.24, { ...leather, r: 0.015 }); k.box(-0.05, 0.262, 1.27, 0.05, 0.275, 1.33, glow());
  aerial(k, [-0.12, 0.2, 1.36], [-0.17, 0.24, 1.98], glow(), 0.0075); aerial(k, [-0.08, 0.24, 1.36], [-0.1, 0.27, 1.75], lit(PAL.amber), 0.0065); k.pipe([[0.09, 0.23, 1.36], [0.11, 0.25, 1.62]], 0.009, inky, 6); dish(k, [0.115, 0.245, 1.64], [0.35, -0.55, 0.5], 0.13, { c: '#ece4d8' }, { c: '#d9762c' }, { c: '#d9762c' });
  // The field radio in the left hand.
  tablet(k, () => { k.box(-0.032, -0.06, 0.0, 0.032, 0.085, 0.036, { c: '#e6e2dc', r: 0.008 }); k.box(-0.024, 0.02, 0.03, 0.024, 0.07, 0.04, inky); k.box(-0.018, -0.04, 0.03, 0.018, -0.005, 0.04, glow()); k.tube([[0.02, 0.08, 0.018], [0.024, 0.28, 0.018]], 0.0045, steel, 5, 0.003); k.box(-0.022, 0.085, 0.008, -0.006, 0.1, 0.026, { c: '#d9762c' }); });
  face(k, 'relay', { iris: '#7a4a20', eye: '#4dffb0', beard: { c: '#1d1514' }, brow: { c: '#120d0c' } }, () => { locs(k, (h) => hair({ c: h }), { tail: true }); goggles(k, 0.092, glow({ c: '#3a8a9a', glow: '#3a6a6a', gloss: 0.8 }), leather, brass, 0.039); k.drum([-0.108, 0.02, -0.002], [-0.14, 0.02, -0.002], 0.033, inky, 12); k.pipe([[-0.13, 0.005, -0.03], [-0.1, -0.09, -0.085], [-0.05, -0.135, -0.09]], 0.0035, inky, 4); });
  k.b = B.charm; return done(k);
}
/** Cipher: brown hair swept up, a wide lit visor pushed onto the brow, a tech jacket run through with circuits, a holo-cube at the hand. */
function cipher(): Sculpt {
  const k = new Sculpt(), t = trousers(k, legs(), { w: 1.04 }); belt(k, t.seat, inky, steel, [0.16, 0.84]); boot(k, { up: boots(), mid: seam(), toe: { c: '#3a3450', hi: 0.4 }, lace: { c: '#8a86a8' }, cuff: inky, shaft: 0.22 }); knees(k, t, { c: '#4a4468' }, inky); both((s) => k.pocket(t[s], s > 0 ? 0.24 : 0.76, 0.3, 0.085, 0.115, 0.026, legs({ c: '#e4e0ff' }), steel));
  const tee = body(k, { c: '#2c2440' }); k.plate(tee, 0.015, 0.62, 0.05, 0.014, 0.005, glow()); k.plate(tee, 0.985, 0.66, 0.014, 0.05, 0.005, glow());
  const j = coat(k, top(), { lining: { c: '#2a2140' }, open: [0.4, 0.64], w: 1.05 }); edges(k, j, seam(), 0.012);
  // Circuits: right-angled runs with a node at each end.
  both((s) => { const u = (d: number) => (s > 0 ? d : 1 - d); for (const p of [[[0.13, 0.12], [0.13, 0.4], [0.2, 0.46], [0.2, 0.72]], [[0.24, 0.1], [0.24, 0.3], [0.3, 0.36], [0.3, 0.6]]] as const) { k.strap(j, p.map(([a, v]) => [u(a), v] as const), 0.007, 0.004, seam(), 10); const e = p[p.length - 1]; k.plate(j, u(e[0]), e[1], 0.02, 0.02, 0.007, seam()); } k.pocket(j, u(0.14), 0.72, 0.075, 0.05, 0.016, top({ c: '#d8ccff' }), steel); });
  k.loft([[0, 0.004, 0.945], [0, 0.004, 0.99]], [[0.17, 0.138], [0.18, 0.148]], { c: '#2a2140' }, { rings: 3, seg: 26, gap: 0.46, solid: 0.008, fold: ribs(0.004, 13) });
  collar(k, top(), { lining: lit(PAL.magenta, { glow: '#8a2076' }), h: 0.115, open: 0.5 }); const a = sleeves(k, top(), { w: 1.06, cuff: seam({ glow: '#5c5c5c' }) }); hands(k); deck(k, a[1], 0.14, glow());
  both((s) => k.strap(a[s], [[s > 0 ? 0.2 : 0.8, 0.1], [s > 0 ? 0.2 : 0.8, 0.35], [s > 0 ? 0.26 : 0.74, 0.5]], 0.007, 0.004, seam(), 9));
  pack(k, inky); k.box(-0.085, 0.262, 1.06, 0.085, 0.285, 1.2, { c: '#a8492f', r: 0.012 }); k.box(-0.07, 0.26, 1.24, 0.07, 0.275, 1.33, glow()); aerial(k, [0.09, 0.2, 1.36], [0.11, 0.24, 1.68], lit(PAL.magenta));
  face(k, 'cipher', { iris: '#175c74', plate: true, eye: '#4dffc8' }, () => { quiff(k); k.at([0, 0, 0.086], () => visor(k, 0, trim({ glow: '#a8a8a8', gloss: 0.6 }), inky, 1.2, 0.022), [-0.16, 0, 0]); });
  k.b = B.charm; k.toy(() => { const e = 0.8; for (const a1 of [-e, e]) for (const b1 of [-e, e]) { k.tube([[-e, a1, b1], [e, a1, b1]], 0.09, glow(), 4); k.tube([[a1, -e, b1], [a1, e, b1]], 0.09, glow(), 4); k.tube([[a1, b1, -e], [a1, b1, e]], 0.09, glow(), 4); } k.box(-0.34, -0.34, -0.34, 0.34, 0.34, 0.34, lit('#eafff8', { under: true })); });
  return done(k);
}
/** Tinker: a yellow work suit with teal panels, a beanie, goggles on it, a rig of aerials with a dish, a keyboard on a strap. */
function tinker(): Sculpt {
  const k = new Sculpt(), t = trousers(k, legs(), { w: 1.12, crease: 1.2 }); belt(k, t.seat, leather, brass, [0.12, 0.24, 0.8]); boot(k, { up: boots(), mid: { c: '#efe4cc' }, toe: { c: '#8a5a38' }, lace: { c: '#efe4cc' }, shaft: 0.2, big: 1.04 }); knees(k, t, trim());
  const b = body(k, top(), { w: 1.17 }); k.plate(b, 0, 0.55, 0.21, 0.24, 0.018, trim({ r: 0.02 }), (d) => { k.box(-0.055, -0.1, d - 0.004, 0.055, -0.02, d + 0.016, trim({ c: '#c8d8d4', r: 0.008 })); for (const [x, c] of [[-0.03, '#c9583c'], [0, '#c3c1d6'], [0.03, PAL.amber]] as const) k.tube([[x, -0.04, d + 0.008], [x, 0.03, d + 0.01]], 0.007, { c }, 6, 0.007, true); }); k.strap(b, [[0.5, 0.05], [0.5, 0.95]], 0.012, 0.004, inky, 6);
  both((s) => k.loft([[s * 0.085, -0.14, 1.27], [s * 0.1, -0.09, 1.37], [s * 0.1, 0.02, 1.41], [s * 0.08, 0.12, 1.32]], Array.from({ length: 4 }, () => [0.021, 0.007] as [number, number]), trim({ c: '#dce8e4' }), { front: [0, -0.6, 0.8], rings: 8, seg: 6, n: 3 })); collar(k, top({ c: '#e8dcc8' }), { h: 0.05, r: 0.092, open: 0.3, flare: 1.25 });
  const a = sleeves(k, top(), { w: 1.08, cuff: trim(), crease: 1.2 }); hands(k, { c: '#6e4a30', hi: 0.4 }); k.plate(a[-1], 0.75, 0.24, 0.06, 0.06, 0.006, trim());
  pack(k, { c: '#4c3f68' }, null, 0.29, 0.34, 1.02); k.box(-0.09, 0.262, 1.06, 0.09, 0.278, 1.18, glow()); aerial(k, [-0.1, 0.2, 1.34], [-0.13, 0.24, 1.94], lit(PAL.magenta), 0.0075); aerial(k, [-0.03, 0.22, 1.34], [-0.04, 0.26, 1.72], glow()); k.pipe([[0.09, 0.2, 1.34], [0.12, 0.23, 1.6]], 0.01, steel, 6); dish(k, [0.13, 0.235, 1.63], [0.3, -0.6, 0.45], 0.125, { c: '#f0e6d2' }, trim(), glow());
  keyboard(k); face(k, 'cipher', { iris: '#5a7a3a', plate: false, crop: hair(), brow: hair({ c: '#b8a8a0' }) }, () => { beanie(k, { c: '#dd6a2c' }, { c: '#f0884a' }); k.at([0, 0, 0.1], () => goggles(k, 0, glow({ c: '#4aa06a', glow: '#4a6a50', gloss: 0.8 }), leather, steel, 0.037), [-0.1, 0, 0]); both((s) => lock(k, [[s * 0.07, -0.094, 0.07], [s * 0.095, -0.075, 0.03], [s * 0.1, -0.05, -0.02]], 0.026, 0.011, hair(), 0.3, s * 5)); });
  return done(k);
}
/** A knitted cap with a rolled brim. */
export function beanie(k: Sculpt, o: Paint, brim: Paint = o) { k.loft([[0, 0.012, 0.07], [0, 0.03, 0.13], [0, 0.046, 0.185], [0, 0.058, 0.215]], [[0.116, 0.142], [0.118, 0.138], [0.09, 0.104], [0.04, 0.046]], o, { rings: 8, seg: 24, exact: true, cap: [false, true], fold: ribs(0.005, 12), round: 0.4 }); k.loft([[0, 0.006, 0.054], [0, 0.012, 0.082], [0, 0.018, 0.108]], [[0.117, 0.142], [0.127, 0.153], [0.121, 0.146]], brim, { rings: 4, seg: 24, exact: true, cap: [false, false], fold: ribs(0.006, 12) }); }
/** A chunky keyboard on the left forearm, held flat when the arm comes up. */
function keyboard(k: Sculpt) { tablet(k, () => { k.box(-0.075, -0.11, 0.0, 0.075, 0.13, 0.026, { c: '#d8cdb8', r: 0.008 }); if (finest() < 1) { k.box(-0.06, -0.095, 0.02, 0.06, 0.09, 0.034, { c: '#6a6480' }); return; } for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) k.box(-0.063 + r * 0.032, -0.095 + i * 0.032, 0.022, -0.037 + r * 0.032, -0.069 + i * 0.032, 0.036, (r * 5 + i * 3) % 7 ? { c: (r + i) % 3 ? '#f1e8d8' : '#8a849c' } : glow({ glow: '#8a8a8a' })); }); }
/** Oracle: long locs with lit beads, an eyepiece, a long dark coat with lit seams, a chrome arm and an open laptop. */
function oracle(): Sculpt {
  const k = new Sculpt(), t = trousers(k, legs(), { w: 0.92 }); belt(k, t.seat, inky, steel, [0.85]); boot(k, { up: boots(), mid: seam(), cuff: inky, shaft: 0.3 }); body(k, { c: '#6a4478' }, { w: 0.95 });
  const c = coat(k, top(), { hem: 0.44, lining: { c: '#2a3a52' }, open: [0.42, 0.62], w: 0.97 }); edges(k, c, seam(), 0.01); both((s) => { const u = (d: number) => (s > 0 ? d : 1 - d); k.strap(c, [[u(0.25), 0.04], [u(0.25), 0.5], [u(0.2), 0.66], [u(0.2), 0.84]], 0.008, 0.004, seam(), 14); k.plate(c, u(0.16), 0.74, 0.07, 0.055, 0.01, top({ c: '#c8d8f0' })); });
  collar(k, top(), { lining: seam({ glow: '#4a4a4a' }), h: 0.13, open: 0.5, flare: 1.36 }); sleeves(k, top(), { w: 0.98, cuff: seam({ glow: '#5a5a5a' }), only: 1 }); sleeves(k, top(), { w: 0.98, short: true, only: -1, bare: steel }); steelArm(k, -1, glow()); hands(k, skin(), { steelOn: -1, size: 1 });
  tablet(k, () => { k.box(-0.08, -0.08, 0, 0.08, 0.06, 0.012, { ...inky, under: true }); for (let r = 0; r < 3; r++) k.box(-0.068, -0.066 + r * 0.032, 0.01, 0.068, -0.042 + r * 0.032, 0.016, { c: '#766a96' }); k.at([0, 0.062, 0.006], () => { k.box(-0.08, 0, -0.006, 0.08, 0.115, 0.006, { ...inky, under: true }); k.box(-0.072, 0.008, 0.004, 0.072, 0.107, 0.009, { c: '#0a1a22', glow: '#06303a' }); for (let i = 0; i < 5; i++) k.box(-0.064, 0.02 + i * 0.017, 0.006, -0.02 + ((i * 5) % 4) * 0.02, 0.027 + i * 0.017, 0.012, glow()); k.box(-0.02, 0.045, -0.01, 0.02, 0.07, -0.004, glow()); }, [1.1, 0, 0]); });
  face(k, 'oracle', { iris: '#7a4a1c', eye: '#2ee6ff' }, () => { locs(k, (h) => hair({ c: h }), { bead: seam({ glow: '#ffffff' }), n: 17 }); k.drum([0.043, -0.118, 0.001], [0.044, -0.158, 0.001], 0.027, steel, 12, 0.024); k.drum([0.044, -0.155, 0.001], [0.044, -0.162, 0.001], 0.018, glow(), 12); k.pipe([[0.066, -0.128, 0.004], [0.1, -0.08, 0.012], [0.113, 0.0, 0.006]], 0.0065, steel, 5); });
  return done(k);
}
/** Riot: a red jacket with acid chevrons, a full gas mask, headphones, armoured cargos and a spider drone. */
function riot(): Sculpt {
  const k = new Sculpt(), t = trousers(k, legs(), { w: 1.16, crease: 1.3 }); belt(k, t.seat, inky, steel, [0.13, 0.25, 0.75, 0.87]); boot(k, { up: boots(), mid: trim(), cuff: inky, lace: trim(), shaft: 0.25, big: 1.08 }); knees(k, t, inky, seam({ glow: '#5a5a5a' })); both((s) => k.pocket(t[s], s > 0 ? 0.24 : 0.76, 0.3, 0.095, 0.13, 0.034, legs({ c: '#e8e0d0' }), steel)); body(k, inky, { w: 1.02 });
  const j = coat(k, top(), { lining: inky, open: [0.05, 0.3], w: 1.07 }); edges(k, j, inky, 0.02, 0.02, 0.9);
  for (const v of [0.3, 0.52]) both((s) => { const u = (d: number) => (s > 0 ? d : 1 - d); k.strap(j, [[u(0.03), v - 0.07], [u(0.11), v + 0.02], [u(0.19), v + 0.1]], 0.036, 0.006, seam({ glow: '#707070' }), 8); });
  collar(k, top(), { lining: inky, h: 0.1, open: 0.36 }); const a = sleeves(k, top(), { w: 1.1, cuff: inky, crease: 1.2 }); hands(k, inky); both((s) => { k.strap(a[s], [[0, 0.62], [0.25, 0.62], [0.5, 0.62], [0.75, 0.62], [0.999, 0.62]], 0.03, 0.005, seam({ glow: '#606060' }), 13); k.b = s > 0 ? B.armL : B.armR; k.ball(s * 0.2, 0.004, 1.325, 0.09, 0.098, 0.06, { ...inky, gloss: 0.4 }, 14, 8); });
  pack(k, inky, inky); both((s) => k.drum([s * 0.07, 0.275, 1.05], [s * 0.07, 0.275, 1.36], 0.05, trim({ gloss: 0.5 }), 12)); for (const z of [1.12, 1.28]) k.box(-0.13, 0.26, z, 0.13, 0.33, z + 0.022, inky);
  face(k, 'cipher', { iris: '#4a6a1c', plate: false, eye: undefined }, () => { spikes(k); gasmask(k, { c: '#3a3f44', gloss: 0.4, foot: 0.9 }, glow()); goggles(k, 0.004, glow({ c: '#8ac84a' }), rubber, { c: '#4a5058', gloss: 0.5 }, 0.036); cans(k, { c: '#33303e', gloss: 0.3 }, seam({ glow: '#ffffff' })); });
  k.b = B.charm; k.toy(() => { k.ball(0, 0, 0, 0.8, 0.6, 0.8, { ...inky, gloss: 0.5 }, 12, 8); k.ball(0.64, 0.08, 0, 0.3, 0.3, 0.38, glow(), 8, 6); k.lathe(0, 0, [[0.5, 0.5], [0.56, 0.6], [0.3, 0.68], [0, 0.7]], trim(), 10); for (let i = 0; i < 6; i++) { const q = i * Math.PI / 3 + 0.5, c = Math.cos(q), s = Math.sin(q); k.tube([[c * 0.6, 0, s * 0.6], [c * 1.25, 0.62, s * 1.25], [c * 1.6, -0.7, s * 1.6]], 0.085, i % 2 ? steel : inky, 5, 0.04); } });
  return done(k);
}
/** Relic: silver hair swept back with cables in it, stubble over a steel jaw, green code goggles, a worn long coat, an old keyboard. */
function relic(): Sculpt {
  const k = new Sculpt(), t = trousers(k, legs(), { w: 1.02 }); belt(k, t.seat, leather, brass, [0.86]); boot(k, { up: boots(), mid: { c: '#6e4229' }, lace: { c: '#a89878' }, shaft: 0.24 }); body(k, { c: '#5f6a54' }, { ribbed: true });
  const c = coat(k, top(), { hem: 0.4, lining: { c: '#4a3640' }, open: [0.5, 0.74], w: 1.04, crease: 1.3 }); edges(k, c, seam(), 0.01); both((s) => { const u = (d: number) => (s > 0 ? d : 1 - d); k.pocket(c, u(0.17), 0.5, 0.11, 0.12, 0.024, top({ c: '#e0d8d0' }), brass); k.plate(c, u(0.13), 0.84, 0.075, 0.14, 0.014, top({ c: '#e8e0d8', r: 0.006 }), undefined, s * 0.35); });
  collar(k, top({ c: '#e8e0d8' }), { lining: { c: '#4a3640' }, h: 0.085, r: 0.108, open: 0.7, flare: 1.42 }); const a = sleeves(k, top(), { w: 1.02, cuff: top({ c: '#c8c0b8' }), crease: 1.3 }); hands(k); k.strap(a[-1], [[0, 0.45], [0.25, 0.45], [0.5, 0.45], [0.75, 0.45], [0.999, 0.45]], 0.026, 0.005, seam({ glow: '#505050' }), 12); keyboard(k);
  face(k, 'relic', { iris: '#4a5a6a', eye: '#3dff8a', brow: hair({ c: '#a8a4a0' }) }, () => { swept(k, undefined, 1.6); k.at([0, 0, 0.09], () => goggles(k, 0, glow({ c: '#3a9a5a', glow: '#4a6a50', gloss: 0.8 }), leather, brass, 0.037), [-0.12, 0, 0]); for (const [x, i] of [[-0.075, 0], [0.085, 1], [0.05, 2]] as const) k.pipe([[x, 0.05, 0.155], [x * 1.25, 0.14, 0.09], [x * 1.1, 0.16, -0.04], [x, 0.13, -0.2]], 0.0075, i === 1 ? inky : seam({ glow: '#8c8c8c' }), 5); });
  return done(k);
}
/** Glitch: a violet mohawk over a shaved side, a lit visor over the eyes, a cropped yellow jacket, a cyber arm, a tablet throwing a screen. */
function glitch(): Sculpt {
  const k = new Sculpt(), t = trousers(k, legs(), { w: 0.9, crease: 0.7 }); belt(k, t.seat, seam({ glow: '#5a3050' }), steel, [0.84]); boot(k, { up: boots({ c: '#e8e0f0' }), mid: { c: PAL.magenta, glow: '#8a2070' }, toe: { c: '#efe6da' }, lace: seam(), shaft: 0.27 }); both((s) => { for (const v of [0.2, 0.26]) k.strap(t[s], [[0, v], [0.25, v], [0.5, v], [0.75, v], [0.999, v]], 0.014, 0.004, v < 0.25 ? seam() : inky, 13); });
  const b = body(k, { c: '#2a2438' }, { w: 0.94 }); k.plate(b, 0, 0.6, 0.06, 0.05, 0.005, glow()); const j = coat(k, top(), { hem: 1.1, lining: { c: '#2a2438' }, open: [0.5, 0.72], w: 1.0, rings: 11 }); edges(k, j, seam(), 0.012); both((s) => k.pocket(j, s > 0 ? 0.16 : 0.84, 0.36, 0.08, 0.07, 0.018, top({ c: '#e8d8b8' }), steel)); k.strap(j, [[0.18, 0.72], [0.3, 0.74], [0.5, 0.74], [0.7, 0.74], [0.82, 0.72]], 0.02, 0.005, inky, 14);
  collar(k, top(), { lining: { c: PAL.magenta, glow: '#5a1648' }, h: 0.12, open: 0.52, flare: 1.36 }); sleeves(k, top(), { w: 1.02, cuff: seam({ glow: '#5c5c5c' }), only: 1 }); sleeves(k, top(), { w: 1.0, short: true, only: -1, bare: steel }); steelArm(k, -1, seam()); hands(k, skin(), { steelOn: -1, size: 1 });
  tablet(k, () => { k.box(-0.07, -0.06, 0, 0.07, 0.12, 0.012, { ...inky, under: true }); k.box(-0.06, -0.05, 0.01, 0.06, 0.11, 0.015, glow({ glow: '#8a8a8a' })); k.at([0, 0.03, 0.13], () => { k.box(-0.085, -0.055, -0.002, 0.085, 0.055, 0.002, glow({ glow: '#4a4a4a', under: true })); for (let i = 0; i < 4; i++) k.box(-0.07, 0.03 - i * 0.022, -0.006, -0.02 + ((i * 7) % 4) * 0.024, 0.038 - i * 0.022, 0.006, glow({ under: true })); }, [0.9, 0, 0]); });
  face(k, 'glitch', { iris: '#8a3a9c' }, () => { mohawk(k); visor(k, 0.002, glow({ glow: '#d8d8d8', gloss: 0.7 }), inky, 1.15, 0.024); both((s) => k.drum([s * 0.112, 0.024, -0.055], [s * 0.118, 0.024, -0.055], 0.012, brass, 8)); });
  return done(k);
}
/** Static: a screen for a face under rabbit-ear aerials, a lime jacket with pink glyphs, a dish on the back, a radio in the hand. */
function staticMesh(): Sculpt {
  const k = new Sculpt(), t = trousers(k, legs(), { w: 1.04 }); belt(k, t.seat, inky, steel, [0.14, 0.85]); boot(k, { up: boots(), mid: trim(), toe: { c: '#efe6da' }, lace: { c: '#efe6da' }, shaft: 0.21 }); knees(k, t, inky); body(k, { c: '#2a2438' }, { ribbed: true }); roll(k, { c: '#2a2438' }, 0.074);
  const j = coat(k, top(), { lining: { c: '#2a2438' }, open: [0.36, 0.6], w: 1.06 }); edges(k, j, seam(), 0.012); both((s) => { const u = (d: number) => (s > 0 ? d : 1 - d); for (const [a, v, w, h] of [[0.13, 0.62, 0.05, 0.012], [0.13, 0.57, 0.03, 0.012], [0.17, 0.595, 0.012, 0.05], [0.22, 0.6, 0.026, 0.026]]) k.plate(j, u(a), v, w, h, 0.005, seam({ glow: '#ffffff' })); k.pocket(j, u(0.14), 0.26, 0.085, 0.1, 0.02, top({ c: '#e4e8c8' }), steel); }); for (const [u, v] of [[0.42, 0.6], [0.5, 0.56], [0.58, 0.62]]) k.plate(j, u, v, 0.04, 0.04, 0.005, seam());
  collar(k, top(), { lining: seam({ glow: '#5a2a44' }), h: 0.08, open: 0.5 }); const a = sleeves(k, top(), { w: 1.05, cuff: { c: '#2a2438' } }); hands(k, inky); k.plate(a[1], 0.25, 0.22, 0.05, 0.05, 0.006, seam());
  pack(k, { c: '#4c3f68' }, null, 0.28, 0.33, 1.03); k.box(-0.08, 0.262, 1.07, 0.08, 0.278, 1.17, seam({ glow: '#ffffff' })); k.pipe([[0.06, 0.2, 1.34], [0.08, 0.24, 1.55]], 0.011, steel, 6); dish(k, [0.09, 0.25, 1.58], [0.25, -0.35, 0.8], 0.15, { c: '#f0e6d2' }, trim(), glow());
  tablet(k, () => { k.box(-0.036, -0.06, 0, 0.036, 0.09, 0.04, { c: '#d9a23c', r: 0.008 }); k.box(-0.026, 0.02, 0.034, 0.026, 0.075, 0.045, glow({ glow: '#9a9a9a' })); for (const x of [-0.016, 0.016]) k.drum([x, -0.025, 0.036], [x, -0.025, 0.05], 0.012, inky, 8); k.tube([[0.024, 0.085, 0.02], [0.03, 0.27, 0.02]], 0.0045, steel, 5, 0.003); });
  // The helmet: an old television with rounded corners. Its face is drawn in light.
  k.b = B.chest; k.drum([0, 0.015, 1.4], [0, 0.012, 1.5], 0.058, rubber, 12); k.b = B.head; k.at([0, -0.004, 1.606], () => {
    k.box(-0.142, -0.12, -0.115, 0.142, 0.14, 0.165, { c: '#efe4cc', r: 0.04, hi: 0.3, foot: 0.85, under: true }); k.box(-0.122, -0.148, -0.092, 0.122, -0.1, 0.142, { ...inky, r: 0.018 }); k.box(-0.104, -0.156, -0.074, 0.104, -0.146, 0.124, { c: '#12302a', glow: '#0c2a24' });
    both((s) => { k.box(s * 0.05 - 0.019, -0.163, 0.016, s * 0.05 + 0.019, -0.154, 0.076, glow()); k.drum([s * 0.138, 0.014, 0.014], [s * 0.166, 0.014, 0.014], 0.05, trim(), 14); k.drum([s * 0.164, 0.014, 0.014], [s * 0.17, 0.014, 0.014], 0.03, inky, 12); aerial(k, [s * 0.03, 0.04, 0.16], [s * 0.15, 0.09, 0.38], seam({ glow: '#ffffff' }), 0.006); });
    k.pipe([[-0.052, -0.158, -0.022], [-0.02, -0.158, -0.042], [0.02, -0.158, -0.042], [0.052, -0.158, -0.022]], 0.0065, glow(), 5); if (finest() >= 1) for (let i = 0; i < 6; i++) k.box(-0.1, -0.1575, -0.06 + i * 0.032, 0.1, -0.155, -0.057 + i * 0.032, { c: '#2a6a58', glow: '#123830' }); k.box(-0.05, -0.02, 0.16, 0.05, 0.08, 0.18, { ...inky, r: 0.01 }); k.box(0.06, 0.02, 0.16, 0.11, 0.08, 0.172, trim());
  });
  return done(k);
}
/** One mesh per hacker, by cast.ts key. */
export const CREW: Record<Hacker['key'], () => Sculpt> = { cipher, tinker, oracle, riot, relic, glitch, static: staticMesh, moth, relay };
