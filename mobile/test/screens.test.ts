// The screens render without errors (#61 caught/escaped/collapsed/spoils debriefs, #54 threat screen and city map), and what they draw is read
// back from the rendered markup: tone colours, the CCTV figure's request, the stars, the radio flash, the catch lock.
// Each screen is rendered to static markup (react-dom/server) with the real Game behind it; react-native, reanimated, svg and the portrait are
// the small stand-ins in rn-mock.ts. (react-test-renderer is deprecated for React 19 and not installed.)
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());

import { CINE, DEPLOY, Game, type Store } from '../src/game/game';
import { GameContext } from '../src/ui/useGame';
import { T } from '../src/ui/theme';
import { DEBRIEF_TONE, type DebriefKind } from '../src/ui/debrief';
import { CITY, KINDS } from '../../src/survival/city';
import { lockBox, CATCH } from '../../src/survival/catch';
import { motion } from './rn-mock';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });

class FakeClock {
  t = 1000; private q: { at: number; f: () => void }[] = []; private seeds = 0;
  now = () => this.t;
  seed = () => 424242 + 7919 * this.seeds++;
  setTimeout = (f: () => void, ms: number) => { this.q.push({ at: this.t + ms, f }); this.q.sort((a, b) => a.at - b.at); };
  advance(ms: number, g?: Game, fps = 60) {
    const end = this.t + ms;
    while (this.t < end) { this.t = Math.min(end, this.t + 1000 / fps); while (this.q.length && this.q[0].at <= this.t) this.q.shift()!.f(); g?.frame(this.t); }
  }
}
const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
const insets = { top: 0, bottom: 0 };
let clk: FakeClock, g: Game;
beforeEach(() => { motion.reduced = false; clk = new FakeClock(); g = new Game(memStore(), clk); g.setLayout(390, 844, 90, 700); });
const render = (el: ReactElement) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, el));
const deployed = () => { g.enter(); g.introDone(); g.deploy(); clk.advance(200 + 4 * DEPLOY.step + 1000, g); g.skipLineup(); g.breakoutSkip(); };
const ended = (kind: DebriefKind) => {
  deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
  g.s.result = kind === 'caught' ? { kind, by: g.s.hunters[0].id } as never : { kind } as never;
  clk.advance(150, g); clk.advance(kind === 'collapsed' ? 5000 : CINE.ms + 1500, g);
  expect(g.screen).toBe('result');
};
/** All the `attr="…"` values of one element kind in the markup. */
const attrs = (html: string, tag: string, attr: string) => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*?\\b${attr}="([^"]*)"`, 'g'))].map((m) => m[1]);
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

describe('the debrief renders for every ending (#61)', () => {
  for (const kind of ['caught', 'win', 'collapsed'] as const) {
    it(`${kind}: the case file renders with its headline and the CCTV figure in the tone's colour`, async () => {
      const { Result } = await import('../src/ui/Covers');
      ended(kind);
      const html = render(h(Result, { insets }));
      const tone = DEBRIEF_TONE[kind];
      expect(text(html)).toContain(g.debrief()!.heading);
      expect(html).toContain(`${tone.tag}`);
      // The freeze frame asks for a full-length security-camera portrait of you, lit in the tone's colour.
      const [fig] = [...html.matchAll(/<portrait\b([^>]*)>/g)].map((m) => m[1]);
      expect(fig).toContain('cctv="true"'); expect(fig).toContain('full="true"');
      expect(fig).toContain(`rim="${T[tone.light]}"`);
      // The headline slam is in the meaning's colour: danger red for caught, mint for escaped, never amber.
      expect(html).toContain(T[tone.light]);
    });
  }
  it('the caught tone is the danger red, escaped mint, collapsed muted', () => {
    expect(T[DEBRIEF_TONE.caught.light]).toBe(T.danger); expect(T[DEBRIEF_TONE.win.light]).toBe(T.mint); expect(T[DEBRIEF_TONE.collapsed.light]).toBe(T.muted);
  });
  it('the spoils render for every ending, with the pick cards', async () => {
    const { Spoils } = await import('../src/ui/Covers');
    for (const kind of ['caught', 'win', 'collapsed'] as const) {
      beforeEachGame();
      ended(kind); g.toSpoils();
      expect(g.screen).toBe('spoils');
      const html = render(h(Spoils, { insets }));
      expect(html.length).toBeGreaterThan(200);
      expect(html).not.toContain('NaN'); expect(html).not.toContain('undefined');
    }
  });
});
function beforeEachGame() { clk = new FakeClock(); g = new Game(memStore(), clk); g.setLayout(390, 844, 90, 700); }

describe('wanted stars (#61)', () => {
  it('lit stars are the one danger red, never amber; unlit ones are outlines', async () => {
    const { WantedStars } = await import('../src/ui/WantedStars');
    const html = render(h(WantedStars, { wanted: 2 }));
    const polys = [...html.matchAll(/<svg-polygon\b([^>]*)>/g)].map((m) => m[1]).filter((a) => !/fill="none"[^>]*strokeopacity/.test(a));
    expect(polys.length).toBeGreaterThanOrEqual(3);
    const fills = attrs(html, 'svg-polygon', 'fill');
    expect(fills.filter((f) => f === T.danger)).toHaveLength(2);
    expect(html).not.toContain(T.amber);
  });
});

describe('the radio flash (#61)', () => {
  it('slides in like a toast with a danger-red edge, and holds still under reduced motion', async () => {
    const { RadioFlash } = await import('../src/ui/Effects');
    g.radio = { id: 1, text: 'Hoodie on the run!' };
    const html = render(h(RadioFlash, { h: 800 }));
    expect(text(html)).toContain('Hoodie on the run!');
    expect(html).toContain(T.danger);
    expect(html).toContain('animationName');
    motion.reduced = true;
    const calm = render(h(RadioFlash, { h: 800 }));
    expect(text(calm)).toContain('Hoodie on the run!');
    expect(calm).not.toContain('animationName');
    g.radio = null;
    expect(render(h(RadioFlash, { h: 800 }))).toBe('');
  });
});

describe('the catch lock is a UI overlay in the danger red (#60)', () => {
  it('draws four brackets and the label in T.danger, and nothing in grey', async () => {
    const { LockBoxView } = await import('../src/ui/Effects');
    const b = lockBox(CATCH.freeze + CATCH.grade + CATCH.lock, { x: 195, y: 420 }, 390, 844)!;
    const html = render(h(LockBoxView, { b }));
    expect(text(html)).toContain('TARGET LOCKED');
    const borders = [...html.matchAll(/&quot;borderColor&quot;:&quot;([^&]*)&quot;/g)].map((m) => m[1]);
    expect(borders).toHaveLength(4);
    for (const c of borders) expect(c).toBe(T.danger);
    expect(html).toContain(T.danger);
  });
});

describe('the threat screen and the city map render (#54)', () => {
  it('the briefing, the lineup and the map render without errors', async () => {
    const { Brief, Lineup } = await import('../src/ui/Covers');
    const { CityMap } = await import('../src/ui/Overlays');
    g.meta.runs = 1; g.meta.perks = ['bottle']; g.meta.loadout = [];
    g.enter(); g.introDone();
    expect(g.screen).toBe('brief');
    expect(render(h(Brief, { insets })).length).toBeGreaterThan(200);
    g.deploy();
    expect(g.screen).toBe('deploy');
    clk.advance(200 + 4 * DEPLOY.step + 1000, g);
    const lineup = render(h(Lineup, { insets }));
    expect(lineup.length).toBeGreaterThan(200);
    expect(lineup).toContain('<portrait');
    g.skipLineup(); g.breakoutSkip(); clk.advance(CINE.ms + 300, g);
    g.toggleMap();
    const map = render(h(CityMap, { maxWidth: 390 }));
    expect(map.length).toBeGreaterThan(500);
    expect(map).not.toContain('NaN');
  });
  it('the map draws every district in its own colour, none in the metro cyan, and no danger-red', async () => {
    const { CityMap } = await import('../src/ui/Overlays');
    deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
    g.toggleMap();
    const map = render(h(CityMap, { maxWidth: 390 }));
    const strokes = new Set([...attrs(map, 'svg-rect', 'stroke'), ...attrs(map, 'svg-path', 'stroke'), ...attrs(map, 'svg-rect', 'fill')]);
    for (const d of CITY) expect(map.toLowerCase(), d.key).toContain(d.color);
    for (const d of CITY) expect(d.color).not.toBe(T.cyan);
    expect(map).not.toContain(T.danger); // barriers are a muted token now: danger red is for danger
    expect(KINDS.length).toBe(12);
    expect(strokes.size).toBeGreaterThan(3);
  });
});
