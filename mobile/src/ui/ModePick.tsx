// Quick play or story (decisions 296 and 302): the one choice of a new save, on the title and right under the empty save slot. The
// two keys stand side by side and a press starts the run. Quick play is the default: the wide amber one, focused. A save keeps its
// mode and wears its name.
import { Text, View } from 'react-native';
import { Icon } from './Icon';
import { Badge, Btn } from './kit';
import { T, u, word } from './theme';
import { t, localize } from '../../../src/survival/i18n';

const MODES: { quick: boolean; icon: string; name: string }[] = localize([
  { quick: true, icon: 'fast', name: 'Quick play' },
  { quick: false, icon: 'hack', name: 'Story-Mode' },
]);
export function ModePick({ onPick }: { onPick: (quick: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: u(10) }}>
      {MODES.map((m) => {
        const ink = m.quick ? T.amberInk : T.ink;
        return (
          <Btn key={m.name} tier={m.quick ? 'primary' : 'secondary'} size="lg" autoFocus={m.quick} sound="big" onPress={() => onPick(m.quick)} accessibilityLabel={m.name}
            style={{ flexGrow: m.quick ? 3 : 1, flexShrink: 1, gap: u(6), minHeight: u(60), paddingHorizontal: u(10) }}>
            <Icon e={m.icon} size="lg" color={ink} />
            <Text numberOfLines={1} style={word('lg', '900', { color: ink })}>{m.name}</Text>
          </Btn>
        );
      })}
    </View>
  );
}
export const modeName = (quick: boolean) => (quick ? t('Quick play') : t('Story-Mode'));
export const ModeBadge = ({ quick }: { quick: boolean }) => <Badge>{modeName(quick)}</Badge>;
