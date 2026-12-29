// The front area of every place, between its door to the street and its room (decision 223), furnished for what the place is,
// and the two rooms that use both cells as one: the dance floor and the lecture hall. Everything is measured along the way to
// the street (places.ts `turn`), so one plan fits both ways a door can face. What is solid here is in places.ts FITS.
import { blend } from '../neon';
import { type Facing, type PlaceKind, turn, turnBox } from '../places';
import { Clay, type Paint, type V3 } from './clay';
import { PAL } from './look';
import { cup, planter } from './props';
import type { Glows, Lit } from './rooms';
import type { Theme } from './trades';

const COLOURS = [PAL.clay, PAL.teal, PAL.amber, '#8a5a9c', PAL.cream, PAL.leaf, '#d98aa8', '#3f6f9c'];
/** The clay tools, taking (u, height, v) instead of (x, height, z). */
class Plan {
  constructor(readonly k: Clay, readonly f: Facing, readonly lit: Lit, readonly glow: Glows, readonly theme: Theme | null = null) {}
  box(u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, o: Paint) { const [x0, z0, x1, z1] = turnBox([u0, v0, u1, v1], this.f); this.k.box(x0, y0, z0, x1, y1, z1, o); }
  can(u: number, y: number, v: number, r: number, h: number, o: Paint, n = 8) { const [x, z] = turn(u, v, this.f); this.k.can(x, y, z, r, h, o, n); }
  ball(u: number, y: number, v: number, ru: number, ry: number, rv: number, o: Paint) { const [x, z] = turn(u, v, this.f), e = this.f[0] !== 0; this.k.ball(x, y, z, e ? ru : rv, ry, e ? rv : ru, o, 8, 5); }
  lathe(u: number, v: number, prof: [number, number][], o: Paint, n = 10) { const [x, z] = turn(u, v, this.f); this.k.lathe(x, z, prof, o, n); }
  tube(pts: V3[], r: number, o: Paint) { this.k.tube(pts.map(([u, y, v]): V3 => { const [x, z] = turn(u, v, this.f); return [x, y, z]; }), r, o, 5); }
  /** Four legs under a top from (u0, v0) to (u1, v1). */
  table(u0: number, v0: number, u1: number, v1: number, h: number, c: string) {
    for (const u of [u0 + 0.02, u1 - 0.02]) for (const v of [v0 + 0.02, v1 - 0.02]) this.can(u, 0, v, 0.01, h, this.lit(PAL.woodDark, 0.65), 5);
    this.box(u0, h, v0, u1, h + 0.022, v1, this.lit(c, 0.55));
  }
  bench(u0: number, v0: number, u1: number, v1: number, c: string) { this.box(u0, 0.02, v0, u1, 0.085, v1, this.lit(PAL.wood, 0.62)); this.box(u0 + 0.005, 0.082, v0 + 0.005, u1 - 0.005, 0.12, v1 - 0.005, this.lit(c, 0.58, { r: 0.018, hi: 0.3 })); }
  armchair(u0: number, v0: number, u1: number, v1: number, c: string) {
    const p = this.lit(c, 0.58, { r: 0.024, hi: 0.32 });
    this.box(u0, 0.02, v0, u1, 0.1, v1, p); this.box(u0, 0.05, v0, u1, 0.25, v0 + 0.055, p);
    for (const [a, b] of [[u0, u0 + 0.042], [u1 - 0.042, u1]]) this.box(a, 0.05, v0, b, 0.16, v1, p);
  }
  /** A shelf against the wall: `rows` boards, each filled by `fill`. */
  rack(u0: number, u1: number, v1: number, h: number, rows: number, fill: (u: number, y: number, i: number, r: number) => void, n: number) {
    this.box(u0, 0, 0.06, u1, h, 0.08, this.lit(PAL.woodDark, 0.7)); for (const u of [u0, u1 - 0.014]) this.box(u, 0, 0.07, u + 0.014, h + 0.01, v1, this.lit(PAL.wood, 0.6));
    for (let r = 0; r < rows; r++) { const y = 0.02 + (r * h) / rows; this.box(u0, y, 0.07, u1, y + 0.012, v1, this.lit(PAL.woodLight, 0.55)); for (let i = 0; i < n; i++) fill(u0 + ((i + 0.5) * (u1 - u0)) / n, y + 0.012, i, r); }
  }
  /** The light that says a rack or a machine can be used. */
  strip(u0: number, y: number, v: number, u1: number) { this.box(u0, y, v, u1, y + 0.016, v + 0.014, this.glow(PAL.bulb, PAL.amber)); }
}
/** The window by the street, and the low sill under it. */
const pane = (p: Plan) => {
  p.box(1.93, 0, 0.055, 1.97, 0.09, 0.37, p.lit(PAL.woodLight, 0.55)); for (const v of [0.055, 0.205, 0.355]) p.box(1.94, 0.09, v, 1.96, 0.34, v + 0.016, p.lit(PAL.cream, 0.5));
  p.box(1.935, 0.34, 0.055, 1.965, 0.36, 0.371, p.lit(PAL.cream, 0.5)); p.box(1.947, 0.27, 0.071, 1.953, 0.34, 0.355, { c: '#cfe6ea', glow: '#26406a', gloss: 1, foot: 1, r: 0.001 });
};
const mat = (p: Plan, c: string) => { p.box(1.3, 0.009, 0.4, 1.84, 0.014, 0.72, p.lit(c, 0.6, { r: 0.004 })); p.box(1.33, 0.012, 0.43, 1.81, 0.017, 0.69, p.lit(PAL.cream, 0.6, { r: 0.004 })); for (let i = 0; i < 3; i++) p.box(1.38 + i * 0.145, 0.0165, 0.44, 1.43 + i * 0.145, 0.0185, 0.68, p.lit(i % 2 ? PAL.teal : c, 0.6, { r: 0.001 })); };
const plant = (p: Plan, u: number, v: number, s = 1.1) => { const [x, z] = turn(u, v, p.f); planter(p.k, x, z, s, 0.3, '#1c2210'); };
const crate = (p: Plan, u0: number, v0: number, u1: number, v1: number, fruit: string[]) => {
  p.box(u0, 0, v0, u1, 0.075, v1, p.lit(PAL.wood, 0.62, { r: 0.006 }));
  const n = Math.max(2, Math.round((u1 - u0) / 0.065)); for (let i = 0; i < n * 2; i++) p.ball(u0 + ((i % n) + 0.5) * ((u1 - u0) / n), 0.082, v0 + (0.28 + 0.45 * Math.floor(i / n)) * (v1 - v0), 0.03, 0.028, 0.03, p.lit(fruit[Math.floor(i / 2) % fruit.length], 0.5));
};
const cooler = (p: Plan) => {
  p.box(1.16, 0, 0.09, 1.32, 0.24, 0.22, p.lit(PAL.cream, 0.5, { r: 0.014 })); const [x, z] = turn(1.24, 0.155, p.f);
  p.k.lathe(x, z, [[0.03, 0.24], [0.058, 0.265], [0.058, 0.37], [0.045, 0.39], [0, 0.39]], p.glow('#8fdcf0', '#3f9fc0'), 12); p.box(1.21, 0.15, 0.218, 1.27, 0.17, 0.236, p.glow(PAL.cyan, PAL.cyan)); p.box(1.2, 0.1, 0.216, 1.28, 0.11, 0.246, p.lit(PAL.steel, 0.5));
};
/** An arcade cabinet; only the one you can play is lit. */
const cabinet = (p: Plan, u: number, c: string, on: boolean) => {
  p.box(u, 0, 0.07, u + 0.18, 0.4, 0.17, p.lit(c, 0.5, { r: 0.014 })); p.box(u, 0, 0.12, u + 0.18, 0.17, 0.235, p.lit(c, 0.5, { r: 0.012 })); p.box(u + 0.02, 0.2, 0.165, u + 0.16, 0.32, 0.178, on ? p.glow(PAL.magenta, PAL.magenta) : p.lit('#241c40', 0.7));
  p.box(u, 0.35, 0.165, u + 0.18, 0.395, 0.185, on ? p.glow(PAL.amber, PAL.amber) : p.lit(blend(c, PAL.cream, 0.3), 0.6)); for (const [d, q] of [[0.05, PAL.clay], [0.1, PAL.cyan], [0.14, PAL.mint]] as const) p.ball(u + d, 0.175, 0.2, 0.012, 0.012, 0.012, on ? p.glow(q, q) : p.lit(q, 0.7));
};
const papers = (p: Plan) => { p.rack(1.16, 1.46, 0.17, 0.33, 3, (u, y, i, r) => p.box(u - 0.034, y, 0.11 + r * 0.002, u + 0.034, y + 0.078, 0.13, (i + r) % 2 ? p.glow(PAL.cream, blend(PAL.bulb, '#000000', 0.45)) : p.lit(PAL.cream, 0.45)), 4); p.strip(1.16, 0.335, 0.165, 1.46); };

const FRONT: Record<PlaceKind, (p: Plan) => void> = {
  shop(p) {
    mat(p, PAL.clay);
    p.rack(1.14, 1.52, 0.21, 0.3, 3, (u, y, i, r) => p.box(u - 0.022, y, 0.11, u + 0.022, y + 0.055 + 0.012 * (i % 2), 0.18, p.lit(COLOURS[(i * 3 + r) % 8], 0.42, { r: 0.006 })), 6); p.strip(1.14, 0.305, 0.2, 1.52);
    // Baskets by the door, fruit on the other side.
    for (let i = 0; i < 4; i++) p.box(1.69 + i * 0.002, i * 0.034, 0.11, 1.79 - i * 0.002, 0.03 + i * 0.034, 0.21, p.lit(i % 2 ? PAL.clay : '#b8483a', 0.55, { r: 0.008 })); p.tube([[1.7, 0.13, 0.16], [1.72, 0.19, 0.16], [1.76, 0.19, 0.16], [1.78, 0.13, 0.16]], 0.006, p.lit(PAL.steelLight, 0.5));
    crate(p, 1.2, 0.78, 1.4, 0.9, [PAL.clay, '#e8953a']); crate(p, 1.42, 0.78, 1.62, 0.9, [PAL.leafLight, PAL.amber]);
  },
  cornerShop(p) { FRONT.shop(p); },
  kiosk(p) {
    mat(p, PAL.teal);
    p.rack(1.12, 1.72, 0.21, 0.33, 3, (u, y, i, r) => p.box(u - 0.03, y, 0.12, u + 0.03, y + 0.085, 0.14, p.glow(COLOURS[(i + r * 3) % 8], blend(COLOURS[(i + r * 3) % 8], '#000000', 0.55))), 7); p.strip(1.12, 0.335, 0.2, 1.72);
    // A spinner of postcards.
    p.can(1.56, 0, 0.84, 0.045, 0.012, p.lit(PAL.plumMid)); p.can(1.56, 0, 0.84, 0.007, 0.28, p.lit(PAL.steel, 0.5)); for (let r = 0; r < 3; r++) for (const [a, b] of [[0.035, 0], [-0.035, 0], [0, 0.035], [0, -0.035]]) p.box(1.56 + a - 0.018, 0.07 + r * 0.07, 0.84 + b - 0.018, 1.56 + a + 0.018, 0.12 + r * 0.07, 0.84 + b + 0.018, p.lit(COLOURS[(r * 3 + (a > 0 ? 1 : b > 0 ? 2 : 0)) % 8], 0.5, { r: 0.002 }));
  },
  ticketHall(p) {
    mat(p, '#3f7fa8');
    p.box(1.15, 0, 0.075, 1.35, 0.37, 0.22, p.lit('#3f7fa8', 0.55, { r: 0.014 })); p.box(1.18, 0.2, 0.218, 1.32, 0.3, 0.228, p.glow(PAL.cyan, PAL.cyan)); p.box(1.2, 0.1, 0.216, 1.3, 0.12, 0.232, p.glow(PAL.amber, PAL.amber)); p.box(1.15, 0.37, 0.075, 1.35, 0.4, 0.22, p.glow(PAL.bulb, PAL.amber));
    // Seats under the line map.
    for (let i = 0; i < 3; i++) { p.box(1.51 + i * 0.112, 0.07, 0.11, 1.608 + i * 0.112, 0.1, 0.23, p.lit(PAL.teal, 0.55, { r: 0.012 })); p.box(1.51 + i * 0.112, 0.09, 0.1, 1.608 + i * 0.112, 0.18, 0.125, p.lit(PAL.teal, 0.55, { r: 0.012 })); } p.box(1.5, 0.045, 0.15, 1.85, 0.065, 0.18, p.lit(PAL.steel, 0.5));
    p.box(1.5, 0.21, 0.052, 1.84, 0.37, 0.062, p.lit(PAL.cream, 0.4)); p.tube([[1.53, 0.25, 0.066], [1.62, 0.33, 0.066], [1.81, 0.33, 0.066]], 0.006, p.lit(PAL.clay, 0.3)); p.tube([[1.53, 0.33, 0.067], [1.66, 0.25, 0.067], [1.81, 0.25, 0.067]], 0.006, p.lit(PAL.cyan, 0.3));
    plant(p, 1.66, 0.84);
  },
  boutique(p) {
    mat(p, '#b65a78');
    // The rail by the door, under a light: what you can walk off with.
    const bar = p.lit(PAL.steelLight, 0.45); for (const u of [1.16, 1.58]) { p.tube([[u, 0.012, 0.165], [u, 0.36, 0.165]], 0.009, bar); p.tube([[u, 0.012, 0.09], [u, 0.012, 0.24]], 0.009, bar); } p.tube([[1.15, 0.36, 0.165], [1.59, 0.36, 0.165]], 0.01, bar);
    for (let i = 0; i < 7; i++) { const u = 1.205 + i * 0.055, h = 0.17 + 0.05 * ((i * 3) % 4) / 3, c = [PAL.teal, PAL.amber, '#d98aa8', '#3f6f9c', PAL.cream, PAL.clay, '#8a5a9c'][i], o = p.glow(c, blend(c, '#000000', 0.62)); p.box(u - 0.021, 0.33 - h, 0.1, u + 0.021, 0.325, 0.232, { ...o, r: 0.016 }); p.box(u - 0.018, 0.3, 0.125, u + 0.018, 0.342, 0.207, { ...o, r: 0.016 }); p.tube([[u, 0.338, 0.165], [u, 0.366, 0.165]], 0.004, bar); }
    p.strip(1.14, 0.4, 0.09, 1.6);
    // A tailor's dummy in the window, in today's best.
    const wood = p.lit(PAL.woodDark, 0.6), dress = p.lit('#c8486e', 0.42, { hi: 0.35 }); p.lathe(1.76, 0.17, [[0.055, 0.008], [0.055, 0.02], [0.012, 0.032], [0.01, 0.14]], wood, 12); p.lathe(1.76, 0.17, [[0.074, 0.11], [0.07, 0.125], [0.036, 0.235], [0.05, 0.3], [0.046, 0.34], [0.018, 0.362], [0.016, 0.385], [0, 0.39]], dress, 14); p.lathe(1.76, 0.17, [[0.04, 0.225], [0.043, 0.235], [0.04, 0.246]], p.lit(PAL.amber, 0.4), 12); p.ball(1.76, 0.4, 0.17, 0.016, 0.014, 0.016, wood);
    // Folded shirts on a table.
    p.table(1.2, 0.78, 1.62, 0.9, 0.1, PAL.woodLight); for (let i = 0; i < 3; i++) for (let r = 0; r < 3 - (i % 2); r++) p.box(1.225 + i * 0.13 + r * 0.002, 0.122 + r * 0.021, 0.795, 1.335 + i * 0.13 - r * 0.002, 0.143 + r * 0.021, 0.885, p.lit(COLOURS[(i * 3 + r * 2 + 1) % 8], 0.48, { r: 0.008, hi: 0.3 }));
  },
  arcade(p) {
    p.box(1.12, 0.009, 0.4, 1.86, 0.015, 0.74, p.lit('#3a2a5e', 0.6)); for (let i = 0; i < 12; i++) p.box(1.16 + (i % 6) * 0.115, 0.0155, 0.44 + Math.floor(i / 6) * 0.15 + 0.03 * (i % 2), 1.19 + (i % 6) * 0.115, 0.018, 0.47 + Math.floor(i / 6) * 0.15 + 0.03 * (i % 2), p.lit([PAL.magenta, PAL.cyan, PAL.amber][i % 3], 0.4, { r: 0.001 }));
    cabinet(p, 1.15, '#5a3f86', true); cabinet(p, 1.45, '#3f6f9c', false); cabinet(p, 1.7, '#8a3f5a', false);
    // The prizes.
    p.box(1.3, 0, 0.78, 1.7, 0.085, 0.9, p.lit(PAL.plumMid, 0.6)); for (let i = 0; i < 4; i++) { const c = ['#d98aa8', PAL.amber, PAL.tealLight, PAL.leafLight][i]; p.ball(1.36 + i * 0.095, 0.115, 0.84, 0.034, 0.034, 0.034, p.lit(c, 0.45)); p.ball(1.36 + i * 0.095, 0.16, 0.84, 0.024, 0.024, 0.024, p.lit(c, 0.45)); }
  },
  cafe(p) {
    const t = p.theme, own = t?.seat[0] ?? PAL.clay; mat(p, t?.rug ?? PAL.clay);
    // The window seat: a chair, and a small table against the glass.
    p.lathe(1.84, 0.19, [[0.05, 0.01], [0.045, 0.02], [0.012, 0.03], [0.012, 0.155], [0.07, 0.165], [0.074, 0.18], [0, 0.18]], p.lit(PAL.woodLight, 0.5), 12); const [x, z] = turn(1.835, 0.2, p.f); cup(p.k, x, 0.18, z, PAL.cream, '#5a4a38');
    p.box(1.63, 0.03, 0.12, 1.74, 0.1, 0.26, p.lit(own, 0.5, { r: 0.018, hi: 0.3 })); p.box(1.61, 0.03, 0.12, 1.64, 0.24, 0.26, p.lit(own, 0.5, { r: 0.014, hi: 0.3 })); p.strip(1.76, 0.365, 0.07, 1.92);
    p.box(1.16, 0, 0.09, 1.39, 0.27, 0.11, p.lit(PAL.woodDark, 0.6)); p.box(1.18, 0.06, 0.108, 1.37, 0.255, 0.116, p.lit('#2e3340', 0.7)); for (let i = 0; i < 4; i++) p.box(1.2, 0.215 - i * 0.04, 0.116, 1.28 + 0.03 * ((i * 2) % 3), 0.223 - i * 0.04, 0.119, p.lit(i ? PAL.cream : PAL.amber, 0.3));
    plant(p, 1.2, 0.84);
  },
  cafeIn(p) { FRONT.cafe(p); }, coffeeKiosk(p) { FRONT.cafe(p); },
  bakery(p) {
    mat(p, PAL.amber);
    p.rack(1.14, 1.66, 0.21, 0.32, 3, (u, y, i, r) => (r === 2 ? p.ball(u, y + 0.03, 0.14, 0.03, 0.026, 0.05, p.lit('#d9944e', 0.4)) : r ? p.box(u - 0.016, y, 0.09, u + 0.016, y + 0.035, 0.2, p.lit('#e0a85e', 0.4, { r: 0.012 })) : p.ball(u, y + 0.022, 0.14, 0.034, 0.024, 0.036, p.lit('#b8743a', 0.4))), 6);
    for (const [u, c] of [[1.27, PAL.cream], [1.42, '#e8d3b4']] as const) { p.box(u - 0.06, 0, 0.79, u + 0.06, 0.15, 0.89, p.lit(c, 0.5, { r: 0.03, hi: 0.25 })); p.ball(u, 0.155, 0.84, 0.05, 0.02, 0.04, p.lit('#ffffff', 0.4)); p.box(u - 0.03, 0.05, 0.885, u + 0.03, 0.09, 0.895, p.lit(PAL.clay, 0.45)); }
  },
  lobbyBar(p) {
    p.box(1.16, 0.009, 0.32, 1.86, 0.016, 0.74, p.lit('#7a2f3c', 0.6, { r: 0.006 })); p.box(1.2, 0.012, 0.36, 1.82, 0.019, 0.7, p.lit('#a8485a', 0.6, { r: 0.006 }));
    p.armchair(1.14, 0.1, 1.34, 0.3, '#3f6f6a');
    p.lathe(1.46, 0.19, [[0.045, 0.01], [0.012, 0.025], [0.012, 0.12], [0.055, 0.13], [0.055, 0.142], [0, 0.142]], p.lit(PAL.amber, 0.5), 12); p.lathe(1.46, 0.19, [[0.012, 0.142], [0.02, 0.18], [0.016, 0.178], [0, 0.17]], p.glow('#e8a24a', '#8a5210'), 8);
    // A coat stand: a pole on a round foot with hooks at the top, somebody's jacket on it, the corner of a card in its pocket.
    const wood = p.lit(PAL.wood, 0.55), cu = 1.69, cv = 0.19;
    p.lathe(cu, cv, [[0.07, 0.008], [0.07, 0.022], [0.016, 0.036], [0.011, 0.06], [0.011, 0.5], [0.02, 0.51], [0.014, 0.53], [0, 0.535]], wood, 12);
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.tube([[cu, 0.45, cv], [cu + du * 0.045, 0.455, cv + dv * 0.045], [cu + du * 0.062, 0.49, cv + dv * 0.062]], 0.007, wood);
    p.box(cu - 0.062, 0.2, cv + 0.012, cu + 0.062, 0.42, cv + 0.07, p.lit('#3a4a86', 0.4, { r: 0.022, hi: 0.3 })); p.box(cu - 0.035, 0.4, cv + 0.01, cu + 0.035, 0.45, cv + 0.06, p.lit('#2c3866', 0.4, { r: 0.014 }));
    for (const q of [-1, 1]) p.tube([[cu + q * 0.055, 0.405, cv + 0.04], [cu + q * 0.082, 0.33, cv + 0.045], [cu + q * 0.085, 0.22, cv + 0.05]], 0.021, p.lit('#34427a', 0.4));
    p.box(cu - 0.004, 0.21, cv + 0.069, cu + 0.004, 0.4, cv + 0.074, p.lit(PAL.amber, 0.45)); p.box(cu + 0.018, 0.27, cv + 0.068, cu + 0.05, 0.305, cv + 0.076, p.glow('#ffffff', PAL.cyan)); p.strip(1.6, 0.012, 0.31, 1.78);
    plant(p, 1.2, 0.84, 1.3);
  },
  foodHall(p) {
    mat(p, PAL.teal);
    p.table(1.16, 0.09, 1.78, 0.26, 0.13, PAL.woodLight);
    for (let i = 0; i < 3; i++) { const u = 1.2 + i * 0.2; p.box(u, 0.152, 0.11, u + 0.15, 0.162, 0.24, p.lit([PAL.clay, PAL.teal, PAL.amber][i], 0.45)); p.lathe(u + 0.055, 0.175, [[0.02, 0.162], [0.045, 0.185], [0, 0.18]], p.lit(PAL.cream, 0.4), 9); p.ball(u + 0.055, 0.187, 0.175, 0.03, 0.014, 0.03, p.glow('#e8a24a', '#7a4a18')); p.can(u + 0.12, 0.162, 0.15, 0.014, 0.05, p.lit(COLOURS[i + 5], 0.4)); }
    p.strip(1.18, 0.11, 0.262, 1.76);
    p.box(1.51, 0, 0.79, 1.61, 0.2, 0.89, p.lit(PAL.leaf, 0.6, { r: 0.014 })); p.box(1.53, 0.2, 0.81, 1.59, 0.206, 0.87, p.lit(PAL.ink, 0.9));
  },
  club(p) {
    // One big floor of light across both areas, and the DJ at the wall.
    const C = [PAL.magenta, PAL.cyan, PAL.amber, '#8a5aff'], nu = 11, nv = 6, w = 1.32 / nu, h = 0.78 / nv;
    for (let i = 0; i < nu * nv; i++) { const a = i % nu, b = Math.floor(i / nu), c = C[(a * 3 + b * 5 + a * b) % 4], u = 0.62 + a * w, v = 0.14 + b * h; p.box(u + 0.004, 0.021, v + 0.004, u + w - 0.004, 0.03, v + h - 0.004, { c, glow: blend(c, '#000000', 0.4 + 0.12 * ((a + b) % 3)), r: 0.003, foot: 1 }); }
    p.box(1.64, 0, 0.2, 1.92, 0.19, 0.33, p.lit('#2a1f45', 0.5, { r: 0.012 })); p.box(1.65, 0.05, 0.328, 1.91, 0.13, 0.336, p.glow(PAL.magenta, PAL.magenta)); for (const u of [1.71, 1.85]) { p.lathe(u, 0.265, [[0.045, 0.19], [0.045, 0.202], [0, 0.202]], p.lit(PAL.ink, 0.8), 12); p.can(u, 0.202, 0.265, 0.01, 0.006, p.glow(PAL.cyan, PAL.cyan)); }
    for (const u of [1.56, 0.56]) { p.box(u - 0.04, 0, 0.06, u + 0.04, 0.32, 0.12, p.lit(PAL.ink, 0.75, { r: 0.01 })); for (const y of [0.09, 0.22]) p.ball(u, y, 0.12, 0.028, 0.028, 0.008, p.lit(PAL.steel, 0.5)); }
    // The mirror ball.
    p.can(1.2, 0.62, 0.5, 0.003, 0.14, p.lit(PAL.steel, 0.5), 4); p.ball(1.2, 0.58, 0.5, 0.05, 0.05, 0.05, { c: '#e8f4ff', glow: '#8fb8d8', gloss: 1, foot: 1 });
  },
  library(p) {
    mat(p, '#7a5c8a'); papers(p); p.armchair(1.6, 0.1, 1.8, 0.28, '#8a5a9c');
    p.lathe(1.53, 0.12, [[0.035, 0.01], [0.007, 0.02], [0.007, 0.3]], p.lit(PAL.woodDark, 0.6), 8); p.lathe(1.53, 0.12, [[0.05, 0.28], [0.03, 0.35], [0, 0.35]], { c: '#ffe7bd', glow: '#ffcf8a', foot: 1 }, 10);
    // The cart of books that go back.
    p.box(1.26, 0.03, 0.79, 1.59, 0.045, 0.89, p.lit(PAL.woodLight, 0.55)); for (const u of [1.28, 1.57]) for (const v of [0.81, 0.87]) p.ball(u, 0.015, v, 0.015, 0.015, 0.015, p.lit(PAL.plum, 0.6)); for (let i = 0; i < 11; i++) p.box(1.275 + i * 0.027, 0.045, 0.81, 1.298 + i * 0.027, 0.11 + 0.012 * ((i * 5) % 3), 0.87, p.lit(COLOURS[(i * 5) % 8], 0.5, { r: 0.002 }));
  },
  lectureHall(p) {
    // The screen on the back wall, with today's slide on it.
    p.box(0.052, 0.12, 0.1, 0.066, 0.37, 0.9, p.lit(PAL.woodDark, 0.6)); p.box(0.064, 0.135, 0.12, 0.072, 0.355, 0.88, { c: '#eaf4ff', glow: '#9fc4e0', r: 0.002, foot: 1 });
    p.box(0.071, 0.31, 0.17, 0.075, 0.33, 0.5, p.lit(PAL.plumMid, 0.4)); for (let i = 0; i < 4; i++) p.box(0.071, 0.165, 0.2 + i * 0.07, 0.075, 0.2 + 0.024 * ((i * 3) % 4), 0.24 + i * 0.07, p.lit(COLOURS[i], 0.25)); p.tube([[0.076, 0.17, 0.56], [0.076, 0.22, 0.65], [0.076, 0.2, 0.72], [0.076, 0.29, 0.83]], 0.007, p.lit(PAL.magenta, 0.2));
    // The lectern with its terminal, a step under the speaker.
    p.box(0.09, 0.009, 0.16, 0.44, 0.02, 0.9, p.lit('#7a5c8a', 0.6, { r: 0.004 })); p.box(0.24, 0, 0.7, 0.34, 0.21, 0.84, p.lit(PAL.wood, 0.55, { r: 0.008 })); p.box(0.22, 0.21, 0.68, 0.36, 0.23, 0.86, p.lit(PAL.woodLight, 0.5)); p.box(0.31, 0.23, 0.71, 0.32, 0.32, 0.83, { c: PAL.ink, r: 0.004 }); p.box(0.302, 0.238, 0.718, 0.311, 0.312, 0.822, p.glow(PAL.cyan, PAL.cyan)); p.box(0.336, 0.06, 0.73, 0.344, 0.13, 0.81, p.glow(PAL.cyan, blend(PAL.cyan, '#000000', 0.3)));
    // Notices on the wall.
    p.box(0.16, 0.05, 0.05, 0.42, 0.34, 0.066, p.lit(PAL.woodDark, 0.6)); for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) p.box(0.172 + i * 0.061, 0.065 + r * 0.088, 0.066, 0.222 + i * 0.061, 0.135 + r * 0.088, 0.076, p.glow(PAL.cream, blend(PAL.bulb, '#000000', 0.45))); p.box(0.16, 0.34, 0.05, 0.42, 0.355, 0.09, p.glow(PAL.bulb, PAL.amber));
    // Rows of desks and benches; the last one has a seat left.
    for (const [d, b] of [[0.5, 0.64], [0.9, 1.02], [1.27, 1.39], [1.64, 1.76]]) {
      p.box(d, 0.135, 0.1, d + 0.085, 0.15, 0.62, p.lit(PAL.woodLight, 0.52)); p.box(d + 0.005, 0, 0.1, d + 0.018, 0.135, 0.62, p.lit(PAL.wood, 0.62)); p.box(b, 0.02, 0.1, b + 0.11, 0.08, 0.62, p.lit(PAL.wood, 0.6)); p.box(b + 0.095, 0.05, 0.1, b + 0.115, 0.17, 0.62, p.lit(PAL.woodDark, 0.6));
      for (let i = 0; i < 3; i++) if ((i + Math.round(d * 10)) % 4) p.box(d + 0.02, 0.15, 0.15 + i * 0.17, d + 0.07, 0.156, 0.22 + i * 0.17, p.lit(i % 2 ? PAL.cream : COLOURS[(i + Math.round(d * 10)) % 8], 0.4));
    }
    p.box(1.655, 0.12, 0.42, 1.664, 0.134, 0.62, p.glow(PAL.bulb, PAL.amber)); p.box(1.77, 0.08, 0.46, 1.86, 0.092, 0.62, p.glow(PAL.clay, blend(PAL.clay, '#000000', 0.45)));
  },
  courthouse(p) {
    mat(p, PAL.plumMid); papers(p); p.bench(1.56, 0.1, 1.86, 0.24, '#7a2f3c');
    p.can(1.26, 0, 0.84, 0.045, 0.02, p.lit(PAL.amber, 0.5)); p.can(1.26, 0, 0.84, 0.008, 0.42, p.lit(PAL.amber, 0.5)); p.box(1.264, 0.24, 0.835, 1.36, 0.4, 0.845, p.lit('#3f6f9c', 0.4, { r: 0.003 })); p.box(1.264, 0.3, 0.834, 1.36, 0.34, 0.846, p.lit(PAL.cream, 0.4, { r: 0.002 }));
  },
  laundromat(p) {
    mat(p, '#3f7fa8'); p.bench(1.16, 0.1, 1.62, 0.24, '#3f7fa8'); p.strip(1.18, 0.04, 0.242, 1.6);
    // Soap from a machine, baskets with somebody's wash.
    p.box(1.71, 0, 0.075, 1.87, 0.38, 0.22, p.lit('#d98aa8', 0.5, { r: 0.012 })); p.box(1.725, 0.1, 0.218, 1.855, 0.33, 0.226, p.lit('#2e3340', 0.7)); for (let i = 0; i < 9; i++) p.box(1.735 + (i % 3) * 0.04, 0.115 + Math.floor(i / 3) * 0.07, 0.224, 1.765 + (i % 3) * 0.04, 0.16 + Math.floor(i / 3) * 0.07, 0.232, p.lit(COLOURS[i % 8], 0.4, { r: 0.002 }));
    for (const [u, a, b] of [[1.37, PAL.cream, PAL.clay], [1.55, PAL.tealLight, PAL.amber]] as const) { p.lathe(u, 0.84, [[0.05, 0], [0.066, 0.09], [0.07, 0.092], [0.06, 0.094]], p.lit(PAL.woodLight, 0.55), 12); p.ball(u - 0.015, 0.1, 0.83, 0.045, 0.03, 0.04, p.lit(a, 0.45)); p.ball(u + 0.02, 0.105, 0.85, 0.036, 0.028, 0.036, p.lit(b, 0.45)); }
  },
  shelter(p) {
    mat(p, PAL.amber); cooler(p);
    // Boxes of donated things, blankets on the other side.
    for (const [u, w, h, c] of [[1.5, 0.16, 0.12, '#c08a54'], [1.68, 0.16, 0.14, '#b07a48']] as const) { p.box(u, 0, 0.09, u + w, h, 0.25, p.lit(c, 0.6, { r: 0.006 })); p.box(u + w / 2 - 0.02, 0.04, 0.249, u + w / 2 + 0.02, 0.08, 0.255, p.lit('#b8483a', 0.4)); } p.ball(1.55, 0.13, 0.17, 0.05, 0.035, 0.05, p.lit(PAL.teal, 0.45)); p.ball(1.61, 0.13, 0.17, 0.04, 0.03, 0.05, p.lit('#d98aa8', 0.45)); p.ball(1.76, 0.17, 0.16, 0.035, 0.04, 0.035, p.lit(PAL.amber, 0.45)); p.ball(1.76, 0.22, 0.16, 0.025, 0.025, 0.025, p.lit(PAL.amber, 0.45));
    for (let i = 0; i < 4; i++) p.box(1.21, i * 0.032, 0.79, 1.44, 0.03 + i * 0.032, 0.89, p.lit([PAL.teal, PAL.clay, '#8a5a9c', PAL.amber][i], 0.5, { r: 0.012, hi: 0.3 }));
  },
  soupKitchen(p) {
    mat(p, PAL.clay); cooler(p);
    p.table(1.5, 0.12, 1.86, 0.25, 0.13, PAL.woodLight); for (let i = 0; i < 3; i++) { p.lathe(1.56 + i * 0.12, 0.185, [[0.018, 0.152], [0.036, 0.178], [0.03, 0.176], [0, 0.17]], p.lit(PAL.cream, 0.42), 9); p.lathe(1.56 + i * 0.12, 0.185, [[0.028, 0.174], [0, 0.175]], p.lit('#e8a24a', 0.35), 8); }
    crate(p, 1.2, 0.78, 1.39, 0.9, ['#e8953a', PAL.leafLight]); crate(p, 1.41, 0.78, 1.6, 0.9, [PAL.clay, PAL.leaf]);
  },
};
/** Everything `turned` of a place, drawn from its room cell's corner. */
export function front3(k: Clay, kind: PlaceKind, f: Facing, lit: Lit, glow: Glows, theme: Theme | null = null) {
  const p = new Plan(k, f, lit, glow, theme);
  if (kind !== 'club') pane(p);
  FRONT[kind](p);
}
/** Does this place's own plan take the room cell as well? Then the usual furniture of its kind stays away. */
export const wholeRoom = (kind: PlaceKind) => kind === 'lectureHall';
