// The in-game HUD's parts in the dollhouse look (STYLE.md, "HUD"): a moulded plum console with sunk wells, chunky keys that
// press in, and neon only where the city wants something. The console and its parts serve the classic look too, in its own
// surfaces. Colours come from the look's palette (src/survival/dollhouse/look.ts).
import { useEffect, type ReactNode } from 'react';
import { Text, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';
import { PAL } from '../../../src/survival/dollhouse/look';
import { A, glass, grad, keycap, mix, r, T, tint, type, u, wellBox } from './theme';
import { clayPlate } from './kit';
import { blink } from './anim';
import { HIDDEN_TONE, NEED_LOW, type Hidden, type NeedOut } from './readouts';
import { Icon } from './Icon';
import { starPoints, starViews } from './debrief';

/** Corner sizes, in design points: keys and tiles, small insets. */
export const HR = { key: r.sm, well: 10 } as const;

/** The inside of a console plate. */
export const consolePad = () => ({ paddingTop: u(7), paddingBottom: u(8), paddingHorizontal: u(9), gap: u(6) });
/** The console: the one surface that sits over the moving city. */
export const plate = (): ViewStyle => ({ ...glass, borderRadius: u(r.md) });
/** Sunk into the console: tracks, readouts, a locked choice. */
export const well = (radius: number = HR.well): ViewStyle => ({ ...wellBox, borderRadius: u(radius) });
export type KeyState = { hov?: boolean; down?: boolean; tone?: string; lit?: boolean };
/** A key you press. `lit` moulds it in `tone` (something waits for you); `tone` alone colours its edge, without a glow. */
export const hudKey = ({ hov, down, tone, lit }: KeyState = {}, radius: number = HR.key): ViewStyle => ({
  ...(lit && tone ? clayPlate(tone, hov, down) : keycap({ hovered: hov, pressed: down })), ...(tone && !lit ? { borderColor: tone } : null), borderRadius: u(radius), transform: [{ translateY: u(down ? 1.5 : 0) }],
});
/** The round plate an icon sits on. */
export const token = (size: number, tone?: string): ViewStyle => ({
  width: u(size), height: u(size), borderRadius: u(size / 2), alignItems: 'center', justifyContent: 'center', backgroundColor: T.bg,
  borderWidth: 1.5, borderColor: tone ?? T.lineHi, boxShadow: `inset 0 ${u(2)}px ${u(3)}px ${A.black(0.35)}`,
});

/** The thumb stick: a sunk plum dish, and a cream cap moulded like the city's trims. `held`: a thumb is on it. */
export const stickBase = (held: boolean): ViewStyle => ({
  ...grad(`radial-gradient(circle, ${tint(PAL.ink, held ? 0.7 : 0.5)} 40%, ${tint(PAL.plum, held ? 0.75 : 0.55)} 100%)`), borderColor: held ? PAL.plumLight : tint(PAL.plumLight, 0.7),
  boxShadow: `inset 0 ${u(3)}px ${u(6)}px ${tint(PAL.ink, 0.6)}, 0 ${u(3)}px 0 ${tint(PAL.ink, 0.6)}`,
});
export const stickCap = (): ViewStyle => ({
  ...grad(`radial-gradient(circle at 42% 32%, ${PAL.cream}, ${PAL.creamShade})`), borderWidth: 1.5, borderColor: PAL.ink, boxShadow: `inset 0 ${u(-2)}px 0 ${tint(PAL.woodDark, 0.35)}, 0 ${u(3)}px 0 ${PAL.ink}`,
});

const ACircle = Animated.createAnimatedComponent(Circle);
const RING = 28, RW = 3, RR = (RING - RW) / 2, RL = 2 * Math.PI * RR;
/** The plate under a need's icon, with its edge as the gauge: `k` of it lit from the top clockwise, the rest a faint track. */
export function NeedRing({ k, tone, size = RING }: { k: number; tone: string; size?: number }) {
  const at = useSharedValue(k);
  useEffect(() => { at.value = withTiming(k, { duration: 450 }); }, [at, k]);
  const lit = useAnimatedProps(() => ({ strokeDashoffset: RL * (1 - at.value) }));
  return (
    <Svg pointerEvents="none" width={u(size)} height={u(size)} viewBox={`0 0 ${RING} ${RING}`} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Circle cx={RING / 2} cy={RING / 2} r={RR} fill={T.bg} stroke={tone} strokeOpacity={0.25} strokeWidth={RW} />
      <ACircle animatedProps={lit} cx={RING / 2} cy={RING / 2} r={RR} fill="none" stroke={tone} strokeWidth={RW} strokeDasharray={`${RL} ${RL}`} transform={`rotate(-90 ${RING / 2} ${RING / 2})`} />
    </Svg>
  );
}
/** A need: the ring round its icon is how much is left, in the colour of how urgent it is. At or below `NEED_LOW` a glass
 *  tube grows out of it. Empty: the tube is steady danger red with the time you have left in ink, and only the glow round it pulses. */
export function NeedGauge({ n }: { n: NeedOut }) {
  const tone = n.tone;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minWidth: 0 }}>
      <View style={{ width: u(RING), height: u(RING), alignItems: 'center', justifyContent: 'center', zIndex: 1 }}>
        <NeedRing k={n.v / 100} tone={tone} /><Icon e={n.icon} size="md" color={tone} />
      </View>
      {n.v > NEED_LOW ? null : <View style={{ flex: 1, marginLeft: u(-7) }}>
        {n.left ? <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: u(8), boxShadow: `0 0 ${u(12)}px ${u(2)}px ${T.danger}` }, blink(900, 0.3)]} /> : null}
        <View style={[well(8), { height: u(18), padding: u(2.5), paddingLeft: u(8), overflow: 'hidden' }]}>
          <Fill k={n.left ? 1 : n.v / 100} tone={tone} ticks={!n.left} to={n.to === undefined ? undefined : n.to / 100} />
          {n.left ? <View style={{ position: 'absolute', left: u(6), right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><Text numberOfLines={1} style={[type.num('md', '900'), { color: T.bg }]}>{n.left}</Text></View> : null}
        </View>
      </View>}
    </View>
  );
}
/** Your outfit, and in its ring whether you are hidden (readouts.ts `Hidden`): red known, cream nothing to act, amber you
 *  could act here, mint and glowing while you do. An hourglass at the corner: they have seen this act at this place. */
export function OutfitBadge({ icon, state, size = 36 }: { icon: string; state: Hidden; size?: number }) {
  const tone = HIDDEN_TONE[state], lit = state === 'in' || state === 'known';
  return (
    <View style={[token(size, tone), { borderWidth: 2.5 }, lit ? { boxShadow: `0 0 ${u(10)}px ${tone}` } : null]}>
      <Icon e={icon} size={Math.round(size * 0.6)} color={tone} />
      {state === 'stale' ? <View style={{ position: 'absolute', right: u(-5), bottom: u(-4) }}><Icon e="hourglass" size="md" color={T.amber} /></View> : null}
    </View>
  );
}
/** The liquid in a tube: the tone, a gloss line along the top, quarter marks. */
export function Fill({ k, tone, ticks, to }: { k: number; tone: string; ticks?: boolean; to?: number }) {
  return (
    <View style={{ flex: 1, alignSelf: 'stretch' }}>
      <Animated.View style={[{ height: '100%', width: `${Math.round(Math.max(0, Math.min(1, k)) * 100)}%`, borderRadius: u(6), overflow: 'hidden', transitionProperty: 'width', transitionDuration: 450 }, grad(`linear-gradient(180deg, ${mix(tone, PAL.cream, 0.3)} 0%, ${tone} 45%, ${mix(tone, PAL.ink, 0.28)} 100%)`)]}>
        <View style={{ position: 'absolute', left: u(3), right: u(3), top: u(1.5), height: u(2), borderRadius: u(1), backgroundColor: tint(PAL.cream, 0.55) }} />
      </Animated.View>
      {to !== undefined && to > k ? <View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: `${Math.round(k * 100)}%`, width: `${Math.round((to - k) * 100)}%`, borderRadius: u(6), borderWidth: 1, borderColor: T.mint }, grad(`repeating-linear-gradient(115deg, ${tint(T.mint, 0.7)} 0px, ${tint(T.mint, 0.7)} 4px, ${tint(T.mint, 0.2)} 4px, ${tint(T.mint, 0.2)} 8px)`)]} /> : null}
      {ticks ? [25, 50, 75].map((x) => <View key={x} pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: `${x}%`, width: u(1.5), backgroundColor: tint(PAL.ink, 0.45) }} />) : null}
    </View>
  );
}

/** Wanted stars as little sign lamps: soft plum moulds, lit in danger red. `next`: the step on the mark would
 *  light one more, shown as a red rim. */
export function StarLamps({ wanted, size = 14, next }: { wanted: number; size?: number; next?: boolean }) {
  const pad = size * 0.3, box = size + pad * 2, pts = starPoints(size, 0.52);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {starViews(wanted).map((s, i) => (
        <Svg key={i} width={u(box)} height={u(box)} viewBox={`${-pad} ${-pad} ${box} ${box}`} style={{ marginHorizontal: u(-pad / 2) }}>
          {s.glow ? <Polygon points={pts} fill="none" stroke={T.danger} strokeWidth={size * 0.55} strokeOpacity={0.28} strokeLinejoin="round" /> : null}
          <Polygon points={pts} fill={s.lit ? T.danger : PAL.plumMid} stroke={s.lit || (next && i === wanted) ? T.danger : PAL.plumMid} strokeWidth={size * 0.2} strokeLinejoin="round" />
          {s.lit ? <Path d={`M${size * 0.38} ${size * 0.36}L${size * 0.5} ${size * 0.12}`} stroke={T.dangerPale} strokeWidth={size * 0.12} strokeLinecap="round" /> : null}
        </Svg>
      ))}
    </View>
  );
}

/** A readout on the console's sign board. `glow`: the whole cell lights in that colour (a ping about to land). */
export function Cell({ children, glow, last, slim }: { children: ReactNode; glow?: string; last?: boolean; slim?: boolean }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: u(3), height: u(28), paddingHorizontal: u(slim ? 4 : 6) },
      last ? null : { borderRightWidth: 1.5, borderRightColor: PAL.plum },
      glow ? { backgroundColor: glow, borderRadius: u(HR.well - 2), boxShadow: `0 0 ${u(12)}px ${tint(glow, 0.6)}` } : null]}>
      {children}
    </View>
  );
}
