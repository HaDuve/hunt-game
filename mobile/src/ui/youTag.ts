// The "You are here" tag on the in-run map: its words, its size, and where it goes so it covers as little as it can.
import { t } from '../../../src/survival/i18n';

type Pt = { x: number; y: number };
export type TagBlock = Pt & { r?: number; w?: number; h?: number };

export const YOU_TAG_H = 17;
export const youTagText = () => t('You are here').toUpperCase();
export const youTagWidth = (text: string) => text.length * 7.2 + 14;

/** The tag's centre for a pin whose tip is at `you`: over the pin's head, else under the spot, else beside the head.
 *  The first place that covers none of `blocks` (the map's other icons) wins, else the one that covers the least.
 *  Always inside the W×H map and clear of the pin itself. */
export function youTagAt(you: Pt, w: number, W: number, H: number, blocks: TagBlock[] = []): Pt {
  const pad = 4, hw = w / 2, hh = YOU_TAG_H / 2;
  const inX = (x: number) => Math.max(hw + pad, Math.min(W - hw - pad, x));
  const spots = [{ x: inX(you.x), y: you.y - 43 }, { x: inX(you.x), y: you.y + 19 }, { x: you.x + 16 + hw, y: you.y - 19 }, { x: you.x - 16 - hw, y: you.y - 19 }]
    .filter((p) => p.x - hw >= 0 && p.x + hw <= W && p.y - hh >= 0 && p.y + hh <= H);
  const covered = (p: Pt) => blocks.reduce((sum, b) => {
    const bw = b.w ?? (b.r ?? 6) * 2, bh = b.h ?? (b.r ?? 6) * 2;
    const ox = Math.min(p.x + hw, b.x + bw / 2) - Math.max(p.x - hw, b.x - bw / 2), oy = Math.min(p.y + hh, b.y + bh / 2) - Math.max(p.y - hh, b.y - bh / 2);
    return sum + (ox > 0 && oy > 0 ? ox * oy : 0);
  }, 0);
  return spots.reduce((best, p) => (covered(p) < covered(best) ? p : best), spots[0]);
}
