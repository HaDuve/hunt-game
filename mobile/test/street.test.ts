// The street test in the app (decision 207): it starts from its link, keeps to itself, teaches its three words once, and
// goes round again with one press. The rules themselves are tested in src/survival/street.test.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { CINE, Game, type PadBtn, type Store } from '../src/game/game';
import { GameContext } from '../src/ui/useGame';
import { grid } from '../../src/survival/sim';
import { PARTS, partState, placesFor } from '../../src/survival/street';
import { tileToCell, toScreen } from '../../src/survival/render';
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
const memStore = () => { const m = new Map<string, string>(); const st: Store & { m: Map<string, string> } = { m, get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; return st; };
let clk: FakeClock, store: ReturnType<typeof memStore>, g: Game;
beforeEach(() => { clk = new FakeClock(); store = memStore(); g = new Game(store, clk); g.setLayout(390, 844, 90, 700); g.startStreet(); });
/** All tips seen, hunters out of the way, and you standing where your part fits right now. */
const atPlace = () => {
  g.dismissTip(true); for (const k of ['part', 'check', 'opening']) g.profile.seeStreetTip(k);
  const s = g.s, r = s.runner;
  s.hunters.forEach((x) => { x.pos = { x: 2, y: 2 }; x.path = []; });
  s.t = 13 * 60;
  const at = placesFor(grid(s), r.look, s.t)[0].at;
  s.flow = null; s.flow = null; r.queue = []; r.current = null; r.idle = null; r.pos = { ...at };
  clk.advance(300, g);
  return at;
};
const over = (kind: 'win' | 'caught' | 'late') => {
  g.s.result = (kind === 'caught' ? { kind, by: g.s.hunters[0].id, text: 'x' } : { kind, text: 'x' }) as never;
  clk.advance(CINE.ms + 6000, g);
  expect(g.screen).toBe('result');
};
const render = (el: ReactElement) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, el));
const read = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('street test: starting', () => {
  it('starts on the street at once, with no title, briefing or day card', () => {
    clk.advance(500, g);
    expect([g.screen, g.started, g.streetRuns]).toEqual(['none', true, 1]);
    expect(g.s.street).toBeTruthy();
    expect(g.dayCard).toBeFalsy(); expect(g.dayPending).toBeNull(); expect(g.breakout).toBeNull();
  });
  it('"Again" starts a new city and counts it', () => {
    const shard = g.s.clues.map((c) => c.at); over('late'); g.startStreet(); clk.advance(200, g);
    expect(g.streetRuns).toBe(2); expect(g.screen).toBe('none'); expect(g.s.clues.map((c) => c.at)).not.toEqual(shard); expect(g.s.result).toBeFalsy();
  });
  it.each(['win', 'caught', 'late'] as const)('%s: nothing is sent to the board and nothing saved changes', (kind) => {
    const posts: unknown[] = [], real = globalThis.fetch;
    globalThis.fetch = (async (...a: unknown[]) => { posts.push(a); return new Response('{}'); }) as never;
    try {
      const meta = JSON.stringify(g.meta), saved = JSON.stringify([...store.m].filter(([k]) => !/street/.test(k)));
      over(kind); clk.advance(3000, g);
      expect(posts).toEqual([]);
      expect(JSON.stringify(g.meta)).toBe(meta);
      expect(JSON.stringify([...store.m].filter(([k]) => !/street/.test(k)))).toBe(saved);
    } finally { globalThis.fetch = real; }
  });
});

describe('street test: the way', () => {
  it('leads to the shard, and comes back if you clear it', () => {
    clk.advance(200, g); const at = g.gpsPin?.walk; expect(at).toEqual(g.s.clues[0].at);
    g.gpsPin = null; clk.advance(100, g); expect((g as Game).gpsPin?.walk).toEqual(at);
  });
});

describe('street test: one press starts the part', () => {
  it('every outfit, at every place of its parts, with nothing nearer getting in the way', () => {
    atPlace(); const s = g.s, r = s.runner, met = new Set<string>(), bad: string[] = [];
    for (const row of PARTS) {
      r.look = row.look; s.t = row.hours[0][0] * 60 + 30;
      for (const { place, at } of placesFor(grid(s), row.look, s.t).filter((x) => x.place === row.place).slice(0, 4)) {
        s.flow = null; r.queue = []; r.current = null; r.idle = null; r.pos = { ...at }; clk.advance(100, g);
        g.act(); clk.advance(300, g); met.add(`${row.look} ${place}`);
        if (partState(s) !== 'in') bad.push(`${row.look} ${place} ${at.x},${at.y}: ${g.actTargets().map((x) => `${x.kind}:${(x as { spot?: string }).spot}`)} mark ${g.mark()?.step.id} ${JSON.stringify(r.queue)}`);
      }
    }
    expect(bad).toEqual([]); expect(met.size).toBeGreaterThan(3);
  });
  it('Act, the way the keyboard and a controller press it', () => { atPlace(); g.act(); clk.advance(400, g); expect(partState(g.s)).toBe('in'); });
  it.each(['tap', 'interact'] as const)('a %s on where you stand', (how) => {
    atPlace(); const c = tileToCell(g.s.runner.pos), p = toScreen(g.view, c.x, c.y);
    g.tap(p.x, p.y, how); clk.advance(400, g);
    expect(partState(g.s)).toBe('in');
  });
  it('Ⓐ on a controller', () => {
    atPlace(); const pad = { x: 0, y: 0, down: new Set<PadBtn>(), name: 'Xbox Wireless Controller' }; g.padSource = () => pad;
    pad.down = new Set(['a']); clk.advance(40, g); pad.down = new Set(); clk.advance(400, g);
    expect(partState(g.s)).toBe('in');
  });
  it('a second press does not end it', () => { atPlace(); g.act(); clk.advance(400, g); g.act(); clk.advance(400, g); expect(partState(g.s)).toBe('in'); });
  it('walking ends it', () => { atPlace(); g.act(); clk.advance(400, g); g.steer(1, 0); clk.advance(200, g); g.steer(0, 0); g.steer(-1, 0); clk.advance(200, g); g.steer(0, 0); expect(partState(g.s)).toBe('out'); });
});

describe('street test: the first-time tips', () => {
  const check = () => { const x = g.s.hunters[0], r = g.s.runner; x.pos = { x: r.pos.x + 3, y: r.pos.y }; x.path = []; x.check = { since: g.s.t, seenAt: g.s.t }; g.s.street!.checker = x.id; };
  it('a check stops the clock until it is read, once, and is kept apart from the normal game\'s tips', () => {
    atPlace(); g.profile.streetTipsSeen.delete('check');
    const normal = store.get('stc-tips-v1');
    check(); clk.advance(400, g);
    expect(g.tip?.key).toBe('check');
    const t = g.s.t; clk.advance(3000, g);
    expect(g.s.t).toBe(t); expect(g.tip?.key).toBe('check');
    g.dismissTip(); clk.advance(500, g);
    expect(g.s.t).toBeGreaterThan(t); expect(g.tip).toBeNull();
    expect(store.get('stc-tips-v1')).toBe(normal);
    expect(JSON.parse(store.get('stc-street-tips-v1')!)).toContain('check');
  });
  it('the second run shows none, nor does the next visit', () => {
    atPlace(); g.startStreet(); clk.advance(3000, g); expect(g.tip).toBeNull();
    g = new Game(store, clk); g.setLayout(390, 844, 90, 700); g.startStreet(); clk.advance(3000, g); expect(g.tip).toBeNull();
  });
  it('each comes at its first time, and a check goes before the other two', () => {
    atPlace(); const s = g.s, x = s.hunters[0], shown: (string | undefined)[] = [];
    g.profile.streetTipsSeen.clear();
    const next = () => { clk.advance(400, g); shown.push(g.tip?.key); if (g.tip) g.dismissTip(); };
    check(); x.openUntil = s.t + 60; next(); // all three are due
    s.street!.checker = null; x.check = undefined; x.openUntil = s.t + 60; next();
    x.openUntil = undefined; x.pos = { x: 2, y: 2 }; next(); next();
    expect(shown).toEqual(['check', 'opening', 'part', undefined]);
  });
  it('a run by yourself shows no tip of the normal game', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) { clk.advance(500, g); if (g.tip) { seen.add(g.tip.key); g.dismissTip(); } if (g.s.result) break; }
    for (const k of seen) expect(['part', 'check', 'opening']).toContain(k);
  });
});

describe('street test: what the screen says', () => {
  it('the HUD tells in part from out of part to eye and ear', async () => {
    const { StreetHud } = await import('../src/ui/StreetTest');
    atPlace(); const out = render(h(StreetHud)); g.act(); clk.advance(400, g); const inn = render(h(StreetHud));
    expect(out).toContain('Out of part'); expect(inn).toContain('In part'); expect(read(inn)).not.toMatch(/part/i);
  });
  it.each([['win', 'ESCAPED'], ['caught', 'CAUGHT'], ['late', 'TOO LATE']] as const)('%s: the end card says %s, the run count, and has one button', async (kind, word) => {
    const { StreetResult } = await import('../src/ui/StreetTest');
    over(kind); const html = render(h(StreetResult, { insets: { top: 0, bottom: 0 } }));
    expect(read(html)).toContain(word); expect(read(html)).toContain('Run 1'); expect(read(html).match(/Again/g)).toHaveLength(1);
  });
});
