import { afterEach, describe, expect, it, vi } from 'vitest';
import { PEEK_ANIM, setWeather, weatherAt } from './render';
import { PEEK } from './sim';
import { START } from './sim';
import { fakePlatform } from './fakeAudio';
import { ear, music, rain, rainPlaying, setAudioPlatform, unlock } from './audio';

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

  it('day 0 opens dry: no shower and no wet ground from the 08:00 start until dusk', () => {
    setWeather(null);
    for (let m = START; m < 19 * 60; m += 5) expect(sample(m)).toEqual({ wet: 0, rain: 0 });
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

describe('dumpster peek view (decision 173, replaces the slit of 104)', () => {
  it('opens fast, shuts faster, and the view from the edge is ±40° over 24 tiles', () => {
    expect(PEEK_ANIM.open).toBeLessThanOrEqual(250);
    expect(PEEK_ANIM.shut).toBeLessThan(PEEK_ANIM.open);
    expect(PEEK.half * 180 / Math.PI).toBeCloseTo(40, 0);
    expect(PEEK.reach).toBe(24);
  });
});

/** The recordings are there. */
const loaded = () => new Promise((ok) => setTimeout(ok, 0));
describe('the sound of rain (decision 332)', () => {
  it('runs only while it rains, and falls on what you stand under', async () => {
    const { live, platform } = fakePlatform();
    setAudioPlatform(platform);
    unlock();
    await loaded();
    music('off');
    const base = live.size;
    ear('street');
    rain(0, 0);
    expect(rainPlaying()).toEqual([]);
    expect(live.size).toBe(base);
    rain(0.6, 1);
    expect(rainPlaying()).toEqual(['rainStreet']);
    expect(live.size).toBe(base + 2); // one left, one right
    rain(0.9, 1); // louder, still the same two
    expect(live.size).toBe(base + 2);
    ear('room'); rain(0.9, 1);
    expect(rainPlaying()).toEqual(['rainPane']);
    ear('lid'); rain(0.9, 1);
    expect(rainPlaying()).toEqual(['rainLid']);
    expect(live.size).toBe(base + 2);
    ear('away'); rain(0.9, 1);
    expect(rainPlaying()).toEqual([]);
    expect(live.size).toBe(base);
  });
  it('only reschedules its loudness when the rain really changes', async () => {
    vi.resetModules(); // a fresh audio context for this test
    const audio = await import('./audio');
    const { stats, platform } = fakePlatform();
    audio.setAudioPlatform(platform);
    audio.unlock();
    await loaded();
    audio.ear('street');
    audio.rain(0.6, 1);
    const n = stats.gainSets;
    for (let i = 0; i < 120; i++) audio.rain(0.6 + (i % 2) * 0.001, 1); // every frame, same rain
    expect(stats.gainSets).toBe(n);
    audio.rain(0.9, 1);
    expect(stats.gainSets).toBeGreaterThan(n);
    audio.rain(0, 1);
  });
});
