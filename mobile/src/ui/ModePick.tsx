// Arcade or hardcore (decision 295): the one choice of a new save, on the title and right under the empty save slot. The two keys
// stand side by side and a press starts the run. The save keeps its mode; hardcore ones wear the badge.
import { Text, View } from 'react-native';
import { Icon } from './Icon';
import { Badge, Btn } from './kit';
import { font, T, u, word } from './theme';
import { t, localize } from '../../../src/survival/i18n';

const MODES: { hard: boolean; icon: string; name: string; text: string }[] = localize([
  { hard: false, icon: 'play', name: 'Arcade', text: 'Hacks, mods, hints' },
  { hard: true, icon: 'skull', name: 'Hardcore', text: 'Stats and time only' },
]);
export function ModePick({ onPick }: { onPick: (hard: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: u(10), alignItems: 'stretch' }}>
      {MODES.map((m) => {
        const ink = m.hard ? T.ink : T.amberInk;
        return (
          <Btn key={m.name} tier={m.hard ? 'danger' : 'primary'} size="lg" autoFocus={!m.hard} sound="big" onPress={() => onPick(m.hard)} accessibilityLabel={`${m.name}. ${m.text}`}
            style={{ flex: 1, flexDirection: 'column', gap: u(4), minHeight: u(72), paddingHorizontal: u(8), paddingVertical: u(10) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
              <Icon e={m.icon} size="lg" color={m.hard ? T.coral : ink} />
              <Text numberOfLines={1} style={word('lg', '900', { color: ink })}>{m.name}</Text>
            </View>
            <Text numberOfLines={1} style={font('sm', '700', { color: ink, textAlign: 'center' })}>{m.text}</Text>
          </Btn>
        );
      })}
    </View>
  );
}
/** Plain, without the skull: on the title and the save cards that one is your nemesis. */
export const HardBadge = () => <Badge>{t('Hardcore')}</Badge>;
