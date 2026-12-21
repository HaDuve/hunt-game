// The pointer side of the control mode (controlMode.ts) in a browser: mouse moves and clicks, and fingers, reach the
// resolver from one set of window listeners. While a keyboard, controller or the thumb sticks drive the game the cursor is
// hidden and hover never reaches the buttons (no hover highlight, tick or tooltip from a mouse that only got bumped), until
// the mouse moves on purpose and takes the mode back. The apps have no mouse: a finger reaches the resolver from the root
// view's onTouchStart (GameScreen).
import { Platform } from 'react-native';
import { showsCursor, type ControlMode, type InputNote } from '../game/controlMode';

const WEB = Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function';

/** The device has a mouse or trackpad as its main pointer (for a fresh install's mode). */
export const finePointerNow = () => WEB && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

const STYLE_ID = 'stc-no-cursor';
const ATTR = 'data-no-cursor';
/** Hides the cursor everywhere (the `!important` beats the buttons' own `cursor: pointer`). */
export function setCursorHidden(hide: boolean) {
  if (!WEB || typeof document === 'undefined') return;
  if (!document.getElementById(STYLE_ID)) {
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `html[${ATTR}], html[${ATTR}] * { cursor: none !important; }`;
    document.head.appendChild(st);
  }
  if (hide) document.documentElement.setAttribute(ATTR, ''); else document.documentElement.removeAttribute(ATTR);
}

/** Hover events stopped while the mouse doesn't own the mode. `out`/`leave` still pass, so a hover in place ends cleanly. */
const HOVER = ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'mousemove'] as const;

/** Listens for mouse and touch input on the window; returns the unsubscribe. */
export function watchPointer(note: (n: InputNote) => void, mode: () => ControlMode): () => void {
  if (!WEB) return () => {};
  const isMouse = (e: PointerEvent) => e.pointerType === 'mouse' || e.pointerType === 'pen';
  const down = (e: PointerEvent) => note(e.pointerType === 'touch' ? { kind: 'touch' } : { kind: 'mouse-down' });
  const move = (e: PointerEvent) => {
    if (!isMouse(e)) return;
    note({ kind: 'mouse-move', dist: Math.hypot(e.movementX || 0, e.movementY || 0) });
    if (!showsCursor(mode())) e.stopPropagation();
  };
  const block = (e: Event) => {
    if (showsCursor(mode())) return;
    // A finger's hover (pointerType touch) is part of its tap: let it through.
    if ((e as PointerEvent).pointerType === 'touch') return;
    e.stopPropagation();
  };
  window.addEventListener('pointerdown', down, true);
  window.addEventListener('pointermove', move, true);
  for (const t of HOVER) window.addEventListener(t, block, true);
  return () => {
    window.removeEventListener('pointerdown', down, true);
    window.removeEventListener('pointermove', move, true);
    for (const t of HOVER) window.removeEventListener(t, block, true);
  };
}
