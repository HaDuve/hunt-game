// Effects as small clay toys: what a hack drops, hangs or spins round you. Same kit, bevels and palette as the street
// (clay.ts), so a coin over your shoulder belongs to the bench behind it. Parts in slot 1 take the tint of the call.
// Units are cells; every toy sits round its own middle unless noted, and is a little too big on purpose: it must read on a phone.
import { Clay, type V3 } from './clay';
import { PAL } from './look';

export const TOYS = ['marker', 'coin', 'chip', 'crate', 'chute', 'card', 'spike', 'halo', 'cage', 'case', 'shard', 'drone', 'pin', 'bolt', 'cup', 'hoop'] as const;
export type Toy = (typeof TOYS)[number];
const ring = (r: number, y: number, n = 20, sq = 1): V3[] => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r * sq]; });
const W = '#ffffff';

/** `lit`: the tinted parts glow in their own tint. */
const lit = (power = 0.5) => ({ c: W, glow: W, power, slot: 1 });
const MAKE: Record<Toy, (k: Clay) => void> = {
  /** You: a fat turned arrow with a cream collar, the same from every side, pointing at your head. Ours alone. Tip at the origin. */
  marker(k) {
    k.lathe(0, 0, [[0, 0], [0.02, 0.012], [0.082, 0.118], [0.086, 0.134], [0.076, 0.146], [0.045, 0.148]], { ...lit(0.3), foot: 0.78, hi: 0.3 }, 20);
    k.lathe(0, 0, [[0.045, 0.146], [0.045, 0.166], [0.036, 0.17]], { c: PAL.cream, foot: 0.95 }, 16);
    k.lathe(0, 0, [[0.034, 0.166], [0.034, 0.25], [0.026, 0.262], [0, 0.266]], { ...lit(0.3), foot: 0.88, hi: 0.35 }, 16);
  },
  coin(k) {
    k.at([0, 0, 0], () => {
      k.lathe(0, 0, [[0, -0.016], [0.07, -0.016], [0.082, -0.006], [0.082, 0.006], [0.07, 0.016], [0.06, 0.016], [0.056, 0.01], [0, 0.01]], { ...lit(0.25), foot: 0.9, hi: 0.35, gloss: 0.9 }, 18);
      for (const s of [-1, 1]) for (const [x, z] of [[0.017, 0.017], [-0.017, 0.017], [0.017, -0.017], [-0.017, -0.017]]) k.ball(x, s * 0.013, z, 0.018, 0.006, 0.018, { c: PAL.cream, foot: 1 }, 6, 4);
    }, [Math.PI / 2, 0, 0]);
  },
  chip(k) {
    k.box(-0.07, -0.014, -0.07, 0.07, 0.014, 0.07, { c: PAL.plum, r: 0.01, hi: 0.3, under: true });
    k.box(-0.04, 0.01, -0.04, 0.04, 0.026, 0.04, { ...lit(0.7), r: 0.008 });
    for (const i of [-1, 0, 1]) for (const s of [-1, 1]) { k.box(i * 0.04 - 0.009, -0.006, s * 0.085 - 0.018, i * 0.04 + 0.009, 0.006, s * 0.085 + 0.018, { c: PAL.amber, r: 0.004, under: true }); k.box(s * 0.085 - 0.018, -0.006, i * 0.04 - 0.009, s * 0.085 + 0.018, 0.006, i * 0.04 + 0.009, { c: PAL.amber, r: 0.004, under: true }); }
  },
  /** Base at the origin. */
  crate(k) {
    k.block(0, 0, 0, 0.17, 0.13, 0.17, { c: PAL.wood, r: 0.012, hi: 0.3, foot: 0.72 });
    for (const s of [-1, 1]) { k.block(s * 0.07, 0.002, 0, 0.026, 0.138, 0.182, { c: PAL.woodDark, r: 0.007 }); }
    k.block(0, 0.128, 0, 0.03, 0.012, 0.18, { ...lit(0.1), r: 0.005 }); k.block(0, 0.02, 0.087, 0.034, 0.1, 0.01, { ...lit(0.1), r: 0.004 }); k.block(0.0, 0.055, 0.092, 0.07, 0.034, 0.01, { ...lit(0.1), r: 0.004 });
    k.block(0.087, 0.055, 0, 0.01, 0.034, 0.07, { ...lit(0.1), r: 0.004 }); k.block(0.087, 0.02, 0, 0.01, 0.1, 0.034, { ...lit(0.1), r: 0.004 });
  },
  /** Hangs over a crate: gores in cream and clay, strings down to its corners. */
  chute(k) {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, at = (t: number, r: number, y: number): V3 => [Math.cos(t) * r, y, Math.sin(t) * r], c = i % 2 ? PAL.cream : PAL.clay;
      const R = [[0.2, 0.3], [0.185, 0.37], [0.12, 0.43], [0.001, 0.45]];
      for (let j = 0; j < 3; j++) { const o: V3 = [Math.cos((a + b) / 2) * 0.7, 0.7, Math.sin((a + b) / 2) * 0.7]; k.panel(at(a, R[j][0], R[j][1]), at(b, R[j][0], R[j][1]), at(b, R[j + 1][0], R[j + 1][1]), at(a, R[j + 1][0], R[j + 1][1]), { c, out: o }, [0.82, 0.82, 1.05, 1.05]); }
      if (i % 2 === 0) k.tube([at(a, 0.198, 0.3), [Math.cos(a) * 0.07, 0.13, Math.sin(a) * 0.07]], 0.004, { c: PAL.cream }, 4);
    }
  },
  /** A press card on its lanyard: photo, name line, no letters. Faces the camera at yaw 0. */
  card(k) {
    k.at([0, 0, 0], () => {
      k.box(-0.085, -0.058, -0.009, 0.085, 0.058, 0.009, { ...lit(0.12), r: 0.012, hi: 0.35, under: true, foot: 0.9 });
      k.box(-0.066, -0.036, 0.004, -0.014, 0.034, 0.014, { c: PAL.plum, r: 0.005, under: true });
      k.ball(-0.04, 0.012, 0.014, 0.014, 0.014, 0.007, { c: PAL.woodLight }, 8, 5); k.ball(-0.04, -0.02, 0.013, 0.021, 0.016, 0.007, { c: PAL.teal }, 8, 5);
      for (const [y, w] of [[0.022, 0.062], [-0.002, 0.062], [-0.026, 0.036]]) k.box(0.004, y - 0.007, 0.005, 0.004 + w, y + 0.007, 0.013, { c: PAL.plum, r: 0.003, under: true });
      for (const s of [-1, 1]) k.tube([[s * 0.022, 0.056, 0], [s * 0.05, 0.13, -0.03]], 0.008, { c: PAL.magenta }, 5);
    }, [0, Math.PI / 4, 0]);
  },
  spike(k) {
    const d: V3[] = [[0, 0.085, 0], [0.075, -0.02, 0.0], [-0.04, -0.02, 0.066], [-0.04, -0.02, -0.066]];
    for (const q of d) k.tube([[0, 0.025, 0], [q[0], q[1] + 0.02, q[2]]], 0.02, { ...lit(0.3), foot: 0.75 }, 6, 0.002);
    k.ball(0, 0.025, 0, 0.026, 0.026, 0.026, { c: PAL.plumLight, gloss: 0.5 }, 7, 5);
  },
  halo(k) { k.tube(ring(0.125, 0), 0.018, { ...lit(0.75), foot: 0.9 }, 7); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; k.ball(Math.cos(a) * 0.125, 0, Math.sin(a) * 0.125, 0.029, 0.029, 0.029, { c: PAL.cream, glow: PAL.bulb, power: 0.35 }, 7, 5); } },
  /** A birdcage of bent wire: feet at the origin, a cream knob on top. */
  cage(k) {
    const n = 8;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); k.bend([[c * 0.21, 0.02, s * 0.21], [c * 0.22, 0.34, s * 0.22], [c * 0.16, 0.56, s * 0.16], [0, 0.66, 0]], 0.0075, lit(0.35), 10, 5); }
    for (const [r, y] of [[0.212, 0.02], [0.222, 0.24], [0.213, 0.44]]) k.tube(ring(r, y, 24), y < 0.1 ? 0.014 : 0.0085, lit(0.35), 5);
    k.ball(0, 0.675, 0, 0.026, 0.026, 0.026, { c: PAL.cream }, 8, 6);
  },
  /** A dead drop: the scuffed hard case a shard waits in. Base at the origin. */
  case(k) {
    k.block(0, 0, 0, 0.24, 0.075, 0.17, { c: PAL.plumMid, r: 0.016, hi: 0.35 }); k.block(0, 0.08, 0, 0.24, 0.035, 0.17, { c: PAL.plum, r: 0.014, hi: 0.4 });
    k.block(0, 0.064, 0, 0.246, 0.02, 0.176, { ...lit(0.8), r: 0.004 }); for (const x of [-0.07, 0.07]) k.block(x, 0.045, 0.088, 0.03, 0.05, 0.014, { c: PAL.amber, r: 0.005 });
    k.bend([[-0.04, 0.115, 0], [-0.035, 0.15, 0], [0.035, 0.15, 0], [0.04, 0.115, 0]], 0.009, { c: PAL.steel }, 8, 5);
    k.at([0.121, 0.06, 0.02], () => k.block(0, -0.02, 0, 0.004, 0.032, 0.05, { c: PAL.cream, r: 0.002 }));
  },
  /** The data shard: a stubby cut crystal in a plum clip. */
  shard(k) {
    k.lathe(0, 0, [[0.002, -0.1], [0.05, -0.03], [0.06, 0.03], [0.03, 0.095], [0.0, 0.1]], { ...lit(0.6), foot: 0.7, hi: 0.5, gloss: 1 }, 5);
    k.tube(ring(0.062, -0.012, 10), 0.012, { c: PAL.plum, gloss: 0.4 }, 6); k.ball(0.062, -0.012, 0.0, 0.017, 0.017, 0.017, { c: PAL.amber }, 6, 5);
  },
  /** The corp's drone: a round toad of a machine on four fans, one eye. */
  drone(k) {
    k.ball(0, 0, 0, 0.15, 0.085, 0.15, { c: PAL.plumMid, foot: 0.66, gloss: 0.3 }, 14, 9); k.lathe(0, 0, [[0.153, -0.012], [0.16, 0], [0.153, 0.012]], { ...lit(0.6) }, 16);
    k.ball(0, 0.075, 0, 0.07, 0.03, 0.07, { c: PAL.steelLight, foot: 0.85 }, 10, 6); k.ball(0.075, -0.018, 0.075, 0.05, 0.05, 0.05, { c: PAL.ink, gloss: 1 }, 10, 7); k.ball(0.1, -0.022, 0.1, 0.028, 0.028, 0.028, { ...lit(1.4) }, 8, 6);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      k.tube([[x * 0.11, 0.02, z * 0.11], [x * 0.25, 0.045, z * 0.25]], 0.018, { c: PAL.steel }, 6);
      k.at([x * 0.27, 0.045, z * 0.27], () => { k.tube(ring(0.085, 0, 14), 0.013, { c: PAL.plum }, 5); k.can(0, -0.015, 0, 0.02, 0.04, { c: PAL.steelLight }, 7); k.block(0, 0.012, 0, 0.15, 0.006, 0.024, { c: PAL.cream, r: 0.002, under: true }); });
    }
    k.tube([[0, 0.09, 0], [0, 0.19, 0]], 0.006, { c: PAL.steel }, 5); k.ball(0, 0.195, 0, 0.016, 0.016, 0.016, lit(1.2), 6, 5);
  },
  /** Where you are going: a gold map pin with a cream eye. Tip at the origin. */
  pin(k) {
    k.lathe(0, 0, [[0.002, 0], [0.03, 0.07], [0.075, 0.14], [0.088, 0.19], [0.075, 0.24], [0.04, 0.27], [0, 0.278]], { ...lit(0.35), foot: 0.75, hi: 0.35 }, 14);
    k.at([0.061, 0.195, 0.061], () => k.ball(0, 0, 0, 0.036, 0.036, 0.036, { c: PAL.cream, glow: PAL.bulb, power: 0.2 }, 9, 7));
  },
  /** Coffee to go: cream paper, a wooden sleeve, a clay lid. */
  cup(k) {
    k.lathe(0, 0, [[0.038, -0.075], [0.056, 0.05], [0, 0.05]], { c: PAL.cream, foot: 0.8, hi: 0.2 }, 12); k.lathe(0, 0, [[0.047, -0.045], [0.055, 0.018]], { c: PAL.wood, foot: 0.85 }, 12);
    k.lathe(0, 0, [[0.062, 0.048], [0.062, 0.062], [0.05, 0.078], [0, 0.078]], { c: PAL.clay, hi: 0.3 }, 12);
  },
  /** A plain bright hoop, radius a fifth of a cell. */
  hoop(k) { k.tube(ring(0.2, 0, 24), 0.019, { ...lit(0.6), foot: 0.95 }, 7); },
  /** A fat lightning bolt. */
  bolt(k) {
    // Two halves, since a slab has to bulge outward everywhere.
    const c = { ...lit(0.75), foot: 0.95, under: true };
    k.at([0, 0, 0], () => { k.slab([[-0.06, -0.018], [0.03, -0.018], [0.062, 0.13], [-0.018, 0.13]], -0.022, 0.022, c, 0.008); k.slab([[-0.03, -0.14], [0.072, 0.03], [-0.02, 0.03]], -0.021, 0.021, c, 0.008); }, [0, Math.PI / 4, 0]);
  },
};
export function toyMesh(t: Toy): Clay { const k = new Clay(); MAKE[t](k); return k; }
