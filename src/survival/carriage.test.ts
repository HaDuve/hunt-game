// The metro ride's picture (metro audit, problem 5): what it says must be what the rules say.
import { describe, expect, it } from 'vitest';
import { INSPECTOR_AT, LEG, TRAIN, YOUR_SEAT, inspectorStage, rideNow, run } from './carriage';
import { LOOP, type SimState, checkStage, getOff, newSim } from './sim';

/** One game per seed: the picture only reads it. */
const sims = new Map<number, SimState>(), sim = (seed: number) => { let s = sims.get(seed); if (!s) sims.set(seed, (s = newSim(seed))); return s; };
const on = (passed: number, u: number, x: { off?: boolean; caught?: boolean; seed?: number } = {}): SimState => {
  const s = { ...sim(x.seed ?? 3) }, depart = 720 + passed * LOOP.leg;
  s.t = depart + LOOP.leg * u;
  s.travel = { mode: 'subway', from: 0, to: 1, at: 0, depart, arrive: depart + LOOP.leg, loop: { order: [0, 1], i: 1, passed, start: 0, off: x.off, caught: x.caught } } as unknown as SimState['travel'];
  return s;
};
const ride = (...a: Parameters<typeof on>) => rideNow(on(...a))!;
const seat = TRAIN.seats[YOUR_SEAT], door = (TRAIN.door[0] + TRAIN.door[1]) / 2;

describe('the inspector', () => {
  it('has one place for every step of the risk, each closer to you', () => {
    expect(INSPECTOR_AT).toHaveLength(LOOP.risk.length);
    for (let i = 1; i < INSPECTOR_AT.length; i++) expect(INSPECTOR_AT[i]).toBeGreaterThan(INSPECTOR_AT[i - 1]);
    expect(INSPECTOR_AT.at(-1)!).toBeLessThan(seat);
    // Far off, in the next carriage, in yours: two steps each.
    expect(INSPECTOR_AT.map((x) => (x > 0 ? 0 : x > -TRAIN.pitch ? 1 : 2))).toEqual([2, 2, 1, 1, 0, 0]);
  });
  it('only ever comes closer, and never past the last step', () => {
    let last = -Infinity;
    for (let passed = 0; passed < 9; passed++) for (let u = 0; u <= 1; u += 0.05) { const x = ride(passed, u).inspector.x; expect(x).toBeGreaterThanOrEqual(last - 1e-9); last = x; }
    expect(inspectorStage(on(9, 0))).toBe(LOOP.risk.length - 1);
  });
  it('stands still before the train has gone anywhere', () => { for (const u of [0, 0.3, 1]) expect(ride(0, u).inspector.x).toBe(INSPECTOR_AT[0]); });
  it('starts closer when stops from an earlier ride still count, and agrees with the pill', () => {
    const s = on(0, 0); s.travel!.loop!.carried = 3;
    expect(rideNow(s)!.inspector.x).toBe(INSPECTOR_AT[3]); expect(inspectorStage(s)).toBe(checkStage(s));
    const t = on(1, 1); t.travel!.loop!.carried = 3;
    expect(rideNow(t)!.inspector.x).toBeCloseTo(INSPECTOR_AT[4]);
  });
  it('keeps away while a ticket or a pass covers you', () => {
    const held = on(4, 0.8), pass = on(4, 0.8); held.ticket = true; pass.perks = ['transit'];
    for (const s of [held, pass]) expect(rideNow(s)!.inspector.x).toBe(INSPECTOR_AT[0]);
    // Pressing Get off changes nothing about it: the ticket is used up when the doors open.
    getOff(held); expect(held.travel!.loop!.off).toBe(true);
    expect(rideNow(held)!.inspector.x).toBe(INSPECTOR_AT[0]); expect(held.ticket).toBe(true);
  });
  it('comes for you when you are caught, from any step, and you leave together without hiding each other', () => {
    for (let passed = 0; passed < 6; passed++) {
      const held = ride(passed, 0.5, { caught: true }), out = ride(passed, 1, { caught: true });
      expect(Math.abs(held.inspector.x - held.you.x)).toBeLessThan(0.4); expect(held.you.sit).toBe(true);
      expect(out.you.sit).toBe(false); expect(out.you.x).toBeCloseTo(door); expect(Math.abs(out.inspector.x - out.you.x)).toBeGreaterThan(0.2);
    }
  });
});

describe('the people', () => {
  it('are the same for the same ride, and only change at a stop', () => {
    const names = (r: ReturnType<typeof ride>) => r.riders.map((q) => q.key).sort();
    expect(names(ride(2, 0.2))).toEqual(names(ride(2, 0.8))); expect(names(ride(2, 0.2))).toEqual(names(ride(2, 0.2)));
    expect(names(ride(0, 0.5))).not.toEqual(names(ride(4, 0.5)));
  });
  it('fade in and out only while the doors are open', () => {
    for (let passed = 0; passed < 5; passed++) for (let u = 0; u <= 1; u += 0.01) { const r = ride(passed, u); if (r.doors === 0) for (const q of r.riders) expect(q.alpha).toBe(1); }
  });
  it('leave your bench to you', () => {
    for (let seed = 1; seed < 30; seed++) for (const passed of [0, 3, 6]) expect(ride(passed, 0.5, { seed }).riders.some((q) => q.side === 0 && q.x > door)).toBe(false);
  });
  it('never wear the inspector\'s uniform', () => { for (let seed = 1; seed < 30; seed++) for (const q of ride(1, 0.5, { seed }).riders) expect(q.app.work).not.toBe('ticketHall'); });
});

describe('the train', () => {
  it('stands with its doors open at both ends of a leg and moves with them shut', () => {
    for (const u of [0, 1]) { const r = ride(1, u); expect(r.doors).toBe(1); expect(r.speed).toBe(0); }
    for (let u = 0; u <= 1; u += 0.01) { const r = ride(1, u); if (r.speed > 0) expect(r.doors).toBe(0); }
    expect(ride(1, 1).cells).toBeCloseTo(LEG.cells);
  });
  it('never rolls back', () => { let last = 0; for (let w = 0; w <= 1.0001; w += 0.01) { const { way } = run(w); expect(way).toBeGreaterThanOrEqual(last - 1e-9); last = way; } expect(last).toBeCloseTo(1); });
  it('holds everything in a pause: the picture is only the game\'s clock', () => { const s = on(3, 0.37); expect(rideNow(s)).toEqual(rideNow(s)); });
  it('is only there on the metro', () => { const s = on(0, 0); s.travel!.loop = undefined; expect(rideNow(s)).toBeNull(); s.travel = null; expect(rideNow(s)).toBeNull(); });
});
