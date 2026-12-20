import { describe, expect, it } from 'vitest';
import { MAX_HEAD_PARTS, NEMESIS_RED, headParts } from './figure';
import { Appearance } from './meta';

const A: Appearance = { skin: 1, hair: 1, len: 1, beard: false };
const B: Appearance = { skin: 4, hair: 6, len: 3, beard: true };
const sig = (p: ReturnType<typeof headParts>) => JSON.stringify(p);

describe('3D heads (#53)', () => {
  it('two hunters with different appearances produce different head parts', () => {
    expect(sig(headParts(A, false))).not.toBe(sig(headParts(B, false)));
    expect(headParts(B, false).map((p) => p.kind)).toEqual(expect.arrayContaining(['beard', 'backHair']));
    expect(headParts(A, false).map((p) => p.kind)).not.toContain('beard');
    expect(headParts({ ...A, hair: 2 }, false)[1].color).not.toBe(headParts(A, false)[1].color);
  });
  it('hunters wear shades and a plain earpiece', () => {
    const k = headParts(A, false).map((p) => p.kind);
    expect(k).toEqual(expect.arrayContaining(['shades', 'earpiece']));
  });
  it('the nemesis flag adds a glowing red earpiece part', () => {
    const plain = headParts(A, false), nem = headParts(A, true);
    expect(nem.length).toBe(plain.length + 1);
    expect(plain.some((p) => p.glow)).toBe(false);
    const e = nem.find((p) => p.kind === 'nemesisEarpiece')!;
    expect(e.glow).toBe(true);
    expect(e.color).toBe(NEMESIS_RED);
  });
  it('part count per figure stays at or under the cap', () => {
    expect(MAX_HEAD_PARTS).toBe(8);
    for (const look of ['hunter', 'worker', 'cleaner', 'visitor', 'local', 'hacker'] as const)
      for (let skin = 0; skin < 6; skin++) for (let hair = 0; hair < 8; hair++) for (const len of [0, 1, 2, 3] as const) for (const beard of [false, true])
        for (const nem of [false, true]) expect(headParts({ skin, hair, len, beard }, nem, look).length).toBeLessThanOrEqual(MAX_HEAD_PARTS);
  });
});
