// The screens render without errors (#61 caught/escaped/collapsed/spoils debriefs, #54 threat screen and city map), and what they draw is read
// back from the rendered markup: tone colours, the CCTV figure's request, the stars, the radio flash, the catch lock.
// Each screen is rendered to static markup (react-dom/server) with the real Game behind it; react-native, reanimated, svg and the portrait are
// the small stand-ins in rn-mock.ts. (react-test-renderer is deprecated for React 19 and not installed.)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { CINE, DEPLOY, Game, type Store } from '../src/game/game';
import { GameContext } from '../src/ui/useGame';
import { T } from '../src/ui/theme';
import { DEBRIEF_TONE, type DebriefKind } from '../src/ui/debrief';
import { SPOILERS } from '../src/ui/ending';
import { CITY, KINDS } from '../../src/survival/city';
import { HOODS, PERKS, featText } from '../../src/survival/meta';
import { lockBox, CATCH } from '../../src/survival/catch';
import { LOOP } from '../../src/survival/sim';
import { hostLook } from '../../src/survival/dollhouse/look';
import { motion } from './rn-mock';
import { setAudioPlatform } from '../../src/survival/audio';
import { STACK } from '../src/brand/logoPaths';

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
const deployed = () => { g.enter(); g.introDone(); g.deploy(); clk.advance(200 + 4 * DEPLOY.step + 1000, g); g.skipLineup(); g.breakoutSkip(); g.closeControls(); };
const ended = (kind: DebriefKind, feats: Record<string, number> = {}) => {
  deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
  Object.assign(g.s.rpg!.stats, feats);
  g.s.result = kind === 'caught' ? { kind, by: g.s.hunters[0].id } as never : { kind } as never;
  clk.advance(150, g); clk.advance(kind === 'collapsed' ? 5000 : CINE.ms + 1500, g);
  expect(g.screen).toBe('result');
};
/** All the `attr="…"` values of one element kind in the markup. */
const attrs = (html: string, tag: string, attr: string) => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*?\\b${attr}="([^"]*)"`, 'g'))].map((m) => m[1]);
/** Everything a player can read or hear: the text and the accessibility labels and hint cards in the markup. */
const html2 = (html: string) => html.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

describe('the HUD audit: quick fixes', () => {
  it('a safe crime and opening hours are plain lines, neither a cost nor a gain', async () => {
    const { MarkPill } = await import('../src/ui/Mark');
    const m = { id: 'picklock', icon: 'lock', word: 'Pick the lock', gain: '', loss: '', notes: [{ text: 'Closed till 16:00' }, { icon: 'hide', text: 'Nobody sees you' }], seen: 'crime' as const, runs: false, left: 1, progress: null, going: false, chat: null, stay: null };
    const html = render(h(MarkPill, { m, onPress: () => {} }));
    expect(text(html)).toContain('Closed till 16:00'); expect(text(html)).toContain('Nobody sees you');
    expect(html).not.toMatch(/[+−] /); expect(html).not.toContain(T.dangerSoft); expect(html).not.toContain('more after this');
  });
  it('a paused street says so above the dock, and only then', async () => {
    const { Dock } = await import('../src/ui/Dock');
    deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
    const dock = () => text(render(h(Dock, { frame: null })));
    g.setSpeed(1); expect(dock()).not.toContain('Game paused');
    g.setSpeed(0); expect(dock()).toContain('Game paused');
    g.toggleLog(); expect(dock()).not.toContain('Game paused');
  });
});

describe('the pill in a chat (owner, Dec 2026)', () => {
  const chat = { hearts: 1, stage: 'Warm', next: 'May give you a ride', spent: false, risk: 'Checks the time', last: false, on: true, beat: 0.5 };
  const base = { icon: 'chat', gain: '', loss: '', seen: 'cover' as const, runs: true, left: 0, progress: 0.5, going: false, chat, stay: null };
  it('is one pill while you only talk; something to ask for opens beside it and the chat closes to a circle', async () => {
    const { MarkRow } = await import('../src/ui/Mark');
    const talk = text(render(h(MarkRow, { m: { ...base, id: 'talking', word: 'Chatting' }, onPress: () => {} })));
    expect(talk).toContain('Chatting'); expect(talk).toContain('Warm'); expect(talk).toContain('Checks the time');
    const html = render(h(MarkRow, { m: { ...base, id: 'share', word: 'Share', gain: 'A drink', progress: null, runs: false }, onPress: () => {} })), ask = text(html);
    expect(ask).toContain('Share'); expect(ask).toContain('A drink');
    // The circle has no words, only what a screen reader says.
    expect(ask).not.toContain('Warm'); expect(html).toContain('Chatting. Warm. May give you a ride. Checks the time');
  });
});

describe('the debrief renders for every ending (#61)', () => {
  for (const kind of ['caught', 'win', 'collapsed'] as const) {
    it(`${kind}: the case file leads with what CAM 07 sees, then the one card, the score line and the folded case file`, async () => {
      const { Result } = await import('../src/ui/Covers');
      ended(kind);
      const html = render(h(Result, { insets })), said = text(html), d = g.debrief()!, tone = DEBRIEF_TONE[kind];
      expect(html).toContain(T[tone.light]);
      const order = [tone.mark, d.heading, ...(kind === 'win' ? ['Stop the corporation'] : []), d.card.title, ' days', 'Full case file'].map((x) => said.indexOf(x));
      expect(order).not.toContain(-1); expect(order).toEqual([...order].sort((a, b) => a - b));
      // Folded: the numbers behind it are not on the page.
      expect(said).not.toContain('Times spotted');
      const figs = [...html.matchAll(/<portrait\b([^>]*)>/g)].map((m) => m[1]);
      if (kind === 'win') { expect(figs).toEqual([]); return; } // it lost you
      expect(figs[0]).toContain('cctv="true"'); expect(figs[0]).toContain(`rim="${T[tone.light]}"`);
      expect(figs).toHaveLength(kind === 'caught' ? 2 : 1);
      if (kind === 'caught') { expect(figs[1]).toContain('look="hunter"'); expect(said).toContain(`by ${g.s.hunters[0].name}`); }
    });
  }
  it('in German no English is left on the case file, and numbers are written the German way', async () => {
    const { Result } = await import('../src/ui/Covers');
    g.setLanguage('de');
    try {
      for (const [kind, word, stamp] of [['caught', 'GEFASST', 'VERHAFTET'], ['win', 'ENTKOMMEN', 'KEIN ZIEL'], ['collapsed', 'KOLLABIERT', 'AM BODEN']] as const) {
        beforeEachGame(); g.setLanguage('de'); ended(kind);
        g.standing = { ...g.standing!, entry: { ...g.standing!.entry, score: 6009 } };
        const said = text(render(h(Result, { insets })));
        for (const w of [word, stamp, '6.009', 'Tage']) expect(said).toContain(w);
        expect(said.match(/\b(the|you|your|and|CAUGHT|ESCAPED|COLLAPSED|ARRESTED|TARGET|DOWN|SCORE|days|by)\b/)?.[0] ?? null).toBe(null);
        expect(g.beat?.title ?? word).toBe(word);
      }
    } finally { g.setLanguage('en'); }
  });
  it('the caught tone is the danger red, escaped mint, collapsed muted', () => {
    expect(T[DEBRIEF_TONE.caught.light]).toBe(T.danger); expect(T[DEBRIEF_TONE.win.light]).toBe(T.mint); expect(T[DEBRIEF_TONE.collapsed.light]).toBe(T.muted);
  });
  it('the spoils render for every ending, with the pick cards', async () => {
    const { Spoils } = await import('../src/ui/Covers');
    for (const kind of ['caught', 'win', 'collapsed'] as const) {
      beforeEachGame();
      // Two feats done: you pick. One: it is yours.
      ended(kind, kind === 'win' ? { looks: 3 } : { looks: 3, jacks: 3 }); g.toSpoils();
      expect(g.screen).toBe('spoils');
      const html = render(h(Spoils, { insets })), said = text(html);
      expect(said).toContain('Civvies kit');
      expect([said.includes('Keep one mod'), said.includes('New mod'), said.includes('Change clothes 3 times')]).toEqual(kind === 'win' ? [false, true, true] : [true, false, false]);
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
    g.radio = { id: 1, text: 'Hoodie on the run!', call: 'VEX-03', look: 'default' };
    const html = render(h(RadioFlash, { top: 160 }));
    expect(text(html)).toContain('Hoodie on the run!');
    // A transmission, not a toast with an icon (QA round, Dec 2026): the callsign, no radio glyph.
    expect(text(html)).toContain('VEX-03');
    expect(html).not.toMatch(/📻|data-icon="radio"/);
    expect(html).toContain(T.danger);
    expect(html).toContain('animationName');
    motion.reduced = true;
    const calm = render(h(RadioFlash, { top: 160 }));
    expect(text(calm)).toContain('Hoodie on the run!');
    expect(calm).not.toContain('animationName');
    g.radio = null;
    expect(render(h(RadioFlash, { top: 160 }))).toBe('');
  });
});

describe('the catch lock is a UI overlay in the danger red (#60)', () => {
  it('draws four brackets in T.danger and nothing else: no words, no crosshair', async () => {
    const { LockBoxView } = await import('../src/ui/Effects');
    const b = lockBox(CATCH.freeze + CATCH.grade + CATCH.lock, { x: 195, y: 420 }, 160, 390, 844)!;
    const html = render(h(LockBoxView, { b }));
    expect(text(html).trim()).toBe('');
    expect(html).toContain('aria-label="TARGET LOCKED"');
    expect(html).not.toContain('backgroundColor');
    const borders = [...html.matchAll(/&quot;borderColor&quot;:&quot;([^&]*)&quot;/g)].map((m) => m[1]);
    expect(borders).toHaveLength(4);
    for (const c of borders) expect(c).toBe(T.danger);
    expect(html).toContain(T.danger);
  });
});

describe('contact lore cards', () => {
  const app = { skin: 1, hair: 2, len: 1 as const, beard: false };
  it('who lives where is on the map, by name; the loadout is hackers and mods only', async () => {
    const { Brief, Lineup } = await import('../src/ui/Covers');
    g.meta.runs = 2;
    g.meta.contacts = [{ name: 'Mo Reyes', role: 'cleaner', app, key: CITY[0].key, since: 1, help: { runs: 2, tips: 1, food: 2 } }];
    g.enter(); g.introDone();
    const html = render(h(Brief, { insets }));
    expect(text(html)).not.toContain('Mo Reyes');
    for (const x of HOODS) expect(html).toContain(`aria-label="${x.name}"`);
    g.setup.contacts = [g.meta.contacts[0]];
    g.deploy(); g.showDropMap();
    expect(text(render(h(Lineup, { insets })))).toContain('Mo Reyes');
  });
  it('one tile stands for every locked mod and lists how each is earned; Back closes it', async () => {
    const { Brief } = await import('../src/ui/Covers');
    g.meta.runs = 2; g.meta.perks = ['bottle']; g.enter(); g.introDone();
    const n = Object.keys(PERKS).length - 1;
    expect(text(render(h(Brief, { insets })))).toContain(`${n} to earn`);
    g.meta.tries = { chases: 2, looks: 3 };
    g.showLocks(true);
    const list = text(render(h(Brief, { insets })));
    for (const k of Object.keys(PERKS) as (keyof typeof PERKS)[]) if (k !== 'bottle') { expect(list).toContain(PERKS[k].name); expect(list).toContain(featText(k)); }
    // Your best shows while it falls short, never as "3 of 3" next to a lock.
    expect(list).toContain('Your best: 2'); expect(list).not.toContain('Your best: 3');
    // With no mod at all the tile names the easiest one.
    g.showLocks(false); g.meta.perks = [];
    expect(text(render(h(Brief, { insets })))).toContain('Change clothes 3 times'); g.showLocks(true);
    expect(g.back()).toBe(true); expect(g.locksOpen).toBe(false); expect(g.screen).toBe('brief');
  });
  it('a card holds lore, what they do in a run, and how they helped from the save; the end screen shows the run you met them', async () => {
    const { contactHint } = await import('../src/ui/Covers');
    const c = contactHint({ name: 'Mo Reyes', role: 'cleaner', app, key: 'oldtown', since: 1, help: { runs: 2, tips: 1, food: 2 } });
    if (typeof c === 'string') throw new Error('expected a card');
    expect(c.title).toBe('Mo Reyes'); expect(c.sub).toBe('Contact · Old Town');
    expect(c.text).toContain('Invisible on every street');
    expect(c.rows?.map((r) => r[1]).join(' ')).toContain('No car, so no lifts');
    expect(c.rows?.at(-1)?.[1]).toBe('On your side since run 1, in 2 runs. 1 rumour and 2 meals.');
    const fresh = contactHint({ name: 'Ada Lind', role: 'worker', app, key: 'downtown', since: 3, help: { runs: 1, water: 1 } }, 'new');
    if (typeof fresh === 'string') throw new Error('expected a card');
    expect(fresh.sub).toContain('Future ally');
    expect(fresh.rows?.at(-1)?.[1]).toBe('On your side since run 3. 1 bottle of water.');
  });
  it('closing a run writes what each contact did into the save', () => {
    deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
    const people = g.s.people.flat();
    const met = people.find((n) => !n.loyal)!, fresh = people.find((n) => n !== met && !n.loyal)!;
    g.meta.contacts = [{ name: met.name, role: met.role, app: met.app, key: CITY[met.district].key, since: 1 }];
    met.contact = true; met.loyal = true; met.favours = { tips: 1, lift: 1 };
    fresh.loyal = true; fresh.favours = { food: 1 };
    g.s.result = { kind: 'caught', by: g.s.hunters[0].id } as never;
    clk.advance(150, g); clk.advance(CINE.ms + 1500, g);
    expect(g.screen).toBe('result');
    const old = g.meta.contacts.find((c) => c.name === met.name)!, made = g.meta.contacts.find((c) => c.name === fresh.name)!;
    expect(old.help).toEqual({ runs: 1, tips: 1, lift: 1 });
    expect(made.help).toEqual({ runs: 1, food: 1 });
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
    expect(lineup).not.toContain('Deploy');
    // Top down: the boss, then the elites, then one badge of rookies per squad (or a nemesis by name) that adds up to everyone.
    const l = g.lineup!;
    expect(lineup).toContain('The hunters');
    for (let i = 1; i < l.cast.length; i++) if (l.cast[i].rank === 1) expect(lineup.indexOf(l.cast[0].name)).toBeLessThan(lineup.indexOf(l.cast[i].name));
    expect(l.cast.length + [...lineup.matchAll(/>\+(\d+) rookies?</g)].reduce((a, m) => a + +m[1], 0)).toBe(l.total);
    g.showDropMap();
    const drop = render(h(Lineup, { insets }));
    expect(drop).toContain('Deploy');
    expect(drop).toContain('City map');
    expect(drop).not.toContain('<portrait');
    expect(drop).not.toContain('NaN');
    g.skipLineup(); g.breakoutSkip(); g.closeControls(); clk.advance(CINE.ms + 300, g);
    g.toggleMap();
    const map = render(h(CityMap, { maxWidth: 370, maxHeight: 820 }));
    expect(map.length).toBeGreaterThan(500);
    expect(map).not.toContain('NaN');
  });
  it('the map draws every district in its own colour, none in the metro cyan, and no danger-red', async () => {
    const { CityMap } = await import('../src/ui/Overlays');
    deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
    g.toggleMap();
    const map = render(h(CityMap, { maxWidth: 370, maxHeight: 820 }));
    const strokes = new Set([...attrs(map, 'svg-rect', 'stroke'), ...attrs(map, 'svg-path', 'stroke'), ...attrs(map, 'svg-rect', 'fill')]);
    for (const d of CITY) expect(map.toLowerCase(), d.key).toContain(d.color);
    for (const d of CITY) expect(d.color).not.toBe(T.cyan);
    // Barriers are a muted token: danger red is for danger, and that is one thing here, the band and the eye on the sign of the hunters' HQ (338).
    expect(map.split(T.danger).length - 1).toBe(2);
    expect(KINDS.length).toBe(12);
    expect(strokes.size).toBeGreaterThan(3);
  });
});

describe('the metro ride shows the train (metro audit, problem 5)', () => {
  const aboard = (passed: number, caught = false) => {
    if (!g.started) { deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null; }
    const s = g.s, order = CITY.filter((c) => c.hasSubway).map((c) => c.id);
    s.travel = { mode: 'subway', from: order[0], to: order[1], at: 0, depart: s.t, arrive: s.t + LOOP.leg, loop: { order, i: 1, passed, start: order[0], caught } } as unknown as typeof s.travel;
  };
  const sheet = async () => render(h((await import('../src/ui/Overlays')).CityMap, { maxWidth: 370, maxHeight: 820 }));
  /** The city map draws every district in its own colour. */
  const plan = (html: string) => CITY.every((c) => html.toLowerCase().includes(c.color));
  afterEach(() => hostLook(null));
  it('the picture replaces the map and says in words how near the inspector is', async () => {
    hostLook(() => true);
    for (const [passed, words] of [[0, 'far away'], [2, 'in the next carriage'], [5, 'in your carriage']] as const) {
      aboard(passed); const html = await sheet();
      expect(html).toContain('<carriage'); expect(html).toContain(words); expect(plan(html)).toBe(false);
    }
    aboard(1, true); expect(await sheet()).toContain('has caught you');
  });
  it('without 3D the map is still there', async () => { aboard(0); const html = await sheet(); expect(html).not.toContain('<carriage'); expect(plan(html)).toBe(true); });
  it('the city behind the sheet is drawn less often during the ride, and at once again after it', () => {
    aboard(0); g.arriveFx = null; g.departFx = null; g.worldDue(1000);
    expect(g.worldDue(1050)).toBe(false); expect(g.worldDue(1100)).toBe(true);
    g.s.travel = null; expect(g.worldDue(1116)).toBe(true);
  });
});

describe('the title, save slots and finale render in neon noir (#62)', () => {
  const crew = (n: number) => Array.from({ length: n }, (_, i) => ({ alias: ['Wren', 'Moth', 'Vex'][i], hood: i + 1, run: i + 2 }));
  it('the title renders the name of the game, the goal track and the play button', async () => {
    const { Title } = await import('../src/ui/Covers');
    g.meta.runs = 4; g.meta.wins = 2; g.meta.crew = crew(2);
    const html = render(h(Title, { insets }));
    expect(html).toContain('aria-label="Survive the City"');
    expect(html).toContain(STACK.letters.slice(0, 80)); // the logo is drawn, not written
    expect(html).toContain('Stop the corporation: 2 of 3 copies of the evidence out, 1 copy to go');
    expect(html).toContain('Start run 5');
  });
  it('the finale after a won campaign: the broadcast, one city screen per crew member, the herald and the danger-red chyron', async () => {
    const { Finale } = await import('../src/ui/Campaign');
    g.meta.runs = 9; g.meta.wins = 3; g.meta.crew = crew(3);
    expect(g.resultStep()).toBe('finale');
    g.toFinale();
    expect(g.screen).toBe('finale');
    const html = render(h(Finale, { insets }));
    const t = text(html);
    expect(t).toContain('3 of 3 copies out');
    expect(t).toContain('City Herald');
    expect(t).toContain('THE CORP FALLS');
    for (const c of g.meta.crew) expect(t.toUpperCase()).toContain(c.alias.toUpperCase());
    // One city screen per copy out: the strip's label names the count and holds one 54 px screen per crew member.
    expect(html).toContain('3 city screens show the leak');
    const strip = html.slice(html.indexOf('3 city screens show the leak'), html.indexOf('City Herald'));
    expect(strip.match(/&quot;height&quot;:54/g)).toHaveLength(3);
    // The chyron: a plate in the one danger red, over the "N of 3 copies out" line.
    const chy = html.slice(html.indexOf('Breaking news: the evidence is out'));
    expect(chy.slice(0, chy.indexOf('copies out'))).toContain(`&quot;backgroundColor&quot;:&quot;${T.danger}&quot;`);
    expect(t).toContain('Breaking');
  });
  it('the finale in German counts in German (decision 308)', async () => {
    const { Finale } = await import('../src/ui/Campaign');
    g.meta.crew = crew(3); g.toFinale(); g.setLanguage('de');
    const t = text(render(h(Finale, { insets })));
    g.setLanguage('en');
    for (const w of ['Runs', 'Fluchten', 'Viertel', 'Kontakte']) expect(t).toContain(w);
    expect(t).not.toMatch(/escapes|districts|contacts/i);
  });
  it('a button that is too narrow for its words breaks the line, it never cuts them (decision 308)', async () => {
    const { Btn } = await import('../src/ui/kit');
    expect(render(h(Btn, { label: 'Gesichtsunschärfe-Netz einbauen', onPress: () => {} }))).toContain('data-numberoflines="2"');
  });
  it('the finale with two copies out says so and draws two city screens', async () => {
    const { Finale } = await import('../src/ui/Campaign');
    g.meta.crew = crew(2);
    g.toFinale();
    const html = render(h(Finale, { insets }));
    expect(text(html)).toContain('2 of 3 copies out');
    expect(html).toContain('2 city screens show the leak');
  });
  it('the save slots show the leak pips with their label and no stamp; a full leak says Leaked', async () => {
    const { SlotPicker } = await import('../src/ui/Campaign');
    g.meta.you = { alias: 'Moth', hood: 2 }; g.meta.runs = 5; g.meta.crew = crew(2);
    g.openSlots();
    expect(g.screen).toBe('slots');
    let html = render(h(SlotPicker, { insets }));
    expect(html).toContain('2 of 3 copies out');
    expect(text(html)).not.toContain('Classified');
    expect(text(html)).not.toContain('Leaked');
    expect(text(html)).toContain('New save');
    g.meta.crew = crew(3);
    html = render(h(SlotPicker, { insets }));
    expect(html).toContain('3 of 3 copies out');
    expect(text(html)).toContain('Leaked');
  });
});

describe('New Game+ is a surprise until the credits roll (decision 182)', () => {
  const crew = (n: number) => Array.from({ length: n }, (_, i) => ({ alias: ['Wren', 'Moth', 'Kite'][i], hood: i + 1, run: i + 2 }));
  // "Slot 2, empty: new game" is a fresh save, not the twist: only New Game+ (and its synonyms) spoils it.
  const SPOIL = SPOILERS;
  it('a first playthrough never names New Game+ on the title, the slots, the case file, the unlocks or the ending', async () => {
    const { Title, Spoils } = await import('../src/ui/Covers');
    const { SlotPicker, Finale } = await import('../src/ui/Campaign');
    for (const n of [0, 1, 2, 3]) {
      g = new Game(memStore(), clk); g.setLayout(390, 844, 90, 700);
      g.meta.runs = 2 + n; g.meta.wins = n; g.meta.crew = crew(n); g.meta.you = { alias: 'Moth', hood: 2 };
      expect(html2(render(h(Title, { insets })))).not.toMatch(SPOIL);
      g.openSlots(); expect(html2(render(h(SlotPicker, { insets })))).not.toMatch(SPOIL); g.closeSlots();
      g.meta.offer = { cards: [{ kind: 'district', key: KINDS[KINDS.length - 1].key }], picks: 1 };
      g.screen = 'spoils';
      expect(html2(render(h(Spoils, { insets })))).not.toMatch(SPOIL);
      g.meta.offer = null; g.screen = 'title';
    }
    g.toFinale();
    expect(g.finale?.stage).toBe('end');
    const end = render(h(Finale, { insets }));
    expect(html2(end)).not.toMatch(SPOIL);
    expect(text(end)).toContain('The end');
    expect(text(end)).toContain('nobody is hunting you');
  });
  it('the case file of the third escape frames it as the end, not a new start', async () => {
    const { Result } = await import('../src/ui/Covers');
    g.meta.crew = crew(2); g.meta.you = { alias: 'Kite', hood: 3 };
    ended('win');
    const html = render(h(Result, { insets }));
    expect(html2(html)).not.toMatch(SPOIL);
    expect(html).toContain('Stop the corporation: 3 of 3 copies of the evidence out');
  });
  it('the twist: the credits roll, then the corp hijacks them and New Game+ is named for the first time', async () => {
    const { Finale } = await import('../src/ui/Campaign');
    g.meta.crew = crew(3);
    g.toFinale(); g.finaleTwist();
    expect(g.finale?.stage).toBe('twist');
    // Reduced motion cuts straight to the hijack; otherwise the credits roll first.
    let html = render(h(Finale, { insets }));
    expect(text(html)).toContain('Starring');
    expect(html2(html)).not.toMatch(SPOIL);
    motion.reduced = true;
    html = render(h(Finale, { insets }));
    expect(text(html)).toContain('Signal hijacked');
    expect(text(html)).toContain('NOT OVER');
    expect(text(html)).toMatch(/New Game\+/);
    expect(text(html)).toContain('The leak starts over');
  });
  it('after the twist the title wears the crown and the goal becomes "stop them again"', async () => {
    const { Title } = await import('../src/ui/Covers');
    g.meta.ng = 1; g.meta.runs = 12; g.meta.crew = crew(1);
    const html = render(h(Title, { insets }));
    expect(html).toContain('New Game+ 1');
    expect(html).toContain('Stop them again: 1 of 3 copies of the evidence out');
  });
});

describe('the arrival card keeps its name readable in every district colour (#63)', () => {
  const rgb = (c: string): [number, number, number] => { const m = c.match(/rgba?\(([^)]+)\)/); if (m) return m[1].split(',').slice(0, 3).map(Number) as [number, number, number]; const x = c.replace('#', ''); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)) as [number, number, number]; };
  const lum = ([r, g2, b]: number[]) => { const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g2) + 0.0722 * f(b); };
  const contrast = (a: number[], b: number[]) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  /** The card's backing as it looks over the brightest possible street (white): the worst case for the text on it. */
  const backing = (bg: string) => { const m = bg.match(/rgba\(([^)]+)\)/)!; const p = m[1].split(',').map(Number); const a = p[3]; return [0, 1, 2].map((i) => p[i] * a + 255 * (1 - a)); };
  it('the title text is ink with a district-colour glow, on a backing with at least 4.5:1 contrast, for every district', async () => {
    const { LOC_CARD } = await import('../src/ui/Effects');
    expect(LOC_CARD.text).toBe(T.ink);
    expect(contrast(rgb(LOC_CARD.text), backing(LOC_CARD.bg))).toBeGreaterThanOrEqual(4.5);
    const { Effects } = await import('../src/ui/Effects');
    for (const d of CITY) {
      g.loccard = { id: 1, small: '08:00', title: d.name.toUpperCase(), color: d.color, crest: d.icon, sub: 'x' };
      const html = render(h(Effects, { h: 800, hud: 120 }));
      const title = html.slice(html.lastIndexOf(`>${d.name.toUpperCase()}<`) - 700, html.lastIndexOf(`>${d.name.toUpperCase()}<`));
      expect(title, d.name).toContain(`&quot;color&quot;:&quot;${T.ink}&quot;`);
      expect(title, d.name).toContain(`&quot;textShadowColor&quot;:&quot;${d.color}&quot;`);
    }
  });
});

describe('your alias on the first briefing screen', () => {
  it('press the alias to edit it: a field to type in, Generate alias only while editing, and the typed handle goes on the leaderboard', async () => {
    const { Brief } = await import('../src/ui/Covers');
    g.meta.runs = 1; g.meta.perks = ['bottle']; g.meta.loadout = [];
    g.enter(); g.introDone();
    let html = render(h(Brief, { insets }));
    expect(html).toContain('Edit alias');
    expect(text(html)).not.toContain('Generate alias');
    expect(text(html)).not.toContain('New alias');
    g.editAlias();
    html = render(h(Brief, { insets }));
    expect(text(html)).toContain('Generate alias');
    expect(html).toContain(`value="${g.meta.you.alias}"`);
    expect(text(html)).not.toContain('Space');
    g.typeAlias('Night <Owl>!');
    expect(g.aliasDraft).toBe('Night Owl');
    // A controller has no keyboard: on-screen keys appear, and they type.
    g.padName = 'Xbox Wireless Controller';
    html = render(h(Brief, { insets }));
    expect(text(html)).toContain('Space');
    expect(html).toContain('aria-label="Delete"');
    expect(g.doneAlias()).toBe(true);
    expect(g.meta.you.alias).toBe('Night Owl');
    expect(text(render(h(Brief, { insets })))).not.toContain('Generate alias');
    ended('caught');
    expect(g.standing?.entry.name).toBe('Night Owl');
  });
});

describe('the level-up screen shows ranks and your build as paths (decision 179)', () => {
  const pick = () => {
    deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
    const rp = g.s.rpg!;
    rp.skills = { lungs: 0.06, wind: 0.5, slip: 0.5, face: 0.06, luck: 2 };
    rp.level = 6; rp.picks = 1;
    rp.offer = [{ key: 'camel', rarity: 0 }, { key: 'cool', rarity: 1 }, { key: 'lungs', rarity: 2 }];
    for (let i = 0; i < 40 && !g.lvl; i++) clk.advance(100, g);
    expect(g.lvl).toBeTruthy();
    g.skipLevelBurst(); g.skipLevelBurst();
    expect(g.lvl!.phase).toBe('pick');
  };
  it('the three picks are just icons; the strip under them says what the chosen one does, and only its button names it again', async () => {
    const { LevelUp } = await import('../src/ui/Rewards');
    pick();
    const html = render(h(LevelUp, { maxWidth: 370, maxHeight: 800 }));
    const t = text(html);
    // The one under the cursor is described once; the others are only their icons.
    expect(t).toContain('Hydro-recycler'); expect(t).toContain('Install Hydro-recycler'); expect(t).toContain('Rank I of');
    for (const s of ['Cortex coolant', 'Myomer legs', 'RARE', 'EPIC', 'RANK', 'At 2:', 'At 4:', 'NEXT', 'LEVEL UP']) expect(t, s).not.toContain(s);
    // Each pick still names itself for screen readers.
    const labels = attrs(html, 'div', 'aria-label').join(' | ');
    expect(labels).toContain('Common');
    expect(labels).toContain('Rare');
    expect(labels).toContain('Epic');
    expect(html).not.toContain('NaN'); expect(html).not.toContain('undefined');
  });
  it('your build is one quiet row: tag icons with two stars, the implants held, Luck; no bonus text', async () => {
    const { Build } = await import('../src/ui/Rewards');
    pick();
    g.s.perks = ['bottle', 'burner']; // a runner and a tech perk count toward the stars
    const html = render(h(Build, {}));
    const t = text(html);
    expect(t).toContain('Your build');
    expect(t).not.toContain('speed while chased');
    expect(t).not.toContain('Close calls pay half again');
    const labels = attrs(html, 'div', 'aria-label').join(' | ');
    expect(labels).toContain('Runner: 2 of 2 stars');
    expect(labels).toContain('Ghost: 0 of 2 stars');
    expect(labels).toContain('Luck 3');
  });
});

describe('the control tabs in settings (decision 212)', () => {
  it('the tab in view is filled, the control in use only glows, and each scheme can be listed whatever plays', async () => {
    const { SettingsSheet } = await import('../src/ui/Settings');
    const { ControlsLegend } = await import('../src/ui/Controls');
    g.noteInput({ kind: 'key', fresh: true }); g.openSettings();
    const html = render(h(SettingsSheet, { insets }));
    expect(html).toContain('aria-label="Keyboard, in use"');
    expect(html).toContain('aria-label="Controller"');
    expect(text(html)).toContain('Space · P');
    expect(text(render(h(ControlsLegend, { scheme: 'controller' })))).toContain('L stick');
    g.noteInput({ kind: 'pad', fresh: true });
    expect(text(render(h(ControlsLegend, { scheme: 'keyboard' })))).toContain('Space · P');
  });
});
