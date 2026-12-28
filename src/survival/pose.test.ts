import { describe, expect, it } from 'vitest';
import { BLEND, BY, FX, CLIPS, DROP, LEAN, LIE, LIFT, N, SIT_DROP, WL, WU, clipFor, drive, playing, poseState, sample, trigger, XF } from './pose';
import { VERB_LABEL } from './sim';

/** Step a pose state at 60 fps; `want(t)` and `u(t)` are what the sim says at time t (ms). */
function play(want: (t: number) => string | null, u: (t: number) => number, ms: number, moving = (_t: number) => false) {
  const ps = poseState(), frames: { t: number; out: Float32Array | null; clip: string | null; u: number }[] = [];
  for (let t = 0; t <= ms; t += 1000 / 60) {
    const o = drive(ps, want(t), u(t), t, moving(t));
    frames.push({ t, out: o && o.slice(), clip: playing(ps), u: ps.u });
  }
  return { ps, frames };
}
const ch = (f: { out: Float32Array | null }, c: number) => (f.out ? f.out[c] : 0);

describe('action animation clips', () => {
  it('every player action plays a clip', () => {
    for (const verb of Object.keys(VERB_LABEL)) expect(clipFor(verb), verb).not.toBeNull();
    expect(clipFor('sit', 'cafe')).toBe('sit:cafe');
    expect(clipFor('sit', 'bench')).toBe('sit');
  });

  it('nothing posed: no channels, the walk draws as before', () => {
    const ps = poseState();
    for (let t = 0; t < 500; t += 16) expect(drive(ps, null, -1, t, true)).toBeNull();
  });

  it('allocates nothing per frame: the same output array every time', () => {
    const ps = poseState();
    const a = drive(ps, 'chat', 0.1, 0, false), b = drive(ps, 'chat', 0.2, 16, false);
    expect(a).toBe(b);
    expect(a!.length).toBe(N);
  });

  it('never pops: every channel moves smoothly between frames, through enter, loop and recovery', () => {
    const bad: string[] = [];
    for (const name of Object.keys(CLIPS)) {
      const c = CLIPS[name];
      // Exits (stand up, wake…) and the hidden state only ever follow their parent clip, which plays them below.
      if (name === 'hidden' || Object.values(CLIPS).some((p) => p.exit === name)) continue;
      // Sim clips at their fastest (the clip never runs faster than its `ms`, whatever the game speed).
      const len = c.mode === 0 ? c.ms : c.mode === 1 ? c.ms : 2500;
      const bin = name === 'hide' || name === 'hideIn';
      const { frames } = play((t) => (t < len ? name : bin && t < len + 1200 ? 'hidden' : null), (t) => Math.min(1, t / len), len + 2500);
      for (let i = 1; i < frames.length; i++) {
        const p = frames[i - 1], q = frames[i];
        // Handing back to the walk: only once the pose has faded out.
        if (!q.out) { if (p.out) expect(Math.max(p.out[WU], p.out[WL]), `${name} drops out while posed`).toBeLessThan(0.05); continue; }
        if (!p.out) { expect(Math.max(q.out[WU], q.out[WL]), `${name} pops in`).toBeLessThan(0.25); continue; }
        for (let k = 0; k < BLEND; k++) {
          const d = Math.abs(ch(q, k) - ch(p, k));
          // Per 60 fps frame: hands and jumps under 2.5 units (a quick gesture, a pop out of a bin), the body under 1.6, lean under 0.3 rad.
          if (d >= (k === LEAN ? 0.3 : (k >= FX && k <= BY) || k === LIFT ? 2.5 : 1.6)) bad.push(`${name} ch${k} @${Math.round(q.t)}ms (${q.clip}) ${d.toFixed(2)}`);
        }
      }
      // And it ends back on the walk.
      expect(frames[frames.length - 1].out, name).toBeNull();
    }
    expect(bad).toEqual([]);
  });

  it('anticipation: the fence hop crouches before the vault lifts you', () => {
    const { frames } = play((t) => (t < 125 ? 'hop' : null), (t) => Math.min(1, t / 125), 900);
    const firstLift = frames.findIndex((f) => ch(f, LIFT) > 1);
    const crouch = frames.slice(0, firstLift).some((f) => ch(f, DROP) > 1.5);
    expect(firstLift).toBeGreaterThan(0);
    expect(crouch).toBe(true);
    expect(frames.some((f) => f.clip === 'vault')).toBe(true);
    // Lands with a squash, then stands.
    expect(Math.max(...frames.filter((f) => f.clip === 'vault').map((f) => ch(f, LIFT)))).toBeGreaterThan(4);
  });

  it('anticipation: picking up a shard rises a little before the deep crouch', () => {
    const c = CLIPS.pickup, o = new Float32Array(N);
    sample(c, 0.14, 0, o); const lift = o[LIFT], drop0 = o[DROP];
    sample(c, 0.42, 0, o);
    expect(lift).toBeGreaterThan(0.2);
    expect(drop0).toBeLessThan(0.5);
    expect(o[DROP]).toBeGreaterThan(3.5);
  });

  it('short actions finish their last beat after the sim moves on, unless you walk off', () => {
    const still = play((t) => (t < 150 ? 'pickup' : null), (t) => Math.min(1, t / 150), 1200);
    expect(Math.max(...still.frames.map((f) => (f.clip === 'pickup' ? f.u : 0)))).toBeGreaterThan(0.9);
    const walk = play((t) => (t < 150 ? 'pickup' : null), (t) => Math.min(1, t / 150), 1200, (t) => t > 150);
    const after = walk.frames.filter((f) => f.t > 150 + XF + 40);
    expect(after.every((f) => f.out === null)).toBe(true);
  });

  it('idle states hold and loop; leaving them plays the exit (stand up, wake up, pop out of the bin)', () => {
    for (const [idle, exit] of [['sit', 'stand'], ['sleep', 'wake'], ['relax', 'getUp'], ['hidden', 'emerge']] as const) {
      const { frames } = play((t) => (t < 2000 ? idle : null), () => -1, 3500);
      expect(frames.some((f) => f.clip === exit), idle).toBe(true);
      expect(frames[frames.length - 1].out, idle).toBeNull();
    }
    // Asleep you are flat.
    const s = play(() => 'sleep', () => -1, 2000);
    expect(ch(s.frames[s.frames.length - 1], LIE)).toBeGreaterThan(0.9);
  });

  it('from sitting to lying, and to the next thing you do sitting, you never get up in between', () => {
    const seated = Object.keys(CLIPS).filter((n) => CLIPS[n].mode === 2 && CLIPS[n].sat >= 0), bad: string[] = [];
    expect(seated.length).toBeGreaterThan(10);
    // A blink where the sim wants nothing (one step ends, the next begins) does not get you up either.
    for (const gap of [0, 48]) for (const a of seated) for (const b of seated) if (a !== b) {
      const { frames } = play((t) => (t < 2000 ? a : t < 2000 + gap ? null : b), () => -1, 4600);
      const mid = frames.filter((f) => f.t > 1900);
      for (let i = 1; i < mid.length; i++) {
        const p = mid[i - 1], q = mid[i], low = Math.min(1, ch(q, DROP) / SIT_DROP + ch(q, LIE) * 1.3);
        if (low < 0.6) bad.push(`${a} > ${b} gets up to ${low.toFixed(2)} @${Math.round(q.t)}`);
        for (let k = 0; k < BLEND; k++) if (Math.abs(ch(q, k) - ch(p, k)) >= (k === LEAN ? 0.3 : 2.5)) bad.push(`${a} > ${b} ch${k} jumps @${Math.round(q.t)}`);
      }
      expect(mid[mid.length - 1].clip, `${a} > ${b}`).toBe(b);
    }
    expect(bad).toEqual([]);
  });

  it('climbing into a bin sinks you out of sight before the hidden state', () => {
    const { frames } = play((t) => (t < 250 ? 'hide' : 'hidden'), (t) => Math.min(1, t / 250), 1200);
    const order = [...new Set(frames.map((f) => f.clip))];
    expect(order).toEqual(['hide', 'hideIn', 'hidden']);
  });

  it('a flinch moves the upper body only, so the legs keep running', () => {
    const ps = poseState();
    drive(ps, null, -1, 0, true);
    trigger(ps, 'flinch', 0);
    const o = drive(ps, null, -1, 200, true)!;
    expect(o[WU]).toBeGreaterThan(0.9);
    expect(o[WL]).toBeLessThan(0.05);
    for (let t = 200; t < 1000; t += 16) drive(ps, null, -1, t, true);
    expect(drive(ps, null, -1, 1000, true)).toBeNull();
  });

  it('a vault in mid-air is not cut short by the next order', () => {
    const { frames } = play((t) => (t < 125 ? 'hop' : t < 200 ? null : 'chat'), (t) => (t < 125 ? t / 125 : 0.1), 1000);
    const v = frames.filter((f) => f.clip === 'vault');
    expect(v[v.length - 1].u).toBeGreaterThan(0.95);
    expect(frames[frames.length - 1].clip).toBe('chat');
  });
});
