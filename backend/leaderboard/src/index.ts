// Cloudflare Worker: the game's leaderboard over D1.
//   GET  /scores?board=day|all&v=1&player=<id>   the top 50 (each player's best run); day = the last 24 hours
//   POST /scores                                 a finished run; answers with its rank
//   POST /reports                                { id } of a row: its name is hidden for everybody
import { LIMITS, report, submit, top, type Db } from './board';

type D1 = { prepare: (sql: string) => { bind: (...a: unknown[]) => { all: <T>() => Promise<{ results: T[] }>; first: <T>() => Promise<T | null>; run: () => Promise<unknown> } } };
type Env = { DB: D1; IP_SALT?: string; ALLOW_ORIGIN?: string };

const db = (d: D1): Db => ({
  all: async (sql, ...a) => (await d.prepare(sql).bind(...a).all()).results as never,
  first: (sql, ...a) => d.prepare(sql).bind(...a).first(),
  run: async (sql, ...a) => { await d.prepare(sql).bind(...a).run(); },
});
const cors = (env: Env) => ({ 'access-control-allow-origin': env.ALLOW_ORIGIN ?? '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' });
const json = (env: Env, body: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...cors(env), ...extra } });
async function hashIp(ip: string, salt: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${ip}`));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url), now = Math.floor(Date.now() / 1000);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
    const reporting = url.pathname === '/reports';
    if (url.pathname !== '/scores' && !reporting) return json(env, { error: 'not found' }, 404);
    try {
      if (req.method === 'GET' && !reporting) {
        const board = url.searchParams.get('board') === 'all' ? 'all' : 'day', v = Number(url.searchParams.get('v') ?? 1) | 0;
        const player = url.searchParams.get('player') ?? undefined;
        return json(env, { board, rows: await top(db(env.DB), v, board, now, player) }, 200, { 'cache-control': 'public, max-age=15' });
      }
      if (req.method === 'POST') {
        const text = await req.text();
        if (text.length > LIMITS.body) return json(env, { error: 'too large' }, 413);
        let body: unknown;
        try { body = JSON.parse(text); } catch { return json(env, { error: 'bad json' }, 400); }
        const ip = await hashIp(req.headers.get('cf-connecting-ip') ?? 'unknown', env.IP_SALT ?? 'survive');
        const r = await (reporting ? report : submit)(db(env.DB), body, ip, now);
        return r.ok ? json(env, r) : json(env, { error: r.error }, r.status);
      }
      return json(env, { error: 'method' }, 405);
    } catch {
      return json(env, { error: 'server' }, 500);
    }
  },
};
