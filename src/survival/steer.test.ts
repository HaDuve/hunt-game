// The geometry behind direct movement (steer.ts): keeping to a pushed line on the 8-way grid, and the way round.
import { describe, expect, it } from 'vitest';
import { type Open, lineAhead, lineStep, wayRound } from './steer';
import type { Pos } from './world';

/** A street from a picture: `#` is a wall, `@` you; no squeezing between two corners. */
const map = (rows: string[]) => {
  const at = { x: 0, y: 0 };
  rows.forEach((r, y) => { const x = r.indexOf('@'); if (x >= 0) { at.x = x; at.y = y; } });
  const free = (x: number, y: number) => rows[y] !== undefined && rows[y][x] !== undefined && rows[y][x] !== '#';
  const open: Open = (a, b) => free(b.x, b.y) && free(a.x, b.y) && free(b.x, a.y);
  return { at, open };
};
/** Follows the way round until past column `past`, or for `n` steps. */
const follow = (at: Pos, u: Pos, open: Open, past: number, n = 40) => {
  let p = at, side = 0; const went = [p];
  for (let i = 0; i < n && p.x <= past; i++) {
    const w = wayRound(p, u, open, side);
    if (!w) break;
    p = w.step; side = w.side; went.push(p);
  }
  return went;
};
const right = { x: 1, y: 0 };

describe('steering', () => {
  it('keeps within half a step of any line you push', () => {
    for (let deg = 0; deg < 360; deg += 7) {
      const a = (deg * Math.PI) / 180, u = { x: Math.cos(a), y: Math.sin(a) };
      let off = 0, p = { x: 0, y: 0 };
      for (let i = 0; i < 60; i++) { const k = lineStep(u, off); off = k.off; p = { x: p.x + k.d.x, y: p.y + k.d.y }; expect(Math.abs(off)).toBeLessThanOrEqual(0.51); }
      expect(u.x * p.y - u.y * p.x).toBeCloseTo(off, 6);
      expect(u.x * p.x + u.y * p.y).toBeGreaterThan(50);
    }
  });

  it('sees how much of the line ahead is open', () => {
    const { at, open } = map(['........', '@...#...', '........']);
    expect(lineAhead(at, right, 0, open, 5)).toMatchObject({ free: 3, last: { x: 3, y: 1 }, step: { x: 1, y: 1 } });
  });

  it('goes round what is in the way on the shorter side, without turning back', () => {
    const { at, open } = map([
      '....#.......',
      '....#.......',
      '...@#.......',
      '....#.......',
      '............',
      '............',
    ]);
    const went = follow(at, right, open, 4);
    expect(went.at(-1)!.x).toBe(5);
    expect(went.length).toBeLessThan(7);
    expect(Math.max(...went.map((p) => p.y))).toBeLessThanOrEqual(4);
  });

  it('finds the way out of a corner, and stops only in a real dead end', () => {
    const niche = map(['............', '............', '..####......', '.....#......', '....@#......', '..####......', '............', '............']);
    expect(follow(niche.at, right, niche.open, 6).at(-1)!.x).toBe(7);
    const box = map(['#####', '#...#', '#..@#', '#...#', '#####']);
    expect(wayRound(box.at, right, box.open)).toBeNull();
  });

  it('runs up to a wall that just goes on before it turns along it, so you can reach what stands there', () => {
    const wall = map(Array.from({ length: 41 }, (_, y) => (y === 20 ? '@...#' : '....#')));
    expect(wayRound(wall.at, right, wall.open, 0, 3)).toBeNull();
    expect(wayRound({ x: 3, y: 20 }, { x: 0.8, y: 0.6 }, wall.open)!.step).toEqual({ x: 3, y: 21 });
  });
});
