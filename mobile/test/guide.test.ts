// The how-to-play guide (guide.ts) stays short, and can't fall behind the rules: what it says is checked against them, and whatever is new in the
// game (a tip, a decision) has to be looked at with the guide in mind before the tests pass.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { Game, type Clock, type Store } from '../src/game/game';
import { TIP_TOPIC, guide } from '../src/game/guide';
import { STREET_TIPS, TIPS } from '../src/game/tips';
import { GuideSheet } from '../src/ui/Guide';
import { Title } from '../src/ui/Covers';
import { GameContext } from '../src/ui/useGame';
import { LEFTOVERS, LETHAL, PING, SPRINT } from '../../src/survival/sim';
import { DEFAULT_CUSTOM, STORY_RULES } from '../../src/survival/custom';
import { ODD } from '../../src/survival/odd';
import { PARTS } from '../../src/survival/street';
import { ROOF } from '../../src/survival/roofs';
import { roofReach } from '../../src/survival/sight';
import { glyphOf, splitLead } from '../../src/survival/icons';
import { DE } from '../../src/survival/i18n.de';
import { setLang } from '../../src/survival/i18n';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
const clock: Clock = { now: () => 1000, seed: () => 424242, setTimeout: () => 0 };
const read = (p: string) => readFileSync(join(__dirname, '../..', p), 'utf8');
const html = (g: Game, C: typeof GuideSheet | typeof Title) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, h(C, { insets: { top: 0, bottom: 0 } })));

describe('the guide follows the rules', () => {
  // Owner, Dec 2026: "find abstractions that dont need numbers, and try to reduce the length of text walls even more".
  it('is short and has no numbers, in both languages', () => {
    for (const [lang, line] of [['en', 75], ['de', 105]] as const) {
      setLang(lang);
      try {
        const g = guide(), lines = [...g.win, ...g.lose, ...g.start].flatMap((x) => [x.name, x.text]);
        for (const x of g.topics) {
          const facts = [...(x.facts ?? []), ...(x.more ?? [])];
          expect(facts.length, `${x.title}: too many lines`).toBeLessThanOrEqual(6);
          lines.push(x.title, x.gist, ...facts, ...(x.rows ?? []).flatMap((r) => [r.name, ...r.text.split('\n')]), ...(x.groups ?? []).flatMap((r) => [r.name, r.text, ...r.items.map((d) => d.name)]));
        }
        expect(lines.filter((x) => /\d/.test(x))).toEqual([]);
        expect(lines.filter((x) => x.length > line)).toEqual([]);
      } finally { setLang('en'); }
    }
  });
  it('what you do is sorted by how the hunters take it', () => {
    const names = () => Object.fromEntries(guide().topics.find((x) => x.id === 'sight')!.groups!.map((x) => [x.tone, x.items.map((d) => d.name)]));
    expect(names().fine).toEqual(['Just walking']);
    expect(names().odd).toContain('Sprinting');
    expect(names().giveaway).toEqual(['Climbing and roofs', 'Wearing hacker gear', 'Stealing', 'Breaking in', 'Walking into their HQ']);
    const was = ODD.sprint;
    ODD.sprint = { ...was, proof: true };
    try { expect(names().giveaway).toContain('Sprinting'); } finally { ODD.sprint = was; }
  });
  it('every thing the game explains with a tip has its place in the guide', () => {
    expect(Object.keys(TIP_TOPIC).sort()).toEqual([...Object.keys(TIPS), ...Object.keys(STREET_TIPS)].sort());
    const ids = new Set<string>(['win', 'start', ...guide().topics.map((x) => x.id)]);
    expect(Object.values(TIP_TOPIC).filter((x) => !ids.has(x))).toEqual([]);
  });
  // Decisions 1 to 301 were read for the first version. If this fails: read your decision as a player, change guide.ts if it
  // changes a rule, and end the decision with "**Guide:** <what you changed there>" or "**Guide:** no change".
  it('every new decision says what it means for the guide', () => {
    const rows = read('docs/decisions.md').split('\n').map((l) => ({ n: +(/^\| (\d+) \|/.exec(l)?.[1] ?? 0), l })).filter((x) => x.n > 0);
    expect(rows.length).toBeGreaterThan(290);
    expect(rows.filter((x) => x.n > 301 && !/\*\*Guide:\*\* \S/.test(x.l)).map((x) => `decision ${x.n} has no "**Guide:**" note`)).toEqual([]);
  });
  it('what it says without a number holds', () => {
    expect(Math.min(...Object.values(LETHAL))).toBe(LETHAL.thirst); // "thirst ends a run fastest"
    expect(roofReach(3)).toBeGreaterThan(roofReach(1)); // "the higher the roof, the further you see"
    expect(ROOF.hunterClimb).toBeGreaterThan(ROOF.climb); // "hunters climb slower"
    expect(PING.every / 60).toBeGreaterThanOrEqual(3); expect(PING.every / 60).toBeLessThanOrEqual(12); // "every few hours"
    expect(Math.min(PING.perDay, PING.perStar)).toBeGreaterThan(0); // "each day and each star brings them sooner"
    expect(PING.coveredMul).toBeGreaterThan(1); // "under a roof they search a wider area"
    expect(SPRINT.dry).toBeLessThan(1); // "before you run out of breath"
    expect(LEFTOVERS.from).toBeGreaterThanOrEqual(18); // "in the evening"
    expect(Object.entries(STORY_RULES).filter(([k, v]) => v === false && k !== 'speedShuts')).toEqual([]); // "Story-Mode has it all"; shut roads only make it harder
    expect([DEFAULT_CUSTOM.hacks, DEFAULT_CUSTOM.mods, DEFAULT_CUSTOM.xp]).toEqual([false, false, false]); // "in Custom Mode you switch them on"
    expect(PARTS.every((p) => [9, 14, 18].some((h) => p.hours.some(([a, b]) => h >= a && h < b)))).toBe(true); // every part has its time of day
  });
});

describe('the guide on screen', () => {
  it('opens from the title, and back closes it', () => {
    const g = new Game(memStore(), clock);
    expect(html(g, Title)).toContain('aria-label="How to play"');
    expect(html(g, GuideSheet)).toBe('');
    g.openGuide();
    const page = html(g, GuideSheet);
    // Winning comes first, then losing, the first steps and the rules.
    const order = ['How you win', 'How you lose', 'Do this first', 'All rules'].map((x) => page.indexOf(x));
    expect(order).toEqual([...order].sort((a, b) => a - b)); expect(order[0]).toBeGreaterThan(0);
    expect(g.back()).toBe(true);
    expect([g.guideOpen, g.screen]).toEqual([false, 'title']);
  });
  it('every icon is drawn, and in German every sentence is German', () => {
    const all = () => { const x = guide(); return [...x.win, ...x.lose, ...x.start, ...x.topics.flatMap((o) => [{ icon: o.icon, name: o.title, text: o.gist }, ...(o.rows ?? []), ...(o.groups ?? []).flatMap((r) => [...r.items.map((d) => ({ ...d, text: d.name })), { icon: o.icon, name: r.name, text: r.text }]), ...[...(o.facts ?? []), ...(o.more ?? [])].map((text) => ({ icon: o.icon, name: o.title, text }))])]; };
    expect(all().filter((x) => !glyphOf(x.icon) && !splitLead(x.icon).icon).map((x) => x.icon)).toEqual([]);
    const en = all();
    setLang('de');
    try {
      expect(all().filter((x, i) => x.text === en[i].text).map((x) => x.text)).toEqual([]);
      expect(DE['How to play']).toBe('Spielanleitung');
    } finally { setLang('en'); }
  });
});
