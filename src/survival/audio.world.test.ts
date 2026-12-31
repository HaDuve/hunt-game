// The world around you as the speaker gets it (decision 326), on a fake audio context whose wires can be followed: what reaches
// the speaker, that both volume sliders reach everything, that recordings are cut in the right place, and that no loop runs unheard.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sfx from './audio';
import { CUES, MUSIC_AT, SHEET, VOICES } from './soundSheet';
import { LOOP } from './score';
import type { Far } from './hearing';

const SR = 8000, LATE = 137;
type Node = { kind: string; to: Node[]; from: number[]; gain: { value: number }; pan: { value: number }; buffer: { tag?: string; x: Float32Array } | null; played: boolean; loop: boolean; ends: boolean; curve: Float32Array | null };
let nodes: Node[], speaker: Node, asked: string[], clock: Record<string, unknown>;
/** A dial: a bus stands where it was last set, a sound's swell counts at its top. */
const param = (v = 0) => { const p: Record<string, unknown> = { value: v }; for (const k of ['setValueAtTime', 'setTargetAtTime']) p[k] = (x: number) => { p.value = x; }; for (const k of ['linearRampToValueAtTime', 'exponentialRampToValueAtTime']) p[k] = (x: number) => { p.value = Math.max(p.value as number, x); }; p.cancelScheduledValues = () => {}; return p as { value: number }; };
const make = (kind: string): Node => {
  const n = { kind, to: [], from: [], gain: param(1), pan: param(0), frequency: param(), Q: param(), playbackRate: param(1), detune: param(), threshold: param(), ratio: param(), attack: param(), release: param(), buffer: null, curve: null, played: false, loop: false, ends: false, connect(x: Node) { (this as unknown as Node).to.push(x); return x; }, start(this: Node, ...a: number[]) { this.played = true; this.from = a; }, stop(this: Node) { this.ends = true; }, setPeriodicWave() {} } as unknown as Node;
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
const buffer = (n: number, sides = 1) => { const x = new Float32Array(n); return { x, length: n, duration: n / SR, numberOfChannels: sides, sampleRate: SR, getChannelData: () => x, copyToChannel: (d: Float32Array) => { x.set(d.subarray(0, n)); } }; };
/** A sheet as a decoder hands it over: everything LATE samples late, each take filled with its own number. */
const sheet = (of: Record<string, [number, number][]>, sides: number) => {
  const all = Object.values(of).flat() as [number, number][], b = buffer(Math.ceil((Math.max(...all.map(([a, d]) => a + d)) + 1) * SR), sides), top = Math.round(0.2 * SR) + LATE;
  b.x[top] = 0.95;
  all.forEach(([at, secs], i) => { b.x.fill((i + 1) / 100, top + Math.round(at * SR), top + Math.round(at * SR) + Math.floor(secs * SR)); });
  return b;
};
/** The voices: all that matters is where the click is. */
const said = () => { const b = buffer(SR); b.x[Math.round(0.2 * SR) + LATE] = 0.95; return b; };
/** A piece of music: silence round exactly eight bars. */
const piece = () => { const b = buffer(Math.ceil((LOOP + 1) * SR), 2), top = Math.round(0.2 * SR) + LATE, from = top + Math.round(MUSIC_AT * SR); b.x[top] = 0.95; b.x.fill(0.5, from, from + Math.round(LOOP * SR)); return b; };
const settle = () => new Promise((ok) => setTimeout(ok, 0));
let ready = false;
beforeEach(async () => {
  if (ready) { nodes = []; return; }
  ready = true; nodes = []; asked = []; speaker = make('Speaker');
  const c: Record<string, unknown> = clock = { state: 'running', currentTime: 1, sampleRate: SR, destination: speaker, resume: async () => {}, suspend: async () => {}, createBuffer: (sides: number, n: number) => buffer(n, sides), createPeriodicWave: () => ({}) };
  for (const k of ['Gain', 'BiquadFilter', 'Convolver', 'DynamicsCompressor', 'Oscillator', 'StereoPanner', 'BufferSource', 'WaveShaper']) c[`create${k}`] = () => make(k);
  sfx.setAudioPlatform({ makeContext: () => c as unknown as AudioContext, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {}, recording: async (_c, name) => { asked.push(name); return (name === 'foley' ? sheet(SHEET, 1) : name === 'cues' ? sheet(CUES, 2) : name === 'voices' ? said() : piece()) as unknown as AudioBuffer; } });
  sfx.unlock(); sfx.ear('street');
  await settle();
  nodes = [];
});
/** Everybody has finished talking. */
const talkers = () => { (clock.currentTime as number) += 60; };
const NEAR = { gain: 1, pan: -0.8, dull: 0, far: 0 };
const playing = () => nodes.filter((n) => n.kind === 'BufferSource' && n.played);
/** What streets away can sound like. */
const FAR: Far[] = ['traffic', 'horn', 'car', 'metro'];
/** Plays `state` for `secs`, the clock and the score's own timer together. */
const band = async (state: sfx.MusicState, secs = 1) => { vi.useFakeTimers(); sfx.music(state); for (let i = 0; i < secs * 20; i++) { (clock.currentTime as number) += 0.05; await vi.advanceTimersByTimeAsync(50); } vi.useRealTimers(); };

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
    sfx.speak({ text: 'All quiet.', who: { voice: 'onyx', rate: 1 }, mood: 'idle', place: NEAR });
    sfx.far('car', -1); sfx.honk(NEAR);
    const pans = nodes.filter((n) => n.kind === 'StereoPanner');
    // A step, a voice, a car door and a horn; now and then the hunter's keys as well.
    expect(pans.length).toBeGreaterThanOrEqual(4); expect(pans.every((n) => n.pan.value === -0.8)).toBe(true);
  });
  it('a shut lid keeps the highs and the middle of the street out, and lets them back in when it opens', () => {
    /** The dullest filter on the way from a sound to the speaker (Hz). */
    const dullest = (n: Node, hz = Infinity): number => (n === speaker ? hz : n.to.length ? Math.max(...n.to.map((x) => dullest(x, n.kind === 'BiquadFilter' ? Math.min(hz, (n as unknown as { frequency: { value: number } }).frequency.value) : hz))) : 0);
    const boot = () => { nodes = []; sfx.footfall({ boots: true, run: false, ground: 'street', place: NEAR }); return dullest(playing()[0]); };
    sfx.ear('lid'); expect(boot()).toBeLessThan(500);
    sfx.ear('street'); expect(boot()).toBeGreaterThan(9000);
  });
  it('a car that drives past goes where you see it go', () => {
    sfx.pass({ id: 7, kind: 'car', place: NEAR });
    const pan = nodes.find((n) => n.kind === 'StereoPanner')!.pan;
    expect(pan.value).toBe(-0.8);
    for (const side of [-0.4, 0, 0.6]) { sfx.steer({ id: 7, pan: side }); expect(pan.value).toBe(side); }
    sfx.steer({ id: 8, pan: -1 }); expect(pan.value).toBe(0.6);
  });
  it('the engine of the hunters\' black car runs while it is near, goes where the car goes, and is off when it stands', () => {
    const loops = () => playing().filter((n) => (n as unknown as { loop?: boolean }).loop);
    nodes = []; for (let i = 0; i < 5; i++) sfx.engine({ ...NEAR, pan: -0.5 }, 1);
    expect(loops()).toHaveLength(1);
    const pan = nodes.find((n) => n.kind === 'StereoPanner')!.pan; expect(pan.value).toBe(-0.5);
    sfx.engine({ ...NEAR, pan: 0.5 }, 1); expect(pan.value).toBe(0.5); expect(loops()).toHaveLength(1);
    sfx.engine(null); sfx.engine({ ...NEAR }, 1); expect(loops()).toHaveLength(2); sfx.engine(null);
    nodes = []; sfx.pullUp(NEAR); expect(playing()).toHaveLength(2);
  });
  it('a room answers by its size, a dumpster as before, and the street not at all', () => {
    /** The echo of the close walls: how long it is, and how much of a step gets into it. */
    const walls = () => {
      nodes = []; sfx.step('floor');
      const seen = new Set<Node>(), found: { secs: number; wide: number }[] = [];
      const walk = (n: Node, g: number) => { if (n.kind === 'Convolver') { found.push({ secs: n.buffer!.x.length / SR, wide: g }); return; } if (seen.has(n)) return; seen.add(n); for (const q of n.to) walk(q, n.kind === 'Gain' ? g * n.gain.value : g); };
      walk(playing()[0], 1);
      return found.find((q) => q.secs < 2)!;
    };
    const at = (...a: Parameters<typeof sfx.ear>) => { sfx.ear(...a); return walls(); };
    const snug = at('room', 'snug'), bare = at('room', 'bare'), hall = at('room', 'hall');
    expect(snug.secs).toBeLessThan(bare.secs); expect(bare.secs).toBeLessThan(hall.secs);
    expect(snug.wide).toBeGreaterThan(0); expect(hall.wide).toBeGreaterThan(snug.wide);
    expect(at('lid').secs).toBeCloseTo(0.5, 1); expect(at('street').wide).toBe(0);
  });
  it('a door somebody else goes through comes from its side, and every kind has a sound', () => {
    for (const fx of ['homeOpen', 'homeShut', 'door', 'doorSlide', 'doorGlass', 'doorWood', 'doorHeavy', 'doorMetal'] as const) {
      nodes = []; sfx.doorAt(fx, NEAR);
      expect(playing().length, fx).toBeGreaterThan(0);
      for (const p of nodes.filter((n) => n.kind === 'StereoPanner')) expect(p.pan.value).toBe(-0.8);
    }
  });
  it('a puddle splashes under a shoe and a wheel, and a wet street hisses under a tyre', () => {
    const count = (f: () => void) => { nodes = []; f(); return playing().length; }, car = () => sfx.pass({ id: 9, kind: 'car', place: NEAR });
    const walk = (puddle: boolean) => () => sfx.step('street', puddle), other = (puddle: boolean) => () => sfx.footfall({ boots: false, run: false, ground: 'street', place: NEAR, puddle });
    expect([count(walk(false)), count(walk(true)), count(other(false)), count(other(true))]).toEqual([1, 2, 1, 2]);
    for (const kind of ['car', 'van', 'bike'] as const) expect(count(() => sfx.carSplash({ id: 9, kind, place: NEAR }))).toBe(1);
    // Every night is this wet (render.ts `nightWet`): only a shower makes tyres hiss.
    sfx.rain(0, 0.7); expect(count(car)).toBe(1);
    sfx.rain(0, 1); expect(count(car)).toBe(2);
    // The hiss goes where its car goes.
    nodes = []; car(); sfx.steer({ id: 9, pan: 0.5 }); expect(nodes.filter((n) => n.kind === 'StereoPanner').map((n) => n.pan.value)).toEqual([0.5, 0.5]);
    sfx.rain(0, 0);
  });
  it('rain makes everything else softer and duller, also while a menu is open, and gives it back when it stops', () => {
    const hz = (n: Node, least = Infinity): number => (n === speaker ? least : n.to.length ? Math.max(...n.to.map((x) => hz(x, n.kind === 'BiquadFilter' ? Math.min(least, (n as unknown as { frequency: { value: number } }).frequency.value) : least))) : 0);
    const hear = () => [() => sfx.step('street'), () => sfx.footfall({ boots: true, run: false, ground: 'street', place: NEAR })].map((f) => {
      // The loudest of many: each step is a little different.
      nodes = []; for (let i = 0; i < 40; i++) f(); const all = playing(); return { loud: Math.max(...all.map((n) => reach(n))), tone: hz(all[0]) };
    });
    sfx.ear('street'); const dry = hear();
    sfx.rain(1, 1); const wet = hear();
    sfx.rain(1, 1, true); const menu = hear(); expect(sfx.rainPlaying()).toEqual([]);
    sfx.rain(0, 0); const after = hear();
    dry.forEach((d, i) => {
      expect(wet[i].loud / d.loud).toBeGreaterThan(0.6); expect(wet[i].loud / d.loud).toBeLessThan(0.85);
      expect(wet[i].tone).toBeLessThan(3000); expect(d.tone).toBeGreaterThan(9000);
      expect(menu[i].tone).toBe(wet[i].tone); expect(after[i].tone).toBe(d.tone);
    });
  });
  it('rain is quieter than a boot beside you, in the street and under the lid', () => {
    const loudest = (tagged: (n: Node) => boolean) => Math.max(...playing().filter(tagged).map((n) => reach(n)));
    for (const ear of ['street', 'lid'] as const) {
      nodes = []; sfx.ear(ear); sfx.rain(1, 1); const drops = loudest((n) => n.loop);
      sfx.footfall({ boots: true, run: false, ground: 'floor', place: NEAR }); const boot = loudest((n) => !n.loop);
      expect(drops).toBeGreaterThan(0); expect(drops).toBeLessThan(boot / 2);
      sfx.rain(0, 0);
    }
    sfx.ear('street');
  });
  it('every cue the game asks for has one, and menus and stings are in stereo', () => {
    for (const cue of [() => sfx.boom(), () => sfx.tick(), sfx.glitch, sfx.alarm, () => sfx.heartbeat(), () => sfx.torchClick(), sfx.warnSting, sfx.smokeBomb, () => sfx.whoosh(1), () => sfx.whoosh(2), sfx.sting, sfx.fanfare, () => sfx.levelUp(), () => sfx.epicDrop(true), () => sfx.chime(), () => sfx.pickup(3), sfx.relief, sfx.squelch, sfx.radar, sfx.clock, sfx.slam, () => sfx.star(2), sfx.triumph, sfx.flatline, ...['door', 'doorWood', 'doorGlass', 'doorHeavy', 'doorMetal', 'joker', 'inject', 'climb', 'drone'].map((k) => () => sfx.sfx(k))]) {
      nodes = []; cue(); expect(playing().length).toBeGreaterThan(0); expect(playing().every((n) => n.buffer!.x.length > 0)).toBe(true);
    }
    nodes = []; sfx.radar(); expect((playing()[0].buffer as unknown as { numberOfChannels: number }).numberOfChannels).toBe(2);
  });
  it('spotted again and again: loud once, then quiet, and never on top of itself', () => {
    const at = vi.spyOn(Date, 'now'), t = 9e12, loud = () => { nodes = []; sfx.sting(); const n = playing(); return n.length ? Math.max(...nodes.filter((q) => q.kind === 'Gain').map((q) => q.gain.value)) : 0; };
    at.mockReturnValue(t); const first = loud();
    at.mockReturnValue(t + 1000); expect(loud()).toBe(0);
    at.mockReturnValue(t + 5000); const second = loud(); expect(second).toBeGreaterThan(0); expect(second).toBeLessThan(first * 0.7);
    at.mockRestore();
  });
});

describe('the volume sliders', () => {
  const louds: [string, () => void][] = [
    ['a boot', () => sfx.footfall({ boots: true, run: true, ground: 'street', place: NEAR })], ['a voice', () => sfx.speak({ text: 'Over there!', who: { voice: 'onyx', rate: 1 }, mood: 'alert', place: NEAR })],
    ['an effect with an echo', () => sfx.sfx('hop')], ['the lid', () => sfx.lid('up')], ['your breath', () => sfx.breath('in')],
  ];
  it.each(louds)('%s is silent at 0, its echo too, and a half is quieter than full', (_, play) => {
    play();
    const all = playing(), loud = () => Math.max(...all.map((n) => reach(n)));
    const full = loud(); expect(full).toBeGreaterThan(0);
    sfx.setSoundLevel(0.5); expect(loud() / full).toBeCloseTo(0.25);
    sfx.setSoundLevel(0); expect(loud()).toBe(0);
    sfx.setSoundLevel(1); expect(loud() / full).toBeCloseTo(1);
  });
  it('the music slider reaches the music and its echo, and leaves the sounds alone', async () => {
    await band('menu');
    const loud = () => Math.max(...playing().filter((n) => n.loop).map((n) => reach(n)));
    expect(loud()).toBeGreaterThan(0);
    sfx.setMusicLevel(0); expect(loud()).toBe(0);
    const before = nodes; nodes = []; sfx.step('street'); expect(Math.max(...playing().map((n) => reach(n)))).toBeGreaterThan(0); nodes = before;
    sfx.setMusicLevel(1); await band('off');
  });
});

describe('voices', () => {
  const line = (text: string, over: Partial<sfx.Say> = {}) => sfx.speak({ text, who: { voice: 'george', rate: 1 }, mood: 'idle', place: NEAR, ...over });
  it('a line is one phrase of that voice, found on its sheet however late the decoder starts it; more than two at once is noise', () => {
    talkers();
    expect(line('All quiet.')).toBeGreaterThan(0.5); expect(line('My feet hurt.')).toBeGreaterThan(0.5);
    const [, from, secs] = playing()[0].from, late = 0.2 + LATE / SR;
    expect(VOICES.george.idle.some(([at, long]) => Math.abs(at + late - from) < 0.002 && long === secs)).toBe(true);
    expect(line('How long till my break?')).toBe(0);
    expect(playing()).toHaveLength(2);
  });
});

describe('between two sounds it is quiet', () => {
  it('nothing in the street plays all the time', () => {
    talkers();
    for (const g of ['street', 'grass', 'floor'] as const) { sfx.step(g); sfx.footfall({ boots: true, run: false, ground: g, place: NEAR }); }
    for (const k of FAR) sfx.far(k, 0);
    sfx.lid('up'); sfx.breath('out'); sfx.speak({ text: 'All quiet.', who: { voice: 'onyx', rate: 1 }, mood: 'idle' });
    expect(playing().length).toBeGreaterThanOrEqual(14);
    expect(playing().filter((n) => n.loop)).toEqual([]);
  });
  it('what is far away is quieter than a hunter near you', () => {
    const loud = (play: () => void) => { nodes = []; play(); return Math.max(...playing().map((n) => reach(n))); };
    // Every step is a little louder or softer by chance; the one in the middle counts.
    const chance = vi.spyOn(Math, 'random').mockReturnValue(0.5), boot = loud(() => sfx.footfall({ boots: true, run: false, ground: 'street', place: NEAR }));
    chance.mockRestore();
    for (const k of FAR) expect(loud(() => sfx.far(k, 0))).toBeLessThan(boot * 0.8);
  });
});

it('a piece of music is exactly eight bars, whatever the decoder put before it, and goes round by itself', async () => {
  await band('menu');
  const [song] = playing().filter((n) => n.loop);
  expect(song.buffer!.x).toHaveLength(Math.round(LOOP * SR)); expect(song.buffer!.x.every((v) => v === 0.5)).toBe(true);
  await band('off');
});

it('the music makes room and comes back, its echo too', async () => {
  await band('menu');
  const loud = () => Math.max(...playing().filter((n) => n.loop).map((n) => reach(n)));
  const full = loud();
  sfx.hush(1); expect(loud()).toBeCloseTo(full * 0.6, 5);
  sfx.hush(0); expect(loud()).toBeCloseTo(full, 5);
  await band('off');
});

it('nothing is ever louder than the speaker can play, and quiet sounds are left alone', () => {
  const c = { createGain: () => make('Gain'), createWaveShaper: () => make('WaveShaper'), destination: speaker } as unknown as AudioContext;
  const into = sfx.softTop(c, 1.25, 0.5) as unknown as Node, curve = into.to[0].curve!, mid = (curve.length - 1) / 2;
  const out = (x: number) => curve[Math.round(mid + Math.max(-1, Math.min(1, x * into.gain.value)) * mid)];
  expect(out(0.2)).toBeCloseTo(0.25, 2); expect(out(-0.2)).toBeCloseTo(-0.25, 2); expect(out(0)).toBe(0);
  for (let x = 0.05; x < 8; x += 0.05) { expect(out(x)).toBeGreaterThanOrEqual(out(x - 0.05)); expect(out(x)).toBeLessThan(0.99); }
});
