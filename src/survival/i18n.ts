// German / English (owner request, Dec 2026: "add a german / english toggle, localize all user-facing strings of the
// entire app"). English stays the source text in the code: every string a player reads goes through `t()` (built at
// the moment it is shown) or sits in a table wrapped in `localize()` (built once at load, rewritten in place when the
// language changes). The German for each English string lives in i18n.de.ts, keyed by the English text itself, so a
// missing entry falls back to English and i18n.test.ts names it.
//
//   t('Day {0}', n)          the English text with {0}, {1}… slots; German may put the slots in another order.
//   {0|ist|sind}             in the German only: the first word when that argument is 1, else the second.
//   localize({ … })          a data table (names, card texts, story lines): its string leaves follow the language.
import { DE } from './i18n.de';

export type Lang = 'en' | 'de';
export const LANGS: readonly Lang[] = ['en', 'de'];
/** What the toggle shows for each language, in that language. */
export const LANG_NAME: Record<Lang, string> = { en: 'English', de: 'Deutsch' };

let lang: Lang = 'en';
const subs = new Set<(l: Lang) => void>();

export const getLang = (): Lang => lang;
/** "60%", in German "60 %". */
export const percent = (n: number) => `${n}${lang === 'de' ? '\u00a0%' : '%'}`;

/** The player's languages as the phone's system lists them, best first: the app hands them in before the game starts. */
let systemTags: readonly string[] = [];
export function setSystemLanguages(tags: readonly string[]) { systemTags = tags; }

/** The language of a first start: the first one on the device's list that the game speaks, else English. */
export function deviceLang(): Lang {
  try {
    const nav = (globalThis as { navigator?: { language?: string; languages?: readonly string[] } }).navigator;
    // The first list with something in it counts. Intl comes last: on iOS it only knows the languages the app's bundle names.
    const lists = [systemTags, nav?.languages ?? [], [nav?.language], [Intl.DateTimeFormat().resolvedOptions().locale]];
    for (const list of lists) {
      const tags = list.filter((x): x is string => typeof x === 'string' && x.length > 0);
      if (!tags.length) continue;
      for (const tag of tags) {
        const l = LANGS.find((k) => k === tag.toLowerCase().split(/[-_]/)[0]);
        if (l) return l;
      }
      return 'en';
    }
  } catch { /* unreadable: English */ }
  return 'en';
}

/** Switch the language: every localized table is rewritten, then every listener hears it (the UI re-renders). */
export function setLang(l: Lang) {
  if (l !== 'en' && l !== 'de') return;
  if (typeof document !== 'undefined' && document.documentElement) document.documentElement.lang = l; // a browser's screen reader speaks it
  if (l === lang) return;
  lang = l;
  for (const leaf of leaves) leaf.o[leaf.k] = tr(leaf.en);
  for (const f of subs) f(l);
}
export function onLang(f: (l: Lang) => void) { subs.add(f); return () => { subs.delete(f); }; }

const tr = (en: string) => (lang === 'de' ? DE[en] ?? en : en);

/** `{0}`, or a German word that follows the number: `{0|rückt|rücken}`. */
const SLOT = /\{(\d+)(?:\|([^{}|]*)\|([^{}|]*))?\}/g;
/** The text a player reads, in the current language. `{0}`, `{1}`… take the arguments, in any order the language needs. */
export function t(en: string, ...args: unknown[]): string {
  const s = tr(en);
  return args.length ? s.replace(SLOT, (m: string, i: string, one?: string, many?: string) => (+i >= args.length ? m : one === undefined ? String(args[+i]) : +(args[+i] as number) === 1 ? one : many!)) : s;
}

/**
 * The English a translated line was built from (the world cues in cues.ts read the English). Whole lines are looked up
 * directly; built ones are matched against every German template, the one with the most fixed text winning, and their
 * slots are carried over as they are. In English, or for a line nobody translated, the text comes back unchanged.
 */
export function untranslate(text: string): string {
  if (lang === 'en') return text;
  if (!back) {
    back = new Map(Object.entries(DE).map(([en, de]) => [de, en]));
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    templates = Object.entries(DE).filter(([, de]) => /\{\d+\}/.test(de)).map(([en, de]) => {
      const slots: number[] = [];
      const re = new RegExp(`^${de.split(/(\{[^{}]+\})/).map((p) => { const m = p.match(/^\{(\d+)(?:\|(.*)\|(.*))?\}$/); if (!m) return esc(p); if (m[2] !== undefined) return `(?:${esc(m[2])}|${esc(m[3])})`; slots.push(+m[1]); return '([\\s\\S]*?)'; }).join('')}$`, 'u');
      return { en, re, slots, fixed: de.replace(/\{[^{}]+\}/g, '').length };
    }).sort((a, b) => b.fixed - a.fixed);
  }
  const whole = back.get(text);
  if (whole !== undefined) return whole;
  for (const x of templates!) {
    const m = text.match(x.re);
    if (!m) continue;
    const args: string[] = [];
    x.slots.forEach((slot, i) => { args[slot] = back!.get(m[i + 1]) ?? m[i + 1]; });
    return x.en.replace(/\{(\d+)\}/g, (all, i: string) => args[+i] ?? '');
  }
  return text;
}
let back: Map<string, string> | null = null;
let templates: { en: string; re: RegExp; slots: number[]; fixed: number }[] | null = null;

/** A number as the player's language writes it: 6,009 and 6.4 in English, 6.009 and 6,4 in German. */
export const num = (n: number, decimals = 0) => n.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/** Marks English kept as an id (a hunter's lead, what a local saw you doing) and shown later through `t(value)`. */
export const N_ = (en: string) => en;

/** Keys whose values are ids, icons or colours, never text: localize() leaves them alone. */
const SKIP = new Set(['id', 'key', 'icon', 'emoji', 'glyph', 'group', 'tag', 'kind', 'color', 'colour', 'tone', 'sfx', 'sound', 'cue', 'mood', 'look', 'on', 'type', 'at', 'path']);
type Leaf = { o: Record<string | number, unknown>; k: string | number; en: string };
const leaves: Leaf[] = [];
/** Every English string the localized tables hold (i18n.test.ts checks each one has its German). */
export const localizedStrings = () => [...new Set(leaves.map((l) => l.en))];

/**
 * A data table whose strings follow the language: every string leaf (in objects and arrays, however deep) is noted
 * with its English, and rewritten in place on each `setLang`. Keys in SKIP (ids, icons, colours) are left alone.
 */
export function localize<T>(x: T, skip: readonly string[] = []): T {
  const seen = new Set<unknown>();
  const walk = (o: Record<string | number, unknown>) => {
    if (seen.has(o)) return;
    seen.add(o);
    for (const k of Object.keys(o)) {
      if (!Array.isArray(o) && (SKIP.has(k) || skip.includes(k))) continue;
      const v = o[k];
      if (typeof v === 'string') { leaves.push({ o, k, en: v }); if (lang !== 'en') o[k] = tr(v); }
      else if (v && typeof v === 'object' && !(v instanceof Map) && !(v instanceof Set)) walk(v as Record<string, unknown>);
    }
  };
  if (x && typeof x === 'object') walk(x as Record<string, unknown>);
  return x;
}

/** Lower-case for running text. English only: German nouns keep their capital. */
export const lower = (s: string): string => (lang === 'en' ? s.toLowerCase() : s);
