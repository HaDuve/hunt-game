// Two pings close together (owner, Dec 2026): one or two hunters are sent to the small area round and between the two spots. They
// take it that you are there, so they are suspicious: they look at everyone they meet (you, locals, passers-by) and check every
// hiding place: each dumpster, each roof a ladder reaches, each shop and each park.
// Pure geometry, no dice: sim.ts sends the hunters round (`runComb`) and decides what they find.
import type { District } from './city';
import { islandAt, roofsOf, climbTime, ROOF } from './roofs';
import { PING } from './simCore';
import type { PingMark } from './trail';
import { N_ } from './i18n';
import { SCALE, centre, dist, type Cell, type Pos } from './world';

/** `spot`: where a ping hit. */
export type StopKind = 'bin' | 'park' | 'room' | 'roof' | 'spot';
/** One place to check: where the hunter stands for it, on which level, and the cell it is about. `by`: whose it is; `late`: when
 *  they give it up because they can't get there. */
export type Stop = { kind: StopKind; at: Pos; z: 0 | 1; cell: Pos; storeys?: number; by?: number; late?: number; done?: boolean };
/** The search under way in district `d`. `until`: at most till then. `lead`: what the case file says sent them. */
export type Comb = {
  d: number; since: number; until: number; lead: string | null; stops: Stop[];
  /** The two pings, and how far beside the line between them the area reaches (tiles). */
  a: Pos; b: Pos; blur: number;
  /** The hunters sent (ids): whatever else comes up, they come back to it. */
  crew: number[];
  /** Whom they have had a look at: `YOU`, `n` and a local's id, `w` and a passer-by's. */
  seen: string[];
};
/** You, among the people they look at. */
export const YOU = 'you';
/** Is `p` in the area being searched? */
export const inComb = (c: Comb, p: Pos): boolean => offLine(p, c.a, c.b) <= c.blur + SCALE / 2;

/** What sent them, for the case file (casefile.ts LEADS). */
export const COMB_LEAD = N_('two pings close together');
export const COMB = {
  /** Pings this near each other (tiles) mean you are hiding: one house block with its street. */
  near: 4 * SCALE,
  /** How far beside the line between the pings they look at least (tiles): a plain ping's circle. A vaguer one: as far as you can be from it. */
  beside: PING.radius,
  /** Game minutes a look takes. */
  look: { bin: 6, park: 4, room: 6, roof: 4, spot: 4 } satisfies Record<StopKind, number>,
  /** At most this long (game minutes); the next ping ends it sooner. */
  lasts: 240,
  /** People: how near one has to be (tiles) for a hunter to walk up to them, how close they step, how long they look, and how long
   *  they try to catch up with somebody (game minutes). */
  face: { reach: 14, stand: 3, look: 4, chase: 16 },
  /** Found in there: game minutes before that hunter can grab you. */
  startle: 8,
  /** Extra time to get to a stop before it is given up. */
  slack: 20,
};

/** The last two pings, if they lie close together in one district: what the hunters go by. */
export function closePings(trail: readonly PingMark[] | undefined): [PingMark, PingMark] | null {
  const n = trail?.length ?? 0, a = trail?.[n - 2], b = trail?.[n - 1];
  return a && b && a.d === b.d && dist(a.at, b.at) <= COMB.near ? [a, b] : null;
}

/** How far `p` is from the line between `a` and `b`. */
export function offLine(p: Pos, a: Pos, b: Pos): number {
  const x = b.x - a.x, y = b.y - a.y, l = x * x + y * y;
  const k = l ? Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / l)) : 0;
  return dist(p, { x: a.x + x * k, y: a.y + y * k });
}

/** The rooms they walk into. Not the night shelter: nobody goes through its beds, and you are safe in one. */
const ROOMS: ReadonlySet<Cell> = new Set<Cell>(['i', 'c', 'l', 'y']);

/** Every hiding place at or between pings `a` and `b`. `blur`: how far beside the line one still counts (tiles). */
export function combStops(c: District, a: Pos, b: Pos, blur: number): Stop[] {
  const g = c.grid, R = roofsOf(c), out: Stop[] = [], seen = new Set<string>(), key = (x: number, y: number) => `${x},${y}`;
  const off = (x: number, y: number) => offLine(centre({ x, y }), a, b), near = (x: number, y: number) => off(x, y) <= blur + SCALE / 2;
  const roofs = new Map<number, { cell: Pos; off: number }>();
  for (let y = 0; y < g.CH; y++)
    for (let x = 0; x < g.CW; x++) {
      if (!near(x, y)) continue;
      const k = g.rows[y][x] as Cell, cell = { x, y };
      if (k === 'b') out.push({ kind: 'bin', at: g.nearestWalkable(centre(cell)), z: 0, cell });
      else if (ROOMS.has(k)) out.push({ kind: 'room', at: g.nearestWalkable(centre(cell)), z: 0, cell });
      else if (k === 'P' && !seen.has(key(x, y))) {
        // A lawn is one look, from its middle.
        const lawn = [cell];
        seen.add(key(x, y));
        for (let i = 0; i < lawn.length; i++)
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const n = { x: lawn[i].x + dx, y: lawn[i].y + dy };
            if (g.rows[n.y]?.[n.x] === 'P' && near(n.x, n.y) && !seen.has(key(n.x, n.y))) { seen.add(key(n.x, n.y)); lawn.push(n); }
          }
        const m = { x: lawn.reduce((t, p) => t + p.x, 0) / lawn.length, y: lawn.reduce((t, p) => t + p.y, 0) / lawn.length };
        const mid = lawn.reduce((p, q) => (dist(q, m) < dist(p, m) ? q : p));
        out.push({ kind: 'park', at: g.nearestWalkable(centre(mid)), z: 0, cell: mid });
      }
      // A roof is one look too, from its spot nearest the pings, if a ladder reaches it.
      const isl = islandAt(R, centre(cell)), o = off(x, y);
      if (isl >= 0 && R.down[isl] && o < (roofs.get(isl)?.off ?? Infinity)) roofs.set(isl, { cell, off: o });
    }
  for (const { cell } of roofs.values()) out.push({ kind: 'roof', at: R.grid.nearestWalkable(centre(cell)), z: 1, cell, storeys: R.h[cell.y * R.CW + cell.x] });
  return out;
}

/** Game minutes from `pos` to a stop at `speed` tiles a minute, ladder included. A guess as the crow flies. */
export const stopCost = (pos: Pos, st: Stop, speed: number) => dist(pos, st.at) / speed + (st.z ? climbTime(st.storeys ?? 1, ROOF.hunterClimb) : 0);

/** The quickest stop to get to that nobody has checked or is on the way to. */
export function nextStop(stops: readonly Stop[], pos: Pos, speed: number): Stop | null {
  let best: Stop | null = null, bc = Infinity;
  for (const st of stops) {
    if (st.done || st.by !== undefined) continue;
    const c = stopCost(pos, st, speed);
    if (c < bc) { bc = c; best = st; }
  }
  return best;
}
