import { afterEach, describe, expect, it } from 'vitest';
import { dollhouse, setDollhouse, wantsDollhouse } from './look';
import type { Clay } from './clay';
import { BONES, SLOTS } from './people';
import { CREW } from './crew';
import { CORPS } from './corps';
import { CROWD } from './crowd';
import { vanMesh } from './van';
import { ICONS } from './signs';
import { Clay as Kit } from './clay';
import { bench, booth, clothesBin, crates, dumpster, dumpsterLid, fountain, lamp, terrace } from './props';

const finite = (k: Clay) => [k.pos, k.nor, k.col, k.glow].every((a) => a.every(Number.isFinite));
const people: [string, () => Clay, number][] = [...Object.entries({ ...CREW, ...CORPS, ...CROWD }).map(([k, f]) => [k, f, 26000] as [string, () => Clay, number]), ['van', vanMesh, 4000]];

describe('dollhouse look', () => {
  afterEach(() => { setDollhouse(false); });
  it('is what players get, once a 3D host is there to draw it', () => {
    expect(dollhouse()).toBe(false);
    expect(wantsDollhouse()).toBe(true);
  });
  it.each(people)('%s: sound geometry inside its triangle budget', (_, make, budget) => {
    const k = make();
    expect(finite(k)).toBe(true);
    expect(k.tris).toBeGreaterThan(1000);
    expect(k.tris).toBeLessThan(budget);
    expect(Math.max(...k.bone)).toBeLessThan(BONES);
    expect(Math.max(...k.slot)).toBeLessThan(SLOTS);
    expect(Math.max(...k.idx)).toBeLessThan(k.pos.length / 3);
  });
  it('street props stay inside their own cell, at every seed', () => {
    for (let i = 0; i < 24; i++) {
      const k = new Kit(), low = new Kit();
      for (const draw of [() => dumpster(k, i, 3), () => dumpsterLid(k, i, 3), () => bench(k, i, 3), () => booth(k, i, 3), () => clothesBin(k, i, 3), () => crates(k, i, 3), () => fountain(k), () => terrace(k, low, i, 3, i % 5 === 0)]) draw();
      k.at([0.5, 0, 0.5], () => lamp(k, 0.9, i / 24));
      expect(finite(k)).toBe(true);
      const box = [0, 1, 2].map((a) => { let lo = Infinity, hi = -Infinity; for (let v = a; v < k.pos.length; v += 3) { lo = Math.min(lo, k.pos[v]); hi = Math.max(hi, k.pos[v]); } return [lo, hi]; });
      for (const a of [0, 2]) { expect(box[a][0]).toBeGreaterThan(-0.15); expect(box[a][1]).toBeLessThan(1.15); }
      expect(box[1][0]).toBeGreaterThan(-0.02);
    }
  });
  it('sign icons fit their board', () => {
    for (const sets of Object.values(ICONS)) for (const strokes of sets) for (const s of strokes) for (const [x, y] of s) { expect(Math.abs(x)).toBeLessThanOrEqual(0.52); expect(Math.abs(y)).toBeLessThanOrEqual(0.52); }
  });
});
