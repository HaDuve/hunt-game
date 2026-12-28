// The city's language (decision 324): one word is always the same word, the rhythm follows the real line, and every voice can play it.
import { describe, expect, it } from 'vitest';
import { setLang } from './i18n';
import { MOST, count, personaOf, plan, tracks, wordFor } from './babble';

const flat = personaOf('npc', 3);
describe('words', () => {
  it('the same word is always the same, however it is written', () => {
    expect(wordFor('Hunter')).toEqual(wordFor('hunter!'));
    expect(wordFor('dumpster')).not.toEqual(wordFor('hunter'));
  });
  it('have as many syllables as the real one, near enough', () => {
    expect(['go', 'street', 'hunter', 'nobody', 'here', 'the', '42'].map(count)).toEqual([1, 1, 2, 3, 1, 1, 2]);
    setLang('de');
    expect(['Mülltonne', 'Straße', 'Jäger', 'weg'].map(count)).toEqual([3, 2, 2, 1]);
    setLang('en');
    expect(wordFor('nobody')).toHaveLength(3);
  });
});
describe('a line', () => {
  it('goes up at the end of a question and down at the end of a statement', () => {
    const end = (text: string) => { const q = plan(text, flat, 'flat').said.at(-1)!; return q.to / q.from; };
    expect(end('Where did they go?')).toBeGreaterThan(1.1);
    expect(end('They went this way.')).toBeLessThan(0.95);
  });
  it('fits its bubble, however long it is, in every mood', () => {
    for (const mood of ['flat', 'happy', 'grumpy', 'idle', 'search', 'alert'] as const) for (let id = 0; id < 12; id++) {
      const p = plan('Have you seen the news? They say somebody has been living in the dumpsters behind the station, and nobody knows who it is.', personaOf('hunter', id), mood);
      expect(p.said.length).toBeLessThanOrEqual(MOST);
      expect(p.secs).toBeLessThan(3.4);
    }
  });
  it('icons are not spoken', () => { expect(plan('😤 📻 …', flat, 'flat')).toMatchObject({ said: [], secs: 0 }); });
  it('everything it moves goes forward in time and stays playable', () => {
    for (const text of ['All quiet.', 'They can\'t be far.', 'Weg. Vergiss es.', 'Hey! Stop right there!', 'Hm…', 'A']) {
      const p = plan(text, flat, 'search'), tr = tracks(p, flat);
      for (const pts of [tr.pitch, ...tr.forms, tr.voice, tr.hiss]) {
        for (let i = 1; i < pts.length; i++) expect(pts[i][0]).toBeGreaterThan(pts[i - 1][0]);
        for (const [at, v] of pts) { expect(Number.isFinite(at) && Number.isFinite(v)).toBe(true); expect(at).toBeGreaterThanOrEqual(0); }
      }
      expect(tr.voice.at(-1)![1]).toBe(0);
      expect(Math.min(...tr.pitch.map((q) => q[1]))).toBeGreaterThan(50);
    }
  });
});
it('hunters have low voices, everybody keeps theirs', () => {
  const pitch = (kind: 'hunter' | 'npc' | 'rival') => Array.from({ length: 20 }, (_, i) => personaOf(kind, i).pitch);
  expect(Math.max(...pitch('hunter'))).toBeLessThan(125);
  expect(Math.min(...pitch('rival'))).toBeGreaterThan(145);
  expect(new Set(pitch('npc').map(Math.round)).size).toBeGreaterThan(12);
  expect(personaOf('npc', 5)).toEqual(personaOf('npc', 5));
});
