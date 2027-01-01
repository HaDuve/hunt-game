// A run as text and back (menu audit, 1): the whole SimState goes into the save slot, so a run can be left and picked up
// at the same minute, in the same district, with the same dice. Plain JSON would lose three things the rules rely on:
// objects held in two places (`npcs` is `people[d]`), endless times (a parked car's Infinity) and holes in lists.
import { CITY, buildCity } from './city';
import { type Custom, OLD_SHARDS, OLD_SPEED_DAILY } from './custom';
import { islandAt } from './roofs';
import { MOVE_VERBS, type SimState, grid, onRoof, roofs, tick } from './sim';
import { dist } from './world';

/** Raise it when SimState changes in a way old runs can't live with. New optional fields don't need it. */
export const RUN_FORMAT = 1;
/** The start of a saved run: enough for "day 2, 14:05" without reading the rest. */
export type RunHead = { v: number; t: number };
/** What Game knows about a run and the rules don't. */
export type RunExtra = { used: string[]; spotted: boolean; pin: unknown; levels: { level: number; bonus: boolean }[] };
export type SavedRun = { s: SimState; extra: RunExtra };

const ODD: Record<string, number | undefined> = { inf: Infinity, '-inf': -Infinity, nan: NaN, '-0': -0, none: undefined };
const oddName = (v: unknown) => v === Infinity ? 'inf' : v === -Infinity ? '-inf' : Number.isNaN(v) ? 'nan' : Object.is(v, -0) ? '-0' : null;

/** JSON that keeps shared objects shared: one met twice is written once with a `$id`, and `$ref` after that. */
export function pack(root: unknown): string {
  const seen = new Set<object>(), twice = new Map<object, number>();
  const count = (v: unknown) => {
    if (!v || typeof v !== 'object') return;
    if (seen.has(v)) { if (!twice.has(v)) twice.set(v, twice.size); return; }
    seen.add(v);
    for (const x of Array.isArray(v) ? v : Object.values(v)) count(x);
  };
  count(root);
  const done = new Set<object>();
  const out = (v: unknown): unknown => {
    if (!v || typeof v !== 'object') { const odd = oddName(v); return odd ? { $odd: odd } : v; }
    const id = twice.get(v);
    if (id !== undefined) { if (done.has(v)) return { $ref: id }; done.add(v); }
    if (Array.isArray(v)) { const list = Array.from(v, (x) => (x === undefined ? { $odd: 'none' } : out(x))); return id === undefined ? list : { $id: id, $list: list }; }
    const o: Record<string, unknown> = id === undefined ? {} : { $id: id };
    for (const [k, x] of Object.entries(v)) if (x !== undefined) o[k] = out(x);
    return o;
  };
  return JSON.stringify(out(root));
}
export function unpack(text: string): unknown {
  const made: unknown[] = [];
  const back = (v: unknown): unknown => {
    if (!v || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(back);
    const o = v as Record<string, unknown>;
    if ('$odd' in o) return ODD[o.$odd as string];
    if ('$ref' in o) return made[o.$ref as number];
    if ('$list' in o) { const list: unknown[] = []; made[o.$id as number] = list; for (const x of o.$list as unknown[]) list.push(back(x)); return list; }
    const r: Record<string, unknown> = {};
    if ('$id' in o) made[o.$id as number] = r;
    for (const [k, x] of Object.entries(o)) if (k !== '$id') r[k] = back(x);
    return r;
  };
  return back(JSON.parse(text));
}

/** The streets a run was saved on. An update that redraws a district would leave everyone standing in walls. */
function streets(): number {
  let h = 5381;
  for (const c of CITY) for (const row of c.grid.rows) for (let i = 0; i < row.length; i++) h = (Math.imul(h, 33) ^ row.charCodeAt(i)) >>> 0;
  return h;
}

/** An update that changes the roofs must not leave you on one without a way down, or inside something that stands there now. */
function offLostRoof(s: SimState) {
  if (s.travel) return;
  const r = s.runner, R = roofs(s), i = islandAt(R, r.pos);
  // On the way up a ladder or along a cable that hangs elsewhere now: let go before it, or it lands you on such a roof.
  const moved = [...(r.current ? [r.current.action] : []), ...r.queue].some((a) => {
    if (a.kind !== 'spot' || !MOVE_VERBS.has(a.verb)) return false;
    const l = R.ladders[a.dest ?? -1], to = a.verb === 'ride' ? R.cables[a.dest ?? -1]?.to : a.verb === 'climb' ? l?.top : l?.foot;
    return !to || !a.land || dist(to, a.land) > 0;
  });
  if (moved) { r.queue = []; r.current = null; r.path = []; }
  if (!onRoof(s)) return;
  if (i >= 0 && R.down[i]) { if (!R.grid.walkable(r.pos)) r.pos = R.grid.FLOOR.filter((p) => islandAt(R, p) === i).reduce((a, b) => (dist(b, r.pos) < dist(a, r.pos) ? b : a)); return; }
  r.pos = grid(s).nearestWalkable(r.pos); r.z = 0; r.path = []; r.queue = []; r.current = null; r.sleep = null;
}

/** A run goes on by the rules it started with: one saved without its days had four (until Dec 2026), without its shards three (until Jan 2027), and its own number of
 *  speedhunts a day stood under another name (custom.ts). */
function keepRules(s: SimState) {
  s.setup.days ??= 4;
  s.setup.shards ??= OLD_SHARDS;
  const c = s.setup.custom as (Custom & { speedPerDay?: number }) | undefined;
  if (c) c.speedDaily ??= c.speedPerDay ?? OLD_SPEED_DAILY;
}

/** The head on the first line, the run on the second. */
export const writeRun = (r: SavedRun): string => `${JSON.stringify({ v: RUN_FORMAT, t: r.s.t } satisfies RunHead)}\n${pack({ ...r, streets: streets() })}`;
export function readHead(raw: string | null): RunHead | null {
  if (!raw) return null;
  try { const h = JSON.parse(raw.slice(0, raw.indexOf('\n'))) as RunHead; return h.v === RUN_FORMAT && Number.isFinite(h.t) ? h : null; } catch { return null; }
}
/** Lays the run's city out again and gives the run back; null when this version can't play it (it is tried for a moment
 *  on a copy first). */
export function readRun(raw: string | null): SavedRun | null {
  if (!raw || !readHead(raw)) return null;
  try {
    const text = raw.slice(raw.indexOf('\n') + 1), read = () => unpack(text) as SavedRun & { streets: number };
    const r = read();
    if (r.s.result) return null;
    keepRules(r.s);
    buildCity(r.s.setup.keys, r.s.setup.mirror, r.s.setup.layout, r.s.setup.hq);
    if (r.streets !== streets()) return null;
    const copy = read(); keepRules(copy.s);
    offLostRoof(copy.s); offLostRoof(r.s);
    tick(copy.s, 0.25);
    return { s: r.s, extra: r.extra };
  } catch { return null; }
}
