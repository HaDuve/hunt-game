// The day look (decision 157): cooler and overcast with harder shadows, so a day already reads as neon noir.
// One place for the numbers, shared by post3d.ts (colour grade) and render3d.ts (light), and asserted in dressing.test.ts.

/** The day end (k = 0) of the colour grade, as it was before the neon noir restyle (warm and clear). */
export const PREV_DAY_GRADE = { temperature: 0.012, lift: [0.008, 0.004, 0], gain: [1.012, 1.0, 0.975] } as const;
/** The day end of the colour grade now: a cool white balance, teal lift in the shadows, blue-leaning gain. */
export const DAY_GRADE = { temperature: -0.014, lift: [0, 0.008, 0.02], gain: [0.985, 1.0, 1.035] } as const;

/** Day light before the restyle: base overcast only when it rains; shadow darkness of people's ground shadows. */
export const PREV_DAY_LIGHT = { overcast: 0, skyScale: 1, personShadow: 0.42 } as const;
/** Day light now: a permanent grey overcast baseline (rain adds to it), a dimmer sky fill so the sun's shadows contrast
 *  more (harder shadows), and darker people shadows. */
export const DAY_LIGHT = { overcast: 0.3, skyScale: 0.86, personShadow: 0.5 } as const;

/** How warm a grade end is: red gain minus blue gain, plus the white-balance temperature. Lower = cooler. */
export const warmth = (g: { temperature: number; gain: readonly number[] }) => g.gain[0] - g.gain[2] + 4 * g.temperature;
