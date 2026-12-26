// Where an info card goes (hint.tsx), kept apart so it loads without the native modules.
/** How far a card stays from its element and from the edge of the safe area. */
export const EDGE = 8;
/** Where a card of height `h` goes, in design points from the top: above the element when it fits, else below, else (taller than either side)
 *  on the side with more room, pushed back inside the safe area. Pure. */
export function hintTop(h: number, at: { y: number; h: number }, height: number, safe: { top: number; bottom: number }): number {
  const min = safe.top + EDGE, max = Math.max(min, height - safe.bottom - EDGE - h), over = at.y - EDGE - h, under = at.y + at.h + EDGE;
  if (over >= min && over <= max) return over;
  if (under >= min && under <= max) return under;
  return Math.max(min, Math.min(max, at.y - min > height - safe.bottom - under ? over : under));
}
