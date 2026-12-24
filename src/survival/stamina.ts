// Hunters sprint too (decision 210). Each has their own breath and spends it by who they are and what is going on.
// Pure rules, no dice and no game state: sim.ts asks `wantsSprint` once a tick and moves the hunter.
import type { Habit, Rank } from './ranks';
import type { Trait } from './meta';
import type { HuntRole } from './pursuit';

/** How a hunter spends their breath.
 *  `hothead`: all of it, at once, whenever there is something to run at. Easy to tire out.
 *  `pacer`: in bursts, and never runs dry. Hard to shake.
 *  `stalker`: saves it for the last few tiles. Never runs while only suspicious, so a calm one behind you means nothing.
 *  `tactician`: answers your sprint, runs to cut you off, and closes the last gap. */
export type RunStyle = 'hothead' | 'pacer' | 'stalker' | 'tactician';
/** `size`: breath, as a share of what you start with. */
export const RUN_STYLES: Record<RunStyle, { size: number }> = { hothead: { size: 1 }, pacer: { size: 1.25 }, stalker: { size: 0.8 }, tactician: { size: 1 } };

/** Distances in tiles, breath as a share of a full chest. */
export const HUNTER_SPRINT = {
  /** A stalker's and a tactician's last dash starts this close to you. */
  dash: { stalker: 14, tactician: 8 },
  /** A pacer's bursts: from this much breath down to this much. */
  burst: { from: 0.65, to: 0.3 },
  /** Only suspicious: they start with this much and always keep the rest for a chase. */
  suspicious: { from: 0.75, to: 0.5 },
  /** Suspicious hunters run when what they are after is further than this: you, while they tail you; a place in the hunt;
   *  a ping or a tip. */
  tail: 14, post: 6, lead: 24,
} as const;

export type SprintView = {
  mode: 'patrol' | 'investigate' | 'chase'; role?: HuntRole; tailing: boolean;
  /** Tiles to you and to where they are heading. */
  gap: number; toGo: number;
  /** They have you in sight; you are sprinting. */
  sees: boolean; youSprint: boolean;
  /** Breath left (0..1), and whether they are sprinting already. */
  breath: number; on: boolean;
};

/** Who runs how: what a nemesis knows of you comes first, then their rank, then the person (rookies differ by id). */
export function runStyle(h: { id: number; rank?: Rank; nemesis?: { traits: Trait[]; read?: Habit | null } }): RunStyle {
  if (h.nemesis?.read === 'sprint') return 'tactician'; // "Cut them off, don't chase."
  if (h.nemesis?.traits.includes('sprinter')) return 'hothead';
  if (h.nemesis?.traits.includes('bloodhound')) return 'pacer';
  if (h.rank === 2) return 'stalker';
  if (h.rank === 1) return 'tactician';
  return (['hothead', 'pacer', 'stalker'] as const)[h.id % 3];
}

/** Would this hunter sprint right now, breath allowing? */
export function wantsSprint(style: RunStyle, v: SprintView): boolean {
  const K = HUNTER_SPRINT;
  if (v.mode === 'chase') {
    if (style === 'hothead') return true;
    if (style === 'pacer') return v.breath > (v.on ? K.burst.to : K.burst.from);
    if (style === 'stalker') return v.sees && v.gap <= K.dash.stalker;
    return (v.sees && (v.youSprint || v.gap <= K.dash.tactician)) || (!v.sees && v.toGo > K.post);
  }
  if (v.mode !== 'investigate' || style === 'stalker') return false;
  if (v.breath <= (v.on ? K.suspicious.to : K.suspicious.from)) return false;
  if (v.tailing) return v.gap > K.tail;
  if (v.role && v.role !== 'search') return v.toGo > K.post;
  return !v.role && v.toGo > K.lead;
}
