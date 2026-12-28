// Sound (decisions 87–89, 324): an adaptive soundtrack and the effects, synthesised with WebAudio, and recordings of what is
// real in the street: steps, voices, the dumpster's lid, far-off dogs and bells (soundSheet.ts). Until those are loaded, or if
// they never are, the synth stands in for the steps and the rest is silent. Nothing hums or hisses all the time: what you hear
// is always somebody or something, and between two sounds it is quiet. Mixing: music, effects and the world around you, each its own bus into a compressor, a
// shared reverb send, music ducks under big hits. What the world bus carries comes from somewhere (`Place`, hearing.ts) and goes
// through your ears (`ear`). Browsers allow sound only after a tap, so nothing plays until unlock() runs inside one.
import { CUES, SHEET, type Take } from './soundSheet';
import type { Ear, Far, Ground, Pass, Place } from './hearing';
import { type Mood, type Persona, phraseFor } from './babble';

let ctx: AudioContext | null = null;

/**
 * What the sound engine needs from the platform. The browser build uses these defaults; the React Native
 * port swaps in react-native-audio-api (the same Web Audio API on iOS/Android), AsyncStorage-backed
 * settings and the haptics engine (see mobile/src/platform).
 */
/** The game's sound files (scripts/sound): short sounds, the stereo cues, everything people say. */
export type Sheet = 'foley' | 'cues' | 'voices';
export type AudioPlatform = {
  /** A Web Audio context, or null when there is none. */
  makeContext: () => AudioContext | null;
  /** Saved settings ('0' = off). */
  load: (k: string) => string | null;
  save: (k: string, v: string) => void;
  /** Vibration pattern in ms, like navigator.vibrate. */
  vibrate: (ms: number | number[]) => void;
  /** Calls back with true when the app goes to the background, false when it comes back. */
  onHidden: (cb: (hidden: boolean) => void) => void;
  /** Builds the master bus (a compressor where the platform has one). Returns its input. */
  makeMaster?: (c: AudioContext) => AudioNode;
  /** Loads one of the game's recordings (mobile/assets/sound). None: the synth plays everything. */
  recording?: (c: AudioContext, name: Sheet) => Promise<AudioBuffer>;
};
const webPlatform: AudioPlatform = {
  makeContext: () => {
    const AC = typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return AC ? new AC() : null;
  },
  load: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  save: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  vibrate: (ms) => { try { navigator.vibrate?.(ms); } catch { /* no haptics */ } },
  onHidden: (cb) => {
    // Hidden tab or a window without focus: both silence the game.
    const away = () => document.hidden || !document.hasFocus();
    let was = away();
    const check = () => { const now = away(); if (now !== was) { was = now; cb(now); } };
    window.addEventListener('blur', check); window.addEventListener('focus', check); document.addEventListener('visibilitychange', check);
  },
};
let plat: AudioPlatform = webPlatform;
/** Use another platform (React Native). Call before unlock(); re-reads what was saved. */
export function setAudioPlatform(p: AudioPlatform) { plat = p; soundOn = read(KEY); musicOn = read(MKEY); vibrateOn = read(VKEY); soundLevel = readLevel(KEY); musicLevel = readLevel(MKEY); }
let master: GainNode, musicBus: GainNode, musicTone: BiquadFilterNode, duck: GainNode, sfxBus: GainNode, verb: ConvolverNode, verbIn: GainNode;
/** The echo of the music and of the effects: each follows its own slider, mute, muffle and duck, like the sound it belongs to. */
let musicWet: GainNode, musicWetTone: BiquadFilterNode, duckWet: GainNode, sfxWet: GainNode;
/** The street around you: everything on it has a place. `worldTone`: what stands between it and your ears. */
let world: GainNode, worldTone: BiquadFilterNode, worldWet: GainNode, worldWetTone: BiquadFilterNode, tin: GainNode;
/** The music makes room for what you listen to (`hush`). */
let hushed: GainNode, hushedWet: GainNode;
const KEY = 'survive.sound', MKEY = 'survive.music', VKEY = 'survive.vibrate';
const read = (k: string) => plat.load(k) !== '0';
export let soundOn = read(KEY);
export let musicOn = read(MKEY);
/** Vibration has its own switch (interactability pass, Dec 2026): it used to follow the sound switch. */
export let vibrateOn = read(VKEY);
/** Loudness, measured with mobile/test/e2e/listen.cjs (decision 324): a quiet street plays around -33 LUFS, a chase around -27. */
const MASTER_VOL = 1.7, MUSIC_VOL = 0.48, SFX_VOL = 0.85;
/** How loud each is (menu audit, 8), 0.1 to 1 in tenths; 1 is the full mix. Off is the switch above, so turning it on again
 *  brings back the loudness you had. */
const levelKey = (k: string) => `${k}.level`;
const readLevel = (k: string) => { const v = Number(plat.load(levelKey(k)) || 1); return v >= 0.1 && v <= 1 ? v : 1; };
export let soundLevel = readLevel(KEY);
export let musicLevel = readLevel(MKEY);
/** The slider's middle should sound like half: loudness goes with the square. */
const musicGain = () => (musicOn ? MUSIC_VOL * musicLevel ** 2 : 0), soundGain = () => (soundOn ? SFX_VOL * soundLevel ** 2 : 0);
/** The same for their echoes, which were mixed at full loudness. */
const musicEcho = () => (musicOn ? musicLevel ** 2 : 0), soundEcho = () => (soundOn ? soundLevel ** 2 : 0);
const setMusicBus = (secs: number) => { if (!ctx) return; musicBus.gain.setTargetAtTime(musicGain(), ctx.currentTime, secs); musicWet.gain.setTargetAtTime(musicEcho(), ctx.currentTime, secs); };
const setSoundBus = () => { if (!ctx) return; sfxBus.gain.setTargetAtTime(soundGain(), ctx.currentTime, 0.05); sfxWet.gain.setTargetAtTime(soundEcho(), ctx.currentTime, 0.05); };

/** A dark hall, rendered once: stereo noise that dies away, its highs first, as they do between real walls. */
function impulse(c: AudioContext, secs = 2.4) {
  const n = Math.floor(c.sampleRate * secs), b = c.createBuffer(2, n, c.sampleRate);
  // Filled with copyToChannel: works the same on browsers and on react-native-audio-api's native buffers.
  for (let ch = 0; ch < 2; ch++) {
    const d = new Float32Array(n);
    // Two gentle filters one after the other, closing from 5 kHz to 600 Hz as the echo ages.
    for (let i = 0, y = 0, z = 0; i < n; i++) { const k = i / n, a = 1 - Math.exp((-2 * Math.PI * 5000 * 0.12 ** Math.min(1, k * 2.5)) / c.sampleRate); y += a * ((Math.random() * 2 - 1) - y); z += a * (y - z); d[i] = z * Math.min(1, i / (0.012 * c.sampleRate)) * Math.pow(1 - k, 3.6); }
    b.copyToChannel(d, ch);
  }
  return b;
}
/**
 * The last thing before the speaker: no sound is ever cut off flat. `drive`: how much louder it makes everything; `clean`: up to
 * this level (after the drive) nothing changes, above it louder and louder sounds come closer to full scale without reaching it.
 */
export function softTop(c: AudioContext, drive: number, clean: number): AudioNode {
  // A curve only sees -1..1, and a big hit on top of a chase is louder than that: it is made quieter going in.
  const WIDE = 5, n = 8193, curve = new Float32Array(n), into = c.createGain(), ws = c.createWaveShaper(), room = 0.98 - clean;
  for (let i = 0; i < n; i++) { const x = ((i / (n - 1)) * 2 - 1) * WIDE * drive, a = Math.abs(x); curve[i] = Math.sign(x) * (a <= clean ? a : clean + room * Math.tanh((a - clean) / room)); }
  into.gain.value = 1 / WIDE; ws.curve = curve;
  into.connect(ws).connect(c.destination);
  return into;
}
export function unlock() {
  if (ctx) { void ctx.resume(); return; }
  ctx = plat.makeContext();
  if (!ctx) return;
  const c = ctx;
  master = c.createGain(); master.gain.value = MASTER_VOL;
  if (plat.makeMaster) master.connect(plat.makeMaster(c));
  else {
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    master.connect(comp).connect(softTop(c, 1, 0.8));
  }
  verb = c.createConvolver(); verb.buffer = impulse(c); verbIn = c.createGain(); verbIn.gain.value = 1;
  const verbOut = c.createGain(); verbOut.gain.value = 0.32; verbIn.connect(verb).connect(verbOut).connect(master);
  const gain = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g; }, tone = () => { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 18000; f.Q.value = 0.5; return f; };
  duck = gain(); musicTone = tone(); musicBus = gain(musicGain()); hushed = gain();
  musicBus.connect(musicTone).connect(duck).connect(hushed).connect(master);
  musicWet = gain(musicEcho()); musicWetTone = tone(); duckWet = gain(); hushedWet = gain(); musicWet.connect(musicWetTone).connect(duckWet).connect(hushedWet).connect(verbIn);
  sfxBus = gain(soundGain()); sfxBus.connect(master);
  sfxWet = gain(soundEcho()); sfxWet.connect(verbIn);
  world = gain(EARS.street.world); worldTone = tone(); world.connect(worldTone).connect(sfxBus);
  worldWet = gain(EARS.street.world); worldWetTone = tone(); worldWet.connect(worldWetTone).connect(sfxWet);
  tin = gain(0); const box = c.createConvolver(), boxOut = gain(0.5); box.buffer = tinImpulse(c); tin.connect(box).connect(boxOut).connect(sfxBus);
  listening = null; loadSheets(c);
  // Save battery: no sound and no scheduling while the tab is hidden.
  plat.onHidden((hidden) => { if (!ctx) return; away = hidden; if (hidden) { void ctx.suspend(); clearInterval(timer); timer = 0; } else { void ctx.resume(); keepTime(); } });
}
// ---------- rain on the dumpster lid ----------
let lidSrc: AudioBufferSourceNode | null = null, lidGain: GainNode | null = null, lidLevel = 0;
/** Is the lid-rain loop running? */
export const lidRainPlaying = () => lidSrc !== null;
/**
 * Rain drumming on the lid while you hide in a dumpster. Call every frame with the rain's strength (0..1) and 0 when it is
 * not raining or you are not under a lid: the loop runs only while `rain` is above 0. The gain is rescheduled only when the level changes by more than 0.01.
 */
export function lidRain(rain: number) {
  if (!ctx) return;
  if (rain <= 0) {
    if (lidSrc) { const s = lidSrc, g = lidGain!; g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); try { s.stop(ctx.currentTime + 0.4); } catch { /* already stopped */ } lidSrc = null; lidGain = null; lidLevel = 0; }
    return;
  }
  const level = soundOn ? 0.1 + 0.25 * Math.min(1, rain) : 0;
  if (!lidSrc) {
    const c = ctx, n = noise(c), hp = c.createBiquadFilter(), bp = c.createBiquadFilter(), g = c.createGain();
    hp.type = 'highpass'; hp.frequency.value = 900; bp.type = 'peaking'; bp.frequency.value = 2600; bp.Q.value = 0.8; bp.gain.value = 6;
    g.gain.value = 0; n.connect(hp).connect(bp).connect(g).connect(sfxBus); g.connect(tin); n.start();
    lidSrc = n; lidGain = g; lidLevel = -1;
  }
  // Schedule a gain change only when the level really moved: this is called every frame.
  if (Math.abs(level - lidLevel) > 0.01) { lidGain!.gain.setTargetAtTime(level, ctx.currentTime, 0.25); lidLevel = level; }
}
export function toggleSound() {
  soundOn = !soundOn;
  plat.save(KEY, soundOn ? '1' : '0');
  setSoundBus();
  return soundOn;
}
export function toggleVibrate() {
  vibrateOn = !vibrateOn;
  plat.save(VKEY, vibrateOn ? '1' : '0');
  if (vibrateOn) plat.vibrate(18);
  return vibrateOn;
}
export function toggleMusic() {
  musicOn = !musicOn;
  plat.save(MKEY, musicOn ? '1' : '0');
  setMusicBus(0.3);
  return musicOn;
}
/** The two volume sliders: 0 is off, anything else also turns it on. */
export function setSoundLevel(v: number) {
  const n = tenth(v);
  if (n) { soundLevel = n; plat.save(levelKey(KEY), String(n)); }
  if (!!n !== soundOn) toggleSound(); else setSoundBus();
}
export function setMusicLevel(v: number) {
  const n = tenth(v);
  if (n) { musicLevel = n; plat.save(levelKey(MKEY), String(n)); }
  if (!!n !== musicOn) toggleMusic(); else setMusicBus(0.1);
}
const tenth = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 10) / 10;
/** The synth's effects are written at their full height: half of it leaves the loudest of them room below full scale. */
const FX_VOL = 0.5;
type Out = { c: AudioContext; out: AudioNode; t: number };
const ready = (wet = 0.25): Out | null => {
  if (!ctx || !soundOn || ctx.state !== 'running') return null;
  const g = ctx.createGain(); g.gain.value = FX_VOL; g.connect(sfxBus);
  if (wet > 0) { const s = ctx.createGain(); s.gain.value = wet; g.connect(s).connect(sfxWet); }
  return { c: ctx, out: g, t: ctx.currentTime };
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
let noiseBuf: AudioBuffer | null = null;
function noise(c: AudioContext) {
  if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = new Float32Array(noiseBuf.length); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noiseBuf.copyToChannel(d, 0); }
  const n = c.createBufferSource(); n.buffer = noiseBuf; n.loopStart = Math.random(); n.loop = true; return n;
}
const env = (g: GainNode, t: number, a: number, peak: number, rel: number) => {
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + rel);
};
function tone(o: Out, at: number, f: number, type: OscillatorType, peak: number, a: number, rel: number, glide?: number) {
  const { c, out } = o, osc = c.createOscillator(), g = c.createGain();
  osc.type = type; osc.frequency.setValueAtTime(f, at); if (glide) osc.frequency.exponentialRampToValueAtTime(glide, at + a + rel);
  env(g, at, a, peak, rel); osc.connect(g).connect(out); osc.start(at); osc.stop(at + a + rel + 0.05);
}
/** Filtered noise burst. */
function hiss(o: Out, at: number, type: BiquadFilterType, f: number, q: number, peak: number, a: number, rel: number, f2?: number) {
  const { c, out } = o, n = noise(c), fl = c.createBiquadFilter(), g = c.createGain();
  fl.type = type; fl.frequency.setValueAtTime(f, at); fl.Q.value = q; if (f2) fl.frequency.exponentialRampToValueAtTime(f2, at + a + rel);
  env(g, at, a, peak, rel); n.connect(fl).connect(g).connect(out); n.start(at); n.stop(at + a + rel + 0.05);
}
const duckMusic = (depth = 0.35, secs = 0.9) => { if (!ctx) return; const t = ctx.currentTime; for (const { gain } of [duck, duckWet]) { gain.cancelScheduledValues(t); gain.setTargetAtTime(depth, t, 0.02); gain.setTargetAtTime(1, t + 0.15, secs / 3); } };

// ---------- cinematic cues ----------
export function boom(size = 1) {
  const o = ready(0.35); if (!o) return;
  duckMusic(0.4);
  tone(o, o.t, 110, 'sine', 0.9 * size, 0.008, 1.1, 30);
  hiss(o, o.t, 'lowpass', 1800, 0.7, 0.25 * size, 0.004, 0.5, 120);
}
export function tick(pitch = 1, vol = 0.045) { const o = ready(0.05); if (o) tone(o, o.t, 1400 * pitch + rnd(0, 300), 'square', vol, 0.002, 0.03); }
export function glitch() {
  const o = ready(0.15); if (!o) return;
  for (let i = 0; i < 5; i++) hiss(o, o.t + i * 0.035, 'bandpass', rnd(700, 3500), 4, 0.3, 0.002, 0.025);
  tone(o, o.t, rnd(80, 160), 'square', 0.08, 0.002, 0.12);
}
export function alarm() {
  const o = ready(0.3); if (!o) return;
  for (let i = 0; i < 4; i++) { tone(o, o.t + i * 0.36, 660, 'sawtooth', 0.07, 0.02, 0.16); tone(o, o.t + i * 0.36 + 0.18, 880, 'sawtooth', 0.07, 0.02, 0.16); }
}
export function heartbeat(v = 1) {
  const o = ready(0.05); if (!o) return;
  tone(o, o.t, 70, 'sine', 0.5 * v, 0.014, 0.18, 40); tone(o, o.t + 0.22, 66, 'sine', 0.34 * v, 0.014, 0.18, 38);
}
export function riser(secs: number) {
  const o = ready(0.3); if (!o) return () => {};
  const { c, out, t } = o, f = c.createBiquadFilter(), g = c.createGain();
  const os = [0, 14].map((d) => { const x = c.createOscillator(); x.type = 'sawtooth'; x.detune.value = d; x.frequency.setValueAtTime(90, t); x.frequency.exponentialRampToValueAtTime(420, t + secs); x.connect(f); x.start(t); return x; });
  f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(4000, t + secs);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + secs); f.connect(g).connect(out);
  return () => { const n = c.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0.0001, n, 0.04); os.forEach((x) => x.stop(n + 0.3)); };
}
/** A flashlight switching on nearby (decision 100): a sharp plastic click and a faint electric hum swell. */
export function torchClick(near = 1) {
  const o = ready(0.12); if (!o) return;
  const v = Math.max(0.25, Math.min(1, near));
  hiss(o, o.t, 'highpass', 3500, 0.8, 0.22 * v, 0.001, 0.02);
  tone(o, o.t, 2600 + rnd(0, 300), 'square', 0.05 * v, 0.001, 0.015);
  tone(o, o.t + 0.01, 120, 'sawtooth', 0.012 * v, 0.08, 0.25);
}
/** A local about to call you in (decision 103): two quick rising stabs, an uneasy "hey?". */
export function warnSting() {
  const o = ready(0.25); if (!o) return;
  duckMusic(0.55, 0.6);
  tone(o, o.t, 392, 'triangle', 0.12, 0.004, 0.18, 466);
  tone(o, o.t + 0.16, 466, 'triangle', 0.14, 0.004, 0.32, 554);
  hiss(o, o.t + 0.16, 'bandpass', 1800, 3, 0.05, 0.003, 0.12);
}
/** Smoke bomb (decision 175): a dull pop, a fizzing fuse and the long hiss of the cloud rolling out (about 3 s). */
export function smokeBomb() {
  const o = ready(0.45); if (!o) return;
  duckMusic(0.5, 1.4);
  tone(o, o.t, 150, 'sine', 0.7, 0.004, 0.32, 45);
  hiss(o, o.t, 'lowpass', 900, 0.8, 0.5, 0.004, 0.18, 200);
  hiss(o, o.t + 0.02, 'highpass', 5200, 0.7, 0.07, 0.01, 0.35);
  hiss(o, o.t + 0.05, 'bandpass', 2600, 0.9, 0.2, 0.25, 2.7, 380);
  hiss(o, o.t + 0.25, 'lowpass', 600, 0.5, 0.14, 0.6, 2.2, 160);
}
export function whoosh(secs = 1.6) { const o = ready(0.3); if (o) hiss(o, o.t, 'bandpass', 200, 1.2, 0.3, secs * 0.6, secs * 0.4, 2600); }
export function sting() {
  const o = ready(0.35); if (!o) return;
  for (const f of [233, 311, 466]) tone(o, o.t, f, 'triangle', 0.14, 0.005, 0.7);
  boom(0.7);
}
/**
 * Escaped (playtest feedback: "more celebratory"): a full fanfare in D major, about six seconds.
 * Brass-like stacked saws through an opening filter play I–IV–V–I in a pickup rhythm over timpani hits,
 * a cymbal swell crashes into the last chord, and a sparkle arpeggio runs up through it.
 */
export function fanfare() {
  const o = ready(0.45); if (!o) return;
  duckMusic(0.2, 3);
  const { c, out, t } = o;
  const brass = (at: number, notes: number[], len: number, peak = 0.05) => {
    const f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.Q.value = 2; f.frequency.setValueAtTime(500, at); f.frequency.exponentialRampToValueAtTime(5200, at + 0.08); f.frequency.exponentialRampToValueAtTime(1800, at + len);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.03); g.gain.setTargetAtTime(peak * 0.6, at + 0.08, 0.15); g.gain.setTargetAtTime(0.0001, at + len, 0.12);
    f.connect(g).connect(out);
    for (const n of notes) for (const d of [-7, 7]) { const x = c.createOscillator(); x.type = 'sawtooth'; x.frequency.value = midi(n); x.detune.value = d; x.connect(f); x.start(at); x.stop(at + len + 0.8); }
  };
  const timp = (at: number, n: number, v = 0.6) => tone(o, at, midi(n), 'sine', v, 0.004, 0.7, midi(n) * 0.8);
  // Pickup: da-da-da DAAA on D, then IV and V, then the home chord, held.
  const D = [62, 66, 69, 74], G = [62, 67, 71, 74], A = [61, 64, 69, 73], D2 = [62, 66, 69, 74, 78];
  const b = 0.16;
  brass(t, [62, 69], b * 0.8); brass(t + b, [62, 69], b * 0.8); brass(t + b * 2, [62, 69], b * 0.8);
  brass(t + b * 3, D, 0.9, 0.06); timp(t + b * 3, 38, 0.8);
  brass(t + b * 3 + 0.95, G, 0.45); timp(t + b * 3 + 0.95, 43);
  brass(t + b * 3 + 1.45, A, 0.45); timp(t + b * 3 + 1.45, 45);
  const end = t + b * 3 + 2.0;
  // Timpani roll into the last chord.
  for (let i = 0; i < 8; i++) timp(end - 0.4 + i * 0.05, 38, 0.15 + i * 0.04);
  brass(end, D2, 3.2, 0.07); timp(end, 38, 1); boom(0.5);
  // Cymbal: a swell that crashes on the downbeat, then rings.
  hiss(o, end - 0.6, 'highpass', 5000, 0.5, 0.18, 0.6, 0.01);
  hiss(o, end, 'highpass', 4200, 0.4, 0.28, 0.004, 2.6);
  // Sparkle: a fast arpeggio up through the chord, twice.
  [74, 78, 81, 86, 90, 93, 98].forEach((n, i) => { tone(o, end + 0.05 + i * 0.06, midi(n), 'triangle', 0.07, 0.003, 0.5); tone(o, end + 0.9 + i * 0.05, midi(n), 'sine', 0.04, 0.003, 0.6); });
  setTimeout(() => chime([1175, 1480, 1760, 2349]), (end - t + 0.4) * 1000);
}
/**
 * Level up (decision 171): a quick riser sucks the air in, then a sub drop and a bright major stab land with the burst,
 * a sparkle runs up the octave and a last chime rings out over the three skills. `v` scales it (a queued pick is smaller).
 */
export function levelUp(v = 1) {
  const o = ready(0.4); if (!o) return;
  duckMusic(0.25, 1.6);
  const { t } = o, hit = t + 0.32 * v;
  hiss(o, t, 'bandpass', 400, 1.5, 0.12 * v, 0.3 * v, 0.04, 5200);
  tone(o, t, 220, 'sawtooth', 0.04 * v, 0.28 * v, 0.06, 880);
  tone(o, hit, 98, 'sine', 0.8 * v, 0.006, 0.9, 41);
  hiss(o, hit, 'lowpass', 3000, 0.7, 0.35 * v, 0.003, 0.45, 160);
  for (const f of [523, 659, 784, 1047]) { tone(o, hit, f, 'sawtooth', 0.035 * v, 0.004, 0.55); tone(o, hit, f, 'triangle', 0.08 * v, 0.004, 0.9); }
  [1047, 1319, 1568, 2093, 2637, 3136].forEach((f, i) => tone(o, hit + 0.12 + i * 0.045, f, 'sine', 0.05 * v, 0.003, 0.45));
  hiss(o, hit, 'highpass', 6000, 0.5, 0.12 * v, 0.004, 1.2);
  [1568, 2093].forEach((f, i) => tone(o, hit + 0.62 + i * 0.09, f, 'triangle', 0.07 * v, 0.004, 0.9));
}
/**
 * An epic (or legendary) implant drops on the level-up slot machine (owner QA, Dec 2026): a neon power-up. A bright
 * shimmer sweeps up into a detuned stab with a sub hit under it, then a glassy arpeggio rings out and hums like a neon
 * tube switching on. Legendary is a fifth higher, longer and louder.
 */
export function epicDrop(legendary = false) {
  const o = ready(0.5); if (!o) return;
  duckMusic(0.25, 1.4);
  const { t } = o, k = legendary ? 1.5 : 1, v = legendary ? 1.2 : 1, hit = t + 0.14;
  hiss(o, t, 'bandpass', 1200, 4, 0.1 * v, 0.13, 0.05, 9000);
  tone(o, t, 440 * k, 'sawtooth', 0.03 * v, 0.12, 0.05, 1760 * k);
  tone(o, hit, 73, 'sine', 0.7 * v, 0.005, 0.7, 36);
  for (const f of [523, 659, 784]) for (const d of [0.996, 1.004]) tone(o, hit, f * k * d, 'sawtooth', 0.03 * v, 0.004, 0.6);
  [1047, 1319, 1568, 2093, 2637].forEach((f, i) => { tone(o, hit + 0.08 + i * 0.06, f * k, 'triangle', 0.09 * v, 0.003, 0.8); tone(o, hit + 0.08 + i * 0.06, f * k * 2, 'sine', 0.025 * v, 0.003, 0.5); });
  // The neon hum: a low square buzz with a flicker in its gain, under the ring-out.
  tone(o, hit + 0.1, 120, 'square', 0.018 * v, 0.02, legendary ? 1.6 : 1.1);
  tone(o, hit + 0.1, 240, 'square', 0.008 * v, 0.02, legendary ? 1.6 : 1.1);
  hiss(o, hit, 'highpass', 7000, 0.5, 0.1 * v, 0.004, legendary ? 1.6 : 1.1);
}
export function chime(steps = [784, 988, 1175, 1568]) { const o = ready(0.45); if (o) steps.forEach((f, i) => { tone(o, o.t + i * 0.07, f, 'triangle', 0.14, 0.004, 0.7); tone(o, o.t + i * 0.07, f * 2, 'sine', 0.03, 0.004, 0.4); }); }
/** The pickup blip (decision 170): `step` climbs a pentatonic ladder, so gains in a row sound like running up stairs. */
const LADDER = [0, 2, 4, 7, 9];
export function pickup(step = 0, vol = 1) {
  const o = ready(0.12);
  if (!o) return;
  const semis = 12 * Math.floor(step / LADDER.length) + LADDER[step % LADDER.length], f = 587 * Math.pow(2, semis / 12);
  tone(o, o.t, f, 'triangle', 0.1 * vol, 0.002, 0.16);
  tone(o, o.t + 0.045, f * 1.5, 'sine', 0.05 * vol, 0.002, 0.2);
}
export function relief() { const o = ready(0.4); if (o) { tone(o, o.t, 440, 'triangle', 0.1, 0.03, 1.1, 294); tone(o, o.t + 0.1, 330, 'triangle', 0.08, 0.03, 1.1, 220); } }
/** A hunter's radio keying up nearby: a crackle of static and a short roger beep (QA round, Dec 2026). */
export function squelch() {
  const o = ready(0.08); if (!o) return;
  hiss(o, o.t, 'bandpass', 2200, 1.4, 0.16, 0.004, 0.09, 1400);
  tone(o, o.t + 0.05, 1320, 'square', 0.035, 0.003, 0.06);
}
export function radar() { const o = ready(0.5); if (o) for (let i = 0; i < 3; i++) tone(o, o.t + i * 0.32, 1250 - i * 120, 'sine', 0.15 - i * 0.04, 0.003, 0.3); }
export function clock() { const o = ready(0); if (o) tone(o, o.t, 2100, 'square', 0.022, 0.001, 0.02); }
export function slam() { const o = ready(0.3); if (!o) return; for (const f of [180, 271, 397]) tone(o, o.t, f, 'square', 0.045, 0.002, 0.35); boom(0.5); }
export function triumph() { const o = ready(0.5); if (o) [262, 330, 392, 523, 659].forEach((f, i) => tone(o, o.t + i * 0.09, f, i % 2 ? 'triangle' : 'sawtooth', 0.06, 0.05, 2.2)); }
export function flatline() {
  [0, 0.9, 2.1, 3.8].forEach((d, i) => setTimeout(() => heartbeat(1 - i * 0.22), d * 1000));
  setTimeout(() => { const o = ready(0.4); if (o) tone(o, o.t, 880, 'sine', 0.05, 0.05, 1.6); }, 4600);
}
export const buzz = (ms: number | number[]) => { if (vibrateOn) plat.vibrate(ms); };

// ---------- effects for everything you do (decision 89) ----------
type Fx = (o: Out) => void;
const FX: Record<string, Fx> = {
  // UI
  tap: (o) => { tone(o, o.t, 1800, 'sine', 0.05, 0.001, 0.04, 1400); hiss(o, o.t, 'highpass', 5000, 0.7, 0.03, 0.001, 0.02); },
  open: (o) => { tone(o, o.t, 520, 'triangle', 0.06, 0.004, 0.09, 780); tone(o, o.t + 0.05, 1040, 'sine', 0.03, 0.002, 0.08); },
  close: (o) => tone(o, o.t, 700, 'triangle', 0.05, 0.004, 0.08, 420),
  locked: (o) => { tone(o, o.t, 180, 'square', 0.04, 0.002, 0.07); tone(o, o.t + 0.08, 150, 'square', 0.04, 0.002, 0.09); },
  paper: (o) => { hiss(o, o.t, 'bandpass', 3000, 0.8, 0.12, 0.01, 0.12, 1800); hiss(o, o.t + 0.1, 'bandpass', 2400, 0.8, 0.08, 0.01, 0.1); },
  cards: (o) => { for (let i = 0; i < 3; i++) hiss(o, o.t + i * 0.05, 'highpass', 3500, 0.7, 0.12, 0.002, 0.05); },
  toast: (o) => tone(o, o.t, 1320, 'sine', 0.025, 0.003, 0.12),
  speed: (o) => tone(o, o.t, 900, 'triangle', 0.04, 0.002, 0.06),
  // Body and places
  drink: (o) => { hiss(o, o.t, 'bandpass', 900, 3, 0.12, 0.05, 0.5, 500); for (let i = 0; i < 3; i++) tone(o, o.t + 0.15 + i * 0.22, rnd(180, 230), 'sine', 0.12, 0.005, 0.08, 120); },
  tap_water: (o) => { tone(o, o.t, 2400, 'square', 0.02, 0.001, 0.05, 1600); hiss(o, o.t + 0.05, 'bandpass', 1400, 1.5, 0.14, 0.08, 0.7, 900); },
  eat: (o) => { for (let i = 0; i < 4; i++) hiss(o, o.t + i * 0.13 + rnd(0, 0.03), 'bandpass', rnd(1500, 2600), 2, 0.2, 0.002, 0.06); },
  slurp: (o) => { hiss(o, o.t, 'bandpass', 700, 4, 0.12, 0.08, 0.35, 1500); tone(o, o.t + 0.4, 200, 'sine', 0.08, 0.01, 0.1, 140); },
  rummage: (o) => { tone(o, o.t, 95, 'square', 0.1, 0.002, 0.18, 70); for (let i = 0; i < 6; i++) hiss(o, o.t + 0.1 + i * 0.09 + rnd(0, 0.04), 'bandpass', rnd(600, 2200), 2, 0.16, 0.003, 0.07); },
  lid: (o) => { tone(o, o.t, 120, 'square', 0.14, 0.002, 0.2, 80); hiss(o, o.t, 'lowpass', 900, 1, 0.25, 0.002, 0.18); },
  cloth: (o) => { for (let i = 0; i < 3; i++) hiss(o, o.t + i * 0.12, 'bandpass', rnd(2000, 4000), 1, 0.13, 0.04, 0.12); },
  mirror: (o) => { FX.cloth(o); tone(o, o.t + 0.35, 1568, 'sine', 0.05, 0.003, 0.5); tone(o, o.t + 0.42, 2093, 'sine', 0.04, 0.003, 0.6); },
  sleep: (o) => { tone(o, o.t, 392, 'sine', 0.06, 0.3, 1.2, 330); tone(o, o.t + 0.25, 294, 'sine', 0.05, 0.3, 1.4, 262); },
  wake: (o) => { tone(o, o.t, 330, 'triangle', 0.06, 0.05, 0.3, 440); tone(o, o.t + 0.15, 494, 'triangle', 0.05, 0.05, 0.4); },
  door: (o) => { tone(o, o.t, rnd(240, 300), 'sawtooth', 0.025, 0.08, 0.25, 180); tone(o, o.t + 0.28, 90, 'square', 0.08, 0.002, 0.12, 60); },
  hop: (o) => { hiss(o, o.t, 'bandpass', 600, 1, 0.2, 0.08, 0.25, 2200); tone(o, o.t + 0.32, 140, 'square', 0.1, 0.002, 0.1, 90); hiss(o, o.t + 0.32, 'lowpass', 600, 1, 0.2, 0.002, 0.08); },
  phone: (o) => { [[697, 1209], [770, 1336], [852, 1477], [941, 1336]].forEach(([a, b], i) => { tone(o, o.t + i * 0.13, a, 'sine', 0.05, 0.003, 0.09); tone(o, o.t + i * 0.13, b, 'sine', 0.05, 0.003, 0.09); }); tone(o, o.t + 0.7, 425, 'sine', 0.05, 0.01, 0.5); },
  board: (o) => FX.paper(o),
  shop: (o) => { tone(o, o.t, 2637, 'sine', 0.06, 0.002, 0.5); tone(o, o.t + 0.12, 3136, 'sine', 0.05, 0.002, 0.6); },
  dryer: (o) => { tone(o, o.t, 55, 'sawtooth', 0.06, 0.2, 0.9); hiss(o, o.t, 'lowpass', 400, 1, 0.12, 0.2, 0.8); tone(o, o.t + 1.1, 150, 'square', 0.1, 0.002, 0.15, 90); },
  news: (o) => FX.paper(o),
  coin: (o) => { tone(o, o.t, 988, 'square', 0.05, 0.002, 0.08); tone(o, o.t + 0.08, 1319, 'square', 0.05, 0.002, 0.3); },
  gift: (o) => { tone(o, o.t, 659, 'triangle', 0.08, 0.004, 0.25); tone(o, o.t + 0.1, 880, 'triangle', 0.08, 0.004, 0.4); tone(o, o.t + 0.2, 1319, 'sine', 0.04, 0.004, 0.5); },
  no: (o) => { tone(o, o.t, 330, 'triangle', 0.07, 0.004, 0.15, 260); tone(o, o.t + 0.14, 247, 'triangle', 0.07, 0.004, 0.25, 196); },
  bad: (o) => { tone(o, o.t, 160, 'sawtooth', 0.06, 0.01, 0.35, 90); hiss(o, o.t, 'lowpass', 500, 1, 0.08, 0.01, 0.3); },
  love: (o) => { [523, 659, 784].forEach((f, i) => tone(o, o.t + i * 0.08, f, 'triangle', 0.07, 0.004, 0.5)); },
  pickup: (o) => chimeAt(o),
  joker: (o) => { FX.cards(o); tone(o, o.t + 0.1, 523, 'triangle', 0.08, 0.004, 0.4, 1047); },
  // Travel
  gate: (o) => { hiss(o, o.t, 'bandpass', 300, 1, 0.2, 0.4, 0.6, 1400); },
  // A station: two notes, then the train rolls. `rails` keeps it rolling until the next one.
  subway: (o) => { FX.station(o); FX.rails({ ...o, t: o.t + 0.5 }); },
  station: (o) => { tone(o, o.t, 659, 'sine', 0.07, 0.01, 0.25); tone(o, o.t + 0.25, 523, 'sine', 0.07, 0.01, 0.35); },
  rails: (o) => { tone(o, o.t, 48, 'sawtooth', 0.12, 0.4, 1.6); hiss(o, o.t, 'lowpass', 300, 1, 0.25, 0.4, 1.6, 900); for (let i = 0; i < 4; i++) tone(o, o.t + 0.4 + i * 0.32, 70, 'square', 0.06, 0.002, 0.06); },
  lift: (o) => { tone(o, o.t, 140, 'square', 0.08, 0.002, 0.1); tone(o, o.t + 0.3, 50, 'sawtooth', 0.1, 0.3, 1.2, 85); hiss(o, o.t + 0.3, 'lowpass', 500, 1, 0.12, 0.3, 1.2); },
  // Pigeons (decision 152): a soft, throaty three-part coo, and wings clapping as a flock takes off.
  coo: (o) => {
    const k = rnd(0.9, 1.12);
    tone(o, o.t, 300 * k, 'sine', 0.045, 0.04, 0.12, 345 * k);
    tone(o, o.t + 0.18, 365 * k, 'sine', 0.055, 0.06, 0.34, 285 * k);
    for (let i = 0; i < 4; i++) tone(o, o.t + 0.2 + i * 0.07, 182 * k, 'triangle', 0.012, 0.02, 0.05);
    tone(o, o.t + 0.62, 295 * k, 'sine', 0.03, 0.04, 0.2, 262 * k);
  },
  flutter: (o) => { for (let i = 0; i < 10; i++) hiss(o, o.t + i * 0.055 + rnd(0, 0.02), 'bandpass', rnd(1100, 2400), 1.4, 0.09 * (1 - i / 14), 0.003, 0.04); },
  // Traffic (decision 188): a two-note car horn, a tyre screech, and a car alarm's rising whoop.
  honk: (o) => { const k = rnd(0.94, 1.06); for (const f of [392, 494]) tone(o, o.t, f * k, 'sawtooth', 0.045, 0.01, 0.38); hiss(o, o.t, 'bandpass', 900, 2, 0.03, 0.01, 0.36); },
  screech: (o) => { tone(o, o.t, 2300, 'sawtooth', 0.025, 0.02, 0.5, 1700); hiss(o, o.t, 'bandpass', 3200, 3, 0.12, 0.02, 0.5, 2200); },
  alarm: (o) => { for (let i = 0; i < 4; i++) tone(o, o.t + i * 0.3, 700, 'square', 0.04, 0.01, 0.28, 1500); },
  van: (o) => { tone(o, o.t, 95, 'square', 0.16, 0.002, 0.2, 60); hiss(o, o.t, 'lowpass', 800, 1, 0.3, 0.002, 0.2); tone(o, o.t + 0.4, 45, 'sawtooth', 0.12, 0.4, 1.4, 70); },
};
function chimeAt(o: Out) { [784, 988, 1175, 1568].forEach((f, i) => tone(o, o.t + i * 0.07, f, 'triangle', 0.13, 0.004, 0.7)); }
/** Play a named effect, with a little random variation so repeats never sound identical. */
const lastFx = new Map<string, number>();
/** One effect. The same one twice within 60 ms plays once (a button's own sound and the action's). */
export function sfx(name: string, wet = 0.2) {
  const f = FX[name] as Fx | undefined; if (!f) return;
  const now = Date.now(); if (now - (lastFx.get(name) ?? 0) < 60) return; lastFx.set(name, now);
  const o = ready(wet); if (o) f(o);
}

// ---------- recordings ----------
/** The short recordings, cut from the sheet: takes of each sound. Empty until the sheet is loaded. */
let takes: Partial<Record<Take, AudioBuffer[]>> = {};
const lastTake: Partial<Record<Take, number>> = {};
/** The voices stay on their sheet: `from` is where its click stands in it (seconds). */
let voices: { sheet: AudioBuffer; from: number } | null = null;
export const recordingsReady = () => !!takes.boots && !!voices;
/** The click that opens a sheet: how far this decoder has shifted it (samples). */
function clickIn(x: Float32Array, sr: number) { let top = 0; for (let i = 0; i < sr * 0.4; i++) if (Math.abs(x[i]) > Math.abs(x[top])) top = i; return top; }
function loadSheets(c: AudioContext) {
  const cut = (name: 'foley' | 'cues', spots: Partial<Record<Take, [number, number][]>>) => plat.recording?.(c, name).then((sheet) => {
    const sides = Array.from({ length: sheet.numberOfChannels }, (_, i) => sheet.getChannelData(i)), sr = sheet.sampleRate, top = clickIn(sides[0], sr), out: typeof takes = {};
    for (const [k, all] of Object.entries(spots) as [Take, [number, number][]][]) out[k] = all.map(([at, secs]) => {
      const n = Math.floor(secs * sr), from = top + Math.round(at * sr), b = c.createBuffer(sides.length, n, sr);
      sides.forEach((x, i) => b.copyToChannel(new Float32Array(x.subarray(from, from + n)), i));
      return b;
    });
    if (c === ctx) takes = { ...takes, ...out };
  }).catch(() => { /* the synth goes on */ });
  void cut('foley', SHEET); void cut('cues', CUES);
  void plat.recording?.(c, 'voices').then((sheet) => { if (c === ctx) voices = { sheet, from: clickIn(sheet.getChannelData(0), sheet.sampleRate) / sheet.sampleRate }; }).catch(() => { /* nobody speaks */ });
}
type Playing = { /** Where it is; none: at your own ears. */ place?: Place | null; /** The side it has moved to by its end. */ to?: number; gain?: number; /** 1 = as recorded; every time a little different unless `exact`. */ rate?: number; wet?: number; exact?: boolean; at?: number };
/** Plays one take of a recording, never the same one twice running. False while there is none. */
function take(k: Take, p: Playing = {}): boolean {
  const all = takes[k];
  if (!ctx || !soundOn || ctx.state !== 'running' || !all?.length) return false;
  let i = Math.floor(Math.random() * all.length);
  if (all.length > 1 && i === lastTake[k]) i = (i + 1) % all.length;
  lastTake[k] = i;
  const c = ctx, n = c.createBufferSource(), at = c.currentTime + (p.at ?? 0);
  n.buffer = all[i]; n.playbackRate.value = (p.rate ?? 1) * (p.exact ? 1 : rnd(0.94, 1.06));
  n.connect(p.place ? placed(c, p.place, (p.gain ?? 1) * (p.exact ? 1 : rnd(0.85, 1.1)), p.wet, p.to === undefined ? undefined : { side: p.to, at: at + all[i].duration }) : own(c, (p.gain ?? 1) * (p.exact ? 1 : rnd(0.88, 1.08)), p.wet));
  n.start(at);
  return true;
}
/** The way in for a sound out in the world: its loudness, its side, the wall in front of it and the street's echo. */
function placed(c: AudioContext, p: Place, gain: number, wet = 0.1, to?: { side: number; at: number }): AudioNode {
  const g = c.createGain(), pan = c.createStereoPanner(), s = c.createGain();
  g.gain.value = gain * p.gain; pan.pan.value = p.pan; s.gain.value = wet * (0.35 + 1.3 * p.far);
  if (to) { pan.pan.setValueAtTime(p.pan, c.currentTime); pan.pan.linearRampToValueAtTime(to.side, to.at); }
  g.connect(pan); pan.connect(world); pan.connect(s).connect(worldWet);
  if (p.dull <= 0.02) return g;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 9000 * 0.07 ** p.dull; f.Q.value = 0.5; f.connect(g);
  return f;
}
/** The way in for what you do yourself: no place, and under a lid the tin answers. */
function own(c: AudioContext, gain: number, wet = 0.05): AudioNode {
  const g = c.createGain(); g.gain.value = gain; g.connect(sfxBus); g.connect(tin);
  if (wet > 0) { const s = c.createGain(); s.gain.value = wet; g.connect(s).connect(sfxWet); }
  return g;
}

// ---------- your ears ----------
/** What each place does to the world (`world`: loudness, `tone`: Hz it is dulled at), and how much the tin rings with your own
 *  noises (`tin`). Under a lid the street is dull but nearer: there is nothing else to listen to. */
const EARS: Record<Ear, { world: number; tone: number; tin: number }> = {
  street: { world: 1, tone: 18000, tin: 0 }, room: { world: 1, tone: 18000, tin: 0 }, peek: { world: 1.3, tone: 7000, tin: 0.06 },
  lid: { world: 1.3, tone: 7000, tin: 0.12 }, sleep: { world: 0.8, tone: 900, tin: 0 }, away: { world: 0, tone: 18000, tin: 0 },
};
let listening: Ear | null = null;
/** Where you listen from (hearing.ts `earOf`). Call every frame. */
export function ear(e: Ear) {
  if (!ctx || e === listening) return;
  const t = ctx.currentTime, k = EARS[e], fast = listening === null ? 0.001 : 0.09;
  listening = e;
  for (const g of [world, worldWet]) g.gain.setTargetAtTime(k.world, t, fast);
  for (const f of [worldTone, worldWetTone]) f.frequency.setTargetAtTime(k.tone, t, fast);
  tin.gain.setTargetAtTime(k.tin, t, fast);
}
/** A dumpster from inside: a few dull modes of sheet steel over a slap of close walls, a third of a second. */
function tinImpulse(c: AudioContext) {
  const sr = c.sampleRate, n = Math.floor(sr * 0.36), b = c.createBuffer(2, n, sr), modes = [131, 187, 242, 318, 421, 540, 688, 871, 1130, 1480, 1960];
  for (let ch = 0; ch < 2; ch++) {
    const d = new Float32Array(n);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / sr) * 75) * 0.8;
    modes.forEach((f, m) => { const w = (2 * Math.PI * f * (ch ? 1.004 : 0.997)) / sr, fall = 11 + m * 4.5, a = 0.32 / (1 + m * 0.22), ph = m * 2.4 + ch; for (let i = 0; i < n; i++) d[i] += a * Math.sin(w * i + ph) * Math.exp((-i / sr) * fall); });
    b.copyToChannel(d, ch);
  }
  return b;
}
/** The music steps back while you listen: 0 not at all, 1 almost gone. Call every frame. */
let hushAt = 0;
export function hush(k: number) {
  if (!ctx || Math.abs(k - hushAt) < 0.02) return;
  for (const g of [hushed, hushedWet]) g.gain.setTargetAtTime(1 - 0.4 * k, ctx.currentTime, k > hushAt ? 0.35 : 1.1);
  hushAt = k;
}

// ---------- traffic and what is far away ----------
/** A vehicle drives past you: it comes from one side and leaves on the other. */
export function pass(p: Pass) {
  take(p.kind === 'van' ? 'vanPass' : p.kind === 'bike' ? 'bikePass' : 'carPass', { place: p.place, to: p.to, gain: 0.1, wet: 0.06 });
}
/** A driver leans on the horn. `place`: where; none: right in front of you. */
export function honk(place: Place | null) { if (!take('horn', place ? { place, gain: 0.16, wet: 0.14 } : { gain: 0.16, wet: 0.14 })) sfx('honk'); }
/** Streets away: which recording, how loud and how dull the distance makes it. */
const FAR: Record<Far, { k: Take; gain: number; dull: number }> = {
  traffic: { k: 'carPass', gain: 0.07, dull: 0.5 }, horn: { k: 'horn', gain: 0.06, dull: 0.6 }, car: { k: 'carDoor', gain: 0.12, dull: 0.6 }, metro: { k: 'metroFar', gain: 0.1, dull: 0.3 },
};
/** Something streets away, on one side (-1..1). All the air the city needs, with silence in between. */
export function far(what: Far, side: number) {
  const { k, gain, dull } = FAR[what];
  take(k, { place: { gain: 1, pan: 0.8 * side, dull, far: 1 }, gain, rate: rnd(0.97, 1.03), exact: true, wet: 0.5 });
}

// ---------- bodies ----------
/** Your own footsteps: soft shoes on what you walk on. */
export function step(ground: Ground) {
  if (take(ground === 'grass' ? 'grass' : ground === 'floor' ? 'tile' : 'shoes', { gain: ground === 'grass' ? 0.07 : 0.1, rate: ground === 'grass' ? 1.12 : 1 })) return;
  const o = ready(0.05); if (!o) return;
  if (ground === 'grass') hiss(o, o.t, 'lowpass', rnd(900, 1300), 0.7, 0.07, 0.004, 0.07);
  else if (ground === 'floor') { hiss(o, o.t, 'bandpass', rnd(2200, 2800), 2, 0.06, 0.002, 0.04); tone(o, o.t, rnd(160, 200), 'sine', 0.04, 0.002, 0.04); }
  else { hiss(o, o.t, 'bandpass', rnd(1100, 1600), 1.2, 0.07, 0.002, 0.05); tone(o, o.t, rnd(90, 120), 'sine', 0.05, 0.002, 0.05); }
}
/** Somebody else's footstep. Boots are a hunter's: heavy, with the gear on their belt; everybody else wears soft shoes. */
export function footfall(p: { boots: boolean; run: boolean; ground: Ground; place: Place }) {
  const { boots, run, ground, place } = p;
  if (!boots) { take(ground === 'grass' ? 'grass' : ground === 'floor' ? 'tile' : 'shoes', { place, gain: (ground === 'grass' ? 0.1 : 0.14) * (run ? 1.4 : 1), rate: 1.06 }); return; }
  if (take(ground === 'grass' ? 'grass' : 'boots', { place, gain: (ground === 'grass' ? 0.18 : 0.21) * (run ? 1.25 : 1), rate: run ? 0.98 : 0.9 })) {
    if (Math.random() < 0.3) take('keys', { place, gain: run ? 0.09 : 0.05, at: 0.03 });
    return;
  }
  // No recordings (yet): a low thump from the right side.
  if (!ctx || !soundOn || ctx.state !== 'running') return;
  const o = { c: ctx, out: placed(ctx, place, 1), t: ctx.currentTime };
  hiss(o, o.t, 'bandpass', rnd(700, 1000), 1.1, 0.2, 0.002, 0.06); tone(o, o.t, rnd(75, 95), 'sine', 0.3, 0.002, 0.08);
}
/** Your own breath, in or out. `v`: how hard. */
export function breath(way: 'in' | 'out', v = 1) { take(way === 'in' ? 'breathIn' : 'breathOut', { gain: 0.09 * v, rate: 0.82 + 0.16 * v, wet: 0 }); }
/** The dumpster's lid, from inside or beside it. `crack`: only lifted to look. */
export function lid(way: 'up' | 'down', crack = false) {
  const g = crack ? 0.1 : 0.24;
  if (!take(way === 'up' ? 'lidUp' : 'lidDown', { gain: g, rate: crack ? 1.15 : 1, wet: 0.1 })) { sfx('lid', 0.2); return; }
  if (!crack) take('cloth', { gain: 0.14, at: way === 'up' ? 0.25 : 0 });
}

// ---------- voices (babble.ts) ----------
export type Say = { text: string; who: Persona; mood: Mood; /** Where they stand; none: next to you. */ place?: Place | null; /** Through a radio's little speaker, with its click. `mumbled`: only that somebody talks. */ radio?: boolean; mumbled?: boolean };
/** At most this many talk at once: more is noise. The next one has only their bubble. */
const TALKERS = 2;
let talking: number[] = [];
const VOICE_VOL = 0.26;
/** Somebody says something, in the city's own language. Returns how long it takes (seconds; 0 when nothing was said). */
export function speak(q: Say): number {
  if (!ctx || !soundOn || ctx.state !== 'running' || !voices) return 0;
  const c = ctx, now = c.currentTime, said = phraseFor(q.text, q.who, q.mood);
  talking = talking.filter((t) => t > now);
  if (!said || talking.length >= TALKERS) return 0;
  const rate = q.who.rate * (q.mood === 'alert' ? 1.05 : 1) * rnd(0.985, 1.015), secs = said[1] / rate, g = VOICE_VOL * (q.mood === 'alert' ? 1.3 : q.mood === 'idle' ? 0.85 : 1) * (q.mumbled ? 0.6 : 1), n = c.createBufferSource();
  let out = q.place ? placed(c, q.place, g, 0.14) : own(c, g, 0.06), at = now + 0.02;
  if (q.radio || q.mumbled) {
    const hp = c.createBiquadFilter(), lp = c.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = q.mumbled ? 160 : 420; hp.Q.value = 0.6; lp.type = 'lowpass'; lp.frequency.value = q.mumbled ? 620 : 2900; lp.Q.value = 0.7;
    hp.connect(lp).connect(out); out = hp;
    if (q.radio) { take('radio', { place: q.place, gain: 0.05 }); at += 0.16; }
  }
  n.buffer = voices.sheet; n.playbackRate.value = rate; n.connect(out); n.start(at, voices.from + said[0], said[1]);
  talking.push(at + secs);
  return at - now + secs;
}

// ---------- adaptive soundtrack (decision 89) ----------
/**
 * One piece in D minor at 84 bpm (96 before decision 199), built from layers that fade in and out with the situation:
 * pad, bass, plucked arpeggio, bell motif, hats, drums and a driving chase layer.
 * Calm play walks i–VI–III–VII; tension and chases flip to a darker i–♭II.
 */
export type MusicState = 'off' | 'menu' | 'day' | 'night' | 'tension' | 'chase' | 'hidden' | 'sleep' | 'victory';
const MIX: Record<MusicState, Record<'pad' | 'bass' | 'arp' | 'bell' | 'hat' | 'drums' | 'drive', number>> = {
  off: { pad: 0, bass: 0, arp: 0, bell: 0, hat: 0, drums: 0, drive: 0 },
  menu: { pad: 1, bass: 0.5, arp: 0.35, bell: 0.4, hat: 0, drums: 0, drive: 0 },
  day: { pad: 0.7, bass: 0.6, arp: 0.6, bell: 0.45, hat: 0.35, drums: 0, drive: 0 },
  night: { pad: 0.9, bass: 0.45, arp: 0.35, bell: 0.25, hat: 0.12, drums: 0, drive: 0 },
  tension: { pad: 0.7, bass: 0.8, arp: 0.5, bell: 0, hat: 0.7, drums: 0.35, drive: 0 },
  chase: { pad: 0.45, bass: 0.6, arp: 0.5, bell: 0, hat: 1, drums: 1, drive: 1 },
  victory: { pad: 1, bass: 0.9, arp: 0.8, bell: 0.8, hat: 0.6, drums: 0.7, drive: 0 },
  hidden: { pad: 1.1, bass: 0.6, arp: 0.4, bell: 0.3, hat: 0, drums: 0, drive: 0 },
  sleep: { pad: 0.8, bass: 0.2, arp: 0, bell: 0.3, hat: 0, drums: 0, drive: 0 },
};
const BPM = 84, STEP = 60 / BPM / 4;
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
// Chords as MIDI notes (root first). Calm: Dm Bb F C. Dark: Dm Eb Dm Eb.
const CALM = [[50, 53, 57, 62], [46, 50, 53, 58], [53, 57, 60, 65], [48, 52, 55, 60]];
const DARK = [[50, 53, 57, 62], [51, 55, 58, 63], [50, 53, 57, 62], [51, 55, 58, 63]];
const MOTIF = [74, -1, 72, 69, -1, 70, 69, 65, -1, -1, 67, -1, 69, -1, -1, -1];
// Escaped: the same piece turns to D major and lifts: I–IV–vi–V with a rising, answering motif.
const BRIGHT = [[50, 54, 57, 62], [55, 59, 62, 67], [47, 50, 54, 59], [45, 49, 52, 57]];
const MOTIF_UP = [69, -1, 74, -1, 78, -1, 76, 74, -1, 76, 78, -1, 81, -1, -1, -1];
/** How far apart a layer's notes stand, left and right: the score is a room around you, with the middle free for the street. */
const WIDTH: Record<string, number> = { pad: 0.75, arp: 0.5, bell: 0.35 };
let state: MusicState = 'off', layers: Record<string, GainNode> | null = null, sides: Record<string, [AudioNode, AudioNode]> = {}, timer = 0, nextT = 0, stepN = 0;
/** Another window or app is in front: silent, and the score's clock stands still. */
let away = false;
let intensity = 0;
export const musicState = () => state;
function ensureLayers(c: AudioContext) {
  if (layers) return layers;
  const L: Record<string, GainNode> = {};
  for (const k of Object.keys(MIX.off)) {
    const g = c.createGain(); g.gain.value = 0; g.connect(musicBus);
    const s = c.createGain(); s.gain.value = k === 'pad' || k === 'bell' ? 0.6 : 0.2; g.connect(s).connect(musicWet);
    L[k] = g;
    const at = (side: number): AudioNode => { if (!WIDTH[k]) return g; const p = c.createStereoPanner(); p.pan.value = side * WIDTH[k]; p.connect(g); return p; };
    sides[k] = [at(-1), at(1)];
  }
  layers = L;
  return L;
}
export function music(next: MusicState, wanted = 0) {
  intensity = wanted;
  if (!ctx) { state = next; return; }
  const c = ctx, L = ensureLayers(c);
  if (next === state && (timer || away)) return;
  const fade = next === 'chase' ? 0.15 : state === 'chase' ? 2.5 : 1.4;
  for (const [k, v] of Object.entries(MIX[next])) L[k].gain.setTargetAtTime(v, c.currentTime, fade / 3);
  // Hidden (a dumpster, indoors) and asleep: the score is softer, and dull while you sleep.
  for (const f of [musicTone, musicWetTone]) f.frequency.setTargetAtTime(next === 'hidden' ? 1800 : next === 'sleep' ? 900 : 18000, c.currentTime, 0.4);
  state = next;
  keepTime();
  if (next === 'off' && timer) setTimeout(() => { if (state === 'off' && timer) { clearInterval(timer); timer = 0; } }, 3000);
}
/** The score's clock: runs while there is music to play and somebody to hear it. */
function keepTime() {
  if (!ctx || away || timer || state === 'off') return;
  nextT = ctx.currentTime + 0.1; timer = setInterval(schedule, 25) as unknown as number;
}
export const startDrone = () => music('menu');
export const stopDrone = () => music('off');
/** Kept for older calls: chases are part of the score now. */
export const chase = (_on: boolean, _bpm?: number) => {};
function schedule() {
  if (!ctx || !layers || ctx.state !== 'running') return;
  // Music off: keep time, schedule nothing (battery).
  if (!musicOn) { nextT = Math.max(nextT, ctx.currentTime + 0.1); return; }
  while (nextT < ctx.currentTime + 0.12) { play(stepN, nextT); stepN = (stepN + 1) % 256; nextT += STEP; }
}
function play(n: number, t: number) {
  const c = ctx!, L = layers!, s16 = n % 16, bar = Math.floor(n / 16) % 4;
  const dark = state === 'tension' || state === 'chase';
  const win = state === 'victory';
  const ch = (win ? BRIGHT : dark ? DARK : CALM)[bar];
  const on = (k: string) => L[k].gain.value > 0.01 || MIX[state][k as keyof typeof MIX.off] > 0;
  const voiceTo = (layer: string, f: number, type: OscillatorType, peak: number, a: number, rel: number, cutoff = 4000, det = 0, side = 0) => {
    const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
    o.type = type; o.frequency.value = f; o.detune.value = det; fl.type = 'lowpass'; fl.frequency.setValueAtTime(cutoff, t); fl.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.25), t + a + rel);
    env(g, t, a, peak, rel); o.connect(fl).connect(g).connect(sides[layer][side]); o.start(t); o.stop(t + a + rel + 0.1);
  };
  // Pad: a wide detuned chord every bar.
  if (s16 === 0 && on('pad')) for (const m of ch.slice(1)) for (const d of [-9, 9]) voiceTo('pad', midi(m), 'sawtooth', 0.04, 0.9, 2.2, 1100, d, d < 0 ? 0 : 1);
  // Bass: roots on the beat; a little push before the next bar.
  if (on('bass') && (s16 % 4 === 0 || s16 === 14)) voiceTo('bass', midi(ch[0] - 12), 'triangle', 0.22, 0.01, s16 === 14 ? 0.12 : 0.32, 600);
  // Arpeggio: chord tones in eighths, one octave up.
  if (on('arp') && s16 % 2 === 0) voiceTo('arp', midi(ch[(s16 / 2) % 4] + 12), 'triangle', 0.075, 0.004, 0.24, 3200, 0, (s16 / 2) % 2);
  // Bell motif over the calm progression, once every 2 bars.
  if (on('bell') && !dark && (win || Math.floor(n / 16) % 2 === 0)) { const m = (win ? MOTIF_UP : MOTIF)[s16]; if (m > 0) { const side = s16 % 2; voiceTo('bell', midi(m), 'sine', 0.06, 0.004, 0.9, 6000, 0, side); voiceTo('bell', midi(m + 19), 'sine', 0.012, 0.004, 0.5, 8000, 0, side); } }
  // Hats: offbeats when calm, sixteenths when it's tense.
  if (on('hat') && (dark || s16 % 4 === 2)) { const nn = noise(c), hp = c.createBiquadFilter(), g = c.createGain(); hp.type = 'highpass'; hp.frequency.value = 7000; env(g, t, 0.001, s16 % 4 === 2 ? 0.035 : 0.015, 0.035); nn.connect(hp).connect(g).connect(L.hat); nn.start(t); nn.stop(t + 0.06); }
  // Drums: kick on 1 and the "and" of 2, snare on 2 and 4.
  if (on('drums') && [0, 6, 8].includes(s16)) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); env(g, t, 0.002, 0.5, 0.2); o.connect(g).connect(L.drums); o.start(t); o.stop(t + 0.3); }
  if (on('drums') && (s16 === 4 || s16 === 12)) { const nn = noise(c), bp = c.createBiquadFilter(), g = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.8; env(g, t, 0.002, 0.18, 0.14); nn.connect(bp).connect(g).connect(L.drums); nn.start(t); nn.stop(t + 0.2); }
  // Drive: a gritty sixteenth bass ostinato and stabs, tighter with each wanted star.
  if (state === 'chase') {
    voiceTo('drive', midi(ch[0] - 12 + (s16 % 8 === 7 ? 1 : 0)), 'sawtooth', 0.09, 0.003, 0.08 - Math.min(0.03, intensity * 0.01), 900 + intensity * 300);
    if (s16 === 0 || s16 === 10) for (const m of ch.slice(1, 3)) voiceTo('drive', midi(m + 12), 'sawtooth', 0.03, 0.003, 0.15, 3000);
  }
}
