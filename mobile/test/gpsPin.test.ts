// The map waypoint goes exactly where you press (owner feedback, Dec 2026): press pixel → district spot → back to the
// same pixel, for several map sizes and boxes, plus the street tile the walk ends on.
import { describe, expect, it } from 'vitest';
import { CITY } from '../../src/survival/city';
import { pinFromMap, pinOnPlan, spotToCell, spotTile } from '../../src/survival/gpsPin';
import { tileToCell } from '../../src/survival/render';
import { dist } from '../../src/survival/world';
import { mapFit, planRect, planToBox, pressFraction, pressOnPlan, spotAt } from '../src/ui/mapGeom';

// viewBox W×H (the city map is 340×500) shown in boxes of a phone, a tablet and a wide desktop window (letterboxed).
const SIZES: [number, number, number, number][] = [
  [340, 500, 340, 500], [340, 500, 361.5, 531.6], [340, 500, 760, 900], [340, 500, 1280, 700], [300, 440, 412, 605], [420, 620, 980, 1440],
];
const SPOTS = [[0.0005, 0.0005], [0.25, 0.75], [0.5, 0.5], [0.3141, 0.7182], [0.8123, 0.2047], [0.9995, 0.9995]];

describe('map waypoint: exact spot', () => {
  it('a press maps to the exact spot in its district and back to the very same pixel, at every map size', () => {
    for (const [W, H, bw, bh] of SIZES)
      for (const c of CITY)
        for (const [u, v] of SPOTS) {
          const r = planRect(c.id, W, H, bw, bh);
          const px = r.left + u * r.width, py = r.top + v * r.height; // the pixel pressed in the box
          const f = pressOnPlan(px - r.left, py - r.top, r.width, r.height);
          const pin = pinFromMap(c.id, f.x, f.y);
          expect(pin.at.x).toBeCloseTo(u * c.grid.W, 9);
          expect(pin.at.y).toBeCloseTo(v * c.grid.H, 9);
          // The map draws the pin at the pressed pixel: through the plan rectangle and through the SVG's own geometry.
          const back = planToBox(c.id, pinOnPlan(pin).x, pinOnPlan(pin).y, W, H, bw, bh);
          expect(back.x).toBeCloseTo(px, 9); expect(back.y).toBeCloseTo(py, 9);
          const fit = mapFit(W, H, bw, bh), svg = spotAt(c.id, pin.at, W, H);
          expect(fit.ox + svg.x * fit.k).toBeCloseTo(px, 9); expect(fit.oy + svg.y * fit.k).toBeCloseTo(py, 9);
        }
  });

  it('a page scaled by CSS gives the same spot (press and district measured on screen together)', () => {
    const r = planRect(2, 340, 500, 400, 588);
    for (const scale of [0.5, 0.8, 1.25, 2]) {
      const f = pressOnPlan(0.37 * r.width * scale, 0.61 * r.height * scale, r.width * scale, r.height * scale);
      expect(f.x).toBeCloseTo(0.37, 12); expect(f.y).toBeCloseTo(0.61, 12);
    }
  });

  it('on a street the walk ends in the very tile pressed (floor, not round); inside a building, at the nearest street', () => {
    for (const c of CITY) {
      const g = c.grid;
      // A street tile, pressed near its far corner: rounding used to push it a tile right and down.
      const t = g.FLOOR[Math.floor(g.FLOOR.length / 3)];
      const pin = pinFromMap(c.id, (t.x + 0.9) / g.W, (t.y + 0.9) / g.H);
      expect(pin.walk).toEqual(t);
      expect(spotTile(pin.at)).toEqual(t);
      // A building: the spot stays where it was pressed; the walk ends on the nearest walkable tile.
      let b: { x: number; y: number } | null = null;
      for (let y = 0; y < g.H && !b; y += 3) for (let x = 0; x < g.W && !b; x += 3) if (!g.walkable({ x, y })) b = { x, y };
      if (!b) continue;
      const pb = pinFromMap(c.id, (b.x + 0.5) / g.W, (b.y + 0.5) / g.H);
      expect(pb.at).toEqual({ x: b.x + 0.5, y: b.y + 0.5 });
      expect(g.walkable(pb.walk)).toBe(true);
      expect(pb.walk).toEqual(g.nearestWalkablePlain(b));
      for (const f of g.FLOOR) expect(dist(f, b)).toBeGreaterThanOrEqual(dist(pb.walk, b) - 1e-9);
    }
  });

  it('in the street the pin sits on the exact spot: a tile centre lands where the tile is drawn', () => {
    for (const p of [{ x: 0, y: 0 }, { x: 13, y: 7 }, { x: 101, y: 55 }])
      expect(spotToCell({ x: p.x + 0.5, y: p.y + 0.5 })).toEqual(tileToCell(p));
    expect(spotToCell({ x: 16, y: 8 })).toEqual({ x: 2, y: 1 }); // a cell corner is a cell corner
  });

  it('the edges clamp inside the district', () => {
    const g = CITY[0].grid;
    expect(pinFromMap(0, -0.2, 1.4).at).toEqual({ x: 0, y: g.H });
    expect(g.walkable(pinFromMap(0, 1, 1).walk)).toBe(true);
  });
});

describe('map waypoint: the press event', () => {
  const rect = { left: 40, top: 90, width: 120, height: 150 };
  it('web: a DOM click has no locationX; the spot comes from clientX against the on-screen rectangle (not the centre)', () => {
    // A click 30% across and 80% down a district drawn at 2× by the page (CSS zoom): rect on screen is 240×300.
    const e = { nativeEvent: { clientX: 500 + 0.3 * 240, clientY: 200 + 0.8 * 300 }, currentTarget: { getBoundingClientRect: () => ({ left: 500, top: 200, width: 240, height: 300 }) } };
    const f = pressFraction(e, rect, true);
    expect(f.x).toBeCloseTo(0.3, 12); expect(f.y).toBeCloseTo(0.8, 12);
  });
  it('native: locationX/Y inside the district', () => {
    const f = pressFraction({ nativeEvent: { locationX: 0.25 * 120, locationY: 0.6 * 150 } }, rect, false);
    expect(f.x).toBeCloseTo(0.25, 12); expect(f.y).toBeCloseTo(0.6, 12);
  });
  it('a controller press (no event) takes the centre', () => {
    expect(pressFraction(undefined, rect, true)).toEqual({ x: 0.5, y: 0.5 });
  });
});
