// The radar view's framing and labels (radar.ts, hacking audit 6): people stay big, the frame holds you and who is near, and no two
// labels touch, wherever four hunters stand.
import { describe, expect, it } from 'vitest';
import { RADAR_MAX, RADAR_MIN, radarFrame, radarLabels } from '../src/game/radar';

const ROOM = { w: 335, h: 480 }, STREET = 160;
const on = (f: ReturnType<typeof radarFrame>, c: { x: number; y: number }) => ({ x: ((c.x - c.y - (f.cam.x - f.cam.y)) * f.tw) / 2, y: ((c.x + c.y - (f.cam.x + f.cam.y)) * f.tw) / 4 });
const inside = (p: { x: number; y: number }) => Math.abs(p.x) <= ROOM.w / 2 + 1e-6 && Math.abs(p.y) <= ROOM.h / 2 + 1e-6;

describe('the radar view', () => {
  it('frames you and the hunters near you', () => {
    const me = { x: 20, y: 20 }, hs = [{ x: 22, y: 21 }, { x: 19, y: 23 }], f = radarFrame(me, hs, ROOM, STREET);
    for (const c of [me, ...hs]) expect(inside(on(f, c))).toBe(true);
    expect(f.tw).toBeLessThanOrEqual(STREET * RADAR_MAX);
  });
  it('leaves far hunters to the edge arrows instead of shrinking everyone', () => {
    const me = { x: 20, y: 20 }, near = { x: 21, y: 22 }, far = { x: 60, y: 3 }, f = radarFrame(me, [far, near], ROOM, STREET);
    expect(f.tw).toBeGreaterThanOrEqual(STREET * RADAR_MIN);
    expect(inside(on(f, me)) && inside(on(f, near))).toBe(true); expect(inside(on(f, far))).toBe(false);
  });
  it('no label touches another, a ring or the edge, in 500 arrangements of four hunters; you always have yours', () => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const area = { x: 6, y: 60, w: 378, h: 480 }, H = 18;
    for (let n = 0; n < 500; n++) {
      const rings = Array.from({ length: 5 }, (_, i) => ({ x: 195 + (rnd() - 0.5) * (n % 2 ? 330 : 110), y: 300 + (rnd() - 0.5) * (n % 2 ? 400 : 110), r: 20, w: i === 1 ? 0 : i ? 60 + rnd() * 50 : 30 }));
      const at = radarLabels(rings, H, area), boxes = at.flatMap((c, i) => (c ? [{ i, x0: c.x - rings[i].w / 2, x1: c.x + rings[i].w / 2, y0: c.y - H / 2, y1: c.y + H / 2 }] : []));
      expect(at[1]).toBeNull();
      if (n % 2) expect(at[0] || rings.slice(1).some((r) => Math.hypot(r.x - rings[0].x, r.y - rings[0].y) < 90)).toBeTruthy();
      for (const a of boxes) {
        expect(a.x0 >= area.x && a.x1 <= area.x + area.w && a.y0 >= area.y && a.y1 <= area.y + area.h).toBe(true);
        for (const b of boxes) if (b.i < a.i) expect(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1).toBe(false);
        rings.forEach((r, j) => { if (j !== a.i) expect(a.x0 < r.x + r.r && r.x - r.r < a.x1 && a.y0 < r.y + r.r && r.y - r.r < a.y1).toBe(false); });
      }
    }
  });
});
