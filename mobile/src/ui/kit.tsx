// UI primitives (UI pass): buttons in three tiers, icon buttons, badges, kickers, need meters, corner
// brackets and the micro-grid texture. Screens compose these instead of styling boxes one by one.
import { useState } from 'react';
import { Platform, PressableStateCallbackType, StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Pattern, Polygon, Rect, Stop } from 'react-native-svg';
import { Press } from './focus';
import type { PressFeel } from './feel';
import { PadGlyph } from './glyphs';
import type { HintBody } from './hint';
import type { PadBtn } from '../game/game';
import { Icon, splitLead } from './Icon';
import { A, DOLL, DP, font, frost, FS, Fs, grad, keycap, mix, needTone, r, RAW, shadow, T, TOUCH, TOUCH_SM, type, u, ut, word } from './theme';
import { t, localize } from '../../../src/survival/i18n';

type St = PressableStateCallbackType & { hovered?: boolean };
const WEB = Platform.OS === 'web';
/** Snappy ease-out on hover and press (browsers; native presses snap). */
const EASE: ViewStyle = WEB ? ({ transitionProperty: 'transform, background-color, border-color, box-shadow, opacity', transitionDuration: '140ms', transitionTimingFunction: 'cubic-bezier(.2,.8,.2,1)' } as ViewStyle) : {};
const CURSOR: ViewStyle = WEB ? ({ cursor: 'pointer' } as ViewStyle) : {};

export type Tier = 'primary' | 'secondary' | 'ghost' | 'danger';
type BtnProps = {
  children?: React.ReactNode; label?: string; icon?: string; tier?: Tier; onPress: () => void; disabled?: boolean; autoFocus?: boolean; level?: number;
  size?: 'lg' | 'md' | 'sm'; style?: StyleProp<ViewStyle>; textStyle?: TextStyle; accessibilityLabel?: string; padPress?: () => void; onFocusPad?: () => void; hitSlop?: number; stretch?: boolean;
  sound?: PressFeel; tip?: HintBody | null; locked?: HintBody | null; glyph?: PadBtn;
};

/**
 * One button, four tiers. Primary: amber, chamfered corners, the one thing to do. Secondary: frosted and
 * hairlined. Ghost: quiet until hovered. Danger: coral outline. All lift on hover, travel down on press,
 * go flat when disabled, and take the gold focus ring from a controller or keyboard.
 */
export function Btn({ children, label, icon, tier = 'secondary', onPress, disabled, autoFocus, level, size = 'md', style, textStyle, accessibilityLabel, padPress, onFocusPad, hitSlop, stretch, sound, tip, locked, glyph }: BtnProps) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const h = size === 'lg' ? 56 : size === 'md' ? TOUCH : TOUCH_SM;
  const fs: Fs = size === 'lg' ? 'lg' : size === 'md' ? 'base' : 'md';
  const primary = tier === 'primary';
  const ink = disabled ? T.muted : primary ? T.amberInk : tier === 'danger' ? T.coral : tier === 'ghost' ? T.ink2 : T.ink;
  const text = label ?? (typeof children === 'string' ? children : null);
  const base: ViewStyle = {
    minHeight: ut(h), paddingHorizontal: u(size === 'sm' ? 12 : 18), borderRadius: u(primary && !DOLL ? 0 : r.sm), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: u(8),
    ...(stretch ? { alignSelf: 'stretch' } : null), ...EASE, ...CURSOR,
  };
  const look = (s: St): StyleProp<ViewStyle> => {
    const hov = !!s.hovered && !disabled, down = s.pressed && !disabled;
    const move: ViewStyle = { transform: [{ translateY: down ? 1.5 : hov ? -1.5 : 0 }, { scale: down ? 0.97 : 1 }] };
    if (disabled && DOLL) return [base, keycap({ locked: true }), { borderRadius: u(size === 'lg' ? 18 : r.sm) }];
    if (disabled) return [base, { backgroundColor: T.well, borderWidth: 1, borderStyle: 'dashed', borderColor: T.lineHi, borderRadius: u(r.sm), opacity: 0.75 }];
    if (DOLL && primary) return [base, move, clayPlate(T.amber, hov, down), { borderRadius: u(size === 'lg' ? 18 : r.sm) }];
    if (DOLL && tier === 'secondary') return [base, move, keycap({ hovered: hov, pressed: down }), { borderRadius: u(r.sm) }];
    if (primary) return [base, move, box ? null : { backgroundColor: T.amber, borderRadius: u(r.sm) }];
    if (tier === 'ghost') return [base, move, { backgroundColor: hov || down ? T.well : 'transparent' }];
    if (tier === 'danger') return [base, move, { borderWidth: 1, borderColor: hov ? T.coral : `${T.coral}66`, backgroundColor: down ? `${T.coral}22` : hov ? `${T.coral}14` : 'transparent' }];
    return [base, move, frost, { backgroundColor: down ? T.well : hov ? A.white(0.1) : T.wellHi, borderWidth: 1, borderColor: hov ? `${T.cyan}66` : T.lineHi, boxShadow: down ? `inset 0 1px 2px ${A.black(0.4)}` : shadow.card }];
  };
  return (
    <Press accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? text ?? undefined} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
      autoFocus={autoFocus} level={level} padPress={padPress} onFocusPad={onFocusPad} hitSlop={hitSlop} style={(s) => [look(s as St), locked ? { opacity: 0.6 } : null, style]}
      sound={sound ?? (primary ? 'confirm' : 'tap')} tip={tip} locked={locked} noScale
      onLayout={primary && !DOLL ? (e) => { const { width: w, height: hh } = e.nativeEvent.layout; if (!box || Math.abs(box.w - w) > 0.5 || Math.abs(box.h - hh) > 0.5) setBox({ w, h: hh }); } : undefined}>
      {(s) => (
        <>
          {primary && box && !disabled ? <Chamfer w={box.w} h={box.h} lit={!!(s as St).hovered} down={s.pressed} /> : null}
          {icon ? <Icon e={icon} size={Math.round(FS[fs] * 1.3)} color={ink} /> : null}
          {locked ? <Icon e="🔒" size={Math.round(FS[fs] * 1.1)} color={ink} /> : null}
          {text !== null ? <Text numberOfLines={1} style={[word(fs, primary ? '900' : '700', { color: ink, letterSpacing: u(primary ? 1.4 : 0.2), textTransform: primary ? 'uppercase' : 'none' }), textStyle]}>{text}</Text> : children}
          {glyph ? <PadGlyph btn={glyph} size={18} /> : null}
        </>
      )}
    </Press>
  );
}

/** Dollhouse: a fat, soft plate in `c` with a sunlit top edge and a dark lip to stand on; it sinks onto the lip when pressed. */
export const clayPlate = (c: string, hov = false, down = false): ViewStyle => ({
  ...grad(`linear-gradient(180deg, ${mix(c, DP.cream, hov ? 0.55 : 0.36)}, ${c} 46%, ${mix(c, DP.clayDark, 0.16)})`), borderWidth: 2, borderColor: DP.ink,
  boxShadow: down ? `inset 0 3px 5px ${A.black(0.3)}` : `0 ${hov ? 9 : 5}px ${hov ? 18 : 10}px ${A.black(0.35)}, inset 0 2px 0 ${A.white(0.6)}, inset 0 -5px 0 ${mix(c, DP.woodDark, 0.45)}`,
});

/** The primary button's body: a chamfered plate with a hard top highlight and a darker lower lip. `w` × `h` is the measured
 *  button, in screen points. */
function Chamfer({ w, h, lit, down }: { w: number; h: number; lit: boolean; down: boolean }) {
  const c = Math.min(u(12), h * 0.28);
  const pts = `${c},0 ${w},0 ${w},${h - c} ${w - c},${h} 0,${h} 0,${c}`;
  return (
    <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs>
        <LinearGradient id="cta" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={lit ? RAW.xffe08a : RAW.xffd66e} />
          <Stop offset="0.5" stopColor={lit ? RAW.xffd15a : T.amber} />
          <Stop offset="1" stopColor={down ? RAW.xc98a0e : T.amberDeep} />
        </LinearGradient>
      </Defs>
      <Polygon points={pts} fill="url(#cta)" />
      <Path d={`M${c + 1},1.2 H${w - 1}`} stroke={RAW.white} strokeOpacity={down ? 0.2 : 0.6} strokeWidth={1.2} />
      <Path d={`M${w - 6},${h - c + 2} L${w - c + 2},${h - 6}`} stroke={T.amberInk} strokeOpacity={0.35} strokeWidth={1.5} />
    </Svg>
  );
}

/** A square icon button (dock tools, close, sound toggles). `on`: the active/selected state in cyan. */
export function IconBtn({ icon, label, onPress, size = TOUCH, on, dim, badge, glyph = 0.46, noFocus, style, sound, tip, pad }: { icon: string; label: string; onPress: () => void; size?: number; on?: boolean; dim?: boolean; badge?: number | string | null; glyph?: number; noFocus?: boolean; style?: StyleProp<ViewStyle>; sound?: PressFeel; tip?: HintBody | null; pad?: PadBtn | null }) {
  return (
    <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={on !== undefined ? { selected: on } : undefined} onPress={onPress} hitSlop={4} noFocus={noFocus} sound={sound} tip={tip === undefined ? label : tip} noScale
      style={(s) => {
        const hov = !!(s as St).hovered;
        return [{ width: ut(size), height: ut(size), borderRadius: u(r.sm), alignItems: 'center', justifyContent: 'center', borderWidth: 1, ...EASE, ...CURSOR },
          on ? { backgroundColor: `${T.cyan}1f`, borderColor: `${T.cyan}77` } : { backgroundColor: hov ? A.white(0.1) : T.wellHi, borderColor: hov ? T.lineHi : T.line },
          DOLL ? { ...keycap({ hovered: hov, pressed: s.pressed, on }, T.cyan), borderRadius: u(r.sm) } : null,
          { ...(DOLL ? null : { boxShadow: s.pressed ? `inset 0 1px 2px ${A.black(0.45)}` : `inset 0 1px 0 ${A.white(0.06)}` }), transform: [{ translateY: u(s.pressed ? 1 : hov ? -1 : 0) }, { scale: s.pressed ? 0.94 : 1 }], opacity: dim ? 0.5 : 1 }, style];
      }}>
      <Icon e={icon} size={Math.round(size * glyph)} color={on && !DOLL ? T.cyan : T.ink} />
      {badge ? (
        <View style={{ position: 'absolute', top: u(-5), right: u(-5), minWidth: u(17), height: u(17), borderRadius: u(9), backgroundColor: T.coral, alignItems: 'center', justifyContent: 'center', paddingHorizontal: u(4), borderWidth: 1.5, borderColor: T.bg }}>
          <Text style={type.num('micro', '900')}>{badge}</Text>
        </View>
      ) : null}
      {pad ? <PadGlyph btn={pad} size={16} style={{ position: 'absolute', bottom: u(-6), right: u(-6) }} /> : null}
    </Press>
  );
}
export const CloseBtn = ({ onPress, label = t('Close'), size = TOUCH_SM, pad = 'b' }: { onPress: () => void; label?: string; size?: number; pad?: PadBtn | null }) => (
  <IconBtn icon="close" label={label} onPress={onPress} size={size} glyph={0.44} sound="back" pad={pad} />
);

export type Tone = 'neutral' | 'mint' | 'amber' | 'coral' | 'cyan';
const TONE: Record<Tone, string> = { neutral: T.ink2, mint: T.mint, amber: T.amber, coral: T.coral, cyan: T.cyan };
/** A rounded status badge: the life-sim half of the language. */
export function Badge({ children, tone = 'neutral', icon, solid, style }: { children?: React.ReactNode; tone?: Tone; icon?: string; solid?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = TONE[tone];
  const split = typeof children === 'string' ? splitLead(children) : null;
  const lead = icon ?? split?.icon ?? null, words = split ? split.text : children;
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: u(5), alignSelf: 'flex-start', paddingVertical: u(4), paddingHorizontal: u(9), borderRadius: r.pill, borderWidth: 1 },
      solid ? { backgroundColor: c, borderColor: c } : { backgroundColor: tone === 'neutral' ? T.wellHi : `${c}1c`, borderColor: tone === 'neutral' ? T.line : `${c}55` },
      DOLL ? { borderWidth: 1.5, backgroundColor: solid ? c : tone === 'neutral' ? T.wellHi : mix(DP.plum, c, 0.2), boxShadow: `inset 0 1px 0 ${A.cream(solid ? 0.5 : 0.2)}, inset 0 -2px 0 ${A.black(0.2)}` } : null, style]}>
      {lead ? <Icon e={lead} size="xs" color={solid ? T.bg : c} weight={2.2} /> : null}
      {typeof children === 'string' ? <Text style={word('sm', '800', { color: solid ? T.bg : tone === 'neutral' ? T.ink : c, letterSpacing: u(0.2) })}>{words}</Text> : children}
    </View>
  );
}
/** "⏸ Game paused", the same everywhere. */
export const Paused = () => <Badge tone="amber" icon="pause">{t('Game paused')}</Badge>;

/** A telemetry kicker: a short accent bar and mono caps. */
export function Kicker({ children, color = DOLL ? DP.creamShade : T.cyan, style }: { children: React.ReactNode; color?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: u(7) }, style]}>
      <View style={DOLL ? { width: u(7), height: u(7), borderRadius: u(4), backgroundColor: T.amber, boxShadow: `0 0 7px ${A.amber(0.8)}` } : { width: u(10), height: u(2), backgroundColor: color }} />
      <Text numberOfLines={1} style={[type.tele('xs', color), { flexShrink: 1 }]}>{children}</Text>
    </View>
  );
}
/** A section label inside a sheet: mono caps with a hairline running out to the right. */
export function Section({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), marginTop: u(6) }}>
      <Text style={DOLL ? word('md', '700', { color: DP.creamShade }) : type.tele('xs', T.muted)}>{children}</Text>
      {DOLL ? <Bulbs /> : <View style={{ flex: 1, height: u(1), backgroundColor: T.line }} />}
      {right}
    </View>
  );
}

/** Dollhouse: a string of little lamps, the divider beside a section's name. */
export function Bulbs({ n = 5 }: { n?: number }) {
  return (
    <View pointerEvents="none" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', height: u(8) }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: u(2), height: u(1.5), borderRadius: u(1), backgroundColor: DP.plumLight, opacity: 0.55 }} />
      {Array.from({ length: n }, (_, i) => <View key={i} style={{ width: u(5), height: u(6), marginTop: u(3), borderRadius: u(3), backgroundColor: DP.bulb, boxShadow: `0 0 6px ${DP.room}` }} />)}
    </View>
  );
}

/** Precision corner brackets around a box (absolutely placed; put inside the box). */
export function Brackets({ color = T.lineHi, len = 8, inset = -1, weight = 1.5 }: { color?: string; len?: number; inset?: number; weight?: number }) {
  if (DOLL) return null; // round corners carry their own trim
  const s = (pos: ViewStyle, bw: ViewStyle): ViewStyle => ({ position: 'absolute', width: u(len), height: u(len), borderColor: color, ...pos, ...bw });
  return (
    <>
      <View pointerEvents="none" style={s({ left: u(inset), top: u(inset) }, { borderLeftWidth: weight, borderTopWidth: weight })} />
      <View pointerEvents="none" style={s({ right: u(inset), top: u(inset) }, { borderRightWidth: weight, borderTopWidth: weight })} />
      <View pointerEvents="none" style={s({ left: u(inset), bottom: u(inset) }, { borderLeftWidth: weight, borderBottomWidth: weight })} />
      <View pointerEvents="none" style={s({ right: u(inset), bottom: u(inset) }, { borderRightWidth: weight, borderBottomWidth: weight })} />
    </>
  );
}

/** A need meter: urgency colour, quarter ticks, eased width; empty shows the collapse timer instead. */
export function Meter({ value, empty, timer, height = 8 }: { value: number; empty?: boolean; timer?: string; height?: number }) {
  const tone = empty ? T.coral : needTone(value);
  return (
    <View style={{ flex: 1, height: u(height), borderRadius: u(2), backgroundColor: A.white(0.08), overflow: 'hidden', boxShadow: `inset 0 1px 2px ${A.black(0.5)}` }}>
      <Animated.View style={[{ height: '100%', width: `${empty ? 100 : value}%`, backgroundColor: tone, transitionProperty: ['width', 'backgroundColor'], transitionDuration: 450 }, grad(`linear-gradient(180deg, ${tone}, ${tone}cc)`)]} />
      {[25, 50, 75].map((k) => <View key={k} pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: `${k}%`, width: u(1), backgroundColor: A.void(0.55) }} />)}
      {empty && timer ? <Text style={[type.num('micro', '900'), { position: 'absolute', right: u(4), top: u(-1.5), textShadowColor: RAW.black, textShadowRadius: u(2) }]} numberOfLines={1}>{timer}</Text> : null}
    </View>
  );
}

/** A fine plus-mark grid: the texture under covers and sheets, barely there. Dollhouse: café floor tiles, just as quiet. */
export function MicroGrid({ opacity = 0.5, step = 22, color = T.lineHi }: { opacity?: number; step?: number; color?: string }) {
  if (DOLL) {
    return (
      <Svg pointerEvents="none" width="100%" height="100%" style={{ position: 'absolute', left: 0, top: 0, opacity: opacity * 0.065 }}>
        <Defs><Pattern id="utiles" width={44} height={44} patternUnits="userSpaceOnUse"><Path d="M0 0h22v22H0zM22 22h22v22H22z" fill={DP.cream} /></Pattern></Defs>
        <Rect width="100%" height="100%" fill="url(#utiles)" />
      </Svg>
    );
  }
  return (
    <Svg pointerEvents="none" width="100%" height="100%" style={{ position: 'absolute', left: 0, top: 0, opacity }}>
      <Defs>
        <Pattern id="ugrid" width={step} height={step} patternUnits="userSpaceOnUse">
          <Path d={`M${step / 2 - 2} ${step / 2}h4M${step / 2} ${step / 2 - 2}v4`} stroke={color} strokeWidth={0.8} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#ugrid)" />
    </Svg>
  );
}

/** Sheet header: kicker line, title, an optional right-hand cluster. */
export function SheetHead({ title, icon, kicker, right, paused }: { title: string; icon?: string; kicker?: string; right?: React.ReactNode; paused?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
      <View style={{ flex: 1, gap: u(5), minWidth: 0 }}>
        {kicker ? <Kicker>{kicker}</Kicker> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
          {icon ? <Icon e={icon} size="lg" color={DOLL ? T.amber : T.cyan} /> : null}
          <Text numberOfLines={1} style={[type.title('xl'), { flexShrink: 1 }]}>{title}</Text>
        </View>
        {paused ? <Paused /> : null}
      </View>
      {right}
    </View>
  );
}

/** A count drawn instead of written: `of` dots, the first `n` lit (decision 141). `pop`: the last lit one is new. */
export function Pips({ n, of, color = T.cyan, size = 7, gap = 4, square, pop }: { n: number; of: number; color?: string; size?: number; gap?: number; square?: boolean; pop?: boolean }) {
  return (
    <View accessible accessibilityLabel={t('{0} of {1}', n, of)} style={{ flexDirection: 'row', alignItems: 'center', gap: u(gap) }}>
      {Array.from({ length: of }, (_, i) => {
        const lit = i < n;
        return <View key={i} style={[{ width: u(size), height: u(size), borderRadius: u(square ? 1.5 : size / 2), backgroundColor: lit ? color : 'transparent', borderWidth: 1, borderColor: lit ? color : `${color}55` },
          lit ? { boxShadow: `0 0 6px ${color}88` } : null, pop && i === n - 1 ? { transform: [{ scale: 1.35 }] } : null]} />;
      })}
    </View>
  );
}
