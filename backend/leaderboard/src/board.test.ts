import { describe, expect, it } from 'vitest';
import { cleanName, parseEntry, submit, top, utcDay, LIMITS, type Db } from './board';

type R = Record<string, unknown>;
/** A tiny stand-in for D1 that understands exactly the statements board.ts sends. */
function fake(): Db & { rows: R[] } {
  const rows: R[] = [];
  const best = (xs: R[]) => { const m = new Map<string, R>(); for (const x of xs) { const b = m.get(x.player as string); if (!b || (x.score as number) > (b.score as number)) m.set(x.player as string, x); } return [...m.values()]; };
  return {
    rows,
    async all(sql, ...a) { const day = sql.includes('day = ?'); return best(rows.filter((x) => x.v === a[0] && (!day || x.day === a[1]))).sort((x, y) => (y.score as number) - (x.score as number)).slice(0, LIMITS.top) as never; },
    async first(sql, ...a) {
      if (sql.includes('FROM scores WHERE ip')) { const xs = rows.filter((x) => x.ip === a[0] && (x.at as number) > (a[1] as number)); return { at: Math.max(0, ...xs.map((x) => x.at as number)), n: xs.length } as never; }
      if (sql.includes('MAX(score) AS s')) return { s: Math.max(0, ...rows.filter((x) => x.player === a[0] && x.v === a[1]).map((x) => x.score as number)) } as never;
      const day = sql.includes('day = ?'), v = a[0], d = day ? a[1] : null, player = day ? a[2] : a[1], score = a[a.length - 1] as number;
      return { n: best(rows.filter((x) => x.v === v && (!day || x.day === d) && x.player !== player)).filter((x) => (x.score as number) > score).length } as never;
    },
    async run(_sql, ...a) { const [player, name, score, level, days, shards, won, close, grade, seed, v, day, at, ip] = a; rows.push({ player, name, score, level, days, shards, won, close, grade, seed, v, day, at, ip }); },
  };
}
const run = (o: R = {}) => ({ player: 'device-0001', name: 'Rook', score: 1200, level: 6, days: 1, shards: 1, won: false, close: 3, grade: 'A', seed: 42, v: 1, ...o });
const T0 = 1_800_000_000;

describe('leaderboard rules', () => {
  it('cleans names and refuses empty ones', () => {
    expect(cleanName('  <b>Rook</b>  ')).toBe('bRookb');
    expect(cleanName('🙂')).toBeNull();
    expect(cleanName('x'.repeat(40))).toHaveLength(LIMITS.name);
  });
  it('refuses malformed and implausible runs', () => {
    expect(parseEntry(run({ score: -1 }))).toBe('score');
    expect(parseEntry(run({ score: 59000 }))).toBe('implausible');
    expect(parseEntry(run({ won: true }))).toBe('won');
    expect(parseEntry(run({ player: 'x' }))).toBe('player');
    expect(typeof parseEntry(run())).toBe('object');
  });
  it('stores a run and ranks it, each player once per board', async () => {
    const db = fake();
    expect(await submit(db, run({ score: 900 }), 'a', T0)).toMatchObject({ ok: true, rank: { day: 1, all: 1 } });
    expect(await submit(db, run({ player: 'device-0002', name: 'Vex', score: 1500 }), 'b', T0 + 1)).toMatchObject({ ok: true, rank: { day: 1, all: 1 } });
    const again = await submit(db, run({ score: 1000 }), 'a', T0 + 60);
    expect(again).toMatchObject({ ok: true, rank: { day: 2, all: 2 }, best: 1000 });
    const rows = await top(db, 1, 'day', T0 + 61, 'device-0001');
    expect(rows.map((r) => [r.rank, r.name, r.score])).toEqual([[1, 'Vex', 1500], [2, 'Rook', 1000]]);
    expect(rows[1].you).toBe(true);
  });
  it('slows floods from one address', async () => {
    const db = fake();
    await submit(db, run(), 'a', T0);
    expect(await submit(db, run(), 'a', T0 + 5)).toMatchObject({ ok: false, status: 429 });
    expect(await submit(db, run(), 'a', T0 + LIMITS.gap)).toMatchObject({ ok: true });
  });
  it('the daily board forgets yesterday, and versions never mix', async () => {
    const db = fake();
    await submit(db, run(), 'a', T0);
    expect(await top(db, 1, 'day', T0 + 86400 * 2)).toEqual([]);
    expect(await top(db, 1, 'all', T0 + 86400 * 2)).toHaveLength(1);
    expect(await top(db, 2, 'all', T0)).toEqual([]);
    expect(utcDay(T0)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
