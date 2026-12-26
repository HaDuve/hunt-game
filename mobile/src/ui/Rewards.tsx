// The reward layer on screen (decision 170): the XP strip under the needs, pops that float up from where something was
// earned, the level-up screen with your build (decision 171), and the crew's jobs in the log.
import { CAT } from '../../../src/survival/names';
import { DOLL_FX, LevelBurst, LevelCoin, MarqueeRim, porthole, stickerText } from './dollhouseFx';
import { useEffect } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { CONTRACTS, RARITY, ROMAN, isUnique, SET_AT, SKILLS, SKILL_KEYS, TAGS, contractText, luck, offerRank, offerText, setTier, skillMax, skillOffer, skillRank, tagCount, type Rarity, type SkillKey, type Tag } from '../../../src/survival/rpg';
import { useGame, useGameObj } from './useGame';
import { JOKER_DEFS, activeBuffs } from '../../../src/survival/jokers';
/** Minutes left on a timed hack, as the strip shows it: 3h, 45m. */
const fmtLeft = (m: number) => (m >= 60 ? `${Math.round(m / 60)}h` : `${m}m`);
import { A, DOLL, DP, font, glass, grad, keycap, mix, panel, shadow, r, RAW, T, tabular, TOUCH, type, u, wellBox } from './theme';
import { Icon, IconText } from './Icon';
import { Btn, CloseBtn, Pips, Section, SheetHead } from './kit';
import { FocusLevel, Press, nav } from './focus';
import { blink, fadeIn, flashAt, flipIn, kick, lvlNum, lvlRays, lvlRing, neonOn, neonPulse, popChip, popFloat, reelSpin, spark, xpFill } from './anim';
import { LEVEL_BURST_MS, LEVEL_NEXT_MS, LEVEL_REEL_STOPS, LEVEL_SPIN_MS } from '../game/game';

const popFloatIn = fadeIn(160);
import { Info, useHint, type HintBody } from './hint';
import { Fill, well } from './hudLook';
import { CUE_MS, type Pop } from '../game/game';
import { num, t } from '../../../src/survival/i18n';

/** Common, rare, epic, legendary: the game's ink, cyan, magenta and amber. */
export const RARITY_TONE = [T.ink2, T.cyan, T.magenta, T.amber] as const;
const POP_TONE: Record<Pop['tone'], string> = { xp: T.mint, good: T.mint, gold: T.amber, rare: T.cyan, epic: T.magenta, need: T.cyan, bad: T.danger };

/** Numbers and words that float up from where they were earned. Never takes a touch. */
export function Pops() {
  const pops = useGame((g) => (g.started && !g.flags.ending ? g.pops : []));
  const reduced = useReducedMotion();
  if (!pops.length) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {pops.map((p) => (
        <Animated.View key={p.id} style={[{ position: 'absolute', left: u(p.x - 90), top: u(p.y), width: u(180), alignItems: 'center' }, reduced ? null : popFloat(p.ms ?? (p.big ? 1500 : 1100))]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(4), paddingHorizontal: u(p.big ? 9 : 0), paddingVertical: u(p.big ? 3 : 0), borderRadius: u(r.sm), backgroundColor: p.big ? A.void(0.72) : 'transparent', borderWidth: p.big ? 1 : 0, borderColor: `${POP_TONE[p.tone]}${p.ms === CUE_MS.big ? '' : '88'}`, boxShadow: p.ms === CUE_MS.big ? `0 0 12px ${POP_TONE[p.tone]}88` : undefined } as never}>
            {p.icon ? <Icon e={p.icon} size={p.big ? 'sm' : 'sm'} color={POP_TONE[p.tone]} /> : null}
            <Text style={[type.num(p.big ? 'base' : 'lg', '900'), { color: POP_TONE[p.tone], letterSpacing: u(p.big ? 1 : 0), textShadowColor: A.black(0.9), textShadowRadius: u(5), textShadowOffset: { width: 0, height: u(1) } }]}>{p.text}</Text>
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

/** One slim row: level, XP, the cover streak, breath while you sprint, the live score. */
export function RewardStrip() {
  const x = useGame((g) => { const i = g.rewardInfo(); return i && { ...i, k: Math.round(i.k * 50) / 50, breath: Math.round(i.breath * 20) / 20, score: i.score, /* The scout drone has a strip of its own (Scout.tsx). */ buffs: activeBuffs(g.s).filter((b) => b.j !== 'scout').map((b) => ({ j: b.j, left: Math.ceil(b.left / 5) * 5 })) }; });
  if (!x) return null;
  const breathing = x.sprint || x.breath < 1;
  const levelHint: HintBody = { title: t('Level {0}', x.level), icon: 'star', tone: T.mint, text: t('Street XP: slipping past hunters, good chats, new looks, lost chases and shards all pay. Each level installs an implant for this run.') };
  const coverHint: HintBody = { title: t('Cover ×{0}', x.cover), icon: 'hide', tone: T.mint, text: t('Stay in character and risky moves pay more XP: close calls, jack-ins, thefts and shards, up to double at ×5. Anything odd, or a chase, drops it to ×1.') };
  const buffs = x.buffs.map((b) => (
    <Info key={b.j} hint={{ title: JOKER_DEFS[b.j].name, sub: t('{0} left', fmtLeft(b.left)), icon: JOKER_DEFS[b.j].icon, tone: T.amber, text: JOKER_DEFS[b.j].text }} label={t('{0}, {1} left', JOKER_DEFS[b.j].name, fmtLeft(b.left))} style={{ flexDirection: 'row', alignItems: 'center', gap: u(2) }}>
      <Icon e={JOKER_DEFS[b.j].icon} size="xs" color={T.amber} />
      <Text style={[type.num('xs', '800'), tabular, { color: T.amber }]}>{fmtLeft(b.left)}</Text>
    </Info>
  ));
  if (DOLL) return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), height: u(20) }}>
      <Info hint={levelHint} label={t('Level {0}', x.level)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 }}>
        <Animated.View key={x.level} style={[{ zIndex: 1, height: u(19), paddingHorizontal: u(7), justifyContent: 'center', borderRadius: u(7), borderWidth: 1.5, borderColor: T.bg, backgroundColor: x.picks ? T.amber : T.mint, boxShadow: `inset 0 1.5px 0 ${A.white(0.5)}, inset 0 -2px 0 ${A.black(0.2)}` }, popChip, x.picks ? blink(900, 0.55) : null]}>
          <Text style={[type.num('xs', '900'), { color: x.picks ? T.amberInk : T.mintInk }]}>{t('LV {0}', x.level)}</Text>
        </Animated.View>
        <View style={[well(6), { flex: 1, height: u(11), marginLeft: u(-4), padding: u(2), paddingLeft: u(5) }]}><Fill k={x.k} tone={T.mint} /></View>
      </Info>
      {breathing ? (
        <View accessible accessibilityLabel={t('Breath {0} percent', Math.round(x.breath * 100))} style={{ flexDirection: 'row', alignItems: 'center', gap: u(3) }}>
          <Icon e="hop" size="xs" color={x.winded ? T.danger : T.cyan} />
          <View style={[well(6), { width: u(44), height: u(11), padding: u(2) }]}><Fill k={x.breath} tone={x.winded ? T.danger : T.cyan} /></View>
        </View>
      ) : null}
      {buffs}
      <Info hint={coverHint} label={t('Cover streak times {0}', x.cover)} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}>
        <View style={[well(6), { flexDirection: 'row', gap: u(2), padding: u(2.5) }]}>
          {[1, 2, 3, 4, 5].map((i) => <View key={i} style={{ width: u(7), height: u(6), borderRadius: u(2), backgroundColor: i <= x.cover ? (x.cover >= 5 ? T.amber : T.mint) : T.line }} />)}
        </View>
        <Text style={[type.num('sm', '900'), { color: x.cover >= 5 ? T.amber : x.cover > 1 ? T.mint : T.ink2 }]}>{`×${x.cover}`}</Text>
      </Info>
      <Text accessibilityLabel={t('Score {0}', x.score)} style={[type.num('base', '900'), tabular, { minWidth: u(38), textAlign: 'right' }]}>{num(x.score)}</Text>
    </View>
  );
  return (
    <View style={[glass, { flexDirection: 'row', alignItems: 'center', gap: u(8), paddingHorizontal: u(8), height: u(24) }]}>
      <Info hint={levelHint} label={t('Level {0}', x.level)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: u(6), minWidth: 0 }}>
        <Animated.View key={x.level} style={[{ paddingHorizontal: u(5), height: u(16), borderRadius: u(r.xs), justifyContent: 'center', backgroundColor: x.picks ? T.amber : `${T.mint}22`, borderWidth: 1, borderColor: x.picks ? T.amber : `${T.mint}88` }, popChip, x.picks ? blink(900, 0.55) : null]}>
          <Text style={[type.num('xs', '900'), { color: x.picks ? T.amberInk : T.mint }]}>{t('LV {0}', x.level)}</Text>
        </Animated.View>
        <View style={{ flex: 1, height: u(6), borderRadius: u(3), backgroundColor: T.well, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(x.k * 100)}%`, height: '100%', backgroundColor: T.mint, borderRadius: u(3), transitionProperty: 'width', transitionDuration: 260 } as never} />
        </View>
      </Info>
      {breathing ? (
        <View accessible accessibilityLabel={t('Breath {0} percent', Math.round(x.breath * 100))} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}>
          <Icon e="hop" size="xs" color={x.winded ? T.danger : T.cyan} />
          <View style={{ width: u(44), height: u(6), borderRadius: u(3), backgroundColor: T.well, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(x.breath * 100)}%`, height: '100%', backgroundColor: x.winded ? T.danger : T.cyan }} />
          </View>
        </View>
      ) : null}
      {buffs}
      <Info hint={coverHint} label={t('Cover streak times {0}', x.cover)} style={{ flexDirection: 'row', alignItems: 'center', gap: u(5) }}>
        <Pips n={x.cover} of={5} color={x.cover >= 5 ? T.amber : T.mint} size={6} gap={3} />
        <Text style={[type.num('sm', '800'), { color: x.cover >= 5 ? T.amber : x.cover > 1 ? T.mint : T.muted }]}>{`×${x.cover}`}</Text>
      </Info>
      <Text accessibilityLabel={t('Score {0}', x.score)} style={[type.num('md', '800'), tabular, { color: T.ink, minWidth: u(46), textAlign: 'right' }]}>{num(x.score)}</Text>
    </View>
  );
}

/** Sparks flung out on a level-up: even angles, a little jitter, two sizes (fixed, so every burst looks the same). */
const SPARKS = Array.from({ length: 18 }, (_, i) => {
  const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.11, d = 120 + ((i * 37) % 5) * 26;
  return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, size: i % 3 ? 6 : 10, tone: i % 4 === 0 ? T.ink : i % 4 === 2 ? T.mint : T.amber, delay: 300 + (i % 4) * 18 };
});
const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

/** The level-up screen (decision 171): the run is paused under it. First the burst (rays, a shock ring, sparks, the
 *  number slamming in, the XP bar filling to a flash), then three skills to pick from beside your build. Never the jokers. */
export function LevelUp({ maxWidth, maxHeight }: { maxWidth: number; maxHeight?: number }) {
  const g = useGameObj();
  const reduced = useReducedMotion();
  const l = useGame((x) => {
    if (!x.lvl) return null;
    const o = skillOffer(x.s), rp = x.s.rpg!;
    return {
      id: x.lvl.id, level: x.lvl.level, bonus: x.lvl.bonus, phase: x.lvl.phase, ms: x.lvl.ms, left: x.lvl.left, sel: x.lvlSel,
      // Where the XP bar stood before it filled: a queued pick starts from full.
      from: x.lvl.ms === LEVEL_NEXT_MS ? 1 : 0.35,
      cards: (o ?? []).map((c) => ({ key: c.key, rarity: c.rarity, text: offerText(x.s, c), held: !!rp.skills[c.key], lit: tagCount(x.s, SKILLS[c.key].tag) + (rp.skills[c.key] ? 0 : 1), rank: offerRank(x.s, c) })),
    };
  });
  if (!l) return null;
  const title = l.bonus ? t('Bonus pick') : t('Level {0}', l.level);
  if (l.phase === 'burst') {
    const big = l.ms === LEVEL_BURST_MS, hit = big ? 320 : 140;
    return (
      <Animated.View key={`b${l.id}`} style={[fill, { alignItems: 'center', justifyContent: 'center', backgroundColor: A.void(0.62) }, grad(`radial-gradient(60% 45% at 50% 46%, ${A.amber(0.26)}, ${A.void(0.6)} 72%)`), fadeIn(140)]}>
        <FocusLevel.Provider value={2}>
          <Press accessibilityRole="button" accessibilityLabel={t('{0}. Continue to pick an {1}', title, CAT.skill.one)} autoFocus noRing sound="none" onPress={() => g.skipLevelBurst()} style={[fill, { cursor: 'pointer' } as never]} />
        </FocusLevel.Provider>
        <Animated.View pointerEvents="none" style={[{ alignItems: 'center', justifyContent: 'center' }, kick(hit)]}>
          {DOLL_FX ? <LevelBurst big={big} hit={hit} /> : <>
            <Animated.View style={[{ position: 'absolute', width: u(560), height: u(560), borderRadius: u(280) }, grad(`repeating-conic-gradient(from 0deg, ${A.amber(0.22)} 0deg 7deg, transparent 7deg 22deg)`), { maskImage: 'radial-gradient(circle, black 18%, transparent 68%)', WebkitMaskImage: 'radial-gradient(circle, black 18%, transparent 68%)' } as never, lvlRays(big ? 2400 : 1200)]} />
            <Animated.View style={[{ position: 'absolute', width: u(150), height: u(150), borderRadius: u(75), borderWidth: 3, borderColor: T.amber }, lvlRing(hit)]} />
            {big ? <Animated.View style={[{ position: 'absolute', width: u(150), height: u(150), borderRadius: u(75), borderWidth: 2, borderColor: T.mint }, lvlRing(hit + 140, 1100)]} /> : null}
            {SPARKS.map((p, i) => (
              <Animated.View key={i} style={[{ position: 'absolute', width: u(p.size), height: u(p.size), backgroundColor: p.tone, borderRadius: u(1), boxShadow: `0 0 10px ${p.tone}` } as never, spark(p.dx * (big ? 1 : 0.7), p.dy * (big ? 1 : 0.7), p.delay - 320 + hit)]} />
            ))}
            <View style={[{ position: 'absolute', width: u(340), height: u(340), borderRadius: u(170) }, grad(`radial-gradient(circle, ${A.void(0.82)} 30%, transparent 70%)`)]} />
          </>}
          {DOLL_FX ? (
            <LevelCoin hit={hit} wide={l.bonus}>
              <Text style={[type.display(l.bonus ? 'xxl' : 'big'), tabular, stickerText(l.bonus ? 40 : 72, T.ink)]}>{l.bonus ? 'BONUS' : String(l.level)}</Text>
              <Text style={[type.tele('md', T.ink), { position: 'absolute', bottom: u(-46), width: u(320), textAlign: 'center', fontSize: u(26) }, stickerText(26, T.amber)]}>{l.bonus ? t('CREW JOBS DONE') : t('LEVEL UP')}</Text>
            </LevelCoin>
          ) : (
            <Animated.View style={[{ alignItems: 'center', gap: u(2) }, lvlNum(Math.max(0, hit - 160))]}>
              <Text style={[type.tele('md', T.amber), { letterSpacing: u(6) }]}>{l.bonus ? t('CREW JOBS DONE') : t('LEVEL UP')}</Text>
              <Text style={[type.display(l.bonus ? 'big' : 'giant'), tabular, { color: T.amber, lineHeight: u(l.bonus ? 72 : 124), textShadowColor: A.amber(0.85), textShadowRadius: u(28), textShadowOffset: { width: 0, height: 0 } }]}>{l.bonus ? 'BONUS' : String(l.level)}</Text>
            </Animated.View>
          )}
          <View style={{ width: u(220), height: u(DOLL_FX ? 14 : 8), marginTop: u(DOLL_FX ? 46 : 14), borderRadius: u(DOLL_FX ? 7 : 4), backgroundColor: T.well, overflow: 'hidden', borderWidth: 1, borderColor: `${T.amber}55` }}>
            <Animated.View style={[{ height: '100%', backgroundColor: T.mint, borderRadius: u(4) }, xpFill(l.from, 60, big ? 300 : 120)]} />
            <Animated.View style={[fill, { backgroundColor: RAW.white }, flashAt(hit - 20, 420)]} />
          </View>
          {l.left ? <Text style={[type.tele('xs', T.ink2), { marginTop: u(12) }]}>{t('+{0} MORE WAITING', l.left)}</Text> : null}
        </Animated.View>
        <Animated.View pointerEvents="none" style={[fill, { backgroundColor: A.amber(0.5) }, flashAt(hit, 360, big ? 0.55 : 0.3)]} />
      </Animated.View>
    );
  }
  const spin = l.phase === 'spin', sel = spin ? undefined : l.cards[l.sel];
  return (
    <Animated.View key={`p${l.id}`} style={[fill, { justifyContent: 'center', alignItems: 'center', padding: u(12) }, grad(`radial-gradient(90% 60% at 50% 35%, ${A.amber(0.14)}, ${A.void(0.88)} 70%)`), reduced ? fadeIn(160) : null]}>
      <FocusLevel.Provider value={2}>
        <ScrollView style={{ width: '100%', maxWidth: u(maxWidth), maxHeight: maxHeight ? u(maxHeight) : undefined, flexGrow: 0 }} contentContainerStyle={{ flexGrow: 0 }} showsVerticalScrollIndicator={false}>
        <View style={[panel, { width: '100%', padding: u(14), gap: u(12), overflow: 'hidden', borderColor: DOLL ? DP.ink : `${T.amber}55` }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(12) }}>
            <Animated.View style={[{ width: u(52), height: u(52), borderRadius: u(26), alignItems: 'center', justifyContent: 'center', backgroundColor: `${T.amber}1f`, borderWidth: 2, borderColor: T.amber, boxShadow: `0 0 22px ${A.amber(0.45)}` } as never, reduced ? null : lvlNum(0)]}>
              {l.bonus ? <Icon e="star" size="xl" color={T.amber} /> : <Text style={[type.display('xxl'), tabular, { color: T.amber }]}>{String(l.level)}</Text>}
            </Animated.View>
            <View style={{ flex: 1, gap: u(3), minWidth: 0 }}>
              <Text style={[type.tele('xs', T.amber), { letterSpacing: u(2) }]}>{l.bonus ? t('CREW JOBS DONE') : t('LEVEL UP')}</Text>
              <Text numberOfLines={1} style={type.title('xl')}>{t('{0}: pick an {1}', title, CAT.skill.one)}</Text>
            </View>
            {l.left ? (
              <View accessible accessibilityLabel={t('{0} more level-up{1} waiting', l.left, l.left === 1 ? '' : 's')} style={{ height: u(26), paddingHorizontal: u(9), borderRadius: r.pill, flexDirection: 'row', alignItems: 'center', gap: u(5), backgroundColor: `${T.coral}22`, borderWidth: 1, borderColor: `${T.coral}88` }}>
                <Text style={type.tele('micro', T.coral)}>{t('NEXT')}</Text>
                <Pips n={Math.min(5, l.left)} of={Math.min(5, l.left)} color={T.coral} size={7} gap={3} square />
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: u(18), paddingVertical: u(6) }}>
            {l.cards.map((c, i) => spin ? (
              <Reel key={`r${l.id}${i}`} c={c} i={i} seed={l.id} />
            ) : (
              // After the slot machine the picks are already on the table; only a level-up without a spin deals them in.
              <Animated.View key={`${l.id}${c.key}`} style={reduced || l.ms ? null : flipIn(i * 70, 420)}>
                <Pick c={c} i={i} on={i === l.sel} />
              </Animated.View>
            ))}
            {spin ? (
              <Press accessibilityRole="button" accessibilityLabel={t('Stop the reels')} autoFocus noRing sound="none" onPress={() => g.skipLevelBurst()} style={[fill, { cursor: 'pointer' } as never]} />
            ) : null}
          </View>
          <Build preview={sel ? { key: sel.key, rarity: sel.rarity } : undefined} />
        </View>
        </ScrollView>
      </FocusLevel.Provider>
    </Animated.View>
  );
}

/** How many implants roll past in a slot before it lands on its own (the last one), and how tall one is. */
const REEL_N = 16, PICK_SIZE = 76;
/** A cheap fixed shuffle so every slot rolls a different, stable run of implants (no re-render reshuffles them). */
const reelIcons = (seed: number, i: number, last: SkillKey) => Array.from({ length: REEL_N }, (_, k) =>
  k === REEL_N - 1 ? last : SKILL_KEYS[(seed * 7 + i * 5 + k * 11 + ((k * k + seed) % 3)) % SKILL_KEYS.length]);

/** One slot of the slot machine (QA: "keeps the player guessing"): implants roll past behind the pick's own round
 *  window and it stops on the one you're offered, left first, right last. The rim, glow and icons are the slot's
 *  rarity colour from the first frame: that is all you know until it lands. */
function Reel({ c, i, seed }: { c: Card; i: number; seed: number }) {
  const tone = RARITY_TONE[c.rarity], stop = LEVEL_REEL_STOPS[i] * LEVEL_SPIN_MS, size = PICK_SIZE;
  const icons = reelIcons(seed, i, c.key), bw = DOLL_FX ? u(3) : c.rarity ? 1.5 : 1, cell = u(size) - bw * 2;
  return (
    <View>
    {c.rarity >= 2 ? <Neon tone={tone} size={size} legendary={c.rarity >= 3} at={stop} /> : null}
    <View accessible accessibilityLabel={t('{0} slot, spinning', RARITY[c.rarity].name)} style={{ width: u(size), height: u(size), borderRadius: u(size / 2), overflow: 'hidden', backgroundColor: `${tone}14`, borderWidth: bw, borderColor: `${tone}${c.rarity ? 'cc' : '88'}`, boxShadow: `0 0 ${c.rarity >= 2 ? 24 : c.rarity ? 14 : 4}px ${tone}88, 0 8px 18px ${A.black(0.4)}`, ...(DOLL_FX ? porthole(tone) : null) } as never}>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0 }, reelSpin(cell * (REEL_N - 1), stop)]}>
        {icons.map((k, n) => (
          <View key={n} style={{ height: cell, alignItems: 'center', justifyContent: 'center' }}>
            <Icon e={SKILLS[k].icon} size="hero" color={tone} />
          </View>
        ))}
      </Animated.View>
      {/* Glass over the window: the rolling icons dim at the top and bottom edge, like a real reel. */}
      <View pointerEvents="none" style={[fill, grad(`linear-gradient(180deg, ${A.void(0.75)}, transparent 32%, transparent 68%, ${A.void(0.75)})`)]} />
      <Animated.View pointerEvents="none" style={[fill, { backgroundColor: tone }, flashAt(stop - 40, 420, c.rarity >= 2 ? 0.9 : 0.55)]} />
    </View>
    </View>
  );
}

/** Owner QA: an epic (magenta) or legendary (amber) implant drops with a stronger neon glow than the rest. A rim of
 *  light around the round window that flickers on as the reel lands (`at`, ms; none once the picks are on the table)
 *  and breathes from then on, with a shock ring out of it on the landing. */
function Neon({ tone, size, legendary, at }: { tone: string; size: number; legendary: boolean; at?: number }) {
  const reduced = useReducedMotion();
  if (DOLL_FX) return <MarqueeRim tone={tone} size={size} legendary={legendary} at={at} />;
  const pad = legendary ? 7 : 5, d = u(size) + u(pad) * 2;
  const ring = { position: 'absolute', left: -u(pad), top: -u(pad), width: d, height: d, borderRadius: d / 2 } as const;
  return (
    <>
      <Animated.View pointerEvents="none" style={[ring, at === undefined || reduced ? null : neonOn(at)]}>
        <Animated.View style={[fill, { borderRadius: d / 2, borderWidth: legendary ? 2.5 : 2, borderColor: tone }, reduced ? { boxShadow: `0 0 6px 2px ${tone}, 0 0 26px 6px ${tone}ee, 0 0 60px 14px ${tone}88` } as never : neonPulse(tone, legendary ? 800 : 1100)]} />
      </Animated.View>
      {at !== undefined && !reduced ? <Animated.View pointerEvents="none" style={[ring, { borderWidth: 3, borderColor: tone }, lvlRing(at, 800)]} /> : null}
    </>
  );
}

/** Dollhouse: an implant is a fat enamel badge, its rim in the rarity's colour. */
const medal = (tone: string, on: boolean, rarity: number) => ({
  ...grad(`radial-gradient(circle at 40% 28%, ${mix(DP.plumLight, tone, on ? 0.35 : 0.15)}, ${mix(DP.plum, tone, on ? 0.3 : 0.14)} 78%)`), borderWidth: 4, borderColor: rarity || on ? tone : DP.steel,
  boxShadow: `0 0 0 2px ${DP.ink}, ${on || rarity >= 2 ? `0 0 ${on ? 22 : 14}px ${tone}77, ` : ''}0 7px 12px ${A.black(0.4)}, inset 0 3px 0 ${A.white(0.3)}, inset 0 -5px 0 ${A.black(0.28)}`,
});
type Card = { key: SkillKey; rarity: Rarity; text: string; held: boolean; lit: number; rank: { from: number; to: number; max: number } };
/** One of the three picks: just the implant's icon in its rarity's colour (a star badge if it lights a set bonus). The
 *  name, effect, rank and set progress are its hover card. Mouse: hover selects and shows the card, click installs.
 *  Touch: the first tap selects and shows the card, a tap on the selected one installs. Controller: focus selects, Ⓐ installs. */
function Pick({ c, i, on }: { c: Card; i: number; on: boolean }) {
  const g = useGameObj();
  const k = SKILLS[c.key], tone = RARITY_TONE[c.rarity], tag = TAGS[k.tag];
  const tier = setTier(c.lit), completes = !c.held && setTier(c.lit - 1) < tier;
  const rank = c.rank.to >= c.rank.max ? t('max rank ({0})', ROMAN[c.rank.max]) : t('rank {0} of {1}', ROMAN[c.rank.to], ROMAN[c.rank.max]);
  const one = isUnique(c.key);
  // The effect is the card's star line; rank and set progress follow, quieter (the set's bonus text stays in Your build).
  const tip = { title: k.name, sub: one ? t('{0} · one of a kind', RARITY[c.rarity].name) : RARITY[c.rarity].name, icon: k.icon, tone, lead: c.text, rows: [
    ...(one ? [] : [['rank', c.held ? t('Up to {0}', rank) : t('New, {0}', rank)]]),
    [tag.icon, completes ? t('Lights {0} {1}', tag.name, tier === 2 ? '★★' : '★') : t('{0} {1} of {2}', tag.name, Math.min(c.lit, SET_AT[1]), SET_AT[1])],
  ] as [string, string][] };
  const h = useHint(tip);
  const mouse = () => nav.mode === 'mouse' && g.lastPointer !== 'touch';
  // Off the mouse the selected pick always shows its card: at once under a finger, once the ring rests on it otherwise.
  useEffect(() => { if (!on || mouse()) return; if (nav.mode === 'controller' || nav.mode === 'keyboard') { h.soon(); return h.hide; } void h.show(); }, [on, c.key]);
  const size = 76;
  return (
    <View ref={h.ref as never} collapsable={false}>
      {c.rarity >= 2 ? <Neon tone={tone} size={size} legendary={c.rarity >= 3} /> : null}
      <Press accessibilityRole="button" accessibilityLabel={`${RARITY[c.rarity].name} ${k.name}: ${c.text}`} sound="none" autoFocus={on} noRing
        onFocusPad={() => g.selectSkill(i)}
        onHoverIn={() => { g.selectSkill(i); h.hoverIn(); }} onHoverOut={() => h.hoverOut()}
        onPress={() => { if (on || mouse()) { h.hide(); g.takeSkill(i); } else g.selectSkill(i); }}
        style={(st) => [{ cursor: 'pointer' } as never, { width: u(size), height: u(size), borderRadius: u(size / 2), alignItems: 'center', justifyContent: 'center', backgroundColor: on ? `${tone}2a` : `${tone}14`, borderWidth: on ? 2.5 : c.rarity ? 1.5 : 1, borderColor: on ? tone : `${tone}${c.rarity ? 'aa' : '66'}`, boxShadow: `0 0 ${on ? 28 : c.rarity >= 2 ? 20 : c.rarity ? 12 : 0}px ${tone}${on ? '99' : '66'}, 0 8px 18px ${A.black(0.4)}`, ...(DOLL ? medal(tone, on, c.rarity) : null), transform: [{ translateY: u(st.pressed ? 1 : on ? -4 : 0) }, { scale: on ? 1.08 : 1 }], transitionProperty: 'transform, box-shadow', transitionDuration: 140 } as never]}>
        <Icon e={k.icon} size="hero" color={tone} />
      </Press>
      {completes ? <View pointerEvents="none" style={{ position: 'absolute', top: u(-2), right: u(-2), width: u(22), height: u(22), borderRadius: u(11), alignItems: 'center', justifyContent: 'center', backgroundColor: T.sheet, borderWidth: 1, borderColor: T.amber }}><Icon e="star" size="xs" color={T.amber} weight={2.4} /></View> : null}
    </View>
  );
}

const TAG_KEYS = Object.keys(TAGS) as Tag[];

/** Your build (decisions 171, 179): one quiet row. Each tag is its icon and two stars (its set bonuses, lit or not), then
 *  the implants you hold, then Luck. Everything else (path, ranks, bonus text) is in the hover card. The tag of the card
 *  under the cursor gets a ring in that card's rarity colour. Shown on the level-up screen, never with the hacks. */
export function Build({ preview }: { preview?: { key: SkillKey; rarity: Rarity } }) {
  const b = useGame((x) => {
    const rp = x.s.rpg;
    if (!rp) return null;
    return {
      luck: luck(x.s),
      tags: TAG_KEYS.map((tm) => ({ t: tm, n: tagCount(x.s, tm) })),
      held: SKILL_KEYS.filter((k) => rp.skills[k]).map((k) => ({ k, rank: skillRank(k, rp.skills[k]!), max: skillMax(k), text: SKILLS[k].text(rp.skills[k]!) })),
    };
  });
  if (!b) return null;
  const pTag = preview ? SKILLS[preview.key].tag : null;
  return (
    <>
      <Section>{t('Your build')}</Section>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: u(6) }}>
        {b.tags.map(({ t: tm, n }) => {
          const d = TAGS[tm], tier = setTier(n), hot = pTag === tm, ring = hot ? RARITY_TONE[preview!.rarity] : tier ? `${T.amber}88` : T.line;
          const hint = { title: d.name, sub: t('{0} of {1}', Math.min(n, SET_AT[1]), SET_AT[1]), icon: d.icon, tone: tier ? T.amber : T.muted, text: t('Each {0} or {1} of this kind counts. Two light the first star, four the second.', CAT.skill.one, CAT.perk.one), rows: [[tier >= 1 ? 'star' : 'lock', d.two], [tier >= 2 ? 'star' : 'lock', d.four]] as [string, string][] };
          return (
            <Info key={tm} hint={hint} label={t('{0}: {1} of 2 stars', d.name, tier)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(3), height: u(26), paddingHorizontal: u(7), borderRadius: r.pill, borderWidth: hot ? 1.5 : 1, borderColor: ring, backgroundColor: tier ? A.amber(0.08) : T.well, opacity: n || hot ? 1 : 0.55 }}>
                <Icon e={d.icon} size="sm" color={tier ? T.amber : T.ink2} />
                <Icon e="star" size="xs" color={tier >= 1 ? T.amber : T.faint} weight={tier >= 1 ? 2.4 : 1.4} />
                <Icon e="star" size="xs" color={tier >= 2 ? T.amber : T.faint} weight={tier >= 2 ? 2.4 : 1.4} />
              </View>
            </Info>
          );
        })}
        {b.held.map(({ k, rank, max, text }) => {
          const d = SKILLS[k], tier = d.tier, top = rank >= max;
          const tone = tier ? RARITY_TONE[tier] : top ? T.amber : T.mint, where = tier ? t('{0}, one of a kind', RARITY[tier].name) : top ? t('max rank') : t('rank {0} of {1}', ROMAN[rank], ROMAN[max]);
          return (
          <Info key={k} hint={{ title: d.name, sub: `${TAGS[d.tag].name} · ${where}`, icon: d.icon, tone, text }} label={`${d.name}, ${where}`}>
            <View style={{ width: u(26), height: u(26), borderRadius: u(13), alignItems: 'center', justifyContent: 'center', backgroundColor: T.well, borderWidth: 1, borderColor: tier ? `${tone}cc` : top ? `${T.amber}99` : T.line }}><Icon e={d.icon} size="sm" color={tone} /></View>
          </Info>
          );
        })}
        <View style={{ flex: 1 }} />
        <Info hint={{ title: t('Luck {0}', b.luck), icon: '🍀', tone: T.amber, text: t('Luck lifts the odds of rare, epic and legendary {0} and loot.', CAT.skill.many), rows: [['🍀', t('{0} adds up to {1}', SKILLS.luck.name, SKILLS.luck.cap)], ['📟', t('{0} first star adds 1', TAGS.tech.name)], ['🫥', t('A full cover streak adds 1')]] }} label={t('Luck {0}', b.luck)} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}>
          <Icon e="🍀" size="sm" color={b.luck ? T.amber : T.muted} />
          <Text style={[type.num('sm', '800'), { color: b.luck ? T.amber : T.muted }]}>{String(b.luck)}</Text>
        </Info>
      </View>
    </>
  );
}

/** Today's crew jobs, at the top of the log. */
export function Jobs() {
  const j = useGame((x) => x.s.rpg?.contracts.map((c) => ({ icon: CONTRACTS[c.key].icon, text: contractText(c), have: Math.min(c.have, c.need), need: c.need, done: c.done })) ?? null);
  if (!j?.length) return null;
  return (
    <View style={{ paddingHorizontal: u(14), paddingBottom: u(6), gap: u(5) }}>
      <Section>{t('Crew jobs today')}</Section>
      {j.map((c, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), opacity: c.done ? 0.6 : 1 }}>
          <Icon e={c.done ? 'check' : c.icon} size="sm" color={c.done ? T.mint : T.cyan} />
          <View style={{ flex: 1 }}><IconText style={[type.body('md'), c.done ? { textDecorationLine: 'line-through' } : null] as never}>{c.text}</IconText></View>
          <Text style={[type.num('sm', '800'), { color: c.done ? T.mint : T.ink2 }]}>{`${c.have}/${c.need}`}</Text>
        </View>
      ))}
    </View>
  );
}

// ---------- score and leaderboard ----------
const GRADE_TONE: Record<string, string> = { S: T.amber, A: T.mint, B: T.cyan, C: T.ink2 };
/** The run's score on the debrief: the number, what made it, and where it stands. */
export function ScoreCard() {
  const g = useGameObj();
  const st = useGame((x) => x.standing && { ...x.standing.entry, best: x.standing.best, online: x.standing.online });
  if (!st) return null;
  const on = st.online;
  const rank = on === 'off' ? t('Leaderboard offline') : on === 'sending' ? t('Posting…') : on === 'failed' ? t('Board unreachable. Your score posts next time.') : on === 'refused' ? t('The board did not accept this score.') : t('#{0} today · #{1} all time', on.day, on.all);
  return (
    <View style={[{ borderWidth: 1, borderColor: st.best ? `${T.amber}88` : T.line, borderRadius: u(r.md), padding: u(12), gap: u(8), backgroundColor: T.well }, DOLL ? { borderWidth: 2, borderColor: st.best ? T.amber : DP.ink, boxShadow: shadow.lift, ...grad(`linear-gradient(180deg, ${DP.plumMid}, ${DP.plum})`) } : null]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
        <View style={{ flex: 1 }}>
          <Text style={type.tele('micro', st.best ? T.amber : T.muted)}>{st.best ? t('NEW BEST') : 'SCORE'}</Text>
          <Text style={[type.display('d2'), tabular, { color: st.best ? T.amber : T.ink }]}>{num(st.score)}</Text>
        </View>
        <Press accessibilityRole="button" accessibilityLabel={t('Leaderboard')} tip={t('Leaderboard')} onPress={() => g.openBoard()}
          style={(s) => ({ flexDirection: 'row', alignItems: 'center', gap: u(6), height: u(40), paddingHorizontal: u(12), borderRadius: u(r.sm), borderWidth: 1, borderColor: T.line, backgroundColor: (s as { hovered?: boolean }).hovered ? T.wellHi : 'transparent', cursor: 'pointer', ...(DOLL ? keycap({ hovered: (s as { hovered?: boolean }).hovered, pressed: s.pressed }) : null) } as never)}>
          <Icon e="crown" size="md" color={T.amber} /><Text style={type.label('md')}>{t('Board')}</Text>
        </Press>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(6) }}>
        <Chip label={t('Level {0}', st.level)} tone={T.mint} />
        <Chip label={t('{0} close call{1}', st.close, st.close === 1 ? '' : 's')} tone={T.cyan} />
        {st.grade ? <Chip label={t('Best chase {0}', st.grade)} tone={GRADE_TONE[st.grade] ?? T.ink2} /> : null}
      </View>
      <Text style={type.meta('md')}>{rank}</Text>
    </View>
  );
}
const Chip = ({ label, tone }: { label: string; tone: string }) => (
  <View style={{ height: u(22), paddingHorizontal: u(8), borderRadius: r.pill, justifyContent: 'center', borderWidth: 1, borderColor: `${tone}66`, backgroundColor: `${tone}14` }}><Text style={[type.num('sm', '700'), { color: tone }]}>{label}</Text></View>
);

/** The board's height: ten rows of this many points. */
const BOARD_ROWS = 10, BOARD_ROW = 34;
/** The leaderboard sheet: the shared boards, today and all time. */
export function BoardSheet({ maxWidth, maxHeight }: { maxWidth: number; maxHeight: number }) {
  const g = useGameObj();
  const b = useGame((x) => x.boardOpen && { ...x.boardOpen, online: x.board.online });
  if (!b) return null;
  const tabs: { k: 'day' | 'all'; label: string }[] = [{ k: 'day', label: t('Today') }, { k: 'all', label: t('All time') }];
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.78), justifyContent: 'center', alignItems: 'center', padding: u(12) }, popFloatIn]}>
      <Press noFocus accessibilityLabel={t('Close leaderboard')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeBoard()} />
      <FocusLevel.Provider value={3}>
        <View style={[panel, { width: '100%', maxWidth: u(maxWidth), maxHeight: u(maxHeight * 0.8), padding: u(14), gap: u(10), overflow: 'hidden' }]}>
          <SheetHead title={t('Leaderboard')} icon="crown" right={<CloseBtn onPress={() => g.closeBoard()} />} />
          <View style={{ flexDirection: 'row', gap: u(6) }}>
            {tabs.map((tm) => (
              <Press key={tm.k} accessibilityRole="tab" accessibilityState={{ selected: b.kind === tm.k }} accessibilityLabel={tm.label} onPress={() => g.openBoard(tm.k)} autoFocus={b.kind === tm.k}
                style={{ flex: 1, height: u(TOUCH), alignItems: 'center', justifyContent: 'center', borderRadius: u(r.sm), borderWidth: 1, borderColor: b.kind === tm.k ? T.amber : T.line, backgroundColor: b.kind === tm.k ? `${T.amber}1c` : T.well, cursor: 'pointer', ...(DOLL ? keycap({ on: b.kind === tm.k }) : null) } as never}>
                <Text style={[type.label('md'), { color: b.kind === tm.k ? (DOLL ? T.ink : T.amber) : T.ink2 }]}>{tm.label}</Text>
              </Press>
            ))}
          </View>
          {/* As tall as ten rows whatever is in it, so the tabs stay put while a board loads, fails or is empty. */}
          <ScrollView style={{ flexGrow: 0, flexShrink: 1, height: u(BOARD_ROWS * BOARD_ROW) }}>
            {!b.rows?.length ? (
              <View>
                {Array.from({ length: BOARD_ROWS }, (_, i) => <View key={i} aria-hidden style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), height: u(BOARD_ROW), paddingHorizontal: u(6), borderBottomWidth: 1, borderBottomColor: T.edge, opacity: b.loading ? 1 : 0.4 }}>
                  <Text style={[type.num('md', '800'), tabular, { width: u(26), color: T.muted }]}>{i + 1}</Text>
                  <View style={{ height: u(8), width: `${46 - (i * 7) % 19}%`, borderRadius: u(4), backgroundColor: T.line }} /><View style={{ flex: 1 }} />
                  <View style={{ height: u(8), width: u(38), borderRadius: u(4), backgroundColor: T.line }} />
                </View>)}
                <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 0, right: 0, top: u(BOARD_ROW * 2), alignItems: 'center', gap: u(12) }}>
                  <View style={[wellBox, { paddingVertical: u(12), paddingHorizontal: u(16), alignItems: 'center', gap: u(10), maxWidth: '92%', backgroundColor: T.bg }]}>
                    <Text style={font('md', '700', { color: T.ink, textAlign: 'center' })}>{b.loading ? t('Loading…') : b.rows ? t('No runs yet. Be the first.') : b.online ? t('The board did not answer. Try again in a moment.') : t('The leaderboard is offline.')}</Text>
                    {!b.loading && !b.rows && b.online ? <Btn tier="secondary" size="md" label={t('Try again')} onPress={() => g.openBoard(b.kind)} /> : null}
                  </View>
                </View>
              </View>
            )
              : b.rows.map((row) => (
                <View key={row.rank} style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), height: u(BOARD_ROW), paddingHorizontal: u(6), borderBottomWidth: 1, borderBottomColor: T.edge, backgroundColor: row.you ? `${T.amber}14` : 'transparent', borderRadius: u(r.xs) }}>
                  <Text style={[type.num('md', '800'), tabular, { width: u(26), color: row.rank <= 3 ? T.amber : T.muted }]}>{row.rank}</Text>
                  <Text numberOfLines={1} style={[type.label('md'), { flex: 1, color: row.you ? T.amber : T.ink }]}>{row.name}</Text>
                  {row.won ? <Icon e="door" size="sm" color={T.mint} /> : null}
                  {row.grade ? <Text style={[type.num('sm', '800'), { color: GRADE_TONE[row.grade] ?? T.ink2, width: u(12), textAlign: 'center' }]}>{row.grade}</Text> : <View style={{ width: u(12) }} />}
                  <Text style={[type.num('sm', '600'), tabular, { color: T.ink2, width: u(38), textAlign: 'right' }]}>{t('LV {0}', row.level)}</Text>
                  <Text style={[type.num('md', '800'), tabular, { width: u(62), textAlign: 'right' }]}>{num(row.score)}</Text>
                </View>
              ))}
          </ScrollView>
        </View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}
