// Toasts, the joker hand, the event log and the city map (decisions 71–73, 86).
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { CITY, ROADS } from '../../../src/survival/city';
import { CLUES, JOKER_INFO, TRAVEL_MIN, clock, cluesIn, huntersHere } from '../../../src/survival/sim';
import * as sfx from '../../../src/survival/audio';
import { JOKER_SHORT } from '../game/game';
import { useGame, useGameObj } from './useGame';
import { C, cta, ctaText, font, grad, mono, panel, sans } from './theme';
import { fadeIn, slideIn } from './anim';

export function Toasts({ top, bottom }: { top: number; bottom: number }) {
  const t = useGame((g) => ({ list: g.toasts.map((x) => ({ id: x.id, text: x.text, out: x.out })), slot: g.toastSlot, hidden: g.flags.deploying || g.flags.ending || !g.started || !!g.overview }));
  if (!t.list.length || t.hidden) return null;
  const list = t.slot === 'bottom' ? [...t.list].reverse() : t.list;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 6, ...(t.slot === 'top' ? { top: top + 6 } : { bottom: bottom + 6 }) }}>
      {list.map((x) => (
        <Animated.View key={x.id} style={[slideIn, { maxWidth: '92%', width: 360, alignItems: 'center' }]}>
          <View style={{ backgroundColor: 'rgba(14,18,30,.92)', borderWidth: 1, borderColor: 'rgba(255,255,255,.1)', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, boxShadow: '0 6px 24px rgba(0,0,0,.35)', opacity: x.out ? 0 : 1, transform: [{ translateY: x.out ? -6 : 0 }], transitionProperty: ['opacity', 'transform'], transitionDuration: 400 } as never}>
            <Text style={font(12, '500', { textAlign: 'center' })}>{x.text}</Text>
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

/** A dimmed backdrop with a bottom sheet; tapping outside closes it. */
function SheetBackdrop({ onClose, children, maxWidth }: { onClose: () => void; children: React.ReactNode; maxWidth: number }) {
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(6,6,16,.72)', justifyContent: 'flex-end', alignItems: 'center', padding: 10 }, fadeIn(200)]}>
      <Pressable accessibilityLabel="Close" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={onClose} />
      <View style={{ width: '100%', maxWidth }}>{children}</View>
    </Animated.View>
  );
}
const Head = ({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14, paddingHorizontal: 14, paddingBottom: 6 }}>
    <View style={{ flex: 1 }}>
      <Text style={font(18, '900')}>{title}</Text>
      {sub ? <Text style={font(11, '700', { color: C.gold, letterSpacing: 0.5 })}>{sub}</Text> : null}
    </View>
    {right}
  </View>
);
const RoundX = ({ onPress, label = 'Close' }: { onPress: () => void; label?: string }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#ffffff1a', alignItems: 'center', justifyContent: 'center' }}>
    <Text style={font(15)}>✕</Text>
  </Pressable>
);

/** Joker overlay (decision 71): pauses the game and lays out your hand; tap a card to read it, confirm to play. */
export function Jokers({ maxWidth }: { maxWidth: number }) {
  const g = useGameObj();
  const j = useGame((x) => x.jOpen ? { hand: x.s.jokers, draft: x.s.draft, size: x.handInfo().size, sel: x.jSel } : null);
  if (!j) return null;
  const sel = j.sel && (j.sel.kind === 'draft' ? j.draft?.[j.sel.i] : j.hand[j.sel.i]);
  const info = sel ? JOKER_INFO[sel] : null;
  const card = (k: (typeof j.hand)[number], kind: 'hand' | 'draft', i: number) => {
    const on = j.sel?.kind === kind && j.sel.i === i, inf = JOKER_INFO[k];
    return (
      <Pressable key={`${kind}${i}`} accessibilityRole="button" accessibilityLabel={inf.name} accessibilityState={{ selected: on }} onPress={() => g.selectJoker(kind, i)}
        style={[{ flex: 1, alignItems: 'center', gap: 4, paddingTop: 12, paddingBottom: 10, paddingHorizontal: 6, borderRadius: 16, minHeight: 112, transitionProperty: 'transform', transitionDuration: 150 } as never,
          on ? [grad('linear-gradient(180deg, #4a3a7a, #2e2354)'), { transform: [{ translateY: -4 }], boxShadow: 'inset 0 0 0 2px #ffcf33, 0 10px 24px #ffcf3333' }]
            : [grad('linear-gradient(180deg, #33285a, #241c42)'), { boxShadow: 'inset 0 0 0 1.5px #a77bff55, 0 6px 14px #0006' }]]}>
        <View style={[{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' }, grad('radial-gradient(circle at 35% 30%, #ffffff40, #ffffff10)')]}><Text style={{ fontSize: 22 }}>{inf.icon}</Text></View>
        <Text style={font(11.5, '800', { textAlign: 'center', lineHeight: 13 })}>{inf.name}</Text>
        <Text style={font(10, '400', { textAlign: 'center', color: '#cbbdf5', lineHeight: 12 })}>{JOKER_SHORT[k]}</Text>
      </Pressable>
    );
  };
  const empty = Array.from({ length: Math.max(0, j.size - j.hand.length) }, (_, i) => (
    <View key={`e${i}`} style={{ flex: 1, alignItems: 'center', gap: 4, paddingTop: 12, paddingBottom: 10, paddingHorizontal: 6, borderRadius: 16, minHeight: 112, boxShadow: 'inset 0 0 0 1.5px #ffffff1a' }}>
      <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff0a' }}><Text style={{ fontSize: 22, color: '#ffffff40' }}>＋</Text></View>
      <Text style={font(10, '400', { color: C.muted, textAlign: 'center' })}>Find a 🧩 clue to draft one</Text>
    </View>
  ));
  const rows = (items: React.ReactNode[]) => {
    const out: React.ReactNode[][] = [];
    for (let i = 0; i < items.length; i += 3) out.push(items.slice(i, i + 3));
    return out.map((r, i) => <View key={i} style={{ flexDirection: 'row', gap: 8 }}>{r}{r.length < 3 ? Array.from({ length: 3 - r.length }, (_, k) => <View key={`f${k}`} style={{ flex: 1 }} />) : null}</View>);
  };
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'flex-end', alignItems: 'center', padding: 10 }, grad('radial-gradient(120% 70% at 50% 100%, rgba(60,30,120,.55), rgba(4,6,14,.75))'), fadeIn(200)]}>
      <Pressable accessibilityLabel="Close jokers" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeJokers()} />
      <View style={[panel, { width: '100%', maxWidth, padding: 14, gap: 10 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View><Text style={font(18, '900')}>🃏 Jokers</Text><Text style={font(11, '700', { color: C.gold, letterSpacing: 0.5 })}>⏸ Game paused</Text></View>
          <RoundX onPress={() => g.closeJokers()} />
        </View>
        {j.draft ? <><H4>New joker: pick one</H4>{rows(j.draft.map((k, i) => card(k, 'draft', i)))}</> : null}
        <H4>Your hand · {j.hand.length}/{j.size}</H4>
        {rows([...j.hand.map((k, i) => card(k, 'hand', i)), ...empty])}
        {info && sel ? (
          <>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#ffffff0d', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 }}>
              <Text style={{ fontSize: 30 }}>{info.icon}</Text>
              <View style={{ flex: 1 }}><Text style={font(14, '700')}>{info.name}</Text><Text style={font(12.5, '400', { color: '#dcd3f7', marginTop: 3, lineHeight: 17 })}>{info.text} One use.</Text></View>
            </View>
            <Pressable accessibilityRole="button" onPress={() => g.confirmJoker()} style={({ pressed }) => [cta, grad('linear-gradient(180deg, #ffd85a, #f0a500)'), { boxShadow: '0 8px 24px #ffbf2e55' }, pressed && { transform: [{ translateY: 1 }] }]}>
              <Text style={[ctaText, { color: '#3a2400' }]}>{j.sel!.kind === 'draft' ? `Take ${info.name}` : `Play ${info.name}`}</Text>
            </Pressable>
          </>
        ) : <Text style={font(12, '400', { color: C.muted, textAlign: 'center' })}>Tap a card to read what it does.</Text>}
      </View>
    </Animated.View>
  );
}
const H4 = ({ children }: { children: React.ReactNode }) => <Text style={font(10.5, '800', { letterSpacing: 1.2, textTransform: 'uppercase', color: C.muted, marginTop: 4 })}>{children}</Text>;

/** The event log; music and sound toggles live here during a run (decision 89). */
export function Log({ maxWidth, maxHeight }: { maxWidth: number; maxHeight: number }) {
  const g = useGameObj();
  const l = useGame((x) => x.logOpen ? { rows: x.s.toasts.slice().reverse().map((t) => ({ time: clock(t.t).split(' · ')[1], text: t.text })), mus: sfx.musicOn, snd: sfx.soundOn } : null);
  if (!l) return null;
  return (
    <SheetBackdrop onClose={() => g.closeLog()} maxWidth={maxWidth}>
      <View style={[panel, { maxHeight: maxHeight * 0.72, overflow: 'hidden' }]}>
        <Head title="📜 What happened" sub="⏸ Game paused" right={
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <SndBtn label={l.mus ? 'Music on' : 'Music off'} on={l.mus} onPress={() => g.toggleMusic()}>{l.mus ? '🎵' : '🎵̸'}</SndBtn>
            <SndBtn label={l.snd ? 'Sound on' : 'Sound off'} on onPress={() => g.toggleSound()}>{l.snd ? '🔊' : '🔇'}</SndBtn>
            <RoundX onPress={() => g.closeLog()} />
          </View>} />
        <ScrollView style={{ paddingHorizontal: 14 }} contentContainerStyle={{ paddingTop: 4, paddingBottom: 14 }}>
          {l.rows.length ? l.rows.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#ffffff0d' }}>
              <Text style={font(11, '700', { color: '#9d8fd0', fontFamily: mono, paddingTop: 1 })}>{r.time}</Text>
              <Text style={font(12.5, '400', { color: '#e4def8', flex: 1 })}>{r.text}</Text>
            </View>
          )) : <Text style={font(12.5, '400', { color: '#e4def8', paddingVertical: 8 })}>Nothing yet.</Text>}
        </ScrollView>
      </View>
    </SheetBackdrop>
  );
}
const SndBtn = ({ children, onPress, on, label }: { children: string; onPress: () => void; on: boolean; label: string }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,.08)', alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0.45 }}>
    <Text style={{ fontSize: 16 }}>{children}</Text>
  </Pressable>
);

/** The city map: roads, metro, rumoured clues, the exit; during a trip a dot glides along the road. */
/** The city under the district map: real streets (OpenStreetMap, ODbL), rendered dark in the game's palette. */
const CITY_MAP = require('../../assets/city-map.jpg');
export function CityMap({ maxWidth }: { maxWidth: number }) {
  const g = useGameObj();
  const m = useGame((x) => {
    const s = x.s, tr = s.travel;
    if (!(x.mapOpen || tr)) return null;
    const f = tr ? Math.min(1, Math.max(0, (s.t - tr.depart) / (tr.arrive - tr.depart))) : 0;
    return {
      d: s.d, tr: tr ? { mode: tr.mode, from: tr.from, to: tr.to, f: Math.round(f * 400) / 400, eta: Math.max(0, Math.ceil(tr.arrive - s.t)) } : null,
      nodes: CITY.map((c) => ({ id: c.id, icon: c.icon, name: c.name, rum: !!cluesIn(s, c.id), exit: s.runner.clues >= CLUES && s.exit.d === c.id, sub: c.hasSubway, van: c.hasVans })),
    };
  });
  if (!m) return null;
  const W = 340, H = 420, P = (id: number) => ({ x: CITY[id].map.x * W, y: CITY[id].map.y * H });
  const metroIds = CITY.filter((c) => c.hasSubway).map((c) => c.id);
  const metro = metroIds.map((id, i) => `${i ? 'L' : 'M'}${P(id).x + 8},${P(id).y + 8}`).join(' ');
  const tr = m.tr;
  // The real map under the districts is mirrored with the run's layout, so the roads still line up.
  const mirrored = (CITY[0]?.map.x ?? 0) > 0.5;
  const dot = tr ? { x: P(tr.from).x + (P(tr.to).x - P(tr.from).x) * tr.f, y: P(tr.from).y + (P(tr.to).y - P(tr.from).y) * tr.f } : null;
  const title = tr ? `${{ walk: '🚶 Walking', lift: '🚗 Riding', subway: '🚇 Riding the metro', van: '🚚 Hiding in a van' }[tr.mode]} to ${CITY[tr.to].name}` : '🗺️ City map';
  return (
    <SheetBackdrop onClose={() => g.closeMap()} maxWidth={maxWidth}>
      <View style={[panel, { overflow: 'hidden' }]}>
        <Head title={title} sub={tr ? undefined : '⏸ Game paused'} right={tr ? <Text style={font(11, '700', { color: C.gold })}>Arriving in {tr.eta} min</Text> : <RoundX onPress={() => g.closeMap()} />} />
        <View style={{ marginHorizontal: 6, borderRadius: 16, overflow: 'hidden', backgroundColor: '#130d26', boxShadow: 'inset 0 0 0 1px #a77bff33' }}>
          <Image source={CITY_MAP} resizeMode="cover" style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', transform: [{ scaleX: mirrored ? -1 : 1 }] }} accessibilityIgnoresInvertColors />
          <View style={{ zIndex: 1 }}>
          <Svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ aspectRatio: W / H }}>
            <Rect width={W} height={H} fill="#0b0716" opacity={0.28} />
            {ROADS.map(([a, b], i) => <Line key={`c${i}`} x1={P(a).x} y1={P(a).y} x2={P(b).x} y2={P(b).y} stroke="#0b0716" strokeOpacity={0.75} strokeWidth={9} strokeLinecap="round" />)}
            {ROADS.map(([a, b], i) => <Line key={i} x1={P(a).x} y1={P(a).y} x2={P(b).x} y2={P(b).y} stroke="#ffd0f4" strokeWidth={3} strokeDasharray="7 5" strokeLinecap="round" />)}
            <Path d={metro} fill="none" stroke="#0b0716" strokeOpacity={0.75} strokeWidth={8} strokeLinecap="round" />
            <Path d={metro} fill="none" stroke="#7d9bff" strokeWidth={4} strokeDasharray="2 6" strokeLinecap="round" />
            {m.nodes.map((c) => {
              const p = P(c.id), here = !tr && c.id === m.d;
              return (
                <G key={c.id} transform={`translate(${p.x},${p.y})`}>
                  <Rect x={-58} y={-30} width={116} height={68} rx={18} fill="#000" opacity={0.25} />
                  <Rect x={-58} y={-34} width={116} height={68} rx={18} fill="#140d2a" fillOpacity={0.9} stroke={here ? C.green : '#c9a6ff88'} strokeWidth={here ? 3 : 1.5} />
                  <SvgText fontFamily={sans} y={2} fontSize={22} textAnchor="middle">{c.icon}</SvgText>
                  <SvgText fontFamily={sans} y={24} fontSize={13} fontWeight="700" fill="#f1ecff" textAnchor="middle">{c.name}</SvgText>
                  {c.rum ? <G transform="translate(50,-30)"><Circle r={12} fill="#ffd646" stroke="#1c1630" strokeWidth={2} /><SvgText fontFamily={sans} y={4.5} fontSize={12} textAnchor="middle">🧩</SvgText></G> : null}
                  {c.exit ? <G transform="translate(-50,-30)"><Circle r={12} fill={C.green} stroke="#1c1630" strokeWidth={2} /><SvgText fontFamily={sans} y={4.5} fontSize={12} textAnchor="middle">🚪</SvgText></G> : null}
                  {c.sub ? <G transform="translate(46,26)"><Circle r={9} fill="#2563eb" /><SvgText fontFamily={sans} y={3.5} fontSize={10} fontWeight="800" fill="#fff" textAnchor="middle">M</SvgText></G> : null}
                  {c.van ? <SvgText fontFamily={sans} x={-46} y={30} fontSize={13} textAnchor="middle">🚚</SvgText> : null}
                  {here ? <MapDot cx={0} cy={40} r={7} /> : null}
                </G>
              );
            })}
            {dot ? <MapDot cx={dot.x} cy={dot.y} r={9} /> : null}
          </Svg>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4, paddingTop: 10, paddingHorizontal: 14, paddingBottom: 14 }}>
          <Legend swatch="#ffd0f4" dashed>Road: walk {TRAVEL_MIN.walk} min</Legend>
          <Legend swatch="#6f8cff" dashed>Metro: fare-dodge {TRAVEL_MIN.subway} min</Legend>
          <Text style={font(11, '400', { color: '#b8acdf' })}>🚗 Ask locals for a lift · 🚚 vans go anywhere</Text>
          <Text style={font(11, '400', { color: '#b8acdf' })}>🧩 rumoured clue · 🚪 exit</Text>
          <Text style={font(9, '400', { color: '#7d7399', width: '100%' })}>Map data © OpenStreetMap contributors (ODbL)</Text>
        </View>
      </View>
    </SheetBackdrop>
  );
}
/** The pulsing "you" marker (its own animation: decision 86's fix for the jumping dot). */
function MapDot({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <G>
      <Circle cx={cx} cy={cy} r={r + 3} fill="none" stroke="#ff3ad6" strokeOpacity={0.35} strokeWidth={3} />
      <Circle cx={cx} cy={cy} r={r} fill="#ff3ad6" stroke="#fff" strokeWidth={3} />
    </G>
  );
}
const Legend = ({ swatch, dashed, children }: { swatch: string; dashed?: boolean; children: React.ReactNode }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
    {dashed ? <View style={{ flexDirection: 'row', gap: 4 }}>{[0, 1].map((i) => <View key={i} style={{ width: 3, height: 5, borderRadius: 2, backgroundColor: swatch }} />)}</View>
      : <View style={{ width: 16, height: 5, borderRadius: 3, backgroundColor: swatch }} />}
    <Text style={font(11, '400', { color: '#b8acdf' })}>{children}</Text>
  </View>
);

/** The 📡 overview card: who's out there, then Continue to fly back in and resume (decision 91). */
export function Overview({ maxWidth, bottom }: { maxWidth: number; bottom: number }) {
  const g = useGameObj();
  const o = useGame((x) => {
    if (!x.overview || x.overview.phase === 'in') return null;
    const hs = huntersHere(x.s);
    return { n: hs.length, chasing: hs.filter((h) => h.mode === 'chase').length, searching: hs.filter((h) => h.mode === 'investigate').length, place: `${CITY[x.s.d].icon} ${CITY[x.s.d].name}` };
  });
  if (!o) return null;
  const sub = [o.chasing ? `${o.chasing} chasing you` : '', o.searching ? `${o.searching} searching` : '', 'still on screen for 60 min'].filter(Boolean).join(' · ');
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: bottom + 10, alignItems: 'center', paddingHorizontal: 10 }, slideIn]}
      onLayout={(e) => { g.overviewCard = e.nativeEvent.layout.height + bottom + 20; }}>
      <View style={[panel, { width: '100%', maxWidth, padding: 14, gap: 10 }]}>
        <View>
          <Text style={font(11, '800', { color: C.gold, letterSpacing: 0.5 })}>📡 RADIOS TAPPED · GAME PAUSED</Text>
          <Text style={font(20, '900')}>{`${o.n} hunter${o.n === 1 ? '' : 's'} in ${o.place}`}</Text>
          <Text style={font(12, '500', { color: C.muted })}>{sub}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Continue" onPress={() => g.endOverview()} style={[cta, { minHeight: 52 }]}>
          <Text style={ctaText}>Continue ▶</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}
