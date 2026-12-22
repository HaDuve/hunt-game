// One thing per district you can steer by: it stands on the tallest roof, shows over the houses, and is lit at night.
// Frame: the middle of a roof cell, y = 0 on the felt. Kept under a cell wide, so it never leaves its own building.
import { blend } from '../neon';
import { Clay, type Paint, type V3 } from './clay';
import type { Quarter } from './districts';
import { PAL } from './look';
import { icon } from './signs';

const TAU = Math.PI * 2;
const ring = (r: number, y: number, n = 16): V3[] => Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * TAU) * r, y, Math.sin((i / n) * TAU) * r]);
const lit = (c: string, power = 1.4): Paint => ({ c: blend(c, '#ffffff', 0.15), glow: c, power, foot: 1 });
/** Turned to look down the camera's diagonal. */
const facing = (k: Clay, y: number, draw: () => void) => k.at([0, y, 0], draw, [0, Math.PI / 4, 0]);

export function landmark(k: Clay, q: Quarter) {
  const stone: Paint = { c: blend(q.walls[2], PAL.cream, 0.25), r: 0.018, hi: 0.3, foot: 0.72 }, trim: Paint = { c: q.trim, r: 0.012, hi: 0.35, foot: 0.85 }, roof: Paint = { c: q.roofs[0], hi: 0.22, foot: 0.8 }, iron: Paint = { c: PAL.plumMid, r: 0.01, hi: 0.35, foot: 0.75 };
  switch (q.landmark) {
    case 'clock': {
      // A clock tower with a face on each side you can see, a bell under the cap.
      k.block(0, 0, 0, 0.46, 0.5, 0.46, stone); k.block(0, 0.48, 0, 0.52, 0.05, 0.52, trim); k.block(0, 0.53, 0, 0.42, 0.36, 0.42, stone); k.block(0, 0.87, 0, 0.5, 0.05, 0.5, trim);
      for (const r of [0, Math.PI / 2]) k.at([0, 0.71, 0], () => { k.at([0, 0, 0.21], () => { k.at([0, 0, 0], () => { k.lathe(0, 0, [[0.155, 0], [0.155, 0.016], [0.135, 0.022]], { c: PAL.woodDark, foot: 1 }, 20); k.lathe(0, 0, [[0.136, 0.014], [0, 0.015]], { c: '#fff2d8', top: '#fff2d8', glow: '#ffdf9f', foot: 1 }, 20); }, [Math.PI / 2, 0, 0]); for (const [a, l, w] of [[1.1, 0.075, 0.011], [2.5, 0.11, 0.008]]) k.tube([[0, 0, 0.022], [Math.cos(a) * l, Math.sin(a) * l, 0.022]], w, { c: PAL.ink, foot: 1 }, 4); for (let i = 0; i < 12; i++) k.ball(Math.cos((i / 12) * TAU) * 0.118, Math.sin((i / 12) * TAU) * 0.118, 0.018, 0.007, 0.007, 0.004, { c: PAL.ink, foot: 1 }, 5, 3); }); }, [0, r, 0]);
      for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) k.block(a, 0.92, b, 0.05, 0.17, 0.05, trim); k.lathe(0, 0, [[0.075, 0.95], [0.05, 0.99], [0.04, 1.05], [0, 1.07]], { c: PAL.amber, foot: 0.8 }, 10);
      k.at([0, 1.09, 0], () => k.lathe(0, 0, [[0.36, 0], [0.34, 0.03], [0.2, 0.18], [0.03, 0.42], [0, 0.44]], roof, 4), [0, Math.PI / 4, 0]); k.ball(0, 1.55, 0, 0.026, 0.026, 0.026, lit(PAL.amber), 7, 5); break;
    }
    case 'spire': {
      // A glass needle, light climbing it in rings.
      k.lathe(0, 0, [[0.27, 0], [0.27, 0.06], [0.2, 0.09]], iron, 12); k.lathe(0, 0, [[0.18, 0.08], [0.13, 0.7], [0.05, 1.3], [0.012, 1.62], [0, 1.64]], { c: '#7fa6d8', gloss: 0.9, glow: '#24406e', foot: 0.7 }, 10);
      for (const [y, r, c] of [[0.3, 0.19, PAL.cyan], [0.62, 0.165, PAL.magenta], [0.92, 0.125, PAL.cyan], [1.16, 0.09, PAL.magenta]] as const) k.tube(ring(r, y), 0.013, lit(c), 5); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; k.tube([[Math.cos(a) * 0.23, 0.06, Math.sin(a) * 0.23], [Math.cos(a) * 0.1, 0.95, Math.sin(a) * 0.1]], 0.012, { c: PAL.steelLight }, 4); }
      k.ball(0, 1.66, 0, 0.026, 0.026, 0.026, lit(PAL.danger, 1.6), 7, 5); break;
    }
    case 'crane': {
      // A dock crane: lattice mast, long jib, a container on the hook.
      const y: Paint = { c: '#e0a23a', r: 0.01, hi: 0.35, foot: 0.75 }; k.block(0, 0, 0, 0.34, 0.08, 0.34, iron); for (const a of [-0.07, 0.07]) for (const b of [-0.07, 0.07]) k.tube([[a, 0.06, b], [a, 1.02, b]], 0.013, y, 4);
      for (let i = 0; i < 7; i++) { const v = 0.12 + i * 0.13, s = i % 2 ? 1 : -1; k.tube([[-0.07 * s, v, 0.07], [0.07 * s, v + 0.13, 0.07]], 0.008, y, 4); k.tube([[0.07, v, 0.07 * s], [0.07, v + 0.13, -0.07 * s]], 0.008, y, 4); }
      facing(k, 1.02, () => { k.block(-0.02, 0, 0, 0.18, 0.15, 0.16, { ...y, c: PAL.clay }); k.box(0.03, 0.05, 0.075, 0.075, 0.12, 0.085, { c: PAL.glass, glow: PAL.room, r: 0.003 }); for (const [v, z] of [[0.13, -0.035], [0.13, 0.035], [0.21, 0]]) k.tube([[-0.38, v, z], [0.5, v, z]], 0.01, y, 4); for (let i = 0; i < 9; i++) k.tube([[-0.36 + i * 0.1, 0.13, i % 2 ? 0.035 : -0.035], [-0.31 + i * 0.1, 0.21, 0]], 0.006, y, 3); k.block(-0.33, 0.0, 0, 0.12, 0.13, 0.12, { c: PAL.steel, r: 0.01 }); k.tube([[0, 0.15, 0], [0, 0.4, 0]], 0.012, y, 4); for (const u of [-0.36, 0.46]) k.tube([[0, 0.4, 0], [u, 0.21, 0]], 0.005, { c: PAL.plum }, 3); k.tube([[0.38, 0.13, 0], [0.38, -0.2, 0]], 0.004, { c: PAL.ink }, 3); k.box(0.27, -0.32, -0.05, 0.49, -0.21, 0.05, { c: PAL.teal, r: 0.01, hi: 0.35, under: true }); for (let i = 0; i < 6; i++) k.box(0.285 + i * 0.034, -0.31, 0.05, 0.302 + i * 0.034, -0.22, 0.056, { c: PAL.tealLight, r: 0.002 }); k.ball(0, 0.415, 0, 0.02, 0.02, 0.02, lit(PAL.danger, 1.6), 6, 4); k.ball(0.5, 0.2, 0, 0.016, 0.016, 0.016, lit(PAL.danger, 1.6), 6, 4); }); break;
    }
    case 'windmill': {
      k.lathe(0, 0, [[0.27, 0], [0.25, 0.05], [0.17, 0.72], [0.19, 0.74], [0.19, 0.77]], { ...stone, c: q.trim }, 10); for (const [v, r] of [[0.2, 0.236], [0.5, 0.203]]) k.lathe(0, 0, [[r, v], [r + 0.006, v + 0.01], [r, v + 0.05]], { c: q.wood[0], foot: 1 }, 10); k.lathe(0, 0, [[0.215, 0.76], [0.19, 0.86], [0.1, 0.98], [0, 1.02]], roof, 10);
      facing(k, 0, () => { for (const v of [0.12, 0.4]) { k.box(-0.055, v, 0.17, 0.055, v + 0.15, 0.24 - v * 0.09, trim); k.panel([-0.04, v + 0.015, 0.245 - v * 0.09], [0.04, v + 0.015, 0.245 - v * 0.09], [0.04, v + 0.135, 0.245 - v * 0.09], [-0.04, v + 0.135, 0.245 - v * 0.09], { c: '#ffd9a0', glow: PAL.room }); }
        k.at([0, 0.84, 0.25], () => { k.at([0, 0, -0.06], () => k.lathe(0, 0, [[0.03, -0.05], [0.036, 0.05], [0.02, 0.08], [0, 0.085]], { c: PAL.woodDark, foot: 1 }, 8), [Math.PI / 2, 0, 0]); for (let i = 0; i < 4; i++) k.at([0, 0, 0], () => { k.tube([[0, 0, 0], [0, 0.46, 0]], 0.012, { c: PAL.woodDark }, 4); for (let j = 0; j < 5; j++) k.box(0.012, 0.1 + j * 0.07, -0.004, 0.12, 0.16 + j * 0.07, 0.006, { c: j % 2 ? PAL.cream : blend(PAL.cream, q.wood[1], 0.3), r: 0.002, under: true }); k.tube([[0.12, 0.09, 0], [0.12, 0.45, 0]], 0.007, { c: PAL.wood }, 4); k.ball(0, 0.47, 0, 0.012, 0.012, 0.012, lit(PAL.bulb, 1.2), 5, 4); }, [0, 0, i * Math.PI / 2 + 0.35]); }); }); break;
    }
    case 'bowl': {
      // The night market's noodle bowl, chopsticks and steam in neon.
      k.lathe(0, 0, [[0.16, 0], [0.16, 0.05], [0.12, 0.08], [0.13, 0.13], [0.3, 0.3], [0.38, 0.5], [0.39, 0.53], [0.35, 0.53], [0.33, 0.49]], { c: '#c23f38', hi: 0.2, foot: 0.7 }, 20); k.lathe(0, 0, [[0.345, 0.485], [0, 0.5]], { c: '#eeb35a', top: '#eeb35a', glow: '#4a2c0e', foot: 1 }, 18); k.tube(ring(0.335, 0.4, 20), 0.014, lit(PAL.amber), 5);
      for (let i = 0; i < 7; i++) k.bend(Array.from({ length: 5 }, (_, j) => { const a = i * 0.9 + j * 0.8, r = 0.06 + ((i * 3) % 5) * 0.045; return [Math.cos(a) * r, 0.505 + (j % 2) * 0.025, Math.sin(a) * r] as V3; }), 0.016, { c: '#ffdf9c', glow: '#3a2810' }, 10, 5); for (const [u, w] of [[0.16, -0.1], [-0.05, 0.2]]) { k.lathe(u, w, [[0.07, 0.5], [0.075, 0.53], [0.05, 0.55], [0, 0.555]], { c: PAL.cream, foot: 0.9 }, 10); k.ball(u, 0.55, w, 0.032, 0.02, 0.032, { c: '#f0933a', foot: 1 }, 8, 4); }
      for (const s of [0, 0.07]) k.tube([[-0.3 + s, 0.52, 0.05 - s], [0.16 + s, 1.02, -0.28 - s]], 0.017, { c: PAL.woodDark }, 6, 0.024); facing(k, 0.62, () => { for (const [u, c] of [[-0.14, PAL.magenta], [0, PAL.cyan], [0.14, PAL.magenta]] as const) k.bend([[u, 0, 0], [u + 0.05, 0.1, 0], [u - 0.03, 0.22, 0], [u + 0.03, 0.34, 0]], 0.014, lit(c), 10, 5); }); break;
    }
    case 'dome': {
      // An observatory, its slit open on a telescope.
      k.lathe(0, 0, [[0.36, 0], [0.36, 0.05], [0.32, 0.07], [0.32, 0.3], [0.36, 0.32], [0.36, 0.36]], { ...stone, c: q.trim }, 16); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; k.at([Math.cos(a) * 0.32, 0.19, Math.sin(a) * 0.32], () => k.box(-0.01, -0.07, -0.045, 0.012, 0.07, 0.045, { c: '#ffd9a0', glow: PAL.room, r: 0.005, foot: 1 }), [0, -a, 0]); }
      k.lathe(0, 0, [[0.34, 0.36], [0.335, 0.47], [0.28, 0.6], [0.17, 0.69], [0, 0.72]], { c: '#4f8c86', hi: 0.1, foot: 0.75 }, 18); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.bend([[Math.cos(a) * 0.342, 0.37, Math.sin(a) * 0.342], [Math.cos(a) * 0.285, 0.6, Math.sin(a) * 0.285], [0, 0.725, 0]], 0.007, { c: '#8fc4b4' }, 6, 4); }
      facing(k, 0, () => { k.at([0, 0.56, 0.2], () => { k.box(-0.055, -0.16, 0.02, 0.055, 0.12, 0.09, { c: PAL.ink, glow: '#1c2f50', r: 0.01 }); k.lathe(0, 0, [[0.035, 0.0], [0.035, 0.22], [0.047, 0.225], [0.047, 0.3], [0.036, 0.3], [0, 0.285]], { c: PAL.cream, top: '#3f6fa0', foot: 0.85 }, 12); k.lathe(0, 0, [[0.049, 0.235], [0.051, 0.24], [0.049, 0.25]], lit(PAL.cyan, 1), 12); }, [0.85, 0, 0]); }); break;
    }
    case 'departures': {
      // The station's split-flap board on a steel arch, a clock on top.
      facing(k, 0, () => {
        for (const u of [-0.4, 0.4]) { k.block(u, 0, 0, 0.1, 0.05, 0.16, iron); k.tube([[u, 0.03, 0], [u, 0.8, 0]], 0.024, iron, 6); k.tube([[u, 0.03, -0.13], [u, 0.42, 0]], 0.014, iron, 5); }
        k.box(-0.47, 0.3, -0.045, 0.47, 0.82, 0.045, { ...iron, c: PAL.ink, r: 0.025, under: true }); k.box(-0.44, 0.72, 0.04, 0.44, 0.795, 0.052, { c: '#4fa3ff', glow: '#2f7dff', r: 0.006, foot: 1 });
        for (let j = 0; j < 4; j++) for (let i = 0; i < 11; i++) { if (i === 3 || i === 9 || (i * 5 + j * 3) % 11 === 0) continue; const c = i > 9 ? (j === 1 ? '#ff8f3a' : '#4fe3a0') : '#ffd27a'; k.box(-0.425 + i * 0.078, 0.345 + j * 0.09, 0.044, -0.36 + i * 0.078, 0.415 + j * 0.09, 0.052, { c: '#2d2840', r: 0.004 }); k.box(-0.413 + i * 0.078, 0.362 + j * 0.09 + ((i + j) % 3) * 0.008, 0.05, -0.372 + i * 0.078, 0.392 + j * 0.09 + ((i * j) % 2) * 0.008, 0.056, { ...lit(c, 1), r: 0.002 }); }
        k.at([0, 0.98, 0], () => { k.at([0, 0, -0.04], () => { k.lathe(0, 0, [[0.16, 0], [0.16, 0.08], [0.14, 0.09], [0, 0.09]], { c: '#fff2d8', top: '#fff2d8', glow: '#ffdf9f', foot: 0.9 }, 22); k.lathe(0, 0, [[0.165, 0.0], [0.17, 0.01], [0.17, 0.085], [0.145, 0.097]], { c: PAL.plumMid }, 22); }, [Math.PI / 2, 0, 0]); for (const [a, l, w] of [[0.4, 0.075, 0.011], [2.2, 0.11, 0.008]]) k.tube([[0, 0, 0.056], [Math.cos(a) * l, Math.sin(a) * l, 0.056]], w, { c: PAL.ink, foot: 1 }, 4); });
      }); break;
    }
    case 'stack': {
      // Two brick chimneys banded in paint, a gantry of pipes between them.
      for (const [u, w, h, r] of [[-0.18, 0.02, 1.35, 0.13], [0.2, -0.05, 0.95, 0.105]]) { k.lathe(u, w, [[r * 1.35, 0], [r * 1.35, 0.09], [r * 1.05, 0.13], [r * 0.72, h - 0.05], [r * 0.95, h - 0.02], [r * 0.95, h + 0.05], [r * 0.7, h + 0.05], [r * 0.6, h]], { c: '#a65c43', top: PAL.ink, foot: 0.68 }, 12); for (const t of [0.62, 0.78]) { const rr = r * (1.06 - 0.34 * t); k.lathe(u, w, [[rr * 1.03, h * t], [rr * 1.05, h * t + 0.01], [rr * 1.0, h * t + 0.1], [rr * 0.98, h * t + 0.11]], { c: PAL.cream, foot: 0.95 }, 12); } k.tube(ring(r * 0.92, h * 0.5, 12).map(([x, y, z]) => [x + u, y, z + w] as V3), 0.01, { c: PAL.steel }, 4); k.ball(u + r * 0.7, h + 0.07, w + r * 0.55, 0.02, 0.02, 0.02, lit(PAL.danger, 1.6), 6, 4); }
      k.bend([[-0.2, 0.3, 0.15], [0, 0.42, 0.2], [0.2, 0.3, 0.1]], 0.03, { c: PAL.steelLight }, 8, 7); k.block(0.05, 0, 0.27, 0.3, 0.12, 0.16, { ...iron, c: PAL.teal }); k.ball(0.14, 0.13, 0.3, 0.028, 0.028, 0.028, { c: PAL.amber }, 7, 5); break;
    }
    case 'cistern': {
      // The suburb's water tower, with a face: somebody up there likes you.
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; k.tube([[Math.cos(a) * 0.33, 0, Math.sin(a) * 0.33], [Math.cos(a) * 0.2, 0.6, Math.sin(a) * 0.2]], 0.02, { c: PAL.cream, foot: 0.7 }, 6); } for (const [v, r] of [[0.2, 0.287], [0.42, 0.24]]) k.tube(ring(r, v, 5).map(([x, y, z]) => { const a = Math.atan2(z, x) + 0.3; return [Math.cos(a) * r, y, Math.sin(a) * r] as V3; }), 0.01, { c: PAL.steel }, 4); k.can(0, 0, 0, 0.03, 0.55, { c: PAL.steelLight }, 7);
      k.lathe(0, 0, [[0.06, 0.5], [0.2, 0.56], [0.33, 0.7], [0.35, 0.84], [0.34, 1.0], [0.36, 1.02], [0.2, 1.17], [0.03, 1.24], [0, 1.25]], { c: '#79b8c4', foot: 0.72, hi: 0.12 }, 18); k.lathe(0, 0, [[0.352, 0.98], [0.37, 1.0], [0.36, 1.03]], { c: PAL.clay, foot: 1 }, 18); k.tube(ring(0.37, 0.72, 18), 0.012, { c: PAL.cream }, 4);
      facing(k, 0.87, () => { for (const u of [-0.1, 0.1]) k.ball(u, 0.03, 0.326, 0.026, 0.036, 0.012, { c: PAL.plum, foot: 1 }, 9, 6); k.bend([[-0.075, -0.045, 0.342], [0, -0.09, 0.345], [0.075, -0.045, 0.342]], 0.011, { c: PAL.plum, foot: 1 }, 8, 5, 0.011, true); for (const u of [-0.17, 0.17]) k.ball(u, -0.025, 0.296, 0.032, 0.02, 0.012, { c: '#e88a92', foot: 1 }, 8, 5); }); k.ball(0, 1.27, 0, 0.022, 0.022, 0.022, lit(PAL.bulb), 6, 4); break;
    }
    case 'star': {
      // The strip's own star: tubes inside tubes on a scaffold.
      facing(k, 0, () => {
        for (const u of [-0.3, 0.3]) { k.tube([[u, 0, 0], [u, 0.62, 0]], 0.018, iron, 5); k.tube([[u, 0, -0.2], [u, 0.45, 0]], 0.012, iron, 4); } for (const v of [0.18, 0.4]) k.tube([[-0.3, v, 0], [0.3, v, 0]], 0.012, iron, 4);
        const star = (R: number): V3[] => Array.from({ length: 11 }, (_, i) => { const a = Math.PI / 2 + (i / 10) * TAU, r = i % 2 ? R * 0.45 : R; return [Math.cos(a) * r, 0.78 + Math.sin(a) * r, 0.02]; });
        const P = star(0.5).slice(0, 10).map(([x, y]) => [x, y] as [number, number]); k.slab(P, -0.03, 0.005, { c: '#2c2046', foot: 0.95, hi: 0.3 }, 0.012); for (const [R, c, r] of [[0.46, PAL.magenta, 0.017], [0.34, PAL.amber, 0.014], [0.22, PAL.cyan, 0.013]] as const) k.tube(star(R), r, lit(c, 1.7), 5);
        for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i / 5) * TAU; k.ball(Math.cos(a) * 0.5, 0.78 + Math.sin(a) * 0.5, 0.02, 0.022, 0.022, 0.022, lit(PAL.bulb, 1.5), 7, 5); }
      }); break;
    }
    case 'cupola': {
      const copper: Paint = { c: '#5f9d8a', hi: 0.12, foot: 0.75 }; k.lathe(0, 0, [[0.4, 0], [0.4, 0.04], [0.36, 0.06], [0.36, 0.1]], trim, 16); k.lathe(0, 0, [[0.24, 0.08], [0.24, 0.42]], { c: PAL.glassDark, glow: blend(PAL.room, '#000000', 0.35), foot: 0.8 }, 12); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.can(Math.cos(a) * 0.32, 0.1, Math.sin(a) * 0.32, 0.028, 0.3, trim, 7); }
      k.lathe(0, 0, [[0.36, 0.39], [0.39, 0.41], [0.39, 0.46], [0.34, 0.48]], trim, 16); k.lathe(0, 0, [[0.34, 0.47], [0.335, 0.58], [0.27, 0.73], [0.15, 0.83], [0.05, 0.86]], copper, 18); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; k.bend([[Math.cos(a) * 0.342, 0.48, Math.sin(a) * 0.342], [Math.cos(a) * 0.275, 0.73, Math.sin(a) * 0.275], [Math.cos(a) * 0.05, 0.865, Math.sin(a) * 0.05]], 0.009, { c: '#a9d2bd' }, 6, 4); }
      k.lathe(0, 0, [[0.075, 0.85], [0.075, 0.95], [0.1, 0.96], [0.04, 1.05], [0.008, 1.1]], trim, 10); k.tube([[0, 1.08, 0], [0, 1.3, 0]], 0.009, { c: PAL.amber }, 5); facing(k, 1.24, () => k.slab([[0, -0.04], [0.16, -0.01], [0.13, 0.03], [0.17, 0.06], [0, 0.07]], -0.004, 0.004, { c: PAL.teal, foot: 0.95 }, 0.002)); k.ball(0, 1.31, 0, 0.016, 0.016, 0.016, { c: PAL.amber }, 6, 4); break;
    }
    case 'relay': {
      // A pirate relay built from what fell off the flyover: dishes, a cat's-eye screen, one long whip.
      for (const [u, w] of [[-0.2, -0.16], [0.2, -0.16], [0, 0.2]]) k.tube([[u, 0, w], [u * 0.25, 0.9, w * 0.25]], 0.017, iron, 5); for (let i = 0; i < 4; i++) { const v = 0.12 + i * 0.2, s = 1 - v * 0.8; k.tube([[-0.2 * s, v, -0.16 * s], [0, v + 0.05, 0.2 * s], [0.2 * s, v, -0.16 * s], [-0.2 * s, v, -0.16 * s]], 0.009, { c: PAL.steel }, 4); }
      const dish = (y: number, a: number, r: number, c: string) => k.at([Math.cos(a) * 0.12, y, Math.sin(a) * 0.12], () => { k.lathe(0, 0, [[0, -0.05], [r * 0.6, -0.02], [r, 0.05], [r * 0.95, 0.055], [r * 0.5, 0.0], [0, -0.02]], { c, foot: 0.8, under: true }, 16); k.tube([[0, -0.02, 0], [0, 0.13, 0]], 0.009, { c: PAL.steel }, 4); k.ball(0, 0.135, 0, 0.02, 0.02, 0.02, lit(PAL.magenta), 6, 4); }, [Math.PI / 2 - 0.35, 0, -a + Math.PI / 2]);
      dish(0.42, 0.2, 0.2, PAL.cream); dish(0.78, 1.35, 0.16, '#e0a23a'); facing(k, 0.55, () => { k.box(-0.3, -0.1, 0.1, -0.06, 0.09, 0.15, { ...iron, c: PAL.ink, under: true }); k.at([-0.18, 0, 0.158], () => icon(k, 'cat', 0, 0, 0.14, PAL.cyan, PAL.magenta, 0, 0.009)); });
      k.tube([[0, 0.88, 0], [0.01, 1.2, 0], [0.05, 1.5, 0.02]], 0.01, iron, 5, 0.005); k.ball(0.05, 1.51, 0.02, 0.022, 0.022, 0.022, lit(PAL.danger, 1.6), 6, 4); for (const [u, w, c] of [[-0.26, 0.14, PAL.teal], [0.27, 0.12, PAL.clay]] as const) k.block(u, 0, w, 0.18, 0.13, 0.15, { c, r: 0.014, hi: 0.35, foot: 0.7 });
    }
  }
}
