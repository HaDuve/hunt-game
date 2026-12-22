// Wall finishes and the buildings with a character of their own (city.ts LOOKS): glass towers, containers, sheds, stone
// halls, tents, flyover pillars, neon bars, half-timber. Everything is drawn in a wall's own frame: u along it 0..1, v up,
// z out of it; footprints and heights are the plain house's, so roofs, ladders and sight lines don't move.
import { blend } from '../neon';
import { hash } from '../props';
import { Clay, type Paint, type V3 } from './clay';
import { PAL } from './look';
import { mark } from './signs';

const line = (k: Clay, u0: number, v0: number, u1: number, v1: number, z: number, c: string) => k.panel([u0, v0, z], [u1, v0, z], [u1, v1, z], [u0, v1, z], { c, out: [0, 0, 1] });
/** The finish of an ordinary wall from `lo` to `H` (render.ts Facade): brick 1, sheet 2, siding 3, panels 4, ashlar 5, timber 6, pilasters 7, bands 8. */
export function finish(k: Clay, face: number, lo: number, H: number, wall: string, trim: string, seed: number) {
  const d = blend(wall, PAL.plum, 0.2), l = blend(wall, PAL.cream, 0.22), h = (i: number) => hash(seed, i, 970), top = H - 0.04;
  if (face === 1) for (let i = 0; i < 9; i++) {
    // Bricks showing through in little groups, never a full pattern.
    const u = 0.07 + h(i) * 0.7, v = lo + 0.08 + h(i + 20) * (top - lo - 0.18); for (const [a, b] of i % 2 ? [[0, 0], [0.07, 0], [0.035, 0.03]] : [[0, 0], [0.035, 0.03]]) if (v + b + 0.022 < top) k.box(u + a, v + b, -0.005, u + a + 0.062, v + b + 0.022, 0.007, { c: (i + (a ? 1 : 0)) % 3 ? d : l, r: 0.003 });
  }
  else if (face === 2) for (let i = 0; i < 9; i++) line(k, 0.06 + i * 0.105, lo + 0.06, 0.09 + i * 0.105, top, 0.004, i % 3 ? d : l);
  else if (face === 3) for (let v = lo + 0.1; v < top - 0.02; v += 0.075) { line(k, 0.05, v, 0.95, v + 0.009, 0.004, d); line(k, 0.05, v + 0.009, 0.95, v + 0.016, 0.004, l); }
  else if (face === 4) for (const u of [0.04, 0.96]) line(k, u - 0.006, lo + 0.06, u + 0.006, top, 0.004, d);
  else if (face === 5) for (let v = lo + 0.13, j = 0; v < top; v += 0.13, j++) { line(k, 0.05, v - 0.004, 0.95, v + 0.004, 0.004, d); for (const u of j % 2 ? [0.12, 0.88] : [0.06, 0.94]) line(k, u - 0.004, v - 0.13, u + 0.004, v, 0.004, d); }
  else if (face === 6) {
    const b: Paint = { c: blend(PAL.woodDark, wall, 0.12), r: 0.008, hi: 0.25 }; for (const u of [0.04, 0.96]) k.box(u - 0.028, lo, -0.01, u + 0.028, top, 0.018, b); k.box(0, top - 0.05, -0.01, 1, top, 0.018, b);
    for (const [a, e] of [[0.07, 0.2], [0.93, 0.8]]) k.tube([[a, lo + 0.06, 0.008], [e, top - 0.05, 0.008]], 0.016, { c: b.c }, 4);
  }
  else if (face === 7) for (const u of [0.07, 0.93]) { k.box(u - 0.042, lo + 0.05, -0.01, u + 0.042, top - 0.04, 0.03, { c: l, r: 0.012, hi: 0.3 }); k.box(u - 0.058, top - 0.06, -0.01, u + 0.058, top, 0.042, { c: trim, r: 0.008, hi: 0.3, under: true }); k.box(u - 0.058, lo + 0.03, -0.01, u + 0.058, lo + 0.08, 0.042, { c: trim, r: 0.008 }); }
  else if (face === 8) { line(k, 0, lo + 0.055, 1, lo + 0.16, 0.003, blend(d, PAL.clay, 0.12)); k.box(0, top - 0.075, -0.01, 1, top - 0.055, 0.012, { c: trim, r: 0.004 }); }
}

/** Office glass: bays of tall panes between mullions, some floors lit; the ground floor is a lobby. */
export function curtain(k: Clay, lo: number, H: number, wall: string, seed: number, neon: string) {
  const n = Math.max(1, Math.round(H / 0.42)), fh = H / n, frame: Paint = { c: blend(wall, PAL.steelLight, 0.35), r: 0.006, hi: 0.3 };
  for (let i = 0; i < n; i++) {
    const v0 = i * fh; if (v0 + 0.02 < lo) continue; const lobby = i === 0;
    for (let j = 0; j < 4; j++) {
      const u0 = 0.055 + j * 0.2275, u1 = u0 + 0.2075, q = hash(seed + i * 7, j, 971), lit = lobby || q < 0.4, cool = q < 0.1, c = lit ? blend(PAL.glass, cool ? PAL.cyan : PAL.room, 0.3) : blend(PAL.glassDark, PAL.glass, 0.3 + 0.35 * hash(seed + j, i, 972));
      k.panel([u0, v0 + 0.055, 0.012], [u1, v0 + 0.055, 0.012], [u1, v0 + fh - 0.02, 0.012], [u0, v0 + fh - 0.02, 0.012], { c, glow: lit ? (cool ? '#2f8fa8' : blend(PAL.room, '#000000', lobby ? 0.1 : 0.3)) : undefined, gloss: 0.9 }, [0.7, 0.7, 1.12, 1.12]);
      // A slanted reflection, a blind half down, a desk plant.
      if (!lit && q > 0.7) k.panel([u0 + 0.03, v0 + 0.06, 0.014], [u0 + 0.075, v0 + 0.06, 0.014], [u1 - 0.01, v0 + fh - 0.03, 0.014], [u1 - 0.055, v0 + fh - 0.03, 0.014], { c: PAL.glass, gloss: 0.9 });
      else if (!lobby && q > 0.3 && q < 0.5) line(k, u0, v0 + fh * 0.62, u1, v0 + fh - 0.02, 0.014, blend(PAL.creamShade, PAL.steel, 0.4));
      else if (!lobby && lit) k.ball(u0 + 0.05, v0 + 0.075, 0.013, 0.03, 0.035, 0.004, { c: PAL.leafDark, foot: 1 }, 6, 4);
    }
    k.box(0, v0 - 0.004, -0.01, 1, v0 + 0.05, 0.026, { ...frame, c: blend(wall, PAL.plumLight, 0.25), under: true });
  }
  for (let j = 0; j < 5; j++) { const u = 0.045 + j * 0.2275; k.box(u - 0.01, lo, 0, u + 0.01, H - 0.03, 0.034, frame); }
  if (!lo) { k.box(0.27, 0, 0.0, 0.73, 0.03, 0.09, { c: PAL.steelLight, r: 0.008 }); k.box(0.24, 0.34, 0.0, 0.76, 0.37, 0.13, { c: PAL.plumMid, r: 0.01, hi: 0.4, under: true }); k.box(0.26, 0.345, 0.128, 0.74, 0.362, 0.136, { c: blend(neon, '#ffffff', 0.3), glow: neon, r: 0.003, foot: 1 }); }
}
/** Shipping containers, one to a storey: ribbed sides, corner castings, some ends with their doors and bars. */
export function container(k: Clay, H: number, SH: number, colours: string[], seed: number) {
  const n = Math.max(1, Math.round(H / SH));
  for (let i = 0; i < n; i++) {
    const v = i * SH, c = colours[i % colours.length], end = hash(seed, i, 973) < 0.45, dark = blend(c, PAL.plum, 0.35), light = blend(c, PAL.cream, 0.2), rail: Paint = { c: dark, r: 0.007, hi: 0.35 };
    line(k, 0.02, v + 0.02, 0.98, v + SH - 0.02, 0.004, c);
    if (end) {
      for (const [a, b] of [[0.05, 0.495], [0.505, 0.95]]) k.box(a, v + 0.035, 0, b, v + SH - 0.03, 0.018, { c, r: 0.008, hi: 0.3, foot: 0.75 });
      for (const u of [0.16, 0.36, 0.64, 0.84]) { k.tube([[u, v + 0.03, 0.028], [u, v + SH - 0.03, 0.028]], 0.009, { c: PAL.steelLight }, 5); k.box(u - 0.02, v + 0.12, 0.018, u + 0.045, v + 0.14, 0.04, { c: PAL.steel, r: 0.003, under: true }); }
      k.box(0.55, v + 0.2, 0.016, 0.61, v + 0.26, 0.021, { c: PAL.cream, r: 0.002 });
    } else {
      for (let j = 0; j < 11; j++) k.box(0.06 + j * 0.081, v + 0.035, -0.004, 0.103 + j * 0.081, v + SH - 0.03, 0.016, { c: j % 2 ? c : light, r: 0.009, hi: 0.2, foot: 0.72 });
      // Its owner's mark: a pale plate with an icon, and a row of code blocks.
      k.box(0.36, v + 0.1, 0.01, 0.6, v + SH - 0.08, 0.021, { c: light, r: 0.004 }); const m = ['heart', 'eye', 'moon', 'bolt'][Math.floor(hash(seed, i, 974) * 4)], iu = 0.48; k.at([iu, v + 0.17, 0.023], () => mark(k, m, 0.1, blend(c, PAL.plum, 0.5), blend(c, PAL.plum, 0.5), 0.006)); for (let j = 0; j < 5; j++) line(k, 0.7 + j * 0.036, v + SH - 0.09, 0.724 + j * 0.036, v + SH - 0.06, 0.02, PAL.cream);
    }
    k.box(0, v, -0.012, 1, v + 0.03, 0.022, rail); k.box(0, v + SH - 0.026, -0.012, 1, v + SH - 0.002, 0.022, rail); for (const u of [0.018, 0.982]) { k.box(u - 0.022, v, -0.012, u + 0.022, v + SH, 0.026, { ...rail, foot: 0.7 }); for (const w of [v + 0.002, v + SH - 0.04]) k.box(u - 0.026, w, -0.014, u + 0.026, w + 0.038, 0.031, { c: PAL.steel, r: 0.005 }); }
  }
}
/** A container's or shed's ribbed lid, in the roof's frame. */
export function ribs(k: Clay, H: number, c: string) { for (let i = 0; i < 6; i++) k.box(0.09, H, 0.1 + i * 0.145, 0.91, H + 0.012, 0.165 + i * 0.145, { c: i % 2 ? c : blend(c, PAL.cream, 0.12), r: 0.006, hi: 0.2 }); }
/** Workshop wall: sheet iron, a sliding door on its rail or a grid of factory panes, a lamp over the bay. */
export function shed(k: Clay, H: number, wall: string, seed: number, accent: string) {
  const r = hash(seed, 3, 975), d = blend(wall, PAL.plum, 0.25), top = H - 0.035; for (let i = 0; i < 12; i++) line(k, 0.03 + i * 0.081, 0.06, 0.057 + i * 0.081, top, 0.004, i % 4 ? d : blend(wall, '#a8583a', 0.4));
  if (r < 0.5) {
    k.box(0.16, 0, 0.0, 0.84, top - 0.03, 0.014, { c: PAL.ink, r: 0.004 }); const open = r < 0.2 ? 0.2 : 0;
    if (open) k.panel([0.62, 0.02, 0.016], [0.83, 0.02, 0.016], [0.83, top - 0.05, 0.016], [0.62, top - 0.05, 0.016], { c: '#ffc98a', glow: PAL.room }, [0.6, 0.6, 1, 1]);
    k.box(0.15 - open * 0.3, 0.012, 0.012, 0.84 - open, top - 0.05, 0.036, { c: accent, r: 0.01, hi: 0.35, foot: 0.65 }); for (let i = 0; i < 4; i++) k.tube([[0.2 + i * 0.13 - open * 0.3, 0.03, 0.04], [0.3 + i * 0.13 - open * 0.3, top - 0.07, 0.04]], 0.007, { c: blend(accent, PAL.cream, 0.35) }, 4);
    k.box(0.05, top - 0.055, 0.0, 0.95, top - 0.035, 0.045, { c: PAL.steel, r: 0.005, under: true });
  } else {
    k.box(0.12, 0.1, -0.01, 0.88, top - 0.03, 0.02, { c: PAL.plumMid, r: 0.008 }); for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const u = 0.135 + i * 0.122, v = 0.115 + j * ((top - 0.16) / 2), q = hash(seed + i, j, 976), lit = q < 0.55; k.panel([u, v, 0.022], [u + 0.112, v, 0.022], [u + 0.112, v + (top - 0.18) / 2, 0.022], [u, v + (top - 0.18) / 2, 0.022], { c: q > 0.94 ? PAL.ink : lit ? blend(PAL.glass, PAL.room, 0.45) : PAL.glassDark, glow: lit ? blend(PAL.room, '#000000', 0.2) : undefined, gloss: 0.7 }, [0.75, 0.75, 1.05, 1.05]); }
  }
  k.bend([[0.5, top - 0.01, 0], [0.5, top + 0.005, 0.06], [0.5, top - 0.03, 0.08]], 0.006, { c: PAL.plum }, 5, 4); k.lathe(0.5, 0.08, [[0.034, top - 0.055], [0.02, top - 0.03], [0, top - 0.026]], { c: PAL.plum, hi: 0.4 }, 8); k.ball(0.5, top - 0.055, 0.08, 0.017, 0.01, 0.017, { c: PAL.bulb, glow: PAL.bulb, power: 1.3, foot: 1 }, 6, 4);
}
/** A tent side: gathered cloth, a scalloped pelmet, on one side the flap tied back on a lit inside. */
export function canvas(k: Clay, H: number, c: string, open: boolean, seed: number) {
  const n = 10, top = H - 0.02, stripe = blend(c, PAL.cream, 0.62);
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 1) / n, m = (a + b) / 2, cc = i % 2 ? stripe : c, z = 0.012 + 0.02 * hash(seed + i, 1, 977); if (open && i >= 3 && i <= 6) continue;
    k.panel([a, 0, 0.004], [m, 0, z + 0.022], [m, top, 0.012], [a, top, 0.006], { c: cc, sway: 0.03, out: [-0.3, 0, 1] }, [0.6, 0.72, 1.04, 0.96]); k.panel([m, 0, z + 0.022], [b, 0, 0.004], [b, top, 0.006], [m, top, 0.012], { c: cc, sway: 0.03, out: [0.3, 0, 1] }, [0.72, 0.55, 0.92, 1.04]);
  }
  if (open) {
    k.panel([0.3, 0, 0.004], [0.7, 0, 0.004], [0.7, top, 0.004], [0.3, top, 0.004], { c: '#ffbe7a', glow: PAL.room }, [0.8, 0.8, 0.55, 0.55]);
    k.box(0.36, 0.0, 0.006, 0.52, 0.09, 0.03, { c: PAL.wood, glow: '#3a2210', r: 0.006 }); k.lathe(0.6, 0.018, [[0.03, 0], [0.036, 0.05], [0.02, 0.07], [0, 0.07]], { c: PAL.teal, glow: '#0f3a38' }, 7);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const e = 0.5 + s * 0.2, q = 0.5 + s * (0.13 - i * 0.05); k.panel([e, 0, 0.02], [e - s * 0.03, 0.13, 0.034], [q, top, 0.02 + i * 0.006], [e, top, 0.012], { c: i ? stripe : c, out: [0, 0, 1] }, [0.7, 0.85, 1, 0.95]); }
  }
  for (let i = 0; i < 8; i++) { const a = i / 8, b = a + 1 / 8, m = (a + b) / 2, cc = i % 2 ? c : PAL.cream; k.panel([a, top - 0.02, 0.05], [b, top - 0.02, 0.05], [b, H + 0.03, 0.02], [a, H + 0.03, 0.02], { c: cc, out: [0, 0.4, 1] }); k.panel([a, top - 0.02, 0.05], [m, top - 0.055, 0.052], [b, top - 0.02, 0.05], [b, top - 0.02, 0.05], { c: cc, out: [0, 0, 1] }, [0.85, 0.75, 0.85, 0.85]); }
}
/** Over the tent: four slopes to a ridge pole with a pennant. Nobody walks on canvas, so it may stand up. */
export function tentTop(k: Clay, H: number, c: string, seed: number) {
  const s = blend(c, PAL.cream, 0.62), P: V3 = [0.5, H + 0.27, 0.5], n = 6;
  for (const [a, b, out] of [[[-0.03, 1.03], [1.03, 1.03], [0, 1, 0.7]], [[1.03, 1.03], [1.03, -0.03], [0.7, 1, 0]], [[1.03, -0.03], [-0.03, -0.03], [0, 1, -0.7]], [[-0.03, -0.03], [-0.03, 1.03], [-0.7, 1, 0]]] as [number[], number[], V3][]) for (let i = 0; i < n; i++) {
    const at = (t: number, q: number): V3 => { const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; return [x + (P[0] - x) * q, H + 0.02 + (P[1] - H - 0.02) * (q * 0.75 + q * q * 0.25), z + (P[2] - z) * q]; };
    for (const [q0, q1, k0, k1] of [[0, 0.5, 0.88, 0.98], [0.5, 1, 0.98, 1.08]]) k.panel(at(i / n, q0), at((i + 1) / n, q0), at((i + 1) / n, q1), at(i / n, q1), { c: i % 2 ? s : c, out }, [k0, k0, k1, k1]);
  }
  k.tube([[0.5, H + 0.24, 0.5], [0.5, H + 0.42, 0.5]], 0.012, { c: PAL.woodDark }, 5); k.ball(0.5, H + 0.43, 0.5, 0.016, 0.016, 0.016, { c: PAL.amber }, 6, 4); const f = [PAL.clay, PAL.teal, PAL.amber][seed % 3];
  k.panel([0.5, H + 0.41, 0.5], [0.5, H + 0.33, 0.5], [0.62, H + 0.36, 0.42], [0.62, H + 0.38, 0.42], { c: f, sway: 0.4, out: [0.5, 0, 0.7] });
}
/** A flyover pillar: board-marked concrete, a hazard band at bumper height, a mural somebody painted overnight. */
export function pillar(k: Clay, H: number, wall: string, seed: number) {
  const l = blend(wall, PAL.cream, 0.18), d = blend(wall, PAL.plum, 0.22); for (let v = 0.22; v < H - 0.1; v += 0.16) line(k, 0.05, v, 0.95, v + 0.006, 0.004, d); for (const u of [0.05, 0.95]) k.box(u - 0.05, 0, -0.01, u + 0.05, H - 0.09, 0.028, { c: l, r: 0.018, hi: 0.25, foot: 0.62 });
  for (let i = 0; i < 9; i++) k.panel([0.1 + i * 0.09, 0.06, 0.006], [0.145 + i * 0.09, 0.06, 0.006], [0.185 + i * 0.09, 0.15, 0.006], [0.14 + i * 0.09, 0.15, 0.006], { c: i % 2 ? PAL.amber : PAL.plum, out: [0, 0, 1] }, [0.75, 0.75, 1, 1]);
  const a = [PAL.magenta, PAL.cyan, PAL.amber, PAL.mint][seed % 4], b = [PAL.cyan, PAL.amber, PAL.mint, PAL.magenta][seed % 4], soft = (c: string) => blend(c, wall, 0.3);
  if (hash(seed, 1, 978) < 0.7) k.at([0.5, 0.36, 0], () => {
    k.at([0, 0, 0.007], () => mark(k, ['cat', 'eye', 'heart', 'moon', 'bolt'][seed % 5], 0.3, soft(a), soft(b), 0.017)); for (const [u, v, r] of [[-0.24, 0.1, 0.04], [0.25, -0.08, 0.03], [0.22, 0.13, 0.02]]) k.ball(u, v, 0.004, r, r, 0.004, { c: soft(b), foot: 1 }, 9, 4);
  });
  k.box(0, H - 0.1, -0.02, 1, H - 0.02, 0.06, { c: l, r: 0.016, hi: 0.3, under: true }); k.box(0.12, H - 0.135, 0, 0.88, H - 0.115, 0.05, { c: '#ffd9a0', glow: PAL.bulb, power: 1.2, r: 0.004, foot: 1, under: true });
}
/** The road that runs over the pillars: a strip of deck with a rail, a lane line, one forgotten cone. */
export function deck(k: Clay, H: number, seed: number) {
  const q = (x0: number, z0: number, x1: number, z1: number, c: string, h = 0.004) => k.panel([x0, H + h, z1], [x1, H + h, z1], [x1, H + h, z0], [x0, H + h, z0], { c, out: [0, 1, 0] });
  q(0.08, 0, 0.92, 1, PAL.asphalt); for (const z of [0.1, 0.6]) q(0.485, z, 0.515, z + 0.28, '#e9dfe0', 0.006); for (const x of [0.13, 0.86]) q(x, 0, x + 0.014, 1, PAL.amber, 0.006);
  for (const x of [0.04, 0.96]) { for (let i = 0; i < 4; i++) k.box(x - 0.014, H, 0.1 + i * 0.25, x + 0.014, H + 0.13, 0.14 + i * 0.25, { c: PAL.steel, r: 0.005 }); k.box(x - 0.02, H + 0.08, 0, x + 0.02, H + 0.13, 1, { c: PAL.steelLight, r: 0.008, hi: 0.4, under: true }); }
  if (hash(seed, 2, 979) < 0.45) k.at([0.3, H + 0.005, 0.7], () => { k.box(-0.05, 0, -0.05, 0.05, 0.012, 0.05, { c: PAL.plum, r: 0.004 }); k.lathe(0, 0, [[0.036, 0.012], [0.024, 0.055]], { c: '#e0662f', foot: 0.85 }, 9); k.lathe(0, 0, [[0.024, 0.055], [0.018, 0.08]], { c: PAL.cream, foot: 1 }, 9); k.lathe(0, 0, [[0.018, 0.08], [0.008, 0.115], [0, 0.117]], { c: '#e0662f', foot: 1 }, 9); });
}
/** A bar on the strip: dark tiles, a wall of tube light, posters behind glass. */
export function club(k: Clay, lo: number, H: number, wall: string, neon: string, second: string, seed: number) {
  const n = Math.max(1, Math.round((H - lo) / 0.3)), on = 19 + hash(seed, 4, 980); for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) if (hash(seed + i, j, 981) < 0.7) k.box(0.05 + j * 0.182, lo + 0.05 + i * 0.3, -0.004, 0.222 + j * 0.182, lo + 0.335 + i * 0.3 > H - 0.05 ? H - 0.05 : lo + 0.335 + i * 0.3, 0.01, { c: blend(wall, PAL.plumLight, 0.12 + 0.25 * hash(seed + j, i, 982)), r: 0.006, gloss: 0.4 });
  const T = (pts: V3[], c: string, r = 0.012) => k.tube(pts, r, { c: blend(c, '#ffffff', 0.12), glow: c, power: 1.6, on, foot: 1 }, 5), kind = seed % 6, m = lo + (H - lo) * 0.56, z = 0.03;
  if (kind === 0) for (let i = 0; i < 3; i++) T([[0.12, m - 0.12 + i * 0.05, z], [0.4 + i * 0.05, m - 0.12 + i * 0.05, z], [0.52 + i * 0.03, m + 0.05 + i * 0.05, z], [0.88, m + 0.05 + i * 0.05, z]], i % 2 ? second : neon);
  else if (kind === 1) { for (const [r, c] of [[0.2, neon], [0.145, second], [0.09, neon]] as const) T(Array.from({ length: 13 }, (_, i) => [0.5 + Math.cos((i / 12) * 6.2832) * r, m + Math.sin((i / 12) * 6.2832) * r, z] as V3), c); }
  else if (kind === 2) for (const [s, c] of [[1, neon], [0.62, second]] as const) for (const [a, b] of [[[0.5 - 0.3 * s, m - 0.17 * s, z], [0.5 + 0.3 * s, m - 0.17 * s, z]], [[0.5 + 0.3 * s, m - 0.17 * s, z], [0.5, m + 0.24 * s, z]], [[0.5, m + 0.24 * s, z], [0.5 - 0.3 * s, m - 0.17 * s, z]]] as [V3, V3][]) T([a, b], c);
  else if (kind === 3) for (let i = 0; i < 4; i++) { const y = m - 0.15 + i * 0.1; k.box(0.1, y - 0.03, 0, 0.9, y - 0.012, 0.05, { c: PAL.plum, r: 0.006 }); T([[0.12, y, z], [0.88, y, z]], i % 2 ? second : neon, 0.009); }
  else if (kind === 4) { T([[0.1, m - 0.2, z], [0.1, m + 0.2, z], [0.9, m + 0.2, z], [0.9, m - 0.2, z], [0.1, m - 0.2, z]], neon); for (let i = 0; i < 3; i++) T([[0.28 + i * 0.18, m - 0.09, z], [0.38 + i * 0.18, m, z], [0.28 + i * 0.18, m + 0.09, z]], second); }
  else for (let i = 0; i < 5; i++) T([[0.18 + i * 0.16, m - 0.16, z], [0.18 + i * 0.16, m - 0.02 + 0.15 * hash(seed, i, 983), z]], i % 2 ? second : neon, 0.016);
  if (!lo) { k.box(0.2, 0, 0, 0.8, 0.03, 0.09, { c: PAL.plumLight, r: 0.008 }); k.box(0.36, 0, 0, 0.64, 0.47, 0.02, { c: PAL.ink, r: 0.012 }); k.box(0.385, 0.02, 0.01, 0.615, 0.45, 0.032, { c: blend(second, PAL.ink, 0.72), r: 0.01, gloss: 0.6 }); if (kind === 0 || kind === 5) for (const u of [0.35, 0.65]) T([[u, 0.02, 0.035], [u, 0.5, 0.035]], second, 0.009); }
}
