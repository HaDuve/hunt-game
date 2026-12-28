// The world around you as the speaker gets it (decision 318), on a fake audio context whose wires can be followed: what reaches
// the speaker, that both volume sliders reach everything, that recordings are cut in the right place, and that no loop runs unheard.
import { beforeEach, describe, expect, it } from 'vitest';
import * as sfx from './audio';
import { SHEET } from './soundSheet';

const SR = 8000, LATE = 137;
type Node = { kind: string; to: Node[]; gain: { value: number }; pan: { value: number }; buffer: { tag?: string; x: Float32Array } | null; played: boolean; loop: boolean; ends: boolean; curve: Float32Array | null };
let nodes: Node[], speaker: Node, asked: string[];
/** A dial: a bus stands where it was last set, a sound's swell counts at its top. */
const param = (v = 0) => { const p: Record<string, unknown> = { value: v }; for (const k of ['setValueAtTime', 'setTargetAtTime']) p[k] = (x: number) => { p.value = x; }; for (const k of ['linearRampToValueAtTime', 'exponentialRampToValueAtTime']) p[k] = (x: number) => { p.value = Math.max(p.value as number, x); }; p.cancelScheduledValues = () => {}; return p as { value: number }; };
const make = (kind: string): Node => {
  const n = { kind, to: [], gain: param(1), pan: param(0), frequency: param(), Q: param(), playbackRate: param(1), detune: param(), threshold: param(), ratio: param(), attack: param(), release: param(), buffer: null, curve: null, played: false, loop: false, ends: false, connect(x: Node) { this.to.push(x); return x; }, start() { this.played = true; }, stop() { this.ends = true; }, setPeriodicWave() {} } as unknown as Node;
  nodes.push(n); return n;
};
/** The loudest way from `n` to the speaker: the gains on it multiplied. */
const reach = (n: Node, seen = new Set<Node>()): number => {
  if (n === speaker) return 1;
  if (seen.has(n)) return 0;
  seen.add(n);
  const g = n.kind === 'Gain' ? n.gain.value : 1, best = Math.max(0, ...n.to.map((x) => reach(x, seen)));
  seen.delete(n);
  return g * best;
};
const buffer = (n: number) => { const x = new Float32Array(n); return { x, length: n, sampleRate: SR, getChannelData: () => x, copyToChannel: (d: Float32Array) => { x.set(d.subarray(0, n)); } }; };
/** The sheet as a decoder hands it over: everything LATE samples late, each take filled with its own number. */
const sheet = () => {
  const all = Object.values(SHEET).flat() as [number, number][], b = buffer(Math.ceil((Math.max(...all.map(([a, d]) => a + d)) + 1) * SR)), top = Math.round(0.2 * SR) + LATE;
  b.x[top] = 0.95;
  all.forEach(([at, secs], i) => { b.x.fill((i + 1) / 100, top + Math.round(at * SR), top + Math.round(at * SR) + Math.floor(secs * SR)); });
  return b;
};
const settle = () => new Promise((ok) => setTimeout(ok, 0));
let ready = false;
beforeEach(async () => {
  if (ready) { nodes = []; return; }
  ready = true; nodes = []; asked = []; speaker = make('Speaker');
  const c: Record<string, unknown> = { state: 'running', currentTime: 1, sampleRate: SR, destination: speaker, resume: async () => {}, suspend: async () => {}, createBuffer: (_: number, n: number) => buffer(n), createPeriodicWave: () => ({}) };
  for (const k of ['Gain', 'BiquadFilter', 'Convolver', 'DynamicsCompressor', 'Oscillator', 'StereoPanner', 'BufferSource', 'WaveShaper']) c[`create${k}`] = () => make(k);
  sfx.setAudioPlatform({ makeContext: () => c as unknown as AudioContext, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {}, recording: async (_c, name) => { asked.push(name); return (name === 'foley' ? sheet() : buffer(SR * 26)) as unknown as AudioBuffer; } });
  sfx.unlock(); sfx.ear('street');
  await settle();
  nodes = [];
});
const NEAR = { gain: 1, pan: -0.8, dull: 0, far: 0 };
const playing = () => nodes.filter((n) => n.kind === 'BufferSource' && n.played);
const starts = () => nodes.filter((n) => (n.kind === 'BufferSource' || n.kind === 'Oscillator') && n.played);

describe('recordings', () => {
  it('are cut where they begin, however late the decoder starts the file', () => {
    expect(sfx.recordingsReady()).toBe(true);
    const boots = (Object.keys(SHEET) as (keyof typeof SHEET)[]).slice(0, (Object.keys(SHEET)).indexOf('boots')).reduce((n, k) => n + SHEET[k].length, 0);
    for (let i = 0; i < 12; i++) sfx.footfall({ boots: true, run: false, ground: 'street', place: NEAR });
    const takes = playing().map((n) => n.buffer!.x).filter((x) => { const k = Math.round(x[0] * 100) - 1 - boots; return k >= 0 && k < SHEET.boots.length; });
    expect(takes.length).toBe(12);
    for (const x of takes) expect(x.every((v) => v === x[0])).toBe(true);
    // Never the same step twice in a row.
    for (let i = 1; i < takes.length; i++) expect(takes[i][0]).not.toBe(takes[i - 1][0]);
  });
  it('the sound comes from its side', () => {
    sfx.footfall({ boots: true, run: false, ground: 'street', place: NEAR });
    expect(nodes.filter((n) => n.kind === 'StereoPanner').every((n) => n.pan.value === -0.8)).toBe(true);
    expect(nodes.some((n) => n.kind === 'StereoPanner')).toBe(true);
  });
});

describe('the volume sliders', () => {
  const louds: [string, () => void][] = [
    ['a boot', () => sfx.footfall({ boots: true, run: true, ground: 'street', place: NEAR })], ['a voice', () => sfx.speak({ text: 'Over there!', who: { pitch: 100, tract: 1, pace: 1, breath: 0.1 }, mood: 'alert', place: NEAR })],
    ['an effect with an echo', () => sfx.sfx('door')], ['the lid', () => sfx.lid('up')], ['your breath', () => sfx.breath('in')],
  ];
  it.each(louds)('%s is silent at 0, its echo too, and a half is quieter than full', (_, play) => {
    play();
    const all = starts(), loud = () => Math.max(...all.map((n) => reach(n)));
    const full = loud(); expect(full).toBeGreaterThan(0);
    sfx.setSoundLevel(0.5); expect(loud() / full).toBeCloseTo(0.25);
    sfx.setSoundLevel(0); expect(loud()).toBe(0);
    sfx.setSoundLevel(1); expect(loud() / full).toBeCloseTo(1);
  });
  it('the music slider reaches the music\'s echo, and leaves the sounds alone', () => {
    sfx.music('menu');
    const layers = nodes.filter((n) => n.kind === 'Gain' && n.to.length), loud = () => Math.max(...layers.map((n) => (n.gain.value ? reach(n) / n.gain.value : 0)));
    expect(loud()).toBeGreaterThan(0);
    sfx.setMusicLevel(0); expect(loud()).toBe(0);
    nodes = []; sfx.step('street'); expect(Math.max(...starts().map((n) => reach(n)))).toBeGreaterThan(0);
    sfx.setMusicLevel(1); sfx.music('off');
  });
});

describe('the city\'s air', () => {
  const loops = () => playing().filter((n) => n.loop && !n.ends).map((n) => Math.round(reach(n) * 1000));
  it('loads and runs only what can be heard, day into night', async () => {
    asked = [];
    sfx.air(1, 0); await settle(); sfx.air(1, 0);
    expect(asked).toEqual(['day']); expect(loops()).toHaveLength(1); expect(loops()[0]).toBeGreaterThan(0);
    sfx.air(1, 0.5); await settle(); sfx.air(1, 0.5);
    expect(asked).toEqual(['day', 'night']); expect(loops()).toHaveLength(2);
    sfx.air(1, 1); expect(loops()).toHaveLength(1);
    sfx.air(0, 1); expect(loops()).toHaveLength(0);
  });
  it('is quieter under a lid, and stops on a trip', () => {
    sfx.air(1, 0); const open = loops()[0];
    sfx.ear('lid'); sfx.air(1, 0); expect(loops()[0]).toBeLessThan(open);
    sfx.ear('away'); sfx.air(1, 0); expect(loops()).toHaveLength(0);
    sfx.ear('street');
  });
});

it('the music makes room and comes back, its echo too', () => {
  sfx.music('menu');
  const layers = nodes.filter((n) => n.kind === 'Gain' && n.to.length && n.gain.value > 0), loud = () => Math.max(...layers.map((n) => reach(n)));
  const full = loud();
  sfx.hush(1); expect(loud()).toBeCloseTo(full * 0.12, 5);
  sfx.hush(0); expect(loud()).toBeCloseTo(full, 5);
  sfx.music('off');
});

it('nothing is ever louder than the speaker can play, and quiet sounds are left alone', () => {
  const c = { createGain: () => make('Gain'), createWaveShaper: () => make('WaveShaper'), destination: speaker } as unknown as AudioContext;
  const into = sfx.softTop(c, 1.25, 0.5) as unknown as Node, curve = into.to[0].curve!, mid = (curve.length - 1) / 2;
  const out = (x: number) => curve[Math.round(mid + Math.max(-1, Math.min(1, x * into.gain.value)) * mid)];
  expect(out(0.2)).toBeCloseTo(0.25, 2); expect(out(-0.2)).toBeCloseTo(-0.25, 2); expect(out(0)).toBe(0);
  for (let x = 0.05; x < 8; x += 0.05) { expect(out(x)).toBeGreaterThanOrEqual(out(x - 0.05)); expect(out(x)).toBeLessThan(0.99); }
});
