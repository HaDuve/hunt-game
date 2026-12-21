// The game's icon set (UI pass). The glyph data lives in src/survival/icons.ts so the world draws the same icons;
// `Icon` turns a known emoji into its drawn glyph and falls back to the emoji for anything not drawn yet. `IconG` draws
// the same glyph inside an existing <Svg> (the city maps).
import { memo } from 'react';
import { Text, TextStyle, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { IC, Ic, T, icz, u, uiScale, useUiScale } from './theme';
import { GLYPHS, glyphOf, splitLead } from '../../../src/survival/icons';

export { GLYPHS, glyphOf, splitLead, IC };

/** One icon. `e` is an emoji the game uses or a glyph name. `size`: an icon token (IC), or a size worked out in design points;
 *  either way it scales with the Interface size setting. */
export const Icon = memo(function Icon({ e, size: token = 'lg', color = T.ink, weight = 1.8, style }: { e: string; size?: Ic | number; color?: string; weight?: number; style?: TextStyle }) {
  useUiScale(); // redraw when the setting changes (memo alone would keep the old size)
  const g = glyphOf(e);
  const size = u(icz(token));
  if (!g) return <Text style={[{ fontSize: size * 0.86, lineHeight: size, width: size, textAlign: 'center' }, style]}>{e}</Text>;
  return (
    <View style={[{ width: size, height: size }, style as never]} pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 24 24">
        {g.d ? <Path d={g.d} fill="none" stroke={color} strokeWidth={weight} strokeLinecap="square" strokeLinejoin="miter" /> : null}
        {g.f ? <Path d={g.f} fill={color} /> : null}
      </Svg>
    </View>
  );
});

/** The same glyph inside an <Svg>, centred on (x, y). */
export function IconG({ e, x, y, size, color = T.ink, weight = 1.8 }: { e: string; x: number; y: number; size: number; color?: string; weight?: number }) {
  const g = glyphOf(e);
  if (!g) return null;
  const k = size / 24;
  return (
    <G transform={`translate(${x - size / 2} ${y - size / 2}) scale(${k})`}>
      {g.d ? <Path d={g.d} fill="none" stroke={color} strokeWidth={weight} strokeLinecap="square" strokeLinejoin="miter" /> : null}
      {g.f ? <Path d={g.f} fill={color} /> : null}
    </G>
  );
}

/** Text that may start with an icon ("🚪 Backdoor"): draws the icon, then the words. The icon is 1.25× the text. */
export function IconText({ children, style, size, color, gap = 6 }: { children: string; style?: TextStyle; size?: Ic | number; color?: string; gap?: number }) {
  const { icon, text } = splitLead(children);
  // style.fontSize is in screen points already: back to design points for the icon.
  const fs = ((style?.fontSize as number | undefined) ?? u(13)) / uiScale();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(gap), flexShrink: 1, minWidth: 0 }}>
      {icon ? <Icon e={icon} size={size ?? Math.round(fs * 1.25)} color={color ?? (style?.color as string | undefined) ?? T.ink} /> : null}
      <Text style={[style, { flexShrink: 1 }]}>{text}</Text>
    </View>
  );
}
