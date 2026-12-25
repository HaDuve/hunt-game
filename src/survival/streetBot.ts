// The bot in the street test (street.ts), in three styles, to check that acting the part beats ignoring it. It says
// whether the rule is fair, never whether it is fun: that is what people are for (decision 207).
// It only uses what a player sees: hunters in view, the signs over them, the clock and the map.
import { type Action, SimState, checksOn, grid, hunterRuns, huntersHere, newSim, queue, setSprint, shardsNeeded, tick } from './sim';
import { type PartPlace, STREET, type Slip, inPart, isStale, partAt, placesFor, streetSetup } from './street';
import { VIEW, type Pos, dist, eq } from './world';

/** Acts the part; ignores parts and walks straight for the shard and the exit; stays in one place playing one part. */
export type StreetStyle = 'act' | 'ignore' | 'stay';
export const STREET_STYLES: readonly StreetStyle[] = ['act', 'ignore', 'stay'];
export type StreetRun = {
  seed: number; style: StreetStyle; result: 'win' | 'caught' | 'late'; minutes: number;
  checks: number; passes: number; slips: Record<Slip, number>; staleChecks: number; chases: number; shard: boolean;
};
/** How a decent but imperfect player behaves: how often they look up (game minutes), how far off they mind a hunter, how
 *  close is too close to start on the shard, how often they miss something, and how much of the quiet after a verdict
 *  they no longer trust. */
export const HUMAN = { every: 2, minds: 34, clear: 20, slip: 0.08, wary: 8 } as const;

type Mind = { rng: number; next: number; home: Pos | null; goal: string };
const roll = (m: Mind) => { m.rng = (m.rng * 1664525 + 1013904223) >>> 0; return m.rng / 4294967296; };
const nearest = <T extends { at: Pos }>(from: Pos, xs: T[]) => xs.reduce<T | null>((b, x) => (!b || dist(x.at, from) < dist(b.at, from) ? x : b), null);

/** Hunters in view who could still check you: not the one whose opening you hold. */
function watchers(s: SimState) {
  const g = grid(s), r = s.runner.pos;
  return huntersHere(s).filter((h) => s.t >= (h.openUntil ?? 0) && dist(h.pos, r) <= VIEW && g.lineOfSight(h.pos, r));
}
/** Somewhere far from the hunters you see and out of their sight. */
function away(s: SimState, m: Mind): Pos {
  const g = grid(s), r = s.runner.pos, hs = huntersHere(s).filter((h) => dist(h.pos, r) <= VIEW);
  let best = r, score = -Infinity;
  for (let i = 0; i < 40; i++) {
    const p = g.FLOOR[Math.floor(roll(m) * g.FLOOR.length)];
    if (dist(p, r) > 50 || dist(p, r) < 12) continue;
    const to = hs.length ? Math.min(...hs.map((h) => dist(h.pos, p))) : 0;
    const past = hs.some((h) => (p.x - r.x) * (h.pos.x - r.x) + (p.y - r.y) * (h.pos.y - r.y) > 0);
    const sc = to - (hs.some((h) => g.lineOfSight(h.pos, p)) ? 30 : 0) - (past ? 40 : 0) - dist(p, r) * 0.2;
    if (sc > score) { score = sc; best = p; }
  }
  return best;
}
const walkTo = (s: SimState, m: Mind, goal: string, to: Pos) => { if (m.goal === goal && s.runner.queue.length) return; m.goal = goal; queue(s, { kind: 'walk', to }); };
function playPart(s: SimState, m: Mind, at: Pos) {
  const row = partAt(grid(s), s.runner.look, at, s.t);
  if (!row || (m.goal === 'part' && s.runner.queue.length)) return;
  m.goal = 'part'; queue(s, { kind: 'spot', at, spot: 'part', verb: 'act', act: row.act });
}
/** The nearest place where your outfit has a part now that nobody has checked you at. */
function freshPlace(s: SimState, from: Pos, reach = Infinity): { place: PartPlace; at: Pos } | null {
  return nearest(from, placesFor(grid(s), s.runner.look, s.t).filter((x) => !isStale(s, x.place) && dist(x.at, from) <= reach));
}
/** Acting in the normal game: what the balance bot does about a hunter who could check it. `hold`: stay in part; an
 *  action: go and play a part close by; null: nothing to act for, carry on. */
export function actNow(s: SimState): Action | 'hold' | null {
  if (!checksOn(s) || s.talk || s.escort) return null;
  const r = s.runner, part = inPart(s), about = watchers(s).filter((h) => h.mode !== 'chase' && (h.check || dist(h.pos, r.pos) <= HUMAN.minds * 1.5));
  if (!about.length) return null;
  if (part && !isStale(s, part.place)) return 'hold';
  const p = freshPlace(s, r.pos, 30), row = p && partAt(grid(s), r.look, p.at, s.t);
  if (!p || !row) return null;
  return { kind: 'spot', at: p.at, spot: 'part', verb: 'act', act: row.act };
}
function think(s: SimState, m: Mind, style: StreetStyle) {
  const r = s.runner, chased = huntersHere(s).some((h) => h.mode === 'chase');
  setSprint(s, chased);
  if (chased || huntersHere(s).some((h) => hunterRuns(s, h))) { if (m.goal !== 'flee' || !r.queue.length) { m.goal = ''; walkTo(s, m, 'flee', away(s, m)); } return; }
  const shard = s.clues[0], target = r.clues >= shardsNeeded(s) ? s.exit.at : shard.at;
  if (style === 'stay') {
    m.home ??= freshPlace(s, r.pos)?.at ?? null;
    if (m.home && !r.idle?.act) playPart(s, m, m.home);
    return;
  }
  const go = () => {
    if (r.current) return;
    if (shard && dist(r.pos, shard.at) < 2) { m.goal = 'shard'; queue(s, { kind: 'spot', at: shard.at, spot: 'clue', verb: 'pickup' }); return; }
    if (m.goal !== 'go' || !r.queue.length) { m.goal = ''; walkTo(s, m, 'go', target); }
  };
  if (style === 'ignore') { go(); return; }
  // A lapse: they did not look up this time.
  if (roll(m) < HUMAN.slip) return;
  const seen = watchers(s), close = seen.filter((h) => dist(h.pos, r.pos) <= HUMAN.minds), part = inPart(s);
  const atRisk = close.length > 0 || seen.some((h) => !!h.check);
  if (r.current) { if (close.some((h) => dist(h.pos, r.pos) <= STREET.notice + 3)) { const p = freshPlace(s, r.pos, 16); if (p) playPart(s, m, p.at); } return; }
  // Hold your nerve while someone who has not checked you is about, unless this place convinces nobody any more.
  if (part && !isStale(s, part.place) && atRisk) return;
  // Right after a verdict nobody else starts a check for a moment: move on while it lasts.
  if (s.t < s.street!.lullUntil - HUMAN.wary && !huntersHere(s).some((h) => h.recheckAt !== undefined) && !(shard && dist(r.pos, shard.at) < STREET.notice)) { go(); return; }
  // The shard is close and nobody who minds is near: go. Someone is: find a part to play first.
  if (atRisk) {
    const p = freshPlace(s, r.pos, 30);
    if (p) { if (!eq(p.at, r.pos) || !part) playPart(s, m, p.at); return; }
    // Nowhere to play it: slip out of sight instead, while they are still far enough off.
    if (close.some((h) => !h.check && dist(h.pos, r.pos) > STREET.notice)) { if (m.goal !== 'dodge' || !r.queue.length) { m.goal = ''; walkTo(s, m, 'dodge', away(s, m)); } return; }
  }
  if (shard && dist(r.pos, shard.at) < STREET.fit * 1.6 && seen.some((h) => dist(h.pos, shard.at) <= HUMAN.clear)) return;
  go();
}
/** One street test run played by the bot. */
export function playStreet(seed: number, style: StreetStyle, onTick?: (s: SimState) => void): StreetRun {
  const s = newSim(seed, streetSetup(seed)), m: Mind = { rng: (seed ^ 0x9e3779b9) >>> 0, next: 0, home: null, goal: '' };
  let chases = 0, was = false;
  while (!s.result) {
    if (s.t >= m.next) { think(s, m, style); m.next = s.t + HUMAN.every; }
    tick(s, 0.25);
    const now = huntersHere(s).some((h) => h.mode === 'chase');
    if (now && !was) chases++;
    was = now;
    onTick?.(s);
  }
  const st = s.street!.tally;
  return { seed, style, result: s.result.kind as StreetRun['result'], minutes: s.t - STREET.from, checks: st.checks, passes: st.passes, slips: { ...st.slips }, staleChecks: st.staleChecks, chases, shard: s.runner.clues > 0 };
}
