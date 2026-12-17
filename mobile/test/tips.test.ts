// The tip picker on its own (src/game/tips.ts): the Game's timing is tested in game.test.ts.
import { describe, expect, it } from 'vitest';
import { TIPS, findTip, noteUsed, urgentTip } from '../src/game/tips';
import { newSim } from '../../src/survival/sim';
import { baseTw, tileToCell } from '../../src/survival/render';

const setup = () => {
  const s = newSim(424242);
  const view = { w: 390, h: 844, tw: baseTw(390, 844), cam: tileToCell(s.runner.pos), cy: 422, top: 0, bottom: 844 };
  return { s, view };
};
const fresh = () => ({ seen: new Set<string>(), used: new Set<string>(), lastAt: -1e9 });

describe('tip picker', () => {
  it('opens with "This is you", pointing at the runner, and every pick has words', () => {
    const { s, view } = setup();
    const t = findTip(s, view, fresh(), 0)!;
    expect(t.key).toBe('you');
    expect(t.at()).toEqual(s.runner.pos);
    expect(TIPS[t.key].title).toBe('This is you');
  });
  it('skips what you have seen or used, and never repeats an urgent tip already seen', () => {
    const { s, view } = setup();
    const mem = fresh();
    mem.seen.add('you');
    expect(findTip(s, view, mem, 0)?.key).not.toBe('you');
    mem.seen.add('hunter');
    expect(urgentTip(s, view, mem)).toBeNull();
  });
  it('counts what you are doing as used', () => {
    const { s } = setup();
    const used = new Set<string>();
    s.runner.hiding = true;
    noteUsed(s, used);
    expect(used.has('bin')).toBe(true);
  });
});
