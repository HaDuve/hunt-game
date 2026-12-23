// The street test has to pay for acting the part (#193): the bot plays 40 seeds in two styles. `npm run street` plays 300.
import { describe, expect, it } from 'vitest';
import { type StreetStyle, playStreet } from './streetBot';

const wins = (style: StreetStyle) => { let n = 0; for (let seed = 1; seed <= 40; seed++) if (playStreet(seed, style).result === 'win') n++; return n; };
describe('acting the part pays', () => {
  it('wins more often than ignoring it, over 40 seeds', () => { expect(wins('act')).toBeGreaterThan(wins('ignore')); }, 120_000);
});
