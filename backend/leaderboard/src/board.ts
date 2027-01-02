// The leaderboard's rules, apart from Cloudflare: what a score may look like, and the four requests. `Db` is the small
// slice of D1 this needs, so the same code runs against a fake in the unit tests.
import { badName, neutralName } from '../../../src/survival/badNames';

export type Entry = { player: string; name: string; score: number; level: number; days: number; shards: number; won: boolean; close: number; grade: string | null; seed: number; v: number };
/** `id`: the run behind the row, to report its name by. Never the player's own id: that one posts scores. */
export type Row = { id: number; rank: number; name: string; score: number; level: number; days: number; won: boolean; close: number; grade: string | null; you?: boolean };
export type Db = {
  all: <T>(sql: string, ...args: unknown[]) => Promise<T[]>;
  first: <T>(sql: string, ...args: unknown[]) => Promise<T | null>;
  run: (sql: string, ...args: unknown[]) => Promise<void>;
};
/** One score per address every `gap` seconds, at most `perDay` a day; boards show `top` rows; an address can report `reports` names a day;
 *  a player with `strikes` names reported shows none of their names any more, whatever they call themselves next. */
export const LIMITS = { gap: 20, perDay: 300, top: 50, name: 16, body: 2048, reports: 5, strikes: 3 };
/** The most a run can score: generous, but a made-up billion is refused. Mirrors SCORE in src/survival/rpg.ts. */
export const MAX = { score: 60000, level: 60, close: 500 };
/** Days a run lasts, by rules version (`BOARD_V` in mobile/src/game/board.ts): four in version 1, two since. */
export const daysOf = (v: number) => (v === 1 ? 4 : 2);
/** Key shards a run asks for, by rules version: three up to version 2, one since. */
export const shardsOf = (v: number) => (v <= 2 ? 3 : 1);
const GRADES = ['C', 'B', 'A', 'S'];

const int = (x: unknown, lo: number, hi: number): number | null => (typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi ? x : null);
/** Letters, digits, space and a few marks; trimmed, at most 16 characters. Null if nothing is left. */
export function cleanName(x: unknown): string | null {
  if (typeof x !== 'string') return null;
  const s = x.normalize('NFKC').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.name);
  return s.length ? s : null;
}
/** A posted body as an entry, or why not. */
export function parseEntry(b: unknown): Entry | string {
  if (!b || typeof b !== 'object') return 'not an object';
  const o = b as Record<string, unknown>;
  const name = cleanName(o.name);
  if (!name) return 'name';
  if (typeof o.player !== 'string' || !/^[a-z0-9-]{8,40}$/i.test(o.player)) return 'player';
  const v = int(o.v, 1, 9999), last = daysOf(v ?? 1), key = shardsOf(v ?? 1);
  const score = int(o.score, 0, MAX.score), level = int(o.level, 1, MAX.level), days = int(o.days, 0, last), shards = int(o.shards, 0, key);
  const close = int(o.close, 0, MAX.close), seed = int(o.seed, 0, 1e9);
  if (score === null) return 'score';
  if (level === null || days === null || shards === null || close === null || seed === null || v === null) return 'fields';
  const won = o.won === true;
  if (won && (days < last || shards < key)) return 'won';
  // The score can't be more than its parts allow: XP (bounded by level) plus the fixed bonuses.
  const xpCap = 45 * level + 20 * level * (level + 1) + 2000;
  if (score > xpCap + days * 400 + shards * 600 + level * 50 + (won ? 3000 : 0)) return 'implausible';
  const grade = typeof o.grade === 'string' && GRADES.includes(o.grade) ? o.grade : null;
  return { player: o.player, name, score, level, days, shards, won, close, grade, seed, v };
}
export const utcDay = (now: number) => new Date(now * 1000).toISOString().slice(0, 10);

type Raw = { id: number; hidden: number; name: string; score: number; level: number; days: number; won: number; close: number; grade: string | null; player: string };
const rows = (xs: Raw[], player?: string): Row[] => xs.map((x, i) => ({ id: x.id, rank: i + 1, name: x.hidden || badName(x.name) ? neutralName(x.id) : x.name, score: x.score, level: x.level, days: x.days, won: !!x.won, close: x.close, grade: x.grade, ...(player && x.player === player ? { you: true } : {}) }));

const DAY = 86400;
/** The runs a board counts. The daily one takes the last 24 hours, never a date: a UTC date ends at 8 in the morning in Perth
 *  and took runs with it that were minutes old. `day` only keeps the query on its index. */
const counted = (v: number, board: 'all' | 'day', now: number): { where: string; args: unknown[] } =>
  board === 'day' ? { where: 'v = ? AND day >= ? AND at > ?', args: [v, utcDay(now - DAY), now - DAY] } : { where: 'v = ?', args: [v] };

/** The top of a board: every player's best run only. */
export async function top(db: Db, v: number, board: 'all' | 'day', now: number, player?: string): Promise<Row[]> {
  const { where, args } = counted(v, board, now);
  const xs = await db.all<Raw>(
  // Exactly one MAX or MIN in here: only then does SQLite take the other columns, the name among them, from the best run's own row.
    `SELECT id, name, MAX(score) AS score, level, days, won, close, grade, player, (EXISTS (SELECT 1 FROM hidden h WHERE h.player = scores.player AND h.name = scores.name) OR (SELECT COUNT(*) FROM hidden h WHERE h.player = scores.player) >= ${LIMITS.strikes}) AS hidden FROM scores WHERE ${where} GROUP BY player ORDER BY score DESC, id ASC LIMIT ${LIMITS.top}`, ...args);
  return rows(xs, player);
}
/** Where a score stands on a board (1 = best), counting each other player once. */
export async function rankOf(db: Db, v: number, board: 'all' | 'day', score: number, now: number, player: string): Promise<number> {
  const { where, args } = counted(v, board, now);
  const r = await db.first<{ n: number }>(`SELECT COUNT(*) AS n FROM (SELECT player FROM scores WHERE ${where} AND player != ? GROUP BY player HAVING MAX(score) > ?)`, ...args, player, score);
  return (r?.n ?? 0) + 1;
}
export type Posted = { ok: true; rank: { day: number; all: number }; best: number } | { ok: false; error: string; status: number };
/** Store a finished run. `ip` is already a salted hash. */
export async function submit(db: Db, body: unknown, ip: string, now: number): Promise<Posted> {
  const e = parseEntry(body);
  if (typeof e === 'string') return { ok: false, error: `bad ${e}`, status: 400 };
  const last = await db.first<{ at: number; n: number }>('SELECT MAX(at) AS at, COUNT(*) AS n FROM scores WHERE ip = ? AND at > ?', ip, now - DAY);
  if (last && last.at && now - last.at < LIMITS.gap) return { ok: false, error: 'slow down', status: 429 };
  if (last && last.n >= LIMITS.perDay) return { ok: false, error: 'daily limit', status: 429 };
  await db.run('INSERT INTO scores (player, name, score, level, days, shards, won, close, grade, seed, v, day, at, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    e.player, e.name, e.score, e.level, e.days, e.shards, e.won ? 1 : 0, e.close, e.grade, e.seed, e.v, utcDay(now), now, ip);
  const best = await db.first<{ s: number }>('SELECT MAX(score) AS s FROM scores WHERE player = ? AND v = ?', e.player, e.v);
  return { ok: true, rank: { day: await rankOf(db, e.v, 'day', e.score, now, e.player), all: await rankOf(db, e.v, 'all', best?.s ?? e.score, now, e.player) }, best: best?.s ?? e.score };
}
export type Reported = { ok: true; name: string } | { ok: false; error: string; status: number };
/** Somebody reports the name on a row: it is gone for everybody at once, the score stays. One report is enough, since all a
 *  false one costs is a name. */
export async function report(db: Db, body: unknown, ip: string, now: number): Promise<Reported> {
  const id = int((body as { id?: unknown } | null)?.id, 1, Number.MAX_SAFE_INTEGER);
  if (id === null) return { ok: false, error: 'bad id', status: 400 };
  const n = await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM hidden WHERE ip = ? AND at > ?', ip, now - DAY);
  if ((n?.n ?? 0) >= LIMITS.reports) return { ok: false, error: 'daily limit', status: 429 };
  const x = await db.first<{ player: string; name: string }>('SELECT player, name FROM scores WHERE id = ?', id);
  if (!x) return { ok: false, error: 'not found', status: 404 };
  await db.run('INSERT OR IGNORE INTO hidden (player, name, ip, at) VALUES (?, ?, ?, ?)', x.player, x.name, ip, now);
  return { ok: true, name: neutralName(id) };
}
