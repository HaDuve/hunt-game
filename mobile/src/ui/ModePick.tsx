// Story-Mode or Custom Mode: the one choice of a new save, on the title and right under the empty save slot. The two keys stand
// side by side. Story-Mode is the default (owner, Dec 2026): the wide amber one, focused, and a press starts the run. Custom Mode
// opens its settings first (Custom.tsx). A save keeps its mode and wears its name.
import { Text, View } from 'react-native';
import { Icon } from './Icon';
import { Badge, Btn } from './kit';
import { T, u, word } from './theme';
import { t, localize } from '../../../src/survival/i18n';

const MODES: { custom: boolean; icon: string; name: string }[] = localize([
  { custom: false, icon: 'hack', name: 'Story-Mode' },
  { custom: true, icon: 'sliders', name: 'Custom Mode' },
]);
export function ModePick({ onStory, onCustom }: { onStory: () => void; onCustom: () => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: u(10) }}>
      {MODES.map((m) => {
        const ink = m.custom ? T.ink : T.amberInk;
        return (
          <Btn key={m.name} tier={m.custom ? 'secondary' : 'primary'} size="lg" autoFocus={!m.custom} sound={m.custom ? 'none' : 'big'} onPress={m.custom ? onCustom : onStory} accessibilityLabel={modeName(m.custom)}
            style={{ flexGrow: m.custom ? 1 : 3, flexShrink: 1, gap: u(6), minHeight: u(60), paddingHorizontal: u(10) }}>
            <Icon e={m.icon} size="lg" color={ink} />
            <Text numberOfLines={1} style={word('lg', '900', { color: ink })}>{m.name}</Text>
          </Btn>
        );
      })}
    </View>
  );
}
export const modeName = (custom: boolean) => (custom ? t('Custom Mode') : t('Story-Mode'));
export const ModeBadge = ({ custom }: { custom: boolean }) => <Badge>{modeName(custom)}</Badge>;
