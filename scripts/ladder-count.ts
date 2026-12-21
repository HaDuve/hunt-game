// Ladder census: npx vite-node scripts/ladder-count.ts [cities] [seedBase]
// Over many generated cities: ladders per district and per block, how much roof you can get onto from the street, and how
// close ladders stand to each other (decision 178).
import { CITY, EDGE, KINDS, buildCity } from '../src/survival/city';
import { newMeta, planRun } from '../src/survival/meta';
import { roofsOf } from '../src/survival/roofs';

const n = Number(process.argv[2] ?? 300), base = Number(process.argv[3] ?? 1000);
const meta = { ...newMeta(), unlocked: KINDS.map((k) => k.key), runs: 5 };
const seen = new Set<object>();
let districts = 0, ladders = 0, blocks = 0, zeroDist = 0, roofCells = 0, upCells = 0, islands = 0, upIslands = 0, near = 0, minGap = Infinity;
const perBlock = [0, 0, 0, 0];
for (let i = 0; i < n; i++) {
  const setup = planRun(meta, base + i * 7919);
  buildCity(setup.keys, setup.mirror, setup.layout);
  for (const d of CITY) {
    if (seen.has(d.grid)) continue; // one count per distinct layout
    seen.add(d.grid);
    const R = roofsOf(d);
    districts++; ladders += R.ladders.length;
    if (!R.ladders.length) zeroDist++;
    // Blocks with a roof, and their ladder counts.
    const per = new Map<string, number>();
    for (let y = 0; y < R.CH; y++) for (let x = 0; x < R.CW; x++) if (R.h[y * R.CW + x] && d.grid.rows[y][x] === '#')
      per.set(`${Math.floor((x - EDGE) / 4)},${Math.floor((y - EDGE) / 4)}`, 0);
    for (const l of R.ladders) { const k = `${Math.floor((l.cell.x - EDGE) / 4)},${Math.floor((l.cell.y - EDGE) / 4)}`; per.set(k, (per.get(k) ?? 0) + 1); }
    blocks += per.size;
    for (const v of per.values()) perBlock[Math.min(3, v)]++;
    // Reachable from the street: ladder islands, then leaps and cables onward.
    const up = new Uint8Array(R.islands);
    for (const l of R.ladders) up[l.island] = 1;
    for (let ch = true; ch;) {
      ch = false;
      for (const l of R.leaps) if (up[l.ia] !== up[l.ib]) { up[l.ia] = up[l.ib] = 1; ch = true; }
      for (const c of R.cables) if (up[c.island] && c.toIsland >= 0 && !up[c.toIsland]) { up[c.toIsland] = 1; ch = true; }
    }
    islands += R.islands; upIslands += up.reduce((a, b) => a + b, 0);
    for (let k = 0; k < R.h.length; k++) if (R.h[k]) { roofCells++; if (up[R.island[k]]) upCells++; }
    // Spacing: ladder feet within 2 roof cells (16 tiles) of another ladder's foot.
    for (const a of R.ladders) {
      let m = Infinity;
      for (const b of R.ladders) if (b !== a) m = Math.min(m, Math.hypot(a.foot.x - b.foot.x, a.foot.y - b.foot.y));
      if (m < 16) near++;
      minGap = Math.min(minGap, m);
    }
  }
}
const f = (x: number) => x.toFixed(2), pct = (x: number) => `${Math.round(x * 100)}%`;
console.log(`${n} cities, ${districts} distinct district layouts, ${blocks} roofed blocks`);
console.log(`ladders: ${ladders} total · ${f(ladders / districts)} per district · ${f(ladders / blocks)} per block`);
console.log(`blocks with 0/1/2/3 ladders: ${perBlock.map((v) => pct(v / blocks)).join(' / ')}`);
console.log(`districts with no ladder: ${zeroDist}`);
console.log(`roof reachable from the street: ${pct(upCells / roofCells)} of roof cells · ${pct(upIslands / islands)} of islands`);
console.log(`ladders within 2 cells of another: ${pct(near / ladders)} · closest pair ${f(minGap)} tiles`);
