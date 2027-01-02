// The game's screen logic, ported from src/survival/ui.ts without the DOM: the loop, camera, the mark,
// first-time tips, jokers, toasts, the director's beats and effects, the entrance and the endings.
// React components read this state and call its methods; nothing here imports React Native, so it is
// unit-tested in Node (test/game.test.ts). Rules live in ../../src/survival/sim, drawing in ./render.
import { CAT } from '../../../src/survival/names';
import { BRAND, SIGN } from '../../../src/survival/brand';
import { CATCH, CatchPhase, catchGrade, catchPhase, lockBox } from '../../../src/survival/catch';
import { FILM, backdoorOf, endFilm, filmFocus, filmMe } from '../../../src/survival/endfilm';
import { artOn, drawGlyph, drawLabel, labelWidth } from '../../../src/survival/icons';
import { STAIR_SECS, stairCell, stairShot, stairWalk } from '../../../src/survival/stairs';
import { RIDE, VEH } from '../../../src/survival/traffic';
import { dollhouse } from '../../../src/survival/dollhouse/look';
import { nightK } from '../../../src/survival/night';
import { besideThem, carrier } from '../../../src/survival/bagSwap';
import { asker } from '../../../src/survival/cover';
import { FLAT, pushSweep, sweeping, tapSweep } from '../../../src/survival/bugHunt';
import { sayNow, talkNow } from '../../../src/survival/talkNow';
import { postOf, spotsOf } from '../../../src/survival/corp';
import { shelfHere } from '../../../src/survival/tapes';
import * as float from '../../../src/survival/dollhouse/bubbles';
import { CITY, KINDS, onStreetLine } from '../../../src/survival/city';
import { type MapPin, pinFromMap, pinOnPlan } from '../../../src/survival/gpsPin';
import { type PartPlace, bare, inPart, partNow, partOption, streetSetup } from '../../../src/survival/street';
import { roadToward } from '../../../src/survival/gpsRoute';
import { escapePlan } from '../../../src/survival/escapePlan';
import { pocketEnd } from '../../../src/survival/transit';
import { TWIST_MS } from '../ui/ending';
import { type Custom, DEFAULT_CUSTOM, isCustom, parseCustom, perkFits, rules } from '../../../src/survival/custom';
import { SKILLS } from '../../../src/survival/ranks';
import { Appearance, Escapee, HOODS, Meta, NemesisRec, Reward, RunSetup, Settled, addHelp, claim, cleanAlias, finalePending, newAlias, newGamePlus, planRun, wornPerks, rivalCrew, settle, typingAlias } from '../../../src/survival/meta';
import { Cell, INDOOR, Pos, SCALE, cellOf, centre, dist, doorFacing, roomDoorCell } from '../../../src/survival/world';
import { SIGHT, roofReach, roomBox, type RoomBox } from '../../../src/survival/sight';
import { islandAt, storeysAt } from '../../../src/survival/roofs';
import { SCOUT_H, scoutCell } from '../../../src/survival/hackFx';
import { ROOM_SPOTS } from '../../../src/survival/places';
import { bagSpots } from '../../../src/survival/laundry';
import { linesOut, washLines } from '../../../src/survival/washline';
import { type HitObj, type ObjRef, OBJECT_SPOTS, bagObject, lineObject, belongs, clueObject, doorObject, findObject, groundGap, shelfObject, objectAt, objectsAt, offBody, objectsFor, refOf, roomObjects, silhouette, staticObjects } from '../../../src/survival/hit';
import {
  JACK, exitAt, freshNotice, type Notice, traversal, checksOn, shardsNeeded, FAST_FF, safeAsleep, DURATION, MIN_PER_SEC, MOOD_ICON, SURVIVE_DAYS, CLUES, runDays, doorLead, doorWhen, TRAVEL_MIN, VERB_LABEL,
  Action, Joker, Npc, SimState, SpotOption,
  colourRivals, rivalColour, dayOf, handSize, deckFull, revealing, pickJoker, skipDraft, queueUpload, runUpload, tradeable, tradeHack, takeTrade, leaveTrade, cancel, clock, rumoured, catchLine, district, exitOpen, canEscape, grid, hour, huntersHere, newSim, npcInBed, hail, type Stranger, queue, rewalk, spotsNear, roomInReach, fenceHop, tick, inChase,
  gpsGoal, goalIcon, inputLocked, onRoof, roofs, rgrid, drive, PEEK, binEdge, binSide, climbOut, peek, type BinSide, setSprint, sprinting, jokerWait, breathMax, getOff, loopPace, liftable, liftHolds, outOfCharacter,
  flyScout, landScout, sendScout, acrossStreet, placeAt, roomCell, roomIn, staffOnPost,
  onboardK,
  spotWait,
} from '../../../src/survival/sim';
import { glide } from '../../../src/survival/simCore';
import { jackedIn } from '../../../src/survival/booth';
import { PILL_BESIDE, PILL_STILL_MS, pillFull } from './pill';
import { radarFrame, radarLabels } from './radar';
import { Glide, HAND_ZOOM, type ZoomLevel } from './zoom';
import { RARITY, SKILLS as IMPLANTS, coverMult, hacksRecharge, implant, levelNeed, pickSkill, runSummary, skillOffer } from '../../../src/survival/rpg';
import { tradeTier } from '../../../src/survival/fixer';
import { type ChatNow, type Mark, type Step, type Thing, busyNow, chatNow, duckMark, fleeMark, helloMark, leaveMark, loopStep, spentStep, stayMark, talkMark, markOf, takeStep, thingKey, thingPos } from '../../../src/survival/flow';
import { ControlModeResolver, schemeOf, showsPrompts, type ControlMode, type ControlScheme, type InputNote, type PointerKind } from './controlMode';
import { badName } from '../../../src/survival/badNames';
import { BOARD_V, Board, FOUR_DAYS_V, THREE_SHARDS_V, type BoardKind, type BoardRow, type Standing } from './board';
import * as shots from '../../../src/survival/dollhouse/shots';
import { type RunPlace, BARS, ROOM_SIZE, CREW_GAP, Debrief, DoorSide, doorSide, INTRO_BROKE, INTRO_CREW, INTRO_SHOTS, IntroFrame, debriefData, shardsText, endWord, RUN_COUCH, RUN_DRONE, RUN_PLACE, RUN_VAN, vanSpots, RunFrame, RunSet, runFrame, introFrame, introLine, introStart, mainCause, runScene, runTally, separate } from '../../../src/survival/story';
import * as sfx from '../../../src/survival/audio';
import { SPOT_TIP, STREET_TIPS, TIPS, TipMemory, TIP_CALM_MS, URGENT, findTip, noteUsed, streetTip, urgentTip } from './tips';
import { carNow } from '../../../src/survival/follow';
import { TIP_LINKS } from './about';
import { rumble } from './pad';
import { type Command, type Dir, type InputCtx, InputRouter, STEER, type PadBtn, type PadFrame } from './inputRouter';
import { BusyQueue } from './busy';
import { BUBBLE, HEAD_MS, Presenter, type PresenterHost } from './presenter';
import { placeLabels } from './ringLabels';
export { BUBBLE, CLOSE_SLOW_MS, HEAD_MS, headMs, HIT_STOP_MS, LADDER_MS, POP_MS, radioToast, type Beat, type Pop } from './presenter';
import { Profile, SAVE_SLOTS, type Controls, type Settings, type SlotInfo, type Store, snapUi } from './profile';
export { Profile, SAVE_SLOTS, UI_MAX, UI_MIN, UI_STEP, parseSettings, snapUi, startUi, type Controls, type Settings, type SlotInfo, type Store } from './profile';
export { DAY_CARD_MS, DAY_GOALS_MS, DAY_HEAD_MS, contactsOf, dayCardText, dayGoals, type DayCard, type Goal } from './dayGoal';
import { clearOfCard, type CardBox } from './dayGoal';
import { WorldLoad, tripShare } from './worldLoad';
import { isReady, setProgress } from '../brand/ready';
export { STREET_TIPS, TIPS, TIP_CALM_MS, tipFor } from './tips';
export type { Tip } from './tips';
import { sceneFor, titleFrame } from '../../../src/survival/titleScene';
import { wallStands, DOOR_COL, GPS, SPEED_MULT, baseTw, Look, View, drawnNpcs, drawnRivals, drawnWalkers, drawnGuests, drawnHunters, moodKnown, drawWorld, setGlows, setPin, type Glow, resetAnims, resetRender, setRunnerHood, runnerLevel, tileToCell, toCell, toScreen } from '../../../src/survival/render';
import { LANGS, type Lang, N_, localize, setLang, t } from '../../../src/survival/i18n';
const eqPos = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;

export const LOOK = localize({ worker: ['💼', 'Office worker'], cleaner: ['🧹', 'Street cleaner'], visitor: ['📷', 'Tourist'], local: ['🛍️', 'Local'], hacker: ['🕶️', 'Hacker'] } as const);
export const VERB_ICON: Record<string, string> = {
  chat: '💬', share: '🤝', couch: '🛋️', bag: '👕', take: '🧺', lift: '🚗',
  drink: '⛲', search: '🗑️', sleep: '💤', pickup: '💾', leave: '🚪', go: '🧭', walk: '👣',
  jack: '📟', pick: '🪪', trade: '💽',
  hop: '🤸', hide: '🫣', tip: '☎️', read: '📌', swap: '👕', leftovers: '🥐', tap: '🚰',
  browse: '🛒', dryer: '🧺', nap: '💤', news: '📰', soup: '🍲', bed: '🛏️', sink: '🚰', order: '☕', sit: '🪑', relax: '🌳',
  alarm: '📡', act: '🎭',
  snack: '🍔', watch: '👁️', restroom: '🚻', ticket: '🎫', play: '🎮', bread: '🥐', trays: '🍔', shoplift: '👕', unpeg: '👕', jacket: '🧥', crowd: '🎵', records: '📁', picklock: '🔒', tapes: '📼',
};
export const SPOT_TITLE: Record<string, string> = localize({
  fountain: '⛲ Fountain', bin: '🗑️ Dumpster', bench: '🪑 Bench', park: '🌳 Park', clue: '💾 Dead drop', exit: '🚪 Backdoor', gate: '🛣️ Road out', subway: '🚇 Metro', van: '🚚 Delivery van',
  fence: '🚧 Fence', phone: '☎️ Phone booth', board: '📌 Notice board', clothes: '👕 Clothes bin', cafe: '☕ Café', shop: '🏪 Corner shop',
  cafeIn: '☕ Café (inside)', laundry: '🧺 Laundromat', library: '📚 Library', shelter: '🛏️ Night shelter',
  ladder: '🪜 Ladder', cable: '🧗 Cable', den: '🛏️ Mattress', traffic: '🚗 Parked car', bags: '🧺 Laundry bag', line: '👕 Washing line', tapes: '📼 Camera tapes', part: '🎭 Your part',
});

/** The last stretch of street each hunter of the intro walks into the picture (tiles, 8 a second). */
const INTRO_CLOSE = 32;
export type Screen = 'title' | 'slots' | 'intro' | 'brief' | 'deploy' | 'breakout' | 'result' | 'finale' | 'spoils' | 'none';
/** `seed`: where a new run's seed comes from (the wall clock by default; tests pin it so every run plays the same city). */
export type Clock = { now: () => number; setTimeout: (f: () => void, ms: number) => unknown; seed?: () => number };

/** How much of the room's height a story scene shows (cell widths at the street's zoom). */
const ROOM_TALL = 5.4;
/** The street's base zoom is the first; the closer two are only for the test scripts' close-ups (`zoom`). What the player picks is `zoomLevel`. */
export const ZOOMS = [1.4, 1.4 * 1.3, 1.4 * 1.3 * 1.3];
/** How much closer the camera sits during a chase. */
export const CHASE_ZOOM = 1.25;
/** The close camera (decision 216), on top of the zoom step: `street` most of the time, `roof` the overview you climb for,
 *  `wide` for the opening, the ending and the title. `room`: a cell's width in a room, as a share of the screen's:
 *  a room and its front are drawn 1.5 cells wide, so 0.6 fills 0.9 of a phone. `roomTall`: the same against the free height.
 *  `ms`: how fast the camera and the dark follow. */
export const CLOSE = { street: 1.55, roof: 0.75, wide: 1, room: 0.6, roomTall: 0.62, ms: 420 };
/** Looking for a bug (bugHunt.ts) you walk about in one room, so it fills what is free of the screen: `wide` of its width, or its height
 *  (`tall`: of the room, walls and all, `up`: from its top to its middle, both in tile widths) less the space under it that is kept for the buttons (points; `one` button
 *  where there is less than `tight` to share: there they may reach `more` down between your thumbs, and `bubble` stays free on top for your friend's words). */
const HUNT_ROOM = { wide: 0.5, tall: 1.3, up: 0.8, under: 116, one: 72, tight: 320, more: 50, bubble: 30 };
/** How far (cells) the camera leads you out of the window you sit at. */
const WATCH_LEAD = 0.6;
/** On a friend's way home with a drone the camera moves at most this far off you, toward the two of them (cells). */
const TAIL_LEAD = 0.9;
/** The intro's hunters come from the left, the right, the top and the bottom of the picture: where each ends up, cells from the middle. */
const INTRO_FROM = [[-0.9, 1.4], [0.9, -1.4], [-2.2, -1.9], [2.5, 2.1]];
/** With the hunters' car behind your van the camera moves at most this far toward it (cells). */
const CHASE_CAR_LEAD = 1.6;
/** How long the case file ignores the button that leaves it. */
export const RESULT_GUARD_MS = 1000;
/** A picture that stands still (paused, or another window in front): drawn this long after the last change in it, then once
 *  every STILL_EVERY_MS. With another window in front the game itself only ticks ASLEEP_FPS times a second. */
export const SETTLE_MS = 700, STILL_EVERY_MS = 1000, ASLEEP_FPS = 5;
/** Cinematic zoom (decision 78). */
export const CINE = { start: 0.2, end: 2.4, ms: 2600 };
export const DEPLOY = { lineup: 2100, step: 380, first: 700 };
/** The opening on the street (decision 154), in ms from the cut: walkers step `walk` tiles a second, `gap` apart; one of
 *  the crew counts you in at `cams`; the count starts at `count`, one number a `beat`, then GO.
 *  `zoom`: how close the camera starts; `bars`: how long the letterbox stays after GO. */
/** What a run's room sounds like: the headline, and somebody switching it off. */
const RUN_CUES: Record<RunSet, [number, () => void][]> = {
  van: [[150, () => sfx.squelch()], [1500, () => sfx.whoosh(1.2)], [RUN_VAN.stop, () => { sfx.slam(); sfx.boom(0.7); sfx.buzz(40); }], [RUN_VAN.open, () => { sfx.slam(); sfx.buzz(60); }], [RUN_VAN.go, () => { sfx.slam(); sfx.whoosh(1.4); }]],
  couch: [[300, () => sfx.heartbeat(0.7)], [1300, () => sfx.heartbeat(0.7)], [RUN_COUCH.up, () => sfx.relief()], [RUN_COUCH.go, () => sfx.whoosh(1.4)]],
  street: [[60, () => sfx.radar()], [RUN_DRONE.off, () => sfx.whoosh(1.2)]],
};
/** The night the van drives through: how dark, and what time. */
const RUN_NIGHT = { k: 0.8, hour: 26 };
export const BREAKOUT = { cams: 300, count: 2000, beat: 650, zoom: 1.5, bars: 900, relax: 1400, tips: 5000 };
/** The 📡 overview's flight out and back in. */
export const OVERVIEW_MS = 800;
/** How long the pull-back to a couch, safehouse or car stays out before it flies back in by itself: time to read its two lines. */
export const BED_LOOK_MS = 2200;
/** Leaving a district (playtest feedback): pause, pull back, drift toward where you're going, fade to the map.
 *  Owner feedback: the whole trip at 66% of its old length (2.2 s pull-back + 3 s map). */
export const DEPART_MS = 1450;
/** Setting off underground: you have just gone down the stairs, where the picture went dark, so the carriage follows almost at once. */
export const UNDER_MS = 240;
/** Real time the transit map shows a trip, whatever its game minutes. */
export const TRANSIT_MS = 1980;
/** Arriving: the departure shot in reverse, out of the dark, in from the side you came from, onto you. */
export const ARRIVE_MS = 1450;
/** Arriving underground: the way down backwards. Dark for a moment, then you come up the steps. */
export const UP_MS = 500;
export const WAYPOINT_MS = 3000;
const ease = (tm: number) => tm * tm * (3 - 2 * tm);
/** Which way a trip heads. The district plans on the city map are drawn top-down in grid order (a map neighbour to
 *  the east is through the grid's east gate), so the map direction is the cell direction as is: on the street the
 *  grid is diagonal, and the camera drifts along it, out of (or in through) the side you really leave by (owner
 *  feedback). `screenDir` is that same cell direction as seen on screen, for the compass needle. */
const tripDir = (from: number, to: number) => {
  const a = CITY[from].map, b = CITY[to].map, L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const dir = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
  // Isometric projection: a cell step (x, y) shows as (x − y, (x + y) / 2) on screen.
  const sx = dir.x - dir.y, sy = (dir.x + dir.y) / 2, sl = Math.hypot(sx, sy) || 1;
  return { dir, screenDir: { x: sx / sl, y: sy / sl } };
};
/** The ending (decision 151): who got the evidence out, who got arrested, and the whole playthrough in numbers. */
export type Ending = {
  crew: Escapee[]; nemesis: NemesisRec | null; runs: number; wins: number; districts: number; contacts: number; ng: number;
  /** Decision 182: 'end' plays the ending as the end of the game; 'twist' rolls the credits, then the corp hijacks them
   *  and New Game+ is revealed. Not saved: a restart on the ending plays it from the top. */
  stage: 'end' | 'twist';
};

export type { PadBtn, PadFrame } from './inputRouter';
/** How long time stands still the first time a hunter spots you in a run (ms). */
export const SPOT_FREEZE_MS = 1600;
export { EDGE_CLOSE_MS, STEER } from './inputRouter';
/** The level-up screen: how long the burst plays before the three skills deal in; a queued pick's burst is shorter. */
export const LEVEL_BURST_MS = 1400, LEVEL_NEXT_MS = 750;
/** Then the slot machine (QA: "keeps the player guessing"): the three slots spin through implants for this long and stop
 *  one after another, left to right, at these shares of it. Only each slot's rarity colour shows while it spins. */
export const LEVEL_SPIN_MS = 2500, LEVEL_REEL_STOPS = [0.62, 0.81, 1] as const;
/** The fixer's reel (decision 225): one slot, a little longer than the level-up's three; then a beat before the bad news
 *  that the hack was traced. */
export const TRADE_SPIN_MS = 3000, TRADE_TRACE_MS = 700;
/** How long a waiting level-up holds after a chat or a chase ends, so the screen doesn't slam in on the last line. */
export const LEVEL_CALM_MS = 1200;
/** After a chase it waits until the escape card has gone (HEAD_MS.lost). */
export const CHASE_CALM_MS = HEAD_MS.lost + 200;
/** The controls card's key among the tips already seen. */
const CONTROLS_SEEN = 'controls';
/** The beat after a pause menu (map, log, jokers, settings) closes before the next busy state takes the screen. */
export const MENU_CALM_MS = 400;
/** The map a note opened ignores presses this long (ms). */
const NOTICE_SETTLE_MS = 450;
/** Why a chat or sleep can't start: a chase is on (busy states take turns; the chase can't wait). */
/** Turn order when several busy screens wait at once (lower first): the new-day card, the map with a note's lead, the level-up, the joker draft. */
export const BUSY_PRIORITY = { newday: 0, trade: 5, levelup: 10, draft: 20, notice: 3 } as const;
/** What a level-up must not cut into (playtest: "levelups don't disrupt chats or chases"): a conversation, a chase or
 *  being spotted, sleep, a trip, the catch. The street's own busy states; the pick stays banked meanwhile. */
export const levelBusy = (s: SimState): 'chat' | 'chase' | 'sleep' | 'travel' | 'end' | null =>
  s.result ? 'end' : s.travel ? 'travel' : inChase(s) ? 'chase' : s.talk ? 'chat' : s.runner.sleep ? 'sleep' : null;
/** How far off (tiles) what a pointer is on still glows at full strength; a passer-by answers from no further. */
export const ACT_REACH = 16;
/** How far (px at the base zoom, scaled with it) a pointer may miss an object's outline and still hit it: a fingertip is
 *  wider than a ladder rail; a mouse is precise. */
export const HIT_PAD = { tap: 12, hover: 3 };
/** How far (screen px, whatever the zoom) a finger may miss a body, or a piece of the room you are in. */
const FINGER = 22;
/** What the action button is about (owner, Dec 2026: one rule for each way to play, and no other). With a mouse: the thing
 *  nearest the cursor. With anything else: the thing nearest to a point `ahead` tiles (metres) before your face. `front` and
 *  `around`: how far from that point, or from the cursor, it may be. The ground itself (a lawn, your part) is under you all
 *  the time, so it counts only where no thing stands within `front`.
 *  Nothing right before you: the nearest thing you look at, no further than `look` tiles and `wide` degrees to either side of
 *  where you face (owner, Dec 2026). */
export const PICK = { ahead: 0.5, front: 1.5, around: 8, look: 20, wide: 30 };
/** How far beside the line you look along a thing may be, for each tile it is away. */
const LOOK_ASIDE = 2 * Math.sin((PICK.wide * Math.PI) / 360);
/** The second click of a double one may land this far (px) from the first. */
const CLICK_SLIP = 8;
/** The same for a finger. */
const TAP_SLIP = 40;
/** Tiles of walking that settle which way you face: a tapped walk zigzags from tile to tile. */
const FACE_TURN = 1.5;
/** How fast the right stick, pushed all the way, scrolls a menu (points a second); a light push is slower. */
const SCROLL_PX_S = 1500;
/** How fast the stick, pushed all the way, moves the map's cursor: this share of a district's width a second. */
export const AIM_PER_S = 0.7;
/** Two taps or clicks this close together (ms) are a double one. */
export const DOUBLE_MS = 340;
/** An action this soon (ms of play) after a sprint is still taken on the run. */
const RUN_GRACE_MS = 500;
/** What a press on the city means: a finger's tap moves or uses (whatever is under it); a mouse's left click only moves,
 *  its right click only uses (QA round 7). A double left click on a person or an object is a right click on it. */
export type TapHow = 'tap' | 'move' | 'interact';
/** Holding the left button (decision 323): after `holdMs` the spot under the cursor is picked anew every `everyMs`. In a
 *  dumpster it pushes instead: not within `stopTiles` of the hero, all the way from `fullTiles` on. */
export const MOUSE_HOLD = { stopTiles: 0.6, fullTiles: 3, holdMs: 220, everyMs: 50 };
/** The camera leans in the busier you are (owner, Dec 2026): standing, walking, something glowing in reach, doing something. */
export const ENGAGE_ZOOM = { stand: 1, walk: 1.06, glow: 1.1, busy: 1.2, inMs: 700, outMs: 1100 };
/** The next district on the shortest walk from `from` to `to` (roads between districts), or null if none. */
export function nextHop(from: number, to: number): number | null {
  if (from === to) return null;
  const prev = new Map<number, number>([[from, -1]]), q = [from];
  while (q.length) {
    const a = q.shift()!;
    for (const b of Object.values(CITY[a].gates) as number[]) {
      if (b === undefined || prev.has(b)) continue;
      prev.set(b, a);
      if (b === to) { let c = b; while (prev.get(c) !== from) c = prev.get(c)!; return c; }
      q.push(b);
    }
  }
  return null;
}
/** How far your voice carries to one of the crew on the street (tiles). */
export const SHOUT_REACH = 40;
/** One of the crew you shouted to is off the mark this long. */
const SHOUT_AGAIN_MS = 30000;
/** The next step on the same thing ignores taps for this long, so a double tap never takes two. */
export const STEP_GUARD_MS = 400;
/** Something you can choose, and how far it is from the point that chooses. */
export type ActTarget = Thing & { d: number };
/** The mark's words for the walk to a goal waiting on your GPS (decision 138): with a friend, or alone to the safehouse. */
const goalStep = (friend: boolean): Step => ({ id: 'goal', icon: 'pin', word: friend ? t('Go with them') : t('Go there'), gain: friend ? t('They are waiting') : t('A bed for the night'), loss: '', seen: 'neutral', action: null });
export type GameMark = Mark & { /** What it sits on; null on the metro, where it is the way out. */ on: Thing | { kind: 'goal'; at: Pos } | null; /** There because the mouse points at it. */ hover?: boolean; /** Not under the mouse, but the nearest thing to it. */ near?: boolean; /** You look at it from further off than your hand reaches. */ far?: boolean; /** The conversation you are in with them. */ chat?: ChatNow };

/** Where your outfit fits right now, for the dock's hint line (acting in the normal game). */
const PART_WHERE: Record<PartPlace, string> = localize({
  cafe: 'Your part now: a cup at a ☕ café', work: 'Your part now: on the 📞 phone by an office', sidewalk: 'Your part now: 🧹 sweep any sidewalk',
  park: 'Your part now: a 🌳 park', bench: 'Your part now: a 🪑 bench or a park',
});

export class Game {
  /** Progress, settings, tips, intro flag and save slots: everything that is saved (profile.ts). */
  readonly profile: Profile;
  get meta(): Meta { return this.profile.meta; }
  /** The save slot in use (decision 151). */
  get slot(): number { return this.profile.slot; }
  /** The ending on screen, kept after New Game+ starts so it can finish drawing. */
  finale: Ending | null = null;
  runSeed: number;
  setup: RunSetup;
  /** What this run is made of (custom.ts): everything in Story-Mode, your choice in Custom Mode. */
  get rules(): Readonly<Custom> { return rules(this.s); }
  /** Custom Mode: no leaderboard, and its settings on the title. */
  get custom(): boolean { return isCustom(this.s); }
  /** Custom Mode without the story (decisions 296, 302 and 303): no films, cards or tips, nothing that stops the run to explain it. */
  get plain(): boolean { return !this.rules.story; }
  /** Plain, and nothing to collect either: no log, no word and no card but your outfit and your needs. */
  get silent(): boolean { const c = this.rules; return !c.story && !c.hacks && !c.xp && !c.mods; }
  s: SimState;
  screen: Screen = 'title';
  spoils: { settled: Settled; cards: Reward[]; got: Reward[]; result: string } | null = null;
  speed = 0;
  started = false;
  zoom = 0;
  mapOpen = false;
  /** The map opened by itself on what a note said (decision 328): the marks it shows as new, and since when. */
  mapNews: { marks: Notice[]; at: number } | null = null;
  logOpen = false;
  /** What the log's sheet shows: what happened, or every sign on the console by name (HUD audit, problem 14). */
  logView: 'log' | 'signs' | 'implants' = 'log';
  jOpen = false;
  /** When you last took a joker from a draft (wall clock ms): the joker button glows for a second. */
  jokerTook = 0;
  /** The hack picked out on the sheet. `swap` is the new hack (its place in the draft) you chose with a full deck: the
   *  hack picked out in the hand is then the one it replaces (decision 215). */
  jSel: { kind: 'hand' | 'draft'; i: number; swap?: number } | null = null;
  /** The hacks picked to upload (places in the hand), in the order you tapped them. */
  jUp: number[] = [];
  /** When the sheet last asked which hack to replace: a double tap never answers it. */
  private swapSince = -1e9;
  tip: { key: string; at: () => Pos } | null = null;
  get tipsSeen(): Set<string> { return this.profile.tipsSeen; }
  /** No tutorial hints (decision 287): the default, until the player says yes on the controls card or in Settings. */
  get tipsOff() { return this.settings.tips !== true; }
  set tipsOff(off: boolean) { this.profile.patchSettings({ tips: !off }); }
  /** The street shows what each hunter in sight watches (decision 319): off until the player turns it on in Settings. */
  get watchShown() { return this.settings.watch === true; }
  toggleWatch() { this.profile.patchSettings({ watch: !this.watchShown }); this.emit(); }
  /** The controls card also asks a new player whether they want tutorial hints: until they have answered once. */
  get tipsAsk() { return this.controlsOpen && this.settings.tips === undefined; }
  /** Tip keys for things you've already used this run: no tip explains what you've just done (playtest feedback). */
  usedThisRun = new Set<string>();
  /** Where you just sent the hero: buildings stay cut away around each for at least 3 s, or while you're still heading there. */
  waypoints: { pos: Pos; until: number }[] = [];
  get introSeen(): boolean { return this.profile.introSeen; }
  get settings(): Settings { return this.profile.settings; }
  settingsOpen = false;
  /** The how-to-play sheet over the title (guide.ts). */
  guideOpen = false;
  /** Who made this, over the title (about.ts), and the payment pages behind its tip buttons. */
  aboutOpen = false;
  tipLinks = TIP_LINKS;
  /** Custom Mode's settings are open (Custom.tsx). */
  customOpen = false;
  /** The controls card (decision 203): the first run holds just before GO until Continue, or until the tips question on it is answered. */
  controlsOpen = false;
  /** The connected controller's name, if any (browser Gamepad API). */
  padName: string | null = null;
  /** The controller button just pressed, for the live legend in settings. */
  padLit: PadBtn | null = null;
  /** How the player plays right now (mouse, keyboard, controller or twin stick): the last control used wins (owner, Dec 2026).
   *  Every prompt, the focus ring, the cursor, hover effects and the thumb sticks read this. */
  input!: ControlModeResolver;
  get controlMode(): ControlMode { return this.input.mode; }
  /** What the controls legend explains: the mode, with a mouse and a tapping finger told apart. */
  get controlScheme(): ControlScheme { return schemeOf(this.input.mode, this.input.pointer, this.finePointer); }
  /** What a control mode's own legend explains, in use or not (the tabs in Settings). */
  schemeFor(m: ControlMode): ControlScheme { return schemeOf(m, this.input.pointer, this.finePointer); }
  /** A finger plays here, or could: the tap / thumb sticks choice shows in settings. On a computer it hides (owner, Dec 2026). */
  get touchLayouts() { return !this.finePointer || this.input.pointer === 'touch' || this.thumbsOn; }
  /** The last pointer that pressed something: a mouse click, or a finger. */
  get lastPointer(): PointerKind | null { return this.input.pointer; }
  /** A controller or keyboard drives the game: prompts and the ring show. */
  get padUsed() { return showsPrompts(this.input.mode); }
  /** Thumb sticks are on screen (twin-stick mode). */
  get thumbsOn() { return this.input.mode === 'twinstick'; }
  /** Feeds one input to the control mode; a change is saved and shown. */
  noteInput(n: InputNote, now = this.clk.now()) {
    if (!this.input.note(n, now)) return;
    this.modeChanged();
  }
  private modeChanged() {
    this.profile.patchSettings({ mode: this.input.mode });
    if (this.padUsed) this.focusNav?.show(); else this.focusNav?.hide?.();
    if (this.input.mode !== 'mouse') this.hover(null);
    this.emit();
  }
  /** The highlighted spoils card for a controller. */
  menuSel = 0;
  /** Reads the controller and keyboard each frame (set by the screen; absent in tests). */
  padSource: (() => PadFrame | null) | null = null;
  /** The UI's focus ring for controllers (set by the screen; absent in tests unless given). */
  focusNav: { active(): boolean; move(d: 'up' | 'down' | 'left' | 'right'): unknown; canMove?(d: 'up' | 'down' | 'left' | 'right'): unknown; down(): void; show(): void; hide?(): void; sync(): void; scroll?(px: number): void } | null = null;
  view: View = { w: 1, h: 1, tw: 64, cam: { x: 0, y: 0 }, cy: 0, top: 0, bottom: 1 };
  /** Where the HUD ends and the dock starts, from the UI layout. */
  layout = { top: 90, bottom: 600 };
  /** Pops, cues, bubbles, the radio flash, beats, cards and their sounds (presenter.ts). The screen reads them through
   *  the accessors below. */
  readonly cues: Presenter = new Presenter(this.presenterHost(), sfx);
  get bubbles() { return this.cues.bubbles; } set bubbles(v) { this.cues.bubbles = v; }
  get radio() { return this.cues.radio; } set radio(v) { this.cues.radio = v; }
  get beat() { return this.cues.beat; } set beat(v) { this.cues.beat = v; }
  /** What the new-day card covers, measured by the UI; null when it is away. The camera keeps you below it, action pills beside it. */
  slotBox: CardBox | null = null;
  /** Where hunters with a sign stand on screen, sign, head and body: the action pill never covers them. */
  hunterBoxes() { return drawnHunters.flatMap((h) => h.sign ?? []); }
  /** The "Spotted! Run!" sign is up: it stands under the top bar, and the action pill waits where it would cover it. */
  signUp() { return this.cues.signUp(this.frameNow); }
  get dayCard() { return this.cues.dayCard; } set dayCard(v) { this.cues.dayCard = v; }
  get dayPending() { return this.cues.dayPending; } set dayPending(v) { this.cues.dayPending = v; }
  get fx() { return this.cues.fx; } set fx(v) { this.cues.fx = v; }
  get loccard() { return this.cues.loccard; } set loccard(v) { this.cues.loccard = v; }
  get alertbar() { return this.cues.alertbar; }
  get lane() { return this.cues.lane; }
  get pops() { return this.cues.pops; } set pops(v) { this.cues.pops = v; }
  flash = 0;
  /** The room's scenes are framed for an upright phone, from the headline on the wall down to the crew's feet. A wide screen is not
   *  that tall: the camera stands further back there, so none of it is cut off. The change to the street happens in the dark. */
  private roomFit(sink: number) { const v = this.view; return sink >= 1 ? 1 : Math.min(1, (v.h * (1 - 2 * BARS)) / (ROOM_TALL * baseTw(v.w, v.h) * ZOOMS[0])); }
  /** While the count runs the houses stay as the opening left them (null: as in a run). */
  countClear() { return this.breakout && !this.plain ? this.opening.clear : null; }
  /** A story scene is on: the intro, a run's opening, and the count until GO. The same bars over all of it (Effects.tsx). */
  film() { return this.screen === 'intro' || this.screen === 'breakout' || (!!this.breakout && !this.plain); }
  /** Board classes of the browser build: chased, starving, deploying, ending, end-*, cinebars, menu. */
  flags = { chased: false, starving: false, deploying: false, ending: false, endKind: '' as '' | 'caught' | 'win' | 'collapsed' | 'late', cinebars: false, catchPhase: '' as '' | CatchPhase, /** ESCAPED may show: the door is shut behind you. */ word: false };
  /** Clock of the last frame drawn (render uses it for how long people have been in view). */
  drawNow = 0;
  /** The frame clock (camera animations are timed on it, so a zoom-out always starts at 0, never mid-way). */
  private frameNow = 0;
  private lockToastAt = -1e9;
  timeScale = 1;
  alert: { hunter: number; until: number; seen: unknown; ms: number } | null = null;
  /** The first time a hunter spots you in a run, time stops for a beat (playtest feedback); later spots don't slow it at all. */
  spotFreezeUntil = 0;
  private spottedThisRun = false;
  cine: { from: number; to: number; t0: number } | null = null;
  cineVal = 1;
  /** 📡 joker (decision 91): the game pauses, the camera pulls back over the whole district with every hunter circled, then flies back in on Continue. */
  /** The zoom-out: 'radio' after 📡 (every hunter), 'bed' when a couch or safehouse is offered (where you'll sleep). */
  overview: { phase: 'out' | 'hold' | 'in'; t0: number; kind?: 'radio' | 'bed' } | null = null;
  private escortShown: unknown = null;
  /** The favour whose park you have been shown. */
  private errandShown: unknown = null; private heistShown: unknown = null;
  /** When that look begins; 0 for none due. */
  private errandLook = 0;
  /** The departure shot: from where, which way (cells per unit), the zoom it started at, and the label. */
  departFx: { t0: number; cam: Pos; cy: number; tw: number; dir: Pos; screenDir: Pos; label: string; /** Down the metro stairs: no pull-back and no compass, only the dark. */ under: boolean } | null = null;
  /** The arrival shot: `dir` points from the district you left to this one, in cells. */
  arriveFx: { t0: number; dir: Pos; /** Off the metro: no flight in, only the dark. */ under?: boolean } | null = null;
  private departSeen: unknown = null;
  endAt = 0;
  deployAt = 0;
  /** The lineup before the drop (decision 87). */
  lineup: { id: number; cast: { name: string; app: unknown; nemesis: boolean; rank: number; squad: number; /** A rookie's elite, as an index in the cast; -1 for none. */ lead: number; where: string; skills: string[] }[]; total: number; /** Shown once already: coming back from the map, nobody slams in again. */ seen?: boolean } | null = null;
  /** The deploy screen's second half: the full-screen map with hold-to-deploy, after the hunters (decision 229). */
  dropMap = false;
  /** Bumped whenever something the UI shows may have changed. */
  version = 0;
  private listeners = new Set<() => void>();
  private uid = 1;
  private draftShown: unknown = null;
  private alertFor: unknown = null;
  /** Sprint wanted by: Shift or a controller's right trigger, a thumb held after swiping up, a double tap. Never by how far a stick is pushed (decision 204). */
  private sprintKey = false; private sprintThumb = false; private sprintTap = false; private lastTapAt = 0;
  /** Where the click that started the sprint landed. */
  private sprintAt = { x: 0, y: 0 };
  /** An action taken on the run (decision 324): you sprint all the way to it, whatever you let go of meanwhile. */
  private sprintGo = false;
  /** Play time (ms) in which you still count as running: the thumb that sprints lifts before it taps, and the first click of a
   *  double one ends a run. */
  private ranLeft = 0;
  /** What the last left click was on: a second one right after takes its step. */
  private clicked: { x: Thing; pt: { x: number; y: number } } | null = null;
  /** The last double click that took a step, and whether the button is still down from it. */
  private doubleAt = -1e9; private clickSpent = false;
  /** A level-up just landed: the joker button glows until you open it. */
  levelAt = 0;
  /** The level-up screen (decision 171): the run pauses, a burst plays, then three skills. One at a time; more wait in line. */
  lvl: { id: number; level: number; bonus: boolean; at: number; ms: number; phase: 'burst' | 'spin' | 'pick'; left: number; spinAt?: number } | null = null;
  /** The slot machine's sound: when the next reel tick plays, and how many reels have landed. */
  private spinTickAt = 0; private reelsDown = 0;
  /** The skill card a controller, keyboard or the thumb button would take. */
  lvlSel = 0;
  /** The fixer's trade (decision 225): the run pauses, you pick a hack (`sel`), the reel spins, then you see what you got.
   *  What it rolled is in the sim (`s.trade`); `at`: when this phase began. */
  trade: { id: number; phase: 'pick' | 'spin' | 'done'; sel: number; at: number } | null = null;
  /** The level each banked pick came from, oldest first (a bonus pick from the crew's jobs says so). */
  private lvlQueue: { level: number; bonus: boolean }[] = [];
  /** Busy states take turns (owner QA, Dec 2026): chase, chat, sleep, pause menus, the level-up and the joker draft
   *  never stack; whatever the game wants to show next waits its turn. See busy.ts; register more with busy.register. */
  readonly busy = new BusyQueue();
  /** The leaderboard (decision 170): how the last run stands, and the board sheet on the title. */
  board: Board;
  standing: Standing | null = null;
  boardOpen: { kind: BoardKind; rows: BoardRow[] | null; loading: boolean } | null = null;
  /** The latest request for the board's rows: an older answer is dropped. */
  private boardAsk = 0;
  private lastTipAt = -1e9;
  private nextTipCheck = 0;
  private calmSince = -1e9;
  private last = 0;
  private deployTimer = 0;

  constructor(store: Store, private clk: Clock = { now: () => performance.now(), setTimeout: (f, ms) => setTimeout(f, ms) }, private finePointer = false, start = 1) {
    this.board = new Board(store);
    void this.board.resend();
    this.profile = new Profile(store, finePointer, start);
    this.checkRun();
    this.runSeed = this.newSeed();
    this.setup = planRun(this.meta, this.runSeed);
    this.s = newSim(this.runSeed, this.setup);
    setLang(this.settings.lang);
    this.input = new ControlModeResolver(this.settings.mode, this.settings.controls);
    this.view.cam = tileToCell(this.s.runner.pos);
    this.last = this.clk.now();
    this.registerBusy();
  }

  /** The busy states (busy.ts). Everything reads `this.s` live, so a new run needs no new registration. */
  private registerBusy() {
    const b = this.busy;
    b.register({ kind: 'chase', active: () => levelBusy(this.s) === 'chase' || (!!this.alert && this.frameNow < this.alert.until), calmMs: CHASE_CALM_MS });
    b.register({ kind: 'chat', active: () => !!this.s.talk || !!talkNow(this.s), calmMs: LEVEL_CALM_MS, yieldsTo: ['chase'] });
    // A hack in a booth or at a computer, and the ping that comes right after it: new hacks wait until you had time to run.
    b.register({ kind: 'jack', active: () => !!jackedIn(this.s) || (this.s.ping.warned && this.s.ping.next - this.s.t <= JACK.ping), calmMs: LEVEL_CALM_MS });
    b.register({ kind: 'sleep', active: () => !!this.s.runner.sleep, yieldsTo: ['chase'] });
    b.register({ kind: 'menu', active: () => this.paused() && !this.lvl && !this.trade, calmMs: MENU_CALM_MS });
    // The big plate (the whole key, the backdoor found, the lockdown) is read before anything opens over it.
    b.register({ kind: 'plate', active: () => !!this.cues.beat?.big && !this.s.result });
    b.register({ kind: 'newday', active: () => !!this.dayCard, want: () => this.dayPending !== null && !this.s.scout && !this.cues.lane.danger, open: (now) => this.cues.openDayCard(now), priority: BUSY_PRIORITY.newday });
    b.register({ kind: 'notice', active: () => false, want: () => !!this.s.notice && freshNotice(this.s).length > 0, open: () => this.openNotice(), priority: BUSY_PRIORITY.notice });
    b.register({ kind: 'trade', active: () => !!this.trade, want: () => !!this.s.trade, open: (now) => this.openTrade(now), calmMs: MENU_CALM_MS, priority: BUSY_PRIORITY.trade });
    b.register({ kind: 'levelup', active: () => !!this.lvl, want: () => (this.s.rpg?.picks ?? 0) > 0, open: (now) => this.openLevelUp(now), priority: BUSY_PRIORITY.levelup });
    b.register({ kind: 'draft', active: () => false, want: () => !!this.s.draft && this.draftShown !== this.s.draft, open: () => { this.draftShown = this.s.draft; this.openJokers(); }, priority: BUSY_PRIORITY.draft });
  }

  // ---------- plumbing ----------
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  getVersion = () => this.version;
  emit() { this.version++; for (const f of this.listeners) f(); }
  saveMeta() { this.profile.saveMeta(); }
  private saveTips() { this.profile.saveTips(); }
  private later(f: () => void, ms: number) { this.clk.setTimeout(f, ms); }
  /** What the presenter reads of the game (live, so a new run needs nothing). */
  private presenterHost(): PresenterHost {
    const g = this;
    return {
      get s() { return g.s; }, get started() { return g.started; }, get cine() { return g.cine; }, get speed() { return g.speed; },
      get logOpen() { return g.logOpen; }, get view() { return g.view; }, get flags() { return g.flags; },
      paused: () => g.paused(), moment: () => g.moment(), later: (f, ms) => g.later(f, ms), emit: () => g.emit(), nextId: () => g.uid++,
      levelUp: (level, bonus, now) => { g.levelAt = now; g.lvlQueue.push({ level, bonus }); return g.levelReady(); },
    };
  }
  musicFor() { return this.cues.musicFor(); }
  /** Overlays pause the game and never change the speed: once they close it runs, or stands paused, as it did before; the speed buttons show ❚❚ while they're open. */
  shownSpeed() { return this.tip || this.paused() ? 0 : this.breakout ? 1 : this.speed && safeAsleep(this.s) ? 2 : this.speed; }
  /** An overlay holds the clock: map, log, jokers, settings or the controls card (a trip draws the map itself, so that one doesn't count then). */
  paused() { return !!this.world.wait || this.settingsOpen || this.controlsOpen || !!this.lvl || !!this.trade || this.leaveAsk || this.logOpen || this.jOpen || (this.mapOpen && !this.s.travel); }
  /** The run stands still: an overlay is open or the player pressed ❚❚. Holds everywhere, rides and nights included. */
  onHold() { return this.speed === 0 || this.paused(); }
  /** You pressed ❚❚ on the street, and nothing else on screen says that time stands still. */
  pausedOnStreet() { return this.started && this.screen === 'none' && this.speed === 0 && !this.breakout && !this.paused() && !this.tip && !this.s.result && !this.s.travel; }
  setLayout(w: number, h: number, top: number, bottom: number) {
    this.view.w = w; this.view.h = h; this.layout = { top, bottom };
  }

  // ---------- camera ----------
  /** After GO (decision 154): the close-up eases back to the normal zoom while the clock already runs. */
  private relax: { from: number; t0: number } | null = null;
  /** Reduced motion at the end of a run: every part of the camera jumps to where it would have eased. */
  private camCut() { return this.reducedMotion && this.flags.ending; }
  private cineZoom(now: number) {
    if (!this.cine && this.relax) {
      const k = Math.min(1, (now - this.relax.t0) / BREAKOUT.relax);
      this.cineVal = this.relax.from + (1 - this.relax.from) * ease(k);
      if (k >= 1) this.relax = null;
    }
    if (!this.cine) return this.cineVal;
    const k = Math.min(1, Math.max(0, (now - this.cine.t0) / CINE.ms));
    this.cineVal = this.cine.from + (this.cine.to - this.cine.from) * ease(k);
    if (k >= 1) this.cine = null;
    return this.cineVal;
  }
  /** Chase zoom: 25% closer while you're chased, eased in over ~0.6 s and out over ~1.5 s (playtest feedback). */
  chaseZ = 1;
  private chaseAt = 0;
  private chaseZoom(now: number) {
    const dt = Math.min(100, Math.max(0, now - this.chaseAt)); this.chaseAt = now;
    if (this.view.film?.kind === 'win') return this.chaseZ; // through the backdoor in the zoom the run had
    const want = inChase(this.s) && !this.s.result && !this.s.travel ? CHASE_ZOOM : 1;
    this.chaseZ += (want - this.chaseZ) * (this.camCut() ? 1 : Math.min(1, dt / (want > this.chaseZ ? 200 : 500)));
    if (Math.abs(want - this.chaseZ) < 0.002) this.chaseZ = want; // settle exactly, so cached sprites are used again
    return this.chaseZ;
  }
  /** Engagement zoom (owner, Dec 2026): standing 1, walking a touch closer, closer again when something glows in reach,
   *  and closest while you're doing something. Eased; the chase zoom wins when it's closer. */
  engageZ = 1;
  private engageAt = 0;
  engageWant(now: number) {
    const s = this.s, r = s.runner, Z = ENGAGE_ZOOM;
    if (!this.started || this.screen !== 'none' || s.result || s.travel || s.scout || this.overview || this.breakout || r.sleep || r.hiding || this.departFx || this.arriveFx) return Z.stand;
    const cur = r.current?.action;
    if ((cur && cur.kind !== 'walk') || s.talk || talkNow(s) || r.idle) return Z.busy;
    const m = this.shown(now);
    if (m && !m.far && !m.step.tells) return Z.glow;
    if (cur || r.queue.length || this.steering) return Z.walk;
    return Z.stand;
  }
  private engageZoom(now: number) {
    const dt = Math.min(100, Math.max(0, now - this.engageAt)); this.engageAt = now;
    // Paused behind an overlay or the 📡 overview: the camera holds where it is.
    if (this.paused() || this.overview || this.view.film?.kind === 'win') return this.engageZ;
    const want = this.reducedMotion ? 1 : this.engageWant(now);
    this.engageZ += (want - this.engageZ) * (this.camCut() ? 1 : Math.min(1, dt / (want > this.engageZ ? ENGAGE_ZOOM.inMs : ENGAGE_ZOOM.outMs)));
    if (Math.abs(want - this.engageZ) < 0.002) this.engageZ = want;
    return this.engageZ;
  }
  /** How close the camera sits (log of CLOSE), how dark the street out of sight is, and how much the room you're in is lit alone. */
  private huntK = 0; private near = 0; private dark = 0; private far: number = SIGHT.far; private roomK = 0; private room: RoomBox | null = null;
  private closeAt = 0;
  /** The room you're in: a place with a door, or the home you're staying at. Not on its roof, and not while a trip or a shot plays. */
  private roomNow(): RoomBox | null {
    const s = this.s, r = s.runner;
    // From the window seat you look out: the street's zoom and light, and the room goes dim behind you.
    if (r.idle?.verb === 'watch') return null;
    if (!this.started || s.result || s.travel || s.onboard || s.scout || this.breakout || r.z || runnerLevel(s).h) return null;
    if (s.stay) { const h = s.stay.house, n = s.stay.flat ? FLAT : 1; return { x0: h.x, y0: h.y, x1: h.x + n, y1: h.y + n }; }
    const c = tileToCell(r.pos);
    return roomBox(grid(s).rows, Math.floor(c.x), Math.floor(c.y));
  }
  /** The zoom you picked (decision 346), gliding; it lies on top of all the others. Shots that play by themselves (the opening, being caught) keep their own frame,
   *  and so does the flat you search for bugs, which has to show whole. */
  private handZ = 1; private handAt = 0; private handGlide = new Glide(0);
  get zoomLevel(): ZoomLevel { return this.settings.zoom ?? 0; }
  /** Only in play: under a menu a scroll or the right stick moves that menu, and a shot frames itself. */
  canZoom() { return this.started && this.screen === 'none' && !this.s.result && !this.s.travel && !this.breakout && !this.overview && !this.tip && !this.paused(); }
  /** A step closer (+1) or further away (-1); the last level is the end. */
  zoomBy(step: number) {
    const to = Math.max(-1, Math.min(1, this.zoomLevel + step)) as ZoomLevel;
    if (!this.canZoom() || this.s.stay?.flat || to === this.zoomLevel) return;
    this.profile.patchSettings({ zoom: to }); this.emit();
  }
  private handZoom(now: number) {
    const dt = Math.min(100, Math.max(0, now - this.handAt)); this.handAt = now;
    if (this.view.film?.kind === 'win') return this.handZ;
    const want = this.started && !this.s.result && !this.breakout ? HAND_ZOOM[this.zoomLevel] : 1;
    // On a log scale, so closer and further away feel the same.
    return this.handZ = Math.exp(this.handGlide.to(Math.log(want), this.reducedMotion ? Infinity : dt));
  }
  private closeCam(now: number) {
    const dt = Math.min(100, Math.max(0, now - this.closeAt)); this.closeAt = now;
    const s = this.s, play = this.started && !s.result && !this.breakout, up = play && (runnerLevel(s).h > 0 || !!s.scout), shot = !!this.departFx || !!this.arriveFx || !!s.travel, wide = this.overview?.phase === 'out';
    const room = this.roomNow(), k = this.camCut() ? 1 : 1 - Math.exp(-dt / CLOSE.ms), to = (a: number, b: number) => { const n = a + (b - a) * k; return Math.abs(b - n) < 0.002 ? b : n; };
    if (room) this.room = room;
    this.huntK = to(this.huntK, s.stay?.flat ? 1 : 0);
    this.near = to(this.near, Math.log(!play ? CLOSE.wide : up ? CLOSE.roof : CLOSE.street));
    // Up on a roof only what you can't see from there goes dim, and the higher you are the further you see.
    const h = play && !s.scout ? runnerLevel(s).h : 0;
    this.dark = to(this.dark, !play || shot ? 0 : h > 0 ? SIGHT.roof : up || wide ? 0 : 1);
    this.far = to(this.far, h > 0 ? roofReach(h) : SIGHT.far);
    this.roomK = to(this.roomK, room && !wide ? 1 : 0);
    if (!this.roomK) this.room = null;
    // A dumpster has its own dark (decision 173), and so does a trip's map.
    const own = (s.runner.hiding && !s.scout) || s.travel ? 0 : 1;
    this.view.dark = this.dark * own; this.view.far = this.far; this.view.room = this.room; this.view.roomK = this.roomK * own;
    const on = this.roomK ? this.shown(now)?.on : null; this.view.pick = on?.kind === 'spot' ? on.ref?.piece ?? null : null;
    this.view.doorPill = this.onDoor(this.shown(now));
  }
  /** What stays free under the room while you look for a bug: your buttons, unless they stand beside it. */
  private huntUnder() { return this.view.h < PILL_BESIDE ? 0 : this.huntTight() ? HUNT_ROOM.one : HUNT_ROOM.under; }
  private huntTight() { return this.view.h >= PILL_BESIDE && this.layout.bottom - this.layout.top < HUNT_ROOM.tight; }
  /** What the flat and your buttons share, from top to bottom (screen points). */
  private huntSpace() { const on = this.huntTight(); return { top: this.layout.top + (on || this.view.h < PILL_BESIDE ? HUNT_ROOM.bubble : 0), bottom: this.layout.bottom + (on ? HUNT_ROOM.more : 0) }; }
  /** How far down your answers may stand. */
  answersBottom() { return this.s.stay?.flat ? this.huntSpace().bottom : this.view.bottom; }
  private tw(now: number) {
    this.closeCam(now);
    const v = this.view, e = this.engageZoom(now), c = this.chaseZoom(now), hand = this.handZoom(now), street = hand * baseTw(v.w, v.h) * ZOOMS[this.zoom % ZOOMS.length] * Math.exp(this.near) * this.cineZoom(now) * Math.max(e, c);
    if (!this.roomK) return street;
    const free = this.layout.bottom - this.layout.top, room = hand * Math.min(v.w * CLOSE.room, free * CLOSE.roomTall), sp = this.huntSpace(), hunt = Math.min(v.w * HUNT_ROOM.wide, (sp.bottom - sp.top - this.huntUnder()) / HUNT_ROOM.tall), fit = room + (hunt - room) * this.huntK;
    return Math.exp(Math.log(street) + (Math.log(fit) - Math.log(street)) * this.roomK);
  }
  /** The mouse over the city (web): what's under it, and whether it can be acted on from here. */
  private hoverPt: { x: number; y: number } | null = null;
  private hoverHit(pt = this.hoverPt): ({ kind: 'npc'; id: number } | { kind: 'hunter'; id: number } | { kind: 'rival'; id: number } | Stranger | { kind: 'spot'; p: Pos; spot: string; obj?: HitObj }) & { reach: boolean } | null {
    const s = this.s;
    if (!pt || !this.started || this.screen !== 'none' || s.result || s.travel || s.scout || inputLocked(s)) return null;
    const scale = this.view.tw / 64, near = (xs: { id: number; x: number; y: number }[]) => xs.map((x) => ({ id: x.id, d: offBody(x, pt, scale) })).filter((x) => x.d <= HIT_PAD.hover * scale).sort((a, b) => a.d - b.d)[0];
    const h = near(drawnHunters);
    if (h) return { kind: 'hunter', id: h.id, reach: false };
    const x = near(drawnRivals);
    if (x) { const b = s.rivals?.[x.id]?.body; return { kind: 'rival', id: x.id, reach: !!b && dist(b.pos, s.runner.pos) <= SHOUT_REACH }; }
    const under = this.drawnAt(pt), w = this.strangerUnder(pt, under);
    if (w) return { ...w, reach: true };
    // Whatever is drawn front-most under the pointer: a person, or an object by its own model (not the cell it stands on).
    for (const q of under) {
      if (q.npc) return { kind: 'npc', id: q.npc.id, reach: dist(q.npc.pos, s.runner.pos) <= ACT_REACH };
      const o = q.obj!, sp = spotsNear(s, o.p).filter((x) => belongs(o, x));
      if (sp.length) return { kind: 'spot', p: o.p, spot: o.spot, obj: o, reach: Math.min(...sp.map((x) => dist(x.at, s.runner.pos))) <= ACT_REACH };
    }
    // Else the floor's own spot.
    const p = this.tileAt(pt.x, pt.y);
    if (!grid(s).inBounds(p) || this.inOwnRoom(p)) return null;
    const sp = spotsNear(s, p).filter((x) => !OBJECT_SPOTS.has(x.spot));
    if (!sp.length) return null;
    return { kind: 'spot', p: sp[0].at, spot: sp[0].spot, reach: Math.min(...sp.map((x) => dist(x.at, s.runner.pos))) <= ACT_REACH };
  }
  /** The people a pointer can find: those drawn this frame, none from up on a roof. */
  private people() { const s = this.s; return onRoof(s) || bare(s) ? [] : drawnNpcs.flatMap((x) => { const n = s.npcs[x.id]; return n && this.tappable(n) ? [{ n, x: x.x, y: x.y }] : []; }); }
  /** The passer-by, or guest of your room, drawn right under a point. Only their own body counts, for a finger too: a busy sidewalk
   *  is there to be walked on. Outdoors whatever is drawn in front of them wins; in a room the furniture does wherever the two
   *  overlap (it is what you came for), all but the dance floor, which is nothing but dancers. */
  private strangerUnder(pt: { x: number; y: number }, under: { npc?: Npc; obj?: HitObj; me?: boolean; rival?: number; d: number; depth: number }[]): Stranger | null {
    const s = this.s, scale = this.view.tw / 64, kind = this.roomHere() ? 'guest' as const : 'walker' as const;
    const hit = (kind === 'guest' ? drawnGuests : drawnWalkers).flatMap((q) => {
      const x = { kind, id: q.id }, p = thingPos(s, x), d = offBody(q, pt, scale), c = p && tileToCell(p);
      return c && d <= HIT_PAD.hover * scale && dist(p, s.runner.pos) <= ACT_REACH && markOf(s, x) ? [{ x, d, depth: c.x + c.y }] : [];
    }).sort((a, b) => a.d - b.d || b.depth - a.depth)[0];
    if (!hit) return null;
    const pieceWins = (q: { obj?: HitObj; d: number }) => q.obj!.piece !== 'floor' && q.d <= hit.d + HIT_PAD.hover * scale && !!markOf(s, this.spotThing({ p: q.obj!.p, spot: q.obj!.spot, obj: q.obj }));
    if (under.some((q) => (kind === 'guest' && q.obj ? pieceWins(q) : q.d < hit.d || (q.d === hit.d && (!q.obj || q.depth > hit.depth))))) return null;
    return hit.x;
  }
  /** Every person and object drawn under a mouse: the front-most first, then those it only just misses. */
  private drawnAt(pt: { x: number; y: number }): { npc?: Npc; obj?: HitObj; d: number; depth: number }[] {
    const scale = this.view.tw / 64, pad = HIT_PAD.hover * scale;
    const all: { npc?: Npc; obj?: HitObj; d: number; depth: number }[] = objectsAt(this.view, this.objectsHere(), pt, pad).map(({ o, d }) => ({ obj: o, d, depth: o.depth }));
    for (const q of this.people()) { const d = offBody(q, pt, scale), c = tileToCell(q.n.pos); if (d <= pad) all.push({ npc: q.n, d, depth: c.x + c.y }); }
    return all.sort((a, b) => a.d - b.d || b.depth - a.depth);
  }
  /** What a tap or click lands on: your own body, the crew, people and objects by what is drawn at that point, front-most
   *  first. A `finger` that lands on nothing takes the closest outline within its reach, but never you. */
  private touched(pt: { x: number; y: number }, finger: boolean): { me?: boolean; rival?: number; npc?: Npc; obj?: HitObj; d: number; depth: number }[] {
    const scale = this.view.tw / 64, pad = finger ? FINGER : HIT_PAD.hover * scale, thing = finger && !this.roomHere() ? HIT_PAD.tap * scale : pad, out: ReturnType<Game['touched']> = [];
    // An object with nothing to do now lets the finger through to what is behind it.
    for (const { o, d } of objectsAt(this.view, this.objectsHere(), pt, thing)) if (!finger || !o.piece || markOf(this.s, this.spotThing({ p: o.p, spot: o.spot, obj: o }))) out.push({ obj: o, d, depth: o.depth });
    const body = (q: { x: number; y: number }, pos: Pos, x: { me?: boolean; rival?: number; npc?: Npc }) => { const d = offBody(q, pt, scale), c = tileToCell(pos); if (d <= (x.me ? 0 : pad)) out.push({ ...x, d, depth: c.x + c.y }); };
    for (const q of this.people()) body(q, q.n.pos, { npc: q.n });
    for (const q of drawnRivals) { const b = this.s.rivals?.[q.id]?.body; if (b) body(q, b.pos, { rival: q.id }); }
    if (this.heroUnder(pt)) body(this.bodyOnScreen()!, this.s.runner.pos, { me: true });
    return out.sort((a, b) => a.d - b.d || b.depth - a.depth);
  }
  /** Everything within `near` tiles of point `c` (in tiles), nearest first: how far its edge, or a person's feet, is from it.
   *  `me`: you stand there and look at `c`, so nothing behind you, and no room you are not at the door of. `face`: only what
   *  lies roughly that way from `c`. */
  private thingsBy(c: Pos, near: number, people: Npc[], me?: Pos, face?: Pos): { x: Thing; d: number }[] {
    const s = this.s, r = s.runner, g = grid(s), up = onRoof(s), room = this.roomHere(), out: { x: Thing; d: number }[] = [];
    const add = (x: Thing, gap: (q: Pos) => number) => { const d = gap(c); if (d <= near && (!me || d <= gap(me) + PICK.ahead / 2) && (!face || gap({ x: c.x + face.x * d, y: c.y + face.y * d }) <= d * LOOK_ASIDE)) out.push({ x, d }); };
    const point = (p: Pos) => (q: Pos) => Math.hypot(p.x + 0.5 - q.x, p.y + 0.5 - q.y);
    const cells = (cs: Pos[]) => (q: Pos) => Math.min(...cs.map((k) => Math.hypot(Math.max(k.x * SCALE - q.x, 0, q.x - (k.x + 1) * SCALE), Math.max(k.y * SCALE - q.y, 0, q.y - (k.y + 1) * SCALE))));
    for (const o of [...this.objectsHere(), ...(room && !INDOOR.has(g.cellAt(r.pos) as Cell) ? this.outdoorObjects() : [])]) {
      const edge = (q: Pos) => groundGap(o, { x: q.x / SCALE, y: q.y / SCALE }) * SCALE, z = o.spot === 'cable' ? roofs(s).cables[o.dest ?? -1] : undefined;
      // You stand at a cable's mast to ride it: a step along the line is what you look at.
      const l = z ? dist(z.from, z.to) : 0, line = z && point({ x: z.from.x + (z.to.x - z.from.x) / l, y: z.from.y + (z.to.y - z.from.y) / l });
      add(this.spotThing({ p: o.p, spot: o.spot, obj: o }), line ? (q) => Math.min(edge(q), line(q)) : edge);
    }
    for (const n of people) add({ kind: 'npc', id: n.id }, point(n.pos));
    const el = liftable(s);
    if (el && g.lineOfSight(r.pos, el.pos)) add({ kind: 'hunter', id: el.id }, point(el.pos));
    if (!up) for (const q of drawnRivals) { const b = s.rivals?.[q.id]?.body; if (b && this.hears(q.id) && dist(b.pos, r.pos) <= SHOUT_REACH) add({ kind: 'rival', id: q.id }, point(b.pos)); }
    for (const q of up ? [] : room ? drawnGuests : drawnWalkers) { const x = { kind: room ? 'guest' as const : 'walker' as const, id: q.id }, p = thingPos(s, x); if (p) add(x, point(p)); }
    if (!up && !room) {
      for (const v of s.traffic?.cars ?? []) if (v.parked) {
        // The nearest point of its middle line, less half its width.
        const ux = Math.cos(v.dir), uy = Math.sin(v.dir), h = VEH[v.kind].len / 2;
        add({ kind: 'spot', spot: 'traffic', p: { x: Math.round(v.pos.x), y: Math.round(v.pos.y) } }, (q) => { const x = q.x - v.pos.x, y = q.y - v.pos.y, a = Math.max(-h, Math.min(h, x * ux + y * uy)); return Math.max(0, Math.hypot(x - ux * a, y - uy * a) - VEH[v.kind].wid / 2); });
      }
      // The pieces of a room from outside, or its locked door.
      const at = cellOf(c), n = Math.ceil(near / SCALE) + 1;
      for (let y = at.y - n; y <= at.y + n; y++) for (let x = at.x - n; x <= at.x + n; x++) {
        if (!INDOOR.has(g.rows[y]?.[x] as Cell) || (me && !roomInReach(g, { x, y }, r.pos))) continue;
        const door = roomDoorCell(g.rows, x, y), whole = cells(door ? [{ x, y }, door] : [{ x, y }]);
        for (const { x: q, o } of this.roomThings({ x, y })) add(q, o ? (p) => groundGap(o, { x: p.x / SCALE, y: p.y / SCALE }) * SCALE : whole);
      }
    }
    return out.sort((a, b) => a.d - b.d);
  }
  /** The ground at a tile, if it has a step to take: a lawn, or a place for your part. */
  private ground(p: Pos): Extract<Thing, { kind: 'spot' }> | null { const x = this.floorThing(p); return x && (x.spot === 'park' || x.spot === 'part') && this.floorInReach(x) ? x : null; }
  /** The mark on what is nearest to where the mouse lands on the ground; in a room seen from outside, a piece drawn right
   *  under it first. */
  private nearestTo(pt: { x: number; y: number }): GameMark | null {
    const o = this.roomPieceUnder(pt), on = o && this.markOn(this.spotThing({ p: o.p, spot: o.spot, obj: o }));
    if (on) return { ...on, near: true };
    const told = o && this.toldOn(this.spotThing({ p: o.p, spot: o.spot, obj: o }));
    if (told) return { ...told, hover: true };
    const at = this.groundAt(pt.x, pt.y), floor = this.ground({ x: Math.floor(at.x), y: Math.floor(at.y) }), m = floor && this.markOn(floor);
    for (const q of this.thingsBy(at, m ? PICK.front : PICK.around, this.people().map((x) => x.n))) { const k = this.markOn(q.x); if (k) return { ...k, near: true }; }
    return m && { ...m, hover: true };
  }
  /** What you can point at from where you are (QA, Dec 2026: the object itself, not its tile): the street's props, ladders
   *  and the dead drops in sight from the street; your own roof's gear (ladder tops, cables) up there. */
  objectsHere(): HitObj[] {
    const s = this.s, room = this.roomHere();
    // Indoors, only the room's own furniture (decision 223).
    if (room) {
      const list = this.piecesOf(room);
      for (const c of s.clues) if (c.d === s.d && this.inOwnRoom(c.at)) list.push(clueObject(c.at));
      for (const q of bagSpots(s)) if (this.inOwnRoom(q.bag)) list.push(bagObject(q.bag));
      return list;
    }
    return this.outdoorObjects();
  }
  /** The furniture of the room at cell `c`. */
  private piecesOf(c: Pos): HitObj[] { const s = this.s; return roomObjects(spotsNear(s, centre(c)).find((x) => ROOM_SPOTS.has(x.spot))?.spot ?? '', placeAt(district(s), c)!, c.x, c.y, doorFacing(grid(s).rows, c.x, c.y) ?? [1, 0]); }
  /** The piece drawn under a point in a room you are not in. */
  private roomPieceUnder(pt: { x: number; y: number }): HitObj | null {
    const s = this.s, at = cellOf(this.groundAt(pt.x, pt.y));
    if (onRoof(s) || this.roomHere() || bare(s)) return null;
    // What stands up in a room is drawn above its own ground: the cells in front of the point count too.
    const cells = [at, { x: at.x + 1, y: at.y }, { x: at.x, y: at.y + 1 }].filter((c) => INDOOR.has(grid(s).rows[c.y]?.[c.x] as Cell));
    return objectAt(this.view, cells.flatMap((c) => this.roomThings(c).flatMap((q) => (q.o ? [q.o] : []))), pt, 0);
  }
  /** The street's objects, or your roof's: also what stands beside a doorway while you are in it. */
  private outdoorObjects(): HitObj[] {
    const s = this.s, R = roofs(s), up = onRoof(s), list = objectsFor(staticObjects(district(s), R), up, up ? islandAt(R, s.runner.pos) : -1);
    if (!up) { const g = grid(s); for (const c of s.clues) if (c.d === s.d && dist(c.at, s.runner.pos) < 60 && g.lineOfSight(s.runner.pos, c.at)) list.push(clueObject(c.at)); for (const q of bagSpots(s)) if (dist(q.bag, s.runner.pos) < 60 && g.lineOfSight(s.runner.pos, q.bag)) list.push(bagObject(q.bag)); const shelf = shelfHere(s); if (shelf) list.push(shelfObject(shelf)); for (const q of washLines(district(s))) if (dist(q.at, s.runner.pos) < 60 && wallStands(district(s), q.x, q.y) > 0.9 && g.lineOfSight(s.runner.pos, q.at)) list.push(lineObject(q, linesOut(s.t) && !spotWait(s, 'unpeg', q.at).wait)); const door = this.doorHere(); if (door) list.push(door); }
    return list;
  }
  /** The backdoor, as soon as it is drawn: you have seen it, and it is in this district. */
  private doorHere(): HitObj | null { const s = this.s; return s.exit.d === s.d && doorLead(s) === 'found' ? doorObject(backdoorOf(s), s.exit.at) : null; }
  /** The room you are in, its front area by the street included. */
  private roomHere(): Pos | null { return this.s.runner ? roomIn(this.s) : null; }
  /** Indoors a pointer finds the people in the room with you: whoever runs it, and a customer who has something to say to you
   *  (the others let it through to what is behind them). */
  private tappable(n: Npc) { const s = this.s; return !this.roomHere() || (this.inOwnRoom(n.pos) && (staffOnPost(s, n) || s.talk?.npc === n.id || !!markOf(s, { kind: 'npc', id: n.id }))); }
  private inOwnRoom(p: Pos) { const c = this.roomHere(), q = c && roomCell(grid(this.s), p); return !!q && eqPos(c!, q); }
  /** The object drawn under a screen point, within `pad` px of its outline. */
  objectUnder(pt: { x: number; y: number }, pad: number): HitObj | null { return objectAt(this.view, this.objectsHere(), pt, pad); }
  /** The outline a glowing spot gets: its object's own shape, or null for the floor (a cell outline). */
  private shapeOf(ref: ObjRef | undefined): { x: number; y: number }[][] | undefined {
    if (!ref) return undefined;
    const clues = this.s.clues.filter((c) => c.d === this.s.d).map((c) => c.at), o = findObject(this.objectsHere(), ref, clues) ?? (this.roomHere() ? findObject(this.outdoorObjects(), ref, clues) : ref.piece ? findObject(this.piecesOf(cellOf(ref.p)), ref) : null);
    return o ? silhouette(this.view, o) : undefined;
  }
  /** The tile under a screen point on your own level (decision 174): roof tops while you're up there (the front-most roof
   *  drawn at that point), the street otherwise. Ladders are the only way between the two. */
  tileAt(sx: number, sy: number): Pos { const p = this.groundAt(sx, sy); return { x: Math.floor(p.x), y: Math.floor(p.y) }; }
  /** The exact point in the world under a screen point, in tiles. */
  private groundAt(sx: number, sy: number): Pos {
    const s = this.s, v = this.view, at = (h: number) => { const c = toCell(v, sx, sy + h * v.tw * 0.2); return { x: c.x * SCALE, y: c.y * SCALE }; };
    // On the way up a ladder a roof you point at is a roof, not the street behind it.
    const up = traversal(s)?.verb === 'climb';
    if (!onRoof(s) && !up) return at(0);
    const R = roofs(s);
    for (let h = 9; h >= 1; h--) { const p = at(h); if (storeysAt(R, { x: Math.floor(p.x), y: Math.floor(p.y) }) === h) return p; }
    return at(up ? 0 : Math.max(1, storeysAt(R, s.runner.pos)));
  }
  /** Where the runner stands on screen, lifted onto the roof while up there. */
  /** Where you stood last frame, and since when you have not moved. */
  private stoodAt: Pos = { x: -1, y: -1 };
  private stillSince = -1e9;
  /** Whether this mark shows its words, or only its circle (pill.ts). */
  pillFull(m: GameMark) { return pillFull(this.s, m, this.frameNow - this.stillSince); }
  /** How fast the clock runs when it runs: 1 is normal speed. Only safe sleep speeds it up by itself; the rest is your key. */
  timeMult() {
    const s = this.s;
    return s.onboard || s.scout || s.tail || sweeping(s) || talkNow(s) ? 1 : safeAsleep(s) ? FAST_FF : SPEED_MULT[this.speed] || 1;
  }
  /** The part of the screen you fill: the whole phone booth while you use one. */
  meBox() {
    const at = this.meOnScreen(), k = this.view.tw / 64, a = this.s.runner.current?.action, booth = a?.kind === 'spot' && a.spot === 'phone' ? cellOf(a.at) : null;
    if (!booth) return { x: at.x - 8 * k, y: at.y - 25 * k, w: 16 * k, h: 28 * k };
    const b = toScreen(this.view, booth.x + 0.5, booth.y + 0.5);
    return { x: b.x - 12 * k, y: b.y - 39 * k, w: 24 * k, h: 42 * k };
  }
  meOnScreen() {
    const s = this.s, me = tileToCell(s.runner.pos), ms = toScreen(this.view, me.x, me.y);
    return onRoof(s) ? { x: ms.x, y: ms.y - storeysAt(roofs(s), s.runner.pos) * this.view.tw * 0.2 } : ms;
  }
  /** The pointer moved over the city (null: it left). Says whether a click does something there; what it does is on the
   *  mark (`shown`). */
  hover(pt: { x: number; y: number } | null): { pointer: boolean } {
    const was = this.hoverSig;
    this.hoverPt = pt; this.hoverCache.at = -1e9;
    const m = this.hoverMark(), h = pt && !m?.hover ? this.hoverHit() : null;
    this.hoverSig = !m ? '' : `${!m.on ? '' : m.on.kind === 'goal' ? 'goal' : thingKey(m.on)}|${m.step.id}`;
    if (this.hoverSig !== was) this.emit();
    return { pointer: (!!m?.hover && !m.step.tells) || (h?.kind === 'rival' && h.reach) };
  }
  private hoverSig = '';
  private yawAt = -1e9;
  private hoverCache: { at: number; m: GameMark | null | undefined } = { at: -1e9, m: undefined };
  /** The mark the mouse chooses: on the thing nearest to where it points, and what it points right at is nearest of all.
   *  Null: nothing there. Undefined: the mouse is not choosing; it is off the city, or something is under way (a chat,
   *  hiding) and it points at nothing else. */
  private hoverMark(now = this.frameNow): GameMark | null | undefined {
    const c = this.hoverCache;
    if (now - c.at < 100 && now >= c.at) return c.m;
    const was = c.m;
    c.at = now; c.m = undefined;
    const pt = this.hoverPt, s = this.s;
    if (!pt || this.overview || this.breakout || !this.started || this.screen !== 'none' || s.result || s.travel || s.scout || s.escort || inputLocked(s)) return undefined;
    // On the pill itself: it stays on its thing, so you can press it.
    const b = this.view.pill;
    if (was?.near && was.on && was.on.kind !== 'goal' && b && pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) { const m = this.markOn(was.on); if (m) return (c.m = { ...m, near: true }); }
    const way = this.underWay(), h = this.hoverHit();
    if (way && this.heroUnder(pt)) return undefined;
    const goal = this.goalUnder(pt, h?.kind === 'npc' ? h.id : null);
    if (goal) return (c.m = { ...this.goalMark(goal.at), hover: true });
    const on = this.markUnder(pt, h);
    if (on) return (c.m = { ...on, hover: true });
    // Right on something you used up: why, and until when.
    const told = !way && this.toldUnder(h);
    if (told) return (c.m = { ...told, hover: true });
    return way ? undefined : (c.m = this.nearestTo(pt) ?? this.walkOn());
  }
  /** The mark on the person or object drawn right under the mouse, never on the ground itself. `h`: what the mouse is on. */
  private markUnder(pt: { x: number; y: number }, h: ReturnType<Game['hoverHit']>): GameMark | null {
    if (h?.kind === 'hunter') return null;
    if (h?.kind === 'rival') return h.reach && this.hears(h.id) ? this.markOn({ kind: 'rival', id: h.id }) : null;
    if (h?.kind === 'walker' || h?.kind === 'guest') { const m = this.markOn({ kind: h.kind, id: h.id }); if (m) return m; }
    for (const q of this.drawnAt(pt)) {
      const m = this.markOn(q.npc ? { kind: 'npc', id: q.npc.id } : this.spotThing({ p: q.obj!.p, spot: q.obj!.spot, obj: q.obj }));
      if (m) return m;
    }
    return null;
  }
  /** The tip on the thing the mouse is on (`h`), if it has nothing to do for now. */
  private toldUnder(h: ReturnType<Game['hoverHit']>): GameMark | null {
    if (h?.kind !== 'spot') return null;
    if (h.obj) return this.toldOn(this.spotThing(h));
    const car = h.spot === 'traffic' ? this.s.traffic?.cars.filter((v) => v.parked).sort((a, b) => dist(a.pos, h.p) - dist(b.pos, h.p))[0] : null;
    return car ? this.toldOn({ kind: 'spot', spot: 'traffic', p: { x: Math.round(car.pos.x), y: Math.round(car.pos.y) } }) : null;
  }
  /** What a double click here acts on: the person or object under the mouse, or one of the crew in earshot. Null on the
   *  ground, on yourself and on a goal's pin: a double click runs there. */
  private clickable(pt: { x: number; y: number }): Thing | null {
    if (this.heroUnder(pt)) return null;
    const h = this.hoverHit(pt);
    if (h?.kind === 'rival') return h.reach ? { kind: 'rival', id: h.id } : null;
    if (this.goalUnder(pt, h?.kind === 'npc' ? h.id : null)) return null;
    const on = this.markUnder(pt, h)?.on;
    return on && on.kind !== 'goal' ? on : null;
  }
  /** The one mark on screen: with the mouse on the city the one it chooses, else the one Act has. */
  shown(now = this.frameNow): GameMark | null { const m = this.hoverMark(now); return m === undefined ? this.mark(now) : m; }
  /** Where you can be pointed at. In a dumpster that is your head over the edge you peek over; under the lid, nowhere. */
  private bodyOnScreen(): { x: number; y: number } | null {
    const r = this.s.runner;
    if (!r.hiding || !r.bin) return this.meOnScreen();
    if (r.peek == null) return null;
    const e = binEdge(r.bin, r.peek).o, c = tileToCell({ x: r.bin.x + (e.x - r.bin.x) * 0.85, y: r.bin.y + (e.y - r.bin.y) * 0.85 });
    return toScreen(this.view, c.x, c.y);
  }
  /** The dumpster you are in, or your head over its rim, is what lies under this point. */
  private onMyBin(pt: { x: number; y: number }, finger: boolean): boolean {
    const r = this.s.runner;
    if (!r.hiding || !r.bin) return false;
    const top = this.touched(pt, finger)[0], a = cellOf(r.bin), b = top?.obj?.spot === 'bin' ? cellOf(top.obj.p) : null;
    return !!top?.me || (!!b && a.x === b.x && a.y === b.y);
  }
  /** Back under the lid. A push still held is spent, or it would lift the lid again at once. */
  private duck() {
    peek(this.s, null);
    if (this.held) { this.pushSpent = true; this.held = null; this.letGo(); }
    sfx.sfx('tap'); sfx.buzz(12);
    this.markCache.at = this.hoverCache.at = -1e9; this.look(); this.emit();
  }
  /** A click on your own hero does what the mark says. */
  private heroUnder(pt: { x: number; y: number }) {
    const ms = this.bodyOnScreen(), scale = this.view.tw / 64, m = this.mark();
    // A tap on yourself is about what is by you, not about what you look at down the street.
    return !!ms && offBody(ms, pt, scale) === 0 && !!m && !m.far && !m.step.tells && (onRoof(this.s) || !fenceHop(this.s, cellOf(this.tileAt(pt.x, pt.y))));
  }
  /** The goal waiting on your GPS (decision 138), if its pin or the friend waiting there is under this point. */
  private goalUnder(pt: { x: number; y: number }, npc: number | null) {
    const goal = this.walkGoal(), v = this.view;
    if (!goal) return null;
    const gc = tileToCell(goal.at), gp = toScreen(v, gc.x, gc.y);
    return (npc !== null && npc === goal.npc) || Math.hypot(gp.x - pt.x, gp.y - v.tw * 0.3 - pt.y) < Math.max(26, 30 * v.tw / 64) ? goal : null;
  }
  /** Your part is taken up from close by; a lawn or a room from anywhere. */
  private floorInReach(x: Extract<Thing, { kind: 'spot' }>) { return x.spot !== 'part' || bare(this.s) || dist(x.p, this.s.runner.pos) < 4; }
  private onDoor(m: GameMark | null | undefined) { return m?.on?.kind === 'spot' && m.on.spot === 'exit'; }
  private spotThing(h: { p: Pos; spot: string; obj?: HitObj }): Thing {
    return { kind: 'spot', p: h.p, spot: h.spot, ref: h.obj && { spot: h.obj.spot, p: h.obj.p, dest: h.obj.dest, piece: h.obj.piece } };
  }
  /** Everything that glows this frame. */
  private glowsNow(now: number): Glow[] {
    const s = this.s, out: Glow[] = [];
    if (!this.started || this.screen !== 'none' || s.result || s.travel || inputLocked(s) || this.overview) return out;
    const W = SIGN.rim;
    const hm = this.shown(now), tm = hm?.hover || hm?.step.tells ? null : hm?.on;
    if (tm?.kind === 'npc') out.push({ kind: 'npc', id: tm.id, col: W, k: 0.9 });
    else if (tm?.kind === 'spot') out.push({ kind: 'spot', p: tm.p, shape: this.shapeOf(tm.ref), col: W, k: 0.9 });
    else if (tm?.kind === 'hunter') out.push({ kind: 'hunter', id: tm.id, col: W, k: 0.9 });
    else if (tm?.kind === 'walker' || tm?.kind === 'guest') out.push({ kind: tm.kind, id: tm.id, col: W, k: 0.9 });
    else if (tm?.kind === 'rival') { const x = s.rivals?.[tm.id]; if (x) out.push({ kind: 'rival', id: tm.id, col: rivalColour(x), k: 0.9 }); }
    const h = this.hoverHit();
    // A piece in a room from outside glows by itself, not its whole room.
    if (h && !(h.kind === 'spot' && !h.obj && tm?.kind === 'spot' && tm.ref?.piece)) {
      if (h.kind === 'hunter') out.push({ kind: 'hunter', id: h.id, col: SIGN.danger, k: 1 });
      else if (h.kind === 'rival') { const x = s.rivals?.[h.id]; if (x) out.push({ kind: 'rival', id: h.id, col: rivalColour(x), k: h.reach ? 1 : 0.5 }); }
      else if (h.kind === 'npc' || h.kind === 'walker' || h.kind === 'guest') out.push({ kind: h.kind, id: h.id, col: W, k: h.reach ? 1 : 0.45 });
      else out.push({ kind: 'spot', p: h.p, shape: h.obj ? silhouette(this.view, h.obj) : undefined, col: W, k: h.reach ? 1 : 0.45 });
    }
    // The open backdoor glows green once you're close, so it reads as the way out; with the mark on it, it has the mark's rim.
    const door = canEscape(s) && dist(s.runner.pos, s.exit.at) < 12 && !this.onDoor(hm) ? this.doorHere() : null;
    if (door) out.push({ kind: 'spot', p: s.exit.at, shape: silhouette(this.view, door), col: SIGN.mint, k: 1 });
    return out;
  }
  /** A waypoint set by pressing the city map (owner, Dec 2026): a district and the exact spot pressed in it (`at`), plus
   *  the street tile nearest it where the walk ends (`walk`). In another district the route leads to the road out toward
   *  it; once you're in its district the pin sits on that exact spot. It clears once you get there. */
  gpsPin: MapPin | null = null;
  setPin(d: number, fx: number, fy: number) {
    this.gpsPin = pinFromMap(d, fx, fy);
    sfx.sfx('toast'); sfx.buzz(12);
    this.s.toasts.push({ t: this.s.t, text: t('📍 Waypoint set{0}', d === this.s.d ? '' : t(' in {0}', CITY[d].name)) });
    this.emit();
  }
  /** The map's cursor (owner, Dec 2026): Ⓐ on a district puts it there, and the next Ⓐ sets the waypoint under it. 0..1 across
   *  the district's plan. It moves on every frame, so its drawing listens to it alone (`onAim`), not to the whole game. */
  mapAim: { d: number; x: number; y: number } | null = null;
  private aimSubs = new Set<() => void>();
  onAim = (f: () => void) => { this.aimSubs.add(f); return () => { this.aimSubs.delete(f); }; };
  private putAim(a: { d: number; x: number; y: number } | null) { this.mapAim = a; for (const f of this.aimSubs) f(); }
  /** Starts on the waypoint if this district has it, to correct it, else in the middle. */
  startAim(d: number) {
    if (!this.mapOpen || this.s.travel || this.mapSettling()) return;
    this.putAim({ d, ...(this.gpsPin?.d === d ? pinOnPlan(this.gpsPin) : { x: 0.5, y: 0.5 }) }); this.emit();
  }
  /** Pushed by `x`, `y` (-1..1) for `sec`: a light push creeps, and it stays inside the district. */
  private moveAim(x: number, y: number, sec: number) {
    const a = this.mapAim; if (!a) return;
    const g = CITY[a.d].grid, by = Math.min(1, Math.hypot(x, y)) * AIM_PER_S * sec, in1 = (v: number) => Math.max(0, Math.min(1, v));
    this.putAim({ d: a.d, x: in1(a.x + x * by), y: in1(a.y + y * by * g.W / g.H) });
  }
  setAim() { const a = this.mapAim; if (!a) return; this.putAim(null); this.setPin(a.d, a.x, a.y); }
  endAim() { if (this.mapAim) { this.putAim(null); this.emit(); } }
  /** The waypoint on the backdoor, or on the middle of its search area (the escape plan's button). */
  pinDoor() { const go = escapePlan(this.s).go; if (go) this.setPin(go.d, (go.at.x + 0.5) / CITY[go.d].grid.W, (go.at.y + 0.5) / CITY[go.d].grid.H); }
  clearPin() { if (this.gpsPin) { this.gpsPin = null; this.emit(); } }
  /** Where the waypoint's route ends in the district you're in: the street tile at the pin, or the road out toward it. */
  pinHere(): Pos | null { return this.pinShown()?.walk ?? null; }
  /** The waypoint as the street shows it: the exact spot (`at`) and where the route there ends (`walk`). In another
   *  district there is no goal to show here (`at` null; owner, Dec 2026): only arrows, right into the road to take. */
  pinShown(): { at: Pos | null; walk: Pos } | null {
    const p = this.gpsPin, s = this.s;
    if (!p || s.travel) return null;
    if (p.d === s.d) return { at: p.at, walk: p.walk };
    // The road sign that gets you there soonest: fewest districts to cross, then the shortest walk (gpsRoute).
    const road = roadToward(s.d, s.runner.pos, p.d, p.walk);
    if (!road) return null;
    return { at: null, walk: pocketEnd(grid(s), road.side, road.lane) };
  }
  private checkPin() {
    const p = this.gpsPin, s = this.s;
    if (p && !bare(s) && p.d === s.d && !s.travel && dist(p.walk, s.runner.pos) < 3) { this.gpsPin = null; sfx.sfx('toast'); this.emit(); }
  }
  // ---------- actions from the HUD ----------
  setSpeed(i: number) {
    // The 3, 2, 1 is not a pause: no key starts the clock before GO.
    if (this.breakout) return;
    // A tip holds the clock: any key that says "go on" closes it.
    if (this.tip) { if (i) this.speed = i; else return; this.dismissTip(); sfx.sfx('speed'); return; }
    this.speed = i; sfx.sfx('speed'); if (!i) this.saveRun(); this.emit();
  }
  togglePause() { this.setSpeed(this.tip ? this.speed || 1 : this.speed ? 0 : 1); }
  /** Something happened you may want to answer: fast forward only runs up to here (decisions 199, 365). Press it again to run on
   *  to the next one. A safe night and a trip have their own pace and go on. */
  private moment() { if (this.speed > 1) { this.speed = 1; this.emit(); } }
  /** The fast key is a toggle, like pause: normal speed is when neither is lit. A safe night is fast already: no key changes that. */
  toggleFast() { if (safeAsleep(this.s)) return; this.setSpeed(this.speed === 2 && !this.tip ? 1 : 2); }
  stop() { if (inputLocked(this.s)) return; if (this.s.scout) { this.callDrone(); return; } const r = this.s.runner; if (r.peek != null && !r.current && !r.queue.length) { this.duck(); return; } cancel(this.s, 0); this.emit(); }
  approach(to: Pos) { const p = grid(this.s).nearestWalkable(to); queue(this.s, { kind: 'walk', to: p }); this.pointAt(p); if (this.speed === 0) this.speed = 1; }
  private pointAt(p: Pos) { this.waypoints = [...this.waypoints.filter((w) => w.pos.x !== p.x || w.pos.y !== p.y), { pos: p, until: this.clk.now() + WAYPOINT_MS }].slice(-4); }
  /** Live waypoints: under 3 s old, or still where the hero is walking to. */
  liveWaypoints(now: number): Pos[] {
    const ends = [this.s.runner.current?.action, ...this.s.runner.queue].map((a) => (a && 'to' in a ? (a as { to: Pos }).to : null));
    this.waypoints = this.waypoints.filter((w) => now < w.until || ends.some((e) => e && e.x === w.pos.x && e.y === w.pos.y));
    return this.waypoints.map((w) => w.pos);
  }
  openJokers() {
    if (bare(this.s) || !this.rules.hacks) return;
    sfx.sfx('cards');
    if (this.jOpen || this.lvl || this.trade || inputLocked(this.s) || this.s.result) return;
    this.jOpen = true;
    this.jSel = this.s.draft ? { kind: 'draft', i: 0 } : null;
    this.jUp = this.uploading();
    this.emit();
  }
  /** The hacks already on their way, as places in the hand: the one uploading now, then the rest in order. */
  private uploading(): number[] {
    const out: number[] = [];
    for (const j of this.s.upload?.queue ?? []) { const i = this.s.jokers.findIndex((k, at) => k === j && !out.includes(at)); if (i >= 0) out.push(i); }
    return out;
  }
  closeJokers() { if (!this.jOpen) return; this.jOpen = false; this.jSel = null; this.jUp = []; this.emit(); }
  /** The screen has room for a busy screen (a level-up, the joker draft, the new-day card): in a run, on foot, nothing
   *  else mid-beat (a tip, a cut-scene, a trip, the catch). What's going on in the street is the busy queue's part. */
  stageFree() {
    const s = this.s;
    return this.started && !s.result && !s.travel && !s.scout && !inputLocked(s) && this.screen === 'none' && !this.overview && !this.breakout && !this.cine
      && !this.departFx && !this.arriveFx && !this.tip && !this.flags.ending && !this.flags.deploying;
  }
  /** A level-up can take the screen now (decision 171): room on screen and its turn in the busy queue. Until then it
   *  waits as a pick in the bank and a LEVEL pop. */
  private levelReady() {
    this.busy.track(this.frameNow);
    return this.stageFree() && this.busy.next(this.frameNow) === 'levelup';
  }
  /** Opens the level-up screen for the oldest banked pick (decision 171): the run pauses and the burst plays; anything
   *  else open (jokers, map, log) gives way. `next` is a queued pick right after the last: a shorter burst. */
  private openLevelUp(now: number, next = false) {
    const rp = this.s.rpg;
    if (!rp || rp.picks <= 0) return;
    const q = this.lvlQueue.shift() ?? { level: rp.level, bonus: false };
    this.jOpen = false; this.jSel = null; this.mapOpen = false; this.logOpen = false;
    const ms = this.reducedMotion ? 0 : next ? LEVEL_NEXT_MS : LEVEL_BURST_MS;
    this.lvl = { id: this.uid++, ...q, at: now, ms, phase: ms ? 'burst' : 'pick', left: rp.picks - 1 };
    // A finger picks one first and then installs it: nothing is chosen for it, so nothing installs by mistake.
    this.lvlSel = this.touchPicks() ? -1 : 0;
    sfx.levelUp(next ? 0.6 : 1);
    sfx.buzz(next ? [20, 30, 40] : [25, 35, 25, 35, 40, 60, 110]);
    // Reduced motion has no slot machine: the picks are just there, so an epic drop sounds with the level-up.
    if (!ms) { const best = Math.max(0, ...(skillOffer(this.s) ?? []).map((c) => c.rarity)); if (best >= 2) sfx.epicDrop(best >= 3); }
    this.levelAt = now;
    this.emit();
  }
  /** Tap, Ⓐ or back during the burst: on to the slot machine; during the spin: every reel stops at once. */
  skipLevelBurst() {
    if (this.lvl?.phase === 'burst') this.startSpin(this.frameNow);
    else if (this.lvl?.phase === 'spin') this.landSpin(true);
  }
  /** The three slots start spinning (no spin with reduced motion: the skills are just there). */
  private startSpin(now: number) {
    if (!this.lvl) return;
    if (this.reducedMotion) { this.lvl = { ...this.lvl, phase: 'pick' }; this.emit(); return; }
    this.lvl = { ...this.lvl, phase: 'spin', spinAt: now };
    this.spinTickAt = now; this.reelsDown = 0;
    sfx.whoosh(0.5);
    this.emit();
  }
  /** Every reel down: the picks take touches. `skipped`: the rest landed at once, one heavier thunk for all of them. */
  private landSpin(skipped = false) {
    if (this.lvl?.phase !== 'spin') return;
    const o = skillOffer(this.s) ?? [];
    // Stopped early: the reels still spinning land at once, so the epic drop plays here if one of them carries it.
    const rest = Math.max(0, ...o.slice(this.reelsDown).map((c) => c.rarity));
    if (skipped) { sfx.slam(); sfx.buzz(30); if (rest >= 2) { sfx.epicDrop(rest >= 3); sfx.buzz([30, 40, 60]); } }
    this.reelsDown = LEVEL_REEL_STOPS.length;
    this.lvl = { ...this.lvl, phase: 'pick' };
    this.emit();
  }
  /** The slot machine's clock: ticks that slow down as the reels do, a thunk as each one lands (higher for rarer). */
  private spinFrame(now: number) {
    const l = this.lvl;
    if (l?.phase !== 'spin' || l.spinAt === undefined) return;
    const e = now - l.spinAt, o = skillOffer(this.s) ?? [];
    while (this.reelsDown < LEVEL_REEL_STOPS.length && e >= LEVEL_REEL_STOPS[this.reelsDown] * LEVEL_SPIN_MS) {
      const r = o[this.reelsDown]?.rarity ?? 0;
      sfx.pickup(2 + r * 3, 0.9); sfx.tick(0.55, 0.07); sfx.buzz(r >= 2 ? [25, 20, 35] : 18);
      // Owner QA: an epic or legendary drop gets its own sound the moment its reel lands (the glow is in Rewards.tsx).
      if (r >= 2) { sfx.epicDrop(r >= 3); sfx.buzz([30, 40, 60]); }
      this.reelsDown++;
    }
    if (e >= LEVEL_SPIN_MS) { this.landSpin(); return; }
    if (now >= this.spinTickAt) {
      sfx.tick(1.1 - 0.4 * (e / LEVEL_SPIN_MS), 0.03);
      // Fast at the start, slowing to a crawl by the last reel.
      this.spinTickAt = now + 45 + 190 * Math.pow(e / LEVEL_SPIN_MS, 2);
    }
  }
  /** On touch an implant takes two steps: pick it, then the button (overlay audit, 3). */
  touchPicks() { return this.lastPointer === 'touch' && (this.controlMode === 'mouse' || this.controlMode === 'twinstick'); }
  selectSkill(i: number) { if (this.lvl && this.lvlSel !== i) { this.lvlSel = i; sfx.tick(0.8); this.emit(); } }
  /** Take one of the three skills a level-up offers (decision 170). The next banked pick follows at once; after the
   *  last, the run carries on. */
  takeSkill(i: number) {
    if (this.lvl && this.lvl.phase !== 'pick') return;
    const o = pickSkill(this.s, i);
    if (!o) return;
    sfx.pickup(6 + o.rarity * 3); sfx.chime(o.rarity >= 2 ? [784, 988, 1175, 1568, 1976] : [784, 1175, 1568]); sfx.buzz(o.rarity >= 2 ? [30, 40, 60] : 20);
    this.cues.pulseFx(o.rarity >= 3 ? 'gold' : o.rarity >= 1 ? 'joker' : 'good');
    // An epic or legendary one-of-a-kind implant changes the game: it gets the big headline once the screen closes.
    const k = IMPLANTS[o.key];
    if (k.tier && o.rarity >= 2) { this.cues.beatCard('implant', t('{0} {1} online', RARITY[o.rarity].name, CAT.skill.one), k.name.toUpperCase(), k.text(1)); sfx.slam(); sfx.buzz([40, 30, 80]); }
    if (this.lvl) {
      this.lvl = null;
      if (skillOffer(this.s) && this.levelReady()) this.openLevelUp(this.frameNow, true);
    }
    this.emit();
  }
  // ---------- the fixer's trade (decision 225) ----------
  /** The fixer holds out a hand: the run pauses and you choose which hack goes. */
  private openTrade(now: number) {
    const s = this.s;
    if (!s.trade) return;
    this.trade = { id: this.uid++, phase: s.trade.prize ? 'done' : 'pick', sel: Math.max(0, s.jokers.findIndex((_, i) => tradeable(s, i))), at: now };
    sfx.sfx('cards'); sfx.buzz(20);
    this.emit();
  }
  selectTrade(i: number) {
    if (this.trade?.phase !== 'pick' || this.trade.sel === i || !tradeable(this.s, i)) return;
    this.trade = { ...this.trade, sel: i };
    sfx.tick(0.8); this.emit();
  }
  /** Tap, Ⓐ or Act: hand the hack over, stop the reel, take what it stopped on. A double tap never does two of them. */
  nextTrade() {
    const tr = this.trade;
    if (!tr) return;
    if (tr.phase === 'spin') { this.landTrade(); return; }
    if (this.frameNow - tr.at < STEP_GUARD_MS) { sfx.buzz(8); return; }
    if (tr.phase === 'done') { this.closeTrade(); return; }
    if (!tradeHack(this.s, tr.sel)) { sfx.sfx('locked'); return; }
    this.trade = { ...tr, phase: 'spin', at: this.frameNow };
    this.spinTickAt = this.frameNow;
    if (this.reducedMotion) { this.landTrade(); return; }
    sfx.sfx('joker'); sfx.buzz([15, 25, 15]);
    this.emit();
  }
  /** The reel's clock: ticks that slow to a crawl, then it lands. */
  private tradeFrame(now: number) {
    const tr = this.trade;
    if (tr?.phase !== 'spin') return;
    const k = (now - tr.at) / TRADE_SPIN_MS;
    if (k >= 1) { this.landTrade(); return; }
    if (now < this.spinTickAt) return;
    sfx.tick(1.15 - 0.45 * k, 0.03 + 0.02 * k); if (k > 0.6) sfx.buzz(6);
    this.spinTickAt = now + 45 + 260 * k * k;
  }
  /** The reel stops: the better the prize, the louder. Traced hacks give themselves away a beat later. */
  private landTrade() {
    const tr = this.trade, got = this.s.trade;
    if (tr?.phase !== 'spin' || !got?.prize) return;
    const tier = tradeTier(got);
    this.trade = { ...tr, phase: 'done', at: this.frameNow };
    sfx.slam();
    if (tier < 0) { sfx.sfx('bad'); sfx.buzz(60); }
    else if (tier < 2) { sfx.pickup(4 + tier * 3); sfx.chime(tier ? [784, 988, 1175, 1568] : [784, 1175, 1568]); sfx.buzz([25, 20, 35]); }
    else { sfx.epicDrop(tier > 2); sfx.buzz(tier > 2 ? [40, 30, 60, 30, 110] : [30, 40, 60]); rumble(tier > 2 ? 420 : 240, tier > 2 ? 1 : 0.7); }
    const id = tr.id;
    if (got.traced) this.later(() => { if (this.trade?.id === id) { sfx.warnSting(); sfx.buzz([70, 40, 70]); } }, this.reducedMotion ? 0 : TRADE_TRACE_MS);
    this.emit();
  }
  /** Keep your hacks, or take what the reel stopped on; the run carries on. */
  closeTrade() {
    const tr = this.trade, got = this.s.trade;
    if (!tr || tr.phase === 'spin') return;
    this.trade = null;
    if (got?.prize) {
      const tier = tradeTier(got);
      takeTrade(this.s);
      if (tier >= 0) { sfx.sfx('confirm'); this.cues.pulseFx(tier >= 3 ? 'gold' : tier >= 1 ? 'joker' : 'good'); } else sfx.sfx('close');
      if (got.got) this.jokerTook = Date.now();
    } else { leaveTrade(this.s); sfx.sfx('close'); }
    this.emit();
  }
  toggleJokers() { if (this.jOpen) this.closeJokers(); else this.openJokers(); }
  selectJoker(kind: 'hand' | 'draft', i: number) {
    // Choosing what to replace stays that until you go back to the new hacks.
    const swap = kind === 'hand' ? this.jSel?.swap : undefined;
    this.jSel = swap === undefined ? { kind, i } : { kind, i, swap };
    // Back to the new hacks: what you picked to upload is off again, what was already on its way stays.
    if (kind === 'draft') this.jUp = this.uploading();
    sfx.tick(0.8); this.emit();
  }
  /** A press on a hack in your hand: it joins the upload as the last one, and a second press takes it out again. */
  toggleUpload(i: number) {
    const s = this.s, j = s.jokers[i];
    if (!j) return;
    const on = this.jUp.includes(i);
    // A burner deck keeps its hacks and recharges them: the same one can't go twice.
    if (!on && (jokerWait(s, j) > 0 || (hacksRecharge(s) && this.jUp.some((k) => s.jokers[k] === j)))) { sfx.sfx('locked'); if (!s.draft) this.jSel = { kind: 'hand', i }; this.emit(); return; }
    this.jUp = on ? this.jUp.filter((k) => k !== i) : [...this.jUp, i];
    this.jSel = s.draft && !this.jUp.length ? { kind: 'draft', i: 0 } : { kind: 'hand', i };
    sfx.tick(on ? 0.6 : 0.9 + 0.1 * this.jUp.length); this.emit();
  }
  /** Leave the new hacks and keep the deck as it is (a full deck, decision 215). */
  skipDraft() {
    if (!this.jOpen || !this.s.draft) return;
    skipDraft(this.s); sfx.sfx('close');
    this.closeJokers();
  }
  confirmJoker() {
    const sel = this.jSel, s = this.s;
    // Taking a new joker closes the menu; the joker button glows a moment to show where it went (playtest feedback).
    if (s.draft && sel && (sel.kind === 'draft' || sel.swap !== undefined)) {
      if (sel.kind === 'draft' && deckFull(s)) {
        this.jSel = { kind: 'hand', i: 0, swap: sel.i }; this.swapSince = this.frameNow;
        sfx.tick(1); this.emit();
        return;
      }
      if (sel.swap !== undefined && this.frameNow - this.swapSince < STEP_GUARD_MS) { sfx.buzz(8); return; }
      if (sel.swap === undefined) pickJoker(s, s.draft[sel.i]); else pickJoker(s, s.draft[sel.swap], sel.i);
      this.jokerTook = Date.now();
      this.closeJokers();
      return;
    }
    if (!this.jUp.length && !s.upload) { sfx.sfx('locked'); return; }
    queueUpload(s, this.jUp.map((i) => s.jokers[i]));
    if (s.upload) { sfx.sfx('confirm'); sfx.buzz(20); if (this.speed === 0) this.speed = 1; } else sfx.sfx('close');
    this.closeJokers();
  }
  /** `sec` real seconds of upload, and what the hack that lands does to the screen. */
  uploadFrame(sec: number) {
    const s = this.s, j = runUpload(s, sec);
    if (!j) return;
    // The smoke bomb goes off on the street (decision 175): its pop and hiss, a hit in the hand and the pad.
    if (j === 'smoke') { sfx.smokeBomb(); sfx.buzz([45, 30, 18]); rumble(260, 0.8); }
    // The drone's strip takes the new-day card's slot under the HUD: the card makes way and comes again once you are up.
    if (j === 'scout' && this.dayCard) { this.dayPending = this.dayCard.day; this.dayCard.at = -1e9; }
    if (j === 'scout') { this.waypoints = []; this.droneAt = this.frameNow; sfx.whoosh(1.4); sfx.buzz([20, 40, 20]); }
    if (j === 'reveal') { this.overview = { phase: 'out', t0: this.frameNow, kind: 'radio' }; sfx.whoosh(1.2); }
    this.emit();
  }
  /** Fly back in from the pull-back, then the clock runs again. `tapped`: you continued it yourself. */
  endOverview(tapped = true) {
    if (!this.overview || this.overview.phase === 'in') return;
    this.overview = { phase: 'in', t0: this.frameNow, kind: this.overview.kind };
    if (tapped) sfx.sfx('tap');
    sfx.whoosh(0.8);
    this.emit();
  }
  toggleLog() { if (this.lvl || this.trade || this.silent) return; sfx.sfx('paper'); this.logOpen = !this.logOpen; this.logView = 'log'; this.mapOpen = false; this.emit(); }
  /** A tap on the console, or the button in the log: the card that names every sign up there. */
  openSigns(view: 'signs' | 'implants' = 'signs') { if (this.lvl || this.trade || this.s.setup.street || this.silent) return; sfx.sfx('paper'); this.logOpen = true; this.logView = view; this.mapOpen = false; this.emit(); }
  closeLog() { this.logOpen = false; this.emit(); }
  toggleMap() { if (this.lvl || this.trade || this.s.travel) return; sfx.sfx('paper'); this.mapOpen = !this.mapOpen; if (this.mapOpen) this.takeNotice(); this.logOpen = false; this.emit(); }
  /** What a note said goes on the map now open, once: the next time you open it, it is a mark like the others. */
  private takeNotice() {
    const marks = freshNotice(this.s);
    this.mapNews = marks.length ? { marks, at: this.frameNow } : null; this.s.notice = undefined;
  }
  /** You read a note (decision 328): the map opens by itself and shows where it points. */
  private openNotice() { this.jOpen = false; this.logOpen = false; this.mapOpen = true; this.takeNotice(); sfx.sfx('data'); this.emit(); }
  /** Your friend's tapes are in another district: the map opens with the waypoint on the hunters' HQ, unless you have one already. */
  private showHq() {
    const at = spotsOf(this.s)!.steps[0], d = this.s.corp!.d;
    this.gpsPin ??= { d, at: { x: at.x + 0.5, y: at.y + 0.5 }, walk: CITY[d].grid.nearestWalkable(at) };
    this.jOpen = false; this.logOpen = false; this.mapOpen = true; sfx.sfx('data'); this.emit();
  }
  /** The map came up by itself a moment ago: a press meant for the street must not close it or set a waypoint. */
  mapSettling() { return !!this.mapNews && this.frameNow - this.mapNews.at < NOTICE_SETTLE_MS; }
  closeMap() { if (!this.s.travel) { this.mapOpen = false; this.emit(); } }
  /** Ⓑ, Esc and Android's back button, on every menu alike (owner, Dec 2026): closes what lies on top, else goes one step
   *  back. Where you have to choose first (an implant, a perk, the ending) or can't leave (the metro) it answers "no". In the
   *  street, with nothing open, it pauses, and once more asks whether to leave the run. False when there's nothing to close, so the system can leave the app. */
  back(): boolean {
    // On top of everything else, in the order they are drawn (GameScreen).
    if (this.settingsOpen) { this.closeSettings(); return true; }
    if (this.controlsOpen) { if (this.tipsAsk) this.answerTips(false); else this.closeControls(); return true; }
    if (this.leaveAsk) { this.closeLeave(); return true; }
    if (this.locksOpen) { this.showLocks(false); return true; }
    if (this.giveUpAsk) { this.askGiveUp(false); return true; }
    if (this.boardOpen) { this.closeBoard(); return true; }
    if (this.guideOpen) { this.closeGuide(); return true; }
    if (this.aboutOpen) { this.closeAbout(); return true; }
    if (this.customOpen) { this.closeCustom(); return true; }
    if (this.breakout || this.screen === 'breakout') { this.breakoutSkip(); return true; }
    switch (this.screen) {
      case 'title': return false;
      case 'intro': this.introDone(); return true;
      case 'slots': if (this.erasing !== null) this.askErase(null); else this.closeSlots(); return true;
      case 'brief': if (this.aliasDraft !== null) this.cancelAlias(); else this.toTitle(); return true;
      case 'deploy': if (this.dropMap) this.backToHunters(); else if (this.hasLoadout()) this.backToLoadout(); else this.toTitle(); return true;
      case 'result': if (bare(this.s)) return this.cant(); this.afterResult(); return true;
      case 'spoils': if (this.meta.offer) return this.cant(); this.nextRun(); return true;
      case 'finale': return this.cant();
    }
    if (!this.started || this.s.result) return false;
    if (this.overview) { this.endOverview(); return true; }
    if (this.tip) { this.dismissTip(); return true; }
    // The level-up waits for its pick: back only skips the burst and the spin.
    if (this.lvl) { if (this.lvl.phase === 'pick') return this.cant(); this.skipLevelBurst(); return true; }
    if (this.trade) { if (this.trade.phase === 'spin') this.landTrade(); else this.closeTrade(); return true; }
    if (this.jOpen) { if (this.jSel?.swap !== undefined) this.unswap(); else this.closeJokers(); return true; }
    if (this.logOpen) { this.closeLog(); return true; }
    if (this.mapAim) { this.endAim(); return true; }
    if (this.mapOpen) { if (this.s.travel) return this.cant(); this.closeMap(); return true; }
    if (this.s.scout) { this.callDrone(); return true; }
    if (this.speed !== 0) { this.setSpeed(0); return true; }
    return this.askLeave();
  }
  private cant() { sfx.sfx('locked'); sfx.buzz([18, 40, 18]); return true; }
  /** From "which hack does it replace" back to the new hacks. */
  unswap() { if (this.jSel?.swap !== undefined) this.selectJoker('draft', this.jSel.swap); }
  toggleMusic() { sfx.unlock(); const v = sfx.toggleMusic(); this.emit(); return v; }
  /** Turning sound on plays a test blip, so you hear that it worked. */
  toggleSound() { sfx.unlock(); const v = sfx.toggleSound(); if (v) setTimeout(() => sfx.sfx('toast'), 80); this.emit(); return v; }
  /** The volume sliders, 0 (off) to 1. `settled`: the finger let go, so a sound shows how loud it is now. */
  setMusicLevel(v: number) { sfx.unlock(); sfx.setMusicLevel(v); this.emit(); }
  setSoundLevel(v: number, settled = true) { sfx.unlock(); sfx.setSoundLevel(v); if (settled) sfx.sfx('toast'); this.emit(); }
  toggleVibrate() { const v = sfx.toggleVibrate(); this.emit(); return v; }

  // ---------- hints ----------
  hint(): string {
    const s = this.s, r = s.runner;
    if (bare(s)) return r.clues < shardsNeeded(s) ? t('Get the shard') : t('Walk out');
    if (r.look === 'hacker') return t('They have your photo. Swap with someone carrying a 🧺 laundry bag');
    if (r.needs.thirst < 30) return t('Water: a ⛲ fountain or a friendly local');
    if (r.needs.hunger < 30) return t('Food: a friendly local or a 🗑️ bin');
    const part = s.street && checksOn(s) && !inPart(s) ? partNow(grid(s), r.look, s.t) : null;
    if (part) return PART_WHERE[part.place];
    const h = hour(s.t);
    if ((h >= 21 || h < 6) && r.needs.energy < 60) return t('Bed: a 🛏️ shelter, a 🪑 bench or a friend\'s couch');
    if (r.clues < shardsNeeded(s) && rumoured(s, s.d)) return t('📶 Signal close. Sweep the area');
    if (r.clues < shardsNeeded(s) && s.clues.some((c) => c.known)) return t('No signal here. Check the 🗺️ map');
    if (r.clues < shardsNeeded(s)) return t('Find a lead: a 📌 board, a chat, ☕ café gossip');
    if (s.exit.d !== s.d) return t('Get to {0}: the 🚪 backdoor {1}', CITY[s.exit.d].name, doorWhen(s));
    if (doorLead(s) !== 'found') return t('Search the area for the 🚪 backdoor. It {0}', doorWhen(s));
    return exitOpen(s) ? t('The backdoor is open. Walk through 🚪') : t('Hold out: the 🚪 backdoor {0}', doorWhen(s));
  }
  /** What you're doing right now, for the dock line. */
  doing(): { icon: string; label: string; idle: boolean; stoppable: boolean } {
    const s = this.s, r = s.runner, a = r.queue[0], gl = gpsGoal(s);
    const label = s.travel ? s.travel.loop ? t('Riding the metro') : t('Travelling to {0}', CITY[s.travel.to].name)
      : s.escort && !a ? (s.escort.lift !== undefined ? t('Following them to the car') : s.escort.npc === null ? t('Heading to the safehouse') : t('Following them home'))
        : sweeping(s) ? t('Looking for the bug') : r.hiding && !a ? (r.sleep ? t('Asleep in a dumpster') : r.peek != null ? t('Peeking out of a dumpster') : t('Hiding in a dumpster'))
          : r.idle && !a ? VERB_LABEL[r.idle.verb] ?? t('Resting')
          : r.sleep ? (r.sleep.quality === 'couch' ? t('Sleeping on a couch') : t('Sleeping rough'))
            : !a && gl && !gl.live ? (gl.bag ? t('Fetching a bag') : gl.tapes ? t('After the camera tapes') : gl.npc === null ? t('Safehouse on your GPS') : (gl.lift !== undefined ? t('{0}\'s car is waiting', s.npcs[gl.npc].name) : t('{0} is waiting', s.npcs[gl.npc].name)))
            : !a ? this.hint()
              : a.kind === 'walk' ? t('Walking') : a.kind === 'lift' ? VERB_LABEL.pick : a.kind === 'npc' ? `${VERB_LABEL[a.verb]} (${s.npcs[a.npc] ? LOOK[s.npcs[a.npc].role][1].replace(/ \(.*\)/, '') : ''})` : (a as SpotOption).label ?? VERB_LABEL[a.verb];
    const icon = s.travel ? '🧭' : s.escort && !a ? (s.escort.lift !== undefined ? '🚗' : s.escort.npc === null ? '🏠' : '🛋️') : r.hiding && !a ? (r.sleep ? '💤' : '🫣') : r.idle && !a ? VERB_ICON[r.idle.verb] : r.sleep ? '💤' : !a && gl && !gl.live ? '📍' : !a ? '👆' : a.kind === 'walk' ? '👣' : VERB_ICON[a.verb];
    return { icon, label, idle: !a && !r.sleep && !r.hiding && !r.idle && !s.travel, stoppable: !!(a || r.sleep || r.hiding || r.idle) && !inputLocked(s) };
  }

  // ---------- input ----------
  /** A tap on the map (screen coordinates inside the game view). `how` (mouse controls, QA round 7): a finger's 'tap' moves
   *  or uses whatever is under it; a mouse splits the two, left click 'move' only goes there (a fence hopped, a dumpster
   *  peeked out of, a GPS goal walked to: all ways of going) and right click 'interact' does what the mark on screen says,
   *  wherever the mouse is (decision 212); with no mark up it only shouts to a crew member under it, never walking on bare ground. A finger that taps a thing the mark is
   *  not on yet walks up to it and puts the mark there; the next tap takes the step. A mouse has read it on the hover mark.
   *  A double left click on a person or an object takes its step, like a right click; on the ground it runs there.
   *  `tapNow`: when it was pressed, which a slow frame can put well before now. */
  tap(sx: number, sy: number, how: TapHow = 'tap', tapNow = this.clk.now()) {
    const s = this.s;
    if (s.travel?.loop && this.started && how !== 'move') { this.act(); return; }
    if (s.result || s.travel || !this.started) return;
    const use = how !== 'move', go = how !== 'interact';
    // A double tap (or double left click) runs there (decision 170).
    const first = this.clicked;
    this.clicked = null; this.clickSpent = false;
    // One click too many after a double one: it must not walk you off what you just started.
    if (how === 'move' && tapNow - this.doubleAt < DOUBLE_MS) { this.clickSpent = true; return; }
    if (go) {
      // Breath never ends a sprint with the overclocked heart, so there a click anywhere else always does (decision 364).
      const stop = this.sprintTap && implant(s, 'overclock') && Math.hypot(sx - this.sprintAt.x, sy - this.sprintAt.y) > (how === 'move' ? CLICK_SLIP : TAP_SLIP);
      this.sprintTap = !stop && tapNow - this.lastTapAt < DOUBLE_MS; this.sprintGo = false;
      if (this.sprintTap) this.sprintAt = { x: sx, y: sy };
      this.lastTapAt = tapNow;
    }
    if (this.overview) { this.endOverview(); return; }
    if (this.tip) { this.dismissTip(); return; }
    // A night behind a door runs till morning (owner, Dec 2026): a tap only reminds you.
    if (inputLocked(s)) {
      const now = this.frameNow;
      if (now - this.lockToastAt > 2500) { this.lockToastAt = now; s.toasts.push({ t: s.t, text: t('💤 Safe till morning. You get up on your own.') }); this.emit(); }
      return;
    }
    if (sweeping(s)) {
      const c = toCell(this.view, sx, sy), h = s.stay!.house;
      tapSweep(s, { x: c.x - h.x, y: c.y - h.y });
      if (this.speed === 0) this.speed = 1;
      sfx.sfx('tap'); this.emit(); return;
    }
    // The scout drone is up: a tap or left click sends it there, a right click calls it back.
    if (s.scout) {
      if (!go) { this.callDrone(); return; }
      const c = toCell(this.view, sx, sy);
      sendScout(s, { x: c.x * SCALE, y: c.y * SCALE });
      if (this.speed === 0) this.speed = 1;
      sfx.sfx('tap'); this.emit(); return;
    }
    // Peeking out of a dumpster, any click or tap on it (or on your head) puts you back under the lid.
    if (s.runner.peek != null && this.onMyBin({ x: sx, y: sy }, how === 'tap')) { this.duck(); return; }
    if (how === 'interact' && this.takeShown()) return;
    if (how === 'move') {
      const pt = { x: sx, y: sy }, x = this.clickable(pt);
      // The second click counts for what the first one was on: you set off at once, so the city has moved under the mouse.
      if (first && this.sprintTap && (Math.hypot(sx - first.pt.x, sy - first.pt.y) <= CLICK_SLIP || (x && thingKey(x) === thingKey(first.x)))) {
        this.sprintTap = false; this.clickSpent = true; this.doubleAt = tapNow;
        this.take(first.x); return;
      }
      if (x) this.clicked = { x, pt };
      // You are with it already: walking up to it would only end the chat, or start what you do there from the top.
      const at = x && s.flow?.key === thingKey(x) ? thingPos(s, x) : null;
      if (at && (busyNow(s) || dist(at, s.runner.pos) <= 3)) { if (this.speed === 0) this.speed = 1; this.emit(); return; }
    }
    const g = rgrid(s);
    // Whatever is drawn under the finger or the mouse, front-most first: a body (yours stands for the mark, the same as Act),
    // or an object. Only when nothing is, the outline closest to a finger (indoor audit).
    const under = this.touched({ x: sx, y: sy }, how === 'tap'), top = under[0];
    if (use && top?.me) { this.act(); return; }
    // One of the crew: a shout, if they're in earshot (no walk).
    if (use && top?.rival !== undefined && this.shout(top.rival)) return;
    // A passer-by or a guest: they answer from where they are, so nobody walks up to them.
    const stranger = use ? this.strangerUnder({ x: sx, y: sy }, under) : null;
    if (stranger && this.take(stranger)) return;
    const hit = top?.npc;
    // A goal waiting on your GPS (decision 138): tap its pin, or the friend waiting there, and you walk on together.
    const goal = this.goalUnder({ x: sx, y: sy }, hit?.id ?? null);
    if (goal) { this.walkToGoal(goal.at); return; }
    if (hit && use) { this.use({ kind: 'npc', id: hit.id }, go); return; }
    // A left click on a person walks up to them, no chat.
    if (hit) { this.approach(hit.pos); this.emit(); return; }
    // The object drawn where you tapped (QA, Dec 2026): a ladder's rails, a bin's body, a booth's glass, not the cell below.
    // A mouse is precise: it uses what its hover mark is on (the hover's tighter pad), not a fingertip's reach.
    const obj = under.find((q) => q.obj)?.obj ?? null;
    const p = this.tileAt(sx, sy);
    if (!g.inBounds(p) && !obj) return;
    // In a dumpster (decision 173): with the lid down, tap the dumpster for its next step (search from inside); tap anywhere else to peek over the
    // edge facing it; tap that way again to climb out and go there.
    const rb = s.runner.hiding ? s.runner.bin : null;
    if (rb) {
      const bc = cellOf(rb), oc = obj?.spot === 'bin' ? cellOf(obj.p) : null;
      if (oc && oc.x === bc.x && oc.y === bc.y) { if (use) this.act(); else this.emit(); return; }
      if (go) {
        const side = binSide({ x: p.x - rb.x, y: p.y - rb.y });
        if (s.runner.peek !== side) { peek(s, side); sfx.sfx('tap'); this.emit(); return; }
        climbOut(s, side);
      }
    }
    if (use && obj && markOf(s, this.spotThing({ p: obj.p, spot: obj.spot, obj }))) { this.use(this.spotThing({ p: obj.p, spot: obj.spot, obj }), go); return; }
    // A finger on something you used up: up to it, and the mark there says why.
    const told = how === 'tap' && this.toldTapped({ x: sx, y: sy });
    if (told) { this.use(told, go); return; }
    // A left click on something you can't stand on (a booth, a bin, a person's spot): walk up to it.
    if (!use && obj && (!g.inBounds(p) || !g.walkable(p))) { this.approach(obj.p); this.emit(); return; }
    if (!g.inBounds(p)) return;
    // The floor's own spots (a lawn, a room, your part): nothing to point at, so the tile stands for it.
    const floor = !use ? null : this.floorThing(p);
    if (floor && this.floorInReach(floor)) { this.use(floor, go); return; }
    // A fence: run into it and hop over (owner, Dec 2026).
    const hop = onRoof(s) ? null : fenceHop(s, cellOf(p));
    if (hop) { queue(s, { kind: 'spot', ...hop }); this.pointAt(hop.land!); if (this.speed === 0) this.speed = 1; this.emit(); return; }
    if (go && g.walkable(p)) {
      this.picked = null;
      queue(s, { kind: 'walk', to: p }); this.pointAt(p);
      if (this.speed === 0) this.speed = 1;
    }
    this.emit();
  }

  /** A right click: the step the one mark on screen shows, on what the mouse points at or else on what is near (decision
   *  212). False if no mark is up. */
  takeShown(): boolean {
    const m = this.shown();
    if (!m) return false;
    if (m.step.tells) { sfx.sfx('locked'); return true; }
    const near = this.mark()?.on;
    // The mark Act has too: the same press, with its guard against a double click taking two steps.
    if (!(m.hover || m.near) || !m.on || (near && near.kind !== 'goal' && m.on.kind !== 'goal' && thingKey(near) === thingKey(m.on))) this.act();
    else if (m.on.kind === 'goal') this.walkToGoal(m.on.at);
    else this.take(m.on);
    return true;
  }

  /** The left button is down: 'walk' picks spots, 'push' leans over a dumpster's edge. */
  private hold: 'walk' | 'push' | null = null;
  /** The spot this hold picked last. */
  private holdAt: Pos | null = null;
  /** Left button held on the city (decision 323): called every MOUSE_HOLD.everyMs, it sends the hero to the floor under the
   *  cursor. Null lets go: he still walks to the last spot. */
  holdWalk(pt: { x: number; y: number } | null) {
    const s = this.s, r = s.runner, was = this.hold;
    if (!pt) { this.hold = this.holdAt = null; if (was === 'push') this.steer(0, 0, false); else this.pushSpent = false; return; }
    // The second press of a double click, held a little long, is still that click.
    if (this.clickSpent) return;
    this.hold ??= 'walk';
    if (this.pushSpent) return;
    if (r.hiding && !s.scout) { this.hold = 'push'; this.holdPush(pt); return; }
    // Out of the dumpster the push is over; a push from the keys or a stick wins.
    if (this.held) { if (was !== 'push') return; this.steer(0, 0, false); }
    this.hold = 'walk';
    if (!this.canSteer() || this.tip) return;
    if (s.scout) { const c = toCell(this.view, pt.x, pt.y); sendScout(s, { x: c.x * SCALE, y: c.y * SCALE }); return; }
    // Over a fence you land first. What you started with Act during the hold runs to its end.
    const a = r.current?.action ?? r.queue[0];
    if (a && a.kind !== 'walk' && (a.kind === 'spot' && a.verb === 'hop' ? r.current : this.holdAt)) return;
    // Still on what you pressed (a ladder, a fence to hop): the click has it.
    if (!this.holdAt && this.onPressed(pt)) return;
    const me = this.bodyOnScreen(), onMe = !!me && offBody(me, pt, this.view.tw / 64) === 0;
    const to = !onMe ? this.tileAt(pt.x, pt.y) : this.holdAt ? r.path[0] ?? r.pos : null;
    if (!to || (this.holdAt && eqPos(to, this.holdAt)) || !rewalk(s, to)) return;
    if (!this.holdAt) { this.picked = null; if (this.speed === 0) this.speed = 1; this.emit(); }
    this.holdAt = { ...to };
    const end = r.queue[0];
    if (end?.kind === 'walk') this.waypoints = [{ pos: end.to, until: this.clk.now() + WAYPOINT_MS }];
  }
  /** The cursor is still on the thing that was pressed, so the hero goes where the click sent him. */
  private onPressed(pt: { x: number; y: number }) {
    const s = this.s, under = this.touched(pt, false), npc = under[0]?.npc, x = this.clickable(pt), p = this.tileAt(pt.x, pt.y), g = rgrid(s);
    if (this.goalUnder(pt, npc?.id ?? null) || (x && s.flow?.key === thingKey(x))) return true;
    const a = s.runner.queue[0], at = npc?.pos ?? (g.inBounds(p) && g.walkable(p) ? null : under.find((q) => q.obj)?.obj?.p);
    if (a?.kind === 'spot') return a.verb === 'hop' && !!fenceHop(s, cellOf(p));
    return a?.kind === 'walk' && !!at && eqPos(a.to, grid(s).nearestWalkable(at));
  }
  /** Held while you are in a dumpster: a push toward the cursor, as with a stick (peek, then climb out). */
  private holdPush(pt: { x: number; y: number }) {
    const ms = this.meOnScreen(), dx = pt.x - ms.x, dy = pt.y - (ms.y - 14 * this.view.tw / 64), d = Math.hypot(dx, dy);
    const near = MOUSE_HOLD.stopTiles * this.view.tw * 0.5, full = MOUSE_HOLD.fullTiles * this.view.tw * 0.5;
    // Held on the dumpster you are in, the button is a slow click, not a push over its edge.
    if (d < near || this.onMyBin(pt, false)) { this.steer(0, 0, false); return; }
    const k = Math.max(0.05, Math.min(1, (d - near) / Math.max(1, full - near)));
    this.steer((dx / d) * k, (dy / d) * k, false);
  }

  /** What the floor at tile `p` itself offers, if it has a step to take. */
  private floorThing(p: Pos): Extract<Thing, { kind: 'spot' }> | null {
    const kinds = [...new Set(spotsNear(this.s, p).filter((x) => !OBJECT_SPOTS.has(x.spot)).map((x) => x.spot))].sort((a, b) => (a === 'part' ? 1 : 0) - (b === 'part' ? 1 : 0));
    // Inside your own room the floor is just floor; from outside, a room stands for its piece nearest to the tile.
    if (this.inOwnRoom(p)) return null;
    if (kinds.some((k) => ROOM_SPOTS.has(k))) {
      const c = { x: (p.x + 0.5) / SCALE, y: (p.y + 0.5) / SCALE }, gap = (o: HitObj | null) => (o ? groundGap(o, c) : 0);
      return this.roomThings(cellOf(p)).filter((q) => markOf(this.s, q.x)).sort((a, b) => gap(a.o) - gap(b.o))[0]?.x ?? null;
    }
    for (const spot of kinds) { const x = { kind: 'spot' as const, spot, p }; if (markOf(this.s, x)) return x; }
    return null;
  }
  /** What a room at cell `c` holds, each piece with its shape; its locked door has none. */
  private roomThings(c: Pos): { x: Extract<Thing, { kind: 'spot' }>; o: HitObj | null }[] {
    const objs = this.piecesOf(c);
    return this.pieces(centre(c)).map((x) => ({ x, o: x.spot === 'bags' ? bagObject(x.p) : x.ref ? findObject(objs, x.ref) : null }));
  }
  /** Everything usable in the room at tile `p`, one thing for each piece. */
  private pieces(p: Pos): Extract<Thing, { kind: 'spot' }>[] {
    const out = new Map<string, Extract<Thing, { kind: 'spot' }>>();
    for (const o of spotsNear(this.s, p)) {
      if (!ROOM_SPOTS.has(o.spot) && o.spot !== 'bags') continue;
      const shut = o.verb === 'picklock' || (o.verb === 'tap' && !this.roomHolds(o.at, p)), x = { kind: 'spot' as const, spot: o.spot, p: o.at, ref: shut ? { spot: o.spot, p } : refOf(o, p) };
      if (!out.has(thingKey(x))) out.set(thingKey(x), x);
    }
    return [...out.values()];
  }
  private roomHolds(a: Pos, b: Pos) { return eqPos(cellOf(a), cellOf(b)); }
  /** Pointed at a thing: take its next step if the mark is already on it (or a mouse pointed at it), else walk up to it
   *  and put the mark there. */
  private use(x: Thing, walk: boolean) {
    const on = this.mark()?.on;
    if ((on && on.kind !== 'goal' && thingKey(on) === thingKey(x)) || !walk) { this.take(x); return; }
    const at = thingPos(this.s, x);
    this.picked = x;
    sfx.sfx('tap');
    if (at && dist(at, this.s.runner.pos) > 3) { this.approach(at); this.keepSprint(); }
    this.look(); this.emit();
  }
  /** What you just set off for was chosen on the run, or with sprint held, so you run there. */
  private keepSprint() { if (this.ranLeft > 0 || this.sprintKey || this.sprintThumb) this.sprintGo = true; }

  openGuide() { if (this.guideOpen || this.screen !== 'title') return; this.giveUpAsk = false; sfx.sfx('open'); this.guideOpen = true; this.emit(); }
  closeGuide() { if (!this.guideOpen) return; sfx.sfx('close'); this.guideOpen = false; this.emit(); }
  openAbout() { if (this.aboutOpen || this.screen !== 'title') return; this.giveUpAsk = false; sfx.sfx('open'); this.aboutOpen = true; this.emit(); }
  closeAbout() { if (!this.aboutOpen) return; sfx.sfx('close'); this.aboutOpen = false; this.emit(); }

  // ---------- Custom Mode (custom.ts) ----------
  /** The settings for the next run, as saved. */
  get customNow(): Custom { return parseCustom(this.meta.custom); }
  openCustom() { if (this.customOpen || (this.screen !== 'title' && this.screen !== 'slots')) return; this.giveUpAsk = false; sfx.sfx('open'); this.customOpen = true; this.emit(); }
  /** Back to the title. A run you left goes on as it was; the settings are for the next one. */
  closeCustom() {
    if (!this.customOpen) return;
    sfx.sfx('close'); this.customOpen = false;
    if (this.meta.mode) this.replan();
    this.emit();
  }
  setCustom(p: Partial<Custom>) { this.profile.setCustom({ ...this.customNow, ...p }); this.emit(); }
  resetCustom() { sfx.tick(0.8); this.profile.setCustom({ ...DEFAULT_CUSTOM }); this.emit(); }
  /** The sheet's key: this save plays Custom Mode (a new one from now on), and the run starts. */
  startCustom() {
    if (!this.customOpen) return;
    this.customOpen = false;
    if (this.pickMode) this.startAs(true); else { this.replan(); this.enter(); }
  }
  /** The next run, laid out again after its mode or its settings changed. */
  private replan() { this.setup = planRun(this.meta, this.runSeed); this.loadRun(this.runSeed, this.setup); }

  // ---------- settings ----------
  openSettings() { sfx.sfx('tap'); this.settingsOpen = true; this.emit(); }
  /**
   * The window lost focus or the app went to the background (QA round 7): pause the run behind the settings sheet,
   * quietly, and leave it paused on return so the player picks it up themselves. A pause the player already set
   * (settings, map, log, jokers, a level-up) stays as it is. The run is saved first: the app may never come back.
   */
  away() {
    this.asleep = true;
    this.saveRun(); this.holdAway();
  }
  /** The player is back in this window: the picture moves again wherever nothing else holds it, and is drawn afresh even there
   *  (a phone may have thrown it away meanwhile). */
  awake() { this.asleep = false; this.stillSig = ''; }
  /** The intro and the crew's opening wait too: nobody is watching them, and the run would start without its player. */
  private holdAway() {
    if ((!this.started && !this.opensNow()) || this.s.result || this.paused()) return;
    this.settingsOpen = true; this.emit();
  }
  /** The intro or the crew's opening is playing (or waits behind a menu). */
  opensNow() { return this.screen === 'intro' || this.screen === 'breakout' || !!this.breakout; }
  /** Another window or app is in front. */
  private asleep = false;
  closeSettings() { if (!this.settingsOpen) return; sfx.sfx('close'); this.settingsOpen = false; this.cues.replayDayCard(this.frameNow); this.emit(); }
  setControls(c: Controls) {
    if (this.settings.controls === c) return;
    this.input.setLayout(c);
    this.profile.patchSettings({ controls: c, mode: this.input.mode });
    sfx.tick(0.8); this.emit();
  }
  /** German or English (i18n.ts): every screen, card and line switches at once, and the choice is remembered. */
  setLanguage(l: Lang) {
    if (this.settings.lang === l || !LANGS.includes(l)) return;
    this.profile.patchSettings({ lang: l });
    setLang(l);
    sfx.tick(0.8); this.emit();
  }
  /** Interface size: applies at once (the settings sheet is its own live preview) and persists. */
  setUiSize(v: number) {
    if (!Number.isFinite(v)) return;
    const k = snapUi(v);
    if (this.settings.ui === k) return;
    this.profile.patchSettings({ ui: k });
    sfx.tick(0.8); this.emit();
  }

  // ---------- thumb sticks and controllers ----------
  /** The right thumb swiped up and stays down (true), or let go (false). */
  thumbSprint(on: boolean) { this.sprintThumb = on; }
  private steering = false;
  /** The push you hold is older than the tip on screen (street test). */
  private tipHeld = false;
  /** The push you're holding, kept while something stops it for a moment (a tip, a trip), so the hero walks on after. */
  private held: { x: number; y: number; raw: boolean } | null = null;
  /** Whether a push may move the hero right now. */
  private canSteer() {
    const s = this.s;
    return this.started && !s.result && !s.travel && !inputLocked(s) && this.screen === 'none' && !this.overview && !this.breakout && !this.paused();
  }
  /** Move in a screen direction (x right, y down; length 0..1); length 0 lets go. The hero walks that way directly, one
   *  small step at a time, for as long as you push, sliding along walls and hopping a fence run into (owner, Dec 2026:
   *  no waypoints). `raw`: the thumb stick's offset, which still needs its dead zone; a controller's already has one. */
  steer(dx: number, dy: number, raw = true) {
    // The push that flew the drone when it came back is spent: you get up, you don't walk off by yourself.
    if (!dx && !dy) this.pushSpent = false; else if (this.pushSpent) return;
    this.held = dx || dy ? { x: dx, y: dy, raw } : null;
    if (!this.held) this.tipHeld = false;
    let m = Math.hypot(dx, dy);
    if (raw && m > 0) {
      // Radial dead zone, rescaled so the push grows smoothly from zero at its edge.
      const k = m < STEER.dead ? 0 : Math.min(1, (m - STEER.dead) / (1 - STEER.dead));
      dx = (dx / m) * k; dy = (dy / m) * k; m = k;
    }
    if (m <= 0 || !this.canSteer()) { if (this.s.scout) flyScout(this.s, null); this.letGo(); return; }
    // Street test: a push you were already holding when the tip came up must not wave it away unread.
    if (this.tip && this.tipHeld) { this.letGo(); return; }
    if (this.tip) this.dismissTip();
    // Screen direction to ground direction: the isometric view squashes the ground, so the same screen angle is another
    // angle in tiles. Mapped exactly, the hero walks along the line your thumb points on screen.
    const v = this.view, o = toCell(v, 0, 0), q = toCell(v, dx * 100, dy * 100);
    const wx = q.x - o.x, wy = q.y - o.y, wm = Math.hypot(wx, wy), k = Math.min(1, m);
    if (this.s.scout) {
      flyScout(this.s, { x: (wx / wm) * k, y: (wy / wm) * k });
      if (this.speed === 0) { this.speed = 1; this.emit(); }
      return;
    }
    // In a dumpster (decision 173) a push peeks over the edge it points at. Pushing on climbs out over it: a fresh push
    // over the edge you already peek over, or one held there for PEEK.holdMs (frame), if it leans past PEEK.light.
    const r = this.s.runner;
    if (r.hiding && !this.s.travel) {
      const side = binSide({ x: wx, y: wy }), now = this.clk.now(), hard = k >= PEEK.light;
      const again = !this.steering && r.peek === side;
      if (!this.peekPush || this.peekPush.side !== side) this.peekPush = { side, since: now, hard };
      this.peekPush.hard = hard;
      if (again && hard) { climbOut(this.s, side); this.peekPush = null; }
    }
    // In a friend's home you walk in cells of the room (bugHunt.ts).
    if (sweeping(this.s)) pushSweep(this.s, { x: (wx / wm) * k, y: (wy / wm) * k }); else drive(this.s, { x: (wx / wm) * k, y: (wy / wm) * k });
    if (!this.steering) {
      this.steering = true;
      this.picked = null;
      if (this.speed === 0) this.speed = 1;
      this.emit();
    }
  }
  /** The push you're holding while in a dumpster: which edge, since when, and whether it leans hard enough to climb out. */
  private peekPush: { side: BinSide; since: number; hard: boolean } | null = null;
  /** A hard push held over the edge you peek over climbs out once it has lasted PEEK.holdMs (decision 173). */
  private peekHold() {
    const r = this.s.runner, pp = this.peekPush;
    if (!this.steering || !pp || !r.hiding) return;
    if (pp.hard && r.peek === pp.side && this.clk.now() - pp.since >= PEEK.holdMs) {
      climbOut(this.s, pp.side); this.peekPush = null;
      if (this.held) { this.steering = false; this.steer(this.held.x, this.held.y, this.held.raw); }
    }
  }
  private pushSpent = false;
  /** When the scout drone went up, and whether the camera is still on its way back from it. */
  private droneAt = -1e9; private droneWas = false;
  /** Call the scout drone back early. The press that sent it up never does (a double tap). */
  callDrone() {
    if (!this.s.scout || this.frameNow - this.droneAt < STEP_GUARD_MS) return;
    landScout(this.s); this.droneFrame();
  }
  /** Seconds the scout drone has left at normal speed, or null. */
  droneLeft(): number | null { const s = this.s; return s.scout ? Math.max(0, ((s.buffs?.scout ?? s.t) - s.t) / MIN_PER_SEC) : null; }
  /** The drone came back this frame (time up, called in, a hunter): the camera flies home and a held push is spent. */
  private droneFrame() {
    if (this.s.result) landScout(this.s, '');
    const up = !!this.s.scout;
    if (this.droneWas && !up) {
      if (this.held || this.hold) { this.pushSpent = true; this.held = null; }
      // An arrest is filmed on you: the camera cuts home instead of flying (hacking audit, 8).
      this.droneHome = !this.s.result; sfx.whoosh(0.8); this.emit();
    }
    this.droneWas = up;
  }
  private droneHome = false;
  private letGo() {
    this.peekPush = null;
    if (!this.steering) return;
    this.steering = false;
    if (this.s.sweep) pushSweep(this.s, null);
    drive(this.s, null);
    this.emit();
  }
  /** What you can choose without a mouse, nearest first: all that has a step to take and stands within PICK.front of the point
   *  PICK.ahead before your face, then the ground there or under you. Never through a wall. */
  actTargets(): ActTarget[] {
    const s = this.s, r = s.runner, g = grid(s);
    if (!this.started || s.result || s.travel || s.scout || s.escort || inputLocked(s)) return [];
    const { me, c } = this.before();
    const people = onRoof(s) || bare(s) ? [] : s.npcs.filter((n) => n && dist(n.pos, r.pos) < PICK.front + 2 && !npcInBed(s, n) && this.tappable(n) && g.lineOfSight(r.pos, n.pos));
    const out: ActTarget[] = this.thingsBy(c, PICK.front, people, me).filter((q) => markOf(s, q.x)).map((q) => ({ ...q.x, d: q.d }));
    const floor = this.ground({ x: Math.floor(c.x), y: Math.floor(c.y) }) ?? this.ground(r.pos);
    return floor ? [...out, { ...floor, d: 0 }] : out;
  }
  /** What you look at from further off, nearest first: things within PICK.look, roughly where you face, never through a wall.
   *  Not with the mouse on the city, which chooses by itself, and not the ground, which is only ever under you. */
  lookTargets(): ActTarget[] {
    const s = this.s, r = s.runner, g = grid(s), f = this.face;
    if (!f || this.hoverPt || !this.started || s.result || s.travel || s.scout || s.escort || inputLocked(s) || this.underWay()) return [];
    const { me } = this.before(), sees = (p: Pos | null) => !!p && (onRoof(s) || g.lineOfSight(r.pos, p));
    const people = onRoof(s) || bare(s) ? [] : s.npcs.filter((n) => n && dist(n.pos, r.pos) <= PICK.look + 1 && !npcInBed(s, n) && this.tappable(n));
    return this.thingsBy(me, PICK.look, people, undefined, f).filter((q) => markOf(s, q.x) && sees(thingPos(s, q.x))).map((q) => ({ ...q.x, d: q.d }));
  }
  /** Where you stand, and the point before your face that chooses. */
  private before(): { me: Pos; c: Pos } {
    const p = glide(this.s.runner), f = this.face, me = { x: p.x + 0.5, y: p.y + 0.5 };
    return { me, c: f ? { x: me.x + f.x * PICK.ahead, y: me.y + f.y * PICK.ahead } : me };
  }
  /** Which way you face, as a unit vector in tiles: where you push, else where you last walked, else what you are using;
   *  null after a jump. */
  private face: Pos | null = null;
  private faceAt: Pos | null = null;
  private onWay = false;
  private noteFace() {
    const s = this.s, r = s.runner, at = glide(r), was = this.faceAt, m = traversal(s), d = was ? dist(was, at) : 0, x = this.flowThing;
    const unit = (x: number, y: number): Pos | null => { const l = Math.hypot(x, y); return l > 1e-6 ? { x: x / l, y: y / l } : null; };
    this.faceAt = { ...at };
    // Off a ladder or a cable you face the way it took you.
    if (m) this.face = unit(m.to.x - m.from.x, m.to.y - m.from.y);
    else if (d > 2.5) { if (!this.onWay) this.face = null; }
    else if (r.drive) this.face = unit(r.drive.x, r.drive.y);
    else if (was && d > 1e-3) {
      // The last bit of the way counts, not the last step.
      const to = { x: (at.x - was.x) / d, y: (at.y - was.y) / d }, k = Math.min(1, d / FACE_TURN);
      // Straight back the two would cancel out and he would never turn: round at once.
      const f = !this.face || this.face.x * to.x + this.face.y * to.y < -0.5 ? to : this.face;
      this.face = unit(f.x * (1 - k) + to.x * k, f.y * (1 - k) + to.y * k);
    } else if (x && this.underWay() && !(x.kind === 'spot' && (x.spot === 'park' || x.spot === 'part'))) {
      // Busy with a thing you turn to it, so its next step is still the one before you.
      const p = this.middleOf(x);
      if (p && dist(p, at) > 0.3) this.face = unit(p.x - at.x, p.y - at.y);
    }
    this.onWay = !!m;
  }
  /** The middle of what a thing stands on (a room's piece, not its room), as a tile. */
  private middleOf(x: Thing): Pos | null {
    const o = x.kind === 'spot' && x.ref ? findObject(this.objectsHere(), x.ref, this.s.clues.filter((c) => c.d === this.s.d).map((c) => c.at)) : null;
    if (!o) return thingPos(this.s, x);
    const xs = o.parts[0].map((q) => q.x), ys = o.parts[0].map((q) => q.y);
    return { x: ((Math.min(...xs) + Math.max(...xs)) / 2) * SCALE - 0.5, y: ((Math.min(...ys) + Math.max(...ys)) / 2) * SCALE - 0.5 };
  }
  /** Which way the hero keeps looking while they stand: the way they face, because that chooses. With a mouse it does not. */
  private lookAt(): number | undefined { const f = this.face; return !f || this.hoverPt || this.s.runner.idle ? undefined : Math.atan2(f.y, f.x); }

  // ---------- the mark (decision 209) ----------
  /** The thing whose flow you are in. */
  private flowThing: Thing | null = null;
  /** The thing you tapped, or moved on to with the button for the next thing: kept until you walk somewhere else yourself. */
  private picked: Thing | null = null;
  private markCache: { at: number; m: GameMark | null } = { at: -1e9, m: null };
  /** The mark last shown, and since when its thing has offered this step. */
  private markSig = '';
  private stepSince = -1e9;
  /** The one mark on the city: which thing, and what the next tap does to it. Null: a tap does nothing. */
  mark(now = this.frameNow): GameMark | null {
    const c = this.markCache;
    if (now - c.at < 100 && now >= c.at) return c.m;
    return this.look(now);
  }
  private look(now = this.frameNow): GameMark | null {
    const m = this.findMark(), c = this.markCache;
    c.at = now; c.m = m;
    const thing = !m ? '' : !m.on ? 'loop' : m.on.kind === 'goal' ? 'goal' : thingKey(m.on), sig = m ? `${thing}|${m.step.id}` : '';
    if (sig !== this.markSig) {
      // A new step on the same thing takes a moment to arm; a mark that just reached you works at once.
      if (thing && this.markSig.startsWith(`${thing}|`)) this.stepSince = now;
      this.markSig = sig;
    }
    return m;
  }
  /** The mark on one thing: its next step, or the chat that runs on with them, and where that chat stands. */
  private markOn(x: Thing): GameMark | null {
    const m = duckMark(this.s, x) ?? helloMark(this.s, x) ?? markOf(this.s, x) ?? talkMark(this.s, x), chat = m && chatNow(this.s, x);
    return m && { ...m, on: x, ...(chat ? { chat } : {}) };
  }
  /** The tip on a thing you used up: there is nothing to take. */
  private toldOn(x: Thing): GameMark | null { const st = spentStep(this.s, x); return st && { step: st, left: 0, progress: null, on: x }; }
  /** The used-up thing under a finger, as wide of the mark as one you can use. */
  private toldTapped(pt: { x: number; y: number }): Thing | null {
    return objectsAt(this.view, this.objectsHere(), pt, HIT_PAD.tap * this.view.tw / 64).map(({ o }) => this.spotThing({ p: o.p, spot: o.spot, obj: o })).find((x) => this.toldOn(x)) ?? null;
  }
  /** The tip on what stands before you, once you stop there: passing by, it would only be in the way. */
  private toldBefore(): GameMark | null {
    if (this.frameNow - this.stillSince < PILL_STILL_MS) return null;
    const { me, c } = this.before();
    for (const q of this.thingsBy(c, PICK.front, [], me)) { const m = this.toldOn(q.x); if (m) return m; }
    return null;
  }
  /** The mark on the goal waiting on your GPS: tapped, it spins while you walk there. */
  private goalMark(at: Pos): GameMark {
    const a = this.s.runner.queue[0], going = a?.kind === 'walk' && dist(a.to, at) < 1;
    return { step: goalStep(gpsGoal(this.s)?.npc != null), left: 0, progress: going ? 0 : null, ...(going ? { going } : {}), on: { kind: 'goal', at } };
  }
  /** You are in the middle of something that is no plain walk: it keeps the mark. */
  private underWay(): boolean {
    const s = this.s, r = s.runner, a = r.current?.action ?? r.queue[0];
    return !!(r.sleep || r.hiding || r.idle || s.talk?.on || (a && a.kind !== 'walk'));
  }
  /** Somebody waits for you on your GPS: said when there is nothing to choose. */
  private walkOn(): GameMark | null { const goal = this.walkGoal(); return goal && this.goalMark(goal.at); }
  /** The goal on your GPS that a press walks you to: a friend who waits, or the safehouse. Not a bag to fetch and not the camera
   *  tapes (owner, Dec 2026: "no press needed, i just go inside"): the route shows the way, and the press is for what is there. */
  private walkGoal() { const goal = gpsGoal(this.s); return goal && !goal.live && !goal.tapes && !goal.bag ? goal : null; }
  private findMark(): GameMark | null {
    const s = this.s, r = s.runner;
    if (!this.started || s.result || this.screen !== 'none' || s.scout || this.overview || this.breakout) return null;
    const off = loopStep(s);
    if (off) return { step: off, left: 0, progress: null, on: null };
    if (talkNow(s) || s.tail || sweeping(s)) return null;
    const leaving = leaveMark(s);
    if (leaving) return { ...leaving, on: null };
    if (s.travel || s.escort || inputLocked(s)) return null;
    const flee = fleeMark(s);
    if (flee) return { ...flee, on: { kind: 'npc', id: flee.npc } };
    // Somebody reaches for the phone and would still listen, or just called out to you: that comes before whatever stands closer.
    const hears = r.hiding || r.sleep ? null : asker(s);
    if (hears) return this.markOn({ kind: 'npc', id: hears.id });
    // On the bench beside whoever has the bag: the swap, whatever else the bench is good for.
    if (besideThem(s)) return this.markOn({ kind: 'npc', id: carrier(s)!.id });
    const stay = stayMark(s);
    // In the middle of something in a room: the way out of it, beside whatever more there is to do there.
    const on = (x: Thing): GameMark | null => { const m = this.markOn(x); return !stay ? m : m && m.on === this.flowThing ? { ...m, stay } : { ...stay, on: this.flowThing ?? x }; };
    if (this.underWay() && this.flowThing && s.flow?.key === thingKey(this.flowThing)) return on(this.flowThing);
    if (stay) return { ...stay, on: this.flowThing ?? { kind: 'spot', spot: s.runner.idle!.spot, p: { ...r.pos }, ref: { spot: s.runner.idle!.spot, p: { ...r.pos }, piece: s.runner.idle!.piece } } };
    if (r.hiding && r.bin) return on({ kind: 'spot', spot: 'bin', p: r.bin });
    if (r.sleep) return null;
    const pk = this.picked;
    if (pk) {
      const at = thingPos(s, pk), walking = r.queue[0]?.kind === 'walk' || r.current?.action.kind === 'walk';
      if (at && (walking || dist(at, r.pos) <= PICK.look)) { const m = on(pk) ?? this.toldOn(pk); if (m) return !walking && dist(at, r.pos) > SCALE ? { ...m, far: true } : m; }
      this.picked = null;
    }
    if (r.queue.length && r.queue[0].kind !== 'walk') return null;
    const near = this.actTargets()[0];
    if (near) return on(near);
    const told = this.toldBefore(), far = told ? null : this.lookTargets()[0], m = far && on(far);
    return m ? { ...m, far: true } : this.walkOn() ?? told;
  }
  /** Where the mark points on screen this frame: the top of the thing it is on. */
  markAt(m: GameMark): { x: number; y: number; below?: boolean; tail?: number } | null {
    const v = this.view, scale = v.tw / 64, x = m.on;
    if (!x) return null;
    // Indoors the pill hangs below the room, so nothing covers the furniture (decision 223).
    const room = this.roomHere();
    // At the window it hangs at the bottom of the view, clear of the street you watch.
    if (m.step.id === 'up' && this.s.runner.idle?.verb === 'watch') return { x: this.meOnScreen().x, y: v.bottom, below: true };
    if (room && !m.hover && (x.kind === 'npc' || x.kind === 'guest' || (x.kind === 'spot' && (x.ref?.piece || x.spot === 'bags')))) { 
      // Under the middle of the room and its front area. The pill stays put from piece to piece; its tail slides to the one it is about.
      const f = doorFacing(grid(this.s).rows, room.x, room.y) ?? [0, 0], q = toScreen(v, room.x + 1 + f[0] / 2, room.y + 1 + f[1] / 2), xs = x.kind === 'npc' || x.kind === 'guest' ? (x.kind === 'npc' ? drawnNpcs : drawnGuests).filter((n) => n.id === x.id).map((n) => n.x) : this.shapeOf(x.ref)?.flat().map((p) => p.x);
      return { x: q.x, y: q.y, below: true, tail: xs?.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : undefined };
    }
    const body = (xs: { id: number; x: number; y: number }[], id: number) => { const d = xs.find((q) => q.id === id); return d ? { x: d.x, y: d.y - 34 * scale } : null; };
    let at: { x: number; y: number } | null;
    if (x.kind === 'goal') { const p = this.cellOnScreen(x.at); at = { x: p.x, y: p.y - v.tw * 0.3 }; }
    else if (x.kind === 'npc') {
      at = body(drawnNpcs, x.id);
      // Walking up to somebody who is out of view (or still fading in): the mark stays where they stand.
      if (!at && m.going) { const p = this.cellOnScreen(this.s.npcs[x.id].pos); at = { x: p.x, y: p.y - 34 * scale }; }
    }
    else if (x.kind === 'hunter') at = body(drawnHunters, x.id);
    else if (x.kind === 'rival') at = body(drawnRivals, x.id);
    else if (x.kind === 'walker') at = body(drawnWalkers, x.id);
    else if (x.kind === 'guest') at = body(drawnGuests, x.id);
    else if (m.step.id === 'duck' && (this.s.runner.peek ?? 0) >= 2) {
      // Peeking over one of the far edges you look up the screen: the pill hangs under the dumpster, out of your view.
      const c = cellOf(x.p), p = toScreen(v, c.x + 1, c.y + 1);
      return { x: p.x, y: p.y, below: true };
    }
    else {
      const pts = this.shapeOf(x.ref)?.flat();
      if (pts?.length) at = { x: (Math.min(...pts.map((p) => p.x)) + Math.max(...pts.map((p) => p.x))) / 2, y: Math.min(...pts.map((p) => p.y)) };
      // The floor's own spots (a lawn, a room, your part): over the middle of the cell that glows, a body's height up, so
      // neither your steps nor the mouse move it (decision 232).
      else { const c = cellOf(x.p), p = this.cellOnScreen({ x: (c.x + 0.5) * SCALE - 0.5, y: (c.y + 0.5) * SCALE - 0.5 }); at = { x: p.x, y: p.y - 40 * scale }; }
    }
    return at;
  }
  private cellOnScreen(p: Pos) { const c = tileToCell(p), q = toScreen(this.view, c.x, c.y); return onRoof(this.s) ? { x: q.x, y: q.y - storeysAt(roofs(this.s), p) * this.view.tw * 0.2 } : q; }
  /** Takes the next step on a thing. */
  private take(x: Thing): boolean {
    const s = this.s;
    if (x.kind === 'rival') { const ok = this.shout(x.id); this.markCache.at = -1e9; return ok; }
    if (x.kind === 'walker' || x.kind === 'guest') {
      const ok = hail(s, x);
      if (ok) { this.picked = null; sfx.sfx('tap'); sfx.buzz(12); this.hoverCache.at = -1e9; this.look(); this.emit(); }
      return ok;
    }
    const up = this.mark();
    if (up?.on && up.on.kind !== 'goal' && (up.step.id === 'up' || up.step.id === 'flee' || up.step.id === 'duck') && thingKey(up.on) === thingKey(x)) { this.act(); return true; }
    // Already on it (or in the chat): the mark shows that, so another tap is not a mistake.
    if (this.markOn(x)?.progress != null) { sfx.buzz(8); return false; }
    const st = takeStep(s, x);
    if (!st) { sfx.sfx('locked'); this.emit(); return false; }
    this.flowThing = x; this.picked = null; this.keepSprint();
    if (x.kind === 'npc') this.knowTip('npc'); else if (x.kind === 'spot') this.knowTip((SPOT_TIP as Record<string, string>)[x.spot]);
    sfx.sfx('tap'); sfx.buzz(st.big ? 24 : 12);
    if (this.speed === 0) this.speed = 1;
    this.hoverCache.at = -1e9; this.look(); this.emit();
    return true;
  }
  /** Where the two of you stand on screen while they ask: your answers go under both, or on a low screen to your free side. */
  talkBox() {
    // In a friend's home (bugHunt.ts) they stand under the room, or on a low screen in the corner beside it, so they never cover the floor you walk on.
    if (sweeping(this.s)) { const h = this.s.stay!.house, tw = this.view.tw, foot = toScreen(this.view, h.x + FLAT, h.y + FLAT); const low = this.view.h < PILL_BESIDE; return { x: foot.x - tw * 0.8, y: foot.y - (low ? 0 : tw * 0.5), w: tw * 1.6, h: low ? 0 : tw * 0.5, foot: foot.y, left: true }; }
    const c = talkNow(this.s), n = c && drawnNpcs.find((q) => q.id === c.npc), b = this.meBox(); return { x: b.x, y: b.y, w: b.w, h: b.h, foot: Math.max(b.y + b.h, (n?.y ?? 0) + 3 * this.view.tw / 64), left: !n || n.x <= b.x + b.w / 2 };
  }
  /** The height your answers take up, with the gap round them (Answers.tsx); 0 where they stand beside you. */
  answersH: number | null = null;
  /** Which answer a keyboard or controller is on. */
  answerSel = 0;
  /** What you say to whoever asks who you are (cover.ts). */
  answer(i: number) {
    if (!this.started || this.screen !== 'none' || this.paused() || !sayNow(this.s, i)) return;
    this.answerSel = 0; if (this.speed === 0) this.speed = 1;
    sfx.sfx('tap'); sfx.buzz(12); this.emit();
  }
  /** F, or a controller's second button: the mark moves on to the next thing in reach, then to what you look at further off. */
  next() {
    const s = this.s;
    if (!this.started || s.result || s.travel || this.screen !== 'none' || inputLocked(s) || this.paused()) return;
    const talk = talkNow(s);
    if (talk) { if (talk.answers.length) { this.answerSel = (this.answerSel + 1) % talk.answers.length; sfx.tick(0.8); this.emit(); } return; }
    const by = this.actTargets(), keys = new Set(by.map(thingKey)), ts = [...by, ...this.lookTargets().filter((x) => !keys.has(thingKey(x)))], on = this.mark()?.on, i = on && on.kind !== 'goal' ? ts.findIndex((x) => thingKey(x) === thingKey(on)) : -1;
    const x = ts[(i + 1) % Math.max(1, ts.length)];
    if (!x || (i === 0 && ts.length === 1)) { sfx.sfx('locked'); return; }
    this.flowThing = null; this.picked = x;
    sfx.tick(0.8); this.look(); this.emit();
  }
  /** The sheet offers Skip: new hacks and no room for one. */
  canSkip() { return !!this.s.draft && deckFull(this.s); }
  private walkToGoal(at: Pos) {
    queue(this.s, { kind: 'walk', to: at }); this.pointAt(at); this.keepSprint(); if (this.speed === 0) this.speed = 1;
    this.hoverCache.at = -1e9; this.look();
    sfx.sfx('tap'); this.emit();
  }
  /** When each of the crew last heard you: one shout, then they are off the mark for a while. */
  private shoutAt = new Map<number, number>();
  private hears(id: number) {
    const x = this.s.rivals?.[id];
    return !!x?.body && x.d === this.s.d && x.body.caughtAt === undefined && this.frameNow - (this.shoutAt.get(id) ?? -1e9) > SHOUT_AGAIN_MS;
  }
  /** One of the crew on your streets: tapped within earshot, you shout them some heart or a tip about the shards. */
  shout(id: number): boolean {
    const s = this.s, x = s.rivals?.[id], b = x?.body;
    if (!x || !b || x.d !== s.d || b.caughtAt !== undefined) return false;
    const d = dist(b.pos, s.runner.pos);
    if (d > SHOUT_REACH) return false;
    const r = s.runner, left = shardsNeeded(s) - r.clues;
    const sig = s.clues.find((c) => c.known && c.d !== s.d);
    const lines = [
      t('{0}! Keep moving!', x.name), t('Go {0}, they\'re slow!', x.name), t('Stay off the main roads, {0}!', x.name), t('See you outside, {0}!', x.name),
      left > 0 ? t('{0} shard{1} still out there, {2}!', left, left > 1 ? 's' : '', x.name) : shardsNeeded(s) === 1 ? t('I\'ve got the shard, {0}! Run!', x.name) : t('I\'ve got the shards, {0}! Run!', x.name),
      sig ? t('Signal\'s in {0}, {1}!', CITY[sig.d].name, x.name) : t('Watch the pings, {0}!', x.name),
    ];
    this.shoutAt.set(id, this.frameNow);
    const say = lines[Math.floor(this.frameNow / 997 + id) % lines.length];
    this.cues.say({ kind: 'runner', id: 0 }, say, this.frameNow);
    sfx.buzz(10);
    // A nod back, a moment later.
    this.later(() => { if (s.rivals?.[id]?.body) { this.cues.say({ kind: 'rival', id }, [t('On it!'), t('You too!'), t('See you out there!'), t('Thanks!'), t('Move it!')][(id + r.clues) % 5], this.frameNow); this.emit(); } }, 900);
    this.emit();
    return true;
  }
  /** Act (a tap on the right side or on the mark, Ⓐ, E): what the mark says, nothing else. Moving is what leaves. */
  act() {
    const s = this.s;
    if (!this.started || s.result || this.screen !== 'none') return;
    if (s.travel) {
      if (s.travel.loop?.caught) { sfx.sfx('locked'); return; }
      if (!loopStep(s) || this.paused()) return;
      // Paused to think it over: getting off is the decision, so the clock runs again.
      if (this.speed === 0) this.speed = 1;
      getOff(s); sfx.sfx('tap'); sfx.buzz(20); this.look(); this.emit(); return;
    }
    if (this.overview) { this.endOverview(); return; }
    if (this.tip) { this.dismissTip(); return; }
    if (this.lvl) { if (this.lvl.phase !== 'pick') this.skipLevelBurst(); else this.takeSkill(this.lvlSel); return; }
    if (this.trade) { this.nextTrade(); return; }
    if (this.jOpen) { this.confirmJoker(); return; }
    if (inputLocked(s)) { sfx.sfx('locked'); return; }
    if (s.scout) { this.callDrone(); return; }
    // In a friend's home there is only ever one thing to look into: the same key, or thumb, as for anything else.
    if (talkNow(s)) { if (this.padUsed || s.sweep?.phase === 'hunt') this.answer(this.answerSel); return; }
    if (sweeping(s)) return;
    const was = this.markSig, m = this.look();
    // You only just looked at it: the first press never sends you off to a thing you had not seen chosen.
    if (m?.far && this.markSig !== was) { sfx.tick(0.8); this.emit(); return; }
    if (m?.step.id === 'flee' && !m.going) { this.leaveRoom(m.step); return; }
    if (m?.step.id === 'up' && this.frameNow - this.stepSince >= STEP_GUARD_MS) { this.getUp(); return; }
    if (m?.step.id === 'duck' && this.frameNow - this.stepSince >= STEP_GUARD_MS) { this.duck(); return; }
    if (!m || !m.on || m.step.tells) { if (!busyNow(s)) sfx.sfx('locked'); return; }
    // Under way, or the next step only just came up: a double tap never takes two.
    if (m.progress !== null || this.frameNow - this.stepSince < STEP_GUARD_MS) { sfx.buzz(8); return; }
    if (m.on.kind === 'goal') { this.walkToGoal(m.on.at); return; }
    this.take(m.on);
  }
  /** Out of the seat, the crowd or the restroom you are in. */
  getUp() { if (!this.s.runner.idle) return; cancel(this.s, 0); this.flowThing = null; sfx.sfx('tap'); sfx.buzz(12); this.markCache.at = -1e9; this.look(); this.emit(); }
  /** Drop everything and walk out of the room. */
  private leaveRoom(st: Step) { cancel(this.s, 0); this.s.runner.queue = []; queue(this.s, st.action!); this.flowThing = null; this.picked = null; this.keepSprint(); if (this.speed === 0) this.speed = 1; sfx.sfx('tap'); sfx.buzz(12); this.markCache.at = -1e9; this.look(); this.emit(); }
  /** Moves the controller highlight along a row: level-up, joker and spoils cards. */
  menuMove(dir: 'up' | 'down' | 'left' | 'right') {
    const step = { up: 0, down: 0, left: -1, right: 1 }[dir];
    if (this.lvl) {
      const n = skillOffer(this.s)?.length ?? 0;
      if (n && this.lvl.phase === 'pick' && (dir === 'left' || dir === 'right')) this.selectSkill(this.lvlSel < 0 ? (step > 0 ? 0 : n - 1) : (this.lvlSel + Math.sign(step) + n) % n);
      return;
    }
    if (this.trade) {
      const ok = this.s.jokers.map((_, i) => i).filter((i) => tradeable(this.s, i)), at = ok.indexOf(this.trade.sel);
      if (step && ok.length) this.selectTrade(ok[(at + step + ok.length) % ok.length]);
      return;
    }
    if (this.jOpen) {
      const at = this.jSel ?? { kind: 'hand' as const, i: -1 }, list = at.kind === 'draft' ? this.s.draft ?? [] : this.s.jokers;
      if (list.length && step) this.selectJoker(at.kind, at.i < 0 ? (step > 0 ? 0 : list.length - 1) : (at.i + step + list.length) % list.length);
      return;
    }
    if (this.screen === 'spoils') {
      const n = this.spoils?.cards.length ?? 0;
      if (!n) return;
      this.menuSel = Math.max(0, Math.min(n - 1, this.menuSel + Math.sign(step)));
      sfx.tick(0.6); this.emit();
      return;
    }
  }
  /** Turns each frame of controller and keyboard input into commands (inputRouter.ts); pollPad carries them out. */
  private router = new InputRouter();
  /** A direction held against the edge of an in-run overlay, and since when (decision 136): the screen edge
   *  glows while it lasts, and after EDGE_CLOSE_MS it closes and the hero walks on that way. */
  edgePush: { dir: 'up' | 'down' | 'left' | 'right'; since: number } | null = null;
  private edgeTok = 0;
  private setEdge(dir: 'up' | 'down' | 'left' | 'right' | null, now = this.frameNow) {
    if (!dir) { if (this.edgePush) { this.edgePush = null; this.emit(); } return; }
    if (this.edgePush?.dir === dir) return;
    this.edgePush = { dir, since: now }; this.emit();
  }
  private closeAtEdge() {
    if (this.tip) this.dismissTip();
    if (this.jOpen) this.closeJokers();
    if (this.logOpen) this.closeLog();
    if (this.mapOpen) this.closeMap();
    this.edgePush = null; this.emit();
  }
  /** What the input router sees, read live: each read reflects the commands already carried out this frame. */
  private inputCtx(): InputCtx {
    const g = this;
    return {
      get padName() { return g.padName; },
      get padLit() { return g.padLit; },
      get padUsed() { return g.padUsed; },
      get pad() { return g.input.mode === 'controller'; },
      get screen() { return g.screen; },
      get settingsOpen() { return g.settingsOpen; },
      get controlsOpen() { return g.controlsOpen; },
      get leaving() { return g.leaveAsk; },
      get levelUp() { return !!g.lvl || !!g.trade; },
      get jokersOpen() { return g.jOpen; },
      get mapOpen() { return g.mapOpen; },
      get aiming() { return !!g.mapAim && g.mapOpen && !g.settingsOpen && !g.leaveAsk; },
      get logOpen() { return g.logOpen; },
      get overview() { return !!g.overview; },
      get opening() { return !!g.breakout; },
      get tip() { return !!g.tip; },
      get inRun() { return g.started && !g.s.result; },
      get travel() { return !!g.s.travel; },
      get edgePush() { return g.edgePush; },
      get ringActive() { return !!g.focusNav && g.focusNav.active(); },
    };
  }
  /** One frame of controller and keyboard input: the router decides, Game carries each command out in order. */
  private pollPad(now: number) {
    const f = this.padSource?.() ?? null, ctx = this.inputCtx();
    for (const c of f ? this.router.frame(f, now, ctx) : this.router.none(ctx)) this.runCommand(c, now);
  }
  private runCommand(c: Command, now: number) {
    const fn = this.focusNav;
    switch (c.t) {
      case 'padName': this.padName = c.name; this.emit(); return;
      case 'padLit': this.padLit = c.btn; if (this.settingsOpen || this.controlsOpen) this.emit(); return;
      case 'sprint': this.sprintKey = c.on; return;
      case 'mode': this.noteInput(c.note, now); return;
      case 'ringShow': fn?.show(); return;
      case 'ringSync': fn?.sync(); return;
      case 'ringMove': {
        if (!fn) return;
        // The ring's move tells whether it hit the layer's edge; after a move, a look ahead says if it's at the edge now.
        const d = c.dir, tok = ++this.edgeTok, closable = c.closable;
        void Promise.resolve(fn.move(d)).then(async (moved) => {
          if (!closable || tok !== this.edgeTok || this.router.dir !== d) return;
          if (moved === false) { this.setEdge(d); return; }
          this.setEdge(null);
          if (fn.canMove && (await fn.canMove(d)) === false && tok === this.edgeTok && this.router.dir === d) this.setEdge(d);
        });
        return;
      }
      case 'ringDown': fn?.down(); return;
      case 'edge': this.setEdge(c.dir, now); return;
      case 'closeAtEdge': this.closeAtEdge(); return;
      case 'scroll': fn?.scroll?.(c.y * Math.abs(c.y) * SCROLL_PX_S * Math.min(0.05, Math.max(0, now - this.last) / 1000)); return;
      case 'zoom': this.zoomBy(c.step); return;
      case 'aimMove': this.moveAim(c.x, c.y, Math.min(0.05, Math.max(0, now - this.last) / 1000)); return;
      case 'aimSet': this.setAim(); return;
      case 'back': this.back(); return;
      case 'openSettings': this.openSettings(); return;
      case 'closeSettings': this.closeSettings(); return;
      case 'openJokers': this.openJokers(); return;
      case 'closeJokers': this.closeJokers(); return;
      case 'closeMapLog': this.mapOpen = false; this.logOpen = false; this.emit(); return;
      case 'stop': if (!this.askLeave()) this.stop(); return;
      case 'act': this.act(); return;
      case 'next': this.next(); return;
      case 'answer': this.answer(c.i); return;
      case 'toggleMap': this.toggleMap(); return;
      case 'toggleLog': this.toggleLog(); return;
      case 'pause': this.togglePause(); return;
      case 'speed': if (safeAsleep(this.s)) return; this.setSpeed(c.step < 0 ? Math.max(1, this.speed - 1) : Math.min(SPEED_MULT.length - 1, this.speed + 1)); return;
      case 'walk': this.steer(c.x, c.y, false); return;
      case 'halt': this.steer(0, 0); return;
    }
  }

  // ---------- runs ----------
  loadRun(seed: number, plan: RunSetup) {
    this.startOn(newSim(seed, plan)); colourRivals(this.s, this.meta.you.hood);
  }
  /** A run's state takes the stage, new or saved: everything the last one left behind goes. */
  private startOn(s: SimState) {
    this.breakout = null; this.controlsOpen = false; this.goAt = 0; this.relax = null; this.tipsAfter = 0;
    this.s = s; this.speed = 0; this.leaveAsk = false; this.logOpen = false; this.jOpen = false; resetAnims(); resetRender('run'); setRunnerHood(HOODS[this.meta.you.hood]?.c); this.picked = null; this.flowThing = null; this.face = this.faceAt = null; this.mapOpen = false; this.endAt = 0; this.catchAt = 0; this.catchSeen = [];
    this.usedThisRun = new Set(); this.waypoints = []; this.gpsPin = null;
    this.spottedThisRun = false; this.spotFreezeUntil = 0; this.alert = null;
    this.levelAt = 0; this.sprintTap = this.sprintGo = false; this.ranLeft = 0; this.clicked = null; this.lvl = null; this.lvlQueue = []; this.trade = null;
    this.flags = { chased: false, starving: false, deploying: false, ending: false, endKind: '', cinebars: false, catchPhase: '', word: false };
    this.view.film = null; this.filmAt = 0;
    this.cues.reset();
    this.view.cam = tileToCell(this.s.runner.pos); this.base.cam = { ...this.view.cam }; this.overview = null; this.escortShown = this.s.escort; this.errandShown = this.s.errand?.phase === 'brief' ? null : this.s.errand; this.heistShown = this.s.heist?.phase === 'brief' ? null : this.s.heist; this.errandLook = 0; this.droneWas = this.droneHome = this.pushSpent = false;
  }
  // ---------- leaving a run and coming back (menu audit, 1) ----------
  /** The question before a run is left. */
  leaveAsk = false;
  /** The list of mods still locked, over the loadout. */
  locksOpen = false;
  showLocks(on: boolean) { if (this.locksOpen === on || (on && this.screen !== 'brief')) return; this.locksOpen = on; sfx.sfx(on ? 'open' : 'close'); this.emit(); }
  /** The title asks to hold before the saved run is given up. */
  giveUpAsk = false;
  /** The slot held a run this version can't play any more: the title says so once. */
  runLost = false;
  /** The game hour of the last save: a run saves itself at every full hour, on pause and when the app goes away. */
  private savedHour = -1;
  /** The clock of the run you left in this slot, in game minutes; null when there is none. */
  get savedRun(): number | null { return this.profile.runHead()?.t ?? null; }
  /** A real run, past its opening and not yet over. */
  private keepable() { return this.started && this.screen === 'none' && !this.s.result && !bare(this.s) && !this.breakout; }
  saveRun() {
    if (!this.keepable()) return;
    this.savedHour = Math.floor(this.s.t / 60);
    this.profile.saveRun({ s: this.s, extra: { used: [...this.usedThisRun], spotted: this.spottedThisRun, pin: this.gpsPin, levels: this.lvlQueue } });
  }
  /** A saved run that can't be played any more goes, and the title says so, instead of a ▶ that leads nowhere. Lays out
   *  the saved city, so call it before the title's own is made. */
  private checkRun() {
    this.runLost = this.profile.hasRun() && !this.profile.loadRun();
    if (this.runLost) this.profile.dropRun();
  }
  /** Back into the run you left: the same minute, street and dice. It stands still first if a hunter is after you. */
  private resumeRun(): boolean {
    const saved = this.profile.loadRun();
    if (!saved) return false;
    const { s, extra } = saved;
    this.setup = s.setup; this.runSeed = s.rng0;
    this.startOn(s);
    this.usedThisRun = new Set(extra.used); this.spottedThisRun = extra.spotted; this.gpsPin = extra.pin as typeof this.gpsPin; this.lvlQueue = extra.levels;
    // What was already on screen when you left is no news.
    this.alertFor = s.spotted; this.departSeen = s.travel;
    this.cues.seen(s.toasts);
    this.savedHour = Math.floor(s.t / 60);
    this.spoils = null; this.giveUpAsk = false;
    sfx.stopDrone(); sfx.rain(0, 0);
    this.screen = 'none';
    this.land(false);
    if (levelBusy(s) === 'chase') this.speed = 0;
    this.emit();
    return true;
  }
  /** You stand paused with nothing else open: the way out shows. */
  canLeave() { return this.keepable() && this.speed === 0 && !this.paused() && !this.tip && !this.overview; }
  /** "Leave this run?", from a street that stands still. False when there is nothing to leave. */
  askLeave(): boolean {
    if (!this.canLeave()) return false;
    this.leaveAsk = true; sfx.sfx('open'); this.emit();
    return true;
  }
  closeLeave() { if (!this.leaveAsk) return; this.leaveAsk = false; sfx.sfx('close'); this.emit(); }
  /** "Keep running": the question goes and the clock runs again. */
  keepRunning() { this.closeLeave(); this.setSpeed(1); }
  leaveRun() {
    if (!this.leaveAsk) return;
    this.leaveAsk = false;
    this.saveRun();
    this.nextRun();
  }
  askGiveUp(on: boolean) { if (this.giveUpAsk === on) return; this.giveUpAsk = on; sfx.sfx(on ? 'open' : 'close'); this.emit(); }
  /** The saved run is over for good; ▶ starts a new one. */
  giveUpRun() { this.giveUpAsk = false; this.profile.dropRun(); sfx.boom(0.6); sfx.buzz([40, 30, 80]); this.emit(); }

  // ---------- the street test (decision 207) ----------
  /** Street test runs started since the page was opened, for the end card. */
  streetRuns = 0;
  /** What the route on the ground leads to: the shard, then the exit. */
  private streetAim: Pos | null = null;
  /** Straight onto the street, no title or briefing: the first run from the street test link, and "Again" after it.
   *  Nothing of it is saved: no progress, no board, only the tips seen (apart from the normal game's). */
  startStreet() {
    this.runSeed = this.newSeed();
    this.setup = streetSetup(this.runSeed);
    this.loadRun(this.runSeed, this.setup);
    this.spoils = null; this.streetAim = null; this.streetRuns++;
    this.tip = null; this.tipHeld = false; this.lastTipAt = this.nextTipCheck = -1e9;
    sfx.stopDrone(); sfx.rain(0, 0);
    this.screen = 'none';
    this.land();
  }
  private streetFrame() {
    const s = this.s, st = s.street;
    if (!st || !this.started || s.result) return;
    const aim = !bare(s) ? null : s.runner.clues >= shardsNeeded(s) ? s.exit.at : s.clues[0]?.at;
    if (aim && (this.streetAim !== aim || !this.gpsPin)) { this.streetAim = aim; this.gpsPin = { d: s.d, at: { x: aim.x + 0.5, y: aim.y + 0.5 }, walk: { ...aim } }; }
    // A check runs at normal speed: it is only 3 seconds, and it is the game.
    if (st.checker !== null && this.speed > 1) this.speed = 1;
  }
  /** A new save asks how it is played before its first run. */
  get pickMode(): boolean { return this.profile.fresh(); }
  /** Custom Mode or Story-Mode on a new save, then straight in. */
  startAs(custom: boolean) {
    if (!this.profile.setMode(custom ? 'hardcore' : undefined)) return;
    if (custom || this.custom) this.replan();
    this.enter();
  }
  /** The first tap on the title: sound on, then back into the run you left, the intro (first time) or the briefing. */
  enter() {
    sfx.unlock();
    sfx.boom(1); sfx.glitch(); sfx.buzz(40);
    if (this.profile.hasRun() && this.resumeRun()) return;
    this.runLost = false;
    if (!this.introSeen && !this.plain) return this.intro();
    sfx.startDrone();
    this.toBrief(); this.emit();
  }
  intro() {
    sfx.unlock();
    this.profile.markIntroSeen();
    sfx.stopDrone(); sfx.rain(0, 0);
    this.screen = 'intro';
    this.introRoom = false;
    // Your handle on your name plate from the first shot (it is the one the run will use).
    this.ensureAlias();
    this.introHunt = this.placeIntro();
    this.introShow(0);
    this.emit();
  }
  // ---------- the intro as one take (decision 162, reworked) ----------
  /** Which of the five beats is up and when it began. The beats are the picture and the game owns the clock (a beat holds, then the next). */
  introIdx = 0; introT0 = 0;
  /** The intro got as far as the hunters: it has shown the server room, so this run's opening
   *  starts on the street (the room is not shown a second time). */
  introRoom = false;
  private introHunt: [number, number] | undefined;
  /** Where the hunters come in from, in this run's district, and where they close in on (relative to the hideout). */
  private placeIntro(): [number, number] | undefined {
    const s = this.s, h = s.hideout;
    if (!h) return undefined;
    const o = tileToCell(h.inside), g = grid(s), streets = CITY[s.d].streets;
    // The hunters come in from the left, the right, the top and the bottom of the picture towards the hideout, each along a
    // real street path, all four there at the same time, however winding their streets. At the district's rim the middle moves in, so none is lost.
    const rim = 6 * SCALE, inside = (v: number, n: number) => Math.min(n * SCALE - rim, Math.max(rim, v)), c = { x: inside(h.inside.x + 10, g.CW), y: inside(h.inside.y + 6, g.CH) };
    this.introHunters = s.hunters.slice(0, 4).map((x, k) => {
      const a = INTRO_FROM[k], road = (q: Pos) => streets.reduce((m, p) => (dist(p, q) < dist(m, q) ? p : m));
      const from = road({ x: c.x + a[0] * 30, y: c.y + a[1] * 30 }), to = road({ x: c.x + a[0] * SCALE, y: c.y + a[1] * SCALE });
      const path = g.path(from, to);
      return { id: x.id, app: x.app, nemesis: !!x.nemesis, path: path.length ? path.slice(-INTRO_CLOSE) : [from] };
    });
    this.introClear = this.introHunters.map((h) => tileToCell(h.path[h.path.length - 1]));
    const at = tileToCell(c);
    return [at.x - o.x, at.y - o.y];
  }
  /** Where they end up: the houses that would hide them there are low from the first frame, all others stand. */
  private introClear: Pos[] = [];
  private introHunters: { id: number; app: import('../../../src/survival/sim').Hunter['app']; nemesis: boolean; path: Pos[] }[] = [];
  private introCues: { ms: number; f: () => void }[] = [];
  private introShow(k: number) {
    this.introIdx = k; this.introT0 = this.clk.now(); this.introCues = [];
    // One take: no glitch between beats, only sound for what happens on screen.
    const id = INTRO_SHOTS[k].id;
    const cue = (ms: number, f: () => void) => this.introCues.push({ ms, f });
    // The hack ticks up and finds it; the forecast cuts in over it; then your faces.
    if (id === 'forecast') { [350, 650, 950, 1250, 1550].forEach((ms) => cue(ms, () => sfx.tick(1.2))); cue(1700, () => sfx.pickup(1)); cue(2300, () => { sfx.glitch(); sfx.slam(); sfx.buzz(60); }); cue(4650, () => sfx.boom(0.8)); }
    // Midnight comes closer: a tick a second, then a heartbeat under "It will be tonight."
    if (id === 'doubt') { [500, 1500, 2500, 3500].forEach((ms) => cue(ms, () => sfx.tick(1.1))); cue(4200, () => sfx.heartbeat(1)); cue(4900, () => sfx.heartbeat(1)); }
    if (id === 'lockdown') { cue(4000, () => sfx.sfx('locked')); cue(3800 + INTRO_BROKE, () => { sfx.alarm(); sfx.buzz([60, 60, 60]); }); cue(5850 + INTRO_BROKE, () => sfx.whoosh(1.4)); }
    if (id === 'hunt') { this.introRoom = true; cue(150, () => sfx.squelch()); cue(500, () => sfx.boom(0.8)); }
    if (id === 'plan') cue(400, () => sfx.boom(0.5));
  }
  /** Tap: the next shot, or the briefing after the last. */
  introNext() {
    if (this.screen !== 'intro') return;
    if (this.introIdx + 1 >= INTRO_SHOTS.length) return this.introDone();
    this.introShow(this.introIdx + 1); this.emit();
  }
  /** The intro shot now up, with the line being said, or null off the intro. */
  introNow(): (IntroFrame & { line: ReturnType<typeof introLine>; count: number }) | null {
    if (this.screen !== 'intro') return null;
    const f = introFrame(this.introIdx, this.clk.now() - this.introT0, this.reducedMotion, this.introHunt);
    // Custom Mode may ask for other days or more shards than the story's narrator knows.
    const said = introLine(this.introIdx, f.ms), c = this.setup.custom;
    const line = said && c && f.id === 'plan' ? { ...said, text: c.keyShards === 1 ? t('Find 1 key shard and the hidden backdoor. It opens at {0}.', exitAt(c.days)) : t('Find {0} key shards and the hidden backdoor. It opens at {1}.', c.keyShards, exitAt(c.days)) } : said;
    return { ...f, line, count: INTRO_SHOTS.length };
  }
  private runIntro(now: number) {
    if (this.screen !== 'intro') return;
    const e = now - this.introT0;
    this.introCues = this.introCues.filter((c) => { if (e < c.ms) return true; c.f(); return false; });
    if (e >= INTRO_SHOTS[this.introIdx].ms) this.introNext();
  }
  /** The intro's set for the renderer: this run's hideout and street, with you and the crew in your own colours, and the
   *  district's hunters once the camera is up over it. */
  private introStage(): View['stage'] {
    const f = this.introNow()!, s = this.s, o = tileToCell(s.hideout ? s.hideout.inside : s.runner.pos);
    const who = this.crewSeats(), seats = f.seats;
    // They work their devices; the forecast, and then the lockdown, make them start.
    const act = (f.id === 'forecast' && f.ms < 2300) || (f.id === 'lockdown' && f.ms < 4000) ? 'read' : (f.id === 'forecast' && f.ms < 3400) || (f.id === 'lockdown' && f.ms < 4900 + INTRO_BROKE) ? 'flinch' : null;
    const crew = (who.length ? who.map((w) => ({ name: w.name, col: w.c })) : INTRO_CREW.map((c) => ({ name: '', col: c }))).slice(0, seats.length)
      .map((w, k) => ({ ...w, x: seats[k].x, z: seats[k].z, face: seats[k].face, moving: false, size: ROOM_SIZE, act: typeof f.line?.who === 'number' && f.line.who === k ? 'chat' : act }));
    // Walking in from the moment they show, at a steady pace (hunt and plan are one stretch of their walk).
    const walk = this.introIdx >= 3 ? (this.clk.now() - this.introT0 + (this.introIdx === 4 ? INTRO_SHOTS[3].ms : 0) - 300) / 1000 * 8 : 0;
    const hunters = f.hunters > 0 ? this.introHunters.map((h) => ({ id: h.id, pos: h.path[Math.max(0, Math.min(h.path.length - 1, Math.floor(walk)))], app: h.app, nemesis: h.nemesis, alpha: f.hunters })) : undefined;
    return { ox: o.x, oz: o.y, frame: f, dark: f.dark, clear: this.introClear, thin: this.introClear, side: this.hideoutSide(), crew, crewAlpha: f.crew, hunters, light: { night: f.night, hour: f.hour }, say: typeof f.line?.who === 'number' ? { seat: f.line.who, text: f.line.text, op: f.line.op } : undefined };
  }
  introDone() { sfx.startDrone(); sfx.boom(0.7); this.toBrief(); this.emit(); }
  /** The briefing is two short screens (playtest feedback): your loadout (not on the first run: there is nothing to bring or to go for yet), then the threat with hold-to-deploy. */
  hasLoadout() { return this.meta.runs > 0 || this.meta.contacts.length > 0; }
  /** Mods to choose from for this run. */
  private picksMods() { const c = this.rules; return c.mods && this.meta.perks.some((k) => perkFits(c, k)); }
  toBrief() {
    if (finalePending(this.meta)) { this.toFinale(); return; }
    if (this.meta.offer) { this.screen = 'spoils'; return; }
    this.ensureAlias();
    if (this.plain && !this.picksMods()) { this.countIn(); return; }
    if (!this.hasLoadout()) { this.deploy(); return; }
    this.screen = 'brief';
  }
  /** Your handle (decision 131): one is dealt the first time, and kept until you change it. */
  ensureAlias() { this.profile.ensureAlias(Math.random); }
  rerollAlias() { this.profile.rerollAlias(Math.random); sfx.tick(0.8); this.emit(); }
  /** Typing your own handle (pressing it on the first briefing screen): the text so far, null when not editing. It goes on
   *  the shared leaderboard, so it follows the board's rules (cleanAlias). */
  aliasDraft: string | null = null;
  editAlias() { if (this.screen !== 'brief' || this.aliasDraft !== null) return; this.aliasDraft = this.meta.you.alias; this.emit(); }
  typeAlias(raw: string) { if (this.aliasDraft === null) return; this.aliasDraft = typingAlias(raw); this.emit(); }
  /** "Generate alias" while editing: a dealt handle in the field, kept on Done like a typed one. */
  generateAlias() { if (this.aliasDraft === null) return; this.aliasDraft = newAlias(Math.random, cleanAlias(this.aliasDraft) ?? this.meta.you.alias); sfx.tick(0.8); this.emit(); }
  /** Keeps the handle in the field; an empty one keeps the handle you had. False when nothing valid was typed. One that can't
   *  stand on the leaderboard keeps the field open, or your old handle when you move on (`leave`). */
  doneAlias(leave = false): boolean {
    if (this.aliasDraft === null) return false;
    const typed = cleanAlias(this.aliasDraft), bad = !!typed && badName(typed), a = bad ? null : typed;
    if (bad && !leave) { this.emit(); return false; }
    this.aliasDraft = null;
    if (a) this.profile.setAlias(a);
    this.emit();
    return !!a;
  }
  cancelAlias() { if (this.aliasDraft === null) return; this.aliasDraft = null; this.emit(); }
  setHood(i: number) {
    if (!HOODS[i] || this.meta.you.hood === i) return;
    this.profile.setHood(i); setRunnerHood(HOODS[i].c); sfx.tick(0.8); this.emit();
  }
  replayTips() { this.profile.clearTips(); this.tipsOff = false; this.emit(); }
  /** Takes a mod along or leaves it. False, and nothing changed, when every slot is taken: you choose what comes off. */
  togglePerk(k: Meta['perks'][number]): boolean {
    const m = this.meta;
    m.loadout = m.loadout.filter((p) => m.perks.includes(p));
    if (m.loadout.includes(k)) m.loadout = m.loadout.filter((p) => p !== k);
    else if (m.loadout.length >= m.slots) return false;
    else m.loadout.push(k);
    this.saveMeta(); sfx.tick(0.8); this.emit();
    return true;
  }
  /** A plain run: no briefing and no opening. You stand on the street and the count is at 3. */
  private countIn() {
    this.loadRun(this.runSeed, this.setup);
    sfx.stopDrone(); sfx.rain(0, 0);
    this.screen = 'breakout';
    this.breakoutStreet(true);
  }
  /** The threat (decisions 87, 108, 229): who is hunting you, then the map with your start on it; hold to deploy drops you in. */
  deploy() {
    if (this.aliasDraft !== null) this.doneAlias(true);
    const m = this.meta;
    this.setup = { ...this.setup, perks: wornPerks(m), crew: m.ng ? rivalCrew(m) : undefined };
    if (this.plain) { this.countIn(); this.emit(); return; }
    this.loadRun(this.runSeed, this.setup);
    sfx.stopDrone(); sfx.rain(0, 0);
    const s = this.s;
    // Only the officers stand in the lineup (owner QA, Dec 2026): the boss, then the elites, nearest first; your nemesis
    // too if they're still a rookie. The rookies are the "+N" tile.
    const officers = s.hunters.filter((h) => (h.rank ?? 0) > 0 || h.nemesis).sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0) || (postOf(a) === s.d ? 0 : 1) - (postOf(b) === s.d ? 0 : 1) || a.id - b.id);
    const cast = officers.slice(0, 5);
    this.screen = 'deploy'; this.dropMap = false;
    const id = this.uid++;
    this.lineup = { id, total: s.hunters.filter((h) => !h.op).length, cast: cast.map((h) => ({ name: h.name, app: h.app, nemesis: !!h.nemesis, rank: h.rank ?? 0, squad: s.hunters.filter((x) => x.squad === h.id && x !== h).length, lead: (h.rank ?? 0) > 0 ? -1 : cast.findIndex((x) => x !== h && x.id === h.squad), where: CITY[postOf(h)].name, skills: (s.corpSkills ?? []).filter((k) => SKILLS[k].who === ((h.rank ?? 0) === 2 ? 'boss' : 'elite') && (h.rank ?? 0) > 0) })) };
    cast.forEach((h, i) => this.later(() => { if (this.lineup?.id === id && !this.dropMap) { sfx.boom(h.nemesis ? 1 : 0.55); if (h.nemesis) sfx.glitch(); sfx.buzz(h.nemesis ? [30, 40, 60] : 25); } }, DEPLOY.first + i * DEPLOY.step));
    // It stays until you hold to deploy: the threat you are about to face, read at your pace.
    this.deployTimer = id;
    this.emit();
  }
  /** From the hunters on to the map, and back. */
  showDropMap() { if (this.screen !== 'deploy' || this.dropMap) return; this.dropMap = true; sfx.whoosh(0.7); this.emit(); }
  backToHunters() { if (this.screen !== 'deploy' || !this.dropMap) return; this.dropMap = false; if (this.lineup) this.lineup.seen = true; this.emit(); }
  backToLoadout() {
    if (this.screen !== 'deploy') return;
    this.deployTimer = 0; this.lineup = null; this.screen = 'brief'; sfx.startDrone(); this.emit();
  }
  skipLineup() {
    if (this.screen !== 'deploy') return;
    this.deployTimer = 0;
    this.lineup = null;
    // Every run opens at the crew's hideout (decision 154) or on its way there. Straight after
    // an intro that has shown the room, the run starts with the four of you on the street in the morning: no scene twice.
    this.screen = 'breakout';
    this.startOpening();
    sfx.whoosh(1.4);
    if (this.introRoom) { this.introRoom = false; this.breakoutStreet(); return; }
    sfx.glitch();
    if (this.asleep) this.holdAway(); // it started while another window was in front
    this.emit();
  }
  // ---------- a run's opening as one take (decisions 159, 213) ----------
  /** Which opening plays, since when, how far its sounds are, and where: the hideout's spot inside the door, the four street
   *  spots the run starts from and the road outside. `story.ts` `runFrame` scripts it. */
  private opening = { set: 'street' as RunSet, t0: 0, ox: 0, oz: 0, place: RUN_PLACE, cued: 0, clear: [] as Pos[], thin: [] as Pos[] };
  /** Which near wall of the set the door frame stands in: the way this run's real hideout door faces. */
  private hideoutSide(): DoorSide {
    const h = this.s.hideout;
    return h ? doorSide([Math.sign(h.door.x - h.inside.x), Math.sign(h.door.y - h.inside.y)]) : 'e';
  }
  private startOpening() {
    const s = this.s, h = s.hideout, o = tileToCell(h ? h.inside : s.runner.pos);
    const rel = (p: Pos): [number, number] => { const c = tileToCell(p); return [c.x - o.x, c.y - o.y]; };
    const set = this.crewScene().set, road = h ? this.vanRoad(h.door, h.out, rel) : null;
    // The corp's car: the run starts where the four of you stand once it is gone, so nobody has to go anywhere first.
    if (set === 'van' && road) {
      const g = grid(s), at = vanSpots(road).map(([x, z]) => g.nearestWalkable({ x: Math.round((o.x + x) * SCALE - 0.5), y: Math.round((o.y + z) * SCALE - 0.5) }));
      this.crewSeats().forEach((w, k) => { const b = (s.rivals ?? []).find((x) => x.id === w.id); if (w.you) s.runner.pos = at[k]; else if (b?.body?.hold) { b.body.pos = at[k]; b.at = { ...at[k] }; } });
    }
    const spots = this.crewSeats().map((w, k) => { const at = w.you ? s.runner.pos : (s.rivals ?? []).find((x) => x.id === w.id)?.body?.pos; return at ? rel(at) : RUN_PLACE.spots[k]; });
    const place = { ...RUN_PLACE, spots, side: this.hideoutSide(), ...road };
    // No house and no tree hides the four of you, nor the car where it stops. They stay like that until GO.
    const seen = [spots[1] ?? spots[0], ...spots.filter((_, k) => k !== 1), ...(set === 'van' ? [0, 1, 2].map((n): [number, number] => [place.out[0] - place.dir[0] * n, place.out[1] - place.dir[1] * n]) : [])];
    const at = seen.map(([x, z]) => ({ x: o.x + x, y: o.y + z }));
    this.opening = { set, t0: this.clk.now(), ox: o.x, oz: o.y, place, cued: 0, clear: at, thin: at };
    resetAnims();
  }
  /** The middle of the road the hideout's door looks out on (often with a pavement between), and the way a van comes down it:
   *  from an end with room to come from, and on to where there is road left (`ahead`, cells). */
  private vanRoad(door: Pos, step: Pos, rel: (p: Pos) => [number, number]): Pick<RunPlace, 'out' | 'dir' | 'ahead'> {
    const g = grid(this.s), cell = (p: Pos) => [Math.floor(p.x / SCALE), Math.floor(p.y / SCALE)], mid = (x: number, y: number) => ({ x: x * SCALE + (SCALE - 1) / 2, y: y * SCALE + (SCALE - 1) / 2 });
    const [dx, dy] = cell(door), [ox, oy] = cell(step), fx = Math.sign(ox - dx), fy = Math.sign(oy - dy), road = (x: number, y: number) => onStreetLine(x, y) && g.walkable({ x: Math.floor(mid(x, y).x), y: Math.floor(mid(x, y).y) });
    const k = Math.max(0, [0, 1, 2, 3].findIndex((n) => road(ox + fx * n, oy + fy * n))), cx = ox + fx * k, cy = oy + fy * k;
    const free = ([a, b]: [number, number], back = -1) => { let n = 0; while (n < 6 && road(cx + back * a * (n + 1), cy + back * b * (n + 1))) n++; return n; };
    const good = (d: [number, number]) => 10 * Math.min(4, free(d)) + free(d, 1), dir = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as [number, number][]).reduce((a, b) => (good(b) > good(a) ? b : a));
    return { out: rel(mid(cx, cy)), dir, ahead: free(dir, 1) };
  }
  /** Seat order: crew, you, crew, crew. */
  private crewSeats() {
    const sc = this.crewScene(), rv = this.s.rivals ?? [];
    const seats = [{ ...sc.crew[0], id: rv[0]?.id ?? -1, you: false }, { ...sc.you, id: -1, you: true }, { ...sc.crew[1], id: rv[1]?.id ?? -1, you: false }, { ...sc.crew[2], id: rv[2]?.id ?? -1, you: false }];
    return seats.filter((x) => x.you || x.name) as { name: string; c: string; id: number; you: boolean }[];
  }
  /** The opening's current frame (null once the street part has begun). */
  openingNow(): RunFrame | null {
    const O = this.opening;
    return this.screen === 'breakout' ? runFrame(O.set, this.clk.now() - O.t0, O.place, this.reducedMotion) : null;
  }
  /** The line being said now: a seat (a bubble over their head), or the corp's radio or newsreader. */
  openingLine() {
    const f = this.openingNow();
    return f?.say ? { who: f.say.who, text: this.crewScene().lines[f.say.line], op: f.say.op } : null;
  }
  private runOpening() {
    const f = this.openingNow(), O = this.opening;
    if (!f) return;
    for (const cues = RUN_CUES[O.set]; O.cued < cues.length && f.ms >= cues[O.cued][0];) cues[O.cued++][1]();
    if (f.done) this.breakoutStreet(false, true);
  }
  /** The set for the renderer this frame, or undefined on the street. */
  stageNow(): View['stage'] {
    if (this.screen === 'intro') return this.introStage();
    const f = this.openingNow();
    if (!f) return undefined;
    const O = this.opening, sc = this.crewScene(), say = this.openingLine(), hour0 = (this.s.t / 60) % 24, last = RUN_NIGHT.hour + (hour0 + 24 - RUN_NIGHT.hour) * f.dawn;
    // The run's own hour, after the night the van came through.
    const light = { night: RUN_NIGHT.k + (nightK(this.s.t) - RUN_NIGHT.k) * f.dawn, hour: last % 24 };
    const crew = this.crewSeats().map((w, k) => ({ ...f.seats[k], name: w.name, col: w.c, act: f.seats[k].act ?? (say?.who === k && !f.seats[k].moving ? 'chat' : null), run: false }));
    return { ox: O.ox, oz: O.oz, frame: { ...f, news: f.drone ? sc.news : null }, side: O.place.side, crew, van: f.van ?? undefined, drone: f.drone ?? undefined, dark: f.dark, clear: O.clear, clearBig: 1, thin: O.thin, light, say: say && typeof say.who === 'number' ? { seat: crew[say.who] ? say.who : 0, text: say.text, op: say.op } : undefined };
  }
  /** Who stands in the server room (decision 154): you and the other hackers, in their hoodies, and this run's lines. */
  crewScene() {
    const s = this.s, you = { name: this.meta.you.alias || t('You'), c: HOODS[this.meta.you.hood]?.c ?? '#d42bb8' };
    const crew = (s.rivals ?? []).map((x) => ({ name: x.name, c: rivalColour(x), crew: !!x.crew }));
    const m = this.meta;
    return { you, crew, ...runScene(this.runSeed, { runs: m.runs, last: m.last, copies: m.crew.length, old: crew.some((x) => x.crew), nemesis: m.nemesis?.name }) };
  }
  /** Onto the street (decision 154): the four of you stand where the run starts (decision 351: nobody walks out of a door
   *  first), one of them counts you in, the count runs down, and on GO everyone scatters. The clock holds till then.
   *  `placed` (a plain Custom Mode run): at the normal zoom, and the count starts at once. */
  breakoutStreet(placed = false, played = false) {
    if (this.screen !== 'breakout') return;
    const now = this.clk.now();
    this.screen = 'none';
    // Played through, the picture is already this street: it just goes on. A flash only covers a jump (skipped, or from the intro).
    if (!placed && !played) { this.flash = this.uid++; sfx.whoosh(1.6); sfx.boom(0.5); }
    this.started = true; this.speed = 0;
    this.flags.deploying = !placed;
    this.cine = null; this.cineVal = placed ? 1 : BREAKOUT.zoom;
    const crew = (this.s.rivals ?? []).filter((x) => x.body?.hold).map((x) => x.id);
    resetAnims();
    this.breakout = { t0: placed ? now - BREAKOUT.count : now, said: placed ? 1 : 0, crew };
    if (this.asleep) this.holdAway();
    this.emit();
  }
  /** The street part of the opening, as it plays (decision 154). */
  breakout: { t0: number; said: number; crew: number[] } | null = null;
  /** When GO was called (wall clock), for the countdown's last flash. */
  goAt = 0;
  /** No tips before this (wall clock): the crew scatters undisturbed after a played-through opening. */
  private tipsAfter = 0;
  private runBreakout(now: number) {
    const b = this.breakout;
    if (!b || this.controlsOpen) return;
    const e = now - b.t0;
    const lines = this.crewScene().lines;
    if (b.said === 0 && e >= BREAKOUT.cams && b.crew.length) { b.said = 1; this.cues.say({ kind: 'rival', id: b.crew[b.crew.length - 1] }, lines[2], now); }
    const n = Math.floor((e - BREAKOUT.count) / BREAKOUT.beat);
    if (n >= 0 && n < 3 && b.said < 2 + n) { b.said = 2 + n; sfx.tick(1.2 + n * 0.2); sfx.buzz(20); }
    if (e >= BREAKOUT.count + 3 * BREAKOUT.beat) this.breakoutGo();
  }
  /** Skip the opening: straight to GO, everyone in place. */
  breakoutSkip() {
    if (this.screen === 'breakout') this.breakoutStreet();
    const b = this.breakout;
    if (!b || this.controlsOpen) return;
    this.breakoutGo(true);
  }
  /** GO: the clock starts, the crew scatters (their first tick lets them go), and you have control. */
  private breakoutGo(skipped = false) {
    const b = this.breakout;
    if (!b) return;
    // A new player's first run holds here for the controls (decision 203): nothing has moved yet, and GO comes on Continue.
    if (this.meta.runs === 0 && !this.plain && !this.tipsSeen.has(CONTROLS_SEEN)) {
      this.controlsOpen = true; this.controlsSkipped = skipped;
      sfx.sfx('open'); this.emit();
      return;
    }
    this.breakout = null;
    this.goAt = this.clk.now();
    this.tipsAfter = skipped ? 0 : this.goAt + BREAKOUT.tips;
    sfx.boom(0.9); sfx.whoosh(2); sfx.buzz([30, 40, 80]);
    this.land();
  }
  /** The opening was skipped, not played through, when the controls card came up. */
  private controlsSkipped = false;
  /** The answer to "Do you want tutorial hints?" on the controls card: kept in the settings, then GO. */
  answerTips(yes: boolean) { this.tipsOff = !yes; this.closeControls(); }
  /** The switch in Settings. */
  toggleTips() { this.tipsOff = !this.tipsOff; if (this.tipsOff) this.tip = null; this.emit(); }
  /** Continue on the controls card: remembered with the tips (so "show tips again" and a new player bring it back), then GO. */
  closeControls() {
    if (!this.controlsOpen) return;
    this.controlsOpen = false;
    this.tipsSeen.add(CONTROLS_SEEN); this.saveTips();
    this.breakoutGo(this.controlsSkipped);
  }
  /** The run is on: back to the normal zoom, location card, control. */
  /** `fresh`: a run that starts now, not one you came back to, so the day card has something new to say. */
  land(fresh = true) {
    const now = this.clk.now();
    this.started = true; this.speed = 1;
    this.cine = null; this.relax = { from: this.cineVal, t0: now };
    this.deployAt = 0;
    if (this.plain) { this.emit(); return; }
    this.flags.deploying = true;
    const d = district(this.s);
    this.loccard = { id: this.uid++, small: clock(this.s.t), title: d.name.toUpperCase(), color: d.color, crest: d.icon, sub: t('{0} hunters here · {1}', huntersHere(this.s).length, d.edge) };
    this.later(() => { this.flags.deploying = false; this.emit(); }, BREAKOUT.bars);
    if (fresh && !bare(this.s)) this.dayPending = dayOf(this.s.t);
    this.emit();
  }
  /** Close a run once: nemesis, contacts and the unlock cards (decision 83). */
  settleRun() {
    const s = this.s;
    // The street test has no campaign: nothing is settled, saved or sent to the board (decision 207).
    if (this.spoils || !s.result || bare(s)) return;
    const res = s.result, kind = res.kind;
    if (kind === 'late') return;
    const h = res.by !== undefined ? s.hunters.find((x) => x.id === res.by) : undefined;
    const settled = settle(this.meta, {
      kind, cause: kind === 'caught' ? mainCause(s) : null, start: CITY[this.setup.start].key,
      catcher: h ? { name: h.name, app: h.app, nemesis: !!h.nemesis, rank: h.rank ?? 0 } : null, habits: s.habits,
      nemesisInPlay: !!this.setup.nemesis, ...runTally(s), feats: s.rpg?.stats, mods: this.rules.mods,
      loyal: s.people.flat().filter((n) => n.loyal && !n.contact).map((n) => ({ name: n.name, role: n.role, app: n.app, key: CITY[n.district].key, since: this.meta.runs + 1, help: addHelp(undefined, n.favours) })),
      met: s.people.flat().filter((n) => n.contact).map((n) => ({ name: n.name, key: CITY[n.district].key, favours: n.favours })),
    }, this.runSeed);
    this.saveMeta();
    this.spoils = { settled, cards: [...settled.got, ...(this.meta.offer?.cards ?? [])], got: [...settled.got], result: res.kind };
    // Custom Mode has no leaderboard: no two of its runs are alike.
    if (this.custom) { this.standing = null; return; }
    const sum = runSummary(s), tally = runTally(s);
    this.standing = this.board.record({ name: this.meta.you.alias || 'Runner', score: sum.score, level: sum.level, days: tally.days, shards: tally.shards, won: res.kind === 'win', close: sum.close, grade: sum.best, seed: this.runSeed }, () => { this.emit(); this.loadBoard(); }, runDays(s) > SURVIVE_DAYS ? FOUR_DAYS_V : shardsNeeded(s) > CLUES ? THREE_SHARDS_V : BOARD_V);
  }
  /** The board sheet: the shared boards as they load (rows stay null when offline or the backend did not answer). */
  openBoard(kind: BoardKind = 'day') {
    sfx.sfx('open');
    this.reportAsk = null; this.boardOpen = { kind, rows: null, loading: true }; this.emit();
    this.loadBoard();
  }
  /** Fetch the open board's rows, again once a run has been posted: opened from the case file, the sheet can be faster than the post. */
  private loadBoard() {
    if (!this.boardOpen) return;
    const ask = ++this.boardAsk, { kind } = this.boardOpen;
    void this.board.top(kind).then((rows) => { if (ask !== this.boardAsk || !this.boardOpen) return; this.boardOpen = { ...this.boardOpen, rows: rows ?? this.boardOpen.rows, loading: false }; this.emit(); });
  }
  /** The row whose name is about to be reported: the flag asks once more before it does it. */
  reportAsk: number | null = null;
  /** The flag beside a name: the first press asks, the second reports. The name is gone at once. */
  reportName(id: number) {
    if (!this.boardOpen?.rows) return;
    sfx.tick(0.8);
    if (this.reportAsk !== id) { this.reportAsk = id; this.emit(); return; }
    this.reportAsk = null;
    void this.board.report(id);
    this.boardOpen = { ...this.boardOpen, rows: this.board.seen(this.boardOpen.rows) };
    this.emit();
  }
  closeBoard() { this.reportAsk = null; if (!this.boardOpen) return; this.boardOpen = null; sfx.sfx('close'); this.emit(); }
  debrief(): Debrief | null { return this.s.result ? debriefData(this.s) : null; }
  /** Did this run change anything the unlocks screen shows? */
  private anyNews() { if (this.silent) return false; const x = this.spoils?.settled; return !!this.meta.offer || !!x && !!(x.got.length || x.slot || x.nemesis || x.corpSkill || x.speedKit || x.contacts.length); }
  /** What the run changed; nothing did: straight on. */
  toSpoils() {
    if (!this.anyNews()) { this.nextRun(); return; }
    this.screen = 'spoils';
    if (this.spoils?.got.length) this.later(() => { sfx.chime(); sfx.buzz(60); }, 350);
    const nk = this.spoils?.settled.nemesis?.kind;
    if (nk === 'beaten') sfx.triumph(); else if (nk) this.later(() => { sfx.glitch(); sfx.boom(0.8); sfx.buzz([40, 40, 80]); }, 250);
    (this.spoils?.cards ?? []).forEach((_, i) => this.later(() => sfx.tick(0.7), 350 + i * 80));
    this.emit();
  }
  claimCard(i: number) {
    const cards = this.spoils ? this.spoils.cards : this.meta.offer?.cards ?? [];
    const card = cards[i];
    if (!this.meta.offer || !this.meta.offer.cards.includes(card)) return;
    claim(this.meta, card); this.saveMeta();
    sfx.chime(); sfx.boom(0.4); sfx.buzz(60);
    if (!this.spoils) this.spoils = { settled: { nemesis: null, contacts: [], got: [], best: {} }, cards, got: [], result: 'caught' };
    this.spoils.got.push(card);
    this.emit();
  }
  private newSeed() { return Math.floor(this.clk.seed ? this.clk.seed() : Date.now() + Math.random() * 1e6) % 1e9; }
  /** Where the case file's button leads: the ending if this escape broke the story, what changed if anything did, else the next run. */
  resultStep(): 'finale' | 'next' | 'again' { return finalePending(this.meta) ? 'finale' : this.anyNews() ? 'next' : 'again'; }
  /** A beat first: a press still meant for the street (E, Enter, Ⓐ, Ⓑ, a tap) never throws the case file away unread. */
  resultReady() { return this.clk.now() > this.endAt + RESULT_GUARD_MS; }
  afterResult() { if (!this.resultReady()) return; if (finalePending(this.meta)) this.toFinale(); else this.toSpoils(); }
  /** The ending (decision 151): the story breaks. Shown until you start New Game+, even across a restart. */
  toFinale() {
    const m = this.meta;
    const beaten = this.spoils?.settled.nemesis?.kind === 'beaten' ? this.spoils.settled.nemesis.rec : null;
    this.finale = { crew: [...m.crew], nemesis: m.nemesis ?? beaten, runs: m.runs, wins: m.wins, districts: m.unlocked.length, contacts: m.contacts.length, ng: m.ng + 1, stage: 'end' };
    this.screen = 'finale';
    sfx.stopDrone(); sfx.rain(0, 0); sfx.triumph(); sfx.buzz([30, 60, 30, 60, 120]);
    this.emit();
  }
  /** The ending's ▶ (decision 182): the credits start to roll, and the corp breaks into them. Only from here is New
   *  Game+ named on screen. */
  finaleTwist() {
    if (this.screen !== 'finale' || !this.finale || this.finale.stage === 'twist') return;
    this.finale = { ...this.finale, stage: 'twist' };
    sfx.tick(0.6);
    this.later(() => { if (this.screen === 'finale') { sfx.glitch(); sfx.boom(0.5); sfx.buzz([20, 40, 20]); } }, TWIST_MS);
    this.emit();
  }
  startNewGamePlus() {
    if (!finalePending(this.meta)) return;
    newGamePlus(this.meta); this.saveMeta();
    sfx.boom(0.8); sfx.glitch();
    if (this.spoils) this.toSpoils(); else this.nextRun();
  }

  // ---------- save slots (decision 151) ----------
  slotList(): SlotInfo[] { return this.profile.slotList(); }
  /** Slots open from the title only: never with a run or its debrief in progress. */
  openSlots() { if (this.screen !== 'title') return; this.giveUpAsk = false; this.screen = 'slots'; sfx.tick(0.8); this.emit(); }
  closeSlots() { if (this.screen !== 'slots') return; this.erasing = null; this.screen = 'title'; this.emit(); }
  /** The save that asks "hold to erase" right now, null when none does. */
  erasing: number | null = null;
  askErase(i: number | null) { this.erasing = i; this.emit(); }
  toTitle() { if (this.screen !== 'brief' && this.screen !== 'deploy') return; this.aliasDraft = null; this.deployTimer = 0; this.lineup = null; this.screen = 'title'; sfx.startDrone(); this.emit(); }
  useSlot(i: number) {
    if (i < 0 || i >= SAVE_SLOTS) return;
    const sw = this.profile.useSlot(i);
    if (sw) { this.freshSlot(sw.newPlayer); sfx.chime(); }
    this.erasing = null;
    if (this.screen === 'slots') this.screen = 'title';
    this.emit();
  }
  /** Wipe a save for good (the picker asks for a long hold first). The slot in use starts over as a new player. */
  eraseSlot(i: number) {
    if (i < 0 || i >= SAVE_SLOTS) return;
    this.erasing = null;
    if (this.profile.eraseSlot(i)) this.freshSlot(true);
    sfx.boom(0.6); sfx.buzz([40, 30, 80]);
    this.emit();
  }
  /** A slot was switched or wiped: a new city behind the title, and for a new player the comic and the tips again. */
  private freshSlot(newPlayer: boolean) {
    this.spoils = null; this.finale = null; this.started = false;
    this.checkRun();
    this.runSeed = this.newSeed();
    this.setup = planRun(this.meta, this.runSeed);
    this.loadRun(this.runSeed, this.setup);
    setRunnerHood(HOODS[this.meta.you.hood]?.c);
  }
  /** "Run again" on the last end screen: past the title, into the next briefing. A pick still open comes first. */
  runAgain() {
    if (this.screen === 'result' ? !this.resultReady() || this.resultStep() !== 'again' : this.screen !== 'spoils' || !!this.meta.offer) return;
    this.freshRun();
    sfx.boom(1); sfx.buzz(40);
    this.toBrief(); this.emit();
  }
  /** "Back to menu" on the end screens. A pick still open is kept in the save: ▶ on the title leads to it. */
  toMenu() { if (this.screen === 'spoils' || (this.screen === 'result' && this.resultReady())) this.nextRun(); }
  /** The next run, planned and loaded: its city stands behind the title and the briefing. */
  private freshRun() {
    this.spoils = null; this.started = false;
    this.runSeed = this.newSeed();
    this.setup = planRun(this.meta, this.runSeed);
    this.loadRun(this.runSeed, this.setup);
    sfx.startDrone();
  }
  nextRun() {
    this.freshRun();
    // Back to the title (decision 152): ▶ there goes on to the briefing (or the ending, or a pick still open).
    this.screen = 'title';
    this.emit();
  }

  // ---------- first-time tips ----------
  /** You already know this one: you used it, so its tip would only interrupt. */
  private knowTip(key: string | undefined) {
    if (bare(this.s) || !key || this.tipsSeen.has(key) || !TIPS[key]) return;
    this.tipsSeen.add(key); this.saveTips();
  }
  private knowAction(a: Action | null | undefined) {
    if (!a) return;
    if (a.kind === 'npc') this.knowTip('npc');
    else if (a.kind === 'spot') this.knowTip(SPOT_TIP[a.spot]);
  }
  /** The tip memory the picker reads: seen, used this run, and when the last tip closed. */
  private tipMemory(): TipMemory { return { seen: this.tipsSeen, used: this.usedThisRun, lastAt: this.lastTipAt }; }
  private findTip(now: number) { return findTip(this.s, this.view, this.tipMemory(), now); }
  private urgentTip(_now: number) { return urgentTip(this.s, this.view, this.tipMemory()); }
  private noteUsed() { noteUsed(this.s, this.usedThisRun); }
  private talkEndAt = -1e9;
  private checkTips(now: number) {
    const s = this.s, r = s.runner;
    // No card over the drone's few seconds, and none at all without the story.
    if (s.scout || this.plain) return;
    if (s.street) { if (this.checkStreetTips(now) || bare(s)) return; }
    if (this.started && !s.result) this.noteUsed();
    // Whatever you are doing or about to do counts as known.
    this.knowAction(r.current?.action); r.queue.forEach((a) => this.knowAction(a));
    if (s.jokers.length && this.jOpen) this.knowTip('joker');
    // An open menu is a busy state: no tip comes up behind it.
    if (this.paused()) return;
    // Let the crew scatter first (decision 154): no tip freezes the street while they run.
    // The day's goal goes first: no tip over the day card, nor while it waits only for the street to settle.
    if (this.breakout || now < this.tipsAfter || this.dayCard || (this.dayPending !== null && !this.busy.current())) return;
    const chased = huntersHere(s).some((h) => h.mode === 'chase');
    // Your first hunter: shown at once, even over the calm wait and the cooldowns, but never mid-chase.
    if (!chased && this.started && !s.result && !s.travel && !this.tipsOff && !this.overview && (!this.tip || !URGENT.has(this.tip.key))) {
      const fh = this.urgentTip(now);
      if (fh) { this.tip = fh; this.nextTipCheck = now + 300; sfx.sfx('open'); return; }
    }
    // Never in a chase, and not until things have been calm for a few seconds after one.
    if (chased || (this.alert && now < this.alert.until)) { this.calmSince = now; return; }
    if (now - this.calmSince < TIP_CALM_MS) return;
    // No tips while you chat, nor for 3 s after.
    if (s.talk) { this.talkEndAt = now; return; }
    if (now - this.talkEndAt < 3000) return;
    if (!this.started || s.result || s.travel || this.tipsOff || this.tip || this.overview || now < this.nextTipCheck) return;
    this.nextTipCheck = now + 300;
    this.tip = this.findTip(now);
    if (this.tip) sfx.sfx('open');
  }
  /** The street test's three tips, each at its first time, and no others (they teach the normal game's rules). */
  private checkStreetTips(now: number): boolean {
    if (!this.started || this.s.result || this.tip || this.screen !== 'none' || this.paused() || now < this.nextTipCheck || this.breakout || this.dayCard || (this.tipsOff && !bare(this.s))) return false;
    this.tip = streetTip(this.s, this.profile.streetTipsSeen, () => { const x = this.actTargets().find((q) => q.kind === 'spot' && q.spot === 'part'); return x?.kind === 'spot' ? x : undefined; });
    if (!this.tip) return false;
    // Time stops at once: a check only lasts 3 seconds.
    this.timeScale = 0; this.tipHeld = !!this.held;
    sfx.sfx('open');
    return true;
  }
  dismissTip(all = false) {
    if (!this.tip) return;
    if (this.s.street && (bare(this.s) || this.tip.key in STREET_TIPS)) {
      for (const k of all ? Object.keys(STREET_TIPS) : [this.tip.key]) this.profile.seeStreetTip(k);
      if (all && !bare(this.s)) this.tipsOff = true;
      this.tip = null; this.tipHeld = false;
      this.emit();
      return;
    }
    this.tipsSeen.add(this.tip.key);
    if (this.tip.key === 'pingSleep') this.tipsSeen.add('ping'); // it explained the ping too
    if (all) this.tipsOff = true;
    this.saveTips();
    this.tip = null;
    this.lastTipAt = this.clk.now();
    this.nextTipCheck = this.lastTipAt + 1200;
    this.emit();
  }
  /** No tips and no controls card, now or later (the e2e scripts start their runs with this). */
  skipTips() { this.tipsOff = true; this.tip = null; this.tipsSeen.add(CONTROLS_SEEN); this.saveTips(); this.closeControls(); }

  /** What the reward strip under the needs shows. */
  rewardInfo() {
    const s = this.s, rp = s.rpg;
    if (!rp) return null;
    const need = levelNeed(rp.level);
    return { level: rp.level, k: Math.min(1, rp.xp / need), cover: coverMult(s), picks: rp.picks, breath: s.runner.breath === undefined ? 1 : s.runner.breath / breathMax(s), sprint: sprinting(s), winded: !!s.runner.winded };
  }
  /** The OS reduced-motion setting, pushed in by the UI: no intro dolly, a catch lock that just appears. */
  reducedMotion = false;
  /** The catch sequence (decision 163): when it began (0: no catch), and the phases it has been through, in order. */
  catchAt = 0;
  catchSeen: CatchPhase[] = [];
  /** When the ending's film began (endfilm.ts). */
  private filmAt = 0;
  /** The phase the catch is in now, or null when there is none. */
  catchNow(now: number): CatchPhase | null { return this.catchAt ? catchPhase(now - this.catchAt) : null; }
  private catchTick(now: number) {
    if (this.view.film) this.view.film.ms = now - this.filmAt;
    if (!this.catchAt) { this.view.caught = 0; return; }
    const ph = catchPhase(now - this.catchAt);
    if (this.catchSeen[this.catchSeen.length - 1] !== ph) this.catchSeen.push(ph);
    this.flags.catchPhase = ph;
    this.view.caught = catchGrade(now - this.catchAt);
  }
  /** The red target lock closing on the runner, in screen pixels, for the UI overlay (Effects.tsx): null outside the lock phase onward. */
  catchLockBox(reducedMotion = false, now = this.drawNow) {
    if (!this.catchAt) return null;
    const f = this.view.film, m = f ? filmMe(f) : { ...runnerLevel(this.s) }, c = tileToCell(m.pos), p = toScreen(this.view, c.x, c.y);
    return lockBox(now - this.catchAt, { x: p.x, y: p.y - m.h * this.view.tw * 0.2 }, this.view.tw, this.view.w, this.view.h, reducedMotion);
  }
  /** The frame clock the world and its people animate on: it stops at the moment of the catch for the freeze frame, and while
   *  the game is paused, so a redraw then never makes people twitch. */
  worldClock(now: number, dtMs: number) {
    const frozen = this.catchAt > 0 && now - this.catchAt < CATCH.freeze;
    return frozen ? { now: this.catchAt, dt: 0 } : { now: this.stillAt ?? now, dt: dtMs };
  }
  /** How a run ends (decision 88). */
  private ending(now: number) {
    const s = this.s, res = s.result!;
    // Saved before the film plays: closing the game during it never loses the run.
    this.settleRun();
    sfx.music('off'); sfx.rain(0, 0);
    // Only the city and its people stay on screen: the alarm, what was being said and the cards go (the world's own markers: View.over).
    this.radio = null; this.alert = null; this.cues.clearForEnding();
    this.flags.chased = false; this.flags.starving = false;
    this.flags.ending = true; this.flags.endKind = res.kind;
    this.view.film = endFilm(s, runnerLevel(s)); this.filmAt = now;
    if (res.kind === 'caught') {
      // The freeze frame holds still, then the slow push-in starts (the run still ends when it always did).
      this.cine = { from: this.cineVal, to: CINE.end, t0: now + CATCH.freeze };
      const h = res.by !== undefined ? s.hunters.find((x) => x.id === res.by) : undefined;
      // No everyday chatter over the arrest (playtest feedback): only the hunter's radio call, in corp colours, gone when the headline lands.
      if (h) this.bubbles = [{ who: { kind: 'hunter', id: h.id }, say: catchLine(h, /dumpster/.test(res.text) ? 'dumpster' : 'grab'), until: now + CATCH.freeze + CATCH.grade + CATCH.lock, tone: 'catch', at: now }];
      this.cues.beatCard('caughtby', h?.nemesis ? t('☠ Your nemesis') : t('Corp hunter'), endWord('caught'), h ? t('by {0}', h.name) : '', h ? { app: h.app, nemesis: !!h.nemesis, name: h.name } : undefined);
      this.catchAt = now;
      sfx.sting(); this.later(() => sfx.buzz([80, 50, 200]), 450); this.later(() => sfx.slam(), CATCH.freeze + CATCH.grade + CATCH.lock);
    } else if (res.kind === 'win') {
      // You run through the backdoor and it shuts: the camera keeps the zoom the run had, and the word waits for the door.
      this.cine = null;
      this.flags.cinebars = true;
      const tally = runTally(s);
      this.cues.beatCard('win', bare(s) ? t('Hidden in plain sight') : `${t('{0} days', `${tally.days}/${runDays(s)}`)} · ${shardsText(`${tally.shards}/${shardsNeeded(s)}`)}`, endWord('win'), '');
      const over = this.view.film, still = (f: () => void) => () => { if (this.view.film === over && this.s.result?.kind === 'win') f(); };
      const land = still(() => { this.flags.word = true; sfx.fanfare(); sfx.buzz([30, 60, 30, 60, 120, 60, 200]); this.emit(); });
      if (over) { sfx.sfx('door'); this.later(still(() => sfx.whoosh(1.2)), FILM.act); this.later(still(() => sfx.sfx('door')), FILM.through); this.later(land, FILM.word); } else land();
      // Then the score itself turns major and carries you through the debrief.
      this.later(() => { if (this.s.result?.kind === 'win') sfx.music('victory'); }, 4200);
    } else if (res.kind === 'late') {
      this.cine = { from: this.cineVal, to: 0.5, t0: now };
      this.cues.beatCard('late', t('The day is over'), endWord('late'), '');
      sfx.flatline(); sfx.buzz([100, 400, 100]);
    } else {
      this.cues.beatCard('collapse', t('Your body gave out'), endWord('collapsed'), '');
      sfx.flatline(); sfx.buzz([100, 800, 100, 1200, 100]);
    }
    // Reduced motion: a cut to the final framing instead of a push-in or a pull-back (`camCut` does the rest of the camera).
    if (this.reducedMotion && this.cine) { this.cineVal = this.cine.to; this.cine = null; }
  }

  // ---------- loop ----------
  /**
   * Frame pacing (playtest feedback, replaces decision 74's 30 fps play): never below 60 fps, and up to 120
   * on ProMotion screens whenever anything moves. Only a still screen (paused, an overlay over a paused game,
   * the end card) drops to 60: that is how often it looks for input, the city itself is drawn less (`worldDue`).
   * With another window in front there is no input to look for either.
   */
  targetFps(now: number) {
    const s = this.s;
    if (this.asleep && this.stillAt !== null && this.stillSig && now >= this.settleUntil) return ASLEEP_FPS;
    if (this.cine || this.overview || this.departFx || this.arriveFx || (s.result && now < this.endAt)) return 120;
    if (!this.started || s.result) return 60;
    const still = !this.tip && this.onHold();
    return still ? 60 : 120;
  }
  /** Screens whose own full-size backdrop hides the city (Covers.tsx CoverScroll and Lineup, DollScene.tsx). */
  private static readonly COVERED: readonly Screen[] = ['slots', 'brief', 'deploy', 'result', 'finale', 'spoils'];
  /** The districts being made, and what the player waits for (worldLoad.ts). */
  readonly world = new WorldLoad();
  private worldAt = -Infinity; private worldOf: Screen | null = null;
  /** The city's clock while the picture stands still (a menu, ❚❚, another window in front); null while it moves. */
  private stillAt: number | null = null;
  private stillSig = ''; private settleUntil = 0;
  /** How long the title's slow camera has stood still in all, so it goes on from where it stopped. */
  private swayLag = 0;
  private sway(now: number) { return (this.stillAt ?? now) - this.swayLag; }
  /** Does the picture stand still? Not while a shot plays by itself: a run's end, the zoom-out, the first seconds after GO. */
  private resting(now: number): boolean {
    if (this.overview || this.cine || (this.s.result && this.screen === 'none' && now < this.endAt)) return false;
    return this.paused() || this.asleep || (this.speed === 0 && this.started && !this.breakout && !this.tip && !this.s.result);
  }
  private rest(now: number) {
    if (this.resting(now)) { if (this.stillAt === null) { this.stillAt = now; this.stillSig = ''; } }
    else if (this.stillAt !== null) { this.swayLag += now - this.stillAt; this.stillAt = null; }
  }
  /** All that can still change in a picture that stands still: the camera, the window, what the mouse is on, the settings. */
  private stillNow(now: number): string {
    const v = this.view, at = (n: number) => Math.round(n * 100);
    return `${at(v.cam.x)},${at(v.cam.y)},${Math.round(v.tw * 10)},${Math.round(v.cy)},${v.w}x${v.h}|${v.top},${v.bottom}|${this.hoverSig}|${this.settings.ui}${this.settings.lang}|${this.s.t}|${this.waypoints.length}|${this.alert && now < this.alert.until ? now : ''}|${this.uiSig}`;
  }
  /** Should the host draw the city on this frame? Behind a cover nobody sees it: a few times a second is enough to have the next
   *  district built and the picture fresh when the cover goes. The frame a screen changes always draws. */
  worldDue(now: number): boolean {
    // Not made yet: the last picture stays until the new one can be drawn whole.
    if (this.world.wait && this.world.wait.k < 1) return false;
    // A picture that stands still is drawn until it has settled, then only when something in it changes, and once a second
    // for what arrives late (a figure still loading). With another window in front not even that.
    if (this.stillAt !== null) {
      const sig = this.stillNow(now);
      if (sig !== this.stillSig) { this.stillSig = sig; this.settleUntil = now + SETTLE_MS; }
      if (now >= this.settleUntil && (this.asleep || now - this.worldAt < STILL_EVERY_MS)) return false;
    }
    // On the metro the ride's own picture moves (Carriage.tsx); the dimmed city behind the sheet can wait.
    const every = Game.COVERED.includes(this.screen) ? 200 : this.s.travel?.loop && !this.arriveFx && !this.departFx ? 100 : 0;
    if (this.screen === this.worldOf && now - this.worldAt < every) return false;
    this.worldAt = now; this.worldOf = this.screen;
    return true;
  }
  /** Advances the game. Returns false when this display frame should be skipped (frame pacing). */
  frame(now: number): boolean {
    this.frameNow = now;
    // Skip only frames that come early for the target (a 120 Hz display at 60 fps shows every other one).
    if (now - this.last < 1000 / this.targetFps(now) - 2) return false;
    // The map closed, or a mouse or finger took over: its cursor goes too.
    if (this.mapAim && (!this.mapOpen || !this.padUsed)) this.endAim();
    this.pollPad(now);
    if (this.world.tick(now, this.s, !isReady() ? 'boot' : Game.COVERED.includes(this.screen) ? 'cover' : this.s.travel && !this.departFx ? 'trip' : this.screen === 'title' ? 'title' : 'play')) this.emit();
    if (!isReady() && this.world.wait) setProgress(0.25 + 0.7 * this.world.wait.k);
    this.rest(now);
    this.busy.track(now);
    // A push only lasts while it may (a cover, a trip or the end took over): never walk on by itself.
    if (this.steering && !this.canSteer()) this.letGo();
    else if (this.held && !this.steering && this.canSteer() && !(this.tip && this.tipHeld)) this.steer(this.held.x, this.held.y, this.held.raw);
    this.peekHold();
    const gap = now - this.last, dtMs = Math.min(100, gap);
    this.last = now;
    // Paused mid-shot (setting off, arriving): the shot waits where it is.
    if (this.onHold()) { if (this.departFx) this.departFx.t0 += gap; if (this.arriveFx) this.arriveFx.t0 += gap; }
    // Behind an open menu everything timed waits too: the opening and its countdown, the day card, what people say.
    if (this.paused()) {
      if (this.breakout) this.breakout.t0 += gap;
      this.opening.t0 += gap; this.introT0 += gap;
      if (this.alert && now - gap < this.alert.until) this.alert.until += gap;
      this.cues.hold(gap);
    // The first look at a street takes a phone a moment to draw: that never eats into the 3, 2, 1.
    } else if (this.breakout) this.breakout.t0 += gap - dtMs;
    const s = this.s;
    if (s.spotted && s.spotted !== this.alertFor) {
      this.alertFor = s.spotted;
      const first = !this.spottedThisRun;
      this.spottedThisRun = true;
      this.moment();
      const stop = first && !this.plain;
      if (stop) this.spotFreezeUntil = now + SPOT_FREEZE_MS;
      this.alert = { hunter: s.spotted.hunter, until: now + (stop ? SPOT_FREEZE_MS : 1000), seen: s.spotted, ms: stop ? SPOT_FREEZE_MS : 1000 };
      this.cues.spotted();
    }
    if (this.started) this.cues.director(now);
    // Busy states take turns: the next waiting screen (level-up, joker draft, ...) opens once nothing is busy.
    // Right after the director, so the headline of the same moment (the lockdown and its pick) is up first.
    this.busy.pump(now, this.stageFree());
    // Steering always has a step ahead of it, so only breath ended a double click's run there; the overclocked heart has no end to it.
    if (this.sprintTap && !s.runner.queue.length && (!s.runner.path.length || (s.runner.drive && implant(s, 'overclock')))) this.sprintTap = false;
    if (this.sprintGo && (!s.runner.queue.length || s.runner.current)) this.sprintGo = false;
    const run = this.sprintKey || this.sprintThumb || this.sprintTap || this.sprintGo;
    // An order just given has no path yet, and a slow frame counts as little as it does for the city.
    if (run && (s.runner.path.length || s.runner.drive || (s.runner.queue.length && !s.runner.current))) this.ranLeft = RUN_GRACE_MS;
    else if (this.shownSpeed()) this.ranLeft = Math.max(0, this.ranLeft - dtMs);
    if (this.started && !s.result) setSprint(s, run);
    this.timeScale += ((this.tip ? 0 : now < this.cues.slowUntil ? 0.35 : 1) - this.timeScale) * Math.min(1, dtMs / 120);
    if (this.timeScale < 0.01 || now < this.spotFreezeUntil || now < this.cues.hitStopUntil) this.timeScale = 0;
    if (s.result && !this.endAt) {
      if (!bare(s)) this.profile.dropRun();
      this.mapOpen = this.logOpen = false; this.jOpen = false; this.lvl = null; this.trade = null;
      this.endAt = now + (s.result.kind === 'collapsed' ? 4800 : CINE.ms + 900);
      this.ending(now);
    }
    this.catchTick(now);
    // The couch, safehouse or car pull-back is only a look: it flies back in and you both set off, no tap needed.
    if (this.overview?.kind === 'bed' && this.overview.phase === 'out' && now - this.overview.t0 >= OVERVIEW_MS + BED_LOOK_MS) this.endOverview(false);
    if (this.overview && this.overview.phase === 'in' && now - this.overview.t0 >= OVERVIEW_MS) { this.overview = null; this.emit(); }
    // A couch or safehouse just offered: pause, pull back and show where it is (playtest feedback).
    if (s.escort && s.escort !== this.escortShown) {
      // Picking up a walk from your GPS (decision 138) is no news: no second pull-back.
      const prev = this.escortShown as typeof s.escort, again = !!prev && prev.at.x === s.escort.at.x && prev.at.y === s.escort.at.y;
      this.escortShown = s.escort;
      if (!again && !this.plain && !this.overview && this.started && !s.result && !s.travel) { this.overview = { phase: 'out', t0: now, kind: 'bed' }; sfx.whoosh(1.2); this.emit(); }
    }
    // A friend's bag: the same look, at the park it is in. In a plain run too, for nothing else says which park. The tapes: at the
    // hunters' HQ, or on the city map if that is in another district.
    if (s.errand?.phase === 'find' && s.errand !== this.errandShown) { this.errandShown = s.errand; this.errandLook = now + BUBBLE.show; }
    if (s.heist?.phase === 'go' && s.heist !== this.heistShown) { this.heistShown = s.heist; this.errandLook = now + BUBBLE.show; }
    // Their last line first, then the look.
    if (this.errandLook && now >= this.errandLook) {
      this.errandLook = 0;
      if (this.started && !s.result && !s.errand && s.heist && s.corp!.d !== s.d) { if (!s.travel) this.showHq(); }
      else if ((s.errand || s.heist) && !this.overview && this.started && !s.result) { this.overview = { phase: 'out', t0: now, kind: 'bed' }; sfx.whoosh(1.2); this.emit(); }
    }
    // Setting off for another district: hold the clock while the camera pulls back and drifts that way.
    if (s.travel && s.travel !== this.departSeen) {
      this.departSeen = s.travel;
      if (this.started && !s.result) {
        const { dir, screenDir } = tripDir(s.travel.from, s.travel.to);
        const icon = ({ walk: '🚶', lift: '🚗', subway: '🚇', van: '🚚' } as const)[s.travel.mode];
        // Start from exactly what's on screen now, so the pull-back never jumps (playtest feedback).
        this.departFx = { t0: now, cam: { ...this.view.cam }, cy: this.view.cy, tw: this.view.tw, dir, screenDir, label: `${icon} ${CITY[s.travel.to].icon} ${CITY[s.travel.to].name}`, under: !!s.travel.loop };
        this.mapOpen = false; this.logOpen = false;
        if (!s.travel.loop) sfx.whoosh(1.8);
        this.emit();
      }
    }
    if (this.departFx && now - this.departFx.t0 >= (this.departFx.under ? UNDER_MS : DEPART_MS)) { this.departFx = null; this.emit(); }
    if (this.arriveFx && now - this.arriveFx.t0 >= (this.arriveFx.under ? UP_MS : ARRIVE_MS)) { this.arriveFx = null; this.emit(); }
    const riding = s.travel;
    this.runOpening();
    this.runIntro(now);
    this.runBreakout(now);
    if (this.started && !s.result && !this.cine && !this.breakout && !this.overview && !this.departFx && !this.arriveFx) {
      const held = this.onHold();
      // The scout drone's 30 seconds are real ones: normal speed whatever the speed key says.
      const mult = held ? 0 : this.timeMult();
      s.pin = this.gpsPin?.d ?? null;
      let minutes = (held ? 0 : s.travel && !s.travel.loop ? (s.travel.arrive - s.travel.depart) * (dtMs / TRANSIT_MS) : (dtMs / 1000) * (s.travel?.loop ? loopPace(s.travel.loop) : s.onboard?.mode === 'subway' ? (s.onboard.phase === 'in' ? RIDE.board / STAIR_SECS.down : RIDE.alight / STAIR_SECS.up) : MIN_PER_SEC * mult)) * this.timeScale;
      // A trip takes as long as the district at its end does: it slows down on the way instead of standing still at the door.
      const trip = s.travel; if (trip && this.world.next < 1 && (!trip.loop || trip.loop.off || trip.loop.caught)) minutes = Math.min(minutes, Math.max(0, trip.depart + (trip.arrive - trip.depart) * tripShare(this.world.next) - s.t));
      while (minutes > 0 && !s.result) {
        const slice = Math.min(0.25, minutes);
        tick(s, slice);
        this.noteFace();
        minutes -= slice;
      }
      // An upload takes real seconds whatever the speed. It waits while the game stands still.
      if (!held && this.timeScale > 0) this.uploadFrame(dtMs / 1000);
      if (Math.floor(s.t / 60) !== this.savedHour) this.saveRun();
      // Stepped out in the new district: fly back in (the departure shot in reverse), or out of the metro's dark.
      if (riding && !s.travel && !s.result) { this.arriveFx = { t0: now, dir: tripDir(riding.from, riding.to).dir, under: !!riding.loop }; if (!riding.loop) sfx.whoosh(1.2); this.emit(); }
    }
    const me = glide(s.runner);
    if (Math.hypot(me.x - this.stoodAt.x, me.y - this.stoodAt.y) > 1e-3) { this.stoodAt = { ...me }; this.stillSince = now; }
    this.droneFrame();
    this.cues.honk();
    this.camera(now, dtMs);
    this.checkPin();
    this.streetFrame();
    this.cues.streetCues();
    this.cues.nightCues(now);
    this.cues.coverCues(now);
    this.cues.runDayCard(now);
    this.checkTips(now);
    if (this.lvl?.phase === 'burst' && now - this.lvl.at >= this.lvl.ms) this.startSpin(now);
    this.spinFrame(now);
    this.tradeFrame(now);
    if (this.screen === 'none' && s.result && this.endAt && now >= this.endAt) {
      this.screen = 'result';
      // The headline already slammed in the film: the one new sound is the paper's, or the evidence copy's.
      const won = s.result.kind === 'win'; this.later(() => (won ? sfx.chime() : sfx.sfx('paper')), 400);
    }
    this.cues.updateToasts(now);
    this.dt = dtMs;
    // The HUD follows the clock and needs at 15 Hz; anything event-like (a toast, tip, card, overlay) shows the same frame.
    const sig = `${this.screen}|${this.tip?.key}|${this.pops.length ? this.pops[this.pops.length - 1].id : 0}|${this.lane.lines.map((l) => `${l.id}x${l.n}`).join()}|${this.beat?.id}|${this.dayCard?.id}|${this.radio?.id}|${this.fx?.id}|${this.loccard?.id}|${this.alertbar}|${this.flash}|${this.jOpen}|${this.lvl?.id}${this.lvl?.phase}|${this.trade?.id}${this.trade?.phase}|${this.mapOpen}|${this.logOpen}${this.logView}|${this.settingsOpen}|${this.controlsOpen}|${this.markSig}|${Object.values(this.flags).join()}|${s.runner.queue.length}`;
    if (sig !== this.uiSig || now - this.lastEmit >= 66) { this.uiSig = sig; this.lastEmit = now; this.emit(); }
    return true;
  }
  private dt = 16;
  private uiSig = '';
  private lastEmit = -1e9;
  /** The follow camera before the 📡 overview blends in. */
  private base = { cam: { x: 0, y: 0 }, cy: 0, tw: 64 };
  /** Where the title's logo stands (screen points), while the title is up. */
  titleLogo: { x: number; y: number; w: number; h: number } | null = null;
  private carScene = false;
  private camera(now: number, dtMs: number) {
    const view = this.view, s = this.s, b = this.base;
    b.tw = this.tw(now);
    view.top = this.layout.top; view.bottom = this.layout.bottom; view.slot = this.slotBox;
    let want = clearOfCard((view.top + view.bottom) / 2 + b.tw * 0.18, this.dayCard ? this.slotBox?.bottom ?? 0 : 0, b.tw, view.bottom);
    // Asked who you are: the camera makes room for your answers under the two of you, or on a low screen for the question over them.
    // Your friend's flat stands right over your buttons, and what is left goes over it, for what they say.
    if (s.stay?.flat) { const sp = this.huntSpace(); want = sp.bottom - this.huntUnder() - (HUNT_ROOM.tall - HUNT_ROOM.up) * b.tw; }
    else if (!talkNow(s)) this.answersH = null;
    else if (this.answersH) { const q = this.talkBox(); want = Math.min(want, view.bottom - this.answersH - (q.foot - q.y - q.h) - 3 * b.tw / 64); }
    else if (this.answersH === 0) { const q = this.talkBox(); want = Math.max(want, view.bottom - (q.foot - q.y - q.h) - 6 * b.tw / 64); }
    b.cy = b.cy ? b.cy + (want - b.cy) * (this.camCut() ? 1 : Math.min(1, dtMs / 200)) : want;
    // While leaving, the camera stays where you set off: the departure shot pulls back from there, not from where you'll arrive.
    const leaving = s.travel && (this.departFx || this.departSeen !== s.travel);
    const lv = s.travel ? null : runnerLevel(s);
    const target = s.scout ? this.droneView() : tileToCell(s.travel && !leaving ? s.travel.at : lv && lv.pos !== s.runner.pos ? lv.pos : glide(s.runner));
    // Up on the roofs (decision 174) the camera rises with you: a storey is 0.2 tiles up the screen, 0.4 cells back on both axes.
    if (lv?.h && !s.scout) { target.x -= 0.4 * lv.h; target.y -= 0.4 * lv.h; }
    // Indoors the camera settles on the room and its front area, instead of on you: both are furnished (decision 223).
    if (this.view.film) { const f = this.view.film, m = filmMe(f), c = tileToCell(filmFocus(f)); target.x = c.x - 0.4 * m.h; target.y = c.y - 0.4 * m.h; }
    else if (this.room && this.roomNow()) { const q = this.room, mx = (q.x0 + q.x1) / 2, my = (q.y0 + q.y1) / 2;
      // A room wider than the screen (the hunters' HQ on a phone) slides along with you.
      const k = s.stay?.flat ? 0 : Math.min(1, 1.6 * Math.max(0, 1 - (view.w * 0.9) / (((q.x1 - q.x0 + q.y1 - q.y0) / 2) * b.tw)));
      target.x = mx + (target.x - mx) * k; target.y = my + (target.y - my) * k;
    }
    // Your friend, the drone and you (tail.ts): the middle of the three, but never so far that you leave the middle of the screen.
    if (s.tail && !s.travel && !this.view.film && !this.room && !s.scout) {
      const f = tileToCell(glide(s.npcs[s.tail.npc])), q = tileToCell(s.tail.drone), dx = (f.x + q.x - 2 * target.x) / 3 - 0.18, dy = (f.y + q.y - 2 * target.y) / 3 - 0.18, k = Math.min(1, TAIL_LEAD / (Math.hypot(dx, dy) || 1)) * (s.tail.phase === 'come' ? 0.5 : 1);
      target.x += dx * k; target.y += dy * k;
    }
    // Their car after your van (follow.ts): both in the picture, bars over it, until you are out and can run.
    const after = !this.view.film && s.onboard?.mode === 'van' && !s.travel ? carNow(s) : undefined;
    if (after) { const c = tileToCell(after.pos), dx = c.x - target.x, dy = c.y - target.y, k = Math.min(0.5, CHASE_CAR_LEAD / (Math.hypot(dx, dy) || 1)); target.x += dx * k; target.y += dy * k; }
    const scene = !!after && !this.plain;
    if (scene !== this.carScene) { this.carScene = scene; if (!s.result) { this.flags.cinebars = scene; this.emit(); } }
    // From the window seat it frames what you watch: halfway between you and the far pavement, with you still in the picture.
    const out = !this.view.film && s.runner.idle?.verb === 'watch' ? acrossStreet(s) : null;
    if (out) { const c = tileToCell(out), dx = c.x - target.x, dy = c.y - target.y, k = Math.min(0.5, WATCH_LEAD / (Math.hypot(dx, dy) || 1)); target.x += dx * k; target.y += dy * k; }
    const title = this.screen === 'title' && !this.started ? titleFrame(view.w, view.h, b.tw, this.titleLogo) : null;
    if (title) {
      // The title holds your crew still in the open part of the screen; the street only breathes.
      b.cy = title.y; target.x += Math.sin(this.sway(now) / 9000) * 0.5 - title.dx / b.tw; target.y += Math.cos(this.sway(now) / 11000) * 0.4 + title.dx / b.tw;
    } else if (!this.started) {
      target.x += Math.sin(this.sway(now) / 9000) * 4.5; target.y += Math.cos(this.sway(now) / 11000) * 3.5;
    }
    if (!this.started) {
      if (!this.cine) this.cineVal += (0.5 - this.cineVal) * Math.min(1, dtMs / 900);
    }
    const k = this.camCut() ? 1 : Math.min(1, dtMs / 250);
    if (!b.cam.x && !b.cam.y) b.cam = { ...view.cam };
    // Too far to pan: a cut. The scout drone's way back is flown, however far it went.
    const off = Math.hypot(target.x - b.cam.x, target.y - b.cam.y);
    if (off < 1) this.droneHome = false;
    if ((off > 6 || title) && !s.scout && !this.droneHome) b.cam = { ...target };
    b.cam = { x: b.cam.x + (target.x - b.cam.x) * k, y: b.cam.y + (target.y - b.cam.y) * k };
    // A run's opening (decision 159): the camera is scripted, and ends on the street's opening frame.
    if (this.screen === 'breakout') {
      const f = this.openingNow()!, H = this.opening;
      view.cam = { x: H.ox + f.cam.x, y: H.oz + f.cam.z };
      view.tw = baseTw(view.w, view.h) * ZOOMS[this.zoom % ZOOMS.length] * f.cam.zoom * this.roomFit(f.sink);
      view.cy = b.cy; b.cam = { ...view.cam }; b.tw = view.tw;
      return;
    }
    if (this.screen === 'intro') {
      // The intro's shots (decision 162): scripted camera, in cells around where the hideout stands.
      const f = introFrame(this.introIdx, now - this.introT0, this.reducedMotion, this.introHunt), o = this.introStage()!;
      view.cam = { x: o.ox + f.cam.x, y: o.oz + f.cam.z };
      view.tw = baseTw(view.w, view.h) * ZOOMS[this.zoom % ZOOMS.length] * f.cam.zoom * this.roomFit(f.sink);
      view.cy = b.cy; b.cam = { ...view.cam }; b.tw = view.tw;
      return;
    }
    // On the metro's steps: a close-up from above (stairs.ts). Thrown out, you see the street, and who waits in it.
    const cell = s.travel || s.onboard?.thrown || !dollhouse() ? null : stairCell(s.onboard), walk = cell && stairWalk(s, s.onboard!, cell);
    if (walk) {
      const q = stairShot(walk, cell, this.reducedMotion), H = view.bottom - view.top, w0 = baseTw(view.w, view.h) * ZOOMS[this.zoom % ZOOMS.length], fill = Math.min(3.6 * w0, Math.max(1.2 * w0, Math.min(view.w * 0.76, H * 0.6)));
      view.tw = Math.exp(Math.log(b.tw) + (Math.log(fill * q.zoom) - Math.log(b.tw)) * q.k);
      view.cam = { x: b.cam.x + (q.x - b.cam.x) * q.k, y: b.cam.y + (q.y - b.cam.y) * q.k }; view.cy = b.cy + ((view.top + view.bottom) / 2 + H * 0.05 - b.cy) * q.k;
      return;
    }
    const d = this.departFx;
    if (d?.under) { view.tw = d.tw; view.cam = { ...d.cam }; view.cy = d.cy; return; }
    if (d) {
      const k = Math.min(1, (now - d.t0) / DEPART_MS), g = grid(s);
      const z = ease(Math.min(1, k / 0.45)), p = ease(Math.min(1, Math.max(0, (k - 0.3) / 0.7)));
      const span = (g.CW + g.CH) / 2;
      const fitTw = Math.min(d.tw, (view.w * 0.9) / span, ((view.bottom - view.top) * 0.9) / (span / 2 + 0.6)) * 0.85;
      const mid = { x: g.CW / 2, y: g.CH / 2 };
      const lerp = (a: number, c: number, f: number) => a + (c - a) * f;
      view.tw = Math.exp(lerp(Math.log(d.tw), Math.log(fitTw), z));
      // Centre on the district, then keep going out the side you're leaving by.
      const c0 = { x: lerp(d.cam.x, mid.x, z), y: lerp(d.cam.y, mid.y, z) };
      view.cam = { x: c0.x + d.dir.x * span * 0.55 * p, y: c0.y + d.dir.y * span * 0.55 * p };
      view.cy = lerp(d.cy, (view.top + view.bottom) / 2, z);
      return;
    }
    const a = this.arriveFx;
    if (a && !a.under) {
      // The departure shot played backwards: q runs 1 → 0, from pulled back on the side you came in by to on you.
      const q = 1 - Math.min(1, (now - a.t0) / ARRIVE_MS), g = grid(s);
      const z = ease(Math.min(1, q / 0.45)), p = ease(Math.min(1, Math.max(0, (q - 0.3) / 0.7)));
      const span = (g.CW + g.CH) / 2;
      const fitTw = Math.min(b.tw, (view.w * 0.9) / span, ((view.bottom - view.top) * 0.9) / (span / 2 + 0.6)) * 0.85;
      const mid = { x: g.CW / 2, y: g.CH / 2 };
      const lerp = (u: number, c: number, f: number) => u + (c - u) * f;
      view.tw = Math.exp(lerp(Math.log(b.tw), Math.log(fitTw), z));
      const c0 = { x: lerp(b.cam.x, mid.x, z), y: lerp(b.cam.y, mid.y, z) };
      view.cam = { x: c0.x - a.dir.x * span * 0.55 * p, y: c0.y - a.dir.y * span * 0.55 * p };
      view.cy = lerp(b.cy, (view.top + view.bottom) / 2, z);
      return;
    }
    // 📡 overview: the whole district, from one screen edge to the other, between the top of the screen and the card at the bottom.
    const o = this.overview, e = o ? ease(Math.min(1, (now - o.t0) / OVERVIEW_MS)) : 0, f = o ? (o.phase === 'in' ? 1 - e : e) : 0;
    if (f > 0) {
      const g = grid(s), top = 12 + this.insetTop, bottom = view.h - this.overviewCard;
      // A couch or safehouse frames just you and where you'll sleep, with some street around; 📡 frames the district.
      const goal = gpsGoal(s), pts: { x: number; y: number; r: number }[] = [];
      if (o!.kind === 'bed' && goal) {
        // Whoever you're going with stays in the shot, and so do the shard signals here (playtest feedback).
        for (const p of [s.runner.pos, goal.at, ...(goal.npc !== null ? [s.npcs[goal.npc].pos] : [])]) pts.push({ ...tileToCell(p), r: 3 });
        for (const cl of s.clues) if (cl.d === s.d && cl.known) pts.push({ ...tileToCell(cl.hint), r: cl.r / SCALE + 1 });
      }
      const radar = o!.kind === 'radio' && radarFrame(tileToCell(s.runner.pos), huntersHere(s).map((h) => tileToCell(h.pos)), { w: view.w * 0.86, h: (bottom - top) * 0.86 }, b.tw / this.handZ);
      // As wide and as tall as it lies on the screen, where the map stands on its corner: across is x - y, down is x + y.
      if (!pts.length) pts.push({ x: 0, y: 0, r: 0 }, { x: g.CW, y: 0, r: 0 }, { x: 0, y: g.CH, r: 0 }, { x: g.CW, y: g.CH, r: 0 });
      const lo = (f: (p: { x: number; y: number }) => number) => Math.min(...pts.map((p) => f(p) - p.r * Math.SQRT2)), hi = (f: (p: { x: number; y: number }) => number) => Math.max(...pts.map((p) => f(p) + p.r * Math.SQRT2));
      const across = (p: { x: number; y: number }) => p.x - p.y, down = (p: { x: number; y: number }) => p.x + p.y;
      const a0 = lo(across), a1 = hi(across), d0 = lo(down), d1 = hi(down);
      const fitTw = Math.min(b.tw, (view.w * 0.86) / ((a1 - a0) / 2), ((bottom - top) * 0.94) / ((d1 - d0) / 4 + 0.6));
      const fit = { cam: radar ? radar.cam : { x: (d0 + d1 + a0 + a1) / 4, y: (d0 + d1 - a0 - a1) / 4 }, cy: (top + bottom) / 2, tw: radar ? Math.min(b.tw, radar.tw) : fitTw };
      const lerp = (a: number, c: number) => a + (c - a) * f;
      // Zoom on a log scale so the pull-back feels even all the way.
      view.tw = Math.exp(lerp(Math.log(b.tw), Math.log(fit.tw)));
      view.cam = { x: lerp(b.cam.x, fit.cam.x), y: lerp(b.cam.y, fit.cam.y) };
      view.cy = lerp(b.cy, fit.cy);
      view.wide = { top, bottom };
    } else { view.wide = null; view.tw = b.tw; view.cam = { ...b.cam }; view.cy = b.cy; }
  }
  /** Where the camera looks with the scout drone up: halfway between it and the ground under it. */
  private droneView(): Pos {
    const c = scoutCell(this.s.scout!), h = SCOUT_H * 0.2;
    return { x: c.x - h, y: c.y - h };
  }
  /** Room the overview leaves: the safe-area top and the card at the bottom (set by the UI). */
  insetTop = 0;
  overviewCard = 170;
  /** Rings around every hunter in the district while the 📡 overview is up. */
  private overviewRings(ctx: CanvasRenderingContext2D, now: number) {
    const o = this.overview;
    if (!o) return;
    const a = o.phase === 'in' ? 1 - Math.min(1, (now - o.t0) / (OVERVIEW_MS * 0.6)) : Math.min(1, Math.max(0, (now - o.t0 - OVERVIEW_MS * 0.5) / 300));
    if (a <= 0) return;
    const view = this.view, s = this.s;
    ctx.save();
    ctx.globalAlpha = a;
    const rings: { x: number; y: number; color: string; label: string; size: number }[] = [];
    const ring = (p: { x: number; y: number }, color: string, label: string, size = 1) => { rings.push({ x: p.x, y: p.y, color, label, size }); };
    const signals = this.signalRings(ctx, a);
    // Where you're headed: the same gold ring in every zoom-out (decision 138), and your friend if they're not at your side.
    const e = gpsGoal(s);
    if (e) {
      const ec = tileToCell(e.at), host = e.npc !== null ? s.npcs[e.npc] : null;
      ring(toScreen(view, ec.x, ec.y), GPS, `${goalIcon(e)} ${e.lift !== undefined ? `→ ${CITY[e.lift].name}` : e.bag ? t('THE BAG') : e.tapes ? t('THEIR HQ') : e.npc === null ? t('SAFEHOUSE') : (host ? t('{0}\'s place', host.name) : t('Their place'))}`.toUpperCase());
      if (host && dist(host.pos, s.runner.pos) > 12) { const hc = tileToCell(host.pos); ring(toScreen(view, hc.x, hc.y), GPS, (host.name ?? '').toUpperCase(), 0.7); }
    }
    if (o.kind === 'radio') {
      rings.forEach((q, i) => this.ring(ctx, q, q.color, q.label, i + 7, now, a, q.size));
      for (const q of signals) this.ringLabel(ctx, { x: q.x, y: q.y - q.R - 9 }, t('SHARD SIGNAL'), SIGN.cyan, a);
      this.radarRings(ctx, now, a); ctx.restore(); return;
    }
    // Names only: what they are doing is on the card, in numbers.
    if (revealing(s)) for (const h of huntersHere(s)) {
      const c = tileToCell(h.pos);
      ring(toScreen(view, c.x, c.y), h.nemesis ? SIGN.magenta : SIGN.danger, h.name);
    }
    const rc = tileToCell(s.runner.pos);
    ring(toScreen(view, rc.x, rc.y), SIGN.mint, t('YOU'));
    // You last, so nothing lies over you; your name gets its place first, the others make room.
    rings.forEach((q, i) => this.ring(ctx, q, q.color, '', i, now, a, q.size));
    const named = [...[...rings].reverse().map((q) => ({ ...q, y: q.y - 6, R: 20 * q.size })), ...signals.map((q) => ({ ...q, label: t('SHARD SIGNAL'), color: SIGN.cyan as string }))].map((q) => ({ ...q, w: q.label.length * 8 + 6 }));
    const at = placeLabels(named, view.w);
    for (let i = named.length - 1; i >= 0; i--) if (named[i].label) this.ringLabel(ctx, at[i], named[i].label, named[i].color, a);
    ctx.restore();
  }
  /** The radar view: a ring on you and on every hunter in the frame. Only you, elites, the boss and your nemesis are named, and a
   *  name goes where it lies on nothing else. */
  private radarRings(ctx: CanvasRenderingContext2D, now: number, a: number) {
    const s = this.s, view = this.view, wide = view.wide ?? view, area = { x: 6, y: wide.top, w: view.w - 12, h: wide.bottom - wide.top }, R = 20;
    const spot = (at: Pos) => { const c = tileToCell(at), p = toScreen(view, c.x, c.y); return { x: p.x, y: p.y - 6 }; };
    const all = [{ ...spot(s.runner.pos), color: SIGN.mint, label: t('YOU'), i: 99 }, ...huntersHere(s).map((h, i) => ({ ...spot(h.pos), color: h.nemesis ? SIGN.magenta : SIGN.danger, label: h.nemesis || h.rank ? h.name.toUpperCase() : '', i }))]
      .filter((r) => r.x > area.x && r.x < area.x + area.w && r.y > area.y && r.y < area.y + area.h);
    const at = radarLabels(all.map((r) => ({ x: r.x, y: r.y, r: R, w: r.label ? shots.nameWidth(ctx, r.label) : 0 })), shots.NAME_H, area);
    all.forEach((r, n) => {
      const pulse = this.reducedMotion ? 0 : (Math.sin(now / 260 + r.i) + 1) / 2, c = at[n];
      shots.markRing(ctx, r.x, r.y, 15 + pulse * 5, pulse, a, r.color, '');
      if (c) shots.nameAt(ctx, c.x, c.y, a, r.color, r.label);
    });
  }
  /** A pulsing highlight ring with a label (zoom-outs). */
  private ring(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, color: string, label: string, i: number, now: number, a: number, size = 1) {
    const pulse = (Math.sin(now / 260 + i) + 1) / 2, R = (15 + pulse * 5) * size, y = p.y - 6;
    if (dollhouse()) { shots.markRing(ctx, p.x, y, R, pulse, a, color, label); return; }
    ctx.globalAlpha = a; ctx.lineWidth = 3; ctx.strokeStyle = color;
    ctx.beginPath(); ctx.arc(p.x, y, R, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = a * 0.35; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, y, R + 7 + pulse * 4, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = a;
    if (dollhouse()) { if (label) float.tag(ctx, p.x, y - R - 5, label, color); return; }
    ctx.font = '800 11px system-ui, -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(21,16,28,0.85)'; ctx.strokeText(label, p.x, y - R - 6);
    ctx.fillStyle = color; ctx.fillText(label, p.x, y - R - 6);
  }
  private ringLabel(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, label: string, color: string, a: number) {
    if (this.plain) return;
    ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    if (dollhouse()) { shots.ringName(ctx, p.x, p.y, label, color); return; }
    ctx.font = '800 11px system-ui, -apple-system, sans-serif';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(21,16,28,0.85)'; ctx.strokeText(label, p.x, p.y);
    ctx.fillStyle = color; ctx.fillText(label, p.x, p.y);
  }
  /** Every shard signal in this district, outlined at its true size, so a zoom-out never loses it; says where, for its name. */
  private signalRings(ctx: CanvasRenderingContext2D, a: number): { x: number; y: number; R: number }[] {
    const s = this.s, view = this.view;
    const areas = s.clues.filter((c) => c.d === s.d && c.known).map((c) => ({ hint: c.hint, r: c.r, col: SIGN.cyan as string }));
    if (s.exit.d === s.d && doorLead(s) === 'signal') areas.push({ hint: s.exit.hint!, r: s.exit.r!, col: DOOR_COL });
    return areas.map((c) => {
      const h = tileToCell(c.hint), p = toScreen(view, h.x, h.y), R = c.r / SCALE;
      const rx = Math.max(14, (R * view.tw) / Math.SQRT2), ry = Math.max(7, rx / 2);
      ctx.globalAlpha = a; ctx.lineWidth = 2.5; ctx.strokeStyle = c.col;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      return { ...p, R: ry };
    });
  }
  /** Draws the world plus the spotlight and target lock, onto any 2D context. */
  draw(ctx: CanvasRenderingContext2D, now: number) {
    this.drawNow = now;
    // Edge arrows only once the run is on: over the title and briefing they sat on top of the logo.
    this.view.marks = this.started && !this.breakout;
    this.view.clear = this.countClear();
    this.view.calm = this.reducedMotion; this.view.watch = this.watchShown;
    // The hero keeps looking at what the button is about, so you see why it chose it.
    if (now - this.yawAt >= 100 || now < this.yawAt) { this.yawAt = now; this.view.meYaw = this.lookAt(); }
    this.view.over = !!this.s.result;
    this.view.held = now < this.spotFreezeUntil;
    this.view.spotter = this.alert && now < this.alert.until ? this.alert.hunter : null;
    this.view.stage = this.stageNow();
    this.view.scene = sceneFor(this.screen, this.started);
    const hv = this.shown(now), mk = hv?.hover ? null : hv?.on, wc = this.worldClock(now, this.dt);
    setGlows(this.glowsNow(now));
    setPin(this.pinShown());
    drawWorld(ctx, this.view, this.s, wc.now, wc.dt, this.bubbles, mk && (mk.kind === 'goal' ? mk.at : thingPos(this.s, mk)), this.tip ? this.tip.at() : null, this.liveWaypoints(this.clk.now()));
    this.spotlight(ctx, now);
    this.reticle(ctx, now);
    this.overviewRings(ctx, now);
    this.countdown(ctx, now);
    this.departCompass(ctx, now);
    this.arriveShot(ctx, now);
  }
  /** The opening's count (decision 154): 3, 2, 1 in big numbers on the beat, then GO as the crew scatters. No other words. */
  private countdown(ctx: CanvasRenderingContext2D, now: number) {
    const b = this.breakout, view = this.view;
    if (this.controlsOpen) return;
    let label = '', u = 0;
    if (b) {
      const e = now - b.t0 - BREAKOUT.count;
      if (e < 0) return;
      const n = Math.floor(e / BREAKOUT.beat);
      label = String(3 - n); u = (e % BREAKOUT.beat) / BREAKOUT.beat;
    } else if (this.goAt && now - this.goAt < BREAKOUT.bars) { label = 'GO'; u = (now - this.goAt) / BREAKOUT.bars; }
    if (!label || label === '0') return;
    const go = label === 'GO', size = Math.min(view.w, view.h) * (go ? 0.2 : 0.26) * (1.25 - 0.25 * ease(Math.min(1, u * 3)));
    const cy = view.h * 0.66;
    if (dollhouse()) { shots.count(ctx, view.w, view.h, label, u, this.reducedMotion); return; }
    ctx.save();
    ctx.globalAlpha = Math.min(1, u * 6) * (1 - Math.max(0, (u - 0.7) / 0.3));
    ctx.font = `900 ${Math.round(size)}px system-ui, -apple-system, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(4, size * 0.06); ctx.strokeStyle = 'rgba(21,16,28,0.85)'; ctx.strokeText(label, view.w / 2, cy);
    ctx.fillStyle = go ? SIGN.mint : '#fff'; ctx.fillText(label, view.w / 2, cy);
    ctx.restore();
  }
  /** The arrival shot's overlay: out of the dark, then your ring as the camera lands on you (no words). */
  private arriveShot(ctx: CanvasRenderingContext2D, now: number) {
    const a = this.arriveFx;
    if (!a) return;
    const k = Math.min(1, (now - a.t0) / (a.under ? UP_MS : ARRIVE_MS)), view = this.view;
    ctx.save();
    if (a.under) {
      ctx.globalAlpha = Math.min(1, (1 - k) / 0.6); ctx.fillStyle = BRAND.ink; ctx.fillRect(0, 0, view.w, view.h); ctx.restore();
      return;
    }
    const marks = Math.min(1, Math.max(0, (k - 0.25) / 0.15)) * (1 - Math.max(0, (k - 0.85) / 0.15));
    if (marks > 0) {
      for (const q of this.signalRings(ctx, marks)) this.ringLabel(ctx, { x: q.x, y: q.y - q.R - 9 }, t('SHARD SIGNAL'), SIGN.cyan, marks);
      const at = tileToCell(this.s.runner.pos);
      this.ring(ctx, toScreen(view, at.x, at.y), SIGN.mint, '', 99, now, marks);
    }
    const fade = Math.max(0, 1 - k / 0.3);
    if (fade > 0) { ctx.globalAlpha = fade * 0.92; ctx.fillStyle = BRAND.ink; ctx.fillRect(0, 0, view.w, view.h); }
    ctx.restore();
  }
  /** The departure shot's compass: which way you're heading and where, then a fade into the map. */
  private departCompass(ctx: CanvasRenderingContext2D, now: number) {
    const d = this.departFx;
    // Underground there is no street to see: dark from the last stair until you come up again.
    if (this.s.travel?.loop && (!d || d.under)) {
      ctx.save(); ctx.fillStyle = BRAND.ink; ctx.fillRect(0, 0, this.view.w, this.view.h); ctx.restore();
      return;
    }
    // The last step down: dark before the street behind you is put away.
    const o = this.s.onboard, sunk = o?.mode === 'subway' && o.phase === 'in' ? (onboardK(this.s, o) - 0.9) / 0.09 : 0;
    if (sunk > 0) { ctx.save(); ctx.globalAlpha = Math.min(1, sunk); ctx.fillStyle = BRAND.ink; ctx.fillRect(0, 0, this.view.w, this.view.h); ctx.restore(); }
    if (!d) return;
    const k = Math.min(1, (now - d.t0) / DEPART_MS), view = this.view;
    const show = this.plain ? 0 : Math.min(1, Math.max(0, (k - 0.25) / 0.2)) * (1 - Math.max(0, (k - 0.85) / 0.15));
    const cx = view.w / 2, cy = (view.top + view.bottom) / 2, R = 34;
    ctx.save();
    // Where you set off from, and the shard signals here, stay marked until the fade (playtest feedback).
    const marks = Math.min(1, k / 0.15) * (1 - Math.min(1, Math.max(0, (k - 0.6) / 0.15)));
    if (marks > 0) {
      for (const q of this.signalRings(ctx, marks)) this.ringLabel(ctx, { x: q.x, y: q.y - q.R - 9 }, t('SHARD SIGNAL'), SIGN.cyan, marks);
      const at = this.s.travel ? tileToCell(this.s.travel.at) : tileToCell(this.s.runner.pos);
      this.ring(ctx, toScreen(view, at.x, at.y), SIGN.mint, this.plain ? '' : t('YOU'), 99, now, marks);
      ctx.globalAlpha = 1;
    }
    if (show > 0 && dollhouse()) {
      const want = Math.atan2(d.screenDir.y, d.screenDir.x), swing = ease(Math.min(1, Math.max(0, (k - 0.25) / 0.35)));
      shots.compass(ctx, cx, cy, R + 4, -Math.PI / 2 + (want + Math.PI / 2) * swing + (this.reducedMotion ? 0 : Math.sin(now / 90) * 0.06 * (1 - swing)), show, ['N', 'E', 'S', 'W'], d.label);
    } else if (show > 0) {
      ctx.globalAlpha = show;
      ctx.fillStyle = 'rgba(21,16,28,0.72)'; ctx.beginPath(); ctx.arc(cx, cy, R + 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(246,178,60,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R + 10, 0, Math.PI * 2); ctx.stroke();
      // Ticks for N/E/S/W, then the needle swinging round to your heading.
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '700 9px system-ui, -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('N', cx, cy - R + 2); ctx.fillText('S', cx, cy + R - 2); ctx.fillText('W', cx - R + 3, cy); ctx.fillText('E', cx + R - 3, cy);
      const want = Math.atan2(d.screenDir.y, d.screenDir.x), swing = ease(Math.min(1, Math.max(0, (k - 0.25) / 0.35)));
      const ang = -Math.PI / 2 + (want + Math.PI / 2) * swing + Math.sin(now / 90) * 0.06 * (1 - swing);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
      ctx.fillStyle = SIGN.amber; ctx.beginPath(); ctx.moveTo(R - 6, 0); ctx.lineTo(-8, -7); ctx.lineTo(-3, 0); ctx.lineTo(-8, 7); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.font = '800 15px system-ui, -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(21,16,28,0.9)'; ctx.fillStyle = '#fff';
      if (artOn()) { ctx.textAlign = 'left'; drawLabel(ctx, d.label, cx - labelWidth(ctx, d.label, 15) / 2, cy + R + 32, cy + R + 27, 15, true); }
      else { ctx.strokeText(d.label, cx, cy + R + 32); ctx.fillText(d.label, cx, cy + R + 32); }
    }
    // Fade to the map.
    const fade = Math.max(0, (k - 0.7) / 0.3);
    if (fade > 0) { ctx.globalAlpha = fade * 0.92; ctx.fillStyle = BRAND.ink; ctx.fillRect(0, 0, view.w, view.h); }
    ctx.restore();
  }
  private reticle(ctx: CanvasRenderingContext2D, now: number) {
    const k = (now - this.deployAt) / CINE.ms, view = this.view;
    if (!this.deployAt || k > 1.15) return;
    const c = tileToCell(this.s.runner.pos), p = toScreen(view, c.x, c.y);
    const e = 1 - Math.pow(1 - Math.min(1, k), 3);
    const R = 30 + (1 - e) * Math.max(view.w, view.h) * 0.6, y = p.y - 14;
    const a = k > 1 ? Math.max(0, 1 - (k - 1) / 0.15) : Math.min(1, k * 4);
    if (dollhouse()) { shots.lockOn(ctx, p.x, y, R, a, k > 0.92, [k > 0.92 ? t('TARGET LOCKED') : t('ACQUIRING {0}%', Math.round(e * 100)), `${(c.x * 7.31).toFixed(2)}N ${(c.y * 3.17).toFixed(2)}E`], view.w); return; }
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = k > 0.92 ? SIGN.danger : SIGN.mint; ctx.lineWidth = 2;
    const L = R * 0.35;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath(); ctx.moveTo(p.x + sx * R, y + sy * (R - L)); ctx.lineTo(p.x + sx * R, y + sy * R); ctx.lineTo(p.x + sx * (R - L), y + sy * R); ctx.stroke();
    }
    ctx.globalAlpha = a * 0.35;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(p.x - R - 6, y); ctx.moveTo(p.x + R + 6, y); ctx.lineTo(view.w, y);
    ctx.moveTo(p.x, view.top); ctx.lineTo(p.x, y - R - 6); ctx.moveTo(p.x, y + R + 6); ctx.lineTo(p.x, view.h); ctx.stroke();
    ctx.globalAlpha = a;
    ctx.fillStyle = k > 0.92 ? SIGN.danger : SIGN.mint; ctx.font = '700 10px ui-monospace, monospace';
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(k > 0.92 ? t('TARGET LOCKED') : t('ACQUIRING {0}%', Math.round(e * 100)), p.x + R + 8, y - R + 10);
    ctx.fillText(`${(c.x * 7.31).toFixed(2)}N ${(c.y * 3.17).toFixed(2)}E`, p.x + R + 8, y - R + 23);
    ctx.restore();
  }
  private spotlight(ctx: CanvasRenderingContext2D, now: number) {
    const view = this.view, s = this.s, alert = this.alert;
    if (alert && now < alert.until && !this.plain) {
      const h = s.hunters.find((x) => x.id === alert.hunter && x.district === s.d);
      if (h) {
        const c = tileToCell(h.pos), p = toScreen(view, c.x, c.y);
        const k = Math.min(1, (alert.until - now) / alert.ms);
        const R = Math.max(54, view.tw * 0.9) * (1.3 - k * 0.3);
        if (dollhouse()) shots.spotlight(ctx, view.w, view.h, p.x, p.y, R, k, now, true);
        else {
        ctx.save();
        const grd = ctx.createRadialGradient(p.x, p.y - 12, R * 0.6, p.x, p.y - 12, R * 1.8);
        grd.addColorStop(0, 'rgba(60,0,0,0)');
        grd.addColorStop(1, `rgba(60,0,0,${0.55 * k})`);
        ctx.fillStyle = grd; ctx.fillRect(0, 0, view.w, view.h);
        ctx.strokeStyle = `rgba(238,58,48,${k})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(p.x, p.y - 6, R * 0.55, R * 0.32, 0, 0, 7); ctx.stroke();
        ctx.restore();
        }
      }
    }
    if (!this.tip) return;
    const c = tileToCell(this.tip.at()), p = toScreen(view, c.x, c.y);
    const k = 1 - this.timeScale;
    const R = Math.max(54, view.tw * 0.9) * (1 + Math.sin(now / 400) * 0.04);
    if (dollhouse()) { shots.spotlight(ctx, view.w, view.h, p.x, p.y, R, k, now, false); return; }
    ctx.save();
    const grd = ctx.createRadialGradient(p.x, p.y - 12, R * 0.7, p.x, p.y - 12, R * 1.6);
    grd.addColorStop(0, 'rgba(21,16,28,0)');
    grd.addColorStop(1, `rgba(21,16,28,${0.62 * k})`);
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.strokeStyle = `rgba(246,178,60,${0.9 * k})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -now / 50;
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 6, R * 0.62, R * 0.36, 0, 0, 7); ctx.stroke();
    ctx.restore();
  }

  // ---------- read-outs for the UI ----------
  districtCount() { return { unlocked: this.meta.unlocked.length, total: KINDS.length }; }
  handInfo() { return { n: this.s.jokers.length, size: handSize(this.s), draft: this.s.draft }; }
}
