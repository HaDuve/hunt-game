// What you hear of the people around you (decision 326): where each sound is (which side of the screen, how far, how much
// wall is in between) and whose foot just came down. Pure reads of the sim: no rule asks this file, and it makes no sound itself.
// The presenter turns it into sound (audio.ts).
import { district, glide, grid, huntersHere, npcInBed } from './simCore';
import type { Hunter, SimState } from './sim';
import type { VehKind } from './traffic';
import { doorway, type Through } from './homes';
import { type Cell, HQ, type Pos, SCALE, dist } from './world';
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
export const HEAR = { boots: 22, shoes: 11, talk: 26, shout: 42, horn: 50, murmur: 12, lid: 1.3, /** A hunter this close to your lid: you hold your breath. */ hold: 6, /** This close: it quickens. */ tense: 14, /** A door somebody goes through. */ door: 22, /** Boots this close: you feel them through the tin. */ feel: 9 };

/** A drone near you (tail.ts): its place among the vehicles you hear, how often its motors sound again (ms; the recording is 3.2 s long),
 *  and how far they carry (tiles). */
export const HOVER = { id: -1, every: 2500, reach: 26 } as const;
const ROOMS = ['i', 'c', 'l', 'y', 'z', ...HQ];
/** From one cell to the next, does a door move? A room has it in a cell of its own, the hunters' HQ on the edge of its way in. */
export const doorBetween = (was: string | undefined, is: string) => was !== undefined && (is === 'd' ? was !== 'd' : is === 'e' ? !HQ.has(was as Cell) : was === 'e' && !HQ.has(is as Cell));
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

/** The side something is on (-1..1), as on the screen: it looks at the city from a corner, so right is east and north at once. */
const sideOf = (s: SimState, at: Pos) => { const dx = at.x - s.runner.pos.x, dy = at.y - s.runner.pos.y; return (0.92 * (dx - dy)) / Math.SQRT2 / (Math.hypot(dx, dy) + 2.5); };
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
  return { gain: (1 - near) ** 1.2 * (1 - 0.45 * dull), pan: sideOf(s, at), dull, far: near };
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

// ---------- doors ----------
/** A door you hear: where it is, and what it does. `home`: somebody's front door opens or falls shut; none: they go into a place or out of it. */
export type DoorMoves = { at: Pos; place: Place; home?: 'open' | 'shut' };
/** Every door somebody else goes through near you. You hear them come in behind you, and leave a house round the corner. */
export class Doors {
  private cells = new Map<string, { cell: string; pos: Pos; seen: number }>();
  private fronts = new Map<number, { at: Pos; open: number; /** It has been heard to open, and not yet to shut. */ ajar: boolean }>();
  private rang = new Map<string, number>();
  clear() { this.cells.clear(); this.fronts.clear(); this.rang.clear(); }
  /** `now` in real ms. */
  next(s: SimState, now: number): DoorMoves[] {
    const out: DoorMoves[] = [], g = grid(s), d = district(s), home = new Map<number, { at: Pos; open: number }>(), near = carries(s, HEAR.door) + 4;
    const cellOf = (p: Pos) => [Math.floor(p.x / SCALE), Math.floor(p.y / SCALE)], mine = cellOf(s.runner.pos), inside = earOf(s) === 'room';
    const add = (at: Pos, home?: DoorMoves['home']) => {
      const place = hear(s, at, HEAR.door), [x, y] = cellOf(at);
      // The door of the room you are in: nothing is between you and it.
      if (place) out.push({ at, place: inside && Math.abs(x - mine[0]) + Math.abs(y - mine[1]) <= 1 ? { ...place, gain: place.gain / (1 - 0.45 * place.dull), dull: 0 } : place, home });
    };
    const goes = (key: string, pos: Pos, through?: Through) => {
      if (dist(pos, s.runner.pos) > near) { this.cells.delete(key); return; }
      const w = through && doorway(d, through, pos, s.t);
      if (w) { const at = through.at, was = home.get(w.door.id); home.set(w.door.id, { at, open: Math.max(was?.open ?? 0, w.open) }); }
      const cell = g.cellAt(pos) as string, q = this.cells.get(key), known = q && now - q.seen < 500 && dist(q.pos, pos) < 6;
      this.cells.set(key, { cell, pos: { ...pos }, seen: now });
      if (!known || !doorBetween(q.cell, cell)) return;
      // Two who go in together open it once.
      const c = cell === 'd' || cell === 'e' ? pos : q.pos, id = `${Math.floor(c.x / SCALE)},${Math.floor(c.y / SCALE)}`;
      if (now - (this.rang.get(id) ?? -1e9) < 1200) return;
      this.rang.set(id, now); add({ ...c });
    };
    for (const h of huntersHere(s)) goes(`h${h.id}`, glide(h));
    for (const w of s.walkers ?? []) goes(`p${w.id}`, glide(w), w.through);
    for (const x of s.rivals ?? []) if (x.body && x.d === s.d) goes(`x${x.id}`, glide(x.body));
    for (const n of s.npcs) goes(`n${s.d}:${n.id}`, glide(n), n.through);
    // A front door sounds as it starts to open and as it falls shut. One that stands open when you come near says nothing until it does.
    for (const [id, { at, open }] of home) {
      const q = this.fronts.get(id) ?? { at, open: 0, ajar: false };
      if (!q.ajar && open > 0.02 && open > q.open) { q.ajar = true; if (open < 0.6) add(at, 'open'); }
      else if (q.ajar && open < 0.15 && open < q.open) { q.ajar = false; add(at, 'shut'); }
      q.open = open; this.fronts.set(id, q);
    }
    for (const [id, q] of this.fronts) if (!home.has(id)) { this.fronts.delete(id); if (q.ajar) add(q.at, 'shut'); }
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

// ---------- traffic ----------
/** A vehicle driving past: how near it comes, and `place.pan`, its side when you first hear it. */
export type Pass = { id: number; kind: VehKind; place: Place };
/** Where a vehicle you hear is now. */
export type Side = { id: number; pan: number };
/** You hear a car this many tiles off, and it is loudest this long after it began (ms): the recordings swell that long. */
const WHEELS = { reach: 18, lead: 1000, apart: 1300, /** So long a recording follows its car (ms). */ rings: 3400, /** The same car splashes again after this (ms), another one after `next`. */ splash: 2500, next: 400 };
/** The hunters' black car (corp.ts): its engine is deep and carries further than any other. `fast`: so many tiles a ms are full speed. */
const CORP = { reach: 26, fast: 0.017 };
/** Every vehicle that drives past you, once, just before it does. */
export class Wheels {
  private seen = new Map<number, { pos: Pos; v: number; at: number; done: boolean }>();
  private last = -1e9;
  private heard = new Map<number, number>();
  /** Who is in a puddle now, and when they last splashed. */
  private water = new Map<number, { in: boolean; at: number }>(); private splashed = -1e9;
  clear() { this.seen.clear(); this.heard.clear(); this.water.clear(); this.stood.clear(); }
  /** The black cars that stood when you last heard of them. */
  private stood = new Map<number, boolean>();
  /** The hunters' car has just pulled up near you: where. Its doors tell you that somebody gets out. */
  pullsUp(s: SimState): Place[] {
    const out: Place[] = [];
    if (s.traffic?.d === s.d) for (const c of s.traffic.cars) if (c.kind === 'corp') {
      const stands = c.stopUntil !== undefined, place = stands && this.stood.get(c.id) === false ? hear(s, c.pos, CORP.reach) : null;
      this.stood.set(c.id, stands);
      if (place) out.push(place);
    }
    return out;
  }
  /** The hunters' car drives within earshot: where, and how fast (0..1). It never just passes: you hear it come, turn, slow down and stop. Call after `next`. */
  engine(s: SimState): { place: Place; pace: number } | null {
    const c = s.traffic?.d === s.d ? s.traffic.cars.find((q) => q.kind === 'corp' && q.stopUntil === undefined) : undefined, place = c && hear(s, c.pos, CORP.reach);
    return place ? { place, pace: Math.min(1, (this.seen.get(c!.id)?.v ?? 0) / CORP.fast) } : null;
  }
  /** Every vehicle that drives into a puddle near you. Call after `next`, which knows how fast they are. */
  splashes(s: SimState, now: number, puddle: (at: Pos) => boolean): Pass[] {
    const out: Pass[] = [], cars = s.traffic?.d === s.d ? s.traffic.cars : [];
    for (const c of cars) {
      const v = this.seen.get(c.id)?.v ?? 0, was = this.water.get(c.id), here = v > 0.002 && dist(c.pos, s.runner.pos) < WHEELS.reach * 1.5 && puddle(c.pos);
      if (!was && !here) continue;
      const w = was ?? { in: false, at: -1e9 }, into = here && !w.in;
      w.in = here; this.water.set(c.id, w);
      if (!into || now - w.at < WHEELS.splash || now - this.splashed < WHEELS.next) continue;
      const place = hear(s, c.pos, WHEELS.reach);
      if (!place) continue;
      w.at = this.splashed = now;
      out.push({ id: c.id, kind: c.kind, place });
    }
    for (const [id, w] of this.water) if (!w.in && now - w.at > 4000) this.water.delete(id);
    return out;
  }
  /** Every vehicle you hear passing, where it is on the screen now: it may turn off, wait at a corner or be quicker than its sound. */
  sides(s: SimState, now: number): Side[] {
    const out: Side[] = [];
    for (const [id, at] of this.heard) { const c = now - at < WHEELS.rings && s.traffic?.d === s.d ? s.traffic.cars.find((q) => q.id === id) : undefined; if (c) out.push({ id, pan: sideOf(s, c.pos) }); else this.heard.delete(id); }
    return out;
  }
  /** `now` and `dt` in real ms. */
  next(s: SimState, now: number, dt: number): Pass[] {
    const out: Pass[] = [], me = s.runner.pos, reach = carries(s, WHEELS.reach);
    if (dt > 0 && s.traffic?.d === s.d) for (const c of s.traffic.cars) {
      const q = this.seen.get(c.id), d = dist(c.pos, me);
      if (!q || now - q.at > 500 || d > reach * 2) { this.seen.set(c.id, { pos: { ...c.pos }, v: 0, at: now, done: !!q?.done && d <= reach * 2 }); continue; }
      const dx = c.pos.x - q.pos.x, dy = c.pos.y - q.pos.y, moved = Math.hypot(dx, dy);
      q.v += (moved / dt - q.v) * Math.min(1, dt / 150); q.pos = { ...c.pos }; q.at = now;
      if (q.done || c.kind === 'corp' || moved < 1e-3 || q.v < 0.002) continue;
      // How far it still has to go until it is beside you, and how far to the side it passes.
      const ux = dx / moved, uy = dy / moved, ahead = (me.x - c.pos.x) * ux + (me.y - c.pos.y) * uy;
      if (ahead < 0) { q.done = d < reach; continue; }
      if (ahead > q.v * WHEELS.lead) continue;
      q.done = true;
      const nearest = { x: c.pos.x + ux * ahead, y: c.pos.y + uy * ahead }, place = hear(s, nearest, WHEELS.reach);
      if (!place || now - this.last < WHEELS.apart) continue;
      this.last = now; this.heard.set(c.id, now);
      out.push({ id: c.id, kind: c.kind, place: { ...place, pan: sideOf(s, c.pos) } });
    }
    if (this.seen.size > 60) for (const [k, q] of this.seen) if (now - q.at > 4000) this.seen.delete(k);
    return out;
  }
}

// ---------- far away ----------
/** What you hear of the streets you can't see. Only what the game itself shows when you go there (owner: "we never see those
 *  ingame"): cars, their horns and doors, and the metro where the district has a station. */
export type Far = 'traffic' | 'horn' | 'car' | 'metro';
export const farOff = (station: boolean): Far[] => ['traffic', 'traffic', 'car', 'horn', ...(station ? (['metro', 'metro'] as const) : [])];
