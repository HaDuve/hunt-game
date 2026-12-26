// The new-day card (QA round 4: "a more clear reminder of his goals whenever a new day starts"): day x/x and what the day is
// for. Pure, so it unit-tests without the controller.
import { SURVIVE_DAYS } from '../../../src/survival/sim';
import { t, localize } from '../../../src/survival/i18n';

/** The card comes in two steps (real ms), one at a time in the same slot, so it never reaches down over the runner: the
 *  headline (day x/x), then the day's goals. */
export const DAY_HEAD_MS = 1800, DAY_GOALS_MS = 3400;
/** How long the whole card stays up. Other big moments wait behind it. */
export const DAY_CARD_MS = DAY_HEAD_MS + DAY_GOALS_MS;

export type DayCard = { id: number; at: number; day: number; kicker: string; title: string; goals: string[]; pips?: { n: number; of: number } };

/** The goal for each day of the run (owner's list); past the last one, the backdoor. */
export const DAY_GOALS: readonly (readonly string[])[] = localize([
  ['Get new clothes', 'Keep away from hunters', 'Survive'],
  ['Get water, food and sleep', 'Survive'],
  ['Get contacts', 'Find shards', 'Survive'],
  ['One last day to survive'],
]);
export const LAST_GOALS: readonly string[] = localize(['Find the backdoor and get out']);

export const dayGoals = (day: number): readonly string[] => DAY_GOALS[day - 1] ?? LAST_GOALS;

/** What the card says on `day` (1-based). Days 1 to SURVIVE_DAYS count up as x/x; after that it is the way out. */
export function dayCardText(day: number): Omit<DayCard, 'id' | 'at'> {
  const goals = [...dayGoals(day)];
  if (day > SURVIVE_DAYS) return { day, kicker: t('Survived {0} days', SURVIVE_DAYS), title: t('DAY {0}', day), goals };
  return { day, kicker: day === 1 ? t('The hunt is on') : t('Survived day {0}', day - 1), title: t('DAY {0}/{1}', day, SURVIVE_DAYS), goals, pips: { n: day - 1, of: SURVIVE_DAYS } };
}
