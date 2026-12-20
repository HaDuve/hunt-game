// The browser build greys and darkens the canvas with CSS filters for three moments (decision 88):
// running on empty, being caught, collapsing. Both hosts ease toward the same targets.
export type Filter = { saturate: number; contrast: number; brightness: number; blur: number };
export const NONE: Filter = { saturate: 1, contrast: 1, brightness: 1, blur: 0 };
/** `has3D`: the 3D world has its own colour grade (post3d.ts, which does the catch's cold drain), so the caught CSS/Skia
 *  filter would grey it twice and grey every overlay drawn into the 2D canvas; it stays off then. */
export function filterTarget(f: { starving: boolean; endKind: string; catchPhase?: string }, has3D = false): { to: Filter; secs: number } {
  // The caught grade comes in after the freeze frame (decision 163).
  if (f.endKind === 'caught' && has3D) return { to: NONE, secs: 0.2 };
  if (f.endKind === 'caught') return f.catchPhase === 'freeze' ? { to: NONE, secs: 0.2 } : { to: { saturate: 0.25, contrast: 1.15, brightness: 0.85, blur: 0 }, secs: 0.6 };
  if (f.endKind === 'collapsed') return { to: { saturate: 0, contrast: 1, brightness: 0.25, blur: 1.5 }, secs: 4.2 };
  if (f.starving) return { to: { saturate: 0.35, contrast: 1.05, brightness: 1, blur: 0 }, secs: 1.5 };
  return { to: NONE, secs: 1.5 };
}
export function stepFilter(cur: Filter, to: Filter, secs: number, dtMs: number): Filter {
  const k = Math.min(1, dtMs / 1000 / Math.max(0.05, secs) * 2.2);
  const m = (a: number, b: number) => (Math.abs(b - a) < 0.002 ? b : a + (b - a) * k);
  return { saturate: m(cur.saturate, to.saturate), contrast: m(cur.contrast, to.contrast), brightness: m(cur.brightness, to.brightness), blur: m(cur.blur, to.blur) };
}
export const isNone = (f: Filter) => f.saturate === 1 && f.contrast === 1 && f.brightness === 1 && f.blur === 0;
export const cssFilter = (f: Filter) => (isNone(f) ? 'none' : `saturate(${f.saturate}) contrast(${f.contrast}) brightness(${f.brightness})${f.blur ? ` blur(${f.blur}px)` : ''}`);
/** The same chain as a 4×5 colour matrix (saturate, then contrast, then brightness), for Skia. */
export function colorMatrix(f: Filter): number[] {
  const s = f.saturate, lr = 0.2126, lg = 0.7152, lb = 0.0722;
  const sat = [
    lr + (1 - lr) * s, lg - lg * s, lb - lb * s,
    lr - lr * s, lg + (1 - lg) * s, lb - lb * s,
    lr - lr * s, lg - lg * s, lb + (1 - lb) * s,
  ];
  const c = f.contrast * f.brightness, off = (0.5 - 0.5 * f.contrast) * f.brightness;
  const r = (i: number) => [sat[i * 3] * c, sat[i * 3 + 1] * c, sat[i * 3 + 2] * c, 0, off];
  return [...r(0), ...r(1), ...r(2), 0, 0, 0, 1, 0];
}
