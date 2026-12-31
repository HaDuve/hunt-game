// The game's icon set (UI pass). The glyph data lives in src/survival/icons.ts so the world draws the same icons;
// `Icon` turns a known emoji into its drawn glyph and falls back to the emoji for anything not drawn yet. `IconG` draws
// the same glyph inside an existing <Svg> (the city maps).
//
// With the dollhouse look on, all of them draw the clay art (src/survival/dollhouse/iconArt.ts) instead. The art has its own
// colours, so `color` then only sets the state: a mid grey fades it, danger puts a red rim round it, and dark ink (on a
// bright button) keeps the one-colour glyph. Simple signs (chevrons, check, star…) still take `color` as it is.
import { memo, useId } from 'react';
import { Text, TextStyle, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { IC, Ic, T, icz, u, uiScale, useUiScale } from './theme';
import { GLYPHS, artOf, glyphOf, fadeOf, isDark, isSign, splitIcons, splitLead } from '../../../src/survival/icons';
import { CLAY_STOPS, EDGE, ROUND, TONE, clayRamp, type Layer } from '../../../src/survival/dollhouse/iconArt';
import { UI as PAL } from '../../../src/survival/brand';

export { GLYPHS, glyphOf, splitLead, IC };

/** The art's grid with room for the edge of the widest icons. */
const ART_BOX = '-0.4 -0.4 24.8 24.8';
const RIM = 1.6;
/** Colour needs a little more room than a line to read, so the art spills this far past the glyph's box. The layout doesn't move. */
const GROW = 1.2;
/** The clay art for `e` in `color`, or null when the plain glyph should draw: the look is off, or it is dark ink on a bright button. */
const clayFor = (e: string, color: string) => { const a = artOf(e); return a && (isSign(a) || !isDark(color) || !glyphOf(e)) ? a : null; };

/** The layers of one clay icon, inside an <Svg> or <G> on the 24-unit grid. Mirrors paintArt in icons.ts. */
function Clay({ art, color }: { art: Layer[]; color: string }) {
  const id = useId().replace(/\W/g, '');
  const sign = isSign(art), bare = sign && isDark(color), of = (c: string) => (c === TONE ? color : c);
  const ramped = bare ? [] : [...new Set(art.filter((l) => l.k === 'clay').map((l) => of(l.c)))].filter((c) => /^#[0-9a-f]{6}/i.test(c));
  const body = (c: string) => { const i = ramped.indexOf(c); return i < 0 ? c : `url(#${id}${i})`; };
  const pen = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <G opacity={sign ? 1 : fadeOf(color)}>
      {ramped.length ? <Defs>{ramped.map((c, i) => <LinearGradient key={c} id={`${id}${i}`} x1="0" y1="0" x2="0" y2="1">{clayRamp(c.slice(0, 7)).map((s, j) => <Stop key={j} offset={CLAY_STOPS[j]} stopColor={s} />)}</LinearGradient>)}</Defs> : null}
      {!sign && color === T.danger ? art.map((l, i) => (l.k === 'clay' || l.k === 'tube' ? <Path key={`r${i}`} d={l.d} {...pen} stroke={T.danger} strokeWidth={(l.w ?? ROUND) + EDGE + RIM} /> : null)) : null}
      {art.map(({ k, d, c, w = ROUND }, i) => {
        const paint = k === 'clay' ? body(of(c)) : of(c);
        if (k === 'flat') return <Path key={i} d={d} fill={paint} />;
        return (
          <G key={i}>
            {k !== 'line' && !bare ? <Path d={d} {...pen} stroke={PAL.ink} strokeWidth={w + EDGE} /> : null}
            <Path d={d} {...pen} fill={k === 'clay' ? paint : 'none'} stroke={paint} strokeWidth={w} />
          </G>
        );
      })}
    </G>
  );
}

/** One icon. `e` is an emoji the game uses or a glyph name. `size`: an icon token (IC), or a size worked out in design points;
 *  either way it scales with the Interface size setting. */
export const Icon = memo(function Icon({ e, size: token = 'lg', color = T.ink, weight = 1.8, mono, style }: { e: string; size?: Ic | number; color?: string; weight?: number; /** The one-colour glyph, for keys and settings: the clay art is for things in the city. */ mono?: boolean; style?: TextStyle }) {
  useUiScale(); // redraw when the setting changes (memo alone would keep the old size)
  const g = glyphOf(e), art = mono && g ? null : clayFor(e, color);
  const size = u(icz(token));
  const big = art && !isSign(art) ? size * GROW : size, spill = (size - big) / 2;
  if (art) return <View style={[{ width: size, height: size }, style as never]} pointerEvents="none"><Svg width={big} height={big} viewBox={ART_BOX} style={{ position: 'absolute', left: spill, top: spill }}><Clay art={art} color={color} /></Svg></View>;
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
  const g = glyphOf(e), art = clayFor(e, color);
  if (art && !isSign(art)) size *= GROW;
  if (art) return <G transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})`}><Clay art={art} color={color} /></G>;
  if (!g) return null;
  const k = size / 24;
  return (
    <G transform={`translate(${x - size / 2} ${y - size / 2}) scale(${k})`}>
      {g.d ? <Path d={g.d} fill="none" stroke={color} strokeWidth={weight} strokeLinecap="square" strokeLinejoin="miter" /> : null}
      {g.f ? <Path d={g.f} fill={color} /> : null}
    </G>
  );
}

/** Words with icons among them ("a 🛏️ shelter"): each known emoji becomes its drawn icon, in line. Children for a <Text>. */
export function inlineIcons(text: string, size: number, color?: string) {
  const parts = splitIcons(text);
  if (parts.length === 1 && parts[0].text !== undefined) return text;
  return parts.map((p, i) => (p.icon ? <Icon key={i} e={p.icon} size={size} color={color} style={INLINE} /> : p.text));
}
const INLINE = { display: 'inline-flex', verticalAlign: 'text-bottom' } as unknown as TextStyle;

/** Text that may start with an icon ("🚪 Backdoor"): draws the icon, then the words. The icon is 1.25× the text. */
export function IconText({ children, style, size, color, gap = 6 }: { children: string; style?: TextStyle; size?: Ic | number; color?: string; gap?: number }) {
  const { icon, text } = splitLead(children);
  // style.fontSize is in screen points already: back to design points for the icon.
  const fs = ((style?.fontSize as number | undefined) ?? u(13)) / uiScale();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(gap), flexShrink: 1, minWidth: 0 }}>
      {icon ? <Icon e={icon} size={size ?? Math.round(fs * 1.25)} color={color ?? (style?.color as string | undefined) ?? T.ink} /> : null}
      <Text style={[style, { flexShrink: 1 }]}>{inlineIcons(text, Math.round(fs * 1.25), color)}</Text>
    </View>
  );
}
