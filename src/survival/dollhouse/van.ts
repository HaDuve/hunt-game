// The courier van, in tiles (8 to a cell) with +x forward: a kei van, short and tall like a loaf, retrofitted by its owner.
import { Clay, type Paint } from './clay';
import { SLOT } from './people';
import { PAL } from './look';

/** Its bones: the van, its two back doors and a cab door (each modelled from its hinge), and what stands open: `hull` is the closed body,
 *  `bed` the same body hollow, with its load room, which takes its place while the back doors move (actors.ts). `x`, `z`: the hinges;
 *  stowaway.ts VAN_BODY has the same measures. */
export const VAN = { body: 0, rearL: 1, rearR: 2, bed: 3, cab: 4, seat: 5, hull: 6, bones: 7, rear: { x: -2.79, z: 1.08 }, door: { x: 1.8, z: -1.2 } } as const;
/** `shut`: only the van as it stands with everything shut (its outline). */
export function vanMesh(shut = false): Clay {
  const k = new Clay(), W = '#ffffff';
  const body = (o: Partial<Paint> = {}): Paint => ({ c: '#e6e2ea', slot: SLOT.top, foot: 0.7, gloss: 0.25, ...o }), stripe = (o: Partial<Paint> = {}): Paint => ({ c: W, slot: SLOT.trim, foot: 0.85, gloss: 0.25, ...o });
  // Loaf-shaped side profile: a snub nose, a raked screen, a high soft roof.
  const loaf: [number, number][] = [[-2.75, 0.42], [2.45, 0.42], [2.75, 0.6], [2.78, 1.05], [2.6, 1.32], [2.05, 1.5], [1.45, 2.42], [1.2, 2.55], [-2.5, 2.62], [-2.75, 2.45]];
  k.b = VAN.hull; k.slab(loaf, -1.18, 1.18, body({ hi: 0.35 }), 0.2); k.b = VAN.body;
  // Bumper skirt and wheel arches.
  k.slab([[-2.88, 0.32], [2.86, 0.32], [2.92, 0.42], [2.9, 0.72], [-2.9, 0.72]], -1.24, 1.24, { c: PAL.plum, foot: 0.7, hi: 0.3 }, 0.08);
  for (const x of [-1.7, 1.65]) for (const s of [-1, 1]) {
    k.at([x, 0.5, s * 1.0], () => {
      k.lathe(0, 0, [[0.62, -0.02], [0.68, 0.12], [0.66, 0.28], [0, 0.28]], { c: PAL.plum, foot: 0.9, hi: 0 }, 22);
      k.lathe(0, 0, [[0.5, 0.0], [0.53, 0.3], [0.44, 0.37], [0.3, 0.37]], { c: '#17121f', foot: 0.9, hi: 0 }, 22);
      k.lathe(0, 0, [[0.31, 0.34], [0.27, 0.41], [0.1, 0.38], [0.09, 0.44], [0, 0.45]], { c: PAL.steelLight, gloss: 0.6, foot: 0.8 }, 16);
    }, [s * Math.PI / 2, 0, 0]);
  }
  // Windscreen and side glass: dark, glossy, with a pale reflection.
  const glass: Paint = { c: PAL.glassDark, gloss: 1, foot: 0.8 }, front: Paint = { ...glass, out: [1, 1, 0] }, sheen: Paint = { c: '#9fc4dc', gloss: 1 };
  k.panel([2.03, 1.58, -0.98], [2.03, 1.58, 0.98], [1.53, 2.36, 0.9], [1.53, 2.36, -0.9], front, [1.5, 1.5, 0.9, 0.9]);
  k.panel([2.05, 1.62, -0.6], [2.05, 1.62, -0.3], [1.56, 2.34, 0.05], [1.56, 2.34, -0.3], { ...sheen, out: [1, 1, 0] }); k.panel([2.05, 1.62, -0.15], [2.05, 1.62, -0.05], [1.56, 2.34, 0.3], [1.56, 2.34, 0.2], { ...sheen, out: [1, 1, 0] });
  k.bend([[2.12, 1.6, 0.1], [1.9, 1.98, 0.55]], 0.03, { c: PAL.ink }, 2, 4);
  for (const s of [-1, 1]) {
    k.at([0, 0, 0], () => {
      k.panel([0.55, 1.5, s * 1.195], [1.82, 1.5, s * 1.195], [1.34, 2.3, s * 1.195], [0.55, 2.3, s * 1.195], { ...glass, out: [0, 0, s] }, [1.5, 1.4, 0.9, 0.9]);
      k.panel([0.75, 1.52, s * 1.2], [1.0, 1.52, s * 1.2], [1.2, 2.28, s * 1.2], [0.95, 2.28, s * 1.2], { ...sheen, out: [0, 0, s] });
      // Door seams, handle, sliding rail.
      for (const x of [0.42, -0.95]) k.box(x - 0.025, 0.8, s * 1.18 - 0.02, x + 0.025, 2.42, s * 1.18 + 0.02, { c: PAL.plum, r: 0.01 });
      k.box(0.6, 1.24, s * 1.2 - 0.05, 0.95, 1.33, s * 1.2 + 0.05, { c: PAL.steelLight, r: 0.03, gloss: 0.8 });
      k.box(-2.6, 1.52, s * 1.19 - 0.03, 0.3, 1.58, s * 1.19 + 0.03, { c: PAL.plumMid, r: 0.02 });
      // The courier stripe: a broad painted band with a noodle-cup badge and a lit pinstripe.
      k.box(-2.6, 0.86, s * 1.18 - 0.035, 2.5, 1.2, s * 1.18 + 0.035, stripe({ r: 0.03, hi: 0.1 }));
      k.box(-2.6, 0.77, s * 1.18 - 0.04, 2.5, 0.82, s * 1.18 + 0.04, stripe({ glow: W, r: 0.01, foot: 1 }));
      k.at([-1.72, 2.02, s * 1.18], () => { k.lathe(0, 0, [[0.36, -0.02], [0.36, 0.05], [0, 0.06]], { c: PAL.cream, hi: 0 }, 16); }, [s * Math.PI / 2, 0, 0]);
      k.panel([-1.9, 2.06, s * 1.25], [-1.54, 2.06, s * 1.25], [-1.6, 1.82, s * 1.25], [-1.84, 1.82, s * 1.25], stripe({ out: [0, 0, s] })); for (const x of [-1.8, -1.7, -1.6]) k.box(x - 0.018, 2.1, s * 1.24, x + 0.018, 2.24, s * 1.25, stripe({ r: 0.005 }));
      // Mirror.
      k.box(1.62, 1.55, s * 1.36 - 0.12, 1.82, 1.88, s * 1.36 + 0.12, body({ r: 0.06, under: true })); k.tube([[1.65, 1.6, s * 1.15], [1.7, 1.65, s * 1.3]], 0.04, { c: PAL.ink }, 4);
    });
    // Round headlamps in a chrome ring, stacked tail lamps.
    k.at([2.74, 0.98, s * 0.78], () => { k.lathe(0, 0, [[0.27, -0.05], [0.28, 0.06], [0.22, 0.09]], { c: PAL.steelLight, gloss: 0.9 }, 12); k.lathe(0, 0, [[0.22, 0.05], [0.17, 0.11], [0, 0.13]], { c: W, slot: SLOT.skin, glow: W, foot: 1 }, 10); }, [0, 0, -Math.PI / 2]);
    k.b = VAN.hull; k.box(-2.82, 0.95, s * 0.95 - 0.13, -2.72, 1.5, s * 0.95 + 0.13, { c: W, slot: SLOT.hair, glow: W, foot: 1, r: 0.04 }); k.b = VAN.body;
  }
  // Grille, plate, bumper guard.
  k.box(2.76, 0.86, -0.42, 2.84, 1.1, 0.42, { c: PAL.ink, r: 0.04 }); for (const y of [0.91, 0.98, 1.05]) k.box(2.83, y, -0.38, 2.86, y + 0.025, 0.38, { c: PAL.steel, r: 0.005 });
  k.box(2.88, 0.45, -0.3, 2.94, 0.66, 0.3, { c: PAL.cream, r: 0.02 }); k.bend([[2.85, 0.6, -0.95], [3.02, 0.58, -0.6], [3.02, 0.58, 0.6], [2.85, 0.6, 0.95]], 0.05, { c: PAL.steelLight, gloss: 0.8 }, 8, 5);
  // Rear doors and the step you ride on.
  k.b = VAN.hull; k.box(-2.8, 0.85, -0.03, -2.73, 2.42, 0.03, { c: PAL.plum, r: 0.01 }); for (const s of [-1, 1]) k.panel([-2.775, 1.62, s * 0.2], [-2.775, 1.62, s * 0.85], [-2.775, 2.25, s * 0.85], [-2.775, 2.25, s * 0.2], { ...glass, out: [-1, 0, 0] }, [1.4, 1.4, 0.9, 0.9]); k.b = VAN.body;
  k.box(-3.12, 0.4, -0.95, -2.8, 0.5, 0.95, { c: PAL.steel, r: 0.03, under: true });
  // Roof: a rack with strapped crates, an air scoop, a cable run, an antenna and a lit delivery lantern.
  for (const s of [-1, 1]) { k.tube([[-2.35, 2.82, s * 0.85], [0.75, 2.82, s * 0.85]], 0.045, { c: PAL.steel }, 5); for (const x of [-2.2, -0.8, 0.6]) k.tube([[x, 2.58, s * 0.85], [x, 2.82, s * 0.85]], 0.04, { c: PAL.steel }, 5); }
  k.box(-2.15, 2.62, -0.68, -1.2, 3.12, 0.2, { c: PAL.wood, r: 0.05, hi: 0.3 }); k.box(-1.98, 2.62, -0.71, -1.9, 3.15, 0.23, { c: PAL.woodDark, r: 0.01 });
  k.box(-1.9, 2.62, 0.28, -1.0, 2.94, 0.72, { c: PAL.tealLight, r: 0.06, hi: 0.3 }); k.box(-1.02, 2.62, -0.6, -0.4, 2.9, 0.05, { c: PAL.clay, r: 0.05, hi: 0.3 });
  k.lathe(-0.05, 0.35, [[0.3, 2.58], [0.3, 2.72], [0.2, 2.8], [0, 2.8]], { c: PAL.plumMid, hi: 0.4 }, 10);
  k.box(0.45, 2.52, -0.62, 0.95, 2.95, 0.62, { c: PAL.plum, r: 0.08 }); k.box(0.93, 2.6, -0.52, 0.99, 2.88, 0.52, { c: PAL.cream, glow: '#ffcf8a', r: 0.03 }); k.box(0.43, 2.6, -0.52, 0.47, 2.88, 0.52, { c: PAL.cream, glow: '#ffcf8a', r: 0.02 });
  for (const s of [-1, 1]) k.box(0.55, 2.6, s * 0.62 - 0.02, 0.85, 2.88, s * 0.62 + 0.02, { c: PAL.cream, glow: '#ffcf8a', r: 0.01 });
  k.bend([[0.45, 2.7, 0.4], [0.1, 2.92, 0.7], [-0.6, 2.7, 0.78], [-1.6, 2.66, 0.8]], 0.035, { c: PAL.ink }, 8, 4);
  k.tube([[1.1, 2.5, 0.85], [0.75, 3.75, 0.95]], 0.025, { c: PAL.ink }, 4, 0.015); k.ball(0.75, 3.77, 0.95, 0.055, 0.055, 0.055, { c: PAL.magenta, glow: PAL.magenta }, 6, 4);
  if (shut) return k;
  // The back doors, from the hinge at the corner towards the middle: paint, window, the lit line, a handle inside and out.
  for (const [b, s] of [[VAN.rearL, -1], [VAN.rearR, 1]] as const) {
    k.b = b;
    const box = (z0: number, y0: number, z1: number, y1: number, d: number, o: Paint) => k.box(-d, y0, Math.min(-s * z0, -s * z1), d, y1, Math.max(-s * z0, -s * z1), o);
    box(0, 0.8, 1.06, 2.44, 0.05, body({ r: 0.04 })); box(0.18, 1.56, 0.92, 2.28, 0.06, { ...glass, r: 0.03 }); box(0.02, 0.9, 1.04, 1.18, 0.062, stripe({ r: 0.02, hi: 0.1 })); box(0.86, 1.3, 0.98, 1.44, 0.1, { c: PAL.steelLight, r: 0.03, gloss: 0.8 }); box(0.0, 0.95, 0.24, 1.5, 0.075, { c: W, slot: SLOT.hair, glow: W, foot: 1, r: 0.03 });
  }
  // The hollow body: two walls, the roof, the floor and the nose, lined dark, with parcels up against the cab and one small lamp.
  k.b = VAN.bed;
  const dark: Paint = { c: '#2a2333', hi: 0.05, foot: 0.75, r: 0.005 };
  for (const s of [-1, 1]) { k.slab(loaf, Math.min(s * 1.1, s * 1.18), Math.max(s * 1.1, s * 1.18), body({ hi: 0.35 }), 0.03); k.box(-2.72, 0.84, s * 1.075 - 0.025, 0.42, 2.42, s * 1.075 + 0.025, dark); for (const y of [1.3, 1.85]) k.box(-2.6, y, s * 1.03 - 0.03, 0.3, y + 0.06, s * 1.03 + 0.03, { c: PAL.plumMid, r: 0.01 }); }
  k.slab([[-2.75, 2.42], [1.45, 2.42], [1.2, 2.55], [-2.5, 2.62], [-2.75, 2.5]], -1.18, 1.18, body({ hi: 0.35 }), 0.05); k.box(-2.7, 2.38, -1.1, 0.42, 2.425, 1.1, dark);
  k.slab([[0.42, 0.42], [2.45, 0.42], [2.75, 0.6], [2.78, 1.05], [2.6, 1.32], [2.05, 1.5], [1.45, 2.42], [0.42, 2.42]], -1.16, 1.16, body({ hi: 0.35 }), 0.02); k.box(0.36, 0.84, -1.1, 0.42, 2.42, 1.1, dark);
  k.box(-2.75, 0.42, -1.16, 0.42, 0.84, 1.16, body({ r: 0.02 })); k.box(-2.74, 0.83, -1.08, 0.42, 0.87, 1.08, { ...dark, c: '#4a4152' }); k.box(-2.82, 0.8, -1.06, -2.7, 0.885, 1.06, { c: PAL.steel, r: 0.01 });
  for (const [x, y, z, h, w, d, c] of [[-0.35, 0.87, -0.98, 0.62, 0.66, 0.8, '#c79a62'], [-0.3, 0.87, -0.1, 0.5, 0.6, 0.62, '#b98a55'], [-0.38, 0.87, 0.55, 0.7, 0.7, 0.45, '#d9b27c'], [-0.28, 1.49, -0.9, 0.42, 0.55, 0.6, '#a97c4a'], [-0.25, 1.37, 0.0, 0.5, 0.52, 0.5, '#c79a62'], [-0.28, 1.57, 0.52, 0.4, 0.55, 0.42, '#b98a55'], [-1.1, 1.91, -1.02, 0.3, 0.5, 0.26, '#d9b27c'], [-1.9, 1.91, -1.02, 0.24, 0.4, 0.24, '#c79a62'], [-1.5, 1.91, 0.78, 0.28, 0.5, 0.24, '#b98a55']] as const) { k.box(x, y, z, x + w, y + h, z + d, { c, r: 0.03, hi: 0.2 }); k.box(x - 0.01, y, z + d * 0.44, x + w, y + h + 0.01, z + d * 0.56, { c: '#e6cfa0', r: 0.005 }); }
  k.box(-1.6, 2.33, -0.2, -1.2, 2.38, 0.2, { c: PAL.cream, glow: '#ffcf8a', r: 0.01 });
  // The cab door on the driver's side, from its hinge at the front back.
  k.b = VAN.cab;
  k.box(-1.36, 0.8, -0.05, 0, 1.52, 0.05, body({ r: 0.04 })); k.box(-1.34, 0.88, -0.062, -0.02, 1.18, 0.062, stripe({ r: 0.02, hi: 0.1 })); k.box(-1.25, 1.52, -0.025, -0.35, 2.3, 0.025, glass); k.box(-1.36, 1.48, -0.04, -1.27, 2.36, 0.04, body({ r: 0.02 })); k.box(-1.3, 1.26, -0.1, -1.0, 1.34, 0.1, { c: PAL.steelLight, r: 0.03, gloss: 0.8 });
  // The seat behind it.
  k.b = VAN.seat;
  k.box(0.44, 0.84, -1.225, 1.78, 1.5, -1.19, { c: '#120e18', hi: 0, r: 0.005 }); k.panel([0.5, 1.48, -1.215], [1.82, 1.48, -1.215], [1.34, 2.32, -1.215], [0.5, 2.32, -1.215], { c: '#120e18', hi: 0, out: [0, 0, -1] }); k.box(0.62, 1.12, -1.25, 1.1, 1.26, -1.2, { c: PAL.plumMid, r: 0.02 }); k.box(0.58, 1.2, -1.25, 0.74, 1.9, -1.2, { c: PAL.plumMid, r: 0.03 });
  k.b = VAN.body;
  return k;
}
