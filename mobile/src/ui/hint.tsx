// Tooltips and info cards (interactability pass, Dec 2026). One card on screen at a time, drawn above everything:
// a mouse shows it on hover, a finger on a long press (or a tap on something that only informs), a controller when its
// ring rests on a button that has one. Cards explain; they never act.
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { measure, nav, RING, useFocusable, type Rect } from './focus';
import { Icon } from './Icon';
import { fadeIn } from './anim';
import { finePointerNow } from './pointerMode';
import { plate, token } from './hudLook';
import { EDGE, hintTop } from './hintTop';
import { A, DOLL, font, r, T, type, u, uiScale, useViewport, word } from './theme';
import { t } from '../../../src/survival/i18n';

/** A tooltip is a plain string; a card has a title, a line of text, rows with icons, an optional accent colour.
 *  `lead` is the card's headline effect: a big star in the accent colour and bright, bold text, above the rows. */
export type HintBody = string | { title: string; sub?: string; text?: string; lead?: string; rows?: [string, string][]; tone?: string; icon?: string };
/** `stat`: it explains your outfit or a need, the only cards a bare Custom run shows (decision 312). */
type Shown = { id: string; body: HintBody; rect: Rect; stat?: boolean };

class Hints {
  cur: Shown | null = null;
  private subs = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private emit() { for (const f of this.subs) f(); }
  show(id: string, body: HintBody, rect: Rect, ms = 0, stat = false) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = ms ? setTimeout(() => this.hide(id), ms) : null;
    this.cur = { id, body, rect, stat }; this.emit();
  }
  hide(id?: string) { if (!this.cur || (id && this.cur.id !== id)) return; if (this.timer) clearTimeout(this.timer); this.timer = null; this.cur = null; this.emit(); }
}
export const hints = new Hints();
/** What the layer draws of `h`: everything, or with `statsOnly` just the cards of your outfit and needs. */
export const drawn = (h: Shown | null, statsOnly = false) => (h && (!statsOnly || h.stat) ? h : null);
const WEB = Platform.OS === 'web';
/** How long the mouse or the controller ring rests on something before its tooltip shows (passing over shows nothing: owner,
 *  Dec 2026), and how long a touch card stays. */
export const HINT = { hoverMs: 300, touchMs: 3500 };

/** Shows `body` next to the element under `ref`. Hover: after a beat. Long press or `show()`: at once, for a while. */
export function useHint(body: HintBody | undefined | null, stat = false) {
  const id = useId();
  const ref = useRef<unknown>(null);
  const tm = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(body);
  latest.current = body;
  const clear = () => { if (tm.current) clearTimeout(tm.current); tm.current = null; };
  const show = async (ms = 0) => { const b = latest.current; if (!b) return; const rect = await measure(ref.current); if (rect) hints.show(id, b, rect, ms, stat); };
  const hide = () => { clear(); hints.hide(id); };
  const soon = () => { clear(); tm.current = setTimeout(() => { void show(); }, HINT.hoverMs); };
  useEffect(() => () => { clear(); hints.hide(id); }, [id]);
  return {
    ref, show, hide,
    hoverIn: () => { if (!latest.current || nav.mode !== 'mouse') return; soon(); },
    /** After the same beat as a hover, whatever plays. */
    soon,
    hoverOut: hide,
    /** A finger: the card stays a few seconds, then goes by itself. */
    touch: () => { void show(HINT.touchMs); },
    toggle: () => { if (hints.cur?.id === id) hide(); else void show(finePointerNow() ? 0 : HINT.touchMs); },
  };
}

/** Something that only informs (a HUD chip, a stat): hover or tap shows its card. No controller stop by default (decision: the ring
 *  stays on actions); `pad` gives it one where the card holds what a screen moved off it (the end screens), so a controller can read it. */
export function Info({ hint, children, style, label, pad, stat, onTap }: { hint: HintBody; children: React.ReactNode; style?: StyleProp<ViewStyle>; label?: string; pad?: boolean; /** Your outfit or a need: its card shows in a bare Custom run too. */ stat?: boolean; /** A tap does this instead of showing the card. */ onTap?: () => void }) {
  const h = useHint(hint, stat);
  // The ring resting here shows the card, like a hover: the one way to read it, so Ⓐ always means "do it" (decision 231).
  const f = useFocusable({ press: () => {}, disabled: !pad, tip: hint, info: true });
  const setRef = (n: unknown) => { h.ref.current = n; f.ref.current = n; };
  return (
    <Pressable ref={setRef as never} accessibilityLabel={label} accessibilityHint={t('Shows what this means')} onHoverIn={h.hoverIn} onHoverOut={h.hoverOut}
      onPress={onTap ? () => { h.hide(); onTap(); } : h.toggle} style={[style, WEB ? ({ cursor: 'help' } as unknown as ViewStyle) : null, f.focused && RING]}>
      {children}
    </Pressable>
  );
}

/** The one card on screen, measured and then placed by `hintTop`; never off the screen. */
export function HintLayer({ insets: safe, statsOnly }: { insets: { top: number; bottom: number }; statsOnly?: boolean }) {
  const h = drawn(useSyncExternalStore(hints.subscribe, () => hints.cur, () => null), statsOnly);
  const { width, height } = useViewport();
  // The card is laid out unseen, then shown where its height fits.
  const [size, setSize] = useState<{ id: string; h: number } | null>(null);
  if (!h) return null;
  const b = h.body, card = typeof b !== 'string';
  // Placed in design points: the measured rect is in screen points.
  const k = uiScale(), rect = { x: h.rect.x / k, y: h.rect.y / k, w: h.rect.w / k, h: h.rect.h / k };
  const W = card ? Math.min(280, width - 16) : Math.min(220, width - 16);
  const cx = rect.x + rect.w / 2;
  const left = Math.max(EDGE, Math.min(width - W - EDGE, cx - W / 2)), known = size?.id === h.id;
  const tone = card && b.tone ? b.tone : T.cyan;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 50 }}>
      <View key={h.id} onLayout={(e) => setSize({ id: h.id, h: e.nativeEvent.layout.height / uiScale() })} style={{ position: 'absolute', left: u(left), width: u(W), top: u(known ? hintTop(size.h, rect, height, safe) : safe.top + EDGE), opacity: known ? 1 : 0 }}>
      <Animated.View style={[{ alignItems: card ? 'stretch' : 'center' }, fadeIn(120)]}>
        {typeof b === 'string' ? (
          <View style={{ alignSelf: 'center', paddingVertical: u(6), paddingHorizontal: u(10), borderRadius: u(r.sm), backgroundColor: A.bg(0.96), borderWidth: 1, borderColor: T.lineHi, boxShadow: `0 6px 18px ${A.black(0.5)}`, ...(DOLL ? plate() : null) } as ViewStyle}>
            <Text style={font('md', '700', { color: T.ink })}>{b}</Text>
          </View>
        ) : (
          <View style={{ padding: u(12), gap: u(6), borderRadius: u(r.md), backgroundColor: A.bg(0.97), borderWidth: 1, borderColor: T.lineHi, borderTopWidth: 2, borderTopColor: tone, boxShadow: `0 10px 28px ${A.black(0.55)}`, ...(DOLL ? { ...plate(), borderTopWidth: 0 } : null) } as ViewStyle}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
              {b.icon ? (DOLL ? <View style={token(32, tone)}><Icon e={b.icon} size="lg" color={tone} /></View> : <Icon e={b.icon} size="md" color={tone} />) : null}
              <View style={{ flex: 1 }}>
                <Text style={word('base', '800', { color: T.ink })}>{b.title}</Text>
                {b.sub ? <Text style={DOLL ? font('sm', '600', { color: tone === T.danger ? T.dangerSoft : tone }) : type.tele('micro', tone)}>{DOLL ? b.sub : b.sub.toUpperCase()}</Text> : null}
              </View>
            </View>
            {b.text ? <Text style={font('md', '500', { color: T.ink2, lineHeight: u(17) })}>{b.text}</Text> : null}
            {b.lead ? (
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: u(9), paddingVertical: u(8), paddingHorizontal: u(9), borderRadius: u(r.sm), backgroundColor: `${tone}1a`, borderWidth: DOLL ? 0 : 1, borderColor: `${tone}55` }}>
                <Icon e="star" size="md" color={tone} weight={2.4} style={{ marginTop: u(1) }} />
                <Text style={font('base', '800', { flex: 1, color: T.ink, lineHeight: u(20) })}>{b.lead}</Text>
              </View>
            ) : null}
            {b.rows?.map(([ic, tx], i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: u(7) }}>
                <Icon e={ic} size="sm" color={tone} />
                <Text style={font('md', '600', { flex: 1, color: T.ink })}>{tx}</Text>
              </View>
            ))}
          </View>
        )}
      </Animated.View>
      </View>
    </View>
  );
}
