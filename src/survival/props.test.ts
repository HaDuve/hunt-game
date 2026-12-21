import { beforeAll, describe, expect, it } from 'vitest';
import { CITY, KINDS, buildCity } from './city';
import { SCALE } from './world';
import { setLayerFactory, staticScene } from './render';
import { newSim, spotsNear, defaultSetup, hopFrom } from './sim';
import { centre } from './world';
import { GATE_POLE, gatePole } from './props';

// What you see is what you get (owner, Dec 2026): read the boxes the 3D scene really draws for every district kind and
// hold the walkable grid to them, both ways: nothing drawn at ground level can be walked through, and nothing you can't
// see blocks your way.
const blank = new Proxy({}, { get: (_t, k) => (k === 'getTransform' ? () => ({ a: 1 }) : k === 'measureText' ? () => ({ width: 0 }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => undefined), set: () => true });
beforeAll(() => setLayerFactory(() => ({ width: 0, height: 0, getContext: () => blank as unknown as CanvasRenderingContext2D })));

type Thing = { x0: number; y0: number; x1: number; y1: number; ground: boolean };
/** Everything a district draws, in cell units; `ground` for what stands on the ground and is tall enough to bump into. */
function drawn(d: (typeof CITY)[number]): Thing[] {
  const sc = staticScene(d), out: Thing[] = [];
  for (const b of sc.boxes) out.push({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, ground: b.b < 0.3 && b.h >= 0.1 });
  for (const b of sc.balls) out.push({ x0: b.x - b.rx, y0: b.y - b.rx, x1: b.x + b.rx, y1: b.y + b.rx, ground: b.z - b.ry < 0.1 && b.rx >= 0.03 });
  for (const t of sc.trees) out.push({ x0: t.x - 0.02, y0: t.y - 0.02, x1: t.x + 0.02, y1: t.y + 0.02, ground: true });
  // The road-out signs are drawn flat over the scene (render.ts gateSign), so their poles are listed here.
  for (let y = 0; y < d.grid.CH; y++) for (let x = 0; x < d.grid.CW; x++) { const p = gatePole(d.grid.rows, x, y); if (p) out.push({ x0: x + p[0] - GATE_POLE.r, y0: y + p[1] - GATE_POLE.r, x1: x + p[0] + GATE_POLE.r, y1: y + p[1] + GATE_POLE.r, ground: true }); }
  for (const l of sc.lamps) out.push({ x0: l.x - 0.035, y0: l.y - 0.035, x1: l.x + 0.035, y1: l.y + 0.035, ground: true });
  return out;
}
const eachDistrict = (f: (d: (typeof CITY)[number]) => void) => {
  for (let i = 0; i < KINDS.length; i += 3) { buildCity(KINDS.slice(i, i + 3).map((k) => k.key)); setLayerFactory(() => ({ width: 0, height: 0, getContext: () => blank as unknown as CanvasRenderingContext2D })); CITY.forEach(f); }
};
const tally = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);

describe('collision boxes match what is drawn', () => {
  it('nothing drawn at ground level can be walked through', () => {
    const missing = new Map<string, number>();
    eachDistrict((d) => {
      const g = d.grid;
      for (const t of drawn(d)) {
        if (!t.ground) continue;
        const kind = g.rows[Math.floor((t.y0 + t.y1) / 2)][Math.floor((t.x0 + t.x1) / 2)];
        // The tile under its middle, and every tile whose middle it covers.
        const tiles = [{ x: Math.floor(((t.x0 + t.x1) / 2) * SCALE), y: Math.floor(((t.y0 + t.y1) / 2) * SCALE) }];
        for (let y = Math.ceil(t.y0 * SCALE - 0.5); y <= Math.floor(t.y1 * SCALE - 0.5); y++)
          for (let x = Math.ceil(t.x0 * SCALE - 0.5); x <= Math.floor(t.x1 * SCALE - 0.5); x++) tiles.push({ x, y });
        if (tiles.some((p) => g.inBounds(p) && g.walkable(p))) tally(missing, kind);
      }
    });
    expect(Object.fromEntries(missing)).toEqual({});
  });

  it('nothing you cannot see blocks the way', () => {
    const invisible = new Map<string, number>();
    eachDistrict((d) => {
      const g = d.grid, things = drawn(d), m = 0.5 / SCALE;
      // Bucket the drawn things per cell so the check stays quick.
      const per = new Map<number, Thing[]>();
      for (const t of things) for (let cy = Math.floor(t.y0 - m); cy <= Math.floor(t.y1 + m); cy++) for (let cx = Math.floor(t.x0 - m); cx <= Math.floor(t.x1 + m); cx++) {
        const k = cy * g.CW + cx; (per.get(k) ?? per.set(k, []).get(k)!).push(t);
      }
      for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) {
        if (g.walkable({ x, y })) continue;
        const cx = Math.floor(x / SCALE), cy = Math.floor(y / SCALE), c = g.rows[cy][cx];
        if (c === '#') continue; // a building fills its cell
        const x0 = x / SCALE, y0 = y / SCALE, x1 = (x + 1) / SCALE, y1 = (y + 1) / SCALE;
        const seen = (per.get(cy * g.CW + cx) ?? []).some((t) => t.x0 - m < x1 && t.x1 + m > x0 && t.y0 - m < y1 && t.y1 + m > y0);
        if (!seen) tally(invisible, c);
      }
    });
    expect(Object.fromEntries(invisible)).toEqual({});
  });

  it('streets and patrol points people are put down on are tiles they can stand on', () => {
    eachDistrict((d) => { for (const p of [...d.streets, ...d.patrol]) expect(d.grid.walkable(p), `${d.key} ${p.x},${p.y}`).toBe(true); });
  });

  it('every place you can use stays in reach: its spot is on a tile you can stand on', () => {
    const s = newSim(1, defaultSetup());
    for (const d of CITY) {
      s.d = d.id;
      const g = d.grid;
      for (let cy = 0; cy < g.CH; cy++) for (let cx = 0; cx < g.CW; cx++) {
        const p = { x: cx * SCALE + SCALE / 2, y: cy * SCALE + SCALE / 2 };
        for (const o of spotsNear(s, p)) if (o.spot !== 'clue' && o.spot !== 'exit') expect(g.walkable(o.at), `${d.name} ${g.rows[cy][cx]} at ${cx},${cy}: ${o.spot}`).toBe(true);
      }
    }
  });

  it('a fence blocks sight and the way only along its run: beside it you see and are seen; every hop goes over it', () => {
    let hops = 0, beside = 0;
    eachDistrict((d) => {
      const g = d.grid;
      for (const fc of g.cells('f')) {
        const c = centre(fc);
        for (const dir of [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: 0 }]) {
          const h = hopFrom(g, fc, { x: c.x - dir.x * 8, y: c.y - dir.y * 8 });
          if (!h) continue;
          hops++;
          // Over the run: it is between where you jump and where you land, so you can't see across it either.
          expect(g.lineOfSight(h.at, h.land), `${d.key} fence ${fc.x},${fc.y}`).toBe(false);
        }
        // A tile inside the fence's cell, off its run, sees and is seen from three tiles further along on its side.
        for (let y = fc.y * SCALE; y < fc.y * SCALE + SCALE; y++) for (let x = fc.x * SCALE; x < fc.x * SCALE + SCALE; x++) {
          const p = { x, y }, q = { x: x + 3, y };
          if (!g.walkable(p) || !g.walkable(q) || !g.path(p, q).length || g.path(p, q).length > 3) continue;
          beside++;
          expect(g.lineOfSight(p, q) && g.lineOfSight(q, p), `${d.key} ${x},${y}`).toBe(true);
        }
      }
    });
    expect(hops).toBeGreaterThan(50);
    expect(beside).toBeGreaterThan(500);
  });
});
