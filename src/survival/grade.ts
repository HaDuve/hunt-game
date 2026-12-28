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
export const DAY_LIGHT = { overcast: 0.3, skyScale: 0.86, personShadow: 0.65 } as const;

/** How warm a grade end is: red gain minus blue gain, plus the white-balance temperature. Lower = cooler. */
export const warmth = (g: { temperature: number; gain: readonly number[] }) => g.gain[0] - g.gain[2] + 4 * g.temperature;

/** Dusk grade (decision 161): golden at the start of the evening, violet by 20:30, over before the night grade takes it. */
export const DUSK = { from: 17, to: 21.5, goldFull: 18.5, violetFrom: 19, violetFull: 20.5, fadeFrom: 20.5 } as const;
const GOLD = { temperature: 0.05, tint: -0.004, lift: [0.012, 0.004, -0.01], gain: [0.05, 0, -0.06] } as const;
const VIOLET = { temperature: -0.012, tint: 0.03, lift: [0.02, -0.004, 0.04], gain: [0.03, -0.04, 0.07] } as const;
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Added to the day/night grade at game `hour` (0..24): white balance, tint, shadow lift and gain, all 0 outside the evening. */
export type DuskGrade = { temperature: number; tint: number; lift: [number, number, number]; gain: [number, number, number] };
/** `out` (optional) is written into and returned, so a per-frame caller allocates nothing. */
export function duskGrade(hour: number, out: DuskGrade = { temperature: 0, tint: 0, lift: [0, 0, 0], gain: [0, 0, 0] }): DuskGrade {
  const w = hour < 12 ? 0 : sstep(DUSK.from, DUSK.goldFull, hour) * (1 - sstep(DUSK.fadeFrom, DUSK.to, hour));
  const v = sstep(DUSK.violetFrom, DUSK.violetFull, hour);
  const mix = (a: number, b: number) => w * (a + (b - a) * v) + 0;
  out.temperature = mix(GOLD.temperature, VIOLET.temperature); out.tint = mix(GOLD.tint, VIOLET.tint);
  for (let i = 0; i < 3; i++) { out.lift[i] = mix(GOLD.lift[i], VIOLET.lift[i]); out.gain[i] = mix(GOLD.gain[i], VIOLET.gain[i]); }
  return out;
}
