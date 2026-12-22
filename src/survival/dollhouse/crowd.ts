// The city's people in the comic-chrome look, and what tells one citizen from the next at street size: a cook's apron, a monk's cape, a
// welder's shoulders, and hats, canes, guitars and cameras. Same body and wardrobe as the hackers. Every model carries its extras on
// spare bones (two hats and a prop), folded to nothing on the people who don't wear them, so twelve roles cost six draw calls.
import * as THREE from 'three';
import { finest, type Paint, type V3 } from './clay';
import { done } from './crew';
import { B, JOINT, boots, glow, hair, legs, skin, top, trim } from './people';
import { brush } from './head';
import { PAL } from './look';
import { K, Sculpt, drape, ribs, rumple, sum } from './sculpt';
import { belt, body, bob, boot, both, brass, cans, coat, collar, edges, face, flowing, goggles, hands, inky, knees, leather, lock, onHead, pack, quiff, roll, rubber, scarf, sleeves, sling, steel, steelArm, swept, tails, trousers, visor } from './wear';

const cream: Paint = { c: '#e9dfce', foot: 0.85 };
/** A turned hat on the head: rings of [radius, height above the eye line], a little longer front to back than it is wide. */
const hat = (k: Sculpt, prof: [number, number][], o: Paint, y = 0.026, tip = 0) => k.loft(prof.map(([, z]) => [0, y + tip * (z - 0.1), z] as V3), prof.map(([r]) => [r, r * 1.17] as [number, number]), o, { rings: Math.max(10, prof.length * 2), seg: 22, exact: true, cap: [false, true], round: 0.1, solid: 0, fold: undefined });
/** A brim: a thin flat ring. */
const brim = (k: Sculpt, r: number, z: number, o: Paint, dip = 0.012, y = 0.02) => { const n = 24, P: THREE.Vector3[] = [], F: number[] = []; for (const [g, d] of [[0.62, 0], [1, -dip], [1.01, -dip + 0.007], [0.62, 0.012]]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; P.push(new THREE.Vector3(Math.sin(a) * r * g, y - Math.cos(a) * r * g * 1.1, z + d + 0.012 * Math.sin(a) ** 2 * (g > 0.9 ? 1 : 0))); } for (let q = 0; q < 3; q++) for (let i = 0; i < n; i++) { const a = q * n + i, b = q * n + ((i + 1) % n); F.push(a, b, b + n, a, b + n, a + n); } k.skin(P, F, o, undefined, undefined, undefined, undefined, (i) => new THREE.Vector3(P[i].x * (i >= n && i < 3 * n ? 1 : 0), P[i].y * (i >= n && i < 3 * n ? 1 : 0), i < 2 * n ? -0.2 : 0.2)); };

/** Office workers, press and fixers: a long coat over a roll-neck, a messenger bag. A wide-brimmed hat, a beret, a camera on a strap. */
function citizen(): Sculpt {
  const k = new Sculpt(), t = trousers(k, legs(), { w: 0.97 }); belt(k, t.seat, leather); boot(k, { up: boots(), mid: { c: '#a08a70' }, shaft: 0.13, big: 0.95 });
  const knit = trim({ c: '#e8dcd4' }); body(k, knit, { ribbed: true, w: 0.97 }); roll(k, knit);
  const c = coat(k, top(), { hem: 0.6, lining: top({ c: '#8a8090' }), open: [0.34, 0.6], w: 1 }); edges(k, c, top({ c: '#c4bcc8' }), 0.018);
  both((s) => { k.pocket(c, s > 0 ? 0.16 : 0.84, 0.4, 0.1, 0.1, 0.018, top({ c: '#d8d0d8' }), brass); for (const v of [0.5, 0.6, 0.7]) k.plate(c, s > 0 ? 0.085 : 0.915, v, 0.017, 0.017, 0.007, brass); });
  k.plate(c, 0.13, 0.76, 0.05, 0.03, 0.007, inky, (d) => k.box(-0.018, -0.009, d, 0.018, 0.009, d + 0.004, glow()));
  collar(k, top({ c: '#e4dce4' }), { lining: top({ c: '#a8a0ac' }), h: 0.075, r: 0.106, open: 0.66, flare: 1.45 });
  sleeves(k, top(), { w: 0.98, cuff: top({ c: '#b8b0bc' }) }); hands(k);
  sling(k, leather, -1, 1.06); k.b = B.hips; k.box(-0.27, -0.075, 0.76, -0.185, 0.1, 0.92, { ...leather, r: 0.014 }); k.box(-0.278, -0.02, 0.83, -0.268, 0.04, 0.86, brass);
  face(k, 'relic', { iris: '#5a4a34', plate: false }, () => { quiff(k); k.drum([0.104, 0.02, -0.004], [0.122, 0.02, -0.004], 0.018, inky, 10); k.drum([0.12, 0.02, -0.004], [0.126, 0.02, -0.004], 0.01, glow(), 8); });
  onHead(k, B.hatA, () => { const felt = trim({ c: '#cfc6cc', foot: 0.8 }); brim(k, 0.215, 0.1, felt); hat(k, [[0.138, 0.092], [0.139, 0.15], [0.128, 0.222], [0.1, 0.25]], felt); hat(k, [[0.1425, 0.106], [0.1435, 0.14]], inky); });
  onHead(k, B.hatB, () => { const wool = trim({ foot: 0.8 }); k.at([0, 0, 0], () => { hat(k, [[0.134, 0.09], [0.14, 0.145]], wool); k.ball(-0.018, 0.034, 0.15, 0.166, 0.184, 0.06, wool, 20, 9); k.pipe([[-0.018, 0.04, 0.205], [-0.022, 0.044, 0.232]], 0.006, wool, 5); }); });
  k.b = B.prop; k.box(-0.062, -0.235, 1.1, 0.062, -0.175, 1.19, { ...inky, r: 0.01 }); k.drum([0, -0.23, 1.142], [0, -0.285, 1.142], 0.036, inky, 16); k.drum([0, -0.28, 1.142], [0, -0.291, 1.142], 0.027, { c: '#7ac8e6', gloss: 1, glow: '#28505e' }, 14); k.drum([0, -0.27, 1.142], [0, -0.28, 1.142], 0.038, brass, 16); k.box(-0.05, -0.215, 1.19, -0.015, -0.185, 1.21, steel);
  both((s) => k.pipe([[s * 0.06, -0.2, 1.175], [s * 0.105, -0.17, 1.3], [s * 0.1, -0.05, 1.41], [s * 0.05, 0.1, 1.41]], 0.007, leather, 5));
  return done(k);
}
/** Couriers and buskers: a fat puffer jacket, headphones and a cap, a steel hand. A guitar across the back. */
function jacket(): Sculpt {
  const k = new Sculpt(), t = trousers(k, legs(), { w: 1.08, crease: 1.2 }); belt(k, t.seat, inky, steel, [0.84]); boot(k, { up: cream, toe: trim(), mid: { c: '#ffffff' }, cuff: legs({ c: '#c0b8c0' }), lace: trim(), shaft: 0.13, big: 1.04 }); k.pocket(t[1], 0.24, 0.32, 0.09, 0.12, 0.026, legs({ c: '#d0c8d0' }), steel);
  const puff = (n: number) => (_u: number, v: number) => 0.021 * Math.abs(Math.sin(v * Math.PI * n)) ** 0.6 - 0.006;
  body(k, inky); const j = coat(k, top(), { w: 1.05, open: [0.2, 0.52], lining: trim({ c: '#d8d0d0' }), rings: finest() < 1 ? 14 : 26, crease: 0.4, fold: puff(6) }); edges(k, j, trim(), 0.016);
  k.loft([[0, 0.004, 0.94], [0, 0.004, 0.985]], [[0.17, 0.138], [0.18, 0.148]], inky, { rings: 3, seg: 22, gap: 0.24, solid: 0.008, fold: ribs(0.004, 13) }); k.strap(j, [[0.09, 0.62], [0.16, 0.62], [0.23, 0.62]], 0.05, 0.01, trim(), 6);
  collar(k, top({ c: '#e8e0e4' }), { lining: trim(), h: 0.1, open: 0.36, flare: 1.4 });
  const a = sleeves(k, top(), { w: 1.12, cuff: inky, crease: 0.6 }); for (const v of [0.2, 0.36, 0.52, 0.68, 0.84]) both((s) => k.strap(a[s], [[0, v], [0.25, v], [0.5, v], [0.75, v], [0.999, v]], 0.008, -0.001, top({ c: '#8a8290' }), 12)); hands(k, skin(), { steelOn: -1 });
  face(k, 'glitch', { iris: '#4a6a3a' }, () => { swept(k); cans(k, trim(), glow()); });
  // The cap: its peak forward, a lit tab on the crown. It is a hat so that a busker can go without.
  onHead(k, B.hatA, () => { hat(k, [[0.128, 0.076], [0.129, 0.14], [0.108, 0.2], [0.04, 0.222]], trim()); brush(k, [[0, -0.09, 0.092], [0, -0.16, 0.096], [0, -0.225, 0.08]], 0.09, (q) => 1 - 0.35 * q * q, trim({ c: '#c0b8bc' }), 0.09, 8); });
  onHead(k, B.hatB, () => { hat(k, [[0.13, 0.066], [0.133, 0.1], [0.122, 0.18], [0.05, 0.225]], trim()); });
  // The guitar.
  k.b = B.prop; k.frame(new THREE.Matrix4().makeRotationY(0.5).setPosition(0, 0.23, 1.16), () => {
    const wood: Paint = { c: PAL.wood, gloss: 0.5, hi: 0.3 }; for (const [z, r] of [[-0.14, 0.15], [0.055, 0.112]]) { k.drum([0, -0.045, z], [0, 0.045, z], r, wood, 20); k.drum([0, 0.043, z], [0, 0.05, z], r * 0.93, { c: PAL.woodLight, hi: 0.3 }, 20); }
    k.drum([0, 0.049, -0.03], [0, 0.053, -0.03], 0.04, inky, 14); k.box(-0.022, 0.03, 0.12, 0.022, 0.056, 0.5, { c: PAL.woodDark }); k.box(-0.034, 0.024, 0.49, 0.034, 0.052, 0.59, { c: PAL.woodLight, r: 0.008 }); k.box(-0.045, 0.05, -0.21, 0.045, 0.06, -0.19, inky); if (finest() >= 1) for (const x of [-0.012, -0.004, 0.004, 0.012]) k.pipe([[x, 0.062, -0.2], [x, 0.062, 0.52]], 0.0014, steel, 3);
  });
  return done(k);
}
/** Knitwear and a full skirt, a bag, long hair: a straw sun hat or a knitted bobble hat. */
function skirt(): Sculpt {
  const k = new Sculpt(); trousers(k, { c: '#2f2a3c', foot: 0.8 }, { w: 0.78, end: 0.24, crease: 0.4, seam: false }); boot(k, { up: boots(), mid: { c: '#c9b090' }, cuff: trim(), lace: trim(), shaft: 0.27, big: 0.92 });
  const s1 = k.loft([[0, 0.004, 0.5], [0, 0.004, 0.7], [0, 0.002, 0.88], [0, 0, 1.03]], [[0.265, 0.25], [0.222, 0.205], [0.176, 0.15], [0.134, 0.105]], legs(), { rings: 13, seg: 34, exact: true, bone: tails(B.hips), cap: [false, false], solid: 0.006, lining: legs({ c: '#7a7280' }), fold: (u, v) => 0.017 * (1 - v) * Math.abs(Math.sin(u * 17 * Math.PI)) - 0.004 }); for (const v of [0.1, 0.16]) k.strap(s1, Array.from({ length: 17 }, (_, i) => [i / 16 - 0.0001 * i, v] as const), 0.013, 0.004, trim(), 34);
  const knit = top(); body(k, knit, { ribbed: true, w: 1.02 }); roll(k, top({ c: '#dcd4d8' })); k.loft([[0, 0.004, 0.97], [0, 0.002, 1.03]], [[0.16, 0.124], [0.152, 0.116]], top({ c: '#c8c0c8' }), { rings: 4, seg: 28, exact: true, fold: ribs(0.005, 14), cap: [false, false] });
  scarf(k, (h) => trim({ c: h }), { tail: 1 }); sleeves(k, knit, { w: 1.02, cuff: top({ c: '#c8c0c8' }), crease: 1.1 }); hands(k);
  sling(k, leather, 1, 1.03); k.b = B.hips; k.box(0.19, -0.07, 0.76, 0.275, 0.11, 0.93, { c: '#8a5238', r: 0.016, hi: 0.35 }); k.box(0.27, -0.07, 0.85, 0.284, 0.11, 0.935, { c: '#6a3c2c', r: 0.006 }); k.box(0.282, 0.0, 0.84, 0.29, 0.04, 0.87, brass);
  face(k, 'moth', { iris: '#4a7a5a', plate: false }, () => { flowing(k, undefined, -0.2); k.drum([-0.122, 0.0, -0.05], [-0.13, 0, -0.05], 0.012, glow(), 8); });
  onHead(k, B.hatA, () => { const straw: Paint = { c: '#dcb673', foot: 0.85 }; brim(k, 0.24, 0.1, straw, 0.03); hat(k, [[0.134, 0.095], [0.133, 0.15], [0.118, 0.2], [0.05, 0.226]], straw); hat(k, [[0.1365, 0.108], [0.1365, 0.14]], trim()); });
  onHead(k, B.hatB, () => { const o = trim(), r = (z: number, g: number) => [g, g * 1.15] as [number, number]; k.loft([[0, 0.022, 0.07], [0, 0.026, 0.12]], [r(0, 0.138), r(0, 0.139)], trim({ c: '#ded6da' }), { rings: 4, seg: 28, exact: true, cap: [false, false], fold: ribs(0.007, 14) }); k.loft([[0, 0.026, 0.11], [0, 0.03, 0.17], [0, 0.036, 0.215], [0, 0.04, 0.235]], [r(0, 0.13), r(0, 0.118), r(0, 0.072), r(0, 0.02)], o, { rings: 9, seg: 28, exact: true, cap: [false, true], fold: ribs(0.005, 14) }); k.ball(0, 0.04, 0.262, 0.043, 0.043, 0.04, cream, 12, 8); });
  return done(k);
}
/** Cooks, medics and ripperdocs: Bao's bib apron over rolled sleeves, a towel, a steel arm. A riveted cap with a lamp; loupes on the brow. */
function apron(): Sculpt {
  const k = new Sculpt(), bib = trim({ c: '#efe6da', foot: 0.85 }); trousers(k, legs(), { w: 1.0, end: 0.27 }); boot(k, { up: boots(), mid: { c: '#d9a23c' }, cuff: boots({ c: '#c8c0c0' }), shaft: 0.3, big: 1.08 });
  const b = body(k, top(), { w: 1.13 }); void b; k.loft([[0, 0.012, 1.385], [0, 0.012, 1.425]], [[0.084, 0.086], [0.074, 0.076]], top({ c: '#c8c0c4' }), { rings: 3, seg: 18, gap: 0.3, solid: 0.006 });
  // The apron: a sheet wrapped round belly and thighs, a bib above it, a halter, strings tied behind.
  k.b = B.chest; const sheet = k.loft([[0, 0.0, 0.46], [0, -0.004, 0.7], [0, -0.006, 0.95], [0, -0.012, 1.1]], [[0.212, 0.196], [0.206, 0.19], [0.186, 0.166], [0.182, 0.162]], bib, { rings: 14, seg: 20, gap: (v) => Math.PI - 1.75 - 0.05 * v, solid: 0.007, lining: trim({ c: '#b8aca0' }), front: [0, 1, 0], bone: tails(B.chest), fold: sum((u, v) => 0.011 * (1 - v) * Math.sin(u * 27), rumple(0.007, 8, 5)) });
  k.loft([[0, -0.012, 1.09], [0, -0.016, 1.2], [0, -0.012, 1.315]], [[0.184, 0.164], [0.186, 0.168], [0.166, 0.138]], bib, { rings: 6, seg: 12, gap: (v) => Math.PI - 0.95 + 0.25 * v, solid: 0.007, front: [0, 1, 0], fold: rumple(0.004, 8, 6) });
  k.b = B.hips; k.loft([[0, -0.004, 0.985], [0, -0.004, 1.022]], [[0.198, 0.182], [0.198, 0.182]], leather, { rings: 3, seg: 22, n: 2.2 }); k.box(-0.026, -0.202, 0.983, 0.026, -0.182, 1.024, brass); k.b = B.chest;
  both((s) => k.pipe([[s * 0.085, -0.15, 1.31], [s * 0.095, -0.08, 1.385], [s * 0.07, 0.06, 1.42], [0, 0.09, 1.41]], 0.0095, leather, 6));
  k.box(-0.06, -0.2, 1.1, 0.055, -0.178, 1.2, trim({ c: '#cfc2b4', r: 0.008 })); for (const [x, h, c] of [[-0.035, 0.05, PAL.steelLight], [-0.008, 0.07, '#c9562c'], [0.022, 0.045, '#35a8a0']] as const) k.pipe([[x, -0.19, 1.18], [x + 0.004, -0.192, 1.2 + h]], 0.0075, { c }, 6);
  // A towel over the left shoulder, a pouch of bottles at the hip.
  k.loft([[0.11, -0.185, 1.1], [0.115, -0.168, 1.26], [0.112, -0.05, 1.4], [0.11, 0.08, 1.385], [0.105, 0.15, 1.24]], Array.from({ length: 5 }, () => [0.05, 0.009] as [number, number]), cream, { front: [0, -0.5, 0.8], rings: 14, seg: 14, n: 4, fold: ribs(0.003, 9) });
  k.b = B.hips; k.box(0.185, -0.12, 0.9, 0.255, 0.02, 0.985, { ...leather, r: 0.01 }); k.drum([0.22, -0.085, 0.98], [0.22, -0.085, 1.05], 0.022, { c: '#c8302c', gloss: 0.4 }, 10, 0.017); k.drum([0.22, -0.03, 0.98], [0.22, -0.03, 1.04], 0.021, { c: '#dca83a', gloss: 0.4 }, 10, 0.016);
  sleeves(k, top(), { w: 1.12, short: true }); both((s) => { k.loft([[s * 0.212, 0.008, 1.15], [s * 0.212, 0.008, 1.115]], [[0.092, 0.097], [0.092, 0.097]], legs({ c: '#d8e8e4' }), { rings: 3, seg: 14, round: 0.2, bone: () => (s > 0 ? B.armL : B.armR) }); }); steelArm(k, 1, glow()); hands(k, skin(), { steelOn: 1, size: 1.1 });
  k.b = B.foreR; k.loft([[-JOINT.shZ / K, -0.002, 1.0], [-JOINT.shZ / K, -0.004, 0.915]], [[0.048, 0.05], [0.04, 0.043]], cream, { rings: 7, seg: 12, fold: (_u, v) => 0.003 * Math.abs(Math.sin(v * 13)) }); void sheet;
  face(k, 'bao', { iris: '#5a3a20', eye: '#ffb23a', glow: glow(), brow: hair() }, () => {
    // White hair round the sides, a moustache that hangs past the mouth, a small beard.
    for (let i = 0; i < 9; i++) { const a = -1.75 + (3.5 * i) / 8, s = Math.sin(a), c = Math.cos(a); lock(k, [[s * 0.1, 0.02 + c * 0.108, 0.105], [s * 0.112, 0.022 + c * 0.12, 0.05], [s * 0.1, 0.022 + c * 0.106, -0.02 - 0.03 * Math.max(0, c)]], 0.03, 0.013, hair({ c: i % 2 ? '#ffffff' : '#c8c0c4' }), 0.5, i); }
    both((s) => { for (const d of [0, 1]) lock(k, [[s * 0.004, -0.137, -0.052 - d * 0.004], [s * 0.028, -0.138, -0.056 - d * 0.005], [s * 0.053, -0.118, -0.082 - d * 0.006], [s * (0.06 - d * 0.006), -0.108, -0.13 + d * 0.014]], 0.0165, 0.013, hair({ c: d ? '#d0c8cc' : '#ffffff' }), 0.3, s + d * 3); lock(k, [[s * 0.008, -0.118, -0.096], [s * 0.009, -0.126, -0.12], [s * 0.002, -0.12, -0.18]], 0.018, 0.013, hair({ c: '#ece4e8' }), 0.2, s + 9); });
  });
  onHead(k, B.hatA, () => { const red: Paint = { c: '#8e2436', gloss: 0.25, foot: 0.8 }; hat(k, [[0.128, 0.062], [0.14, 0.085], [0.142, 0.13], [0.118, 0.186], [0.06, 0.214]], red); hat(k, [[0.136, 0.058], [0.141, 0.078]], { c: '#5e1626' }); if (finest() >= 1) for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + 0.22; k.ball(Math.sin(a) * 0.141, 0.026 - Math.cos(a) * 0.165, 0.07, 0.006, 0.006, 0.006, cream, 6, 4); } k.drum([0, -0.125, 0.088], [0, -0.152, 0.09], 0.028, brass, 14); k.drum([0, -0.15, 0.09], [0, -0.157, 0.09], 0.021, glow(), 12); });
  onHead(k, B.hatB, () => { k.ball(0, 0.03, 0.088, 0.112, 0.145, 0.092, hair(), 16, 9); goggles(k, 0.09, glow({ gloss: 0.8 }), leather, steel, 0.034); });
  return done(k);
}
/** Nobles and cyber monks: a long robe under a cape with a lit clasp. A tall hat and cane, or a hood. */
function robe(): Sculpt {
  const k = new Sculpt(); trousers(k, { c: '#2a2434' }, { w: 0.85, crease: 0.4, seam: false }); boot(k, { up: boots(), mid: brass, shaft: 0.2, big: 0.95 });
  const g = coat(k, top(), { hem: 0.2, open: [0.16, 0.42], w: 0.96, flare: 0.75, lining: top({ c: '#8a8290' }) }); edges(k, g, trim(), 0.024); body(k, trim({ c: '#e8dcd4' })); k.b = B.chest; k.loft([[0, 0.004, 0.99], [0, 0.004, 1.06]], [[0.184, 0.15], [0.184, 0.15]], trim(), { rings: 4, seg: 20, fold: (_u, v) => 0.004 * Math.abs(Math.sin(v * 9)) }); k.box(-0.03, -0.17, 1.0, 0.03, -0.146, 1.05, brass);
  sleeves(k, top(), { w: 1.12, cuff: trim() }); hands(k, skin(), { steelOn: -1 });
  k.loft([[0, 0.012, 0.96], [0, 0.01, 1.15], [0, 0.008, 1.3], [0, 0.012, 1.405]], [[0.305, 0.225], [0.29, 0.215], [0.235, 0.17], [0.108, 0.108]], trim(), { rings: 12, seg: 26, gap: (v) => 0.75 - 0.4 * v, solid: 0.008, lining: trim({ c: '#7a7078' }), bone: () => B.chest, fold: sum((u, v) => 0.013 * (1 - v) * Math.sin(u * 44), rumple(0.005, 7, 2)) });
  collar(k, trim({ c: '#e8e0e4' }), { lining: top(), h: 0.09, open: 0.5, flare: 1.35 }); k.drum([0, -0.115, 1.372], [0, -0.135, 1.366], 0.026, brass, 14); k.drum([0, -0.134, 1.366], [0, -0.141, 1.364], 0.018, glow(), 12); both((s) => k.pipe([[s * 0.024, -0.122, 1.37], [s * 0.07, -0.1, 1.385]], 0.007, brass, 5));
  for (let i = 0; i < 7; i++) { const q = i / 6 - 0.5; k.ball(q * 0.17, -0.162 - 0.016 * (1 - 4 * q * q), 1.31 - 0.15 * (1 - 4 * q * q), 0.012, 0.012, 0.012, i === 3 ? glow() : brass, 8, 6); }
  face(k, 'marshal', { iris: '#5a4030', eye: '#ffc24a', glow: glow(), crop: hair() });
  onHead(k, B.hatA, () => { const silk: Paint = { c: '#33284a', gloss: 0.5, foot: 0.8 }; brim(k, 0.185, 0.1, silk, -0.006); hat(k, [[0.124, 0.092], [0.121, 0.2], [0.13, 0.36], [0.126, 0.372]], silk); hat(k, [[0.1275, 0.108], [0.1265, 0.146]], trim()); k.box(-0.02, -0.136, 0.108, 0.02, -0.118, 0.15, brass); });
  onHead(k, B.hatB, () => { k.loft([[0, 0.05, -0.2], [0, 0.036, -0.07], [0, 0.016, 0.08], [0, 0.026, 0.17], [0, 0.05, 0.215]], [[0.215, 0.185], [0.138, 0.158], [0.142, 0.176], [0.108, 0.13], [0.03, 0.04]], trim({ foot: 0.8 }), { rings: 14, seg: 22, gap: (v) => 0.82 - 0.72 * v ** 3, solid: 0.012, lining: trim({ c: '#5a5058' }), fold: (u, v) => 0.008 * Math.sin(u * 30) * (1 - v) }); });
  k.b = B.prop; k.toy(() => { k.tube([[0, -12.1, 0], [0, 0.8, 0]], 0.24, { c: '#2a1c20', gloss: 0.5 }, 8); k.ball(0, 1.15, 0, 0.55, 0.55, 0.55, glow({ gloss: 1 }), 12, 8); k.lathe(0, 0, [[0.26, 0.3], [0.42, 0.45], [0.42, 0.75], [0.3, 0.85]], brass, 12); k.lathe(0, 0, [[0.3, -12.2], [0.3, -11.3]], brass, 9); });
  return done(k);
}
/** Welders and brawlers: a barrel chest in a padded vest, big bare arms, a tool belt. A welding mask pushed up; a headband; a spanner. */
function brawn(): Sculpt {
  const k = new Sculpt(), t = trousers(k, legs(), { w: 1.14, crease: 1.2, end: 0.22 }); belt(k, t.seat, leather, brass, [0.14, 0.24, 0.8, 0.88]); boot(k, { up: boots(), toe: steel, mid: { c: '#a08a70' }, cuff: inky, lace: trim(), shaft: 0.25, big: 1.14 }); knees(k, t, leather, trim());
  body(k, { c: '#ded4c4', foot: 0.85 }, { w: 1.2, ribbed: true }); const v = coat(k, top(), { w: 1.17, open: [0.4, 0.68], lining: trim({ c: '#c8c0c0' }), fold: (_u, q) => 0.012 * Math.abs(Math.sin(q * 5 * Math.PI)) }); edges(k, v, trim(), 0.02); both((s) => { k.pocket(v, s > 0 ? 0.13 : 0.87, 0.3, 0.095, 0.09, 0.026, top({ c: '#cfc6cc' }), brass); k.pocket(v, s > 0 ? 0.14 : 0.86, 0.62, 0.08, 0.07, 0.022, top({ c: '#cfc6cc' }), brass); });
  collar(k, trim({ c: '#e8dcd4' }), { h: 0.07, r: 0.115, open: 0.7, flare: 1.4 });
  both((s) => { const bone = (p: THREE.Vector3) => (p.z > JOINT.elbowY / K ? (s > 0 ? B.armL : B.armR) : s > 0 ? B.foreL : B.foreR), x = (s * JOINT.shZ) / K; const arm = k.loft([[s * 0.165, 0.006, 1.345], [s * 0.208, 0.008, 1.285], [s * 0.214, 0.004, 1.17], [x, 0.006, 1.055], [x, -0.002, 0.985], [x, -0.004, 0.9]], [[0.07, 0.074], [0.081, 0.084], [0.07, 0.074], [0.054, 0.056], [0.06, 0.062], [0.04, 0.042]], skin(), { rings: 14, seg: 14, bone, round: 0.5 }); for (const q of [0.3, 0.36]) k.strap(arm, [[0, q], [0.25, q], [0.5, q], [0.75, q], [0.999, q]], 0.012, 0.002, { c: '#3a3048' }, 14); k.strap(arm, [[0, 0.86], [0.25, 0.86], [0.5, 0.86], [0.75, 0.86], [0.999, 0.86]], 0.062, 0.006, leather, 14); }); steelArm(k, 1, glow()); hands(k, { c: '#4a3830' }, { steelOn: 1, size: 1.2 });
  k.b = B.chest; k.loft([[0, 0.02, 1.36], [0, 0.016, 1.47]], [[0.09, 0.086], [0.068, 0.072]], skin({ c: '#d8c8c4' }), { rings: 4, seg: 12 });
  face(k, 'relay', { iris: '#4a5a34', plate: false, beard: hair({ c: '#c8bcb8' }) }, () => { k.ball(0, 0.03, 0.084, 0.101, 0.133, 0.088, hair({ c: '#a89ca0' }), 18, 10); for (let i = 0; i < 9; i++) { const q = i / 8; lock(k, [[0, -0.095 + 0.12 * q, 0.14 + 0.03 * Math.sin(q * 3)], [0, -0.115 + 0.145 * q, 0.185 + 0.02 * Math.sin(q * 3)], [0, -0.07 + 0.17 * q, 0.215 - 0.03 * q]], 0.04, 0.026, hair({ c: i % 2 ? '#ffffff' : '#c0b4b8' }), 0.5, i); } });
  onHead(k, B.hatA, () => { hat(k, [[0.124, 0.072], [0.126, 0.106]], inky); k.frame(new THREE.Matrix4().makeRotationX(-1.0).setPosition(0, -0.066, 0.146), () => { k.loft([[0, 0.03, -0.12], [0, 0.0, -0.05], [0, 0.0, 0.05], [0, 0.03, 0.13]], [[0.07, 0.05], [0.112, 0.08], [0.118, 0.084], [0.085, 0.06]], { c: '#5b6078', gloss: 0.6, sway: 1 }, { rings: 9, seg: 18, n: 2.8, round: 0.3 }); k.box(-0.07, -0.094, 0.0, 0.07, -0.072, 0.055, inky); k.box(-0.06, -0.1, 0.008, 0.06, -0.09, 0.047, glow()); }); });
  onHead(k, B.hatB, () => { hat(k, [[0.123, 0.074], [0.125, 0.112]], trim()); for (const x of [-0.02, 0.02]) lock(k, [[x, 0.165, 0.09], [x * 1.6, 0.2, 0.04], [x * 2.4, 0.2, -0.06]], 0.02, 0.006, trim({ c: '#e0d8d8' }), 0.7, x * 50); });
  k.b = B.prop; k.toy(() => { k.tube([[-3.4, 0, 0], [3.4, 0, 0]], 0.36, steel, 8); for (const s of [-1, 1]) k.box(3.2, -0.95 * s - 0.36, -0.32, 5.1, -0.95 * s + 0.36, 0.32, { ...steel, r: 0.1, under: true }); k.box(2.9, -1.2, -0.32, 3.7, 1.2, 0.32, { ...steel, r: 0.12, under: true }); k.tube([[-3.5, 0, 0], [-0.6, 0, 0]], 0.46, { c: '#c9562c' }, 8); });
  return done(k);
}
export const CROWD = { citizen, jacket, skirt, apron, robe, brawn } as const;
export type Citizenry = keyof typeof CROWD;
/** How each role of cast.ts dresses: the bodies it comes in, and which extras. Uncast people take any of the first three. */
type Dress = { kind: Citizenry; hat?: 'hatA' | 'hatB'; prop?: 'chest' | 'cane' | 'tool' };
const WEAR: Record<string, readonly Dress[]> = {
  office: [{ kind: 'citizen' }, { kind: 'skirt' }, { kind: 'citizen', hat: 'hatB' }], courier: [{ kind: 'jacket', hat: 'hatA' }, { kind: 'jacket' }], medic: [{ kind: 'apron' }, { kind: 'apron', hat: 'hatB' }],
  cook: [{ kind: 'apron', hat: 'hatA' }], ripper: [{ kind: 'apron', hat: 'hatB' }], welder: [{ kind: 'brawn', hat: 'hatA', prop: 'tool' }],
  press: [{ kind: 'citizen', hat: 'hatB', prop: 'chest' }, { kind: 'citizen', prop: 'chest' }], fixer: [{ kind: 'citizen', hat: 'hatA' }], noble: [{ kind: 'robe', hat: 'hatA', prop: 'cane' }, { kind: 'skirt', hat: 'hatA' }],
  busker: [{ kind: 'jacket', prop: 'chest' }, { kind: 'skirt', hat: 'hatB' }], monk: [{ kind: 'robe', hat: 'hatB' }], brawler: [{ kind: 'brawn', hat: 'hatB' }, { kind: 'brawn' }],
};
const PLAIN: readonly Dress[] = [{ kind: 'citizen' }, { kind: 'jacket' }, { kind: 'skirt' }];
export const dressOf = (role: string | undefined, seed: number): Dress => { const l = (role && WEAR[role]) || PLAIN; return l[Math.floor(seed * 91.7) % l.length]; };
