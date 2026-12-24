// The controller ring's Ⓐ (glyphs.tsx RingPrompt) is drawn at `nav.rect`: it must go when its button does.
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
import { nav } from '../src/ui/focus';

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
