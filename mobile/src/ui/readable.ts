// A district's neon is made for signs and map edges, not for small words: Harbor's blue on a dark card can't be read.
// Words in a district colour go through here (overlay audit, 9).
import { contrast, type RGB } from '../../../src/survival/ladder';
import { DP, mix } from './theme';

const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as unknown as RGB;
export const contrastOf = (a: string, b: string) => contrast(rgb(a), rgb(b));
/** WCAG AA for small text. */
export const AA = 4.5;
/** `colour`, lightened just enough to be read on `bg` (both #rrggbb); most colours come back as they are. */
export function readable(colour: string, bg: string = DP.plumMid): string {
  for (let k = 0; k < 1; k += 0.08) { const c = mix(colour, DP.cream, k); if (contrastOf(c, bg) >= AA) return c; }
  return DP.cream;
}
/** How far apart two colours look, 0 to 441 (plain RGB distance). */
export const hueGap = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => (v - rgb(b)[i]) * 255));
