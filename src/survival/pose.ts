/**
 * Action animation: a small pose layer over the walk and run cycles.
 *
 * Every player action plays a clip in three beats, the way hand-keyed game animation is built:
 * anticipation (a small counter-move that tells you what is coming), the action itself (often a loop),
 * and recovery (settling back to a neutral stand). Clips are keyframes on a handful of channels
 * (hip drop, lean, hand and foot targets, head, lift, squash) sampled with per-key easing, plus slow
 * oscillators that keep a held pose alive. `figure` in render.ts turns the channels into a body with
 * two-bone IK, so the same clip reads in the 2D view and on the 3D sprite sheet.
 *
 * This file is pure (no canvas, no sim) and allocation-free per frame: each animated person owns one
 * `PoseState` with two preallocated arrays, and `drive` writes into them. Gameplay timing never waits
 * for a clip: timed actions follow the sim's progress, short ones finish their last beat as a
 * render-only tail, and any clip hands the legs back to the walk the moment you move.
 */

// ---------- channels ----------
/** Upper-body and leg weights: 0 = the plain walk/run cycle, 1 = fully posed. */
export const WU = 0, WL = 1;
/** Hip drop (units down), hip shift (units forward), torso lean (rad, + forward), whole-body lift (units up), squash (+ squash, - stretch). */
export const DROP = 2, HIPX = 3, LEAN = 4, LIFT = 5, SQ = 6;
/** Hand targets relative to each shoulder, in figure units (+x forward, +y down): front (near) hand, back (far) hand. */
export const FX = 7, FY = 8, BX = 9, BY = 10;
/** Feet forward of the hips (sitting, tucking), head offset (units), lying (0 stand .. 1 flat), hand glow, prop visibility, effect amount. */
export const FF = 11, HX = 12, HY = 13, LIE = 14, GLOW = 15, PROPK = 16, FXK = 17;
/** Channels that blend. The ones after are copied: prop id, effect id, clip-local time in ms. */
export const BLEND = 18;
export const PROP = 18, FXID = 19, TM = 20;
export const N = 21;

export const enum Prop { None = 0, Cup = 1, Phone = 2, Paper = 3, Food = 4, Chip = 5, Bottle = 6, Book = 7, Bowl = 8, Crumbs = 9, Shirt = 10, Broom = 11, Camera = 12, Handset = 13,
  /** Nothing in the hand, but it goes to the face: the chin, the temple, or both hands cupped at the mouth. */ Chin = 14, Temple = 15, Cupped = 16,
  /** A phone booth's receiver, which the booth draws. */ Receiver = 17 }
export const enum Fx { None = 0, Scan = 1, Glitch = 2 }

type ChName = 'wu' | 'wl' | 'drop' | 'hipX' | 'lean' | 'lift' | 'sq' | 'fx' | 'fy' | 'bx' | 'by' | 'ff' | 'hx' | 'hy' | 'lie' | 'glow' | 'propK' | 'fxK';
const CH: Record<ChName, number> = { wu: WU, wl: WL, drop: DROP, hipX: HIPX, lean: LEAN, lift: LIFT, sq: SQ, fx: FX, fy: FY, bx: BX, by: BY, ff: FF, hx: HX, hy: HY, lie: LIE, glow: GLOW, propK: PROPK, fxK: FXK };

/** Standing still, arms relaxed at the sides. */
export const REST: Readonly<Partial<Record<ChName, number>>> = { wu: 1, wl: 1, fx: 0.6, fy: 5.9, bx: -0.5, by: 5.9 };

// ---------- easing ----------
type Ease = 'io' | 'in' | 'out' | 'back' | 'lin';
const EASE: Record<Ease, number> = { io: 0, in: 1, out: 2, back: 3, lin: 4 };
export function ease(e: number, t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  switch (e) {
    case 1: return t * t * t;
    case 2: { const k = 1 - t; return 1 - k * k * k; }
    case 3: { const c = 1.70158, k = t - 1; return 1 + (c + 1) * k * k * k + c * k * k; } // ease-out-back: a little overshoot, then settle
    case 4: return t;
    default: return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
}

// ---------- clips ----------
/** A key: the clip's normalised time `u` and the channels that change there (the rest carry over). `e`: easing into this key. */
type Key = { u: number; e?: Ease } & Partial<Record<ChName, number>>;
/** An oscillator on one channel: amplitude, period (ms), phase (rad); `pulse` makes it a soft bump once per period (a sip, a flick). */
type Osc = [ChName, number, number, number?, 'pulse'?];
type ClipDef = {
  keys: Key[];
  /** sim: follows the action's progress, but never faster than `ms`. real: plays over `ms`. idle: enters over `ms`, then holds and loops. */
  mode: 'sim' | 'real' | 'idle';
  ms: number;
  osc?: Osc[];
  /** Where the oscillators run, in `u` (sim and real clips); idle clips start them once entered. */
  oscIn?: [number, number];
  prop?: Prop;
  fx?: Fx;
  fxIn?: [number, number];
  /** Played when this clip ends or is left (stand up, wake, land, sink into the bin). */
  exit?: string;
  /** Legs stay on the walk/run cycle (a flinch while running). */
  upper?: boolean;
  /** Not cut short by moving or by a new action (a vault in mid-air). */
  lock?: boolean;
  /** Where in it (`u`) you sit: on your way to lying, or up from it. The next thing you do sitting or lying goes on from there. */
  sat?: number;
};
export type Clip = {
  name: string; mode: 0 | 1 | 2; ms: number; nk: number; keys: Float32Array; eases: Uint8Array;
  osc: Float32Array; no: number; oscA: number; oscB: number;
  prop: number; fx: number; fxA: number; fxB: number;
  exit: string | null; upper: boolean; lock: boolean; /** -1: you never sit in it. */ sat: number;
};
const STRIDE = BLEND + 1;
function compile(name: string, d: ClipDef): Clip {
  const nk = d.keys.length, keys = new Float32Array(nk * STRIDE), eases = new Uint8Array(nk);
  const cur = new Float32Array(BLEND);
  for (const [k, v] of Object.entries(REST)) cur[CH[k as ChName]] = v!;
  if (d.upper) cur[WL] = 0;
  d.keys.forEach((k, i) => {
    for (const [c, v] of Object.entries(k)) if (c !== 'u' && c !== 'e') cur[CH[c as ChName]] = v as number;
    keys[i * STRIDE] = k.u; keys.set(cur, i * STRIDE + 1); eases[i] = EASE[k.e ?? 'io'];
  });
  const osc = new Float32Array((d.osc?.length ?? 0) * 5);
  d.osc?.forEach((o, i) => osc.set([CH[o[0]], o[1], o[2], o[3] ?? 0, o[4] === 'pulse' ? 1 : 0], i * 5));
  return {
    name, mode: d.mode === 'sim' ? 0 : d.mode === 'real' ? 1 : 2, ms: d.ms, nk, keys, eases, osc, no: d.osc?.length ?? 0,
    oscA: d.oscIn?.[0] ?? 0, oscB: d.oscIn?.[1] ?? 1, prop: d.prop ?? 0,
    fx: d.fx ?? 0, fxA: d.fxIn?.[0] ?? 0, fxB: d.fxIn?.[1] ?? 1, exit: d.exit ?? null, upper: !!d.upper, lock: !!d.lock, sat: d.sat ?? -1,
  };
}

// Poses shared by several clips (hand targets are relative to the shoulder: mouth ≈ (0.3, -3.6), ear ≈ (-1.6, -4.6), chest ≈ (1.8, 2.4)).
const ASK_OPEN: Key = { u: 0.3, e: 'back', lean: 0.2, hy: 0.5, fx: 4.4, fy: 1.8, bx: 4.8, by: 2.2 };
const ask = (prop: Prop): ClipDef => ({
  mode: 'sim', ms: 900,
  keys: prop
    ? [{ u: 0 }, { u: 0.14, e: 'out', lean: -0.05, hy: 0.15, fx: 1, fy: 4.8, bx: 0.2, by: 5 }, ASK_OPEN, { u: 0.6, e: 'io' },
      { u: 0.74, e: 'back', lean: 0.02, hy: 0.1, fx: 1.6, fy: 2.4, bx: 3.6, by: 2.8, propK: 1 }, { u: 0.9 }, { u: 1, e: 'io', ...REST }]
    : [{ u: 0 }, { u: 0.14, e: 'out', lean: -0.05, hy: 0.15, fx: 1, fy: 4.8, bx: 0.2, by: 5 }, ASK_OPEN, { u: 0.84 }, { u: 1, e: 'io', ...REST, lean: 0, hy: 0 }],
  osc: [['fx', 0.4, 900], ['bx', 0.4, 900, 0.5], ['hy', 0.22, 1100]], oscIn: [0.28, prop ? 0.62 : 0.84],
  prop,
});
/** How far the hips drop when somebody sits. */
export const SIT_DROP = 4.2;
const SIT: Key = { u: 1, e: 'out', drop: SIT_DROP, hipX: -1.2, ff: 3.4, lean: 0.05, fx: 3.4, fy: 4.2, bx: 2.6, by: 4.4 };
const SIT_DOWN: Key = { u: 0.45, e: 'in', drop: 1.6, lean: 0.25, fx: 1.6, fy: 4.2, bx: 1, by: 4.6 };
const SIT_OSC: Osc[] = [['hy', 0.12, 2600], ['lean', 0.02, 3200], ['hx', 0.25, 5200, 1]];
const sitWith = (k: Partial<Key>, prop: Prop, osc: Osc[], glow = 0): ClipDef => ({
  mode: 'idle', ms: 560, exit: 'stand', sat: 1, prop, keys: [{ u: 0 }, SIT_DOWN, { ...SIT, ...k, glow, propK: prop ? 1 : 0 }], osc: [...SIT_OSC, ...osc],
});
const BROWSE: ClipDef = {
  mode: 'idle', ms: 460,
  keys: [{ u: 0 }, { u: 1, e: 'out', lean: 0.08, hx: 0.35, hy: 0.2, fx: 3.4, fy: 0.8, bx: 0.8, by: 4.6 }],
  osc: [['fx', 1.2, 2600], ['fy', 0.8, 2600, 1.57], ['hx', 0.4, 4100], ['hipX', 0.3, 3700]],
};
/** One stroke of the broom, there and back. */
export const SWEEP_MS = 1500;
const LYING: Key = { u: 1, e: 'out', lie: 1, drop: 0, lean: 0, fx: 1.2, fy: 2.2, bx: 2, by: 2.8, ff: 1.6, hy: 0 };
/** Lying on a bench: hands on your stomach. */
const BENCHED: Partial<Key> = { lie: 1, lean: 0, fx: 1.9, fy: 4.4, bx: 1.9, by: 4 };
const DRINK: ClipDef = {
  mode: 'sim', ms: 1300,
  keys: [{ u: 0 }, { u: 0.18, e: 'out', lean: -0.08, hy: -0.2, fx: 1.2, fy: 4 },
    { u: 0.38, e: 'io', lean: 0.7, drop: 1.6, hx: 0.6, hy: 0.6, fx: 3.6, fy: 5.5, bx: 3.2, by: 5.6 },
    { u: 0.52, e: 'io', fx: 0.6, fy: -3.2, bx: 2.4, by: -3 }, { u: 0.84 }, { u: 1, e: 'io', ...REST, lean: 0, drop: 0, hx: 0, hy: 0 }],
  osc: [['hy', 0.25, 520], ['fy', 0.5, 520]], oscIn: [0.5, 0.84], prop: Prop.Cupped,
};
const SEARCH: ClipDef = {
  mode: 'sim', ms: 1000,
  keys: [{ u: 0 }, { u: 0.1, e: 'out', lean: -0.12, hx: -0.5, hy: -0.3, fx: 1.4, fy: 4.6 },
    { u: 0.22, e: 'io', lean: 0.55, drop: 1.2, hx: 0.2, hy: 0.4, fx: 4, fy: 6, bx: 3.5, by: 6.2 }, { u: 0.84 },
    { u: 0.92, e: 'back', lean: 0.05, drop: 0, hy: 0.2, fx: 1.8, fy: 2.2, bx: 1, by: 4.4, propK: 1 }, { u: 1, e: 'io', fx: 1.6, fy: 2.6 }],
  osc: [['fx', 1.2, 380], ['fy', 1, 300, 1], ['bx', 1.1, 420, 2], ['by', 0.9, 340], ['lean', 0.06, 700], ['hx', 0.25, 1300]], oscIn: [0.2, 0.86],
  prop: Prop.Food,
};
/** On the dance floor: on the beat from the knees, both arms up in turns. */
const DANCE: ClipDef = {
  mode: 'idle', ms: 420,
  keys: [{ u: 0 }, { u: 1, e: 'out', drop: 0.9, lean: 0.04, fx: 2.8, fy: -0.9, bx: 2.8, by: -0.6 }],
  osc: [['drop', 0.9, 460], ['hipX', 0.35, 920], ['hx', 0.5, 920], ['fy', 2.2, 920], ['by', 2.2, 920, 3.14], ['lean', 0.07, 1840]],
};
const DEFS: Record<string, ClipDef> = {
  // ---- talking to people ----
  chat: {
    mode: 'sim', ms: 900,
    keys: [{ u: 0 }, { u: 0.12, e: 'out', lean: -0.06, hy: 0.25, fx: 1.4, fy: 4.6, bx: 0.4, by: 5.2 },
      { u: 0.26, e: 'back', lean: 0.08, hy: -0.2, fx: 3.6, fy: 1.6, bx: 1.6, by: 3.8 }, { u: 0.82 }, { u: 1, e: 'io', ...REST, lean: 0, hy: 0 }],
    osc: [['fx', 1, 760], ['fy', 0.9, 980, 1], ['bx', 0.9, 1240, 2], ['by', 0.6, 860], ['hy', 0.3, 620], ['lean', 0.03, 1500]], oscIn: [0.22, 0.84],
  },
  /** The person you talk to: turns to you, nods along. */
  listen: {
    mode: 'idle', ms: 380, upper: true,
    keys: [{ u: 0 }, { u: 1, e: 'out', lean: -0.03, hy: 0.1, fx: 1.4, fy: 3.6, bx: 1.8, by: 3.4 }],
    osc: [['hy', 0.3, 700], ['fx', 0.5, 1900], ['hx', 0.15, 2700]],
  },
  /** A friend shows you where they saw a hunter: the arm comes up straight and stays there, the head goes with it. */
  point: {
    mode: 'idle', ms: 420, upper: true,
    keys: [{ u: 0 }, { u: 0.3, e: 'out', lean: -0.05, fx: 1.6, fy: 3.4 }, { u: 1, e: 'back', lean: 0.1, hx: 0.4, hy: -0.1, fx: 5.8, fy: -0.7, bx: -0.6, by: 5.4 }],
    osc: [['fy', 0.25, 620], ['fx', 0.2, 620, 1]],
  },
  ask: ask(Prop.None),
  askFood: ask(Prop.Food),
  askCup: ask(Prop.Cup),
  askBottle: ask(Prop.Bottle),
  /** Copy a look: tap the implant, sweep a hand at them, a holo scan runs down your body. */
  copy: {
    mode: 'sim', ms: 1300,
    keys: [{ u: 0 }, { u: 0.2, e: 'io', hx: 0.5, hy: 0.1, fx: -1.2, fy: -4.2, glow: 0.6 },
      { u: 0.3, e: 'back', lean: 0.05, fx: 4.2, fy: 0.6, bx: 0.6, by: 4.6, glow: 1 }, { u: 0.86, fxK: 1 }, { u: 1, e: 'io', ...REST, hx: 0, hy: 0, lean: 0, glow: 0, fxK: 0 }],
    osc: [['fx', 0.5, 600], ['glow', 0.25, 240]], oscIn: [0.3, 0.86], prop: Prop.Temple, fx: Fx.Scan, fxIn: [0.3, 0.92],
  },
  // ---- the street ----
  drink: DRINK,
  search: SEARCH,
  /** Recover a key shard: a little rise, a deep crouch to the kerb, then up holding the glowing chip. */
  pickup: {
    mode: 'sim', ms: 1100,
    keys: [{ u: 0 }, { u: 0.14, e: 'out', lift: 0.4, sq: -0.06, lean: -0.1, hy: 0.4 },
      { u: 0.42, e: 'io', lift: 0, sq: 0.06, drop: 4.2, lean: 0.55, ff: 0.8, fx: 3.4, fy: 7.6, bx: 1, by: 5, hy: 0.5 },
      { u: 0.52, e: 'lin', sq: 0, glow: 0.6, propK: 1 },
      { u: 0.8, e: 'io', drop: 0, lean: -0.08, ff: 0, fx: 0.4, fy: -2.6, bx: 0.2, by: 5, hy: -0.3, glow: 1 }, { u: 0.86 },
      { u: 1, e: 'io', fx: 1.6, fy: 2.5, hy: 0, lean: 0, glow: 0.4 }],
    osc: [['glow', 0.3, 260]], oscIn: [0.52, 1], prop: Prop.Chip,
  },
  /** Through a door: lean in and push. */
  leave: {
    mode: 'sim', ms: 400,
    keys: [{ u: 0 }, { u: 0.25, e: 'out', lean: -0.06, fx: -0.6, fy: 5 }, { u: 0.65, e: 'back', lean: 0.22, ff: 0.6, fx: 5, fy: 0.4, bx: 1, by: 4.5 }, { u: 1 }],
  },
  /** Off on a trip on foot, or into a van: dip, then a small step up. The metro has none: you walk straight down its steps. */
  go: {
    mode: 'sim', ms: 500,
    keys: [{ u: 0 }, { u: 0.3, e: 'out', drop: 1.4, sq: 0.1, fx: -1, fy: 5, bx: -1.4, by: 5 }, { u: 0.62, e: 'out', drop: 0, lift: 1.4, sq: -0.1, fx: 2, fy: 3 }, { u: 1, e: 'in', ...REST, lift: 0, sq: 0 }],
  },
  /** Fence: crouch and swing the arms back (anticipation), then the vault. */
  hop: {
    mode: 'sim', ms: 200, exit: 'vault',
    keys: [{ u: 0 }, { u: 1, e: 'out', drop: 2.6, lean: 0.35, sq: 0.12, fx: -1.6, fy: 5, bx: -2, by: 5 }],
  },
  vault: {
    mode: 'real', ms: 520, lock: true,
    keys: [{ u: 0, drop: 2.6, lean: 0.35, sq: 0.12, fx: -1.6, fy: 5, bx: -2, by: 5 },
      { u: 0.14, e: 'out', drop: 0, sq: -0.14, lift: 2.5, fx: 3, fy: -2, bx: 2.6, by: -1.5 },
      { u: 0.45, e: 'out', lift: 6, sq: 0, drop: 1.8, ff: 2.2, lean: 0.2, fx: 3.6, fy: 2.4, bx: 3, by: 2.6 },
      { u: 0.78, e: 'in', lift: 0.6, drop: 0, ff: 0.4, sq: -0.06, fx: 2.4, fy: 1, bx: -1, by: 2 },
      { u: 0.88, e: 'out', lift: 0, drop: 2.2, ff: 0, sq: 0.18, lean: 0.25, fx: 3, fy: 3, bx: 1.6, by: 3 },
      { u: 1, e: 'io', ...REST, drop: 0, sq: 0, lean: 0 }],
  },
  /** Up or down a ladder, for the flat view: one hand up while the other pulls, a small heave with each. The dollhouse look puts
   *  every hand and foot on its rung instead (climb.ts). */
  climb: {
    mode: 'sim', ms: 2400,
    keys: [{ u: 0 }, { u: 0.12, e: 'io', lean: 0.08, hy: -0.2, fx: 2.4, fy: -2.2, bx: 2.4, by: -2.2 }, { u: 0.8 }, { u: 1, e: 'io', ...REST, lean: 0, hy: 0 }],
    osc: [['fy', 2.2, 830], ['by', 2.2, 830, Math.PI], ['lift', 0.35, 415], ['lean', 0.03, 830]], oscIn: [0.12, 0.8],
  },
  /** Down a cable: both hands up on the line, legs swinging. */
  ride: {
    mode: 'sim', ms: 1600,
    keys: [{ u: 0 }, { u: 0.3, e: 'io', fx: 0.4, fy: -6, bx: 0.2, by: -6, lift: 2, ff: 1.2 }, { u: 0.72 }, { u: 1, e: 'io', ...REST, lift: 0, ff: 0 }],
    osc: [['ff', 0.6, 700]], oscIn: [0.3, 0.72],
  },
  /** Into a dumpster: grab the rim, swing a leg in, drop out of sight (the sink happens in `hideIn`, while you're already hidden). */
  hide: {
    mode: 'sim', ms: 450, exit: 'hideIn',
    keys: [{ u: 0 }, { u: 0.3, e: 'out', drop: 2.2, sq: 0.1, lean: 0.25, fx: 4, fy: 3, bx: 4, by: 3 },
      { u: 0.7, e: 'out', lift: 9, drop: 1.6, sq: -0.06, ff: 1.6, lean: 0.4, fx: 3.2, fy: 5, bx: 3, by: 5 }, { u: 1, e: 'io', lift: 13.5, sq: 0, lean: 0.45, drop: 3.4, ff: 2, fx: 3, fy: 5.4, bx: 2.6, by: 5.4 }],
  },
  hideIn: {
    mode: 'real', ms: 700, lock: true,
    keys: [{ u: 0, lift: 13.5, lean: 0.45, drop: 3.4, ff: 2, fx: 3, fy: 5.4, bx: 2.6, by: 5.4 }, { u: 0.3, e: 'io', lift: 12.8, lean: 0.2, drop: 3.4 }, { u: 1, e: 'io', lift: -12, drop: 3 }],
  },
  /** While hidden: nothing to draw; leaving it pops you out of the bin. */
  hidden: { mode: 'idle', ms: 1, exit: 'emerge', keys: [{ u: 0, lift: -12, drop: 3 }] },
  emerge: {
    mode: 'real', ms: 1120,
    keys: [{ u: 0, lift: -12, drop: 3, lean: 0.3, fx: 2, fy: -3, bx: 1.6, by: -3 },
      { u: 0.46, e: 'io', lift: 13.5, drop: 3, sq: -0.08, lean: 0.2, fx: 2.6, fy: 4, bx: 2, by: 4 }, { u: 0.6, e: 'io', lift: 13, drop: 1.4, sq: -0.08, lean: 0.1, fx: 2.6, fy: -2.5, bx: 2, by: -2 },
      { u: 0.84, e: 'io', lift: 0, drop: 2, sq: 0.15, lean: 0.2, fx: 3, fy: 3, bx: 1.6, by: 3 }, { u: 1, e: 'io', ...REST, drop: 0, sq: 0, lean: 0 }],
  },
  /** A fake tip: phone out, a glance at the screen, to the ear, other hand on the hip, weight shifting. */
  tip: {
    mode: 'sim', ms: 1250,
    keys: [{ u: 0 }, { u: 0.16, e: 'out', fx: 1.8, fy: 3.4, hy: 0.35, propK: 1, glow: 0.6 },
      { u: 0.36, e: 'io', fx: -1.6, fy: -4.4, hx: -0.15, hy: -0.05, glow: 0.4, bx: 1.2, by: 3.8 }, { u: 0.84 },
      { u: 1, e: 'io', ...REST, hx: 0, hy: 0, glow: 0, propK: 0 }],
    osc: [['hipX', 0.35, 1400], ['hx', 0.2, 900], ['bx', 0.3, 1600], ['glow', 0.15, 300]], oscIn: [0.3, 0.86],
    prop: Prop.Phone,
  },
  /** In a phone booth (booth.ts): take the receiver off its hook, bring it to your ear, the other hand talking along. */
  'tip:phone': {
    mode: 'idle', ms: 620,
    keys: [{ u: 0 }, { u: 0.45, e: 'io', lean: 0.08, fx: 4, fy: 0.4, bx: 1.4, by: 4 }, { u: 1, e: 'io', lean: 0, fx: 1.5, fy: -2.3, hx: 0.1, hy: 0.1, bx: 2.2, by: 2.8 }],
    osc: [['hipX', 0.35, 1700], ['hx', 0.3, 1100], ['bx', 0.8, 640], ['by', 0.8, 820, 1]], prop: Prop.Receiver,
  },
  /** In a phone booth: both hands at the phone's keypad, typing fast, a look up at the screen now and then. */
  'jack:phone': {
    mode: 'idle', ms: 420,
    keys: [{ u: 0 }, { u: 1, e: 'out', lean: 0.12, hy: 0.35, fx: 3.9, fy: 1.2, bx: 3.8, by: 0.9, glow: 1 }],
    osc: [['fy', 0.6, 230], ['by', 0.6, 290, 1.3], ['fx', 0.4, 610], ['bx', 0.35, 470, 2], ['hy', -0.35, 2300, 0, 'pulse'], ['hipX', 0.25, 2100]],
  },
  /** The notice board: look up, hand to the chin. */
  read: {
    mode: 'sim', ms: 1250,
    keys: [{ u: 0 }, { u: 0.2, e: 'out', hy: -0.5, hx: 0.3, lean: -0.08, fx: 1.6, fy: 3 },
      { u: 0.36, e: 'io', fx: 0.6, fy: -2.6, bx: 1.8, by: 3.6 }, { u: 0.86 }, { u: 1, e: 'io', ...REST, hy: 0, hx: 0, lean: 0 }],
    osc: [['hy', 0.2, 1500], ['hx', 0.25, 2300]], oscIn: [0.34, 0.86], prop: Prop.Chin,
  },
  /** The papers: open them wide, head down, a page every so often. */
  news: {
    mode: 'sim', ms: 1100,
    keys: [{ u: 0 }, { u: 0.2, e: 'back', fx: 2.4, fy: 1.6, bx: 4.6, by: 1.8, hy: 0.4, propK: 1 }, { u: 0.86 }, { u: 1, e: 'io', ...REST, hy: 0, propK: 0 }],
    osc: [['fx', 1.6, 1600, 0, 'pulse'], ['hy', 0.15, 2000]], oscIn: [0.2, 0.86], prop: Prop.Paper,
  },
  /** New clothes: pull the top over your head, a glitch as the look changes, tug it down. */
  swap: {
    mode: 'sim', ms: 1200,
    keys: [{ u: 0 }, { u: 0.15, e: 'out', drop: 0.6, fx: 2, fy: 3, bx: 2.6, by: 3.2 },
      { u: 0.42, e: 'io', drop: 0, fx: 0.4, fy: -7.5, bx: 2.6, by: -7.2, hy: 0.3, propK: 1 },
      { u: 0.56, e: 'io', fx: 1, fy: -5, hy: -0.1, propK: 1 }, { u: 0.64, e: 'lin', propK: 0 }, { u: 0.88, e: 'back', fx: 2, fy: 2, bx: 3, by: 2.2, hy: 0 }, { u: 1, e: 'io', ...REST }],
    prop: Prop.Shirt, fx: Fx.Glitch, fxIn: [0.36, 0.76],
  },
  /** Waiting (restroom): hands in pockets, weight from foot to foot. */
  wait: {
    mode: 'sim', ms: 700,
    keys: [{ u: 0 }, { u: 0.2, e: 'io', fx: -0.4, fy: 4.4, bx: 0.3, by: 4.4 }, { u: 0.86 }, { u: 1, e: 'io', ...REST }],
    osc: [['hipX', 0.4, 1800], ['hy', 0.15, 2000], ['hx', 0.3, 2900]], oscIn: [0.2, 0.86],
  },
  /** Soup: bowl in the far hand, spoon to the mouth. */
  soup: {
    mode: 'sim', ms: 1300,
    keys: [{ u: 0 }, { u: 0.2, e: 'back', fx: 1.8, fy: 2.8, bx: 4.6, by: 3, hy: 0.35, propK: 1 }, { u: 0.86 }, { u: 1, e: 'io', ...REST, hy: 0, propK: 0 }],
    osc: [['fy', -5.6, 1100, 0, 'pulse'], ['fx', -1.4, 1100, 0, 'pulse'], ['hy', -0.2, 1100, 0, 'pulse']], oscIn: [0.22, 0.86],
    prop: Prop.Bowl,
  },
  // ---- idle (you stay until you do something else) ----
  sit: sitWith({}, Prop.None, []),
  'sit:cafe': sitWith({ fx: 2.6, fy: 2.4 }, Prop.Cup, [['fy', -6, 4200, 0, 'pulse'], ['fx', -2.2, 4200, 0, 'pulse'], ['hy', -0.2, 4200, 0, 'pulse']]),
  'sit:cafeIn': sitWith({ fx: 2.6, fy: 2.4 }, Prop.Cup, [['fy', -6, 4200, 0, 'pulse'], ['fx', -2.2, 4200, 0, 'pulse'], ['hy', -0.2, 4200, 0, 'pulse']]),
  'sit:library': sitWith({ fx: 2.2, fy: 1.8, bx: 4.4, by: 2, hy: 0.45 }, Prop.Book, [['fx', 1.2, 3400, 0, 'pulse']]),
  'sit:laundry': sitWith({ fx: 2, fy: 2, hy: 0.5 }, Prop.Phone, [['fy', 0.25, 700], ['glow', 0.2, 900]], 0.7),
  /** On the ground with the scout drone's controls in both hands, head down over the screen. */
  'sit:scout': sitWith({ drop: 5.2, fx: 2.6, fy: 2.2, bx: 3.4, by: 2.4, hy: 0.45 }, Prop.Phone, [['fx', 0.3, 700], ['bx', 0.3, 900], ['glow', 0.2, 900]], 0.8),
  // ---- acting the part (street test, street.ts): one clip each, played by you and by the city people alike ----
  'act:cup': sitWith({ fx: 2.6, fy: 2.4 }, Prop.Cup, [['fy', -6, 4200, 0, 'pulse'], ['fx', -2.2, 4200, 0, 'pulse'], ['hy', -0.2, 4200, 0, 'pulse']]),
  'act:sit': sitWith({}, Prop.None, [['hx', 0.4, 4700]]),
  /** On the phone: at the ear, the other hand talking along, weight from foot to foot. */
  'act:phone': {
    mode: 'idle', ms: 620, prop: Prop.Handset,
    keys: [{ u: 0 }, { u: 0.4, e: 'out', fx: 1.8, fy: 3.4, hy: 0.35, propK: 1 }, { u: 1, e: 'io', fx: -1.4, fy: -3.2, hx: -0.15, hy: -0.05, bx: 1.8, by: 3.4 }],
    osc: [['hipX', 0.45, 2600], ['hx', 0.3, 1900], ['bx', 0.8, 1500], ['by', 0.6, 1900, 1]],
  },
  /** Sweeping: both hands on the broom, long strokes from the hips. */
  'act:sweep': {
    mode: 'idle', ms: 480, prop: Prop.Broom,
    keys: [{ u: 0 }, { u: 1, e: 'out', lean: 0.24, hy: 0.35, drop: 0.6, fx: 3.4, fy: 4, bx: 3, by: 1.8, propK: 1 }],
    osc: [['fx', 1.3, SWEEP_MS], ['bx', 0.9, SWEEP_MS], ['hipX', 0.5, SWEEP_MS], ['lean', 0.05, SWEEP_MS]],
  },
  /** Taking photos: the camera up at the eye, looking about for the next shot. */
  'act:photo': {
    mode: 'idle', ms: 520, prop: Prop.Camera,
    keys: [{ u: 0 }, { u: 0.4, e: 'out', fx: 2.4, fy: 2, bx: 2.6, by: 2.2, propK: 1 }, { u: 1, e: 'io', lean: -0.05, fx: 2.5, fy: -3, bx: 2.7, by: -2.6 }],
    osc: [['fy', 3.6, 5200, 0, 'pulse'], ['by', 3.6, 5200, 0, 'pulse'], ['hx', 0.5, 5200], ['hipX', 0.4, 3700]],
  },
  /** Guests (guests.ts), and you among them: on the beat from the knees, both arms up in turns; sitting in a lecture. */
  'act:dance': DANCE, 'crowd:cafeIn': DANCE, 'act:listen': sitWith({ hy: -0.1 }, Prop.None, [['hx', 0.25, 5200]]),
  'act:read': sitWith({ fx: 2.2, fy: 1.8, bx: 4.4, by: 2, hy: 0.45 }, Prop.Book, [['fx', 1.2, 3400, 0, 'pulse']]), 'act:browse': BROWSE,
  stand: {
    mode: 'real', ms: 440, sat: 0,
    keys: [{ ...SIT, u: 0 }, { u: 0.42, e: 'in', drop: 2.4, lean: 0.45, hipX: -0.4, ff: 1, fx: 3, fy: 4, bx: 2.4, by: 4.4 }, { u: 1, e: 'back', ...REST, drop: 0, lean: 0, hipX: 0, ff: 0 }],
  },
  /** On the grass: kneel, then lie back with your hands behind your head. */
  relax: {
    mode: 'idle', ms: 760, exit: 'getUp', sat: 0.4,
    keys: [{ u: 0 }, { u: 0.4, e: 'in', drop: 3.4, lean: 0.2, fx: 2.4, fy: 6, bx: 2, by: 6 }, { u: 1, e: 'out', lie: 0.8, drop: 0, lean: 0, ff: 1, fx: -2.6, fy: -5.6, bx: -2.2, by: -5.4 }],
    osc: [['hy', 0.1, 2800], ['ff', 0.5, 3600]],
  },
  getUp: {
    mode: 'real', ms: 850, sat: 0.5,
    keys: [{ u: 0, lie: 0.8, ff: 1, fx: -2.6, fy: -5.6, bx: -2.2, by: -5.4 }, { u: 0.5, e: 'io', lie: 0, ff: 0, drop: 3.4, lean: 0.5, fx: 3, fy: 6, bx: 2, by: 6 }, { u: 1, e: 'back', ...REST, drop: 0, lean: 0 }],
  },
  /** Browsing: lean in, reach for a shelf, turn things over, eyes moving along. */
  browse: BROWSE,
  /** In the park (bagSwap.ts), behind an open newspaper on your feet, a page every so often. */
  'act:news': {
    mode: 'idle', ms: 520, prop: Prop.Paper,
    keys: [{ u: 0 }, { u: 1, e: 'out', fx: 2.4, fy: 1.6, bx: 4.6, by: 1.8, hy: 0.4, propK: 1 }],
    osc: [['fx', 1.6, 3600, 0, 'pulse'], ['hy', 0.12, 2900], ['hipX', 0.3, 4100]],
  },
  /** Pigeons: crouch, a flick of crumbs every second or so. */
  'act:pigeons': {
    mode: 'idle', ms: 520, prop: Prop.Crumbs,
    keys: [{ u: 0 }, { u: 1, e: 'out', drop: 2.8, lean: 0.35, hy: 0.3, fx: 1.6, fy: 3.4, bx: 1.8, by: 3.6, propK: 1 }],
    osc: [['fx', 2.6, 1300, 0, 'pulse'], ['fy', -1.6, 1300, 0, 'pulse'], ['hx', 0.3, 3300]],
  },
  /** Waiting on a wash: arms crossed, weight shifting, glancing around. */
  wash: {
    mode: 'idle', ms: 460,
    keys: [{ u: 0 }, { u: 1, e: 'out', lean: -0.03, fx: 2.4, fy: 1.8, bx: 4.4, by: 1.6 }],
    osc: [['hipX', 0.45, 2400], ['hx', 0.3, 3100], ['hy', 0.1, 2600]],
  },
  /** Sleep: kneel, curl up on your side, breathe; waking up ends with a stretch. */
  sleep: {
    mode: 'idle', ms: 760, exit: 'wake', sat: 0.45,
    keys: [{ u: 0 }, { u: 0.45, e: 'in', drop: 3.6, lean: 0.3, fx: 2.6, fy: 6, bx: 2, by: 6 }, LYING],
    osc: [['sq', 0.04, 3000], ['hy', 0.1, 3000]],
  },
  wake: {
    mode: 'real', ms: 900, sat: 0.35,
    keys: [{ ...LYING, u: 0 }, { u: 0.35, e: 'io', lie: 0, ff: 0, drop: 3.4, lean: 0.4, fx: 3, fy: 6, bx: 2, by: 6 },
      { u: 0.72, e: 'out', drop: 0, lean: -0.12, hy: -0.3, fx: -0.6, fy: -6, bx: 0.6, by: -6, sq: -0.06 }, { u: 1, e: 'io', ...REST, lean: 0, hy: 0, sq: 0 }],
  },
  /** On a bench (seat.ts): sit down, lie back along it with your legs over the armrest; you sit up again before you stand. */
  'sleep:bench': {
    mode: 'idle', ms: 1250, exit: 'wake:bench', sat: 0.45,
    keys: [{ u: 0 }, { ...SIT_DOWN, u: 0.2 }, { ...SIT, u: 0.45 }, { u: 1, e: 'io', ...BENCHED }],
    osc: [['sq', 0.02, 3000], ['hy', 0.1, 3000]],
  },
  'wake:bench': {
    mode: 'real', ms: 1150, sat: 0.45,
    keys: [{ ...SIT, ...BENCHED, u: 0 }, { ...SIT, u: 0.45, e: 'io', lie: 0, hy: 0 }, { u: 0.55 }, { u: 0.78, e: 'in', drop: 2.4, lean: 0.4, hipX: -0.4, ff: 1, fx: 3, fy: 4, bx: 2.4, by: 4.4 }, { u: 1, e: 'back', ...REST, drop: 0, lean: 0, hipX: 0, ff: 0 }],
  },
  /** Dozing off indoors: still on the seat, arms in your lap, chin on your chest. */
  nap: sitWith({ lean: 0.12, hx: 0.5, hy: 0.7, fx: 2.8, fy: 4.8, bx: 2.8, by: 4.8 }, Prop.None, []),
  /** Caught (endfilm.ts): both hands up beside the head, open, and they stay there; a breath, a small tremble. */
  surrender: {
    mode: 'idle', ms: 460, exit: 'handsDown',
    keys: [{ u: 0 }, { u: 0.35, e: 'out', drop: 0.5, lean: 0.06, fx: 2, fy: 1.6, bx: 2, by: 1.6 }, { u: 1, e: 'back', drop: 0, lean: -0.05, hy: 0.15, fx: 1.4, fy: -4.2, bx: 1.4, by: -4.2 }],
    osc: [['fy', 0.12, 330], ['by', 0.12, 370, 1], ['hy', 0.12, 1500]],
  },
  handsDown: { mode: 'real', ms: 520, keys: [{ u: 0, lean: -0.05, hy: 0.15, fx: 1.4, fy: -4.2, bx: 1.4, by: -4.2 }, { u: 1, e: 'io', ...REST, lean: 0, hy: 0 }] },
  /** In the road before a car: feet apart, both arms straight out. Stop. */
  halt: {
    mode: 'idle', ms: 340,
    keys: [{ u: 0 }, { u: 0.4, e: 'out', drop: 0.7, lean: 0.12, ff: 0.6, fx: 2.4, fy: 1.4, bx: 2.4, by: 1.4 }, { u: 1, e: 'back', drop: 0.35, lean: -0.1, ff: 0.9, hy: -0.1, fx: 5.6, fy: -0.5, bx: 5.4, by: -0.7 }],
    osc: [['fy', 0.15, 420], ['by', 0.15, 470, 1]],
  },
  /** A car door: take the handle, lean back, throw it open. */
  pull: {
    mode: 'real', ms: 620,
    keys: [{ u: 0 }, { u: 0.35, e: 'out', lean: 0.24, fx: 5, fy: 1.2, bx: 1.4, by: 4 }, { u: 0.45 }, { u: 0.75, e: 'back', lean: -0.26, ff: 0.8, fx: 1.2, fy: 1.8, bx: -1, by: 4.6 }, { u: 1, e: 'io', ...REST, lean: 0, ff: 0 }],
  },
  /** At a van's back doors: a glance round, reach for the handle, ease them open. */
  'go:van': {
    mode: 'sim', ms: 700,
    keys: [{ u: 0 }, { u: 0.3, e: 'out', drop: 1.2, lean: 0.1, hx: -0.4 }, { u: 0.55, e: 'io', hx: 0.4 }, { u: 1, e: 'io', drop: 1.6, lean: 0.16, hx: 0, fx: 4.6, fy: 1.6, bx: 0.8, by: 4.8 }],
  },
  /** Into the back of a van, unseen (stowaway.ts has the times): the doors, then on hands and knees over the edge. */
  'stow:in': {
    mode: 'sim', ms: 2200,
    keys: [{ u: 0, drop: 1.6, lean: 0.16, fx: 4.6, fy: 1.6, bx: 0.8, by: 4.8 }, { u: 0.2, e: 'io', drop: 2, lean: 0.2, fx: 5, fy: 1.4, bx: 4.4, by: 1.8 }, { u: 0.33, e: 'back', lean: 0.04, drop: 1.4, fx: 2.4, fy: 1.6, bx: 2, by: 2 },
      { u: 0.44, e: 'io', lean: 1.2, drop: 6, fx: 5.4, fy: 3, bx: 5, by: 3.4 }, { u: 0.62, e: 'io', lean: 1.5, drop: 9, ff: -3.2, hy: -0.6, fx: 3.6, fy: 5, bx: 4.4, by: 4.6 }, { u: 0.66 }, { u: 1, e: 'io', lean: 0.4, drop: 3, ff: 0, hy: 0 }],
    osc: [['fx', 1.4, 420], ['bx', 1.4, 420, Math.PI], ['ff', 0.8, 420]], oscIn: [0.4, 0.64],
  },
  /** Out again: the head through the gap, a look, out on hands and knees, down into a crouch, and the doors pushed to. */
  'stow:out': {
    mode: 'sim', ms: 3500,
    keys: [{ u: 0, lean: 0.4, drop: 3 }, { u: 0.4, e: 'io', lean: 1.5, drop: 9, ff: -3.2, hy: -0.6, fx: 3.6, fy: 5, bx: 4.4, by: 4.6 }, { u: 0.5 }, { u: 0.55, e: 'out', hx: 0.5, hy: -1 }, { u: 0.6, e: 'io', hx: -0.3 }, { u: 0.67, e: 'io', hx: 0.2, hy: -0.6 },
      { u: 0.78, e: 'io', lean: 1.4, drop: 8.5, ff: -1, fx: 5, fy: 4.6, bx: 4.4, by: 5 }, { u: 0.86, e: 'in', lean: 0.55, drop: 4, ff: 1, hx: 0, hy: 0, fx: 3, fy: 4.4, bx: 1.6, by: 4.8 },
      { u: 0.92, e: 'io', lean: 0.24, drop: 2, ff: 0.3, fx: 5, fy: 1.4, bx: 4.8, by: 1.6 }, { u: 1, e: 'io', ...REST, lean: 0, drop: 0, ff: 0 }],
    osc: [['fx', 1.2, 420], ['bx', 1.2, 420, Math.PI]], oscIn: [0.66, 0.84],
  },
  /** The same with hunters behind you: doors torn open, a dive between the parcels; and out with a jump. */
  'stow:dive': {
    mode: 'sim', ms: 900,
    keys: [{ u: 0, fx: 4.6, fy: 1.4, bx: 4.4, by: 1.6, lean: 0.2 }, { u: 0.16, e: 'out', lean: 0.1, fx: 1, fy: 2, bx: 0.6, by: 2.4, drop: 1.6 }, { u: 0.45, e: 'out', lean: 1.35, drop: 5, ff: -3.4, fx: 5.8, fy: -1, bx: 5.6, by: -0.6 }, { u: 0.75, e: 'io', lean: 1.45, drop: 9, fx: 4.4, fy: 4 }, { u: 1, e: 'io', lean: 0.8, drop: 4 }],
  },
  'stow:leap': {
    mode: 'sim', ms: 900,
    keys: [{ u: 0, lean: 1.1, drop: 5, fx: 4, fy: 3, bx: 4, by: 3 }, { u: 0.4, e: 'out', lean: 0.5, drop: 2, ff: 1.6, lift: 1.6, fx: 3.4, fy: -1, bx: -1.6, by: 1 }, { u: 0.7, e: 'in', lean: 0.45, drop: 4, ff: 0.6, lift: 0, fx: 3, fy: 4, bx: 1.4, by: 4.4 }, { u: 1, e: 'io', ...REST, lean: 0, drop: 0, ff: 0 }],
  },
  /** Spotted: a start, arms up, then into the run (the legs keep running). */
  flinch: {
    mode: 'real', ms: 380, upper: true,
    keys: [{ u: 0 }, { u: 0.25, e: 'out', lean: -0.28, hx: -0.4, hy: -0.3, fx: 2.4, fy: -1, bx: 1.8, by: -0.6, sq: -0.06 }, { u: 1, e: 'io', lean: 0.1, hx: 0, hy: 0, sq: 0, fx: 0.4, fy: 5, bx: -0.4, by: 5 }],
  },
};
export const CLIPS: Record<string, Clip> = Object.fromEntries(Object.entries(DEFS).map(([k, d]) => [k, compile(k, d)]));

/** Which clip a sim verb plays (several verbs share one). `spot` picks a variant (a cup at the café). */
const ALIAS: Record<string, string> = {
  share: 'askFood', explain: 'ask', code: 'ask', bag: 'swap', take: 'swap', unpeg: 'swap', couch: 'ask', lift: 'ask', order: 'askCup', leftovers: 'askFood',
  tap: 'drink', sink: 'drink', dryer: 'search', bed: 'sleep:bench',
  jack: 'tip', pick: 'search', trade: 'ask',
  descend: 'climb',
  // The pieces of a room (decision 223).
  snack: 'pickup', bread: 'pickup', trays: 'pickup', shoplift: 'swap', jacket: 'search', records: 'search', tapes: 'search', picklock: 'search', ticket: 'read', play: 'tip', watch: 'sit:cafeIn', crowd: 'sit:library', restroom: 'drink',
  // Traffic: the phone out to hack a parked car (the fake-tip clip).
  alarm: 'tip',
  // The parts of the street test are variants (`act:cup`); without one, just wait.
  act: 'wait',
};
/** Spot variants (`sit:cafe`), looked up without building a string each frame. */
const VARIANT: Record<string, Record<string, string>> = {};
for (const k of Object.keys(CLIPS)) { const i = k.indexOf(':'); if (i > 0) (VARIANT[k.slice(0, i)] ??= {})[k.slice(i + 1)] = k; }
export function clipFor(verb: string, spot?: string): string | null {
  const v = spot ? VARIANT[verb]?.[spot] : undefined;
  if (v) return v;
  const k = ALIAS[verb] ?? verb;
  return CLIPS[k] ? k : null;
}

// ---------- playing ----------
/** Crossfade between clips (and in from the walk), in ms. */
export const XF = 160;
/** From one thing you do sitting or lying to the next: hands and head take their time, the seat stays under you. */
const STAY_XF = 340;
export type PoseState = {
  /** The clip playing (null: none), and what the sim asked for last. */
  clip: Clip | null; want: string | null;
  t0: number; last: number; u: number;
  /** Playing a clip's exit, or finishing a short action after the sim moved on. */
  exiting: boolean; tail: boolean;
  xf0: number; xf: number; from: Float32Array; out: Float32Array;
};
const tmp = new Float32Array(N);
const NONE = new Float32Array(N);
for (const [k, v] of Object.entries(REST)) NONE[CH[k as ChName]] = v!;
NONE[WU] = 0; NONE[WL] = 0;

export function poseState(): PoseState {
  return { clip: null, want: null, t0: 0, last: 0, u: 0, exiting: false, tail: false, xf0: -1e9, xf: XF, from: NONE.slice(), out: NONE.slice() };
}
function start(ps: PoseState, name: string | null, now: number, exiting: boolean) {
  ps.from.set(ps.out);
  ps.xf0 = now; ps.xf = XF; ps.t0 = now; ps.last = now; ps.u = 0; ps.tail = false; ps.exiting = exiting;
  ps.clip = name ? CLIPS[name] ?? null : null;
}
/** Sample a clip at `u` (and clip time `t` ms for the loops) into `out`. */
export function sample(c: Clip, u: number, t: number, out: Float32Array) {
  const K = c.keys;
  let i = 0;
  while (i < c.nk - 1 && K[(i + 1) * STRIDE] <= u) i++;
  if (i >= c.nk - 1) out.set(K.subarray(i * STRIDE + 1, i * STRIDE + 1 + BLEND));
  else {
    const u0 = K[i * STRIDE], u1 = K[(i + 1) * STRIDE];
    const e = ease(c.eases[i + 1], (u - u0) / Math.max(1e-6, u1 - u0));
    const a = i * STRIDE + 1, b = (i + 1) * STRIDE + 1;
    for (let ch = 0; ch < BLEND; ch++) out[ch] = K[a + ch] + (K[b + ch] - K[a + ch]) * e;
  }
  // The loops fade in and out at the edges of their window so a held pose comes alive without a pop.
  const w = c.mode === 2 ? ease(0, u) : Math.min(ease(0, (u - c.oscA) / 0.08), ease(0, (c.oscB - u) / 0.08));
  if (w > 0) for (let j = 0; j < c.no; j++) {
    const o = j * 5, ph = (t / c.osc[o + 2]) * Math.PI * 2 + c.osc[o + 3];
    const v = c.osc[o + 4] ? Math.pow(Math.max(0, Math.sin(ph)), 3) : Math.sin(ph);
    out[c.osc[o]] += c.osc[o + 1] * v * w;
  }
  out[PROP] = c.prop;
  out[FXID] = c.fx;
  if (c.fx) out[FXK] = u >= c.fxA && u <= c.fxB ? (u - c.fxA) / Math.max(1e-6, c.fxB - c.fxA) : 0;
  out[TM] = t;
}
/**
 * Advance one person's pose and return the channels, or null when nothing is posed (draw the plain walk).
 * `want`: the clip the sim state asks for (null: none). `simU`: that action's progress 0..1, or -1 for idle states.
 * `moving`: the person is walking, so the legs go back to the walk cycle (except in a locked clip).
 */
/** Sitting or lying already, and what comes next is done sitting or lying too: go on from there, without getting up in between
 *  (owner, Dec 2026). False: it isn't, or you are nearly up. */
function stayDown(ps: PoseState, want: string | null, now: number): boolean {
  const c = ps.clip, to = want ? CLIPS[want] : null;
  if (!c || !to || c.sat < 0 || to.sat < 0) return false;
  const lying = ps.out[LIE] > 0.1;
  // Lying: sit up first (the way up ends there, below).
  if (lying && to.sat === 1) { if (!ps.exiting) start(ps, c.exit, now, true); return true; }
  if (ps.exiting && !lying && ps.out[DROP] < SIT_DROP * 0.45) return false;
  start(ps, want, now, false); ps.xf = STAY_XF; ps.t0 = now - to.ms * (lying ? 1 : to.sat);
  return true;
}
export function drive(ps: PoseState, want: string | null, simU: number, now: number, moving: boolean): Float32Array | null {
  const c = ps.clip;
  if (want !== ps.want) {
    ps.want = want;
    if (!c) { if (want) start(ps, want, now, false); }
    else if (c.lock || (ps.exiting && !want)) { /* let it finish */ }
    else if (stayDown(ps, want, now)) { /* still down */ }
    else if (c.exit && !ps.exiting) start(ps, c.exit, now, true);
    else if (c.mode === 0 && !want && !moving && ps.u < 1) { ps.tail = true; }
    else start(ps, want, now, false);
  }
  // Sat up from lying: that is all the way up this needs.
  const up = ps.clip;
  if (up && ps.exiting && ps.u >= up.sat && ps.want && ps.want !== up.name) stayDown(ps, ps.want, now);
  const cl = ps.clip;
  if (cl) {
    const t = now - ps.t0;
    let u: number;
    if (cl.mode === 0 && !ps.tail && !ps.exiting) u = Math.min(simU < 0 ? 1 : simU, t / cl.ms);
    else if (cl.mode === 0) u = ps.u + (now - ps.last) / cl.ms;
    else u = t / cl.ms;
    if (cl.mode !== 2) u = Math.min(1, Math.max(ps.u, u));
    if (ps.tail && moving) u = 1;
    ps.u = u; ps.last = now;
    if (cl.mode !== 2 && u >= 1 && (cl.mode === 1 || ps.tail || ps.exiting)) {
      // Done: play its exit, or whatever the sim wants now.
      if (cl.exit && !ps.exiting) start(ps, cl.exit, now, true);
      else start(ps, ps.want && ps.want !== cl.name ? ps.want : null, now, false);
    }
  }
  const cur = ps.clip;
  if (cur) {
    sample(cur, cur.mode === 2 ? Math.min(1, (now - ps.t0) / cur.ms) : ps.u, now - ps.t0, tmp);
    if (moving && !cur.lock) tmp[WL] = 0;
  } else tmp.set(NONE);
  const k = ease(0, (now - ps.xf0) / ps.xf), o = ps.out, f = ps.from;
  for (let ch = 0; ch < BLEND; ch++) o[ch] = f[ch] + (tmp[ch] - f[ch]) * k;
  // A prop fading out keeps its shape till it's gone.
  if (tmp[PROPK] > 0 || k >= 1) o[PROP] = tmp[PROP]; else o[PROP] = f[PROP];
  o[FXID] = tmp[FXID] || (k < 1 ? f[FXID] : 0); o[TM] = tmp[TM];
  if (!cur && k >= 1) return null;
  return o;
}
/** The clip playing now (for the renderer's vault arc and the bin's sink-in), and its progress. */
export const playing = (ps: PoseState) => ps.clip?.name ?? null;
/** Play a one-off reaction (a flinch) over whatever is going on; the state returns to what the sim wants afterwards. */
export function trigger(ps: PoseState, name: string, now: number) {
  if (ps.clip?.lock || !CLIPS[name]) return;
  start(ps, name, now, true);
}
