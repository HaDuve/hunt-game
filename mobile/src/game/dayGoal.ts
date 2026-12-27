// The new-day card (QA round 4: "a more clear reminder of his goals whenever a new day starts"): day x/x and what the day is
// for. Pure, so it unit-tests without the controller.
import { SURVIVE_DAYS, doorWhen, shardsNeeded, type SimState } from '../../../src/survival/sim';
import { CITY } from '../../../src/survival/city';
import { escapePlan } from '../../../src/survival/escapePlan';
import { t } from '../../../src/survival/i18n';

/** The card comes in two steps (real ms), one at a time in the same slot, so it never reaches down over the runner: the
 *  headline (day x/x), then the day's goals. */
export const DAY_HEAD_MS = 1800, DAY_GOALS_MS = 3400;
/** Where the camera centres the runner's feet (screen y) while a card reaches down to `cardB` (0: no card): lower than `want`
 *  if the card would come within DAY_GAP of the head, but never so low that the feet leave the space above the dock. */
export const DAY_GAP = 28, RUNNER_TALL = 0.5;
export const clearOfCard = (want: number, cardB: number, tw: number, bottom: number): number =>
  cardB ? Math.max(want, Math.min(cardB + DAY_GAP + tw * RUNNER_TALL, bottom - tw * 0.1)) : want;
/** What the card covers, measured by the UI (screen points): it is centred, `w` wide, and spans `top` to `bottom`. */
export type CardBox = { w: number; top: number; bottom: number };
/** Where an action pill (its box, on a screen `width` wide) goes while the card is up: its own x when the two don't meet, the
 *  x beside the card on the side it is on when there is room, or null: hidden until the card has gone. */
export function besideCard(pill: { x: number; y: number; w: number; h: number }, card: CardBox | null, width: number, gap: number): number | null {
  if (!card) return pill.x;
  const l = (width - card.w) / 2 - gap, r = (width + card.w) / 2 + gap;
  if (pill.y >= card.bottom + gap || pill.y + pill.h <= card.top - gap || pill.x + pill.w <= l || pill.x >= r) return pill.x;
  const x = pill.x + pill.w / 2 < width / 2 ? l - pill.w : r;
  return x >= gap && x + pill.w <= width - gap ? x : null;
}
/** How long the whole card stays up. Other big moments wait behind it. */
export const DAY_CARD_MS = DAY_HEAD_MS + DAY_GOALS_MS;

/** One thing to do today, and whether this run has done it. */
export type Goal = { text: string; done: boolean; /** Part of the escape plan, which the Today sheet shows on its own. */ plan?: boolean };
export type DayCard = { id: number; at: number; day: number; kicker: string; title: string; goals: string[]; pips?: { n: number; of: number } };

/** Every need at this or more counts as looked after. */
export const NEEDS_MET = 50;
/** The people you can count on this run: whoever came to trust you, and contacts from earlier runs, with their district. */
export const contactsOf = (s: SimState): { name: string; d: number }[] => s.people.flatMap((ps, d) => ps.filter((n) => n.loyal).map((n) => ({ name: n.name, d })));

/** What is still missing for the way out: the shards, then the door itself. */
const missing = (s: SimState): Goal[] => escapePlan(s).steps.filter((x) => !x.extra).map((x) => ({ text: x.text, done: x.done, plan: true }));
/** What to do on `day` of this run, from where the run stands (overlay audit, 1): the first days are about staying alive, then
 *  the way out takes over, with the hours the backdoor still takes. */
export function dayGoals(day: number, s: SimState): Goal[] {
  const out = (text: string): Goal => ({ text, done: false, plan: true });
  if (day > SURVIVE_DAYS) return [...missing(s), out(shardsNeeded(s) > s.runner.clues ? t('Get out through the backdoor') : t('Get out through the backdoor in {0}', CITY[s.exit.d].name))];
  if (day === SURVIVE_DAYS) return [...missing(s), out(t('Stay free: the backdoor {0}', doorWhen(s)))];
  if (day === 1) return [{ text: t('Get new clothes'), done: s.runner.look !== 'hacker' }, { text: t('Keep away from hunters'), done: false }];
  if (day === 2) return [{ text: t('Get water, food and sleep'), done: Object.values(s.runner.needs).every((v) => v >= NEEDS_MET) }, { text: t('Keep away from hunters'), done: false }];
  return [{ text: t('Get contacts'), done: contactsOf(s).length > 0 }, ...missing(s)];
}

/** What the card says on `day` (1-based): only what is still to do. Days 1 to SURVIVE_DAYS count up as x/x; after that it is the way out. */
export function dayCardText(day: number, s: SimState): Omit<DayCard, 'id' | 'at'> {
  const open = dayGoals(day, s).filter((g) => !g.done).map((g) => g.text), goals = open.length ? open : [t('Keep away from hunters')];
  if (day > SURVIVE_DAYS) return { day, kicker: t('Survived {0} days', SURVIVE_DAYS), title: t('DAY {0}', day), goals };
  return { day, kicker: day === 1 ? t('The hunt is on') : t('Survived day {0}', day - 1), title: t('DAY {0}/{1}', day, SURVIVE_DAYS), goals, pips: { n: day - 1, of: SURVIVE_DAYS } };
}
