// The intro slideshow (decisions 66, 87): five illustrated panels with typed captions, glitch cuts,
// sound cues and the alarm beat. Captions come from src/survival/story.ts; the art is the same SVG,
// drawn with react-native-svg and animated from one clock so it moves the same on every platform.
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { CITY, ROADS } from '../../../src/survival/city';
import { SLIDES } from '../../../src/survival/story';
import { SURVIVE_DAYS } from '../../../src/survival/sim';
import * as sfx from '../../../src/survival/audio';
import { T, font, grad, mono, r, sans, type } from './theme';
import { Icon, IconG } from './Icon';
import { alarmShake, fadeIn, glitchCut, kb } from './anim';
import { Press } from './focus';

const HACKER = '#d42bb8';
const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** A district's spot on the 360×220 plan slide, from its place on the city map. */
const at = (m: { x: number; y: number }) => ({ x: 50 + m.x * 260, y: 26 + m.y * 160 });
const easeIO = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

/** Darken a #rrggbb colour (the in-game `shade`). */
const shade = (hex: string, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
/**
 * A person drawn like the in-game figure (render.ts `figure`), so the hacker in the intro is the same
 * hacker you then play: magenta hoodie, the hood up with a black visor, dark legs (playtest feedback).
 * Geometry is the game's, in its own units (U per unit), feet at y=40. `back`: seen from behind, hood only.
 */
function Person({ x, y, s = 1, col = HACKER, back = false }: { x: number; y: number; s?: number; col?: string; back?: boolean }) {
  const U = 2.35, hacker = col === HACKER;
  const legs = '#394050', hood = shade(HACKER, 0.8);
  return (
    <G transform={`translate(${x} ${y + 40}) scale(${s * U})`}>
      <Ellipse cx={0} cy={0} rx={5.6} ry={1.6} fill="#000" opacity={0.35} />
      <Path d="M-1.2 -9 L-1.2 -1 M1.2 -9 L1.2 -1" stroke={legs} strokeWidth={2.2} strokeLinecap="round" />
      <Path d="M-2.6 -16 L-3 -10 M2.6 -16 L3 -10" stroke={shade(col, 0.75)} strokeWidth={1.8} strokeLinecap="round" />
      <Rect x={-3.2} y={-18} width={6.4} height={9.5} rx={2.4} fill={col} />
      {back ? null : <Path d="M2.6 -16 L3 -10" stroke={shade(col, 0.9)} strokeWidth={1.8} strokeLinecap="round" />}
      {back && hacker ? <Circle cx={0} cy={-21.8} r={3.9} fill={hood} />
        : <>
          <Circle cx={0} cy={-21.5} r={3.3} fill="#e9b48f" />
          {hacker
            ? <><Path d="M-3.71 -20.6 A3.9 3.9 0 1 1 3.71 -20.6 Z" fill={hood} />
              <Rect x={-0.5} y={-22.6} width={3.6} height={1.4} rx={0.6} fill="#111" /></>
            : <Path d="M-3.78 -22.07 A3.4 3.4 0 1 1 2.98 -22.07 Z" fill="#3a2a20" />}
        </>}
    </G>
  );
}

/** The art of slide i at t ms after it appeared (same shapes and timings as the browser build's CSS). */
function Art({ i, t }: { i: number; t: number }) {
  if (i === 0) return (
    <>
      <Defs><LinearGradient id="skyglow" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#2b4a8a" stopOpacity={0.6} /><Stop offset="1" stopColor="#0a0f1c" stopOpacity={0} /></LinearGradient></Defs>
      <Rect width={360} height={220} fill="#0a0f1c" />
      <G opacity={0.5}>{[0, 1, 2, 3, 4, 5].map((k) => <G key={k}><Rect x={12 + k * 58} y={14} width={44} height={64} fill="#13203a" /><Rect x={12 + k * 58} y={14} width={44} height={64} fill="url(#skyglow)" /></G>)}</G>
      <Rect x={0} y={150} width={360} height={70} fill="#0d1424" />
      <Rect x={70} y={128} width={220} height={10} rx={2} fill="#24314f" />
      <Rect x={110} y={70} width={70} height={52} rx={3} fill="#06170f" stroke="#1f6" strokeWidth={1.5} />
      <Rect x={186} y={70} width={70} height={52} rx={3} fill="#06170f" stroke="#1f6" strokeWidth={1.5} />
      {/* code lines "type": scaleX 0.3 → 1 in 6 steps, back and forth every 1.2 s */}
      {Array.from({ length: 14 }, (_, k) => {
        const ph = (t / 1200) % 2, lin = ph < 1 ? ph : 2 - ph, st = Math.floor(lin * 6) / 6;
        const w = (18 + ((k * 37) % 40)) * (0.3 + 0.7 * st);
        return <Rect key={k} x={116 + (k % 2) * 76} y={76 + Math.floor(k / 2) * 6} width={w} height={2.5} rx={1} fill="#3ddc84" />;
      })}
      <Ellipse cx={183} cy={100} rx={120} ry={60} fill="#3ddc84" opacity={0.08} />
      <Person x={183} y={112} s={1.25} back />
    </>
  );
  if (i === 1) {
    const fillK = easeIO(clamp(t / 2400));
    return (
      <>
        <Rect width={360} height={220} fill="#06170f" />
        <G opacity={0.18}>{Array.from({ length: 22 }, (_, k) => <SvgText key={k} x={(k * 53) % 360} y={12 + ((k * 29) % 210)} fill="#3ddc84" fontFamily={mono} fontSize={10}>{['0x7f', 'SELECT *', 'ssh root', '█▓▒░', 'decrypt', '/vault/'][k % 6]}</SvgText>)}</G>
        <Rect x={60} y={62} width={240} height={96} rx={10} fill="#0b2418" stroke="#3ddc84" strokeWidth={1.5} />
        <SvgText x={80} y={92} fill="#bfffd9" fontFamily={mono} fontSize={13}>▸ vault/evidence.tar</SvgText>
        <Rect x={80} y={108} width={200} height={12} rx={6} fill="#123824" />
        <Rect x={80} y={108} width={Math.max(0.01, 200 * fillK)} height={12} rx={6} fill="#3ddc84" />
        <SvgText x={80} y={144} fill="#3ddc84" fontFamily={mono} fontSize={12} opacity={clamp((t - 2400) / 300)}>100% · 4.2 GB · COPIED</SvgText>
        <G transform="translate(276 150) rotate(-18)"><Rect width={34} height={14} rx={3} fill={HACKER} /><Rect x={34} y={3} width={10} height={8} fill="#ccc" /></G>
      </>
    );
  }
  if (i === 2) {
    const lk = clamp((t - 1000) / 500), sc = 1.6 - 0.6 * Math.min(1, lk / 1), op = clamp(lk / 0.6);
    return (
      <>
        <Rect width={360} height={220} fill="#1c2420" />
        <G opacity={0.9}>
          <Path d="M0 220 L120 120 L240 120 L360 220 Z" fill="#2a332e" />
          <Rect x={120} y={40} width={120} height={80} fill="#222b27" />
          <Rect x={160} y={62} width={40} height={58} fill="#33403a" />
          <Person x={178} y={128} s={1.1} col="#6c7a72" />
        </G>
        <G opacity={op} transform={`translate(178 138) scale(${sc}) translate(-178 -138)`}>
          <Rect x={150} y={96} width={56} height={84} fill="none" stroke="#ff4d4d" strokeWidth={2} />
          <SvgText x={150} y={92} fill="#ff4d4d" fontFamily={mono} fontSize={10}>MATCH 97%</SvgText>
        </G>
        <G fill="#cceeee"><SvgText x={14} y={22} fill="#cfe" fontFamily={mono} fontSize={11}>CAM 07</SvgText><SvgText x={250} y={210} fill="#cfe" fontFamily={mono} fontSize={11}>03-12 23:58:14</SvgText></G>
        <Circle cx={330} cy={18} r={6} fill="#ff3b3b" opacity={(t % 1000) < 500 ? 1 : 0} /><SvgText x={292} y={22} fill="#ff8080" fontFamily={mono} fontSize={11}>REC</SvgText>
        <G opacity={0.12}>{Array.from({ length: 55 }, (_, k) => <Rect key={k} y={k * 4} width={360} height={1.5} fill="#000" />)}</G>
      </>
    );
  }
  if (i === 3) return (
    <>
      <Rect width={360} height={220} fill="#0f1626" />
      {/* This run's districts and the roads between them (decision 130: three to nine, on a street map). */}
      {ROADS.map(([a, b]) => { const p = at(CITY[a].map), q = at(CITY[b].map); return <Path key={`${a}-${b}`} d={`M${p.x} ${p.y}L${q.x} ${q.y}`} stroke="#2d3d63" strokeWidth={5} strokeLinecap="round" fill="none" />; })}
      {CITY.map((c) => { const p = at(c.map), rr = CITY.length > 4 ? 19 : 26; return (
        <G key={c.id} transform={`translate(${p.x} ${p.y})`}>
          <Circle r={rr} fill="#1c2742" stroke="#3a4f80" strokeWidth={2} />
          <IconG e={c.icon} x={0} y={0} size={rr * 0.85} color="#a9b3cc" />
          <SvgText fontFamily={sans} y={rr + 12} textAnchor="middle" fill="#a9b3cc" fontSize={CITY.length > 4 ? 8.5 : 10}>{c.name}</SvgText>
        </G>
      ); })}
      {[[100, 90], [135, 125], [200, 30], [225, 52], [270, 105], [300, 132], [140, 175], [168, 196]].map(([x, y], k) => {
        const d = t - k * 180, ap = clamp(d / 400), ph = d > 0 ? (d % 1400) / 1400 : 0;
        return (
          <G key={k} opacity={ap} transform={`translate(${x} ${y})`}>
            <Circle r={9 * (0.6 + 1.6 * ph)} fill="#ff4d4d" opacity={0.25 * (1 - ph) * 2.4} />
            <Circle r={4} fill="#ff4d4d" />
          </G>
        );
      })}
    </>
  );
  const pop = (delay: number) => clamp((t - delay) / 400);
  return (
    <>
      <Rect width={360} height={220} fill="#101a2c" />
      {[0, 1, 2].map((k) => (
        <G key={k} opacity={pop(200 + k * 350)} transform={`translate(${70 + k * 60} 90)`}>
          <Rect x={-24} y={-24} width={48} height={48} rx={12} fill="#0f2430" stroke="#2ee6ff" strokeWidth={2} />
          <IconG e="shard" x={0} y={0} size={26} color="#2ee6ff" />
        </G>
      ))}
      <G opacity={pop(1300)} transform="translate(268 90)">
        <Rect x={-30} y={-24} width={60} height={48} rx={12} fill="#1f2c4a" stroke="#3ddc84" strokeWidth={2} />
        <IconG e="door" x={0} y={0} size={26} color="#3ddc84" />
      </G>
      <SvgText fontFamily={sans} x={230} y={96} fill="#a9b3cc" fontSize={22} textAnchor="middle">→</SvgText>
      <G opacity={pop(1700)}>
        <Rect x={90} y={150} width={180} height={34} rx={17} fill="#2a1630" stroke={HACKER} />
        <IconG e="calendar" x={112} y={167} size={15} color="#fff" />
        {/* the days to survive as dawns, one sun per day (decision 141) */}
        {Array.from({ length: SURVIVE_DAYS }, (_, k) => <IconG key={k} e="sun" x={140 + k * (116 / Math.max(1, SURVIVE_DAYS - 1))} y={167} size={14} color={k * 250 + 1900 < t ? '#ffc847' : '#5a5f75'} />)}
      </G>
      {/* the goal in words, once the suns have lit (decision 147): suns alone read as "4 days", not "survive them" */}
      <G opacity={pop(2000)}>
        <SvgText fontFamily={sans} x={180} y={140} textAnchor="middle" fill="#fff" fontSize={12} fontWeight="700">{`Survive ${SURVIVE_DAYS} days`}</SvgText>
      </G>
    </>
  );
}

/** Plays the intro: each picture with its one-line caption (decision 153 brings the captions back: the pictures alone did not tell the story).
 *  Tap or ▸ for the next panel, ⏭ to leave. Calls `done` once. */
const HOLD = [3800, 4400, 4400, 4200, 5600];
const CAP = 96; // room under the art for the caption
export function Intro({ done, insets }: { done: () => void; insets: { top: number; bottom: number } }) {
  const [i, setI] = useState(0);
  const [t, setT] = useState(0);
  const [alarm, setAlarm] = useState(false);
  const fin = useRef(false), shownAt = useRef(Date.now()), timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const { width, height } = useWindowDimensions();
  // The art fills the stage (layout pass): as wide as the screen allows between the letterbox bars, and on portrait
  // phones a little wider than the screen, cropping only the panels' empty edges so each picture reads at a glance.
  const stageH = height - (70 + CAP + insets.bottom) - height * 0.14 - 8;
  const artW = Math.round(Math.min(stageH * 360 / 220, Math.max(width, Math.min(width * 1.32, 760))));
  const sl = SLIDES[i];
  const end = () => { if (fin.current) return; fin.current = true; timers.current.forEach(clearTimeout); done(); };
  const later = (f: () => void, ms: number) => { timers.current.push(setTimeout(() => { if (!fin.current) f(); }, ms)); };
  const show = (k: number) => {
    timers.current.forEach(clearTimeout); timers.current = [];
    if (k >= SLIDES.length) return end();
    setI(k); setAlarm(false); shownAt.current = Date.now(); setT(0);
    sfx.glitch();
    if (k === 1) [0, 1, 2, 3, 4, 5, 6, 7].forEach((j) => later(() => sfx.tick(1.4), 300 + j * 260));
    if (k === 2) later(() => { setAlarm(true); sfx.alarm(); sfx.buzz([60, 60, 60]); }, 1000);
    if (k === 3) { sfx.boom(1); sfx.buzz(60); }
    if (k === 4) later(() => sfx.boom(0.5), 1300);
  };
  useEffect(() => { show(0); return () => { fin.current = true; timers.current.forEach(clearTimeout); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Each panel holds long enough for its art to play out, then on to the next.
  useEffect(() => {
    if (!sl) return;
    const id = setTimeout(() => { if (!fin.current) show(i + 1); }, HOLD[i] ?? 3200);
    return () => clearTimeout(id);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  // One clock drives the art.
  useEffect(() => { let raf = 0; const f = () => { setT(Date.now() - shownAt.current); raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, [i]);
  if (!sl) return null;
  const last = i === SLIDES.length - 1;
  const tap = () => show(i + 1);
  return (
    <Press noFocus accessibilityLabel="Next" onPress={tap} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#000', justifyContent: 'flex-end' }}>
      <Animated.View key={`p${i}${alarm}`} style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 70 + CAP + insets.bottom, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }, grad('radial-gradient(90% 60% at 50% 45%, #18223a 0%, #000 75%)'), alarm ? [alarmShake, { boxShadow: 'inset 0 0 120px 30px rgba(255,30,40,.55)' }] : null]}>
        <Animated.View key={i} style={[kb, { width: artW, height: Math.round(artW * 220 / 360), alignSelf: 'center' }]}>
          <Animated.View style={[{ flex: 1 }, glitchCut]}>
            <Svg viewBox="0 0 360 220" width="100%" height="100%" preserveAspectRatio="xMidYMid meet"><Art i={i} t={t} /></Svg>
          </Animated.View>
        </Animated.View>
      </Animated.View>
      <Animated.View key={`c${i}`} pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, bottom: 64 + insets.bottom, height: CAP, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, zIndex: 2 }, fadeIn(250)]}>
        <Text style={font(17, '500', { color: '#fff', lineHeight: 24, textAlign: 'center', maxWidth: 480 })}>{sl.text}</Text>
      </Animated.View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: height * 0.07, backgroundColor: '#000' }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height * 0.07, backgroundColor: '#000' }} />
      <View pointerEvents="none" style={{ position: 'absolute', bottom: 26 + insets.bottom, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6, zIndex: 2 }}>
        {SLIDES.map((_, k) => <View key={k} style={{ width: 22, height: 3, borderRadius: 1, backgroundColor: k < i ? T.ink : k === i ? T.amber : 'rgba(255,255,255,.22)' }} />)}
      </View>
      <Press accessibilityRole="button" accessibilityLabel="Next" onPress={tap} autoFocus style={{ position: 'absolute', bottom: 16 + insets.bottom, right: 16, borderRadius: r.sm, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,.08)', borderWidth: 1, borderColor: T.lineHi, zIndex: 3, minHeight: 44, minWidth: 44, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon e="chevR" size={16} color={T.ink} />
      </Press>
      <Press accessibilityRole="button" accessibilityLabel={last ? 'Run' : 'Skip'} onPress={end} style={{ position: 'absolute', top: 14 + insets.top, right: 14, borderRadius: r.sm, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,.08)', borderWidth: 1, borderColor: T.lineHi, zIndex: 3, minHeight: 44, minWidth: 44, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon e={last ? 'play' : 'skip'} size={16} color={T.ink} />
      </Press>
    </Press>
  );
}
