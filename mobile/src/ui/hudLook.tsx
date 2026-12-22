// The in-game HUD's parts in the dollhouse look (STYLE.md, "HUD"): a moulded plum console with sunk wells, chunky keys that
// press in, and neon only where the city wants something. Everything here is used only while `dollhouse()` is on; the
// classic look never reads it. Colours come from the look's palette (src/survival/dollhouse/look.ts).
import type { ReactNode } from 'react';
import { Text, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path, Polygon } from 'react-native-svg';
import { PAL } from '../../../src/survival/dollhouse/look';
import { A, grad, mix, needTone, T, tint, type, u } from './theme';
import { Icon } from './Icon';
import { starPoints, starViews } from './debrief';

/** Corner sizes, in design points: the console, keys and tiles, small insets. */
export const HR = { plate: 14, key: 10, well: 8 } as const;

/** The console: the one surface that sits over the moving city. Solid, light on its top edge, dark at the foot. */
export const plate = (): ViewStyle => ({
  ...grad(`linear-gradient(180deg, ${mix(PAL.plum, PAL.plumMid, 0.55)} 0%, ${PAL.plum} 70%, ${mix(PAL.plum, PAL.ink, 0.35)} 100%)`),
  borderWidth: 1.5, borderColor: PAL.ink, borderRadius: u(HR.plate),
  boxShadow: `inset 0 ${u(1.5)}px 0 ${tint(PAL.steelLight, 0.34)}, 0 ${u(3)}px 0 ${PAL.ink}, 0 ${u(9)}px ${u(20)}px ${tint(PAL.ink, 0.5)}`,
});
/** Sunk into the console: tracks, readouts, a locked choice. */
export const well = (radius: number = HR.well): ViewStyle => ({
  backgroundColor: PAL.ink, borderRadius: u(radius),
  boxShadow: `inset 0 ${u(2)}px ${u(3)}px ${A.black(0.4)}, 0 1px 0 ${tint(PAL.steelLight, 0.22)}`,
});
export type KeyState = { hov?: boolean; down?: boolean; tone?: string; lit?: boolean };
/** A key you press: it stands proud on a dark foot and sinks into it. `lit` fills it with `tone`; `tone` alone only edges it. */
export const hudKey = ({ hov, down, tone, lit }: KeyState = {}, radius: number = HR.key): ViewStyle => {
  const top = lit && tone ? mix(tone, PAL.cream, 0.25) : mix(PAL.plumMid, PAL.plumLight, hov ? 0.85 : 0.5);
  const foot = lit && tone ? tone : mix(PAL.plumMid, PAL.plumLight, hov ? 0.3 : 0);
  const lip = lit && tone ? mix(tone, PAL.ink, 0.5) : PAL.ink;
  return {
    ...grad(`linear-gradient(180deg, ${top}, ${foot})`), borderRadius: u(radius), borderWidth: 1.5, borderColor: tone && !lit ? tone : lip,
    boxShadow: `inset 0 ${u(1.5)}px 0 ${tint(PAL.cream, lit ? 0.6 : 0.28)}, 0 ${u(down ? 1 : 3)}px 0 ${lip}`,
    transform: [{ translateY: u(down ? 2 : 0) }],
  };
};
/** The round plate an icon sits on. */
export const token = (size: number, tone?: string): ViewStyle => ({
  width: u(size), height: u(size), borderRadius: u(size / 2), alignItems: 'center', justifyContent: 'center', backgroundColor: PAL.ink,
  borderWidth: 1.5, borderColor: tone ?? PAL.plumLight, boxShadow: `inset 0 ${u(2)}px ${u(3)}px ${A.black(0.35)}`,
});

/** The thumb stick: a sunk plum dish, and a cream cap moulded like the city's trims. `held`: a thumb is on it. */
export const stickBase = (held: boolean): ViewStyle => ({
  ...grad(`radial-gradient(circle, ${tint(PAL.ink, held ? 0.7 : 0.5)} 40%, ${tint(PAL.plum, held ? 0.75 : 0.55)} 100%)`), borderColor: held ? PAL.plumLight : tint(PAL.plumLight, 0.7),
  boxShadow: `inset 0 ${u(3)}px ${u(6)}px ${tint(PAL.ink, 0.6)}, 0 ${u(3)}px 0 ${tint(PAL.ink, 0.6)}`,
});
export const stickCap = (): ViewStyle => ({
  ...grad(`radial-gradient(circle at 42% 32%, ${PAL.cream}, ${PAL.creamShade})`), borderWidth: 1.5, borderColor: PAL.ink, boxShadow: `inset 0 ${u(-2)}px 0 ${tint(PAL.woodDark, 0.35)}, 0 ${u(3)}px 0 ${PAL.ink}`,
});

/** A need as a fat glass tube growing out of its icon. Empty: the tube is danger red and counts down to the collapse. */
export function NeedTube({ icon, value, empty, timer }: { icon: string; value: number; empty: boolean; timer: string }) {
  const tone = empty ? T.danger : needTone(value);
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 }}>
      <View style={[token(26, tone), { zIndex: 1 }]}><Icon e={icon} size="md" color={tone} /></View>
      <View style={[well(8), { flex: 1, height: u(16), marginLeft: u(-7), padding: u(2.5), paddingLeft: u(8), overflow: 'hidden' }]}>
        <Fill k={empty ? 1 : value / 100} tone={tone} ticks />
        {empty ? <Text numberOfLines={1} style={[type.num('sm', '900'), { position: 'absolute', left: u(8), right: 0, top: 0, lineHeight: u(16), textAlign: 'center', color: PAL.cream, textShadowColor: PAL.ink, textShadowRadius: u(3) }]}>{timer}</Text> : null}
      </View>
    </View>
  );
}
/** The liquid in a tube: the tone, a gloss line along the top, quarter marks. */
export function Fill({ k, tone, ticks }: { k: number; tone: string; ticks?: boolean }) {
  return (
    <View style={{ flex: 1, alignSelf: 'stretch' }}>
      <Animated.View style={[{ height: '100%', width: `${Math.round(Math.max(0, Math.min(1, k)) * 100)}%`, borderRadius: u(6), overflow: 'hidden', transitionProperty: 'width', transitionDuration: 450 }, grad(`linear-gradient(180deg, ${mix(tone, PAL.cream, 0.3)} 0%, ${tone} 45%, ${mix(tone, PAL.ink, 0.28)} 100%)`)]}>
        <View style={{ position: 'absolute', left: u(3), right: u(3), top: u(1.5), height: u(2), borderRadius: u(1), backgroundColor: tint(PAL.cream, 0.55) }} />
      </Animated.View>
      {ticks ? [25, 50, 75].map((x) => <View key={x} pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: `${x}%`, width: u(1.5), backgroundColor: tint(PAL.ink, 0.45) }} />) : null}
    </View>
  );
}

/** Wanted stars as little sign lamps: soft plum moulds, lit in danger red. */
export function StarLamps({ wanted, size = 14 }: { wanted: number; size?: number }) {
  const pad = size * 0.3, box = size + pad * 2, pts = starPoints(size, 0.52);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {starViews(wanted).map((s, i) => (
        <Svg key={i} width={u(box)} height={u(box)} viewBox={`${-pad} ${-pad} ${box} ${box}`} style={{ marginHorizontal: u(-pad / 2) }}>
          {s.glow ? <Polygon points={pts} fill="none" stroke={T.danger} strokeWidth={size * 0.55} strokeOpacity={0.28} strokeLinejoin="round" /> : null}
          <Polygon points={pts} fill={s.lit ? T.danger : PAL.plumMid} stroke={s.lit ? T.danger : PAL.plumMid} strokeWidth={size * 0.2} strokeLinejoin="round" />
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
