// Real-time survival sim for a city of districts. Pure TS, no DOM: the UI calls tick(state, gameMinutes).
// Only the district you're in is simulated in detail; the rest of the city waits for you.
import { HUNTER_KITS } from './cast';
import { Appearance, type Favours, FEATS, type FeatStat, PERKS, PerkKey, RunSetup, Trait, hunterName, newCorps, newPerson, randomLook, rngOf, stranger } from './meta';
import { ALLOWED, BOSS, ELITE_RANK, HABITS, KIT_DESK, LINES, ROOKIE, SKILLS, SKILL_K, type CorpSkill, rankName, type Habit, type Rank, type Reads, bossOrder, fill, kitFor, topHabit } from './ranks';
import { ACT_OF, EASED, ODD, ODD_LOOK, easedStep, type Act, type Deed, type Mind, type Zone, type Zones, mindOf, oddCap, oddJump, oddRate, zoneAt } from './odd';
import { NIGHT, faceOf, looksAt, inBeam, lightAt, lightRange, nightK, sweepWant, torchOn } from './night';
import { type District, STARTER, buildCity } from './city';
import { CARRY, PURSUIT, SEARCH, type Prediction, type HuntRole, alongStreets, assignBackup, backupSlots, cutoffPoint, predict, searchPoint, searchRadius } from './pursuit';
import { type OnlyWay, headOff, onlyWay } from './corners';
import { TRANSIT, Walker, crowdFor, pocketBehind, pocketEnd, stepWalker, wayIn, wayOut } from './transit';
import { RIDE, TRAFFIC, VEH, type Person, type Traffic, type Vehicle, bayCurb, bayKey, bayOf, bayVanAt, curbBeside, doorOf as carDoor, fillTraffic, parkedAt, rideIn, rideOut, stepTraffic, trafficDice, VEH_PAINT, under, vanDoors, vehicleAt } from './traffic';
import { DRIVER, courierApp, crewAt, driverOff, onVan, footsteps, roundFront, stowAt, stowFor } from './stowaway';
import { BENCH, TERRACE, hash as hash3, terraceAt } from './props';
import { lineAt, linesOut } from './washline';
import { askCode, carrier, errandGoal, runErrand, tickErrand } from './bagSwap';
import { type Errand, type Favour, type Tail, askAtHome, askFavour, later, mayAsk, talkWins, waits } from './favours';
import { type Bye, runTail, tickTail } from './tail';
import { FLAT, type Sweep, enterSweep, sweeping, tickSweep } from './bugHunt';
import { type Heist, TAPES, heistGoal, shelfAt, takeTapes, tickHeist } from './tapes';
import { attends, runHelp, type Cover, type Vouch, comingOver, startCover, tickCover } from './cover';
import { AWAY, LAUNDRY, TAKING, type Washday, bagHere, carrying, collectLaundry, emptyBag, laundryGoal, runLaundry, settleLaundry, startLaundry, takeBag } from './laundry';
import { CAT, DECK } from './names';
import { type Facing, type Hours, type Job, PIECES, PLACES, ROOM_SPOTS, SPOT_OF, type PieceId, type PlaceKind, type RoomState, bedsFree, boxOf, kindOf, openAt, pieceFor, pieceFrom, shiftOf, stateAt, turn, within } from './places';
import { type Guest, guestBy, guestPos, guestSeat } from './guests';
import { guestLine, passerLine } from './brushoff';
import { IMPLANT_FX, LUCK_STEP, XP, bump, earn, closeCall, hacksRecharge, implant, spend, spent, dealContracts, fx as rfx, gainXp, gradeChase, hasSet, levelNeed, luck, newRpg, rollRarity, rpgRand, runCover, skill, type Rarity, type Rpg } from './rpg';
import { CITY, GATES, Side, gateArrival, gateAt, gateDepth, gateStreet, metroRing } from './city';
import { Cell, DIRS8, Grid, HUNTER_VIEW, INDOOR, inside, Pos, SCALE, SOLID, VIEW, cellOf, centre, dist, doorFacing, eq, roomAt, roomDoorCell, stepLength } from './world';
import { HUNTER_SPRINT, dashes, isClose, needsRest, runStyle, wantsSprint } from './stamina';
import { besideBox, firstOf, nearestOf, sidesOf } from './around';
import { doorSpots } from './door';
import { type FrontDoor, LOCALS, type Through, doorAtStep, frontDoors, passing } from './homes';
import { fmtLeft } from './timeLeft';
import { besideLadder, heldUp, hunterOnIt, LINE, reachOnLadder, roomOn, turnAt, youOnIt } from './onLadder';
import { ROOF, climbTime, islandAt, nearestLadder, overlook, roofFov, roofsOf, storeysAt } from './roofs';
import { SMOKE, type SmokeCloud, smokeBlocks, smokeGone } from './smoke';
import { type Prize, TRACE, type Trade, betterHacks, implantsFor, prizeOdds } from './fixer';
import { type Buffs, type Joker, JOKER_DEFS, JOKER_FX, JOKER_INFO, START_JOKERS, buffOn, drawJokers, hackPool, SPEED_JOKERS } from './jokers';
import { t, N_, localize, lower, num } from './i18n';
import { STORY_RULES, hackFits, hasLoot, rules } from './custom';
import { oddBefore, sawYou } from './casefile';
import { BODIES, DAY, GRAB_HEIGHT, GRAB_RANGE, HUNTERS_PER_DISTRICT, IN, PING, bedtime, nightFor, dayOf, district, doorOf, bossOf, eyesOn, followed, goTo, grid, hhmm, hour, huntersHere, crewHere, onDuty, hz, inCell, inChase, inDen, inRestroom, note, npcInBed, onRoof, onShift, ROUTINE, working, pick, rand, rankOf, rgrid, huntOn, roadsShut, roofs, runnerAt, runnerHidden, shuffled, solidAt, step, toast, walk } from './simCore';
import { type PingMark, joinTrail, waitAhead } from './trail';
import { BEDS_LEAD, LOOK_IN, type LookIn, type LookWhy, bedsDue, doorsNear, doorsOf } from './lookin';
import { COMB, COMB_LEAD, YOU, type Comb, type Stop, closePings, combStops, inComb, nextStop, stopCost } from './comb';
import { ASSIST, type Open, lineAhead, wayRound } from './steer';
import { STREET, type PartAct, type Slip, type Street, bare, checkNext, checking, dressStreet, npcPart, partNow, partOption, patrolGoal, runStreet, slipNow, startActing, streetGoal, unwatch, watch } from './street';
import { RIVALS, exitsOf, makeRivals, rivalsLeft, runBodies, runRivals, type Rival } from './rivals';
import { type Follow, type FollowHooks, type PreyTrail, behindYou, carIntoTown, followMetro, followOnFoot, followPrey, followVan, leaveTrain, offTheTrain, rising, runFollow, runTailCar, runTrails, sayComing } from './follow';
import { CAR_EYE, BREAK, CORP, type Base, type Corp, type CorpHooks, type Road, corpGoal, crewByCar, deskOn, inHq, postOf as beatOf, release, runCorp, sendTo, spent as wornOut, startCorp } from './corp';
import { blameSomeone, blameable, runSpeedHunt, speedCaught, type Fix, type Speed, type SpeedHooks } from './speedHunt';
// The kernel and the other hackers live in their own modules (architecture review #4); everything that was public here still is.
export { BODIES, DAY, GRAB_HEIGHT, GRAB_RANGE, HUNTERS_PER_DISTRICT, PING, bedtime, bossOf, clock, dayOf, district, doorOf, eyesOn, grid, hour, huntersHere, inChase, inRestroom, note, npcInBed, onRoof, rankOf, rgrid, huntOn, roadsShut, roofs, runnerHidden, solidAt } from './simCore';
export { BODY, CHATTER, RIVALS, RIVAL_HANDLES, colourRivals, inkOn, rivalColour, rivalsLeft, type Rival, type RivalBody, type RoofLeg, type RoofMove } from './rivals';

// ---------- tuning ----------
export const START = 8 * 60; // day 1, 08:00
export const SURVIVE_DAYS = STORY_RULES.days;
// DAY: see simCore.ts.
/** Game minutes per real second at 1× speed: the one dial for how fast the whole city runs (decision 199: 8 → 4, calm like
 *  The Sims; a day is 6 real minutes). Rules count in game minutes, so turning it changes the pace, never the balance:
 *  don't derive a rule from it. Only looks that must last a set real time do (HACK_FLASH, hackFx.ts HACK_FADE). */
export const MIN_PER_SEC = 4;
export const SPEED = { runner: 1.32, npc: 0.88, patrol: 0.99, investigate: 1.21, chase: 1.1 }; // tiles per game minute (everyone +10%: decision 235)
/** In a chase everyone in it runs: you and every chasing hunter move this much faster (playtest feedback). */
export const CHASE_RUN = 1.25;
/** Game minutes for each need to drain from full to empty while awake. */
/** Thirst and hunger last twice as long as in decision 148 (decision 149: they went red too fast in real time); energy
 *  stays tied to the day/night cycle, so you still need a bed every night. */
export const DRAIN = { thirst: 30 * 60, hunger: 45 * 60, energy: 30 * 60 };
/** How fast this run's needs run down (1: as usual, 0: not at all, custom.ts). */
export const needsPace = (s: SimState) => { const c = rules(s); return c.needs ? c.needsRate / 100 : 0; };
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
/** What you lay hands on you walk right up to first (owner, Dec 2026): nobody drinks, reads or climbs in from across the pavement. */
export const TOUCH = 1.5;
const HANDS_ON: ReadonlySet<SpotKind> = new Set<SpotKind>(['fountain', 'bin', 'bench', 'board', 'clothes', 'clue', 'bags', 'line', 'subway', 'van']);
export const DISGUISED_RANGE = 13; // hunters only notice a disguised runner this close
/** Once hunters know your outfit (a hunter saw you, or a local described you), they pick it out this much farther away, until you change clothes. */
export const OUTFIT = { known: 1.15 };
export const MEMORY = 240; // game minutes an NPC remembers you
/** Key shards a run asks for, and has hidden in the city. */
export const CLUES = STORY_RULES.keyShards;
/** Radius of the rumoured area drawn around each clue (doubled from 24: playtest feedback). */
export const CLUE_HINT = 48;
// HUNTERS_PER_DISTRICT: see simCore.ts.
/** Suspicion a hunter loses per game minute while they see nothing odd. What makes it grow is the table in odd.ts (decision 320). */
export const SUSPICION = { decay: 8 };
/** How long (game minutes) a hunter keeps at the spot where they last saw you do something odd. */
export const SAW = { look: 45 };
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
export const MOB = { chance: 0.1, perStar: 0.1, joiners: 2, delay: 12, lasts: 120, rebalanceEvery: 120, /** Between two who come in by the same road. */ behind: 2 };
/** Game minutes a chasing hunter keeps searching around where they last saw you. */
export const CHASE_SEARCH = 60;
/** Each wanted star makes hunters see further and move faster by these fractions. */
export const WANTED_BOOST = { sight: 0.1, speed: 0.03 };
/** Game minutes a chase must run before a hunter can grab you: the warning window. */
export const GRAB_AFTER = 3;
// GRAB_RANGE: see simCore.ts.
/** Calm game minutes before a wanted star drops. */
export const WANTED_DECAY = 120;
/** Hunters learn your tricks: the disguised notice range grows this much per day. */
export const DAILY_SHARPEN = 0.02;
/** Game minutes on the road between districts. */
export const TRAVEL_MIN: Record<TravelMode, number> = { walk: 30, lift: 15, subway: 10, van: 40 };
/** Delays (game minutes after you arrive) before a trace brings a hunter to your arrival point. */
export const TRACE_DELAY = { seen: 5, crime: 45, transitLog: 30, driverTalks: 60 };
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
  cool: { tap: 180, dryer: 60, swap: 24 * 60, sink: 120, order: 120, jack: 12 * 60, ride: ROOF.cableCool,
    snack: 180, trays: 180, restroom: 120, ticket: 12 * 60, bread: 24 * 60, shoplift: 24 * 60, unpeg: 12 * 60, jacket: 24 * 60, play: 24 * 60, records: 24 * 60 } as Partial<Record<SpotVerb, number>>,
  /** Chance per ★ a shopkeeper recognises you while you browse, and calls it in. */
  browseRecognise: 0.2,
  /** Naps last at most this long before staff wake you. */
  napMax: 120,
  /** A restroom's door gets a knock after this long; standing at a magazine rack is over after this long. */
  restroomMax: 20, magazinesMax: 15,
};
/** What the pieces of a room feed you (decision 223). */
export const FOOD = { snack: 20, trays: 25, bread: 35 };
/** Closed places (decision 223). `grace`: minutes to leave once they close; stay longer and you are locked in. `alarm`:
 *  minutes in a closed place before a hunter comes to look. `ajar`: a hunter this close (tiles) to a door you picked looks
 *  inside, once. `window`: how close to the glass a hunter sees you in the window seat. */
export const CLOSED = { grace: 10, alarm: 60, ajar: 7, window: 8 };
/** Café leftovers: serving hours [from, to) (fractional hours: 19:00–22:45) and how much they fill you. */
export const LEFTOVERS = { from: 19, to: 22.75, food: 35 };
/** Shops let you use the tap in the back during opening hours. */
export const SHOP_HOURS = { from: 7, to: 21 };
/** Idle actions: energy per game hour, how much slower thirst and hunger drain, how long before nobody finds you odd any
 *  more, and how long you may sit at a café table during opening hours before the server needs it back. */
export const IDLE = { gain: 3, drain: 0.85, calm: 10, tableMax: 90 };
/** Quiet moments (QA feedback: drama needs calm between the peaks). Laying low (any idle action, calm for IDLE.calm min)
 *  cools wanted stars `layLow`× as fast. */
export const CHILL = { layLow: 2 };
/** Fast forward, the only one: the key's, and a night's asleep somewhere safe (45 real seconds). Nothing else speeds the
 *  clock up by itself but a trip between districts (decision 306). */
export const FAST_FF = 3;
/** Asleep where no hunter can see or wake you: a couch, a safehouse, a shelter bed, or a dumpster with the lid shut. */
export const safeAsleep = (s: SimState) => !!s.runner.sleep && (s.runner.sleep.quality === 'couch' || s.runner.hiding);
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
/** The shelter's hours for beds and soup [from, to) (wrapping past midnight) and what they give; when places open is in places.ts. */
export const ROOMS = {
  shelter: { beds: [20, 8], soup: [[11, 14.75], [18, 20.5]] as [number, number][], food: 50, soupEvery: 360 },
} as const;
/** The clock as a fractional hour (13.5 = 13:30). */
const hourF = (tm: number) => (((tm / 60) % 24) + 24) % 24;
const fmtH = (h: number) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
/** Serving now? Soup at the shelter and café leftovers. */
export const serving = (s: SimState, verb: 'soup' | 'leftovers') =>
  verb === 'soup' ? ROOMS.shelter.soup.some((w) => within(hourF(s.t), w)) : within(hourF(s.t), [LEFTOVERS.from, LEFTOVERS.to]);
/** Conversations run on by themselves (decision 209): a bubble every `every` game minutes, each with the day's luck and
 *  risk, until you tap for the next step or move. How many "no"s someone puts up with (by mood), how long a talk that has
 *  gone quiet lasts, and how far you may stray. */
export const PATIENCE: Record<Mood, number> = { friendly: 3, neutral: 2, tired: 1, busy: 1, suspicious: 1, hostile: 0, loyal: 99 };
export const TALK = { every: 12 };
export const TALK_IDLE = 90;
/** Chance that a bubble that lands still annoys them: costs patience instead of winning ♥. */
export const CHAT_ANNOY: Record<Mood, number> = { friendly: 0.12, neutral: 0.22, tired: 0.3, busy: 0.3, suspicious: 0.35, hostile: 1, loyal: 0 };
/** Someone busy or suspicious: the chance they warm up, and for how long they then act like anyone else (game minutes). */
export const WARM = { odds: 0.15, lasts: 240 };
/** Sharing (one thing per chat): the chance it is the thing they give first (water from a stranger, food from a friend),
 *  how often a stranger and somebody you warmed up agree (friends always do), and the game minutes before the same
 *  person shares again (`retry` after a no). */
export const SHARE = { first: 0.7, yes: { stranger: 0.15, warm: 0.65 }, again: 240, retry: 60, food: 45, water: 70 };
/** A couch or a ride is strong: the same person does it once in this many game minutes. */
export const BIG_AGAIN = 480;
/** How long somebody stays hostile (game minutes). */
export const HOSTILE_MINUTES = 480;
/** A loyal friend keeps an eye out: the chance a line of the chat tells you which way the nearest hunter is, how long the
 *  same person then has nothing new to say about it, and how long they point (game minutes). */
export const LOOKOUT = { odds: 0.35, again: 60, points: 10 };
/** Hearts a couch or a lift takes. */
export const FRIEND = 2;
/** People out with a laundry bag (laundry.ts): how often they let you swap a look, how long till they carry one again
 *  (`tells`: the chance they describe your new look to the hunters, `after`: this many minutes later. `retry`: till they would think about it again after a no), and their hours. */
export const BAG = { tells: 0.25, after: [20, 60] as [number, number], yes: 0.85, again: 480, retry: 60, hours: [7, 22] as [number, number] };
/** A need this full wants nothing more: that step is skipped. */
export const NEED_OK = 85;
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
export const TAIL = { grow: 30, speed: 1.265, clear: 10, lost: 4, back: 20, cap: 90 };
/** Empty streets at night (playtest feedback): hunters grow sure of anyone they see up to this much faster at full dark;
 *  near a fresh ping it takes two locals in sight, not one, to hide you, and the ping stays fresh for `LONE.nightWindow` min. */
export const NIGHT_SUSPICION = 0.4;
/** A lone night walker (owner QA, Dec 2026): after dark (`dark`: night ≥ this), a hunter who notices you while you are
 *  the only person in their sight is half sure at once and tails you (same rules as `TAIL`, no ping needed). Stay calm for
 *  `TAIL.clear` minutes and they let you go and won't tail you again for `cooldown` minutes. Fewer than `crowd` others in
 *  their sight counts as alone. */
export const LONE_NIGHT = { dark: 0.5, crowd: 1, cooldown: 90 };
// PING (decision 149) lives in simCore.ts, with DAY, HUNTERS_PER_DISTRICT and GRAB_RANGE: rivals.ts needs them too.
// RIVALS, BODY, CHATTER and the other hackers live in rivals.ts.
/** A walk to a couch, a safehouse or a friend's car (see SimState.escort). */
export type Escort = { npc: number | null; at: Pos; since: number; lift?: number; /** Where a friend's bag is (bagSwap.ts), or the camera tapes (tapes.ts). */ bag?: true; tapes?: true };
/** Stray this far from whoever you were walking with and the plan's off (one city block, tiles). */
export const GOAL_LEASH = 3 * SCALE;
/** This close to a remembered goal and the walk picks up again (tiles). */
export const GOAL_REACH = 3;
/** One-time skills (jokers.ts holds the table). You start with one random joker (plus a safehouse with the Safehouse key
 *  perk), and draft one of three after each clue; hold at most three (with a full hand the new one replaces an old one). */
export { type Joker, JOKERS, JOKER_INFO, buffOn, activeBuffs } from './jokers';
/** A safehouse is this many city blocks (3×3 cells) away. */
export const SAFEHOUSE_BLOCKS = [1, 3] as const;
export const HAND = 3;
/** Jokers you can hold (Deep pockets: 4). */
export const handSize = (s: SimState) => (s.perks?.includes('pockets') ? 4 : HAND) + (implant(s, 'cortex') ? 1 : 0);
/** Perk numbers (decision 94): Packed lunch keeps needs still this long; Burner jokers recharge this long after use. */
/** `alibi`: game minutes the hunter who believed you looks away. `sprint`: how much longer Spring soles let you sprint. */
export const PERK_TUNING = { jokerRecharge: 360, alibi: 40, sprint: 2 };
export const JOKER_TIME = { reveal: 90, blackout: 45, smokeBlind: 4, decoyCalm: 45, scanReveal: 40, regen: 600 }; // regen covers one whole day-1 ping gap (decision 149)
/**
 * Jokers keep their worth as the days get harder (decision 105): from day 3 on, the timed ones
 * (radio tap, decoy calm, smoke blindness, the tracer's radio sweep) last this much longer per day.
 * Blackout and the safehouse already hold their worth (measured with scripts/joker-days.ts).
 */
export const JOKER_SCALE: Record<'reveal' | 'decoy' | 'smoke' | 'scan', number> = { reveal: 0.6, decoy: 1, smoke: 1, scan: 1 };
export const jokerDayK = (s: SimState, j: keyof typeof JOKER_SCALE) => 1 + JOKER_SCALE[j] * Math.max(0, dayOf(s.t) - 2);

export type Role = 'worker' | 'cleaner' | 'visitor' | 'local';
export type Look = Role | 'hacker';
export type Mood = 'friendly' | 'neutral' | 'busy' | 'tired' | 'suspicious' | 'hostile' | 'loyal';
export const MOOD_ICON: Record<Mood, string> = { friendly: '🙂', neutral: '😐', busy: '⏳', tired: '😴', suspicious: '🤨', hostile: '😠', loyal: '😍' };
export type Need = 'thirst' | 'hunger' | 'energy';
export type TravelMode = 'walk' | 'lift' | 'subway' | 'van';

export type NpcVerb = 'chat' | 'explain' | 'code' | 'share' | 'couch' | 'bag' | 'lift' | 'trade';
export type SpotKind = 'fountain' | 'bin' | 'bench' | 'park' | 'clue' | 'exit' | 'gate' | 'subway' | 'van' | 'fence' | 'phone' | 'board' | 'clothes' | 'cafe' | 'shop' | 'cafeIn' | 'laundry' | 'library' | 'shelter'
  /** A car parked at the curb (traffic.ts): the action names it by `veh`. */
  | 'traffic'
  /** Roofs (decision 174). */
  | 'ladder' | 'cable' | 'den'
  /** Laundry bags left at a drop-off (laundry.ts). */
  | 'bags'
  /** Washing lines in the yards (washline.ts). */
  | 'line'
  /** The camera tapes in the hunters' HQ (tapes.ts). */
  | 'tapes'
  /** Street test (street.ts): a place where your outfit has a part to play. */
  | 'part';
export type SpotVerb = 'drink' | 'search' | 'sleep' | 'pickup' | 'leave' | 'go' | 'hop' | 'hide' | 'tip' | 'read' | 'swap' | 'leftovers' | 'tap'
  /** The pieces of a room (places.ts), and the lock of a closed one. */
  | 'shoplift' | 'snack' | 'watch' | 'restroom' | 'ticket' | 'play' | 'bread' | 'trays' | 'jacket' | 'crowd' | 'records' | 'picklock'
  | 'browse' | 'dryer' | 'nap' | 'news' | 'soup' | 'bed' | 'sink' | 'order' | 'sit' | 'relax' | 'jack' | 'pick'
  | 'climb' | 'descend' | 'ride'
  /** Walk off with a laundry bag that stands there. */
  | 'take'
  /** Take somebody's washing off the line. */
  | 'unpeg'
  /** Set off a parked car's alarm. */
  | 'alarm'
  /** Take the camera tapes off their shelf. */
  | 'tapes'
  /** Street test (street.ts): act the part of your outfit. */
  | 'act';
/** What you can do up on a roof (decision 174), besides sleeping in a den; everything else waits until you climb down. */
export const ROOF_VERBS = new Set<SpotVerb>(['descend', 'ride']);
/** Moves between levels: you travel from the action's spot to its landing while it runs. */
export const MOVE_VERBS = new Set<SpotVerb>(['climb', 'descend', 'ride']);
/** Idle actions (playtest feedback): you stay put until you do something else; a little rest, nothing odd about it. */
export const IDLE_VERBS = new Set<SpotVerb>(['sit', 'relax', 'browse', 'act', 'watch', 'restroom', 'crowd']);
export type Action =
  | { kind: 'walk'; to: Pos }
  | { kind: 'npc'; npc: number; verb: NpcVerb; dest?: number }
  | { kind: 'spot'; at: Pos; spot: SpotKind; verb: SpotVerb; dest?: number; land?: Pos; veh?: number; act?: PartAct; piece?: PieceId; /** On a ladder: turned round halfway; told to wait for room. */ back?: boolean; told?: boolean }
  /** Lift the keycard off an elite hunter's belt (decision 170). */
  | { kind: 'lift'; hunter: number; verb: 'pick' };

export const VERB_LABEL: Record<NpcVerb | SpotVerb, string> = localize({
  chat: 'Chat', explain: 'Explain yourself', code: 'Ask about the bag', share: 'Share', couch: 'Stay on their couch', bag: 'Swap look', lift: 'Get a lift',
  drink: 'Drink', search: 'Search for scraps', sleep: 'Sleep', pickup: 'Recover shard', leave: 'Through the backdoor', go: 'Go',
  hop: 'Hop over', hide: 'Hide inside', tip: 'Call in a fake tip', read: 'Read the notices', swap: 'Grab new clothes', leftovers: 'Ask for leftovers', tap: 'Use the back tap',
  browse: 'Browse', dryer: 'Raid the dryers', nap: 'Nap in a corner', news: 'Read the papers', soup: 'Get soup', bed: 'Take a bed',
  sink: 'Drink at the sink', order: 'Ask for water', sit: 'Sit down', relax: 'Relax',
  jack: 'Jack in', pick: 'Lift the keycard',
  climb: 'Climb up', descend: 'Climb down', ride: 'Ride the cable',
  take: 'Take a laundry bag', unpeg: 'Steal the washing',
  alarm: 'Hack the car alarm', act: 'Act the part',
  snack: 'Pocket a snack', watch: 'Watch the street', restroom: 'Lock yourself in', ticket: 'Take a lost ticket', play: 'Play on', bread: 'Take a loaf', trays: 'Clear a tray',
  shoplift: 'Steal an outfit', jacket: 'Steal the jacket', crowd: 'Blend into the crowd', records: 'Lose your file', picklock: 'Pick the lock',
  trade: `Trade a ${CAT.joker.one}`, tapes: 'Steal the tapes',
});
/** Game minutes each step takes (4 are one real second). A big step (`hide`, `go`, `sleep`, `nap`, `bed`, `couch`, `lift`,
 *  a deal) takes at least that second, so walking away inside it undoes it (decision 209). `jack` is one of its three. */
export const DURATION: Record<NpcVerb | SpotVerb, number> = {
  chat: 4, explain: 2, code: 2, share: 5, couch: 5, bag: 6, lift: 5, drink: 5, search: 12, sleep: 4, pickup: 3, leave: 1, go: 4,
  hop: 1, hide: 4, tip: 4, read: 6, swap: 6, leftovers: 6, tap: 5,
  browse: 0, dryer: 8, nap: 4, news: 10, soup: 10, bed: 4, sink: 4, order: 6, sit: 0, relax: 0,
  jack: 12, pick: 24, trade: 2,
  climb: ROOF.climb, descend: ROOF.climb, ride: 1,
  take: 6, unpeg: 6,
  alarm: 1, act: 0,
  snack: 5, watch: 0, restroom: 0, ticket: 5, play: 12, bread: 5, trays: 8, shoplift: 6, jacket: 6, crowd: 0, records: 30, picklock: 10, tapes: 16,
};
/** Chance a bubble of small talk lands, by mood. */
export const ODDS: Record<'chat', Record<Mood, number>> = {
  chat: { friendly: 0.85, neutral: 0.6, tired: 0.4, busy: 0.6, suspicious: 0.6, hostile: 0, loyal: 1 },
};

/** `blocked`: game minutes stood in front of someone in the way (solid people, see BODIES). */
export type Mover = { pos: Pos; path: Pos[]; progress: number; blocked?: number; jam?: number;
  /** Drawn this far beside the tiles (at the start and the end of the step under way): on the exact line a stick pushes. */
  drift?: [Pos, Pos] };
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
  /** Runs a room, or a café's terrace: where they stand and when (places.ts). */
  /** `step`: the doorstep where they open and lock up (none for a place that never closes); `lead`: minutes to walk there from
   *  home; `spots`: where in their own room they work, the post first (none on a terrace). */
  staff?: { job: Job; post: Pos; shift: Hours; step?: Pos; lead: number; spots?: Pos[] };
  /** Already passed you a shard rumour this run. */
  tipped?: boolean;
  /** What they did for you this run (rumours, food, water, a couch, a lift): a contact's card remembers it. */
  favours?: Favours;
  /** New Game+ (decision 151): sided with the corp. Wary of you for good, unless you win them over. */
  informant?: boolean;
  /** The district's fixer (decisions 170, 225): takes one of your hacks and gives back a surprise. */
  fixer?: boolean;
  /** Warmed up although they were busy or suspicious: until then they act like anyone else. */
  warmUntil?: number;
  /** They shared (or said no to it): not again before this. */
  favourAt?: number;
  /** They hosted or drove you: not again before this. */
  bigAt?: number;
  /** Loyal: when they can next tell you where they saw a hunter. */
  lookoutAt?: number;
  /** When something odd or criminal you do can next cost you a heart with them (SHAME). */
  shamedAt?: number;
  /** Their washday (laundry.ts), and when they would swap a look out of their bag (again). */
  laundry?: Washday; bagUntil?: number;
  /** Before this they don't ask who you are again (cover.ts). */
  coverAt?: number;
  /** They asked you for a favour: from when on they ask again (bagSwap.ts). Only doing it makes them loyal. */
  asked?: number; favour?: Favour;
  /** Gone in at their own door by day, from and until when (tail.ts). */
  inside?: [number, number];
  /** Behind their own front door as far as the street knows, and going through it right now (homes.ts). */
  indoors?: boolean; through?: Through;
  /** Calling out to you at a hunter's check until then (cover.ts): they stand and face you. */
  greetsUntil?: number;
  /** The day a chat with them last paid XP (once a day each). */
  xpDay?: number;
  /** Staring at a car alarm you set off (traffic): until when, and where. They see nothing else meanwhile. */
  gawk?: { at: Pos; until: number };
};
export type Hunter = Mover & {
  id: number; district: number; mode: 'patrol' | 'investigate' | 'chase'; target: Pos | null; suspicion: number;
  /** How long they have watched you run or climb in clothes they don't know (game minutes; odd.ts, `EASED`). */
  watched?: number;
  repathAt: number; giveUpAt: number; chaseStart: number; chaseUntil: number; blindUntil: number;
  /** Your friend's drone follows them until then (tail.ts): you see them through the walls. */
  tailUntil?: number;
  /** Reeling from a grab you broke (💥 grip breaker, ☠ Lazarus loop): no grab until then. */
  reelUntil?: number;
  /** Waiting until then where you have to come out of a corner of the map (decision 322). */
  waitUntil?: number;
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
  /** They see you and are after you or want to make sure: their head follows you (decision 320). */
  eyes?: boolean;
  /** Coming up the metro stairs after you (follow.ts). */
  rise?: { from: Pos; to: Pos; t0: number; until: number };
  /** After another hacker (decision 154): which one (a Rival id). Chasing you always comes first. */
  prey?: number;
  /** Chase memory (QA notes): whether they saw you last tick, and when a radio responder last re-aimed. */
  saw?: boolean; aimAt?: number;
  /** Tailing a lone figure in the pinged area (decision 176): since when, and when they last had them in sight. `night`:
   *  tailing a lone night walker (LONE_NIGHT), no ping involved. */
  tail?: { since: number; seenAt: number; night?: boolean };
  /** No tailing a lone night walker again before this game minute (LONE_NIGHT.cooldown). */
  nightTailAfter?: number;
  /** The ping (its time) after which this hunter already tailed someone and let them go. */
  tailedPing?: number;
  /** Their part in a hunt after losing you (decision 176): pursuer, flank, block, cutoff or search. */
  role?: HuntRole;
  /** Checking the hiding places between two close pings (comb.ts): the one they are on (its place in the list), and since when
   *  they have been looking into it. */
  comb?: { stop: number; since?: number; /** You have heard them at your door. */ told?: boolean; /** Somebody they look at on the way (Comb.seen names them), since when, and when they let them go. */ face?: { who: string; since?: number; late: number } };
  /** On the way into a place to look round, or in there doing it (lookin.ts). */
  lookIn?: LookIn;
  /** They have just looked into a place: no other door on a hunch before this game minute. */
  doorsAgain?: number;
  /** Still running for a moment after the chase turned into a search (decision 176): until this game minute. */
  runUntil?: number;
  /** Their own sprint (decision 211): on now, the breath left, out of it until it recovers, and getting it back slower for having run dry. */
  sprint?: boolean; breath?: number; winded?: boolean; dry?: boolean;
  /** A smart runner waiting until they are rested (stamina.ts `needsRest`). */
  rest?: boolean;
  /** In a chase: on the sprint that opens it or the one up close (stamina.ts `dashes`), and whether they are really close. */
  chasing?: { dash: boolean; close: boolean } | null;
  /** Today's elite (decision 170): a keycard on the belt, there to be lifted. */
  card?: boolean;
  /** Roofs (decision 174): the level they're on (1 a roof), the level of their target, the ladder they're heading for,
   *  and a climb under way. */
  z?: 0 | 1; tz?: 0 | 1;
  via?: { at: Pos; land: Pos; z: 0 | 1 } | null;
  climb?: { from: Pos; to: Pos; z: 0 | 1; t0: number; until: number } | null;
  /** The HQ (corp.ts). `post`: the district they patrol, also while they are away from it. `op`: the operator. `base`: inside the HQ,
   *  and why. `road`: between two districts (then `district` is -1). `holds`: another hacker in their grip (a Rival id). `needs`:
   *  what they run on (0 to 100). `still`: sitting there, eyes on what is before them. */
  post?: number; op?: boolean; base?: Base; road?: Road; holds?: number; needs?: { hunger: number; energy: number }; still?: boolean;
  /** Street test (street.ts). A check under way: since when, when they last had you in range, and the first thing that did
   *  not belong. When they check again after a slip, until when they do not watch you after a passed check (an opening),
   *  and what gave you away, for the sign over their head. */
  check?: { since: number; seenAt: number; slip?: Slip; /** Somebody spoke up for you (cover.ts); `hunter`: what this one says to it. */ known?: { hunter: string | null }; /** Whether they are on their way. */ help?: boolean }; recheckAt?: number; openUntil?: number; slip?: { k: Slip; until: number };
};
export type Runner = Mover & {
  look: Look; needs: Record<Need, number>; queue: Action[];
  current: { action: Action; left: number; of?: number } | null;
  sleep: null | { quality: 'rough' | 'couch'; since?: number; until?: number };
  /** Sitting, relaxing or browsing: stays put till you do something else (playtest feedback). */
  idle?: { verb: SpotVerb; spot: SpotKind; at: Pos; since: number; act?: PartAct; heard?: boolean; piece?: PieceId } | null;
  /** Curled up in a dumpster: out of sight until you do something else. */
  hiding: boolean;
  /** The dumpster you're in (the middle of its cell, tiles), and the edge you're peeking over (decision 173), if any. */
  bin?: Pos | null; peek?: BinSide | null;
  oocUntil: number; clues: number;
  /** What the odd thing you did was (for the debrief). */
  oocWhat?: string;
  /** What you just did that a hunter would wonder about: each looks at it once, on their next tick (`sizeUp`). `ran`: you were
   *  sprinting on their last one. */
  did?: Deed[]; ran?: boolean;
  /** When each need hit zero, or null while it's above zero. */
  emptySince: Record<Need, number | null>;
  /** Direct movement (owner, Dec 2026): the way the stick or keys push, in tiles (length 0..1 is how hard), or null. */
  drive?: Pos | null;
  /** How far off the pushed line the last steps put you, across it (tiles): keeps an angle true on the 8-way grid. */
  driveOff?: number;
  /** Going round something in the way (steer.ts): on which side, for which push, and where you have been since you last got
   *  further your way (that place first), so you never run back and forth in a dead end. */
  driveRound?: { u: Pos; side: number; been: Pos[] } | null;
  /** Sprint (decision 170): held by the player, the breath left (0..100), out of breath until it recovers, and getting it back slower for having run dry. */
  sprint?: boolean; breath?: number; winded?: boolean; dry?: boolean;
  /** Roofs (decision 174): 1 while you're up on a roof. `stun`: zapped by a drone, you can't move. */
  z?: 0 | 1; stun?: boolean;
};
export type Travel = { mode: TravelMode; from: number; to: number; depart: number; arrive: number; at: Pos;
  /** The paint of the van you hide in: the same one drives in at the other end. */
  paint?: number;
  /** Riding the metro's loop (decision 209): the stations in order, how many you have passed, and how it ends: you get
   *  off (`off`) or are thrown out (`caught`) at `to`. `trace`: someone saw you go down. `carried`: stops from earlier rides
   *  that still count; `boarded`: the check on the first leg is done.
   *  `free`: stops passed with a ticket, which nobody holds against you. */
  loop?: { order: number[]; i: number; passed: number; free?: number; start: number; carried?: number; boarded?: boolean; off?: boolean; caught?: boolean; trace?: { delay: number; why: string };
    /** A hunter is on this train and goes through it instead of the inspector (follow.ts): who. */ hunter?: number } };
/** Your ride on screen (owner QA, Dec 2026: "make vans, cars and metros actually animate drive their way to their goal,
 *  with real pathfinding and enter and leave animations"; traffic.ts RIDE): stepping in (or down the metro stairs), being
 *  driven along the streets in your vehicle, stepping out (or up the stairs). `to`: the district you're leaving for, null
 *  on the way in. `from` → `door`: the walk in; `door` → `from`: the step out. The driver of a lift gets in with you. */
export type Onboard = {
  mode: 'lift' | 'van' | 'subway'; phase: 'in' | 'drive' | 'out'; since: number; started: number;
  /** In a van: hunters were after you when it pulled out, and what became of that is settled (follow.ts). */
  chased?: boolean;
  /** Getting in or out of a van with hunters after you: no sneaking (stowaway.ts). */
  quick?: boolean;
  /** The van's paint: it is the same one at both ends. */
  paint?: number;
  /** An inspector threw you out: a hunter waits up there, so the way up is shown from the street. */
  thrown?: boolean;
  car?: number; to: number | null; from: Pos; door: Pos;
  driver?: number; driverFrom?: Pos; driverDoor?: Pos;
};
/** The run's case file: what happened, for the outro debrief. */
export type LogKind = 'spotted' | 'escaped' | 'ping' | 'called' | 'questioned' | 'tracked' | 'clue' | 'joker' | 'move' | 'couch' | 'empty' | 'end' | 'rumour' | 'rival' | 'door' | 'speed';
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
  /** Caught in a speedhunt that was after you: which of its pings it was on. */
  speed?: { ping: number; of: number };
};
/** A trail hunters can follow: at `knownAt` a hunter heads to `at` in district `d`. */
/** `mob`: a hunter from another district answering a radio call, heading for `target` (decision 95). */
export type Lead = { d: number; at: Pos; knownAt: number; why: string; mob?: boolean; /** The whole crew follows you (speedHunt.ts): how many arrive with this one. */ all?: number; target?: Pos };
/** A notification; `who` + `say` put a speech bubble over someone in the current district. */
export type Toast = { t: number; text: string; at?: Pos; who?: { kind: 'npc' | 'hunter' | 'rival' | 'walker' | 'guest'; id: number }; say?: string };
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
  /** Doors you picked, by room: open to you until the place opens, and whether a hunter has looked inside yet. */
  picked?: Record<string, { until: number; looked?: boolean }>;
  /** You are inside a closed place: which room, since when, whether you may still walk out (`grace`), whether the alarm went. */
  trespass?: { key: string; since: number; grace?: boolean; sent?: boolean } | null;
  /** A ticket from the machine: no ticket check on your next metro ride, until you get off, and a record of where it took you. */
  ticket?: boolean;
  /** Metro stops ridden and not forgotten yet, counted at `at`: see `stopsCarried`. */
  stops?: { n: number; at: number };
  /** The laundry bags standing at each district's drop-offs, by owner (laundry.ts), and when you left each district. */
  /** The last crime somebody reported, and who is about to describe your new look (BAG.tells). */
  crimeAt?: number; told?: { npc: number; d: number; look: Look; at: number } | null;
  laundry?: (number | null)[][]; leftAt?: Record<number, number>;
  /** The conversation you're in: that person stands still until you walk off, go quiet, or wear out their patience. */
  talk: null | { npc: number; patience: number; last: number; /** Patience they started with. */ max?: number;
    /** Chatting now: bubbles keep coming until you do something else. `cold`: they were busy or suspicious, the first one
     *  decides. `checked`: a hunter already let this chat pass once. */
    on?: boolean; cold?: boolean; checked?: boolean;
    /** They are pointing at where they saw a hunter, until then. */
    point?: { at: Pos; until: number } };
  /** The flow you are in (flow.ts): which thing, the steps you took on it, and whether it began in danger. */
  flow?: { key: string; done: string[]; danger: boolean; at: Pos } | null;
  /** Danger as you can see it (decision 209): since when a hunter's sign is up in your sight, and until when it counts. */
  danger?: { since?: number; until: number };
  /** The district your map pin is in: where a friend drives you. */
  pin?: number | null;
  /** Next ping time, whether you've been warned, the last ping's circle and a decoy for the next one. */
  ping: { next: number; warned: boolean; last: { d: number; at: Pos; r: number; t: number; lone?: boolean; /** It hit a decoy: where that stood. */ decoy?: Pos; /** Your Signal jammer did it. */ jammed?: boolean } | null;
    /** The last speedhunt ping, whoever it was after: the street shows it like any other. */
    speed?: PingMark & { decoy?: Pos; /** It was after somebody else, and you can't tell: it goes once you know (speedHunt.ts). */ sweep?: boolean; /** On this other hacker, and you know it. */ rival?: number };
    /** The last pings on you, oldest first (trail.ts). */
    trail?: PingMark[];
    /** Where you really stood when a ping last found you, and how many in a row found you there (`pingedTwice`). */
    hit?: { d: number; at: Pos; n: number };
    decoy: { d: number; at: Pos } | null; skipped?: number; /** Minutes the sweep has waited for a speedhunt to end. */ held?: number };
  /** Two pings close together: the search of that block under way (comb.ts). */
  comb?: Comb | null;
  /** When a hunter last looked into each place (lookin.ts), and the last night they came round to each shelter's beds. */
  lookedIn?: Record<string, number>; bedRounds?: Record<string, number>;
  /** The other hackers the corp is hunting, and their own dice (so they never reshuffle your run). Absent in old saves. */
  rivals?: Rival[]; rivalRng?: number;
  /** People crossing your district between roads out (owner, Dec 2026, transit.ts): passers-by and hunters heading off
   *  elsewhere. Drawn only; cleared when you leave. When the next passer-by comes, and a running count for their ids. */
  walkers?: Walker[]; walkerAt?: number; walkerSeq?: number;
  /** Room guests you tried to chat with, by district and id: when. */
  guestsAsked?: Record<string, number>;
  /** Cars, taxis, vans and bikes on your district's streets (owner QA, Dec 2026, traffic.ts): drawn and in the way, with
   *  their own dice. Cleared when you leave; filled again when you arrive. `honkAt`: the last honk near you (for sound). */
  traffic?: Traffic | null; honkAt?: number;
  /** Which paint of van stands at a van bay now (traffic.ts bayKey), where a ride of yours changed it: the one you came in stays there. */
  vans?: Record<string, number>;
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
  /** Hacks on their way (`queueUpload`): the first one uploads, the rest wait their turn. `left`: real seconds it still needs. */
  upload?: { queue: Joker[]; left: number };
  /** The last day Alibi chip talked you out of a chase, and Signal jammer misled a ping. */
  alibiDay?: number; jamDay?: number;
  /** Needs hold still until then. */
  fedUntil: number;
  /** Three jokers to pick one from (after a clue), or null. */
  draft: Joker[] | null;
  /** A trade with the fixer (decision 225): on the table, or already rolled and waiting for you to take it. Optional for older saves. */
  trade?: Trade | null;
  revealUntil: number;
  /** Since when you've stood still (🫣 optic camo); unset while you move or act. */
  stillSince?: number;
  /** Your scout drone in the air (🚁, decision 228): where it is over the street and how fast it goes (tiles, tiles a game minute), the way you push it (length 0..1) or the spot you sent it to. */
  scout?: Scout | null;
  /** Smoke bomb clouds on the streets (decision 175): hunters can't see into or through them while they're thick. Optional for older saves. */
  smoke?: SmokeCloud[];
  /** The last time a hunter spotted you (starts a chase): the UI flashes an alert. */
  spotted: { hunter: number; t: number } | null;
  /** A night at a host's place: their door (tile) and the house cell you sleep in. */
  stay: { npc: number | null; door: Pos; house: Pos; since: number; /** Where you stood in there before you turned in, and the way to the sofa from there (bugHunt.ts). */ from?: Pos; way?: Pos[]; /** All of their flat, two cells each way from `house`. */ flat?: boolean } | null;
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
  chase: { since: number; near: number; why: string[]; lead?: string; doing?: string; /** They have called out that you ran into a corner. */ corner?: boolean } | null;
  /** Hunters who chased you out of a district, on their way after you; and those after another hacker (follow.ts). */
  follow?: Follow | null; trails?: PreyTrail[];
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
  /** Which night the player was first told why a hunter tails a lone night walker (LONE_NIGHT). */
  loneNightSaid?: number;
  /** A local about to call the corp (decision 103): who, and when they dial unless you get away. */
  /** `sure`: they saw a crime, and nothing you say changes that (cover.ts). */
  callWarn: { npc: number; d: number; until: number; sure?: true } | null;
  /** You are talking your way out of it (cover.ts, decision 335), and who speaks for you at the next check. */
  cover?: Cover | null; vouch?: Vouch | null;
  /** The one time somebody helps you at a check is used up; and who is on their way to do it (cover.ts). */
  helped?: true; coming?: { npc: number; until: number } | null;
  /** The favour a friend asked of you (bagSwap.ts), the last day somebody asked, and the clothes from it the corp has no file on. */
  errand?: Errand | null; tail?: Tail | null; bye?: Bye | null; /** The bug in a friend's home (bugHunt.ts). */ sweep?: Sweep | null; favourDay?: number; lastFavour?: Favour; unfiled?: Look | null;
  /** Or the camera tapes from the hunters' HQ (tapes.ts). */
  heist?: Heist | null;
  /** The last day somebody wondered who you are, by district. */
  nosy?: Record<number, number>;
  /** They called out to you just now and wait to hear who you are. */
  curious?: { npc: number; d: number; until: number };
  /** Whoever serves is on the way to your seat with a glass of water, since `since`. */
  serve?: { npc: number; at: Pos; since: number } | null;
  /** Last call to the corp per district (at most one per CALL.cooldown). */
  lastCall: Record<number, number>;
  /** When a local last reacted out loud to you (bubbles only). */
  reactAt?: number;
  /** The backdoor: where it is, and what you know of it (`doorLead`). `hint`, `r`: the search area, drawn once `known`; `found`:
   *  you have seen the door itself. `trail`: the district your false trail leads the lockdown to. `called`: the last countdown
   *  said out loud (hours). Runs saved before you had to look for it, and the street test, have only `d` and `at`. */
  exit: { d: number; at: Pos; hint?: Pos; r?: number; known?: boolean; found?: boolean; trail?: number; called?: number };
  /** What a notice board or the papers just told you: the city map opens on it once (decision 328), then it is gone. */
  notice?: Notice[];
  travel: Travel | null;
  leads: Lead[];
  /** A mob hunt in district `d` (decision 95): who came over, and when they split up again. */
  mob: { until: number; d: number; members: number[] } | null;
  /** Speedhunts (speedHunt.ts): the one on now, the one being prepared, and what the boss has left today. Absent in old saves. */
  speed?: Speed;
  /** The hunters' HQ, their car and who is in the cells (corp.ts). Absent in old saves and in tests of one hunter. */
  corp?: Corp;
  nextSpread: number;
  toasts: Toast[];
  result: null | { kind: 'win' | 'caught' | 'collapsed' | 'late'; text: string; by?: number };
  /** What acting your part is made of (street.ts, decisions 207, 208): checks, stale places, what the last one said. */
  street?: Street;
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


/** Shards this run asks for, and when the exit opens: per run, the usual ones unless its setup says otherwise. */
export const shardsNeeded = (s: SimState) => s.setup.shards ?? CLUES;
/** Days this run asks you to survive: the backdoor opens the morning after. */
export const runDays = (s: SimState) => s.setup.days ?? SURVIVE_DAYS;
const doorAt = (s: SimState) => s.setup.exitFrom ?? START + runDays(s) * DAY;
export const exitOpen = (s: SimState) => s.t >= doorAt(s);
/** When the exit opens after `days`, as players read it (in the current language). */
export const exitAt = (days = SURVIVE_DAYS) => t('08:00 on day {0}', days + 1);
/** Game minutes until the backdoor opens (0 once it has). */
export const doorIn = (s: SimState) => Math.max(0, doorAt(s) - s.t);
/** What the door does, for the end of a sentence: "opens in 20h", "is open now". */
export const doorWhen = (s: SimState) => (exitOpen(s) ? t('is open now') : t('opens in {0}', fmtLeft(doorIn(s))));
/** What you know of the backdoor: nothing yet, the area to search, or the door itself. */
export type DoorLead = 'lost' | 'signal' | 'found';
export const doorLead = (s: SimState): DoorLead =>
  s.exit.found || (!s.exit.hint && s.runner.clues >= shardsNeeded(s)) ? 'found' : s.exit.known ? 'signal' : 'lost';
/** Looking for the backdoor. `seen`: you find it once you stand this close (tiles) with a clear line to it. `call`: the hours
 *  before it opens at which the game says so. */
export const DOOR_HUNT = { seen: 24, call: [12, 3, 1] } as const;

// ---------- peeking out of a dumpster (decision 173) ----------
/** The four edges of a dumpster: 0 east (+x), 1 south (+y), 2 west (-x), 3 north (-y). */
export type BinSide = 0 | 1 | 2 | 3;
/** Peeking over a dumpster's edge. `half`/`reach`: the view (±40°, 24 tiles) from the edge's middle. `seen`: a hunter in
 *  front of that edge spots your head within this share of their usual sight; `notice`: and takes it for you within this
 *  share of their usual notice range. `holdMs`: a push held this long the same way (or pushed again once you're already
 *  peeking that way) climbs out over that edge. `light`: how far a stick must lean before it can climb you out. */
export const PEEK = { half: 0.7, reach: 24, seen: 0.45, notice: 0.6, holdMs: 450, light: 0.7 };
/** The dumpster's footprint in its cell (props.ts FOOT.dumpster), in cell units. */
/** Where a dumpster stands in its cell. */
export const BIN_FOOT = [0.23, 0.36, 0.9, 0.84] as const;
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
  if (r.sleep && side != null) wake(s, t('You got up.'));
  r.peek = side;
}
/** Climb out over edge `side` (or the one you're peeking over) and stand just outside it. */
export function climbOut(s: SimState, side?: BinSide | null) {
  const r = s.runner;
  if (!r.hiding || inputLocked(s) || s.result) return;
  leaveBin(s, side);
  toast(s, t('You climb out of the dumpster.'));
}
/** Out of the dumpster over edge `side`, the one you peek over, or the street's. */
function leaveBin(s: SimState, side?: BinSide | null) {
  const r = s.runner, sd = side ?? r.peek ?? (r.bin ? streetSide(s, r.bin) : null);
  if (r.bin && sd != null) {
    const e = binEdge(r.bin, sd), g = grid(s);
    r.pos = g.nearestWalkable({ x: Math.floor(e.o.x + e.n.x * 2.5), y: Math.floor(e.o.y + e.n.y * 2.5) });
    r.path = [];
  }
  noLid(s);
}
/** The edge of the dumpster at `bin` that faces open street (the first one that does), else east. */
export function streetSide(s: SimState, bin: Pos): BinSide {
  const c = cellOf(bin), rows = grid(s).rows;
  for (const sd of [1, 0, 2, 3] as BinSide[]) { const n = SIDE_DIR[sd]; if (rows[c.y + n.y]?.[c.x + n.x] === '.') return sd; }
  return 0;
}
function unhide(s: SimState) {
  noLid(s);
  toast(s, t('You climb out of the dumpster.'));
}
function noLid(s: SimState) {
  const r = s.runner;
  r.hiding = false; r.bin = null; r.peek = null; r.sleep = null;
  // A search you started from inside stops when you get out.
  if (r.current?.action.kind === 'spot' && r.current.action.verb === 'search') { r.current = null; r.queue = []; }
}
export const outOfCharacter = (s: SimState) => s.runner.look === 'hacker' || s.t < s.runner.oocUntil || onRoof(s);
/** Whether hunters check you now (street.ts), in place of suspicion by distance. Always in the street test. In the
 *  normal game: while your outfit still works and has something to do at this hour; else (at night, in hacker gear,
 *  known, seen doing something odd, asleep, on a roof) the old rules hold. */
export function checksOn(s: SimState): boolean {
  if (!s.street) return false;
  return bare(s) || (!s.runner.sleep && !s.travel && !outOfCharacter(s) && !outfitKnown(s) && !!partNow(grid(s), s.runner.look, s.t));
}
/** Speed multiplier from needs at zero. */
/** Light feet perk. */
/** Running from hunters: in a chase, or for a moment after it turned into a search (decision 176). */
export const runningOn = (s: SimState) => inChase(s) || s.t < (s.runOnUntil ?? 0);
/** You running, a sprint outside a chase included: what the run animation shows. */
export const runnerRuns = (s: SimState) => runningOn(s) || sprinting(s);
/** A hunter at chase pace: chasing, after another hacker, or carrying on for a moment after losing you. */
const atChasePace = (s: SimState, h: Hunter) => h.mode === 'chase' || h.prey !== undefined || s.t < (h.runUntil ?? 0);
/** A hunter running, a suspicious one's sprint included. */
export const hunterRuns = (s: SimState, h: Hunter) => atChasePace(s, h) || !!h.sprint;
const feet = (s: SimState) => (buffOn(s, 'adrenaline') ? JOKER_FX.adrenaline.speed : 1) * (runningOn(s) ? CHASE_RUN * (hasSet(s, 'runner', 2) ? 1.04 : 1) : 1) * (1 + skill(s, 'lungs')) * (implant(s, 'overclock') ? IMPLANT_FX.overclock.speed : 1) * (sprinting(s) ? SPRINT.speed : 1);
/** Sprint (decision 170): two thirds faster while your breath lasts (30% → 67%: decision 235). That is a runner's 180 steps a
 *  minute at the stride such a speed asks for (gait.ts). A runner draws eyes, and it costs energy. A full breath is
 *  half what it was (`lasts` 48 → 24 game minutes, 6 real seconds; decision 211); hunters have the same breath but sprint at their own pace, `hunter`.
 *  Whoever runs until they are out of breath gets it back at `dry` of the usual rate (decision 316), until it is full or they sprint again. */
export const SPRINT = { speed: 1.67, hunter: 1.3, lasts: 24, recover: 110, back: 30, dry: 0.9, notice: 1.25, energy: 2 };
type Lungs = { breath?: number; winded?: boolean; dry?: boolean };
/** Sprinting for `cost` breath, you and hunters alike. True the moment it runs out. */
function spendBreath(x: Lungs, cost: number): boolean {
  x.breath = Math.max(0, x.breath! - cost);
  x.dry = x.winded = x.breath <= 0;
  return x.winded;
}
/** Getting breath back, you and hunters alike. */
function catchBreath(x: Lungs, max: number, dt: number, k = 1) {
  x.breath = Math.min(max, x.breath! + (100 / SPRINT.recover) * (x.dry ? SPRINT.dry : 1) * k * dt);
  if (x.winded && x.breath >= SPRINT.back) x.winded = false;
  if (x.breath >= max) x.dry = false;
}
export const breathMax = (s: SimState) => 100 * (1 + skill(s, 'wind')) * (buffOn(s, 'springs') ? JOKER_FX.springs.breath : 1);
export const sprinting = (s: SimState) => { const r = s.runner; return !!r.sprint && !r.winded && (r.breath ?? 100) > 0 && !r.sleep && !r.current && !r.idle && !r.hiding && !s.travel && !(s.escort && s.escort.npc !== null); };
/** Hold or let go of sprint. */
export function setSprint(s: SimState, on: boolean) { s.runner.sprint = on; }
function runBreath(s: SimState, dt: number) {
  const r = s.runner, max = breathMax(s), moving = !!r.path.length || !!r.drive;
  if (r.breath === undefined) r.breath = max;
  if (sprinting(s) && moving) {
    const free = buffOn(s, 'adrenaline') || implant(s, 'overclock') || (huntOn(s) && implant(s, 'secondheart'));
    if (!bare(s)) r.needs.energy -= (100 / DRAIN.energy) * dt * (SPRINT.energy - 1) * needsPace(s);
    if (spendBreath(r, free ? 0 : (100 / SPRINT.lasts / (s.perks.includes('lightfeet') ? PERK_TUNING.sprint : 1)) * dt)) toast(s, t('😮‍💨 Out of breath.'));
  } else catchBreath(r, max, dt, buffOn(s, 'springs') ? JOKER_FX.springs.recover : 1);
}
/** Will you be out of a hunter's sight in a moment, the way you are going? `range`: how far they see; `on`: already sprinting. */
function slipsAway(s: SimState, from: Pos, z: 0 | 1, range: number, on: boolean): boolean {
  const { pos } = s.runner, v = s.rVel, min = on ? HUNTER_SPRINT.on : HUNTER_SPRINT.ahead;
  return !!v && !eyesOn(s, from, z, range, { x: pos.x + v.x * min, y: pos.y + v.y * min });
}
/** A hunter's sprint this tick (decision 211): their style decides (stamina.ts), their breath allows. */
function runHunterBreath(s: SimState, h: Hunter, sees: boolean, range: number, dt: number) {
  const max = 100, style = runStyle(h), r = s.runner;
  h.breath ??= max;
  // The street test keeps its own chase speed (STREET.run), and one after another hacker leaves you be.
  const can = !bare(s) && !h.climb && !h.winded && h.prey === undefined && h.path.length > 0 && !checking(s, h);
  h.rest = needsRest(style, h.breath / max, !!h.rest);
  const gap = dist(h.pos, r.pos), was = h.chasing;
  if (h.mode !== 'chase') h.chasing = null;
  else {
    const close = isClose(gap, sees, !!was?.close);
    h.chasing = { close, dash: !h.winded && dashes(!!was?.dash, !was || (close && !was.close), h.breath / max) };
  }
  h.sprint = can && wantsSprint(style, {
    mode: h.mode, role: h.role, sure: !!h.tail || h.suspicion >= HUNTER_SPRINT.sure, gap, dash: !!h.chasing?.dash, toGo: h.target ? dist(h.pos, h.target) : 0,
    sees, losing: !sees || slipsAway(s, h.pos, hz(h), range, !!h.sprint), breath: h.breath / max, resting: h.rest, on: !!h.sprint,
  });
  if (h.sprint) {
    if (spendBreath(h, (100 / SPRINT.lasts) * dt)) toast(s, '', h.pos, { kind: 'hunter', id: h.id }, line(s, h, [t('Hah… hah… hold on…'), t('Need… a second…')]));
  } else catchBreath(h, max, dt);
}
export const runnerSlow = (s: SimState) => (Object.keys(EMPTY_SLOW) as Need[]).reduce((m, k) => (s.runner.needs[k] <= 0 ? m * EMPTY_SLOW[k] : m), 1);
const emptyCount = (s: SimState) => (Object.keys(s.runner.needs) as Need[]).filter((k) => s.runner.needs[k] <= 0).length;

// ---------- setup ----------
/** Where somebody is if you only look now: wherever their day takes them, and at night behind their own door. */
function whereNow(s: SimState, g: Grid, n: Npc): Pos {
  const p = inCell(s, g, scheduleTarget(n, s.t));
  return nightFor(n, s.t) ? { ...doorOf(n) } : p;
}
function makeNpcs(s: SimState, d: number): Npc[] {
  const c = CITY[d], g = c.grid;
  const works = [...g.spots('O'), ...g.spots('W'), ...g.spots('i'), ...g.spots('l'), ...g.spots('y'), ...g.spots('z')], cafes = [...g.spots('C'), ...g.spots('c')], parks = [...g.spots('P'), ...g.spots('B')];
  const or = (a: Pos[], b: Pos[]) => (a.length ? a : b);
  // A front door of their own for everybody (homes.ts). Whoever works in a café takes the nearest, so they are in bed soon after closing.
  const free = [...frontDoors(c)], crew = cafeStaff(s, d, c.roles.length, free);
  const all = c.roles.map((role, id) => {
    const n: Npc = {
      id, district: d, role,
      home: { ...(free.shift()?.step ?? c.streets[id % c.streets.length]) },
      work: or(works, cafes)[id % or(works, cafes).length],
      cafe: or(cafes, c.streets)[id % or(cafes, c.streets).length],
      park: pick(s, or(parks, c.streets)),
      pos: { x: 0, y: 0 }, path: [], progress: 0, idleUntil: 0, affinity: 0, loyal: false,
      suspiciousUntil: 0, hostileUntil: 0, calledAt: -999, snubUntil: 0, memory: null,
      stock: { food: 0, water: 0, couch: 0 }, stockMax: { food: 0, water: 0, couch: 0 },
      ...newPerson(rngOf(s.rng0 * 31 + d * 977 + id * 7919)),
    };
    const roll = ([a, b]: readonly [number, number]) => a + Math.floor(rand(s) * (b - a + 1));
    n.stockMax = { food: roll(STOCK.food), water: roll(STOCK.water), couch: roll(STOCK.couch) };
    n.stock = { ...n.stockMax };
    n.pos = whereNow(s, g, n);
    return n;
  }).concat(crew);
  staffRooms(s, d, all);
  return all;
}
/** Where in the room each of them stands (cell units). */
const POST: Record<Exclude<Job, 'server'>, readonly [number, number]> = { barista: [0.44, 0.2], clerk: [0.7, 0.4], attendant: [0.5, 0.42], librarian: [0.56, 0.32], lecturer: [0.31, 0.44], volunteer: [0.75, 0.22] };
/** Works out a worker's doorstep and how long they walk to it. */
function setOff(n: Npc) {
  const w = n.staff!, d = CITY[n.district], c = roomCell(d.grid, w.post), k = c && placeAt(d, c);
  if (c && k && PLACES[k].hours[1] - PLACES[k].hours[0] !== 24) w.step = doorstep(d.grid, c);
  w.lead = Math.ceil(d.grid.path(doorOf(n), w.step ?? w.post).length / ROUTINE.pace);
  if (c) w.spots = workSpots(d.grid, c, w.post);
}
/** Up to three places to work in a room (indoor audit): the post, then the free tiles of the same room farthest from the ones
 *  before, all a few steps' walk from the post. The door cell is the customers'. Never right in front of a piece of furniture,
 *  where their body would take every tap meant for it. */
function workSpots(g: Grid, c: Pos, post: Pos): Pos[] {
  const out = [post], near: Pos[] = [], kind = g.places?.get(c.y * g.CW + c.x), f: Facing = doorFacing(g.rows, c.x, c.y) ?? [1, 0];
  // On screen, in cells: a body is 0.2 wide and reaches from 0.08 to 0.36 over its feet (hit.ts offBody).
  const things = (kind ? PLACES[kind].pieces : []).filter((id) => id !== 'floor').map((id) => { const [x0, y0, x1, y1] = boxOf(id, f), u = c.x + (x0 + x1) / 2, v = c.y + (y0 + y1) / 2; return { x: (u - v) / 2, y: (u + v) / 4 - PIECES[id].box[4] * 0.1 }; });
  const hides = (p: Pos) => { const u = (p.x + 0.5) / SCALE, v = (p.y + 0.5) / SCALE, x = (u - v) / 2, y = (u + v) / 4; return things.some((q) => Math.abs(q.x - x) < 0.11 && q.y < y - 0.02 && q.y > y - 0.42); };
  for (let y = c.y * SCALE; y < (c.y + 1) * SCALE; y++) for (let x = c.x * SCALE; x < (c.x + 1) * SCALE; x++) {
    const p = { x, y }, d = dist(p, post);
    if (d >= 1.5 && d <= 3.5 && g.walkable(p) && !guestSeat(g, p) && !hides(p) && g.path(post, p).length <= 4) near.push(p);
  }
  while (out.length < 3 && near.length) {
    const gap = (p: Pos) => Math.min(...out.map((q) => dist(p, q))), best = near.reduce((a, p) => (gap(p) > gap(a) ? p : a));
    if (gap(best) < 1.5) break;
    out.push(best);
  }
  return out;
}
/** Where a worker is at `tm` if you only look now: at home, somewhere on the walk to work, at the door or at their post. */
function onTheWay(n: Npc, tm: number): Pos {
  const w = n.staff!, to = scheduleTarget(n, tm), left = (((w.shift[0] * 60 - tm) % DAY) + DAY) % DAY - ROUTINE.early;
  if (!working(n, tm)) return { ...doorOf(n) };
  if (onShift(n, tm) || left <= 0) return { ...to };
  const p = CITY[n.district].grid.path(doorOf(n), to);
  return { ...(p[Math.max(0, p.length - 1 - Math.floor(left * ROUTINE.pace))] ?? to) };
}
const postOf = (g: Grid, c: Pos, job: Exclude<Job, 'server'>): Pos => {
  const own = PLACES[g.places?.get(c.y * g.CW + c.x) ?? 'shop'].post, f = doorFacing(g.rows, c.x, c.y), [x, y] = own && f ? turn(own[0], own[1], f) : POST[job];
  return g.nearestWalkable({ x: Math.floor((c.x + x) * SCALE), y: Math.floor((c.y + y) * SCALE) });
};
/** Every shop, laundromat, library and shelter is run by one of the residents (decision 223): nobody is added to the crowd,
 *  and no dice of the run's own are used. */
function staffRooms(s: SimState, d: number, all: Npc[]) {
  const g = CITY[d].grid, free = all.filter((n) => !n.staff);
  // Whoever lives closest, office workers before locals when it is about the same: a short walk to work and back.
  const order = (n: Npc, c: Pos) => (n.role === 'worker' ? 0 : n.role === 'local' ? 1 : 2) * 90 + dist(n.home, centre(c));
  for (const cell of ['i', 'l', 'y', 'z'] as const) for (const c of g.cells(cell)) {
    const n = free.reduce<Npc | null>((a, b) => (!a || order(b, c) < order(a, c) ? b : a), null), kind = placeAt(CITY[d], c)!, job = PLACES[kind].job as Exclude<Job, 'server'>;
    if (!n) return;
    free.splice(free.indexOf(n), 1);
    const post = postOf(g, c, job);
    n.staff = { job, post, shift: shiftOf(kind), lead: 0 }; n.work = post; n.app.work = kind; setOff(n);
    n.pos = onTheWay(n, s.t);
  }
}
/** A barista inside every café, and a server on the terrace when the café opens onto one (playtest feedback). */
function cafeStaff(s: SimState, d: number, first: number, homes: FrontDoor[]): Npc[] {
  const g = CITY[d].grid, out: Npc[] = [];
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
      const id = first + out.length, inside = p.job === 'barista', post = inside ? postOf(g, p.cell, 'barista') : g.nearestWalkable(centre(p.cell));
      const shift = inside ? shiftOf(placeAt(CITY[d], cc)!) : CAFE_HOURS;
      const near = homes.length ? homes.reduce((a, b) => (dist(b.step, post) < dist(a.step, post) ? b : a)) : null;
      if (near) homes.splice(homes.indexOf(near), 1);
      const n: Npc = {
        id, district: d, role: 'worker', staff: { job: p.job, post, shift, lead: 0 },
        home: { ...(near?.step ?? post) }, work: post, cafe: post, park: post,
        pos: { ...post }, path: [], progress: 0, idleUntil: 0, affinity: 0, loyal: false,
        suspiciousUntil: 0, hostileUntil: 0, calledAt: -999, snubUntil: 0, memory: null,
        stock: { food: 1, water: 2, couch: 0 }, stockMax: { food: 1, water: 2, couch: 0 },
        ...newPerson(rngOf(s.rng0 * 31 + d * 977 + id * 7919)),
      };
      n.app.work = inside ? placeAt(CITY[d], cc)! : 'server'; setOff(n); n.pos = onTheWay(n, s.t);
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
  for (const h of s.hunters) if (h.district === d && onDuty(h) && ALLOWED[rankOf(h)].orders && (!best || rankOf(h) > rankOf(best))) best = h;
  return best;
}
/** A rookie's elite (by squad), for their radio lines. */
const leadOf = (s: SimState, h: Hunter) => (h.squad !== undefined && h.squad !== h.id ? s.hunters[h.squad] : undefined);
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
export const defaultSetup = (): RunSetup => ({ run: 1, keys: [...STARTER], mirror: false, start: 0, perks: [], nemesis: null, nemesisAt: 1, contacts: [], days: SURVIVE_DAYS, shards: CLUES });

export function newSim(seed = Date.now() % 1e9, setup: RunSetup = defaultSetup()): SimState {
  buildCity(setup.keys, setup.mirror, setup.layout, setup.hq);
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
  // Each clue is in a district of its own. Custom Mode may ask for more than one: then you have to travel.
  const ds = shuffled(s, CITY.map((c) => c.id)).slice(0, shardsNeeded(s));
  s.clues = ds.map((d) => {
    const gg = CITY[d].grid;
    // Never in a road-out pocket: walking in to pick it up would set you off for the next district.
    // Nor in a place that closes: a shard must not depend on opening hours.
    const shut = new Set([...CITY[d].places].filter(([, k]) => PLACES[k].hours[1] - PLACES[k].hours[0] !== 24).flatMap(([i]) => { const c = { x: i % gg.CW, y: Math.floor(i / gg.CW) }, q = roomDoorCell(gg.rows, c.x, c.y); return q ? [i, q.y * gg.CW + q.x] : [i]; }));
    const far = gg.FLOOR.filter((p) => gg.cellAt(p) !== 'G' && !shut.has(Math.floor(p.y / SCALE) * gg.CW + Math.floor(p.x / SCALE)) && (d !== st || dist(p, s.runner.pos) > 50));
    const at = pick(s, far);
    const a = rand(s) * Math.PI * 2, r = rand(s) * CLUE_HINT * 0.7;
    return { d, at, hint: { x: Math.round(at.x + Math.cos(a) * r), y: Math.round(at.y + Math.sin(a) * r) }, r: CLUE_HINT, known: false };
  });
  s.cooldown = { tip: 0, leftovers: 0, soup: 0 };
  s.used = {};
  s.talk = null;
  if (!rules(s).needs) s.runner.needs = { thirst: 100, hunger: 100, energy: 100 };
  s.ping = { next: s.t + PING.every * pingPace(s), warned: false, last: null, decoy: null };
  s.jokers = rules(s).hacks ? [pick(s, startHacks(s))] : [];
  s.jokerReady = {};
  s.jokerLive = {};
  s.fedUntil = 0;
  s.draft = null;
  s.trade = null;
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
  s.torchNight = -1; s.callWarn = null; s.cover = null; s.lastCall = {};
  const ed = pick(s, CITY.map((c) => c.id));
  // The backdoor hides like a shard: any free house wall, never in sight of where you start, and nobody tells you where.
  const at = pick(s, doorSpots(CITY[ed]).filter((p) => ed !== st || dist(p, s.runner.pos) > 50));
  s.exit = { d: ed, at, ...doorHint(s, at), known: false, found: false };
  s.wanted = 0;
  s.calmSince = s.t;
  s.travel = null;
  s.leads = [];
  s.mob = null; s.nextSpread = s.t + MOB.rebalanceEvery;
  s.toasts = [];
  s.result = null;
  applyPerks(s, setup.perks);
  if (setup.street) { dressStreet(s); return s; }
  startActing(s);
  makeRivals(s);
  s.rpg = newRpg(seed);
  dealContracts(s, 1);
  pickFixers(s);
  pickElite(s);
  startLaundry(s);
  if (setup.hq !== undefined) startCorp(s, setup.hq, newOperator(s));
  return s;
}
/** The operator: a name nobody else has, and the kit for the desk. */
function newOperator(s: SimState): Hunter {
  const h = newHunter(s, s.hunters.length, s.setup.hq!, { x: 0, y: 0 }), r = rngOf(s.rng0 * 23 + 5), taken = new Set(s.hunters.map((x) => x.name));
  for (let k = 0; taken.has(h.name) && k < 40; k++) h.name = hunterName(r);
  h.rank = ROOKIE; h.app = { ...h.app, kit: KIT_DESK };
  return h;
}
/** The search area round the backdoor, on dice of its own. */
function doorHint(s: SimState, at: Pos): { hint: Pos; r: number } {
  const k = rngOf((Math.imul(s.rng0, 0x85ebca6b) ^ 0xd00d) >>> 0), a = k() * Math.PI * 2, r = k() * CLUE_HINT * 0.7;
  return { hint: { x: Math.round(at.x + Math.cos(a) * r), y: Math.round(at.y + Math.sin(a) * r) }, r: CLUE_HINT };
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
    // a door facing away is only taken when there is no other, so it is on the side of the set's door frame.
    const d = dist(out, near) + (f[0] < 0 || f[1] < 0 ? 1e6 : 0);
    if (d < bd) { bd = d; best = { door, inside, out }; }
  }
  return best;
}
/** The hacks a run can start with. */
const startHacks = (s: SimState) => START_JOKERS.filter((j) => hackFits(rules(s), j));
/** Perks you brought into the run (decision 81). */
function applyPerks(s: SimState, perks: PerkKey[]) {
  s.perks = [...perks];
  const r = s.runner;
  if (perks.includes('bottle')) r.needs.hunger = 100;
  if (perks.includes('safehouse')) s.jokers.unshift('safehouse');
  if (perks.includes('burner')) s.jokers.push(pick(s, startHacks(s).filter((j) => !s.jokers.includes(j))));
  if (perks.includes('gobag')) r.look = pick(s, s.npcs).role;
}

// ---------- NPC schedules and moods ----------
/** Where an NPC wants to be at time t (Sims-like daily schedule). */
export function scheduleTarget(n: Npc, tm: number): Pos {
  const h = hour(tm);
  if (n.staff) {
    if (!working(n, tm)) return n.home;
    // They wait on the doorstep till it's time to open, and step out again to pull the shutters down and lock up.
    const left = (((n.staff.shift[1] * 60 - tm) % DAY) + DAY) % DAY;
    return n.staff.step && (!onShift(n, tm) || left <= ROUTINE.out) ? n.staff.step : n.staff.post;
  }
  const wash = within(h, BAG.hours) ? laundryGoal(n) : null;
  if (wash) return wash;
  if (h < 7 || h >= 22) return n.home;
  const streets = CITY[n.district].streets;
  // Nobody waits in front of a closed door: they spend that time in the park, and in the evening they go home.
  const open = (p: Pos) => { const k = placeAt(CITY[n.district], cellOf(p)); return !k || openAt(k, hourF(tm)) ? p : h >= 20 ? n.home : n.park; };
  const work = open(n.work), cafe = open(n.cafe);
  switch (n.role) {
    case 'worker': return h < 12 || (h >= 13 && h < 17) ? work : h < 13 || h < 19 ? cafe : n.home;
    case 'cleaner': return h < 20 ? streets[(Math.floor(tm / 45) + n.id * 3) % streets.length] : n.home;
    case 'visitor': return h < 11 ? cafe : h < 20 ? n.park : cafe;
    case 'local': return h < 10 ? cafe : h < 16 ? n.park : h < 19 ? cafe : n.home;
  }
}
/** Up to their ears in work, and in no mood to talk. Not whoever runs a room: talking to people is their job. */
const busy = (n: Npc, tm: number) => {
  if (n.staff) return false;
  const h = hour(tm);
  return (n.role === 'worker' && ((h >= 8 && h < 12) || (h >= 13 && h < 17)) && dist(n.pos, n.work) < 6) || (n.role === 'cleaner' && h >= 7 && h < 20);
};
export function mood(s: SimState, n: Npc): Mood {
  if (n.loyal) return 'loyal';
  if (n.hostileUntil > s.t) return 'hostile';
  if ((n.warmUntil ?? 0) > s.t && n.snubUntil <= s.t) return n.affinity >= 1 ? 'friendly' : 'neutral';
  if (n.suspiciousUntil > s.t || n.informant) return 'suspicious';
  const h = hour(s.t);
  if (n.snubUntil > s.t) return 'busy';
  const talking = s.talk?.npc === n.id;
  if (!talking && !working(n, s.t) && (h >= 22 || h < 6)) return 'tired';
  if (!talking && busy(n, s.t)) return 'busy';
  if (n.affinity >= 1) return 'friendly';
  return 'neutral';
}

/** Whether the mood rides over their head. Neutral and busy people keep it to themselves until they've stopped to
 *  talk with you (owner QA, Dec 2026): a street full of 😐 and ⏳ is noise. Any other mood is worth seeing. */
export function moodShown(s: SimState, n: Npc): boolean {
  const m = mood(s, n);
  return (m !== 'neutral' && m !== 'busy') || s.talk?.npc === n.id;
}

// ---------- runner actions ----------
/** A ride to another district, or a night behind a door (a couch, a safehouse), runs to its end: no order, stop or
 *  joker cuts it short (owner, Dec 2026). The walk there, a shelter bed and sleeping rough stay yours to break off. */
export const inputLocked = (s: SimState) => !!s.travel || !!s.onboard || (!!s.stay && !!s.runner.sleep) || !!s.runner.stun;
/** Do an action now: it replaces whatever you were doing (no queue). */
export function queue(s: SimState, a: Action) {
  const r = s.runner;
  if (inputLocked(s) || s.result) return;
  // The street test has two things to do besides walking: act your part and take the shard.
  if (bare(s) && (a.kind === 'npc' || a.kind === 'lift' || (a.kind === 'spot' && a.verb !== 'act' && a.verb !== 'pickup' && a.verb !== 'hop'))) return;
  // Already playing it right here: a second press changes nothing (it must not cost you a check).
  if (s.street && a.kind === 'spot' && a.verb === 'act' && !r.queue.length && r.idle?.act === a.act && eq(cellOf(a.at), cellOf(r.pos))) return;
  // Taps go to the level you're on (owner, decision 174): ladders are the way between.
  const upThere = a.kind === 'spot' && (a.spot === 'den' || ROOF_VERBS.has(a.verb));
  if (onRoof(s) ? a.kind !== 'walk' && !upThere : upThere) return;
  // On a ladder you turn round for a tap back where you came from; anything else, and all on a cable, waits till you are off it.
  if (traversal(s)) {
    const on = youOnIt(s);
    if (!on || a.kind !== 'walk' || (on.up ? islandAt(roofs(s), a.to) >= 0 : islandAt(roofs(s), a.to) !== on.ladder.island)) return;
    leaveFlow(s); turnRound(s); r.queue.push(a);
    return;
  }
  leaveFlow(s);
  // From inside the dumpster you can dig through it without climbing out (decision 173).
  // With the Hobo perk you sleep in it too (decision 275).
  if (r.hiding && !r.sleep && a.kind === 'spot' && (a.verb === 'search' || a.verb === 'sleep') && r.bin && eq(cellOf(a.at), cellOf(r.bin))) { r.queue = [a]; r.current = null; r.path = []; return; }
  if (r.hiding && a.kind === 'spot' && a.verb === 'hide' && r.bin && eq(cellOf(a.at), cellOf(r.bin))) return;
  if (r.sleep) wake(s, t('You got up.'));
  if (r.hiding) unhide(s);
  if (r.idle) r.idle = null;
  // A stray tap doesn't throw the plan away (decision 138): it waits on your GPS.
  pauseEscort(s);
  r.queue = [bySide(s, a)];
  r.current = null;
  r.path = [];
}
/** The same action from the first side of its thing you come to on your way (around.ts); as it is for what has no choice of sides. */
function bySide(s: SimState, a: Action): Action {
  if (a.kind !== 'spot' || onRoof(s)) return a;
  const g = grid(s), r = s.runner, tiles = useTiles(s, a), taken = (p: Pos) => solidAt(s, p, r), from = g.walkable(r.pos) ? r.pos : g.nearestWalkable(r.pos), at = tiles && nearestOf(g, tiles, from, taken);
  return at ? { ...a, at: firstOf(g, tiles!, from, at, taken) } : a;
}
/** Every tile you can do spot action `a` from, when its thing can be used from more than one place; else null. */
function useTiles(s: SimState, a: Pick<SpotOption, 'at' | 'spot' | 'verb' | 'piece'>): readonly Pos[] | null {
  const g = grid(s);
  if (SIDED.has(a.spot)) return sidesOf(g, a.at);
  // A van you get into by its back doors, out in the street before its bay.
  if (a.spot === 'van') { const c = bayOf(s.d, a.at); return c && vanDoors(s.d, c); }
  if (onSeat(a)) return [a.at];
  const c = a.piece && a.verb !== 'act' ? roomCell(g, a.at) : null;
  return c ? pieceTiles(g, c, a.piece!) : null;
}
/** On a bench or a café stool: you go right up to the seat, or you would sit down on air. */
const onSeat = (a: Pick<SpotOption, 'spot' | 'verb'>) => (a.spot === 'cafe' && a.verb === 'sit') || (a.spot === 'bench' && (a.verb === 'sit' || a.verb === 'sleep'));
/** What stands free in the street and is used from its sides. */
export const SIDED: ReadonlySet<SpotKind> = new Set<SpotKind>(['fountain', 'bin', 'clothes', 'board']);
/** The floor nearest to `to`, but not in a room, unless it is the one at `to` or the one `from` is in. */
function floorBy(g: Grid, to: Pos, from: Pos): Pos | null {
  const meant = [roomCell(g, to), roomCell(g, from)], ok = (p: Pos) => { const c = roomCell(g, p); return !c || meant.some((m) => m && eq(m, c)); };
  const near = g.nearestWalkable(to);
  if (ok(near)) return near;
  let best: Pos | null = null;
  const R = 3 * SCALE;
  for (let y = to.y - R; y <= to.y + R; y++) for (let x = to.x - R; x <= to.x + R; x++) {
    const p = { x, y };
    if (g.walkable(p) && (!best || dist(p, to) < dist(best, to)) && ok(p)) best = p;
  }
  return best;
}
/** A new goal for a walk while you walk (the left mouse button held down). Like `queue`, but the step under way finishes
 *  first, so a goal that changes many times a second neither slows you down nor makes you jump. A spot you can't stand on
 *  means the floor nearest to it, but never a room you don't point at. False if there is no way: you keep the goal you had. */
export function rewalk(s: SimState, to: Pos): boolean {
  if (traversal(s)) return false;
  const r = s.runner, g = rgrid(s), goal = onRoof(s) ? g.nearestWalkable(to) : floorBy(g, to, r.pos);
  if (!goal || inputLocked(s) || s.result) return false;
  const next = r.progress > 0 ? r.path[0] : undefined, at = next ?? r.pos, rest = g.path(at, goal);
  if (!rest.length && !eq(at, goal)) return false;
  queue(s, { kind: 'walk', to: goal });
  r.path = next ? [next, ...rest] : rest;
  // Up to a locked door, and no further.
  if (stopAtLock(s)) r.queue = [{ kind: 'walk', to: r.path[r.path.length - 1] ?? r.pos }];
  return true;
}
/** Moving, or doing something else, ends the flow you were in: what you got is yours. */
function leaveFlow(s: SimState) { s.flow = null; if (s.talk) s.talk.on = false; }
/** A stray tap or push doesn't throw the plan away (decision 138): the walk you were on waits on your GPS. */
function pauseEscort(s: SimState) {
  if (s.escort) { s.goal = { ...s.escort, d: s.d }; s.escort = null; toast(s, t('📍 {0} on your GPS.', goalIcon(s.goal))); }
}
/** Direct movement (owner, Dec 2026). `slowest`: walking pace at the lightest push; `full`: push for full pace; `hop`: with
 *  nothing open closer to your push than this (cosine), a fence or a ladder ahead is taken, not run along. */
export const DRIVE = { slowest: 0.45, full: 0.7, hop: 0.6 };
/** Walk the way `v` points (tiles; its length 0..1 is how hard you push) until called with null. No waypoint, no path:
 *  every small step is chosen as you go. A fresh push takes over like a tap: you get up, a walk you tapped is dropped, a
 *  walk to your GPS goal waits on the GPS. A tap or Act while you push still wins; you carry on once it's done. */
export function drive(s: SimState, v: Pos | null) {
  const r = s.runner, m = v ? Math.hypot(v.x, v.y) : 0;
  if (!v || m < 1e-3 || inputLocked(s) || s.result) { r.drive = null; return; }
  const u = { x: v.x / m, y: v.y / m }, k = Math.min(1, m);
  // In a dumpster a push peeks over the edge it points at; only a longer push climbs out (decision 173, `climbOut`).
  if (r.hiding && !s.travel) { r.drive = null; peek(s, binSide(u)); return; }
  // On a ladder or a cable you hang on: only a push back the way you came turns you round, and only on a ladder.
  const on = traversal(s);
  if (on) {
    const x = on.to.x - on.from.x, y = on.to.y - on.from.y;
    if (on.verb !== 'ride' && (x * u.x + y * u.y) / (Math.hypot(x, y) || 1) < -LADDER_PUSH) turnRound(s);
    r.queue = r.queue.slice(0, 1);
    r.driveOff = 0; r.driveRound = null; r.drive = { x: u.x * k, y: u.y * k };
    return;
  }
  if (!r.drive) {
    const a = r.queue[0];
    // Halfway over a fence: land first.
    if (!(a?.kind === 'spot' && a.verb === 'hop')) {
      if (r.sleep) wake(s, t('You got up.'));
      if (r.hiding) unhide(s);
      if (r.idle) r.idle = null;
      pauseEscort(s); leaveFlow(s);
      r.queue = []; r.current = null;
      // A step already under way finishes (no snap back); the rest of a tapped walk is dropped.
      r.path = r.path.slice(0, 1);
    }
    r.driveOff = r.drift ? r.drift[1].x * u.y - r.drift[1].y * u.x : 0; r.driveRound = null;
  } else {
    // A thumb is never still: what you owe the line you push turns with it, so a wobble between two of the grid's
    // directions evens out instead of starting over on every frame.
    const o = Math.hypot(r.drive.x, r.drive.y), turn = (r.drive.x * u.x + r.drive.y * u.y) / o;
    r.driveOff = turn > 0.5 ? (r.driveOff ?? 0) * turn : 0;
  }
  r.drive = { x: u.x * k, y: u.y * k };
}
/** Something you take by running into it, for a push along `u` that ends at tile `at`: a ladder, a roof's edge by a ladder
 *  or a cable's anchor (decision 174), or a fence to hop (owner, Dec 2026). Not while you can still run along it. */
function takeAhead(s: SimState, u: Pos, at: Pos, open: Open): SpotOption | null {
  for (const d of DIRS8) if ((d.x * u.x + d.y * u.y) / Math.hypot(d.x, d.y) >= DRIVE.hop && open(at, { x: at.x + d.x, y: at.y + d.y })) return null;
  const via = runInto(s, u, at);
  if (via || onRoof(s)) return via;
  for (const reach of [1, 2]) {
    const ahead = { x: Math.round(at.x + u.x * reach), y: Math.round(at.y + u.y * reach) };
    if (rgrid(s).cellAt(ahead) !== 'f') continue;
    const hop = fenceHop(s, cellOf(ahead));
    if (hop && dist(hop.at, at) <= 3) return hop;
  }
  return null;
}
/** The next small step for a push along unit `u` (steer.ts): along the line you push while it is clear; into a fence or a
 *  ladder you run at; else the best way round what is in the way. Null in a dead end. */
function driveStep(s: SimState, u: Pos): Pos | null {
  const r = s.runner, g = rgrid(s), solid = new Map<number, boolean>();
  // A car that stopped with its bumper over you waits for you, and you for it: then you squeeze out past it.
  const under = solidAt(s, r.pos, r);
  const stands = (p: Pos) => { if (under) return false; const k = g.key(p); let q = solid.get(k); if (q === undefined) solid.set(k, q = solidAt(s, p, r)); return q; };
  const open: Open = (a, b) => g.canStep(a, b) && !stands(b) && !barred(s, a, b);
  if (r.driveRound && r.driveRound.u.x * u.x + r.driveRound.u.y * u.y < ASSIST.turn) r.driveRound = null;
  const look = r.driveRound || runnerRuns(s) ? ASSIST.look.run : ASSIST.look.walk;
  const line = lineAhead(r.pos, u, r.driveOff ?? 0, open, look);
  const along = () => { r.driveOff = line.off; return line.step; };
  if (line.free >= look) { r.driveRound = null; return along(); }
  const take = takeAhead(s, u, line.last, open);
  if (take) {
    if (line.free) return along();
    r.queue = [{ kind: 'spot', ...take }]; r.path = [];
    return null;
  }
  const round = (r.driveRound ??= { u, side: 0, been: [{ ...r.pos }] }), top = round.been[0];
  if ((r.pos.x - top.x) * u.x + (r.pos.y - top.y) * u.y > 0.5) round.been = [{ ...r.pos }];
  else if (!eq(r.pos, round.been[round.been.length - 1])) round.been.push({ ...r.pos });
  const times = (p: Pos) => round.been.reduce((n, q) => n + (eq(p, q) ? 1 : 0), 0), free = times(line.step) ? 0 : line.free;
  // The way round never leads through a room or out of the district, unless that is where you point.
  const inside = cellOf(r.pos), aside = (b: Pos) => {
    const c = g.cellAt(b);
    if (c !== 'G' && c !== 'd') return false;
    if (eq(cellOf(b), inside) || (c === 'd' && (INDOOR.has(g.cellAt(r.pos)) || !roomCell(g, b)))) return false;
    return Math.abs(u.x * (b.y - r.pos.y) - u.y * (b.x - r.pos.x)) > 2.5;
  };
  const way = wayRound(r.pos, u, (a, b) => open(a, b) && !aside(b), round.side, free);
  if (!way && free) return along();
  r.driveOff = 0;
  if (!way || times(way.step) > 1) return null;
  if (way.side !== round.side) { round.side = way.side; round.u = u; }
  return way.step;
}
function runDrive(s: SimState, dt: number) {
  const r = s.runner, d = r.drive!, m = Math.hypot(d.x, d.y), u = { x: d.x / m, y: d.y / m };
  // Running from a hunter nobody strolls: any push is full pace, as it is for a click.
  const gait = runningOn(s) ? 1 : DRIVE.slowest + (1 - DRIVE.slowest) * Math.min(1, m / DRIVE.full);
  r.progress += SPEED.runner * runnerSlow(s) * feet(s) * gait * dt;
  for (let i = 0; i < 8; i++) {
    if (!r.path.length) {
      const was = r.driveOff ?? 0, n = driveStep(s, u);
      if (!n) { r.progress = 0; r.drift = undefined; return; }
      r.path = [n];
      // Drawn on the line you push, not on the stairs the grid makes of it.
      const now = r.driveOff ?? 0;
      r.drift = [{ x: u.y * was, y: -u.x * was }, { x: u.y * now, y: -u.x * now }];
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
  // Halfway up a ladder, stop means back the way you came; from a cable there is no way back.
  if (i === 0 && traversal(s)) { turnRound(s); return; }
  // In a dumpster, stop backs out one step at a time (decision 173): a search, then the peek, then the lid.
  if (i === 0 && r.hiding) {
    if (r.current || r.queue.length) { r.current = null; r.queue = []; }
    else if (r.sleep) wake(s, t('You got up.'));
    else if (r.peek != null) r.peek = null;
    else climbOut(s);
    return;
  }
  if (i === 0) { leaveFlow(s); r.current = null; r.path = []; if (r.sleep) wake(s, t('You got up.')); if (r.hiding) unhide(s); if (r.idle) r.idle = null; }
  r.queue.splice(i, 1);
}
function wake(s: SimState, why: string) {
  const sl = s.runner.sleep;
  if (sl?.quality === 'couch' && sl.since !== undefined && s.t - sl.since >= COUCH_NIGHT * 60) {
    for (const k of Object.keys(s.runner.needs) as Need[]) s.runner.needs[k] = 100;
    why = t('☀️ A night on a couch, breakfast and a shower: you feel brand new.');
    note(s, 'couch', t('A night on a couch: fully rested'));
    if (s.stay && s.stay.npc !== null) countFeat(s, 'couches');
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
    host.indoors = false; host.through = { t: s.t, way: 'out', at: { ...st.door } };
    toast(s, why);
    const bye = pick(s, [t('Take care out there!'), t('Door\'s always open. Mostly.'), t('Good luck, stranger.'), t('Stay safe, okay?')]);
    toast(s, `🙂 "${bye}"`, host.pos, { kind: 'npc', id: host.id }, bye);
    return;
  }
  if (s.runner.queue[0]?.kind === 'spot' && (s.runner.queue[0] as { verb: string }).verb === 'sleep') s.runner.queue.shift();
  toast(s, why);
}
export const goalIcon = (e: Escort) => (e.bag ? '🎒' : e.tapes ? '📼' : e.lift !== undefined ? '🚗' : e.npc === null ? '🏠' : '🛋️');
/** Where you're headed right now: the walk you're on, or the one waiting on your GPS here. */
export const gpsGoal = (s: SimState): (Escort & { live: boolean }) | null => {
  if (s.escort) return { ...s.escort, live: true };
  if (s.goal && s.goal.d === s.d && !s.travel) return { ...s.goal, live: false };
  const bag = errandGoal(s), at = bag ?? heistGoal(s);
  return at && { npc: null, at, since: 0, [bag ? 'bag' : 'tapes']: true, live: false };
};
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
/** Where a car stands (its alarm). */
const carTarget = (s: SimState, a: Extract<Action, { kind: 'spot' }>): Pos | null => carOf(s, a.veh)?.pos ?? null;

export type SpotOption = { at: Pos; spot: SpotKind; verb: SpotVerb; dest?: number; land?: Pos; label?: string; wait?: number; why?: string; veh?: number; act?: PartAct; piece?: PieceId };
const useKey = (s: SimState, verb: SpotVerb, at: Pos) => { const c = (onRoof(s) ? null : roomCell(grid(s), at) ?? (verb === 'tap' ? roomByStep(grid(s), at) : null)) ?? cellOf(at); return `${verb}@${s.d}:${c.x},${c.y}`; };
/** Minutes until this place lets you do that again (0 = now), or a reason it's shut. */
export function spotWait(s: SimState, verb: SpotVerb, at: Pos): { wait: number; why?: string } {
  // Global cooldowns count too, so the button shows them.
  const global = verb === 'tip' ? s.cooldown.tip : verb === 'leftovers' ? s.cooldown.leftovers : verb === 'soup' ? s.cooldown.soup : verb === 'alarm' ? s.used.alarm ?? 0 : 0;
  const until = Math.max(s.used[useKey(s, verb, at)] ?? 0, global);
  return { wait: Math.max(0, until - s.t) };
}
const markUsed = (s: SimState, verb: SpotVerb, at: Pos) => {
  const k = useKey(s, verb, at), c = LIMIT.cool[verb];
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
// ---------- rooms (decision 223) ----------
/** What the room at cell `c` is, or null where there is no room. */
export function placeAt(d: District, c: Pos): PlaceKind | null {
  const cell = d.grid.rows[c.y]?.[c.x] as Cell | undefined;
  return !cell || !INDOOR.has(cell) ? null : d.places?.get(c.y * d.grid.CW + c.x) ?? kindOf(cell);
}
/** The room cell tile `p` belongs to: the room itself or its door cell. Null on the street. */
export function roomCell(g: Grid, p: Pos): Pos | null {
  const c = cellOf(p);
  if (INDOOR.has(g.rows[c.y]?.[c.x] as Cell)) return c;
  if (!roomAt(g.rows, c.x, c.y)) return null;
  const f = doorFacing(g.rows, c.x, c.y);
  return f && { x: c.x - f[0], y: c.y - f[1] };
}
/** The room you are in right now (its doorway counts), or null. */
export const roomIn = (s: SimState): Pos | null => (onRoof(s) || s.travel || s.stay ? null : roomCell(grid(s), s.runner.pos));
/** Open, closing within the hour, or closed. */
export const roomState = (s: SimState, c: Pos): RoomState => stateAt(placeAt(district(s), c)!, hourF(s.t));
const isShut = (st: RoomState) => st === 'closed';
const roomKey = (s: SimState, c: Pos) => `${s.d}:${c.x},${c.y}`;
/** A closed place whose door you haven't picked. */
export const locked = (s: SimState, c: Pos) => isShut(roomState(s, c)) && (s.picked?.[roomKey(s, c)]?.until ?? 0) <= s.t;
/** The street tile in front of a room's door. */
export function doorstep(g: Grid, c: Pos): Pos {
  const d = roomDoorCell(g.rows, c.x, c.y), f = doorFacing(g.rows, c.x, c.y);
  if (!d || !f) return g.nearestWalkable(centre(c));
  const m = centre(d);
  return g.nearestWalkable({ x: Math.floor(m.x + f[0] * (SCALE / 2 + 1)), y: Math.floor(m.y + f[1] * (SCALE / 2 + 1)) });
}
/** The room whose doorstep tile `p` is on. */
function roomByStep(g: Grid, p: Pos): Pos | null {
  const f = cellOf(p);
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const x = f.x + dx, y = f.y + dy, q = g.rows[y]?.[x] === 'd' ? doorFacing(g.rows, x, y) : null;
    if (q && q[0] === -dx && q[1] === -dy) return roomCell(g, centre({ x, y }));
  }
  return null;
}
/** Which way the door of the room at cell `c` faces. */
const facing = (g: Grid, c: Pos): Facing => doorFacing(g.rows, c.x, c.y) ?? [1, 0];
/** The middle of a piece of the room at cell `c`: what you turn to. */
export const pieceMid = (g: Grid, c: Pos, id: PieceId): Pos => { const [x0, y0, x1, y1] = boxOf(id, facing(g, c)); return { x: (c.x + (x0 + x1) / 2) * SCALE - 0.5, y: (c.y + (y0 + y1) / 2) * SCALE - 0.5 }; };
const standing = new WeakMap<Grid, Map<string, Pos>>();
/** Where you stand to use a piece: its seat, or the free tile of its room (or of the front area, for what stands there)
 *  nearest to it. */
export function pieceTile(g: Grid, c: Pos, id: PieceId): Pos {
  let m = standing.get(g);
  if (!m) standing.set(g, (m = new Map()));
  const k = `${id}@${c.x},${c.y}`, hit = m.get(k);
  if (hit) return hit;
  const { turned } = PIECES[id], f = facing(g, c), q = pieceFrom(id, f, c.x);
  const mid = q ? { x: Math.floor((c.x + q[0]) * SCALE), y: Math.floor((c.y + q[1]) * SCALE) } : pieceMid(g, c, id), cells = turned ? [c, { x: c.x + f[0], y: c.y + f[1] }] : [c];
  let best = g.nearestWalkable(centre(c)), bd = Infinity;
  for (const o of cells) for (let y = o.y * SCALE; y < (o.y + 1) * SCALE; y++) for (let x = o.x * SCALE; x < (o.x + 1) * SCALE; x++) {
    const p = { x, y }, d = dist(p, mid);
    if (d < bd && g.walkable(p) && !guestSeat(g, p)) { bd = d; best = p; }
  }
  m.set(k, best);
  return best;
}
const around = new WeakMap<Grid, Map<string, readonly Pos[]>>();
/** Every tile you can use a piece from: all along its free edge, or anywhere among the dancers. A seat, a bed and whatever has one right place
 *  (`seat`) keep it. */
export function pieceTiles(g: Grid, c: Pos, id: PieceId): readonly Pos[] {
  let m = around.get(g);
  if (!m) around.set(g, (m = new Map()));
  const k = `${id}@${c.x},${c.y}`, hit = m.get(k);
  if (hit) return hit;
  const box = boxOf(id, facing(g, c)), ok = (p: Pos) => { const q = roomCell(g, p); return !!q && eq(q, c) && !guestSeat(g, p); };
  let out: Pos[] = [];
  if (id === 'floor') {
    const [x0, y0, x1, y1] = box, rim = 0.2;
    for (let y = Math.ceil((c.y + y0 + rim) * SCALE); y < (c.y + y1 - rim) * SCALE; y++) for (let x = Math.ceil((c.x + x0 + rim) * SCALE); x < (c.x + x1 - rim) * SCALE; x++) if (g.walkable({ x, y }) && ok({ x, y })) out.push({ x, y });
  } else if (!pieceFrom(id, facing(g, c), c.x)) out = besideBox(g, c, box, PIECES[id].sides ?? [0, 1, 2, 3], 0, ok);
  if (!out.length) out = [pieceTile(g, c, id)];
  m.set(k, out);
  return out;
}
/** The day the night around now began on: the shelter fills up from evening to morning. */
const nightOf = (tm: number) => dayOf(tm) - (hour(tm) < 12 ? 1 : 0);
/** The shelter whose bed you sleep in, or null. */
export const shelterBed = (s: SimState): Pos | null => { const c = s.runner.sleep?.quality === 'couch' && !s.stay ? roomIn(s) : null; return c && placeAt(district(s), c) === 'shelter' ? c : null; };
/** Beds still free in the shelter at `c`. */
export const bedsLeft = (s: SimState, c: Pos) => (within(hourF(s.t), ROOMS.shelter.beds) ? bedsFree(s.rng0, c.x, c.y, nightOf(s.t), hourF(s.t)) : 0);
/** Does this piece work right now? Lit pieces do, dark ones give nothing: there are no dice in between. What you used up
 *  yourself is told apart by `spotWait`. */
export function pieceWorks(s: SimState, c: Pos, id: PieceId): boolean {
  if (isShut(roomState(s, c)) && !PIECES[id].self) return false;
  if (id === 'soup') return serving(s, 'soup');
  if (id === 'beds') return bedsLeft(s, c) > 0;
  return true;
}
/** Lit: it works, and you haven't just used it up. What the furniture's glow shows. */
export const pieceLit = (s: SimState, c: Pos, id: PieceId) => pieceWorks(s, c, id) && spotWait(s, PIECES[id].verbs[0], centre(c)).wait <= 0;
/** What the room at `c` offers: one spot per piece and action; a locked one its lock. */
function roomSpots(s: SimState, c: Pos): SpotOption[] {
  const g = grid(s), kind = placeAt(district(s), c)!, spot = SPOT_OF[g.rows[c.y][c.x]], me = roomIn(s), out: SpotOption[] = [];
  if (locked(s, c) && !(me && eq(me, c))) {
    out.push({ at: doorstep(g, c), spot, verb: 'picklock' });
    return out;
  }
  for (const id of PLACES[kind].pieces) {
    if (!pieceWorks(s, c, id)) continue;
    const at = nearestOf(g, pieceTiles(g, c, id), s.runner.pos, (p) => solidAt(s, p, s.runner)) ?? pieceTile(g, c, id);
    for (const verb of PIECES[id].verbs) if (verb !== 'leftovers' || serving(s, 'leftovers')) out.push({ at: { ...at }, spot, verb, piece: id });
  }
  return out;
}
/** Would `verb` work in the room at tile `p` right now, cooldowns aside? True for everything that isn't in a room. */
export function roomOffers(s: SimState, verb: SpotVerb, p: Pos): boolean {
  const c = roomCell(grid(s), p);
  return !c || roomSpots(s, c).some((o) => o.verb === verb);
}
/** Why a piece of a room gives nothing now. */
function darkWhy(s: SimState, verb: SpotVerb, c: Pos): string {
  if (isShut(roomState(s, c)) && (locked(s, c) || !PIECES[pieceFor(placeAt(district(s), c)!, verb) ?? 'stool'].self)) return closedLine(s, c);
  if (verb === 'soup') return t('🍲 "Kitchen\'s closed. Soup is {0}."', ROOMS.shelter.soup.map(([a, b]) => `${fmtH(a)}–${fmtH(b)}`).join(t(' and ')));
  if (verb === 'bed') return bedsOpen(s) ? t('🛏️ "Sorry, every bed is taken tonight. Come earlier tomorrow."') : t('🛏️ Beds open at 20:00.');
  return t('Nothing here right now.');
}
/** When a closed place opens, as the mark and the door say it. */
export const opensAt = (s: SimState, c: Pos) => fmtH(PLACES[placeAt(district(s), c)!].hours[0]);
const closedLine = (s: SimState, c: Pos) => t('🔒 Closed. Opens at {0}.', opensAt(s, c));
/** A step from `from` to `to` that a locked door stops: into its doorway from the street. Leaving always works. */
function barred(s: SimState, from: Pos, to: Pos): Pos | null {
  if (onRoof(s)) return null;
  const g = grid(s), b = cellOf(to);
  if (g.rows[b.y]?.[b.x] !== 'd' || eq(cellOf(from), b)) return null;
  const c = roomCell(g, to), me = c && roomCell(g, from);
  return c && !(me && eq(me, c)) && locked(s, c) ? c : null;
}
/** Your walk stops at the first locked door on the way. */
function stopAtLock(s: SimState) {
  const r = s.runner;
  let at = r.pos;
  for (let i = 0; i < r.path.length; i++) {
    const c = barred(s, at, r.path[i]);
    if (c) { r.path = r.path.slice(0, i); return c; }
    at = r.path[i];
  }
  return null;
}
/** Picked: in you go, and the alarm starts to count. */
function pickLock(s: SimState, at: Pos) {
  const g = grid(s), c = roomByStep(g, at);
  if (!c || !locked(s, c)) return;
  const open = PLACES[placeAt(district(s), c)!].hours[0], wait = (((open - hourF(s.t)) % 24) + 24) % 24;
  (s.picked ??= {})[roomKey(s, c)] = { until: s.t + wait * 60 };
  s.runner.queue = [{ kind: 'walk', to: g.nearestWalkable(centre(c)) }];
  toast(s, t('🔓 The lock gives. Inside, the alarm panel starts to blink.'));
}
/** Closing time, trespassing and doors left ajar. */
function runRooms(s: SimState) {
  const r = s.runner, g = grid(s), c = roomIn(s), shut = !!c && isShut(roomState(s, c)), key = c ? roomKey(s, c) : '';
  if (!shut) s.trespass = null;
  else if (s.trespass?.key !== key) {
    const here = s.trespass = { key, since: s.t, grace: false } as NonNullable<SimState['trespass']>;
    if (inRestroom(s)) toast(s, t('🔒 The lights go out and a key turns. You are locked in.'));
    else if (locked(s, c!)) {
      // Still inside when they close: out you go. Whoever turns back is locked in.
      here.grace = true;
      if (r.sleep) wake(s, t('🔒 "We\'re closing. Up you get."')); else toast(s, t('🔒 "We\'re closing, sorry." Out you go.'));
      r.idle = null; r.current = null; r.path = []; s.flow = null;
      r.queue = [{ kind: 'walk', to: doorstep(g, c!) }];
    }
  } else {
    const tp = s.trespass, k = s.t - tp.since;
    if (tp.grace && k >= CLOSED.grace) { tp.grace = false; tp.since = s.t; toast(s, t('🔒 The lights go out and a key turns. You are locked in.')); }
    else if (!tp.grace && !tp.sent && k >= CLOSED.alarm) {
      tp.sent = true;
      const h = sendNearest(s, centre(c!), N_('an alarm in a closed place'));
      toast(s, h ? t('🚨 The alarm panel calls it in. A hunter comes to look!') : t('🚨 The alarm panel calls it in, but no hunter is free.'));
    }
  }
  for (const [k, q] of Object.entries(s.picked ?? {})) {
    if (q.until <= s.t) { delete s.picked![k]; continue; }
    if (q.looked || !k.startsWith(`${s.d}:`)) continue;
    const [x, y] = k.slice(k.indexOf(':') + 1).split(',').map(Number), room = { x, y }, at = doorstep(g, room);
    const h = huntersHere(s).find((o) => o.mode === 'patrol' && !hz(o) && dist(o.pos, at) <= CLOSED.ajar && g.lineOfSight(o.pos, at));
    if (!h) continue;
    q.looked = true;
    h.mode = 'investigate'; h.target = g.nearestWalkable(centre(room)); h.tz = 0; h.repathAt = 0; h.path = []; h.giveUpAt = s.t + 45; h.lead = N_('a door left ajar');
    toast(s, '', h.pos, { kind: 'hunter', id: h.id }, t('Hm. That door was locked.'));
  }
}
/** How long until the alarm panel of the closed room you are in calls a hunter (1 to 0); null when none is counting. */
export function alarmLeft(s: SimState): number | null {
  const q = s.trespass;
  return !q || q.grace || q.sent || inRestroom(s) ? null : Math.max(0, 1 - (s.t - q.since) / CLOSED.alarm);
}
/** Where your eyes are: at the glass while you sit in a window seat. */
export function eyesAt(s: SimState): Pos {
  const c = s.runner.idle?.verb === 'watch' ? roomIn(s) : null;
  return c ? doorstep(grid(s), c) : s.runner.pos;
}
/** The far pavement straight across from the window you sit at: where the street in front of it ends, at most 3 cells out. */
export function acrossStreet(s: SimState): Pos | null {
  const g = grid(s), c = roomIn(s), f = c && facing(g, c);
  if (!c || !f) return null;
  const from = doorstep(g, c); let to = from;
  for (let k = 1; k <= 3; k++) { const p = { x: from.x + f[0] * k * SCALE, y: from.y + f[1] * k * SCALE }; if (!g.inBounds(p) || !g.lineOfSight(from, p)) break; to = p; }
  return to;
}
/** A hunter close to the glass sees whoever sits in the window. */
const atWindow = (s: SimState, p: Pos) => { const e = eyesAt(s); return e !== s.runner.pos && dist(p, e) <= CLOSED.window && grid(s).lineOfSight(p, e); };

/** Your part near `p`, where and when your outfit has one. */
function partSpots(s: SimState, p: Pos): SpotOption[] {
  const part = partOption(s, p);
  return part ? [{ at: part.at, spot: 'part', verb: 'act', act: part.act, label: PART_LABEL[part.act] }] : [];
}
/** The street test's spots: your part, where and when your outfit has one, and the shard. */
function streetSpots(s: SimState, p: Pos): SpotOption[] {
  const out = partSpots(s, p);
  for (const c of s.clues) if (dist(c.at, p) < REACH) out.push({ at: c.at, spot: 'clue', verb: 'pickup' });
  out.push(...doorSpot(s, p));
  return out;
}
/** The backdoor, once you have seen it: something to point at and read. Walking into it still does the same (`walkThrough`). */
const doorSpot = (s: SimState, p: Pos): SpotOption[] => (s.exit.d === s.d && doorLead(s) === 'found' && dist(s.exit.at, p) < 2 ? [{ at: s.exit.at, spot: 'exit', verb: 'leave' }] : []);
export const PART_LABEL: Record<PartAct, string> = localize({ cup: '☕ Sit with a cup', phone: '📞 Stand on the phone', sweep: '🧹 Sweep the sidewalk', photo: '📷 Take photos', sit: '🪑 Sit for a while' });
/** Where you use the phone booth under `p` from: the tile before its door, on the side the camera sees (booth.ts draws the rest). */
export const boothDoor = (g: Grid, p: Pos): Pos => { const c = cellOf(p); return g.nearestWalkable({ x: c.x * SCALE + SCALE / 2, y: c.y * SCALE + SCALE - 1 }); };
/** Before each stool of the terrace on cell `c`, and before each place on the bench there: you sit down from there (seat.ts). Yours first. */
const stoolTiles = (c: Pos): Pos[] => terraceAt(c.x, c.y).stools.map((q) => ({ x: keptIn(c.x, c.x + q.u + Math.cos(q.yaw) * TERRACE.front), y: keptIn(c.y, c.y + q.w + Math.sin(q.yaw) * TERRACE.front) }));
/** The tile of `v` (cells), kept in cell `c`: off the terrace you are no guest there. */
const keptIn = (c: number, v: number) => Math.max(c * SCALE, Math.min(c * SCALE + SCALE - 1, Math.floor(v * SCALE)));
const benchTiles = (c: Pos): Pos[] => BENCH.seats.map((u) => ({ x: Math.floor((c.x + u) * SCALE), y: Math.floor((c.y + BENCH.front) * SCALE) }));
/** The seat nearest to you that nobody has. City people take the second first and yours last (seat.ts npcSeat). */
function freeSeat(s: SimState, c: Pos, tiles: Pos[], act: 'sit' | 'cup'): Pos {
  const g = grid(s), n = s.npcs.filter((m) => m && m.district === s.d && eq(cellOf(m.pos), c) && npcPart(s, m)?.act === act).length;
  return nearestOf(g, tiles.filter((p, i) => i < 1 ? n < tiles.length : i > n).filter(g.walkable), s.runner.pos) ?? g.nearestWalkable(tiles[0]);
}
/** Spots the runner can use near a tapped tile. */
export function spotsNear(s: SimState, p: Pos): SpotOption[] {
  const g = grid(s);
  if (bare(s)) return streetSpots(s, p);
  if (onRoof(s)) return roofOptions(s, p, REACH);
  const out: SpotOption[] = [...(s.street ? partSpots(s, p) : []), ...roofOptions(s, p, REACH)];
  const c = g.cellAt(p);
  // Room spots (i, c, l, y, z) are the middle of the room too, not the tile tapped: rooms have walls (decision 137),
  // so a tap near a wall must not end the walk outside it.
  const at = centre(cellOf(p));
  if (c === 'F') out.push({ at, spot: 'fountain', verb: 'drink' });
  if (c === 'b') {
    out.push({ at, spot: 'bin', verb: 'search' }); out.push({ at, spot: 'bin', verb: 'hide' });
    if (s.perks.includes('hobo') && s.runner.hiding) out.push({ at, spot: 'bin', verb: 'sleep' });
  }
  if (c === 'T') { const door = boothDoor(g, p); out.push({ at: door, spot: 'phone', verb: 'tip' }); out.push({ at: door, spot: 'phone', verb: 'jack', label: t('📟 Jack in') }); }
  if (c === 'N') out.push({ at, spot: 'board', verb: 'read' });
  if (c === 'K') out.push({ at, spot: 'clothes', verb: 'swap' });
  if (c === 'C') { out.push({ at: freeSeat(s, cellOf(p), stoolTiles(cellOf(p)), 'cup'), spot: 'cafe', verb: 'sit', label: t('☕ Take a table') }); out.push({ at: p, spot: 'cafe', verb: 'order' }); if (serving(s, 'leftovers')) out.push({ at: p, spot: 'cafe', verb: 'leftovers' }); }
  if (INDOOR.has(c as Cell)) out.push(...roomSpots(s, cellOf(p)));
  if (c === 'B') { const seat = freeSeat(s, cellOf(p), benchTiles(cellOf(p)), 'sit'); out.push({ at: seat, spot: 'bench', verb: 'sit', label: t('🪑 Sit on the bench') }); out.push({ at: { ...seat }, spot: 'bench', verb: 'sleep' }); }
  if (c === 'P') { out.push({ at: p, spot: 'park', verb: 'relax', label: t('🌳 Lie on the grass') }); out.push({ at: p, spot: 'park', verb: 'sleep' }); }
  if (c === 'S' && loopOrder(s).length > 1) out.push({ at: stationTop(cellOf(p)), spot: 'subway', verb: 'go' });
  if (c === 'V') out.push({ at, spot: 'van', verb: 'go' });
  { const q = bagHere(s, p); if (q) out.push({ at: q.bag, spot: 'bags', verb: 'take' }); }
  { const q = linesOut(s.t) ? lineAt(s, p) : null; if (q) out.push({ at: q.at, spot: 'line', verb: 'unpeg' }); }
  for (const cl of s.clues) if (cl.d === s.d && dist(cl.at, p) < 6) out.push({ at: cl.at, spot: 'clue', verb: 'pickup' });
  { const q = shelfAt(s); if (q && dist(q, p) <= TAPES.reach && inHq(s, p)) out.push({ at: q, spot: 'tapes', verb: 'tapes' }); }
  out.push(...trafficOptions(s, p));
  // Your part takes the place of sitting down there for nothing: one way to sit, and it counts.
  if (out[0]?.verb === 'act') for (let i = out.length - 1; i > 0; i--) if (out[i].verb === 'sit' || out[i].verb === 'relax') out.splice(i, 1);
  out.push(...doorSpot(s, p));
  // What you see is what you get: a bin or a fountain is solid, so you use it from the free side nearest to you.
  for (const o of out) if (!g.walkable(o.at)) { const tiles = useTiles(s, o); o.at = { ...((tiles && nearestOf(g, tiles, s.runner.pos, (q) => solidAt(s, q, s.runner))) ?? g.nearestWalkable(o.at)) }; }
  for (const o of out) { const w = spotWait(s, o.verb, o.at); if (w.wait > 0) { o.wait = w.wait; o.why = w.why; } }
  return out;
}
// ---------- traffic (owner QA, Dec 2026) ----------
/** Hacker tricks with traffic. `reach`: a vehicle counts as pointed at within this many tiles of its outline. `alarm`: set
 *  off a parked car's alarm from `range` tiles (`cool` minutes between
 *  two); hunters within `pull` tiles who aren't chasing anyone go to look, and locals within `gawk` tiles stare at it
 *  for `stare` minutes instead of at you. `honk`: a driver honking at you in the road turns heads: hunters within `hear`
 *  tiles who see you get `heat` suspicion (never past `cap` on its own). `hunterWait`: a hunter waits this long for a car
 *  in their way before walking round it. */
export const CARS = { reach: 1.5, range: 14, cool: 90, pull: 70, gawk: 30, stare: 14, hunterWait: 2 };
/** The vehicle a traffic action names, if it's still on your streets. */
export const carOf = (s: SimState, id: number | undefined): Vehicle | null => (id === undefined ? null : s.traffic?.cars.find((v) => v.id === id) ?? null);
/** The car parked at `p` (its outline, `CARS.reach` to spare): its alarm. Driving cars are left alone (decision 209). */
export function trafficOptions(s: SimState, p: Pos): SpotOption[] {
  const out: SpotOption[] = [];
  if (!s.traffic || onRoof(s) || s.travel) return out;
  for (const v of s.traffic.cars) if (v.parked && under(v, p, CARS.reach) && !(v.alarm && s.t < v.alarm)) out.push({ at: grid(s).nearestWalkable(v.pos), spot: 'traffic', verb: 'alarm', veh: v.id });
  return out;
}
export const endTalk = (s: SimState, why?: string, say?: string) => {
  const n = s.talk && s.npcs[s.talk.npc];
  s.talk = null;
  if (n && why) toast(s, why, n.pos, say ? { kind: 'npc', id: n.id } : undefined, say);
};

/** Something you heard: a shard's rough place, or the backdoor's. */
export type Heard = { d: number; door?: boolean; clue?: Clue };
/** A search area a note put on the map or made smaller: whose, where it is now, and the one it had before (none: it is new). */
export type Notice = { d: number; door: boolean; hint: Pos; r: number; from?: { hint: Pos; r: number } };
/** The search area of a shard or of the backdoor, for a note. Null for a door without one (an old save). */
function noticeOf(c: Clue | SimState['exit'], door: boolean, from?: Notice['from']): Notice | null {
  return c.hint && c.r !== undefined ? { d: c.d, door, hint: { ...c.hint }, r: c.r, from } : null;
}
/** The note you just read, as far as the map still shows it: a shard you took or a door you found meanwhile is no news. */
export const freshNotice = (s: SimState): Notice[] => (s.notice ?? []).filter((n) => n.door ? doorLead(s) === 'signal' && s.exit.d === n.d && samePos(s.exit.hint, n.hint) : s.clues.some((c) => c.known && c.d === n.d && samePos(c.hint, n.hint)));
const samePos = (a: Pos | undefined, b: Pos) => !!a && a.x === b.x && a.y === b.y;
/** The search area moves halfway to what it hides and shrinks to half its size. */
function narrow(c: { at: Pos; hint?: Pos; r?: number }) {
  const h = c.hint ?? c.at;
  c.hint = { x: Math.round(c.at.x + (h.x - c.at.x) / 2), y: Math.round(c.at.y + (h.y - c.at.y) / 2) };
  c.r = Math.max(MIN_HINT, (c.r ?? CLUE_HINT) / 2);
}
/** Is there a rough area for the backdoor in this district that still can get smaller? */
const doorRough = (s: SimState) => doorLead(s) === 'signal' && s.exit.d === s.d && (s.exit.r ?? 0) > MIN_HINT;
/** Notice board or library papers: narrow down a rumour here, or pick up a new one (once per board or paper rack). */
function readNotices(s: SimState, papers: boolean, at: Pos) {
  const here = s.clues.filter((c) => c.known && c.d === s.d && c.r > MIN_HINT), door = doorRough(s);
  const notes: (Notice | null)[] = [], smaller = (c: Clue | SimState['exit'], isDoor: boolean) => { const was = noticeOf(c, isDoor); narrow(c); notes.push(noticeOf(c, isDoor, was ? { hint: was.hint, r: was.r } : undefined)); };
  for (const c of here) smaller(c, false);
  if (door) smaller(s.exit, true);
  if (notes.length) s.notice = notes.filter((n) => n !== null);
  if (here.length) { toast(s, papers ? t('📰 A story about odd interference on the radio narrows the 📶 signal down.') : t('📌 A crew tag scrawled on a flyer narrows the 📶 signal down.')); return; }
  if (door) { toast(s, papers ? t('📰 An old street plan narrows the 🚪 backdoor down.') : t('📌 An arrow scrawled on a flyer narrows the 🚪 backdoor down.')); return; }
  const k = `rumour@${useKey(s, papers ? 'news' : 'read', at)}`;
  const c = s.used[k] ? null : hearRumour(s);
  if (c) {
    s.used[k] = 1;
    const n = noticeOf(c.clue ?? s.exit, !!c.door);
    if (n) s.notice = [n];
    toast(s, c.door ? papers ? t('📰 A small item on a steel door nobody owns: the 🚪 backdoor is {0}.', whereRumour(s, c)) : t('📌 A crew tag shows a door: the 🚪 backdoor is {0}.', whereRumour(s, c))
      : papers ? t('📰 A small item on radio interference: a 📶 shard signal {0}.', whereRumour(s, c)) : t('📌 A crew tag hidden in the flyers: a 📶 shard signal {0}.', whereRumour(s, c)));
    return;
  }
  toast(s, rumoured(s, s.d) || (doorLead(s) === 'signal' && s.exit.d === s.d) ? t('📌 Nothing new: you already know where to look here.') : papers ? t('📰 Nothing in the papers you don\'t already know.') : t('📌 Just flyers for lost cats.'));
}
/** Is there anybody left to ask about: a shard or the backdoor you know nothing of. */
export const leadsLeft = (s: SimState) => s.clues.some((c) => !c.known) || doorLead(s) === 'lost';
/** Is there anything left to read here: a shard or the backdoor not on the map yet (each board and paper rack knows one), or
 *  a rough area in this district to narrow down? */
export const noticesLeft = (s: SimState, papers: boolean, at: Pos) => s.clues.some((c) => c.known && c.d === s.d && c.r > MIN_HINT) || doorRough(s) || (leadsLeft(s) && !s.used[`rumour@${useKey(s, papers ? 'news' : 'read', at)}`]);
/** A shard or the backdoor, if you know nothing of it yet: its district and rough area go on the map. The first thing you
 *  ever hear is about a shard. Null when there is nothing left to hear. */
export function hearRumour(s: SimState): Heard | null {
  const left: (Clue | null)[] = s.clues.filter((c) => !c.known), first = !s.runner.clues && !s.clues.some((c) => c.known);
  if (doorLead(s) === 'lost' && (!first || !left.length)) left.push(null);
  if (!left.length) return null;
  const c = pick(s, left);
  if (c) c.known = true; else s.exit.known = true;
  const d = c ? c.d : s.exit.d;
  note(s, 'rumour', c ? t('Heard of a shard signal in {0}', CITY[d].name) : t('Heard of the backdoor in {0}', CITY[d].name));
  earn(s, 'rumour'); bump(s, 'rumour');
  return { d, door: !c, clue: c ?? undefined };
}
const whereRumour = (s: SimState, c: Heard) => c.d === s.d ? t('right here in this district') : t('in {0} {1}', CITY[c.d].icon, CITY[c.d].name);
const rumourLine = (s: SimState, c: Heard) => c.door
  ? c.d === s.d ? t('There is a steel door round here. Nobody knows whose.') : t('There is a steel door in {0}. Nobody knows whose.', CITY[c.d].name)
  : pick(s, c.d === s.d
    ? [t('Radios round here keep crackling. Weird.'), t('My phone glitches on the next block over.'), t('Something round here jams the wifi.')]
    : [t('The radios in {0} keep crackling.', CITY[c.d].name), t('Weird static over in {0} lately.', CITY[c.d].name), t('My cousin says phones die in {0}.', CITY[c.d].name)]);
/** What made you easier to spot right now, beyond what you were doing: whole sentences, for the debrief (none: they just got close). */
function spottedWhy(s: SimState): string[] {
  const r = s.runner, w: string[] = [];
  const before = s.t < r.oocUntil && r.oocWhat ? oddBefore(r.oocWhat, doingNow(s)) : null;
  if (r.look === 'hacker') w.push(t('You were still in your hacker look.'));
  else if (before) w.push(t('You still stood out, {0}.', before));
  if (s.wanted >= 1) w.push(t('You already had {0}.', '★'.repeat(s.wanted)));
  const empty = (Object.keys(r.needs) as Need[]).filter((k) => r.needs[k] <= 0);
  if (empty.length) w.push(t('You were running on empty ({0}).', empty.map((k) => ({ thirst: t('thirst'), hunger: t('hunger'), energy: t('sleep') }[k])).join(', ')));
  return w;
}
/** What you're up to right now, for the debrief: an id with its words in casefile.ts (doingText). */
function doingNow(s: SimState): string {
  const r = s.runner, a = r.current?.action ?? r.queue[0];
  if (s.escort) return s.escort.lift !== undefined ? 'toCar' : 'toCouch';
  if (s.stay) return 'indoors';
  if (r.sleep && !r.hiding) return r.sleep.quality === 'couch' ? 'indoors' : 'rough';
  if (r.hiding) return 'dumpster';
  if (r.idle) return `idle.${r.idle.spot}`;
  if (r.current && a && a.kind !== 'walk') return `do.${a.verb}`;
  if (s.t < r.oocUntil && r.oocWhat) return `after.${r.oocWhat}`;
  return a?.kind === 'walk' || r.path.length ? 'walking' : 'standing';
}
function catchScene(s: SimState): CatchScene {
  const r = s.runner, close = huntersHere(s).filter((h) => h.mode !== 'patrol' && dist(h.pos, r.pos) < 40);
  const quads = new Set(close.map((h) => Math.floor(((Math.atan2(h.pos.y - r.pos.y, h.pos.x - r.pos.x) + Math.PI) / (Math.PI / 2)) % 4)));
  return {
    hunters: close.length, sides: quads.size, doing: s.chase?.doing, chaseMin: s.chase ? Math.round(s.t - s.chase.since) : 0,
    asleep: !!r.sleep && !r.hiding, hiding: r.hiding, indoors: !onRoof(s) && inside(grid(s).cellAt(r.pos)), roof: onRoof(s) || undefined, drone: s.runner.stun || undefined,
    empty: (Object.keys(r.needs) as Need[]).filter((k) => r.needs[k] <= 0), wanted: s.wanted, look: r.look, lead: s.chase?.lead, why: s.chase?.why ?? [],
    speed: speedCaught(s),
  };
}
/** Who your outfit makes you look like, as a toast reads it. */
export const lookName = (l: string) => ({ worker: t('an office worker'), cleaner: t('a street cleaner'), visitor: t('a tourist'), local: t('a local'), hacker: t('a hacker') } as Record<string, string>)[l] ?? l;
/** Hunters who see (or hear) it make something of it on their next tick (odd.ts). */
function deed(s: SimState, k: Act, at: Pos = s.runner.pos) { (s.runner.did ??= []).push({ k, t: s.t, at: { ...at } }); }
function witnessOOC(s: SimState, minutes = 30, what = N_('doing something odd'), illegal = false) {
  const r = s.runner, g = grid(s);
  minutes = Math.round(minutes * (1 - skill(s, 'quick')));
  r.oocUntil = Math.max(r.oocUntil, s.t + minutes);
  r.oocWhat = what;
  deed(s, ACT_OF[what] ?? 'rummage');
  for (const n of s.npcs) if (!npcInBed(s, n) && !gawking(s, n) && dist(n.pos, r.pos) < 20 && eyesOn(s, n.pos)) n.suspiciousUntil = s.t + 180;
  thinkLess(s, illegal);
  // A crime has its own shout (crime): no "Weird…" beside it.
  if (!illegal) react(s, REACT[what] ?? REACT.odd);
}
/** What people who like you make of it when they see you do something odd or break the law (decision 222): the chance it
 *  costs you a heart with them, and the game minutes before the same person can think less of you again. A loyal friend
 *  shrugs off anything odd, but a crime can cost you their loyalty. Contacts are crew: nothing shocks them. */
export const SHAME = { odd: 0.35, crime: 0.75, loyal: 0.25, again: 60 };
/** Who sees what you do right now and may like you less for it, nearest first. */
const admirers = (s: SimState, illegal: boolean) => s.npcs.filter((n) => !n.contact && (n.loyal ? illegal : n.affinity > 0) && (n.shamedAt ?? 0) <= s.t && !npcInBed(s, n) && !gawking(s, n) && dist(n.pos, s.runner.pos) < 20 && eyesOn(s, n.pos))
  .sort((a, b) => dist(a.pos, s.runner.pos) - dist(b.pos, s.runner.pos));
/** The one an odd step here and now may cost you a heart with, or null. */
export const oddAdmirer = (s: SimState): Npc | null => (runnerHidden(s) ? null : admirers(s, false)[0] ?? null);
function thinkLess(s: SimState, illegal: boolean) {
  let said = false;
  for (const n of admirers(s, illegal)) {
    n.shamedAt = s.t + SHAME.again;
    if (rand(s) >= (n.loyal ? SHAME.loyal : illegal ? SHAME.crime : SHAME.odd)) continue;
    n.affinity = (n.loyal ? 3 : Math.min(3, n.affinity)) - 1; n.loyal = false;
    // The nearest one says so; that is the street's reaction for now.
    if (said) continue;
    said = true; s.reactAt = s.t;
    toast(s, t('💔 {0} likes you less now.', whoIs(n)), n.pos, { kind: 'npc', id: n.id }, illegal ? pick(s, [t('I thought better of you.'), t('A criminal? You?')]) : pick(s, [t('What is wrong with you?'), t('And I liked you…')]));
  }
}
/** Who is close enough to see what you do right now and would tell on you, nearest first. A friend looks away. */
const onlookers = (s: SimState) => s.npcs.filter((n) => !npcInBed(s, n) && !gawking(s, n) && !n.loyal && dist(n.pos, s.runner.pos) < 20 && eyesOn(s, n.pos)).sort((a, b) => dist(a.pos, s.runner.pos) - dist(b.pos, s.runner.pos));
/** The one who would report a crime you commit here and now, or null: nobody looks, or nobody dares to call. */
export const crimeWitness = (s: SimState): Npc | null => (unreported(s) || runnerHidden(s) ? null : onlookers(s)[0] ?? null);
/** Places whose keeper has a name of their own: inside a sentence, and at its start. */
const TRADE: Partial<Record<PlaceKind, readonly [() => string, () => string]>> = {
  club: [() => t('the bartender'), () => t('The bartender')], lobbyBar: [() => t('the bartender'), () => t('The bartender')],
  bakery: [() => t('the baker'), () => t('The baker')], foodHall: [() => t('the cook'), () => t('The cook')], courthouse: [() => t('the judge'), () => t('The judge')],
};
/** What to call somebody in a line on the screen: a contact by name, everybody else by what they are here. `mid`: inside a sentence. */
export const whoIs = (n: Npc, mid = false): string => {
  if (n.contact) return n.name;
  // Whoever runs a room goes by what the place makes of them: the same job is a bartender in a club and a baker in a bakery.
  const own = n.staff && n.app.work ? TRADE[n.app.work as PlaceKind] : undefined;
  if (own) return mid ? own[0]() : own[1]();
  const k = n.fixer ? 'fixer' : n.staff ? n.staff.job : n.role;
  return (mid ? { fixer: t('the fixer'), barista: t('the barista'), server: t('the waiter'), clerk: t('the clerk'), attendant: t('the attendant'), librarian: t('the librarian'), lecturer: t('the lecturer'), volunteer: t('the volunteer'), worker: t('the clerk'), cleaner: t('the cleaner'), visitor: t('the tourist'), local: t('the local') }
    : { fixer: t('The fixer'), barista: t('The barista'), server: t('The waiter'), clerk: t('The clerk'), attendant: t('The attendant'), librarian: t('The librarian'), lecturer: t('The lecturer'), volunteer: t('The volunteer'), worker: t('The clerk'), cleaner: t('The cleaner'), visitor: t('The tourist'), local: t('The local') })[k];
};
/** Breaking the law (decision 221): on top of looking odd, whoever sees it raises the alarm at once. The nearest hunter who
 *  isn't after you already comes to the spot, and unless you get out of the witness's sight they describe you on the phone. */
function crime(s: SimState, minutes: number, what: string) {
  const w = crimeWitness(s);
  witnessOOC(s, minutes, what, true);
  reported(s, w, what);
}
/** Down to the trains without a ticket (decision 369): whoever sees it still tells on you, but you look like anybody else taking
 *  the metro, so your cover holds. */
function dodgeFare(s: SimState) {
  const w = crimeWitness(s);
  thinkLess(s, true);
  reported(s, w, N_('riding without a ticket'));
}
/** `w` saw your crime, if anybody did, and raises the alarm. */
function reported(s: SimState, w: Npc | null, what: string) {
  const r = s.runner;
  if (!w || s.t - (s.crimeAt ?? -1e9) < CALL.crime) return;
  s.crimeAt = s.t;
  const h = huntersHere(s).filter((x) => x.mode !== 'chase').sort((a, b) => dist(a.pos, r.pos) - dist(b.pos, r.pos))[0];
  if (h) { h.mode = 'investigate'; h.target = { ...r.pos }; h.repathAt = 0; h.giveUpAt = s.t + 60; h.lead = N_('somebody who saw your crime'); }
  w.memory = { at: { ...r.pos }, t: s.t };
  note(s, 'called', t('{0} saw a crime: {1}', whoIs(w), t(what)));
  if (!s.callWarn && s.t - (s.lastCall[s.d] ?? -1e9) >= CALL.cooldown) { s.callWarn = { npc: w.id, d: s.d, until: s.t + CALL.warn, sure: true }; w.path = []; w.idleUntil = s.t + CALL.warn; }
  toast(s, h ? t('🚨 {0} saw that and shouts for the hunters. Get out of sight!', whoIs(w)) : t('🚨 {0} saw that and reaches for the phone. Get out of sight!', whoIs(w)), w.pos, { kind: 'npc', id: w.id }, pick(s, [what === N_('jacked into a corp box') ? t('Hey! Get off that machine!') : t('Thief! Somebody stop them!'), t('Hey! That is a crime!'), t('Hunters! Over here!')]));
}
/** What a local blurts out when they catch you at something odd (playtest feedback: a bubble, no toast). */
const REACT: Record<string, string[]> = localize({
  'hopping a fence': ['😳 Whoa, use the gate!', '🤨 Was that a shortcut?'],
  'crashing over a fence': ['😳 Whoa! You okay?', '😠 Hey, that\'s private!'],
  'climbing into a dumpster': ['😳 Did they just… get in?', '🤢 Ew. Why?'],
  'digging through a bin': ['🤢 Ew, gross.', '🤨 Lose something in there?'],
  'taking somebody\'s laundry': ['🤨 Those aren\'t yours.', '😒 Is that your laundry?'],
  'rummaging in a clothes bin': ['🤨 Those aren\'t yours.', '😒 That\'s for donations!'],
  'sleeping rough': ['😟 You okay down there?', '🤨 Rough night?'],
  'picking a hunter\'s pocket': ['😱 Did they just rob a hunter?!', '😳 I saw that hand!'],
  'jacked into a corp box': ['🤨 Is that… allowed?', '😳 What are you plugging in there?'],
  'sneaking into a van': ['😳 Hey, that\'s not your van!', '🤨 Delivery? Really?'],
  'climbing a building': ['😳 Hey! Get down from there!', '🤨 Parkour? At your age?'],
  'riding a cable': ['😱 Is that… a person on the wire?!', '😳 Whoa!'],
  odd: ['🤨 Weird…'],
  wanted: ['😨 It\'s you… from the screens!', '😠 I know that face!'],
});
/** Locals react out loud to you at most once every 8 game minutes, 2 real seconds at 1× (QA notes), so the street doesn't turn into a chorus. */
export const REACT_GAP = 8;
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

/** What tells hunters where you went (decision 34), the soonest first. `by`: the hunter who sees you go. */
export type Trace = { kind: 'seen' | 'crime' | 'cameras' | 'driver'; delay: number; why: string; by?: Hunter };
/** The nearest hunter who has you in plain sight right now, or null. */
export const hunterWatching = (s: SimState): Hunter | null => huntersHere(s).filter((h) => s.t >= h.blindUntil && dist(h.pos, s.runner.pos) <= hunterSight(s) && looksAt(s, h, s.runner.pos) && grid(s).lineOfSight(h.pos, s.runner.pos) && !smokedOut(s, h.pos, s.runner.pos))
  .sort((a, b) => dist(a.pos, s.runner.pos) - dist(b.pos, s.runner.pos))[0] ?? null;
/** The traces leaving right now would leave. The mark at a metro or a van reads the same list, so it can't promise more than is true. */
export function tracesOf(s: SimState, mode: TravelMode, driver?: Npc): Trace[] {
  const out: Trace[] = [], by = hunterWatching(s);
  if (by) out.push({ kind: 'seen', delay: TRACE_DELAY.seen, why: t('a hunter saw you leave'), by });
  // Somebody saw you go down without a ticket or climb into the van just now, and told them which way you went.
  if ((mode === 'subway' || mode === 'van') && s.t - (s.crimeAt ?? -1e9) < CALL.warn) out.push({ kind: 'crime', delay: TRACE_DELAY.crime, why: t('a witness saw you get on') });
  if (mode === 'subway' && s.wanted >= 2 && !s.perks.includes('transit') && s.corp?.out === undefined) out.push({ kind: 'cameras', delay: TRACE_DELAY.transitLog, why: t('transit logs flagged you') });
  if (mode === 'lift' && driver && !['friendly', 'loyal'].includes(mood(s, driver))) out.push({ kind: 'driver', delay: TRACE_DELAY.driverTalks, why: t('your driver talked') });
  return out.sort((a, b) => a.delay - b.delay);
}
/** A hunter on your heels who gets to you before you are down the metro's steps at `at`, or null. Getting on takes the walk there and
 *  the steps, and a grab lands on all of it. Their run is counted out with the sprint their style and breath allow. */
export function grabOnSteps(s: SimState, at: Pos): Hunter | null {
  const chasing = huntersHere(s).filter((h) => h.mode === 'chase');
  if (!chasing.length) return null;
  const r = s.runner, g = grid(s), stop = g.nearestWalkable(at), me = g.nearestWalkable(r.pos);
  const tiles = (from: Pos, path: Pos[]) => path.reduce((n, q, i) => n + stepLength(i ? path[i - 1] : from, q), 0);
  // You go down from where the steps come into reach.
  const way = dist(me, stop) <= TOUCH ? [] : g.path(me, stop), mine = way.slice(0, way.findIndex((q) => dist(q, stop) <= TOUCH) + 1), stand = mine[mine.length - 1] ?? me;
  const there = tiles(me, mine) / (SPEED.runner * runnerSlow(s) * feet(s)), down = there + RIDE.board;
  const slow = (buffOn(s, 'caltrops') ? JOKER_FX.caltrops.slow : 1) * (implant(s, 'reflex') ? IMPLANT_FX.reflex.slow : 1), dt = 0.25;
  return chasing.find((h) => {
    const max = 100, style = runStyle(h), pace = chaseSpeed(s, h) * slow, sees = g.lineOfSight(h.pos, r.pos);
    /** Can they be within a grab of `p` by then? */
    const gets = (p: Pos, by: number) => {
      // Too far off even at a full sprint: no path to look for.
      if (dist(h.pos, p) - GRAB_RANGE > pace * SPRINT.hunter * by) return false;
      const from = g.nearestWalkable(h.pos), path = g.path(from, p);
      if (!path.length && !eq(from, p)) return false;
      let gap = tiles(from, path), breath = h.breath ?? max, sprint = !!h.sprint, resting = !!h.rest, close = !!h.chasing?.close, dash = !h.chasing || h.chasing.dash;
      for (let u = Math.max(0, (h.reelUntil ?? 0) - s.t); u < by && gap > GRAB_RANGE; u += dt) {
        const near = isClose(gap, sees, close);
        dash = dashes(dash, near && !close, breath / max); close = near;
        resting = needsRest(style, breath / max, resting);
        // You go down out of their sight, so a careful one sprints as well.
        sprint = !h.winded && breath > 0 && wantsSprint(style, { mode: 'chase', role: h.role, sure: true, gap, toGo: gap, sees, losing: true, dash, breath: breath / max, resting, on: sprint });
        if (sprint) breath -= (100 / SPRINT.lasts) * dt;
        gap -= pace * (sprint ? SPRINT.hunter : 1) * dt;
      }
      return gap <= GRAB_RANGE;
    };
    return gets(stand, there + RIDE.board / 2) || gets(stop, down);
  }) ?? null;
}
/** Leave the district. Hunters only follow if something gives you away. */
function depart(s: SimState, mode: TravelMode, to: number, driver?: Npc, lane = 1) {
  const r = s.runner;
  const dest = CITY[to];
  // A station or van bay to arrive at; any street near the middle if the district has none.
  const stop = mode === 'subway' ? dest.grid.spots('S')[0] : mode === 'van' && dest.hasVans ? dest.grid.spots('V')[0] : undefined;
  const at = mode === 'walk' ? gateArrival(to, s.d, lane)
    : mode === 'subway' && stop ? stationTop(cellOf(stop)) : stop ? dest.grid.nearestWalkable(stop)
    : pick(s, dest.streets.filter((p) => dist(p, { x: dest.grid.W / 2, y: dest.grid.H / 2 }) < 60));
  // Hunters on your heels come along (follow.ts). Then nobody else needs to tell them where you went.
  // The trip takes TRAVEL_MIN door to door: the drive you see at either end comes off the time in between.
  const chased = mode === 'van' ? !!s.onboard?.chased || followVan(s, to, null, FOLLOW_HOOKS) : inChase(s);
  const arrive = s.t + Math.max(RIDE_GAP, TRAVEL_MIN[mode] - rideSoFar(s, mode) - rideInEst(to, s.d, mode, at, followed(s)));
  const first = tracesOf(s, mode, driver).filter((x) => !chased || (x.kind !== 'seen' && x.kind !== 'crime'))[0];
  // The metro runs in a loop: whoever saw you go down hears where you come up.
  const loop: Travel['loop'] = mode === 'subway' ? { order: loopOrder(s), i: 0, passed: 0, start: s.d, carried: stopsCarried(s), trace: first && { delay: first.delay, why: first.why } } : undefined;
  if (first && !loop) s.leads.push({ d: to, at, knownAt: arrive + first.delay, why: first.why });
  if (first || chased) sawHabit(s, 'transit');
  if (loop) loop.hunter = followMetro(s, FOLLOW_HOOKS);
  else if (mode === 'walk' || mode === 'lift') followOnFoot(s, mode, to, at, arrive, TRAVEL_MIN.walk - TRAVEL_MIN[mode], FOLLOW_HOOKS);
  if (!loop) note(s, 'move', t('{0} to {1}', ({ walk: t('Walked'), lift: t('Got a lift'), subway: t('Took the metro'), van: t('Hid in a van') } as const)[mode], dest.name), { why: s.follow ? [t('hunters came after you')] : first ? [first.why] : undefined });
  r.sleep = null; r.queue = []; r.current = null; r.path = []; s.goal = null;
  s.talk = null; s.flow = null;
  s.travel = loop ? { mode, from: s.d, to: loop.order[0], depart: s.t, arrive: s.t + LOOP.leg, at: stationOf(loop.order[0]), loop } : { mode, from: s.d, to, depart: s.t, arrive, at };
  if (mode === 'van') s.travel.paint = leaveBay(s);
  s.walkers = []; s.traffic = null; s.onboard = null;
  if (loop) { toast(s, s.perks.includes('transit') ? t('🚇 The cloned pass opens the barrier. The trains run in a circle.') : forgedLeft(s) ? t('🚇 Your ticket opens the barrier. The trains run in a circle.') : t('🚇 You ride without a ticket. The trains run in a circle.')); return; }
  const how = { walk: t('🚶 You head out on foot'), lift: t('🚗 You ride along'), subway: t('🚇 You take the metro'), van: t('📦 You hide between parcels') }[mode];
  toast(s, t('{0} to {1}…', how, dest.name));
}

// ---------- the metro's loop (decision 209) ----------
/** Trains run in a circle through every district with a station. `leg`: game minutes between two stations, whenever you
 *  press Get off. `risk`: the chance a ticket check gets you when you stay on past the first, second, … station. `hunter`: with a
 *  hunter on the train instead (follow.ts), they come this many times as fast and spot you this many times as easily. */
export const LOOP = { leg: 12, risk: [0.05, 0.1, 0.2, 0.35, 0.55, 0.75], hunter: 2 };
/** Game minutes a real second takes on the train. Half the street's speed, so a stop gives you 6 seconds to choose; four
 *  times that once you have pressed Get off, and the street's speed when an inspector has you: nothing left to choose. */
export const loopPace = (l: NonNullable<Travel['loop']>) => MIN_PER_SEC * (l.off ? 2 : l.caught ? 1 : 0.5);
/** The stations ahead of you, the one you stand at last. */
export function loopOrder(s: SimState): number[] {
  const all = metroRing(), i = all.indexOf(s.d);
  return [...all.slice(i + 1), ...all.slice(0, i + 1)];
}
/** The next stops of your ride, the one coming up first: three, or both when the line has only two. */
export function stopsAhead(s: SimState): number[] {
  const l = s.travel?.loop;
  return l ? Array.from({ length: Math.min(3, l.order.length) }, (_, k) => l.order[(l.i + k) % l.order.length]) : [];
}
/** Before the first step of the metro entrance on cell `c`: you go down from there, and come up to it (stairs.ts). */
export const stationTop = (c: Pos): Pos => ({ x: c.x * SCALE + SCALE / 2, y: c.y * SCALE + SCALE - 1 });
const stationOf = (d: number) => stationTop(cellOf(CITY[d].grid.spots('S')[0]));
/** Stops from earlier rides that the inspectors still remember: one is forgotten for each game hour off the trains. */
export const stopsCarried = (s: SimState): number => (s.stops ? Math.max(0, s.stops.n - Math.floor((s.t - s.stops.at) / 60)) : 0);
/** Game minutes left on the ticket that ticket.exe forged, 0 without one. */
export const forgedLeft = (s: SimState) => (buffOn(s, 'ticket') ? s.buffs!.ticket! - s.t : 0);
/** No fare to dodge: the Cloned pass opens the barrier, and so does a forged ticket. */
export const barrierOpen = (s: SimState) => s.perks.includes('transit') || forgedLeft(s) > 0;
/** A found ticket, a forged one that still runs `mins` from now or the Cloned pass: no inspector can touch you. */
const covered = (s: SimState, mins = 0) => !!s.ticket || s.perks.includes('transit') || forgedLeft(s) > Math.max(0, mins);
const stageOf = (stops: number) => Math.min(stops, LOOP.risk.length) - 1;
/** The stops of this ride that count against you: not those you had a ticket for, so they start far off when it runs out. */
export const stopsSeen = (l: NonNullable<Travel['loop']>): number => l.passed - (l.free ?? 0);
/** How close the inspectors are if you stay on past the next station: an index into LOOP.risk (0 off the metro). */
export const checkStage = (s: SimState): number => { const l = s.travel?.loop; return l ? stageOf((l.carried ?? 0) + stopsSeen(l) + 1) : 0; };
/** The same for getting on right now, or null while nobody remembers you (or a ticket or pass covers you). */
export const boardStage = (s: SimState): number | null => { const n = stopsCarried(s); return n && !covered(s) ? stageOf(n) : null; };
/** The chance staying on past the next station gets you caught, or null off the metro. A ticket that runs out before the train is there
 *  doesn't cover that check, and the mark says so a whole leg ahead. */
export const loopRisk = (s: SimState): number | null => (s.travel?.loop?.hunter !== undefined ? Math.min(1, LOOP.risk[hunterStage(s.travel.loop.passed + 1)] * LOOP.hunter) : s.travel?.loop ? covered(s, s.travel.arrive - s.t) ? 0 : LOOP.risk[checkStage(s)] : null);
/** How close a hunter on the train is once you have stayed on past `passed` stations: twice as fast as an inspector. An index into LOOP.risk. */
export const hunterStage = (passed: number) => Math.min(LOOP.risk.length, 2 * passed) - 1;
/** An inspector comes through: caught, and you're out at the next station. A hunter: they have you. */
function ticketCheck(s: SimState, risk: number) {
  if (rand(s) >= risk) return;
  s.travel!.loop!.caught = true;
  if (s.travel!.loop!.hunter !== undefined) { toast(s, t('🔦 The flashlight stops on your face. The hunter has you!')); return; }
  toast(s, t('🎫 Ticket check! They throw you out at the next station.'));
}
/** Back on the trains too soon: the first leg is checked like the stop you would have stayed on for, so hopping off and on
 *  again is no way round the risk. */
function checkBoarding(s: SimState) {
  const l = s.travel!.loop!, n = l.carried ?? 0;
  l.boarded = true;
  if (n && !l.passed && l.hunter === undefined && !covered(s)) ticketCheck(s, LOOP.risk[stageOf(n)]);
}
/** Get off at the station the train is coming to. It gets there when it gets there: pressing early saves no time. */
export function getOff(s: SimState) {
  const tr = s.travel;
  if (!tr?.loop || tr.loop.off || tr.loop.caught) return;
  tr.loop.off = true;
}
/** The hunter on the train had you all the way to the next station: that's it, unless an implant gets you out of the grip up there. */
function ledOff(s: SimState, id: number, at: Pos) {
  const g = grid(s), h = offTheTrain(s, id, g.nearestWalkable({ x: at.x + 1, y: at.y + 1 }));
  s.runner.pos = g.nearestWalkable(at);
  if (shrugOff(s, h)) { s.chase = null; return; }
  s.result = { kind: 'caught', text: t('A hunter found you on the metro.'), by: id };
  note(s, 'end', t('Grabbed on the metro'), { why: [t('stayed on the train with a hunter on board')], lead: s.chase?.lead, scene: catchScene(s) });
  if (speedCaught(s)) countFeat(s, 'speedhunts');
}
/** The train pulls out again with you on board: a ticket check may get you, and then you're out at the next station. */
function rideOn(s: SimState) {
  const tr = s.travel!, l = tr.loop!;
  const risk = loopRisk(s)!;
  ticketCheck(s, risk);
  if (!risk && l.hunter === undefined) l.free = (l.free ?? 0) + 1;
  l.passed++; l.i = (l.i + 1) % l.order.length;
  tr.from = tr.to; tr.to = l.order[l.i]; tr.at = stationOf(tr.to);
  tr.depart = s.t; tr.arrive = s.t + LOOP.leg;
}

// ---------- your rides on screen (owner QA, Dec 2026, traffic.ts RIDE) ----------
/** The shortest trip between districts (game minutes): the drive you see at each end never eats all of it. */
export const RIDE_GAP = 3;
/** Minutes of this trip already spent on screen: getting in, and the drive to the road out. */
const rideSoFar = (s: SimState, mode: TravelMode) => (mode !== 'walk' && s.onboard && s.onboard.to !== null ? s.t - s.onboard.started : 0);
/** Minutes the end of a trip will take on screen: the drive in from the road to the curb (by the blocks between), then
 *  getting out; up the metro stairs. */
function rideInEst(to: number, from: number, mode: TravelMode, at: Pos, quick: boolean): number {
  if (mode === 'walk') return 0;
  if (mode === 'subway') return RIDE.alight;
  const p = wayIn(to, from);
  return (mode === 'van' ? stowFor({ phase: 'out', quick }) : RIDE.alight) + (p ? (Math.abs(p.x - at.x) + Math.abs(p.y - at.y)) / (VEH[mode === 'van' ? 'van' : 'car'].speed * TRAFFIC.mine) : 0);
}
const mixPos = (a: Pos, b: Pos, k: number): Pos => { const e = k * k * (3 - 2 * k); return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e }; };
/** How far through getting in (or out) you are, 0 to 1. */
export const onboardK = (s: SimState, o: Onboard) => (o.phase === 'drive' ? 1 : Math.min(1, Math.max(0, (s.t - o.since) / (o.mode === 'van' ? stowFor(o) : o.phase === 'in' ? RIDE.board : RIDE.alight))));
/** The top of the metro stairs at the station nearest `p` in district `d` (tiles), or null if it has no metro. */
export function stairsNear(d: number, p: Pos): Pos | null {
  const cs = CITY[d].grid.cells('S');
  if (!cs.length) return null;
  const at = (c: Pos) => ({ x: (c.x + 0.5) * SCALE - 0.5, y: (c.y + 0.54) * SCALE - 0.5 });
  return cs.map(at).reduce((a, b) => (dist(b, p) < dist(a, p) ? b : a));
}
const ensureTraffic = (s: SimState): Traffic => (s.traffic && s.traffic.d === s.d ? s.traffic : (s.traffic = fillTraffic(s.d, s.t, s.rng0, s.vans)));
/** Make room at a curb: anything standing within a car's length of it drives on, but for the van of a bay. */
const clearCurb = (tr: Traffic, at: Pos) => { tr.cars = tr.cars.filter((o) => o.bay || dist(o.pos, at) >= 7); };
/** The courier van of the van bay by `at`: the one you hide in, standing where you see it. A run saved before every bay had one gets it now. */
function bayVan(s: SimState, at: Pos): Vehicle | null {
  const c = bayOf(s.d, at);
  if (!c) return null;
  const curb = bayCurb(s.d, c), tr = ensureTraffic(s), v = tr.cars.find((o) => o.kind === 'van' && o.stopUntil !== undefined && dist(o.pos, curb.pos) < 6);
  if (v) { v.bay = true; return v; }
  clearCurb(tr, curb.pos);
  const nv = bayVanAt(s.d, c, s.t, ++tr.seq, s.rng0, s.vans);
  tr.cars.push(nv);
  return nv;
}
/** Your van leaves the district: another one takes its place at the bay, in another paint. Returns the paint of yours. */
function leaveBay(s: SimState): number | undefined {
  const paint = s.onboard?.paint, c = paint === undefined ? null : bayOf(s.d, s.onboard!.from);
  if (c) (s.vans ??= {})[bayKey(s.d, c)] = (paint! + 1) % VEH_PAINT.van.length;
  return paint;
}
/** A friend's car waits at the curb by the lift's meeting point, a real car in the traffic (it fades in there, a block or
 *  two off). Once no lift is planned it drives off. `at`: the meeting point now (getting in). */
function liftCar(s: SimState, at?: Pos): Vehicle | null {
  const tr = s.traffic;
  if (!tr || tr.d !== s.d) return null;
  const goal = at ?? (s.escort?.lift !== undefined ? s.escort.at : s.goal?.lift !== undefined && s.goal.d === s.d ? s.goal.at : null);
  const waiting = tr.cars.filter((v) => v.lift && v.stopUntil === Infinity && s.onboard?.car !== v.id);
  if (!goal) { for (const v of waiting) v.stopUntil = s.t + 2; return null; }
  // Never on top of a bay's van: behind it then, clear of its back doors.
  const near = curbBeside(s.d, goal, 'car'), by = tr.cars.find((o) => o.bay && dist(o.pos, near.pos) < 7), curb = by ? curbBeside(s.d, { x: by.pos.x - Math.cos(by.dir) * 9, y: by.pos.y - Math.sin(by.dir) * 9 }, 'car') : near;
  const v = waiting.find((x) => dist(x.pos, curb.pos) < 3);
  if (v) return v;
  clearCurb(tr, curb.pos);
  const host = s.escort?.npc ?? s.goal?.npc ?? 0;
  const nv = parkedAt(s.d, 'car', curb, s.t, ++tr.seq, trafficDice(s.rng0, host * 101 + s.d, 5), true);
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
  r.queue = []; r.current = null; r.path = []; r.idle = null; r.drive = null; s.goal = null; s.talk = null; s.escort = null;
  if (mode === 'subway' ? !stairs : !car) { depart(s, mode, to, driver); return; }
  if (car) { car.mine = true; car.stopUntil = Infinity; car.alarm = undefined; car.route = []; car.v = 0; }
  const door = stairs ?? carDoor(car!, 1);
  s.onboard = {
    mode, phase: 'in', since: s.t, started: s.t, car: car?.id, to, from: { ...r.pos }, door,
    ...(driver && car ? { driver: driver.id, driverFrom: { ...driver.pos }, driverDoor: carDoor(car, -1) } : {}), ...(mode === 'van' && car ? { paint: car.paint } : {}), ...(mode === 'van' && inChase(s) ? { quick: true } : {}),
  };
  // The driver drops the parcels and gets in: once you are inside and quiet, or at a run when all hell breaks loose.
  if (mode === 'van' && car) car.crew = { way: 'in', at: s.t, ...(s.onboard.quick ? { quick: true } : {}), ...(car.crew?.way === 'off' && s.t - car.crew.at < DRIVER.away * MIN_PER_SEC ? { away: true } : {}) };
}
/** Pulled up at the curb at the end of your ride in: out of the door onto the sidewalk. */
function stepOut(s: SimState, v: Vehicle | null) {
  const o = s.onboard!, r = s.runner, g = grid(s);
  const door = v ? carDoor(v, 1) : { ...r.pos }, out = g.nearestWalkable(v ? carDoor(v, 1, v.kind === 'van' ? 1.5 : 1.6) : r.pos);
  o.phase = 'out'; o.since = s.t; o.door = door; o.from = out;
  r.pos = { ...door };
  // The van stays where it parked, and its driver gets out first (stowaway.ts). A friend drives on.
  if (o.mode === 'van') o.quick = inChase(s) || undefined;
  if (v && o.mode === 'van') { v.stopUntil = Infinity; v.v = 0; v.crew = { way: 'out', at: s.t }; }
  else if (v) v.stopUntil = Math.min(v.stopUntil ?? Infinity, s.t + RIDE.alight + 2);
}
/** Your ride in, on screen (see Onboard): a car or van in down the road from where you came, to the curb by `tr.at`
 *  (a van to the van bay, if there is one); up the metro stairs. Walking needs neither. */
function rideInto(s: SimState, tr: Travel) {
  const r = s.runner, g = grid(s);
  if (tr.mode === 'walk') return;
  if (tr.mode === 'subway') {
    const st = stairsNear(s.d, tr.at);
    if (!st) return;
    s.onboard = { mode: 'subway', phase: 'out', since: s.t, started: s.t, to: null, from: { ...tr.at }, door: st, ...(tr.loop?.caught ? { thrown: true } : {}) };
    r.pos = { ...st };
    return;
  }
  const kind = tr.mode === 'van' ? 'van' : 'car', bay = tr.mode === 'van' ? bayOf(s.d, tr.at) : null;
  // The bay is yours: from now on the van you came in is the one that stands there.
  if (bay && tr.paint !== undefined) (s.vans ??= {})[bayKey(s.d, bay)] = tr.paint;
  const traffic = ensureTraffic(s), curb = bay ? bayCurb(s.d, bay) : curbBeside(s.d, tr.at, kind);
  if (bay) traffic.cars = traffic.cars.filter((o) => dist(o.pos, curb.pos) >= 7); else clearCurb(traffic, curb.pos);
  const v = rideIn(s.d, kind, tr.from, curb, traffic.seq + 1, s.t, trafficDice(s.rng0, s.t, 77), tr.paint);
  if (!v) return;
  traffic.seq++;
  if (bay) v.bay = true;
  traffic.cars = traffic.cars.filter((o) => o.bay || dist(o.pos, v.pos) >= 9);
  traffic.cars.push(v);
  s.onboard = { mode: tr.mode, phase: 'drive', since: s.t, started: s.t, car: v.id, to: null, from: { ...tr.at }, door: { ...v.pos } };
  r.pos = { ...v.pos };
}
/** Getting in, riding, getting out (see Onboard). Your vehicle drives in the traffic (runTraffic moves it). */
function runOnboard(s: SimState) {
  const o = s.onboard!, r = s.runner, v = carOf(s, o.car), drv = o.driver !== undefined ? s.npcs[o.driver] : undefined;
  r.path = []; r.queue = []; r.drive = null; r.current = null; r.idle = null;
  const k = onboardK(s, o);
  const stow = v ? stowAt(o, v, s.t) : null;
  if (o.phase === 'in') {
    r.pos = stow?.pos ?? mixPos(o.from, o.door, k);
    if (drv && o.driverFrom && o.driverDoor) { drv.pos = mixPos(o.driverFrom, o.driverDoor, k); drv.path = []; }
    if (k < 1) return;
    if (o.mode === 'van' && !o.chased) o.chased = followVan(s, o.to!, v ?? null, FOLLOW_HOOKS);
    if (o.mode === 'subway' || !v || !rideOut(s.d, v, o.to!, trafficDice(s.rng0, s.t, v.id))) { if (drv && o.driverFrom) drv.pos = { ...o.driverFrom }; depart(s, o.mode, o.to!, drv); return; }
    v.stopUntil = undefined; v.v = 0; v.crew = undefined;
    // On the road it is a van like any other.
    v.bay = undefined;
    o.phase = 'drive'; o.since = s.t;
    toast(s, o.mode === 'van' ? o.quick ? t('📦 The doors slam. The van pulls out.') : t('📦 You pull the doors shut. The driver noticed nothing.') : t('🚗 Doors shut. You pull away from the curb.'));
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
  r.pos = stow?.pos ?? mixPos(o.door, o.from, k);
  // The van is a parked one from now on.
  if (k >= 1) { r.pos = { ...o.from }; s.onboard = null; if (v && o.mode === 'van') v.mine = undefined; }
}

function arrive(s: SimState) {
  const tr = s.travel!;
  s.travel = null;
  (s.leftAt ??= {})[s.d] = s.t;
  s.d = tr.to;
  const grabbed = tr.loop?.caught ? tr.loop.hunter : undefined;
  if (grabbed === undefined) leaveTrain(s, tr.to, tr.at);
  if (tr.loop) {
    s.stops = { n: Math.min(LOOP.risk.length, (tr.loop.carried ?? 0) + stopsSeen(tr.loop) + (covered(s) ? 0 : 1)), at: s.t };
    if (tr.loop.trace) s.leads.push({ d: tr.to, at: tr.at, knownAt: s.t + tr.loop.trace.delay, why: tr.loop.trace.why });
    // The machine sold you a way past every check until the doors open, and it remembers where it took you.
    // A forged one keeps it in your pocket: no machine sold that, so none remembers it.
    if (s.ticket && !forgedLeft(s)) { s.ticket = false; s.leads.push({ d: tr.to, at: tr.at, knownAt: s.t + TRACE_DELAY.transitLog, why: t('the ticket machine logged your trip') }); }
    note(s, 'move', t('{0} to {1}', t('Took the metro'), CITY[tr.to].name));
  }
  if (!tr.loop || tr.loop.start !== tr.to) { bump(s, 'travel'); if (tr.mode === 'subway' || tr.mode === 'van') countFeat(s, 'rides'); }
  s.npcs = s.people[tr.to];
  const g = grid(s);
  s.runner.pos = { ...tr.at }; s.runner.z = 0;
  for (const h of huntersHere(s)) if (hz(h) || h.climb) { h.z = 0; h.climb = null; h.via = null; h.pos = g.nearestWalkable(h.pos); }
  // The district carried on without you: people are wherever their day takes them.
  for (const n of s.npcs) { n.pos = n.staff ? onTheWay(n, s.t) : whereNow(s, g, n); n.path = []; n.indoors = undefined; n.through = undefined; }
  if (s.t - ((s.leftAt ?? {})[s.d] ?? -1e9) >= AWAY) settleLaundry(s, s.d);
  for (const h of huntersHere(s)) { h.suspicion = 0; h.rise = undefined; if (h.mode !== 'patrol') { h.mode = 'patrol'; h.target = null; h.path = []; } }
  // Nobody stands where you step out (decision 85): hunters too close or in view move off out of sight.
  for (const h of huntersHere(s)) if (!clearOf(s, h.pos)) { h.pos = safeSpot(s, h.pos); h.path = []; }
  const tail = s.leads.filter((l) => l.d === tr.to).sort((a, b) => a.knownAt - b.knownAt)[0];
  if (sayComing(s)) { /* said */ }
  else if (tail) {
    const mins = Math.max(1, Math.round(tail.knownAt - s.t));
    toast(s, t('👣 Followed! {0}{1}. A hunter gets here in {2} min: move away now.', tail.why[0].toUpperCase(), tail.why.slice(1), mins));
    note(s, 'tracked', t('Followed to {0}: {1}', CITY[tr.to].name, tail.why));
  } else toast(s, `📍 ${CITY[tr.to].icon} ${CITY[tr.to].name}`);
  if (grabbed !== undefined) { ledOff(s, grabbed, tr.at); return; }
  if (tr.loop?.caught) inspectorAt(s, tr.at);
  rideInto(s, tr);
  carIntoTown(s, carOf(s, s.onboard?.car));
}
/** Thrown off the metro: a hunter is already waiting up on the street, a few seconds away. */
export const INSPECTOR = { away: 22, stays: 30 };
function inspectorAt(s: SimState, at: Pos) {
  const g = grid(s), near = (h: Hunter) => dist(h.pos, at);
  const h = huntersHere(s).filter((x) => x.mode !== 'chase').sort((a, b) => near(a) - near(b))[0];
  if (!h) { toast(s, t('🎫 Thrown out at {0}.', CITY[s.d].name)); return; }
  const spots = CITY[s.d].streets.filter((p) => dist(p, at) >= INSPECTOR.away - 6);
  h.pos = { ...(spots.length ? spots : CITY[s.d].streets).reduce((a, b) => (Math.abs(dist(b, at) - INSPECTOR.away) < Math.abs(dist(a, at) - INSPECTOR.away) ? b : a)) };
  h.path = []; h.mode = 'investigate'; h.target = g.nearestWalkable(at); h.tz = 0; h.repathAt = 0; h.giveUpAt = s.t + INSPECTOR.stays; h.lead = N_('a ticket check');
  toast(s, t('🎫 Thrown out at {0}. A hunter is waiting: move.', CITY[s.d].name), h.pos, { kind: 'hunter', id: h.id }, t('📻 Fare dodger. Checking them.'));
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
const headcount = (s: SimState) => CITY.map((c) => s.hunters.filter((h) => beatOf(h) === c.id).length);
/** A sighting goes out on the radio: the other hunters here fan out around where you were seen, to cut you off. */
export function radioCall(s: SimState, spotter: Hunter) {
  const g = grid(s), at = { ...s.runner.pos };
  if (!s.track || s.track.d !== s.d || s.track.t < s.t) s.track = { d: s.d, at, t: s.t, vx: s.rVel?.x ?? 0, vy: s.rVel?.y ?? 0 };
  const free = crewHere(s).filter((h) => h !== spotter && h.mode !== 'chase');
  // Chain of command (owner QA, Dec 2026): with an elite or the boss here, the radio carries orders and the others spread
  // out ahead of you. Rookies alone only pass the sighting on: each comes over to where you were seen, on their own.
  // The operator at the HQ does it from there when nobody of rank is around (corp.ts).
  const lead = leaderIn(s), desk = lead ? null : deskOn(s);
  free.forEach((h, i) => {
    h.mode = 'investigate'; h.target = (lead || desk ? cutOff(s, h, i, free.length) : null) ?? at; h.role = undefined;
    h.repathAt = 0; h.giveUpAt = s.t + RADIO.giveUp * (lead && corpHas(s, 'pincer', lead) ? SKILL_K.pincer : 1); h.lead = lead || desk ? N_('a radio call') : N_('a sighting'); h.aimAt = s.t;
  });
  const say = lead ? rankLine(s, spotter, LINES.spot[rankOf(spotter)], free.find((h) => rankOf(h) < rankOf(spotter)) ?? free[0]) : rankLine(s, spotter, LINES.info);
  toast(s, !free.length ? '' : lead ? t('📻 {0} {1} gives the order: {2} more hunter{3} moving to cut you off.', rankName(rankOf(lead)), lead.name, free.length, free.length === 1 ? '' : 's')
    : desk ? t('📻 The operator at the HQ passes it on: {0} more hunter{1} moving to cut you off.', free.length, free.length === 1 ? '' : 's')
    : t('📻 A rookie calls it in. {0} more hunter{1} heading to where you were seen.', free.length, free.length === 1 ? '' : 's'), spotter.pos, { kind: 'hunter', id: spotter.id }, say);
  if (free[0]) toast(s, '', free[0].pos, { kind: 'hunter', id: free[0].id }, lead || desk ? rankLine(s, free[0], LINES.answer[rankOf(free[0])]) : rankLine(s, free[0], LINES.infoAnswer));
  // Sometimes the whole crew comes: hunters from next door drive over.
  if (s.mob && s.t < s.mob.until) return;
  if (rand(s) >= MOB.chance + MOB.perStar * s.wanted + (corpHas(s, 'reinforce') ? SKILL_K.reinforce : 0)) return;
  const was = new Map(s.hunters.map((h) => [h, h.district])), joiners = callOver(s, s.d, at, MOB.joiners, s.t + MOB.lasts);
  if (!joiners.length) return;
  const from = joiners.map((h) => CITY[was.get(h)!].name);
  note(s, 'called', t('Radio call: hunters from {0} are coming', [...new Set(from)].join(t(' and '))));
  toast(s, t('📻 The boss{0} calls "All units!" Hunters from {1} are on their way.', bossOf(s) ? `, ${bossOf(s)!.name},` : '', [...new Set(from)].join(t(' and '))));
}
/** Up to `n` calm hunters from other districts, next door first, drive over to `at` in district `d` and stay until `until`.
 *  'all': every one of them, whatever they were doing, in by every road at once and round the spot. */
function callOver(s: SimState, d: number, at: Pos, n: number | 'all', until: number, from?: number): Hunter[] {
  const gates = Object.entries(CITY[d].gates) as [Side, number][], count = headcount(s), all = n === 'all';
  const joiners = s.hunters.filter((h) => h.district !== d && (from === undefined || h.district === from) && onDuty(h) && (all ? !h.road?.car : h.mode === 'patrol' && !h.road))
    .sort((a, b) => (gates.some(([, to]) => to === a.district) ? 0 : 1) - (gates.some(([, to]) => to === b.district) ? 0 : 1) || count[beatOf(b)] - count[beatOf(a)])
    .slice(0, all ? undefined : n);
  if (!joiners.length) return joiners;
  // One call at a time: whoever was still on the way somewhere else stays home.
  s.leads = s.leads.filter((l) => !l.mob);
  s.mob = { until, d, members: joiners.map((h) => h.id) };
  if (all) {
    const g = CITY[d].grid, ring = backupSlots(g, { seen: at, at, eta: s.t, ux: 0, uy: 0, v: 0 }, []);
    joiners.forEach((h, i) => s.leads.push({
      d, at: g.nearestWalkable(gateCell(gates[i % gates.length][0])), knownAt: s.t + MOB.delay + Math.floor(i / gates.length) * MOB.behind,
      why: t('a mob from {0}', whence(h)), mob: true, all: joiners.length, target: ring[i % ring.length].at,
    }));
    return joiners;
  }
  // Two or more from one place come in their car, if it is free (corp.ts).
  const ride = crewByCar(s, joiners, d, at, MOB.delay);
  for (const h of joiners) {
    if (ride.includes(h)) continue;
    const side = gates.find(([, to]) => to === h.district)?.[0] ?? gates[0][0];
    s.leads.push({ d, at: CITY[d].grid.nearestWalkable(gateCell(side)), knownAt: s.t + MOB.delay, why: t('a mob from {0}', whence(h)), mob: true, target: at });
  }
  return joiners;
}
/** Up to `n` hunters from here fall for a lie and look for you in district `d` until `until`. */
export const lure = (s: SimState, d: number, n: number, until: number) => callOver(s, d, pick(s, CITY[d].streets), n, until, s.d);
/** The district a hunter is in, or on the way from. */
const whence = (h: Hunter) => CITY[h.road?.from ?? h.district].name;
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
  // Into a corner of the map (decision 322): the nearest waits where you have to come out, the others further along that street.
  const way = cornered(s);
  if (way) {
    const nearer = crewHere(s).filter((o) => o !== h && o.mode !== 'chase' && dist(o.pos, way.exit) < dist(h.pos, way.exit)).length;
    h.waitUntil = s.t + way.spots[way.spots.length - 1].far / runSpeed(tk) + PURSUIT.slack;
    return nearer ? alongStreets(g, way.exit, way.ux, way.uy, nearer * PURSUIT.ring) : way.exit;
  }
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
// ---------- the corners of the map (decision 322; geometry in corners.ts) ----------
/** How fast they take you to be: as fast as they saw, and never slower than a run. */
const runSpeed = (tk: { vx: number; vy: number }) => Math.max(SPEED.runner * CHASE_RUN, Math.hypot(tk.vx, tk.vy));
/** Your only way on, if you were last seen running round a corner of the map down on the street. */
function cornered(s: SimState): OnlyWay | null {
  const tk = s.track;
  return tk && tk.d === s.d && (tk.z ?? 0) === 0 ? onlyWay(grid(s), tk.at, tk.vx, tk.vy) : null;
}
/** Where a chaser runs to be on your way out of a corner before you, or null to run after you: only while somebody sees you. */
function cutCorner(s: SimState, h: Hunter, dt: number): Pos | null {
  if (h.mode !== 'chase' || hz(h) || !s.track || s.t - s.track.t > dt * 1.01) return null;
  const way = cornered(s), at = way && headOff(grid(s), way, runSpeed(s.track), h.pos, chaseSpeed(s, h) * (h.sprint ? SPRINT.hunter : 1));
  if (at && s.chase && !s.chase.corner) {
    s.chase.corner = true;
    toast(s, '', h.pos, { kind: 'hunter', id: h.id }, line(s, h, [t('📻 They ran into the corner. Only one way out!'), t('📻 Corner! I\'ll be there when they come out.')]));
  }
  return at;
}
// ---------- the hunt after they lose sight of you (decision 176; geometry in pursuit.ts) ----------
const chaseSpeed = (s: SimState, h: Hunter) => (rules(s).pace / 100) * SPEED.chase * CHASE_RUN * (h.nemesis?.traits.includes('sprinter') ? 1.12 : 1) * readK(h, 'sprint') * (1 + WANTED_BOOST.speed * s.wanted);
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
  const all = crewHere(s).filter((o) => o !== h && o.mode !== 'chase' && o.prey === undefined && !hz(o) && !o.climb);
  // Only an elite or the boss boxes the spot in (owner QA, Dec 2026). Rookies on their own pass it on: the nearest comes over.
  const lead = leaderIn(s);
  const backup = lead ? all : all.sort((a, b) => dist(a.pos, p.at) - dist(b.pos, p.at)).slice(0, deskOn(s) ? 2 : 1);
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
  const cut = hunt.cut && leaderIn(s) && crewHere(s).filter((o) => o !== by && o.mode !== 'chase' && o.prey === undefined && !hz(o) && !o.climb).sort((a, b) => dist(a.pos, hunt.cut!) - dist(b.pos, hunt.cut!))[0];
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
  if (h.role === 'search' && !h.lookIn && (!h.target || (dist(h.pos, h.target) < 2 && !h.path.length))) {
    const lead = leaderIn(s), R = searchRadius((s.t - hunt.searchSince) * (lead && corpHas(s, 'sweep', lead) ? SKILL_K.sweep : 1));
    if (searchDoors(s, h, R)) return;
    h.target = searchPoint(g, hunt, R, () => rand(s)); h.tz = 0; h.repathAt = 0;
  }
}
/** The close pings' search in your district, if one is on. */
export const combHere = (s: SimState) => (s.comb?.crew && s.comb.d === s.d && s.t < s.comb.until ? s.comb : null);
/** Two pings close together (comb.ts): these hunters look at everyone and check every hiding place at or between them. */
function startComb(s: SimState, hs: Hunter[], lead: string | null): boolean {
  const two = closePings(s.ping.trail);
  s.comb = null;
  if (!two || two[1].d !== s.d || s.travel || !hs.length) return false;
  const [a, b] = two, blur = Math.max(COMB.beside, PING.blur * Math.max(a.r, b.r)), stops = combStops(district(s), a.at, b.at, blur);
  // The two spots themselves too, so they walk through the whole area and meet who is there. Pings on one corner are one spot.
  for (const p of dist(a.at, b.at) < SCALE ? [b.at] : [b.at, a.at]) { const at = grid(s).nearestWalkable(p); stops.push({ kind: 'spot', at, z: 0, cell: cellOf(at) }); }
  s.comb = { d: s.d, since: s.t, until: s.t + COMB.lasts, lead, stops, a: { ...a.at }, b: { ...b.at }, blur, crew: hs.map((h) => h.id), seen: [] };
  for (const h of hs) joinComb(s, h);
  toast(s, '', hs[0].pos, { kind: 'hunter', id: hs[0].id }, line(s, hs[0], COMB_SAY.start));
  // Under the lid you hear it: no sleeping through the search for you.
  if (s.runner.sleep && s.runner.hiding) wake(s, t('⚠️ Two pings in one place. They are coming to look in here.'));
  return true;
}
const COMB_SAY = localize({
  start: ['📻 Same block twice. They\'re hiding here. Check everyone and everything.', '📻 Two pings, one block. Open every lid, look at every face.'],
  spot: ['The ping was right here.', 'Somebody here is not who they say.'],
  face: ['You. Look at me.', 'Hold on. Let me see your face.', 'Stop. Who are you?'],
  you: ['You there. Let me have a look at you.', 'Hold on. I don\'t know your face.'],
  fine: ['Not the one. Go on.', 'Fine. Move along.'],
  bin: ['Anyone in there?', 'Let\'s see what\'s under the lid.'],
  room: ['Nobody leaves. I\'m having a look round.', 'Seen a hacker in here?'],
  park: ['Check behind the trees.', 'Nobody on the grass?'],
  roof: ['Let\'s see who\'s up here.', 'Nice view. Anybody here?'],
  locked: ['Locked. Moving on.', 'Closed. Nobody in there.'],
  done: ['📻 Checked everything. They\'re gone.', '📻 Nothing here. Back on patrol.'],
});
/** Take the next place to check, or go back on patrol when none is left. */
function joinComb(s: SimState, h: Hunter) {
  const c = combHere(s), st = c && nextStop(c.stops, h.pos, SPEED.investigate);
  h.comb = undefined;
  if (!c || !st) { h.target = null; h.giveUpAt = s.t; return; }
  st.by = h.id; st.late = s.t + stopCost(h.pos, st, SPEED.investigate) * 3 + COMB.slack;
  h.comb = { stop: c.stops.indexOf(st) };
  h.mode = 'investigate'; h.role = undefined; h.tail = undefined; h.lead = c.lead;
  toStop(s, h, c, st);
}
/** Set off for the place this hunter checks next. */
function toStop(s: SimState, h: Hunter, c: Comb, st: Stop) {
  // A locked place: they try the door.
  h.target = st.kind === 'room' && locked(s, st.cell) ? doorstep(grid(s), st.cell) : { ...((st.kind === 'bin' && nearestOf(grid(s), sidesOf(grid(s), centre(st.cell)) ?? [], h.pos)) || st.at) };
  h.tz = st.z; h.repathAt = 0; h.path = []; h.giveUpAt = c.until;
}
/** One tick of a hunter checking hiding places. True when they have just found you in one. */
function runComb(s: SimState, h: Hunter): boolean {
  const c = combHere(s), st = c?.stops[h.comb!.stop];
  // Something else came up, or the search is over: somebody else may take this place.
  if (!c || !st || st.by !== h.id || h.mode !== 'investigate' || h.role || h.tail || h.check || h.recheckAt !== undefined || h.prey !== undefined || h.lead !== c.lead) {
    if (st && st.by === h.id) st.by = undefined;
    h.comb = undefined;
    return false;
  }
  if (h.climb) return false;
  if (st.kind === 'room') heardComing(s, h, st.cell);
  if (h.comb!.since === undefined && lookAt(s, h, c, st)) return false;
  if (h.comb!.since === undefined) {
    if (hz(h) === st.z && h.target && dist(h.pos, h.target) < 2.5) {
      const mid = centre(st.cell), shut = st.kind === 'room' && !eq(cellOf(h.pos), st.cell);
      h.comb!.since = s.t; h.target = { ...h.pos }; h.path = [];
      h.peek = { a: Math.atan2(mid.y - h.pos.y, mid.x - h.pos.x), until: s.t + COMB.look[st.kind] };
      toast(s, '', h.pos, { kind: 'hunter', id: h.id }, line(s, h, COMB_SAY[shut ? 'locked' : st.kind]));
      // The last moment to get out.
      if (inHere(s, h, st)) toast(s, t('⚠️ A hunter is about to look in here.'));
      if (st.kind === 'room') outOfBed(s, h, st.cell);
    } else if (s.t >= st.late!) { st.done = true; joinComb(s, h); }
    return false;
  }
  if (s.t < h.comb!.since + COMB.look[st.kind]) return false;
  st.done = true;
  if (inHere(s, h, st)) return true;
  joinComb(s, h);
  if (!h.comb && c.stops.every((x) => x.done)) toast(s, '', h.pos, { kind: 'hunter', id: h.id }, line(s, h, COMB_SAY.done));
  return false;
}
/** Where somebody they look at stands (Comb.seen), or null once they are gone. */
function faceAt(s: SimState, who: string): Pos | null {
  const id = Number(who.slice(1)), n = who[0] === 'n' ? s.npcs[id] : undefined;
  return who[0] === 'w' ? passerBy(s, id)?.pos ?? null : n && !npcInBed(s, n) ? n.pos : null;
}
/** Held up by a hunter who is looking at them right now. */
const faced = (s: SimState, who: string) => !!s.comb && s.hunters.some((h) => h.district === s.d && h.comb?.face?.who === who && h.comb.face.since !== undefined);
/** On the way to the next place they look at everyone they meet: up to them, a look at their face, and on. True while they do. */
function lookAt(s: SimState, h: Hunter, c: Comb, st: Stop): boolean {
  const g = grid(s), me = h.comb!, now = s.t;
  const onWay = (p: Pos) => inComb(c, p) && g.lineOfSight(h.pos, p);
  if (!me.face) {
    if (hz(h)) return false;
    const taken = new Set([...c.seen, ...huntersHere(s).flatMap((o) => (o.comb?.face ? [o.comb.face.who] : []))]);
    let who: string | null = null, near: number = COMB.face.reach;
    const meet = (k: string, p: Pos) => { const d = dist(p, h.pos); if (d < near && !taken.has(k) && onWay(p)) { near = d; who = k; } };
    for (const n of s.npcs) if (n && !npcInBed(s, n) && s.talk?.npc !== n.id) meet(`n${n.id}`, n.pos);
    for (const w of s.walkers ?? []) if (w.kind === 'npc') meet(`w${w.id}`, w.pos);
    if (!who) return false;
    me.face = { who, late: now + COMB.face.chase };
  }
  const f = me.face, p = faceAt(s, f.who);
  if (f.since === undefined && p && now < f.late && inComb(c, p)) {
    if (dist(p, h.pos) > COMB.face.stand || !g.lineOfSight(h.pos, p)) { if (!h.target || dist(h.target, p) > 1) { h.target = { ...p }; h.tz = 0; h.repathAt = 0; } return true; }
    f.since = now; h.target = { ...h.pos }; h.path = [];
    h.peek = { a: Math.atan2(p.y - h.pos.y, p.x - h.pos.x), until: now + COMB.face.look };
    toast(s, '', h.pos, { kind: 'hunter', id: h.id }, line(s, h, COMB_SAY.face));
    return true;
  }
  if (f.since !== undefined && p && now < f.since + COMB.face.look) return true;
  // Looked at, or gone: either way they don't go after this one again.
  if (f.since !== undefined) toast(s, '', h.pos, { kind: 'hunter', id: h.id }, line(s, h, COMB_SAY.fine));
  c.seen.push(f.who); me.face = undefined;
  st.late = now + stopCost(h.pos, st, SPEED.investigate) * 3 + COMB.slack;
  toStop(s, h, c, st);
  return false;
}
/** You are somebody too: a hunter searching the block who sees you there comes to look at you, crowd or not. By day it is the
 *  check you know (street.ts), else they keep to your heels until you have been calm for a while (`TAIL`). */
function suspectYou(s: SimState, h: Hunter, c: Comb, checks: boolean) {
  if (checks) { checkNext(s, h, false); h.target = { ...s.runner.pos }; h.tz = 0; h.repathAt = 0; h.path = []; h.giveUpAt = s.t + STREET.recheck; }
  else { h.suspicion = Math.max(h.suspicion, LONE.floor); h.tail = { since: s.t, seenAt: s.t }; h.repathAt = 0; h.path = []; }
  h.lead = c.lead;
  toast(s, t('👀 They look at everyone here. A hunter comes to look at you: stay calm.'), h.pos, { kind: 'hunter', id: h.id }, line(s, h, COMB_SAY.you));
  note(s, 'tracked', t('Two pings on one block: a hunter came to look at you'));
}
/** They had their look at you, and you are nobody: the others searching hear it too. */
function clearedYou(s: SimState) {
  const c = combHere(s);
  if (!c) return;
  c.seen.push(YOU);
  for (const h of huntersHere(s)) if (h.comb) h.suspicion = Math.min(h.suspicion, 30);
}
/** Are you hidden in the place this hunter has just looked into: under that lid, or behind that room's restroom door? */
function inHere(s: SimState, h: Hunter, st: Stop): boolean {
  const r = s.runner;
  if (s.travel || s.onboard) return false;
  if (st.kind === 'bin') return r.hiding && !!r.bin && eq(cellOf(r.bin), st.cell);
  return st.kind === 'room' && behindDoor(s, h, st.cell);
}
// ---------- going into a place to look (lookin.ts) ----------
const LOOK_SAY = localize({
  suspicious: ['They went in here. I know it.', 'Somebody just came in here. Who was it?'],
  beds: ['Bed check. Faces up, please.', 'Just looking who sleeps here tonight.'],
  ping: ['The ping was close. Nobody leaves.', 'I\'m having a look round. Stay where you are.'],
  expected: ['This is where I\'d hide.', 'They have to be somewhere here.'],
} satisfies Record<LookWhy, string[]>);
/** What a hunter came for when nothing about you did: no reason to look into the places near it. */
const NOT_YOU: ReadonlySet<string> = new Set([N_('a car alarm'), N_('the stolen tapes'), N_('a ticket check'), N_('a hacker on the run'), N_('another hacker\'s ping'), N_('an alarm in a closed place'), N_('a door left ajar')]);
/** Send this hunter into the room at `cell`. */
function goIn(s: SimState, h: Hunter, cell: Pos, why: LookWhy, nth = 1) {
  const g = grid(s), at = g.nearestWalkable(centre(cell));
  h.lookIn = { cell, why, at, nth, late: s.t + (dist(h.pos, at) / SPEED.investigate) * 3 + LOOK_IN.slack };
  h.mode = 'investigate'; h.tail = undefined;
  h.target = { ...at }; h.tz = 0; h.repathAt = 0; h.path = []; h.giveUpAt = h.lookIn.late + LOOK_IN.look;
  (s.lookedIn ??= {})[roomKey(s, cell)] = s.t;
}
/** The nearest of these rooms worth a look: not locked, not looked into lately, and nobody is on the way there. */
function worthALook(s: SimState, at: Pos, reach: number, since: number): Pos | null {
  const crew = huntersHere(s);
  return doorsNear(district(s), at, reach).find(({ cell }) => !locked(s, cell) && (s.lookedIn?.[roomKey(s, cell)] ?? -Infinity) < since && !crew.some((o) => o.lookIn && eq(o.lookIn.cell, cell)))?.cell ?? null;
}
/** A hunter got to where something sent them and you are not to be seen. Is there a door you may have gone through? Then in they go. */
function tryDoors(s: SimState, h: Hunter, nth = 1): boolean {
  if (bare(s) || s.travel || hz(h) || h.climb || h.op || h.role || h.comb || h.prey !== undefined || NOT_YOU.has(h.lead ?? '') || nth > LOOK_IN.most || (nth === 1 && s.t < (h.doorsAgain ?? 0))) return false;
  const p = s.ping.last, pinged = !!p && p.d === s.d && s.t - p.t <= PING.search + LOOK_IN.slack && (h.lead === 'a ping' || !h.lead);
  const lately = s.t - LOOK_IN.again;
  if (pinged) {
    const near = worthALook(s, p.at, p.r + LOOK_IN.beside, Math.max(lately, p.t));
    if (near) { goIn(s, h, near, 'ping', nth); return true; }
    const ahead = nth === 1 && worthALook(s, h.pos, LOOK_IN.door, lately);
    if (ahead) goIn(s, h, ahead, 'expected', nth);
    return !!ahead;
  }
  // They lost you at this door: it does not matter who looked in there before.
  const door = nth === 1 && h.lead !== BEDS_LEAD && worthALook(s, h.pos, LOOK_IN.door, s.t);
  if (door) goIn(s, h, door, 'suspicious', nth);
  return !!door;
}
/** Searching after a chase, the places near where they expect you come first. */
function searchDoors(s: SimState, h: Hunter, reach: number): boolean {
  const hunt = huntHere(s), cell = hunt && !hz(h) && !h.climb && worthALook(s, hunt.at, reach + LOOK_IN.beside, hunt.since);
  if (cell) goIn(s, h, cell, 'expected');
  return !!cell;
}
/** Once a night somebody comes round to the shelter's beds. */
function runBeds(s: SimState) {
  if (bare(s) || !within(hour(s.t), ROOMS.shelter.beds) || huntOn(s)) return;
  const night = nightOf(s.t), c = district(s);
  for (const { cell, step } of doorsOf(c)) {
    const key = roomKey(s, cell);
    if (placeAt(c, cell) !== 'shelter' || s.bedRounds?.[key] === night) continue;
    const due = bedsDue(s.rng0, cell, night);
    if (s.t < due) continue;
    // Too late for tonight, or somebody has been through the beds already.
    const h = s.t > due + LOOK_IN.again || (s.lookedIn?.[key] ?? -Infinity) > due - LOOK_IN.again ? null
      : huntersHere(s).filter((o) => o.mode === 'patrol' && onDuty(o) && !o.op && !o.base && o.holds === undefined && !hz(o) && !o.climb).sort((a, b) => dist(a.pos, step) - dist(b.pos, step))[0];
    // Nobody free: as soon as somebody is.
    if (h === undefined) continue;
    (s.bedRounds ??= {})[key] = night;
    if (!h) continue;
    h.lead = BEDS_LEAD; goIn(s, h, cell, 'beds');
  }
}
/** You are in the room at `cell` (its doorway counts). */
const youIn = (s: SimState, cell: Pos) => { const c = roomIn(s); return !!c && eq(c, cell); };
/** You hear them at the door, in time to get up or get out. Nobody sleeps through it. */
function heardComing(s: SimState, h: Hunter, cell: Pos) {
  const me = h.lookIn ?? h.comb;
  if (!me || me.told || !youIn(s, cell) || dist(h.pos, doorstep(grid(s), cell)) > LOOK_IN.warn) return;
  me.told = true;
  const say = t('⚠️ A hunter is coming in here.');
  if (s.runner.sleep) wake(s, say); else toast(s, say);
}
/** They stand before the bed you went back to: up you get. In hacker gear you have a moment to run. */
function outOfBed(s: SimState, h: Hunter, cell: Pos) {
  if (!s.runner.sleep || !youIn(s, cell)) return;
  wake(s, t('🛏️ A hunter pulls your blanket away.'));
  h.reelUntil = Math.max(h.reelUntil ?? 0, s.t + COMB.startle);
}
/** One tick of a hunter who goes into a place to look. True when they have just found you behind the restroom door. */
function runLookIn(s: SimState, h: Hunter, sees: boolean): boolean {
  const me = h.lookIn!, there = h.target && dist(h.target, me.since === undefined ? me.at : h.pos) < 1;
  // Something else came up.
  if (h.mode !== 'investigate' || (h.role && h.role !== 'search') || h.tail || h.check || h.comb || h.prey !== undefined || !there) { h.lookIn = undefined; return false; }
  heardComing(s, h, me.cell);
  // You are in there with them: they want to see your face.
  if (sees && youIn(s, me.cell) && dist(h.pos, me.at) < SCALE && s.t >= h.blindUntil && !checksOn(s) && !inChase(s)) {
    h.lookIn = undefined;
    h.suspicion = Math.max(h.suspicion, LONE.floor); h.tail = { since: s.t, seenAt: s.t }; h.role = undefined; h.doorsAgain = s.t + LOOK_IN.rest;
    toast(s, t('👀 A hunter looks round in here and stops at you: stay calm.'), h.pos, { kind: 'hunter', id: h.id }, line(s, h, COMB_SAY.you));
    note(s, 'tracked', t('A hunter came in and had a look at you'));
    return false;
  }
  if (me.since === undefined) {
    if (dist(h.pos, me.at) < 2.5 || (!h.path.length && eq(cellOf(h.pos), me.cell))) {
      const mid = centre(me.cell);
      me.since = s.t; h.doorsAgain = s.t + LOOK_IN.rest; h.target = { ...h.pos }; h.path = []; h.giveUpAt = s.t + LOOK_IN.look + 1;
      h.peek = { a: Math.atan2(mid.y - h.pos.y, mid.x - h.pos.x), until: s.t + LOOK_IN.look };
      toast(s, '', h.pos, { kind: 'hunter', id: h.id }, line(s, h, LOOK_SAY[me.why]));
      if (behindDoor(s, h, me.cell)) toast(s, t('⚠️ A hunter is about to look in here.'));
      outOfBed(s, h, me.cell);
    } else if (s.t >= me.late || locked(s, me.cell)) doneLooking(s, h);
    return false;
  }
  if (s.t < me.since + LOOK_IN.look) return false;
  if (behindDoor(s, h, me.cell)) { h.lookIn = undefined; return true; }
  doneLooking(s, h);
  return false;
}
/** Nobody in there: on to the next place, back to the search, or back on patrol. */
function doneLooking(s: SimState, h: Hunter) {
  const { cell, nth, why } = h.lookIn!;
  h.lookIn = undefined;
  s.lookedIn![roomKey(s, cell)] = s.t;
  if (h.role === 'search') { h.target = null; h.giveUpAt = huntHere(s)?.until ?? s.t; return; }
  if (why !== 'beds' && tryDoors(s, h, nth + 1)) return;
  h.giveUpAt = s.t; h.waitUntil = undefined; h.doorsAgain = s.t + LOOK_IN.rest;
}
/** Are you behind the restroom door of the room this hunter stands in? */
const behindDoor = (s: SimState, h: Hunter, cell: Pos) => inRestroom(s) && youIn(s, cell) && eq(cellOf(h.pos), cell);
/** They found you in there: out you come, and the hunter needs a moment. */
function flush(s: SimState, h: Hunter) {
  const r = s.runner;
  h.reelUntil = s.t + COMB.startle;
  if (r.hiding) { leaveBin(s); toast(s, t('🗑️ A hunter opens the lid and finds you. Run!')); }
  else { r.idle = null; toast(s, t('🚪 A hunter forces the restroom door. Run!')); }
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
  release(s, h);
  h.district = l.d; if (s.corp) h.post = l.d;
  h.pos = (s.d === l.d && stepIn(s, h, pocketBehind(l.d, l.at))) || (s.d === l.d && !clearOf(s, l.at) ? safeSpot(s, l.at) : { ...l.at });
  h.path = []; h.mode = 'investigate'; h.target = CITY[l.d].grid.nearestWalkable(l.target ?? l.at);
  h.giveUpAt = s.t + 60; h.repathAt = 0; h.suspicion = 0; h.lead = N_('a radio call'); h.role = undefined; h.tail = undefined;
  if (l.all) {
    // Pulled off whatever they were doing where you were: on foot, on the ground, and in the search as long as it lasts.
    h.z = 0; h.climb = null; h.via = null; h.prey = undefined; h.tz = 0; h.lead = N_('a speedhunt ping');
    if (s.hunt?.d === l.d) { h.role = 'search'; h.giveUpAt = s.hunt.until; }
    const first = !s.mob!.members.some((id) => id !== h.id && s.hunters[id].district === l.d);
    if (first && s.d === l.d && !s.travel) toast(s, t('🛡️ The whole crew follows the ping: {0} more hunters are coming in.', l.all), h.pos, { kind: 'hunter', id: h.id }, t('📻 New ping. Close in from all sides!'));
    return;
  }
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
  // The boss keeps the crew together for a speedhunt.
  if (s.t >= s.nextSpread && !s.speed?.hunt && !s.speed?.plan) {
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
  const h = s.hunters.find((x) => x.district === o.from && beatOf(x) === o.from && onDuty(x) && x.mode === 'patrol' && rankOf(x) === ROOKIE && !x.nemesis && !(o.from === s.d && !s.travel && g.lineOfSight(x.pos, s.runner.pos)));
  if (!h) return;
  const was = h.district, here = !s.travel && (was === s.d || o.to === s.d);
  if (here) {
    const where = CITY[o.to].name;
    if (boss.district === s.d) toast(s, '', boss.pos, { kind: 'hunter', id: boss.id }, fill(line(s, boss, LINES.order as unknown as string[]), { to: h.name, d: where }));
    if (was === s.d) toast(s, t('📻 Boss {0} sends {1} to {2}.', boss.name, h.name, where), h.pos, { kind: 'hunter', id: h.id }, fill(line(s, h, LINES.orderAnswer as unknown as string[]), { d: where }));
  }
  s.bossAt = s.t;
  const into = splitOne(s, o.from, o.to, h);
  if (into && h.road) h.road.sent = true;
  if (into && !h.road && h.district === o.to && o.to === s.d && !s.travel) toast(s, t('📻 Boss {0} sent {1} here. They think you\'re an easy mark.', boss.name, h.name), h.pos, { kind: 'hunter', id: h.id }, t('📻 Boss sent me. Where are they?'));
}
/** One calm hunter leaves `from` (out of your sight if you're there) and starts patrolling `to`. */
function splitOne(s: SimState, from: number, to: number, who?: Hunter) {
  const r = s.runner, g = CITY[from].grid;
  // Officers hold their district; rookies are the ones who get moved.
  const h = who ?? [...s.hunters.filter((x) => x.district === from && beatOf(x) === from && onDuty(x) && x.mode === 'patrol' && !(from === s.d && !s.travel && g.lineOfSight(x.pos, r.pos)))].sort((a, b) => rankOf(a) - rankOf(b))[0];
  if (!h) return false;
  // Off they go, in the car if it is free (corp.ts).
  if (s.corp) { h.post = to; sendTo(s, h, to, 'post', CORP_HOOKS); return true; }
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
  if (!pocket) return null;
  const d = dist(pocket, s.runner.pos);
  return d >= hunterSight(s) + 4 || (d >= VIEW + 4 && !grid(s).lineOfSight(pocket, s.runner.pos)) ? { ...pocket } : null;
}
/** Passers-by (owner, Dec 2026): now and then someone from next door comes in by one road and leaves by another, and the
 *  walkers keep their distance from everyone. Their own dice (hashed from the run and the clock), so they change nothing. */
const PASSER_LOOKS: Walker['look'][] = ['worker', 'visitor', 'local', 'cleaner'];
/** Far from everyone: a gap in the list of who stands where. */
const NOWHERE: Pos = { x: -1e9, y: -1e9 };
/** Crowds (owner QA, Dec 2026, transit.ts crowdFor): how many and how often follow the district and the hour; some come
 *  in by a road, some up out of the metro (in twos and threes at rush hour), and leave by a road out or the metro. */
function runWalkers(s: SimState, dt: number) {
  const d = district(s), g = d.grid, ws = (s.walkers ??= []);
  if (s.walkerAt === undefined) s.walkerAt = s.t + TRANSIT.every[0];
  if (s.t >= s.walkerAt && !roadsShut(s)) {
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
      // Those who live here come out of a house, or go home into one (homes.ts); never where somebody is in the doorway or on the step.
      const doors = frontDoors(d), free = (q: FrontDoor) => ![s.runner, ...s.npcs, ...ws].some((m) => dist(m.pos, q.step) < 3), door = (j: number) => { const q = doors[Math.floor(ki(j) * doors.length)]; return q && free(q) ? q : null; };
      const out = !up && ki(20) < LOCALS.out[hr < 12 ? 0 : 1] ? door(21) : null, home = ki(22) < LOCALS.in[hr < 17 ? 0 : 1] ? door(23) : null, into = home && home !== out ? home : null;
      const from = out ? { ...out.step } : up ? g.nearestWalkable({ x: metros[0].x + (i % 2 ? 1 : -1) * i, y: metros[0].y + 1 }) : pocketEnd(g, a, la);
      const down = !into && !up && metros.length > 0 && ki(6) < 0.25;
      const exit = into ? { ...into.step } : down ? metros[Math.floor(ki(8) * metros.length)] : pocketEnd(g, b, lb);
      const id = (s.walkerSeq = (s.walkerSeq ?? 0) + 1);
      ws.push({ kind: 'npc', id, pos: from, path: [], progress: 0, exit, to: down || into ? -1 : d.gates[b]!, metro: down, speed: TRANSIT.npcSpeed * (0.9 + ki(9) * 0.25),
        look: PASSER_LOOKS[Math.floor(ki(6) * PASSER_LOOKS.length)], app: stranger(rngOf(s.rng0 * 13 + id * 7717 + s.d * 101)), waited: 0, ...(up ? { from: { ...from }, born: s.t, up: true } : {}), ...(out ? { through: { t: s.t, way: 'out' as const, at: { ...out.step } } } : {}), ...(into ? { home: true as const } : {}) });
    }
  }
  if (!ws.length) return;
  const others: Pos[] = [s.runner.pos, ...s.npcs.filter((n) => !npcInBed(s, n)).map((n) => n.pos), ...huntersHere(s).map((h) => h.pos)];
  for (const x of s.rivals ?? []) if (x.body && x.d === s.d) others.push(x.body.pos);
  const cars = s.traffic, blocked = cars && cars.cars.length ? (p: Pos) => !!vehicleAt(cars, p, BODIES.car) : undefined;
  // Everyone walks in turn and minds where the others stand by now, but not their own spot.
  const first = others.length;
  for (const w of ws) others.push(w.pos);
  for (const [i, w] of [...ws].entries()) {
    if (faced(s, `w${w.id}`)) continue; // a hunter looks at them (comb.ts)
    if (passing(w.through, s.t)) continue; // in their doorway
    others[first + i] = NOWHERE;
    let gone = w.through?.way === 'in';
    if (!gone && stepWalker(g, w, dt, others, blocked)) {
      if (w.home && doorAtStep(d, w.exit) && dist(w.pos, w.exit) < 1.5) { w.through = { t: s.t, way: 'in', at: { ...w.exit } }; w.path = []; w.progress = 0; } else gone = true;
    }
    if (gone) ws.splice(ws.indexOf(w), 1); else others[first + i] = w.pos;
  }
}
/** Somebody who brushed you off can be asked again after this long (game minutes). */
export const HAIL_AGAIN = 120;
/** The passer-by with this id; the hunters who walk off among them have nothing to say to you. */
export const passerBy = (s: SimState, id: number): Walker | null => s.walkers?.find((w) => w.kind === 'npc' && w.id === id) ?? null;
/** The guest of the room you are in with this id (guests.ts). */
export function guestHere(s: SimState, id: number): Guest | null {
  const q = guestBy(grid(s), id, hour(s.t)), c = q && roomIn(s);
  return c && eq(q.room, c) ? q : null;
}
/** Can you speak to people at all right now? Not from a roof, a bin, a bed or a locked restroom, nor in a chase. */
const canSpeak = (s: SimState) => !onRoof(s) && !inChase(s) && !bare(s) && !s.runner.hiding && !s.runner.sleep && !inRestroom(s);
const guestKey = (s: SimState, id: number) => `${s.d}:${id}`;
/** When you last asked them. */
const askedAt = (s: SimState, who: Stranger) => (who.kind === 'walker' ? passerBy(s, who.id)?.askedAt : s.guestsAsked?.[guestKey(s, who.id)]);
export type Stranger = { kind: 'walker'; id: number } | { kind: 'guest'; id: number };
export const canHail = (s: SimState, who: Stranger) => canSpeak(s) && !!(who.kind === 'walker' ? passerBy(s, who.id) : guestHere(s, who.id)) && s.t - (askedAt(s, who) ?? -1e9) >= HAIL_AGAIN;
/** A guest you just spoke to at a shelf turns to you while they answer. */
export const turnedToYou = (s: SimState, q: Guest) => q.act === 'browse' && q.kind !== 'arcade' && s.t - (askedAt(s, { kind: 'guest', id: q.id }) ?? -1e9) < 12;
/** You try to chat with a passer-by or a room's guest (owner, Dec 2026). They say why not and go on with what they do. It wins
 *  nothing, costs nothing, hides you from no check and rolls no dice, so these people still change nothing in a run. */
export function hail(s: SimState, who: Stranger): boolean {
  if (!canHail(s, who)) return false;
  const again = askedAt(s, who) !== undefined;
  if (who.kind === 'walker') {
    const w = passerBy(s, who.id)!;
    w.askedAt = s.t;
    toast(s, '', w.pos, who, again ? t('Still no.') : passerLine(w, CITY[w.to]?.name ?? null, hour(s.t)));
  } else {
    const q = guestHere(s, who.id)!;
    (s.guestsAsked ??= {})[guestKey(s, who.id)] = s.t;
    toast(s, '', guestPos(q), who, guestLine(q, again));
  }
  return true;
}

/** Set off a car's alarm (traffic, owner QA, Dec 2026). */
function finishCar(s: SimState, a: Extract<Action, { kind: 'spot' }>) {
  const r = s.runner, v = carOf(s, a.veh), g = grid(s);
  if (!v) { toast(s, t('🚗 It drove off.')); return; }
  s.used.alarm = s.t + CARS.cool; deed(s, 'alarm', v.pos);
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
  if (!onRoof(s) && !runnerHidden(s) && s.onboard?.mode !== 'van') put(r.pos, 'runner', 0);
  for (const x of s.npcs) if (x && !npcInBed(s, x) && s.stay?.npc !== x.id && s.onboard?.driver !== x.id) put(x.pos, 'npc', x.id);
  for (const h of huntersHere(s)) if (!hz(h) && !h.climb) put(h.pos, 'hunter', h.id);
  for (const w of s.walkers ?? []) put(w.pos, 'walker', w.id);
  // The driver getting out of the van you came in: cars wait for them.
  const out = s.onboard?.mode === 'van' && s.onboard.phase === 'out' ? carOf(s, s.onboard.car) : undefined, crew = out?.crew?.way === 'out' ? crewAt(s.d, out, s.t) : null;
  if (crew) put(crew.pos, 'walker', -1);
  for (const x of s.rivals ?? []) if (x.body && x.d === s.d && !x.body.z) put(x.body.pos, 'rival', x.id);
  FOOT.length = n;
  return FOOT;
}
/** The driver of the van you came in, where it has no bay to unload at: round the front to the sidewalk, and off to their next door. */
function driverWalksOff(s: SimState) {
  const v = s.traffic!.cars.find((x) => driverOff(x, s.t)), at = v && crewAt(s.d, v, s.t), g = grid(s);
  if (!v || !at) return;
  v.crew = { way: 'off', at: s.t };
  const [front, side] = roundFront(v), walk = g.nearestWalkable(side), back = onVan(v, -VEH.van.len / 2 - 1.4, 0);
  // Away from the van, never past the back doors you are about to come out of.
  const far = (from: Pos, e: { exit: Pos }) => g.path(from, e.exit).slice(0, 24), past = (e: { exit: Pos }) => Math.min(...far(walk, e).map((p) => dist(p, back)), 8);
  const out = [...Object.values(district(s).gates), -1].flatMap((to) => { const e = typeof to === 'number' ? wayOut(s.d, walk, to) : null; return e ? [{ ...e, past: past(e) }] : []; }).sort((x, y) => y.past - x.past)[0];
  if (!out) return;
  // Round the front of the van to the sidewalk, unless they would only turn there and come back.
  const turns = far(walk, out).some((p) => dist(p, front) < 2), way = turns ? [front, g.nearestWalkable(front)] : [front, side, walk];
  (s.walkers ??= []).push({ kind: 'npc', id: (s.walkerSeq = (s.walkerSeq ?? 0) + 1), pos: at.pos, path: footsteps([at.pos, ...way]), progress: 0, exit: out.exit, to: -1, metro: out.metro, speed: TRANSIT.npcSpeed, look: 'worker', app: courierApp(v.paint), waited: 0, crew: v.id });
}
/** Traffic (owner QA, Dec 2026, traffic.ts): moves the cars and reacts to what they did. Drivers honk at people in the
 *  road (at you, it turns heads: hunters who see you grow suspicious); people jump at a near miss; a passenger gets out at
 *  a stop and walks off; a van you ride that leaves down a road out takes you to the next district. */
function runTraffic(s: SimState, dt: number) {
  if (s.travel || s.result) return;
  if (!s.traffic || s.traffic.d !== s.d) s.traffic = fillTraffic(s.d, s.t, s.rng0, s.vans);
  const r = s.runner, g = grid(s);
  liftCar(s);
  driverWalksOff(s);
  s.traffic.shut = roadsShut(s);
  const ev = stepTraffic(s.traffic, s.t, dt, s.rng0, onFoot(s));
  runTailCar(s, dt);
  const o = s.onboard;
  if (o?.phase === 'drive') { const v = carOf(s, o.car); if (v) r.pos = { ...v.pos }; }
  for (const e of ev) {
    if (o && o.car === e.car && o.phase === 'drive') {
      // Your ride: out down the road (on to the trip), or pulled up at the curb (you get out).
      if (e.kind === 'gone' && o.to !== null) { const drv = o.driver !== undefined ? s.npcs[o.driver] : undefined; if (drv && o.driverFrom) drv.pos = { ...o.driverFrom }; depart(s, o.mode, o.to, drv); return; }
      if (e.kind === 'stop' && o.to === null) { stepOut(s, carOf(s, o.car)); continue; }
      if (e.kind === 'gone') { stepOut(s, null); continue; }
    }
    if (e.kind === 'gone') continue;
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
      // Out of the car's door: the first step is from its side to the curb.
      const off = dist(e.at, at) || 1, side = { x: at.x + ((e.at.x - at.x) / off) * 1.4, y: at.y + ((e.at.y - at.y) / off) * 1.4 };
      ws.push({ kind: 'npc', id, pos: side, path: [at], progress: 0, exit: out.exit, to: -1, metro: out.metro, speed: TRANSIT.npcSpeed,
        look: PASSER_LOOKS[Math.floor(k(2) * PASSER_LOOKS.length)], app: stranger(rngOf(s.rng0 * 13 + id * 7717 + s.d * 101)), waited: 0, from: side, born: s.t });
      continue;
    }
    // A honk or a hard brake: only heard and seen near you.
    const near = dist(e.at, r.pos) < 45;
    if (e.who === 'runner') {
      if (e.kind === 'brake') toast(s, t('🚗 SCREECH! A car stops a hand\'s width from you.'));
      else {
        s.honkAt = s.t;
        toast(s, t('📯 HONK! A driver leans on the horn at you. Heads turn.'));
        deed(s, 'honk');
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
    const free = s.hunters.filter((h) => h.district !== l.d && onDuty(h) && !h.road).sort((a, b) => (a.district === s.d ? 1 : 0) - (b.district === s.d ? 1 : 0))[0];
    if (!free) continue;
    seeOff(s, free, l.d);
    release(s, free);
    free.district = l.d; if (s.corp) free.post = l.d;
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
    // Staying jacked in, and digging on under the lid, are the same go: no wait in between.
    const w = spotWait(s, a.verb, a.at), on = a.verb === 'jack' && (a.dest ?? 1) > 1;
    if (w.wait > 0 && !on) {
      toast(s, t('⏳ Not again yet: try in {0}.', w.wait >= 60 ? `${Math.ceil(w.wait / 60)}h` : t('{0} min', Math.ceil(w.wait))));
      return;
    }
    if (!on) markUsed(s, a.verb, a.at);
    if (a.spot === 'traffic') { finishCar(s, a); return; }
    if (MOVE_VERBS.has(a.verb)) { finishRoof(s, a); return; }
    if (a.verb === 'drink') { r.needs.thirst = 100; toast(s, t('💧 You drink your fill from the fountain.')); }
    if (a.verb === 'search') {
      // Under the lid nobody sees you dig (decision 173).
      if (!r.hiding) witnessOOC(s, 30, N_('digging through a bin'));
      const scav = buffOn(s, 'binmap') || implant(s, 'forager') ? 0 : 1 - skill(s, 'scav'), roll = rand(s);
      bump(s, 'bin'); countFeat(s, 'searches');
      if (roll < LIMIT.bin.empty * scav) toast(s, t('🗑️ Nothing but wet cardboard.'));
      else if (roll < (LIMIT.bin.empty + LIMIT.bin.spoiled) * scav) {
        eat(s, 10, false);
        r.needs.thirst = Math.max(0, r.needs.thirst - LIMIT.bin.spoiledThirst);
        toast(s, t('🤢 The scraps were off. You feel sick and parched.'));
      } else { eat(s, 25, false); toast(s, t('🗑️ Scraps. Better than nothing.')); }
      if (roll >= (LIMIT.bin.empty + LIMIT.bin.spoiled) * scav) maybeLoot(s, LOOT.bin * (buffOn(s, 'binmap') ? JOKER_FX.binmap.loot : 1) * (implant(s, 'forager') ? IMPLANT_FX.forager.loot : 1));
      if (spotWait(s, 'search', a.at).wait > 0) toast(s, t('🗑️ This bin is picked clean. Give it a few hours.'));
    }
    if (a.verb === 'pickup') {
      const i = s.clues.findIndex((c) => c.d === s.d && eq(c.at, a.at));
      if (i >= 0) {
        s.clues.splice(i, 1);
        r.clues++;
        note(s, 'clue', t('Key shard {0}/{1} recovered', r.clues, shardsNeeded(s)));
        if (bare(s)) { toast(s, t('💾 You have it. The exit is open: walk out.')); return; }
        earn(s, 'shard'); loot(s, 1);
        // The whole key always points at the door: you never end up with nowhere to look.
        const all = shardsNeeded(s), whole = r.clues >= all;
        if (whole && doorLead(s) !== 'found') { if (doorLead(s) === 'signal') narrow(s.exit); s.exit.known = true; }
        toast(s, whole ? doorLead(s) === 'found' ? t('💾 Key decrypted! The backdoor in {0} {1}.', CITY[s.exit.d].name, doorWhen(s)) : t('💾 Key decrypted! The backdoor is somewhere in {0}. It {1}.', CITY[s.exit.d].name, doorWhen(s)) : t('💾 Key shard {0}/{1} recovered. Decrypting… {2}%', r.clues, all, Math.round((r.clues / all) * 100)));
        if (!rules(s).hacks) return;
        // One chase hack is always on offer (chases are where runs end), then two from the whole pool (decision 184).
        // A full deck gets the offer too: the new hack replaces an old one, or you skip it (decision 215).
        const k = Math.pow(LUCK_STEP, luck(s)), pool = hacksOnOffer(s), first = drawJokers(pool.filter((j) => JOKER_DEFS[j].group === 'chase'), 1, k, () => rand(s));
        s.draft = [...first, ...drawJokers(pool.filter((j) => !first.includes(j)), 2, k, () => rand(s))];
        toast(s, t('{0} Pick a {1}!', CAT.joker.emoji, CAT.joker.one));
      }
    }
    if (a.verb === 'leave') {
      if (canEscape(s)) escape(s);
      else toast(s, t('🚪 Sealed until {0}.', exitAt(runDays(s)))); // only the bot asks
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
        earn(s, 'vault', r.pos);
      }
      witnessOOC(s, 10, N_('hopping a fence'));
      if (!vault && !s.perks.includes('lightfeet') && rand(s) < LIMIT.hopSnag) {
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
    if (a.verb === 'jack') jackIn(s, a.at, a.dest ?? 1);
    if (a.verb === 'sleep' || a.verb === 'nap' || a.verb === 'bed') bedDown(s, a);
    if (a.verb === 'read' || a.verb === 'news') readNotices(s, a.verb === 'news', a.at);
    if (a.verb === 'swap') {
      const looks = (['worker', 'cleaner', 'visitor', 'local'] as Role[]).filter((l) => l !== r.look);
      newLook(s, pick(s, looks));
      if (a.spot === 'clothes') witnessOOC(s, 30, N_('rummaging in a clothes bin'));
      toast(s, t('👕 You rummage out a new outfit: you look like {0} now.', lookName(r.look)));
      maybeLoot(s, LOOT.clothes);
    }
    if (a.verb === 'take') {
      if (!takeBag(s, a.at)) toast(s, t('🧺 Somebody was faster. No bag left.'));
      else {
        newLook(s, otherLook(s));
        toast(s, t('🧺 You walk off with a laundry bag: you look like {0} now.', lookName(r.look)));
        crime(s, LAUNDRY.odd, TAKING);
      }
    }
    if (a.verb === 'unpeg') {
      newLook(s, otherLook(s));
      toast(s, t('👕 Still damp, but it fits: you look like {0} now.', lookName(r.look)));
      crime(s, LAUNDRY.odd, TAKING);
    }
    if (a.verb === 'leftovers') {
      if (s.t < s.cooldown.leftovers) toast(s, t('☕ "You already asked. Give it a while."'));
      else {
        const st = waiterAt(s, a.spot, a.at), who = st ? { kind: 'npc' as const, id: st.id } : undefined;
        if (!serving(s, 'leftovers')) toast(s, t('☕ "Not now. We hand out leftovers from {0}."', fmtH(LEFTOVERS.from)), st?.pos, who, t('Not now, sorry.'));
        else {
          s.cooldown.leftovers = s.t + COOLDOWN.leftovers;
          eat(s, LEFTOVERS.food);
          toast(s, t('🥐 They hand you a bag of pastries.'), st?.pos, who, t('Take these, they\'d only go in the bin.'));
        }
      }
    }
    if (a.verb === 'dryer') crime(s, LAUNDRY.odd, TAKING);
    if (a.verb === 'dryer') {
      newLook(s, pick(s, OUTFITS.filter((l) => l !== r.look)));
      toast(s, t('🧺 Someone\'s forgotten laundry fits: you look like {0} now.', lookName(r.look)));
      maybeLoot(s, LOOT.clothes);
    }
    if (a.verb === 'soup') {
      if (s.t < s.cooldown.soup) toast(s, t('🍲 "One bowl each, love. Come back later."'));
      else {
        s.cooldown.soup = s.t + ROOMS.shelter.soupEvery;
        eat(s, ROOMS.shelter.food);
        toast(s, t('🍲 A hot bowl of soup.'));
      }
    }
    if (a.verb === 'tap') {
      r.needs.thirst = 100;
      toast(s, t('🚰 The shopkeeper lets you use the tap in the back.'));
    }
    if (a.verb === 'sink') { r.needs.thirst = 100; toast(s, a.spot === 'shelter' ? t('🚰 A volunteer hands you a cup of water. Then another.') : t('🚰 You drink from the utility sink. Nobody looks up from their laundry.')); }
    if (a.verb === 'order' && !cupOf(s, a.spot, a.at)) toast(s, t('☕ Nobody is serving right now.'));
    if (a.verb === 'snack' || a.verb === 'trays' || a.verb === 'bread') {
      eat(s, FOOD[a.verb]);
      if (a.verb === 'trays') witnessOOC(s, 15, N_('eating off a tray'));
      if (a.verb === 'snack') crime(s, 15, N_('pocketing a snack'));
      toast(s, a.verb === 'snack' ? t('🥨 Into your sleeve and out of sight.') : a.verb === 'trays' ? t('🍟 Half a plate of noodles. Still warm.') : t('🍞 "First batch. Careful, it\'s hot."'));
    }
    if (a.verb === 'play') { earn(s, 'arcade', r.pos); toast(s, t('🕹️ Somebody left a credit in. New high score. The initials are not yours.')); }
    if (a.verb === 'ticket') { s.ticket = true; toast(s, t('🎫 Somebody forgot their day ticket in the tray. No ticket check can touch you on your next ride.')); }
    if (a.verb === 'records') { s.wanted = Math.max(0, s.wanted - 1); s.calmSince = s.t; toast(s, t('🗄️ Your file slips behind the cabinet. One wanted star less.')); }
    if (a.verb === 'shoplift') {
      crime(s, LAUNDRY.odd, LIFTING);
      newLook(s, busyLook(s));
      toast(s, t('👕 Off the hanger and out of the door: you look like {0} now.', lookName(r.look)));
    }
    if (a.verb === 'jacket') {
      crime(s, 20, N_('stealing a jacket'));
      newLook(s, pick(s, OUTFITS.filter((l) => l !== r.look)));
      toast(s, t('🧥 The jacket fits: you look like {0} now. A keycard in the inside pocket! They will miss it soon.', lookName(r.look)));
      loot(s, 2, r.pos);
      s.leads.push({ d: s.d, at: { ...r.pos }, knownAt: s.t + ELITE.alarm, why: t('somebody missed their keycard') });
    }
    if (a.verb === 'picklock') pickLock(s, a.at);
    if (a.verb === 'tapes' && shelfAt(s)) takeTapes(s);
    if (a.verb === 'go') {
      if (shutIn(s)) { sayShut(s); return; }
      if (a.spot === 'subway') { if (!barrierOpen(s)) dodgeFare(s); board(s, 'subway', loopOrder(s)[0], null); }
      if (a.spot === 'gate') depart(s, 'walk', a.dest!, undefined, gateAt(s.d, a.at)?.lane ?? 1);
      if (a.spot === 'van') { if (!s.perks.includes('transit')) crime(s, 30, N_('sneaking into a van')); board(s, 'van', pick(s, CITY.filter((c) => c.id !== s.d)).id, bayVan(s, a.at)); }
    }
    return;
  }
  if (a.kind === 'lift') { finishLift(s, a.hunter); return; }
  if (a.kind !== 'npc') return;
  const n = s.npcs[a.npc];
  const m = mood(s, n);
  n.memory = { at: { ...r.pos }, t: s.t };
  if (a.verb === 'trade') { offerTrade(s, n); return; }
  if (a.verb === 'chat') { startChat(s, n, m); return; }
  if (a.verb === 'explain') { startCover(s, n); return; }
  if (a.verb === 'code') { askCode(s, n); return; }
  const icon = MOOD_ICON[m], who = { kind: 'npc' as const, id: n.id };
  if (a.verb === 'bag') { swapLook(s, n); return; }
  // Anything but small talk needs a conversation first, and one thing per chat.
  if (s.talk?.npc !== n.id) { toast(s, t('💬 Start with a chat first.')); return; }
  s.talk.last = s.t;
  if (a.verb === 'share') { share(s, n, m); return; }
  if (!canAskBig(s, n, a.verb)) { toast(s, t('{0} They said no.', icon), n.pos, who, t('Sorry, no.')); return; }
  n.bigAt = s.t + BIG_AGAIN;
  if (a.verb === 'couch') n.stock.couch--;
  favour(n, a.verb);
  s.talk = null;
  if (a.verb === 'couch') {
    // They may have something to ask of you first (bugHunt.ts).
    if (askAtHome(s, n)) return;
    guestAt(s, n);
  }
  if (a.verb === 'lift' && s.pin != null) {
    // Their car is parked a block or two away: walk there together, then drive off from it (playtest feedback). You meet
    // at its door: it stands at the curb by their front door (liftCar keeps it there).
    const g0 = grid(s), front = parkedCar(s, r.pos), curb = curbBeside(s.d, front, 'car');
    const door = g0.nearestWalkable(carDoor({ pos: curb.pos, dir: curb.dir, kind: 'car' }, 1, 0.6));
    const car = dist(door, curb.pos) < 4 && g0.path(r.pos, door).length > 0 ? door : front;
    s.escort = { npc: n.id, at: car, since: s.t, lift: s.pin }; s.goal = null;
    const g = grid(s);
    goTo(g, n, car);
    goTo(g, r, car);
    toast(s, t('{0} "Sure. My car\'s just round the corner."', icon), n.pos, { kind: 'npc', id: n.id }, t('My car\'s round the corner.'));
  }
}

/** Small talk begins: they stop, and it runs on by itself (runRunner) until you tap for the next step or move. */
function startChat(s: SimState, n: Npc, m: Mood) {
  if (s.talk?.npc === n.id) { s.talk.on = true; s.talk.last = s.t - TALK.every; return; }
  if (m === 'hostile') { toast(s, '', n.pos, { kind: 'npc', id: n.id }, t('Get lost!')); return; }
  const p = PATIENCE[m] + (buffOn(s, 'coffee') ? JOKER_FX.coffee.patience : 0) + Math.floor(skill(s, 'warm'));
  s.talk = { npc: n.id, patience: p, max: p, last: s.t, on: true, ...(m === 'busy' || m === 'suspicious' ? { cold: true } : {}) };
  chatBubble(s);
}
/** What helps small talk land, on top of the mood: your charm, and what you run. */
const chatLift = (s: SimState) => skill(s, 'charm') + (buffOn(s, 'silver') ? JOKER_FX.silver.odds : 0) + (implant(s, 'kingpin') ? IMPLANT_FX.kingpin.odds : 0);
const landOdds = (s: SimState, m: Mood) => (ODDS.chat[m] > 0 ? ODDS.chat[m] + chatLift(s) : 0);
const talksEasy = (s: SimState, m: Mood) => hasSet(s, 'talker', 4) && (m === 'friendly' || m === 'neutral');
/** Hearts one bubble that lands wins you. */
export const heartsWon = (s: SimState) => (implant(s, 'mirrorn') ? 2 : 1);
/** The chance (0..1) that the next bubble with them wins a heart: the mark shows it. */
export function chatChance(s: SimState, n: Npc): number {
  if (implant(s, 'hypno')) return 1;
  const m = mood(s, n);
  return (talksEasy(s, m) ? 1 : Math.min(1, landOdds(s, m))) * (buffOn(s, 'coffee') ? 1 : 1 - CHAT_ANNOY[m]);
}
/** The hunter a loyal friend can tell you about: the nearest one in the district, unless they told you a moment ago. */
export function hunterSeen(s: SimState, n: Npc): Hunter | null {
  if (!n.loyal || (n.lookoutAt ?? 0) > s.t) return null;
  return huntersHere(s).reduce<Hunter | null>((a, h) => (!a || dist(h.pos, n.pos) < dist(a.pos, n.pos) ? h : a), null);
}
/** Which way `b` lies from `a`, as the city map has it: north is up (-y). */
export function compass(a: Pos, b: Pos): string {
  const names = [t('east'), t('south-east'), t('south'), t('south-west'), t('west'), t('north-west'), t('north'), t('north-east')];
  return names[(Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 8) % 8];
}
/** They point at where they saw a hunter, and say which way. */
function tellHunter(s: SimState, n: Npc) {
  const h = hunterSeen(s, n)!, way = compass(n.pos, h.pos);
  n.lookoutAt = s.t + LOOKOUT.again;
  s.talk!.point = { at: { ...h.pos }, until: s.t + LOOKOUT.points };
  toast(s, t('👀 A friend saw a hunter to the {0}.', way), n.pos, { kind: 'npc', id: n.id }, pick(s, [t('Saw a hunter that way, to the {0}.', way), t('Careful. One of them went {0}.', way), t('See there? A hunter, {0} of here.', way)]));
}
/** They may still have a rumour for you. */
export const mayGossip = (s: SimState, n: Npc) => !n.tipped && leadsLeft(s);
/** One bubble of the chat you are in, with today's luck and risk. */
function chatBubble(s: SimState) {
  const tk = s.talk!, n = s.npcs[tk.npc], m = mood(s, n), who = { kind: 'npc' as const, id: n.id }, icon = MOOD_ICON[m];
  tk.last = s.t; n.memory = { at: { ...s.runner.pos }, t: s.t };
  const hyp = implant(s, 'hypno');
  const cold = () => { n.snubUntil = s.t + SNUB_MINUTES; endTalk(s); };
  if (tk.cold) {
    // Busy or suspicious: the first bubble decides whether they warm up at all.
    if (!hyp && rand(s) >= WARM.odds + chatLift(s)) {
      if (m === 'suspicious' && s.wanted >= 1) n.hostileUntil = s.t + HOSTILE_MINUTES;
      cold();
      toast(s, t('⏳ They have no time for you.'), n.pos, who, pick(s, [t('Not now, sorry.'), t('I\'m busy.'), t('Do I know you?')]));
      return;
    }
    tk.cold = false; n.warmUntil = s.t + WARM.lasts; n.suspiciousUntil = Math.min(n.suspiciousUntil, s.t);
    tk.patience = tk.max = Math.max(tk.patience, PATIENCE.neutral);
    toast(s, t('🙂 They warm up to you.'), n.pos, who, t('Oh, go on then. What is it?'));
    return;
  }
  const yes = hyp || rand(s) < landOdds(s, m) || talksEasy(s, m);
  const annoyed = yes && !buffOn(s, 'coffee') && !hyp && rand(s) < CHAT_ANNOY[m];
  if (!yes || annoyed) {
    if (--tk.patience > 0) { toast(s, '', n.pos, who, pick(s, [t('Mm-hm…'), t('You talk a lot, huh.'), t('Right. Anyway…')])); return; }
    // Pushed too far: they walk off and stay cold for a while.
    n.affinity = Math.max(0, n.affinity - 1);
    cold();
    toast(s, t('😤 "That\'s enough. Leave me alone."'), n.pos, who, t('That\'s enough!'));
    return;
  }
  const was = n.affinity;
  // Whoever asked you for something gets loyal by nothing else (bagSwap.ts).
  if (waits(s, n) && was + heartsWon(s) >= 3) {
    n.affinity = 2;
    if (!askFavour(s, n)) toast(s, '', n.pos, who, later(s, n));
    return;
  }
  // Loyal is who you did something for (owner, Dec 2026): small talk makes friends, no more.
  n.affinity = talkWins(s) ? n.affinity + heartsWon(s) : Math.min(FRIEND, n.affinity + heartsWon(s));
  // The person pays, not the bubble.
  if (n.xpDay !== dayOf(s.t)) { n.xpDay = dayOf(s.t); earn(s, 'chat', n.pos); bump(s, 'chat'); }
  if (was < 2 && n.affinity >= 2) { earn(s, 'friend', n.pos); bump(s, 'friend'); countFeat(s, 'friends'); }
  // A friend may have something to ask of you.
  if (n.affinity >= 2 && askFavour(s, n)) return;
  if (n.affinity >= 3 && !n.loyal) {
    earn(s, 'loyal', n.pos);
    n.loyal = true; tk.patience = tk.max = PATIENCE.loyal;
    toast(s, t('😍 They really like you now. They won’t talk to hunters.'), n.pos, who, t('You’re alright, you know?'));
    return;
  }
  if (n.loyal && hunterSeen(s, n) && rand(s) < LOOKOUT.odds) { tellHunter(s, n); return; }
  // Small talk turns up gossip now and then: once per person, and a contact from an earlier run always has some.
  const c = mayGossip(s, n) && (n.contact || rand(s) < (n.affinity >= 2 ? RUMOUR.friend : RUMOUR.chat) * (1 + skill(s, 'gossip'))) ? hearRumour(s) : null;
  if (c) { n.tipped = true; favour(n, 'tips'); toast(s, c.door ? t('💬 A rumour: the 🚪 backdoor is {0}.', whereRumour(s, c)) : t('💬 A rumour: a 📶 shard signal {0}.', whereRumour(s, c)), n.pos, who, rumourLine(s, c)); }
  else toast(s, was < 2 && n.affinity >= 2 ? t('{0} A friend.', icon) : '', n.pos, who, pick(s, [t('Ha, good one!'), t('Nice talking to you.'), t('Lovely day, huh?'), t('So, what brings you here?')]));
}
/** What this person could give you now: they have some left, and you could do with it. */
export const shareable = (s: SimState, n: Npc): ('food' | 'water')[] => (['food', 'water'] as const).filter((k) => n.stock[k] > 0 && (!n.staff || n.staff.job === 'clerk' || !onShift(n, s.t)) && s.runner.needs[k === 'food' ? 'hunger' : 'thirst'] < NEED_OK);
/** Are they ready to do something for you (again)? */
export const givesAgain = (s: SimState, n: Npc) => (n.favourAt ?? 0) <= s.t;
/** Walk home with them for the night: you look like their guest, so hunters pay you less attention. */
export function guestAt(s: SimState, n: Npc) {
  const r = s.runner, g = grid(s);
  // Their place is 3–5 blocks away: pick a home front in that ring (nearest to 4 blocks).
  const here = cellOf(r.pos), blocks = (p: Pos) => { const c = cellOf(p); return (Math.abs(c.x - here.x) + Math.abs(c.y - here.y)) / 3; };
  // Not the door of somebody whose way to work is measured from it.
  const homes = frontDoors(district(s)).map((q) => q.step).filter((p) => !s.npcs.some((x) => x.staff && eq(x.home, p)));
  const ring = homes.filter((h) => blocks(h) >= HOME_BLOCKS[0] && blocks(h) <= HOME_BLOCKS[1]);
  const pool = ring.length ? ring : homes.slice().sort((a2, b2) => Math.abs(blocks(a2) - 4) - Math.abs(blocks(b2) - 4)).slice(0, 3);
  // One door each: whoever lived there takes theirs.
  if (pool.length) { const to = pick(s, pool), was = s.npcs.find((x) => x !== n && eq(x.home, to)); if (was) was.home = { ...n.home }; n.home = { ...to }; }
  s.escort = { npc: n.id, at: g.nearestWalkable(n.home), since: s.t }; s.goal = null;
  goTo(g, n, s.escort.at);
  goTo(g, r, s.escort.at);
  toast(s, t('{0} "Come on, it\'s this way."', '🙂'), n.pos, { kind: 'npc', id: n.id }, t('Come on, it\'s this way.'));
}
/** Would they host you (at night) or drive you (by day, where your pin is)? Two hearts, and one favour per chat. */
export function canAskBig(s: SimState, n: Npc, verb: 'couch' | 'lift'): boolean {
  const h = hour(s.t), night = h >= 20 || h < 6;
  if (n.staff || (n.bigAt ?? 0) > s.t || (n.affinity < FRIEND && !n.loyal)) return false;
  return verb === 'couch' ? night && n.stock.couch > 0 : !night && !shutIn(s) && n.role !== 'cleaner' && s.pin != null && s.pin !== s.d;
}
/** How likely they share when you ask: strangers seldom, somebody you warmed up often, a friend always. */
export function shareChance(s: SimState, n: Npc): number {
  if (n.loyal || n.affinity >= FRIEND || implant(s, 'hypno')) return 1;
  return Math.min(1, (n.affinity >= 1 ? SHARE.yes.warm : SHARE.yes.stranger) + skill(s, 'charm') + (buffOn(s, 'silver') ? JOKER_FX.silver.odds : 0));
}
/** They share one thing: a stranger mostly water, a friend mostly food. */
function share(s: SimState, n: Npc, m: Mood) {
  const can = shareable(s, n), who = { kind: 'npc' as const, id: n.id }, friend = m === 'friendly' || m === 'loyal', r = s.runner;
  if (!can.length || !givesAgain(s, n)) { toast(s, '', n.pos, who, t('I\'ve got nothing left, sorry.')); return; }
  const yes = shareChance(s, n);
  if (yes < 1 && rand(s) >= yes) {
    n.favourAt = s.t + SHARE.retry;
    toast(s, t('{0} They said no.', MOOD_ICON[m]), n.pos, who, t('Sorry, no.'));
    return;
  }
  const first = (rand(s) < SHARE.first) === friend ? 'food' : 'water', kind = can.includes(first) ? first : can[0];
  n.stock[kind]--; n.favourAt = s.t + SHARE.again;
  favour(n, kind);
  if (kind === 'food') { eat(s, SHARE.food); toast(s, t('{0} They shared some food.', MOOD_ICON[m]), n.pos, who, n.id % 2 ? t('No money? Here, have half.') : t('Here, have half.')); }
  else { r.needs.thirst = Math.min(100, r.needs.thirst + SHARE.water); toast(s, t('{0} They gave you water.', MOOD_ICON[m]), n.pos, who, t('Take my bottle.')); }
}
/** Out with a laundry bag and ready to swap: you could walk off in something of theirs. */
export const bagReady = (s: SimState, n: Npc) => carrying(n) && within(hourF(s.t), BAG.hours) && (n.bagUntil ?? 0) <= s.t && n.hostileUntil <= s.t && n.snubUntil <= s.t;
/** Your outfit is fine: no hunter knows it, and it has something to do here at this hour. */
export const outfitGood = (s: SimState) => !outfitKnown(s) && !!partNow(grid(s), s.runner.look, s.t);
/** Something to wear that you aren't wearing. */
const otherLook = (s: SimState): Role => pick(s, OUTFITS.filter((l) => l !== s.runner.look));
/** What you take from a rack where you can choose (decision 331): an outfit with something to do in this district now, or at `RACK_PLAN`
 *  when nobody has at this hour. */
export function busyLook(s: SimState): Role {
  const g = grid(s), looks = OUTFITS.filter((l) => l !== s.runner.look), at = (tm: number) => looks.filter((l) => partNow(g, l, tm));
  const now = at(s.t), fit = now.length ? now : at(RACK_PLAN);
  return pick(s, fit.length ? fit : looks);
}
const RACK_PLAN = 10 * 60;
/** What witnesses say you were doing at the rack. */
const LIFTING = N_('stealing clothes in a shop');
export function swapLook(s: SimState, n: Npc) {
  const who = { kind: 'npc' as const, id: n.id };
  if (!bagReady(s, n)) { toast(s, '', n.pos, who, t('That\'s all I had.')); return; }
  if (rand(s) >= BAG.yes + skill(s, 'charm')) { n.bagUntil = s.t + BAG.retry; toast(s, t('👕 They\'d rather keep their clothes.'), n.pos, who, t('Err, those are mine.')); return; }
  emptyBag(s, n, BAG.again);
  newLook(s, otherLook(s));
  // Some of them talk: a while later the hunters hear what you walked off in.
  if (!n.loyal && rand(s) < BAG.tells) s.told = { npc: n.id, d: s.d, look: s.runner.look, at: s.t + BAG.after[0] + rand(s) * (BAG.after[1] - BAG.after[0]) };
  toast(s, t('👕 A swap out of their laundry bag: you look like {0} now.', lookName(s.runner.look)), n.pos, who, t('Take this one, it never fit me.'));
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
  // No home that close (most of Downtown): it stands at the curb of a street that is.
  const streets = shuffled(s, district(s).streets.filter((p) => blocks(p) >= 1 && blocks(p) <= 2)).find((p) => g.path(from, p).length > 0);
  if (streets) return streets;
  const near = fronts.filter((p) => dist(p, from) >= 4).sort((a, b) => dist(a, from) - dist(b, from));
  return near[0] ?? g.nearestWalkable(from);
}

/** Whoever would bring you a cup at this café spot right now. Not every table has somebody serving near it. */
export const waiterAt = (s: SimState, spot: SpotKind, at: Pos) => staffNear(s, spot === 'cafeIn' ? 'barista' : 'server', at) ?? staffNear(s, 'barista', at);
/** Would sitting down here get you a cup of water: somebody serves, and it isn't your second in two hours? The mark
 *  promises water by this same rule. */
export const cupComing = (s: SimState, spot: SpotKind, at: Pos) => spotWait(s, 'order', at).wait <= 0 && !!waiterAt(s, spot, at);
/** They walk to your seat with it. Get up first and they turn back; if the way is blocked, they hand it over from where they are. */
function runServe(s: SimState, g: Grid, n: Npc, dt: number) {
  const q = s.serve!, r = s.runner, near = dist(n.pos, q.at) <= 2.5, late = s.t - q.since > SERVE_MAX;
  if (r.idle?.verb !== 'sit' && r.idle?.verb !== 'act') { s.serve = null; n.path = []; return; }
  if (near || late || !onShift(n, s.t)) {
    s.serve = null; n.path = []; n.idleUntil = s.t + 5; handCup(s, n);
    return;
  }
  if (!n.path.length) goTo(g, n, q.at);
  walk(s, n, SPEED.npc, dt);
}
function handCup(s: SimState, n: Npc) {
  s.runner.needs.thirst = Math.min(100, s.runner.needs.thirst + CUP);
  toast(s, t('☕ A glass of tap water, on the house.'), n.pos, { kind: 'npc', id: n.id }, pick(s, [t('Here you go!'), t('Tap water, on the house.'), t('No money? Sit down anyway.')]));
}
/** Minutes a waiter looks for a way to your seat. */
const SERVE_MAX = 5;
/** A cup of tap water from whoever is serving at this café (once in a while): true if somebody is. They bring it to your seat;
 *  standing, you take it at the counter. */
function cupOf(s: SimState, spot: SpotKind, at: Pos): boolean {
  const st = waiterAt(s, spot, at);
  if (!st) return false;
  if (!s.runner.idle) { handCup(s, st); return true; }
  s.serve = { npc: st.id, at: { ...s.runner.pos }, since: s.t }; st.path = [];
  return true;
}
/** What a cup at a café is worth. */
export const CUP = 50;
/** Food. `meal`: scraps out of a bin fill you up but are no meal. */
function eat(s: SimState, food: number, meal = true) {
  const n = s.runner.needs;
  n.hunger = Math.min(100, n.hunger + food);
  if (meal) countFeat(s, 'meals');
}
/** One more of what a feat counts (meta.ts FEATS). The moment you have enough, the run says which perk it unlocked. */
function countFeat(s: SimState, stat: FeatStat) {
  if (!s.rpg) return;
  const n = s.rpg.stats[stat] = (s.rpg.stats[stat] ?? 0) + 1;
  const todo = s.setup.feats ?? [], k = todo.find((x) => FEATS[x].stat === stat && FEATS[x].need === n);
  if (!k) return;
  const more = todo.some((x) => x !== k && (s.rpg!.stats[FEATS[x].stat] ?? 0) >= FEATS[x].need);
  toast(s, more ? t('🔓 {0} earned too: you keep one of them after this run.', PERKS[k].name) : t('🔓 {0} earned: it’s yours after this run.', PERKS[k].name));
}
/** Asleep: rough in the open, in a den on a roof, in a dumpster with the lid down, a nap indoors, or a bed at the shelter (if one is free). */
function bedDown(s: SimState, a: Extract<Action, { kind: 'spot' }>) {
  const r = s.runner;
  if (inChase(s)) return;
  // Under the lid nobody sees you sleep, and a hunter who walks past doesn't wake you.
  if (r.hiding) { r.peek = null; r.sleep = { quality: 'rough' }; toast(s, t('💤 You pull the lid shut and doze off.')); return; }
  if (a.spot === 'den') { r.sleep = { quality: 'rough' }; toast(s, t('💤 You crawl under the little roof and doze off.')); return; }
  if (a.verb === 'sleep') { r.sleep = { quality: 'rough' }; witnessOOC(s, 30, N_('sleeping rough')); toast(s, t('💤 You bed down in the open.')); return; }
  r.sleep = { quality: a.verb === 'bed' ? 'couch' : 'rough', until: a.verb === 'nap' ? s.t + LIMIT.napMax : undefined };
  toast(s, a.verb === 'bed' ? t('🛏️ A bed in the shelter. Hunters may come and check the beds.') : t('💤 You doze off indoors, out of sight.'));
}
/** Is this place open for that right now? */
export const bedsOpen = (s: SimState) => within(hour(s.t), ROOMS.shelter.beds);
/** The terrace tables: somebody serves there. */
export const cafeOpen = (s: SimState) => within(hour(s.t), CAFE_HOURS);

/** Staff of this job at work within reach of a spot (their post is next to it). */
function staffNear(s: SimState, job: Job, at: Pos) {
  const g = grid(s), room = roomCell(g, at), here = (n: Npc) => { const c = room && roomCell(g, n.staff!.post); return room ? !!c && eq(c, room) : dist(n.staff!.post, at) < 16; };
  return s.npcs.find((n) => n.staff?.job === job && staffOnPost(s, n) && here(n));
}
/** Is this person at their post right now? */
export const staffOnPost = (s: SimState, n: Npc) => !!n.staff && onShift(n, s.t) && atWork(CITY[n.district].grid, n);
/** In the room they run, its front area included; a waiter anywhere on the terrace. */
const atWork = (g: Grid, n: Npc) => { const post = n.staff!.post, room = n.staff!.spots && roomCell(g, post), c = room && roomCell(g, n.pos); return room ? !!c && eq(c, room) : dist(n.pos, post) < 10; };
function startIdle(s: SimState, a: Extract<Action, { kind: 'spot' }>) {
  const r = s.runner;
  // Acting your part (street.ts) says nothing: the HUD shows it.
  if (a.verb === 'act') {
    r.idle = { verb: a.verb, spot: a.spot, at: { ...r.pos }, since: s.t, act: a.act };
    if (a.act === 'cup' && !bare(s)) sitWithCup(s, grid(s).cellAt(r.pos) === 'c' ? 'cafeIn' : 'cafe', r.pos);
    return;
  }
  const c = roomCell(grid(s), a.at), piece = a.piece ?? (c ? pieceFor(placeAt(district(s), c)!, a.verb) : null) ?? undefined;
  if (a.verb === 'browse') {
    r.oocUntil = Math.min(r.oocUntil, s.t);
    recognised(s, a.at);
  }
  if (a.verb === 'restroom') {
    const w = spotWait(s, 'restroom', a.at);
    if (w.wait > 0) { toast(s, t('🚻 Somebody else is in there.')); return; }
    r.needs.thirst = 100;
  }
  r.idle = { verb: a.verb, spot: a.spot, at: { ...a.at }, since: s.t, piece };
  if (a.verb === 'sit' && (a.spot === 'cafe' || a.spot === 'cafeIn') && sitWithCup(s, a.spot, a.at)) return;
  if (a.verb === 'sit' && carrier(s)) return;
  toast(s, {
    sit: { cafe: t('☕ You take a table. Just another customer.'), cafeIn: t('☕ You sit at the counter with the regulars.'), bench: t('🪑 You sit down on the bench and watch the street.'), library: t('📖 You find a quiet chair and a book.') }[a.spot as string] ?? t('🪑 You sit down for a while.'),
    relax: t('🌳 You stretch out on the grass like everyone else.'),
    browse: piece === 'magazines' ? t('📰 You leaf through the magazines.') : t('🛒 You browse the shelves and put everything back.'),
    watch: t('🪟 You take the window seat. The whole street in front of you.'),
    restroom: t('🚻 You lock the door and drink from the tap. Out of sight.'),
    crowd: piece === 'floor' ? t('🪩 You vanish between the dancers.') : t('🎓 You slide into the back row. Everybody faces the other way.'),
  }[a.verb as 'sit' | 'relax' | 'browse' | 'watch' | 'restroom' | 'crowd']);
}
/** The clerk may know your face from the alerts. They reach for the phone like anyone who catches you (CALL): get out of
 *  their sight in time and they never dial. */
function recognised(s: SimState, at: Pos) {
  if (!s.wanted || s.callWarn || unreported(s) || s.t - (s.lastCall[s.d] ?? -1e9) < CALL.cooldown) return;
  const n = staffNear(s, 'clerk', at);
  if (!n || n.loyal || n.affinity >= 1 || rand(s) >= LIMIT.browseRecognise * s.wanted) return;
  s.callWarn = { npc: n.id, d: s.d, until: s.t + CALL.warn };
  n.memory = { at: { ...s.runner.pos }, t: s.t };
  toast(s, t('📞 The clerk squints at you, then at their phone. Get out of sight!'), n.pos, { kind: 'npc', id: n.id }, t('😨 It\'s you… from the screens!'));
}
/** At a café table with a cup: the water comes with it, if somebody is serving and it isn't your second in two hours. */
function sitWithCup(s: SimState, spot: 'cafe' | 'cafeIn', at: Pos): boolean {
  if (!cupComing(s, spot, at) || !cupOf(s, spot, at)) return false;
  markUsed(s, 'order', at);
  return true;
}
const OVERHEAR: Partial<Record<SpotKind, string>> = localize({
  cafe: '☕ Two couriers at the next table grumble about dead radios: a 📶 shard signal',
  cafeIn: '☕ The regulars at the counter gossip about phones glitching: a 📶 shard signal',
  laundry: '🧺 Two people folding sheets complain that their phones drop out: a 📶 shard signal',
  library: '📖 Two students whisper about a wifi dead zone: a 📶 shard signal',
});
/** How much is left (1 to 0) of something you do in a room that ends by itself, null when it doesn't. runIdle ends it. */
export function idleLeft(s: SimState): number | null {
  const i = s.runner.idle, k = i ? s.t - i.since : 0, left = (max: number) => Math.max(0, Math.min(1, 1 - k / max));
  if (!i) return null;
  if (i.verb === 'restroom') return s.trespass ? null : left(LIMIT.restroomMax);
  if (i.piece === 'magazines') return left(LIMIT.magazinesMax);
  if (i.piece === 'backrow') return 1 - (s.t % 60) / 60;
  return null;
}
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
    if (s.used[k] !== day && leadsLeft(s) && rand(s) < RUMOUR.overhear) {
      s.used[k] = day;
      const c = hearRumour(s)!;
      toast(s, c.door ? t('👂 Two people talk about a steel door nobody owns: the 🚪 backdoor is {0}.', whereRumour(s, c)) : `${ear} ${whereRumour(s, c)}.`);
    }
  }
  const k = s.t - i.since;
  // The restroom's knock never comes once the place has closed around you.
  if (i.verb === 'restroom' && k >= LIMIT.restroomMax && !s.trespass) { r.idle = null; markUsed(s, 'restroom', i.at); toast(s, t('🚻 A knock on the door. "Are you all right in there?"')); return; }
  if (i.piece === 'magazines' && k >= LIMIT.magazinesMax) { r.idle = null; toast(s, t('📰 "This is not a library, love."')); return; }
  if (i.piece === 'backrow' && Math.floor(s.t / 60) !== Math.floor(i.since / 60)) { r.idle = null; toast(s, t('🔔 The lecture is over. The row empties around you.')); return; }
  if (i.spot === 'cafe' && s.t - i.since >= IDLE.tableMax) {
    const sv = staffNear(s, 'server', i.at);
    if (sv) { r.idle = null; toast(s, t('☕ The server needs the table back.'), sv.pos, { kind: 'npc', id: sv.id }, t('Sorry, we need this table for paying guests.')); }
  }
}
/** Walking with a host to their couch or car (owner, Dec 2026: running ahead of the one showing you the way looked off):
 *  you follow `gap` tiles behind them at their pace, and only hurry when you've dropped more than `catchUp` behind. They
 *  stop and wait for you once you're `wait` tiles back. Once they're standing at the place, you walk right up beside them. */
export const FOLLOW = { gap: 2, catchUp: 4, wait: 6, beside: 1.5 };
/** The host waits for you when you've fallen behind (and you're not just taking a moment to finish something). */
const hostWaits = (s: SimState, n: Npc) => s.escort?.npc === n.id && dist(n.pos, s.runner.pos) > FOLLOW.wait;
/** The host has stopped at the place. That can be a tile or two short of it: a parked car's door lies within its outline. */
const hostThere = (s: SimState, host: Npc) => !host.path.length && !!s.escort && dist(host.pos, s.escort.at) <= 2;
/** You made it to the couch or the car: within `reach` of it, or right beside the host who has stopped there. */
function arrived(s: SimState, e: Escort, reach: number): boolean {
  if (dist(s.runner.pos, e.at) <= reach) return true;
  const host = e.npc !== null ? s.npcs[e.npc] : null;
  return !!host && hostThere(s, host) && dist(s.runner.pos, host.pos) <= FOLLOW.beside;
}
function followHost(s: SimState, host: Npc, own: number, dt: number) {
  const r = s.runner, g = grid(s), d = dist(r.pos, host.pos);
  const there = hostThere(s, host);
  // Where they're headed, a few steps on: you're in front of them when you're past them that way (at the start, when
  // the way leads back past you). Then you let them go by.
  const h = host.path[Math.min(3, host.path.length - 1)], hl = h ? dist(h, host.pos) : 0;
  const inFront = !!h && hl > 0 && ((r.pos.x - host.pos.x) * (h.x - host.pos.x) + (r.pos.y - host.pos.y) * (h.y - host.pos.y)) / hl > 0.5;
  // Right behind them, or in their way: stand (finish a step under way) till they move on.
  if (inFront || d <= (there ? FOLLOW.beside : FOLLOW.gap)) { if (r.path.length > 1) r.path = r.path.slice(0, 1); if (r.path.length) walk(s, r, Math.min(own, SPEED.npc), dt); else r.progress = 0; return; }
  // Follow their footsteps: a walk to where they stand, re-planned when they've moved on.
  const end = r.path[r.path.length - 1];
  if (!end || dist(end, host.pos) > 1) goTo(g, r, host.pos);
  walk(s, r, d > FOLLOW.catchUp ? own : Math.min(own, SPEED.npc), dt);
}
function runRunner(s: SimState, dt: number) {
  const r = s.runner, g = rgrid(s);
  if (r.drift && r.queue.length) r.drift = undefined;
  if (s.onboard) { runOnboard(s); return; }
  if (r.sleep || r.stun || s.stay) return;
  if (r.idle && !r.queue.length) { if (bare(s)) { if (inChase(s)) r.idle = null; } else runIdle(s); return; }
  if (s.escort && !r.current) {
    const e = s.escort;
    const cab = s.t - e.since >= ESCORT_MAX;
    if (cab && e.lift !== undefined && e.npc !== null) { s.npcs[e.npc].pos = { ...e.at }; s.npcs[e.npc].path = []; r.pos = { ...e.at }; }
    else if (cab && e.npc !== null) { const host = s.npcs[e.npc]; host.pos = { ...e.at }; host.path = []; r.pos = { ...e.at }; toast(s, t('🚕 "Too far to walk. The cab is on me."')); }
    if (e.lift !== undefined && arrived(s, e, 1.5)) {
      // At the car: get in and go.
      const driver = e.npc !== null ? s.npcs[e.npc] : undefined;
      // Beside you already, they get in from where they stand.
      if (driver) { if (!hostThere(s, driver)) driver.pos = { ...e.at }; driver.path = []; }
      s.escort = null; r.path = []; r.queue = [];
      if (driver) toast(s, t('🚗 "Hop in."'), driver.pos, { kind: 'npc', id: driver.id }, t('Hop in!'));
      board(s, 'lift', e.lift, (ensureTraffic(s), liftCar(s, e.at)), driver);
      return;
    }
    if (e.lift === undefined && arrived(s, e, 3)) {
      // Both go in through their front door; the house is the building next to it.
      const hc = cellOf(e.at), rows = g.rows;
      const house = doorAtStep(district(s), e.at)?.cell ?? [[0, -1], [-1, 0], [1, 0], [0, 1]].map(([dx, dy]) => ({ x: hc.x + dx, y: hc.y + dy })).find((c) => rows[c.y]?.[c.x] === '#') ?? hc;
      if (e.npc !== null) { const host = s.npcs[e.npc]; host.path = []; host.pos = { ...e.at }; }
      s.stay = { npc: e.npc, door: { ...e.at }, house, since: s.t };
      s.escort = null;
      r.path = [];
      r.queue = [];
      r.pos = { ...e.at };
      // Not to bed yet: first you look for the bug.
      if (e.npc !== null && s.sweep?.npc === e.npc) {
        // Their flat is two cells each way: the house and three more, where the front door stays outside and the city's edge isn't near.
        const all = [0, -1].flatMap((x) => [0, -1].map((y) => ({ x: house.x + x, y: house.y + y }))), at = (o: Pos) => ({ x: (e.at.x + 0.5) / SCALE - o.x, y: (e.at.y + 0.5) / SCALE - o.y });
        const fits = all.filter((o) => o.x >= 0 && o.y >= 0 && rows[o.y + 1]?.[o.x + 1] !== undefined), door = (o: Pos) => { const q = at(o); return q.x < 0 || q.y < 0 || q.x > FLAT || q.y > FLAT; };
        const flat = fits.find(door) ?? fits[0]; Object.assign(s.stay, { house: flat, flat: true });
        enterSweep(s, at(flat)); return;
      }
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
    // Somebody slower just ahead on the ladder: you wait for room, hanging there.
    const on = youOnIt(s);
    if (on && heldUp(s, on)) return;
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
    // Chatting runs on by itself: the next bubble.
    else if (s.talk?.on && !r.path.length && s.t - s.talk.last >= TALK.every) chatBubble(s);
    // Let go mid-step: finish that one small step, then stand.
    else if (r.path.length === 1) walk(s, r, SPEED.runner * runnerSlow(s) * feet(s), dt);
    return;
  }
  // A vehicle that's gone calls the plan off; a car alarm is hacked from across the street.
  if (a.kind === 'spot' && a.veh !== undefined && !carOf(s, a.veh)) { r.queue.shift(); r.path = []; toast(s, t('🚗 It drove off.')); return; }
  const tp = targetPos(s, a);
  const near = a.kind === 'spot' && a.verb === 'act' ? 0.5 : a.kind === 'spot' && a.verb === 'alarm' ? CARS.range : a.kind === 'spot' && MOVE_VERBS.has(a.verb) ? 1.2 : a.kind === 'spot' && a.spot === 'phone' ? 2 : a.kind === 'spot' && HANDS_ON.has(a.spot) ? Math.max(TOUCH, dist(g.nearestWalkable(tp), tp) + 0.5) : a.kind === 'spot' && ['park', 'fence', 'cafe', 'shop', 'cafeIn', 'laundry', 'library', 'shelter'].includes(a.spot) ? 1.5 : a.kind === 'lift' ? ELITE.reach : REACH;
  // A walk to where someone stands ends next to them (people are solid).
  // At a thing with sides you go right up to the one you picked; beside it will do when somebody stands there.
  const side = a.kind === 'spot' && !r.hiding && g.walkable(tp) && !!useTiles(s, a), there = r.hiding && a.kind === 'spot' && a.spot === 'bin' ? SCALE : side && !solidAt(s, tp, r) ? 0.5 : side && onSeat(a) ? 1.5 : near;
  const close = a.kind === 'walk' ? eq(r.pos, g.nearestWalkable(tp)) || (dist(r.pos, g.nearestWalkable(tp)) < 1.5 && solidAt(s, g.nearestWalkable(tp), r)) : dist(r.pos, tp) <= there;
  if (!close) {
    const goal = r.path[r.path.length - 1];
    let shut: Pos | null = null;
    if (!goal || dist(goal, tp) > (a.kind === 'npc' ? REACH : side ? 0.5 : 2)) { goTo(g, r, tp); shut = stopAtLock(s); }
    // A locked door on the way: you walk up to it and stop there.
    if (shut) { const last = r.path[r.path.length - 1]; r.queue.shift(); toast(s, closedLine(s, shut)); if (last) r.queue = [{ kind: 'walk', to: last }]; return; }
    if (!r.path.length) { r.queue.shift(); toast(s, t('Can’t get there.')); return; }
    walk(s, r, SPEED.runner * runnerSlow(s) * feet(s), dt);
    return;
  }
  r.path = [];
  if (a.kind === 'walk') { r.queue.shift(); return; }
  if (a.kind === 'lift' && !liftHolds(s, a.hunter)) { r.queue.shift(); toast(s, t('🪪 No opening. Wait until they are busy, and come from behind.')); return; }
  if (a.kind === 'spot' && a.verb === 'picklock') {
    if (inChase(s)) { r.queue.shift(); toast(s, t('🔒 No time to pick a lock.')); return; }
    crime(s, DURATION.picklock + 10, N_('picking a lock'));
  } else if (a.kind === 'spot' && ROOM_SPOTS.has(a.spot) && a.verb !== 'act') {
    const c = roomCell(g, a.at);
    if (c && !roomSpots(s, c).some((o) => o.verb === a.verb)) { r.queue.shift(); toast(s, darkWhy(s, a.verb, c)); return; }
  }
  if (a.kind === 'spot' && IDLE_VERBS.has(a.verb)) { r.queue.shift(); startIdle(s, a); return; }
  // At the metro you walk straight on down the steps (decision 369).
  if (a.kind === 'spot' && a.spot === 'subway') { r.queue.shift(); finish(s, a); return; }
  // Somebody is on the ladder: you wait till there is room, unless you push another way.
  if (a.kind === 'spot' && (a.verb === 'climb' || a.verb === 'descend') && a.land) {
    const l = roofs(s).ladders[a.dest ?? -1], d = r.drive, x = a.land.x - a.at.x, y = a.land.y - a.at.y;
    if (l && !roomOn(s, l, a.verb === 'climb')) {
      if (d && x * d.x + y * d.y < LADDER_PUSH * Math.hypot(x, y) * Math.hypot(d.x, d.y)) r.queue.shift();
      else if (!a.told) { a.told = true; toast(s, t('🪜 Somebody is on the ladder. Wait for room.')); }
      return;
    }
  }
  // A climb or a cable ride is odd for anyone watching.
  if (a.kind === 'spot' && a.verb === 'climb') witnessOOC(s, 20, N_('climbing a building'));
  if (a.kind === 'spot' && a.verb === 'ride') witnessOOC(s, 20, N_('riding a cable'));
  const left = (a.kind === 'lift' ? ELITE.hold / (1 + skill(s, 'hands')) : a.kind === 'spot' && a.verb === 'ride' && a.land ? dist(a.at, a.land) / ROOF.cableSpeed : a.kind === 'spot' && (a.verb === 'climb' || a.verb === 'descend') ? climbTime(storeysAt(roofs(s), (a.verb === 'climb' ? a.land : a.at) ?? a.at)) : DURATION[a.verb] / (a.verb === 'jack' ? 1 + skill(s, 'hands') : 1))
    * (a.kind === 'spot' && (a.verb === 'climb' || a.verb === 'descend') ? (buffOn(s, 'gloves') ? JOKER_FX.gloves.k : 1) * (1 - skill(s, 'grip')) : 1);
  r.current = { action: a, left, of: left };
  if (s.street && a.kind === 'spot' && a.verb === 'pickup') r.current.left = r.current.of = STREET.hold;
  if (a.kind === 'spot' && a.verb === 'jack') crime(s, DURATION.jack + 10, N_('jacked into a corp box'));
  if (a.kind === 'spot' && a.verb === 'records') crime(s, DURATION.records, N_('going through the court files'));
  if (a.kind === 'spot' && a.verb === 'tapes') crime(s, DURATION.tapes, N_('stealing the camera tapes'));
  if (a.kind === 'lift') crime(s, 10, N_('picking a hunter\'s pocket'));
}

// ---------- roofs (decision 174) ----------
/** Drones over the roofs. Roof time counts double once a hunter knows you're up there (`known`). The first drone can come
 *  after `warn` minutes (you're warned then); by `likely` minutes one has come about 70% of the time (hazard k·x², x the
 *  minutes past the warning). It flies `speed` tiles a minute, sees you on a roof within `sight` tiles, locks on for
 *  `lock` minutes (get off the roof and it loses you), then zaps. Off the roofs it searches `leave` minutes and goes. */
export const DRONE = { warn: 120, likely: 480, known: 2, decay: 2, k: 7.7e-8, speed: 10, sight: 16, lock: 1.5, leave: 15 };
/** The ladders, cables and dens near `p` on your level, as spot options. */
export function roofOptions(s: SimState, p: Pos, reach: number): SpotOption[] {
  const R = roofs(s), out: SpotOption[] = [];
  if (!onRoof(s)) {
    for (const l of R.ladders) if (dist(l.foot, p) <= reach) out.push({ at: l.foot, land: l.top, spot: 'ladder', verb: 'climb', dest: l.id, label: t('🪜 Climb up') });
    return out;
  }
  const isl = islandAt(R, p);
  for (const l of R.ladders) if (l.island === isl && dist(l.top, p) <= reach) out.push({ at: l.top, land: l.foot, spot: 'ladder', verb: 'descend', dest: l.id, label: t('🪜 Climb down') });
  for (const c of R.cables) if (c.island === isl && dist(c.from, p) <= reach) out.push({ at: c.from, land: c.to, spot: 'cable', verb: 'ride', dest: c.id, label: c.toIsland < 0 ? t('🧗 Cable down to the street') : t('🧗 Ride the cable') });
  for (const n of R.dens) if (n.island === isl && dist(n.at, p) <= reach) out.push({ at: n.at, spot: 'den', verb: 'sleep', dest: n.id });
  for (const o of out) { const w = spotWait(s, o.verb, o.at); if (w.wait > 0) { o.wait = w.wait; o.why = w.why; } }
  return out;
}
/** How much in line with a ladder a push has to be (cosine) to mean it: on to it, or back the way you came. */
const LADDER_PUSH = 0.6;
/** Turn round on a ladder: from the same rung back to where you set off. */
function turnRound(s: SimState) {
  const c = s.runner.current, a = c?.action, r = s.runner;
  if (!c || !youOnIt(s) || a?.kind !== 'spot' || !a.land) return;
  const up = a.verb !== 'climb', back: Action = { ...a, at: a.land, land: a.at, verb: up ? 'climb' : 'descend', back: !a.back }, of = c.of ?? c.left;
  r.current = { action: back, left: of - c.left, of };
  r.queue = [back]; r.path = [];
  // You now set off from the other end.
  r.pos = { ...back.at }; r.z = up ? 0 : 1;
}
/** Pushing `u` into a ladder, a ladder's top or a cable's anchor close by: take it. Of several, the one most in line with
 *  the push. In a chase you have to mean it: running along a wall never takes you up the ladder on it. */
function runInto(s: SimState, u: Pos, at: Pos): SpotOption | null {
  const flee = runningOn(s);
  let best: SpotOption | null = null, bk = flee ? 0.97 : LADDER_PUSH;
  for (const o of roofOptions(s, at, flee ? 1.2 : 2.5)) {
    if (!o.land || !MOVE_VERBS.has(o.verb) || o.wait) continue;
    const dx = o.land.x - o.at.x, dy = o.land.y - o.at.y, m = Math.hypot(dx, dy) || 1;
    const k = (dx * u.x + dy * u.y) / m;
    if (k >= bk) { best = o; bk = k; }
  }
  return best;
}
/** Where you are along a climb or cable ride: start, landing, 0..1 progress and the storeys at both ends. */
export function traversal(s: SimState): { from: Pos; to: Pos; k: number; verb: SpotVerb; fromZ: number; toZ: number } | null {
  const c = s.runner.current, a = c?.action;
  if (!c || !a || a.kind !== 'spot' || !MOVE_VERBS.has(a.verb) || !a.land) return null;
  const R = roofs(s), up = (p: Pos) => R.h[Math.floor(p.y / SCALE) * R.CW + Math.floor(p.x / SCALE)] ?? 0;
  const fromZ = a.verb === 'climb' ? 0 : up(a.at), toZ = a.verb === 'descend' ? 0 : a.verb === 'ride' ? (R.cables[a.dest ?? -1]?.toH ?? 0) : up(a.land);
  return { from: a.at, to: a.land, k: Math.min(1, Math.max(0, 1 - c.left / (c.of || 1))), verb: a.verb, fromZ, toZ };
}
/** Whether a hunter's hands reach you: close along the ground and in height. On a ladder it counts how high you hang (onLadder.ts),
 *  on a cable where you are on it, and a roof counts by its storeys (owner, Dec 2026). */
export function inGrabReach(s: SimState, h: Hunter): boolean {
  const on = youOnIt(s);
  if (on) return reachOnLadder(s, on, h, GRAB_RANGE);
  if (h.climb) return false;
  const r = s.runner, R = roofs(s), m = traversal(s);
  const at = m ? { x: r.pos.x + (m.to.x - m.from.x) * m.k, y: r.pos.y + (m.to.y - m.from.y) * m.k } : r.pos;
  const up = m ? m.fromZ + (m.toZ - m.fromZ) * m.k : onRoof(s) ? storeysAt(R, r.pos) : 0;
  return dist(h.pos, at) <= GRAB_RANGE && Math.abs(up - (hz(h) ? storeysAt(R, h.pos) : 0)) <= GRAB_HEIGHT;
}
/** Where whoever sees you goes: to you, or to the end of the ladder you are making for. */
function headedFor(s: SimState): { at: Pos; z: 0 | 1 } {
  const on = youOnIt(s);
  return on ? { at: { ...(on.up ? on.ladder.top : on.ladder.foot) }, z: on.up ? 1 : 0 } : { at: { ...s.runner.pos }, z: s.runner.z ?? 0 };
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
  if (a.verb === 'climb' && a.land) { r.pos = { ...a.land }; r.z = 1; if (!a.back) earn(s, 'vault', r.pos); toast(s, t('🪜 Up on the roofs.')); }
  if (a.verb === 'descend' && a.land) { r.pos = grid(s).nearestWalkable(a.land); r.z = 0; }
  if (a.verb === 'ride' && a.land) {
    const c = R.cables[a.dest ?? -1];
    r.pos = c && c.toIsland < 0 ? grid(s).nearestWalkable(a.land) : { ...a.land };
    r.z = c && c.toIsland < 0 ? 0 : 1;
    gainXp(s, XP.vault * 2, r.pos, undefined, 'xp', { src: 'vault' });
    // Sparks and a zing: anyone who saw the line sees where you land.
    const seenBy = huntersHere(s).some((h) => h.mode !== 'chase' && dist(h.pos, a.land!) <= HUNTER_VIEW && (hz(h) || grid(s).lineOfSight(h.pos, grid(s).nearestWalkable(a.land!))));
    if (seenBy) heardOnRoof(s, r.pos, r.z ?? 0, HUNTER_VIEW, N_('sparks on a cable'));
  }
}
/** A hunter saw you up there: the roof clock runs double until you've cooled off. */
function markRoofKnown(s: SimState) {
  const st = s.roof ?? (s.roof = { time: 0, known: false, warned: false });
  st.known = true;
}
/** Climber nemesis, or the elite with the keycard from day 3: they climb as fast as you do (decision 209). */
export const climber = (s: SimState, h: Hunter) => !!h.nemesis?.traits.includes('climber') || (!!h.card && dayOf(s.t) >= 3) || (rankOf(h) === ELITE_RANK && corpHas(s, 'climber', h));
/** Head for `to` on level `tz`: up a ladder that reaches it, down one when it's on the street, or along the street below when no ladder reaches that roof. */
function hunterGo(s: SimState, h: Hunter, to: Pos, tz: 0 | 1) {
  const R = roofs(s), z = hz(h), ti = islandAt(R, to);
  if (tz && ti < 0) tz = 0;
  h.via = null;
  if (!z && !tz) { goTo(grid(s), h, to); return; }
  if (z && tz) {
    const hi = islandAt(R, h.pos);
    if (hi === ti) { goTo(R.grid, h, to); return; }
  }
  if (!z && tz) {
    let best: (typeof R.ladders)[number] | null = null, bd = Infinity;
    for (const l of R.ladders) {
      if (l.island !== ti) continue;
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
  // Asleep in a den the heat stands still: you neither show up there nor cool off.
  if (inDen(s)) return void (s.drone && runDrone(s, dt));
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
  const den = inDen(s), up = onRoof(s) && !runnerHidden(s) && !den;
  if (dr.phase === 'hunt') {
    if (up && dist(dr.pos, r.pos) <= DRONE.sight) { dr.phase = 'lock'; dr.until = s.t + DRONE.lock; toast(s, t('🛸 The drone has you! Get down!'), r.pos); markRoofKnown(s); return; }
    if (fly(dr.aim)) {
      // Searching: each pass aims a little closer to where you are, while you're up there.
      const off = up ? 10 : 30;
      dr.aim = { x: r.pos.x + (rand(s) - 0.5) * 2 * off, y: r.pos.y + (rand(s) - 0.5) * 2 * off };
    }
    if (!up && s.t > dr.t0 + DRONE.leave && (den || (s.roof?.time ?? 0) < DRONE.warn)) { dr.phase = 'leave'; dr.until = s.t + 30; }
    return;
  }
  // Locked on: it hangs over you until the zap; get off the roof first and it loses you.
  fly(r.pos, 1.4);
  if (!up) { dr.phase = 'hunt'; dr.t0 = s.t; dr.until = s.t + DRONE.leave; toast(s, t('🛸 Lost you. The drone circles.')); return; }
  if (s.t >= dr.until) zap(s);
}
/** The most game minutes you lie there before a hunter comes over the edge. */
const ZAP_CLIMB = 20;
/** The drone zaps you: you drop, stunned, and the nearest hunter climbs up and cuffs you (the scripted end). */
function zap(s: SimState) {
  const r = s.runner, R = roofs(s), dr = s.drone!;
  r.stun = true; r.queue = []; r.path = []; r.current = null; r.sleep = null; r.drive = null;
  dr.phase = 'leave'; dr.until = s.t + 60;
  toast(s, t('⚡ Zapped! You can\'t move.'), r.pos);
  note(s, 'spotted', t('Zapped by a drone on the roof'), { why: [t('stayed on the roofs too long')], doing: 'roof' });
  s.chase = { since: s.t, near: 99, why: [t('stayed on the roofs too long')], doing: 'roof' };
  const h = crewHere(s).sort((a, b) => dist(a.pos, r.pos) - dist(b.pos, r.pos))[0] ?? s.hunters.find((x) => x.district !== s.d && onDuty(x));
  if (!h) return;
  release(s, h);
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
  // However high the roof, they come over its edge soon: on a tall house they are most of the way up already.
  const all = climbTime(up ? storeysAt(R, up) : 1, ROOF.hunterClimb), wait = Math.min(all, ZAP_CLIMB);
  h.climb = { from: { ...h.pos }, to: { ...(up ?? r.pos) }, z: 1, t0: s.t + wait - all, until: s.t + wait };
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
  const slow = fed || s.stay || (r.sleep?.quality === 'couch' && r.sleep.since !== undefined) ? 0 : r.sleep ? 0.5 : r.idle ? IDLE.drain : 1;
  const camel = 1 - skill(s, 'camel'), pace = needsPace(s);
  // Custom Mode without needs: always full, whatever just took something off them.
  if (!pace) for (const k of Object.keys(r.needs) as Need[]) r.needs[k] = 100;
  r.needs.thirst -= (100 / DRAIN.thirst) * dt * slow * camel * pace;
  if (!s.perks.includes('bottle')) r.needs.hunger -= (100 / DRAIN.hunger) * dt * slow * camel * pace;
  if (implant(s, 'synthgut')) for (const k of ['thirst', 'hunger'] as const) r.needs[k] = Math.max(r.needs[k], IMPLANT_FX.synthgut.floor);
  const regen = (s.t < (s.offGridUntil ?? 0) ? 2 : 1) * (1 + skill(s, 'nap'));
  if (r.idle) r.needs.energy = Math.min(100, r.needs.energy + (IDLE.gain * regen + 100 / DRAIN.energy * 60 * pace) * (dt / 60));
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
  } else if (!fed && !s.stay && !buffOn(s, 'pills')) r.needs.energy -= (100 / DRAIN.energy) * dt * pace;
  for (const k of Object.keys(r.needs) as Need[]) {
    if (r.needs[k] > 0) { r.emptySince[k] = null; continue; }
    r.needs[k] = 0;
    if (r.emptySince[k] === null) {
      r.emptySince[k] = s.t;
      note(s, 'empty', t('Out of {0}', ({ thirst: t('water'), hunger: t('food'), energy: t('sleep') })[k]));
      toast(s, { thirst: t('⚠️ Parched! You\'re slower. {0}h until you collapse.', LETHAL.thirst / 60), hunger: t('⚠️ Starving! You\'re slower. {0}h until you collapse.', LETHAL.hunger / 60), energy: t('⚠️ Exhausted! You\'re slower. {0}h until you collapse.', LETHAL.energy / 60) }[k]);
    } else if (s.t - r.emptySince[k]! >= lethalFor(s, k)) {
      s.result = { kind: 'collapsed', text: { thirst: t('You collapsed from thirst.'), hunger: t('You collapsed from hunger.'), energy: t('You collapsed from exhaustion.') }[k] };
      note(s, 'end', t('Collapsed'), { scene: catchScene(s), why: [t('{0} empty for {1}h', ({ thirst: t('thirst'), hunger: t('hunger'), energy: t('sleep') })[k], num(lethalFor(s, k) / 60, lethalFor(s, k) % 60 ? 1 : 0))] });
    }
  }
}

// ---------- NPCs ----------
/** Nobody calls the corp on you: 🎫 presspass.exe, or the 👑 street-king aura. */
const unreported = (s: SimState) => buffOn(s, 'badge') || implant(s, 'kingpin');
/** Did the clock pass hour `h` in the last `dt` minutes? */
const crossed = (s: SimState, h: number, dt: number) => Math.floor((s.t - h * 60) / DAY) > Math.floor((s.t - dt - h * 60) / DAY);
/** Nobody is just gone, or just there: they go in at their own front door and come out of it (homes.ts). True while they stand on
 *  the step on their way out. Going in they are home at once, as before; only the street still sees them walk through the door. */
function frontDoor(s: SimState, n: Npc): boolean {
  const home = npcInBed(s, n), was = n.indoors;
  n.indoors = home;
  if (was !== undefined && was !== home) { const at = doorOf(n); if (doorAtStep(district(s), at)) n.through = { t: s.t, way: home ? 'in' : 'out', at: { ...at } }; }
  if (n.through && !passing(n.through, s.t)) { n.through = undefined; if (home) n.pos = { ...doorOf(n) }; }
  return n.through?.way === 'out';
}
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
    if (s.cover?.npc === n.id) { n.path = []; n.idleUntil = s.t + 5; continue; } // waits for your answer
    if (runHelp(s, n, dt)) continue;
    if (attends(s, n)) { n.path = []; continue; } // spoke to you: stands and looks your way
    if (s.callWarn?.npc === n.id) { n.path = []; continue; } // stops and stares, phone in hand
    if (gawking(s, n)) { n.path = []; continue; } // staring at the car alarm you set off
    if (runTail(s, n, dt)) continue; // on the way home with a drone after them
    if (s.sweep?.phase === 'ask' && s.sweep.npc === n.id) { n.path = []; continue; } // telling you about their home
    if (runErrand(s, n, dt)) continue; // in the park with the bag, or telling you about it
    if (faced(s, `n${n.id}`)) { n.path = []; continue; } // a hunter looks at them (comb.ts)
    // Walking you to their place or car, or waiting there for you (a goal on your GPS).
    const e = s.escort?.npc === n.id ? s.escort : s.goal?.npc === n.id ? s.goal : null;
    if (e) { if (!n.path.length && dist(n.pos, e.at) > 2) goTo(g, n, e.at); if (!hostWaits(s, n)) walk(s, n, SPEED.npc, dt); continue; }
    // Night: straight to the front door, then inside till morning (no crowd dozing on the street).
    if (frontDoor(s, n) || npcInBed(s, n)) { n.path = []; continue; }
    if ((nightFor(n, s.t) || n.staff) && !working(n, s.t)) { if (!n.path.length) goTo(g, n, doorOf(n)); walk(s, n, SPEED.npc, dt); continue; }
    runLaundry(s, n);
    const wash = laundryGoal(n), goal = streetGoal(s, n, wash ?? scheduleTarget(n, s.t));
    const there = !wash && dist(n.pos, goal) < 6;
    if (s.serve?.npc === n.id && !s.travel) { runServe(s, g, n, dt); continue; }
    if (n.staff?.step === goal) {
      // At the door: they stand there, not about, and say so when the shutters go up or down.
      if (dist(n.pos, goal) <= 1.5) n.path = []; else if (!n.path.length || !eq(n.path[n.path.length - 1], goal)) goTo(g, n, goal);
      if (crossed(s, n.staff.shift[1], dt) && dist(n.pos, goal) < 4 && dist(n.pos, s.runner.pos) < 16 && eyesOn(s, n.pos)) toast(s, '', n.pos, { kind: 'npc', id: n.id }, t('That\'s it for today.'));
    } else if (!n.path.length && (wash ? s.t >= n.idleUntil : !there || s.t >= n.idleUntil)) {
      goTo(g, n, !there ? goal : n.staff?.spots ? n.staff.spots[Math.floor(rand(s) * n.staff.spots.length)] : inCell(s, g, goal));
      n.idleUntil = wash ? s.t : s.t + 15 + rand(s) * 30;
    }
    walk(s, n, SPEED.npc, dt);
    if (n.memory && s.t - n.memory.t > MEMORY) n.memory = null;
    const r = s.runner;
    // Suspicious people who spot you while you're wanted recognise you from the alerts.
    if (s.wanted >= 1 && !unreported(s) && (n.suspiciousUntil > s.t || n.informant) && !n.loyal && n.hostileUntil <= s.t && !runnerHidden(s) && dist(n.pos, r.pos) < 20 && eyesOn(s, n.pos)) {
      n.hostileUntil = s.t + HOSTILE_MINUTES;
      react(s, REACT.wanted, n);
    }
    // Hostile people call the corp when they see you (decision 39), and so does anyone wary who catches you
    // doing something odd (decision 103). They warn you first: get out of sight in time and they don't dial.
    const m = mood(s, n);
    const odd = s.t < r.oocUntil && !!r.oocWhat;
    if ((m === 'hostile' || (odd && m === 'suspicious')) && !unreported(s) && !s.callWarn && !s.cover && !runnerHidden(s) && s.t - n.calledAt > 180
      // Only from where the call could go through: from further off (up to 25 tiles, as it was) the warning was taken back the
      // very next tick, and a fast ride past them (decision 188) flashed it every tick.
      && s.t - (s.lastCall[s.d] ?? -1e9) >= CALL.cooldown && dist(n.pos, r.pos) < CALL.escape && eyesOn(s, n.pos)) {
      s.callWarn = { npc: n.id, d: s.d, until: s.t + CALL.warn };
      n.memory = { at: { ...r.pos }, t: s.t }; // they saw you: a hunter can ask them later (decision 35)
      n.path = []; n.idleUntil = s.t + CALL.warn;
      toast(s, t('📞 They\'re reaching for their phone. Get out of sight!'), n.pos, { kind: 'npc', id: n.id }, t('🤨 Hey! What are you doing?'));
    }
  }
  runCallWarn(s, dt);
  tickCover(s); tickErrand(s, dt); tickHeist(s); tickTail(s, dt); tickSweep(s, dt);
  runTold(s);
}
/** Locals calling the corp (decision 103): a warning first, then the call unless you broke line of sight or got away. */
export const CALL = {
  /** Game minutes between the warning and the call: 5 s at 1×, shorter at higher speeds in real time. */
  warn: 20,
  /** Get this far away (tiles) or out of their line of sight to stop the call. */
  escape: 13,
  /** One call per district per 8 game hours (2 real minutes at 1×). */
  cooldown: 480,
  /** Crimes this close together bring one hunter, not one each. */
  crime: 30,
};
/** Somebody you swapped looks with meets a hunter and tells: your outfit is known, if you still wear it. */
function runTold(s: SimState) {
  const w = s.told;
  if (!w || s.t < w.at) return;
  s.told = null;
  const n = s.people[w.d][w.npc];
  if (s.runner.look !== w.look || outfitKnown(s) || unreported(s) || n.loyal) return;
  if (w.d === s.d) toast(s, '', n.pos, { kind: 'npc', id: n.id }, t('We swapped clothes, officer. Why?'));
  burnOutfit(s, t('described by somebody you swapped with'));
}
function runCallWarn(s: SimState, dt: number) {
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
  // You are on your way over to explain: they hear you out first.
  if (comingOver(s, n)) { w.until += dt; return; }
  if (s.t < w.until) return;
  s.callWarn = null;
  callCorp(s, n);
}
/** They make the call: the nearest hunter comes, and every hunter hears what you wear. */
export function callCorp(s: SimState, n: Npc) {
  const r = s.runner;
  n.calledAt = s.t;
  s.lastCall[s.d] = s.t;
  const h = nearestHunter(s, r.pos);
  if (h && h.mode !== 'chase') { h.mode = 'investigate'; h.target = { ...r.pos }; h.repathAt = 0; h.giveUpAt = s.t + 60; h.lead = N_('a local who called you in'); }
  note(s, 'called', t('A local called the corp on you'));
  burnOutfit(s, t('described by a local'));
  toast(s, t('📞 😠 They called the corp on you!'), n.pos, { kind: 'npc', id: n.id }, t('Hello, security?!'));
}
const nearestHunter = (s: SimState, p: Pos) => crewHere(s).sort((a, b) => dist(a.pos, p) - dist(b.pos, p))[0];

// ---------- night: light, flashlights, sweeps (decisions 99–102) ----------
// The light itself lives in night.ts; the sim only ticks the flashlights.
export { nightK, NIGHT, VISION, looksAt, isLampCell, lampAt, districtLight, faceOf, torchOn, inBeam, ambientLight, lightAt, lightLevel, LIGHT_LABEL, lightRange } from './night';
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
  h.eyes = sees && (h.mode === 'chase' || !!h.tail || !!h.check || h.recheckAt !== undefined || h.suspicion >= 50) && dist(h.pos, s.runner.pos) > 0.5;
  if (h.eyes) want = Math.atan2(s.runner.pos.y - h.pos.y, s.runner.pos.x - h.pos.x);
  else if (h.peek && s.t < h.peek.until) want = h.peek.a;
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
  if (h.mode === 'investigate' && h.target && dist(h.pos, h.target) < 16) on(h.lead === 'a ping' || h.comb ? NIGHT.torchOn.search * 2 : NIGHT.torchOn.search);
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
/** How far a hunter sees anything at all: further with every wanted star, and a night owl after dark. */
export const hunterSight = (s: SimState, h?: Hunter) => HUNTER_VIEW * (h ? nightEye(s, h) * (wornOut(h) ? BREAK.sight : 1) : 1) * (1 + WANTED_BOOST.sight * s.wanted);
const nightEye = (s: SimState, h: Hunter) => (h.nemesis?.traits?.includes('nightowl') && (hour(s.t) >= 22 || hour(s.t) < 6) ? 1.4 : 1);
/** How far hunters see in a blackout (1 = as usual): only as much shorter as it is night, because the sun needs no grid (decision 268). */
const dark = (s: SimState) => (blackout(s) ? 1 - (1 - BLACKOUT_SIGHT) * nightK(s.t) : 1);
/** A thick smoke cloud in this district stands between a and b (decision 175). */
export const smokedOut = (s: SimState, a: Pos, b: Pos) => smokeBlocks(s.smoke, s.d, a, b, s.t);
export const BLACKOUT_SIGHT = 0.35;
/** Dark enough for a blackout to be worth running: from about when flashlights come on (19:18) until 06:42. */
export const blackoutWorks = (s: SimState) => nightK(s.t) > 0.15;
/** The hunters know what you're wearing: they've seen it, or heard it described. Hacker clothes are on every hunter's screen. */
export const outfitKnown = (s: SimState) => s.runner.look === 'hacker' || (s.knownLook === s.runner.look && !buffOn(s, 'jacket') && !implant(s, 'chameleon'));
/** A hunter got a look at you, or a local described you: your outfit goes out to every hunter. */
export function burnOutfit(s: SimState, how: string) {
  if (bare(s)) return; // nothing to change into in the street test
  if (outfitKnown(s) || ((buffOn(s, 'jacket') || implant(s, 'chameleon')) && s.runner.look !== 'hacker')) return;
  // Nothing on file for these: the first description leads nowhere.
  if (s.unfiled === s.runner.look) { s.unfiled = null; toast(s, t('👁 The corp finds no file on your clothes. You keep your cover.')); return; }
  s.knownLook = s.runner.look;
  note(s, 'called', t('Your outfit was {0}', how));
  toast(s, t('👁 They know what you\'re wearing now. Change clothes to lose them.'));
}
/** New clothes: whatever the hunters had on you is useless now. */
/** What found clothes make of you. */
const OUTFITS: readonly Role[] = ['worker', 'cleaner', 'visitor', 'local'];
export function newLook(s: SimState, look: Look) {
  const was = s.knownLook && s.knownLook === s.runner.look;
  if (look !== s.runner.look) { earn(s, 'look'); bump(s, 'look'); countFeat(s, 'looks'); }
  s.runner.look = look; s.unfiled = null; deed(s, 'change');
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
  // On a dance floor or in a full lecture there is always a crowd around you.
  if (s.runner.idle?.verb === 'crowd') return CROWD.tiers[0][1];
  return crowdTier(crowdLocals(s).length);
}
/** Who gets the faint outline: exactly the counted locals, and only while the cover is actually on (it is below 1). */
export function crowdOutlined(s: SimState): Npc[] {
  const l = crowdLocals(s);
  return crowdTier(l.length) < 1 ? l : [];
}
/** Two pings in a row found you on this one spot: until you leave it (or a ping finds you elsewhere), they know somebody stands there. */
export const pingedTwice = (s: SimState) => { const p = s.ping.hit; return !!p && p.n > 1 && p.d === s.d && dist(p.at, s.runner.pos) <= IMPLANT_FX.camo.spot; };
/** 🫣 Optic camo: disguised, out of a chase and still for a moment, nobody can pick you out. Not where two pings have found you. */
export const camoOn = (s: SimState) => implant(s, 'camo') && !inChase(s) && !pingedTwice(s) && s.stillSince !== undefined && s.t - s.stillSince >= IMPLANT_FX.camo.still;
/** What shrinks or stretches every zone hunters pick you out in, in any outfit: the crowd, a blackout, who you walk with, your stars, your gear. */
const coverK = (s: SimState) => (rules(s).sight / 100) * dark(s) * crowdCover(s) * (s.escort && s.escort.npc !== null ? ESCORT_NOTICE : 1) * (1 + WANTED_BOOST.sight * s.wanted)
  * (implant(s, 'shadow') ? 1 - IMPLANT_FX.shadow.notice * nightK(s.t) : 1) * (s.scout ? JOKER_FX.scout.notice : 1);
/** What does so only to the near one, where they take a second look at an ordinary passer-by. */
const guiseK = (s: SimState) => (outfitKnown(s) ? OUTFIT.known : 1) * (1 + DAILY_SHARPEN * (dayOf(s.t) - 1)) * (1 + EMPTY_NOTICE * emptyCount(s)) * (1 - skill(s, 'face')) * (buffOn(s, 'mask') ? JOKER_FX.mask.notice : 1) * (hasSet(s, 'ghost', 4) ? 0.9 : 1) * (sprinting(s) ? SPRINT.notice : 1) * (implant(s, 'phantom') ? 1 - IMPLANT_FX.phantom.notice : 1) * (camoOn(s) ? 0 : 1);
/** How far off hunters wonder about you: in character only in the near zone, out of it all the way. */
export const noticeRange = (s: SimState) => coverK(s) * (outOfCharacter(s) ? HUNTER_VIEW : DISGUISED_RANGE * guiseK(s));

/** Shortly after a ping, are you the only person this hunter can see inside the pinged area? */
/** The last ping's area, widened by how far a hacker could have walked since (decision 176). */
export const pingReach = (s: SimState) => { const p = s.ping.last; return p ? p.r + Math.min(TAIL.grow, SPEED.runner * Math.max(0, s.t - p.t)) : 0; };
/** Something a hunter tailing you takes as proof (decision 174): sprinting, your hacker look, or anything out of character. */
export const actsOdd = (s: SimState) => sprinting(s) || outOfCharacter(s);
/** ⚡ Speed hacker: a hack you don't hold yet lands on your deck, if there is room. */
function quickHack(s: SimState) {
  if (deckFull(s)) return;
  const j = drawJokers(hacksOnOffer(s).filter((x) => !s.jokers.includes(x)), 1, Math.pow(LUCK_STEP, luck(s)), () => rand(s))[0];
  if (j) { s.jokers.push(j); toast(s, t('⚡ Speed hacker: {0} {1} is on your deck.', JOKER_INFO[j].icon, JOKER_INFO[j].name)); }
}
/** Alibi chip: once a day the hunter who is about to chase you believes your story, and walks on. */
function believe(s: SimState, h: Hunter) {
  s.alibiDay = dayOf(s.t);
  h.suspicion = 0; h.blindUntil = Math.max(h.blindUntil, s.t + PERK_TUNING.alibi);
  h.tail = undefined; h.mode = 'patrol'; h.target = null; h.lead = null; h.role = undefined; h.path = []; h.repathAt = 0;
  goTo(grid(s), h, patrolGoal(s, h, STREET.off));
  toast(s, t('🧠 Your alibi holds. The hunter walks on.'), h.pos, { kind: 'hunter', id: h.id }, t('Oh. Sorry to bother you.'));
}
/** A tailing hunter lets you go: back to sweeping the widened ping area for a while. */
function dropTail(s: SimState, h: Hunter, say: string) {
  const p = s.ping.last, g = grid(s);
  h.suspicion = Math.min(h.suspicion, 30);
  if (h.tail?.night) {
    // A night walker let go: back on patrol, and not after you again for a while.
    h.tail = undefined; h.nightTailAfter = s.t + LONE_NIGHT.cooldown;
    h.mode = 'patrol'; h.target = null; h.lead = null; h.path = []; h.repathAt = 0;
    toast(s, '', h.pos, { kind: 'hunter', id: h.id }, say);
    return;
  }
  h.tail = undefined; h.tailedPing = p?.t;
  const R = pingReach(s), a = rand(s) * Math.PI * 2, k = rand(s) * R;
  h.target = p && p.d === s.d ? g.nearestWalkable({ x: p.at.x + Math.cos(a) * k, y: p.at.y + Math.sin(a) * k }) : null;
  h.tz = 0; h.mode = h.target ? 'investigate' : 'patrol'; h.lead = h.target ? N_('a ping') : null; h.repathAt = 0; h.giveUpAt = s.t + TAIL.back;
  toast(s, '', h.pos, { kind: 'hunter', id: h.id }, say);
  if (combHere(s)) joinComb(s, h);
}
export function aloneInPing(s: SimState, h: Hunter): boolean {
  if (s.runner.idle?.verb === 'crowd') return false;
  const p = s.ping.last, r = s.runner;
  const night = nightK(s.t) > 0.5;
  if (!p || p.d !== s.d || s.t - p.t > (night ? LONE.nightWindow : LONE.window) || dist(r.pos, p.at) > pingReach(s)) return false;
  const g = grid(s);
  const seenThere = (q: Pos) => dist(q, p.at) <= p.r && dist(q, h.pos) <= HUNTER_VIEW && g.lineOfSight(h.pos, q);
  // Passers-by count too (owner QA, Dec 2026: crowds): a busy street hides you.
  const others = s.npcs.filter((n) => n && !npcInBed(s, n) && seenThere(n.pos)).length + (s.walkers ?? []).filter((w) => w.kind === 'npc' && seenThere(w.pos)).length;
  return others < (night ? LONE.nightCrowd : 1);
}
/** After dark, are you the only person this hunter can see (LONE_NIGHT)? Locals out of bed and passers-by in their sight count. */
export function aloneAtNight(s: SimState, h: Hunter): boolean {
  if (nightK(s.t) < LONE_NIGHT.dark || s.travel || s.runner.idle?.verb === 'crowd') return false;
  const g = grid(s);
  const seen = (q: Pos) => dist(q, h.pos) <= HUNTER_VIEW && g.lineOfSight(h.pos, q);
  const others = s.npcs.filter((n) => n && !npcInBed(s, n) && seen(n.pos)).length + (s.walkers ?? []).filter((w) => w.kind === 'npc' && seen(w.pos)).length;
  return others < LONE_NIGHT.crowd;
}
/** Everything you are doing right now that a hunter could make something of, by its row in odd.ts. */
export function actsNow(s: SimState): Act[] {
  const r = s.runner, moving = r.path.length || r.drive, out: Act[] = [moving ? sprinting(s) ? 'sprint' : 'walk' : 'stand'];
  if (r.look === 'hacker') out.push('gear');
  if (onRoof(s)) out.push('climb');
  if (r.sleep && !r.hiding && r.sleep.quality === 'rough') out.push('rough');
  if (s.t < r.oocUntil) out.push(ACT_OF[r.oocWhat ?? ''] ?? 'rummage');
  // Nobody but hunters has any business in there (corp.ts).
  if (s.corp && inHq(s, r.pos)) out.push('trespass');
  return out;
}
/** What anybody in the street might be doing: no hunter walks over for it. */
const PLAIN: ReadonlySet<Act> = new Set<Act>(['stand', 'walk', 'gear']);
/** All that is odd about you is that you run or climb, in clothes no hunter knows: they need a moment to be sure (odd.ts, `EASED`). */
const eased = (s: SimState, acts: readonly Act[]) => !outfitKnown(s) && acts.some((a) => EASED.acts.has(a)) && acts.every((a) => EASED.acts.has(a) || PLAIN.has(a));
/** `oddRate` for you in what you wear now. */
const rateNow = (s: SimState, acts: readonly Act[], z: Zone, mind: Mind) => { const v = oddRate(acts, z, mind); return eased(s, acts) ? Math.min(v, 100 / EASED.sure[z]) : v; };
/** The three zones of this hunter's cone (tiles from them), for you as you stand there now: your outfit, the crowd, the light, their skills. */
export function zonesOf(s: SimState, h: Hunter): Zones {
  const r = s.runner;
  // At night the dark hides you: every zone follows how lit you are (a beam on you counts as full light).
  const lit = nightK(s.t) > 0 ? (inBeam(s, h, r.pos) ? 1 : lightAt(s, r.pos)) : 1;
  const k = coverK(s) * nightEye(s, h) * lightRange(lit) * (h.nemesis?.read === 'crowd' && crowdCover(s) < 1 ? READ_BONUS.crowd : 1) * (corpHas(s, 'marked', h) ? SKILL_K.marked : 1);
  const far = Math.min(hunterSight(s, h) * dark(s), HUNTER_VIEW * k), near = checksOn(s) && h.mode !== 'chase' ? STREET.notice : DISGUISED_RANGE * guiseK(s) * k * (h.nemesis?.traits?.includes('eagle') ? 1.33 : 1);
  return [Math.min(near, far), Math.min(far, Math.max(near, VIEW * k)), far];
}
/** What each zone would do to this hunter's suspicion while you go on like this, per game minute (0: they calm down there). */
export function oddsOf(s: SimState, h: Hunter): Zones {
  const checks = checksOn(s) && h.mode !== 'chase', acts = actsNow(s).filter((a) => !checks || !PLAIN.has(a)), mind = mindOf(h);
  const of = (z: Zone) => (!acts.length ? 0 : h.mode === 'chase' ? oddRate(acts, z, mind) : rateNow(s, acts, z, mind));
  // By day they check you close by, instead of growing suspicious.
  return [checks ? Math.max(of(0), ODD.walk.rate[0] * (slipNow(s) ? 4 : 1)) : of(0), of(1), of(2)];
}
/** What a hunter watches right now: how far each zone of their cone reaches (tiles), and what it does to them. Null while they
 *  watch nobody: dazed, looking away after a check, on a ladder. In a chase the far zone reaches as far as they see at all. */
export function watchOf(s: SimState, h: Hunter): { zones: Zones; odds: Zones } | null {
  const checks = checksOn(s) && h.mode !== 'chase';
  if (h.climb || s.t < h.blindUntil || (checks && s.t < (h.openUntil ?? 0))) return null;
  const [a, b, c] = zonesOf(s, h);
  return { zones: [a, b, h.mode === 'chase' ? Math.max(c, hunterSight(s, h) * dark(s) * (hz(h) ? ROOF.overlook : 1)) : c], odds: oddsOf(s, h) };
}
const RAN = N_('somebody sprinting'), SWAPPED = N_('somebody changing clothes'), STOOD_OUT = N_('somebody acting oddly');
/** A hunter who sees you do something odd walks over to look. `just`: you did it this moment; else you are still at it. */
function lookInto(s: SimState, h: Hunter, k: Act, at: Pos, just: boolean) {
  const r = s.runner, patrol = h.mode === 'patrol', swap = k === 'change', lead = swap ? SWAPPED : k === 'sprint' ? RAN : k === 'alarm' ? N_('a car alarm') : STOOD_OUT;
  if (!patrol && !(swap && just) && h.lead !== lead) return;
  h.mode = 'investigate'; h.lead = lead;
  h.target = { ...at }; h.tz = r.z ?? 0; h.giveUpAt = s.t + SAW.look;
  if (s.t >= h.repathAt) { h.path = []; h.repathAt = s.t + 1; }
  if (!patrol && !(swap && just)) return;
  if (swap) { h.role = undefined; h.prey = undefined; }
  if (checksOn(s)) checkNext(s, h, swap);
  if (swap || k === 'sprint') h.slip = { k: swap ? 'change' : 'sprint', until: s.t + STREET.slipShown };
  const say = swap ? [t('Did they just change clothes?'), t('New clothes? Hold on…'), t('Hey. Why the new outfit?')]
    : k === 'sprint' ? [t('Why the hurry?'), t('Who runs like that?'), t('Where are they off to?')]
    : ODD[k].proof ? [t('Hey! What are you doing there?'), t('That\'s not allowed!'), t('Stop right there!')]
    : [t('What are they up to?'), t('That\'s odd.'), t('Hold on. What was that?')];
  toast(s, swap ? t('👕 A hunter saw you change clothes. Get out of sight!') : '', h.pos, { kind: 'hunter', id: h.id }, line(s, h, say));
  if (swap) note(s, 'tracked', t('A hunter saw you change clothes'));
}
/** What a hunter makes of what you just did (decisions 313, 320): their suspicion jumps by the zone they saw it from, and from
 *  `ODD_LOOK` on they come. `sees`: they have you in view; `clear`: they would, if they turned round (enough for a noise). */
function sizeUp(s: SimState, h: Hunter, z: Zone, sees: boolean, clear: boolean, mind: Mind) {
  const known = outfitKnown(s);
  for (const x of s.runner.did ?? []) {
    // Older than a moment: you were on your way to another district, and nobody here saw it.
    if (s.t - x.t > 2 || !(ODD[x.k].loud ? clear : sees)) continue;
    // They were already making sure of you: that is all the proof they need.
    const jump = !known && EASED.acts.has(x.k) ? Math.min(EASED.jump, oddJump(x.k, z, mind)) : h.tail && !ODD[x.k].loud ? 100 : oddJump(x.k, z, mind);
    h.suspicion = Math.max(h.suspicion, jump);
    if (!sees && !h.eyes) h.peek = { a: Math.atan2(x.at.y - h.pos.y, x.at.x - h.pos.x), until: s.t + NIGHT.turn.peek };
    if (jump >= ODD_LOOK && jump < 100) lookInto(s, h, x.k, x.at, true);
  }
}
function runHunters(s: SimState, dt: number) {
  const r = s.runner, g = grid(s), patrol = district(s).patrol;
  trackRunner(s, dt);
  const acts = actsNow(s), runs = acts[0] === 'sprint';
  if (runs && !r.ran) deed(s, 'sprint');
  r.ran = runs;
  const slow = eased(s, acts);
  runBeds(s);
  for (const h of huntersHere(s)) {
    if (rising(s, h)) continue;
    const d = dist(h.pos, r.pos), reach = inGrabReach(s, h);
    const tr = h.nemesis?.traits ?? [];
    // Peeking out of a dumpster (decision 173): only your head shows, over one edge, to a hunter in front of it.
    const peeking = r.hiding && r.peek != null && !s.travel;
    const sight = hunterSight(s, h) * dark(s);
    const clear = !smokedOut(s, h.pos, r.pos) && (peeking ? !hz(h) && !h.climb && peekSees(s, h.pos, sight * PEEK.seen)
      : !runnerHidden(s) && !h.climb && (atWindow(s, h.pos) || eyesOn(s, h.pos, hz(h), sight)));
    let sees = clear && looksAt(s, h, r.pos);
    if (sees && onRoof(s)) markRoofKnown(s);
    const reachK = peeking ? PEEK.notice : 1, zones = zonesOf(s, h).map((e) => e * reachK) as unknown as Zones, zone = zoneAt(zones, d);
    const range = zones[outOfCharacter(s) ? 2 : 0], checks = checksOn(s), mind = mindOf(h);
    // Searching the block of two close pings (comb.ts), they look at you like at everyone else there, one of them at a time.
    const comb = h.comb && h.comb.since === undefined && sees && s.t >= h.blindUntil && h.mode === 'investigate' && !h.check ? combHere(s) : null;
    const suspect = !!comb && !comb.seen.includes(YOU) && inComb(comb, r.pos) && (checks ? s.street!.checker === null && h.recheckAt === undefined && s.t >= (h.openUntil ?? 0) : h.tailedPing !== s.ping.last?.t)
      && !huntersHere(s).some((o) => o !== h && (o.tail || o.check || o.recheckAt !== undefined));
    if (suspect) suspectYou(s, h, comb!, checks);
    const lone = !suspect && !h.lookIn && !checks && sees && s.t >= h.blindUntil && h.mode !== 'chase' && !h.role && h.tailedPing !== s.ping.last?.t && aloneInPing(s, h);
    // The only one out at night (owner QA, Dec 2026): a hunter who notices you on an empty street follows to make sure.
    const loneNight = !checks && !lone && !h.lookIn && sees && d <= range && !r.sleep && s.t >= h.blindUntil && h.mode !== 'chase' && !h.role && h.prey === undefined
      && (h.tail ? !!h.tail.night : s.t >= (h.nightTailAfter ?? -Infinity)) && aloneAtNight(s, h);
    if (loneNight) {
      h.suspicion = Math.max(h.suspicion, LONE.floor);
      if (!h.tail) {
        h.mode = 'investigate'; h.lead = N_('a lone figure out at night'); h.repathAt = 0; h.path = [];
        h.tail = { since: s.t, seenAt: s.t, night: true };
        const first = s.loneNightSaid !== nightIndex(s.t);
        s.loneNightSaid = nightIndex(s.t);
        const say = line(s, h, [t('Out alone this late?'), t('Hm. Nobody else around…'), t('Late walk, huh?')]);
        if (first) {
          toast(s, t('🌙 Nobody else is out. A hunter follows you: walk calmly or slip out of sight.'), h.pos, { kind: 'hunter', id: h.id }, say);
          note(s, 'tracked', t('Alone on a night street: a hunter followed you'));
        } else toast(s, '', h.pos, { kind: 'hunter', id: h.id }, say);
      }
    }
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
        if (actsOdd(s) && s.t >= h.blindUntil) { if (!slow) h.suspicion = 100; }
        else if (s.t - h.tail.since >= TAIL.clear) { clearedYou(s); dropTail(s, h, line(s, h, [t('Just a local. Moving on.'), t('Nah. Not them.')])); }
      } else if (s.t - h.tail.seenAt >= TAIL.lost && !tryDoors(s, h)) dropTail(s, h, line(s, h, [t('📻 Lost the one I was tailing. Back to the sweep.'), t('📻 They\'re gone. Sweeping the area.')]));
    }
    if (s.street && !checks) unwatch(s, h);
    const had = h.suspicion;
    if (checks) watch(s, h, sees, d, dt, sprinting(s));
    // How odd you look from where they stand (odd.ts, decision 320). By day a check stands in for the ordinary part of it.
    const wary = !bare(s) && zone !== null && s.t >= Math.max(h.blindUntil, checks ? h.openUntil ?? 0 : 0) && !behindElite(s, h);
    const seen = wary && sees && !(checks && h.mode === 'chase') ? checks ? acts.filter((a) => !PLAIN.has(a)) : acts : [], rate = zone !== null && seen.length ? oddRate(seen, zone, mind) : 0;
    const soft = slow && rate > 0 && h.mode !== 'chase';
    if (soft) {
      // Whoever was making sure of you already needs no closer look.
      h.suspicion = Math.max(h.suspicion, Math.min(h.tail ? 100 : oddCap(seen, zone!), easedStep(h.suspicion, h.watched ?? 0, zone!, dt)));
      h.watched = (h.watched ?? 0) + dt;
    } else if (rate > 0) {
      // While one of them has a look at you, the other one searching waits for what comes of it.
      const waits = h.tail || (h.comb && seen.every((a) => PLAIN.has(a)) && huntersHere(s).some((o) => o.tail));
      const cap = Math.min(waits && h.suspicion < 100 ? TAIL.cap : 100, oddCap(seen, zone!));
      h.suspicion = Math.max(h.suspicion, Math.min(cap, h.suspicion + rate * dt * (lone || loneNight ? LONE.gain : 1) * (1 + NIGHT_SUSPICION * nightK(s.t))));
    // Whoever saw you change clothes stays that sure while they see you; a check has its own end.
    } else if (!(checks ? bare(s) || h.suspicion > had || h.suspicion >= 100 || h.mode === 'chase' || h.check || h.recheckAt !== undefined : sees && h.lead === SWAPPED && h.mode === 'investigate')) h.suspicion = Math.max(0, h.suspicion - SUSPICION.decay * (1 + skill(s, 'cool')) * dt);
    if (!soft && h.watched) h.watched = Math.max(0, h.watched - dt);
    if (sees && zone !== null && r.sleep && d < 25 && rate > 0) wake(s, t('⚠️ A hunter woke you up!'));
    if (wary && h.mode !== 'chase') {
      sizeUp(s, h, zone, sees, clear, mind);
      const odd = sees ? seen.find((a) => !PLAIN.has(a)) : undefined;
      if (sees && h.mode === 'investigate' && h.lead === SWAPPED) lookInto(s, h, 'change', r.pos, false);
      else if (odd && rate > 0 && h.suspicion >= ODD_LOOK && !h.tail) lookInto(s, h, odd, r.pos, false);
    }
    // They looked right where you hide (comb.ts): no doubt left.
    const found = h.comb ? runComb(s, h) : !!h.lookIn && runLookIn(s, h, sees);
    if (found) { sees = true; h.suspicion = 100; }
    // Done with whatever came up: back to the search they were sent on.
    if (!h.comb && h.mode === 'patrol' && !h.check && !h.climb && onDuty(h)) { const c = combHere(s); if (c?.crew.includes(h.id) && nextStop(c.stops, h.pos, SPEED.investigate)) joinComb(s, h); }

    if (h.suspicion >= 100 && sees && h.mode !== 'chase' && !inChase(s) && s.perks.includes('streetsmarts') && s.alibiDay !== dayOf(s.t)) believe(s, h);
    else if (h.suspicion >= 100 && sees) {
      const to = headedFor(s);
      s.track = { d: s.d, at: to.at, t: s.t, vx: s.rVel?.x ?? 0, vy: s.rVel?.y ?? 0, z: to.z };
      // Eyes on you again: whatever hunt was on is over, everyone back on the radio's live fix.
      if (s.hunt) { s.hunt = null; for (const o of huntersHere(s)) if (o.role) { o.role = undefined; if (o.mode === 'investigate') { o.target = { ...r.pos }; o.repathAt = 0; o.giveUpAt = Math.max(o.giveUpAt, s.t + RADIO.giveUp); } } }
      h.role = undefined;
      const tailed = !!h.tail;
      h.tail = undefined;
      if (h.mode !== 'chase') {
        s.wanted = Math.min(3, s.wanted + 1);
        toast(s, t('🚨 You\'ve been spotted! Wanted {0}', '★'.repeat(s.wanted)), h.pos, { kind: 'hunter', id: h.id }, t('There you are!'));
        // The radio hears it too, for whoever listens in.
        toast(s, '', h.pos, { kind: 'hunter', id: h.id }, tailed ? t('📻 It\'s them! In pursuit!') : rankOf(h) === ROOKIE ? rankLine(s, h, LINES.spot[0]) : r.look === 'hacker' ? t('📻 Hacker spotted!') : t('📻 Eyes on target!'));
        countFeat(s, 'spots');
        if (s.perks.includes('speedhack')) quickHack(s);
        // Whatever you were doing is over: chats end, you're on the run.
        if (s.talk) endTalk(s);
        s.cover = null;
        loseGoal(s, 'spotted');
        if (s.escort) { toast(s, s.escort.lift !== undefined ? t('🚨 Spotted on the way! No time for the car. Run!') : s.escort.npc === null ? t('🚨 Spotted on the way! The safehouse is burned. Run!') : t('🚨 Spotted on the way! The couch is off. Run!')); s.escort = null; r.path = []; }
        s.spotted = { hunter: h.id, t: s.t };
        // They know where you are now: no more looking under lids.
        s.comb = null; h.comb = undefined;
        const n = ((s.spots ??= {})[h.id] = (s.spots[h.id] ?? 0) + 1);
        if (rankOf(h) === ELITE_RANK && n >= SKILL_K.markedAfter) unlockSkill(s, h, 'marked');
        const why = spottedWhy(s), lead = h.lead ?? undefined, doing = doingNow(s);
        s.chase = { since: s.t, near: d, why, lead, doing };
        if (implant(s, 'smokegland') && !spent(s, 'smokegland', dayOf(s.t))) { spend(s, 'smokegland', dayOf(s.t)); dropSmoke(s, r.pos); toast(s, t('💨 Your smoke gland bursts. Vanish.')); }
        note(s, 'spotted', sawYou(lead, doing), { why, lead, near: Math.round(d), doing });
        // A chase can't last forever: they lose you in the crowd, sooner at low wanted levels.
        h.chaseStart = s.t;
        h.chaseUntil = s.t + CHASE_MINUTES * (1 + 0.5 * s.wanted);
        if (!huntersHere(s).some((o) => o !== h && o.mode === 'chase')) radioCall(s, h);
        burnOutfit(s, t('seen by a hunter'));
      }
      h.mode = 'chase';
      h.target = { ...to.at }; h.tz = to.z;
      h.giveUpAt = s.t + CHASE_SEARCH;
      s.calmSince = s.t;
      if (found) flush(s, h);
    } else if (h.mode === 'patrol' && h.suspicion >= 50 && sees) {
      h.mode = 'investigate';
      h.target = { ...r.pos }; h.tz = r.z ?? 0;
      h.repathAt = 0;
      h.giveUpAt = s.t + 45;
    }

    // Questioning: people who met you tell hunters where (unless they like you).
    if (h.mode !== 'chase' && onDuty(h))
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
    // At a ladder they take turns (onLadder.ts): in line, one after another, with room between them.
    let turn = checking(s, h) ? null : turnAt(s, h);
    if (checking(s, h)) h.path = [];
    else if (h.climb) {
      const on = hunterOnIt(s, h);
      if (on && !r.stun && heldUp(s, on)) { h.climb.t0 += dt; h.climb.until += dt; }
      if (s.t >= h.climb.until) { h.pos = { ...h.climb.to }; h.z = h.climb.z; h.climb = null; h.via = null; h.path = []; h.repathAt = 0; }
    } else if (h.via && turn === 'go') {
      h.climb = { from: { ...h.via.at }, to: { ...h.via.land }, z: h.via.z, t0: s.t, until: s.t + climbTime(storeysAt(roofs(s), h.via.z ? h.via.land : h.via.at) || 1, climber(s, h) ? ROOF.climb : ROOF.hunterClimb) };
      h.path = [];
    } else {
      if (h.mode === 'patrol') {
        if (hz(h)) { if (!turn && (!h.path.length || !h.via)) hunterGo(s, h, pick(s, patrol), 0); }
        else {
          // Something to do at the HQ or in the car comes before the streets (corp.ts).
          const own = corpGoal(s, h), end = h.path[h.path.length - 1];
          if (own === null) h.path = [];
          else if (own) { if (!end || dist(end, own) > 2) { h.via = null; goTo(g, h, own); } }
          else if (!h.path.length) { h.via = null; goTo(g, h, s.street ? patrolGoal(s, h) : pick(s, patrol)); }
        }
      } else if (h.target && (s.t >= h.repathAt || (!h.path.length && !turn))) {
        const cut = cutCorner(s, h, dt);
        hunterGo(s, h, cut ?? h.target, cut ? 0 : h.tz ?? 0);
        h.repathAt = s.t + (h.mode === 'chase' || h.prey !== undefined ? 1 : 5);
      }
      turn = turnAt(s, h);
      if (turn === 'wait') h.path = [];
      else if (turn === 'back') { const end = h.path[h.path.length - 1]; if (!end || dist(end, h.via!.at) < LINE.clear) h.path = besideLadder(s, h, hz(h) ? roofs(s).grid : g); }
    }
    const was = { ...h.pos };
    runHunterBreath(s, h, sees, sight, dt);
    const spd = (wornOut(h) ? BREAK.pace : 1) * (h.sprint ? SPRINT.hunter : 1) * (bare(s) && h.mode === 'chase' ? STREET.run : 1) * (h.tail ? TAIL.speed : atChasePace(s, h) ? (rules(s).pace / 100) * SPEED.chase * CHASE_RUN * (tr.includes('sprinter') ? 1.12 : 1) * readK(h, 'sprint') * (h.mode === 'chase' && buffOn(s, 'caltrops') ? JOKER_FX.caltrops.slow : 1) * (h.mode === 'chase' && implant(s, 'reflex') ? IMPLANT_FX.reflex.slow : 1) : h.mode === 'investigate' ? SPEED.investigate * (tr.includes('bloodhound') ? 1.25 : 1) : SPEED.patrol) * (1 + WANTED_BOOST.speed * s.wanted);
    if (!h.climb) {
      // Traffic: a hunter waits for a car crossing their way, then walks round it (CARS.hunterWait).
      const inWay = !hz(h) && h.path.length > 0 && !!s.traffic && !!vehicleAt(s.traffic, h.path[0], BODIES.car);
      if (inWay && (h.blocked ?? 0) < CARS.hunterWait) { h.blocked = (h.blocked ?? 0) + dt; h.progress = 0; }
      // Runners are solid to them (owner QA, Dec 2026): they stop at your side (a grab reaches from there) or step round.
      else if (!inWay && !hz(h)) walk(s, h, spd, dt, (p) => runnerAt(s, p));
      else { if (!inWay) h.blocked = 0; step(h, spd, dt); }
    }
    runNight(s, h, sees, was, dt);
    if (h.mode === 'chase' && s.chase) s.chase.near = Math.min(s.chase.near, dist(h.pos, r.pos));
    // Hiding in a dumpster only works out of sight: a hunter chasing you checks where you vanished.
    if (r.hiding && h.mode === 'chase' && !hz(h) && !h.climb && dist(h.pos, r.pos) <= GRAB_RANGE + 1) {
      s.result = { kind: 'caught', text: t('A hunter saw where you vanished and pulled you out of the dumpster.'), by: h.id };
      note(s, 'end', t('Pulled out of the dumpster'), { why: [t('hid while a hunter watched')], scene: catchScene(s) });
      if (speedCaught(s)) countFeat(s, 'speedhunts');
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
    // The operator runs after you as far as the door, no further: the desk can't stay empty.
    if (h.op && h.mode === 'chase' && !inHq(s, r.pos)) h.giveUpAt = Math.min(h.giveUpAt, s.t);
    const lost = h.mode === 'chase'
      ? !sees && (s.t >= h.giveUpAt || s.t >= h.chaseUntil)
      : !sees && (s.t >= h.giveUpAt || (!h.role && !h.tail && !h.comb && !h.lookIn && s.t >= (h.waitUntil ?? 0) && h.target && dist(h.pos, h.target) < 2 && !h.path.length));
    if (h.mode !== 'patrol' && lost && (h.mode === 'chase' || h.lookIn || !tryDoors(s, h))) {
      // Lost you: they calm down, so breaking line of sight is a real escape. Both of you keep running for a moment.
      const hunt = h.mode === 'chase' && !hz(h) ? huntHere(s) : null;
      if (h.mode === 'chase') {
        h.runUntil = s.t + CARRY.hunter;
        s.runOnUntil = Math.max(s.runOnUntil ?? 0, s.t + CARRY.runner);
        toast(s, hunt ? t('😮‍💨 Out of sight. They\'re searching.') : t('😮‍💨 You lost them.'));
        if (s.chase && !followed(s) && !huntersHere(s).some((o) => o !== h && o.mode === 'chase')) {
          sawHabit(s, onRoof(s) ? 'roofs' : r.hiding ? 'hiding' : inside(g.cellAt(r.pos)) ? 'indoors' : crowdLocals(s).length >= 2 ? 'crowd' : 'sprint');
          note(s, 'escaped', t('You lost them'), { near: Math.round(s.chase.near), mins: Math.round(s.t - s.chase.since) });
          const grade = gradeChase(s, s.chase.near, s.t - s.chase.since);
          countFeat(s, 'chases');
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
      if (!h.climb) h.via = null;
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

    // Face to face on a ladder nobody needs a second look.
    const rung = youOnIt(s), met = !!rung && !!h.climb;
    if (reach && !runnerHidden(s) && h.holds === undefined && s.t >= (h.reelUntil ?? 0) && (met || (h.mode === 'chase' && s.t >= h.chaseStart + GRAB_AFTER + skill(s, 'slip')) || r.look === 'hacker' || r.stun)) {
      if (shrugOff(s, h)) continue;
      s.result = { kind: 'caught', text: r.stun ? t('A drone zapped you on the roof, and a hunter climbed up to cuff you.') : met ? t('You ran into a hunter on the ladder.') : rung ? t('A hunter pulled you off the ladder.') : hz(h) ? t('A hunter climbed up after you and grabbed you on the roof.') : t('A corp hunter grabbed you.'), by: h.id };
      note(s, 'end', t('Grabbed'), { why: met && h.mode !== 'chase' ? [t('You ran into a hunter on the ladder.')] : r.look === 'hacker' && h.mode !== 'chase' ? [t('You walked right up to them in your hacker look.')] : s.chase?.why, lead: s.chase?.lead, scene: { ...catchScene(s), roof: hz(h) ? true : undefined } });
      if (speedCaught(s)) countFeat(s, 'speedhunts');
    }
  }
  r.did = undefined;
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
/** Sitting, relaxing or browsing, calm for a while: the heat cools faster. */
export const layingLow = (s: SimState) => !!s.runner.idle && s.t - s.runner.idle.since >= IDLE.calm && !inChase(s);
/** Walking into a road-out pocket, up to or past its sign, sets you off for the next district (no menu). */
/** How close (tiles) to the backdoor counts as stepping through it. */
export const BACKDOOR_REACH = 1.5;
/** Everything the backdoor asks for: the whole key, its district, and the hour it opens. */
export const canEscape = (s: SimState) => s.runner.clues >= shardsNeeded(s) && s.exit.d === s.d && exitOpen(s);
function escape(s: SimState) {
  s.result = { kind: 'win', text: bare(s) ? t('You walked out with the shard. Nobody looked twice.') : runDays(s) === 1 ? t('You slipped out of the city after a day.') : t('You slipped out of the city after {0} days.', runDays(s)) };
  note(s, 'end', t('Out through the backdoor'));
}
/** The backdoor needs no action press (owner, Dec 2026): once it can let you out, walking into it is the escape (at street level). */
function walkThrough(s: SimState) {
  const r = s.runner;
  if (s.escort || s.onboard || r.sleep || r.hiding || onRoof(s) || s.result || !canEscape(s) || dist(r.pos, s.exit.at) >= BACKDOOR_REACH) return;
  r.queue = []; r.path = [];
  escape(s);
}
/** The backdoor as you play: you find it by seeing it up close, and the last hours are counted out loud. */
function runDoor(s: SimState) {
  const r = s.runner, e = s.exit;
  // A run saved before the door had to be found: whoever had the key knew where it is, everybody else starts looking.
  if (!e.hint) { const had = doorLead(s) === 'found'; Object.assign(e, doorHint(s, e.at), { known: had, found: had }); }
  if (!e.found && e.d === s.d && !s.travel && !s.onboard && !r.hiding && !r.sleep && !onRoof(s) && dist(r.pos, e.at) <= DOOR_HUNT.seen && grid(s).lineOfSight(r.pos, e.at)) {
    e.known = e.found = true;
    note(s, 'door', t('Found the backdoor in {0}', CITY[e.d].name));
    earn(s, 'door', e.at);
    toast(s, t('🚪 You found the backdoor! It {0}.', doorWhen(s)), e.at);
  }
  const left = doorIn(s) / 60, call = DOOR_HUNT.call.find((h) => left <= h && left > h - 0.5 && (e.called ?? 99) > h);
  if (call === undefined) return;
  e.called = call;
  const when = t('opens in {0}', `${call}h`), at = CITY[e.d].name;
  toast(s, doorLead(s) === 'lost' ? t('🚪 The backdoor {0}. You still have to find it.', when) : t('🚪 The backdoor in {0} {1}.', at, when));
}
/** Could a jack-in here still lay a false trail (`exit.trail`)? You know the door, it is in another district, and the
 *  lockdown has not begun. */
export const canTrail = (s: SimState) => !!s.rpg && hasLoot(rules(s)) && !s.rpg.lockdown && doorLead(s) === 'found' && s.exit.d !== s.d && s.exit.trail !== s.d;
/** Shut in: a speedhunt is on, and no gatecrash.exe opens the way. */
export const shutIn = (s: SimState) => roadsShut(s) && !buffOn(s, 'gatecrash');
/** Why you can't leave, at most every half hour. */
function sayShut(s: SimState) {
  const sp = s.speed!;
  if (s.t < (sp.saidShut ?? 0)) return;
  sp.saidShut = s.t + 30;
  toast(s, t('🚧 No way out. Shut till {0}.', hhmm(sp.hunt!.until)));
}
function walkOut(s: SimState) {
  const r = s.runner;
  if (s.escort || s.onboard || r.sleep || r.current || r.hiding || s.result) return;
  const ga = gateAt(s.d, r.pos), to = ga && district(s).gates[ga.side];
  if (!ga || to === undefined || to === null) return;
  // The barrier stands across the mouth of the road: you stop in front of it.
  if (shutIn(s)) {
    r.pos = s.rPrev && !gateAt(s.d, s.rPrev) ? { ...s.rPrev } : grid(s).nearestWalkable(centre(gateStreet(ga.side, ga.lane)));
    r.queue = []; r.path = [];
    sayShut(s);
    return;
  }
  if (gateDepth(s.d, r.pos) < GATE_GO_DEPTH) return;
  r.queue = []; r.path = [];
  depart(s, 'walk', to, undefined, ga.lane);
}
/** Danger you can work out yourself (decision 209): a chase counts at once; a hunter's "?" (or a check you failed) once it
 *  has been up in your sight for `sign` game minutes; and it lasts `after` minutes longer. Nothing else: not a hunter
 *  close by, not one you can't see, not one after another hacker, not a check still under way. */
export const DANGER = { sign: 4, after: 12 };
export const inDanger = (s: SimState) => inChase(s) || s.t < (s.danger?.until ?? -1);
function runDanger(s: SimState) {
  const dg = (s.danger ??= { until: -1 }), r = s.runner, g = grid(s);
  if (inChase(s)) { dg.until = s.t + DANGER.after; dg.since = undefined; return; }
  const eye = eyesAt(s), inSight = (h: Hunter) => dist(h.pos, r.pos) <= VIEW && (onRoof(s) || hz(h) === 1 || g.lineOfSight(eye, h.pos));
  const sign = !r.hiding && huntersHere(s).some((h) => h.mode === 'investigate' && h.prey === undefined && inSight(h));
  if (!sign) { dg.since = undefined; return; }
  dg.since ??= s.t;
  if (s.t - dg.since >= DANGER.sign) dg.until = s.t + DANGER.after;
}
/** The street test's tick (street.ts): you, the city people, the hunters and the traffic; none of the rest runs. */
function tickStreet(s: SimState, dt: number) {
  runRunner(s, dt);
  walkThrough(s);
  if (!s.result) runStreet(s);
  if (s.result) return;
  runNpcs(s, dt);
  runHunters(s, dt);
  runWalkers(s, dt);
  runTraffic(s, dt);
  runBreath(s, dt);
}
/** What a chase that goes on in the next district needs from here (follow.ts). */
const FOLLOW_HOOKS: FollowHooks = { pace: chaseSpeed, sight: (s, h) => hunterSight(s, h) * dark(s), hunt: (s, h) => huntHere(s) ?? startHunt(s, h), smoke: smokedOut };
/** Who would come after you right now if you left from `at`, and how many minutes behind you (follow.ts). */
export const onYourHeels = (s: SimState, at?: Pos) => behindYou(s, FOLLOW_HOOKS, at);
/** Advance the world by `dt` game minutes (call in small slices). */
export function tick(s: SimState, dt: number) {
  if (s.result) return;
  s.t += dt;
  if (bare(s)) { tickStreet(s, dt); return; }
  if (s.street) runStreet(s);
  runNeeds(s, dt);
  runLeads(s);
  runSpread(s);
  // Every morning people have something to share again.
  const day = Math.floor((s.t - RESTOCK_HOUR * 60) / DAY);
  if (day > s.restockDay) { s.restockDay = day; for (const ps of s.people) for (const n of ps) n.stock = { ...n.stockMax }; collectLaundry(s); }
  runPing(s, dt);
  runSmoke(s);
  runJokerLive(s);
  runTrade(s);
  runRivals(s);
  if (rules(s).speed) runSpeedHunt(s, SPEED_HOOKS);
  runCorp(s, dt, CORP_HOOKS);
  runTrails(s);
  runFollow(s, s.rVel ?? { x: 0, y: 0 }, FOLLOW_HOOKS);
  if (s.travel) {
    const l = s.travel.loop;
    if (l && !l.boarded) checkBoarding(s);
    if (s.t >= s.travel.arrive) { if (l && !l.off && !l.caught) rideOn(s); else arrive(s); }
    return;
  }
  if (!s.scout) runGoal(s);
  runRooms(s);
  runRunner(s, dt);
  const r = s.runner, still = !r.path.length && !r.drive && !r.current;
  s.stillSince = still ? s.stillSince ?? s.t : undefined;
  runDoor(s);
  walkThrough(s);
  if (s.result) return;
  if (!s.travel) walkOut(s);
  if (s.travel) return;
  runNpcs(s, dt);
  runHunters(s, dt);
  runScout(s, dt);
  runDanger(s);
  runRoofHeat(s, dt);
  runBodies(s, dt, (h, prey, to) => { seeOff(s, h, to); followPrey(s, h, prey, to, s.t + TRAVEL_MIN.walk); });
  runWalkers(s, dt);
  runTraffic(s, dt);
  runBreath(s, dt);
  runRewards(s, dt);
}

// ---------- pings and jokers ----------
/** Custom Mode: how far apart pings on you are (1: as usual, Infinity: there are none). */
const pingPace = (s: SimState) => { const c = rules(s); return c.pings ? c.pingHours * 60 / PING.every : Infinity; };
/** The corp's scanners are split across every hacker still free: each one left delays your next ping by `RIVALS.split` min. */
export const pingEvery = (s: SimState) => pingPace(s) * Math.max(PING.least, PING.every - PING.perDay * (dayOf(s.t) - 1) - PING.perStar * s.wanted + RIVALS.split * rivalsLeft(s).length + skill(s, 'noise') + (hasSet(s, 'tech', 4) ? 30 : 0) - (s.rpg?.lockdown ? LOCKDOWN.ping : 0));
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
  if (who && who !== n) toast(s, rank === BOSS && !here ? t('📻 Boss {0}, your nemesis, radios in from {1}: "{2}"', n.name, whence(n), tip.plan) : '', who.pos, { kind: 'hunter', id: who.id }, rank === BOSS ? t('📻 Copy, boss.') : t('📻 Copy, {0}.', n.name));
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
/** One scan for you, `radius` tiles wide: the circle it draws (`at`, `r`) in the district you are in, after cover, stars, the
 *  corps' skills and your gear. Your decoy, Ghost echo and Signal jammer send it somewhere else (`truth`: what it locked onto). */
function locate(s: SimState, radius: number) {
  const r = s.runner, p = s.ping;
  // On a trip the ping hits where you left from; under a roof or in a dumpster it's vaguer.
  const d = s.travel ? s.travel.from : s.d;
  const covered = !!s.stay || r.sleep?.quality === 'couch' || r.hiding || (!s.travel && (inDen(s) || (!onRoof(s) && inside(grid(s).cellAt(r.pos)))));
  const R = Math.max(PING.minRadius, radius * (1 - PING.shrinkPerStar * s.wanted)) * (covered ? PING.coveredMul : 1) * (corpHas(s, 'uplink') ? SKILL_K.uplink : 1) * (1 + skill(s, 'smear'));
  // 🎭 Ghost echo: every other ping locks onto a copy of you somewhere else in the district.
  if (s.rpg && implant(s, 'echo') && !(p.decoy && p.decoy.d === d) && (s.rpg.pings = (s.rpg.pings ?? 0) + 1) % 2 === 0) p.decoy = { d, at: echoSpot(s, d, r.pos) };
  const jammed = !p.decoy && s.perks.includes('jammer') && s.jamDay !== dayOf(s.t);
  if (jammed) { s.jamDay = dayOf(s.t); p.decoy = { d, at: echoSpot(s, d, r.pos) }; }
  const truth = p.decoy && p.decoy.d === d ? p.decoy.at : r.pos;
  const decoyed = !!(p.decoy && p.decoy.d === d);
  p.decoy = null;
  // One that was fooled says nothing about where you are.
  if (!decoyed) p.hit = p.hit?.d === d && dist(p.hit.at, r.pos) <= IMPLANT_FX.camo.spot ? { ...p.hit, n: p.hit.n + 1 } : { d, at: { ...r.pos }, n: 1 };
  if (!decoyed && p.hit!.n === 2 && implant(s, 'camo')) toast(s, t('🫣 Pinged twice here. Your optic camo is off until you leave this spot.'));
  const a = rand(s) * Math.PI * 2, k = rand(s) * R * PING.blur;
  const at = CITY[d].grid.nearestWalkable({ x: truth.x + Math.cos(a) * k, y: truth.y + Math.sin(a) * k });
  if (decoyed) {
    // The hunters stay calm a while after the decoy: the burner only starts recharging once that's over.
    const calm = s.t + JOKER_TIME.decoyCalm * jokerDayK(s, 'decoy');
    if (s.jokerLive?.decoy !== undefined) s.jokerLive.decoy = calm;
    for (const h of s.hunters.filter((x) => x.district === d)) { h.suspicion = 0; h.blindUntil = Math.max(h.blindUntil, calm); }
  }
  return { d, at, r: R, truth: { ...truth }, covered, jammed, decoyed };
}
/** What corp.ts needs of the sim: hunters walking off and turning up, and what they make of you from their car. */
const CORP_HOOKS: CorpHooks = {
  leave: seeOff,
  enter: (s, h, from) => {
    const walk = stepIn(s, h, wayIn(s.d, from, Math.floor(s.t + h.id) % 3));
    if (walk) return walk;
    const out = district(s).streets.filter((p) => clearOf(s, p)), all = out.length ? out : district(s).streets;
    return { ...all[Math.floor(hash3(s.rng0 % 100003, Math.floor(s.t), 1700 + h.id) * all.length)] };
  },
  odd: (s, v) => {
    const r = s.runner, acts = actsNow(s).filter((a) => a !== 'walk' && a !== 'stand');
    if (!acts.length || runnerHidden(s) || s.onboard) return 0;
    const d = dist(v.pos, r.pos), a = Math.atan2(r.pos.y - v.pos.y, r.pos.x - v.pos.x) - v.dir;
    // Behind them or beside them they see nothing; at night their headlights light up what is right ahead.
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > CAR_EYE.half) return 0;
    const k = coverK(s) * (nightK(s.t) > 0 && d > CAR_EYE.zones[1] ? lightRange(lightAt(s, r.pos)) : 1), z = zoneAt(CAR_EYE.zones.map((e) => e * k) as unknown as Zones, d);
    return z !== null && !smokedOut(s, v.pos, r.pos) && eyesOn(s, v.pos, 0, d + 1) ? rateNow(s, acts, z, 'regular') : 0;
  },
};
/** What the speedhunt needs from here (speedHunt.ts). */
const SPEED_HOOKS: SpeedHooks = {
  locate: (s, radius): Fix | null => {
    if (offGridAt(s, s.t)) return null;
    const f = locate(s, radius);
    return { d: f.d, at: f.at, r: f.r, fooled: f.jammed ? 'jammer' : f.decoyed ? 'decoy' : undefined, ...(f.decoyed ? { decoy: { ...f.truth } } : null) };
  },
  callOver: (s, d, at, n, until) => callOver(s, d, at, n, until).length,
  comb: startComb,
  hears: (s) => hearsRadio(s),
  stopLift: (s) => {
    if (s.escort?.lift === undefined && s.goal?.lift === undefined) return;
    if (s.escort?.lift !== undefined) s.escort = null;
    if (s.goal?.lift !== undefined) s.goal = null;
    s.runner.path = [];
    toast(s, t('🚗 The roads are shut. The lift is off.'));
  },
};
/** A hunter who goes where your last pings point. */
const AHEAD = localize(['📻 They keep going one way. I\'ll wait ahead.', '📻 Same direction again. Cutting them off.']);
function runPing(s: SimState, dt: number) {
  const p = s.ping;
  if (!rules(s).pings) return;
  // The scanners are busy with the speedhunt: the sweep of the whole city waits, and goes on after it.
  if (huntOn(s)) { p.next += dt; p.held = (p.held ?? 0) + dt; return; }
  // A new wanted star brings the next ping closer.
  p.next = Math.min(p.next, Math.max(p.last?.t ?? s.setup.startAt ?? START, p.skipped ?? 0) + (p.held ?? 0) + pingEvery(s));
  const offGrid = offGridAt(s, p.next);
  if (!p.warned && s.t >= p.next - PING.warn) { p.warned = true; if (!offGrid) toast(s, t('📡 Ping in {0} min.', PING.warn)); }
  if (s.t < p.next) return;
  p.held = 0;
  if (offGrid) {
    // Regeneration: the sweep runs, and finds nothing.
    p.skipped = s.t; p.next = s.t + pingEvery(s); p.warned = false;
    note(s, 'ping', t('Ping came up empty: you were off the grid'));
    toast(s, t('🔋 The ping sweeps the city and finds nothing. You\'re off the grid.'));
    return;
  }
  const r = s.runner;
  const { d, at, r: R, truth, covered, jammed, decoyed } = locate(s, PING.radius);
  p.last = { d, at, r: R, t: s.t, ...(decoyed ? { decoy: { ...truth } } : null), ...(jammed ? { jammed } : null) };
  p.trail = joinTrail(p.trail, p.last);
  p.next = s.t + pingEvery(s);
  p.warned = false;
  countFeat(s, 'pings');
  const hs = s.hunters.filter((h) => h.district === d && onDuty(h) && h.mode !== 'chase').sort((x, y) => dist(x.pos, at) - dist(y.pos, at)).slice(0, PING.hunters);
  // A bloodhound nemesis always answers.
  const hound = s.hunters.find((h) => h.district === d && onDuty(h) && h.mode !== 'chase' && h.nemesis?.traits.includes('bloodhound'));
  // To search a block two are enough (comb.ts): then the bloodhound takes the second one's place.
  if (hound && !hs.includes(hound)) { if (d === s.d && !s.travel && closePings(p.trail)) hs.length = Math.min(hs.length, PING.hunters - 1); hs.push(hound); }
  // The search ends at the next ping (decision 176): its hunters are free for the ping or back on patrol.
  if (s.hunt?.d === d) s.hunt = null;
  for (const h of hs) {
    h.mode = 'investigate'; h.role = undefined;
    h.target = CITY[d].grid.nearestWalkable({ x: at.x + (rand(s) - 0.5) * R, y: at.y + (rand(s) - 0.5) * R });
    h.repathAt = 0;
    h.giveUpAt = s.t + PING.search;
    h.lead = decoyed ? null : 'a ping';
  }
  // Close to the last one: they take it you are there, look at everyone and check every hiding place (comb.ts).
  const comb = d === s.d && startComb(s, hs, decoyed ? null : COMB_LEAD);
  // Your last pings point one way: one of them waits further along it (trail.ts).
  const ahead = !comb && hs.length > 1 ? waitAhead(p.trail) : null;
  if (ahead) {
    const h = hs.reduce((a, b) => (dist(b.pos, ahead) < dist(a.pos, ahead) ? b : a));
    h.target = ahead;
    if (d === s.d && !s.travel) toast(s, '', h.pos, { kind: 'hunter', id: h.id }, line(s, h, AHEAD));
  }
  if (!decoyed) {
    // What the ping tells them about how you hide (owner QA, Dec 2026).
    if (!s.travel) sawHabit(s, onRoof(s) ? 'roofs' : r.hiding ? 'hiding' : covered ? 'indoors' : crowdLocals(s).length >= 2 ? 'crowd' : 'sprint');
    else sawHabit(s, 'transit');
    if (!comb) nemesisRead(s, d, at, R, hs);
  }
  note(s, 'ping', jammed ? t('Your jammer sent the ping to the wrong street') : decoyed ? t('Ping hit your decoy') : t('Ping{0}: {1} hunter{2} sent', covered ? t(' (under cover, vague)') : '', hs.length, hs.length === 1 ? '' : 's'), { d });
  toast(s, jammed ? t('📡 PING! Your jammer sends it to the wrong street.') : decoyed ? t('📡 PING! It hits your 🎭 decoy.')
    : shelterBed(s) ? t('📡 PING! The walls blur it. {0} hunter{1} sent. They may look in here.', hs.length, hs.length === 1 ? '' : 's')
    : s.stay || r.sleep?.quality === 'couch' ? t('📡 PING! The walls blur it. {0} hunter{1} search outside; you\'re safe in here.', hs.length, hs.length === 1 ? '' : 's')
    : comb ? t('📡 PING! Same block as the last one. {0} hunter{1} will look at everyone and into every hiding spot.', hs.length, hs.length === 1 ? '' : 's')
    : t('📡 PING! {0} hunter{1} closing in on where you were.', hs.length, hs.length === 1 ? '' : 's'));
}
export const deckFull = (s: SimState) => s.jokers.length >= handSize(s);
/** Take `j` from the draft. With a full deck it needs `drop`, the place of the old hack it replaces; without one nothing happens. */
export function pickJoker(s: SimState, j: Joker, drop?: number) {
  if (!s.draft?.includes(j)) return;
  if (!deckFull(s)) s.jokers.push(j);
  else if (drop !== undefined && s.jokers[drop]) s.jokers[drop] = j;
  else return;
  s.draft = null;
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
/** The hacks a run hands out: no forged ticket for somebody with a pass, or in a city without trains. */
export const hacksOnOffer = (s: SimState): Joker[] => hackPool(s.setup).filter((j) => j !== 'ticket' || (!s.perks.includes('transit') && metroRing().length > 1));
/** Leave the draft: no new hack, the deck stays as it is. */
export function skipDraft(s: SimState) { s.draft = null; }
/** Hunters flash.exe would blind here and now, and locals gift.exe would reach. */
const flashable = (s: SimState) => huntersHere(s).filter((h) => dist(h.pos, s.runner.pos) <= JOKER_FX.flashbang.range && hz(h) === (s.runner.z ?? 0));
const giftable = (s: SimState) => s.npcs.filter((n) => n && dist(n.pos, s.runner.pos) <= JOKER_FX.gift.range);
/** Why running this hack now would do nothing at all, or null: it is refused with the reason and stays on your deck. */
function uselessNow(s: SimState, j: Joker): string | null {
  const gear = s.runner.look === 'hacker';
  // Sitting down with a hunter after you is no plan.
  if (j === 'scout' && s.scout) return t('🚁 Your drone is up already.');
  if (j === 'scout' && inChase(s)) return t('🚁 Not with a hunter after you. Lose them first.');
  if (j === 'flashbang' && !flashable(s).length) return t('💥 No hunter is close enough to blind. You keep it.');
  if (j === 'blackout' && !blackoutWorks(s)) return t('🌑 The sun is up: no lights to kill. You keep it.');
  if (j === 'gift' && !giftable(s).length) return t('🎁 Nobody nearby to send a song to. You keep it.');
  if (SPEED_JOKERS.includes(j) && !huntOn(s)) return t('🚧 Only works in a speedhunt. You keep it.');
  if (j === 'gatecrash' && !roadsShut(s)) return t('🚧 The roads are open. You keep it.');
  if (j === 'scapegoat' && s.speed!.hunt!.target === 'you' && !blameable(s).length) return t('🎯 No other hacker is left to blame. You keep it.');
  if (j === 'jacket' && gear) return t('🧥 In any colour it\'s still hacker gear. Swap clothes first.');
  if (j === 'ticket' && s.perks.includes('transit')) return t('🚇 Your Cloned pass opens every barrier already. You keep it.');
  if (j === 'ticket' && metroRing().length < 2) return t('🚇 No trains run in this city. You keep it.');
  if (j === 'mask' && gear) return t('👁 No use in hacker gear: put on a disguise first.');
  return null;
}
/** Real seconds a hack takes to upload before it runs, at any game speed (owner, Dec 2026). */
export const UPLOAD_SEC = 5;
/** Upload these hacks one after another, in this order, instead of whatever was queued. The one already on its way keeps
 *  its progress if it still comes first; an empty list stops the upload. */
export function queueUpload(s: SimState, list: readonly Joker[]) {
  const left = s.upload?.queue[0] === list[0] ? s.upload?.left : undefined;
  s.upload = list.length ? { queue: [...list], left: left ?? UPLOAD_SEC } : undefined;
}
/** `sec` real seconds of upload: the hack that lands runs at once and is returned. It waits while you can't act (on a trip,
 *  asleep behind a door, stunned). A hack that left the deck is skipped, and so is one that has no use whatever the next
 *  seconds bring; one that needs somebody near is only judged when it lands. */
export function runUpload(s: SimState, sec: number): Joker | null {
  const up = s.upload;
  if (!up || s.result || inputLocked(s)) return null;
  const next = () => { up.queue.shift(); up.left = UPLOAD_SEC; if (!up.queue.length) s.upload = undefined; };
  const j = up.queue[0];
  if (!s.jokers.includes(j) || jokerWait(s, j) > 0) { next(); return null; }
  if (up.left === UPLOAD_SEC && j !== 'flashbang' && j !== 'gift') {
    const no = uselessNow(s, j);
    if (no) { toast(s, no); next(); return null; }
  }
  up.left -= sec;
  if (up.left > 0) return null;
  next();
  return useJoker(s, s.jokers.indexOf(j)) ? j : null;
}
/** Run a hack now. False when it is refused and stays on your deck. */
export function useJoker(s: SimState, i: number): boolean {
  const j = s.jokers[i];
  if (!j || inputLocked(s) || s.result || jokerWait(s, j) > 0) return false;
  const r = s.runner;
  const no = uselessNow(s, j);
  if (no) { toast(s, no); return false; }
  note(s, 'joker', t('Ran {0} {1}', JOKER_INFO[j].icon, JOKER_INFO[j].name));
  if (j === 'reveal') {
    // You tap their radios: every hunter here shows on screen for a while. Nobody's orders change.
    const mins = Math.round(JOKER_TIME.reveal * jokerDayK(s, 'reveal'));
    s.revealUntil = Math.max(s.revealUntil, s.t + mins);
    const n = huntersHere(s).length;
    toast(s, t('📡 Radios tapped for {0} min.', mins));
  }
  if (j === 'safehouse') {
    if (traversal(s)) { toast(s, t('🪜 Not while you hang there. Get off first.')); return false; }
    const g = grid(s), here = cellOf(r.pos);
    const blocks = (p: Pos) => { const c = cellOf(p); return (Math.abs(c.x - here.x) + Math.abs(c.y - here.y)) / 3; };
    const homes = g.spots('H');
    const ring = homes.filter((h) => blocks(h) >= SAFEHOUSE_BLOCKS[0] && blocks(h) <= SAFEHOUSE_BLOCKS[1]);
    const pool = ring.length ? ring : homes.slice().sort((a, b) => Math.abs(blocks(a) - 2) - Math.abs(blocks(b) - 2)).slice(0, 3);
    if (!pool.length) { toast(s, t('🏠 No safehouse in this district. Try another one.')); return false; }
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
  if (j === 'blackout') { s.blackoutUntil = s.t + JOKER_TIME.blackout; toast(s, t('🌑 Blackout! Streetlights die. For {0} min only flashlights can light you up.', JOKER_TIME.blackout)); }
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
    if (!c && doorLead(s) !== 'found') { Object.assign(s.exit, { hint: { ...s.exit.at }, r: 4, known: true }); toast(s, s.exit.d === s.d ? t('📶 No shards left, so it traced the 🚪 backdoor: it is close.') : t('📶 No shards left, so it traced the 🚪 backdoor: it is in {0}.', CITY[s.exit.d].name)); }
    else if (!c) { toast(s, t('📶 No shard signals left to trace.')); }
    else { c.hint = { ...c.at }; c.r = 4; if (!c.known) { c.known = true; note(s, 'rumour', t('Traced a shard signal in {0}', CITY[c.d].name)); } toast(s, c.d === s.d ? t('📶 Signal locked: the dead drop is close.') : t('📶 Signal locked: a dead drop in {0}.', CITY[c.d].name)); }
    // The sweep also picks up hunters' radios for a while.
    s.revealUntil = Math.max(s.revealUntil, s.t + JOKER_TIME.scanReveal * jokerDayK(s, 'scan'));
  }
  playNewJoker(s, j);
  countFeat(s, 'hacks');
  markHackFx(s, j);
  // Burner phone: you keep it, and it recharges once its effect is over (owner QA, Dec 2026).
  if (hacksRecharge(s)) {
    const end = jokerEffectEnd(s, j);
    if (end > s.t || jokerHolds(s, j)) (s.jokerLive ??= {})[j] = Math.max(end, s.t);
    s.jokerReady[j] = Math.max(end, s.t) + PERK_TUNING.jokerRecharge;
  }
  else if (s.rpg && rpgRand(s.rpg) < skill(s, 'mirror')) toast(s, t('💽 Mirror RAM kept a copy of {0}.', JOKER_INFO[j].name));
  else s.jokers.splice(i, 1);
  return true;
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
    case 'adrenaline': r.winded = r.dry = false; r.breath = breathMax(s); toast(s, t('💉 adrenal.exe fires your implant. Run, and don\'t stop.')); break;
    case 'flashbang': {
      const near = flashable(s);
      for (const h of near) {
        if (h.mode === 'chase') { h.mode = 'investigate'; h.target = { ...h.pos }; h.repathAt = 0; h.giveUpAt = s.t + 20; }
        h.suspicion = 0; h.tail = undefined; h.blindUntil = Math.max(h.blindUntil, s.t + JOKER_FX.flashbang.blind);
      }
      toast(s, t('💥 Every lamp near you strobes. {0} hunter{1} blinded.', near.length, near.length === 1 ? '' : 's'));
      break;
    }
    case 'caltrops': toast(s, t('📍 snare.exe: doors, bollards and crossings jam in front of anyone chasing you.')); break;
    case 'scanner': toast(s, t('📻 Scanner on. You can hear the hunters\' radio.')); break;
    case 'rations': r.needs.thirst = 100; eat(s, 100); toast(s, t('🥫 A delivery drone drops a ration pack. You wolf it down.')); break;
    case 'pills': r.needs.energy = 100; toast(s, t('💊 wake.exe floods your implant. Wide awake.')); break;
    case 'binmap': toast(s, t('🗑 scrapmap.exe: you know which bins the restaurants just filled.')); break;
    case 'stash': loot(s, 1); break;
    case 'silver': toast(s, t('💬 charm.exe whispers the right words in your ear.')); break;
    case 'gift': {
      const near = giftable(s);
      for (const n of near) {
        n.snubUntil = 0; n.suspiciousUntil = 0; n.hostileUntil = 0;
        if (!n.loyal && !n.informant) n.affinity = Math.min(2, n.affinity + 1);
      }
      toast(s, near.length === 1 ? t('🎁 A free song lands on the one phone near you: a local warms to you.') : t('🎁 A free song lands on every phone near you: {0} locals warm to you.', near.length));
      break;
    }
    case 'badge': s.callWarn = null; toast(s, t('🎫 Your ID now reads "press". Locals leave you be.')); break;
    case 'coffee': if (s.talk) { s.talk.patience += JOKER_FX.coffee.patience; if (s.talk.max !== undefined) s.talk.max += JOKER_FX.coffee.patience; } toast(s, t('☕ A round of coffee on the café\'s tab. Everyone has time for you.')); break;
    case 'jacket': s.knownLook = null; deed(s, 'change'); toast(s, t('🧥 Your clothes shift colour: the description they have is useless.')); break;
    case 'mask': toast(s, t('👁 facejam.exe on. Cameras and eyes slide off you.')); break;
    case 'scout': launchScout(s); break;
    case 'ticket': toast(s, t('🚇 ticket.exe forges a day ticket. Every barrier opens for you.')); break;
    case 'coldtrail':
      s.wanted = 0; s.calmSince = s.t;
      for (const h of huntersHere(s)) { h.suspicion = 0; h.tail = undefined; }
      toast(s, t('🧊 The trail goes cold. Nobody is looking for you in particular.'));
      break;
    case 'gloves': toast(s, t('🧤 grip.exe: your hands find every hold.')); break;
    case 'dronejam': if (s.roof) { s.roof.time = 0; s.roof.warned = false; } toast(s, t('🛸 Drone jammer on. The sky is clear.')); break;
    case 'springs': r.winded = r.dry = false; toast(s, t('👟 stride.exe tunes your breathing.')); break;
    case 'datatape': if (s.rpg) gainXp(s, Math.round(levelNeed(s.rpg.level) * JOKER_FX.datatape.level)); toast(s, t('📼 A corp data dump. You learn a lot.')); break;
    case 'gatecrash': toast(s, t('🛂 gatecrash.exe: the roadblocks take you for one of theirs. Go.')); break;
    case 'scapegoat': {
      const { name, wasYou } = blameSomeone(s)!;
      toast(s, wasYou ? t('🎯 It was after you. Now the speedhunt is after {0}.', name) : t('🎯 It was never after you. The speedhunt is after {0}.', name));
      break;
    }
    case 'focus': toast(s, t('🧠 focus.exe: everything you do teaches you twice as much.')); break;
    case 'coin': toast(s, t('🍀 rng.exe rigs the dice in your favour.')); break;
    case 'implant': if (s.rpg) { s.rpg.picks++; s.rpg.boost = (s.rpg.boost ?? 0) + 1; } toast(s, t('💠 proto.exe unlocks a prototype implant. Pick one: epic or better.')); break;
  }
}
// ---------- the scout drone (🚁, decision 228) ----------
export type Scout = { at: Pos; v: Pos; push: Pos | null; to: Pos | null };
/** You sit down where you are (in a dumpster you stay in it) and the drone goes up. */
function launchScout(s: SimState) {
  const r = s.runner;
  if (r.sleep) wake(s, t('You got up.'));
  if (r.idle) r.idle = null;
  pauseEscort(s); leaveFlow(s); s.talk = null;
  r.queue = []; r.current = null; r.path = []; r.drive = null; r.progress = 0; r.peek = null;
  s.scout = { at: { ...r.pos }, v: { x: 0, y: 0 }, push: null, to: null };
  toast(s, t('🚁 Drone up. Steer it like you walk.'));
}
/** Push the drone the way `v` points (tiles; its length 0..1 is how hard); null lets go and it hovers. */
export function flyScout(s: SimState, v: Pos | null) {
  const d = s.scout;
  if (!d) return;
  d.push = v && Math.hypot(v.x, v.y) > 1e-3 ? { ...v } : null;
  if (d.push) d.to = null;
}
/** Send the drone over a spot. */
export function sendScout(s: SimState, to: Pos) { if (s.scout) { s.scout.to = { ...to }; s.scout.push = null; } }
/** The drone is back and you are on your feet: its time is up, you called it in, or you had to run. */
export function landScout(s: SimState, why = t('🚁 Drone back. You get up.')) {
  if (!s.scout) return;
  s.scout = null;
  if (s.buffs) delete s.buffs.scout;
  if (s.hackFx?.scout) s.hackFx.scout.until = s.t;
  // Burner deck: the recharge starts now, not when the 30 seconds would have been over.
  if (s.jokerLive?.scout !== undefined) s.jokerLive.scout = s.t;
  if (why) toast(s, why);
}
function runScout(s: SimState, dt: number) {
  const d = s.scout, r = s.runner;
  if (!d) return;
  // The run is over: the ending is about you, not about where the drone was.
  if (s.result) { landScout(s, ''); return; }
  if (inChase(s)) { landScout(s, t('🚁 They found you! You drop the drone and jump up.')); return; }
  // Time up, stunned, or anything that gets you moving.
  if (!buffOn(s, 'scout') || r.stun || r.sleep || r.queue.length || r.current || r.path.length || r.drive) { landScout(s); return; }
  const g = grid(s), K = JOKER_FX.scout;
  let want = d.push;
  if (d.to) {
    const x = d.to.x - d.at.x, y = d.to.y - d.at.y, l = Math.hypot(x, y);
    // It slows down over the last few tiles, so it stops over the spot.
    if (l < 0.5) d.to = null; else { const k = Math.min(1, l / (K.speed * K.ease * 2)); want = { x: (x / l) * k, y: (y / l) * k }; }
  }
  const e = 1 - Math.exp(-dt / K.ease), l = Math.max(1, want ? Math.hypot(want.x, want.y) : 1);
  d.v = { x: d.v.x + (((want?.x ?? 0) / l) * K.speed - d.v.x) * e, y: d.v.y + (((want?.y ?? 0) / l) * K.speed - d.v.y) * e };
  d.at = { x: Math.max(0, Math.min(g.W - 1, d.at.x + d.v.x * dt)), y: Math.max(0, Math.min(g.H - 1, d.at.y + d.v.y * dt)) };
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
/** Is this hunter in your sight? As far off as they could see you: nobody watches you from where you can't see them. */
export function seesHunter(s: SimState, h: Hunter): boolean {
  return !s.travel && !runnerHidden(s) && eyesOn(s, h.pos, hz(h), HUNTER_VIEW, eyesAt(s));
}
/** From a roof you see who is near, and as far as the view goes from up there (roofs.ts `overlook`). */
function fromRoof(s: SimState): { has(k: number): boolean } {
  const R = roofs(s), near = roofFov(R, grid(s), s.runner.pos), far = overlook(R, s.runner.pos, storeysAt(R, s.runner.pos)), W = grid(s).W, half = SCALE / 2;
  return { has: (k) => near.has(k) || far[Math.floor(Math.floor(k / W) / half) * R.CW * 2 + Math.floor((k % W) / half)] > 0 };
}
/** What you see: from the street, from a roof, and with the scout drone up also everything round it, as from a roof. */
export function sees(s: SimState): { has(k: number): boolean } {
  const own = onRoof(s) ? fromRoof(s) : grid(s).fov(eyesAt(s));
  if (!s.scout) return own;
  const air = roofFov(roofs(s), grid(s), s.scout.at);
  return { has: (k) => air.has(k) || own.has(k) };
}

// ---------- the reward layer's rules that touch the world (decision 170) ----------
/** Chance a search turns up a find on top of what it always gives. */
export const LOOT = { bin: 0.25, clothes: 0.3 };
const LOOT_TEXT = ['🥤', '🧥', CAT.joker.emoji, '💎'];
/** What a find rolls. Custom Mode: no hack in a run without hacks, no pick without XP, nothing to eat without needs; null when
 *  there is nothing left to find. */
function lootTier(s: SimState, min: Rarity): Rarity | null {
  const c = rules(s), told = !!s.knownLook && s.knownLook === s.runner.look, small: Rarity | null = c.needs ? 0 : told ? 1 : null;
  if (!hasLoot(c)) return small;
  let k = rollRarity(s, implant(s, 'midas') ? (Math.max(1, min) as Rarity) : min);
  if (k === 3 && !c.xp) k = 2;
  if (k === 2 && !c.hacks) k = 1;
  if (k === 0 && !c.needs) k = 1;
  return k === 1 && !c.xp && !told ? small : k;
}
/** Roll a find and hand it over: common tops up your lowest need, rare wipes the hunters' description of you, epic is a
 *  joker, legendary a skill pick that offers epic or better. `min` is the lowest tier it can be. A tier this run is played
 *  without comes down to the next one it has (`lootTier`). */
export function loot(s: SimState, min: Rarity = 0, at?: Pos): Rarity {
  const rp = s.rpg, r = s.runner;
  if (!rp) return 0;
  const tier = lootTier(s, min);
  if (tier === null) return 0;
  rp.stats.loot[tier]++;
  let text: string;
  if (tier === 0) {
    const k = (Object.keys(r.needs) as Need[]).sort((a, b) => r.needs[a] - r.needs[b])[0];
    r.needs[k] = Math.min(100, r.needs[k] + 25);
    text = { thirst: t('🥤 A sealed bottle of water.'), hunger: t('🍫 An unopened snack bar.'), energy: t('⚡ A can of energy drink.') }[k];
  } else if (tier === 1) {
    if (s.knownLook && s.knownLook === r.look) { s.knownLook = null; text = t('🧥 A clean jacket. The description they have is useless now.'); }
    else { earn(s, 'tape', at); text = t('📼 A corp data tape. Worth knowing.'); }
  } else if (tier === 2) {
    if (s.jokers.length < handSize(s)) { const j = drawJokers(hacksOnOffer(s), 1, Math.pow(LUCK_STEP, luck(s)), () => rpgRand(rp))[0]; s.jokers.push(j); text = t('{0} {1} {2}, still on its stick.', CAT.joker.emoji, JOKER_INFO[j].icon, JOKER_INFO[j].name); }
    else { earn(s, 'sell', at); text = t('{0} A {1}, but your {2} is full.', CAT.joker.emoji, CAT.joker.one, DECK.one); }
  } else {
    rp.picks++; rp.boost = (rp.boost ?? 0) + 1;
    rp.leveledAt = s.t; // the pick counts as a level-up: the XP below can't land another on top
    earn(s, 'proto', at);
    text = t('💎 A prototype {0}. Your next pick is epic or better.', CAT.skill.one);
  }
  rfx(s, { kind: 'loot', tier, text: LOOT_TEXT[tier], at: { ...(at ?? r.pos) } });
  toast(s, text);
  return tier;
}
function maybeLoot(s: SimState, chance: number) {
  if (s.rpg && rpgRand(s.rpg) < chance) loot(s);
}

/** Jack into a corp junction box (the phone booths) in three steps of about 3 s: a rumour if you're lucky, a find of rare
 *  or better, then the full XP and a ping on your block. Leave after any of them with what you have (decision 209). */
export const JACK = { ping: 6, rumour: 0.5, steps: 3 };
function jackIn(s: SimState, at: Pos, step: number) {
  const rp = s.rpg;
  if (!rp || !hasLoot(rules(s))) return;
  if (step === 1) {
    const c = rpgRand(rp) < JACK.rumour && leadsLeft(s) ? hearRumour(s) : null;
    toast(s, c?.door ? t('📟 The box leaks a way out: the 🚪 backdoor is {0}.', whereRumour(s, c)) : c ? t('📟 The box leaks a 📶 shard signal {0}.', c.d === s.d ? t('right here') : t('in {0}', CITY[c.d].name)) : t('📟 You are in. The good stuff sits deeper.'));
    return;
  }
  if (step === 2) { loot(s, 1, at); return; }
  countFeat(s, 'jacks');
  earn(s, 'jack', at); bump(s, 'jack');
  if (canTrail(s)) { s.exit.trail = s.d; note(s, 'joker', t('Left a false trail in {0}', CITY[s.d].name)); toast(s, t('🎭 False trail laid. When the backdoor opens, the corp searches {0}.', CITY[s.d].name)); }
  if (hasSet(s, 'tech', 4) || !rules(s).pings) toast(s, t('📟 In and out. No trace on the line.'));
  else { s.ping.next = Math.min(s.ping.next, s.t + JACK.ping); s.ping.warned = true; toast(s, t('📟 The box trips an alarm. The ping comes right away: move.')); }
}

// ---------- the fixer ----------
/** One trade a day per district. */
export const dealt = (s: SimState) => (s.rpg?.deals?.[s.d] ?? -1) >= dayOf(s.t);
function pickFixers(s: SimState) {
  const rp = s.rpg!;
  rp.fixers = {};
  if (!rules(s).hacks) return;
  for (const [d, ps] of s.people.entries()) {
    const pool = ps.filter((n) => n && n.role === 'local' && !n.staff && !n.contact && !n.informant);
    if (!pool.length) continue;
    const n = pool[Math.floor(rpgRand(rp) * pool.length)];
    n.fixer = true; rp.fixers[d] = n.id;
  }
}
/** Can this hack change hands: a burner phone's hack that still runs or recharges can't. */
export const tradeable = (s: SimState, i: number) => !!s.jokers[i] && !jokerRunning(s, s.jokers[i]) && jokerWait(s, s.jokers[i]) <= 0;
export const canTrade = (s: SimState) => s.jokers.some((_, i) => tradeable(s, i));
/** The fixer holds out a hand. Which hack goes is yours to choose (`tradeHack`); walking off costs nothing. */
function offerTrade(s: SimState, n: Npc) {
  if (!s.rpg || !n.fixer || dealt(s)) return;
  if (canTrade(s)) s.trade = { npc: n.id };
  else toast(s, t('🕶️ No hack, no deal.'), n.pos, { kind: 'npc', id: n.id }, t('Bring me something that runs.'));
}
/** How far you can stray before the hand is gone (tiles). */
const TRADE_REACH = 6;
/** An open offer ends when a chase starts, you leave or the day's trade is gone. One already rolled waits for you. */
function runTrade(s: SimState) {
  const tr = s.trade;
  if (tr && !tr.prize && (s.travel || inChase(s) || dealt(s) || !s.npcs[tr.npc]?.fixer || dist(s.npcs[tr.npc].pos, s.runner.pos) > TRADE_REACH)) s.trade = null;
}
/** The shard a fixer knows of: the nearest one you can't already walk straight to. */
export const tradeShard = (s: SimState): Clue | undefined => s.clues.filter((c) => !c.known || c.r > 4)
  .sort((a, b) => (a.d === s.d ? 0 : 1) - (b.d === s.d ? 0 : 1) || dist(a.at, s.runner.pos) - dist(b.at, s.runner.pos))[0];
/** Would this prize do anything for you right now. */
const useful = (s: SimState, gave: Joker) => (p: Prize): boolean => ({
  meal: Math.min(s.runner.needs.hunger, s.runner.needs.thirst) < NEED_OK || outfitKnown(s),
  slate: s.wanted > 0 || (s.knownLook === s.runner.look && s.runner.look !== 'hacker'),
  up: betterHacks(gave, s.jokers, hacksOnOffer(s)).length > 0, shard: !!tradeShard(s), implant: rules(s).xp, dud: true,
})[p];
/** Hand over hack `i`: it's gone, and the dice say what it became and whether it was still live. Nothing is paid out yet:
 *  the reel shows it first, then `takeTrade`. */
export function tradeHack(s: SimState, i: number): Trade | null {
  const rp = s.rpg, tr = s.trade;
  if (!rp || !tr || tr.prize || !tradeable(s, i)) return null;
  const [gave] = s.jokers.splice(i, 1), odds = prizeOdds(gave, useful(s, gave));
  let x = rpgRand(rp), k = 0;
  for (; k < odds.length - 1; k++) { x -= odds[k].k; if (x < 0) break; }
  const prize = odds[k].p, better = prize === 'up' ? betterHacks(gave, s.jokers, hacksOnOffer(s)) : [];
  s.trade = { ...tr, gave, prize, got: better[Math.floor(rpgRand(rp) * better.length)], traced: rpgRand(rp) < TRACE.odds };
  (rp.deals ??= {})[s.d] = dayOf(s.t);
  rp.stats.deals++;
  note(s, 'joker', t('Traded {0} {1} to a fixer', JOKER_INFO[gave].icon, JOKER_INFO[gave].name));
  return s.trade;
}
/** Take what the reel stopped on. */
export function takeTrade(s: SimState) {
  const tr = s.trade, rp = s.rpg, r = s.runner;
  if (!tr?.prize || !rp) return;
  s.trade = null;
  const at = { ...(s.npcs[tr.npc]?.pos ?? r.pos) };
  if (tr.prize === 'meal') { eat(s, 100); r.needs.thirst = 100; if (outfitKnown(s)) newLook(s, otherLook(s)); }
  if (tr.prize === 'slate') {
    s.wanted = 0; s.calmSince = s.t; s.knownLook = null;
    for (const h of huntersHere(s)) { h.suspicion = 0; h.tail = undefined; }
  }
  if (tr.prize === 'up' && tr.got) s.jokers.push(tr.got);
  const c = tr.prize === 'shard' ? tradeShard(s) : undefined;
  if (c) {
    c.hint = { ...c.at }; c.r = 4;
    if (!c.known) { c.known = true; note(s, 'rumour', t('A fixer showed you a shard in {0}', CITY[c.d].name)); }
  }
  if (tr.prize === 'implant') { const n = implantsFor(tr.gave); rp.picks += n; rp.boost = (rp.boost ?? 0) + n; rp.leveledAt = s.t; } // as a legendary find (loot)
  earn(s, 'deal', at);
  if (tr.traced && rules(s).pings) { s.ping.next = Math.min(s.ping.next, s.t + TRACE.ping); s.ping.warned = true; toast(s, t('📡 They traced the hack. Ping in {0} min.', TRACE.ping)); }
}
/** Keep your hacks: the fixer still deals today. */
export function leaveTrade(s: SimState) { if (s.trade && !s.trade.prize) s.trade = null; }

// ---------- the elite and their keycard ----------
/** One hunter a day carries a keycard. While they are busy, they miss whoever stands right behind them. */
export const ELITE = { reach: 3, blind: 4.5, cone: 1.25, hold: 24, alarm: 20 };
function pickElite(s: SimState) {
  const rp = s.rpg;
  if (!rp || !s.hunters.length || !hasLoot(rules(s))) return;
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
  earn(s, 'lift', h.pos);
  toast(s, t('🪪 The keycard is yours. They will miss it soon.'));
  loot(s, 3, h.pos);
  s.leads.push({ d: s.d, at: { ...s.runner.pos }, knownAt: s.t + ELITE.alarm, why: t('a hunter missed their keycard') });
}

// ---------- lockdown, dawns, the daily deal ----------
/** The finale: when the backdoor opens the corp sends hunters to its district, or to where your false trail leads, and pings
 *  twice as often. */
export const LOCKDOWN = { hunters: 2, ping: 120 };
function runRewards(s: SimState, dt: number) {
  const rp = s.rpg;
  if (!rp) return;
  const r = s.runner;
  runCover(s, dt, { ooc: outOfCharacter(s), chased: inChase(s), paused: !!r.sleep || r.hiding });
  const day = dayOf(s.t);
  if (day > rp.contractDay) {
    if (rp.contractDay > 0) earn(s, 'dawn', undefined, 'dawn');
    if (rp.contractDay > 0 && implant(s, 'cortex') && s.jokers.length < handSize(s)) {
      const j = drawJokers(hacksOnOffer(s).filter((x) => !s.jokers.includes(x)), 1, Math.pow(LUCK_STEP, luck(s)), () => rpgRand(rp))[0];
      if (j) { s.jokers.push(j); toast(s, t('🧮 Cortex RAM compiled {0} {1} overnight.', JOKER_INFO[j].icon, JOKER_INFO[j].name)); }
    }
    dealContracts(s, day);
    pickElite(s);
  }
  if (!rp.lockdown && exitOpen(s)) {
    rp.lockdown = true;
    if (rules(s).xp) rp.picks++;
    let moved = 0;
    const to = s.exit.trail ?? s.exit.d;
    for (let i = 0; i < LOCKDOWN.hunters; i++) {
      const n = headcount(s), from = n.map((c, d) => (d === to ? -1 : c)).reduce((best, c, d, a) => (c > a[best] ? d : best), 0);
      if (from !== to && n[from] > 1 && splitOne(s, from, to)) moved++;
    }
    rfx(s, { kind: 'lockdown', v: moved });
    toast(s, to === s.exit.d ? t('🚨 Lockdown. The corp pulls {0} hunter{1} to {2}.', moved || t('its'), moved === 1 ? '' : 's', CITY[to].name) : t('🚨 Lockdown. The corp falls for your false trail and searches {0}.', CITY[to].name));
  }
}
