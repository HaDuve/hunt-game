// The reward layer on screen (decision 170): the XP strip under the needs, pops that float up from where something was
// earned, the level-up screen with your build (decision 171), and the crew's jobs in the log.
import { CAT } from '../../../src/survival/names';
import { ScrollView, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { CONTRACTS, RARITY, ROMAN, SET_AT, SKILLS, SKILL_KEYS, TAGS, contractText, luck, offerRank, offerText, setTier, skillMax, skillOffer, skillRank, tagCount, type Rarity, type SkillKey, type Tag } from '../../../src/survival/rpg';
import { useGame, useGameObj } from './useGame';
import { JOKER_DEFS, activeBuffs } from '../../../src/survival/jokers';
/** Minutes left on a timed hack, as the strip shows it: 3h, 45m. */
const fmtLeft = (m: number) => (m >= 60 ? `${Math.round(m / 60)}h` : `${m}m`);
import { A, font, glass, grad, panel, r, RAW, T, tabular, type, u } from './theme';
import { Icon, IconText } from './Icon';
import { Brackets, CloseBtn, Pips, Section, SheetHead } from './kit';
import { FocusLevel, Press } from './focus';
import { blink, fadeIn, flashAt, flipIn, kick, lvlNum, lvlRays, lvlRing, popChip, popFloat, spark, xpFill } from './anim';
import { LEVEL_BURST_MS, LEVEL_NEXT_MS } from '../game/game';

const popFloatIn = fadeIn(160);
import { Info } from './hint';
import type { Pop } from '../game/game';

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
        <Animated.View key={p.id} style={[{ position: 'absolute', left: u(p.x - 90), top: u(p.y), width: u(180), alignItems: 'center' }, reduced ? null : popFloat(p.big ? 1500 : 1100)]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(4), paddingHorizontal: u(p.big ? 9 : 0), paddingVertical: u(p.big ? 3 : 0), borderRadius: u(r.sm), backgroundColor: p.big ? A.void(0.72) : 'transparent', borderWidth: p.big ? 1 : 0, borderColor: `${POP_TONE[p.tone]}88` }}>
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
  const x = useGame((g) => { const i = g.rewardInfo(); return i && { ...i, k: Math.round(i.k * 50) / 50, breath: Math.round(i.breath * 20) / 20, score: i.score, buffs: activeBuffs(g.s).map((b) => ({ j: b.j, left: Math.ceil(b.left / 5) * 5 })) }; });
  if (!x) return null;
  const breathing = x.sprint || x.breath < 1;
  return (
    <View style={[glass, { flexDirection: 'row', alignItems: 'center', gap: u(8), paddingHorizontal: u(8), height: u(24) }]}>
      <Info hint={{ title: `Level ${x.level}`, icon: 'star', tone: T.mint, text: 'Street XP: slipping past hunters, good chats, new looks, lost chases and shards all pay. Each level installs an implant for this run.' }} label={`Level ${x.level}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: u(6), minWidth: 0 }}>
        <Animated.View key={x.level} style={[{ paddingHorizontal: u(5), height: u(16), borderRadius: u(r.xs), justifyContent: 'center', backgroundColor: x.picks ? T.amber : `${T.mint}22`, borderWidth: 1, borderColor: x.picks ? T.amber : `${T.mint}88` }, popChip, x.picks ? blink(900, 0.55) : null]}>
          <Text style={[type.num('xs', '900'), { color: x.picks ? T.amberInk : T.mint }]}>{`LV ${x.level}`}</Text>
        </Animated.View>
        <View style={{ flex: 1, height: u(6), borderRadius: u(3), backgroundColor: T.well, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(x.k * 100)}%`, height: '100%', backgroundColor: T.mint, borderRadius: u(3), transitionProperty: 'width', transitionDuration: 260 } as never} />
        </View>
      </Info>
      {breathing ? (
        <View accessible accessibilityLabel={`Breath ${Math.round(x.breath * 100)} percent`} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}>
          <Icon e="hop" size="xs" color={x.winded ? T.danger : T.cyan} />
          <View style={{ width: u(44), height: u(6), borderRadius: u(3), backgroundColor: T.well, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(x.breath * 100)}%`, height: '100%', backgroundColor: x.winded ? T.danger : T.cyan }} />
          </View>
        </View>
      ) : null}
      {x.buffs.map((b) => (
        <Info key={b.j} hint={{ title: JOKER_DEFS[b.j].name, sub: `${fmtLeft(b.left)} left`, icon: JOKER_DEFS[b.j].icon, tone: T.amber, text: JOKER_DEFS[b.j].text }} label={`${JOKER_DEFS[b.j].name}, ${fmtLeft(b.left)} left`} style={{ flexDirection: 'row', alignItems: 'center', gap: u(2) }}>
          <Icon e={JOKER_DEFS[b.j].icon} size="xs" color={T.amber} />
          <Text style={[type.num('xs', '800'), tabular, { color: T.amber }]}>{fmtLeft(b.left)}</Text>
        </Info>
      ))}
      <Info hint={{ title: `Cover ×${x.cover}`, icon: 'hide', tone: T.mint, text: 'Stay in character and every XP gain is multiplied, up to ×5. Anything odd, or a chase, drops it to ×1.' }} label={`Cover streak times ${x.cover}`} style={{ flexDirection: 'row', alignItems: 'center', gap: u(5) }}>
        <Pips n={x.cover} of={5} color={x.cover >= 5 ? T.amber : T.mint} size={6} gap={3} />
        <Text style={[type.num('sm', '800'), { color: x.cover >= 5 ? T.amber : x.cover > 1 ? T.mint : T.muted }]}>{`×${x.cover}`}</Text>
      </Info>
      <Text accessibilityLabel={`Score ${x.score}`} style={[type.num('md', '800'), tabular, { color: T.ink, minWidth: u(46), textAlign: 'right' }]}>{x.score.toLocaleString('en-US')}</Text>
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
  const title = l.bonus ? 'Bonus pick' : `Level ${l.level}`;
  if (l.phase === 'burst') {
    const big = l.ms === LEVEL_BURST_MS, hit = big ? 320 : 140;
    return (
      <Animated.View key={`b${l.id}`} style={[fill, { alignItems: 'center', justifyContent: 'center', backgroundColor: A.void(0.62) }, grad(`radial-gradient(60% 45% at 50% 46%, ${A.amber(0.26)}, ${A.void(0.6)} 72%)`), fadeIn(140)]}>
        <FocusLevel.Provider value={2}>
          <Press accessibilityRole="button" accessibilityLabel={`${title}. Continue to pick an ${CAT.skill.one}`} autoFocus noRing sound="none" onPress={() => g.skipLevelBurst()} style={[fill, { cursor: 'pointer' } as never]} />
        </FocusLevel.Provider>
        <Animated.View pointerEvents="none" style={[{ alignItems: 'center', justifyContent: 'center' }, kick(hit)]}>
          <Animated.View style={[{ position: 'absolute', width: u(560), height: u(560), borderRadius: u(280) }, grad(`repeating-conic-gradient(from 0deg, ${A.amber(0.22)} 0deg 7deg, transparent 7deg 22deg)`), { maskImage: 'radial-gradient(circle, black 18%, transparent 68%)', WebkitMaskImage: 'radial-gradient(circle, black 18%, transparent 68%)' } as never, lvlRays(big ? 2400 : 1200)]} />
          <Animated.View style={[{ position: 'absolute', width: u(150), height: u(150), borderRadius: u(75), borderWidth: 3, borderColor: T.amber }, lvlRing(hit)]} />
          {big ? <Animated.View style={[{ position: 'absolute', width: u(150), height: u(150), borderRadius: u(75), borderWidth: 2, borderColor: T.mint }, lvlRing(hit + 140, 1100)]} /> : null}
          {SPARKS.map((p, i) => (
            <Animated.View key={i} style={[{ position: 'absolute', width: u(p.size), height: u(p.size), backgroundColor: p.tone, borderRadius: u(1), boxShadow: `0 0 10px ${p.tone}` } as never, spark(p.dx * (big ? 1 : 0.7), p.dy * (big ? 1 : 0.7), p.delay - 320 + hit)]} />
          ))}
          <View style={[{ position: 'absolute', width: u(340), height: u(340), borderRadius: u(170) }, grad(`radial-gradient(circle, ${A.void(0.82)} 30%, transparent 70%)`)]} />
          <Animated.View style={[{ alignItems: 'center', gap: u(2) }, lvlNum(Math.max(0, hit - 160))]}>
            <Text style={[type.tele('md', T.amber), { letterSpacing: u(6) }]}>{l.bonus ? 'CREW JOBS DONE' : 'LEVEL UP'}</Text>
            <Text style={[type.display(l.bonus ? 'big' : 'giant'), tabular, { color: T.amber, lineHeight: u(l.bonus ? 72 : 124), textShadowColor: A.amber(0.85), textShadowRadius: u(28), textShadowOffset: { width: 0, height: 0 } }]}>{l.bonus ? 'BONUS' : String(l.level)}</Text>
          </Animated.View>
          <View style={{ width: u(220), height: u(8), marginTop: u(14), borderRadius: u(4), backgroundColor: T.well, overflow: 'hidden', borderWidth: 1, borderColor: `${T.amber}55` }}>
            <Animated.View style={[{ height: '100%', backgroundColor: T.mint, borderRadius: u(4) }, xpFill(l.from, 60, big ? 300 : 120)]} />
            <Animated.View style={[fill, { backgroundColor: RAW.white }, flashAt(hit - 20, 420)]} />
          </View>
          {l.left ? <Text style={[type.tele('xs', T.ink2), { marginTop: u(12) }]}>{`+${l.left} MORE WAITING`}</Text> : null}
        </Animated.View>
        <Animated.View pointerEvents="none" style={[fill, { backgroundColor: A.amber(0.5) }, flashAt(hit, 360, big ? 0.55 : 0.3)]} />
      </Animated.View>
    );
  }
  const sel = l.cards[l.sel];
  return (
    <Animated.View key={`p${l.id}`} style={[fill, { justifyContent: 'center', alignItems: 'center', padding: u(12) }, grad(`radial-gradient(90% 60% at 50% 35%, ${A.amber(0.14)}, ${A.void(0.88)} 70%)`), reduced ? fadeIn(160) : null]}>
      <FocusLevel.Provider value={2}>
        <ScrollView style={{ width: '100%', maxWidth: u(maxWidth), maxHeight: maxHeight ? u(maxHeight) : undefined, flexGrow: 0 }} contentContainerStyle={{ flexGrow: 0 }} showsVerticalScrollIndicator={false}>
        <View style={[panel, { width: '100%', padding: u(14), gap: u(12), overflow: 'hidden', borderColor: `${T.amber}55` }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(12) }}>
            <Animated.View style={[{ width: u(52), height: u(52), borderRadius: u(26), alignItems: 'center', justifyContent: 'center', backgroundColor: `${T.amber}1f`, borderWidth: 2, borderColor: T.amber, boxShadow: `0 0 22px ${A.amber(0.45)}` } as never, reduced ? null : lvlNum(0)]}>
              {l.bonus ? <Icon e="star" size="xl" color={T.amber} /> : <Text style={[type.display('xxl'), tabular, { color: T.amber }]}>{String(l.level)}</Text>}
            </Animated.View>
            <View style={{ flex: 1, gap: u(3), minWidth: 0 }}>
              <Text style={[type.tele('xs', T.amber), { letterSpacing: u(2) }]}>{l.bonus ? 'CREW JOBS DONE' : 'LEVEL UP'}</Text>
              <Text numberOfLines={1} style={type.title('xl')}>{`${title}: pick an ${CAT.skill.one}`}</Text>
            </View>
            {l.left ? (
              <View accessible accessibilityLabel={`${l.left} more level-up${l.left === 1 ? '' : 's'} waiting`} style={{ height: u(26), paddingHorizontal: u(9), borderRadius: r.pill, flexDirection: 'row', alignItems: 'center', gap: u(5), backgroundColor: `${T.coral}22`, borderWidth: 1, borderColor: `${T.coral}88` }}>
                <Text style={type.tele('micro', T.coral)}>NEXT</Text>
                <Pips n={Math.min(5, l.left)} of={Math.min(5, l.left)} color={T.coral} size={7} gap={3} square />
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', gap: u(8) }}>
            {l.cards.map((c, i) => {
              const k = SKILLS[c.key], tone = RARITY_TONE[c.rarity], tag = TAGS[k.tag], on = i === l.sel;
              const tier = setTier(c.lit), completes = !c.held && setTier(c.lit - 1) < tier;
              return (
                <Animated.View key={`${l.id}${c.key}`} style={[{ flex: 1 }, reduced ? null : flipIn(i * 70, 420)]}>
                  <Press accessibilityRole="button" accessibilityLabel={`${RARITY[c.rarity].name} ${k.name}, ${c.rank.to >= c.rank.max ? 'max rank' : `rank ${c.rank.to} of ${c.rank.max}`}: ${c.text}${completes ? `. Lights the ${tag.name} ${tier === 2 ? 'full set' : 'set'}` : ''}`} onPress={() => g.takeSkill(i)} sound="none" autoFocus={i === l.sel} onFocusPad={() => g.selectSkill(i)}
                    onHoverIn={() => g.selectSkill(i)}
                    style={(st) => [{ cursor: 'pointer' } as never, { flex: 1, alignItems: 'center', gap: u(6), paddingTop: u(10), paddingBottom: u(10), paddingHorizontal: u(6), borderRadius: u(r.sm), minHeight: u(196), borderWidth: on ? 2 : c.rarity ? 1.5 : 1, borderColor: on ? tone : `${tone}${c.rarity ? 'aa' : '55'}`, backgroundColor: on ? A.white(0.1) : T.wellHi, boxShadow: `${c.rarity >= 1 || on ? `0 0 ${on ? 26 : c.rarity >= 2 ? 22 : 12}px ${tone}${on ? '88' : c.rarity >= 2 ? '77' : '44'}, ` : ''}0 8px 18px ${A.black(0.4)}`, transform: [{ translateY: u(st.pressed ? 1 : on ? -4 : 0) }], transitionProperty: 'transform, box-shadow', transitionDuration: 140 } as never]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(3) }}>
                      <Chevrons n={c.rarity + 1} tone={tone} />
                      <Text style={[type.tele('micro', tone), { letterSpacing: u(1.5) }]}>{RARITY[c.rarity].name.toUpperCase()}</Text>
                    </View>
                    <View style={{ width: u(46), height: u(46), borderRadius: r.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: `${tone}1c`, borderWidth: 1, borderColor: `${tone}88` }}><Icon e={k.icon} size="xl" color={tone} /></View>
                    <Text style={font('md', '800', { textAlign: 'center', lineHeight: u(15) })}>{k.name}</Text>
                    <RankBadge from={c.rank.from} to={c.rank.to} max={c.rank.max} tone={tone} held={c.held} />
                    <Text style={font('xs', '500', { textAlign: 'center', color: T.ink2, lineHeight: u(13) })}>{c.text}</Text>
                    <View style={{ alignItems: 'center', gap: u(3), marginTop: 'auto', paddingTop: u(6), borderTopWidth: 1, borderTopColor: T.edge, alignSelf: 'stretch' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}>
                        <Icon e={tag.icon} size="xs" color={completes ? T.amber : T.muted} />
                        <Text style={type.tele('micro', completes ? T.amber : T.muted)}>{tag.name.toUpperCase()}</Text>
                      </View>
                      <Track n={c.held ? c.lit : c.lit - 1} to={c.lit} max={SET_AT[1]} stars={SET_AT} tone={tone} size={7} />
                      {completes ? <Text style={type.tele('micro', T.amber)}>{tier === 2 ? '★★ FULL SET' : '★ SET LIT'}</Text> : null}
                    </View>
                  </Press>
                </Animated.View>
              );
            })}
          </View>
          <Build preview={sel ? { key: sel.key, rarity: sel.rarity, held: sel.held, to: sel.rank.to } : undefined} />
        </View>
        </ScrollView>
      </FocusLevel.Provider>
    </Animated.View>
  );
}

/** Rarity as chevrons: one for common, up to four for legendary. */
function Chevrons({ n, tone }: { n: number; tone: string }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {Array.from({ length: n }, (_, i) => <Text key={i} style={[type.num('xs', '900'), { color: tone, marginLeft: i ? u(-2) : 0, lineHeight: u(12) }]}>›</Text>)}
    </View>
  );
}

/** A skill's rank on its path: Roman numeral (or MAX), with the ranks this pick would add drawn in its rarity's colour. */
function RankBadge({ from, to, max, tone, held }: { from: number; to: number; max: number; tone: string; held: boolean }) {
  const top = to >= max;
  return (
    <View style={{ alignItems: 'center', gap: u(3) }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: u(4), rowGap: u(2) }}>
        {held ? <Text style={type.tele('micro', T.muted)}>{ROMAN[from]}</Text> : <Text style={type.tele('micro', T.mint)}>NEW</Text>}
        <Text style={type.tele('micro', T.muted)}>›</Text>
        <View style={{ paddingHorizontal: u(5), height: u(16), borderRadius: u(r.xs), justifyContent: 'center', backgroundColor: top ? T.amber : `${tone}22`, borderWidth: 1, borderColor: top ? T.amber : `${tone}99` }}>
          <Text style={[type.tele('micro', top ? T.amberInk : tone), { letterSpacing: u(1) }]}>{top ? 'MAX' : `RANK ${ROMAN[to]}`}</Text>
        </View>
      </View>
      <Track n={from} to={to} max={max} tone={tone} size={6} />
    </View>
  );
}

/** A path of `max` nodes joined by a line: `n` lit, the nodes up to `to` about to light (in `tone`, pulsing), the rest
 *  dark. Nodes in `stars` (1-based) are drawn as stars: the set bonuses on a tag's path. */
export function Track({ n, to = n, max, tone = T.mint, stars = [], size = 8, lit = T.mint }: { n: number; to?: number; max: number; tone?: string; stars?: readonly number[]; size?: number; lit?: string }) {
  const reduced = useReducedMotion();
  return (
    <View accessible accessibilityLabel={`${Math.min(n, max)} of ${max}${to > n ? `, up to ${Math.min(to, max)}` : ''}`} style={{ flexDirection: 'row', alignItems: 'center' }}>
      {Array.from({ length: max }, (_, i) => {
        const at = i + 1, on = at <= n, gain = !on && at <= to, star = stars.includes(at);
        const c = gain ? tone : on ? (star ? T.amber : lit) : T.faint;
        const sz = u(star ? size + 5 : size);
        return (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
            {i ? <View style={{ width: u(size * 0.9), height: u(1.5), backgroundColor: at <= n ? lit : gain ? tone : T.line }} /> : null}
            <Animated.View style={[gain && !reduced ? blink(900, 0.35) : null]}>
              {star ? <Icon e="star" size={(star ? size + 5 : size)} color={c} weight={on || gain ? 2.4 : 1.4} style={on || gain ? ({ filter: `drop-shadow(0 0 4px ${c})` } as never) : undefined} />
                : <View style={[{ width: sz, height: sz, transform: [{ rotate: '45deg' }], borderWidth: 1, borderColor: c, backgroundColor: on || gain ? c : 'transparent' }, on || gain ? ({ boxShadow: `0 0 6px ${c}` } as never) : null]} />}
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
}

const TAG_KEYS = Object.keys(TAGS) as Tag[];
/** The most Luck a run can reach: the skill's top, the Tech set and a full cover streak. */
const LUCK_MAX = SKILLS.luck.cap + 2;

/** Your build (decision 179): one path per tag with its set stars, the skills you hold on it with their ranks, the bonus
 *  it lights and the next one, and Luck. `preview` is the card under the cursor: its tag's row lights up and shows where
 *  the pick lands. Shown on the level-up screen, never with the jokers. */
export function Build({ preview }: { preview?: { key: SkillKey; rarity: Rarity; held: boolean; to: number } }) {
  const b = useGame((x) => {
    const rp = x.s.rpg;
    if (!rp) return null;
    return {
      luck: luck(x.s),
      tags: TAG_KEYS.map((t) => ({ t, n: tagCount(x.s, t), skills: SKILL_KEYS.filter((k) => rp.skills[k] && SKILLS[k].tag === t).map((k) => ({ k, rank: skillRank(k, rp.skills[k]!), max: skillMax(k), text: SKILLS[k].text(rp.skills[k]!) })) })),
    };
  });
  if (!b) return null;
  const pTag = preview ? SKILLS[preview.key].tag : null;
  return (
    <View style={{ borderRadius: u(r.sm), borderWidth: 1, borderColor: `${T.mint}44`, backgroundColor: A.mint(0.04), padding: u(10), gap: u(6) }}>
      <Brackets color={T.mint} len={10} weight={2} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
        <Icon e="hacker" size="sm" color={T.mint} />
        <Text style={[type.tele('xs', T.mint), { letterSpacing: u(2) }]}>YOUR BUILD</Text>
        <View style={{ flex: 1, height: u(1), backgroundColor: `${T.mint}33` }} />
        <Info hint={{ title: `Luck ${b.luck}`, icon: '🍀', tone: T.amber, text: `Luck lifts the odds of rare, epic and legendary ${CAT.skill.many} and loot.`, rows: [['🍀', `${SKILLS.luck.name} adds up to ${SKILLS.luck.cap}`], ['📟', `${TAGS.tech.name} set adds 1`], ['🫥', 'A full cover streak adds 1']] }} label={`Luck ${b.luck} of ${LUCK_MAX}`} style={{ flexDirection: 'row', alignItems: 'center', gap: u(5) }}>
          <Icon e="🍀" size="sm" color={b.luck ? T.amber : T.muted} />
          <Pips n={b.luck} of={LUCK_MAX} color={T.amber} size={6} gap={2} />
        </Info>
      </View>
      {b.tags.map(({ t, n, skills }) => {
        const d = TAGS[t], tier = setTier(n), hot = pTag === t, gain = hot && !preview!.held ? 1 : 0;
        const next = tier === 0 ? d.two : tier === 1 ? d.four : null;
        const hint = { title: d.name, sub: `${Math.min(n, SET_AT[1])} of ${SET_AT[1]} on the path`, icon: d.icon, tone: tier ? T.amber : T.muted, text: `Every ${CAT.skill.one} and ${CAT.perk.one} of this kind moves you along. Stars are set bonuses.`, rows: [[tier >= 1 ? 'star' : 'lock', d.two], [tier >= 2 ? 'star' : 'lock', d.four]] as [string, string][] };
        return (
          <Info key={t} hint={hint} label={`${d.name}: ${n} of ${SET_AT[1]}`}>
            <View style={[{ borderRadius: u(r.xs), paddingVertical: u(5), paddingHorizontal: u(7), gap: u(3), borderWidth: 1, borderColor: hot ? RARITY_TONE[preview!.rarity] : tier ? `${T.amber}33` : 'transparent', backgroundColor: hot ? A.white(0.06) : tier ? A.amber(0.05) : T.well }, { transitionProperty: 'border-color, background-color', transitionDuration: 140 } as never]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(7) }}>
                <Icon e={d.icon} size="sm" color={tier ? T.amber : n ? T.ink2 : T.faint} />
                <Text style={[type.tele('micro', tier ? T.amber : n ? T.ink2 : T.muted), { width: u(52) }]}>{d.name.toUpperCase()}</Text>
                <Track n={n} to={n + gain} max={SET_AT[1]} stars={SET_AT} tone={hot ? RARITY_TONE[preview!.rarity] : T.mint} size={7} />
                {n > SET_AT[1] ? <Text style={type.tele('micro', T.amber)}>{`+${n - SET_AT[1]}`}</Text> : null}
                <View style={{ flex: 1 }} />
                {skills.map((x) => {
                  const pv = hot && preview!.key === x.k, tone = pv ? RARITY_TONE[preview!.rarity] : x.rank >= x.max ? T.amber : T.mint;
                  return (
                    <View key={x.k} accessible accessibilityLabel={`${SKILLS[x.k].name} rank ${x.rank} of ${x.max}`} style={{ alignItems: 'center', gap: u(2) }}>
                      <View style={{ width: u(22), height: u(22), borderRadius: u(11), alignItems: 'center', justifyContent: 'center', backgroundColor: pv ? `${tone}22` : T.well, borderWidth: 1, borderColor: pv ? tone : x.rank >= x.max ? `${T.amber}99` : T.line }}><Icon e={SKILLS[x.k].icon} size="xs" color={tone} /></View>
                      <Track n={x.rank} to={pv ? preview!.to : x.rank} max={x.max} tone={tone} lit={x.rank >= x.max ? T.amber : T.mint} size={3} />
                    </View>
                  );
                })}
                {hot && !preview!.held ? (
                  <View style={{ alignItems: 'center', gap: u(2), opacity: 0.9 }}>
                    <View style={{ width: u(22), height: u(22), borderRadius: u(11), alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: RARITY_TONE[preview!.rarity] }}><Icon e={SKILLS[preview!.key].icon} size="xs" color={RARITY_TONE[preview!.rarity]} /></View>
                    <Track n={0} to={preview!.to} max={skillMax(preview!.key)} tone={RARITY_TONE[preview!.rarity]} size={3} />
                  </View>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: u(10), rowGap: u(1) }}>
                {tier ? <Bonus stars={tier} text={tier === 2 ? `${d.two} · ${d.four}` : d.two} on /> : null}
                {next ? <Bonus stars={tier + 1} text={next} /> : null}
              </View>
            </View>
          </Info>
        );
      })}
    </View>
  );
}
/** A set bonus line: lit ones in amber, the next one dim with outline stars. */
const Bonus = ({ stars, text, on }: { stars: number; text: string; on?: boolean }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(4), flexShrink: 1 }}>
    {Array.from({ length: stars }, (_, i) => <Icon key={i} e="star" size="xxs" color={on ? T.amber : T.faint} weight={on ? 2.4 : 1.4} />)}
    <Text style={font('xs', on ? '700' : '500', { color: on ? T.amber : T.muted, flexShrink: 1 })}>{text}</Text>
  </View>
);

/** Today's crew jobs, at the top of the log. */
export function Jobs() {
  const j = useGame((x) => x.s.rpg?.contracts.map((c) => ({ icon: CONTRACTS[c.key].icon, text: contractText(c), have: Math.min(c.have, c.need), need: c.need, done: c.done })) ?? null);
  if (!j?.length) return null;
  return (
    <View style={{ paddingHorizontal: u(14), paddingBottom: u(6), gap: u(5) }}>
      <Section>Crew jobs today</Section>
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
  const rank = on === 'off' ? 'Leaderboard offline' : on === 'sending' ? 'Posting…' : on === 'failed' ? 'Board unreachable, not posted' : `#${on.day} today · #${on.all} all time`;
  return (
    <View style={[{ borderWidth: 1, borderColor: st.best ? `${T.amber}88` : T.line, borderRadius: u(r.md), padding: u(12), gap: u(8), backgroundColor: T.well }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
        <View style={{ flex: 1 }}>
          <Text style={type.tele('micro', st.best ? T.amber : T.muted)}>{st.best ? 'NEW BEST' : 'SCORE'}</Text>
          <Text style={[type.display('d2'), tabular, { color: st.best ? T.amber : T.ink }]}>{st.score.toLocaleString('en-US')}</Text>
        </View>
        <Press accessibilityRole="button" accessibilityLabel="Leaderboard" tip="Leaderboard" onPress={() => g.openBoard()}
          style={(s) => ({ flexDirection: 'row', alignItems: 'center', gap: u(6), height: u(40), paddingHorizontal: u(12), borderRadius: u(r.sm), borderWidth: 1, borderColor: T.line, backgroundColor: (s as { hovered?: boolean }).hovered ? T.wellHi : 'transparent', cursor: 'pointer' } as never)}>
          <Icon e="crown" size="md" color={T.amber} /><Text style={type.label('md')}>Board</Text>
        </Press>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(6) }}>
        <Chip label={`Level ${st.level}`} tone={T.mint} />
        <Chip label={`${st.close} close call${st.close === 1 ? '' : 's'}`} tone={T.cyan} />
        {st.grade ? <Chip label={`Best chase ${st.grade}`} tone={GRADE_TONE[st.grade] ?? T.ink2} /> : null}
      </View>
      <Text style={type.meta('md')}>{rank}</Text>
    </View>
  );
}
const Chip = ({ label, tone }: { label: string; tone: string }) => (
  <View style={{ height: u(22), paddingHorizontal: u(8), borderRadius: r.pill, justifyContent: 'center', borderWidth: 1, borderColor: `${tone}66`, backgroundColor: `${tone}14` }}><Text style={[type.num('sm', '700'), { color: tone }]}>{label}</Text></View>
);

/** The leaderboard sheet: the shared boards, today and all time. */
export function BoardSheet({ maxWidth, maxHeight }: { maxWidth: number; maxHeight: number }) {
  const g = useGameObj();
  const b = useGame((x) => x.boardOpen && { ...x.boardOpen, online: x.board.online });
  if (!b) return null;
  const tabs: { k: 'day' | 'all'; label: string }[] = [{ k: 'day', label: 'Today' }, { k: 'all', label: 'All time' }];
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.78), justifyContent: 'center', alignItems: 'center', padding: u(12) }, popFloatIn]}>
      <Press noFocus accessibilityLabel="Close leaderboard" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeBoard()} />
      <FocusLevel.Provider value={3}>
        <View style={[panel, { width: '100%', maxWidth: u(maxWidth), maxHeight: u(maxHeight * 0.8), padding: u(14), gap: u(10), overflow: 'hidden' }]}>
          <SheetHead title="Leaderboard" icon="crown" kicker="Best runs" right={<CloseBtn onPress={() => g.closeBoard()} />} />
          <View style={{ flexDirection: 'row', gap: u(6) }}>
            {tabs.map((t) => (
              <Press key={t.k} accessibilityRole="tab" accessibilityState={{ selected: b.kind === t.k }} accessibilityLabel={t.label} onPress={() => g.openBoard(t.k)} autoFocus={b.kind === t.k}
                style={{ flex: 1, height: u(36), alignItems: 'center', justifyContent: 'center', borderRadius: u(r.sm), borderWidth: 1, borderColor: b.kind === t.k ? T.amber : T.line, backgroundColor: b.kind === t.k ? `${T.amber}1c` : T.well, cursor: 'pointer' } as never}>
                <Text style={[type.label('md'), { color: b.kind === t.k ? T.amber : T.ink2 }]}>{t.label}</Text>
              </Press>
            ))}
          </View>
          <ScrollView style={{ flexGrow: 0 }}>
            {b.loading ? <Text style={[type.meta('md'), { paddingVertical: u(14), textAlign: 'center' }]}>Loading…</Text>
              : !b.rows ? <Text style={[type.meta('md'), { paddingVertical: u(14), textAlign: 'center' }]}>{b.online ? 'The board did not answer. Try again in a moment.' : 'The leaderboard is offline.'}</Text>
              : !b.rows.length ? <Text style={[type.meta('md'), { paddingVertical: u(14), textAlign: 'center' }]}>No runs yet. Be the first.</Text>
              : b.rows.map((row) => (
                <View key={row.rank} style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), paddingVertical: u(7), paddingHorizontal: u(6), borderBottomWidth: 1, borderBottomColor: T.edge, backgroundColor: row.you ? `${T.amber}14` : 'transparent', borderRadius: u(r.xs) }}>
                  <Text style={[type.num('md', '800'), tabular, { width: u(26), color: row.rank <= 3 ? T.amber : T.muted }]}>{row.rank}</Text>
                  <Text numberOfLines={1} style={[type.label('md'), { flex: 1, color: row.you ? T.amber : T.ink }]}>{row.name}</Text>
                  {row.won ? <Icon e="door" size="sm" color={T.mint} /> : null}
                  {row.grade ? <Text style={[type.num('sm', '800'), { color: GRADE_TONE[row.grade] ?? T.ink2, width: u(12), textAlign: 'center' }]}>{row.grade}</Text> : <View style={{ width: u(12) }} />}
                  <Text style={[type.num('sm', '600'), tabular, { color: T.ink2, width: u(38), textAlign: 'right' }]}>{`LV ${row.level}`}</Text>
                  <Text style={[type.num('md', '800'), tabular, { width: u(62), textAlign: 'right' }]}>{row.score.toLocaleString('en-US')}</Text>
                </View>
              ))}
          </ScrollView>
        </View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}
