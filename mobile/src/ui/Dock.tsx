// The bottom dock (decisions 68, 71, 72): everything you tap sits in the thumb zone. From the top: the
// first-time tip card, then 📜 🗺️, the speed control and
// the 🃏 joker button on the far right (quickest for the thumb).
// With thumb sticks (QA notes) the dock never changes height, so nothing under the thumbs moves: a clear
// row for the stick and the right-thumb area (Thumbs), then the tool row.
import { CAT, DECK } from '../../../src/survival/names';
import { Text, View } from 'react-native';
import { Press } from './focus';
import { KEYCAP, PadGlyph, ToolGlyph } from './glyphs';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { tipFor, type PadBtn } from '../game/game';
import { finePointerNow } from './pointerMode';
import { jokerWait } from '../../../src/survival/sim';
import { A, DOLL, font, glass, r, RAW, T, TOUCH, type, u, ut, word } from './theme';
import { jglow, jtook, rise } from './anim';
import { Icon } from './Icon';
import { Btn, IconBtn, Kicker, Paused } from './kit';
import { HR, hudKey, plate, stickCap, well } from './hudLook';
import { t, localize } from '../../../src/survival/i18n';
import { bare } from '../../../src/survival/street';

/** The fixed dock layout for thumb sticks: the stage's height, and the clear row for the sticks (0 when they sit beside
 *  the dock instead, on wide screens). */
export type DockFrame = { stage: number; row: number };
export function Dock({ frame }: { frame: DockFrame | null }) {
  const g = useGameObj();
  const test = useGame((x) => bare(x.s));
  const mode = useGame((x) => (x.tip ? 'tip' : 'tools'));
  // No "doing" line (owner, Dec 2026: the space matters more): the dock shows a tip or just its tools.
  const body = mode === 'tip' ? <TipCard /> : null;
  const tools = (
    <View style={{ flexDirection: 'row', gap: u(6), alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', gap: u(6) }}>
        <LogTool />
        <IconBtn noFocus icon="map" label={t('City map')} tip={withKey(t('City map'), 'map')} onPress={() => g.toggleMap()} size={TOUCH} pad="map" sound="none" />
      </View>
      <Speeds />
      {test ? null : <JokerButton />}
    </View>
  );
  const shell = DOLL ? [plate(), { padding: u(8), paddingBottom: u(10) }] : [glass, { padding: u(8), borderRadius: u(r.lg) }];
  if (!frame) return <View pointerEvents="box-none"><PauseKeys /><View style={[shell, { gap: u(8) }]}>{body}{tools}</View></View>;
  // Thumb sticks: a first-time tip floats above the dock
  // without changing its height.
  return (
    <View pointerEvents="box-none">
      <PauseKeys />
      {mode === 'tip' ? <View style={[shell, { position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: u(8) }]}><TipCard /></View> : null}
      {frame.row ? <View pointerEvents="none" style={{ height: u(frame.row) }} /> : <View pointerEvents="none" style={{ height: u(7) }} />}
      <View style={shell}>{tools}</View>
    </View>
  );
}

/** While you stand paused: the word for it, and (menu audit, 1) the way to Settings and out of the run, on a small plate over the dock, so the
 *  street stays readable and the dock keeps its height. */
function PauseKeys() {
  const g = useGameObj();
  const ui = useGame((x) => ({ held: x.pausedOnStreet(), leave: x.canLeave() }));
  if (!ui.held) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', bottom: '100%', left: 0, right: 0, alignItems: 'center', gap: u(8), marginBottom: u(8) }}>
      <View pointerEvents="none"><Paused /></View>
      {ui.leave ? <Animated.View style={[{ flexDirection: 'row', gap: u(8), padding: u(8), paddingBottom: u(10) }, DOLL ? plate() : [glass, { borderRadius: u(r.lg) }], rise(180)]}>
        <View><Btn noFocus size="md" icon="gear" onPress={() => g.openSettings()}>{t('Settings')}</Btn><PadGlyph btn="select" size={16} style={{ position: 'absolute', bottom: u(-6), right: u(-6) }} /></View>
        <View><Btn noFocus size="md" icon="🚪" onPress={() => g.askLeave()}>{t('Leave run')}</Btn><PadGlyph btn="b" size={16} style={{ position: 'absolute', bottom: u(-6), right: u(-6) }} /></View>
      </Animated.View> : null}
    </View>
  );
}

/** A tool's tooltip ends in its key where there is a keyboard: "City map (M)". */
const withKey = (name: string, btn: PadBtn) => (finePointerNow() ? `${name} (${KEYCAP[btn]})` : name);
function LogTool() {
  const g = useGameObj();
  return <IconBtn noFocus icon="log" label={t('What happened')} tip={withKey(t('What happened'), 'log')} onPress={() => g.toggleLog()} size={TOUCH} pad="log" sound="none" />;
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
      <Animated.View key={glow ? `t${j.took}` : 'j'} style={[{ width: u(58), height: u(48), borderRadius: u(r.sm), borderWidth: 1, alignItems: 'center', justifyContent: 'center', boxShadow: `inset 0 1px 0 ${A.white(0.12)}` }, look,  j.draft ? jglow() : glow ? jtook : null]}>
        <Icon e={CAT.joker.glyph} size="xl" color={j.draft ? T.amberInk : j.n ? T.amber : T.muted} />
        <View style={{ position: 'absolute', top: u(-6), right: u(-6), minWidth: u(20), height: u(20), borderRadius: u(10), backgroundColor: j.draft ? T.coral : T.ink, paddingHorizontal: u(5), alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: T.bg }}>
          <Text style={[type.num('sm', '900'), { color: T.bg }]}>{j.draft ? '!' : j.n}</Text>
        </View>
      </Animated.View>
      <ToolGlyph keys="x" pad="rb" style={{ position: 'absolute', bottom: u(-6), left: u(-6) }} />
    </Press>
  );
}

/** First-time tips: the game eases to a stop, the thing gets a spotlight, and this card explains it. */
function TipCard() {
  const g = useGameObj();
  const key = useGame((x) => x.tip?.key ?? '');
  const tm = tipFor(key);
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
      <Text style={[type.body('md'), { color: T.ink, marginTop: u(9), marginBottom: u(11), marginHorizontal: u(2) }]}>{key === 'you' && mouse ? t("The city is the corp's search grid now. Left-click to move; right-click people and places. The mark says what the next click does.") : tm.text}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: u(8) }}>
        <Btn tier="ghost" size="sm" onPress={() => g.dismissTip(true)} hitSlop={6}>{t('Skip all tips')}</Btn>
        <Btn tier="primary" size="md" autoFocus onPress={() => g.dismissTip()} style={{ paddingHorizontal: u(26), marginLeft: 'auto' }}>{t('Got it')}</Btn>
      </View>
    </Animated.View>
  );
}
