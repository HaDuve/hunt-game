// How you get into the back of a courier van and out of it again, and what its driver does meanwhile (owner, Dec 2026: "hacker open
// the van backdoor and should enter sneakily in the back", "first a npc-worker exits through the driver door, and walks away, 1 second
// later the hacker exits through the back door sneakily again"; decision 359). Pure: everything is read off the game clock, so the
// rules (who can see you), the model's doors and both people always agree, and a saved run comes back to the same moment.
import type { Appearance } from './meta';
import type { Onboard } from './sim';
import { VEH, bayOf, type Vehicle } from './traffic';
import { SCALE, type Pos } from './world';

/** Game minutes in a second at normal speed (sim.ts MIN_PER_SEC): the times below are seconds. */
const PER_SEC = 4;
/** The driver getting out: the cab door opens, they are on the street at `down`, and it falls shut behind them. */
export const DRIVER = { open: 0.1, step: 0.3, down: 0.75, shut: 0.95, /** Tiles a second on foot. */ pace: 3.6,
  /** Going back in: they set off once you are inside, and climb in on the far side. */ back: 1.25, in: 2.2,
  /** Gone from the van for this long after bringing you; then they are back at the bay's parcels. */ away: 45 } as const;
/** You, with nobody after you. In: a look round, both doors open, crawl in, pull them shut; the van leaves once the driver is in.
 *  Out: the driver has walked off for a second (`DRIVER.shut` + 1), a gap to peek through, out on all fours, doors shut. */
export const STOW = {
  in: { look: 0.5, open: 0.85, crawl: 0.8, inside: 1.55, shut: 1.9, ms: 2.5 },
  out: { crack: DRIVER.shut + 1, peek: 2.45, open: 2.7, crawl: 2.6, outside: 3.35, close: 3.45, ms: 3.9 },
  /** With hunters after you: no time for any of it. */
  rush: { open: 0.2, from: 0.12, to: 0.7, shut: 0.75, ms: 1 },
} as const;
/** How far behind the back doors you stand (tiles from the van's rear), how far in your hips end up, where they are while you put your
 *  head out, and how far the doors stand open for that. */
const STAND = 1.4, INSIDE = -1.7, PEEK = -1.7, CRACK = 0.3;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const part = (t: number, a: number, b: number) => { const k = clamp((t - a) / Math.max(1e-6, b - a)); return k * k * (3 - 2 * k); };
const mix = (a: Pos, b: Pos, k: number): Pos => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
/** A point of a vehicle in tiles: `a` ahead of its middle, `c` to its right. */
export const onVan = (v: Pick<Vehicle, 'pos' | 'dir'>, a: number, c: number): Pos => { const u = Math.cos(v.dir), w = Math.sin(v.dir); return { x: v.pos.x + u * a - w * c, y: v.pos.y + w * a + u * c }; };

/** Game minutes getting in or out of a van takes. */
export const stowFor = (o: Pick<Onboard, 'phase' | 'quick'>) => PER_SEC * (o.quick ? STOW.rush.ms : STOW[o.phase === 'in' ? 'in' : 'out'].ms);

export type Stow = {
  /** Where you are (tiles), and how much of the van's floor is under you: 0 the street, 1 the load bed. */
  pos: Pos; lift: number;
  /** The clip you play (pose.ts), how far through it you are, and which way you look (radians, tile space). */
  clip: 'stow:in' | 'stow:out' | 'stow:dive' | 'stow:leap'; u: number; yaw: number;
  /** 0 once the dark between the parcels has you. No fading: a body half there would show through the van's side. */
  show: number;
  /** How far the back doors stand open, 0 to 1. */
  doors: number;
  /** In the back with the doors shut (or as good as): nobody sees you. */
  hidden: boolean;
};
/** You and the back doors `t` (game minutes on the clock) into getting in or out of van `v`. Null while it drives. */
export function stowAt(o: Onboard, v: Pick<Vehicle, 'pos' | 'dir'>, tm: number): Stow | null {
  if (o.mode !== 'van' || o.phase === 'drive') return null;
  const t = (tm - o.since) / PER_SEC, rear = -VEH.van.len / 2, stand = onVan(v, rear - STAND, 0), bed = onVan(v, rear - INSIDE, 0), into = v.dir, away = v.dir + Math.PI;
  if (o.phase === 'in') {
    if (o.quick) {
      const R = STOW.rush, k = part(t, R.from, R.to);
      return { pos: mix(k > 0 ? stand : mix(o.from, stand, part(t, 0, R.from)), bed, k), lift: part(t, R.from, R.from + 0.3), clip: 'stow:dive', u: clamp(t / R.ms), yaw: into, show: k < 1 ? 1 : 0, doors: part(t, 0, R.open) * (1 - part(t, R.shut, R.ms)), hidden: false };
    }
    const T = STOW.in, k = part(t, T.crawl, T.inside);
    return { pos: mix(mix(o.from, stand, part(t, 0, 0.3)), bed, k), lift: part(t, T.crawl, T.crawl + 0.4), clip: 'stow:in', u: clamp(t / T.ms), yaw: into + (t < T.look ? Math.sin((t / T.look) * Math.PI * 2) : 0), show: k < 1 ? 1 : 0, doors: part(t, T.look, T.open) * (1 - part(t, T.inside, T.shut)), hidden: t >= T.shut };
  }
  if (o.quick) {
    const R = STOW.rush, k = part(t, R.from, R.to);
    return { pos: mix(mix(bed, stand, k), o.from, part(t, R.to, R.ms)), lift: 1 - part(t, R.from + 0.25, R.to), clip: 'stow:leap', u: clamp(t / R.ms), yaw: away, show: t > R.from ? 1 : 0, doors: part(t, 0, R.open) * (1 - part(t, R.shut, R.ms)), hidden: false };
  }
  // Out on your feet you turn round to shut the doors.
  const T = STOW.out, k = part(t, T.crawl, T.outside);
  return { pos: mix(mix(mix(bed, onVan(v, rear - PEEK, 0), part(t, T.crack, T.crack + 0.25)), stand, k), o.from, part(t, T.close + 0.2, T.ms)), lift: 1 - part(t, T.outside - 0.4, T.outside), clip: 'stow:out', u: clamp(t / T.ms), yaw: t < T.outside ? away : into,
    show: t > T.crack + 0.12 ? 1 : 0, doors: (part(t, T.crack, T.crack + 0.2) * CRACK + part(t, T.peek, T.open) * (1 - CRACK)) * (1 - part(t, T.close, T.ms)), hidden: t < T.crack };
}
/** Shut in the back of a standing van: before it sets off, or before you dare to come out. */
export const stowedAway = (o: Onboard | null | undefined, tm: number): boolean => !!o && o.mode === 'van' && o.phase !== 'drive' && !o.quick && (o.phase === 'in' ? tm - o.since >= STOW.in.shut * PER_SEC : tm - o.since < STOW.out.crack * PER_SEC);

// ---------- the driver ----------
/** Each van has its own driver, so whoever gets out at the other end is the one who got in. */
export const courierApp = (paint: number): Appearance => ({ skin: (paint * 2 + 1) % 6, hair: (paint * 3) % 5, len: 1, beard: paint % 4 === 1, fem: paint % 2 === 0, work: 'courier' });
/** Where a bay's driver works: at the parcels in the bay cell, their back to the street. */
const POST: Pos = { x: 0.27, y: 0.56 };
export const driverPost = (c: Pos): Pos => ({ x: (c.x + POST.x) * SCALE - 0.5, y: (c.y + POST.y) * SCALE - 0.5 });
/** Along the van: the seat, and the cab door's middle. */
const SEAT = 1.15;
export type Crew = {
  pos: Pos; yaw: number; lift: number; alpha: number;
  /** At the parcels, or on the move. */
  works: boolean;
  /** How far the cab door on the driver's side stands open. */
  cab: number;
};
/** Round the front of the van to the sidewalk side, from the ground at the driver's door. */
export const roundFront = (v: Pick<Vehicle, 'pos' | 'dir'>): Pos[] => { const f = VEH.van.len / 2 + 1.2, w = VEH.van.wid / 2; return [onVan(v, f, -w - 0.7), onVan(v, f, w + 0.8)]; };
/** How tall and broad that driver is (a look's seed, as everybody drawn has one). */
export const courierSeed = (a: Appearance) => ((a.skin * 7 + a.hair * 3) % 10) / 10;
/** A way on foot: where you are `far` tiles along it, and which way you walk. */
function along(way: readonly Pos[], far: number): { pos: Pos; yaw: number; done: boolean } {
  for (let i = 1, left = Math.max(0, far); i < way.length; i++) {
    const a = way[i - 1], b = way[i], L = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= L) return { pos: mix(a, b, left / Math.max(1e-6, L)), yaw: Math.atan2(b.y - a.y, b.x - a.x), done: false };
    left -= L;
  }
  const b = way[way.length - 1], a = way[way.length - 2] ?? b;
  return { pos: b, yaw: Math.atan2(b.y - a.y, b.x - a.x), done: true };
}
/** The driver of courier van `v` in district `d` as you see them at `tm`: null when they are at the wheel, or walked off as anybody does (sim.ts). */
export function crewAt(d: number, v: Vehicle, tm: number): Crew | null {
  if (v.kind !== 'van' || v.stopUntil === undefined || (!v.bay && !v.crew)) return null;
  const c = v.bay ? bayOf(d, v.pos) : null, post = c && driverPost(c), works = (): Crew | null => post && { pos: post, yaw: -Math.PI / 2, lift: 0, alpha: 1, works: true, cab: 0 };
  if (!v.crew) return works();
  const t = (tm - v.crew.at) / PER_SEC, D = DRIVER, half = VEH.van.wid / 2;
  if (v.crew.way === 'off') { const w = works(); return w && t > D.away ? { ...w, alpha: part(t, D.away, D.away + 0.6) } : null; }
  if (v.crew.way === 'in') {
    // Still off down the street: they come back along the sidewalk.
    const off = v.crew.away, back = off ? 0.6 : D.back;
    if (t < back) return off ? null : works();
    if (t >= D.in || !post) return null;
    // In through the sliding door on the sidewalk side.
    const door = onVan(v, SEAT, half + 0.6), from = off ? onVan(v, SEAT + 5, half + 1.2) : post, w = along([from, door], part(t, back, D.in - 0.2) * Math.hypot(door.x - from.x, door.y - from.y)), k = part(t, D.in - 0.2, D.in);
    return { pos: mix(w.pos, onVan(v, SEAT, 0.2), k), yaw: w.yaw, lift: k * 0.6, alpha: (1 - k) * (off ? part(t, back, back + 0.4) : 1), works: false, cab: 0 };
  }
  const cab = part(t, D.open, D.step) * (1 - part(t, D.down, D.shut)), ground = onVan(v, SEAT, -half - 0.9);
  if (t < D.down) { const k = part(t, D.step, D.down); return { pos: mix(onVan(v, SEAT, -0.35), ground, k), yaw: v.dir - Math.PI / 2, lift: 1 - part(t, D.step + 0.15, D.down), alpha: t < D.open ? 0 : 1, works: false, cab }; }
  return { pos: ground, yaw: v.dir, lift: 0, alpha: 1, works: false, cab };
}
/** The driver has shut the cab door and walks off as anybody on the street does (sim.ts). */
export const driverOff = (v: Vehicle, tm: number) => v.crew?.way === 'out' && tm - v.crew.at >= DRIVER.shut * PER_SEC;
