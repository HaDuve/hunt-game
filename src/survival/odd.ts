// How odd what you do looks to a hunter (decision 320): one table, action by zone, and how much a hunter's state of mind adds to it.
// The sim (sim.ts, `runHunters`) reads it once a tick; nothing here knows about the map. Tune the numbers here and nowhere else.
import type { Pos } from './world';

/** A value for each part of a hunter's cone of view: near, middle, far. */
export type Zones = readonly [near: number, middle: number, far: number];
export type Zone = 0 | 1 | 2;
export type Act = 'stand' | 'walk' | 'sprint' | 'rummage' | 'rough' | 'fence' | 'climb' | 'gear' | 'steal' | 'breakIn' | 'change' | 'alarm' | 'honk' | 'trespass';
/** `rate`: how much a hunter's suspicion grows per game minute while you do it or still stand out from it (0: it calms down).
 *  `jump`: it goes to at least this the moment you do it. `proof`: nobody innocent does this, so it can start a chase from
 *  any distance. The rest stops at `ODD_CAP`. `loud`: heads turn, so it counts behind their back too. */
export type Odd = { rate: Zones; jump?: Zones; proof?: true; loud?: true };
const NONE: Zones = [0, 0, 0];
export const ODD: Record<Act, Odd> = {
  stand: { rate: [5, 0, 0] },
  walk: { rate: [9, 0, 0] },
  sprint: { rate: [12, 6, 3], jump: [45, 40, 20] },
  rummage: { rate: [25, 12, 4], jump: [40, 25, 10] },
  rough: { rate: [20, 8, 2] },
  fence: { rate: [20, 8, 2], jump: [40, 25, 10] },
  honk: { rate: NONE, jump: [35, 20, 8], loud: true },
  alarm: { rate: NONE, jump: [60, 40, 15], loud: true },
  change: { rate: NONE, jump: [80, 60, 40] },
  climb: { rate: [45, 30, 10], jump: [50, 30, 10], proof: true },
  gear: { rate: [48, 35, 14], proof: true },
  steal: { rate: [50, 35, 15], jump: [60, 45, 25], proof: true },
  trespass: { rate: [60, 45, 25], proof: true },
  breakIn: { rate: [50, 35, 15], jump: [60, 40, 20], proof: true },
};
/** How sure a hunter gets at most, per zone, of something that is only odd: from the middle they come to look, close by they chase. */
export const ODD_CAP: Zones = [100, 70, 45];
/** From this much suspicion on, a hunter on patrol walks over to an odd act. */
export const ODD_LOOK = 40;

/** In clothes no hunter knows, running and climbing look like somebody in a hurry (decision 352): one look only makes them
 *  wonder (`jump` at most), and they are sure after watching it for `sure` game minutes (2, 2.5 and 3 real seconds by zone). */
export const EASED = { acts: new Set<Act>(['sprint', 'climb', 'fence']) as ReadonlySet<Act>, jump: ODD_LOOK, sure: [8, 10, 12] as Zones };
/** Suspicion after `dt` more minutes of it, `watched` minutes in: evenly up to 100, however sure they were before. */
export const easedStep = (suspicion: number, watched: number, z: Zone, dt: number): number => suspicion + (100 - suspicion) * Math.min(1, dt / Math.max(dt, EASED.sure[z] - watched));

/** What a hunter is up to, from calm to sure. */
export type Mind = 'regular' | 'searching' | 'suspicious' | 'high' | 'chase';
/** Suspicion from which they count as suspicious, and as highly suspicious. */
export const MIND_AT = { suspicious: 15, high: 50 };
/** What each state of mind makes of the table above, per zone: whoever searches or has a hunch looks harder, above all further off. */
export const MIND_K: Record<Mind, Zones> = {
  regular: [1, 1, 1],
  searching: [1.1, 1.3, 1.5],
  suspicious: [1.3, 1.5, 1.6],
  high: [1.6, 1.8, 2],
  chase: [2, 2, 2],
};
/** `comb`: searching the block of two close pings (comb.ts), where anybody might be you. */
export const mindOf = (h: { mode: string; suspicion: number; comb?: unknown }): Mind =>
  h.mode === 'chase' ? 'chase' : h.suspicion >= MIND_AT.high ? 'high' : h.comb || h.suspicion >= MIND_AT.suspicious ? 'suspicious' : h.mode === 'investigate' ? 'searching' : 'regular';

/** Which zone lies `d` tiles off, for zones ending at `edges`, or null past the last. */
export const zoneAt = (edges: Zones, d: number): Zone | null => (d <= edges[0] ? 0 : d <= edges[1] ? 1 : d <= edges[2] ? 2 : null);
/** Suspicion per game minute for doing all of `acts` at once: the oddest one counts. */
export const oddRate = (acts: readonly Act[], z: Zone, mind: Mind): number => Math.max(0, ...acts.map((a) => ODD[a].rate[z])) * MIND_K[mind][z];
/** Where suspicion jumps to when they see you do `a`. */
export const oddJump = (a: Act, z: Zone, mind: Mind): number => Math.min(ODD[a].proof ? 100 : ODD_CAP[z], (ODD[a].jump?.[z] ?? 0) * MIND_K[mind][z]);
/** How sure `acts` can make them in this zone. */
export const oddCap = (acts: readonly Act[], z: Zone): number => (acts.some((a) => ODD[a].proof) ? 100 : ODD_CAP[z]);

/** How strongly a zone is painted for this much suspicion per game minute (0..1): 0 is green, the rest amber to red. */
export const heatOf = (odds: Zones): Zones => odds.map((o) => Math.min(1, o / 45)) as unknown as Zones;

/** The row for each odd thing or crime people can catch you at (sim.ts `oocWhat`). */
export const ACT_OF: Record<string, Act> = {
  'digging through a bin': 'rummage', 'rummaging in a clothes bin': 'rummage', 'climbing into a dumpster': 'rummage', 'eating off a tray': 'rummage',
  'hopping a fence': 'fence', 'crashing over a fence': 'fence', 'sleeping rough': 'rough', 'climbing a building': 'climb', 'riding a cable': 'climb',
  'taking somebody\'s laundry': 'steal', 'pocketing a snack': 'steal', 'stealing a jacket': 'steal', 'stealing clothes in a shop': 'steal', 'picking a hunter\'s pocket': 'steal',
  'jumping the metro barrier': 'breakIn', 'sneaking into a van': 'breakIn', 'picking a lock': 'breakIn', 'jacked into a corp box': 'breakIn', 'going through the court files': 'breakIn', 'stealing the camera tapes': 'steal',
};
/** Something you just did, for the hunters' next look. */
export type Deed = { k: Act; t: number; at: Pos };
