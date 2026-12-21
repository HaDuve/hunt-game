// Real-time survival sim for a city of districts. Pure TS, no DOM: the UI calls tick(state, gameMinutes).
// Only the district you're in is simulated in detail; the rest of the city waits for you.
import { HUNTER_KITS } from './cast';
import { Appearance, type Favours, HOODS, PerkKey, RunSetup, Trait, hunterName, newCorps, personName, randomLook, rngOf } from './meta';
import { ALLOWED, BOSS, ELITE_RANK, HABITS, LINES, ROOKIE, SKILLS, SKILL_K, type CorpSkill, rankName, type Habit, type Rank, type Reads, bossOrder, fill, kitFor, topHabit } from './ranks';
import { NIGHT, faceOf, inBeam, lightAt, lightRange, nightK, sweepWant, torchOn } from './night';
import { STARTER, buildCity } from './city';
import { PIGEONS, fedFlock, scareFlock } from './pigeons';
import { CARRY, PURSUIT, SEARCH, type Prediction, type HuntRole, assignBackup, backupSlots, cutoffPoint, predict, searchPoint, searchRadius } from './pursuit';
import { TRANSIT, Walker, crowdFor, pocketBehind, pocketEnd, stepWalker, wayIn, wayOut } from './transit';
import { RIDE, TRAFFIC, VEH, type Person, type Traffic, type Vehicle, bayCurb, curbBeside, doorOf as carDoor, fillTraffic, parkedAt, rearStep, rideIn, rideOut, stepTraffic, trafficDice, under, vehicleAt, vehicleHides } from './traffic';
import { hash as hash3 } from './props';
import { CAT, DECK } from './names';
import { IMPLANT_FX, LUCK_STEP, XP, bump, closeCall, implant, spend, spent, dealContracts, fx as rfx, gainXp, gradeChase, hasSet, levelNeed, luck, newRpg, rollRarity, rpgRand, runCover, skill, type Rarity, type Rpg } from './rpg';
import { CITY, District, EDGE, GATES, SUBWAY, Side, gateArrival, gateAt, gateDepth, gateStreet } from './city';
import { Cell, DIRS8, Grid, INDOOR, Pos, SCALE, SOLID, VIEW, cellOf, centre, dist, doorFacing, eq, roomDoorCell, stepLength } from './world';
import { ROOF, islandAt, leapRoute, nearestLadder, roofFov, roofsOf, seesAcross, type Roofs } from './roofs';
import { SMOKE, type SmokeCloud, smokeBlocks, smokeGone } from './smoke';
import { type Buffs, type Joker, JOKERS, JOKER_DEFS, JOKER_FX, JOKER_INFO, START_JOKERS, buffOn, drawJokers } from './jokers';
import { t, N_, localize, lower } from './i18n';

// ---------- tuning ----------
export const START = 8 * 60; // day 1, 08:00
export const SURVIVE_DAYS = 4;
export const DAY = 24 * 60;
/** Game minutes per real second at 1× speed. */
export const MIN_PER_SEC = 8;
export const SPEED = { runner: 1.2, npc: 0.8, patrol: 0.9, investigate: 1.1, chase: 1.0 }; // tiles per game minute (chase 0.9 → 1.0: decision 149)
/** In a chase everyone in it runs: you and every chasing hunter move this much faster (playtest feedback). */
export const CHASE_RUN = 1.25;
/** Game minutes for each need to drain from full to empty while awake. */
/** Thirst and hunger last twice as long as in decision 148 (decision 149: they went red too fast in real time); energy
 *  stays tied to the day/night cycle, so you still need a bed every night. */
export const DRAIN = { thirst: 30 * 60, hunger: 45 * 60, energy: 30 * 60 };
/** Energy per game hour asleep. */
export const SLEEP_GAIN = { rough: 12, couch: 18 };
/** What each person can spare per day (rolled once, restocked every morning at 06:00). */
export const STOCK = { food: [0, 2], water: [0, 1], couch: [0, 1] } as const;
export const RESTOCK_HOUR = 6;
/** On the walk to someone's couch you look like their guest: hunters notice you at this fraction of the usual range. */
export const ESCORT_NOTICE = 0.5;
/** A couch night ends at this hour; a stay of COUCH_NIGHT+ hours refills every need. */
export const COUCH_WAKE = 7;
export const COUCH_NIGHT = 4;
/** Longest walk home with a host (game minutes); after that they hail a cab for the rest. */
export const ESCORT_MAX = 150;
/** A host's place is 3–5 city blocks (3×3 cells) from where they offer the couch (decision 75). */
export const HOME_BLOCKS = [3, 5] as const;
/** Game minutes you survive with a need at zero. */
export const LETHAL: Record<Need, number> = { thirst: 6 * 60, hunger: 24 * 60, energy: 48 * 60 };
/** Walking speed multiplier while a need is at zero (they stack). */
export const EMPTY_SLOW: Record<Need, number> = { thirst: 0.85, hunger: 0.9, energy: 0.8 };
/** Each empty need makes you look rough: hunters notice your disguise from this much further. */
export const EMPTY_NOTICE = 0.25;
export const REACH = 6; // tiles: close enough to interact
export const DISGUISED_RANGE = 13; // hunters only notice a disguised runner this close
/** Once hunters know your outfit (a hunter saw you, or a local described you), they pick it out this much farther away, until you change clothes. */
export const OUTFIT = { known: 1.15 };
export const MEMORY = 240; // game minutes an NPC remembers you
export const CLUES = 3;
/** Radius of the rumoured area drawn around each clue (doubled from 24: playtest feedback). */
export const CLUE_HINT = 48;
/** Hunters patrolling each district at the start (Old Town, where you start, gets one more). */
export const HUNTERS_PER_DISTRICT = 2;
/** Suspicion per game minute a hunter gains when it sees you: base + close·(1 − d/range). Disguised players fill far slower. */
export const SUSPICION = { ooc: { base: 10, close: 40 }, disguised: { base: 0, close: 18 }, decay: 8 };
/** Suspicion a hunter keeps after losing you. */
export const LOST_SUSPICION = 0;
/** Game minutes after losing you during which a hunter can't pick you out again. */
export const LOST_COOLDOWN = 15;
/** Base length of a chase in game minutes (longer per wanted star). */
export const CHASE_MINUTES = 60;
/** Hunters talk (decision 95). A sighting goes out on the radio: hunters nearby fan out to box you in;
 *  sometimes hunters from other districts drive over (a mob), and once it's over they split up again. */
// Tuned on 300 bot runs to keep each day's survival where it was before hunters talked (~47%).
export const RADIO = { ring: 22, giveUp: 25 };
/** Radio responders (QA notes) aim `lead` minutes ahead of you (at most `max` tiles) and re-aim every `reaim` minutes while
 *  someone has had eyes on you within `fresh` minutes. Losing sight is decision 176's hunt (pursuit.ts). */
export const GUESS = { max: 45, lead: 3, reaim: 6, fresh: 2 };
export const MOB = { chance: 0.1, perStar: 0.1, joiners: 2, delay: 12, lasts: 120, rebalanceEvery: 120 };
/** Game minutes a chasing hunter keeps searching around where they last saw you. */
export const CHASE_SEARCH = 60;
/** Each wanted star makes hunters see further and move faster by these fractions. */
export const WANTED_BOOST = { sight: 0.1, speed: 0.03 };
/** Game minutes a chase must run before a hunter can grab you: the warning window. */
export const GRAB_AFTER = 3;
export const GRAB_RANGE = 2;
/** Calm game minutes before a wanted star drops. */
export const WANTED_DECAY = 120;
/** Hunters learn your tricks: the disguised notice range grows this much per day. */
export const DAILY_SHARPEN = 0.02;
/** Game minutes on the road between districts. */
export const TRAVEL_MIN: Record<TravelMode, number> = { walk: 30, lift: 15, subway: 10, van: 40 };
/** Delays (game minutes after you arrive) before a trace brings a hunter to your arrival point. */
export const TRACE_DELAY = { seen: 5, transitLog: 30, driverTalks: 60 };
/** Game minutes before the same trick works again: a fake tip from a phone booth, café leftovers. */
export const COOLDOWN = { tip: 180, leftovers: 120 };
/** Limits and risks per action (decision 69). Cooldowns are per place, in game minutes. */
export const LIMIT = {
  /** A bin: chance it's empty, chance the scraps are off (thirst hit). */
  bin: { empty: 0.2, spoiled: 0.08, spoiledThirst: 15, searches: 3, rest: 240 },
  /** Chance a fence hop snags and makes a racket the nearest hunter comes to check. */
  hopSnag: 0.1, hopNoise: 60,
  /** Chance a fake tip gets traced: a hunter checks the booth 10 min later. */
  tipTraced: 0.2,
  /** Chance someone you copy finds it creepy (by mood): they end the talk and remember you. */
  copyCreepy: { friendly: 0.1, neutral: 0.3, tired: 0.3, suspicious: 0.5, busy: 0.3, hostile: 1, loyal: 0 } as Record<Mood, number>,
  cool: { tap: 180, restroom: 120, dryer: 60, swap: 24 * 60, sink: 120, order: 120, jack: 12 * 60, ride: ROOF.cableCool, rain: 6 * 60, forage: 24 * 60 } as Partial<Record<SpotVerb, number>>,
  /** Chance per ★ a shopkeeper recognises you while you browse, and calls it in. */
  browseRecognise: 0.2,
  /** Chance the dryers hold nothing your size. */
  dryerMiss: 0.5,
  /** Naps last at most this long before staff wake you. */
  napMax: 120,
  /** Chance the shelter is full: before 22:00 and after. */
  bedFull: { early: 0.15, late: 0.4 },
};
/** Free food (playtest feedback): always worth asking. Inside the serving hours (25% longer than before) it works `odds.in`
 *  of the time; outside them `odds.out`. A meal means the full cooldown; a "no" means `retry` minutes before asking again. */
export const FREE_FOOD = { odds: { in: 0.85, out: 0.25 }, retry: 45 };
/** Café leftovers: serving hours [from, to) (fractional hours: 19:00–22:45) and how much they fill you. */
export const LEFTOVERS = { from: 19, to: 22.75, food: 35 };
/** Shops let you use the tap in the back during opening hours. */
export const SHOP_HOURS = { from: 7, to: 21, water: 40 };
/** Idle actions: energy per game hour, how much slower thirst and hunger drain, how long before nobody finds you odd any
 *  more, and how long you may sit at a café table during opening hours before the server needs it back. */
export const IDLE = { gain: 3, drain: 0.85, calm: 10, tableMax: 90 };
/** Quiet moments (QA feedback: drama needs calm between the peaks). Laying low (any idle action, calm for IDLE.calm min)
 *  cools wanted stars `layLow`× as fast. Pigeons scatter when a hunter comes within `pigeons` tiles of you while you feed
 *  them. A wash at the laundromat takes `wash` min and gets your outfit off the hunters' description. */
export const CHILL = { layLow: 2, pigeons: 22, wash: 45 };
/** Fast-forward while asleep (was 14×: playtest feedback) and while resting (at least this, or your chosen speed). */
export const SLEEP_FF = 8, IDLE_FF = 4;
/** Café staff are at work [from, to): a barista inside, a server on the terrace (playtest feedback). */
export const CAFE_HOURS = [7, 22] as const;
/** Smallest rumour circle the notice board can narrow a clue down to. */
export const MIN_HINT = 8;
/**
 * Shard rumours (playtest feedback): you start a run not knowing where any shard is. Each rumour puts one shard's
 * district and rough area on the map. Notice boards and library papers give one each (once per board), and so do
 * these passive chances: a good chat (once per person; a loyal contact always knows something), and overhearing
 * the next table after sitting in a café, laundromat or library for `overhearAfter` minutes (once per seat a day).
 */
export const RUMOUR = { chat: 0.2, friend: 0.4, overhear: 0.5, overhearAfter: 25 };
/** Indoor places: opening hours [from, to) (wrapping past midnight) and what they give. */
export const ROOMS = {
  cafeIn: { restroom: [7, 23], water: 40 },
  library: { open: [9, 20] },
  shelter: { beds: [20, 8], soup: [[11, 14.75], [18, 20.5]] as [number, number][], food: 50, soupEvery: 360 },
} as const;
const within = (h: number, [a, b]: readonly [number, number]) => (a < b ? h >= a && h < b : h >= a || h < b);
/** The clock as a fractional hour (13.5 = 13:30). */
const hourF = (tm: number) => (((tm / 60) % 24) + 24) % 24;
const fmtH = (h: number) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
/** Serving now? Soup at the shelter and café leftovers. */
export const serving = (s: SimState, verb: 'soup' | 'leftovers') =>
  verb === 'soup' ? ROOMS.shelter.soup.some((w) => within(hourF(s.t), w)) : within(hourF(s.t), [LEFTOVERS.from, LEFTOVERS.to]);
/** Conversations: how many "no"s someone puts up with (by mood), how long they wait for you, and how far you may stray. */
export const PATIENCE: Record<Mood, number> = { friendly: 3, neutral: 2, tired: 1, busy: 0, suspicious: 1, hostile: 0, loyal: 99 };
export const TALK_IDLE = 90;
/** Chance that chatting on (inside a conversation) annoys them: costs patience instead of winning ♥. */
export const CHAT_ANNOY: Record<Mood, number> = { friendly: 0.12, neutral: 0.22, tired: 0.3, busy: 0.5, suspicious: 0.35, hostile: 1, loyal: 0 };
export const TALK_RANGE = 14;
/** Game minutes someone stays cold after you used up their patience. */
export const SNUB_MINUTES = 120;
/** After a ping, a lone figure inside the pinged area is the obvious suspect (playtest feedback): for `window` minutes a hunter
 *  who sees you there with nobody else around walks over to check you out, is at least half sure at once, and grows sure
 *  `gain`× as fast. A crowd (any local in the area in its sight) hides you. */
export const LONE = { window: 30, gain: 2.5, floor: 50, check: 30, nightWindow: 45, nightCrowd: 2 };
/** The suspicion tail (owner spec, decision 176). The pinged area widens with the time since the ping at a hacker's walking
 *  pace (`SPEED.runner`), by at most `grow` tiles. A hunter who sees a lone figure in it tails them at `speed` (faster than a
 *  walk, not a run), following as closely as they can. Sprinting or anything odd in their sight starts the chase. Stay
 *  normal in their sight for `clear` minutes, or out of it for `lost` minutes, and they let you go and sweep the widened area
 *  for `back` minutes; that hunter won't tail anyone again until the next ping. While tailing they never get sure enough to
 *  chase on looks alone (`cap`). */
export const TAIL = { grow: 30, speed: 1.15, clear: 10, lost: 4, back: 20, cap: 90 };
/** Empty streets at night (playtest feedback): hunters grow sure of anyone they see up to this much faster at full dark;
 *  near a fresh ping it takes two locals in sight, not one, to hide you, and the ping stays fresh for `LONE.nightWindow` min. */
export const NIGHT_SUSPICION = 0.4;
/** Pings (decision 149): every `every` min on day 1, `perDay` min sooner each day after (8h, 7h, 6h, 5h), `perStar` sooner per
 *  wanted ★, warned `warn` min ahead. At 1× that is about 70 real seconds between day-1 pings, about 45 by day 4 (was 30–40 all run). */
export const PING = { every: 480, perDay: 60, perStar: 30, warn: 60, radius: 14, search: 30, shrinkPerStar: 0.2, minRadius: 8, hunters: 2, coveredMul: 2, shown: 60 };
/** Other hackers (QA feedback): the corp doesn't know which hacker took the stick, so it hunts all of them. Each is pinged
 *  on their own `every`-minute rhythm (staggered). In your district a rival ping pulls `hunters` patrolling hunter(s) to search
 *  it for `search` min. A ping ends in a catch `found` min later with chance (`catchBase` + `catchPerDay` per day after the
 *  first) × hunters in that district / HUNTERS_PER_DISTRICT (clamped to `crowd`). They wander every `move` min, and change
 *  district with chance `travel`. Their last pings show on the maps for `shown` min. Each hacker still free delays your own
 *  pings by `split` min. */
export const RIVALS = { count: 3, split: 15, every: 240, hunters: 1, search: 30, found: 20, catchBase: 0.04, catchPerDay: 0.03, crowd: [0.5, 2] as const, move: 90, wander: 24, travel: 0.15, shown: 240 };
/** Other hackers in the flesh (decision 154). In your district a hacker is a body on the street: the crew leaves the hideout
 *  together and scatters to the roads out, a pinged hacker bolts for a road out, one passing through walks in from a road
 *  and melts into the crowd. Bodies `run` faster than a hunter's sprint (1.25), so a chase is something you watch, not
 *  a catch; a hacker the dice already doomed runs at `doomed`, is cornered at the road out, and is grabbed in front of you. A patrolling hunter who sees
 *  a body within `notice` tiles takes off after it. A caught hacker stays `held` min, then is led off. `spread`: how far
 *  apart (tiles) the crew stands outside the door; `say`: min between their parting lines. A hacker pinged in a district next to yours runs your way with chance `flee`;
 *  a fleeing hacker picks the road out whose route passes closest to you (`past` per tile of miss), so you get to see it.
 *  After `lull` min with nobody on your streets, a patrol next door spots one of them and they run your way. */
/** What the other hackers and the hunters after them say on your streets (decision 154). Picks never roll the game's dice. */
export const CHATTER = localize({
  /** On GO, one each as the crew pulls apart. */
  part: ['Split!', "Don't look back.", 'See you outside.', 'Make them chase me.', 'Go, go!', 'Stay off the main roads.', 'Ditch the hoodie, first chance.', 'Last one caught buys noodles.', "Don't call me. Ever.", 'If mine is the real one… run.', 'Phones off. Now.', 'See you on the other side.'],
  partCrew: ['Like old times. Go!', 'Same plan. Split!', 'See you outside.', 'Same corners as last time?', 'They never learn. Go!', 'Try not to get caught this time.'],
  /** A hacker the ping just lit up, bolting with hunters after them. */
  pinged: ['This way, suits!', 'Catch me if you can!', 'Not today!', 'Keep up!', 'They pinged me!', 'Scanner found me. Gotta go!', "Can't catch what you can't keep up with!", 'Wrong stick, boys!'],
  /** Flushed out of the next district by a patrol, running through yours. */
  flushed: ['Coming through!', 'Out of my way!', 'They found my hideout!', 'Two of them on me!', 'Run, run, run!', 'Not this one, not today!'],
  crew: ['Still got it!', 'Just like last time!', 'Keep up, suits!', 'Faster than last year!', 'You again? Bye!'],
  /** The moment a patrol sees one go past. */
  seen: ['Oh no.', 'Busted. Bye!', "Didn't see me!", 'Nope!', 'Gotta fly!', 'Not again!'],
  /** Hunters' radio. */
  radioChase: ['📻 Hoodie on the run!', '📻 Runner! On foot!', '📻 Got a hacker, pursuing!', '📻 Wrong face, still a hacker. After them!', '📻 One of the four, heading for the gate!', '📻 Pursuing. Somebody cut them off!'],
  radioCaught: ["📻 Got one. Stick's a fake.", '📻 One down. Fake stick.', '📻 Not the real one. Keep looking.', '📻 Another decoy. Who has the real one?', '📻 Bagged one. Stick is blank.', '📻 Fake. The real one is still out there.'],
});
/** A line from a pool by hash of the run, the clock and who: varied, and no dice spent. */
const vary = (s: SimState, k: number, xs: string[]) => xs[Math.abs(Math.imul((s.rng0 ^ Math.floor(s.t)) + k * 7919, 0x9e3779b1) >>> 7) % xs.length];
export const BODY = { run: 1.35, doomed: 0.9, walk: 0.9, notice: 22, held: 15, grace: 90, spread: 5, flee: 0.3, past: 0.8, lull: 600, say: 5 };
/** Never one of the player's ALIASES (meta.ts), so nobody shares your handle. */
export const RIVAL_HANDLES = ['Glitch', 'Byte', 'Vex', 'Rook', 'Wisp', 'Lumen', 'Quill', 'Dyno'];
export type Rival = {
  id: number; name: string; d: number; at: Pos; next: number; moveAt: number;
  /** Their hoodie colour (index into HOODS): one each, never yours. Marks their pings on the maps. */
  hood: number;
  /** New Game+ (decision 151): one of your old crew, in the hoodie they escaped in. */
  crew?: boolean;
  /** Their last ping (shown on the maps), when they will be caught (rolled at a ping), and when they were. */
  last: { d: number; at: Pos; r: number; t: number } | null; doomAt: number | null; caught: number | null;
  /** On the street in your district (decision 154), or null. */
  body?: RivalBody | null;
};
/** A hacker you can see: running for `to` (a district; -1 the metro; your own district: into the crowd) at `exit`.
 *  `hold`: still standing outside the hideout until the clock starts. `chaser`: the hunter on their heels.
 *  `caughtAt`: grabbed, being led off. */
export type RivalBody = { pos: Pos; path: Pos[]; progress: number; exit: Pos; to: number; speed: number; hold?: boolean; sayAt?: number; chaser: number | null; doomed?: boolean; caughtAt?: number; why: 'crew' | 'pinged' | 'passing';
  /** Up on the roofs (decision 174): 1 while up there, the legs of the rooftop route still to run, and the move under way. */
  z?: 0 | 1; roof?: RoofLeg[]; move?: RoofMove };
/** One leg of a hacker's rooftop route: walk to a tile (on the street or the roofs), or a move between them. */
export type RoofLeg = { walk: Pos; z: 0 | 1 } | Omit<RoofMove, 't0' | 'until'> & { dur: number };
export type RoofMove = { verb: 'climb' | 'leap' | 'ride' | 'descend'; from: Pos; to: Pos; h0: number; h1: number; t0: number; until: number; cable?: number };
/** A walk to a couch, a safehouse or a friend's car (see SimState.escort). */
export type Escort = { npc: number | null; at: Pos; since: number; lift?: number };
/** Stray this far from whoever you were walking with and the plan's off (one city block, tiles). */
export const GOAL_LEASH = 3 * SCALE;
/** This close to a remembered goal and the walk picks up again (tiles). */
export const GOAL_REACH = 3;
/** One-time skills (jokers.ts holds the table). You start with one random joker (plus a safehouse with the Safehouse key
 *  perk), and draft one of three after each clue; hold at most three. */
export { type Joker, JOKERS, JOKER_INFO, buffOn, activeBuffs } from './jokers';
/** A safehouse is this many city blocks (3×3 cells) away. */
export const SAFEHOUSE_BLOCKS = [1, 3] as const;
export const HAND = 3;
/** Jokers you can hold (Deep pockets: 4). */
export const handSize = (s: SimState) => (s.perks?.includes('pockets') ? 4 : HAND) + (implant(s, 'cortex') ? 1 : 0);
/** Perk numbers (decision 94): Packed lunch keeps needs still this long; Burner jokers recharge this long after use. */
export const PERK_TUNING = { fedMinutes: 120, jokerRecharge: 360 };
export const JOKER_TIME = { reveal: 90, blackout: 45, smokeBlind: 4, decoyCalm: 45, scanReveal: 40, regen: 600 }; // regen covers one whole day-1 ping gap (decision 149)
/**
 * Jokers keep their worth as the days get harder (decision 105): from day 3 on, the timed ones
 * (radio tap, decoy calm, smoke blindness, the tracer's radio sweep) last this much longer per day.
 * Blackout and the safehouse already hold their worth (measured with scripts/joker-days.ts).
 */
export const JOKER_SCALE: Record<'reveal' | 'decoy' | 'smoke' | 'scan', number> = { reveal: 0.6, decoy: 1, smoke: 1, scan: 1 };
export const jokerDayK = (s: SimState, j: keyof typeof JOKER_SCALE) => 1 + JOKER_SCALE[j] * Math.max(0, dayOf(s.t) - 2);
/** Option tiers in a conversation: what you can ask once you're talking, once you're friends, once they're loyal. */
export const TIERS: { name: string; verbs: NpcVerb[] }[] = localize([
  { name: 'Stranger', verbs: ['chat'] },
  { name: 'Talking', verbs: ['chat', 'water', 'food', 'copy', 'couch'] },
  { name: 'Friends', verbs: ['lift'] },
  { name: 'Loyal', verbs: [] },
]);

export type Role = 'worker' | 'cleaner' | 'visitor' | 'local';
export type Look = Role | 'hacker';
export type Mood = 'friendly' | 'neutral' | 'busy' | 'tired' | 'suspicious' | 'hostile' | 'loyal';
export const MOOD_ICON: Record<Mood, string> = { friendly: '🙂', neutral: '😐', busy: '⏳', tired: '😴', suspicious: '🤨', hostile: '😠', loyal: '😍' };
export type Need = 'thirst' | 'hunger' | 'energy';
export type TravelMode = 'walk' | 'lift' | 'subway' | 'van';

export type NpcVerb = 'chat' | 'food' | 'water' | 'couch' | 'copy' | 'lift' | 'dealJoker' | 'dealMeal' | 'dealShard';
export type SpotKind = 'fountain' | 'bin' | 'bench' | 'park' | 'clue' | 'exit' | 'gate' | 'subway' | 'van' | 'fence' | 'phone' | 'board' | 'clothes' | 'cafe' | 'shop' | 'cafeIn' | 'laundry' | 'library' | 'shelter'
  /** A vehicle in traffic (traffic.ts): the action names it by `veh`. */
  | 'traffic'
  /** Roofs (decision 174). */
  | 'ladder' | 'leap' | 'cable' | 'skylight' | 'hatch' | 'roof' | 'barrel' | 'garden';
export type SpotVerb = 'drink' | 'search' | 'sleep' | 'pickup' | 'leave' | 'go' | 'hop' | 'hide' | 'tip' | 'read' | 'swap' | 'leftovers' | 'tap'
  | 'browse' | 'restroom' | 'dryer' | 'nap' | 'news' | 'soup' | 'bed' | 'sink' | 'order' | 'sit' | 'relax' | 'pigeons' | 'wash' | 'jack' | 'pick'
  | 'climb' | 'descend' | 'leap' | 'ride' | 'dropIn' | 'rain' | 'forage'
  /** Traffic (owner QA, Dec 2026): ride on a van's back step; set off a car's alarm. */
  | 'hitch' | 'alarm';
/** What you can do up on a roof (decision 174); everything else waits until you climb down. */
export const ROOF_VERBS = new Set<SpotVerb>(['descend', 'leap', 'ride', 'dropIn', 'rain', 'forage', 'sleep']);
/** Moves between levels or across roofs: you travel from the action's spot to its landing while it runs. */
export const MOVE_VERBS = new Set<SpotVerb>(['climb', 'descend', 'leap', 'ride', 'dropIn']);
/** Idle actions (playtest feedback): you stay put until you do something else; a little rest, nothing odd about it. */
export const IDLE_VERBS = new Set<SpotVerb>(['sit', 'relax', 'browse', 'pigeons', 'wash']);
export type Action =
  | { kind: 'walk'; to: Pos }
  | { kind: 'npc'; npc: number; verb: NpcVerb; dest?: number }
  | { kind: 'spot'; at: Pos; spot: SpotKind; verb: SpotVerb; dest?: number; land?: Pos; veh?: number }
  /** Lift the keycard off an elite hunter's belt (decision 170). */
  | { kind: 'lift'; hunter: number; verb: 'pick' };

export const VERB_LABEL: Record<NpcVerb | SpotVerb, string> = localize({
  chat: 'Chat', food: 'Ask for food', water: 'Ask for water', couch: 'Ask for a couch', copy: 'Copy look', lift: 'Ask for a lift',
  drink: 'Drink', search: 'Search for scraps', sleep: 'Sleep', pickup: 'Recover shard', leave: 'Through the backdoor', go: 'Go',
  hop: 'Hop over', hide: 'Hide inside', tip: 'Call in a fake tip', read: 'Read the notices', swap: 'Grab new clothes', leftovers: 'Ask for leftovers', tap: 'Use the back tap',
  browse: 'Browse', restroom: 'Use the restroom', dryer: 'Raid the dryers', nap: 'Nap in a corner', news: 'Read the papers', soup: 'Get soup', bed: 'Take a bed',
  sink: 'Drink at the sink', order: 'Ask for water', sit: 'Sit down', relax: 'Relax',
  pigeons: 'Feed the pigeons', wash: 'Do a wash', jack: 'Jack in', pick: 'Lift the keycard',
  climb: 'Climb up', descend: 'Climb down', leap: 'Leap across', ride: 'Ride the cable', dropIn: 'Drop down', rain: 'Drink rainwater', forage: 'Pick vegetables',
  hitch: 'Hitch a ride on the back', alarm: 'Hack the car alarm',
  dealJoker: `A ${CAT.joker.one}, for a wanted star`, dealMeal: 'A hot meal, for your description', dealShard: 'A shard\'s location, for an early ping',
});
export const DURATION: Record<NpcVerb | SpotVerb, number> = {
  chat: 10, food: 8, water: 5, couch: 5, copy: 6, lift: 5, drink: 5, search: 12, sleep: 0, pickup: 3, leave: 1, go: 2,
  hop: 1, hide: 2, tip: 4, read: 6, swap: 6, leftovers: 6, tap: 5,
  browse: 0, restroom: 5, dryer: 8, nap: 0, news: 10, soup: 10, bed: 0, sink: 4, order: 6, sit: 0, relax: 0, pigeons: 0, wash: 0,
  jack: 40, pick: 24, dealJoker: 4, dealMeal: 4, dealShard: 4,
  climb: ROOF.climb, descend: ROOF.climb, leap: ROOF.leap, ride: 1, dropIn: ROOF.drop, rain: 4, forage: 8,
  hitch: 0.3, alarm: 1,
};
/** Chance an NPC in a given mood says yes. */
export const ODDS: Record<'chat' | 'food' | 'water' | 'couch' | 'lift', Record<Mood, number>> = {
  chat: { friendly: 0.85, neutral: 0.6, tired: 0.4, busy: 0, suspicious: 0.1, hostile: 0, loyal: 1 },
  food: { friendly: 0.7, neutral: 0.35, tired: 0.3, busy: 0, suspicious: 0, hostile: 0, loyal: 1 },
  water: { friendly: 0.8, neutral: 0.45, tired: 0.4, busy: 0, suspicious: 0, hostile: 0, loyal: 1 },
  couch: { friendly: 0.7, neutral: 0, tired: 0.6, busy: 0, suspicious: 0, hostile: 0, loyal: 1 },
  lift: { friendly: 0.6, neutral: 0.25, tired: 0.2, busy: 0, suspicious: 0, hostile: 0, loyal: 1 },
};

/** `blocked`: game minutes stood in front of someone in the way (solid people, see BODIES). */
type Mover = { pos: Pos; path: Pos[]; progress: number; blocked?: number; jam?: number };
export type Npc = Mover & {
  id: number; district: number; role: Role; home: Pos; work: Pos; cafe: Pos; park: Pos;
  idleUntil: number; affinity: number; loyal: boolean;
  suspiciousUntil: number; hostileUntil: number; calledAt: number;
  /** Cold after you pestered them: won't talk to you. */
  snubUntil: number;
  /** What they can still share today, and their daily maximum. */
  stock: { food: number; water: number; couch: number };
  stockMax: { food: number; water: number; couch: number };
  memory: { at: Pos; t: number } | null;
  name: string; app: Appearance;
  /** Someone loyal from an earlier run (decision 82). */
  contact?: boolean;
  /** Café staff (playtest feedback): where they work during CAFE_HOURS. */
  staff?: { job: 'barista' | 'server'; post: Pos };
  /** Already passed you a shard rumour this run. */
  tipped?: boolean;
  /** What they did for you this run (rumours, food, water, a couch, a lift): a contact's card remembers it. */
  favours?: Favours;
  /** New Game+ (decision 151): sided with the corp. Wary of you for good, unless you win them over. */
  informant?: boolean;
  /** The district's fixer (decision 170): sells favours for heat. */
  fixer?: boolean;
  /** Staring at a car alarm you set off (traffic): until when, and where. They see nothing else meanwhile. */
  gawk?: { at: Pos; until: number };
};
export type Hunter = Mover & {
  id: number; district: number; mode: 'patrol' | 'investigate' | 'chase'; target: Pos | null; suspicion: number;
  repathAt: number; giveUpAt: number; chaseStart: number; chaseUntil: number; blindUntil: number;
  /** Reeling from a grab you broke (💥 grip breaker, ☠ Lazarus loop): no grab until then. */
  reelUntil?: number;
  /** Why this hunter is heading where it is (for the debrief): a ping, a call, a trace… null on patrol. */
  lead?: string | null;
  name: string; app: Appearance;
  /** Your nemesis (decision 80): named, ranked, and better at what caught you before. */
  nemesis?: { rank: number; traits: Trait[]; read?: Habit | null };
  /** Their rank (owner QA, Dec 2026): 0 rookie, 1 elite, 2 boss. Older saved runs have none: rookie. */
  rank?: Rank;
  /** A rookie's elite (their id); an elite's own id. The boss answers to nobody. */
  squad?: number;
  /** Night (decisions 99–101): the way they're walking (radians, tile space), whether they carry a flashlight tonight,
   *  until when it's switched on, and the last hiding spot they shone it at. */
  heading?: number; torch?: boolean; torchUntil?: number; checked?: number;
  /** A quick look at a hiding spot: the angle and until when (game minutes). Smoothed sweep amplitude. */
  peek?: { a: number; until: number }; sweepAmp?: number;
  /** After another hacker (decision 154): which one (a Rival id). Chasing you always comes first. */
  prey?: number;
  /** Chase memory (QA notes): whether they saw you last tick, and when a radio responder last re-aimed. */
  saw?: boolean; aimAt?: number;
  /** Tailing a lone figure in the pinged area (decision 176): since when, and when they last had them in sight. */
  tail?: { since: number; seenAt: number };
  /** The ping (its time) after which this hunter already tailed someone and let them go. */
  tailedPing?: number;
  /** Their part in a hunt after losing you (decision 176): pursuer, flank, block, cutoff or search. */
  role?: HuntRole;
  /** Still running for a moment after the chase turned into a search (decision 176): until this game minute. */
  runUntil?: number;
  /** Today's elite (decision 170): a keycard on the belt, there to be lifted. */
  card?: boolean;
  /** Roofs (decision 174): the level they're on (1 a roof), the level of their target, the ladder or leap they're
   *  heading for, and a climb or leap under way. */
  z?: 0 | 1; tz?: 0 | 1;
  via?: { at: Pos; land: Pos; z: 0 | 1; leap?: boolean } | null;
  climb?: { from: Pos; to: Pos; z: 0 | 1; t0: number; until: number } | null;
};
export type Runner = Mover & {
  look: Look; needs: Record<Need, number>; queue: Action[];
  current: { action: Action; left: number; of?: number } | null;
  sleep: null | { quality: 'rough' | 'couch'; since?: number; until?: number };
  /** Sitting, relaxing or browsing: stays put till you do something else (playtest feedback). */
  idle?: { verb: SpotVerb; spot: SpotKind; at: Pos; since: number; heard?: boolean; scattered?: number[]; done?: boolean } | null;
  /** Curled up in a dumpster: out of sight until you do something else. */
  hiding: boolean;
  /** The dumpster you're in (the middle of its cell, tiles), and the edge you're peeking over (decision 173), if any. */
  bin?: Pos | null; peek?: BinSide | null;
  oocUntil: number; clues: number;
  /** What the odd thing you did was (for the debrief). */
  oocWhat?: string;
  /** When each need hit zero, or null while it's above zero. */
  emptySince: Record<Need, number | null>;
  /** Direct movement (owner, Dec 2026): the way the stick or keys push, in tiles (length 0..1 is how hard), or null. */
  drive?: Pos | null;
  /** How far off the pushed line the last steps put you, across it (tiles): keeps an angle true on the 8-way grid. */
  driveOff?: number;
  /** Sprint (decision 170): held by the player, the breath left (0..100) and out of breath until it recovers. */
  sprint?: boolean; breath?: number; winded?: boolean;
  /** Roofs (decision 174): 1 while you're up on a roof. `stun`: zapped by a drone, you can't move. */
  z?: 0 | 1; stun?: boolean;
  /** Riding on the back step of a van in traffic (traffic.ts): its id. Any move hops you off. */
  ride?: number | null;
};
export type Travel = { mode: TravelMode; from: number; to: number; depart: number; arrive: number; at: Pos; hitch?: boolean };
/** Your ride on screen (owner QA, Dec 2026: "make vans, cars and metros actually animate drive their way to their goal,
 *  with real pathfinding and enter and leave animations"; traffic.ts RIDE): stepping in (or down the metro stairs), being
 *  driven along the streets in your vehicle, stepping out (or up the stairs). `to`: the district you're leaving for, null
 *  on the way in. `from` → `door`: the walk in; `door` → `from`: the step out. The driver of a lift gets in with you. */
export type Onboard = {
  mode: 'lift' | 'van' | 'subway'; phase: 'in' | 'drive' | 'out'; since: number; started: number;
  car?: number; to: number | null; from: Pos; door: Pos;
  driver?: number; driverFrom?: Pos; driverDoor?: Pos;
};
/** The run's case file: what happened, for the outro debrief. */
export type LogKind = 'spotted' | 'escaped' | 'ping' | 'called' | 'questioned' | 'tracked' | 'clue' | 'joker' | 'move' | 'couch' | 'empty' | 'end' | 'rumour' | 'rival';
export type Clue = { d: number; at: Pos; hint: Pos; r: number; known: boolean };
export type LogEntry = { t: number; d: number; kind: LogKind; text: string; why?: string[]; lead?: string; near?: number; mins?: number; doing?: string; scene?: CatchScene; grade?: number };
/** How the run ended, for the debrief's verdict (decision 76). */
export type CatchScene = {
  /** Hunters closing in within 40 tiles, and from how many directions (of 4). */
  hunters: number; sides: number;
  /** What you were doing when the final chase began, and whether you were seen first. */
  doing?: string; chaseMin: number; asleep: boolean; hiding: boolean; indoors: boolean;
  empty: string[]; wanted: number; look: string; lead?: string; why: string[];
  /** Caught up on a roof (decision 174), and whether a drone zapped you first. */
  roof?: boolean; drone?: boolean;
};
/** A trail hunters can follow: at `knownAt` a hunter heads to `at` in district `d`. */
/** `mob`: a hunter from another district answering a radio call, heading for `target` (decision 95). */
export type Lead = { d: number; at: Pos; knownAt: number; why: string; mob?: boolean; target?: Pos };
/** A notification; `who` + `say` put a speech bubble over someone in the current district. */
export type Toast = { t: number; text: string; at?: Pos; who?: { kind: 'npc' | 'hunter' | 'rival'; id: number }; say?: string };
export type SimState = {
  t: number; rng: number;
  /** The run's seed (looks and names come from it without touching the game's dice). */
  rng0: number;
  /** District you're in. */
  d: number;
  runner: Runner;
  /** NPCs of the current district (same array as people[d]). */
  npcs: Npc[];
  people: Npc[][];
  /** Every hunter in the city; only those in district d act. */
  hunters: Hunter[];
  /** How you ran, as far as the hunters could tell (owner QA, Dec 2026): counts per habit, for your nemesis's memory. */
  habits?: Reads;
  /** When the boss last moved a hunter between districts. */
  bossAt?: number;
  /** Officer skills (owner QA, Dec 2026): the corps' between-run ones, and run ones unlocked so far, per hunter id
   *  (-1: the boss's, wherever they are). */
  corpSkills?: CorpSkill[]; runSkills?: { id: number; k: CorpSkill }[];
  /** Times each hunter spotted you this run (for Marked). */
  spots?: Record<number, number>;
  wanted: number; calmSince: number;
  /** Clue spots, with a rumoured area (hint, radius CLUE_HINT) shown on the map once `known` (a rumour reached you). */
  clues: Clue[];
  /** When each trick can be used again (game minutes). */
  cooldown: { tip: number; leftovers: number; soup: number };
  /** Per-place cooldowns (LIMIT.cool): key = verb@district:x,y → usable again at. */
  used: Record<string, number>;
  /** Pigeon flocks by `flockKey` (pigeons.ts, decision 152): when you last fed them, when a hunter last put them up. */
  flocks?: Record<string, { fed?: number; scared?: number }>;
  /** The conversation you're in: that person stands still until you walk off, go quiet, or wear out their patience. */
  talk: null | { npc: number; patience: number; last: number; /** Patience they started with (the meter's length). */ max?: number };
  /** Next ping time, whether you've been warned, the last ping's circle and a decoy for the next one. */
  ping: { next: number; warned: boolean; last: { d: number; at: Pos; r: number; t: number; lone?: boolean } | null; decoy: { d: number; at: Pos } | null; skipped?: number };
  /** The other hackers the corp is hunting, and their own dice (so they never reshuffle your run). Absent in old saves. */
  rivals?: Rival[]; rivalRng?: number;
  /** People crossing your district between roads out (owner, Dec 2026, transit.ts): passers-by and hunters heading off
   *  elsewhere. Drawn only; cleared when you leave. When the next passer-by comes, and a running count for their ids. */
  walkers?: Walker[]; walkerAt?: number; walkerSeq?: number;
  /** Cars, taxis, vans and bikes on your district's streets (owner QA, Dec 2026, traffic.ts): drawn and in the way, with
   *  their own dice. Cleared when you leave; filled again when you arrive. `honkAt`: the last honk near you (for sound). */
  traffic?: Traffic | null; honkAt?: number;
  /** Your ride in or out of the district, while it's on screen (see Onboard). */
  onboard?: Onboard | null;
  /** When another hacker was last on your streets (decision 154). */
  bodyAt?: number;
  /** The crew's hideout (decision 154): a room door near your start, a spot just inside it, and the street outside where you start. */
  hideout?: { door: Pos; inside: Pos; out: Pos } | null;
  /** Regeneration joker: no ping finds you until then. */
  offGridUntil?: number;
  jokers: Joker[];
  /** Burner phone: when each kind of joker is ready again (jokers aren't used up). */
  jokerReady: Partial<Record<Joker, number>>;
  /** Burner phone: hacks whose effect still runs, and until when (game minutes). Their recharge only starts once it ends
   *  (owner QA, Dec 2026): a safehouse holds while you walk there and sleep in it, a decoy until the ping hits it. */
  jokerLive?: Partial<Record<Joker, number>>;
  /** Timed jokers in play (jokers.ts): until when each lasts. Optional for older saves. */
  buffs?: Buffs;
  /** What each hack you ran looks like on the street (hackFx.ts, owner QA Dec 2026): when it ran and until when its
   *  effect shows. Drawn only; the rules never read it. Optional for older saves. */
  hackFx?: Partial<Record<Joker, { at: number; until: number }>>;
  /** Packed lunch: needs hold still until then. */
  fedUntil: number;
  /** Three jokers to pick one from (after a clue), or null. */
  draft: Joker[] | null;
  revealUntil: number;
  /** Since when you've stood still (🫣 optic camo); unset while you move or act. */
  stillSince?: number;
  /** Smoke bomb clouds on the streets (decision 175): hunters can't see into or through them while they're thick. Optional for older saves. */
  smoke?: SmokeCloud[];
  /** The last time a hunter spotted you (starts a chase): the UI flashes an alert. */
  spotted: { hunter: number; t: number } | null;
  /** A night at a host's place: their door (tile) and the house cell you sleep in. */
  stay: { npc: number | null; door: Pos; house: Pos; since: number } | null;
  /** The outfit every hunter has a description of (a hunter saw it, or a local called it in); null if none. Hacker clothes always count as known. */
  knownLook?: Look | null;
  /** Walking home with someone who offered their couch. */
  /** Walking to a couch: a host's (npc) or a safehouse (npc null). */
  /** Walking somewhere with someone (or alone to the safehouse): their couch, or their parked car when `lift` names where they'll drive you. */
  escort: Escort | null;
  /** A walk above you broke off with a tap (decision 138): the place stays on your GPS. Get there and it goes ahead;
   *  with someone, stray more than a block from them and it's off. Spotted, it's off. Absent in old saves. */
  goal?: (Escort & { d: number }) | null;
  restockDay: number;
  /** Case file for the debrief; `chase` tracks the current chase (closest a hunter got, in tiles). */
  log: LogEntry[];
  chase: { since: number; near: number; why: string[]; lead?: string; doing?: string } | null;
  /** What the hunters last knew of you (QA notes): where and when a hunter last had eyes on you, and which way you were
   *  going (tiles per game minute). Shared over the radio. */
  track?: { d: number; at: Pos; t: number; vx: number; vy: number; z?: 0 | 1 } | null;
  /** The hunt after they lost sight of you (decision 176): their prediction of where you'd be and when, the gap a cutoff
   *  holds, and whether they are still closing in on the spot or searching round it (since when, and until when). */
  hunt?: (Prediction & { d: number; since: number; phase: 'pursuit' | 'search'; searchSince: number; until: number; cut: Pos | null }) | null;
  /** You keep running for a moment after the chase turns into a search (decision 176): until this game minute. */
  runOnUntil?: number;
  /** Your walking velocity, smoothed (tiles per game minute), and where you were last tick. */
  rVel?: Pos; rPrev?: Pos | null;
  blackoutUntil: number;
  /** Which night the flashlights were handed out for (decision 100). */
  torchNight: number;
  /** A local about to call the corp (decision 103): who, and when they dial unless you get away. */
  callWarn: { npc: number; d: number; until: number } | null;
  /** Last call to the corp per district (one per real minute at 1×). */
  lastCall: Record<number, number>;
  /** When a local last reacted out loud to you (bubbles only). */
  reactAt?: number;
  exit: { d: number; at: Pos };
  travel: Travel | null;
  leads: Lead[];
  /** A mob hunt in district `d` (decision 95): who came over, and when they split up again. */
  mob: { until: number; d: number; members: number[] } | null;
  nextSpread: number;
  toasts: Toast[];
  result: null | { kind: 'win' | 'caught' | 'collapsed'; text: string; by?: number };
  /** The run plan (districts, start, nemesis, contacts) and the perks you brought. */
  setup: RunSetup;
  perks: PerkKey[];
  /** The reward layer (decision 170): XP, skills, streak, contracts, score. Absent in old saves. */
  rpg?: Rpg;
  /** Roof heat (decision 174): minutes on the roofs (cools twice as fast down on the street), whether a hunter knows
   *  you're up there, and whether you've been warned. Absent in old saves. */
  roof?: { time: number; known: boolean; warned: boolean };
  /** A hacker has shown you the roofs (decision 174: the first one leaving on foot takes them). */
  roofShown?: boolean;
  /** The corp's drone over the roofs, if one is up. */
  drone?: Drone | null;
};
/** A drone hunting the roofs (decision 174): flies to `aim`, locks on when it sees you on a roof, then zaps. */
export type Drone = { pos: Pos; phase: 'hunt' | 'lock' | 'leave'; until: number; aim: Pos; t0: number };

// ---------- helpers ----------
function rand(s: SimState): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let tm = s.rng;
  tm = Math.imul(tm ^ (tm >>> 15), tm | 1);
  tm ^= tm + Math.imul(tm ^ (tm >>> 7), tm | 61);
  return ((tm ^ (tm >>> 14)) >>> 0) / 4294967296;
}
/** Tiles from the map's edge to its first street (the ring of edge buildings). */
const IN = EDGE * SCALE;
const pick = <T>(s: SimState, a: T[]) => a[Math.floor(rand(s) * a.length)];
/** Fisher-Yates. A random sort comparator would depend on the engine's sort algorithm (V8, JavaScriptCore and Hermes differ), so runs would not replay the same everywhere. */
const shuffled = <T>(s: SimState, xs: readonly T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const hour = (tm: number) => Math.floor(tm / 60) % 24;
export const dayOf = (tm: number) => Math.floor(tm / DAY) + 1;
export const clock = (tm: number) => t('Day {0} · {1}:{2}', dayOf(tm), String(hour(tm)).padStart(2, '0'), String(Math.floor(tm % 60)).padStart(2, '0'));
const toast = (s: SimState, text: string, at?: Pos, who?: Toast['who'], say?: string) => {
  s.toasts.push({ t: s.t, text, at: at && { ...at }, who, say });
  if (s.toasts.length > 30) s.toasts.shift();
};
export const district = (s: SimState): District => CITY[s.d];
export const grid = (s: SimState): Grid => CITY[s.d].grid;
export const huntersHere = (s: SimState) => s.hunters.filter((h) => h.district === s.d);
/** This district's roofs (decision 174). */
export const roofs = (s: SimState): Roofs => roofsOf(district(s));
/** Up on a roof. */
export const onRoof = (s: SimState) => (s.runner.z ?? 0) === 1;
/** The grid you walk on now: the roofs while you're up there. */
export const rgrid = (s: SimState): Grid => (onRoof(s) ? roofs(s).grid : grid(s));
const hz = (h: Hunter): 0 | 1 => h.z ?? 0;
/** Whether someone at `p` (on level `pz`) has you in sight within `range` (from a roof a little further). */
export function eyesOn(s: SimState, p: Pos, pz: 0 | 1 = 0, range = Infinity): boolean {
  const r = s.runner, rz = r.z ?? 0;
  if (!pz && !rz) return dist(p, r.pos) <= range && grid(s).lineOfSight(p, r.pos) && !vehicleHides(s.traffic ?? undefined, p, r.pos);
  return seesAcross(roofs(s), grid(s), p, pz, r.pos, rz, pz ? range * ROOF.overlook : range);
}
/** Random walkable tile inside a cell, near its middle. */
// ±2 tiles, so a spot in a walled room (decision 137) never rounds onto its wall and snaps outside.
const inCell = (s: SimState, g: Grid, c: Pos): Pos => g.nearestWalkable({ x: c.x + (rand(s) - 0.5) * 4, y: c.y + (rand(s) - 0.5) * 4 });

function step(m: Mover, speed: number, dt: number) {
  if (!m.path.length) { m.progress = 0; return; }
  m.progress += speed * dt;
  // A diagonal step is √2 long, so walking speed is the same in every direction.
  while (m.path.length && m.progress >= stepLength(m.pos, m.path[0])) {
    m.progress -= stepLength(m.pos, m.path[0]);
    m.pos = m.path.shift()!;
  }
}
/** Solid people (owner, Dec 2026): locals and the other hackers each stand on their own tile. You can't walk through or
 *  shove them, and bumping into one is not an event (no reaction, no mood): you slide round them, and they wait for you or
 *  for each other. Held up `side` minutes, a walker steps round; after `pass` minutes (a dead end, two people face to face
 *  in a doorway) they squeeze past, so nobody is ever stuck. Hunters aren't solid: a grab has to land. `car`: a vehicle
 *  in traffic is solid this far round its outline (tiles). `jam`: minutes of stepping round each other before someone
 *  squeezes past anyway, draining at `jamDrain` a minute while they walk freely. */
export const BODIES = { side: 0.6, pass: 4, car: 0.35, jam: 3, jamDrain: 0.1 };
const onTile = (a: Pos, b: Pos) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;
/** The people who block a step here: awake locals out on the street (not the one you spend the night with) and the
 *  other hackers' bodies in this district. */
function solidPeople(s: SimState): Mover[] {
  const out: Mover[] = s.npcs.filter((n) => n && s.stay?.npc !== n.id && !npcInBed(s, n));
  for (const x of s.rivals ?? []) if (x.d === s.d && x.body) out.push(x.body);
  return out;
}
/** Someone other than `self` stands on tile `p` (you count too, unless you're `self`). */
export function solidAt(s: SimState, p: Pos, self?: Mover): boolean {
  const r = s.runner;
  // Up on a roof nobody stands in your way, and you're in nobody's.
  if (self === r && onRoof(s)) return false;
  if (self !== r && !onRoof(s) && !runnerHidden(s) && !r.sleep && onTile(r.pos, p)) return true;
  // Traffic (owner QA, Dec 2026): nobody walks through a car; people wait at the curb while it passes.
  if (s.traffic && vehicleAt(s.traffic, p, BODIES.car)) return true;
  return solidPeople(s).some((m) => m !== self && onTile(m.pos, p));
}
/** A free neighbouring tile that still heads for `to`, for stepping round someone in the way. */
function sidestep(s: SimState, g: Grid, m: Mover, to: Pos): Pos | null {
  let best: Pos | null = null, bd = Infinity;
  for (const d of DIRS8) {
    const n = { x: m.pos.x + d.x, y: m.pos.y + d.y };
    if (!g.canStep(m.pos, n) || solidAt(s, n, m)) continue;
    const k = dist(n, to);
    if (k < dist(m.pos, to) + 1 && k < bd) { bd = k; best = n; }
  }
  return best;
}
/** `step`, for someone solid among solid people: held up by whoever stands on the next tile, they step round, and squeeze
 *  past only once they've waited BODIES.pass. Someone on the last tile of the walk: they're there (as close as it gets). */
function walk(s: SimState, m: Mover, speed: number, dt: number) {
  if (m.path.length && solidAt(s, m.path[0], m)) {
    if (m.path.length === 1) { m.path = []; m.progress = 0; m.blocked = 0; return; }
    m.blocked = (m.blocked ?? 0) + dt;
    // Two who keep stepping round each other in a narrow spot (each wants where the other stands) build up `jam`,
    // which only drains slowly, so one of them squeezes past in the end instead of dancing all night.
    m.jam = (m.jam ?? 0) + dt;
    if (m.blocked < BODIES.pass && m.jam < BODIES.jam) {
      m.progress = 0;
      if (m.blocked >= BODIES.side) {
        const g = m === s.runner ? rgrid(s) : grid(s), end = m.path[m.path.length - 1], side = sidestep(s, g, m, m.path[1]);
        if (side) { m.path = [side, ...g.path(side, end)]; m.blocked = 0; step(m, speed, dt); }
      }
      return;
    }
  }
  m.blocked = 0;
  if (m.jam) m.jam = Math.max(0, m.jam - dt * BODIES.jamDrain);
  step(m, speed, dt);
}
// Progress carries over a re-plan (hunters re-plan every game minute mid-chase), so no partial step is lost.
const goTo = (g: Grid, m: Mover, to: Pos) => { m.path = g.path(m.pos, g.nearestWalkable(to)); if (!m.path.length) m.progress = 0; };

export const exitOpen = (s: SimState) => s.t >= START + SURVIVE_DAYS * DAY;
/** When the exit opens, as players read it (in the current language). */
export const exitAt = () => t('08:00 on day {0}', SURVIVE_DAYS + 1);
export const runnerHidden = (s: SimState) => s.runner.sleep?.quality === 'couch' || s.runner.hiding || !!s.travel || s.onboard?.phase === 'drive';

// ---------- peeking out of a dumpster (decision 173) ----------
/** The four edges of a dumpster: 0 east (+x), 1 south (+y), 2 west (-x), 3 north (-y). */
export type BinSide = 0 | 1 | 2 | 3;
/** Peeking over a dumpster's edge. `half`/`reach`: the view (±40°, 24 tiles) from the edge's middle. `seen`: a hunter in
 *  front of that edge spots your head within this share of their usual sight; `notice`: and takes it for you within this
 *  share of their usual notice range. `holdMs`: a push held this long the same way (or pushed again once you're already
 *  peeking that way) climbs out over that edge. `light`: how far a stick must lean before it can climb you out. */
export const PEEK = { half: 0.7, reach: 24, seen: 0.45, notice: 0.6, holdMs: 450, light: 0.7 };
/** The dumpster's footprint in its cell (props.ts FOOT.dumpster), in cell units. */
const BIN_FOOT = [0.23, 0.36, 0.9, 0.84] as const;
/** The edge a push `v` (tiles) points at. On screen each edge faces a diagonal, so a straight push (one key, a stick
 *  straight up) sits between two: it takes the next one clockwise on screen, the same one every time. */
export function binSide(v: Pos): BinSide {
  const a = Math.atan2(v.y, v.x) + 0.05;
  return (((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4) as BinSide;
}
const SIDE_DIR: readonly Pos[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
/** Where the view over edge `side` of the dumpster at `bin` (its cell's middle, tiles) starts, and which way it faces. */
export function binEdge(bin: Pos, side: BinSide): { o: Pos; a: number; n: Pos } {
  const c = cellOf(bin), [x0, y0, x1, y1] = BIN_FOOT, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const u = side === 0 ? x1 : side === 2 ? x0 : mx, w = side === 1 ? y1 : side === 3 ? y0 : my;
  const n = SIDE_DIR[side];
  return { o: { x: (c.x + u) * SCALE, y: (c.y + w) * SCALE }, a: Math.atan2(n.y, n.x), n };
}
/** Is `p` inside the view over the edge you're peeking over? (Nothing while the lid is down.) */
export function peekSees(s: SimState, p: Pos, reach: number = PEEK.reach): boolean {
  const r = s.runner;
  if (!r.hiding || r.peek == null || !r.bin || s.travel) return false;
  const e = binEdge(r.bin, r.peek), dx = p.x - e.o.x, dy = p.y - e.o.y, d = Math.hypot(dx, dy);
  if (d > reach || dx * e.n.x + dy * e.n.y <= 0) return false;
  let a = Math.atan2(dy, dx) - e.a; a = Math.atan2(Math.sin(a), Math.cos(a));
  if (Math.abs(a) > PEEK.half) return false;
  // Sight runs from just outside the edge (the edge itself is the dumpster's solid footprint).
  const g = grid(s), from = g.nearestWalkable({ x: Math.floor(e.o.x + e.n.x * 1.5), y: Math.floor(e.o.y + e.n.y * 1.5) });
  return d < 2 || g.lineOfSight(from, { x: Math.round(p.x), y: Math.round(p.y) });
}
/** Peek over edge `side`, or duck back under the lid with null. */
export function peek(s: SimState, side: BinSide | null) {
  const r = s.runner;
  if (!r.hiding || s.result || inputLocked(s)) return;
  r.peek = side;
}
/** Climb out over edge `side` (or the one you're peeking over) and stand just outside it. */
export function climbOut(s: SimState, side?: BinSide | null) {
  const r = s.runner;
  if (!r.hiding || inputLocked(s) || s.result) return;
  const sd = side ?? r.peek ?? (r.bin ? streetSide(s, r.bin) : null);
  if (r.bin && sd != null) {
    const e = binEdge(r.bin, sd), g = grid(s);
    r.pos = g.nearestWalkable({ x: Math.floor(e.o.x + e.n.x * 2.5), y: Math.floor(e.o.y + e.n.y * 2.5) });
    r.path = [];
  }
  unhide(s);
}
/** The edge of the dumpster at `bin` that faces open street (the first one that does), else east. */
export function streetSide(s: SimState, bin: Pos): BinSide {
  const c = cellOf(bin), rows = grid(s).rows;
  for (const sd of [1, 0, 2, 3] as BinSide[]) { const n = SIDE_DIR[sd]; if (rows[c.y + n.y]?.[c.x + n.x] === '.') return sd; }
  return 0;
}
function unhide(s: SimState) {
  const r = s.runner;
  r.hiding = false; r.bin = null; r.peek = null;
  // A search you started from inside stops when you get out.
  if (r.current?.action.kind === 'spot' && r.current.action.verb === 'search') { r.current = null; r.queue = []; }
  toast(s, t('You climb out of the dumpster.'));
}
export const outOfCharacter = (s: SimState) => s.runner.look === 'hacker' || s.t < s.runner.oocUntil || onRoof(s);
/** Speed multiplier from needs at zero. */
/** Light feet perk. */
export const inChase = (s: SimState) => s.hunters.some((h) => h.district === s.d && h.mode === 'chase');
/** Running from hunters: in a chase, or for a moment after it turned into a search (decision 176). */
export const runningOn = (s: SimState) => inChase(s) || s.t < (s.runOnUntil ?? 0);
/** A hunter running: chasing, after another hacker, or carrying on for a moment after losing you. */
export const hunterRuns = (s: SimState, h: Hunter) => h.mode === 'chase' || h.prey !== undefined || s.t < (h.runUntil ?? 0);
const feet = (s: SimState) => (buffOn(s, 'adrenaline') ? JOKER_FX.adrenaline.speed : 1) * (s.perks.includes('lightfeet') ? 1.06 : 1) * (runningOn(s) ? CHASE_RUN * (hasSet(s, 'runner', 2) ? 1.04 : 1) : 1) * (1 + skill(s, 'lungs')) * (implant(s, 'overclock') ? IMPLANT_FX.overclock.speed : 1) * (sprinting(s) ? SPRINT.speed : 1);
/** Sprint (decision 170): 30% faster while your breath lasts. A runner draws eyes, and it costs energy. */
export const SPRINT = { speed: 1.3, lasts: 48, recover: 110, back: 30, notice: 1.25, energy: 2 };
export const breathMax = (s: SimState) => 100 * (1 + skill(s, 'wind')) * (buffOn(s, 'springs') ? JOKER_FX.springs.breath : 1);
export const sprinting = (s: SimState) => { const r = s.runner; return !!r.sprint && !r.winded && (r.breath ?? 100) > 0 && !r.sleep && !r.current && !r.idle && !r.hiding && !s.travel && !(s.escort && s.escort.npc !== null); };
/** Hold or let go of sprint. */
export function setSprint(s: SimState, on: boolean) { s.runner.sprint = on; }
function runBreath(s: SimState, dt: number) {
  const r = s.runner, max = breathMax(s), moving = !!r.path.length || !!r.drive;
  if (r.breath === undefined) r.breath = max;
  if (sprinting(s) && moving) {
    if (!buffOn(s, 'adrenaline') && !implant(s, 'overclock')) r.breath = Math.max(0, r.breath - (100 / SPRINT.lasts) * dt);
    r.needs.energy -= (100 / DRAIN.energy) * dt * (SPRINT.energy - 1);
    if (r.breath <= 0) { r.winded = true; toast(s, t('😮‍💨 Out of breath.')); }
  } else {
    r.breath = Math.min(max, r.breath + (100 / SPRINT.recover) * dt * (buffOn(s, 'springs') ? JOKER_FX.springs.recover : 1));
    if (r.winded && r.breath >= SPRINT.back) r.winded = false;
  }
}
export const runnerSlow = (s: SimState) => (Object.keys(EMPTY_SLOW) as Need[]).reduce((m, k) => (s.runner.needs[k] <= 0 ? m * EMPTY_SLOW[k] : m), 1);
const emptyCount = (s: SimState) => (Object.keys(s.runner.needs) as Need[]).filter((k) => s.runner.needs[k] <= 0).length;

// ---------- setup ----------
function makeNpcs(s: SimState, d: number): Npc[] {
  const c = CITY[d], g = c.grid;
  const homes = g.spots('H'), works = [...g.spots('O'), ...g.spots('W'), ...g.spots('i'), ...g.spots('l'), ...g.spots('y'), ...g.spots('z')], cafes = [...g.spots('C'), ...g.spots('c')], parks = [...g.spots('P'), ...g.spots('B')];
  const or = (a: Pos[], b: Pos[]) => (a.length ? a : b);
  return c.roles.map((role, id) => {
    const n: Npc = {
      id, district: d, role,
      home: or(homes, c.streets)[id % or(homes, c.streets).length],
      work: or(works, cafes)[id % or(works, cafes).length],
      cafe: or(cafes, c.streets)[id % or(cafes, c.streets).length],
      park: pick(s, or(parks, c.streets)),
      pos: { x: 0, y: 0 }, path: [], progress: 0, idleUntil: 0, affinity: 0, loyal: false,
      suspiciousUntil: 0, hostileUntil: 0, calledAt: -999, snubUntil: 0, memory: null,
      stock: { food: 0, water: 0, couch: 0 }, stockMax: { food: 0, water: 0, couch: 0 },
      ...((r) => ({ name: personName(r), app: randomLook(r) }))(rngOf(s.rng0 * 31 + d * 977 + id * 7919)),
    };
    const roll = ([a, b]: readonly [number, number]) => a + Math.floor(rand(s) * (b - a + 1));
    n.stockMax = { food: roll(STOCK.food), water: roll(STOCK.water), couch: roll(STOCK.couch) };
    n.stock = { ...n.stockMax };
    n.pos = inCell(s, g, scheduleTarget(n, s.t));
    return n;
  }).concat(cafeStaff(s, d, c.roles.length));
}
/** A barista inside every café, and a server on the terrace when the café opens onto one (playtest feedback). */
function cafeStaff(s: SimState, d: number, first: number): Npc[] {
  const g = CITY[d].grid, homes = g.spots('H'), out: Npc[] = [];
  const at = (c: Pos, dx: number, dy: number) => ({ x: c.x + dx, y: c.y + dy });
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const cc of g.cells('c')) {
    const posts: { job: 'barista' | 'server'; cell: Pos }[] = [{ job: 'barista', cell: cc }];
    for (const [dx, dy] of N4) {
      const door = at(cc, dx, dy);
      if (g.rows[door.y]?.[door.x] !== 'd') continue;
      for (const [ex, ey] of N4) { const tm = at(door, ex, ey); if (g.rows[tm.y]?.[tm.x] === 'C') { posts.push({ job: 'server', cell: tm }); break; } }
      break;
    }
    for (const p of posts) {
      const id = first + out.length, post = g.nearestWalkable(centre(p.cell));
      // Staff live a short walk from work (one of the five nearest homes), so they're in bed soon after closing.
      const near = [...homes].sort((a, b) => dist(a, post) - dist(b, post)).slice(0, 5);
      const n: Npc = {
        id, district: d, role: 'worker', staff: { job: p.job, post },
        home: near.length ? near[(id * 7) % near.length] : post, work: post, cafe: post, park: post,
        pos: { ...post }, path: [], progress: 0, idleUntil: 0, affinity: 0, loyal: false,
        suspiciousUntil: 0, hostileUntil: 0, calledAt: -999, snubUntil: 0, memory: null,
        stock: { food: 1, water: 2, couch: 0 }, stockMax: { food: 1, water: 2, couch: 0 },
        ...((r) => ({ name: personName(r), app: randomLook(r) }))(rngOf(s.rng0 * 31 + d * 977 + id * 7919)),
      };
      n.pos = within(hour(s.t), CAFE_HOURS) ? post : g.nearestWalkable(n.home);
      out.push(n);
    }
  }
  return out;
}

const newHunter = (s: SimState, id: number, d: number, pos: Pos): Hunter => ({
  id, district: d, pos, path: [], progress: 0, mode: 'patrol', target: null, suspicion: 0,
  repathAt: 0, giveUpAt: 0, chaseStart: 0, chaseUntil: 0, blindUntil: 0,
  // The kit (cast.ts) by id, so a lineup never shows two hunters in the same gear.
  ...((r) => ({ name: hunterName(r), app: { ...randomLook(r), kit: id % HUNTER_KITS.length } }))(rngOf(s.rng0 * 17 + id * 4567 + 99)),
});
// ---------- the chain of command (owner QA, Dec 2026; ranks.ts) ----------
export const rankOf = (h: Hunter): Rank => h.rank ?? ROOKIE;
/** Give every hunter a rank: the boss and three elites from the corps (your nemesis in their own seat), the rest rookies
 *  in squads under the elites. An elite always starts where you do; the boss and the others spread over other districts.
 *  Its own dice (from the seed), so the run's dice are untouched. */
function assignRanks(s: SimState, setup: RunSetup) {
  const r = rngOf(s.rng0 * 13 + 7), st = setup.start;
  const corps = setup.corps ?? newCorps(rngOf(s.rng0 ^ 0x2c1b3c6d));
  const nem = s.hunters.find((h) => h.nemesis), nr = (nem?.nemesis?.rank ?? 0) as number;
  for (const h of s.hunters) { h.rank = ROOKIE; h.squad = undefined; }
  const take = (pool: Hunter[]) => pool.length ? pool[Math.floor(r() * pool.length)] : undefined;
  const free = (h: Hunter) => h !== nem && h.rank === ROOKIE;
  const officers = new Set<number>();
  const seat = (h: Hunter | undefined, rank: Rank, o?: { name: string; app: Appearance }) => {
    if (!h) return;
    h.rank = rank; officers.add(h.district);
    if (o) { h.name = o.name; h.app = { ...o.app, kit: kitFor(rank, h.id) }; } else h.app = { ...h.app, kit: kitFor(rank, h.id) };
  };
  // The nemesis keeps their rank: an officer's seat if they hold one.
  if (nem && nr >= BOSS) seat(nem, BOSS);
  else if (nem && nr >= ELITE_RANK) seat(nem, ELITE_RANK);
  // The boss: away from where you start, wherever no officer sits yet.
  if (!(nem && nr >= BOSS)) seat(take(s.hunters.filter((h) => free(h) && h.district !== st && !officers.has(h.district))) ?? take(s.hunters.filter(free)), BOSS, corps.boss);
  // Elites (not the nemesis's own name twice): one where you start, then one each in districts with no officer.
  const elites = corps.elites.filter((e) => e.name !== nem?.name).slice(0, nem && nr === ELITE_RANK ? 2 : 3);
  elites.forEach((e, i) => {
    const pool = i === 0 && !s.hunters.some((h) => h.district === st && h.rank === ELITE_RANK) ? s.hunters.filter((h) => free(h) && h.district === st)
      : s.hunters.filter((h) => free(h) && !officers.has(h.district));
    seat(take(pool) ?? take(s.hunters.filter(free)), ELITE_RANK, e);
  });
  // Rookies: kits that are neither white nor heavy, names no officer has, each under the elite in their district, or
  // the elite with the smallest squad.
  // One name per hunter in the city: officers and your nemesis keep theirs, rookies reroll.
  const names = new Set(s.hunters.filter((h) => h.rank !== ROOKIE || h.nemesis).map((h) => h.name));
  const leads = s.hunters.filter((h) => h.rank === ELITE_RANK);
  for (const h of leads) h.squad = h.id;
  for (const h of s.hunters) {
    if (h.rank !== ROOKIE) continue;
    if (!h.nemesis || rankOfKitIsOfficer(h.app.kit)) {
      h.app = { ...h.app, kit: kitFor(ROOKIE, h.id) };
      for (let k = 0; names.has(h.name) && k < 40; k++) h.name = hunterName(r);
      names.add(h.name);
    }
    const size = (l: Hunter) => s.hunters.filter((x) => x.squad === l.id && x !== l).length;
    const lead = [...leads].sort((a, b) => (a.district === h.district ? 0 : 1) - (b.district === h.district ? 0 : 1) || size(a) - size(b))[0];
    h.squad = lead?.id;
  }
}
const rankOfKitIsOfficer = (kit?: number) => kit === kitFor(BOSS, 0) || kit === kitFor(ELITE_RANK, 0);
/** Who gives orders in district `d`: the highest-ranked hunter there, if they're an elite or the boss. */
export function leaderIn(s: SimState, d = s.d): Hunter | null {
  let best: Hunter | null = null;
  for (const h of s.hunters) if (h.district === d && ALLOWED[rankOf(h)].orders && (!best || rankOf(h) > rankOf(best))) best = h;
  return best;
}
/** A rookie's elite (by squad), for their radio lines. */
const leadOf = (s: SimState, h: Hunter) => (h.squad !== undefined && h.squad !== h.id ? s.hunters[h.squad] : undefined);
/** The boss, wherever they are. */
export const bossOf = (s: SimState) => s.hunters.find((h) => rankOf(h) === BOSS) ?? null;
/** A rank's radio line, picked without the game's dice, with names filled in. */
function rankLine(s: SimState, h: Hunter, lines: readonly string[], to?: Hunter) {
  return fill(line(s, h, lines as string[]), { to: to?.name, lead: rankOf(h) === ROOKIE ? leadOf(s, h)?.name ?? bossOf(s)?.name : bossOf(s)?.name, d: CITY[h.district]?.name });
}
/** What the hunters could tell about how you run (pings and chases); your nemesis remembers it after the run. */
function sawHabit(s: SimState, k: Habit) { (s.habits ??= {})[k] = (s.habits[k] ?? 0) + 1; }
/** Does the corps know this skill (a between-run one), or has this hunter (or anyone, if none given) unlocked it this run? */
export function corpHas(s: SimState, k: CorpSkill, h?: Hunter): boolean {
  if (SKILLS[k].when === 'between') return !!s.corpSkills?.includes(k) && (!h || (SKILLS[k].who === 'boss' ? rankOf(h) === BOSS : rankOf(h) >= ELITE_RANK));
  return !!s.runSkills?.some((x) => x.k === k && (!h || x.id === h.id || x.id === -1));
}
/** An officer unlocks a run skill: once, with a toast if you can hear it. */
function unlockSkill(s: SimState, h: Hunter | null, k: CorpSkill) {
  const id = h ? h.id : -1;
  if ((s.runSkills ??= []).some((x) => x.k === k && x.id === id)) return;
  s.runSkills.push({ id, k });
  const sk = SKILLS[k], who = h ? `${rankName(rankOf(h))} ${h.name}` : t('Boss {0}', bossOf(s)?.name ?? '').trim();
  toast(s, t('⚡ {0} unlocked {1} {2}: {3}', who, sk.icon, sk.name, sk.text), h && h.district === s.d ? h.pos : undefined, h && h.district === s.d ? { kind: 'hunter', id: h.id } : undefined, h && h.district === s.d ? t('📻 New orders. I\'m stepping it up.') : undefined);
}
/** Default run (tests, bot): the four starter districts in their classic places, start in slot 0. */
export const defaultSetup = (): RunSetup => ({ run: 1, keys: [...STARTER], mirror: false, start: 0, perks: [], nemesis: null, nemesisAt: 1, contacts: [] });

export function newSim(seed = Date.now() % 1e9, setup: RunSetup = defaultSetup()): SimState {
  buildCity(setup.keys, setup.mirror, setup.layout);
  const st = setup.start;
  const s = { t: setup.startAt ?? START, rng: seed >>> 0, rng0: seed >>> 0, d: st, setup, perks: [] as PerkKey[] } as SimState;
  s.people = CITY.map((_, d) => makeNpcs(s, d));
  s.npcs = s.people[st];
  const g = CITY[st].grid;
  // Three hunters where you start and one in every other district.
  const corner = (gg: Grid, c: Pos) => gg.nearestWalkable(c);
  s.hunters = [newHunter(s, 0, st, corner(g, { x: IN + 4, y: g.H - IN - 4 })), newHunter(s, 1, st, corner(g, { x: g.W - IN - 4, y: IN + 4 })), newHunter(s, 2, st, corner(g, { x: g.W / 2, y: g.H / 2 }))];
  for (const c of CITY) if (c.id !== st) for (let i = 0; i < HUNTERS_PER_DISTRICT; i++) s.hunters.push(newHunter(s, s.hunters.length, c.id, pick(s, c.streets)));
  // Districts with an extra patrol (decision 130), the one you start in included.
  for (const c of CITY) for (let i = 0; i < (c.watch ?? 0); i++) s.hunters.push(newHunter(s, s.hunters.length, c.id, c.id === st ? corner(g, { x: g.W / 2, y: IN + 4 }) : pick(s, c.streets)));
  // Your nemesis takes the place of one district's hunter.
  if (setup.nemesis) {
    const h = s.hunters.find((x) => x.district === setup.nemesisAt) ?? s.hunters[s.hunters.length - 1];
    h.name = setup.nemesis.name; h.app = setup.nemesis.app;
    h.nemesis = { rank: setup.nemesis.rank, traits: [...setup.nemesis.traits], read: topHabit(setup.nemesis.reads) };
  }
  assignRanks(s, setup);
  s.corpSkills = [...(setup.corps?.skills ?? [])]; s.runSkills = []; s.spots = {};
  // Contacts from earlier runs are back where you met them, and still on your side.
  for (const c of setup.contacts) {
    const d = CITY.find((x) => x.key === c.key);
    if (!d) continue;
    const n = s.people[d.id].find((x) => x.role === c.role && !x.contact) ?? s.people[d.id].find((x) => !x.contact);
    if (!n) continue;
    n.name = c.name; n.app = c.app; n.contact = true; n.loyal = true; n.affinity = 3;
  }
  if (setup.ng) pickSides(s);
  const safe = g.FLOOR.filter((p) => g.cellAt(p) !== 'G' && huntersHere(s).every((h) => dist(h.pos, p) > VIEW + 15 && !g.lineOfSight(h.pos, p)));
  s.runner = {
    pos: pick(s, safe), path: [], progress: 0, look: 'hacker', needs: { thirst: 70, hunger: 70, energy: 80 },
    queue: [], current: null, sleep: null, hiding: false, oocUntil: 0, clues: 0, emptySince: { thirst: null, hunger: null, energy: null },
  };
  // The crew's hideout (decision 154): you start on the street outside the nearest room door that is as safe as your spot.
  s.hideout = hideoutNear(g, s.runner.pos, (p) => huntersHere(s).every((h) => dist(h.pos, p) > VIEW + 15 && !g.lineOfSight(h.pos, p)));
  if (s.hideout) s.runner.pos = { ...s.hideout.out };
  // One clue in each of three different districts: you have to travel.
  const ds = shuffled(s, CITY.map((c) => c.id)).slice(0, CLUES);
  s.clues = ds.map((d) => {
    const gg = CITY[d].grid;
    // Never in a road-out pocket: walking in to pick it up would set you off for the next district.
    const far = gg.FLOOR.filter((p) => gg.cellAt(p) !== 'G' && (d !== st || dist(p, s.runner.pos) > 50));
    const at = pick(s, far);
    const a = rand(s) * Math.PI * 2, r = rand(s) * CLUE_HINT * 0.7;
    return { d, at, hint: { x: Math.round(at.x + Math.cos(a) * r), y: Math.round(at.y + Math.sin(a) * r) }, r: CLUE_HINT, known: false };
  });
  s.cooldown = { tip: 0, leftovers: 0, soup: 0 };
  s.used = {};
  s.talk = null;
  s.ping = { next: s.t + PING.every, warned: false, last: null, decoy: null };
  s.jokers = [pick(s, START_JOKERS)];
  s.jokerReady = {};
  s.jokerLive = {};
  s.fedUntil = 0;
  s.draft = null;
  s.revealUntil = 0;
  s.spotted = null;
  s.escort = null;
  s.goal = null;
  s.stay = null;
  s.knownLook = null;
  s.restockDay = 0;
  s.log = [];
  s.chase = null;
  s.blackoutUntil = 0;
  s.smoke = [];
  s.hackFx = {};
  s.torchNight = -1; s.callWarn = null; s.lastCall = {};
  const ed = pick(s, CITY.map((c) => c.id));
  const eg = CITY[ed].grid;
  s.exit = { d: ed, at: pick(s, [eg.nearestWalkable({ x: IN + 4, y: IN + 4 }), eg.nearestWalkable({ x: eg.W - IN - 4, y: IN + 4 }), eg.nearestWalkable({ x: IN + 4, y: eg.H - IN - 4 }), eg.nearestWalkable({ x: eg.W - IN - 4, y: eg.H - IN - 4 })]) };
  s.wanted = 0;
  s.calmSince = s.t;
  s.travel = null;
  s.leads = [];
  s.mob = null; s.nextSpread = s.t + MOB.rebalanceEvery;
  s.toasts = [];
  s.result = null;
  applyPerks(s, setup.perks);
  makeRivals(s);
  s.rpg = newRpg(seed);
  dealContracts(s, 1);
  pickFixers(s);
  pickElite(s);
  return s;
}
/** New Game+ (decision 151): after the story broke, the city picked sides. Fans start friendly; informants stay wary
 *  (🤨) for good, so they call on anything odd and turn hostile once you're wanted. Own dice: the run itself is unchanged. */
export const SIDES = { fans: 0.25, informants: 0.2 };
function pickSides(s: SimState) {
  const r = rngOf((Math.imul(s.rng0, 0x9e3779b1) ^ 0x5eed) >>> 0);
  for (const n of s.people.flat()) {
    if (n.loyal) continue;
    const x = r();
    if (x < SIDES.informants) n.informant = true;
    else if (x < SIDES.informants + SIDES.fans) n.affinity = Math.max(n.affinity, 1);
  }
}
/** The room door nearest `near` whose street outside passes `safe`: a spot inside, the door and that street tile. No dice. */
export function hideoutNear(g: Grid, near: Pos, safe: (p: Pos) => boolean): { door: Pos; inside: Pos; out: Pos } | null {
  let best: { door: Pos; inside: Pos; out: Pos } | null = null, bd = Infinity;
  for (let y = 0; y < g.rows.length; y++) for (let x = 0; x < g.rows[y].length; x++) {
    if (g.rows[y][x] !== 'd') continue;
    const f = doorFacing(g.rows, x, y);
    if (!f) continue;
    const door = centre({ x, y }), out = g.nearestWalkable({ x: door.x + f[0] * SCALE, y: door.y + f[1] * SCALE });
    const inside = centre({ x: x - f[0], y: y - f[1] });
    if (!g.walkable(inside) || !g.walkable(door) || g.cellAt(out) === 'G' || !safe(out)) continue;
    // The hideout set (stage3d.ts) has its door in a near wall, right (+x) or left (+y), the two the camera looks through;
    // a door facing away is only taken when there is no other, so the crew walk out where the set's door frame stands.
    const d = dist(out, near) + (f[0] < 0 || f[1] < 0 ? 1e6 : 0);
    if (d < bd) { bd = d; best = { door, inside, out }; }
  }
  return best;
}
/** The rivals' own dice: same generator as `rand`, separate state. */
function rrand(s: SimState): number {
  s.rivalRng = ((s.rivalRng ?? 0) + 0x6d2b79f5) >>> 0;
  let tm = s.rivalRng;
  tm = Math.imul(tm ^ (tm >>> 15), tm | 1);
  tm ^= tm + Math.imul(tm ^ (tm >>> 7), tm | 61);
  return ((tm ^ (tm >>> 14)) >>> 0) / 4294967296;
}
const rpick = <T>(s: SimState, a: readonly T[]) => a[Math.floor(rrand(s) * a.length)];
function makeRivals(s: SimState) {
  s.rivalRng = (Math.imul(s.rng0, 31) + 7) >>> 0;
  const names = [...RIVAL_HANDLES];
  s.rivals = Array.from({ length: RIVALS.count }, (_, id) => {
    const handle = names.splice(Math.floor(rrand(s) * names.length), 1)[0];
    // New Game+: your old crew takes the first places (the dice still roll, so nothing else moves).
    const mate = s.setup.crew?.[id];
    const d = rpick(s, CITY.map((c) => c.id));
    // Staggered: their pings spread across the day, between yours.
    return { id, name: mate?.alias ?? handle, hood: mate?.hood ?? 0, ...(mate ? { crew: true } : {}), d, at: { ...rpick(s, CITY[d].streets) }, next: s.t + Math.round(RIVALS.every * (id + 1) / (RIVALS.count + 1)), moveAt: s.t + RIVALS.move * rrand(s), last: null, doomAt: null, caught: null };
  });
  colourRivals(s, 0);
  // The corp's scanners start out split across all of you.
  s.ping.next += RIVALS.split * RIVALS.count;
  gatherCrew(s);
}
/** The crew outside the hideout (decision 154): everyone on the street around you, each with a road out of their own,
 *  waiting for the clock to start (the first tick lets them go). */
function gatherCrew(s: SimState) {
  const g = grid(s), r = s.runner.pos, h = s.hideout;
  const f = h ? { x: Math.sign(h.out.x - h.door.x), y: Math.sign(h.out.y - h.door.y) } : { x: 0, y: 1 };
  const side = { x: -f.y, y: f.x }, k = BODY.spread;
  const spots = [{ x: side.x * k, y: side.y * k }, { x: -side.x * k, y: -side.y * k }, { x: f.x * k + side.x, y: f.y * k + side.y }];
  const exits = exitsOf(s);
  // Different roads out, sides first: a gate on each side before a second lane or the metro.
  // Tie-free (rank, then shuffled place), so every engine sorts it the same (like `shuffled`: runs replay alike everywhere).
  const order = rshuffle(s, exits).map((e, i) => ({ ...e, i })).sort((a, b) => a.rank - b.rank || a.i - b.i);
  const used = new Set<string>();
  rivalsLeft(s).forEach((x, i) => {
    const pos = g.nearestWalkable({ x: r.x + spots[i % spots.length].x, y: r.y + spots[i % spots.length].y });
    const e = order.find((o) => !used.has(o.key)) ?? order[i % order.length];
    if (!e) return;
    used.add(e.key);
    x.d = s.d; x.at = { ...pos };
    x.body = { pos, path: [], progress: 0, exit: e.far, to: e.to, speed: BODY.run, hold: true, chaser: null, why: 'crew' };
  });
}
/** Every way a hacker can leave your district on foot: each road out (into its pocket) and each metro entrance (to -1).
 *  `rank` 0 for a side's middle lane, 1 for its other lanes, 2 for the metro; `key` keeps a side to one hacker. */
function exitsOf(s: SimState): { at: Pos; far: Pos; to: number; rank: number; key: string }[] {
  const d = district(s), g = d.grid, out: { at: Pos; far: Pos; to: number; rank: number; key: string }[] = [];
  for (const side of Object.keys(d.gates) as Side[]) {
    const to = d.gates[side];
    if (typeof to !== 'number') continue;
    // `far`: on down the pocket, past the sign, fading out at the map's edge (owner, Dec 2026).
    GATES[side].forEach((c, lane) => out.push({ at: g.nearestWalkable(centre(c)), far: pocketEnd(g, side, lane), to, rank: lane === 1 ? 0 : 1, key: side }));
  }
  g.spots('S').forEach((p, i) => { const at = g.nearestWalkable(p); out.push({ at, far: at, to: -1, rank: 2, key: `S${i}` }); });
  return out;
}
/** Distance from `p` to the segment a–b. */
const segDist = (p: Pos, a: Pos, b: Pos) => {
  const vx = b.x - a.x, vy = b.y - a.y, L = vx * vx + vy * vy || 1, k = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L));
  return Math.hypot(p.x - a.x - vx * k, p.y - a.y - vy * k);
};
const rshuffle = <T>(s: SimState, xs: readonly T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rrand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** A hacker bolts for a road out of your district: the one furthest from whoever is after them. */
function bolt(s: SimState, x: Rival, from: Pos, away: Pos | null, why: RivalBody['why']) {
  // Never straight back out of the pocket they just ran in by.
  const g = grid(s), inBy = gateAt(s.d, from)?.side, all0 = exitsOf(s), all = all0.some((e) => e.key !== inBy) ? all0.filter((e) => e.key !== inBy) : all0;
  const roads = all.filter((e) => e.rank < 2), exits = roads.length ? roads : all;
  if (!exits.length) return null;
  // Away from the hunter, and past you if it can be: the route's closest pass to you counts against it (decision 154).
  const you = s.runner.pos, pass = (e: { at: Pos }) => segDist(you, from, e.at);
  const score = (e: { at: Pos }) => (away ? dist(e.at, away) - dist(e.at, from) * 0.6 : 0) - pass(e) * BODY.past + rrand(s) * 4;
  const e = exits.reduce((a, b) => (score(b) > score(a) ? b : a));
  const pos = g.nearestWalkable(from);
  x.d = s.d; x.at = { ...pos };
  // The doomed are cornered in the pocket, still in sight; the rest run on down it and fade out.
  const exit = x.doomAt !== null ? e.at : e.far;
  x.body = { pos, path: g.path(pos, exit), progress: 0, exit, to: e.to, speed: x.doomAt !== null ? BODY.doomed : BODY.run, chaser: null, why, doomed: x.doomAt !== null };
  return x.body;
}
/** A hacker leaving your district for `to` on foot: a walk to that road's middle lane, past you if you're in the way. */
function leaveOnFoot(s: SimState, x: Rival, to: number) {
  const g = grid(s), d = district(s), side = (Object.keys(d.gates) as Side[]).find((k) => d.gates[k] === to);
  if (!side) { x.d = to; x.at = { ...rpick(s, CITY[to].streets) }; return; }
  const exit = pocketEnd(g, side, 1), pos = g.nearestWalkable(x.at);
  x.body = { pos, path: g.path(pos, exit), progress: 0, exit, to, speed: BODY.walk, chaser: null, why: 'passing' };
  maybeRoofs(s, x);
}
/** A hacker passing through: in by the road from `from`, then into the crowd on some street. */
function passThrough(s: SimState, x: Rival, from: number) {
  const g = grid(s), pos = inFrom(s, from), to = rpick(s, district(s).streets);
  x.body = { pos, path: g.path(pos, to), progress: 0, exit: to, to: s.d, speed: BODY.walk, chaser: null, why: 'passing' };
}
/** Where a hacker coming in from `from` first shows: fading in at the far end of the pocket on that road (owner, Dec 2026). */
const inFrom = (s: SimState, from: number) => wayIn(s.d, from) ?? gateArrival(s.d, from);
/** Where a hacker who left by `to` turns up: the road in from here, a metro station, or (no metro) any street. */
function landRival(s: SimState, x: Rival, to: number) {
  if (to >= 0 && to !== s.d) { x.d = to; x.at = gateArrival(to, s.d); return; }
  const others = (SUBWAY.length > 1 ? SUBWAY : CITY.map((c) => c.id)).filter((d) => d !== s.d);
  x.d = others.length ? rpick(s, others) : s.d;
  const st = CITY[x.d].grid.spots('S');
  x.at = st.length ? CITY[x.d].grid.nearestWalkable(rpick(s, st)) : { ...rpick(s, CITY[x.d].streets) };
}
/** Bodies leave with you: a trip settles every hacker you can see where they were heading. */
function settleBodies(s: SimState) {
  for (const x of s.rivals ?? []) {
    const b = x.body;
    if (!b) continue;
    x.body = null;
    if (b.caughtAt !== undefined || x.caught !== null) continue;
    if (b.to === s.d) x.at = { ...b.exit }; else landRival(s, x, b.to);
  }
  for (const h of s.hunters) h.prey = undefined;
}
/** A hacker grabbed (decision 133), and if it happened in front of you, the hunter's radio tells you it was a fake. */
function catchRival(s: SimState, x: Rival, by?: Hunter) {
  x.caught = s.t; x.doomAt = null;
  const left = rivalsLeft(s).length, where = CITY[x.d];
  const rest = left ? t('{0} other hacker{1} still out there.', left, left === 1 ? '' : 's') : t('You are the last hacker they are hunting.');
  note(s, 'rival', t('{0} was caught in {1}', x.name, where.name), { d: x.d });
  toast(s, t('🚨 {0} was caught in {1} {2}. {3}', x.name, where.icon, where.name, rest), by?.pos, by ? { kind: 'hunter', id: by.id } : undefined, by ? rline(s, CHATTER.radioCaught) : undefined);
  if (x.body && x.d === s.d && by) {
    x.body.caughtAt = s.t; x.body.path = []; x.body.chaser = by.id;
    by.prey = undefined; by.mode = 'investigate'; by.target = { ...by.pos }; by.path = []; by.giveUpAt = s.t + BODY.held; by.repathAt = s.t + BODY.held; by.lead = N_('another hacker\'s ping');
  } else if (x.body) x.body = null;
}
const rline = (s: SimState, xs: string[]) => xs[Math.floor(rrand(s) * xs.length)];
/** Bodies on your streets (decision 154): they run their route, hunters who see one give chase, the doomed get grabbed. */
function runBodies(s: SimState, dt: number) {
  const g = grid(s), hs = huntersHere(s);
  for (const x of s.rivals ?? []) {
    const b = x.body;
    if (!b) continue;
    s.bodyAt = s.t;
    if (x.d !== s.d) { x.body = null; continue; }
    if (b.caughtAt !== undefined) { if (s.t - b.caughtAt >= BODY.held) x.body = null; continue; }
    if (b.hold) {
      // The clock starts: off they go, each with a word of their own.
      // One after another as they pull apart, not all at once over one huddle.
      b.hold = false; b.path = g.path(b.pos, b.exit); b.sayAt = s.t + x.id * BODY.say;
    }
    if (b.sayAt !== undefined && s.t >= b.sayAt) {
      const ls = x.crew ? CHATTER.partCrew : CHATTER.part;
      toast(s, '', b.pos, { kind: 'rival', id: x.id }, ls[(s.rng0 + x.id) % ls.length]);
      b.sayAt = undefined;
    }
    const was = { ...b.pos };
    if (b.move) {
      if (s.t >= b.move.until) { b.pos = { ...b.move.to }; b.z = b.move.h1 > 0 ? 1 : 0; b.move = undefined; b.path = []; b.progress = 0; nextLeg(s, b); }
      x.at = { ...b.pos };
      continue;
    }
    if (b.roof && !b.path.length) nextLeg(s, b);
    if (b.z) step(b, b.speed, dt); else walk(s, b, b.speed, dt);
    x.at = { ...b.pos };
    if (b.roof || b.move) continue;
    if (b.chaser === null && b.why !== 'passing') {
      const h = hs.filter((h) => h.mode === 'patrol' && h.prey === undefined && s.t >= h.blindUntil && dist(h.pos, b.pos) <= BODY.notice && g.lineOfSight(h.pos, b.pos)).sort((p, q) => dist(p.pos, b.pos) - dist(q.pos, b.pos))[0];
      if (h) {
        b.chaser = h.id;
        h.prey = x.id; h.mode = 'investigate'; h.target = { ...b.pos }; h.repathAt = 0; h.giveUpAt = s.t + RIVALS.search; h.lead = N_('a hacker on the run');
        toast(s, '', h.pos, { kind: 'hunter', id: h.id }, rline(s, CHATTER.radioChase));
        toast(s, '', b.pos, { kind: 'rival', id: x.id }, vary(s, x.id, CHATTER.seen));
      }
    }
    const ch = b.chaser !== null ? hs.find((h) => h.id === b.chaser && h.prey === x.id) : undefined;
    if (b.chaser !== null && !ch) b.chaser = null;
    if (ch && b.doomed && dist(ch.pos, b.pos) <= GRAB_RANGE + 0.5) { catchRival(s, x, ch); continue; }
    if (!b.path.length && dist(b.pos, b.exit) < 2) {
      // Doomed with a hunter on their heels: cornered at the road out (a van across it, a locked gate), waiting for the grab.
      if (b.doomed && ch) continue;
      // Gone: down the road, into the metro, or lost in the crowd.
      x.body = null;
      if (ch) { ch.prey = undefined; ch.target = { ...b.pos }; }
      if (b.to === s.d) x.at = { ...b.pos }; else {
        landRival(s, x, b.to);
        // Just faded out down a road: not straight back in by the same one (owner, Dec 2026).
        x.moveAt = Math.max(x.moveAt, s.t + RIVALS.move * 0.5);
      }
    } else if (!b.path.length && eq(was, b.pos)) b.path = g.path(b.pos, b.exit);
  }
}
/** The next leg of a hacker's rooftop route; with none left, back to the road out. */
function nextLeg(s: SimState, b: RivalBody) {
  const leg = b.roof?.shift();
  if (b.roof && !b.roof.length) b.roof = undefined;
  if (!leg) { b.z = 0; b.path = grid(s).path(b.pos, b.exit); return; }
  if ('walk' in leg) { const g = leg.z ? roofs(s).grid : grid(s); b.z = leg.z; b.path = g.path(b.pos, leg.walk); return; }
  b.move = { ...leg, t0: s.t, until: s.t + leg.dur };
}
/** A rooftop way from `b` toward its road out: up the nearest ladders, across leaps, down a street cable (best) or
 *  another ladder that lands nearer the exit. Null when no such way helps. */
function roofRun(s: SimState, b: RivalBody): RoofLeg[] | null {
  const R = roofs(s), H = (p: Pos) => R.h[Math.floor(p.y / SCALE) * R.CW + Math.floor(p.x / SCALE)] ?? 0;
  const far = dist(b.pos, b.exit);
  let best: { legs: RoofLeg[]; score: number } | null = null;
  for (const l of [...R.ladders].filter((l) => dist(l.foot, b.pos) < 36).sort((p, q) => dist(p.foot, b.pos) - dist(q.foot, b.pos)).slice(0, 3)) {
    const downs: { island: number; at: Pos; to: Pos; verb: 'ride' | 'descend'; cable?: number; h1: number }[] = [
      ...R.cables.filter((c) => c.toIsland < 0).map((c) => ({ island: c.island, at: c.from, to: c.to, verb: 'ride' as const, cable: c.id, h1: 0 })),
      ...R.ladders.filter((o) => o.id !== l.id).map((o) => ({ island: o.island, at: o.top, to: o.foot, verb: 'descend' as const, h1: 0 })),
    ];
    for (const d of downs) {
      const land = dist(d.to, b.exit);
      if (land > far * 0.8) continue;
      const route = leapRoute(R, l.island, d.island);
      if (!route) continue;
      const score = land + route.length * 6 + dist(l.foot, b.pos) * 0.5 - (d.verb === 'ride' ? 12 : 0);
      if (best && score >= best.score) continue;
      const legs: RoofLeg[] = [{ walk: l.foot, z: 0 }, { verb: 'climb', from: l.foot, to: l.top, h0: 0, h1: H(l.top), dur: ROOF.hunterClimb * 0.6 }];
      let at = l.top;
      for (const st of route) {
        legs.push({ walk: st.at, z: 1 }, { verb: 'leap', from: st.at, to: st.land, h0: H(st.at), h1: H(st.land), dur: ROOF.leap });
        at = st.land;
      }
      void at;
      legs.push({ walk: d.at, z: 1 }, { verb: d.verb, from: d.at, to: d.to, h0: H(d.at), h1: d.h1, dur: d.verb === 'ride' ? dist(d.at, d.to) / ROOF.cableSpeed : ROOF.hunterClimb * 0.6, cable: d.cable });
      best = { legs, score };
    }
  }
  return best?.legs ?? null;
}
/** A hacker on foot may take the roofs; the first one always does when a way exists, to show you (decision 174). */
function maybeRoofs(s: SimState, x: Rival) {
  const b = x.body;
  if (!b || (s.roofShown && rrand(s) >= 0.2)) return;
  const legs = roofRun(s, b);
  if (!legs) return;
  b.roof = legs; b.path = [];
  if (!s.roofShown) { s.roofShown = true; toast(s, '', b.pos, { kind: 'rival', id: x.id }, t('🪜 Roofs are quicker. Watch me.')); }
}
/** The hackers, in the order the others get them (never yours, never twice). */
const RIVAL_HOODS = [1, 2, 3, 0, 4, 5, 6];
/** One hoodie colour per other hacker, none of them yours (`youHood`, an index into HOODS). */
export function colourRivals(s: SimState, youHood: number) {
  const xs = s.rivals ?? [];
  // Your old crew keeps the hoodie they escaped in, unless it's yours now or already taken.
  const keep = new Set<number>(), own = new Set<Rival>();
  for (const x of xs) if (x.crew && x.hood !== youHood && HOODS[x.hood] && !keep.has(x.hood)) { keep.add(x.hood); own.add(x); }
  const pool = RIVAL_HOODS.filter((i) => i !== youHood && HOODS[i] && !keep.has(i));
  let k = 0;
  for (const x of xs) if (!own.has(x)) x.hood = pool[k++ % pool.length];
}
/** Dark or white text, whichever reads better on a #rrggbb background. */
export const inkOn = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 140 ? '#05070a' : '#ffffff'; };
/** A hacker's colour as #rrggbb. */
export const rivalColour = (x: Rival) => HOODS[x.hood]?.c ?? '#be78ff';
export const rivalsLeft = (s: SimState) => (s.rivals ?? []).filter((x) => x.caught === null);
/** The other hackers move about, get pinged, and some get caught. Hunters in your district answer their pings too. */
function runRivals(s: SimState) {
  if (s.travel) settleBodies(s);
  const here = (x: Rival) => x.d === s.d && !s.travel;
  for (const x of rivalsLeft(s)) {
    if (x.doomAt !== null && s.t >= x.doomAt) {
      // Running from a hunter in front of you: the grab happens on screen (runBodies), unless it drags on.
      if (x.body && here(x) && x.body.chaser !== null && s.t < x.doomAt + BODY.grace) continue;
      catchRival(s, x);
      continue;
    }
    if (!x.body && s.t >= x.moveAt && x.doomAt === null) {
      x.moveAt = s.t + RIVALS.move * (0.5 + rrand(s));
      const next = Object.values(CITY[x.d].gates).filter((v): v is number => typeof v === 'number');
      if (next.length && rrand(s) < RIVALS.travel) {
        const from = x.d, to = rpick(s, next);
        // Through your streets (decision 154): out by the road you can see, or in by one and into the crowd.
        if (here(x)) leaveOnFoot(s, x, to);
        else { x.d = to; x.at = { ...rpick(s, CITY[x.d].streets) }; if (here(x)) passThrough(s, x, from); }
      } else x.at = CITY[x.d].grid.nearestWalkable({ x: x.at.x + (rrand(s) - 0.5) * 2 * RIVALS.wander, y: x.at.y + (rrand(s) - 0.5) * 2 * RIVALS.wander });
    }
    if (s.t < x.next) continue;
    x.next = s.t + RIVALS.every;
    const g = CITY[x.d].grid, a = rrand(s) * Math.PI * 2, k = rrand(s) * PING.radius * 0.6;
    const at = g.nearestWalkable({ x: x.at.x + Math.cos(a) * k, y: x.at.y + Math.sin(a) * k });
    x.last = { d: x.d, at, r: PING.radius, t: s.t };
    const n = s.hunters.filter((h) => h.district === x.d).length;
    const crowd = Math.min(RIVALS.crowd[1], Math.max(RIVALS.crowd[0], n / HUNTERS_PER_DISTRICT));
    if (rrand(s) < (RIVALS.catchBase + RIVALS.catchPerDay * (dayOf(s.t) - 1)) * crowd) x.doomAt = s.t + RIVALS.found;
    // Pinged next door, they may run your way (decision 154): in by the road between, hunted across your streets.
    let from = at;
    if (!here(x) && !s.travel && !x.body && Object.values(district(s).gates).includes(x.d) && rrand(s) < BODY.flee) {
      from = inFrom(s, x.d); x.d = s.d;
    }
    // In your district you see it happen (decision 154): the hacker bolts from the ping for a road out, and the nearest
    // patrolling hunter runs after them. One the dice doomed runs slower and is grabbed in front of you.
    if (here(x)) hunted(s, x, from, N_('another hacker\'s ping'));
  }
  // A quiet spell (decision 154): a patrol next door spots one of the crew, and they run your way.
  if (!s.travel && !inChase(s) && s.t - (s.bodyAt ?? s.t) > BODY.lull) {
    const nb = Object.values(district(s).gates).filter((v): v is number => typeof v === 'number');
    const free = rivalsLeft(s).filter((x) => !x.body && x.doomAt === null && x.d !== s.d);
    const near = free.filter((x) => nb.includes(x.d));
    const x = near.length ? rpick(s, near) : free.length ? rpick(s, free) : null;
    s.bodyAt = s.t;
    if (x && nb.length) { const by = nb.includes(x.d) ? x.d : rpick(s, nb); x.d = s.d; hunted(s, x, inFrom(s, by), N_('a hacker on the run')); }
  }
}
/** A hacker running across your district with the nearest patrolling hunter after them (decision 154). */
function hunted(s: SimState, x: Rival, from: Pos, lead: string) {
  const hs = huntersHere(s).filter((h) => h.mode === 'patrol').sort((p, q) => dist(p.pos, from) - dist(q.pos, from)).slice(0, RIVALS.hunters);
  // Already on your streets: that hacker is the one they run after.
  const b = x.body && x.body.caughtAt === undefined && !x.body.hold ? x.body : bolt(s, x, from, hs[0]?.pos ?? null, 'pinged');
  if (b && x.doomAt !== null) {
    b.doomed = true; b.speed = BODY.doomed;
    // Cornered in the pocket where you can still see the grab, not faded out at its far end.
    const ga = gateAt(s.d, b.exit);
    if (ga) { b.exit = grid(s).nearestWalkable(centre(GATES[ga.side][ga.lane])); b.path = grid(s).path(b.pos, b.exit); }
  }
  for (const h of hs) { h.mode = 'investigate'; h.target = b ? { ...b.pos } : grid(s).nearestWalkable({ x: from.x + (rrand(s) - 0.5) * PING.radius, y: from.y + (rrand(s) - 0.5) * PING.radius }); h.repathAt = 0; h.giveUpAt = s.t + RIVALS.search; h.lead = lead; if (b) { h.prey = x.id; b.chaser = h.id; } }
  if (b) toast(s, '', b.pos, { kind: 'rival', id: x.id }, rline(s, x.crew ? CHATTER.crew : lead === 'a hacker on the run' ? CHATTER.flushed : CHATTER.pinged));
}
/** Perks you brought into the run (decision 81). */
function applyPerks(s: SimState, perks: PerkKey[]) {
  s.perks = [...perks];
  const r = s.runner;
  if (perks.includes('bottle')) { r.needs = { thirst: 100, hunger: 100, energy: 100 }; s.fedUntil = s.t + PERK_TUNING.fedMinutes; }
  if (perks.includes('safehouse')) s.jokers.unshift('safehouse');
  if (perks.includes('burner')) s.jokers.push(pick(s, START_JOKERS.filter((j) => !s.jokers.includes(j))));
  if (perks.includes('gobag')) r.look = pick(s, s.npcs).role;
  if (perks.includes('jammer')) s.ping.next += JAMMER;
}

// ---------- NPC schedules and moods ----------
/** Where an NPC wants to be at time t (Sims-like daily schedule). */
export function scheduleTarget(n: Npc, tm: number): Pos {
  const h = hour(tm);
  if (n.staff) return within(h, CAFE_HOURS) ? n.staff.post : n.home;
  if (h < 7 || h >= 22) return n.home;
  const streets = CITY[n.district].streets;
  switch (n.role) {
    case 'worker': return h < 12 || (h >= 13 && h < 17) ? n.work : h < 13 || h < 19 ? n.cafe : n.home;
    case 'cleaner': return h < 20 ? streets[(Math.floor(tm / 45) + n.id * 3) % streets.length] : n.home;
    case 'visitor': return h < 11 ? n.cafe : h < 20 ? n.park : n.cafe;
    case 'local': return h < 10 ? n.cafe : h < 16 ? n.park : h < 19 ? n.cafe : n.home;
  }
}
/** Bedtime (22:00–07:00): people walk to their own door and go in. Inside they can't be seen, met, or questioned. */
export const bedtime = (tm: number) => { const h = hour(tm); return h >= 22 || h < 7; };
/** The street tile at a person's front door (home is the house cell itself). */
const doors = new WeakMap<Npc, { home: Pos; door: Pos }>();
export const doorOf = (n: Npc) => {
  const c = doors.get(n);
  if (c && c.home === n.home) return c.door;
  const door = CITY[n.district].grid.nearestWalkable(n.home);
  doors.set(n, { home: n.home, door });
  return door;
};
export const npcInBed = (s: SimState, n: Npc) => bedtime(s.t) && dist(n.pos, doorOf(n)) < 1.5 && s.escort?.npc !== n.id && s.goal?.npc !== n.id && s.stay?.npc !== n.id && s.talk?.npc !== n.id;
const busy = (n: Npc, tm: number) => {
  const h = hour(tm);
  return (n.role === 'worker' && ((h >= 8 && h < 12) || (h >= 13 && h < 17)) && dist(n.pos, n.work) < 6) || (n.role === 'cleaner' && h >= 7 && h < 20);
};
export function mood(s: SimState, n: Npc): Mood {
  if (n.loyal) return 'loyal';
  if (n.hostileUntil > s.t) return 'hostile';
  if (n.suspiciousUntil > s.t || n.informant) return 'suspicious';
  const h = hour(s.t);
  if (n.snubUntil > s.t) return 'busy';
  const talking = s.talk?.npc === n.id;
  if (!talking && (h >= 22 || h < 6)) return 'tired';
  if (!talking && busy(n, s.t)) return 'busy';
  if (n.affinity >= 1) return 'friendly';
  return 'neutral';
}

// ---------- runner actions ----------
/** A ride to another district, or a night behind a door (a couch, a safehouse), runs to its end: no order, stop or
 *  joker cuts it short (owner, Dec 2026). The walk there, a shelter bed and sleeping rough stay yours to break off. */
export const inputLocked = (s: SimState) => !!s.travel || !!s.onboard || (!!s.stay && !!s.runner.sleep) || !!s.runner.stun;
/** Do an action now: it replaces whatever you were doing (no queue). */
export function queue(s: SimState, a: Action) {
  const r = s.runner;
  if (inputLocked(s) || s.result) return;
  // Taps go to the level you're on (owner, decision 174): ladders are the way between.
  if (onRoof(s) ? a.kind === 'npc' || a.kind === 'lift' || (a.kind === 'spot' && !ROOF_VERBS.has(a.verb)) : a.kind === 'spot' && ROOF_VERBS.has(a.verb) && a.verb !== 'sleep') return;
  // From inside the dumpster you can dig through it without climbing out (decision 173).
  if (r.hiding && a.kind === 'spot' && a.verb === 'search' && r.bin && eq(cellOf(a.at), cellOf(r.bin))) { r.queue = [a]; r.current = null; r.path = []; return; }
  if (r.hiding && a.kind === 'spot' && a.verb === 'hide' && r.bin && eq(cellOf(a.at), cellOf(r.bin))) return;
  if (r.sleep) wake(s, t('You got up.'));
  if (r.hiding) unhide(s);
  if (r.idle) r.idle = null;
  // A stray tap doesn't throw the plan away (decision 138): it waits on your GPS.
  pauseEscort(s);
  r.queue = [a];
  r.current = null;
  r.path = [];
}
/** A stray tap or push doesn't throw the plan away (decision 138): the walk you were on waits on your GPS. */
function pauseEscort(s: SimState) {
  if (s.escort) { s.goal = { ...s.escort, d: s.d }; s.escort = null; toast(s, t('📍 {0} on your GPS.', goalIcon(s.goal))); }
}
/** Direct movement (owner, Dec 2026). `slowest`: walking pace at the lightest push; `full`: push for full pace; `slide`:
 *  how far off your push (cosine) you still slide along a wall; `hop`: below this a fence ahead is hopped, not slid along. */
export const DRIVE = { slowest: 0.45, full: 0.7, slide: 0.3, hop: 0.6 };
/** Walk the way `v` points (tiles; its length 0..1 is how hard you push) until called with null. No waypoint, no path:
 *  every small step is chosen as you go. A fresh push takes over like a tap: you get up, a walk you tapped is dropped, a
 *  walk to your GPS goal waits on the GPS. A tap or Act while you push still wins; you carry on once it's done. */
export function drive(s: SimState, v: Pos | null) {
  const r = s.runner, m = v ? Math.hypot(v.x, v.y) : 0;
  if (!v || m < 1e-3 || inputLocked(s) || s.result) { r.drive = null; return; }
  const u = { x: v.x / m, y: v.y / m }, k = Math.min(1, m);
  // In a dumpster a push peeks over the edge it points at; only a longer push climbs out (decision 173, `climbOut`).
  if (r.hiding && !s.travel) { r.drive = null; peek(s, binSide(u)); return; }
  if (!r.drive) {
    const a = r.queue[0];
    // Halfway over a fence: land first.
    if (!(a?.kind === 'spot' && a.verb === 'hop')) {
      if (r.sleep) wake(s, t('You got up.'));
      if (r.hiding) unhide(s);
      if (r.idle) r.idle = null;
      pauseEscort(s);
      r.queue = []; r.current = null;
      // A step already under way finishes (no snap back); the rest of a tapped walk is dropped.
      r.path = r.path.slice(0, 1);
    }
    r.driveOff = 0;
  } else {
    const o = Math.hypot(r.drive.x, r.drive.y);
    if ((r.drive.x * u.x + r.drive.y * u.y) / o < 0.995) r.driveOff = 0;
  }
  r.drive = { x: u.x * k, y: u.y * k };
}
/** The next small step for a push along unit `u`, or null when nothing gives (a fence ahead gets hopped instead). Of the
 *  two grid directions either side of `u`, the one that keeps you closest to the pushed line; if a wall blocks both, the
 *  open direction nearest to `u` (sliding along it). */
function driveStep(s: SimState, u: Pos): Pos | null {
  const r = s.runner, g = rgrid(s), off = r.driveOff ?? 0;
  const opts = DIRS8.map((d) => ({ d, cos: (d.x * u.x + d.y * u.y) / Math.hypot(d.x, d.y), open: g.canStep(r.pos, { x: r.pos.x + d.x, y: r.pos.y + d.y }) && !solidAt(s, { x: r.pos.x + d.x, y: r.pos.y + d.y }, r) }))
    .sort((a, b) => b.cos - a.cos);
  const cross = (d: Pos) => u.x * d.y - u.y * d.x;
  const near = opts.slice(0, 2).filter((o) => o.open);
  if (near.length) {
    const o = near.reduce((a, b) => (Math.abs(off + cross(b.d)) < Math.abs(off + cross(a.d)) ? b : a));
    r.driveOff = Math.max(-1, Math.min(1, off + cross(o.d)));
    return { x: r.pos.x + o.d.x, y: r.pos.y + o.d.y };
  }
  const slide = opts.find((o) => o.open && o.cos >= DRIVE.slide);
  // Run into a ladder, a roof's edge by a ladder, a gap you can leap or a cable's anchor and you take it (decision 174).
  if (!slide || slide.cos < DRIVE.hop) {
    const via = runInto(s, u);
    if (via) { r.queue = [{ kind: 'spot', ...via }]; r.path = []; return null; }
  }
  if (!onRoof(s) && (!slide || slide.cos < DRIVE.hop)) {
    // Run into a fence and you hop it (owner, Dec 2026).
    for (const reach of [1, 2]) {
      const ahead = { x: Math.round(r.pos.x + u.x * reach), y: Math.round(r.pos.y + u.y * reach) };
      if (g.cellAt(ahead) !== 'f') continue;
      const hop = fenceHop(s, cellOf(ahead));
      if (hop && dist(hop.at, r.pos) <= 3) { r.queue = [{ kind: 'spot', ...hop }]; r.path = []; return null; }
    }
  }
  r.driveOff = 0;
  return slide ? { x: r.pos.x + slide.d.x, y: r.pos.y + slide.d.y } : null;
}
function runDrive(s: SimState, dt: number) {
  const r = s.runner, d = r.drive!, m = Math.hypot(d.x, d.y), u = { x: d.x / m, y: d.y / m };
  const gait = DRIVE.slowest + (1 - DRIVE.slowest) * Math.min(1, m / DRIVE.full);
  r.progress += SPEED.runner * runnerSlow(s) * feet(s) * gait * dt;
  for (let i = 0; i < 8; i++) {
    if (!r.path.length) {
      const n = driveStep(s, u);
      if (!n) { r.progress = 0; return; }
      r.path = [n];
    }
    const L = stepLength(r.pos, r.path[0]);
    if (r.progress < L) return;
    r.progress -= L;
    r.pos = r.path.shift()!;
  }
}
export function cancel(s: SimState, i: number) {
  const r = s.runner;
  if (inputLocked(s)) return;
  // In a dumpster, stop backs out one step at a time (decision 173): a search, then the peek, then the lid.
  if (i === 0 && r.hiding) {
    if (r.current || r.queue.length) { r.current = null; r.queue = []; }
    else if (r.peek != null) r.peek = null;
    else climbOut(s);
    return;
  }
  if (i === 0) { r.current = null; r.path = []; if (r.sleep) wake(s, t('You got up.')); if (r.hiding) unhide(s); if (r.idle) r.idle = null; }
  r.queue.splice(i, 1);
}
function wake(s: SimState, why: string) {
  const sl = s.runner.sleep;
  if (sl?.quality === 'couch' && sl.since !== undefined && s.t - sl.since >= COUCH_NIGHT * 60) {
    for (const k of Object.keys(s.runner.needs) as Need[]) s.runner.needs[k] = 100;
    why = t('☀️ A night on a couch, breakfast and a shower: you feel brand new.');
    note(s, 'couch', t('A night on a couch: fully rested'));
  }
  s.runner.sleep = null;
  // Morning at a host's: you both step out of the front door and say goodbye.
  if (s.stay) {
    const st = s.stay, g = grid(s);
    s.stay = null;
    s.runner.pos = { ...st.door };
    if (st.npc === null) { toast(s, why); toast(s, t('🏠 You lock the safehouse behind you. Back on the streets.')); return; }
    const host = s.npcs[st.npc];
    host.pos = g.nearestWalkable({ x: st.door.x + 2, y: st.door.y + 1 }); host.path = []; host.idleUntil = s.t + 10;
    toast(s, why);
    const bye = pick(s, [t('Take care out there!'), t('Door\'s always open. Mostly.'), t('Good luck, stranger.'), t('Stay safe, okay?')]);
    toast(s, `🙂 "${bye}"`, host.pos, { kind: 'npc', id: host.id }, bye);
    return;
  }
  if (s.runner.queue[0]?.kind === 'spot' && (s.runner.queue[0] as { verb: string }).verb === 'sleep') s.runner.queue.shift();
  toast(s, why);
}
export const goalIcon = (e: Escort) => (e.lift !== undefined ? '🚗' : e.npc === null ? '🏠' : '🛋️');
/** Where you're headed right now: the walk you're on, or the one waiting on your GPS here. */
export const gpsGoal = (s: SimState): (Escort & { live: boolean }) | null =>
  s.escort ? { ...s.escort, live: true } : s.goal && s.goal.d === s.d && !s.travel ? { ...s.goal, live: false } : null;
/** Drop a remembered goal, saying why. */
function loseGoal(s: SimState, why: 'far' | 'spotted') {
  const e = s.goal;
  if (!e) return;
  s.goal = null;
  if (why === 'far') toast(s, e.lift !== undefined ? t('👋 You lost them. The lift is off.') : t('👋 You lost them. The couch is off.'));
  else toast(s, e.lift !== undefined ? t('🚨 Spotted! No time for the car.') : e.npc === null ? t('🚨 Spotted! The safehouse is burned.') : t('🚨 Spotted! The couch is off.'));
}
/** A remembered goal: lost if you stray from your host, picked up again once you're there. */
function runGoal(s: SimState) {
  const e = s.goal, r = s.runner;
  if (!e) return;
  if (e.d !== s.d || s.travel) { s.goal = null; return; }
  if (inChase(s)) { loseGoal(s, 'spotted'); return; }
  if (e.npc !== null && dist(s.npcs[e.npc].pos, r.pos) > GOAL_LEASH) { loseGoal(s, 'far'); return; }
  // While you push the stick you're steering yourself: let go near it and you walk on together.
  const free = !r.drive && !r.current && !r.sleep && !r.hiding && !r.idle && (!r.queue.length || r.queue[0].kind === 'walk');
  // There, or tapped it again: walk on together.
  const toIt = r.queue[0]?.kind === 'walk' && dist(r.queue[0].to, e.at) <= GOAL_REACH;
  if (free && (toIt || dist(r.pos, e.at) <= GOAL_REACH)) {
    const { d: _d, ...esc } = e;
    s.goal = null;
    s.escort = esc;
    r.queue = []; r.path = [];
  }
}
const targetPos = (s: SimState, a: Action): Pos =>
  a.kind === 'walk' ? a.to : a.kind === 'spot' ? (a.veh !== undefined ? carTarget(s, a) ?? a.at : a.at) : a.kind === 'lift' ? s.hunters[a.hunter].pos : s.npcs[a.npc].pos;
/** Where a traffic action goes (the vehicle keeps driving): a van's back step, or the car itself for its alarm. */
const carTarget = (s: SimState, a: Extract<Action, { kind: 'spot' }>): Pos | null => {
  const v = carOf(s, a.veh);
  return v ? (a.verb === 'hitch' ? grid(s).nearestWalkable(rearStep(v)) : v.pos) : null;
};

export type SpotOption = { at: Pos; spot: SpotKind; verb: SpotVerb; dest?: number; land?: Pos; label?: string; wait?: number; why?: string; veh?: number };
const useKey = (s: SimState, verb: SpotVerb, at: Pos) => { const c = cellOf(at); return `${verb}@${s.d}:${c.x},${c.y}`; };
/** Minutes until this place lets you do that again (0 = now), or a reason it's shut. */
export function spotWait(s: SimState, verb: SpotVerb, at: Pos): { wait: number; why?: string } {
  // Global cooldowns count too, so the button shows them.
  const global = verb === 'tip' ? s.cooldown.tip : verb === 'leftovers' ? s.cooldown.leftovers : verb === 'soup' ? s.cooldown.soup : verb === 'alarm' ? s.used.alarm ?? 0 : 0;
  const until = Math.max(s.used[useKey(s, verb, at)] ?? 0, global);
  return { wait: Math.max(0, until - s.t) };
}
const markUsed = (s: SimState, verb: SpotVerb, at: Pos) => {
  const k = useKey(s, verb, at), c = verb === 'ride' && buffOn(s, 'zipclip') ? 0 : LIMIT.cool[verb];
  if (c) s.used[k] = s.t + c;
  // A bin takes 3 searches, then it's picked clean until the next refill.
  if (verb === 'search') {
    const n = (s.used[`n:${k}`] ?? 0) + 1;
    s.used[`n:${k}`] = n % LIMIT.bin.searches;
    if (n >= LIMIT.bin.searches) s.used[k] = s.t + LIMIT.bin.rest;
  }
};
/** Nearest free hunter here heads to `to` to check it out. */
function sendNearest(s: SimState, to: Pos, lead: string, giveUp = 45) {
  const h = huntersHere(s).filter((x) => x.mode !== 'chase').sort((a, b) => dist(a.pos, to) - dist(b.pos, to))[0];
  if (!h) return null;
  h.mode = 'investigate'; h.target = grid(s).nearestWalkable(to); h.tz = 0; h.repathAt = 0; h.giveUpAt = s.t + giveUp; h.lead = lead;
  return h;
}
const DIRS4 = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
/** Whether the straight jump from `a` to `b` passes over a fence's run (a fence tile you can't walk on). */
function overRun(g: Grid, a: Pos, b: Pos): boolean {
  const n = Math.ceil(dist(a, b) * 2);
  for (let i = 1; i < n; i++) {
    const p = { x: Math.floor(a.x + 0.5 + ((b.x - a.x) * i) / n), y: Math.floor(a.y + 0.5 + ((b.y - a.y) * i) / n) };
    if (!g.walkable(p) && g.cellAt(p) === 'f') return true;
  }
  return false;
}
/** How to hop fence cell `fc` from where you are: stand on the near side, land on the far side. */
export function hopFrom(g: Grid, fc: Pos, from: Pos): { at: Pos; land: Pos } | null {
  const ok = (c: Pos) => c.x >= 0 && c.y >= 0 && c.x < g.CW && c.y < g.CH && !SOLID.has(g.rows[c.y][c.x] as never);
  let best: { at: Pos; land: Pos; d: number } | null = null;
  for (const dir of DIRS4) {
    const near = { x: fc.x - dir.x, y: fc.y - dir.y }, far = { x: fc.x + dir.x, y: fc.y + dir.y };
    if (!ok(near) || !ok(far)) continue;
    // A fence is solid only along its run through the cell's middle (what you see is what you get), so you take off just
    // short of the run and land just past it, inside the fence's own cell.
    const c = centre(fc);
    const at = g.nearestWalkable({ x: c.x - dir.x * 2, y: c.y - dir.y * 2 }), land = g.nearestWalkable({ x: c.x + dir.x * 3, y: c.y + dir.y * 3 });
    // Only a jump that goes over the run counts: at a corner the far side may be open ground round the run's end.
    if (!overRun(g, at, land)) continue;
    const d = dist(from, at);
    if (!best || d < best.d) best = { at, land, d };
  }
  return best && { at: best.at, land: best.land };
}
/** The hop over fence cell `fc` from where you stand, as an action to queue (owner, Dec 2026: running into a fence hops it;
 *  there is no menu for it any more). Null when `fc` isn't a fence or has no open side to land on. */
export function fenceHop(s: SimState, fc: Pos): SpotOption | null {
  const g = grid(s);
  if (g.rows[fc.y]?.[fc.x] !== 'f') return null;
  const h = hopFrom(g, fc, s.runner.pos);
  return h && { at: h.at, land: h.land, spot: 'fence', verb: 'hop' };
}
/** How far into a road-out pocket you walk before you set off: its first tile, where the sign stands (owner, Dec 2026:
 *  running into or past the sign takes you on to the next district, no menu). */
export const GATE_GO_DEPTH = 1 / SCALE;
/** Whether a room's things are in reach from `p` (decision 137): inside the room or its doorway, or on the step just
 *  outside the door. Through a wall they aren't, however close. */
export function roomInReach(g: Grid, room: Pos, p: Pos): boolean {
  const c = cellOf(p);
  if (c.x === room.x && c.y === room.y) return true;
  const d = roomDoorCell(g.rows, room.x, room.y), f = doorFacing(g.rows, room.x, room.y);
  if (!d || !f) return false;
  return (c.x === d.x && c.y === d.y) || (c.x === d.x + f[0] && c.y === d.y + f[1]);
}
/** Spots the runner can use near a tapped tile. */
export function spotsNear(s: SimState, p: Pos): SpotOption[] {
  const g = grid(s);
  if (onRoof(s)) return roofOptions(s, p, REACH);
  const out: SpotOption[] = roofOptions(s, p, REACH);
  const c = g.cellAt(p);
  // Room spots (i, c, l, y, z) are the middle of the room too, not the tile tapped: rooms have walls (decision 137),
  // so a tap near a wall must not end the walk outside it.
  const at = centre(cellOf(p));
  if (c === 'F') { out.push({ at, spot: 'fountain', verb: 'drink' }); out.push({ at, spot: 'fountain', verb: 'sit', label: t('🪑 Sit on the rim') }); out.push({ at, spot: 'fountain', verb: 'pigeons', label: t('🕊️ Feed the pigeons') }); }
  if (c === 'b') { out.push({ at, spot: 'bin', verb: 'search' }); out.push({ at, spot: 'bin', verb: 'hide' }); }
  if (c === 'T') { out.push({ at, spot: 'phone', verb: 'tip' }); out.push({ at, spot: 'phone', verb: 'jack', label: t('📟 Jack in') }); }
  if (c === 'N') out.push({ at, spot: 'board', verb: 'read' });
  if (c === 'K') out.push({ at, spot: 'clothes', verb: 'swap' });
  if (c === 'C') { out.push({ at: p, spot: 'cafe', verb: 'sit', label: t('☕ Take a table') }); out.push({ at: p, spot: 'cafe', verb: 'order' }); out.push({ at: p, spot: 'cafe', verb: 'leftovers' }); }
  if (c === 'i') { out.push({ at, spot: 'shop', verb: 'tap' }); out.push({ at, spot: 'shop', verb: 'browse' }); }
  if (c === 'c') { out.push({ at, spot: 'cafeIn', verb: 'sit', label: t('☕ Sit at the counter') }); out.push({ at, spot: 'cafeIn', verb: 'restroom' }); out.push({ at, spot: 'cafeIn', verb: 'leftovers' }); }
  if (c === 'l') { out.push({ at, spot: 'laundry', verb: 'sit', label: t('🪑 Wait by the machines') }); out.push({ at, spot: 'laundry', verb: 'sink', label: t('🚰 Drink at the utility sink') }); out.push({ at, spot: 'laundry', verb: 'wash', label: t('🫧 Do a wash') }); out.push({ at, spot: 'laundry', verb: 'dryer' }); out.push({ at, spot: 'laundry', verb: 'nap' }); }
  if (c === 'y') { out.push({ at, spot: 'library', verb: 'sit', label: t('📖 Sit and read') }); out.push({ at, spot: 'library', verb: 'news' }); out.push({ at, spot: 'library', verb: 'nap' }); }
  if (c === 'z') { out.push({ at, spot: 'shelter', verb: 'sink', label: t('🚰 Get a cup of water') }); out.push({ at, spot: 'shelter', verb: 'soup' }); out.push({ at, spot: 'shelter', verb: 'bed' }); }
  if (c === 'B') { out.push({ at, spot: 'bench', verb: 'sit', label: t('🪑 Sit on the bench') }); out.push({ at, spot: 'bench', verb: 'sleep' }); }
  if (c === 'P') { out.push({ at: p, spot: 'park', verb: 'relax', label: t('🌳 Lie on the grass') }); out.push({ at: p, spot: 'park', verb: 'pigeons', label: t('🕊️ Feed the pigeons') }); out.push({ at: p, spot: 'park', verb: 'sleep' }); }
  if (c === 'S') for (const d of CITY) if (d.hasSubway && d.id !== s.d) out.push({ at, spot: 'subway', verb: 'go', dest: d.id, label: t('🚇 Dodge fare to {0}', d.name) });
  if (c === 'V') out.push({ at, spot: 'van', verb: 'go', label: t('📦 Hide in a van') });
  for (const cl of s.clues) if (cl.d === s.d && dist(cl.at, p) < 6) out.push({ at: cl.at, spot: 'clue', verb: 'pickup' });
  out.push(...trafficOptions(s, p));
  // No menu for the backdoor (owner, Dec 2026): like a gate, you just walk through it (`walkThrough`).
  // What you see is what you get: a bench, a bin or a fountain is solid, so you use it from the nearest tile you can stand on.
  for (const o of out) if (!g.walkable(o.at)) o.at = g.nearestWalkable(o.at);
  for (const o of out) { const w = spotWait(s, o.verb, o.at); if (w.wait > 0) { o.wait = w.wait; o.why = w.why; } }
  return out;
}
// ---------- traffic (owner QA, Dec 2026) ----------
/** Hacker tricks with traffic. `reach`: a vehicle counts as pointed at within this many tiles of its outline. `hitch`:
 *  how close to a van's back step you grab on; you ride at the van's speed, out of character the whole way, and a van that
 *  drives off down a road out takes you along. `alarm`: set off any car's alarm from `range` tiles (`cool` minutes between
 *  two); hunters within `pull` tiles who aren't chasing anyone go to look, and locals within `gawk` tiles stare at it
 *  for `stare` minutes instead of at you. `honk`: a driver honking at you in the road turns heads: hunters within `hear`
 *  tiles who see you get `heat` suspicion (never past `cap` on its own). `hunterWait`: a hunter waits this long for a car
 *  in their way before walking round it. */
export const CARS = { reach: 1.5, hitch: 4.5, range: 14, cool: 90, pull: 70, gawk: 30, stare: 14, honk: { hear: 35, heat: 30, cap: 90 }, hunterWait: 2 };
/** The vehicle a traffic action names, if it's still on your streets. */
export const carOf = (s: SimState, id: number | undefined): Vehicle | null => (id === undefined ? null : s.traffic?.cars.find((v) => v.id === id) ?? null);
/** What you can do with the traffic at `p`: the vehicle drawn there (its outline, `CARS.reach` to spare). */
export function trafficOptions(s: SimState, p: Pos): SpotOption[] {
  const out: SpotOption[] = [];
  if (!s.traffic || onRoof(s) || s.travel || s.runner.ride != null) return out;
  for (const v of s.traffic.cars) {
    if (!under(v, p, CARS.reach)) continue;
    const at = grid(s).nearestWalkable(v.kind === 'van' ? rearStep(v) : v.pos);
    if (v.kind === 'van') out.push({ at, spot: 'traffic', verb: 'hitch', veh: v.id, label: t('🛻 Hitch a ride on the back') });
    if (v.kind !== 'bike' && !(v.alarm && s.t < v.alarm)) out.push({ at, spot: 'traffic', verb: 'alarm', veh: v.id, label: t('📡 Hack the car alarm') });
  }
  return out;
}
/** Conversation tier with someone: 0 stranger, 1 talking, 2 friends, 3 loyal. */
export function tier(s: SimState, n: Npc): number {
  if (s.talk?.npc !== n.id) return 0;
  if (n.loyal) return 3;
  return n.affinity >= 2 ? 2 : 1;
}
export function npcVerbs(s: SimState, n: Npc): NpcVerb[] {
  const tm = tier(s, n);
  const v: NpcVerb[] = [...new Set(TIERS.slice(0, tm + 1).flatMap((x) => x.verbs))];
  if (n.fixer) v.push(...DEALS.filter((k) => !dealt(s, k)));
  const h = hour(s.t);
  return v.filter((x) => (x !== 'couch' || h >= 20 || h < 6 || n.loyal) && (x !== 'lift' || (n.role !== 'cleaner' && h >= 6 && h < 23)));
}
export const endTalk = (s: SimState, why?: string, say?: string) => {
  const n = s.talk && s.npcs[s.talk.npc];
  s.talk = null;
  if (n && why) toast(s, why, n.pos, say ? { kind: 'npc', id: n.id } : undefined, say);
};

/** Notice board or library papers: narrow down a rumour here, or pick up a new one (once per board or paper rack). */
function readNotices(s: SimState, papers: boolean, at: Pos) {
      const here = s.clues.filter((c) => c.known && c.d === s.d && c.r > MIN_HINT);
      for (const c of here) {
        c.hint = { x: Math.round(c.at.x + (c.hint.x - c.at.x) / 2), y: Math.round(c.at.y + (c.hint.y - c.at.y) / 2) };
        c.r = Math.max(MIN_HINT, c.r / 2);
      }
      if (here.length) { toast(s, papers ? t('📰 A story about odd interference on the radio narrows the 📶 signal down.') : t('📌 A crew tag scrawled on a flyer narrows the 📶 signal down.')); return; }
      const k = `rumour@${useKey(s, papers ? 'news' : 'read', at)}`;
      const c = s.used[k] ? null : hearRumour(s);
      if (c) {
        s.used[k] = 1;
        toast(s, papers ? t('📰 A small item on radio interference: a 📶 shard signal {0}.', whereRumour(s, c)) : t('📌 A crew tag hidden in the flyers: a 📶 shard signal {0}.', whereRumour(s, c)));
        return;
      }
      toast(s, rumoured(s, s.d) ? t('📌 Nothing new: you already know where to look here.') : papers ? t('📰 Nothing in the papers you don\'t already know.') : t('📌 Just flyers for lost cats.'));
    }
/** A shard you didn't know about: its district and rough area go on the map. Null when you know of every shard. */
export function hearRumour(s: SimState): Clue | null {
  const left = s.clues.filter((c) => !c.known);
  if (!left.length) return null;
  const c = pick(s, left);
  c.known = true;
  note(s, 'rumour', t('Heard of a shard signal in {0}', CITY[c.d].name));
  gainXp(s, XP.rumour); bump(s, 'rumour');
  return c;
}
const whereRumour = (s: SimState, c: Clue) => c.d === s.d ? t('right here in this district') : t('in {0} {1}', CITY[c.d].icon, CITY[c.d].name);
const rumourLine = (s: SimState, c: Clue) => pick(s, c.d === s.d
  ? [t('Radios round here keep crackling. Weird.'), t('My phone glitches on the next block over.'), t('Something round here jams the wifi.')]
  : [t('The radios in {0} keep crackling.', CITY[c.d].name), t('Weird static over in {0} lately.', CITY[c.d].name), t('My cousin says phones die in {0}.', CITY[c.d].name)]);
export function note(s: SimState, kind: LogKind, text: string, extra: Partial<LogEntry> = {}) {
  s.log.push({ t: s.t, d: s.d, kind, text, ...extra });
}
/** Why a hunter could spot you right now, in plain words (for the debrief). */
function spottedWhy(s: SimState): string[] {
  const r = s.runner, w: string[] = [];
  if (r.look === 'hacker') w.push(t('still in your hacker look'));
  else if (s.t < r.oocUntil) w.push(t(r.oocWhat ?? 'doing something odd'));
  if (r.sleep) w.push(t('asleep out in the open'));
  if (s.wanted >= 1) w.push(t('already wanted {0}', '★'.repeat(s.wanted)));
  const empty = (Object.keys(r.needs) as Need[]).filter((k) => r.needs[k] <= 0);
  if (empty.length) w.push(t('running on empty ({0})', empty.map((k) => ({ thirst: t('thirst'), hunger: t('hunger'), energy: t('sleep') }[k])).join(', ')));
  if (s.escort) w.push(s.escort.lift !== undefined ? t('walking to a car') : t('walking to a couch'));
  if (!w.length) w.push(t('just unlucky: they got close'));
  return w;
}
/** What you're up to right now, in words (for the debrief). */
function doingNow(s: SimState): string {
  const r = s.runner, a = r.current?.action ?? r.queue[0];
  if (s.escort) return s.escort.lift !== undefined ? t('walking to a car') : t('walking to a couch');
  if (r.sleep) return r.sleep.quality === 'couch' ? t('asleep indoors') : t('asleep out in the open');
  if (r.hiding) return t('hiding in a dumpster');
  if (r.idle) return IDLE_DOING[r.idle.spot] ?? t('sitting down');
  if (r.current && a && a.kind !== 'walk') return lower(VERB_LABEL[a.verb]);
  if (s.t < r.oocUntil && r.oocWhat) return r.oocWhat === 'sleeping rough' ? t('just after waking up outside') : t('right after {0}', t(r.oocWhat));
  return a?.kind === 'walk' || r.path.length ? t('walking') : t('standing around');
}
function catchScene(s: SimState): CatchScene {
  const r = s.runner, close = huntersHere(s).filter((h) => h.mode !== 'patrol' && dist(h.pos, r.pos) < 40);
  const quads = new Set(close.map((h) => Math.floor(((Math.atan2(h.pos.y - r.pos.y, h.pos.x - r.pos.x) + Math.PI) / (Math.PI / 2)) % 4)));
  return {
    hunters: close.length, sides: quads.size, doing: s.chase?.doing, chaseMin: s.chase ? Math.round(s.t - s.chase.since) : 0,
    asleep: !!r.sleep, hiding: r.hiding, indoors: !onRoof(s) && INDOOR.has(grid(s).cellAt(r.pos)), roof: onRoof(s) || undefined, drone: s.runner.stun || undefined,
    empty: (Object.keys(r.needs) as Need[]).filter((k) => r.needs[k] <= 0), wanted: s.wanted, look: r.look, lead: s.chase?.lead, why: s.chase?.why ?? [],
  };
}
/** Who your outfit makes you look like, as a toast reads it. */
const lookName = (l: string) => ({ worker: t('an office worker'), cleaner: t('a street cleaner'), visitor: t('a tourist'), local: t('a local'), hacker: t('a hacker') } as Record<string, string>)[l] ?? l;
function witnessOOC(s: SimState, minutes = 30, what = N_('doing something odd')) {
  const r = s.runner, g = grid(s);
  if (s.perks.includes('streetsmarts')) minutes = Math.round(minutes * 0.67);
  minutes = Math.round(minutes * (1 - skill(s, 'quick')));
  r.oocUntil = Math.max(r.oocUntil, s.t + minutes);
  r.oocWhat = what;
  for (const n of s.npcs) if (!npcInBed(s, n) && !gawking(s, n) && dist(n.pos, r.pos) < 20 && eyesOn(s, n.pos)) n.suspiciousUntil = s.t + 180;
  react(s, REACT[what] ?? REACT.odd);
}
/** What a local blurts out when they catch you at something odd (playtest feedback: a bubble, no toast). */
const REACT: Record<string, string[]> = localize({
  'hopping a fence': ['😳 Whoa, use the gate!', '🤨 Was that a shortcut?'],
  'crashing over a fence': ['😳 Whoa! You okay?', '😠 Hey, that\'s private!'],
  'climbing into a dumpster': ['😳 Did they just… get in?', '🤢 Ew. Why?'],
  'digging through a bin': ['🤢 Ew, gross.', '🤨 Lose something in there?'],
  'jumping the subway barrier': ['😠 Hey! Pay your fare!', '🤨 Fare-dodger…'],
  'rummaging in a clothes bin': ['🤨 Those aren\'t yours.', '😒 That\'s for donations!'],
  'sleeping rough': ['😟 You okay down there?', '🤨 Rough night?'],
  'jacked into a corp box': ['🤨 Is that… allowed?', '😳 What are you plugging in there?'],
  'sneaking into a van': ['😳 Hey, that\'s not your van!', '🤨 Delivery? Really?'],
  'climbing a building': ['😳 Hey! Get down from there!', '🤨 Parkour? At your age?'],
  'riding a cable': ['😱 Is that… a person on the wire?!', '😳 Whoa!'],
  'dropping through a skylight': ['😱 Where did you come from?!', '😠 Hey! The door is over there!'],
  'coming out of a roof hatch': ['🤨 Were you on the roof?', '😳 Staff only!'],
  'hitching a ride': ['😳 Hey! Get off the back of that!', '🤨 Free ride, huh?'],
  odd: ['🤨 Weird…'],
  wanted: ['😨 It\'s you… from the screens!', '😠 I know that face!'],
});
/** Locals react out loud to you at most once a real second at 1× (QA notes), so the street doesn't turn into a chorus. */
export const REACT_GAP = MIN_PER_SEC;
/** The nearest local who saw it says so, at most once every REACT_GAP game minutes. */
function react(s: SimState, lines: string[], only?: Npc) {
  if (s.t - (s.reactAt ?? -1e9) < REACT_GAP) return;
  const r = s.runner, g = grid(s);
  const w = only ?? s.npcs.filter((n) => !npcInBed(s, n) && !gawking(s, n) && !n.loyal && s.talk?.npc !== n.id && dist(n.pos, r.pos) < 20 && eyesOn(s, n.pos))
    .sort((a, b) => dist(a.pos, r.pos) - dist(b.pos, r.pos))[0];
  if (!w) return;
  s.reactAt = s.t;
  toast(s, '', w.pos, { kind: 'npc', id: w.id }, lines[(w.id + Math.floor(s.t)) % lines.length]);
}

/** Leave the district. Hunters only follow if something gives you away. */
function depart(s: SimState, mode: TravelMode, to: number, driver?: Npc, lane = 1, hitch = false) {
  const r = s.runner, g = grid(s);
  const dest = CITY[to];
  // A station or van bay to arrive at; any street near the middle if the district has none.
  const stop = mode === 'subway' ? dest.grid.spots('S')[0] : mode === 'van' && dest.hasVans ? dest.grid.spots('V')[0] : undefined;
  const at = mode === 'walk' || hitch ? gateArrival(to, s.d, lane)
    : stop ? dest.grid.nearestWalkable(stop)
    : pick(s, dest.streets.filter((p) => dist(p, { x: dest.grid.W / 2, y: dest.grid.H / 2 }) < 60));
  // The trip takes TRAVEL_MIN door to door: the drive you see at either end comes off the time in between.
  const arrive = s.t + Math.max(RIDE_GAP, TRAVEL_MIN[mode] - rideSoFar(s, mode, hitch) - rideInEst(to, s.d, mode, hitch, at));
  // Traces (decision 34): seen boarding, transit logs when wanted, a lift driver who talks.
  const seen = huntersHere(s).some((h) => s.t >= h.blindUntil && dist(h.pos, r.pos) <= VIEW * (1 + WANTED_BOOST.sight * s.wanted) && g.lineOfSight(h.pos, r.pos) && !smokedOut(s, h.pos, r.pos));
  const traces: { delay: number; why: string }[] = [];
  if (seen) traces.push({ delay: TRACE_DELAY.seen, why: t('a hunter saw you leave') });
  if (mode === 'subway' && s.wanted >= 2 && !s.perks.includes('transit')) traces.push({ delay: TRACE_DELAY.transitLog, why: t('transit logs flagged you') });
  if (mode === 'lift' && driver && !['friendly', 'loyal'].includes(mood(s, driver))) traces.push({ delay: TRACE_DELAY.driverTalks, why: t('your driver talked') });
  const first = traces.sort((a, b) => a.delay - b.delay)[0];
  if (first) s.leads.push({ d: to, at, knownAt: arrive + first.delay, why: first.why });
  if (first || s.chase) sawHabit(s, 'transit');
  if (s.chase) { note(s, 'escaped', t('Left {0} mid-chase', CITY[s.d].name), { near: Math.round(s.chase.near), mins: Math.round(s.t - s.chase.since) }); s.chase = null; }
  note(s, 'move', t('{0} to {1}', hitch ? t('Rode the back of a van') : ({ walk: t('Walked'), lift: t('Got a lift'), subway: t('Took the subway'), van: t('Hid in a van') } as const)[mode], dest.name), { why: first ? [first.why] : undefined });
  r.sleep = null; r.queue = []; r.current = null; r.path = []; s.goal = null;
  s.talk = null;
  s.travel = { mode, from: s.d, to, depart: s.t, arrive, at, ...(hitch ? { hitch } : {}) };
  s.walkers = []; s.traffic = null; r.ride = null; s.onboard = null;
  const how = hitch ? t('🛻 You ride the van out') : { walk: t('🚶 You head out on foot'), lift: t('🚗 You ride along'), subway: t('🚇 You slip through the barrier'), van: t('📦 You hide between parcels') }[mode];
  toast(s, t('{0} to {1}…', how, dest.name));
}

// ---------- your rides on screen (owner QA, Dec 2026, traffic.ts RIDE) ----------
/** The shortest trip between districts (game minutes): the drive you see at each end never eats all of it. */
export const RIDE_GAP = 3;
/** Minutes of this trip already spent on screen: getting in, and the drive to the road out. */
const rideSoFar = (s: SimState, mode: TravelMode, hitch: boolean) => (!hitch && mode !== 'walk' && s.onboard && s.onboard.to !== null ? s.t - s.onboard.started : 0);
/** Minutes the end of a trip will take on screen: the drive in from the road to the curb (by the blocks between), then
 *  getting out; up the metro stairs. */
function rideInEst(to: number, from: number, mode: TravelMode, hitch: boolean, at: Pos): number {
  if (hitch || mode === 'walk') return 0;
  if (mode === 'subway') return RIDE.alight;
  const p = wayIn(to, from);
  return RIDE.alight + (p ? (Math.abs(p.x - at.x) + Math.abs(p.y - at.y)) / (VEH[mode === 'van' ? 'van' : 'car'].speed * TRAFFIC.mine) : 0);
}
const mixPos = (a: Pos, b: Pos, k: number): Pos => { const e = k * k * (3 - 2 * k); return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e }; };
/** How far through getting in (or out) you are, 0 to 1. */
export const onboardK = (s: SimState, o: Onboard) => (o.phase === 'drive' ? 1 : Math.min(1, Math.max(0, (s.t - o.since) / (o.phase === 'in' ? RIDE.board : RIDE.alight))));
/** The top of the metro stairs at the station nearest `p` in district `d` (tiles), or null if it has no metro. */
export function stairsNear(d: number, p: Pos): Pos | null {
  const cs = CITY[d].grid.cells('S');
  if (!cs.length) return null;
  const at = (c: Pos) => ({ x: (c.x + 0.5) * SCALE - 0.5, y: (c.y + 0.54) * SCALE - 0.5 });
  return cs.map(at).reduce((a, b) => (dist(b, p) < dist(a, p) ? b : a));
}
const ensureTraffic = (s: SimState): Traffic => (s.traffic && s.traffic.d === s.d ? s.traffic : (s.traffic = fillTraffic(s.d, s.t, s.rng0)));
/** Make room at a curb: anything standing within a car's length of it drives on. */
const clearCurb = (tr: Traffic, at: Pos, keep?: Vehicle) => { tr.cars = tr.cars.filter((o) => o === keep || dist(o.pos, at) >= 7); };
/** The courier van loading at the van bay by `at`: the one you hide in. If none is loading right now, one pulls up. */
function bayVan(s: SimState, at: Pos): Vehicle | null {
  const cs = grid(s).cells('V');
  if (!cs.length) return null;
  const c = cs.reduce((a, b) => (dist(centre(b), at) < dist(centre(a), at) ? b : a)), curb = bayCurb(s.d, c), tr = ensureTraffic(s);
  const v = tr.cars.find((o) => o.kind === 'van' && o.stopUntil !== undefined && dist(o.pos, curb.pos) < 6);
  if (v) return v;
  clearCurb(tr, curb.pos);
  const nv = parkedAt(s.d, 'van', curb, s.t, ++tr.seq, trafficDice(s.rng0, s.t, tr.seq), true, true);
  tr.cars.push(nv);
  return nv;
}
/** A friend's car waits at the curb by the lift's meeting point, a real car in the traffic (it fades in there, a block or
 *  two off). Once no lift is planned it drives off. `at`: the meeting point now (getting in). */
function liftCar(s: SimState, at?: Pos): Vehicle | null {
  const tr = s.traffic;
  if (!tr || tr.d !== s.d) return null;
  const goal = at ?? (s.escort?.lift !== undefined ? s.escort.at : s.goal?.lift !== undefined && s.goal.d === s.d ? s.goal.at : null);
  const waiting = tr.cars.filter((v) => v.lift && v.stopUntil === Infinity && s.onboard?.car !== v.id);
  if (!goal) { for (const v of waiting) v.stopUntil = s.t + 2; return null; }
  const curb = curbBeside(s.d, goal, 'car');
  const v = waiting.find((x) => dist(x.pos, curb.pos) < 3);
  if (v) return v;
  clearCurb(tr, curb.pos);
  const host = s.escort?.npc ?? s.goal?.npc ?? 0;
  const nv = parkedAt(s.d, 'car', curb, s.t, ++tr.seq, trafficDice(s.rng0, host * 101 + s.d, 5), false, true);
  nv.lift = true; nv.stopUntil = Infinity;
  tr.cars.push(nv);
  return nv;
}
/** Get in (a car's door, a van's back doors) or go down the metro stairs, for district `to`. Once you're in, it drives off
 *  along the streets to the road out that way (runOnboard), and the trip starts as it turns out of the district. */
function board(s: SimState, mode: Onboard['mode'], to: number, car: Vehicle | null, driver?: Npc) {
  const r = s.runner, near = mode === 'subway' ? stairsNear(s.d, r.pos) : null;
  // Down the stairs right by you (a station entrance takes up its cell); a ride from anywhere else just sinks you there.
  const stairs = near && dist(near, r.pos) < SCALE ? near : mode === 'subway' ? { ...r.pos } : null;
  r.queue = []; r.current = null; r.path = []; r.idle = null; r.drive = null; r.ride = null; s.goal = null; s.talk = null; s.escort = null;
  if (mode === 'subway' ? !stairs : !car) { depart(s, mode, to, driver); return; }
  if (car) { car.mine = true; car.stopUntil = Infinity; car.alarm = undefined; car.route = []; car.v = 0; }
  const door = stairs ?? carDoor(car!, 1);
  s.onboard = {
    mode, phase: 'in', since: s.t, started: s.t, car: car?.id, to, from: { ...r.pos }, door,
    ...(driver && car ? { driver: driver.id, driverFrom: { ...driver.pos }, driverDoor: carDoor(car, -1) } : {}),
  };
}
/** Pulled up at the curb at the end of your ride in: out of the door onto the sidewalk. */
function stepOut(s: SimState, v: Vehicle | null) {
  const o = s.onboard!, r = s.runner, g = grid(s);
  const door = v ? carDoor(v, 1) : { ...r.pos }, out = g.nearestWalkable(v ? carDoor(v, 1, 1.6) : r.pos);
  o.phase = 'out'; o.since = s.t; o.door = door; o.from = out;
  r.pos = { ...door };
  if (v) v.stopUntil = Math.min(v.stopUntil ?? Infinity, s.t + RIDE.alight + 2);
}
/** Your ride in, on screen (see Onboard): a car or van in down the road from where you came, to the curb by `tr.at`
 *  (a van to the van bay, if there is one); up the metro stairs. Walking (and riding a van's back step) needs neither. */
function rideInto(s: SimState, tr: Travel) {
  const r = s.runner, g = grid(s);
  if (tr.hitch || tr.mode === 'walk') return;
  if (tr.mode === 'subway') {
    const st = stairsNear(s.d, tr.at);
    if (!st) return;
    s.onboard = { mode: 'subway', phase: 'out', since: s.t, started: s.t, to: null, from: { ...tr.at }, door: st };
    r.pos = { ...st };
    return;
  }
  const traffic = ensureTraffic(s), kind = tr.mode === 'van' ? 'van' : 'car', bays = tr.mode === 'van' ? g.cells('V') : [];
  const curb = bays.length ? bayCurb(s.d, bays.reduce((a, b) => (dist(centre(b), tr.at) < dist(centre(a), tr.at) ? b : a))) : curbBeside(s.d, tr.at, kind);
  clearCurb(traffic, curb.pos);
  const v = rideIn(s.d, kind, tr.from, curb, traffic.seq + 1, s.t, trafficDice(s.rng0, s.t, 77));
  if (!v) return;
  traffic.seq++;
  traffic.cars = traffic.cars.filter((o) => dist(o.pos, v.pos) >= 9);
  traffic.cars.push(v);
  s.onboard = { mode: tr.mode, phase: 'drive', since: s.t, started: s.t, car: v.id, to: null, from: { ...tr.at }, door: { ...v.pos } };
  r.pos = { ...v.pos };
}
/** Getting in, riding, getting out (see Onboard). Your vehicle drives in the traffic (runTraffic moves it). */
function runOnboard(s: SimState) {
  const o = s.onboard!, r = s.runner, v = carOf(s, o.car), drv = o.driver !== undefined ? s.npcs[o.driver] : undefined;
  r.path = []; r.queue = []; r.drive = null; r.current = null; r.idle = null;
  const k = onboardK(s, o);
  if (o.phase === 'in') {
    r.pos = mixPos(o.from, o.door, k);
    if (drv && o.driverFrom && o.driverDoor) { drv.pos = mixPos(o.driverFrom, o.driverDoor, k); drv.path = []; }
    if (k < 1) return;
    if (o.mode === 'subway' || !v || !rideOut(s.d, v, o.to!, trafficDice(s.rng0, s.t, v.id))) { if (drv && o.driverFrom) drv.pos = { ...o.driverFrom }; depart(s, o.mode, o.to!, drv); return; }
    v.stopUntil = undefined; v.v = 0;
    o.phase = 'drive'; o.since = s.t;
    toast(s, o.mode === 'van' ? t('📦 The doors slam. The van pulls out.') : t('🚗 Doors shut. You pull away from the curb.'));
    return;
  }
  if (o.phase === 'drive') {
    if (drv) drv.path = [];
    if (!v || s.t - o.started > RIDE.limit) {
      if (o.to !== null) { if (drv && o.driverFrom) drv.pos = { ...o.driverFrom }; depart(s, o.mode, o.to, drv); }
      else stepOut(s, v);
      return;
    }
    r.pos = { ...v.pos };
    return;
  }
  r.pos = mixPos(o.door, o.from, k);
  if (k >= 1) { r.pos = { ...o.from }; s.onboard = null; }
}

function arrive(s: SimState) {
  const tr = s.travel!;
  s.travel = null;
  s.d = tr.to;
  bump(s, 'travel');
  s.npcs = s.people[tr.to];
  const g = grid(s);
  s.runner.pos = { ...tr.at }; s.runner.z = 0;
  for (const h of huntersHere(s)) if (hz(h) || h.climb) { h.z = 0; h.climb = null; h.via = null; h.pos = g.nearestWalkable(h.pos); }
  // The district carried on without you: people are wherever their day takes them.
  for (const n of s.npcs) { n.pos = inCell(s, g, scheduleTarget(n, s.t)); n.path = []; }
  for (const h of huntersHere(s)) { h.suspicion = 0; if (h.mode !== 'patrol') { h.mode = 'patrol'; h.target = null; h.path = []; } }
  // Nobody stands where you step out (decision 85): hunters too close or in view move off out of sight.
  for (const h of huntersHere(s)) if (!clearOf(s, h.pos)) { h.pos = safeSpot(s, h.pos); h.path = []; }
  const tail = s.leads.filter((l) => l.d === tr.to).sort((a, b) => a.knownAt - b.knownAt)[0];
  if (tail) {
    const mins = Math.max(1, Math.round(tail.knownAt - s.t));
    toast(s, t('👣 Followed! {0}{1}. A hunter gets here in {2} min: move away now.', tail.why[0].toUpperCase(), tail.why.slice(1), mins));
    note(s, 'tracked', t('Followed to {0}: {1}', CITY[tr.to].name, tail.why));
  } else toast(s, `📍 ${CITY[tr.to].icon} ${CITY[tr.to].name}`);
  rideInto(s, tr);
}

/** Far enough from you and out of your sight to appear without landing on you. */
export const ARRIVE_CLEAR = VIEW;
const clearOf = (s: SimState, p: Pos) => dist(p, s.runner.pos) >= ARRIVE_CLEAR && !grid(s).lineOfSight(p, s.runner.pos);
function safeSpot(s: SimState, near: Pos): Pos {
  const d = district(s);
  const ok = d.patrol.filter((p) => clearOf(s, p));
  const pool = ok.length ? ok : d.patrol.filter((p) => dist(p, s.runner.pos) >= ARRIVE_CLEAR);
  return (pool.length ? pool : d.patrol).reduce((a, b) => (dist(b, near) < dist(a, near) ? b : a));
}

/** Hunters per district right now. */
const headcount = (s: SimState) => CITY.map((c) => s.hunters.filter((h) => h.district === c.id).length);
/** A sighting goes out on the radio: the other hunters here fan out around where you were seen, to cut you off. */
export function radioCall(s: SimState, spotter: Hunter) {
  const g = grid(s), at = { ...s.runner.pos };
  if (!s.track || s.track.d !== s.d || s.track.t < s.t) s.track = { d: s.d, at, t: s.t, vx: s.rVel?.x ?? 0, vy: s.rVel?.y ?? 0 };
  const free = huntersHere(s).filter((h) => h !== spotter && h.mode !== 'chase');
  // Chain of command (owner QA, Dec 2026): with an elite or the boss here, the radio carries orders and the others spread
  // out ahead of you. Rookies alone only pass the sighting on: each comes over to where you were seen, on their own.
  const lead = leaderIn(s);
  free.forEach((h, i) => {
    h.mode = 'investigate'; h.target = (lead ? cutOff(s, h, i, free.length) : null) ?? at; h.role = undefined;
    h.repathAt = 0; h.giveUpAt = s.t + RADIO.giveUp * (lead && corpHas(s, 'pincer', lead) ? SKILL_K.pincer : 1); h.lead = lead ? N_('a radio call') : N_('a sighting'); h.aimAt = s.t;
  });
  const say = lead ? rankLine(s, spotter, LINES.spot[rankOf(spotter)], free.find((h) => rankOf(h) < rankOf(spotter)) ?? free[0]) : rankLine(s, spotter, LINES.info);
  toast(s, !free.length ? '' : lead ? t('📻 {0} {1} gives the order: {2} more hunter{3} moving to cut you off.', rankName(rankOf(lead)), lead.name, free.length, free.length === 1 ? '' : 's')
    : t('📻 A rookie calls it in. {0} more hunter{1} heading to where you were seen.', free.length, free.length === 1 ? '' : 's'), spotter.pos, { kind: 'hunter', id: spotter.id }, say);
  if (free[0]) toast(s, '', free[0].pos, { kind: 'hunter', id: free[0].id }, lead ? rankLine(s, free[0], LINES.answer[rankOf(free[0])]) : rankLine(s, free[0], LINES.infoAnswer));
  // Sometimes the whole crew comes: hunters from next door drive over.
  if (s.mob && s.t < s.mob.until) return;
  if (rand(s) >= MOB.chance + MOB.perStar * s.wanted + (corpHas(s, 'reinforce') ? SKILL_K.reinforce : 0)) return;
  const d = s.d, gates = Object.entries(CITY[d].gates) as [Side, number][];
  const joiners = s.hunters.filter((h) => h.district !== d && h.mode === 'patrol')
    .sort((a, b) => (gates.some(([, to]) => to === a.district) ? 0 : 1) - (gates.some(([, to]) => to === b.district) ? 0 : 1) || headcount(s)[b.district] - headcount(s)[a.district])
    .slice(0, MOB.joiners);
  if (!joiners.length) return;
  s.mob = { until: s.t + MOB.lasts, d, members: joiners.map((h) => h.id) };
  for (const h of joiners) {
    const side = gates.find(([, to]) => to === h.district)?.[0] ?? gates[0][0];
    s.leads.push({ d, at: g.nearestWalkable(gateCell(side)), knownAt: s.t + MOB.delay, why: t('a mob from {0}', CITY[h.district].name), mob: true, target: at });
  }
  note(s, 'called', t('Radio call: hunters from {0} are coming', [...new Set(joiners.map((h) => CITY[h.district].name))].join(t(' and '))));
  toast(s, t('📻 The boss{0} calls "All units!" Hunters from {1} are on their way.', bossOf(s) ? `, ${bossOf(s)!.name},` : '', [...new Set(joiners.map((h) => CITY[h.district].name))].join(t(' and '))));
}
const gateCell = (side: Side): Pos => centre(gateStreet(side, 1));
/** A hunter's radio line, picked without touching the game's dice (bubbles must not change how a run plays out). */
const line = (s: SimState, h: Hunter, lines: string[]) => lines[(h.id + Math.floor(s.t)) % lines.length];
/** Your heading from the hunters' last fix, as a unit vector and a speed (tiles per game minute); null if you stood still. */
function heading(tk: NonNullable<SimState['track']>): { ux: number; uy: number; v: number } | null {
  const v = Math.hypot(tk.vx, tk.vy);
  return v < 0.15 ? null : { ux: tk.vx / v, uy: tk.vy / v, v };
}
/** Where radio responder `i` of `n` heads (QA notes): ahead of you along the way you're running, spread across your path so
 *  together they close it off. Around where you were seen if you're standing still. */
function cutOff(s: SimState, h: Hunter, i: number, n: number): Pos | null {
  const tk = s.track, g = grid(s);
  if (!tk || tk.d !== s.d) return null;
  const hd = heading(tk), spread = (i - (n - 1) / 2) * RADIO.ring * 0.6;
  if (!hd) {
    const a = Math.atan2(h.pos.y - tk.at.y, h.pos.x - tk.at.x) + (i - (n - 1) / 2) * 0.9;
    return g.nearestWalkable({ x: tk.at.x + Math.cos(a) * RADIO.ring, y: tk.at.y + Math.sin(a) * RADIO.ring });
  }
  // Far responders aim further ahead: by the time they get there, so will you.
  const eta = Math.min(GUESS.lead * 3, dist(h.pos, tk.at) / SPEED.investigate);
  const ahead = Math.min(GUESS.max, hd.v * Math.max(GUESS.lead, eta * 0.6) + (s.t - tk.t) * hd.v);
  return g.nearestWalkable({ x: tk.at.x + hd.ux * ahead - hd.uy * spread, y: tk.at.y + hd.uy * ahead + hd.ux * spread });
}
// ---------- the hunt after they lose sight of you (decision 176; geometry in pursuit.ts) ----------
const chaseSpeed = (s: SimState, h: Hunter) => SPEED.chase * CHASE_RUN * (h.nemesis?.traits.includes('sprinter') ? 1.12 : 1) * readK(h, 'sprint') * (1 + WANTED_BOOST.speed * s.wanted);
/** A nemesis who knows your habit is a little better at it (owner QA, Dec 2026): sprint +5% chase speed, crowd +20% notice in a crowd. */
export const READ_BONUS = { sprint: 1.05, crowd: 1.2 };
const readK = (h: Hunter, k: 'sprint' | 'crowd') => (h.nemesis?.read === k ? READ_BONUS[k] : 1);
/** The hunt in your district, if one is on. */
export const huntHere = (s: SimState) => (s.hunt && s.hunt.d === s.d && s.t < s.hunt.until ? s.hunt : null);
/** A chaser lost sight of you: predict where you'll be and when, head there, and call backup to box the spot in. */
export function startHunt(s: SimState, h: Hunter) {
  const tk = s.track, g = grid(s);
  // Up on the roofs the roof chase (decision 174) has its own rules: this hunt is for the streets.
  if (!tk || tk.d !== s.d || (tk.z ?? 0) === 1 || hz(h)) return null;
  const p = predict(g, tk, h.pos, chaseSpeed(s, h), s.t);
  const hunt = s.hunt = { ...p, d: s.d, since: s.t, phase: 'pursuit' as const, searchSince: 0, until: Math.min(s.ping.next, s.t + SEARCH.lasts), cut: null };
  h.role = 'pursuer';
  // Everyone here not on your heels right now answers.
  const exits = exitsOf(s).filter((e) => e.rank < 2).map((e) => e.at);
  const all = huntersHere(s).filter((o) => o !== h && o.mode !== 'chase' && o.prey === undefined && !hz(o) && !o.climb);
  // Only an elite or the boss boxes the spot in (owner QA, Dec 2026). Rookies on their own pass it on: the nearest comes over.
  const lead = leaderIn(s);
  const backup = lead ? all : all.sort((a, b) => dist(a.pos, p.at) - dist(b.pos, p.at)).slice(0, 1);
  const roles = lead ? assignBackup(backupSlots(g, p, exits), backup) : new Map(backup.map((o) => [o.id, { role: 'flank' as HuntRole, at: p.at, side: undefined as string | undefined }]));
  if (lead && roles.size) {
    const [a, b] = backup.filter((o) => roles.has(o.id));
    toast(s, '', lead.pos, { kind: 'hunter', id: lead.id }, b ? t('📻 {0}, {1}: box them in!', a.name, b.name) : t('📻 {0}, head them off!', a.name));
  }
  for (const o of backup) {
    const sl = roles.get(o.id);
    if (!sl) continue;
    o.mode = 'investigate'; o.role = sl.role; o.target = sl.at; o.tz = 0; o.repathAt = 0; o.path = [];
    o.giveUpAt = hunt.until; o.lead = N_('a radio call');
    if (!lead) { toast(s, '', o.pos, { kind: 'hunter', id: o.id }, rankLine(s, o, LINES.infoAnswer)); continue; }
    toast(s, '', o.pos, { kind: 'hunter', id: o.id }, sl.side === 'exit' ? line(s, o, [t('📻 Covering the way out.'), t('📻 I\'ve got the exit.')])
      : sl.side === 'ahead' ? line(s, o, [t('📻 Blocking the street ahead.'), t('📻 I\'ll come at them head-on.')])
      : sl.side ? t('📻 Flanking {0}.', sl.side) : line(s, o, [t('📻 Closing in.'), t('📻 Boxing them in.')]));
  }
  toast(s, roles.size ? lead ? t('📻 Lost you. Backup is boxing in where you\'re headed.') : t('📻 Lost you. No officer here: one rookie heads your way.') : '', h.pos, { kind: 'hunter', id: h.id },
    !lead ? t('📻 Lost visual. They went that way. Anyone near?') : p.v ? line(s, h, [t('📻 Lost visual! They\'ll be at the next corner. Backup!'), t('📻 Lost them! Heading them off. Need backup!')]) : t('📻 Lost visual! They\'re close. Backup!'));
  return hunt;
}
/** The pursuer got to the spot and you weren't there: the chase becomes a search. A second hunter holds the gap behind. */
function startSearch(s: SimState, hunt: NonNullable<SimState['hunt']>, by: Hunter) {
  hunt.phase = 'search'; hunt.searchSince = s.t;
  // An elite whose district lost you learns to sweep faster (owner QA, Dec 2026).
  const el = huntersHere(s).find((o) => rankOf(o) === ELITE_RANK);
  if (el) unlockSkill(s, el, 'sweep');
  const g = grid(s);
  hunt.cut = hunt.v ? cutoffPoint(g, hunt) : null;
  const cut = hunt.cut && leaderIn(s) && huntersHere(s).filter((o) => o !== by && o.mode !== 'chase' && o.prey === undefined && !hz(o) && !o.climb).sort((a, b) => dist(a.pos, hunt.cut!) - dist(b.pos, hunt.cut!))[0];
  if (cut) {
    cut.mode = 'investigate'; cut.role = 'cutoff'; cut.target = hunt.cut; cut.tz = 0; cut.repathAt = 0; cut.path = [];
    cut.giveUpAt = hunt.until; cut.lead = N_('a radio call');
  }
  toast(s, cut ? t('📻 They\'re searching. One holds the street behind you.') : t('📻 They\'re searching round where they lost you.'), by.pos, { kind: 'hunter', id: by.id },
    cut ? t('📻 Not here. Widening the search. Hold the gap behind!') : t('📻 Not here. Widening the search.'));
  if (cut) toast(s, '', cut.pos, { kind: 'hunter', id: cut.id }, line(s, cut, [t('📻 Copy. Holding the gap.'), t('📻 Holding between. Nobody gets past.')]));
}
/** A hunter with a part in the hunt: head for the slot, hold it, or search the widening circle. */
function runRole(s: SimState, h: Hunter) {
  const hunt = huntHere(s), g = grid(s);
  if (!hunt) { h.role = undefined; h.giveUpAt = Math.min(h.giveUpAt, s.t); return; }
  if (hunt.phase === 'search' && (h.role === 'flank' || (h.role === 'block' && s.t >= hunt.searchSince + SEARCH.hold))) { h.role = 'search'; h.target = null; }
  if (h.role === 'search' && (!h.target || (dist(h.pos, h.target) < 2 && !h.path.length))) {
    const lead = leaderIn(s);
    h.target = searchPoint(g, hunt, searchRadius((s.t - hunt.searchSince) * (lead && corpHas(s, 'sweep', lead) ? SKILL_K.sweep : 1)), () => rand(s)); h.tz = 0; h.repathAt = 0;
  }
}
/** Your velocity, smoothed over a couple of game minutes, for the hunters' sense of where you're heading. */
function trackRunner(s: SimState, dt: number) {
  const r = s.runner, prev = s.rPrev;
  s.rPrev = { ...r.pos };
  if (!prev || dt <= 0 || dist(prev, r.pos) > 8) { s.rVel = { x: 0, y: 0 }; return; }
  const v = s.rVel ?? { x: 0, y: 0 }, k = Math.min(1, dt / 2);
  s.rVel = { x: v.x + ((r.pos.x - prev.x) / dt - v.x) * k, y: v.y + ((r.pos.y - prev.y) / dt - v.y) * k };
}
/** A mob hunter arrives through the gate facing their old district and sweeps toward the sighting. */
function mobArrives(s: SimState, l: Lead) {
  const h = s.mob?.members.map((id) => s.hunters[id]).find((x) => x && x.district !== l.d);
  if (!h) return;
  seeOff(s, h, l.d);
  h.district = l.d;
  h.pos = (s.d === l.d && stepIn(s, h, pocketBehind(l.d, l.at))) || (s.d === l.d && !clearOf(s, l.at) ? safeSpot(s, l.at) : { ...l.at });
  h.path = []; h.mode = 'investigate'; h.target = CITY[l.d].grid.nearestWalkable(l.target ?? l.at);
  h.giveUpAt = s.t + 60; h.repathAt = 0; h.suspicion = 0; h.lead = N_('a radio call'); h.role = undefined; h.tail = undefined;
  if (s.d === l.d) toast(s, t('🛡️ {0} arrives from next door, answering the radio call.', h.name), h.pos, { kind: 'hunter', id: h.id }, t('On my way!'));
}
/** After a mob, and every couple of hours anyway, hunters spread back out so no district is left unwatched. */
function runSpread(s: SimState) {
  if (s.mob && s.t >= s.mob.until && !s.chase) {
    const left = s.mob.d;
    s.mob = null;
    const here = left === s.d && !s.travel;
    let moved = 0;
    for (;;) {
      const n = headcount(s), most = n.indexOf(Math.max(...n)), fewest = n.indexOf(Math.min(...n));
      if (n[most] - n[fewest] < 2) break;
      if (!splitOne(s, most, fewest)) break;
      moved++;
    }
    if (moved && here) toast(s, t('📻 The crew splits up again.'));
  }
  if (s.nextSpread === undefined) s.nextSpread = s.t + MOB.rebalanceEvery; // runs saved before decision 95
  if (s.t >= s.nextSpread) {
    s.nextSpread = s.t + MOB.rebalanceEvery;
    const n = headcount(s), most = n.indexOf(Math.max(...n)), fewest = n.indexOf(Math.min(...n));
    if (n[fewest] === 0 && n[most] >= 2) splitOne(s, most, fewest);
    else bossMoves(s);
  }
}
/** The boss's picture of where the easiest target is (owner QA, Dec 2026): your last ping and sighting, fading over
 *  BOSS_INTEL.fade minutes, and the other hackers' pings at a discount. */
export const BOSS_INTEL = { fade: 240, rival: 0.6, cap: 2 };
export function bossIntel(s: SimState): { d: number; heat: number }[] {
  const out: { d: number; heat: number }[] = [];
  const k = (tm: number) => Math.max(0, 1 - (s.t - tm) / BOSS_INTEL.fade);
  if (s.ping.last) out.push({ d: s.ping.last.d, heat: k(s.ping.last.t) });
  if (s.track) out.push({ d: s.track.d, heat: k(s.track.t) });
  for (const x of s.rivals ?? []) if (x.last && x.caught === null) out.push({ d: x.last.d, heat: k(x.last.t) * BOSS_INTEL.rival });
  return out.filter((x) => x.heat > 0);
}
/** The boss moves one hunter toward the easiest target, never past BOSS_INTEL.cap hunters there, never leaving a district
 *  empty. Only the boss does this: no boss, no moves. */
function bossMoves(s: SimState) {
  const boss = bossOf(s);
  if (!boss) return;
  if (dayOf(s.t) >= SKILL_K.dragnetDay) unlockSkill(s, null, 'dragnet');
  const o = bossOrder(headcount(s), bossIntel(s), BOSS_INTEL.cap + (corpHas(s, 'dragnet') ? 1 : 0));
  if (!o) return;
  const g = CITY[o.from].grid;
  const h = s.hunters.find((x) => x.district === o.from && x.mode === 'patrol' && rankOf(x) === ROOKIE && !x.nemesis && !(o.from === s.d && !s.travel && g.lineOfSight(x.pos, s.runner.pos)));
  if (!h) return;
  const was = h.district, here = !s.travel && (was === s.d || o.to === s.d);
  if (here) {
    const where = CITY[o.to].name;
    if (boss.district === s.d) toast(s, '', boss.pos, { kind: 'hunter', id: boss.id }, fill(line(s, boss, LINES.order as unknown as string[]), { to: h.name, d: where }));
    if (was === s.d) toast(s, t('📻 Boss {0} sends {1} to {2}.', boss.name, h.name, where), h.pos, { kind: 'hunter', id: h.id }, fill(line(s, h, LINES.orderAnswer as unknown as string[]), { d: where }));
  }
  s.bossAt = s.t;
  const into = splitOne(s, o.from, o.to, h);
  if (into && o.to === s.d && !s.travel) toast(s, t('📻 Boss {0} sent {1} here. They think you\'re an easy mark.', boss.name, h.name), h.pos, { kind: 'hunter', id: h.id }, t('📻 Boss sent me. Where are they?'));
}
/** One calm hunter leaves `from` (out of your sight if you're there) and starts patrolling `to`. */
function splitOne(s: SimState, from: number, to: number, who?: Hunter) {
  const r = s.runner, g = CITY[from].grid;
  // Officers hold their district; rookies are the ones who get moved.
  const h = who ?? [...s.hunters.filter((x) => x.district === from && x.mode === 'patrol' && !(from === s.d && !s.travel && g.lineOfSight(x.pos, r.pos)))].sort((a, b) => rankOf(a) - rankOf(b))[0];
  if (!h) return false;
  seeOff(s, h, to);
  h.district = to;
  const out = CITY[to].streets.filter((p) => to !== s.d || !!s.travel || clearOf(s, p));
  h.pos = { ...pick(s, out.length ? out : CITY[to].streets) };
  // Into your district: in by the road from where they were, if that's far enough from you.
  const walk = to === s.d && !s.travel && stepIn(s, h, wayIn(to, from, Math.floor(s.t + h.id) % 3));
  if (walk) h.pos = walk;
  h.path = []; h.target = null; h.suspicion = 0; h.lead = null; h.role = undefined; h.tail = undefined;
  return true;
}

/** A hunter leaving your district (owner, Dec 2026): you see them walk off to the road out toward `to` (the sign naming the
 *  next district on the way, or the metro) and fade out down its pocket. They already count in `to`, as before, so the
 *  walk is only drawn and nothing on it can change the run: hunter pressure stays exactly where it was. */
function seeOff(s: SimState, h: Hunter, to: number) {
  if (h.district !== s.d || s.travel) return;
  const w = wayOut(s.d, h.pos, to);
  if (!w) return;
  const path = grid(s).path(h.pos, w.exit);
  if (!path.length || path.length > TRANSIT.maxWalk) return;
  (s.walkers ??= []).push({ kind: 'hunter', id: h.id, pos: { ...h.pos }, path, progress: 0, exit: w.exit, to, metro: w.metro, speed: TRANSIT.hunterSpeed, look: 'hunter', app: h.app, nemesis: !!h.nemesis, waited: 0 });
}
/** A hunter coming into your district through the pocket `pocket`: they start at its far end and walk in, fading in.
 *  Null (place them the old way) when it's too close to you: never inside the range a hunter could see you from. */
function stepIn(s: SimState, h: Hunter, pocket: Pos | null): Pos | null {
  if (s.walkers) s.walkers = s.walkers.filter((w) => !(w.kind === 'hunter' && w.id === h.id));
  return pocket && dist(pocket, s.runner.pos) >= VIEW * (1 + WANTED_BOOST.sight * s.wanted) + 4 ? { ...pocket } : null;
}
/** Passers-by (owner, Dec 2026): now and then someone from next door comes in by one road and leaves by another, and the
 *  walkers keep their distance from everyone. Their own dice (hashed from the run and the clock), so they change nothing. */
const PASSER_LOOKS: Walker['look'][] = ['worker', 'visitor', 'local', 'cleaner'];
/** Crowds (owner QA, Dec 2026, transit.ts crowdFor): how many and how often follow the district and the hour; some come
 *  in by a road, some up out of the metro (in twos and threes at rush hour), and leave by a road out or the metro. */
function runWalkers(s: SimState, dt: number) {
  const d = district(s), g = d.grid, ws = (s.walkers ??= []);
  if (s.walkerAt === undefined) s.walkerAt = s.t + TRANSIT.every[0];
  if (s.t >= s.walkerAt) {
    const k = (i: number) => hash3(s.rng0 % 100003, Math.floor(s.t), i), hr = hour(s.t), crowd = crowdFor(d, hr);
    s.walkerAt = s.t + crowd.every[0] + k(1) * (crowd.every[1] - crowd.every[0]);
    const sides = (Object.keys(d.gates) as Side[]).filter((x) => typeof d.gates[x] === 'number');
    const metros = g.spots('S').map((p) => g.nearestWalkable(p));
    const passers = ws.filter((w) => w.kind === 'npc').length;
    const up = metros.length > 0 && k(7) < 0.35;
    const n = Math.min(crowd.max - passers, up ? crowd.burst : 1);
    for (let i = 0; i < n && sides.length; i++) {
      const ki = (j: number) => k(10 + i * 10 + j);
      const a = sides[Math.floor(ki(2) * sides.length)], rest = sides.length > 1 ? sides.filter((x) => x !== a) : sides, b = rest[Math.floor(ki(3) * rest.length)];
      const la = Math.floor(ki(4) * 3), lb = a === b ? (la + 1 + Math.floor(ki(5) * 2)) % 3 : Math.floor(ki(5) * 3);
      // Up out of the metro (a step apart), or in from a road; out by a road, or down into the metro.
      const from = up ? g.nearestWalkable({ x: metros[0].x + (i % 2 ? 1 : -1) * i, y: metros[0].y + 1 }) : pocketEnd(g, a, la);
      const down = !up && metros.length > 0 && ki(6) < 0.25;
      const exit = down ? metros[Math.floor(ki(8) * metros.length)] : pocketEnd(g, b, lb);
      const id = (s.walkerSeq = (s.walkerSeq ?? 0) + 1);
      ws.push({ kind: 'npc', id, pos: from, path: [], progress: 0, exit, to: down ? -1 : d.gates[b]!, metro: down, speed: TRANSIT.npcSpeed * (0.9 + ki(9) * 0.25),
        look: PASSER_LOOKS[Math.floor(ki(6) * PASSER_LOOKS.length)], app: randomLook(rngOf(s.rng0 * 13 + id * 7717 + s.d * 101)), waited: 0, ...(up ? { from: { ...from }, born: s.t, up: true } : {}) });
    }
  }
  if (!ws.length) return;
  const others: Pos[] = [s.runner.pos, ...s.npcs.filter((n) => !npcInBed(s, n)).map((n) => n.pos), ...huntersHere(s).map((h) => h.pos)];
  for (const x of s.rivals ?? []) if (x.body && x.d === s.d) others.push(x.body.pos);
  const cars = s.traffic, blocked = cars && cars.cars.length ? (p: Pos) => !!vehicleAt(cars, p, BODIES.car) : undefined;
  for (const w of [...ws]) if (stepWalker(g, w, dt, [...others, ...ws.filter((o) => o !== w).map((o) => o.pos)], blocked)) ws.splice(ws.indexOf(w), 1);
}

/** Grab a van's back step, or set off a car's alarm (traffic, owner QA, Dec 2026). */
function finishCar(s: SimState, a: Extract<Action, { kind: 'spot' }>) {
  const r = s.runner, v = carOf(s, a.veh), g = grid(s);
  if (!v) { toast(s, t('🚗 It drove off.')); return; }
  if (a.verb === 'hitch') {
    if (dist(r.pos, rearStep(v)) > CARS.hitch + 1.5) { toast(s, t('🛻 Missed it! The van pulls away.')); return; }
    r.ride = v.id; r.path = []; r.queue = []; r.idle = null; r.drive = null;
    r.pos = g.nearestWalkable(rearStep(v));
    witnessOOC(s, 20, N_('hitching a ride'));
    toast(s, t('🛻 You grab the back of the van and ride along. Move to hop off.'));
    return;
  }
  s.used.alarm = s.t + CARS.cool;
  v.alarm = s.t + TRAFFIC.alarm; v.v = 0;
  // Every head turns to the noise: locals stare at it, and the nearest hunters not after anyone go to look.
  const starers = s.npcs.filter((n) => n && !npcInBed(s, n) && s.talk?.npc !== n.id && s.stay?.npc !== n.id && dist(n.pos, v.pos) < CARS.gawk);
  for (const n of starers) { n.gawk = { at: { ...v.pos }, until: s.t + CARS.stare }; n.path = []; n.idleUntil = s.t + CARS.stare; }
  const sent = huntersHere(s).filter((h) => h.mode !== 'chase' && !h.role && !h.tail && !hz(h) && !h.climb && dist(h.pos, v.pos) < CARS.pull)
    .sort((x, y) => dist(x.pos, v.pos) - dist(y.pos, v.pos)).slice(0, 2);
  for (const h of sent) { h.mode = 'investigate'; h.target = g.nearestWalkable(v.pos); h.tz = 0; h.lead = N_('a car alarm'); h.repathAt = 0; h.path = []; h.giveUpAt = s.t + TRAFFIC.alarm; h.suspicion = Math.min(h.suspicion, 30); }
  toast(s, t('🔊 WEE-OO! The car alarm screams. {0}', sent.length ? t('Heads turn, and a hunter comes to look.') : t('Every head on the street turns to it.')));
  const w = starers.sort((x, y) => dist(x.pos, r.pos) - dist(y.pos, r.pos))[0];
  if (w) toast(s, '', w.pos, { kind: 'npc', id: w.id }, [t('😳 Whose car is that?'), t('🙉 Somebody turn that off!'), t('🤨 Again?!')][(w.id + Math.floor(s.t)) % 3]);
  if (sent[0]) toast(s, '', sent[0].pos, { kind: 'hunter', id: sent[0].id }, line(s, sent[0], [t('📻 Car alarm. Checking it.'), t('What now…'), t('📻 Could be our hacker. On it.')]));
}
/** Off the van's back step, beside the road. */
function hopOff(s: SimState, v: Vehicle | null, say = t('🛻 You hop off.')) {
  const r = s.runner;
  r.ride = null; r.path = []; r.progress = 0;
  if (v) r.pos = grid(s).nearestWalkable(rearStep(v));
  if (say) toast(s, say);
}
/** Riding a van's back step: you go where it goes. Any push, tap or action hops you off. */
function runRide(s: SimState) {
  const r = s.runner, v = carOf(s, r.ride!);
  if (!v || r.drive || r.queue.length || r.sleep || r.stun) { hopOff(s, v); return; }
  r.pos = grid(s).nearestWalkable(rearStep(v)); r.path = []; r.progress = 0;
  r.oocUntil = Math.max(r.oocUntil, s.t + 2); r.oocWhat = N_('hitching a ride');
}
/** Whether a local is staring at a car alarm (they see nothing else). */
export const gawking = (s: SimState, n: Npc) => !!n.gawk && s.t < n.gawk.until;
/** What locals and hunters say when a car honks or brakes for them. */
const TRAFFIC_LINES = localize({
  honk: ['😤 Alright, alright!', '🙄 I\'m going, I\'m going!', '😠 Easy on the horn!'],
  brake: ['😱 Whoa!', '😠 Watch it!', '😳 That was close!'],
  hunter: ['😠 Corp business. Wait.', '📻 Nearly got run over here.'],
});
/** Who's on foot at street level, for the traffic to mind (reused, so a busy tick allocates nothing new). */
const FOOT: Person[] = [];
function onFoot(s: SimState): Person[] {
  let n = 0;
  const put = (pos: Pos, who: Person['who'], id: number) => { const p = FOOT[n] ?? (FOOT[n] = { pos, who, id }); p.pos = pos; p.who = who; p.id = id; n++; };
  const r = s.runner;
  if (!onRoof(s) && !runnerHidden(s)) put(r.pos, 'runner', 0);
  for (const x of s.npcs) if (x && !npcInBed(s, x) && s.stay?.npc !== x.id && s.onboard?.driver !== x.id) put(x.pos, 'npc', x.id);
  for (const h of huntersHere(s)) if (!hz(h) && !h.climb) put(h.pos, 'hunter', h.id);
  for (const w of s.walkers ?? []) put(w.pos, 'walker', w.id);
  for (const x of s.rivals ?? []) if (x.body && x.d === s.d && !x.body.z) put(x.body.pos, 'rival', x.id);
  FOOT.length = n;
  return FOOT;
}
/** Traffic (owner QA, Dec 2026, traffic.ts): moves the cars and reacts to what they did. Drivers honk at people in the
 *  road (at you, it turns heads: hunters who see you grow suspicious); people jump at a near miss; a passenger gets out at
 *  a stop and walks off; a van you ride that leaves down a road out takes you to the next district. */
function runTraffic(s: SimState, dt: number) {
  if (s.travel || s.result) return;
  if (!s.traffic || s.traffic.d !== s.d) s.traffic = fillTraffic(s.d, s.t, s.rng0);
  const r = s.runner, g = grid(s);
  liftCar(s);
  const ev = stepTraffic(s.traffic, s.t, dt, s.rng0, onFoot(s), r.ride ?? null);
  const o = s.onboard;
  if (o?.phase === 'drive') { const v = carOf(s, o.car); if (v) r.pos = { ...v.pos }; }
  for (const e of ev) {
    if (o && o.car === e.car && o.phase === 'drive') {
      // Your ride: out down the road (on to the trip), or pulled up at the curb (you get out).
      if (e.kind === 'gone' && o.to !== null) { const drv = o.driver !== undefined ? s.npcs[o.driver] : undefined; if (drv && o.driverFrom) drv.pos = { ...o.driverFrom }; depart(s, o.mode, o.to, drv); return; }
      if (e.kind === 'stop' && o.to === null) { stepOut(s, carOf(s, o.car)); continue; }
      if (e.kind === 'gone') { stepOut(s, null); continue; }
    }
    if (e.kind === 'gone') {
      if (r.ride !== e.car) continue;
      if (e.to === null) { hopOff(s, null, t('🛻 The van parks. You hop off.')); continue; }
      r.ride = null;
      const side = (Object.keys(district(s).gates) as Side[]).find((k) => district(s).gates[k] === e.to);
      toast(s, t('🛻 You hang on as the van turns out of {0}…', district(s).name));
      // You step off on the street just in from the road in, the lane the van came down.
      const lane = side ? Math.max(0, GATES[side].findIndex((c) => Math.abs(centre(c).x - r.pos.x) <= SCALE && Math.abs(centre(c).y - r.pos.y) <= SCALE)) : 1;
      depart(s, 'lift', e.to, undefined, lane, true);
      return;
    }
    if (e.kind === 'stop') {
      // A passenger gets out on the sidewalk and walks off (a taxi's fare, someone dropped off).
      const ws = (s.walkers ??= []), at = g.nearestWalkable(e.side);
      if (ws.filter((w) => w.kind === 'npc').length >= crowdFor(district(s), hour(s.t)).max + 2) continue;
      // Not straight into someone standing there.
      if (dist(at, r.pos) < 1.5 || ws.some((w) => dist(w.pos, at) < 1.5) || solidAt(s, at)) continue;
      const k = (i: number) => hash3(s.rng0 % 100003, Math.floor(s.t) + e.car * 31, i);
      const ds = Object.values(district(s).gates).filter((x): x is number => typeof x === 'number');
      const out = wayOut(s.d, at, ds.length ? ds[Math.floor(k(1) * ds.length)] : -1);
      if (!out) continue;
      const id = (s.walkerSeq = (s.walkerSeq ?? 0) + 1);
      ws.push({ kind: 'npc', id, pos: at, path: [], progress: 0, exit: out.exit, to: -1, metro: out.metro, speed: TRANSIT.npcSpeed,
        look: PASSER_LOOKS[Math.floor(k(2) * PASSER_LOOKS.length)], app: randomLook(rngOf(s.rng0 * 13 + id * 7717 + s.d * 101)), waited: 0, from: at, born: s.t });
      continue;
    }
    // A honk or a hard brake: only heard and seen near you.
    const near = dist(e.at, r.pos) < 45;
    if (e.who === 'runner') {
      if (e.kind === 'brake') toast(s, t('🚗 SCREECH! A car stops a hand\'s width from you.'));
      else {
        s.honkAt = s.t;
        toast(s, t('📯 HONK! A driver leans on the horn at you. Heads turn.'));
        for (const h of huntersHere(s)) if (h.mode !== 'chase' && s.t >= h.blindUntil && dist(h.pos, r.pos) <= CARS.honk.hear && eyesOn(s, h.pos, hz(h))) h.suspicion = Math.max(h.suspicion, Math.min(CARS.honk.cap, h.suspicion + CARS.honk.heat));
      }
      continue;
    }
    if (!near) continue;
    if (e.kind === 'honk') s.honkAt = s.t;
    if (s.t - (s.reactAt ?? -1e9) < REACT_GAP) continue;
    const lines = e.who === 'hunter' ? TRAFFIC_LINES.hunter : TRAFFIC_LINES[e.kind];
    const say = lines[(e.id + Math.floor(s.t)) % lines.length];
    if (e.who === 'npc' && s.npcs[e.id]) { s.reactAt = s.t; toast(s, '', s.npcs[e.id].pos, { kind: 'npc', id: e.id }, say); }
    else if (e.who === 'hunter' && s.hunters[e.id]) { s.reactAt = s.t; toast(s, '', s.hunters[e.id].pos, { kind: 'hunter', id: e.id }, say); }
  }
}
/** A trail goes live: the nearest free hunter heads to where you arrived. */
function runLeads(s: SimState) {
  for (const l of s.leads.filter((x) => s.t >= x.knownAt)) {
    s.leads.splice(s.leads.indexOf(l), 1);
    if (l.mob) { mobArrives(s, l); continue; }
    const free = s.hunters.filter((h) => h.district !== l.d).sort((a, b) => (a.district === s.d ? 1 : 0) - (b.district === s.d ? 1 : 0))[0];
    if (!free) continue;
    seeOff(s, free, l.d);
    free.district = l.d;
    // They come in where you did (walking in from the pocket's far end), but never on top of you: if you're still close,
    // they show up out of view.
    free.pos = (s.d === l.d && !s.travel && stepIn(s, free, pocketBehind(l.d, l.at))) || (s.d === l.d && !clearOf(s, l.at) ? safeSpot(s, l.at) : { ...l.at });
    free.path = [];
    free.mode = 'investigate';
    free.target = { ...l.at };
    free.giveUpAt = s.t + 60;
    free.repathAt = 0;
    free.suspicion = 0;
    free.lead = `a trace (${l.why})`;
    free.role = undefined; free.tail = undefined;
    if (s.d === l.d) toast(s, t('🛡️ A hunter tracked you here: {0}.', l.why));
  }
}

function finish(s: SimState, a: Action) {
  const before = { ...s.runner.needs };
  finishInner(s, a);
  // Juice (decision 170): every need that just jumped gets its own pop.
  for (const k of Object.keys(before) as Need[]) { const up = s.runner.needs[k] - before[k]; if (up >= 5) rfx(s, { kind: 'need', need: k, v: Math.round(up), at: { ...s.runner.pos } }); }
}
function finishInner(s: SimState, a: Action) {
  const r = s.runner;
  if (a.kind === 'spot') {
    const w = spotWait(s, a.verb, a.at);
    if (w.wait > 0) {
      toast(s, t('⏳ Not again yet: try in {0}.', w.wait >= 60 ? `${Math.ceil(w.wait / 60)}h` : t('{0} min', Math.ceil(w.wait))));
      return;
    }
    markUsed(s, a.verb, a.at);
    if (a.spot === 'traffic') { finishCar(s, a); return; }
    if (MOVE_VERBS.has(a.verb) || a.verb === 'rain' || a.verb === 'forage') { finishRoof(s, a); return; }
    if (a.verb === 'drink') { r.needs.thirst = 100; toast(s, t('💧 You drink your fill from the fountain.')); }
    if (a.verb === 'search') {
      // Under the lid nobody sees you dig (decision 173).
      if (!r.hiding) witnessOOC(s, 30, N_('digging through a bin'));
      const scav = buffOn(s, 'binmap') || implant(s, 'forager') ? 0 : 1 - skill(s, 'scav'), roll = rand(s);
      bump(s, 'bin');
      if (roll < LIMIT.bin.empty * scav) toast(s, t('🗑️ Nothing but wet cardboard.'));
      else if (roll < (LIMIT.bin.empty + LIMIT.bin.spoiled) * scav) {
        r.needs.hunger = Math.min(100, r.needs.hunger + 10);
        r.needs.thirst = Math.max(0, r.needs.thirst - LIMIT.bin.spoiledThirst);
        toast(s, t('🤢 The scraps were off. You feel sick and parched.'));
      } else { r.needs.hunger = Math.min(100, r.needs.hunger + 25); toast(s, t('🗑️ Scraps. Better than nothing.')); }
      if (roll >= (LIMIT.bin.empty + LIMIT.bin.spoiled) * scav) maybeLoot(s, LOOT.bin * (buffOn(s, 'binmap') ? JOKER_FX.binmap.loot : 1) * (implant(s, 'forager') ? IMPLANT_FX.forager.loot : 1));
      if (spotWait(s, 'search', a.at).wait > 0) toast(s, t('🗑️ This bin is picked clean. Give it a few hours.'));
    }
    if (a.verb === 'pickup') {
      const i = s.clues.findIndex((c) => c.d === s.d && eq(c.at, a.at));
      if (i >= 0) {
        s.clues.splice(i, 1);
        r.clues++;
        note(s, 'clue', t('Key shard {0}/{1} recovered', r.clues, CLUES));
        gainXp(s, XP.shard); loot(s, 1);
        toast(s, r.clues >= CLUES ? t('💾 Key decrypted! The backdoor is in {0}. It opens at {1}.', CITY[s.exit.d].name, exitAt()) : t('💾 Key shard {0}/{1} recovered. Decrypting… {2}%', r.clues, CLUES, Math.round((r.clues / CLUES) * 100)));
        if (s.jokers.length < handSize(s)) {
          // One chase hack is always on offer (chases are where runs end), then two from the whole pool (decision 184).
          const k = Math.pow(LUCK_STEP, luck(s)), first = drawJokers(JOKERS.filter((j) => JOKER_DEFS[j].group === 'chase'), 1, k, () => rand(s));
          s.draft = [...first, ...drawJokers(JOKERS.filter((j) => !first.includes(j)), 2, k, () => rand(s))];
          toast(s, t('{0} Pick a {1}!', CAT.joker.emoji, CAT.joker.one));
        } else toast(s, t('{0} Your {1} is full.', CAT.joker.emoji, DECK.one));
      }
    }
    if (a.verb === 'leave') {
      if (canEscape(s)) escape(s);
      else toast(s, t('🚪 Sealed until {0}.', exitAt()));
    }
    if (a.verb === 'hop' && a.land) {
      const g = grid(s), land = g.nearestWalkable(a.land);
      // Someone standing where you'd land: you come down on the free tile beside them (people are solid).
      r.pos = solidAt(s, land, r) ? DIRS8.map((d) => ({ x: land.x + d.x, y: land.y + d.y })).find((p) => g.walkable(p) && !solidAt(s, p, r)) ?? land : land;
      r.path = [];
      const vault = sprinting(s);
      if (vault) {
        // A sprinting vault (decision 170): clean over, no snag.
        if (s.rpg) s.rpg.stats.vaults++;
        gainXp(s, XP.vault, r.pos);
      }
      witnessOOC(s, 10, N_('hopping a fence'));
      if (!vault && rand(s) < LIMIT.hopSnag) {
        witnessOOC(s, 30, N_('crashing over a fence'));
        const h = sendNearest(s, r.pos, N_('the racket at a fence'));
        toast(s, h ? t('💥 Your jacket snags and the fence rattles. A hunter heads over to look!') : t('💥 Your jacket snags and the fence rattles. Loud!'));
      } else toast(s, t('🤸 Over the fence.'));
    }
    if (a.verb === 'hide') {
      r.hiding = true; r.bin = centre(cellOf(a.at)); r.peek = null;
      witnessOOC(s, 30, N_('climbing into a dumpster'));
      toast(s, t('🫣 Lid down. Out of sight.'));
    }
    if (a.verb === 'tip') {
      if (s.t < s.cooldown.tip) toast(s, t('☎️ The line\'s dead. Try again in {0}h.', Math.ceil((s.cooldown.tip - s.t) / 60)));
      else {
        const g = grid(s);
        const h = huntersHere(s).filter((x) => x.mode !== 'chase').sort((a2, b2) => dist(a2.pos, r.pos) - dist(b2.pos, r.pos))[0];
        s.cooldown.tip = s.t + COOLDOWN.tip;
        if (!h) toast(s, t('☎️ No hunter here is free to take the tip.'));
        else {
          const far = district(s).streets.filter((p) => dist(p, r.pos) > 80);
          h.mode = 'investigate';
          h.target = g.nearestWalkable(pick(s, far.length ? far : district(s).streets));
          h.suspicion = 0;
          h.repathAt = 0;
          h.giveUpAt = s.t + 60;
          h.blindUntil = s.t + 20;
          h.lead = null;
          toast(s, t('☎️ "Saw the hacker across town!" A hunter heads off the other way.'), h.pos, { kind: 'hunter', id: h.id }, t('On my way!'));
          if (rand(s) < LIMIT.tipTraced) s.leads.push({ d: s.d, at: { ...r.pos }, knownAt: s.t + 10, why: t('they traced the call') });
        }
      }
    }
    if (a.verb === 'jack') jackIn(s, a.at);
    if (a.verb === 'read' || a.verb === 'news') readNotices(s, a.verb === 'news', a.at);
    if (a.verb === 'swap') {
      const looks = (['worker', 'cleaner', 'visitor', 'local'] as Role[]).filter((l) => l !== r.look);
      newLook(s, pick(s, looks));
      witnessOOC(s, 30, N_('rummaging in a clothes bin'));
      toast(s, t('👕 You rummage out a new outfit: you look like {0} now.', lookName(r.look)));
      maybeLoot(s, LOOT.clothes);
    }
    if (a.verb === 'leftovers') {
      if (s.t < s.cooldown.leftovers) toast(s, t('☕ "You already asked. Give it a while."'));
      else {
        const on = serving(s, 'leftovers');
        const st = staffNear(s, a.spot === 'cafeIn' ? 'barista' : 'server', a.at) ?? staffNear(s, 'barista', a.at);
        const who = st ? { kind: 'npc' as const, id: st.id } : undefined;
        if (rand(s) < (on ? FREE_FOOD.odds.in : FREE_FOOD.odds.out)) {
          s.cooldown.leftovers = s.t + COOLDOWN.leftovers;
          r.needs.hunger = Math.min(100, r.needs.hunger + LEFTOVERS.food);
          toast(s, on ? t('🥐 They hand you a bag of pastries.') : t('🥐 They slip you a day-old pastry.'), st?.pos, who, on ? t('Take these, they\'d only go in the bin.') : t('Quick, before the boss sees.'));
        } else {
          s.cooldown.leftovers = s.t + FREE_FOOD.retry;
          toast(s, on ? t('☕ "Sorry, nothing left right now."') : t('☕ "Not now. We hand out leftovers from {0}."', fmtH(LEFTOVERS.from)), st?.pos, who, on ? t('Sorry, nothing left.') : t('Not now, sorry.'));
        }
      }
    }
    if (a.verb === 'browse') {
      r.oocUntil = Math.min(r.oocUntil, s.t);
      if (s.wanted && rand(s) < LIMIT.browseRecognise * s.wanted) {
        sendNearest(s, r.pos, N_('a shopkeeper who saw the alerts'), 60);
        note(s, 'called', t('A shopkeeper recognised you'));
        burnOutfit(s, t('described by a shopkeeper'));
        toast(s, t('📞 🛒 The shopkeeper squints at you, then at their phone. They called it in!'));
      } else toast(s, t('🛒 Just another customer now.'));
    }
    if (a.verb === 'restroom') {
      if (!within(hour(s.t), ROOMS.cafeIn.restroom)) toast(s, t('☕ The café is closed.'));
      else { r.needs.thirst = 100; toast(s, t('🚻 You drink from the restroom tap.')); }
    }
    if (a.verb === 'dryer' && rand(s) < LIMIT.dryerMiss) toast(s, t('🧺 Nothing in the dryers fits you. Try again later.'));
    else if (a.verb === 'dryer') {
      const looks = (['worker', 'cleaner', 'visitor', 'local'] as Role[]).filter((l) => l !== r.look);
      newLook(s, pick(s, looks));
      toast(s, t('🧺 Someone\'s forgotten laundry fits: you look like {0} now.', lookName(r.look)));
      maybeLoot(s, LOOT.clothes);
    }
    if (a.verb === 'soup') {
      if (s.t < s.cooldown.soup) toast(s, t('🍲 "One bowl each, love. Come back later."'));
      else {
        const on = serving(s, 'soup');
        if (rand(s) < (on ? FREE_FOOD.odds.in : FREE_FOOD.odds.out)) {
          s.cooldown.soup = s.t + ROOMS.shelter.soupEvery;
          r.needs.hunger = Math.min(100, r.needs.hunger + ROOMS.shelter.food);
          toast(s, on ? t('🍲 A hot bowl of soup.') : t('🍲 The cook ladles you a bowl from the back.'));
        } else {
          s.cooldown.soup = s.t + FREE_FOOD.retry;
          toast(s, on ? t('🍲 "The pot\'s empty. Next batch soon."') : t('🍲 "Kitchen\'s closed. Soup is {0}."', ROOMS.shelter.soup.map(([a, b]) => `${fmtH(a)}–${fmtH(b)}`).join(t(' and '))));
        }
      }
    }
    if (a.verb === 'tap') {
      // Open all night (playtest feedback: water was too punishing): a night clerk minds the corner shop.
      const h = hour(s.t);
      r.needs.thirst = 100;
      toast(s, h < SHOP_HOURS.from || h >= SHOP_HOURS.to ? t('🚰 The night clerk nods you through to the tap in the back.') : t('🚰 The shopkeeper lets you use the tap in the back.'));
    }
    if (a.verb === 'sink') { r.needs.thirst = 100; toast(s, a.spot === 'shelter' ? t('🚰 A volunteer hands you a cup of water. Then another.') : t('🚰 You drink from the utility sink. Nobody looks up from their laundry.')); }
    if (a.verb === 'order') {
      const sv = staffNear(s, 'server', a.at);
      if (!sv) toast(s, t('☕ No server out here right now. The café is closed.'));
      else { r.needs.thirst = Math.min(100, r.needs.thirst + 50); if (r.idle?.spot === 'cafe') r.idle.since = s.t; toast(s, t('☕ The server brings you a glass of tap water.'), sv.pos, { kind: 'npc', id: sv.id }, pick(s, [t('Here you go!'), t('Tap water, on the house.'), t('Anything else?')])); }
    }
    if (a.verb === 'go') {
      if (a.spot === 'subway') { if (!s.perks.includes('transit')) witnessOOC(s, 30, N_('jumping the subway barrier')); board(s, 'subway', a.dest!, null); }
      if (a.spot === 'gate') depart(s, 'walk', a.dest!, undefined, gateAt(s.d, a.at)?.lane ?? 1);
      if (a.spot === 'van') { if (!s.perks.includes('transit')) witnessOOC(s, 30, N_('sneaking into a van')); board(s, 'van', pick(s, CITY.filter((c) => c.id !== s.d)).id, bayVan(s, a.at)); }
    }
    return;
  }
  if (a.kind === 'lift') { finishLift(s, a.hunter); return; }
  if (a.kind !== 'npc') return;
  const n = s.npcs[a.npc];
  const m = mood(s, n);
  n.memory = { at: { ...r.pos }, t: s.t };
  if (a.verb === 'dealJoker' || a.verb === 'dealMeal' || a.verb === 'dealShard') { deal(s, n, a.verb); return; }
  // Anything but small talk needs a conversation first.
  if (a.verb !== 'chat' && s.talk?.npc !== n.id) { toast(s, t('💬 Start with a chat first.')); return; }
  if (s.talk) s.talk.last = s.t;
  const kind = a.verb === 'food' ? 'food' : a.verb === 'water' ? 'water' : a.verb === 'couch' ? 'couch' : null;
  if (kind && n.stock[kind] <= 0) {
    const say = { food: t('I\'ve got no food left, sorry.'), water: t('My bottle\'s empty.'), couch: t('No room at mine tonight.') }[kind];
    toast(s, `${MOOD_ICON[m]} "${say}"`, n.pos, { kind: 'npc', id: n.id }, say);
    return;
  }
  if (a.verb === 'copy') {
    newLook(s, n.role);
    if (rand(s) < LIMIT.copyCreepy[m]) {
      endTalk(s, t('{0} "Why are you dressing like me? That\'s creepy." They\'ll remember you.', MOOD_ICON[m]), t('Creep!'));
      n.memory = { at: { ...r.pos }, t: s.t };
      n.suspiciousUntil = s.t + 180;
      n.snubUntil = s.t + SNUB_MINUTES;
      return;
    }
    toast(s, t('🪞 You now look like {0}.', lookName(n.role)));
    return;
  }
  const base = ODDS[a.verb][m];
  const yes = rand(s) < (base > 0 ? base + skill(s, 'charm') + (buffOn(s, 'silver') ? JOKER_FX.silver.odds : 0) + (implant(s, 'kingpin') ? IMPLANT_FX.kingpin.odds : 0) : 0) || (a.verb === 'chat' && hasSet(s, 'talker', 4) && (m === 'friendly' || m === 'neutral')) || implant(s, 'hypno');
  const icon = MOOD_ICON[m];
  if (!yes && s.talk?.npc === n.id && --s.talk.patience <= 0) {
    // Pushed too far: they walk off and stay cold for a while.
    n.snubUntil = s.t + SNUB_MINUTES;
    n.affinity = Math.max(0, n.affinity - 1);
    endTalk(s);
    toast(s, t('😤 "That\'s enough. Leave me alone."'), n.pos, { kind: 'npc', id: n.id }, t('That\'s enough!'));
    return;
  }
  if (!yes) {
    if (m === 'neutral') n.affinity = Math.max(0, n.affinity - 1);
    if (m === 'suspicious' && s.wanted >= 1) n.hostileUntil = s.t + 120;
    if (m === 'busy') toast(s, t('{0} "Not now, I\'m busy."', icon), n.pos, { kind: 'npc', id: n.id }, t('Not now, I\'m busy.'));
    else if (m === 'hostile') toast(s, t('{0} "Get lost!"', icon), n.pos, { kind: 'npc', id: n.id }, t('Get lost!'));
    else toast(s, t('{0} They said no.', icon), n.pos, { kind: 'npc', id: n.id }, a.verb === 'chat' ? t('Not in the mood.') : t('Sorry, no.'));
    return;
  }
  if (a.verb === 'chat') {
    // Small talk can grate: going on chatting may annoy them, even when they're in the mood (decision 77).
    if (s.talk?.npc === n.id && !buffOn(s, 'coffee') && !implant(s, 'hypno') && rand(s) < CHAT_ANNOY[m]) {
      if (--s.talk.patience <= 0) {
        n.affinity = Math.max(0, n.affinity - 1); n.snubUntil = s.t + SNUB_MINUTES;
        endTalk(s, t('{0} "You really don\'t stop, do you? Bye."', icon), t('Enough talk.'));
      } else toast(s, t('{0} They look annoyed.', icon), n.pos, { kind: 'npc', id: n.id }, pick(s, [t('Mm-hm…'), t('You talk a lot, huh.'), t('Right. Anyway…')]));
      return;
    }
    if (s.talk?.npc !== n.id) { const p = Math.max(1, PATIENCE[m]) + (buffOn(s, 'coffee') ? JOKER_FX.coffee.patience : 0) + Math.floor(skill(s, 'warm')); s.talk = { npc: n.id, patience: p, max: p, last: s.t }; }
    const was = n.affinity;
    n.affinity += implant(s, 'mirrorn') ? 2 : 1;
    gainXp(s, XP.chat, n.pos); bump(s, 'chat');
    if (was < 2 && n.affinity >= 2) { gainXp(s, XP.friend, n.pos); bump(s, 'friend'); }
    if (n.affinity >= 3 && !n.loyal) gainXp(s, XP.loyal, n.pos);
    if (n.affinity >= 3 && !n.loyal) { n.loyal = true; toast(s, t('😍 They really like you now. They won’t talk to hunters.'), n.pos, { kind: 'npc', id: n.id }, t('You’re alright, you know?')); }
    else {
      // Small talk turns up gossip now and then: once per person, and a contact from an earlier run always has some.
      const c = !n.tipped && s.clues.some((x) => !x.known) && (n.contact || rand(s) < (n.affinity >= 2 ? RUMOUR.friend : RUMOUR.chat) * (1 + skill(s, 'gossip'))) ? hearRumour(s) : null;
      if (c) { n.tipped = true; favour(n, 'tips'); toast(s, t('💬 A rumour: a 📶 shard signal {0}.', whereRumour(s, c)), n.pos, { kind: 'npc', id: n.id }, rumourLine(s, c)); }
      else toast(s, t('{0} Nice chat.', icon), n.pos, { kind: 'npc', id: n.id }, pick(s, [t('Ha, good one!'), t('Nice talking to you.'), t('Lovely day, huh?'), t('So, what brings you here?')]));
    }
  }
  if (kind) n.stock[kind]--;
  if (a.verb === 'food' || a.verb === 'water' || a.verb === 'couch' || (a.verb === 'lift' && a.dest !== undefined)) favour(n, a.verb);
  if (a.verb === 'food') { r.needs.hunger = Math.min(100, r.needs.hunger + 45); toast(s, t('{0} They shared some food.', icon), n.pos, { kind: 'npc', id: n.id }, t('Here, have half.')); }
  if (a.verb === 'water') { r.needs.thirst = 100; toast(s, t('{0} They gave you water.', icon), n.pos, { kind: 'npc', id: n.id }, t('Take my bottle.')); }
  if (a.verb === 'couch' || a.verb === 'lift') s.talk = null;
  if (a.verb === 'couch') {
    // Walk home together: you look like their guest, so hunters pay you less attention.
    const g = grid(s);
    // Their place is 3–5 blocks away: pick a home front in that ring (nearest to 4 blocks).
    const here = cellOf(r.pos), blocks = (p: Pos) => { const c = cellOf(p); return (Math.abs(c.x - here.x) + Math.abs(c.y - here.y)) / 3; };
    const homes = g.spots('H');
    const ring = homes.filter((h) => blocks(h) >= HOME_BLOCKS[0] && blocks(h) <= HOME_BLOCKS[1]);
    const pool = ring.length ? ring : homes.slice().sort((a2, b2) => Math.abs(blocks(a2) - 4) - Math.abs(blocks(b2) - 4)).slice(0, 3);
    if (pool.length) n.home = pick(s, pool);
    s.escort = { npc: n.id, at: g.nearestWalkable(n.home), since: s.t }; s.goal = null;
    goTo(g, n, s.escort.at);
    goTo(g, r, s.escort.at);
    toast(s, t('{0} "Come on, it\'s this way."', icon), n.pos, { kind: 'npc', id: n.id }, t('Come on, it\'s this way.'));
  }
  if (a.verb === 'lift' && a.dest !== undefined) {
    // Their car is parked a block or two away: walk there together, then drive off from it (playtest feedback). You meet
    // at its door: it stands at the curb by their front door (liftCar keeps it there).
    const g0 = grid(s), front = parkedCar(s, r.pos), curb = curbBeside(s.d, front, 'car');
    const door = g0.nearestWalkable(carDoor({ pos: curb.pos, dir: curb.dir, kind: 'car' }, 1, 0.6));
    const car = dist(door, curb.pos) < 4 && g0.path(r.pos, door).length > 0 ? door : front;
    s.escort = { npc: n.id, at: car, since: s.t, lift: a.dest }; s.goal = null;
    const g = grid(s);
    goTo(g, n, car);
    goTo(g, r, car);
    toast(s, t('{0} "Sure. My car\'s just round the corner."', icon), n.pos, { kind: 'npc', id: n.id }, t('My car\'s round the corner.'));
  }
}

/** Count a favour someone did for you (a contact's card shows the running total). */
const favour = (n: Npc, k: keyof Favours) => { n.favours = { ...n.favours, [k]: (n.favours?.[k] ?? 0) + 1 }; };
/** A street spot one or two blocks away where a friend left their car. */
export function parkedCar(s: SimState, from: Pos): Pos {
  const g = grid(s), here = cellOf(from);
  const blocks = (p: Pos) => { const c = cellOf(p); return (Math.abs(c.x - here.x) + Math.abs(c.y - here.y)) / 3; };
  const fronts = g.spots('H').map((h) => g.nearestWalkable(h)).filter((p) => g.walkable({ x: Math.round(p.x), y: Math.round(p.y) }));
  const ring = fronts.filter((p) => blocks(p) >= 1 && blocks(p) <= 2 && g.path(from, p).length > 0);
  if (ring.length) return pick(s, ring);
  const near = fronts.filter((p) => dist(p, from) >= 4).sort((a, b) => dist(a, from) - dist(b, from));
  return near[0] ?? g.nearestWalkable(from);
}

const IDLE_DOING: Partial<Record<SpotKind, string>> = localize({ cafe: 'sitting at a café table', cafeIn: 'sitting in a café', bench: 'sitting on a bench', fountain: 'sitting by a fountain', park: 'relaxing in the park', shop: 'browsing in a shop', library: 'reading in the library', laundry: 'waiting in a laundromat' });
/** Café staff of this job at work within reach of a spot (their post is next to it). */
function staffNear(s: SimState, job: 'barista' | 'server', at: Pos) {
  return s.npcs.find((n) => n.staff?.job === job && within(hour(s.t), CAFE_HOURS) && dist(n.staff.post, at) < 16 && dist(n.pos, n.staff.post) < 10);
}
function startIdle(s: SimState, a: Extract<Action, { kind: 'spot' }>) {
  const r = s.runner, h = hour(s.t);
  if (a.spot === 'library' && !within(h, ROOMS.library.open)) { toast(s, t('📚 The library is closed.')); return; }
  if (a.spot === 'cafeIn' && !within(h, CAFE_HOURS)) { toast(s, t('☕ The café is closed.')); return; }
  if (a.verb === 'browse') {
    // The shopkeeper may know your face from the alerts; otherwise you're just a customer.
    r.oocUntil = Math.min(r.oocUntil, s.t);
    if (s.wanted && rand(s) < LIMIT.browseRecognise * s.wanted) {
      sendNearest(s, r.pos, N_('a shopkeeper who saw the alerts'), 60);
      note(s, 'called', t('A shopkeeper recognised you'));
      burnOutfit(s, t('described by a shopkeeper'));
      toast(s, t('📞 🛒 The shopkeeper squints at you, then at their phone. They called it in!'));
      return;
    }
  }
  r.idle = { verb: a.verb, spot: a.spot, at: { ...a.at }, since: s.t };
  if (a.verb === 'pigeons') { fedFlock(s, a.at); gainXp(s, XP.feed); bump(s, 'feed'); }
  toast(s, {
    sit: { cafe: t('☕ You take a table. Just another customer.'), cafeIn: t('☕ You sit at the counter with the regulars.'), bench: t('🪑 You sit down on the bench and watch the street.'), fountain: t('🪑 You sit on the fountain rim.'), library: t('📖 You find a quiet chair and a book.'), laundry: t('🪑 You wait by the machines like everyone else.') }[a.spot as string] ?? t('🪑 You sit down for a while.'),
    relax: t('🌳 You stretch out on the grass like everyone else.'),
    browse: t('🛒 You browse the shelves like any customer.'),
    pigeons: t('🕊️ Crumbs down. The pigeons gather.'),
    wash: s.runner.look === 'hacker' ? t('🫧 No wash makes a hacker hoodie ordinary.') : t('🫧 A load in, {0} min.', CHILL.wash),
  }[a.verb as 'sit' | 'relax' | 'browse' | 'pigeons' | 'wash']);
}
const OVERHEAR: Partial<Record<SpotKind, string>> = localize({
  cafe: '☕ Two couriers at the next table grumble about dead radios: a 📶 shard signal',
  cafeIn: '☕ The regulars at the counter gossip about phones glitching: a 📶 shard signal',
  laundry: '🧺 Someone on a call complains about static: a 📶 shard signal',
  library: '📖 Two students whisper about a wifi dead zone: a 📶 shard signal',
});
/** Sitting, relaxing or browsing: a little rest, nothing odd after a few minutes; a chase or closing time gets you up. */
function runIdle(s: SimState) {
  const r = s.runner, i = r.idle!;
  if (inChase(s)) { r.idle = null; toast(s, t('🏃 You jump up!')); return; }
  if (s.t - i.since >= IDLE.calm) r.oocUntil = Math.min(r.oocUntil, s.t);
  // Sit long enough among people and you overhear things (once per seat a day).
  const ear = OVERHEAR[i.spot];
  if (!i.heard && ear && s.t - i.since >= RUMOUR.overhearAfter) {
    i.heard = true;
    const k = `overhear@${useKey(s, i.verb, i.at)}`, day = dayOf(s.t);
    if (s.used[k] !== day && s.clues.some((c) => !c.known) && rand(s) < RUMOUR.overhear) {
      s.used[k] = day;
      const c = hearRumour(s)!;
      toast(s, `${ear} ${whereRumour(s, c)}.`);
    }
  }
  const h = hour(s.t);
  if (i.spot === 'library' && !within(h, ROOMS.library.open)) { r.idle = null; toast(s, t('📚 "We\'re closing, sorry."')); return; }
  if (i.spot === 'cafeIn' && !within(h, CAFE_HOURS)) { r.idle = null; const b = staffNear(s, 'barista', i.at); toast(s, t('☕ The barista flips the sign: closed.'), b?.pos, b && { kind: 'npc', id: b.id }, t('We\'re closing, sorry!')); return; }
  runChill(s, i);
  if (!r.idle) return;
  if (i.spot === 'cafe' && s.t - i.since >= IDLE.tableMax) {
    const sv = staffNear(s, 'server', i.at);
    if (sv) { r.idle = null; toast(s, t('☕ The server needs the table back.'), sv.pos, { kind: 'npc', id: sv.id }, t('Sorry, we need this table.')); }
  }
}
/** What a quiet moment gives you besides rest (QA feedback): pigeons that spook, a wash. (Overheard gossip: RUMOUR.) */
function runChill(s: SimState, i: NonNullable<Runner['idle']>) {
  const r = s.runner;
  if (i.verb === 'pigeons') {
    // Anyone striding toward you puts the flock up: a warning before they are on you.
    const seen = (i.scattered ??= []);
    const h = huntersHere(s).find((x) => !seen.includes(x.id) && dist(x.pos, r.pos) <= CHILL.pigeons && x.path.length > 0);
    if (h) { seen.push(h.id); scareFlock(s, i.at); toast(s, t('🕊️ The pigeons burst into the air: someone is coming!'), h.pos, { kind: 'hunter', id: h.id }); }
    for (const id of [...seen]) { const x = s.hunters[id]; if (!x || x.district !== s.d || dist(x.pos, r.pos) > CHILL.pigeons * 1.5) seen.splice(seen.indexOf(id), 1); }
    // A handful of crumbs runs out (owner: feeding never ended): you get up, and the fed flock stays on the ground a few hours.
    if (s.t - i.since >= PIGEONS.feed) {
      fedFlock(s, i.at);
      r.idle = null;
      toast(s, t('🕊️ The crumbs are gone. The pigeons stay to peck.'));
      return;
    }
  }
  if (i.verb === 'wash' && !i.done && s.t - i.since >= CHILL.wash) {
    i.done = true;
    if (r.look === 'hacker') toast(s, t('🫧 Clean, but still a hacker hoodie.'));
    else if (s.knownLook === r.look) { s.knownLook = null; toast(s, t('🫧 Faded, creased, different. No longer a match.')); }
    else toast(s, t('🫧 Fresh laundry.'));
  }
}
/** Walking with a host to their couch or car (owner, Dec 2026: running ahead of the one showing you the way looked off):
 *  you follow `gap` tiles behind them at their pace, and only hurry when you've dropped more than `catchUp` behind. They
 *  stop and wait for you once you're `wait` tiles back. Once they're standing at the place, you walk right up beside them. */
export const FOLLOW = { gap: 2, catchUp: 4, wait: 6 };
/** The host waits for you when you've fallen behind (and you're not just taking a moment to finish something). */
const hostWaits = (s: SimState, n: Npc) => s.escort?.npc === n.id && dist(n.pos, s.runner.pos) > FOLLOW.wait;
function followHost(s: SimState, host: Npc, own: number, dt: number) {
  const r = s.runner, g = grid(s), d = dist(r.pos, host.pos);
  const there = !host.path.length && !!s.escort && dist(host.pos, s.escort.at) <= 2;
  // Where they're headed, a few steps on: you're in front of them when you're past them that way (at the start, when
  // the way leads back past you). Then you let them go by.
  const h = host.path[Math.min(3, host.path.length - 1)], hl = h ? dist(h, host.pos) : 0;
  const inFront = !!h && hl > 0 && ((r.pos.x - host.pos.x) * (h.x - host.pos.x) + (r.pos.y - host.pos.y) * (h.y - host.pos.y)) / hl > 0.5;
  // Right behind them, or in their way: stand (finish a step under way) till they move on.
  if (inFront || d <= (there ? 1.5 : FOLLOW.gap)) { if (r.path.length > 1) r.path = r.path.slice(0, 1); if (r.path.length) walk(s, r, Math.min(own, SPEED.npc), dt); else r.progress = 0; return; }
  // Follow their footsteps: a walk to where they stand, re-planned when they've moved on.
  const end = r.path[r.path.length - 1];
  if (!end || dist(end, host.pos) > 1) goTo(g, r, host.pos);
  walk(s, r, d > FOLLOW.catchUp ? own : Math.min(own, SPEED.npc), dt);
}
function runRunner(s: SimState, dt: number) {
  const r = s.runner, g = rgrid(s);
  if (s.onboard) { runOnboard(s); return; }
  if (r.sleep || r.stun) return;
  if (r.idle && !r.queue.length) { runIdle(s); return; }
  if (r.ride != null) { runRide(s); return; }
  if (s.escort && !r.current) {
    const e = s.escort;
    const cab = s.t - e.since >= ESCORT_MAX;
    if (cab && e.lift !== undefined && e.npc !== null) { s.npcs[e.npc].pos = { ...e.at }; s.npcs[e.npc].path = []; r.pos = { ...e.at }; }
    else if (cab && e.npc !== null) { const host = s.npcs[e.npc]; host.pos = { ...e.at }; host.path = []; r.pos = { ...e.at }; toast(s, t('🚕 "Too far to walk. Let\'s grab a cab."')); }
    if (e.lift !== undefined && dist(r.pos, e.at) <= 1.5) {
      // At the car: get in and go.
      const driver = e.npc !== null ? s.npcs[e.npc] : undefined;
      if (driver) { driver.pos = { ...e.at }; driver.path = []; }
      s.escort = null; r.path = []; r.queue = [];
      if (driver) toast(s, t('🚗 "Hop in."'), driver.pos, { kind: 'npc', id: driver.id }, t('Hop in!'));
      board(s, 'lift', e.lift, (ensureTraffic(s), liftCar(s, e.at)), driver);
      return;
    }
    if (e.lift === undefined && dist(r.pos, e.at) <= 3) {
      // Both go in through their front door; the house is the building next to it.
      const hc = cellOf(e.at), rows = g.rows;
      const house = [[0, -1], [-1, 0], [1, 0], [0, 1]].map(([dx, dy]) => ({ x: hc.x + dx, y: hc.y + dy })).find((c) => rows[c.y]?.[c.x] === '#') ?? hc;
      if (e.npc !== null) { const host = s.npcs[e.npc]; host.path = []; host.pos = { ...e.at }; }
      s.stay = { npc: e.npc, door: { ...e.at }, house, since: s.t };
      s.escort = null;
      r.path = [];
      r.queue = [];
      r.pos = { ...e.at };
      r.sleep = { quality: 'couch', since: s.t };
      toast(s, e.npc === null ? t('🏠 You slip into the safehouse. Safe till morning.') : t('🛋️ You crash on their couch. Safe till morning.'));
      return;
    }
    const own = SPEED.runner * runnerSlow(s) * feet(s);
    if (e.npc === null) { if (!r.path.length) goTo(g, r, e.at); walk(s, r, own, dt); return; }
    followHost(s, s.npcs[e.npc], own, dt);
    return;
  }
  if (r.current) {
    if (r.current.action.kind === 'lift' && !liftHolds(s, r.current.action.hunter)) { r.current = null; r.queue.shift(); return; }
    r.current.left -= dt;
    if (r.current.left <= 0) {
      const a = r.current.action;
      r.current = null;
      r.queue.shift();
      finish(s, a);
    }
    return;
  }
  const a = r.queue[0];
  if (!a) {
    if (r.drive) runDrive(s, dt);
    // Let go mid-step: finish that one small step, then stand.
    else if (r.path.length === 1) walk(s, r, SPEED.runner * runnerSlow(s) * feet(s), dt);
    return;
  }
  // A vehicle that's gone calls the plan off; a car alarm is hacked from across the street.
  if (a.kind === 'spot' && a.veh !== undefined && !carOf(s, a.veh)) { r.queue.shift(); r.path = []; toast(s, t('🚗 It drove off.')); return; }
  const tp = targetPos(s, a);
  const near = a.kind === 'spot' && a.verb === 'alarm' ? CARS.range : a.kind === 'spot' && a.verb === 'hitch' ? CARS.hitch : a.kind === 'spot' && MOVE_VERBS.has(a.verb) ? 1.2 : a.kind === 'spot' && ['park', 'fence', 'cafe', 'shop', 'cafeIn', 'laundry', 'library', 'shelter'].includes(a.spot) ? 1.5 : a.kind === 'lift' ? ELITE.reach : REACH;
  // A walk to where someone stands ends next to them (people are solid).
  const close = a.kind === 'walk' ? eq(r.pos, g.nearestWalkable(tp)) || (dist(r.pos, g.nearestWalkable(tp)) < 1.5 && solidAt(s, g.nearestWalkable(tp), r)) : dist(r.pos, tp) <= near;
  if (!close) {
    const goal = r.path[r.path.length - 1];
    if (!goal || dist(goal, tp) > (a.kind === 'npc' ? REACH : 2)) goTo(g, r, tp);
    // Another roof: leap across on the way (decision 174).
    if (!r.path.length && onRoof(s)) {
      const R = roofs(s), route = leapRoute(R, islandAt(R, r.pos), islandAt(R, tp));
      if (route?.length) { r.queue.unshift({ kind: 'spot', at: route[0].at, land: route[0].land, spot: 'leap', verb: 'leap' }); return; }
    }
    if (!r.path.length) { r.queue.shift(); toast(s, t('Can’t get there.')); return; }
    walk(s, r, SPEED.runner * runnerSlow(s) * feet(s), dt);
    return;
  }
  r.path = [];
  if (a.kind === 'walk') { r.queue.shift(); return; }
  if (a.kind === 'lift' && !liftHolds(s, a.hunter)) { r.queue.shift(); toast(s, t('🪪 No opening. Wait until they are busy, and come from behind.')); return; }
  if (a.kind === 'spot' && (a.verb === 'nap' || a.verb === 'bed')) {
    r.queue.shift();
    const h = hour(s.t);
    if (a.verb === 'bed' && !within(h, ROOMS.shelter.beds)) { toast(s, t('🛏️ Beds open at 20:00.')); return; }
    if (a.verb === 'nap' && a.spot === 'library' && !within(h, ROOMS.library.open)) { toast(s, t('📚 The library is closed.')); return; }
    if (a.verb === 'bed') {
      const k = useKey(s, 'bed', a.at);
      if ((s.used[k] ?? -1) >= s.t) { toast(s, t('🛏️ "Still full, love. Try somewhere else tonight."')); return; }
      if (rand(s) < (h >= 22 || h < 8 ? LIMIT.bedFull.late : LIMIT.bedFull.early)) {
        s.used[k] = s.t + ((8 - h + 24) % 24) * 60; // full till morning
        toast(s, t('🛏️ "Sorry, every bed is taken tonight. Come earlier tomorrow."'));
        return;
      }
    }
    r.sleep = { quality: a.verb === 'bed' ? 'couch' : 'rough', until: a.verb === 'nap' ? s.t + LIMIT.napMax : undefined };
    toast(s, a.verb === 'bed' ? t('🛏️ A bed in the shelter. Out of sight till morning.') : t('💤 You doze off indoors, out of sight.'));
    return;
  }
  if (a.kind === 'spot' && IDLE_VERBS.has(a.verb)) { r.queue.shift(); startIdle(s, a); return; }
  if (a.kind === 'spot' && a.verb === 'sleep') {
    r.sleep = { quality: 'rough' };
    witnessOOC(s, 30, N_('sleeping rough'));
    toast(s, t('💤 You bed down in the open.'));
    return;
  }
  if (a.kind === 'spot' && MOVE_VERBS.has(a.verb) && !startMove(s, a)) { r.queue.shift(); return; }
  const left = (a.kind === 'lift' ? ELITE.hold / (1 + skill(s, 'hands')) : a.kind === 'spot' && a.verb === 'ride' && a.land ? dist(a.at, a.land) / ROOF.cableSpeed / (buffOn(s, 'zipclip') ? JOKER_FX.zipclip.speed : 1) : DURATION[a.verb] / (a.verb === 'jack' ? 1 + skill(s, 'hands') : 1))
    * (a.kind === 'spot' && (a.verb === 'climb' || a.verb === 'descend' || a.verb === 'leap' || a.verb === 'dropIn') ? (buffOn(s, 'gloves') ? JOKER_FX.gloves.k : 1) * (1 - skill(s, 'grip')) : 1);
  r.current = { action: a, left, of: left };
  if (a.kind === 'spot' && a.verb === 'jack') witnessOOC(s, DURATION.jack + 10, N_('jacked into a corp box'));
}

// ---------- roofs (decision 174) ----------
/** Drones over the roofs. Roof time counts double once a hunter knows you're up there (`known`). The first drone can come
 *  after `warn` minutes (you're warned then); by `likely` minutes one has come about 70% of the time (hazard k·x², x the
 *  minutes past the warning). It flies `speed` tiles a minute, sees you on a roof within `sight` tiles, locks on for
 *  `lock` minutes (get off the roof and it loses you), then zaps. Off the roofs it searches `leave` minutes and goes. */
export const DRONE = { warn: 120, likely: 480, known: 2, decay: 2, k: 7.7e-8, speed: 10, sight: 16, lock: 1.5, leave: 15 };
/** Connectors near `p` on your level, plus what the roof you stand on offers, as spot options. */
export function roofOptions(s: SimState, p: Pos, reach: number): SpotOption[] {
  const R = roofs(s), out: SpotOption[] = [];
  if (!onRoof(s)) {
    for (const l of R.ladders) if (dist(l.foot, p) <= reach) out.push({ at: l.foot, land: l.top, spot: 'ladder', verb: 'climb', dest: l.id, label: t('🪜 Climb up') });
    return out;
  }
  const isl = islandAt(R, p);
  for (const l of R.ladders) if (l.island === isl && dist(l.top, p) <= reach) out.push({ at: l.top, land: l.foot, spot: 'ladder', verb: 'descend', dest: l.id, label: t('🪜 Climb down') });
  for (const l of R.leaps) {
    if (l.ia === isl && dist(l.a, p) <= reach) out.push({ at: l.a, land: l.b, spot: 'leap', verb: 'leap', dest: l.id, label: t('🤸 Leap across') });
    if (l.ib === isl && dist(l.b, p) <= reach) out.push({ at: l.b, land: l.a, spot: 'leap', verb: 'leap', dest: l.id, label: t('🤸 Leap across') });
  }
  for (const c of R.cables) if (c.island === isl && dist(c.from, p) <= reach) out.push({ at: c.from, land: c.to, spot: 'cable', verb: 'ride', dest: c.id, label: c.toIsland < 0 ? t('🧗 Cable down to the street') : t('🧗 Ride the cable') });
  for (const h of R.hatches) if (h.island === isl && dist(h.at, p) <= reach) out.push({ at: h.at, land: h.land, spot: h.kind, verb: 'dropIn', dest: h.id, label: h.kind === 'skylight' ? t('🪟 Drop through the skylight') : t('🚪 Take the hatch down') });
  for (const x of R.spots) if (x.island === isl && dist(x.at, p) <= reach) out.push(x.kind === 'barrel' ? { at: x.at, spot: 'barrel', verb: 'rain', label: t('🛢️ Drink rainwater') } : { at: x.at, spot: 'garden', verb: 'forage', label: t('🥬 Pick vegetables') });
  out.push({ at: { ...s.runner.pos }, spot: 'roof', verb: 'sleep', label: t('💤 Sleep up here') });
  for (const o of out) { const w = spotWait(s, o.verb, o.at); if (w.wait > 0) { o.wait = w.wait; o.why = w.why; } }
  return out;
}
/** Pushing `u` into a ladder, a ladder's top, a gap you can leap or a cable's anchor close by: take it. Of several, the
 *  one most in line with the push; a gap wins a near tie (a ladder down the same wall is still a tap away). */
function runInto(s: SimState, u: Pos): SpotOption | null {
  const r = s.runner;
  let best: SpotOption | null = null, bk = 0.6;
  for (const o of roofOptions(s, r.pos, 2.5)) {
    if (!o.land || !MOVE_VERBS.has(o.verb) || o.verb === 'dropIn' || o.wait) continue;
    const dx = o.land.x - o.at.x, dy = o.land.y - o.at.y, m = Math.hypot(dx, dy) || 1;
    const k = (dx * u.x + dy * u.y) / m + (o.verb === 'leap' ? 0.15 : 0);
    if (k >= bk) { best = o; bk = k; }
  }
  return best;
}
/** How close to a gap's middle a tap or click still means "leap it": its own cell, give or take. */
export const LEAP_TAP = 0.75 * SCALE;
/** The leap a tap at `p` points at, as an action to queue (owner, Dec 2026: leaping onto a roof happens on a click, like a
 *  fence hop; no menu). A tap in the gap between your roof and the next one; null off the roofs or when no gap is near. */
export function leapAt(s: SimState, p: Pos): SpotOption | null {
  if (!onRoof(s)) return null;
  const R = roofs(s), isl = islandAt(R, s.runner.pos);
  let best: SpotOption | null = null, bd = LEAP_TAP;
  for (const l of R.leaps) {
    const mid = { x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2 }, d = dist(mid, p);
    if (d > bd) continue;
    if (l.ia === isl) { best = { at: l.a, land: l.b, spot: 'leap', verb: 'leap', dest: l.id, label: t('🤸 Leap across') }; bd = d; }
    else if (l.ib === isl) { best = { at: l.b, land: l.a, spot: 'leap', verb: 'leap', dest: l.id, label: t('🤸 Leap across') }; bd = d; }
  }
  return best;
}
/** Starting a move between levels: a leap needs breath (no failed jumps: winded, the edge just stops you); a climb is odd
 *  for anyone watching. False to drop it. */
function startMove(s: SimState, a: Extract<Action, { kind: 'spot' }>): boolean {
  const r = s.runner;
  if (a.verb === 'leap') {
    if (r.winded || (r.breath ?? breathMax(s)) < ROOF.leapBreath) { toast(s, t('😮‍💨 Too winded to jump.')); return false; }
    r.breath = (r.breath ?? breathMax(s)) - ROOF.leapBreath;
  }
  if (a.verb === 'climb') witnessOOC(s, 20, N_('climbing a building'));
  if (a.verb === 'ride') witnessOOC(s, 20, N_('riding a cable'));
  return true;
}
/** Where you are along a climb, leap, cable ride or drop: start, landing, 0..1 progress and the storeys at both ends. */
export function traversal(s: SimState): { from: Pos; to: Pos; k: number; verb: SpotVerb; fromZ: number; toZ: number } | null {
  const c = s.runner.current, a = c?.action;
  if (!c || !a || a.kind !== 'spot' || !MOVE_VERBS.has(a.verb) || !a.land) return null;
  const R = roofs(s), up = (p: Pos) => R.h[Math.floor(p.y / SCALE) * R.CW + Math.floor(p.x / SCALE)] ?? 0;
  const fromZ = a.verb === 'climb' ? 0 : up(a.at), toZ = a.verb === 'descend' || a.verb === 'dropIn' ? 0 : a.verb === 'ride' ? (R.cables[a.dest ?? -1]?.toH ?? 0) : up(a.land);
  return { from: a.at, to: a.land, k: Math.min(1, Math.max(0, 1 - c.left / (c.of || 1))), verb: a.verb, fromZ, toZ };
}
/** Hunters who heard or saw a roof move come to look (they climb if it's up there). */
function heardOnRoof(s: SimState, at: Pos, z: 0 | 1, range: number, lead: string) {
  for (const h of huntersHere(s)) {
    if (h.mode === 'chase' || dist(h.pos, at) > range) continue;
    h.mode = 'investigate'; h.target = { ...at }; h.tz = z; h.repathAt = 0; h.giveUpAt = s.t + 30; h.lead = lead;
    if (z) markRoofKnown(s);
  }
}
function finishRoof(s: SimState, a: Extract<Action, { kind: 'spot' }>) {
  const r = s.runner, R = roofs(s);
  r.path = [];
  if (a.verb === 'climb' && a.land) { r.pos = { ...a.land }; r.z = 1; gainXp(s, XP.vault, r.pos); toast(s, t('🪜 Up on the roofs.')); }
  if (a.verb === 'descend' && a.land) { r.pos = grid(s).nearestWalkable(a.land); r.z = 0; }
  if (a.verb === 'dropIn' && a.land) {
    r.pos = grid(s).nearestWalkable(a.land); r.z = 0;
    witnessOOC(s, 30, a.spot === 'skylight' ? N_('dropping through a skylight') : N_('coming out of a roof hatch'));
  }
  if (a.verb === 'leap' && a.land) {
    r.pos = { ...a.land };
    if (s.rpg) s.rpg.stats.vaults++;
    gainXp(s, XP.vault, r.pos);
    heardOnRoof(s, r.pos, 1, ROOF.leapNoise, N_('a thud on a roof'));
  }
  if (a.verb === 'ride' && a.land) {
    const c = R.cables[a.dest ?? -1];
    r.pos = c && c.toIsland < 0 ? grid(s).nearestWalkable(a.land) : { ...a.land };
    r.z = c && c.toIsland < 0 ? 0 : 1;
    gainXp(s, XP.vault * 2, r.pos);
    // Sparks and a zing: anyone who saw the line sees where you land.
    const seenBy = huntersHere(s).some((h) => h.mode !== 'chase' && dist(h.pos, a.land!) <= VIEW && (hz(h) || grid(s).lineOfSight(h.pos, grid(s).nearestWalkable(a.land!))));
    if (seenBy) heardOnRoof(s, r.pos, r.z ?? 0, VIEW, N_('sparks on a cable'));
  }
  if (a.verb === 'rain') {
    if (rand(s) < 0.35) { r.needs.thirst = Math.min(100, r.needs.thirst + 60); toast(s, t('🛢️ Stale rainwater. It does the job.')); }
    else toast(s, t('🛢️ Bone dry. It hasn\'t rained in a while.'));
  }
  if (a.verb === 'forage') { r.needs.hunger = Math.min(100, r.needs.hunger + 45); toast(s, t('🥬 Somebody\'s rooftop veggies. Sorry, somebody.')); }
}
/** A hunter saw you up there: the roof clock runs double until you've cooled off. */
function markRoofKnown(s: SimState) {
  const st = s.roof ?? (s.roof = { time: 0, known: false, warned: false });
  st.known = true;
}
/** Climber nemesis, or the elite with the keycard from day 3: they leap roof gaps too (decision 174). */
export const climber = (s: SimState, h: Hunter) => !!h.nemesis?.traits.includes('climber') || (!!h.card && dayOf(s.t) >= 3) || (rankOf(h) === ELITE_RANK && corpHas(s, 'climber', h));
/** Head for `to` on level `tz`: up a ladder that reaches it, down one when it's on the street, across a leap if they
 *  can, or along the street below when no ladder reaches that roof. */
function hunterGo(s: SimState, h: Hunter, to: Pos, tz: 0 | 1) {
  const R = roofs(s), z = hz(h), ti = islandAt(R, to);
  if (tz && ti < 0) tz = 0;
  h.via = null;
  if (!z && !tz) { goTo(grid(s), h, to); return; }
  if (z && tz) {
    const hi = islandAt(R, h.pos);
    if (hi === ti) { goTo(R.grid, h, to); return; }
    const route = climber(s, h) ? leapRoute(R, hi, ti) : null;
    if (route?.length) { h.via = { at: route[0].at, land: route[0].land, z: 1, leap: true }; goTo(R.grid, h, route[0].at); return; }
  }
  if (!z && tz) {
    let best: (typeof R.ladders)[number] | null = null, bd = Infinity;
    for (const l of R.ladders) {
      if (l.island !== ti && !(climber(s, h) && leapRoute(R, l.island, ti))) continue;
      const d = dist(h.pos, l.foot) + dist(l.top, to);
      if (d < bd) { bd = d; best = l; }
    }
    if (best) { h.via = { at: best.foot, land: best.top, z: 1 }; goTo(grid(s), h, best.foot); return; }
    // No ladder reaches it: shadow you from the street below.
    goTo(grid(s), h, to);
    return;
  }
  // On a roof, and what they want is down on the street (or a roof they can't reach from here): down the nearest ladder.
  const l = nearestLadder(R, h.pos, islandAt(R, h.pos), 'top');
  if (l) { h.via = { at: l.top, land: l.foot, z: 0 }; goTo(R.grid, h, l.top); return; }
  h.z = 0; h.pos = grid(s).nearestWalkable(h.pos); goTo(grid(s), h, to);
}
/** Roof heat for the HUD: 0 fresh, 1 at the warning (2h up), 4 where a drone gets likely (8h; 4h once they know). */
export const roofHeat = (s: SimState) => { const st = s.roof; return st ? (st.time * (st.known ? DRONE.known : 1)) / DRONE.warn : 0; };
/** Roof heat: the longer you're up there the likelier a drone, sooner once the hunters know. */
function runRoofHeat(s: SimState, dt: number) {
  const up = onRoof(s) && !s.travel;
  const st = s.roof ?? (s.roof = { time: 0, known: false, warned: false });
  if (up && !buffOn(s, 'dronejam')) st.time += dt * (1 - skill(s, 'thermal'));
  else { st.time = Math.max(0, st.time - dt * DRONE.decay); if (st.time === 0) { st.known = false; st.warned = false; } }
  const rate = st.known ? DRONE.known : 1, eff = st.time * rate;
  if (up && !st.warned && eff >= DRONE.warn) { st.warned = true; toast(s, t('🛸 Too long up here. Drones will come looking.')); note(s, 'tracked', t('Too long on the roofs: drones on the way')); }
  if (!s.drone && up && eff > DRONE.warn && !blackout(s)) {
    const x = eff - DRONE.warn;
    if (rand(s) < DRONE.k * x * x * rate * dt) launchDrone(s);
  }
  if (s.drone) runDrone(s, dt);
}
/** A point on the district's edge nearest `p`. */
const edgeNear = (s: SimState, p: Pos): Pos => {
  const g = grid(s), c = [{ x: 0, y: p.y }, { x: g.W - 1, y: p.y }, { x: p.x, y: 0 }, { x: p.x, y: g.H - 1 }];
  return c.reduce((a, b) => (dist(b, p) < dist(a, p) ? b : a));
};
function launchDrone(s: SimState) {
  const r = s.runner, off = s.roof?.known ? 6 : 18;
  s.drone = { pos: edgeNear(s, r.pos), phase: 'hunt', until: s.t + 90, t0: s.t, aim: { x: r.pos.x + (rand(s) - 0.5) * 2 * off, y: r.pos.y + (rand(s) - 0.5) * 2 * off } };
  toast(s, t('🛸 A drone is up. Get off the roofs!'));
  note(s, 'tracked', t('A drone came for you on the roofs'));
}
function runDrone(s: SimState, dt: number) {
  const dr = s.drone!, r = s.runner;
  const fly = (to: Pos, k = 1) => { const dx = to.x - dr.pos.x, dy = to.y - dr.pos.y, m = Math.hypot(dx, dy), v = DRONE.speed * k * dt; if (m <= v) dr.pos = { ...to }; else dr.pos = { x: dr.pos.x + (dx / m) * v, y: dr.pos.y + (dy / m) * v }; return m <= v; };
  if (dr.phase === 'leave') { if (fly(edgeNear(s, dr.pos), 1.5) || s.t > dr.until) s.drone = null; return; }
  if (blackout(s)) { dr.phase = 'leave'; dr.until = s.t + 30; toast(s, t('🛸 The drone loses its signal in the blackout.')); return; }
  const up = onRoof(s) && !runnerHidden(s);
  if (dr.phase === 'hunt') {
    if (up && dist(dr.pos, r.pos) <= DRONE.sight) { dr.phase = 'lock'; dr.until = s.t + DRONE.lock; toast(s, t('🛸 The drone has you! Get down!'), r.pos); markRoofKnown(s); return; }
    if (fly(dr.aim)) {
      // Searching: each pass aims a little closer to where you are, while you're up there.
      const off = up ? 10 : 30;
      dr.aim = { x: r.pos.x + (rand(s) - 0.5) * 2 * off, y: r.pos.y + (rand(s) - 0.5) * 2 * off };
    }
    if (!up && s.t > dr.t0 + DRONE.leave && (s.roof?.time ?? 0) < DRONE.warn) { dr.phase = 'leave'; dr.until = s.t + 30; }
    return;
  }
  // Locked on: it hangs over you until the zap; get off the roof first and it loses you.
  fly(r.pos, 1.4);
  if (!up) { dr.phase = 'hunt'; dr.t0 = s.t; dr.until = s.t + DRONE.leave; toast(s, t('🛸 Lost you. The drone circles.')); return; }
  if (s.t >= dr.until) zap(s);
}
/** The drone zaps you: you drop, stunned, and the nearest hunter climbs up and cuffs you (the scripted end). */
function zap(s: SimState) {
  const r = s.runner, R = roofs(s), dr = s.drone!;
  r.stun = true; r.queue = []; r.path = []; r.current = null; r.sleep = null; r.drive = null;
  dr.phase = 'leave'; dr.until = s.t + 60;
  toast(s, t('⚡ Zapped! You can\'t move.'), r.pos);
  note(s, 'spotted', t('Zapped by a drone on the roof'), { why: [t('stayed on the roofs too long')], doing: t('up on a roof') });
  s.chase = { since: s.t, near: 99, why: [t('stayed on the roofs too long')], doing: t('up on a roof') };
  const h = huntersHere(s).sort((a, b) => dist(a.pos, r.pos) - dist(b.pos, r.pos))[0] ?? s.hunters.find((x) => x.district !== s.d);
  if (!h) return;
  h.district = s.d;
  const isl = islandAt(R, r.pos), l = nearestLadder(R, r.pos, isl, 'top');
  let up: Pos | null = l?.top ?? null, from: Pos | null = l?.foot ?? null;
  if (!up) {
    // No ladder on this roof: they come up the wall right by you.
    let bd = Infinity;
    for (let y = Math.round(r.pos.y) - 16; y <= Math.round(r.pos.y) + 16; y++) for (let x = Math.round(r.pos.x) - 16; x <= Math.round(r.pos.x) + 16; x++) {
      const k = R.foot[y * grid(s).W + x];
      if (k === undefined || k < 0 || islandAt(R, { x, y }) !== isl) continue;
      const d = dist({ x, y }, r.pos);
      if (d < bd) { bd = d; up = { x, y }; from = grid(s).fromKey(k); }
    }
  }
  h.pos = { ...(from ?? grid(s).nearestWalkable(r.pos)) }; h.z = 0; h.path = []; h.via = null;
  h.climb = { from: { ...h.pos }, to: { ...(up ?? r.pos) }, z: 1, t0: s.t, until: s.t + ROOF.hunterClimb };
  h.mode = 'chase'; h.target = { ...r.pos }; h.tz = 1; h.chaseStart = s.t - GRAB_AFTER - 1; h.chaseUntil = s.t + 999; h.giveUpAt = s.t + 999;
  h.lead = N_('a drone');
  toast(s, '', h.pos, { kind: 'hunter', id: h.id }, t('📻 Target down on the roof. Going up.'));
}

// ---------- needs ----------
/** How long you last with a need at zero before you collapse (game minutes): the 🩸 stem-cell drip stretches it. */
export const lethalFor = (s: SimState, k: Need) => LETHAL[k] * (1 + skill(s, 'grit'));
function runNeeds(s: SimState, dt: number) {
  const r = s.runner;
  // Asleep you burn less; on a host's couch they keep you fed and watered.
  const fed = s.t < s.fedUntil;
  const slow = fed || (r.sleep?.quality === 'couch' && r.sleep.since !== undefined) ? 0 : r.sleep ? 0.5 : r.idle ? IDLE.drain : 1;
  const camel = 1 - skill(s, 'camel');
  r.needs.thirst -= (100 / DRAIN.thirst) * dt * slow * camel;
  r.needs.hunger -= (100 / DRAIN.hunger) * dt * slow * camel;
  if (implant(s, 'synthgut')) for (const k of ['thirst', 'hunger'] as const) r.needs[k] = Math.max(r.needs[k], IMPLANT_FX.synthgut.floor);
  const regen = (s.t < (s.offGridUntil ?? 0) ? 2 : 1) * (1 + skill(s, 'nap'));
  if (r.idle) r.needs.energy = Math.min(100, r.needs.energy + (IDLE.gain * regen + 100 / DRAIN.energy * 60) * (dt / 60));
  if (r.sleep) {
    r.needs.energy = Math.min(100, r.needs.energy + (r.sleep.quality === 'couch' ? SLEEP_GAIN.couch * (1 + skill(s, 'nap')) : SLEEP_GAIN.rough * regen) * (dt / 60));
    // A couch night lasts till morning; elsewhere you get up once rested.
    const sinceH = r.sleep.since !== undefined ? hour(r.sleep.since) : 12;
    if (r.sleep.until !== undefined && s.t >= r.sleep.until) wake(s, t('👋 Staff wake you: "No sleeping here, sorry."'));
    else if (r.sleep.quality === 'couch' && r.sleep.since !== undefined) {
      // Indoors you always stay long enough for the full reset (playtest bug: a daytime safehouse woke you
      // as soon as energy was full, before the reset counted). Turned in at night: up at 07:00 once it has been long enough.
      const long = s.t - r.sleep.since >= COUCH_NIGHT * 60, h = hour(s.t), night = sinceH >= 19 || sinceH < COUCH_WAKE;
      if (long && (!night || (h >= COUCH_WAKE && h < 19))) wake(s, t('☀️ Morning.'));
    }
    else if (r.needs.energy >= 99) wake(s, t('☀️ You woke up rested.'));
  } else if (!fed && !buffOn(s, 'pills')) r.needs.energy -= (100 / DRAIN.energy) * dt;
  for (const k of Object.keys(r.needs) as Need[]) {
    if (r.needs[k] > 0) { r.emptySince[k] = null; continue; }
    r.needs[k] = 0;
    if (r.emptySince[k] === null) {
      r.emptySince[k] = s.t;
      note(s, 'empty', t('Out of {0}', ({ thirst: t('water'), hunger: t('food'), energy: t('sleep') })[k]));
      toast(s, { thirst: t('⚠️ Parched! You\'re slower. {0}h until you collapse.', LETHAL.thirst / 60), hunger: t('⚠️ Starving! You\'re slower. {0}h until you collapse.', LETHAL.hunger / 60), energy: t('⚠️ Exhausted! You\'re slower. {0}h until you collapse.', LETHAL.energy / 60) }[k]);
    } else if (s.t - r.emptySince[k]! >= lethalFor(s, k)) {
      s.result = { kind: 'collapsed', text: { thirst: t('You collapsed from thirst.'), hunger: t('You collapsed from hunger.'), energy: t('You collapsed from exhaustion.') }[k] };
      note(s, 'end', t('Collapsed'), { scene: catchScene(s), why: [t('{0} empty for {1}h', ({ thirst: t('thirst'), hunger: t('hunger'), energy: t('sleep') })[k], Math.round(lethalFor(s, k) / 6) / 10)] });
    }
  }
}

// ---------- NPCs ----------
/** Nobody calls the corp on you: 🎫 presspass.exe, or the 👑 street-king aura. */
const unreported = (s: SimState) => buffOn(s, 'badge') || implant(s, 'kingpin');
function runNpcs(s: SimState, dt: number) {
  const g = grid(s);
  // The conversation ends if you walk off, or go quiet for too long.
  if (s.talk) {
    const n = s.npcs[s.talk.npc], r = s.runner;
    const busyWithThem = r.queue[0]?.kind === 'npc' && r.queue[0].npc === n.id;
    if (dist(n.pos, r.pos) > TALK_RANGE && !busyWithThem) endTalk(s, t('👋 You walked off. The conversation is over.'));
    else if (s.t - s.talk.last > TALK_IDLE && !busyWithThem) endTalk(s, t('👋 They had to get going.'), t('Well, I\'d better go.'));
  }
  for (const n of s.npcs) {
    const cur = s.runner.current?.action;
    if (s.talk?.npc === n.id || (cur?.kind === 'npc' && cur.npc === n.id)) { n.path = []; n.idleUntil = s.t + 5; continue; }
    if (s.stay?.npc === n.id) continue; // inside with you for the night
    if (s.onboard?.driver === n.id) continue; // driving you (runOnboard moves them)
    if (s.callWarn?.npc === n.id) { n.path = []; continue; } // stops and stares, phone in hand
    if (gawking(s, n)) { n.path = []; continue; } // staring at the car alarm you set off
    // Walking you to their place or car, or waiting there for you (a goal on your GPS).
    const e = s.escort?.npc === n.id ? s.escort : s.goal?.npc === n.id ? s.goal : null;
    if (e) { if (!n.path.length && dist(n.pos, e.at) > 2) goTo(g, n, e.at); if (!hostWaits(s, n)) walk(s, n, SPEED.npc, dt); continue; }
    // Night: straight to the front door, then inside till morning (no crowd dozing on the street).
    if (npcInBed(s, n)) { n.path = []; continue; }
    if (bedtime(s.t)) { if (!n.path.length) goTo(g, n, doorOf(n)); walk(s, n, SPEED.npc, dt); continue; }
    const goal = scheduleTarget(n, s.t);
    const there = dist(n.pos, goal) < 6;
    if (!n.path.length && (!there || s.t >= n.idleUntil)) {
      goTo(g, n, there ? inCell(s, g, goal) : goal);
      n.idleUntil = s.t + 15 + rand(s) * 30;
    }
    walk(s, n, SPEED.npc, dt);
    if (n.memory && s.t - n.memory.t > MEMORY) n.memory = null;
    const r = s.runner;
    // Suspicious people who spot you while you're wanted recognise you from the alerts.
    if (s.wanted >= 1 && !unreported(s) && (n.suspiciousUntil > s.t || n.informant) && !n.loyal && n.hostileUntil <= s.t && !runnerHidden(s) && dist(n.pos, r.pos) < 20 && eyesOn(s, n.pos)) {
      n.hostileUntil = s.t + 60;
      react(s, REACT.wanted, n);
    }
    // Hostile people call the corp when they see you (decision 39), and so does anyone wary who catches you
    // doing something odd (decision 103). They warn you first: get out of sight in time and they don't dial.
    const m = mood(s, n);
    const odd = s.t < r.oocUntil && !!r.oocWhat;
    if ((m === 'hostile' || (odd && m === 'suspicious')) && !unreported(s) && !s.callWarn && !runnerHidden(s) && s.t - n.calledAt > 180
      // Only from where the call could go through: from further off (up to 25 tiles, as it was) the warning was taken back the
      // very next tick, and a fast ride past them (decision 188) flashed it every tick.
      && s.t - (s.lastCall[s.d] ?? -1e9) >= CALL.cooldown && dist(n.pos, r.pos) < CALL.escape && eyesOn(s, n.pos)) {
      s.callWarn = { npc: n.id, d: s.d, until: s.t + CALL.warn };
      n.memory = { at: { ...r.pos }, t: s.t }; // they saw you: a hunter can ask them later (decision 35)
      n.path = []; n.idleUntil = s.t + CALL.warn;
      toast(s, t('📞 They\'re reaching for their phone. Get out of sight!'), n.pos, { kind: 'npc', id: n.id }, t('🤨 Hey! What are you doing?'));
    }
  }
  runCallWarn(s);
}
/** Locals calling the corp (decision 103): a warning first, then the call unless you broke line of sight or got away. */
export const CALL = {
  /** Game minutes between the warning and the call: 2.5 s at 1× (MIN_PER_SEC game minutes a second), shorter at higher speeds in real time. */
  warn: 2.5 * MIN_PER_SEC,
  /** Get this far away (tiles) or out of their line of sight to stop the call. */
  escape: 13,
  /** One call per district per real minute at 1×. */
  cooldown: 60 * MIN_PER_SEC,
};
function runCallWarn(s: SimState) {
  const w = s.callWarn;
  if (!w) return;
  const n = s.npcs[w.npc], r = s.runner;
  if (w.d !== s.d || !n || s.travel) { s.callWarn = null; return; }
  const g = grid(s);
  if (runnerHidden(s) || dist(n.pos, r.pos) > CALL.escape || !eyesOn(s, n.pos)) {
    s.callWarn = null;
    toast(s, t('😮‍💨 Out of their sight. They shrug and put the phone away.'), n.pos, { kind: 'npc', id: n.id }, t('Hm. Weirdo.'));
    return;
  }
  if (s.t < w.until) return;
  s.callWarn = null;
  n.calledAt = s.t;
  s.lastCall[s.d] = s.t;
  const h = nearestHunter(s, r.pos);
  if (h && h.mode !== 'chase') { h.mode = 'investigate'; h.target = { ...r.pos }; h.repathAt = 0; h.giveUpAt = s.t + 60; h.lead = N_('a local who called you in'); }
  note(s, 'called', t('A local called the corp on you'));
  burnOutfit(s, t('described by a local'));
  toast(s, t('📞 😠 They called the corp on you!'), n.pos, { kind: 'npc', id: n.id }, t('Hello, security?!'));
}
const nearestHunter = (s: SimState, p: Pos) => huntersHere(s).sort((a, b) => dist(a.pos, p) - dist(b.pos, p))[0];

// ---------- night: light, flashlights, sweeps (decisions 99–102) ----------
// The light itself lives in night.ts; the sim only ticks the flashlights.
export { nightK, NIGHT, isLampCell, lampAt, districtLight, faceOf, torchOn, inBeam, ambientLight, lightAt, lightLevel, LIGHT_LABEL, lightRange } from './night';
export type { LightSource, LightLevel } from './night';
/** Which night it is (the one that starts at 19:00 on day n has index n-1). */
const nightIndex = (tm: number) => Math.floor((tm - 19 * 60) / DAY);

/** Hand out tonight's flashlights, then keep each hunter's beam and facing up to date. */
function runNight(s: SimState, h: Hunter, sees: boolean, oldPos: Pos, dt: number) {
  const k = nightK(s.t);
  if (k > 0) {
    const ni = nightIndex(s.t);
    if (s.torchNight !== ni) { s.torchNight = ni; for (const x of s.hunters) { x.torch = rand(s) < NIGHT.torchShare; x.torchUntil = 0; x.checked = undefined; } }
  }
  // Facing turns smoothly (playtest feedback: beams spasmed). Hunters move tile by tile, so the last step's direction
  // flipped between the step and the target on every tick; now they look along the path a few tiles ahead, ease toward it
  // and turn at most NIGHT.turn.max radians per game minute. A quick look at a hiding spot holds the gaze briefly.
  let want: number | undefined;
  const ahead = h.path[Math.min(NIGHT.turn.ahead, h.path.length - 1)];
  if (h.peek && s.t < h.peek.until) want = h.peek.a;
  else if (ahead && dist(ahead, h.pos) > 0.5) want = Math.atan2(ahead.y - h.pos.y, ahead.x - h.pos.x);
  else if (h.pos.x !== oldPos.x || h.pos.y !== oldPos.y) want = Math.atan2(h.pos.y - oldPos.y, h.pos.x - oldPos.x);
  else if (h.mode !== 'patrol' && h.target && dist(h.target, h.pos) > 2) want = Math.atan2(h.target.y - h.pos.y, h.target.x - h.pos.x);
  if (want !== undefined) {
    if (h.heading === undefined) h.heading = want;
    else {
      const d = Math.atan2(Math.sin(want - h.heading), Math.cos(want - h.heading)), max = NIGHT.turn.max * dt;
      h.heading += Math.max(-max, Math.min(max, d * (1 - Math.exp(-dt / NIGHT.turn.ease))));
    }
  }
  // The look-around widens and narrows gradually too (it jumped when a patrol reached a corner).
  const amp = sweepWant(h);
  h.sweepAmp = h.sweepAmp === undefined ? amp : h.sweepAmp + (amp - h.sweepAmp) * (1 - Math.exp(-dt / NIGHT.turn.sweepEase));
  if (!h.torch || k <= 0.15) return;
  const on = (min: number) => { h.torchUntil = Math.max(h.torchUntil ?? 0, s.t + min); };
  // (a) Lost you in a chase, or searching where you were last seen.
  if (h.mode === 'chase' && !sees) on(NIGHT.torchOn.lost);
  // (c) Sweeping a ping circle or any search area once they get there.
  if (h.mode === 'investigate' && h.target && dist(h.pos, h.target) < 16) on(h.lead === 'a ping' ? NIGHT.torchOn.search * 2 : NIGHT.torchOn.search);
  // (b) Now and then, a quick look into a dumpster, a bench or the park as they pass.
  const g = grid(s), c = cellOf(h.pos);
  for (let y = c.y - 1; y <= c.y + 1; y++)
    for (let x = c.x - 1; x <= c.x + 1; x++) {
      const tm = g.rows[y]?.[x];
      if (tm !== 'b' && tm !== 'B' && tm !== 'P') continue;
      const key = y * g.CW + x;
      if (h.checked === key) continue;
      const spot = centre({ x, y });
      if (dist(spot, h.pos) > NIGHT.checkNear) continue;
      h.checked = key;
      if (rand(s) < NIGHT.checkChance) { on(NIGHT.torchOn.check); h.peek = { a: Math.atan2(spot.y - h.pos.y, spot.x - h.pos.x), until: s.t + NIGHT.turn.peek }; }
    }
}

// ---------- hunters ----------
const dark = (s: SimState) => (s.t < s.blackoutUntil ? BLACKOUT_SIGHT : 1);
/** A thick smoke cloud in this district stands between a and b (decision 175). */
export const smokedOut = (s: SimState, a: Pos, b: Pos) => smokeBlocks(s.smoke, s.d, a, b, s.t);
export const BLACKOUT_SIGHT = 0.35;
/** The hunters know what you're wearing: they've seen it, or heard it described. Hacker clothes are on every hunter's screen. */
export const outfitKnown = (s: SimState) => s.runner.look === 'hacker' || (s.knownLook === s.runner.look && !buffOn(s, 'jacket') && !implant(s, 'chameleon'));
/** A hunter got a look at you, or a local described you: your outfit goes out to every hunter. */
function burnOutfit(s: SimState, how: string) {
  if (outfitKnown(s) || ((buffOn(s, 'jacket') || implant(s, 'chameleon')) && s.runner.look !== 'hacker')) return;
  s.knownLook = s.runner.look;
  note(s, 'called', t('Your outfit was {0}', how));
  toast(s, t('👁 They know what you\'re wearing now. Change clothes to lose them.'));
}
/** New clothes: whatever the hunters had on you is useless now. */
function newLook(s: SimState, look: Look) {
  const was = s.knownLook && s.knownLook === s.runner.look;
  if (look !== s.runner.look) { gainXp(s, XP.look); bump(s, 'look'); }
  s.runner.look = look;
  if (was && s.knownLook !== look) { s.knownLook = null; toast(s, t('🧥 New clothes. They\'re looking for someone else now.')); }
}
/** Crowd cover (playtest feedback): by day, locals in your outfit within `near` tiles shrink how far hunters notice you:
 *  ×0.75 with 2 or more, ×0.5 with 4 or more. */
export const CROWD = { near: 4, tiers: [[4, 0.5], [2, 0.75]] as [number, number][] };
/** The locals crowd cover counts: by day, off the road, those in your outfit within `near` tiles and out of bed. One selector for the
 *  cover itself and for the outline the world draws round them (#63), so the two can never disagree. */
export function crowdLocals(s: SimState): Npc[] {
  if (nightK(s.t) >= 0.5 || s.travel) return [];
  const r = s.runner;
  return s.npcs.filter((x) => x && x.role === r.look && !npcInBed(s, x) && dist(x.pos, r.pos) <= CROWD.near + skill(s, 'crowd'));
}
export const crowdTier = (n: number): number => CROWD.tiers.find(([k]) => n >= k)?.[1] ?? 1;
export function crowdCover(s: SimState): number {
  return crowdTier(crowdLocals(s).length);
}
/** Who gets the faint outline: exactly the counted locals, and only while the cover is actually on (it is below 1). */
export function crowdOutlined(s: SimState): Npc[] {
  const l = crowdLocals(s);
  return crowdTier(l.length) < 1 ? l : [];
}
/** 🫣 Optic camo: disguised, out of a chase and still for a moment, nobody can pick you out. */
export const camoOn = (s: SimState) => implant(s, 'camo') && !inChase(s) && s.stillSince !== undefined && s.t - s.stillSince >= IMPLANT_FX.camo.still;
export const noticeRange = (s: SimState) => dark(s) * crowdCover(s) * (s.escort && s.escort.npc !== null ? ESCORT_NOTICE : 1) *
  (outOfCharacter(s) ? VIEW : DISGUISED_RANGE * (outfitKnown(s) ? OUTFIT.known : 1) * (1 + DAILY_SHARPEN * (dayOf(s.t) - 1)) * (1 + EMPTY_NOTICE * emptyCount(s)) * (1 - skill(s, 'face')) * (buffOn(s, 'mask') ? JOKER_FX.mask.notice : 1) * (hasSet(s, 'ghost', 4) ? 0.9 : 1) * (sprinting(s) ? SPRINT.notice : 1) * (implant(s, 'phantom') ? 1 - IMPLANT_FX.phantom.notice : 1) * (camoOn(s) ? 0 : 1)) * (1 + WANTED_BOOST.sight * s.wanted)
  * (implant(s, 'shadow') ? 1 - IMPLANT_FX.shadow.notice * nightK(s.t) : 1);

/** Shortly after a ping, are you the only person this hunter can see inside the pinged area? */
/** The last ping's area, widened by how far a hacker could have walked since (decision 176). */
export const pingReach = (s: SimState) => { const p = s.ping.last; return p ? p.r + Math.min(TAIL.grow, SPEED.runner * Math.max(0, s.t - p.t)) : 0; };
/** Something a hunter tailing you takes as proof (decision 174): sprinting, your hacker look, or anything out of character. */
export const actsOdd = (s: SimState) => sprinting(s) || outOfCharacter(s);
/** A tailing hunter lets you go: back to sweeping the widened ping area for a while. */
function dropTail(s: SimState, h: Hunter, say: string) {
  const p = s.ping.last, g = grid(s);
  h.tail = undefined; h.tailedPing = p?.t;
  h.suspicion = Math.min(h.suspicion, 30);
  const R = pingReach(s), a = rand(s) * Math.PI * 2, k = rand(s) * R;
  h.target = p && p.d === s.d ? g.nearestWalkable({ x: p.at.x + Math.cos(a) * k, y: p.at.y + Math.sin(a) * k }) : null;
  h.tz = 0; h.mode = h.target ? 'investigate' : 'patrol'; h.lead = h.target ? N_('a ping') : null; h.repathAt = 0; h.giveUpAt = s.t + TAIL.back;
  toast(s, '', h.pos, { kind: 'hunter', id: h.id }, say);
}
export function aloneInPing(s: SimState, h: Hunter): boolean {
  const p = s.ping.last, r = s.runner;
  const night = nightK(s.t) > 0.5;
  if (!p || p.d !== s.d || s.t - p.t > (night ? LONE.nightWindow : LONE.window) || dist(r.pos, p.at) > pingReach(s)) return false;
  const g = grid(s);
  const seenThere = (q: Pos) => dist(q, p.at) <= p.r && dist(q, h.pos) <= VIEW && g.lineOfSight(h.pos, q);
  // Passers-by count too (owner QA, Dec 2026: crowds): a busy street hides you.
  const others = s.npcs.filter((n) => n && !npcInBed(s, n) && seenThere(n.pos)).length + (s.walkers ?? []).filter((w) => w.kind === 'npc' && seenThere(w.pos)).length;
  return others < (night ? LONE.nightCrowd : 1);
}
function runHunters(s: SimState, dt: number) {
  const r = s.runner, g = grid(s), patrol = district(s).patrol;
  trackRunner(s, dt);
  for (const h of huntersHere(s)) {
    const d = dist(h.pos, r.pos);
    const tr = h.nemesis?.traits ?? [];
    const eye = tr.includes('nightowl') && (hour(s.t) >= 22 || hour(s.t) < 6) ? 1.4 : 1;
    // Peeking out of a dumpster (decision 173): only your head shows, over one edge, to a hunter in front of it.
    const peeking = r.hiding && r.peek != null && !s.travel;
    const sees = !smokedOut(s, h.pos, r.pos) && (peeking ? !hz(h) && !h.climb && peekSees(s, h.pos, VIEW * PEEK.seen * eye * dark(s) * (1 + WANTED_BOOST.sight * s.wanted))
      : !runnerHidden(s) && !h.climb && eyesOn(s, h.pos, hz(h), VIEW * eye * dark(s) * (1 + WANTED_BOOST.sight * s.wanted)));
    if (sees && onRoof(s)) markRoofKnown(s);
    // At night the dark hides you: notice range follows how lit you are (a beam on you counts as full light).
    const lit = nightK(s.t) > 0 ? (inBeam(s, h, r.pos) ? 1 : lightAt(s, r.pos)) : 1;
    const range = noticeRange(s) * eye * (tr.includes('eagle') && !outOfCharacter(s) ? 1.33 : 1) * lightRange(lit) * (peeking ? PEEK.notice : 1) * (h.nemesis?.read === 'crowd' && crowdCover(s) < 1 ? READ_BONUS.crowd : 1) * (corpHas(s, 'marked', h) ? SKILL_K.marked : 1);
    const lone = sees && s.t >= h.blindUntil && h.mode !== 'chase' && !h.role && h.tailedPing !== s.ping.last?.t && aloneInPing(s, h);
    if (lone) {
      const p = s.ping.last!;
      h.suspicion = Math.max(h.suspicion, LONE.floor);
      if (!h.tail) {
        // Decision 174: they tail you to make sure. Not a chase yet.
        h.mode = 'investigate'; h.lead = N_('a lone figure in the pinged area'); h.repathAt = 0; h.path = [];
        h.tail = { since: s.t, seenAt: s.t };
        toast(s, '', h.pos, { kind: 'hunter', id: h.id }, line(s, h, [t('Hm. Just you, huh?'), t('Where are you off to?'), t('Easy now. Let\'s see.')]));
      }
      if (!p.lone) {
        p.lone = true;
        toast(s, nightK(s.t) > 0.5 ? t('👀 Empty streets, fresh ping. A hunter comes to check.') : t('👀 You\'re the only one in the pinged area. A hunter comes to check.'), h.pos, { kind: 'hunter', id: h.id }, t('Just you, huh?'));
        note(s, 'tracked', t('Alone in the pinged area: a hunter came to check'));
      }
    }
    closeCall(s, h, d, sees);
    // The tail (decision 176): keep them in sight, step in the moment they bolt or slip up, let them go if they're nobody.
    if (h.tail && h.mode !== 'investigate') h.tail = undefined;
    if (h.tail) {
      h.giveUpAt = s.t + TAIL.lost + 1;
      if (sees) {
        h.tail.seenAt = s.t; h.target = { ...r.pos }; h.tz = r.z ?? 0;
        if (s.t >= h.repathAt) { h.path = []; h.repathAt = s.t + 1; }
        if (actsOdd(s) && s.t >= h.blindUntil) h.suspicion = 100;
        else if (s.t - h.tail.since >= TAIL.clear) dropTail(s, h, line(s, h, [t('Just a local. Moving on.'), t('Nah. Not them.')]));
      } else if (s.t - h.tail.seenAt >= TAIL.lost) dropTail(s, h, line(s, h, [t('📻 Lost the one I was tailing. Back to the sweep.'), t('📻 They\'re gone. Sweeping the area.')]));
    }
    if (sees && d <= range && s.t >= h.blindUntil && !behindElite(s, h)) {
      const k = outOfCharacter(s) ? SUSPICION.ooc : SUSPICION.disguised;
      h.suspicion = Math.min(h.tail && h.suspicion < 100 ? TAIL.cap : 100, h.suspicion + (k.base + k.close * (1 - d / range)) * dt * (lone ? LONE.gain : 1) * (1 + NIGHT_SUSPICION * nightK(s.t)));
      if (r.sleep && d < 25) wake(s, t('⚠️ A hunter woke you up!'));
    } else h.suspicion = Math.max(0, h.suspicion - SUSPICION.decay * (1 + skill(s, 'cool')) * dt);

    if (h.suspicion >= 100 && sees) {
      s.track = { d: s.d, at: { ...r.pos }, t: s.t, vx: s.rVel?.x ?? 0, vy: s.rVel?.y ?? 0, z: r.z ?? 0 };
      // Eyes on you again: whatever hunt was on is over, everyone back on the radio's live fix.
      if (s.hunt) { s.hunt = null; for (const o of huntersHere(s)) if (o.role) { o.role = undefined; if (o.mode === 'investigate') { o.target = { ...r.pos }; o.repathAt = 0; o.giveUpAt = Math.max(o.giveUpAt, s.t + RADIO.giveUp); } } }
      h.role = undefined;
      if (h.tail) { h.tail = undefined; toast(s, '', h.pos, { kind: 'hunter', id: h.id }, t('📻 It\'s them! In pursuit!')); }
      if (h.mode !== 'chase') {
        s.wanted = Math.min(3, s.wanted + 1);
        toast(s, t('🚨 You\'ve been spotted! Wanted {0}', '★'.repeat(s.wanted)), h.pos, { kind: 'hunter', id: h.id }, rankOf(h) === ROOKIE ? rankLine(s, h, LINES.spot[0]) : r.look === 'hacker' ? t('📻 Hacker spotted!') : t('📻 Eyes on target!'));
        // Whatever you were doing is over: chats end, you're on the run.
        if (s.talk) endTalk(s);
        loseGoal(s, 'spotted');
        if (s.escort) { toast(s, s.escort.lift !== undefined ? t('🚨 Spotted on the way! No time for the car. Run!') : s.escort.npc === null ? t('🚨 Spotted on the way! The safehouse is burned. Run!') : t('🚨 Spotted on the way! The couch is off. Run!')); s.escort = null; r.path = []; }
        s.spotted = { hunter: h.id, t: s.t };
        const n = ((s.spots ??= {})[h.id] = (s.spots[h.id] ?? 0) + 1);
        if (rankOf(h) === ELITE_RANK && n >= SKILL_K.markedAfter) unlockSkill(s, h, 'marked');
        const why = spottedWhy(s), lead = h.lead ?? undefined, doing = doingNow(s);
        s.chase = { since: s.t, near: d, why, lead, doing };
        if (implant(s, 'smokegland') && !spent(s, 'smokegland', dayOf(s.t))) { spend(s, 'smokegland', dayOf(s.t)); dropSmoke(s, r.pos); toast(s, t('💨 Your smoke gland bursts. Vanish.')); }
        note(s, 'spotted', t('Spotted by a hunter{0}', lead ? t(' sent by {0}', lead) : t(' on patrol')), { why, lead, near: Math.round(d), doing });
        // A chase can't last forever: they lose you in the crowd, sooner at low wanted levels.
        h.chaseStart = s.t;
        h.chaseUntil = s.t + CHASE_MINUTES * (1 + 0.5 * s.wanted);
        if (!huntersHere(s).some((o) => o !== h && o.mode === 'chase')) radioCall(s, h);
        burnOutfit(s, t('seen by a hunter'));
      }
      h.mode = 'chase';
      h.target = { ...r.pos }; h.tz = r.z ?? 0;
      h.giveUpAt = s.t + CHASE_SEARCH;
      s.calmSince = s.t;
    } else if (h.mode === 'patrol' && h.suspicion >= 50 && sees) {
      h.mode = 'investigate';
      h.target = { ...r.pos }; h.tz = r.z ?? 0;
      h.repathAt = 0;
      h.giveUpAt = s.t + 45;
    }

    // Questioning: people who met you tell hunters where (unless they like you).
    if (h.mode !== 'chase')
      for (const n of s.npcs) {
        if (!n.memory || dist(n.pos, h.pos) > 8 || npcInBed(s, n)) continue;
        const m = mood(s, n);
        if (m === 'loyal' || m === 'friendly') continue;
        h.mode = 'investigate';
        h.target = n.memory.at;
        h.repathAt = 0;
        h.giveUpAt = s.t + 60;
        h.lead = N_('someone you talked to');
        note(s, 'questioned', t('A hunter questioned someone you met'));
        n.memory = null;
        if (g.fov(r.pos).has(g.key(n.pos))) toast(s, t('💬 A hunter questioned someone you met.'), n.pos, { kind: 'hunter', id: h.id }, t('Seen this face?'));
      }

    // After another hacker (decision 154): on their heels while they're in sight of the street; you always come first.
    if (h.prey !== undefined) {
      const b = s.rivals?.[h.prey]?.body;
      if (h.mode !== 'investigate' || !b || s.rivals![h.prey].d !== s.d || b.caughtAt !== undefined) h.prey = undefined;
      else { h.target = { ...b.pos }; h.giveUpAt = Math.max(h.giveUpAt, s.t + 5); }
    }
    // Movement: a climb or leap under way finishes first; at the ladder or the edge they set off (decision 174).
    if (h.climb) {
      if (s.t >= h.climb.until) { h.pos = { ...h.climb.to }; h.z = h.climb.z; h.climb = null; h.via = null; h.path = []; h.repathAt = 0; }
    } else if (h.via && dist(h.pos, h.via.at) <= 1.5) {
      h.climb = { from: { ...h.pos }, to: { ...h.via.land }, z: h.via.z, t0: s.t, until: s.t + (h.via.leap ? ROOF.leap : ROOF.hunterClimb) };
      h.path = [];
    } else if (h.mode === 'patrol') {
      if (hz(h)) { if (!h.path.length || !h.via) hunterGo(s, h, pick(s, patrol), 0); }
      else if (!h.path.length) goTo(g, h, pick(s, patrol));
    } else if (h.target && (s.t >= h.repathAt || !h.path.length)) {
      hunterGo(s, h, h.target, h.tz ?? 0);
      h.repathAt = s.t + (h.mode === 'chase' || h.prey !== undefined ? 1 : 5);
    }
    const was = { ...h.pos };
    const spd = (h.tail ? TAIL.speed : hunterRuns(s, h) ? SPEED.chase * CHASE_RUN * (tr.includes('sprinter') ? 1.12 : 1) * readK(h, 'sprint') * (h.mode === 'chase' && buffOn(s, 'caltrops') ? JOKER_FX.caltrops.slow : 1) * (h.mode === 'chase' && implant(s, 'reflex') ? IMPLANT_FX.reflex.slow : 1) : h.mode === 'investigate' ? SPEED.investigate * (tr.includes('bloodhound') ? 1.25 : 1) : SPEED.patrol) * (1 + WANTED_BOOST.speed * s.wanted);
    if (!h.climb) {
      // Traffic: a hunter waits for a car crossing their way, then walks round it (CARS.hunterWait).
      const inWay = !hz(h) && h.path.length > 0 && !!s.traffic && !!vehicleAt(s.traffic, h.path[0], BODIES.car);
      if (inWay && (h.blocked ?? 0) < CARS.hunterWait) { h.blocked = (h.blocked ?? 0) + dt; h.progress = 0; }
      else { if (!inWay) h.blocked = 0; step(h, spd, dt); }
    }
    runNight(s, h, sees, was, dt);
    if (h.mode === 'chase' && s.chase) s.chase.near = Math.min(s.chase.near, dist(h.pos, r.pos));
    // Hiding in a dumpster only works out of sight: a hunter chasing you checks where you vanished.
    if (r.hiding && h.mode === 'chase' && dist(h.pos, r.pos) <= GRAB_RANGE + 1) {
      s.result = { kind: 'caught', text: t('A hunter saw where you vanished and pulled you out of the dumpster.'), by: h.id };
      note(s, 'end', t('Pulled out of the dumpster'), { why: [t('hid while a hunter watched')], scene: catchScene(s) });
    }
    // Out of sight mid-chase (decision 176): they predict where you'll be and when, run for that spot and call backup to box
    // it in. Someone else's eyes on you count too: the radio keeps them on your heels. At the spot with no sign of you, or
    // once you'd have been and gone, the chase turns into a search.
    if (h.mode === 'chase' && !sees && s.t < h.chaseUntil) {
      // Fresh: another hunter has eyes on you this very moment.
      const tk = s.track, fresh = tk && tk.d === s.d && s.t - tk.t <= dt * 1.01;
      if (fresh) { h.target = { ...tk!.at }; h.tz = tk!.z ?? 0; }
      else {
        const hunt = huntHere(s) ?? startHunt(s, h);
        if (hunt) {
          h.role = 'pursuer';
          if (!h.target || dist(h.target, hunt.at) > 0.5) { h.target = { ...hunt.at }; h.tz = 0; h.repathAt = 0; }
          if (dist(h.pos, hunt.at) < 2 || s.t >= hunt.eta + PURSUIT.slack) h.giveUpAt = s.t;
        }
      }
    }
    if (h.role && h.mode === 'investigate') runRole(s, h);
    // Radio responders keep re-aiming ahead of you while someone has eyes on you.
    if (h.mode === 'investigate' && !h.role && h.lead === 'a radio call' && s.track && s.track.d === s.d && s.t - s.track.t < GUESS.fresh && s.t >= (h.aimAt ?? 0) + GUESS.reaim) {
      const hs = huntersHere(s).filter((x) => x.lead === 'a radio call'), to = cutOff(s, h, hs.indexOf(h), hs.length);
      if (to) { h.target = to; h.repathAt = 0; h.giveUpAt = Math.max(h.giveUpAt, s.t + RADIO.giveUp * 0.5); }
      h.aimAt = s.t;
    }
    h.saw = sees && h.mode === 'chase';
    const lost = h.mode === 'chase'
      ? !sees && (s.t >= h.giveUpAt || s.t >= h.chaseUntil)
      : !sees && (s.t >= h.giveUpAt || (!h.role && !h.tail && h.target && dist(h.pos, h.target) < 2 && !h.path.length));
    if (h.mode !== 'patrol' && lost) {
      // Lost you: they calm down, so breaking line of sight is a real escape. Both of you keep running for a moment.
      const hunt = h.mode === 'chase' && !hz(h) ? huntHere(s) : null;
      if (h.mode === 'chase') {
        h.runUntil = s.t + CARRY.hunter;
        s.runOnUntil = Math.max(s.runOnUntil ?? 0, s.t + CARRY.runner);
        toast(s, hunt ? t('😮‍💨 Out of sight. They\'re searching.') : t('😮‍💨 You lost them.'));
        if (s.chase && !huntersHere(s).some((o) => o !== h && o.mode === 'chase')) {
          sawHabit(s, onRoof(s) ? 'roofs' : r.hiding ? 'hiding' : INDOOR.has(g.cellAt(r.pos)) ? 'indoors' : crowdLocals(s).length >= 2 ? 'crowd' : 'sprint');
          note(s, 'escaped', t('You lost them'), { near: Math.round(s.chase.near), mins: Math.round(s.t - s.chase.since) });
          const grade = gradeChase(s, s.chase.near, s.t - s.chase.since);
          s.log[s.log.length - 1].grade = grade;
          if (grade >= 3) loot(s, 1);
          if (hasSet(s, 'runner', 4) && s.wanted > 0) { s.wanted--; s.calmSince = s.t; }
          if (implant(s, 'afterimage')) { for (const o of huntersHere(s)) o.blindUntil = Math.max(o.blindUntil, s.t + IMPLANT_FX.afterimage.blind); toast(s, t('👻 Your afterimage lingers. They\'re chasing a ghost.')); }
          s.chase = null;
        }
      }
      h.lead = null;
      h.mode = 'patrol';
      h.target = null; h.tz = 0;
      h.prey = undefined;
      h.path = [];
      h.suspicion = Math.min(h.suspicion, LOST_SUSPICION);
      h.blindUntil = Math.max(h.blindUntil, s.t + (hunt ? SEARCH.blind : LOST_COOLDOWN));
      h.role = undefined; h.tail = undefined;
      if (hunt) {
        // Into the search (decision 176): the first one there calls it, and a second hunter holds the gap behind.
        h.mode = 'investigate'; h.role = 'search'; h.lead = N_('a search'); h.giveUpAt = hunt.until;
        if (hunt.phase === 'pursuit') startSearch(s, hunt, h);
        runRole(s, h);
      } else if (hz(h)) hunterGo(s, h, pick(s, patrol), 0); else goTo(g, h, pick(s, patrol));
    }

    if (d <= GRAB_RANGE && !runnerHidden(s) && !h.climb && hz(h) === (r.z ?? 0) && s.t >= (h.reelUntil ?? 0) && ((h.mode === 'chase' && s.t >= h.chaseStart + GRAB_AFTER + skill(s, 'slip')) || r.look === 'hacker' || r.stun)) {
      if (shrugOff(s, h)) continue;
      s.result = { kind: 'caught', text: r.stun ? t('A drone zapped you on the roof, and a hunter climbed up to cuff you.') : onRoof(s) ? t('A hunter climbed up after you and grabbed you on the roof.') : t('A corp hunter grabbed you.'), by: h.id };
      note(s, 'end', t('Grabbed'), { why: r.look === 'hacker' && h.mode !== 'chase' ? [t('walked right up to them in your hacker look')] : s.chase?.why, lead: s.chase?.lead, scene: catchScene(s) });
    }
  }
  const low = layingLow(s);
  if (s.wanted > 0 && s.t - s.calmSince > WANTED_DECAY / (low ? CHILL.layLow : 1) / (1 + skill(s, 'heat'))) {
    s.wanted--;
    s.calmSince = s.t;
    toast(s, low ? s.wanted ? t('🧘 Laying low pays off. Wanted level dropped to {0}', '★'.repeat(s.wanted)) : t('🧘 Laying low pays off. The heat is off.') : s.wanted ? t('Wanted level dropped to {0}', '★'.repeat(s.wanted)) : t('The heat is off. Wanted level gone.'));
  }
}

/** A grab about to land that an implant undoes: 💥 grip breaker once a day, else ☠ Lazarus loop once a run. Every
 *  chase here ends (like smoke.exe) and they stay blind to you for a while. */
function shrugOff(s: SimState, by: Hunter): boolean {
  const day = dayOf(s.t), r = s.runner;
  const k = implant(s, 'breaker') && !spent(s, 'breaker', day) ? 'breaker' : implant(s, 'lazarus') && !spent(s, 'lazarus', 0) ? 'lazarus' : null;
  if (!k) return false;
  spend(s, k, k === 'breaker' ? day : 0);
  const blind = k === 'breaker' ? IMPLANT_FX.breaker.blind : IMPLANT_FX.lazarus.blind;
  const hit = k === 'breaker' ? huntersHere(s).filter((h) => h === by || h.mode === 'chase') : huntersHere(s);
  for (const h of hit) {
    if (h.mode === 'chase') { h.mode = 'investigate'; h.target = { ...h.pos }; h.repathAt = 0; h.giveUpAt = s.t + 20; }
    h.suspicion = 0; h.tail = undefined; h.blindUntil = Math.max(h.blindUntil, s.t + blind); h.reelUntil = s.t + blind;
  }
  r.stun = undefined;
  if (k === 'lazarus') { s.wanted = 0; s.calmSince = s.t; dropSmoke(s, r.pos); }
  note(s, 'escaped', k === 'breaker' ? t('Twisted out of a grab') : t('Came back from a catch'));
  toast(s, k === 'breaker' ? t('💥 You twist out of the grip. They stagger back. Go!') : t('☠ Lazarus loop. You were caught, and then you weren\'t. Every hunter here is seeing stars.'));
  return true;
}
/** Sitting, relaxing, browsing, feeding pigeons or waiting on a wash, calm for a while: the heat cools faster. */
export const layingLow = (s: SimState) => !!s.runner.idle && s.t - s.runner.idle.since >= IDLE.calm && !inChase(s);
/** Walking into a road-out pocket, up to or past its sign, sets you off for the next district (no menu). */
/** How close (tiles) to the backdoor counts as stepping through it. */
export const BACKDOOR_REACH = 1.5;
/** Everything the backdoor asks for: the whole key, its district, and the hour it opens. */
export const canEscape = (s: SimState) => s.runner.clues >= CLUES && s.exit.d === s.d && exitOpen(s);
function escape(s: SimState) {
  s.result = { kind: 'win', text: t('You slipped out of the city after {0} days.', SURVIVE_DAYS) };
  note(s, 'end', t('Out through the backdoor'));
}
/** The backdoor needs no action press (owner, Dec 2026): once it can let you out, walking into it is the escape (at street level). */
function walkThrough(s: SimState) {
  const r = s.runner;
  if (s.escort || s.onboard || r.sleep || r.hiding || onRoof(s) || s.result || !canEscape(s) || dist(r.pos, s.exit.at) >= BACKDOOR_REACH) return;
  r.queue = []; r.path = [];
  escape(s);
}
function walkOut(s: SimState) {
  const r = s.runner;
  if (s.escort || s.onboard || r.sleep || r.current || r.hiding || s.result) return;
  const ga = gateAt(s.d, r.pos), to = ga && district(s).gates[ga.side];
  if (!ga || to === undefined || to === null || gateDepth(s.d, r.pos) < GATE_GO_DEPTH) return;
  r.queue = []; r.path = [];
  depart(s, 'walk', to, undefined, ga.lane);
}
/** Advance the world by `dt` game minutes (call in small slices). */
export function tick(s: SimState, dt: number) {
  if (s.result) return;
  s.t += dt;
  runNeeds(s, dt);
  runLeads(s);
  runSpread(s);
  // Every morning people have something to share again.
  const day = Math.floor((s.t - RESTOCK_HOUR * 60) / DAY);
  if (day > s.restockDay) { s.restockDay = day; for (const ps of s.people) for (const n of ps) n.stock = { ...n.stockMax }; }
  runPing(s);
  runSmoke(s);
  runJokerLive(s);
  runRivals(s);
  if (s.travel) {
    if (s.t >= s.travel.arrive) arrive(s);
    return;
  }
  runGoal(s);
  runRunner(s, dt);
  const r = s.runner, still = !r.path.length && !r.drive && !r.current;
  s.stillSince = still ? s.stillSince ?? s.t : undefined;
  walkThrough(s);
  if (s.result) return;
  if (!s.travel) walkOut(s);
  if (s.travel) return;
  runNpcs(s, dt);
  runHunters(s, dt);
  runRoofHeat(s, dt);
  runBodies(s, dt);
  runWalkers(s, dt);
  runTraffic(s, dt);
  runBreath(s, dt);
  runRewards(s, dt);
}

// ---------- pings and jokers ----------
/** The corp's scanners are split across every hacker still free: each one left delays your next ping by `RIVALS.split` min. */
export const pingEvery = (s: SimState) => PING.every - PING.perDay * (dayOf(s.t) - 1) - PING.perStar * s.wanted + (s.perks?.includes('jammer') ? JAMMER : 0) + RIVALS.split * rivalsLeft(s).length + skill(s, 'noise') + (hasSet(s, 'tech', 4) ? 30 : 0) - (s.rpg?.lockdown ? LOCKDOWN.ping : 0);
export const JAMMER = 90;
/** Regeneration joker: is a ping at time `t` blocked? */
export const offGridAt = (s: SimState, tm: number) => tm < (s.offGridUntil ?? 0) || implant(s, 'nullsig');
/** Your nemesis knows how you run (owner QA, Dec 2026) and says so on the radio, as far as their rank allows: a rookie
 *  only tells the others (and checks it themselves), an elite sends one of the hunters on the ping to cover it, the boss
 *  does so from anywhere in the city. Roofs: the nearest ladder; hiding: the nearest dumpster; indoors: the nearest
 *  door; transit: the nearest way out. Sprint and crowd make the nemesis themself quicker or sharper (chaseSpeed, notice). */
function nemesisRead(s: SimState, d: number, at: Pos, R: number, sent: Hunter[]) {
  const n = s.hunters.find((h) => h.nemesis?.read);
  const read = n?.nemesis?.read;
  if (!n || !read) return;
  const rank = rankOf(n), here = n.district === d;
  if (!here && !ALLOWED[rank].city) return;
  const spot = habitSpot(d, read, at, R);
  const who = here && (rank === ROOKIE || sent.includes(n)) ? (sent.includes(n) ? n : null) : sent.filter((h) => h !== n).sort((a, b) => dist(a.pos, at) - dist(b.pos, at))[0] ?? null;
  if (spot && who) { who.target = spot; who.repathAt = 0; who.path = []; }
  // Nothing of the kind near the ping: nothing to say.
  if (d !== s.d || s.travel || (!spot && read !== 'sprint' && read !== 'crowd')) return;
  const tip = HABITS[read];
  if (here) toast(s, '', n.pos, { kind: 'hunter', id: n.id }, rank === ROOKIE ? t('📻 Heads up: {0}', lower(tip.read)) : who && who !== n ? t('📻 {0}, {1}{2} I know this one.', who.name, lower(tip.plan.charAt(0)), tip.plan.slice(1)) : t('📻 {0} I know this one.', tip.plan));
  if (who && who !== n) toast(s, rank === BOSS && !here ? t('📻 Boss {0}, your nemesis, radios in from {1}: "{2}"', n.name, CITY[n.district].name, tip.plan) : '', who.pos, { kind: 'hunter', id: who.id }, rank === BOSS ? t('📻 Copy, boss.') : t('📻 Copy, {0}.', n.name));
}
/** Where a habit takes the hunters, near the ping: null for habits with no place. */
function habitSpot(d: number, k: Habit, at: Pos, R: number): Pos | null {
  const g = CITY[d].grid, near = (ps: Pos[]) => ps.filter((p) => dist(p, at) <= Math.max(R * 2, 30)).sort((a, b) => dist(a, at) - dist(b, at))[0];
  const p = k === 'roofs' ? near(roofsOf(CITY[d]).ladders.map((l) => l.foot))
    : k === 'hiding' ? near(g.spots('b'))
    : k === 'indoors' ? near(g.spots('d'))
    : k === 'transit' ? near([...g.spots('S'), ...Object.keys(CITY[d].gates).map((side) => gateCell(side as Side))])
    : undefined;
  return p ? g.nearestWalkable(p) : null;
}
/** Where a 🎭 ghost echo turns up: a walkable spot well away from you in the district. */
function echoSpot(s: SimState, d: number, from: Pos): Pos {
  const g = CITY[d].grid;
  let best = from;
  for (let i = 0; i < 8; i++) {
    const p = g.nearestWalkable({ x: 2 + rand(s) * (g.W - 4), y: 2 + rand(s) * (g.H - 4) });
    if (dist(p, from) > dist(best, from)) best = p;
  }
  return best;
}
function runPing(s: SimState) {
  const p = s.ping;
  // A new wanted star brings the next ping closer.
  p.next = Math.min(p.next, Math.max(p.last?.t ?? s.setup.startAt ?? START, p.skipped ?? 0) + pingEvery(s));
  const offGrid = offGridAt(s, p.next);
  if (!p.warned && s.t >= p.next - PING.warn) { p.warned = true; if (!offGrid) toast(s, t('📡 Ping in {0} min.', PING.warn)); }
  if (s.t < p.next) return;
  if (offGrid) {
    // Regeneration: the sweep runs, and finds nothing.
    p.skipped = s.t; p.next = s.t + pingEvery(s); p.warned = false;
    note(s, 'ping', t('Ping came up empty: you were off the grid'));
    toast(s, t('🔋 The ping sweeps the city and finds nothing. You\'re off the grid.'));
    return;
  }
  const r = s.runner;
  // On a trip the ping hits where you left from; under a roof or in a dumpster it's vaguer.
  const d = s.travel ? s.travel.from : s.d;
  const covered = r.sleep?.quality === 'couch' || r.hiding || (!s.travel && !onRoof(s) && INDOOR.has(grid(s).cellAt(r.pos)));
  const R = Math.max(PING.minRadius, PING.radius * (1 - PING.shrinkPerStar * s.wanted)) * (covered ? PING.coveredMul : 1) * (corpHas(s, 'uplink') ? SKILL_K.uplink : 1) * (1 + skill(s, 'smear'));
  // 🎭 Ghost echo: every other ping locks onto a copy of you somewhere else in the district.
  if (s.rpg && implant(s, 'echo') && !(p.decoy && p.decoy.d === d) && (s.rpg.pings = (s.rpg.pings ?? 0) + 1) % 2 === 0) p.decoy = { d, at: echoSpot(s, d, r.pos) };
  const truth = p.decoy && p.decoy.d === d ? p.decoy.at : r.pos;
  const decoyed = !!(p.decoy && p.decoy.d === d);
  p.decoy = null;
  const a = rand(s) * Math.PI * 2, k = rand(s) * R * 0.6;
  const at = CITY[d].grid.nearestWalkable({ x: truth.x + Math.cos(a) * k, y: truth.y + Math.sin(a) * k });
  p.last = { d, at, r: R, t: s.t };
  p.next = s.t + pingEvery(s);
  p.warned = false;
  const hs = s.hunters.filter((h) => h.district === d && h.mode !== 'chase').sort((x, y) => dist(x.pos, at) - dist(y.pos, at)).slice(0, PING.hunters);
  // A bloodhound nemesis always answers.
  const hound = s.hunters.find((h) => h.district === d && h.mode !== 'chase' && h.nemesis?.traits.includes('bloodhound'));
  if (hound && !hs.includes(hound)) hs.push(hound);
  // The search ends at the next ping (decision 176): its hunters are free for the ping or back on patrol.
  if (s.hunt?.d === d) s.hunt = null;
  for (const h of hs) {
    h.mode = 'investigate'; h.role = undefined;
    h.target = CITY[d].grid.nearestWalkable({ x: at.x + (rand(s) - 0.5) * R, y: at.y + (rand(s) - 0.5) * R });
    h.repathAt = 0;
    h.giveUpAt = s.t + PING.search;
    h.lead = decoyed ? null : t('a ping');
  }
  if (!decoyed) {
    // What the ping tells them about how you hide (owner QA, Dec 2026).
    if (!s.travel) sawHabit(s, onRoof(s) ? 'roofs' : r.hiding ? 'hiding' : covered ? 'indoors' : crowdLocals(s).length >= 2 ? 'crowd' : 'sprint');
    else sawHabit(s, 'transit');
    nemesisRead(s, d, at, R, hs);
  }
  note(s, 'ping', decoyed ? t('Ping hit your decoy') : t('Ping{0}: {1} hunter{2} sent', covered ? t(' (under cover, vague)') : '', hs.length, hs.length === 1 ? '' : 's'), { d });
  // The hunters stay calm a while after the decoy: the burner only starts recharging once that's over.
  if (decoyed && s.jokerLive?.decoy !== undefined) s.jokerLive.decoy = s.t + JOKER_TIME.decoyCalm * jokerDayK(s, 'decoy');
  if (decoyed) for (const h of s.hunters.filter((x) => x.district === d)) { h.suspicion = 0; h.blindUntil = Math.max(h.blindUntil, s.t + JOKER_TIME.decoyCalm * jokerDayK(s, 'decoy')); }
  toast(s, decoyed ? t('📡 PING! It hits your 🎭 decoy.')
    : r.sleep?.quality === 'couch' ? t('📡 PING! The walls blur it. {0} hunter{1} search outside; you\'re safe in here.', hs.length, hs.length === 1 ? '' : 's')
    : t('📡 PING! {0} hunter{1} closing in on where you were.', hs.length, hs.length === 1 ? '' : 's'));
}
export function pickJoker(s: SimState, j: Joker) {
  if (!s.draft?.includes(j)) return;
  s.draft = null;
  if (s.jokers.length < handSize(s)) s.jokers.push(j);
  toast(s, t('{0} {1} {2} loaded on your {3}.', CAT.joker.emoji, JOKER_INFO[j].icon, JOKER_INFO[j].name, DECK.one));
}
/** When a hack's effect ends, as known the moment you run it (game minutes; `s.t` or earlier for an instant one).
 *  The open-ended ones (safehouse, decoy) run on as long as `jokerHolds` says so. */
function jokerEffectEnd(s: SimState, j: Joker): number {
  const def = JOKER_DEFS[j];
  if (def.mins) return s.buffs?.[j] ?? s.t;
  switch (j) {
    case 'reveal': return s.revealUntil;
    case 'scan': return s.t + JOKER_TIME.scanReveal * jokerDayK(s, 'scan');
    case 'regen': return s.offGridUntil ?? s.t;
    case 'blackout': return s.blackoutUntil;
    case 'smoke': return s.t + Math.max(JOKER_TIME.smokeBlind * jokerDayK(s, 'smoke'), SMOKE.minutes + SMOKE.fade);
    case 'flashbang': return s.t + JOKER_FX.flashbang.blind;
    default: return s.t;
  }
}
/** Open-ended hacks still at work: the safehouse while you walk to it or stay in it, the decoy until a ping hits it. */
function jokerHolds(s: SimState, j: Joker): boolean {
  if (j === 'safehouse') return s.escort?.npc === null || s.stay?.npc === null;
  if (j === 'decoy') return !!s.ping.decoy;
  return false;
}
/** Burner phone: hacks still running push their recharge on; a finished one starts its countdown from when it ended. */
function runJokerLive(s: SimState) {
  const live = s.jokerLive;
  if (!live) return;
  for (const j of Object.keys(live) as Joker[]) {
    if (jokerHolds(s, j)) live[j] = Math.max(live[j]!, s.t);
    s.jokerReady[j] = live[j]! + PERK_TUNING.jokerRecharge;
    if (s.t >= live[j]! && !jokerHolds(s, j)) delete live[j];
  }
}
/** Burner phone: is this hack's effect still running (its recharge hasn't started yet)? */
export const jokerRunning = (s: SimState, j: Joker) => s.jokerLive?.[j] !== undefined;
/** Burner phone: minutes until this joker can be played again (0 = ready). Counts the rest of a running effect too. */
export const jokerWait = (s: SimState, j: Joker) => Math.max(0, Math.ceil((s.jokerReady?.[j] ?? 0) - s.t));
export function useJoker(s: SimState, i: number) {
  const j = s.jokers[i];
  if (!j || inputLocked(s) || s.result || jokerWait(s, j) > 0) return;
  const r = s.runner;
  note(s, 'joker', t('Ran {0} {1}', JOKER_INFO[j].icon, JOKER_INFO[j].name));
  if (j === 'reveal') {
    // You tap their radios: every hunter here shows on screen for a while. Nobody's orders change.
    const mins = Math.round(JOKER_TIME.reveal * jokerDayK(s, 'reveal'));
    s.revealUntil = Math.max(s.revealUntil, s.t + mins);
    const n = huntersHere(s).length;
    toast(s, t('📡 Radios tapped for {0} min.', mins));
  }
  if (j === 'safehouse') {
    const g = grid(s), here = cellOf(r.pos);
    const blocks = (p: Pos) => { const c = cellOf(p); return (Math.abs(c.x - here.x) + Math.abs(c.y - here.y)) / 3; };
    const homes = g.spots('H');
    const ring = homes.filter((h) => blocks(h) >= SAFEHOUSE_BLOCKS[0] && blocks(h) <= SAFEHOUSE_BLOCKS[1]);
    const pool = ring.length ? ring : homes.slice().sort((a, b) => Math.abs(blocks(a) - 2) - Math.abs(blocks(b) - 2)).slice(0, 3);
    if (!pool.length) { toast(s, t('🏠 No safehouse in this district. Try another one.')); return; }
    // It replaces whatever you were doing, like any order you give.
    if (r.sleep) wake(s, t('You got up.'));
    if (r.hiding) unhide(s);
    r.queue = []; r.current = null; s.talk = null;
    s.escort = { npc: null, at: g.nearestWalkable(pick(s, pool)), since: s.t }; s.goal = null;
    goTo(g, r, s.escort.at);
    toast(s, t('🏠 A contact texts an address nearby.'));
  }
  if (j === 'regen') {
    s.offGridUntil = Math.max(s.offGridUntil ?? 0, s.t + JOKER_TIME.regen);
    toast(s, t('🔋 Battery out. Off the grid for {0} h.', JOKER_TIME.regen / 60));
  }
  if (j === 'decoy') { s.ping.decoy = { d: s.d, at: { ...r.pos } }; toast(s, t('🎭 Decoy planted here. The next ping will point to it.')); }
  if (j === 'blackout') { s.blackoutUntil = s.t + JOKER_TIME.blackout; toast(s, nightK(s.t) > 0 ? t('🌑 Blackout! Streetlights die. For {0} min only flashlights can light you up.', JOKER_TIME.blackout) : t('🌑 Blackout! Hunters see a third as far for {0} min.', JOKER_TIME.blackout)); }
  if (j === 'smoke') {
    const chasing = huntersHere(s).filter((h) => h.mode === 'chase');
    // They lose you in the cloud, but keep looking around where you were.
    for (const h of chasing) { h.mode = 'investigate'; h.target = { ...r.pos }; h.repathAt = 0; h.giveUpAt = s.t + 30; h.suspicion = 0; h.blindUntil = s.t + JOKER_TIME.smokeBlind * jokerDayK(s, 'smoke'); }
    // The cloud itself (decision 174): for a few seconds nobody sees into it or through it.
    dropSmoke(s, r.pos);
    toast(s, chasing.length ? t('💨 Smoke! You vanish in the cloud.') : t('💨 Smoke! Nobody sees through the cloud.'));
  }
  if (j === 'scan') {
    const c = s.clues.slice().sort((a, b) => (a.d === s.d ? 0 : 1) - (b.d === s.d ? 0 : 1) || dist(a.at, r.pos) - dist(b.at, r.pos))[0];
    if (!c) { toast(s, t('📶 No shard signals left to trace.')); }
    else { c.hint = { ...c.at }; c.r = 4; if (!c.known) { c.known = true; note(s, 'rumour', t('Traced a shard signal in {0}', CITY[c.d].name)); } toast(s, c.d === s.d ? t('📶 Signal locked: the dead drop is close.') : t('📶 Signal locked: a dead drop in {0}.', CITY[c.d].name)); }
    // The sweep also picks up hunters' radios for a while.
    s.revealUntil = Math.max(s.revealUntil, s.t + JOKER_TIME.scanReveal * jokerDayK(s, 'scan'));
  }
  playNewJoker(s, j);
  markHackFx(s, j);
  // Burner phone: you keep it, and it recharges once its effect is over (owner QA, Dec 2026).
  if (s.perks.includes('burner') || implant(s, 'compiler')) {
    const end = jokerEffectEnd(s, j);
    if (end > s.t || jokerHolds(s, j)) (s.jokerLive ??= {})[j] = Math.max(end, s.t);
    s.jokerReady[j] = Math.max(end, s.t) + PERK_TUNING.jokerRecharge;
  }
  else if (s.rpg && rpgRand(s.rpg) < skill(s, 'mirror')) toast(s, t('💽 Mirror RAM kept a copy of {0}.', JOKER_INFO[j].name));
  else s.jokers.splice(i, 1);
}
/** One-shot hacks (and the first moment of every other) flash on screen this long: 3 s at 1×. */
export const HACK_FLASH = 3 * MIN_PER_SEC;
/** Until when a hack's look stays on (hackFx.ts): as long as what it does, and at least HACK_FLASH for the untimed ones.
 *  A decoy shows until a ping takes it and the safehouse until you get there (hackFx.ts checks those). */
function markHackFx(s: SimState, j: Joker) {
  const tm = s.t, b = s.buffs?.[j];
  const until = b !== undefined && b > tm ? b
    : j === 'reveal' ? s.revealUntil
    : j === 'scan' ? tm + JOKER_TIME.scanReveal * jokerDayK(s, 'scan')
    : j === 'regen' ? s.offGridUntil ?? tm
    : j === 'blackout' ? s.blackoutUntil
    : j === 'flashbang' ? tm + Math.max(JOKER_FX.flashbang.blind, HACK_FLASH)
    : j === 'decoy' || j === 'safehouse' ? tm + 24 * 60
    : tm + HACK_FLASH;
  // A timed hack shows exactly as long as it works; the rest at least for the flash.
  (s.hackFx ??= {})[j] = { at: tm, until: b !== undefined && b > tm ? b : Math.max(until, tm + HACK_FLASH) };
}
/** The jokers of the owner's QA round (Dec 2026): chases, supplies, social, hiding, parkour and level-ups. Timed ones start
 *  a buff (`s.buffs`) that the rules read through `buffOn`; the rest act at once. Numbers are in jokers.ts. */
function playNewJoker(s: SimState, j: Joker) {
  const r = s.runner, def = JOKER_DEFS[j];
  if (def.mins) (s.buffs ??= {})[j] = Math.max(s.buffs[j] ?? 0, s.t + def.mins);
  switch (j) {
    case 'adrenaline': r.winded = false; r.breath = breathMax(s); toast(s, t('💉 adrenal.exe fires your implant. Run, and don\'t stop.')); break;
    case 'flashbang': {
      const near = huntersHere(s).filter((h) => dist(h.pos, r.pos) <= JOKER_FX.flashbang.range && hz(h) === (r.z ?? 0));
      for (const h of near) {
        if (h.mode === 'chase') { h.mode = 'investigate'; h.target = { ...h.pos }; h.repathAt = 0; h.giveUpAt = s.t + 20; }
        h.suspicion = 0; h.tail = undefined; h.blindUntil = Math.max(h.blindUntil, s.t + JOKER_FX.flashbang.blind);
      }
      toast(s, near.length ? t('💥 Every lamp near you strobes. {0} hunter{1} blinded.', near.length, near.length === 1 ? '' : 's') : t('💥 The lamps strobe, but nobody is close enough to blind.'));
      break;
    }
    case 'caltrops': toast(s, t('📍 snare.exe: doors, bollards and crossings jam in front of anyone chasing you.')); break;
    case 'scanner': toast(s, t('📻 Scanner on. You can hear the hunters\' radio.')); break;
    case 'rations': r.needs.thirst = 100; r.needs.hunger = 100; toast(s, t('🥫 A delivery drone drops a ration pack. You wolf it down.')); break;
    case 'pills': r.needs.energy = 100; toast(s, t('💊 wake.exe floods your implant. Wide awake.')); break;
    case 'binmap': toast(s, t('🗑 scrapmap.exe: you know which bins the restaurants just filled.')); break;
    case 'stash': loot(s, 1); break;
    case 'silver': toast(s, t('💬 charm.exe whispers the right words in your ear.')); break;
    case 'gift': {
      const near = s.npcs.filter((n) => n && dist(n.pos, r.pos) <= JOKER_FX.gift.range);
      for (const n of near) {
        n.snubUntil = 0; n.suspiciousUntil = 0; n.hostileUntil = 0;
        if (!n.loyal && !n.informant) n.affinity = Math.min(2, n.affinity + 1);
      }
      toast(s, near.length ? t('🎁 Free credit lands on every phone near you: {0} locals warm to you.', near.length) : t('🎁 Nobody nearby to send credit to.'));
      break;
    }
    case 'badge': s.callWarn = null; toast(s, t('🎫 Your ID now reads "press". Locals leave you be.')); break;
    case 'coffee': if (s.talk) { s.talk.patience += JOKER_FX.coffee.patience; if (s.talk.max !== undefined) s.talk.max += JOKER_FX.coffee.patience; } toast(s, t('☕ A round of coffee on the café\'s tab. Everyone has time for you.')); break;
    case 'jacket': if (r.look !== 'hacker') s.knownLook = null; toast(s, r.look === 'hacker' ? t('🧥 The fabric shifts colour, but it\'s still hacker gear. Swap clothes first.') : t('🧥 Your clothes shift colour: the description they have is useless.')); break;
    case 'mask': toast(s, t('👁 facejam.exe on. Cameras and eyes slide off you.')); break;
    case 'coldtrail':
      s.wanted = 0; s.calmSince = s.t;
      for (const h of huntersHere(s)) { h.suspicion = 0; h.tail = undefined; }
      toast(s, t('🧊 The trail goes cold. Nobody is looking for you in particular.'));
      break;
    case 'gloves': toast(s, t('🧤 grip.exe: your hands find every hold.')); break;
    case 'zipclip': for (const k of Object.keys(s.used)) if (k.startsWith('ride@')) delete s.used[k]; toast(s, t('🧗 zipline.exe: every cable is yours.')); break;
    case 'dronejam': if (s.roof) { s.roof.time = 0; s.roof.warned = false; } toast(s, t('🛸 Drone jammer on. The sky is clear.')); break;
    case 'springs': r.winded = false; toast(s, t('👟 stride.exe tunes your breathing.')); break;
    case 'datatape': if (s.rpg) gainXp(s, Math.round(levelNeed(s.rpg.level) * JOKER_FX.datatape.level)); toast(s, t('📼 A corp data dump. You learn a lot.')); break;
    case 'focus': toast(s, t('🧠 focus.exe: everything you do teaches you twice as much.')); break;
    case 'coin': toast(s, t('🍀 rng.exe rigs the dice in your favour.')); break;
    case 'implant': if (s.rpg) { s.rpg.picks++; s.rpg.boost = (s.rpg.boost ?? 0) + 1; } toast(s, t('💠 proto.exe unlocks a prototype implant. Pick one: epic or better.')); break;
  }
}
/** Hunters' radio (owner's QA round): you hear it with the 📻 Police scanner, or while their radios are tapped (📡 Ping the
 *  hunters, 📶 Signal tracer). Otherwise their chatter is theirs alone. */
export const hearsRadio = (s: SimState) => buffOn(s, 'scanner') || revealing(s) || implant(s, 'policeband');
/** Drop a smoke cloud at `at` in the current district (the oldest goes when there are too many). */
export function dropSmoke(s: SimState, at: Pos) {
  const list = (s.smoke ??= []);
  list.push({ d: s.d, at: { ...at }, t: s.t, seed: (Math.floor(s.t * 977) + list.length * 7919) % 1000003 });
  while (list.length > SMOKE.max) list.shift();
}
/** Clouds that have fully cleared are dropped, and so is every cloud once you leave its district. */
function runSmoke(s: SimState) {
  if (s.smoke?.length) s.smoke = s.smoke.filter((c) => c.d === s.d && !s.travel && !smokeGone(c, s.t));
}
export const revealing = (s: SimState) => s.t < s.revealUntil || implant(s, 'godeye');
export const blackout = (s: SimState) => s.t < s.blackoutUntil;

/** What a hunter radios in when they've got you: a corp win, not small talk (playtest feedback). */
export function catchLine(h: Hunter, how: 'grab' | 'dumpster' = 'grab'): string {
  const lines = h.nemesis ? [t('📻 Told you I\'d find you. Package secured.'), t('📻 Again? Target in custody. Closing the file.')]
    : rankOf(h) === BOSS ? [t('📻 Boss here. I\'ll take this one in myself.'), t('📻 Boss to all units: target secured. Stand down.')]
    : rankOf(h) === ELITE_RANK ? [t('📻 Elite team: target secured. Squad, stand down.'), t('📻 Got them. Squad, good work.')]
    : how === 'dumpster' ? [t('📻 Found them in the trash. Target secured.'), t('📻 Dumpster checked. Hacker in custody.')]
    : [t('📻 Target secured. Bring the van round.'), t('📻 Got the hacker. Tell the corp: case closed.'), t('📻 Suspect in custody. Bounty is mine.')];
  return lines[h.id % lines.length];
}
/** Clues still out there, per district (whether or not you've heard of them). */
export const cluesIn = (s: SimState, d: number) => s.clues.filter((c) => c.d === d).length;
/** Shard signals you know of, per district (the city map shows these). */
export const rumoured = (s: SimState, d: number) => s.clues.filter((c) => c.known && c.d === d).length;
export const sees = (s: SimState) => (onRoof(s) ? roofFov(roofs(s), grid(s), s.runner.pos) : grid(s).fov(s.runner.pos));

// ---------- the reward layer's rules that touch the world (decision 170) ----------
/** Chance a search turns up a find on top of what it always gives. */
export const LOOT = { bin: 0.25, clothes: 0.3 };
const LOOT_TEXT = ['🥤', '🧥', CAT.joker.emoji, '💎'];
/** Roll a find and hand it over: common tops up your lowest need, rare wipes the hunters' description of you, epic is a
 *  joker, legendary a skill pick that offers epic or better. `min` is the lowest tier it can be. */
export function loot(s: SimState, min: Rarity = 0, at?: Pos): Rarity {
  const rp = s.rpg, r = s.runner;
  if (!rp) return 0;
  const tier = rollRarity(s, implant(s, 'midas') ? (Math.max(1, min) as Rarity) : min);
  rp.stats.loot[tier]++;
  let text: string;
  if (tier === 0) {
    const k = (Object.keys(r.needs) as Need[]).sort((a, b) => r.needs[a] - r.needs[b])[0];
    r.needs[k] = Math.min(100, r.needs[k] + 25);
    text = { thirst: t('🥤 A sealed bottle of water.'), hunger: t('🍫 An unopened snack bar.'), energy: t('⚡ A can of energy drink.') }[k];
  } else if (tier === 1) {
    if (s.knownLook && s.knownLook === r.look) { s.knownLook = null; text = t('🧥 A clean jacket. The description they have is useless now.'); }
    else { gainXp(s, 40, at); text = t('📼 A corp data tape. Worth knowing.'); }
  } else if (tier === 2) {
    if (s.jokers.length < handSize(s)) { const j = drawJokers(JOKERS, 1, Math.pow(LUCK_STEP, luck(s)), () => rpgRand(rp))[0]; s.jokers.push(j); text = t('{0} {1} {2}, still on its stick.', CAT.joker.emoji, JOKER_INFO[j].icon, JOKER_INFO[j].name); }
    else { gainXp(s, 80, at); text = t('{0} A {1}, but your {2} is full. You sell it on.', CAT.joker.emoji, CAT.joker.one, DECK.one); }
  } else {
    rp.picks++; rp.boost = (rp.boost ?? 0) + 1;
    gainXp(s, 120, at);
    text = t('💎 A prototype {0}. Your next pick is epic or better.', CAT.skill.one);
  }
  rfx(s, { kind: 'loot', tier, text: LOOT_TEXT[tier], at: { ...(at ?? r.pos) } });
  toast(s, text);
  return tier;
}
function maybeLoot(s: SimState, chance: number) {
  if (s.rpg && rpgRand(s.rpg) < chance) loot(s);
}

/** Jack into a corp junction box (the phone booths): a long, odd-looking hold, then a ping on your block. Pays a find of
 *  rare or better, XP, and now and then a shard signal. */
export const JACK = { ping: 6, rumour: 0.5 };
function jackIn(s: SimState, at: Pos) {
  const rp = s.rpg;
  if (!rp) return;
  rp.stats.jacks++;
  gainXp(s, XP.jack, at); bump(s, 'jack');
  loot(s, 1, at);
  if (rpgRand(rp) < JACK.rumour && s.clues.some((c) => !c.known)) { const c = hearRumour(s); if (c) toast(s, t('📟 The box leaks a 📶 shard signal {0}.', c.d === s.d ? t('right here') : t('in {0}', CITY[c.d].name))); }
  if (hasSet(s, 'tech', 4)) toast(s, t('📟 In and out. No trace on the line.'));
  else { s.ping.next = Math.min(s.ping.next, s.t + JACK.ping); s.ping.warned = true; toast(s, t('📟 The box trips an alarm. Ping in {0} min: move.', JACK.ping)); }
}

// ---------- the fixer ----------
export const DEALS = ['dealJoker', 'dealMeal', 'dealShard'] as const;
export type Deal = (typeof DEALS)[number];
const dealKey = (s: SimState, k: Deal) => `${s.d}:${k}`;
/** Each deal is on the table once a day per district. */
export const dealt = (s: SimState, k: Deal) => (s.rpg?.deals?.[dealKey(s, k)] ?? -1) >= dayOf(s.t);
function pickFixers(s: SimState) {
  const rp = s.rpg!;
  rp.fixers = {};
  for (const [d, ps] of s.people.entries()) {
    const pool = ps.filter((n) => n && n.role === 'local' && !n.staff && !n.contact && !n.informant);
    if (!pool.length) continue;
    const n = pool[Math.floor(rpgRand(rp) * pool.length)];
    n.fixer = true; rp.fixers[d] = n.id;
  }
}
/** A favour for heat: the price is always something the hunters gain. */
function deal(s: SimState, n: Npc, k: Deal) {
  const rp = s.rpg, r = s.runner;
  if (!rp || !n.fixer || dealt(s, k)) return;
  const who = { kind: 'npc' as const, id: n.id };
  if (k === 'dealShard' && !s.clues.length) { toast(s, t('🕶️ "Nothing left to sell you there."'), n.pos, who, t('Nothing left to sell.')); return; }
  (rp.deals ??= {})[dealKey(s, k)] = dayOf(s.t);
  rp.stats.deals++;
  gainXp(s, XP.deal, n.pos);
  if (k === 'dealJoker') {
    s.wanted = Math.min(3, s.wanted + 1); s.calmSince = s.t;
    toast(s, t('🕶️ "Word gets round that you were here."'), n.pos, who, t('Pleasure doing business.'));
    loot(s, 2, n.pos);
  }
  if (k === 'dealMeal') {
    r.needs.hunger = 100; r.needs.thirst = 100;
    toast(s, t('🕶️ A hot meal in a paper bag.'), n.pos, who, t('Eat. You look terrible.'));
    if (r.look !== 'hacker') burnOutfit(s, t('sold on by a fixer'));
  }
  if (k === 'dealShard') {
    const c = s.clues.slice().sort((a, b) => (a.d === s.d ? 0 : 1) - (b.d === s.d ? 0 : 1) || dist(a.at, r.pos) - dist(b.at, r.pos))[0];
    c.hint = { ...c.at }; c.r = 4;
    if (!c.known) { c.known = true; note(s, 'rumour', t('Bought a shard\'s location in {0}', CITY[c.d].name)); }
    s.ping.next = Math.min(s.ping.next, s.t + 20); s.ping.warned = true;
    toast(s, t('🕶️ A dead drop, marked {0}. The call was logged: ping in 20 min.', c.d === s.d ? t('on your map') : t('in {0}', CITY[c.d].name)), n.pos, who, t('You did not get this from me.'));
  }
}

// ---------- the elite and their keycard ----------
/** One hunter a day carries a keycard. While they are busy, they miss whoever stands right behind them. */
export const ELITE = { reach: 3, blind: 4.5, cone: 1.25, hold: 24, alarm: 20 };
function pickElite(s: SimState) {
  const rp = s.rpg;
  if (!rp || !s.hunters.length) return;
  for (const h of s.hunters) h.card = false;
  // An elite carries it (owner QA, Dec 2026): your nemesis if they hold the rank, else one of the elites.
  const elites = s.hunters.filter((h) => rankOf(h) === ELITE_RANK);
  const pool = elites.length ? elites : s.hunters;
  (elites.find((h) => h.nemesis) ?? s.hunters.find((h) => h.nemesis && !elites.length) ?? pool[Math.floor(rpgRand(rp) * pool.length)]).card = true;
}
/** Busy: questioning, searching a ping or a call, or peering at a hiding spot. */
export const eliteBusy = (s: SimState, h: Hunter) => !!h.card && h.mode !== 'chase' && (h.mode === 'investigate' || (!!h.peek && s.t < h.peek.until) || torchOn(s, h));
/** Are you behind this hunter: outside `cone` radians either side of where they look? Locals in your outfit close by
 *  (crowd cover) widen the blind side. */
export function behind(s: SimState, h: Hunter): boolean {
  const r = s.runner, a = Math.atan2(r.pos.y - h.pos.y, r.pos.x - h.pos.x);
  let da = Math.abs(a - faceOf(s, h)) % (Math.PI * 2);
  if (da > Math.PI) da = Math.PI * 2 - da;
  return da > ELITE.cone * (crowdCover(s) < 1 ? 0.75 : 1);
}
const behindElite = (s: SimState, h: Hunter) => eliteBusy(s, h) && !outOfCharacter(s) && dist(h.pos, s.runner.pos) <= ELITE.blind && behind(s, h);
/** Can you start, or keep, lifting the card? */
export const liftHolds = (s: SimState, id: number) => { const h = s.hunters[id]; return !!h && h.district === s.d && eliteBusy(s, h) && !outOfCharacter(s) && dist(h.pos, s.runner.pos) <= ELITE.blind && behind(s, h); };
/** The elite here whose card is there for the taking right now, if any. */
export const liftable = (s: SimState): Hunter | null => huntersHere(s).find((h) => h.card && dist(h.pos, s.runner.pos) <= ACT_ELITE && eliteBusy(s, h)) ?? null;
export const ACT_ELITE = 16;
function finishLift(s: SimState, id: number) {
  const h = s.hunters[id];
  if (!h?.card) return;
  h.card = false;
  gainXp(s, XP.lift, h.pos);
  toast(s, t('🪪 The keycard is yours. They will miss it soon.'));
  loot(s, 3, h.pos);
  s.leads.push({ d: s.d, at: { ...s.runner.pos }, knownAt: s.t + ELITE.alarm, why: t('a hunter missed their keycard') });
}

// ---------- lockdown, dawns, the daily deal ----------
/** The finale: when the backdoor opens the corp throws everything at its district and pings twice as often. */
export const LOCKDOWN = { hunters: 2, ping: 120 };
function runRewards(s: SimState, dt: number) {
  const rp = s.rpg;
  if (!rp) return;
  const r = s.runner;
  runCover(s, dt, { ooc: outOfCharacter(s), chased: inChase(s), paused: !!r.sleep || r.hiding });
  const day = dayOf(s.t);
  if (day > rp.contractDay) {
    if (rp.contractDay > 0) gainXp(s, XP.dawn, undefined, 'dawn');
    if (rp.contractDay > 0 && implant(s, 'cortex') && s.jokers.length < handSize(s)) {
      const j = drawJokers(JOKERS.filter((x) => !s.jokers.includes(x)), 1, Math.pow(LUCK_STEP, luck(s)), () => rpgRand(rp))[0];
      if (j) { s.jokers.push(j); toast(s, t('🧮 Cortex RAM compiled {0} {1} overnight.', JOKER_INFO[j].icon, JOKER_INFO[j].name)); }
    }
    dealContracts(s, day);
    pickElite(s);
  }
  if (!rp.lockdown && exitOpen(s)) {
    rp.lockdown = true; rp.picks++;
    let moved = 0;
    for (let i = 0; i < LOCKDOWN.hunters; i++) {
      const n = headcount(s), from = n.map((c, d) => (d === s.exit.d ? -1 : c)).reduce((best, c, d, a) => (c > a[best] ? d : best), 0);
      if (from !== s.exit.d && n[from] > 1 && splitOne(s, from, s.exit.d)) moved++;
    }
    rfx(s, { kind: 'lockdown', v: moved });
    toast(s, t('🚨 Lockdown. The corp pulls {0} hunter{1} to {2}.', moved || 'its', moved === 1 ? '' : 's', CITY[s.exit.d].name));
  }
}
