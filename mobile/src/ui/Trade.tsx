// The fixer's trade (decision 225): you pick which hack to hand over, one reel spins, and only then do you see what you got.
// Game runs it (`g.trade`, game.ts), the sim holds the roll (`s.trade`, sim.ts), fixer.ts has the prizes and the words.
import { useEffect, useState } from 'react';
import { ScrollView, Text, View, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { CITY } from '../../../src/survival/city';
import { EYES, PRIZE, PRIZES, TRACE, implantsFor, tradeTier } from '../../../src/survival/fixer';
import { t } from '../../../src/survival/i18n';
import { JOKER_DEFS, type Joker } from '../../../src/survival/jokers';
import { RARITY, type Rarity } from '../../../src/survival/rpg';
import { jokerWait, tradeShard } from '../../../src/survival/sim';
import { TRADE_SPIN_MS, TRADE_TRACE_MS } from '../game/game';
import { EASE_SNAP, blink, blinkAt, fadeIn, flashAt, kick, landPop, lvlRays, lvlRing, popChip, reelSpin, rise, slam } from './anim';
import { Confetti, MarqueeRim, porthole, stickerText, Searchlights } from './dollhouseFx';
import { dialog, FocusLevel, Press, nav } from './focus';
import { hudKey, token, well } from './hudLook';
import { Icon } from './Icon';
import { Btn, CloseBtn } from './kit';
import { RARITY_INK, RARITY_TONE, ReelEdges } from './Rewards';
import { A, DOLL, DP, font, grad, mix, panel, r, T, type, u, word } from './theme';
import { useGame, useGameObj } from './useGame';

const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;
/** The reel's window, the hack you hold out beside it, and how many icons roll past. */
const REEL = 104, GIVE = 64, REEL_N = 24;
/** On a short phone both shrink, so the hacks get the room. */
const TIGHT = 620, REEL_TIGHT = 78, GIVE_TIGHT = 50;
/** Below this height with room beside it, the reel stands left of the hacks (a phone on its side). */
const SHORT = 560;
const DUD_TONE = T.muted;

/** The trade screen: the hack you hold out and the reel on top, the choice or the result under it. Both keep their size
 *  from the first tap to the last, so nothing jumps while it spins. */
export function Trade({ maxWidth, width, height }: { maxWidth: number; width: number; height: number }) {
  const g = useGameObj();
  const reduced = useReducedMotion();
  const [low, setLow] = useState(0);
  // While it spins the reel is all there is: it glides to the middle of the panel and grows, then steps back for the prize.
  const [box, setBox] = useState({ w: 0, h: 0 }), [at, setAt] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const x = useGame((q) => {
    const tr = q.trade, roll = q.s.trade;
    if (!tr || !roll) return null;
    const gave = roll.gave ?? q.s.jokers[tr.sel], done = tr.phase === 'done' && !!roll.prize, c = done && roll.prize === 'shard' ? tradeShard(q.s) : undefined;
    return {
      id: tr.id, phase: tr.phase, sel: tr.sel, gave, prize: roll.prize, got: roll.got, traced: !!roll.traced, tier: tradeTier(roll), two: roll.prize === 'implant' && implantsFor(roll.gave) > 1,
      hand: roll.prize ? [] : q.s.jokers.map((j) => ({ j, wait: jokerWait(q.s, j) })), where: c ? CITY[c.d].name : '', photo: q.s.runner.look === 'hacker',
    };
  });
  // The ring starts over with each step: the hacks, the reel, the button under the prize.
  useEffect(() => { if (x) nav.refocus(); }, [x?.phase]);
  if (!x || !x.gave) return null;
  const pick = x.phase === 'pick', spin = x.phase === 'spin', done = x.phase === 'done', prize = x.prize ? PRIZE[x.prize] : null;
  const tier = Math.max(0, x.tier) as Rarity, tone = !done ? T.amber : x.tier < 0 ? DUD_TONE : tier ? RARITY_TONE[tier] : T.mint;
  const icon = x.got ? JOKER_DEFS[x.got].icon : prize?.icon ?? 'ask';
  const says = pick ? EYES[JOKER_DEFS[x.gave].rarity] : done ? prize!.says : '…';
  const side = height < SHORT && width > 640, tight = !side && height < TIGHT, R = tight ? REEL_TIGHT : REEL, art = Math.round(R * 0.54);
  const mid = spin && !reduced && box.h && at.h ? { x: box.w / 2 - at.x - at.w / 2, y: (box.h - at.h) / 2 - at.y } : { x: 0, y: 0 };
  const stage = (
    <Animated.View onLayout={(e) => { const l = e.nativeEvent.layout; if (pick) setAt({ x: l.x + (side ? u(14) : 0), y: l.y + (side ? u(14) : 0), w: l.width, h: l.height }); }}
      style={[{ zIndex: 1, alignItems: 'center', justifyContent: 'center', gap: u(12), transform: [{ translateX: mid.x }, { translateY: mid.y }, { scale: spin && !reduced ? 1.28 : 1 }], transitionProperty: 'transform', transitionDuration: spin ? 420 : 300, transitionTimingFunction: EASE_SNAP } as never, side ? { width: u(270) } : null]}>
      <View style={{ height: u(R + (tight ? 14 : 26)), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: u(14) }}>
        <Given j={x.gave} gone={!pick} size={tight ? GIVE_TIGHT : GIVE} />
        <Icon e="chevR" size="xl" color={pick ? T.pick : T.faint} weight={2.6} />
        <View style={{ width: u(R), height: u(R), alignItems: 'center', justifyContent: 'center' }}>
          {done && x.tier >= 1 && !reduced ? <Rays key={`y${x.id}`} tone={tone} big={x.tier >= 2} size={R} /> : null}
          {done && x.tier >= 2 ? <MarqueeRim key={`m${x.id}`} tone={tone} size={R} legendary={x.tier > 2} at={reduced ? undefined : 40} /> : null}
          {spin ? <Reel key={`r${x.id}`} id={x.id} gave={x.gave} last={icon} size={R} art={art} />
            : <View style={[window_(R, tone, done && x.tier >= 1), { alignItems: 'center', justifyContent: 'center' }]}>
                {done ? (
                  <Animated.View key="p" style={reduced ? null : landPop}><Icon e={icon} size={art} color={tone} weight={2} /></Animated.View>
                ) : <Animated.View key="q" style={reduced ? null : blink(1500, 0.45)}><Text style={DOLL ? [type.display('d2'), stickerText(36, T.amber)] : [type.display('d2'), { color: T.amber }]}>?</Text></Animated.View>}
                {done && !reduced ? <Animated.View key="f" pointerEvents="none" style={[fill, { backgroundColor: mix(tone, DP.cream, 0.5) }, flashAt(0, 420, x.tier >= 2 ? 0.95 : x.tier < 0 ? 0.25 : 0.6)]} /> : null}
              </View>}
          {done && !reduced && x.tier >= 0 ? <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: u(R), height: u(R), borderRadius: u(R / 2), borderWidth: u(4), borderColor: tone }, lvlRing(0, 800)]} /> : null}
          {done && !reduced && x.tier >= 1 ? <View pointerEvents="none" style={[fill, { alignItems: 'center', justifyContent: 'center' }]}><Confetti tones={x.tier > 2 ? [T.amber, DP.cream, T.magenta, T.mint] : [tone, DP.cream, T.amber]} k={0.45 + 0.2 * x.tier} n={6 + x.tier * 6} /></View> : null}
        </View>
      </View>
      <Says key={`${x.phase}${says}`} text={says} dots={spin && !reduced} />
    </Animated.View>
  );
  const head = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
      <View style={{ flex: 1, gap: u(3), minWidth: 0 }}>
        <Text accessibilityRole="header" numberOfLines={1} style={type.title('xl')}>{pick ? t('The fixer: pick a hack') : done ? t('You get') : t('What do you get?')}</Text>
      </View>
      {pick ? <CloseBtn label={t('Keep your hacks')} pad="b" onPress={() => g.closeTrade()} /> : null}
    </View>
  );
  const lower = pick ? (
    <View style={{ gap: u(10), flexShrink: 1 }} onLayout={(e) => setLow(e.nativeEvent.layout.height)}>
      {/* A full deck on a small phone scrolls; the button under it always shows. */}
      <ScrollView style={{ flexGrow: 0, flexShrink: 1, marginHorizontal: u(-6) }} contentContainerStyle={{ gap: u(10), paddingHorizontal: u(6), paddingVertical: u(3) }} showsVerticalScrollIndicator={false}>
      <Hand hand={x.hand} sel={x.sel} per={side ? 5 : 3} />
      <View style={[{ minHeight: u(58), justifyContent: 'center', gap: u(3), paddingVertical: u(9), paddingHorizontal: u(12) }, well()]}>
        <Text style={type.label('base')}>{JOKER_DEFS[x.gave].name}</Text>
        <Text style={type.body('md')}>{JOKER_DEFS[x.gave].text}</Text>
      </View>
      </ScrollView>
      <Risk text={t('1 in 3: they trace it and ping you in {0} min', TRACE.ping)} tone={T.dangerSoft} icon="ping" />
      <Btn tier="primary" size="lg" sound="none" onPress={() => g.nextTrade()}>{t('Trade {0}', JOKER_DEFS[x.gave].name)}</Btn>
    </View>
  ) : (
    <View style={{ minHeight: low, gap: u(10), justifyContent: 'space-between' }}>
      {done ? (
        <>
          <Animated.View key={`d${x.id}`} style={[{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: u(6) }, reduced ? null : rise(260)]}>
            {x.got ? <Text style={font('md', '700', { color: RARITY_INK[tier] })}>{RARITY[tier].name}</Text> : null}
            <Text style={[type.display('xxl'), { textAlign: 'center', color: x.tier < 0 ? T.ink2 : T.ink }]}>{x.got ? JOKER_DEFS[x.got].name : x.two ? t('Two prototype implants') : prize!.name}</Text>
            <Text style={[type.body('base'), { textAlign: 'center', maxWidth: u(300) }]}>{x.got ? JOKER_DEFS[x.got].text : x.where ? t('In {0}, marked on your map.', x.where) : x.two ? t('Pick two now, epic or better.') : x.prize === 'slate' && x.photo ? t('Every wanted star is gone.') : prize!.text}</Text>
          </Animated.View>
          {x.traced ? <Risk key="t" text={t('The hack was still live. Ping in {0} min', TRACE.ping)} tone={T.danger} icon="ping" hot={reduced ? 0 : TRADE_TRACE_MS} />
            : <Risk key="t" text={t('Nobody traced it')} tone={T.mint} icon="shield" />}
          <Btn tier="primary" size="lg" sound="none" autoFocus onPress={() => g.nextTrade()}>{x.tier < 0 ? t('Tough luck') : t('Take it')}</Btn>
        </>
      ) : null}
    </View>
  );
  return (
    <Animated.View key={`t${x.id}`} style={[fill, { justifyContent: 'center', alignItems: 'center', padding: u(10) }, DOLL ? { backgroundColor: A.void(0.8) } : grad(`radial-gradient(90% 60% at 50% 38%, ${mix(DP.ink, tone, done ? 0.4 : 0.22)}cc, ${A.void(0.9)} 72%)`), fadeIn(160)]}>
      <FocusLevel.Provider value={2}>
        <Animated.View onLayout={(e) => { if (pick) setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }); }} {...dialog(t('The fixer: pick a hack'))} style={[panel, { width: '100%', maxWidth: u(side ? Math.min(width, 820) : maxWidth), maxHeight: u(height), padding: u(14), gap: u(12), overflow: 'hidden' }, done && !reduced && x.tier >= 0 ? kick(0) : null]}>
          {side ? <View style={{ flexDirection: 'row', gap: u(16), alignItems: 'center', flexShrink: 1 }}><View style={{ gap: u(8) }}>{head}{stage}</View><View style={{ flex: 1, maxHeight: '100%' }}>{lower}</View></View> : <>{head}{stage}{lower}</>}
          {spin ? <Press accessibilityRole="button" accessibilityLabel={t('Stop the reel')} autoFocus noRing sound="none" onPress={() => g.nextTrade()} style={[fill, { zIndex: 2, cursor: 'pointer' } as never]} /> : null}
        </Animated.View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}

/** The round window the reel turns in. */
const window_ = (size: number, tone: string, lit = false): ViewStyle => ({
  width: u(size), height: u(size), borderRadius: u(size / 2), overflow: 'hidden', backgroundColor: `${tone}14`, borderWidth: 2, borderColor: `${tone}aa`, boxShadow: `0 0 ${lit ? 30 : 10}px ${tone}77, 0 8px 18px ${A.black(0.4)}`,
  ...(DOLL ? porthole(tone) : null),
} as ViewStyle);

/** The hack you hold out: once it's gone, only its empty slot stays. */
function Given({ j, gone, size }: { j: Joker; gone: boolean; size: number }) {
  const d = JOKER_DEFS[j], tone = RARITY_TONE[d.rarity];
  if (gone) return <View style={{ width: u(size), height: u(size), borderRadius: u(size / 2), borderWidth: 2, borderStyle: 'dashed', borderColor: T.line, alignItems: 'center', justifyContent: 'center', opacity: 0.7 }}><Icon e={d.icon} size="xl" color={T.faint} style={{ opacity: 0.35 }} /></View>;
  return (
    <Animated.View key={j} style={[DOLL ? token(size, tone) : { width: u(size), height: u(size), borderRadius: u(size / 2), alignItems: 'center', justifyContent: 'center', backgroundColor: `${tone}22`, borderWidth: 2, borderColor: tone }, popChip]}>
      <Icon e={d.icon} size="xxl" color={tone} />
    </Animated.View>
  );
}

/** The reel: your hack rolls away first, then everything a trade can bring flies past, all in one colour, so nothing gives
 *  the prize away before it stops. */
function Reel({ id, gave, last, size, art }: { id: number; gave: Joker; last: string; size: number; art: number }) {
  const cell = u(size) - (DOLL ? u(3) : 2) * 2;
  const all = PRIZES.map((p) => PRIZE[p].icon);
  const icons = [JOKER_DEFS[gave].icon, ...Array.from({ length: REEL_N - 2 }, (_, k) => all[(k * 5 + id + Math.floor(k / all.length)) % all.length]), last];
  if (icons[REEL_N - 2] === last) icons[REEL_N - 2] = all[(all.indexOf(last) + 1) % all.length];
  return (
    <View accessible accessibilityLabel={t('The reel spins')} style={window_(size, T.amber)}>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0 }, reelSpin(cell * (REEL_N - 1), TRADE_SPIN_MS)]}>
        {icons.map((e, n) => <View key={n} style={{ height: cell, alignItems: 'center', justifyContent: 'center' }}><Icon e={e} size={art} color={T.amber} weight={2} /></View>)}
      </Animated.View>
      <ReelEdges />
    </View>
  );
}

/** Light fanning out behind a good prize. */
const Rays = ({ tone, big, size }: { tone: string; big: boolean; size: number }) => {
  if (DOLL) return <View pointerEvents="none" style={[fill, { alignItems: 'center', justifyContent: 'center', overflow: 'visible' }]}><Searchlights up S={size * (big ? 3.4 : 2.6)} H={size * (big ? 3.4 : 2.6)} tone={tone} on={DP.plum} k={0.28} /></View>;
  const S = big ? 460 : 320, mask = 'radial-gradient(circle, black 22%, transparent 68%)';
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: u((size - S) / 2), top: u((size - S) / 2), width: u(S), height: u(S), borderRadius: u(S / 2), maskImage: mask, WebkitMaskImage: mask } as never, grad(`repeating-conic-gradient(from 0deg, ${tone}${big ? '66' : '3a'} 0deg 11deg, transparent 11deg 30deg)`), lvlRays(big ? 2600 : 1600)]} />;
};

/** What the fixer says: a cream card with the fixer's magenta foot, like speech on the street. */
function Says({ text, dots }: { text: string; dots: boolean }) {
  return (
    <Animated.View style={[{ minHeight: u(36), minWidth: u(64), maxWidth: u(300), paddingVertical: u(7), paddingHorizontal: u(14), borderRadius: u(DOLL ? r.md : 14), alignItems: 'center', justifyContent: 'center', backgroundColor: DOLL ? DP.cream : T.wellHi, borderWidth: DOLL ? 0 : 2, borderColor: DOLL ? DP.ink : `${T.magenta}66`, boxShadow: `0 ${u(4)}px 0 ${T.magenta}` } as never, fadeIn(140)]}>
      {dots ? <View style={{ flexDirection: 'row', gap: u(5) }}>{[0, 160, 320].map((d) => <Animated.View key={d} style={[{ width: u(7), height: u(7), borderRadius: u(4), backgroundColor: DOLL ? DP.ink : T.ink }, blinkAt(900, d)]} />)}</View>
        : <Text style={word('base', '700', { color: DOLL ? DP.ink : T.ink, textAlign: 'center' })}>{text}</Text>}
    </Animated.View>
  );
}

/** One line about the trace: the odds before, what happened after (`hot`: slams in this much later, in red). */
function Risk({ text, tone, icon, hot }: { text: string; tone: string; icon: string; hot?: number }) {
  return (
    <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: u(7), minHeight: u(30), paddingVertical: u(6), paddingHorizontal: u(12), borderRadius: u(r.sm) },
      hot === undefined ? null : { backgroundColor: `${tone}2e`, borderWidth: 2, borderColor: tone }, hot ? slam(hot) : null]}>
      <Icon e={icon} size="md" color={tone} weight={2.2} />
      <Text style={font('md', '700', { color: hot === undefined ? tone : T.ink, flexShrink: 1 })}>{text}</Text>
    </Animated.View>
  );
}

/** The hacks on your deck, `per` to a row. One that still runs or recharges stays yours. */
function Hand({ hand, sel, per }: { hand: { j: Joker; wait: number }[]; sel: number; per: number }) {
  const g = useGameObj(), rows: { j: Joker; wait: number }[][] = [];
  for (let i = 0; i < hand.length; i += per) rows.push(hand.slice(i, i + per));
  return (
    <View style={{ gap: u(8) }}>
      {rows.map((row, y) => (
        <View key={y} style={{ flexDirection: 'row', gap: u(8), justifyContent: 'center' }}>
          {row.map(({ j, wait }, n) => {
            const i = y * per + n, on = i === sel, d = JOKER_DEFS[j], tone = RARITY_TONE[d.rarity];
            return (
              <Press key={i} accessibilityRole="button" accessibilityLabel={`${RARITY[d.rarity].name} ${d.name}: ${d.text}`} accessibilityState={{ selected: on, disabled: wait > 0 }} autoFocus={on} disabled={wait > 0} sound="none"
                onPress={() => g.selectTrade(i)} onFocusPad={() => g.selectTrade(i)} padPress={() => { g.selectTrade(i); g.nextTrade(); }}
                style={(st) => [{ cursor: 'pointer' } as never, { flex: 1, maxWidth: u(150), flexDirection: 'column', alignItems: 'center', gap: u(3), paddingVertical: u(9), paddingHorizontal: u(4), borderRadius: u(r.sm), borderWidth: 1, borderColor: on ? T.pick : T.line, backgroundColor: on ? `${T.pick}14` : T.wellHi, opacity: wait ? 0.45 : 1 },
                  DOLL ? hudKey({ hov: !!(st as { hovered?: boolean }).hovered, down: st.pressed, tone: on ? T.pick : undefined }) : null]}>
                <Icon e={wait ? 'battery' : d.icon} size="xl" color={on ? T.pick : tone} />
                <Text numberOfLines={1} style={word('sm', '800', { textAlign: 'center' })}>{d.name}</Text>
                <Text style={font('sm', '600', { color: RARITY_INK[d.rarity] })}>{RARITY[d.rarity].name}</Text>
              </Press>
            );
          })}
        </View>
      ))}
    </View>
  );
}
