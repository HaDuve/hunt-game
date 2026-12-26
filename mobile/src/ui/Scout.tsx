// The scout drone's strip (scout.exe, decision 228), under the HUD while it flies: the seconds it has left, draining, and
// the key that calls it back. Steering is the same as walking, so nothing here explains it.
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { JOKER_DEFS } from '../../../src/survival/jokers';
import { MIN_PER_SEC } from '../../../src/survival/sim';
import { t } from '../../../src/survival/i18n';
import { useGame, useGameObj } from './useGame';
import { Btn } from './kit';
import { Fill, plate, token, well } from './hudLook';
import { Icon } from './Icon';
import { fadeIn } from './anim';
import { T, tabular, type, u } from './theme';

const FULL = JOKER_DEFS.scout.mins! / MIN_PER_SEC;
/** The last seconds turn red. */
const LOW = 5;

/** `top`: where the HUD ends, in design points. */
export function ScoutBar({ top, maxWidth }: { top: number; maxWidth: number }) {
  const g = useGameObj();
  const left = useGame((x) => { const s = x.screen === 'none' && !x.paused() ? x.droneLeft() : null; return s === null ? null : Math.round(s * 10) / 10; });
  // With thumb controls the button under your right thumb lands it (Thumbs.tsx): one key for one thing.
  const thumbs = useGame((x) => x.thumbsOn);
  if (left === null) return null;
  const tone = left <= LOW ? T.danger : T.mint, secs = Math.ceil(left);
  return (
    <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', top: u(top + 8), left: 0, right: 0, alignItems: 'center' }, fadeIn(200)]}>
      <View style={[plate(), { width: u(Math.min(maxWidth, 340)), flexDirection: 'row', alignItems: 'center', gap: u(8), paddingVertical: u(6), paddingHorizontal: u(8) }]}>
        <View style={token(32, tone)}><Icon e={JOKER_DEFS.scout.icon} size="md" color={tone} /></View>
        <View accessible accessibilityLabel={t('Drone: {0} seconds left', secs)} style={[well(8), { flex: 1, height: u(14), padding: u(2.5) }]}><Fill k={left / FULL} tone={tone} /></View>
        <Text style={[type.num('lg', '900'), tabular, { color: tone, minWidth: u(24), textAlign: 'right' }]}>{secs}</Text>
        {thumbs ? null : <Btn size="sm" onPress={() => g.callDrone()} accessibilityLabel={t('Call the drone back')}>{t('Land')}</Btn>}
      </View>
    </Animated.View>
  );
}
