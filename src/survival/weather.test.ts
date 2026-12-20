import { afterEach, describe, expect, it } from 'vitest';
import { LID, lidGeometry, setWeather, weatherAt } from './render';
import { lidRain, lidRainPlaying, music, setAudioPlatform, unlock } from './audio';

const sample = (t: number) => { const w = weatherAt(t); return { wet: w.wet, rain: w.rain }; };

describe('weather (cosmetic, from the game clock)', () => {
  afterEach(() => setWeather(null));

  it('has a shower on 75-85% of 1,000 days', () => {
    setWeather(null);
    let rainy = 0;
    for (let d = 0; d < 1000; d++) {
      let any = false;
      for (let m = 0; m < 1440 && !any; m += 5) any = sample(d * 1440 + m).rain > 0;
      if (any) rainy++;
    }
    expect(rainy / 1000).toBeGreaterThanOrEqual(0.75);
    expect(rainy / 1000).toBeLessThanOrEqual(0.85);
  });

  it('is at least 0.6 wet from 21:00 to 05:00 on every night', () => {
    setWeather(null);
    let min = 1;
    for (let d = 0; d < 400; d++) for (let m = 21 * 60; m <= 29 * 60; m += 5) min = Math.min(min, sample(d * 1440 + m).wet);
    expect(min).toBeGreaterThanOrEqual(0.6);
  });

  it('is deterministic and stays in range', () => {
    setWeather(null);
    for (let t = 0; t < 1440 * 20; t += 37) { const a = sample(t), b = sample(t); expect(a).toEqual(b); expect(a.rain).toBeGreaterThanOrEqual(0); expect(a.wet).toBeLessThanOrEqual(1); }
  });
});

describe('dumpster slit (decision 104)', () => {
  it('keeps ±24° and 22 tiles reach, sweeping ±35° around the street side', () => {
    expect(LID.half * 180 / Math.PI).toBeCloseTo(24, 0);
    expect(LID.reach).toBe(22);
    expect(LID.sweep * 180 / Math.PI).toBeCloseTo(35, 0);
    const base = 0.3;
    let lo = Infinity, hi = -Infinity;
    for (let t = 0; t < 20000; t += 50) { const g = lidGeometry(base, t); expect(g.half).toBe(LID.half); expect(g.reach).toBe(22); lo = Math.min(lo, g.face - base); hi = Math.max(hi, g.face - base); }
    expect(hi * 180 / Math.PI).toBeCloseTo(35, 0);
    expect(lo * 180 / Math.PI).toBeCloseTo(-35, 0);
  });
});

// A fake Web Audio platform: counts looping sources that are started and not yet stopped.
function fakePlatform() {
  const live = new Set<object>();
  const node = (extra: object = {}): any => {
    const n: any = new Proxy({ ...extra }, { get: (t: any, k) => (k in t ? t[k] : k === 'connect' ? (x: any) => x : k === 'gain' || k === 'frequency' || k === 'Q' || k === 'detune' ? { value: 0, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} } : () => {}), set: (t: any, k, v) => { t[k] = v; return true; } });
    return n;
  };
  const ctx: any = {
    state: 'running', currentTime: 0, sampleRate: 8000, destination: node(), resume: async () => {}, suspend: async () => {},
    createBuffer: (_c: number, n: number) => ({ length: n, copyToChannel() {} }),
    createBufferSource: () => { const o: any = {}; const n = node({ start() { live.add(o); }, stop() { live.delete(o); }, loop: false, buffer: null }); Object.assign(o, { n }); return n; },
  };
  for (const k of ['createGain', 'createBiquadFilter', 'createConvolver', 'createDynamicsCompressor', 'createOscillator', 'createStereoPanner']) ctx[k] = () => node();
  // Track sources by the proxy itself.
  ctx.createBufferSource = () => { const n: any = node({ start() { live.add(n); }, stop() { live.delete(n); } }); return n; };
  return { live, platform: { makeContext: () => ctx as AudioContext, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} } };
}

describe('lid rain loop', () => {
  it('plays only while rain is above 0', () => {
    const { live, platform } = fakePlatform();
    setAudioPlatform(platform);
    unlock();
    music('off');
    const base = live.size;
    expect(lidRainPlaying()).toBe(false);
    lidRain(0);
    expect(lidRainPlaying()).toBe(false);
    expect(live.size).toBe(base);
    lidRain(0.6);
    expect(lidRainPlaying()).toBe(true);
    expect(live.size).toBe(base + 1);
    lidRain(0.9); // louder, still one loop
    expect(live.size).toBe(base + 1);
    lidRain(0);
    expect(lidRainPlaying()).toBe(false);
    expect(live.size).toBe(base);
  });
});
