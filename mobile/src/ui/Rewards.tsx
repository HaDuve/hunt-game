// The reward layer on screen (decision 170): the XP strip under the needs, pops that float up from where something was
// earned, the level-up screen with your build (decision 171), and the crew's jobs in the log.
import { shardsText } from '../../../src/survival/story';
import { CAT } from '../../../src/survival/names';
import { DOLL_FX, LevelBurst, LevelCoin, MarqueeRim, porthole, stickerText } from './dollhouseFx';
import { ScrollView, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { CONTRACTS, RARITY, ROMAN, isUnique, SET_AT, SKILLS, SKILL_KEYS, TAGS, contractText, luck, offerRank, offerText, setTier, skillOffer, tagCount, type Rarity, type SkillKey, type Tag } from '../../../src/survival/rpg';
import { PERKS, featText, nextFeats } from '../../../src/survival/meta';
import { useGame, useGameObj } from './useGame';
import { RARITY_TONE, foot, implants } from './readouts';
import { A, DOLL, DP, font, fsz, glass, grad, keycap, mix, panel, r, RAW, T, tabular, TOUCH, type, u, wellBox, word } from './theme';
import { Icon, IconText } from './Icon';
import { Btn, CloseBtn, Section, SheetHead } from './kit';
import { modeName } from './ModePick';
import { dialog, FocusLevel, Press } from './focus';
import { fadeIn, flashAt, flipIn, kick, lvlNum, lvlRays, lvlRing, neonOn, neonPulse, popChip, popFloat, reelSpin, spark, xpFill } from './anim';
import { LEVEL_BURST_MS, LEVEL_NEXT_MS, LEVEL_REEL_STOPS, LEVEL_SPIN_MS } from '../game/game';

const popFloatIn = fadeIn(160);
import { Info } from './hint';
import { Fill, ImplantChip, well } from './hudLook';
import { POP_MS, type Pop } from '../game/game';
import { num, t } from '../../../src/survival/i18n';

export { RARITY_TONE };
/** The same as words, light enough to read at label size. */
export const RARITY_INK = [T.ink2, T.cyan, T.magentaSoft, T.amber] as const;
export const POP_TONE: Record<Pop['tone'], string> = { xp: T.ink, good: T.mint, gold: T.amber, rare: T.cyan, epic: T.magenta, need: T.cyan, bad: T.danger };

/** Numbers that float up from where they were earned. Never takes a touch. Words stand in the lane (Effects.tsx). */
export function Pops() {
  const pops = useGame((g) => (g.started && !g.flags.ending ? g.pops : []));
  const reduced = useReducedMotion();
  if (!pops.length) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {pops.map((p) => (
        <Animated.View key={p.id} style={[{ position: 'absolute', left: p.x - u(90), top: p.y, width: u(180), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: u(4) }, reduced ? null : popFloat(POP_MS)]}>
          {p.icon ? <Icon e={p.icon} size="sm" color={POP_TONE[p.tone]} /> : null}
          <Text style={[type.num('lg', '900'), { color: POP_TONE[p.tone], textShadowColor: A.black(0.9), textShadowRadius: u(5), textShadowOffset: { width: 0, height: u(1) } }]}>{p.text}</Text>
        </Animated.View>
      ))}
    </View>
  );
}

/** The console's foot: your level and a thin XP line in cream, and the cover streak at its end. Breath and running hacks
 *  join in only while they run: the two hacks that end first, then how many more. */
export function RewardStrip() {
  const g = useGameObj(), x = useGame(foot), tap = () => g.openSigns();
  // Nothing to say about a level in a run without XP, only about running hacks and your breath.
  if (!x || g.silent || (!x.xpOn && !x.hacks.length)) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), height: u(14) }}>
      {x.xpOn ? <Info hint={x.level} label={x.level.label} onTap={tap} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: u(6), minWidth: 0 }}>
        <Animated.View key={x.level.title} style={[{ flexShrink: 0 }, popChip]}><Text style={[type.num('xs', '800'), { color: x.picks ? T.amber : T.ink2 }]}>{t('LV {0}', Number(x.level.title.replace(/\D+/g, '')))}</Text></Animated.View>
        <View style={{ flex: 1, height: u(3), borderRadius: u(2), backgroundColor: T.well, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(x.xp * 100)}%`, height: '100%', backgroundColor: T.ink2, borderRadius: u(2), transitionProperty: 'width', transitionDuration: 260 } as never} />
        </View>
      </Info> : <View style={{ flex: 1 }} />}
      {x.breath !== null ? (
        <Info hint={x.breathCard} label={x.breathCard.label} onTap={tap} style={{ flexDirection: 'row', alignItems: 'center', gap: u(3) }}>
          <Icon e="hop" size="xs" color={x.breathCard.tone} />
          <View style={[well(6), { width: u(44), height: u(10), padding: u(2) }]}><Fill k={x.breath} tone={x.breathCard.tone} /></View>
        </Info>
      ) : null}
      {x.hacks.slice(0, 2).map((b) => (
        <Info key={b.title} hint={b} label={b.label} onTap={tap} style={{ flexDirection: 'row', alignItems: 'center', gap: u(2) }}>
          <Icon e={b.icon} size="xs" color={b.tone} />
          <Text style={[type.num('xs', '800'), tabular, { color: b.tone }]}>{b.left}</Text>
        </Info>
      ))}
      {x.hacks.length > 2 ? <Text accessibilityLabel={t('{0} more hacks running', x.hacks.length - 2)} onPress={tap} style={[type.num('xs', '800'), { color: T.amber }]}>{`+${x.hacks.length - 2}`}</Text> : null}
      {x.xpOn ? <Info hint={x.coverCard} label={x.coverCard.label} onTap={tap} style={[well(6), { flexDirection: 'row', gap: u(2), padding: u(2.5) }]}>
        {[1, 2, 3, 4, 5].map((i) => <View key={i} style={{ width: u(7), height: u(6), borderRadius: u(2), backgroundColor: i <= x.cover ? (x.cover >= 5 ? T.amber : T.mint) : T.line }} />)}
      </Info> : null}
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
      <Animated.View key={`b${l.id}`} style={[fill, { alignItems: 'center', justifyContent: 'center', backgroundColor: A.void(DOLL ? 0.8 : 0.62) }, DOLL ? null : grad(`radial-gradient(60% 45% at 50% 46%, ${A.amber(0.26)}, ${A.void(0.6)} 72%)`), fadeIn(140)]}>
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
              <Text style={[type.display(l.bonus ? 'xxl' : 'big'), tabular, stickerText(l.bonus ? 40 : 72, T.amber)]}>{l.bonus ? t('BONUS') : String(l.level)}</Text>
              <Text style={[type.display('d1'), { position: 'absolute', bottom: u(-50), width: u(320), textAlign: 'center' }, stickerText(30, T.pick)]}>{l.bonus ? t('CREW JOBS DONE') : t('LEVEL UP')}</Text>
            </LevelCoin>
          ) : (
            <Animated.View style={[{ alignItems: 'center', gap: u(2) }, lvlNum(Math.max(0, hit - 160))]}>
              <Text style={[type.tele('md', T.amber), { letterSpacing: u(6) }]}>{l.bonus ? t('CREW JOBS DONE') : t('LEVEL UP')}</Text>
              <Text style={[type.display(l.bonus ? 'big' : 'giant'), tabular, { color: T.amber, lineHeight: u(l.bonus ? 72 : 124), textShadowColor: A.amber(0.85), textShadowRadius: u(28), textShadowOffset: { width: 0, height: 0 } }]}>{l.bonus ? t('BONUS') : String(l.level)}</Text>
            </Animated.View>
          )}
          <View style={{ width: u(220), height: u(DOLL_FX ? 14 : 8), marginTop: u(DOLL_FX ? 46 : 14), borderRadius: u(DOLL_FX ? r.xs : 4), backgroundColor: DOLL_FX ? T.bg : T.well, overflow: 'hidden', borderWidth: DOLL_FX ? 0 : 1, borderColor: `${T.amber}55` }}>
            <Animated.View style={[{ height: '100%', backgroundColor: T.mint }, xpFill(l.from, 60, big ? 300 : 120)]} />
            <Animated.View style={[fill, { backgroundColor: RAW.white }, flashAt(hit - 20, 420)]} />
          </View>
          {l.left ? <Text style={[type.label('md'), { marginTop: u(12) }]}>{t('{0} more after this', l.left)}</Text> : null}
        </Animated.View>
        <Animated.View pointerEvents="none" style={[fill, { backgroundColor: A.amber(0.5) }, flashAt(hit, 360, big ? 0.55 : 0.3)]} />
      </Animated.View>
    );
  }
  const spin = l.phase === 'spin', sel = spin ? undefined : l.cards[l.sel];
  return (
    <Animated.View key={`p${l.id}`} style={[fill, { justifyContent: 'center', alignItems: 'center', padding: u(12) }, DOLL ? { backgroundColor: A.void(0.8) } : grad(`radial-gradient(90% 60% at 50% 35%, ${A.amber(0.14)}, ${A.void(0.88)} 70%)`), reduced ? fadeIn(160) : null]}>
      <FocusLevel.Provider value={2}>
        <ScrollView style={{ width: '100%', maxWidth: u(maxWidth), maxHeight: maxHeight ? u(maxHeight) : undefined, flexGrow: 0 }} contentContainerStyle={{ flexGrow: 0 }} showsVerticalScrollIndicator={false}>
        <View {...dialog(t('Pick an {0}', CAT.skill.one))} style={[panel, { width: '100%', padding: u(14), gap: u(12), overflow: 'hidden' }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(12) }}>
            <Animated.View accessible accessibilityLabel={title} style={[{ minWidth: u(24), alignItems: 'center' } as never, reduced ? null : lvlNum(0)]}>
              {l.bonus ? <Icon e="star" size="lg" color={T.amber} /> : <Text style={[type.display('d2'), tabular, { color: T.amber }]}>{String(l.level)}</Text>}
            </Animated.View>
            <Text accessibilityRole="header" numberOfLines={1} style={[type.title('xl'), { flex: 1 }]}>{t('Pick an {0}', CAT.skill.one)}</Text>
            {l.left ? <Text numberOfLines={1} style={font('md', '700', { color: T.muted })}>{t('{0} more after this', l.left)}</Text> : null}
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
          <PickStrip c={sel ?? null} quiet={spin} onInstall={() => g.takeSkill(l.sel)} />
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

/** What the reel's icons roll behind: a bar at the top and one at the bottom of the window. */
export const ReelEdges = () => <>{(['top', 'bottom'] as const).map((side) => <View key={side} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, [side]: 0, height: '15%', backgroundColor: A.void(0.75) } as never} />)}</>;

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
      <ReelEdges />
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
  backgroundColor: mix(DP.plum, tone, on ? 0.34 : 0.14), borderWidth: 4, borderColor: rarity || on ? tone : DP.steel,
  boxShadow: `0 0 0 2px ${DP.ink}, ${on ? `0 0 0 5px ${T.pick}, ` : ''}0 7px 0 ${DP.ink}`,
});
type Card = { key: SkillKey; rarity: Rarity; text: string; held: boolean; lit: number; rank: { from: number; to: number; max: number } };
/** What the chosen implant does, always in the same place under the three (overlay audit, 3), and the button that installs
 *  it. Its height never changes, so nothing jumps while you compare. */
function PickStrip({ c, quiet, onInstall }: { c: Card | null; quiet: boolean; onInstall: () => void }) {
  const k = c && SKILLS[c.key], tag = k && TAGS[k.tag];
  const label = k ? t('Install {0}', k.name) : t('Install');
  const tier = c ? setTier(c.lit) : 0, completes = !!c && !c.held && setTier(c.lit - 1) < tier;
  const rank = !c ? '' : isUnique(c.key) ? t('One of a kind') : c.rank.to >= c.rank.max ? t('Max rank') : t('Rank {0} of {1}', ROMAN[c.rank.to], ROMAN[c.rank.max]);
  return (
    <View style={{ gap: u(10) }}>
      <View accessibilityLiveRegion="polite" style={[wellBox, { height: u(104), paddingVertical: u(10), paddingHorizontal: u(12), gap: u(3), justifyContent: c ? 'flex-start' : 'center' }]}>
        {c && k && tag ? <>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: u(8) }}>
            <Text numberOfLines={1} style={word('lg', '800', { color: T.ink, flexShrink: 1 })}>{k.name}</Text>
            <Text numberOfLines={1} style={font('sm', '700', { color: RARITY_INK[c.rarity] })}>{RARITY[c.rarity].name}</Text>
          </View>
          <Text numberOfLines={2} style={font('md', '600', { color: T.ink, lineHeight: u(18) })}>{c.text}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(5) }}>
            <Text numberOfLines={1} style={font('sm', '700', { color: T.muted })}>{rank}</Text>
            <Icon e={completes ? 'star' : tag.icon} size="xs" color={completes ? T.amber : T.muted} style={{ marginLeft: u(6) }} />
            <Text numberOfLines={1} style={font('sm', '700', { color: completes ? T.amber : T.muted, flexShrink: 1 })}>{completes ? t('Lights {0} {1}', tag.name, tier === 2 ? '★★' : '★') : t('{0} {1} of {2}', tag.name, Math.min(c.lit, SET_AT[1]), SET_AT[1])}</Text>
          </View>
        </> : <Text style={font('md', '700', { color: T.muted, textAlign: 'center' })}>{quiet ? '' : t('Tap one to see what it does')}</Text>}
      </View>
      <Btn tier="primary" size="lg" sound="none" noFocus disabled={!c} onPress={onInstall} textStyle={label.length > 20 ? DOLL ? { ...type.display(label.length > 28 ? 14 : 17), color: T.actInk } : { fontSize: fsz('base'), letterSpacing: u(0.4) } : undefined}>{label}</Btn>
    </View>
  );
}
/** One of the three picks: just the implant's icon in its rarity's colour (a star badge if it lights a set bonus); the strip
 *  under the three says what it does. Mouse: hover selects, click installs. Touch: a tap selects, the button installs.
 *  Controller and keyboard: focus selects, Ⓐ installs. */
function Pick({ c, i, on }: { c: Card; i: number; on: boolean }) {
  const g = useGameObj();
  const k = SKILLS[c.key], tone = RARITY_TONE[c.rarity];
  const completes = !c.held && setTier(c.lit - 1) < setTier(c.lit);
  const size = 76;
  return (
    <View>
      {c.rarity >= 2 ? <Neon tone={tone} size={size} legendary={c.rarity >= 3} /> : null}
      <Press accessibilityRole="button" accessibilityLabel={`${RARITY[c.rarity].name} ${k.name}: ${c.text}`} sound="none" autoFocus={on} noRing
        onFocusPad={() => g.selectSkill(i)}
        onHoverIn={() => g.selectSkill(i)}
        padPress={() => g.takeSkill(i)} onPress={() => { if (g.touchPicks()) g.selectSkill(i); else g.takeSkill(i); }}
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
      held: implants(x.s),
    };
  });
  if (!b) return null;
  const pTag = preview ? SKILLS[preview.key].tag : null;
  return (
    <>
      <Section>{t('Your build')}</Section>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: u(6) }}>
        {b.tags.map(({ t: tm, n }) => {
          const d = TAGS[tm], tier = setTier(n), hot = pTag === tm;
          const hint = { title: d.name, sub: t('{0} of {1}', Math.min(n, SET_AT[1]), SET_AT[1]), icon: d.icon, tone: tier ? T.amber : T.muted, text: t('Each {0} or {1} of this kind counts. Two light the first star, four the second.', CAT.skill.one, CAT.perk.one), rows: [[tier >= 1 ? 'star' : 'lock', d.two], [tier >= 2 ? 'star' : 'lock', d.four]] as [string, string][] };
          return (
            <Info key={tm} hint={hint} label={t('{0}: {1} of 2 stars', d.name, tier)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(3), height: u(26), paddingHorizontal: u(7), borderRadius: r.pill, borderWidth: 1.5, borderColor: hot ? T.pick : 'transparent', backgroundColor: T.well, opacity: n || hot ? 1 : 0.55 }}>
                <Icon e={d.icon} size="sm" color={tier ? T.amber : T.ink2} />
                <Icon e="star" size="xs" color={tier >= 1 ? T.amber : T.faint} weight={tier >= 1 ? 2.4 : 1.4} />
                <Icon e="star" size="xs" color={tier >= 2 ? T.amber : T.faint} weight={tier >= 2 ? 2.4 : 1.4} />
              </View>
            </Info>
          );
        })}
        {b.held.map((h) => <Info key={h.k} hint={h} label={h.label}><ImplantChip h={h} /></Info>)}
        <View style={{ flex: 1 }} />
        <Info hint={{ title: t('Luck {0}', b.luck), icon: '🍀', tone: T.amber, text: t('Luck lifts the odds of rare, epic and legendary {0} and loot.', CAT.skill.many), rows: [['🍀', t('{0} adds up to {1}', SKILLS.luck.name, SKILLS.luck.cap)], ['📟', t('{0} first star adds 1', TAGS.tech.name)], ['🫥', t('A full cover streak adds 1')]] }} label={t('Luck {0}', b.luck)} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}>
          <Icon e="🍀" size="sm" color={b.luck ? T.amber : T.muted} />
          <Text style={[type.num('sm', '800'), { color: b.luck ? T.amber : T.muted }]}>{String(b.luck)}</Text>
        </Info>
      </View>
    </>
  );
}

/** Today's crew jobs, on the Today sheet. */
export function Jobs() {
  const j = useGame((x) => x.s.rpg?.contracts.map((c) => ({ icon: CONTRACTS[c.key].icon, text: contractText(c), have: Math.min(c.have, c.need), need: c.need, done: c.done })) ?? null);
  if (!j?.length) return null;
  return (
    <View style={{ gap: u(6) }}>
      <Section>{t('Crew jobs')}</Section>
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

/** The mods you are closest to earning in this run, and how far you are, on the Today sheet. */
export function ModGoals() {
  const f = useGame((x) => (x.s.rpg ? nextFeats(x.s.setup.feats ?? [], x.s.rpg.stats) : null));
  if (!f?.length) return null;
  return (
    <View style={{ gap: u(6) }}>
      <Section>{t('{0} to earn', CAT.perk.Many)}</Section>
      {f.map(({ k, have, need }) => { const done = have >= need; return (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
          <Icon e={done ? 'check' : PERKS[k].icon} size={done ? 'sm' : 'lg'} color={done ? T.mint : T.ink} />
          <View style={{ flex: 1 }}><Text style={[type.body('md'), { color: T.ink }]}>{featText(k)}</Text><Text style={type.meta('sm')}>{t('earns {0}', PERKS[k].name)}</Text></View>
          <Text style={[type.num('sm', '800'), { color: done ? T.mint : T.ink2 }]}>{`${have}/${need}`}</Text>
        </View>
      ); })}
    </View>
  );
}

// ---------- score and leaderboard ----------
const GRADE_TONE: Record<string, string> = { S: T.amber, A: T.mint, B: T.cyan, C: T.ink2 };
/** "0/3 shards · #2 all time" wraps at a dot, never inside one of its parts. */
const whole = (s: string) => s.split(' · ').map((x) => x.replace(/ /g, '\u00a0')).join(' · ');
/** The run on one line: the score, days and shards (amber where it beat your best), where it stands, and the way to the board. */
export function ScoreLine({ days, shards, best }: { days: string; shards: string; best: { days?: number; shards?: number } }) {
  const g = useGameObj();
  const st = useGame((x) => x.standing && { ...x.standing.entry, best: x.standing.best, online: x.standing.online });
  if (!st) return null;
  const on = st.online;
  const rank = on === 'off' ? t('Leaderboard offline') : on === 'sending' ? t('Posting…') : on === 'failed' ? t('Board unreachable. Your score posts next time.') : on === 'refused' ? t('The board did not accept this score.') : whole(t('#{0} in 24 h · #{1} all time', num(on.day), num(on.all)));
  const part = (text: string, up?: number) => <Text style={{ color: up ? T.amber : T.ink2 }}>{` · ${whole(text)}`}</Text>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10), minHeight: u(TOUCH) }}>
      <View accessible accessibilityLabel={`${st.best ? t('NEW BEST') : t('SCORE')} ${num(st.score)}, ${t('{0} days', days)}, ${shardsText(shards)}. ${rank}`} style={{ flex: 1 }}>
        <Text style={[type.num('md', '700'), { color: T.ink2 }]}><Text style={[type.num('xl', '900'), tabular, { color: st.best ? T.amber : T.ink }]}>{num(st.score)}</Text>{`\u00a0${t('points')}`}{part(t('{0} days', days), best.days)}{part(shardsText(shards), best.shards)}</Text>
        <Text style={type.meta('sm')}>{st.best ? <Text style={{ color: T.amber }}>{`${whole(t('NEW BEST'))} · `}</Text> : null}{rank}</Text>
      </View>
      <Press accessibilityRole="button" accessibilityLabel={t('Leaderboard')} tip={t('Leaderboard')} onPress={() => g.openBoard()}
        style={(s) => ({ flexDirection: 'row', alignItems: 'center', gap: u(6), minHeight: u(TOUCH), paddingHorizontal: u(12), borderRadius: u(r.sm), borderWidth: 1, borderColor: T.line, backgroundColor: (s as { hovered?: boolean }).hovered ? T.wellHi : 'transparent', cursor: 'pointer', ...(DOLL ? keycap({ hovered: (s as { hovered?: boolean }).hovered, pressed: s.pressed }) : null) } as never)}>
        <Text style={type.label('md')}>{t('Leaderboard')}</Text>
      </Press>
    </View>
  );
}

/** The flag at the end of a row: reports the name on it. It asks once, in words, before it does. */
function ReportKey({ id, name, ask }: { id: number; name: string; ask: boolean }) {
  const g = useGameObj();
  return (
    <Press accessibilityRole="button" accessibilityLabel={ask ? t('Hide {0} for everybody', name) : t('Report the name {0}', name)} onPress={() => g.reportName(id)} hitSlop={{ top: 4, bottom: 4, left: 4, right: 8 }}
      style={{ minWidth: u(28), height: u(BOARD_ROW - 6), paddingHorizontal: ask ? u(8) : 0, alignItems: 'center', justifyContent: 'center', borderRadius: u(r.xs), backgroundColor: ask ? T.danger : 'transparent', cursor: 'pointer' } as never}>
      {ask ? <Text style={[type.label('sm'), { color: T.ink }]}>{t('Report')}</Text> : <Icon e="report" size="sm" mono color={T.muted} />}
    </Press>
  );
}

/** The board's height: ten rows of this many points. */
const BOARD_ROWS = 10, BOARD_ROW = 34;
/** The leaderboard sheet: the shared boards of the save's mode, the last 24 hours and all time. */
export function BoardSheet({ maxWidth, maxHeight }: { maxWidth: number; maxHeight: number }) {
  const g = useGameObj();
  const b = useGame((x) => x.boardOpen && { ...x.boardOpen, online: x.board.online, ask: x.reportAsk });
  if (!b) return null;
  const tabs: { k: 'day' | 'all'; label: string }[] = [{ k: 'day', label: t('Last 24 h') }, { k: 'all', label: t('All time') }];
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.78), justifyContent: 'center', alignItems: 'center', padding: u(12) }, popFloatIn]}>
      <Press noFocus accessibilityLabel={t('Close leaderboard')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeBoard()} />
      <FocusLevel.Provider value={3}>
        <View {...dialog(t('Leaderboard'))} style={[panel, { width: '100%', maxWidth: u(maxWidth), maxHeight: u(maxHeight * 0.8), padding: u(14), gap: u(10), overflow: 'hidden' }]}>
          <SheetHead title={t('Leaderboard')} note={modeName(false)} right={<CloseBtn onPress={() => g.closeBoard()} />} />
          <View style={{ flexDirection: 'row', gap: u(6) }}>
            {tabs.map((tm) => (
              <Press key={tm.k} accessibilityRole="tab" accessibilityState={{ selected: b.kind === tm.k }} accessibilityLabel={tm.label} onPress={() => g.openBoard(tm.k)} autoFocus={b.kind === tm.k}
                style={{ flex: 1, height: u(TOUCH), alignItems: 'center', justifyContent: 'center', borderRadius: u(r.sm), borderWidth: 1, borderColor: b.kind === tm.k ? T.pick : T.line, backgroundColor: b.kind === tm.k ? `${T.pick}1c` : T.well, cursor: 'pointer', ...(DOLL ? keycap({ on: b.kind === tm.k }) : null) } as never}>
                <Text style={[type.label('md'), { color: b.kind === tm.k ? (DOLL ? T.ink : T.pick) : T.ink2 }]}>{tm.label}</Text>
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
                <View key={row.rank} style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), height: u(BOARD_ROW), paddingHorizontal: u(6), borderBottomWidth: 1, borderBottomColor: T.edge, backgroundColor: row.you ? `${T.pick}14` : 'transparent', borderRadius: u(r.xs) }}>
                  <Text style={[type.num('md', '800'), tabular, { width: u(26), color: row.rank <= 3 ? T.amber : T.muted }]}>{row.rank}</Text>
                  <Text numberOfLines={1} style={[type.label('md'), { flex: 1, color: row.you ? T.pick : T.ink }]}>{row.name}</Text>
                  {row.won ? <Icon e="door" size="sm" color={T.mint} /> : null}
                  {row.grade ? <Text style={[type.num('sm', '800'), { color: GRADE_TONE[row.grade] ?? T.ink2, width: u(12), textAlign: 'center' }]}>{row.grade}</Text> : <View style={{ width: u(12) }} />}
                  <Text style={[type.num('sm', '600'), tabular, { color: T.ink2, width: u(38), textAlign: 'right' }]}>{t('LV {0}', row.level)}</Text>
                  <Text style={[type.num('md', '800'), tabular, { width: u(62), textAlign: 'right' }]}>{num(row.score)}</Text>
                  {row.id === undefined ? null : row.you ? <View style={{ width: u(28) }} /> : <ReportKey id={row.id} name={row.name} ask={b.ask === row.id} />}
                </View>
              ))}
          </ScrollView>
        </View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}
