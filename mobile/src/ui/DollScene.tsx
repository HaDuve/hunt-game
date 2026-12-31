// What stands behind the cover screens (STYLE.md, "Menus"): the poster's city, cut from flat paper. Hunters stand on red, you on
// teal, the night on ink; a row of roofs, two searchlights, a few lit windows, rain. No gradients and no glow, never louder than the
// cards in front. Decoration only: no touches, no words.
import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { BRAND } from '../brand/colors';
import { CITY } from '../../../src/survival/city';
import { SKYLINE, skyline, type Skyline } from './skyline';
import { A, DP, T, mix, useViewport } from './theme';

const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;
const rnd = (n: number) => { const h = Math.sin(n * 91.7) * 43758.5453; return h - Math.floor(h); };

/** A lamp string sagging from (0, y) to (w, y): wire and bulbs, each with its own glow. */
function Lamps({ w, y, sag = 26, n = 9 }: { w: number; y: number; sag?: number; n?: number }) {
  return (
    <G>
      <Path d={`M-4 ${y} Q${w / 2} ${y + sag * 2} ${w + 4} ${y}`} stroke={DP.plumLight} strokeWidth={1.6} fill="none" />
      {Array.from({ length: n }, (_, i) => {
        const k = (i + 0.5) / n, x = k * w, by = y + sag * 4 * k * (1 - k);
        return <G key={i}><Circle cx={x} cy={by + 7} r={17} fill="url(#dlBulb)" /><Rect x={x - 2} y={by - 1} width={4} height={4} rx={1} fill={DP.plumMid} /><Ellipse cx={x} cy={by + 6.5} rx={3.6} ry={4.6} fill={DP.bulb} /></G>;
      })}
    </G>
  );
}
function Plant({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${s})`}>
      <Circle cx={-11} cy={-32} r={11} fill={DP.leafDark} /><Circle cx={10} cy={-34} r={12} fill={DP.leaf} /><Circle cx={-1} cy={-44} r={13} fill={DP.leaf} /><Circle cx={-4} cy={-48} r={6} fill={DP.leafLight} opacity={0.7} />
      <Path d="M-13 -24 H13 L10 0 H-10 Z" fill={DP.clay} /><Rect x={-15} y={-27} width={30} height={7} rx={3} fill={mix(DP.clay, DP.cream, 0.25)} />
    </G>
  );
}
/** One terraced house, its foot on `base`: plaster in a neighbourly colour, cream cornice, some rooms lit, a shop or a front door
 *  at street level. */
function House({ x, w, floors, base, c, i }: { x: number; w: number; floors: number; base: number; c: string; i: number }) {
  const F = 62, G0 = 78, h = G0 + floors * F + 14, cols = Math.max(2, Math.round(w / 52)), gap = w / cols, wall = mix(c, DP.plum, 0.5), top = base - h, trim = mix(DP.cream, DP.plum, 0.34), shop = i % 2 === 0, sy = base - G0 + 12;
  return (
    <G>
      {i % 4 === 0 ? <G><Rect x={x + w * 0.62} y={top - 32} width={24} height={34} rx={5} fill={DP.plumMid} /><Rect x={x + w * 0.62 - 3} y={top - 34} width={30} height={8} rx={4} fill={DP.plumLight} /></G> : null}
      {i % 4 === 1 ? <G><Path d={`M${x + w * 0.3} ${top} v-44`} stroke={DP.plumLight} strokeWidth={3.4} strokeLinecap="round" /><Path d={`M${x + w * 0.3 - 11} ${top - 34} h22 M${x + w * 0.3 - 7} ${top - 24} h14`} stroke={DP.plumLight} strokeWidth={2.8} strokeLinecap="round" /><Circle cx={x + w * 0.3} cy={top - 46} r={3.6} fill={T.magenta} /></G> : null}
      {i % 4 === 2 ? <G><Plant x={x + w * 0.3} y={top + 1} s={0.8} /><Plant x={x + w * 0.3 + 30} y={top + 1} s={0.55} /></G> : null}
      {i % 4 === 3 ? <G><Path d={`M${x + 18} ${top} v-30 M${x + w - 18} ${top} v-30`} stroke={DP.woodDark} strokeWidth={4} strokeLinecap="round" /><Path d={`M${x + 18} ${top - 28} Q${x + w / 2} ${top - 18} ${x + w - 18} ${top - 28}`} stroke={DP.plumLight} strokeWidth={1.6} fill="none" />{[DP.tealLight, DP.woodLight, DP.creamShade].map((k, n) => <Path key={n} d={`M${x + w * (0.3 + n * 0.17)} ${top - 24} h13 v17 q-6.5 4 -13 0 z`} fill={k} opacity={0.8} />)}</G> : null}
      <Rect x={x + 1} y={top} width={w - 2} height={h} rx={6} fill={wall} />
      <Rect x={x + 1} y={top + 8} width={8} height={h - 8} fill={A.white(0.05)} /><Rect x={x + w - 11} y={top + 8} width={10} height={h - 8} fill={A.black(0.14)} />
      <Rect x={x - 4} y={top - 5} width={w + 8} height={15} rx={6} fill={trim} /><Rect x={x - 2} y={top - 5} width={w + 4} height={4.5} rx={2.2} fill={mix(DP.cream, DP.plum, 0.1)} />
      {Array.from({ length: floors * cols }, (_, k) => {
        const lit = rnd(i * 31 + k * 7) < 0.45, wx = x + (k % cols + 0.5) * gap - 13, wy = top + 24 + Math.floor(k / cols) * F;
        return (
          <G key={k}>
            {lit ? <Rect x={wx - 11} y={wy - 11} width={48} height={58} rx={18} fill={DP.room} opacity={0.15} /> : null}
            <Rect x={wx - 3} y={wy - 3} width={32} height={41} rx={6} fill={trim} />
            <Rect x={wx} y={wy} width={26} height={35} rx={4} fill={lit ? 'url(#dlRoom)' : DP.glassDark} />
            {lit && k % 3 === 0 ? <Path d={`M${wx + 3} ${wy + 35} q0 -13 6 -13 a5 5 0 1 1 5 0 q6 0 6 13 z`} fill={DP.plum} opacity={0.8} /> : lit ? <Path d={`M${wx} ${wy + 2} q9 12 0 28 z M${wx + 26} ${wy + 2} q-9 12 0 28 z`} fill={mix(c, DP.cream, 0.35)} opacity={0.85} /> : <Path d={`M${wx + 4} ${wy + 25} L${wx + 17} ${wy + 5} h5 L${wx + 9} ${wy + 25} z`} fill={A.white(0.09)} />}
            <Path d={`M${wx + 13} ${wy} v35`} stroke={trim} strokeWidth={2.6} />
            <Rect x={wx - 6} y={wy + 36} width={38} height={6.5} rx={3} fill={mix(DP.cream, DP.plum, 0.2)} />
            {k % 5 === 1 ? <G>{[0, 1, 2].map((q) => <Circle key={q} cx={wx + 3 + q * 10} cy={wy + 34} r={5.4} fill={q % 2 ? DP.leafLight : DP.leaf} />)}</G> : null}
          </G>
        );
      })}
      {shop ? (
        <G>
          <Rect x={x + 10} y={sy} width={w - 20} height={G0 - 12} rx={5} fill={DP.tealDark} />
          <Rect x={x + 5} y={sy + 10} width={w * 0.62} height={50} rx={14} fill={DP.room} opacity={0.18} />
          <Rect x={x + 16} y={sy + 20} width={w * 0.5} height={34} rx={4} fill="url(#dlRoom)" />
          {[0, 1, 2, 3].map((q) => <Rect key={q} x={x + 21 + q * w * 0.115} y={sy + 42 - (q % 2) * 5} width={w * 0.075} height={12 + (q % 2) * 5} rx={3} fill={[DP.clay, DP.cream, DP.tealLight, DP.wood][q]} />)}
          <Rect x={x + w * 0.5 + 24} y={sy + 20} width={w * 0.5 - 40} height={G0 - 32} rx={4} fill={DP.woodDark} /><Rect x={x + w * 0.5 + 28} y={sy + 25} width={w * 0.5 - 48} height={20} rx={3} fill="url(#dlRoom)" />
          {Array.from({ length: 7 }, (_, q) => { const s = (w - 12) / 7; return <Path key={q} d={`M${x + 6 + q * s} ${sy - 4} h${s} v17 a${s / 2} 7 0 0 1 ${-s} 0 z`} fill={q % 2 ? mix(DP.cream, DP.plum, 0.12) : mix(PLASTER[(i + 3) % PLASTER.length], DP.plum, 0.15)} />; })}
        </G>
      ) : (
        <G>
          <Rect x={x + w / 2 - 20} y={base - 60} width={40} height={60} rx={7} fill={trim} /><Rect x={x + w / 2 - 15} y={base - 55} width={30} height={55} rx={4} fill={DP.woodDark} /><Rect x={x + w / 2 - 10} y={base - 49} width={20} height={16} rx={3} fill="url(#dlRoom)" /><Circle cx={x + w / 2 + 9} cy={base - 24} r={2.4} fill={DP.bulb} />
          <Rect x={x + w / 2 - 26} y={base - 6} width={52} height={7} rx={3} fill={DP.steel} /><Plant x={x + w / 2 - 40} y={base} s={0.62} />
        </G>
      )}
    </G>
  );
}
/** House colours. Clay leans to terracotta here: on a whole wall it would come too close to the danger red. */
const PLASTER = [mix(DP.clay, DP.woodLight, 0.55), DP.teal, DP.woodLight, DP.plumLight, DP.leaf, DP.steel] as const;

/** The ground, the lights on it, the far roofs and the near ones, per screen. */
const LOOK = {
  street: { sky: mix(BRAND.deep, BRAND.ink, 0.8), light: mix(BRAND.deep, BRAND.ink, 0.66), far: mix(BRAND.deep, BRAND.ink, 0.5) },
  room: { sky: mix(BRAND.teal, BRAND.ink, 0.76), light: mix(BRAND.teal, BRAND.ink, 0.66), far: mix(BRAND.teal, BRAND.ink, 0.54) },
  office: { sky: mix(BRAND.deep, BRAND.ink, 0.5), light: mix(BRAND.deep, BRAND.ink, 0.4), far: mix(BRAND.deep, BRAND.ink, 0.62) },
} as const;
/** Two districts whose roofs make a good edge: a jagged one far away, a low one in front. */
const FAR = 1, NEAR = 0;

/** `street`: the city at night (slots, debrief, spoils). `room`: your side of it (loadout). `office`: the hunters' (the threat).
 *  `dim`: how far the scenery steps back, 0..1. */
export const DollScene = memo(function DollScene({ kind, dim = 0.45 }: { kind: 'street' | 'room' | 'office'; dim?: number }) {
  const { width: W, height: H } = useViewport(), c = LOOK[kind], far = skyline(FAR % CITY.length), near = skyline(NEAR);
  const low = kind === 'office'; // the chain of command fills that screen: its roofs stay below the names
  // The roofs keep their shape: a wide window repeats them instead of pulling them apart.
  const row = (sky: Skyline, w: number, base: number, fill: string, lit: number, key: string) => Array.from({ length: Math.ceil(W / w) + 1 }, (_, i) => {
    const k = w / SKYLINE.w, tall = k * 1.5;
    return (
      <G key={`${key}${i}`} transform={`translate(${(i - 0.35) * w} ${base - SKYLINE.h * tall}) scale(${k} ${tall})`}>
        <Path d={sky.d} fill={fill} />
        {sky.lit.filter((_, n) => n % 3 === 0).map(([x, y]) => <Rect key={`${x},${y}`} x={x} y={y} width={3.4} height={3.4} fill={BRAND.bone} opacity={lit} />)}
      </G>
    );
  });
  const beam = (x: number, lean: number) => `M${x - 5} ${H} L${x + 5} ${H} L${x + lean + W * 0.12 + 46} -10 L${x + lean - W * 0.12 - 46} -10 Z`;
  return (
    <View pointerEvents="none" style={[fill, { backgroundColor: c.sky, overflow: 'hidden' }]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <Path d={beam(W * 0.28, -W * 0.1)} fill={c.light} /><Path d={beam(W * 0.74, W * 0.1)} fill={c.light} />
        {Array.from({ length: Math.round(W / 26) }, (_, i) => { const x = rnd(i + 7) * W, y = rnd(i + 40) * H * 0.7, l = 16 + rnd(i + 90) * 26; return <Path key={i} d={`M${x} ${y} l${-l * 0.22} ${l}`} stroke={c.far} strokeWidth={1.4} />; })}
        {row(far, 460, H + (low ? 50 : -40), c.far, low ? 0 : 0.55, 'f')}
        {row(near, 620, H + (low ? 170 : 70), BRAND.ink, 0.8, 'n')}
        <Rect width={W} height={H} fill={BRAND.ink} opacity={dim * 0.4} />
      </Svg>
    </View>
  );
});

/** The street outside a lit window, `w` × `h`: what somebody in front of it has behind them (About). Its houses are half size. */
export const StreetWindow = memo(function StreetWindow({ w, h }: { w: number; h: number }) {
  const S = 0.5, W = w / S, base = h / S - 6, more = Math.max(0, Math.round((h - 220) / 62)); // a taller window, taller houses
  return (
    <Svg pointerEvents="none" width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id="dwSky" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={DP.plum} /><Stop offset="0.55" stopColor={mix(DP.plumLight, DP.clay, 0.3)} /><Stop offset="1" stopColor={mix(DP.room, DP.clay, 0.25)} /></LinearGradient>
        <LinearGradient id="dlRoom" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={DP.bulb} /><Stop offset="1" stopColor={DP.room} /></LinearGradient>
        <RadialGradient id="dlBulb"><Stop offset="0" stopColor={DP.bulb} stopOpacity={0.55} /><Stop offset="1" stopColor={DP.room} stopOpacity={0} /></RadialGradient>
      </Defs>
      <Rect width={w} height={h} fill="url(#dwSky)" />
      {Array.from({ length: 14 }, (_, i) => <Circle key={i} cx={rnd(i) * w} cy={rnd(i + 50) * h * 0.35} r={0.7 + rnd(i + 9) * 0.6} fill={DP.cream} opacity={0.6} />)}
      <G transform={`scale(${S})`}>
        {[[-14, 0.27, 2, 0], [0.25, 0.25, 1, 3], [0.5, 0.26, 1, 2], [0.76, 0.28, 2, 5]].map(([x, k, floors, i]) => <House key={i} x={Math.abs(x) < 1 ? x * W : x} w={k * W} floors={floors + more} base={base} c={PLASTER[i]} i={i} />)}
      </G>
      <Lamps w={w} y={8} sag={12} n={7} />
      <Rect width={w} height={h} fill={DP.ink} opacity={0.16} />
    </Svg>
  );
});
/** The sill in front of them: a wooden board with a plant and a mug. 34 high; the plant stands higher. */
export const WindowSill = memo(function WindowSill({ w }: { w: number }) {
  return (
    <Svg pointerEvents="none" width="100%" height="100%" viewBox={`0 0 ${w} 70`}>
      <Plant x={32} y={54} s={0.9} />
      <G transform={`translate(${w - 46} 30)`}>
        <Path d="M6 -8 q5 -6 0 -12 M15 -8 q5 -6 0 -12" stroke={A.cream(0.45)} strokeWidth={2.4} fill="none" strokeLinecap="round" />
        <Path d="M22 4 q12 0 0 13" stroke={DP.tealDark} strokeWidth={4.5} fill="none" /><Rect x={-2} width={25} height={24} rx={5} fill={DP.tealLight} /><Rect x={-2} width={25} height={6} rx={3} fill={DP.woodDark} />
      </G>
      <Rect x={0} y={52} width={w} height={18} rx={6} fill={DP.wood} /><Rect x={0} y={52} width={w} height={5} rx={2.5} fill={DP.woodLight} /><Rect x={0} y={65} width={w} height={5} rx={2.5} fill={DP.woodDark} />
    </Svg>
  );
});

/** A framed board: a bone mat with an ink line, for maps and pictures. */
export const FRAME = { borderWidth: 4, borderColor: DP.cream, borderRadius: 8 } as const;
