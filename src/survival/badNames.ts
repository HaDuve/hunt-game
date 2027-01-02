// Names that can't stand on the shared leaderboard (decision 378): slurs, sexual words and Nazi codes, English and German. The
// game says so while you type, and the backend shows a neutral name instead, also for runs posted long ago. It is short on
// purpose: what it misses, a player reports.

/** Found anywhere in a name, whatever stands between the letters. Long enough not to hide in a harmless word. */
const INSIDE = ['nigger', 'nigga', 'faggot', 'fuck', 'bitch', 'whore', 'hitler', 'siegheil', 'childporn', 'kinderporn', 'porno', 'pornhub', 'blowjob',
  'vagina', 'pussy', 'wichser', 'hurensohn', 'fotze', 'arschloch', 'schlampe', 'missgeburt', 'kanake', 'schwuchtel', 'vergewaltig', 'judensau', 'pedophil', 'paedophil', 'asshole', 'dickhead', 'killyourself'];
/** Only as a word of its own: inside others they are harmless (Scunthorpe, Dickens, Essex, therapist). */
const WORDS = ['cunt', 'dick', 'cock', 'cum', 'rape', 'rapist', 'fag', 'fags', 'slut', 'sex', 'porn', 'penis', 'tits', 'titten', 'nazi', 'nazis', 'kike', 'spic', 'coon', 'chink', 'tranny', 'retard', 'spast', 'spasti',
  'neger', 'hure', 'nutte', 'fick', 'ficken', 'ficker', 'fotzen', 'shit', 'scheisse', 'arsch', 'kkk', '1488', 'kys', 'zigeuner'];
const LEET: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };
const plain = (x: string) => x.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss');
const leet = (x: string) => x.replace(/[013457]/g, (c) => LEET[c]);

export function badName(x: string): boolean {
  const p = plain(x), tight = leet(p).replace(/[^\p{L}]/gu, '');
  // A letter held down ("fuuuck") counts once or twice, never a pair that is simply spelled so: Nigeria is a country.
  const held = [tight, tight.replace(/(.)\1{2,}/gu, '$1'), tight.replace(/(.)\1{2,}/gu, '$1$1')];
  if (INSIDE.some((w) => held.some((h) => h.includes(w)))) return true;
  const words = p.split(/[^\p{L}\p{N}]+/u);
  return [...words, ...words.map(leet), tight].some((w) => WORDS.includes(w));
}

/** What the board shows instead of a name that was reported or can't stand there. The same run always gets the same one. */
export const neutralName = (id: number) => `Hacker ${1000 + (Math.abs(Math.trunc(id)) % 9000)}`;
