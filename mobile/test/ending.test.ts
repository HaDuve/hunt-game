// The long-term goal and the ending's words (decision 182): New Game+ stays a surprise until the corp hijacks the credits.
import { describe, expect, it } from 'vitest';
import { SPOILERS, credits, epilogue, goalCopy, goalNodes, hijack } from '../src/ui/ending';
import { LEAKS } from '../../src/survival/meta';

describe('the goal track', () => {
  it('is three copies then the end; the next copy to get out is marked, done ones carry the escapee\'s hoodie', () => {
    expect(goalNodes([])).toEqual([{ kind: 'copy', state: 'next' }, { kind: 'copy', state: 'todo' }, { kind: 'copy', state: 'todo' }, { kind: 'end', state: 'todo' }]);
    expect(goalNodes([{ hood: 4 }, { hood: 2 }])).toEqual([{ kind: 'copy', state: 'done', hood: 4 }, { kind: 'copy', state: 'done', hood: 2 }, { kind: 'copy', state: 'next' }, { kind: 'end', state: 'todo' }]);
    const full = goalNodes([{ hood: 1 }, { hood: 2 }, { hood: 3 }]);
    expect(full).toHaveLength(LEAKS + 1);
    expect(full.at(-1)).toEqual({ kind: 'end', state: 'done' });
  });
  it('before the first ending the goal is the end of the game; after it, the corp is back', () => {
    expect(goalCopy(0, 1)).toMatchObject({ kicker: 'Stop the corporation', end: 'The end', status: '2 copies to go' });
    expect(goalCopy(0, 2).status).toBe('1 copy to go');
    expect(goalCopy(0, 0).text).toMatch(/end of your story/);
    expect(goalCopy(1, 0)).toMatchObject({ kicker: 'Stop them again', end: 'For good' });
  });
});

describe('New Game+ is a surprise (decision 182)', () => {
  it('nothing a first playthrough reads before the twist names it', () => {
    for (let n = 0; n <= LEAKS; n++) for (const v of Object.values(goalCopy(0, n))) expect(v).not.toMatch(SPOILERS);
    for (const l of [...epilogue(0, 'Vex'), ...epilogue(0, null)]) expect(l).not.toMatch(SPOILERS);
    for (const [k, v] of credits(['Wren', 'Moth', 'Kite'], 'Vex')) expect(`${k} ${v}`).not.toMatch(SPOILERS);
  });
  it('the ending reads as an ending: nobody is hunting you; the credits name the crew and who got arrested', () => {
    expect(epilogue(0, 'Vex').join(' ')).toMatch(/Vex is in cuffs.*nobody is hunting you/);
    expect(credits(['Wren', 'Moth'], 'Vex')).toEqual([['Starring', 'Wren · Moth'], ['Arrested', 'Vex'], ['Written by', 'Everyone who ran']]);
  });
  it('the hijack is the twist: the corp talks, the nemesis took the fall, and it is not over', () => {
    const h = hijack(0, 'Vex');
    expect(h.lines[0]).toMatch(/bought the Herald/);
    expect(h.lines[1]).toMatch(/Vex took the fall/);
    expect(h.slam).toMatch(SPOILERS);
    // A later cycle knows it has happened before.
    expect(hijack(1, null).lines[0]).toMatch(/Again/);
  });
});
