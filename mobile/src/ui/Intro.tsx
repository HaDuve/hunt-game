// The intro slideshow (decisions 66, 87): five illustrated panels with typed captions, glitch cuts,
// sound cues and the alarm beat. Captions come from src/survival/story.ts; the art is the same SVG,
// drawn with react-native-svg and animated from one clock so it moves the same on every platform.
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { CITY, ROADS } from '../../../src/survival/city';
import { SLIDES } from '../../../src/survival/story';
import { SURVIVE_DAYS } from '../../../src/survival/sim';
import * as sfx from '../../../src/survival/audio';
import { A, DOLL, keycap, font, fonts, grad, r, RAW, sans, T, monoFace, type, u, fsz, useViewport } from './theme';
import { Icon, IconG } from './Icon';
import { alarmShake, fadeIn, glitchCut, kb } from './anim';
import { Press } from './focus';
import { t } from '../../../src/survival/i18n';

const HACKER = RAW.hacker;
/** The other three of the crew in the comic: Ice, Acid and Gold (the in-run hackers get theirs from the run). */
const CREW = [RAW.crewTeal, RAW.crewLime, RAW.crewGold];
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
function Person({ x, y, s = 1, col = HACKER, back = false, hooded }: { x: number; y: number; s?: number; col?: string; back?: boolean; hooded?: boolean }) {
  // Any hacker wears the hood up (decision 154: the crew in their own colours); a bystander shows hair.
  const U = 2.35, hacker = hooded ?? col === HACKER;
  const legs = RAW.x394050, hood = shade(col, 0.8);
  return (
    <G transform={`translate(${x} ${y + 40}) scale(${s * U})`}>
      <Ellipse cx={0} cy={0} rx={5.6} ry={1.6} fill={RAW.black} opacity={0.35} />
      <Path d="M-1.2 -9 L-1.2 -1 M1.2 -9 L1.2 -1" stroke={legs} strokeWidth={2.2} strokeLinecap="round" />
      <Path d="M-2.6 -16 L-3 -10 M2.6 -16 L3 -10" stroke={shade(col, 0.75)} strokeWidth={1.8} strokeLinecap="round" />
      <Rect x={-3.2} y={-18} width={6.4} height={9.5} rx={2.4} fill={col} />
      {back ? null : <Path d="M2.6 -16 L3 -10" stroke={shade(col, 0.9)} strokeWidth={1.8} strokeLinecap="round" />}
      {back && hacker ? <Circle cx={0} cy={-21.8} r={3.9} fill={hood} />
        : <>
          <Circle cx={0} cy={-21.5} r={3.3} fill={RAW.xe9b48f} />
          {hacker
            ? <><Path d="M-3.71 -20.6 A3.9 3.9 0 1 1 3.71 -20.6 Z" fill={hood} />
              <Rect x={-0.5} y={-22.6} width={3.6} height={1.4} rx={0.6} fill={RAW.x111111} /></>
            : <Path d="M-3.78 -22.07 A3.4 3.4 0 1 1 2.98 -22.07 Z" fill={RAW.x3a2a20} />}
        </>}
    </G>
  );
}

/** The art of slide i at t ms after it appeared (same shapes and timings as the browser build's CSS). */
function Art({ i, t: tm }: { i: number; t: number }) {
  if (i === 0) return (
    <>
      <Defs><LinearGradient id="skyglow" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={RAW.x2b4a8a} stopOpacity={0.6} /><Stop offset="1" stopColor={RAW.x0a0f1c} stopOpacity={0} /></LinearGradient></Defs>
      <Rect width={360} height={220} fill={RAW.x0a0f1c} />
      <G opacity={0.5}>{[0, 1, 2, 3, 4, 5].map((k) => <G key={k}><Rect x={12 + k * 58} y={14} width={44} height={64} fill={RAW.x13203a} /><Rect x={12 + k * 58} y={14} width={44} height={64} fill="url(#skyglow)" /></G>)}</G>
      <Rect x={0} y={150} width={360} height={70} fill={RAW.x0d1424} />
      <Rect x={70} y={128} width={220} height={10} rx={2} fill={RAW.x24314f} />
      <Rect x={110} y={70} width={70} height={52} rx={3} fill={RAW.x06170f} stroke={RAW.terminalGreen} strokeWidth={1.5} />
      <Rect x={186} y={70} width={70} height={52} rx={3} fill={RAW.x06170f} stroke={RAW.terminalGreen} strokeWidth={1.5} />
      {/* code lines "type": scaleX 0.3 → 1 in 6 steps, back and forth every 1.2 s */}
      {Array.from({ length: 14 }, (_, k) => {
        const ph = (tm / 1200) % 2, lin = ph < 1 ? ph : 2 - ph, st = Math.floor(lin * 6) / 6;
        const w = (18 + ((k * 37) % 40)) * (0.3 + 0.7 * st);
        return <Rect key={k} x={116 + (k % 2) * 76} y={76 + Math.floor(k / 2) * 6} width={w} height={2.5} rx={1} fill={RAW.mintScene} />;
      })}
      <Ellipse cx={183} cy={100} rx={120} ry={60} fill={RAW.mintScene} opacity={0.08} />
      {/* The crew (decision 154): three more hoods at the desks either side, each in their own colour. */}
      {CREW.map((c, k) => <Person key={k} x={[74, 292, 252][k]} y={[118, 118, 90][k]} s={[0.95, 0.95, 0.8][k]} col={c} back hooded />)}
      <Person x={183} y={112} s={1.25} back />
    </>
  );
  if (i === 1) {
    const fillK = easeIO(clamp(tm / 2400));
    return (
      <>
        <Rect width={360} height={220} fill={RAW.x06170f} />
        <G opacity={0.18}>{Array.from({ length: 22 }, (_, k) => <SvgText key={k} x={(k * 53) % 360} y={12 + ((k * 29) % 210)} fill={RAW.mintScene} fontFamily={fonts.mono} fontSize={10}>{['0x7f', 'SELECT *', 'ssh root', '█▓▒░', 'decrypt', '/vault/'][k % 6]}</SvgText>)}</G>
        <Rect x={60} y={62} width={240} height={96} rx={10} fill={RAW.x0b2418} stroke={RAW.mintScene} strokeWidth={1.5} />
        <SvgText x={80} y={92} fill={RAW.xbfffd9} fontFamily={fonts.mono} fontSize={13}>{'▸ vault/evidence.tar'}</SvgText>
        <Rect x={80} y={108} width={200} height={12} rx={6} fill={RAW.x123824} />
        <Rect x={80} y={108} width={Math.max(0.01, 200 * fillK)} height={12} rx={6} fill={RAW.mintScene} />
        <SvgText x={80} y={144} fill={RAW.mintScene} fontFamily={fonts.mono} fontSize={12} opacity={clamp((tm - 2400) / 300)}>{t('100% · 4.2 GB · COPIED')}</SvgText>
        <G transform="translate(276 150) rotate(-18)"><Rect width={34} height={14} rx={3} fill={HACKER} /><Rect x={34} y={3} width={10} height={8} fill={RAW.xcccccc} /></G>
        {/* Three more sticks, the same as yours: one real, three fakes (decision 154). */}
        {CREW.map((c, k) => (
          <G key={k} opacity={clamp((tm - 2800 - k * 220) / 250)} transform={`translate(${24 + k * 36} ${172 + (k % 2) * 8}) rotate(${-10 + k * 9})`}>
            <Rect width={34} height={14} rx={3} fill={HACKER} /><Rect x={34} y={3} width={10} height={8} fill={RAW.xcccccc} />
          </G>
        ))}
      </>
    );
  }
  if (i === 2) {
    const lk = clamp((tm - 1000) / 500), sc = 1.6 - 0.6 * Math.min(1, lk / 1), op = clamp(lk / 0.6);
    return (
      <>
        <Rect width={360} height={220} fill={RAW.x1c2420} />
        <G opacity={0.9}>
          <Path d="M0 220 L120 120 L240 120 L360 220 Z" fill={RAW.x2a332e} />
          <Rect x={120} y={40} width={120} height={80} fill={RAW.x222b27} />
          <Rect x={160} y={62} width={40} height={58} fill={RAW.x33403a} />
          <Person x={178} y={128} s={1.1} col={RAW.x6c7a72} hooded />
          {[136, 214, 252].map((x, k) => <Person key={k} x={x} y={[132, 130, 138][k]} s={[0.95, 1, 0.9][k]} col={RAW.x5d6a63} hooded />)}
        </G>
        <G opacity={op} transform={`translate(178 138) scale(${sc}) translate(-178 -138)`}>
          <Rect x={150} y={96} width={56} height={84} fill="none" stroke={T.danger} strokeWidth={2} />
          <SvgText x={150} y={92} fill={T.danger} fontFamily={fonts.mono} fontSize={10}>{t('MATCH 97%')}</SvgText>
        </G>
        <G fill={RAW.xcceeee}><SvgText x={14} y={22} fill={RAW.xccffee} fontFamily={fonts.mono} fontSize={11}>{t('CAM 07')}</SvgText><SvgText x={250} y={210} fill={RAW.xccffee} fontFamily={fonts.mono} fontSize={11}>03-12 23:58:14</SvgText></G>
        <Circle cx={330} cy={18} r={6} fill={T.danger} opacity={(tm % 1000) < 500 ? 1 : 0} /><SvgText x={292} y={22} fill={T.dangerSoft} fontFamily={fonts.mono} fontSize={11}>{t('REC')}</SvgText>
        <G opacity={0.12}>{Array.from({ length: 55 }, (_, k) => <Rect key={k} y={k * 4} width={360} height={1.5} fill={RAW.black} />)}</G>
      </>
    );
  }
  if (i === 3) return (
    <>
      <Rect width={360} height={220} fill={RAW.x0f1626} />
      {/* This run's districts and the roads between them (decision 130: three to nine, on a street map). */}
      {ROADS.map(([a, b]) => { const p = at(CITY[a].map), q = at(CITY[b].map); return <Path key={`${a}-${b}`} d={`M${p.x} ${p.y}L${q.x} ${q.y}`} stroke={RAW.x2d3d63} strokeWidth={5} strokeLinecap="round" fill="none" />; })}
      {CITY.map((c) => { const p = at(c.map), rr = CITY.length > 4 ? 19 : 26; return (
        <G key={c.id} transform={`translate(${p.x} ${p.y})`}>
          <Circle r={rr} fill={RAW.x1c2742} stroke={RAW.x3a4f80} strokeWidth={2} />
          <IconG e={c.icon} x={0} y={0} size={rr * 0.85} color={RAW.xa9b3cc} />
          <SvgText fontFamily={sans} y={rr + 12} textAnchor="middle" fill={RAW.xa9b3cc} fontSize={CITY.length > 4 ? 8.5 : 10}>{c.name}</SvgText>
        </G>
      ); })}
      {/* Four hoods split up from the middle, one to each corner of the city (decision 154). */}
      {[HACKER, ...CREW].map((c, k) => {
        const m = easeIO(clamp((tm - 300) / 1600)), to = [[70, 60], [300, 50], [290, 180], [80, 178]][k];
        return <Circle key={`c${k}`} cx={180 + (to[0] - 180) * m} cy={112 + (to[1] - 112) * m} r={6} fill={c} stroke={T.void} strokeWidth={1.5} />;
      })}
      {[[100, 90], [135, 125], [200, 30], [225, 52], [270, 105], [300, 132], [140, 175], [168, 196]].map(([x, y], k) => {
        const d = tm - k * 180, ap = clamp(d / 400), ph = d > 0 ? (d % 1400) / 1400 : 0;
        return (
          <G key={k} opacity={ap} transform={`translate(${x} ${y})`}>
            <Circle r={9 * (0.6 + 1.6 * ph)} fill={T.danger} opacity={0.25 * (1 - ph) * 2.4} />
            <Circle r={4} fill={T.danger} />
          </G>
        );
      })}
    </>
  );
  const pop = (delay: number) => clamp((tm - delay) / 400);
  return (
    <>
      <Rect width={360} height={220} fill={RAW.x101a2c} />
      {[0, 1, 2].map((k) => (
        <G key={k} opacity={pop(200 + k * 350)} transform={`translate(${70 + k * 60} 90)`}>
          <Rect x={-24} y={-24} width={48} height={48} rx={12} fill={RAW.x0f2430} stroke={T.cyan} strokeWidth={2} />
          <IconG e="shard" x={0} y={0} size={26} color={T.cyan} />
        </G>
      ))}
      <G opacity={pop(1300)} transform="translate(268 90)">
        <Rect x={-30} y={-24} width={60} height={48} rx={12} fill={RAW.x1f2c4a} stroke={RAW.mintScene} strokeWidth={2} />
        <IconG e="door" x={0} y={0} size={26} color={RAW.mintScene} />
      </G>
      <SvgText fontFamily={sans} x={230} y={96} fill={RAW.xa9b3cc} fontSize={22} textAnchor="middle">→</SvgText>
      <G opacity={pop(1700)}>
        <Rect x={90} y={150} width={180} height={34} rx={17} fill={RAW.hackerWell} stroke={HACKER} />
        <IconG e="calendar" x={112} y={167} size={15} color={RAW.white} />
        {/* the days to survive as dawns, one sun per day (decision 141) */}
        {Array.from({ length: SURVIVE_DAYS }, (_, k) => <IconG key={k} e="sun" x={140 + k * (116 / Math.max(1, SURVIVE_DAYS - 1))} y={167} size={14} color={k * 250 + 1900 < tm ? T.amber : RAW.x5a5f75} />)}
      </G>
      {/* the goal in words, once the suns have lit (decision 147): suns alone read as "4 days", not "survive them" */}
      <G opacity={pop(2000)}>
        <SvgText fontFamily={sans} x={180} y={140} textAnchor="middle" fill={RAW.white} fontSize={12} fontWeight="700">{t('Survive {0} days', SURVIVE_DAYS)}</SvgText>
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
  const [tm, setT] = useState(0);
  const [alarm, setAlarm] = useState(false);
  const fin = useRef(false), shownAt = useRef(Date.now()), timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const { width, height } = useViewport();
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
    <Press noFocus accessibilityLabel={t('Next')} onPress={tap} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: RAW.black, justifyContent: 'flex-end' }}>
      <Animated.View key={`p${i}${alarm}`} style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: u(70 + CAP + insets.bottom), overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }, grad(`radial-gradient(90% 60% at 50% 45%, ${RAW.x18223a} 0%, ${RAW.black} 75%)`), alarm ? [alarmShake, { boxShadow: `inset 0 0 120px 30px ${A.danger(0.55)}` }] : null]}>
        <Animated.View key={i} style={[kb, { width: u(artW), height: u(Math.round(artW * 220 / 360)), alignSelf: 'center' }]}>
          <Animated.View style={[{ flex: 1 }, glitchCut]}>
            <Svg viewBox="0 0 360 220" width="100%" height="100%" preserveAspectRatio="xMidYMid meet"><Art i={i} t={tm} /></Svg>
          </Animated.View>
        </Animated.View>
      </Animated.View>
      <Animated.View key={`c${i}`} pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, bottom: u(64 + insets.bottom), height: u(CAP), alignItems: 'center', justifyContent: 'center', paddingHorizontal: u(22), zIndex: 2 }, fadeIn(250)]}>
        <Text style={font('lg', '500', { color: RAW.white, lineHeight: u(24), textAlign: 'center', maxWidth: u(480) })}>{sl.text}</Text>
      </Animated.View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: u(height * 0.07), backgroundColor: RAW.black }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: u(height * 0.07), backgroundColor: RAW.black }} />
      <View pointerEvents="none" style={{ position: 'absolute', bottom: u(26 + insets.bottom), left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: u(6), zIndex: 2 }}>
        {SLIDES.map((_, k) => <View key={k} style={{ width: u(22), height: u(3), borderRadius: u(1), backgroundColor: k < i ? T.ink : k === i ? T.amber : A.white(0.22) }} />)}
      </View>
      <Press accessibilityRole="button" accessibilityLabel={t('Next')} onPress={tap} autoFocus tip={t('Next')} style={{ position: 'absolute', bottom: u(16 + insets.bottom), right: u(16), borderRadius: u(r.sm), paddingVertical: u(8), paddingHorizontal: u(14), backgroundColor: A.white(0.08), borderWidth: 1, borderColor: T.lineHi, ...(DOLL ? keycap() : null), zIndex: 3, minHeight: u(44), minWidth: u(44), justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
        <Icon e="chevR" size="md" color={T.ink} />
      </Press>
      <SkipBtn top={14 + insets.top} onSkip={end} run={last} />
    </Press>
  );
}

/** The plan over the morning city (the intro's last beat): three key shards light one by one, then the backdoor, then a
 *  sun for every day to survive. The same parts as the 2D slide, as a card on top of the world. */
function PlanCard({ ms, op, top, big }: { ms: number; op: number; top: number; big: boolean }) {
  const on = (at: number) => Math.max(0, Math.min(1, (ms - at) / 350));
  const tile = (k: number, e: 'shard' | 'door', at: number, c: string) => (
    <View key={k} style={{ width: u(46), height: u(46), borderRadius: u(12), borderWidth: 2, borderColor: c, backgroundColor: A.black(0.55), alignItems: 'center', justifyContent: 'center', opacity: 0.25 + 0.75 * on(at), transform: [{ scale: 0.85 + 0.15 * on(at) }] }}>
      <Icon e={e} size="xl" color={c} />
    </View>
  );
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: u(top), left: 0, right: 0, alignItems: 'center', opacity: op, zIndex: 2, transform: [{ scale: big ? 1.45 : 1 }, { translateY: u(big ? 14 : 0) }] }}>
      <View style={{ alignItems: 'center', gap: u(10), paddingVertical: u(14), paddingHorizontal: u(18), borderRadius: u(16), backgroundColor: A.black(0.5), borderWidth: 1, borderColor: T.lineHi }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
          {[0, 1, 2].map((k) => tile(k, 'shard', 500 + k * 450, T.cyan))}
          <Icon e="chevR" size="lg" color={on(1900) > 0 ? T.ink : A.white(0.25)} />
          {tile(3, 'door', 1900, RAW.mintScene)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6), opacity: 0.3 + 0.7 * on(2500) }}>
          {Array.from({ length: SURVIVE_DAYS }, (_, k) => <Icon key={k} e="sun" size="md" color={ms > 2600 + k * 260 ? T.amber : RAW.x5a5f75} />)}
          <Text style={font('md', '700', { color: RAW.white, marginLeft: u(6) })}>{t('Survive {0} days', SURVIVE_DAYS)}</Text>
        </View>
      </View>
    </View>
  );
}

/** A speech bubble in the comic's own units: rounded, white, with a tail down to the speaker at (x, y). */
function Say({ x, y, text, op, lift = 0 }: { x: number; y: number; text: string; op: number; lift?: number }) {
  // `lift`: the bubble stands that much higher on a longer tail, so two can be up at once. It stays inside the middle of
  // the panel, which portrait phones never crop.
  const w = Math.max(40, text.length * 4.6 + 12), h = 16, top = y - h - 6 - lift;
  const bx = Math.max(66, Math.min(294 - w, x - w / 2));
  return (
    <G opacity={op}>
      <Rect x={bx} y={top} width={w} height={h} rx={7} fill={RAW.white} />
      <Path d={`M${x - 3.5} ${top + h - 0.5} L${x} ${y} L${x + 3.5} ${top + h - 0.5} Z`} fill={RAW.white} />
      <SvgText x={bx + w / 2} y={top + h - 4.5} fill={RAW.x0b0f1a} fontFamily={sans} fontSize={8.5} fontWeight="700" textAnchor="middle">{text}</SvgText>
    </G>
  );
}

/** The crew's hideout (decision 154), every run: a server room behind a shop front. Four hoods round a table with four
 *  identical sticks; two lines of the plan; the corp's trace on the big screen climbs to 100% and the alarm goes; each grabs
 *  a stick and the four of them make for the door. Tap for the street, ⏭ to skip the whole opening. */
export function ServerRoom({ crew, you, lines, next, skip, insets }: {
  crew: { name: string; c: string }[]; you: { name: string; c: string }; lines: [string, string, string];
  next: () => void; skip: () => void; insets: { top: number; bottom: number };
}) {
  const [tm, setT] = useState(0);
  const t0 = useRef(Date.now()), fin = useRef(false);
  const { width, height } = useViewport();
  const go = () => { if (fin.current) return; fin.current = true; next(); };
  useEffect(() => {
    let raf = 0;
    const f = () => {
      const e = Date.now() - t0.current;
      setT(e);
      // The game owns the hideout clock (alarm sound, the move to the street): this only draws the room.
      raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => { cancelAnimationFrame(raf); fin.current = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Portrait phones crop the racks at the sides so the four of you read at a glance.
  const artW = Math.round(Math.min(Math.max(width, Math.min(width * 1.6, 760)), (height - 120 - insets.top - insets.bottom) * 360 / 220, 900));
  // You stand second from the left; the crew around you.
  const who = [crew[0], you, crew[1], crew[2]].filter(Boolean) as { name: string; c: string }[];
  const xs = [116, 156, 196, 236], trace = Math.min(100, Math.round(38 + 62 * easeIO(clamp(tm / 2300))));
  const alarm = tm > 2350, leave = easeIO(clamp((tm - 2700) / 900));
  const blink = (k: number) => ((k * 7 + Math.floor(tm / 160) * 3) % 5 === 0 ? 0.25 : 1);
  return (
    <Press noFocus accessibilityLabel={t('Next')} onPress={go} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: RAW.black, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
      <Animated.View style={[{ width: u(artW), height: u(Math.round(artW * 220 / 360)) }, alarm ? alarmShake : null]}>
        <Svg viewBox="0 0 360 220" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
          <Rect width={360} height={220} fill={RAW.x070b14} />
          {/* Floor grid and the racks either side, LEDs blinking. */}
          <Rect y={150} width={360} height={70} fill={RAW.x0b1120} />
          {Array.from({ length: 9 }, (_, k) => <Path key={k} d={`M${180 + (k - 4) * 20} 150 L${180 + (k - 4) * 70} 220`} stroke={RAW.x16203a} strokeWidth={1} />)}
          {[8, 46, 276, 314].map((x, r0) => (
            <G key={r0}>
              <Rect x={x} y={18} width={34} height={136} rx={2} fill={RAW.x0e1628} stroke={RAW.x1d2a48} />
              {Array.from({ length: 22 }, (_, k) => <Rect key={k} x={x + 5 + (k % 2) * 14} y={24 + Math.floor(k / 2) * 11} width={10} height={2.4} rx={1} fill={k % 3 ? RAW.mintScene : T.cyan} opacity={blink(k + r0 * 22)} />)}
            </G>
          ))}
          {/* The big screen: the corp's trace closing in. */}
          <Rect x={104} y={10} width={152} height={50} rx={4} fill={alarm ? T.dangerWell : RAW.x06170f} stroke={alarm ? T.danger : RAW.mintScene} strokeWidth={1.5} />
          <SvgText x={114} y={25} fill={alarm ? T.dangerSoft : RAW.xbfffd9} fontFamily={fonts.mono} fontSize={9}>{t('CORP TRACE')}</SvgText>
          <Rect x={114} y={31} width={132} height={8} rx={4} fill={RAW.x123824} />
          <Rect x={114} y={31} width={Math.max(0.01, 132 * trace / 100)} height={8} rx={4} fill={trace > 85 ? T.danger : RAW.traceAmber} />
          <SvgText x={114} y={53} fill={alarm ? T.danger : RAW.traceAmber} {...monoFace('700')} fontSize={11}>{`${trace}%`}</SvgText>
          {/* The door out, opening once the alarm goes. */}
          <Rect x={256} y={80} width={22} height={58} fill={RAW.x111a2e} stroke={RAW.x24314f} />
          <Rect x={256} y={80} width={22 * leave} height={58} fill={RAW.xffd9a0} opacity={0.85} />
          {/* The four of you, behind the table. */}
          {who.map((p, k) => {
            const x = xs[k] + (266 - xs[k]) * clamp(leave * 1.4 - k * 0.12);
            const op = 1 - clamp((leave - 0.55 - k * 0.08) / 0.3);
            return (
              <G key={k} opacity={op}>
                <Person x={x} y={88} s={0.9} col={p.c} hooded />
                <SvgText x={x} y={76} fill={p.c} fontFamily={sans} fontSize={7} fontWeight="800" textAnchor="middle">{p.name.toUpperCase()}</SvgText>
              </G>
            );
          })}
          <Rect x={100} y={138} width={164} height={12} rx={2} fill={RAW.x24314f} stroke={RAW.x2f3f66} />
          <Rect x={104} y={150} width={6} height={18} fill={RAW.x1a2440} /><Rect x={254} y={150} width={6} height={18} fill={RAW.x1a2440} />
          {/* On the table, four sticks: same colour, same size, one of them real. Grabbed one by one. */}
          {xs.map((x, k) => <G key={k} opacity={tm > 2450 + k * 120 ? 0 : 1} transform={`translate(${x - 9} 140)`}><Rect width={14} height={6} rx={1.5} fill={HACKER} /><Rect x={14} y={1.5} width={4} height={3} fill={RAW.xcccccc} /></G>)}
          {who.length > 1 ? <Say x={xs[0]} y={70} text={lines[0]} op={clamp((tm - 300) / 200) * (1 - clamp((tm - 1350) / 150))} /> : null}
          {who.length > 2 ? <Say x={xs[2]} y={70} text={lines[1]} op={clamp((tm - 1450) / 200) * (1 - clamp((tm - 2700) / 200))} /> : null}
          {alarm ? <Rect width={360} height={220} fill={T.danger} opacity={0.12 + 0.1 * Math.sin(tm / 90)} /> : null}
        </Svg>
      </Animated.View>
      <SkipBtn top={14 + insets.top} onSkip={() => { fin.current = true; skip(); }} autoFocus />
    </Press>
  );
}

/** The hideout in the world renderer (decision 159): the 3D server room is the picture, so all that is left on top is the line
 *  being said, in a bubble with the speaker's colour, and ⏭ to skip the whole opening. The game drives the shots and the end. */
export function HideoutCaptions({ caption, next, skip, insets }: {
  caption: () => { text: string; name: string; c: string; op: number } | null; next: () => void; skip: () => void; insets: { top: number; bottom: number };
}) {
  const [c, setC] = useState<ReturnType<typeof caption>>(null);
  useEffect(() => {
    let raf = 0;
    const f = () => { setC((p) => { const n = caption(); return p?.text === n?.text && Math.abs((p?.op ?? 0) - (n?.op ?? 0)) < 0.04 ? p : n; }); raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {/* Tap anywhere for the street, as before; the skip button sits above it. */}
      <Press noFocus accessibilityLabel={t('Next')} onPress={next} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
      {c ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: u(24), right: u(24), bottom: u(56 + insets.bottom), alignItems: 'center', opacity: c.op }}>
          <View style={{ maxWidth: u(420), borderRadius: u(12), paddingVertical: u(8), paddingHorizontal: u(14), backgroundColor: DOLL ? T.ink : RAW.white, borderBottomWidth: DOLL ? 5 : 3, borderBottomColor: c.c, ...(DOLL ? { borderRadius: 18, boxShadow: `0 6px 14px ${A.black(0.4)}` } : null) }}>
            <Text style={{ color: c.c, ...monoFace('800'), fontSize: fsz('xs') }}>{c.name.toUpperCase()}</Text>
            <Text style={{ color: RAW.x0b0f1a, fontFamily: sans, fontSize: fsz('lg'), fontWeight: '700' }}>{c.text}</Text>
          </View>
        </View>
      ) : null}
      <SkipBtn top={14 + insets.top} onSkip={skip} autoFocus />
    </View>
  );
}

/** The intro in the world renderer (decision 162): the five shots are the picture (the game drives them), so what is left on top is
 *  the caption, the letterbox bars, the progress ticks, camera 7's lens (CAM 07, REC, scan lines; the lock box is drawn with the world, render.ts `drawStage`) and the two buttons.
 *  Tap or ▸ for the next shot, ⏭ to leave. */
export function IntroShots({ now, next, skip, insets }: {
  now: () => { id: string; shot: number; ms: number; count: number; caption: string; alarm: boolean; plan: number } | null;
  next: () => void; skip: () => void; insets: { top: number; bottom: number };
}) {
  const [f, setF] = useState<ReturnType<typeof now>>(null);
  const { width, height } = useViewport();
  const reduced = useReducedMotion();
  useEffect(() => {
    let raf = 0;
    const tick = () => { setF((p) => { const n = now(); return p && n && p.shot === n.shot && n.id !== 'cam7' && n.id !== 'plan' && Math.abs(p.ms - n.ms) < 100 ? p : n; }); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null;
  const last = f.shot === f.count - 1, cam = f.id === 'cam7';
  return (
    <Press noFocus accessibilityLabel={t('Next')} onPress={next} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: u(height * 0.07), backgroundColor: RAW.black }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: u(height * 0.07), backgroundColor: RAW.black }} />
      {f.alarm ? <View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, { boxShadow: `inset 0 0 120px 30px ${A.danger(0.55)}` }]} /> : null}
      {cam ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
          <Text style={{ position: 'absolute', left: u(16), top: u(height * 0.07 + 12 + insets.top), color: RAW.xccffee, ...monoFace('700'), fontSize: fsz('md') }}>{t('CAM 07')}</Text>
          <View style={{ position: 'absolute', right: u(16), top: u(height * 0.07 + 70 + insets.top), flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
            <View style={{ width: u(10), height: u(10), borderRadius: u(5), backgroundColor: T.danger, opacity: !reduced && Math.floor(f.ms / 500) % 2 ? 0 : 1 }} />
            <Text style={{ color: T.dangerSoft, ...monoFace('700'), fontSize: fsz('md') }}>{t('REC')}</Text>
          </View>
          <Text style={{ position: 'absolute', right: u(16), bottom: u(height * 0.07 + CAP + 70 + insets.bottom), color: RAW.xccffee, ...monoFace('700'), fontSize: fsz('md') }}>03-12 23:58:14</Text>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: 0.1, ...grad(`repeating-linear-gradient(0deg, ${RAW.black} 0px, ${RAW.black} 2px, transparent 2px, transparent 5px)`) }} />
        </View>
      ) : null}
      {f.id === 'plan' ? <PlanCard ms={f.ms} op={f.plan} top={height * 0.07 + 24 + insets.top} big={width >= 700} /> : null}
      <Animated.View key={`c${f.shot}`} pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, bottom: u(64 + insets.bottom), height: u(CAP), alignItems: 'center', justifyContent: 'center', paddingHorizontal: u(22), zIndex: 2 }, fadeIn(250)]}>
        <Text style={font('lg', '500', { color: RAW.white, lineHeight: u(24), textAlign: 'center', maxWidth: u(480), textShadowColor: RAW.black, textShadowRadius: u(8) })}>{f.caption}</Text>
      </Animated.View>
      <View pointerEvents="none" style={{ position: 'absolute', bottom: u(26 + insets.bottom), left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: u(6), zIndex: 2 }}>
        {Array.from({ length: f.count }, (_, k) => <View key={k} style={{ width: u(22), height: u(3), borderRadius: u(1), backgroundColor: k < f.shot ? T.ink : k === f.shot ? T.amber : A.white(0.22) }} />)}
      </View>
      <Press accessibilityRole="button" accessibilityLabel={t('Next')} onPress={next} autoFocus style={{ position: 'absolute', bottom: u(16 + insets.bottom), right: u(16), borderRadius: u(r.sm), paddingVertical: u(8), paddingHorizontal: u(14), backgroundColor: A.white(0.08), borderWidth: 1, borderColor: T.lineHi, ...(DOLL ? keycap() : null), zIndex: 3, minHeight: u(44), minWidth: u(44), justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
        <Icon e="chevR" size="md" color={T.ink} />
      </Press>
      <SkipBtn top={14 + insets.top} onSkip={skip} run={last} />
    </Press>
  );
}

/** Skip the opening (I1): hold for half a second, so a stray tap never throws the story away; a quick tap says how.
 *  The controller's Ⓐ skips at once (a deliberate press). On the last card it's the ▶ and a plain tap runs. */
const HOLD_SKIP = 500;
function SkipBtn({ top, onSkip, run, autoFocus }: { top: number; onSkip: () => void; run?: boolean; autoFocus?: boolean }) {
  const [held, setHeld] = useState(false);
  const tm = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = useRef(false);
  const stop = () => { if (tm.current) clearTimeout(tm.current); tm.current = null; setHeld(false); };
  useEffect(() => () => stop(), []);
  return (
    <Press accessibilityRole="button" accessibilityLabel={run ? t('Run') : t('Hold to skip')} autoFocus={autoFocus} tip={run ? t('Run') : t('Hold to skip')} sound={run ? 'confirm' : 'none'}
      padPress={onSkip}
      onPressIn={() => { if (run) return; done.current = false; setHeld(true); tm.current = setTimeout(() => { done.current = true; setHeld(false); sfx.sfx('open'); sfx.buzz(20); onSkip(); }, HOLD_SKIP); }}
      onPressOut={() => { if (!done.current) stop(); }}
      onPress={() => { if (run) onSkip(); }}
      style={(st) => ({ position: 'absolute', top: u(top), right: u(14), borderRadius: u(r.sm), paddingVertical: u(8), paddingHorizontal: u(14), backgroundColor: (st as { hovered?: boolean }).hovered ? A.white(0.16) : A.white(0.08), borderWidth: 1, borderColor: (st as { hovered?: boolean }).hovered ? T.ink2 : T.lineHi, ...(DOLL ? keycap({ hovered: (st as { hovered?: boolean }).hovered, pressed: st.pressed }) : null), zIndex: 3, minHeight: u(44), minWidth: u(44), justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: u(6), overflow: 'hidden', cursor: 'pointer' }) as never}>
      {held ? <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: A.amber(0.35) }, fillBar]} /> : null}
      <Icon e={run ? 'play' : 'skip'} size="md" color={T.ink} />
    </Press>
  );
}
const fillBar = { width: '100%', animationName: { from: { width: '0%' }, to: { width: '100%' } }, animationDuration: `${HOLD_SKIP}ms`, animationTimingFunction: 'linear' } as never;
