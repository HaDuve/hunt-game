// Jokers (shown as hacks since decision 178: one-shot programs you run) as pure data: every name, icon, line of text, group, build tag, rarity and timing in one
// table, so a rebrand or a balance pass touches this file only (owner's QA round, Dec 2026). The rules that make each one
// work live in sim.ts (`useJoker` and the hooks that read `buffOn`). No runtime imports from the sim: rpg.ts and the UI
// read this table too.
import type { Rarity, Tag } from './rpg';
import type { RunSetup } from './meta';
import { hackFits, rules } from './custom';
import { JOKER_NAME } from './names';
import { localize } from './i18n';

/** What a joker is good for, as the hand and the draft group them. */
export type JokerGroup = 'chase' | 'gather' | 'social' | 'hide' | 'parkour' | 'level';
export const JOKER_GROUPS: Record<JokerGroup, { icon: string; name: string }> = localize({
  chase: { icon: '🚨', name: 'Chase' },
  gather: { icon: '🛒', name: 'Supplies' },
  social: { icon: '💬', name: 'Social' },
  hide: { icon: '🫣', name: 'Hiding' },
  parkour: { icon: '🪜', name: 'Parkour' },
  level: { icon: '⭐', name: 'Level-ups' },
});

export type Joker =
  // The first seven (decisions 71–175).
  | 'reveal' | 'decoy' | 'blackout' | 'smoke' | 'scan' | 'safehouse' | 'regen'
  // Chases.
  | 'adrenaline' | 'flashbang' | 'caltrops' | 'scanner'
  // Supplies.
  | 'rations' | 'pills' | 'binmap' | 'stash'
  // Social.
  | 'silver' | 'gift' | 'badge' | 'coffee'
  // Hiding.
  | 'jacket' | 'mask' | 'coldtrail' | 'scout' | 'ticket'
  // Parkour.
  | 'gloves' | 'dronejam' | 'springs'
  // Level-ups.
  | 'datatape' | 'focus' | 'coin' | 'implant'
  // Speedhunts.
  | 'gatecrash' | 'scapegoat';

/** `short`: the card's one-liner. `mins`: how long a timed joker lasts (game minutes); timed ones show in the HUD. */
export type JokerDef = { icon: string; name: string; short: string; text: string; group: JokerGroup; tag: Tag; rarity: Rarity; mins?: number };

export const JOKER_DEFS: Record<Joker, JokerDef> = localize({
  reveal: { icon: '📡', name: JOKER_NAME.reveal, short: 'See every hunter', text: 'See every hunter in this district for 90 min, and hear their radio.', group: 'chase', tag: 'tech', rarity: 0 },
  decoy: { icon: '🎭', name: JOKER_NAME.decoy, short: 'Next ping hits a decoy', text: 'The next ping points here, not at you.', group: 'hide', tag: 'tech', rarity: 1 },
  blackout: { icon: '🌑', name: JOKER_NAME.blackout, short: 'Kill the lights', text: 'Lamps and cams die for 45 min. Hunters see a third as far. Only works after dark.', group: 'hide', tag: 'ghost', rarity: 1 },
  smoke: { icon: '💨', name: JOKER_NAME.smoke, short: 'Ends every chase', text: 'A hijacked drone drops smoke: every chase on you ends, and for a few seconds nobody sees into or through the cloud.', group: 'chase', tag: 'runner', rarity: 1 },
  scan: { icon: 'locate', name: JOKER_NAME.scan, short: 'Pinpoint a shard', text: 'Pinpoint the nearest dead drop, and see and hear hunters for 40 min.', group: 'gather', tag: 'tech', rarity: 1 },
  regen: { icon: '🔋', name: JOKER_NAME.regen, short: 'No pings for 10 h', text: 'Off the grid for 10 h: no ping finds you, and rest works twice as fast.', group: 'hide', tag: 'ghost', rarity: 2 },
  safehouse: { icon: '🏠', name: JOKER_NAME.safehouse, short: 'A bed for the night', text: 'Books a hacked safe flat nearby: hidden, fed and rested by morning.', group: 'hide', tag: 'talker', rarity: 2 },

  adrenaline: { icon: '💉', name: JOKER_NAME.adrenaline, short: 'Sprint and never tire', text: 'For about 5 seconds you run 10% faster and sprinting costs no breath.', group: 'chase', tag: 'runner', rarity: 1, mins: 20 },
  flashbang: { icon: '💥', name: JOKER_NAME.flashbang, short: 'Blind hunters near you', text: 'Strobes every lamp and screen near you: hunters within 14 tiles are blinded for about 1 second and lose you.', group: 'chase', tag: 'runner', rarity: 2 },
  caltrops: { icon: 'spikes', name: JOKER_NAME.caltrops, short: 'Chasers run slower', text: 'For about 8 seconds, hunters chasing you run 25% slower.', group: 'chase', tag: 'runner', rarity: 1, mins: 30 },
  scanner: { icon: '📻', name: JOKER_NAME.scanner, short: 'Hear the hunters\' radio', text: 'For 4 h you hear the hunters\' radio: who saw you, who is cutting you off, where they search.', group: 'chase', tag: 'tech', rarity: 0, mins: 240 },

  rations: { icon: '🥫', name: JOKER_NAME.rations, short: 'Food and water, full', text: 'A delivery drone drops a ration pack: thirst and hunger fill up at once.', group: 'gather', tag: 'runner', rarity: 0 },
  pills: { icon: '💊', name: JOKER_NAME.pills, short: 'Wide awake for 4 h', text: 'Energy fills up, and it doesn\'t drain for 4 h.', group: 'gather', tag: 'runner', rarity: 0, mins: 240 },
  binmap: { icon: '🗑', name: JOKER_NAME.binmap, short: 'Bins always pay', text: 'For 3 h bins are never empty or spoiled, and finds turn up twice as often.', group: 'gather', tag: 'tech', rarity: 1, mins: 180 },
  stash: { icon: '📦', name: JOKER_NAME.stash, short: 'A find: rare or better', text: 'Cracks a crew stash nearby: a find, rare or better, right now.', group: 'gather', tag: 'tech', rarity: 1 },

  silver: { icon: '💬', name: JOKER_NAME.silver, short: 'Chats land more often', text: 'For 2 h chats land 30% more often.', group: 'social', tag: 'talker', rarity: 0, mins: 120 },
  gift: { icon: '🎁', name: JOKER_NAME.gift, short: 'Locals warm to you', text: 'Everyone within 20 tiles likes you a bit more (+1 ♥) and forgets being cross or suspicious.', group: 'social', tag: 'talker', rarity: 1 },
  badge: { icon: '🎫', name: JOKER_NAME.badge, short: 'Nobody calls you in', text: 'For 3 h no local calls the corp on you or recognises you from the alerts.', group: 'social', tag: 'talker', rarity: 1, mins: 180 },
  coffee: { icon: '☕', name: JOKER_NAME.coffee, short: 'Endless patience', text: 'For 2 h everyone you talk to has 2 more patience, and chatting on never annoys them.', group: 'social', tag: 'talker', rarity: 0, mins: 120 },

  jacket: { icon: '🧥', name: JOKER_NAME.jacket, short: 'Your outfit is unknown', text: 'The hunters\' description of your outfit is useless, and for 3 h nothing you do gets it back (hacker gear still shows).', group: 'hide', tag: 'ghost', rarity: 1, mins: 180 },
  mask: { icon: '👁', name: JOKER_NAME.mask, short: 'Hard to pick out', text: 'For 1 h, while disguised, hunters notice you from 40% less far.', group: 'hide', tag: 'ghost', rarity: 1, mins: 60 },
  coldtrail: { icon: '🧊', name: JOKER_NAME.coldtrail, short: 'Wanted stars gone', text: 'Every wanted star drops, and every hunter here forgets any suspicion of you.', group: 'hide', tag: 'ghost', rarity: 2 },
  // 30 real seconds: 120 game minutes at 1× (the drone flies at normal speed only; jokers.test.ts checks it against MIN_PER_SEC).
  scout: { icon: '🚁', name: JOKER_NAME.scout, short: 'Look around by drone', text: 'You sit down, 20% harder to spot, and fly a drone over the streets for 30 seconds.', group: 'hide', tag: 'tech', rarity: 1, mins: 120 },
  ticket: { icon: '🚇', name: JOKER_NAME.ticket, short: 'Ride the metro freely', text: 'For 4 h a forged ticket opens every metro barrier, and no inspector can catch you.', group: 'hide', tag: 'ghost', rarity: 0, mins: 240 },

  gloves: { icon: '🧤', name: JOKER_NAME.gloves, short: 'Climb five times as fast', text: 'For 3 h you climb ladders five times as fast.', group: 'parkour', tag: 'runner', rarity: 0, mins: 180 },
  dronejam: { icon: '🛸', name: JOKER_NAME.dronejam, short: 'No drones on the roofs', text: 'For 3 h roof heat stays at zero: no drone comes for you up there.', group: 'parkour', tag: 'tech', rarity: 1, mins: 180 },
  springs: { icon: '👟', name: JOKER_NAME.springs, short: 'More breath to sprint', text: 'Tunes your stride for 3 h: half again as much breath, and it comes back twice as fast.', group: 'parkour', tag: 'runner', rarity: 0, mins: 180 },

  datatape: { icon: '📼', name: JOKER_NAME.datatape, short: 'XP, right now', text: 'Street XP worth most of a level, right now.', group: 'level', tag: 'tech', rarity: 0 },
  focus: { icon: '🧠', name: JOKER_NAME.focus, short: 'Double XP for 2 h', text: 'For 2 h every XP gain counts double.', group: 'level', tag: 'tech', rarity: 1, mins: 120 },
  coin: { icon: '🍀', name: JOKER_NAME.coin, short: '+3 Luck for 4 h', text: 'For 4 h you have 3 more Luck: rarer finds and rarer implants.', group: 'level', tag: 'tech', rarity: 1, mins: 240 },
  gatecrash: { icon: '🛂', name: JOKER_NAME.gatecrash, short: 'Pass every roadblock', text: 'In a speedhunt: for 1 h roadblocks, metro and vans let you through. The next ping still finds you, and all hunters follow.', group: 'chase', tag: 'runner', rarity: 1, mins: 60 },
  scapegoat: { icon: '🎯', name: JOKER_NAME.scapegoat, short: 'They hunt someone else', text: 'In a speedhunt: tells you who it is after. If it is you, it hunts another hacker instead.', group: 'hide', tag: 'ghost', rarity: 2 },
  implant: { icon: '💠', name: JOKER_NAME.implant, short: 'An implant pick, epic+', text: 'An implant pick right now, epic or better.', group: 'level', tag: 'tech', rarity: 3 },
});

/** Every joker, in table order (names live in names.ts, decision 178). */
export const ALL_JOKERS = Object.keys(JOKER_DEFS) as Joker[];
/** The hacks against a speedhunt: in the pool once one has got you (meta.ts `speedKit`). */
export const SPEED_JOKERS: Joker[] = ['gatecrash', 'scapegoat'];
/** The random pool for the starting joker, drafts and finds. The safehouse only comes with its perk. */
export const JOKERS: Joker[] = ALL_JOKERS.filter((j) => j !== 'safehouse' && !SPEED_JOKERS.includes(j));
/** The hacks this run can turn up: in Custom Mode none that are about something you left out. */
export const hackPool = (setup: Pick<RunSetup, 'speedKit' | 'custom' | 'hard'>): Joker[] => { const c = rules({ setup }); return (setup.speedKit ? [...JOKERS, ...SPEED_JOKERS] : JOKERS).filter((j) => hackFits(c, j)); };
/** The starting joker comes from the first seven only: a fresh run opens the way it always has. */
export const START_JOKERS: Joker[] = ['reveal', 'decoy', 'blackout', 'smoke', 'scan', 'regen'];
export const JOKER_INFO: Record<Joker, { icon: string; name: string; text: string }> = JOKER_DEFS;

/** How often each rarity turns up in a draft or a find, before Luck (each point of Luck lifts every tier above common). */
export const JOKER_WEIGHT = [3, 2, 1, 0.5] as const;
/** Pick `n` different jokers from `pool`, weighted by rarity and lifted by `luckK` (rpg.ts: LUCK_STEP ** Luck). */
export function drawJokers(pool: readonly Joker[], n: number, luckK: number, rand: () => number): Joker[] {
  const left = pool.slice(), out: Joker[] = [];
  const w = (j: Joker) => { const r = JOKER_DEFS[j].rarity; return JOKER_WEIGHT[r] * (r ? luckK : 1); };
  while (out.length < n && left.length) {
    let x = rand() * left.reduce((a, j) => a + w(j), 0), i = 0;
    for (; i < left.length - 1; i++) { x -= w(left[i]); if (x < 0) break; }
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}

/** Timed jokers in play: until when each one lasts (game minutes). */
export type Buffs = Partial<Record<Joker, number>>;
export const buffOn = (s: { t: number; buffs?: Buffs }, j: Joker) => s.t < (s.buffs?.[j] ?? 0);
/** Timed jokers still running and their minutes left, soonest to end first. */
export const activeBuffs = (s: { t: number; buffs?: Buffs }) =>
  (Object.entries(s.buffs ?? {}) as [Joker, number][]).filter(([, u]) => u > s.t).map(([j, u]) => ({ j, left: Math.ceil(u - s.t) })).sort((a, b) => a.left - b.left);

/** Numbers the rules read (the text above says the same). */
export const JOKER_FX = {
  adrenaline: { speed: 1.1 },
  flashbang: { range: 14, blind: 5 },
  caltrops: { slow: 0.75 },
  binmap: { loot: 2 },
  silver: { odds: 0.3 },
  gift: { range: 20 },
  coffee: { patience: 2 },
  mask: { notice: 0.6 },
  /** `speed`: tiles a game minute at full push. `ease`: game minutes to get up to it. */
  scout: { notice: 0.8, speed: 4, ease: 1.2 },
  gloves: { k: 0.2 },
  springs: { breath: 1.5, recover: 2 },
  datatape: { level: 0.75 },
  focus: { xp: 2 },
  coin: { luck: 3 },
};
