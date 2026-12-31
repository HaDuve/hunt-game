// The in-run overlays (overlay audit): the message lane, the pause that holds, the map's frame, two-step installs on touch,
// the radar's labels and district colours you can read.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { CINE, DEPLOY, Game, type Store } from '../src/game/game';
import { LANE_MS, LANE_WAIT_MS, Lane } from '../src/game/lane';
import { LABEL_H, placeLabels } from '../src/game/ringLabels';
import { CITY, CITY_SHAPE, KINDS } from '../../src/survival/city';
import { gainXp, levelNeed } from '../../src/survival/rpg';
import { setAudioPlatform } from '../../src/survival/audio';
import { cityFrame, mapCentre, planBox } from '../src/ui/mapGeom';
import { AA, contrastOf, readable } from '../src/ui/readable';
import { DP } from '../src/ui/theme';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
class FakeClock {
  t = 1000; private q: { at: number; f: () => void }[] = []; private seeds = 0;
  now = () => this.t;
  seed = () => 424242 + 7919 * this.seeds++;
  setTimeout = (f: () => void, ms: number) => { this.q.push({ at: this.t + ms, f }); this.q.sort((a, b) => a.at - b.at); };
  advance(ms: number, g?: Game) { const end = this.t + ms; while (this.t < end) { this.t = Math.min(end, this.t + 1000 / 60); while (this.q.length && this.q[0].at <= this.t) this.q.shift()!.f(); g?.frame(this.t); } }
}
const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
let clk: FakeClock, g: Game;
beforeEach(() => { clk = new FakeClock(); g = new Game(memStore(), clk); });
const running = () => {
  g.enter(); g.introDone(); g.deploy(); clk.advance(200 + 4 * DEPLOY.step + 1000, g);
  g.skipLineup(); g.breakoutSkip(); g.closeControls(); g.dayPending = null; clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null; g.tipsOff = true;
};

describe('the message lane', () => {
  let id = 0;
  const lane = () => { const l = new Lane(); return { l, say: (now: number, text: string, tone: 'bad' | 'gold' | 'good' = 'gold', big = true) => l.add(now, ++id, text, tone, undefined, big), texts: () => l.lines.map((x) => (x.n > 1 ? `${x.text} ×${x.n}` : x.text)) }; };
  it('shows two lines at most; a third reward waits its turn', () => {
    const { l, say, texts } = lane();
    say(0, 'A'); say(0, 'B'); say(0, 'C'); l.run(0, true);
    expect(texts()).toEqual(['A', 'B']);
    l.run(LANE_MS.big, true); expect(texts()).toEqual(['C']);
  });
  it('danger goes on top at once and pushes a reward out, which comes back', () => {
    const { l, say, texts } = lane();
    say(0, 'A'); say(0, 'B'); l.run(0, true);
    say(100, 'FOLLOWED', 'bad'); l.run(100, true);
    expect(texts()).toEqual(['FOLLOWED', 'A']);
    l.run(100 + LANE_MS.big, true); expect(texts()).toContain('B');
  });
  it('the same words count up instead of standing there twice', () => {
    const { l, say, texts } = lane();
    say(0, 'BACKUP', 'bad'); l.run(0, true); say(500, 'BACKUP', 'bad'); l.run(500, true);
    expect(texts()).toEqual(['BACKUP ×2']);
    l.run(500 + LANE_MS.big - 1, true); expect(texts()).toEqual(['BACKUP ×2']);
  });
  it('waits while something else has the slot, without growing old; an old reward is dropped, a warning never', () => {
    const { l, say, texts } = lane();
    l.run(0, false); say(0, 'A');
    for (let t = 100; t <= LANE_WAIT_MS * 2; t += 100) l.run(t, false);
    expect(texts()).toEqual([]);
    l.run(LANE_WAIT_MS * 2 + 10, true); expect(texts()).toEqual(['A']);
    const m = lane(); m.say(0, 'A'); m.say(0, 'WARN', 'bad'); m.l.run(LANE_WAIT_MS + 1, true);
    expect(m.texts()).toEqual(['WARN']);
  });
  it('is empty while the sign of a hunter spotting you is up', () => {
    running();
    g.cues.cue('FOLLOWED', 'bad', undefined, true); g.cues.spotted(); clk.advance(100, g);
    expect(g.lane.lines).toEqual([]);
    clk.advance(1700, g);
    expect(g.lane.lines.map((l) => l.text)).toContain('FOLLOWED');
  });
  it('danger closes the day card, which comes back once the warning has gone', () => {
    running(); clk.advance(6000, g);
    g.dayPending = 2; clk.advance(1500, g);
    expect(g.dayCard?.day).toBe(2);
    g.cues.cue('FOLLOWED', 'bad', undefined, true); clk.advance(50, g);
    expect(g.dayCard).toBeNull(); expect(g.lane.lines[0].text).toBe('FOLLOWED');
    clk.advance(LANE_MS.big + 1500, g);
    expect(g.dayCard?.day).toBe(2);
  });
});

describe('a pause you set holds', () => {
  it('through every menu you open and close', () => {
    running(); g.setSpeed(0);
    const holds = (what: string, open: () => void, close: () => void) => { open(); clk.advance(50, g); close(); clk.advance(50, g); expect(g.speed, what).toBe(0); };
    holds('map', () => g.toggleMap(), () => g.closeMap());
    holds('today', () => g.toggleLog(), () => g.closeLog());
    holds('hacks', () => g.toggleJokers(), () => g.closeJokers());
    holds('settings', () => g.openSettings(), () => g.closeSettings());
    const t0 = g.s.t; clk.advance(500, g); expect(g.s.t).toBe(t0);
  });
});

describe('an implant on touch takes two steps', () => {
  const level = () => { running(); gainXp(g.s, levelNeed(1) + 1, g.s.runner.pos); clk.advance(100, g); g.skipLevelBurst(); g.skipLevelBurst(); expect(g.lvl?.phase).toBe('pick'); };
  it('nothing is chosen for a finger, and nothing installs before one is picked', () => {
    g.noteInput({ kind: 'touch' }); level();
    expect(g.lvlSel).toBe(-1);
    g.takeSkill(g.lvlSel); expect(g.lvl).not.toBeNull();
    g.selectSkill(1); g.takeSkill(g.lvlSel); expect(g.lvl).toBeNull();
  });
  it('the mouse and a controller start on the first one', () => { level(); expect(g.lvlSel).toBe(0); });
});

describe('the city map fits its sheet', () => {
  it('the districts fill the drawing on a phone, a tablet and a desktop, and it never outgrows its box', () => {
    const { cols } = CITY_SHAPE;
    for (const [w, hh] of [[324, 440], [354, 640], [720, 820], [720, 700]]) {
      const F = cityFrame(w, hh);
      expect(F.w).toBeLessThanOrEqual(w); expect(F.h).toBeLessThanOrEqual(hh);
      expect(F.w >= w - 1 || F.h >= hh - 1 || F.W / F.w < 0.8).toBe(true);
      const xs = CITY.map((c) => mapCentre(c.id, F.W, F.H).x), span = Math.max(...xs) - Math.min(...xs) + planBox(0, F.W, F.H).w;
      if (cols > 1) expect(span / F.W).toBeGreaterThan(0.8);
    }
  });
});

describe('the radar labels', () => {
  it('no name covers another, and the first keeps the best place', () => {
    const at = placeLabels([{ x: 100, y: 100, R: 20, w: 40 }, { x: 105, y: 102, R: 20, w: 60 }, { x: 98, y: 99, R: 20, w: 60 }], 390);
    expect(at[0]).toEqual({ x: 100, y: 71 });
    for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) expect(Math.abs(at[i].y - at[j].y)).toBeGreaterThanOrEqual(LABEL_H);
  });
});

describe('words in a district colour', () => {
  it('can be read on the cards, and a colour that already can stays as it is', () => {
    for (const k of KINDS) expect(contrastOf(readable(k.color), DP.plumMid), k.key).toBeGreaterThanOrEqual(AA);
    expect(readable('#ffc847')).toBe('#ffc847');
  });
});
