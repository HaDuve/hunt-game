// The city's language (decision 326): nobody speaks English or German, everybody speaks made-up words, like The Sims. A few
// dozen phrases per voice are recorded (scripts/sound/voices.json); here is who has which voice, and which phrase stands for a
// line: about as long as the line takes to say, and the same line is always the same phrase, so whoever listens long enough
// knows what a hunter says when they look into bins. Any line in any language works. Pure: audio.ts plays it.
import { getLang } from './i18n';
import { VOICES, type Voice } from './soundSheet';

/** How they feel: `idle` mutters to themselves, `search` asks around, `alert` shouts. */
export type Mood = 'flat' | 'happy' | 'grumpy' | 'idle' | 'search' | 'alert';
/** Whose voice, and how fast it is played: a little higher or lower tells two people with the same voice apart. */
export type Persona = { voice: Voice; rate: number };
type Kind = 'npc' | 'hunter' | 'rival' | 'walker' | 'guest' | 'runner';
/** Hunters are deep and nobody else is; you and the other hackers are young. */
const CAST: Record<Kind, readonly Voice[]> = {
  hunter: ['onyx', 'fenrir', 'george'], npc: ['bella', 'michael', 'emma', 'lewis'], walker: ['bella', 'michael', 'emma', 'lewis'], guest: ['emma', 'lewis', 'bella', 'michael'], rival: ['nova', 'puck'], runner: ['puck'],
};
const mixed = (n: number) => { let h = (n ^ 0x9e3779b9) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0; return (h ^ (h >>> 16)) >>> 0; };
/** Everybody keeps their voice for the run. */
export function personaOf(kind: Kind, id: number): Persona {
  const all = CAST[kind], spread = kind === 'runner' ? 0 : kind === 'hunter' ? 0.05 : 0.08;
  return { voice: all[Math.abs(id) % all.length], rate: 1 + spread * (mixed(id * 7919 + kind.length) / 2147483648 - 1) };
}

/** How many syllables a written word has, near enough for its length. English leaves out the last e, German says it. */
export function count(word: string): number {
  const w = word.toLowerCase().replace(/[^\p{L}\d]/gu, '');
  if (!w) return 0;
  if (/^\d+$/.test(w)) return Math.min(3, w.length);
  return Math.max(1, Math.min(4, ((getLang() === 'de' ? w : w.replace(/([^aeiouyäöü])e$/, '$1')).match(/[aeiouyäöü]+/g) ?? []).length));
}
/** Not every voice has every mood: the nearest one it has. */
const INSTEAD: Record<Mood, readonly Mood[]> = { flat: ['idle'], happy: ['flat', 'idle'], grumpy: ['flat', 'idle'], idle: ['flat'], search: ['flat'], alert: ['happy', 'flat'] };
/** A syllable takes about this long (seconds). */
const SYLLABLE = 0.17;
/** The phrase this voice says for a line: where it stands on the sheet and how long it is. Null when there is nothing to say. */
export function phraseFor(text: string, who: Persona, mood: Mood): readonly [at: number, secs: number] | null {
  const words = text.toLowerCase().split(/[^\p{L}\d']+/u).filter((w) => count(w) > 0);
  if (!words.length) return null;
  const has = VOICES[who.voice] as Partial<Record<Mood, readonly (readonly [number, number])[]>>, all = has[[mood, ...INSTEAD[mood]].find((m) => has[m]) ?? 'flat']!;
  const secs = words.reduce((n, w) => n + count(w), 0) * SYLLABLE;
  let h = 2166136261;
  for (const ch of words.join(' ')) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  // The one that comes nearest in length, or another that is nearly as near.
  const off = (q: readonly [number, number]) => Math.abs(q[1] - secs), near = [...all].sort((a, b) => off(a) - off(b)).filter((q, _, [best]) => off(q) < off(best) + 0.2);
  return near[mixed(h) % near.length];
}
