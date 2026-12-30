// The player's profile: everything that outlives a run and lives in the store. Progress (meta) per save slot, the slot in
// use, settings, the tips already shown and whether the intro comic has played. Game reads and changes these only through
// here, so the save format (keys and JSON) has one owner. The keys are the browser build's, so old saves load unchanged.
import { type Custom, parseCustom } from '../../../src/survival/custom';
import { type Meta, type NemesisRec, newAlias, newMeta, parseMeta } from '../../../src/survival/meta';
import { type RunHead, type SavedRun, readHead, readRun, writeRun } from '../../../src/survival/runSave';
import { LANGS, type Lang, deviceLang } from '../../../src/survival/i18n';
import { defaultMode, isControlMode, type ControlMode } from './controlMode';
import { isZoomLevel, type ZoomLevel } from './zoom';

/** Where the profile lives: localStorage in the browser, AsyncStorage-backed in the app, a Map in tests. */
export type Store = { get: (k: string) => string | null; set: (k: string, v: string) => void };

const META_KEY = 'survive.meta', TIP_KEY = 'stc-tips-v1', STREET_TIP_KEY = 'stc-street-tips-v1', INTRO_KEY = 'survive.intro', SWIPE_KEY = 'stc-swipes-v1';
export const SETTINGS_KEY = 'survive.settings';
/** Save slots (decision 151): three; the first is the original save key, so old progress is slot 1. */
export const SAVE_SLOTS = 3;
const SLOT_KEY = 'survive.slot';
const slotKey = (i: number) => (i === 0 ? META_KEY : `${META_KEY}.${i + 1}`);
/** The run left in a slot (menu audit, 1), beside its progress. */
const RUN_KEY = 'survive.run', runKey = (i: number) => `${RUN_KEY}.${i + 1}`;
/** What the slot picker shows of a save, without loading it. `run`: the clock of the run left in it, in game minutes. */
export type SlotInfo = { i: number; active: boolean; empty: true } | {
  i: number; active: boolean; empty: false; custom: boolean; alias: string; hood: number; runs: number; wins: number; leaks: number; crew: { hood: number }[]; ng: number; unlocked: number; nemesis: string | null; nem: NemesisRec | null; run: number | null;
};
/** A save nobody has played or named yet counts as empty. */
const unplayed = (m: Meta) => m.runs === 0 && !m.you.alias;

/** Player settings (decision 116). Tap to move is the default; thumb sticks put a joystick under the left thumb and Act under the right. */
export type Controls = 'tap' | 'thumbs';
/** Interface size (UI sizing pass, Dec 2026; slider, decision 191): one scale for every font, icon and touch target, menus
 *  and in-game. A free value on a slider from UI_MIN to UI_MAX (200%, decision 192) in UI_STEP steps. A save above it clamps down. */
export const UI_MIN = 0.9, UI_MAX = 2, UI_STEP = 0.05;
/** The four steps the setting had before the slider: a save that still holds one comes back at the same size. */
const UI_LEGACY: Record<string, number> = { small: 0.9, default: 1, large: 1.15, xl: 1.3 };
/** A scale on the slider: clamped to the range and snapped to a step (so 1.15 stays 1.15, not 1.1500000001). */
export const snapUi = (v: number): number => +(Math.round(Math.min(UI_MAX, Math.max(UI_MIN, v)) / UI_STEP) * UI_STEP).toFixed(2);
/** The size a first start opens at, from the window (points): a big desktop or tablet window sits further away. It has to be wide
 *  too, or a tall phone would count; a player's own choice is saved and wins. */
export const startUi = (w: number, h: number): number => (h >= 1080 && w >= 1350 ? 1.5 : h >= 900 && w >= 1125 ? 1.25 : 1);
const parseUi = (v: unknown, start: number): number => v === undefined ? start : typeof v === 'number' && Number.isFinite(v) ? snapUi(v) : typeof v === 'string' && Object.hasOwn(UI_LEGACY, v) ? UI_LEGACY[v] : 1;
/** `ui`: the interface scale (1 = Default). `mode`: the control mode last used (see controlMode.ts), so the game opens the way you left it.
 *  `lang`: German or English (i18n.ts), the device's language until the player picks one.
 *  `tips`: the tutorial hints (`tips` in the code), which pause the game (decision 287). Off until the player says yes; missing until they have answered.
 *  `watch`: the street shows what each hunter in sight watches (decision 319); missing is off.
 *  `zoom`: how close the player likes the city (zoom.ts); missing is normal. */
export type Settings = { controls: Controls; ui: number; mode: ControlMode; lang: Lang; tips?: boolean; watch?: boolean; zoom?: ZoomLevel };
/** `finePointer`: the device has a mouse or trackpad, for the mode of a fresh install. `start`: its interface size (`startUi`). */
export const parseSettings = (raw: string | null, finePointer = false, start = 1): Settings => {
  let o: Partial<Settings> = {};
  try { o = (JSON.parse(raw ?? '{}') ?? {}) as Partial<Settings>; } catch { /* a broken save: defaults */ }
  const controls: Controls = o.controls === 'thumbs' ? 'thumbs' : 'tap';
  return { controls, ui: parseUi(o.ui, start), mode: isControlMode(o.mode) ? o.mode : defaultMode(controls, finePointer), lang: LANGS.includes(o.lang as Lang) ? o.lang as Lang : deviceLang(), ...(typeof o.tips === 'boolean' ? { tips: o.tips } : null), ...(o.watch === true ? { watch: true } : null), ...(isZoomLevel(o.zoom) ? { zoom: o.zoom } : null) };
};
const parseTips = (raw: string | null): Set<string> => {
  try { return new Set<string>(JSON.parse(raw ?? '[]') as string[]); } catch { return new Set<string>(); }
};

const parseCounts = (raw: string | null): Record<string, number> => {
  try { const o = JSON.parse(raw ?? '{}') as unknown; return o && typeof o === 'object' && !Array.isArray(o) ? o as Record<string, number> : {}; } catch { return {}; }
};
/** After this many uses you know a swipe. */
export const SWIPE_LEARNED = 2;

export class Profile {
  /** Progress in the slot in use. Changed in place by the run's settle/claim; call saveMeta() after. */
  meta: Meta;
  /** The save slot in use (decision 151). */
  slot: number;
  settings: Settings;
  introSeen: boolean;
  /** Tips already shown (shared by every slot; a new player in a slot starts them over). */
  tipsSeen: Set<string>;
  /** The street test's tips already shown (decision 207), apart from the normal game's. */
  streetTipsSeen: Set<string>;

  /** How often each right-thumb swipe has been used: a way used `SWIPE_LEARNED` times is no longer drawn. */
  swipes: Record<string, number>;
  constructor(private store: Store, finePointer = false, start = 1) {
    const sl = Number(store.get(SLOT_KEY));
    this.slot = Number.isInteger(sl) && sl >= 0 && sl < SAVE_SLOTS ? sl : 0;
    this.meta = parseMeta(store.get(slotKey(this.slot)));
    this.introSeen = store.get(INTRO_KEY) === '1';
    this.settings = parseSettings(store.get(SETTINGS_KEY), finePointer, start);
    this.tipsSeen = parseTips(store.get(TIP_KEY));
    this.streetTipsSeen = parseTips(store.get(STREET_TIP_KEY));
    this.swipes = parseCounts(store.get(SWIPE_KEY));
  }

  saveMeta() { this.store.set(slotKey(this.slot), JSON.stringify(this.meta)); }
  seeStreetTip(key: string) { this.streetTipsSeen.add(key); this.store.set(STREET_TIP_KEY, JSON.stringify([...this.streetTipsSeen])); }
  knowsSwipe(way: string) { return (this.swipes[way] ?? 0) >= SWIPE_LEARNED; }
  usedSwipe(way: string) { if (this.knowsSwipe(way)) return; this.swipes = { ...this.swipes, [way]: (this.swipes[way] ?? 0) + 1 }; this.store.set(SWIPE_KEY, JSON.stringify(this.swipes)); }
  saveTips() { this.store.set(TIP_KEY, JSON.stringify([...this.tipsSeen])); }
  /** The one way settings change: merged, then saved. */
  patchSettings(p: Partial<Settings>) { this.settings = { ...this.settings, ...p }; this.store.set(SETTINGS_KEY, JSON.stringify(this.settings)); }
  markIntroSeen() { this.introSeen = true; this.store.set(INTRO_KEY, '1'); }
  /** Forget the tips shown (replay tips, or a new player in a slot). */
  clearTips() { this.tipsSeen.clear(); this.saveTips(); this.streetTipsSeen.clear(); this.store.set(STREET_TIP_KEY, '[]'); this.swipes = {}; this.store.set(SWIPE_KEY, '{}'); }

  // ---------- Story-Mode or Custom Mode ----------
  /** No run played to its end here, and none left open: this save's mode can still be chosen. */
  fresh(): boolean { return this.meta.runs === 0 && this.runHead() === null; }
  /** Custom Mode (`hardcore`) or story, for good once the save's first run is under way. False when it is too late. */
  setMode(mode: Meta['mode']): boolean {
    if (!this.fresh()) return false;
    const { mode: _was, ...rest } = this.meta;
    this.meta = mode ? { ...rest, mode } : rest; this.saveMeta();
    return true;
  }

  /** Custom Mode's settings for this save's next run. A new save may set them before it picks the mode. */
  setCustom(c: Custom) { this.meta.custom = parseCustom(c); this.saveMeta(); }

  // ---------- alias (decision 131) ----------
  /** Deal a handle if there is none yet. */
  ensureAlias(rng: () => number) { if (!this.meta.you.alias) this.setAlias(newAlias(rng)); }
  /** A new dealt handle, never the one you had. */
  rerollAlias(rng: () => number) { this.setAlias(newAlias(rng, this.meta.you.alias)); }
  /** Keep a (cleaned) handle; nothing is saved when it is unchanged. */
  setAlias(a: string) { if (a === this.meta.you.alias) return; this.meta.you = { ...this.meta.you, alias: a }; this.saveMeta(); }
  setHood(i: number) { this.meta.you = { ...this.meta.you, hood: i }; this.saveMeta(); }

  // ---------- the run left in the slot (menu audit, 1) ----------
  /** Each slot's run in short, read once: the store holds the whole run, too much to read every frame. */
  private heads: (RunHead | null | undefined)[] = [];
  private headOf(i: number): RunHead | null {
    const known = this.heads[i];
    return known !== undefined ? known : (this.heads[i] = readHead(this.store.get(runKey(i))));
  }
  saveRun(r: SavedRun) { const raw = writeRun(r); this.store.set(runKey(this.slot), raw); this.heads[this.slot] = readHead(raw); }
  /** The slot's run, with its city laid out; null when there is none, or none this version can play. */
  loadRun(): SavedRun | null { return readRun(this.store.get(runKey(this.slot))); }
  /** A run was saved here, playable or not. */
  hasRun(): boolean { return !!this.store.get(runKey(this.slot)); }
  runHead(): RunHead | null { return this.headOf(this.slot); }
  dropRun(i = this.slot) { this.heads[i] = null; if (this.store.get(runKey(i))) this.store.set(runKey(i), ''); }

  // ---------- save slots (decision 151) ----------
  slotList(): SlotInfo[] {
    return Array.from({ length: SAVE_SLOTS }, (_, i): SlotInfo => {
      const raw = i === this.slot ? JSON.stringify(this.meta) : this.store.get(slotKey(i));
      const m = raw ? parseMeta(raw) : null;
      const active = i === this.slot;
      if (!m || unplayed(m)) return { i, active, empty: true };
      return { i, active, empty: false, custom: m.mode === 'hardcore', alias: m.you.alias, hood: m.you.hood, runs: m.runs, wins: m.wins, leaks: m.crew.length, crew: m.crew.map((c) => ({ hood: c.hood })), ng: m.ng, unlocked: m.unlocked.length, nemesis: m.nemesis?.name ?? null, nem: m.nemesis ?? null, run: this.headOf(i)?.t ?? null };
    });
  }
  /** Switch to slot i and load its progress. Null when nothing changed; else whether it holds a new player, who gets the
   *  intro and the tips again (and for one who has played, the saved intro flag comes back). */
  useSlot(i: number): { newPlayer: boolean } | null {
    if (i < 0 || i >= SAVE_SLOTS || i === this.slot) return null;
    this.slot = i;
    this.store.set(SLOT_KEY, String(i));
    const raw = this.store.get(slotKey(i));
    this.meta = parseMeta(raw);
    const newPlayer = !raw || unplayed(this.meta);
    this.afterSwitch(newPlayer);
    return { newPlayer };
  }
  /** Wipe slot i for good. True when it was the slot in use, which then starts over as a new player. */
  eraseSlot(i: number): boolean {
    if (i < 0 || i >= SAVE_SLOTS) return false;
    this.store.set(slotKey(i), ''); this.dropRun(i);
    if (i !== this.slot) return false;
    this.meta = newMeta();
    this.afterSwitch(true);
    return true;
  }
  private afterSwitch(newPlayer: boolean) {
    if (newPlayer) { this.introSeen = false; this.clearTips(); this.patchSettings({ tips: undefined }); } else this.introSeen = this.store.get(INTRO_KEY) === '1';
  }
}
