// The conversation status (QA notes, Dec 2026): stage, ♥, patience and mood as meters you read at a glance, under the
// name of whoever you're talking to. A ♥ won pops, a ♥ or patience lost kicks and flashes red, and the last point of
// patience blinks. Each meter has a card that says what moves it (src/survival/talkStatus.ts): hover it with a mouse,
// tap or long-press it with a finger, or step through them with ◀ ▶ on a controller's d-pad.
import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { MOOD_ICON } from '../../../src/survival/sim';
import { MOOD_NAME, MOOD_TONE, TALK_STATS, statCard, type StatCard, type TalkStat, type TalkStatus, type Tone } from '../../../src/survival/talkStatus';
import { blink, flash, kick, popChip } from './anim';
import { ToolGlyph } from './glyphs';
import { HINT, useHint, type HintBody } from './hint';
import { Icon } from './Icon';
import { RING } from './focus';
import { A, font, r, T, type, u, useViewport } from './theme';
import { useGame, useGameObj } from './useGame';
import { t } from '../../../src/survival/i18n';
import { dollhouse, PAL } from '../../../src/survival/dollhouse/look';

export const TONE: Record<Tone, string> = { good: T.mint, warn: T.warn, danger: T.danger, calm: T.cyan, love: T.magenta };
const DANGER_TONE = { ok: T.mint, low: T.warn, last: T.danger } as const;
const HEART = 'M12 20.5s-8.5-5-8.5-11A4.7 4.7 0 0 1 12 6.8a4.7 4.7 0 0 1 8.5 2.7c0 6-8.5 11-8.5 11z';
const WEB = Platform.OS === 'web';

const toHint = (c: StatCard): HintBody => ({ ...c, tone: c.tone ? TONE[c.tone] : undefined });
/** What a screen reader says for each meter. */
export function statLabel(st: TalkStatus, stat: TalkStat): string {
  const p = st.patience;
  if (stat === 'tier') return t('Stage: {0}', st.tierName);
  if (stat === 'heart') return t('Likes you: {0} of 3 hearts', st.heart);
  if (stat === 'patience') return !p ? t('Patience: starts when a chat lands') : p.endless ? t('Patience: endless') : t('Patience: {0} of {1}{2}', p.left, p.max, st.danger === 'last' ? t(', one more no and they leave') : '');
  return st.mood ? t('Mood: {0}{1}', MOOD_NAME[st.mood], st.chat != null ? t(', chat lands {0} percent', Math.round(st.chat * 100)) : '') : t('Mood unknown');
}

/** Remembers the last values per person, so a change replays its animation (and a new person doesn't). React's
 *  "adjust state when a prop changes" pattern: the update happens during render, before anything is drawn. */
type Seen = { npc: number; heart: number; left: number; hk: number; pk: number; hDir: number; pDir: number };
function useChanges(npc: number, st: TalkStatus): Seen {
  const left = st.patience && !st.patience.endless ? st.patience.left : -1;
  const [p, set] = useState<Seen>({ npc, heart: st.heart, left, hk: 0, pk: 0, hDir: 0, pDir: 0 });
  if (p.npc !== npc) { const n = { npc, heart: st.heart, left, hk: 0, pk: 0, hDir: 0, pDir: 0 }; set(n); return n; }
  if (st.heart !== p.heart || left !== p.left) {
    const n = { ...p, heart: st.heart, left };
    if (st.heart !== p.heart) { n.hk++; n.hDir = Math.sign(st.heart - p.heart); }
    if (left !== p.left && p.left >= 0 && left >= 0) { n.pk++; n.pDir = Math.sign(left - p.left); }
    set(n); return n;
  }
  return p;
}

export function TalkStrip({ npc, st, compact }: { npc: number; st: TalkStatus; compact?: boolean }) {
  const g = useGameObj();
  const card = useGame((x) => x.talkCard);
  const pad = useGame((x) => x.padUsed);
  const ch = useChanges(npc, st);
  // One row of four where the dock is wide enough; a 2×2 grid on a phone, so nothing wraps unevenly.
  const wide = useViewport().width >= 480;
  // Readouts, not buttons (owner, Dec 2026): no boxes, only hairlines between them. The dollhouse look sinks each into a
  // shallow dark well instead, so it still can't be taken for one of the raised keys below it.
  const doll = dollhouse();
  const cell = (i: number): ViewStyle | undefined => compact ? undefined : doll
    ? { flexGrow: 1, flexBasis: wide ? 'auto' : '45%', backgroundColor: PAL.ink, borderRadius: u(9), borderTopWidth: 2, borderColor: PAL.rubber }
    : wide
    ? { flexGrow: 1, borderLeftWidth: i ? 1 : 0, borderColor: T.line }
    : { width: '50%', borderLeftWidth: i % 2 ? 1 : 0, borderTopWidth: i > 1 ? 1 : 0, borderColor: T.line };
  const chip = (stat: TalkStat, body: React.ReactNode, danger = false) => (
    <StatChip key={stat} stat={stat} label={statLabel(st, stat)} card={toHint(statCard(g.s, st, stat))} active={card === stat} compact={compact} danger={danger} style={cell(TALK_STATS.indexOf(stat))}>{body}</StatChip>
  );
  const p = st.patience, pTone = p?.endless ? T.magenta : DANGER_TONE[st.danger];
  const mTone = st.mood ? TONE[MOOD_TONE[st.mood]] : T.muted;
  const last = st.danger === 'last';
  const hearts = (
    <Animated.View key={`h${ch.hk}`} style={[{ flexDirection: 'row', gap: u(compact ? 1 : 2) }, ch.hk ? (ch.hDir > 0 ? popChip : kick()) : null]}>
      {[0, 1, 2].map((i) => <Heart key={i} on={i < st.heart} size={compact ? 13 : 16} />)}
    </Animated.View>
  );
  const bar = !p ? <Text style={font(compact ? 'xs' : 'sm', '700', { color: T.faint })}>–</Text>
    : p.endless ? <Text style={font(compact ? 'md' : 'lg', '900', { color: T.magenta, lineHeight: u(compact ? 14 : 18) })}>∞</Text>
      : (
        <Animated.View key={`p${ch.pk}`} style={[{ flexDirection: 'row', alignItems: 'center', gap: u(compact ? 2 : 3) }, ch.pk && ch.pDir < 0 ? kick() : ch.pk ? popChip : null]}>
          <Animated.View style={[{ flexDirection: 'row', gap: u(compact ? 2 : 3) }, last ? blink(900, 0.4) : null]}>
            {Array.from({ length: p.max }, (_, i) => (
              <View key={i} style={[{ width: u(compact ? 9 : 13), height: u(compact ? 7 : 10), borderRadius: u(2), borderWidth: 1 },
                i < p.left ? (doll ? { ...bead, backgroundColor: pTone, borderColor: pTone } : { backgroundColor: pTone, borderColor: pTone, boxShadow: `0 0 6px ${pTone}99` }) : doll ? { ...bead, backgroundColor: PAL.plum, borderColor: PAL.plumMid } : { backgroundColor: 'transparent', borderColor: A.white(0.22), borderStyle: 'dashed' }]} />
            ))}
          </Animated.View>
          {compact ? null : <Text style={[type.num('sm', '800'), { color: pTone }]}>{p.left}/{p.max}</Text>}
        </Animated.View>
      );
  const mood = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}>
      <Icon e={st.mood ? MOOD_ICON[st.mood] : '❓'} size={compact ? 'sm' : 'md'} color={mTone} />
      {compact ? null : <Text numberOfLines={1} style={font('md', '800', { color: mTone })}>{st.mood ? MOOD_NAME[st.mood] : t('Unknown')}</Text>}
      {!compact && st.chat != null ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(1) }}><Icon e="chat" size="xs" color={T.ink2} /><Text style={[type.num('xs', '700'), { color: T.ink2 }]}>{Math.round(st.chat * 100)}%</Text></View> : null}
    </View>
  );
  if (compact) {
    return (
      <View accessibilityLabel={TALK_STATS.map((k) => statLabel(st, k)).join('. ')} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}>
        {chip('heart', hearts)}
        {chip('patience', bar, last)}
        {chip('mood', mood)}
      </View>
    );
  }
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch' }, doll ? { gap: u(5) } : { borderTopWidth: 1, borderBottomWidth: 1, borderColor: T.line }]}>
      {chip('tier', <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(5) }}>
        <Text style={font('md', '800', { color: T.ink })}>{st.tierName}</Text>
        <View style={{ flexDirection: 'row', gap: u(2) }}>{[0, 1, 2, 3].map((i) => <View key={i} style={{ width: u(4), height: u(9), borderRadius: u(1), backgroundColor: i <= st.tier ? T.cyan : doll ? PAL.plumMid : A.white(0.14) }} />)}</View>
      </View>)}
      {chip('heart', hearts)}
      {chip('patience', bar, last)}
      {chip('mood', mood)}
      {pad ? <View style={{ position: 'absolute', left: u(-4), top: u(-8), flexDirection: 'row', gap: u(2) }}><ToolGlyph keys="lb" pad="left" /><ToolGlyph keys="rb" pad="right" /></View> : null}
    </View>
  );
}

/** The small headings. Not a localize() table: that skips a key named `mood`, so it stayed English. */
const kicker = (stat: TalkStat) => (stat === 'tier' ? t('Stage') : stat === 'heart' ? t('Like') : stat === 'patience' ? t('Patience') : t('Mood'));
/** One meter: hover, tap or long-press shows its card; `active` (a controller's pick) shows it until it moves on. */
function StatChip({ stat, label, card, active, compact, danger, style, children }: { stat: TalkStat; label: string; card: HintBody; active: boolean; compact?: boolean; danger?: boolean; style?: ViewStyle; children: React.ReactNode }) {
  const h = useHint(card);
  const key = typeof card === 'string' ? card : `${card.title}|${card.sub}|${card.rows?.map((x) => x[1]).join('|')}`;
  useEffect(() => { if (active) void h.show(); else h.hide(); }, [active, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const setRef = (n: unknown) => { h.ref.current = n; };
  const dangerKicker = !!danger;
  return (
    <Pressable ref={setRef as never} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={t('Shows what changes this')}
      onHoverIn={() => h.hoverIn(HINT.infoHoverMs)} onHoverOut={h.hoverOut} onPress={h.toggle} onLongPress={h.touch}
      style={(st) => [{ justifyContent: 'center', gap: u(2), borderRadius: compact ? u(r.xs) : dollhouse() ? u(9) : 0, backgroundColor: (st as { hovered?: boolean }).hovered ? A.white(0.06) : danger ? A.danger(0.12) : 'transparent' },
        compact ? { paddingHorizontal: u(3), height: u(22) } : { paddingHorizontal: u(8), paddingVertical: u(5), minHeight: u(40) },
        WEB ? ({ cursor: 'help' } as unknown as ViewStyle) : null, style, danger && !compact && dollhouse() ? { backgroundColor: T.dangerWell, borderColor: A.danger(0.35) } : null, active ? RING : null]}>
      {compact ? null : <Text style={type.tele('micro', dangerKicker ? T.danger : T.muted)}>{dangerKicker ? t('Last one') : kicker(stat)}</Text>}
      {children}
      {dangerKicker && !compact ? <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: dollhouse() && !compact ? u(9) : 0, backgroundColor: A.danger(0.35) }, flash]} /> : null}
    </Pressable>
  );
}

/** The dollhouse look's beads: a light top edge and a dark foot, like everything else in the kit. */
const bead: ViewStyle = { borderRadius: u(4), boxShadow: `inset 0 1px 0 ${A.white(0.45)}, inset 0 -2px 0 ${A.black(0.22)}` };
function Heart({ on, size }: { on: boolean; size: number }) {
  if (dollhouse()) return (
    <Svg width={u(size)} height={u(size)} viewBox="0 0 24 24">
      <Path d={HEART} fill={on ? T.magenta : PAL.plum} stroke={on ? PAL.cream : PAL.plumMid} strokeWidth={2.2} strokeLinejoin="round" />
      {on ? <Path d="M7 10.2c.2-1.3 1-2 2.2-2" fill="none" stroke={PAL.cream} strokeWidth={2} strokeLinecap="round" /> : null}
    </Svg>
  );
  return (
    <Svg width={u(size)} height={u(size)} viewBox="0 0 24 24">
      <Path d={HEART} fill={on ? T.magenta : 'none'} stroke={on ? T.magenta : A.white(0.3)} strokeWidth={2} />
    </Svg>
  );
}
