// The camera's moments in the dollhouse look: the lock on your runner, the opening count, the alarm's spotlight, the departure
// compass and the zoom-out rings. Drawn on the overlay canvas by mobile/src/game/game.ts in place of its thin-line versions, with
// the same timing and words (the caller passes the words in).
import { NEON } from '../neon';
import { PAL } from './look';

type Ctx = CanvasRenderingContext2D;
const INK = PAL.ink;
/** The look's canvas lettering: the round face where the page has it, fat ink outline, a lip underneath. */
const face = (px: number) => `800 ${Math.round(px)}px Fredoka-Bold, Fredoka, ui-rounded, system-ui, -apple-system, sans-serif`;
export function sticker(ctx: Ctx, text: string, x: number, y: number, px: number, fill: string, lip = 0.05) {
  ctx.font = face(px); ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = Math.max(3, px * 0.2);
  ctx.strokeText(text, x, y + px * lip); ctx.strokeText(text, x, y); ctx.fillStyle = fill; ctx.fillText(text, x, y);
}
/** One stroke of clay: ink under it, the colour, a light line along the top. The path is whatever the context holds. */
function clayLine(ctx: Ctx, w: number, col: string) {
  ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = w + 3; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
}

/** Deploying: four fat clay corners close on you, then snap shut and turn red. `e` 0..1 eased, `a` alpha. */
export function lockOn(ctx: Ctx, x: number, y: number, R: number, a: number, locked: boolean, lines: readonly string[], right = Infinity) {
  const col = locked ? NEON.danger : PAL.amber, L = Math.max(9, R * 0.3), r = Math.min(9, L * 0.6);
  ctx.save(); ctx.globalAlpha = a;
  ctx.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(x + sx * R, y + sy * (R - L)); ctx.lineTo(x + sx * R, y + sy * (R - r)); ctx.quadraticCurveTo(x + sx * R, y + sy * R, x + sx * (R - r), y + sy * R); ctx.lineTo(x + sx * (R - L), y + sy * R); }
  clayLine(ctx, 7, col);
  // The reading sits on a little plum tag hung off the top corner.
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = face(11); const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 18, beside = x + R + 10 + w + 8 <= right, tx = beside ? x + R + 10 : Math.min(x + R - w, right - w - 8), ty = beside ? y - R - 3 : y - R - lines.length * 14 - 24;
  ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(tx - 2, ty - 1, w + 4, lines.length * 14 + 13, 10); ctx.fill(); ctx.fillStyle = PAL.plum; ctx.beginPath(); ctx.roundRect(tx, ty, w, lines.length * 14 + 9, 8); ctx.fill();
  lines.forEach((l, i) => { ctx.fillStyle = i ? PAL.creamShade : col; ctx.fillText(l, tx + 9, ty + 12 + i * 14); });
  ctx.restore();
}
/** The opening's 3, 2, 1, GO as fat sticker numbers that land with a squash. `u` 0..1 through the beat. */
export function count(ctx: Ctx, w: number, h: number, label: string, u: number, calm: boolean) {
  const go = label === 'GO', size = Math.min(w, h) * (go ? 0.24 : 0.3), land = Math.min(1, u * 4), sq = calm ? 0 : Math.sin(Math.min(1, u * 3) * Math.PI) * 0.12, cy = h * 0.66;
  ctx.save(); ctx.globalAlpha = Math.min(1, u * 8) * (1 - Math.max(0, (u - 0.72) / 0.28)); ctx.translate(w / 2, cy);
  if (!calm) ctx.scale((1.35 - 0.35 * land) * (1 + sq), (1.35 - 0.35 * land) * (1 - sq));
  // A burst of clay petals behind the number, one ring per beat.
  const n = go ? 12 : 9, R = size * (0.62 + 0.3 * Math.sqrt(u)), c = go ? PAL.mint : PAL.amber;
  if (!calm) for (let i = 0; i < n; i++) { ctx.save(); ctx.rotate((i / n) * Math.PI * 2 + (go ? 0.13 : 0)); ctx.beginPath(); ctx.moveTo(R, 0); ctx.lineTo(R + size * 0.16 * (1 - u), 0); clayLine(ctx, size * 0.055 * (1 - u * 0.6), i % 2 ? c : PAL.cream); ctx.restore(); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; sticker(ctx, label, 0, 0, size, go ? PAL.mint : PAL.cream, 0.07);
  ctx.restore();
}
/** A pool of attention: the rest of the screen dims to plum (or wine, for an alarm) and a dashed clay ring marks the spot. */
export function spotlight(ctx: Ctx, w: number, h: number, x: number, y: number, R: number, k: number, now: number, alarm: boolean) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y - 12, R * 0.62, x, y - 12, R * 1.7), c = alarm ? '74,8,34' : '26,17,40'; g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(1, `rgba(${c},${0.6 * k})`); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = k; ctx.setLineDash(alarm ? [] : [11, 11]); ctx.lineDashOffset = -now / 45; ctx.beginPath(); ctx.ellipse(x, y - 6, R * 0.6, R * 0.34, 0, 0, 7); clayLine(ctx, alarm ? 5 : 4.5, alarm ? NEON.danger : PAL.amber);
  ctx.restore();
}
/** A zoom-out's ring round something that matters, with its label as a sticker. */
export function markRing(ctx: Ctx, x: number, y: number, R: number, pulse: number, a: number, col: string, label: string) {
  ctx.save(); ctx.globalAlpha = a * 0.4 * (1 - pulse); ctx.lineWidth = 4; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, y, R + 5 + pulse * 10, 0, 7); ctx.stroke();
  ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); clayLine(ctx, 4.5, col);
  if (label) { ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; sticker(ctx, label, x, y - R - 9, 12, col); }
  ctx.restore();
}
/** A ring's name, where the caller found room for it. */
export const ringName = (ctx: Ctx, x: number, y: number, label: string, col: string) => sticker(ctx, label, x, y, 12, col);
/** The radar view's names, placed by the caller so no two lie on each other. */
export const NAME_H = 18;
export function nameWidth(ctx: Ctx, label: string) { ctx.font = face(12); return ctx.measureText(label).width + 6; }
/** One of them, centred on (x, y). */
export function nameAt(ctx: Ctx, x: number, y: number, a: number, col: string, label: string) {
  ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; sticker(ctx, label, x, y, 12, col); ctx.restore();
}
/** Leaving the district: a cream clay compass whose fat needle swings round to your heading. */
export function compass(ctx: Ctx, x: number, y: number, R: number, ang: number, a: number, dirs: readonly string[], label: string) {
  const disc = (r: number, c: string, dy = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y + dy, r, 0, 7); ctx.fill(); };
  ctx.save(); ctx.globalAlpha = a; disc(R + 16, INK, 4); disc(R + 14, PAL.woodDark, 2); disc(R + 13, PAL.amber); disc(R + 7, INK); disc(R + 5, PAL.creamShade, 1); disc(R + 4, PAL.cream);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = face(11); ctx.fillStyle = PAL.plumMid; const q = R - 6;
  dirs.forEach((d, i) => ctx.fillText(d, x + [0, q, 0, -q][i], y + [-q, 0, q, 0][i]));
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.lineJoin = 'round';
  for (const [s, c] of [[1, NEON.danger], [-1, PAL.plumLight]] as const) { ctx.beginPath(); ctx.moveTo(s * (R - 12), 0); ctx.lineTo(0, -7); ctx.lineTo(0, 7); ctx.closePath(); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke(); ctx.fillStyle = c; ctx.fill(); }
  ctx.restore(); disc(4.5, INK); disc(3, PAL.amber);
  ctx.textBaseline = 'alphabetic'; sticker(ctx, label, x, y + R + 40, 17, PAL.cream); ctx.restore();
}
