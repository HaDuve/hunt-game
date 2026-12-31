// The curtain while a district is still being built (worldLoad.ts): the poster's red with that district's own skyline, its name, how far
// it is and a line worth reading. It comes only when there is a wait worth a word; most districts are ready before you get there.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { BRAND } from '../brand/colors';
import { Bar } from '../brand/Bar';
import { loadingLine } from '../game/guide';
import { CITY } from '../../../src/survival/city';
import { Icon } from './Icon';
import { SKYLINE, skyline } from './skyline';
import { u, word, font } from './theme';
import { useGame } from './useGame';

const IN_MS = 140, OUT_MS = 320;
const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

/** `width`, `height`: design points. */
export function WorldWait({ width, height }: { width: number; height: number }) {
  const now = useGame((x) => (x.world.wait?.shown != null ? { d: x.world.wait.d, k: Math.round(x.world.wait.k * 50) / 50, bare: x.screen === 'title', tip: (x.world.wait.since % 997) / 997 } : null));
  // The last state stays for the fade out.
  const still = useReducedMotion(), [last, setLast] = useState(now), gone = !now;
  if (now && (now.d !== last?.d || now.k !== last.k || now.bare !== last.bare || now.tip !== last.tip)) setLast(now);
  useEffect(() => { if (!gone) return; const id = setTimeout(() => setLast(null), OUT_MS + 40); return () => clearTimeout(id); }, [gone]);
  const m = now ?? last;
  if (!m) return null;
  const c = CITY[m.d], low = height < 480, ground = Math.round(low ? height * 0.42 : height * 0.36), barW = Math.min(300, width * 0.72);
  // The skyline fills the width; a wide window sees less of its height.
  const sw = Math.max(width, 560), sh = Math.min(sw * (SKYLINE.h / SKYLINE.w), (height - ground) * 0.72), sky = skyline(m.d);
  return (
    <Animated.View accessibilityRole="progressbar" accessibilityLabel={c.name} accessibilityValue={{ min: 0, max: 100, now: Math.round(m.k * 100) }} accessibilityLiveRegion="polite" pointerEvents={now ? 'auto' : 'none'}
      style={[fill, { backgroundColor: BRAND.red, overflow: 'hidden', opacity: now ? 1 : 0 },
        { animationName: { from: { opacity: 0 }, to: { opacity: 1 } }, animationDuration: `${IN_MS}ms`, transitionProperty: 'opacity', transitionDuration: `${OUT_MS}ms` } as never]}>
      <View style={{ position: 'absolute', left: u((width - sw) / 2), bottom: u(ground - 1), width: u(sw), height: u(sh) }}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${SKYLINE.w} ${SKYLINE.h}`} preserveAspectRatio="none">
          <Path d={sky.d} fill={BRAND.deep} />
          {sky.lit.map(([x, y]) => <Rect key={`${x},${y}`} x={x} y={y} width={3} height={4.5} fill={BRAND.bone} />)}
        </Svg>
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: u(ground), backgroundColor: BRAND.ink, alignItems: 'center', paddingTop: u(low ? 16 : 30), paddingHorizontal: u(20) }}>
        {m.bare ? null : <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
            <Icon e={c.icon} size="xl" color={BRAND.red} />
            <Text numberOfLines={1} adjustsFontSizeToFit style={word('xxl', '800', { color: BRAND.bone, flexShrink: 1 })}>{c.name}</Text>
          </View>
          <View style={{ marginTop: u(low ? 12 : 20), marginBottom: u(low ? 8 : 16) }}><Bar k={Math.max(0.02, m.k)} width={u(barW)} still={still} /></View>
          <Text style={font('lg', '600', { color: BRAND.bone, textAlign: 'center', maxWidth: u(360) })}>{loadingLine(m.tip)}</Text>
        </>}
      </View>
    </Animated.View>
  );
}
