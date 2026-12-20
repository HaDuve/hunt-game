// The seam between the game's rules (this package) and anything that draws, plays sound or reads input.
//
// Rules (docs/architecture.md):
// - core never imports a renderer, audio, DOM, React or three. `core/tsconfig.json` has no DOM lib and
//   `core/test/boundary.test.ts` fails on any such import; `.github/workflows/core.yml` runs both on every PR.
// - core is deterministic: same seed + same commands at the same game times = the same run, on V8 and Hermes.
// - Presentation reads state through `GameCore.state` (deeply read-only, zero-copy) and reacts to `CoreEvent`s.
//   It changes the game only through `GameCore.send(Command)`.
import { CITY, District } from './city';
import { RunSetup } from './meta';
import {
  Action, Joker, LogKind, NpcVerb, SimState, SpotOption, TravelMode, cancel, defaultSetup, drive, huntersHere, inChase, newSim,
  npcVerbs, pickJoker, queue, spotsNear, tick, torchOn, useJoker,
} from './sim';
import { Pos } from './world';

/** Deeply read-only view: renderers can look, never touch. */
export type DeepReadonly<T> = T extends (...a: never[]) => unknown ? T
  : T extends ReadonlyMap<infer K, infer V> ? ReadonlyMap<K, DeepReadonly<V>>
  : T extends ReadonlySet<infer V> ? ReadonlySet<DeepReadonly<V>>
  : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
  : T;

/** The game's fixed step, in game minutes. Every client slices time the same way, so runs replay identically. */
export const STEP_MIN = 0.25; // keep a power of two: sums of it are exact in floating point

/** Everything a player (or bot, or replay) can do to the run. */
export type Command =
  /** Walk somewhere, or do something with a person or a spot (decision 40: it replaces what you were doing). */
  | { kind: 'act'; action: Action }
  /** Direct movement from a stick, keys or thumb pad: a push in tiles (length 0..1), or null to let go. */
  | { kind: 'steer'; dir: Pos | null }
  /** Drop the queued action at `index` (0 = the current one). */
  | { kind: 'cancel'; index: number }
  /** Play the joker in hand slot `index`. */
  | { kind: 'joker'; index: number }
  /** Take one joker from the draft offered after a clue. */
  | { kind: 'pick'; joker: Joker };

/** Things that happened during `advance`, in order. Presentation turns these into sound, haptics, camera moves and UI. */
export type CoreEvent =
  | { type: 'spotted'; t: number; hunter: number }
  | { type: 'chase'; t: number; on: boolean }
  | { type: 'ping'; t: number; d: number; at: Pos; r: number }
  | { type: 'call-warn'; t: number; npc: number }
  | { type: 'torch'; t: number; hunter: number; on: boolean }
  | { type: 'depart'; t: number; mode: TravelMode; from: number; to: number }
  | { type: 'arrive'; t: number; d: number }
  | { type: 'escort'; t: number; at: Pos }
  | { type: 'draft'; t: number; jokers: readonly Joker[] }
  | { type: 'toast'; t: number; text: string; at?: Pos; who?: { kind: 'npc' | 'hunter' | 'rival'; id: number }; say?: string }
  | { type: 'log'; t: number; kind: LogKind; text: string }
  | { type: 'end'; t: number; kind: 'win' | 'caught' | 'collapsed'; text: string; by?: number };

/** The rules engine for one run. */
export interface GameCore {
  /** The whole run state, read-only. Valid until the next `advance`/`send`; don't keep references across frames. */
  readonly state: DeepReadonly<SimState>;
  /** The district you're in (static layout: grid, blocks, gates). */
  readonly district: DeepReadonly<District>;
  /** Apply a player command now. */
  send(cmd: Command): void;
  /** Add `minutes` of game time and run every whole `STEP_MIN` step now due; the remainder carries to the next call, so
   *  any frame rate gives the same run. Returns what happened. */
  advance(minutes: number): CoreEvent[];
  /** How far (0..1) the carried remainder is into the next step: pass it to `Renderer.draw` to interpolate. */
  readonly alpha: number;
  /** What you can do at a spot / with a person (for menus and prompts). */
  spotsNear(p: Pos): readonly SpotOption[];
  npcVerbs(npc: number): readonly NpcVerb[];
}

/** Quality tiers (rendering thread): renderers pick effects per tier and may auto-scale between them. */
export type QualityTier = 'low' | 'mid' | 'high';

/** What a renderer reports so the perf harness and auto-scaler can hold the budgets (16 ms, <150 draws, <50 MB GPU). */
export type RenderStats = { frameMs: number; drawCalls: number; triangles: number; gpuBytes: number; tier: QualityTier };

/** Implemented by the Three.js renderer (and the legacy canvas renderer while both live). Owns no game rules. */
export interface Renderer<Target = unknown> {
  mount(target: Target): void;
  /** Build static geometry for a district (called on start and after each trip). */
  loadDistrict(d: DeepReadonly<District>): void;
  /** Draw one frame. `alpha` (0..1) is how far real time is into the next fixed step, for interpolation. */
  draw(state: DeepReadonly<SimState>, events: readonly CoreEvent[], alpha: number): void;
  resize(width: number, height: number, pixelRatio: number): void;
  setQuality(tier: QualityTier): void;
  stats(): RenderStats;
  dispose(): void;
}

/** Sound and haptics listen to the same events; no rules live there either. */
export interface AudioSink { play(events: readonly CoreEvent[], state: DeepReadonly<SimState>): void }

/** Start a run. `CITY` is module state in core: one live run per JS realm (see docs/architecture.md, risk 1). */
export function createCore(seed: number, setup: RunSetup = defaultSetup()): GameCore {
  const s = newSim(seed, setup);
  const seen = { log: s.log.length, toast: s.toasts[s.toasts.length - 1] ?? null, spotted: s.spotted, chase: inChase(s),
    ping: s.ping.last, warn: s.callWarn, travel: s.travel, d: s.d, escort: s.escort, draft: s.draft, torches: new Set<number>(), ended: false };
  const out: CoreEvent[] = [];
  // Only whole steps are ticked; the remainder waits. STEP_MIN is a power of two, so `t` stays exact.
  let acc = 0;

  /** Turn state changes into events. Cheap: compares references and counters, no deep diffing. */
  function collect() {
    const t = s.t;
    for (let i = seen.log; i < s.log.length; i++) { const e = s.log[i]; out.push({ type: 'log', t: e.t, kind: e.kind, text: e.text }); }
    seen.log = s.log.length;
    const from = seen.toast ? s.toasts.lastIndexOf(seen.toast) + 1 : 0;
    for (let i = from; i < s.toasts.length; i++) { const x = s.toasts[i]; out.push({ type: 'toast', t: x.t, text: x.text, at: x.at, who: x.who, say: x.say }); }
    seen.toast = s.toasts[s.toasts.length - 1] ?? null;
    if (s.spotted && s.spotted !== seen.spotted) out.push({ type: 'spotted', t: s.spotted.t, hunter: s.spotted.hunter });
    seen.spotted = s.spotted;
    const chase = inChase(s);
    if (chase !== seen.chase) out.push({ type: 'chase', t, on: chase });
    seen.chase = chase;
    if (s.ping.last && s.ping.last !== seen.ping) { const p = s.ping.last; out.push({ type: 'ping', t: p.t, d: p.d, at: p.at, r: p.r }); }
    seen.ping = s.ping.last;
    if (s.callWarn && s.callWarn !== seen.warn) out.push({ type: 'call-warn', t, npc: s.callWarn.npc });
    seen.warn = s.callWarn;
    if (s.travel && s.travel !== seen.travel) out.push({ type: 'depart', t, mode: s.travel.mode, from: s.travel.from, to: s.travel.to });
    seen.travel = s.travel;
    if (s.d !== seen.d && !s.travel) { out.push({ type: 'arrive', t, d: s.d }); seen.d = s.d; }
    if (s.escort && s.escort !== seen.escort) out.push({ type: 'escort', t, at: s.escort.at });
    seen.escort = s.escort;
    if (s.draft && s.draft !== seen.draft) out.push({ type: 'draft', t, jokers: s.draft });
    seen.draft = s.draft;
    const on = new Set<number>();
    for (const h of huntersHere(s)) if (torchOn(s, h)) { on.add(h.id); if (!seen.torches.has(h.id)) out.push({ type: 'torch', t, hunter: h.id, on: true }); }
    for (const id of seen.torches) if (!on.has(id)) out.push({ type: 'torch', t, hunter: id, on: false });
    seen.torches = on;
    if (s.result && !seen.ended) { seen.ended = true; out.push({ type: 'end', t, kind: s.result.kind, text: s.result.text, by: s.result.by }); }
  }

  return {
    get state() { return s as DeepReadonly<SimState>; },
    get district() { return CITY[s.d] as DeepReadonly<District>; },
    send(cmd) {
      switch (cmd.kind) {
        case 'act': queue(s, cmd.action); break;
        case 'steer': drive(s, cmd.dir); break;
        case 'cancel': cancel(s, cmd.index); break;
        case 'joker': useJoker(s, cmd.index); break;
        case 'pick': pickJoker(s, cmd.joker); break;
      }
    },
    get alpha() { return acc / STEP_MIN; },
    advance(minutes) {
      out.length = 0;
      collect(); // commands sent since the last advance can change state too
      acc += Math.max(0, minutes);
      // A tiny epsilon so 4 × 0.0625 still makes a whole step despite float error.
      while (acc >= STEP_MIN - 1e-9 && !s.result) {
        acc = Math.max(0, acc - STEP_MIN);
        tick(s, STEP_MIN);
        collect();
      }
      if (s.result) acc = 0;
      return out.slice();
    },
    spotsNear: (p) => spotsNear(s, p),
    npcVerbs(id) { const n = s.npcs.find((x) => x.id === id); return n ? npcVerbs(s, n) : []; },
  };
}
