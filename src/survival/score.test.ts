// The soundtrack (decision 326): the right piece for the moment, brought in on a beat, one at a time, and never a gap while the
// next one is still loading.
import { describe, expect, it } from 'vitest';
import { BAR, BEAT, LOOP, type MusicState, Score, bedFor } from './score';
import type { Bed } from './soundSheet';

type Src = { bed: string; at: number; from: number; stopAt: number; loop: boolean };
/** A clock you set, and a list of everything that was started. */
function band(slow: Bed[] = []) {
  const started: Src[] = [], asked: Bed[] = [], late = new Map<Bed, () => void>();
  const c = { currentTime: 10 } as { currentTime: number } & Record<string, unknown>, param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {} }), node = () => ({ gain: param(), connect: (x: unknown) => x });
  c.createGain = node;
  c.createBufferSource = () => { const s = { bed: '', at: 0, from: 0, stopAt: Infinity, loop: false }; return { ...node(), set buffer(b: { bed: string }) { s.bed = b.bed; }, set loop(v: boolean) { s.loop = v; }, start: (at: number, from: number) => { s.at = at; s.from = from; started.push(s); }, stop: (at: number) => { s.stopAt = at; } }; };
  const score = new Score(c as unknown as AudioContext, node() as unknown as AudioNode, node() as unknown as AudioNode, (bed) => { asked.push(bed); const b = { bed } as unknown as AudioBuffer; return slow.includes(bed) ? new Promise((ok) => late.set(bed, () => ok(b))) : Promise.resolve(b); });
  /** Plays `secs` of a state the way the game does, twenty times a second. */
  const play = async (state: MusicState, secs: number, wanted = 0) => { for (let i = 0; i < secs * 20; i++) { score.tick(state, wanted); await Promise.resolve(); await Promise.resolve(); c.currentTime += 0.05; } };
  return { score, started, asked, late, play, c };
}
/** How far `t` is from a multiple of `grid` after `t0`. */
const off = (t: number, t0: number, grid: number) => { const k = (t - t0) / grid; return Math.abs(k - Math.round(k)) * grid; };

describe('which piece plays', () => {
  it('every state but off has one, and three stars bring the harder tension and chase', () => {
    for (const s of ['menu', 'day', 'dusk', 'night', 'tension', 'chase', 'hidden', 'sleep', 'victory'] as const) expect(bedFor(s)).toBeTruthy();
    expect(bedFor('off')).toBeNull();
    for (const s of ['tension', 'chase'] as const) { expect(bedFor(s, 2)).toBe(bedFor(s, 0)); expect(bedFor(s, 3)).not.toBe(bedFor(s, 0)); }
  });
  it('a long day is not one loop', () => { expect(new Set([0, 1, 2, 3, 4, 5].map((r) => bedFor('day', 0, r))).size).toBeGreaterThan(1); });
});

describe('changing pieces', () => {
  it('a chase comes in within a beat, on a beat, from the start of a bar; calm comes back on a bar, where the last piece had got to', async () => {
    const { started, play } = band();
    await play('day', 7.3);
    const t0 = started[0].at, asked = started.length;
    await play('chase', 6);
    const hunt = started[asked];
    expect(hunt.bed).toBe('chase'); expect(hunt.at - (10 + 7.3)).toBeLessThan(BEAT + 0.1);
    expect(off(hunt.at, t0, BEAT)).toBeLessThan(1e-6); expect(hunt.from).toBeLessThan(BAR);
    await play('hidden', 5);
    const calm = started[asked + 1];
    expect(calm.bed).toBe('hidden'); expect(off(calm.at, t0, BAR)).toBeLessThan(1e-6);
    expect(calm.from).toBeCloseTo((calm.at - t0) % LOOP, 5);
  });
  it('the old piece stops once the new one is in, and each goes round by itself', async () => {
    const { started, play } = band();
    await play('day', 4); await play('chase', 4);
    expect(started).toHaveLength(2);
    expect(started.every((s) => s.loop)).toBe(true);
    expect(started[0].stopAt).toBeGreaterThan(started[1].at); expect(started[0].stopAt).toBeLessThan(started[1].at + 5);
    expect(started[1].stopAt).toBe(Infinity);
  });
  it('a piece that is still loading leaves the old one playing', async () => {
    const { score, late, play } = band(['hidden']);
    await play('day', 4); await play('hidden', 8);
    expect(score.playing).toBe('dayOpen');
    late.get('hidden')!(); await play('hidden', 4);
    expect(score.playing).toBe('hidden');
  });
  it('the chase is fetched before anybody is after you, and each piece only once', async () => {
    const { asked, play } = band();
    await play('day', 3);
    expect(asked).toEqual(expect.arrayContaining(['chase', 'tension']));
    expect(new Set(asked).size).toBe(asked.length);
    await play('day', 1, 3);
    expect(asked).toEqual(expect.arrayContaining(['chaseHigh', 'tensionHigh']));
  });
  it('two chases take turns, and the one whose turn it is has been fetched too', async () => {
    const { started, play } = band(), t = LOOP + 3;
    await play('day', t); await play('chase', 1);
    const hunt = started[started.length - 1];
    expect(hunt.bed).toBe('chaseTwo'); expect(hunt.at - (10 + t)).toBeLessThan(BEAT + 0.1);
  });
  it('keeps no more than four pieces in memory, and never throws out the one that plays', async () => {
    const { asked, score, play } = band();
    for (const s of ['menu', 'day', 'dusk', 'night', 'hidden', 'sleep'] as const) await play(s, 4);
    expect(score.playing).toBe('sleep');
    const before = asked.length; await play('chase', 2); expect(asked.length).toBe(before); // still there
    await play('menu', 4); expect(asked.length).toBe(before + 1); // long gone, fetched again
  });
  it('off stops it', async () => { const { score, started, play } = band(); await play('menu', 2); await play('off', 1); expect(score.playing).toBeNull(); expect(started[0].stopAt).toBeLessThan(20); });
});
