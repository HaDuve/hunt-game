import { describe, expect, it } from 'vitest';
import { AutoScaler, BUDGET, TIER, TIERS, guessTier, plan, targetParts, targetsMB } from './tiers';

// Screens a player actually has: CSS size x device pixel ratio.
const SCREENS = {
  'mid-range Android (Pixel 6a)': [412, 915, 2.625],
  'iPhone 13': [390, 844, 3],
  'iPad': [820, 1180, 2],
  'desktop 1080p': [1920, 1080, 1],
  'MacBook retina': [1512, 982, 2],
  '4K desktop': [3840, 2160, 1],
} as const;

describe('memory plan', () => {
  for (const [name, [w, h, dpr]] of Object.entries(SCREENS)) for (const t of TIERS) {
    it(`${t} on ${name} stays under ${BUDGET.gpuMB} MB with 8 MB of assets`, () => {
      const p = plan(t, w, h, dpr, 1, 8);
      expect(p.targetsMB + 8).toBeLessThan(BUDGET.gpuMB);
      expect(p.width * p.height).toBeLessThanOrEqual(TIER[t].maxPixels * 1.01);
    });
  }
  it('leaves phones at least 25 MB for assets on every tier', () => {
    for (const t of TIERS) expect(plan(t, 412, 915, 2.625).targetsMB).toBeLessThan(BUDGET.gpuMB - 25);
  });
  it('packed R11G11B10 targets cost half of RGBA16F for scene and bloom', () => {
    const a = targetParts(TIER.mid, 1000, 1000, 0, 'packed'), b = targetParts(TIER.mid, 1000, 1000, 0, 'half');
    expect(a.bloom).toBeCloseTo(b.bloom / 2);
    expect(a.scene).toBeLessThan(b.scene);
  });
  it('gives up the shadow map before MSAA and pixels', () => {
    const p = plan('high', 412, 915, 2.625);
    expect(p.shadow).toBe(0);
    expect(p.width * p.height).toBeGreaterThan(0.95e6);
    expect(plan('high', 480, 270, 1).shadow).toBe(1024);
  });
  it('drops MSAA before resolution', () => {
    const roomy = plan('high', 480, 270, 1, 1, 0);
    expect(roomy.samples).toBe(4);
    const tight = plan('high', 1920, 1080, 1, 1, 0);
    expect(tight.samples).toBeLessThan(4);
    expect(tight.dpr).toBeGreaterThan(0.6);
  });
  it('shrinks the buffer when assets eat the budget', () => {
    const a = plan('mid', 412, 915, 2.625, 1, 0), b = plan('mid', 412, 915, 2.625, 1, 35);
    expect(b.width * b.height).toBeLessThan(a.width * a.height);
    expect(b.targetsMB + 35).toBeLessThan(BUDGET.gpuMB);
  });
  it('dynamic resolution lowers the pixel count', () => {
    const a = plan('mid', 412, 915, 2.625, 1), b = plan('mid', 412, 915, 2.625, 0.7);
    expect(b.width).toBeLessThan(a.width);
  });
  it('the SSR target is only allocated on high', () => {
    expect(targetsMB(TIER.high, 1000, 1000, 0)).toBeGreaterThan(targetsMB({ ...TIER.high, ssr: false }, 1000, 1000, 0));
    expect(TIER.low.ssr || TIER.mid.ssr).toBe(false);
  });
});

/** Feed `secs` of frames at `ms` each; returns events. */
function run(s: AutoScaler, ms: number, secs: number, t0: number) {
  const ev = []; let t = t0;
  for (let i = 0; i < (secs * 1000) / ms; i++) { t += ms / 1000; const e = s.sample(ms, t); if (e) ev.push(e); }
  return { ev, t };
}

describe('auto-scaler', () => {
  it('lowers resolution first, then the tier, when frames are slow', () => {
    const s = new AutoScaler('high');
    const { ev } = run(s, 25, 6, 0);
    expect(ev[0]).toEqual({ kind: 'res', resScale: 0.9 });
    expect(ev.some((e) => e?.kind === 'tier' && e.tier === 'mid')).toBe(true);
  });
  it('stays put at a steady 60 fps for a short while, then probes one tier up', () => {
    const s = new AutoScaler('low');
    expect(run(s, 16.6, 3, 0).ev).toEqual([]);
    const { ev } = run(s, 16.6, 5, 3);
    expect(ev).toEqual([{ kind: 'tier', tier: 'mid', resScale: 1 }]);
  });
  it('reverts a failed probe and does not retry it for the block time', () => {
    const s = new AutoScaler('low', { blockFor: 30 });
    let r = run(s, 16.6, 7, 0); // probe up to mid
    expect(s.tier).toBe('mid');
    r = run(s, 33, 2, r.t); // mid is too slow
    expect(s.tier).toBe('low');
    r = run(s, 16.6, 20, r.t); // fine again, but mid is blocked
    expect(s.tier).toBe('low');
    run(s, 16.6, 20, r.t); // after the block it may try again (and keep climbing while frames hold)
    expect(s.tier).not.toBe('low');
  });
  it('never goes below low and ignores tab-switch gaps', () => {
    const s = new AutoScaler('low');
    run(s, 40, 10, 0);
    expect(s.tier).toBe('low');
    expect(s.sample(5000, 20)).toBeNull();
  });
  it('a 120 Hz target works the same way', () => {
    const s = new AutoScaler('mid', { targetMs: 1000 / 120 });
    const { ev } = run(s, 12, 3, 0);
    expect(ev[0]?.kind).toBe('res');
  });
});

describe('starting tier', () => {
  it('phones start low or mid, desktops mid or high', () => {
    expect(guessTier({ mobile: true, cores: 6, memoryGB: 4 })).toBe('low');
    expect(guessTier({ mobile: true, cores: 8, memoryGB: 8 })).toBe('mid');
    expect(guessTier({ mobile: false, cores: 4 })).toBe('mid');
    expect(guessTier({ mobile: false, cores: 12 })).toBe('high');
  });
});
