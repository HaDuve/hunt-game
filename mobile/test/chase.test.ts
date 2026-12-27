// The chase scene (slop audit, Dec 2026): one answer to "are they still after me?", a pill that never covers a hunter, and
// words people would shout.
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { newSim, tick } from '../../src/survival/sim';
import { threat } from '../../src/survival/simCore';
import { toastCue } from '../src/game/cues';
import { dodge } from '../src/game/pill';
import { ping } from '../src/ui/readouts';

describe('threat', () => {
  it('is never safe while a hunter here chases, whatever their suspicion says', () => {
    const s = newSim(3), h = s.hunters[0];
    for (const x of s.hunters) { x.mode = 'patrol'; x.suspicion = 0; x.district = s.d; }
    expect(threat(s)).toBe('safe');
    h.suspicion = 60; expect(threat(s)).toBe('watched');
    h.mode = 'chase'; h.suspicion = 0; h.saw = false; expect(threat(s)).toBe('dodging');
    h.saw = true; expect(threat(s)).toBe('hunted');
    h.district = s.d + 1; expect(threat(s)).toBe('safe');
  });
});

describe('spotted', () => {
  it('the hunter says it out loud, and the radio line comes second', () => {
    const s = newSim(3), h = s.hunters.find((x) => x.district === s.d) ?? s.hunters[0];
    s.hunters = [h]; h.district = s.d; h.blindUntil = 0; h.suspicion = 100; h.pos = { ...s.runner.pos };
    h.id = 0; s.toasts.length = 0; s.runner.look = 'hacker';
    tick(s, 0.05);
    const said = s.toasts.filter((x) => x.who?.kind === 'hunter' && x.say).map((x) => x.say!);
    expect(said[0]).toBe('There you are!');
    expect(said[1]).toMatch(/^📻/u);
  });
});

describe('the pill and a hunter with a sign', () => {
  const frame = { x: 8, y: 120, w: 374, h: 500 }, home = { x: 95, y: 200, w: 200, h: 54 }, thing = { x: 195, under: 330 };
  it('stays where it is when the way is clear', () => {
    expect(dodge(home, [{ x: 300, y: 400, w: 40, h: 90 }], null, thing, frame, 8)).toEqual({ x: 95, y: 200, slot: 'home' });
  });
  it('steps off the hunter, and never lands on one', () => {
    const h = { x: 180, y: 190, w: 40, h: 90 }, p = dodge(home, [h], null, thing, frame, 8)!;
    expect(p.slot).not.toBe('home');
    expect(p.x + home.w <= h.x || p.x >= h.x + h.w || p.y + home.h <= h.y || p.y >= h.y + h.h).toBe(true);
  });
  it('waits when a hunter leaves no room', () => {
    expect(dodge(home, [{ x: 0, y: 100, w: 390, h: 600 }], null, thing, frame, 8)).toBeNull();
  });
  it('keeps its place until the hunter is well clear, so it does not flicker', () => {
    const h = { x: 306, y: 190, w: 40, h: 90 };
    expect(dodge(home, [h], null, thing, frame, 8)!.slot).toBe('home');
    expect(dodge(home, [h], null, thing, frame, 8, 'below')!.slot).toBe('below');
  });
});

describe('words', () => {
  it('no cue names a rule, a tile or a look', () => {
    expect(toastCue("👁 They know what you're wearing now. Change clothes to lose them.")).toBeNull();
    expect(toastCue('⚡ Elite Kane unlocked 🎯 Marked: This elite notices you 10% further away.')).toBeNull();
    expect(toastCue('🛡️ Kane arrives from next door, answering the radio call.')?.word).toBe('BACKUP');
    expect(toastCue('🛡️ A hunter tracked you here: a camera saw you.')?.word).toBe('TRACKED');
    expect(toastCue("👀 You're the only one in the pinged area. A hunter comes to check.")?.word).toBe('COMING TO LOOK');
  });
});

describe('the ping clock', () => {
  it('stays the ping clock through a chase', () => {
    const s = newSim(3), h = s.hunters[0];
    for (const x of s.hunters) x.mode = 'patrol';
    s.leads.push({ d: s.d, at: s.runner.pos, knownAt: s.t + 12, why: 'x' } as never);
    expect(ping(s).icon).toBe('👣');
    h.district = s.d; h.mode = 'chase';
    expect(ping(s).icon).toBe('📡');
  });
});
