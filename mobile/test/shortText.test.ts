// What explains the game while you play is as short as the guide (decision 333; the guide has its own test): the first-time
// tips and the cards behind the signs say it in a line or two, without numbers. What a sign stands at has its own place.
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { STREET_TIPS, TIPS } from '../src/game/tips';
import { DE } from '../../src/survival/i18n.de';

/** Letters at most: two lines on a phone in English, three in German. */
const LONG = { en: 90, de: 115 };
/** Every text of a card in readouts.ts, whatever state of the game it belongs to. */
function cardTexts(): string[] {
  const src = ts.createSourceFile('r.ts', readFileSync(join(__dirname, '../src/ui/readouts.ts'), 'utf8'), ts.ScriptTarget.Latest, true), out = new Set<string>();
  const strings = (n: ts.Node) => { if (ts.isStringLiteralLike(n) && n.text.includes(' ')) out.add(n.text); n.forEachChild(strings); };
  const walk = (n: ts.Node) => {
    if (ts.isPropertyAssignment(n) && n.name.getText() === 'text') strings(n.initializer);
    else if (ts.isVariableDeclaration(n) && n.name.getText() === 'NEED_HINT') strings(n);
    else n.forEachChild(walk);
  };
  walk(src);
  return [...out];
}

describe('what explains the game stays short', () => {
  const tips = [...Object.values(TIPS), ...Object.values(STREET_TIPS)].map((x) => x.text), cards = cardTexts(), all = [...tips, ...cards];
  it('finds them all', () => { expect(tips.length).toBeGreaterThan(35); expect(cards.length).toBeGreaterThan(18); });
  it('in a line or two, in both languages', () => {
    expect(all.filter((x) => x.length > LONG.en)).toEqual([]);
    expect(all.map((x) => DE[x]).filter((x) => !x || x.length > LONG.de)).toEqual([]);
  });
  it('without a number', () => {
    const digit = (x: string) => /\d/.test(x.replace(/\{\d+\}/g, ''));
    expect(all.filter((x) => digit(x) || digit(DE[x]))).toEqual([]);
  });
});
