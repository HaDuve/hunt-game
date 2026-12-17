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
import { C, TOUCH, font, glass, grad } from './theme';
import { Press } from './focus';
import { jglow, jtook, pop, rise, spin } from './anim';
import Svg, { Circle } from 'react-native-svg';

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
        <Tool label="City map" icon="🗺️" onPress={() => g.toggleMap()} />
      </View>
      <Speeds />
      <JokerButton />
    </View>
  );
  if (!frame) return <View style={[glass, { padding: 8, gap: 7, borderRadius: 20 }]}>{body}{tools}</View>;
  return (
    <View pointerEvents="box-none">
      <View pointerEvents="box-none" style={{ height: frame.stage, justifyContent: 'flex-end' }}>
        <View style={[glass, { padding: 8, borderRadius: 20, maxHeight: frame.stage }]}>{body}</View>
      </View>
      {frame.row ? <View pointerEvents="none" style={{ height: frame.row }} /> : <View pointerEvents="none" style={{ height: 7 }} />}
      <View style={[glass, { padding: 8, borderRadius: 20 }]}>{tools}</View>
    </View>
  );
}

function Tool({ icon, label, onPress, badge }: { icon: string; label: string; onPress: () => void; badge?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}
      style={({ pressed }) => [{ width: 42, height: TOUCH, borderRadius: 14, backgroundColor: 'rgba(255,255,255,.08)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.06)', alignItems: 'center', justifyContent: 'center' }, pressed && { transform: [{ scale: 0.94 }] }]}>
      <Text style={{ fontSize: 17 }}>{icon}</Text>
      {badge ? <View style={{ position: 'absolute', top: -4, right: -4, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Text style={font(10, '700')}>{Math.min(9, badge)}</Text></View> : null}
    </Pressable>
  );
}
function LogTool() {
  const g = useGameObj();
  const unread = useGame((x) => x.unread);
  return <Tool label="What happened" icon="📜" onPress={() => g.toggleLog()} badge={unread} />;
}

const SPEEDS = ['❚❚', '▶', '▶▶'], SPEED_NAMES = ['Pause', 'Normal speed', 'Fast forward'];
function Speeds() {
  const g = useGameObj();
  const on = useGame((x) => x.shownSpeed());
  return (
    <View style={{ flexDirection: 'row', gap: 2, padding: 3, alignItems: 'center', backgroundColor: 'rgba(255,255,255,.07)', borderRadius: 14 }}>
      {SPEEDS.map((l, i) => (
        <Pressable key={l} accessibilityRole="button" accessibilityLabel={SPEED_NAMES[i]} accessibilityState={{ selected: on === i }} onPress={() => g.setSpeed(i)}
          style={{ minWidth: 32, height: TOUCH, paddingHorizontal: 4, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: on === i ? C.green : 'transparent' }}>
          <Text style={font(11, '400', { color: on === i ? '#062' : C.muted, letterSpacing: -2 })}>{l}</Text>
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
  const bg = j.draft ? grad('linear-gradient(180deg, #ffd85a, #f0a500)') : !j.n ? { backgroundColor: 'rgba(255,255,255,.08)', opacity: 0.7 } : grad('linear-gradient(180deg, #7b54d9, #4b2c9c)');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Jokers, ${j.n} in hand${j.draft ? ', a new one to pick' : ''}`} onPress={() => g.toggleJokers()}
      style={({ pressed }) => [pressed && { transform: [{ scale: 0.95 }] }]}>
      <Animated.View key={glow ? `t${j.took}` : 'j'} style={[{ width: 56, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', boxShadow: j.n && !j.draft ? '0 6px 18px #5b34c266, inset 0 1px 0 #ffffff40' : undefined }, bg, j.draft ? jglow : glow ? jtook : null]}>
        <Text style={{ fontSize: 24 }}>🃏</Text>
        <View style={{ position: 'absolute', top: -5, right: -5, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: j.draft ? C.red : '#fff', paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={font(11, '800', { color: j.draft ? '#fff' : '#3a1f80' })}>{j.draft ? '!' : j.n}</Text>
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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingVertical: 6, paddingLeft: 10, paddingRight: 6, minHeight: 34, backgroundColor: d.idle ? 'transparent' : 'rgba(255,255,255,.08)' }}>
      <Text style={{ fontSize: 16 }}>{d.icon}</Text>
      <Text style={font(d.idle ? 11.5 : 12.5, d.idle ? '400' : '600', { flex: 1, color: d.idle ? C.muted : C.ink })}>{d.label}</Text>
      {d.stoppable ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Stop" onPress={() => g.stop()} hitSlop={10}
          style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,.15)', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={font(12)}>✕</Text>
        </Pressable>
      ) : null}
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
        <View style={{ flex: 1 }}>
          <Text style={font(14, '800')}>{m.title}</Text>
          {m.sub ? <Text style={font(11, '400', { color: C.muted })}>{m.sub}</Text> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => g.closeMenu()} hitSlop={8}
          style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,.14)', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={font(13)}>✕</Text>
        </Pressable>
      </View>
      <ScrollView key={shape} scrollEnabled={fit} style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} showsVerticalScrollIndicator={fit}>
        {m.items.map((it, i) => (
          <Animated.View key={i} style={[{ width: '31.9%' }, pop(i * 30)]}>
            <Pressable accessibilityRole="button" accessibilityLabel={it.label} accessibilityState={{ disabled: it.locked }}
              onPress={() => { const c = g.curMenu(); const item = c?.items[i]; if (item) g.pickItem(item); }}
              style={({ pressed }) => [{ alignItems: 'center', gap: 4, borderRadius: 14, paddingTop: 9, paddingBottom: 8, paddingHorizontal: 4, minHeight: 64 },
                it.progress != null ? [grad('linear-gradient(180deg, #2f5fc0, #1d4bb0)'), { boxShadow: 'inset 0 0 0 1.5px #ffd646aa' }] :
                it.locked ? { backgroundColor: 'rgba(255,255,255,.07)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.12)' }
                  : [grad('linear-gradient(180deg, #4a8bff, #2563eb)'), { boxShadow: '0 4px 12px rgba(20,60,160,.35), inset 0 1px 0 rgba(255,255,255,.3)' }],
                m.sel === i && { outlineWidth: 3, outlineColor: '#ffd646', outlineStyle: 'solid', outlineOffset: 1 } as never,
                pressed && !it.locked && { transform: [{ scale: 0.97 }], opacity: 0.9 }]}>
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: it.locked ? 'rgba(255,255,255,.15)' : 'rgba(255,255,255,.95)' }}>
                <Text style={{ fontSize: 16 }}>{it.icon}</Text>
                {it.progress != null ? <ActionRing p={it.progress} /> : null}
              </View>
              <Text style={font(11.5, '600', { textAlign: 'center', lineHeight: 13.5, color: it.locked ? C.muted : '#fff' })}>{it.label}</Text>
            </Pressable>
          </Animated.View>
        ))}
      </ScrollView>
    </Animated.View>
  );
}

/** Around the icon of the action under way: a sweep that fills as it runs, or a spinning arc while you walk there. */
function ActionRing({ p }: { p: number }) {
  const R = 18, L = 2 * Math.PI * R;
  const walking = p === 0;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -5, top: -5, width: 40, height: 40 }, walking ? spin : null]}>
      <Svg width={40} height={40} viewBox="0 0 40 40">
        <Circle cx={20} cy={20} r={R} stroke="#ffffff33" strokeWidth={3} fill="none" />
        <Circle cx={20} cy={20} r={R} stroke="#ffd646" strokeWidth={3} fill="none" strokeLinecap="round"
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
    <Animated.View key={key} style={[rise(250), grad('linear-gradient(180deg, #2a2148, #1c1630)'), { borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: '#ffd24a33' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={[{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 14px #ffd64655' }, grad('linear-gradient(180deg, #ffe27a, #ffc531)')]}>
          <Text style={{ fontSize: 22 }}>{t.icon}</Text>
        </View>
        <View>
          <Text style={font(10, '800', { color: '#ffd646', letterSpacing: 0.8, textTransform: 'uppercase' })}>New</Text>
          <Text style={font(15, '700')}>{t.title}</Text>
        </View>
      </View>
      <Text style={font(13, '400', { marginTop: 8, marginBottom: 10, marginHorizontal: 2, lineHeight: 18 })}>{t.text}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Press accessibilityRole="button" onPress={() => g.dismissTip(true)} hitSlop={6} style={{ padding: 6, minHeight: TOUCH, justifyContent: 'center', borderRadius: 10 }}>
          <Text style={font(12, '600', { color: C.muted })}>Skip all tips</Text>
        </Press>
        <Press accessibilityRole="button" autoFocus onPress={() => g.dismissTip()} style={[{ borderRadius: 12, paddingVertical: 10, paddingHorizontal: 22, minHeight: TOUCH, justifyContent: 'center' }, grad('linear-gradient(180deg, #ffe27a, #ffc531)')]}>
          <Text style={font(14, '800', { color: '#3a2a00' })}>Got it</Text>
        </Press>
      </View>
    </Animated.View>
  );
}
