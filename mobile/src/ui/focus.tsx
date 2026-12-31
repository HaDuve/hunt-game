// Controller focus (decision 118): every button a controller can reach shows a gold ring before Ⓐ presses it. The ring
// shows in keyboard and controller modes only (controlMode.ts): never for a mouse or a finger.
// Buttons register through `Press` (a Pressable) or `useFocusable`; overlays raise the layer, and only the top
// layer's buttons take focus. The stick or d-pad moves the ring to the nearest button in that direction.
import { createContext, useContext, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, PressableProps, PressableStateCallbackType, StyleProp, View, ViewStyle } from 'react-native';
import type { PadFamily } from '../game/pad';
import type { ControlMode } from '../game/controlMode';
import { feel, type PressFeel } from './feel';
import { HINT, hints, useHint, type HintBody } from './hint';
import { T, RAW, u } from './theme';

export type Dir = 'up' | 'down' | 'left' | 'right';
type Item = { id: string; level: number; seq: number; auto: boolean; node: () => unknown; press: () => void; onFocus?: () => void; tip?: () => HintBody | null | undefined; info?: boolean; locked?: boolean };
export type Rect = { x: number; y: number; w: number; h: number };

/** Layers: 1 cover screens and in-run cards, 2 overlays (jokers, map, log, overview), 3 settings. */
export const FocusLevel = createContext(1);

class FocusNav {
  items = new Map<string, Item>();
  cur: string | null = null;
  /** The ring shows only after a controller or keyboard was used. */
  visible = false;
  /** Which glyphs to draw: the controller's family, or keycaps for a keyboard. */
  device: PadFamily = 'keys';
  /** The control mode, mirrored from the game (GameScreen): hover answers only in mouse mode. */
  mode: ControlMode = 'mouse';
  /** Where the ringed button is on screen (for its glyph and its label underneath), measured after each move. */
  rect: Rect | null = null;
  private seq = 0;
  private subs = new Set<() => void>();
  /** The ringed button's tooltip: waiting for the ring to rest there (`tm`), or showing (`on`). */
  private tip: { id: string; on: boolean; tm: ReturnType<typeof setTimeout> | null } | null = null;
  /** What the right stick scrolls, looked up once per push, and the part of a pixel still owed. */
  private scrolling: { el: HTMLElement | null; at: number; cur: string | null; owed: number } | null = null;
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private emit() { for (const f of this.subs) f(); }
  add(it: Omit<Item, 'seq'>) { this.items.set(it.id, { ...it, seq: this.seq++ }); }
  /** The ringed button is gone (its card or menu closed): its Ⓐ goes with it, never left hanging over the street. */
  remove(id: string) { this.items.delete(id); if (this.cur === id) { this.cur = null; this.rect = null; this.dropTip(); this.emit(); } }
  update(id: string, patch: Partial<Item>) { const it = this.items.get(id); if (!it) return; Object.assign(it, patch); if (id === this.cur) this.emit(); }
  private top() {
    let lv = -1;
    for (const it of this.items.values()) lv = Math.max(lv, it.level);
    return [...this.items.values()].filter((it) => it.level === lv).sort((a, b) => a.seq - b.seq);
  }
  active() { return this.items.size > 0; }
  /** Puts the ring on a button of the top layer if it isn't on one: the one marked autoFocus, else the first. */
  ensure() {
    const top = this.top();
    if (!top.length) return null;
    let it = top.find((x) => x.id === this.cur);
    if (!it) { it = top.find((x) => x.auto) ?? top[0]; this.focus(it); }
    return it;
  }
  private focus(it: Item, reveal = true) {
    if (this.cur === it.id) return;
    const moved = this.cur !== null;
    this.cur = it.id;
    this.dropTip();
    it.onFocus?.();
    if (reveal) this.reveal(it);
    if (this.visible && moved) feel.focus();
    this.emit();
    void this.place();
  }
  /** Re-measures the ringed button; its tooltip, if it has one, shows once the ring has rested there for a beat. */
  async place() {
    const it = this.cur ? this.items.get(this.cur) : null;
    const rect = it && this.visible && !this.outOfView(it) ? await measure(it.node()) : null;
    // The ring moved on or went while we measured: this answer is about a button it is no longer on.
    if (it && (this.cur !== it.id || !this.visible)) return;
    const same = (a: Rect | null, b: Rect | null) => a === b || (!!a && !!b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5);
    if (!same(rect, this.rect)) { this.rect = rect; this.emit(); }
    const tip = it?.tip?.();
    if (!rect || !tip || !it) { this.dropTip(); return; }
    if (this.tip?.id !== it.id) { this.dropTip(); this.tip = { id: it.id, on: false, tm: setTimeout(() => this.showTip(), HINT.hoverMs) }; }
    else if (this.tip.on) hints.show(`ring:${it.id}`, tip, rect);
  }
  private dropTip() {
    if (this.tip?.tm) clearTimeout(this.tip.tm);
    this.tip = null;
    if (hints.cur?.id.startsWith('ring:')) hints.hide();
  }
  private showTip() {
    if (!this.cur) return;
    this.tip = { id: this.cur, on: true, tm: null };
    void this.place();
  }
  /** Whether Ⓐ does something on the ringed button: not where it only informs, nor while it is locked (owner, Dec 2026). */
  canPress() { const it = this.cur ? this.items.get(this.cur) : null; return !!it && !it.info && !it.locked; }
  setDevice(d: PadFamily) { if (d !== this.device) { this.device = d; this.emit(); } }
  show() { if (!this.visible) { this.visible = true; this.ensure(); this.emit(); void this.place(); } }
  /** Puts the ring on the layer's autoFocus button again (a panel of new buttons opened in place). */
  refocus() { this.cur = null; if (this.visible) this.ensure(); this.emit(); }
  /** Keeps the ring on the top layer (an overlay opened or closed). */
  sync() { if (this.visible) this.ensure(); }
  hide() { if (this.visible) { this.visible = false; this.rect = null; this.dropTip(); this.emit(); } }
  /** Moves the ring one button in `dir`. True if it moved, false at the layer's edge (nothing further that way). */
  async move(dir: Dir): Promise<boolean> {
    if (!this.visible) { this.show(); return true; }
    const best = await this.next(dir);
    if (best) this.focus(best);
    return !!best;
  }
  /** Whether a button lies beyond the ringed one in `dir`, without moving the ring. */
  async canMove(dir: Dir): Promise<boolean> { return !!(await this.next(dir)); }
  private async next(dir: Dir): Promise<Item | null> {
    const from = this.ensure();
    if (!from) return null;
    const top = this.top();
    const rects = await Promise.all(top.map((it) => measure(it.node())));
    const a = rects[top.indexOf(from)];
    if (!a) return null;
    const ax = a.x + a.w / 2, ay = a.y + a.h / 2;
    let best: Item | null = null, bestScore = Infinity;
    top.forEach((it, i) => {
      const b = rects[i];
      if (!b || it === from || b.w === 0) return;
      const bx = b.x + b.w / 2, by = b.y + b.h / 2;
      const dx = bx - ax, dy = by - ay;
      // In the direction asked, beyond the current button's edge; the closest along it, then the best aligned.
      const along = dir === 'right' ? b.x + b.w / 2 - (a.x + a.w) : dir === 'left' ? a.x - (b.x + b.w / 2) : dir === 'down' ? b.y + b.h / 2 - (a.y + a.h) : a.y - (b.y + b.h / 2);
      const main = dir === 'left' || dir === 'right' ? dx * (dir === 'right' ? 1 : -1) : dy * (dir === 'down' ? 1 : -1);
      if (main <= 2 || along < -Math.min(a.w, a.h) / 2) return;
      const side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      const score = main + side * 2.2;
      if (score < bestScore) { bestScore = score; best = it; }
    });
    return best;
  }
  /** Ⓐ down presses the ringed button. */
  down() {
    if (!this.visible) { this.show(); return; }
    const it = this.ensure();
    if (!it) return;
    // Scrolled away from it: the first press brings it back, so nothing unseen is ever pressed.
    if (this.outOfView(it)) { this.reveal(it); void this.place(); return; }
    if (it.info) return;
    it.press();
  }
  private reveal(it: Item) {
    if (Platform.OS !== 'web') return;
    const el = it.node() as HTMLElement | null;
    el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  /** Scrolls the open menu by `px`, down positive (the right stick). The ring stays on its button until that leaves the view,
   *  then goes to the nearest one in view. Browsers only: the native apps read no controller yet (pad.ts). */
  scroll(px: number, now = Date.now()) {
    if (Platform.OS !== 'web') return;
    let s = this.scrolling;
    if (!s || now - s.at > 250 || s.cur !== this.cur || (s.el && !s.el.isConnected)) s = this.scrolling = { el: this.scroller(), at: now, cur: this.cur, owed: 0 };
    s.at = now;
    if (!s.el) return;
    s.owed += px;
    const by = Math.trunc(s.owed), from = s.el.scrollTop;
    s.owed -= by;
    if (by) s.el.scrollTop = from + by;
    if (s.el.scrollTop === from) return;
    hints.hide(); this.dropTip();
    const it = this.cur ? this.items.get(this.cur) : null;
    if (it && this.outOfView(it)) {
      const at = midY(it.node() as HTMLElement);
      let best: Item | null = null, near = Infinity;
      for (const o of this.top()) {
        const el = o.node() as HTMLElement | null;
        if (!el || !s.el.contains(el) || this.outOfView(o)) continue;
        const d = Math.abs(midY(el) - at);
        if (d < near) { near = d; best = o; }
      }
      if (best) { this.focus(best, false); s.cur = this.cur; return; }
    }
    void this.place();
  }
  /** The scrolling part of the open menu: what holds the ringed button, else (that is the close button, or a card has its own
   *  letter) the one in the panel around the layer's buttons. */
  private scroller(): HTMLElement | null {
    const top = this.top(), el = (top.find((x) => x.id === this.cur) ?? top[0])?.node() as HTMLElement | null | undefined;
    if (!el?.parentElement) return null;
    const around = scrollParent(el);
    if (around) return around;
    for (let p: HTMLElement | null = el.parentElement; p && p !== document.body; p = p.parentElement) {
      for (const e of Array.from(p.querySelectorAll<HTMLElement>('*'))) {
        if (!scrolls(e)) continue;
        // Never something under the menu: it has to be what you see at its middle.
        const r = e.getBoundingClientRect(), seen = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (seen && e.contains(seen)) return e;
      }
    }
    return null;
  }
  /** Whether a button is scrolled out of its panel. */
  private outOfView(it: Item) {
    if (Platform.OS !== 'web') return false;
    const el = it.node() as HTMLElement | null, box = el?.parentElement ? scrollParent(el) : null;
    if (!el || !box) return false;
    const y = midY(el), b = box.getBoundingClientRect();
    return y < b.top || y > b.bottom;
  }
}
const midY = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
const scrolls = (e: HTMLElement) => e.scrollHeight - e.clientHeight > 1 && e.clientHeight > 0 && /auto|scroll/.test(getComputedStyle(e).overflowY);
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (scrolls(p)) return p;
  return null;
}
export function measure(node: unknown): Promise<Rect | null> {
  return new Promise((res) => {
    const n = node as { measureInWindow?: (f: (x: number, y: number, w: number, h: number) => void) => void; getBoundingClientRect?: () => DOMRect } | null;
    if (!n) return res(null);
    if (Platform.OS === 'web' && n.getBoundingClientRect) { const r = n.getBoundingClientRect(); return res({ x: r.left, y: r.top, w: r.width, h: r.height }); }
    if (n.measureInWindow) n.measureInWindow((x, y, w, h) => res({ x, y, w, h }));
    else res(null);
  });
}
export const nav = new FocusNav();

/** Registers a focusable thing; returns its ref and whether the ring is on it. */
export function useFocusable(opts: { press: () => void; autoFocus?: boolean; onFocus?: () => void; disabled?: boolean; level?: number; tip?: HintBody | null; /** Only informs: Ⓐ does nothing here. */ info?: boolean; /** Ⓐ only answers "no" for now, so it isn't offered. */ locked?: boolean }) {
  const id = useId();
  const ctx = useContext(FocusLevel);
  const ref = useRef<unknown>(null);
  const latest = useRef(opts);
  latest.current = opts;
  const level = opts.level ?? ctx;
  const off = !!opts.disabled;
  useEffect(() => {
    if (off) return;
    nav.add({ id, level, auto: !!latest.current.autoFocus, node: () => ref.current, press: () => latest.current.press(), onFocus: () => latest.current.onFocus?.(), tip: () => latest.current.tip, info: !!latest.current.info, locked: !!latest.current.locked });
    return () => nav.remove(id);
  }, [id, level, off]);
  // These can change while the panel stays open: the marked button in the hack sheet's replace step, a hack that has recharged.
  useEffect(() => { nav.update(id, { auto: !!opts.autoFocus, info: !!opts.info, locked: !!opts.locked }); }, [id, opts.autoFocus, opts.info, opts.locked]);
  const focused = useSyncExternalStore(nav.subscribe, () => nav.visible && nav.cur === id, () => false);
  return { ref, focused };
}

/** What was focused before each open sheet, so closing one puts you back where you were. */
const before: (HTMLElement | null)[] = [];
const enter = (n: unknown) => {
  if (Platform.OS !== 'web') return;
  if (!n) { const was = before.pop(); if (was?.isConnected) was.focus({ preventScroll: true }); return; }
  before.push(document.activeElement as HTMLElement | null);
  // The panel takes the focus for screen readers; the ring belongs to its buttons.
  (n as HTMLElement).style.outline = 'none';
  (n as HTMLElement).focus?.({ preventScroll: true });
};
/** A sheet's panel for screen readers: a dialog with its title as its name, over everything else. Spread it on the panel. */
export const dialog = (label: string) => ({ ref: enter as never, role: 'dialog', 'aria-modal': true, 'aria-label': label, accessibilityViewIsModal: true, tabIndex: -1 } as const);

/** The ring: a gold outline that follows the button's corners, plus a soft glow. */
export const RING: ViewStyle = { outlineWidth: 3, outlineColor: T.pick, outlineStyle: 'solid', outlineOffset: 2, boxShadow: `0 0 0 1px ${T.void}` } as ViewStyle;

type PressProps = PressableProps & {
  autoFocus?: boolean; onFocusPad?: () => void; padPress?: () => void; noFocus?: boolean; noRing?: boolean; level?: number;
  /** How the press sounds and feels (default a tap); 'none' when the action makes its own sound. */
  sound?: PressFeel;
  /** A tooltip or info card: after a hover, on a long press, or under the controller ring. */
  tip?: HintBody | null;
  /** Locked: a press answers with the "no" sound and a buzz instead of acting, a click or tap also with this reason. The
   *  controller's ring shows the reason by resting there, like any tooltip. */
  locked?: HintBody | null;
  /** `padPress` has nothing to do for now (a hack that still recharges): Ⓐ answers "no". */
  padLocked?: boolean;
  /** Ignores presses for its first `SETTLE_MS`: it came up where the last button was, and a double tap must not run both. */
  settle?: boolean;
  /** No shrink on press (the button moves itself). */
  noScale?: boolean;
};
const WEBP = Platform.OS === 'web';
const SETTLE_MS = 400;
/** When a press happened, on `performance.now()`'s clock. In a browser that is the finger's own time, so a slow frame that
 *  handles a double tap late doesn't let its second tap through. */
const pressedAt = (e?: unknown) => (WEBP && (e as { nativeEvent?: { timeStamp?: number } } | undefined)?.nativeEvent?.timeStamp) || performance.now();
/** Browsers only read `aria-*`: react-native-web drops `accessibilityState`, so what is on or chosen is said both ways. */
const ariaOf = (s?: PressableProps['accessibilityState']) => (WEBP && s ? { 'aria-checked': s.checked, 'aria-selected': s.selected, 'aria-expanded': s.expanded } : null);
/** A Pressable a controller can reach: shows the ring when focused, Ⓐ presses it (or runs `padPress`). Every press
 *  sounds and buzzes, a hover ticks, a touch shrinks it a little, and a tip shows on hover, long press or focus. */
export function Press({ autoFocus, onFocusPad, padPress, padLocked, noFocus, noRing, level, style, onPress, disabled, sound = 'tap', tip, locked, settle, noScale, onHoverIn, onHoverOut, onLongPress, ...rest }: PressProps) {
  const h = useHint(locked ?? tip);
  const [born] = useState(() => performance.now());
  const run = (e?: unknown) => {
    if (settle && pressedAt(e) - born < SETTLE_MS) return;
    if (locked || (padLocked && !e)) { feel.locked(); if (e) void h.show(2600); return; }
    feel.press(sound);
    if (padPress && !e) padPress(); else onPress?.((e ?? {}) as never);
  };
  const { ref, focused } = useFocusable({ press: () => run(), autoFocus, onFocus: onFocusPad, disabled: noFocus || !!disabled, level, tip: locked ?? tip, locked: !!locked || padLocked });
  const st = (s: PressableStateCallbackType): StyleProp<ViewStyle> => [!noScale && s.pressed && !disabled && !WEBP ? { transform: [{ scale: 0.96 }] } : null, typeof style === 'function' ? style(s) : style, focused && !noRing && RING, locked && WEBP ? ({ cursor: 'not-allowed' } as unknown as ViewStyle) : null];
  const setRef = (n: unknown) => { ref.current = n; h.ref.current = n; };
  return (
    <Pressable ref={setRef as never} {...ariaOf(rest.accessibilityState)} {...rest} disabled={disabled} onPress={(e) => run(e)} style={st}
      onHoverIn={(e) => { if (nav.mode !== 'mouse') return; if (!disabled) feel.hover(); if (tip || locked) h.hoverIn(); onHoverIn?.(e); }}
      onHoverOut={(e) => { h.hoverOut(); onHoverOut?.(e); }}
      onLongPress={onLongPress ?? (tip || locked ? () => h.touch() : undefined)} />
  );
}
