// Pathfinding and field-of-view benchmark over every district kind (collision audit): the same seeded queries each run,
// so before/after numbers compare. `npx vite-node scripts/bench-grid.ts`
import { buildCity, CITY, KINDS } from '../src/survival/city';
import { Grid, Pos } from '../src/survival/world';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const PATHS = 400, FOVS = 150, NEAR = 4000, ROUNDS = 5;
const grids: Grid[] = [];
for (let i = 0; i < KINDS.length; i += 3) { buildCity(KINDS.slice(i, i + 3).map((k) => k.key)); grids.push(...CITY.map((c) => c.grid)); }
const t0 = performance.now();
for (const g of grids) new Grid(g.rows);
const build = (performance.now() - t0) / grids.length;
const time = (f: () => void) => { const a = performance.now(); f(); return performance.now() - a; };
const best = { path: Infinity, fov: Infinity, near: Infinity };
let tiles = 0, floor = 0;
for (let round = 0; round < ROUNDS; round++) {
  let path = 0, fov = 0, near = 0;
  grids.forEach((g, gi) => {
    const r = rng(1000 + gi), F = g.FLOOR, at = () => F[Math.floor(r() * F.length)];
    const pairs: [Pos, Pos][] = Array.from({ length: PATHS }, () => [at(), at()]);
    const eyes = Array.from({ length: FOVS }, at);
    const spots = Array.from({ length: NEAR }, () => ({ x: r() * g.W, y: r() * g.H }));
    path += time(() => { for (const [a, b] of pairs) tiles += g.path(a, b).length; });
    fov += time(() => { for (const p of eyes) { (g as unknown as { fovCache: Map<number, unknown> }).fovCache.clear(); g.fov(p); } });
    near += time(() => { for (const p of spots) g.nearestWalkable(p); });
    if (round === 0) floor += F.length;
  });
  best.path = Math.min(best.path, path); best.fov = Math.min(best.fov, fov); best.near = Math.min(best.near, near);
}
const n = grids.length;
console.log(JSON.stringify({
  districts: n, floorTiles: floor, pathTilesWalked: tiles / ROUNDS,
  gridBuildMs: +build.toFixed(2),
  pathUs: +((best.path * 1000) / (n * PATHS)).toFixed(1),
  fovUs: +((best.fov * 1000) / (n * FOVS)).toFixed(1),
  nearestWalkableUs: +((best.near * 1000) / (n * NEAR)).toFixed(2),
}));
