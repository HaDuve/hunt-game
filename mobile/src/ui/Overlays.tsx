// The joker hand, the event log and the city map (decisions 71–73, 86).
import { CAT, DECK } from '../../../src/survival/names';
import { Jobs, ModGoals } from './Rewards';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { CITY, ROADS } from '../../../src/survival/city';
import { hhmm, roadsShut } from '../../../src/survival/simCore';
import type { TravelMode } from '../../../src/survival/sim';
import type { Pos } from '../../../src/survival/world';
import { JOKER_INFO, stopsAhead, dayOf, doorIn, doorLead, exitAt, runDays, exitOpen, shardsNeeded, gpsGoal, goalIcon, clock, huntersHere, jokerRunning, jokerWait, UPLOAD_SEC, inkOn, rivalColour } from '../../../src/survival/sim';
import { type Game, type GameMark } from '../game/game';
import { JOKER_DEFS, JOKER_GROUPS } from '../../../src/survival/jokers';
import { RARITY } from '../../../src/survival/rpg';
/** A hack card's rarity line: common, rare, epic, legendary (same tones as the level-up cards). */
const HACK_TONE = [T.ink2, T.cyan, T.magenta, T.amber] as const;
import { GPS } from '../../../src/survival/render';
import { pinOnPlan } from '../../../src/survival/gpsPin';
import { fmtLeft, fmtTrip } from '../game/timeLeft';
import { useGame, useGameObj } from './useGame';
import { dialog, FocusLevel, nav, Press } from './focus';
import { PadGlyph } from './glyphs';
import { MarkPill, viewOf } from './Mark';
import { caughtStep } from '../../../src/survival/flow';
import { FRAME } from './DollScene';
import { A, DOLL, DP, font, grad, panel, r, sans, T, tabular, TOUCH, TOUCH_SM, type, u, ut, word, keycap } from './theme';
import { Icon, IconG, IconText } from './Icon';
import { HR, hudKey, token, well } from './hudLook';
import { Btn, CloseBtn, IconBtn, MicroGrid, Paused, Section, SheetHead } from './kit';
import { closeIn, fadeIn, pinDown, slideIn, youRing } from './anim';
import Carriage, { warmCarriage } from './Carriage';
import { rideLabel, rideShown } from './ridePicture';
import { UI as PAL } from '../../../src/survival/brand';
import { type Readout, allReadouts, implants } from './readouts';
import { youTagAt, youTagText, youTagWidth } from './youTag';
import { CityArt, DistrictLabel, ShutArt, YOU_GLOW, YouGlow, YouHere, hqOnMap, mapCentre, metroPath, planBox, plateAt } from './CityPlan';
import { MapMarks, MARK_CARD, baseMarks, type MapMark } from './MapMarks';
import { onTheirWay } from '../../../src/survival/corp';
import { cityFrame, exitOnPlan, pointAlong, roadMid, routeProgress, spotAt, transferRoute } from './mapGeom';
import { MapHotspots } from './MapHotspots';
import { escapePlan, findShards } from '../../../src/survival/escapePlan';
import { StopList, type StopLeads, useTripShare } from './StopList';
import { t, untranslate } from '../../../src/survival/i18n';
import { clue } from '../../../src/survival/bagSwap';
import { heistOn } from '../../../src/survival/tapes';
import { toastCue } from '../game/cues';
import { contactsOf, dayGoals } from '../game/dayGoal';
import { hueGap, readable } from './readable';
import { feel } from './feel';

/** A dimmed backdrop with a bottom sheet; tapping outside closes it. */
export function SheetBackdrop({ onClose, children, maxWidth }: { onClose: () => void; children: React.ReactNode; maxWidth: number }) {
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.72), justifyContent: 'flex-end', alignItems: 'center', padding: u(10) }, fadeIn(200)]}>
      <Press noFocus accessibilityLabel={t('Close')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={onClose} />
      <FocusLevel.Provider value={2}><View style={{ width: '100%', maxWidth: u(maxWidth) }}>{children}</View></FocusLevel.Provider>
    </Animated.View>
  );
}
const Head = ({ title, note, paused, right }: { title: string; note?: string; paused?: boolean; right?: React.ReactNode }) => (
  <View style={{ paddingTop: u(10), paddingHorizontal: u(14), paddingBottom: u(4) }}>
    <SheetHead title={title} note={note} paused={paused} right={right} />
  </View>
);
const RoundX = ({ onPress, label = t('Close'), pad }: { onPress: () => void; label?: string; pad?: null }) => <CloseBtn onPress={onPress} label={label} pad={pad} />;

/** A phone on its side: the new hacks and your deck sit side by side, and the buttons share a row. */
const SHORT = 560;
/** Joker overlay (decision 71): pauses the game and lays out your hand; tap the hacks to upload in the order
 *  they should run, tap one again to take it out (decision 272). The cards scroll if they must; the buttons always show. */
export function Jokers({ maxWidth, width, height }: { maxWidth: number; width: number; height: number }) {
  const g = useGameObj();
  const j = useGame((x) => x.jOpen ? { hand: x.s.jokers, draft: x.s.draft, size: x.handInfo().size, more: x.s.runner.clues < shardsNeeded(x.s) ? findShards(x.s) : '', sel: x.jSel, up: x.jUp, now: x.s.upload ? { i: x.s.jokers.indexOf(x.s.upload.queue[0]), sec: Math.ceil(x.s.upload.left) } : null, skip: x.canSkip(), burner: x.s.perks.includes('burner'), wait: x.s.jokers.map((k) => jokerWait(x.s, k)), live: x.s.jokers.map((k) => jokerRunning(x.s, k)) } : null);
  // A full deck asks which hack the new one replaces (decision 215): the ring goes down to your deck, and stays there until
  // you pick one or go back to the new hacks.
  const swap = j?.sel?.swap, open = !!j;
  useEffect(() => { if (open) nav.refocus(); }, [open, swap]);
  // A mouse over a card previews its text without picking it (W1 "jokers hover preview").
  const [peek, setPeek] = useState<{ kind: 'hand' | 'draft'; i: number } | null>(null);
  if (!j) return null;
  const sel = j.sel && (j.sel.kind === 'draft' ? j.draft?.[j.sel.i] : j.hand[j.sel.i]);
  const pk = peek && (peek.kind === 'draft' ? j.draft?.[peek.i] : j.hand[peek.i]);
  const shown = pk || sel || null, info = shown ? JOKER_INFO[shown] : null;
  // Loading or replacing a hack is one pick; everything else on this sheet is about what to upload.
  const loading = swap !== undefined || j.sel?.kind === 'draft', n = j.up.length;
  const card = (k: (typeof j.hand)[number], kind: 'hand' | 'draft', i: number) => {
    const picked = j.sel?.kind === kind && j.sel.i === i, inf = JOKER_INFO[k], wait = kind === 'hand' && swap === undefined ? j.wait[i] : 0;
    // While you replace one: the new hack stays lit, the old one that goes is red.
    const pick = kind === 'hand' && swap === undefined, nth = pick ? j.up.indexOf(i) + 1 : 0;
    const goes = picked && swap !== undefined, on = pick ? nth > 0 : picked || (kind === 'draft' && swap === i), tone = goes ? T.danger : T.pick;
    const press = () => (pick ? g.toggleUpload(i) : g.selectJoker(kind, i));
    return (
      <Press key={`${kind}${i}`} accessibilityRole="button" accessibilityLabel={`${inf.name}, ${RARITY[JOKER_DEFS[k].rarity].name}${nth ? `, ${t('number {0} to upload', nth)}` : ''}`} accessibilityState={{ selected: on }} onPress={press} autoFocus={picked || (!j.sel && i === 0)} noFocus={kind === 'draft' && swap !== undefined} onFocusPad={() => { setPeek(null); if (!picked) g.selectJoker(kind, i); }} padLocked={!!wait} padPress={() => { press(); if (!pick) g.confirmJoker(); }} sound="none"
        onHoverIn={() => setPeek({ kind, i })} onHoverOut={() => setPeek((p) => (p && p.kind === kind && p.i === i ? null : p))}
        style={(st) => [{ cursor: 'pointer' } as never, { flex: 1, alignItems: 'center', gap: u(5), paddingTop: u(12), paddingBottom: u(10), paddingHorizontal: u(6), borderRadius: u(r.sm), minHeight: u(100), borderWidth: 1, transitionProperty: 'transform', transitionDuration: 150 } as never,
          on ? { backgroundColor: `${tone}14`, borderColor: tone, transform: [{ translateY: u(-4) }], boxShadow: `0 10px 24px ${A.black(0.45)}, 0 0 0 1px ${tone}33` }
            : { backgroundColor: (st as { hovered?: boolean }).hovered ? A.white(0.09) : T.wellHi, borderColor: (st as { hovered?: boolean }).hovered ? T.lineHi : T.line, boxShadow: `inset 0 1px 0 ${A.white(0.06)}, 0 6px 14px ${A.black(0.35)}`, transform: [{ translateY: u(st.pressed ? 1 : 0) }] },
          DOLL ? { ...hudKey({ hov: !!(st as { hovered?: boolean }).hovered, down: st.pressed, tone: on ? tone : undefined }), ...(on ? { transform: [{ translateY: u(-4) }] } : null) } : null]}>
        <View style={DOLL ? token(46, HACK_TONE[JOKER_DEFS[k].rarity]) : { width: u(44), height: u(44), borderRadius: r.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? `${tone}26` : `${tone}12`, borderWidth: 1, borderColor: `${tone}${on ? '99' : '44'}` }}><Icon e={inf.icon} size="xl" color={tone} /></View>
        <Text style={word('sm', '800', { textAlign: 'center', lineHeight: u(13.5) })}>{inf.name}</Text>
        <Text style={font('xs', '500', { textAlign: 'center', color: DOLL ? T.ink2 : T.muted, lineHeight: u(12.5) })}>{nth && j.now?.i === i ? t('Uploading · {0} s', j.now.sec) : JOKER_DEFS[k].short.replace(/(\d) /g, '$1\u00a0')}</Text>
        {nth ? <Order n={nth} /> : null}
        {wait ? <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: u(r.sm), backgroundColor: A.void(0.82), alignItems: 'center', justifyContent: 'center', gap: u(4) }}><Icon e={kind === 'hand' && j.live[i] ? inf.icon : 'battery'} size="lg" color={T.amber} /><Text style={type.num('md', '800')}>{kind === 'hand' && j.live[i] ? t('RUNNING') : fmtLeft(wait)}</Text></View> : null}
      </Press>
    );
  };
  // An empty slot says where its hack comes from: once, and only while a shard is still out there.
  const empty = Array.from({ length: Math.max(0, j.size - j.hand.length) }, (_, i) => (
    <View key={`e${i}`} style={{ flex: 1, borderRadius: u(r.sm), minHeight: u(100), borderWidth: 1.5, borderColor: T.lineHi, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', padding: u(6) }}>{!i && j.more ? <Text style={font('sm', '600', { color: T.ink2, textAlign: 'center' })}>{j.more}</Text> : null}</View>
  ));
  // While you pick a new hack your own deck is one row of icons: the choice stays in view. It opens up once you replace one.
  const mini = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(8) }}>
      {j.hand.map((k, i) => {
        const nth = j.up.indexOf(i) + 1, on = nth > 0;
        return (
          <Press key={i} accessibilityRole="button" accessibilityLabel={nth ? `${JOKER_INFO[k].name}, ${t('number {0} to upload', nth)}` : JOKER_INFO[k].name} accessibilityState={{ selected: on }} onPress={() => g.toggleUpload(i)} onFocusPad={() => setPeek({ kind: 'hand', i })} sound="none"
            onHoverIn={() => setPeek({ kind: 'hand', i })} onHoverOut={() => setPeek((p) => (p && p.kind === 'hand' && p.i === i ? null : p))}
            style={[{ cursor: 'pointer' } as never, { width: ut(TOUCH), height: ut(TOUCH), borderRadius: u(r.sm), alignItems: 'center', justifyContent: 'center', opacity: j.wait[i] ? 0.5 : 1 }, keycap({ on })]}>
            <Icon e={JOKER_INFO[k].icon} size="lg" color={on ? T.pick : T.ink} />
            {nth ? <Order n={nth} /> : null}
          </Press>
        );
      })}
      {empty.map((_, i) => <View key={`m${i}`} style={{ width: ut(TOUCH), height: ut(TOUCH), borderRadius: u(r.sm), borderWidth: 1.5, borderColor: T.line, borderStyle: 'dashed' }} />)}
    </View>
  );
  const rows = (items: React.ReactNode[]) => {
    const out: React.ReactNode[][] = [];
    for (let i = 0; i < items.length; i += 3) out.push(items.slice(i, i + 3));
    return out.map((r, i) => <View key={i} style={{ flexDirection: 'row', gap: u(8) }}>{r}{r.length < 3 ? Array.from({ length: 3 - r.length }, (_, k) => <View key={`f${k}`} style={{ flex: 1 }} />) : null}</View>);
  };
  const side = !!j.draft && height < SHORT && width > 640, grow = side ? { flex: 1 } : undefined;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'flex-end', alignItems: 'center', padding: u(10) }, DOLL ? { backgroundColor: A.void(0.8) } : grad(`radial-gradient(120% 70% at 50% 100%, ${A.cream(0.10)}, ${A.void(0.82)} 70%)`), fadeIn(200)]}>
      <Press noFocus accessibilityLabel={t('Close {0}', CAT.joker.many)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeJokers()} />
      <FocusLevel.Provider value={2}>
      <View {...dialog(CAT.joker.Many)} style={[panel, { width: '100%', maxWidth: u(side ? Math.min(width, 860) : maxWidth), maxHeight: u(height), padding: u(side ? 10 : 14), gap: u(side ? 4 : 10), overflow: 'hidden' }]}>
        <MicroGrid opacity={0.35} />
        <SheetHead title={CAT.joker.Many} paused right={swap === undefined ? <RoundX onPress={() => g.closeJokers()} /> : (
          <View style={{ flexDirection: 'row', gap: u(8) }}>
            <IconBtn icon="chevL" label={t('Back to the new {0}', CAT.joker.many)} onPress={() => g.unswap()} size={TOUCH_SM} sound="back" pad="b" />
            <CloseBtn onPress={() => g.closeJokers()} pad={null} />
          </View>
        )} />
        <ScrollView style={{ flexGrow: 0, flexShrink: 1, marginHorizontal: u(-6) }} contentContainerStyle={{ gap: u(10), paddingHorizontal: u(6), paddingVertical: u(4) }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: side ? 'row' : 'column', gap: u(side ? 16 : 10) }}>
        {j.draft ? <View style={[{ gap: u(10) }, side ? { flex: 1 } : null]}><H4 flush>{t('New {0}: pick one', CAT.joker.one)}</H4>{rows(j.draft.map((k, i) => card(k, 'draft', i)))}</View> : null}
        <View style={[{ gap: u(10) }, side ? { flex: 1 } : null]}>
        <H4 flush={swap !== undefined || !j.draft}>{swap !== undefined ? t('Your {0} is full: pick the {1} to replace', DECK.one, CAT.joker.one) : t('Your {0} · {1}/{2}', DECK.one, j.hand.length, j.size)}</H4>
        {j.draft && swap === undefined ? mini : rows([...j.hand.map((k, i) => card(k, 'hand', i)), ...empty])}
        </View>
        </View>
        {info && shown ? (
            <View style={[{ flexDirection: 'row', gap: u(12), alignItems: 'center', minHeight: u(INFO_H), backgroundColor: T.well, borderWidth: 1, borderColor: T.edge, borderRadius: u(r.sm), paddingVertical: u(11), paddingHorizontal: u(12) }, DOLL ? { ...well(HR.key), borderWidth: 0 } : null]}>
              <Icon e={info.icon} size="xxl" color={T.pick} />
              <View style={{ flex: 1 }}><Text style={font('sm', '700', { color: HACK_TONE[JOKER_DEFS[shown].rarity] })}><Text style={{ color: T.ink }}>{info.name}</Text>{` · ${RARITY[JOKER_DEFS[shown].rarity].name} · ${JOKER_GROUPS[JOKER_DEFS[shown].group].name}`}</Text><Text style={[type.body('md'), { marginTop: u(3) }]}>{info.text} <Text style={{ color: T.muted }}>{swap !== undefined && !pk ? t('{0} takes its place.', JOKER_INFO[j.draft![swap]].name) : j.burner ? t('Recompiles 6 h after its effect ends.') : t('Burned when you run it.')}</Text></Text></View>
            </View>
        ) : j.hand.length ? (
            // Nothing read yet: the room its text will need is already there, so the cards never move under your finger.
            <View style={[well(HR.key), { minHeight: u(INFO_H), justifyContent: 'center', paddingVertical: u(11), paddingHorizontal: u(12) }]}><Text style={type.body('md')}>{t('Tap a hack to read it. Uploads take {0} s each.', UPLOAD_SEC)}</Text></View>
        ) : null}
        </ScrollView>
        {loading || j.hand.length || j.skip ? (
          <View style={{ flexDirection: side ? 'row' : 'column', gap: u(10), alignItems: side ? 'center' : 'stretch' }}>
            {loading ? (sel ? <Btn style={grow} tier="primary" size="lg" sound="none" onPress={() => g.confirmJoker()}>{swap !== undefined ? t('Replace {0}', JOKER_INFO[sel].name) : t('Load {0}', JOKER_INFO[sel].name)}</Btn> : null)
              : n ? <Btn style={grow} tier="primary" size="lg" sound="none" onPress={() => g.confirmJoker()}>{n === 1 ? t('Upload 1 hack') : t('Upload {0} hacks', n)}</Btn>
              : j.now ? <Btn style={grow} size="lg" sound="none" onPress={() => g.confirmJoker()}>{t('Stop the upload')}</Btn>
              : j.hand.length ? <Btn style={grow} tier="primary" size="lg" disabled onPress={() => {}}>{t('Pick hacks to upload')}</Btn> : null}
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
/** The text of a hack takes about this much room (design points). */
const INFO_H = 84;
/** When this hack's turn comes in the upload: 1 goes first. */
const Order = ({ n }: { n: number }) => (
  <View pointerEvents="none" style={{ position: 'absolute', top: u(-5), right: u(-5), minWidth: u(22), height: u(22), borderRadius: u(11), alignItems: 'center', justifyContent: 'center', backgroundColor: T.pick, borderWidth: 1.5, borderColor: T.bg }}>
    <Text style={[type.num('sm', '900'), { color: T.actInk }]}>{n}</Text>
  </View>
);
const H4 = ({ children, flush }: { children: string; flush?: boolean }) => <Section flush={flush}>{children}</Section>;

/** Before a thing to do: a teal diamond, a check once it is done. Not a box: nothing here is yours to tick. */
export const Mark = ({ done }: { done: boolean }) => (
  <View style={{ width: u(16), alignItems: 'center' }}>{done ? <Icon e="check" size="md" color={T.mint} weight={2.6} /> : <View style={{ width: u(8), height: u(8), backgroundColor: T.mint, transform: [{ rotate: '45deg' }] }} />}</View>
);
/** The first letter of a line, large: what happens is written small in the game's log. */
const upFirst = (s: string) => s.replace(/^(\P{L}*)(\p{Ll})/u, (_, a: string, b: string) => a + b.toUpperCase());
/** One thing to do, ticked off once it is done. `note`: a quiet word after it. */
const Tick = ({ text, done, note }: { text: string; done: boolean; note?: string }) => (
  <View accessible accessibilityLabel={done ? t('{0}, done', text) : text} style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
    <Mark done={done} />
    <Text style={font('lg', '700', { flex: 1, color: done ? T.muted : T.ink, textDecorationLine: done ? 'line-through' : 'none' })}>{text}{note ? <Text style={font('md', '600', { color: T.muted })}>{`  ${note}`}</Text> : null}</Text>
  </View>
);
/** The way out: the hours until the backdoor opens lead, then what is still missing, then how long the walk there takes. */
type PlanView = ReturnType<typeof escapePlan> & { when: string; days: number; pinned: boolean };
function Plan({ p, first }: { p: PlanView; first: boolean }) {
  const g = useGameObj();
  return (
    <View style={{ gap: u(8) }}>
      <Section flush={first}>{t('Escape plan')}</Section>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
        <Icon e="door" size="xl" color={T.mint} />
        <Text style={word('xl', '800', { color: T.mint })}>{p.when}</Text>
        {p.open ? null : <Text style={font('md', '600', { color: T.ink2, flexShrink: 1 })}>{exitAt(p.days)}</Text>}
      </View>
      {p.steps.map((x) => <Tick key={x.id} text={x.text} done={x.done} note={x.extra && !x.done ? t('optional') : undefined} />)}
      {p.go ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
          <Icon e="walk" size="md" color={T.ink2} />
          <View style={{ flex: 1 }}>
            {p.leave ? <Text style={font('lg', '700', { color: T.ink })}>{t('Leave by {0}', p.leave)}</Text> : null}
            <Text style={font('md', '600', { color: T.ink2 })}>{t('{0} on foot', fmtTrip(p.way!))}</Text>
          </View>
          {p.pinned ? null : <Btn icon="pin" sound="none" onPress={() => g.pinDoor()}>{t('Set waypoint')}</Btn>}
        </View>
      ) : null}
    </View>
  );
}
/** What the run is about right now (overlay audit, 8): today's goals, the crew's jobs, the people you can count on and the
 *  last things that happened. Behind the clipboard in the dock. */
const LAST_LINES = 5;
export function Log({ maxWidth, maxHeight }: { maxWidth: number; maxHeight: number }) {
  const g = useGameObj();
  const l = useGame((x) => {
    if (!x.logOpen || x.logView !== 'log') return null;
    const s = x.s, street = !!s.setup.street;
    return {
      // Who has your friend's bag. Not what they have to answer: that is yours to remember.
      goals: [...(s.errand && s.errand.phase !== 'brief' ? [{ text: `${t('The bag in the park:')} ${clue(s.errand)}`, done: false }] : []), ...(heistOn(s) ? [{ text: t('Steal the camera tapes from the hunters’ HQ in {0}.', CITY[s.corp!.d].name), done: false }] : []), ...(street ? [] : dayGoals(dayOf(s.t), s).filter((q) => !q.plan))], plan: street ? null : { ...escapePlan(s), when: exitOpen(s) ? t('Open now') : t('Opens in {0}', fmtLeft(doorIn(s))), days: runDays(s), pinned: x.gpsPin?.d === s.exit.d }, contacts: street ? [] : contactsOf(s), bare: street,
      // Only what happened: what people said was in their bubbles. A warning is red, as it was when it came.
      rows: s.toasts.filter((tm) => tm.text).slice(-LAST_LINES).reverse().map((tm) => { const c = toastCue(untranslate(tm.text)); return { time: clock(tm.t).split(' · ')[1], text: tm.text, bad: c?.tone === 'bad' && !!c.big }; }),
    };
  });
  const signs = useGame((x) => x.logOpen && x.logView !== 'log' && x.logView);
  if (signs) return <Signs own={signs === 'implants'} maxWidth={maxWidth} maxHeight={maxHeight} />;
  if (!l) return null;
  return (
    <SheetBackdrop onClose={() => g.closeLog()} maxWidth={maxWidth}>
      <View {...dialog(t('Today'))} style={[panel, { maxHeight: u(maxHeight * 0.92), overflow: 'hidden' }]}>
        <Head title={t('Today')} paused right={<RoundX onPress={() => g.closeLog()} />} />
        <ScrollView style={{ paddingHorizontal: u(14), flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingBottom: u(12), gap: u(8) }}>
          {l.goals.length ? <Section flush>{t('To do')}</Section> : null}
          {l.goals.map((x) => <Tick key={x.text} text={x.text} done={x.done} />)}
          {l.plan ? <Plan p={l.plan} first={!l.goals.length} /> : null}
          <Jobs />
          <ModGoals />
          {l.contacts.length ? <>
            <Section>{t('Contacts')}</Section>
            {l.contacts.map((c, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
                <Icon e="smile" size="sm" color={T.mint} />
                <Text numberOfLines={1} style={[type.body('md'), { flex: 1, color: T.ink }]}>{c.name}</Text>
                <Text numberOfLines={1} style={font('md', '700', { color: T.ink2 })}>{CITY[c.d].name}</Text>
              </View>
            ))}
          </> : null}
          <Section>{t('What happened')}</Section>
          {l.rows.length ? l.rows.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: u(10), alignItems: 'flex-start' }}>
              <Text style={[type.num('sm', '700'), tabular, { width: u(40), color: T.muted, paddingTop: u(1) }]}>{r.time}</Text>
              <View style={{ flex: 1 }}><IconText style={[type.body('md'), r.bad ? { color: T.dangerSoft } : null] as never} color={r.bad ? T.dangerSoft : T.ink2} size={15}>{upFirst(r.text)}</IconText></View>
            </View>
          )) : <Text style={type.meta('md')}>{t('Nothing yet.')}</Text>}
          {l.bare ? null : <Btn size="md" style={{ marginTop: u(10) }} onPress={() => g.openSigns()}>{t('What the signs mean')}</Btn>}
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
      <Animated.View {...dialog(t('Leave this run? It is saved.'))} style={[panel, slideIn, { padding: u(16), gap: u(14) }]}>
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
function Signs({ own, maxWidth, maxHeight }: { /** Only your implants. */ own: boolean; maxWidth: number; maxHeight: number }) {
  const g = useGameObj(), rows: Readout[] = useGame((x) => (own ? implants(x.s) : allReadouts(x))), title = own ? t('Your implants') : t('What the signs mean');
  return (
    <SheetBackdrop onClose={() => g.closeLog()} maxWidth={maxWidth}>
      <View {...dialog(title)} style={[panel, { maxHeight: u(maxHeight * 0.8), overflow: 'hidden' }]}>
        <Head title={title} paused right={<RoundX onPress={() => g.closeLog()} />} />
        <ScrollView style={{ paddingHorizontal: u(14) }} contentContainerStyle={{ paddingTop: u(4), paddingBottom: u(14), gap: u(12) }}>
          {rows.map((x) => (
            <View key={x.title} style={{ flexDirection: 'row', gap: u(10), alignItems: 'flex-start' }}>
              <View style={token(34, x.tone)}><Icon e={x.icon} size="lg" color={x.tone} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={word('base', '800', { color: T.ink })}>{x.title}{x.sub ? <Text style={font('md', '700', { color: x.tone })}>{`  ${x.sub}`}</Text> : null}</Text>
                <Text style={font('md', '500', { color: T.ink2 })}>{x.text}</Text>
                {x.rows?.map(([ic, tx]) => (
                  <View key={tx} style={{ flexDirection: 'row', alignItems: 'center', gap: u(6), marginTop: u(3) }}><Icon e={ic} size="sm" color={x.tone} /><Text style={font('md', '600', { flex: 1, color: T.ink })}>{tx}</Text></View>
                ))}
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
    // A search area in the district's plan (0..1 of its width and height), and whether a note just put it there: `news` is the
    // area it had before, or 'new'.
    const area = (d: number, hint: Pos, r: number) => ({ x: Math.round(hint.x / CITY[d].grid.W * 400) / 400, y: Math.round(hint.y / CITY[d].grid.H * 400) / 400, r: Math.round(r / CITY[d].grid.W * 400) / 400 });
    const marked = (d: number, hint: Pos, r: number, door: boolean) => {
      const n = tr ? undefined : x.mapNews?.marks.find((q) => q.d === d && q.door === door && q.hint.x === hint.x && q.hint.y === hint.y);
      return { ...area(d, hint, r), news: !n ? null : n.from ? area(d, n.from.hint, n.from.r) : ('new' as const) };
    };
    return {
      held: x.onHold(),
      // A speedhunt has shut every way out until then.
      shut: roadsShut(s) ? hhmm(s.speed!.hunt!.until) : null,
      // During a trip you're still where you set off (the sim moves you on arrival): the route starts there.
      d: s.d, you: { x: Math.round(s.runner.pos.x / CITY[s.d].grid.W * 200) / 200, y: Math.round(s.runner.pos.y / CITY[s.d].grid.H * 200) / 200 },
      tr: tr ? { mode: tr.mode, from: tr.from, to: tr.to, at: tr.at, start: tr.loop && tr.loop.passed ? stationAt(tr.from) : s.runner.pos, eta: Math.max(0, Math.ceil(tr.arrive - s.t)) } : null,
      // The other hackers: who is still free. Where they were pinged stays off the map (owner, Dec 2026: decision 328).
      crew: tr ? [] : (s.rivals ?? []).map((x) => ({ name: x.name, c: rivalColour(x), out: x.caught !== null })),
      // Each known signal's search area, in the district's plan (0..1 of its width and height).
      signals: s.clues.filter((c) => c.known).map((c) => ({ d: c.d, ...marked(c.d, c.hint, c.r, false) })),
      // The backdoor: its search area until you have seen it, and how long until it opens.
      door: doorLead(s) === 'lost' ? null : { d: s.exit.d, when: exitOpen(s) ? t('open now') : t('opens in {0}', fmtLeft(doorIn(s))), left: exitOpen(s) ? t('open now') : fmtLeft(doorIn(s)), key: s.runner.clues >= shardsNeeded(s),
        area: doorLead(s) === 'signal' ? marked(s.exit.d, s.exit.hint!, s.exit.r!, true) : null },
      // Whoever is on the way to the cells of the hunters' HQ, and who sits in there.
      hq: s.corp ? { d: s.corp.d, coming: ((w) => (w ? { name: s.rivals?.[w.id]?.name ?? '', car: w.car } : null))(onTheirWay(s)), cells: s.corp.cells.map((id) => s.rivals?.[id]?.name ?? '') } : null,
      // Where you're headed (decision 138): the same gold pin as on the street.
      goal: (() => { const e = tr ? null : gpsGoal(s); return e ? { d: s.d, icon: goalIcon(e), x: Math.round(e.at.x / CITY[s.d].grid.W * 200) / 200, y: Math.round(e.at.y / CITY[s.d].grid.H * 200) / 200 } : null; })(),
      nodes: CITY.map((c) => ({ friends: contactsOf(s).filter((k) => k.d === c.id).map((k) => k.name), id: c.id, icon: c.icon, name: c.name, exit: doorLead(s) === 'found' && s.exit.d === c.id ? { x: s.exit.at.x, y: s.exit.at.y } : null, sub: c.hasSubway, van: c.hasVans, sig: s.clues.some((k) => k.known && k.d === c.id), seen: c.id === s.d ? huntersHere(s).length : undefined })),
      // Your waypoint (pressing the map sets it).
      // Exactly where it was pressed (owner feedback: no rounding, no snapping to a street).
      pin: x.gpsPin ? { d: x.gpsPin.d, ...pinOnPlan(x.gpsPin) } : null,
      // On the metro's loop: the next stops, what staying on risks, and the way out.
      stops: stopsAhead(s),
      // What you know of each of them, the same as on the city map.
      leads: stopsAhead(s).map((d): StopLeads => ({ shard: s.clues.some((c) => c.known && c.d === d), door: s.exit.d !== d || doorLead(s) === 'lost' ? null : doorLead(s) === 'found' ? 'found' : 'area' })),
      ends: !!(tr?.loop?.off || tr?.loop?.caught),
      loop: tr?.loop && x.mark() ? viewOf(x.mark()!) : null,
      // An inspector got you: said where the way out was, until the doors open.
      caught: ((c) => (c ? viewOf({ step: c, left: 0, progress: null, on: null }) : null))(caughtStep(s)),
      // What the ride's picture shows, in words.
      ride: tr?.loop ? rideLabel(x) : null,
      plain: x.plain,
    };
};
/** What the map's sheet needs besides the drawing: its header, the strip and the crew's row. */
const MAP_HEAD = 58, STRIP = { row: 44, facts: 18, edge: 32, says: 22 } as const, MAP_REST = MAP_HEAD + STRIP.row + STRIP.facts + STRIP.edge + 28 + 42;
/** The widest the drawing gets on a big screen. */
const MAP_W = 720;
/** What goes with the ride's picture: the header, the stops and the pill. */
const PILL_ROW = 99, RIDE_REST = MAP_HEAD + 64 + PILL_ROW + 20;
/** The ride's picture on the metro: as wide as the map, unless the screen is low. Wider than this only shows more tunnel. An upright
 *  phone has the height, so there it is square and everybody in it larger. */
export const rideFrame = (maxWidth: number, maxHeight: number) => { const low = beside(maxWidth, maxHeight), w = Math.min(MAP_W, maxWidth - 16 - (low ? SIDE_W : 0)), h = Math.round(Math.min(w * (low || maxWidth > 700 ? 0.66 : 1), maxHeight - (low ? MAP_HEAD + 10 : RIDE_REST))); return { w: Math.min(w, Math.round(h * 1.8)), h }; };
/** The drawing's size in a sheet of at most maxWidth×maxHeight design points. */
export const mapFrame = (maxWidth: number, maxHeight: number) => (beside(maxWidth, maxHeight) ? cityFrame(Math.min(MAP_W, maxWidth - 16 - SIDE_W), maxHeight - MAP_HEAD - 10) : cityFrame(Math.min(MAP_W, maxWidth - 16), maxHeight - MAP_REST));
/** A low, wide screen (a phone on its side): the drawing stands on the left at full height, what goes under it on the right. */
const beside = (maxWidth: number, maxHeight: number) => maxHeight < SHORT && maxWidth > 640, SIDE_W = 320;
/** The city map: roads, metro, the shard signals you've heard of (their search area to scale), the exit; during a trip a
 *  vehicle runs along its route. The drawing is cropped to the districts of this run, and the strip under it, always the same
 *  height, says what's in the district you point at: nothing floats over the map and nothing moves when you mark a spot. */
export function CityMap({ maxWidth, maxHeight }: { maxWidth: number; maxHeight: number }) {
  const g = useGameObj();
  const m = useGame(cityMapData);
  // The district under the mouse or the ring, and the spot a finger has picked but not set yet.
  const [look, setLook] = useState<number | null>(null), [spot, setSpot] = useState<{ d: number; x: number; y: number } | null>(null);
  // The ride as you see it, unless this device can't draw it: then the map stays.
  const [flat, setFlat] = useState(false), noRide = useCallback(() => setFlat(true), []), stairs = useGame((x) => x.s.onboard?.mode === 'subway');
  useEffect(() => { if (stairs) warmCarriage(); }, [stairs]);
  const open = !!m, aiming = useGame((x) => !!x.mapAim);
  useEffect(() => { if (!open) { setLook(null); setSpot(null); } }, [open]);
  if (!m) return null;
  const F = mapFrame(maxWidth, maxHeight), { W, H } = F, P = (id: number) => mapCentre(id, W, H);
  const metro = metroPath(W, H);
  const tr = m.tr, ride = m.ride && !flat && rideShown() ? rideFrame(maxWidth, maxHeight) : null;
  const side = beside(maxWidth, maxHeight);
  // A click sets the waypoint on the spot; Ⓐ on a district puts a cursor there first, and the next Ⓐ sets it; a finger, which covers what it points at, picks it and the strip's button sets it.
  const set = (d: number, x: number, y: number) => { if (g.mapSettling()) return; setSpot(null); g.setPin(d, x, y); };
  const pick = (d: number, x: number, y: number) => { if (g.mapSettling()) return; if (g.lastPointer === 'touch' && nav.mode !== 'controller' && nav.mode !== 'keyboard') { feel.press('tap'); setSpot({ d, x, y }); } else set(d, x, y); };
  const aim = (d: number) => { setSpot(null); g.startAim(d); };
  const marks = cityMarks(m, W, H), news = newsMarks(m, W, H);
  // On the metro the list of stops names the next one.
  const title = m.stops.length ? t('Metro') : tr ? t('To {0}', CITY[tr.to].name) : news.length ? t('New lead') : t('City map');
  // Your pin and tag go over everything else on the map, so no district, icon or name can hide you.
  const home = P(m.d), plan = planBox(m.d, W, H), you = { x: home.x + (m.you.x - 0.5) * plan.w, y: home.y + (m.you.y - 0.5) * plan.h };
  const tag = tr || news.length ? null : youTagAt(you, youTagWidth(youTagText()), W, H, [...marks.filter((k) => k.key !== 'you'), ...CITY.map((c) => { const o = P(c.id), b = plateAt(c.id, W, H); return { x: o.x + b.x, y: o.y + b.y, w: b.w, h: b.h }; })]);
  return (
    <SheetBackdrop onClose={() => { if (!g.mapSettling()) g.closeMap(); }} maxWidth={side ? (ride ?? F).w + SIDE_W + 16 : Math.max(Math.min(360, maxWidth), (ride ?? F).w + 16)}>
      <View {...dialog(title)} style={[panel, { overflow: 'hidden' }]}>
        <Head title={title} note={!tr ? m.door ? t('Backdoor · {0}', m.door.left) : undefined : tr.mode === 'subway' ? t('Stop in {0} min', tr.eta) : t('{0} min', tr.eta)} paused={!tr || m.held} right={tr ? <PauseBtn held={m.held} /> : <RoundX onPress={() => g.closeMap()} pad={aiming ? null : undefined} />} />
        <View style={side ? { flexDirection: 'row', alignItems: 'center', paddingLeft: u(8), paddingBottom: u(8) } : null}>
        {ride ? <View style={[{ alignSelf: 'center', width: u(ride.w), height: u(ride.h), borderRadius: u(r.sm), overflow: 'hidden', borderWidth: 1, borderColor: T.line, backgroundColor: PAL.ink }, DOLL ? FRAME : null]}><Carriage w={ride.w} h={ride.h} label={m.ride!} onFail={noRide} /></View> :
        <View style={[{ alignSelf: 'center', width: u(F.w), height: u(F.h), borderRadius: u(r.sm), overflow: 'hidden', borderWidth: 1, borderColor: T.line }, DOLL ? { ...FRAME, backgroundColor: T.void } : grad(`radial-gradient(90% 80% at 50% 40%, ${T.sheet}, ${T.void})`)]}>
          <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
            <CityArt W={W} H={H} here={tr ? -1 : m.d} metro={metro} />
            {m.shut ? <ShutArt W={W} H={H} /> : null}
            {tr || news.length ? null : <YouGlow {...you} />}
            {m.nodes.map((c) => {
              const p = P(c.id), here = !tr && c.id === m.d;
              return (
                <G key={c.id} transform={`translate(${p.x},${p.y})`}>
                  <DistrictLabel id={c.id} W={W} H={H} scale={F.w / W} tone={here ? T.mint : undefined} />
                  {[...m.signals.map((x) => ({ ...x, e: 'shard', col: T.cyan })), ...(m.door?.area ? [{ ...m.door.area, d: m.door.d, e: 'door', col: T.mint }] : [])].filter((x) => x.d === c.id && !x.news).map((x) => {
                    const w = planBox(c.id, W, H).w, h = planBox(c.id, W, H).h, R = Math.max(3, x.r * w);
                    const cx = (x.x - 0.5) * w, cy = (x.y - 0.5) * h;
                    return (
                      <G key={`${x.e}${cx},${cy}`}>
                        <AreaArt x={cx} y={cy} r={R} e={x.e} col={x.col} />
                      </G>
                    );
                  })}
                  {c.exit ? <G transform={`translate(${exitOnPlan(c.id, c.exit, W, H).x},${exitOnPlan(c.id, c.exit, W, H).y})`}><Circle r={12} fill={T.mint} stroke={T.void} strokeWidth={2} /><IconG e="door" x={0} y={0} size={14} color={T.void} weight={2.2} /></G> : null}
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
                  {spot && !tr && spot.d === c.id ? (
                    <G transform={`translate(${(spot.x - 0.5) * planBox(c.id, W, H).w},${(spot.y - 0.5) * planBox(c.id, W, H).h})`}>
                      <Circle r={9} fill={T.void} fillOpacity={0.6} stroke={GPS} strokeWidth={2} strokeDasharray="3 2.4" />
                      <Path d="M-4,0H4M0,-4V4" stroke={GPS} strokeWidth={1.8} strokeLinecap="round" />
                    </G>
                  ) : null}
                </G>
              );
            })}
            {/* Somebody caught is on the way to the HQ: so are a hunter and their car. */}
            {m.hq?.coming ? <HqNews d={m.hq.d} car={m.hq.coming.car} W={W} H={H} /> : null}
            {/* A note made this area smaller: how large it was stays as a faint outline. */}
            {news.map((n) => (n.was ? <Circle key={n.key} cx={n.was.x} cy={n.was.y} r={n.was.r} fill={n.col} fillOpacity={0.08} stroke={n.col} strokeOpacity={0.9} strokeWidth={1.4} strokeDasharray="2 4" /> : null))}
            {tr ? <TransitRoute tr={tr} W={W} H={H} /> : news.length ? <YouHere {...you} tag={null} /> : null}
          </Svg>
          {/* The lead you just read takes the eye instead of you. */}
          {tr ? null : news.length ? news.map((n) => <NewsMark key={n.key} n={n} W={W} H={H} />) : <YouPulse {...you} W={W} H={H} />}
          {/* Point at a district and the strip below says what is there; press anywhere in one to mark the spot (O1 + D3). */}
          {tr ? null : <MapHotspots W={W} H={H} level={2} onPick={pick} onAim={aim} onLook={(d) => setLook(d)} />}
          {/* You, over the frame of the district you point at. */}
          {tag ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}><Svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%"><YouHere {...you} tag={tag} /></Svg></View> : null}
          {/* Every icon explains itself: hover, long-press or the ring. A press on one still sets a waypoint there. */}
          <MapMarks W={W} H={H} level={2} marks={marks} onPick={tr ? undefined : pick} onAim={tr ? undefined : aim} />
          <AimCursor W={W} H={H} />
        </View>}
        <View style={side ? { flex: 1, minWidth: 0 } : null}>
        {m.stops.length ? <View style={{ paddingTop: u(6) }}><StopList stops={m.stops} leads={m.leads} ends={m.ends} /></View> : null}
        {/* As tall as the pill with all its lines and one of them wrapped, so nothing moves when you press it. */}
        {m.caught ? <View style={{ alignItems: 'center', justifyContent: 'center', minHeight: u(PILL_ROW), paddingHorizontal: u(8), paddingVertical: u(10) }}><MarkPill m={m.caught} /></View>
          : m.loop ? <View style={{ alignItems: 'center', justifyContent: 'center', minHeight: u(PILL_ROW), paddingHorizontal: u(8), paddingVertical: u(10) }}><MarkPill m={m.loop} onPress={() => g.act()} /></View>
          : <PlaceStrip m={m} d={tr ? tr.to : look ?? spot?.d ?? news[0]?.d ?? m.pin?.d ?? m.d} news={news} spot={tr ? null : spot} aiming={aiming} pointed={look !== null || !!spot} onSet={() => spot && set(spot.d, spot.x, spot.y)} onGo={() => { if (g.mapSettling()) return; const n = m.signals.find((x) => x.news && x.d === news[0].d) ?? m.door!.area!; g.setPin(news[0].d, n.x, n.y); g.closeMap(); }} />}
        {/* The other hackers: a chip each in their hoodie colour, struck through once the corp has them. */}
        {m.crew.length && !news.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ alignItems: 'center', gap: u(6), paddingHorizontal: u(14), paddingBottom: u(14) }}>
            <Text style={font('sm', '700', { color: T.muted, marginRight: u(2) })}>{t('Crew')}</Text>
            {m.crew.map((x) => (
              <View key={x.name} accessible accessibilityLabel={x.out ? t('{0}, caught', x.name) : x.name} style={{ flexDirection: 'row', alignItems: 'center', gap: u(5), paddingVertical: u(3), paddingHorizontal: u(8), borderRadius: r.pill, borderWidth: 1, borderColor: x.out ? T.line : `${crewTone(x.c)}88`, backgroundColor: x.out ? 'transparent' : `${crewTone(x.c)}1f`, opacity: x.out ? 0.5 : 1 }}>
                <View style={{ width: u(7), height: u(7), borderRadius: u(4), backgroundColor: x.out ? T.muted : crewTone(x.c) }} />
                <Text style={font('sm', '800', { color: x.out ? T.muted : T.ink, textDecorationLine: x.out ? 'line-through' : 'none' })}>{x.name}</Text>
              </View>
            ))}
          </ScrollView>
        ) : <View style={{ height: u(8) }} />}
        </View>
        </View>
      </View>
    </SheetBackdrop>
  );
}
/** A hacker's hoodie colour on the map. Amber is your waypoint and what you can do, so an amber hoodie turns to wood. */
const crewTone = (c: string) => (hueGap(c, T.amber) < 60 ? DP.wood : c);
/** One district in two rows of fixed height: its name and what you know is there now, with the waypoint's button beside them,
 *  then what makes it worth going. With no lead at all it says how to get one. */
function PlaceStrip({ m, d, news, spot, aiming, pointed, onSet, onGo }: { m: CityMapData; d: number; news: News[]; spot: { d: number } | null; /** The controller's cursor is out: its two buttons. */ aiming: boolean; pointed: boolean; onSet: () => void; /** Sets the waypoint on the new lead. */ onGo: () => void }) {
  const g = useGameObj(), n = m.nodes[d], c = CITY[d], tone = readable(c.color);
  const lost = !pointed && !m.tr && !m.door && !m.nodes.some((x) => x.sig);
  // A new lead says one thing: where to look, and the button that takes you there. All else waits for the plain map.
  const here = news.filter((x) => x.d === d), says = here.length ? newsLine(here) : null;
  const facts: [string, string, string][] = [];
  if (m.shut) facts.push(['🚧', t('Shut till {0}', m.shut), T.dangerSoft]);
  if (m.door?.d === d) facts.push(['door', m.door.area ? t('Backdoor area · {0}', m.door.left) : t('Backdoor · {0}', m.door.left), T.mint]);
  if (n.sig) facts.push(['shard', t('Shard signal'), T.cyan]);
  if (n.seen !== undefined) facts.push(['eye', n.seen ? t('{0} hunter{1}', n.seen, n.seen === 1 ? '' : 's') : t('No hunters seen'), n.seen ? T.dangerSoft : T.ink2]);
  if (n.friends.length) facts.push(['smile', n.friends.join(', '), T.mint]);
  return (
    <View style={{ paddingTop: u(10), paddingBottom: u(10), paddingHorizontal: u(14), gap: u(4) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10), height: ut(STRIP.row) }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
          <Icon e={c.icon} size="md" color={tone} />
          <Text numberOfLines={1} style={word('lg', '800', { color: tone, flexShrink: 1 })}>{c.name}</Text>
        </View>
        {aiming ? <>
          <View><Btn tier="primary" sound="none" noFocus onPress={() => g.setAim()}>{t('Set waypoint')}</Btn><PadGlyph btn="a" size={18} style={{ position: 'absolute', bottom: u(-6), right: u(-6) }} /></View>
          <CloseBtn label={t('Cancel')} onPress={() => g.endAim()} />
        </> : spot ? <Btn tier="primary" sound="none" onPress={onSet}>{t('Set waypoint')}</Btn>
          : says ? <Btn icon="pin" sound="none" autoFocus onPress={onGo}>{t('Set waypoint')}</Btn>
          : m.pin && !m.tr ? <Btn icon="close" onPress={() => g.clearPin()} sound="back" accessibilityLabel={t('Clear the waypoint')}>{t('Clear')}</Btn> : null}
      </View>
      {says ? <Text numberOfLines={2} style={font('base', '700', { color: T.ink, minHeight: u(STRIP.says) })}>{says}</Text> : <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10), height: u(news.length ? STRIP.says : STRIP.facts), overflow: 'hidden' }}>
        {facts.map(([icon, text, col], i) => (
          <View key={icon} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4), flexShrink: i === facts.length - 1 ? 1 : 0 }}><Icon e={icon} size="sm" color={col} /><Text numberOfLines={1} style={font('sm', '700', { color: col, flexShrink: 1 })}>{text}</Text></View>
        ))}
      </View>
      {m.plain || news.length ? null : <Text numberOfLines={2} style={font('sm', lost ? '700' : '600', { color: lost ? T.ink : T.ink2, height: u(STRIP.edge), lineHeight: u(STRIP.edge / 2) })}>{lost ? t('No lead yet. Chat with locals or read a notice board.') : c.edge}</Text>}
      </>}
    </View>
  );
}
// ---------- what a note just said (decision 328) ----------
/** The paper note in the middle of a new circle, in map units: as large as `h`, smaller in a small circle so its edge still shows. */
const NOTE = { h: 30, least: 17, fill: 1.2 } as const;
type Ring = { x: number; y: number; r: number };
type News = Ring & { key: string; d: number; door: boolean; e: 'shard' | 'door'; col: string; /** The area before the note, if it only got smaller. */ was: Ring | null };
/** The areas on the open map that come from the note you just read. */
export function newsMarks(m: CityMapData, W: number, H: number): News[] {
  const all = [...m.signals.map((x) => ({ ...x, door: false })), ...(m.door?.area ? [{ ...m.door.area, d: m.door.d, door: true }] : [])];
  return all.flatMap((x, i) => {
    if (!x.news) return [];
    const p = mapCentre(x.d, W, H), b = planBox(x.d, W, H), ring = (q: Ring): Ring => ({ x: p.x + (q.x - 0.5) * b.w, y: p.y + (q.y - 0.5) * b.h, r: Math.max(3, q.r * b.w) });
    return [{ ...ring(x), key: `nw${i}`, d: x.d, door: x.door, e: x.door ? 'door' as const : 'shard' as const, col: x.door ? T.mint : T.cyan, was: x.news === 'new' ? null : ring(x.news) }];
  });
}
/** What the note says, in one line under the map. */
function newsLine(news: News[]) {
  const n = news[0];
  if (news.length > 1) return t('Look in the smaller circles.');
  if (n.was) return n.door ? t('The backdoor is in the smaller circle.') : t('The shard is in the smaller circle.');
  return n.door ? t('The backdoor is in this circle.') : t('A shard is hidden in this circle.');
}
const AreaRing = ({ x, y, r: R, col }: Ring & { col: string }) => <Circle cx={x} cy={y} r={R} fill={col} fillOpacity={0.2} stroke={col} strokeWidth={1.8} strokeDasharray="3 2.5" />;
/** A search area: its circle to scale, and what is hidden in it. */
function AreaArt({ x, y, r: R, e, col }: Ring & { e: string; col: string }) {
  return (
    <G>
      <AreaRing x={x} y={y} r={R} col={col} />
      <Circle cx={x} cy={y} r={8} fill={col} stroke={T.void} strokeWidth={1.6} />
      <IconG e={e} x={x} y={y} size={10} color={T.void} weight={2.2} />
    </G>
  );
}
/** The mark a note put on the map: its circle closes in (from the size it had, or from wide), rings spread from it, and the
 *  note itself lands in its middle, in place of the usual icon. Placed in % of the map's box, like YouPulse. */
function NewsMark({ n, W, H }: { n: News; W: number; H: number }) {
  const still = useReducedMotion(), half = n.r + 2, h = Math.max(NOTE.least, Math.min(NOTE.h, n.r * NOTE.fill)), wide = n.was ? Math.min(3, n.was.r / n.r) : 2.4;
  const box = (x: number, y: number, w: number, h: number) => ({ position: 'absolute', left: `${((x - w / 2) / W) * 100}%`, top: `${((y - h / 2) / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` }) as const;
  return (
    <>
      {/* Not round a smaller circle: they would hide the outline of the old one. */}
      {still || n.was ? null : [0, 1000].map((d) => <Animated.View key={d} pointerEvents="none" style={[box(n.x, n.y, YOU_GLOW * 2, YOU_GLOW * 2), { borderRadius: 999, borderWidth: u(3), borderColor: n.col }, youRing(900 + d)]} />)}
      <Animated.View pointerEvents="none" style={[box(n.x, n.y, half * 2, half * 2), closeIn(wide)]}>
        <Svg viewBox={`${-half} ${-half} ${half * 2} ${half * 2}`} width="100%" height="100%"><AreaRing x={0} y={0} r={n.r} col={n.col} /></Svg>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[box(n.x, n.y, h * 26 / 30, h), pinDown]}>
        <Svg viewBox="-13 -15 26 30" width="100%" height="100%">
          <G transform="rotate(-5)">
            <Rect x={-10} y={-11.5} width={20} height={24} rx={1.5} fill={DP.cream} stroke={T.void} strokeWidth={1.4} />
            <IconG e={n.e} x={0} y={-1} size={12} color={T.void} weight={2.2} />
            <Path d="M-6,8H6" stroke={T.void} strokeOpacity={0.45} strokeWidth={1.4} strokeLinecap="round" />
            <Circle cx={0} cy={-11} r={2.6} fill={T.coral} stroke={T.void} strokeWidth={1} />
          </G>
        </Svg>
      </Animated.View>
    </>
  );
}
/** The cursor you place a waypoint with on a controller: its centre is the exact spot. Over every icon, so nothing hides it. */
function AimCursor({ W, H }: { W: number; H: number }) {
  const g = useGameObj(), a = useSyncExternalStore(g.onAim, () => g.mapAim, () => g.mapAim);
  if (!a) return null;
  const f = CITY[a.d].grid, p = spotAt(a.d, { x: a.x * f.W, y: a.y * f.H }, W, H);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
        <G transform={`translate(${p.x},${p.y})`}>
          {/* Dark under gold, so it reads on every district's colour. */}
          {[{ c: T.void, w: 5 }, { c: GPS, w: 2.2 }].map((x) => (
            <G key={x.w}>
              <Circle r={9} fill="none" stroke={x.c} strokeWidth={x.w} />
              <Path d="M-14,0H-5M5,0H14M0,-14V-5M0,5V14" stroke={x.c} strokeWidth={x.w} strokeLinecap="round" />
            </G>
          ))}
          <Circle testID="aim" r={1.6} fill={GPS} stroke={T.void} strokeWidth={0.8} />
        </G>
      </Svg>
    </View>
  );
}
/** Rings of light spreading from where you are, so the eye lands there first. Placed in % of the map's box, which has the
 *  drawing's own shape. Under reduced motion the still glow does the job. */
function YouPulse({ x, y, W, H }: { x: number; y: number; W: number; H: number }) {
  if (useReducedMotion()) return null;
  const pc = (v: number, of: number) => `${(v / of) * 100}%` as const;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: pc(x - YOU_GLOW, W), top: pc(y - YOU_GLOW, H), width: pc(YOU_GLOW * 2, W), height: pc(YOU_GLOW * 2, H) }}>
      {[0, 1000].map((d) => <Animated.View key={d} style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 999, borderWidth: u(3), borderColor: T.mint }, youRing(d)]} />)}
    </View>
  );
}
/** A badge on the HQ: they are bringing somebody in. */
function HqNews({ d, car, W, H }: { d: number; car: boolean; W: number; H: number }) {
  const p = hqOnMap(d, W, H);
  return p ? <G transform={`translate(${p.x + p.r + 3},${p.y - p.r - 3})`}><Circle r={7.5} fill={T.danger} stroke={T.void} strokeWidth={1.8} /><IconG e={car ? '🚘' : 'walk'} x={0} y={0} size={10} color={T.ink} weight={2.2} /></G> : null;
}
type CityMapData = NonNullable<ReturnType<typeof cityMapData>>;
/** The in-run map's icons as marks (QA, Dec 2026): what each one is, on hover, long press or the controller ring. */
export function cityMarks(m: CityMapData, W: number, H: number): MapMark[] {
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
  if (m.shut) for (const [a, b] of ROADS) { const q = roadMid(a, b, W, H); if (q) out.push({ key: `sh${a}-${b}`, x: q.x, y: q.y, r: 9, label: t('Road shut, {0} to {1}', CITY[a].name, CITY[b].name), card: MARK_CARD.shut(CITY[a].name, CITY[b].name, m.shut), pad: true }); }
  for (const c of m.nodes) {
    const p = mapCentre(c.id, W, H), sz = planBox(c.id, W, H);
    m.signals.filter((x) => x.d === c.id).forEach((x, i) => { const q = at(c.id, x.x, x.y); out.push({ key: `sg${c.id}-${i}`, ...q, r: Math.max(3, x.r * sz.w), label: t('Shard signal in {0}', c.name), card: MARK_CARD.signal(c.name), d: c.id, pad: true }); });
    if (c.exit) { const q = exitOnPlan(c.id, c.exit, W, H); out.push({ key: `ex${c.id}`, x: p.x + q.x, y: p.y + q.y, r: 12, label: t('Backdoor in {0}', c.name), card: MARK_CARD.exit(c.name, m.door!.when, m.door!.key), d: c.id, pad: true }); }
    const area = m.door?.d === c.id ? m.door.area : null;
    if (area) out.push({ key: `da${c.id}`, ...at(c.id, area.x, area.y), r: Math.max(3, area.r * sz.w), label: t('Backdoor area in {0}', c.name), card: MARK_CARD.area(c.name, m.door!.when), d: c.id, pad: true });
  }
  if (m.goal) { const q = at(m.goal.d, m.goal.x, m.goal.y); out.push({ key: 'goal', ...q, r: 13, label: t('GPS goal'), card: MARK_CARD.goal(m.goal.icon), d: m.goal.d, pad: true }); }
  else if (m.pin) { const q = at(m.pin.d, m.pin.x, m.pin.y); out.push({ key: 'pin', ...q, r: 12, label: t('Waypoint in {0}', CITY[m.pin.d].name), card: MARK_CARD.pin(CITY[m.pin.d].name), d: m.pin.d, pad: true }); }
  out.push(...baseMarks(W, H, null, true, m.hq ? MARK_CARD.hq(CITY[m.hq.d].name, m.hq.coming?.name, m.hq.coming?.car, m.hq.cells) : undefined));
  return out;
}
/** What moves along a trip's route. */
const RIDE_ICON: Record<TravelMode, string> = { walk: 'walk', lift: 'car', subway: 'metro', van: 'van' };
/** A trip on the map (owner feedback): the exact route from the spot you set off from to the spot you'll step out
 *  on, one solid amber line, and what you travel in running along it. The route is fixed per trip; only the marker redraws,
 *  every display frame, so the rest of the map stays still. */
function TransitRoute({ tr, W, H }: { tr: { mode: TravelMode; from: number; to: number; at: Pos; start: Pos }; W: number; H: number }) {
  const pts = useMemo(() => transferRoute(tr, tr.start, W, H), [tr.mode, tr.from, tr.to, tr.at.x, tr.at.y, tr.start.x, tr.start.y, W, H]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
  const a = pts[0], b = pts[pts.length - 1];
  return (
    <G>
      <Path d={d} fill="none" stroke={T.void} strokeOpacity={0.8} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={d} fill="none" stroke={T.amber} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      {/* where you set off: a hollow ring on the exact spot */}
      <Circle cx={a.x} cy={a.y} r={5} fill={T.void} stroke={T.amber} strokeWidth={2} />
      {/* where you'll step out: the waypoint's own mark */}
      <Circle cx={b.x} cy={b.y} r={9} fill={T.amber} stroke={T.void} strokeWidth={2} />
      <IconG e="pin" x={b.x} y={b.y} size={11} color={T.void} weight={2.2} />
      <TransitMarker pts={pts} icon={RIDE_ICON[tr.mode]} />
    </G>
  );
}
/** The moving part of a trip: you, as what you travel in. */
function TransitMarker({ pts, icon }: { pts: { x: number; y: number }[]; icon: string }) {
  const f = routeProgress(useTripShare());
  const p = pointAlong(pts, f);
  return (
    <G transform={`translate(${p.x},${p.y})`}>
      <Circle r={20} fill={T.amber} opacity={0.25} />
      <Circle r={13} fill={T.ink} stroke={T.void} strokeWidth={2.4} />
      <IconG e={icon} x={0} y={0} size={16} color={T.void} weight={2.2} />
    </G>
  );
}
/** The 📡 overview card: who's out there, then Continue to fly back in and resume (decision 91). A couch, safehouse or
 *  car is only a look (`look`): no button, it flies back in by itself, or at once on a tap. */
export function Overview({ maxWidth, bottom }: { maxWidth: number; bottom: number }) {
  const g = useGameObj();
  const o = useGame((x) => {
    if (!x.overview || x.overview.phase === 'in') return null;
    const s = x.s, e = gpsGoal(s);
    if (x.overview.kind === 'bed' && e) {
      const blocks = Math.max(1, Math.round((Math.abs(e.at.x - s.runner.pos.x) + Math.abs(e.at.y - s.runner.pos.y)) / 24));
      const host = e.npc === null ? null : s.npcs[e.npc];
      if (e.bag && s.errand) return { look: true, icon: '🎒', title: t('A park, {0} block{1} away', blocks, blocks === 1 ? '' : 's'), sub: clue(s.errand) };
      if (e.tapes) return { look: true, icon: '📼', title: t('Their HQ, {0} block{1} away', blocks, blocks === 1 ? '' : 's'), sub: t('The tapes are on the shelf in the archive.') };
      if (e.lift !== undefined) return { look: true, icon: '🚗', title: t('{0}\'s car, {1} block{2} away', host?.name ?? t('Their'), blocks, blocks === 1 ? '' : 's'), sub: t('Ride to {0} {1}. Get spotted on the way and it\'s off.', CITY[e.lift].icon, CITY[e.lift].name) };
      return e.npc === null
        ? { look: true, icon: '🏠', title: t('Safehouse, {0} block{1} away', blocks, blocks === 1 ? '' : 's'), sub: t('Get there unseen. Spotted, it\'s burned.') }
        : { look: true, icon: '🛋️', title: t('{0}\'s place, {1} block{2} away', host?.name ?? t('Their'), blocks, blocks === 1 ? '' : 's'), sub: t('Stay with them. Get spotted and the offer\'s off.') };
    }
    const hs = huntersHere(s);
    const chasing = hs.filter((h) => h.mode === 'chase').length, searching = hs.filter((h) => h.mode === 'investigate').length;
    return {
      look: false, icon: '📡', title: t('{0} hunter{1} in {2}', hs.length, hs.length === 1 ? '' : 's', CITY[s.d].name),
      sub: [chasing ? t('{0} chasing you', chasing) : '', searching ? t('{0} searching', searching) : '', t('tracked for {0} min', Math.max(0, Math.round(s.revealUntil - s.t)))].filter(Boolean).join(' · '),
    };
  });
  if (!o) return null;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: u(bottom + 10), alignItems: 'center', paddingHorizontal: u(10) }, slideIn]}
      onLayout={(e) => { g.overviewCard = e.nativeEvent.layout.height + u(bottom + 20); }}>
      <View style={[panel, { width: '100%', maxWidth: u(maxWidth), padding: u(14), gap: u(10) }]}>
        <View style={{ gap: u(6) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
            <Icon e={o.icon} size="lg" color={DOLL ? T.pick : T.cyan} />
            <Text accessibilityRole="header" style={[type.title('xl'), { flex: 1 }]}>{o.title}</Text>
            {!o.look && <View accessible accessibilityLabel={t('Game paused')}><Icon e="pause" size="md" color={T.ink2} /></View>}
          </View>
          <Text style={type.meta('md')}>{o.sub}</Text>
        </View>
        {!o.look && <Btn tier="primary" size="lg" icon="play" onPress={() => g.endOverview()} autoFocus level={2} accessibilityLabel={t('Continue')}>{t('Continue')}</Btn>}
      </View>
    </Animated.View>
  );
}
