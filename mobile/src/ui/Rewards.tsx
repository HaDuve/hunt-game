// The reward layer on screen (decision 170): the XP strip under the needs, pops that float up from where something was
// earned, the level-up screen with your build (decision 171), and the crew's jobs in the log.
import { ScrollView, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { CONTRACTS, RARITY, SKILLS, SKILL_KEYS, TAGS, contractText, offerText, skillOffer, tagCount, luck, type Tag } from '../../../src/survival/rpg';
import { useGame, useGameObj } from './useGame';
import { JOKER_DEFS, activeBuffs } from '../../../src/survival/jokers';
/** Minutes left on a timed hack, as the strip shows it: 3h, 45m. */
const fmtLeft = (m: number) => (m >= 60 ? `${Math.round(m / 60)}h` : `${m}m`);
import { A, font, glass, grad, panel, r, RAW, T, tabular, type, u } from './theme';
import { Icon, IconText } from './Icon';
import { CloseBtn, Pips, Section, SheetHead } from './kit';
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
      <Info hint={{ title: `Level ${x.level}`, icon: 'star', tone: T.mint, text: 'Street XP: slipping past hunters, good chats, new looks, lost chases and shards all pay. Each level is a skill for this run.' }} label={`Level ${x.level}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: u(6), minWidth: 0 }}>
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
export function LevelUp({ maxWidth }: { maxWidth: number }) {
  const g = useGameObj();
  const reduced = useReducedMotion();
  const l = useGame((x) => {
    if (!x.lvl) return null;
    const o = skillOffer(x.s), rp = x.s.rpg!;
    return {
      id: x.lvl.id, level: x.lvl.level, bonus: x.lvl.bonus, phase: x.lvl.phase, ms: x.lvl.ms, left: x.lvl.left, sel: x.lvlSel,
      // Where the XP bar stood before it filled: a queued pick starts from full.
      from: x.lvl.ms === LEVEL_NEXT_MS ? 1 : 0.35,
      cards: (o ?? []).map((c) => ({ key: c.key, rarity: c.rarity, text: offerText(x.s, c), held: !!rp.skills[c.key], lit: tagCount(x.s, SKILLS[c.key].tag) + (rp.skills[c.key] ? 0 : 1) })),
    };
  });
  if (!l) return null;
  const title = l.bonus ? 'Bonus pick' : `Level ${l.level}`;
  if (l.phase === 'burst') {
    const big = l.ms === LEVEL_BURST_MS, hit = big ? 320 : 140;
    return (
      <Animated.View key={`b${l.id}`} style={[fill, { alignItems: 'center', justifyContent: 'center', backgroundColor: A.void(0.62) }, grad(`radial-gradient(60% 45% at 50% 46%, ${A.amber(0.26)}, ${A.void(0.6)} 72%)`), fadeIn(140)]}>
        <FocusLevel.Provider value={2}>
          <Press accessibilityRole="button" accessibilityLabel={`${title}. Continue to pick a skill`} autoFocus noRing sound="none" onPress={() => g.skipLevelBurst()} style={[fill, { cursor: 'pointer' } as never]} />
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
  return (
    <Animated.View key={`p${l.id}`} style={[fill, { justifyContent: 'center', alignItems: 'center', padding: u(12) }, grad(`radial-gradient(90% 60% at 50% 35%, ${A.amber(0.14)}, ${A.void(0.88)} 70%)`), reduced ? fadeIn(160) : null]}>
      <FocusLevel.Provider value={2}>
        <View style={[panel, { width: '100%', maxWidth: u(maxWidth), padding: u(14), gap: u(12), overflow: 'hidden', borderColor: `${T.amber}55` }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(12) }}>
            <Animated.View style={[{ width: u(52), height: u(52), borderRadius: u(26), alignItems: 'center', justifyContent: 'center', backgroundColor: `${T.amber}1f`, borderWidth: 2, borderColor: T.amber, boxShadow: `0 0 22px ${A.amber(0.45)}` } as never, reduced ? null : lvlNum(0)]}>
              {l.bonus ? <Icon e="star" size="xl" color={T.amber} /> : <Text style={[type.display('xxl'), tabular, { color: T.amber }]}>{String(l.level)}</Text>}
            </Animated.View>
            <View style={{ flex: 1, gap: u(3), minWidth: 0 }}>
              <Text style={[type.tele('xs', T.amber), { letterSpacing: u(2) }]}>{l.bonus ? 'CREW JOBS DONE' : 'LEVEL UP'}</Text>
              <Text numberOfLines={1} style={type.title('xl')}>{`${title}: pick a skill`}</Text>
            </View>
            {l.left ? (
              <View style={{ height: u(24), paddingHorizontal: u(9), borderRadius: r.pill, justifyContent: 'center', backgroundColor: `${T.coral}22`, borderWidth: 1, borderColor: `${T.coral}88` }}>
                <Text style={[type.num('sm', '800'), { color: T.coral }]}>{`+${l.left} next`}</Text>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', gap: u(8) }}>
            {l.cards.map((c, i) => {
              const k = SKILLS[c.key], tone = RARITY_TONE[c.rarity], tag = TAGS[k.tag], completes = c.lit === 2 || c.lit === 4;
              return (
                <Animated.View key={`${l.id}${c.key}`} style={[{ flex: 1 }, reduced ? null : flipIn(i * 70, 420)]}>
                  <Press accessibilityRole="button" accessibilityLabel={`${RARITY[c.rarity].name} ${k.name}: ${c.text}`} onPress={() => g.takeSkill(i)} sound="none" autoFocus={i === l.sel} onFocusPad={() => g.selectSkill(i)}
                    onHoverIn={() => g.selectSkill(i)}
                    style={(st) => { const hov = !!(st as { hovered?: boolean }).hovered; return [{ cursor: 'pointer' } as never, { flex: 1, alignItems: 'center', gap: u(5), paddingTop: u(12), paddingBottom: u(10), paddingHorizontal: u(6), borderRadius: u(r.sm), minHeight: u(168), borderWidth: c.rarity ? 1.5 : 1, borderColor: hov ? tone : `${tone}${c.rarity ? 'cc' : '55'}`, backgroundColor: hov ? A.white(0.09) : T.wellHi, boxShadow: c.rarity >= 1 ? `0 0 ${c.rarity >= 2 ? 22 : 12}px ${tone}${c.rarity >= 2 ? '77' : '44'}, 0 8px 18px ${A.black(0.4)}` : `0 8px 18px ${A.black(0.4)}`, transform: [{ translateY: u(st.pressed ? 1 : hov ? -3 : 0) }], transitionProperty: 'transform', transitionDuration: 140 } as never]; }}>
                    <Text style={[type.tele('micro', tone), { letterSpacing: u(1.5) }]}>{RARITY[c.rarity].name.toUpperCase()}</Text>
                    <View style={{ width: u(48), height: u(48), borderRadius: r.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: `${tone}1c`, borderWidth: 1, borderColor: `${tone}88` }}><Icon e={k.icon} size="xl" color={tone} /></View>
                    <Text style={font('md', '800', { textAlign: 'center', lineHeight: u(15) })}>{k.name}</Text>
                    <Text style={font('xs', '500', { textAlign: 'center', color: T.ink2, lineHeight: u(13) })}>{c.text}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(4), marginTop: 'auto' }}>
                      <Text style={type.tele('micro', completes ? T.amber : T.muted)}>{`${tag.name.toUpperCase()} ${c.lit}`}</Text>
                      <Text style={type.tele('micro', c.held ? T.cyan : T.mint)}>{c.held ? '· UP' : '· NEW'}</Text>
                    </View>
                  </Press>
                </Animated.View>
              );
            })}
          </View>
          <Build empty="Your first skill starts your build. Two of a tag light a set bonus, four light a bigger one." />
        </View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}

/** What you hold this run: skills by tag, lit sets, Luck. Shown on the level-up screen, never with the jokers. */
export function Build({ empty }: { empty?: string }) {
  const b = useGame((x) => {
    const rp = x.s.rpg;
    if (!rp) return null;
    const held = SKILL_KEYS.filter((k) => rp.skills[k]).map((k) => ({ k, text: SKILLS[k].text(rp.skills[k]!) }));
    const tags = (Object.keys(TAGS) as Tag[]).map((t) => ({ t, n: tagCount(x.s, t) })).filter((y) => y.n > 0);
    return held.length || tags.length ? { held, tags, luck: luck(x.s) } : null;
  });
  if (!b) return empty ? <><Section>Your build</Section><Text style={type.meta('md')}>{empty}</Text></> : null;
  return (
    <>
      <Section right={<Text style={type.tele('micro', b.luck ? T.amber : T.muted)}>{`LUCK ${b.luck}`}</Text>}>Your build</Section>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(6) }}>
        {b.tags.map(({ t, n }) => {
          const on = n >= 2, text = n >= 4 ? `${TAGS[t].two}. ${TAGS[t].four}.` : n >= 2 ? `${TAGS[t].two}. At 4: ${TAGS[t].four}.` : `At 2: ${TAGS[t].two}. At 4: ${TAGS[t].four}.`;
          return (
            <Info key={t} hint={{ title: `${TAGS[t].name} ×${n}`, icon: TAGS[t].icon, tone: on ? T.amber : T.muted, text }} label={`${TAGS[t].name} ${n}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(4), height: u(24), paddingHorizontal: u(7), borderRadius: r.pill, borderWidth: 1, borderColor: on ? T.amber : T.line, backgroundColor: on ? `${T.amber}1c` : T.well }}>
                <Text style={[type.num('xs', '800'), { color: on ? T.amber : T.ink2 }]}>{`${TAGS[t].name} ${n}`}</Text>
              </View>
            </Info>
          );
        })}
        {b.held.map(({ k, text }) => (
          <Info key={k} hint={{ title: SKILLS[k].name, sub: TAGS[SKILLS[k].tag].name, icon: SKILLS[k].icon, tone: T.mint, text }} label={SKILLS[k].name}>
            <View style={{ width: u(24), height: u(24), borderRadius: u(12), alignItems: 'center', justifyContent: 'center', backgroundColor: T.well, borderWidth: 1, borderColor: T.line }}><Icon e={SKILLS[k].icon} size="sm" color={T.mint} /></View>
          </Info>
        ))}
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
