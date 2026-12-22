// Letters (decision 205): with a controller every thing in reach carries the button that uses it. Ⓐ is always the nearest;
// Ⓑ Ⓧ Ⓨ and, with the left trigger held, four more go to the rest. A letter stays on its thing for as long as it is in
// reach, so a button never changes under your thumb while you walk past other things.

/** How many things carry a letter at once: two pages of four. */
export const LETTER_MAX = 8;

/** Gives the things in reach (`keys`, nearest first) their places, keeping last time's (`prev`). Place 0 is the nearest; a
 *  thing on the second page moves up only into a place that fell free on the first. */
export function assignLetters(prev: readonly (string | null)[], keys: readonly string[]): (string | null)[] {
  const out: (string | null)[] = Array(LETTER_MAX).fill(null);
  if (!keys.length) return out;
  out[0] = keys[0];
  const rest = keys.slice(1, LETTER_MAX);
  const left = rest.filter((k) => {
    const i = prev.indexOf(k);
    if (i < 1 || i >= 4) return true;
    out[i] = k; return false;
  });
  // Those already on the second page come before newcomers when a first-page place is free.
  const free = (from: number, to: number) => { for (let i = from; i < to; i++) if (out[i] === null) return i; return -1; };
  const late: string[] = [];
  for (const k of [...left.filter((x) => prev.indexOf(x) >= 4), ...left.filter((x) => prev.indexOf(x) < 4)]) {
    const i = free(1, 4);
    if (i > 0) out[i] = k; else late.push(k);
  }
  for (const k of late) { const i = prev.indexOf(k); if (i >= 4 && out[i] === null) out[i] = k; }
  for (const k of late) if (!out.includes(k)) out[free(4, LETTER_MAX)] = k;
  return out;
}
