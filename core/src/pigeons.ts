// Pigeons (owner request, decision 152): flocks you can see and hear, not just a menu line.
// Every fountain and about one park cell in eight has a flock. Unfed, a flock spends each half hour either perched
// (in its park tree, or on the fountain's rim) or circling overhead, 50/50; at night it roosts. Feed it and it stays on
// the ground, pecking, for `stay` minutes after the crumbs run out. A hunter striding up puts it in the air for a while.
// The sim only records when a flock was fed or scared (SimState.flocks); everything else is a pure read of the clock,
// so every renderer and the sound agree without any per-frame state.
import { CITY, District } from './city';
import { hash, treesAt } from './props';
import { nightK } from './night';
import { Pos, SCALE, cellOf } from './world';
import type { SimState } from './sim';

export const PIGEONS = {
  /** Game minutes a handful of crumbs lasts: then you get up by yourself. */
  feed: 20,
  /** Game minutes a fed flock stays on the ground after the crumbs run out ("a few hours"). */
  stay: 180,
  /** Game minutes a scared flock stays in the air. */
  scared: 20,
  /** Unfed, a flock picks tree or sky again every `window` game minutes. */
  window: 30,
  /** Share of park cells with a flock of their own. */
  parkShare: 0.12,
  /** Birds per flock: min + up to `extra`. */
  min: 4, extra: 3,
};
export type FlockState = 'ground' | 'perch' | 'fly';
export type Flock = { key: string; cell: Pos; fountain: boolean; perch: { x: number; y: number; z: number } };
/** One bird in cell coordinates (x, y on the ground; z up, in tile widths), and whether its wings are moving. */
export type Bird = { x: number; y: number; z: number; flap: boolean; face: number; peck: number };

/** A flock's key: the district and the cell it lives on. */
export const flockKey = (d: number, at: Pos) => { const c = cellOf(at); return `${d}:${c.x},${c.y}`; };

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
/** Standing flocks plus any you fed somewhere else in this district (a park cell without a flock gets one when you feed there). */
export function flocksHere(s: SimState): Flock[] {
  const base = flocksOf(s.d), extra: Flock[] = [];
  const keys = new Set(base.map((f) => f.key));
  const add = (k: string) => {
    if (keys.has(k)) return;
    const [d, xy] = k.split(':'); if (Number(d) !== s.d) return;
    const [x, y] = xy.split(',').map(Number);
    keys.add(k); extra.push(makeFlock(CITY[s.d], s.d, x, y));
  };
  const i = s.runner.idle;
  if (i?.verb === 'pigeons') add(flockKey(s.d, i.at));
  for (const k of Object.keys(s.flocks ?? {})) add(k);
  return extra.length ? [...base, ...extra] : base;
}
/** Where a flock is now. */
export function flockState(s: SimState, f: Flock): FlockState {
  const rec = s.flocks?.[f.key], i = s.runner.idle;
  if (rec?.scared !== undefined && s.t - rec.scared < PIGEONS.scared) return 'fly';
  if (i?.verb === 'pigeons' && flockKey(s.d, i.at) === f.key) return 'ground';
  if (rec?.fed !== undefined && s.t - rec.fed < PIGEONS.stay) return 'ground';
  if (nightK(s.t) > 0.5) return 'perch';
  return windowState(f, Math.floor(s.t / PIGEONS.window));
}
const windowState = (f: Flock, w: number): FlockState => (hash(f.cell.x * 31 + w, f.cell.y, 91) < 0.5 ? 'perch' : 'fly');

/** Each bird of a flock: `t` is game minutes (where it is), `now` real ms (wings and pecks). */
export function birds(s: SimState, f: Flock, now: number): Bird[] {
  const st = flockState(s, f), n = PIGEONS.min + Math.floor(hash(f.cell.x, f.cell.y, 78) * (PIGEONS.extra + 1));
  // Feeding: they gather round your feet rather than the middle of the cell.
  const i = s.runner.idle;
  const feet = i?.verb === 'pigeons' && flockKey(s.d, i.at) === f.key ? { x: (s.runner.pos.x + 0.5) / SCALE, y: (s.runner.pos.y + 0.5) / SCALE } : null;
  const out: Bird[] = [];
  for (let k = 0; k < n; k++) {
    const h = (j: number) => hash(f.cell.x * 7 + k, f.cell.y * 13 + j, 79);
    if (st === 'ground') {
      // Pecking in a loose ring, a little hop now and then.
      const c = feet ?? { x: f.cell.x + 0.5, y: f.cell.y + 0.5 };
      const a = h(1) * Math.PI * 2 + Math.sin(now / 4000 + k) * 0.3, rr = (feet ? 0.18 : 0.12) + h(2) * 0.28;
      const hop = Math.max(0, Math.sin(now / 900 + h(3) * 40)) ** 12 * 0.04;
      out.push({ x: c.x + Math.cos(a) * rr, y: c.y + Math.sin(a) * rr * 0.9, z: hop, flap: hop > 0.02, face: Math.cos(a + Math.PI) < 0 ? -1 : 1, peck: Math.max(0, Math.sin(now / 260 + h(4) * 30)) });
    } else if (st === 'perch') {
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
/** The nearest flock on the ground or perched within `r` cells of a point (cell coordinates), for a soft coo. */
export function nearFlock(s: SimState, c: { x: number; y: number }, r: number): { f: Flock; st: FlockState; d: number } | null {
  let best: { f: Flock; st: FlockState; d: number } | null = null;
  for (const f of flocksHere(s)) {
    const d = Math.hypot(f.cell.x + 0.5 - c.x, f.cell.y + 0.5 - c.y);
    if (d < r && (!best || d < best.d)) best = { f, st: flockState(s, f), d };
  }
  return best;
}
/** Sim hooks: feeding ended (they stay a few hours), or a hunter scared them up. */
export function fedFlock(s: SimState, at: Pos) { const k = flockKey(s.d, at); (s.flocks ??= {})[k] = { ...s.flocks[k], fed: s.t }; }
export function scareFlock(s: SimState, at: Pos) { const k = flockKey(s.d, at); (s.flocks ??= {})[k] = { ...s.flocks[k], scared: s.t, fed: undefined }; }
