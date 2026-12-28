// The city's language (decision 322): nobody speaks English or German, everybody speaks this, like The Sims. A line is turned
// into made-up words with the rhythm of the real ones, and the same word always becomes the same made-up word: listen long
// enough and you know what a hunter says when they look into bins. Any line in any language works, with no recordings.
//
// Here is what is said (`plan`, pure) and how a throat says it (`tracks`, pure: pitch, four resonances, breath over time).
// `utter` plays the tracks on one oscillator, one noise and a few filters for a whole line, so talking costs next to nothing.

import { getLang } from './i18n';

/** How they feel: `idle` mutters to themselves, `search` asks around, `alert` shouts. */
export type Mood = 'flat' | 'happy' | 'grumpy' | 'idle' | 'search' | 'alert';
/** A voice: pitch (Hz), the length of the throat (1 = average; longer is darker), pace, and how breathy. */
export type Persona = { pitch: number; tract: number; pace: number; breath: number };
/** Everybody keeps their voice for the run. Hunters are low and rough; the others are spread wide. */
export function personaOf(kind: 'npc' | 'hunter' | 'rival' | 'walker' | 'guest' | 'runner', id: number): Persona {
  const u = (n: number) => mixed(id * 7919 + n * 104729 + kind.length * 31) / 4294967296;
  if (kind === 'hunter') return { pitch: 84 + u(1) * 38, tract: 1.05 + u(2) * 0.12, pace: 0.92 + u(3) * 0.16, breath: 0.1 + u(4) * 0.14 };
  if (kind === 'rival') return { pitch: 150 + u(1) * 70, tract: 0.9 + u(2) * 0.1, pace: 1.06 + u(3) * 0.16, breath: 0.1 };
  if (kind === 'runner') return { pitch: 176, tract: 0.94, pace: 1.1, breath: 0.12 };
  return { pitch: 105 + u(1) * 130, tract: 1.08 - u(1) * 0.24, pace: 0.9 + u(3) * 0.28, breath: 0.06 + u(4) * 0.18 };
}
const mixed = (n: number) => { let h = (n ^ 0x9e3779b9) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0; return (h ^ (h >>> 16)) >>> 0; };

// ---------- the sounds ----------
/** Vowels: the first three resonances of an average throat (Hz). */
const V = { a: [730, 1150, 2450], e: [540, 1800, 2500], i: [300, 2200, 2950], o: [560, 880, 2420], u: [330, 950, 2250], y: [480, 1450, 2350] } as const;
type Vowel = keyof typeof V;
/** Consonants. `at`: the resonances they pull the vowel from. `hum`: how much voice goes on in them. `hiss`: noise (Hz, how loud), for `ms`; a
 *  stop is a gap, then a very short hiss. */
type Cons = { at: readonly [number, number, number]; hum: number; ms: number; hiss?: readonly [number, number]; stop?: true };
const C: Record<string, Cons> = {
  b: { at: [250, 900, 2300], hum: 0.25, ms: 55, hiss: [700, 0.5], stop: true }, d: { at: [250, 1750, 2650], hum: 0.25, ms: 50, hiss: [3600, 0.5], stop: true },
  g: { at: [250, 2000, 2300], hum: 0.2, ms: 60, hiss: [1900, 0.6], stop: true }, k: { at: [300, 1950, 2350], hum: 0, ms: 70, hiss: [2000, 1], stop: true },
  t: { at: [300, 1750, 2650], hum: 0, ms: 65, hiss: [4200, 0.9], stop: true }, p: { at: [280, 900, 2300], hum: 0, ms: 65, hiss: [900, 0.7], stop: true },
  s: { at: [320, 1700, 2600], hum: 0, ms: 90, hiss: [6200, 0.55] }, sh: { at: [320, 1850, 2500], hum: 0, ms: 90, hiss: [3000, 0.65] }, f: { at: [300, 1100, 2300], hum: 0, ms: 75, hiss: [4600, 0.25] },
  z: { at: [300, 1700, 2600], hum: 0.35, ms: 70, hiss: [5600, 0.3] }, v: { at: [300, 1100, 2300], hum: 0.5, ms: 55, hiss: [3800, 0.12] },
  m: { at: [270, 1000, 2200], hum: 0.45, ms: 65 }, n: { at: [270, 1600, 2600], hum: 0.45, ms: 60 }, l: { at: [360, 1200, 2700], hum: 0.6, ms: 55 },
  r: { at: [350, 1150, 1650], hum: 0.6, ms: 55 }, w: { at: [310, 680, 2200], hum: 0.6, ms: 60 }, j: { at: [290, 2150, 2900], hum: 0.6, ms: 55 },
};
const STARTS = ['b', 'd', 'g', 'k', 't', 'p', 's', 'sh', 'z', 'v', 'm', 'n', 'l', 'r', 'w', 'j', 'f', 'b', 'd', 'm', 'n', 'l'], ENDS = ['n', 'm', 'l', 'r', 's', 'sh', 'k', 't'], VOWELS = Object.keys(V) as Vowel[];
export type Syllable = { start: string | null; v: Vowel; end: string | null };

/** How many syllables a written word has, near enough for the rhythm. English leaves out the last e, German says it. */
export function count(word: string): number {
  const w = word.toLowerCase().replace(/[^\p{L}\d]/gu, '');
  if (!w) return 0;
  if (/^\d+$/.test(w)) return Math.min(3, w.length);
  const n = ((getLang() === 'de' ? w : w.replace(/([^aeiouyäöü])e$/, '$1')).match(/[aeiouyäöü]+/g) ?? []).length;
  return Math.max(1, Math.min(4, n));
}
/** The made-up word for a real one: always the same. */
export function wordFor(word: string): Syllable[] {
  const w = word.toLowerCase().replace(/[^\p{L}\d]/gu, ''), n = count(w);
  let h = 2166136261;
  for (const ch of w) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  const pick = (k: number, of: number) => mixed(h + k * 2654435761) % of;
  return Array.from({ length: n }, (_, i) => ({
    start: i === 0 && pick(i * 3, 6) === 0 ? null : STARTS[pick(i * 3 + 1, STARTS.length)],
    v: VOWELS[pick(i * 3 + 2, VOWELS.length)],
    end: i === n - 1 && pick(i * 3 + 3, 10) < 4 ? ENDS[pick(i * 3 + 4, ENDS.length)] : null,
  }));
}

// ---------- a line ----------
export type Spoken = Syllable & { /** Seconds: where it begins, where its vowel begins, where it ends. */ at: number; vowel: number; till: number; /** Pitch at both ends, as a share of the voice's own. */ from: number; to: number; loud: number };
export type Plan = { said: Spoken[]; secs: number; mood: Mood };
/** `pace`, `pitch`, how far the pitch moves, `loud`, and how open the throat is pressed (a shout). */
const FEEL: Record<Mood, { pace: number; pitch: number; range: number; loud: number; press: number }> = {
  flat: { pace: 1, pitch: 1, range: 1, loud: 0.8, press: 0.3 }, happy: { pace: 1.06, pitch: 1.14, range: 1.6, loud: 0.85, press: 0.3 }, grumpy: { pace: 0.94, pitch: 0.92, range: 1.1, loud: 0.95, press: 0.5 },
  idle: { pace: 0.84, pitch: 0.92, range: 0.55, loud: 0.75, press: 0.05 }, search: { pace: 1, pitch: 1.06, range: 1.35, loud: 0.8, press: 0.35 }, alert: { pace: 1.16, pitch: 1.5, range: 1.5, loud: 1.15, press: 1 },
};
/** Longer lines stop here (syllables): a bubble is up for two seconds. */
export const MOST = 13;
/** A line as this voice says it in this mood: the rhythm of the words, breaks where the commas are, up at the end of a question. */
export function plan(text: string, who: Persona, mood: Mood, most = MOST): Plan {
  const f = FEEL[mood], clauses = (text.replace(/\p{Extended_Pictographic}|\uFE0F/gu, ' ').match(/[^.,!?…:;]+[.,!?…:;]*/g) ?? []).map((c) => c.trim()).filter((c) => /[\p{L}\d]/u.test(c));
  const said: Spoken[] = [];
  let t = 0;
  for (const clause of clauses) {
    if (said.length >= most) break;
    const asks = /\?$/.test(clause), calls = /!$/.test(clause), words = clause.split(/[\s–—-]+/).map(wordFor).filter((w) => w.length), all = words.reduce((n, w) => n + w.length, 0), first = said.length;
    if (first) t += /[,:;]$/.test(clauses[clauses.indexOf(clause) - 1] ?? '') ? 0.07 : 0.16;
    for (const w of words) {
      for (let i = 0; i < w.length && said.length < most; i++) {
        const k = (said.length - first) / Math.max(1, Math.min(all, most - first) - 1), last = said.length - first === Math.min(all, most - first) - 1, strong = i === 0 && (w.length > 1 || words.length < 3), c = w[i].start ? C[w[i].start!] : null;
        const len = ((strong ? 0.135 : 0.098) + (last ? 0.075 : 0)) / (f.pace * who.pace), on = c ? c.ms / 1000 / Math.sqrt(f.pace * who.pace) : 0.012;
        // The melody: falls along the clause, steps up on strong syllables, and the last one asks, calls or settles.
        const base = f.pitch * (1 + f.range * ((calls ? 0.16 : 0.09) - 0.17 * k + (strong ? 0.09 : 0) + ((said.length * 5) % 3 - 1) * 0.02));
        const to = last ? (asks ? base * (1 + 0.34 * f.range) : calls ? base * (1 - 0.12 * f.range) : base * (1 - 0.16 * f.range)) : base * (1 - 0.03 * f.range);
        const end = w[i].end ? 0.055 : 0;
        said.push({ ...w[i], at: t, vowel: t + on, till: t + on + len + end, from: base, to, loud: f.loud * (strong ? 1 : 0.78) * (calls ? 1.12 : 1) });
        t += on + len + end;
      }
      t += 0.018 / f.pace;
    }
  }
  return { said, secs: said.length ? said[said.length - 1].till + 0.06 : 0, mood };
}

// ---------- the throat ----------
type Point = [at: number, value: number];
/** Everything that moves while a line is said: points in time (seconds), each later than the last, joined by straight lines. */
export type Tracks = { pitch: Point[]; forms: [Point[], Point[], Point[]]; voice: Point[]; hiss: Point[]; hissAt: Point[]; secs: number; press: number };
export function tracks(p: Plan, who: Persona): Tracks {
  const pitch: Point[] = [], forms: Tracks['forms'] = [[], [], []], voice: Point[] = [[0, 0]], hiss: Point[] = [[0, 0]], hissAt: Point[] = [];
  const add = (tr: Point[], at: number, v: number) => { const last = tr[tr.length - 1]; tr.push([last && at <= last[0] ? last[0] + 0.001 : at, v]); };
  const mouth = (at: number, f: readonly number[]) => forms.forEach((tr, i) => add(tr, at, f[i] / who.tract));
  p.said.forEach((q, i) => {
    const c = q.start ? C[q.start] : null, e = q.end ? C[q.end] : null, v = V[q.v], stop = q.till - (e ? 0.055 : 0), wob = (k: number) => 1 + ((((i * 13 + k * 7) % 11) - 5) / 5) * 0.012;
    if (c) {
      add(voice, q.at + 0.008, q.loud * c.hum * 0.7); mouth(q.at + 0.004, c.at);
      if (c.hiss) {
        add(hissAt, q.at, c.hiss[0] / Math.sqrt(who.tract));
        // A stop: silence, then the lips or the tongue let go. The others hiss all along.
        const a = c.stop ? q.vowel - 0.014 : q.at + 0.004, z = c.stop ? q.vowel + 0.01 : q.vowel - 0.004;
        add(hiss, a, c.stop ? 0 : 0.0); add(hiss, c.stop ? a + 0.004 : a + 0.02, c.hiss[1] * q.loud); if (!c.stop) add(hiss, z - 0.02, c.hiss[1] * q.loud * 0.8); add(hiss, z + 0.012, 0);
      }
      add(voice, q.vowel - 0.006, q.loud * c.hum * 0.7); mouth(q.vowel - 0.002, c.at);
    }
    // The mouth takes about 45 ms from the consonant to the vowel, and never holds quite still.
    add(voice, q.vowel + 0.016, q.loud); mouth(q.vowel + 0.045, v);
    add(pitch, q.vowel, q.from * who.pitch * wob(1)); add(pitch, q.vowel + (stop - q.vowel) * 0.45, (q.from * 0.6 + q.to * 0.4) * who.pitch * 1.02 * wob(2)); add(pitch, stop, q.to * who.pitch * wob(3));
    const nx = p.said[i + 1], gap = nx ? nx.at - q.till : 1;
    mouth(stop - 0.03, v.map((f, j) => f * 0.9 + (e ?? (nx?.start ? C[nx.start] : null) ?? { at: v }).at[j] * 0.1));
    add(voice, stop - 0.02, q.loud * 0.8);
    if (e) {
      add(voice, stop + 0.012, q.loud * e.hum * 0.7); mouth(stop + 0.02, e.at);
      if (e.hiss && !e.stop) { add(hissAt, stop, e.hiss[0]); add(hiss, stop, 0); add(hiss, stop + 0.015, e.hiss[1] * q.loud * 0.7); add(hiss, q.till, 0); }
    }
    if (gap > 0.012 || (nx?.start && C[nx.start].hum < 0.3)) add(voice, q.till, 0);
  });
  add(voice, p.secs, 0); add(hiss, p.secs, 0);
  return { pitch, forms, voice, hiss, hissAt, secs: p.secs, press: FEEL[p.mood].press };
}

/** Two throats' worth of overtones: relaxed (dull) and pressed (a shout, bright). One wave each per context. */
const waves = new WeakMap<object, PeriodicWave[]>();
function waveFor(c: BaseAudioContext, press: number) {
  let w = waves.get(c);
  if (!w) {
    w = [1.75, 1.45, 1.15].map((fall) => { const n = 48, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) im[i] = i ** -fall; return c.createPeriodicWave(re, im); });
    waves.set(c, w);
  }
  return w[press > 0.8 ? 2 : press > 0.2 ? 1 : 0];
}
/** How strong each resonance rings, how narrow it is. */
const RING = [{ g: 1, q: 6.5 }, { g: 0.62, q: 10 }, { g: 0.34, q: 13 }] as const;
/** Consonants are about 10 dB quieter than the vowels next to them, as in real speech. */
const HISS = 0.22;
/** Say it: into `out`, from `at` on. `noise`: a fresh, looping noise source. */
export function utter(c: BaseAudioContext, out: AudioNode, at: number, tr: Tracks, who: Persona, noise: AudioBufferSourceNode) {
  const ride = (p: AudioParam, pts: Point[], least = 0) => pts.forEach(([t, v], i) => (i ? p.linearRampToValueAtTime(Math.max(least, v), at + t) : p.setValueAtTime(Math.max(least, v), at + t)));
  const osc = c.createOscillator(), mouth = c.createGain(), breath = c.createGain(), voice = c.createGain(), end = at + tr.secs + 0.08;
  osc.setPeriodicWave(waveFor(c, tr.press)); osc.frequency.value = tr.pitch[0]?.[1] ?? who.pitch; ride(osc.frequency, tr.pitch, 40);
  breath.gain.value = who.breath * 0.5; osc.connect(mouth); noise.connect(breath).connect(mouth);
  voice.gain.setValueAtTime(0, at);
  RING.forEach((r, i) => { const b = c.createBiquadFilter(), g = c.createGain(); b.type = 'bandpass'; b.Q.value = r.q; b.frequency.value = tr.forms[i][0]?.[1] ?? 500; ride(b.frequency, tr.forms[i], 100); g.gain.value = r.g * (i ? 1 + tr.press * 0.6 : 1); mouth.connect(b).connect(g).connect(voice); });
  ride(voice.gain, tr.voice); voice.connect(out);
  if (tr.hissAt.length) {
    const f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.Q.value = 1.3; f.frequency.value = tr.hissAt[0][1]; tr.hissAt.forEach(([t, v]) => f.frequency.setValueAtTime(v, at + t));
    g.gain.setValueAtTime(0, at); ride(g.gain, tr.hiss.map(([t, v]) => [t, v * HISS])); noise.connect(f).connect(g).connect(out);
  }
  osc.start(at); osc.stop(end); noise.start(at); noise.stop(end);
}
