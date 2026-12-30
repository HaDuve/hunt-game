// The campaign around the runs (decision 151): the save slots with a hard-to-trigger erase, and the ending when the
// third copy of the evidence gets out of the city. The ending plays as the end of the game; New Game+ is the twist
// after the credits start to roll (decision 182).
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { HOODS, LEAKS } from '../../../src/survival/meta';
import { KINDS } from '../../../src/survival/city';
import type { Ending, SlotInfo } from '../game/game';
import { useGame, useGameObj } from './useGame';
import { Press } from './focus';
import { mix, A, DOLL, DP, font, grad, keycap, leftEdge, r, RAW, shadow, T, TOUCH, type, u, useViewport, word } from './theme';
import { Icon } from './Icon';
import { Badge, Btn, CloseBtn, IconBtn, Pips } from './kit';
import { Slam } from './Slam';
import { beatMeaning } from './slamPlan';
import { bin, blink, dealIn, fadeIn, glitchCut, popChip, slam } from './anim';
import { TWIST_MS, credits, epilogue, hijack } from './ending';
import Portrait from './Portrait';
import { CountStat, CoverScroll, FigureArt, NemesisCard, STAT_HINT, TopBar, fill, runClock } from './Covers';
import { Info, type HintBody } from './hint';
import { ModeBadge, modeName, ModePick } from './ModePick';
import { GoalTrack } from './GoalTrack';
import { t, localize } from '../../../src/survival/i18n';

/** Dollhouse: the front page is real newsprint, warm paper with dark ink. */
const PAPER = { ...grad(`linear-gradient(180deg, ${T.ink}, ${DP.cream} 60%, ${DP.creamShade})`), borderColor: DP.creamShade, borderRadius: 8, boxShadow: `0 10px 22px ${A.black(0.45)}` } as const;
type Insets = { insets: { top: number; bottom: number } };
const hoodOf = (i: number) => (HOODS[i] ?? HOODS[0]).c;

// ---------- save slots ----------
/** Three saves. Tap one to play it; the slot in use wears the amber edge. Erasing takes the trash can, then a second button. */
export function SlotPicker({ insets }: Insets) {
  const g = useGameObj();
  const slots = useGame((x) => (x.screen === 'slots' ? x.slotList() : []));
  const erasing = useGame((x) => x.erasing), pick = useGame((x) => x.pickMode);
  const active = slots.find((s) => s.active);
  return (
    <CoverScroll kind="slots" insets={insets}
      head={<TopBar insets={insets} back={{ label: t('Title'), onPress: () => g.closeSlots() }} pad={erasing === null} right={DOLL ? undefined : <Icon e="slots" size="lg" color={T.ink2} />} />}
      footer={pick ? null : <Btn tier="primary" size="lg" autoFocus={erasing === null} icon="play" label={active && !active.empty ? active.run === null ? t('Play as {0}', active.alias) : t('Continue: {0}', runClock(active.run)) : undefined} onPress={() => g.enter()} />}>
      {slots.map((s, i) => (
        <Animated.View key={s.i} style={[{ gap: u(8) }, dealIn(i * 80)]}>
          <SlotCard s={s} erasing={erasing === s.i} onPick={() => { g.useSlot(s.i); g.openSlots(); }} onErase={() => g.askErase(s.i)} />
          {/* A new save's choice opens right under it, so there is no doubt which one it is for. */}
          {s.active && pick && erasing === null ? <Animated.View style={fadeIn(160)}><ModePick onStory={() => g.startAs(false)} onCustom={() => g.openCustom()} /></Animated.View> : null}
          {erasing === s.i ? (
            <Animated.View style={[{ flexDirection: 'row', gap: u(8), alignItems: 'center' }, fadeIn(160)]}>
              <View style={{ flex: 1 }}><Btn tier="danger" size="lg" settle icon="trash" sound="none" label={t('Erase for good')} onPress={() => g.eraseSlot(s.i)} /></View>
              <CloseBtn onPress={() => g.askErase(null)} label={t('Keep this save')} size={44} />
            </Animated.View>
          ) : null}
        </Animated.View>
      ))}
    </CoverScroll>
  );
}

function SlotCard({ s, erasing, onPick, onErase }: { s: SlotInfo; erasing: boolean; onPick: () => void; onErase: () => void }) {
  const num = <Text style={[type.tele('md', s.active ? T.amber : T.muted), { width: u(14) }]}>{s.i + 1}</Text>;
  if (s.empty) {
    return (
      <Press accessibilityRole="button" accessibilityLabel={t('Slot {0}, empty: new game', s.i + 1)} accessibilityState={{ selected: s.active }} onPress={onPick}
        style={(ps) => [{ flexDirection: 'row', alignItems: 'center', gap: u(12), minHeight: u(84), paddingHorizontal: u(14), borderRadius: u(r.md), borderWidth: 1.5, borderStyle: 'dashed', borderColor: s.active ? T.amber : (ps as { hovered?: boolean }).hovered ? `${T.cyan}88` : T.lineHi, backgroundColor: s.active ? `${T.amber}0d` : 'transparent' }, DOLL ? { backgroundColor: A.sheet((ps as { hovered?: boolean }).hovered ? 1 : 0.93), borderWidth: 2 } : null]}>
        {num}
        <View style={{ width: u(44), height: u(44), borderRadius: u(22), alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: s.active ? `${T.amber}88` : T.line }}>
          <Icon e="plus" size="lg" color={s.active ? T.amber : T.ink2} />
        </View>
        <Text style={type.label('base')}>{t('New save')}</Text>
        {s.active ? <View style={{ marginLeft: 'auto' }}><Badge tone="amber" solid icon="check" /></View> : null}
      </Press>
    );
  }
  const hood = hoodOf(s.hood);
  // Until its first run is under way the save can still change its mode, so it wears none.
  const picked = s.runs > 0 || s.run !== null;
  const label = t('Slot {0}: {1}, {2} runs, {3} of {4} copies out{5}{6}', s.i + 1, s.alias, s.runs, s.leaks, LEAKS, s.ng ? t(', New Game+ {0}', s.ng) : '', s.nemesis ? t(', hunted by {0}', s.nemesis) : '') + (picked ? `. ${modeName(s.custom)}` : '') + (s.run !== null ? `. ${t('Continue: {0}', runClock(s.run))}` : '');
  // A corp dossier (#62): the photo, the name, how far the leak is, and LEAKED once the story broke.
  return (
    <View>
      <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: s.active }} onPress={onPick} disabled={erasing}
        style={(ps) => [{ minHeight: u(104), paddingRight: u(62), borderRadius: u(r.sm), borderWidth: 1, borderLeftWidth: DOLL ? 1 : 3, overflow: 'hidden',
          borderColor: erasing ? T.danger : s.active ? T.amber : (ps as { hovered?: boolean }).hovered ? `${T.cyan}77` : T.lineHi, borderLeftColor: erasing ? T.danger : hood,
          boxShadow: s.active && !erasing ? `0 0 0 3px ${T.amber}22, 0 10px 30px ${A.black(0.45)}` : `0 8px 22px ${A.black(0.4)}` },
          grad(`linear-gradient(120deg, ${hood}1f, ${A.sheet(0.96)} 45%)`), DOLL ? { backgroundColor: DP.plum, borderWidth: 2, borderColor: erasing ? T.danger : s.active ? T.amber : DP.ink, borderLeftColor: undefined, borderRadius: u(r.md), boxShadow: shadow.lift, ...grad(`linear-gradient(120deg, ${hood}55, ${DP.plumMid} 38%, ${DP.plum})`) } : null, erasing ? { opacity: 0.5, filter: 'grayscale(1)' } : null,
          { transform: [{ translateY: u(ps.pressed ? 1.5 : 0) }] }] as never}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(12), paddingVertical: u(10), paddingLeft: u(12) }}>
          <Portrait look="hacker" hood={hood} w={52} h={64} radius={4} ring={`0 0 0 1.5px ${hood}88`} />
          <View style={{ flex: 1, minWidth: 0, gap: u(7) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
              <Text numberOfLines={1} style={[type.title('xl'), { flexShrink: 1 }, erasing ? { textDecorationLine: 'line-through' } : null]}>{s.alias || '—'}</Text>
              {s.ng ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(3) }}><Icon e="crown" size="xs" color={T.amber} /><Text style={type.num('sm', '800')}>{`+${s.ng}`}</Text></View> : null}
              {picked ? <ModeBadge custom={s.custom} /> : null}
              {s.leaks >= LEAKS ? <Text style={type.tele('micro', T.mint)}>{t('Leaked')}</Text> : null}
            </View>
            {s.run !== null ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(5) }}><Icon e="play" size="xs" color={T.amber} /><Text numberOfLines={1} style={font('md', '700', { color: T.amber })}>{t('Continue: {0}', runClock(s.run))}</Text></View> : null}
            {/* Each record explains itself: hover (or tap) for a mini card. */}
            <GoalTrack crew={s.crew} ng={s.ng} wins={s.wins} size="sm" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: u(10) }}>
              <Info hint={STAT_HINT.runs(s.runs, s.wins)} label={t('{0} runs', s.runs)} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}><Text style={[type.num('md', '700'), { color: T.ink2 }]}>{s.runs === 1 ? t('1 run') : t('{0} runs', s.runs)}</Text></Info>
              <Info hint={STAT_HINT.maps(s.unlocked)} label={t('{0} of {1} districts', s.unlocked, KINDS.length)} style={{ flexDirection: 'row', alignItems: 'center', gap: u(5) }}><Icon e="map" size="sm" color={T.ink2} /><Pips n={s.unlocked} of={KINDS.length} size={4} gap={2} square color={T.ink2} /></Info>
              {s.nem ? <Info hint={STAT_HINT.nemesis(s.nem)} label={t('Hunted by {0}', s.nem.name)} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4), maxWidth: u(120) }}><Icon e="skull" size="xs" color={T.danger} /><Text numberOfLines={1} style={font('md', '700', { color: T.dangerPale })}>{s.nem.name}</Text></Info> : null}
            </View>
          </View>
        </View>
      </Press>
      <View style={{ position: 'absolute', right: u(10), top: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', gap: u(6) }}>
        {s.active && !erasing ? <Badge tone="amber" solid icon="check" /> : null}
        {erasing ? null : <IconBtn icon="trash" label={t('Erase slot {0}', s.i + 1)} onPress={onErase} size={TOUCH} dim />}
      </View>
    </View>
  );
}

// ---------- the ending ----------
/** New Game+'s three changes, one card each (end-screen overlays). */
const NG_HINT: Record<'allies' | 'informers' | 'crew', HintBody> = localize({
  allies: { title: 'Allies', sub: 'New Game+', icon: 'smile', tone: T.mint, text: 'About a quarter of the locals are fans: they start out friendly.' },
  informers: { title: 'Informers', sub: 'New Game+', icon: 'phone', tone: T.coral, text: 'About one local in five informs for the corp: always wary, they call in anything odd and turn on you once you\'re wanted.' },
  crew: { title: 'Your crew', sub: 'New Game+', icon: 'hacker', tone: T.cyan, text: 'The hackers who carried the leak out run in the city with you.' },
});
/** The story breaks (decision 151): a live broadcast of the leak, the crew who carried it out, the nemesis arrested,
 *  the playthrough in numbers, and an epilogue that closes the game (decision 182). Its button is "the end"; the
 *  twist (credits, then the corp's hijack and New Game+) comes after. */
export function Finale({ insets }: Insets) {
  const g = useGameObj();
  const e = useGame((x) => (x.screen === 'finale' ? x.finale : null));
  const you = useGame((x) => hoodOf(x.meta.you.hood));
  const { width } = useViewport();
  if (!e) return null;
  if (e.stage === 'twist') return <Twist insets={insets} e={e} />;
  const pw = Math.min(92, Math.floor((Math.min(width, 400) - 36 - 16) / 3));
  return (
    <CoverScroll kind="finale" insets={insets} backdrop={<FigureArt look="hacker" hood={you} tone={T.mint} />}
      footer={<Animated.View style={[{ opacity: 0 }, dealIn(2600)]}><Btn tier="primary" size="lg" autoFocus icon="news" label={t('The end')} onPress={() => g.finaleTwist()} /></Animated.View>}>
      {/* city screens (#62): one per copy out, each showing the leak in the crew's colour */}
      <Animated.View style={[{ flexDirection: 'row', gap: u(8), opacity: 0 }, fadeIn(150)]} accessible accessibilityLabel={t('{0} city screens show the leak', e.crew.length)}>
        {e.crew.map((c, i) => (
          <View key={i} style={{ flex: 1, height: u(54), borderRadius: u(DOLL ? 14 : 4), borderWidth: DOLL ? 3 : 1.5, borderColor: `${hoodOf(c.hood)}aa`, backgroundColor: DOLL ? T.void : A.black(0.7), overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 16px ${hoodOf(c.hood)}44` }}>
            <Icon e="news" size="xl" color={hoodOf(c.hood)} />
            <View pointerEvents="none" style={[fill, grad(`repeating-linear-gradient(0deg, ${A.black(0.35)} 0px, ${A.black(0.35)} 1px, transparent 1px, transparent 3px)`)]} />
            <Animated.View style={[{ position: 'absolute', left: u(4), top: u(4), width: u(5), height: u(5), borderRadius: u(3), backgroundColor: T.danger }, blink(1000, 0.2)]} />
          </View>
        ))}
      </Animated.View>
      {/* the front page: the one headline, the crew who carried it out */}
      <Animated.View style={[{ gap: u(10), padding: u(12), borderRadius: u(4), borderWidth: 1, borderColor: T.lineHi, opacity: 0 }, grad(`linear-gradient(180deg, ${A.ink(0.08)}, ${A.sheet(0.96)} 70%)`), DOLL ? PAPER : null, fadeIn(100)]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), borderBottomWidth: 1, borderBottomColor: DOLL ? DP.creamShade : T.lineHi, paddingBottom: u(6) }}>
          <Text style={type.tele('xs', DOLL ? DP.woodDark : T.muted)}>{t('City Herald')}</Text>
          <View style={{ flex: 1 }} />
          <Icon e="news" size="sm" color={DOLL ? DP.woodDark : T.muted} />
        </View>
        <View style={{ alignSelf: 'center', maxWidth: '100%' }}><Slam text={t('THE CORP FALLS')} meaning={beatMeaning('finale')} size={DOLL && t('THE CORP FALLS').length > 15 ? 26 : 32} spacing={DOLL ? 0 : 1} maxWidthFit color={DOLL ? DP.ink : undefined} /></View>
        {/* who carried a copy out, in the hoodie they escaped in */}
        <View style={{ flexDirection: 'row', gap: u(8), justifyContent: 'center' }} accessibilityLabel={t('Carried out by {0}', e.crew.map((c) => c.alias).join(', '))}>
          {e.crew.map((c, i) => (
            <Animated.View key={i} style={[{ width: u(pw), opacity: 0 }, slam(500 + i * 350)]}>
             <Info pad hint={{ title: c.alias, sub: t('Copy {0} of {1}', i + 1, LEAKS), icon: 'news', tone: hoodOf(c.hood), text: t('Escaped the city with a copy of the evidence.') }} label={t('{0}, carried copy {1} out', c.alias, i + 1)} style={{ alignItems: 'center', gap: u(4), borderRadius: u(4) }}>
              <View>
                <Portrait look="hacker" hood={hoodOf(c.hood)} w={pw} h={Math.round(pw * 1.2)} radius={4} ring={`0 0 0 2px ${hoodOf(c.hood)}, 0 0 22px ${hoodOf(c.hood)}55`} />
                <View style={{ position: 'absolute', right: u(-5), bottom: u(-5), width: u(22), height: u(22), borderRadius: u(11), backgroundColor: T.mint, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: T.bg }}><Icon e="check" size="xs" color={T.void} weight={3} /></View>
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={word('md', '900', { letterSpacing: u(0.5), textTransform: 'uppercase', maxWidth: '100%', ...(DOLL ? { color: DP.ink } : null) })}>{c.alias}</Text>
             </Info>
            </Animated.View>
          ))}
        </View>
      </Animated.View>
      {/* the red chyron */}
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'stretch', borderRadius: u(DOLL ? 12 : 3), overflow: 'hidden', opacity: 0 }, fadeIn(300)]} accessible accessibilityLabel={t('Breaking news: the evidence is out')}>
        <View style={{ backgroundColor: T.danger, paddingHorizontal: u(10), justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
          <Animated.View style={[{ width: u(8), height: u(8), borderRadius: u(4), backgroundColor: T.ink }, blink(1000, 0.2)]} />
          <Text style={type.tele('sm', T.ink)}>{t('Breaking')}</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: A.dangerDeep(0.85), paddingHorizontal: u(10), paddingVertical: u(8) }}>
          <Text numberOfLines={1} style={type.tele('sm', T.ink)}>{t('{0} of {1} copies out', e.crew.length, LEAKS)}</Text>
        </View>
      </Animated.View>
      {e.nemesis ? <NemesisCard n={e.nemesis} headline={t('{0} is arrested.', e.nemesis.name)} beaten anim={fadeIn(400, 1600)} /> : null}
      <Animated.View style={[{ flexDirection: 'row', gap: u(6), opacity: 0 }, dealIn(1900)]}>
        {/* the playthrough in numbers; each one's card says what it counts */}
        {([[e.runs, t('Runs'), 'play', STAT_HINT.runs(e.runs, e.wins)], [e.wins, t('Escapes'), 'door', STAT_HINT.leaks(e.crew.length, e.wins)], [e.districts, t('Districts'), 'map', STAT_HINT.maps(e.districts)],
          [e.contacts, t('Contacts'), 'star', { title: t('Contacts'), sub: t('{0} made', e.contacts), icon: 'smile', tone: T.mint, text: t('Locals who turned friendly and remembered you in later runs.') }]] as [number, string, string, HintBody][]).map(([v, label, icon, hint], i) => (
          <Info key={label} pad hint={hint} label={`${v} ${label}`} style={{ flex: 1 }}><CountStat value={String(v)} label={label} icon={icon} i={i} /></Info>
        ))}
      </Animated.View>
      {/* The epilogue: the last words of the game, as far as the player knows (decision 182). */}
      <Animated.View accessible accessibilityLabel={t('{0} The end.', epilogue(e.ng - 1, e.nemesis?.name ?? null).join(' '))}
        style={[{ gap: u(8), padding: u(14), borderRadius: u(r.md), borderWidth: 1, borderColor: T.lineHi, alignItems: 'center', opacity: 0 }, grad(`linear-gradient(180deg, ${A.mint(0.06)}, ${A.sheet(0.96)} 70%)`), DOLL ? { borderWidth: 2, borderColor: DP.ink, boxShadow: shadow.lift, ...grad(`linear-gradient(180deg, ${DP.plumMid}, ${DP.plum})`) } : null, dealIn(2200)]}>
        {epilogue(e.ng - 1, e.nemesis?.name ?? null).map((l, i) => (
          <Text key={i} style={[font('md', i === 2 ? '800' : '500', { color: i === 2 ? T.ink : T.ink2, textAlign: 'center' })]}>{l}</Text>
        ))}
        <Text style={[type.tele('md', T.amber), { marginTop: u(4), letterSpacing: u(6) }]}>{t('The end')}</Text>
      </Animated.View>
    </CoverScroll>
  );
}

// ---------- the twist (decision 182) ----------
/** New Game+'s three changes, plus the leak starting over. */
const NG_ROWS = (e: { crew: { hood: number }[] }) => [
  { k: 'allies' as const, badge: <Badge tone="mint" icon="smile" />, text: t('Some locals are on your side') },
  { k: 'informers' as const, badge: <Badge tone="coral" icon="phone" />, text: t('Some inform for the corp') },
  { k: 'crew' as const, badge: <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(3) }}><Icon e="hacker" size="sm" color={T.ink2} />{e.crew.map((c, i) => <View key={i} style={{ width: u(9), height: u(9), borderRadius: u(5), backgroundColor: hoodOf(c.hood) }} />)}</View>, text: t('Your crew runs with you') },
];
/** The credits roll (THE END, who starred, who got arrested); then the corp hijacks the signal: their lines, IT'S NOT
 *  OVER, and only then the words New Game+. Reduced motion skips the roll. */
function Twist({ insets, e }: Insets & { e: Ending }) {
  const g = useGameObj();
  const reduced = useReducedMotion();
  const [cut, setCut] = useState(reduced);
  useEffect(() => { if (cut) return; const tm = setTimeout(() => setCut(true), TWIST_MS); return () => clearTimeout(tm); }, [cut]);
  const nem = e.nemesis?.name ?? null;
  if (!cut) {
    return (
      <View style={[fill, { backgroundColor: T.void, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top, paddingBottom: insets.bottom }]} accessible accessibilityLabel={t('The end. Credits.')}>
        <View style={{ alignItems: 'center', gap: u(18), maxWidth: u(360), paddingHorizontal: u(18) }}>
          <Animated.Text style={[type.title('d1'), { color: T.ink, letterSpacing: u(8), textTransform: 'uppercase', opacity: 0 }, fadeIn(500)]}>{t('The end')}</Animated.Text>
          {credits(e.crew.map((c) => c.alias), nem).map(([k, v], i) => (
            <Animated.View key={k} style={[{ alignItems: 'center', gap: u(3), opacity: 0 }, fadeIn(400, 500 + i * 450)]}>
              <Text style={type.tele('xs', T.muted)}>{k}</Text>
              <Text style={font('md', '700', { color: T.ink2, textAlign: 'center' })}>{v}</Text>
            </Animated.View>
          ))}
        </View>
      </View>
    );
  }
  const h = hijack(e.ng - 1, nem);
  return (
    <CoverScroll kind="twist" insets={insets} backdrop={<FigureArt look="hunter" tone={T.danger} />}
      footer={<Animated.View style={[{ opacity: 0 }, dealIn(2200)]}><Btn tier="primary" size="lg" autoFocus icon="crown" label={t('New Game+{0}', e.ng > 1 ? ` ${e.ng}` : '')} onPress={() => g.startNewGamePlus()} /></Animated.View>}>
      {/* the hijacked feed: a red bar, scanlines, the corp's three lines */}
      <Animated.View style={[{ borderRadius: u(DOLL ? r.md : 4), borderWidth: DOLL ? 3 : 1.5, borderColor: `${T.danger}aa`, overflow: 'hidden', backgroundColor: A.black(0.72), boxShadow: `0 0 26px ${A.dangerDeep(0.5)}` }, glitchCut]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), backgroundColor: T.danger, paddingHorizontal: u(10), paddingVertical: u(6) }}>
          <Animated.View style={[{ width: u(8), height: u(8), borderRadius: u(4), backgroundColor: T.ink }, blink(700, 0.15)]} />
          <Text style={type.tele('sm', T.ink)}>{t('Signal hijacked')}</Text>
          <View style={{ flex: 1 }} />
          <Text style={type.tele('xs', T.ink)}>{h.from}</Text>
        </View>
        <View style={{ gap: u(10), padding: u(14) }}>
          {h.lines.map((l, i) => (
            <Animated.Text key={i} style={[type.tele('sm', i === 2 ? T.dangerPale : T.ink), { textTransform: 'none', letterSpacing: u(0.6), lineHeight: u(20), opacity: 0 }, fadeIn(250, 350 + i * 550)]}>{`> ${l}`}</Animated.Text>
          ))}
        </View>
        <View pointerEvents="none" style={[fill, grad(`repeating-linear-gradient(0deg, ${A.black(0.3)} 0px, ${A.black(0.3)} 1px, transparent 1px, transparent 3px)`)]} />
      </Animated.View>
      <Animated.View style={[{ alignSelf: 'center', maxWidth: '100%', opacity: 0 }, slam(2000)]}><Slam text={h.slam.toUpperCase()} meaning="danger" size={34} spacing={1} maxWidthFit /></Animated.View>
      {/* the reveal: New Game+, named for the first time, with what changes */}
      <Animated.View accessibilityLabel={t('New Game+{0}: some locals are on your side, some inform for the corp, your crew runs with you, and the leak starts over.', e.ng > 1 ? ` ${e.ng}` : '')}
        style={[{ gap: u(10), padding: u(12), borderRadius: u(r.md), borderWidth: 1, borderColor: `${T.amber}55`, ...leftEdge(T.amber), opacity: 0 }, grad(`linear-gradient(135deg, ${A.amber(0.10)}, ${A.sheet(0.96)} 60%)`), dealIn(2100)]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
          <Icon e="crown" size="lg" color={T.amber} />
          <Text style={[type.tele('md', T.amber), { flex: 1 }]}>{t('New Game+{0}', e.ng > 1 ? ` ${e.ng}` : '')}</Text>
        </View>
        {NG_ROWS(e).map((row) => (
          <Info key={row.k} pad hint={NG_HINT[row.k]} label={row.text} style={{ flexDirection: 'row', alignItems: 'center', gap: u(10), borderRadius: u(r.sm), paddingLeft: u(28) }}>
            {row.badge}<Text style={font('md', '600', { color: T.ink2 })}>{row.text}</Text>
          </Info>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10), paddingLeft: u(28) }}>
          <GoalTrack crew={[]} ng={e.ng} size="sm" />
          <Text style={font('md', '600', { color: T.ink2 })}>{t('The leak starts over')}</Text>
        </View>
      </Animated.View>
    </CoverScroll>
  );
}
