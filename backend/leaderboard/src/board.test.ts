import { describe, expect, it } from 'vitest';
import { cleanName, parseEntry, submit, top, utcDay, LIMITS, type Db } from './board';

type R = Record<string, unknown>;
/** A tiny stand-in for D1 that understands exactly the statements board.ts sends. */
function fake(): Db & { rows: R[] } {
  const rows: R[] = [];
  const best = (xs: R[]) => { const m = new Map<string, R>(); for (const x of xs) { const b = m.get(x.player as string); if (!b || (x.score as number) > (b.score as number)) m.set(x.player as string, x); } return [...m.values()]; };
  /** The daily board's statements carry the version, the first date and the first second; the all-time ones the version. */
  const onBoard = (sql: string, a: unknown[]) => (x: R) => x.v === a[0] && (!sql.includes('day >= ? AND at > ?') || ((x.day as string) >= (a[1] as string) && (x.at as number) > (a[2] as number)));
  return {
    rows,
    async all(sql, ...a) { return best(rows.filter(onBoard(sql, a))).sort((x, y) => (y.score as number) - (x.score as number)).slice(0, LIMITS.top) as never; },
    async first(sql, ...a) {
      if (sql.includes('FROM scores WHERE ip')) { const xs = rows.filter((x) => x.ip === a[0] && (x.at as number) > (a[1] as number)); return { at: Math.max(0, ...xs.map((x) => x.at as number)), n: xs.length } as never; }
      if (sql.includes('MAX(score) AS s')) return { s: Math.max(0, ...rows.filter((x) => x.player === a[0] && x.v === a[1]).map((x) => x.score as number)) } as never;
      const [player, score] = a.slice(-2) as [string, number], on = onBoard(sql, a);
      return { n: best(rows.filter((x) => on(x) && x.player !== player)).filter((x) => (x.score as number) > score).length } as never;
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
  it('takes a win with one shard since version 3, with three before', () => {
    const won = (shards: number, v: number) => parseEntry(run({ won: true, days: v === 1 ? 4 : 2, shards, v }));
    expect([won(1, 3), won(3, 2), won(3, 1)].map((x) => typeof x)).toEqual(['object', 'object', 'object']);
    expect([won(0, 3), won(3, 3), won(1, 2)]).toEqual(['won', 'fields', 'won']);
  });
  it('takes a win after two days, and after four on the boards from before', () => {
    const won = (days: number, v: number) => parseEntry(run({ won: true, days, shards: 3, v }));
    expect([won(2, 2), won(4, 1)].map((x) => typeof x)).toEqual(['object', 'object']);
    expect([won(1, 2), won(4, 2), won(2, 1)]).toEqual(['won', 'fields', 'won']);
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
  it('the daily board holds the last 24 hours, whatever the date (a run at 07:59 in Perth was gone at 08:00)', async () => {
    const db = fake(), end = Date.UTC(2026, 11, 28) / 1000 - 60;
    await submit(db, run({ score: 325 }), 'a', end);
    expect(utcDay(end + 120)).not.toBe(utcDay(end));
    for (const later of [120, 86400 - 1]) expect((await top(db, 1, 'day', end + later)).map((r) => r.score)).toEqual([325]);
    expect(await submit(db, run({ player: 'device-0002', score: 100 }), 'b', end + 120)).toMatchObject({ rank: { day: 2, all: 2 } });
    expect((await top(db, 1, 'day', end + 86400)).map((r) => r.score)).toEqual([100]);
  });
  it('versions never mix', async () => {
    const db = fake();
    await submit(db, run(), 'a', T0);
    expect(await top(db, 1, 'all', T0 + 86400 * 2)).toHaveLength(1);
    expect(await top(db, 2, 'all', T0)).toEqual([]);
    expect(utcDay(T0)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
