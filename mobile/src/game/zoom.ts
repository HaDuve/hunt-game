// Zooming by hand (decision 346): three levels, stepped by the mouse wheel, a trackpad, two fingers or the right stick. These
// readers turn raw movement into whole steps (+1 closer, -1 further away, 0 nothing yet); the Game holds the level.

/** The three levels: 50% further away, normal, 50% closer. */
export type ZoomLevel = -1 | 0 | 1;
export const HAND_ZOOM: Record<ZoomLevel, number> = { [-1]: 0.5, 0: 1, 1: 1.5 };
/** How long the camera takes from one level to the next. */
export const HAND_ZOOM_MS = 550;
/** Eases in and out of every step (owner, Dec 2026). A new step halfway through goes on from the speed it has, so two quick
 *  notches are one smooth move without a stop between them. */
export class Glide {
  private from: number; private goal: number; private v0 = 0; private k = 1;
  constructor(private x: number) { this.from = this.goal = x; }
  /** `dt` ms further on the way to `goal`. */
  to(goal: number, dt: number): number {
    if (goal !== this.goal) { this.v0 = this.speed(); this.from = this.x; this.goal = goal; this.k = 0; }
    this.k = Math.min(1, this.k + dt / HAND_ZOOM_MS);
    const k = this.k, s = k * k * (3 - 2 * k);
    return this.x = k >= 1 ? goal : this.from + (goal - this.from) * s + this.v0 * k * (1 - k) * (1 - k);
  }
  /** Per whole step's time. */
  private speed() { const k = this.k; return k >= 1 ? 0 : (this.goal - this.from) * 6 * k * (1 - k) + this.v0 * (1 - k) * (1 - 3 * k); }
}
export const isZoomLevel = (v: unknown): v is ZoomLevel => v === -1 || v === 0 || v === 1;

/** Fingers this much further apart (or closer together) than at the last step make the next one. */
export const PINCH_STEP = 1.25;
type Finger = { id: number | string; x: number; y: number };
export class PinchReader {
  private from = 0;
  private pair = '';
  /** The fingers on the city right now. Only two make a pinch; other fingers than last time start a new one. */
  move(f: readonly Finger[]): number {
    if (f.length !== 2) { this.end(); return 0; }
    const d = Math.max(1, Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y)), pair = `${f[0].id}|${f[1].id}`;
    if (pair !== this.pair) { this.pair = pair; this.from = d; return 0; }
    const step = d >= this.from * PINCH_STEP ? 1 : d <= this.from / PINCH_STEP ? -1 : 0;
    if (step) this.from = d;
    return step;
  }
  end() { this.pair = ''; }
}

/** A wheel's scroll in px that makes a step, and the pause that ends one scroll: a trackpad glides on for a while after the
 *  fingers let go, and all of that is still the same step. */
export const WHEEL = { px: 40, restMs: 120 };
export class WheelReader {
  private sum = 0;
  private last = -1e9;
  private done = 0;
  /** `mode`: a browser's deltaMode (px, lines, pages). `pinch`: a trackpad pinch, which comes as small ctrl+wheel moves. */
  move(dy: number, now: number, mode = 0, pinch = false): number {
    if (now - this.last > WHEEL.restMs) { this.sum = 0; this.done = 0; }
    this.last = now;
    const px = dy * (mode === 1 ? 30 : mode === 2 ? 400 : 1) * (pinch ? 2 : 1), way = Math.sign(px);
    if (!way) return 0;
    if (way !== Math.sign(this.sum)) { this.sum = 0; if (way !== this.done) this.done = 0; }
    this.sum += px;
    if (this.done || Math.abs(this.sum) < WHEEL.px) return 0;
    this.done = way;
    return way < 0 ? 1 : -1;
  }
}
