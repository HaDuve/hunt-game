// Where the names go in the 📡 overview when several rings stand close: over the ring, else under it, else further out,
// the first place that covers no name already placed. Pure, so it unit-tests without a canvas.
export type RingLabel = { x: number; y: number; /** The ring's radius. */ R: number; /** The label's width. */ w: number };
/** A label's height with some air. */
export const LABEL_H = 17;
/** Each label's centre and baseline, in the order given: whoever comes first gets the best place. */
export function placeLabels(items: RingLabel[], width: number): { x: number; y: number }[] {
  const out: { x: number; y: number; w: number }[] = [];
  for (const q of items) {
    const x = Math.max(q.w / 2 + 4, Math.min(width - q.w / 2 - 4, q.x)), ys: number[] = [];
    for (let k = 0; k < 4; k++) ys.push(q.y - q.R - 9 - k * LABEL_H, q.y + q.R + 19 + k * LABEL_H);
    const free = (y: number) => out.every((o) => Math.abs(o.x - x) >= (o.w + q.w) / 2 + 4 || Math.abs(o.y - y) >= LABEL_H);
    out.push({ x, y: ys.find(free) ?? ys[0], w: q.w });
  }
  return out.map(({ x, y }) => ({ x, y }));
}
