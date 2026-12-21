// The backdoor's sign on the city map sits on the backdoor itself (owner, Dec 2026), not always in the plan's top-left
// corner; and the "Crowded" eye glyph is gone from the plans, its meaning kept in words on the district card.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());

const W = 340, H = 500;

describe('backdoor sign on the city map', () => {
  it('sits on the exit tile, for every run seed, district and corner it can be in', async () => {
    const { newSim } = await import('../../src/survival/sim');
    const { CITY } = await import('../../src/survival/city');
    const { exitOnPlan, mapCentre, spotAt, planBox } = await import('../src/ui/mapGeom');
    const corners = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const s = newSim(seed), id = s.exit.d, at = s.exit.at, g = CITY[id].grid;
      const sign = exitOnPlan(id, at, W, H), c = mapCentre(id, W, H);
      // Same spot as any other point drawn on the plan (the street draws the exit on its tile's centre).
      const want = spotAt(id, { x: at.x + 0.5, y: at.y + 0.5 }, W, H);
      expect(c.x + sign.x).toBeCloseTo(want.x, 6);
      expect(c.y + sign.y).toBeCloseTo(want.y, 6);
      // Inside the plan, on the side of the plan the exit is on.
      const b = planBox(id, W, H);
      expect(Math.abs(sign.x)).toBeLessThan(b.w / 2);
      expect(Math.abs(sign.y)).toBeLessThan(b.h / 2);
      const right = at.x > g.W / 2, down = at.y > g.H / 2;
      expect(sign.x > 0).toBe(right);
      expect(sign.y > 0).toBe(down);
      corners.add(`${right ? 'R' : 'L'}${down ? 'B' : 'T'}`);
    }
    // Not stuck in the top left any more: the runs above put the backdoor in every corner.
    expect([...corners].sort()).toEqual(['LB', 'LT', 'RB', 'RT']);
  });

  it('scales with the map: the same fraction of the plan on a small and a large map', async () => {
    const { CITY } = await import('../../src/survival/city');
    const { exitOnPlan, planBox } = await import('../src/ui/mapGeom');
    for (const d of CITY) {
      const g = d.grid, at = g.nearestWalkable({ x: g.W - 10, y: g.H - 10 });
      for (const [w, h] of [[340, 500], [680, 1000], [200, 300]]) {
        const p = exitOnPlan(d.id, at, w, h), b = planBox(d.id, w, h);
        expect(p.x / b.w + 0.5).toBeCloseTo((at.x + 0.5) / g.W, 6);
        expect(p.y / b.h + 0.5).toBeCloseTo((at.y + 0.5) / g.H, 6);
      }
    }
  });

  it('the in-run map draws the sign at exitOnPlan, not at a fixed corner', () => {
    const src = readFileSync(join(__dirname, '../src/ui/Overlays.tsx'), 'utf8');
    const line = src.split('\n').find((l) => l.includes('e="door"') && l.includes('c.exit'))!;
    expect(line).toContain('exitOnPlan(c.id, c.exit, W, H)');
    expect(line).not.toMatch(/-planBox\(c\.id, W, H\)\.w \/ 2/);
  });
});

describe('district tags', () => {
  it('no eye glyph on the map plans; "Crowded" is said in words on the district card', async () => {
    const src = readFileSync(join(__dirname, '../src/ui/CityPlan.tsx'), 'utf8');
    const set = src.match(/const MAP_TAGS = new Set\(\[([^\]]*)\]\)/)![1];
    expect(set).not.toContain("'eye'");
    const { CITY, districtTags } = await import('../../src/survival/city');
    const { districtCard } = await import('../src/ui/MapHotspots');
    for (const d of CITY) {
      const card = districtCard(d.id, {}), rows = typeof card === 'string' ? [] : card.rows ?? [];
      for (const t of districtTags(d)) expect(rows, `${d.name}: ${t.label}`).toContainEqual([t.icon, t.label]);
    }
  });
});
