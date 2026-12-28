// Hunters sprint too (decision 211). Each has their own breath and spends it by who they are and what is going on.
// Pure rules, no dice and no game state: sim.ts asks `wantsSprint` once a tick and moves the hunter.
import type { Habit, Rank } from './ranks';
import type { Trait } from './meta';
import type { HuntRole } from './pursuit';

/** Who a hunter is on their feet. Rested, they all sprint after you at once and don't stop until they are out of breath
 *  (decision 310). The style decides how soon they go again on what they got back.
 *  `hothead`: the moment they can. Out of breath most often.
 *  `pacer`: once they are rested. The longest breath.
 *  `stalker`: for the last few tiles. The shortest breath.
 *  `tactician`: to answer your sprint, to cut you off, and to close the last gap. */
export type RunStyle = 'hothead' | 'pacer' | 'stalker' | 'tactician';
/** `size`: breath, as a share of what you start with. */
export const RUN_STYLES: Record<RunStyle, { size: number }> = { hothead: { size: 1 }, pacer: { size: 1.25 }, stalker: { size: 0.8 }, tactician: { size: 1 } };

/** Distances in tiles, breath as a share of a full chest. */
export const HUNTER_SPRINT = {
  /** Rested: with this much breath, anyone sprints in a chase. */
  rested: 0.65,
  /** On less, a stalker's and a tactician's last dash starts this close to you. */
  dash: { stalker: 14, tactician: 8 },
  /** At least this sure it is you (0..100), or tailing you, a hunter sprints to catch up: from `from` tiles away until they
   *  are within `to`. They save nothing for a chase. */
  sure: 50, close: { from: 8, to: 4 },
  /** Only looking around: they start with this much breath and always keep the rest for a chase. */
  looking: { from: 0.75, to: 0.5 },
  /** Those run when where they are heading is further than this: a place in the hunt; a ping or a tip. */
  post: 6, lead: 24,
} as const;

export type SprintView = {
  mode: 'patrol' | 'investigate' | 'chase'; role?: HuntRole;
  /** Highly suspicious of you: `HUNTER_SPRINT.sure`, or tailing you. */
  sure: boolean;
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
    if (v.on || v.breath >= K.rested || style === 'hothead') return true;
    if (style === 'pacer') return false;
    if (style === 'stalker') return v.sees && v.gap <= K.dash.stalker;
    return (v.sees && (v.youSprint || v.gap <= K.dash.tactician)) || (!v.sees && v.toGo > K.post);
  }
  if (v.mode !== 'investigate') return false;
  if (v.sure) return (v.sees ? v.gap : v.toGo) > (v.on ? K.close.to : K.close.from);
  if (style === 'stalker' || v.breath <= (v.on ? K.looking.to : K.looking.from)) return false;
  if (v.role && v.role !== 'search') return v.toGo > K.post;
  return !v.role && v.toGo > K.lead;
}
