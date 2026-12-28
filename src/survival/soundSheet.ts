// Made by scripts/sound/build.ts from scripts/sound/sources.ts: change it there. Where each take stands on foley.mp3: seconds after
// the opening click, and how long it is.
export const SHEET = {
  boots: [[0.25, 0.34], [0.69, 0.34], [1.13, 0.34], [1.57, 0.34], [2.01, 0.34], [2.45, 0.34]],
  grass: [[2.89, 0.42], [3.41, 0.42], [3.93, 0.42], [4.45, 0.42], [4.97, 0.42], [5.49, 0.42]],
  shoes: [[6.01, 0.24], [6.35, 0.24], [6.69, 0.24], [7.03, 0.26], [7.39, 0.28], [7.77, 0.24], [8.11, 0.24], [8.45, 0.24], [8.79, 0.26], [9.15, 0.24]],
  tile: [[9.49, 0.3], [9.89, 0.32], [10.31, 0.32], [10.73, 0.32], [11.15, 0.3], [11.55, 0.3], [11.95, 0.32]],
  keys: [[12.37, 0.5], [12.97, 0.42], [13.49, 0.36], [13.95, 0.42], [14.47, 0.36], [14.93, 0.348]],
  lidUp: [[15.378, 0.75]],
  lidDown: [[16.228, 1]],
  radio: [[17.328, 0.24]],
  breathIn: [[17.668, 0.42], [18.188, 0.42], [18.708, 0.44], [19.248, 0.44]],
  breathOut: [[19.788, 0.5], [20.388, 0.5], [20.988, 0.5], [21.588, 0.5]],
  cloth: [[22.188, 0.55]],
} satisfies Record<string, [number, number][]>;
export type Take = keyof typeof SHEET;
/** The loops: how long one round is, and how much of it the file repeats on either side (seconds). */
export const LOOPS = { day: 24, night: 24 } as const;
export type Loop = keyof typeof LOOPS;
export const LOOP_MARGIN = 1;
