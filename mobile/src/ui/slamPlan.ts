// The headline's decisions, pure (no React, no theme) so they unit-test on their own (#51): a meaning picks the colour.

export type Meaning = 'good' | 'danger' | 'info' | 'neutral';
export const MEANINGS: readonly Meaning[] = ['good', 'danger', 'info', 'neutral'];

/** Beat kind (or other big-moment kind) → meaning. Unknown kinds read as neutral. */
const KIND_MEANING: Record<string, Meaning> = {
  clue: 'info', rival: 'info',
  wanted: 'danger', speedhunt: 'danger', caughtby: 'danger', spotted: 'danger', caught: 'danger',
  win: 'good', door: 'good', lost: 'good', escaped: 'good', finale: 'good', implant: 'good',
  day: 'neutral', collapse: 'neutral', collapsed: 'neutral', late: 'neutral',
};
export const beatMeaning = (kind: string): Meaning => KIND_MEANING[kind] ?? 'neutral';

/** One-line headlines you have to read twice as much of: their second line stands under the title. */
export const twoLines = (kind: string) => kind === 'lost' || kind === 'speedhunt';

/** The theme token each meaning is drawn in (resolved to a colour in Slam.tsx, so no hex lives here). */
export const MEANING_TOKEN = { good: 'mint', danger: 'danger', info: 'cyan', neutral: 'ink' } as const;
