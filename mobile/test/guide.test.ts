// The how-to-play guide (guide.ts) can't fall behind the rules: its numbers follow the constants, and whatever is new in the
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
import { DISGUISED_RANGE, DRAIN, LETHAL, PING, SPRINT, SURVIVE_DAYS, exitAt } from '../../src/survival/sim';
import { QUICK_DAYS } from '../../src/survival/meta';
import { ODD } from '../../src/survival/odd';
import { HUNTER_VIEW, VIEW } from '../../src/survival/world';
import { SPEED_HUNT } from '../../src/survival/speedHunt';
import { ROOF } from '../../src/survival/roofs';
import { glyphOf, splitLead } from '../../src/survival/icons';
import { DE } from '../../src/survival/i18n.de';
import { setLang } from '../../src/survival/i18n';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
const clock: Clock = { now: () => 1000, seed: () => 424242, setTimeout: () => 0 };
const read = (p: string) => readFileSync(join(__dirname, '../..', p), 'utf8');
const html = (g: Game, C: typeof GuideSheet | typeof Title) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, h(C, { insets: { top: 0, bottom: 0 } })));
const topic = (id: string) => JSON.stringify(guide().topics.find((x) => x.id === id));
/** Runs `f` with a rule's number changed, and puts it back. */
const tuned = <T extends object, K extends keyof T>(o: T, k: K, v: number, f: () => void) => { const was = o[k]; (o as Record<K, unknown>)[k] = v; try { f(); } finally { o[k] = was; } };

describe('the guide follows the rules', () => {
  it('a changed number changes the guide', () => {
    tuned(PING, 'every', 420, () => expect(topic('pings')).toContain('Every 7 hours'));
    tuned(SPEED_HUNT, 'pings', 6, () => expect(topic('speedhunt')).toContain('up to 6 times'));
    tuned(SPRINT, 'speed', 1.5, () => expect(topic('chase')).toContain('50% faster'));
    tuned(SPRINT, 'dry', 0.75, () => expect(topic('chase')).toContain('25% slower'));
    tuned(DRAIN, 'thirst', 90, () => expect(topic('needs')).toContain('Lasts 1.5 h'));
    const win = guide().win.map((x) => `${x.name} ${x.text}`).join();
    for (const days of [QUICK_DAYS, SURVIVE_DAYS]) expect(win).toContain(exitAt(days));
  });
  it('the suspicion table shows the numbers the hunters go by, column by column', () => {
    const { heads, rows } = guide().topics.find((x) => x.id === 'sight')!.table!;
    expect(heads.map((x) => x.to)).toEqual([DISGUISED_RANGE, VIEW, HUNTER_VIEW].map((x) => `< ${x}\u00a0m`));
    const row = (name: string) => rows.find((x) => x.name === name)!.cells;
    expect(row('Sprinting')).toEqual([0, 1, 2].map((i) => ({ jump: `${ODD.sprint.jump![i]}`, rate: `+${ODD.sprint.rate[i]}` })));
    expect(rows.find((x) => x.name === 'Sprinting')!.text).toContain(`near ${ODD.sprint.jump![0]}, middle ${ODD.sprint.jump![1]}, far ${ODD.sprint.jump![2]}\n`); // whole numbers, no "40.0"
    expect(row('Just walking')[2]).toEqual({ jump: null, rate: null }); // far off, plain walking is fine
  });
  it('no number is typed into a sentence', () => {
    const typed = [...read('mobile/src/game/guide.ts').matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
    expect(typed.length).toBeGreaterThan(80);
    expect(typed.filter((x) => /\d/.test(x.replace(/\{\d+\}/g, '')))).toEqual([]);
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
    expect(ROOF.hunterClimb).toBeGreaterThan(ROOF.climb); // "hunters climb slower"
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
    const all = () => { const x = guide(); return [...x.win, ...x.lose, ...x.start, ...x.topics.flatMap((o) => [{ icon: o.icon, name: o.title, text: o.gist }, ...(o.rows ?? []), ...[...(o.facts ?? []), ...(o.more ?? [])].map((text) => ({ icon: o.icon, name: o.title, text }))])]; };
    expect(all().filter((x) => !glyphOf(x.icon) && !splitLead(x.icon).icon).map((x) => x.icon)).toEqual([]);
    const en = all();
    setLang('de');
    try {
      expect(all().filter((x, i) => x.text === en[i].text).map((x) => x.text)).toEqual([]);
      expect(DE['How to play']).toBe('Spielanleitung');
    } finally { setLang('en'); }
  });
});
