// The session layer (docs/architecture.md): screens, pacing, saves. It owns no rules (core does) and draws nothing
// (the stage and the DOM UI do). Pacing copies mobile/src/game/game.ts so a run takes as long as in the shipped app:
// MIN_PER_SEC game minutes per real second at 1x, asleep SLEEP_FF x, resting IDLE_FF x, a trip TRANSIT_SEC.
import { createCore, type CoreEvent, type GameCore } from '../../../core/src/api';
import { CITY, kindOf, type DistrictKey } from '../../../core/src/city';
import {
  HOODS, PERKS, STARTER_PERKS, claim, parseMeta, rewardInfo, planRun, settle, type Meta, type PerkKey, type RunSetup, type Settled,
} from '../../../core/src/meta';
import { IDLE_FF, MIN_PER_SEC, SLEEP_FF, type Joker, type SimState } from '../../../core/src/sim';
import { TRANSIT_SEC } from '../../../core/src/bot';
import { mainCause, runTally } from '../../../core/src/story';

export type Screen = 'title' | 'loadout' | 'run' | 'end';
/** The shipped game's speed steps (src/survival/render.ts SPEED_MULT), plus 4x for the slice's demo runs. */
export const SPEEDS = [0, 1, 2, 4] as const;
const SAVE = 'stc-slice-meta';

/** Game minutes to advance for `dtMs` of real time (pure, tested). */
export function paceMinutes(s: Pick<SimState, 'travel'> & { runner: Pick<SimState['runner'], 'sleep' | 'idle' | 'queue'> }, dtMs: number, speed: number): number {
  if (speed <= 0) return 0;
  if (s.travel) return ((s.travel.arrive - s.travel.depart) * dtMs) / (TRANSIT_SEC * 1000);
  const mult = s.runner.sleep ? SLEEP_FF : s.runner.idle && !s.runner.queue.length ? Math.max(IDLE_FF, speed) : speed;
  return (Math.min(dtMs, 100) / 1000) * MIN_PER_SEC * mult;
}

export type Loadout = { alias: string; hood: number; perks: PerkKey[] };

export class Session {
  screen: Screen = 'title';
  meta: Meta;
  core: GameCore | null = null;
  setup: RunSetup | null = null;
  seed = 0;
  speed = 1;
  paused = false;
  settled: Settled | null = null;
  /** The unlock this run earned (the slice auto-takes the first card the app would offer). */
  reward: ReturnType<typeof rewardInfo> | null = null;
  /** Events since the last frame (for HUD, sound, haptics, camera). */
  events: CoreEvent[] = [];
  /** Real ms since the run ended (the end screen waits a beat on the catch). */
  endedAt = 0;
  private store: Pick<Storage, 'getItem' | 'setItem'> | null;

  constructor(store: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null) {
    this.store = store;
    this.meta = parseMeta(store?.getItem(SAVE) ?? null);
    if (!this.meta.you.alias) this.meta.you = { alias: 'GHOST', hood: 0 };
  }

  /** A finished run played elsewhere (the balance bot, for the end-screen demo). */
  private adopted: SimState | null = null;
  get state(): SimState | null { return this.adopted ?? (this.core?.state as SimState | undefined) ?? null; }
  adopt(s: SimState, seed: number) { this.adopted = s; this.setup = s.setup; this.seed = seed; this.core = null; this.screen = 'run'; }
  ownedPerks(): PerkKey[] { return this.meta.perks.length ? this.meta.perks : [...STARTER_PERKS]; }
  perkInfo = PERKS;
  hoods = HOODS;

  toLoadout() { this.screen = 'loadout'; }

  /** Plan the next run from the save (same planner as the app): which districts, where you start. */
  preview(seed: number): { setup: RunSetup; names: { icon: string; name: string; start: boolean }[] } {
    const setup = planRun(this.meta, seed);
    return { setup, names: setup.keys.map((k: DistrictKey, i: number) => ({ icon: kindOf(k).icon, name: kindOf(k).name, start: i === setup.start })) };
  }

  start(l: Loadout, seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0) {
    this.meta.you = { alias: l.alias.trim().slice(0, 12) || 'GHOST', hood: l.hood };
    this.meta.loadout = l.perks.slice(0, this.meta.slots);
    this.save();
    this.seed = seed;
    this.setup = planRun(this.meta, seed);
    this.adopted = null;
    this.core = createCore(seed, this.setup);
    this.screen = 'run'; this.speed = 1; this.paused = false; this.settled = null; this.endedAt = 0;
    this.events = [];
    return this.core;
  }

  /** Advance the run by `dtMs` of real time. Returns the events of this frame. */
  frame(dtMs: number): CoreEvent[] {
    const c = this.core;
    if (!c || this.screen !== 'run') return (this.events = []);
    const s = c.state as SimState;
    if (s.result) { this.endedAt += dtMs; this.events = []; if (this.endedAt > 1600) this.finish(); return this.events; }
    const minutes = this.paused ? 0 : paceMinutes(s, dtMs, SPEEDS[this.speed]);
    this.events = minutes > 0 ? c.advance(minutes) : c.advance(0);
    return this.events;
  }

  /** Whether a steer push is on. Core's drive is sticky (it holds until `null`), so whoever pushes must let go. */
  steering = false;
  steer(dir: { x: number; y: number } | null) { this.core?.send({ kind: 'steer', dir }); this.steering = !!dir; }
  /** Let go of the stick: call when a menu, draft or pause opens, so the runner never walks on under an overlay. */
  releaseSteer() { if (this.steering) this.steer(null); }
  setSpeed(i: number) { this.speed = Math.max(1, Math.min(SPEEDS.length - 1, i)); this.paused = false; }
  joker(i: number) { this.core?.send({ kind: 'joker', index: i }); }
  pick(j: Joker) { this.core?.send({ kind: 'pick', joker: j }); }

  /** Close the run: the same bookkeeping the app does (nemesis, contacts, bests, unlock cards). */
  finish() {
    const s = this.state;
    if (!s?.result || this.screen === 'end') return;
    const res = s.result, h = res.by !== undefined ? s.hunters.find((x) => x.id === res.by) : undefined;
    this.settled = settle(this.meta, {
      kind: res.kind, cause: res.kind === 'caught' ? mainCause(s) : null, start: CITY[this.setup!.start].key,
      catcher: h ? { name: h.name, app: h.app, nemesis: !!h.nemesis } : null,
      nemesisInPlay: !!this.setup!.nemesis, ...runTally(s),
      loyal: s.people.flat().filter((n) => n.loyal && !n.contact).map((n) => ({ name: n.name, role: n.role, app: n.app, key: CITY[n.district].key, since: this.meta.runs + 1 })),
    }, this.seed);
    // The slice has no spoils screen: take the first offered card so the next run still changes.
    const card = this.meta.offer?.cards[0];
    this.reward = card ? rewardInfo(card) : null;
    if (card) claim(this.meta, card);
    this.meta.offer = null;
    this.save();
    this.screen = 'end';
  }

  toTitle() { this.screen = 'title'; this.adopted = null; }
  save() { try { this.store?.setItem(SAVE, JSON.stringify(this.meta)); } catch { /* private mode */ } }
}
