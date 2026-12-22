// Control mode (owner, Dec 2026): one source of truth for how the player is playing right now. Four modes:
//   mouse      a mouse or trackpad, or a finger with "tap to move": no key prompts, no gold focus ring, hover works;
//   keyboard   keys drive the game: keycap prompts and the focus ring, no cursor and no hover effects;
//   controller a gamepad: its own glyphs (Xbox, PlayStation, Nintendo) and the focus ring, no cursor or hover;
//   twinstick  a finger with thumb sticks on screen: the sticks and their buttons are the prompts, no ring, no cursor.
// The last control used wins and the mode is saved with the settings, so the game opens in the mode you left it in.
// A mouse has to move on purpose to take over (hysteresis): jitter from a desk bump during controller or keyboard play,
// or the scroll a focus move causes under a resting cursor, never flips the mode. A click always takes over at once.
import type { Controls } from './game';

export type ControlMode = 'mouse' | 'keyboard' | 'controller' | 'twinstick';
export const CONTROL_MODES: readonly ControlMode[] = ['mouse', 'keyboard', 'controller', 'twinstick'];
/** The last pointer that touched the game: a click from a mouse, or a finger. */
export type PointerKind = 'mouse' | 'touch';

/** One input, reduced to what the mode cares about. `fresh`: a new press (not a key or stick still held from before). */
export type InputNote =
  | { kind: 'mouse-move'; dist: number }
  | { kind: 'mouse-down' }
  | { kind: 'touch' }
  | { kind: 'key'; fresh: boolean }
  | { kind: 'pad'; fresh: boolean };

/** The mouse must travel `dist` CSS px within `windowMs` to take over, and not within `settleMs` of the last key or pad input. */
export const MODE_HYSTERESIS = { dist: 36, windowMs: 300, settleMs: 450 };

/** What a finger means: thumb sticks if that layout is chosen, else tap to move (a pointer, like a mouse). */
export const touchMode = (layout: Controls): ControlMode => (layout === 'thumbs' ? 'twinstick' : 'mouse');
/** Keycaps or controller glyphs next to buttons. */
export const showsPrompts = (m: ControlMode) => m === 'keyboard' || m === 'controller';
/** The gold focus ring that a stick, d-pad or the arrow keys move between buttons. */
export const showsRing = showsPrompts;
/** The mouse cursor, hover highlights and hover tooltips. */
export const showsCursor = (m: ControlMode) => m === 'mouse';

/** What the player's hands are on, for the controls legend: the mode, with a mouse and a tapping finger told apart. */
export type ControlScheme = 'mouse' | 'tap' | 'thumbs' | 'keyboard' | 'controller';
/** Before any click or tap (`pointer` null) the device decides: a mouse or trackpad (`finePointer`), else a finger. */
export const schemeOf = (m: ControlMode, pointer: PointerKind | null, finePointer: boolean): ControlScheme =>
  m === 'twinstick' ? 'thumbs' : m !== 'mouse' ? m : (pointer ?? (finePointer ? 'mouse' : 'touch')) === 'touch' ? 'tap' : 'mouse';

export const isControlMode = (v: unknown): v is ControlMode => CONTROL_MODES.includes(v as ControlMode);
/** The mode a fresh install starts in, before any input: a finger's mode on touch screens, else the mouse. */
export const defaultMode = (layout: Controls, finePointer: boolean): ControlMode => (finePointer ? 'mouse' : touchMode(layout));

export class ControlModeResolver {
  mode: ControlMode;
  layout: Controls;
  pointer: PointerKind | null = null;
  /** Last key or pad input (held or new), for the mouse's settle time. */
  private busyAt = -Infinity;
  private moves: { t: number; d: number }[] = [];
  constructor(mode: ControlMode, layout: Controls) {
    this.mode = mode; this.layout = layout;
    if (mode === 'twinstick') this.pointer = 'touch';
  }
  /** Feeds one input; true if the mode changed. */
  note(n: InputNote, now: number): boolean {
    switch (n.kind) {
      case 'touch': this.pointer = 'touch'; return this.set(touchMode(this.layout));
      case 'mouse-down': this.pointer = 'mouse'; this.moves = []; return this.set('mouse');
      case 'key': case 'pad': {
        this.busyAt = now; this.moves = [];
        return n.fresh ? this.set(n.kind === 'key' ? 'keyboard' : 'controller') : false;
      }
      case 'mouse-move': {
        if (this.mode === 'mouse') { this.pointer = 'mouse'; return false; }
        if (!(n.dist > 0) || now - this.busyAt < MODE_HYSTERESIS.settleMs) { this.moves = []; return false; }
        this.moves.push({ t: now, d: n.dist });
        while (this.moves.length && now - this.moves[0].t > MODE_HYSTERESIS.windowMs) this.moves.shift();
        const sum = this.moves.reduce((a, m) => a + m.d, 0);
        if (sum < MODE_HYSTERESIS.dist) return false;
        this.moves = []; this.pointer = 'mouse';
        return this.set('mouse');
      }
    }
  }
  /** The touch layout changed in settings (tap to move or thumb sticks). Choosing thumb sticks is a choice to play with them
   *  now; going back to tap leaves twin stick for the pointer mode. True if the mode changed. */
  setLayout(l: Controls): boolean {
    this.layout = l;
    if (l === 'thumbs') { this.pointer = 'touch'; return this.set('twinstick'); }
    return this.mode === 'twinstick' ? this.set('mouse') : false;
  }
  private set(m: ControlMode) { if (m === this.mode) return false; this.mode = m; this.moves = []; return true; }
}
