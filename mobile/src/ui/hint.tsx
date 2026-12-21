// Tooltips and info cards (interactability pass, Dec 2026). One card on screen at a time, drawn above everything:
// a mouse shows it on hover, a finger on a long press (or a tap on something that only informs), a controller when its
// ring rests on a button that has one. Cards explain; they never act.
import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import { Platform, Pressable, StyleProp, Text, View, ViewStyle, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { measure, RING, useFocusable, type Rect } from './focus';
import { Icon } from './Icon';
import { fadeIn } from './anim';
import { A, font, r, T, type } from './theme';

/** A tooltip is a plain string; a card has a title, a line of text, rows with icons, an optional accent colour. */
export type HintBody = string | { title: string; sub?: string; text?: string; rows?: [string, string][]; tone?: string; icon?: string };
type Shown = { id: string; body: HintBody; rect: Rect };

class Hints {
  cur: Shown | null = null;
  private subs = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private emit() { for (const f of this.subs) f(); }
  show(id: string, body: HintBody, rect: Rect, ms = 0) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = ms ? setTimeout(() => this.hide(id), ms) : null;
    this.cur = { id, body, rect }; this.emit();
  }
  hide(id?: string) { if (!this.cur || (id && this.cur.id !== id)) return; if (this.timer) clearTimeout(this.timer); this.timer = null; this.cur = null; this.emit(); }
}
export const hints = new Hints();
const WEB = Platform.OS === 'web';
/** Hover delay before a tooltip shows (a mouse passing over shows nothing), and how long a touch card stays. */
export const HINT = { hoverMs: 350, infoHoverMs: 200, touchMs: 3500 };

/** Shows `body` next to the element under `ref`. Hover: after a beat. Long press or `show()`: at once, for a while. */
export function useHint(body: HintBody | undefined | null) {
  const id = useId();
  const ref = useRef<unknown>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(body);
  latest.current = body;
  const clear = () => { if (t.current) clearTimeout(t.current); t.current = null; };
  const show = async (ms = 0) => { const b = latest.current; if (!b) return; const rect = await measure(ref.current); if (rect) hints.show(id, b, rect, ms); };
  const hide = () => { clear(); hints.hide(id); };
  useEffect(() => () => { clear(); hints.hide(id); }, [id]);
  return {
    ref, show, hide,
    hoverIn: (delay = HINT.hoverMs) => { if (!latest.current) return; clear(); t.current = setTimeout(() => { void show(); }, delay); },
    hoverOut: hide,
    /** A finger: the card stays a few seconds, then goes by itself. */
    touch: () => { void show(HINT.touchMs); },
    toggle: () => { if (hints.cur?.id === id) hide(); else void show(WEB ? 0 : HINT.touchMs); },
  };
}

/** Something that only informs (a HUD chip, a stat): hover or tap shows its card. No controller stop by default (decision: the ring
 *  stays on actions); `pad` gives it one where the card holds what a screen moved off it (the end screens), so a controller can read it. */
export function Info({ hint, children, style, label, pad }: { hint: HintBody; children: React.ReactNode; style?: StyleProp<ViewStyle>; label?: string; pad?: boolean }) {
  const h = useHint(hint);
  const f = useFocusable({ press: () => h.toggle(), disabled: !pad, tip: hint });
  const setRef = (n: unknown) => { h.ref.current = n; f.ref.current = n; };
  return (
    <Pressable ref={setRef as never} accessibilityLabel={label} accessibilityHint="Shows what this means" onHoverIn={() => h.hoverIn(HINT.infoHoverMs)} onHoverOut={h.hoverOut}
      onPress={h.toggle} style={[style, WEB ? ({ cursor: 'help' } as unknown as ViewStyle) : null, f.focused && RING]}>
      {children}
    </Pressable>
  );
}

/** The one card on screen, placed above the element when there's room, else below; never off the screen. */
export function HintLayer() {
  const h = useSyncExternalStore(hints.subscribe, () => hints.cur, () => null);
  const { width, height } = useWindowDimensions();
  if (!h) return null;
  const b = h.body, card = typeof b !== 'string';
  const W = card ? Math.min(280, width - 16) : Math.min(220, width - 16);
  const cx = h.rect.x + h.rect.w / 2;
  const left = Math.max(8, Math.min(width - W - 8, cx - W / 2));
  const above = h.rect.y > (card ? 170 : 60);
  const pos = above ? { bottom: height - h.rect.y + 8 } : { top: h.rect.y + h.rect.h + 8 };
  const tone = card && b.tone ? b.tone : T.cyan;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 50 }}>
      <Animated.View key={h.id} style={[{ position: 'absolute', left, width: W, alignItems: card ? 'stretch' : 'center', ...pos }, fadeIn(120)]}>
        {typeof b === 'string' ? (
          <View style={{ alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 10, borderRadius: r.sm, backgroundColor: A.bg(0.96), borderWidth: 1, borderColor: T.lineHi, boxShadow: `0 6px 18px ${A.black(0.5)}` } as ViewStyle}>
            <Text style={font(12, '700', { color: T.ink })}>{b}</Text>
          </View>
        ) : (
          <View style={{ padding: 12, gap: 6, borderRadius: r.md, backgroundColor: A.bg(0.97), borderWidth: 1, borderColor: T.lineHi, borderTopWidth: 2, borderTopColor: tone, boxShadow: `0 10px 28px ${A.black(0.55)}` } as ViewStyle}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {b.icon ? <Icon e={b.icon} size={16} color={tone} /> : null}
              <View style={{ flex: 1 }}>
                <Text style={font(14, '800', { color: T.ink })}>{b.title}</Text>
                {b.sub ? <Text style={type.tele(9.5, tone)}>{b.sub.toUpperCase()}</Text> : null}
              </View>
            </View>
            {b.text ? <Text style={font(12.5, '500', { color: T.ink2, lineHeight: 17 })}>{b.text}</Text> : null}
            {b.rows?.map(([ic, tx], i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <Icon e={ic} size={13} color={tone} />
                <Text style={font(12, '600', { flex: 1, color: T.ink })}>{tx}</Text>
              </View>
            ))}
          </View>
        )}
      </Animated.View>
    </View>
  );
}
