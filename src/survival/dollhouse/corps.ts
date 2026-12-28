// The corp's hunters in the comic-chrome look: a real riot officer each (folk.ts) in a helmet, red goggles and a red-lit gas mask, whom eight
// kits recolour and refit (actors.ts KIT), and the Marshal, who leads them bareheaded in white with a red cape and a shock lance (every nemesis).
import type { Paint, V3 } from './clay';
import type { Cast } from './crew';
import { lay } from './crew';
import type { Fit } from './fit';
import { ARM, B, glow, legs, top, trim } from './people';
import { PAL } from './look';
import type { Sculpt } from './sculpt';
import { aerial, both, gasmask, goggles, inky, rubber, steel } from './wear';

const plateOf = (o: Partial<Paint> = {}): Paint => top({ gloss: 0.45, hi: 0.4, ...o });
/** What both of them carry on top of the uniform: shoulder and knee plates, a red lamp and lit seams on the chest, a power pack. */
function armour(k: Sculpt, f: Fit) {
  both((s) => {
    k.b = s > 0 ? B.armL : B.armR; const a = f.limb(s, 1.27);
    k.at([a.x + s * 0.012, a.y, 1.305], () => { k.ball(0, 0, 0, 0.078, 0.094, 0.082, plateOf({ foot: 0.7 }), 18, 11); k.loft([[-s * 0.016, 0, -0.03], [s * 0.01, 0, -0.075]], [[0.073, 0.088], [0.07, 0.083]], plateOf({ c: '#c8c4d0' }), { rings: 3, seg: 16, round: 0.2 }); k.drum([s * 0.07, -0.02, 0.0], [s * 0.084, -0.02, 0.0], 0.016, trim({ gloss: 0.6 }), 10); }, [0, s * 0.22, 0]);
    f.on(k, [s * 0.11, -0.5, 0.495], [0, 1, 0], () => { lay(k, 0.105, 0.14, 0.03, plateOf()); lay(k, 0.05, 0.07, 0.04, trim({ gloss: 0.6 })); }); for (const v of [0.55, 0.44]) f.cuff(k, s, v, 0.018, 0.005, inky, true);
    f.line(k, [[s * 0.02, 1.17], [s * 0.07, 1.2], [s * 0.125, 1.27]], 0.022, 0.006, glow()); f.cuff(k, s, 1.13, 0.02, 0.005, glow());
  });
  f.front(k, 0, 1.17, () => { k.drum([0, 0, 0], [0, 0, 0.024], 0.034, steel, 14); k.drum([0, 0, 0.022], [0, 0, 0.032], 0.024, glow(), 12); });
  k.b = B.chest; k.box(-0.13, 0.12, 1.06, 0.13, 0.225, 1.36, { ...inky, r: 0.02, hi: 0.35, under: true }); both((s) => k.drum([s * 0.065, 0.235, 1.09], [s * 0.065, 0.235, 1.33], 0.042, plateOf(), 12)); k.box(-0.02, 0.222, 1.12, 0.02, 0.236, 1.31, glow());
}
/** A torn half cape from the belt at the back, on the prop bone so that it comes with the rank or the kit. */
function cape(k: Sculpt, long: boolean) { k.b = B.prop; const red: Paint = { c: '#7e2233', foot: 0.85 }; k.loft(long ? [[0, 0.03, 0.42], [0, 0.03, 0.9], [0, 0.02, 1.25], [0, 0.015, 1.41]] : [[0, 0.01, 0.4], [0, 0.01, 0.7], [0, 0.0, 0.97]], long ? [[0.33, 0.34], [0.27, 0.28], [0.26, 0.25], [0.125, 0.125]] : [[0.24, 0.23], [0.2, 0.17], [0.165, 0.125]], red, { rings: 12, seg: 18, gap: long ? 2.0 : 1.9, solid: 0.008, lining: { c: '#4a1626' }, fold: (u, v) => 0.018 * (1 - v) * Math.sin(u * 34) }); }
/** Corrugated hoses from the mask round to the pack. */
const hoses = (k: Sculpt) => both((s) => { const P: V3[] = [[s * 0.088, -0.09, -0.07], [s * 0.15, -0.02, -0.09], [s * 0.13, 0.12, -0.1], [s * 0.07, 0.2, -0.17]]; k.loft(P, P.map(() => [0.017, 0.017] as [number, number]), rubber, { front: [0, 0.01, 1], rings: 20, seg: 8, fold: (_u, v) => 0.005 * Math.cos(v * 19 * Math.PI) }); });
/** The Warden. `masked`: with the filter mask and the hats; without, everything from the neck down (an officer's portrait, bust.ts). */
function hunter(k: Sculpt, f: Fit, masked = true) {
  armour(k, f);
  // A rifle in the right hand, along the forearm's front; on the back while they climb.
  k.b = ARM; k.toy(() => k.at([0.5, 12.1, 3.05], () => {
    k.box(-2.8, -0.35, -0.36, 2.6, 0.55, 0.36, { ...inky, r: 0.14, under: true }); k.box(-4.6, -0.85, -0.3, -2.7, 0.5, 0.3, { c: '#4c3f68', r: 0.16, hi: 0.35, under: true }); k.tube([[2.5, 0.15, 0], [5.4, 0.15, 0]], 0.2, steel, 8, 0.18, true); k.tube([[4.6, 0.15, 0], [5.5, 0.15, 0]], 0.3, inky, 8, 0.3, true); k.box(-0.8, 0.5, -0.2, 1.3, 0.95, 0.2, { ...inky, r: 0.1 }); k.box(1.28, 0.58, -0.13, 1.42, 0.86, 0.13, glow()); k.box(0.5, -1.7, -0.24, 1.2, -0.3, 0.24, { c: '#33284a', r: 0.12, under: true }); k.box(-2.2, 0.02, 0.33, 2.0, 0.17, 0.42, glow());
  }, [0, 0.1, -0.5]));
  if (masked) {
    // Nobody has seen their eyes: red lenses, a filter mask, lamps at the ears.
    f.eyes(k, () => { gasmask(k, { c: '#38323f', gloss: 0.35 }, glow(), plateOf({ c: '#b0acbc' })); goggles(k, 0.006, glow({ power: 1.3 }), rubber, { c: '#1a1622', gloss: 0.5 }, 0.037); hoses(k); }, 0.9);
    // What the kits add: a crest, a hood, a handler's aerials, a searchlight, a cape, fuel tanks.
    const top_ = (b: number, draw: () => void) => f.hat(k, draw, b, 0.84);
    top_(B.hatA, () => { k.loft([[0, -0.15, 0.12], [0, -0.07, 0.186], [0, 0.03, 0.198], [0, 0.13, 0.14]], [[0.014, 0.014], [0.018, 0.022], [0.018, 0.022], [0.013, 0.014]], trim({ gloss: 0.7 }), { front: [0, 0.001, 1], rings: 10, seg: 7, n: 3 }); });
    top_(B.hatB, () => { k.loft([[0, 0.05, -0.2], [0, 0.04, -0.06], [0, 0.02, 0.09], [0, 0.03, 0.18], [0, 0.05, 0.225]], [[0.23, 0.2], [0.152, 0.182], [0.157, 0.192], [0.118, 0.142], [0.03, 0.04]], legs({ c: '#e4dce8', foot: 0.8 }), { rings: 14, seg: 20, gap: (v) => 0.85 - 0.75 * v ** 3, solid: 0.012, lining: { c: '#1a1420' }, fold: (u, v) => 0.01 * Math.sin(u * 30) * (1 - v) }); });
    top_(B.hatC, () => { both((s) => { aerial(k, [s * 0.145, 0.03, 0.02], [s * 0.17, 0.06, s > 0 ? 0.42 : 0.33], glow(), 0.007); k.box(s * 0.14 - 0.02, 0.0, -0.02, s * 0.14 + 0.02, 0.07, 0.06, inky); }); k.box(-0.06, -0.03, 0.17, 0.06, 0.09, 0.215, { ...inky, r: 0.012 }); k.box(-0.04, -0.036, 0.182, 0.04, -0.028, 0.202, glow()); });
    top_(B.hatD, () => { k.box(-0.1, -0.1, 0.13, 0.1, 0.12, 0.205, plateOf({ r: 0.026 })); k.drum([0, -0.1, 0.165], [0, -0.16, 0.16], 0.046, trim({ gloss: 0.7 }), 16, 0.052); k.drum([0, -0.156, 0.16], [0, -0.166, 0.16], 0.042, { c: '#fff0c8', glow: '#ffe0a0' }, 14); both((s) => k.box(s * 0.146 - 0.018, -0.05, -0.04, s * 0.146 + 0.018, 0.07, 0.13, plateOf({ r: 0.012 }))); });
  }
  cape(k, true); k.b = B.charm;
  both((s) => { k.drum([s * 0.115, 0.33, 0.98], [s * 0.115, 0.33, 1.42], 0.082, { c: '#c9583c', gloss: 0.4, hi: 0.3 }, 14); k.drum([s * 0.115, 0.33, 1.41], [s * 0.115, 0.33, 1.47], 0.034, steel, 10); k.drum([s * 0.115, 0.33, 1.14], [s * 0.115, 0.33, 1.2], 0.085, { c: PAL.cream }, 14); }); k.pipe([[-0.115, 0.33, 1.47], [-0.26, 0.2, 1.46], [-0.33, 0.0, 1.2], [-0.27, -0.06, 0.95]], 0.015, rubber, 6);
}
/** The Marshal: white plates, a grey crop, a red-lit mask, and the lance. */
function marshal(k: Sculpt, f: Fit) {
  armour(k, f); cape(k, true);
  k.b = ARM; k.toy(() => k.at([1.0, 12.2, 3.1], () => {
    k.tube([[0, -9.6, 0], [0, 12.4, 0]], 0.24, inky, 8); k.lathe(0, 0, [[0.3, -10.4], [0.4, -10.2], [0.4, -8.8], [0.26, -8.6]], plateOf(), 10); k.lathe(0, 0, [[0.3, 9.8], [0.52, 10.0], [0.52, 12.0], [0.3, 12.3]], plateOf(), 12); k.lathe(0, 0, [[0.54, 10.6], [0.58, 10.7], [0.58, 10.95], [0.54, 11.05]], trim({ gloss: 0.6 }), 12); for (let i = 0; i < 5; i++) k.lathe(0, 0, [[0.26, -1.2 + i * 0.5], [0.33, -1.1 + i * 0.5], [0.26, -0.95 + i * 0.5]], rubber, 8);
    for (const s of [-1, 1]) k.bend([[0, 12.0, s * 0.3], [0, 12.9, s * 0.95], [0, 14.4, s * 0.95], [0, 15.4, s * 0.35]], 0.19, steel, 8, 6, 0.06); k.tube([[0, 12.2, 0], [0, 14.6, 0]], 0.1, inky, 5); for (const y of [12.9, 13.4, 13.9]) k.tube([[0, y, -0.6], [0, y, 0.6]], 0.09, glow(), 5); k.ball(0, 14.8, 0, 0.2, 0.26, 0.2, glow(), 8, 6);
  }, [0, 0, 0.12]));
  f.eyes(k, () => { gasmask(k, plateOf({ c: '#d8d4dc' }), glow(), steel); hoses(k); both((s) => k.drum([s * 0.1, 0.016, -0.004], [s * 0.128, 0.016, -0.004], 0.03, steel, 12)); k.drum([0.041, -0.112, 0.002], [0.043, -0.14, 0.004], 0.026, steel, 12, 0.023); k.drum([0.043, -0.137, 0.004], [0.043, -0.145, 0.004], 0.018, glow({ power: 1.4 }), 12); }, 0.86);
  f.hat(k, () => k.loft([[0, -0.15, 0.12], [0, -0.07, 0.17], [0, 0.03, 0.18], [0, 0.13, 0.13]], [[0.014, 0.014], [0.018, 0.022], [0.018, 0.022], [0.013, 0.014]], { c: '#7e2233' }, { front: [0, 0.001, 1], rings: 10, seg: 7, n: 3 }), B.hatA);
}
export const CORPS: Record<'hunter' | 'marshal', Cast> = { hunter: { who: 'hunter', gear: (k, f) => hunter(k, f) }, marshal: { who: 'marshal', gear: marshal } };
/** A named officer with the helmet off: the same uniform and kit, no mask and no hat. */
export const UNMASKED: Cast = { who: 'hunter', gear: (k, f) => hunter(k, f, false) };
