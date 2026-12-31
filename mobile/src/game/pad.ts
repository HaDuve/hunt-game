// Controller and keyboard input (decision 116). Browsers expose controllers through the Gamepad API (Xbox, PlayStation,
// Switch Pro and most Bluetooth pads use the "standard" button layout); the keyboard maps onto the same buttons.
// The native apps have no Gamepad API: there this reads nothing until a native controller module ships with a store build.
import type { PadBtn, PadFrame } from './game';

/** Standard Gamepad API layout: button index to our names. */
const STANDARD: [number, PadBtn][] = [[0, 'a'], [1, 'b'], [2, 'x'], [3, 'y'], [4, 'lb'], [5, 'rb'], [8, 'select'], [9, 'start'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']];
const KEYS: Record<string, PadBtn> = {
  KeyE: 'a', Enter: 'a', Escape: 'b', Backspace: 'b', KeyQ: 'b', KeyJ: 'x', KeyF: 'y', KeyM: 'map', KeyL: 'log', Digit1: 'one', Digit2: 'two', Digit3: 'three', KeyP: 'start', Space: 'start', Tab: 'select', Comma: 'lb', Period: 'rb', ShiftLeft: 'run', ShiftRight: 'run',
};
const MOVE: Record<string, [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

const held = new Set<string>();
/** Keys pressed since the last read: a tap shorter than one frame still counts. */
const tapped = new Set<string>();
/** Any key (not only the mapped ones) went down since the last read: the keyboard takes over the control mode. */
let keyHit = false;
const MODIFIERS = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'CapsLock']);
let listening = false;
function listen() {
  if (listening || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  listening = true;
  const typing = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
  // The system can swallow the moment Shift comes up (a Mac's ⌘⇧4 for a screenshot): the next key or mouse event that says it
  // isn't down lets go of it, or the hero would sprint on until Shift is pressed again.
  const shiftUp = (e: { shiftKey: boolean }) => { if (e.shiftKey === false) { held.delete('ShiftLeft'); held.delete('ShiftRight'); } };
  for (const type of ['keydown', 'keyup', 'pointermove', 'pointerdown'] as const) window.addEventListener(type, shiftUp, true);
  window.addEventListener('keydown', (e) => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!e.repeat && !MODIFIERS.has(e.code)) keyHit = true;
    if (KEYS[e.code] || MOVE[e.code]) { held.add(e.code); tapped.add(e.code); if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); }
  });
  // A browser's Space also presses the button last clicked: after a click on ❚❚ it would pause and at once go on again. So
  // that button lets go first, and the key starts over with nothing focused.
  window.addEventListener('keydown', (e) => {
    const el = e.target as HTMLElement | null;
    if (e.code !== 'Space' || typing(e) || !el?.blur || el === document.body) return;
    e.preventDefault(); e.stopImmediatePropagation();
    el.blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', e));
  }, true);
  window.addEventListener('keyup', (e) => { held.delete(e.code); });
  window.addEventListener('blur', () => held.clear());
}

/** Squared-off radial dead zone, so a resting stick never drifts the hero. */
function deadzone(x: number, y: number, d = 0.18) {
  const m = Math.hypot(x, y);
  if (m < d) return { x: 0, y: 0 };
  const k = Math.min(1, (m - d) / (1 - d)) / m;
  return { x: x * k, y: y * k };
}

/** Reads every connected controller plus the keyboard into one frame. Null on platforms with neither. */
export function readPad(): PadFrame | null {
  listen();
  const down = new Set<PadBtn>();
  let x = 0, y = 0, scroll = 0, name: string | null = null, fromPad = false;
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { getGamepads?: () => (Gamepad | null)[] }) : null;
  const pads = nav?.getGamepads ? Array.from(nav.getGamepads() ?? []) : [];
  for (const p of pads) {
    if (!p || !p.connected) continue;
    name ??= prettyName(p.id);
    for (const [i, b] of STANDARD) if (p.buttons[i]?.pressed) { down.add(b); fromPad = true; }
    // The right trigger, held, sprints; the left one is free. Pressing the left stick in does nothing: it clicks by accident
    // when pushed hard to its edge (decision 204).
    if ((p.buttons[7]?.value ?? 0) > 0.5) { down.add('run'); fromPad = true; }
    const s = deadzone(p.axes[0] ?? 0, p.axes[1] ?? 0);
    if (Math.hypot(s.x, s.y) > 0.5) fromPad = true;
    if (Math.hypot(s.x, s.y) > Math.hypot(x, y)) { x = s.x; y = s.y; }
    // The right stick, up and down: scrolls menus, zooms on the street.
    const c = deadzone(p.axes[2] ?? 0, p.axes[3] ?? 0);
    if (Math.abs(c.y) > 0.5) fromPad = true;
    if (Math.abs(c.y) > Math.abs(scroll)) scroll = c.y;
  }
  const keys = new Set([...held, ...tapped]);
  const fromKeys = keys.size > 0 || keyHit, hitKey = keyHit;
  tapped.clear(); keyHit = false;
  for (const k of keys) {
    if (KEYS[k]) down.add(KEYS[k]);
    if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; }
  }
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  if (!listening && !pads.length) return null;
  // Which device drove this frame, for the control mode: the controller wins a frame both touched.
  return { x, y, down, name, scroll, from: fromPad ? 'pad' : fromKeys ? 'keys' : null, keyHit: hitKey };
}

/** "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)" → "Xbox Wireless Controller". */
export function prettyName(id: string) {
  const n = id.replace(/\(.*?\)/g, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').replace(/\s+/g, ' ').trim();
  return n || 'Controller';
}

/** A short rumble on every controller that can (Chrome and Edge: `vibrationActuator`); silent elsewhere. */
export function rumble(ms: number, strength = 0.5) {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { getGamepads?: () => (Gamepad | null)[] }) : null;
  for (const p of nav?.getGamepads ? Array.from(nav.getGamepads() ?? []) : []) {
    const a = (p as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | null)?.vibrationActuator;
    try { void a?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: Math.min(1, strength * 1.2) })?.catch?.(() => {}); } catch { /* no rumble */ }
  }
}

/** The face-button family of a controller, from its name: the glyphs on screen follow it. */
export type PadFamily = 'xbox' | 'ps' | 'nintendo' | 'keys';
export function padFamily(name: string | null): PadFamily {
  if (!name) return 'keys';
  if (/playstation|dualsense|dualshock|054c|sony/i.test(name)) return 'ps';
  if (/nintendo|switch|joy-?con|057e/i.test(name)) return 'nintendo';
  return 'xbox';
}
