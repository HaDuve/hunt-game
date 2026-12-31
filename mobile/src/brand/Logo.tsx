// The logo: Moth stands as the I of SURVIVE, between two red searchlights in the V's. The same in every language.
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { BRAND } from './colors';
import { LINE, STACK, type LogoShape } from './logoPaths';

/** How far the lights reach above the letters, and the board below and beside them, in the logo's own units. */
const UP = 330, PAD = 100;
const LINE_H = 1000;
export const logoShape = (lines: 1 | 2): LogoShape => (lines === 1 ? LINE : STACK);
/** The height of the letters when the logo is `width` wide. */
export const logoHeight = (width: number, lines: 1 | 2) => { const s = logoShape(lines); return (width * s.h) / s.w; };

/** `width` is the letters' width: lights and board stand out of the box, so a layout lines up with the letters.
 *  `tint`: one flat colour for everything, for the glitch. */
export function Logo({ width, lines = 2, tint }: { width: number; lines?: 1 | 2; tint?: string }) {
  const s = logoShape(lines), k = width / s.w;
  const beam = ([a, b]: [number, number]) => { const m = (a + b) / 2; return `M${m - 14} ${LINE_H * 0.7}L${m + 14} ${LINE_H * 0.7}L${b + 60} ${-UP}L${a - 60} ${-UP}Z`; };
  return (
    <View pointerEvents="none" style={{ width, height: s.h * k }}>
      <Svg width={(s.w + PAD * 2) * k} height={(s.h + UP + PAD * 1.5) * k} viewBox={`${-PAD} ${-UP} ${s.w + PAD * 2} ${s.h + UP + PAD * 1.5}`}
        style={{ position: 'absolute', left: -PAD * k, top: -UP * k }}>
        {tint ? <Path d={s.letters + s.fig} fill={tint} /> : (
          <>
            <Defs>
              <LinearGradient id="logoBeam" gradientUnits="userSpaceOnUse" x1={0} y1={LINE_H * 0.72} x2={0} y2={-UP}>
                <Stop offset={0} stopColor={BRAND.red} /><Stop offset={0.68} stopColor={BRAND.red} /><Stop offset={0.72} stopColor={BRAND.red} stopOpacity={0.8} /><Stop offset={1} stopColor={BRAND.red} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={s.letters + s.fig} transform="translate(0 44)" fill={BRAND.ink} stroke={BRAND.ink} strokeWidth={92} strokeLinejoin="round" />
            <Path d={s.letters} transform="translate(0 30)" fill={BRAND.edge} stroke={BRAND.edge} strokeWidth={30} strokeLinejoin="round" />
            {s.beams.map((b) => <Path key={b[0]} d={beam(b)} fill="url(#logoBeam)" />)}
            <Path d={s.letters} fill={BRAND.cream} />
            <Path d={s.fig} fill={BRAND.ink} stroke={BRAND.ink} strokeWidth={40} strokeLinejoin="round" />
            <Path d={s.fig} fill={BRAND.teal} />
            <Path d={s.lit} fill={BRAND.cyan} fillRule="evenodd" />
          </>
        )}
      </Svg>
    </View>
  );
}
