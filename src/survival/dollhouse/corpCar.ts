// The hunters' car (owner, Dec 2026: "corpo/hunter car asset (black)"): one black armoured off-roader, square and too big for its
// lane. In tiles (8 to a cell) with +x forward, like van.ts. Red on it is the hunters' red: the bar on the roof, the line along
// the sides and the lamps at the back. The rear window is barred: that is where a caught hacker sits.
import { Clay, finest, type Paint } from './clay';
import { SLOT } from './people';
import { PAL } from './look';

const W = '#ffffff', RED = '#ff3b5c';
/** Black that still shows its shape under the street lamps. */
const COAT = '#2b2a36', COAT_HI = '#3a3947', STEEL = '#4b4b5a';

/** Its bones: the car, the back door where it stands open (hinged at x `hinge`) and the dark inside it (actors.ts shows both only then). */
export const CORP = { body: 0, door: 1, hole: 2, hinge: -0.28 } as const;
export function corpCarMesh(): Clay {
  const k = new Clay(); k.b = CORP.body;
  // The phone set leaves out what is smaller than a pixel there: door gaps, handles, every second bar.
  const full = finest() >= 1, every = full ? 1 : 2;
  const coat = (o: Partial<Paint> = {}): Paint => ({ c: COAT, foot: 0.7, gloss: 0.55, hi: 0.35, ...o }), glass: Paint = { c: '#14141d', gloss: 1, foot: 0.85, hi: 0.5 };
  const red = (o: Partial<Paint> = {}): Paint => ({ c: RED, glow: RED, foot: 1, r: 0.01, ...o });
  // The tub: high off the ground, square shoulders, a flat bonnet that ends in a wall.
  k.slab([[-2.62, 0.56], [2.5, 0.56], [2.68, 0.7], [2.7, 1.42], [2.56, 1.58], [1.2, 1.68], [-2.6, 1.7], [-2.7, 1.55], [-2.7, 0.7]], -1.06, 1.06, coat(), 0.1);
  k.slab([[-2.66, 0.36], [2.62, 0.36], [2.72, 0.5], [2.72, 0.72], [-2.72, 0.72], [-2.72, 0.5]], -1.1, 1.1, { c: '#1b1a23', foot: 0.7, hi: 0.3 }, 0.06);
  // Bonnet: a raised plate with two vents.
  k.slab([[1.22, 1.64], [2.42, 1.55], [2.42, 1.64], [1.22, 1.76]], -0.78, 0.78, coat({ c: COAT_HI }), 0.05);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i += every) k.box(1.55 + i * 0.2, 1.66, s * 0.42 - 0.2, 1.65 + i * 0.2, 1.75, s * 0.42 + 0.2, { c: '#15141b', r: 0.02 });
  // The cabin: a tall glasshouse, upright at the back, under a black roof with a rack.
  k.slab([[-2.5, 1.62], [1.22, 1.62], [0.72, 2.44], [-2.38, 2.48]], -0.95, 0.95, glass, 0.08);
  k.slab([[-2.52, 2.4], [0.74, 2.36], [0.6, 2.58], [-2.42, 2.62]], -0.97, 0.97, coat({ c: COAT_HI }), 0.06);
  for (const s of [-1, 1]) {
    for (const [a, b] of [[[1.24, 1.66], [0.72, 2.42]], [[-0.28, 1.66], [-0.28, 2.42]], [[-1.5, 1.66], [-1.5, 2.42]], [[-2.5, 1.66], [-2.42, 2.42]]] as const) k.tube([[a[0], a[1], s * 0.97], [b[0], b[1], s * 0.93]], 0.075, coat(), 5);
    // One pale streak on the glass, or it reads as a hole.
    k.panel([0.2, 1.74, s * 0.965], [0.42, 1.74, s * 0.965], [0.14, 2.3, s * 0.95], [-0.08, 2.3, s * 0.95], { c: '#5d6f8a', gloss: 1, out: [0, 0, s] });
    // Doors, handles, the red line, a step to climb in by, and wide arches.
    if (full) for (const x of [1.16, -0.28, -1.5]) k.box(x - 0.02, 0.76, s * 1.065 - 0.02, x + 0.02, 1.62, s * 1.065 + 0.02, { c: '#121118', r: 0.01 });
    if (full) for (const x of [0.02, -1.2]) k.box(x, 1.36, s * 1.08 - 0.04, x + 0.3, 1.44, s * 1.08 + 0.04, { c: STEEL, r: 0.03, gloss: 0.8 });
    k.box(-2.5, 1.12, s * 1.07 - 0.03, 2.5, 1.2, s * 1.07 + 0.03, red());
    k.box(-1.0, 0.42, s * 1.2 - 0.12, 1.0, 0.5, s * 1.2 + 0.12, { c: STEEL, r: 0.03, under: true });
    k.box(1.0, 1.66, s * 1.2 - 0.12, 1.2, 1.94, s * 1.2 + 0.12, coat({ r: 0.05, under: true }));
    for (const x of [-1.72, 1.72]) {
      k.at([x, 0.52, s * 0.86], () => {
        k.lathe(0, 0, [[0.72, -0.04], [0.76, 0.12], [0.72, 0.28], [0, 0.28]], { c: '#121118', foot: 0.9, hi: 0 }, 18);
        k.lathe(0, 0, [[0.52, 0], [0.56, 0.3], [0.46, 0.38], [0.32, 0.38]], { c: '#15131b', foot: 0.9, hi: 0 }, 18);
        k.lathe(0, 0, [[0.33, 0.35], [0.28, 0.43], [0.12, 0.4], [0, 0.44]], { c: STEEL, gloss: 0.6, foot: 0.8 }, 6);
      }, [s * Math.PI / 2, 0, 0]);
    }
    // Narrow square lamps set deep, and the red ones at the back.
    k.box(2.66, 1.18, s * 0.78 - 0.22, 2.74, 1.38, s * 0.78 + 0.22, { c: W, slot: SLOT.skin, glow: W, foot: 1, r: 0.02 });
    k.box(-2.74, 1.02, s * 0.92 - 0.1, -2.66, 1.52, s * 0.92 + 0.1, { c: W, slot: SLOT.hair, glow: W, foot: 1, r: 0.02 });
    // Bull bar.
    k.tube([[2.72, 0.62, s * 0.5], [2.94, 0.8, s * 0.5], [2.94, 1.3, s * 0.5], [2.74, 1.44, s * 0.5]], 0.06, { c: STEEL, gloss: 0.6 }, 6);
  }
  for (const y of [0.86, 1.24]) k.tube([[2.94, y, -0.72], [2.96, y, 0], [2.94, y, 0.72]], 0.055, { c: STEEL, gloss: 0.6 }, 6);
  for (let i = -3; i <= 3; i += every) k.box(2.68, 0.84, i * 0.17 - 0.045, 2.73, 1.36, i * 0.17 + 0.045, { c: '#121118', r: 0.01 });
  // Windscreen sheen; the barred window at the back and the spare wheel under it.
  k.panel([1.2, 1.72, -0.55], [1.2, 1.72, -0.2], [0.76, 2.34, 0.05], [0.76, 2.34, -0.3], { c: '#5d6f8a', gloss: 1, out: [1, 1, 0] });
  for (let i = -3; i <= 3; i += every) k.tube([[-2.56, 1.74, i * 0.23], [-2.46, 2.38, i * 0.23]], 0.032, { c: STEEL, gloss: 0.5 }, 4);
  k.at([-2.72, 1.16, 0], () => { k.lathe(0, 0, [[0.4, -0.02], [0.44, 0.12], [0.34, 0.2], [0, 0.2]], { c: '#15131b', foot: 0.9 }, 16); k.lathe(0, 0, [[0.2, 0.18], [0.16, 0.25], [0, 0.25]], { c: STEEL, gloss: 0.6 }, 6); }, [0, 0, Math.PI / 2]);
  // On the roof: the lit bar, a rack and a tall aerial with a red tip.
  k.box(-0.02, 2.58, -0.78, 0.34, 2.64, 0.78, { c: '#15141b', r: 0.02 });
  for (const s of [-1, 1]) k.box(0.02, 2.62, s * 0.42 - 0.32, 0.3, 2.8, s * 0.42 + 0.32, red({ r: 0.05 }));
  for (const s of [-1, 1]) k.tube([[-2.2, 2.72, s * 0.8], [-0.4, 2.72, s * 0.8]], 0.035, { c: STEEL }, 5);
  for (const x of full ? [-2.1, -1.5, -0.9, -0.5] : [-2.1, -0.9]) k.tube([[x, 2.72, -0.8], [x, 2.72, 0.8]], 0.03, { c: STEEL }, 5);
  // The open door, from its hinge back: panel, red line, window in its frame, handle.
  k.b = CORP.door;
  k.box(-1.22, 0.76, -0.04, 0, 1.64, 0.04, coat({ r: 0.04 })); k.box(-1.2, 1.12, -0.06, -0.02, 1.2, 0.06, red());
  k.box(-1.16, 1.64, -0.02, -0.06, 2.36, 0.02, glass); for (const x of [-1.2, -0.04]) k.box(x - 0.035, 1.6, -0.04, x + 0.035, 2.42, 0.04, coat({ r: 0.02 })); k.box(-1.22, 2.34, -0.04, 0, 2.42, 0.04, coat({ r: 0.02 }));
  for (const s of [-1, 1]) k.box(-1.1, 1.36, s * 0.06 - 0.03, -0.8, 1.44, s * 0.06 + 0.03, { c: STEEL, r: 0.02, gloss: 0.8 });
  // What it opens on: black, a bench, and the red light they keep on back there.
  k.b = CORP.hole;
  k.box(-0.58, 0.78, 0.9, 0.58, 1.62, 1.112, { c: '#07060a', hi: 0, r: 0.01 }); k.box(-0.56, 1.6, 0.8, 0.56, 2.36, 0.985, { c: '#07060a', hi: 0, r: 0.01 });
  k.box(-0.5, 1.02, 1.1, 0.5, 1.14, 1.125, { c: '#4a3f52', r: 0.01 }); k.box(-0.42, 2.2, 0.97, 0.42, 2.28, 1.0, red());
  k.b = CORP.body;
  k.tube([[-2.3, 2.6, 0.66], [-2.56, 4.0, 0.7]], 0.022, { c: '#121118' }, 4, 0.012); k.ball(-2.57, 4.03, 0.7, 0.055, 0.055, 0.055, red(), 6, 4);
  return k;
}
