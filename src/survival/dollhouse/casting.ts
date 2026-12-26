// Who plays whom: every kind of person in the city as one real body in its clothes and gear, and which of them someone is.
import type { Appearance } from '../meta';
import type { Look } from '../figure';
import { HACKERS, citizenOf, hackerOf } from '../cast';
import { CORPS } from './corps';
import { CREW, type Cast } from './crew';
import { CROWD, GUESTS, guestOf, type Pair } from './crowd';
import { Fit, tuck } from './fit';
import { dressed, type Scan } from './folk';
import { held } from './people';
import { Sculpt } from './sculpt';
import { STAFF, uniform } from './staff';

type Sex<K extends string> = `${K}F` | `${K}M`;
export type Folk = keyof typeof CREW | keyof typeof CORPS | Sex<keyof typeof CROWD> | Sex<keyof typeof GUESTS> | Sex<keyof typeof STAFF>;
const both = (o: Record<string, Pair>) => Object.entries(o).flatMap(([k, p]) => [[`${k}F`, p.f], [`${k}M`, p.m]] as [string, Cast][]);
export const CAST = Object.fromEntries([...Object.entries(CREW), ...Object.entries(CORPS), ...both(CROWD), ...both(GUESTS), ...both(STAFF)]) as Record<Folk, Cast>;
export const FOLKS = Object.keys(CAST) as Folk[];
/** People at work: what they carry they put down when they walk off. */
export const AT_WORK: ReadonlySet<Folk> = new Set(both(STAFF).map(([k]) => k as Folk));

/** A woman or a man: set with the name (meta.ts); in older saves, by the length of the hair. */
export const womanly = (a?: Appearance) => a?.fem ?? (!!a && a.len > 1 && !a.beard);
/** Which model someone is. `seed` stands in for people nobody has described. Pure. */
export function castOf(look: Look, o: { app?: Appearance; hood?: string; nemesis?: boolean }, seed = 0): Folk {
  if (look === 'hacker') return HACKERS[hackerOf(o.hood)].key;
  if (look === 'hunter') return o.nemesis ? 'marshal' : 'hunter';
  const sex = (o.app ? womanly(o.app) : seed < 0.5) ? 'F' : 'M';
  if (o.app?.work === 'guest') return `${guestOf(o.app)}${sex}`;
  return o.app?.work ? `${uniform(o.app.work)}${sex}` : `${citizenOf(look, o.app)?.key ?? 'office'}${sex}`;
}
/** The whole model: the person, their gear, and whatever a hand can hold (not a hunter's: those hold rifles). Built at the current level of detail (clay.ts `withDetail`). */
export function build(k: Folk, s: Scan) {
  const c = CAST[k], g = new Sculpt(), f = new Fit(s); c.gear?.(g, f); if (!(k in CORPS)) g.toy(() => held(g));
  const all = dressed(s, g); if (c.tuck !== undefined) tuck(all.a.position, s.bone, s.n, f.brow, c.tuck); return all;
}
