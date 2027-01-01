// Sound (decisions 87–89, 326): the soundtrack (score.ts), and everything else from recordings and generated effects on a few
// sheets (soundSheet.ts): steps, voices, traffic, the dumpster's lid, menus, stings, gadgets. Until those are loaded, or if they
// never are, it is silent. You only hear what the game also shows, nothing hums or hisses all the time, and between two sounds it
// is quiet. Mixing: music, effects and the world around you, each its own bus into a compressor, a
// shared reverb send, music ducks under big hits. What the world bus carries comes from somewhere (`Place`, hearing.ts) and goes
// through your ears (`ear`). Browsers allow sound only after a tap, so nothing plays until unlock() runs inside one.
import { type Bed, CUES, MUSIC_AT, SHEET, type Take } from './soundSheet';
import type { Ear, Far, Ground, Pass, Side, Place } from './hearing';
import { type Mood, type Persona, phraseFor } from './babble';
import { LOOP, type Lack, type MusicState, Score } from './score';

let ctx: AudioContext | null = null;

/**
 * What the sound engine needs from the platform. The browser build uses these defaults; the React Native
 * port swaps in react-native-audio-api (the same Web Audio API on iOS/Android), AsyncStorage-backed
 * settings and the haptics engine (see mobile/src/platform).
 */
/** The game's sound files (scripts/sound): short sounds, the stereo cues, everything people say, and the pieces of music. */
export type Sheet = 'foley' | 'cues' | 'voices' | `music-${Bed}`;
export type { MusicState };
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
  /** Loads one of the game's recordings (mobile/assets/sound). None: the game is silent. */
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
let world: GainNode, worldTone: BiquadFilterNode, worldWet: GainNode, worldWetTone: BiquadFilterNode;
/** The close walls of a dumpster: what you do in there (`tin`) and what comes in from outside (`den`) echo a little. */
let tin: GainNode, den: GainNode, box: ConvolverNode;
/** The music makes room for what you listen to (`hush`). */
let hushed: GainNode, hushedWet: GainNode;
/** Everything but the rain and the music passes here: rain makes it softer and duller (`veil`). */
let air: GainNode, airTone: BiquadFilterNode, airWet: GainNode, airWetTone: BiquadFilterNode;
const KEY = 'survive.sound', MKEY = 'survive.music', VKEY = 'survive.vibrate';
const read = (k: string) => plat.load(k) !== '0';
export let soundOn = read(KEY);
export let musicOn = read(MKEY);
/** Vibration has its own switch (interactability pass, Dec 2026): it used to follow the sound switch. */
export let vibrateOn = read(VKEY);
/** Loudness, measured with mobile/test/e2e/listen.cjs (decision 326): a street plays around -30 LUFS, a dumpster -31, a chase -29. */
const MASTER_VOL = 1.25, MUSIC_VOL = 0.26, SFX_VOL = 1.1;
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
  air = gain(); airTone = tone(); air.connect(airTone).connect(sfxBus);
  airWet = gain(); airWetTone = tone(); airWet.connect(airWetTone).connect(sfxWet);
  world = gain(EARS.street.world); worldTone = tone(); world.connect(worldTone).connect(air);
  worldWet = gain(EARS.street.world); worldWetTone = tone(); worldWet.connect(worldWetTone).connect(airWet);
  tin = gain(0); den = gain(0); box = c.createConvolver(); const boxOut = gain(0.5); boxed = 'lid'; walls = { lid: lidImpulse(c) }; box.buffer = walls.lid!; worldTone.connect(den); for (const g of [tin, den]) g.connect(box); box.connect(boxOut).connect(air);
  listening = null; score = null; loadSheets(c);
  // Save battery: no sound and no scheduling while the tab is hidden.
  plat.onHidden((hidden) => { if (!ctx) return; away = hidden; if (hidden) { void ctx.suspend(); clearInterval(timer); timer = 0; } else { void ctx.resume(); keepTime(); } });
}
// ---------- rain ----------
type Drops = 'rainStreet' | 'rainPane' | 'rainLid';
/** What the rain falls on where you listen, and how loud that is in a downpour: quieter than any step, so nobody walks up to you unheard. */
const RAIN: Record<Ear, Partial<Record<Drops, number>>> = {
  street: { rainStreet: 0.034 }, room: { rainPane: 0.028 }, peek: { rainStreet: 0.018, rainLid: 0.03 }, lid: { rainLid: 0.05 }, sleep: { rainPane: 0.02 }, away: {},
};
const falling = new Map<Drops, { level: number; gain: GainNode; copies: AudioBufferSourceNode[] }>();
/** The kinds of rain you hear now. */
export const rainPlaying = (): string[] => [...falling.keys()];
/** How wet the street is beyond what every night leaves there (0..1): it hisses under the tyres. */
let water = 0;
/** What a downpour does to everything else: a bit softer, and dull above so many Hz (owner, Dec 2026: "during rain you can make all other sounds
 *  a bit softer and muffled"). */
const VEIL = { gain: 0.72, tone: 2000, music: 900 };
/** How much of it lies over everything now (0..1). */
let veiled = 0;
const under = (hz: number) => 18000 * (hz / 18000) ** veiled, softer = () => 1 - (1 - VEIL.gain) * veiled;
function veil(k: number) {
  if (!ctx || (Math.abs(k - veiled) < 0.03 && (k > 0 || veiled === 0))) return;
  veiled = k;
  const t = ctx.currentTime;
  for (const g of [air, airWet]) g.gain.setTargetAtTime(softer(), t, 0.6);
  for (const f of [airTone, airWetTone]) f.frequency.setTargetAtTime(under(VEIL.tone), t, 0.6);
  hushMusic(0.6); toneMusic(0.6);
}
/**
 * The weather, every frame: how hard it rains (0..1) and how wet the street is (0..1). `still`: the game stands still, so no drops fall, but the
 * music stays as dull as it was: a menu is no change of weather. Each kind of rain runs only while you can hear it, as two
 * copies left and right at different speeds: wide, and never the same again. Its loudness is only scheduled when it really moved.
 */
export function rain(hard: number, wet: number, still = false) {
  water = Math.max(0, Math.min(1, (wet - 0.7) / 0.3));
  if (!ctx) return;
  veil(listening === 'away' ? 0 : Math.min(1, hard));
  const c = ctx, mix = RAIN[listening ?? 'away'];
  for (const k of ['rainStreet', 'rainPane', 'rainLid'] as const) {
    const level = soundOn && !still ? (mix[k] ?? 0) * Math.min(1, hard) : 0, drops = takes[k]?.[0];
    let on = falling.get(k);
    if (level <= 0) {
      if (on) { on.gain.gain.setTargetAtTime(0, c.currentTime, 0.12); for (const n of on.copies) try { n.stop(c.currentTime + 0.7); } catch { /* already stopped */ } falling.delete(k); }
      continue;
    }
    if (!on) {
      if (!drops) continue;
      const gain = c.createGain(); gain.gain.value = 0; gain.connect(sfxBus); if (k === 'rainLid') gain.connect(tin);
      const copies = ([[-0.6, 1], [0.6, 0.89]] as const).map(([side, rate]) => {
        const n = c.createBufferSource(), pan = c.createStereoPanner();
        n.buffer = drops; n.loop = true; n.playbackRate.value = rate; pan.pan.value = side;
        n.connect(pan).connect(gain); n.start(c.currentTime, side > 0 ? drops.duration / 2 : 0);
        return n;
      });
      on = { level: 0, gain, copies }; falling.set(k, on);
    }
    if (Math.abs(level - on.level) > 0.04 * mix[k]!) { on.gain.gain.setTargetAtTime(level, c.currentTime, 0.25); on.level = level; }
  }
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
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const duckMusic = (depth = 0.35, secs = 0.9) => { if (!ctx) return; const t = ctx.currentTime; for (const { gain } of [duck, duckWet]) { gain.cancelScheduledValues(t); gain.setTargetAtTime(depth, t, 0.02); gain.setTargetAtTime(1, t + 0.15, secs / 3); } };

/** The music steps back while somebody near you speaks, and comes back when they have finished. */
const makeRoom = (at: number, secs: number, near: number) => { for (const { gain } of [duck, duckWet]) { gain.setTargetAtTime(1 - 0.5 * Math.min(1, near * 1.5), at, 0.08); gain.setTargetAtTime(1, at + secs, 0.35); } };

// ---------- cues ----------
/** One recording as a cue: which, how loud, how much echo, faster or slower, and how much later. */
type Shot = { k: Take; gain: number; wet?: number; rate?: number; at?: number; /** This take of it, not any. */ pick?: number };
const fire = (...all: Shot[]) => { for (const q of all) take(q.k, { ...q, exact: q.rate !== undefined }); };
export function boom(size = 1) { duckMusic(0.45); fire({ k: 'boom', gain: 0.24 * size, wet: 0.12 }); }
/** A small click. `pitch`: higher for more. */
export function tick(pitch = 1, vol = 0.045) { fire({ k: 'uiClick', gain: vol * 1.6, rate: 0.9 + 0.25 * (pitch - 0.6), wet: 0 }); }
/** A hologram flickers. */
export function glitch() { fire({ k: 'flick', gain: 0.16, wet: 0.06 }); }
/** The city's alarm: the lockdown. Sirens wind up on the roofs, streets away. */
export function alarm() { duckMusic(0.6, 3.5); fire({ k: 'siren', gain: 0.12, wet: 0.08 }); }
export function heartbeat(v = 1) { fire({ k: 'heart', gain: 0.2 * v, wet: 0 }); }
/** A flashlight switching on nearby (decision 100). */
export function torchClick(near = 1) { fire({ k: 'torch', gain: 0.22 * Math.max(0.25, Math.min(1, near)), wet: 0.06 }); }
/** A local about to call you in (decision 103). */
export function warnSting() { duckMusic(0.55, 0.6); fire({ k: 'warn', gain: 0.18, wet: 0.05 }); }
/** Smoke bomb (decision 175): a pop and the long hiss of the cloud. */
export function smokeBomb() { duckMusic(0.5, 1.4); fire({ k: 'smoke', gain: 0.19, wet: 0.12 }); }
export function whoosh(secs = 1.6) { fire(secs > 1.2 ? { k: 'bigWhoosh', gain: 0.165, wet: 0.08 } : { k: 'whoosh', gain: 0.16, wet: 0.06 }); }
/** Spotted: one deep blow. Seen again and again, it is only that loud the first time (owner, Dec 2026: "noisy when it got spammed"). */
let stung = -Infinity;
export function sting() {
  const now = Date.now(), again = now - stung < 12_000;
  if (now - stung < 3000) return;
  stung = now;
  duckMusic(again ? 0.6 : 0.35, again ? 0.6 : 1.2); fire({ k: 'spotted', gain: again ? 0.1 : 0.21, wet: 0.05 });
}
/** Escaped: one wide bright chord and two notes over it, in D major like the music that follows. It was a hit and four notes more: "way too much
 *  going on" (owner, Dec 2026). */
export function fanfare() { duckMusic(0.2, 3); fire({ k: 'triumph', gain: 0.13, wet: 0.12 }, glass(-3, 0.06, 0.6, 0.25), glass(4, 0.06, 0.85, 0.25)); }
/** Level up (decision 171): notes run up the stairs to a warm chord. `v` scales it (a queued pick is smaller). */
export function levelUp(v = 1) { duckMusic(0.3, 1.8); fire({ k: 'levelup', gain: 0.17 * v, wet: 0.06 }); }
/** An epic (or legendary) implant drops on the level-up slot machine (owner QA, Dec 2026): the same run, longer and wider. */
export function epicDrop(legendary = false) { duckMusic(0.25, 2.4); fire({ k: 'epic', gain: legendary ? 0.18 : 0.16, wet: 0.08 }); if (legendary) fire({ k: 'boom', gain: 0.14, at: 0.6, wet: 0.08 }); }
/** The glass note is an F; `up` semitones above it. */
const glass = (up: number, gain: number, at = 0, wet = 0.2): Shot => ({ k: 'shard', gain, rate: 2 ** (up / 12), at, wet });
/** The scale of the whole score (F major's and D minor's five open notes), in semitones above F: whatever rings, rings in tune with the music. */
const SCALE = [0, 2, 4, 7, 9];
const inTune = (f: number) => { const n = 12 * Math.log2(f / 698), all = SCALE.flatMap((q) => [q - 12, q, q + 12]); return all.reduce((a, q) => (Math.abs(q - n) < Math.abs(a - n) ? q : a)); };
/** Good news: glass, a note a step (Hz, moved to the nearest one that is in tune). */
export function chime(steps = [784, 988, 1175, 1568]) { fire(...steps.map((f, i) => glass(Math.min(16, inTune(f)), 0.095 / (1 + 0.15 * i), i * 0.075))); }
/** The pickup blip (decision 170): `step` climbs the scale, so gains in a row sound like running up stairs. */
export function pickup(step = 0, vol = 1) { const n = Math.min(7, step); fire(glass(12 * Math.floor(n / SCALE.length) + SCALE[n % SCALE.length], 0.14 * vol, 0, 0.1)); }
export function relief() { fire({ k: 'relief', gain: 0.17, wet: 0.15 }); }
/** A hunter's radio keying up nearby (QA round, Dec 2026). */
export function squelch() { fire({ k: 'radio', gain: 0.09, wet: 0.04 }); }
/** Everybody's position is asked for: a tracker's beeps come faster and lock on to you. */
export function radar() { duckMusic(0.6, 0.9); fire({ k: 'ping', gain: 0.21, wet: 0.03 }); }
export function clock() { fire({ k: 'uiClick', gain: 0.05, rate: 0.8, wet: 0 }); }
export function slam() { duckMusic(0.6, 0.6); fire({ k: 'steelDoor', gain: 0.13, wet: 0.08 }, { k: 'boom', gain: 0.16, wet: 0.05 }); }
/** A star more: as many blows as you now have stars, each a step higher, and handcuffs click. */
export function star(n: number) { duckMusic(0.45, 1); fire({ k: 'star', gain: 0.2, pick: Math.max(0, Math.min(2, n - 1)), wet: 0.05 }); }
export function triumph() { duckMusic(0.3, 2); fire({ k: 'triumph', gain: 0.18, wet: 0.15 }); }
export function flatline() { fire(...[0, 0.9, 2.1, 3.8].map((at, i) => ({ k: 'heart' as const, gain: 0.25 * (1 - i * 0.22), rate: 1 - i * 0.04, at, wet: 0 })), { k: 'relief', gain: 0.19, rate: 0.5, at: 4.4, wet: 0.3 }); }
export const buzz = (ms: number | number[]) => { if (vibrateOn) plat.vibrate(ms); };

// ---------- effects for everything you do (decision 89) ----------
/** How loud a sound may be (decision 353, measured with mobile/test/e2e/listen.cjs `table1` to `table3`, the loudest 0.4 s, LUFS; a street with its music is
 *  at -30): spotted -21, other danger and big moments -22 to -26, the ride -25, what your hands do -27 to -35, menus under that. */
const FX = {
  // Menus
  tap: [{ k: 'uiClick', gain: 0.09, wet: 0 }], open: [{ k: 'uiOpen', gain: 0.1, wet: 0.03 }], close: [{ k: 'uiClose', gain: 0.09, wet: 0.03 }], locked: [{ k: 'uiDeny', gain: 0.12, wet: 0.03 }],
  toast: [{ k: 'uiClick', gain: 0.045, wet: 0.05 }], confirm: [{ k: 'uiOpen', gain: 0.12, rate: 1.15, wet: 0.05 }], speed: [{ k: 'uiClick', gain: 0.08, wet: 0 }], cards: [{ k: 'whoosh', gain: 0.1, rate: 1.4, wet: 0.03 }, { k: 'uiClick', gain: 0.06, at: 0.08, wet: 0 }],
  paper: [{ k: 'paper', gain: 0.22, wet: 0.03 }],
  // Body and places
  drink: [{ k: 'gulps', gain: 0.27, wet: 0.02 }], slurp: [{ k: 'gulps', gain: 0.18, rate: 1.1, wet: 0.02 }], tap_water: [{ k: 'tap', gain: 0.2, wet: 0.04 }], eat: [{ k: 'bite', gain: 0.28, wet: 0.02 }],
  rummage: [{ k: 'bag', gain: 0.4, wet: 0.04 }], lid: [{ k: 'lidDown', gain: 0.24, wet: 0.1 }], cloth: [{ k: 'zip', gain: 0.25, wet: 0.03 }], mirror: [{ k: 'zip', gain: 0.14, wet: 0.03 }, glass(4, 0.08, 0.5)],
  sleep: [{ k: 'relief', gain: 0.13, rate: 0.75, wet: 0.3 }], wake: [{ k: 'uiOpen', gain: 0.1, rate: 0.85, wet: 0.15 }], door: [{ k: 'shopChime', gain: 0.075, wet: 0.04 }, { k: 'slide', gain: 0.08, at: 0.12, wet: 0.05 }],
  // The other doors: one for each kind of house (presenter.ts `DOOR_FX`).
  doorSlide: [{ k: 'slide', gain: 0.1, wet: 0.05 }],
  homeOpen: [{ k: 'homeOpen', gain: 0.15, wet: 0.08 }], homeShut: [{ k: 'homeShut', gain: 0.14, wet: 0.1 }],
  doorWood: [{ k: 'woodDoor', gain: 0.16, wet: 0.05 }, { k: 'woodShut', gain: 0.16, at: 0.6, wet: 0.05 }], doorGlass: [{ k: 'glassDoor', gain: 0.22, wet: 0.05 }], doorHeavy: [{ k: 'heavyDoor', gain: 0.23, wet: 0.12 }],
  doorMetal: [{ k: 'unlock', gain: 0.13, wet: 0.05 }, { k: 'metalShut', gain: 0.155, at: 0.75, wet: 0.12 }], hop: [{ k: 'fence', gain: 0.22, wet: 0.06 }],
  phone: [{ k: 'phone', gain: 0.08, wet: 0.04 }], shop: [{ k: 'slide', gain: 0.1, wet: 0.05 }, { k: 'cardBeep', gain: 0.1, at: 0.9, wet: 0.05 }], dryer: [{ k: 'washer', gain: 0.125, wet: 0.05 }], coin: [{ k: 'coins', gain: 0.18, wet: 0.03 }],
  gift: [glass(0, 0.12, 0, 0.15), glass(7, 0.1, 0.1)], love: [glass(-5, 0.1), glass(4, 0.1, 0.12)],
  pickup: [glass(2, 0.14, 0, 0.12)], no: [{ k: 'uiDeny', gain: 0.1, rate: 0.85, wet: 0.04 }], bad: [{ k: 'uiDeny', gain: 0.13, rate: 0.7, wet: 0.08 }], joker: [{ k: 'hack', gain: 0.125, wet: 0.03 }], decoy: [{ k: 'decoy', gain: 0.155, wet: 0.1 }],
  // Travel. A station: the gate's beep, then the train; `rails` keeps it rolling until the next one.
  gate: [{ k: 'bigWhoosh', gain: 0.14, wet: 0.1 }], station: [{ k: 'gateBeep', gain: 0.14, wet: 0.08 }], subway: [{ k: 'gateBeep', gain: 0.1, wet: 0.08 }, { k: 'metro', gain: 0.18, at: 0.35, wet: 0.08 }], rails: [{ k: 'rails', gain: 0.15, wet: 0.05 }],
  // A van's own doors: the two at the back eased open and pulled to, or torn open; the driver's.
  vanOpen: [{ k: 'truckDoor', gain: 0.07, rate: 1.12, wet: 0.05 }], vanShut: [{ k: 'truckDoor', gain: 0.09, rate: 0.95, wet: 0.05 }], vanRush: [{ k: 'truckDoor', gain: 0.18, rate: 1.1, wet: 0.06 }], cabDoor: [{ k: 'carDoor', gain: 0.15, wet: 0.06 }],
  lift: [{ k: 'truckDoor', gain: 0.2, wet: 0.06 }, { k: 'carPass', gain: 0.17, at: 0.7, wet: 0.05 }], van: [{ k: 'vanPass', gain: 0.17, wet: 0.05 }],
  // The street
  drone: [{ k: 'drone', gain: 0.16, rate: 1, wet: 0.12 }], caught: [{ k: 'shutter', gain: 0.24, wet: 0.12 }, { k: 'uiDeny', gain: 0.1, at: 0.35, wet: 0.05 }],
  bolt: [{ k: 'bolt', gain: 0.36, wet: 0.08 }], unlock: [{ k: 'unlock', gain: 0.3, wet: 0.06 }], drawer: [{ k: 'drawer', gain: 0.24, wet: 0.05 }], arcade: [{ k: 'arcade', gain: 0.36, wet: 0.05 }], vending: [{ k: 'vending', gain: 0.14, wet: 0.05 }],
  climb: [{ k: 'cloth', gain: 0.1, wet: 0.02 }, ...[0, 1, 2, 3].map((i) => ({ k: 'rung' as const, gain: 0.1 + 0.015 * i, rate: 1 + 0.05 * i, at: 0.05 + i * 0.3, wet: 0.05 })), { k: 'cloth', gain: 0.08, rate: 1.1, at: 0.65, wet: 0.02 }, { k: 'land', gain: 0.12, at: 1.32, wet: 0.05 }], land: [{ k: 'land', gain: 0.26, wet: 0.05 }],
  pant: [{ k: 'breathOut', gain: 0.24, wet: 0.02 }, { k: 'breathIn', gain: 0.18, at: 0.5, wet: 0.02 }, { k: 'breathOut', gain: 0.2, at: 0.95, wet: 0.02 }],
  // What the chips in your head do
  inject: [{ k: 'implant', gain: 0.145, wet: 0.04 }], exe: [{ k: 'typing', gain: 0.3, wet: 0.03 }, { k: 'uiOpen', gain: 0.13, at: 0.45, wet: 0.06 }],
  data: [{ k: 'uiOpen', gain: 0.1, rate: 1.2, wet: 0.05 }, { k: 'uiClick', gain: 0.07, at: 0.16, wet: 0.03 }, { k: 'uiClick', gain: 0.06, at: 0.25, wet: 0.03 }], zap: [{ k: 'decoy', gain: 0.13, wet: 0.08 }, { k: 'flick', gain: 0.07, at: 0.12, wet: 0.08 }],
  uneasy: [{ k: 'warn', gain: 0.13, rate: 0.84, wet: 0.08 }], soon: [{ k: 'ping', gain: 0.07, rate: 0.84, wet: 0.06 }], off: [{ k: 'uiClose', gain: 0.12, rate: 0.6, wet: 0.08 }],
  coo: [{ k: 'coo', gain: 0.1, wet: 0.06 }], flutter: [{ k: 'wings', gain: 0.12, wet: 0.06 }], screech: [{ k: 'skid', gain: 0.15, wet: 0.08 }], alarm: [{ k: 'carAlarm', gain: 0.115, wet: 0.1 }], honk: [{ k: 'horn', gain: 0.09, wet: 0.14 }],
} satisfies Record<string, Shot[]>;
const lastFx = new Map<string, number>();
/** One effect. The same one twice within 60 ms plays once (a button's own sound and the action's); a hack, which takes longer, not again
 *  before it is done (the button's, the log's and the toast's). */
export function sfx(name: string, _wet?: number) {
  const all = (FX as Record<string, Shot[]>)[name]; if (!all) return;
  const now = Date.now(); if (now - (lastFx.get(name) ?? 0) < (name === 'joker' ? 1800 : 60)) return; lastFx.set(name, now);
  fire(...all);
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
  }).catch(() => { /* silent without them */ });
  void cut('foley', SHEET); void cut('cues', CUES);
  void plat.recording?.(c, 'voices').then((sheet) => { if (c === ctx) voices = { sheet, from: clickIn(sheet.getChannelData(0), sheet.sampleRate) / sheet.sampleRate }; }).catch(() => { /* nobody speaks */ });
}
type Playing = { /** Where it is; none: at your own ears. */ place?: Place | null; /** Gets the dial of its side, to move it while it plays. */ side?: (dial: AudioParam) => void; gain?: number; /** 1 = as recorded; every time a little different unless `exact`. */ rate?: number; wet?: number; exact?: boolean; at?: number; pick?: number };
/** Plays one take of a recording, never the same one twice running. Null while there is none. */
function take(k: Take, p: Playing = {}): AudioBufferSourceNode | null {
  const all = takes[k];
  if (!ctx || !soundOn || ctx.state !== 'running' || !all?.length) return null;
  let i = Math.floor(Math.random() * all.length);
  if (all.length > 1 && i === lastTake[k]) i = (i + 1) % all.length;
  if (p.pick !== undefined) i = Math.min(all.length - 1, p.pick);
  lastTake[k] = i;
  const c = ctx, n = c.createBufferSource(), at = c.currentTime + (p.at ?? 0);
  n.buffer = all[i]; n.playbackRate.value = (p.rate ?? 1) * (p.exact ? 1 : rnd(0.94, 1.06));
  n.connect(p.place ? placed(c, p.place, (p.gain ?? 1) * (p.exact ? 1 : rnd(0.85, 1.1)), p.wet, p.side) : own(c, (p.gain ?? 1) * (p.exact ? 1 : rnd(0.88, 1.08)), p.wet));
  n.start(at);
  return n;
}
/** The way in for a sound out in the world: its loudness, its side, the wall in front of it and the street's echo. */
function placed(c: AudioContext, p: Place, gain: number, wet = 0.1, side?: (dial: AudioParam) => void): AudioNode {
  const g = c.createGain(), pan = c.createStereoPanner(), s = c.createGain();
  g.gain.value = gain * p.gain; pan.pan.value = p.pan; s.gain.value = wet * (0.35 + 1.3 * p.far);
  side?.(pan.pan);
  g.connect(pan); pan.connect(world); pan.connect(s).connect(worldWet);
  if (p.dull <= 0.02) return g;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 9000 * 0.07 ** p.dull; f.Q.value = 0.5; f.connect(g);
  return f;
}
/** The way in for what you do yourself: no place, and under a lid the tin answers. */
function own(c: AudioContext, gain: number, wet = 0.05, rings = true): AudioNode {
  const g = c.createGain(); g.gain.value = gain; g.connect(air); if (rings) g.connect(tin);
  if (wet > 0) { const s = c.createGain(); s.gain.value = wet; g.connect(s).connect(airWet); }
  return g;
}

// ---------- your ears ----------
/** What each place does to the world (`world`: loudness, `tone`: Hz it is dulled at) and to the music (`music`: Hz), and how much the close
 *  walls answer your own noises (`tin`) and the world's (`den`). Steel keeps the highs and the middle out: under a lid you hear the low half of the
 *  street, boots, engines and the hum of voices, and it is nearer, because there is nothing else to listen to. */
const EARS: Record<Ear, { world: number; tone: number; music: number; tin: number; den: number }> = {
  street: { world: 1.05, tone: 18000, music: 18000, tin: 0, den: 0 }, room: { world: 1.05, tone: 18000, music: 18000, tin: 0, den: 0 }, peek: { world: 1.6, tone: 3500, music: 6000, tin: 0.06, den: 0.05 },
  lid: { world: 2.4, tone: 340, music: 900, tin: 0.14, den: 0.25 }, sleep: { world: 1, tone: 900, music: 18000, tin: 0, den: 0 }, away: { world: 0, tone: 18000, music: 18000, tin: 0, den: 0 },
};
let listening: Ear | null = null;
/** What a room answers, by its size: how long (s), how fast it dies (`dies`, per second), how dull (Hz) and when the first walls answer (ms); and
 *  how much of your own noises (`tin`) and of everybody else's (`den`) it gives back. Quiet and dark: you notice it when you step out again. */
export type Air = 'snug' | 'bare' | 'hall';
const ROOM: Record<Air, { secs: number; dies: number; dull: number; walls: number[]; tin: number; den: number }> = {
  snug: { secs: 0.4, dies: 15, dull: 2600, walls: [9, 15, 24], tin: 0.4, den: 0.3 }, bare: { secs: 0.9, dies: 7, dull: 3400, walls: [12, 21, 34, 47], tin: 0.7, den: 0.55 },
  hall: { secs: 1.7, dies: 3.4, dull: 2200, walls: [27, 44, 66, 93], tin: 0.8, den: 0.6 },
};
/** What stands in the echo of the close walls now, and what each of them is made of (once per sound engine). */
let boxed: 'lid' | Air = 'lid', walls: Partial<Record<'lid' | Air, AudioBuffer>> = {};
function closeIn(c: AudioContext, what: 'lid' | Air) { if (what !== boxed) { boxed = what; box.buffer = walls[what] ??= what === 'lid' ? lidImpulse(c) : roomImpulse(c, what); } }
function roomImpulse(c: AudioContext, air: Air) {
  const { secs, dies, dull, walls } = ROOM[air], sr = c.sampleRate, n = Math.floor(sr * secs), b = c.createBuffer(2, n, sr), a = 1 - Math.exp((-2 * Math.PI * dull) / sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = new Float32Array(n), first = walls.map((ms, i) => [Math.floor((sr * ms * (ch ? 1.07 : 1)) / 1000), 0.9 * 0.72 ** i]);
    for (let i = 0, y = 0, z = 0; i < n; i++) {
      let x = (Math.random() * 2 - 1) * 0.16 * Math.exp((-i / sr) * dies) * Math.min(1, i / (sr * 0.012)) * Math.min(1, (n - i) / (sr * 0.05));
      for (const [at, g] of first) if (i >= at && i < at + sr * 0.0008) x += g;
      y += a * (x - y); z += a * (y - z); d[i] = z;
    }
    b.copyToChannel(d, ch);
  }
  return b;
}
/** Where you listen from (hearing.ts `earOf`), and in a room how big it is. Call every frame. */
export function ear(e: Ear, air: Air = 'snug') {
  const close = e === 'room' ? air : e === 'lid' || e === 'peek' ? 'lid' : boxed;
  if (!ctx || (e === listening && close === boxed)) return;
  const t = ctx.currentTime, k = e === 'room' ? { ...EARS.room, tin: ROOM[air].tin, den: ROOM[air].den } : EARS[e], fast = listening === null ? 0.001 : 0.09;
  listening = e; closeIn(ctx, close);
  for (const g of [world, worldWet]) g.gain.setTargetAtTime(k.world, t, fast);
  for (const f of [worldTone, worldWetTone]) f.frequency.setTargetAtTime(k.tone, t, fast);
  tin.gain.setTargetAtTime(k.tin, t, fast); den.gain.setTargetAtTime(k.den, t, fast);
  toneMusic(fast * 2);
}
/** A dumpster from inside: three slaps off close walls and a short dull tail. No ringing steel: that made voices sound like robots (owner, Dec 2026). */
function lidImpulse(c: AudioContext) {
  const sr = c.sampleRate, n = Math.floor(sr * 0.5), b = c.createBuffer(2, n, sr), a = 1 - Math.exp((-2 * Math.PI * 700) / sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = new Float32Array(n), slaps = [[0.034, 1], [0.071, 0.6], [0.118, 0.36]].map(([at, g]) => [Math.floor(sr * at * (ch ? 1.09 : 1)), g]);
    for (let i = 0, y = 0, z = 0; i < n; i++) {
      let x = (Math.random() * 2 - 1) * 0.1 * Math.exp((-i / sr) * 13);
      for (const [at, g] of slaps) if (i >= at && i < at + sr * 0.0012) x += g;
      y += a * (x - y); z += a * (y - z); d[i] = z;
    }
    b.copyToChannel(d, ch);
  }
  return b;
}
/** The music steps back while you listen: 0 not at all, 1 almost gone. Call every frame. */
let hushAt = 0;
export function hush(k: number) {
  if (!ctx || Math.abs(k - hushAt) < 0.02) return;
  const secs = k > hushAt ? 0.35 : 1.1;
  hushAt = k; hushMusic(secs);
}
function hushMusic(secs: number) { for (const g of [hushed, hushedWet]) g.gain.setTargetAtTime((1 - 0.4 * hushAt) * softer(), ctx!.currentTime, secs); }

// ---------- traffic and what is far away ----------
/** The vehicles you hear passing, each with the dial of its side. */
const driving = new Map<number, AudioParam[]>();
/** A vehicle drives past you, over a wet street with a hiss under its tyres. `steer` keeps it on the side where you see it. */
export function pass(p: Pass) {
  const dials: AudioParam[] = [], side = (dial: AudioParam) => { dials.push(dial); };
  const n = take(p.kind === 'van' ? 'vanPass' : p.kind === 'bike' ? 'bikePass' : 'carPass', { place: p.place, gain: 0.13, wet: 0.06, side });
  if (water > 0.05) take('wetTyres', { place: p.place, gain: 0.06 * water, wet: 0.06, side });
  if (n) driving.set(p.id, dials);
  if (n) n.onended = () => { driving.delete(p.id); };
}
/** The engine of the hunters' car while it drives near you, every frame: one recording that goes round, and how it was last set. */
let motor: { n: AudioBufferSourceNode; gain: GainNode; tone: BiquadFilterNode; pan: StereoPannerNode; echo: GainNode; is: number[] } | null = null;
/** `pace`: 0..1 of its full speed; it goes down as the car brakes. `at` null: it stands, or is out of earshot. */
export function engine(at: Place | null, pace = 1) {
  const sound = takes.corpEngine?.[0];
  if (!ctx) return;
  const c = ctx, t = c.currentTime;
  if (!at || !soundOn || !sound) {
    if (motor) { motor.gain.gain.setTargetAtTime(0, t, 0.15); try { motor.n.stop(t + 0.9); } catch { /* already stopped */ } motor = null; }
    return;
  }
  if (!motor) {
    const n = c.createBufferSource(), gain = c.createGain(), tone = c.createBiquadFilter(), pan = c.createStereoPanner(), echo = c.createGain();
    n.buffer = sound; n.loop = true; tone.type = 'lowpass'; tone.Q.value = 0.5; gain.gain.value = 0;
    n.connect(tone); tone.connect(gain); gain.connect(pan); pan.connect(world); pan.connect(echo); echo.connect(worldWet);
    n.start(t); motor = { n, gain, tone, pan, echo, is: [] };
  }
  // All of it is deep, so a lid holds nothing back: there it runs softer.
  const is = [(listening === 'lid' ? 0.11 : 0.22) * at.gain * (0.6 + 0.4 * pace), 9000 * 0.07 ** at.dull, at.pan, 0.06 * (0.35 + 1.3 * at.far), 0.8 + 0.24 * pace], was = motor.is;
  [motor.gain.gain, motor.tone.frequency, motor.pan.pan, motor.echo.gain, motor.n.playbackRate].forEach((dial, i) => { if (was[i] === undefined || Math.abs(is[i] - was[i]) > 0.02 * Math.abs(i === 2 ? 1 : was[i])) { dial.setTargetAtTime(is[i], t, i === 4 ? 0.15 : 0.07); was[i] = is[i]; } });
}
/** Somebody else goes through a door there: the same doors as your own (`FX`), from their place, and louder than
 *  steps: there are few, and each of them tells you something. */
export function doorAt(fx: 'homeOpen' | 'homeShut' | 'door' | 'doorSlide' | 'doorGlass' | 'doorWood' | 'doorHeavy' | 'doorMetal', place: Place) { for (const { k, gain = 1, rate, at, wet, pick } of FX[fx] as Shot[]) take(k, { place, gain: gain * 1.5, rate, at, wet, pick }); }
/** The hunters' car has pulled up there: a heavy door, and another. */
export function pullUp(place: Place) { take('truckDoor', { place, gain: 0.16, rate: 0.92, at: 0.35, wet: 0.08 }); take('carDoor', { place, gain: 0.22, rate: 0.9, at: 1.05, wet: 0.08 }); }
/** One of them drives into a puddle: the heavier, the deeper the splash. */
export function carSplash({ kind, place }: Pass) { take('carSplash', { place, gain: kind === 'bike' ? 0.26 : 0.36, rate: kind === 'van' || kind === 'corp' ? 0.82 : kind === 'bike' ? 1.2 : 0.95, wet: 0.08 }); }
/** A drone hangs in the air there: one breath of its motors, called again and again. `rate`: lower as it slows down to turn. `steer` with
 *  its id keeps it on its side. */
export function hover(id: number, place: Place, rate: number) { const dials: AudioParam[] = []; if (take('drone', { place, gain: 0.11, rate, exact: true, wet: 0.06, side: (d) => { dials.push(d); } })) driving.set(id, dials); }
/** Its two beeps before it turns. */
export function chirp(place: Place | null) { for (const at of [0, 0.17]) take('cardBeep', { place: place ?? undefined, gain: 0.2, rate: 1.35, exact: true, at, wet: 0.08 }); }
/** Call every frame with where each of them is now (hearing.ts `Wheels.sides`). */
export function steer({ id, pan }: Side) { if (ctx) for (const dial of driving.get(id) ?? []) dial.setTargetAtTime(pan, ctx.currentTime, 0.04); }
/** A driver leans on the horn. `place`: where; none: right in front of you. */
export function honk(place: Place | null) { take('horn', { place, gain: 0.2, wet: 0.14 }); }
/** Streets away: which recording, how loud and how dull the distance makes it. */
const FAR: Record<Far, { k: Take; gain: number; dull: number }> = {
  traffic: { k: 'carPass', gain: 0.042, dull: 0.5 }, horn: { k: 'horn', gain: 0.055, dull: 0.6 }, car: { k: 'carDoor', gain: 0.12, dull: 0.6 }, metro: { k: 'metroFar', gain: 0.1, dull: 0.3 },
};
/** Something streets away, on one side (-1..1). All the air the city needs, with silence in between. */
export function far(what: Far, side: number) {
  const { k, gain, dull } = FAR[what];
  take(k, { place: { gain: 1, pan: 0.8 * side, dull, far: 1 }, gain, rate: rnd(0.97, 1.03), exact: true, wet: 0.5 });
}

// ---------- bodies ----------
/** Your own footsteps: soft shoes on what you walk on. `puddle`: into one (render.ts `puddleAt`). */
export function step(ground: Ground, puddle = false) {
  if (puddle) take('splash', { gain: 0.16 });
  take(ground === 'grass' ? 'grass' : ground === 'floor' ? 'tile' : 'shoes', { gain: ground === 'grass' ? 0.042 : 0.058, rate: ground === 'grass' ? 1.12 : 1 });
}
/** Somebody else's footstep. Boots are a hunter's: heavy, with the gear on their belt; everybody else wears soft shoes. */
export function footfall(p: { boots: boolean; run: boolean; ground: Ground; place: Place; puddle?: boolean }) {
  const { boots, run, ground, place } = p, near = listening === 'lid' ? 1.4 : 1; // the ground carries a boot into the steel
  if (p.puddle) take('splash', { place, gain: (boots ? 0.4 : 0.2) * (run ? 1.3 : 1) });
  if (!boots) { take(ground === 'grass' ? 'grass' : ground === 'floor' ? 'tile' : 'shoes', { place, gain: (ground === 'grass' ? 0.052 : 0.073) * (run ? 1.4 : 1), rate: 1.06 }); return; }
  take(ground === 'grass' ? 'grass' : 'boots', { place, gain: (ground === 'grass' ? 0.15 : 0.175) * (run ? 1.5 : 1) * near, rate: run ? 0.98 : 0.9 });
  if (Math.random() < 0.3) take('keys', { place, gain: run ? 0.06 : 0.04, at: 0.03 });
}
/** Your own breath, in or out. `v`: how hard. */
export function breath(way: 'in' | 'out', v = 1) { take(way === 'in' ? 'breathIn' : 'breathOut', { gain: 0.09 * v, rate: 0.82 + 0.16 * v, wet: 0 }); }
/** The dumpster's lid, from inside or beside it. `crack`: only lifted to look. */
export function lid(way: 'up' | 'down', crack = false) {
  const g = crack ? 0.1 : 0.24;
  take(way === 'up' ? 'lidUp' : 'lidDown', { gain: g, rate: crack ? 1.15 : 1, wet: 0.1 });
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
  // Through a shut lid only the hum of a voice comes (`EARS`), no louder than in the street and without its echo.
  const shut = listening === 'lid';
  let out: AudioNode = q.place ? placed(c, q.place, g * (shut ? 0.6 : 1), shut ? 0 : 0.07) : own(c, g, shut ? 0 : 0.04, false), at = now + 0.02;
  if (q.radio || q.mumbled) {
    const hp = c.createBiquadFilter(), lp = c.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = q.mumbled ? 160 : 420; hp.Q.value = 0.6; lp.type = 'lowpass'; lp.frequency.value = q.mumbled ? 620 : 2900; lp.Q.value = 0.7;
    hp.connect(lp).connect(out); out = hp;
    if (q.radio) { take('radio', { place: q.place, gain: 0.05 }); at += 0.16; }
  }
  n.buffer = voices.sheet; n.playbackRate.value = rate; n.connect(out); n.start(at, voices.from + said[0], said[1]);
  talking.push(at + secs);
  makeRoom(at, secs, q.place ? q.place.gain : 1);
  return at - now + secs;
}

// ---------- the soundtrack (score.ts) ----------
let state: MusicState = 'off', wantedNow = 0, lackNow: Lack | null = null, drowsy = 0, score: Score | null = null, timer = 0;
/** Another window or app is in front: silent, and the score's clock stands still. */
let away = false;
export const musicState = () => state;
/** How dull the music is: your eyes falling shut dull it (not in a chase, not asleep), and so do a shut lid and the rain. */
function toneMusic(secs: number) {
  if (!ctx) return;
  const hz = Math.min(EARS[listening ?? 'street'].music, under(VEIL.music), 18000 * 0.1 ** (state === 'sleep' || state === 'chase' ? 0 : drowsy));
  for (const f of [musicTone, musicWetTone]) f.frequency.setTargetAtTime(hz, ctx.currentTime, secs);
}
/** What the music is about now. `wanted`: your stars; `lack`: what you need most, if it is bad: it gets a player of its own. */
export function music(next: MusicState, wanted = 0, lack: Lack | null = null) {
  const c = ctx, turned = next !== state, sleepy = lack?.need === 'energy' ? lack.much : 0;
  state = next; wantedNow = wanted; lackNow = lack;
  if (!c) return;
  if (turned || Math.abs(sleepy - drowsy) > 0.04) { drowsy = sleepy; toneMusic(0.8); }
  if (turned) conduct();
  keepTime();
}
/** A piece without the click that opens its file: exactly eight bars, however late the decoder starts it. */
function piece(c: AudioContext, file: AudioBuffer) {
  const sr = file.sampleRate, n = Math.round(LOOP * sr), from = clickIn(file.getChannelData(0), sr) + Math.round(MUSIC_AT * sr), b = c.createBuffer(file.numberOfChannels, n, sr);
  for (let i = 0; i < file.numberOfChannels; i++) b.copyToChannel(new Float32Array(file.getChannelData(i).subarray(from, from + n)), i);
  return b;
}
/** The score's clock: runs while there is music to play and somebody to hear it. */
function keepTime() {
  if (!ctx || away || timer || state === 'off') return;
  timer = setInterval(conduct, 50) as unknown as number;
}
function conduct() {
  if (!ctx || ctx.state !== 'running') return;
  score ??= new Score(ctx, musicBus, musicWet, (bed) => plat.recording?.(ctx!, `music-${bed}`).then((file) => piece(ctx!, file)));
  if (state === 'off' && timer) { clearInterval(timer); timer = 0; }
  // Music off: nothing plays and nothing is loaded (battery).
  if (!musicOn) score.stop(0.4); else score.tick(state, wantedNow, lackNow);
}
export const startDrone = () => music('menu');
export const stopDrone = () => music('off');
/** Kept for older calls: chases are part of the score now. */
export const chase = (_on: boolean, _bpm?: number) => {};
