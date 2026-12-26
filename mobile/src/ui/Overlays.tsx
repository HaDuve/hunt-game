// The joker hand, the event log and the city map (decisions 71–73, 86).
import { CAT, DECK } from '../../../src/survival/names';
import { Jobs } from './Rewards';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { CITY } from '../../../src/survival/city';
import type { TravelMode } from '../../../src/survival/sim';
import type { Pos } from '../../../src/survival/world';
import { JOKER_INFO, shardsNeeded, gpsGoal, goalIcon, RIVALS, clock, huntersHere, jokerRunning, jokerWait, inkOn, rivalColour, rumoured } from '../../../src/survival/sim';
import * as sfx from '../../../src/survival/audio';
import { JOKER_SHORT, type Game } from '../game/game';
import { JOKER_DEFS, JOKER_GROUPS, type Joker } from '../../../src/survival/jokers';
import { RARITY } from '../../../src/survival/rpg';
/** A hack card's rarity line: common, rare, epic, legendary (same tones as the level-up cards). */
const HACK_TONE = [T.ink2, T.cyan, T.magenta, T.amber] as const;
import { GPS } from '../../../src/survival/render';
import { pinOnPlan } from '../../../src/survival/gpsPin';
import { fmtLeft } from '../game/timeLeft';
import { useGame, useGameObj } from './useGame';
import { FocusLevel, nav, Press } from './focus';
import { MarkPill, viewOf } from './Mark';
import { FRAME } from './DollScene';
import { A, C, DOLL, font, grad, panel, r, RAW, sans, T, TOUCH, TOUCH_SM, type, u, word } from './theme';
import { Icon, IconG, IconText, splitLead } from './Icon';
import { HR, hudKey, token, well } from './hudLook';
import { Badge, Btn, CloseBtn, IconBtn, Kicker, MicroGrid, Paused, Section, SheetHead } from './kit';
import { fadeIn, slideIn, youRing } from './anim';
import { allReadouts } from './readouts';
import { youTagAt, youTagText, youTagWidth } from './youTag';
import { CityArt, DistrictLabel, YOU_GLOW, YouGlow, YouHere, mapCentre, metroPath, planBox } from './CityPlan';
import { MapMarks, MARK_CARD, baseMarks, type MapMark } from './MapMarks';
import { exitOnPlan, pointAlong, routeProgress, transferRoute } from './mapGeom';
import { MapHotspots, districtCard } from './MapHotspots';
import { t } from '../../../src/survival/i18n';

/** A dimmed backdrop with a bottom sheet; tapping outside closes it. */
export function SheetBackdrop({ onClose, children, maxWidth }: { onClose: () => void; children: React.ReactNode; maxWidth: number }) {
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.72), justifyContent: 'flex-end', alignItems: 'center', padding: u(10) }, fadeIn(200)]}>
      <Press noFocus accessibilityLabel={t('Close')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={onClose} />
      <FocusLevel.Provider value={2}><View style={{ width: '100%', maxWidth: u(maxWidth) }}>{children}</View></FocusLevel.Provider>
    </Animated.View>
  );
}
const Head = ({ title, icon, kicker, paused, right }: { title: string; icon?: string; kicker?: string; paused?: boolean; right?: React.ReactNode }) => (
  <View style={{ paddingTop: u(14), paddingHorizontal: u(14), paddingBottom: u(8) }}>
    <SheetHead title={title} icon={icon} kicker={kicker} paused={paused} right={right} />
  </View>
);
const RoundX = ({ onPress, label = t('Close') }: { onPress: () => void; label?: string }) => <CloseBtn onPress={onPress} label={label} />;

/** A phone on its side: the new hacks and your deck sit side by side, and the buttons share a row. */
const SHORT = 560;
/** Joker overlay (decision 71): pauses the game and lays out your hand; tap a card to read it, confirm to play. The cards
 *  scroll if they must; the buttons under them always show. */
export function Jokers({ maxWidth, width, height }: { maxWidth: number; width: number; height: number }) {
  const g = useGameObj();
  const j = useGame((x) => x.jOpen ? { hand: x.s.jokers, draft: x.s.draft, size: x.handInfo().size, sel: x.jSel, skip: x.canSkip(), burner: x.s.perks.includes('burner'), wait: x.s.jokers.map((k) => jokerWait(x.s, k)), live: x.s.jokers.map((k) => jokerRunning(x.s, k)) } : null);
  // A full deck asks which hack the new one replaces (decision 215): the ring goes down to your deck, and stays there until
  // you pick one or go back to the new hacks.
  const swap = j?.sel?.swap, open = !!j;
  useEffect(() => { if (open) nav.refocus(); }, [open, swap]);
  // A mouse over a card previews its text without picking it (W1 "jokers hover preview").
  const [peek, setPeek] = useState<{ kind: 'hand' | 'draft'; i: number } | null>(null);
  if (!j) return null;
  const sel = j.sel && (j.sel.kind === 'draft' ? j.draft?.[j.sel.i] : j.hand[j.sel.i]);
  const pk = peek && (peek.kind === 'draft' ? j.draft?.[peek.i] : j.hand[peek.i]);
  const info = pk ? JOKER_INFO[pk] : sel ? JOKER_INFO[sel] : null;
  const card = (k: (typeof j.hand)[number], kind: 'hand' | 'draft', i: number) => {
    const picked = j.sel?.kind === kind && j.sel.i === i, inf = JOKER_INFO[k], wait = kind === 'hand' && swap === undefined ? j.wait[i] : 0;
    // While you replace one: the new hack stays lit, the old one that goes is red.
    const goes = picked && swap !== undefined, on = picked || (kind === 'draft' && swap === i), tone = goes ? T.danger : T.amber;
    return (
      <Press key={`${kind}${i}`} accessibilityRole="button" accessibilityLabel={inf.name} accessibilityState={{ selected: on }} onPress={() => g.selectJoker(kind, i)} autoFocus={picked} noFocus={kind === 'draft' && swap !== undefined} onFocusPad={() => { if (!picked) g.selectJoker(kind, i); }} padLocked={!!wait} padPress={() => { g.selectJoker(kind, i); g.confirmJoker(); }} sound="none"
        onHoverIn={() => setPeek({ kind, i })} onHoverOut={() => setPeek((p) => (p && p.kind === kind && p.i === i ? null : p))}
        style={(st) => [{ cursor: 'pointer' } as never, { flex: 1, alignItems: 'center', gap: u(5), paddingTop: u(12), paddingBottom: u(10), paddingHorizontal: u(6), borderRadius: u(r.sm), minHeight: u(116), borderWidth: 1, transitionProperty: 'transform', transitionDuration: 150 } as never,
          on ? { backgroundColor: `${tone}14`, borderColor: tone, transform: [{ translateY: u(-4) }], boxShadow: `0 10px 24px ${A.black(0.45)}, 0 0 0 1px ${tone}33` }
            : { backgroundColor: (st as { hovered?: boolean }).hovered ? A.white(0.09) : T.wellHi, borderColor: (st as { hovered?: boolean }).hovered ? T.lineHi : T.line, boxShadow: `inset 0 1px 0 ${A.white(0.06)}, 0 6px 14px ${A.black(0.35)}`, transform: [{ translateY: u(st.pressed ? 1 : 0) }] },
          DOLL ? { ...hudKey({ hov: !!(st as { hovered?: boolean }).hovered, down: st.pressed, tone: on ? tone : undefined }), ...(on ? { transform: [{ translateY: u(-4) }] } : null) } : null]}>
        {DOLL ? <View pointerEvents="none" style={{ position: 'absolute', left: u(14), right: u(14), top: 0, height: u(4), borderBottomLeftRadius: u(4), borderBottomRightRadius: u(4), backgroundColor: HACK_TONE[JOKER_DEFS[k].rarity] }} /> : null}
        <View style={DOLL ? token(46, on ? tone : undefined) : { width: u(44), height: u(44), borderRadius: r.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? `${tone}26` : `${tone}12`, borderWidth: 1, borderColor: `${tone}${on ? '99' : '44'}` }}><Icon e={inf.icon} size="xl" color={tone} /></View>
        <Text style={word('sm', '800', { textAlign: 'center', lineHeight: u(13.5) })}>{inf.name}</Text>
        <Text style={[type.tele('micro', HACK_TONE[JOKER_DEFS[k].rarity]), { letterSpacing: u(1) }]}>{RARITY[JOKER_DEFS[k].rarity].name.toUpperCase()}</Text>
        <Text style={font('xs', '500', { textAlign: 'center', color: DOLL ? T.ink2 : T.muted, lineHeight: u(12.5) })}>{JOKER_SHORT[k]}</Text>
        {wait ? <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: u(r.sm), backgroundColor: A.void(0.82), alignItems: 'center', justifyContent: 'center', gap: u(4) }}><Icon e={kind === 'hand' && j.live[i] ? inf.icon : 'battery'} size="lg" color={T.amber} /><Text style={type.num('md', '800')}>{kind === 'hand' && j.live[i] ? 'RUNNING' : fmtLeft(wait)}</Text></View> : null}
      </Press>
    );
  };
  const empty = Array.from({ length: Math.max(0, j.size - j.hand.length) }, (_, i) => (
    <View key={`e${i}`} style={{ flex: 1, alignItems: 'center', gap: u(5), paddingTop: u(12), paddingBottom: u(10), paddingHorizontal: u(6), borderRadius: u(r.sm), minHeight: u(116), borderWidth: 1, borderColor: T.line, borderStyle: 'dashed', ...(DOLL ? { ...well(HR.key), borderWidth: 0 } : null) }}>
      <View style={{ width: u(44), height: u(44), borderRadius: r.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: T.well }}><Icon e="plus" size="lg" color={T.faint} /></View>
      {i === 0 ? <Text style={font('xs', '500', { color: T.muted, textAlign: 'center', lineHeight: u(12.5) })}>{t('Next shard loads one')}</Text> : null}
    </View>
  ));
  const rows = (items: React.ReactNode[]) => {
    const out: React.ReactNode[][] = [];
    for (let i = 0; i < items.length; i += 3) out.push(items.slice(i, i + 3));
    return out.map((r, i) => <View key={i} style={{ flexDirection: 'row', gap: u(8) }}>{r}{r.length < 3 ? Array.from({ length: 3 - r.length }, (_, k) => <View key={`f${k}`} style={{ flex: 1 }} />) : null}</View>);
  };
  const side = !!j.draft && height < SHORT && width > 640, grow = side ? { flex: 1 } : undefined;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'flex-end', alignItems: 'center', padding: u(10) }, grad(`radial-gradient(120% 70% at 50% 100%, ${A.amber(0.10)}, ${A.void(0.82)} 70%)`), fadeIn(200)]}>
      <Press noFocus accessibilityLabel={t('Close {0}', CAT.joker.many)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeJokers()} />
      <FocusLevel.Provider value={2}>
      <View style={[panel, { width: '100%', maxWidth: u(side ? Math.min(width, 860) : maxWidth), maxHeight: u(height), padding: u(side ? 10 : 14), gap: u(side ? 4 : 10), overflow: 'hidden' }]}>
        <MicroGrid opacity={0.35} />
        <SheetHead title={CAT.joker.Many} icon={CAT.joker.glyph} kicker={side ? undefined : t('One-shot exploits')} paused={!side} right={swap === undefined ? <RoundX onPress={() => g.closeJokers()} /> : (
          <View style={{ flexDirection: 'row', gap: u(8) }}>
            <IconBtn icon="chevL" label={t('Back to the new {0}', CAT.joker.many)} onPress={() => g.unswap()} size={TOUCH_SM} sound="back" pad="b" />
            <CloseBtn onPress={() => g.closeJokers()} pad={null} />
          </View>
        )} />
        <ScrollView style={{ flexGrow: 0, flexShrink: 1, marginHorizontal: u(-6) }} contentContainerStyle={{ gap: u(10), paddingHorizontal: u(6), paddingVertical: u(4) }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: side ? 'row' : 'column', gap: u(side ? 16 : 10) }}>
        {j.draft ? <View style={[{ gap: u(10) }, side ? { flex: 1 } : null]}><H4>{t('New {0}: pick one', CAT.joker.one)}</H4>{rows(j.draft.map((k, i) => card(k, 'draft', i)))}</View> : null}
        <View style={[{ gap: u(10) }, side ? { flex: 1 } : null]}>
        <H4>{swap !== undefined ? t('Your {0} is full: pick the {1} to replace', DECK.one, CAT.joker.one) : t('Your {0} · {1}/{2}', DECK.one, j.hand.length, j.size)}</H4>
        {rows([...j.hand.map((k, i) => card(k, 'hand', i)), ...empty])}
        </View>
        </View>
        {info && sel ? (
            <View style={{ flexDirection: 'row', gap: u(12), alignItems: 'center', backgroundColor: T.well, borderWidth: 1, borderColor: T.edge, borderRadius: u(r.sm), paddingVertical: u(11), paddingHorizontal: u(12), ...(DOLL ? { ...well(HR.key), borderWidth: 0 } : null) }}>
              <Icon e={info.icon} size="xxl" color={T.amber} />
              <View style={{ flex: 1 }}><Text style={type.label('base')}>{info.name}</Text><Text style={[type.tele('micro', T.muted), { marginTop: u(2) }]}>{`${JOKER_GROUPS[JOKER_DEFS[(pk || sel) as Joker].group].name} · ${RARITY[JOKER_DEFS[(pk || sel) as Joker].rarity].name}`}</Text><Text style={[type.body('md'), { marginTop: u(3) }]}>{info.text} <Text style={{ color: T.muted }}>{swap !== undefined && !pk ? t('{0} takes its place.', JOKER_INFO[j.draft![swap]].name) : j.burner ? t('Recompiles 6 h after its effect ends.') : t('Burned when you run it.')}</Text></Text></View>
            </View>
        ) : null}
        </ScrollView>
        {(info && sel) || j.skip ? (
          <View style={{ flexDirection: side ? 'row' : 'column', gap: u(10), alignItems: side ? 'center' : 'stretch' }}>
            {!sel ? null : j.sel!.kind === 'hand' && swap === undefined && j.wait[j.sel!.i] ? (
              j.live[j.sel!.i]
                ? <Btn style={grow} tier="primary" size="lg" locked={t('Still running: the burner recharges once it ends')} onPress={() => {}}>{t('Running · recharges after it ends')}</Btn>
                : <Btn style={grow} tier="primary" size="lg" locked={t('The burner recharges: ready in {0}', fmtLeft(j.wait[j.sel!.i]))} onPress={() => {}}>{t('Recharging · ready in {0}', fmtLeft(j.wait[j.sel!.i]))}</Btn>
            ) : (
              <Btn style={grow} tier="primary" size="lg" sound="none" onPress={() => g.confirmJoker()}>{swap !== undefined ? t('Replace {0}', JOKER_INFO[sel].name) : j.sel!.kind === 'draft' ? t('Load {0}', JOKER_INFO[sel].name) : t('Run {0}', JOKER_INFO[sel].name)}</Btn>
            )}
            {j.skip ? (
              <Btn sound="none" onPress={() => g.skipDraft()}>{t('Skip: keep your {0}', DECK.one)}</Btn>
            ) : null}
          </View>
        ) : null}
      </View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}
const H4 = ({ children }: { children: string }) => <Section>{children}</Section>;

/** The event log; music and sound toggles live here during a run (decision 89). */
export function Log({ maxWidth, maxHeight }: { maxWidth: number; maxHeight: number }) {
  const g = useGameObj();
  const l = useGame((x) => x.logOpen && x.logView === 'log' ? { rows: x.s.toasts.slice().reverse().map((tm) => ({ time: clock(tm.t).split(' · ')[1], text: tm.text || `💬 “${tm.say}”` })), mus: sfx.musicOn, snd: sfx.soundOn, bare: !!x.s.setup.street } : null);
  const signs = useGame((x) => x.logOpen && x.logView === 'signs');
  if (signs) return <Signs maxWidth={maxWidth} maxHeight={maxHeight} />;
  if (!l) return null;
  return (
    <SheetBackdrop onClose={() => g.closeLog()} maxWidth={maxWidth}>
      <View style={[panel, { maxHeight: u(maxHeight * 0.72), overflow: 'hidden' }]}>
        <Head title={t('What happened')} icon="log" kicker={t('Event log')} paused right={
          <View style={{ flexDirection: 'row', gap: u(6), alignItems: 'center' }}>
            <IconBtn icon="music" label={l.mus ? t('Music on') : t('Music off')} on={l.mus} onPress={() => g.toggleMusic()} size={34} />
            <IconBtn icon={l.snd ? 'sound' : 'mute'} label={l.snd ? t('Sound on') : t('Sound off')} on={l.snd} onPress={() => g.toggleSound()} size={34} />
            <IconBtn icon="gear" label={t('Settings')} onPress={() => { g.closeLog(); g.openSettings(); }} size={34} />
            <RoundX onPress={() => g.closeLog()} />
          </View>} />
        {l.bare ? null : <View style={{ paddingHorizontal: u(14), paddingBottom: u(8), alignItems: 'flex-start' }}><Btn tier="ghost" size="sm" onPress={() => g.openSigns()}>{t('What the signs mean')}</Btn></View>}
        <Jobs />
        <ScrollView style={{ paddingHorizontal: u(14) }} contentContainerStyle={{ paddingTop: u(4), paddingBottom: u(14) }}>
          {l.rows.length ? l.rows.map((r, i) => (
            <View key={i} style={[{ flexDirection: 'row', gap: u(10), paddingVertical: u(9), borderBottomWidth: 1, borderBottomColor: T.edge, alignItems: 'flex-start' }, DOLL ? { ...well(), borderBottomWidth: 0, marginBottom: u(6), paddingHorizontal: u(10), ...(i ? null : { borderLeftWidth: 3, borderLeftColor: T.cyan }) } : null]}>
              <Text style={[type.tele('xs', T.cyan), { paddingTop: u(2), letterSpacing: u(0.5) }]}>{r.time}</Text>
              <View style={{ flex: 1 }}><IconText style={type.body('md')} color={T.ink2} size={15}>{r.text}</IconText></View>
            </View>
          )) : <Text style={[type.meta('md'), { paddingVertical: u(8) }]}>{t('Nothing yet.')}</Text>}
        </ScrollView>
      </View>
    </SheetBackdrop>
  );
}
/** The one question before a run is left (menu audit, 1). Nothing is lost by leaving, so both answers are plain keys. */
export function LeaveAsk({ maxWidth }: { maxWidth: number }) {
  const g = useGameObj();
  const open = useGame((x) => x.leaveAsk);
  if (!open) return null;
  return (
    <SheetBackdrop onClose={() => g.closeLeave()} maxWidth={maxWidth}>
      <Animated.View style={[panel, slideIn, { padding: u(16), gap: u(14) }]}>
        <Text style={[type.title('lg'), { textAlign: 'center' }]}>{t('Leave this run? It is saved.')}</Text>
        <View style={{ flexDirection: 'row', gap: u(8) }}>
          <Btn style={{ flex: 1 }} onPress={() => g.leaveRun()}>{t('Leave now')}</Btn>
          <Btn tier="primary" autoFocus style={{ flex: 1.5 }} onPress={() => g.keepRunning()}>{t('Keep running')}</Btn>
        </View>
      </Animated.View>
    </SheetBackdrop>
  );
}
/** Every sign on the console with its name, how it stands and what it means, in the order the console shows them. Behind a
 *  tap on the console, and a button in the log for the keyboard and a controller. */
function Signs({ maxWidth, maxHeight }: { maxWidth: number; maxHeight: number }) {
  const g = useGameObj(), rows = useGame(allReadouts);
  return (
    <SheetBackdrop onClose={() => g.closeLog()} maxWidth={maxWidth}>
      <View style={[panel, { maxHeight: u(maxHeight * 0.8), overflow: 'hidden' }]}>
        <Head title={t('What the signs mean')} paused right={<RoundX onPress={() => g.closeLog()} />} />
        <ScrollView style={{ paddingHorizontal: u(14) }} contentContainerStyle={{ paddingTop: u(4), paddingBottom: u(14), gap: u(12) }}>
          {rows.map((x) => (
            <View key={x.title} style={{ flexDirection: 'row', gap: u(10), alignItems: 'flex-start' }}>
              <View style={token(34, x.tone)}><Icon e={x.icon} size="lg" color={x.tone} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={word('base', '800', { color: T.ink })}>{x.title}{x.sub ? <Text style={font('md', '700', { color: x.tone })}>{`  ${x.sub}`}</Text> : null}</Text>
                <Text style={font('md', '500', { color: T.ink2 })}>{x.text}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
    </SheetBackdrop>
  );
}
/** ❚❚ / ▶ for the moments the dock is out of reach: on the trip's map and during its two camera shots. */
function PauseBtn({ held }: { held: boolean }) {
  const g = useGameObj();
  return <IconBtn noFocus icon={held ? 'play' : 'pause'} label={held ? t('Continue') : t('Pause')} onPress={() => g.togglePause()} on={held} size={TOUCH} pad="start" sound="none" />;
}
/** Setting off and arriving: the dock is away, so the pause button floats where it was. */
export function ShotPause({ bottom }: { bottom: number }) {
  const m = useGame((x) => ((x.departFx || x.arriveFx) && !x.s.result ? { held: x.onHold() } : null));
  if (!m) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: u(bottom + 16), alignItems: 'center', gap: u(8) }}>
      {m.held ? <View><Paused /></View> : null}
      <PauseBtn held={m.held} />
    </View>
  );
}
/** What the city map shows, read from the game (redrawn only when it changes). */
const stationAt = (d: number): Pos => CITY[d].grid.spots('S')[0];
export const cityMapData = (x: Game) => {
    const s = x.s, tr = s.travel;
    if (!(x.mapOpen || tr) || x.departFx) return null;
    return {
      held: x.onHold(),
      // During a trip you're still where you set off (the sim moves you on arrival): the route starts there.
      d: s.d, you: { x: Math.round(s.runner.pos.x / CITY[s.d].grid.W * 200) / 200, y: Math.round(s.runner.pos.y / CITY[s.d].grid.H * 200) / 200 },
      tr: tr ? { mode: tr.mode, from: tr.from, to: tr.to, at: tr.at, start: tr.loop && tr.loop.passed ? stationAt(tr.from) : s.runner.pos, eta: Math.max(0, Math.ceil(tr.arrive - s.t)) } : null,
      // Other hackers' last pings (QA feedback): where the corp last placed them; old pings fade.
      rivals: (s.rivals ?? []).filter((x) => x.caught === null && x.last).map((x) => ({ name: x.name, c: rivalColour(x), d: x.last!.d, x: Math.round(x.last!.at.x / CITY[x.last!.d].grid.W * 200) / 200, y: Math.round(x.last!.at.y / CITY[x.last!.d].grid.H * 200) / 200, fade: Math.round(Math.max(0.35, 1 - (s.t - x.last!.t) / (RIVALS.shown * 2)) * 10) / 10 })),
      crew: (s.rivals ?? []).map((x) => ({ name: x.name, c: rivalColour(x), out: x.caught !== null })),
      // Each known signal's search area, in the district's plan (0..1 of its width and height).
      signals: s.clues.filter((c) => c.known).map((c) => ({ d: c.d, x: Math.round(c.hint.x / CITY[c.d].grid.W * 400) / 400, y: Math.round(c.hint.y / CITY[c.d].grid.H * 400) / 400, r: Math.round(c.r / CITY[c.d].grid.W * 400) / 400 })),
      // Where you're headed (decision 138): the same gold pin as on the street.
      goal: (() => { const e = tr ? null : gpsGoal(s); return e ? { d: s.d, icon: goalIcon(e), x: Math.round(e.at.x / CITY[s.d].grid.W * 200) / 200, y: Math.round(e.at.y / CITY[s.d].grid.H * 200) / 200 } : null; })(),
      nodes: CITY.map((c) => ({ id: c.id, icon: c.icon, name: c.name, rum: !!rumoured(s, c.id), exit: s.runner.clues >= shardsNeeded(s) && s.exit.d === c.id ? { x: s.exit.at.x, y: s.exit.at.y } : null, sub: c.hasSubway, van: c.hasVans, sig: s.clues.some((k) => k.known && k.d === c.id), seen: c.id === s.d ? huntersHere(s).length : undefined })),
      // Your waypoint (pressing the map sets it).
      // Exactly where it was pressed (owner feedback: no rounding, no snapping to a street).
      pin: x.gpsPin ? { d: x.gpsPin.d, ...pinOnPlan(x.gpsPin) } : null,
      // On the metro's loop: the station coming up, what staying on risks, and the way out.
      loop: tr?.loop && x.mark() ? viewOf(x.mark()!) : null,
    };
};
/** The city map: roads, metro, the shard signals you've heard of (their search area to scale), the exit; during a trip your pin glides along the road. Every icon explains itself on hover (MapMarks). */
export function CityMap({ maxWidth }: { maxWidth: number }) {
  const g = useGameObj();
  const m = useGame(cityMapData);
  if (!m) return null;
  const W = 340, H = 500, P = (id: number) => mapCentre(id, W, H);
  const metro = metroPath(W, H);
  const tr = m.tr;
  const title = tr ? t('{0} to {1}', { walk: t('Walking'), lift: t('Riding'), subway: t('Riding the metro'), van: t('Hiding in a van') }[tr.mode], CITY[tr.to].name) : t('City map');
  const titleIcon = tr ? { walk: 'walk', lift: 'car', subway: 'metro', van: 'van' }[tr.mode] : 'map';
  const pick = (id: number, fx: number, fy: number) => g.setPin(id, fx, fy);
  const card = (id: number) => { const n = m.nodes[id]; return districtCard(id, { here: id === m.d, hunters: n.seen, signal: n.sig, rumour: n.rum, exit: !!n.exit, pin: m.pin?.d === id }, id === m.d ? t('Press to set a waypoint here') : t('Press to route there')); };
  const marks = cityMarks(m, W, H, card);
  // Your pin and tag go over everything else on the map, so no district, icon or name can hide you.
  const home = P(m.d), plan = planBox(m.d, W, H), you = { x: home.x + (m.you.x - 0.5) * plan.w, y: home.y + (m.you.y - 0.5) * plan.h };
  return (
    <SheetBackdrop onClose={() => g.closeMap()} maxWidth={maxWidth}>
      <View style={[panel, { overflow: 'hidden' }]}>
        <Head title={title} icon={titleIcon} kicker={tr ? `${t('In transit')} · ${t('{0} min', tr.eta)}` : t('Surveillance grid')} paused={!tr || m.held} right={tr ? <PauseBtn held={m.held} /> : <RoundX onPress={() => g.closeMap()} />} />
        <View style={[{ marginHorizontal: u(8), borderRadius: u(r.sm), overflow: 'hidden', borderWidth: 1, borderColor: T.line }, grad(`radial-gradient(90% 80% at 50% 40%, ${T.sheet}, ${T.void})`), DOLL ? FRAME : null]}>
          <Svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ aspectRatio: W / H }}>
            <CityArt W={W} H={H} here={tr ? -1 : m.d} metro={metro} />
            {tr ? null : <YouGlow {...you} />}
            {m.nodes.map((c) => {
              const p = P(c.id), here = !tr && c.id === m.d;
              return (
                <G key={c.id} transform={`translate(${p.x},${p.y})`}>
                  <DistrictLabel id={c.id} W={W} H={H} tone={here ? T.mint : undefined} />
                  {m.signals.filter((x) => x.d === c.id).map((x, i) => {
                    const w = planBox(c.id, W, H).w, h = planBox(c.id, W, H).h, R = Math.max(3, x.r * w);
                    return <Circle key={i} cx={(x.x - 0.5) * w} cy={(x.y - 0.5) * h} r={R} fill={T.cyan} fillOpacity={0.16} stroke={T.cyan} strokeWidth={1.4} strokeDasharray="3 2.5" />;
                  })}
                  {c.rum ? <G transform={`translate(${planBox(c.id, W, H).w / 2 - 2},${-planBox(c.id, W, H).h / 2 + 2})`}><Circle r={12} fill={T.cyan} stroke={T.void} strokeWidth={2} /><IconG e="signal" x={0} y={0} size={13} color={T.void} weight={2.2} /></G> : null}
                  {c.exit ? <G transform={`translate(${exitOnPlan(c.id, c.exit, W, H).x},${exitOnPlan(c.id, c.exit, W, H).y})`}><Circle r={12} fill={T.mint} stroke={T.void} strokeWidth={2} /><IconG e="door" x={0} y={0} size={14} color={T.void} weight={2.2} /></G> : null}
                  {m.rivals.filter((x) => x.d === c.id).map((x) => {
                    const cx = (x.x - 0.5) * planBox(c.id, W, H).w, cy = (x.y - 0.5) * planBox(c.id, W, H).h;
                    return (
                      <G key={x.name} opacity={x.fade}>
                        <Circle cx={cx} cy={cy} r={9} fill={`${x.c}33`} stroke={x.c} strokeWidth={1.6} strokeDasharray="2 3" />
                        <Circle cx={cx} cy={cy} r={2.4} fill={x.c} stroke={T.void} strokeWidth={0.8} />
                        {/* A solid tag in their hoodie colour, so the name reads over any district plan. */}
                        <Rect x={cx - (x.name.length * 7.2 + 10) / 2} y={cy - 26} width={x.name.length * 7.2 + 10} height={14} rx={3} fill={x.c} stroke={T.void} strokeWidth={1.2} />
                        <SvgText fontFamily={sans} x={cx} y={cy - 15.8} fontSize={10} fontWeight="800" fill={inkOn(x.c)} textAnchor="middle">{x.name.toUpperCase()}</SvgText>
                      </G>
                    );
                  })}
                  {m.goal && m.goal.d === c.id ? (
                    <G transform={`translate(${(m.goal.x - 0.5) * planBox(c.id, W, H).w},${(m.goal.y - 0.5) * planBox(c.id, W, H).h})`}>
                      <Circle r={13} fill="none" stroke={GPS} strokeOpacity={0.45} strokeWidth={1.5} />
                      <Circle r={9} fill={GPS} stroke={T.void} strokeWidth={2} />
                      <IconG e={m.goal.icon} x={0} y={0} size={11} color={T.void} weight={2.2} />
                    </G>
                  ) : null}
                  {m.pin && m.pin.d === c.id && !m.goal ? (
                    <G transform={`translate(${(m.pin.x - 0.5) * planBox(c.id, W, H).w},${(m.pin.y - 0.5) * planBox(c.id, W, H).h})`}>
                      <Circle r={12} fill="none" stroke={GPS} strokeOpacity={0.45} strokeWidth={1.5} />
                      <Circle r={8} fill={GPS} stroke={T.void} strokeWidth={2} />
                      <IconG e="pin" x={0} y={0} size={10} color={T.void} weight={2.2} />
                    </G>
                  ) : null}
                </G>
              );
            })}
            {tr ? <TransitRoute tr={tr} W={W} H={H} /> : <YouHere {...you} tag={youTagAt(you, youTagWidth(youTagText()), W, H, marks.filter((k) => k.key !== 'you'))} />}
          </Svg>
          {tr ? null : <YouPulse {...you} W={W} H={H} />}
          {/* Hover a district for its card; press anywhere in one to put a waypoint there (O1 + D3). */}
          {tr ? null : <MapHotspots W={W} H={H} level={2} onPick={pick} card={card} />}
          {/* Every icon explains itself: hover, long-press or the ring. A press on one still sets a waypoint there. */}
          <MapMarks W={W} H={H} level={2} marks={marks} onPick={tr ? undefined : pick} />
        </View>
        {m.loop ? <View style={{ alignItems: 'center', paddingTop: u(10) }}><MarkPill m={m.loop} onPress={() => g.act()} /></View> : null}
        {m.pin && !tr ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), paddingTop: u(10), paddingHorizontal: u(14) }}>
            <Icon e="pin" size="sm" color={GPS} />
            <Text style={font('md', '700', { flex: 1, color: T.ink })}>{t('Waypoint: {0}', CITY[m.pin.d].name)}</Text>
            <Btn tier="ghost" size="sm" icon="close" onPress={() => g.clearPin()} sound="back">{t('Clear')}</Btn>
          </View>
        ) : null}
        {/* The other hackers: a chip each in their hoodie colour, struck through once the corp has them. */}
        {m.crew.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(6), paddingTop: u(10), paddingHorizontal: u(14), paddingBottom: u(14) }}>
            {m.crew.map((x) => (
              <View key={x.name} accessibilityLabel={`${x.name}${x.out ? ', caught' : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: u(5), paddingVertical: u(3), paddingHorizontal: u(8), borderRadius: r.pill, borderWidth: 1, borderColor: x.out ? T.line : `${x.c}88`, backgroundColor: x.out ? 'transparent' : `${x.c}1f`, opacity: x.out ? 0.5 : 1 }}>
                <View style={{ width: u(7), height: u(7), borderRadius: u(4), backgroundColor: x.out ? T.muted : x.c }} />
                <Text style={font('xs', '800', { color: x.out ? T.muted : T.ink, letterSpacing: u(0.6), textDecorationLine: x.out ? 'line-through' : 'none' })}>{x.name.toUpperCase()}</Text>
              </View>
            ))}
          </View>
        ) : <View style={{ height: u(8) }} />}
      </View>
    </SheetBackdrop>
  );
}
/** Rings of light spreading from where you are, so the eye lands there first. Placed in % of the map's box, which has the
 *  drawing's own shape. Under reduced motion the still glow does the job. */
function YouPulse({ x, y, W, H }: { x: number; y: number; W: number; H: number }) {
  if (useReducedMotion()) return null;
  const pc = (v: number, of: number) => `${(v / of) * 100}%` as const;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: pc(x - YOU_GLOW, W), top: pc(y - YOU_GLOW, H), width: pc(YOU_GLOW * 2, W), height: pc(YOU_GLOW * 2, H) }}>
      {[0, 1000].map((d) => <Animated.View key={d} style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 999, borderWidth: u(3), borderColor: T.amber }, youRing(d)]} />)}
    </View>
  );
}
type CityMapData = NonNullable<ReturnType<typeof cityMapData>>;
/** The in-run map's icons as marks (QA, Dec 2026): what each one is, on hover, long press or the controller ring. */
export function cityMarks(m: CityMapData, W: number, H: number, card: (id: number) => ReturnType<typeof districtCard>): MapMark[] {
  const at = (d: number, fx: number, fy: number) => { const p = mapCentre(d, W, H), b = planBox(d, W, H); return { x: p.x + (fx - 0.5) * b.w, y: p.y + (fy - 0.5) * b.h }; };
  const out: MapMark[] = [];
  const tr = m.tr;
  if (tr) {
    const pts = transferRoute(tr, tr.start, W, H), a = pts[0], b = pts[pts.length - 1];
    out.push({ key: 'from', ...a, r: 6, label: t('Set off from {0}', CITY[tr.from].name), card: MARK_CARD.from(CITY[tr.from].name) });
    out.push({ key: 'to', ...b, r: 11, label: t('Arrival: {0}', CITY[tr.to].name), card: MARK_CARD.to(CITY[tr.to].name) });
  } else {
    const y = at(m.d, m.you.x, m.you.y);
    out.push({ key: 'you', x: y.x, y: y.y - 12, w: 26, h: 36, label: t('You: {0}', CITY[m.d].name), card: MARK_CARD.you(CITY[m.d].name), d: m.d, pad: true });
  }
  for (const c of m.nodes) {
    const p = mapCentre(c.id, W, H), sz = planBox(c.id, W, H);
    m.signals.filter((x) => x.d === c.id).forEach((x, i) => { const q = at(c.id, x.x, x.y); out.push({ key: `sg${c.id}-${i}`, ...q, r: Math.max(3, x.r * sz.w), label: t('Shard signal in {0}', c.name), card: MARK_CARD.signal(c.name), d: c.id, pad: true }); });
    if (c.rum) out.push({ key: `rm${c.id}`, x: p.x + sz.w / 2 - 2, y: p.y - sz.h / 2 + 2, r: 12, label: t('Shard rumour in {0}', c.name), card: MARK_CARD.rumour(c.name), pad: true });
    if (c.exit) { const q = exitOnPlan(c.id, c.exit, W, H); out.push({ key: `ex${c.id}`, x: p.x + q.x, y: p.y + q.y, r: 12, label: t('Backdoor in {0}', c.name), card: MARK_CARD.exit(c.name), d: c.id, pad: true }); }
  }
  for (const x of m.rivals) { const q = at(x.d, x.x, x.y); out.push({ key: `rv${x.name}`, ...q, r: 9, label: t('{0}, last ping', x.name), card: MARK_CARD.rival(x.name, x.c), d: x.d, pad: true }); }
  if (m.goal) { const q = at(m.goal.d, m.goal.x, m.goal.y); out.push({ key: 'goal', ...q, r: 13, label: t('GPS goal'), card: MARK_CARD.goal(m.goal.icon), d: m.goal.d, pad: true }); }
  else if (m.pin) { const q = at(m.pin.d, m.pin.x, m.pin.y); out.push({ key: 'pin', ...q, r: 12, label: t('Waypoint in {0}', CITY[m.pin.d].name), card: MARK_CARD.pin(CITY[m.pin.d].name), d: m.pin.d, pad: true }); }
  out.push(...baseMarks(W, H, card, true));
  return out;
}
/** A trip on the map (owner feedback): the exact route from the spot you set off from to the spot you'll step out
 *  on. You sit on the start, glide the road, line or straight run, then sit on the end. The route is fixed per trip;
 *  only the marker and the lit trail behind it redraw, every display frame, so the rest of the map stays still. */
function TransitRoute({ tr, W, H }: { tr: { mode: TravelMode; from: number; to: number; at: Pos; start: Pos }; W: number; H: number }) {
  const pts = useMemo(() => transferRoute(tr, tr.start, W, H), [tr.mode, tr.from, tr.to, tr.at.x, tr.at.y, tr.start.x, tr.start.y, W, H]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
  const a = pts[0], b = pts[pts.length - 1];
  return (
    <G>
      {/* the whole route, dim and dashed: where you're going */}
      <Path d={d} fill="none" stroke={T.void} strokeOpacity={0.7} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={d} fill="none" stroke={T.cyan} strokeOpacity={0.55} strokeWidth={1.6} strokeDasharray="3 3" strokeLinecap="round" strokeLinejoin="round" />
      {/* where you set off: a hollow ring on the exact spot */}
      <Circle cx={a.x} cy={a.y} r={5} fill={T.void} fillOpacity={0.6} stroke={T.mint} strokeWidth={1.6} />
      {/* where you'll step out: a lock-on reticle */}
      <G transform={`translate(${b.x},${b.y})`}>
        <Circle r={7} fill={T.void} fillOpacity={0.55} stroke={T.cyan} strokeWidth={1.4} />
        <Path d="M-11,-6V-11H-6M6,-11H11V-6M11,6V11H6M-6,11H-11V6" fill="none" stroke={T.cyan} strokeWidth={1.6} />
      </G>
      <TransitMarker pts={pts} W={W} H={H} />
    </G>
  );
}
/** The moving part of a trip: the lit trail behind you and you. */
function TransitMarker({ pts, W, H }: { pts: { x: number; y: number }[]; W: number; H: number }) {
  const g = useGameObj();
  const fNow = () => { const tr = g.s.travel; return tr ? routeProgress(Math.min(1, Math.max(0, (g.s.t - tr.depart) / (tr.arrive - tr.depart)))) : 1; };
  const [f, setF] = useState(fNow);
  useEffect(() => {
    let id = 0;
    const loop = () => { const v = Math.round(fNow() * 1000) / 1000; setF((o) => (o === v ? o : v)); id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [g]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = pointAlong(pts, f);
  // The lit part: every corner already passed, then where you are.
  const lit: { x: number; y: number }[] = [pts[0]];
  if (f > 0) {
    let left = f * pts.reduce((s, q, i) => (i ? s + Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y) : 0), 0);
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); if (left < l) break; left -= l; lit.push(pts[i]); }
    lit.push(p);
  }
  return (
    <G>
      <YouGlow x={p.x} y={p.y} dim={false} />
      {f > 0 ? <Path d={lit.map((q, i) => `${i ? 'L' : 'M'}${q.x},${q.y}`).join(' ')} fill="none" stroke={T.cyan} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /> : null}
      <YouHere x={p.x} y={p.y} tag={youTagAt(p, youTagWidth(youTagText()), W, H)} />
    </G>
  );
}
/** The 📡 overview card: who's out there, then Continue to fly back in and resume (decision 91). */
export function Overview({ maxWidth, bottom }: { maxWidth: number; bottom: number }) {
  const g = useGameObj();
  const o = useGame((x) => {
    if (!x.overview || x.overview.phase === 'in') return null;
    const s = x.s, e = gpsGoal(s);
    if (x.overview.kind === 'bed' && e) {
      const blocks = Math.max(1, Math.round((Math.abs(e.at.x - s.runner.pos.x) + Math.abs(e.at.y - s.runner.pos.y)) / 24));
      const host = e.npc === null ? null : s.npcs[e.npc];
      if (e.lift !== undefined) return { kicker: t('🚗 A LIFT · GAME PAUSED'), title: t('{0}\'s car, {1} block{2} away', host?.name ?? t('Their'), blocks, blocks === 1 ? '' : 's'), sub: t('Ride to {0} {1}. Get spotted on the way and it\'s off.', CITY[e.lift].icon, CITY[e.lift].name) };
      return e.npc === null
        ? { kicker: t('🏠 SAFEHOUSE · GAME PAUSED'), title: t('{0} block{1} from here', blocks, blocks === 1 ? '' : 's'), sub: t('Get there unseen. Spotted, it\'s burned.') }
        : { kicker: t('🛋️ A COUCH FOR THE NIGHT · GAME PAUSED'), title: t('{0}\'s place, {1} block{2} away', host?.name ?? t('Their'), blocks, blocks === 1 ? '' : 's'), sub: t('Stay with them. Get spotted and the offer\'s off.') };
    }
    const hs = huntersHere(s);
    const chasing = hs.filter((h) => h.mode === 'chase').length, searching = hs.filter((h) => h.mode === 'investigate').length;
    return {
      kicker: t('📡 RADIOS TAPPED · GAME PAUSED'), title: t('{0} hunter{1} in {2} {3}', hs.length, hs.length === 1 ? '' : 's', CITY[s.d].icon, CITY[s.d].name),
      sub: [chasing ? t('{0} chasing you', chasing) : '', searching ? t('{0} searching', searching) : '', t('tracked for {0} min', Math.max(0, Math.round(s.revealUntil - s.t)))].filter(Boolean).join(' · '),
    };
  });
  if (!o) return null;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: u(bottom + 10), alignItems: 'center', paddingHorizontal: u(10) }, slideIn]}
      onLayout={(e) => { g.overviewCard = e.nativeEvent.layout.height + u(bottom + 20); }}>
      <View style={[panel, { width: '100%', maxWidth: u(maxWidth), padding: u(14), gap: u(10) }]}>
        <View style={{ gap: u(6) }}>
          <OverviewKicker text={o.kicker} />
          <IconText style={type.title('xl')} color={T.cyan} size={20}>{o.title}</IconText>
          <Text style={type.meta('md')}>{o.sub}</Text>
        </View>
        <Btn tier="primary" size="lg" icon="play" onPress={() => g.endOverview()} autoFocus level={2} accessibilityLabel={t('Continue')}>{t('Continue')}</Btn>
      </View>
    </Animated.View>
  );
}

/** "📡 RADIOS TAPPED · GAME PAUSED" → icon, the words, and the paused badge on its own. */
function OverviewKicker({ text }: { text: string }) {
  const { icon, text: rest } = splitLead(text);
  const paused = / · GAME PAUSED$/.test(rest);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), flexWrap: 'wrap' }}>
      {icon ? <Icon e={icon} size="sm" color={T.cyan} /> : null}
      <Kicker>{rest.replace(/ · GAME PAUSED$/, '')}</Kicker>
      {paused ? <Paused /> : null}
    </View>
  );
}
