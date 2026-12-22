// The conversation status (QA notes, Dec 2026): stage, ♥, patience and mood drawn as meters with cards, in the dock sheet
// and the thumb menu; LB / RB step through the cards on a controller while you talk.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());

import { CINE, DEPLOY, Game, type PadBtn, type Store } from '../src/game/game';
import { GameContext } from '../src/ui/useGame';
import { T } from '../src/ui/theme';
import { TalkStrip, statLabel } from '../src/ui/TalkStrip';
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
let clk: FakeClock, g: Game;
beforeEach(() => { clk = new FakeClock(); g = new Game(memStore(), clk); g.setLayout(390, 844, 90, 700); });
const render = (el: ReactElement) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, el));
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const deployed = () => { g.enter(); g.introDone(); g.deploy(); clk.advance(200 + 4 * DEPLOY.step + 1000, g); g.skipLineup(); g.breakoutSkip(); g.closeControls(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null; };
/** Someone beside you, already talking, with `left` of `max` patience. */
const talking = (left: number, max: number, affinity = 1) => {
  const s = g.s, n = s.npcs.find((x) => x.district === s.d && !x.staff && !x.fixer)!;
  n.pos = { ...s.runner.pos }; n.path = []; n.affinity = affinity; n.loyal = false; n.informant = false; n.suspiciousUntil = 0; n.snubUntil = 0;
  s.hunters = []; s.talk = { npc: n.id, patience: left, max, last: s.t };
  g.npcMenu(n.id);
  return n;
};

describe('the talk menu carries the status', () => {
  it('the menu has the meters, and the plain line reads them out', () => {
    deployed();
    const n = talking(2, 3, 2);
    const m = g.curMenu()!;
    expect(m.talk).toMatchObject({ npc: n.id, status: { tier: 2, tierName: 'Friends', heart: 2, patience: { left: 2, max: 3 }, danger: 'low' } });
    expect(m.sub).toContain('♥ 2 of 3');
    expect(m.sub).toContain('patience 2 of 3');
  });
  it('the strip draws hearts, a segment per point of patience, the mood word and the chat odds', () => {
    deployed();
    talking(2, 3, 1);
    const st = g.curMenu()!.talk!.status;
    const html = render(h(TalkStrip, { npc: 0, st }));
    const t = text(html);
    for (const w of ['Stage', 'Like', 'Patience', 'Mood', 'Talking', '2/3', 'Friendly']) expect(t).toContain(w);
    expect(t).toMatch(/\d+%/);
    // Lit hearts are filled; unlit are outlines only.
    expect((html.match(new RegExp(`fill="${T.magenta}"`, 'g')) ?? []).length).toBe(1);
    expect(html).toContain(statLabel(st, 'patience'));
  });
  it('the last point of patience turns the meter red and says so', () => {
    deployed();
    talking(1, 3);
    const st = g.curMenu()!.talk!.status;
    expect(st.danger).toBe('last');
    const t = text(render(h(TalkStrip, { npc: 0, st })));
    expect(t).toContain('Last one');
    expect(statLabel(st, 'patience')).toContain('one more no and they leave');
  });
  it('loyal people have endless patience: no meter to run down', () => {
    deployed();
    const n = talking(99, 99, 3); n.loyal = true;
    const st = g.curMenu()!.talk!.status;
    expect(st.patience).toMatchObject({ endless: true });
    expect(text(render(h(TalkStrip, { npc: n.id, st })))).toContain('∞');
  });
  it('the compact strip (thumb menu) keeps hearts, patience and mood', () => {
    deployed();
    talking(2, 2, 1);
    const html = render(h(TalkStrip, { npc: 0, st: g.curMenu()!.talk!.status, compact: true }));
    expect(html).toContain('Likes you: 1 of 3 hearts');
    expect(html).toContain('Patience: 2 of 2');
    expect(html).toContain('Mood: Friendly');
  });
});

describe('a controller steps through the cards', () => {
  let pad: { x: number; y: number; down: Set<PadBtn>; name: string | null };
  const press = (...b: PadBtn[]) => { pad.down = new Set(b); clk.advance(20, g); pad.down = new Set(); clk.advance(20, g); };
  beforeEach(() => { pad = { x: 0, y: 0, down: new Set(), name: 'Xbox Wireless Controller' }; g.padSource = () => pad; });
  it('▶ walks stage → ♥ → patience → mood → away; ◀ goes back; outside a talk they change the speed', () => {
    deployed();
    press('right'); // a controller press makes it the input first
    g.setSpeed(1);
    talking(3, 3);
    expect(g.talkCard).toBeNull();
    const seen: (string | null)[] = [];
    for (let i = 0; i < 5; i++) { press('right'); g.s.talk!.last = g.s.t; seen.push(g.talkCard); }
    expect(seen).toEqual(['tier', 'heart', 'patience', 'mood', null]);
    press('left');
    expect(g.talkCard).toBe('mood');
    expect(g.speed).toBe(1);
    g.closeMenu();
    press('right');
    expect(g.speed).toBe(2);
  });
});
