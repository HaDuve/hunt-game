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
import { jokerWait, safeAsleep, UPLOAD_SEC } from '../../../src/survival/sim';
import { A, DOLL, font, glass, r, RAW, T, TOUCH, type, u, useViewport, ut, word } from './theme';
import { PILL_BESIDE } from '../game/pill';
import { jglow, jtook, rise } from './anim';
import { Icon } from './Icon';
import { Btn, IconBtn, Kicker, Paused } from './kit';
import { HR, hudKey, plate, stickCap, well } from './hudLook';
import { t } from '../../../src/survival/i18n';
import { JOKER_DEFS } from '../../../src/survival/jokers';
import { bare } from '../../../src/survival/street';

/** The fixed dock layout for thumb sticks: the stage's height, and the clear row for the sticks (0 when they sit beside
 *  the dock instead, on wide screens). */
export type DockFrame = { stage: number; row: number };
export function Dock({ frame }: { frame: DockFrame | null }) {
  const g = useGameObj();
  const test = useGame((x) => bare(x.s)), quick = useGame((x) => x.quick);
  const mode = useGame((x) => (x.tip ? 'tip' : 'tools'));
  // No "doing" line (owner, Dec 2026: the space matters more): the dock shows a tip or just its tools.
  const body = mode === 'tip' ? <TipCard /> : null;
  // The narrowest layout (a small phone, or the largest interface size on any phone) has no room for every key at full width.
  const { width, height } = useViewport(), tight = width < 344 && !quick;
  const tools = (
    <View style={{ flexDirection: 'row', gap: u(tight ? 4 : 6), alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', gap: u(tight ? 4 : 6) }}>
        {quick ? null : <LogTool />}
        <IconBtn noFocus icon="map" label={t('City map')} tip={withKey(t('City map'), 'map')} onPress={() => g.toggleMap()} size={TOUCH} pad="map" sound="none" />
      </View>
      <Speeds w={tight ? 36 : 44} />
      <IconBtn noFocus icon="gear" label={t('Settings')} tip={withKey(t('Settings'), 'select')} onPress={() => g.openSettings()} size={TOUCH} pad="select" />
      {test || quick ? null : <JokerButton />}
    </View>
  );
  const low = height < PILL_BESIDE;
  const shell = DOLL ? [plate(), { padding: u(8), paddingBottom: u(10) }] : [glass, { padding: u(8), borderRadius: u(r.lg) }];
  if (!frame) return <View pointerEvents="box-none"><PauseKeys low={low} /><View style={[shell, { gap: u(8) }]}>{body}{tools}</View></View>;
  // Thumb sticks: a first-time tip and the pause keys float above the dock without changing its height. On a low screen they
  // stand right on the tools, between the thumbs: over their row they would run off the top.
  const over = <><PauseKeys low={low} />{mode === 'tip' ? <View style={[shell, { position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: u(8) }]}><TipCard /></View> : null}</>;
  return (
    <View pointerEvents="box-none">
      {low ? null : over}
      {frame.row ? <View pointerEvents="none" style={{ height: u(frame.row) }} /> : <View pointerEvents="none" style={{ height: u(7) }} />}
      <View pointerEvents="box-none">{low ? over : null}<View style={shell}>{tools}</View></View>
    </View>
  );
}

/** While you stand paused: the word for it, and (menu audit, 1) the way out of the run, on a small plate over the dock, so
 *  the street stays readable and the dock keeps its height. Settings are a key in the dock.
 *  `low`: side by side, so they stay clear of you. */
function PauseKeys({ low }: { low: boolean }) {
  const g = useGameObj();
  const ui = useGame((x) => ({ held: x.pausedOnStreet(), leave: x.canLeave() }));
  if (!ui.held) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', bottom: '100%', left: 0, right: 0, flexDirection: low ? 'row' : 'column', justifyContent: 'center', alignItems: 'center', gap: u(8), marginBottom: u(8) }}>
      <View pointerEvents="none"><Paused /></View>
      {ui.leave ? <Animated.View style={[{ padding: u(8), paddingBottom: u(10) }, DOLL ? plate() : [glass, { borderRadius: u(r.lg) }], rise(180)]}>
        <Btn noFocus size="md" icon="🚪" onPress={() => g.askLeave()}>{t('Leave run')}</Btn><PadGlyph btn="b" size={16} style={{ position: 'absolute', bottom: u(2), right: u(2) }} />
      </Animated.View> : null}
    </View>
  );
}

/** A tool's tooltip ends in its key where there is a keyboard: "City map (M)". */
const withKey = (name: string, btn: PadBtn) => (finePointerNow() ? `${name} (${KEYCAP[btn]})` : name);
function LogTool() {
  const g = useGameObj();
  return <IconBtn noFocus icon="log" label={t('Today')} tip={withKey(t('Today'), 'log')} onPress={() => g.toggleLog()} size={TOUCH} pad="log" sound="none" />;
}

/** Pause and fast forward, two toggles: cream and pressed in only while on, so in normal play nothing here is lit. */
function Speeds({ w }: { w: number }) {
  const g = useGameObj();
  // The scout drone flies at normal speed only: fast forward goes grey until it is back. A safe night is fast by itself: lit, nothing to press.
  const on = useGame((x) => x.shownSpeed()), flying = useGame((x) => !!x.s.scout), night = useGame((x) => safeAsleep(x.s));
  const key = (icon: string, name: string, lit: boolean, press: () => void, off = false) => (
    <Press noFocus disabled={off} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: lit, disabled: off }} onPress={press} sound="none" tip={icon === 'pause' ? withKey(name, 'start') : withKey(name, 'rb')} noScale
      style={(st) => { const hov = !!(st as { hovered?: boolean }).hovered; return [{ width: u(w), height: ut(TOUCH - 4), alignItems: 'center', justifyContent: 'center', borderRadius: u(HR.key), cursor: off ? 'default' : 'pointer', opacity: off && !lit ? 0.35 : 1 } as never, lit ? stickCap() : { backgroundColor: hov || st.pressed ? T.wellHi : 'transparent' }]; }}>
      <Icon e={icon} size="md" color={lit ? T.bg : T.ink2} />
    </Press>
  );
  return (
    <View style={[well(HR.key + 2), { flexDirection: 'row', padding: u(3), gap: u(2), alignItems: 'center' }]}>
      {key('pause', on === 0 ? t('Continue') : t('Pause'), on === 0, () => g.togglePause())}
      {key('fast', t('Fast forward'), on === 2 && !flying, () => g.toggleFast(), flying || night)}
      <ToolGlyph keys="rb" pad="right" style={{ position: 'absolute', bottom: u(-8), right: u(-6) }} />
    </View>
  );
}

function JokerButton() {
  const g = useGameObj();
  // Ready to play (Burner phone jokers can be recharging).
  const j = useGame((x) => ({ n: x.s.jokers.filter((k) => !jokerWait(x.s, k)).length, draft: !!x.s.draft, took: x.jokerTook, up: x.s.upload ? { j: x.s.upload.queue[0], n: x.s.upload.queue.length, k: Math.round((1 - x.s.upload.left / UPLOAD_SEC) * 20) / 20 } : null }));
  const glow = j.took > 0 && Date.now() - j.took < 1000;
  const look = DOLL ? { ...hudKey(j.draft ? { tone: T.amber, lit: true } : j.n ? { tone: T.amber } : {}), ...(j.draft || j.n ? null : { opacity: 0.7 }) } : j.draft ? { backgroundColor: T.amber, borderColor: RAW.xffe08a } : !j.n ? { backgroundColor: T.well, borderColor: T.line, opacity: 0.65 } : { backgroundColor: `${T.amber}1a`, borderColor: `${T.amber}88` };
  return (
    <Press noFocus accessibilityRole="button" accessibilityLabel={t('{0}, {1} on your {2}{3}', CAT.joker.Many, j.n, DECK.one, j.draft ? t(', a new one to pick') : '') + (j.up ? `, ${t('Uploading {0}', JOKER_DEFS[j.up.j].name)}` : '')} onPress={() => g.toggleJokers()} sound="none" noScale
      tip={j.up ? t('Uploading {0}', JOKER_DEFS[j.up.j].name) : j.draft ? t('Something new to pick') : j.n ? t('{0}: {1} ready', CAT.joker.Many, j.n) : t('No {0} ready', CAT.joker.many)}
      style={(st) => [{ transform: [{ translateY: u(st.pressed ? 1.5 : (st as { hovered?: boolean }).hovered ? -1.5 : 0) }, { scale: st.pressed ? 0.95 : 1 }], cursor: 'pointer', filter: (st as { hovered?: boolean }).hovered ? 'brightness(1.2)' : undefined } as never]}>
      <Animated.View key={glow ? `t${j.took}` : 'j'} style={[{ width: u(58), height: u(48), borderRadius: u(r.sm), borderWidth: 1, alignItems: 'center', justifyContent: 'center', boxShadow: `inset 0 1px 0 ${A.white(0.12)}` }, look,  j.draft ? jglow() : glow ? jtook : null]}>
        {/* A hack on its way fills the button from the bottom; it runs when it is full. The number is how many are still to come. */}
        {j.up ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: u(r.sm), overflow: 'hidden', justifyContent: 'flex-end' }}><View style={{ height: `${j.up.k * 100}%`, backgroundColor: T.cyan, opacity: 0.55, transitionProperty: 'height', transitionDuration: 250 } as never} /></View> : null}
        <Icon e={j.up ? JOKER_DEFS[j.up.j].icon : CAT.joker.glyph} size="xl" color={j.up ? T.ink : j.draft ? T.amberInk : j.n ? T.amber : T.muted} />
        <View style={{ position: 'absolute', top: u(-6), right: u(-6), minWidth: u(20), height: u(20), borderRadius: u(10), backgroundColor: j.up ? T.cyan : j.draft ? T.coral : T.ink, paddingHorizontal: u(5), alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: T.bg }}>
          <Text style={[type.num('sm', '900'), { color: T.bg }]}>{j.up ? j.up.n : j.draft ? '!' : j.n}</Text>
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
      <Text style={[type.body('md'), { color: T.ink, marginTop: u(9), marginBottom: u(11), marginHorizontal: u(2) }]}>{key === 'you' && mouse ? t("The city is the corp's search grid now. Left-click to move; right-click or double-click people and things. The mark says what the next click does.") : tm.text}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: u(8) }}>
        <Btn tier="ghost" size="sm" onPress={() => g.dismissTip(true)} hitSlop={6}>{t('Skip all hints')}</Btn>
        <Btn tier="primary" size="md" autoFocus onPress={() => g.dismissTip()} style={{ paddingHorizontal: u(26), marginLeft: 'auto' }}>{t('Got it')}</Btn>
      </View>
    </Animated.View>
  );
}
