// The director's layer (decisions 87, 88): letterbox bars, the location card, beat cards, screen flashes,
// the hunger vignette (a chase's red edges belong to the picture itself, post3d.ts), the spotted banner and the white flash.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { A, font, grad, r, RAW, T, monoFace, type, u, uiScale, useViewport, word, shadow } from './theme';
import { Icon } from './Icon';
import { beat as beatAnim, binShort, dayIn, goalsIn, headIn, radioBlink, beatStay, flash, fxPulse, fxRing, loc, pulseAlt, slideIn, spotted, spottedStill } from './anim';
import Portrait from './Portrait';
import { Slam } from './Slam';
import { beatMeaning, MEANING_TOKEN, twoLines } from './slamPlan';
import type { Appearance } from '../../../src/survival/meta';
import { DAY_GOALS_MS, DAY_HEAD_MS, headMs, type Beat, type DayCard } from '../game/game';
import type { LaneLine } from '../game/lane';
import { POP_TONE } from './Rewards';
import { readable } from './readable';
import type { LockBox } from '../../../src/survival/catch';
import { RADIO_LOOKS, type RadioLook } from '../../../src/survival/radioLook';
import { UI as PAL } from '../../../src/survival/brand';
import { dollhouse } from '../../../src/survival/dollhouse/look';
import { RADIO_BODY } from '../../../src/survival/dollhouse/bubbles';
import { t } from '../../../src/survival/i18n';
import { BARS } from '../../../src/survival/story';
import { AlarmSign, director, DOLL_FX, board, DollFlash, Medal, stickerText, stud } from './dollhouseFx';

/** True for `ms` after `id` changes to something: the spotted sign has the screen to itself while it shows. */
function useWhile(id: number, ms: number): boolean {
  const [over, setOver] = useState(id);
  useEffect(() => { if (!id) return; const h = setTimeout(() => setOver(id), ms); return () => clearTimeout(h); }, [id, ms]);
  return id !== 0 && over !== id;
}

const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

/** The arrival card's neon crest: the district's icon inside a glowing hex-cut frame, in the district's colour (#63). */
function Crest({ icon, color }: { icon: string; color: string }) {
  if (DOLL_FX) return <Medal icon={icon} tone={color} />;
  return (
    <View style={{ width: u(38), height: u(38), alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: color, borderRadius: u(r.sm), boxShadow: DOLL_FX ? undefined : `0 0 14px ${color}` } as never}>
      <Icon e={icon} size="xl" color={color} weight={2} />
    </View>
  );
}

/** A hunter's radio line flashes in at the top (#61), as a transmission rather than a toast with a radio icon (QA round,
 *  Dec 2026): the radio look's dark card and neon edge, signal bars, the callsign as a mono kicker and the words in mono.
 *  It flickers in like a bad signal; reduced motion: it simply appears. Colours come from RADIO_LOOKS (the rank hook). */
export function RadioFlash({ top }: { top: number }) {
  const r0 = useGame((g) => g.radio);
  const reduced = useReducedMotion();
  if (!r0) return null;
  const L = RADIO_LOOKS[r0.look ?? 'default'] ?? RADIO_LOOKS.default;
  if (dollhouse()) return <Handset top={top} id={r0.id} text={r0.text} call={r0.call} L={L} reduced={reduced} />;
  return (
    <Animated.View key={r0.id} style={[{ position: 'absolute', left: 0, right: 0, top, alignItems: 'center' }, reduced ? null : slideIn]}>
      <Animated.View accessible accessibilityLabel={t('Radio{0}: {1}', r0.call ? `, ${r0.call}` : '', r0.text)} style={[{ maxWidth: '92%', width: u(360), flexDirection: 'row', alignItems: 'center', gap: u(10), backgroundColor: L.bg, borderWidth: 1, borderColor: L.edge, borderTopLeftRadius: 0, borderBottomRightRadius: 0, borderTopRightRadius: u(r.sm), borderBottomLeftRadius: u(r.sm), paddingVertical: u(6), paddingLeft: u(11), paddingRight: u(13), boxShadow: `0 6px 24px ${A.black(0.45)}, 0 0 16px ${A.danger(0.4)}` }, reduced ? null : radioBlink]}>
        <SignalBars n={L.bars} color={L.edge} />
        <View style={{ flex: 1 }}>
          {r0.call ? <Text style={type.tele('xs', L.edge)}>{t('{0} · on air', r0.call)}</Text> : null}
          <Text style={font('md', '600', { color: L.ink, ...monoFace('600') })}>{r0.text}</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}
/** The flash in the dollhouse look: the same handset as the call in the street (dollhouse/bubbles.ts), so both read as one radio. */
function Handset({ top, id, text, call, L, reduced }: { top: number; id: number; text: string; call?: string | null; L: RadioLook; reduced: boolean }) {
  return (
    <Animated.View key={id} style={[{ position: 'absolute', left: 0, right: 0, top, alignItems: 'center' }, reduced ? null : slideIn]}>
      <Animated.View accessible accessibilityLabel={t('Radio{0}: {1}', call ? `, ${call}` : '', text)} style={[{ maxWidth: '92%', width: u(360) }, reduced ? null : radioBlink]}>
        <View style={{ position: 'absolute', right: u(20), top: u(-13), width: u(5), height: u(16), backgroundColor: PAL.plumLight, borderWidth: 1, borderColor: PAL.ink }} />
        <View style={{ position: 'absolute', right: u(18), top: u(-19), width: u(9), height: u(9), borderRadius: u(5), backgroundColor: L.edge, borderWidth: 1.5, borderColor: PAL.ink }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10), backgroundColor: RADIO_BODY, borderWidth: 2, borderBottomWidth: 4, borderColor: L.edge, borderRadius: u(9), paddingTop: u(call ? 12 : 8), paddingBottom: u(8), paddingLeft: u(12), paddingRight: u(13), boxShadow: `0 0 0 2px ${PAL.ink}, 0 5px 0 1px ${A.black(0.3)}` }}>
          <SignalBars n={L.bars} color={L.edge} />
          <Text style={[font('md', '600', { color: L.ink, ...monoFace('600') }), { flex: 1 }]}>{text}</Text>
        </View>
        {call ? <View style={{ position: 'absolute', left: u(10), top: u(-9), backgroundColor: L.tag, borderRadius: u(5), borderWidth: 1.5, borderColor: PAL.ink, paddingHorizontal: u(6), paddingVertical: u(1) }}><Text style={type.tele('xs', PAL.ink)}>{t('{0} · on air', call)}</Text></View> : null}
      </Animated.View>
    </Animated.View>
  );
}
/** Rising signal bars in the radio's edge colour: the radio, drawn rather than an icon. */
function SignalBars({ n, color }: { n: number; color: string }) {
  return (
    <View accessible={false} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: u(2), height: u(12) }}>
      {Array.from({ length: n }, (_, i) => <View key={i} style={{ width: u(3), height: u(4 + (8 * i) / Math.max(1, n - 1)), backgroundColor: color }} />)}
    </View>
  );
}

/** The red target lock closing on the runner (decision 163). A UI overlay in the danger red, never part of the canvas the
 *  caught grade filters, so it stays red. Reduced motion: it appears already locked. */
function CatchLock() {
  const g = useGameObj(), reduced = useReducedMotion();
  const on = useGame((x) => x.flags.catchPhase === 'lock' || x.flags.catchPhase === 'headline');
  const [b, setB] = useState<LockBox | null>(null);
  useEffect(() => {
    if (!on) { setB(null); return; }
    let raf = 0;
    const tick = () => { setB(g.catchLockBox(reduced)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on, reduced, g]);
  return b ? <LockBoxView b={b} /> : null;
}
/** The lock's picture: four brackets in the danger red, nothing written on the scene (the label is for screen readers). The
 *  box is on the world, so it is in screen points already. */
export function LockBoxView({ b }: { b: LockBox }) {
  const corner = (sx: number, sy: number) => ({ position: 'absolute', width: b.arm, height: b.arm, [sx < 0 ? 'left' : 'right']: 0, [sy < 0 ? 'top' : 'bottom']: 0, borderColor: T.danger, [sx < 0 ? 'borderLeftWidth' : 'borderRightWidth']: 2, [sy < 0 ? 'borderTopWidth' : 'borderBottomWidth']: 2, ...(DOLL_FX ? { borderWidth: 0, [sx < 0 ? 'borderLeftWidth' : 'borderRightWidth']: 5, [sy < 0 ? 'borderTopWidth' : 'borderBottomWidth']: 5, borderRadius: 9 } : null) }) as const;
  return (
    <View pointerEvents="none" accessible accessibilityLabel={b.label} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <View style={{ position: 'absolute', left: b.x - b.R, top: b.y - b.R, width: b.R * 2, height: b.R * 2 }}>
        {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => <View key={`${sx}${sy}`} style={corner(sx, sy)} />)}
      </View>
    </View>
  );
}

/** The arrival card: the district's neon is the crest, the rule, the clock and the glow; the name itself stays ink on a dark card (Harbor and
 *  Campus colours are too light to read as text over a bright street). */
export const LOC_CARD = { text: T.ink, bg: T.base, pad: 10, radius: 10 };

/** The slot under the status bar: one thing at a time stands there (overlay audit, 4 and 5). `LANE`: a line's height and the gap
 *  between two, so the radio flash can stand clear under both. */
const LANE = { h: 30, gap: 5, top: 8 } as const, HEAD_H = 56, SCOUT_H = 56;

export function Effects({ h, hud }: { h: number; hud: number }) {
  const e = useGame((g) => ({ ...g.flags, film: g.film(), fx: g.fx, loc: g.loccard, beat: g.beat, day: g.dayCard, scout: g.droneLeft() !== null, alertbar: g.alertbar, flash: g.flash }));
  const reduced = useReducedMotion();
  const alarm = useWhile(DOLL_FX ? e.alertbar : 0, 2600);
  // The scout drone's strip has the first place under the bar while it flies.
  const slot = hud + u(LANE.top + (e.scout ? SCOUT_H : 0));
  const bars = e.film || e.endKind === 'caught' || e.cinebars ? BARS : 0;
  return (
    <View pointerEvents="none" style={fill}>
      {e.starving && !e.ending ? <Animated.View style={[fill, grad(`radial-gradient(110% 80% at 50% 50%, transparent 50%, ${A.starve(0.6)})`), pulseAlt(1700)]} /> : null}
      {e.fx ? <Fx key={e.fx.id} kind={e.fx.kind} /> : null}
      {/* A scene opens with its bars in place; they slide away when it is over, and slide in where a scene grows out of play (a catch). */}
      {(['top', 'bottom'] as const).map((side) => <View key={side} style={{ position: 'absolute', left: 0, right: 0, [side]: 0, height: u(h * bars), backgroundColor: DOLL_FX ? PAL.ink : RAW.black, transitionProperty: 'height', transitionDuration: e.film ? 0 : 600 } as never} />)}
      {e.loc ? (
        <Animated.View key={e.loc.id} style={[{ position: 'absolute', left: u(18), bottom: u(h * 0.11 + 16), gap: u(2), padding: u(LOC_CARD.pad), borderRadius: u(LOC_CARD.radius), backgroundColor: LOC_CARD.bg }, DOLL_FX ? { ...director(), paddingHorizontal: u(14) } : null, loc]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(7) }}>{DOLL_FX ? null : <View style={{ width: u(14), height: u(2), backgroundColor: e.loc.color }} />}<Text style={DOLL_FX ? word('md', '700', { color: readable(e.loc.color) }) : type.tele('sm', readable(e.loc.color))}>{e.loc.small}</Text></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
            <Crest icon={e.loc.crest} color={e.loc.color} />
            <Text style={DOLL_FX ? type.display('d1') : font('d1', '900', { letterSpacing: u(0.6), color: LOC_CARD.text, textShadowColor: e.loc.color, textShadowRadius: u(14), textShadowOffset: { width: 0, height: 0 } })}>{e.loc.title}</Text>
          </View>
          <Text style={DOLL_FX ? type.body('md') : font('md', '600', { color: RAW.xc9d0ea, textShadowColor: RAW.black, textShadowRadius: u(8), textShadowOffset: { width: 0, height: u(2) } })}>{e.loc.sub}</Text>
        </Animated.View>
      ) : null}
      <RadioFlash top={Math.max(u(h * 0.2), slot + u(LANE.h * 2 + LANE.gap + 26))} />
      <CatchLock />
      {e.day && !alarm ? <DayCardView key={e.day.id} d={e.day} hud={hud} /> : null}
      {e.beat && !alarm && !(e.beat.kind === 'caughtby' && e.catchPhase !== 'headline') && !(e.beat.kind === 'win' && !e.word) ? e.beat.big ? <BeatCard key={e.beat.id} b={e.beat} h={h} hud={hud} /> : <Headline key={e.beat.id} b={e.beat} top={slot} /> : null}
      {e.ending ? null : <LaneView top={slot} />}
      {e.alertbar ? (
        <Animated.View key={e.alertbar} style={[{ position: 'absolute', top: hud + u(8), alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: u(12), opacity: 0 }, reduced ? spottedStill : spotted]}>
          {DOLL_FX ? <AlarmSign><Slam text={t('Spotted! Run!')} meaning="neutral" size={26} spacing={1} /></AlarmSign> : <>
            <Icon e="alert" size="xxl" color={T.danger} weight={2.2} />
            <Slam text={t('Spotted! Run!')} meaning={beatMeaning('spotted')} size={30} spacing={2} />
          </>}
        </Animated.View>
      ) : null}
      {e.flash ? <Animated.View key={e.flash} style={[fill, { backgroundColor: RAW.white, opacity: 0 }, flash]} /> : null}
    </View>
  );
}

const FX_MS: Record<string, number> = { spot: 900, gold: 1100, data: 1100, joker: 800, hack: 800, white: 1000 };
function Fx({ kind }: { kind: string }) {
  if (useReducedMotion()) return null;
  if (DOLL_FX) return <DollFlash kind={kind} ms={FX_MS[kind] ?? 900} />;
  if (kind === 'ping') return <Animated.View style={[fill, { alignItems: 'center', justifyContent: 'center', opacity: 0 }, fxRing]}><View style={{ width: '62%', aspectRatio: 1, borderRadius: 9999, borderWidth: 10, borderColor: T.ink }} /></Animated.View>;
  const bg = {
    spot: `radial-gradient(120% 90% at 50% 50%, transparent 45%, ${A.danger(0.55)})`,
    gold: `radial-gradient(80% 60% at 50% 45%, ${A.amber(0.45)}, transparent 70%)`,
    good: `radial-gradient(120% 90% at 50% 50%, transparent 55%, ${A.mint(0.4)})`,
    data: `radial-gradient(80% 60% at 50% 45%, ${A.cyan(0.42)}, transparent 70%)`,
    joker: `radial-gradient(100% 80% at 50% 50%, transparent 40%, ${A.joker(0.5)})`,
    hack: `radial-gradient(100% 80% at 50% 50%, transparent 40%, ${A.joker(0.5)})`,
  }[kind];
  const ms = FX_MS[kind] ?? 900;
  return <Animated.View style={[fill, { opacity: 0 }, kind === 'white' ? { backgroundColor: RAW.white } : grad(bg ?? 'none'), fxPulse(ms)]} />;
}

/** Tells the camera and the action pills what the thing in the slot covers, and that it is free again once it has gone. */
function useSlot(top: number) {
  const g = useGameObj();
  useEffect(() => () => { g.slotBox = null; }, [g]);
  return (e: { nativeEvent: { layout: { width: number; height: number } } }) => {
    const { width: w, height } = e.nativeEvent.layout, was = g.slotBox?.top === top ? g.slotBox : null;
    g.slotBox = { w: Math.max(was?.w ?? 0, w), top, bottom: Math.max(was?.bottom ?? 0, top + height) };
  };
}
/** The message lane (lane.ts): one or two short lines, never wrapped. Danger is a red line on top; good news a dark one. */
function LaneView({ top }: { top: number }) {
  const lines = useGame((g) => (g.started ? g.lane.lines : [])), reduced = useReducedMotion();
  if (!lines.length) return null;
  return <LaneLines lines={lines} top={top} reduced={reduced} />;
}
function LaneLines({ lines, top, reduced }: { lines: LaneLine[]; top: number; reduced: boolean }) {
  const slot = useSlot(top);
  return (
    <View accessibilityLiveRegion="polite" onLayout={slot} style={{ position: 'absolute', top, alignSelf: 'center', maxWidth: '96%', alignItems: 'center', gap: u(LANE.gap) }}>
      {lines.map((l) => {
        const tone = POP_TONE[l.tone], ink = l.danger ? RAW.white : tone;
        return (
          <Animated.View key={l.id} style={[{ height: u(LANE.h), maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: u(7), paddingHorizontal: u(13), borderRadius: u(LANE.h / 2), backgroundColor: l.danger ? T.dangerDeep : T.bg, boxShadow: shadow.hud }, reduced ? null : slideIn]}>
            {l.icon ? <Icon e={l.icon} size="sm" color={ink} weight={2.2} /> : null}
            <Text numberOfLines={1} style={font('base', '800', { color: ink, flexShrink: 1, letterSpacing: u(0.4) })}>{l.n > 1 ? `${l.text} ×${l.n}` : l.text}</Text>
          </Animated.View>
        );
      })}
    </View>
  );
}
/** A headline in the same slot: one line, no taller than a thumb. Its second line stands beside it where the screen is wide;
 *  an escape and a speedhunt (slamPlan.ts twoLines) stay longer and keep it under the title. */
function Headline({ b, top }: { b: Beat; top: number }) {
  const slot = useSlot(top), wide = useViewport().width >= 700, color = T[MEANING_TOKEN[b.meaning]], under = twoLines(b.kind);
  // An escape says its grade and XP too: nothing repeats them beside it (chase audit).
  const words = under ? [b.kicker, b.sub].filter(Boolean).join(' · ') : b.sub;
  const sub = words ? <Text numberOfLines={1} style={font('md', '700', { color: T.ink, flexShrink: 1 })}>{words}</Text> : null;
  // Set for the English word; a longer one shrinks so it stays on one line at 360 points.
  const size = Math.min(28, Math.round(28 * 15 / Math.max(15, b.title.length + (b.pips ? 7 : 0))));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top, alignItems: 'center', opacity: 0 }, headIn(headMs(b))]}>
      <View onLayout={slot} accessibilityLabel={words ? `${b.title}. ${words}` : b.title} style={[{ minHeight: u(under ? 64 : HEAD_H - 8), maxWidth: '96%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: u(18), borderRadius: u(r.md), backgroundColor: T.bg, borderWidth: 2, borderColor: b.meaning === 'danger' ? T.danger : T.bg, boxShadow: shadow.hud }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(12) }}>
          <Slam text={b.title} meaning={b.meaning} size={size} spacing={0.5} />
          {b.pips ? <View style={{ marginTop: u(-6) }}><Pips n={b.pips.n} of={b.pips.of} color={color} /></View> : null}
          {wide && !under ? sub : null}
        </View>
        {under ? sub : null}
      </View>
    </Animated.View>
  );
}

const BEAT_SIZE: Record<string, { size: number; spacing: number }> = { day: { size: 46, spacing: 5.5 }, win: { size: 58, spacing: 3.5 }, collapse: { size: 50, spacing: 4 }, caughtby: { size: 52, spacing: 1 }, rival: { size: 40, spacing: 1 } };
/** Progress as marks: done ones solid, the one just earned glowing, the rest hollow. */
function Pips({ n, of, color }: { n: number; of: number; color: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: u(8), marginTop: u(6) }}>
      {Array.from({ length: of }, (_, i) => (
        <View key={i} style={[{ width: u(22), height: u(6), borderRadius: u(3), borderWidth: 1, borderColor: i < n ? color : A.white(0.6), backgroundColor: i < n ? color : A.void(0.65) }, i === n - 1 ? { boxShadow: DOLL_FX ? undefined : `0 0 12px ${color}` } : null, DOLL_FX ? stud(i < n, i === n - 1, color) : null]} />
      ))}
    </View>
  );
}
/** Where an ending's word stands: over whoever or whatever the film shows in the middle, never on it. On a phone held sideways there is no room over it, so the word goes beside it. */
const wordTop = (h: number, share: number, tall: number) => Math.max(h * 0.11, Math.min(h * share, h * 0.5 - tall));
const beside = (h: number) => (h < 500 ? ({ justifyContent: 'flex-start', paddingLeft: u(40) } as const) : null);
/** Letters of ESCAPED, CAUGHT and COLLAPSED. */
const END_LETTERS: Partial<Record<Beat['kind'], number>> = { win: 7, caughtby: 6, collapse: 9 };
function BeatCard({ b, h, hud }: { b: Beat; h: number; hud: number }) {
  const st = BEAT_SIZE[b.kind] ?? { size: 46, spacing: 1 };
  const color = T[MEANING_TOKEN[b.meaning]];
  const stay = b.kind === 'win' || b.kind === 'collapse' || b.kind === 'caughtby';
  // The sizes are set for the English word; a longer one (ENTKOMMEN) shrinks to the same width.
  const fit = Math.min(1, (END_LETTERS[b.kind] ?? b.title.length) / b.title.length);
  const title = <Slam text={b.title} meaning={b.meaning} size={Math.round(st.size * fit)} spacing={st.spacing * fit} />;
  const kicker = <Text style={[DOLL_FX ? font('md', '700', { color: T.ink2 }) : font('sm', '800', { color: T.ink2, ...monoFace('800'), letterSpacing: u(2.75), textTransform: 'uppercase', textShadowColor: RAW.black, textShadowRadius: u(8) }), DOLL_FX && b.kind === 'caughtby' ? stickerText(12, T.ink2) : null]}>{b.kicker}</Text>;
  if (b.kind === 'caughtby') {
    return (
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: u(wordTop(h, 0.2, 268)), flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: u(14), opacity: 0 }, beside(h), beatStay]}>
        {b.hunter ? <Portrait look="hunter" app={b.hunter.app as Appearance} nemesis={b.hunter.nemesis} w={96} h={118} radius={r.sm} ring={DOLL_FX ? `0 0 0 3px ${T.coral}` : `0 0 0 2px ${T.coral}, 0 0 40px ${T.coral}88`} /> : null}
        <View>{kicker}{title}<Text style={[font('xl', '800'), DOLL_FX ? stickerText(20, T.ink) : null]}>{b.sub}</Text></View>
      </Animated.View>
    );
  }
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: u(b.kind === 'win' ? wordTop(h, 0.24, 245) : Math.max(h * 0.24, hud / uiScale() + 12)), alignItems: 'center', gap: u(2), opacity: 0 }, b.kind === 'win' && h < 500 ? { alignItems: 'flex-start', paddingLeft: u(40) } : null, stay ? beatStay : beatAnim]}>
      <View style={DOLL_FX ? board() : { alignItems: 'center', gap: u(2) }}>
        {kicker}{title}
        {b.pips ? <Pips n={b.pips.n} of={b.pips.of} color={color} /> : null}
      {b.sub ? <Text style={[font('md', '600', { color: RAW.xe3e8ff, paddingHorizontal: u(20), textAlign: 'center', textShadowColor: RAW.black, textShadowRadius: u(10) }), DOLL_FX ? { paddingHorizontal: 0, marginTop: u(6), textShadowRadius: 0 } : null]}>{b.sub}</Text> : null}
      </View>
    </Animated.View>
  );
}

/** The new-day card (QA round 4): DAY x/x as the big headline, the days survived as pips. Once that has faded, the
 *  day's goals take its place on a dark plate and land one after another: one plate at a time keeps the runner in view.
 *  It sits right under the HUD (`hud`: its bottom edge, in screen points) and tells the camera and the action pills what it covers. */
function DayCardView({ d, hud }: { d: DayCard; hud: number }) {
  const top = hud + u(LANE.top), reach = useSlot(top);
  const meaning = beatMeaning('day'), color = T[MEANING_TOKEN[meaning]];
  const last = !d.pips;
  const slot = { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center', opacity: 0 } as const;
  return (
    <View accessibilityLabel={`${d.title}. ${d.goals.join('. ')}`} style={{ position: 'absolute', left: 0, right: 0, top }}>
      <Animated.View style={[slot, dayIn(DAY_HEAD_MS)]}><View onLayout={reach} style={DOLL_FX ? board() : { alignItems: 'center', gap: u(2) }}>
        {DOLL_FX ? null : <Text style={font('sm', '800', { color: T.ink2, ...monoFace('800'), letterSpacing: u(2.75), textTransform: 'uppercase', textShadowColor: RAW.black, textShadowRadius: u(8) })}>{d.kicker}</Text>}
        <Slam text={d.title} meaning={meaning} size={46} spacing={DOLL_FX ? 1 : 5.5} />
        {d.pips && !DOLL_FX ? <Pips n={d.pips.n} of={d.pips.of} color={color} /> : null}
      </View></Animated.View>
      <Animated.View style={[slot, goalsIn(DAY_GOALS_MS, DAY_HEAD_MS)]}><View onLayout={reach} style={[{ paddingVertical: u(10), paddingHorizontal: u(16), gap: u(6), borderRadius: u(r.md), borderWidth: 1, borderColor: last ? `${T.mint}66` : A.white(0.18), borderLeftWidth: 3, borderLeftColor: last ? T.mint : T.cyan, maxWidth: '90%' }, DOLL_FX ? director() : grad(`linear-gradient(135deg, ${last ? A.mint(0.16) : A.cyan(0.12)}, ${A.sheet(0.92)} 60%)`)]}>
        <Text style={DOLL_FX ? type.title('lg') : type.tele('xs', last ? T.mint : T.cyan)}>{last ? t('The way out') : t('Today')}</Text>
        {d.goals.map((g, i) => (
          <Animated.View key={i} style={[{ flexDirection: 'row', alignItems: 'center', gap: u(10), opacity: 0 }, binShort(DAY_HEAD_MS + 150 + i * 180)]}>
            <View style={{ width: u(7), height: u(7), backgroundColor: DOLL_FX || last ? T.mint : T.cyan, transform: [{ rotate: '45deg' }] }} />
            <Text style={font('lg', '700', { color: RAW.xe3e8ff })}>{g}</Text>
          </Animated.View>
        ))}
      </View></Animated.View>
    </View>
  );
}
