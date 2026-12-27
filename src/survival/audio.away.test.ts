// The score's clock stops while another window or app is in front (no timer left running), and goes on after.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { music, setAudioPlatform, unlock } from './audio';

/** An audio context that takes every call and does nothing. */
const node = (): unknown => new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : node()), set: () => true, apply: () => node() });
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('no music timer runs while the player is away', () => {
  let hidden = (_: boolean) => {};
  setAudioPlatform({
    makeContext: () => new Proxy({}, { get: (_, k) => (k === 'state' ? 'suspended' : k === 'currentTime' ? 0 : k === 'sampleRate' ? 100 : node()) }) as AudioContext,
    load: () => null, save: () => {}, vibrate: () => {}, onHidden: (cb) => { hidden = cb; }, makeMaster: () => node() as AudioNode,
  });
  unlock(); music('menu');
  expect(vi.getTimerCount()).toBe(1);
  hidden(true); expect(vi.getTimerCount()).toBe(0);
  music('menu'); music('day'); expect(vi.getTimerCount()).toBe(0);
  hidden(false); expect(vi.getTimerCount()).toBe(1);
});
