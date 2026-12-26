// The city map's colours (#54, neon noir): a dark map where each district is a neon outline in its own colour
// (`CITY[id].color`, from src/survival/neon.ts) and the metro is cream (cyan belongs to the shards). Every colour the map draws is one of these:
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
  /** Metro line and stations: cream. */
  metro: T.ink, metroCasing: T.void, metroSign: T.ink,
  /** Roads between districts, with the lane dashes in amber. */
  road: T.sheet, roadLane: T.amber, kerb: T.void,
  /** You are here; barriers' no-crossing mark (a muted token: danger red stays for danger); barrier bodies. */
  here: T.mint, barrier: T.ink2, barrierBody: T.line, barrierLine: T.muted,
  /** Dollhouse only: tree tops, market stalls, lit windows, a fountain's rim, a street sign and its lettering. */
  leafDark: T.mint, leafLight: T.mint, stall: T.sheet, window: T.amber, rim: T.cyan, sign: T.ink, signInk: T.void,
} as const;
/** Dollhouse: a board-game map in the city's own daylight materials; "you are here" keeps its neon. */
const BOARD: { [K in keyof typeof INK]: string } = {
  ground: mix(DP.plum, DP.ink, 0.25), block: DP.plum, street: DP.paver, roof: DP.plumMid, shadow: DP.ink, detail: DP.paint,
  park: DP.leaf, water: DP.tealLight, fountain: mix(DP.tealLight, DP.cream, 0.5), metro: DP.cream, metroCasing: DP.ink, metroSign: T.ink,
  road: DP.asphalt, roadLane: DP.paint, kerb: DP.kerb, here: T.mint, barrier: DP.cream, barrierBody: DP.ink, barrierLine: DP.steelLight,
  leafDark: DP.leafDark, leafLight: DP.leafLight, stall: DP.creamShade, window: DP.room, rim: DP.cream, sign: DP.cream, signInk: DP.ink,
};
export const MAP_INK: { readonly [K in keyof typeof INK]: string } = DOLL ? BOARD : INK;
/** Dollhouse: a district's own colour as painted plaster (tile edge, two roof tones, walls). */
export const districtPaint = (c: string) => {
  const plaster = mix(c, DP.creamShade, 0.28);
  return { edge: c, side: mix(c, DP.ink, 0.45), roofA: mix(plaster, DP.plum, 0.24), roofB: mix(plaster, DP.plum, 0.42), wall: mix(c, DP.cream, 0.62) };
};
/** Dollhouse: a street sign tinted by what it marks (you are here, a drop zone). */
export const signTint = (tone?: string): string => (tone ? mix(tone, DP.cream, 0.25) : DP.cream);

/** Every colour the map can draw, from a pure function of the district kinds. */
export const mapColours = (): string[] => [...Object.values(MAP_INK), ...KINDS.map((k) => k.color)];
