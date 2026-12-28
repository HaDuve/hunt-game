// What you hear of the people around you (decision 324): where each sound is (which side of the screen, how far, how much
// wall is in between) and whose foot just came down. Pure reads of the sim: no rule asks this file, and it makes no sound itself.
// The presenter turns it into sound (audio.ts).
import { glide, grid, huntersHere, npcInBed } from './simCore';
import type { Hunter, SimState } from './sim';
import type { DistrictKey } from './city';
import { type Pos, dist } from './world';
import { strideAt } from './gait';
import { t } from './i18n';

/** Where your ears are. `lid`: in a dumpster with the lid shut; `peek`: head over the rim; `away`: on a trip, or the run is over. */
export type Ear = 'street' | 'room' | 'lid' | 'peek' | 'sleep' | 'away';
export type Ground = 'street' | 'grass' | 'floor';
/** A sound's place as you hear it: how loud (0..1), left to right (-1..1), how muffled by walls (0..1), and how much of the
 *  street's echo it carries (0..1). */
export type Place = { gain: number; pan: number; dull: number; far: number };

/** How far things carry (tiles; half a phone's width is about 22). Under a lid there is nothing to see and nothing of your own to
 *  hear, so your ears reach further. `murmur`: a hunter's radio call you can't understand is still somebody talking. */
export const HEAR = { boots: 22, shoes: 11, talk: 26, shout: 42, murmur: 12, lid: 1.3, /** A hunter this close to your lid: you hold your breath. */ hold: 6, /** This close: it quickens. */ tense: 14, /** Boots this close: you feel them through the tin. */ feel: 9 };

const ROOMS = ['i', 'c', 'l', 'y', 'z'];
export const groundAt = (cell: string): Ground => (['P', 'B', 'f'].includes(cell) ? 'grass' : ROOMS.includes(cell) || cell === 'd' ? 'floor' : 'street');

export function earOf(s: SimState): Ear {
  const r = s.runner;
  if (s.result || s.travel) return 'away';
  if (r.hiding) return r.peek != null ? 'peek' : 'lid';
  if (r.sleep) return 'sleep';
  return ROOMS.includes(grid(s).cellAt(r.pos) as string) ? 'room' : 'street';
}
const reachIn = (ear: Ear) => (ear === 'lid' || ear === 'peek' ? HEAR.lid : ear === 'sleep' ? 0.7 : 1);
/** How far a sound that carries `reach` tiles is heard from where you are now. */
export const carries = (s: SimState, reach: number) => reach * reachIn(earOf(s));

/** Where a sound at `at` is for you, or null out of earshot. The side is the side on the screen: the camera never turns. */
export function hear(s: SimState, at: Pos, reach: number): Place | null {
  const ear = earOf(s);
  if (ear === 'away') return null;
  const me = s.runner.pos, dx = at.x - me.x, dy = at.y - me.y, d = Math.hypot(dx, dy), R = reach * reachIn(ear);
  if (d >= R) return null;
  const g = grid(s), near = Math.max(0, d - 1.5) / (R - 1.5);
  // In a dumpster you stand in its cell, which counts as solid: the tin is on your ears (audio.ts), not in the way.
  const boxed = ear === 'lid' || ear === 'peek', walls = d > 2 && !boxed && !g.lineOfSight(me, at);
  const indoors = ROOMS.includes(g.cellAt(at) as string), dull = walls ? (indoors !== (ear === 'room') ? 0.8 : 0.45) : indoors && ear !== 'room' ? 0.7 : 0;
  return { gain: (1 - near) ** 1.2 * (1 - 0.45 * dull), pan: (0.92 * (dx - dy)) / Math.SQRT2 / (d + 2.5), dull, far: near };
}

// ---------- steps ----------
export type Walker = { key: string; pos: Pos; boots: boolean; run: boolean };
export type Step = { key: string; pos: Pos; boots: boolean; run: boolean; place: Place };
/** Everyone on their feet near enough to hear, hunters first. */
export function walkersNear(s: SimState): Walker[] {
  const me = s.runner.pos, boots = carries(s, HEAR.boots), shoes = carries(s, HEAR.shoes), out: Walker[] = [];
  const add = (key: string, pos: Pos, hunter: boolean, run: boolean) => { if (dist(pos, me) < (hunter ? boots : shoes)) out.push({ key, pos, boots: hunter, run }); };
  for (const h of huntersHere(s)) if (!h.climb) add(`h${h.id}`, glide(h), true, h.mode === 'chase' || !!h.sprint);
  for (const w of s.walkers ?? []) add(`p${w.id}`, glide(w), w.kind === 'hunter', false);
  for (const x of s.rivals ?? []) if (x.body && x.d === s.d && x.body.caughtAt === undefined) add(`x${x.id}`, glide(x.body), false, true);
  for (const n of s.npcs) if (n.path.length && !npcInBed(s, n)) add(`n${s.d}:${n.id}`, glide(n), false, false);
  return out;
}
/** At most this many people's steps at once: with more, two rhythms blur into noise and nobody can be followed. The nearest come
 *  first, and as long as a hunter can be heard, only hunters are: their boots are what you listen for. */
export const STEPS_AT_ONCE = 2;
/** Nobody's feet come down faster than this (ms), whatever the speed of the game. */
const QUICKEST = 190;
type Gait = { pos: Pos; left: number; v: number; at: number; seen: number };
/** Follows everyone's feet from frame to frame: a step sounds each half stride of ground covered, the way the legs are drawn (gait.ts). */
export class Feet {
  private gaits = new Map<string, Gait>();
  clear() { this.gaits.clear(); }
  /** `now` and `dt` in real ms. */
  next(s: SimState, now: number, dt: number): Step[] {
    const out: Step[] = [], me = s.runner.pos, all = walkersNear(s), hunters = all.filter((w) => w.boots);
    const near = (hunters.length ? hunters : all).sort((a, b) => dist(a.pos, me) - dist(b.pos, me)).slice(0, STEPS_AT_ONCE);
    for (const w of near) {
      const q = this.gaits.get(w.key);
      if (!q || now - q.seen > 500) { this.gaits.set(w.key, { pos: { ...w.pos }, left: q ? 1 : 0.5 + (now % 7) / 14, v: 0, at: -1e9, seen: now }); continue; }
      const d = dist(q.pos, w.pos);
      q.pos = { ...w.pos }; q.seen = now;
      if (d > 6 || dt <= 0) continue; // put somewhere else, not walked
      q.v += ((d * 1000) / dt - q.v) * Math.min(1, dt / 150);
      if (d < 1e-3) { if (q.v < 0.2) q.left = Math.min(q.left, 0.35); continue; }
      q.left -= d / (strideAt(q.v, w.run ? 1 : 0) / 2);
      if (q.left > 0) continue;
      q.left = Math.max(q.left + 1, 0.2);
      if (now - q.at < QUICKEST) continue;
      q.at = now;
      const place = hear(s, w.pos, w.boots ? HEAR.boots : HEAR.shoes);
      if (place) out.push({ key: w.key, pos: w.pos, boots: w.boots, run: w.run, place });
    }
    if (this.gaits.size > 80) for (const [k, q] of this.gaits) if (now - q.seen > 4000) this.gaits.delete(k);
    return out;
  }
}

// ---------- hunters talking to themselves, for whoever sits in a dumpster ----------
/** What a hunter near your dumpster is up to: walking their round, looking for you, or giving up. */
export type Doing = 'round' | 'search' | 'leaving';
export const doing = (h: Hunter, was?: Hunter['mode']): Doing => (h.mode !== 'patrol' ? 'search' : was === 'investigate' || was === 'chase' ? 'leaving' : 'round');
/** What they mutter. It is true (it says which of the three it is) and tells you nothing about their radio. `n`: which line. */
export function mutter(what: Doing, n: number): string {
  const all = what === 'round' ? [t('All quiet.'), t('My feet hurt.'), t('Same street, every day.'), t('How long till my break?')]
    : what === 'search' ? [t('They can\'t be far.'), t('Where did they go?'), t('They went this way.'), t('Look in every corner.')]
      : [t('Nobody here. On I go.'), t('Gone. Forget it.'), t('What a waste of time.')];
  return all[n % all.length];
}
/** The nearest hunter to you (tiles), or null. */
export function nearestHunter(s: SimState): { h: Hunter; d: number } | null {
  let best: { h: Hunter; d: number } | null = null;
  for (const h of huntersHere(s)) { const d = dist(glide(h), s.runner.pos); if (!best || d < best.d) best = { h, d }; }
  return best;
}

// ---------- far away ----------
/** What a quiet city has: something streets off, now and then. */
export type Far = 'dog' | 'bigDog' | 'bird' | 'bell' | 'car' | 'owl' | 'horn';
const GREEN: DistrictKey[] = ['riverside', 'suburbs', 'campus', 'oldtown'], WATER: DistrictKey[] = ['harbor', 'riverside', 'yards', 'underpass'];
/** What can be heard far off in a district: birds by day and an owl by night where there are trees, ships where there is water. */
export function farOff(here: DistrictKey, night: boolean): Far[] {
  const green = GREEN.includes(here), all: Far[] = ['dog', 'car'];
  if (night) all.push('bigDog'); else all.push('bird');
  if (green) all.push(...(night ? (['owl', 'owl'] as const) : (['bird', 'bird'] as const)));
  if (WATER.includes(here)) all.push('horn', 'horn');
  return all;
}
/** The town hall's bell rings at these hours. */
export const BELL = [6, 12, 18];
