// How a hunter's radio call looks (QA round, Dec 2026): not a chat bubble with a radio icon in it, but a transmission. A
// dark card with cut corners and a neon-red edge, signal bars, the speaker's callsign on a tab, mono words, a jagged
// "signal" stem to the speaker, and a crackle as it comes in (none under reduced motion). The world bubble (render.ts)
// and the toast-style flash (mobile Effects.tsx) both read their colours from here.
//
// Style hook: `radioLookFor` is the one place that picks a look for a hunter. The hunter hierarchy can add looks (say
// `rookie`, `elite`, `boss`) to RADIO_LOOKS and pick them there by rank; nothing else needs to change.

import { SIGN } from './brand';

export type RadioLook = {
  /** Card fill, edge (border, bars, stem), the words, the callsign tab and its text. */
  bg: string; edge: string; ink: string; tag: string; tagInk: string;
  /** How many signal bars it has (all lit at full signal). */
  bars: number;
  /** Text weight on the world card. */
  weight: 600 | 700 | 800;
};

export const RADIO_LOOKS: Record<string, RadioLook> = {
  /** Every hunter's call for now (rank-agnostic). */
  default: { bg: '#1a0f14', edge: SIGN.danger, ink: '#ffd9d6', tag: SIGN.danger, tagInk: '#1a0f14', bars: 3, weight: 600 },
  /** The call when they grab you: the same card, louder. */
  catch: { bg: '#1a0b0e', edge: SIGN.danger, ink: '#ffe9e6', tag: SIGN.danger, tagInk: '#1a0f14', bars: 4, weight: 800 },
};
export type RadioLookKey = keyof typeof RADIO_LOOKS;

/** The look for a hunter's call. `h` is unused until the hierarchy lands; it is here so rank can pick a look. */
export function radioLookFor(_h: { name?: string; nemesis?: unknown } | null | undefined, tone?: 'catch'): RadioLook {
  return RADIO_LOOKS[tone === 'catch' ? 'catch' : 'default'];
}

/** A walkie-talkie callsign from the hunter's name and number: "VEX-03". */
export const callsign = (name: string, id: number) => `${name.toUpperCase()}-${String(id + 1).padStart(2, '0')}`;

/** How long a call crackles in (ms). */
export const CRACKLE_MS = 260;
/** The crackle as a call comes in, `age` ms after it started: how opaque it is and how far it jitters sideways (in
 *  units of the bubble's scale). Settled after CRACKLE_MS; reduced motion: always settled. */
export function radioCrackle(age: number, calm = false): { alpha: number; dx: number } {
  if (calm || age >= CRACKLE_MS || age < 0) return { alpha: 1, dx: 0 };
  const step = Math.floor(age / 40);
  const alpha = [0.25, 1, 0.4, 1, 0.65, 1, 0.85][step] ?? 1;
  return { alpha, dx: (step % 2 ? 1 : -1) * 1.6 * (1 - age / CRACKLE_MS) };
}

/** Signal bars lit at time `now` (ms): now and then the top bar drops out, like a weak signal. Still under reduced motion. */
export function signalBars(look: RadioLook, now: number, seed = 0, calm = false): number {
  if (calm) return look.bars;
  return Math.floor(now / 220 + seed * 3) % 6 === 0 ? look.bars - 1 : look.bars;
}
