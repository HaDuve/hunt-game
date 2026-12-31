// Shared paint for the 2D renderer and the people painter: palettes and small canvas helpers.
import { SIGN } from './brand';

export const ROLE_COLOR = { worker: '#2f5fa8', cleaner: '#e0a21a', visitor: '#e0607e', local: '#3f9d6a', hacker: '#d42bb8' } as const;
export const SKIN = ['#f1c7a5', '#d9a47c', '#b47a55', '#8a5a3c', '#f5d5bd', '#5e3b26'];
/** Matches HAIR_NAME in meta.ts. */
export const HAIR = ['#2b1d14', '#5a3a22', '#d1a24e', '#111111', '#9a9a9a', '#8a3b1e', '#ece4cf', '#c2452b'];

export const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
};

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export const SHARD: string = SIGN.cyan;
