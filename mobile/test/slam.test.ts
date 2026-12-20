// The glitch-slam headline (#51): meanings, reduced motion, every beat carries a meaning, one headline style left.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GLITCH_MS, MEANINGS, beatMeaning, glitchPlan } from '../src/ui/slam';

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

describe('reduced motion', () => {
  it('has no glitch animation when reduced motion is on, and a ~200 ms one otherwise', () => {
    expect(glitchPlan(true)).toBeNull();
    const p = glitchPlan(false);
    expect(p?.ms).toBe(GLITCH_MS);
    expect(GLITCH_MS).toBe(200);
    expect(p!.steps.length).toBeGreaterThan(0);
    expect(Math.max(...p!.steps.map((s) => s.at))).toBeLessThan(GLITCH_MS);
  });
});

describe('every beat the game raises carries a headline meaning', () => {
  it('each beatCard call site uses a kind with a meaning, and beats store it', async () => {
    const game = read('game/game.ts');
    const kinds = [...game.matchAll(/beatCard\('(\w+)'/g)].map((m) => m[1]);
    expect(new Set(kinds)).toEqual(new Set(['day', 'clue', 'wanted', 'lost', 'rival', 'caughtby', 'win', 'collapse']));
    for (const k of kinds) expect(MEANINGS).toContain(beatMeaning(k));
    expect(game).toMatch(/meaning: beatMeaning\(kind\)/);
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
    expect(read('ui/Covers.tsx')).toMatch(/<Slam text=\{d\.heading\}/);
    expect(read('ui/Campaign.tsx')).toMatch(/<Slam text="THE STORY BREAKS"/);
    expect(read('ui/Slam.tsx')).toMatch(/displayFace\(|fonts\.display/);
  });
});
