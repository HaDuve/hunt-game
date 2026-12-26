// One format for every countdown on the HUD (HUD audit): 8h, then 45m, always rounded down, never with a colon.
import { expect, it } from 'vitest';
import { fmtLeft } from '../src/game/timeLeft';

it('counts down in whole hours, then in minutes, rounded down', () => {
  expect([503, 156, 60, 59.9, 45, 0.4, -3].map(fmtLeft)).toEqual(['8h', '2h', '1h', '59m', '45m', '0m', '0m']);
});
