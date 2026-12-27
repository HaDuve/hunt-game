// Quick play or story (decisions 296 and 302): the one choice of a new save, on the title and right under the empty save slot. The
// two keys stand side by side and a press starts the run. Quick play is the default: the wide amber one, focused. A save keeps its
// mode and wears its name.
import { Text, View } from 'react-native';
import { Icon } from './Icon';
import { Badge, Btn } from './kit';
import { font, T, u, word } from './theme';
import { t, localize } from '../../../src/survival/i18n';

const MODES: { quick: boolean; icon: string; name: string; text: string }[] = localize([
  { quick: true, icon: 'fast', name: 'Quick play', text: 'Straight in, no extras' },
  { quick: false, icon: 'hack', name: 'Story', text: 'Hacks and mods' },
]);
export function ModePick({ onPick }: { onPick: (quick: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: u(10), alignItems: 'stretch' }}>
      {MODES.map((m) => {
        const ink = m.quick ? T.amberInk : T.ink;
        return (
          <Btn key={m.name} tier={m.quick ? 'primary' : 'secondary'} size="lg" autoFocus={m.quick} sound="big" onPress={() => onPick(m.quick)} accessibilityLabel={`${m.name}. ${m.text}`}
            style={{ flex: m.quick ? 3 : 2, flexDirection: 'column', gap: u(4), minHeight: u(72), paddingHorizontal: u(8), paddingVertical: u(10) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
              <Icon e={m.icon} size="lg" color={ink} />
              <Text numberOfLines={1} style={word('lg', '900', { color: ink })}>{m.name}</Text>
            </View>
            <Text numberOfLines={1} style={font('sm', '700', { color: ink, textAlign: 'center' })}>{m.text}</Text>
          </Btn>
        );
      })}
    </View>
  );
}
export const modeName = (quick: boolean) => (quick ? t('Quick play') : t('Story'));
export const ModeBadge = ({ quick }: { quick: boolean }) => <Badge>{modeName(quick)}</Badge>;
