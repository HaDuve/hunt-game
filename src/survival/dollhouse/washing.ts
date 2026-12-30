// The washing line on a house wall in a yard (washline.ts says where and when): the line itself, always there, and the washing that
// hangs on it at night. Both are drawn from the middle of the wall's foot: x along the wall, y up, z out into the yard.
import { LINES } from '../washline';
import type { Clay, Paint, V3 } from './clay';
import { PAL } from './look';

const L = LINES.span[1] - LINES.span[0];
/** The line at `u` (-0.5 to 0.5 between the brackets): it gives most in the middle. */
const at = (u: number): V3 => [u * L, LINES.high - LINES.sag * (1 - 4 * u * u), LINES.out];
/** Two wooden brackets and the line between them, with a few pegs left on it. */
export function pegLine(k: Clay) {
  for (const s of [-1, 1]) {
    const x = (s * L) / 2, wood: Paint = { c: PAL.woodLight, r: 0.006, hi: 0.3, under: true };
    k.box(x - 0.018, LINES.high - 0.13, 0, x + 0.018, LINES.high + 0.03, 0.02, wood); k.box(x - 0.013, LINES.high - 0.013, 0.01, x + 0.013, LINES.high + 0.013, LINES.out + 0.03, wood);
    k.tube([[x, LINES.high - 0.11, 0.015], [x, LINES.high - 0.01, LINES.out - 0.02]], 0.009, { c: PAL.wood }, 5); k.ball(x, LINES.high, LINES.out, 0.014, 0.014, 0.014, { c: PAL.steelLight }, 7, 5);
  }
  k.tube(Array.from({ length: 9 }, (_, i) => at(i / 8 - 0.5)), 0.0055, { c: PAL.cream, foot: 1 }, 4);
  for (const u of [-0.42, 0.44]) peg(k, u);
}
const peg = (k: Clay, u: number) => { const [x, y, z] = at(u); k.box(x - 0.007, y - 0.016, z - 0.011, x + 0.007, y + 0.014, z + 0.011, { c: PAL.amber, r: 0.003, under: true }); };
/** A shirt in the colour of the call (slot 1), a towel, trousers and a pair of socks. */
export function washing(k: Clay) {
  const cloth = (c: string, o: Partial<Paint> = {}): Paint => ({ c, r: 0.014, hi: 0.3, foot: 0.8, under: true, ...o }), tint = cloth('#ffffff', { slot: 1 });
  const hang = (u: number, draw: () => void, pegs: number[], tilt = 0) => { k.at(at(u), draw, [0.06, 0, tilt]); for (const p of pegs) peg(k, u + p / L); };
  hang(-0.27, () => { k.box(-0.066, -0.2, -0.015, 0.066, -0.004, 0.015, tint); for (const s of [-1, 1]) k.at([s * 0.062, -0.012, 0], () => k.box(-0.024, -0.1, -0.013, 0.024, 0, 0.013, tint), [0, 0, s * 0.42]); k.box(-0.022, -0.022, 0.008, 0.022, 0.0, 0.018, cloth(PAL.plum)); for (const y of [-0.06, -0.1, -0.14]) k.ball(0, y, 0.016, 0.006, 0.006, 0.004, { c: PAL.cream }, 6, 4); }, [-0.05, 0.05], 0.02);
  hang(-0.03, () => { k.box(-0.052, -0.18, -0.01, 0.052, 0, 0.01, cloth(PAL.cream)); for (const y of [-0.155, -0.132]) k.box(-0.053, y, -0.012, 0.053, y + 0.013, 0.012, cloth('#d98aa8', { r: 0.004 })); }, [-0.04, 0.04], -0.03);
  hang(0.19, () => { const c = cloth('#4a6f9c'); k.box(-0.052, -0.055, -0.015, 0.052, 0, 0.015, c); for (const s of [-1, 1]) k.box(s * 0.027 - 0.024, -0.225, -0.014, s * 0.027 + 0.024, -0.03, 0.014, c); k.box(-0.054, -0.016, -0.017, 0.054, -0.002, 0.017, cloth('#35527a', { r: 0.004 })); }, [-0.04, 0.04]);
  for (const u of [0.34, 0.4]) hang(u, () => { k.box(-0.015, -0.075, -0.009, 0.015, 0, 0.009, cloth(PAL.clay)); k.box(-0.015, -0.09, -0.009, 0.036, -0.065, 0.009, cloth(PAL.clay)); k.box(-0.016, -0.014, -0.01, 0.016, 0, 0.01, cloth(PAL.cream, { r: 0.004 })); }, [0]);
}
