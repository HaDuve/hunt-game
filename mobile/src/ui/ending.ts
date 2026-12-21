// The long-term goal and the ending's words, pure (no React, no theme) so they unit-test on their own (decision 182).
// Until the third copy of the evidence is out, everything frames "stop the corporation" as the end of the game. New Game+
// is never named before the twist: it's the surprise after the credits start to roll.
import { LEAKS } from '../../../src/survival/meta';

/** One stop on the goal track: a copy of the evidence (done in the escapee's hoodie colour, or still to get out), then the end. */
export type GoalNode = { kind: 'copy'; state: 'done' | 'next' | 'todo'; hood?: number } | { kind: 'end'; state: 'done' | 'todo' };

/** The track the title, the save slots, the case file and the unlocks draw: LEAKS copies, then the end. */
export function goalNodes(crew: { hood: number }[]): GoalNode[] {
  const n = Math.min(crew.length, LEAKS);
  const copies: GoalNode[] = Array.from({ length: LEAKS }, (_, i) => (i < n ? { kind: 'copy', state: 'done', hood: crew[i].hood } : { kind: 'copy', state: i === n ? 'next' : 'todo' }));
  return [...copies, { kind: 'end', state: n >= LEAKS ? 'done' : 'todo' }];
}

/** The goal's name and what it means. Before the first ending it is the end of the game; after it, the corp is back. */
export function goalCopy(ng: number, copies: number) {
  const left = Math.max(0, LEAKS - copies);
  if (!ng) {
    return {
      kicker: 'Stop the corporation',
      end: 'The end',
      text: `Every escape gets one copy of the evidence out of the city. One leak can be buried; ${LEAKS} can't. Get the last one out and the corp falls: the end of your story.`,
      status: left ? `${left} cop${left === 1 ? 'y' : 'ies'} to go` : 'The corp falls',
    };
  }
  return {
    kicker: 'Stop them again',
    end: 'For good',
    text: `The corp is back under a new name. ${LEAKS} more copies out and the corp falls for good.`,
    status: left ? `${left} cop${left === 1 ? 'y' : 'ies'} to go` : 'The corp falls',
  };
}

/** The ending's last card: it has to read as the end of the game (it is, as far as the player knows). */
export function epilogue(ng: number, nemesis: string | null): string[] {
  if (!ng) return [
    'Every feed in the city is running it.',
    nemesis ? `${nemesis} is in cuffs. The towers go dark one floor at a time.` : 'The towers go dark one floor at a time.',
    'For the first night in years, nobody is hunting you.',
  ];
  return [
    'The feeds run it again. This time it sticks.',
    nemesis ? `${nemesis} is in cuffs.` : 'The corp\'s new name comes off the towers.',
    'Nobody is hunting you. Tonight.',
  ];
}

/** The credits that start to roll before the signal is hijacked. */
export function credits(crew: string[], nemesis: string | null): [string, string][] {
  const rows: [string, string][] = [['Starring', crew.join(' · ') || '—']];
  if (nemesis) rows.push(['Arrested', nemesis]);
  rows.push(['Written by', 'Everyone who ran']);
  return rows;
}

/** The corp breaks into the credits: who is talking, and what they say. The lines name New Game+'s two real changes:
 *  the city has picked sides (informers) and your crew is still out there. */
export function hijack(ng: number, nemesis: string | null): { from: string; lines: string[]; slam: string } {
  const first = ng ? 'Again? We rebuilt last time too.' : 'Cute story. We bought the Herald this morning.';
  return {
    from: 'Corp channel',
    lines: [
      first,
      nemesis ? `${nemesis} took the fall. We have plenty more hunters.` : 'New name on the towers. Same hunters.',
      'Half this city reports to us now. Your crew is still out there. So are we.',
    ],
    slam: 'It\'s not over',
  };
}

/** Words the player may see before the twist (everything on the title, the slots, the case file, the unlocks and the
 *  ending's first stage on a first playthrough). Used by the tests to keep New Game+ a surprise. */
export const SPOILERS = /game\s*\+|game plus|ng\s*\+|keep playing|not over|play on/i;

/** How long the credits roll before the corp hijacks them (ms); reduced motion cuts straight in. */
export const TWIST_MS = 2600;
