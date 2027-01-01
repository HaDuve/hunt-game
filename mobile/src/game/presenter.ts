// The presenter (architecture review, Dec 2026): turns what changed in the sim into what you see and hear: reward pops,
// world cues, speech bubbles, the radio flash, headline beats, the new-day and arrival cards, and every sound and buzz
// that goes with them. Game runs it each frame and reads its state for the screen; it never changes a rule. Sound comes
// in through `SoundPort` (the audio module in the game, a fake in tests), so all of it is unit-tested on a bare sim.
// A Custom Mode run without the story gets the sounds, the speech bubbles and "Spotted! Run!", and none of the cards or flashes;
// without hacks, XP and mods none of the other words either.
import { CAT } from '../../../src/survival/names';
import { beatMeaning, twoLines, type Meaning } from '../ui/slamPlan';
import { RADIO_EARSHOT, RADIO_MS, isRadio, type RadioFlash } from '../ui/debrief';
import { callsign } from '../../../src/survival/radioLook';
import { toastCue } from './cues';
import { sayParts, splitLead } from '../../../src/survival/icons';
import { CITY, type District } from '../../../src/survival/city';
import type { PlaceKind } from '../../../src/survival/places';
import { Pos, dist } from '../../../src/survival/world';
import { loopPace, Need, SimState, Travel, doorLead, doorWhen, shardsNeeded, clock, dayOf, district, grid, hearsRadio, hour, huntersHere, placeAt, roomCell, torchOn } from '../../../src/survival/sim';
import { Lane, SPOT_QUIET_MS } from './lane';
import { RARITY, type RpgFx } from '../../../src/survival/rpg';
import type * as Audio from '../../../src/survival/audio';
import { coming, sweeping } from '../../../src/survival/bugHunt';
import { TAIL } from '../../../src/survival/tail';
import { nearFlock } from '../../../src/survival/pigeons';
import { NEED_RED } from './pill';
import { DAY_CARD_MS, DAY_GOALS_MS, DAY_HEAD_MS, dayCardText, type DayCard } from './dayGoal';
import { anims } from '../../../src/survival/figure';
import { type Mood, personaOf } from '../../../src/survival/babble';
import type { Lack } from '../../../src/survival/score';
import { Doors, Feet, HEAR, HOVER, Wheels, carries, doing, doorBetween, earOf, farOff, groundAt, hear, mutter, nearestHunter } from '../../../src/survival/hearing';
import { BUBBLE_FADE, Bubble, View, puddleAt, tileToCell, toScreen, weatherAt } from '../../../src/survival/render';
import { hhmm, inChase, roadsShut } from '../../../src/survival/simCore';
import { crewAt, stowAt } from '../../../src/survival/stowaway';
import { carNow } from '../../../src/survival/follow';
import { hasLoot, plain, rules } from '../../../src/survival/custom';
import { N_, t, untranslate } from '../../../src/survival/i18n';
import { talkNow } from '../../../src/survival/talkNow';

/** A toast that only relays the hunters' radio (it opens with 📻): unheard without the scanner. Your own scanner switching on is no hunter's word. */
export const radioToast = (text: string) => /^📻/u.test(text) && !/^📻 Scanner on/u.test(untranslate(text));
/** A reward pop (decision 170): a number that floats up from where it was earned. Words stand in the lane (lane.ts). */
export type Pop = { id: number; text: string; icon?: string; tone: 'xp' | 'good' | 'gold' | 'rare' | 'epic' | 'need' | 'bad'; x: number; y: number };
/** How long a number floats (ms). */
export const POP_MS = 1100;
/** Gains inside this many ms of each other climb the chime's ladder. */
export const LADDER_MS = 2600;
export const HIT_STOP_MS = 200, CLOSE_SLOW_MS = 650;
/** How long the "Spotted! Run!" sign shows (ui/anim.ts `spotted`), and how long after one the next may come (decision 292). */
export const SPOT_SIGN_MS = 1600, SPOT_COOLDOWN_MS = 10000;
/** How long a headline holds the slot under the status bar (ms): one line, one with a second line, or the big plate. */
export const HEAD_MS = { line: 1600, lost: 2500, big: 2400 } as const;
export const headMs = (b: { kind: string; big: boolean }) => (b.big ? HEAD_MS.big : twoLines(b.kind) ? HEAD_MS.lost : HEAD_MS.line);
/** `pips`: progress drawn as marks (n of `of` done, the newest one lit) instead of spelt out. `big`: the large plate, for the
 *  few moments that turn the run (every shard found, the lockdown, an ending); all others are one line in the slot. */
export type Beat = { id: number; kind: string; big: boolean; meaning: Meaning; kicker: string; title: string; sub: string; hunter?: { app: unknown; nemesis: boolean; name: string }; pips?: { n: number; of: number } };
/** Speech bubbles (QA notes): on screen for `show` ms, then a `fade` ms fade; one person at most once every `gap` ms. */
export const BUBBLE = { show: 2000, fade: BUBBLE_FADE, gap: 3000 };
export type LocCard = { id: number; small: string; title: string; sub: string; color: string; crest: string };

const CHECK = N_('🎫 Ticket check');
const TOAST_FX: Record<string, string> = {
  '💧': 'drink', '🚰': 'tap_water', '🚻': 'tap_water', '🗑️': 'rummage', '🍲': 'slurp', '🥐': 'eat', '☕': 'eat', '🍔': 'eat', '🛏️': 'sleep', '💤': 'sleep',
  '🃏': 'joker', '💽': 'joker', '🎭': 'joker', '🌑': 'joker', '💨': 'joker', '☎️': 'phone', '🧺': 'dryer', '🪞': 'mirror', '🤸': 'hop', '🤢': 'bad',
  '🛒': 'shop', '🏪': 'shop', '🛋️': 'love', '😍': 'love', '🚪': 'door', '🚕': 'lift', '🙂': 'gift', '🎁': 'gift', '😤': 'no', '🙅': 'no', '🔍': 'paper', '📚': 'paper',
  '🛻': 'hop', '🔊': 'alarm', [N_('🚗 SCREECH')]: 'screech', [N_('🚗 It drove off')]: 'lift',
  '📰': 'paper', '📌': 'paper', '👕': 'cloth', '👋': 'wake', '⏳': 'locked', '🧩': 'pickup', '💾': 'pickup', [CHECK]: 'locked',
  '🔒': 'bolt', '🔓': 'unlock', '🏠': 'bolt', '🪪': 'unlock', '🧥': 'cloth', '🗄️': 'drawer', '🥨': 'paper', '🥫': 'vending', '🕹️': 'arcade', '🚇': 'station', '🎫': 'locked',
  [N_('🛸 The drone filmed you.')]: 'caught', [N_('🛸 You lost them. The drone didn’t.')]: 'no', '🛸': 'drone', '🚁': 'drone', '🪜': 'climb', '🏃': 'land', '😮‍💨': 'pant', [N_('🚧 Speedhunt over')]: 'sleep', '🧊': 'sleep', '🧘': 'sleep', '🚧': 'caught', [N_('💥 Your jacket')]: 'hop', '💥': 'zap', '⚡': 'zap', '💉': 'inject', '💊': 'inject',
  '👁': 'exe', '👟': 'exe', '👻': 'exe', '🍀': 'exe', '🧤': 'exe', '🧠': 'exe', '🛂': 'exe', '💠': 'exe', '📟': 'data', '📼': 'data', '📶': 'data', '📍': 'data', '🧮': 'data',
  '👣': 'uneasy', '⚠️': 'uneasy', '👀': 'uneasy', '🚨': 'uneasy', '🚘': 'uneasy', '📡': 'soon', '📞': 'phone', '💔': 'no', '🔋': 'off',
};

/** What you need most, from the moment its sign on the console turns red (`NEED_RED`), and how badly: 0 to 1. The music plays it
 *  (score.ts). `was`: the one it played last; another has to be clearly worse to take its place. */
export const lackOf = (s: SimState, was?: Need): Lack | null => {
  const left = s.runner.needs, worst = (Object.keys(left) as Need[]).reduce((a, b) => (left[b] < left[a] ? b : a)), need = was && left[was] < left[worst] + 3 ? was : worst;
  return left[need] > NEED_RED ? null : { need, much: Math.min(1, 1 - left[need] / NEED_RED) };
};

type DoorSound = Parameters<typeof Audio.doorAt>[0];
/** How the door of each kind of place sounds. Only a small shop rings when you come in. */
const DOOR_FX: Record<PlaceKind, DoorSound> = {
  shop: 'door', cornerShop: 'door', kiosk: 'doorSlide', ticketHall: 'doorSlide', arcade: 'doorSlide', foodHall: 'doorSlide', boutique: 'doorGlass', lobbyBar: 'doorGlass', laundromat: 'doorGlass',
  coffeeKiosk: 'doorWood', cafe: 'doorWood', cafeIn: 'doorWood', bakery: 'doorWood', club: 'doorHeavy', library: 'doorHeavy', lectureHall: 'doorHeavy', courthouse: 'doorHeavy', shelter: 'doorMetal', soupKitchen: 'doorMetal',
};
/** The sound of the door at `p`. The hunters' HQ has two leaves of glass. Null for a garden: its way in is an arch without a door. */
export const doorFx = (d: District, p: Pos): DoorSound | null => { if (d.grid.cellAt(p) === 'e') return 'doorGlass'; const c = roomCell(d.grid, p), kind = c && placeAt(d, c); return kind ? DOOR_FX[kind] : null; };
/** How big a place sounds: small and full of things, bare walls and machines, or a high hall. */
const AIR: Record<PlaceKind, Audio.Air> = {
  shop: 'snug', cornerShop: 'snug', kiosk: 'snug', boutique: 'snug', lobbyBar: 'snug', coffeeKiosk: 'snug', cafe: 'snug', cafeIn: 'snug', bakery: 'snug',
  arcade: 'bare', laundromat: 'bare', shelter: 'bare', soupKitchen: 'bare', club: 'bare', foodHall: 'hall', ticketHall: 'hall', library: 'hall', lectureHall: 'hall', courthouse: 'hall',
};
export const airAt = (d: District, p: Pos): Audio.Air => { const c = roomCell(d.grid, p), kind = c && placeAt(d, c); return kind ? AIR[kind] : 'hall'; };
/** Every sound and buzz the presenter makes: the audio module in the game, a recorder in tests. */
export type SoundPort = Pick<typeof Audio, 'sfx' | 'speak' | 'step' | 'footfall' | 'breath' | 'lid' | 'ear' | 'far' | 'pass' | 'carSplash' | 'engine' | 'pullUp' | 'doorAt' | 'steer' | 'hush' | 'music' | 'rain' | 'chase' | 'whoosh' | 'boom' | 'chime' | 'buzz' | 'slam' | 'star' | 'radar' | 'glitch' | 'tick' | 'relief' | 'clock' | 'heartbeat' | 'pickup' | 'alarm' | 'squelch' | 'sting' | 'warnSting' | 'torchClick' | 'honk' | 'hover' | 'chirp'>;
export type MusicState = Audio.MusicState;

/** What the presenter reads from the game around it (all live: a new run swaps `s` and `flags`). */
export interface PresenterHost {
  readonly s: SimState;
  readonly started: boolean;
  readonly cine: unknown;
  readonly speed: number;
  readonly logOpen: boolean;
  readonly view: View;
  readonly flags: { chased: boolean; starving: boolean };
  paused(): boolean;
  later(f: () => void, ms: number): void;
  emit(): void;
  /** Something happened that the player may want to answer: fast forward ends here. */
  moment(): void;
  /** The game's one id counter (pops, beats, cards and effects share it). */
  nextId(): number;
  /** A level was earned: bank it for the level-up screen; true when that screen can take it now. */
  levelUp(level: number, bonus: boolean, now: number): boolean;
}

type Prev = { d: number; day: number; clues: number; wanted: number; ping: number; log: number; chase: boolean; /** The next ping is announced. */ soon: boolean; /** A hunter here checks you, or is getting sure about you. */ eyed: boolean; asleep: boolean; tick: number; heart: number; /** The speedhunt's pings so far; null while none is on. */ hunt: number | null };

/** How long the metro's rolling sound lasts (audio.ts `rails`). */
const RAILS_MS = 1800;
/** How sure a hunter has to be about you for the music to get tense, and for fast forward to stop. */
const EYED = 40;

export class Presenter {
  constructor(private host: PresenterHost, private snd: SoundPort) {}
  /** Quick play: what happens is heard, not written on the screen. */
  /** Custom Mode without the story: no card and no flash. */
  private get plain() { return plain(this.host.s); }
  /** Nothing to collect in it either: no word at all. */
  private get silent() { const c = rules(this.host.s); return !c.story && !hasLoot(c) && !c.mods; }

  bubbles: Bubble[] = [];
  /** The hunters' newest radio line, flashed in the toast style for RADIO_MS (#61). */
  radio: RadioFlash | null = null;
  private radioId = 0;
  /** The headline on screen; gone after HEAD_MS, except an ending's, which stays. */
  beat: Beat | null = null;
  private beatUntil = 0;
  /** The short words of the run (cues.ts, rewards), one or two lines under the status bar. */
  readonly lane = new Lane();
  private alarmSeen = 0;
  /** The last frame's time (ms): what is raised between two frames counts from it. */
  private now = 0;
  /** The new-day card (day x/x and the day's goal) and the day waiting to be shown. It waits its turn behind a chat, a
   *  chase, sleep, a trip, a level-up or any menu, and while it is up the level-up and the headline beats wait behind it. */
  dayCard: DayCard | null = null;
  dayPending: number | null = null;
  /** A headline beat raised while the day card or the sign of a hunter spotting you was up: shown when that goes. */
  private beatHeld: Beat | null = null;
  fx: { id: number; kind: string } | null = null;
  /** The arrival card: `color` is the district's neon colour (`city.ts`), `crest` the district's icon, drawn as a neon crest (#63). */
  loccard: LocCard | null = null;
  alertbar = 0;
  /** When the "Spotted! Run!" sign last came up (ms); null before a run's first. */
  private signAt: number | null = null;
  /** Reward pops on screen, the last reward the screen has answered, and the chime ladder's step. */
  pops: Pop[] = [];
  private fxSeen = 0; private ladder = 0; private ladderAt = 0;
  /** A shard's hit-stop and a close call's slow beat (real ms): Game's time scale reads them. */
  hitStopUntil = 0; slowUntil = 0;
  /** The escape card is up until then: nothing repeats beside it. */
  private lostUntil = 0;
  private seenToast = new WeakSet<object>();
  private prev: Prev | null = null;
  private nextCooAt = 0; private flockSeen: { key: string; st: string } | null = null;
  private stepAcc = 0; private lastStepAt = 0; private lastPos: Pos | null = null; private lastCell = ''; private lastAt: Pos | null = null; private lastTravel: Travel | null = null;
  /** The metro: stations passed so far, and when the rails sound again (real ms). */
  private stops = 0; private railsAt = 0;
  private honkHeard: number | undefined;
  private torchesOn = new Set<number>();
  private warned: unknown = null;

  /** A new run: no bubbles, radio, pops, beats or cards left over, and the director starts fresh. */
  reset() {
    this.bubbles = []; this.radio = null; this.saidAt.clear(); this.saysLater.clear();
    this.prev = null; this.feet.clear(); this.near.clear(); this.box = 'out'; this.mutterAt = 0;
    this.pops = []; this.fxSeen = 0; this.ladder = 0; this.hitStopUntil = 0; this.slowUntil = 0; this.lostUntil = 0;
    this.beat = null; this.fx = null; this.dayCard = null; this.dayPending = null; this.beatHeld = null; this.beatUntil = 0; this.lane.clear(); this.alarmSeen = this.alertbar; this.signAt = null;
  }

  /** Lines from before you came back to a saved run: in the log already, so none of them pops up again. */
  seen(toasts: readonly object[]) { for (const tm of toasts) this.seenToast.add(tm); }

  /** The run is over: the alarm, bubbles, cards and pops leave the screen, so the ending has it to itself. */
  clearForEnding() {
    this.alertbar = 0; this.fx = null; this.loccard = null; this.pops = []; this.lane.clear(); this.beatHeld = null;
    this.bubbles = []; this.saysLater.clear();
  }
  /** A hunter just spotted you: the alert bar, a sting and a buzz. No flash: for that moment the picture is the hunter's.
   *  Again within SPOT_COOLDOWN_MS none of it repeats: the red flash around the hunter (game.ts `spotlight`) says it alone. */
  spotted() {
    if (this.signAt !== null && this.now - this.signAt < SPOT_COOLDOWN_MS) return;
    this.signAt = this.now;
    this.alertbar = this.host.nextId();
    this.snd.sting(); this.snd.buzz([40, 30, 80]);
  }
  /** The "Spotted! Run!" sign is up. */
  signUp(now: number) { return !!this.alertbar && this.signAt !== null && now < this.signAt + SPOT_SIGN_MS; }
  /** Traffic (decision 188): every honk in your district sounds, the ones at you and the ones at someone else. */
  honk() {
    const s = this.host.s;
    if (s.honkAt === undefined || s.honkAt === this.honkHeard) return;
    this.honkHeard = s.honkAt;
    const car = s.traffic?.cars.find((v) => v.honkAt === s.honkAt), place = car ? hear(s, car.pos, HEAR.horn) : null;
    if (place || !car) this.snd.honk(place);
  }
  /** Street test: a tick as a check begins, a chime when you pass it, a sting and a buzz when you slip. */
  streetCues() {
    const last = this.host.s.street?.last ?? null;
    if (!last || last === this.streetHeard) return;
    this.streetHeard = last;
    if (last.kind === 'start') { this.snd.tick(1.3, 0.1); this.snd.buzz(25); } else if (last.kind === 'pass') { this.snd.chime([784, 1175]); this.snd.buzz([15, 30, 15]); } else { this.snd.warnSting(); this.snd.buzz([30, 40, 30]); }
  }
  private streetHeard: unknown = null;
  /** Who you explain yourself to (cover.ts): what they say stays up until you answered, in their voice; a nod chimes, a frown stings. */
  coverCues(now: number) {
    const c = talkNow(this.host.s);
    if (!c) { this.asked = ''; return; }
    const who = { kind: 'npc' as const, id: c.npc }, sig = c.key;
    if (!c.say) { this.asked = sig; return; }
    if (sig !== this.asked) {
      this.host.moment();
      if (c.mood) { if (c.mood === 'bad') { this.snd.warnSting(); this.snd.buzz([30, 40, 30]); } else this.snd.chime([784, 1175]); }
      this.asked = sig; this.askedAt = now;
      this.saysLater.delete(`npc${c.npc}`);
      this.voiceOf(who, c.say, c.mood === 'bad' ? 'grumpy' : undefined);
    }
    this.bubbles = [...this.bubbles.filter((b) => b.who.kind !== 'npc' || b.who.id !== c.npc), { who, say: c.say, until: now + 2 * BUBBLE.fade, at: this.askedAt }];
  }
  private asked = ''; private askedAt = 0;
  private tailWas = '';
  private hoverAt = 0;
  /** The drone after your friend (tail.ts): its motors from where it hangs, two beeps of its own as it blinks, a chime for every fan that is
   *  yours and a longer one for the last, a sting when its light finds you. */
  private tailCues(now: number) {
    const s = this.host.s, e = s.tail, still = this.host.speed === 0 || this.host.paused();
    const at = e?.drone ?? (s.bye && s.bye.d === s.d ? s.bye.at : null), place = at && !still ? hear(s, at, HOVER.reach) : null;
    if (place && now >= this.hoverAt && (e || s.t - s.bye!.t < 1)) { this.hoverAt = now + HOVER.every; this.snd.hover(HOVER.id, place, !e || e.phase === 'free' || e.phase === 'own' ? 1.18 : e.blink ? 0.82 : 1); }
    if (place) this.snd.steer({ id: HOVER.id, pan: place.pan });
    const go = e && (e.phase === 'go' || e.phase === 'free') ? e : null, k = go ? `${go.phase}|${go.blink}|${Math.floor(go.link * TAIL.rotors)}|${go.sure > 0.1}` : '';
    if (k === this.tailWas) return;
    const [phase, blink, fans, hot] = this.tailWas.split('|');
    if (go && this.tailWas) {
      if (go.phase === 'free' && phase === 'go') { this.snd.chime([784, 1175, 1568]); this.snd.buzz([15, 30, 15, 30, 40]); }
      else if (Math.floor(go.link * TAIL.rotors) > Number(fans)) { this.snd.chime([784, 1175]); this.snd.buzz(15); }
      if (go.blink && blink === 'false') { this.snd.chirp(place); this.hoverAt = 0; this.snd.buzz([20, 60, 20]); }
      if (go.sure > 0.1 && hot === 'false') { this.snd.warnSting(); this.snd.buzz(40); }
    }
    this.tailWas = k;
  }
  private sweepWas = '';
  /** Looking for the bug (bugHunt.ts): a tick with every beat of your phone, higher the closer you are, a torch switched on outside, a
   *  sting when they heard something, and a chime for the bug. */
  private sweepCues() {
    const e = this.host.s.sweep, on = e && sweeping(this.host.s) ? e : null, near = on ? coming(this.host.s) > 0 : false, k = on ? `${on.phase}|${on.beatAt}|${on.heard}|${near}|${on.more}` : '';
    if (k === this.sweepWas) return;
    const [phase, beat, heard, was, more] = this.sweepWas.split('|');
    if (on && phase) {
      if (on.phase === 'found' && phase === 'hunt') { this.snd.chime([784, 1175, 1568]); this.snd.buzz([15, 30, 15, 30, 40]); }
      if (more === 'true' && !on.more) { this.snd.chime([784, 1175]); this.snd.buzz([15, 30, 15]); }
      if (String(on.beatAt) !== beat) { this.snd.tick(0.8 + 0.3 * on.level, 0.05 + 0.02 * on.level); if (on.level > 2) this.snd.buzz(8); }
      if (on.heard > Number(heard)) { this.snd.warnSting(); this.snd.buzz([30, 40, 30]); }
      if (near && was === 'false') this.snd.torchClick(0.8);
    }
    this.sweepWas = k;
  }
  /** Night sounds: a click when a hunter you can see switches a flashlight on, a sting and buzz when a local is about to call. */
  nightCues(now: number) {
    const s = this.host.s, r = s.runner;
    if (s.callWarn && s.callWarn !== this.warned) { this.warned = s.callWarn; this.host.moment(); this.snd.warnSting(); this.snd.buzz([30, 40, 30]); }
    if (!s.callWarn) this.warned = null;
    this.tailCues(now); this.sweepCues();
    const g = grid(s);
    const on = new Set<number>();
    for (const h of huntersHere(s)) if (torchOn(s, h)) {
      on.add(h.id);
      if (!this.torchesOn.has(h.id) && !s.travel && g.lineOfSight(r.pos, h.pos) && dist(h.pos, r.pos) < 40) this.snd.torchClick(1 - dist(h.pos, r.pos) / 60);
    }
    this.torchesOn = on;
  }

  // ---------- sound for what happens (decision 89) ----------
  private toastSound(tm: { text: string; who?: { kind: 'npc' | 'hunter' | 'rival' | 'walker' | 'guest'; id: number }; say?: string }) {
    const key = Object.keys(TOAST_FX).find((k) => tm.text.startsWith(k) || tm.text.startsWith(t(k)));
    if (key === CHECK) this.snd.buzz([30, 40, 30]);
    if (key) this.snd.sfx(TOAST_FX[key]); else if (!tm.who) this.snd.sfx('toast');
  }
  /** What somebody says, in the city's own language, from where they stand: out of earshot is out of earshot. `mood`: how, if the
   *  words don't say it. */
  private voiceOf(who: Bubble['who'], say: string, mood?: Mood) {
    const s = this.host.s, q = s.runner, hunter = who.kind === 'hunter' ? s.hunters.find((h) => h.id === who.id) : undefined, radio = !!hunter && isRadio(say);
    const at = hunter ? (hunter.district === s.d ? hunter.pos : null) : who.kind === 'npc' ? s.npcs[who.id]?.pos : who.kind === 'rival' ? (s.rivals?.[who.id]?.d === s.d ? s.rivals[who.id].body?.pos : undefined) : who.kind === 'walker' ? s.walkers?.find((w) => w.id === who.id)?.pos : who.kind === 'runner' ? null : q.pos;
    const loud = hunter?.mode === 'chase' || /!$/.test(say), text = sayParts(say).text;
    const how: Mood = mood ?? (hunter ? (hunter.mode === 'chase' ? 'alert' : hunter.mode === 'investigate' || /\?$/.test(say) ? 'search' : 'grumpy') : /😤|🙅|😠/u.test(say) ? 'grumpy' : who.kind === 'rival' || /!|😍|🙂|♥/u.test(say) ? 'happy' : 'flat');
    const person = personaOf(who.kind, who.id);
    // Your scanner plays the radio at your ear, wherever they stand. Everybody else has to be near enough.
    if (radio && hearsRadio(s)) { this.snd.speak({ text, who: person, mood: how, radio: true }); return; }
    if (at === null && who.kind === 'runner') { this.snd.speak({ text, who: person, mood: how }); return; }
    const place = at ? hear(s, at, radio ? HEAR.murmur : loud ? HEAR.shout : HEAR.talk) : null;
    // A call you can't listen in on: close by you hear that they talk, not what (decision 184 keeps the words theirs).
    if (place) this.snd.speak({ text, who: person, mood: how, place, mumbled: radio });
  }
  /** Their car after your van, and a hunter on your train (follow.ts): what has been heard of it so far. */
  private after = '';
  private afterSound() {
    const s = this.host.s, f = s.follow, up = s.hunters.some((h) => h.rise && h.district === s.d);
    const is = f?.train === 'yours' ? `on${s.travel?.loop?.passed ?? 0}${s.travel?.loop?.caught ? 'c' : ''}` : f?.train ? 'next' : f?.car?.parked !== undefined ? 'parked' : carNow(s) ? `car${f!.car!.d}` : up ? 'up' : '';
    if (is === this.after) return;
    this.after = is;
    if (is) this.host.moment();
    if (is.startsWith('car')) { this.snd.squelch(); this.snd.whoosh(1); this.snd.boom(0.5); this.snd.buzz([40, 30, 60]); }
    else if (is === 'parked') { this.snd.slam(); this.snd.buzz(60); }
    else if (is.endsWith('c')) { this.snd.slam(); this.snd.buzz([60, 40, 120]); }
    else if (is.startsWith('on')) { this.snd.torchClick(1); this.snd.heartbeat(1); this.snd.buzz(40); }
    else if (is === 'next') this.snd.slam();
    else if (is === 'up') { this.snd.squelch(); this.snd.boom(0.4); this.snd.buzz([40, 40, 40]); }
  }
  private movementSound(now: number) {
    this.afterSound();
    const s = this.host.s, r = s.runner;
    if (s.travel !== this.lastTravel) {
      if (s.travel) this.snd.sfx(({ walk: 'gate', subway: 'subway', lift: 'lift', van: 'van' } as const)[s.travel.mode]);
      // Up at your station: its two notes once more, without the train.
      else if (this.lastTravel?.loop && !s.result) this.snd.sfx('station');
      this.lastTravel = s.travel; this.stops = 0; this.railsAt = now + RAILS_MS + 500;
    }
    const loop = s.travel?.loop;
    if (loop && this.host.speed !== 0 && !this.host.paused()) {
      // Every stop sounds, so you can count them with your eyes closed; the train rolls in between.
      if (loop.passed !== this.stops) { this.stops = loop.passed; this.snd.sfx('subway'); this.railsAt = now + RAILS_MS + 500; }
      else if (now >= this.railsAt && (s.travel!.arrive - s.t) / loopPace(loop) > RAILS_MS / 1000) { this.snd.sfx('rails'); this.railsAt = now + RAILS_MS; }
    }
    if (s.travel || s.result || !this.host.started) { this.lastPos = this.lastAt = null; this.vanDoors = [0, 0]; return; }
    this.vanSound();
    if (this.lastPos) this.stepAcc += dist(this.lastPos, r.pos);
    this.lastPos = { ...r.pos };
    const cell = grid(s).cellAt(r.pos) as string;
    const door = this.lastAt && doorBetween(this.lastCell, cell) ? doorFx(district(s), cell === 'd' || cell === 'e' ? r.pos : this.lastAt) : null;
    if (door) this.snd.sfx(door);
    this.lastCell = cell; this.lastAt = { ...r.pos };
    // One sound a step, as long as the drawn stride (gait.ts).
    const step = (anims.get('runner')?.stride ?? 5) / 2;
    if (this.stepAcc >= step && now - this.lastStepAt > 240 && !r.sleep && !r.hiding) {
      this.stepAcc -= step; this.lastStepAt = now;
      this.snd.step(groundAt(cell), this.puddle(r.pos));
    }
    if (this.stepAcc > step * 2) this.stepAcc = step;
    this.pigeonSound(now);
  }
  /** The doors of the van you are getting in or out of (decision 361): how far the back ones and the driver's stood open last frame. */
  private vanDoors = [0, 0];
  private vanSound() {
    const s = this.host.s, o = s.onboard, v = o?.mode === 'van' ? s.traffic?.cars.find((c) => c.id === o.car) : undefined;
    const back = (v && stowAt(o!, v, s.t)?.doors) ?? 0, cab = (v && crewAt(s.d, v, s.t)?.cab) ?? 0, [was, cabWas] = this.vanDoors;
    if (back > 0.02 && was <= 0.02) this.snd.sfx(o!.quick ? 'vanRush' : 'vanOpen');
    else if (v && back < 0.2 && was >= 0.2) this.snd.sfx(o!.quick ? 'vanRush' : 'vanShut');
    if (cab < 0.3 && cabWas >= 0.3) this.snd.sfx('cabDoor');
    this.vanDoors = [back, cab];
  }
  /** Pigeons you can hear (decision 152): soft coos near a flock on the ground or perched, wings when the nearest takes off or lands. */
  private pigeonSound(now: number) {
    const s = this.host.s, r = s.runner;
    if (r.sleep || r.hiding) return;
    const near = nearFlock(s, tileToCell(r.pos), 6);
    if (!near) { this.flockSeen = null; return; }
    const prev = this.flockSeen;
    if (prev && prev.key === near.f.key && prev.st !== near.st && (prev.st === 'fly' || near.st === 'fly')) this.snd.sfx('flutter', 0.1);
    this.flockSeen = { key: near.f.key, st: near.st };
    if (near.st === 'fly' || now < this.nextCooAt) return;
    this.nextCooAt = now + 4500 + Math.random() * 6000;
    this.snd.sfx('coo', 0.12);
  }
  // ---------- what you hear around you (decision 326) ----------
  private feet = new Feet();
  /** Doors other people go through. */
  private doors = new Doors();
  private wheels = new Wheels();
  private heardAt = 0;
  /** In the dumpster: whether the lid is shut, cracked open or you are out; whether you hold your breath, and when your heart beats next. */
  private box: 'out' | 'shut' | 'peek' = 'out';
  /** Is there water at `p` now, as the picture shows it? */
  private puddle(p: Pos) { const s = this.host.s; return puddleAt(district(s), p, weatherAt(s.t).wet); }
  private held = false; private beatAt = 0;
  /** When something sounds far away next (ms). */
  private farAt = 0;
  /** Hunters near the dumpster who talk to themselves: what they were up to last, when they speak next, and how often they have. */
  private near = new Map<number, { was: SimState['hunters'][number]['mode']; at: number; n: number }>();
  /** Everybody's steps, something far away now and then, and from inside a dumpster your breath and the hunters' muttering. */
  private surroundings(now: number) {
    const s = this.host.s, r = s.runner, live = this.host.started && !s.result && !s.travel, dt = now - this.heardAt;
    this.heardAt = now;
    const ear = this.host.started ? earOf(s) : 'away';
    this.snd.ear(ear, ear === 'room' ? airAt(district(s), r.pos) : undefined);
    const still = this.host.speed === 0 || this.host.paused();
    if (!live) { this.feet.clear(); this.doors.clear(); this.wheels.clear(); this.near.clear(); this.box = 'out'; this.snd.hush(0); this.snd.engine(null); return; }
    if (dt < 250) for (const f of this.feet.next(s, now, dt)) {
      this.snd.footfall({ boots: f.boots, run: f.run, ground: groundAt(grid(s).cellAt(f.pos) as string), place: f.place, puddle: this.puddle(f.pos) });
      // Under a lid, boots this close go through the tin into your hands: with the sound off, you still know.
      if (f.boots && r.hiding && r.peek == null && dist(f.pos, r.pos) < HEAR.feel) this.snd.buzz(8);
    }
    if (dt < 250) for (const m of this.doors.next(s, now)) { const fx = m.home ? (m.home === 'open' ? 'homeOpen' : 'homeShut') : doorFx(district(s), m.at); if (fx) this.snd.doorAt(fx, m.place); }
    if (dt < 250) for (const w of this.wheels.next(s, now, dt)) this.snd.pass(w);
    for (const w of this.wheels.sides(s, now)) this.snd.steer(w);
    const motor = still ? null : this.wheels.engine(s);
    this.snd.engine(motor?.place ?? null, motor?.pace);
    if (dt < 250) for (const w of this.wheels.splashes(s, now, (p) => this.puddle(p))) this.snd.carSplash(w);
    for (const at of this.wheels.pullsUp(s)) this.snd.pullUp(at);
    this.lidMoves(!r.hiding ? 'out' : r.peek != null ? 'peek' : 'shut', now);
    const d = nearestHunter(s)?.d ?? 99;
    if (!still) this.distance(now, d);
    if (this.box === 'out') { this.near.clear(); this.snd.hush(0); return; }
    if (still) return;
    // The music goes down a little to leave you the street, and a little more when somebody comes close.
    this.snd.hush(Math.min(1, Math.max(0.65, 0.65 + (0.35 * (carries(s, HEAR.boots) - d)) / (carries(s, HEAR.boots) - HEAR.hold))) * (this.musicFor() === 'chase' ? 0.55 : 1));
    this.breathe(now, d);
    if (this.box === 'shut') this.eavesdrop(now);
  }
  /** The lid: up and down again behind you as you climb in or out, a creak when you only lift it to look. */
  private lidMoves(box: 'out' | 'shut' | 'peek', now: number) {
    const was = this.box;
    if (box === was) return;
    this.box = box;
    if (box === 'peek' || (was === 'peek' && box === 'shut')) this.snd.lid(box === 'peek' ? 'up' : 'down', true);
    else { this.snd.lid('up'); this.host.later(() => this.snd.lid('down'), 520); }
    if (was === 'out') { this.held = false; this.host.later(() => { if (this.box !== 'out' && !this.held) this.snd.breath('out', 0.8); }, 1500); }
  }
  /** You hold your breath while a hunter stands at the lid: a gasp, your heart, and it all comes out once they have gone. */
  private breathe(now: number, d: number) {
    if (d < HEAR.hold) {
      if (!this.held) { this.held = true; this.beatAt = now + 900; this.snd.breath('in', 0.7); }
      if (now >= this.beatAt) { this.snd.heartbeat(0.5); this.beatAt = now + 1150; }
    } else if (this.held && d >= HEAR.hold + 2) { this.held = false; this.snd.breath('out', 1); }
  }
  /** The streets you can't see: a car, a horn, the metro, every ten seconds or twenty. None while a hunter is near or after you
   *  (you listen to them), nor indoors. */
  private distance(now: number, d: number) {
    const s = this.host.s, ear = earOf(s);
    if (!this.farAt) this.farAt = now + 4000;
    if (d < HEAR.tense || ear === 'room' || ear === 'sleep' || this.musicFor() === 'chase') { this.farAt = Math.max(this.farAt, now + 3000); return; }
    if (now < this.farAt) return;
    const all = farOff(grid(s).spots('S').length > 0);
    this.snd.far(all[Math.floor(now / 7) % all.length], ((Math.floor(now / 3) * 0.618) % 1) * 2 - 1);
    this.farAt = now + 9000 + ((Math.floor(now) * 7919) % 12000);
  }
  /** The hunters near a shut lid say what they are doing: you can't see them, so listen. */
  private eavesdrop(now: number) {
    const s = this.host.s;
    for (const h of huntersHere(s)) {
      const d = dist(h.pos, s.runner.pos), q = this.near.get(h.id);
      if (d > HEAR.tense + 4 || h.mode === 'chase') { if (q) q.was = h.mode; continue; }
      if (!q) { this.near.set(h.id, { was: h.mode, at: now + 700 + (h.id % 4) * 500, n: h.id }); continue; }
      const turned = q.was !== h.mode, what = doing(h, turned ? q.was : undefined);
      if (!turned && now < q.at) continue;
      // One at a time: whoever has just heard somebody else waits for them to finish.
      if (now < this.mutterAt) { if (!turned) q.at = this.mutterAt + 400; continue; }
      q.was = h.mode; q.at = now + 8000 + ((h.id * 2741 + Math.floor(now)) % 7000); this.mutterAt = now + 2600;
      const line = mutter(what, q.n++);
      this.say({ kind: 'hunter', id: h.id }, line, now, what === 'search' ? 'search' : 'idle');
    }
  }
  private mutterAt = 0;
  private lack: Lack | null = null;
  musicFor(): MusicState {
    const s = this.host.s, r = s.runner, here = huntersHere(s);
    if (s.result) return 'off';
    if (here.some((h) => h.mode === 'chase')) return 'chase';
    if (r.sleep) return 'sleep';
    if (here.some((h) => h.mode === 'investigate' || h.suspicion >= EYED) || s.ping.warned || s.speed?.hunt) return 'tension';
    // Quiet moments sound quiet (QA feedback): sitting, relaxing or waiting on a wash softens the score.
    if (r.hiding || r.idle || ['i', 'c', 'l', 'y', 'z'].includes(grid(s).cellAt(r.pos) as string)) return 'hidden';
    const h = hour(s.t);
    return h >= 21 || h < 6 ? 'night' : h >= 17 ? 'dusk' : 'day';
  }

  // ---------- toasts ----------
  /** Who last got a bubble, and when (ms). */
  private saidAt = new Map<string, number>();
  /** The newest line still waiting for its speaker's bubble gap, per speaker. */
  readonly saysLater = new Map<string, { who: Bubble['who']; say: string; at: number; mood?: Mood }>();
  /** One bubble over anyone's head at a time (QA notes): it shows for BUBBLE.show ms and fades over BUBBLE.fade; the same
   *  person speaks again at most every BUBBLE.gap ms. A line that comes sooner waits (only the newest), so nothing stacks. */
  /** A hunter's radio line: the flash at the top (callsign and look from radioLook), and, only in earshot, a squelch and a
   *  light tick on the phone (QA round, Dec 2026). */
  private radioCall(hid: number, say: string) {
    const s = this.host.s, h = s.hunters.find((x) => x.id === hid);
    this.flashRadio({ text: sayParts(say).text, call: h ? callsign(h.name, h.id) : undefined, look: 'default' });
    if (h && h.district === s.d && Math.hypot(h.pos.x - s.runner.pos.x, h.pos.y - s.runner.pos.y) <= RADIO_EARSHOT) { this.snd.squelch(); this.snd.buzz(8); }
  }
  /** Somebody speaks: the bubble, and their voice with it. `mood`: how they say it, if the words don't tell. */
  say(who: Bubble['who'], say: string, now: number, mood?: Mood) {
    // The hunters' radio is theirs alone unless you can hear it (📻 Police scanner, tapped radios: owner's QA round).
    if (who.kind === 'hunter' && isRadio(say) && !hearsRadio(this.host.s)) return;
    const k = `${who.kind}${who.id}`, last = this.saidAt.get(k) ?? -1e9;
    if (now - last < BUBBLE.gap) { this.saysLater.set(k, { who, say, at: last + BUBBLE.gap, mood }); return; }
    this.saidAt.set(k, now);
    if (who.kind === 'hunter' && isRadio(say)) this.radioCall(who.id, say);
    // Under a shut lid you don't see who speaks: their words, if you are near enough to make them out, stand over the dumpster.
    const at = who.kind === 'hunter' ? this.host.s.hunters.find((h) => h.id === who.id)?.pos : who.kind === 'npc' ? this.host.s.npcs[who.id]?.pos : undefined;
    const overheard = !!at && !isRadio(say) && this.host.s.runner.hiding && !!hear(this.host.s, at, HEAR.talk);
    this.bubbles = [...this.bubbles.filter((b) => b.who.kind !== who.kind || b.who.id !== who.id), { who, say, until: now + BUBBLE.show + BUBBLE.fade, at: now, ...(overheard ? { overheard } : {}) }];
    this.voiceOf(who, say, mood);
  }
  updateToasts(now: number) {
    const heard = hearsRadio(this.host.s);
    for (const tm of this.host.s.toasts) {
      if (this.seenToast.has(tm)) continue;
      this.seenToast.add(tm);
      // Radio you can't hear (no 📻 scanner, radios not tapped): no line, no bubble. Close by, a voice without the words.
      if (!heard && (radioToast(tm.text) || (!tm.text && tm.who?.kind === 'hunter' && !!tm.say && isRadio(tm.say)))) { if (tm.who && tm.say) this.voiceOf(tm.who, tm.say); continue; }
      const cross: Mood | undefined = /😤|🙅|😠/u.test(tm.text) ? 'grumpy' : undefined;
      if (tm.who && tm.say) { if (!this.host.s.result) this.say(tm.who, tm.say, now, cross); else this.voiceOf(tm.who, tm.say, cross); }
      this.toastSound(tm);
      if (!tm.text) continue; // a reaction: bubble only
      // The log line itself stays in the log. A heard radio relay comes in over the radio flash; anything else that only
      // the line said stands in the lane as a word or three.
      if (radioToast(tm.text)) { if (!this.radio && !this.host.s.result) this.radioRelay(tm.text); continue; }
      const c = this.host.s.result ? null : toastCue(untranslate(tm.text));
      if (c) this.cue(c.word, c.tone, splitLead(tm.text).icon ?? undefined, c.big);
    }
    // Lines that waited for their speaker's last bubble to clear (one bubble a head, QA notes).
    if (!this.host.s.result) for (const [k, q] of this.saysLater) if (now >= q.at) { this.saysLater.delete(k); this.say(q.who, q.say, now, q.mood); }
    this.bubbles = this.bubbles.filter((b) => b.until > now);
  }
  /** A radio relay you can hear (📻 lines from the sim, not a hunter's own words): the radio flash, without a callsign. */
  private radioRelay(text: string) { this.flashRadio({ text: splitLead(text).text, look: 'default' }); }
  private flashRadio(r: Omit<RadioFlash, 'id'>) {
    if (this.plain) return;
    const id = ++this.radioId;
    this.radio = { id, ...r };
    this.host.later(() => { if (this.radio?.id === id) { this.radio = null; this.host.emit(); } }, RADIO_MS);
  }
  /** A short word about what just happened, in the lane under the status bar. */
  cue(word: string, tone: Pop['tone'], icon?: string, big = false) {
    if (this.host.started && !this.host.s.result && !this.silent) {
      // A warning or a new lead; what you did yourself and got paid for is no reason to stop.
      if (big && (tone === 'bad' || tone === 'rare')) this.host.moment();
      this.lane.add(this.now, this.host.nextId(), word, tone, icon, big);
    }
  }
  /** One frame of the lane and the headline: one thing at a time under the status bar. Danger doesn't wait: it takes the slot
   *  from a headline that is no danger itself, and from the day card, which comes back once the lane is empty. */
  runLane(now: number) {
    this.now = now;
    if (this.alertbar !== this.alarmSeen) { this.alarmSeen = this.alertbar; if (this.alertbar) { this.lane.quietUntil = now + SPOT_QUIET_MS; if (this.headline && !this.beat!.big) this.endBeat(); } }
    const alarm = now < this.lane.quietUntil;
    if (this.lane.danger && !alarm) {
      if (this.dayCard) { if (now - this.dayCard.at < DAY_HEAD_MS + DAY_GOALS_MS / 2) this.dayPending ??= this.dayCard.day; this.dayCard = null; this.host.emit(); }
      if (this.headline && !this.beat!.big && this.beat!.meaning !== 'danger') this.endBeat();
    }
    if (this.headline && now >= this.beatUntil) this.endBeat();
    if (this.beatHeld && !this.dayCard && !alarm && !this.headline) { this.showBeat({ ...this.beatHeld, id: this.host.nextId() }); this.beatHeld = null; }
    if (this.lane.run(now, !this.dayCard && !this.headline)) this.host.emit();
  }
  /** A headline is up that goes by itself (an ending's stays). */
  private get headline() { return !!this.beat && this.beatUntil > 0; }
  private endBeat() { this.beat = null; this.beatUntil = 0; this.host.emit(); }
  private showBeat(b: Beat) {
    this.beat = b;
    this.beatUntil = this.host.s.result ? 0 : this.now + headMs(b);
    this.host.emit();
  }

  // ---------- the director (decision 88) ----------
  beatCard(kind: string, kicker: string, title: string, sub = '', hunter?: Beat['hunter'], pips?: Beat['pips'], big = !!this.host.s.result) {
    this.host.moment();
    if (this.plain && !this.host.s.result) return;
    const b: Beat = { id: this.host.nextId(), kind, big, meaning: beatMeaning(kind), kicker, title, sub, hunter, pips };
    // The run's end always takes the screen; anything else waits for the day card or the spotted sign to go (one thing at a time).
    if (!this.host.s.result && (this.dayCard || this.now < this.lane.quietUntil)) this.beatHeld = b;
    else { this.showBeat(b); if (this.host.s.result) this.dayCard = null; }
  }
  /** Shows the waiting day card (the newest day, if two rolled over while you were busy). */
  openDayCard(now: number) {
    if (this.dayPending === null) return;
    this.host.moment();
    this.dayCard = { id: this.host.nextId(), at: now, ...dayCardText(this.dayPending, this.host.s) };
    this.dayPending = null;
    this.snd.heartbeat(); this.snd.boom(0.5); this.snd.buzz([30, 60, 30]);
    this.host.emit();
  }
  /** A menu is open: the day card and what people say wait `ms` longer. */
  hold(ms: number) {
    if (this.dayCard) this.dayCard.at += ms;
    if (this.signAt !== null) this.signAt += ms;
    this.lane.hold(ms); if (this.beatUntil) this.beatUntil += ms;
    for (const b of this.bubbles) { if (b.at !== undefined) b.at += ms; b.until += ms; }
    for (const q of this.saysLater.values()) q.at += ms;
  }
  /** Back from the settings: a day card that was up comes in again, so you get to read it. */
  replayDayCard(now: number) { if (this.dayCard) this.dayCard = { ...this.dayCard, id: this.host.nextId(), at: now }; }
  runDayCard(now: number) {
    if (this.dayCard && now - this.dayCard.at >= DAY_CARD_MS) { this.dayCard = null; this.host.emit(); }
    this.runLane(now);
  }
  /** A plain run keeps one of them: the ring of a ping (owner, Dec 2026). */
  pulseFx(kind: string) { if (!this.plain || kind === 'ping') this.fx = { id: this.host.nextId(), kind }; }
  director(now: number) {
    const s = this.host.s;
    this.now = now;
    const day = dayOf(s.t), chasing = inChase(s) && !s.result;
    const p: Prev = { d: s.travel ? -1 : s.d, day, clues: s.runner.clues, wanted: s.wanted, ping: s.ping.last?.t ?? 0, log: s.log.length, chase: chasing, soon: s.ping.warned, eyed: !s.result && huntersHere(s).some((h) => !!h.check || h.suspicion >= EYED), asleep: !!s.runner.sleep, tick: this.prev?.tick ?? 0, heart: this.prev?.heart ?? 0, hunt: s.speed?.hunt?.used ?? null };
    this.movementSound(now);
    this.surroundings(now);
    const sky = weatherAt(s.t); this.snd.rain(sky.rain, sky.wet, this.host.paused());
    if (!this.host.cine && !s.result) this.snd.music(this.musicFor(), s.wanted, (this.lack = lackOf(s, this.lack?.need)));
    if (!this.prev) { this.prev = p; return; }
    const o = this.prev;
    if (chasing !== o.chase) this.snd.chase(chasing, 132 + s.wanted * 14);
    this.host.flags.chased = chasing;
    // Everything else that stops fast forward says so where it is raised: headlines, warnings, leads, level-ups.
    if (chasing !== o.chase || (p.eyed && !o.eyed) || (o.asleep && !p.asleep) || p.wanted !== o.wanted || p.soon !== o.soon || p.ping !== o.ping || (p.hunt ?? 0) > (o.hunt ?? 0) || (p.d >= 0 && p.d !== o.d)) this.host.moment();
    if ((p.d >= 0 && o.d >= 0 && p.d !== o.d) || (p.d >= 0 && o.d === -1)) {
      const d = district(s), n = huntersHere(s).length;
      if (!this.plain) this.loccard = { id: this.host.nextId(), small: clock(s.t), title: d.name.toUpperCase(), color: d.color, crest: d.icon, sub: t('{0} hunter{1} here{2}', n, n === 1 ? '' : 's', s.hunters.some((h) => h.nemesis && h.district === s.d) ? t(' · your nemesis is here') : '') };
      this.snd.whoosh(1); this.snd.boom(0.35);
    }
    if (day > o.day && !this.plain) this.dayPending = day;
    if (p.clues > o.clues) {
      const need = shardsNeeded(s);
      this.beatCard('clue', t('Key shard'), p.clues >= need ? t('KEY DECRYPTED') : t('SHARD RECOVERED'), p.clues >= need ? doorLead(s) === 'found' ? t('The backdoor {0}', doorWhen(s)) : t('Backdoor somewhere in {0}, {1}', CITY[s.exit.d].name, doorWhen(s)) : '', undefined, p.clues >= need ? undefined : { n: p.clues, of: need }, p.clues >= need);
      this.pulseFx('data'); this.snd.chime(p.clues >= need ? [523, 659, 784, 1047, 1319] : undefined); this.snd.buzz(50);
      this.hitStopUntil = now + HIT_STOP_MS; this.snd.boom(0.6);
    }
    // No card over the street you are running down: the new star pops in on the console (Hud.tsx), and you hear it land.
    if (p.wanted > o.wanted) { this.snd.star(p.wanted); this.snd.buzz([60, 40, 60]); }
    // A ping that hit your decoy is good news: no red (hacking audit, 5).
    if (p.ping !== o.ping && p.ping && s.ping.last?.decoy) { this.pulseFx('good'); this.snd.radar(); this.snd.chime([784, 1175]); this.snd.buzz([15, 30, 15]); }
    else if (p.ping !== o.ping && p.ping) { this.pulseFx('ping'); this.snd.radar(); this.snd.buzz(30); }
    // A speedhunt: everybody hears it start, which is its first ping, and hears each one after that, whoever it is after.
    if (p.hunt !== null && o.hunt === null) {
      this.beatCard('speedhunt', '', t('SPEEDHUNT'), roadsShut(s) ? t('Every way out is shut till {0}', hhmm(s.speed!.hunt!.until)) : t('Ping after ping till {0}', hhmm(s.speed!.hunt!.until)));
      this.pulseFx('ping'); this.snd.alarm(); this.snd.radar(); this.snd.boom(0.6); this.snd.buzz([60, 40, 60, 40, 60]);
    } else if (p.hunt !== null && p.hunt > o.hunt!) { this.pulseFx('ping'); this.snd.radar(); this.snd.buzz(30); }
    for (const e of s.log.slice(o.log)) {
      if (e.kind === 'escaped') { const gr = e.grade === undefined ? '' : ['C', 'B', 'A', 'S'][e.grade]; const xp = s.rpg?.fx.filter((x) => x.n > this.fxSeen && x.kind === 'grade').pop()?.v; this.beatCard('lost', gr ? (xp ? t('Grade {0} +{1}', gr, xp) : t('Grade {0}', gr)) : t('Out of sight'), t('LOST THEM'), e.mins ? t('{0} min on the run', e.mins) : ''); this.lostUntil = now + HEAD_MS.lost; this.snd.chase(false); this.snd.relief(); if ((e.grade ?? 0) >= 2) this.snd.chime([659, 784, 988, 1319]); }
      if (e.kind === 'rival') {
        const left = (s.rivals ?? []).filter((x) => x.caught === null).length;
        this.beatCard('rival', t('Another hacker down'), t('{0} CAUGHT', e.text.split(' ')[0].toUpperCase()), left ? t('{0} still out there · fewer to split the hunt', left) : t('You are the last one they hunt'));
        this.snd.boom(0.4); this.snd.buzz([40, 30, 40]);
      }
      if (e.kind === 'door') { this.beatCard('door', t('Your way out'), t('BACKDOOR FOUND'), t('It {0}', doorWhen(s)), undefined, undefined, true); this.pulseFx('good'); this.snd.chime([392, 523, 659, 784]); this.snd.boom(0.5); this.snd.buzz(50); }
      if (e.kind === 'joker') { this.snd.sfx('joker'); this.pulseFx('hack'); }
    }
    this.rewards(now);
    if (s.ping.warned && !s.travel && this.host.speed > 0 && !this.host.paused() && now - p.tick > 2000) { this.snd.clock(); p.tick = now; }
    const empty = (Object.keys(s.runner.needs) as Need[]).some((k) => s.runner.needs[k] <= 0);
    this.host.flags.starving = empty && !s.result && !this.plain;
    if (empty && this.host.speed > 0 && !this.host.paused() && now - p.heart > 1700) { this.snd.heartbeat(); p.heart = now; }
    this.prev = p;
  }
  /** Answers every reward the rules queued since the last frame (decision 170): a pop where it was earned, a chime that
   *  climbs with each gain in a row, a buzz. Nothing here changes a rule. */
  private rewards(now: number) {
    const rp = this.host.s.rpg;
    if (!rp) return;
    for (const e of rp.fx) {
      if (e.n <= this.fxSeen) continue;
      this.fxSeen = e.n;
      this.reward(e, now);
    }
  }
  /** A plain number floats up from where it was earned; words go in the lane. */
  private popAt(e: { at?: Pos }, text: string, tone: Pop['tone'], icon?: string, big = false) {
    if (this.silent) return;
    if (!/^\+\d+$/.test(text)) { this.cue(text, tone, icon, big); return; }
    const c = tileToCell(e.at ?? this.host.s.runner.pos), sc = toScreen(this.host.view, c.x, c.y);
    // Pops fan out a little so two at once stay readable.
    const k = this.pops.length;
    const pop: Pop = { id: this.host.nextId(), text, icon, tone, x: sc.x + ((k % 3) - 1) * 26, y: sc.y - 64 - (k % 4) * 30 };
    this.pops = [...this.pops, pop].slice(-8);
    this.host.later(() => { this.pops = this.pops.filter((x) => x !== pop); this.host.emit(); }, POP_MS);
  }
  private climb(now: number) {
    this.ladder = now - this.ladderAt < LADDER_MS ? Math.min(14, this.ladder + 1) : 0;
    this.ladderAt = now;
    return this.ladder;
  }
  /** A reward line the sim never logs (a contract, a set bonus): into the log, and a gold word in the lane. */
  private rewardLine(text: string, word: string) {
    const tm = { t: this.host.s.t, text };
    this.seenToast.add(tm); this.host.s.toasts.push(tm);
    if (this.host.s.toasts.length > 30) this.host.s.toasts.shift();
    this.cue(word, 'gold', splitLead(text).icon ?? undefined, true);
  }
  private reward(e: RpgFx, now: number) {
    if (e.kind === 'xp') { this.popAt(e, `+${e.v}`, 'xp'); this.snd.pickup(this.climb(now)); this.snd.buzz(8); }
    if (e.kind === 'need') { this.popAt(e, `+${e.v}`, 'need', { thirst: 'water', hunger: 'food', energy: 'zzz' }[e.need!]); this.snd.pickup(this.climb(now), 0.7); this.snd.buzz(10); }
    if (e.kind === 'close') {
      this.popAt(e, `${e.text === 'perfect' ? t('GHOSTED') : t('CLOSE CALL')} +${e.v}`, e.text === 'perfect' ? 'gold' : 'good', 'hide', true);
      this.slowUntil = now + CLOSE_SLOW_MS;
      this.snd.heartbeat(1.2); this.snd.pickup(this.climb(now) + 4); this.snd.buzz([20, 70, 20]);
      this.pulseFx(e.text === 'perfect' ? 'gold' : 'good');
    }
    // The escape card says the grade and what it paid.
    if (e.kind === 'grade') { this.snd.buzz(e.text === 'S' ? [30, 40, 30, 40, 60] : 20); }
    if (e.kind === 'level') {
      this.host.moment();
      const ready = this.host.levelUp(e.v ?? this.host.s.rpg?.level ?? 1, e.text === 'bonus', now);
      // The level-up screen takes it from here (decision 171). On a trip, behind a door, in a chat or a chase it waits: a pop says so, unless the escape card is up.
      if (!ready) { if (now >= this.lostUntil) this.popAt(e, e.text === 'bonus' ? t('{0} PICK', CAT.skill.One.toUpperCase()) : t('LEVEL {0}', e.v), 'gold', 'star', true); this.pulseFx('gold'); this.snd.chime([523, 659, 784, 1047]); this.snd.buzz([20, 30, 50]); }
    }
    if (e.kind === 'loot') {
      const tier = e.tier ?? 0;
      // Common loot is a sound and a line in the log; only a rarer find says so.
      if (tier) this.cue(t('{0} FIND', RARITY[tier].name.toUpperCase()), (['xp', 'rare', 'epic', 'gold'] as const)[tier], e.text, tier >= 2);
      this.snd.pickup(4 + tier * 4); if (tier >= 2) { this.snd.chime(tier === 3 ? [523, 784, 1047, 1319, 1568] : [659, 988, 1319]); this.pulseFx(tier === 3 ? 'gold' : 'joker'); }
      this.snd.buzz(tier >= 2 ? [30, 40, 80] : 14);
    }
    if (e.kind === 'cover') { this.snd.pickup(2 + (e.v ?? 1) * 2, 0.6); this.snd.buzz(6); }
    if (e.kind === 'coverLost' && (e.v ?? 1) >= 3) { this.popAt(e, t('COVER LOST'), 'bad'); this.snd.sfx('locked'); }
    if (e.kind === 'contract') { this.rewardLine(`✅ ${e.text}`, t('JOB DONE')); this.snd.chime([784, 988, 1175]); this.snd.buzz([15, 30, 15]); }
    if (e.kind === 'set') { this.rewardLine(e.text ?? '', t('SET ×{0}', e.v ?? 2)); this.snd.chime([523, 784, 1047]); }
    if (e.kind === 'lockdown') { this.beatCard('wanted', t('The backdoor is open'), t('LOCKDOWN'), this.host.s.exit.trail === undefined ? t('Hunters are sent to {0}', CITY[this.host.s.exit.d].name) : t('They search {0}: your false trail works', CITY[this.host.s.exit.trail].name), undefined, undefined, true); this.snd.alarm(); this.snd.slam(); this.pulseFx('spot'); this.snd.buzz([80, 40, 80, 40, 120]); }
    this.host.emit();
  }
}
