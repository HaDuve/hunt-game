// Effects as small clay toys: what a hack drops, hangs or spins round you. Same kit, bevels and palette as the street
// (clay.ts), so a coin over your shoulder belongs to the bench behind it. Parts in slot 1 take the tint of the call.
// Units are cells; every toy sits round its own middle unless noted, and is a little too big on purpose: it must read on a phone.
import { Clay, type V3 } from './clay';
import { PAL } from './look';
import { washing } from './washing';

export const TOYS = ['coin', 'chip', 'crate', 'chute', 'card', 'spike', 'halo', 'cage', 'case', 'shard', 'drone', 'spy', 'fan', 'robot', 'router', 'drape', 'screen', 'pin', 'bolt', 'cup', 'hoop',
  // What each running hack floats beside you (hacks.ts, `ITEM`).
  'house', 'bin', 'mask', 'pill', 'bulb', 'can', 'gift', 'radio', 'tape', 'bubble', 'nodrone', 'shirt', 'heart', 'sack', 'lens', 'glove', 'coil', 'target', 'ticket',
  // The corp's roadblock in a speedhunt (signals.ts), and what gatecrash.exe floats beside you.
  'barrier',
  // Somebody's washing (signals.ts); what is in people's hands is on the people (people.ts, `held`).
  'laundry',
  // What hangs on a washing line at night (washing.ts), from the middle of the wall's foot.
  'washing'] as const;
export type Toy = (typeof TOYS)[number];
const ring = (r: number, y: number, n = 20, sq = 1): V3[] => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r * sq]; });
const W = '#ffffff';

/** `lit`: the tinted parts glow in their own tint. */
const lit = (power = 0.5) => ({ c: W, glow: W, power, slot: 1 });
/** Turned to face the camera at yaw 0. */
const front = (k: Clay, draw: () => void, tip = 0) => k.at([0, 0, 0], draw, [0, Math.PI / 4, tip]);
const MAKE: Record<Toy, (k: Clay) => void> = {
  coin(k) {
    k.at([0, 0, 0], () => k.lathe(0, 0, [[0, -0.012], [0.066, -0.012], [0.07, -0.018], [0.086, -0.018], [0.092, -0.008], [0.092, 0.008], [0.086, 0.018], [0.07, 0.018], [0.066, 0.012], [0, 0.012]], { c: PAL.amber, foot: 0.9, hi: 0.35, gloss: 0.9 }, 20), [Math.PI / 2, 0, 0]);
    // A raised star on both faces, in the hack's green.
    k.slab([[-0.000, 0.052], [-0.014, 0.019], [-0.049, 0.016], [-0.022, -0.007], [-0.031, -0.042], [0.000, -0.023], [0.031, -0.042], [0.022, -0.007], [0.049, 0.016], [0.014, 0.019]], -0.022, 0.022, { ...lit(0.6), foot: 1 }, 0.004);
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
      k.bend([[-0.006, 0.066, 0], [-0.075, 0.17, -0.01], [-0.05, 0.225, -0.015], [0.05, 0.225, -0.015], [0.075, 0.17, -0.01], [0.006, 0.066, 0]], 0.0065, { c: PAL.magenta }, 16, 5); k.box(-0.014, 0.046, -0.012, 0.014, 0.074, 0.012, { c: PAL.steel, r: 0.004, under: true });
    }, [0, Math.PI / 4, 0]);
  },
  spike(k) {
    const d: V3[] = [[0, 0.125, 0], [0.085, -0.02, 0.0], [-0.045, -0.02, 0.074], [-0.045, -0.02, -0.074]];
    for (const q of d) k.tube([[0, 0.025, 0], [q[0], q[1] + 0.02, q[2]]], 0.034, { ...lit(0.3), foot: 0.75 }, 6, 0.002);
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
    k.ball(0, 0, 0, 0.15, 0.085, 0.15, { c: PAL.steel, foot: 0.66, gloss: 0.3 }, 14, 9); k.lathe(0, 0, [[0.153, -0.012], [0.16, 0], [0.153, 0.012]], { ...lit(0.6) }, 16);
    k.ball(0, 0.075, 0, 0.07, 0.03, 0.07, { c: PAL.steelLight, foot: 0.85 }, 10, 6); k.ball(0.075, -0.018, 0.075, 0.05, 0.05, 0.05, { c: PAL.ink, gloss: 1 }, 10, 7); k.ball(0.1, -0.022, 0.1, 0.028, 0.028, 0.028, { ...lit(1.4) }, 8, 6);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      k.tube([[x * 0.11, 0.02, z * 0.11], [x * 0.25, 0.045, z * 0.25]], 0.018, { c: PAL.steel }, 6);
      k.at([x * 0.27, 0.045, z * 0.27], () => { k.tube(ring(0.085, 0, 14), 0.014, { ...lit(0.7) }, 5); k.can(0, -0.015, 0, 0.02, 0.04, { c: PAL.steelLight }, 7); k.block(0, 0.012, 0, 0.15, 0.006, 0.024, { c: PAL.cream, r: 0.002, under: true }); });
    }
    k.tube([[0, 0.09, 0], [0, 0.19, 0]], 0.006, { c: PAL.steel }, 5); k.ball(0, 0.195, 0, 0.016, 0.016, 0.016, lit(1.2), 6, 5);
  },
  /** The drone that follows somebody (signals.ts `spy3`): the same machine with a face. Its camera hangs on an arm in front, with a visor
   *  over a big lit eye, and a fin stands at the back, so you see from any side where it looks. Its four fans are toys of their own. */
  spy(k) {
    k.ball(0, 0, 0, 0.17, 0.085, 0.17, { c: PAL.steel, foot: 0.66, gloss: 0.3 }, 14, 9); k.ball(0, 0.07, 0, 0.09, 0.035, 0.09, { c: PAL.steelLight, foot: 0.85 }, 10, 6);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) k.tube([[x * 0.11, 0.02, z * 0.11], [x * 0.3, 0.045, z * 0.3]], 0.02, { c: PAL.steel }, 6);
    k.tube([[0.1, -0.01, 0.1], [0.17, -0.03, 0.17]], 0.03, { c: PAL.plum }, 7); k.ball(0.19, -0.035, 0.19, 0.085, 0.075, 0.085, { c: PAL.ink, gloss: 1 }, 12, 9);
    k.ball(0.235, -0.04, 0.235, 0.052, 0.052, 0.052, { ...lit(1.6) }, 10, 7); k.ball(0.19, 0.012, 0.19, 0.088, 0.04, 0.088, { c: PAL.cream, foot: 0.8 }, 12, 6);
    k.tube([[-0.1, 0.05, -0.1], [-0.17, 0.17, -0.17]], 0.018, { c: PAL.steelLight }, 5); k.ball(-0.17, 0.18, -0.17, 0.022, 0.022, 0.022, lit(1.2), 7, 5);
  },
  /** One fan of it, round its own hub: the guard ring takes the tint. */
  fan(k) {
    k.tube(ring(0.1, 0, 16), 0.021, { ...lit(0.9) }, 6); k.can(0, -0.018, 0, 0.024, 0.045, { c: PAL.steelLight }, 7); k.block(0, 0.012, 0, 0.18, 0.006, 0.028, { c: PAL.cream, r: 0.002, under: true }); k.block(0, 0.012, 0, 0.028, 0.006, 0.18, { c: PAL.cream, r: 0.002, under: true });
  },
  /** A robot that sweeps the floor: a flat dish with a bumper, a brush at its side and a lamp that takes the tint. */
  robot(k) {
    k.lathe(0, 0, [[0.074, 0.008], [0.078, 0.032], [0.07, 0.042], [0, 0.044]], { c: PAL.cream, foot: 0.7, hi: 0.3 }, 20); k.lathe(0, 0, [[0.081, 0.01], [0.082, 0.026]], { c: PAL.steel }, 20);
    k.lathe(0, 0, [[0.026, 0.042], [0.022, 0.056], [0, 0.058]], { c: PAL.steel, gloss: 0.4 }, 12); k.ball(0.042, 0.047, 0, 0.011, 0.008, 0.011, lit(1.5), 8, 5);
    for (const a of [0, 2.1, 4.2]) k.tube([[0.055, 0.006, 0.055], [0.055 + Math.cos(a) * 0.032, 0.004, 0.055 + Math.sin(a) * 0.032]], 0.004, { c: PAL.woodDark }, 4);
  },
  /** The box the wifi comes from, on the floor by the wall: two aerials, and a row of lamps in the tint. */
  router(k) {
    k.box(-0.075, 0, -0.045, 0.075, 0.045, 0.045, { c: PAL.steel, r: 0.012, foot: 0.7 }); for (const x of [-0.055, 0.055]) k.tube([[x, 0.04, -0.03], [x * 1.25, 0.16, -0.04]], 0.007, { c: PAL.ink }, 5);
    for (const x of [-0.045, -0.015, 0.015, 0.045]) k.ball(x, 0.026, 0.046, 0.008, 0.008, 0.006, lit(1.6), 6, 4);
  },
  /** The curtain over the sofa, drawn (rooms.ts `home`): folds from end to end of its rod, from its foot in the middle. */
  drape(k) { for (let i = 0; i < 13; i++) k.can(-0.192 + i * 0.032, 0, i % 2 ? 0.006 : -0.004, 0.02, 0.25, { c: i % 2 ? PAL.clay : '#b5523c', foot: 0.7, hi: 0.25 }, 7); },
  /** What is on TV (rooms.ts `flat`): somebody reads the news. */
  screen(k) {
    k.box(-0.145, 0, -0.003, 0.145, 0.152, 0.002, { ...lit(0.55), r: 0.002, foot: 1 }); k.box(-0.145, 0.012, 0.002, 0.145, 0.036, 0.005, { c: PAL.magenta, glow: PAL.magenta, r: 0.001, foot: 1 });
    k.ball(-0.02, 0.1, 0.004, 0.024, 0.029, 0.006, { c: '#8a4a2c', glow: '#4a2412' }, 9, 6); k.box(-0.066, 0.036, 0.002, 0.026, 0.072, 0.008, { c: PAL.plum, glow: '#1a1230', r: 0.003 }); k.box(0.06, 0.075, 0.002, 0.12, 0.125, 0.006, { c: PAL.amber, glow: PAL.amber, r: 0.002 });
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
  /** The safe flat: a cream doll's house under a tinted roof. */
  house(k) {
    front(k, () => {
      k.block(0, -0.09, 0, 0.15, 0.1, 0.13, { c: PAL.cream, r: 0.01, foot: 0.8 }); k.block(0.0, -0.09, 0.068, 0.05, 0.072, 0.012, { c: PAL.clay, r: 0.005 }); k.block(0.076, -0.05, 0, 0.01, 0.045, 0.05, { c: PAL.bulb, glow: PAL.room, power: 0.9, r: 0.004 });
      k.slab([[-0.105, 0.008], [0.105, 0.008], [0, 0.1]], -0.082, 0.082, { ...lit(0.35), under: true, foot: 0.85, hi: 0.35 }, 0.012); k.block(0.045, 0.03, -0.03, 0.03, 0.07, 0.03, { c: PAL.clayDark, r: 0.005 });
    }, 0);
  },
  /** A round street bin with its lid tipped open. */
  bin(k) {
    k.block(0, -0.1, 0, 0.13, 0.13, 0.12, { ...lit(0.25), r: 0.014, foot: 0.68 }); k.block(0, 0.02, 0, 0.15, 0.022, 0.14, { ...lit(0.35), r: 0.008, hi: 0.4 }); k.block(0, 0.036, 0, 0.115, 0.008, 0.105, { c: PAL.ink, r: 0.002 });
    k.block(0.066, -0.075, 0, 0.012, 0.06, 0.07, { c: PAL.cream, r: 0.005 }); k.block(0, -0.075, 0.061, 0.07, 0.06, 0.012, { c: PAL.cream, r: 0.005 }); for (const x of [-1, 1]) k.ball(x * 0.045, -0.105, 0.05, 0.02, 0.02, 0.02, { c: PAL.ink }, 7, 5);
    // The lid stands open behind it.
    k.at([-0.072, 0.04, -0.07], () => k.box(-0.012, 0, 0, 0.012, 0.12, 0.14, { ...lit(0.35), r: 0.008, hi: 0.4, under: true }), [0, 0, 0.35]);
  },
  /** A plain cream mask, one eye cyan, one cheek in the tint. */
  mask(k) {
    front(k, () => {
      k.ball(0, 0.012, 0, 0.09, 0.098, 0.026, { c: PAL.cream, foot: 0.85, hi: 0.2 }, 18, 9); k.ball(0, -0.05, 0.002, 0.068, 0.062, 0.024, { c: PAL.cream, foot: 0.8 }, 14, 7);
      // A grin and two laughing eyes: a stage mask, never a skull.
      for (const x of [-1, 1]) k.bend([[x * 0.038 - 0.026, 0.014, 0.022], [x * 0.038, 0.046, 0.027], [x * 0.038 + 0.026, 0.014, 0.022]], 0.0095, { c: PAL.ink }, 10, 5, 0.0095, true);
      k.bend([[-0.052, -0.026, 0.024], [-0.03, -0.066, 0.028], [0.03, -0.066, 0.028], [0.052, -0.026, 0.024]], 0.0105, { ...lit(0.8) }, 14, 6, 0.0105, true);
      for (const x of [-1, 1]) k.ball(x * 0.066, -0.008, 0.018, 0.015, 0.012, 0.008, { ...(x < 0 ? { c: PAL.cyan, glow: PAL.cyan, power: 0.8 } : lit(0.8)) }, 8, 5);
    });
  },
  /** A two-tone capsule. */
  pill(k) {
    front(k, () => { const c = { ...lit(0.45), gloss: 0.9, foot: 0.95 }, w = { c: PAL.cream, gloss: 0.9, foot: 0.95 }; k.can(0, -0.055, 0, 0.048, 0.055, c, 14); k.ball(0, -0.055, 0, 0.048, 0.048, 0.048, c, 14, 9); k.can(0, 0, 0, 0.044, 0.055, w, 14); k.ball(0, 0.055, 0, 0.044, 0.044, 0.044, w, 14, 9); k.tube(ring(0.048, 0, 16), 0.005, { c: PAL.plum }, 5); }, -0.65);
  },
  /** A blown bulb: smoky glass, a lit thread. */
  bulb(k) {
    k.ball(0, 0.03, 0, 0.074, 0.078, 0.074, { c: '#cfd3e6', glow: '#a9a6c4', power: 0.75, gloss: 1, foot: 0.85 }, 14, 10); k.lathe(0, 0, [[0.03, -0.075], [0.034, -0.05], [0.048, -0.02]], { c: '#cfd3e6', foot: 0.8 }, 12); k.lathe(0, 0, [[0.014, -0.115], [0.032, -0.105], [0.034, -0.06], [0.028, -0.055]], { c: PAL.amber, foot: 0.75 }, 12);
    front(k, () => { k.tube([[-0.04, 0.04, 0.066], [-0.014, 0.1, 0.05], [0.006, 0.05, 0.075], [0.036, 0.104, 0.04]], 0.0135, { c: PAL.clayDark, glow: PAL.danger, power: 1.6, slot: 1 }, 5); });
  },
  /** The flash canister, ring still swinging. */
  can(k) {
    k.lathe(0, 0, [[0.04, -0.1], [0.05, -0.09], [0.05, 0.05], [0.036, 0.066], [0.024, 0.07], [0.024, 0.09], [0, 0.092]], { c: PAL.steelLight, gloss: 0.6, foot: 0.7 }, 14); for (const y of [-0.055, 0.012]) k.lathe(0, 0, [[0.052, y], [0.053, y + 0.026]], { ...lit(0.7) }, 14);
    front(k, () => { k.box(0.0, 0.072, -0.01, 0.07, 0.088, 0.01, { c: PAL.clay, r: 0.005, under: true }); k.tube(Array.from({ length: 13 }, (_, i) => [0.075 + Math.cos(i / 12 * 6.283) * 0.026, 0.045 + Math.sin(i / 12 * 6.283) * 0.026, 0] as V3), 0.006, { c: PAL.amber }, 5); });
  },
  gift(k) {
    k.block(0, -0.085, 0, 0.14, 0.11, 0.14, { ...lit(0.25), r: 0.012, foot: 0.75 }); k.block(0, 0.02, 0, 0.156, 0.035, 0.156, { ...lit(0.35), r: 0.01, hi: 0.35 });
    for (const [w, d] of [[0.034, 0.16], [0.16, 0.034]]) k.block(0, -0.086, 0, w, 0.146, d, { c: PAL.cream, r: 0.005 }); front(k, () => { for (const x of [-1, 1]) k.ball(x * 0.034, 0.078, 0, 0.034, 0.022, 0.018, { c: PAL.cream }, 9, 6); });
  },
  /** A pocket scanner: stub aerial, lit dial, grille. */
  radio(k) {
    front(k, () => { k.box(-0.052, -0.095, -0.026, 0.052, 0.06, 0.026, { c: PAL.clay, r: 0.014, hi: 0.35, under: true, foot: 0.75 }); k.box(-0.036, 0.004, 0.018, 0.036, 0.044, 0.032, { ...lit(1), r: 0.006, under: true }); for (const y of [-0.024, -0.046, -0.068]) k.box(-0.034, y - 0.006, 0.02, 0.034, y + 0.006, 0.031, { c: PAL.plum, r: 0.004, under: true }); k.tube([[0.034, 0.055, 0], [0.034, 0.135, 0]], 0.012, { c: PAL.ink }, 7, 0.009, true); k.ball(0.034, 0.14, 0, 0.016, 0.016, 0.016, lit(1), 8, 5); });
  },
  tape(k) {
    front(k, () => { k.box(-0.095, -0.062, -0.016, 0.095, 0.062, 0.016, { c: PAL.steelLight, r: 0.012, hi: 0.35, under: true, foot: 0.8 }); k.box(-0.076, -0.024, 0.01, 0.076, 0.046, 0.021, { ...lit(0.45), r: 0.006, under: true }); k.box(-0.05, -0.012, 0.014, 0.05, 0.022, 0.025, { c: PAL.ink, r: 0.006, under: true }); for (const x of [-0.03, 0.03]) k.ball(x, 0.005, 0.024, 0.015, 0.015, 0.008, { c: PAL.cream }, 10, 5); k.box(-0.045, -0.058, 0.01, 0.045, -0.038, 0.021, { c: PAL.plumLight, r: 0.004, under: true }); });
  },
  /** Sweet talk: a fat speech bubble with a laughing mouth in it. */
  bubble(k) {
    front(k, () => {
      k.box(-0.105, -0.045, -0.022, 0.105, 0.085, 0.022, { ...lit(0.35), r: 0.03, hi: 0.35, under: true, foot: 0.85 }); k.slab([[-0.06, -0.039], [-0.052, -0.11], [0.0, -0.039]], -0.014, 0.014, { ...lit(0.3), under: true }, 0.006);
      // A laughing mouth: teeth on top, a tongue below.
      k.slab([[-0.062, 0.055], [-0.048, 0.008], [-0.022, -0.018], [0.022, -0.018], [0.048, 0.008], [0.062, 0.055]], 0.016, 0.028, { c: PAL.ink, foot: 1 }, 0.003); k.box(-0.048, 0.038, 0.022, 0.048, 0.054, 0.033, { c: PAL.cream, r: 0.003, under: true }); k.ball(0, 0.0, 0.028, 0.026, 0.0165, 0.008, { c: PAL.danger, foot: 1 }, 10, 5);
    });
  },
  /** The jammer: a little cream drone, struck out by a fat ring. */
  nodrone(k) {
    const c = { c: PAL.cream, foot: 0.85, hi: 0.2 };
    front(k, () => {
      k.tube(Array.from({ length: 29 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return [Math.cos(a) * 0.122, Math.sin(a) * 0.122, -0.03] as V3; }), 0.0165, { ...lit(0.55) }, 7); k.tube([[-0.086, 0.086, -0.03], [0.086, -0.086, -0.03]], 0.0145, { ...lit(0.55) }, 7);
      k.ball(0, -0.012, 0.02, 0.05, 0.038, 0.034, c, 12, 8); k.ball(0, -0.022, 0.054, 0.018, 0.018, 0.01, { c: PAL.ink }, 8, 5);
      for (const x of [-1, 1]) { k.tube([[x * 0.03, -0.002, 0.02], [x * 0.074, 0.03, 0.02]], 0.011, c, 6); k.ball(x * 0.076, 0.046, 0.02, 0.044, 0.011, 0.02, { c: PAL.steel }, 10, 5); }
    });
  },
  shirt(k) {
    front(k, () => {
      const c = { ...lit(0.3), under: true, foot: 0.85, hi: 0.3 };
      for (const x of [-1, 1]) {
        k.at([x * 0.031, 0, 0], () => k.box(-0.0285, -0.1, -0.024, 0.0285, 0.075, 0.024, { ...c, r: 0.012 })); k.at([x * 0.06, 0.066, 0], () => { k.box(-0.022, -0.15, -0.02, 0.022, 0.006, 0.02, { ...c, r: 0.014 }); k.box(-0.023, -0.166, -0.021, 0.023, -0.138, 0.021, { c: PAL.cream, r: 0.006, under: true }); }, [0, 0, x * 0.52]);
        k.at([x * 0.024, 0.078, 0.006], () => k.box(-0.012, -0.022, -0.03, 0.012, 0.022, 0.026, { c: PAL.cream, r: 0.006, under: true }), [0, 0, x * -0.5]);
      }
      k.box(-0.058, -0.112, -0.023, 0.058, -0.09, 0.023, { c: PAL.cream, r: 0.006, under: true }); k.box(-0.012, -0.09, -0.016, 0.012, 0.06, 0.014, { c: PAL.ink, r: 0.002, under: true });
    });
  },
  heart(k) { front(k, () => { const c = { ...lit(0.4), gloss: 0.8, foot: 0.8, under: true }; for (const x of [-1, 1]) k.ball(x * 0.04, 0.03, 0, 0.054, 0.054, 0.036, c, 12, 8); k.slab([[0, -0.105], [0.086, 0.008], [0.05, 0.05], [-0.05, 0.05], [-0.086, 0.008]], -0.03, 0.03, c, 0.018); }); },
  /** Somebody's stash: a tied sack with a coin on it. */
  sack(k) {
    k.lathe(0, 0, [[0.05, -0.1], [0.088, -0.07], [0.092, -0.02], [0.06, 0.03], [0.026, 0.05], [0.028, 0.062], [0.05, 0.095], [0, 0.085]], { c: PAL.woodLight, foot: 0.7 }, 13); k.tube(ring(0.028, 0.053, 12), 0.01, { c: PAL.clay }, 6);
    front(k, () => { k.at([0, -0.03, 0.088], () => k.lathe(0, 0, [[0, -0.01], [0.046, -0.01], [0.05, 0], [0.042, 0.01], [0, 0.007]], { ...lit(0.5), gloss: 0.8 }, 14), [Math.PI / 2 - 0.12, 0, 0]); });
  },
  /** A fat magnifier: a tinted ring round pale glass. */
  lens(k) { front(k, () => { k.at([-0.012, 0.03, 0], () => { k.lathe(0, 0, [[0, -0.006], [0.058, -0.006], [0.058, 0.006], [0, 0.014]], { c: PAL.glass, glow: PAL.glass, power: 0.25, gloss: 1, under: true }, 16); k.tube(ring(0.066, 0, 20), 0.017, { ...lit(0.5) }, 7); }, [Math.PI / 2, 0, 0]); k.tube([[0.04, -0.028, 0], [0.09, -0.1, 0]], 0.02, { c: PAL.wood }, 7, 0.024, true); }); },
  /** A padded climbing glove, palm out. */
  glove(k) {
    front(k, () => { const c = { ...lit(0.25), foot: 0.8 }; k.box(-0.05, -0.05, -0.024, 0.05, 0.03, 0.024, { ...c, r: 0.02, under: true }); [-0.038, -0.013, 0.013, 0.038].forEach((x, i) => k.tube([[x, 0.02, 0], [x * 1.12, 0.082 - 0.014 * Math.abs(i - 1.4), 0]], 0.0165, c, 7, 0.0155, true)); k.tube([[0.04, -0.02, 0], [0.088, 0.028, 0]], 0.0175, c, 7, 0.016, true); k.box(-0.046, -0.1, -0.026, 0.046, -0.045, 0.026, { c: PAL.cream, r: 0.012, under: true }); k.box(-0.032, -0.036, 0.018, 0.032, 0.008, 0.03, { c: PAL.plum, r: 0.008, under: true }); });
  },
  /** A forged metro ticket: a tinted card with a cream stub to tear off, bitten at the fold, an arrow for the way. */
  ticket(k) {
    front(k, () => {
      const c = { ...lit(0.35), foot: 0.88, hi: 0.35, under: true, r: 0.008 }, stub = { c: PAL.cream, foot: 0.88, hi: 0.2, under: true, r: 0.008 };
      k.box(-0.036, -0.056, -0.008, 0.108, 0.056, 0.008, c);
      // The bites above and below the fold: the stub hangs on by the middle.
      k.box(-0.05, -0.038, -0.006, -0.032, 0.038, 0.006, { ...stub, r: 0.004 }); k.box(-0.108, -0.056, -0.008, -0.046, 0.056, 0.008, stub);
      for (const y of [-0.026, 0, 0.026]) k.box(-0.092, y - 0.006, 0.004, -0.062, y + 0.006, 0.012, { c: PAL.plum, r: 0.003, under: true });
      k.box(-0.008, -0.011, 0.004, 0.044, 0.011, 0.015, { c: PAL.cream, r: 0.004, under: true }); k.slab([[0.04, -0.034], [0.082, 0], [0.04, 0.034]], 0.004, 0.015, { c: PAL.cream, under: true, foot: 1 }, 0.003);
    });
  },
  /** A stubby spring, foot at the origin, a cream cap to stand on. */
  coil(k) { k.tube(Array.from({ length: 22 }, (_, i) => { const a = (i / 21) * Math.PI * 5; return [Math.cos(a) * 0.06, 0.014 + (i / 21) * 0.1, Math.sin(a) * 0.06] as V3; }), 0.0105, { ...lit(0.6), foot: 0.9 }, 6, 0.0105, true); k.can(0, 0.115, 0, 0.07, 0.014, { c: PAL.cream, hi: 0.3 }, 12); },
  /** A painted target with a dart in it. */
  target(k) {
    front(k, () => {
      const rim = (r0: number, r1: number, z: number, p: object) => k.at([0, 0, 0], () => k.lathe(0, 0, r0 ? [[r0, -z], [r1, -z], [r1, z], [r0, z]] : [[0, -z], [r1, -z], [r1, z], [0, z]], p as never, 22), [Math.PI / 2, 0, 0]);
      rim(0, 0.104, 0.012, { c: PAL.cream, foot: 0.85, hi: 0.2 }); rim(0.054, 0.082, 0.016, { ...lit(0.4) }); rim(0, 0.028, 0.017, { ...lit(0.4) });
      k.tube([[0.004, 0.004, 0.014], [0.05, 0.044, 0.09]], 0.0075, { c: PAL.steelLight }, 6); for (const [x, y] of [[0.018, -0.012], [-0.012, 0.018]]) k.tube([[0.05, 0.044, 0.09], [0.066 + x, 0.058 + y, 0.112]], 0.0085, { c: PAL.amber }, 5);
    });
  },
  /** A roadblock: two striped planks on trestles, a lamp at each end in the tint. Base at the origin, a fifth of a cell wide. */
  barrier(k) {
    for (const s of [-1, 1]) {
      for (const z of [-1, 1]) k.tube([[s * 0.076, 0.002, z * 0.03], [s * 0.076, 0.094, z * 0.004]], 0.0058, { c: PAL.plumLight, foot: 0.8 }, 6);
      k.can(s * 0.076, 0.094, 0, 0.009, 0.008, { c: PAL.plum }, 8); k.ball(s * 0.076, 0.111, 0, 0.0125, 0.013, 0.0125, { ...lit(1.2), gloss: 0.8 }, 9, 7);
    }
    for (const [y0, y1] of [[0.062, 0.092], [0.024, 0.046]]) {
      k.box(-0.1, y0, -0.008, 0.1, y1, 0.008, { c: PAL.cream, r: 0.0035, hi: 0.3, foot: 0.85, under: true });
      for (let i = 0; i < 4; i++) { const x = -0.092 + i * 0.05, d = (y1 - y0) * 0.5; k.slab([[x, y0 + 0.002], [x + 0.022, y0 + 0.002], [x + 0.022 + d, y1 - 0.002], [x + d, y1 - 0.002]], -0.0095, 0.0095, { c: PAL.room, foot: 0.9 }, 0.001); }
    }
  },
  /** A laundry sack in its owner's colour, stuffed until it slumps: lumps of washing push out all round, a cream cord ties
   *  the neck under a wide ruffle, and a striped sock hangs out limp. No loop and no arch in the outline: with those it
   *  read as a teapot. Base at the origin. */
  laundry(k) {
    const cloth = { c: W, slot: 1, foot: 0.66, hi: 0.2 }, from = k.mark;
    k.lathe(0, 0, [[0, 0], [0.076, 0.002], [0.106, 0.028], [0.108, 0.07], [0.092, 0.125], [0.066, 0.17], [0.036, 0.196]], cloth, 16);
    for (const [x, y, z, r] of [[0.044, 0.062, 0.046, 0.072], [-0.05, 0.058, 0.034, 0.07], [0.046, 0.06, -0.04, 0.07], [-0.036, 0.056, -0.05, 0.068], [0.004, 0.118, 0.036, 0.062], [0.03, 0.128, -0.014, 0.058], [-0.034, 0.124, -0.004, 0.06]]) k.ball(x, y, z, r, r * 0.92, r, cloth, 12, 8);
    k.melt(from, 0, 0.08, 0, 0.9, 0.62);
    // The ruffle: a wide wavy collar over the cord, with the dark of the bag inside.
    const n = 24, wave = (r: number, y: number, up: number): V3[] => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2, q = Math.sin(a * 7); return [Math.cos(a) * (r + q * up), y + q * up, Math.sin(a) * (r + q * up)]; });
    const lo = wave(0.03, 0.204, 0), hi = wave(0.07, 0.24, 0.0055);
    for (let i = 0; i < n; i++) k.panel(lo[i], lo[i + 1], hi[i + 1], hi[i], { ...cloth, out: [0, 1, 0] }, [0.5, 0.5, 1, 1]);
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; k.panel(lo[i], lo[i + 1], hi[i + 1], hi[i], { ...cloth, out: [Math.cos(a), -0.4, Math.sin(a)] }, [0.8, 0.8, 1, 1]); }
    k.tube(hi, 0.0065, { ...cloth, foot: 0.95 }, 5);
    k.tube(ring(0.038, 0.2, 14), 0.0115, { c: PAL.cream }, 6);
    for (const [x, z, y] of [[0.074, 0.05, 0.128], [0.05, 0.08, 0.104]] as const) { k.bend([[x * 0.5, 0.198, z * 0.5], [x * 1.08, 0.168, z * 1.08], [x * 1.22, y, z * 1.22]], 0.006, { c: PAL.cream }, 5, 5); k.ball(x * 1.24, y - 0.006, z * 1.24, 0.012, 0.014, 0.012, { c: PAL.wood, hi: 0.3 }, 7, 5); }
    // A cream patch sewn on the side you see, and what did not fit: a striped sock over the edge, shirts welling up.
    k.at([0.111, 0.074, 0.03], () => k.box(-0.006, -0.026, -0.024, 0.01, 0.026, 0.024, { c: PAL.cream, r: 0.005 }), [0, -0.25, 0.12]);
    const sock = (a: V3[], c: string) => k.bend(a, 0.016, { c, foot: 0.95 }, 4, 7, 0.016, true);
    sock([[-0.016, 0.226, 0.04], [-0.032, 0.246, 0.07], [-0.038, 0.226, 0.09]], PAL.cream); sock([[-0.038, 0.226, 0.09], [-0.039, 0.212, 0.096], [-0.04, 0.198, 0.098]], PAL.clay); sock([[-0.04, 0.198, 0.098], [-0.041, 0.18, 0.102], [-0.038, 0.166, 0.104]], PAL.cream); k.ball(-0.028, 0.158, 0.108, 0.024, 0.0165, 0.017, { c: PAL.clay }, 8, 6);
    for (const [x, z, r, c] of [[-0.02, -0.012, 0.034, '#8fc0c4'], [0.018, -0.02, 0.03, PAL.cream], [0.014, 0.018, 0.031, '#8fc0c4']] as const) k.ball(x, 0.232, z, r, r * 0.8, r, { c, foot: 0.8 }, 9, 6);
  },
  washing,
};
export function toyMesh(t: Toy): Clay { const k = new Clay(); MAKE[t](k); return k; }
