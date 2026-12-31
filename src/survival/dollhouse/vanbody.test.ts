// Getting in and out of the courier van, measured on the models as drawn (decision 359): nobody sticks out of its roof or walls, hands
// are on the handles while a door moves, and feet and knees rest where they are said to.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Onboard } from '../sim';
import { DRIVER, VAN_BODY, courierApp, courierSeed, crewAt, stowAt, stowFor } from '../stowaway';
import type { BodyAt } from '../bodyTrack';
import { posed, type Person } from './actors';
import { CAST, build, type Folk } from './casting';
import { load, scan } from './folk';
import { B, JOINT } from './people';

const HI = VAN_BODY.high, van = { id: 1, kind: 'van', pos: { x: 80, y: 80 }, dir: 0, v: 0, paint: 0, stopUntil: 1e9, bay: true } as never as Parameters<typeof crewAt>[1];
type Model = { pos: ArrayLike<number>; bone: ArrayLike<number>; n: number };
const models = new Map<Folk, Model>();
const model = (k: Folk): Model => { let m = models.get(k); if (!m) { const b = build(k, scan(CAST[k].who)!); m = { pos: b.a.position as ArrayLike<number>, bone: b.a.aBone as ArrayLike<number>, n: (b.a.aBone as ArrayLike<number>).length }; models.set(k, m); } return m; };
/** Every drawn point of somebody holding on to the van, in the van's frame (tiles ahead, tiles right, height). */
function points(body: BodyAt, look: 'hacker' | 'worker', o: Partial<Person['o']>, seed: number) {
  const x = body.hip[0] / 8, y = body.hip[1] / 8, p: Person = { x, y, look, a: { x, y, phase: 0, face: 1, moving: 0 }, seed, o: { ...o, solid: true, yaw: body.yaw, hold: { body, x: 0, y: 0, dir: 0 } } };
  const { kind, row } = posed(p), m = model(kind);
  const at = (b: number, x: number, y: number, z: number) => { const o = b * 12, f = (r: number) => row[o + r * 4] * x + row[o + r * 4 + 1] * y + row[o + r * 4 + 2] * z + row[o + r * 4 + 3]; return [f(0) * 8, f(2) * 8, f(1) / HI] as const; };
  const all: (readonly [number, number, number])[] = [];
  for (let i = 0; i < m.n; i++) if (m.bone[i] <= B.footR) all.push(at(m.bone[i], m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]));
  const palms = [at(B.foreL, 0.4, JOINT.handY - 1.2, -JOINT.shZ), at(B.foreR, 0.4, JOINT.handY - 1.2, JOINT.shZ)], soles = [at(B.shinL, 0, JOINT.ankleY, -JOINT.legZ), at(B.shinR, 0, JOINT.ankleY, JOINT.legZ)];
  return { all, palms, soles };
}
type Rep = { t: number; roof: number; side: number; under: number; hands: (number | null)[]; feet: number[] };
/** Shares of the body (percent) outside the van where it should be inside, and how far each hand and foot is from its hold (tiles). */
function measure(t: number, body: BodyAt, look: 'hacker' | 'worker', o: Partial<Person['o']>, seed: number): Rep {
  const { all, palms, soles } = points(body, look, o, seed), share = (f: (q: readonly [number, number, number]) => boolean) => (100 * all.filter(f).length) / all.length, inside = (a: number) => a > -2.7 && a < 2;
  const off = (at: readonly number[], q: readonly number[]) => Math.hypot(q[0] - at[0], q[1] - at[1], (q[2] - at[2]) * 1.28);
  return {
    t, roof: share((q) => inside(q[0]) && q[2] > 2.55 && Math.abs(q[1]) < 1.18), side: share((q) => inside(q[0]) && q[2] > 0.5 && q[2] < 2.5 && Math.abs(q[1]) > 1.17), under: share((q) => q[2] < -0.12),
    hands: body.hands.map((h, i) => (h.free ? null : off(h.at, palms[i]))), feet: body.feet.map((f, i) => off([f.at[0], f.at[1], f.at[2] + (f.flex < 0.6 ? 0.24 : 0)], soles[i])),
  };
}
const FROM = 4.9;
const you = (phase: 'in' | 'out', quick: boolean) => {
  const o = { mode: 'van', phase, since: 0, quick, from: { x: van.pos.x - FROM, y: van.pos.y } } as never as Onboard, end = stowFor(o) / 4, L: Rep[] = [];
  for (let t = 0; t < end; t += 0.04) { const s = stowAt(o, van, t * 4)!; if (s.show && s.body.k >= 1) L.push(measure(t, s.body, 'hacker', { me: true, big: true }, 0.31)); }
  return L;
};
const driver = (way: 'in' | 'out') => {
  const v = { ...van, crew: { way, at: 0 } } as typeof van, app = courierApp(0), L: Rep[] = [];
  for (let t = way === 'out' ? DRIVER.open : DRIVER.door; t < (way === 'out' ? DRIVER.shut : DRIVER.in); t += 0.04) { const c = crewAt(2, v, t * 4); if (c?.body && c.body.k >= 1) L.push(measure(t, c.body, 'worker', { app }, courierSeed(app))); }
  return L;
};
describe('at the doors of the courier van', () => {
  beforeAll(async () => { await Promise.all([...new Set(Object.values(CAST).map((c) => c.who))].map((k) => load(k))); });
  it.each([['in', false], ['out', false], ['in', true], ['out', true]] as const)('you, going %s (hunters after you: %s)', (way, quick) => {
    const L = you(way, quick); expect(L.length).toBeGreaterThan(15);
    for (const r of L) {
      const at = `${r.t.toFixed(2)} s`;
      // Torn doors: a shoulder may brush the frame.
      expect(r.roof, `roof ${at}`).toBeLessThan(quick ? 20 : 12); expect(r.side, `side ${at}`).toBeLessThan(quick ? 8 : 4); expect(r.under, `ground ${at}`).toBeLessThan(0.5);
      for (const h of r.hands) if (h !== null) expect(h, `hand ${at}`).toBeLessThan(quick ? 0.5 : 0.2);
      for (const f of r.feet) expect(f, `foot ${at}`).toBeLessThan(0.2);
    }
    expect(L.filter((r) => r.roof > 2).length, 'frames with something through the roof').toBeLessThan(4);
  });
  it.each(['in', 'out'] as const)('the driver, getting %s', (way) => {
    const L = driver(way); expect(L.length).toBeGreaterThan(12);
    for (const r of L) {
      expect(r.under).toBeLessThan(0.5);
      for (const h of r.hands) if (h !== null) expect(h, `hand ${r.t.toFixed(2)} s`).toBeLessThan(0.45);
      for (const f of r.feet) expect(f, `foot ${r.t.toFixed(2)} s`).toBeLessThan(0.2);
    }
    expect(L.filter((r) => r.roof > 5).length).toBeLessThan(4);
  });
});
