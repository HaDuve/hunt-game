// Direct movement (owner, Dec 2026): the stick, the thumb stick and the keyboard move the hero in the direction you push,
// step by step, for as long as you push. No waypoint is queued; letting go stops at once.
import { describe, expect, it } from 'vitest';
import { climbOut, DRIVE, drive, fenceHop, grid, inputLocked, MIN_PER_SEC, newSim, queue, tick } from './sim';
import { glide } from './simCore';
import { HANDS, chasePair } from './padHand';
import { Pos, centre, dist } from './world';

type S = ReturnType<typeof newSim>;
const run = (s: S, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
const calm = (s: S) => { s.hunters = []; };
/** A walkable tile with open ground for `r` fine tiles all round, so nothing gets in the way. */
const openAt = (s: S, r = 8): Pos => {
  const g = grid(s);
  const p = g.FLOOR.find((q) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (!g.walkable({ x: q.x + dx, y: q.y + dy })) return false;
    return true;
  });
  if (!p) throw new Error('no open ground');
  return p;
};
const place = (s: S, p: Pos) => { s.runner.pos = { ...p }; s.runner.path = []; s.runner.progress = 0; s.runner.queue = []; };

describe('direct movement', () => {
  it('walks the way you push for as long as you push, without queueing a walk', () => {
    const s = newSim(3); calm(s);
    const p = openAt(s); place(s, p);
    drive(s, { x: 1, y: 0 });
    run(s, 4);
    expect(s.runner.pos.x - p.x).toBeGreaterThan(3);
    expect(Math.abs(s.runner.pos.y - p.y)).toBeLessThanOrEqual(1);
    expect(s.runner.queue).toEqual([]);
    expect(s.runner.path.length).toBeLessThanOrEqual(1);
  });

  it('keeps to the exact angle you push, not just the eight grid directions', () => {
    const s = newSim(3); calm(s);
    const p = openAt(s); place(s, p);
    const a = (25 * Math.PI) / 180;
    drive(s, { x: Math.cos(a), y: Math.sin(a) });
    run(s, 6);
    const dx = s.runner.pos.x - p.x, dy = s.runner.pos.y - p.y;
    expect(Math.hypot(dx, dy)).toBeGreaterThan(5);
    expect(Math.abs(Math.atan2(dy, dx) - a)).toBeLessThan((7 * Math.PI) / 180);
  });

  it('walks at the same speed straight or diagonal', () => {
    const go = (v: Pos) => { const s = newSim(3); calm(s); const p = openAt(s); place(s, p); drive(s, v); run(s, 5); return dist(s.runner.pos, p); };
    const straight = go({ x: 1, y: 0 }), diag = go({ x: Math.SQRT1_2, y: Math.SQRT1_2 });
    expect(Math.abs(straight - diag) / straight).toBeLessThan(0.15);
  });

  it('a light push walks slower, but never crawls', () => {
    const go = (k: number) => { const s = newSim(3); calm(s); const p = openAt(s); place(s, p); drive(s, { x: k, y: 0 }); run(s, 5); return s.runner.pos.x - p.x; };
    const full = go(1), light = go(0.2);
    expect(light).toBeLessThan(full * 0.8);
    expect(light).toBeGreaterThanOrEqual(full * DRIVE.slowest * 0.8);
  });

  it('letting go stops within one small step', () => {
    const s = newSim(3); calm(s);
    const p = openAt(s); place(s, p);
    drive(s, { x: 1, y: 0 });
    run(s, 3);
    drive(s, null);
    const at = { ...s.runner.pos };
    run(s, 3);
    expect(dist(s.runner.pos, at)).toBeLessThanOrEqual(Math.SQRT2);
    expect(s.runner.path).toEqual([]);
  });

  it('slides along a wall you push into at an angle; pushed straight into the district\'s edge it runs along instead of stopping', () => {
    const s = newSim(3); calm(s);
    const g = grid(s);
    // A wall on the right of a run of open tiles going down.
    const p = g.FLOOR.find((q) => {
      for (let k = -2; k <= 12; k++) {
        if (!g.walkable({ x: q.x, y: q.y + k }) || !g.walkable({ x: q.x - 1, y: q.y + k }) || !g.walkable({ x: q.x - 2, y: q.y + k })) return false;
        if (g.walkable({ x: q.x + 1, y: q.y + k })) return false;
      }
      return true;
    })!;
    expect(p).toBeTruthy();
    place(s, p);
    drive(s, { x: 0.6, y: 0.8 });
    run(s, 4);
    expect(s.runner.pos.y - p.y).toBeGreaterThan(2);
    expect(s.runner.pos.x).toBe(p.x);
    drive(s, { x: 1, y: 0 });
    // One way along, a new tile every time: it never rests and never runs back and forth.
    const been = [{ ...s.runner.pos }];
    for (let i = 0; i < 40; i++) { tick(s, 0.25); if (dist(s.runner.pos, been[been.length - 1]) > 0) been.push({ ...s.runner.pos }); }
    expect(been.length).toBeGreaterThan(8);
    expect(new Set(been.map((q) => `${q.x},${q.y}`)).size).toBe(been.length);
  });

  it('a push into a dead end comes to rest there: never back and forth', () => {
    // Held for a long while in one direction, from many places: nobody is on the same tile more than twice.
    for (const [seed, x, y, deg] of [[4, 12, 86, 185], [4, 144, 75, 296], [2, 14, 41, 195], [6, 13, 27, 205]]) {
      const s = newSim(seed); calm(s); s.ping.next = 1e9;
      place(s, { x, y });
      const a = (deg * Math.PI) / 180, times = new Map<string, number>(); let last = '';
      for (let i = 0; i < 160; i++) {
        drive(s, { x: Math.cos(a), y: Math.sin(a) }); tick(s, 0.1);
        const k = `${s.runner.pos.x},${s.runner.pos.y}`;
        if (k !== last) { times.set(k, (times.get(k) ?? 0) + 1); last = k; }
      }
      expect(Math.max(...times.values()), `seed ${seed} from ${x},${y}`).toBeLessThanOrEqual(2);
    }
  });

  it('a shaking stick between two of the grid\'s directions still draws a straight run', () => {
    const s = newSim(3); calm(s);
    const mid = openAt(s); place(s, { x: mid.x - 7, y: mid.y - 3 });
    s.runOnUntil = 1e9;
    let last: Pos | null = null, turned = 0, n = 0, h0 = 0;
    const dt = MIN_PER_SEC / 60, from = glide(s.runner);
    for (let f = 0; f < 60; f++) {
      const a = ((22.5 + 3 * Math.sin(f * 1.7)) * Math.PI) / 180;
      drive(s, { x: Math.cos(a), y: Math.sin(a) }); tick(s, dt);
      if (f % 6) continue;
      const q = glide(s.runner);
      if (last && dist(q, last) > 0.05) { const h = Math.atan2(q.y - last.y, q.x - last.x) * 180 / Math.PI; if (n++) turned += Math.abs(h - h0); h0 = h; }
      last = q;
    }
    const end = glide(s.runner);
    expect(Math.abs(Math.atan2(end.y - from.y, end.x - from.x) * 180 / Math.PI - 22.5)).toBeLessThan(4);
    // Degrees turned over a second; the stairs of the grid were about 150.
    expect(turned).toBeLessThan(40);
  });

  it('runs a chase as fast with a stick in an ordinary hand as with the mouse, and never stands still', () => {
    let mouse = 0, pad = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const q = chasePair(seed, HANDS.usual);
      expect(q.pad, `seed ${seed}`).toMatchObject({ there: true, still: 0 });
      mouse += q.mouse.minutes; pad += q.pad.minutes;
    }
    expect(mouse / pad).toBeGreaterThan(0.94);
  });

  it('running into a fence hops it; brushing along it does not', () => {
    const s = newSim(3); calm(s);
    const g = grid(s);
    const fc = g.cells('f').find((c) => fenceHop(s, c))!;
    const hop = fenceHop(s, fc)!;
    place(s, hop.at);
    const c = centre(fc), m = dist(c, hop.at);
    drive(s, { x: (c.x - hop.at.x) / m, y: (c.y - hop.at.y) / m });
    for (let i = 0; i < 40 && dist(s.runner.pos, hop.land!) > 1; i++) tick(s, 0.25);
    expect(dist(s.runner.pos, hop.land!)).toBeLessThanOrEqual(1);
    expect(s.runner.oocUntil).toBeGreaterThan(0);
    // Along the fence instead: you slide by it, no hop.
    const s2 = newSim(3); calm(s2);
    place(s2, hop.at);
    const along = Math.abs(c.x - hop.at.x) > Math.abs(c.y - hop.at.y) ? { x: 0.25, y: 1 } : { x: 1, y: 0.25 };
    const sgn = Math.abs(c.x - hop.at.x) > Math.abs(c.y - hop.at.y) ? { x: Math.sign(c.x - hop.at.x), y: 1 } : { x: 1, y: Math.sign(c.y - hop.at.y) };
    drive(s2, { x: along.x * sgn.x, y: along.y * sgn.y });
    run(s2, 3);
    expect(s2.runner.queue).toEqual([]);
    expect(s2.runner.oocUntil).toBe(0);
  });

  it('pushing gets you up and replaces a walk you tapped; a tap while pushing still wins', () => {
    const s = newSim(3); calm(s);
    const p = openAt(s); place(s, p);
    queue(s, { kind: 'walk', to: { x: p.x - 10, y: p.y } });
    // In a dumpster a push only peeks (decision 173); climbing out is its own step.
    s.runner.hiding = true;
    drive(s, { x: 1, y: 0 });
    expect(s.runner.hiding).toBe(true);
    expect(s.runner.peek).toBe(0);
    climbOut(s);
    expect(s.runner.hiding).toBe(false);
    drive(s, null); drive(s, { x: 1, y: 0 });
    expect(s.runner.queue).toEqual([]);
    run(s, 2);
    expect(s.runner.pos.x).toBeGreaterThan(p.x);
    const at = { ...s.runner.pos };
    queue(s, { kind: 'walk', to: { x: at.x - 6, y: at.y } });
    run(s, 8);
    expect(s.runner.pos.x).toBeLessThan(at.x);
  });

  it('does nothing while input is locked', () => {
    const s = newSim(3); calm(s);
    const p = openAt(s); place(s, p);
    s.stay = { npc: null, door: p, house: p, since: s.t };
    s.runner.sleep = { quality: 'couch', since: s.t };
    expect(inputLocked(s)).toBe(true);
    drive(s, { x: 1, y: 0 });
    expect(s.runner.drive ?? null).toBeNull();
  });
});
