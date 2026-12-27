// The fixer's blind trade (decision 225): you choose which hack to hand over, a reel spins, and only then do you see what
// you got. A rarer hack pulls better prizes. This file is the table: prizes, odds and words. sim.ts rolls and pays out,
// Game runs the reel (mobile/src/game/game.ts), Trade.tsx draws it.
import { localize } from './i18n';
import { JOKERS, JOKER_DEFS, type Joker } from './jokers';
import type { Rarity } from './rpg';

export const PRIZES = ['meal', 'slate', 'up', 'shard', 'implant', 'dud'] as const;
export type Prize = (typeof PRIZES)[number];
/** A trade on the table: who with, and once the hack is handed over, what it became. */
export type Trade = {
  npc: number;
  gave?: Joker;
  prize?: Prize;
  /** `up`: the better hack you got. */
  got?: Joker;
  /** The hack was still live: it calls a ping. */
  traced?: boolean;
};

/** How often each prize turns up, by the rarity of the hack you give (common, rare, epic, legendary). A prize you have
 *  no use for (a meal on a full stomach, a clean slate without a star) drops out and the rest share its place. */
export const PRIZE_WEIGHT: Record<Exclude<Prize, 'dud'>, readonly [number, number, number, number]> = {
  meal: [40, 16, 4, 0],
  slate: [21, 20, 15, 10],
  up: [25, 24, 20, 0],
  shard: [12, 32, 26, 30],
  implant: [2, 8, 35, 60],
};
/** The empty box is rolled on its own, so it never gets likelier when other prizes drop out. */
export const DUD: readonly [number, number, number, number] = [0.15, 0.1, 0.05, 0];
/** A legendary hack already is an implant pick (proto.exe), so the implant prize pays two for it. */
export const implantsFor = (gave?: Joker) => (gave && JOKER_DEFS[gave].rarity === 3 ? 2 : 1);
/** How often the hack you gave was still live, and how soon the ping follows (minutes). */
export const TRACE = { odds: 1 / 3, ping: 20 };

/** The hacks one rarity up that you don't hold yet. */
export const betterHacks = (gave: Joker, held: readonly Joker[], pool: readonly Joker[] = JOKERS) => pool.filter((j) => JOKER_DEFS[j].rarity === JOKER_DEFS[gave].rarity + 1 && !held.includes(j));
/** What the reel can stop on, with its chance, given what is any use to you right now. */
export function prizeOdds(gave: Joker, useful: (p: Prize) => boolean): { p: Prize; k: number }[] {
  const r = JOKER_DEFS[gave].rarity, out = PRIZES.flatMap((p) => (p === 'dud' || !PRIZE_WEIGHT[p][r] || !useful(p) ? [] : [{ p: p as Prize, k: PRIZE_WEIGHT[p][r] }]));
  const sum = out.reduce((a, x) => a + x.k, 0), dud = sum ? DUD[r] : 1;
  return [...out.map((x) => ({ p: x.p, k: (x.k / sum) * (1 - dud) })), { p: 'dud' as Prize, k: dud }];
}

/** How each prize looks on the reel, what it's called and what the fixer says as it lands. `tier`: how loud the landing is
 *  (a rarity; -1 for the empty box). A better hack goes by its own icon, name and rarity. */
export const PRIZE: Record<Prize, { icon: string; tier: -1 | Rarity; name: string; text: string; says: string }> = localize({
  meal: { icon: 'soup', tier: 0, name: 'A hot meal', text: 'Food and water full, and a clean outfit.', says: 'Eat. You look terrible.' },
  slate: { icon: 'erase', tier: 1, name: 'Clean slate', text: 'Wanted stars gone. Hunters forget your outfit.', says: 'You were never here.' },
  up: { icon: 'hack', tier: 1, name: 'A better hack', text: '', says: 'Somebody left this with me.' },
  shard: { icon: 'shard', tier: 2, name: 'A shard', text: 'Marked on your map.', says: 'You did not get this from me.' },
  implant: { icon: 'implant', tier: 3, name: 'A prototype implant', text: 'Pick one now, epic or better.', says: 'It fell off a corp truck.' },
  dud: { icon: 'box', tier: -1, name: 'An empty box', text: 'Nothing in it.', says: 'It was full yesterday.' },
});
/** What the fixer says about the hack you hold out, by its rarity: the only hint at what it may bring. */
export const EYES = localize([
  'That old thing? Fine, hand it over.',
  'Not bad. People ask for this one.',
  'Where did you get this?',
  'Put that away. No, wait. Give it to me.',
]);
/** How loud a rolled trade lands: a better hack counts as its own rarity. */
export const tradeTier = (tr: Trade): -1 | Rarity => (tr.got ? JOKER_DEFS[tr.got].rarity : PRIZE[tr.prize ?? 'dud'].tier);
