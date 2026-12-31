// The UI wears the brand (decision 363): the store poster's colours, every pair of words and ground readable, nothing glowing.
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'web', select: (o: Record<string, unknown>) => o.web ?? o.default } }));
import { BRAND, SIGN } from '../../src/survival/brand';
import { DOLL, DP, shadow, T, type } from '../src/ui/theme';
import { AA, contrastOf } from '../src/ui/readable';

describe('the brand in the UI', () => {
  it('is the poster: red to press, bone to read, teal for you, ink under it all', () => {
    expect(DOLL).toBe(true);
    expect([T.act, T.danger]).toEqual([BRAND.red, BRAND.red]);
    expect([T.ink, T.pick]).toEqual([BRAND.bone, BRAND.bone]);
    expect(T.actInk).toBe(BRAND.ink);
  });
  it('words can be read on every surface they stand on', () => {
    const pairs: [string, string, string][] = [
      ['main button', T.actInk, T.act], ['picked', T.actInk, T.pick], ["the fixer's plate", '#ffffff', SIGN.magentaDeep],
      ...[DP.ink, DP.plum].flatMap((bg) => (['ink', 'ink2', 'muted', 'mint', 'cyan', 'amber', 'magenta', 'dangerSoft', 'dangerPale'] as const).map((k) => [`${k} on ${bg}`, T[k], bg] as [string, string, string])),
      ...(['ink', 'ink2', 'muted', 'cyan', 'amber'] as const).map((k) => [`${k} on a key`, T[k], DP.plumMid] as [string, string, string]),
      ...[T.ink2, T.cyan, T.magentaSoft, T.amber].map((c, i) => [`rarity ${i}`, c, DP.plum] as [string, string, string]),
    ];
    expect(pairs.filter(([, a, b]) => contrastOf(a, b) < AA).map(([n, a, b]) => `${n} ${contrastOf(a, b).toFixed(2)}`)).toEqual([]);
  });
  it('red as a word or an icon stands out as large text does', () => {
    for (const bg of [DP.ink, DP.plum]) expect(contrastOf(T.danger, bg)).toBeGreaterThanOrEqual(3);
  });
  it('shadows are hard: a lip, never a glow', () => {
    for (const s of Object.values(shadow)) expect(s).not.toMatch(/\b0 0 [1-9]\d*px/);
    expect(type.display()).toMatchObject({ textTransform: 'uppercase' });
  });
  it('friend, prize and foe never share a colour', () => {
    expect(new Set([SIGN.mint, SIGN.amber, SIGN.danger, SIGN.magenta, SIGN.cyan]).size).toBe(5);
  });
});
