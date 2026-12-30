// How to play with the control in your hand (decision 203): one legend per scheme (mouse, tap, thumb sticks, keyboard,
// controller), shown in Settings and on the card that holds the first run just before GO. Only the scheme in use shows, and
// it follows the last control used (controlMode.ts).
import { CAT } from '../../../src/survival/names';
import { ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { FocusLevel } from './focus';
import { A, DOLL, DP, font, monoFace, panel, r, T, type, u, useViewport } from './theme';
import { Icon } from './Icon';
import { Btn, MicroGrid, SheetHead } from './kit';
import { PadGlyph } from './glyphs';
import { fadeIn, rise } from './anim';
import type { PadBtn } from '../game/game';
import type { ControlScheme } from '../game/controlMode';
import { padFamily, type PadFamily } from '../game/pad';
import { localize, t } from '../../../src/survival/i18n';

/** One line: the input, the icon and the name of what it does. `lit`: the buttons that light the line while pressed.
 *  `glyphs`: drawn the way the player's own controller labels them, in place of the words. */
// (`by`, not `on`: localize() leaves keys called `on` alone.)
type Bind = { by: string; icons: string[]; does: string; lit?: PadBtn[]; glyphs?: PadBtn[] };
/** The buttons every pointer scheme has on screen, as its last line. */
const BAR: Bind = localize({ by: 'Bottom bar', icons: ['log', 'map', 'pause', CAT.joker.glyph], does: 'Today, map, speed, hacks' }, ['icons']);
export const SCHEMES: Record<ControlScheme, { icon: string; name: string; binds: Bind[] }> = localize({
  mouse: { icon: 'mouse', name: 'Mouse', binds: [
    { by: 'Left-click', icons: ['walk'], does: 'Walk there' },
    { by: 'Hold left button', icons: ['walk'], does: 'Keep walking to the cursor' },
    { by: 'Double-click', icons: ['shoe', 'hand'], does: 'Sprint there, or act on people and things' },
    { by: 'Right-click', icons: ['hand'], does: 'Do what the mark says' },
    { by: 'Scroll', icons: ['plus', 'minus'], does: 'Zoom' },
  ] },
  tap: { icon: 'tap', name: 'Touch', binds: [
    { by: 'Tap the ground', icons: ['walk'], does: 'Walk there' },
    { by: 'Double-tap', icons: ['shoe'], does: 'Sprint there' },
    { by: 'Tap a person or thing', icons: ['hand'], does: 'Go there, then do what its mark says' },
    { by: 'Pinch', icons: ['plus', 'minus'], does: 'Zoom' },
  ] },
  thumbs: { icon: 'stick', name: 'Thumb sticks', binds: [
    { by: 'Drag left thumb', icons: ['walk'], does: 'Move' },
    { by: 'Tap right side', icons: ['hand'], does: 'Do what the mark says' },
    { by: 'Swipe up, hold', icons: ['shoe'], does: 'Sprint' },
    { by: 'Swipe left', icons: [CAT.joker.glyph], does: CAT.joker.Many },
    { by: 'Swipe right', icons: ['map'], does: 'City map' },
    { by: 'Swipe down', icons: ['chevL'], does: 'Back or stop' },
    { by: 'Tap the city', icons: ['tap'], does: 'Walk there' },
    { by: 'Pinch the city', icons: ['plus', 'minus'], does: 'Zoom' },
  ] },
  keyboard: { icon: 'keys', name: 'Keyboard', binds: [
    { by: 'WASD · ←↑↓→', icons: ['walk'], does: 'Move' }, { by: 'Shift', icons: ['shoe'], does: 'Sprint', lit: ['run'] },
    { by: 'E', icons: ['hand'], does: 'Do what the mark says', lit: ['a'] }, { by: 'F', icons: ['more'], does: 'Next thing', lit: ['y'] },
    { by: 'Esc', icons: ['chevL'], does: 'Back', lit: ['b'] }, { by: 'J', icons: [CAT.joker.glyph], does: CAT.joker.Many, lit: ['x'] },
    { by: 'M', icons: ['map'], does: 'City map', lit: ['map'] }, { by: 'L', icons: ['log'], does: 'Today', lit: ['log'] },
    { by: 'Space · P', icons: ['pause'], does: 'Pause', lit: ['start'] }, { by: ', · .', icons: ['fast'], does: 'Speed', lit: ['lb', 'rb'] },
    { by: 'Tab', icons: ['gear'], does: 'Settings', lit: ['select'] },
  ] },
  // One button for the mark, one for the next thing (decision 209); the tools are on the bumpers and the d-pad.
  controller: { icon: 'pad', name: 'Controller', binds: [
    { by: 'L stick', icons: ['walk'], does: 'Move' }, { by: 'R stick', icons: ['plus', 'minus'], does: 'Zoom, scroll menus' }, { by: '', glyphs: ['run'], icons: ['shoe'], does: 'Sprint', lit: ['run'] },
    { by: '', glyphs: ['a'], icons: ['hand'], does: 'Do what the mark says', lit: ['a'] }, { by: '', glyphs: ['y'], icons: ['more'], does: 'Next thing', lit: ['y'] },
    { by: '', glyphs: ['b'], icons: ['chevL'], does: 'Back or stop', lit: ['b', 'lb'] },
    { by: '', glyphs: ['x', 'rb'], icons: [CAT.joker.glyph], does: CAT.joker.Many, lit: ['x', 'rb'] },
    { by: 'D-pad ▲', icons: ['map'], does: 'City map', lit: ['up'] }, { by: 'D-pad ▼', icons: ['log'], does: 'Today', lit: ['down'] },
    { by: 'D-pad ◀ ▶', icons: ['fast'], does: 'Speed', lit: ['left', 'right'] }, { by: '', glyphs: ['start'], icons: ['pause'], does: 'Pause', lit: ['start'] },
    { by: '', glyphs: ['select'], icons: ['gear'], does: 'Settings', lit: ['select'] },
  ] },
}, ['icons']);

/** The controls of one scheme: the one asked for (a tab in Settings), else the one in use. Keys and buttons sit two to a row and light up while pressed, so a player can try each
 *  one; mouse and touch gestures take a row each. */
export function ControlsLegend({ scheme }: { scheme?: ControlScheme }) {
  const st = useGame((x) => ({ used: x.controlScheme, lit: x.padLit, pad: x.padName }));
  const show = scheme ?? st.used, s = SCHEMES[show], keys = show === 'keyboard' || show === 'controller';
  // A controller whose name we don't know yet shows Xbox letters, as the prompts do.
  const fam: PadFamily = padFamily(st.pad ?? 'controller');
  return (
    <View accessibilityLabel={t('Controls: {0}', s.name)} style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: u(8) }}>
      {(keys ? s.binds : [...s.binds, BAR]).map((b, i) => <Row key={i} b={b} wide={!keys} fam={fam} lit={show === st.used && !!st.lit && !!b.lit?.includes(st.lit)} />)}
    </View>
  );
}
function Row({ b, wide, fam, lit }: { b: Bind; wide: boolean; fam: PadFamily; lit: boolean }) {
  return (
    <View accessible accessibilityLabel={b.by ? `${b.by}: ${b.does}` : b.does} style={{ width: wide ? '100%' : '50%', flexDirection: 'row', gap: u(8), alignItems: 'center', paddingRight: u(6) }}>
      <View style={{ width: wide ? '42%' : undefined, minWidth: wide ? undefined : u(60), alignItems: 'flex-start' }}>
        {b.glyphs ? <View style={{ flexDirection: 'row', gap: u(4), padding: u(2), borderRadius: u(r.sm), backgroundColor: lit ? T.amber : 'transparent' }}>{b.glyphs.map((g) => <PadGlyph key={g} btn={g} family={fam} size={20} />)}</View>
          : <Text style={font('xs', '800', { color: lit ? T.amberInk : T.ink, ...monoFace('800'), paddingHorizontal: u(5), paddingVertical: u(2), borderRadius: u(r.xs), borderWidth: 1, borderColor: DOLL ? DP.ink : T.lineHi, ...(DOLL ? { boxShadow: `inset 0 1px 0 ${A.cream(0.3)}, 0 2px 0 ${DP.ink}` } as object : null), backgroundColor: lit ? T.amber : T.wellHi, overflow: 'hidden' })}>{b.by}</Text>}
      </View>
      <View style={{ flexDirection: 'row', gap: u(4) }}>{b.icons.map((e, i) => <Icon key={i} e={e} size="md" color={T.ink} />)}</View>
      <Text style={[type.body('sm'), { flexShrink: 1 }]}>{b.does}</Text>
    </View>
  );
}

/** The first run waits here, on the street just before GO. A new player also says here whether they want tutorial hints (decision 287):
 *  either answer starts the run. Asked once, so after that the card only has Continue. */
export function ControlsCard({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const { width, height } = useViewport();
  const st = useGame((x) => (x.controlsOpen ? { scheme: x.controlScheme, ask: x.tipsAsk } : null));
  if (!st) return null;
  // A low screen (a phone on its side) has the question beside the controls, so both show whole.
  const s = SCHEMES[st.scheme], beside = st.ask && height < 560 && width > 640;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.72), alignItems: 'center', justifyContent: 'center', paddingTop: u(insets.top + 10), paddingBottom: u(insets.bottom + 10), paddingHorizontal: u(10) }, fadeIn(200)]}>
      <FocusLevel.Provider value={2}>
        <Animated.View style={[panel, rise(240), { width: u(Math.min(width - 20, beside ? 760 : 440)), maxHeight: u(height - insets.top - insets.bottom - 20), overflow: 'hidden', padding: u(16), gap: u(14) }]}>
          {DOLL ? null : <MicroGrid opacity={0.3} />}
          <SheetHead title={t('Controls')} icon={s.icon} paused />
          <View style={{ flexDirection: beside ? 'row' : 'column', gap: u(beside ? 20 : 14), flexShrink: 1, minHeight: 0 }}>
            <ScrollView style={beside ? { flex: 1 } : { flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: u(12), paddingBottom: u(4) }}>
              <ControlsLegend />
              {st.ask ? null : <Text style={type.body('sm')}>{t('You find this again in Settings.')}</Text>}
            </ScrollView>
            {st.ask ? <TipsAsk beside={beside} /> : null}
          </View>
          {st.ask ? null : <Btn tier="primary" size="lg" autoFocus stretch onPress={() => g.closeControls()}>{t('Continue')}</Btn>}
        </Animated.View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}
/** "Do you want tutorial hints?" and its two answers, no being the default, one above the other where they don't fit side by side (a large interface size). */
function TipsAsk({ beside }: { beside: boolean }) {
  const g = useGameObj();
  return (
    <View style={[{ gap: u(12), borderColor: T.line }, beside ? { flex: 1, paddingLeft: u(20), borderLeftWidth: 1, justifyContent: 'center' } : { paddingTop: u(14), borderTopWidth: 1 }]}>
      <View style={{ gap: u(4) }}>
        <Text accessibilityRole="header" style={type.title('lg')}>{t('Do you want tutorial hints?')}</Text>
        <Text style={type.body('md')}>{t('They pause the game the first time you meet something new. You can turn them on later in Settings.')}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: u(8) }}>
        <Btn size="lg" style={{ flexGrow: 1 }} onPress={() => g.answerTips(true)}>{t('Show hints')}</Btn>
        <Btn tier="primary" size="lg" autoFocus style={{ flexGrow: 1 }} onPress={() => g.answerTips(false)}>{t('No hints')}</Btn>
      </View>
    </View>
  );
}
