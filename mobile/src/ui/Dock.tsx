// The bottom dock (decisions 68, 71, 72): everything you tap sits in the thumb zone. From the top: the
// first-time tip card or the choice sheet or the "doing" line, then 📜 🗺️, the speed control and
// the 🃏 joker button on the far right (quickest for the thumb).
// With thumb sticks (QA notes) the dock never changes height, so the sticks above it never move: the tip card, choice sheet
// or "doing" line sit in a stage of fixed height (empty space there shows the map and lets taps through), then a clear row
// for the stick and Act button (on phones held upright), then the tool row.
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { TIPS } from '../game/game';
import { jokerWait } from '../../../src/survival/sim';
import { T, TOUCH, font, glass, r, type } from './theme';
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
  const body = mode === 'tip' ? <TipCard /> : mode === 'sheet' ? <Sheet fit={!!frame} /> : <Doing />;
  const tools = (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', gap: 5 }}>
        <LogTool />
        <IconBtn noFocus icon="map" label="City map" onPress={() => g.toggleMap()} size={TOUCH} />
      </View>
      <Speeds />
      <JokerButton />
    </View>
  );
  if (!frame) return <View style={[glass, { padding: 8, gap: 7, borderRadius: r.lg }]}>{body}{tools}</View>;
  return (
    <View pointerEvents="box-none">
      <View pointerEvents="box-none" style={{ height: frame.stage, justifyContent: 'flex-end' }}>
        <View style={[glass, { padding: 8, borderRadius: r.lg, maxHeight: frame.stage }]}>{body}</View>
      </View>
      {frame.row ? <View pointerEvents="none" style={{ height: frame.row }} /> : <View pointerEvents="none" style={{ height: 7 }} />}
      <View style={[glass, { padding: 8, borderRadius: r.lg }]}>{tools}</View>
    </View>
  );
}

function LogTool() {
  const g = useGameObj();
  const unread = useGame((x) => x.unread);
  return <IconBtn noFocus icon="log" label="What happened" onPress={() => g.toggleLog()} badge={unread ? Math.min(9, unread) : null} size={TOUCH} />;
}

const SPEEDS = ['pause', 'play', 'fast'], SPEED_NAMES = ['Pause', 'Normal speed', 'Fast forward'];
/** A segmented control: the lit segment is the speed you're at. */
function Speeds() {
  const g = useGameObj();
  const on = useGame((x) => x.shownSpeed());
  return (
    <View style={{ flexDirection: 'row', gap: 2, padding: 3, alignItems: 'center', backgroundColor: T.well, borderWidth: 1, borderColor: T.line, borderRadius: r.sm }}>
      {SPEEDS.map((l, i) => (
        <Pressable key={l} accessibilityRole="button" accessibilityLabel={SPEED_NAMES[i]} accessibilityState={{ selected: on === i }} onPress={() => g.setSpeed(i)}
          style={({ pressed }) => ({ minWidth: 36, height: TOUCH - 8, paddingHorizontal: 6, borderRadius: r.xs, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
            backgroundColor: on === i ? `${T.cyan}22` : 'transparent', borderColor: on === i ? `${T.cyan}88` : 'transparent', transform: [{ translateY: pressed ? 1 : 0 }] })}>
          <Icon e={l} size={13} color={on === i ? T.cyan : T.muted} />
        </Pressable>
      ))}
    </View>
  );
}

function JokerButton() {
  const g = useGameObj();
  // Ready to play (Burner phone jokers can be recharging).
  const j = useGame((x) => ({ n: x.s.jokers.filter((k) => !jokerWait(x.s, k)).length, draft: !!x.s.draft, took: x.jokerTook }));
  const glow = j.took > 0 && Date.now() - j.took < 1000;
  const look = j.draft ? { backgroundColor: T.amber, borderColor: '#ffe08a' } : !j.n ? { backgroundColor: T.well, borderColor: T.line, opacity: 0.65 } : { backgroundColor: `${T.amber}1a`, borderColor: `${T.amber}88` };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Jokers, ${j.n} in hand${j.draft ? ', a new one to pick' : ''}`} onPress={() => g.toggleJokers()}
      style={({ pressed }) => [{ transform: [{ translateY: pressed ? 1.5 : 0 }] }]}>
      <Animated.View key={glow ? `t${j.took}` : 'j'} style={[{ width: 58, height: 48, borderRadius: r.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12)' }, look, j.draft ? jglow : glow ? jtook : null]}>
        <Icon e="joker" size={24} color={j.draft ? T.amberInk : j.n ? T.amber : T.muted} />
        <View style={{ position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: j.draft ? T.coral : T.ink, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: T.bg }}>
          <Text style={[type.num(11, '900'), { color: j.draft ? '#fff' : T.bg }]}>{j.draft ? '!' : j.n}</Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

/** What you're doing right now (tap ✕ to stop), or one hint for what matters most. */
function Doing() {
  const g = useGameObj();
  const d = useGame((x) => x.doing());
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: r.sm, paddingVertical: 6, paddingLeft: 10, paddingRight: 5, minHeight: 36, backgroundColor: d.idle ? 'transparent' : T.well, borderWidth: 1, borderColor: d.idle ? 'transparent' : T.edge }}>
      <Icon e={d.icon} size={16} color={d.idle ? T.muted : T.cyan} />
      <Text style={d.idle ? font(11.5, '500', { flex: 1, color: T.muted }) : font(12.5, '600', { flex: 1 })}>{d.label}</Text>
      {d.stoppable ? <CloseBtn label="Stop" onPress={() => g.stop()} size={28} /> : null}
    </View>
  );
}

/** The choice sheet: options for what you tapped, docked above the thumb row, never over the map. `fit`: inside the
 *  fixed stage, where more than fits scrolls instead of growing the dock. */
function Sheet({ fit = false }: { fit?: boolean }) {
  const g = useGameObj();
  const m = useGame((x) => { const c = x.curMenu(); return c ? { sel: x.padUsed || x.settings.controls === 'thumbs' ? Math.min(x.menuSel, c.items.length - 1) : -1, title: c.title, sub: c.sub, items: c.items.map((i) => ({ icon: i.icon, label: i.label, locked: !!i.locked, progress: i.progress ?? null })) } : null; });
  // Same menu with only labels or locks changing (a cooldown ticking) keeps its buttons: no re-animation (decision 86).
  const shape = m ? `${m.title}|${m.items.map((i) => i.icon).join('')}` : '';
  if (!m) return null;
  return (
    <Animated.View key={m.title} style={[rise(200), fit && { flexShrink: 1 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingLeft: 4, paddingRight: 2, paddingTop: 2, paddingBottom: 8 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <MenuTitle text={m.title} />
          {m.sub ? <Text style={type.meta(11)}>{m.sub}</Text> : null}
        </View>
        <CloseBtn onPress={() => g.closeMenu()} size={32} />
      </View>
      <ScrollView key={shape} scrollEnabled={fit} style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} showsVerticalScrollIndicator={fit}>
        {m.items.map((it, i) => (
          <Animated.View key={i} style={[{ width: '31.9%' }, pop(i * 30)]}>
            <Pressable accessibilityRole="button" accessibilityLabel={it.label} accessibilityState={{ disabled: it.locked }}
              onPress={() => { const c = g.curMenu(); const item = c?.items[i]; if (item) g.pickItem(item); }}
              style={(st) => {
                const hov = !!(st as { hovered?: boolean }).hovered && !it.locked, down = st.pressed && !it.locked;
                return [{ alignItems: 'center', gap: 5, borderRadius: r.sm, paddingTop: 9, paddingBottom: 8, paddingHorizontal: 4, minHeight: 66, borderWidth: 1 },
                  it.progress != null ? { backgroundColor: `${T.cyan}18`, borderColor: `${T.cyan}99` }
                    : it.locked ? { backgroundColor: 'rgba(255,255,255,0.03)', borderColor: T.edge, borderStyle: 'dashed' }
                      : { backgroundColor: down ? 'rgba(255,255,255,0.05)' : hov ? 'rgba(255,255,255,0.11)' : T.wellHi, borderColor: hov ? `${T.cyan}66` : T.lineHi, boxShadow: down ? 'inset 0 1px 2px rgba(0,0,0,0.45)' : 'inset 0 1px 0 rgba(255,255,255,0.07), 0 4px 10px rgba(0,0,0,0.25)' },
                  m.sel === i && { outlineWidth: 2, outlineColor: T.amber, outlineStyle: 'solid', outlineOffset: 2 } as never,
                  { transform: [{ translateY: down ? 1.5 : hov ? -1 : 0 }] }];
              }}>
              <View style={{ width: 30, height: 30, borderRadius: r.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: it.locked ? 'transparent' : `${T.cyan}1a`, borderWidth: 1, borderColor: it.locked ? T.edge : `${T.cyan}44` }}>
                <Icon e={it.icon} size={17} color={it.locked ? T.faint : T.cyan} />
                {it.progress != null ? <ActionRing p={it.progress} /> : null}
              </View>
              <Text style={font(11.5, '600', { textAlign: 'center', lineHeight: 13.5, color: it.locked ? T.muted : T.ink })}>{it.label}</Text>
            </Pressable>
          </Animated.View>
        ))}
      </ScrollView>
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
        <Circle cx={20} cy={20} r={R} stroke="rgba(255,255,255,0.18)" strokeWidth={3} fill="none" />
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
    <Animated.View key={key} style={[rise(250), { borderRadius: r.md, paddingVertical: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: `${T.amber}44`, backgroundColor: 'rgba(255,200,71,0.05)' }]}>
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
