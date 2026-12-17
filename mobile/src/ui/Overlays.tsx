// Toasts, the joker hand, the event log and the city map (decisions 71–73, 86).
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { CITY, ROADS } from '../../../src/survival/city';
import { CLUES, JOKER_INFO, TRAVEL_MIN, clock, cluesIn, huntersHere, jokerWait } from '../../../src/survival/sim';
import * as sfx from '../../../src/survival/audio';
import { JOKER_SHORT } from '../game/game';
import { useGame, useGameObj } from './useGame';
import { FocusLevel, Press } from './focus';
import { C, cta, ctaText, font, grad, mono, panel, sans } from './theme';
import { fadeIn, slideIn } from './anim';
import { CityArt, mapCentre, planAt, planSize } from './CityPlan';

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
      <Press noFocus accessibilityLabel="Close" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={onClose} />
      <FocusLevel.Provider value={2}><View style={{ width: '100%', maxWidth }}>{children}</View></FocusLevel.Provider>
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
  <Press accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#ffffff1a', alignItems: 'center', justifyContent: 'center' }}>
    <Text style={font(15)}>✕</Text>
  </Press>
);

/** Joker overlay (decision 71): pauses the game and lays out your hand; tap a card to read it, confirm to play. */
export function Jokers({ maxWidth }: { maxWidth: number }) {
  const g = useGameObj();
  const j = useGame((x) => x.jOpen ? { hand: x.s.jokers, draft: x.s.draft, size: x.handInfo().size, sel: x.jSel, burner: x.s.perks.includes('burner'), wait: x.s.jokers.map((k) => jokerWait(x.s, k)) } : null);
  if (!j) return null;
  const sel = j.sel && (j.sel.kind === 'draft' ? j.draft?.[j.sel.i] : j.hand[j.sel.i]);
  const info = sel ? JOKER_INFO[sel] : null;
  const card = (k: (typeof j.hand)[number], kind: 'hand' | 'draft', i: number) => {
    const on = j.sel?.kind === kind && j.sel.i === i, inf = JOKER_INFO[k], wait = kind === 'hand' ? j.wait[i] : 0;
    return (
      <Press key={`${kind}${i}`} accessibilityRole="button" accessibilityLabel={inf.name} accessibilityState={{ selected: on }} onPress={() => g.selectJoker(kind, i)} autoFocus={on} onFocusPad={() => g.selectJoker(kind, i)} padPress={() => { if (!wait) { g.selectJoker(kind, i); g.confirmJoker(); } }}
        style={[{ flex: 1, alignItems: 'center', gap: 4, paddingTop: 12, paddingBottom: 10, paddingHorizontal: 6, borderRadius: 16, minHeight: 112, transitionProperty: 'transform', transitionDuration: 150 } as never,
          on ? [grad('linear-gradient(180deg, #4a3a7a, #2e2354)'), { transform: [{ translateY: -4 }], boxShadow: 'inset 0 0 0 2px #ffcf33, 0 10px 24px #ffcf3333' }]
            : [grad('linear-gradient(180deg, #33285a, #241c42)'), { boxShadow: 'inset 0 0 0 1.5px #a77bff55, 0 6px 14px #0006' }]]}>
        <View style={[{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' }, grad('radial-gradient(circle at 35% 30%, #ffffff40, #ffffff10)')]}><Text style={{ fontSize: 22 }}>{inf.icon}</Text></View>
        <Text style={font(11.5, '800', { textAlign: 'center', lineHeight: 13 })}>{inf.name}</Text>
        <Text style={font(10, '400', { textAlign: 'center', color: '#cbbdf5', lineHeight: 12 })}>{JOKER_SHORT[k]}</Text>
        {wait ? <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 16, backgroundColor: '#0b0716cc', alignItems: 'center', justifyContent: 'center' }}><Text style={font(12, '800', { color: C.gold })}>🔋 {fmtWait(wait)}</Text></View> : null}
      </Press>
    );
  };
  const empty = Array.from({ length: Math.max(0, j.size - j.hand.length) }, (_, i) => (
    <View key={`e${i}`} style={{ flex: 1, alignItems: 'center', gap: 4, paddingTop: 12, paddingBottom: 10, paddingHorizontal: 6, borderRadius: 16, minHeight: 112, boxShadow: 'inset 0 0 0 1.5px #ffffff1a' }}>
      <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff0a' }}><Text style={{ fontSize: 22, color: '#ffffff40' }}>＋</Text></View>
      <Text style={font(10, '400', { color: C.muted, textAlign: 'center' })}>Recover a 💾 shard to draft one</Text>
    </View>
  ));
  const rows = (items: React.ReactNode[]) => {
    const out: React.ReactNode[][] = [];
    for (let i = 0; i < items.length; i += 3) out.push(items.slice(i, i + 3));
    return out.map((r, i) => <View key={i} style={{ flexDirection: 'row', gap: 8 }}>{r}{r.length < 3 ? Array.from({ length: 3 - r.length }, (_, k) => <View key={`f${k}`} style={{ flex: 1 }} />) : null}</View>);
  };
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'flex-end', alignItems: 'center', padding: 10 }, grad('radial-gradient(120% 70% at 50% 100%, rgba(60,30,120,.55), rgba(4,6,14,.75))'), fadeIn(200)]}>
      <Press noFocus accessibilityLabel="Close jokers" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeJokers()} />
      <FocusLevel.Provider value={2}>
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
              <View style={{ flex: 1 }}><Text style={font(14, '700')}>{info.name}</Text><Text style={font(12.5, '400', { color: '#dcd3f7', marginTop: 3, lineHeight: 17 })}>{info.text} {j.burner ? 'Recharges 6h after you play it.' : 'One use.'}</Text></View>
            </View>
            {j.sel!.kind === 'hand' && j.wait[j.sel!.i] ? (
              <View style={[cta, { backgroundImage: 'none', backgroundColor: '#2a3148', boxShadow: 'none' } as never]}><Text style={[ctaText, { color: '#8792b0' }]}>Recharging · ready in {fmtWait(j.wait[j.sel!.i])}</Text></View>
            ) : (
            <Press accessibilityRole="button" onPress={() => g.confirmJoker()} style={({ pressed }) => [cta, grad('linear-gradient(180deg, #ffd85a, #f0a500)'), { boxShadow: '0 8px 24px #ffbf2e55' }, pressed && { transform: [{ translateY: 1 }] }]}>
              <Text style={[ctaText, { color: '#3a2400' }]}>{j.sel!.kind === 'draft' ? `Take ${info.name}` : `Play ${info.name}`}</Text>
            </Press>
            )}
          </>
        ) : <Text style={font(12, '400', { color: C.muted, textAlign: 'center' })}>Tap a card to read what it does.</Text>}
      </View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}
const fmtWait = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`);
const H4 = ({ children }: { children: React.ReactNode }) => <Text style={font(10.5, '800', { letterSpacing: 1.2, textTransform: 'uppercase', color: C.muted, marginTop: 4 })}>{children}</Text>;

/** The event log; music and sound toggles live here during a run (decision 89). */
export function Log({ maxWidth, maxHeight }: { maxWidth: number; maxHeight: number }) {
  const g = useGameObj();
  const l = useGame((x) => x.logOpen ? { rows: x.s.toasts.slice().reverse().map((t) => ({ time: clock(t.t).split(' · ')[1], text: t.text || `💬 “${t.say}”` })), mus: sfx.musicOn, snd: sfx.soundOn } : null);
  if (!l) return null;
  return (
    <SheetBackdrop onClose={() => g.closeLog()} maxWidth={maxWidth}>
      <View style={[panel, { maxHeight: maxHeight * 0.72, overflow: 'hidden' }]}>
        <Head title="📜 What happened" sub="⏸ Game paused" right={
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <SndBtn label={l.mus ? 'Music on' : 'Music off'} on={l.mus} onPress={() => g.toggleMusic()}>{l.mus ? '🎵' : '🎵̸'}</SndBtn>
            <SndBtn label={l.snd ? 'Sound on' : 'Sound off'} on onPress={() => g.toggleSound()}>{l.snd ? '🔊' : '🔇'}</SndBtn>
            <SndBtn label="Settings" on onPress={() => { g.closeLog(); g.openSettings(); }}>⚙️</SndBtn>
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
  <Press accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,.08)', alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0.45 }}>
    <Text style={{ fontSize: 16 }}>{children}</Text>
  </Press>
);

/** The city map: roads, metro, rumoured clues, the exit; during a trip a dot glides along the road. */
export function CityMap({ maxWidth }: { maxWidth: number }) {
  const g = useGameObj();
  const m = useGame((x) => {
    const s = x.s, tr = s.travel;
    if (!(x.mapOpen || tr) || x.departFx) return null;
    const f = tr ? Math.min(1, Math.max(0, (s.t - tr.depart) / (tr.arrive - tr.depart))) : 0;
    return {
      d: s.d, you: { x: Math.round(s.runner.pos.x / CITY[s.d].grid.W * 200) / 200, y: Math.round(s.runner.pos.y / CITY[s.d].grid.H * 200) / 200 }, tr: tr ? { mode: tr.mode, from: tr.from, to: tr.to, f: Math.round(f * 400) / 400, eta: Math.max(0, Math.ceil(tr.arrive - s.t)) } : null,
      nodes: CITY.map((c) => ({ id: c.id, icon: c.icon, name: c.name, rum: !!cluesIn(s, c.id), exit: s.runner.clues >= CLUES && s.exit.d === c.id, sub: c.hasSubway, van: c.hasVans })),
    };
  });
  if (!m) return null;
  const W = 340, H = 500, P = (id: number) => mapCentre(id, W, H);
  const metroIds = CITY.filter((c) => c.hasSubway).map((c) => c.id);
  const station = (id: number) => { const s = CITY[id].grid.cells('S')[0], o = planAt(id, W, H); return s ? { x: o.x + (s.x + 0.5) * 4, y: o.y + (s.y + 0.5) * 4 } : P(id); };
  const metro = metroIds.map((id, i) => `${i ? 'L' : 'M'}${station(id).x},${station(id).y}`).join(' ');
  const tr = m.tr;
  const dot = tr ? { x: P(tr.from).x + (P(tr.to).x - P(tr.from).x) * tr.f, y: P(tr.from).y + (P(tr.to).y - P(tr.from).y) * tr.f } : null;
  const title = tr ? `${{ walk: '🚶 Walking', lift: '🚗 Riding', subway: '🚇 Riding the metro', van: '🚚 Hiding in a van' }[tr.mode]} to ${CITY[tr.to].name}` : '🗺️ City map';
  return (
    <SheetBackdrop onClose={() => g.closeMap()} maxWidth={maxWidth}>
      <View style={[panel, { overflow: 'hidden' }]}>
        <Head title={title} sub={tr ? undefined : '⏸ Game paused'} right={tr ? <Text style={font(11, '700', { color: C.gold })}>Arriving in {tr.eta} min</Text> : <RoundX onPress={() => g.closeMap()} />} />
        <View style={[{ marginHorizontal: 6, borderRadius: 16, overflow: 'hidden' }, grad('radial-gradient(90% 80% at 50% 40%, #241d40, #160f2a)')]}>
          <Svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ aspectRatio: W / H }}>
            <CityArt W={W} H={H} here={tr ? -1 : m.d} metro={metro} />
            {m.nodes.map((c) => {
              const p = P(c.id), here = !tr && c.id === m.d;
              return (
                <G key={c.id} transform={`translate(${p.x},${p.y})`}>
                  <G transform={`translate(0,${planSize(c.id).h / 2 + 11})`}>
                    <Rect x={-50} y={-10} width={100} height={22} rx={11} fill="#000" opacity={0.3} />
                    <Rect x={-50} y={-12} width={100} height={22} rx={11} fill="#2c2350" stroke={here ? C.green : '#a77bff88'} strokeWidth={here ? 2 : 1} />
                    <SvgText fontFamily={sans} x={-38} y={4} fontSize={12} textAnchor="middle">{c.icon}</SvgText>
                    <SvgText fontFamily={sans} x={6} y={3.5} fontSize={11.5} fontWeight="800" fill="#f1ecff" textAnchor="middle">{c.name}</SvgText>
                  </G>
                  {c.rum ? <G transform={`translate(${planSize(c.id).w / 2 - 2},${-planSize(c.id).h / 2 + 2})`}><Circle r={12} fill="#2ee6ff" stroke="#1c1630" strokeWidth={2} /><SvgText fontFamily={sans} y={4.5} fontSize={12} textAnchor="middle">💾</SvgText></G> : null}
                  {c.exit ? <G transform={`translate(${-planSize(c.id).w / 2 + 2},${-planSize(c.id).h / 2 + 2})`}><Circle r={12} fill={C.green} stroke="#1c1630" strokeWidth={2} /><SvgText fontFamily={sans} y={4.5} fontSize={12} textAnchor="middle">🚪</SvgText></G> : null}
                  {here ? <MapDot cx={(m.you.x - 0.5) * planSize(c.id).w} cy={(m.you.y - 0.5) * planSize(c.id).h} r={6} /> : null}
                </G>
              );
            })}
            {dot ? <MapDot cx={dot.x} cy={dot.y} r={9} /> : null}
          </Svg>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4, paddingTop: 10, paddingHorizontal: 14, paddingBottom: 14 }}>
          <Legend swatch="#3a3263">Road: walk {TRAVEL_MIN.walk} min</Legend>
          <Legend swatch="#6f8cff" dashed>Metro: fare-dodge {TRAVEL_MIN.subway} min</Legend>
          <Text style={font(11, '400', { color: '#b8acdf' })}>🚗 Ask locals for a lift · 🚚 vans go anywhere</Text>
          <Text style={font(11, '400', { color: '#b8acdf' })}>💾 shard signal · 🚪 backdoor</Text>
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
    const s = x.s, e = s.escort;
    if (x.overview.kind === 'bed' && e) {
      const blocks = Math.max(1, Math.round((Math.abs(e.at.x - s.runner.pos.x) + Math.abs(e.at.y - s.runner.pos.y)) / 24));
      const host = e.npc === null ? null : s.npcs[e.npc];
      if (e.lift !== undefined) return { kicker: '🚗 A LIFT · GAME PAUSED', title: `${host?.name ?? 'Their'}'s car, ${blocks} block${blocks === 1 ? '' : 's'} away`, sub: `Walk to the car together, then they drive you to ${CITY[e.lift].icon} ${CITY[e.lift].name}. Spotted on the way, the lift is off.` };
      return e.npc === null
        ? { kicker: '🏠 SAFEHOUSE · GAME PAUSED', title: `${blocks} block${blocks === 1 ? '' : 's'} from here`, sub: "Get there unseen and it's yours till morning. Spotted on the way, it's burned." }
        : { kicker: '🛋️ A COUCH FOR THE NIGHT · GAME PAUSED', title: `${host?.name ?? 'Their'}'s place, ${blocks} block${blocks === 1 ? '' : 's'} away`, sub: 'Walk with them. If a hunter spots you on the way, the offer is off.' };
    }
    const hs = huntersHere(s);
    const chasing = hs.filter((h) => h.mode === 'chase').length, searching = hs.filter((h) => h.mode === 'investigate').length;
    return {
      kicker: '📡 RADIOS TAPPED · GAME PAUSED', title: `${hs.length} hunter${hs.length === 1 ? '' : 's'} in ${CITY[s.d].icon} ${CITY[s.d].name}`,
      sub: [chasing ? `${chasing} chasing you` : '', searching ? `${searching} searching` : '', `tracked for ${Math.max(0, Math.round(s.revealUntil - s.t))} min`].filter(Boolean).join(' · '),
    };
  });
  if (!o) return null;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: bottom + 10, alignItems: 'center', paddingHorizontal: 10 }, slideIn]}
      onLayout={(e) => { g.overviewCard = e.nativeEvent.layout.height + bottom + 20; }}>
      <View style={[panel, { width: '100%', maxWidth, padding: 14, gap: 10 }]}>
        <View>
          <Text style={font(11, '800', { color: C.gold, letterSpacing: 0.5 })}>{o.kicker}</Text>
          <Text style={font(20, '900')}>{o.title}</Text>
          <Text style={font(12, '500', { color: C.muted })}>{o.sub}</Text>
        </View>
        <Press accessibilityRole="button" accessibilityLabel="Continue" onPress={() => g.endOverview()} autoFocus level={2} style={[cta, { minHeight: 52 }]}>
          <Text style={ctaText}>Continue ▶</Text>
        </Press>
      </View>
    </Animated.View>
  );
}
