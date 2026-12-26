// Where an info card goes (menu audit, 15): whole, beside its element, inside the safe area. And numbers in the picked language (21).
import { afterEach, expect, it } from 'vitest';
import { hintTop } from '../src/ui/hintTop';
import { num, setLang } from '../../src/survival/i18n';

const H = 740, safe = { top: 47, bottom: 34 };
afterEach(() => setLang('en'));

it('above when it fits, else below', () => {
  expect(hintTop(150, { y: 400, h: 60 }, H, safe)).toBe(400 - 8 - 150);
  expect(hintTop(190, { y: 180, h: 200 }, H, safe)).toBe(180 + 200 + 8);
});
it('never leaves the safe area, however tall the card and wherever the element is', () => {
  for (let h = 40; h <= 640; h += 20) for (let y = 0; y < H; y += 20) for (const at of [20, 90, 240]) {
    const top = hintTop(h, { y, h: at }, H, safe);
    expect(top, `${h} at ${y}`).toBeGreaterThanOrEqual(safe.top + 8); expect(top + h, `${h} at ${y}`).toBeLessThanOrEqual(H - safe.bottom - 8);
  }
});
it('thousands as the language writes them', () => {
  expect([num(950), num(4200), num(1234567)]).toEqual(['950', '4,200', '1,234,567']);
  setLang('de'); expect(num(4200)).toBe('4.200');
});
