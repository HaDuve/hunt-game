// The street test's own HUD and end card (decision 207). The HUD holds what this run turns on and nothing else: the day
// running out, whether you are in part (without words), and the shard. The end card says how it went, how many runs
// were started in this sitting, and has one button.
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { clock, shardsNeeded } from '../../../src/survival/sim';
import { t } from '../../../src/survival/i18n';
import { useGame, useGameObj } from './useGame';
import { A, DOLL, glass, T, type, u } from './theme';
import { Badge, Btn, Meter } from './kit';
import { Icon } from './Icon';
import { CoverScroll, Freeze } from './Covers';
import { endWord } from '../../../src/survival/story';
import { binShort } from './anim';
import { OutfitBadge, token } from './hudLook';
import { outfit } from './readouts';

export function StreetHud() {
  const h = useGame((g) => {
    const s = g.s, from = s.setup.startAt ?? 0, to = s.setup.endsAt ?? from + 1;
    return { time: clock(s.t).split(' · ')[1], left: Math.round(Math.max(0, Math.min(1, (to - s.t) / (to - from))) * 100), outfit: outfit(s), held: s.runner.clues >= shardsNeeded(s) };
  });
  return (
    <View style={[DOLL ? null : [glass, { paddingHorizontal: u(8) }], { flexDirection: 'row', alignItems: 'center', gap: u(10), minHeight: u(44) }]}>
      <View accessible accessibilityLabel={t('{0}, the day ends at 20:00', h.time)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: u(6), minWidth: 0 }}>
        <Icon e={h.left > 20 ? 'sun' : 'dusk'} size="lg" color={h.left > 20 ? T.amber : T.coral} />
        <Text style={type.num('lg', '900')}>{h.time}</Text>
        <View style={{ flex: 1, flexDirection: 'row', minWidth: 0 }}><Meter value={h.left} height={8} /></View>
      </View>
      <View accessible accessibilityLabel={h.outfit.label}><OutfitBadge icon={h.outfit.icon} state={h.outfit.state} size={42} /></View>
      <View accessible accessibilityLabel={h.held ? t('You have the shard, the exit is open') : t('Get the shard')} style={[token(38, h.held ? T.mint : T.cyan), h.held ? { backgroundColor: A.mint(0.2) } : null]}>
        <Icon e={h.held ? 'door' : 'shard'} size="lg" color={h.held ? T.mint : T.cyan} />
      </View>
    </View>
  );
}

export function StreetResult({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const d = useGame((x) => (x.screen === 'result' && x.s.result ? { kind: x.s.result.kind, text: x.s.result.text, runs: x.streetRuns } : null));
  if (!d) return null;
  return (
    <CoverScroll kind="result" insets={insets} footer={<Btn tier="primary" size="lg" autoFocus icon="play" onPress={() => g.startStreet()}>{t('Again')}</Btn>}>
      <Freeze kind={d.kind} heading={endWord(d.kind)} />
      <Animated.View style={[{ alignItems: 'center', gap: u(10) }, binShort(250)]}>
        <Text style={[type.body('lg'), { textAlign: 'center' }]}>{d.text}</Text>
        <Badge icon="play"><Text style={type.num('md')}>{t('Run {0}', d.runs)}</Text></Badge>
      </Animated.View>
    </CoverScroll>
  );
}
