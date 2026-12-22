// Which thing carries which controller letter (src/game/letters.ts).
import { describe, expect, it } from 'vitest';
import { assignLetters, LETTER_MAX } from '../src/game/letters';

const none = Array(LETTER_MAX).fill(null);
const say = (a: (string | null)[]) => a.map((x) => x ?? '-').join('');

describe('controller letters', () => {
  it('Ⓐ is the nearest, the rest follow in order', () => {
    expect(say(assignLetters(none, [...'abcdef']))).toBe('abcdef--');
    expect(say(assignLetters(none, []))).toBe('--------');
  });
  it('a letter stays on its thing while the order around it changes', () => {
    const was = assignLetters(none, [...'abcd']);
    expect(say(assignLetters(was, [...'adcb']))).toBe('abcd----');
    expect(say(assignLetters(was, [...'aedcb']))).toBe('abcde---');
  });
  it('a new nearest takes Ⓐ; the old one takes a free place', () => {
    const was = assignLetters(none, [...'abcd']);
    expect(say(assignLetters(was, [...'cabd']))).toBe('cbad----');
  });
  it('something leaving frees its letter for the second page', () => {
    const was = assignLetters(none, [...'abcdef']);
    expect(say(assignLetters(was, [...'abdef']))).toBe('abed-f--');
  });
  it('nothing is lost or doubled, however the list changes', () => {
    let was = none as (string | null)[], n = 7;
    const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 500; i++) {
      const keys = [...'abcdefghij'].filter(() => rnd() < 0.6).sort(() => rnd() - 0.5);
      was = assignLetters(was, keys);
      expect(was).toHaveLength(LETTER_MAX);
      expect(was[0]).toBe(keys[0] ?? null);
      expect(was.filter(Boolean).sort()).toEqual(keys.slice(0, LETTER_MAX).sort());
    }
  });
});
