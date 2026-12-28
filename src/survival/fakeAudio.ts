// A fake Web Audio platform for tests: counts looping sources that are started and not yet stopped, and gain changes scheduled
// (`gainSets`), so tests can see what the sound code does without a browser.
import type { AudioPlatform } from './audio';

export function fakePlatform() {
  const live = new Set<object>();
  const stats = { gainSets: 0 };
  const node = (extra: object = {}): any => {
    const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() { stats.gainSets++; }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
    return new Proxy({ ...extra }, { get: (t: any, k) => (k in t ? t[k] : k === 'connect' ? (x: any) => x : k === 'gain' || k === 'frequency' || k === 'Q' || k === 'detune' ? (t[k] = param()) : () => {}), set: (t: any, k, v) => { t[k] = v; return true; } });
  };
  const ctx: any = {
    state: 'running', currentTime: 0, sampleRate: 8000, destination: node(), resume: async () => {}, suspend: async () => {},
    createBuffer: (_c: number, n: number) => ({ length: n, copyToChannel() {} }),
  };
  for (const k of ['createGain', 'createBiquadFilter', 'createConvolver', 'createDynamicsCompressor', 'createWaveShaper', 'createOscillator', 'createStereoPanner']) ctx[k] = () => node();
  ctx.createPeriodicWave = () => ({});
  ctx.createBufferSource = () => { const n: any = node({ start() { live.add(n); }, stop() { live.delete(n); } }); return n; };
  const platform: AudioPlatform = { makeContext: () => ctx as AudioContext, load: () => '1', save: () => {}, vibrate: () => {}, onHidden: () => {} };
  return { live, stats, platform };
}
