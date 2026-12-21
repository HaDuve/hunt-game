// Ladder colour (decision 176): one ladder colour that stands out on every building wall of every district, in every
// light, for normal, deuteranope and protanope vision.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BLOCK_PAL, THEMES } from './render';
import { LADDER, LADDER_MIN, LIGHTS, VISIONS, contrast, deltaE, ladderSalience, rgbOf, simulate } from './ladder';

/** Every wall colour a ladder can stand on: the district themes and the block looks (towers, containers, sheds, ...). */
const WALLS = [...new Set([...THEMES.flatMap((t) => t.walls), ...Object.values(BLOCK_PAL).flatMap((p) => p!.walls)])];

describe('ladder colour (decision 176)', () => {
  it('covers every building palette', () => {
    expect(THEMES.length).toBe(12);
    expect(WALLS.length).toBeGreaterThan(60);
    // The walls run from near-black to near-white, so the ladder has to work at both ends.
    const L = WALLS.map((w) => contrast(rgbOf(w), [0, 0, 0]));
    expect(Math.min(...L)).toBeLessThan(1.6);
    expect(Math.max(...L)).toBeGreaterThan(17);
  });

  it('rails and rungs read as a shape: fill against outline', () => {
    for (const v of VISIONS) expect(contrast(simulate(rgbOf(LADDER.fill), v), simulate(rgbOf(LADDER.edge), v))).toBeGreaterThanOrEqual(LADDER_MIN.inner);
  });

  it('stands out on every wall, in every light and vision', () => {
    const fails: string[] = [];
    for (const w of WALLS) for (const light of Object.keys(LIGHTS)) for (const v of VISIONS) {
      const r = ladderSalience(w, light, v);
      if (r.best < LADDER_MIN.edge) fails.push(`${w} ${light} ${v}: edge ${r.best.toFixed(2)}`);
      if (r.dE < LADDER_MIN.dE) fails.push(`${w} ${light} ${v}: ΔE ${r.dE.toFixed(1)}`);
    }
    expect(fails).toEqual([]);
  });

  it('the old grey ladder failed the same bar (so the test can catch a regression)', () => {
    const grey = { fill: '#a9aeb7', edge: '#a9aeb7', glow: '#000000' };
    const fails = WALLS.filter((w) => Object.keys(LIGHTS).some((light) => { const r = ladderSalience(w, light, 'normal', grey); return r.best < LADDER_MIN.edge || r.dE < LADDER_MIN.dE; }));
    expect(fails.length).toBeGreaterThan(WALLS.length / 2);
  });

  it('colour difference sanity: same colour 0, white against black 100', () => {
    expect(deltaE([1, 1, 1], [1, 1, 1])).toBe(0);
    expect(deltaE(rgbOf('#ffffff'), rgbOf('#000000'))).toBeCloseTo(100, 0);
  });

  it('both renderers draw ladders in the shared colours', () => {
    for (const f of ['render.ts', 'render3d.ts']) {
      const src = readFileSync(join(__dirname, f), 'utf8');
      expect(src).toContain('LADDER.fill');
      expect(src).toContain('LADDER.edge');
    }
  });
});
