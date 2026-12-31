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
  it('the right stick up and down scrolls, and never walks or drifts', () => {
    plug([0, 0, 0.1, 1], []); let f = readPad()!;
    expect(f).toMatchObject({ x: 0, y: 0, from: 'pad' });
    expect(f.scroll).toBeCloseTo(1, 1);
    plug([0, 0, 0.05, 0.1], []); f = readPad()!;
    expect(f.scroll).toBe(0);
  });
  it('the right trigger sprints; the left one does nothing', () => {
    plug([0, 0], [7]); expect([...readPad()!.down]).toEqual(['run']);
    plug([0, 0], [6]); expect([...(readPad()?.down ?? [])]).toEqual([]);
    plug([0, 0], [5]); expect([...readPad()!.down]).toEqual(['rb']);
  });
});

describe('keyboard', () => {
  afterEach(() => vi.resetModules());
  it('Space and P pause; E and Enter take the step; a button left focused by a click lets go of Space first', async () => {
    vi.resetModules();
    const on: Record<string, ((e: unknown) => void)[]> = {};
    const fire = (t: string, e: object) => { let stop = false; const ev = { ...e, type: t, preventDefault() {}, stopImmediatePropagation() { stop = true; } }; for (const f of on[t] ?? []) if (!stop) f(ev); };
    const body = { tagName: 'BODY', blur() {}, dispatchEvent: (e: object) => fire('keydown', { ...e, target: body }) };
    vi.stubGlobal('document', { body });
    vi.stubGlobal('KeyboardEvent', class { constructor(_: string, init: object) { Object.assign(this, init); } });
    vi.stubGlobal('window', { addEventListener: (t: string, f: (e: unknown) => void, capture?: boolean) => { const l = (on[t] ??= []); if (capture) l.unshift(f); else l.push(f); } });
    vi.stubGlobal('navigator', {});
    const { readPad } = await import('../src/game/pad');
    readPad();
    const press = (code: string, target: object = body) => { fire('keydown', { code, target }); const d = [...readPad()!.down]; fire('keyup', { code }); readPad(); return d; };
    expect(press('Space')).toEqual(['start']);
    expect(press('KeyP')).toEqual(['start']);
    expect(press('KeyE')).toEqual(['a']);
    expect(press('Enter')).toEqual(['a']);
    const button = { tagName: 'DIV', blur: vi.fn() };
    expect(press('Space', button)).toEqual(['start']);
    expect(button.blur).toHaveBeenCalledOnce();
    expect(press('Space', { tagName: 'INPUT', blur() {} })).toEqual([]);
  });
  it('a Shift whose release never arrived is let go by the next event without it (decision 363)', async () => {
    vi.resetModules();
    const on: Record<string, ((e: unknown) => void)[]> = {};
    const fire = (t: string, e: object) => { for (const f of on[t] ?? []) f({ ...e, type: t, target: { tagName: 'BODY', blur() {} }, preventDefault() {}, stopImmediatePropagation() {} }); };
    vi.stubGlobal('document', { body: {} });
    vi.stubGlobal('window', { addEventListener: (t: string, f: (e: unknown) => void, capture?: boolean) => { const l = (on[t] ??= []); if (capture) l.unshift(f); else l.push(f); } });
    vi.stubGlobal('navigator', {});
    const { readPad } = await import('../src/game/pad');
    readPad();
    const runs = () => { readPad(); return readPad()!.down.has('run'); };
    for (const [type, e] of [['pointermove', {}], ['pointerdown', {}], ['keydown', { code: 'KeyW' }], ['keyup', { code: 'MetaLeft' }]] as const) {
      fire('keydown', { code: 'ShiftLeft', shiftKey: true });
      fire('pointermove', { shiftKey: true }); fire('keydown', { code: 'KeyD', shiftKey: true });
      expect(runs()).toBe(true);
      fire(type, { ...e, shiftKey: false }); expect(runs()).toBe(false);
    }
  });
});
