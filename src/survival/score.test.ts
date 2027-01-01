// The soundtrack (decision 326): the right piece for the moment, brought in on a beat, one at a time, and never a gap while the
// next one is still loading.
import { describe, expect, it } from 'vitest';
import { BAR, BEAT, LOOP, type Lack, type MusicState, Score, bedFor } from './score';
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
  const play = async (state: MusicState, secs: number, wanted = 0, lack: Lack | null = null) => { for (let i = 0; i < secs * 20; i++) { score.tick(state, wanted, lack); await Promise.resolve(); await Promise.resolve(); c.currentTime += 0.05; } };
  return { score, started, asked, late, play, c };
}
/** How far `t` is from a multiple of `grid` after `t0`. */
const off = (t: number, t0: number, grid: number) => { const k = (t - t0) / grid; return Math.abs(k - Math.round(k)) * grid; };

describe('which piece plays', () => {
  it('every state but off has one, a chase has another for every star, and suspicion a darker one for three', () => {
    for (const s of ['menu', 'day', 'dusk', 'night', 'tension', 'chase', 'hidden', 'sleep', 'victory'] as const) expect(bedFor(s)).toBeTruthy();
    expect(bedFor('off')).toBeNull();
    expect([0, 1, 2, 3, 4].map((n) => bedFor('chase', n))).toEqual(['chase', 'chase1', 'chase2', 'chase3', 'chase3']);
    expect(bedFor('tension', 2)).toBe(bedFor('tension', 0)); expect(bedFor('tension', 3)).not.toBe(bedFor('tension', 0));
  });
  it('a long day is not one loop, and a long chase stays the same chase', () => {
    expect(new Set([0, 1, 2, 3, 4, 5].map((r) => bedFor('day', 0, r))).size).toBeGreaterThan(1);
    expect(new Set([0, 1, 2, 3, 4, 5].map((r) => bedFor('chase', 1, r))).size).toBe(1);
  });
});

describe('changing pieces', () => {
  it('a chase comes in within a beat, calm comes back on a bar, and both carry on where the last piece had got to', async () => {
    const { started, play } = band();
    await play('day', 7.3);
    const t0 = started[0].at, asked = started.length;
    await play('chase', 6);
    const hunt = started[asked];
    expect(hunt.bed).toBe('chase'); expect(hunt.at - (10 + 7.3)).toBeLessThan(BEAT + 0.1);
    expect(off(hunt.at, t0, BEAT)).toBeLessThan(1e-6); expect(hunt.from).toBeCloseTo((hunt.at - t0) % LOOP, 5);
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
    expect(started[0].stopAt).toBeGreaterThan(started[1].at); expect(started[0].stopAt).toBeLessThan(started[1].at + 9);
    expect(started[1].stopAt).toBe(Infinity);
  });
  it('a piece that is still loading leaves the old one playing', async () => {
    const { score, late, play } = band(['hidden']);
    await play('day', 4); await play('hidden', 8);
    expect(score.playing).toBe('day');
    late.get('hidden')!(); await play('hidden', 4);
    expect(score.playing).toBe('hidden');
  });
  it('the chase is fetched before anybody is after you, and each piece only once', async () => {
    const { asked, play } = band();
    await play('day', 3);
    expect(asked).toEqual(expect.arrayContaining(['chase', 'tension']));
    expect(new Set(asked).size).toBe(asked.length);
    await play('day', 1, 3);
    expect(asked).toEqual(expect.arrayContaining(['chase3', 'tensionHigh']));
  });
  it('a star more in a chase: the same bar goes on with more players, within a beat', async () => {
    const { started, asked, play } = band();
    await play('day', 3); await play('chase', 5, 1);
    expect(asked).toContain('chase2');
    const n = started.length, now = 10 + 8; await play('chase', 1, 2);
    const more = started[n];
    expect(more.bed).toBe('chase2'); expect(more.at - now).toBeLessThan(BEAT + 0.1); expect(more.from).toBeCloseTo((more.at - started[0].at) % LOOP, 5);
  });
  it('keeps no more than five pieces in memory, and never throws out the one that plays', async () => {
    const { asked, score, play } = band();
    for (const s of ['menu', 'day', 'dusk', 'night', 'hidden', 'sleep'] as const) await play(s, 4);
    expect(score.playing).toBe('sleep');
    const before = asked.length; await play('chase', 2); expect(asked.slice(before)).toEqual(['chase1']); // the chase was there, only its next star was not
    await play('menu', 4); expect(asked.slice(before + 1)).toEqual(['menu']); // long gone, fetched again
  });
  it('off stops it', async () => { const { score, started, play } = band(); await play('menu', 2); await play('off', 1); expect(score.playing).toBeNull(); expect(started[0].stopAt).toBeLessThan(20); });
});

describe('what you need plays along', () => {
  const need = (need: Lack['need'], much = 1): Lack => ({ need, much });
  it('each need has its own player, who joins on a bar, at the same place as the piece', async () => {
    for (const [n, bed] of [['hunger', 'hungry'], ['thirst', 'thirsty'], ['energy', 'tired']] as const) {
      const { score, started, play } = band();
      await play('day', 6.1); const t0 = started[0].at;
      await play('day', BAR + 0.5, 0, need(n));
      expect(score.player).toBe(bed); expect(score.playing).toBe('day');
      const q = started.find((x) => x.bed === bed)!;
      expect(off(q.at, t0, BAR)).toBeLessThan(1e-6); expect(q.from).toBeCloseTo((q.at - t0) % LOOP, 5); expect(q.loop).toBe(true);
      expect(started.filter((x) => x.bed === 'day')).toHaveLength(1);
    }
  });
  it('is gone within a beat once you have eaten, when a hunter comes and when you sleep, and comes back after', async () => {
    for (const [state, lack] of [['night', null], ['tension', need('hunger')], ['chase', need('hunger')], ['sleep', need('hunger')]] as const) {
      const { score, started, play, c } = band();
      await play('night', 1); await play('night', 8, 0, need('hunger')); expect(score.player).toBe('hungry');
      const from = c.currentTime;
      await play(state, BEAT + 0.1, 0, lack);
      expect(score.player, state).toBeNull(); expect(started.find((x) => x.bed === 'hungry')!.stopAt).toBeLessThan(from + 4 * BAR);
      await play('night', BAR + 0.5, 0, need('hunger')); expect(score.player, state).toBe('hungry');
    }
  });
  it('only what you need most plays', async () => {
    const { score, started, play } = band();
    await play('dusk', 1); await play('dusk', 6, 0, need('thirst')); await play('dusk', BAR + 0.5, 0, need('energy'));
    expect(score.player).toBe('tired'); expect(started.find((x) => x.bed === 'thirsty')!.stopAt).toBeLessThan(Infinity);
  });
  it('rests every other round, until it is bad', async () => {
    const heard = async (much: number) => { const { score, play } = band(), on: boolean[] = []; await play('day', 1); for (let r = 0; r < 4; r++) { await play('day', LOOP / 2, 0, need('hunger', much)); on.push(!!score.player); await play('day', LOOP / 2, 0, need('hunger', much)); } return on; };
    expect(await heard(0.2)).toEqual([true, false, true, false]); expect(await heard(0.9)).toEqual([true, true, true, true]);
  });
  it('no piece has to leave the memory for a player', async () => {
    const { asked, play } = band();
    await play('day', 2); await play('night', 4); const before = asked.length;
    await play('night', 4, 0, need('thirst')); await play('night', 4, 0, need('hunger')); await play('tension', 3);
    expect(asked.slice(before)).toEqual(['thirsty', 'hungry']);
  });
});
