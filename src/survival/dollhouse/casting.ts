// Who plays whom: every kind of person in the city as one real body in its clothes and gear, and which of them someone is.
import type { Appearance } from '../meta';
import type { Look } from '../figure';
import { HACKERS, citizenOf, hackerOf, ownHead, type Hacker } from '../cast';
import { CORPS, UNMASKED } from './corps';
import { CREW, type Cast } from './crew';
import { CROWD, GUESTS, guestOf, type Pair } from './crowd';
import { Fit, tuck } from './fit';
import { dressed, type FolkKey, type Scan } from './folk';
import { B, SLOT, held } from './people';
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
/** The hackers who are women: an outfit fits the body its wearer has. */
const HER: ReadonlySet<Hacker['key']> = new Set(['oracle', 'moth']);
/** Which model someone is (in an outfit, what they wear from the neck down: `ownHead` in cast.ts says whose head goes on it). `seed` stands in for people nobody has described. Pure. */
export function castOf(look: Look, o: { app?: Appearance; hood?: string; nemesis?: boolean }, seed = 0): Folk {
  if (look === 'hacker') return HACKERS[hackerOf(o.hood)].key;
  if (look === 'hunter') return o.nemesis ? 'marshal' : 'hunter';
  const own = ownHead(look, o), sex = (own ? HER.has(own.key) : o.app ? womanly(o.app) : seed < 0.5) ? 'F' : 'M';
  if (o.app?.work === 'guest') return `${guestOf(o.app)}${sex}`;
  return o.app?.work ? `${uniform(o.app.work)}${sex}` : `${citizenOf(look, o.app)?.key ?? 'office'}${sex}`;
}
/** The whole model: the person, their gear, and whatever a hand can hold (not a hunter's: those hold rifles). Built at the current level of detail (clay.ts `withDetail`). */
export function build(k: Folk, s: Scan) {
  const c = CAST[k], g = new Sculpt(), f = new Fit(s); c.gear?.(g, f); if (!(k in CORPS)) g.toy(() => held(g));
  const all = dressed(s, g); if (c.tuck !== undefined) tuck(all.a.position, s.bone, s.n, f.brow, c.tuck); return all;
}
/** The triangles of a whole model that are its head (hair, throat and all that is worn on it), or everything else: a new index over the same
 *  vertices. So your own head goes on whatever body an outfit has. Both halves keep a strip of throat, for no two collars end at the same height. */
export function cut({ a, index }: { a: { aBone: ArrayLike<number>; aSlot: ArrayLike<number>; aUv: ArrayLike<number>; position: ArrayLike<number> }; index: Uint32Array }, half: 'head' | 'body') {
  const real = (i: number, slot: number) => a.aUv[i * 3 + 2] > 0 && a.aSlot[i] === slot, hair = (i: number) => real(i, SLOT.hair), up = (i: number, from: number) => a.aBone[i] === B.head || hair(i) || (real(i, SLOT.skin) && a.position[i * 3 + 1] > from);
  const out: number[] = [];
  for (let t = 0; t < index.length; t += 3) { const q = [index[t], index[t + 1], index[t + 2]]; if (half === 'head' ? q.every((i) => up(i, THROAT[0])) : !q.some(hair) && !q.every((i) => up(i, THROAT[1]))) out.push(...q); }
  return new Uint32Array(out);
}
/** Where a head's own throat starts and where a body's ends, figure units. */
const THROAT = [21.3, 22] as const;
/** The faces under the corp's helmets, for portraits of named officers. By hair, as the officer's look says it: men with none, short or a beard, women with a bob or long. */
const FACES = { bare: ['robeM', 'workM', 'chefM'], short: ['sleevesM', 'waiterM', 'pressM'], beard: ['clerkM'], bob: ['pressF', 'vestF', 'teeF'], long: ['clerkF', 'longF', 'hoodieF'] } as const satisfies Record<string, readonly FolkKey[]>;
/** Whose face an officer has: always the same one for the same look. A bald one goes by skin alone, for nothing else tells them apart. Pure. */
export function faceOf(a: Appearance): FolkKey {
  if (womanly(a)) { const q = FACES[a.len > 2 ? 'long' : 'bob']; return q[(a.skin + a.hair) % 3]; }
  return a.beard ? FACES.beard[0] : a.len ? FACES.short[(a.skin + a.hair) % 3] : FACES.bare[a.skin % 3];
}
/** One half of a scanned person: the head with its bare neck, or everything else. */
function half(s: Scan, head: boolean): Scan {
  const up = (i: number) => s.bone[i] === B.head || (s.slot[i] === SLOT.skin && s.pos[i * 3 + 1] > COLLAR), idx: number[] = [];
  for (let t = 0; t < s.idx.length; t += 3) if ([0, 1, 2].every((j) => up(s.idx[t + j])) === head) idx.push(s.idx[t], s.idx[t + 1], s.idx[t + 2]);
  return { ...s, idx: new Uint32Array(idx) };
}
/** Where a bare neck goes under the armour's collar, figure units. */
const COLLAR = 20.4;
/** An officer's body from the neck down, in full kit, and the head that goes on it. */
export function unmasked(body: Scan, face: Scan) {
  const g = new Sculpt(); UNMASKED.gear!(g, new Fit(body));
  return { body: dressed(half(body, false), g), head: dressed(half(face, true), new Sculpt()) };
}
