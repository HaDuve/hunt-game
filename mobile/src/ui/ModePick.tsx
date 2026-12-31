// Story-Mode or Custom Mode: the one choice of a new save, on the title and right under the empty save slot. The two keys stand
// side by side. Story-Mode is the default (owner, Dec 2026): the wide red one, focused, and a press starts the run. Custom Mode
// opens its settings first (Custom.tsx). A save keeps its mode and wears its name.
import { View } from 'react-native';
import { Badge, Btn } from './kit';
import { T, type, u, useViewport } from './theme';
import { t, localize } from '../../../src/survival/i18n';

const MODES: { custom: boolean; icon: string; name: string }[] = localize([
  { custom: false, icon: 'hack', name: 'Story-Mode' },
  { custom: true, icon: 'sliders', name: 'Custom Mode' },
]);
export function ModePick({ onStory, onCustom }: { onStory: () => void; onCustom: () => void }) {
  // At a large Interface size the words need the room the pictures take.
  const roomy = useViewport().width >= 340;
  return (
    <View style={{ flexDirection: 'row', gap: u(10) }}>
      {MODES.map((m) => {
        return (
          <Btn key={m.name} tier={m.custom ? 'secondary' : 'primary'} size="lg" autoFocus={!m.custom} sound={m.custom ? 'none' : 'big'} onPress={m.custom ? onCustom : onStory} icon={roomy ? m.icon : undefined} label={modeName(m.custom)}
            textStyle={m.custom ? undefined : { ...type.display('xl'), color: T.actInk }} style={{ flexGrow: m.custom ? 1 : 3, flexShrink: 1, gap: u(6), minHeight: u(60), paddingHorizontal: u(10) }} />
        );
      })}
    </View>
  );
}
export const modeName = (custom: boolean) => (custom ? t('Custom Mode') : t('Story-Mode'));
export const ModeBadge = ({ custom }: { custom: boolean }) => <Badge>{modeName(custom)}</Badge>;
