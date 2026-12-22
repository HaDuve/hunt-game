// The corp's hunters in the comic-chrome look: the Warden, a faceless wall of plates over a black suit that eight kits recolour and
// refit (actors.ts KIT), and the Marshal, who leads them bareheaded in white with a steel jaw and a shock lance (every nemesis).
import * as THREE from 'three';
import type { Paint, V3 } from './clay';
import { done } from './crew';
import { B, glow, legs, top, trim } from './people';
import { PAL } from './look';
import { Sculpt, type Loft } from './sculpt';
import { aerial, belt, body, boot, both, face, hands, inky, onHead, rubber, sleeves, steel, trousers } from './wear';

const plateOf = (o: Partial<Paint> = {}): Paint => top({ gloss: 0.45, hi: 0.4, ...o });
/** A shell of armour round part of a limb: an open loft turned to sit where it should. */
const shell = (k: Sculpt, path: V3[], rad: [number, number][], o: Paint, gap: number, bone?: (p: THREE.Vector3) => number, seg = 14) => k.loft(path, rad, o, { rings: 6, seg, gap, solid: 0.012, lining: rubber, n: 2.6, bone, front: [0, 1, 0] });
/** Everything both of them wear from the neck down. */
function armour(k: Sculpt) {
  const suit = legs({ gloss: 0.15 }), t = trousers(k, suit, { w: 0.94, crease: 0.6, seam: false }); belt(k, t.seat, inky, trim({ gloss: 0.7 }), [0.12, 0.2, 0.8, 0.88]); boot(k, { up: rubber, toe: plateOf(), mid: inky, cuff: inky, shaft: 0.21, big: 1.08 });
  both((s) => {
    const x = s * 0.11, leg = s > 0 ? B.legL : B.legR, shin = s > 0 ? B.shinL : B.shinR;
    // Thigh plate, knee cup with an amber face, shin guard with a red tube down it.
    k.b = leg; const th = shell(k, [[x * 0.97, -0.008, 0.755], [x, -0.012, 0.67], [x, -0.012, 0.565]], [[0.104, 0.112], [0.109, 0.116], [0.094, 0.1]], plateOf(), 0.75); k.strap(th, [[0.46, 0.78], [0.54, 0.78]], 0.03, 0.005, { c: '#e0962a' }, 9);
    k.b = shin; k.ball(x, -0.066, 0.482, 0.068, 0.056, 0.078, plateOf({ foot: 0.8 }), 14, 9); k.ball(x, -0.106, 0.48, 0.034, 0.025, 0.044, trim({ gloss: 0.6 }), 10, 7); k.drum([x, -0.128, 0.48], [x, -0.137, 0.48], 0.01, steel, 8);
    const sh = shell(k, [[x, 0.0, 0.405], [x, -0.002, 0.32], [x, 0.004, 0.2]], [[0.098, 0.106], [0.101, 0.108], [0.082, 0.092]], plateOf(), 0.7); k.strap(sh, [[0.5, 0.2], [0.5, 0.75]], 0.026, 0.006, inky, 6); k.strap(sh, [[0.5, 0.26], [0.5, 0.68]], 0.01, 0.01, glow(), 5);
  });
  // The waist: hoops of black hose. The chest: one plate, a red V and its lamp.
  k.b = B.chest; k.loft([[0, 0, 0.95], [0, 0, 1.05], [0, 0, 1.15]], [[0.148, 0.108], [0.142, 0.106], [0.155, 0.118]], rubber, { rings: 16, seg: 16, n: 2.3, cap: [false, false], fold: (_u, v) => 0.009 * Math.abs(Math.sin(v * Math.PI * 4)) }); body(k, suit, { w: 0.98 });
  const c = k.loft([[0, -0.002, 1.105], [0, -0.012, 1.17], [0, -0.018, 1.26], [0, -0.004, 1.345], [0, 0.006, 1.395]], [[0.15, 0.12], [0.18, 0.158], [0.2, 0.172], [0.172, 0.138], [0.1, 0.096]], plateOf(), { rings: 12, seg: 20, n: 2.5, cap: [true, false], round: 0.15 });
  both((s) => { const u = (d: number) => (s > 0 ? d : 1 - d); k.strap(c, [[u(0.004), 0.44], [u(0.06), 0.55], [u(0.125), 0.7]], 0.03, 0.01, glow(), 8); k.strap(c, [[u(0.004), 0.38], [u(0.066), 0.5], [u(0.135), 0.66]], 0.012, 0.012, inky, 8); for (const [a, v] of [[0.09, 0.84], [0.17, 0.35]]) k.plate(c, u(a), v, 0.014, 0.014, 0.008, steel); });
  { const { p, n } = k.spot(c, 0, 0.43); k.drum([p.x, p.y, p.z], [p.x + n.x * 0.024, p.y - 0.024, p.z], 0.032, steel, 14); k.drum([p.x, p.y - 0.02, p.z], [p.x, p.y - 0.03, p.z], 0.022, glow(), 12); }
  // The gorget, pauldrons, forearm guards, a power pack with two canisters.
  k.loft([[0, 0.01, 1.37], [0, 0.012, 1.42], [0, 0.016, 1.462]], [[0.106, 0.104], [0.108, 0.108], [0.112, 0.114]], inky, { rings: 4, seg: 16, gap: 0.3, solid: 0.012, lining: rubber });
  sleeves(k, suit, { w: 0.92, crease: 0.7 }); hands(k, { c: '#1b1822', hi: 0.4 }, { size: 1.12 });
  both((s) => { k.b = s > 0 ? B.armL : B.armR; k.at([s * 0.205, 0.004, 1.3], () => { k.ball(0, 0, 0, 0.098, 0.112, 0.095, plateOf({ foot: 0.7 }), 18, 11); k.loft([[-s * 0.02, 0, -0.03], [s * 0.012, 0, -0.085]], [[0.09, 0.105], [0.084, 0.097]], plateOf({ c: '#c8c4d0' }), { rings: 3, seg: 16, round: 0.2 }); k.drum([s * 0.09, -0.02, 0.0], [s * 0.103, -0.02, 0.0], 0.018, trim({ gloss: 0.6 }), 10); }, [0, s * 0.22, 0]);
    k.b = s > 0 ? B.foreL : B.foreR; const g = k.loft([[s * 0.2045, 0.004, 1.035], [s * 0.2045, 0, 0.98], [s * 0.2045, -0.004, 0.905]], [[0.078, 0.084], [0.082, 0.087], [0.066, 0.07]], plateOf(), { rings: 6, seg: 14, n: 2.6, round: 0.25 }); k.strap(g, [[s > 0 ? 0.2 : 0.8, 0.25], [s > 0 ? 0.2 : 0.8, 0.75]], 0.024, 0.006, inky, 5); });
  k.b = B.chest; k.box(-0.12, 0.13, 1.08, 0.12, 0.255, 1.36, { ...inky, r: 0.02, under: true }); both((s) => { k.drum([s * 0.075, 0.25, 1.09], [s * 0.075, 0.25, 1.38], 0.047, plateOf({ c: '#d0ccd8' }), 12); k.drum([s * 0.075, 0.25, 1.3], [s * 0.075, 0.25, 1.325], 0.05, trim({ gloss: 0.7 }), 12); }); k.box(-0.05, 0.27, 1.13, 0.05, 0.3, 1.2, glow());
  aerial(k, [-0.1, 0.22, 1.36], [-0.12, 0.25, 1.86], glow(), 0.0065);
}
/** A torn half cape from the belt at the back, on the prop bone so that it comes with the rank or the kit. */
function cape(k: Sculpt, long: boolean) { k.b = B.prop; const red: Paint = { c: '#7e2233', foot: 0.85 }; k.loft(long ? [[0, 0.03, 0.42], [0, 0.03, 0.9], [0, 0.02, 1.25], [0, 0.015, 1.41]] : [[0, 0.01, 0.4], [0, 0.01, 0.7], [0, 0.0, 0.97]], long ? [[0.33, 0.34], [0.27, 0.28], [0.26, 0.25], [0.125, 0.125]] : [[0.24, 0.23], [0.2, 0.17], [0.165, 0.125]], red, { rings: 12, seg: 18, gap: long ? 2.0 : 1.9, solid: 0.008, lining: { c: '#4a1626' }, fold: (u, v) => 0.018 * (1 - v) * Math.sin(u * 34) }); }
/** Corrugated hoses from the mask round to the pack. */
const hoses = (k: Sculpt) => both((s) => { const P: V3[] = [[s * 0.088, -0.09, -0.07], [s * 0.15, -0.02, -0.09], [s * 0.13, 0.12, -0.1], [s * 0.07, 0.2, -0.17]]; k.loft(P, P.map(() => [0.017, 0.017] as [number, number]), rubber, { front: [0, 0.01, 1], rings: 20, seg: 8, fold: (_u, v) => 0.005 * Math.cos(v * 19 * Math.PI) }); });
/** The Warden. */
export function hunterMesh(): Sculpt {
  const k = new Sculpt(); armour(k);
  // A rifle in the right hand, along the forearm's front.
  k.b = B.foreR; k.toy(() => k.at([0.5, 12.1, 3.05], () => {
    k.box(-2.8, -0.35, -0.36, 2.6, 0.55, 0.36, { ...inky, r: 0.14, under: true }); k.box(-4.6, -0.85, -0.3, -2.7, 0.5, 0.3, { c: '#4c3f68', r: 0.16, hi: 0.35, under: true }); k.tube([[2.5, 0.15, 0], [5.4, 0.15, 0]], 0.2, steel, 8, 0.18, true); k.tube([[4.6, 0.15, 0], [5.5, 0.15, 0]], 0.3, inky, 8, 0.3, true); k.box(-0.8, 0.5, -0.2, 1.3, 0.95, 0.2, { ...inky, r: 0.1 }); k.box(1.28, 0.58, -0.13, 1.42, 0.86, 0.13, glow()); k.box(0.5, -1.7, -0.24, 1.2, -0.3, 0.24, { c: '#33284a', r: 0.12, under: true }); k.box(-2.2, 0.02, 0.33, 2.0, 0.17, 0.42, glow());
  }, [0, 0.1, -0.5]));
  k.b = B.chest; k.drum([0, 0.014, 1.4], [0, 0.012, 1.5], 0.06, rubber, 12);
  // The helmet: a dome, a heavy brow, two slanted eyes, a filter mask, lamps at the ears.
  onHead(k, B.head, () => {
    k.ball(0, 0.012, 0.078, 0.13, 0.156, 0.118, plateOf({ foot: 0.7 }), 22, 14); k.ball(0, 0.03, -0.045, 0.118, 0.128, 0.085, inky, 16, 9);
    k.loft([[0, 0.004, 0.038], [0, 0.004, 0.064], [0, 0.004, 0.092]], [[0.137, 0.168], [0.141, 0.175], [0.133, 0.162]], plateOf({ c: '#dcd8e4' }), { rings: 5, seg: 22, gap: 0, solid: 0.01, cap: [false, false], n: 2.3 });
    k.loft([[0, -0.006, -0.05], [0, -0.006, 0.0], [0, -0.006, 0.045]], [[0.118, 0.144], [0.123, 0.15], [0.127, 0.154]], { c: '#0f0c16', gloss: 0.6 }, { rings: 4, seg: 18, cap: [true, false] });
    both((s) => { const P: V3[] = [[s * 0.012, -0.163, -0.012], [s * 0.05, -0.15, 0.006], [s * 0.093, -0.112, 0.03]]; k.loft(P, [[0.008, 0.008], [0.016, 0.01], [0.01, 0.008]], glow({ power: 1.5 }), { front: [0, -1, 0.1], rings: 6, seg: 6 }); k.drum([s * 0.118, 0.018, -0.004], [s * 0.15, 0.018, -0.004], 0.041, inky, 14); k.drum([s * 0.148, 0.018, -0.004], [s * 0.156, 0.018, -0.004], 0.024, glow(), 12); });
    k.loft([[0, -0.03, -0.09], [0, -0.1, -0.078], [0, -0.158, -0.066], [0, -0.19, -0.062]], [[0.104, 0.062], [0.088, 0.062], [0.058, 0.05], [0.03, 0.032]], { c: '#38323f', gloss: 0.35 }, { front: [0, 0, 1], rings: 7, seg: 14, n: 2.7 }); for (const z of [-0.076, -0.064, -0.052]) k.box(-0.02, -0.207, z - 0.003, 0.02, -0.196, z + 0.003, { c: '#0f0c16' });
    both((s) => { k.drum([s * 0.055, -0.135, -0.078], [s * 0.1, -0.178, -0.092], 0.033, inky, 14); k.drum([s * 0.096, -0.174, -0.091], [s * 0.107, -0.185, -0.095], 0.036, plateOf({ c: '#b0acbc' }), 14); k.drum([s * 0.106, -0.184, -0.0945], [s * 0.111, -0.189, -0.096], 0.025, glow(), 12); }); hoses(k);
  });
  // What the kits add: a crest, a hood, a handler's aerials, a searchlight, a cape, fuel tanks.
  onHead(k, B.hatA, () => { k.loft([[0, -0.15, 0.12], [0, -0.07, 0.186], [0, 0.03, 0.198], [0, 0.13, 0.14]], [[0.014, 0.014], [0.018, 0.022], [0.018, 0.022], [0.013, 0.014]], trim({ gloss: 0.7 }), { front: [0, 0.001, 1], rings: 10, seg: 7, n: 3 }); });
  onHead(k, B.hatB, () => { k.loft([[0, 0.05, -0.2], [0, 0.04, -0.06], [0, 0.02, 0.09], [0, 0.03, 0.18], [0, 0.05, 0.225]], [[0.23, 0.2], [0.152, 0.182], [0.157, 0.192], [0.118, 0.142], [0.03, 0.04]], legs({ c: '#e4dce8', foot: 0.8 }), { rings: 14, seg: 20, gap: (v) => 0.85 - 0.75 * v ** 3, solid: 0.012, lining: { c: '#1a1420' }, fold: (u, v) => 0.01 * Math.sin(u * 30) * (1 - v) }); });
  onHead(k, B.hatC, () => { both((s) => { aerial(k, [s * 0.145, 0.03, 0.02], [s * 0.17, 0.06, s > 0 ? 0.42 : 0.33], glow(), 0.007); k.box(s * 0.14 - 0.02, 0.0, -0.02, s * 0.14 + 0.02, 0.07, 0.06, inky); }); k.box(-0.06, -0.03, 0.17, 0.06, 0.09, 0.215, { ...inky, r: 0.012 }); k.box(-0.04, -0.036, 0.182, 0.04, -0.028, 0.202, glow()); });
  onHead(k, B.hatD, () => { k.box(-0.1, -0.1, 0.13, 0.1, 0.12, 0.205, plateOf({ r: 0.026 })); k.drum([0, -0.1, 0.165], [0, -0.16, 0.16], 0.046, trim({ gloss: 0.7 }), 16, 0.052); k.drum([0, -0.156, 0.16], [0, -0.166, 0.16], 0.042, { c: '#fff0c8', glow: '#ffe0a0' }, 14); both((s) => k.box(s * 0.146 - 0.018, -0.05, -0.04, s * 0.146 + 0.018, 0.07, 0.13, plateOf({ r: 0.012 }))); });
  cape(k, true); k.b = B.charm;
  both((s) => { k.drum([s * 0.115, 0.33, 0.98], [s * 0.115, 0.33, 1.42], 0.082, { c: '#c9583c', gloss: 0.4, hi: 0.3 }, 14); k.drum([s * 0.115, 0.33, 1.41], [s * 0.115, 0.33, 1.47], 0.034, steel, 10); k.drum([s * 0.115, 0.33, 1.14], [s * 0.115, 0.33, 1.2], 0.085, { c: PAL.cream }, 14); }); k.pipe([[-0.115, 0.33, 1.47], [-0.26, 0.2, 1.46], [-0.33, 0.0, 1.2], [-0.27, -0.06, 0.95]], 0.015, rubber, 6);
  return done(k);
}
/** The Marshal: white plates, silver crop, steel jaw, a red eye, and the lance. */
export function marshalMesh(): Sculpt {
  const k = new Sculpt(); armour(k); cape(k, false);
  k.b = B.foreR; k.toy(() => k.at([1.0, 12.2, 3.1], () => {
    k.tube([[0, -9.6, 0], [0, 12.4, 0]], 0.24, inky, 8); k.lathe(0, 0, [[0.3, -10.4], [0.4, -10.2], [0.4, -8.8], [0.26, -8.6]], plateOf(), 10); k.lathe(0, 0, [[0.3, 9.8], [0.52, 10.0], [0.52, 12.0], [0.3, 12.3]], plateOf(), 12); k.lathe(0, 0, [[0.54, 10.6], [0.58, 10.7], [0.58, 10.95], [0.54, 11.05]], trim({ gloss: 0.6 }), 12); for (let i = 0; i < 5; i++) k.lathe(0, 0, [[0.26, -1.2 + i * 0.5], [0.33, -1.1 + i * 0.5], [0.26, -0.95 + i * 0.5]], rubber, 8);
    for (const s of [-1, 1]) k.bend([[0, 12.0, s * 0.3], [0, 12.9, s * 0.95], [0, 14.4, s * 0.95], [0, 15.4, s * 0.35]], 0.19, steel, 8, 6, 0.06); k.tube([[0, 12.2, 0], [0, 14.6, 0]], 0.1, inky, 5); for (const y of [12.9, 13.4, 13.9]) k.tube([[0, y, -0.6], [0, y, 0.6]], 0.09, glow(), 5); k.ball(0, 14.8, 0, 0.2, 0.26, 0.2, glow(), 8, 6);
  }, [0, 0, 0.12]));
  face(k, 'marshal', { iris: '#5a7888', eye: '#ff3a3a', glow: glow(), crop: { c: '#c9c6d0' }, brow: { c: '#4a464e' } }, () => { hoses(k); both((s) => { k.drum([s * 0.104, 0.022, -0.02], [s * 0.13, 0.022, -0.02], 0.03, steel, 12); }); });
  return done(k);
}
export const CORPS = { hunter: hunterMesh, marshal: marshalMesh } as const;
