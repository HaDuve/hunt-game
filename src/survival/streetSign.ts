// What a hunter thinks of you in the street test (street.ts), as one sign over their head: a check with its ring filling,
// an opening with its ring running out, or the icon of what gave you away. Colour and icon both say which.
import { SIGN } from './brand';
import type { Hunter } from './sim';
import { drawGlyph } from './icons';
import { NOIR } from './neon';
import { SLIP_ICON, STREET } from './street';

export type StreetSign = { kind: 'check' | 'opening' | 'slip'; icon: string; col: string; /** How full the ring is, or null for none. */ k: number | null };
/** The sign over hunter `h` at time `t`, or null: then the usual signs show (looking for you, chasing). */
export function streetSign(h: Hunter, t: number): StreetSign | null {
  if (h.check) return { kind: 'check', icon: 'eye', col: h.check.slip ? SIGN.danger : SIGN.amber, k: Math.min(1, (t - h.check.since) / STREET.check) };
  if (h.openUntil !== undefined && t < h.openUntil && h.mode !== 'chase') return { kind: 'opening', icon: 'hide', col: SIGN.mint, k: (h.openUntil - t) / STREET.opening };
  if (h.slip && t < h.slip.until) return { kind: 'slip', icon: SLIP_ICON[h.slip.k], col: SIGN.danger, k: null };
  return null;
}
/** Draw it with its middle at (x, y); `s` is the world's scale. */
export function drawStreetSign(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, sign: StreetSign, now: number, calm: boolean) {
  const R = 11 * s, cy = y - (calm ? 0 : Math.sin(now / 380) * 0.8 * s);
  ctx.save();
  ctx.fillStyle = NOIR.housing;
  ctx.beginPath(); ctx.arc(x, cy, R + 2.4 * s, 0, 7); ctx.fill();
  if (sign.k === null) { ctx.fillStyle = sign.col; ctx.beginPath(); ctx.arc(x, cy, R, 0, 7); ctx.fill(); } else {
    ctx.lineWidth = 3.6 * s; ctx.lineCap = 'round';
    ctx.globalAlpha *= 0.28; ctx.strokeStyle = sign.col; ctx.beginPath(); ctx.arc(x, cy, R - 1.6 * s, 0, 7); ctx.stroke(); ctx.globalAlpha /= 0.28;
    ctx.beginPath(); ctx.arc(x, cy, R - 1.6 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, sign.k)); ctx.stroke();
  }
  drawGlyph(ctx, sign.icon, x, cy, (sign.k === null ? 14.5 : 12) * s, sign.k === null ? '#fff4e2' : sign.col, 2.4);
  ctx.restore();
}
