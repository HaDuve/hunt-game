// A district as a flat skyline: its own houses, seen from the south. For the curtain while it is being built (WorldWait.tsx).
import { CITY } from '../../../src/survival/city';
import { storiesAt } from '../../../src/survival/heights';
import { hash } from '../../../src/survival/props';

/** Width and height of the drawing, in its own units. */
export const SKYLINE = { w: 400, h: 150 } as const;
export type Skyline = { /** The houses as one shape. */ d: string; /** Lit windows. */ lit: [number, number][] };
const made = new Map<string, Skyline>();
/** Pure: the same district always has the same one. */
export function skyline(id: number): Skyline {
  const d = CITY[id], k = `${d.key}|${Object.keys(d.gates).join('')}|${d.hq ? 'hq' : ''}`, have = made.get(k);
  if (have) return have;
  const { rows, CW, CH } = d.grid, step = SKYLINE.w / CW, tall = Array.from({ length: CW }, (_, x) => { let h = 0; for (let y = 0; y < CH; y++) if (rows[y][x] === '#') h = Math.max(h, storiesAt(d, x, y) - Math.abs(y - (x * 5) % CH) * 0.25); return Math.max(0, h); });
  const top = Math.max(1, ...tall), lit: [number, number][] = [];
  let p = `M0 ${SKYLINE.h}`;
  tall.forEach((h, x) => {
    // A street between two blocks is a gap, one roof in five has a tank or a mast on it.
    const y = Math.round(SKYLINE.h * (1 - (h ? 0.3 + 0.62 * (h / top) : 0.16))), x0 = x * step, r = hash(x, id, 71);
    p += `L${x0.toFixed(1)} ${y}`;
    if (h && r < 0.2) p += `h${(step * 0.3).toFixed(1)}v-8h${(step * 0.4).toFixed(1)}v8`;
    else if (h && r > 0.86) p += `h${(step * 0.45).toFixed(1)}v-15h1.6v15`;
    p += `L${(x0 + step).toFixed(1)} ${y}`;
    for (let n = 0; h && y + 14 + n * 13 < SKYLINE.h - 8; n++) if (hash(x, n, 72 + id) < 0.16) lit.push([+(x0 + step * 0.35).toFixed(1), y + 12 + n * 13]);
  });
  const out = { d: `${p}L${SKYLINE.w} ${SKYLINE.h}Z`, lit };
  made.set(k, out); return out;
}
