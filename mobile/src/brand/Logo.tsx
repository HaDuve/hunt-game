// The logo: Moth stands as the I of SURVIVE, between two searchlights in the V's. Flat colours only. The same in every language.
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BRAND } from './colors';
import { LINE, MOTH, STACK, type LogoShape } from './logoPaths';

/** How far the lights reach above the letters, and the outline below and beside them, in the logo's own units. */
const UP = 300, PAD = 60, DOWN = 110;
export const logoShape = (lines: 1 | 2): LogoShape => (lines === 1 ? LINE : STACK);
/** The height of the letters when the logo is `width` wide. */
export const logoHeight = (width: number, lines: 1 | 2) => { const s = logoShape(lines); return (width * s.h) / s.w; };
const FIG = Object.values(MOTH).join('');

/** What it stands on. On the brand's red her coat is ink; on ink it is red; `board` has an ink outline, to stand on the game. */
export type Ground = 'red' | 'ink' | 'board';
/** `width` is the letters' width: lights and outline stand out of the box, so a layout lines up with the letters.
 *  `tint`: one flat colour for everything, for the glitch. */
export function Logo({ width, lines = 2, ground = 'board', tint }: { width: number; lines?: 1 | 2; ground?: Ground; tint?: string }) {
  const s = logoShape(lines), k = width / s.w, red = ground === 'red';
  const beam = ([a, b]: [number, number]) => { const m = (a + b) / 2; return `M${m - 16} 700L${m + 16} 700L${b + 70} ${-UP}L${a - 70} ${-UP}Z`; };
  const outline = { d: s.letters + FIG, fill: BRAND.ink, stroke: BRAND.ink, strokeWidth: 84, strokeLinejoin: 'round' } as const;
  return (
    <View pointerEvents="none" style={{ width, height: s.h * k }}>
      <Svg width={(s.w + PAD * 2) * k} height={(s.h + UP + DOWN) * k} viewBox={`${-PAD} ${-UP} ${s.w + PAD * 2} ${s.h + UP + DOWN}`}
        style={{ position: 'absolute', left: -PAD * k, top: -UP * k }}>
        {tint ? <Path d={s.letters + FIG} fill={tint} /> : (
          <>
            {ground === 'board' ? <><Path {...outline} /><Path {...outline} transform="translate(0 52)" /></> : null}
            {s.beams.map((b) => <Path key={b[0]} d={beam(b)} fill={red ? BRAND.deep : BRAND.red} />)}
            <Path d={s.letters} fill={BRAND.bone} />
            <Path d={MOTH.back} fill={red ? BRAND.ink : BRAND.teal} />
            <Path d={MOTH.legs} fill={red ? BRAND.ink : BRAND.boots} />
            <Path d={MOTH.coat} fill={red ? BRAND.ink : BRAND.red} />
            <Path d={MOTH.line} fill={red ? BRAND.teal : BRAND.ink} />
            <Path d={MOTH.face} fill={BRAND.bone} />
            <Path d={MOTH.shade} fill={BRAND.red} />
            <Path d={MOTH.hair} fill={BRAND.teal} />
          </>
        )}
      </Svg>
    </View>
  );
}
