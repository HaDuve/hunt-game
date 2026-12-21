// The bottom dock (decisions 68, 71, 72): everything you tap sits in the thumb zone. From the top: the
// first-time tip card or the choice sheet or the "doing" line, then 📜 🗺️, the speed control and
// the 🃏 joker button on the far right (quickest for the thumb).
// With thumb sticks (QA notes) the dock never changes height, so nothing under the thumbs moves: a slim "doing" line, then
// a clear row for the stick and the right-thumb area (where action menus open, see Thumbs), then the tool row.
import { Pressable, Text, View } from 'react-native';
import { Press } from './focus';
import { feel } from './feel';
import { PadGlyph } from './glyphs';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { TIPS } from '../game/game';
import { jokerWait } from '../../../src/survival/sim';
import { A, font, glass, r, RAW, T, TOUCH, type } from './theme';
import { jglow, jtook, pop, rise, spin } from './anim';
import Svg, { Circle } from 'react-native-svg';
import { Icon } from './Icon';
import { Btn, CloseBtn, IconBtn, Kicker } from './kit';

/** The fixed dock layout for thumb sticks: the stage's height, and the clear row for the sticks (0 when they sit beside
 *  the dock instead, on wide screens). */
export type DockFrame = { stage: number; row: number };
export function Dock({ frame }: { frame: DockFrame | null }) {
  const g = useGameObj();
  const mode = useGame((x) => (x.tip ? 'tip' : x.curMenu() ? 'sheet' : 'doing'));
  // No "doing" line (owner, Dec 2026: the space matters more): the dock shows a tip, the choice sheet, or just its tools.
  const body = mode === 'tip' ? <TipCard /> : mode === 'sheet' ? <Sheet /> : null;
  const tools = (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <LogTool />
        <IconBtn noFocus icon="map" label="City map" tip="City map: districts, signals, your route" onPress={() => g.toggleMap()} size={TOUCH} pad="map" sound="none" />
      </View>
      <Speeds />
      <JokerButton />
    </View>
  );
  if (!frame) return <View style={[glass, { padding: 8, gap: 8, borderRadius: r.lg }]}>{body}{tools}</View>;
  // Thumb sticks: the action menu lives in the right-thumb area (Thumbs), and a first-time tip floats above the dock
  // without changing its height.
  return (
    <View pointerEvents="box-none">
      {mode === 'tip' ? <View style={[glass, { position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: 8, padding: 8, borderRadius: r.lg }]}><TipCard /></View> : null}
      {frame.row ? <View pointerEvents="none" style={{ height: frame.row }} /> : <View pointerEvents="none" style={{ height: 7 }} />}
      <View style={[glass, { padding: 8, borderRadius: r.lg }]}>{tools}</View>
    </View>
  );
}

function LogTool() {
  const g = useGameObj();
  const unread = useGame((x) => x.unread);
  return <IconBtn noFocus icon="log" label="What happened" tip={unread ? `Log: ${unread} new` : 'Log: what happened'} onPress={() => g.toggleLog()} badge={unread ? Math.min(9, unread) : null} size={TOUCH} pad="log" sound="none" />;
}

const SPEEDS = ['pause', 'play', 'fast'], SPEED_NAMES = ['Pause', 'Normal speed', 'Fast forward'];
/** A segmented control: the lit segment is the speed you're at. */
function Speeds() {
  const g = useGameObj();
  const on = useGame((x) => x.shownSpeed());
  return (
    <View style={{ flexDirection: 'row', gap: 2, padding: 3, alignItems: 'center', backgroundColor: T.well, borderWidth: 1, borderColor: T.line, borderRadius: r.sm }}>
      {SPEEDS.map((l, i) => (
        <Press noFocus key={l} accessibilityRole="button" accessibilityLabel={SPEED_NAMES[i]} accessibilityState={{ selected: on === i }} onPress={() => g.setSpeed(i)} sound="none" tip={SPEED_NAMES[i]} noScale
          style={(st) => { const hov = !!(st as { hovered?: boolean }).hovered && on !== i; return { minWidth: 36, height: TOUCH - 8, paddingHorizontal: 6, borderRadius: r.xs, alignItems: 'center', justifyContent: 'center', borderWidth: 1, cursor: 'pointer',
            backgroundColor: on === i ? `${T.cyan}22` : hov ? A.white(0.08) : 'transparent', borderColor: on === i ? `${T.cyan}88` : hov ? T.lineHi : 'transparent', transform: [{ translateY: st.pressed ? 1 : 0 }, { scale: st.pressed ? 0.94 : 1 }] } as never; }}>
          <Icon e={l} size={13} color={on === i ? T.cyan : T.muted} />
        </Press>
      ))}
      <PadGlyph btn="rb" size={16} style={{ position: 'absolute', bottom: -8, right: -6 }} />
    </View>
  );
}

function JokerButton() {
  const g = useGameObj();
  // Ready to play (Burner phone jokers can be recharging).
  const j = useGame((x) => ({ n: x.s.jokers.filter((k) => !jokerWait(x.s, k)).length, draft: !!x.s.draft || (x.s.rpg?.picks ?? 0) > 0, took: x.jokerTook }));
  const glow = j.took > 0 && Date.now() - j.took < 1000;
  const look = j.draft ? { backgroundColor: T.amber, borderColor: RAW.xffe08a } : !j.n ? { backgroundColor: T.well, borderColor: T.line, opacity: 0.65 } : { backgroundColor: `${T.amber}1a`, borderColor: `${T.amber}88` };
  return (
    <Press noFocus accessibilityRole="button" accessibilityLabel={`Jokers, ${j.n} in hand${j.draft ? ', a new one to pick' : ''}`} onPress={() => g.toggleJokers()} sound="none" noScale
      tip={j.draft ? 'Something new to pick' : j.n ? `Jokers: ${j.n} ready` : 'No jokers ready'}
      style={(st) => [{ transform: [{ translateY: st.pressed ? 1.5 : (st as { hovered?: boolean }).hovered ? -1.5 : 0 }, { scale: st.pressed ? 0.95 : 1 }], cursor: 'pointer', filter: (st as { hovered?: boolean }).hovered ? 'brightness(1.2)' : undefined } as never]}>
      <Animated.View key={glow ? `t${j.took}` : 'j'} style={[{ width: 58, height: 48, borderRadius: r.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center', boxShadow: `inset 0 1px 0 ${A.white(0.12)}` }, look, j.draft ? jglow : glow ? jtook : null]}>
        <Icon e="joker" size={24} color={j.draft ? T.amberInk : j.n ? T.amber : T.muted} />
        <View style={{ position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: j.draft ? T.coral : T.ink, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: T.bg }}>
          <Text style={[type.num(11, '900'), { color: j.draft ? RAW.white : T.bg }]}>{j.draft ? '!' : j.n}</Text>
        </View>
      </Animated.View>
      <PadGlyph btn="x" size={16} style={{ position: 'absolute', bottom: -6, left: -6 }} />
    </Press>
  );
}

/** The choice sheet: options for what you tapped, docked above the thumb row, never over the map. */
function Sheet() {
  const g = useGameObj();
  const m = useGame((x) => { const c = x.curMenu(); return c ? { sel: x.padUsed || x.settings.controls === 'thumbs' ? Math.min(x.menuSel, c.items.length - 1) : -1, title: c.title, sub: c.sub, items: c.items.map((i) => ({ icon: i.icon, label: i.label, locked: !!i.locked, progress: i.progress ?? null })) } : null; });
  // Same menu with only labels or locks changing (a cooldown ticking) keeps its buttons: no re-animation (decision 86).
  const shape = m ? `${m.title}|${m.items.map((i) => i.icon).join('')}` : '';
  if (!m) return null;
  return (
    <Animated.View key={m.title} style={rise(200)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingLeft: 4, paddingRight: 2, paddingTop: 2, paddingBottom: 8 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <MenuTitle text={m.title} />
          {m.sub ? <Text style={type.meta(11)}>{m.sub}</Text> : null}
        </View>
        <CloseBtn onPress={() => g.closeMenu()} size={32} />
      </View>
      <View key={shape} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {m.items.map((it, i) => (
          <Animated.View key={i} style={[{ width: '31.9%' }, pop(i * 30)]}>
            <Pressable accessibilityRole="button" accessibilityLabel={it.label} accessibilityState={{ disabled: it.locked }}
              onHoverIn={() => { if (!it.locked) feel.hover(); }}
              onPress={() => { const c = g.curMenu(); const item = c?.items[i]; if (item) { if (item.locked) feel.locked(); else feel.haptic(8); g.pickItem(item); } }}
              style={(st) => {
                const hov = !!(st as { hovered?: boolean }).hovered && !it.locked, down = st.pressed && !it.locked;
                return [{ cursor: it.locked ? 'not-allowed' : 'pointer' } as never, { alignItems: 'center', gap: 5, borderRadius: r.sm, paddingTop: 9, paddingBottom: 8, paddingHorizontal: 4, minHeight: 66, borderWidth: 1 },
                  it.progress != null ? { backgroundColor: `${T.cyan}18`, borderColor: `${T.cyan}99` }
                    : it.locked ? { backgroundColor: A.white(0.03), borderColor: T.edge, borderStyle: 'dashed' }
                      : { backgroundColor: down ? A.white(0.05) : hov ? A.white(0.11) : T.wellHi, borderColor: hov ? `${T.cyan}66` : T.lineHi, boxShadow: down ? `inset 0 1px 2px ${A.black(0.45)}` : `inset 0 1px 0 ${A.white(0.07)}, 0 4px 10px ${A.black(0.25)}` },
                  m.sel === i && { outlineWidth: 2, outlineColor: T.amber, outlineStyle: 'solid', outlineOffset: 2 } as never,
                  { transform: [{ translateY: down ? 1.5 : hov ? -1 : 0 }] }];
              }}>
              <View style={{ width: 30, height: 30, borderRadius: r.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: it.locked ? 'transparent' : `${T.cyan}1a`, borderWidth: 1, borderColor: it.locked ? T.edge : `${T.cyan}44` }}>
                <Icon e={it.icon} size={17} color={it.locked ? T.faint : T.cyan} />
                {it.progress != null ? <ActionRing p={it.progress} /> : null}
              </View>
              <Text style={font(11.5, '600', { textAlign: 'center', lineHeight: 13.5, color: it.locked ? T.muted : T.ink })}>{it.label}</Text>
              {m.sel === i ? <PadGlyph btn="a" size={16} style={{ position: 'absolute', top: -6, right: -6 }} /> : null}
            </Pressable>
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  );
}
/** A menu title that may start with a place icon ("☕ Café"). */
function MenuTitle({ text }: { text: string }) {
  return <Text numberOfLines={2} style={type.title(14.5)}>{text}</Text>;
}

/** Around the icon of the action under way: a sweep that fills as it runs, or a spinning arc while you walk there. */
function ActionRing({ p }: { p: number }) {
  const R = 18, L = 2 * Math.PI * R;
  const walking = p === 0;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -6, top: -6, width: 40, height: 40 }, walking ? spin : null]}>
      <Svg width={40} height={40} viewBox="0 0 40 40">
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
  const t = TIPS[key];
  if (!t) return null;
  return (
    <Animated.View key={key} style={[rise(250), { borderRadius: r.md, paddingVertical: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: `${T.amber}44`, backgroundColor: A.amber(0.05) }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        <View style={{ width: 42, height: 42, borderRadius: r.md, alignItems: 'center', justifyContent: 'center', backgroundColor: `${T.amber}1f`, borderWidth: 1, borderColor: `${T.amber}66` }}>
          <Icon e={t.icon} size={22} color={T.amber} />
        </View>
        <View style={{ gap: 3, flex: 1 }}>
          <Kicker color={T.amber}>New</Kicker>
          <Text style={type.title(15.5)}>{t.title}</Text>
        </View>
      </View>
      <Text style={[type.body(13), { color: T.ink, marginTop: 9, marginBottom: 11, marginHorizontal: 2 }]}>{t.text}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Btn tier="ghost" size="sm" onPress={() => g.dismissTip(true)} hitSlop={6}>Skip all tips</Btn>
        <Btn tier="primary" size="md" autoFocus onPress={() => g.dismissTip()} style={{ paddingHorizontal: 26 }}>Got it</Btn>
      </View>
    </Animated.View>
  );
}
