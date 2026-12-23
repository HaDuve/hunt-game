// Pigeons (owner request, decision 152): flocks you can see and hear, not just a menu line.
// Every fountain and about one park cell in eight has a flock. It spends each half hour either perched (in its park
// tree, or on the fountain's rim) or circling overhead, 50/50; at night it roosts. Scenery only since decision 209 took
// feeding out: everything is a pure read of the clock,
// so every renderer and the sound agree without any per-frame state.
import { CITY, District } from './city';
import { hash, treesAt } from './props';
import { nightK } from './night';
import { Pos } from './world';
import type { SimState } from './sim';

export const PIGEONS = {
  /** A flock picks tree or sky again every `window` game minutes. */
  window: 30,
  /** Share of park cells with a flock of their own. */
  parkShare: 0.12,
  /** Birds per flock: min + up to `extra`. */
  min: 4, extra: 3,
};
export type FlockState = 'perch' | 'fly';
export type Flock = { key: string; cell: Pos; fountain: boolean; perch: { x: number; y: number; z: number } };
/** One bird in cell coordinates (x, y on the ground; z up, in tile widths), and whether its wings are moving. */
export type Bird = { x: number; y: number; z: number; flap: boolean; face: number; peck: number };

const sites = new Map<number, Flock[]>();
function makeFlock(d: District, id: number, x: number, y: number): Flock {
  const fountain = d.grid.rows[y][x] === 'F';
  const tr = fountain ? null : treesAt(x, y)[0];
  // A perch: the tree's crown, or the fountain's rim.
  const perch = tr ? { x: x + tr.u, y: y + tr.w, z: 0.55 } : { x: x + 0.5, y: y + 0.5, z: 0.08 };
  return { key: `${id}:${x},${y}`, cell: { x, y }, fountain, perch };
}
/** The district's standing flocks (built once per district). */
export function flocksOf(id: number): Flock[] {
  let out = sites.get(id);
  if (out) return out;
  const d = CITY[id], rows = d.grid.rows;
  out = [];
  for (let y = 0; y < rows.length; y++)
    for (let x = 0; x < rows[y].length; x++) {
      const c = rows[y][x];
      if (c === 'F' || (c === 'P' && treesAt(x, y).length && hash(x, y, 77) < PIGEONS.parkShare)) out.push(makeFlock(d, id, x, y));
    }
  sites.set(id, out);
  return out;
}
/** The flocks of the district you're in. */
export const flocksHere = (s: SimState): Flock[] => flocksOf(s.d);
/** Where a flock is now. */
export function flockState(s: SimState, f: Flock): FlockState {
  if (nightK(s.t) > 0.5) return 'perch';
  return windowState(f, Math.floor(s.t / PIGEONS.window));
}
const windowState = (f: Flock, w: number): FlockState => (hash(f.cell.x * 31 + w, f.cell.y, 91) < 0.5 ? 'perch' : 'fly');

/** Each bird of a flock: `t` is game minutes (where it is), `now` real ms (wings and pecks). */
export function birds(s: SimState, f: Flock, now: number): Bird[] {
  const st = flockState(s, f), n = PIGEONS.min + Math.floor(hash(f.cell.x, f.cell.y, 78) * (PIGEONS.extra + 1));
  const out: Bird[] = [];
  for (let k = 0; k < n; k++) {
    const h = (j: number) => hash(f.cell.x * 7 + k, f.cell.y * 13 + j, 79);
    if (st === 'perch') {
      const p = f.perch, a = h(1) * Math.PI * 2;
      const rr = f.fountain ? 0.33 : 0.06 + h(2) * 0.14;
      out.push({ x: (f.fountain ? f.cell.x + 0.5 : p.x) + Math.cos(a) * rr, y: (f.fountain ? f.cell.y + 0.5 : p.y) + Math.sin(a) * rr, z: p.z + (f.fountain ? 0 : h(3) * 0.12), flap: false, face: h(5) < 0.5 ? -1 : 1, peck: f.fountain ? Math.max(0, Math.sin(now / 700 + k)) * 0.5 : 0 });
    } else {
      // Circling the spot together, each a little out of line.
      const sp = 0.0011 * (0.9 + h(6) * 0.2), a = now * sp + (k / n) * Math.PI * 2 * 0.35 + h(1) * 0.4;
      const rr = 1.1 + h(2) * 0.5;
      out.push({ x: f.cell.x + 0.5 + Math.cos(a) * rr, y: f.cell.y + 0.5 + Math.sin(a) * rr, z: 1.1 + h(3) * 0.5 + Math.sin(now / 700 + k) * 0.08, flap: Math.sin(now / 1500 + k * 2) > -0.4, face: -Math.sin(a) + Math.cos(a) > 0 ? 1 : -1, peck: 0 });
    }
  }
  return out;
}
/** The nearest flock perched within `r` cells of a point (cell coordinates), for a soft coo. */
export function nearFlock(s: SimState, c: { x: number; y: number }, r: number): { f: Flock; st: FlockState; d: number } | null {
  let best: { f: Flock; st: FlockState; d: number } | null = null;
  for (const f of flocksHere(s)) {
    const d = Math.hypot(f.cell.x + 0.5 - c.x, f.cell.y + 0.5 - c.y);
    if (d < r && (!best || d < best.d)) best = { f, st: flockState(s, f), d };
  }
  return best;
}
