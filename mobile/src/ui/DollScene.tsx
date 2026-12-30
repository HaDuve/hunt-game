// The dollhouse look's menu scenery (STYLE.md, "Menus"): what stands behind the cover screens. Flat drawings of the same world as
// the city's models, in its palette and with its light: lit rooms are amber, the night is violet, every shape has a sunlit top edge.
// Decoration only: no touches, no words, always darker than the cards in front.
import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { A, DP, mix, T, useViewport } from './theme';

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
/** A street lamp with its pool of light. */
function Post({ x, base }: { x: number; base: number }) {
  return (
    <G>
      <Path d={`M${x - 8} ${base - 150} L${x - 70} ${base + 14} H${x + 70} L${x + 8} ${base - 150} z`} fill="url(#dlCone)" />
      <Path d={`M${x} ${base + 6} v-150`} stroke={DP.ink} strokeWidth={6} strokeLinecap="round" /><Path d={`M${x - 1.4} ${base + 2} v-142`} stroke={DP.plumLight} strokeWidth={1.8} strokeLinecap="round" />
      <Rect x={x - 9} y={base - 4} width={18} height={12} rx={4} fill={DP.ink} /><Circle cx={x} cy={base - 152} r={30} fill="url(#dlBulb)" /><Circle cx={x} cy={base - 152} r={9} fill={DP.bulb} /><Path d={`M${x - 12} ${base - 157} q12 -16 24 0 z`} fill={DP.ink} />
    </G>
  );
}
/** The den's window over the city, and a desk with the crew's gear, centred on x. */
function DenCorner({ x, rail }: { x: number; rail: number }) {
  const y = rail - 270;
  return (
    <G>
      <Rect x={x - 92} y={y - 8} width={184} height={150} rx={18} fill={DP.creamShade} /><Rect x={x - 92} y={y - 8} width={184} height={8} rx={4} fill={DP.cream} />
      <Rect x={x - 80} y={y + 4} width={160} height={126} rx={9} fill="url(#dlSky)" />
      {[[-80, 58, 34], [-46, 80, 30], [-14, 50, 38], [26, 92, 26], [54, 64, 26]].map(([dx, h, w], i) => <G key={i}><Rect x={x + dx} y={y + 130 - h} width={w} height={h} fill={i % 2 ? DP.plum : DP.ink} />{[0, 1, 2].map((q) => <Rect key={q} x={x + dx + 6 + (q % 2) * 11} y={y + 138 - h + q * 13} width={6} height={7} rx={1.5} fill={(i + q) % 3 ? DP.room : DP.plumMid} />)}</G>)}
      <Circle cx={x + 40} cy={y + 28} r={11} fill={DP.cream} />
      <Path d={`M${x} ${y + 4} v126 M${x - 80} ${y + 66} h160`} stroke={DP.creamShade} strokeWidth={6} /><Rect x={x - 102} y={y + 140} width={204} height={12} rx={5} fill={DP.cream} />
      <Plant x={x - 66} y={y + 141} s={0.8} />
      <Rect x={x - 150} y={rail - 16} width={300} height={16} rx={6} fill={DP.wood} /><Rect x={x - 150} y={rail - 16} width={300} height={5} rx={2.5} fill={DP.woodLight} />
      <Rect x={x - 136} y={rail} width={16} height={150} rx={4} fill={DP.woodDark} /><Rect x={x + 120} y={rail} width={16} height={150} rx={4} fill={DP.woodDark} />
      <Rect x={x - 6} y={rail - 92} width={108} height={70} rx={10} fill={DP.plumMid} /><Rect x={x - 6} y={rail - 92} width={108} height={5} rx={2.5} fill={DP.plumLight} /><Rect x={x + 2} y={rail - 83} width={92} height={52} rx={6} fill={DP.ink} />
      {[52, 34, 66, 44].map((w, i) => <Rect key={i} x={x + 10} y={rail - 74 + i * 10} width={w} height={4} rx={2} fill={i === 2 ? T.magenta : T.cyan} opacity={0.85} />)}
      <Rect x={x + 34} y={rail - 24} width={28} height={9} rx={2} fill={DP.plumLight} />
      <Rect x={x - 62} y={rail - 38} width={24} height={23} rx={5} fill={DP.clay} /><Path d={`M${x - 38} ${rail - 33} q12 0 0 12`} stroke={DP.clay} strokeWidth={4.5} fill="none" /><Path d={`M${x - 55} ${rail - 46} q5 -6 0 -12 M${x - 46} ${rail - 46} q5 -6 0 -12`} stroke={A.cream(0.35)} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <Path d={`M${x - 112} ${rail - 16} v-46 l26 -22`} stroke={DP.steel} strokeWidth={4} fill="none" strokeLinecap="round" /><Path d={`M${x - 98} ${rail - 90} l22 -8 l14 26 l-30 6 z`} fill={DP.tealLight} /><Circle cx={x - 78} cy={rail - 66} r={34} fill="url(#dlBulb)" />
    </G>
  );
}
/** The corp's case board: photos on cork, a string between them. */
function CaseBoard({ x, rail }: { x: number; rail: number }) {
  const y = rail - 300, pins = [[-96, 22], [-14, 54], [66, 18], [-66, 118], [40, 124]];
  return (
    <G>
      <Rect x={x - 138} y={y - 10} width={276} height={218} rx={14} fill={DP.woodDark} /><Rect x={x - 138} y={y - 10} width={276} height={7} rx={3.5} fill={DP.wood} /><Rect x={x - 126} y={y + 2} width={252} height={194} rx={7} fill={mix(DP.wood, DP.plum, 0.25)} />
      {pins.map(([dx, dy], i) => <G key={i} transform={`translate(${x + dx} ${y + dy}) rotate(${(i % 2 ? 5 : -4)} 24 30)`}><Rect width={48} height={58} rx={3} fill={DP.cream} /><Rect x={5} y={5} width={38} height={36} rx={2} fill={DP.plumMid} /><Path d="M12 41 q0 -14 9 -14 a7 7 0 1 1 6 0 q9 0 9 14 z" fill={[DP.tealLight, DP.woodLight, DP.plumLight, DP.leaf, DP.steelLight][i]} /><Rect x={9} y={46} width={i % 2 ? 22 : 30} height={4} rx={2} fill={DP.plumLight} /></G>)}
      <Path d={`M${pins.map(([dx, dy]) => `${x + dx + 24} ${y + dy + 4}`).join('L')}`} stroke={T.amber} strokeWidth={2} fill="none" opacity={0.8} />
      {pins.map(([dx, dy], i) => <Circle key={i} cx={x + dx + 24} cy={y + dy + 4} r={4.4} fill={T.amber} />)}
    </G>
  );
}
/** Filing cabinets with a lamp on top. */
function Files({ x, floor }: { x: number; floor: number }) {
  return (
    <G>
      {[-1, 0].map((k) => <G key={k}><Rect x={x + k * 96} y={floor - 232} width={90} height={234} rx={9} fill={DP.plumMid} /><Rect x={x + k * 96} y={floor - 232} width={90} height={6} rx={3} fill={DP.plumLight} />{[0, 1, 2].map((d) => <G key={d}><Rect x={x + k * 96 + 8} y={floor - 218 + d * 72} width={74} height={64} rx={6} fill={DP.plum} /><Rect x={x + k * 96 + 8} y={floor - 218 + d * 72} width={74} height={3} rx={1.5} fill={DP.plumLight} opacity={0.6} /><Rect x={x + k * 96 + 26} y={floor - 206 + d * 72} width={38} height={12} rx={3} fill={DP.creamShade} /><Rect x={x + k * 96 + 32} y={floor - 182 + d * 72} width={26} height={7} rx={3.5} fill={DP.steel} /></G>)}</G>)}
      <Circle cx={x - 46} cy={floor - 292} r={52} fill="url(#dlBulb)" /><Path d={`M${x - 46} ${floor - 234} v-34`} stroke={DP.steel} strokeWidth={5} /><Rect x={x - 66} y={floor - 238} width={40} height={7} rx={3.5} fill={DP.steel} /><Path d={`M${x - 74} ${floor - 266} q28 -48 56 0 z`} fill={DP.tealLight} />
      <Plant x={x + 58} y={floor - 231} s={0.9} />
    </G>
  );
}
/** House colours. Clay leans to terracotta here: on a whole wall it would come too close to the danger red. */
const PLASTER = [mix(DP.clay, DP.woodLight, 0.55), DP.teal, DP.woodLight, DP.plumLight, DP.leaf, DP.steel] as const;

/** `street`: terraced houses under a lamp string (slots, debrief, spoils). `room`: the crew's den (loadout). `office`: the corp's
 *  dim case room (the threat). `dim`: how far the scenery steps back, 0..1. */
export const DollScene = memo(function DollScene({ kind, dim = 0.45 }: { kind: 'street' | 'room' | 'office'; dim?: number }) {
  const { width: W, height: H } = useViewport();
  const floor = H - 54;
  const houses: React.ReactNode[] = [], posts: number[] = [], most = Math.max(1, Math.floor((H * 0.62 - 92) / 62));
  for (let i = 0, x = -30; x < W + 10; i++) {
    const w = 124 + rnd(i + 3) * 62;
    houses.push(<House key={i} x={x} w={w} floors={1 + Math.floor(rnd(i * 5 + 1) * most)} base={floor} c={PLASTER[(i * 5 + 1) % PLASTER.length]} i={i} />); x += w + 2; if (i % 2) posts.push(x);
  }
  // Wide screens have empty walls beside the column of cards: that is where the furniture stands.
  const side = (W - 440) / 2, roomy = side >= 300;
  const rail = H * 0.62;
  return (
    <View pointerEvents="none" style={[fill, { backgroundColor: DP.ink, overflow: 'hidden' }]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="dlSky" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={DP.ink} /><Stop offset="0.6" stopColor={DP.plumMid} /><Stop offset="1" stopColor={mix(DP.plumLight, DP.clay, 0.3)} /></LinearGradient>
          <LinearGradient id="dlRoom" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={DP.bulb} /><Stop offset="1" stopColor={DP.room} /></LinearGradient>
          <LinearGradient id="dlWall" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={DP.plum} /><Stop offset="1" stopColor={kind === 'room' ? mix(DP.plumMid, DP.clay, 0.25) : DP.plumMid} /></LinearGradient>
          <RadialGradient id="dlBulb"><Stop offset="0" stopColor={DP.bulb} stopOpacity={0.55} /><Stop offset="1" stopColor={DP.room} stopOpacity={0} /></RadialGradient>
          <LinearGradient id="dlCone" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={DP.bulb} stopOpacity={0.34} /><Stop offset="1" stopColor={DP.room} stopOpacity={0.06} /></LinearGradient>
          <RadialGradient id="dlPool" cx="0.5" cy="0.1" r="0.9"><Stop offset="0" stopColor={DP.bulb} stopOpacity={kind === 'office' ? 0.26 : 0.4} /><Stop offset="1" stopColor={DP.room} stopOpacity={0} /></RadialGradient>
        </Defs>
        {kind === 'street' ? (
          <G>
            <Rect width={W} height={H} fill="url(#dlSky)" />
            {Array.from({ length: 26 }, (_, i) => <Circle key={i} cx={rnd(i) * W} cy={rnd(i + 50) * H * 0.42} r={0.8 + rnd(i + 9) * 0.9} fill={DP.cream} opacity={0.5} />)}
            <Circle cx={W * 0.82} cy={H * 0.12} r={52} fill={DP.cream} opacity={0.07} /><Circle cx={W * 0.82} cy={H * 0.12} r={25} fill={DP.cream} opacity={0.9} /><Circle cx={W * 0.82 - 7} cy={H * 0.12 - 5} r={5} fill={DP.creamShade} opacity={0.6} /><Circle cx={W * 0.82 + 8} cy={H * 0.12 + 8} r={3.4} fill={DP.creamShade} opacity={0.6} />
            {houses}
            <Rect x={0} y={floor} width={W} height={60} fill={DP.asphalt} /><Rect x={0} y={floor} width={W} height={12} fill={mix(DP.paver, DP.plum, 0.45)} /><Rect x={0} y={floor} width={W} height={3} fill={mix(DP.kerb, DP.plum, 0.25)} />
            {posts.map((x) => <Post key={x} x={x} base={floor} />)}
          </G>
        ) : (
          <G>
            <Rect width={W} height={H} fill="url(#dlWall)" />
            {Array.from({ length: Math.ceil(W / 34) }, (_, i) => <Rect key={i} x={i * 34} y={0} width={17} height={rail} fill={DP.plumLight} opacity={0.07} />)}
            <Rect x={0} y={rail} width={W} height={H} fill={kind === 'room' ? DP.tealDark : mix(DP.woodDark, DP.plum, 0.4)} />
            {Array.from({ length: Math.ceil(W / 62) }, (_, i) => <G key={i}><Rect x={i * 62 + 8} y={rail + 24} width={46} height={H} rx={5} fill={A.black(0.16)} /><Rect x={i * 62 + 8} y={rail + 24} width={46} height={3} rx={1.5} fill={A.black(0.2)} /></G>)}
            <Rect x={0} y={rail} width={W} height={11} fill={kind === 'room' ? DP.teal : DP.woodDark} /><Rect x={0} y={rail} width={W} height={3} fill={kind === 'room' ? DP.tealLight : DP.wood} />
            {kind === 'room' ? <G><Plant x={W - 34} y={rail + 2} s={1.25} /><Plant x={24} y={rail + 2} s={0.9} /></G> : null}
            <Rect width={W} height={H} fill="url(#dlPool)" />
            {roomy && kind === 'room' ? <DenCorner x={side / 2} rail={rail} /> : null}
            {roomy && kind === 'office' ? <G><CaseBoard x={side / 2} rail={rail} /><Files x={W - side / 2} floor={H - 20} /></G> : null}
          </G>
        )}
        {kind === 'office' ? null : <Lamps w={W} y={kind === 'room' ? 8 : 34} n={Math.max(6, Math.round(W / 52))} />}
        <Rect width={W} height={H} fill={DP.ink} opacity={dim} />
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

/** A framed board on the wall: wood with a lit top edge, for maps and pictures. */
export const FRAME = { borderWidth: 5, borderTopColor: DP.woodLight, borderLeftColor: DP.wood, borderRightColor: DP.wood, borderBottomColor: DP.woodDark, borderRadius: 14, boxShadow: `0 8px 18px ${A.black(0.4)}, inset 0 3px 8px ${A.black(0.45)}` } as const;
