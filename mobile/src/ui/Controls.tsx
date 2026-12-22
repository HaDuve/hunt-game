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
const BAR: Bind = localize({ by: 'Bottom bar', icons: ['log', 'map', 'pause', CAT.joker.glyph], does: 'Log, map, speed, hacks' });
export const SCHEMES: Record<ControlScheme, { icon: string; name: string; binds: Bind[] }> = localize({
  mouse: { icon: 'mouse', name: 'Mouse', binds: [
    { by: 'Left-click', icons: ['walk'], does: 'Walk there' },
    { by: 'Hold left button', icons: ['walk'], does: 'Walk toward the cursor' },
    { by: 'Double-click', icons: ['shoe'], does: 'Sprint there' },
    { by: 'Right-click', icons: ['hand'], does: 'Use it or talk' },
    { by: 'Right-click yourself', icons: ['more'], does: 'Everything in reach' },
  ] },
  tap: { icon: 'tap', name: 'Touch', binds: [
    { by: 'Tap the ground', icons: ['walk'], does: 'Walk there' },
    { by: 'Double-tap', icons: ['shoe'], does: 'Sprint there' },
    { by: 'Tap a person or thing', icons: ['hand'], does: 'Use it or talk' },
    { by: 'Tap yourself', icons: ['more'], does: 'Everything in reach' },
  ] },
  thumbs: { icon: 'stick', name: 'Thumb sticks', binds: [
    { by: 'Drag left thumb', icons: ['walk'], does: 'Move' },
    { by: 'Tap right side', icons: ['hand'], does: 'Act' },
    { by: 'Hold right side', icons: ['more'], does: 'Everything in reach' },
    { by: 'Swipe up, hold', icons: ['shoe'], does: 'Sprint' },
    { by: 'Swipe left', icons: [CAT.joker.glyph], does: CAT.joker.Many },
    { by: 'Swipe right', icons: ['map'], does: 'City map' },
    { by: 'Swipe down', icons: ['chevL'], does: 'Back or stop' },
    { by: 'Tap the city', icons: ['tap'], does: 'Walk there or use it' },
  ] },
  keyboard: { icon: 'keys', name: 'Keyboard', binds: [
    { by: 'WASD · ←↑↓→', icons: ['walk'], does: 'Move' }, { by: 'Shift', icons: ['shoe'], does: 'Sprint', lit: ['run'] },
    { by: 'E', icons: ['hand'], does: 'Act', lit: ['a'] }, { by: 'F', icons: ['more'], does: 'More nearby', lit: ['y'] },
    { by: 'Esc', icons: ['chevL'], does: 'Back', lit: ['b'] }, { by: 'J', icons: [CAT.joker.glyph], does: CAT.joker.Many, lit: ['x'] },
    { by: 'M', icons: ['map'], does: 'City map', lit: ['map'] }, { by: 'L', icons: ['log'], does: 'Log', lit: ['log'] },
    { by: 'P', icons: ['pause'], does: 'Pause', lit: ['start'] }, { by: ', · .', icons: ['fast'], does: 'Speed', lit: ['lb', 'rb'] },
    { by: 'Tab', icons: ['gear'], does: 'Settings', lit: ['select'] },
  ] },
  // Letters (decision 205): each thing in reach and each choice shows its own button; the tools are on the bumpers and the d-pad.
  controller: { icon: 'pad', name: 'Controller', binds: [
    { by: 'L stick', icons: ['walk'], does: 'Move' }, { by: '', glyphs: ['run'], icons: ['shoe'], does: 'Sprint', lit: ['run'] },
    { by: '', glyphs: ['a'], icons: ['hand'], does: 'Use the nearest', lit: ['a'] }, { by: '', glyphs: ['b', 'x', 'y'], icons: ['hand'], does: 'Use what shows it', lit: ['b', 'x', 'y'] },
    { by: '', glyphs: ['lt'], icons: ['more'], does: 'Hold: next four', lit: ['lt'] }, { by: '', glyphs: ['lb'], icons: ['chevL'], does: 'Back or stop', lit: ['lb'] },
    { by: '', glyphs: ['rb'], icons: [CAT.joker.glyph], does: CAT.joker.Many, lit: ['rb'] },
    { by: 'D-pad ▲', icons: ['map'], does: 'City map', lit: ['up'] }, { by: 'D-pad ▼', icons: ['log'], does: 'Log', lit: ['down'] },
    { by: 'D-pad ◀ ▶', icons: ['fast'], does: 'Speed', lit: ['left', 'right'] }, { by: '', glyphs: ['start'], icons: ['pause'], does: 'Pause', lit: ['start'] },
    { by: '', glyphs: ['select'], icons: ['gear'], does: 'Settings', lit: ['select'] },
  ] },
});

/** The controls of the scheme in use. Keys and buttons sit two to a row and light up while pressed, so a player can try each
 *  one; mouse and touch gestures take a row each. */
export function ControlsLegend() {
  const st = useGame((x) => ({ scheme: x.controlScheme, lit: x.padLit, pad: x.padName }));
  const s = SCHEMES[st.scheme], keys = st.scheme === 'keyboard' || st.scheme === 'controller';
  // A controller whose name we don't know yet shows Xbox letters, as the prompts do.
  const fam: PadFamily = padFamily(st.pad ?? 'controller');
  return (
    <View accessibilityLabel={t('Controls: {0}', s.name)} style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: u(8) }}>
      {(keys ? s.binds : [...s.binds, BAR]).map((b, i) => <Row key={i} b={b} wide={!keys} fam={fam} lit={!!st.lit && !!b.lit?.includes(st.lit)} />)}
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
      <Text style={[type.body('sm'), { flexShrink: 1 }]} numberOfLines={2}>{b.does}</Text>
    </View>
  );
}

/** The first run waits here, on the street just before GO, until you press Continue. */
export function ControlsCard({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const { width, height } = useViewport();
  const st = useGame((x) => (x.controlsOpen ? { scheme: x.controlScheme } : null));
  if (!st) return null;
  const s = SCHEMES[st.scheme];
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.72), alignItems: 'center', justifyContent: 'center', paddingTop: u(insets.top + 10), paddingBottom: u(insets.bottom + 10), paddingHorizontal: u(10) }, fadeIn(200)]}>
      <FocusLevel.Provider value={2}>
        <Animated.View style={[panel, rise(240), { width: u(Math.min(width - 20, 440)), maxHeight: u(height - insets.top - insets.bottom - 20), overflow: 'hidden', padding: u(16), gap: u(14) }]}>
          {DOLL ? null : <MicroGrid opacity={0.3} />}
          <SheetHead title={t('Controls')} icon={s.icon} kicker={s.name} paused />
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: u(12), paddingBottom: u(4) }}>
            <ControlsLegend />
            <Text style={type.body('sm')}>{t('You find this again in Settings.')}</Text>
          </ScrollView>
          <Btn tier="primary" size="lg" autoFocus stretch onPress={() => g.closeControls()}>{t('Continue')}</Btn>
        </Animated.View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}
