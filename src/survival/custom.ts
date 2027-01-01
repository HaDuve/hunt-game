// Custom Mode (owner, Dec 2026): you choose what is in your next run. Its settings live on the save (meta.ts `custom`), a run
// takes them along (`setup.custom`), and every rule that can be switched off or turned up asks `rules(s)`. The defaults are the
// two plain days this mode was as Quick play. Story-Mode has everything, at its usual strength. Pure data, no DOM.
import type { PerkKey, RunSetup } from './meta';
import type { Joker } from './jokers';
import type { SkillKey } from './rpg';

export type Custom = {
  /** Days until the backdoor opens, and the key shards it asks for (each in a district of its own). (Saves up to
   *  Jan 2027 have `shards`, 3 unless you touched it: any other number is your own choice and is kept.) */
  days: number; keyShards: number;
  /** The films, the briefing, the news cards and the tips. Without them you start on the street and nothing stops the run. */
  story: boolean;
  /** Hacks, with the shard drafts, the fixers and the keycard that bring them. */
  hacks: boolean;
  /** Mods: earned with feats and taken along, as in Story-Mode. */
  mods: boolean;
  /** XP, level-ups and implants, and how fast XP comes (percent). */
  xp: boolean; xpRate: number;
  /** Side quests: favours for locals, and the crew's jobs when there is XP to pay them with. */
  quests: boolean;
  /** Thirst, hunger and energy, and how fast they run down (percent). */
  needs: boolean; needsRate: number;
  /** Pings on you, and the hours between them. */
  pings: boolean; pingHours: number;
  /** Speedhunts, how many a day at most, and whether they shut every way out. (Saves up to Dec 2026 have
   *  `speedBlocks`, on unless you touched it. It is not read any more, so there too the roads are open until you say so.
   *  They also have `speedPerDay`, 2 unless you touched it: any other number is your own choice and is kept.) */
  speed: boolean; speedDaily: number; speedShuts: boolean;
  /** From how far hunters notice you, and how fast they run in a chase (percent). */
  sight: number; pace: number;
};
type Num = { [K in keyof Custom]: Custom[K] extends number ? K : never }[keyof Custom];
type Bool = Exclude<keyof Custom, Num>;
/** Quick play's rules, with one speedhunt a day: what Custom Mode starts from. */
export const DEFAULT_CUSTOM: Readonly<Custom> = {
  days: 2, keyShards: 1, story: false, hacks: false, mods: false, xp: false, xpRate: 100, quests: true, needs: true, needsRate: 100,
  pings: true, pingHours: 8, speed: true, speedDaily: 1, speedShuts: false, sight: 100, pace: 100,
};
/** Story-Mode: all of it, as designed. */
export const STORY_RULES: Readonly<Custom> = { ...DEFAULT_CUSTOM, days: 2, story: true, hacks: true, mods: true, xp: true };
/** Every slider's ends and step. */
export const CUSTOM_RANGE: Readonly<Record<Num, readonly [min: number, max: number, step: number]>> = {
  days: [1, 7, 1], keyShards: [1, 3, 1], xpRate: [25, 400, 25], needsRate: [25, 300, 25], pingHours: [2, 16, 1], speedDaily: [1, 4, 1],
  sight: [50, 150, 10], pace: [50, 150, 10],
};
/** A value on its slider: inside its ends, on a step. */
export const onRange = (k: Num, v: number): number => { const [a, b, st] = CUSTOM_RANGE[k]; return Math.min(b, Math.max(a, a + Math.round((v - a) / st) * st)); };
/** How many speedhunts a day `speedPerDay` allowed when nobody had touched it. */
export const OLD_SPEED_DAILY = 2;
/** How many shards a run asked for until Jan 2027, and what `shards` said when nobody had touched it. */
export const OLD_SHARDS = 3;
/** Settings as saved, by an older or a newer build or by hand: what is missing or makes no sense is the default. */
export function parseCustom(raw: unknown): Custom {
  const o = (raw && typeof raw === 'object' ? { ...raw } : {}) as Record<string, unknown>, out = { ...DEFAULT_CUSTOM } as Custom;
  if (o.speedDaily === undefined && o.speedPerDay !== OLD_SPEED_DAILY) o.speedDaily = o.speedPerDay;
  if (o.keyShards === undefined && o.shards !== OLD_SHARDS) o.keyShards = o.shards;
  for (const k of Object.keys(DEFAULT_CUSTOM) as (keyof Custom)[]) {
    const v = o[k];
    if (k in CUSTOM_RANGE) { if (typeof v === 'number' && Number.isFinite(v)) out[k as Num] = onRange(k as Num, v); }
    else if (typeof v === 'boolean') out[k as Bool] = v;
  }
  return out;
}
export const sameCustom = (a: Custom, b: Custom) => (Object.keys(DEFAULT_CUSTOM) as (keyof Custom)[]).every((k) => a[k] === b[k]);

type Run = { setup?: Pick<RunSetup, 'custom' | 'hard'> };
/** Is this a Custom Mode run? Runs left behind as Quick play (`hard`) are. */
export const isCustom = (s: Run) => !!(s.setup?.custom || s.setup?.hard);
/** The rules this run is played by. */
export const rules = (s: Run): Readonly<Custom> => s.setup?.custom ?? (s.setup?.hard ? DEFAULT_CUSTOM : STORY_RULES);
/** No films, no briefing, no cards and no tips: the run is never stopped to explain it. */
export const plain = (s: Run) => !rules(s).story;
/** There is something to find besides food and water. */
export const hasLoot = (c: Readonly<Custom>) => c.hacks || c.xp;

// ---------- what does nothing without the part it is about ----------
type Fits<K extends string> = Partial<Record<K, (c: Readonly<Custom>) => boolean>>;
const needs = (c: Readonly<Custom>) => c.needs, hacks = (c: Readonly<Custom>) => c.hacks, xp = (c: Readonly<Custom>) => c.xp;
const pings = (c: Readonly<Custom>) => c.pings, speed = (c: Readonly<Custom>) => c.speed, anyPing = (c: Readonly<Custom>) => c.pings || c.speed;
const HACK_FITS: Fits<Joker> = {
  rations: needs, pills: needs, datatape: xp, focus: xp, implant: xp, decoy: anyPing, regen: (c) => anyPing(c) || c.needs,
  gatecrash: (c) => c.speed && c.speedShuts, scapegoat: speed,
};
const SKILL_FITS: Fits<SkillKey> = {
  camel: needs, nap: needs, grit: needs, synthgut: needs, noise: pings, echo: anyPing, smear: anyPing, nullsig: anyPing, faraday: speed, secondheart: speed,
  mirror: hacks, compiler: hacks, cortex: hacks,
};
const PERK_FITS: Fits<PerkKey> = { bottle: needs, burner: hacks, safehouse: hacks, pockets: hacks, speedhack: hacks, jammer: anyPing, bosstap: speed };
/** The feats you can do in a run at all, by the mod they earn. */
const FEAT_FITS: Fits<PerkKey> = { jammer: pings, pockets: hacks, burner: hasLoot, bosstap: speed };
const fits = <K extends string>(table: Fits<K>, k: K, c: Readonly<Custom>) => table[k]?.(c) ?? true;
export const hackFits = (c: Readonly<Custom>, k: Joker) => fits(HACK_FITS, k, c);
export const skillFits = (c: Readonly<Custom>, k: SkillKey) => fits(SKILL_FITS, k, c);
export const perkFits = (c: Readonly<Custom>, k: PerkKey) => fits(PERK_FITS, k, c);
export const featFits = (c: Readonly<Custom>, k: PerkKey) => fits(FEAT_FITS, k, c);
