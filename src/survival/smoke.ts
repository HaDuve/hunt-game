// The smoke bomb's cloud (decision 175): pure data and geometry, shared by the rules (sim.ts), the 2D painter
// (render.ts) and the GPU puffs (fx3d.ts). Positions are sim tiles; time is sim minutes.
import { SCALE, type Pos } from './world';

/** A cloud on the street: dropped at `at` in district `d` at sim time `t`. */
export type SmokeCloud = { d: number; at: Pos; t: number; seed: number };

export const SMOKE = {
  /** Radius in tiles (a cell is 8 tiles): about two cells across, room for you and a hunter on your heels. */
  r: 7,
  /** Sim minutes the cloud blocks sight: 4 real seconds at 1× (8 game min per second). */
  minutes: 32,
  /** The burst: the cloud reaches full size this many minutes after the throw (0.25 s at 1×). */
  grow: 2,
  /** Thinning starts `fade` minutes before `minutes` and ends `fade` after; it stops blocking at half density. */
  fade: 6,
  /** Clouds kept at once (the burner phone can throw again); the oldest goes first. */
  max: 3,
  /** Puffs per cloud at full quality; the phone default and the 2D painter use `puffsLow`. */
  puffs: 28,
  puffsLow: 18,
};

const smooth = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** 0..1: how thick the cloud is at sim time `now` (bursts in, holds, thins out). */
export function smokeDensity(c: SmokeCloud, now: number): number {
  const age = now - c.t;
  if (age < 0) return 0;
  return smooth(0, SMOKE.grow, age) * (1 - smooth(SMOKE.minutes - SMOKE.fade, SMOKE.minutes + SMOKE.fade, age));
}
/** 0..1: how far the burst has spread (eased; reaches 1 at `grow`). */
export function smokeSpread(c: SmokeCloud, now: number): number {
  const k = Math.max(0, Math.min(1, (now - c.t) / SMOKE.grow));
  return 0.35 + 0.65 * (1 - (1 - k) * (1 - k) * (1 - k));
}
/** Is the cloud still thick enough to hide anyone in it or behind it? */
export const smokeThick = (c: SmokeCloud, now: number) => now >= c.t && now - c.t < SMOKE.minutes;
/** Has the cloud fully cleared (safe to drop)? */
export const smokeGone = (c: SmokeCloud, now: number) => now - c.t >= SMOKE.minutes + SMOKE.fade;

/** Does the segment a→b pass through (or start or end inside) the disc at `o` of radius `r`? */
export function segmentHitsDisc(a: Pos, b: Pos, o: Pos, r: number): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
  const k = L > 0 ? Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.y - a.y) * dy) / L)) : 0;
  const px = a.x + dx * k - o.x, py = a.y + dy * k - o.y;
  return px * px + py * py <= r * r;
}
/** A thick cloud in district `d` stands between a and b (or either is inside one). */
export function smokeBlocks(clouds: readonly SmokeCloud[] | undefined, d: number, a: Pos, b: Pos, now: number): boolean {
  if (!clouds) return false;
  for (const c of clouds) if (c.d === d && smokeThick(c, now) && segmentHitsDisc(a, b, c.at, SMOKE.r)) return true;
  return false;
}

/** One puff of a cloud's layout, in tiles around the centre: where it sits, how high, how big, how it turns. */
export type Puff = { dx: number; dy: number; h: number; size: number; spin: number; phase: number; tone: number };
function lcg(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** The puffs of a cloud: a dense core, a ring of rolling billows, a few high wisps (same seed, same layout). */
export function smokePuffs(seed: number, n: number): Puff[] {
  const rand = lcg(seed * 2654435761);
  const out: Puff[] = [];
  for (let i = 0; i < n; i++) {
    // Golden-angle spiral so the disc is evenly covered at any n; the outer third rolls low, the core towers.
    const u = (i + 0.5) / n, rr = Math.sqrt(u) * SMOKE.r * 0.82, ang = i * 2.39996 + rand() * 0.5;
    const core = 1 - u;
    out.push({
      dx: Math.cos(ang) * rr, dy: Math.sin(ang) * rr,
      h: 0.15 + core * 0.9 + rand() * 0.35,
      size: SMOKE.r * (0.3 + 0.22 * core + rand() * 0.12),
      spin: (rand() - 0.5) * 0.6, phase: rand() * Math.PI * 2, tone: rand(),
    });
  }
  return out;
}

/** What the renderers need of one cloud: centre and radius in cells, density, spread, age in sim minutes, its seed and slot. */
export type SmokeFx = { x: number; y: number; r: number; k: number; spread: number; age: number; seed: number; slot: number };
/** The clouds to draw in district `d` at sim time `now` (at most SMOKE.max, each with a stable slot). */
export function smokeFx(clouds: readonly SmokeCloud[] | undefined, d: number, now: number): SmokeFx[] {
  const out: SmokeFx[] = [];
  (clouds ?? []).forEach((c, i) => {
    const k = smokeDensity(c, now);
    if (c.d !== d || k <= 0.002) return;
    out.push({ x: (c.at.x + 0.5) / SCALE, y: (c.at.y + 0.5) / SCALE, r: SMOKE.r / SCALE, k, spread: smokeSpread(c, now), age: now - c.t, seed: c.seed, slot: i % SMOKE.max });
  });
  return out;
}
