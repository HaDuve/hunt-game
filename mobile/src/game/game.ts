// The game's screen logic, ported from src/survival/ui.ts without the DOM: the loop, camera, menus,
// first-time tips, jokers, toasts, the director's beats and effects, the entrance and the endings.
// React components read this state and call its methods; nothing here imports React Native, so it is
// unit-tested in Node (test/game.test.ts). Rules live in ../../src/survival/sim, drawing in ./render.
import { CAT } from '../../../src/survival/names';
import { NEON } from '../../../src/survival/neon';
import { CATCH, CatchPhase, catchGrade, catchPhase, lockBox } from '../../../src/survival/catch';
import { beatMeaning, type Meaning } from '../ui/slamPlan';
import { RADIO_EARSHOT, RADIO_MS, isRadio, type RadioFlash } from '../ui/debrief';
import { callsign } from '../../../src/survival/radioLook';
import { toastCue } from './cues';
import { drawGlyph, sayParts, splitLead } from '../../../src/survival/icons';
import { CITY, KINDS } from '../../../src/survival/city';
import { type MapPin, pinFromMap } from '../../../src/survival/gpsPin';
import { STOP_BACK, roadToward, stopBefore } from '../../../src/survival/gpsRoute';
import { TWIST_MS } from '../ui/ending';
import { SKILLS } from '../../../src/survival/ranks';
import { Appearance, Escapee, HOODS, Meta, NemesisRec, Reward, RunSetup, Settled, addHelp, claim, cleanAlias, finalePending, newAlias, newGamePlus, newMeta, parseMeta, planRun, rivalCrew, settle, typingAlias } from '../../../src/survival/meta';
import { Cell, INDOOR, Pos, SCALE, cellOf, dist } from '../../../src/survival/world';
import { islandAt, storeysAt } from '../../../src/survival/roofs';
import { type HitObj, type ObjRef, OBJECT_SPOTS, belongs, clueObject, findObject, objectAt, objectsFor, refOf, silhouette, staticObjects } from '../../../src/survival/hit';
import {
  CLUES, SLEEP_FF, IDLE_FF, DURATION, MIN_PER_SEC, MOOD_ICON, SURVIVE_DAYS, exitAt, TRAVEL_MIN, VERB_LABEL,
  Action, Joker, Need, Npc, NpcVerb, SimState, SpotOption,
  colourRivals, rivalColour, hearsRadio, dayOf, handSize, TIERS, torchOn, revealing, pickJoker, useJoker, cancel, clock, rumoured, catchLine, district, endTalk, tier, exitOpen, canEscape, grid, hour, huntersHere, mood, newSim, npcInBed, npcVerbs, queue, spotsNear, roomInReach, fenceHop, leapAt, LEAP_TAP, tick, inChase,
  gpsGoal, goalIcon, inputLocked, onRoof, roofs, rgrid, drive, PEEK, binSide, climbOut, peek, type BinSide, setSprint, sprinting, breathMax, liftable, liftHolds, outOfCharacter,
} from '../../../src/survival/sim';
import { RARITY, SKILLS as IMPLANTS, coverMult, levelNeed, pickSkill, runScore, runSummary, skillOffer, type RpgFx } from '../../../src/survival/rpg';
import { TALK_STATS, talkStatus, type TalkStat, type TalkStatus } from '../../../src/survival/talkStatus';
import { ControlModeResolver, defaultMode, isControlMode, showsPrompts, type ControlMode, type InputNote, type PointerKind } from './controlMode';
import { Board, type BoardKind, type BoardRow, type Standing } from './board';
import { has3D } from '../../../src/survival/render';
import { CREW_GAP, Debrief, DoorSide, doorSide, HIDEOUT_MS, HideoutFrame, INTRO_CREW, INTRO_SHOTS, IntroFrame, IntroPlace, crewLines, debriefData, hideoutFrame, introFrame, mainCause, runTally, separate } from '../../../src/survival/story';
import * as sfx from '../../../src/survival/audio';
import { nearFlock } from '../../../src/survival/pigeons';
import { SPOT_TIP, TIPS, TipMemory, TIP_CALM_MS, URGENT, findTip, noteUsed, urgentTip } from './tips';
import { rumble } from './pad';
import { BusyQueue } from './busy';
import { DAY_CARD_MS, dayCardText, type DayCard } from './dayGoal';
export { DAY_CARD_MS, DAY_GOALS, dayCardText, dayGoals, type DayCard } from './dayGoal';
export { TIPS, TIP_CALM_MS } from './tips';
export type { Tip } from './tips';
import { sceneFor } from '../../../src/survival/titleScene';
import { GPS, SPEED_MULT, baseTw, Bubble, BUBBLE_FADE, Look, View, drawnNpcs, drawnRivals, drawnHunters, moodKnown, drawWorld, setGlows, setPin, type Glow, weatherAt, resetAnims, resetRender, setRunnerHood, runnerLevel, tileToCell, toCell, toScreen } from '../../../src/survival/render';
import { LANGS, type Lang, N_, deviceLang, localize, setLang, t, untranslate } from '../../../src/survival/i18n';
const eqPos = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;

export const LOOK = localize({ worker: ['💼', 'Office worker'], cleaner: ['🧹', 'Street cleaner'], visitor: ['📷', 'Tourist'], local: ['🛍️', 'Local'], hacker: ['🕶️', 'Hacker'] } as const);
export const VERB_ICON: Record<string, string> = {
  chat: '💬', food: '🍔', water: '💧', couch: '🛋️', copy: '🪞', lift: '🚗',
  drink: '⛲', search: '🗑️', sleep: '💤', pickup: '💾', leave: '🚪', go: '🧭', walk: '👣',
  jack: '📟', pick: '🪪', dealJoker: '💽', dealMeal: '🍲', dealShard: '💾',
  hop: '🤸', hide: '🫣', tip: '☎️', read: '📌', swap: '👕', leftovers: '🥐', tap: '🚰',
  browse: '🛒', restroom: '🚻', dryer: '🧺', nap: '💤', news: '📰', soup: '🍲', bed: '🛏️', sink: '🚰', order: '☕', sit: '🪑', relax: '🌳', pigeons: '🕊️', wash: '🫧',
  hitch: '🛻', alarm: '📡',
};
export const SPOT_TITLE: Record<string, string> = localize({
  fountain: '⛲ Fountain', bin: '🗑️ Dumpster', bench: '🪑 Bench', park: '🌳 Park', clue: '💾 Dead drop', exit: '🚪 Backdoor', gate: '🛣️ Road out', subway: '🚇 Subway', van: '🚚 Delivery van',
  fence: '🚧 Fence', phone: '☎️ Phone booth', board: '📌 Notice board', clothes: '👕 Clothes bin', cafe: '☕ Café', shop: '🏪 Corner shop',
  cafeIn: '☕ Café (inside)', laundry: '🧺 Laundromat', library: '📚 Library', shelter: '🛏️ Night shelter',
  ladder: '🪜 Ladder', cable: '🧗 Cable', hatch: '🚪 Roof hatch', skylight: '🪟 Skylight', barrel: '🛢️ Rain barrel', garden: '🥬 Roof garden', leap: '🤸 Gap',
  traffic: '🚦 Traffic',
});
export { JOKER_SHORT } from '../../../src/survival/jokers';

/** `progress`: this action is under way, 0 on the way there, then 0..1 done; it can't be re-picked until it finishes. */
export type MenuItem = { icon: string; label: string; run: () => void; keepOpen?: boolean; locked?: boolean; progress?: number | null };
export type Menu = { at: () => Pos; title: string; sub?: string; items: MenuItem[]; /** Someone you can talk to: the status meters (QA notes, Dec 2026). */ talk?: { npc: number; status: TalkStatus } };
/** A toast that only relays the hunters' radio (it opens with 📻): unheard without the scanner. */
export const radioToast = (text: string) => /^📻/u.test(text);
export type Screen = 'title' | 'slots' | 'intro' | 'brief' | 'deploy' | 'breakout' | 'result' | 'finale' | 'spoils' | 'none';
/** A reward pop (decision 170): a number or a word that floats up from where it was earned. */
export type Pop = { id: number; text: string; icon?: string; tone: 'xp' | 'good' | 'gold' | 'rare' | 'epic' | 'need' | 'bad'; x: number; y: number; big?: boolean; /** A world cue (cues.ts): always boxed so a word reads over the street, and held for `ms`. */ ms?: number };
/** Gains inside this many ms of each other climb the chime's ladder. */
export const LADDER_MS = 2600;
/** How long a world cue floats (ms): long enough to read a word or three; warnings and wins hold longer. */
export const CUE_MS = { small: 1800, big: 2400 } as const;
export const HIT_STOP_MS = 200, CLOSE_SLOW_MS = 650;
/** `pips`: progress drawn as marks under the title (n of `of` done, the newest one lit) instead of spelt out. */
export type Beat = { id: number; kind: string; meaning: Meaning; kicker: string; title: string; sub: string; hunter?: { app: unknown; nemesis: boolean; name: string }; pips?: { n: number; of: number } };
export type Store = { get: (k: string) => string | null; set: (k: string, v: string) => void };
/** `seed`: where a new run's seed comes from (the wall clock by default; tests pin it so every run plays the same city). */
export type Clock = { now: () => number; setTimeout: (f: () => void, ms: number) => unknown; seed?: () => number };

const TOAST_FX: Record<string, string> = {
  '💧': 'drink', '🚰': 'tap_water', '🚻': 'tap_water', '🗑️': 'rummage', '🍲': 'slurp', '🥐': 'eat', '☕': 'eat', '🍔': 'eat', '🛏️': 'sleep', '💤': 'sleep',
  '🃏': 'joker', '💽': 'joker', '🎭': 'joker', '🌑': 'joker', '💨': 'joker', '☎️': 'phone', '🧺': 'dryer', '🫣': 'hide', '🪞': 'mirror', '🤸': 'hop', '🤢': 'bad',
  '🛒': 'shop', '🏪': 'shop', '🛋️': 'love', '😍': 'love', '🚪': 'door', '🚕': 'lift', '🙂': 'gift', '🎁': 'gift', '😤': 'no', '🙅': 'no', '🔍': 'paper', '📚': 'paper',
  '🛻': 'hop', '🔊': 'alarm', [N_('🚗 SCREECH')]: 'screech', [N_('🚗 It drove off')]: 'lift',
  [N_('🕊️ The pigeons burst')]: 'flutter', '🕊️': 'coo', '📰': 'paper', '📌': 'paper', '👕': 'cloth', '👋': 'wake', '⏳': 'locked', '🧩': 'pickup', '💾': 'pickup',
};
/** Zoom steps: each one 1.3× closer, then back out (decision 72). */
export const ZOOMS = [1.4, 1.4 * 1.3, 1.4 * 1.3 * 1.3];
/** How much closer the camera sits during a chase. */
export const CHASE_ZOOM = 1.25;
/** Cinematic zoom (decision 78). */
export const CINE = { start: 0.2, end: 2.4, ms: 2600 };
export const DEPLOY = { lineup: 2100, step: 380, first: 700 };
/** The opening on the street (decision 154), in ms from the cut: walkers step `walk` tiles a second, `gap` apart; one of
 *  the crew says the cams come back in three at `cams`; the count starts at `count`, one number a `beat`, then GO.
 *  `zoom`: how close the camera starts; `bars`: how long the letterbox stays after GO. */
/** The intro's street walk, tiles a second. */
export const INTRO_WALK = 7;
export const BREAKOUT = { walk: 9, gap: 160, cams: 1100, count: 2300, beat: 650, zoom: 1.5, bars: 900, panel: 3600, relax: 1400, tips: 5000 };
/** The 📡 overview's flight out and back in. */
export const OVERVIEW_MS = 800;
/** Leaving a district (playtest feedback): pause, pull back, drift toward where you're going, fade to the map.
 *  Owner feedback: the whole trip at 66% of its old length (2.2 s pull-back + 3 s map). */
export const DEPART_MS = 1450;
/** Real time the transit map shows a trip, whatever its game minutes. */
export const TRANSIT_MS = 1980;
/** Arriving: the departure shot in reverse, out of the dark, in from the side you came from, onto you. */
export const ARRIVE_MS = 1450;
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
const META_KEY = 'survive.meta', TIP_KEY = 'stc-tips-v1', INTRO_KEY = 'survive.intro', SETTINGS_KEY = 'survive.settings';
/** Save slots (decision 151): three; the first is the original save key, so old progress is slot 1. */
export const SAVE_SLOTS = 3;
const SLOT_KEY = 'survive.slot';
const slotKey = (i: number) => (i === 0 ? META_KEY : `${META_KEY}.${i + 1}`);
/** What the slot picker shows of a save, without loading it. */
export type SlotInfo = { i: number; active: boolean; empty: true } | {
  i: number; active: boolean; empty: false; alias: string; hood: number; runs: number; wins: number; leaks: number; crew: { hood: number }[]; ng: number; unlocked: number; nemesis: string | null; nem: NemesisRec | null;
};
/** The ending (decision 151): who got the evidence out, who got arrested, and the whole playthrough in numbers. */
export type Ending = {
  crew: Escapee[]; nemesis: NemesisRec | null; runs: number; wins: number; districts: number; contacts: number; ng: number;
  /** Decision 182: 'end' plays the ending as the end of the game; 'twist' rolls the credits, then the corp hijacks them
   *  and New Game+ is revealed. Not saved: a restart on the ending plays it from the top. */
  stage: 'end' | 'twist';
};

/** Player settings (decision 116). Tap to move is the default; thumb sticks put a joystick under the left thumb and Act under the right. */
export type Controls = 'tap' | 'thumbs';
/** Interface size (UI sizing pass, Dec 2026; slider, decision 191): one scale for every font, icon and touch target, menus
 *  and in-game. A free value on a slider from UI_MIN to UI_MAX (200%, decision 192) in UI_STEP steps. A save above it clamps down. */
export const UI_MIN = 0.9, UI_MAX = 2, UI_STEP = 0.05;
/** The four steps the setting had before the slider: a save that still holds one comes back at the same size. */
const UI_LEGACY: Record<string, number> = { small: 0.9, default: 1, large: 1.15, xl: 1.3 };
/** A scale on the slider: clamped to the range and snapped to a step (so 1.15 stays 1.15, not 1.1500000001). */
export const snapUi = (v: number): number => +(Math.round(Math.min(UI_MAX, Math.max(UI_MIN, v)) / UI_STEP) * UI_STEP).toFixed(2);
const parseUi = (v: unknown): number => typeof v === 'number' && Number.isFinite(v) ? snapUi(v) : typeof v === 'string' && Object.hasOwn(UI_LEGACY, v) ? UI_LEGACY[v] : 1;
/** `ui`: the interface scale (1 = Default). `mode`: the control mode last used (see controlMode.ts), so the game opens the way you left it.
 *  `lang`: German or English (i18n.ts), the device's language until the player picks one. */
export type Settings = { controls: Controls; ui: number; mode: ControlMode; lang: Lang };
/** `finePointer`: the device has a mouse or trackpad, for the mode of a fresh install. */
export const parseSettings = (raw: string | null, finePointer = false): Settings => {
  let o: Partial<Settings> = {};
  try { o = (JSON.parse(raw ?? '{}') ?? {}) as Partial<Settings>; } catch { /* a broken save: defaults */ }
  const controls: Controls = o.controls === 'thumbs' ? 'thumbs' : 'tap';
  return { controls, ui: parseUi(o.ui), mode: isControlMode(o.mode) ? o.mode : defaultMode(controls, finePointer), lang: LANGS.includes(o.lang as Lang) ? o.lang as Lang : deviceLang() };
};
/** One frame of controller or keyboard input: stick in screen directions (x right, y down, -1..1) and the buttons held. */
export type PadBtn = 'run' | 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'start' | 'select' | 'up' | 'down' | 'left' | 'right' | 'map' | 'log';
export type PadFrame = { x: number; y: number; down: Set<PadBtn>; name: string | null;
  /** The device behind this frame's input (readPad sets it); absent, a named controller is assumed, else the keyboard. */
  from?: 'pad' | 'keys' | null;
  /** A key went down this frame (any key, not only the mapped ones). */
  keyHit?: boolean };
/** Speech bubbles (QA notes): on screen for `show` ms, then a `fade` ms fade; one person at most once every `gap` ms. */
export const BUBBLE = { show: 2000, fade: BUBBLE_FADE, gap: 3000 };
/** How long time stands still the first time a hunter spots you in a run (ms). */
export const SPOT_FREEZE_MS = 1600;
/** Joystick and controller feel: dead zone, how far ahead the hero aims, re-aim rate, menu repeat, hold-to-deploy. */
/** `dead`: the thumb stick's dead zone (share of its reach); menu repeat timings for a held direction. */
export const STEER = { dead: 0.15, repeatMs: 380, repeatEveryMs: 150, holdMs: 700 };
/** Holding a direction against a menu's edge this long closes it and walks on that way (decision 136). */
export const EDGE_CLOSE_MS = 500;
/** The level-up screen: how long the burst plays before the three skills deal in; a queued pick's burst is shorter. */
export const LEVEL_BURST_MS = 1400, LEVEL_NEXT_MS = 750;
/** Then the slot machine (QA: "keeps the player guessing"): the three slots spin through implants for this long and stop
 *  one after another, left to right, at these shares of it. Only each slot's rarity colour shows while it spins. */
export const LEVEL_SPIN_MS = 2500, LEVEL_REEL_STOPS = [0.62, 0.81, 1] as const;
/** How long a waiting level-up holds after a chat or a chase ends, so the screen doesn't slam in on the last line. */
export const LEVEL_CALM_MS = 1200;
/** The beat after a pause menu (map, log, jokers, settings) closes before the next busy state takes the screen. */
export const MENU_CALM_MS = 400;
/** Why a chat or sleep can't start: a chase is on (busy states take turns; the chase can't wait). */
export const NO_CHAT_IN_CHASE = N_('Not mid-chase');
/** Turn order when several busy screens wait at once (lower first): the new-day card, the level-up, the joker draft. */
export const BUSY_PRIORITY = { newday: 0, levelup: 10, draft: 20 } as const;
/** What a level-up must not cut into (playtest: "levelups don't disrupt chats or chases"): a conversation, a chase or
 *  being spotted, sleep, a trip, the catch. The street's own busy states; the pick stays banked meanwhile. */
export const levelBusy = (s: SimState): 'chat' | 'chase' | 'sleep' | 'travel' | 'end' | null =>
  s.result ? 'end' : s.travel ? 'travel' : inChase(s) ? 'chase' : s.talk ? 'chat' : s.runner.sleep ? 'sleep' : null;
/** What Act reaches: people within this many tiles, spots in the cells (8 tiles each) up to two away (was 11 tiles and the
 *  ring of cells right around you; widened so standing between two things lets you pick either). */
export const ACT_REACH = 16;
/** How far (px at the base zoom, scaled with it) a pointer may miss an object's outline and still hit it: a fingertip is
 *  wider than a ladder rail; a mouse is precise. */
export const HIT_PAD = { tap: 12, hover: 3 };
/** At most this many things in the "Nearby" chooser: two rows of the thumb menu's 3×3 grid, so it never pages. */
export const ACT_MAX = 6;
/** At most this many people in it, so a crowd doesn't push every place out of the chooser. */
export const ACT_PEOPLE = 3;
const ARROWS = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
/** The one thing Ⓐ (the big Act button) does to each kind of spot (interactability pass, Dec 2026). A bin is a hiding
 *  place while you're chased and a meal otherwise; everything else in the spot's menu is under Ⓨ / the small "+" button. */
export const PRIMARY: Record<string, string> = {
  fountain: 'drink', phone: 'tip', board: 'read', clothes: 'swap', cafe: 'order', shop: 'tap', cafeIn: 'restroom', laundry: 'sink',
  library: 'news', shelter: 'soup', bench: 'sit', park: 'relax', subway: 'go', van: 'go', clue: 'pickup', traffic: 'hitch',
};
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
/** Survival importance of a thing to act on: only breaks exact ties in the "Nearby" chooser, which is nearest first. */
export const ACT_RANK: Record<string, number> = {
  exit: 0, clue: 1, bin: 2, fence: 3, subway: 4, van: 5, traffic: 5, gate: 6, fountain: 7, npc: 8, shelter: 9, cafe: 10, cafeIn: 10, shop: 11,
  laundry: 12, clothes: 13, bench: 14, park: 15, library: 16, phone: 17, board: 18,
};
/** The "Nearby" chooser is nearest first (owner, Dec 2026; was fixed importance, decision 128). To keep slots from
 *  swapping with every step, two things trade places only once the one behind is this many tiles nearer. */
export const ACT_HOLD = 2;
/** How close someone is to you, for putting friends first (owner QA, Dec 2026): loyal 4, else their ♥ (0-3); informants
 *  and anyone hostile or suspicious count as strangers. */
export function bond(s: SimState, n: Npc): number {
  if (n.loyal) return 4;
  const m = mood(s, n);
  return m === 'hostile' || m === 'suspicious' ? 0 : Math.max(0, n.affinity);
}
/** Of the people drawn under a tap or the mouse (`d`: screen distance, already within the hit radius), the one to pick:
 *  the most loyal, then the nearest the pointer, so clicking into a knot of overlapping people finds your friend. */
export function pickPerson<T extends { n: Npc; d: number }>(s: SimState, xs: T[]): T | undefined {
  return [...xs].sort((a, b) => bond(s, b.n) - bond(s, a.n) || a.d - b.d)[0];
}
/** Order things nearest first, keeping the order given in `prev` (keys) until something is ACT_HOLD tiles nearer than
 *  the thing ahead of it. New things slot in by distance; importance (rank) breaks exact ties. */
export function orderNearby<T extends { key: string; d: number; rank: number }>(xs: T[], prev: string[], hold = ACT_HOLD): T[] {
  const was = new Map(prev.map((k, i) => [k, i]));
  const out = xs.filter((x) => was.has(x.key)).sort((a, b) => was.get(a.key)! - was.get(b.key)!);
  // Neighbours swap only when the one behind is clearly nearer: each swap fixes one such pair, so this ends.
  const settle = (strict: boolean) => {
    for (let moved = true; moved;) {
      moved = false;
      for (let i = 0; i + 1 < out.length; i++) {
        const p = out[i], q = out[i + 1];
        if (p.d - q.d > hold || (strict && (p.d > q.d || (p.d === q.d && p.rank > q.rank)))) { out[i] = q; out[i + 1] = p; moved = true; }
      }
    }
  };
  settle(false);
  // Things new in reach go in at their distance, before the first one further away.
  for (const x of xs.filter((x) => !was.has(x.key)).sort((a, b) => a.d - b.d || a.rank - b.rank)) {
    const i = out.findIndex((o) => o.d > x.d || (o.d === x.d && o.rank > x.rank));
    out.splice(i < 0 ? out.length : i, 0, x);
  }
  settle(!prev.length);
  return out;
}
export type ActTarget = ({ kind: 'npc'; id: number } | { kind: 'hunter'; id: number } | { kind: 'spot'; p: Pos; spot: string; ref?: ObjRef }) & { icon: string; label: string; d: number; rank: number };
/** What Ⓐ will do: a verb on the glowing thing; `locked` says why it can't right now. */
export type Primary = { verb: string; text: string; icon: string; locked: string | null };

type Prev = { d: number; day: number; clues: number; wanted: number; ping: number; log: number; chase: boolean; tick: number; heart: number };

export class Game {
  meta: Meta;
  /** The save slot in use (decision 151). */
  slot: number;
  /** The ending on screen, kept after New Game+ starts so it can finish drawing. */
  finale: Ending | null = null;
  runSeed: number;
  setup: RunSetup;
  s: SimState;
  screen: Screen = 'title';
  spoils: { settled: Settled; cards: Reward[]; got: Reward[]; result: string } | null = null;
  speed = 0;
  started = false;
  zoom = 0;
  mapOpen = false;
  logOpen = false;
  jOpen = false;
  /** When you last took a joker from a draft (wall clock ms): the joker button glows for a second. */
  jokerTook = 0;
  jSel: { kind: 'hand' | 'draft'; i: number } | null = null;
  menu: Menu | (() => Menu | null) | null = null;
  tip: { key: string; at: () => Pos } | null = null;
  tipsSeen: Set<string>;
  tipsOff = false;
  /** Tip keys for things you've already used this run: no tip explains what you've just done (playtest feedback). */
  usedThisRun = new Set<string>();
  /** The Nearby order last shown and where you stood: kept while you shuffle (orderNearby), forgotten after a jump. */
  private actPrev: { at: Pos; keys: string[] } | null = null;
  /** Where you just sent the hero: buildings stay cut away around each for at least 3 s, or while you're still heading there. */
  waypoints: { pos: Pos; until: number }[] = [];
  introSeen: boolean;
  settings: Settings;
  settingsOpen = false;
  /** The connected controller's name, if any (browser Gamepad API). */
  padName: string | null = null;
  /** The controller button just pressed, for the live legend in settings. */
  padLit: PadBtn | null = null;
  /** How the player plays right now (mouse, keyboard, controller or twin stick): the last control used wins (owner, Dec 2026).
   *  Every prompt, the focus ring, the cursor, hover effects and the thumb sticks read this. */
  input!: ControlModeResolver;
  get controlMode(): ControlMode { return this.input.mode; }
  /** The last pointer that pressed something: a mouse click, or a finger. */
  get lastPointer(): PointerKind | null { return this.input.pointer; }
  /** A controller or keyboard drives the game: menus show a highlighted choice, prompts and the ring show. */
  get padUsed() { return showsPrompts(this.input.mode); }
  /** Thumb sticks are on screen (twin-stick mode). */
  get thumbsOn() { return this.input.mode === 'twinstick'; }
  /** Feeds one input to the control mode; a change is saved and shown. */
  noteInput(n: InputNote, now = this.clk.now()) {
    if (!this.input.note(n, now)) return;
    this.modeChanged();
  }
  private modeChanged() {
    this.settings = { ...this.settings, mode: this.input.mode };
    this.store.set(SETTINGS_KEY, JSON.stringify(this.settings));
    if (this.padUsed) this.focusNav?.show(); else this.focusNav?.hide?.();
    if (this.input.mode !== 'mouse') this.hover(null);
    this.emit();
  }
  private padStickWas = false;
  /** The highlighted choice in the open menu (or spoils card) for a controller. */
  menuSel = 0;
  /** Reads the controller and keyboard each frame (set by the screen; absent in tests). */
  padSource: (() => PadFrame | null) | null = null;
  /** The UI's focus ring for controllers (set by the screen; absent in tests unless given). */
  focusNav: { active(): boolean; move(d: 'up' | 'down' | 'left' | 'right'): unknown; canMove?(d: 'up' | 'down' | 'left' | 'right'): unknown; down(): void; up(): void; show(): void; hide?(): void; sync(): void } | null = null;
  view: View = { w: 1, h: 1, tw: 64, cam: { x: 0, y: 0 }, cy: 0, top: 0, bottom: 1 };
  /** Where the HUD ends and the dock starts, from the UI layout. */
  layout = { top: 90, bottom: 600 };
  bubbles: Bubble[] = [];
  /** The hunters' newest radio line, flashed in the toast style for RADIO_MS (#61). */
  radio: RadioFlash | null = null;
  private radioId = 0;
  /** New lines in the event log since it was last opened (the log button's badge). Lines are never shown over the street
   *  (QA round, Dec 2026): what matters floats up off the runner as a world cue (cues.ts). */
  unread = 0;
  beat: Beat | null = null;
  /** The new-day card (day x/x and the day's goal) and the day waiting to be shown. It waits its turn behind a chat, a
   *  chase, sleep, a trip, a level-up or any menu, and while it is up the level-up and the headline beats wait behind it. */
  dayCard: DayCard | null = null;
  dayPending: number | null = null;
  /** A headline beat raised while the day card was up: shown when it goes. */
  private beatHeld: Beat | null = null;
  fx: { id: number; kind: string } | null = null;
  /** The arrival card: `color` is the district's neon colour (`city.ts`), `crest` the district's icon, drawn as a neon crest (#63). */
  loccard: { id: number; small: string; title: string; sub: string; color: string; crest: string } | null = null;
  alertbar = 0;
  flash = 0;
  /** Board classes of the browser build: chased, starving, deploying, ending, end-*, cinebars, menu. */
  flags = { chased: false, starving: false, deploying: false, ending: false, endKind: '' as '' | 'caught' | 'win' | 'collapsed', cinebars: false, catchPhase: '' as '' | CatchPhase };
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
  /** The departure shot: from where, which way (cells per unit), the zoom it started at, and the label. */
  departFx: { t0: number; cam: Pos; cy: number; tw: number; dir: Pos; screenDir: Pos; label: string } | null = null;
  /** The arrival shot: `dir` points from the district you left to this one, in cells. */
  arriveFx: { t0: number; dir: Pos } | null = null;
  private departSeen: unknown = null;
  endAt = 0;
  deployAt = 0;
  /** The lineup before the drop (decision 87). */
  lineup: { id: number; cast: { name: string; app: unknown; nemesis: boolean; rank: number; squad: number; where: string; skills: string[] }[]; total: number } | null = null;
  /** Bumped whenever something the UI shows may have changed. */
  version = 0;
  private listeners = new Set<() => void>();
  private uid = 1;
  private seenToast = new WeakSet<object>();
  private draftShown: unknown = null;
  private alertFor: unknown = null;
  private prev: Prev | null = null;
  /** Reward pops on screen, the last reward the screen has answered, and the chime ladder's step. */
  pops: Pop[] = [];
  private fxSeen = 0; private ladder = 0; private ladderAt = 0;
  /** A shard's hit-stop and a close call's slow beat (real ms). */
  private hitStopUntil = 0; private slowUntil = 0;
  /** Sprint wanted by: Shift or L3, the thumb stick at its rim, a double tap. */
  private sprintKey = false; private sprintStick = false; private sprintTap = false; private lastTapAt = 0;
  /** A level-up just landed: the joker button glows until you open it. */
  levelAt = 0;
  /** The level-up screen (decision 171): the run pauses, a burst plays, then three skills. One at a time; more wait in line. */
  lvl: { id: number; level: number; bonus: boolean; at: number; ms: number; phase: 'burst' | 'spin' | 'pick'; left: number; spinAt?: number } | null = null;
  /** The slot machine's sound: when the next reel tick plays, and how many reels have landed. */
  private spinTickAt = 0; private reelsDown = 0;
  /** The skill card a controller, keyboard or the thumb button would take. */
  lvlSel = 0;
  /** The level each banked pick came from, oldest first (a bonus pick from the crew's jobs says so). */
  private lvlQueue: { level: number; bonus: boolean }[] = [];
  /** Busy states take turns (owner QA, Dec 2026): chase, chat, sleep, pause menus, the level-up and the joker draft
   *  never stack; whatever the game wants to show next waits its turn. See busy.ts; register more with busy.register. */
  readonly busy = new BusyQueue();
  /** The leaderboard (decision 170): how the last run stands, and the board sheet on the title. */
  board: Board;
  standing: Standing | null = null;
  boardOpen: { kind: BoardKind; rows: BoardRow[] | null; loading: boolean } | null = null;
  private lastTipAt = -1e9;
  private nextTipCheck = 0;
  private calmSince = -1e9;
  private last = 0;
  private nextCooAt = 0; private flockSeen: { key: string; st: string } | null = null;
  private stepAcc = 0; private lastStepAt = 0; private lastPos: Pos | null = null; private lastCell = ''; private lastTravel: unknown = null;
  private deployTimer = 0;

  constructor(private store: Store, private clk: Clock = { now: () => performance.now(), setTimeout: (f, ms) => setTimeout(f, ms) }, finePointer = false) {
    this.board = new Board(store);
    const sl = Number(store.get(SLOT_KEY));
    this.slot = Number.isInteger(sl) && sl >= 0 && sl < SAVE_SLOTS ? sl : 0;
    this.meta = parseMeta(store.get(slotKey(this.slot)));
    this.runSeed = this.newSeed();
    this.setup = planRun(this.meta, this.runSeed);
    this.s = newSim(this.runSeed, this.setup);
    this.introSeen = store.get(INTRO_KEY) === '1';
    this.settings = parseSettings(store.get(SETTINGS_KEY), finePointer);
    setLang(this.settings.lang);
    this.input = new ControlModeResolver(this.settings.mode, this.settings.controls);
    this.tipsSeen = new Set<string>((() => { try { return JSON.parse(store.get(TIP_KEY) ?? '[]') as string[]; } catch { return []; } })());
    this.view.cam = tileToCell(this.s.runner.pos);
    this.last = this.clk.now();
    this.registerBusy();
  }

  /** The busy states (busy.ts). Everything reads `this.s` live, so a new run needs no new registration. */
  private registerBusy() {
    const b = this.busy;
    b.register({ kind: 'chase', active: () => levelBusy(this.s) === 'chase' || (!!this.alert && this.frameNow < this.alert.until), calmMs: LEVEL_CALM_MS });
    b.register({ kind: 'chat', active: () => !!this.s.talk, calmMs: LEVEL_CALM_MS, yieldsTo: ['chase'] });
    b.register({ kind: 'sleep', active: () => !!this.s.runner.sleep, yieldsTo: ['chase'] });
    b.register({ kind: 'menu', active: () => this.settingsOpen || (!this.s.travel && (this.mapOpen || this.logOpen || this.jOpen)), calmMs: MENU_CALM_MS });
    b.register({ kind: 'newday', active: () => !!this.dayCard, want: () => this.dayPending !== null, open: (now) => this.openDayCard(now), priority: BUSY_PRIORITY.newday });
    b.register({ kind: 'levelup', active: () => !!this.lvl, want: () => (this.s.rpg?.picks ?? 0) > 0, open: (now) => this.openLevelUp(now), priority: BUSY_PRIORITY.levelup });
    b.register({ kind: 'draft', active: () => false, want: () => !!this.s.draft && this.draftShown !== this.s.draft, open: () => { this.draftShown = this.s.draft; this.openJokers(); }, priority: BUSY_PRIORITY.draft });
  }

  // ---------- plumbing ----------
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  getVersion = () => this.version;
  emit() { this.version++; for (const f of this.listeners) f(); }
  saveMeta() { this.store.set(slotKey(this.slot), JSON.stringify(this.meta)); }
  private saveTips() { this.store.set(TIP_KEY, JSON.stringify([...this.tipsSeen])); }
  private later(f: () => void, ms: number) { this.clk.setTimeout(f, ms); }
  /** No menu while a ride or a night behind a door runs (its items would cut it short). */
  curMenu(): Menu | null { return inputLocked(this.s) ? null : typeof this.menu === 'function' ? this.menu() : this.menu; }
  /** Overlays from the dock pause the game; the speed buttons show ❚❚ while they're open. */
  shownSpeed() { return this.tip || this.paused() ? 0 : this.speed; }
  /** An overlay holds the clock: map, log, jokers or settings (not while travelling). */
  paused() { return this.settingsOpen || !!this.lvl || (!this.s.travel && (this.mapOpen || this.logOpen || this.jOpen)); }
  setLayout(w: number, h: number, top: number, bottom: number) {
    this.view.w = w; this.view.h = h; this.layout = { top, bottom };
  }

  // ---------- camera ----------
  /** After GO (decision 154): the close-up eases back to the normal zoom while the clock already runs. */
  private relax: { from: number; t0: number } | null = null;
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
    const want = inChase(this.s) && !this.s.result && !this.s.travel ? CHASE_ZOOM : 1;
    this.chaseZ += (want - this.chaseZ) * Math.min(1, dt / (want > this.chaseZ ? 200 : 500));
    if (Math.abs(want - this.chaseZ) < 0.002) this.chaseZ = want; // settle exactly, so cached sprites are used again
    return this.chaseZ;
  }
  /** Engagement zoom (owner, Dec 2026): standing 1, walking a touch closer, closer again when something glows in reach,
   *  and closest while you're doing something or a menu is open. Eased; the chase zoom wins when it's closer. */
  engageZ = 1;
  private engageAt = 0;
  engageWant(now: number) {
    const s = this.s, r = s.runner, Z = ENGAGE_ZOOM;
    if (!this.started || this.screen !== 'none' || s.result || s.travel || this.overview || this.breakout || r.sleep || r.hiding || this.departFx || this.arriveFx) return Z.stand;
    const cur = r.current?.action;
    if (this.curMenu() || (cur && cur.kind !== 'walk') || s.talk || r.idle) return Z.busy;
    if (this.focusTarget(now)) return Z.glow;
    if (cur || r.queue.length || this.steering) return Z.walk;
    return Z.stand;
  }
  private engageZoom(now: number) {
    const dt = Math.min(100, Math.max(0, now - this.engageAt)); this.engageAt = now;
    // Paused behind an overlay or the 📡 overview: the camera holds where it is.
    if (this.paused() || this.overview) return this.engageZ;
    const want = this.reducedMotion ? 1 : this.engageWant(now);
    this.engageZ += (want - this.engageZ) * Math.min(1, dt / (want > this.engageZ ? ENGAGE_ZOOM.inMs : ENGAGE_ZOOM.outMs));
    if (Math.abs(want - this.engageZ) < 0.002) this.engageZ = want;
    return this.engageZ;
  }
  private tw(now: number) { const e = this.engageZoom(now), c = this.chaseZoom(now); return baseTw(this.view.w, this.view.h) * ZOOMS[this.zoom % ZOOMS.length] * this.cineZoom(now) * Math.max(e, c); }
  /** The glowing thing: the nearest in reach (refreshed a few times a second, it walks the whole Nearby search). */
  private focusCache = { at: -1e9, t: null as ActTarget | null, v: -1 };
  focusTarget(now = this.frameNow): ActTarget | null {
    const c = this.focusCache;
    if (now - c.at < 150 && now >= c.at) return c.t;
    c.at = now; c.t = this.actTargets()[0] ?? null;
    return c.t;
  }
  /** The mouse over the city (web): what's under it, and whether it can be acted on from here. */
  private hoverPt: { x: number; y: number } | null = null;
  private hoverHit(): ({ kind: 'npc'; id: number } | { kind: 'hunter'; id: number } | { kind: 'rival'; id: number } | { kind: 'spot'; p: Pos; spot: string; obj?: HitObj }) & { reach: boolean } | null {
    const pt = this.hoverPt, s = this.s;
    if (!pt || !this.started || this.screen !== 'none' || s.result || s.travel || inputLocked(s)) return null;
    const scale = this.view.tw / 64, near = (xs: { id: number; x: number; y: number }[]) => xs.map((x) => ({ id: x.id, d: Math.hypot(x.x - pt.x, x.y - 14 * scale - pt.y) })).filter((x) => x.d < 22 * scale).sort((a, b) => a.d - b.d)[0];
    const h = near(drawnHunters);
    if (h) return { kind: 'hunter', id: h.id, reach: false };
    const x = near(drawnRivals);
    if (x) { const b = s.rivals?.[x.id]?.body; return { kind: 'rival', id: x.id, reach: !!b && dist(b.pos, s.runner.pos) <= SHOUT_REACH }; }
    const n = onRoof(s) ? undefined : pickPerson(s, drawnNpcs.map((x) => ({ n: s.npcs[x.id], d: Math.hypot(x.x - pt.x, x.y - 14 * scale - pt.y) })).filter((x) => x.n && x.d < 22 * scale))?.n;
    if (n) return { kind: 'npc', id: n.id, reach: dist(n.pos, s.runner.pos) <= ACT_REACH };
    // The object drawn under the pointer (its own model, not the cell it stands on), else the floor's own spot.
    const o = this.objectUnder(pt, HIT_PAD.hover * scale);
    if (o) {
      const sp = spotsNear(s, o.p).filter((x) => belongs(o, x));
      if (sp.length) return { kind: 'spot', p: o.p, spot: o.spot, obj: o, reach: Math.min(...sp.map((x) => dist(x.at, s.runner.pos))) <= ACT_REACH };
    }
    const p = this.tileAt(pt.x, pt.y);
    if (!grid(s).inBounds(p)) return null;
    const sp = spotsNear(s, p).filter((x) => !OBJECT_SPOTS.has(x.spot));
    if (!sp.length) return null;
    return { kind: 'spot', p: sp[0].at, spot: sp[0].spot, reach: Math.min(...sp.map((x) => dist(x.at, s.runner.pos))) <= ACT_REACH };
  }
  /** What you can point at from where you are (QA, Dec 2026: the object itself, not its tile): the street's props, ladders
   *  and the dead drops in sight from the street; your own roof's gear (ladder tops, cables, hatches, barrels, gardens) up there. */
  objectsHere(): HitObj[] {
    const s = this.s, R = roofs(s), up = onRoof(s);
    const list = objectsFor(staticObjects(district(s), R), up, up ? islandAt(R, s.runner.pos) : -1);
    if (!up) { const g = grid(s); for (const c of s.clues) if (c.d === s.d && dist(c.at, s.runner.pos) < 60 && g.lineOfSight(s.runner.pos, c.at)) list.push(clueObject(c.at)); }
    return list;
  }
  /** The object drawn under a screen point, within `pad` px of its outline. */
  objectUnder(pt: { x: number; y: number }, pad: number): HitObj | null { return objectAt(this.view, this.objectsHere(), pt, pad); }
  /** The outline a glowing spot gets: its object's own shape, or null for the floor (a cell outline). */
  private shapeOf(ref: ObjRef | undefined): { x: number; y: number }[][] | undefined {
    if (!ref) return undefined;
    const o = findObject(this.objectsHere(), ref, this.s.clues.filter((c) => c.d === this.s.d).map((c) => c.at));
    return o ? silhouette(this.view, o) : undefined;
  }
  /** The tile under a screen point on your own level (decision 174): roof tops while you're up there (the front-most roof
   *  drawn at that point), the street otherwise. Ladders are the only way between the two. */
  tileAt(sx: number, sy: number): Pos {
    const s = this.s, v = this.view, at = (h: number) => { const c = toCell(v, sx, sy + h * v.tw * 0.2); return { x: Math.floor(c.x * SCALE), y: Math.floor(c.y * SCALE) }; };
    if (!onRoof(s)) return at(0);
    const R = roofs(s);
    for (let h = 9; h >= 1; h--) { const p = at(h); if (storeysAt(R, p) === h) return p; }
    return at(Math.max(1, storeysAt(R, s.runner.pos)));
  }
  /** Where the runner stands on screen, lifted onto the roof while up there. */
  private meOnScreen() {
    const s = this.s, me = tileToCell(s.runner.pos), ms = toScreen(this.view, me.x, me.y);
    return onRoof(s) ? { x: ms.x, y: ms.y - storeysAt(roofs(s), s.runner.pos) * this.view.tw * 0.2 } : ms;
  }
  /** The pointer moved over the city (null: it left). Returns the tooltip for what's under it, and whether it's pressable. */
  hover(pt: { x: number; y: number } | null): { tip: string | null; pointer: boolean } {
    this.hoverPt = pt;
    const h = this.hoverHit();
    if (!h) return { tip: null, pointer: false };
    // Hunters and the crew glow but say nothing (owner): you read them, you don't use them.
    if (h.kind === 'hunter') return { tip: null, pointer: false };
    if (h.kind === 'rival') return { tip: null, pointer: h.reach };
    if (h.kind === 'npc') {
      const n = this.s.npcs[h.id];
      const who = n.staff ? (n.staff.job === 'barista' ? t('Barista') : t('Server')) : LOOK[n.role][1].replace(/ \(.*\)/, '');
      return { tip: `${tier(this.s, n) > 0 ? t('Keep chatting') : t('Chat')} · ${who}${h.reach ? '' : t(' (walk over)')}`, pointer: true };
    }
    const title = (SPOT_TITLE[h.spot] ?? t('✋ Here')).split(' ').slice(1).join(' ');
    const pr = this.primaryOf({ kind: 'spot', p: h.p, spot: h.spot, ref: h.obj, icon: '', label: title, d: 0, rank: 0 });
    return { tip: pr ? `${pr.text} · ${title}${pr.locked ? ` (${pr.locked})` : h.reach ? '' : t(' (walk over)')}` : title, pointer: true };
  }
  /** Everything that glows this frame. */
  private glowsNow(now: number): Glow[] {
    const s = this.s, out: Glow[] = [];
    if (!this.started || this.screen !== 'none' || s.result || s.travel || inputLocked(s) || this.overview) return out;
    const W = NEON.rim;
    const m = this.curMenu();
    // The Nearby chooser lights the thing the highlight is on; otherwise the nearest thing in reach glows.
    const tm = m?.title === t('✋ Nearby') ? this.nearbyList[Math.min(this.menuSel, this.nearbyList.length - 1)] ?? null : this.focusTarget(now);
    if (tm && tm.kind !== 'hunter') out.push(tm.kind === 'npc' ? { kind: 'npc', id: tm.id, col: W, k: 0.9 } : { kind: 'spot', p: tm.p, shape: this.shapeOf(tm.ref), col: W, k: 0.9 });
    const h = this.hoverHit();
    if (h) {
      if (h.kind === 'hunter') out.push({ kind: 'hunter', id: h.id, col: NEON.danger, k: 1 });
      else if (h.kind === 'rival') { const x = s.rivals?.[h.id]; if (x) out.push({ kind: 'rival', id: h.id, col: rivalColour(x), k: h.reach ? 1 : 0.5 }); }
      else if (h.kind === 'npc') out.push({ kind: 'npc', id: h.id, col: W, k: h.reach ? 1 : 0.45 });
      else out.push({ kind: 'spot', p: h.p, shape: h.obj ? silhouette(this.view, h.obj) : undefined, col: W, k: h.reach ? 1 : 0.45 });
    }
    // The open backdoor has no menu (you walk through it): it glows green once you're close, so it reads as the way out.
    if (canEscape(s) && dist(s.runner.pos, s.exit.at) < 12) out.push({ kind: 'spot', p: s.exit.at, col: '#3ddc84', k: 1 });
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
  clearPin() { if (this.gpsPin) { this.gpsPin = null; this.emit(); } }
  /** Where the waypoint's route ends in the district you're in: the street tile at the pin, or the road out toward it. */
  pinHere(): Pos | null { return this.pinShown()?.walk ?? null; }
  /** The waypoint as the street shows it: the exact spot (`at`, null on the way out of another district) and where the
   *  route there ends (`walk`). */
  pinShown(): { at: Pos | null; walk: Pos } | null {
    const p = this.gpsPin, s = this.s;
    if (!p || s.travel) return null;
    if (p.d === s.d) return { at: p.at, walk: p.walk };
    // The road sign that gets you there soonest: fewest districts to cross, then the shortest walk (gpsRoute).
    const road = roadToward(s.d, s.runner.pos, p.d, p.walk);
    if (!road) return null;
    // The goal sits a cell before the sign on your way there, not under it (owner, Dec 2026). Re-planned as you move,
    // and held once you're within a cell of the road out so it doesn't slide along with you.
    const key = `${s.d}|${road.side}${road.lane}`, pos = s.runner.pos, c = this.outStop;
    if (!c || c.key !== key || (dist(pos, c.from) >= 4 && dist(pos, road.at) > STOP_BACK + 2)) {
      this.outStop = { key, from: { ...pos }, stop: stopBefore(grid(s).path(pos, road.at), road.at) };
    }
    return { at: null, walk: this.outStop!.stop };
  }
  /** The GPS stop before the road sign on the way out, and where you stood when it was planned. */
  private outStop: { key: string; from: Pos; stop: Pos } | null = null;
  private checkPin() {
    const p = this.gpsPin, s = this.s;
    if (p && p.d === s.d && !s.travel && dist(p.walk, s.runner.pos) < 3) { this.gpsPin = null; sfx.sfx('toast'); this.emit(); }
  }
  /** What the Nearby chooser lists, in its order (its highlight lights that thing in the city). */
  private nearbyList: ActTarget[] = [];

  // ---------- actions from the HUD ----------
  setSpeed(i: number) { this.speed = i; sfx.sfx('speed'); this.emit(); }
  stop() { if (inputLocked(this.s)) return; cancel(this.s, 0); this.emit(); }
  approach(to: Pos) { const p = grid(this.s).nearestWalkable(to); queue(this.s, { kind: 'walk', to: p }); this.mark(p); if (this.speed === 0) this.speed = 1; }
  private mark(p: Pos) { this.waypoints = [...this.waypoints.filter((w) => w.pos.x !== p.x || w.pos.y !== p.y), { pos: p, until: this.clk.now() + WAYPOINT_MS }].slice(-4); }
  /** Live waypoints: under 3 s old, or still where the hero is walking to. */
  liveWaypoints(now: number): Pos[] {
    const ends = [this.s.runner.current?.action, ...this.s.runner.queue].map((a) => (a && 'to' in a ? (a as { to: Pos }).to : null));
    this.waypoints = this.waypoints.filter((w) => now < w.until || ends.some((e) => e && e.x === w.pos.x && e.y === w.pos.y));
    return this.waypoints.map((w) => w.pos);
  }
  openJokers() {
    sfx.sfx('cards');
    if (this.jOpen || this.lvl || inputLocked(this.s) || this.s.result) return;
    this.jOpen = true; this.menu = null;
    this.jSel = this.s.draft ? { kind: 'draft', i: 0 } : this.s.jokers.length ? { kind: 'hand', i: 0 } : null;
    this.emit();
  }
  closeJokers() { if (!this.jOpen) return; this.jOpen = false; this.jSel = null; if (this.speed === 0) this.speed = 1; this.emit(); }
  /** The screen has room for a busy screen (a level-up, the joker draft, the new-day card): in a run, on foot, nothing
   *  else mid-beat (a tip, a cut-scene, a trip, the catch). What's going on in the street is the busy queue's part. */
  stageFree() {
    const s = this.s;
    return this.started && !s.result && !s.travel && !inputLocked(s) && this.screen === 'none' && !this.overview && !this.breakout && !this.cine
      && !this.departFx && !this.arriveFx && !this.tip && !this.flags.ending && !this.flags.deploying;
  }
  /** A level-up can take the screen now (decision 171): room on screen and its turn in the busy queue. Until then it
   *  waits as a pick in the bank and a LEVEL pop. */
  private levelReady() {
    this.busy.track(this.frameNow);
    return this.stageFree() && this.busy.next(this.frameNow) === 'levelup';
  }
  /** Opens the level-up screen for the oldest banked pick (decision 171): the run pauses and the burst plays; anything
   *  else open (jokers, map, log, a menu) gives way. `next` is a queued pick right after the last: a shorter burst. */
  private openLevelUp(now: number, next = false) {
    const rp = this.s.rpg;
    if (!rp || rp.picks <= 0) return;
    const q = this.lvlQueue.shift() ?? { level: rp.level, bonus: false };
    this.jOpen = false; this.jSel = null; this.mapOpen = false; this.logOpen = false; this.menu = null;
    const ms = this.reducedMotion ? 0 : next ? LEVEL_NEXT_MS : LEVEL_BURST_MS;
    this.lvl = { id: this.uid++, ...q, at: now, ms, phase: ms ? 'burst' : 'pick', left: rp.picks - 1 };
    this.lvlSel = 0;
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
  selectSkill(i: number) { if (this.lvl && this.lvlSel !== i) { this.lvlSel = i; sfx.tick(0.8); this.emit(); } }
  /** Take one of the three skills a level-up offers (decision 170). The next banked pick follows at once; after the
   *  last, the run carries on. */
  takeSkill(i: number) {
    if (this.lvl && this.lvl.phase !== 'pick') return;
    const o = pickSkill(this.s, i);
    if (!o) return;
    sfx.pickup(6 + o.rarity * 3); sfx.chime(o.rarity >= 2 ? [784, 988, 1175, 1568, 1976] : [784, 1175, 1568]); sfx.buzz(o.rarity >= 2 ? [30, 40, 60] : 20);
    this.pulseFx(o.rarity >= 3 ? 'gold' : o.rarity >= 1 ? 'joker' : 'good');
    // An epic or legendary one-of-a-kind implant changes the game: it gets the big headline once the screen closes.
    const k = IMPLANTS[o.key];
    if (k.tier && o.rarity >= 2) { this.beatCard('implant', t('{0} {1} online', RARITY[o.rarity].name, CAT.skill.one), k.name.toUpperCase(), k.text(1)); sfx.slam(); sfx.buzz([40, 30, 80]); }
    if (this.lvl) {
      this.lvl = null;
      if (skillOffer(this.s) && this.levelReady()) this.openLevelUp(this.frameNow, true);
      else if (this.speed === 0) this.speed = 1;
    }
    this.emit();
  }
  toggleJokers() { if (this.jOpen) this.closeJokers(); else this.openJokers(); }
  selectJoker(kind: 'hand' | 'draft', i: number) { this.jSel = { kind, i }; sfx.tick(0.8); this.emit(); }
  confirmJoker() {
    const sel = this.jSel, s = this.s;
    if (!sel) return;
    // Taking a new joker closes the menu; the joker button glows a moment to show where it went (playtest feedback).
    if (sel.kind === 'draft' && s.draft) {
      pickJoker(s, s.draft[sel.i]);
      this.jokerTook = Date.now();
      this.closeJokers();
      return;
    }
    const j = s.jokers[sel.i];
    useJoker(s, sel.i);
    this.closeJokers();
    // The smoke bomb goes off on the street (decision 175): its pop and hiss, a hit in the hand and the pad.
    if (j === 'smoke' && s.smoke?.at(-1)?.t === s.t) { sfx.smokeBomb(); sfx.buzz([45, 30, 18]); rumble(260, 0.8); }
    if (j === 'reveal' && revealing(s)) { this.overview = { phase: 'out', t0: this.frameNow, kind: 'radio' }; this.menu = null; sfx.whoosh(1.2); this.emit(); }
  }
  /** Continue from the 📡 overview: fly back in, then the clock runs again. */
  endOverview() {
    if (!this.overview || this.overview.phase === 'in') return;
    this.overview = { phase: 'in', t0: this.frameNow, kind: this.overview.kind };
    sfx.sfx('tap'); sfx.whoosh(0.8);
    this.emit();
  }
  toggleLog() { if (this.lvl) return; sfx.sfx('paper'); this.logOpen = !this.logOpen; this.unread = 0; this.mapOpen = false; this.emit(); }
  closeLog() { this.logOpen = false; this.emit(); }
  toggleMap() { if (this.lvl) return; sfx.sfx('paper'); this.mapOpen = !this.mapOpen; this.logOpen = false; this.emit(); }
  closeMap() { if (!this.s.travel) { this.mapOpen = false; this.emit(); } }
  closeMenu() { this.menu = null; sfx.sfx('close'); this.emit(); }
  pickItem(it: MenuItem) {
    if (it.locked) { sfx.sfx('locked'); return; }
    // Already doing it: a second tap must not restart it.
    if (it.progress != null) { sfx.buzz(8); return; }
    sfx.sfx('tap');
    it.run();
    if (!it.keepOpen) { this.menu = null; if (this.speed === 0) this.speed = 1; }
    this.emit();
  }
  /** Android's back button (the browser build has none): closes the top overlay, then pauses the run.
   *  Returns false when there's nothing to close, so the system can leave the app. */
  back(): boolean {
    if (this.aliasDraft !== null) { this.cancelAlias(); return true; }
    if (this.screen === 'intro') { this.introDone(); return true; }
    if (this.screen === 'breakout' || this.breakout) { this.breakoutSkip(); return true; }
    if (this.screen === 'slots') { this.closeSlots(); return true; }
    if (this.boardOpen) { this.closeBoard(); return true; }
    if (this.settingsOpen) { this.closeSettings(); return true; }
    if (this.screen !== 'none' || !this.started || this.s.result) return false;
    if (this.overview) { this.endOverview(); return true; }
    if (this.tip) { this.dismissTip(); return true; }
    // The level-up waits for its pick: back only skips the burst and the spin.
    if (this.lvl) { this.skipLevelBurst(); return true; }
    if (this.jOpen) { this.closeJokers(); return true; }
    if (this.curMenu()) { this.closeMenu(); return true; }
    if (this.logOpen) { this.closeLog(); return true; }
    if (this.mapOpen && !this.s.travel) { this.closeMap(); return true; }
    if (this.speed !== 0) { this.setSpeed(0); return true; }
    return false;
  }
  toggleMusic() { sfx.unlock(); const v = sfx.toggleMusic(); this.emit(); return v; }
  /** Turning sound on plays a test blip, so you hear that it worked. */
  toggleSound() { sfx.unlock(); const v = sfx.toggleSound(); if (v) setTimeout(() => sfx.sfx('toast'), 80); this.emit(); return v; }
  toggleVibrate() { const v = sfx.toggleVibrate(); this.emit(); return v; }

  // ---------- hints ----------
  hint(): string {
    const s = this.s, r = s.runner;
    if (r.look === 'hacker') return t('They have your photo. Borrow a local\'s look 🪞');
    if (r.needs.thirst < 30) return t('Water: a ⛲ fountain or a friendly local');
    if (r.needs.hunger < 30) return t('Food: a friendly local or a 🗑️ bin');
    const h = hour(s.t);
    if ((h >= 21 || h < 6) && r.needs.energy < 60) return t('Bed: a 🛏️ shelter, a 🪑 bench or a friend\'s couch');
    if (r.clues < CLUES && rumoured(s, s.d)) return t('📶 Signal close. Sweep the area');
    if (r.clues < CLUES && s.clues.some((c) => c.known)) return t('No signal here. Check the 🗺️ map');
    if (r.clues < CLUES) return t('Find a lead: a 📌 board, a chat, ☕ café gossip');
    if (s.exit.d !== s.d) return t('Get to {0} by {1}', CITY[s.exit.d].name, exitAt());
    return exitOpen(s) ? t('The backdoor is open. Walk through 🚪') : t('Hold out till {0} 🚪', exitAt());
  }
  /** What you're doing right now, for the dock line. */
  doing(): { icon: string; label: string; idle: boolean; stoppable: boolean } {
    const s = this.s, r = s.runner, a = r.queue[0], gl = gpsGoal(s);
    const label = s.travel ? t('Travelling to {0}', CITY[s.travel.to].name)
      : s.escort && !a ? (s.escort.lift !== undefined ? t('Following them to the car') : s.escort.npc === null ? t('Heading to the safehouse') : t('Following them home'))
        : r.hiding && !a ? (r.peek != null ? t('Peeking out of a dumpster') : t('Hiding in a dumpster'))
          : r.idle && !a ? VERB_LABEL[r.idle.verb] ?? t('Resting')
          : r.sleep ? (r.sleep.quality === 'couch' ? t('Sleeping on a couch') : t('Sleeping rough'))
            : !a && gl && !gl.live ? (gl.npc === null ? t('Safehouse on your GPS') : (gl.lift !== undefined ? t('{0}\'s car is waiting', s.npcs[gl.npc].name) : t('{0} is waiting', s.npcs[gl.npc].name)))
            : !a ? this.hint()
              : a.kind === 'walk' ? t('Walking') : a.kind === 'lift' ? VERB_LABEL.pick : a.kind === 'npc' ? `${VERB_LABEL[a.verb]} (${s.npcs[a.npc] ? LOOK[s.npcs[a.npc].role][1].replace(/ \(.*\)/, '') : ''})` : (a as SpotOption).label ?? VERB_LABEL[a.verb];
    const icon = s.travel ? '🧭' : s.escort && !a ? (s.escort.lift !== undefined ? '🚗' : s.escort.npc === null ? '🏠' : '🛋️') : r.hiding && !a ? '🫣' : r.idle && !a ? VERB_ICON[r.idle.verb] : r.sleep ? '💤' : !a && gl && !gl.live ? '📍' : !a ? '👆' : a.kind === 'walk' ? '👣' : VERB_ICON[a.verb];
    return { icon, label, idle: !a && !r.sleep && !r.hiding && !r.idle && !s.travel, stoppable: !!(a || r.sleep || r.hiding || r.idle) && !inputLocked(s) };
  }

  /** Where a menu action stands: running (0..1 done, in 2% steps), on the way (0), or not picked (null). */
  progressOf(match: (a: Action) => boolean): number | null {
    const r = this.s.runner;
    if (r.current && match(r.current.action)) { const ca = r.current.action, tot = ca.kind === 'walk' ? 1 : DURATION[ca.verb] || 1; return Math.round(Math.min(1, Math.max(0, 1 - r.current.left / tot)) * 50) / 50; }
    if (r.queue[0] && match(r.queue[0])) return 0;
    return null;
  }

  /** The status card a controller has up while you talk (LB / RB step through them; past either end puts it away). */
  talkCard: TalkStat | null = null;
  stepTalkCard(step: 1 | -1) {
    const i = this.talkCard ? TALK_STATS.indexOf(this.talkCard) + step : step > 0 ? 0 : TALK_STATS.length - 1;
    this.talkCard = TALK_STATS[i] ?? null;
    sfx.sfx('tap'); this.emit();
  }

  // ---------- input ----------
  npcMenu(id: number) {
    const s = this.s;
    this.menuSel = 0;
    this.talkCard = null;
    this.knowTip('npc');
    this.approach(s.npcs[id].pos);
    this.menu = () => {
      const n = s.npcs[id];
      if (!n) return null;
      const m = mood(s, n), tm = tier(s, n), verbs = npcVerbs(s, n);
      // Only what they can do for you right now (playtest feedback): no greyed-out "No food left" rows.
      const can = (verb: NpcVerb) => !(verb === 'copy' && s.runner.look === n.role) && !((verb === 'food' || verb === 'water' || verb === 'couch') && n.stock[verb] <= 0);
      const items: MenuItem[] = verbs.filter(can).map((verb: NpcVerb) => verb === 'lift'
        ? { icon: VERB_ICON.lift, label: VERB_LABEL.lift, keepOpen: true, run: () => this.liftMenu(id) }
        : { icon: VERB_ICON[verb], label: (verb === 'chat' && tm > 0 ? t('Keep chatting') : `${VERB_LABEL[verb]}${verb === 'food' || verb === 'water' ? ` (${n.stock[verb]})` : ''}`) + (verb === 'chat' && this.busy.blocker('chat') ? ` · ${NO_CHAT_IN_CHASE}` : ''), locked: verb === 'chat' && !!this.busy.blocker('chat'), keepOpen: verb !== 'couch', progress: this.progressOf((a) => a.kind === 'npc' && a.npc === id && a.verb === verb), run: () => queue(s, { kind: 'npc', npc: id, verb }) });
      const next = TIERS[tm + 1];
      if (tm === 0 && next && next.verbs.length && !n.fixer) items.push({ icon: '🔒', label: t('Chat first'), locked: true, run: () => {} });
      if (tm > 0) items.push({ icon: '👋', label: t('Say bye'), run: () => endTalk(s) });
      // Their mood reads only after you've watched them for a moment (or you're already talking).
      const known = tm > 0 || moodKnown(s.d, id, this.drawNow);
      const status = talkStatus(s, n, known), pat = status.patience;
      return {
        at: () => s.npcs[id].pos,
        title: n.fixer ? t('🕶️ Fixer') : `${known ? `${MOOD_ICON[m]} ` : ''}${n.staff ? (n.staff.job === 'barista' ? t('☕ Barista') : t('☕ Server')) : LOOK[n.role][1]}`,
        // The plain line (screen readers, logs); the dock draws `talk` as meters instead.
        sub: `${TIERS[tm].name}${n.affinity ? t(' · ♥ {0} of 3', status.heart) : ''}${pat && !pat.endless ? t(' · patience {0} of {1}', pat.left, pat.max) : ''}${known ? ` · ${m}` : ''}`,
        talk: { npc: id, status },
        items,
      };
    };
  }
  liftMenu(id: number) {
    const s = this.s;
    this.menu = {
      at: () => s.npcs[id].pos, title: t('🚗 Where to?'), sub: t('{0} min ride', TRAVEL_MIN.lift),
      items: CITY.filter((c) => c.id !== s.d).map((c) => ({ icon: c.icon, label: c.name, run: () => queue(s, { kind: 'npc', npc: id, verb: 'lift', dest: c.id }) })),
    };
  }
  uselessNow(verb: string): string | null {
    const r = this.s.runner;
    if (['drink', 'tap', 'restroom', 'sink', 'order'].includes(verb) && r.needs.thirst >= 99) return t('Not thirsty');
  if (['sit', 'relax', 'browse'].includes(verb) && r.idle) return t('Already resting');
    if (['search', 'leftovers', 'soup'].includes(verb) && r.needs.hunger >= 99) return t('Not hungry');
    if (['sleep', 'nap', 'bed'].includes(verb) && r.sleep) return t('Asleep');
    if (['sleep', 'nap', 'bed'].includes(verb) && this.busy.blocker('sleep')) return t(NO_CHAT_IN_CHASE);
    if (verb === 'hide' && r.hiding) return t('Hiding');
    return null;
  }
  /** A tap on the map (screen coordinates inside the game view). */
  tap(sx: number, sy: number) {
    const s = this.s;
    if (s.result || s.travel || !this.started) return;
    // A double tap runs there (decision 170).
    const tapNow = this.clk.now();
    this.sprintTap = tapNow - this.lastTapAt < 340;
    this.lastTapAt = tapNow;
    if (this.overview) { this.endOverview(); return; }
    if (this.tip) { this.dismissTip(); return; }
    // A night behind a door runs till morning (owner, Dec 2026): a tap only reminds you.
    if (inputLocked(s)) {
      const now = this.frameNow;
      if (now - this.lockToastAt > 2500) { this.lockToastAt = now; s.toasts.push({ t: s.t, text: t('💤 Safe till morning. You get up on your own.') }); this.emit(); }
      return;
    }
    this.menu = null;
    const g = rgrid(s), view = this.view;
    const scale = view.tw / 64;
    // Your own hero: everything within reach (the same as Act), when there's more than one thing to pick from.
    const ms = this.meOnScreen();
    if (Math.hypot(ms.x - sx, ms.y - 14 * scale - sy) < 18 * scale && this.actTargets().length > 1 && this.actNearby()) { sfx.sfx('tap'); this.emit(); return; }
    // One of the crew: a shout, if they're in earshot (no menu, no walk).
    const crew = drawnRivals.map((x) => ({ id: x.id, d: Math.hypot(x.x - sx, x.y - 14 * scale - sy) })).filter((x) => x.d < 22 * scale).sort((a, b) => a.d - b.d)[0];
    if (crew && this.shout(crew.id)) return;
    // People first: tap near their body where they are drawn this frame (decision 73). In a knot of people, the most loyal.
    const hit = pickPerson(s, (onRoof(s) ? [] : drawnNpcs)
      .map((x) => ({ n: s.npcs[x.id], d: Math.hypot(x.x - sx, x.y - 14 * scale - sy) }))
      .filter((x) => x.n && x.d < 22 * scale));
    // A goal waiting on your GPS (decision 138): tap its pin, or the friend waiting there, and you walk on together.
    const goal = gpsGoal(s);
    if (goal && !goal.live) {
      const gc = tileToCell(goal.at), gp = toScreen(view, gc.x, gc.y);
      if ((hit && hit.n.id === goal.npc) || Math.hypot(gp.x - sx, gp.y - view.tw * 0.3 - sy) < Math.max(26, 30 * scale)) {
        queue(s, { kind: 'walk', to: goal.at }); this.mark(goal.at); if (this.speed === 0) this.speed = 1;
        sfx.sfx('tap'); this.emit(); return;
      }
    }
    if (hit) { this.npcMenu(hit.n.id); this.emit(); return; }
    // The object drawn where you tapped (QA, Dec 2026): a ladder's rails, a bin's body, a booth's glass, not the cell below.
    const obj = this.objectUnder({ x: sx, y: sy }, HIT_PAD.tap * scale);
    const p = this.tileAt(sx, sy);
    if (!g.inBounds(p) && !obj) return;
    // In a dumpster (decision 173): tap the dumpster for its menu (search from inside); tap anywhere else to peek over the
    // edge facing it; tap that way again to climb out and go there.
    const rb = s.runner.hiding ? s.runner.bin : null;
    if (rb) {
      const bc = cellOf(rb), oc = obj?.spot === 'bin' ? cellOf(obj.p) : null;
      if (oc && oc.x === bc.x && oc.y === bc.y) { this.spotMenu(rb, false); sfx.sfx('tap'); this.emit(); return; }
      const side = binSide({ x: p.x - rb.x, y: p.y - rb.y });
      if (s.runner.peek !== side) { peek(s, side); sfx.sfx('tap'); this.emit(); return; }
      climbOut(s, side);
    }
    if (obj && this.spotMenu(obj.p, true, obj)) { this.emit(); return; }
    if (!g.inBounds(p)) return;
    // A gap between roofs: run at it and leap, no menu, like a fence (owner, Dec 2026). The roof itself only opens its
    // floor menu (sleep up here) when you tap where you stand; anywhere else on the roofs you walk there, leaping the gaps
    // on the way.
    const leap = leapAt(s, p);
    if (leap) { queue(s, { kind: 'spot', ...leap }); this.mark(leap.land!); if (this.speed === 0) this.speed = 1; this.emit(); return; }
    if ((!onRoof(s) || dist(p, s.runner.pos) < LEAP_TAP) && this.spotMenu(p, true, 'floor')) { this.emit(); return; }
    // A fence: run into it and hop over, no menu (owner, Dec 2026).
    const hop = onRoof(s) ? null : fenceHop(s, cellOf(p));
    if (hop) { queue(s, { kind: 'spot', ...hop }); this.mark(hop.land!); if (this.speed === 0) this.speed = 1; this.emit(); return; }
    if (g.walkable(p)) {
      queue(s, { kind: 'walk', to: p }); this.mark(p);
      if (this.speed === 0) this.speed = 1;
    }
    this.emit();
  }

  /** Opens the live menu for the spot at tile p and walks there (unless `walk` is false). False when nothing is there.
   *  `only`: just that object's choices; 'floor': only what the floor itself offers (a tap on the ground never opens the
   *  ladder or bin that stands on or next to it: you point at the object for that). */
  spotMenu(p: Pos, walk = true, only?: ObjRef | 'floor'): boolean {
    const s = this.s, keep = (x: SpotOption) => (!only ? true : only === 'floor' ? !OBJECT_SPOTS.has(x.spot) && x.verb !== 'leap' : belongs(only, x));
    const sp = spotsNear(s, p).filter(keep);
    if (!sp.length) return false;
    this.menuSel = 0;
    {
      const at = sp[0].at, title = SPOT_TITLE[sp[0].spot], d0 = s.d;
      sp.forEach((x) => this.knowTip(SPOT_TIP[x.spot]));
      if (walk && !s.runner.hiding) this.approach(at);
      // A live menu (decision 77): stays open while anything here is still worth doing.
      this.menu = () => {
        if (s.d !== d0 || s.travel) return null;
        const items: MenuItem[] = spotsNear(s, p).filter(keep).map((x) => {
          const useless = this.uselessNow(x.verb);
          return {
            icon: x.label ? x.label.split(' ')[0] : VERB_ICON[x.verb],
            label: (x.label ? x.label.split(' ').slice(1).join(' ') : VERB_LABEL[x.verb]) + (x.wait ? ` · ${x.why ?? `⏳ ${x.wait >= 60 ? `${Math.ceil(x.wait / 60)}h` : `${Math.ceil(x.wait)}m`}`}` : useless ? ` · ${useless}` : ''),
            locked: !!x.wait || !!useless,
            keepOpen: !['go', 'leave', 'pickup', 'sit', 'relax', 'browse'].includes(x.verb),
            progress: this.progressOf((a) => a.kind === 'spot' && a.verb === x.verb && dist(a.at, x.at) < 1),
            run: () => queue(s, { kind: 'spot', ...x } as Action),
          };
        });
        // From inside (decision 173): climb out over the edge you peek over (or the street side).
        if (s.runner.hiding && s.runner.bin && cellOf(s.runner.bin).x === cellOf(at).x && cellOf(s.runner.bin).y === cellOf(at).y) items.push({ icon: '🚶', label: t('Climb out'), keepOpen: false, run: () => climbOut(s) });
        const busyHere = s.runner.queue.some((q) => q.kind === 'spot' && dist(q.at, at) < 6);
        if (!items.some((i) => !i.locked) && !busyHere) return null;
        return { at: () => at, title, items };
      };
      return true;
    }
  }

  // ---------- settings ----------
  openSettings() { sfx.sfx('tap'); this.settingsOpen = true; this.menu = null; this.emit(); }
  closeSettings() { if (!this.settingsOpen) return; sfx.sfx('close'); this.settingsOpen = false; this.emit(); }
  setControls(c: Controls) {
    if (this.settings.controls === c) return;
    this.input.setLayout(c);
    this.settings = { ...this.settings, controls: c, mode: this.input.mode };
    this.store.set(SETTINGS_KEY, JSON.stringify(this.settings));
    sfx.tick(0.8); this.emit();
  }
  /** German or English (i18n.ts): every screen, card and line switches at once, and the choice is remembered. */
  setLanguage(l: Lang) {
    if (this.settings.lang === l || !LANGS.includes(l)) return;
    this.settings = { ...this.settings, lang: l };
    setLang(l);
    this.store.set(SETTINGS_KEY, JSON.stringify(this.settings));
    sfx.tick(0.8); this.emit();
  }
  /** Interface size: applies at once (the settings sheet is its own live preview) and persists. */
  setUiSize(v: number) {
    if (!Number.isFinite(v)) return;
    const k = snapUi(v);
    if (this.settings.ui === k) return;
    this.settings = { ...this.settings, ui: k };
    this.store.set(SETTINGS_KEY, JSON.stringify(this.settings));
    sfx.tick(0.8); this.emit();
  }

  // ---------- thumb sticks and controllers ----------
  private steering = false;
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
    this.held = dx || dy ? { x: dx, y: dy, raw } : null;
    let m = Math.hypot(dx, dy);
    if (raw) this.sprintStick = m >= 0.97;
    if (raw && m > 0) {
      // Radial dead zone, rescaled so the push grows smoothly from zero at its edge.
      const k = m < STEER.dead ? 0 : Math.min(1, (m - STEER.dead) / (1 - STEER.dead));
      dx = (dx / m) * k; dy = (dy / m) * k; m = k;
    }
    if (m <= 0 || !this.canSteer()) { this.letGo(); return; }
    if (this.tip) this.dismissTip();
    // Screen direction to ground direction: the isometric view squashes the ground, so the same screen angle is another
    // angle in tiles. Mapped exactly, the hero walks along the line your thumb points on screen.
    const v = this.view, o = toCell(v, 0, 0), q = toCell(v, dx * 100, dy * 100);
    const wx = q.x - o.x, wy = q.y - o.y, wm = Math.hypot(wx, wy), k = Math.min(1, m);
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
    drive(this.s, { x: (wx / wm) * k, y: (wy / wm) * k });
    if (!this.steering) {
      this.steering = true;
      if (this.menu && !this.padUsed) this.menu = null;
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
  private letGo() {
    this.peekPush = null;
    if (!this.steering) return;
    this.steering = false;
    drive(this.s, null);
    this.emit();
  }
  /** Everything within reach to act on, nearest first (held steady by orderNearby), at most ACT_MAX: people in sight, and
   *  each kind of spot once (a café's many cells are one thing). Fences, roof gaps and roads out aren't here: you run into them. */
  actTargets(): ActTarget[] {
    const s = this.s, r = s.runner;
    if (!this.started || s.result || inputLocked(s)) return [];
    const out: ActTarget[] = [];
    const g = grid(s);
    for (const n of onRoof(s) ? [] : s.npcs) {
      if (!n || npcInBed(s, n)) continue;
      const d = dist(n.pos, r.pos);
      if (d > ACT_REACH || !g.lineOfSight(r.pos, n.pos)) continue;
      out.push({ kind: 'npc', id: n.id, icon: n.staff ? '☕' : LOOK[n.role][0], label: n.staff ? (n.staff.job === 'barista' ? t('Barista') : t('Server')) : LOOK[n.role][1].replace(/ \(.*\)/, ''), d, rank: ACT_RANK.npc });
    }
    // Nearest people only, each with the way to them on screen and a ♥ for friends, so two "Local"s can be told apart.
    // Your closest friend in reach always makes the cut, even behind three strangers.
    const tie = (tm: ActTarget) => bond(s, s.npcs[(tm as { id: number }).id]);
    out.sort((a, b) => a.d - b.d);
    const pal = out.reduce<ActTarget | null>((b, tm) => (tie(tm) > (b ? tie(b) : 0) ? tm : b), null);
    out.splice(ACT_PEOPLE);
    if (pal && !out.includes(pal)) out.splice(ACT_PEOPLE - 1, 1, pal);
    const me = this.meOnScreen();
    for (const tm of out) {
      const n = s.npcs[(tm as { id: number }).id], c = tileToCell(n.pos), sc = toScreen(this.view, c.x, c.y);
      const k = Math.round(Math.atan2(sc.y - me.y, sc.x - me.x) / (Math.PI / 4));
      tm.label = `${tm.label} ${ARROWS[(k + 8) % 8]}${n.affinity ? ` ${'♥'.repeat(Math.min(3, n.affinity))}` : ''}`;
    }
    const spots = new Map<string, ActTarget>();
    const here = { x: Math.floor(r.pos.x / SCALE), y: Math.floor(r.pos.y / SCALE) }, inRoom = INDOOR.has(g.rows[here.y]?.[here.x] as Cell);
    for (let cy = here.y - 2; cy <= here.y + 2; cy++) for (let cx = here.x - 2; cx <= here.x + 2; cx++) {
      const p = { x: cx * SCALE + SCALE / 2, y: cy * SCALE + SCALE / 2 };
      if (!g.inBounds(p)) continue;
      // A room's things only from inside it or at its door, and inside a room only its own: never through a wall (decision 137).
      if (INDOOR.has(g.rows[cy][cx] as Cell) ? !roomInReach(g, { x: cx, y: cy }, r.pos) : inRoom) continue;
      // A spot whose every choice is on cooldown opens nothing, so it isn't offered.
      // A gap between roofs isn't here either: like a fence, you run at it or tap it and leap (owner, Dec 2026).
      const sp = spotsNear(s, p).filter((x) => !x.wait && x.verb !== 'leap');
      if (!sp.length) continue;
      // Each object on its own (QA, Dec 2026): a ladder next to a bin is two things, and each glows as itself, not as the
      // cell it was found from. The floor's own spots (park, room, roof) stay the cell's.
      const things = new Map<string, { ref?: ObjRef; d: number }>();
      for (const x of sp) {
        const ref = OBJECT_SPOTS.has(x.spot) ? refOf(x, p) : undefined, k = ref ? `${x.spot}:${ref.dest ?? `${ref.p.x},${ref.p.y}`}` : x.spot, d = dist(x.at, r.pos), was = things.get(k);
        if (!was || d < was.d) things.set(k, { ref, d });
      }
      for (const [k, { ref, d }] of things) {
        if (d > ACT_REACH) continue;
        const kind = k.split(':')[0], tm = SPOT_TITLE[kind] ?? t('✋ Here'), label = tm.split(' ').slice(1).join(' '), was = spots.get(kind);
        if (!was || d < was.d) spots.set(kind, { kind: 'spot', p: ref?.p ?? p, spot: kind, ref, icon: tm.split(' ')[0], label, d, rank: ACT_RANK[kind] ?? 99 });
      }
    }
    out.push(...spots.values());
    const el = liftable(s);
    if (el && g.lineOfSight(r.pos, el.pos)) out.push({ kind: 'hunter', id: el.id, icon: '🪪', label: t('{0}\'s keycard', el.name), d: dist(el.pos, r.pos), rank: 0 });
    const key = (tm: ActTarget) => (tm.kind === 'npc' ? `npc:${tm.id}` : tm.kind === 'hunter' ? `hunter:${tm.id}` : `spot:${tm.label}`);
    const prev = this.actPrev && dist(this.actPrev.at, r.pos) <= 3 ? this.actPrev.keys : [];
    const ts = orderNearby(out.map((tm) => ({ t: tm, key: key(tm), d: tm.d, rank: tm.rank })), prev);
    // Your most loyal friend in reach comes first (owner QA, Dec 2026): Ⓐ talks to them, not the stranger beside them.
    // Not in a chase, where the nearest bin or fence is what saves you.
    if (pal && !inChase(s)) { const i = ts.findIndex((x) => x.t === pal); if (i > 0) ts.unshift(...ts.splice(i, 1)); }
    ts.splice(ACT_MAX);
    this.actPrev = { at: { ...r.pos }, keys: ts.map((x) => x.key) };
    return ts.map((x) => x.t);
  }
  /** What the Act button names: the glowing thing (nearest in reach) and what Ⓐ does to it; `more` counts the rest. */
  actTarget(): (ActTarget & { more: number; primary: Primary | null }) | null {
    const ts = this.actTargets();
    if (!ts.length) return null;
    return { ...ts[0], more: ts.length - 1, primary: this.primaryOf(ts[0]) };
  }
  /** The one thing Ⓐ does: chat with a person, drink at a fountain, hide in a bin during a chase (else search it)... */
  primaryOf(tm: ActTarget): Primary | null {
    const s = this.s;
    if (tm.kind === 'npc') {
      const n = s.npcs[tm.id];
      if (!n) return null;
      return { verb: 'chat', text: tier(s, n) > 0 ? t('Keep chatting') : t('Chat'), icon: VERB_ICON.chat, locked: this.busy.blocker('chat') ? t(NO_CHAT_IN_CHASE) : null };
    }
    if (tm.kind === 'hunter') return { verb: 'pick', text: VERB_LABEL.pick, icon: VERB_ICON.pick, locked: outOfCharacter(s) ? t('Not while you stand out') : null };
    const opts = spotsNear(s, tm.p).filter((x) => !tm.ref || belongs(tm.ref, x));
    if (!opts.length) return null;
    const want = tm.spot === 'bin' ? (inChase(s) ? 'hide' : 'search') : PRIMARY[tm.spot];
    const o = opts.find((x) => x.verb === want) ?? opts.find((x) => !x.wait && !this.uselessNow(x.verb)) ?? opts[0];
    const useless = this.uselessNow(o.verb);
    const text = o.label ? o.label.split(' ').slice(1).join(' ') : VERB_LABEL[o.verb];
    const icon = o.label ? o.label.split(' ')[0] : VERB_ICON[o.verb];
    return { verb: o.verb, text, icon, locked: o.wait ? o.why ?? t('In {0}', o.wait >= 60 ? `${Math.ceil(o.wait / 60)}h` : `${Math.ceil(o.wait)}m`) : useless };
  }
  /** Does the glowing thing's one action: opens its menu (so the rest is a tap away) and starts the action in it. */
  private doPrimary(tm: ActTarget): boolean {
    const pr = this.primaryOf(tm);
    if (!pr) return this.openTarget(tm);
    if (pr.locked) { sfx.sfx('locked'); sfx.buzz([18, 40, 18]); this.s.toasts.push({ t: this.s.t, text: `${pr.icon} ${pr.text}: ${pr.locked}` }); this.cue('LOCKED', 'bad', pr.icon); this.emit(); return true; }
    if (!this.openTarget(tm)) return false;
    const m = this.curMenu();
    const it = m?.items.find((i) => (tm.kind === 'hunter' ? true : tm.kind === 'npc' ? i.icon === VERB_ICON.chat : i.label.startsWith(pr.text) && !i.locked)) ?? null;
    if (it) this.pickItem(it);
    return true;
  }
  /** Ⓨ, F, or the small "+" by the Act button: everything in reach, nearest first (one thing: its whole menu). */
  more(): boolean {
    const s = this.s;
    if (!this.started || s.result || s.travel || this.screen !== 'none' || inputLocked(s)) return false;
    const m = this.curMenu();
    if (m && m.title === t('✋ Nearby')) { this.closeMenu(); return true; }
    const ts = this.actTargets();
    this.menuSel = 0;
    if (!ts.length) { sfx.sfx('locked'); return false; }
    sfx.sfx('open');
    if (ts.length === 1) { const ok = this.openTarget(ts[0]); this.emit(); return ok; }
    const ok = this.actNearby(); this.emit(); return ok;
  }
  /** One of the crew on your streets: tapped within earshot, you shout them some heart or a tip about the shards. */
  shout(id: number): boolean {
    const s = this.s, x = s.rivals?.[id], b = x?.body;
    if (!x || !b || x.d !== s.d || b.caughtAt !== undefined) return false;
    const d = dist(b.pos, s.runner.pos);
    if (d > SHOUT_REACH) return false;
    const r = s.runner, left = CLUES - r.clues;
    const sig = s.clues.find((c) => c.known && c.d !== s.d);
    const lines = [
      t('{0}! Keep moving!', x.name), t('Go {0}, they\'re slow!', x.name), t('Stay off the main roads, {0}!', x.name), t('See you outside, {0}!', x.name),
      left > 0 ? t('{0} shard{1} still out there, {2}!', left, left > 1 ? 's' : '', x.name) : t('I\'ve got the shards, {0}! Run!', x.name),
      sig ? t('Signal\'s in {0}, {1}!', CITY[sig.d].name, x.name) : t('Watch the pings, {0}!', x.name),
    ];
    const say = lines[Math.floor(this.frameNow / 997 + id) % lines.length];
    this.say({ kind: 'runner', id: 0 }, say, this.frameNow);
    sfx.voice(240, 3, 'happy'); sfx.buzz(10);
    // A nod back, a moment later.
    this.later(() => { if (s.rivals?.[id]?.body) { this.say({ kind: 'rival', id }, [t('On it!'), t('You too!'), t('See you out there!'), t('Thanks!'), t('Move it!')][(id + r.clues) % 5], this.frameNow); this.emit(); } }, 900);
    this.emit();
    return true;
  }
  /** Open the menu of one thing within reach. */
  private openTarget(tm: ActTarget) {
    if (tm.kind === 'npc') { this.npcMenu(tm.id); return true; }
    if (tm.kind === 'hunter') return this.liftMenuFor(tm.id);
    return this.spotMenu(tm.p, true, tm.ref);
  }
  /** The elite's keycard (decision 170): one choice, open only while they are busy and you are behind them. */
  private liftMenuFor(id: number): boolean {
    const s = this.s;
    if (!s.hunters[id]?.card) return false;
    this.menuSel = 0;
    this.menu = () => {
      const h = s.hunters[id];
      if (!h?.card || h.district !== s.d || h.mode === 'chase') return null;
      const ok = liftHolds(s, id), far = dist(h.pos, s.runner.pos) > 4.5;
      return {
        at: () => s.hunters[id].pos, title: `🪪 ${h.name}`, sub: ok ? t('Their back is turned') : far ? t('Get close, from behind') : t('They would see you'),
        items: [{ icon: VERB_ICON.pick, label: VERB_LABEL.pick, keepOpen: true, progress: this.progressOf((a) => a.kind === 'lift' && a.hunter === id), run: () => queue(s, { kind: 'lift', hunter: id, verb: 'pick' }) }],
      };
    };
    return true;
  }
  /** Act on what's in reach: one thing opens its menu straight away; two or more open a "Nearby" chooser first. */
  actNearby(): boolean {
    const ts = this.actTargets();
    this.menuSel = 0;
    if (!ts.length) return false;
    if (ts.length === 1) return this.openTarget(ts[0]);
    const s = this.s, d0 = s.d;
    this.nearbyList = ts;
    this.menu = {
      at: () => s.runner.pos, title: t('✋ Nearby'), sub: ts[0].kind === 'npc' && ts.length > 1 && bond(s, s.npcs[ts[0].id]) > 0 && ts[0].d > ts[1].d ? t('Friends first') : t('Nearest first'),
      items: ts.map((tm) => ({ icon: tm.icon, label: tm.label, keepOpen: true, run: () => { if (s.d === d0 && !this.openTarget(tm)) this.menu = null; } })),
    };
    return true;
  }
  /** Act (right thumb, Ⓐ, E): confirm the highlighted choice, or open the menu for whatever is in reach; with nothing near, stop what you're doing. */
  act() {
    const s = this.s;
    if (!this.started || s.result || s.travel || this.screen !== 'none') return;
    if (this.overview) { this.endOverview(); return; }
    if (this.tip) { this.dismissTip(); return; }
    if (this.lvl) { if (this.lvl.phase !== 'pick') this.skipLevelBurst(); else this.takeSkill(this.lvlSel); return; }
    if (this.jOpen) { this.confirmJoker(); return; }
    if (inputLocked(s)) { sfx.sfx('locked'); return; }
    const m = this.curMenu();
    if (m) { const it = m.items[Math.min(this.menuSel, m.items.length - 1)]; if (it) this.pickItem(it); return; }
    const r = s.runner;
    // In a dumpster Act opens its menu: search for scraps without climbing out, or climb out (decision 173).
    if (r.hiding && r.bin) { this.spotMenu(r.bin, false); sfx.sfx('tap'); this.emit(); return; }
    const tm = this.actTargets()[0];
    if (tm && this.doPrimary(tm)) { this.emit(); return; }
    if (r.sleep || r.hiding || r.idle) { this.stop(); return; }
    sfx.sfx('locked');
  }
  /** Moves the controller highlight: the menu is a 3-wide grid, joker cards and spoils cards a row. */
  menuMove(dir: 'up' | 'down' | 'left' | 'right') {
    const step = { up: -3, down: 3, left: -1, right: 1 }[dir];
    if (this.lvl) {
      const n = skillOffer(this.s)?.length ?? 0;
      if (n && this.lvl.phase === 'pick' && (dir === 'left' || dir === 'right')) this.selectSkill((this.lvlSel + Math.sign(step) + n) % n);
      return;
    }
    if (this.jOpen && this.jSel) {
      const list = this.jSel.kind === 'draft' ? this.s.draft ?? [] : this.s.jokers;
      if (list.length) this.selectJoker(this.jSel.kind, (this.jSel.i + Math.sign(step) + list.length) % list.length);
      return;
    }
    if (this.screen === 'spoils') {
      const n = this.spoils?.cards.length ?? 0;
      if (!n) return;
      this.menuSel = Math.max(0, Math.min(n - 1, this.menuSel + Math.sign(step)));
      sfx.tick(0.6); this.emit();
      return;
    }
    const n = this.curMenu()?.items.length ?? 0;
    if (!n) return;
    const to = this.menuStep(dir);
    if (to === null) return;
    this.menuSel = to;
    sfx.tick(0.6); this.emit();
  }
  /** Where each choice of the action menu sits on screen, as (row, column): the dock's sheet reads left to right, top
   *  down; the thumb menu starts bottom right and fills leftwards, then upwards, eight a page once it pages. */
  private menuCells(n: number) {
    const thumbs = this.thumbsOn, per = n > 9 ? 8 : 9;
    return Array.from({ length: n }, (_, i) => {
      if (!thumbs) return { r: Math.floor(i / 3), c: i % 3 };
      const k = i % per;
      return { r: -(Math.floor(i / per) * 3 + Math.floor(k / 3)), c: 2 - (k % 3) };
    });
  }
  /** The choice next to the highlighted one in `dir` on screen, or null at the menu's edge. Left and right stay in the row. */
  menuStep(dir: 'up' | 'down' | 'left' | 'right'): number | null {
    const n = this.curMenu()?.items.length ?? 0;
    if (!n) return null;
    const cells = this.menuCells(n), from = Math.min(this.menuSel, n - 1), a = cells[from];
    const across = dir === 'left' || dir === 'right';
    let best: number | null = null, bestScore = Infinity;
    cells.forEach((b, j) => {
      const dr = b.r - a.r, dc = b.c - a.c;
      const main = dir === 'left' ? -dc : dir === 'right' ? dc : dir === 'up' ? -dr : dr;
      const side = across ? Math.abs(dr) : Math.abs(dc);
      if (j === from || main <= 0 || (across && side)) return;
      const score = main * 10 + side;
      if (score < bestScore) { bestScore = score; best = j; }
    });
    return best;
  }
  private padPrev = new Set<PadBtn>();
  private padDir: PadBtn | null = null;
  private padDirAt = 0;
  private padRepeat = 0;
  private padSteer = false;
  /** A direction held against the edge of an in-run menu or overlay, and since when (decision 136): the screen edge
   *  glows while it lasts, and after EDGE_CLOSE_MS the menu closes and the hero walks on that way. */
  edgePush: { dir: 'up' | 'down' | 'left' | 'right'; since: number } | null = null;
  private edgeTok = 0;
  private setEdge(dir: 'up' | 'down' | 'left' | 'right' | null, now = this.frameNow) {
    if (!dir) { if (this.edgePush) { this.edgePush = null; this.emit(); } return; }
    if (this.edgePush?.dir === dir) return;
    this.edgePush = { dir, since: now }; this.emit();
  }
  /** In a run, the menus and overlays that pushing past their edge closes: not settings, cover screens or the overview. */
  private edgeClosable() {
    const s = this.s;
    if (!this.started || s.result || s.travel || this.screen !== 'none' || this.settingsOpen || this.overview) return false;
    return !!(this.tip || this.jOpen || this.logOpen || this.mapOpen || this.curMenu());
  }
  private closeAtEdge() {
    if (this.tip) this.dismissTip();
    if (this.jOpen) this.closeJokers();
    if (this.logOpen) this.closeLog();
    if (this.mapOpen) this.closeMap();
    if (this.curMenu()) this.closeMenu();
    this.edgePush = null; this.emit();
  }
  /** One frame of controller and keyboard input, routed by what is on screen. */
  private pollPad(now: number) {
    const f = this.padSource?.() ?? null;
    if (!f) { if (this.padName) { this.padName = null; this.emit(); } return; }
    if (f.name !== this.padName) { this.padName = f.name; this.emit(); }
    const hit = (b: PadBtn) => f.down.has(b) && !this.padPrev.has(b);
    const fresh = [...f.down].find((b) => !this.padPrev.has(b)) ?? null;
    if (fresh !== this.padLit && (fresh || !f.down.size)) { this.padLit = fresh ?? null; if (this.settingsOpen) this.emit(); }
    this.sprintKey = f.down.has('run');
    const stick = Math.hypot(f.x, f.y);
    // The control mode: a new press (or the stick pushed out) from the keyboard or a controller takes over; held input only
    // keeps the mouse from taking it back (controlMode.ts).
    const stickOut = stick > 0.5, stickFresh = stickOut && !this.padStickWas;
    this.padStickWas = stickOut;
    const from = f.from !== undefined ? f.from : f.name ? 'pad' : 'keys';
    if (from && (f.down.size || stickOut || f.keyHit)) this.noteInput({ kind: from === 'pad' ? 'pad' : 'key', fresh: !!fresh || stickFresh || !!f.keyHit }, now);
    // A direction for menus: the d-pad, or the stick pushed well over; repeats while held.
    const sdir: PadBtn | null = stick > 0.6 ? (Math.abs(f.x) > Math.abs(f.y) ? (f.x > 0 ? 'right' : 'left') : (f.y > 0 ? 'down' : 'up')) : null;
    const dir = (['up', 'down', 'left', 'right'] as PadBtn[]).find((b) => f.down.has(b)) ?? sdir;
    let dirHit: PadBtn | null = null;
    if (dir !== this.padDir) { this.padDir = dir; this.padDirAt = now; this.padRepeat = now + STEER.repeatMs; dirHit = dir; }
    else if (dir && now >= this.padRepeat) { this.padRepeat = now + STEER.repeatEveryMs; dirHit = dir; }
    const s = this.s;
    const menuDir = () => { if (dirHit) this.menuMove(dirHit as 'up'); };
    // Cover screens and overlays: the stick or d-pad moves the gold focus ring between buttons; Ⓐ presses the ringed one
    // (holding it on the hold-to-deploy button); Ⓑ backs out (decision 118).
    const fn = this.focusNav;
    if (this.padUsed) fn?.show();
    const uiUp = this.screen !== 'none' || this.settingsOpen || !!this.lvl || this.jOpen || this.mapOpen || this.logOpen || !!this.overview || !!this.tip;
    const aDown = f.down.has('a') || f.down.has('start'), aWas = this.padPrev.has('a') || this.padPrev.has('start');
    // Pushing past the edge: a hold, never a tap, closes the menu (decision 136).
    if (!dir || (this.edgePush && this.edgePush.dir !== dir) || !this.edgeClosable()) this.setEdge(null, now);
    if (this.edgePush && now - this.edgePush.since >= EDGE_CLOSE_MS) this.closeAtEdge();
    if (fn && uiUp && fn.active()) {
      fn.sync();
      if (dirHit) {
        // The ring's move tells whether it hit the layer's edge; after a move, a look ahead says if it's at the edge now.
        const d = dirHit as 'up', tok = ++this.edgeTok, closable = this.edgeClosable();
        void Promise.resolve(fn.move(d)).then(async (moved) => {
          if (!closable || tok !== this.edgeTok || this.padDir !== d) return;
          if (moved === false) { this.setEdge(d); return; }
          this.setEdge(null);
          if (fn.canMove && (await fn.canMove(d)) === false && tok === this.edgeTok && this.padDir === d) this.setEdge(d);
        });
      }
      if (aDown && !aWas) fn.down();
      if (!aDown && aWas) fn.up();
      if (hit('b')) { if (this.screen === 'deploy' && this.hasLoadout()) this.backToLoadout(); else this.back(); }
      else if (hit('select')) { if (this.settingsOpen) this.closeSettings(); else this.openSettings(); }
      else if (hit('x') && this.jOpen) this.closeJokers();
      else if ((hit('y') || ((hit('up') || hit('map')) && this.mapOpen) || ((hit('down') || hit('log')) && this.logOpen)) && (this.mapOpen || this.logOpen)) { this.mapOpen = false; this.logOpen = false; this.emit(); }
    } else if (this.started && !s.result) {
      const menuOpen = !!this.curMenu();
      if (uiUp) { /* an overlay with nothing focusable yet: wait */ }
      else {
        if (menuOpen) {
          menuDir();
          if (hit('b')) this.closeMenu();
          else if (dir) this.setEdge(this.menuStep(dir as 'up') === null ? dir as 'up' : null, now);
        }
        else if (hit('b')) this.stop();
        // Ⓐ does the one glowing thing; Ⓨ opens everything else in reach; the d-pad opens the map (▲) and the log (▼).
        if (hit('a')) this.act();
        else if (hit('x')) this.openJokers();
        else if (hit('y')) this.more();
        else if (!menuOpen && (hit('up') || hit('map'))) this.toggleMap();
        else if (!menuOpen && (hit('down') || hit('log'))) this.toggleLog();
        else if (hit('start')) this.setSpeed(this.speed ? 0 : 1);
        else if (hit('select')) this.openSettings();
        // Talking to someone: the bumpers step through the status cards (stage, ♥, patience, mood) instead of the speed.
        else if (hit('lb')) { if (menuOpen && this.curMenu()?.talk) this.stepTalkCard(-1); else this.setSpeed(Math.max(1, this.speed - 1)); }
        else if (hit('rb')) { if (menuOpen && this.curMenu()?.talk) this.stepTalkCard(1); else this.setSpeed(Math.min(SPEED_MULT.length - 1, this.speed + 1)); }
      }
      // The stick (and WASD / arrows) walks while no menu is up; the d-pad no longer does (it opens the map and log).
      if (!menuOpen && !this.curMenu() && stick > 0) {
        this.padSteer = true; this.steer(f.x, f.y, false);
      } else if (this.padSteer) { this.padSteer = false; this.steer(0, 0); }
    }
    this.padPrev = new Set(f.down);
  }

  // ---------- runs ----------
  loadRun(seed: number, plan: RunSetup) {
    this.breakout = null; this.goAt = 0; this.relax = null; this.tipsAfter = 0;
    this.s = newSim(seed, plan); colourRivals(this.s, this.meta.you.hood); this.speed = 0; resetAnims(); resetRender('run'); setRunnerHood(HOODS[this.meta.you.hood]?.c); this.bubbles = []; this.radio = null; this.saidAt.clear(); this.saysLater.clear(); this.menu = null; this.mapOpen = false; this.endAt = 0; this.catchAt = 0; this.catchSeen = [];
    this.prev = null; this.usedThisRun = new Set(); this.waypoints = []; this.gpsPin = null;
    this.spottedThisRun = false; this.spotFreezeUntil = 0; this.alert = null;
    this.pops = []; this.fxSeen = 0; this.ladder = 0; this.hitStopUntil = 0; this.slowUntil = 0; this.levelAt = 0; this.sprintTap = false; this.lvl = null; this.lvlQueue = [];
    this.flags = { chased: false, starving: false, deploying: false, ending: false, endKind: '', cinebars: false, catchPhase: '' };
    this.beat = null; this.fx = null; this.dayCard = null; this.dayPending = null; this.beatHeld = null;
    this.view.cam = tileToCell(this.s.runner.pos); this.base.cam = { ...this.view.cam }; this.overview = null; this.escortShown = this.s.escort;
  }
  /** The first tap on the title: sound on, then the intro (first time) or the briefing. */
  enter() {
    sfx.unlock();
    sfx.boom(1); sfx.glitch(); sfx.buzz(40);
    if (!this.introSeen) return this.intro();
    sfx.startDrone();
    this.toBrief(); this.emit();
  }
  intro() {
    sfx.unlock();
    this.introSeen = true;
    this.store.set(INTRO_KEY, '1');
    sfx.stopDrone(); sfx.lidRain(0);
    this.screen = 'intro';
    this.intro3d = has3D();
    this.introRoom = false;
    // Your handle on your name plate from the first shot (it is the one the run will use).
    this.ensureAlias();
    this.introPlace = this.placeIntro();
    this.introShow(0);
    this.emit();
  }
  // ---------- the intro as one take (decision 162, reworked) ----------
  /** Which of the six beats is up and when it began. Where the world renderer is on (`intro3d`) the beats are the picture
   *  and the game owns the clock (a beat holds, then the next); else the 2D slides (Intro.tsx) are shown and drive themselves. */
  introIdx = 0; introT0 = 0; intro3d = false;
  /** The intro got as far as the street: it has shown the server room and the four of you leaving, so this run's opening
   *  starts on the street (the room is not shown a second time). */
  introRoom = false;
  private introPlace: IntroPlace | undefined;
  /** Where the intro's street beats play, in this run's district: the crew's street spots and where the hunters wait. */
  private placeIntro(): IntroPlace | undefined {
    const s = this.s, h = s.hideout, st = this.streetStarts();
    if (!h || !st) return undefined;
    const o = tileToCell(h.inside), rel = (p: Pos): [number, number] => { const c = tileToCell(p); return [c.x - o.x, c.y - o.y]; };
    const who = this.crewSeats(), g = grid(s);
    const exits = who.map((w, k) => {
      const from = st.starts[w.you ? st.starts.length - 1 : st.crew.findIndex((x) => x.id === w.id)];
      const end = w.you ? s.runner.pos : st.crew.find((x) => x.id === w.id)?.body?.pos;
      return from ? rel(end ?? from) : ([[1.5, -1], [2, 0], [1.5, 1], [1, 0.5]][k] as [number, number]);
    });
    // The hunters come in from four sides towards where the four of you stood, each along a real street path.
    const c = { x: h.inside.x + 10, y: h.inside.y + 6 }, R = 80;
    this.introHunters = s.hunters.slice(0, 4).map((x, k) => {
      const a = [[-1, -0.4], [1, -0.6], [0.7, 1], [-0.8, 0.9]][k];
      const from = g.nearestWalkable({ x: c.x + a[0] * R, y: c.y + a[1] * R }), to = g.nearestWalkable({ x: c.x + a[0] * R * 0.38, y: c.y + a[1] * R * 0.38 });
      const path = g.path(from, to);
      return { id: x.id, app: x.app, nemesis: !!x.nemesis, path: path.length ? path : [from] };
    });
    // The four of you walk out of the real door to your spots along real street paths (the sim's own pathfinding).
    this.introPaths = who.map((w, k) => { const e = exits[k], to = { x: (o.x + e[0]) * SCALE - 0.5, y: (o.y + e[1]) * SCALE - 0.5 }; const pth = g.path(h.inside, g.nearestWalkable(to)); return pth.length ? pth : [h.inside]; });
    return { exits, hunt: rel(c), side: this.hideoutSide() };
  }
  private introPaths: Pos[][] = [];
  /** Where the crew stand this intro frame, relative to the hideout: the scripted room, then their street paths. */
  private introSeats(f: IntroFrame) {
    if (f.shot < 3 || !this.introPaths.length) return f.seats;
    const s = this.s, o = tileToCell(s.hideout ? s.hideout.inside : s.runner.pos);
    const T3 = f.ms + (f.shot >= 4 ? INTRO_SHOTS[3].ms : 0) + (f.shot >= 5 ? INTRO_SHOTS[4].ms : 0);
    // Along the street too, nobody walks inside anybody (they share the door and the first stretch of road).
    return separate(f.seats.map((st, k) => {
      const pth = this.introPaths[k];
      if (!pth) return st;
      const u = Math.max(0, (T3 - 250 - k * 380) / 1000 * INTRO_WALK), i = Math.min(pth.length - 1, Math.floor(u)), j = Math.min(pth.length - 1, i + 1), e = u - Math.floor(u);
      const c = tileToCell({ x: pth[i].x + (pth[j].x - pth[i].x) * e, y: pth[i].y + (pth[j].y - pth[i].y) * e });
      return { x: c.x - o.x, z: c.y - o.y, face: st.face, moving: u > 0 && u < pth.length - 1 };
    }), CREW_GAP);
  }
  private introHunters: { id: number; app: import('../../../src/survival/sim').Hunter['app']; nemesis: boolean; path: Pos[] }[] = [];
  private introCues: { ms: number; f: () => void }[] = [];
  private introShow(k: number) {
    this.introIdx = k; this.introT0 = this.clk.now(); this.introCues = [];
    if (!this.intro3d) return;
    // One take: no glitch between beats, only sound for what happens on screen.
    const id = INTRO_SHOTS[k].id;
    if (id === 'room') [0, 1, 2, 3, 4, 5].forEach((j) => this.introCues.push({ ms: 600 + j * 600, f: () => sfx.tick(1.1) }));
    if (id === 'download') { [0, 1, 2].forEach((j) => this.introCues.push({ ms: 300 + j * 600, f: () => sfx.tick(1.4) })); [0, 1, 2, 3].forEach((j) => this.introCues.push({ ms: 2650 + j * 220, f: () => sfx.tick(0.8) })); }
    if (id === 'trace') { this.introCues.push({ ms: 1700, f: () => { sfx.alarm(); sfx.buzz([60, 60, 60]); } }); this.introCues.push({ ms: 3500, f: () => sfx.whoosh(1.4) }); }
    if (id === 'cam7') this.introCues.push({ ms: 1400, f: () => { sfx.glitch(); sfx.buzz(40); } });
    if (id === 'hunt') { this.introRoom = true; this.introCues.push({ ms: 1400, f: () => sfx.boom(0.8) }); }
    if (id === 'plan') this.introCues.push({ ms: 400, f: () => sfx.boom(0.5) });
  }
  /** Tap: the next shot, or the briefing after the last. */
  introNext() {
    if (this.screen !== 'intro') return;
    if (this.introIdx + 1 >= INTRO_SHOTS.length) return this.introDone();
    this.introShow(this.introIdx + 1); this.emit();
  }
  /** The intro shot now up, with its caption (the slide's), or null off the intro. */
  introNow(): (IntroFrame & { caption: string; count: number }) | null {
    if (this.screen !== 'intro') return null;
    const f = introFrame(this.introIdx, this.clk.now() - this.introT0, this.reducedMotion, this.introPlace);
    return { ...f, caption: INTRO_SHOTS[this.introIdx].caption, count: INTRO_SHOTS.length };
  }
  private runIntro(now: number) {
    if (this.screen !== 'intro' || !this.intro3d) return;
    const e = now - this.introT0;
    this.introCues = this.introCues.filter((c) => { if (e < c.ms) return true; c.f(); return false; });
    if (e >= INTRO_SHOTS[this.introIdx].ms) this.introNext();
  }
  /** The intro's set for the renderer: this run's hideout and street, with you and the crew in your own colours, and the
   *  district's hunters once the camera is up over it. */
  private introStage(): View['stage'] {
    const f = this.introNow()!, s = this.s, o = tileToCell(s.hideout ? s.hideout.inside : s.runner.pos);
    const who = this.crewSeats(), seats = this.introSeats(f);
    // At the screen they work their devices; the alarm makes them start; then they run for the door, and walk the street.
    const act = f.id === 'room' || f.id === 'download' || (f.id === 'trace' && f.ms < 1700) ? 'read' : f.id === 'trace' && f.ms < 2300 ? 'flinch' : null;
    const run = f.id === 'trace' && f.ms >= 2300;
    const crew = (who.length ? who.map((w) => ({ name: w.name, col: w.c })) : INTRO_CREW.map((c) => ({ name: '', col: c }))).slice(0, seats.length)
      .map((w, k) => ({ ...w, x: seats[k].x, z: seats[k].z, face: seats[k].face, moving: seats[k].moving, act, run }));
    // Walking in from the moment they show, at a steady pace (hunt and plan are one stretch of their walk).
    const walk = this.introIdx >= 4 ? (this.clk.now() - this.introT0 + (this.introIdx === 5 ? INTRO_SHOTS[4].ms : 0) - 1200) / 1000 * 8 : 0;
    const hunters = f.hunters > 0 ? this.introHunters.map((h) => ({ id: h.id, pos: h.path[Math.max(0, Math.min(h.path.length - 1, Math.floor(walk)))], app: h.app, nemesis: h.nemesis, alpha: f.hunters })) : undefined;
    const lock = f.lock.op > 0 ? { who: Math.max(0, who.findIndex((w) => w.you)), k: f.lock.k, op: f.lock.op } : undefined;
    return { ox: o.x, oz: o.y, frame: f, door: f.door, side: this.introPlace?.side, crew, crewAlpha: f.crew, hunters, light: { night: f.night, hour: f.hour }, lock };
  }
  introDone() { sfx.startDrone(); sfx.boom(0.7); this.toBrief(); this.emit(); }
  /** The briefing is two short screens (playtest feedback): your loadout (not on the first run: the starter perks are already on), then the threat with hold-to-deploy. */
  hasLoadout() { return (this.meta.runs > 0 && this.meta.perks.length > 0) || this.meta.contacts.length > 0; }
  toBrief() {
    if (finalePending(this.meta)) { this.toFinale(); return; }
    if (this.meta.offer) { this.screen = 'spoils'; return; }
    this.ensureAlias();
    if (!this.hasLoadout()) { this.deploy(); return; }
    this.screen = 'brief';
  }
  /** Your handle (decision 131): one is dealt the first time, and kept until you change it. */
  ensureAlias() { if (!this.meta.you.alias) { this.meta.you = { ...this.meta.you, alias: newAlias(Math.random) }; this.saveMeta(); } }
  rerollAlias() { this.meta.you = { ...this.meta.you, alias: newAlias(Math.random, this.meta.you.alias) }; this.saveMeta(); sfx.tick(0.8); this.emit(); }
  /** Typing your own handle (pressing it on the first briefing screen): the text so far, null when not editing. It goes on
   *  the shared leaderboard, so it follows the board's rules (cleanAlias). */
  aliasDraft: string | null = null;
  editAlias() { if (this.screen !== 'brief' || this.aliasDraft !== null) return; this.aliasDraft = this.meta.you.alias; this.emit(); }
  typeAlias(raw: string) { if (this.aliasDraft === null) return; this.aliasDraft = typingAlias(raw); this.emit(); }
  /** "Generate alias" while editing: a dealt handle in the field, kept on Done like a typed one. */
  generateAlias() { if (this.aliasDraft === null) return; this.aliasDraft = newAlias(Math.random, cleanAlias(this.aliasDraft) ?? this.meta.you.alias); sfx.tick(0.8); this.emit(); }
  /** Keeps the handle in the field; an empty one keeps the handle you had. False when nothing valid was typed. */
  doneAlias(): boolean {
    if (this.aliasDraft === null) return false;
    const a = cleanAlias(this.aliasDraft);
    this.aliasDraft = null;
    if (a && a !== this.meta.you.alias) { this.meta.you = { ...this.meta.you, alias: a }; this.saveMeta(); }
    this.emit();
    return !!a;
  }
  cancelAlias() { if (this.aliasDraft === null) return; this.aliasDraft = null; this.emit(); }
  setHood(i: number) {
    if (!HOODS[i] || this.meta.you.hood === i) return;
    this.meta.you = { ...this.meta.you, hood: i }; setRunnerHood(HOODS[i].c); this.saveMeta(); sfx.tick(0.8); this.emit();
  }
  replayTips() { this.tipsSeen.clear(); this.tipsOff = false; this.saveTips(); this.emit(); }
  togglePerk(k: Meta['perks'][number]) {
    const m = this.meta;
    m.loadout = m.loadout.filter((p) => m.perks.includes(p));
    if (m.loadout.includes(k)) m.loadout = m.loadout.filter((p) => p !== k);
    else { m.loadout.push(k); if (m.loadout.length > m.slots) m.loadout.shift(); }
    this.saveMeta(); sfx.tick(0.8); this.emit();
  }
  /** The threat screen (decision 87, 108): the run as you'll play it, the start on the map and who is hunting you; hold to deploy drops you in. */
  deploy() {
    if (this.aliasDraft !== null) this.doneAlias();
    const m = this.meta;
    this.setup = { ...this.setup, perks: m.loadout.filter((p) => m.perks.includes(p)).slice(0, m.slots), crew: m.ng ? rivalCrew(m) : undefined };
    this.loadRun(this.runSeed, this.setup);
    sfx.stopDrone(); sfx.lidRain(0);
    const s = this.s;
    // Only the officers stand in the lineup (owner QA, Dec 2026): the boss, then the elites, nearest first; your nemesis
    // too if they're still a rookie. The rookies are the "+N" tile.
    const officers = s.hunters.filter((h) => (h.rank ?? 0) > 0 || h.nemesis).sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0) || (a.district === s.d ? 0 : 1) - (b.district === s.d ? 0 : 1) || a.id - b.id);
    const cast = officers.slice(0, 5);
    this.screen = 'deploy';
    const id = this.uid++;
    this.lineup = { id, total: s.hunters.length, cast: cast.map((h) => ({ name: h.name, app: h.app, nemesis: !!h.nemesis, rank: h.rank ?? 0, squad: s.hunters.filter((x) => x.squad === h.id && x !== h).length, where: CITY[h.district].name, skills: (s.corpSkills ?? []).filter((k) => SKILLS[k].who === ((h.rank ?? 0) === 2 ? 'boss' : 'elite') && (h.rank ?? 0) > 0) })) };
    cast.forEach((h, i) => this.later(() => { if (this.lineup?.id === id) { sfx.boom(h.nemesis ? 1 : 0.55); if (h.nemesis) sfx.glitch(); sfx.buzz(h.nemesis ? [30, 40, 60] : 25); } }, DEPLOY.first + i * DEPLOY.step));
    // It stays until you hold to deploy: the threat you are about to face, read at your pace.
    this.deployTimer = id;
    this.emit();
  }
  backToLoadout() {
    if (this.screen !== 'deploy') return;
    this.deployTimer = 0; this.lineup = null; this.screen = 'brief'; sfx.startDrone(); this.emit();
  }
  skipLineup() {
    if (this.screen !== 'deploy') return;
    this.deployTimer = 0;
    this.lineup = null;
    // Every run opens in the crew's hideout (decision 154): the server room, then out of the door together. Straight after
    // an intro that has shown the room and the four of you leaving it, the run starts on the street instead: no scene twice.
    this.screen = 'breakout';
    this.startHideout();
    sfx.whoosh(1.4);
    if (this.introRoom) { this.introRoom = false; this.breakoutStreet(true); return; }
    sfx.glitch();
    this.emit();
  }
  // ---------- the hideout as scripted shots (decision 159) ----------
  /** The server room set in the world renderer: where it stands (the spot inside the door), where the four of you end up
   *  (the street spots of the opening, relative to it) and when it began. `story.ts` `hideoutFrame` scripts the shots. */
  private hideoutSet = { t0: 0, ox: 0, oz: 0, exits: [[0.5, -0.5], [0, 0], [0.5, 0.5], [-0.5, 0.5]] as [number, number][], side: 'e' as DoorSide, rang: false };
  /** Which near wall of the set the door frame stands in: the way this run's real hideout door faces, so the crew walk out of
   *  the frame and onto the street the same way. */
  private hideoutSide(): DoorSide {
    const h = this.s.hideout;
    return h ? doorSide([Math.sign(h.door.x - h.inside.x), Math.sign(h.door.y - h.inside.y)]) : 'e';
  }
  private startHideout() {
    const s = this.s, h = s.hideout, o = tileToCell(h ? h.inside : s.runner.pos), st = this.streetStarts();
    const who = this.crewSeats();
    const exits = who.map((w, k) => {
      const to = st && st.starts[w.you ? st.starts.length - 1 : st.crew.findIndex((x) => x.id === w.id)];
      const c = to ? tileToCell(to) : null;
      return (c ? [c.x - o.x, c.y - o.y] : [[0.5, -0.5], [0, 0], [0.5, 0.5], [-0.5, 0.5]][k]) as [number, number];
    });
    this.hideoutSet = { t0: this.clk.now(), ox: o.x, oz: o.y, exits, side: this.hideoutSide(), rang: false };
    resetAnims();
  }
  /** Seat order in the room: crew, you, crew, crew. */
  private crewSeats() {
    const sc = this.crewScene(), rv = this.s.rivals ?? [];
    const seats = [{ ...sc.crew[0], id: rv[0]?.id ?? -1, you: false }, { ...sc.you, id: -1, you: true }, { ...sc.crew[1], id: rv[1]?.id ?? -1, you: false }, { ...sc.crew[2], id: rv[2]?.id ?? -1, you: false }];
    return seats.filter((x) => x.you || x.name) as { name: string; c: string; id: number; you: boolean }[];
  }
  /** The hideout's current frame (null once you are on the street). */
  hideoutNow(): HideoutFrame | null {
    return this.screen === 'breakout' ? hideoutFrame(this.clk.now() - this.hideoutSet.t0, this.hideoutSet.exits, this.hideoutSet.side) : null;
  }
  /** The line being said in the room (a caption over the world) and who says it. */
  hideoutCaption() {
    const f = this.hideoutNow();
    if (!f?.say) return null;
    const seats = this.crewSeats(), who = seats[f.say.seat] ?? seats[0];
    return { text: this.crewScene().lines[f.say.line], name: who.name, c: who.c, op: f.say.op };
  }
  private runHideout(now: number) {
    if (this.screen !== 'breakout') return;
    const f = hideoutFrame(now - this.hideoutSet.t0, this.hideoutSet.exits, this.hideoutSet.side), H = this.hideoutSet;
    if (f.alarm && !H.rang) { H.rang = true; sfx.alarm(); sfx.buzz([40, 40, 40]); }
    if (f.done) this.breakoutStreet();
  }
  /** The set for the renderer this frame, or undefined on the street. */
  stageNow(): View['stage'] {
    if (this.screen === 'intro' && this.intro3d) return this.introStage();
    const f = this.hideoutNow();
    if (!f) return undefined;
    const H = this.hideoutSet, seats = this.crewSeats();
    // As in a run: at their devices till the alarm, a start, then running for the door.
    const act = !f.alarm ? 'read' : f.ms < 2700 ? 'flinch' : null, run = f.leave > 0;
    return { ox: H.ox, oz: H.oz, frame: f, door: f.leave, side: H.side, crew: seats.map((w, k) => ({ name: w.name, col: w.c, x: f.seats[k].x, z: f.seats[k].z, face: f.seats[k].face, act, run })) };
  }
  /** Who walks out of the door, in street order: the crew first, you last, each with the spot they start from. */
  private streetStarts() {
    const s = this.s, g = grid(s), h = s.hideout;
    if (!h) return null;
    const crew = (s.rivals ?? []).filter((x) => x.body?.hold);
    // Single file out of the door: the crew first, you last.
    const start = (i: number) => g.nearestWalkable({ x: h.inside.x + ((i % 3) - 1) * 2, y: h.inside.y + (Math.floor(i / 3) - 0.5) * 2 });
    return { crew, starts: [...crew.map((_, i) => start(i)), start(crew.length)] };
  }
  /** Who stands in the server room (decision 154): you and the other hackers, in their hoodies, and this run's lines. */
  crewScene() {
    const s = this.s, you = { name: this.meta.you.alias || t('You'), c: HOODS[this.meta.you.hood]?.c ?? '#d42bb8' };
    const crew = (s.rivals ?? []).map((x) => ({ name: x.name, c: rivalColour(x), crew: !!x.crew }));
    return { you, crew, lines: crewLines(this.runSeed, crew.some((x) => x.crew)) };
  }
  /** Out of the server room and onto the street (decision 154): you and the crew walk out of the door together, one of them
   *  says the cams come back in three, the count runs down, and on GO everyone scatters. The clock holds till then. */
  breakoutStreet(placed = false) {
    if (this.screen !== 'breakout') return;
    const now = this.clk.now(), s = this.s, g = grid(s), h = s.hideout;
    this.screen = 'none';
    this.flash = this.uid++;
    sfx.whoosh(1.6); sfx.boom(0.5);
    this.started = true; this.speed = 0;
    this.flags.deploying = true;
    this.cine = null; this.cineVal = BREAKOUT.zoom;
    const st = this.streetStarts(), crew = st?.crew ?? (s.rivals ?? []).filter((x) => x.body?.hold);
    const walkers: { path: Pos[]; delay: number; set: (p: Pos) => void }[] = [];
    if (h && st) {
      // `placed`: the intro already walked them out to their spots; they stand there for the count.
      crew.forEach((x, i) => { const b = x.body!, to = { ...b.pos }, from = placed ? to : st.starts[i]; b.pos = from; walkers.push({ path: g.path(from, to), delay: i * BREAKOUT.gap, set: (p) => { b.pos = p; x.at = { ...p }; } }); });
      const to = { ...s.runner.pos }, from = placed ? to : st.starts[crew.length];
      s.runner.pos = from;
      walkers.push({ path: g.path(from, to), delay: crew.length * BREAKOUT.gap, set: (p) => { s.runner.pos = p; } });
    }
    resetAnims();
    this.breakout = { t0: now, walkers, said: 0, crew: crew.map((x) => x.id) };
    this.emit();
  }
  /** The street part of the opening, as it plays (decision 154). */
  breakout: { t0: number; walkers: { path: Pos[]; delay: number; set: (p: Pos) => void }[]; said: number; crew: number[] } | null = null;
  /** When GO was called (wall clock), for the countdown's last flash. */
  goAt = 0;
  /** No tips before this (wall clock): the crew scatters undisturbed after a played-through opening. */
  private tipsAfter = 0;
  private runBreakout(now: number) {
    const b = this.breakout;
    if (!b) return;
    const e = now - b.t0;
    for (const w of b.walkers) {
      const k = Math.floor(Math.max(0, e - w.delay) * BREAKOUT.walk / 1000);
      if (w.path.length) w.set({ ...w.path[Math.min(k, w.path.length - 1)] });
    }
    const lines = this.crewScene().lines;
    if (b.said === 0 && e >= BREAKOUT.cams && b.crew.length) { b.said = 1; this.say({ kind: 'rival', id: b.crew[b.crew.length - 1] }, lines[2], now); sfx.voice(200, 4, 'flat'); }
    const n = Math.floor((e - BREAKOUT.count) / BREAKOUT.beat);
    if (n >= 0 && n < 3 && b.said < 2 + n) { b.said = 2 + n; sfx.tick(1.2 + n * 0.2); sfx.buzz(20); }
    if (e >= BREAKOUT.count + 3 * BREAKOUT.beat) this.breakoutGo();
  }
  /** Skip the opening: straight to GO, everyone in place. */
  breakoutSkip() {
    if (this.screen === 'breakout') this.breakoutStreet();
    const b = this.breakout;
    if (!b) return;
    for (const w of b.walkers) if (w.path.length) w.set({ ...w.path[w.path.length - 1] });
    this.breakoutGo();
    this.tipsAfter = 0;
  }
  /** GO: the clock starts, the crew scatters (their first tick lets them go), and you have control. */
  private breakoutGo() {
    const b = this.breakout;
    if (!b) return;
    for (const w of b.walkers) if (w.path.length) w.set({ ...w.path[w.path.length - 1] });
    this.breakout = null;
    this.goAt = this.clk.now();
    this.tipsAfter = this.goAt + BREAKOUT.tips;
    sfx.boom(0.9); sfx.whoosh(2); sfx.buzz([30, 40, 80]);
    this.land();
  }
  /** The run is on: back to the normal zoom, location card, control. */
  land() {
    const now = this.clk.now();
    this.started = true; this.speed = 1;
    this.cine = null; this.relax = { from: this.cineVal, t0: now };
    this.deployAt = 0;
    this.flags.deploying = true;
    const d = district(this.s);
    this.loccard = { id: this.uid++, small: clock(this.s.t), title: d.name.toUpperCase(), color: d.color, crest: d.icon, sub: t('{0} hunters here · {1}', huntersHere(this.s).length, d.edge) };
    this.later(() => { this.flags.deploying = false; this.emit(); }, BREAKOUT.bars);
    this.dayPending = dayOf(this.s.t);
    this.emit();
  }
  /** Close a run once: nemesis, contacts and the unlock cards (decision 83). */
  settleRun() {
    const s = this.s;
    if (this.spoils || !s.result) return;
    const res = s.result;
    const h = res.by !== undefined ? s.hunters.find((x) => x.id === res.by) : undefined;
    const settled = settle(this.meta, {
      kind: res.kind, cause: res.kind === 'caught' ? mainCause(s) : null, start: CITY[this.setup.start].key,
      catcher: h ? { name: h.name, app: h.app, nemesis: !!h.nemesis, rank: h.rank ?? 0 } : null, habits: s.habits,
      nemesisInPlay: !!this.setup.nemesis, ...runTally(s),
      loyal: s.people.flat().filter((n) => n.loyal && !n.contact).map((n) => ({ name: n.name, role: n.role, app: n.app, key: CITY[n.district].key, since: this.meta.runs + 1, help: addHelp(undefined, n.favours) })),
      met: s.people.flat().filter((n) => n.contact).map((n) => ({ name: n.name, key: CITY[n.district].key, favours: n.favours })),
    }, this.runSeed);
    this.saveMeta();
    this.spoils = { settled, cards: [...(this.meta.offer?.cards ?? [])], got: [], result: res.kind };
    const sum = runSummary(s), tally = runTally(s);
    this.standing = this.board.record({ name: this.meta.you.alias || 'Runner', score: sum.score, level: sum.level, days: Math.min(SURVIVE_DAYS, tally.days), shards: tally.shards, won: res.kind === 'win', close: sum.close, grade: sum.best, seed: this.runSeed }, () => this.emit());
  }
  /** The board sheet: the shared boards as they load (rows stay null when offline or the backend did not answer). */
  openBoard(kind: BoardKind = 'day') {
    sfx.sfx('open');
    const open = { kind, rows: null as BoardRow[] | null, loading: true };
    this.boardOpen = open; this.emit();
    void this.board.top(kind).then((rows) => { if (this.boardOpen !== open) return; open.rows = rows; open.loading = false; this.boardOpen = { ...open }; this.emit(); });
  }
  closeBoard() { if (!this.boardOpen) return; this.boardOpen = null; sfx.sfx('close'); this.emit(); }
  debrief(): Debrief | null { return this.s.result ? debriefData(this.s) : null; }
  toSpoils() {
    this.screen = 'spoils';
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
    if (!this.spoils) this.spoils = { settled: { nemesis: null, contacts: [], best: {} }, cards, got: [], result: 'caught' };
    this.spoils.got.push(card);
    this.emit();
  }
  private newSeed() { return Math.floor(this.clk.seed ? this.clk.seed() : Date.now() + Math.random() * 1e6) % 1e9; }
  /** Where the case file's button leads: the ending if this escape broke the story, else the unlocks. */
  resultStep(): 'finale' | 'pick' | 'next' {
    if (finalePending(this.meta)) return 'finale';
    return this.meta.offer?.cards.length && this.meta.offer.picks ? 'pick' : 'next';
  }
  afterResult() { if (finalePending(this.meta)) this.toFinale(); else this.toSpoils(); }
  /** The ending (decision 151): the story breaks. Shown until you start New Game+, even across a restart. */
  toFinale() {
    const m = this.meta;
    const beaten = this.spoils?.settled.nemesis?.kind === 'beaten' ? this.spoils.settled.nemesis.rec : null;
    this.finale = { crew: [...m.crew], nemesis: m.nemesis ?? beaten, runs: m.runs, wins: m.wins, districts: m.unlocked.length, contacts: m.contacts.length, ng: m.ng + 1, stage: 'end' };
    this.screen = 'finale';
    sfx.stopDrone(); sfx.lidRain(0); sfx.triumph(); sfx.buzz([30, 60, 30, 60, 120]);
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
  slotList(): SlotInfo[] {
    return Array.from({ length: SAVE_SLOTS }, (_, i): SlotInfo => {
      const raw = i === this.slot ? JSON.stringify(this.meta) : this.store.get(slotKey(i));
      const m = raw ? parseMeta(raw) : null;
      const active = i === this.slot;
      if (!m || (m.runs === 0 && !m.you.alias)) return { i, active, empty: true };
      return { i, active, empty: false, alias: m.you.alias, hood: m.you.hood, runs: m.runs, wins: m.wins, leaks: m.crew.length, crew: m.crew.map((c) => ({ hood: c.hood })), ng: m.ng, unlocked: m.unlocked.length, nemesis: m.nemesis?.name ?? null, nem: m.nemesis ?? null };
    });
  }
  /** Slots open from the title only: never with a run or its debrief in progress. */
  openSlots() { if (this.screen !== 'title') return; this.screen = 'slots'; sfx.tick(0.8); this.emit(); }
  closeSlots() { if (this.screen !== 'slots') return; this.screen = 'title'; this.emit(); }
  toTitle() { if (this.screen !== 'brief' && this.screen !== 'deploy') return; this.aliasDraft = null; this.deployTimer = 0; this.lineup = null; this.screen = 'title'; sfx.startDrone(); this.emit(); }
  useSlot(i: number) {
    if (i < 0 || i >= SAVE_SLOTS) return;
    if (i !== this.slot) {
      this.slot = i;
      this.store.set(SLOT_KEY, String(i));
      const raw = this.store.get(slotKey(i));
      this.meta = parseMeta(raw);
      this.freshSlot(!raw || (this.meta.runs === 0 && !this.meta.you.alias));
      sfx.chime();
    }
    if (this.screen === 'slots') this.screen = 'title';
    this.emit();
  }
  /** Wipe a save for good (the picker asks for a long hold first). The slot in use starts over as a new player. */
  eraseSlot(i: number) {
    if (i < 0 || i >= SAVE_SLOTS) return;
    this.store.set(slotKey(i), '');
    if (i === this.slot) { this.meta = newMeta(); this.freshSlot(true); }
    sfx.boom(0.6); sfx.buzz([40, 30, 80]);
    this.emit();
  }
  /** A slot was switched or wiped: a new city behind the title, and for a new player the comic and the tips again. */
  private freshSlot(newPlayer: boolean) {
    this.spoils = null; this.finale = null; this.started = false;
    if (newPlayer) { this.introSeen = false; this.tipsSeen.clear(); this.tipsOff = false; this.saveTips(); } else this.introSeen = this.store.get(INTRO_KEY) === '1';
    this.runSeed = this.newSeed();
    this.setup = planRun(this.meta, this.runSeed);
    this.loadRun(this.runSeed, this.setup);
    setRunnerHood(HOODS[this.meta.you.hood]?.c);
  }
  nextRun() {
    this.spoils = null; this.started = false;
    this.runSeed = this.newSeed();
    this.setup = planRun(this.meta, this.runSeed);
    this.loadRun(this.runSeed, this.setup);
    sfx.startDrone();
    // Back to the title after every run (owner request, decision 152): ▶ there goes on to the briefing (or the ending, or a pick still open).
    this.screen = 'title';
    this.emit();
  }

  // ---------- first-time tips ----------
  /** You already know this one: you used it (opened its menu or did it), so its tip would only interrupt. */
  private knowTip(key: string | undefined) {
    if (!key || this.tipsSeen.has(key) || !TIPS[key]) return;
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
    if (this.started && !s.result) this.noteUsed();
    // Whatever you are doing or about to do counts as known.
    this.knowAction(r.current?.action); r.queue.forEach((a) => this.knowAction(a));
    if (s.jokers.length && this.jOpen) this.knowTip('joker');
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
  dismissTip(all = false) {
    if (!this.tip) return;
    this.tipsSeen.add(this.tip.key);
    if (this.tip.key === 'pingSleep') this.tipsSeen.add('ping'); // it explained the ping too
    if (all) { this.tipsOff = true; for (const k of Object.keys(TIPS)) this.tipsSeen.add(k); }
    this.saveTips();
    this.tip = null;
    this.lastTipAt = this.clk.now();
    this.nextTipCheck = this.lastTipAt + 1200;
    if (this.speed === 0) this.speed = 1;
    this.emit();
  }
  skipTips() { this.tipsOff = true; this.tip = null; }

  // ---------- sound for what happens (decision 89) ----------
  private toastSound(tm: { text: string; who?: { kind: 'npc' | 'hunter' | 'rival'; id: number }; say?: string }) {
    const key = Object.keys(TOAST_FX).find((k) => tm.text.startsWith(k) || tm.text.startsWith(t(k)));
    if (key) sfx.sfx(TOAST_FX[key]); else if (!tm.who) sfx.sfx('toast');
    if (tm.who && tm.say) {
      const words = tm.say.split(/\s+/).length, syl = Math.max(2, Math.min(7, Math.round(words * 0.9)));
      const grumpy = /😤|🙅|😠|no\b|leave me|go away|not/i.test(tm.text + tm.say), happy = /!|😍|🙂|♥|sure|of course|take/i.test(tm.say);
      if (tm.who.kind === 'hunter') sfx.voice(92, syl, 'grumpy');
      else if (tm.who.kind === 'rival') this.later(() => sfx.voice(185 + tm.who!.id * 23, syl, 'happy'), 40);
      else { const n = this.s.npcs[tm.who.id]; const pitch = 150 + ((n?.id ?? 0) * 37 % 9) * 14 + (n?.role === 'worker' ? -20 : 0); this.later(() => sfx.voice(pitch, syl, grumpy ? 'grumpy' : happy ? 'happy' : 'flat'), 60); }
    }
  }
  private movementSound(now: number) {
    const s = this.s, r = s.runner;
    if (s.travel !== this.lastTravel) {
      if (s.travel) sfx.sfx(({ walk: 'gate', subway: 'subway', lift: 'lift', van: 'van' } as const)[s.travel.mode]);
      this.lastTravel = s.travel;
    }
    if (s.travel || s.result || !this.started) { this.lastPos = null; return; }
    if (this.lastPos) this.stepAcc += dist(this.lastPos, r.pos);
    this.lastPos = { ...r.pos };
    const cell = grid(s).cellAt(r.pos) as string;
    if (cell === 'd' && this.lastCell !== 'd') sfx.sfx('door', 0.15);
    this.lastCell = cell;
    if (this.stepAcc >= 3 && now - this.lastStepAt > 240 && !r.sleep && !r.hiding) {
      this.stepAcc = 0; this.lastStepAt = now;
      sfx.step(['P', 'B', 'f'].includes(cell) ? 'grass' : ['i', 'c', 'l', 'y', 'z', 'd'].includes(cell) ? 'floor' : 'street');
    }
    if (this.stepAcc > 6) this.stepAcc = 3;
    this.pigeonSound(now);
  }
  /** Pigeons you can hear (decision 152): soft coos near a flock on the ground or perched, wings when the nearest takes off or lands. */
  private pigeonSound(now: number) {
    const s = this.s, r = s.runner;
    if (r.sleep || r.hiding) return;
    const near = nearFlock(s, tileToCell(r.pos), 6);
    if (!near) { this.flockSeen = null; return; }
    const prev = this.flockSeen;
    if (prev && prev.key === near.f.key && prev.st !== near.st && (prev.st === 'fly' || near.st === 'fly')) sfx.sfx('flutter', 0.1);
    this.flockSeen = { key: near.f.key, st: near.st };
    if (near.st === 'fly' || now < this.nextCooAt) return;
    const feeding = r.idle?.verb === 'pigeons';
    this.nextCooAt = now + (feeding ? 2200 + Math.random() * 2600 : 4500 + Math.random() * 6000);
    sfx.sfx('coo', 0.12);
  }
  musicFor(): sfx.MusicState {
    const s = this.s, r = s.runner, here = huntersHere(s);
    if (s.result) return 'off';
    if (here.some((h) => h.mode === 'chase')) return 'chase';
    if (r.sleep) return 'sleep';
    if (here.some((h) => h.mode === 'investigate' || h.suspicion >= 40) || s.ping.warned) return 'tension';
    // Quiet moments sound quiet (QA feedback): sitting, relaxing or waiting on a wash softens the score.
    if (r.hiding || r.idle || ['i', 'c', 'l', 'y', 'z'].includes(grid(s).cellAt(r.pos) as string)) return 'hidden';
    const h = hour(s.t);
    return h >= 21 || h < 6 ? 'night' : 'day';
  }

  // ---------- toasts ----------
  /** Who last got a bubble, and when (ms). */
  private saidAt = new Map<string, number>();
  /** The newest line still waiting for its speaker's bubble gap, per speaker. */
  private saysLater = new Map<string, { who: Bubble['who']; say: string; at: number }>();
  /** One bubble over anyone's head at a time (QA notes): it shows for BUBBLE.show ms and fades over BUBBLE.fade; the same
   *  person speaks again at most every BUBBLE.gap ms. A line that comes sooner waits (only the newest), so nothing stacks. */
  /** A hunter's radio line: the flash at the top (callsign and look from radioLook), and, only in earshot, a squelch and a
   *  light tick on the phone (QA round, Dec 2026). */
  private radioCall(hid: number, say: string) {
    const s = this.s, h = s.hunters.find((x) => x.id === hid), id = ++this.radioId;
    this.radio = { id, text: sayParts(say).text, call: h ? callsign(h.name, h.id) : undefined, look: 'default' };
    this.later(() => { if (this.radio?.id === id) { this.radio = null; this.emit(); } }, RADIO_MS);
    if (h && h.district === s.d && Math.hypot(h.pos.x - s.runner.pos.x, h.pos.y - s.runner.pos.y) <= RADIO_EARSHOT) { sfx.squelch(); sfx.buzz(8); }
  }
  private say(who: Bubble['who'], say: string, now: number) {
    // The hunters' radio is theirs alone unless you can hear it (📻 Police scanner, tapped radios: owner's QA round).
    if (who.kind === 'hunter' && isRadio(say) && !hearsRadio(this.s)) return;
    const k = `${who.kind}${who.id}`, last = this.saidAt.get(k) ?? -1e9;
    if (now - last < BUBBLE.gap) { this.saysLater.set(k, { who, say, at: last + BUBBLE.gap }); return; }
    this.saidAt.set(k, now);
    if (who.kind === 'hunter' && isRadio(say)) this.radioCall(who.id, say);
    this.bubbles = [...this.bubbles.filter((b) => b.who.kind !== who.kind || b.who.id !== who.id), { who, say, until: now + BUBBLE.show + BUBBLE.fade, at: now }];
  }
  private updateToasts(now: number) {
    const heard = hearsRadio(this.s);
    for (const tm of this.s.toasts) {
      if (this.seenToast.has(tm)) continue;
      this.seenToast.add(tm);
      // Radio you can't hear (no 📻 scanner, radios not tapped): no line, no bubble, no voice.
      if (!heard && (radioToast(tm.text) || (!tm.text && tm.who?.kind === 'hunter' && !!tm.say && isRadio(tm.say)))) continue;
      if (tm.who && tm.say && !this.s.result) this.say(tm.who, tm.say, now);
      this.toastSound(tm);
      if (!tm.text) continue; // a reaction: bubble only
      if (!this.logOpen) this.unread++;
      // The log line itself stays in the log. A heard radio relay comes in over the radio flash; anything else that only
      // the line said floats up off the runner as a world cue.
      if (radioToast(tm.text)) { if (!this.radio) this.radioRelay(tm.text); continue; }
      const c = this.s.result ? null : toastCue(untranslate(tm.text));
      if (c) this.cue(c.word, c.tone, splitLead(tm.text).icon ?? undefined, c.big);
    }
    // Lines that waited for their speaker's last bubble to clear (one bubble a head, QA notes).
    if (!this.s.result) for (const [k, q] of this.saysLater) if (now >= q.at) { this.saysLater.delete(k); this.say(q.who, q.say, now); }
    this.bubbles = this.bubbles.filter((b) => b.until > now);
  }
  /** A radio relay you can hear (📻 lines from the sim, not a hunter's own words): the radio flash, without a callsign. */
  private radioRelay(text: string) {
    const id = ++this.radioId;
    this.radio = { id, text: splitLead(text).text, look: 'default' };
    this.later(() => { if (this.radio?.id === id) { this.radio = null; this.emit(); } }, RADIO_MS);
  }
  /** A world cue: a word that floats up off the runner, in place of the old toast over the street. */
  private cue(word: string, tone: Pop['tone'], icon?: string, big = false) {
    if (!this.started) return;
    this.popAt({ at: this.s.runner.pos }, word, tone, icon, true, big ? CUE_MS.big : CUE_MS.small);
  }

  // ---------- the director (decision 88) ----------
  private beatCard(kind: string, kicker: string, title: string, sub = '', hunter?: Beat['hunter'], pips?: Beat['pips']) {
    const b: Beat = { id: this.uid++, kind, meaning: beatMeaning(kind), kicker, title, sub, hunter, pips };
    // The run's end always takes the screen; anything else waits for the day card to go (one big headline at a time).
    if (this.dayCard && !this.s.result) this.beatHeld = b;
    else { this.beat = b; if (this.s.result) this.dayCard = null; }
  }
  /** Shows the waiting day card (the newest day, if two rolled over while you were busy). */
  private openDayCard(now: number) {
    if (this.dayPending === null) return;
    this.dayCard = { id: this.uid++, at: now, ...dayCardText(this.dayPending) };
    this.dayPending = null;
    sfx.heartbeat(); sfx.boom(0.5); sfx.buzz([30, 60, 30]);
    this.emit();
  }
  private runDayCard(now: number) {
    if (this.dayCard && now - this.dayCard.at >= DAY_CARD_MS) {
      this.dayCard = null;
      if (this.beatHeld) { this.beat = { ...this.beatHeld, id: this.uid++ }; this.beatHeld = null; }
      this.emit();
    }
  }
  private pulseFx(kind: string) { this.fx = { id: this.uid++, kind }; }
  private director(now: number) {
    const s = this.s;
    const day = dayOf(s.t), chasing = huntersHere(s).some((h) => h.mode === 'chase') && !s.result;
    const p: Prev = { d: s.travel ? -1 : s.d, day, clues: s.runner.clues, wanted: s.wanted, ping: s.ping.last?.t ?? 0, log: s.log.length, chase: chasing, tick: this.prev?.tick ?? 0, heart: this.prev?.heart ?? 0 };
    this.movementSound(now);
    sfx.lidRain(s.runner.hiding && !s.travel && !s.result && !this.paused() ? weatherAt(s.t).rain : 0);
    if (!this.cine && !s.result) sfx.music(this.musicFor(), s.wanted);
    if (!this.prev) { this.prev = p; return; }
    const o = this.prev;
    if (chasing !== o.chase) sfx.chase(chasing, 132 + s.wanted * 14);
    this.flags.chased = chasing;
    if ((p.d >= 0 && o.d >= 0 && p.d !== o.d) || (p.d >= 0 && o.d === -1)) {
      const d = district(s), n = huntersHere(s).length;
      this.loccard = { id: this.uid++, small: clock(s.t), title: d.name.toUpperCase(), color: d.color, crest: d.icon, sub: t('{0} hunter{1} here{2}', n, n === 1 ? '' : 's', s.hunters.some((h) => h.nemesis && h.district === s.d) ? t(' · your nemesis is here') : '') };
      sfx.whoosh(1); sfx.boom(0.35);
    }
    if (day > o.day) this.dayPending = day;
    if (p.clues > o.clues) {
      this.beatCard('clue', t('Key shard'), p.clues >= CLUES ? t('KEY DECRYPTED') : t('SHARD RECOVERED'), p.clues >= CLUES ? t('Backdoor: {0} {1}', CITY[s.exit.d].icon, CITY[s.exit.d].name) : '', undefined, p.clues >= CLUES ? undefined : { n: p.clues, of: CLUES });
      this.pulseFx('data'); sfx.chime(p.clues >= CLUES ? [523, 659, 784, 1047, 1319] : undefined); sfx.buzz(50);
      this.hitStopUntil = now + HIT_STOP_MS; sfx.boom(0.6);
    }
    if (p.wanted > o.wanted) { this.beatCard('wanted', t('Heat rising'), t('WANTED {0}', '★'.repeat(p.wanted)), t('Sharper eyes, faster feet')); sfx.slam(); this.pulseFx('spot'); sfx.buzz([60, 40, 60]); }
    if (p.ping !== o.ping && p.ping) { this.pulseFx('ping'); sfx.radar(); sfx.buzz(30); }
    for (const e of s.log.slice(o.log)) {
      if (e.kind === 'escaped') { const gr = e.grade === undefined ? '' : ['C', 'B', 'A', 'S'][e.grade]; this.beatCard('lost', gr ? t('Grade {0}', gr) : t('Out of sight'), t('LOST THEM'), `${e.mins ? t('{0} min on the run', e.mins) : ''}${e.near !== undefined ? t(' · {0} tiles at the closest', e.near) : ''}`); sfx.chase(false); sfx.relief(); if ((e.grade ?? 0) >= 2) sfx.chime([659, 784, 988, 1319]); }
      if (e.kind === 'rival') {
        const left = (s.rivals ?? []).filter((x) => x.caught === null).length;
        this.beatCard('rival', t('Another hacker down'), e.text.split(' ')[0].toUpperCase() + ' CAUGHT', left ? t('{0} still out there · fewer to split the hunt', left) : t('You are the last one they hunt'));
        sfx.boom(0.4); sfx.buzz([40, 30, 40]);
      }
      if (e.kind === 'joker') { sfx.glitch(); sfx.whoosh(0.7); this.pulseFx('joker'); }
    }
    this.rewards(now);
    if (s.ping.warned && !s.travel && this.speed > 0 && now - p.tick > 1000) { sfx.clock(); p.tick = now; }
    const empty = (Object.keys(s.runner.needs) as Need[]).some((k) => s.runner.needs[k] <= 0);
    this.flags.starving = empty && !s.result;
    if (empty && this.speed > 0 && now - p.heart > 1700) { sfx.heartbeat(); p.heart = now; }
    this.prev = p;
  }
  /** Answers every reward the rules queued since the last frame (decision 170): a pop where it was earned, a chime that
   *  climbs with each gain in a row, a buzz. Nothing here changes a rule. */
  private rewards(now: number) {
    const rp = this.s.rpg;
    if (!rp) return;
    for (const e of rp.fx) {
      if (e.n <= this.fxSeen) continue;
      this.fxSeen = e.n;
      this.reward(e, now);
    }
  }
  private popAt(e: { at?: Pos }, text: string, tone: Pop['tone'], icon?: string, big = false, ms?: number) {
    const c = tileToCell(e.at ?? this.s.runner.pos), sc = toScreen(this.view, c.x, c.y);
    // Pops fan out a little so two at once stay readable (a boxed cue is ~26 pt tall, so they step 30).
    const k = this.pops.length;
    const pop: Pop = { id: this.uid++, text, icon, tone, big, ms, x: sc.x + ((k % 3) - 1) * 26, y: sc.y - 64 - (k % 4) * 30 };
    this.pops = [...this.pops, pop].slice(-8);
    this.later(() => { this.pops = this.pops.filter((x) => x !== pop); this.emit(); }, ms ?? (big ? 1500 : 1100));
  }
  private climb(now: number) {
    this.ladder = now - this.ladderAt < LADDER_MS ? Math.min(14, this.ladder + 1) : 0;
    this.ladderAt = now;
    return this.ladder;
  }
  /** A reward line the sim never logs (a contract, a set bonus): into the log, and a big gold cue on the street. */
  private rewardLine(text: string, word: string) {
    const tm = { t: this.s.t, text };
    this.seenToast.add(tm); this.s.toasts.push(tm);
    if (this.s.toasts.length > 30) this.s.toasts.shift();
    if (!this.logOpen) this.unread++;
    this.cue(word, 'gold', splitLead(text).icon ?? undefined, true);
  }
  private reward(e: RpgFx, now: number) {
    if (e.kind === 'xp') { this.popAt(e, `+${e.v}`, 'xp'); sfx.pickup(this.climb(now)); sfx.buzz(8); }
    if (e.kind === 'need') { this.popAt(e, `+${e.v}`, 'need', { thirst: 'water', hunger: 'food', energy: 'zzz' }[e.need!]); sfx.pickup(this.climb(now), 0.7); sfx.buzz(10); }
    if (e.kind === 'close') {
      this.popAt(e, `${e.text === 'perfect' ? 'GHOSTED' : t('CLOSE CALL')} +${e.v}`, e.text === 'perfect' ? 'gold' : 'good', 'hide', true);
      this.slowUntil = now + CLOSE_SLOW_MS;
      sfx.heartbeat(1.2); sfx.pickup(this.climb(now) + 4); sfx.buzz([20, 70, 20]);
      this.pulseFx(e.text === 'perfect' ? 'gold' : 'good');
    }
    if (e.kind === 'grade') { this.popAt(e, `${e.text} +${e.v}`, e.text === 'S' ? 'gold' : 'good', undefined, true); sfx.buzz(e.text === 'S' ? [30, 40, 30, 40, 60] : 20); }
    if (e.kind === 'level') {
      this.levelAt = now;
      this.lvlQueue.push({ level: e.v ?? this.s.rpg?.level ?? 1, bonus: e.text === 'bonus' });
      // The level-up screen takes it from here (decision 171). On a trip, behind a door, in a chat or a chase it waits: a pop says so.
      if (!this.levelReady()) { this.popAt(e, e.text === 'bonus' ? t('{0} PICK', CAT.skill.One.toUpperCase()) : t('LEVEL {0}', e.v), 'gold', 'star', true); this.pulseFx('gold'); sfx.chime([523, 659, 784, 1047]); sfx.buzz([20, 30, 50]); }
    }
    if (e.kind === 'loot') {
      const tier = e.tier ?? 0;
      this.popAt(e, RARITY[tier].name.toUpperCase(), (['xp', 'rare', 'epic', 'gold'] as const)[tier], e.text, tier >= 1);
      sfx.pickup(4 + tier * 4); if (tier >= 2) { sfx.chime(tier === 3 ? [523, 784, 1047, 1319, 1568] : [659, 988, 1319]); this.pulseFx(tier === 3 ? 'gold' : 'joker'); }
      sfx.buzz(tier >= 2 ? [30, 40, 80] : 14);
    }
    if (e.kind === 'cover') { this.popAt(e, t('COVER ×{0}', e.v), 'good'); sfx.pickup(2 + (e.v ?? 1) * 2, 0.6); sfx.buzz(6); }
    if (e.kind === 'coverLost' && (e.v ?? 1) >= 3) { this.popAt(e, t('COVER LOST'), 'bad'); sfx.sfx('locked'); }
    if (e.kind === 'contract') { this.rewardLine(`✅ ${e.text}`, t('CONTRACT DONE')); sfx.chime([784, 988, 1175]); sfx.buzz([15, 30, 15]); }
    if (e.kind === 'set') { this.rewardLine(e.text ?? '', t('SET ×{0}', e.v ?? 2)); sfx.chime([523, 784, 1047]); }
    if (e.kind === 'lockdown') { this.beatCard('wanted', t('The backdoor is open'), 'LOCKDOWN', t('Every hunter is coming')); sfx.alarm(); sfx.slam(); this.pulseFx('spot'); sfx.buzz([80, 40, 80, 40, 120]); }
    this.emit();
  }
  /** What the reward strip under the needs shows. */
  rewardInfo() {
    const s = this.s, rp = s.rpg;
    if (!rp) return null;
    const need = levelNeed(rp.level);
    return { level: rp.level, k: Math.min(1, rp.xp / need), cover: coverMult(s), picks: rp.picks, score: runScore(s), breath: s.runner.breath === undefined ? 1 : s.runner.breath / breathMax(s), sprint: sprinting(s), winded: !!s.runner.winded };
  }
  /** The OS reduced-motion setting, pushed in by the UI: no intro dolly, a catch lock that just appears. */
  reducedMotion = false;
  /** The catch sequence (decision 163): when it began (0: no catch), and the phases it has been through, in order. */
  catchAt = 0;
  catchSeen: CatchPhase[] = [];
  /** The phase the catch is in now, or null when there is none. */
  catchNow(now: number): CatchPhase | null { return this.catchAt ? catchPhase(now - this.catchAt) : null; }
  private catchTick(now: number) {
    if (!this.catchAt) { this.view.caught = 0; return; }
    const ph = catchPhase(now - this.catchAt);
    if (this.catchSeen[this.catchSeen.length - 1] !== ph) this.catchSeen.push(ph);
    this.flags.catchPhase = ph;
    this.view.caught = catchGrade(now - this.catchAt);
  }
  /** The red target lock closing on the runner, in screen pixels, for the UI overlay (Effects.tsx): null outside the lock phase onward. */
  catchLockBox(reducedMotion = false, now = this.drawNow) {
    if (!this.catchAt) return null;
    const c = tileToCell(this.s.runner.pos);
    return lockBox(now - this.catchAt, toScreen(this.view, c.x, c.y), this.view.w, this.view.h, reducedMotion);
  }
  /** The frame clock the world and its people animate on: it stops at the moment of the catch for the freeze frame. */
  worldClock(now: number, dtMs: number) {
    const frozen = this.catchAt > 0 && now - this.catchAt < CATCH.freeze;
    return frozen ? { now: this.catchAt, dt: 0 } : { now, dt: dtMs };
  }
  /** How a run ends (decision 88). */
  private ending(now: number) {
    const s = this.s, res = s.result!;
    sfx.music('off'); sfx.lidRain(0);
    this.radio = null;
    this.flags.chased = false; this.flags.starving = false;
    this.flags.ending = true; this.flags.endKind = res.kind;
    if (res.kind === 'caught') {
      // The freeze frame holds still, then the slow push-in starts (the run still ends when it always did).
      this.cine = { from: this.cineVal, to: CINE.end, t0: now + CATCH.freeze };
      const h = res.by !== undefined ? s.hunters.find((x) => x.id === res.by) : undefined;
      // No everyday chatter over the arrest (playtest feedback): only the hunter's radio call, in corp colours.
      this.bubbles = []; this.saysLater.clear();
      if (h) this.bubbles = [{ who: { kind: 'hunter', id: h.id }, say: catchLine(h, /dumpster/.test(res.text) ? 'dumpster' : 'grab'), until: now + CINE.ms + 2400, tone: 'catch', at: now }];
      this.beatCard('caughtby', h?.nemesis ? t('☠ Your nemesis') : t('Corp hunter'), 'CAUGHT', h ? t('by {0}', h.name) : '', h ? { app: h.app, nemesis: !!h.nemesis, name: h.name } : undefined);
      this.catchAt = now;
      sfx.sting(); this.later(() => sfx.buzz([80, 50, 200]), 450); this.later(() => sfx.slam(), CATCH.freeze + CATCH.grade + CATCH.lock);
    } else if (res.kind === 'win') {
      this.cine = { from: this.cineVal, to: 0.3, t0: now };
      this.flags.cinebars = true;
      this.pulseFx('white');
      this.beatCard('win', t('{0} days · {1} shards', SURVIVE_DAYS, CLUES), 'ESCAPED', '');
      sfx.fanfare(); sfx.whoosh(2.4); sfx.buzz([30, 60, 30, 60, 120, 60, 200]);
      // Then the score itself turns major and carries you through the debrief.
      this.later(() => { if (this.s.result?.kind === 'win') sfx.music('victory'); }, 4200);
    } else {
      this.beatCard('collapse', t('Your body gave out'), 'COLLAPSED', '');
      sfx.flatline(); sfx.buzz([100, 800, 100, 1200, 100]);
    }
  }

  // ---------- loop ----------
  /**
   * Frame pacing (playtest feedback, replaces decision 74's 30 fps play): never below 60 fps, and up to 120
   * on ProMotion screens whenever anything moves. Only a still screen (paused, an overlay over a paused game,
   * the end card) drops to 60.
   */
  targetFps(now: number) {
    const s = this.s;
    if (this.cine || this.overview || this.departFx || this.arriveFx || (s.result && now < this.endAt)) return 120;
    if (!this.started || s.result) return 60;
    const still = !this.tip && (this.paused() || (!s.travel && this.speed === 0));
    return still ? 60 : 120;
  }
  /** Advances the game. Returns false when this display frame should be skipped (frame pacing). */
  frame(now: number): boolean {
    this.frameNow = now;
    // Skip only frames that come early for the target (a 120 Hz display at 60 fps shows every other one).
    if (now - this.last < 1000 / this.targetFps(now) - 2) return false;
    this.pollPad(now);
    this.busy.track(now);
    // A push only lasts while it may (a menu, a cover, a trip or the end took over): never walk on by itself.
    if (this.steering && !this.canSteer()) this.letGo();
    else if (this.held && !this.steering && this.canSteer()) this.steer(this.held.x, this.held.y, this.held.raw);
    this.peekHold();
    const dtMs = Math.min(100, now - this.last);
    this.last = now;
    const s = this.s;
    if (s.spotted && s.spotted !== this.alertFor) {
      this.alertFor = s.spotted;
      const first = !this.spottedThisRun;
      this.spottedThisRun = true;
      if (first) this.spotFreezeUntil = now + SPOT_FREEZE_MS;
      this.alert = { hunter: s.spotted.hunter, until: now + (first ? SPOT_FREEZE_MS : 1000), seen: s.spotted, ms: first ? SPOT_FREEZE_MS : 1000 };
      if (this.curMenu() && typeof this.menu === 'function') this.menu = null;
      this.alertbar = this.uid++;
      sfx.sting(); sfx.buzz([40, 30, 80]);
      this.pulseFx('spot');
    }
    if (this.started) this.director(now);
    if (this.sprintTap && !s.runner.path.length && !s.runner.queue.length) this.sprintTap = false;
    if (this.started && !s.result) setSprint(s, this.sprintKey || (this.sprintStick && this.steering) || this.sprintTap);
    this.timeScale += ((this.tip ? 0 : now < this.slowUntil ? 0.35 : 1) - this.timeScale) * Math.min(1, dtMs / 120);
    if (this.timeScale < 0.01 || now < this.spotFreezeUntil || now < this.hitStopUntil) this.timeScale = 0;
    if (s.result && !this.endAt) {
      this.menu = null; this.mapOpen = this.logOpen = false; this.jOpen = false; this.lvl = null;
      this.endAt = now + (s.result.kind === 'collapsed' ? 4800 : CINE.ms + 900);
      this.ending(now);
    }
    this.catchTick(now);
    if (this.overview && this.overview.phase === 'in' && now - this.overview.t0 >= OVERVIEW_MS) { this.overview = null; this.emit(); }
    // A couch or safehouse just offered: pause, pull back and show where it is (playtest feedback).
    if (s.escort && s.escort !== this.escortShown) {
      // Picking up a walk from your GPS (decision 138) is no news: no second pull-back.
      const prev = this.escortShown as typeof s.escort, again = !!prev && prev.at.x === s.escort.at.x && prev.at.y === s.escort.at.y;
      this.escortShown = s.escort;
      if (!again && !this.overview && this.started && !s.result && !s.travel) { this.overview = { phase: 'out', t0: now, kind: 'bed' }; this.menu = null; sfx.whoosh(1.2); this.emit(); }
    }
    // Setting off for another district: hold the clock while the camera pulls back and drifts that way.
    if (s.travel && s.travel !== this.departSeen) {
      this.departSeen = s.travel;
      if (this.started && !s.result) {
        const { dir, screenDir } = tripDir(s.travel.from, s.travel.to);
        const icon = ({ walk: '🚶', lift: '🚗', subway: '🚇', van: '🚚' } as const)[s.travel.mode];
        // Start from exactly what's on screen now, so the pull-back never jumps (playtest feedback).
        this.departFx = { t0: now, cam: { ...this.view.cam }, cy: this.view.cy, tw: this.view.tw, dir, screenDir, label: `${icon} ${CITY[s.travel.to].icon} ${CITY[s.travel.to].name}` };
        this.menu = null; this.mapOpen = false; this.logOpen = false;
        sfx.whoosh(1.8);
        this.emit();
      }
    }
    if (this.departFx && now - this.departFx.t0 >= DEPART_MS) { this.departFx = null; this.emit(); }
    if (this.arriveFx && now - this.arriveFx.t0 >= ARRIVE_MS) { this.arriveFx = null; this.emit(); }
    const riding = s.travel;
    this.runHideout(now);
    this.runIntro(now);
    this.runBreakout(now);
    if (this.started && !s.result && !this.cine && !this.breakout && !this.overview && !this.departFx && !this.arriveFx) {
      const overlay = this.paused();
      const mult = overlay ? 0 : s.onboard ? 1 : s.runner.sleep ? SLEEP_FF : s.runner.idle && !s.runner.queue.length ? Math.max(IDLE_FF, SPEED_MULT[this.speed]) : SPEED_MULT[this.speed];
      let minutes = (s.travel ? (s.travel.arrive - s.travel.depart) * (dtMs / TRANSIT_MS) : (dtMs / 1000) * MIN_PER_SEC * mult) * this.timeScale;
      while (minutes > 0 && !s.result) {
        const slice = Math.min(0.25, minutes);
        tick(s, slice);
        minutes -= slice;
      }
      // Stepped out in the new district: fly back in (the departure shot in reverse).
      if (riding && !s.travel && !s.result) { this.arriveFx = { t0: now, dir: tripDir(riding.from, riding.to).dir }; this.menu = null; sfx.whoosh(1.2); this.emit(); }
    }
    // Traffic (decision 188): every honk in your district sounds, the ones at you and the ones at someone else.
    if (s.honkAt !== undefined && s.honkAt !== this.honkHeard) { this.honkHeard = s.honkAt; sfx.sfx('honk'); }
    this.camera(now, dtMs);
    this.checkPin();
    this.nightCues();
    this.runDayCard(now);
    this.checkTips(now);
    if (this.lvl?.phase === 'burst' && now - this.lvl.at >= this.lvl.ms) this.startSpin(now);
    this.spinFrame(now);
    // Busy states take turns: the next waiting screen (level-up, joker draft, ...) opens once nothing is busy.
    this.busy.pump(now, this.stageFree());
    if (this.screen === 'none' && s.result && this.endAt && now >= this.endAt) { this.settleRun(); this.screen = 'result'; this.later(() => { sfx.slam(); sfx.buzz(60); }, 150); if (s.result.kind === 'win') this.later(() => sfx.chime(), 400); }
    this.updateToasts(now);
    this.dt = dtMs;
    // The HUD follows the clock and needs at 15 Hz; anything event-like (a toast, tip, card, overlay) shows the same frame.
    const sig = `${this.screen}|${this.tip?.key}|${this.pops.length ? this.pops[this.pops.length - 1].id : 0}|${this.beat?.id}|${this.dayCard?.id}|${this.radio?.id}|${this.fx?.id}|${this.loccard?.id}|${this.alertbar}|${this.flash}|${this.jOpen}|${this.lvl?.id}${this.lvl?.phase}|${this.mapOpen}|${this.logOpen}|${this.settingsOpen}|${this.menu ? 1 : 0}|${Object.values(this.flags).join()}|${s.runner.queue.length}`;
    if (sig !== this.uiSig || now - this.lastEmit >= 66) { this.uiSig = sig; this.lastEmit = now; this.emit(); }
    return true;
  }
  private dt = 16;
  private honkHeard: number | undefined;
  private torchesOn = new Set<number>();
  private warned: unknown = null;
  /** Night sounds: a click when a hunter you can see switches a flashlight on, a sting and buzz when a local is about to call. */
  private nightCues() {
    const s = this.s, r = s.runner;
    if (s.callWarn && s.callWarn !== this.warned) { this.warned = s.callWarn; sfx.warnSting(); sfx.buzz([30, 40, 30]); }
    if (!s.callWarn) this.warned = null;
    const g = grid(s);
    const on = new Set<number>();
    for (const h of huntersHere(s)) if (torchOn(s, h)) {
      on.add(h.id);
      if (!this.torchesOn.has(h.id) && !s.travel && g.lineOfSight(r.pos, h.pos) && dist(h.pos, r.pos) < 40) sfx.torchClick(1 - dist(h.pos, r.pos) / 60);
    }
    this.torchesOn = on;
  }
  private uiSig = '';
  private lastEmit = -1e9;
  /** The follow camera before the 📡 overview blends in. */
  private base = { cam: { x: 0, y: 0 }, cy: 0, tw: 64 };
  private camera(now: number, dtMs: number) {
    const view = this.view, s = this.s, b = this.base;
    b.tw = this.tw(now);
    view.top = this.layout.top; view.bottom = this.layout.bottom;
    const want = (view.top + view.bottom) / 2 + b.tw * 0.18;
    b.cy = b.cy ? b.cy + (want - b.cy) * Math.min(1, dtMs / 200) : want;
    // While leaving, the camera stays where you set off: the departure shot pulls back from there, not from where you'll arrive.
    const leaving = s.travel && (this.departFx || this.departSeen !== s.travel);
    const lv = s.travel ? null : runnerLevel(s);
    const target = tileToCell(s.travel && !leaving ? s.travel.at : lv ? lv.pos : s.runner.pos);
    // Up on the roofs (decision 174) the camera rises with you: a storey is 0.2 tiles up the screen, 0.4 cells back on both axes.
    if (lv?.h) { target.x -= 0.4 * lv.h; target.y -= 0.4 * lv.h; }
    if (!this.started) {
      target.x += Math.sin(now / 9000) * 4.5; target.y += Math.cos(now / 11000) * 3.5;
      if (!this.cine) this.cineVal += (0.5 - this.cineVal) * Math.min(1, dtMs / 900);
    }
    const k = Math.min(1, dtMs / 250);
    if (!b.cam.x && !b.cam.y) b.cam = { ...view.cam };
    if (Math.hypot(target.x - b.cam.x, target.y - b.cam.y) > 6) b.cam = { ...target };
    b.cam = { x: b.cam.x + (target.x - b.cam.x) * k, y: b.cam.y + (target.y - b.cam.y) * k };
    // The hideout's shots (decision 159): the camera is scripted, and the last shot ends on the street's opening frame.
    if (this.screen === 'breakout') {
      const f = hideoutFrame(now - this.hideoutSet.t0, this.hideoutSet.exits, this.hideoutSet.side), H = this.hideoutSet;
      view.cam = { x: H.ox + f.cam.x, y: H.oz + f.cam.z };
      view.tw = baseTw(view.w, view.h) * ZOOMS[this.zoom % ZOOMS.length] * f.cam.zoom;
      view.cy = b.cy; b.cam = { ...view.cam }; b.tw = view.tw;
      return;
    }
    if (this.screen === 'intro' && this.intro3d) {
      // The intro's shots (decision 162): scripted camera, in cells around where the hideout stands.
      const f = introFrame(this.introIdx, now - this.introT0, this.reducedMotion, this.introPlace), o = this.introStage()!;
      view.cam = { x: o.ox + f.cam.x, y: o.oz + f.cam.z };
      view.tw = baseTw(view.w, view.h) * ZOOMS[this.zoom % ZOOMS.length] * f.cam.zoom;
      view.cy = b.cy; b.cam = { ...view.cam }; b.tw = view.tw;
      return;
    }
    const d = this.departFx;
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
    if (a) {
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
    // 📡 overview: the whole district fits between the top of the screen and the card at the bottom.
    const o = this.overview, e = o ? ease(Math.min(1, (now - o.t0) / OVERVIEW_MS)) : 0, f = o ? (o.phase === 'in' ? 1 - e : e) : 0;
    if (f > 0) {
      const g = grid(s), top = 12 + this.insetTop, bottom = view.h - this.overviewCard;
      // A couch or safehouse frames just you and where you'll sleep, with some street around; 📡 frames the district.
      let x0 = 0, y0 = 0, x1 = g.CW, y1 = g.CH;
      const goal = gpsGoal(s);
      if (o!.kind === 'bed' && goal) {
        const a = tileToCell(s.runner.pos), c = tileToCell(goal.at), pad = 4;
        x0 = Math.min(a.x, c.x) - pad; x1 = Math.max(a.x, c.x) + pad; y0 = Math.min(a.y, c.y) - pad; y1 = Math.max(a.y, c.y) + pad;
        // Whoever you're going with stays in the shot.
        if (goal.npc !== null) { const h = tileToCell(s.npcs[goal.npc].pos); x0 = Math.min(x0, h.x - pad); x1 = Math.max(x1, h.x + pad); y0 = Math.min(y0, h.y - pad); y1 = Math.max(y1, h.y + pad); }
        // Shard signals here stay in the shot too (playtest feedback).
        for (const cl of s.clues) if (cl.d === s.d && cl.known) {
          const h = tileToCell(cl.hint), R = cl.r / SCALE + 1;
          x0 = Math.min(x0, h.x - R); x1 = Math.max(x1, h.x + R); y0 = Math.min(y0, h.y - R); y1 = Math.max(y1, h.y + R);
        }
      }
      const cw = x1 - x0, ch = y1 - y0;
      const fitTw = Math.min(b.tw, (view.w * 0.86) / ((cw + ch) / 2), ((bottom - top) * 0.94) / ((cw + ch) / 4 + 0.6));
      const fit = { cam: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, cy: (top + bottom) / 2, tw: fitTw };
      const lerp = (a: number, c: number) => a + (c - a) * f;
      // Zoom on a log scale so the pull-back feels even all the way.
      view.tw = Math.exp(lerp(Math.log(b.tw), Math.log(fit.tw)));
      view.cam = { x: lerp(b.cam.x, fit.cam.x), y: lerp(b.cam.y, fit.cam.y) };
      view.cy = lerp(b.cy, fit.cy);
    } else { view.tw = b.tw; view.cam = { ...b.cam }; view.cy = b.cy; }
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
    const ring = (p: { x: number; y: number }, color: string, label: string, i: number) => this.ring(ctx, p, color, label, i, now, a);
    this.signalRings(ctx, now, a);
    // Where you're headed: the same gold ring in every zoom-out (decision 138), and your friend if they're not at your side.
    const e = gpsGoal(s);
    if (e) {
      const ec = tileToCell(e.at), host = e.npc !== null ? s.npcs[e.npc] : null;
      ring(toScreen(view, ec.x, ec.y), GPS, `${goalIcon(e)} ${e.lift !== undefined ? `→ ${CITY[e.lift].name}` : e.npc === null ? t('SAFEHOUSE') : (host ? t('{0}\'s place', host.name) : t('Their place'))}`.toUpperCase(), 7);
      if (host && dist(host.pos, s.runner.pos) > 12) { const hc = tileToCell(host.pos); this.ring(ctx, toScreen(view, hc.x, hc.y), GPS, (host.name ?? '').toUpperCase(), 8, now, a * 0.8, 0.7); }
    }
    if (o.kind !== 'bed' || revealing(s)) huntersHere(s).forEach((h, i) => {
      const c = tileToCell(h.pos);
      ring(toScreen(view, c.x, c.y), h.nemesis ? '#ff3bd4' : '#ff3b4f', h.mode === 'chase' ? t('{0} · CHASING', h.name) : h.mode === 'investigate' ? t('{0} · searching', h.name) : h.name, i);
    });
    const rc = tileToCell(s.runner.pos);
    ring(toScreen(view, rc.x, rc.y), '#3ddc84', 'YOU', 99);
    ctx.restore();
  }
  /** A pulsing highlight ring with a label (zoom-outs). */
  private ring(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, color: string, label: string, i: number, now: number, a: number, size = 1) {
    const pulse = (Math.sin(now / 260 + i) + 1) / 2, R = (15 + pulse * 5) * size, y = p.y - 6;
    ctx.globalAlpha = a; ctx.lineWidth = 3; ctx.strokeStyle = color;
    ctx.beginPath(); ctx.arc(p.x, y, R, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = a * 0.35; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, y, R + 7 + pulse * 4, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = a;
    ctx.font = '800 11px system-ui, -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,10,18,0.85)'; ctx.strokeText(label, p.x, y - R - 6);
    ctx.fillStyle = color; ctx.fillText(label, p.x, y - R - 6);
  }
  /** Every shard signal in this district, outlined at its true size, so a zoom-out never loses it. */
  private signalRings(ctx: CanvasRenderingContext2D, now: number, a: number) {
    const s = this.s, view = this.view;
    for (const c of s.clues) if (c.d === s.d && c.known) {
      const h = tileToCell(c.hint), p = toScreen(view, h.x, h.y), R = c.r / SCALE;
      const rx = (R * view.tw) / Math.SQRT2, ry = rx / 2;
      ctx.globalAlpha = a; ctx.lineWidth = 2.5; ctx.strokeStyle = '#2ee6ff';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, Math.max(rx, 14), Math.max(ry, 7), 0, 0, Math.PI * 2); ctx.stroke();
      ctx.font = '800 11px system-ui, -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const label = t('SHARD SIGNAL'), ly = p.y - Math.max(ry, 7) - 6, tw = ctx.measureText(label).width, gs = 13;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,10,18,0.85)'; ctx.strokeText(label, p.x + (gs + 3) / 2, ly);
      ctx.fillStyle = NEON.cyan; ctx.fillText(label, p.x + (gs + 3) / 2, ly);
      // The signal glyph is the game's own sprite, never the 📶 emoji (#63).
      drawGlyph(ctx, 'signal', p.x - tw / 2 - 1 - 1, ly - 4, gs, NEON.cyan, 1.8);
    }
  }
  /** Draws the world plus the spotlight and target lock, onto any 2D context. */
  draw(ctx: CanvasRenderingContext2D, now: number) {
    this.drawNow = now;
    // Edge arrows only once the run is on: over the title and briefing they sat on top of the logo.
    this.view.marks = this.started && !this.breakout;
    this.view.calm = this.reducedMotion;
    this.view.stage = this.stageNow();
    this.view.scene = sceneFor(this.screen, this.started);
    const cm = this.curMenu(), wc = this.worldClock(now, this.dt);
    setGlows(this.glowsNow(now));
    setPin(this.pinShown());
    drawWorld(ctx, this.view, this.s, wc.now, wc.dt, this.bubbles, cm ? cm.at() : null, this.tip ? this.tip.at() : null, this.liveWaypoints(this.clk.now()));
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
    ctx.save();
    ctx.globalAlpha = Math.min(1, u * 6) * (1 - Math.max(0, (u - 0.7) / 0.3));
    ctx.font = `900 ${Math.round(size)}px system-ui, -apple-system, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(4, size * 0.06); ctx.strokeStyle = 'rgba(8,10,18,0.85)'; ctx.strokeText(label, view.w / 2, cy);
    ctx.fillStyle = go ? '#3ddc84' : '#fff'; ctx.fillText(label, view.w / 2, cy);
    ctx.restore();
  }
  /** The arrival shot's overlay: out of the dark, then your ring as the camera lands on you (no words). */
  private arriveShot(ctx: CanvasRenderingContext2D, now: number) {
    const a = this.arriveFx;
    if (!a) return;
    const k = Math.min(1, (now - a.t0) / ARRIVE_MS), view = this.view;
    ctx.save();
    const marks = Math.min(1, Math.max(0, (k - 0.25) / 0.15)) * (1 - Math.max(0, (k - 0.85) / 0.15));
    if (marks > 0) {
      this.signalRings(ctx, now, marks);
      const at = tileToCell(this.s.runner.pos);
      this.ring(ctx, toScreen(view, at.x, at.y), '#3ddc84', '', 99, now, marks);
    }
    const fade = Math.max(0, 1 - k / 0.3);
    if (fade > 0) { ctx.globalAlpha = fade * 0.92; ctx.fillStyle = '#0b0816'; ctx.fillRect(0, 0, view.w, view.h); }
    ctx.restore();
  }
  /** The departure shot's compass: which way you're heading and where, then a fade into the map. */
  private departCompass(ctx: CanvasRenderingContext2D, now: number) {
    const d = this.departFx;
    if (!d) return;
    const k = Math.min(1, (now - d.t0) / DEPART_MS), view = this.view;
    const show = Math.min(1, Math.max(0, (k - 0.25) / 0.2)) * (1 - Math.max(0, (k - 0.85) / 0.15));
    const cx = view.w / 2, cy = (view.top + view.bottom) / 2, R = 34;
    ctx.save();
    // Where you set off from, and the shard signals here, stay marked until the fade (playtest feedback).
    const marks = Math.min(1, k / 0.15) * (1 - Math.min(1, Math.max(0, (k - 0.6) / 0.15)));
    if (marks > 0) {
      this.signalRings(ctx, now, marks);
      const at = this.s.travel ? tileToCell(this.s.travel.at) : tileToCell(this.s.runner.pos);
      this.ring(ctx, toScreen(view, at.x, at.y), '#3ddc84', 'YOU', 99, now, marks);
      ctx.globalAlpha = 1;
    }
    if (show > 0) {
      ctx.globalAlpha = show;
      ctx.fillStyle = 'rgba(10,8,24,0.72)'; ctx.beginPath(); ctx.arc(cx, cy, R + 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,214,70,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R + 10, 0, Math.PI * 2); ctx.stroke();
      // Ticks for N/E/S/W, then the needle swinging round to your heading.
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '700 9px system-ui, -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('N', cx, cy - R + 2); ctx.fillText('S', cx, cy + R - 2); ctx.fillText('W', cx - R + 3, cy); ctx.fillText('E', cx + R - 3, cy);
      const want = Math.atan2(d.screenDir.y, d.screenDir.x), swing = ease(Math.min(1, Math.max(0, (k - 0.25) / 0.35)));
      const ang = -Math.PI / 2 + (want + Math.PI / 2) * swing + Math.sin(now / 90) * 0.06 * (1 - swing);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
      ctx.fillStyle = '#ffd646'; ctx.beginPath(); ctx.moveTo(R - 6, 0); ctx.lineTo(-8, -7); ctx.lineTo(-3, 0); ctx.lineTo(-8, 7); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.font = '800 15px system-ui, -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,10,18,0.9)'; ctx.strokeText(d.label, cx, cy + R + 32);
      ctx.fillStyle = '#fff'; ctx.fillText(d.label, cx, cy + R + 32);
    }
    // Fade to the map.
    const fade = Math.max(0, (k - 0.7) / 0.3);
    if (fade > 0) { ctx.globalAlpha = fade * 0.92; ctx.fillStyle = '#0b0816'; ctx.fillRect(0, 0, view.w, view.h); }
    ctx.restore();
  }
  private reticle(ctx: CanvasRenderingContext2D, now: number) {
    const k = (now - this.deployAt) / CINE.ms, view = this.view;
    if (!this.deployAt || k > 1.15) return;
    const c = tileToCell(this.s.runner.pos), p = toScreen(view, c.x, c.y);
    const e = 1 - Math.pow(1 - Math.min(1, k), 3);
    const R = 30 + (1 - e) * Math.max(view.w, view.h) * 0.6, y = p.y - 14;
    const a = k > 1 ? Math.max(0, 1 - (k - 1) / 0.15) : Math.min(1, k * 4);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = k > 0.92 ? '#ff3b4f' : '#3ddc84'; ctx.lineWidth = 2;
    const L = R * 0.35;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath(); ctx.moveTo(p.x + sx * R, y + sy * (R - L)); ctx.lineTo(p.x + sx * R, y + sy * R); ctx.lineTo(p.x + sx * (R - L), y + sy * R); ctx.stroke();
    }
    ctx.globalAlpha = a * 0.35;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(p.x - R - 6, y); ctx.moveTo(p.x + R + 6, y); ctx.lineTo(view.w, y);
    ctx.moveTo(p.x, view.top); ctx.lineTo(p.x, y - R - 6); ctx.moveTo(p.x, y + R + 6); ctx.lineTo(p.x, view.h); ctx.stroke();
    ctx.globalAlpha = a;
    ctx.fillStyle = k > 0.92 ? '#ff3b4f' : '#3ddc84'; ctx.font = '700 10px ui-monospace, monospace';
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(k > 0.92 ? t('TARGET LOCKED') : t('ACQUIRING {0}%', Math.round(e * 100)), p.x + R + 8, y - R + 10);
    ctx.fillText(`${(c.x * 7.31).toFixed(2)}N ${(c.y * 3.17).toFixed(2)}E`, p.x + R + 8, y - R + 23);
    ctx.restore();
  }
  private spotlight(ctx: CanvasRenderingContext2D, now: number) {
    const view = this.view, s = this.s, alert = this.alert;
    if (alert && now < alert.until) {
      const h = s.hunters.find((x) => x.id === alert.hunter && x.district === s.d);
      if (h) {
        const c = tileToCell(h.pos), p = toScreen(view, c.x, c.y);
        const k = Math.min(1, (alert.until - now) / alert.ms);
        const R = Math.max(54, view.tw * 0.9) * (1.3 - k * 0.3);
        ctx.save();
        const grd = ctx.createRadialGradient(p.x, p.y - 12, R * 0.6, p.x, p.y - 12, R * 1.8);
        grd.addColorStop(0, 'rgba(60,0,0,0)');
        grd.addColorStop(1, `rgba(60,0,0,${0.55 * k})`);
        ctx.fillStyle = grd; ctx.fillRect(0, 0, view.w, view.h);
        ctx.strokeStyle = `rgba(255,60,60,${k})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(p.x, p.y - 6, R * 0.55, R * 0.32, 0, 0, 7); ctx.stroke();
        ctx.restore();
      }
    }
    if (!this.tip) return;
    const c = tileToCell(this.tip.at()), p = toScreen(view, c.x, c.y);
    const k = 1 - this.timeScale;
    const R = Math.max(54, view.tw * 0.9) * (1 + Math.sin(now / 400) * 0.04);
    ctx.save();
    const grd = ctx.createRadialGradient(p.x, p.y - 12, R * 0.7, p.x, p.y - 12, R * 1.6);
    grd.addColorStop(0, 'rgba(6,10,22,0)');
    grd.addColorStop(1, `rgba(6,10,22,${0.62 * k})`);
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.strokeStyle = `rgba(255,214,70,${0.9 * k})`;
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
