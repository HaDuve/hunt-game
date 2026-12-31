// The hunters' HQ (owner, Dec 2026: "special building with new assets"): a dark slab of a tower outside, one floor of rooms inside.
// Which cell is what, and what stands where, is in ../hq.ts and ../props.ts INTERIOR; here is only what it looks like. Red is the
// hunters' colour, so this is the one building that wears it (STYLE.md 7). Warm light only in the canteen: somebody lives there.
import { blend } from '../neon';
import { hash, HQ_RACK, INTERIOR } from '../props';
import { HQ_GAP, type HqSide, SCALE } from '../world';
import { Clay, type Paint } from './clay';
import { PAL } from './look';
import type { Lit } from './rooms';
import { ICONS, icon, mark } from './signs';

const RED = PAL.danger, STONE = '#3d3754', FIN = '#575070', DARK = '#262138', COLD = '#a9bcff';
/** [wall, roof, the flat top of a sunk wall] */
export const HQ_SKIN = [STONE, '#322d47', '#4b4465'] as const;
/** The parking spot in the forecourt's cell: its left and right side, its back, and its front out on the pavement. */
export const BAY = [0.29, 0.71, 0.09, 1.16] as const;
/** Where a doorway starts and ends along a cell's side. */
const G0 = HQ_GAP[0] / SCALE, G1 = (HQ_GAP[HQ_GAP.length - 1] + 1) / SCALE;
const red = (o: Partial<Paint> = {}): Paint => ({ c: blend(RED, '#ffffff', 0.12), glow: RED, foot: 1, r: 0.004, power: 1.3, ...o });
const stone = (c: string, o: Partial<Paint> = {}): Paint => ({ c, r: 0.012, hi: 0.32, foot: 0.72, ...o });

/** One cell of outside wall, in the wall's frame (u along it, v up, z out). `lo`: how high the house in front of it stands. `door`:
 *  the way in. `ends`: does the building end at u = 0, at u = 1? `f`: 0 looks south, 1 east. */
export function hqWall(k: Clay, H: number, lo: number, door: boolean, ends: [boolean, boolean], f: 0 | 1, seed: number) {
  const base = 0.58, floors = 3, fh = (H - 0.12 - base - 0.06) / floors;
  // The offices: fins from the belt to the crown, dark glass between them, a few panes where somebody works late.
  for (let i = 0; i < floors; i++) {
    const v0 = base + 0.06 + i * fh; if (v0 + fh < lo + 0.05) continue;
    for (let b = 0; b < 4; b++) {
      const lit = hash(seed, i * 4 + b, 1501) < 0.3, u0 = b / 4 + 0.022, u1 = (b + 1) / 4 - 0.022;
      k.panel([u0, v0 + 0.03, 0.006], [u1, v0 + 0.03, 0.006], [u1, v0 + fh - 0.02, 0.006], [u0, v0 + fh - 0.02, 0.006], { c: lit ? '#6d7fb4' : '#2a2f4c', glow: lit ? '#7f95dc' : '#10142a', gloss: 1 }, [0.7, 0.7, 1.15, 1.15]);
      k.panel([u0 + 0.03, v0 + 0.05, 0.008], [u0 + 0.06, v0 + 0.05, 0.008], [u1 - 0.02, v0 + fh - 0.04, 0.008], [u1 - 0.05, v0 + fh - 0.04, 0.008], { c: '#56648c', gloss: 1 });
    }
    k.box(0, v0 + fh - 0.02, -0.01, 1, v0 + fh + 0.02, 0.022, stone(STONE, { r: 0.006 }));
  }
  for (let b = ends[0] ? 1 : 0; b < 4; b++) k.box(b / 4 - 0.02, Math.max(lo, base), -0.01, b / 4 + 0.02, H - 0.08, 0.055, stone(FIN));
  for (const [u, e] of [[0, ends[0]], [1, ends[1]]] as const) if (e) k.box(u - 0.05, Math.max(lo, 0), -0.05, u + 0.05, H, 0.045, stone(DARK));
  // The crown, with the line you see from the next street.
  k.box(-0.02, H - 0.1, -0.02, 1.02, H + 0.06, 0.05, stone(DARK));
  k.tube([[0, H - 0.055, 0.056], [1, H - 0.055, 0.056]], 0.011, red(), 5);
  if (lo > 0.02) return;
  // Street level: armoured, no window you could look through.
  k.box(-0.01, 0, -0.02, 1.01, 0.08, 0.05, stone(DARK, { foot: 0.6 }));
  const c = f ? 1 - (G0 + G1) / 2 : (G0 + G1) / 2, a = c - 0.2, e = c + 0.2;
  const plates = (u0: number, u1: number) => { for (let i = 0; i < 4; i++) k.box(u0, 0.09 + i * 0.118, 0, u1, 0.195 + i * 0.118, 0.022 + 0.006 * (i % 2), stone(i % 2 ? STONE : blend(STONE, FIN, 0.4), { r: 0.01 })); };
  if (door) { if (a > 0.08) plates(0.04, a - 0.02); if (e < 0.92) plates(e + 0.02, 0.96); } else plates(0.04, 0.96);
  k.box(-0.015, base - 0.03, -0.01, 1.015, base + 0.05, 0.075, stone(FIN));
  k.tube([[0, base - 0.036, 0.062], [1, base - 0.036, 0.062]], 0.007, red(), 4);
  // Their camera: it looks down the pavement.
  const cam = door ? (c > 0.5 ? 0.12 : 0.88) : 0.5;
  k.tube([[cam, 0.5, 0.02], [cam, 0.49, 0.09]], 0.009, { c: PAL.steel }, 4);
  k.at([cam, 0.475, 0.11], () => { k.box(-0.022, -0.02, -0.04, 0.022, 0.02, 0.055, { c: PAL.steelLight, r: 0.008, hi: 0.4, under: true }); k.ball(0, 0, 0.058, 0.013, 0.013, 0.008, red(), 7, 4); }, [0.35, 0.4, 0]);
  if (!door) return;
  // The way in: two leaves of glass in an amber frame, like every door you can use, under a black slab of a canopy.
  for (const u of [a, e]) k.box(u - 0.035, 0, 0, u + 0.035, 0.53, 0.09, stone(DARK));
  k.box(a, 0.5, 0, e, 0.56, 0.08, stone(DARK));
  k.box(a + 0.03, 0.01, 0, e - 0.03, 0.5, 0.012, { c: PAL.ink, foot: 0.8 });
  for (const s of [0, 1]) { const u0 = a + 0.045 + s * (e - a - 0.09) / 2 + 0.004, u1 = u0 + (e - a - 0.09) / 2 - 0.008; k.panel([u0, 0.03, 0.016], [u1, 0.03, 0.016], [u1, 0.485, 0.016], [u0, 0.485, 0.016], { c: '#7389c8', glow: '#5f78c8', gloss: 0.9 }, [0.55, 0.55, 1.05, 1.05]); k.box(s ? u0 + 0.012 : u1 - 0.022, 0.2, 0.014, s ? u0 + 0.022 : u1 - 0.012, 0.32, 0.034, { c: PAL.amber, gloss: 0.8, r: 0.003 }); }
  k.tube([[a + 0.036, 0.02, 0.05], [a + 0.036, 0.495, 0.05], [e - 0.036, 0.495, 0.05], [e - 0.036, 0.02, 0.05]], 0.009, { c: '#ffd79a', glow: PAL.amber, foot: 1, power: 1.3 }, 4);
  k.box(a - 0.08, 0.575, 0, e + 0.08, 0.63, 0.3, stone(DARK, { under: true }));
  k.tube([[a - 0.08, 0.6, 0.02], [a - 0.08, 0.6, 0.304], [e + 0.08, 0.6, 0.304], [e + 0.08, 0.6, 0.02]], 0.009, red(), 4);
  k.box(a - 0.01, 0, 0.05, e + 0.01, 0.014, 0.2, { c: PAL.plum, r: 0.004, hi: 0.4 }); for (let i = 0; i < 6; i++) k.box(a + 0.01, 0.014, 0.065 + i * 0.022, e - 0.01, 0.017, 0.074 + i * 0.022, { c: PAL.plumLight, r: 0.001 });
  // The eye over the door: they see everything, or say they do.
  k.at([c, 1.2, 0], () => k.slab(Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * Math.PI * 2) * 0.3, Math.sin((i / 24) * Math.PI * 2) * 0.3] as [number, number]), 0.04, 0.095, { c: PAL.ink, r: 0.015, hi: 0.3, foot: 1 }, 0.015));
  k.at([c, 1.2, 0.112], () => icon(k, 'eye', 0, 0, 0.44, RED, RED, 0, 0.017));
}

/** Their car's parking spot on the forecourt (cell x, y), painted into the ground: a strip of asphalt down to the street, a line round
 *  three sides, and the eye you see while the car is out. */
export function paintBay(g: CanvasRenderingContext2D, R: number, x: number, y: number) {
  g.save(); g.setTransform(R, 0, 0, R, x * R, y * R); g.lineCap = 'butt'; g.lineJoin = 'miter';
  const [a, b, t, e] = BAY;
  g.fillStyle = PAL.asphalt; g.fillRect(a, t, b - a, e - t);
  for (let i = 0; i < 90; i++) { g.fillStyle = i % 3 ? 'rgba(24,18,38,0.22)' : 'rgba(205,195,225,0.13)'; const s = 0.008 + 0.01 * hash(i, 3, 1200); g.fillRect(a + hash(i, 1, 1201) * (b - a - s), t + hash(i, 2, 1202) * (e - t - s), s, s); }
  g.strokeStyle = 'rgba(233,223,224,0.82)'; g.lineWidth = 0.032;
  g.beginPath(); g.moveTo(a + 0.03, 0.98); g.lineTo(a + 0.03, t + 0.03); g.lineTo(b - 0.03, t + 0.03); g.lineTo(b - 0.03, 0.98); g.stroke();
  g.strokeStyle = RED; g.lineWidth = 0.026; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const set of ICONS.eye) for (const st of set) { g.beginPath(); st.forEach(([u, v], i) => (i ? g.lineTo(0.5 + u * 0.36, 0.56 - v * 0.36) : g.moveTo(0.5 + u * 0.36, 0.56 - v * 0.36))); g.stroke(); }
  g.restore();
}
/** What stands round it: a stop for the wheels, a lit post at each back corner, and the sign that says whose it is. */
export function hqBay(k: Clay) {
  const [a, b, t] = BAY;
  k.box(a + 0.09, 0, t + 0.035, b - 0.09, 0.035, t + 0.075, stone(FIN, { r: 0.01 }));
  for (const u of [a - 0.045, b + 0.045]) { k.lathe(u, t + 0.03, [[0.026, 0], [0.026, 0.02], [0.018, 0.026], [0.018, 0.2], [0, 0.206]], stone(DARK), 10); k.lathe(u, t + 0.03, [[0.0205, 0.15], [0.0205, 0.172]], red(), 10); }
  const s = b + 0.13;
  k.tube([[s, 0, 0.07], [s, 0.62, 0.07]], 0.011, { c: PAL.steel }, 6);
  k.box(s - 0.105, 0.42, 0.078, s + 0.105, 0.62, 0.096, stone(DARK, { r: 0.012 }));
  k.at([s, 0.52, 0.1], () => mark(k, 'eye', 0.17, RED, RED, 0.008));
}

/** The roof over one room, from its corner at roof height. `low`: which sides (N, E, S, W) the building ends at. */
export function hqTop(k: Clay, room: string, mid: boolean, low: readonly boolean[]) {
  const rim = stone(FIN), t = 0.07, h = 0.09;
  if (low[2]) k.box(0, 0, 1 - t, 1, h, 1.02, rim); if (low[1]) k.box(1 - t, 0, 0, 1.02, h, 1, rim);
  if (low[0]) k.box(0, 0, -0.02, 1, h, t, rim); if (low[3]) k.box(-0.02, 0, 0, t, h, 1, rim);
  const iron = stone(PAL.steel), box = (x0: number, z0: number, x1: number, z1: number, hh: number, c: string = PAL.plumLight) => k.box(x0, 0, z0, x1, hh, z1, stone(c));
  if (mid) {
    // Where the drone sets down.
    k.lathe(0.5, 0.5, [[0.43, 0], [0.43, 0.02], [0.41, 0.03], [0, 0.03]], stone(DARK), 32);
    k.at([0.5, 0.036, 0.5], () => { k.tube(Array.from({ length: 29 }, (_, i) => [Math.cos((i / 28) * Math.PI * 2) * 0.36, 0, Math.sin((i / 28) * Math.PI * 2) * 0.36] as [number, number, number]), 0.012, { c: PAL.cream, foot: 1 }, 4); });
    k.at([0.5, 0.036, 0.5], () => mark(k, 'eye', 0.5, PAL.cream, PAL.cream, 0.014), [-Math.PI / 2, 0, 0]);
    for (const [u, w] of [[0.08, 0.08], [0.92, 0.08], [0.08, 0.92], [0.92, 0.92]]) { k.can(u, 0, w, 0.018, 0.03, iron, 7); k.ball(u, 0.036, w, 0.014, 0.012, 0.014, red(), 7, 4); }
  } else if (room === 'o') {
    // The mast that carries every word they say.
    for (const [u, w] of [[-0.11, -0.11], [0.11, -0.11], [0, 0.13]]) k.tube([[0.5 + u, 0, 0.5 + w], [0.5 + u * 0.18, 1.05, 0.5 + w * 0.18]], 0.014, stone(PAL.plumLight), 5);
    for (let i = 0; i < 6; i++) { const v = 0.08 + i * 0.16, q = 1 - v * 0.8; k.tube([[0.5 - 0.11 * q, v, 0.5 - 0.11 * q], [0.5 + 0.11 * q, v + 0.05, 0.5 - 0.11 * q], [0.5, v + 0.1, 0.5 + 0.13 * q], [0.5 - 0.11 * q, v, 0.5 - 0.11 * q]], 0.008, { c: PAL.steel }, 4); }
    k.tube([[0.5, 1.0, 0.5], [0.5, 1.5, 0.5]], 0.012, { c: PAL.steelLight }, 5, 0.007); k.ball(0.5, 1.52, 0.5, 0.03, 0.03, 0.03, red({ power: 2 }), 8, 6);
    for (const [v, a] of [[0.55, 0.5], [0.78, 1.5], [0.66, -0.4]]) k.at([0.5 + Math.cos(a) * 0.09, v, 0.5 + Math.sin(a) * 0.09], () => k.lathe(0, 0, [[0, -0.03], [0.07, -0.01], [0.105, 0.03], [0.097, 0.032], [0, -0.01]], { c: PAL.cream, foot: 0.85, under: true }, 14), [Math.PI / 2 - 0.2, 0, -a + Math.PI / 2]);
    box(0.2, 0.68, 0.42, 0.84, 0.14);
  } else if (room === 'a') {
    for (const u of [0.3, 0.68]) { box(u - 0.15, 0.3, u + 0.15, 0.7, 0.16); k.at([u, 0.162, 0.5], () => { k.lathe(0, 0, [[0.12, 0], [0.115, 0.016], [0, 0.008]], { c: PAL.plum, foot: 1 }, 16); for (const r of [0, 1]) k.at([0, 0, 0], () => k.box(-0.105, 0.01, -0.012, 0.105, 0.018, 0.012, iron), [0, 0.4 + r * Math.PI / 2, 0]); }); }
  } else if (room === 'j') {
    // Daylight for the cells, behind bars even up here.
    k.box(0.22, 0, 0.24, 0.8, 0.05, 0.76, stone(PAL.plumLight)); k.panel([0.26, 0.054, 0.72], [0.76, 0.054, 0.72], [0.76, 0.054, 0.28], [0.26, 0.054, 0.28], { c: '#4d5a86', glow: '#5f76b8', gloss: 1, out: [0, 1, 0] });
    for (let i = 0; i < 8; i++) k.tube([[0.3 + i * 0.06, 0.068, 0.26], [0.3 + i * 0.06, 0.068, 0.74]], 0.008, { c: PAL.steel }, 4);
  } else if (room === 'u') {
    // The canteen's flue, a grill somebody carried up, one plastic chair.
    k.lathe(0.28, 0.3, [[0.06, 0], [0.06, 0.32], [0.085, 0.34], [0.085, 0.4], [0.03, 0.44], [0, 0.44]], stone(PAL.steelLight), 12);
    k.lathe(0.62, 0.4, [[0.02, 0], [0.02, 0.1], [0.085, 0.13], [0.09, 0.17], [0, 0.165]], { c: PAL.clay, top: PAL.ink, foot: 0.75 }, 12);
    k.box(0.5, 0.06, 0.62, 0.62, 0.075, 0.74, { c: PAL.tealLight, r: 0.008, hi: 0.4 }); k.box(0.5, 0.07, 0.73, 0.62, 0.19, 0.745, { c: PAL.tealLight, r: 0.008, hi: 0.4 }); for (const u of [0.505, 0.6]) for (const w of [0.63, 0.72]) k.box(u, 0, w, u + 0.014, 0.065, w + 0.014, { c: PAL.teal });
  } else if (room === 'h') {
    k.tube([[0.12, 0.05, 0.5], [0.88, 0.05, 0.5]], 0.045, stone(PAL.steelLight), 10); for (const u of [0.25, 0.5, 0.75]) k.box(u - 0.02, 0, 0.44, u + 0.02, 0.1, 0.56, stone(PAL.plumLight));
    box(0.2, 0.16, 0.44, 0.34, 0.12, PAL.steel);
  } else {
    k.lathe(0.5, 0.5, [[0.16, 0], [0.16, 0.03], [0.13, 0.05], [0, 0.05]], stone(DARK), 20); k.ball(0.5, 0.06, 0.5, 0.1, 0.07, 0.1, { c: '#2a2f4c', gloss: 1 }, 14, 8); k.ball(0.55, 0.08, 0.57, 0.016, 0.016, 0.016, red(), 7, 5);
  }
}

/** Cold office light on everything but the canteen. */
const office: Lit = (c, q = 0.6, o = {}) => ({ c, glow: blend(blend(c, COLD, 0.3), '#000000', q), r: 0.008, hi: 0.22, foot: 0.78, ...o });
const canteen: Lit = (c, q = 0.58, o = {}) => ({ c, glow: blend(blend(c, PAL.room, 0.35), '#000000', q), r: 0.008, hi: 0.22, foot: 0.78, ...o });
const FLOOR: Record<string, [string, string]> = { h: ['#5a5476', '#514b6c'], e: ['#5a5476', '#514b6c'], o: ['#3f4468', '#3a3f61'], a: ['#64607e', '#5b5775'], j: ['#77738a', '#6e6a82'], u: ['#c9a57a', '#b08a63'] };
const lamp = (c: string, glow = c): Paint => ({ c, glow, r: 0.003, foot: 1 });

/** One room with its roof off, from its cell's corner: floor, walls (tall at the back, knee-high in front) and what stands in it. */
export function hqRoom(k: Clay, room: string, sides: readonly HqSide[], mid: boolean) {
  const lit = room === 'u' ? canteen : office, wall = room === 'u' ? '#d9b98c' : '#6a6488', top = room === 'u' ? PAL.clay : '#8d86ad', [f0, f1] = FLOOR[room];
  for (let i = 0; i < 16; i++) { const u = (i % 4) / 4, w = Math.floor(i / 4) / 4; k.box(u + 0.002, 0.001, w + 0.002, u + 0.248, 0.008, w + 0.248, { ...lit((i + Math.floor(i / 4)) % 2 ? f0 : f1, 0.66), r: 0.002, hi: 0.1, gloss: room === 'u' ? 0 : 0.35 }); }
  const e = 0.05, hi = 0.38, low = 0.1, post = (x: number, z: number, c: Paint) => { k.box(x - 0.022, 0, z - 0.022, x + 0.022, 0.2, z + 0.022, lit(DARK)); k.box(x - 0.014, 0.2, z - 0.014, x + 0.014, 0.214, z + 0.014, c); };
  sides.forEach((s, i) => {
    if (s === 'open' || s === 'none') return;
    // Only the walls behind everything stand tall: what is in front would hide the room behind it.
    const h = s === 'wall' && (i === 0 || i === 3) ? hi : low, ns = i % 2 === 0, z = i === 0 || i === 3 ? 0 : 1 - e;
    const run = (a: number, b: number) => (ns ? k.box(a, 0, z, b, h, z + e, lit(wall, 0.62, { top })) : k.box(z, 0, a, z + e, h, b, lit(wall, 0.62, { top })));
    if (s === 'wall') { run(0, 1); if (h === hi) { if (ns) k.box(e, 0, e, 1, 0.045, e + 0.012, lit(top)); else k.box(e, 0, e, e + 0.012, 0.045, 1, lit(top)); } return; }
    run(0, G0); run(G1, 1);
    // A doorway: a post on each side, amber where it leads out.
    for (const u of [G0, G1]) post(ns ? u : z + e / 2, ns ? z + e / 2 : u, s === 'door' ? lamp('#ffd79a', PAL.amber) : lamp('#c8d4ff', COLD));
  });
  if (mid) k.at([0.5, 0.012, 0.5], () => mark(k, 'eye', 0.74, blend(RED, f0, 0.25), blend(RED, f0, 0.25), 0.012), [-Math.PI / 2, 0, 0]);
  if (room === 'o') desk(k, lit); else if (room === 'a') archive(k, lit); else if (room === 'j') cells(k, lit); else if (room === 'u') mess(k, lit);
  else if (room === 'h' && !mid) lockers(k, lit);
  else if (room === 'e') { const s = sides.indexOf('door') === 1; k.box(s ? 0.62 : G0, 0.009, s ? G0 : 0.62, s ? 0.94 : G1, 0.014, s ? G1 : 0.94, lit(PAL.plum, 0.7)); }
}

/** The operator's room: three screens, the wall with every camera on it, the machines that remember it all. */
function desk(k: Clay, lit: Lit) {
  const [D, S] = INTERIOR.o, [x0, y0, x1, y1] = D;
  k.box(x0, 0.14, y0, x1, 0.16, y1, lit('#8d86ad', 0.55)); for (const x of [x0 + 0.01, x1 - 0.04]) k.box(x, 0, y0 + 0.02, x + 0.03, 0.14, y1 - 0.02, lit(PAL.plumMid)); k.box(x0 + 0.03, 0.03, y0 + 0.02, x1 - 0.03, 0.14, y0 + 0.035, lit(PAL.plum));
  // Screens on the desk, the outer two turned in.
  [-1, 0, 1].forEach((s) => k.at([(x0 + x1) / 2 + s * 0.15, 0.16, y0 + 0.07 + Math.abs(s) * 0.02], () => {
    k.box(-0.012, 0, -0.012, 0.012, 0.04, 0.012, lit(PAL.steel)); k.box(-0.07, 0.028, -0.01, 0.07, 0.125, 0.004, { c: PAL.ink, r: 0.006 });
    k.panel([-0.062, 0.036, 0.0055], [0.062, 0.036, 0.0055], [0.062, 0.117, 0.0055], [-0.062, 0.117, 0.0055], lamp(s ? '#3f7fae' : '#5a6ec0', s ? '#2f86b8' : '#5468c8'), [0.8, 0.8, 1.15, 1.15]);
    for (let i = 0; i < 3; i++) k.box(-0.05, 0.05 + i * 0.022, 0.006, -0.05 + 0.05 + 0.04 * hash(i, s + 3, 1502), 0.056 + i * 0.022, 0.008, lamp('#cfe6ff')); if (!s) k.ball(0.036, 0.09, 0.008, 0.009, 0.009, 0.004, red(), 7, 4);
  }, [0, -s * 0.45, 0]));
  k.box(0.44, 0.16, y1 - 0.075, 0.57, 0.168, y1 - 0.03, lit(PAL.plum, 0.5)); for (let i = 0; i < 8; i++) k.box(0.446 + i * 0.015, 0.168, y1 - 0.07, 0.457 + i * 0.015, 0.171, y1 - 0.036, lit(PAL.steelLight, 0.45, { r: 0.001 }));
  // Cold coffee, for the tenth hour in that chair.
  k.lathe(0.67, y1 - 0.05, [[0.016, 0.16], [0.02, 0.196], [0.016, 0.194]], lit(PAL.clay, 0.45), 9); k.tube([[0.69, 0.168, y1 - 0.05], [0.705, 0.178, y1 - 0.05], [0.69, 0.19, y1 - 0.05]], 0.004, lit(PAL.clay, 0.45), 4);
  k.lathe(0.56, 0.44, [[0.05, 0], [0.05, 0.012], [0.01, 0.02], [0.01, 0.1], [0.052, 0.108], [0.052, 0.13], [0, 0.132]], lit(PAL.plumMid, 0.55), 14);
  // The wall of cameras: nine streets, one of them red.
  for (let i = 0; i < 10; i++) {
    const u = 0.265 + (i % 5) * 0.138, v = 0.2 + Math.floor(i / 5) * 0.082, hot = i === 7, c = hot ? RED : [PAL.cyan, '#7f95dc', '#6fd0c0'][(i * 2) % 3];
    k.box(u, v, 0.05, u + 0.13, v + 0.076, 0.066, { c: PAL.ink, r: 0.004 });
    k.panel([u + 0.006, v + 0.006, 0.0675], [u + 0.124, v + 0.006, 0.0675], [u + 0.124, v + 0.07, 0.0675], [u + 0.006, v + 0.07, 0.0675], lamp(blend(c, '#1a1f3c', 0.55), blend(c, '#0c1024', 0.62)), [0.8, 0.8, 1.2, 1.2]);
    // A street, a house on each side, somebody on it.
    k.box(u + 0.014, v + 0.012, 0.067, u + 0.04, v + 0.03 + 0.03 * hash(i, 1, 1503), 0.069, lamp(blend(c, '#ffffff', 0.15), blend(c, '#000000', 0.35))); k.box(u + 0.086, v + 0.012, 0.067, u + 0.116, v + 0.03 + 0.03 * hash(i, 2, 1503), 0.069, lamp(blend(c, '#ffffff', 0.15), blend(c, '#000000', 0.35)));
    k.box(u + 0.058, v + 0.012, 0.067, u + 0.066, v + 0.034, 0.07, lamp(hot ? '#ffffff' : blend(c, '#ffffff', 0.5)));
  }
  // The machines.
  const [a0, b0, a1, b1] = S, n = 2, d = (b1 - b0) / n;
  for (let i = 0; i < n; i++) {
    k.box(a0, 0, b0 + i * d + 0.004, a1, 0.35, b0 + (i + 1) * d - 0.004, lit(DARK, 0.7, { r: 0.012, hi: 0.4 }));
    for (let r = 0; r < 7; r++) { k.box(a1 - 0.002, 0.03 + r * 0.044, b0 + i * d + 0.018, a1 + 0.004, 0.062 + r * 0.044, b0 + (i + 1) * d - 0.018, lit(PAL.plumMid, 0.6, { r: 0.003 })); for (let q = 0; q < 3; q++) if (hash(i * 7 + r, q, 1504) < 0.75) k.box(a1 + 0.002, 0.042 + r * 0.044, b0 + i * d + 0.032 + q * 0.022, a1 + 0.007, 0.05 + r * 0.044, b0 + i * d + 0.042 + q * 0.022, lamp([PAL.mint, PAL.cyan, PAL.amber][Math.floor(hash(r, i * 3 + q, 1505) * 3)])); }
  }
}
/** Where the tapes with your face on them stand in the shelf (u from, to, height). */
const TAPES = { u0: 0.4, u1: 0.62, v: 0.138 } as const;
/** The middle of them, from the archive's corner (cells), and how high. */
export const TAPES_AT = { x: (TAPES.u0 + TAPES.u1) / 2, y: INTERIOR.a[0][1] + 0.1, h: TAPES.v + 0.05 } as const;
const tape = (k: Clay, u: number, v: number, z: number, h: number, c: string, label: Paint, w = 0.022) => { k.box(u, v, z, u + w, v + h, z + 0.075, { c, r: 0.003, hi: 0.3, foot: 0.85 }); k.box(u + 0.003, v + h * 0.28, z + 0.0745, u + w - 0.003, v + h * 0.8, z + 0.0775, label); };
/** The archive: a wall of tapes, and a tall rack across the room you can stand behind. */
function archive(k: Clay, lit: Lit) {
  const [x0, y0, x1, y1] = INTERIOR.a[0];
  k.box(x0, 0, y0, x1, 0.37, y0 + 0.014, lit(PAL.plum, 0.7)); for (const x of [x0, x1 - 0.016]) k.box(x, 0, y0, x + 0.016, 0.38, y1, lit(PAL.steel, 0.6)); for (let r = 0; r < 4; r++) k.box(x0, 0.012 + r * 0.119, y0, x1, 0.024 + r * 0.119, y1, lit(PAL.steelLight, 0.58));
  for (let r = 0; r < 3; r++) for (let u = x0 + 0.024, i = 0; u < x1 - 0.045; u += 0.0255, i++) {
    if (r === 1 && u > TAPES.u0 - 0.025 && u < TAPES.u1) continue;
    if (hash(i, r, 1506) < 0.08) continue;
    tape(k, u, 0.024 + r * 0.119, y0 + 0.02, 0.074 + 0.012 * hash(i, r, 1507), blend('#37314d', '#57506f', hash(i, r, 1508)), lit([PAL.cream, '#c8d4ff', PAL.creamShade][i % 3], 0.5, { r: 0.001 }));
  }
  // The light over the shelf you came for.
  k.box(TAPES.u0 - 0.02, 0.247, y1 - 0.004, TAPES.u1 + 0.01, 0.255, y1 + 0.004, lamp('#ffd79a', PAL.amber));
  const [a0, b0, a1, b1] = HQ_RACK;
  k.box(a0, 0, b0, a0 + 0.016, 0.46, b1, lit(PAL.steel, 0.6)); k.box(a1 - 0.016, 0, b0, a1, 0.46, b1, lit(PAL.steel, 0.6)); k.box(a0, 0, b0 + 0.045, a1, 0.45, b0 + 0.06, lit(PAL.plum, 0.7)); for (let r = 0; r < 4; r++) k.box(a0, 0.01 + r * 0.145, b0, a1, 0.022 + r * 0.145, b1, lit(PAL.steelLight, 0.58));
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) { const u = a0 + 0.024 + i * 0.076, c = [PAL.wood, '#a9825c', PAL.creamShade][(i + r) % 3], h = 0.085 + 0.03 * hash(i, r, 1509); k.box(u, 0.022 + r * 0.145, b0 + 0.062, u + 0.07, 0.022 + r * 0.145 + h, b1 - 0.004, lit(c, 0.6, { r: 0.006 })); k.box(u + 0.018, 0.022 + r * 0.145 + h * 0.45, b1 - 0.005, u + 0.052, 0.022 + r * 0.145 + h * 0.75, b1 - 0.002, lit(PAL.cream, 0.45, { r: 0.001 })); }
  // A stepladder nobody put away.
  k.box(0.79, 0, 0.62, 0.9, 0.07, 0.72, lit(PAL.amber, 0.62)); k.box(0.8, 0.07, 0.62, 0.89, 0.13, 0.67, lit(PAL.amber, 0.58));
}
/** The camera tapes themselves, a piece of their own: gone once you have them. In the archive's frame. */
export function hqTapes(k: Clay) {
  const y0 = INTERIOR.a[0][1];
  for (let u = TAPES.u0, i = 0; u < TAPES.u1 - 0.02; u += 0.0275, i++) tape(k, u, TAPES.v + 0.005, y0 + 0.026, 0.09, PAL.ink, red({ r: 0.001, power: 1 }), 0.024);
}
/** The cells: bars on two sides, a bench along the wall, the wall where they take your picture. */
function cells(k: Clay, lit: Lit) {
  const [, , x1, y1] = INTERIOR.j[0], w = 0.05, bar = lit(PAL.steelLight, 0.55, { r: 0.002 }), H = 0.42;
  k.box(w, 0.006, w, x1, 0.02, y1, lit('#5b5775', 0.68));
  k.box(0.09, 0.1, w + 0.01, x1 - 0.06, 0.12, w + 0.1, lit(PAL.steel, 0.55)); for (const u of [0.12, 0.36, 0.6]) k.box(u, 0, w + 0.03, u + 0.02, 0.1, w + 0.08, lit(PAL.plumMid));
  for (let i = 0, n = 12; i <= n; i++) k.can(w + ((x1 - w) * i) / n, 0, y1, 0.0075, H, bar, 6); for (let i = 1, n = 8; i < n; i++) k.can(x1, 0, w + ((y1 - w) * i) / n, 0.0075, H, bar, 6);
  for (const v of [0.03, 0.2, H]) { k.box(w, v, y1 - 0.01, x1 + 0.01, v + 0.018, y1 + 0.01, lit(PAL.steel, 0.55)); k.box(x1 - 0.01, v, w, x1 + 0.01, v + 0.018, y1, lit(PAL.steel, 0.55)); }
  // The gate and its lock.
  for (const u of [0.32, 0.51]) k.box(u - 0.012, 0, y1 - 0.012, u + 0.012, H + 0.01, y1 + 0.014, lit(PAL.plumLight, 0.55)); k.box(0.485, 0.17, y1 + 0.004, 0.54, 0.25, y1 + 0.03, lit(DARK)); k.box(0.503, 0.2, y1 + 0.028, 0.522, 0.222, y1 + 0.034, red());
  // Days somebody counted on the wall, and lines to stand against for the photo.
  for (let i = 0; i < 5; i++) k.box(0.2 + i * 0.022, 0.24, 0.05, 0.206 + i * 0.022, 0.29, 0.053, lit(PAL.cream, 0.4, { r: 0.001 })); k.at([0.243, 0.265, 0.052], () => k.box(-0.055, -0.003, 0, 0.055, 0.003, 0.003, lit(PAL.cream, 0.4, { r: 0.001 })), [0, 0, 0.35]);
  k.box(0.79, 0.05, 0.05, 0.95, 0.36, 0.054, lit(PAL.cream, 0.55, { r: 0.002 })); for (let i = 0; i < 6; i++) k.box(0.79, 0.08 + i * 0.048, 0.053, i % 2 ? 0.95 : 0.87, 0.085 + i * 0.048, 0.056, lit(PAL.plum, 0.7, { r: 0.001 }));
}
/** The canteen: the only warm room they have. */
function mess(k: Clay, lit: Lit) {
  const [T, B, M] = INTERIOR.u;
  k.box(T[0], 0.145, T[1], T[2], 0.165, T[3], lit(PAL.woodLight, 0.52)); for (const x of [T[0] + 0.01, T[2] - 0.03]) for (const z of [T[1] + 0.01, T[3] - 0.03]) k.box(x, 0, z, x + 0.02, 0.146, z + 0.02, lit(PAL.woodDark));
  for (const [z, c] of [[T[1] + 0.09, '#e8a24a'], [T[3] - 0.09, PAL.leafLight]] as const) { k.box(T[0] + 0.07, 0.165, z - 0.045, T[0] + 0.19, 0.172, z + 0.045, lit(PAL.clay, 0.5)); k.lathe(T[0] + 0.12, z, [[0.012, 0.172], [0.034, 0.19], [0.028, 0.188], [0, 0.186]], lit(PAL.cream, 0.42), 10); k.ball(T[0] + 0.12, 0.188, z, 0.022, 0.008, 0.022, lit(c, 0.35), 8, 5); k.can(T[0] + 0.17, 0.172, z - 0.025, 0.01, 0.03, lit(PAL.tealLight, 0.45), 7); }
  for (const z of [0.31, 0.56]) k.lathe(0.44, z, [[0.034, 0], [0.026, 0.1], [0.044, 0.108], [0.044, 0.126], [0, 0.128]], lit(PAL.clay, 0.55), 12);
  // Two beds for a crew of many.
  const [x0, z0, x1, z1] = B;
  for (const x of [x0, x1 - 0.016]) for (const z of [z0, z1 - 0.016]) k.box(x, 0, z, x + 0.016, 0.34, z + 0.016, lit(PAL.plumMid));
  for (const [v, c] of [[0.05, PAL.teal], [0.215, '#8a5a9c']] as const) { k.box(x0, v, z0, x1, v + 0.02, z1, lit(PAL.steel, 0.6)); k.box(x0 + 0.012, v + 0.018, z0 + 0.004, x1 - 0.01, v + 0.05, z1 - 0.004, lit(PAL.cream, 0.52, { r: 0.012 })); k.box(x0 + 0.13, v + 0.022, z0 - 0.002, x1 - 0.006, v + 0.062, z1 + 0.003, lit(c, 0.55, { r: 0.016, hi: 0.3 })); k.box(x0 + 0.02, v + 0.045, z0 + 0.012, x0 + 0.09, v + 0.068, z1 - 0.012, lit(PAL.cream, 0.42, { r: 0.012 })); }
  // The machine: noodles, all night.
  k.box(M[0], 0, M[1], M[2], 0.36, M[3], lit(PAL.teal, 0.6, { r: 0.014, hi: 0.4 })); k.panel([M[0] + 0.012, 0.14, M[3] + 0.002], [M[2] - 0.012, 0.14, M[3] + 0.002], [M[2] - 0.012, 0.33, M[3] + 0.002], [M[0] + 0.012, 0.33, M[3] + 0.002], lamp('#dff3f5', '#8fdbe6'));
  for (let i = 0; i < 6; i++) k.can(M[0] + 0.03 + (i % 3) * 0.025, 0.155 + Math.floor(i / 3) * 0.08, M[3] + 0.006, 0.01, 0.045, { c: [PAL.clay, PAL.amber, PAL.leaf][i % 3], foot: 0.9 }, 6); k.box(M[0] + 0.02, 0.05, M[3] - 0.002, M[2] - 0.02, 0.1, M[3] + 0.005, { c: PAL.ink, r: 0.003 });
  // A drawing one of their children made, on the wall over the table.
  k.box(0.05, 0.22, 0.36, 0.054, 0.33, 0.5, lit(PAL.cream, 0.4, { r: 0.002 })); k.at([0.057, 0.275, 0.43], () => icon(k, 'heart', 0, 0, 0.07, PAL.clay, PAL.amber, 0, 0.004), [0, Math.PI / 2, 0]);
  k.tube([[0.25, 0.6, 0.43], [0.25, 0.42, 0.43]], 0.004, { c: PAL.plum }, 4); k.lathe(0.25, 0.43, [[0.06, 0.365], [0.02, 0.42], [0, 0.42]], lamp('#ffe7bd', '#ffcf8a'), 12);
}
/** The hall's back wall: a locker each, a helmet on top, one door that never shuts. */
function lockers(k: Clay, lit: Lit) {
  for (let i = 0; i < 6; i++) {
    const z = 0.08 + i * 0.145; k.box(0.05, 0, z, 0.105, 0.29, z + 0.135, lit(i % 2 ? '#7d77a0' : '#8d86ad', 0.6, { r: 0.008, hi: 0.35 }));
    for (let r = 0; r < 3; r++) k.box(0.104, 0.225 + r * 0.016, z + 0.035, 0.108, 0.231 + r * 0.016, z + 0.1, lit(PAL.plum, 0.7, { r: 0.001 })); k.box(0.104, 0.13, z + 0.108, 0.112, 0.16, z + 0.12, i === 4 ? red() : lit(PAL.steelLight, 0.4, { r: 0.002 }));
    if (i % 3 !== 2) { k.ball(0.078, 0.318, z + 0.066, 0.036, 0.034, 0.036, lit(DARK, 0.6, { gloss: 0.7, hi: 0.4 }), 12, 8); k.box(0.098, 0.305, z + 0.042, 0.116, 0.322, z + 0.09, red({ r: 0.004 })); }
  }
}
