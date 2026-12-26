// Controller focus (decision 118): every button a controller can reach shows a gold ring before Ⓐ presses it. The ring
// shows in keyboard and controller modes only (controlMode.ts): never for a mouse or a finger.
// Buttons register through `Press` (a Pressable) or `useFocusable`; overlays raise the layer, and only the top
// layer's buttons take focus. The stick or d-pad moves the ring to the nearest button in that direction.
import { createContext, useContext, useEffect, useId, useRef, useSyncExternalStore } from 'react';
import { Platform, Pressable, PressableProps, PressableStateCallbackType, StyleProp, View, ViewStyle } from 'react-native';
import type { PadFamily } from '../game/pad';
import type { ControlMode } from '../game/controlMode';
import { feel, type PressFeel } from './feel';
import { hints, useHint, type HintBody } from './hint';
import { T, RAW, u } from './theme';

export type Dir = 'up' | 'down' | 'left' | 'right';
type Item = { id: string; level: number; seq: number; auto: boolean; node: () => unknown; press: () => void; hold?: { down: () => void; up: () => void }; onFocus?: () => void; tip?: () => HintBody | null | undefined };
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
  /** The hack sheet with controller letters: no ring and no Ⓐ, each card has its own button (decision 205). */
  muted = false;
  private seq = 0;
  private subs = new Set<() => void>();
  private held: Item | null = null;
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private emit() { for (const f of this.subs) f(); }
  add(it: Omit<Item, 'seq'>) { this.items.set(it.id, { ...it, seq: this.seq++ }); }
  /** The ringed button is gone (its card or menu closed): its Ⓐ goes with it, never left hanging over the street. */
  remove(id: string) { this.items.delete(id); if (this.cur === id) { this.cur = null; this.rect = null; if (hints.cur?.id === `ring:${id}`) hints.hide(); this.emit(); } }
  update(id: string, patch: Partial<Item>) { const it = this.items.get(id); if (it) Object.assign(it, patch); }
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
  private focus(it: Item) {
    if (this.cur === it.id) return;
    const moved = this.cur !== null;
    this.cur = it.id;
    it.onFocus?.();
    this.reveal(it);
    if (this.visible && moved) feel.focus();
    this.emit();
    void this.place();
  }
  /** Re-measures the ringed button; its tooltip, if it has one, shows under it while the ring rests there. */
  async place() {
    const it = this.cur ? this.items.get(this.cur) : null;
    const rect = it && this.visible && !this.muted ? await measure(it.node()) : null;
    // The ring moved on, went or was muted while we measured: this answer is about a button it is no longer on.
    if (it && (this.cur !== it.id || !this.visible || this.muted)) return;
    const same = (a: Rect | null, b: Rect | null) => a === b || (!!a && !!b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5);
    if (!same(rect, this.rect)) { this.rect = rect; this.emit(); }
    const tip = it?.tip?.();
    if (rect && tip && it) hints.show(`ring:${it.id}`, tip, rect);
    else if (hints.cur?.id.startsWith('ring:')) hints.hide();
  }
  setMuted(v: boolean) { if (v !== this.muted) { this.muted = v; this.emit(); void this.place(); } }
  setDevice(d: PadFamily) { if (d !== this.device) { this.device = d; this.emit(); } }
  show() { if (!this.visible) { this.visible = true; this.ensure(); this.emit(); void this.place(); } }
  /** Puts the ring on the layer's autoFocus button again (a panel of new buttons opened in place). */
  refocus() { this.cur = null; if (this.visible) this.ensure(); this.emit(); }
  /** Keeps the ring on the top layer (an overlay opened or closed). */
  sync() { if (this.visible) this.ensure(); }
  hide() { if (this.visible) { this.visible = false; this.rect = null; if (hints.cur?.id.startsWith('ring:')) hints.hide(); this.emit(); } }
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
  /** Ⓐ down: a hold button starts filling; any other button is pressed. */
  down() {
    if (!this.visible) { this.show(); return; }
    const it = this.ensure();
    if (!it) return;
    if (it.hold) { this.held = it; it.hold.down(); } else it.press();
  }
  /** Ⓐ up: a hold button let go early cancels. */
  up() { if (this.held) { this.held.hold?.up(); this.held = null; } }
  private reveal(it: Item) {
    if (Platform.OS !== 'web') return;
    const el = it.node() as HTMLElement | null;
    el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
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
export function useFocusable(opts: { press: () => void; hold?: { down: () => void; up: () => void }; autoFocus?: boolean; onFocus?: () => void; disabled?: boolean; level?: number; tip?: HintBody | null }) {
  const id = useId();
  const ctx = useContext(FocusLevel);
  const ref = useRef<unknown>(null);
  const latest = useRef(opts);
  latest.current = opts;
  const level = opts.level ?? ctx;
  const off = !!opts.disabled;
  useEffect(() => {
    if (off) return;
    nav.add({ id, level, auto: !!latest.current.autoFocus, node: () => ref.current, press: () => latest.current.press(), hold: latest.current.hold ? { down: () => latest.current.hold!.down(), up: () => latest.current.hold!.up() } : undefined, onFocus: () => latest.current.onFocus?.(), tip: () => latest.current.tip });
    return () => nav.remove(id);
  }, [id, level, off]);
  // Which button is marked can change while the panel stays open (the hack sheet's replace step).
  useEffect(() => { nav.update(id, { auto: !!opts.autoFocus }); }, [id, opts.autoFocus]);
  const focused = useSyncExternalStore(nav.subscribe, () => nav.visible && !nav.muted && nav.cur === id, () => false);
  return { ref, focused };
}

/** The ring: a gold outline that follows the button's corners, plus a soft glow. */
export const RING: ViewStyle = { outlineWidth: 3, outlineColor: T.amber, outlineStyle: 'solid', outlineOffset: 2, boxShadow: `0 0 0 1px ${T.void}, 0 0 18px ${RAW.amberFocus}` } as ViewStyle;

type PressProps = PressableProps & {
  autoFocus?: boolean; onFocusPad?: () => void; padPress?: () => void; noFocus?: boolean; noRing?: boolean; level?: number;
  /** How the press sounds and feels (default a tap); 'none' when the action makes its own sound. */
  sound?: PressFeel;
  /** A tooltip or info card: after a hover, on a long press, or under the controller ring. */
  tip?: HintBody | null;
  /** Locked: a press answers with the "no" sound, a buzz and this reason instead of acting. */
  locked?: HintBody | null;
  /** No shrink on press (the button moves itself). */
  noScale?: boolean;
};
const WEBP = Platform.OS === 'web';
/** A Pressable a controller can reach: shows the ring when focused, Ⓐ presses it (or runs `padPress`). Every press
 *  sounds and buzzes, a hover ticks, a touch shrinks it a little, and a tip shows on hover, long press or focus. */
export function Press({ autoFocus, onFocusPad, padPress, noFocus, noRing, level, style, onPress, disabled, sound = 'tap', tip, locked, noScale, onHoverIn, onHoverOut, onLongPress, ...rest }: PressProps) {
  const h = useHint(locked ?? tip);
  const run = (e?: unknown) => {
    if (locked) { feel.locked(); void h.show(2600); return; }
    feel.press(sound);
    if (padPress && !e) padPress(); else onPress?.((e ?? {}) as never);
  };
  const { ref, focused } = useFocusable({ press: () => run(), autoFocus, onFocus: onFocusPad, disabled: noFocus || !!disabled, level, tip: locked ?? tip });
  const st = (s: PressableStateCallbackType): StyleProp<ViewStyle> => [!noScale && s.pressed && !disabled && !WEBP ? { transform: [{ scale: 0.96 }] } : null, typeof style === 'function' ? style(s) : style, focused && !noRing && RING, locked && WEBP ? ({ cursor: 'not-allowed' } as unknown as ViewStyle) : null];
  const setRef = (n: unknown) => { ref.current = n; h.ref.current = n; };
  return (
    <Pressable ref={setRef as never} {...rest} disabled={disabled} onPress={(e) => run(e)} style={st}
      onHoverIn={(e) => { if (nav.mode !== 'mouse') return; if (!disabled) feel.hover(); if (tip || locked) h.hoverIn(); onHoverIn?.(e); }}
      onHoverOut={(e) => { h.hoverOut(); onHoverOut?.(e); }}
      onLongPress={onLongPress ?? (tip || locked ? () => h.touch() : undefined)} />
  );
}

/** Wraps a non-pressable (a hold button) so it gets the ring. */
export function FocusRing({ focused, children, radius = 14 }: { focused: boolean; children: React.ReactNode; radius?: number }) {
  return <View style={[{ borderRadius: u(radius) }, focused && RING]}>{children}</View>;
}
