// Roofs (decision 174): the layout rules, and the sim rules that ride on them.
import { describe, expect, it } from 'vitest';
import { CITY, EDGE, KINDS, STARTER, buildCity } from './city';
import { RUNG } from './ladder';
import { CABLE_HANG, CABLE_MAST, LADDER_GAP, ROOF, SMALL, climbAt, climbTime, cableAt, islandAt, roofsOf, storeysAt } from './roofs';
import { DRONE, GRAB_HEIGHT, REACH, eyesOn, inGrabReach, newSim, onRoof, queue, roofHeat, roofOptions, roofs, tick, grid, huntersHere, MIN_PER_SEC, spotsNear, type SimState } from './sim';
import { type Grid, type Pos, SCALE, dist } from './world';

const run = (s: SimState, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
const calm = (s: SimState) => { s.hunters = []; };
/** Put the runner at the foot of a ladder and run the climb. */
const climbUp = (s: SimState) => {
  const R = roofs(s), l = R.ladders[0];
  s.runner.pos = { ...l.foot }; s.runner.path = []; s.runner.z = 0;
  const o = roofOptions(s, s.runner.pos, 2).find((x) => x.verb === 'climb')!;
  queue(s, { kind: 'spot', ...o });
  run(s, climbTime(storeysAt(R, l.top)) + 2);
  return l;
};

describe('roof layout (decision 174)', () => {
  it('gives each block 0 to 3 ladders, not every block one, every ladder from a street tile to a roof tile', () => {
    for (const d of CITY) {
      const R = roofsOf(d), g = d.grid, per = new Map<string, number>();
      for (const l of R.ladders) {
        const k = `${Math.floor((l.cell.x - EDGE) / 4)},${Math.floor((l.cell.y - EDGE) / 4)}`;
        per.set(k, (per.get(k) ?? 0) + 1);
        expect(g.walkable(l.foot), `${d.key} ladder foot`).toBe(true);
        expect(R.grid.walkable(l.top), `${d.key} ladder top`).toBe(true);
        expect(islandAt(R, l.top)).toBe(l.island);
      }
      expect(Math.max(...per.values())).toBeLessThanOrEqual(3);
      expect(R.ladders.length).toBeGreaterThan(5);
    }
  });

  it('keeps ladders sparse and spread out (decision 181): under one a block, feet apart, yet most roofs reachable', () => {
    let ladders = 0, blocks = 0, close = 0, cells = 0, reach = 0;
    for (const d of CITY) {
      const R = roofsOf(d), seen = new Set<string>();
      for (let y = 0; y < R.CH; y++) for (let x = 0; x < R.CW; x++) if (R.h[y * R.CW + x] && d.grid.rows[y][x] === '#')
        seen.add(`${Math.floor((x - EDGE) / 4)},${Math.floor((y - EDGE) / 4)}`);
      blocks += seen.size; ladders += R.ladders.length;
      expect(R.ladders.length, `${d.key} still has ladders`).toBeGreaterThan(5);
      for (const a of R.ladders) if (R.ladders.some((b) => b !== a && dist(a.foot, b.foot) < LADDER_GAP)) close++;
      // Up by a ladder, then on by cables.
      const up = new Uint8Array(R.islands);
      for (const l of R.ladders) up[l.island] = 1;
      for (let ch = true; ch;) {
        ch = false;
        for (const c of R.cables) if (up[c.island] && c.toIsland >= 0 && !up[c.toIsland]) { up[c.toIsland] = 1; ch = true; }
      }
      for (let k = 0; k < R.h.length; k++) if (R.h[k]) { cells++; if (up[R.island[k]]) reach++; }
    }
    expect(ladders / blocks).toBeLessThan(1.05); // was 1.32 before decision 181
    // Since a step in height ends a roof (decision 330), more roofs need a ladder of their own: 23% stand nearer than that (19% before the clothes shops of decision 331 changed a few houses), none nearer than half; 46% stood within 2 cells of another before 181.
    expect(close / ladders).toBeLessThan(0.25);
    for (const d of CITY) for (const a of roofsOf(d).ladders) for (const b of roofsOf(d).ladders) if (a.id < b.id) expect(dist(a.foot, b.foot)).toBeGreaterThanOrEqual(LADDER_GAP / 2);
    // Without leaps between roofs (decision 209) a roof needs its own ladder or a cable: 97% of the area before, 70% then, 63% without ladders on small buildings (decision 211), 31% since a step in height ends a roof (decision 330).
    expect(reach / cells).toBeGreaterThan(0.3);
  });

  it('puts no ladder on a small building (decision 211)', () => {
    for (const d of CITY) {
      const R = roofsOf(d);
      for (const l of R.ladders) {
        const st = R.h[l.cell.y * R.CW + l.cell.x], cells = R.island.filter((i) => i === l.island).length;
        expect(st, `${d.key} ladder ${l.id}`).toBeGreaterThanOrEqual(cells === 1 ? SMALL.lone : SMALL.storeys);
      }
    }
  });

  it('never strands you: every island a ladder, leap or cable reaches has a way back down', () => {
    for (const d of CITY) {
      const R = roofsOf(d);
      for (const l of R.ladders) expect(R.down[l.island], d.key).toBe(1);
      for (const c of R.cables) { expect(R.down[c.island], d.key).toBe(1); if (c.toIsland >= 0) expect(R.down[c.toIsland], d.key).toBe(1); }
    }
  });

  it('never strands you on any tile of any district, whichever roads lead out of it (owner, Dec 2026)', () => {
    /** Which connected piece each tile belongs to. */
    const pieces = (g: Grid) => {
      const of = new Int32Array(g.W * g.H).fill(-1), size: number[] = [];
      for (const p of g.FLOOR) {
        if (of[p.y * g.W + p.x] >= 0) continue;
        const n = size.length, todo = [p]; of[p.y * g.W + p.x] = n; size.push(0);
        for (let q = todo.pop(); q; q = todo.pop()) {
          size[n]++;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = { x: q.x + dx, y: q.y + dy }; if (g.walkable(t) && of[t.y * g.W + t.x] < 0) { of[t.y * g.W + t.x] = n; todo.push(t); } }
        }
      }
      return { at: (p: Pos) => of[p.y * g.W + p.x], main: size.indexOf(Math.max(...size)) };
    };
    const sides = [{ x: 1, y: 0 }, { x: 2, y: 1 }, { x: 1, y: 2 }, { x: 0, y: 1 }];
    for (const kind of KINDS) for (let roads = 1; roads < 16; roads++) {
      const next = sides.filter((_, i) => (roads >> i) & 1);
      buildCity([kind.key, ...next.map(() => STARTER[0])], false, { cells: [{ x: 1, y: 1 }, ...next], links: next.map((_, i) => [0, i + 1]) });
      const d = CITY[0], R = roofsOf(d), up = pieces(R.grid), street = pieces(d.grid), name = `${kind.key} ${Object.keys(d.gates).join('')}`;
      const ways = new Set(R.ladders.map((l) => up.at(l.top)));
      const down = (p: Pos) => ways.has(up.at(p)), out = (p: Pos) => street.at(d.grid.nearestWalkable(p)) === street.main;
      expect(R.grid.FLOOR.filter((p) => R.down[islandAt(R, p)] && !down(p)), name).toEqual([]);
      expect(R.ladders.filter((l) => !out(l.foot)), name).toEqual([]);
      expect(R.cables.filter((c) => !down(c.from) || !(c.toIsland < 0 ? out(c.to) : down(c.to))), name).toEqual([]);
      expect(R.dens.filter((n) => !down(n.at)), name).toEqual([]);
    }
    buildCity(STARTER);
  }, 60000);

  it('runs every cable downhill by whole storeys, sagging but never flat or uphill, and lands it somewhere walkable', () => {
    let street = 0;
    for (const d of CITY) {
      const R = roofsOf(d);
      for (const c of R.cables) {
        expect(c.fromH - c.toH, `${d.key} cable ${c.id}`).toBeGreaterThanOrEqual(1);
        expect(dist(c.from, c.to)).toBeGreaterThanOrEqual(16);
        let last = Infinity;
        for (let k = 0; k <= 20; k++) { const p = cableAt(c, k / 20); expect(p.h).toBeLessThan(last); last = p.h; }
        expect(cableAt(c, 0).h).toBeCloseTo(c.fromH + CABLE_MAST);
        expect(cableAt(c, 1).h - CABLE_HANG).toBeGreaterThanOrEqual(c.toH);
        if (c.toIsland < 0) { street++; expect(d.grid.walkable(d.grid.nearestWalkable(c.to))).toBe(true); }
        else expect(R.grid.walkable(c.to)).toBe(true);
      }
    }
    expect(street).toBeGreaterThan(0);
  });

  it('lets nobody walk between roofs of different heights, and everybody between roofs of the same one (decision 330)', () => {
    let walls = 0, joined = 0;
    for (const d of CITY) {
      const R = roofsOf(d), g = R.grid;
      for (let y = 1; y < g.H - 1; y++) for (let x = 0; x < g.W - 1; x++) for (const n of [{ x: x + 1, y }, { x, y: y + 1 }, { x: x + 1, y: y + 1 }, { x: x + 1, y: y - 1 }])
        if (g.walkable({ x, y }) && g.walkable(n) && g.walkable({ x: n.x, y }) && g.walkable({ x, y: n.y })) expect(storeysAt(R, n), `${d.key} ${x},${y}`).toBe(storeysAt(R, { x, y }));
      for (let y = 0; y < R.CH; y++) for (let x = 0; x < R.CW - 1; x++) {
        const a = { x: x * SCALE + 4, y: y * SCALE + 5 }, b = { x: a.x + SCALE, y: a.y }, ha = storeysAt(R, a), hb = storeysAt(R, b);
        if (!ha || !hb) continue;
        if (ha === hb) { joined++; expect(g.path(a, b).length, `${d.key} ${x},${y}`).toBeGreaterThan(0); expect(islandAt(R, a)).toBe(islandAt(R, b)); }
        else { walls++; expect(g.path(a, b), `${d.key} ${x},${y}`).toEqual([]); expect(islandAt(R, a)).not.toBe(islandAt(R, b)); }
      }
    }
    expect(walls).toBeGreaterThan(50); expect(joined).toBeGreaterThan(50);
  });

  it('puts one den on a roof with room for it, out of the way, and you can walk there from the ladder (decision 330)', () => {
    for (const d of CITY) {
      const R = roofsOf(d);
      expect(R.dens.length, d.key).toBeGreaterThan(3);
      expect(new Set(R.dens.map((n) => n.island)).size).toBe(R.dens.length);
      for (const n of R.dens) {
        const l = R.ladders.find((q) => q.island === n.island)!, same = (c: { x: number; y: number }) => c.x === n.cell.x && c.y === n.cell.y;
        expect(R.grid.path(l.top, n.at).length, `${d.key} den ${n.id}`).toBeGreaterThan(0);
        expect(R.ladders.some((q) => same(q.cell)) || R.cables.some((c) => same(c.fromCell) || same(c.toCell))).toBe(false);
        expect(R.grid.walkable({ x: n.cell.x * SCALE + 4, y: n.cell.y * SCALE + 1 })).toBe(false);
      }
    }
  });

  it('is the same layout every time', () => {
    const d = CITY[0], R = roofsOf(d);
    expect(roofsOf(d)).toBe(R);
    expect(R.ladders.map((l) => [l.foot, l.top])).toEqual(roofsOf({ ...d, grid: Object.assign(Object.create(Object.getPrototypeOf(d.grid)), d.grid) }).ladders.map((l) => [l.foot, l.top]));
  });
});

describe('roofs in play (decision 174)', () => {
  it('taps stay on your level: on the street only ladders lead up, on a roof only roof things are offered', () => {
    const s = newSim(3);
    calm(s);
    const R = roofs(s);
    expect(onRoof(s)).toBe(false);
    // From the street, a cable is not yours to take.
    const cable = R.cables[0];
    if (cable) { queue(s, { kind: 'spot', at: cable.from, land: cable.to, spot: 'cable', verb: 'ride', dest: cable.id }); expect(s.runner.queue.length + (s.runner.current ? 1 : 0)).toBe(0); }
    const l = climbUp(s);
    expect(onRoof(s)).toBe(true);
    expect(storeysAt(R, s.runner.pos)).toBeGreaterThan(0);
    expect(islandAt(R, s.runner.pos)).toBe(l.island);
    expect(spotsNear(s, s.runner.pos).every((o) => ['descend', 'ride'].includes(o.verb))).toBe(true);
    // Back down the same ladder.
    const down = roofOptions(s, s.runner.pos, 3).find((o) => o.verb === 'descend')!;
    queue(s, { kind: 'spot', ...down });
    run(s, climbTime(storeysAt(R, l.top)) + 2);
    expect(onRoof(s)).toBe(false);
    expect(grid(s).walkable(s.runner.pos)).toBe(true);
  });

  it('a climb takes its time by the storey, and grip.exe makes it five times as fast (decisions 211, 309)', () => {
    const mins = (tall: boolean, gloves: boolean) => {
      const s = newSim(3);
      calm(s);
      if (gloves) s.buffs = { gloves: s.t + 180 };
      const R = roofs(s), l = [...R.ladders].sort((a, b) => (storeysAt(R, a.top) - storeysAt(R, b.top)) * (tall ? -1 : 1))[0];
      s.runner.pos = { ...l.foot }; s.runner.path = [];
      queue(s, { kind: 'spot', ...roofOptions(s, l.foot, 2).find((x) => x.verb === 'climb' && x.dest === l.id)! });
      const t0 = s.t;
      for (let i = 0; i < 1000 && !onRoof(s); i++) tick(s, 0.1);
      return { took: s.t - t0, st: storeysAt(R, l.top) };
    };
    const low = mins(false, false), high = mins(true, false), hacked = mins(false, true);
    expect(high.st).toBeGreaterThan(low.st);
    for (const m of [low, high]) expect(Math.abs(m.took - ROOF.climb * (m.st + 1))).toBeLessThan(0.7);
    expect(Math.abs(hacked.took - low.took / 5)).toBeLessThan(0.7);
    // Two to three rungs a second, at the four game minutes a second of normal speed.
    const rungs = (1 / RUNG.gap) * (0.2 / 0.61237) / (ROOF.climb / MIN_PER_SEC);
    expect(rungs).toBeGreaterThan(2); expect(rungs).toBeLessThan(3);
  });

  it('a climb starts on the ground, ends on the roof, never stops or jumps, and down is up backwards', () => {
    for (const st of [2, 3, 7, 11]) for (let i = 0, was = climbAt(0, st, true); i <= 400; i++) {
      const c = climbAt(i / 400, st, true), d = climbAt(1 - i / 400, st, false);
      if (!i) expect(c).toEqual({ h: 0, on: 0, over: 0 });
      if (i === 400) { expect(c.h).toBeCloseTo(st); expect(c.over).toBeCloseTo(1); }
      expect(c.h).toBeGreaterThanOrEqual(was.h - 1e-9); expect(c.h - was.h).toBeLessThan((3 * (st + 1)) / 400);
      expect(d.h).toBeCloseTo(c.h, 6); expect(d.over).toBeCloseTo(c.over, 6);
      was = c;
    }
  });

  it('warns after two hours up and sends a drone that zaps you within eight', () => {
    let zapped = 0, warnedAt2h = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = newSim(seed);
      calm(s);
      s.runner.needs = { thirst: 100, hunger: 100, energy: 100 };
      climbUp(s);
      const t0 = s.t;
      run(s, DRONE.warn - 5);
      expect(s.toasts.some((x) => x.text.includes('Drones will come'))).toBe(false);
      run(s, 10);
      if (s.toasts.some((x) => x.text.includes('Drones will come'))) warnedAt2h++;
      for (let i = 0; i < 8 * 60 * 4 && !s.runner.stun && !s.result; i++) { tick(s, 0.25); s.runner.needs = { thirst: 100, hunger: 100, energy: 100 }; }
      if (s.runner.stun || s.result) zapped++;
      expect(s.t - t0).toBeLessThanOrEqual(11 * 60);
    }
    expect(warnedAt2h).toBe(6);
    expect(zapped).toBeGreaterThanOrEqual(3);
  });

  it('heat cools off once you are down, and builds twice as fast once the hunters know', () => {
    const s = newSim(4);
    calm(s);
    climbUp(s);
    run(s, 60);
    const h1 = roofHeat(s);
    s.roof!.known = true;
    expect(roofHeat(s)).toBeCloseTo(h1 * DRONE.known);
    s.roof!.known = false;
    const down = roofOptions(s, s.runner.pos, 99).find((o) => o.verb === 'descend')!;
    queue(s, { kind: 'spot', ...down });
    run(s, 60);
    expect(roofHeat(s)).toBeLessThan(h1);
  });

  /** Up on a roof with a den, tired, and asleep in it. */
  const inBed = (seed: number) => {
    const s = newSim(seed), R = roofs(s), n = R.dens[0], l = R.ladders.find((q) => q.island === n.island)!;
    calm(s); s.ping.next = Infinity;
    s.runner.pos = { ...l.top }; s.runner.path = []; s.runner.z = 1;
    s.runner.needs = { thirst: 100, hunger: 100, energy: 20 };
    queue(s, { kind: 'spot', ...roofOptions(s, l.top, Infinity).find((o) => o.spot === 'den')! });
    for (let i = 0; i < 400 && !s.runner.sleep; i++) tick(s, 0.25);
    expect(s.runner.sleep).toBeTruthy();
    expect(dist(s.runner.pos, n.at)).toBeLessThanOrEqual(REACH);
    return { s, R, n, l };
  };
  it('you sleep in a den until you are rested, and the roof heat stands still meanwhile (decision 330)', () => {
    const { s } = inBed(3), heat = roofHeat(s), e = s.runner.needs.energy;
    run(s, 180);
    expect(s.runner.needs.energy).toBeGreaterThan(e + 30);
    expect(roofHeat(s)).toBe(heat);
    run(s, 8 * 60);
    expect(s.runner.sleep).toBeNull(); expect(onRoof(s)).toBe(true); expect(s.result).toBeFalsy();
    expect(roofHeat(s)).toBeGreaterThan(heat);
  });
  it('in a den neither the street nor a drone sees you, but a hunter on the roof does (decision 330)', () => {
    const { s, R, n } = inBed(3);
    // The roof's edge, seen from right below.
    const k = R.foot.findIndex((f, i) => f >= 0 && islandAt(R, R.grid.fromKey(i)) === n.island), edge = R.grid.fromKey(k), below = R.grid.fromKey(R.foot[k]);
    s.runner.pos = edge;
    expect(eyesOn(s, below, 0)).toBe(false); expect(eyesOn(s, n.at, 1)).toBe(true);
    s.drone = { pos: { ...edge }, phase: 'hunt', until: s.t + 90, t0: s.t, aim: { ...edge } };
    run(s, DRONE.leave + 5);
    expect(s.drone?.phase ?? 'leave').toBe('leave'); expect(s.runner.stun).toBeFalsy();
    s.runner.sleep = null;
    expect(eyesOn(s, below, 0)).toBe(true);
  });
  it('no den from the street, and none on another roof (decision 330)', () => {
    const s = newSim(3), R = roofs(s), [a, b] = R.dens;
    calm(s);
    queue(s, { kind: 'spot', at: a.at, spot: 'den', verb: 'sleep', dest: a.id });
    expect(s.runner.queue).toHaveLength(0);
    s.runner.pos = { ...a.at }; s.runner.z = 1;
    expect(roofOptions(s, a.at, Infinity).filter((o) => o.spot === 'den').map((o) => o.dest)).toEqual([a.id]);
    queue(s, { kind: 'walk', to: b.at }); run(s, 5);
    expect(s.runner.pos).toEqual(a.at);
  });

  it('a hunter who sees you up there comes up after you', () => {
    const s = newSim(3);
    const keep = huntersHere(s)[0];
    s.hunters = [keep];
    const l = climbUp(s);
    keep.pos = grid(s).nearestWalkable({ x: l.foot.x + 3, y: l.foot.y + 3 }); keep.mode = 'patrol'; keep.path = [];
    let up = false;
    for (let i = 0; i < 20 * 4 && !s.result; i++) { tick(s, 0.25); if (keep.climb || keep.z === 1) up = true; }
    expect(up || !!s.result).toBe(true);
  });

  describe('a hunter only catches you when close along the ground and in height', () => {
    /** One hunter in a chase, long enough in to grab, pinned to `pos` on level `z`. */
    const pin = (s: SimState, pos: { x: number; y: number }, z: 0 | 1) => {
      const h = huntersHere(s)[0];
      s.hunters = [h];
      const hold = () => {
        h.pos = { ...pos }; h.z = z; h.climb = null; h.via = null; h.path = []; h.progress = 0; h.blindUntil = 0;
        h.mode = 'chase'; h.target = { ...pos }; h.tz = z; h.repathAt = s.t + 99; h.chaseStart = s.t - 60; h.chaseUntil = h.giveUpAt = s.t + 99;
      };
      hold();
      return { h, hold };
    };
    /** Take the ladder `l` (`verb` up or down) with the pinned hunter; how far along (0..1) you were caught, or null. */
    const move = (s: SimState, l: { id: number }, verb: 'climb' | 'descend', hold: () => void, free: number): number | null => {
      const r = s.runner, to = verb === 'climb' ? 1 : 0;
      queue(s, { kind: 'spot', ...roofOptions(s, r.pos, 2).find((x) => x.verb === verb && x.dest === l.id)! });
      const t0 = s.t;
      for (let i = 0; i < 1000 && (r.z ?? 0) !== to; i++) {
        // The hunter gets there once you're `free` of the way along.
        const c = r.current, k = c ? 1 - c.left / c.of! : 0;
        if (k >= free) hold(); else s.hunters[0].blindUntil = s.t + 1, s.hunters[0].pos = { x: 1, y: 1 }, s.hunters[0].mode = 'patrol';
        tick(s, 0.1);
        if (s.result) return (s.t - t0) / climbTime(storeysAt(roofs(s), roofs(s).ladders[l.id].top));
      }
      expect(r.z).toBe(to);
      return null;
    };
    const ladder = (s: SimState) => { const R = roofs(s); return R.ladders.find((l) => storeysAt(R, l.top) >= 4)!; };

    it('from the street: not once you are high up the ladder, still on the lower rungs', () => {
      for (const [free, caught] of [[0, true], [0.75, false]] as const) {
        const s = newSim(3), l = ladder(s), { hold } = pin(s, l.foot, 0);
        s.runner.pos = { ...l.foot }; s.runner.path = []; s.runner.z = 0;
        expect(move(s, l, 'climb', hold, free) !== null, `from ${free}`).toBe(caught);
      }
    });
    it('from the roof: not while you set off below, but as you come over the edge', () => {
      const s = newSim(3), l = ladder(s), { hold } = pin(s, l.top, 1);
      s.runner.pos = { ...l.foot }; s.runner.path = []; s.runner.z = 0;
      const at = move(s, l, 'climb', hold, 0);
      expect(at).not.toBeNull();
      expect(at!).toBeGreaterThan(0.5);
    });
    it('climbing down: from the street only on the lower rungs', () => {
      const s = newSim(3), l = ladder(s), { hold } = pin(s, l.foot, 0);
      s.runner.pos = { ...l.top }; s.runner.path = []; s.runner.z = 1;
      const at = move(s, l, 'descend', hold, 0);
      expect(at).not.toBeNull();
      expect(at!).toBeGreaterThan(0.25);
      expect(s.result!.text).not.toMatch(/on the roof/);
    });
    it('on the roofs: not across a step of a storey or more, right beside you on your own roof', () => {
      let steps = 0;
      const s = newSim(3), R = roofs(s), { h } = pin(s, { x: 0, y: 0 }, 1);
      s.runner.z = 1;
      for (let y = 0; y < R.grid.H; y++) for (let x = 0; x < R.grid.W - 2; x++) {
        // The foot of the taller house takes a tile, so the two of you stand two apart.
        const a = { x, y }, b = { x: x + 2, y };
        if (!R.grid.walkable(a) || !R.grid.walkable(b)) continue;
        s.runner.pos = a; h.pos = b;
        const gap = Math.abs(storeysAt(R, a) - storeysAt(R, b));
        if (gap) steps++;
        expect(inGrabReach(s, h)).toBe(gap <= GRAB_HEIGHT);
      }
      expect(steps).toBeGreaterThan(0);
    });
    it('never through a roof: a hunter up there misses you in a dumpster below', () => {
      const s = newSim(3), l = ladder(s), { hold } = pin(s, l.top, 1);
      s.runner.pos = { ...l.foot }; s.runner.path = []; s.runner.z = 0; s.runner.hiding = true;
      for (let i = 0; i < 10; i++) { hold(); tick(s, 0.1); }
      expect(s.result).toBeFalsy();
    });
  });
});
