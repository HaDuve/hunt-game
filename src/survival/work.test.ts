import { afterEach, describe, expect, it } from 'vitest';
import { Job, drain, inside, part, type Steps } from './work';
import { CITY } from './city';
import { ownDoor, prepareDistrict, renderState, resetRender, set3D, setLayerFactory, staticScene } from './render';
import { newSim } from './sim';
import type { Scene3D } from './render3d';
import { setDollhouse } from './dollhouse/look';

function* count(n: number): Steps<string> { for (let i = 0; i < n; i++) yield i / n; return 'made'; }

describe('work in slices (decision 358)', () => {
  it('does at least one slice a time, says how far it is, and never goes back', () => {
    const j = new Job('a', (function* (): Steps<string> { yield 0.4; yield 0.2; yield; return 'made'; })());
    expect(j.run(0)).toBe(false); expect(j.k).toBe(0.4);
    j.run(0); j.run(0); expect(j.k).toBe(0.4); expect(j.done).toBe(false);
    expect(j.run(0)).toBe(true); expect(j.k).toBe(1); expect(j.value).toBe('made');
  });
  it('can be finished at once, whole or half way', () => {
    expect(drain(count(5))).toBe('made');
    const j = new Job('a', count(5)); j.run(0); j.run(0); expect(j.finish()).toBe('made'); expect(j.finish()).toBe('made');
  });
  it('a part of a longer job fills its share of the bar', () => {
    const seen: (number | void)[] = [], g = part(0.5, 1, count(2)); for (let r = g.next(); !r.done; r = g.next()) seen.push(r.value);
    expect(seen).toEqual([0.5, 0.75]);
  });
  it('every slice runs inside its setting, and none of it leaks out between them', () => {
    let level = 0; const at: number[] = [];
    const g = inside((f) => { level = 2; try { return f(); } finally { level = 0; } }, (function* (): Steps { at.push(level); yield; at.push(level); })());
    g.next(); expect(level).toBe(0); g.next(); expect(level).toBe(0); expect(at).toEqual([2, 2]);
  });
});

describe('a district made ahead of time', () => {
  const blank = new Proxy({}, { get: (_t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => undefined), set: () => true });
  const host = () => {
    const made: string[] = [], shown: string[] = [];
    setLayerFactory(() => ({ width: 0, height: 0, getContext: () => blank }) as never);
    set3D({ groundRes: 8, frame: (sc: Scene3D) => { shown.push(sc.key); }, ready: (k: string) => made.includes(k), prepare: function* (sc: Scene3D) { yield 0.5; made.push(sc.key); } } as never);
    return made;
  };
  afterEach(() => { set3D(null); setDollhouse(false); setLayerFactory(() => ({ width: 0, height: 0, getContext: () => blank }) as never); });
  const plain = (sc: Scene3D) => JSON.stringify({ ...sc, ground: 0, gear: { ...sc.gear, walk: 0 } }, (_k, v) => (v instanceof Uint8Array ? [...v] : v));

  for (const doll of [false, true]) it(`is the same one as made in one go${doll ? ' (dollhouse)' : ''}, also when other work draws in between`, () => {
    setDollhouse(doll); host();
    const d = CITY[1], whole = plain(staticScene(d)); resetRender('3d'); host();
    let k = 0, n = 0; while ((k = prepareDistrict(d, undefined, 0)) < 1) { n++; expect(renderState.REC).toBeNull(); }
    expect(n).toBeGreaterThan(50); expect(plain(staticScene(d))).toBe(whole);
  });
  it('asked for too early, the rest is done at once; asking for another drops the first', () => {
    host(); prepareDistrict(CITY[0], undefined, 0); const sc = staticScene(CITY[0]); expect(sc.key).toContain(CITY[0].key); expect(renderState.next).toBeNull();
    prepareDistrict(CITY[1], undefined, 0); prepareDistrict(CITY[2], undefined, 0); expect(renderState.next?.key).toContain(CITY[2].key);
  });
  it('stays made when a new run starts there, and a new renderer has it made again', () => {
    host(); const s = newSim(5), d = CITY[s.d]; while (prepareDistrict(d, ownDoor(s, d), 5) < 1); staticScene(d);
    host(); expect(prepareDistrict(d, ownDoor(s, d), 0)).toBeLessThan(1);
    while (prepareDistrict(d, ownDoor(s, d), 5) < 1); resetRender('run'); expect(prepareDistrict(d, ownDoor(s, d), 0)).toBe(1);
  });
  it('one that fails is left to the drawing: nobody waits for ever', () => {
    host(); (renderState.R3 as unknown as { prepare: () => never }).prepare = () => { throw new Error('no'); };
    const warn = console.warn; console.warn = () => {}; try { let k = 0; for (let i = 0; i < 1e5 && k < 1; i++) k = prepareDistrict(CITY[0], undefined, 5); expect(k).toBe(1); } finally { console.warn = warn; }
    expect(prepareDistrict(CITY[0], undefined, 0)).toBe(1);
  });
});
