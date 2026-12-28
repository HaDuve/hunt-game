// The city's language (decision 324): the same line is always the same phrase, about as long as the real one, in a voice that stays.
import { describe, expect, it } from 'vitest';
import { setLang } from './i18n';
import { type Mood, count, personaOf, phraseFor } from './babble';
import { VOICES, type Voice } from './soundSheet';

const KINDS = ['npc', 'hunter', 'rival', 'walker', 'guest', 'runner'] as const, MOODS: Mood[] = ['flat', 'happy', 'grumpy', 'idle', 'search', 'alert'];
describe('a line', () => {
  it('has as many syllables as the real words, near enough', () => {
    expect(['go', 'street', 'hunter', 'nobody', 'here', 'the', '42'].map(count)).toEqual([1, 1, 2, 3, 1, 1, 2]);
    setLang('de');
    expect(['Mülltonne', 'Straße', 'Jäger', 'weg'].map(count)).toEqual([3, 2, 2, 1]);
    setLang('en');
  });
  it('is the same phrase every time, however it is written', () => {
    const who = personaOf('hunter', 1);
    expect(phraseFor('They went this way.', who, 'search')).toBe(phraseFor('they went THIS way!', who, 'search'));
  });
  it('is longer when there is more to say, and fits its bubble', () => {
    for (const kind of KINDS) for (const mood of MOODS) for (let id = 0; id < 4; id++) {
      const who = personaOf(kind, id), secs = (text: string) => phraseFor(text, who, mood)![1];
      expect(secs('Hey.')).toBeLessThan(1.35);
      expect(secs('Have you seen the news? Somebody has been living in the dumpsters behind the station.')).toBeGreaterThan(secs('Hey.'));
      expect(secs('Have you seen the news? Somebody has been living in the dumpsters behind the station.')).toBeLessThan(3);
    }
  });
  it('icons are not spoken', () => { expect(phraseFor('😤 📻 …', personaOf('npc', 3), 'flat')).toBeNull(); });
});
it('hunters have voices nobody else has, and everybody keeps theirs', () => {
  const voices = (kind: (typeof KINDS)[number]) => new Set(Array.from({ length: 20 }, (_, i) => personaOf(kind, i).voice));
  const hunters = voices('hunter'), others = new Set(KINDS.filter((k) => k !== 'hunter').flatMap((k) => [...voices(k)]));
  expect(hunters.size).toBe(3);
  expect([...hunters].filter((v) => others.has(v))).toEqual([]);
  expect([...hunters, ...others].sort()).toEqual((Object.keys(VOICES) as Voice[]).sort());
  expect(personaOf('npc', 5)).toEqual(personaOf('npc', 5));
  expect(personaOf('npc', 1).rate).not.toBe(personaOf('npc', 5).rate);
});
