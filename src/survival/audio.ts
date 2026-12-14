// Synthesised sound for the entrance (decision 87): no audio files, a few WebAudio voices.
// Browsers only allow sound after a tap, so nothing plays until unlock() runs inside one.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let drone: { stop: () => void } | null = null;
const KEY = 'survive.sound';
export let soundOn = (() => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } })();

export function unlock() {
  if (ctx) { void ctx.resume(); return; }
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = soundOn ? 0.55 : 0;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
}
export function toggleSound() {
  soundOn = !soundOn;
  try { localStorage.setItem(KEY, soundOn ? '1' : '0'); } catch { /* private mode */ }
  if (master && ctx) master.gain.setTargetAtTime(soundOn ? 0.55 : 0, ctx.currentTime, 0.05);
  return soundOn;
}
const ready = () => (ctx && master ? { c: ctx, out: master, t: ctx.currentTime } : null);
function noise(c: AudioContext, secs: number) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * secs), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b; return n;
}
const env = (g: GainNode, t: number, a: number, peak: number, rel: number) => {
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + rel);
};

/** Cinematic hit: a sub drop and a burst of filtered noise. */
export function boom(size = 1) {
  const a = ready(); if (!a) return;
  const { c, out, t } = a;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.9);
  env(g, t, 0.01, 0.9 * size, 1.1); o.connect(g).connect(out); o.start(t); o.stop(t + 1.3);
  const n = noise(c, 0.6), f = c.createBiquadFilter(), ng = c.createGain();
  f.type = 'lowpass'; f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.5);
  env(ng, t, 0.005, 0.45 * size, 0.5); n.connect(f).connect(ng).connect(out); n.start(t);
}
/** Short digital blip (typing, UI). */
export function tick(pitch = 1) {
  const a = ready(); if (!a) return;
  const { c, out, t } = a;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'square'; o.frequency.value = 1400 * pitch + Math.random() * 300;
  env(g, t, 0.002, 0.05, 0.03); o.connect(g).connect(out); o.start(t); o.stop(t + 0.06);
}
/** Glitch burst: crackle of bandpassed noise. */
export function glitch() {
  const a = ready(); if (!a) return;
  const { c, out, t } = a;
  const n = noise(c, 0.25), f = c.createBiquadFilter(), g = c.createGain();
  f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 2500; f.Q.value = 3;
  g.gain.setValueAtTime(0.0001, t);
  for (let i = 0; i < 6; i++) g.gain.setValueAtTime(i % 2 ? 0.0001 : 0.35, t + i * 0.03);
  g.gain.setValueAtTime(0.0001, t + 0.2);
  n.connect(f).connect(g).connect(out); n.start(t);
}
/** Alarm: two-tone siren swell. */
export function alarm() {
  const a = ready(); if (!a) return;
  const { c, out, t } = a;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sawtooth';
  for (let i = 0; i < 4; i++) { o.frequency.setValueAtTime(660, t + i * 0.36); o.frequency.setValueAtTime(880, t + i * 0.36 + 0.18); }
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
  env(g, t, 0.05, 0.12, 1.4); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 1.5);
}
/** A low heartbeat thump (two beats). */
export function heartbeat() {
  const a = ready(); if (!a) return;
  const { c, out, t } = a;
  for (const [dt, v] of [[0, 0.8], [0.22, 0.55]] as const) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(70, t + dt); o.frequency.exponentialRampToValueAtTime(40, t + dt + 0.15);
    env(g, t + dt, 0.01, v, 0.18); o.connect(g).connect(out); o.start(t + dt); o.stop(t + dt + 0.3);
  }
}
/** Rising tone while you hold a button; returns a stop function. */
export function riser(secs: number) {
  const a = ready(); if (!a) return () => {};
  const { c, out, t } = a;
  const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
  o.type = 'sawtooth'; o2.type = 'sawtooth'; o2.detune.value = 14;
  o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(420, t + secs);
  o2.frequency.setValueAtTime(90, t); o2.frequency.exponentialRampToValueAtTime(420, t + secs);
  f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(4000, t + secs);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + secs);
  o.connect(f); o2.connect(f); f.connect(g).connect(out); o.start(t); o2.start(t);
  return () => { const n = c.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0.0001, n, 0.04); o.stop(n + 0.3); o2.stop(n + 0.3); };
}
/** Whoosh for big camera moves. */
export function whoosh(secs = 1.6) {
  const a = ready(); if (!a) return;
  const { c, out, t } = a;
  const n = noise(c, secs), f = c.createBiquadFilter(), g = c.createGain();
  f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(2600, t + secs * 0.7);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + secs * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
  n.connect(f).connect(g).connect(out); n.start(t);
}
/** The menu drone: a dark detuned pad with a slow filter sweep. */
export function startDrone() {
  const a = ready(); if (!a || drone) return;
  const { c, out, t } = a;
  const g = c.createGain(), f = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
  f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 6;
  lfo.frequency.value = 0.07; lg.gain.value = 260; lfo.connect(lg).connect(f.frequency);
  const os = [55, 55.4, 82.4, 110.2].map((fr, i) => { const o = c.createOscillator(); o.type = i < 2 ? 'sawtooth' : 'triangle'; o.frequency.value = fr; o.connect(f); o.start(t); return o; });
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 3);
  f.connect(g).connect(out); lfo.start(t);
  drone = { stop: () => { const n = c.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0.0001, n, 0.4); [...os, lfo].forEach((o) => o.stop(n + 2)); drone = null; } };
}
export const stopDrone = () => drone?.stop();
export const buzz = (ms: number | number[]) => { try { if (soundOn) navigator.vibrate?.(ms); } catch { /* no haptics */ } };
