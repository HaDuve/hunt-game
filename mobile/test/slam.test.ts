// The headline (#51): meanings, every beat carries a meaning, one headline style left.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beatMeaning } from '../src/ui/slamPlan';

const SRC = join(__dirname, '../src');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');

describe('beat kind → meaning', () => {
  it('maps every kind to its meaning', () => {
    expect(beatMeaning('clue')).toBe('info');
    for (const k of ['wanted', 'caughtby', 'spotted']) expect(beatMeaning(k)).toBe('danger');
    for (const k of ['win', 'lost']) expect(beatMeaning(k)).toBe('good');
    expect(beatMeaning('day')).toBe('neutral');
    expect(beatMeaning('something-new')).toBe('neutral');
  });
});

describe('no other headline style remains in the screens', () => {
  const screens = ['ui/Effects.tsx', 'ui/Covers.tsx', 'ui/Campaign.tsx'];
  it('the removed helpers are gone', () => {
    for (const f of screens) {
      const code = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
      expect(code, f).not.toMatch(/BEAT_COLOR|\bstamp\b|textShadowColor: st\.glow/);
      expect(code, f).not.toMatch(/linear-gradient\(180deg, \$\{T\.coral\}/);
    }
    expect(read('ui/anim.ts')).not.toMatch(/export const stamp\b/);
  });
  it('the big moments use Slam', () => {
    expect(read('ui/Effects.tsx')).toMatch(/<Slam[^>]*b\.title/);
    expect(read('ui/Effects.tsx')).toMatch(/Spotted/);
    expect(read('ui/Covers.tsx')).toMatch(/<Slam text=\{heading\}/);
    expect(read('ui/Campaign.tsx')).toMatch(/head = t\('THE CORP FALLS'\);[\s\S]*<Slam text=\{head\}/);
    expect(read('ui/Slam.tsx')).toMatch(/displayFace\(|fonts\.display/);
  });
});
