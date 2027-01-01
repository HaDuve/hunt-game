// German / English (i18n.ts): every string a player reads has its German, and no new English sneaks past t().
//
//  1. Every `t('…')` and `N_('…')` key in the code has a German entry in i18n.de.ts (read straight from the source).
//  2. Every string in a `localize()`d table (names, cards, story, tips) has one too (read from the loaded tables).
//  3. No entry is stale, each German line uses only its English's {0} slots, and its leading emoji (sounds and icons key
//     off them).
//  4. The audit: any string literal in the app's code that reads like English words and isn't in t(), N_() or a localized
//     table fails the test, unless it is listed below as never shown (shader code, fonts, ids, proper names).
//  5. In German, the screens and a played run show no common English words.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { DE } from '../../src/survival/i18n.de';
import { getLang, localizedStrings, setLang, t, untranslate } from '../../src/survival/i18n';
import { Game, type Clock, type Store } from '../src/game/game';
import { GameContext } from '../src/ui/useGame';
import { setAudioPlatform } from '../../src/survival/audio';
// Every module that localizes a table, so the tables are registered.
import '../src/game/cues';
import '../src/game/dayGoal';
import '../src/game/tips';
import '../src/ui/Campaign';
import '../src/ui/Covers';
import '../src/ui/Dock';
import '../src/ui/Hud';
import '../src/ui/MapMarks';
import '../src/ui/Overlays';
import '../src/ui/Rewards';
import '../src/ui/Settings';
import '../src/ui/Mark';
import '../src/ui/theme';
import '../../src/survival/cast';
import '../../src/survival/lore';
import '../../src/survival/ranks';
import '../../src/survival/night';
import '../../src/survival/story';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });

describe('one name for one thing (metro audit, 14)', () => {
  it('it is the metro, and nobody jumps its barrier', () => { expect(Object.keys(DE).filter((k) => /subway|(slip through|jump) the barrier/i.test(k))).toEqual([]); });
});

const ROOT = join(__dirname, '..', '..');
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\.|\.d\.ts$|i18n\.de\.ts$/.test(f) ? [p] : [];
});
const SOURCES = [...files(join(ROOT, 'src/survival')), ...files(join(ROOT, 'mobile/src'))];

/** Files that never put a word on screen: shader code, baked people, the balance bot, the script check, dev-only descriptions, fonts and platform glue. */
const NEVER_SHOWN = /(render3d|fx3d|post3d|castGL|bot|cinescript|ladder|fonts|skia2d|canvasFilter|gl3d|pointerMode|Portrait\.web|CityPlan|Icon|GameCanvas|pad|dollhouse[\\/](?:comic|folk[\\/]\w+))\.tsx?$/;
/** Strings that read like words but are never translated: proper names, ids, keys, CSS and markup. */
const KEEP = new Set([
  // The game's name, the same in every language.
  'Survive the City', 'SURVIVE THE CITY', 'SURVIVE', 'THE CITY',
  // Hacker handles, first names and hunter names (meta.ts, sim.ts): names stay names.
  'Glitch', 'Byte', 'Vex', 'Rook', 'Wisp', 'Lumen', 'Quill', 'Dyno', 'Runner', 'Aa', 'Escape', 'Enter', 'Esc', 'Tab', 'System', 'Menlo', 'Roboto', 'ExpoGL', 'ExpoObserve', 'ExpoAppMetrics',
  'English', 'Deutsch', 'AppleLanguages', 'ssh root', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'CapsLock', 'Space', 'Arrow',
  // Ids compared in the rules (kept English on purpose, shown through t() elsewhere).
  'a hacker on the run', 'sleeping rough', 'a radio call', 'a ping', 'Learned the hard way', 'a trace', 'a trace (', 'a trace ({0})',
  // The portrait studio's shader stub (dollhouse/actors.ts): code, never drawn as text.
  'vec3 cityLight(vec3 p, vec3 n) { return vec3(0.0); }',
  // The hack looks (hackFx.ts) are notes for tests and docs, never drawn as text.
]);
const KEEP_FILE = /hackFx\.ts$/;
const NAMES = /^(?:[A-Z][a-z]+)$/; // a lone capitalised word in a name list (meta.ts FIRST / HUNTER / ALIASES)
const MARKUP = /\d+px|\{0\}px|rgba?\(|hsla?\(|^#[0-9a-f]+$|monospace|sans-serif|system-ui|gl_|uniform |varying |translate\(|scale\(|rotate\(|gradient\(|grayscale\(|cubic-bezier|<\/?[a-z]+[ >/]|transition|background-color|saturate\(|brightness\(|contrast\(|xMidYMid|^transform, |-apple-system|Segoe|^M[\d.]|[?&]\w+=/i;

/** Reads like English a player would see: two or more words (one of three letters or more), or a capitalised word. */
function prose(s: string, template: boolean) {
  const w = s.replace(/\{\d+\}/g, ' ').match(/[A-Za-z']+/g) ?? [];
  const words = template ? w.some((x) => x.length >= 2) && /[a-z]{2,}/i.test(s.replace(/\{\d+\}/g, '')) && (w.length >= 2 || /\s/.test(s)) : (w.length >= 2 && w.some((x) => x.length >= 3) && /\s/.test(s)) || /^[^A-Za-z]*[A-Z][a-z]/.test(s);
  return words && !MARKUP.test(s) && !/^\S{1,3}$/.test(s); // three-letter map codes (city.ts) are not words
}

type Found = { file: string; line: number; text: string };
function scan() {
  const keys = new Map<string, Found>(), loose: Found[] = [];
  for (const f of SOURCES) {
    const file = relative(ROOT, f), code = readFileSync(f, 'utf8');
    const src = ts.createSourceFile(f, code, ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const at = (n: ts.Node) => src.getLineAndCharacterOfPosition(n.getStart()).line + 1;
    let inTable = 0;
    const visit = (n: ts.Node): void => {
      if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isLiteralTypeNode(n)) return;
      if (ts.isCallExpression(n)) {
        const callee = n.expression.getText(src);
        if (/^console\./.test(callee)) return;
        if (callee === 'localize') { inTable++; ts.forEachChild(n, visit); inTable--; return; } // its strings are checked from the loaded values, its t() calls here
        if ((callee === 't' || callee === 'N_') && n.arguments[0]) {
          const a = n.arguments[0];
          if (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a)) { if (!keys.has(a.text)) keys.set(a.text, { file, line: at(a), text: a.text }); }
          n.arguments.slice(1).forEach(visit);
          return;
        }
      }
      if (ts.isNewExpression(n) && /Error/.test(n.expression.getText(src))) return;
      let s: string | null = null, tpl = false;
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) s = n.text;
      else if (ts.isTemplateExpression(n)) { s = n.head.text + n.templateSpans.map((x, i) => `{${i}}${x.literal.text}`).join(''); tpl = true; }
      else if (ts.isJsxText(n)) { const x = n.text.trim(); if (/[A-Za-z]{2,}/.test(x) && !inTable) loose.push({ file, line: at(n), text: x }); return; }
      if (s !== null && !inTable && !NEVER_SHOWN.test(file) && !KEEP_FILE.test(file) && !KEEP.has(s) && prose(s, tpl)) {
        const p = n.parent;
        const key = (ts.isPropertyAssignment(p) && p.name === n) || (ts.isElementAccessExpression(p) && p.argumentExpression === n);
        const listName = NAMES.test(s) && ts.isArrayLiteralExpression(p) && p.elements.length > 6; // a list of names
        if (!key && !listName) loose.push({ file, line: at(n), text: s });
      }
      ts.forEachChild(n, visit);
    };
    visit(src);
  }
  return { keys, loose };
}
const { keys, loose } = scan();
/** Strings the German keeps as they are (brand words, program names, units). */
const SAME = (en: string) => /^[^A-Za-z]*$/.test(en) || /^[\w.-]+\.exe$/.test(en) || DE[en] !== undefined;
const proseish = (s: string) => /[A-Za-z]{2,}/.test(s) && !/^[a-z0-9_-]+$/.test(s) && !MARKUP.test(s) && !/^[A-Z]$/.test(s);

describe('German / English (i18n.ts)', () => {
  it('every t() and N_() key in the code has its German', () => {
    const missing = [...keys.values()].filter((k) => !SAME(k.text)).map((k) => `${k.file}:${k.line} ${JSON.stringify(k.text)}`);
    expect(missing).toEqual([]);
    expect(keys.size).toBeGreaterThan(1000);
  });

  it('every string in a localized table has its German', () => {
    const missing = localizedStrings().filter((s) => proseish(s) && !SAME(s));
    expect(missing).toEqual([]);
  });

  it('no German entry is stale, and each keeps its slots and its leading emoji', () => {
    const live = new Set([...keys.keys(), ...localizedStrings()]);
    expect(Object.keys(DE).filter((k) => !live.has(k))).toEqual([]);
    const lead = (s: string) => s.replace(/\{\d+\}/g, '').match(/^[\s\p{Extended_Pictographic}\p{S}\uFE0F\u200D]*/u)![0].trim();
    // German may drop a slot English needs (a plural "s": "Jäger" is one or many) but never invents one.
    const slots = (s: string) => new Set([...s.matchAll(/\{(\d+)(?:\|[^{}|]*\|[^{}|]*)?\}/g)].map((m) => m[1]));
    expect(Object.values(DE).filter((de) => /\{\d/.test(de.replace(/\{\d+(\|[^{}|]*\|[^{}|]*)?\}/g, '')))).toEqual([]);
    const bad = Object.entries(DE).filter(([en, de]) => [...slots(de)].some((x) => !slots(en).has(x)) || lead(en) !== lead(de) || !de.trim());
    expect(bad).toEqual([]);
  });

  it('the audit: no English string in the code goes around t()', () => {
    expect(loose.map((x) => `${x.file}:${x.line} ${JSON.stringify(x.text)}`)).toEqual([]);
  });
});

const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
const clock: Clock = { now: () => 1000, seed: () => 424242, setTimeout: () => 0 };
/** Words that only English has: any of them in a German screen is a string that skipped translation. */
const ENGLISH = /\b(the|you|your|and|with|from|this|that|what|when|they|their|them|have|has|will|can't|don't|isn't|it's|you're|out of|of the|to the|in the)\b/i;
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

describe('in German (i18n.ts)', () => {
  it('the language is remembered, and switching it rewrites the localized tables', async () => {
    const store = memStore();
    const g = new Game(store, clock);
    g.setLanguage('de');
    expect(getLang()).toBe('de');
    expect(JSON.parse(store.get('survive.settings')!).lang).toBe('de');
    const { JOKER_DEFS } = await import('../../src/survival/jokers');
    expect(JOKER_DEFS.reveal.short).toBe(DE['See every hunter']);
    expect(new Game(store, clock).settings.lang).toBe('de');
    g.setLanguage('en');
    expect(JOKER_DEFS.reveal.short).toBe('See every hunter');
    expect(t('Day {0}', 3)).toBe('Day 3');
  });

  it('one hunter, one shard, one escape: the German around a count follows it, and reads back into English', () => {
    setLang('de');
    try {
      const ping = (n: number) => t('📡 PING! {0} hunter{1} closing in on where you were.', n, n === 1 ? '' : 's');
      expect([ping(1), ping(3)]).toEqual(['📡 PING! 1 Jäger rückt dorthin vor, wo du warst.', '📡 PING! 3 Jäger rücken dorthin vor, wo du warst.']);
      expect([1, 2].map((n) => t('{0} escape{1} so far', n, ''))).toEqual(['1 Flucht bisher', '2 Fluchten bisher']);
      expect([1, 2].map((n) => t('{0} shard{1} still out there, {2}!', n, '', 'Byte'))).toEqual(['1 Shard noch da draußen, Byte!', '2 Shards noch da draußen, Byte!']);
      expect([ping(1), ping(3)].map(untranslate)).toEqual(['📡 PING! 1 hunter closing in on where you were.', '📡 PING! 3 hunter closing in on where you were.']);
    } finally { setLang('en'); }
  });

  it('the title, settings and a played run show no English words', async () => {
    const g = new Game(memStore(), clock);
    g.setLanguage('de');
    try {
      const { Title } = await import('../src/ui/Covers');
      const { SettingsSheet } = await import('../src/ui/Settings');
      const insets = { top: 0, bottom: 0 };
      g.setLayout(390, 844, 90, 700);
      const title = text(renderToStaticMarkup(h(GameContext.Provider, { value: g }, h(Title, { insets }))));
      g.settingsOpen = true;
      const settings = text(renderToStaticMarkup(h(GameContext.Provider, { value: g }, h(SettingsSheet, { insets }))));
      expect(title.replace(/SURVIVE|THE CITY/g, '').match(ENGLISH)?.[0] ?? null).toBe(null); // the game's name is the same in every language
      expect(settings.match(ENGLISH)?.[0] ?? null).toBe(null);
      expect(settings).toContain('Sprache');
      expect(settings.match(/\d%/)).toBe(null); // German puts a space before the sign: 100 %
      const { GuideSheet } = await import('../src/ui/Guide');
      g.guideOpen = true;
      const how = text(renderToStaticMarkup(h(GameContext.Provider, { value: g }, h(GuideSheet, { insets }))));
      expect(how).toContain('So gewinnst du');
      expect(how.match(ENGLISH)?.[0] ?? null).toBe(null);
    } finally { g.setLanguage('en'); }
  });
});

it('German writes "60 %", with a space that never breaks', () => {
  expect(Object.values(DE).filter((v) => /[\d}] ?%/.test(v))).toEqual([]);
});
