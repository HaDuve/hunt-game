// The reward layer on screen (decision 170): the XP strip under the needs, pops that float up from where something was
// earned, the level-up skill draft and your build inside the joker sheet, and the crew's jobs in the log.
import { ScrollView, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { CONTRACTS, RARITY, SKILLS, SKILL_KEYS, TAGS, contractText, offerText, skillOffer, tagCount, luck, type Tag } from '../../../src/survival/rpg';
import { useGame, useGameObj } from './useGame';
import { A, font, glass, panel, r, T, tabular, type } from './theme';
import { Icon, IconText } from './Icon';
import { CloseBtn, Pips, Section, SheetHead } from './kit';
import { FocusLevel, Press } from './focus';
import { blink, fadeIn, popChip, popFloat } from './anim';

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
        <Animated.View key={p.id} style={[{ position: 'absolute', left: p.x - 90, top: p.y, width: 180, alignItems: 'center' }, reduced ? null : popFloat(p.big ? 1500 : 1100)]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: p.big ? 9 : 0, paddingVertical: p.big ? 3 : 0, borderRadius: r.sm, backgroundColor: p.big ? A.void(0.72) : 'transparent', borderWidth: p.big ? 1 : 0, borderColor: `${POP_TONE[p.tone]}88` }}>
            {p.icon ? <Icon e={p.icon} size={p.big ? 15 : 13} color={POP_TONE[p.tone]} /> : null}
            <Text style={[type.num(p.big ? 14 : 15, '900'), { color: POP_TONE[p.tone], letterSpacing: p.big ? 1 : 0, textShadowColor: A.black(0.9), textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } }]}>{p.text}</Text>
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

/** One slim row: level, XP, the cover streak, breath while you sprint, the live score. */
export function RewardStrip() {
  const x = useGame((g) => { const i = g.rewardInfo(); return i && { ...i, k: Math.round(i.k * 50) / 50, breath: Math.round(i.breath * 20) / 20, score: i.score }; });
  if (!x) return null;
  const breathing = x.sprint || x.breath < 1;
  return (
    <View style={[glass, { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, height: 24 }]}>
      <Info hint={{ title: `Level ${x.level}`, icon: 'star', tone: T.mint, text: 'Street XP: slipping past hunters, good chats, new looks, lost chases and shards all pay. Each level is a skill for this run.' }} label={`Level ${x.level}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }}>
        <Animated.View key={x.level} style={[{ paddingHorizontal: 5, height: 16, borderRadius: r.xs, justifyContent: 'center', backgroundColor: x.picks ? T.amber : `${T.mint}22`, borderWidth: 1, borderColor: x.picks ? T.amber : `${T.mint}88` }, popChip, x.picks ? blink(900, 0.55) : null]}>
          <Text style={[type.num(10, '900'), { color: x.picks ? T.amberInk : T.mint }]}>{`LV ${x.level}`}</Text>
        </Animated.View>
        <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: T.well, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(x.k * 100)}%`, height: '100%', backgroundColor: T.mint, borderRadius: 3, transitionProperty: 'width', transitionDuration: 260 } as never} />
        </View>
      </Info>
      {breathing ? (
        <View accessible accessibilityLabel={`Breath ${Math.round(x.breath * 100)} percent`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon e="hop" size={12} color={x.winded ? T.danger : T.cyan} />
          <View style={{ width: 44, height: 6, borderRadius: 3, backgroundColor: T.well, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(x.breath * 100)}%`, height: '100%', backgroundColor: x.winded ? T.danger : T.cyan }} />
          </View>
        </View>
      ) : null}
      <Info hint={{ title: `Cover ×${x.cover}`, icon: 'hide', tone: T.mint, text: 'Stay in character and every XP gain is multiplied, up to ×5. Anything odd, or a chase, drops it to ×1.' }} label={`Cover streak times ${x.cover}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Pips n={x.cover} of={5} color={x.cover >= 5 ? T.amber : T.mint} size={6} gap={3} />
        <Text style={[type.num(11, '800'), { color: x.cover >= 5 ? T.amber : x.cover > 1 ? T.mint : T.muted }]}>{`×${x.cover}`}</Text>
      </Info>
      <Text accessibilityLabel={`Score ${x.score}`} style={[type.num(12, '800'), tabular, { color: T.ink, minWidth: 46, textAlign: 'right' }]}>{x.score.toLocaleString('en-US')}</Text>
    </View>
  );
}

/** The level-up draft inside the joker sheet: three skills, each with a rarity; tap one to take it. */
export function SkillDraft() {
  const g = useGameObj();
  const d = useGame((x) => {
    const o = skillOffer(x.s);
    return o && { picks: x.s.rpg!.picks, cards: o.map((c) => ({ key: c.key, rarity: c.rarity, text: offerText(x.s, c), lit: tagCount(x.s, SKILLS[c.key].tag) + (x.s.rpg!.skills[c.key] ? 0 : 1) })) };
  });
  if (!d) return null;
  return (
    <>
      <Section>{d.picks > 1 ? `Level up: pick a skill · ${d.picks} waiting` : 'Level up: pick a skill'}</Section>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {d.cards.map((c, i) => {
          const k = SKILLS[c.key], tone = RARITY_TONE[c.rarity], tag = TAGS[k.tag], completes = c.lit === 2 || c.lit === 4;
          return (
            <Press key={c.key} accessibilityRole="button" accessibilityLabel={`${RARITY[c.rarity].name} ${k.name}: ${c.text}`} onPress={() => g.takeSkill(i)} sound="none"
              style={(st) => [{ cursor: 'pointer' } as never, { flex: 1, alignItems: 'center', gap: 4, paddingTop: 10, paddingBottom: 9, paddingHorizontal: 6, borderRadius: r.sm, minHeight: 128, borderWidth: 1, borderColor: `${tone}${c.rarity ? 'cc' : '55'}`, backgroundColor: (st as { hovered?: boolean }).hovered ? A.white(0.09) : T.wellHi, boxShadow: c.rarity >= 2 ? `0 0 16px ${tone}66` : `0 6px 14px ${A.black(0.35)}`, transform: [{ translateY: st.pressed ? 1 : 0 }] } as never]}>
              <Text style={[type.tele(8.5, tone), { letterSpacing: 1 }]}>{RARITY[c.rarity].name.toUpperCase()}</Text>
              <View style={{ width: 40, height: 40, borderRadius: r.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: `${tone}1c`, borderWidth: 1, borderColor: `${tone}77` }}><Icon e={k.icon} size={20} color={tone} /></View>
              <Text style={font(11.5, '800', { textAlign: 'center', lineHeight: 13.5 })}>{k.name}</Text>
              <Text style={font(10, '500', { textAlign: 'center', color: T.ink2, lineHeight: 12.5 })}>{c.text}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 'auto' }}>
                <Text style={[type.tele(8.5, completes ? T.amber : T.muted)]}>{`${tag.name.toUpperCase()} ${c.lit}`}</Text>
              </View>
            </Press>
          );
        })}
      </View>
    </>
  );
}

/** What you hold this run: skills by tag, lit sets, Luck. */
export function Build() {
  const b = useGame((x) => {
    const rp = x.s.rpg;
    if (!rp) return null;
    const held = SKILL_KEYS.filter((k) => rp.skills[k]).map((k) => ({ k, text: SKILLS[k].text(rp.skills[k]!) }));
    const tags = (Object.keys(TAGS) as Tag[]).map((t) => ({ t, n: tagCount(x.s, t) })).filter((y) => y.n > 0);
    return held.length || tags.length ? { held, tags, luck: luck(x.s) } : null;
  });
  if (!b) return null;
  return (
    <>
      <Section right={<Text style={type.tele(9.5, b.luck ? T.amber : T.muted)}>{`LUCK ${b.luck}`}</Text>}>Your build</Section>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {b.tags.map(({ t, n }) => {
          const on = n >= 2, text = n >= 4 ? `${TAGS[t].two}. ${TAGS[t].four}.` : n >= 2 ? `${TAGS[t].two}. At 4: ${TAGS[t].four}.` : `At 2: ${TAGS[t].two}. At 4: ${TAGS[t].four}.`;
          return (
            <Info key={t} hint={{ title: `${TAGS[t].name} ×${n}`, icon: TAGS[t].icon, tone: on ? T.amber : T.muted, text }} label={`${TAGS[t].name} ${n}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 24, paddingHorizontal: 7, borderRadius: r.pill, borderWidth: 1, borderColor: on ? T.amber : T.line, backgroundColor: on ? `${T.amber}1c` : T.well }}>
                <Text style={[type.num(10.5, '800'), { color: on ? T.amber : T.ink2 }]}>{`${TAGS[t].name} ${n}`}</Text>
              </View>
            </Info>
          );
        })}
        {b.held.map(({ k, text }) => (
          <Info key={k} hint={{ title: SKILLS[k].name, sub: TAGS[SKILLS[k].tag].name, icon: SKILLS[k].icon, tone: T.mint, text }} label={SKILLS[k].name}>
            <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: T.well, borderWidth: 1, borderColor: T.line }}><Icon e={SKILLS[k].icon} size={13} color={T.mint} /></View>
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
    <View style={{ paddingHorizontal: 14, paddingBottom: 6, gap: 5 }}>
      <Section>Crew jobs today</Section>
      {j.map((c, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, opacity: c.done ? 0.6 : 1 }}>
          <Icon e={c.done ? 'check' : c.icon} size={15} color={c.done ? T.mint : T.cyan} />
          <View style={{ flex: 1 }}><IconText style={[type.body(12.5), c.done ? { textDecorationLine: 'line-through' } : null] as never}>{c.text}</IconText></View>
          <Text style={[type.num(11, '800'), { color: c.done ? T.mint : T.ink2 }]}>{`${c.have}/${c.need}`}</Text>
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
  const st = useGame((x) => x.standing && { ...x.standing.entry, local: x.standing.local, best: x.standing.best, online: x.standing.online });
  if (!st) return null;
  const on = st.online;
  const rank = on === 'off' ? `#${st.local} on this device` : on === 'sending' ? 'Posting…' : on === 'failed' ? `#${st.local} on this device · board unreachable` : `#${on.day} today · #${on.all} all time`;
  return (
    <View style={[{ borderWidth: 1, borderColor: st.best ? `${T.amber}88` : T.line, borderRadius: r.md, padding: 12, gap: 8, backgroundColor: T.well }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={type.tele(9.5, st.best ? T.amber : T.muted)}>{st.best ? 'NEW BEST' : 'SCORE'}</Text>
          <Text style={[type.display(34), tabular, { color: st.best ? T.amber : T.ink }]}>{st.score.toLocaleString('en-US')}</Text>
        </View>
        <Press accessibilityRole="button" accessibilityLabel="Leaderboard" tip="Leaderboard" onPress={() => g.openBoard()}
          style={(s) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: r.sm, borderWidth: 1, borderColor: T.line, backgroundColor: (s as { hovered?: boolean }).hovered ? T.wellHi : 'transparent', cursor: 'pointer' } as never)}>
          <Icon e="crown" size={17} color={T.amber} /><Text style={type.label(12.5)}>Board</Text>
        </Press>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Chip label={`Level ${st.level}`} tone={T.mint} />
        <Chip label={`${st.close} close call${st.close === 1 ? '' : 's'}`} tone={T.cyan} />
        {st.grade ? <Chip label={`Best chase ${st.grade}`} tone={GRADE_TONE[st.grade] ?? T.ink2} /> : null}
      </View>
      <Text style={type.meta(12)}>{rank}</Text>
    </View>
  );
}
const Chip = ({ label, tone }: { label: string; tone: string }) => (
  <View style={{ height: 22, paddingHorizontal: 8, borderRadius: r.pill, justifyContent: 'center', borderWidth: 1, borderColor: `${tone}66`, backgroundColor: `${tone}14` }}><Text style={[type.num(11, '700'), { color: tone }]}>{label}</Text></View>
);

/** The leaderboard sheet: today, all time (when a backend is set) and this device. */
export function BoardSheet({ maxWidth, maxHeight }: { maxWidth: number; maxHeight: number }) {
  const g = useGameObj();
  const b = useGame((x) => x.boardOpen && { ...x.boardOpen, online: x.board.online });
  if (!b) return null;
  const tabs: { k: 'day' | 'all' | 'local'; label: string }[] = [...(b.online ? [{ k: 'day' as const, label: 'Today' }, { k: 'all' as const, label: 'All time' }] : []), { k: 'local', label: 'This device' }];
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.78), justifyContent: 'center', alignItems: 'center', padding: 12 }, popFloatIn]}>
      <Press noFocus accessibilityLabel="Close leaderboard" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeBoard()} />
      <FocusLevel.Provider value={3}>
        <View style={[panel, { width: '100%', maxWidth, maxHeight: maxHeight * 0.8, padding: 14, gap: 10, overflow: 'hidden' }]}>
          <SheetHead title="Leaderboard" icon="crown" kicker="Best runs" right={<CloseBtn onPress={() => g.closeBoard()} />} />
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {tabs.map((t) => (
              <Press key={t.k} accessibilityRole="tab" accessibilityState={{ selected: b.kind === t.k }} accessibilityLabel={t.label} onPress={() => g.openBoard(t.k)} autoFocus={b.kind === t.k}
                style={{ flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: r.sm, borderWidth: 1, borderColor: b.kind === t.k ? T.amber : T.line, backgroundColor: b.kind === t.k ? `${T.amber}1c` : T.well, cursor: 'pointer' } as never}>
                <Text style={[type.label(12.5), { color: b.kind === t.k ? T.amber : T.ink2 }]}>{t.label}</Text>
              </Press>
            ))}
          </View>
          <ScrollView style={{ flexGrow: 0 }}>
            {b.loading ? <Text style={[type.meta(12.5), { paddingVertical: 14, textAlign: 'center' }]}>Loading…</Text>
              : !b.rows ? <Text style={[type.meta(12.5), { paddingVertical: 14, textAlign: 'center' }]}>The board did not answer. Try again in a moment.</Text>
              : !b.rows.length ? <Text style={[type.meta(12.5), { paddingVertical: 14, textAlign: 'center' }]}>No runs yet. Be the first.</Text>
              : b.rows.map((row) => (
                <View key={row.rank} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: T.edge, backgroundColor: row.you ? `${T.amber}14` : 'transparent', borderRadius: r.xs }}>
                  <Text style={[type.num(12.5, '800'), tabular, { width: 26, color: row.rank <= 3 ? T.amber : T.muted }]}>{row.rank}</Text>
                  <Text numberOfLines={1} style={[type.label(13), { flex: 1, color: row.you ? T.amber : T.ink }]}>{row.name}</Text>
                  {row.won ? <Icon e="door" size={13} color={T.mint} /> : null}
                  {row.grade ? <Text style={[type.num(11, '800'), { color: GRADE_TONE[row.grade] ?? T.ink2, width: 12, textAlign: 'center' }]}>{row.grade}</Text> : <View style={{ width: 12 }} />}
                  <Text style={[type.num(11, '600'), tabular, { color: T.ink2, width: 38, textAlign: 'right' }]}>{`LV ${row.level}`}</Text>
                  <Text style={[type.num(13, '800'), tabular, { width: 62, textAlign: 'right' }]}>{row.score.toLocaleString('en-US')}</Text>
                </View>
              ))}
          </ScrollView>
        </View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}
