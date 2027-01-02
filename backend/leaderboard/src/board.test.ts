import { describe, expect, it } from 'vitest';
import { cleanName, parseEntry, report, submit, top, utcDay, LIMITS, type Db } from './board';

type R = Record<string, unknown>;
/** A tiny stand-in for D1 that understands exactly the statements board.ts sends. */
function fake(): Db & { rows: R[]; hidden: R[] } {
  const rows: R[] = [], hidden: R[] = [];
  const best = (xs: R[]) => { const m = new Map<string, R>(); for (const x of xs) { const b = m.get(x.player as string); if (!b || (x.score as number) > (b.score as number)) m.set(x.player as string, x); } return [...m.values()]; };
  /** The daily board's statements carry the version, the first date and the first second; the all-time ones the version. */
  const onBoard = (sql: string, a: unknown[]) => (x: R) => x.v === a[0] && (!sql.includes('day >= ? AND at > ?') || ((x.day as string) >= (a[1] as string) && (x.at as number) > (a[2] as number)));
  const off = (x: R) => { const mine = hidden.filter((h) => h.player === x.player); return mine.length >= LIMITS.strikes || mine.some((h) => h.name === x.name) ? 1 : 0; };
  return {
    rows, hidden,
    async all(sql, ...a) { return best(rows.filter(onBoard(sql, a))).sort((x, y) => (y.score as number) - (x.score as number)).slice(0, LIMITS.top).map((x) => ({ ...x, hidden: off(x) })) as never; },
    async first(sql, ...a) {
      if (sql.includes('FROM hidden WHERE ip')) return { n: hidden.filter((h) => h.ip === a[0] && (h.at as number) > (a[1] as number)).length } as never;
      if (sql.includes('WHERE id = ?')) return (rows.find((x) => x.id === a[0]) ?? null) as never;
      if (sql.includes('FROM scores WHERE ip')) { const xs = rows.filter((x) => x.ip === a[0] && (x.at as number) > (a[1] as number)); return { at: Math.max(0, ...xs.map((x) => x.at as number)), n: xs.length } as never; }
      if (sql.includes('MAX(score) AS s')) return { s: Math.max(0, ...rows.filter((x) => x.player === a[0] && x.v === a[1]).map((x) => x.score as number)) } as never;
      const [player, score] = a.slice(-2) as [string, number], on = onBoard(sql, a);
      return { n: best(rows.filter((x) => on(x) && x.player !== player)).filter((x) => (x.score as number) > score).length } as never;
    },
    async run(sql, ...a) { if (sql.includes('INTO hidden')) { const [player, name, ip, at] = a; if (!hidden.some((h) => h.player === player && h.name === name)) hidden.push({ player, name, ip, at }); return; } const [player, name, score, level, days, shards, won, close, grade, seed, v, day, at, ip] = a; rows.push({ id: rows.length + 1, player, name, score, level, days, shards, won, close, grade, seed, v, day, at, ip }); },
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
  it('a reported name is gone for everybody, its score stays, and a new name shows again until the third', async () => {
    const db = fake(), name = async () => (await top(db, 1, 'all', T0 + 999)).map((r) => [r.name, r.score]);
    await submit(db, run({ name: 'Mean One', score: 900 }), 'a', T0);
    expect(await report(db, { id: 1 }, 'b', T0)).toEqual({ ok: true, name: 'Hacker 1001' });
    expect(await name()).toEqual([['Hacker 1001', 900]]);
    await submit(db, run({ name: 'Mean Two', score: 1000 }), 'a', T0 + 60);
    expect(await name()).toEqual([['Mean Two', 1000]]);
    await report(db, { id: 2 }, 'b', T0);
    await submit(db, run({ name: 'Mean Three', score: 1100 }), 'a', T0 + 120);
    await report(db, { id: 3 }, 'b', T0);
    await submit(db, run({ name: 'Mean Four', score: 1200 }), 'a', T0 + 180);
    expect(await name()).toEqual([['Hacker 1004', 1200]]);
  });
  it('refuses junk reports, unknown rows and floods of them', async () => {
    const db = fake();
    for (const b of [null, {}, { id: 'x' }, { id: 0 }]) expect(await report(db, b, 'b', T0)).toMatchObject({ status: 400 });
    expect(await report(db, { id: 7 }, 'b', T0)).toMatchObject({ status: 404 });
    for (let i = 0; i <= LIMITS.reports; i++) {
      await submit(db, run({ player: `device-100${i}`, name: `P${i}` }), `ip${i}`, T0);
      expect(await report(db, { id: i + 1 }, 'b', T0)).toMatchObject(i < LIMITS.reports ? { ok: true } : { status: 429 });
    }
  });
  it('a bad word never shows, also on a run from before the filter', async () => {
    const db = fake();
    await submit(db, run({ name: 'F.u.c.k you' }), 'a', T0);
    const [r] = await top(db, 1, 'all', T0 + 1);
    expect(r).toMatchObject({ id: 1, name: 'Hacker 1001' });
    expect('player' in r).toBe(false);
  });
});
