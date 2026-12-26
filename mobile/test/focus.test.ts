// The controller ring's Ⓐ (glyphs.tsx RingPrompt) is drawn at `nav.rect`: it must go when its button does.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
import { nav } from '../src/ui/focus';
import { HINT, hints } from '../src/ui/hint';

const button = (id: string, x: number, wait?: Promise<void>) => ({
  id, level: 2, auto: false, press: () => {},
  node: () => ({ measureInWindow: (f: (x: number, y: number, w: number, h: number) => void) => { void (wait ?? Promise.resolve()).then(() => f(x, 20, 40, 40)); } }),
});
const settle = () => new Promise((r) => setTimeout(r, 5));

describe('the Ⓐ on the ringed button', () => {
  it('goes when a menu closes, and is not brought back by a late measure', async () => {
    nav.add(button('ok', 10)); nav.show(); await settle();
    expect(nav.rect).toMatchObject({ x: 10 });
    nav.remove('ok');
    expect(nav.rect).toBeNull();
    // Closed while it was still being measured.
    let done = () => {};
    nav.add(button('late', 70, new Promise<void>((r) => { done = r; }))); nav.ensure();
    nav.remove('late'); done(); await settle();
    expect(nav.rect).toBeNull();
    nav.hide();
  });
});

describe('the tooltip on the ringed button (owner, Dec 2026: never at once)', () => {
  const tipped = (id: string, x: number, press = () => {}) => ({ ...button(id, x), press, tip: () => `about ${id}` });
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { nav.hide(); nav.remove('a'); nav.remove('b'); vi.useRealTimers(); });
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it('waits 300 ms, starts over when the ring moves on, and goes with the ring', async () => {
    expect(HINT.hoverMs).toBe(300);
    nav.add(tipped('a', 10)); nav.add(tipped('b', 110)); nav.show();
    await wait(290); expect(hints.cur).toBeNull();
    await nav.move('right'); expect(nav.cur).toBe('b');
    await wait(290); expect(hints.cur).toBeNull();
    await wait(20); expect(hints.cur).toMatchObject({ id: 'ring:b', body: 'about b' });
    await nav.move('left'); expect(hints.cur).toBeNull();
    await wait(310); expect(hints.cur).toMatchObject({ id: 'ring:a' });
    nav.hide(); expect(hints.cur).toBeNull();
    await wait(400); expect(hints.cur).toBeNull();
  });

  it('Ⓐ always means "do it": on something that only informs it does nothing, and the card stays', async () => {
    let pressed = 0;
    nav.add({ ...tipped('a', 10, () => { pressed++; }), info: true }); nav.show();
    expect(nav.canPress()).toBe(false);
    nav.down(); await wait(100); expect(hints.cur).toBeNull();
    await wait(250); expect(hints.cur).toMatchObject({ id: 'ring:a' });
    nav.down(); await wait(10); expect(hints.cur).toMatchObject({ id: 'ring:a' });
    expect(pressed).toBe(0);
  });

  it('something locked says "no" to Ⓐ without offering it, and tells why like any tooltip', async () => {
    let no = 0;
    nav.add({ ...tipped('a', 10, () => { no++; }), locked: true }); nav.show();
    expect(nav.canPress()).toBe(false);
    nav.down(); await wait(100); expect(no).toBe(1); expect(hints.cur).toBeNull();
    await wait(250); expect(hints.cur).toMatchObject({ id: 'ring:a' });
    nav.update('a', { locked: false }); expect(nav.canPress()).toBe(true);
  });
});
