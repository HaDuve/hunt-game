import { afterEach, describe, expect, it } from 'vitest';
import { fadeOf, renderState, resetRender, setHuntDebug, setLayerFactory, setPin, setRunnerHood, setWeather } from './render';

// The renderer's memory lives in one object with one reset (architecture review, Dec 2026, item 2).
describe('render state', () => {
  afterEach(() => { resetRender('run'); setHuntDebug(false); setWeather(null); });

  it('a new run starts clean: no fades, pin, GPS route or hood carry over', () => {
    fadeOf('h1', true, 0, 16);
    setPin({ at: null, walk: { x: 3, y: 4 } });
    setRunnerHood('#ff0000');
    expect(renderState.fades.size).toBe(1);
    resetRender('run');
    expect(renderState.fades.size).toBe(0);
    expect(renderState.pin).toBeNull();
    expect(renderState.runnerHood).toBeUndefined();
    expect(renderState.inViewSince.size).toBe(0);
    expect(renderState.gpsCache).toBeNull();
    expect(renderState.sleepAlpha).toBe(0);
  });

  it("a fade from last run's hunter #1 doesn't leak into this run's hunter #1", () => {
    const a1 = fadeOf('h1', true, 0, 300);
    expect(a1).toBeGreaterThan(0);
    resetRender('run');
    expect(fadeOf('h1', true, 1000, 0)).toBe(0);
  });

  it('a run reset keeps how the app set the renderer up', () => {
    const make = renderState.makeLayer;
    setHuntDebug(true);
    setWeather(1);
    resetRender('run');
    expect(renderState.huntDebug).toBe(true);
    expect(renderState.weatherForce).toBe(1);
    expect(renderState.makeLayer).toBe(make);
  });

  it('a new layer factory drops every layer the old one made, and keeps run state', () => {
    const blank = { width: 0, height: 0, getContext: () => null };
    setPin({ at: null, walk: { x: 1, y: 1 } });
    fadeOf('x2', true, 0, 16);
    setLayerFactory(() => blank);
    for (const k of ['rimA', 'rimB', 'ghostCache', 'gcache', 'shadeLayer', 'lidLayer', 'atlas', 'scene3', 'fogBuf'] as const) expect(renderState[k]).toBeNull();
    expect(renderState.bcache.size).toBe(0);
    expect(renderState.pin).not.toBeNull();
    expect(renderState.fades.size).toBe(1);
  });
});
