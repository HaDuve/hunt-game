// The bottom dock (decisions 68, 71, 72): everything you tap sits in the thumb zone. From the top: the
// first-time tip card or the choice sheet or the "doing" line, then 📜 🗺️, the speed control and
// the 🃏 joker button on the far right (quickest for the thumb).
// With thumb sticks (QA notes) the dock never changes height, so nothing under the thumbs moves: a slim "doing" line, then
// a clear row for the stick and the right-thumb area (where action menus open, see Thumbs), then the tool row.
import { CAT, DECK } from '../../../src/survival/names';
import { Pressable, Text, View } from 'react-native';
import { Press } from './focus';
import { feel } from './feel';
import { PadGlyph, ToolGlyph } from './glyphs';
import { Letter } from './Letters';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { STREET_TIPS, TIPS } from '../game/game';
import { finePointerNow } from './pointerMode';
import { jokerWait } from '../../../src/survival/sim';
import { A, DOLL, font, glass, r, RAW, T, TOUCH, type, u, ut, word } from './theme';
import { jglow, jtook, pop, rise, spin } from './anim';
import Svg, { Circle } from 'react-native-svg';
import { Icon } from './Icon';
import { Btn, CloseBtn, IconBtn, Kicker } from './kit';
import { HR, hudKey, plate, stickCap, token, well } from './hudLook';
import { TalkStrip } from './TalkStrip';
import { t, localize } from '../../../src/survival/i18n';
import { bare } from '../../../src/survival/street';

/** The fixed dock layout for thumb sticks: the stage's height, and the clear row for the sticks (0 when they sit beside
 *  the dock instead, on wide screens). */
export type DockFrame = { stage: number; row: number };
export function Dock({ frame }: { frame: DockFrame | null }) {
  const g = useGameObj();
  const test = useGame((x) => bare(x.s));
  const mode = useGame((x) => (x.tip ? 'tip' : x.curMenu() ? 'sheet' : 'doing'));
  // No "doing" line (owner, Dec 2026: the space matters more): the dock shows a tip, the choice sheet, or just its tools.
  const body = mode === 'tip' ? <TipCard /> : mode === 'sheet' ? <Sheet /> : null;
  const tools = (
    <View style={{ flexDirection: 'row', gap: u(6), alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', gap: u(6) }}>
        <LogTool />
        <IconBtn noFocus icon="map" label={t('City map')} tip={t('City map: districts, signals, your route')} onPress={() => g.toggleMap()} size={TOUCH} pad="map" sound="none" />
      </View>
      <Speeds />
      {test ? null : <JokerButton />}
    </View>
  );
  const shell = DOLL ? [plate(), { padding: u(8), paddingBottom: u(10) }] : [glass, { padding: u(8), borderRadius: u(r.lg) }];
  if (!frame) return <View style={[shell, { gap: u(8) }]}>{body}{tools}</View>;
  // Thumb sticks: the action menu lives in the right-thumb area (Thumbs), and a first-time tip floats above the dock
  // without changing its height.
  return (
    <View pointerEvents="box-none">
      {mode === 'tip' ? <View style={[shell, { position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: u(8) }]}><TipCard /></View> : null}
      {frame.row ? <View pointerEvents="none" style={{ height: u(frame.row) }} /> : <View pointerEvents="none" style={{ height: u(7) }} />}
      <View style={shell}>{tools}</View>
    </View>
  );
}

function LogTool() {
  const g = useGameObj();
  const unread = useGame((x) => x.unread);
  return <IconBtn noFocus icon="log" label={t('What happened')} tip={unread ? t('Log: {0} new', unread) : t('Log: what happened')} onPress={() => g.toggleLog()} badge={unread ? Math.min(9, unread) : null} size={TOUCH} pad="log" sound="none" />;
}

const SPEEDS = ['pause', 'play', 'fast'], SPEED_NAMES = localize(['Pause', 'Normal speed', 'Fast forward']);
/** A segmented control: the lit segment is the speed you're at. */
function Speeds() {
  const g = useGameObj();
  const on = useGame((x) => x.shownSpeed());
  // Dollhouse: a slide switch. The thumb of the speed you're at stands proud of its slot, the others are printed in the slot.
  if (DOLL) return (
    <View style={[well(HR.key + 2), { flexDirection: 'row', padding: u(3), paddingBottom: u(5), alignItems: 'center' }]}>
      {SPEEDS.map((l, i) => (
        <Press noFocus key={l} accessibilityRole="button" accessibilityLabel={SPEED_NAMES[i]} accessibilityState={{ selected: on === i }} onPress={() => g.setSpeed(i)} sound="none" tip={SPEED_NAMES[i]} noScale
          style={(st) => { const hov = !!(st as { hovered?: boolean }).hovered; return [{ minWidth: u(40), height: ut(TOUCH - 8), alignItems: 'center', justifyContent: 'center', cursor: 'pointer' } as never,
            on === i ? [stickCap(), { borderRadius: u(HR.key) }] : { borderRadius: u(HR.key), backgroundColor: hov || st.pressed ? T.wellHi : 'transparent' }]; }}>
          <Icon e={l} size="md" color={on === i ? T.bg : T.ink2} />
        </Press>
      ))}
      <ToolGlyph keys="rb" pad="right" style={{ position: 'absolute', bottom: u(-8), right: u(-6) }} />
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', gap: u(2), padding: u(3), alignItems: 'center', backgroundColor: T.well, borderWidth: 1, borderColor: T.line, borderRadius: u(r.sm) }}>
      {SPEEDS.map((l, i) => (
        <Press noFocus key={l} accessibilityRole="button" accessibilityLabel={SPEED_NAMES[i]} accessibilityState={{ selected: on === i }} onPress={() => g.setSpeed(i)} sound="none" tip={SPEED_NAMES[i]} noScale
          style={(st) => { const hov = !!(st as { hovered?: boolean }).hovered && on !== i; return { minWidth: u(36), height: ut(TOUCH - 8), paddingHorizontal: u(6), borderRadius: u(r.xs), alignItems: 'center', justifyContent: 'center', borderWidth: 1, cursor: 'pointer',
            backgroundColor: on === i ? `${T.cyan}22` : hov ? A.white(0.08) : 'transparent', borderColor: on === i ? `${T.cyan}88` : hov ? T.lineHi : 'transparent', transform: [{ translateY: u(st.pressed ? 1 : 0) }, { scale: st.pressed ? 0.94 : 1 }] } as never; }}>
          <Icon e={l} size="sm" color={on === i ? T.cyan : T.muted} />
        </Press>
      ))}
      <ToolGlyph keys="rb" pad="right" style={{ position: 'absolute', bottom: u(-8), right: u(-6) }} />
    </View>
  );
}

function JokerButton() {
  const g = useGameObj();
  // Ready to play (Burner phone jokers can be recharging).
  const j = useGame((x) => ({ n: x.s.jokers.filter((k) => !jokerWait(x.s, k)).length, draft: !!x.s.draft, took: x.jokerTook }));
  const glow = j.took > 0 && Date.now() - j.took < 1000;
  const look = DOLL ? { ...hudKey(j.draft ? { tone: T.amber, lit: true } : j.n ? { tone: T.amber } : {}), ...(j.draft || j.n ? null : { opacity: 0.7 }) } : j.draft ? { backgroundColor: T.amber, borderColor: RAW.xffe08a } : !j.n ? { backgroundColor: T.well, borderColor: T.line, opacity: 0.65 } : { backgroundColor: `${T.amber}1a`, borderColor: `${T.amber}88` };
  return (
    <Press noFocus accessibilityRole="button" accessibilityLabel={t('{0}, {1} on your {2}{3}', CAT.joker.Many, j.n, DECK.one, j.draft ? t(', a new one to pick') : '')} onPress={() => g.toggleJokers()} sound="none" noScale
      tip={j.draft ? t('Something new to pick') : j.n ? t('{0}: {1} ready', CAT.joker.Many, j.n) : t('No {0} ready', CAT.joker.many)}
      style={(st) => [{ transform: [{ translateY: u(st.pressed ? 1.5 : (st as { hovered?: boolean }).hovered ? -1.5 : 0) }, { scale: st.pressed ? 0.95 : 1 }], cursor: 'pointer', filter: (st as { hovered?: boolean }).hovered ? 'brightness(1.2)' : undefined } as never]}>
      <Animated.View key={glow ? `t${j.took}` : 'j'} style={[{ width: u(58), height: u(48), borderRadius: u(r.sm), borderWidth: 1, alignItems: 'center', justifyContent: 'center', boxShadow: `inset 0 1px 0 ${A.white(0.12)}` }, look,  j.draft ? jglow : glow ? jtook : null]}>
        <Icon e={CAT.joker.glyph} size="xl" color={j.draft ? T.amberInk : j.n ? T.amber : T.muted} />
        <View style={{ position: 'absolute', top: u(-6), right: u(-6), minWidth: u(20), height: u(20), borderRadius: u(10), backgroundColor: j.draft ? T.coral : T.ink, paddingHorizontal: u(5), alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: T.bg }}>
          <Text style={[type.num('sm', '900'), { color: j.draft ? RAW.white : T.bg }]}>{j.draft ? '!' : j.n}</Text>
        </View>
      </Animated.View>
      <ToolGlyph keys="x" pad="rb" style={{ position: 'absolute', bottom: u(-6), left: u(-6) }} />
    </Press>
  );
}

/** The choice sheet: options for what you tapped, docked above the thumb row, never over the map. */
function Sheet() {
  const g = useGameObj();
  const m = useGame((x) => { const c = x.curMenu(); return c ? { letters: x.lettersOn, sel: !x.lettersOn && (x.padUsed || x.thumbsOn) ? Math.min(x.menuSel, c.items.length - 1) : -1, title: c.title, sub: c.sub, talk: c.talk ?? null, items: c.items.map((i) => ({ icon: i.icon, label: i.label, locked: !!i.locked, progress: i.progress ?? null })) } : null; });
  // Same menu with only labels or locks changing (a cooldown ticking) keeps its buttons: no re-animation (decision 86).
  const shape = m ? `${m.title}|${m.items.map((i) => i.icon).join('')}` : '';
  if (!m) return null;
  return (
    <Animated.View key={m.title} style={rise(200)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: u(8), paddingLeft: u(4), paddingRight: u(2), paddingTop: u(2), paddingBottom: u(8) }}>
        <View style={{ flex: 1, gap: u(2) }}>
          <MenuTitle text={m.title} />
          {!m.talk && m.sub ? <Text style={type.meta('sm')}>{m.sub}</Text> : null}
        </View>
        <CloseBtn onPress={() => g.closeMenu()} size={32} pad={m.letters ? 'lb' : 'b'} />
      </View>
      {/* Talking to someone: the status meters get a full-width row of their own (QA notes, Dec 2026). */}
      {m.talk ? <View style={{ paddingBottom: u(8) }}><TalkStrip npc={m.talk.npc} st={m.talk.status} /></View> : null}
      <View key={shape} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(6) }}>
        {m.items.map((it, i) => (
          <Animated.View key={i} style={[{ width: DOLL && m.items.length === 1 ? '100%' : DOLL && (m.items.length === 2 || m.items.length === 4) ? '48.8%' : '31.9%' }, pop(i * 30)]}>
            <Pressable accessibilityRole="button" accessibilityLabel={it.label} accessibilityState={{ disabled: it.locked }}
              onHoverIn={() => { if (!it.locked) feel.hover(); }}
              onPress={() => { const c = g.curMenu(); const item = c?.items[i]; if (item) { if (item.locked) feel.locked(); else feel.haptic(8); g.pickItem(item); } }}
              style={(st) => {
                const hov = !!(st as { hovered?: boolean }).hovered && !it.locked, down = st.pressed && !it.locked;
                if (DOLL) return [{ cursor: it.locked ? 'not-allowed' : 'pointer' } as never, { alignItems: 'center', gap: u(5), paddingTop: u(8), paddingBottom: u(9), paddingHorizontal: u(4), minHeight: u(72), flexGrow: 1 },
                  it.locked ? [well(HR.key), { borderWidth: 1.5, borderColor: 'transparent' }] : hudKey({ hov, down, tone: it.progress != null ? T.cyan : undefined }),
                  m.sel === i && { outlineWidth: 2, outlineColor: T.amber, outlineStyle: 'solid', outlineOffset: u(3) } as never];
                return [{ cursor: it.locked ? 'not-allowed' : 'pointer' } as never, { alignItems: 'center', gap: u(5), borderRadius: u(r.sm), paddingTop: u(9), paddingBottom: u(8), paddingHorizontal: u(4), minHeight: u(66), borderWidth: 1 },
                  it.progress != null ? { backgroundColor: `${T.cyan}18`, borderColor: `${T.cyan}99` }
                    : it.locked ? { backgroundColor: A.white(0.03), borderColor: T.edge, borderStyle: 'dashed' }
                      : { backgroundColor: down ? A.white(0.05) : hov ? A.white(0.11) : T.wellHi, borderColor: hov ? `${T.cyan}66` : T.lineHi, boxShadow: down ? `inset 0 1px 2px ${A.black(0.45)}` : `inset 0 1px 0 ${A.white(0.07)}, 0 4px 10px ${A.black(0.25)}` },
                  m.sel === i && { outlineWidth: 2, outlineColor: T.amber, outlineStyle: 'solid', outlineOffset: u(2) } as never,
                  { transform: [{ translateY: u(down ? 1.5 : hov ? -1 : 0) }] }];
              }}>
              <View style={DOLL ? [token(34, it.locked ? 'transparent' : undefined), it.locked ? { boxShadow: 'none' } : null] : { width: u(30), height: u(30), borderRadius: r.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: it.locked ? 'transparent' : `${T.cyan}1a`, borderWidth: 1, borderColor: it.locked ? T.edge : `${T.cyan}44` }}>
                <Icon e={it.icon} size={DOLL ? 'lg' : 'md'} color={it.locked ? T.faint : T.cyan} />
                {it.progress != null ? <ActionRing p={it.progress} /> : null}
              </View>
              <Text style={word('sm', DOLL ? '700' : '600', { textAlign: 'center', lineHeight: u(13.5), color: it.locked ? T.muted : T.ink })}>{it.label}</Text>
              {m.letters ? <View style={{ position: 'absolute', top: u(-7), right: u(-5) }}><Letter i={i} size={18} /></View> : null}
              {m.sel === i ? <PadGlyph btn="a" size={16} style={{ position: 'absolute', top: u(-6), right: u(-6) }} /> : null}
            </Pressable>
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  );
}
/** A menu title that may start with a place icon ("☕ Café"). */
function MenuTitle({ text }: { text: string }) {
  return <Text numberOfLines={2} style={type.title('base')}>{text}</Text>;
}

/** Around the icon of the action under way: a sweep that fills as it runs, or a spinning arc while you walk there. */
function ActionRing({ p }: { p: number }) {
  const R = 18, L = 2 * Math.PI * R;
  const walking = p === 0;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: u(DOLL ? -4.5 : -6), top: u(DOLL ? -4.5 : -6), width: u(40), height: u(40) }, walking ? spin : null]}>
      <Svg width={u(40)} height={u(40)} viewBox="0 0 40 40">
        <Circle cx={20} cy={20} r={R} stroke={A.white(0.18)} strokeWidth={3} fill="none" />
        <Circle cx={20} cy={20} r={R} stroke={T.amber} strokeWidth={3} fill="none" strokeLinecap="round"
          strokeDasharray={`${L} ${L}`} strokeDashoffset={L * (1 - (walking ? 0.25 : p))} transform="rotate(-90 20 20)" />
      </Svg>
    </Animated.View>
  );
}

/** First-time tips: the game eases to a stop, the thing gets a spotlight, and this card explains it. */
function TipCard() {
  const g = useGameObj();
  const key = useGame((x) => x.tip?.key ?? '');
  const test = useGame((x) => bare(x.s));
  const tm = (test ? STREET_TIPS : TIPS)[key];
  // A mouse moves with the left button and uses things with the right (QA round 7).
  const mouse = useGame((x) => x.controlMode === 'mouse' && (x.lastPointer === 'mouse' || (!x.lastPointer && finePointerNow())));
  if (!tm) return null;
  return (
    <Animated.View key={key} style={[rise(250), { borderRadius: u(r.md), paddingVertical: u(12), paddingHorizontal: u(12), borderWidth: 1, borderColor: `${T.amber}44`, backgroundColor: A.amber(0.05) }, DOLL ? { ...well(HR.key), borderWidth: 0 } : null]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(11) }}>
        <View style={DOLL ? [hudKey(), { width: u(46), height: u(46), alignItems: 'center', justifyContent: 'center' }] : { width: u(42), height: u(42), borderRadius: u(r.md), alignItems: 'center', justifyContent: 'center', backgroundColor: `${T.amber}1f`, borderWidth: 1, borderColor: `${T.amber}66` }}>
          <Icon e={tm.icon} size="xl" color={T.amber} />
        </View>
        <View style={{ gap: u(3), flex: 1 }}>
          <Kicker color={T.amber}>{t('New')}</Kicker>
          <Text style={type.title('lg')}>{tm.title}</Text>
        </View>
      </View>
      <Text style={[type.body('md'), { color: T.ink, marginTop: u(9), marginBottom: u(11), marginHorizontal: u(2) }]}>{key === 'you' && mouse ? t("The city is the corp's search grid now. Left-click to move; right-click people and places to use them.") : tm.text}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: u(8) }}>
        <Btn tier="ghost" size="sm" onPress={() => g.dismissTip(true)} hitSlop={6}>{t('Skip all tips')}</Btn>
        <Btn tier="primary" size="md" autoFocus onPress={() => g.dismissTip()} style={{ paddingHorizontal: u(26) }}>{t('Got it')}</Btn>
      </View>
    </Animated.View>
  );
}
