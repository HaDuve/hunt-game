// The hover rim follows the drawn model (HANNES, Dec 2026: "not perfectly around the rendered view of it anymore").
import { describe, expect, it } from 'vitest';
import { outside } from '../hit';
import { Clay } from './clay';
import { hatchOutline, ladderOutline, mastOutline, propOutline, spotOutline, traceModel, type Loops } from './outline';
import { fountain } from './props';

const screen = (x: number, y: number, z: number) => ({ x: (x - z) / 2, y: (x + z) / 4 - y * 0.61237 });
const out = (loops: Loops, p: { x: number; y: number }) => Math.min(...loops.map((l) => outside(l, p)));

describe('hover outline', () => {
  it('hugs a box: its six outer corners, no slack', () => {
    const [l, ...rest] = traceModel((k) => k.box(0.2, 0, 0.2, 0.8, 0.5, 0.8, { c: '#ffffff', r: 0.0001 }));
    expect(rest).toEqual([]);
    const ys = l.map((q) => q.y), xs = l.map((q) => q.x), lo = screen(0.2, 0.5, 0.2).y, hi = screen(0.8, 0, 0.8).y;
    for (const [a, b] of [[Math.min(...ys), lo], [Math.max(...ys), hi], [Math.min(...xs), -0.3], [Math.max(...xs), 0.3]]) expect(Math.abs(a - b)).toBeLessThan(0.008);
  });
  it('leaves no drawn part of a model outside it', () => {
    const k = new Clay(); fountain(k);
    const loops = propOutline('F', 3, 4, []);
    for (let i = 0; i < k.pos.length; i += 3) expect(out(loops, screen(k.pos[i], k.pos[i + 1], k.pos[i + 2]))).toBeLessThan(0.012);
  });
  it('traces every usable object', () => {
    for (const t of 'bTBKNSVCF') expect(propOutline(t, 5, 6, []).length, t).toBeGreaterThan(0);
    for (const l of [hatchOutline(true), hatchOutline(false), spotOutline('barrel'), spotOutline('garden'), mastOutline(0.8), ladderOutline('S', 1, 1), ladderOutline('E', 1, 1)]) expect(l.length).toBe(1);
  });
  it('sinks a ladder with its wall', () => {
    const tall = (f: number) => { const ys = ladderOutline('S', 1, f)[0].map((q) => q.y); return Math.max(...ys) - Math.min(...ys); };
    expect(tall(0.5)).toBeLessThan(tall(1) * 0.6);
  });
});
