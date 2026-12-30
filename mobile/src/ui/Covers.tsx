// Screens outside a run (decisions 66, 76, 79–84, 87): the cold-open title over the live city, the
// briefing (loadout, the hunters, then the full-screen map with hold-to-deploy), the debrief and the unlock cards.
import { CAT } from '../../../src/survival/names';
import { ScoreLine } from './Rewards';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, type ScrollViewInstance, Text, TextInput, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { CITY, KINDS, kindOf, DistrictKey } from '../../../src/survival/city';
import { JOKER_DEFS, SPEED_JOKERS } from '../../../src/survival/jokers';
import { SKILLS as IMPLANTS, SPEED_IMPLANTS } from '../../../src/survival/rpg';
import { ALIAS_MAX, Appearance, ContactRec, HOODS, LEAKS, PERKS, PerkKey, RANKS, TRAITS, Trait, featBest, featText, lockedPerks, offerTitle, rewardInfo } from '../../../src/survival/meta';
import { HACKERS } from '../../../src/survival/cast';
import { HABITS, SKILLS, topHabit, type CorpSkill, type Reads } from '../../../src/survival/ranks';
import { CONTACT_PERK, DISTRICT_LORE, HACKER_LORE, contactHistory, contactLore } from '../../../src/survival/lore';
import { PORTRAIT_PX } from '../../../src/survival/portrait3d';
import type { CaseCard, Debrief } from '../../../src/survival/story';
import * as sfx from '../../../src/survival/audio';
import type { Game } from '../game/game';
import { useGame, useGameObj } from './useGame';
import { measure, nav, Press } from './focus';
import { Info, type HintBody } from './hint';
import { feel } from './feel';
import { A, C, displayFace, DOLL, DP, font, grad, keycap, leftEdge, mix, panel, r, RAW, sans, shadow, T, tint, TOUCH, type, u, ut, fsz, useViewport, uiScale, wellBox, word } from './theme';
import { AboutKey } from './About';
import { DollScene } from './DollScene';
import { Icon, IconG, IconText } from './Icon';
import { Badge, Brackets, Btn, CloseBtn, IconBtn, MicroGrid, Pips, SheetHead } from './kit';
import { SheetBackdrop } from './Overlays';
import { ModeBadge, ModePick } from './ModePick';
import { Slam } from './Slam';
import { debriefTone, dossierData, flipPlan, glowMs, type DebriefKind } from './debrief';
import { fxRing, artIn, drift, flipIn, lockOn, pickGlow, bin, binShort, blink, claim, dealIn, fadeIn, flicker, nemin, popChip, shake, slam, slideIn, sweep, tin } from './anim';
import Portrait from './Portrait';
import type { Look } from '../../../src/survival/render';
import { CityArt, DistrictLabel, YouPin, mapCentre, metroPath, planBox, spotAt } from './CityPlan';
import { MapMarks, MARK_CARD, baseMarks, type MapMark } from './MapMarks';
import { MAP_INK } from './mapInk';
import { dropFrame, type DropFrame } from './mapGeom';
import { MapHotspots, districtCard } from './MapHotspots';
import { GoalTrack, goalHint } from './GoalTrack';
import { STORY_RULES, hackFits, perkFits } from '../../../src/survival/custom';
import { clock, dayOf } from '../../../src/survival/sim';
import { t, localize, lower } from '../../../src/survival/i18n';

export const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

/** Title: see-through over the live city, night grade, scanlines, glitching logo, one tap to enter. */
export function Title({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const tm = useGame((x) => ({ runs: x.meta.runs, wins: x.meta.wins, crew: x.meta.crew, ng: x.meta.ng, slot: x.slot, nem: x.meta.nemesis ?? null, snd: sfx.soundOn, run: x.savedRun, giveUp: x.giveUpAsk, lost: x.runLost, pick: x.pickMode, custom: x.custom }));
  // The street behind frames your crew over the logo, or beside it where there is no room above (game.ts camera).
  const logo = useRef<unknown>(null), { width: vw, height: vh } = useViewport();
  const frame = () => { void measure(logo.current).then((r) => { if (r?.w) g.titleLogo = r; }); };
  useEffect(() => { frame(); return () => { g.titleLogo = null; }; }, [vw, vh, tm.nem]); // eslint-disable-line react-hooks/exhaustive-deps
  // ▶: a flash and a whoosh, then in (T1). A mouse click on the backdrop doesn't start a run (T4); a finger anywhere still does.
  const [go, setGo] = useState(false);
  const start = (enter = () => g.enter()) => { if (g.screen !== 'title' || go) return; setGo(true); sfx.whoosh(0.7); setTimeout(() => { if (g.screen === 'title') enter(); }, 170); };
  return (
    <Press noFocus accessible={false} sound="none" noScale style={[fill, grad(`radial-gradient(120% 75% at 50% 42%, ${A.void(0.0)}, ${A.void(0.8)} 80%), linear-gradient(180deg, ${A.void(0.5)}, ${A.void(0.0)} 36%, ${A.void(0.82)})`)]} onPress={() => { if (g.lastPointer !== 'mouse' && !tm.pick) start(); }}>
      {DOLL ? null : <Scanlines />}
      <Animated.View pointerEvents="none" style={[fill, grad(`linear-gradient(180deg, transparent 62%, ${A.amber(0.06)})`), flicker]} />
      <View style={{ flex: 1, width: '100%', maxWidth: u(400), alignSelf: 'center', justifyContent: 'flex-end', gap: u(10), paddingHorizontal: u(22), paddingBottom: u(30 + insets.bottom) }}>
        {/* The game's name, the same in every language (QA: "Überlebe die Stadt" read oddly in German). */}
        <View ref={logo as never} collapsable={false} onLayout={frame} accessible accessibilityRole="header" accessibilityLabel="Survive the City"><GlitchLogo lines={logoLines(vh)} size={logoSize(vw, vh)} color={T.ink} glow={tint(T.magenta, 0.4)} spacing={1} delay={0} /></View>
        {/* The long-term goal (decision 182): three copies out and the story breaks. Shown from the first run on, so the
            player knows where this ends; New Game+ only wears its crown once the twist has happened. */}
        <Animated.View style={[{ gap: u(6), marginTop: u(10) }, tin(500)]}>
          {/* What it is about, and beside it how it is played. Too narrow for both: the key takes the next line. */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: u(8) }}>
            <GoalTrack crew={tm.crew} ng={tm.ng} wins={tm.wins} />
            <GuideKey onPress={() => g.openGuide()} />
          </View>
          {tm.pick ? null : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(6) }}>
              <ModeBadge custom={tm.custom} />
              {tm.ng ? <View accessible accessibilityLabel={t('New Game+ {0}', tm.ng)}><Badge tone="amber" icon="crown"><Text style={type.num('sm', '800')}>{`+${tm.ng}`}</Text></Badge></View> : null}
              {tm.nem ? <Stat nem icon="skull" label={t('{0} is hunting you', tm.nem.name)} hint={STAT_HINT.nemesis(tm.nem)}><B>{tm.nem.name}</B> {t('is hunting you')}</Stat> : null}
            </View>
          )}
        </Animated.View>
        {/* The one thing to do: the same solid amber plate as every other screen's ▶ (layout pass). A new save picks its mode here. */}
        {tm.pick ? <Animated.View style={[{ marginTop: u(8) }, tin(700)]}><ModePick onStory={() => start(() => g.startAs(false))} onCustom={() => g.openCustom()} /></Animated.View> : <Animated.View style={[{ marginTop: u(8), ...(DOLL ? null : { boxShadow: `0 14px 40px ${A.amber(0.18)}` }) }, tin(700)]}>
          <Btn tier="primary" size="lg" autoFocus icon="play" label={tm.run === null ? t('Start run {0}', tm.runs + 1) : t('Continue: {0}', runClock(tm.run))} onPress={() => start()} sound="big" style={{ minHeight: u(60) }} />
          <View pointerEvents="none" style={[fill, { overflow: 'hidden', borderRadius: u(DOLL ? 18 : 0) }]}><Animated.View style={[fill, grad(`linear-gradient(100deg, transparent 30%, ${A.white(0.28)} 50%, transparent 70%)`), sweep]} /></View>
          {go ? <Animated.View pointerEvents="none" style={[fill, { backgroundColor: A.white(0.9) }, fadeIn(80)]} /> : null}
        </Animated.View>}
        {/* The run you left (menu audit, 1): ▶ goes back to it, and a new one needs this one given up first, which asks again. */}
        {tm.run === null ? tm.lost ? <Text style={[type.body('sm'), { textAlign: 'center' }]}>{t('Your last run is from an older version and can’t go on.')}</Text> : null
          : tm.giveUp ? (
            <Animated.View style={[{ flexDirection: 'row', gap: u(8), alignItems: 'center' }, fadeIn(160)]}>
              <View style={{ flex: 1 }}><Btn tier="danger" size="lg" settle icon="trash" sound="none" label={t('Give up for good')} onPress={() => g.giveUpRun()} /></View>
              <CloseBtn onPress={() => g.askGiveUp(false)} label={t('Keep this run')} size={44} />
            </Animated.View>
          ) : <Btn tier="ghost" onPress={() => g.askGiveUp(true)} style={{ alignSelf: 'center' }}>{t('Give up run')}</Btn>}
        <Animated.View style={[{ flexDirection: 'row', gap: u(4), justifyContent: 'center', marginTop: u(DOLL ? 6 : 2) }, tin(850)]}>
          <TBtn icon="slots" word={t('Saves')} label={t('Save slots, slot {0} in use', tm.slot + 1)} onPress={() => g.openSlots()} />
          {/* Custom Mode has no leaderboard: its settings stand there. */}
          {tm.custom && !tm.pick ? <TBtn icon="sliders" word={t('Customize')} label={t('Customize')} onPress={() => g.openCustom()} />
            : <TBtn icon="crown" word={t('Leaderboard')} label={t('Leaderboard')} onPress={() => g.openBoard()} />}
          <TBtn icon="gear" word={t('Settings')} label={t('Settings')} onPress={() => g.openSettings()} />
          <TBtn icon={tm.snd ? 'sound' : 'mute'} word={t('Sound')} label={tm.snd ? t('Sound on') : t('Sound off')} onPress={() => g.toggleSound()} />
        </Animated.View>
      </View>
      <AboutKey insets={insets} onPress={() => g.openAbout()} />
      {go ? <Animated.View pointerEvents="none" style={[fill, { backgroundColor: A.white(0.35) }, fadeIn(120)]} /> : null}
    </Press>
  );
}
const B = ({ children }: { children: React.ReactNode }) => <Text style={{ color: T.ink, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{children}</Text>;
/** A record on the title: its icon and its number (or pips), no word. */
const Stat = ({ children, nem, icon, label, hint }: { children: React.ReactNode; nem?: boolean; icon: string; label: string; hint?: HintBody }) => {
  const badge = (
    <Badge tone={nem ? 'coral' : 'neutral'} icon={icon}>
      {typeof children === 'object' && !nem ? children : <Text style={font('sm', '600', { color: nem ? T.dangerPale : T.ink2 })}>{children}</Text>}
    </Badge>
  );
  return hint ? <Info hint={hint} label={label}>{badge}</Info> : <View accessible accessibilityLabel={label}>{badge}</View>;
};
/** What each record on the title and the save slots means (mini cards). */
export const STAT_HINT = {
  leaks: (n: number, wins: number, ng = 0): HintBody => goalHint(ng, n, wins),
  maps: (n: number): HintBody => ({ title: t('Districts unlocked'), sub: t('{0} of {1}', n, KINDS.length), icon: 'map', tone: T.cyan, text: t('Kinds of district your runs can drop you into. Reach a new kind and it joins the pool for later runs.') }),
  runs: (n: number, wins: number): HintBody => ({ title: t('Runs'), sub: t('{0} played', n), icon: 'play', tone: T.amber, text: t('Each run is one escape attempt: find the shards, reach the backdoor before the hunters close in.'), rows: [['check', t('{0} escaped', wins)], ['skull', t('{0} caught or collapsed', Math.max(0, n - wins))]] }),
  nemesis: (nm: { name: string; rank: number; traits: Trait[]; caught: number }): HintBody => ({ title: nm.name, sub: t('Nemesis · {0}', RANKS[nm.rank]), icon: 'skull', tone: T.coral,
    text: t('The hunter who caught you, now on your case every run. Each catch teaches them a trick.{0}', nm.caught ? t(' Caught you {0}×.', nm.caught) : ''),
    rows: nm.traits.map((tr) => [TRAITS[tr].icon, `${TRAITS[tr].name}: ${TRAITS[tr].text}`] as [string, string]) }),
};
/** "day 2, 14:05": where a run was left, for the title's ▶ and the save cards. */
export const runClock = (tm: number) => t('day {0}, {1}', dayOf(tm), clock(tm).split(' · ')[1]);
/** The name in two lines, or in one where the screen is too low for two (a phone held sideways). */
export const logoLines = (height: number) => (height < 480 ? ['SURVIVE THE CITY'] : ['SURVIVE', 'THE CITY']);
/** The logo fills the title's column whatever the screen: how many times their size wide its letters run, in one line and in two. */
export const logoSize = (width: number, height: number) => Math.min(66, (Math.min(width, 400) - 44) / (logoLines(height).length === 1 ? 9 : 4.6));
/** Title's small buttons: a key with its word under it. `label` is what a screen reader hears. */
const TBtn = ({ onPress, icon, word: caption, label }: { onPress: () => void; icon: string; word: string; label: string }) => (
  <View style={{ width: u(76), alignItems: 'center', gap: u(5) }}>
  <Press accessibilityRole="button" accessibilityLabel={label} onPress={(e) => { e?.stopPropagation?.(); onPress(); }}
    style={(ps) => [{ alignItems: 'center', justifyContent: 'center', width: u(TOUCH + 4), minHeight: u(TOUCH), borderRadius: u(r.sm), backgroundColor: (ps as { hovered?: boolean }).hovered ? T.well : 'transparent', cursor: 'pointer' } as never, DOLL ? keycap({ hovered: (ps as { hovered?: boolean }).hovered, pressed: ps.pressed }) : null]}>
    <Icon e={icon} size="lg" color={DOLL ? T.ink : T.ink2} />
  </Press>
  <Text aria-hidden numberOfLines={1} style={font('micro', '700', { color: T.ink2 })}>{caption}</Text>
  </View>
);
/** Title: opens the how-to-play guide. The icon stands over the word, or before it on a line of its own. */
const GuideKey = ({ onPress }: { onPress: () => void }) => (
  <Press accessibilityRole="button" accessibilityLabel={t('How to play')} onPress={(e) => { e?.stopPropagation?.(); onPress(); }}
    style={(ps) => [{ flexGrow: 1, minWidth: u(98), minHeight: ut(TOUCH), flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'center', columnGap: u(8), rowGap: u(3), flexBasis: 0, paddingHorizontal: u(8), borderRadius: u(r.sm), borderWidth: 1, borderColor: T.lineHi, backgroundColor: (ps as { hovered?: boolean }).hovered ? T.wellHi : T.well, cursor: 'pointer' } as never, DOLL ? keycap({ hovered: (ps as { hovered?: boolean }).hovered, pressed: ps.pressed }) : null]}>
    <Icon e="library" size="lg" color={T.ink} />
    <Text aria-hidden numberOfLines={1} style={word('sm', '800')}>{t('How to play')}</Text>
  </Press>
);
function Scanlines() {
  return (
    <View pointerEvents="none" style={[fill, { opacity: 0.12 }, grad(`repeating-linear-gradient(0deg, ${A.black(1)} 0px, ${A.black(1)} 1px, transparent 1px, transparent 3px)`)]} />
  );
}
/** Never two lines, and never `numberOfLines`: that clips the glow to a box. */
const NOWRAP = Platform.OS === 'web' ? ({ whiteSpace: 'nowrap' } as object) : null;
/** The logo with an RGB split that glitches every few seconds (decision 87). */
function GlitchLogo({ lines, size, color, glow, spacing, delay }: { lines: string[]; size: number; color: string; glow: string; spacing: number; delay: number }) {
  const [gl, setGl] = useState<{ x: number; top: boolean } | null>(null), still = useReducedMotion();
  useEffect(() => {
    if (still) { setGl(null); return; }
    let alive = true; const timers: ReturnType<typeof setTimeout>[] = [];
    const loop = () => {
      if (!alive) return;
      timers.push(setTimeout(() => { setGl({ x: -5, top: true }); timers.push(setTimeout(() => setGl({ x: 4, top: false }), 90)); timers.push(setTimeout(() => setGl({ x: -2, top: true }), 170)); timers.push(setTimeout(() => setGl(null), 260)); loop(); }, 2200 + Math.random() * 1600));
    };
    loop();
    return () => { alive = false; timers.forEach(clearTimeout); };
  }, [still]);
  // iOS clips glyphs that rise above a line box shorter than the font (CSS and Android don't): give the
  // text room there and pull the box back in with negative margins, so the layout stays 0.92 × size.
  const pad = Platform.OS === 'ios' ? size * 0.1 : 0;
  const st = font(size, '700', { ...displayFace('700'), color, letterSpacing: u(spacing), textTransform: 'uppercase', ...NOWRAP, lineHeight: u(size * 0.92 + pad * 2), marginVertical: u(-pad), textShadowColor: glow, textShadowRadius: u(40), textShadowOffset: { width: 0, height: 6 } });
  // A Text for each line: the margins above close the gap between two lines on iOS as well.
  const text = (style: object) => lines.map((l) => <Text key={l} style={[st, style]}>{l}</Text>), tall = size * (0.92 * (lines.length - 1) + 1);
  return (
    <Animated.View style={tin(delay, 900)}>
      {/* Dollhouse: the letters are cut from thick board, a magenta edge on a plum one, so they stand off the city. */}
      {DOLL ? [[7, DP.ink], [4, T.magentaDeep], [2, T.magenta]].map(([dy, c]) => <View key={dy} aria-hidden style={{ position: 'absolute', left: 0, top: u(dy as number) }}>{text({ color: c as string })}</View>) : null}
      {text(DOLL ? { textShadowRadius: 0, textShadowOffset: { width: 0, height: 0 } } : {})}
      {gl ? (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', left: u(gl.x), top: 0, right: 0, height: u(gl.top ? tall * 0.45 : tall), overflow: 'hidden', opacity: 0.8 }}>{text({ color: T.magenta, textShadowRadius: 0 })}</View>
          <View pointerEvents="none" style={{ position: 'absolute', left: u(-gl.x), top: u(tall * 0.5), right: 0, height: u(tall * 0.5), overflow: 'hidden', opacity: 0.8 }}><View style={{ marginTop: u(-tall * 0.5) }}>{text({ color: T.cyan, textShadowRadius: 0 })}</View></View>
        </>
      ) : null}
    </Animated.View>
  );
}

// ---------- shared cards ----------
type NemRec = { name: string; app: Appearance; rank: number; traits: Trait[]; caught: number; reads?: Reads };
/** The nemesis without sentences (decision 141): skull and rank pips (a promotion pops the new pip), the name, trait icons
 *  (the new one solid, with its effect, the one thing no picture says), a struck-through predecessor, or a mint check when beaten. */
/** The nemesis's line, from their newest trait (decision 153 brings it back on the threat screen). */
const QUOTE: Record<Trait, string> = localize({ eagle: 'I never forget a face.', nightowl: 'Sleep tight. I won\'t.', bloodhound: 'Every ping is a breadcrumb.', sprinter: 'Run. It\'s more fun for me.', climber: 'Roofs end. Ladders end. So do you.' });
export function NemesisCard({ n, old, headline, promoted, fresh, big, beaten, anim }: { n: NemRec; old?: string; headline?: string; promoted?: boolean; fresh?: Trait; big?: boolean; beaten?: boolean; anim?: object }) {
  return (
    <Animated.View accessibilityLabel={t('Nemesis {0}, {1}{2}', n.name, RANKS[n.rank], beaten ? t(', off the case') : '')} style={[{ flexDirection: 'row', gap: u(12), padding: u(12), borderRadius: u(r.md), borderWidth: 1, borderColor: beaten ? `${T.mint}66` : `${T.coral}55`, ...leftEdge(beaten ? T.mint : T.coral, 3), overflow: 'hidden', boxShadow: `0 10px 30px ${A.black(0.45)}` }, grad(`linear-gradient(135deg, ${A.danger(0.14)}, ${A.sheet(0.96)} 55%)`), DOLL ? { backgroundColor: DP.plum, borderWidth: 2, borderRadius: u(r.md), boxShadow: shadow.lift } : null, beaten ? { filter: DOLL ? 'saturate(0.35)' : 'grayscale(0.85)' } : null, anim]}>
      <View pointerEvents="none" style={{ position: 'absolute', right: u(-14), bottom: u(-18), opacity: 0.07 }}><Icon e="skull" size={110} color={T.coral} weight={1.2} /></View>
      <Portrait look="hunter" app={n.app} nemesis w={big ? 96 : 76} h={big ? 118 : 92} radius={14} ring={`0 0 0 1.5px ${T.coral}88`} />
      <View style={{ flex: 1, gap: u(6), minWidth: 0, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: u(7), rowGap: u(3) }}>
          <Icon e="skull" size="sm" color={T.coral} />
          <Pips n={n.rank + 1} of={RANKS.length} color={T.coral} size={8} pop={promoted} />
          <Text style={type.tele('xs', RED)} numberOfLines={1}>{t('Nemesis · {0}', RANKS[n.rank])}</Text>
        </View>
        <Text style={type.display(big ? 'd1' : 'xxl')}>{n.name}</Text>
        {old ? <Text style={font('md', '700', { color: T.muted, textDecorationLine: 'line-through' })}>{old}</Text> : null}
        {/* what just happened with them: no picture says why they hunt you, or that they are gone (decision 147) */}
        {headline ? <Text style={type.body('md')}>{headline}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(4) }}>
          {/* each trick is a badge; its name and what it does are on its card (the newest one pops in solid) */}
          {n.traits.map((tm) => (
            <Animated.View key={tm} style={tm === fresh ? popChip : null}>
              <Info pad hint={traitHint(tm, tm === fresh && !beaten)} label={TRAITS[tm].name} style={{ borderRadius: r.pill }}>
                <Badge tone="coral" solid={tm === fresh} icon={TRAITS[tm].icon} />
              </Info>
            </Animated.View>
          ))}
          {/* what they remember of how you run (owner QA, Dec 2026) */}
          {(() => { const k = topHabit(n.reads); return k ? (
            <Info pad hint={{ title: HABITS[k].name, sub: t('They know how you run'), icon: HABITS[k].icon, tone: T.coral, text: t('{0} On a ping they\'ll say so on the radio: {1} An elite orders it, a boss from anywhere in the city.', HABITS[k].read, lower(HABITS[k].plan)) }} label={t('Knows you: {0}', HABITS[k].name)} style={{ borderRadius: r.pill }}>
              <Badge tone="coral" icon={HABITS[k].icon}>{HABITS[k].name}</Badge>
            </Info>
          ) : null; })()}
        </View>
      </View>
      {beaten ? <View style={{ position: 'absolute', top: u(14), right: u(-30), transform: [{ rotate: '24deg' }], backgroundColor: T.mint, paddingVertical: u(4), paddingHorizontal: u(40) }}><Icon e="check" size="sm" color={T.mintInk} weight={3} /></View> : null}
    </Animated.View>
  );
}
/** The nemesis as a case-file dossier (#61): a folder tab with the file number and how often they got you, then the card.
 *  Each trick's name and effect is on its badge's card. */
export function NemesisDossier(props: React.ComponentProps<typeof NemesisCard>) {
  const d = dossierData(props.n);
  return (
    <Animated.View accessible={false} style={props.anim}>
      <View accessible accessibilityLabel={t('Nemesis dossier, {0}, caught you {1} {2}', d.file, d.caught, d.caught === 1 ? 'time' : 'times')} style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), alignSelf: 'flex-start', paddingVertical: u(4), paddingHorizontal: u(10), borderTopLeftRadius: u(r.sm), borderTopRightRadius: u(r.sm), borderWidth: 1, borderBottomWidth: 0, borderColor: `${T.danger}55`, backgroundColor: T.dangerWell }}>
        <Icon e="folder" size="sm" color={T.danger} />
        <Text style={type.tele('xs', RED)}>{t('DOSSIER · {0}', d.file)}</Text>
        {d.caught ? <><Icon e="alert" size="xs" color={T.danger} /><Text style={type.num('sm', '800')}>{`×${d.caught}`}</Text></> : null}
      </View>
      <NemesisCard {...props} anim={undefined} />
    </Animated.View>
  );
}
/** A nemesis trick's card: its name, what it does, and whether they just learned it. */
const traitHint = (tm: Trait, fresh: boolean): HintBody => ({ title: TRAITS[tm].name, sub: fresh ? t('Just learned') : t('Nemesis trick'), icon: TRAITS[tm].icon, tone: T.coral, text: TRAITS[tm].text });
function ContactTile({ c }: { c: { name: string; role: string; app: Appearance; key: string } }) {
  const k = kindOf(c.key as DistrictKey);
  return (
    <View style={[{ width: u(80), alignItems: 'center', gap: u(3), paddingTop: u(7), paddingBottom: u(8), paddingHorizontal: u(4), borderRadius: u(r.md), borderWidth: 1, borderColor: `${T.mint}40`, backgroundColor: `${T.mint}0d` }, DOLL ? { backgroundColor: DP.plum, borderWidth: 2, borderColor: DP.ink, boxShadow: shadow.card } : null]}>
      <Portrait look={c.role as never} app={c.app} w={56} h={66} />
      <Text style={type.label('md')} numberOfLines={1}>{c.name}</Text>
      <View accessible accessibilityLabel={k.name} style={{ flexDirection: 'row', alignItems: 'center', gap: u(3) }}><Icon e={k.icon} size="xs" color={T.mint} /><Text style={font('xs', '500', { color: T.muted, textAlign: 'center', lineHeight: u(12) })} numberOfLines={1}>{k.name}</Text></View>
    </View>
  );
}
const ROLE_ICON: Record<string, string> = { worker: 'worker', cleaner: 'cleaner', visitor: 'tourist', local: 'local' };
/** A contact's lore card (hover, tap or the controller ring): who they are, what they do for you in a run, and what they
 *  already did, from the save. `when`: 'new' (turned loyal this run), else in play. */
export const contactHint = (c: ContactRec, when?: 'new'): HintBody => {
  const k = kindOf(c.key), l = contactLore(c);
  const sub = when === 'new' ? t('Future ally · {0}', k.name) : t('Contact · {0}', k.name);
  return { title: c.name, sub, icon: ROLE_ICON[c.role] ?? 'smile', tone: T.mint, text: `${l.hook}. ${l.lore}`, rows: [['shield', t(CONTACT_PERK)], [k.icon, t('Lives in {0}. {1}', k.name, l.use)], ['love', contactHistory(c)]] };
};
/** From this width (design points) a cover with a hero stands in two columns of 400 with a gap of 20. */
const TWO_COL = 820;
/** A scrolling cover with a sticky call-to-action at the thumb. */
/** The quiet column's soft sides, in design points: they lie outside the column, so a phone never sees them. */
const SHADE_EDGE = 120;
function ColumnShade({ w }: { w: number }) {
  const ink = tint(DP.ink, 0.74), side = (to: 'left' | 'right') => <View style={[{ width: u(SHADE_EDGE) }, grad(`linear-gradient(to ${to}, ${ink}, ${tint(DP.ink, 0)})`)]} />;
  return (
    <View pointerEvents="none" style={[fill, { flexDirection: 'row', justifyContent: 'center', overflow: 'hidden' }]}>
      {side('left')}<View style={{ width: '100%', maxWidth: u(w), flexShrink: 0, backgroundColor: ink }} />{side('right')}
    </View>
  );
}
/** A cover card centred on screen with its button right under it, like the browser build's `.cover .card`;
 *  when the card is taller than the screen the button sticks to the bottom (its `.cta.sticky`). */
export function CoverScroll({ children, footer, insets, kind, backdrop, head, hero, col = 400 }: { /** Width of the column, in design points. */ col?: number; /** Leads the page; on a wide window it takes a column of its own, with the button under it. */ hero?: React.ReactNode; children: React.ReactNode; footer: React.ReactNode; insets: { top: number; bottom: number; left?: number; right?: number }; kind: string; backdrop?: React.ReactNode; head?: React.ReactNode }) {
  // Measured heights, kept in design points like the paddings they're compared with.
  const [box, setBox] = useState(0);
  const [body, setBody] = useState(0);
  // The card alone plus the button row and paddings; measured without the button so it can't flip-flop.
  const headH = head ? HEAD_H + 14 : 0;
  const two = useViewport().width >= TWO_COL && !!hero;
  const sticky = !two && box > 0 && body + 12 + 64 + 36 + headH + insets.top + insets.bottom > box;
  const foot = <View style={{ width: '100%', maxWidth: u(400), alignSelf: 'center' }}>{footer}</View>;
  const den = kind === 'brief', still = kind === 'twist';
  return (
    <View style={[fill, grad(`radial-gradient(120% 70% at 50% 0%, ${RAW.x1a2230} 0%, ${T.bg} 62%)`)]} onLayout={(e) => setBox(e.nativeEvent.layout.height / uiScale())}>
      {DOLL && !still ? <DollScene kind={den ? 'room' : 'street'} dim={0.42} /> : <MicroGrid opacity={0.4} />}
      {/* Dollhouse results are long stacks: a quiet plum column behind them, the street stays lively at the sides. */}
      {DOLL && (kind === 'result' || kind === 'spoils' || kind === 'finale') ? <ColumnShade w={two ? TWO_COL + 36 : 436} /> : null}
      {backdrop}
      <ScrollView key={kind} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingTop: u(18 + headH + insets.top), paddingLeft: u(Math.max(18, two ? insets.left ?? 0 : 0)), paddingRight: u(Math.max(18, two ? insets.right ?? 0 : 0)), paddingBottom: u((sticky ? 90 : 18) + insets.bottom), alignItems: 'center' }}
>
        {two ? (
          <View style={{ width: '100%', maxWidth: u(TWO_COL), flexDirection: 'row', gap: u(20) }}>
            <View style={{ flex: 1, gap: u(12) }}>{hero}{foot}</View>
            <View style={{ flex: 1, gap: u(12) }}>{children}</View>
          </View>
        ) : (
          <View style={{ width: '100%', maxWidth: u(col), gap: u(12) }}>
            <View style={{ gap: u(12) }} onLayout={(e) => setBody(e.nativeEvent.layout.height / uiScale())}>{hero}{children}</View>
            {sticky ? null : foot}
          </View>
        )}
      </ScrollView>
      {head}
      {sticky ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: u(18), paddingBottom: u(12 + insets.bottom), paddingTop: u(DOLL ? 34 : 10), alignItems: 'center', ...(DOLL ? grad(`linear-gradient(180deg, transparent, ${T.bg} 55%)`) : null) }}>{foot}</View>
      ) : null}
    </View>
  );
}

// ---------- briefing (decisions 84, 87, 108) ----------
export const HEAD_H = 44;
/** The top bar of every screen before a run (slots, loadout, hunters, map), in the same place on all of them however wide their column is:
 *  back at the left edge, the step pips dead centre, the clock at the right edge. `beside`: a title next to back, on low screens. */
export function TopBar({ insets, step, of = 0, back, pad = true, beside, right }: { insets: { top: number }; step?: number; of?: number; back: { label: string; onPress: () => void }; /** Ⓑ goes back too. */ pad?: boolean; beside?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', left: u(18), right: u(18), top: u(14 + insets.top), flexDirection: 'row', alignItems: 'center', minHeight: u(HEAD_H) }, bin(0)]}>
      <View pointerEvents="box-none" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: u(12) }}><IconBtn icon="chevL" label={back.label} onPress={back.onPress} size={TOUCH} pad={pad ? 'b' : null} />{beside}</View>
      {of ? <View style={DOLL ? { paddingVertical: u(6), paddingHorizontal: u(12), borderRadius: u(r.pill), backgroundColor: DP.plum, borderWidth: 2, borderColor: DP.ink } : null}><Pips n={step ?? 0} of={of} size={DOLL ? 9 : 8} gap={7} color={DOLL ? T.amber : T.cyan} /></View> : null}
      <View pointerEvents="box-none" style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end' }}>{right}</View>
    </Animated.View>
  );
}
/** The city plan with where you start, the nemesis, contacts and a new district, over its whole canvas (`dropFrame`). */
function DropPlan({ f, h }: { f: DropFrame; h: number }) {
  const b = useGame((x) => ({ start: x.setup.start, nem: x.setup.nemesis ? x.setup.nemesisAt : -1, fresh: x.meta.fresh ?? null, contacts: x.setup.contacts, nemName: x.setup.nemesis?.name ?? '', keys: CITY.map((c) => c.key), where: x.lineup?.cast.map((h) => h.where) ?? [],
    // The exact street you drop onto (QA, Dec 2026): the run is already built, so the runner stands there now.
    drop: x.s && x.s.d === x.setup.start ? { x: x.s.runner.pos.x, y: x.s.runner.pos.y } : null, time: x.s ? clock(x.s.t).split(' · ')[1] : undefined }));
  // The same city plan as the in-game map (decision 94), so the briefing shows the streets you'll walk.
  const { W, H, k, pad } = f, P = (id: number) => mapCentre(id, W, H);
  const metro = metroPath(W, H);
  const friendsIn = (key: string) => b.contacts.filter((c) => c.key === key);
  const card = (id: number) => districtCard(id, { here: id === b.start, nemesis: id === b.nem, friends: friendsIn(CITY[id].key).length > 0, fresh: b.fresh === CITY[id].key, hunters: b.where.filter((w) => w === CITY[id].name).length || undefined });
  // Where the start pin goes: the drop spot, else the start district's centre.
  const drop = b.drop ? spotAt(b.start, b.drop, W, H) : P(b.start);
  const marks: MapMark[] = [{ key: 'start', x: drop.x, y: drop.y - 16, w: 34, h: 46, label: t('Start point: {0}', CITY[b.start].name), card: MARK_CARD.start(CITY[b.start].name, b.time), pad: true }];
  for (const c of CITY) {
    const p = P(c.id), sz = planBox(c.id, W, H);
    if (c.id === b.nem) marks.push({ key: 'nem', x: p.x - sz.w / 2 + 2, y: p.y - sz.h / 2 + 2, r: 12, label: t('{0}, your nemesis, patrols {1}', b.nemName, c.name), card: MARK_CARD.nemesis(c.name, b.nemName), pad: true });
    const fr = friendsIn(c.key);
    if (fr.length) marks.push({ key: `fr${c.id}`, x: p.x + sz.w / 2 - 2, y: p.y - sz.h / 2 + 2, r: 11, label: t('{0} lives in {1}', fr.map((x) => x.name).join(', '), c.name), card: fr.length === 1 ? contactHint(fr[0]) : MARK_CARD.friends(c.name), pad: true });
    if (b.fresh === c.key) marks.push({ key: 'new', x: p.x, y: p.y - sz.h / 2 - 5, w: 36, h: 16, label: t('New district: {0}', c.name), card: MARK_CARD.fresh(c.name), pad: true });
  }
  marks.push(...baseMarks(W, H, card, true));
  return (
    <View style={{ width: f.canvas, height: h }}>
      <Svg viewBox={`${-pad.l / k} ${-pad.t / k} ${f.canvas / k} ${h / k}`} width={f.canvas} height={h}>
        <CityArt W={W} H={H} here={b.start} metro={metro} l={pad.l / k} t={pad.t / k} r={pad.r / k} b={pad.b / k} />
        {CITY.map((c) => {
          const p = P(c.id), sz = planBox(c.id, W, H), start = c.id === b.start, nem = c.id === b.nem, fresh = b.fresh === c.key, friends = friendsIn(c.key), half = sz.w / 2;
          return (
            <G key={c.id} transform={`translate(${p.x},${p.y})`}>
              <DistrictLabel id={c.id} W={W} H={H} tone={start ? T.amber : undefined} ink={start ? T.amber : undefined} />
              {fresh ? <G transform={`translate(0,${-sz.h / 2 - 4})`}><Rect x={-18} y={-9} width={36} height={16} rx={8} fill={T.cyan} /><SvgText fontFamily={sans} y={3} textAnchor="middle" fontSize={9.5} fontWeight="900" fill={T.void}>{t('NEW')}</SvgText></G> : null}
              {/* Who it is, on a cream sign like the district's own (menu audit, 9). */}
              {nem ? <NameSign name={b.nemName} x={-half + 6} y={-sz.h / 2 + 2} max={half} /> : null}
              {friends.length ? <NameSign name={friends.length > 1 ? `${friends[0].name} +${friends.length - 1}` : friends[0].name} x={half - 6} y={-sz.h / 2 + 2} max={half} left /> : null}
              {nem ? <G transform={`translate(${-sz.w / 2 + 2},${-sz.h / 2 + 2})`}><Circle r={12} fill={T.coralDeep} stroke={T.coral} strokeWidth={1.5} /><IconG e="skull" x={0} y={0} size={15} color={RAW.white} /></G> : null}
              {friends.length ? <G transform={`translate(${sz.w / 2 - 2},${-sz.h / 2 + 2})`}><Circle r={11} fill={RAW.x0f3a28} stroke={T.mint} strokeWidth={1} /><IconG e="star" x={0} y={0} size={13} color={T.mint} /></G> : null}
            </G>
          );
        })}
        {/* Where the run starts: the same pin as "you" on the in-run map, its tip on the drop spot. */}
        <YouPin x={drop.x} y={drop.y} s={1.3} />
      </Svg>
      {/* Hover a district (or long-press it): its lore and what waits there tonight. Hover any icon: what it is. */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: pad.l, top: pad.t, right: pad.r, bottom: pad.b }}>
        <MapHotspots W={W} H={H} card={card} />
        <MapMarks W={W} H={H} marks={marks} />
      </View>
    </View>
  );
}
/** A name at a map mark: it starts under the mark's disc and runs right, or `left`. `max`: the room it has. */
function NameSign({ name, x, y, max, left }: { name: string; x: number; y: number; max: number; left?: boolean }) {
  const w = Math.min(max, name.length * 5.6 + 18), at = left ? x - w : x;
  return (
    <G transform={`translate(${at},${y})`}>
      <Rect x={0} y={-6.5} width={w} height={15} rx={5} fill={MAP_INK.signInk} /><Rect x={0} y={-8} width={w} height={15} rx={5} fill={DP.cream} stroke={MAP_INK.signInk} strokeWidth={1.2} />
      <SvgText fontFamily={sans} x={left ? (w - 8) / 2 : (w + 8) / 2} y={3} textAnchor="middle" fontSize={Math.min(9.5, (w - 14) / (name.length * 0.56))} fontWeight="800" fill={MAP_INK.signInk}>{name}</SvgText>
    </G>
  );
}
/** A new alias deciphers itself: random glyphs settle into the name, left to right (~300 ms). */
function Scramble({ text }: { text: string }) {
  const [shown, setShown] = useState(text);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; setShown(text); return; }
    const G = '#%&@$*+=?!<>/\\01';
    let k = 0;
    const id = setInterval(() => {
      k++;
      const done = Math.floor((k / 8) * text.length);
      setShown(text.split('').map((c, i) => (i < done || c === ' ' ? c : G[(i * 7 + k * 3) % G.length])).join(''));
      if (done >= text.length) clearInterval(id);
    }, 38);
    return () => clearInterval(id);
  }, [text]);
  return <>{shown}</>;
}
/** The on-screen keys for typing a handle with a controller (no keyboard to hand): letters, digits and the marks the board allows. */
const PAD_KEYS = ['ABCDEFGHIJ', 'KLMNOPQRST', 'UVWXYZ_.-', '0123456789'];
/** Editing your handle: a text field (keyboard and touch), Generate alias, Done; with a controller, keys to type with. */
function AliasEdit({ draft, hood, pad }: { draft: string; hood: string; pad: boolean }) {
  const g = useGameObj();
  const left = ALIAS_MAX - draft.length;
  // With a controller the ring starts on the first key; leaving puts it back on the screen's main button.
  useEffect(() => { if (pad) nav.refocus(); return () => nav.refocus(); }, [pad]);
  const key = (c: string, label = c, w = 30) => (
    <Press key={label} accessibilityRole="button" accessibilityLabel={label} onPress={() => g.typeAlias(draft + c)} disabled={!left} autoFocus={c === 'A'} sound="tap" hitSlop={2}
      style={(ps) => [{ minWidth: u(w), height: u(34), paddingHorizontal: u(6), borderRadius: u(r.sm), borderWidth: 1, borderColor: T.lineHi, backgroundColor: (ps as { hovered?: boolean }).hovered ? T.wellHi : T.well, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' } as never, DOLL ? keycap({ hovered: (ps as { hovered?: boolean }).hovered, pressed: ps.pressed }) : null]}>
      <Text style={word('md', '800', { color: T.ink })}>{label}</Text>
    </Press>
  );
  return (
    <Animated.View style={[{ gap: u(10) }, fadeIn(0)]}>
      <TextInput value={draft} onChangeText={(tm) => g.typeAlias(tm)} onSubmitEditing={() => g.doneAlias()} maxLength={ALIAS_MAX} autoFocus={!pad} selectTextOnFocus
        autoCapitalize="words" autoCorrect={false} autoComplete="off" spellCheck={false} returnKeyType="done" blurOnSubmit accessibilityLabel={t('Alias')} placeholder={t('Your alias')} placeholderTextColor={T.muted}
        onKeyPress={(e) => { if (e.nativeEvent.key === 'Escape') g.cancelAlias(); }}
        style={[type.display('d1'), { color: T.ink, paddingVertical: u(6), paddingHorizontal: u(10), borderRadius: u(r.sm), borderWidth: 2, borderColor: hood, backgroundColor: T.well, boxShadow: `0 0 18px ${hood}44`, outlineStyle: 'none' } as never]} />
      <Text style={type.meta('sm')}>{t('{0}/{1} · letters, digits, space, _ . - · shown on the leaderboard', draft.length, ALIAS_MAX)}</Text>
      {pad ? (
        <View style={{ gap: u(6) }}>
          {PAD_KEYS.map((row) => <View key={row} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(6) }}>{row.split('').map((c) => key(c))}</View>)}
          <View style={{ flexDirection: 'row', gap: u(6) }}>
            {key(' ', t('Space'), 96)}
            <Press accessibilityRole="button" accessibilityLabel={t('Delete')} onPress={() => g.typeAlias(draft.slice(0, -1))} sound="back"
              style={(ps) => [{ minWidth: u(66), height: u(34), borderRadius: u(r.sm), borderWidth: 1, borderColor: T.lineHi, backgroundColor: (ps as { hovered?: boolean }).hovered ? T.wellHi : T.well, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' } as never, DOLL ? keycap({ hovered: (ps as { hovered?: boolean }).hovered, pressed: ps.pressed }) : null]}>
              <Icon e="erase" size="lg" color={T.ink} />
            </Press>
          </View>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), flexWrap: 'wrap' }}>
        <Btn tier="ghost" size="sm" icon="mask" accessibilityLabel={t('Generate alias')} onPress={() => g.generateAlias()} hitSlop={6}>{t('Generate alias')}</Btn>
        <Btn tier="secondary" size="sm" icon="check" accessibilityLabel={t('Done')} onPress={() => g.doneAlias()} hitSlop={6}>{t('Done')}</Btn>
      </View>
    </Animated.View>
  );
}
/** A mod's tile: low enough that nine of them and the hackers fit a phone. */
const TILE_H = 60;
/** Three to a row, flush with both edges (9 perks: the rows are always full). */
const THIRD = { flexBasis: '30%', flexGrow: 1 } as const, FIFTH = { flexBasis: '18%', flexGrow: 1 } as const;
/** Small print in danger's colour: a paler tint on plum, where the full red is hard to read. */
const RED = DOLL ? T.dangerSoft : T.coral;
/** Briefing 1 of 3, only once you have perks or contacts: who you are and what you carry. Icons first, one line of text for the perk in focus. */
export function Brief({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const b = useGame((x) => {
    const m = x.meta, c = x.rules;
    return {
      plain: x.plain, custom: x.custom, mods: c.mods, run: x.setup.run, runs: m.runs, wins: m.wins,
      perks: (Object.keys(PERKS) as PerkKey[]).filter((k) => m.perks.includes(k) && perkFits(c, k)).map((k) => ({ k, on: m.loadout.includes(k) })),
      equipped: m.loadout.filter((p) => m.perks.includes(p) && perkFits(c, p)).length, slots: m.slots, locked: lockedPerks(m),
      alias: m.you.alias, draft: x.aliasDraft, pad: !!x.padName, hoodI: HOODS[m.you.hood] ? m.you.hood : 0, hood: (HOODS[m.you.hood] ?? HOODS[0]).c,
    };
  });
  const [focus, setFocus] = useState<PerkKey | null>(null);
  // Hovering a perk previews its line without changing the pick; the line falls back to the one picked last.
  const [peek, setPeek] = useState<PerkKey | null>(null);
  /** A press on one mod too many: the line under the mods says why nothing changed. */
  const [full, setFull] = useState(false);
  const [lit, setLit] = useState<number | null>(null);
  // Dollhouse on a wide screen: a wider column, so every hacker and mod shows without scrolling.
  const { width: vw } = useViewport(), roomy = DOLL && vw >= 1200, col = roomy ? 636 : 400, cell = roomy ? FIFTH : THIRD;
  // Five faces to a phone's row, nine on a wide screen.
  const face = roomy ? 64 : Math.min(60, Math.floor((Math.min(vw - 36, col) - 24) / 5));
  const shown = peek ?? focus ?? b.perks.find((p) => p.on)?.k ?? b.perks[0]?.k ?? null;
  const next = (
    <Btn tier="primary" size="lg" autoFocus label={b.plain ? t('Start run {0}', b.run) : t('See the hunters')} onPress={() => g.deploy()} />
  );
  return (
    <>
    <CoverScroll kind="brief" col={col} insets={insets} footer={next} head={<TopBar insets={insets} step={1} of={b.plain ? 0 : 3} back={{ label: t('Title'), onPress: () => g.toTitle() }} pad={b.draft === null} />} backdrop={<FigureArt look="hacker" hood={b.hood} tone={b.hood} strong col={col} />}>
      <Animated.Text style={[type.tele('sm', T.muted), { letterSpacing: u(2.2), marginBottom: u(-6) }, bin(0)]}>{t('YOU RUN AS')}</Animated.Text>
      {b.draft === null ? (
        <Animated.View style={[{ flexDirection: 'row', alignItems: 'center' }, bin(0)]}>
          {/* Press your handle to type your own (it goes on the shared leaderboard). */}
          <Press accessibilityRole="button" accessibilityLabel={t('Alias {0}. Edit alias', b.alias)} onPress={() => g.editAlias()} hitSlop={6}
            tip={{ title: t('Edit alias'), sub: b.custom ? undefined : t('Your name on the leaderboard'), icon: 'pen', tone: b.hood, text: t('Type your own handle, or generate one.') }}
            style={(ps) => [{ flexDirection: 'row', alignItems: 'center', gap: u(10), flexShrink: 1, minHeight: u(TOUCH), paddingRight: u(8), borderRadius: u(r.sm), cursor: 'text' } as never, (ps as { hovered?: boolean }).hovered ? { backgroundColor: T.well } : null]}>
            <Animated.Text style={[type.display('d2'), { flexShrink: 1 }, fadeIn(220)]} numberOfLines={1} adjustsFontSizeToFit><Scramble text={b.alias} /></Animated.Text>
            <Icon e="pen" size="lg" color={T.muted} />
          </Press>
        </Animated.View>
      ) : <AliasEdit draft={b.draft} hood={b.hood} pad={b.pad} />}
      <Animated.View style={bin(60)}>
        {/* The nine hackers, all in view (menu audit, 7): two rows on a phone, one on a wide screen, each in their signature colour. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(6) }} accessibilityRole="radiogroup">
          {HOODS.map((h, i) => {
            const on = i === b.hoodI;
            return (
              <Press key={h.name} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={h.name} onPress={() => g.setHood(i)} noScale sound="confirm"
                onFocusPad={() => setLit(i)} onHoverIn={() => setLit(i)} onHoverOut={() => setLit((x) => (x === i ? null : x))}
                tip={{ title: h.name, sub: HACKER_LORE[HACKERS[i].key].hook, icon: 'hacker', tone: h.c, text: HACKER_LORE[HACKERS[i].key].lore }}
                style={(ps) => { const hov = lit === i || !!(ps as { hovered?: boolean }).hovered; return [{ width: u(face), alignItems: 'center', paddingBottom: u(5), borderRadius: u(r.sm), borderWidth: on ? 2 : 1, borderColor: on ? h.c : hov ? `${h.c}aa` : T.line, backgroundColor: on ? `${h.c}1c` : hov ? `${h.c}12` : T.well, overflow: 'hidden', cursor: 'pointer' } as never,
                  DOLL ? keycap({ hovered: hov, pressed: ps.pressed, on }, h.c) : on || hov ? { boxShadow: `0 0 ${on ? 18 : 12}px ${h.c}${on ? '66' : '44'}` } : null, { transform: [{ scale: ps.pressed ? 0.96 : 1 }, { translateY: u(hov && !ps.pressed ? -2 : 0) }], opacity: on || hov || DOLL ? 1 : 0.82 }]; }}>
                <View style={Platform.OS === 'web' ? { transitionProperty: 'filter', transitionDuration: '220ms', filter: lit === i || on ? 'brightness(1.18) saturate(1.15)' : 'brightness(0.92)' } as never : null}>
                  <Portrait look="hacker" hood={h.c} w={face - 4} h={face + 2} radius={6} />
                </View>
                <Text style={word('xs', '800', { color: on || lit === i ? T.ink : T.ink2, marginTop: u(3) })} numberOfLines={1}>{h.name}</Text>
              </Press>
            );
          })}
        </View>
        {/* Who you picked, in a few words: a temper, never a power (every hacker plays the same). */}
        <Text style={[type.body('md'), { marginTop: u(8) }]}>{HACKER_LORE[HACKERS[b.hoodI].key].hook}</Text>
      </Animated.View>
      {b.mods && (b.perks.length || b.locked.length) ? (
        <Animated.View style={bin(120)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10), marginTop: u(6), marginBottom: u(10) }}>
            <Icon e={CAT.perk.glyph} size="sm" color={DOLL ? T.amber : T.cyan} /><Text style={DOLL ? word('base', '700', { color: DP.cream }) : type.tele('xs', T.cyan)}>{DOLL ? CAT.perk.Many : CAT.perk.Many.toUpperCase()}</Text>
            {b.perks.length ? <Pips n={b.equipped} of={b.slots} size={9} gap={5} color={DOLL ? T.amber : T.cyan} /> : null}
            <View style={{ flex: 1, height: u(1), backgroundColor: T.lineHi }} />
            {b.perks.length ? <Text style={type.meta('sm')}>{t('{0}/{1} equipped', b.equipped, b.slots)}</Text> : null}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(8) }}>
            {b.perks.map(({ k, on }, i) => (
              <Animated.View key={k} style={[cell, DOLL && !roomy ? { maxWidth: '32%' } : null, dealIn(180 + i * 50)]}>
                <Press accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={PERKS[k].name} onPress={() => { setFocus(k); const ok = g.togglePerk(k); setFull(!ok); if (!ok) feel.locked(); }} onFocusPad={() => { setFocus(k); setFull(false); }} sound={on ? 'back' : b.equipped >= b.slots ? 'none' : 'confirm'}
                  onHoverIn={() => setPeek(k)} onHoverOut={() => setPeek((x) => (x === k ? null : x))}
                  style={(ps) => [{ cursor: 'pointer' } as never, { flexGrow: 1, alignItems: 'center', justifyContent: 'center', minHeight: u(TILE_H), paddingVertical: u(5), paddingHorizontal: u(4), borderRadius: u(r.sm), borderWidth: 1 },
                    on ? { backgroundColor: `${T.cyan}12`, borderColor: `${T.cyan}aa`, boxShadow: `inset 0 1px 0 ${A.white(0.06)}, 0 6px 18px ${A.black(0.35)}` } : { backgroundColor: (ps as { hovered?: boolean }).hovered ? T.wellHi : T.well, borderColor: T.line },
                    DOLL ? { ...keycap({ hovered: (ps as { hovered?: boolean }).hovered, pressed: ps.pressed, on }, T.amber) } : null,
                    { transform: [{ translateY: u(ps.pressed ? 1.5 : (ps as { hovered?: boolean }).hovered ? -1 : 0) }] }]}>
                  <Icon e={PERKS[k].icon} size="xl" color={DOLL ? (on ? T.amber : T.ink2) : on ? T.cyan : T.muted} />
                  <Text style={word('sm', '700', { textAlign: 'center', color: on ? T.ink : T.ink2, marginTop: u(3) })} numberOfLines={2}>{PERKS[k].name}</Text>
                  {on ? <View style={{ position: 'absolute', top: u(6), right: u(6), width: u(18), height: u(18), borderRadius: u(9), backgroundColor: DOLL ? T.amber : T.cyan, alignItems: 'center', justifyContent: 'center' }}><Icon e="check" size="xs" color={T.void} weight={3} /></View> : null}
                </Press>
              </Animated.View>
            ))}
            {/* What you haven't earned yet: one tile, and a press lists each one with how it is earned (menu audit, 7).
                With no mod yet it takes the row, and names the easiest one. */}
            {b.locked.length ? (
              <Animated.View style={[b.perks.length ? cell : { flexBasis: '100%' }, DOLL && !roomy && b.perks.length ? { maxWidth: '32%' } : null, dealIn(180 + b.perks.length * 50)]}>
                <Press accessibilityRole="button" accessibilityLabel={t('{0} {1} to earn. See how', b.locked.length, CAT.perk.many)} onPress={() => g.showLocks(true)} sound="none"
                  style={(ps) => [{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', minHeight: u(TILE_H), paddingHorizontal: u(4), borderRadius: u(r.sm), borderWidth: 1, borderColor: T.line, cursor: 'pointer' } as never, DOLL ? keycap({ locked: true, hovered: (ps as { hovered?: boolean }).hovered, pressed: ps.pressed }) : null, { transform: [{ translateY: u(ps.pressed ? 1.5 : 0) }] }]}>
                  {b.perks.length ? (
                    <>
                      <Icon e="lock" size="xl" color={T.ink2} />
                      <Text style={word('sm', '700', { color: T.ink2, marginTop: u(3) })} numberOfLines={1}>{t('{0} to earn', b.locked.length)}</Text>
                    </>
                  ) : (
                    <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: u(12), paddingHorizontal: u(8), paddingVertical: u(8) }}>
                      <Icon e={PERKS[b.locked[0]].icon} size="xl" color={T.ink2} />
                      <View style={{ flex: 1, gap: u(2) }}>
                        <Text style={word('base', '700', { color: T.ink })}>{PERKS[b.locked[0]].name}</Text>
                        <Text style={font('sm', '600', { color: T.amber })}>{featText(b.locked[0])}</Text>
                      </View>
                      <Text style={word('sm', '700', { color: T.ink2 })}>{t('{0} to earn', b.locked.length)}</Text>
                      <Icon e="chevR" size="sm" color={T.ink2} />
                    </View>
                  )}
                </Press>
              </Animated.View>
            ) : null}
          </View>
          {shown ? (
            <Animated.View key={full ? 'full' : shown} accessibilityLiveRegion="polite" style={[{ marginTop: u(9), flexDirection: 'row', gap: u(10), alignItems: 'center', paddingVertical: u(10), paddingHorizontal: u(12), borderRadius: u(r.sm), backgroundColor: DOLL ? DP.plum : T.well, borderWidth: 1, borderColor: T.edge, ...leftEdge(T.cyan) }, fadeIn(180)]}>
              <Icon e={full ? 'lock' : PERKS[shown].icon} size="lg" color={DOLL ? T.amber : T.cyan} />
              <IconText style={[type.body('md'), { flex: 1 }] as never}>{full ? t('{0} of {1} {2} on. Take one off first.', b.equipped, b.slots, CAT.perk.many) : PERKS[shown].text}</IconText>
            </Animated.View>
          ) : null}
        </Animated.View>
      ) : null}
    </CoverScroll>
    <LockedMods maxWidth={Math.min(vw - 20, 460)} />
    </>
  );
}
/** Every mod still locked: what it does, what earns it, and the most you managed of that in one run. Easiest first. */
function LockedMods({ maxWidth }: { maxWidth: number }) {
  const g = useGameObj();
  const { height } = useViewport();
  const locked = useGame((x) => (x.locksOpen ? lockedPerks(x.meta).map((k) => ({ k, best: featBest(x.meta, k) })) : null));
  if (!locked) return null;
  return (
    <SheetBackdrop onClose={() => g.showLocks(false)} maxWidth={maxWidth}>
      <Animated.View style={[panel, slideIn, { maxHeight: u(height - 40), overflow: 'hidden' }]}>
        <View style={{ padding: u(16), paddingBottom: u(8) }}><SheetHead title={t('{0} {1} to earn', locked.length, CAT.perk.many)} icon="lock" right={<CloseBtn onPress={() => g.showLocks(false)} />} /></View>
        <ScrollView contentContainerStyle={{ padding: u(16), paddingTop: u(4), gap: u(12) }}>
          <Text style={type.body('md')}>{t('Do what the yellow line says in one run, and you keep the {0}. If you earn several, you pick one.', CAT.perk.one)}</Text>
          {locked.map(({ k, best }) => (
            <View key={k} accessible style={{ flexDirection: 'row', gap: u(12), alignItems: 'center' }}>
              <Icon e={PERKS[k].icon} size="xxl" color={T.ink2} />
              <View style={{ flex: 1, gap: u(2) }}>
                <Text style={type.label('base')}>{PERKS[k].name}</Text>
                <IconText style={type.body('md') as never}>{PERKS[k].text}</IconText>
                <Text style={font('sm', '600', { color: T.amber })}>{featText(k)}{best ? <Text style={{ color: T.ink2 }}>{`  ${t('Your best: {0}', best)}`}</Text> : null}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      </Animated.View>
    </SheetBackdrop>
  );
}

/** What each rank does, for the lineup's cards (owner QA, Dec 2026). */
/** An officer's skills as hint rows: the ones the corps learned, then the ones that can unlock during the run. */
const skillRows = (who: 'boss' | 'elite', known: string[]): [string, string][] => (Object.keys(SKILLS) as CorpSkill[])
  .filter((k) => SKILLS[k].who === who && (SKILLS[k].when === 'run' || known.includes(k)))
  .map((k) => { const x = SKILLS[k]; return [x.icon, `${x.name}: ${x.text}${x.when === 'run' ? ` (${lower(x.unlock.replace(/\.$/, ''))})` : ''}`] as [string, string]; });
const RANK_HINT = (h: { name: string; rank: number; squad: number; where: string; skills?: string[] }): HintBody => h.rank === 2
  ? { title: h.name, sub: t('Boss'), icon: 'crown', tone: T.coral, text: t('Runs the hunt city-wide. Moves rookies to wherever you were last pinged, and calls in other districts when you\'re spotted.'), rows: [['pin', t('Commands from {0}', h.where)], ...skillRows('boss', h.skills ?? [])] }
  : h.rank === 1
    ? { title: h.name, sub: t('Elite · squad of {0}', h.squad), icon: 'rank', tone: T.coral, text: t('Gives the orders in their district: when you\'re spotted or lost, their hunters flank, block and hold the gap.'), rows: [['pin', t('Starts in {0}', h.where)], ...skillRows('elite', h.skills ?? [])] }
    : { title: h.name, sub: t('Rookie'), icon: 'eye', tone: T.coral, text: t('Patrols and passes on what they see. Takes orders, never gives them.'), rows: [['pin', t('Starts in {0}', h.where)]] };
/** The threat (decisions 87, 108, 229), two screens: the hunters, then the city map over the whole screen with hold-to-deploy. */
export function Lineup({ insets }: { insets: { top: number; bottom: number } }) {
  const map = useGame((x) => x.dropMap);
  return map ? <DropMap insets={insets} /> : <Hunters insets={insets} />;
}
/** What both threat screens show in their top bar: the step pips and when you drop. */
function useDrop() {
  return useGame((x) => {
    const hr = Math.floor(x.s.t / 60) % 24;
    return { start: CITY[x.setup.start].name, time: clock(x.s.t).split(' · ')[1], night: hr >= 20 || hr < 6, back: x.hasLoadout() };
  });
}
const DropClock = ({ d }: { d: ReturnType<typeof useDrop> }) => <Animated.View style={popChip} accessible accessibilityLabel={`${d.start}, ${d.time}`}><Badge icon={d.night ? 'moon' : 'sun'}><Text style={type.num('md')}>{d.time}</Text></Badge></Animated.View>;
type Hunted = NonNullable<ReturnType<typeof useGameObj>['lineup']>['cast'][number];
/** What a threat screen is, under its top bar. */
const ScreenTitle = ({ children, right }: { children: string; right?: boolean }) => <Animated.Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[type.display('d1'), { textAlign: right ? 'right' : 'center' }, tin(0)]}>{children}</Animated.Text>;
/** The line from a hunter down to who takes their orders. */
const Stem = ({ h = 10, top = 0 }: { h?: number; top?: number }) => <View style={{ width: u(2), height: u(h), marginTop: u(top), alignSelf: 'center', backgroundColor: `${T.coral}88` }} />;
/** One hunter: portrait, name, rank, where they start, what they learned. `beside`: the words stand next to the portrait (short windows). */
function HunterCard({ h, pw, words, beside }: { h: Hunted; pw: number; /** Room for the words, which may be wider than the portrait. */ words: number; beside: boolean }) {
  const nem = useGame((x) => x.setup.nemesis ?? null);
  const row = { flexDirection: 'row', alignItems: 'center', gap: u(3), maxWidth: '100%' } as const;
  const marks = [...h.skills.map((k) => SKILLS[k as CorpSkill].icon), ...(h.nemesis && nem ? ['skull', ...nem.traits.map((k) => TRAITS[k].icon)] : [])];
  return (
    <Info label={`${RANKS[h.rank]} ${h.name}`} hint={h.nemesis && nem ? STAT_HINT.nemesis(nem) : RANK_HINT(h)} style={{ flexDirection: beside ? 'row' : 'column', alignItems: 'center', gap: u(beside ? 8 : 2) }}>
      <Portrait look="hunter" app={h.app as Appearance} nemesis={h.nemesis} unmasked={h.rank > 0} w={pw} h={Math.round(pw * 1.2)} radius={12} ring={h.nemesis ? `0 0 0 2px ${T.coral}, 0 0 24px ${T.coral}66` : `0 0 0 1px ${A.rime(0.22)}, 0 8px 20px ${RAW.black}`} />
      <View style={{ width: u(words), alignItems: beside ? 'flex-start' : 'center', gap: u(beside ? 0 : 2) }}>
        <Text style={word('md', '900', { letterSpacing: u(0.5), textTransform: 'uppercase', color: h.nemesis ? RED : T.ink, maxWidth: '100%' })} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{h.name}</Text>
        {/* rank under the name (owner QA, Dec 2026): crown for the boss, chevrons for an elite */}
        <View style={row}>
          {h.rank > 0 ? <Icon e={h.rank === 2 ? 'crown' : 'rank'} size="xs" color={h.rank === 2 ? T.ink : T.amber} /> : null}
          <Text style={[type.tele('xs', h.nemesis ? RED : h.rank === 2 ? T.ink : T.amber), DOLL ? { letterSpacing: 0 } : null]} numberOfLines={1}>{RANKS[h.rank]}</Text>
          {beside ? marks.map((e) => <Icon key={e} e={e} size="xs" color={T.coral} />) : null}
        </View>
        {/* where they start: the map comes next */}
        <View style={row}>
          <Icon e="pin" size="xs" color={T.muted} />
          <Text style={[type.meta('sm'), { flexShrink: 1 }]} numberOfLines={1}>{h.where}</Text>
        </View>
        {/* skills the corps learned between runs (owner QA, Dec 2026), then the nemesis's traits */}
        {!beside && marks.length ? <View style={row}>{marks.map((e) => <Icon key={e} e={e} size="xs" color={T.coral} />)}</View> : null}
      </View>
    </Info>
  );
}
/** Who hunts you tonight as a chain of command, top down: the boss, the elites, and under each elite their rookies (a
 *  nemesis who is still a rookie by name). No scrolling. */
function Hunters({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj(), d = useDrop();
  const l = useGame((x) => x.lineup);
  const b = useGame((x) => {
    const n = x.setup.nemesis;
    return { alias: x.meta.you.alias || 'you', quote: n ? QUOTE[n.traits[n.traits.length - 1]] : null };
  });
  const { width, height } = useViewport();
  if (!l) return null;
  const cast = l.cast.map((h, i) => ({ h, i })), bosses = cast.filter((c) => c.h.rank === 2), elites = cast.filter((c) => c.h.rank === 1), named = cast.filter((c) => c.h.rank === 0);
  const wide = width >= 700, low = height < 520, col = wide ? 1000 : 400;
  // As large as the width and the height allow: two rows of portraits, three when the nemesis is a rookie.
  const rows = 2 + (named.length ? 1 : 0), quote = b.quote && !(low && named.length) ? b.quote : null;
  const free = height - insets.top - insets.bottom - 28 - HEAD_H - 60 - 20 - 24 - (low ? 0 : 60) - (quote ? 26 : 0);
  const chain = 10 + 12 + 8 + 28 + (named.length ? 8 : 0);
  const byWidth = Math.floor((Math.min(width, col) - 36) / Math.max(1, elites.length)) - (low ? 134 : 12), byHeight = Math.floor(((free - chain) / rows - (low ? 2 : 72)) / 1.2);
  const pw = Math.max(36, Math.min(170, byWidth, byHeight)), colW = low ? pw + 134 : Math.max(pw + 12, Math.min(116, byWidth + 12));
  const at = (i: number) => (l.seen ? 0 : 700 + i * 380), last = at(l.cast.length);
  const card = (c: { h: Hunted; i: number }) => <Animated.View key={c.i} style={[{ opacity: 0 }, slam(at(c.i))]}><HunterCard h={c.h} pw={pw} words={low ? 118 : colW - 4} beside={low} /></Animated.View>;
  const rookies = (n: number) => (
    <Animated.View style={[{ opacity: 0 }, slam(last)]}>
      <Info label={t('{0} rookies', n)} hint={{ title: t('{0} rookies', n), sub: t('In the elites\' squads'), icon: 'eye', tone: T.coral, text: t('Spread over the districts. They patrol, answer pings and pass on what they see, but take orders: alone, they never box you in.') }}>
        <View style={{ height: u(28), paddingHorizontal: u(8), flexDirection: 'row', alignItems: 'center', gap: u(4), borderRadius: u(r.pill), borderWidth: 1, borderStyle: 'dashed', borderColor: `${T.coral}88` }}>
          <Icon e="eye" size="sm" color={T.coral} />
          <Text numberOfLines={1} style={type.num('sm', '800')}>{`+${n === 1 ? t('1 rookie') : t('{0} rookies', n)}`}</Text>
        </View>
      </Info>
    </Animated.View>
  );
  // Rookies in nobody's squad (none in a normal run) still count.
  const loose = l.total - l.cast.length - elites.reduce((a, c) => a + c.h.squad - named.filter((x) => x.h.lead === c.i).length, 0);
  const title = <ScreenTitle>{t('The hunters')}</ScreenTitle>;
  return (
    <View style={[fill, grad(`radial-gradient(110% 60% at 50% 30%, ${RAW.x18202c} 0%, ${T.bg} 58%), linear-gradient(180deg, transparent 55%, ${A.dangerDeep(0.22)})`)]}>
      {DOLL ? <DollScene kind="office" dim={0.36} /> : <MicroGrid opacity={0.35} />}
      <View style={{ flex: 1, width: '100%', maxWidth: u(col), alignSelf: 'center', paddingTop: u(14 + HEAD_H + 10 + insets.top), paddingBottom: u(14 + insets.bottom), paddingHorizontal: u(18), gap: u(10) }}>
        {low ? null : title}
        <Animated.Text style={[type.tele('sm', RED), { letterSpacing: u(DOLL ? 0.6 : 2.2), textAlign: 'center' }, tin(l.seen ? 0 : 500)]}>{t('{0} hunters · {1} districts · target: {2}', l.total, CITY.length, b.alias)}</Animated.Text>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          {bosses.map(card)}
          {bosses.length && elites.length ? <Stem /> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
            {elites.map((c, k) => {
              const mine = named.filter((x) => x.h.lead === c.i), rest = c.h.squad - mine.length;
              return (
                <View key={c.i} style={{ width: u(colW), alignItems: 'center' }}>
                  {/* the bar the boss's line splits along, then down to this elite */}
                  {bosses.length ? <><View style={{ position: 'absolute', top: 0, height: u(2), left: k ? 0 : '50%', right: k < elites.length - 1 ? 0 : '50%', backgroundColor: `${T.coral}88` }} /><Stem h={12} /></> : null}
                  {card(c)}
                  {mine.map((x) => <View key={x.i}><Stem h={6} top={2} />{card(x)}</View>)}
                  {rest > 0 ? <><Stem h={6} top={2} />{rookies(rest)}</> : null}
                </View>
              );
            })}
          </View>
          {named.filter((x) => !elites.some((c) => c.i === x.h.lead)).map(card)}
          {loose > 0 ? rookies(loose) : null}
        </View>
        {quote ? <Animated.Text style={[font('md', '600', { color: T.dangerPale, fontStyle: 'italic', textAlign: 'center', opacity: 0 }), dealIn(last)]}>{t('“{0}”', quote)}</Animated.Text> : null}
        <View style={{ width: '100%', maxWidth: u(400), alignSelf: 'center' }}>
          <Btn tier="primary" size="lg" autoFocus icon="map" label={t('See the map')} onPress={() => g.showDropMap()} style={{ minHeight: u(60) }} />
        </View>
      </View>
      <TopBar insets={insets} step={d.back ? 2 : 1} of={d.back ? 3 : 2} back={d.back ? { label: t('Back to loadout'), onPress: () => g.backToLoadout() } : { label: t('Title'), onPress: () => g.toTitle() }} beside={low ? title : null} right={<DropClock d={d} />} />
    </View>
  );
}
/** Where you drop: the city map from edge to edge, the controls floating over it, then the button that starts the run. A city too wide for
 *  a tall screen opens close up on your start, to slide sideways; one press shows all of it. */
function DropMap({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj(), d = useDrop();
  const at = useGame((x) => ({ d: x.setup.start, x: x.s.runner.pos.x, y: x.s.runner.pos.y, pad: !!x.padName }));
  const vp = useViewport(), k = uiScale();
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const w = box?.w ?? vp.width * k, h = box?.h ?? vp.height * k;
  const top = insets.top + 14, low = insets.bottom + 14;
  const { whole, close } = dropFrame(w, h, { top: u(top + HEAD_H + 6 + 38), bottom: u(low + 60 + 10), left: u(70), right: u(296), edge: { top: u(insets.top + 8), bottom: u(insets.bottom + 8) } });
  // A controller's ring can't slide the map, so it starts on the whole city.
  const [near, setNear] = useState(!at.pad);
  const f = near && close ? close : whole;
  const slide = useRef<ScrollViewInstance>(null);
  const mid = f.pad.l + spotAt(at.d, at, f.W, f.H).x * f.k - w / 2;
  useEffect(() => { slide.current?.scrollTo({ x: Math.max(0, Math.min(f.canvas - w, mid)), animated: false }); }, [f.canvas, w]);
  const deploy = <Animated.View style={[{ opacity: 0 }, dealIn(300)]}><Btn tier="primary" size="lg" autoFocus settle sound="big" icon="play" label={t('Deploy')} onPress={() => g.skipLineup()} style={{ minHeight: u(60) }} /></Animated.View>;
  const step = d.back ? 3 : 2, title = <ScreenTitle right={f.side}>{t('City map')}</ScreenTitle>;
  return (
    <View style={[fill, { backgroundColor: MAP_INK.ground, overflow: 'hidden' }]} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <Animated.View style={[fill, fadeIn(300)]}>
        <ScrollView ref={slide} horizontal scrollEnabled={f.canvas > w} bounces={false} showsHorizontalScrollIndicator={false} style={{ flex: 1 }}><DropPlan f={f} h={h} /></ScrollView>
      </Animated.View>
      {f.side ? (
        <>
          <View style={{ position: 'absolute', right: u(18), top: u(top + HEAD_H + 6), width: u(260) }}>{title}</View>
          <View style={{ position: 'absolute', right: u(18), bottom: u(low), width: u(260) }}>{deploy}</View>
        </>
      ) : (
        <>
          <View pointerEvents="box-none" style={{ position: 'absolute', left: u(18), right: u(18), top: u(top + HEAD_H) }}>{title}</View>
          <View pointerEvents="box-none" style={{ position: 'absolute', left: u(18), right: u(18), bottom: u(low), gap: u(10), alignItems: 'center' }}>
            {close ? <View style={{ alignSelf: 'flex-end' }}><IconBtn icon={near ? 'minus' : 'plus'} label={near ? t('Show the whole city') : t('Zoom in')} onPress={() => setNear(!near)} size={48} /></View> : null}
            <View style={{ width: '100%', maxWidth: u(400) }}>{deploy}</View>
          </View>
        </>
      )}
      <TopBar insets={insets} step={step} of={step} back={{ label: t('Back to the hunters'), onPress: () => g.backToHunters() }} right={<DropClock d={d} />} />
    </View>
  );
}

// ---------- debrief (decisions 66, 76, 88, 238) ----------
/** The case file: the corp's camera, then the one card this ending is about, the score line, and everything else folded away. */
export function Result({ insets }: { insets: { top: number; bottom: number; left?: number; right?: number } }) {
  const g = useGameObj();
  const d = useGame((x) => (x.screen === 'result' ? x.debrief() : null)) as Debrief | null;
  const next = useGame((x) => ({ step: x.resultStep(), ready: x.resultReady(), best: x.spoils?.settled.best ?? {}, leak: x.spoils?.settled.leak ?? 0, crew: x.meta.crew, ng: x.meta.ng, plain: x.plain }));
  if (!d) return null;
  return (
    <CoverScroll kind="result" insets={insets} footer={<EndButtons step={next.step} wait={!next.ready} />}
      hero={<Freeze kind={d.kind} heading={d.heading} />}>
      {next.leak ? <Animated.View style={binShort(0)}><LeakRow crew={next.crew} ng={next.ng} /></Animated.View> : null}
      {/* A plain run says how it ended and leaves out the advice. */}
      <Animated.View style={binShort(next.leak ? 200 : 0)}><LeadCard c={next.plain ? { ...d.card, fix: undefined, luck: undefined } : d.card} /></Animated.View>
      <Animated.View style={binShort(350)}><ScoreLine days={d.days} shards={d.shards} best={next.best} /></Animated.View>
      <Animated.View style={binShort(500)}>{next.plain ? <RunStats d={d} /> : <FullCaseFile d={d} />}</Animated.View>
    </CoverScroll>
  );
}
/** The card this ending is about: what happened, and for a catch the fix (or that it was tough luck). */
function LeadCard({ c }: { c: CaseCard }) {
  const luck = !c.fix, last = c.fix ?? c.luck;
  return (
    <View style={[{ flexDirection: 'row', gap: u(12), alignItems: 'flex-start', borderWidth: 1, borderColor: T.line, borderRadius: u(r.md), padding: u(12), boxShadow: DOLL ? shadow.lift : `0 10px 30px ${A.black(0.4)}`, overflow: 'hidden' }, grad(`linear-gradient(180deg, ${A.panelTop(0.96)}, ${A.sheet(0.96)})`), DOLL ? { borderWidth: 2, borderColor: DP.ink } : null]}>
      <Brackets color={T.lineHi} len={7} />
      <View style={{ width: u(44), height: u(44), borderRadius: u(r.md), alignItems: 'center', justifyContent: 'center', backgroundColor: `${T.cyan}14`, borderWidth: 1, borderColor: `${T.cyan}44` }}><Icon e={c.icon} size="xl" color={T.cyan} /></View>
      <View style={{ flex: 1, gap: u(4) }}>
        <Text style={type.title('xl')}>{c.title}</Text>
        <Text style={type.body('md')}>{c.text}</Text>
        {last ? (
          <View style={{ flexDirection: 'row', gap: u(8), alignItems: 'flex-start', marginTop: u(4) }}>
            <Icon e={luck ? 'clover' : 'bulb'} size="md" color={T.mint} />
            <Text style={font('md', '600', { color: T.mint, flex: 1, lineHeight: u(18) })}>{luck ? last : t('Next run: {0}', last)}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
const statBox = () => ({ backgroundColor: DOLL ? DP.plum : T.well, borderWidth: 1, borderColor: T.edge, borderRadius: u(r.sm), paddingVertical: u(8), paddingHorizontal: u(10), marginTop: u(6) }) as const;
/** The run in numbers: what a plain run shows instead of the case file. */
const RunStats = ({ d }: { d: Debrief }) => (
  <View style={[statBox(), { gap: u(6) }]}>
    {d.stats.map((x) => (
      <View key={x.label} accessible accessibilityLabel={`${x.label}: ${x.value}`} style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
        <Icon e={x.icon} size="sm" color={T.ink2} /><Text style={font('md', '400', { flex: 1, color: T.ink2 })}>{x.label}</Text><Text style={type.num('md', '700')}>{x.value}</Text>
      </View>
    ))}
  </View>
);
/** Everything the run counted, folded away: the numbers, what else played a part, and every day hour by hour. */
function FullCaseFile({ d }: { d: Debrief }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const box = statBox();
  return (
    <View>
      <Press accessibilityRole="button" accessibilityLabel={t('Full case file')} accessibilityState={{ expanded: !!open.all }} onPress={() => setOpen((o) => ({ ...o, all: !o.all }))} sound={open.all ? 'back' : 'tap'} tip={open.all ? t('Fold the case file') : t('The numbers, and every day of this run hour by hour')}
        style={(st) => ({ paddingHorizontal: u(4), marginHorizontal: u(-4), borderRadius: u(r.sm), minHeight: u(TOUCH), justifyContent: 'center', backgroundColor: (st as { hovered?: boolean }).hovered ? T.well : 'transparent', cursor: 'pointer' }) as never}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(7) }}><Icon e={open.all ? 'chevD' : 'chevR'} size="sm" color={open.all ? T.ink : T.muted} /><Icon e="folder" size="md" color={T.ink2} /><Text style={font('md', '700', { color: T.ink2 })}>{t('Full case file')}</Text><Pips n={d.log.length} of={d.log.length} size={5} gap={3} color={T.ink2} /></View>
      </Press>
      {open.all ? (
        <>
          <RunStats d={d} />
          {d.more.map((m) => (
            <View key={m.heading} style={[box, { gap: u(6) }]}>
              <Text style={type.tele('xs', T.ink2)}>{m.heading}</Text>
              {m.rows.map((x, k) => (
                <View key={k} style={{ flexDirection: 'row', gap: u(8), alignItems: 'flex-start' }}>
                  <Icon e={x.icon} size="sm" color={T.ink2} style={{ marginTop: u(2) }} />
                  <View style={{ flex: 1, gap: u(2) }}>
                    <Text style={font('md', '700')}>{x.title}</Text>
                    {x.sub ? <Text style={type.body('md')}>{x.sub}</Text> : null}
                    {x.tip ? <Text style={font('md', '600', { color: T.mint })}>{t('Next run: {0}', x.tip)}</Text> : null}
                  </View>
                </View>
              ))}
            </View>
          ))}
          {d.log.map((day) => (
            <View key={day.day} style={[box, { paddingVertical: 0 }]}>
              <Press accessibilityRole="button" accessibilityLabel={t('Day {0}', day.day)} accessibilityState={{ expanded: !!open[day.day] }} onPress={() => setOpen((o) => ({ ...o, [day.day]: !o[day.day] }))} sound={open[day.day] ? 'back' : 'tap'}
                style={(st) => ({ flexDirection: 'row', justifyContent: 'space-between', minHeight: u(TOUCH), alignItems: 'center', borderRadius: u(r.xs), backgroundColor: (st as { hovered?: boolean }).hovered ? T.wellHi : 'transparent', cursor: 'pointer' }) as never}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(7) }}><Icon e={open[day.day] ? 'chevD' : 'chevR'} size="xs" color={T.muted} /><Icon e="calendar" size="xs" color={T.ink2} /><Text style={type.num('md', '700')}>{day.day}</Text></View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(5) }}><Icon e="alert" size="xs" color={T.coral} /><Text style={[type.num('md', '600'), { color: T.ink2 }]}>{day.spotted}</Text><Text style={{ color: T.faint }}>·</Text><Icon e="shard" size="xs" color={T.cyan} /><Text style={[type.num('md', '600'), { color: T.ink2 }]}>{day.clues}</Text></View>
              </Press>
              {open[day.day] ? <View style={{ gap: u(6), paddingBottom: u(8) }}>{day.entries.map((e, k) => (
                <View key={k} style={{ flexDirection: 'row', gap: u(4), alignItems: 'baseline' }}>
                  <Text style={[type.tele('xs', T.cyan), { width: u(40), letterSpacing: u(0.4) }]}>{e.time}</Text>
                  <Icon e={e.icon} size="sm" color={T.ink2} style={{ marginRight: u(4), alignSelf: 'center' }} />
                  <Text style={font('md', '400', { flex: 1 })}>{e.text} <Text style={{ color: C.muted, fontSize: fsz('sm') }}>{e.where}</Text></Text>
                </View>
              ))}</View> : null}
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}
/** The case file's hero (#61, decision 238): the corp's CAM 07 with the headline over its feed. Caught: it has you, and beside you the
 *  hunter who did it. Escaped: the backdoor stands open and nobody is there. Collapsed: you, drained of colour. */
const FREEZE_H = 180;
/** Dollhouse: the feed plays on a chunky little television. */
const TV = { borderWidth: 7, borderTopColor: DP.plumLight, borderLeftColor: DP.plumMid, borderRightColor: DP.plumMid, borderBottomColor: DP.plum, borderRadius: 24, boxShadow: `0 0 0 2px ${DP.ink}, 0 10px 22px ${A.black(0.45)}` } as const;
export function Freeze({ kind, heading }: { kind: DebriefKind; heading: string }) {
  const tone = debriefTone(kind), reduced = useReducedMotion();
  const you = useGame((x) => ({ look: x.s.runner.look as Look, hood: HOODS[x.meta.you.hood]?.c }));
  const by = useGame((x) => { const h = x.s.result?.by === undefined ? undefined : x.s.hunters.find((q) => q.id === x.s.result!.by); return h ? { name: h.name, app: h.app as Appearance, nemesis: !!h.nemesis } : null; });
  // The figures are taller than the feed: head and shoulders show, the headline covers the legs. The hunter stands over you.
  const light = T[tone.light], h = 250, w = Math.round((h * PORTRAIT_PX.full.w) / PORTRAIT_PX.full.h);
  const hh = 330, hw = Math.round((hh * PORTRAIT_PX.full.w) / PORTRAIT_PX.full.h);
  return (
    <View accessible accessibilityLabel={`${t('{0}. Security camera freeze frame', heading)}${by ? `, ${t('by {0}', by.name)}` : ''}`} style={{ height: u(FREEZE_H), borderRadius: u(r.md), overflow: 'hidden', borderWidth: 1, borderColor: `${light}77`, backgroundColor: T.void, boxShadow: `0 0 0 1px ${light}22, 0 0 32px ${light}33, 0 10px 30px ${A.black(0.45)}`, ...(DOLL ? TV : null) }}>
      {tone.gone ? <EmptyBackdoor /> : (
        <>
          <View style={[fill, grad(`radial-gradient(closest-side at 50% 55%, ${light}44 0%, ${light}14 55%, ${light}00 100%)`)]} />
          <View style={{ position: 'absolute', left: 0, right: 0, top: u(6), flexDirection: 'row', justifyContent: 'center', gap: u(by ? 6 : 0) }}>
            <View style={{ opacity: tone.grey ? 0.55 : 1, filter: tone.grey ? 'grayscale(1) contrast(1.1)' : 'saturate(0.75) contrast(1.1)' } as never}>
              <Portrait bare full cctv rim={light} look={you.look} hood={you.hood} w={w} h={h} radius={0} />
            </View>
            {by ? <Portrait bare full cctv look="hunter" app={by.app} nemesis={by.nemesis} w={hw} h={hh} radius={0} /> : null}
          </View>
        </>
      )}
      {/* the feed: scanlines, a recording dot, the camera and the verdict tag */}
      <View pointerEvents="none" style={[fill, { opacity: 0.1 }, grad(`repeating-linear-gradient(0deg, ${RAW.white} 0px, ${RAW.white} 1px, transparent 1px, transparent 4px)`)]} />
      <Brackets color={`${light}aa`} len={10} />
      <View style={{ position: 'absolute', left: u(10), top: u(8), flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
        <Animated.View style={[{ width: u(8), height: u(8), borderRadius: u(4), backgroundColor: T.danger }, reduced ? null : blink(1200, 0.2)]} />
        <Text style={type.tele('xs', T.ink2)}>{t('REC · CAM 07')}</Text>
      </View>
      <Text style={[type.tele('xs', light), { position: 'absolute', right: u(10), top: u(8) }]}>{tone.mark}</Text>
      <View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: u(30), paddingBottom: u(6), alignItems: 'center' }, grad(`linear-gradient(180deg, transparent, ${A.void(0.92)})`)]}>
        <Slam text={heading} still meaning={tone.meaning} size={by ? 38 : 42} spacing={3} />
        {by ? <Text style={font('base', '800', { color: T.ink })}>{t('by {0}', by.name)}</Text> : null}
      </View>
    </View>
  );
}
/** What CAM 07 sees after an escape: the backdoor, open, its light on the ground, and nobody. */
function EmptyBackdoor() {
  const wall = mix(DP.plum, DP.clay, 0.28), course = A.black(0.2);
  return (
    <Svg style={fill} width="100%" height="100%" viewBox="0 0 360 166" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id="bdLight" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={DP.cream} /><Stop offset="1" stopColor={T.mint} /></LinearGradient>
        <LinearGradient id="bdSpill" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={T.mint} stopOpacity={0.6} /><Stop offset="1" stopColor={T.mint} stopOpacity={0} /></LinearGradient>
        <RadialGradient id="bdGlow" cx="0.5" cy="0.5" r="0.5"><Stop offset="0" stopColor={T.mint} stopOpacity={0.38} /><Stop offset="1" stopColor={T.mint} stopOpacity={0} /></RadialGradient>
      </Defs>
      <Rect x={-200} y={0} width={760} height={106} fill={wall} />
      {[14, 32, 50, 68, 86].map((y, row) => <G key={y}><Rect x={-200} y={y} width={760} height={1.6} fill={course} />{Array.from({ length: 24 }, (_, i) => <Rect key={i} x={-200 + i * 34 + (row % 2) * 17} y={y - 18} width={1.6} height={18} fill={course} />)}</G>)}
      <Rect x={-200} y={106} width={760} height={60} fill={mix(DP.plum, DP.ink, 0.45)} />
      <Rect x={-200} y={104} width={760} height={4} fill={DP.plumLight} />
      <G transform="translate(26 0)">
      <Ellipse cx={188} cy={62} rx={120} ry={84} fill="url(#bdGlow)" />
      <Path d="M166 106 H210 L262 166 H114 Z" fill="url(#bdSpill)" />
      {/* the frame, the lit way out, and the steel door swung back against the wall */}
      <Rect x={158} y={14} width={60} height={92} rx={4} fill={DP.ink} />
      <Rect x={166} y={22} width={44} height={84} fill="url(#bdLight)" />
      <Path d="M166 22 L128 14 V116 L166 106 Z" fill={DP.plumLight} stroke={DP.ink} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M158 32 L136 28 V58 L158 60 Z" fill={A.black(0.22)} /><Path d="M134 66 v12" stroke={DP.cream} strokeWidth={4} strokeLinecap="round" />
      </G>
      {/* a bin and a crate: the yard is real, only empty */}
      <Rect x={286} y={74} width={34} height={36} rx={4} fill={DP.tealDark} stroke={DP.ink} strokeWidth={2.5} /><Rect x={282} y={68} width={42} height={9} rx={4} fill={DP.tealLight} stroke={DP.ink} strokeWidth={2.5} />
      <Rect x={62} y={84} width={30} height={28} rx={2} fill={DP.woodDark} stroke={DP.ink} strokeWidth={2.5} /><Path d="M64 86 L90 110 M90 86 L64 110" stroke={DP.ink} strokeWidth={2} opacity={0.6} />
    </Svg>
  );
}
/** A figure large and faded beside the card (decision 92): the end screen's catcher or you, and you on the first briefing screen (decision 131).
 *  `tag`: lock a target box on the head, a blinking dot at its corner (no caption). */
export function FigureArt({ look, app, nemesis, hood, tone, grey, tag, strong, col: max = 400 }: { col?: number; look: Look; app?: Appearance; nemesis?: boolean; hood?: string; tone: string; grey?: boolean; tag?: boolean; /** Full strength: the hacker you picked, not a mood behind the words. */ strong?: boolean }) {
  const { width: W, height: H } = useViewport();
  const a = { look, app, nemesis, tone: grey ? 'collapsed' : 'lit' };
  // About 30% of the screen, to the right. Phones: partly off the edge. Wide screens: beside the case file, not lost at the far edge.
  const wide = W >= 640, col = Math.min(W - 36, max);
  const h = Math.round(wide ? Math.min(H * 0.8, 700) : Math.min(H * 0.58, 520)), w = Math.round(h * 0.6);
  // The case file's figure tucks behind the card's edge; on the loadout it stands clear of the perk grid.
  const left = wide ? Math.min((W + col) / 2 - w * (tag ? 0.32 : 0.08), W - w * 0.9) : W - w * 0.8;
  const top = wide ? (H - h) / 2 - H * 0.03 : H * 0.04;
  const web = Platform.OS === 'web';
  // The head sits in the top third of the full-length portrait: the target box frames it.
  const box = { x: w * 0.2, y: h * 0.035, w: w * 0.56, h: h * 0.33 }, k = Math.round(w * 0.07);
  // Dollhouse phones: the column fills the screen, so a figure behind it would only sit under the text.
  if (DOLL && !wide) return null;
  return (
    <View pointerEvents="none" style={[fill, { overflow: 'hidden' }]}>
      {/* the outcome's light pools behind the figure */}
      <View style={[{ position: 'absolute', left: u(left - w * 0.6), top: u(top - h * 0.25), width: u(w * 2.2), height: u(h * 1.4) }, grad(`radial-gradient(closest-side at 50% 42%, ${tone}40 0%, ${tone}14 50%, ${tone}00 100%)`)]} />
      <Animated.View style={[{ position: 'absolute', left: u(left), top: u(top), width: u(w), height: u(h) }, artIn]}>
        <Animated.View style={drift}>
          <View style={[{ opacity: strong ? 1 : a.tone === 'collapsed' ? 0.3 : wide ? 0.42 : 0.34 }, web && !strong ? ({ filter: `${a.tone === 'collapsed' ? 'grayscale(1) ' : 'saturate(0.7) '}brightness(0.85) drop-shadow(0 0 1px ${tone}) drop-shadow(0 0 16px ${tone}88)` } as never) : null]}>
            <Portrait bare full fade look={a.look} app={a.app} nemesis={a.nemesis} hood={hood} w={w} h={h} radius={0} />
          </View>
          {tag ? <Animated.View style={[{ position: 'absolute', left: u(box.x), top: u(box.y), width: u(box.w), height: u(box.h), opacity: 0 }, lockOn]}>
            <Svg width={u(box.w)} height={u(box.h)} viewBox={`0 0 ${box.w} ${box.h}`} style={{ opacity: 0.6 }}>
              {[[0, 0, 1, 1], [box.w, 0, -1, 1], [0, box.h, 1, -1], [box.w, box.h, -1, -1]].map(([x, y, sx, sy], i) => (
                <Line key={i} x1={x} y1={y + sy * k} x2={x} y2={y} stroke={tone} strokeWidth={2.5} />
              ))}
              {[[0, 0, 1], [box.w, 0, -1], [0, box.h, 1], [box.w, box.h, -1]].map(([x, y, sx], i) => (
                <Line key={`h${i}`} x1={x} y1={y} x2={x + sx * k} y2={y} stroke={tone} strokeWidth={2.5} />
              ))}
              <Line x1={box.w / 2} y1={box.h / 2 - k * 0.5} x2={box.w / 2} y2={box.h / 2 + k * 0.5} stroke={tone} strokeWidth={1} strokeOpacity={0.6} />
              <Line x1={box.w / 2 - k * 0.5} y1={box.h / 2} x2={box.w / 2 + k * 0.5} y2={box.h / 2} stroke={tone} strokeWidth={1} strokeOpacity={0.6} />
            </Svg>
            <Animated.View style={[{ position: 'absolute', left: u(-4), top: u(-4), width: u(8), height: u(8), borderRadius: u(4), backgroundColor: tone }, blink(1600, 0.4)]} />
          </Animated.View> : null}
        </Animated.View>
      </Animated.View>
      {/* fine scanlines over the whole screen: a surveillance feed, barely there */}
      {web && !DOLL ? <View style={[fill, { opacity: 0.05 }, grad(`repeating-linear-gradient(0deg, ${RAW.white} 0px, ${RAW.white} 1px, transparent 1px, transparent 4px)`)]} /> : null}
    </View>
  );
}
/** Stats tick up from zero with clicks (decision 88). */
export function CountStat({ value, label, icon, i, up }: { value: string; label: string; icon: string; i: number; up?: number }) {
  const m = /^([\d.]+)(.*)$/.exec(value);
  const [shown, setShown] = useState(m ? `${(0).toFixed(m[1].includes('.') ? 1 : 0)}${m[2]}` : value);
  const ref = useRef(0);
  useEffect(() => {
    if (!m) return;
    const to = parseFloat(m[1]), dec = m[1].includes('.') ? 1 : 0, rest = m[2];
    const t0 = Date.now() + 500 + i * 160, dur = 700;
    const step = () => {
      const k = Math.min(1, Math.max(0, (Date.now() - t0) / dur));
      setShown(`${(to * (1 - Math.pow(1 - k, 3))).toFixed(dec)}${rest}`);
      if (k > 0 && k < 1 && Math.random() < 0.3) sfx.tick(1.2);
      if (k < 1) ref.current = requestAnimationFrame(step);
    };
    ref.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(ref.current);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View accessible accessibilityLabel={`${value} ${label}${up ? t(', {0} over your best', up) : ''}`} style={{ flex: 1, backgroundColor: up ? `${T.amber}12` : T.well, borderWidth: 1, borderColor: up ? `${T.amber}66` : T.edge, borderRadius: u(r.sm), paddingTop: u(10), paddingBottom: u(9), paddingHorizontal: u(4), alignItems: 'center', gap: u(4), ...(DOLL ? { backgroundColor: up ? DP.plumMid : DP.plum, borderWidth: 2, borderColor: up ? T.amber : DP.ink, boxShadow: shadow.card } : null) }}>
      {/* icon first, like a column header, then the number: the eye reads "what" before "how many" */}
      <Icon e={icon} size="md" color={up ? T.amber : T.ink2} />
      <Text style={type.num('xl', '800')}>{shown}</Text>
      <Text style={[type.tele('micro', T.muted), DOLL ? { letterSpacing: 0, textAlign: 'center' } : null]} numberOfLines={DOLL ? 2 : 1}>{label}</Text>
      {up ? <Animated.Text style={[type.tele('micro', T.amber), popChip]} numberOfLines={1}>{t('▲{0} best', up)}</Animated.Text> : null}
    </View>
  );
}
/** An escape (decision 151): the goal track (decision 182), the new copy popping in its escapee's hoodie colour.
 *  Why three is on its card (hover, tap or the controller ring). */
function LeakRow({ crew, ng }: { crew: { hood: number }[]; ng: number }) {
  return <GoalTrack crew={crew} ng={ng} size="lg" fresh />;
}
/** The end screens' buttons (decision 286): on with it at the right, the way out at the left. The last end screen says "Run again";
 *  one with something new behind it says "Continue". An ending keeps its lone picture button: it doesn't give itself away.
 *  `disabled`: a pick is still open, and the button says so (the pick waits in the save, so the menu stays free). `wait`: too early to leave the page. The
 *  buttons stay under the controller's ring, dim and silent, then light up. */
export function EndButtons({ step, disabled, wait }: { step: ReturnType<Game['resultStep']>; disabled?: boolean; wait?: boolean }) {
  const g = useGameObj(), dim = wait ? { opacity: 0.4 } : null, quiet = wait ? 'none' as const : undefined;
  if (step === 'finale') return <View style={{ width: u(160), alignSelf: 'center' }}><Btn tier="primary" size="lg" autoFocus icon="news" accessibilityLabel={t('The corp falls')} onPress={() => g.afterResult()} sound={quiet} style={dim} /></View>;
  const again = step === 'again';
  return (
    <View style={{ flexDirection: 'row', gap: u(10), alignItems: 'stretch' }}>
      <Btn onPress={() => g.toMenu()} sound={quiet ?? 'back'} style={[{ flex: 2, paddingHorizontal: u(8) }, dim]}>{t('Back to menu')}</Btn>
      <Btn tier="primary" size="lg" autoFocus disabled={disabled} icon={disabled ? undefined : again ? 'play' : 'chevR'} onPress={() => (again ? g.runAgain() : g.afterResult())} sound={quiet ?? (again ? 'big' : undefined)} style={[{ flex: 3, paddingHorizontal: u(8) }, dim]}>{disabled ? t('Pick one first') : again ? t('Run again') : t('Continue')}</Btn>
    </View>
  );
}
// ---------- what changed (decision 83) ----------
export function Spoils({ insets }: { insets: { top: number; bottom: number } }) {
  const goal = useGame((x) => ({ crew: x.meta.crew, ng: x.meta.ng, wins: x.meta.wins }));
  const g = useGameObj();
  const sp = useGame((x) => {
    const s = x.spoils, m = x.meta, cards = s ? s.cards : m.offer?.cards ?? [];
    return {
      slot: !!s?.settled.slot, slots: m.slots, all: !lockedPerks(m).length && m.unlocked.length >= KINDS.length, free: s?.settled.got.length ?? 0, hasOffer: !!m.offer, picks: m.offer?.picks ?? 0,
      nem: s?.settled.nemesis ?? null, contacts: s?.settled.contacts ?? [], corpSkill: s?.settled.corpSkill ?? null, speedKit: !!s?.settled.speedKit,
      cards: cards.map((c) => ({ c, info: rewardInfo(c), got: !!s?.got.includes(c), gone: !s?.got.includes(c) && (!m.offer || !m.offer.cards.includes(c)) })),
    };
  });
  const nem = sp.nem;
  const reduced = useReducedMotion(), flips = flipPlan(reduced, sp.cards.length, 250), glow = glowMs(reduced);
  // Decision 147: the two sentences the pictures could not carry. What the nemesis change means, and how many cards to take.
  // Chain of command (owner QA, Dec 2026): a catch is a promotion, and someone else steps down.
  const ch = nem?.change, rankUp = ch && ch.to > ch.from ? t(' Up to {0}.', RANKS[ch.to]) : '', down = ch?.demoted ? t(' {0} drops to {1}.', ch.demoted.name, RANKS[ch.demoted.to]) : '';
  const head = !nem ? '' : nem.kind === 'new' ? t('{0} caught you. Now it\'s personal.{1}{2}', nem.rec.name, rankUp, down) : nem.kind === 'replaced' ? t('{0} caught you, and takes over from {1}.{2}{3}', nem.rec.name, nem.old?.name, rankUp, down)
    : nem.kind === 'promoted' ? (ch && ch.to > ch.from ? t('{0} caught you again. Promoted to {1}.{2}', nem.rec.name, RANKS[nem.rec.rank], down) : t('{0} caught you again. Still the boss, and sharper.', nem.rec.name))
    : t('You slipped past {0}. They\'re off the case.{1}', nem.rec.name, nem.successor ? t(' {0} takes their seat.', nem.successor.name) : '');
  const pick = sp.hasOffer && sp.picks ? offerTitle(sp.cards.slice(sp.free).map((x) => x.c)) : null;
  /** A card you can take, have taken or left. */
  const tiles = sp.cards.map(({ c, info, got, gone }, i) => { const open = !got && !gone && sp.hasOffer; return (
    <Animated.View key={i} style={[flips[i].flip ? flipIn(flips[i].delay, flips[i].ms) : null, got && !reduced ? claim : null]}>
      <Press accessibilityRole="button" accessibilityState={{ disabled: got || gone, selected: got }} disabled={got || gone} onPress={() => g.claimCard(i)} sound="big" noScale
        style={(ps) => [{ flexDirection: 'row', gap: u(12), paddingVertical: u(13), paddingHorizontal: u(12), borderRadius: u(r.sm), borderWidth: open ? 1.5 : 1, borderColor: got ? T.amber : open ? ((ps as { hovered?: boolean }).hovered ? T.mint : `${T.mint}aa`) : (ps as { hovered?: boolean }).hovered ? `${T.cyan}77` : T.lineHi, boxShadow: got ? `0 0 0 3px ${T.amber}26, 0 10px 30px ${A.black(0.45)}` : open ? `0 0 0 3px ${T.mint}1f, 0 8px 22px ${A.black(0.4)}` : `0 8px 22px ${A.black(0.4)}, inset 0 1px 0 ${A.white(0.06)}` },
          got ? { backgroundColor: `${T.amber}14` } : grad(`linear-gradient(135deg, ${A.cardTop(0.96)}, ${A.sheet(0.96)})`), DOLL ? { borderWidth: 2, borderColor: got ? T.amber : open ? T.mint : DP.ink, borderRadius: u(r.md), boxShadow: `${got || open ? `0 0 12px ${tint(got ? T.amber : T.mint, 0.3)}, ` : ''}${shadow.lift}`, ...grad(`linear-gradient(180deg, ${DP.plumMid}, ${DP.plum})`) } : null, gone ? { opacity: 0.3, filter: 'grayscale(1)' } : null, { transform: [{ translateY: u(ps.pressed ? 1.5 : (ps as { hovered?: boolean }).hovered && !got && !gone ? -1.5 : 0) }] }] as never}>
        <View style={{ width: u(48), height: u(48), borderRadius: u(r.md), alignSelf: 'center', alignItems: 'center', justifyContent: 'center', backgroundColor: got ? `${T.amber}22` : open ? `${T.mint}14` : `${T.cyan}12`, borderWidth: 1, borderColor: got ? `${T.amber}77` : open ? `${T.mint}55` : `${T.cyan}44` }}><Icon e={info.icon} size="xl" color={got ? T.amber : open ? T.mint : T.cyan} /></View>
        <View style={{ flex: 1, gap: u(2) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6), paddingRight: u(30) }}>
            <Text style={[type.title('lg'), { flexShrink: 1 }]}>{info.name}</Text>
          </View>
          <IconText style={type.body('md')}>{info.text}</IconText>
          {/* What you did for it. */}
          {i < sp.free && c.kind === 'perk' ? <Text style={font('sm', '600', { color: T.amber })}>{featText(c.key)}</Text> : null}
        </View>
        {got && glow ? <Animated.View pointerEvents="none" style={[fill, { borderRadius: u(r.sm) }, pickGlow(glow, A.amber(0.6))]} /> : null}
        {/* The claim bursts out of the icon: one amber ring (skipped with reduced motion). */}
        {got && glow && !reduced ? <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: u(12), top: '50%', marginTop: u(-24), width: u(48), height: u(48), borderRadius: u(24), borderWidth: 2, borderColor: T.amber, opacity: 0 }, fxRing]} /> : null}
        {got ? <View accessible accessibilityLabel={t('Unlocked')} style={{ position: 'absolute', right: u(10), top: u(10) }}><Badge tone="amber" solid icon="check" /></View> : null}
        {open ? <View accessible accessibilityLabel={t('Take this bonus')} style={{ position: 'absolute', right: u(10), top: u(10), width: u(22), height: u(22), borderRadius: u(11), alignItems: 'center', justifyContent: 'center', backgroundColor: T.mint }}><Icon e="plus" size="sm" color={T.mintInk} weight={3} /></View> : null}
      </Press>
    </Animated.View>
  ); });
  return (
    <CoverScroll kind="spoils" insets={insets} footer={<EndButtons step="again" disabled={sp.hasOffer} />}>
      {/* The long-term goal stays in view between runs (decision 182). */}
      <Animated.View style={dealIn(0)}><GoalTrack crew={goal.crew} ng={goal.ng} wins={goal.wins} /></Animated.View>
      {sp.slot ? <Animated.View accessible accessibilityLabel={t('New {0} slot: bring {1} {2} into every run.', CAT.perk.one, sp.slots, CAT.perk.many)} style={[dealIn(0), { flexDirection: 'row', gap: u(12), alignItems: 'center', padding: u(12), borderRadius: u(r.sm), borderWidth: 1, borderColor: `${T.mint}55`, backgroundColor: DOLL ? DP.tealDark : `${T.mint}12` }]}><Icon e="plus" size="lg" color={T.mint} /><Animated.View style={popChip}><Pips n={sp.slots} of={sp.slots} color={T.mint} size={12} gap={6} pop /></Animated.View>{/* Owner request: the dots alone didn't say what was won. */}<Text style={font('md', '700', { color: T.mint, flex: 1 })}>{t('New {0} slot: bring {1} {2} into every run.', CAT.perk.one, sp.slots, CAT.perk.many)}</Text></Animated.View> : null}
      {/* Your pick comes first, whole on a phone; what the corps gained from the catch follows under it. */}
      {sp.cards.length ? (
        <View style={{ gap: u(8) }}>
          {/* What is yours without a pick comes first. */}
          {sp.free ? <Animated.Text accessibilityRole="header" style={[type.title('xl'), fadeIn(250)]}>{sp.cards[0].c.kind === 'perk' ? t('New {0}', CAT.perk.one) : t('New turf')}</Animated.Text> : null}
          {tiles.slice(0, sp.free)}
          {sp.speedKit ? <SpeedKit /> : null}
          {pick ? (
            <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: u(10) }, DOLL ? { alignSelf: 'flex-start', paddingVertical: u(7), paddingLeft: u(8), paddingRight: u(16), borderRadius: u(r.pill), backgroundColor: DP.plum, borderWidth: 2, borderColor: DP.ink } : null, fadeIn(250)]}>
              {/* Owner request (decision 152): make it plain that this is your turn to take a bonus. */}
              <View accessible accessibilityLabel={t('Bonus')} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4), paddingVertical: u(3), paddingLeft: u(6), paddingRight: u(8), borderRadius: u(99), backgroundColor: T.mint }}>
                <Icon e="plus" size="xs" color={T.mintInk} weight={3} /><Text style={font('sm', '800', { color: T.mintInk, letterSpacing: u(1) })}>{t('BONUS')}</Text>
              </View>
              <Text accessibilityRole="header" style={[type.title('xl'), { flexShrink: 1 }]}>{pick.title}</Text>
            </Animated.View>
          ) : null}
          {pick?.sub ? <Animated.Text style={[type.body('md'), fadeIn(250)]}>{pick.sub}</Animated.Text> : null}
          {tiles.slice(sp.free)}
        </View>
      ) : sp.speedKit ? <SpeedKit /> : sp.all ? (
        <View accessible accessibilityLabel={t('Every district and {0} unlocked', CAT.perk.one)} style={{ gap: u(8) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}><Icon e="map" size="sm" color={T.amber} /><Pips n={KINDS.length} of={KINDS.length} color={T.amber} size={7} gap={3} square /></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}><Icon e="star" size="sm" color={T.amber} /><Pips n={Object.keys(PERKS).length} of={Object.keys(PERKS).length} color={T.amber} size={7} gap={3} square /></View>
        </View>
      ) : null}
      {sp.corpSkill ? (
        <Animated.View accessible accessibilityLabel={t('The hunters learned {0}: {1}', SKILLS[sp.corpSkill].name, SKILLS[sp.corpSkill].text)} style={[fadeIn(400), { flexDirection: 'row', gap: u(12), alignItems: 'center', padding: u(12), borderRadius: u(r.sm), borderWidth: 1, borderColor: `${T.coral}55`, backgroundColor: DOLL ? T.dangerWell : A.danger(0.1), ...(DOLL ? { borderWidth: 2, borderRadius: u(r.md), backgroundColor: DP.plum, boxShadow: shadow.lift } : null) }]}>
          <View style={{ width: u(44), height: u(44), borderRadius: u(r.md), alignItems: 'center', justifyContent: 'center', backgroundColor: `${T.coral}1c`, borderWidth: 1, borderColor: `${T.coral}55` }}><Icon e={SKILLS[sp.corpSkill].icon} size="xl" color={T.coral} /></View>
          <View style={{ flex: 1, gap: u(2) }}>
            <Text style={type.tele('xs', RED)}>{t('The hunters learned · {0}', SKILLS[sp.corpSkill].who === 'boss' ? t('Boss') : t('Elites'))}</Text>
            <Text style={type.title('lg')}>{SKILLS[sp.corpSkill].name}</Text>
            <Text style={type.body('sm')}>{SKILLS[sp.corpSkill].text}</Text>
          </View>
        </Animated.View>
      ) : null}
      {nem ? <NemesisDossier n={nem.rec} old={nem.kind === 'replaced' ? nem.old?.name : undefined} headline={head} promoted={nem.kind === 'promoted'} fresh={nem.learned} big beaten={nem.kind === 'beaten'} anim={fadeIn(250)} /> : null}
      {/* The people who'll have your back next time: below the pick, so the bonus is what you choose first (decision 152). */}
      {sp.contacts.length ? (
        <View style={{ gap: u(8) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6) }}><Icon e="smile" size="sm" color={T.mint} /><Text style={type.tele('sm', T.mint)}>{t('FUTURE ALLIES')}</Text></View>
          <ScrollView horizontal contentContainerStyle={{ gap: u(8) }}>{sp.contacts.map((c, i) => <Info key={i} pad hint={contactHint(c, 'new')} label={t('{0}, future ally in {1}', c.name, kindOf(c.key as DistrictKey).name)} style={{ borderRadius: u(r.md) }}><ContactTile c={c} /></Info>)}</ScrollView>
        </View>
      ) : null}
    </CoverScroll>
  );
}
/** A speedhunt got you: the hacks and implants against one, on offer from your next run on. */
function SpeedKit() {
  const kit = [...SPEED_JOKERS.filter((j) => hackFits(STORY_RULES, j)).map((j) => ({ key: j as string, icon: JOKER_DEFS[j].icon, name: JOKER_DEFS[j].name, text: JOKER_DEFS[j].short })), ...SPEED_IMPLANTS.map((k) => ({ key: k as string, icon: IMPLANTS[k].icon, name: IMPLANTS[k].name, text: IMPLANTS[k].text(1) }))];
  return (
    <Animated.View style={[fadeIn(400), { gap: u(9), padding: u(12), borderRadius: u(r.sm), borderWidth: 1, borderColor: `${T.amber}55`, backgroundColor: A.sheet(0.9) }]}>
      <View style={{ gap: u(2) }}>
        <Text accessibilityRole="header" style={type.title('lg')}>{t('Next time you are ready')}</Text>
        <Text style={type.body('sm')}>{t('From now on you can find these against a speedhunt.')}</Text>
      </View>
      {kit.map((x) => (
        <View key={x.key} accessible accessibilityLabel={`${x.name}. ${x.text}`} style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
          <View style={{ width: u(34), height: u(34), borderRadius: u(r.sm), alignItems: 'center', justifyContent: 'center', backgroundColor: `${T.amber}18` }}><Icon e={x.icon} size="lg" color={T.amber} /></View>
          <View style={{ flex: 1 }}><Text style={font('md', '800')}>{x.name}</Text><Text style={type.body('sm')}>{x.text}</Text></View>
        </View>
      ))}
    </Animated.View>
  );
}
export { shake };
