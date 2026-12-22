// Reading a controller (src/game/pad.ts): which physical button is which of ours.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readPad } from '../src/game/pad';

const plug = (axes: number[], pressed: number[]) => vi.stubGlobal('navigator', { getGamepads: () => [{
  connected: true, id: 'Xbox Wireless Controller', axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
}] });
afterEach(() => vi.unstubAllGlobals());

describe('controller buttons', () => {
  it('the left stick at its edge, even clicked in, only moves (decision 204)', () => {
    plug([1, 0], [10]);
    const f = readPad()!;
    expect(f.x).toBe(1);
    expect([...f.down]).toEqual([]);
  });
  it('the right trigger sprints; the left one and the bumpers keep the speed', () => {
    plug([0, 0], [7]); expect([...readPad()!.down]).toEqual(['run']);
    plug([0, 0], [6]); expect([...readPad()!.down]).toEqual(['lb']);
    plug([0, 0], [5]); expect([...readPad()!.down]).toEqual(['rb']);
  });
});
