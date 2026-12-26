// The scout drone hack (decision 228): you sit still and a drone looks round for 30 real seconds.
import { describe, expect, it } from 'vitest';
import { JOKER_DEFS, JOKER_FX } from './jokers';
import { MIN_PER_SEC, flyScout, grid, inChase, landScout, newSim, noticeRange, queue, roofs, sees, sendScout, tick, useJoker } from './sim';
import { roofFov } from './roofs';
import { cellOf, dist, type Pos } from './world';

type S = ReturnType<typeof newSim>;
const run = (s: S, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
/** Midday, nobody about, the drone hack on your deck. */
const calm = () => { const s = newSim(18); s.t = Math.ceil(s.t / 1440) * 1440 + 12 * 60; s.npcs = []; s.hunters = []; s.wanted = 0; s.ping.next = 1e9; s.jokers = ['scout']; return s; };
const up = () => { const s = calm(); useJoker(s, 0); return s; };

describe('scout drone', () => {
  it('flies for 30 real seconds, then you get up by yourself', () => {
    expect(JOKER_DEFS.scout.mins! / MIN_PER_SEC).toBe(30);
    const s = up(), at = { ...s.runner.pos };
    expect(s.scout).toBeTruthy();
    expect(s.jokers).toEqual([]);
    run(s, JOKER_DEFS.scout.mins! - 1);
    expect(s.scout).toBeTruthy();
    expect(s.runner.pos).toEqual(at);
    run(s, 2);
    expect(s.scout).toBeNull();
  });

  it('hunters notice you from 20% less far while you sit', () => {
    const s = up(), sat = noticeRange(s);
    landScout(s);
    expect(sat / noticeRange(s)).toBeCloseTo(0.8);
    expect(JOKER_FX.scout.notice).toBe(0.8);
  });

  it('goes where you push it, hovers when you let go, and never leaves the district', () => {
    const s = up(), g = grid(s), from = { ...s.scout!.at };
    flyScout(s, { x: 1, y: 0 }); run(s, 4);
    expect(s.scout!.at.x).toBeGreaterThan(Math.min(from.x + 5, g.W - 2));
    flyScout(s, null); run(s, 12);
    const hover = { ...s.scout!.at }; run(s, 4);
    expect(dist(s.scout!.at, hover)).toBeLessThan(0.1);
    flyScout(s, { x: -5, y: -5 }); run(s, 90);
    expect(s.scout!.at).toEqual({ x: 0, y: 0 });
  });

  it('flies to the spot you send it to and stops there', () => {
    const s = up(), g = grid(s), to: Pos = { x: Math.round(g.W / 2), y: Math.round(g.H / 2) };
    sendScout(s, to); run(s, 100);
    expect(dist(s.scout!.at, to)).toBeLessThan(1.5);
    expect(s.scout!.to).toBeNull();
  });

  it('shows what is round the drone, as from a roof, on top of what you see yourself', () => {
    const s = up(), g = grid(s), own = g.fov(s.runner.pos);
    s.scout!.at = { x: g.W - 8, y: g.H - 8 };
    const air = roofFov(roofs(s), g, s.scout!.at), both = sees(s);
    const all = Array.from({ length: g.W * g.H }, (_, k) => k), airK = all.filter((k) => air.has(k)), ownK = all.filter((k) => own.has(k));
    expect(airK.some((k) => !own.has(k))).toBe(true);
    expect(airK.every((k) => both.has(k))).toBe(true);
    expect(ownK.every((k) => both.has(k))).toBe(true);
  });

  it('will not start with a hunter after you, and the hack stays on your deck', () => {
    const s = calm(), h = newSim(18).hunters[0];
    h.district = s.d; h.mode = 'chase'; s.hunters = [h];
    expect(inChase(s)).toBe(true);
    useJoker(s, 0);
    expect(s.scout).toBeFalsy();
    expect(s.jokers).toEqual(['scout']);
  });

  it('is dropped when a chase starts and when you move', () => {
    const a = up(), h = newSim(18).hunters[0];
    h.district = a.d; h.mode = 'chase'; h.blindUntil = 0; h.pos = { x: a.runner.pos.x + 3, y: a.runner.pos.y }; a.hunters = [h];
    tick(a, 0.25);
    expect(a.scout).toBeNull();
    const b = up();
    queue(b, { kind: 'walk', to: grid(b).FLOOR.find((p) => dist(p, b.runner.pos) > 6 && cellOf(p).x !== cellOf(b.runner.pos).x)! });
    run(b, 1);
    expect(b.scout).toBeNull();
  });
});
