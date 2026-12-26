import { afterEach, describe, expect, it, vi } from 'vitest';
// Checks the classic look; the dollhouse look has tests of its own.
vi.hoisted(() => { vi.stubGlobal('location', { search: '?look=classic' }); });
import { begin, done, over, pin, place, radio, reserve, speech, spread, tag, talk, wrap, type Box } from './bubbles';
import { RADIO_LOOKS } from '../radioLook';
import { setLang } from '../i18n';

const measure = (t: string) => t.length * 6;
const view: Box = { x: 0, y: 100, w: 390, h: 600 };
const cover = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** A 2D context that notes every line of text, its size and where it lands. */
function recorder() {
  const texts: { t: string; x: number; y: number; px: number; max?: number }[] = [];
  let font = '';
  const px = () => parseFloat(/([\d.]+)px/.exec(font)?.[1] ?? '10');
  const ctx = new Proxy({ globalAlpha: 1 } as Record<string, unknown>, {
    get: (o, k) => k === 'font' ? font : k === 'fillText' ? (t: string, x: number, y: number, max?: number) => texts.push({ t, x, y, px: px(), max }) : k === 'measureText' ? (t: string) => ({ width: t.length * px() * 0.6 }) : k in o ? o[k as string] : () => undefined,
    set: (o, k, v) => { if (k === 'font') font = v; else o[k as string] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts };
}

describe('dollhouse bubbles', () => {
  afterEach(() => setLang('en'));
  it('wraps long lines evenly and keeps every word', () => {
    const say = 'Ein Freund sah gestern Nacht ein Signal am Brunnen im Hafenviertel blinken.';
    const ls = wrap(measure, say, 178);
    expect(ls.join(' ')).toBe(say);
    expect(ls.length).toBeGreaterThan(1);
    expect(ls.length).toBeLessThanOrEqual(3);
    expect(wrap(measure, 'Sorry, no.', 178)).toEqual(['Sorry, no.']);
  });
  it('sits over its speaker when that is free, and on screen at every edge', () => {
    expect(place({ x: 200, y: 400 }, 100, 30, 8, view, [], 6)).toEqual({ x: 150, y: 362, w: 100, h: 30 });
    for (const tip of [{ x: 2, y: 300 }, { x: 388, y: 300 }, { x: 200, y: 105 }]) {
      const b = place(tip, 160, 40, 8, view, [], 6);
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.w).toBeLessThanOrEqual(390); expect(b.y).toBeGreaterThanOrEqual(100);
    }
  });
  it('moves clear of names and other bubbles', () => {
    const others = [{ x: 140, y: 350, w: 120, h: 40 }, { x: 60, y: 300, w: 120, h: 30 }];
    const b = place({ x: 200, y: 400 }, 140, 34, 8, view, others, 6);
    for (const o of others) expect(cover(b, o)).toBe(false);
  });
  it('a speaker keeps their name readable: pin, then name, then line', () => {
    const { ctx, texts } = recorder(), foot = { x: 200, y: 400 };
    begin(1, 1.3); over('hunter1', foot); tag(ctx, 0, 0, 'Boss Vex', '#4c5566'); pin(ctx, 0, 0, 'bang', 8, '#ff3b5c'); done();
    speech(ctx, { key: 'hunter1', foot, say: 'Easy now.', alpha: 1, view, now: 1000 }); talk(ctx);
    const y = (t: string) => texts.find((x) => x.t === t)!.y;
    expect(y('Easy now.')).toBeLessThan(y('Boss Vex') - 15);
    expect(y('Boss Vex')).toBeLessThan(foot.y - 29 * 1.3);
  });
  it('goes round the action pill: over it, or under the feet when there is no room', () => {
    for (const [foot, up] of [[{ x: 200, y: 500 }, true], [{ x: 200, y: 260 }, false]] as const) {
      const { ctx, texts } = recorder(), pill = { x: 80, y: foot.y - 140, w: 240, h: 90 };
      begin(1, 1.3); reserve(pill);
      speech(ctx, { key: 'npc1', foot, say: 'Saw a hunter that way, to the north-east.', alpha: 1, view, now: 5000 + foot.y * 10 }); talk(ctx);
      for (const t of texts) expect(up ? t.y < pill.y : t.y > foot.y).toBe(true);
    }
  });
  it('is the interface’s size at any zoom, and grows with the Interface size setting', () => {
    const size = (ui: number, zoom: number) => { const r = recorder(); begin(ui, zoom, false); tag(r.ctx, 0, 0, 'Vex', '#ffc847'); return r.texts[0].px; };
    expect(size(1, 4.2)).toBe(size(1, 1.3));
    expect(size(1.5, 1.3)).toBeGreaterThan(size(1, 1.3) * 1.3);
  });
  it('a radio call shows its callsign and all its words, unsqueezed', () => {
    const { ctx, texts } = recorder();
    begin(1, 1.3); radio(ctx, { key: 'hunter2', foot: { x: 380, y: 400 }, say: '📻 Got you! Target secured, all units on me.', alpha: 1, view, now: 1000 }, RADIO_LOOKS.catch, 'VEX-03', 1000, true, 0); talk(ctx);
    expect(texts[0].t).toBe('VEX-03');
    expect(texts.slice(1).map((x) => x.t).join(' ')).toBe('Got you! Target secured, all units on me.');
    for (const x of texts.slice(1)) expect(x.t.length * x.px * 0.6).toBeLessThanOrEqual(x.max!);
  });
  it('edge arrows never cover each other', () => {
    const at = (x: number, y: number, side: boolean) => ({ x, y, side, ang: 0, icon: 'walk', col: '#fff' });
    const ms = [at(368, 300, true), at(368, 305, true), at(368, 690, true), at(368, 688, true), at(100, 678, false), at(110, 678, false), at(22, 302, true)];
    spread(ms, 36, { x: 22, y: 122 }, { x: 368, y: 678 });
    for (const a of ms) for (const b of ms) if (a !== b && a.side === b.side) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(35.9);
    for (const m of ms) { expect(m.y).toBeLessThanOrEqual(678); expect(m.y).toBeGreaterThanOrEqual(122); }
  });
});
