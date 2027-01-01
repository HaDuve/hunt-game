// The console at the top (HUD audit, problems 2, 4, 14 and 15): one lead at a time, one badge that says whether you are hidden, ink that
// reads on red, a card that names every sign, and nothing that moves by itself under reduced motion.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { Game } from '../src/game/game';
import { GameContext } from '../src/ui/useGame';
import { Hud, Needs } from '../src/ui/Hud';
import { RewardStrip } from '../src/ui/Rewards';
import { Log } from '../src/ui/Overlays';
import { HIDDEN_TONE, NEED_LOW, allReadouts, chipRow, foot, hiddenNow, implants, needs, outfit } from '../src/ui/readouts';
import { PARTS } from '../../src/survival/street';
import { blink, blinkAt, blinkSteps, breathe, jglow, motion, popChip, pulseAlt } from '../src/ui/anim';
import { T } from '../src/ui/theme';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });

let g: Game;
beforeEach(() => {
  motion.still = false;
  const m = new Map<string, string>();
  g = new Game({ get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }, { now: () => 1000, seed: () => 424242, setTimeout: () => {} });
  g.setLayout(390, 844, 90, 700);
  g.enter(); g.introDone(); g.deploy(); g.skipLineup(); g.breakoutSkip(); g.closeControls(); g.skipTips(); g.tip = null;
  g.s.wanted = 0; g.s.leads = []; g.s.runner.needs = { thirst: 90, hunger: 90, energy: 90 };
});
const render = (el: ReactElement) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, el));
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const board = () => [h(Hud), h(Needs), h(RewardStrip)].map(render).join('');
const crisis = () => { const r = g.s.runner; r.needs.hunger = 0; r.emptySince.hunger = g.s.t - 30; g.s.wanted = 2; g.s.ping.last = { t: g.s.t, d: g.s.d, at: { ...r.pos }, r: 20 }; };

/** Contrast between two #rrggbb colours (WCAG). */
const lum = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('the console leads with one thing', () => {
  it('a quiet street: the day in words, no stars, no score, no numbers on the needs', () => {
    const out = text(board());
    expect(out).toContain('Day 1 of 2'); expect(out).not.toMatch(/Score|%/);
    expect(board()).not.toMatch(/Wanted level/);
  });
  it('stars show from one star up', () => { g.s.wanted = 1; expect(board()).toContain('Wanted level 1 of 3'); });
  it('a need opens its tube at 55 or less, and an empty one says how long you have', () => {
    const wide = () => (render(h(Needs)).match(/max-?width/gi) ?? []).length, fine = wide();
    g.s.runner.needs.hunger = NEED_LOW + 1; expect(wide()).toBe(fine);
    g.s.runner.needs.hunger = NEED_LOW; expect(wide()).toBeGreaterThan(fine);
    crisis();
    const n = needs(g)[1];
    expect(n.left).toMatch(/^\d+[hm]$/); expect(text(render(h(Needs)))).toContain(n.left!);
  });
});

describe('a speedhunt has its own row', () => {
  const on = (target: 'you' | number, heard: boolean) => { g.s.speed = { day: 1, calls: 1, ready: 0, plan: null, judged: {}, hunt: { target, d: g.s.d, since: g.s.t, until: 18 * 60 + 40, used: 2, hits: 0, next: 1e9, heard } }; };
  it('not there while none is on', () => { expect(text(board())).not.toMatch(/Speedhunt/); });
  it('counts the pings and says when the roads open, not who it is after', () => {
    on('you', false);
    const out = text(board());
    expect(out).toContain('Speedhunt: ping 2/4'); expect(out).toContain('till 18:40'); expect(out).not.toMatch(/After/);
    expect(allReadouts(g)[0].title).toBe('Speedhunt: ping 2/4');
  });
  it('says who once you have heard it', () => {
    on('you', true); expect(text(board())).toContain('After you');
    on(0, true); expect(text(board())).toContain(`After ${g.s.rivals![0].name}`);
  });
});

describe('the outfit badge alone says whether you are hidden', () => {
  it('red when they know the look, and a different colour for each other state that differs', () => {
    g.s.runner.look = 'worker'; g.s.knownLook = 'worker';
    expect(hiddenNow(g.s)).toBe('known'); expect(render(h(Needs))).toContain(T.danger);
    g.s.knownLook = null;
    expect(hiddenNow(g.s)).not.toBe('known'); expect(render(h(Needs))).not.toContain(T.danger);
    expect(new Set([HIDDEN_TONE.known, HIDDEN_TONE.off, HIDDEN_TONE.out, HIDDEN_TONE.in]).size).toBe(4);
  });
});

describe('the outfit card says what people in this outfit do (decision 331)', () => {
  it('a line for each thing, with place and time of day, on the card and on the sheet of all signs', () => {
    for (const p of PARTS) { g.s.runner.look = p.look; expect(outfit(g.s).rows!.length).toBeGreaterThan(0); }
    g.s.runner.look = 'cleaner';
    expect(outfit(g.s).rows!.map((x) => x[1])).toEqual(['Sweep on a sidewalk, all day']);
    expect(allReadouts(g).find((x) => x.sub === 'Street cleaner')!.rows).toHaveLength(1);
    // Nobody here dresses like a hacker: nothing to copy.
    g.s.runner.look = 'hacker'; expect(outfit(g.s).rows).toEqual([]);
  });
});

describe('the implants of this run stand beside the needs', () => {
  const own = (skills: NonNullable<typeof g.s.rpg>['skills']) => { g.s.rpg!.skills = skills; };
  it('none yet: none there; then the rarest first, each with its rank', () => {
    expect(implants(g.s)).toEqual([]);
    own({ lungs: 0.03, charm: 0.32, afterimage: 1, nullsig: 1 });
    expect(implants(g.s).map((h) => h.k)).toEqual(['nullsig', 'afterimage', 'lungs', 'charm']);
    expect(implants(g.s).map((h) => h.top)).toEqual([true, true, false, true]);
  });
  it('a tap opens a sheet with only them, and the sheet of all signs names them too', () => {
    own({ lungs: 0.03, nullsig: 1 }); g.openSigns('implants');
    expect(g.paused()).toBe(true);
    const sheet = () => text(render(h(Log, { maxWidth: 400, maxHeight: 800 }))), names = implants(g.s).map((x) => x.title), out = sheet();
    expect(out).toContain('Your implants'); expect(out).not.toContain('Thirst');
    for (const n of names) expect(out).toContain(n);
    g.closeLog(); g.openSigns();
    for (const n of ['Thirst', ...names]) expect(sheet()).toContain(n);
  });
  it('they close up, then count the rest, and never leave their room', () => {
    for (let w = 26; w < 260; w += 3) for (let n = 1; n < 24; n++) {
      const { shown, step } = chipRow(n, w, 26), places = shown + (shown < n ? 1 : 0);
      expect(26 + (places - 1) * step).toBeLessThanOrEqual(Math.max(w, 26) + 0.01);
      expect(step).toBeGreaterThanOrEqual(21); expect(step).toBeLessThanOrEqual(30);
    }
    expect(chipRow(6, 200, 26)).toEqual({ shown: 6, step: 30 });
    expect(chipRow(6, 26, 26).shown).toBe(0);
  });
});

describe('the console can be read', () => {
  it('ink on the danger red is 4.5:1 or better, and no white sits on it', () => {
    expect(contrast(T.bg, T.danger)).toBeGreaterThanOrEqual(4.5);
    crisis();
    expect(render(h(Hud))).toContain('PING'); expect(board().toLowerCase()).not.toContain('#ffffff"');
  });
  it('the two hacks that end first say their time, the others are a count', () => {
    const times = () => (text(render(h(RewardStrip))).match(/\d+[hm]\b/g) ?? []).length;
    const b = (g.s.buffs = {} as NonNullable<typeof g.s.buffs>); b.jacket = g.s.t + 170; b.regen = g.s.t + 170; expect(times()).toBe(2);
    b.reveal = g.s.t + 170; expect(times()).toBe(2); expect(text(render(h(RewardStrip)))).toContain('+1');
  });
  it('a chase hack counts real seconds at the speed you play at, and turns red under 3', () => {
    const b = (g.s.buffs = {} as NonNullable<typeof g.s.buffs>), first = () => foot(g)!.hacks[0]; g.speed = 1;
    b.adrenaline = g.s.t + 20; expect(first().left).toBe('5 s'); expect(first().tone).toBe(T.amber);
    b.adrenaline = g.s.t + 7; expect(first().left).toBe('2 s'); expect(first().tone).toBe(T.danger);
    g.speed = 2; b.adrenaline = g.s.t + 24; expect(first().left).toBe('2 s');
  });
});

describe('the card that names every sign', () => {
  it('opens on a tap or from the log, pauses, holds every readout once, and the log key opens the log again', () => {
    crisis(); g.openSigns();
    expect(g.paused()).toBe(true);
    const out = text(render(h(Log, { maxWidth: 400, maxHeight: 800 }))), all = allReadouts(g);
    expect(new Set(all.map((x) => x.title)).size).toBe(all.length);
    for (const w of ['Thirst', 'Hunger', 'Energy', 'Next ping', 'Wanted', 'Shards', 'Level 1', 'Breath']) expect(out).toContain(w);
    g.closeLog(); g.toggleLog();
    const log = text(render(h(Log, { maxWidth: 400, maxHeight: 800 })));
    expect(log).toContain('What happened'); expect(log).toContain('What the signs mean');
  });
});

describe('reduced motion', () => {
  it('every loop holds its first frame; what an event sets off still plays', () => {
    motion.still = true;
    expect([blink(900), blinkAt(900, 0), blinkSteps(900), breathe(), jglow(), pulseAlt(900)]).toEqual([null, null, null, null, null, null]);
    expect(popChip).toBeTruthy();
    crisis(); g.s.ping.warned = true; g.s.ping.last = null;
    expect(board()).not.toContain('infinite');
    motion.still = false;
    expect(board()).toContain('infinite');
  });
});
