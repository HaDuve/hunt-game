// The city map's colours (#54, neon noir): a dark map where each district is a neon outline in its own colour
// (`CITY[id].color`, from src/survival/neon.ts) and the metro is cyan. Every colour the map draws is one of these:
// a theme token or a district colour, never a literal. Opacity is applied separately by the drawing.
import { KINDS } from '../../../src/survival/city';
import { DOLL, DP, mix, T } from './theme';

/** The fixed colours of the map (everything that is not a district's own colour). */
const INK = {
  /** Behind everything, and the blocks between districts. */
  ground: T.void, block: T.bg,
  /** Streets inside a plan, roofs, shadows. */
  street: T.bg, roof: T.sheet, shadow: T.void,
  /** Lane lines, fences, vans, quiet detail. */
  detail: T.muted,
  /** Parks, fountains and the river. */
  park: T.mint, water: T.cyanDeep, fountain: T.cyan,
  /** Metro line and stations: cyan. */
  metro: T.cyan, metroCasing: T.void, metroSign: T.ink,
  /** Roads between districts, with the lane dashes in amber. */
  road: T.sheet, roadLane: T.amber, kerb: T.void,
  /** You are here; barriers' no-crossing mark (a muted token: danger red stays for danger); barrier bodies. */
  here: T.mint, barrier: T.ink2, barrierBody: T.line, barrierLine: T.muted,
} as const;
/** Dollhouse: a board-game map in the city's own daylight materials; the metro and "you are here" keep their neon. */
const BOARD: { [K in keyof typeof INK]: string } = {
  ground: mix(DP.plum, DP.ink, 0.25), block: DP.plum, street: DP.paver, roof: DP.plumMid, shadow: DP.ink, detail: DP.paint,
  park: DP.leaf, water: DP.tealLight, fountain: mix(DP.tealLight, DP.cream, 0.5), metro: T.cyan, metroCasing: DP.ink, metroSign: T.ink,
  road: DP.asphalt, roadLane: DP.paint, kerb: DP.kerb, here: T.mint, barrier: DP.cream, barrierBody: DP.ink, barrierLine: DP.steelLight,
};
export const MAP_INK: { readonly [K in keyof typeof INK]: string } = DOLL ? BOARD : INK;


/** Every colour the map can draw, from a pure function of the district kinds. */
export const mapColours = (): string[] => [...Object.values(MAP_INK), ...KINDS.map((k) => k.color)];
