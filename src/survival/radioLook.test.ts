// Hunter radio calls look like radio (QA round, Dec 2026): no icon, a callsign, signal bars, a crackle that reduced
// motion turns off, a size that follows the Interface size, and one hook that picks the look.
import { describe, expect, it } from 'vitest';
import { CRACKLE_MS, RADIO_LOOKS, callsign, radioCrackle, radioLookFor, signalBars } from './radioLook';
import { radioCard, worldText } from './render';

/** A 2D context that records what is written and how wide the card is. */
function recorder() {
  const texts: { t: string; font: string }[] = [], rects: number[][] = [];
  let font = '';
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_o, k) => {
      if (k === 'font') return font;
      if (k === 'fillText') return (t: string) => texts.push({ t, font });
      if (k === 'measureText') return (t: string) => ({ width: t.length * (parseFloat(font.split(' ')[1]) || 10) * 0.6 });
      if (k === 'lineTo' || k === 'moveTo') return (x: number, y: number) => rects.push([x, y]);
      return () => undefined;
    },
    set: (_o, k, v) => { if (k === 'font') font = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts, rects, width: () => { const xs = rects.map((r) => r[0]); return Math.max(...xs) - Math.min(...xs); } };
}
const draw = (say: string, opts: { calm?: boolean; age?: number; call?: string | null } = {}) => {
  const r = recorder();
  radioCard(r.ctx, 200, 200, say, 1, 1, { look: RADIO_LOOKS.default, call: opts.call === undefined ? 'VEX-03' : opts.call, at: 0, now: opts.age ?? 1000, calm: !!opts.calm, seed: 0 });
  return r;
};

describe('hunter radio calls', () => {
  it('draw the words without the radio emoji or icon, in mono, with the callsign on a tab', () => {
    const { texts } = draw('📻 Hoodie on the run!');
    expect(texts.map((x) => x.t)).toEqual(['VEX-03', 'Hoodie on the run!']);
    expect(texts.every((x) => /monospace/.test(x.font))).toBe(true);
  });
  it('a call with no known speaker has no tab', () => {
    expect(draw('📻 Closing in.', { call: null }).texts.map((x) => x.t)).toEqual(['Closing in.']);
  });
  it('grows with the Interface size', () => {
    const base = draw('📻 Hoodie on the run!').width();
    worldText.k = 1.5;
    try { expect(draw('📻 Hoodie on the run!').width()).toBeGreaterThan(base * 1.3); } finally { worldText.k = 1; }
  });
  it('crackles in, then settles; reduced motion never crackles', () => {
    expect(radioCrackle(10).alpha).toBeLessThan(1);
    expect(radioCrackle(50).dx).not.toBe(0);
    expect(radioCrackle(CRACKLE_MS)).toEqual({ alpha: 1, dx: 0 });
    expect(radioCrackle(10, true)).toEqual({ alpha: 1, dx: 0 });
  });
  it('signal bars sometimes drop the top bar, but hold full under reduced motion', () => {
    const L = RADIO_LOOKS.default, seen = new Set<number>();
    for (let t = 0; t < 5000; t += 50) seen.add(signalBars(L, t));
    expect([...seen].sort()).toEqual([L.bars - 1, L.bars]);
    for (let t = 0; t < 5000; t += 50) expect(signalBars(L, t, 0, true)).toBe(L.bars);
  });
  it('callsigns read like a walkie-talkie', () => {
    expect(callsign('Vex', 2)).toBe('VEX-03');
    expect(callsign('Mercer', 11)).toBe('MERCER-12');
  });
  it('one hook picks the look: the catch call is louder than the rest', () => {
    expect(radioLookFor({ name: 'Vex' })).toBe(RADIO_LOOKS.default);
    expect(radioLookFor({ name: 'Vex' }, 'catch')).toBe(RADIO_LOOKS.catch);
    expect(RADIO_LOOKS.catch.bars).toBeGreaterThan(RADIO_LOOKS.default.bars);
  });
});
