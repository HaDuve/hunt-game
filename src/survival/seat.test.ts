import { beforeEach, describe, expect, it } from 'vitest';
import { bench as model } from './dollhouse/props';
import { Clay } from './dollhouse/clay';
import { posed, type Person } from './dollhouse/actors';
import { B, JOINT } from './dollhouse/people';
import { CLIPS, DROP, N, sample } from './pose';
import { BENCH } from './props';
import { type Seat, HOME_BED, bedSeat, benchSeats, homeWay, npcSeat, onSeat, pieceSeat, resetSeats, seatStep, terraceSeats, yourRest } from './seat';
import { grid, newSim } from './sim';
import { CITY } from './city';
import { guestSeat } from './guests';
import { BED, PLACES, yourBed } from './places';
import { SCALE, cellOf, dist } from './world';

const held = (clip: string) => { const P = new Float32Array(N); sample(CLIPS[clip], 1, 0, P); return P; };
/** Tiles to cells, as tileToCell does. */
const cell = (p: { x: number; y: number }) => ({ x: (p.x + 0.5) / SCALE, y: (p.y + 0.5) / SCALE });
type P2 = { x: number; y: number };
/** Somebody walks from `from` (cells) up to `seat` and does `clip` there: where a joint of theirs is, in cells. */
function on(seat: Seat, clip: string, from: P2 = { x: seat.front.x + 0.1, y: seat.front.y + 0.05 }) {
  const want = { seat, lie: clip === 'sleep:bench' }, at = { x: from.x * SCALE - 0.5, y: from.y * SCALE - 0.5 };
  let v = seatStep('t', want, at, 16, false)!;
  for (let i = 0; i < 200 && !v.ready; i++) v = seatStep('t', want, at, 16, false)!;
  expect(v.ready).toBe(true);
  const P = held(clip); for (let i = 0; i < 30; i++) onSeat('t', P, cell(v.stand), v);
  const q = onSeat('t', P, cell(v.stand), v)!;
  const p: Person = { x: q.x, y: q.y, look: 'hacker', a: { x: 0, y: 0, phase: 0, face: q.yaw ? -1 : 1, moving: 0 }, seed: 0.31, o: { big: true, pose: P, yaw: q.yaw, perch: q.perch } }, { row } = posed(p);
  return (b: number, y: number) => [0, 1, 2].map((r) => { const o = b * 12 + r * 4; return row[o + 1] * y + row[o + 3]; });
}
/** On your place of the bench in cell (3, 3). */
const settled = (clip: string) => on(benchSeats({ x: 3, y: 3 })[0], clip, { x: 3.81, y: 3.31 });

describe('sitting and lying on things', () => {
  beforeEach(resetSeats);
  it('the seat is where the bench has its slats', () => {
    const k = new Clay(); model(k, 3, 3); let top = 0;
    for (let i = 0; i < k.pos.length; i += 3) if (Math.abs(k.pos[i + 2] - 0.6) < 0.03 && k.pos[i] > 0.75 && k.pos[i] < 0.77) top = Math.max(top, k.pos[i + 1]);
    expect(top).toBeCloseTo(BENCH.h, 2);
  });
  it('sitting, the hips rest on the slats, the feet on the ground in front, and you face the street', () => {
    const at = settled('sit'), hips = at(B.legL, JOINT.hipY), foot = at(B.footL, JOINT.ankleY);
    expect(hips[1]).toBeGreaterThan(BENCH.h); expect(hips[1]).toBeLessThan(BENCH.h + 0.08);
    expect(hips[2]).toBeGreaterThan(3.45); expect(hips[2]).toBeLessThan(3.6);
    expect(foot[1]).toBeLessThan(0.08); expect(foot[2]).toBeGreaterThan(3.62);
  });
  it('lying, the whole body is along the slats with the head inside the far armrest', () => {
    const at = settled('sleep:bench'), hips = at(B.chest, JOINT.hipY), head = at(B.head, JOINT.neckY + 2);
    for (const q of [hips, head]) { expect(q[1]).toBeGreaterThan(BENCH.h); expect(q[1]).toBeLessThan(BENCH.h + 0.12); expect(Math.abs(q[2] - 3.53)).toBeLessThan(0.05); }
    expect(head[0]).toBeGreaterThan(3.28); expect(head[0]).toBeLessThan(3.45); expect(hips[0]).toBeGreaterThan(3.6);
  });
  it('from behind you walk round the bench, and afterwards back to where the sim has you', () => {
    const want = { seat: benchSeats({ x: 3, y: 3 })[0], lie: false }, at = { x: 28, y: 25 };
    let last = { ...at };
    for (let i = 0; i < 300; i++) {
      const v = seatStep('t', want, at, 16, false)!, c = cell(v.stand);
      expect(dist(v.stand, last)).toBeLessThan(0.5); last = v.stand;
      expect(c.x > 3.25 && c.x < 3.75 && c.y > 3.42 && c.y < 3.6).toBe(false);
    }
    let v = seatStep('t', null, at, 16, false); for (let i = 0; i < 300 && v; i++) { last = v.stand; v = seatStep('t', null, at, 16, false); }
    expect(v).toBeNull(); expect(dist(last, at)).toBeLessThan(0.5);
  });
  it('two city people share a bench, one makes room for you, and nobody sits on you asleep', () => {
    const s = newSim(3), g = grid(s), b = g.spots('B')[0], c = cellOf(b), at = g.nearestWalkable(b), day = Math.floor(s.t / 1440) * 1440;
    s.t = day + 12 * 60; s.npcs.forEach((n, i) => { n.pos = i < 2 ? { ...at } : { x: 0, y: 0 }; n.path = []; if (i < 2) { n.role = 'local'; n.staff = undefined; } });
    const place = (i: number) => { const q = npcSeat(s, i)?.seat; return q && Math.round((q.hip.x - c.x) * 100) / 100; };
    expect(cellOf(at)).toEqual(c);
    expect([0, 1].map(place)).toEqual([BENCH.seats[1], BENCH.seats[0]]);
    s.runner.pos = { ...at }; s.runner.idle = { verb: 'sit', spot: 'bench', at, since: s.t };
    expect(yourRest(s)).toMatchObject({ seat: { id: `B${c.x},${c.y}` }, lie: false }); expect([0, 1].map(place)).toEqual([BENCH.seats[1], undefined]);
    s.runner.idle = null; s.runner.sleep = { quality: 'rough' };
    expect(yourRest(s)?.lie).toBe(true); expect([0, 1].map((i) => npcSeat(s, i))).toEqual([null, null]);
  });

  // Every seat of the city: the pieces of its rooms, its terraces, a bed, the sofa of a home.
  const all = () => {
    const out: { name: string; seat: Seat; g: ReturnType<typeof grid> | null }[] = [];
    newSim(3);
    for (const d of CITY) {
      const g = d.grid;
      for (const [i, kind] of g.places ?? []) {
        const c = { x: i % g.CW, y: Math.floor(i / g.CW) };
        for (const id of PLACES[kind].pieces) { const seat = id === 'beds' ? bedSeat(c) : pieceSeat(g, c, id); if (seat) out.push({ name: `${kind} ${id}`, seat, g }); }
      }
      for (const c of g.cells('C')) terraceSeats(c).forEach((seat, i) => out.push({ name: `terrace ${c.x},${c.y} #${i}`, seat, g }));
    }
    return out;
  };
  it('you stand before every seat on floor you can walk on, close enough to sit down from there', () => {
    const list = all(), bad: string[] = [];
    expect(new Set(list.map((q) => q.name.split(' ')[1])).size).toBeGreaterThan(5);
    for (const { name, seat, g } of list) {
      const t = { x: Math.floor(seat.front.x * SCALE), y: Math.floor(seat.front.y * SCALE) }, far = Math.hypot(seat.front.x - seat.hip.x, seat.front.y - seat.hip.y);
      if (!name.startsWith('terrace') && (!g!.walkable(t) || guestSeat(g!, t))) bad.push(`${name}: stands in something`);
      if (name.endsWith('#0') && !g!.walkable(t)) bad.push(`${name}: stands in something`);
      if (far > 0.24) bad.push(`${name}: ${far.toFixed(2)} cells away`);
    }
    expect(bad).toEqual([]);
  });
  it('on every seat the hips rest on it, neither in the air nor in the floor, and the feet reach down', () => {
    for (const { name, seat } of all()) {
      resetSeats();
      const at = on(seat, 'sit'), hips = at(B.legL, JOINT.hipY), foot = at(B.footL, JOINT.ankleY);
      expect(hips[1] - seat.h, name).toBeGreaterThan(0); expect(hips[1] - seat.h, name).toBeLessThan(0.08);
      expect(Math.hypot(hips[0] - seat.hip.x, hips[2] - seat.hip.y), name).toBeLessThan(0.08);
      expect(foot[1], name).toBeLessThan(0.1);
    }
  });
  it('in a bed and on the sofa the head is on the pillow and nothing of you is over the end', () => {
    const c = { x: 3, y: 3 }, bed = on(bedSeat(c), 'sleep:bench'), z = 3 + yourBed(3), head = bed(B.head, JOINT.neckY + 2);
    expect(head[0]).toBeGreaterThan(3.12); expect(head[0]).toBeLessThan(3.27); expect(Math.abs(head[2] - z)).toBeLessThan(0.03); expect(head[1]).toBeLessThan(0.24);
    expect(bed(B.footL, JOINT.ankleY)[0]).toBeLessThan(3 + BED.foot + 0.06);
    resetSeats(); const { from, way } = homeWay(c, { x: 4.5, y: 3.5 }), sofa = on(HOME_BED(c, way), 'sleep:bench', from), rest = sofa(B.head, JOINT.neckY + 2);
    expect(rest[0]).toBeGreaterThan(3.33); expect(rest[0]).toBeLessThan(3.48); expect(sofa(B.footL, JOINT.ankleY)[0]).toBeLessThan(3.84);
  });
  it('never jumps: up to a seat, off it while you already walk away, and on to the next', () => {
    for (const hurry of [false, true]) for (const { seat } of all().slice(0, 40)) {
      resetSeats();
      const want = { seat, lie: false }, at = { x: seat.front.x * SCALE + 6, y: seat.front.y * SCALE + 2 }, other = benchSeats({ x: Math.floor(seat.front.x), y: Math.floor(seat.front.y) + 1 })[0];
      let last: P2 | null = null, ready = 0, away = 0;
      const step = (w: typeof want | null, down: number) => {
        const v = seatStep('t', w, at, 16, hurry), P = held('sit'); P[DROP] *= down;
        const q = v ? onSeat('t', P, cell(v.stand), v) ?? cell(v.stand) : cell(at);
        if (last) expect(Math.hypot(q.x - last.x, q.y - last.y) * SCALE).toBeLessThan(0.8);
        last = q; return v;
      };
      for (let i = 0; i < 150; i++) if (step(want, Math.min(1, ready / 30))?.ready) ready++;
      expect(ready).toBeGreaterThan(30);
      // The sim walks off at once; you get up, then catch up with it.
      for (let i = 0; i < 160; i++) { if (i < 60) at.x += 0.14; if (!step(null, Math.max(0, 1 - i / 28))) away++; }
      expect(away).toBeGreaterThan(0);
      ready = 0; for (let i = 0; i < 200; i++) if (step({ seat: other, lie: false }, Math.min(1, ready / 30))?.ready) ready++;
    }
  });
});
