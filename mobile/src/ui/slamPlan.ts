// The glitch-slam headline's decisions, pure (no React, no theme) so they unit-test on their own (#51).
// One headline style for every big moment: a meaning picks the colour, reduced motion drops the glitch.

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

/** How long the glitch-in lasts. */
export const GLITCH_MS = 200;
export type GlitchStep = { at: number; dx: number; top: boolean };
export type GlitchPlan = { ms: number; steps: GlitchStep[] };

/** The glitch animation, or null when reduced motion is on (the headline just shows). */
export function glitchPlan(reducedMotion: boolean): GlitchPlan | null {
  if (reducedMotion) return null;
  return { ms: GLITCH_MS, steps: [{ at: 0, dx: -6, top: true }, { at: 60, dx: 5, top: false }, { at: 120, dx: -3, top: true }, { at: 170, dx: 2, top: false }] };
}

/** The theme tokens of the two glitch split layers: red only when the headline itself means danger, else magenta over cyan
 *  (cyan headlines get ink in place of the cyan layer so the layers still differ from the text). Pure. */
export function splitTokens(meaning: Meaning): { top: 'danger' | 'magenta'; bottom: 'cyan' | 'ink' } {
  return { top: meaning === 'danger' ? 'danger' : 'magenta', bottom: meaning === 'info' ? 'ink' : 'cyan' };
}
