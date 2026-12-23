// The new-day card (QA round 4: "a more clear reminder of his goals whenever a new day starts"): day x/x and what the day is
// for. Pure, so it unit-tests without the controller.
import { SURVIVE_DAYS } from '../../../src/survival/sim';
import { CORE } from '../../../src/survival/street';
import { t, localize } from '../../../src/survival/i18n';

/** How long the card stays up (real ms). Other big moments wait behind it. */
export const DAY_CARD_MS = 4600;

export type DayCard = { id: number; at: number; day: number; kicker: string; title: string; goals: string[]; pips?: { n: number; of: number } };

/** The goal for each day of the run (owner's list); past the last one, the backdoor. */
export const DAY_GOALS: readonly (readonly string[])[] = localize([
  ['Get new clothes', 'Keep away from hunters', 'Survive'],
  ['Get water, food and sleep', 'Survive'],
  ['Get contacts', 'Find shards', 'Survive'],
  ['One last day to survive'],
]);
export const LAST_GOALS: readonly string[] = localize(['Find the backdoor and get out']);

/** The same for a game cut to its core (street.ts, `CORE`): three days, a shard each. */
export const CORE_GOALS: readonly (readonly string[])[] = localize([
  ['Act your part when a hunter checks you', 'Get the first shard', 'Find a bed before night'],
  ['Get the second shard', 'Change your look when they know it'],
  ['Get the last shard', 'One last night to survive'],
]);

export const dayGoals = (day: number, core = false): readonly string[] => (core ? CORE_GOALS : DAY_GOALS)[day - 1] ?? LAST_GOALS;

/** What the card says on `day` (1-based) of a run of `days`. They count up as x/x; after that it is the way out. */
export function dayCardText(day: number, core = false): Omit<DayCard, 'id' | 'at'> {
  const goals = [...dayGoals(day, core)], days = core ? CORE.days : SURVIVE_DAYS;
  if (day > days) return { day, kicker: t('Survived {0} days', days), title: t('DAY {0}', day), goals };
  return { day, kicker: day === 1 ? t('The hunt is on') : t('Survived day {0}', day - 1), title: t('DAY {0}/{1}', day, days), goals, pips: { n: day - 1, of: days } };
}
