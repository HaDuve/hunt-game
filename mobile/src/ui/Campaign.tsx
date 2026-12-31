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
import { A, DOLL, DP, font, grad, leftEdge, r, shadow, T, TOUCH, type, u, useViewport, word, slab } from './theme';
import { Icon } from './Icon';
import { Badge, Btn, CloseBtn, IconBtn } from './kit';
import { Slam } from './Slam';
import { beatMeaning } from './slamPlan';
import { blink, dealIn, fadeIn, glitchCut, slam } from './anim';
import { TWIST_MS, credits, epilogue, hijack } from './ending';
import Portrait from './Portrait';
import { CoverScroll, FigureArt, NemesisCard, TopBar, fill, runClock } from './Covers';
import { Info, type HintBody } from './hint';
import { ModeBadge, modeName, ModePick } from './ModePick';
import { GoalTrack } from './GoalTrack';
import { t, localize } from '../../../src/survival/i18n';

/** Dollhouse: the front page is real newsprint, warm paper with dark ink. */
const PAPER = { backgroundColor: DP.cream, borderWidth: 0, borderRadius: r.xs, boxShadow: shadow.lift } as const;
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
  const num = <Text style={[type.tele('md', s.active ? T.pick : T.muted), { width: u(14) }]}>{s.i + 1}</Text>;
  if (s.empty) {
    return (
      <Press accessibilityRole="button" accessibilityLabel={t('Slot {0}, empty: new game', s.i + 1)} accessibilityState={{ selected: s.active }} onPress={onPick}
        style={(ps) => [{ flexDirection: 'row', alignItems: 'center', gap: u(12), minHeight: u(84), paddingHorizontal: u(14), borderRadius: u(r.md), borderWidth: 1.5, borderStyle: 'dashed', borderColor: s.active ? T.pick : (ps as { hovered?: boolean }).hovered ? `${T.cyan}88` : T.lineHi, backgroundColor: s.active ? `${T.pick}0d` : 'transparent' }, DOLL ? { backgroundColor: A.sheet((ps as { hovered?: boolean }).hovered ? 1 : 0.93), borderWidth: 2 } : null]}>
        {num}
        <View style={{ width: u(52), alignItems: 'center' }}><Icon e="plus" size="xl" color={s.active ? T.pick : T.ink2} /></View>
        <Text style={type.label('base')}>{t('New save')}</Text>
        {s.active ? <View style={{ marginLeft: 'auto' }}><Badge tone="pick" solid icon="check" /></View> : null}
      </Press>
    );
  }
  const hood = hoodOf(s.hood);
  // Until its first run is under way the save can still change its mode, so it wears none.
  const picked = s.runs > 0 || s.run !== null;
  const label = t('Slot {0}: {1}, {2} runs, {3} of {4} copies out{5}{6}', s.i + 1, s.alias, s.runs, s.leaks, LEAKS, s.ng ? t(', New Game+ {0}', s.ng) : '', s.nemesis ? t(', hunted by {0}', s.nemesis) : '') + (picked ? `. ${modeName(s.custom)}` : '') + (s.run !== null ? `. ${t('Continue: {0}', runClock(s.run))}` : '');
  const edge = erasing ? T.danger : s.active ? T.pick : DP.plum;
  const facts = [s.runs === 1 ? t('1 run') : t('{0} runs', s.runs), t('{0}/{1} districts', s.unlocked, KINDS.length), s.nem ? t('hunted by {0}', s.nem.name) : null].filter(Boolean).join(' · ');
  // A corp dossier (#62): the photo, the name, how far the leak is, and LEAKED once the story broke.
  return (
    <View>
      <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: s.active }} onPress={onPick} disabled={erasing}
        style={(ps) => [{ minHeight: u(104), paddingRight: u(62), borderRadius: u(r.sm), borderWidth: 1, borderLeftWidth: 3, overflow: 'hidden',
          borderColor: erasing ? T.danger : s.active ? T.pick : (ps as { hovered?: boolean }).hovered ? `${T.cyan}77` : T.lineHi, borderLeftColor: erasing ? T.danger : hood,
          boxShadow: s.active && !erasing ? `0 0 0 3px ${T.pick}22, 0 10px 30px ${A.black(0.45)}` : `0 8px 22px ${A.black(0.4)}` },
          DOLL ? null : grad(`linear-gradient(120deg, ${hood}1f, ${A.sheet(0.96)} 45%)`), DOLL ? { ...slab(), borderWidth: 2, borderLeftWidth: 2, borderColor: edge, borderLeftColor: edge } : null, erasing ? { opacity: 0.5, filter: 'grayscale(1)' } : null,
          { transform: [{ translateY: u(ps.pressed ? 1.5 : 0) }] }] as never}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(12), paddingVertical: u(10), paddingLeft: u(12) }}>
          <Portrait look="hacker" hood={hood} w={52} h={64} radius={r.xs} />
          <View style={{ flex: 1, minWidth: 0, gap: u(3) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
              <Text numberOfLines={1} style={[type.title('xl'), { flexShrink: 1 }, erasing ? { textDecorationLine: 'line-through' } : null]}>{s.alias || '—'}</Text>
              {s.ng ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(3) }}><Icon e="crown" size="xs" color={T.amber} /><Text style={type.num('sm', '800')}>{`+${s.ng}`}</Text></View> : null}
              {picked ? <ModeBadge custom={s.custom} /> : null}
                          </View>
            {s.run !== null ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(5) }}><Icon mono e="play" size="xs" color={T.pick} /><Text numberOfLines={1} style={font('md', '700', { color: T.pick })}>{t('Continue: {0}', runClock(s.run))}</Text></View> : null}
            <Text style={font('md', '600', { color: s.leaks >= LEAKS ? T.mint : T.ink })}>{s.leaks >= LEAKS ? t('Leaked') : t('{0} of {1} copies out', s.leaks, LEAKS)}</Text>
            <Text style={font('md', '500', { color: T.ink2 })}>{facts}</Text>
          </View>
        </View>
      </Press>
      <View style={{ position: 'absolute', right: u(10), top: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', gap: u(6) }}>
        {s.active && !erasing ? <Badge tone="pick" solid icon="check" /> : null}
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
/** The story breaks (decision 151): the front page with the crew who carried it out, the nemesis arrested,
 *  the playthrough in numbers, and an epilogue that closes the game (decision 182). Its button is "the end"; the
 *  twist (credits, then the corp's hijack and New Game+) comes after. */
export function Finale({ insets }: Insets) {
  const g = useGameObj();
  const e = useGame((x) => (x.screen === 'finale' ? x.finale : null));
  const { width } = useViewport();
  if (!e) return null;
  if (e.stage === 'twist') return <Twist insets={insets} e={e} />;
  const head = t('THE CORP FALLS');
  const pw = Math.min(92, Math.floor((Math.min(width, 400) - 36 - 16) / 3));
  return (
    <CoverScroll kind="finale" insets={insets}
      footer={<Animated.View style={[{ opacity: 0 }, dealIn(2000)]}><Btn tier="primary" size="lg" stretch autoFocus label={t('The end')} onPress={() => g.finaleTwist()} /></Animated.View>}>
      <View style={{ gap: u(24) }}>
        {/* the front page: the one headline, the crew who carried it out, how many copies that makes */}
        <Animated.View style={[{ gap: u(12), padding: u(14), borderRadius: u(4), borderWidth: 1, borderColor: T.lineHi, opacity: 0 }, DOLL ? PAPER : grad(`linear-gradient(180deg, ${A.ink(0.08)}, ${A.sheet(0.96)} 70%)`), fadeIn(100)]}>
          <Text style={[word('md', '700', { color: DOLL ? DP.woodDark : T.muted, textAlign: 'center', paddingBottom: u(6), borderBottomWidth: 1, borderBottomColor: DOLL ? DP.creamShade : T.lineHi } as never)]}>{t('City Herald')}</Text>
          <Animated.View style={[{ alignSelf: 'center', maxWidth: '100%', opacity: 0 }, slam(250)]}><Slam text={head} meaning={beatMeaning('finale')} size={Math.min(40, Math.floor((40 * 16) / head.length))} spacing={0} maxWidthFit color={DOLL ? DP.ink : undefined} /></Animated.View>
          <View style={{ flexDirection: 'row', gap: u(8), justifyContent: 'center' }} accessibilityLabel={t('Carried out by {0}', e.crew.map((c) => c.alias).join(', '))}>
            {e.crew.map((c, i) => (
              <Animated.View key={i} style={[{ width: u(pw), opacity: 0 }, slam(500 + i * 250)]}>
                <Info pad hint={{ title: c.alias, sub: t('Copy {0} of {1}', i + 1, LEAKS), icon: 'news', tone: T.mint, text: t('Escaped the city with a copy of the evidence.') }} label={t('{0}, carried copy {1} out', c.alias, i + 1)} style={{ alignItems: 'center', gap: u(4), borderRadius: u(r.xs) }}>
                  <Portrait look="hacker" hood={hoodOf(c.hood)} w={pw} h={Math.round(pw * 1.2)} radius={r.xs} />
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={word('md', '800', { maxWidth: '100%', ...(DOLL ? { color: DP.ink } : null) })}>{c.alias}</Text>
                </Info>
              </Animated.View>
            ))}
          </View>
          <Text style={font('md', '700', { textAlign: 'center', ...(DOLL ? { color: DP.ink } : null) })}>{t('{0} of {1} copies out', e.crew.length, LEAKS)}</Text>
        </Animated.View>
        {e.nemesis ? <NemesisCard n={e.nemesis} headline={t('{0} is arrested.', e.nemesis.name)} beaten anim={fadeIn(300, 1300)} /> : null}
        {/* The epilogue: the last words of the game, as far as the player knows (decision 182). */}
        <Animated.View accessible accessibilityLabel={t('{0} The end.', epilogue(e.ng - 1, e.nemesis?.name ?? null).join(' '))} style={[{ gap: u(6), opacity: 0 }, dealIn(1600)]}>
          {epilogue(e.ng - 1, e.nemesis?.name ?? null).map((l, i) => (
            <Text key={i} style={font(i === 2 ? 'lg' : 'base', i === 2 ? '800' : '500', { color: i === 2 ? T.ink : T.ink2, textAlign: 'center', lineHeight: u(i === 2 ? 22 : 20) })}>{l}</Text>
          ))}
        </Animated.View>
        <Animated.Text style={[font('md', '600', { color: T.ink2, textAlign: 'center', opacity: 0 }), dealIn(1800)]}>{[t('{0} runs', e.runs), e.wins === 1 ? t('1 escape') : t('{0} escapes', e.wins), t('{0} districts', e.districts), e.contacts === 1 ? t('1 contact') : t('{0} contacts', e.contacts)].join(' · ')}</Animated.Text>
      </View>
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
      <Animated.View style={[{ borderRadius: u(DOLL ? r.md : 4), borderWidth: DOLL ? 2 : 1.5, borderColor: T.danger, overflow: 'hidden', backgroundColor: A.black(0.72), boxShadow: DOLL ? undefined : `0 0 26px ${A.dangerDeep(0.5)}` }, glitchCut]}>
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
        style={[{ gap: u(10), padding: u(12), borderRadius: u(r.md), borderWidth: 1, borderColor: `${T.amber}55`, ...leftEdge(T.amber), opacity: 0 }, DOLL ? slab() : grad(`linear-gradient(135deg, ${A.amber(0.10)}, ${A.sheet(0.96)} 60%)`), dealIn(2100)]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
          <Text style={[type.display('xxl'), { flex: 1, color: T.amber }]}>{t('New Game+{0}', e.ng > 1 ? ` ${e.ng}` : '')}</Text>
        </View>
        {NG_ROWS(e).map((row) => (
          <Info key={row.k} pad hint={NG_HINT[row.k]} label={row.text} style={{ flexDirection: 'row', alignItems: 'center', gap: u(10), borderRadius: u(r.sm), paddingLeft: 0 }}>
            {row.badge}<Text style={font('md', '600', { color: T.ink2 })}>{row.text}</Text>
          </Info>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10), paddingLeft: 0 }}>
          <GoalTrack crew={[]} ng={e.ng} size="sm" />
          <Text style={font('md', '600', { color: T.ink2 })}>{t('The leak starts over')}</Text>
        </View>
      </Animated.View>
    </CoverScroll>
  );
}
