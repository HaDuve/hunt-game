// The rest of the traffic, in tiles (8 to a cell) with +x forward, like van.ts: a small round car people have made their own, the
// same car as a cab, a cargo bike with its rider, and the pigeons. Paint comes from the palette slots, so one model does every colour.
import { Clay, type Paint, type V3 } from './clay';
import { SLOT } from './people';
import { PAL } from './look';

const W = '#ffffff';
/** Extra bones of the car: a loaded roof rack and a pair of tail fins, each folded away on the cars that don't have them. */
export const CAR = { body: 0, rack: 1, fins: 2 } as const;
export const BIRD = { body: 0, head: 1, wingL: 2, wingR: 3 } as const;

/** A wheel on the side `s` at (x, y): arch shadow, soft tyre, a dished cap. */
function wheel(k: Clay, x: number, y: number, z: number, s: number, r: number) {
  k.at([x, y, z], () => {
    k.lathe(0, 0, [[r * 1.24, -0.04], [r * 1.3, 0.1], [r * 1.24, 0.22], [0, 0.22]], { c: PAL.ink, foot: 0.9, hi: 0 }, 20);
    k.lathe(0, 0, [[r, 0], [r * 1.05, 0.26], [r * 0.88, 0.34], [r * 0.6, 0.34]], { c: '#17121f', foot: 0.9, hi: 0 }, 20);
    k.lathe(0, 0, [[r * 0.63, 0.31], [r * 0.56, 0.39], [r * 0.24, 0.35], [r * 0.2, 0.42], [0, 0.43]], { c: PAL.cream, gloss: 0.5, foot: 0.8 }, 14);
  }, [s * Math.PI / 2, 0, 0]);
}

/** The city car: a bubble on wheels, wide-eyed, two-tone, with a lit sill. `cab`: checkers, a roof lantern and a meter light. */
export function carMesh(cab = false): Clay {
  const k = new Clay(); k.b = CAR.body;
  const body = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.top, foot: 0.7, gloss: 0.3, ...o }), roof = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.trim, foot: 0.85, gloss: 0.3, ...o });
  // Lower body: a rounded nose, a soft shoulder, a short tail.
  k.slab([[-2.2, 0.36], [2.15, 0.36], [2.38, 0.55], [2.42, 0.95], [2.2, 1.22], [1.5, 1.36], [0.9, 1.42], [-1.6, 1.44], [-2.2, 1.34], [-2.42, 1.05], [-2.4, 0.55]], -1.04, 1.04, body({ hi: 0.4 }), 0.24);
  k.slab([[-2.44, 0.26], [2.4, 0.26], [2.5, 0.36], [2.46, 0.58], [-2.48, 0.58]], -1.08, 1.08, { c: PAL.plum, foot: 0.7, hi: 0.3 }, 0.08);
  // Bonnet: a raised centre, a scoop.
  k.slab([[1.0, 1.36], [2.1, 1.18], [2.12, 1.27], [1.0, 1.5]], -0.52, 0.52, body({ c: '#f0ecf6', hi: 0.3 }), 0.06); k.box(1.25, 1.36, -0.2, 1.6, 1.47, 0.2, { c: PAL.plumMid, r: 0.03 });
  // The bubble: dark glass all round, a pale roof on slim pillars.
  k.slab([[-1.72, 1.36], [1.12, 1.36], [0.5, 2.16], [0.2, 2.3], [-1.1, 2.32], [-1.4, 2.18]], -0.88, 0.88, { c: PAL.glassDark, gloss: 1, foot: 0.85, hi: 0.5 }, 0.16);
  k.slab([[-1.4, 2.16], [0.5, 2.14], [0.3, 2.34], [0.05, 2.42], [-1.0, 2.44], [-1.26, 2.36]], -0.86, 0.86, roof({ hi: 0.35 }), 0.12);
  for (const s of [-1, 1]) {
    for (const [a, b] of [[[1.14, 1.4], [0.42, 2.2]], [[-0.42, 1.4], [-0.42, 2.2]], [[-1.74, 1.4], [-1.36, 2.2]]] as const) k.tube([[a[0], a[1], s * 0.9], [b[0], b[1], s * 0.84]], 0.065, roof(), 5);
    // Glass sheen, door seam, handle, sill light, wing mirror.
    k.panel([0.1, 1.5, s * 0.895], [0.3, 1.5, s * 0.895], [-0.02, 2.1, s * 0.895], [-0.22, 2.1, s * 0.895], { c: '#9fc4dc', gloss: 1, out: [0, 0, s] });
    for (const x of [0.92, -0.42]) k.box(x - 0.02, 0.62, s * 1.035 - 0.02, x + 0.02, 1.36, s * 1.035 + 0.02, { c: PAL.plum, r: 0.01 });
    k.box(-0.26, 1.12, s * 1.06 - 0.04, 0.02, 1.2, s * 1.06 + 0.04, { c: PAL.steelLight, r: 0.03, gloss: 0.8 });
    k.box(-1.0, 0.6, s * 1.06 - 0.03, 1.0, 0.66, s * 1.06 + 0.03, { c: W, slot: SLOT.glow, glow: W, r: 0.01, foot: 1 });
    if (cab) for (let i = 0; i < 12; i++) for (const r of [0, 1]) k.box(-1.85 + i * 0.31, 0.78 + r * 0.14, s * 1.045 - 0.02, -1.54 + i * 0.31, 0.92 + r * 0.14, s * 1.045 + 0.02, { c: (i + r) % 2 ? PAL.ink : PAL.cream, r: 0.005 });
    else k.box(-2.0, 0.98, s * 1.03 - 0.03, 1.9, 1.06, s * 1.03 + 0.03, roof({ r: 0.02 }));
    k.box(0.72, 1.42, s * 1.12 - 0.1, 0.9, 1.62, s * 1.12 + 0.1, body({ r: 0.05, under: true }));
    for (const x of [-1.45, 1.45]) wheel(k, x, 0.46, s * 0.86, s, 0.45);
    // Big round eyes and stacked tail lamps.
    k.at([2.3, 1.0, s * 0.7], () => { k.lathe(0, 0, [[0.29, -0.12], [0.3, 0.08], [0.23, 0.12]], { c: PAL.steelLight, gloss: 0.9 }, 14); k.lathe(0, 0, [[0.23, 0.07], [0.17, 0.14], [0, 0.16]], { c: W, slot: SLOT.skin, glow: W, foot: 1 }, 12); }, [0, 0, -Math.PI / 2 + 0.12]);
    k.box(-2.48, 0.82, s * 0.78 - 0.16, -2.36, 1.14, s * 0.78 + 0.16, { c: W, slot: SLOT.hair, glow: W, foot: 1, r: 0.05 });
  }
  // A smiling grille, plate, windscreen sheen and wipers.
  k.bend([[2.47, 0.82, -0.4], [2.5, 0.72, 0], [2.47, 0.82, 0.4]], 0.05, { c: PAL.steelLight, gloss: 0.8 }, 6, 5); k.box(2.44, 0.38, -0.26, 2.52, 0.55, 0.26, { c: PAL.cream, r: 0.02 });
  k.panel([1.1, 1.46, -0.5], [1.1, 1.46, -0.22], [0.56, 2.12, 0.02], [0.56, 2.12, -0.26], { c: '#9fc4dc', gloss: 1, out: [1, 1, 0] }); 
  k.panel([-1.74, 1.5, -0.2], [-1.74, 1.5, 0.2], [-1.5, 2.1, 0.45], [-1.5, 2.1, 0.05], { c: '#6f93b4', gloss: 1, out: [-1, 0.4, 0] });
  if (cab) {
    k.box(-0.75, 2.4, -0.62, -0.15, 2.48, 0.62, { c: PAL.ink, r: 0.03 }); k.box(-0.68, 2.46, -0.56, -0.22, 2.82, 0.56, { c: PAL.amber, glow: '#ffb52e', r: 0.09, hi: 0.2, foot: 1 });
    for (let i = 0; i < 4; i++) for (const x of [-0.7, -0.2]) k.box(x - 0.012, 2.56, -0.42 + i * 0.23, x + 0.012, 2.72, -0.3 + i * 0.23, { c: PAL.ink, r: 0.005 });
    k.tube([[-1.1, 2.4, 0.6], [-1.45, 3.3, 0.68]], 0.022, { c: PAL.ink }, 4, 0.014); k.ball(-1.46, 3.32, 0.68, 0.05, 0.05, 0.05, { c: PAL.magenta, glow: PAL.magenta }, 6, 4);
    return k;
  }
  // Someone is always moving house: a rack with a suitcase, a rolled rug and a plant.
  k.b = CAR.rack;
  for (const s of [-1, 1]) { k.tube([[-1.15, 2.6, s * 0.66], [0.25, 2.6, s * 0.66]], 0.04, { c: PAL.steel }, 5); for (const x of [-1.0, 0.1]) k.tube([[x, 2.4, s * 0.66], [x, 2.6, s * 0.66]], 0.035, { c: PAL.steel }, 5); }
  k.box(-1.05, 2.6, -0.55, -0.2, 2.95, 0.12, { c: PAL.wood, r: 0.07, hi: 0.3 }); for (const x of [-0.9, -0.4]) k.box(x, 2.6, -0.57, x + 0.08, 2.97, 0.14, { c: PAL.woodDark, r: 0.01 });
  k.tube([[-1.3, 2.72, 0.42], [0.45, 2.72, 0.42]], 0.15, { c: PAL.tealLight, hi: 0.3 }, 9, 0.15, true); for (const x of [-0.9, 0.1]) k.tube([[x, 2.72, 0.42], [x + 0.08, 2.72, 0.42]], 0.162, { c: PAL.cream }, 9);
  k.lathe(0.12, -0.28, [[0.16, 2.6], [0.22, 2.85], [0, 2.84]], { c: PAL.clay }, 9); for (let i = 0; i < 6; i++) k.ball(0.12 + Math.cos(i * 1.05) * 0.16, 2.98 + (i % 2) * 0.12, -0.28 + Math.sin(i * 1.05) * 0.16, 0.15, 0.17, 0.15, { c: i % 2 ? PAL.leaf : PAL.leafLight }, 6, 5);
  // The street racer's version: fins and a lit bar across the tail.
  k.b = CAR.fins;
  for (const s of [-1, 1]) k.slab([[-2.5, 1.3], [-1.7, 1.36], [-2.05, 1.62], [-2.62, 1.98]], s * 0.8 - 0.05, s * 0.8 + 0.05, roof(), 0.02);
  k.box(-2.64, 1.9, -0.95, -2.2, 1.98, 0.95, roof({ r: 0.03, under: true })); k.box(-2.68, 1.91, -0.8, -2.62, 1.97, 0.8, { c: W, slot: SLOT.glow, glow: W, r: 0.01, foot: 1 });
  return k;
}

/** A courier on a cargo bike: fat tyres, a lit frame, a warm box on the back, and a rider leaning into it. One rigid piece. */
export function bikeMesh(): Clay {
  const k = new Clay(); k.b = 0;
  const paint = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.top, foot: 0.9, gloss: 0.3, ...o }), coat = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.legs, foot: 0.8, r: 0.06, ...o }), skin: Paint = { c: W, slot: SLOT.boots, foot: 0.9 }, dark: Paint = { c: PAL.plum, foot: 0.8, r: 0.04, hi: 0.3 };
  for (const x of [-0.68, 0.7]) k.at([x, 0.36, 0], () => {
    const ring: V3[] = Array.from({ length: 17 }, (_, i) => [Math.cos(i * Math.PI / 8) * 0.3, Math.sin(i * Math.PI / 8) * 0.3, 0]);
    k.tube(ring, 0.07, { c: '#17121f', hi: 0 }, 6); k.tube(ring.map((p) => [p[0] * 0.78, p[1] * 0.78, 0] as V3), 0.024, { c: W, slot: SLOT.glow, glow: W, foot: 1 }, 4);
    for (const s of [-1, 1]) k.at([0, 0, s * 0.03], () => k.lathe(0, 0, [[0.09, 0], [0.06, 0.03], [0, 0.035]], { c: PAL.steelLight }, 8), [s * Math.PI / 2, 0, 0]);
  });
  // Frame, saddle, bars, lamp.
  k.tube([[-0.68, 0.36, 0], [-0.1, 0.36, 0], [0.5, 0.86, 0]], 0.055, paint(), 7); k.tube([[-0.1, 0.36, 0], [-0.28, 0.9, 0], [-0.68, 0.36, 0]], 0.045, paint(), 6); k.tube([[0.7, 0.36, 0], [0.48, 1.02, 0]], 0.05, paint(), 6);
  k.box(-0.42, 0.88, -0.1, -0.12, 0.96, 0.1, dark); k.tube([[0.46, 1.04, -0.26], [0.48, 1.06, 0], [0.46, 1.04, 0.26]], 0.03, { c: PAL.ink }, 5); k.ball(0.62, 0.92, 0, 0.08, 0.08, 0.08, { c: W, slot: SLOT.skin, glow: W, foot: 1 }, 8, 6);
  // The insulated box, tail lamp and flag.
  k.box(-1.05, 0.72, -0.3, -0.48, 1.24, 0.3, { c: PAL.plumMid, r: 0.06, hi: 0.35 }); k.box(-1.065, 0.9, -0.31, -0.465, 1.02, 0.31, { c: W, slot: SLOT.trim, r: 0.03 }); k.box(-1.07, 1.1, -0.2, -1.04, 1.16, 0.2, { c: W, slot: SLOT.hair, glow: W, foot: 1, r: 0.01 });
  k.tube([[-0.98, 1.2, 0.24], [-1.06, 2.05, 0.26]], 0.014, { c: PAL.steel }, 4); k.panel([-1.05, 1.86, 0.26], [-1.05, 2.04, 0.26], [-1.36, 1.94, 0.3], [-1.36, 1.92, 0.3], { c: PAL.clay, under: true, out: [0, 0.3, 1] });
  // The rider: one leg down the stroke, one up; a rounded back; arms to the bars; a helmet with a lit band.
  for (const [s, kx, ky, fx, fy] of [[-1, 0.2, 0.7, -0.02, 0.24], [1, 0.26, 0.92, 0.04, 0.54]] as const) { k.tube([[-0.24, 0.98, s * 0.09], [kx, ky, s * 0.13], [fx, fy, s * 0.13]], 0.085, dark, 7, 0.065, true); k.box(fx - 0.08, fy - 0.1, s * 0.13 - 0.06, fx + 0.17, fy + 0.02, s * 0.13 + 0.06, { c: PAL.cream, r: 0.03 }); }
  k.bend([[-0.26, 0.98, 0], [-0.2, 1.26, 0], [0.02, 1.52, 0]], 0.21, coat(), 7, 10, 0.18, true); k.bend([[-0.42, 1.06, 0], [-0.36, 1.32, 0], [-0.14, 1.56, 0]], 0.06, { c: W, slot: SLOT.glow, glow: W, foot: 1 }, 6, 5);
  for (const s of [-1, 1]) { k.bend([[0.02, 1.48, s * 0.2], [0.2, 1.24, s * 0.27], [0.44, 1.08, s * 0.22]], 0.07, coat({ c: '#e4dce8' }), 6, 7, 0.055, true); k.ball(0.45, 1.08, s * 0.22, 0.06, 0.055, 0.06, skin, 6, 5); }
  k.ball(0.14, 1.78, 0, 0.17, 0.18, 0.17, skin, 12, 9); for (const s of [-1, 1]) k.ball(0.295, 1.79, s * 0.065, 0.02, 0.034, 0.026, { c: '#1c1226' }, 6, 5);
  k.ball(0.1, 1.86, 0, 0.2, 0.17, 0.2, { c: W, slot: SLOT.trim, foot: 0.8, gloss: 0.4 }, 14, 8); k.tube([[0.28, 1.85, -0.12], [0.31, 1.86, 0], [0.28, 1.85, 0.12]], 0.035, { c: PAL.ink }, 5); k.bend([[0.24, 1.95, 0], [0.08, 2.045, 0], [-0.1, 1.95, 0]], 0.022, { c: W, slot: SLOT.glow, glow: W, foot: 1 }, 6, 4);
  k.bend([[0.0, 1.63, 0.1], [-0.1, 1.62, 0], [-0.3, 1.66, -0.06], [-0.55, 1.6, 0.02]], 0.05, { c: W, slot: SLOT.trim }, 6, 6, 0.03, true);
  return k;
}

/** A pigeon, plump and a bit cross. Figure units (1/75 cell), feet at 0. */
export function birdMesh(): Clay {
  const k = new Clay(), grey: Paint = { c: W, slot: SLOT.top, foot: 0.75 }, dark: Paint = { c: W, slot: SLOT.trim, foot: 0.8 };
  k.b = BIRD.body;
  k.ball(-0.2, 2.2, 0, 2.1, 1.45, 1.35, grey, 12, 8); k.ball(1.1, 2.7, 0, 1.15, 1.35, 1.05, { c: '#6f8f96', foot: 0.8, gloss: 0.6 }, 10, 7);
  k.slab([[-1.6, 2.2], [-1.4, 2.8], [-3.7, 2.3], [-3.8, 2.0]], -0.7, 0.7, dark, 0.1); for (const s of [-1, 1]) k.tube([[0.1, 1.0, s * 0.45], [0.3, 0, s * 0.5]], 0.14, { c: PAL.clay }, 4);
  k.b = BIRD.head;
  k.ball(1.7, 4.3, 0, 0.95, 0.95, 0.85, { ...grey, c: '#c8c4d4' }, 10, 7); k.lathe(1.35, 0, [[0.95, 2.9], [0.98, 3.2], [0.75, 3.8]], { c: '#8a6ca6', gloss: 0.7 }, 10);
  k.at([2.55, 4.15, 0], () => k.lathe(0, 0, [[0.28, 0], [0, 0.85]], { c: PAL.amber }, 6), [0, 0, -Math.PI / 2 - 0.2]); for (const s of [-1, 1]) { k.ball(2.1, 4.5, s * 0.72, 0.26, 0.28, 0.14, { c: '#ff9a4a', foot: 1 }, 7, 5); k.ball(2.16, 4.5, s * 0.82, 0.12, 0.14, 0.08, { c: '#1c1226' }, 5, 4); }
  for (const s of [-1, 1]) { k.b = s < 0 ? BIRD.wingL : BIRD.wingR; k.at([-0.3, 2.8, s * 1.0], () => { k.ball(0, 0, s * 1.4, 1.35, 0.22, 1.7, { ...grey, c: '#dcd8e4', under: true }, 9, 5); k.ball(-0.7, -0.04, s * 1.9, 1.0, 0.2, 1.5, { ...dark, under: true }, 8, 5); }); }
  return k;
}
