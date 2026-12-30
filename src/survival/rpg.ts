// The run's reward layer (decision 170): street XP and level-ups, run-only skills with rarities and tag sets, the cover
// streak, close calls, chase grades, Luck, crew contracts and the live score. Pure data and rules, no DOM; `sim.ts`
// calls in at the moments that pay. It keeps its own dice (`rpg.rng`), so none of this reshuffles a run's seed.
import type { Hunter, Need, SimState } from './sim';
import { type Joker, JOKER_DEFS, JOKER_FX, buffOn } from './jokers';
import { quickPlay, type FeatStat, type PerkKey } from './meta';
import { SKILL_NAME } from './names';
import type { Pos } from './world';
import { getLang, t, localize } from './i18n';

export type Tag = 'ghost' | 'runner' | 'talker' | 'tech';
export const TAGS: Record<Tag, { icon: string; name: string; two: string; four: string }> = localize({
  ghost: { icon: '👻', name: 'Ghost', two: 'Close calls pay half again', four: 'Disguised, hunters notice you from 10% less far' },
  runner: { icon: '👟', name: 'Runner', two: '+4% speed while chased', four: 'Losing a chase drops a wanted star' },
  talker: { icon: '💬', name: 'Talker', two: '+1 patience in every chat', four: 'Friendly and neutral locals never refuse a chat' },
  tech: { icon: '📟', name: 'Tech', two: '+1 Luck', four: '30 min more between pings; a jack-in calls no ping' },
});
/** Tiers of anything rolled: skills on a level-up, loot from bins, drops and terminals. `mult` scales a stat implant's
 *  strength; from Rare up a card is more often a one-of-a-kind implant that changes a rule (owner QA, Dec 2026:
 *  "picking an epic skill should feel like being overpowered, playing another game"). */
export const RARITY = localize([
  { name: 'Common', mult: 1, weight: 70 },
  { name: 'Rare', mult: 2, weight: 22 },
  { name: 'Epic', mult: 3, weight: 6.5 },
  { name: 'Legendary', mult: 5, weight: 1.5 },
] as const);
export type Rarity = 0 | 1 | 2 | 3;
/** Level-up offers roll on their own, stingier odds than loot (owner QA, Dec 2026: "make epic levelup skills more
 *  rare"): an epic or legendary card turns up about half as often as on the loot table, and an offer holds at most one
 *  of them unless a prototype boost asked for epic or better. Before Luck about one offer in nine shows one (was one in
 *  four and a half); at Luck 5 about one in four (was two in five). */
export const OFFER_WEIGHT = [76, 20, 3.2, 0.8] as const;
/** Each point of Luck multiplies the odds of every tier above common. */
export const LUCK_STEP = 1.25;
/** How often a card of each tier is a one-of-a-kind implant of that tier (else a stat implant at that tier's strength). */
export const UNIQUE_CHANCE = [0, 0.5, 0.8, 1] as const;

const pct = (v: number) => `${Math.round(v * 100)}${getLang() === 'de' ? '\u00a0%' : '%'}`;
const num = (v: number) => (Math.round(v * 10) / 10).toString();
/** The numbers the one-of-a-kind implants' rules read (their card text says the same). */
export const IMPLANT_FX = {
  afterimage: { blind: 5 },
  shadow: { notice: 0.35 },
  synthgut: { floor: 30 },
  forager: { loot: 2 },
  reflex: { slow: 0.7 },
  breaker: { blind: 3 },
  kingpin: { odds: 0.3 },
  camo: { still: 0.5 },
  phantom: { notice: 0.6, close: 3 },
  lazarus: { blind: 10 },
  overclock: { speed: 1.25 },
  midas: { xp: 2 },
};
function uniq(icon: string, key: UniqueKey, tag: Tag, tier: Rarity, line: string): SkillDef {
  const rule = localize({ line });
  return { icon, name: SKILL_NAME[key], tag, per: 1, cap: 1, tier, text: () => rule.line };
}
/** Stat implants: stack up to a cap, any tier. */
export type StatKey = 'face' | 'cool' | 'crowd' | 'lungs' | 'camel' | 'charm' | 'luck' | 'noise' | 'quick' | 'scav' | 'slip' | 'gossip' | 'hands' | 'wind'
  | 'nap' | 'cache' | 'grip' | 'heat' | 'smear' | 'mirror' | 'grit' | 'warm' | 'thermal';
/** One-of-a-kind implants: offered only at their tier, held once, each bends one rule of the game. */
export type UniqueKey =
  // Rare: a rule of yours, bent.
  | 'afterimage' | 'smokegland' | 'forager' | 'shadow' | 'cortex' | 'synthgut' | 'mirrorn' | 'policeband' | 'secondheart'
  // Epic: a rule of theirs, broken.
  | 'camo' | 'reflex' | 'breaker' | 'compiler' | 'chameleon' | 'kingpin' | 'echo' | 'faraday'
  // Legendary: another game.
  | 'nullsig' | 'phantom' | 'lazarus' | 'godeye' | 'overclock' | 'midas' | 'hypno';
export type SkillKey = StatKey | UniqueKey;
/** Run-only implants: `per` is the effect of one common pick (rarer picks count for more), `cap` the most it can add up to.
 *  `tier` marks a one-of-a-kind implant (per = cap = 1): it only turns up on a card of that rarity. */
export type SkillDef = { icon: string; name: string; tag: Tag; per: number; cap: number; tier?: Rarity; text: (v: number) => string };
export const SKILLS: Record<SkillKey, SkillDef> = localize({
  face: { icon: '🫥', name: SKILL_NAME.face, tag: 'ghost', per: 0.06, cap: 0.3, text: (v) => t('Disguised, hunters notice you from {0} less far', pct(v)) },
  cool: { icon: '🧊', name: SKILL_NAME.cool, tag: 'ghost', per: 0.3, cap: 1.5, text: (v) => t('Suspicion fades {0} faster', pct(v)) },
  crowd: { icon: '🫂', name: SKILL_NAME.crowd, tag: 'ghost', per: 1.5, cap: 6, text: (v) => t('Crowd cover reaches {0} tiles further', num(v)) },
  heat: { icon: '🌡', name: SKILL_NAME.heat, tag: 'ghost', per: 0.2, cap: 1, text: (v) => t('Wanted stars cool off {0} faster', pct(v)) },
  lungs: { icon: '🫁', name: SKILL_NAME.lungs, tag: 'runner', per: 0.03, cap: 0.12, text: (v) => t('+{0} speed', pct(v)) },
  camel: { icon: '🐪', name: SKILL_NAME.camel, tag: 'runner', per: 0.1, cap: 0.5, text: (v) => t('Thirst and hunger drain {0} slower', pct(v)) },
  slip: { icon: '🧈', name: SKILL_NAME.slip, tag: 'runner', per: 0.5, cap: 2, text: (v) => t('A grab takes {0} min longer', num(v)) },
  wind: { icon: 'wind', name: SKILL_NAME.wind, tag: 'runner', per: 0.25, cap: 1, text: (v) => t('+{0} breath for sprinting', pct(v)) },
  nap: { icon: '😴', name: SKILL_NAME.nap, tag: 'runner', per: 0.25, cap: 1, text: (v) => t('Sleep and rest refill energy {0} faster', pct(v)) },
  grip: { icon: '🦎', name: SKILL_NAME.grip, tag: 'runner', per: 0.12, cap: 0.48, text: (v) => t('Climbs are {0} quicker', pct(v)) },
  grit: { icon: '🩸', name: SKILL_NAME.grit, tag: 'runner', per: 0.25, cap: 1, text: (v) => t('Running on empty, you hold out {0} longer before you collapse', pct(v)) },
  charm: { icon: '😎', name: SKILL_NAME.charm, tag: 'talker', per: 0.08, cap: 0.32, text: (v) => t('Chats land {0} more often', pct(v)) },
  gossip: { icon: '👂', name: SKILL_NAME.gossip, tag: 'talker', per: 0.4, cap: 1.6, text: (v) => t('Rumours {0} more likely', pct(v)) },
  quick: { icon: '🎭', name: SKILL_NAME.quick, tag: 'talker', per: 0.15, cap: 0.6, text: (v) => t('After something odd, hunters stop staring {0} sooner', pct(v)) },
  warm: { icon: '🫶', name: SKILL_NAME.warm, tag: 'talker', per: 0.5, cap: 2, text: (v) => t('+{0} patience in every chat', num(v)) },
  luck: { icon: '🍀', name: SKILL_NAME.luck, tag: 'tech', per: 1, cap: 5, text: (v) => t('+{0} Luck', num(v)) },
  noise: { icon: 'jammer', name: SKILL_NAME.noise, tag: 'tech', per: 15, cap: 75, text: (v) => t('{0} min more between pings', Math.round(v)) },
  scav: { icon: '🧲', name: SKILL_NAME.scav, tag: 'tech', per: 0.4, cap: 1, text: (v) => t('Bins come up empty or spoiled {0} less often', pct(v)) },
  hands: { icon: '🧤', name: SKILL_NAME.hands, tag: 'tech', per: 0.25, cap: 1, text: (v) => t('Jack-ins and lifts are {0} quicker', pct(v)) },
  cache: { icon: '🧠', name: SKILL_NAME.cache, tag: 'tech', per: 0.08, cap: 0.4, text: (v) => t('+{0} XP from everything', pct(v)) },
  smear: { icon: '📡', name: SKILL_NAME.smear, tag: 'tech', per: 0.15, cap: 0.6, text: (v) => t('Pings land {0} vaguer', pct(v)) },
  mirror: { icon: '💽', name: SKILL_NAME.mirror, tag: 'tech', per: 0.1, cap: 0.4, text: (v) => t('{0} chance a hack you run isn\'t burned', pct(v)) },
  thermal: { icon: '🛸', name: SKILL_NAME.thermal, tag: 'tech', per: 0.15, cap: 0.6, text: (v) => t('Roof heat builds {0} slower: drones come later', pct(v)) },

  // ----- Rare: a rule of yours, bent -----
  afterimage: uniq('👻', 'afterimage', 'ghost', 1, `Lose a chase and every hunter here stays blind to you for ${IMPLANT_FX.afterimage.blind} min`),
  smokegland: uniq('💨', 'smokegland', 'runner', 1, 'The first time each day you\'re spotted, a smoke cloud bursts at your feet'),
  forager: uniq('🗑', 'forager', 'tech', 1, 'Bins are never empty or spoiled, and finds turn up twice as often'),
  shadow: uniq('🌑', 'shadow', 'ghost', 1, `At night, hunters notice you from ${pct(IMPLANT_FX.shadow.notice)} less far`),
  cortex: uniq('🧮', 'cortex', 'tech', 1, '+1 hack slot, and a fresh hack loads on your deck every dawn'),
  synthgut: uniq('🥫', 'synthgut', 'runner', 1, `Thirst and hunger never drop below ${IMPLANT_FX.synthgut.floor}%`),
  mirrorn: uniq('🪞', 'mirrorn', 'talker', 1, 'Every chat you land warms them twice as much: friends in one, loyal in two'),
  policeband: uniq('📻', 'policeband', 'tech', 1, 'You always hear the hunters\' radio'),
  secondheart: uniq('🫀', 'secondheart', 'runner', 1, 'During a speedhunt, sprinting costs no breath'),
  // ----- Epic: a rule of theirs, broken -----
  camo: uniq('🫣', 'camo', 'ghost', 2, 'Disguised and standing still, no hunter can notice you at all'),
  reflex: uniq('⚡', 'reflex', 'runner', 2, `Hunters chasing you run ${pct(1 - IMPLANT_FX.reflex.slow)} slower`),
  breaker: uniq('💥', 'breaker', 'runner', 2, `Once a day a grab fails: you twist free, they reel for ${IMPLANT_FX.breaker.blind} min and the chase is over`),
  compiler: uniq('💠', 'compiler', 'tech', 2, 'Hacks you run recompile 6 h later instead of burning'),
  chameleon: uniq('🧥', 'chameleon', 'ghost', 2, 'Hunters can never hold a description of your outfit (hacker gear still shows)'),
  kingpin: uniq('👑', 'kingpin', 'talker', 2, `No local ever calls the corp on you, and chats land ${pct(IMPLANT_FX.kingpin.odds)} more often`),
  echo: uniq('🎭', 'echo', 'tech', 2, 'Every other ping hits a ghost echo of you somewhere else in the district'),
  faraday: uniq('mesh', 'faraday', 'tech', 2, 'Every other speedhunt ping on you finds nothing'),
  // ----- Legendary: another game -----
  nullsig: uniq('🔋', 'nullsig', 'tech', 3, 'No ping ever finds you again'),
  phantom: uniq('👁', 'phantom', 'ghost', 3, `Disguised, hunters notice you from ${pct(IMPLANT_FX.phantom.notice)} less far, and close calls pay triple`),
  lazarus: uniq('☠', 'lazarus', 'runner', 3, `The first time you're grabbed, you aren't: every hunter here is blinded for ${IMPLANT_FX.lazarus.blind} min and your stars drop`),
  godeye: uniq('🦅', 'godeye', 'tech', 3, 'You see every hunter in the district, always, and hear their radio'),
  overclock: uniq('🔥', 'overclock', 'runner', 3, `+${pct(IMPLANT_FX.overclock.speed - 1)} speed, and sprinting never costs breath`),
  midas: uniq('🪙', 'midas', 'talker', 3, 'Double XP, and every find is rare or better'),
  hypno: uniq('🌀', 'hypno', 'talker', 3, 'Every chat lands, and nobody you talk to ever runs out of patience'),
});
export const SKILL_KEYS = Object.keys(SKILLS) as SkillKey[];
/** The stacking implants, and the one-of-a-kind ones by tier. */
export const STAT_KEYS = SKILL_KEYS.filter((k) => !SKILLS[k].tier) as StatKey[];
export const UNIQUE_KEYS = SKILL_KEYS.filter((k) => SKILLS[k].tier) as UniqueKey[];
/** The implants against a speedhunt: on offer once one has got you (meta.ts `speedKit`). */
export const SPEED_IMPLANTS: UniqueKey[] = ['secondheart', 'faraday'];
export const isUnique = (k: SkillKey): k is UniqueKey => !!SKILLS[k].tier;
/** What tag each perk and joker counts toward. */
export const PERK_TAG: Partial<Record<PerkKey, Tag>> = { bottle: 'runner', burner: 'tech', safehouse: 'talker', gobag: 'ghost', pockets: 'tech', streetsmarts: 'talker', lightfeet: 'runner', jammer: 'tech', transit: 'ghost', hobo: 'ghost', speedhack: 'tech', bosstap: 'tech' };
export const JOKER_TAG = Object.fromEntries(Object.entries(JOKER_DEFS).map(([j, d]) => [j, d.tag])) as Record<Joker, Tag>;

export type Offer = { key: SkillKey; rarity: Rarity };
/** One thing for the screen to celebrate: a pop, a sound, a buzz. The sim only queues them. */
export type RpgFx = {
  n: number;
  kind: 'xp' | 'close' | 'grade' | 'level' | 'loot' | 'cover' | 'coverLost' | 'contract' | 'set' | 'need' | 'lockdown';
  /** XP gained, a need's gain, tiles (close call), the new level or pips. */
  v?: number; at?: Pos; text?: string; tier?: Rarity; need?: Need;
  /** A close call: how near the hunter came (tiles). */
  near?: number;
  /** What paid the XP (for tuning reports). */
  src?: string;
};
export type ContractKey = 'close' | 'chat' | 'friend' | 'look' | 'bin' | 'travel' | 'lose' | 'jack' | 'cover' | 'rumour';
export const CONTRACTS: Record<ContractKey, { icon: string; need: number[]; text: (n: number) => string }> = {
  close: { icon: '👻', need: [2, 3, 4], text: (n) => t('Slip past {0} hunters unnoticed', n) },
  chat: { icon: '💬', need: [3, 4, 6], text: (n) => t('Talk to {0} people', n) },
  friend: { icon: '🤝', need: [1, 1, 2], text: (n) => (n === 1 ? t('Make a friend') : t('Make {0} friends', n)) },
  look: { icon: '🧥', need: [1, 2, 2], text: (n) => (n === 1 ? t('Change your look') : t('Change your look {0} times', n)) },
  bin: { icon: '🗑️', need: [2, 3, 4], text: (n) => t('Search {0} bins', n) },
  travel: { icon: '🚇', need: [1, 2, 2], text: (n) => (n === 1 ? t('Reach another district') : t('Cross {0} district lines', n)) },
  lose: { icon: '💨', need: [1, 1, 2], text: (n) => (n === 1 ? t('Lose a chase') : t('Lose {0} chases', n)) },
  jack: { icon: '📟', need: [1, 1, 2], text: (n) => (n === 1 ? t('Jack in at a terminal') : t('Jack in {0} times', n)) },
  cover: { icon: '🎭', need: [3, 4, 5], text: (n) => t('Hold cover ×{0}', n) },
  rumour: { icon: '📶', need: [1, 1, 2], text: (n) => (n === 1 ? t('Hear a rumour') : t('Hear {0} rumours', n)) },
};
export type Contract = { key: ContractKey; need: number; have: number; done: boolean };

export type Rpg = {
  rng: number;
  /** XP toward the next level, the level, and every point ever earned this run. */
  xp: number; level: number; earned: number;
  /** Level-ups not yet spent, the three skills on offer for the next one, and what you hold (summed strength). */
  picks: number; offer: Offer[] | null; skills: Partial<Record<SkillKey, number>>;
  /** Legendary loot can make the next offer epic or better. */
  boost?: number;
  /** Once-a-day and once-a-run implants that already fired: the day they fired (0: the run's one use). */
  spent?: Partial<Record<UniqueKey, number>>;
  /** Pings so far, for the 🎭 echo implant's every other one. */
  pings?: number;
  /** In-character game minutes banked toward the cover streak. */
  cover: number;
  /** Close calls in the making per hunter (nearest they got, last seen), and when each hunter can pay again. */
  near: Record<number, { min: number; t: number }>; closeAt: Record<number, number>;
  /** Tag sets already announced (`ghost2`, `tech4`…). */
  sets: string[];
  /** Today's crew contracts, the day they are for, and whether the all-three bonus was paid. */
  contracts: Contract[]; contractDay: number; bonusPaid?: boolean;
  /** Tallies for the debrief and the board, and what the feats count (meta.ts FEATS). */
  stats: { close: number; nearest: number; grades: string[]; loot: number[]; jacks: number; contracts: number; deals: number; vaults: number } & Partial<Record<FeatStat, number>>;
  fx: RpgFx[]; fxN: number;
  /** When the last level-up or bonus pick landed (game minutes), and mundane deeds repeated lately (count, last time). */
  leveledAt?: number; wear?: Partial<Record<XpSrc, { n: number; t: number }>>;
  /** The lockdown finale has begun. */
  lockdown?: boolean;
  /** Fixers per district (npc id), and the day of the last trade in each. */
  fixers?: Record<number, number>; deals?: Record<string, number>;
};

/** XP each deed pays (owner QA, Dec 2026: "levelups are roughly happening every 30 seconds", risky and cool things pay
 *  more than mundane and easy ones). Mundane deeds (`MUNDANE`) pay little and wear off when repeated; risky ones
 *  (`RISKY`, plus close calls and chase grades) pay most, and only they ride the cover streak. */
export const XP = { chat: 3, friend: 10, loyal: 20, look: 4, rumour: 10, door: 90, speedhunt: 120, shard: 180, dawn: 70, jack: 100, contract: 45, deal: 5, vault: 1, lift: 160, heist: 120, tape: 40, sell: 80, proto: 120, arcade: 15 };
export type XpSrc = keyof typeof XP | 'close' | 'grade' | 'datatape';
export const MUNDANE: readonly XpSrc[] = ['chat', 'friend', 'loyal', 'look', 'vault', 'deal', 'rumour'];
export const RISKY: readonly XpSrc[] = ['close', 'grade', 'jack', 'lift', 'heist', 'shard'];
/** The same mundane deed again within `window` game minutes pays `k` as much as the time before (chat after chat, climb
 *  after climb: the fifth pays a sixteenth). */
export const WEAR = { window: 120, k: 0.5 };
/** Level pacing: XP a level takes (a steady climb), the fewest game minutes between two level-ups (120 = 30 real s at
 *  1×; XP keeps banking meanwhile, up to a full bar), and how much of the next level's bar a big gain may fill. One
 *  gain never pays more than one level-up. */
export const LEVEL = { first: 40, step: 25, gap: 120, carry: 1 };
/** XP a level takes. */
export const levelNeed = (level: number) => LEVEL.first + LEVEL.step * (level - 1);
/** The cover streak's XP boost on risky deeds: each pip above ×1 adds this much (×5 cover pays ×2). */
export const COVER_XP = 0.25;
export const COVER = { step: 90, max: 5, luckAt: 5 };
export const CLOSE = { range: 9, clear: 13, lost: 4, cool: 90, xp: [25, 75] as const, perfect: 3 };
export const GRADES = ['C', 'B', 'A', 'S'] as const;
export const GRADE_XP = [25, 55, 100, 170];
export const SCORE = { day: 400, shard: 600, win: 3000, level: 50 };
/** Quick play pays no XP, so its score counts hours on the run, shards and close calls; an escape pays on top, and more the less
 *  you were spotted on the way. The backend takes no more than a run without levels can score in Story-Mode (quickPlay.test.ts). */
export const QUICK_SCORE = { hour: 25, shard: 600, close: 50, closeMost: 20, win: 3000, unseen: 1000, spotted: 100 };

export function newRpg(seed: number): Rpg {
  return {
    rng: (seed ^ 0x5eed1e55) >>> 0, xp: 0, level: 1, earned: 0, picks: 0, offer: null, skills: {}, cover: 0, near: {}, closeAt: {}, sets: [],
    contracts: [], contractDay: 0, stats: { close: 0, nearest: 99, grades: [], loot: [0, 0, 0, 0], jacks: 0, contracts: 0, deals: 0, vaults: 0 }, fx: [], fxN: 0,
  };
}
/** The reward layer's own dice. */
export function rpgRand(rp: Rpg): number {
  rp.rng = (rp.rng + 0x9e3779b9) >>> 0;
  let tm = rp.rng;
  tm = Math.imul(tm ^ (tm >>> 16), 0x21f0aaad);
  tm = Math.imul(tm ^ (tm >>> 15), 0x735a2d97);
  return ((tm ^ (tm >>> 15)) >>> 0) / 4294967296;
}
export function fx(s: SimState, e: Omit<RpgFx, 'n'>) {
  const rp = s.rpg;
  if (!rp) return;
  rp.fx.push({ ...e, n: ++rp.fxN });
  if (rp.fx.length > 40) rp.fx.splice(0, rp.fx.length - 40);
}

// ---------- skills, tags, luck ----------
/** How strong a skill is right now (0 without it). */
export const skill = (s: SimState, k: SkillKey): number => Math.min(SKILLS[k].cap, s.rpg?.skills[k] ?? 0);
/** Do you hold this one-of-a-kind implant. */
export const implant = (s: { rpg?: Rpg }, k: UniqueKey): boolean => !!s.rpg?.skills[k];
/** The once-a-day and once-a-run implants: has it fired already (`day` for once a day, 0 for once a run). */
export const spent = (s: SimState, k: UniqueKey, day: number) => (s.rpg?.spent?.[k] ?? -1) >= day;
export function spend(s: SimState, k: UniqueKey, day: number) { const rp = s.rpg; if (rp) (rp.spent ??= {})[k] = day; }
export function tagCount(s: SimState, tag: Tag): number {
  const rp = s.rpg;
  if (!rp) return 0;
  return SKILL_KEYS.filter((k) => rp.skills[k] && SKILLS[k].tag === tag).length + (s.perks ?? []).filter((p) => PERK_TAG[p] === tag).length;
}
/** Is a tag set lit: `n` is 2 or 4. */
export const hasSet = (s: SimState, tag: Tag, n: 2 | 4) => tagCount(s, tag) >= n;
export const coverMult = (s: SimState) => 1 + Math.min(COVER.max - 1, Math.floor((s.rpg?.cover ?? 0) / COVER.step));
export const luck = (s: SimState) => skill(s, 'luck') + (hasSet(s, 'tech', 2) ? 1 : 0) + (coverMult(s) >= COVER.luckAt ? 1 : 0) + (buffOn(s, 'coin') ? JOKER_FX.coin.luck : 0);
/** Roll a tier: Luck lifts everything above common; `min` is a floor (dead drops and terminals pay better). `weights`
 *  defaults to the loot table; level-up offers pass `OFFER_WEIGHT`. */
export function rollRarity(s: SimState, min: Rarity = 0, weights: readonly number[] = RARITY.map((r) => r.weight)): Rarity {
  const rp = s.rpg;
  if (!rp) return min;
  const k = Math.pow(LUCK_STEP, luck(s));
  const w = weights.map((wt, i) => (i < min ? 0 : wt * (i ? k : 1)));
  let x = rpgRand(rp) * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { x -= w[i]; if (x < 0) return i as Rarity; }
  return 3;
}
function announceSets(s: SimState) {
  const rp = s.rpg!;
  for (const tag of Object.keys(TAGS) as Tag[]) for (const n of [2, 4] as const) {
    const id = `${tag}${n}`;
    if (hasSet(s, tag, n) && !rp.sets.includes(id)) { rp.sets.push(id); fx(s, { kind: 'set', text: `${TAGS[tag].icon} ${TAGS[tag].name} ×${n}: ${n === 2 ? TAGS[tag].two : TAGS[tag].four}`, v: n }); }
  }
}

// ---------- XP and level-ups ----------
/** How much one XP point of `src` is worth right now: the cover streak lifts risky deeds, repeats wear mundane ones down. */
export function xpWorth(s: SimState, src?: XpSrc): number {
  const rp = s.rpg;
  if (!rp || !src) return 1;
  if (RISKY.includes(src)) return 1 + COVER_XP * (coverMult(s) - 1);
  if (!MUNDANE.includes(src)) return 1;
  const w = rp.wear?.[src];
  return w && s.t - w.t < WEAR.window ? Math.pow(WEAR.k, w.n) : 1;
}
/** Pay XP for something done at `at`. `src` names the deed (see `XP`): it decides the cover boost and the wear. Returns
 *  what was paid. */
export function gainXp(s: SimState, base: number, at?: Pos, text?: string, kind: RpgFx['kind'] = 'xp', extra: Partial<RpgFx> = {}): number {
  const rp = s.rpg;
  if (!rp || s.result || quickPlay(s)) return 0;
  const src = extra.src as XpSrc | undefined;
  const v = Math.round(base * xpWorth(s, src) * (buffOn(s, 'focus') ? JOKER_FX.focus.xp : 1) * (1 + skill(s, 'cache')) * (implant(s, 'midas') ? IMPLANT_FX.midas.xp : 1));
  if (src && MUNDANE.includes(src)) {
    const w = (rp.wear ??= {})[src];
    rp.wear[src] = { n: w && s.t - w.t < WEAR.window ? w.n + 1 : 1, t: s.t };
  }
  if (v <= 0) return 0;
  rp.xp += v; rp.earned += v;
  fx(s, { kind, v, at: { ...(at ?? s.runner.pos) }, text, ...extra });
  settleLevel(s);
  return v;
}
/** Pay a deed's XP from the table. */
export const earn = (s: SimState, src: keyof typeof XP, at?: Pos, text?: string) => gainXp(s, XP[src], at, text, 'xp', { src });
/** Turn a full bar into a level-up, at most one at a time and not sooner than `LEVEL.gap` after the last; the rest of a
 *  big gain carries over only in part. Runs on every gain and every tick, so a bar that filled during the gap pays out
 *  when it ends. */
export function settleLevel(s: SimState) {
  const rp = s.rpg;
  if (!rp || s.result) return;
  const need = levelNeed(rp.level);
  if (rp.xp < need) return;
  if (rp.leveledAt !== undefined && s.t - rp.leveledAt < LEVEL.gap) { rp.xp = need; return; }
  rp.xp = Math.min(rp.xp - need, Math.round(LEVEL.carry * levelNeed(rp.level + 1)));
  rp.level++; rp.picks++; rp.leveledAt = s.t;
  fx(s, { kind: 'level', v: rp.level });
}
/** Do hacks you run always come back (Burner deck perk, Self-compiling deck implant)? */
export const hacksRecharge = (s: SimState) => s.perks.includes('burner') || implant(s, 'compiler');
/** Implants that would do nothing in this run: once your hacks never burn, the ones that stop them burning; once no ping
 *  finds you or sprinting is free, the ones that do the same for a speedhunt only. */
const pointless = (s: SimState, k: SkillKey) => ((k === 'mirror' || k === 'compiler') && hacksRecharge(s))
  || (k === 'faraday' && implant(s, 'nullsig')) || (k === 'secondheart' && implant(s, 'overclock'));
/** Not yours to find yet. */
const lockedImplant = (s: SimState, k: UniqueKey) => SPEED_IMPLANTS.includes(k) && !s.setup.speedKit;
/** The three implants on offer for the next banked level-up (rolled once, kept until you pick). Each card rolls a tier
 *  first (on `OFFER_WEIGHT`); from Rare up it is often a one-of-a-kind implant of that tier you don't hold yet, else a
 *  stat implant at that tier's strength. No implant shows twice in one offer, nor more than one epic-or-better card,
 *  and none that would do nothing in this run. */
export function skillOffer(s: SimState): Offer[] | null {
  const rp = s.rpg;
  if (!rp || rp.picks <= 0) return null;
  if (rp.offer) return rp.offer;
  const out: Offer[] = [];
  const floor: Rarity = rp.boost ? 2 : 0;
  const draw = <K extends SkillKey>(pool: K[]): K | null => (pool.length ? pool[Math.floor(rpgRand(rp) * pool.length)] : null);
  const free = (k: SkillKey) => !out.some((o) => o.key === k) && !pointless(s, k);
  while (out.length < 3) {
    let rarity = rollRarity(s, floor, OFFER_WEIGHT);
    // At most one epic-or-better card per ordinary offer: a second one comes down to rare.
    if (!floor && rarity >= 2 && out.some((o) => o.rarity >= 2)) rarity = 1;
    let key: SkillKey | null = null;
    if (rarity > 0 && rpgRand(rp) < UNIQUE_CHANCE[rarity]) key = draw(UNIQUE_KEYS.filter((k) => SKILLS[k].tier === rarity && !rp.skills[k] && !lockedImplant(s, k) && free(k)));
    if (!key) {
      const open = STAT_KEYS.filter((k) => free(k) && (rp.skills[k] ?? 0) < SKILLS[k].cap - 1e-9);
      key = draw(open.length ? open : STAT_KEYS.filter(free));
    }
    if (!key) break;
    out.push({ key, rarity: isUnique(key) ? SKILLS[key].tier! : rarity });
  }
  if (rp.boost) rp.boost--;
  rp.offer = out;
  return out;
}
/** What a pick adds: a stat implant's step at its tier's strength, a one-of-a-kind implant all of itself. */
const pickAdds = (o: Offer) => (isUnique(o.key) ? 1 : SKILLS[o.key].per * RARITY[o.rarity].mult);
export function pickSkill(s: SimState, i: number): Offer | null {
  const rp = s.rpg, o = skillOffer(s)?.[i];
  if (!rp || !o) return null;
  const k = SKILLS[o.key];
  rp.skills[o.key] = Math.min(k.cap, (rp.skills[o.key] ?? 0) + pickAdds(o));
  rp.picks--; rp.offer = null;
  announceSets(s);
  return o;
}
/** Skill ranks (decision 179): one rank per common pick's worth, up to the skill's cap, so every skill has a visible
 *  path with a top. A rarer pick climbs more than one rank. Rank `max` only once the cap is actually reached. */
export const skillMax = (k: SkillKey) => Math.ceil(SKILLS[k].cap / SKILLS[k].per - 1e-9);
export function skillRank(k: SkillKey, v: number): number {
  const d = SKILLS[k], max = skillMax(k);
  if (v <= 0) return 0;
  if (v >= d.cap - 1e-9) return max;
  return Math.min(max - 1, Math.max(1, Math.round(v / d.per)));
}
/** Where a card's pick takes its skill on the path: from, to, and the top. */
export function offerRank(s: SimState, o: Offer) {
  const k = SKILLS[o.key], cur = s.rpg?.skills[o.key] ?? 0;
  return { from: skillRank(o.key, cur), to: skillRank(o.key, Math.min(k.cap, cur + pickAdds(o))), max: skillMax(o.key) };
}
/** A tag's path: set bonuses light at these counts; the last is the top. */
export const SET_AT = [2, 4] as const;
export const setTier = (n: number): 0 | 1 | 2 => (n >= SET_AT[1] ? 2 : n >= SET_AT[0] ? 1 : 0);
export const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI'] as const;
/** What a skill card says it will add, and what you would then hold. */
export const offerText = (s: SimState, o: Offer) => {
  const k = SKILLS[o.key];
  return k.text(Math.min(k.cap, (s.rpg?.skills[o.key] ?? 0) + pickAdds(o)));
};

// ---------- cover streak ----------
/** Staying in character banks minutes toward the streak; anything odd, or a chase, drops it to ×1. */
export function runCover(s: SimState, dt: number, ctx: { ooc: boolean; chased: boolean; paused: boolean }) {
  const rp = s.rpg;
  if (!rp || quickPlay(s)) return;
  settleLevel(s);
  const before = coverMult(s);
  if (ctx.ooc || ctx.chased) {
    if (before > 1) fx(s, { kind: 'coverLost', v: before });
    rp.cover = 0;
    return;
  }
  if (ctx.paused) return;
  rp.cover = Math.min(COVER.step * COVER.max, rp.cover + dt);
  const now = coverMult(s);
  if (now > before) { fx(s, { kind: 'cover', v: now }); bump(s, 'cover', now, true); }
}

// ---------- close calls ----------
/** A hunter who could see you came close and walked on without making you. Called once per hunter per tick. */
export function closeCall(s: SimState, h: Hunter, d: number, sees: boolean) {
  const rp = s.rpg;
  if (!rp) return;
  const e = rp.near[h.id];
  if (h.mode === 'chase' || h.suspicion >= 100) { delete rp.near[h.id]; return; }
  if (sees && d <= CLOSE.range) {
    if (s.t >= (rp.closeAt[h.id] ?? 0)) rp.near[h.id] = { min: Math.min(e?.min ?? 99, d), t: s.t };
    return;
  }
  if (!e) return;
  if (d < CLOSE.clear && s.t - e.t < CLOSE.lost) return;
  delete rp.near[h.id];
  rp.closeAt[h.id] = s.t + CLOSE.cool;
  const k = 1 - Math.min(1, e.min / CLOSE.range);
  const base = (CLOSE.xp[0] + (CLOSE.xp[1] - CLOSE.xp[0]) * k) * (hasSet(s, 'ghost', 2) ? 1.5 : 1) * (implant(s, 'phantom') ? IMPLANT_FX.phantom.close : 1);
  rp.stats.close++; rp.stats.nearest = Math.min(rp.stats.nearest, e.min);
  gainXp(s, base, s.runner.pos, e.min <= CLOSE.perfect ? 'perfect' : undefined, 'close', { near: Math.round(e.min * 10) / 10, src: 'close' });
  bump(s, 'close');
}

// ---------- chase grades ----------
/** Grade a chase you lost: how near they got and how long it ran. 0 = C … 3 = S. */
export function chaseGrade(near: number, mins: number): number {
  const close = near <= 3 ? 3 : near <= 6 ? 2 : near <= 12 ? 1 : 0;
  const long = mins >= 40 ? 2 : mins >= 15 ? 1 : 0;
  return Math.max(0, Math.min(3, close + long - 1));
}
export function gradeChase(s: SimState, near: number, mins: number): number {
  const rp = s.rpg;
  if (!rp) return 0;
  const g = chaseGrade(near, mins);
  rp.stats.grades.push(GRADES[g]);
  gainXp(s, GRADE_XP[g], s.runner.pos, GRADES[g], 'grade', { src: 'grade' });
  bump(s, 'lose');
  return g;
}

// ---------- crew contracts ----------
export const CONTRACTS_PER_DAY = 3;
/** Deal the day's three jobs (the crew radios them at the start and at every dawn). */
export function dealContracts(s: SimState, day: number) {
  const rp = s.rpg;
  if (!rp || rp.contractDay === day) return;
  rp.contractDay = day; rp.bonusPaid = false;
  const pool = (Object.keys(CONTRACTS) as ContractKey[]);
  rp.contracts = [];
  if (quickPlay(s)) return;
  const tierOf = Math.min(2, day - 1);
  while (rp.contracts.length < CONTRACTS_PER_DAY && pool.length) {
    const key = pool.splice(Math.floor(rpgRand(rp) * pool.length), 1)[0];
    rp.contracts.push({ key, need: CONTRACTS[key].need[tierOf], have: 0, done: false });
  }
}
/** Something a contract counts just happened. `absolute` sets the tally (cover pips) instead of adding one. */
export function bump(s: SimState, key: ContractKey, v = 1, absolute = false) {
  const rp = s.rpg;
  if (!rp) return;
  for (const c of rp.contracts) {
    if (c.key !== key || c.done) continue;
    c.have = absolute ? Math.max(c.have, v) : c.have + v;
    if (c.have < c.need) continue;
    c.done = true; rp.stats.contracts++;
    fx(s, { kind: 'contract', text: `${CONTRACTS[key].icon} ${CONTRACTS[key].text(c.need)}` });
    // The day's last job pays the bonus pick instead of XP, so it never lands on top of a level-up of its own.
    if (!rp.bonusPaid && rp.contracts.every((x) => x.done)) { rp.bonusPaid = true; rp.picks++; rp.leveledAt = s.t; fx(s, { kind: 'level', v: rp.level, text: 'bonus' }); }
    else earn(s, 'contract');
  }
}
export const contractText = (c: Contract) => CONTRACTS[c.key].text(c.need);

// ---------- score ----------
/** The run's score, live: every XP point, plus days survived, shards, levels and the escape. */
export function runScore(s: SimState): number {
  const rp = s.rpg;
  if (!rp) return 0;
  const start = s.setup?.startAt ?? 8 * 60;
  if (quickPlay(s)) {
    const Q = QUICK_SCORE, won = s.result?.kind === 'win', all = (s.setup.days ?? 0) * 24, seen = s.log.filter((e) => e.kind === 'spotted').length;
    return (won ? all : Math.min(all, Math.max(0, Math.floor((s.t - start) / 60)))) * Q.hour + s.runner.clues * Q.shard + Math.min(Q.closeMost, rp.stats.close) * Q.close
      + (won ? Q.win + Math.max(0, Q.unseen - Q.spotted * seen) : 0);
  }
  const days = Math.max(0, Math.floor((s.t - start) / (24 * 60)));
  return rp.earned + days * SCORE.day + s.runner.clues * SCORE.shard + (rp.level - 1) * SCORE.level + (s.result?.kind === 'win' ? SCORE.win : 0);
}
/** What the board and the debrief show of a run. */
export function runSummary(s: SimState) {
  const rp = s.rpg;
  return {
    score: runScore(s), level: rp?.level ?? 1, close: rp?.stats.close ?? 0, nearest: rp && rp.stats.nearest < 99 ? rp.stats.nearest : null,
    best: rp?.stats.grades.slice().sort((a, b) => GRADES.indexOf(b as never) - GRADES.indexOf(a as never))[0] ?? null,
    contracts: rp?.stats.contracts ?? 0, jacks: rp?.stats.jacks ?? 0, won: s.result?.kind === 'win',
  };
}
