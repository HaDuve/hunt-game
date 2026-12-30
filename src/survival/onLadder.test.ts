import { describe, expect, it } from 'vitest';
import { cancel, drive, grid, huntersHere, newSim, queue, roofOptions, roofs, tick, type SimState } from './sim';
import { HANDS, STOREY_M, allOn, hunterOnIt, youOnIt } from './onLadder';
import { climbTime, storeysAt, type Ladder } from './roofs';
import { runnerLevel } from './render';
import { SCALE, dist, type Pos } from './world';

/** A quiet city with `n` hunters, and a ladder `storeys` high or more. */
function city(seed: number, n: number, storeys = 4, pickLow = false): { s: SimState; l: Ladder; roof: number } {
  const s = newSim(seed), R = roofs(s), l = R.ladders.find((x) => (pickLow ? storeysAt(R, x.top) <= storeys : storeysAt(R, x.top) >= storeys))!;
  s.hunters = huntersHere(s).slice(0, n); s.rivals = []; s.ping.next = 1e9;
  for (const h of s.hunters) { h.pos = { x: 1, y: 1 }; h.path = []; h.mode = 'patrol'; h.blindUntil = 1e9; }
  s.runner.pos = { ...l.foot }; s.runner.path = []; s.runner.z = 0;
  return { s, l, roof: storeysAt(R, l.top) };
}
/** Step on at the foot or the top. */
function on(s: SimState, l: Ladder, verb: 'climb' | 'descend') {
  s.runner.pos = { ...(verb === 'climb' ? l.foot : l.top) }; s.runner.z = verb === 'climb' ? 0 : 1;
  queue(s, { kind: 'spot', ...roofOptions(s, s.runner.pos, 2).find((x) => x.verb === verb && x.dest === l.id)! });
  tick(s, 0.05);
  expect(youOnIt(s)).not.toBeNull();
}
/** The hunter stands at `at` on level `z`, long enough in a chase to grab. */
function stand(s: SimState, i: number, at: Pos, z: 0 | 1) {
  const h = s.hunters[i];
  Object.assign(h, { pos: { ...at }, z, climb: null, via: null, path: [], blindUntil: 0, mode: 'chase', target: { ...at }, tz: z, repathAt: s.t + 99, chaseStart: s.t - 60, chaseUntil: s.t + 99, giveUpAt: s.t + 99 });
}
/** Up or down the ladder with a hunter who turns up at one end once you are `m` metres up; were you caught? */
function caughtFrom(end: 'foot' | 'top', verb: 'climb' | 'descend', m: number): boolean {
  const { s, l } = city(3, 1);
  on(s, l, verb);
  for (let i = 0; i < 2000 && youOnIt(s); i++) {
    const h = youOnIt(s)!.h * STOREY_M;
    if (verb === 'climb' ? h >= m : h <= m) { stand(s, 0, l[end], end === 'top' ? 1 : 0); tick(s, 0.01); return !!s.result; }
    tick(s, 0.02);
  }
  throw new Error('never got there');
}
const push = (l: Ladder, k: 1 | -1): Pos => ({ x: Math.sign(l.top.x - l.foot.x) * k, y: Math.sign(l.top.y - l.foot.y) * k });

describe('on a ladder (decision 336)', () => {
  it('from the street a hunter pulls you down till you are 2.5 m up, whichever way you go', () => {
    for (const v of ['climb', 'descend'] as const) {
      expect(caughtFrom('foot', v, v === 'climb' ? 1.5 : 2.4), v).toBe(true);
      expect(caughtFrom('foot', v, 2.65), v).toBe(false);
    }
  });
  it('from the roof they reach you till you are half a metre down', () => {
    const { roof } = city(3, 1), top = roof * STOREY_M;
    for (const v of ['climb', 'descend'] as const) {
      expect(caughtFrom('top', v, top - 0.4), v).toBe(true);
      expect(caughtFrom('top', v, top - 0.7), v).toBe(false);
    }
  });
  it('on a low house you are in reach from the street till you step on to the roof, and safe up there', () => {
    const { s, l, roof } = city(3, 1, 2, true);
    expect(roof * STOREY_M).toBeLessThan(2.5);
    on(s, l, 'climb');
    while (youOnIt(s) && youOnIt(s)!.over < HANDS.off) tick(s, 0.05);
    stand(s, 0, l.foot, 0);
    for (let i = 0; i < 80; i++) { s.hunters[0].pos = { ...l.foot }; s.hunters[0].path = []; tick(s, 0.05); }
    expect(s.result).toBeFalsy(); expect(s.runner.z).toBe(1);
  });
  it('up and down meet in the middle: caught, both ways round, chase or not', () => {
    for (const verb of ['climb', 'descend'] as const) {
      const { s, l, roof } = city(3, 1), h = s.hunters[0], up = verb === 'descend';
      on(s, l, verb);
      Object.assign(h, { pos: { ...(up ? l.foot : l.top) }, z: up ? 0 : 1, path: [], mode: 'patrol', climb: { from: { ...(up ? l.foot : l.top) }, to: { ...(up ? l.top : l.foot) }, z: up ? 1 : 0, t0: s.t, until: s.t + climbTime(roof, 10) } });
      let gap = 99;
      for (let i = 0; i < 4000 && !s.result; i++) { gap = Math.abs(youOnIt(s)!.h - hunterOnIt(s, h)!.h); tick(s, 0.02); }
      expect(s.result?.kind, verb).toBe('caught'); expect(s.result!.text).toMatch(/ladder/);
      expect(gap).toBeGreaterThan(HANDS.meet - 0.1); expect(gap).toBeLessThan(HANDS.meet + 0.1);
    }
  });

  it('a push, a tap or stop on the ladder never throws you back to where you set off', () => {
    const acts: [string, (s: SimState, l: Ladder) => void, boolean][] = [
      ['push on', (s, l) => drive(s, push(l, 1)), true],
      ['push aside', (s, l) => drive(s, { x: push(l, 1).y, y: push(l, 1).x }), true],
      ['push back', (s, l) => drive(s, push(l, -1)), false],
      ['stop', (s) => cancel(s, 0), false],
      ['tap in the street', (s, l) => queue(s, { kind: 'walk', to: { x: l.foot.x, y: l.foot.y } }), false],
      ['tap on the roof', (s, l) => queue(s, { kind: 'walk', to: { ...l.top } }), true],
    ];
    for (const [name, act, goesOn] of acts) for (const k of [0.3, 0.6, 0.97]) {
      const { s, l } = city(3, 0);
      on(s, l, 'climb');
      const c = s.runner.current!;
      while (1 - c.left / c.of! < k) tick(s, 0.05);
      let was = runnerLevel(s); act(s, l);
      for (let i = 0; i < 1200 && youOnIt(s); i++) {
        const now = runnerLevel(s);
        expect(Math.abs(now.h - was.h), `${name} at ${k}`).toBeLessThan(0.1); expect(dist(now.pos, was.pos), `${name} at ${k}`).toBeLessThan(0.3);
        was = now; tick(s, 0.05);
      }
      expect(s.runner.z ?? 0, `${name} at ${k}`).toBe(goesOn ? 1 : 0);
    }
  });
  it('on a cable you hold on till you land', () => {
    const { s } = city(3, 0), R = roofs(s), c = R.cables[0];
    s.runner.pos = { ...c.from }; s.runner.z = 1;
    queue(s, { kind: 'spot', ...roofOptions(s, c.from, 2).find((o) => o.verb === 'ride' && o.dest === c.id)! });
    tick(s, 0.1); expect(s.runner.current).toBeTruthy();
    drive(s, { x: 1, y: 0 }); drive(s, null); cancel(s, 0); queue(s, { kind: 'walk', to: { ...c.from } });
    for (let i = 0; i < 400 && s.runner.current; i++) tick(s, 0.05);
    expect(dist(s.runner.pos, c.to)).toBeLessThan(3);
  });

  it('hunters go up one after another: in line at the foot, room between them on the rungs', () => {
    const { s, l, roof } = city(3, 4), R = roofs(s), g = grid(s);
    // You wait on the far side of the roof, and nobody can lay hands on you.
    const far = R.grid.FLOOR.filter((p) => R.island[Math.floor(p.y / SCALE) * R.CW + Math.floor(p.x / SCALE)] === l.island).sort((a, b) => dist(b, l.top) - dist(a, l.top))[0];
    s.runner.pos = { ...far }; s.runner.z = 1;
    s.hunters.forEach((h, i) => { stand(s, i, g.nearestWalkable({ x: l.foot.x + [-6, 6, -9, 9][i] * (l.face === 'S' ? 1 : 0), y: l.foot.y + [-6, 6, -9, 9][i] * (l.face === 'S' ? 0 : 1) }), 0); h.target = { ...far }; h.tz = 1; h.repathAt = 0; });
    let waited = 0, together = 0;
    const start = s.t;
    while (s.t < start + 60 * roof && !s.hunters.every((h) => h.z === 1 && !h.climb)) {
      for (const h of s.hunters) { h.reelUntil = s.t + 9; h.chaseUntil = h.giveUpAt = s.t + 99; h.mode = 'chase'; h.blindUntil = 0; }
      tick(s, 0.1);
      const xs = allOn(s, l).map((x) => x.h).sort((a, b) => a - b);
      if (xs.length > 1) together++;
      for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(HANDS.space - 0.15);
      const line = s.hunters.filter((h) => !h.climb && !h.z && !h.path.length && dist(h.pos, l.foot) < 12);
      if (line.length > 1) waited++;
      // Nobody waits under the feet of whoever has just stepped on.
      if (xs.length && xs[0] < 1.5) for (const a of line) expect(dist(a.pos, l.foot)).toBeGreaterThan(2);
      for (const a of line) for (const b of line) if (a !== b) expect(dist(a.pos, b.pos)).toBeGreaterThan(1);
    }
    expect(s.hunters.every((h) => h.z === 1 && !h.climb)).toBe(true);
    expect(waited).toBeGreaterThan(5); expect(together, `${roof} storeys`).toBeGreaterThan(5);
  });
  it('nobody steps on while somebody comes the other way', () => {
    const { s, l, roof } = city(3, 1), h = s.hunters[0];
    Object.assign(h, { pos: { ...l.top }, z: 1, climb: { from: { ...l.top }, to: { ...l.foot }, z: 0, t0: s.t, until: s.t + climbTime(roof, 10) } });
    queue(s, { kind: 'spot', ...roofOptions(s, s.runner.pos, 2).find((x) => x.verb === 'climb' && x.dest === l.id)! });
    while (h.climb) { expect(youOnIt(s)).toBeNull(); tick(s, 0.1); }
    expect(s.toasts.some((x) => /on the ladder/.test(x.text))).toBe(true);
  });
  it('a hunter who sees you climb comes up after you, once there is room', () => {
    const { s, l } = city(3, 1), h = s.hunters[0];
    on(s, l, 'climb');
    while (youOnIt(s)!.h < HANDS.floor + 0.1) tick(s, 0.05);
    stand(s, 0, l.foot, 0); h.suspicion = 100; h.repathAt = 0;
    while (youOnIt(s) && !h.climb) { h.suspicion = 100; tick(s, 0.05); }
    expect(youOnIt(s)).not.toBeNull(); expect(h.climb?.z).toBe(1); expect(s.result).toBeFalsy();
  });
});
