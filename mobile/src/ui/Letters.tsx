// The letters on your hacks (decision 205): with a controller, each hack shows the button that runs it, drawn the way the
// player's own controller labels it. Things in the city have one mark and one button instead (Mark.tsx, decision 209).
import { View } from 'react-native';
import { LETTER_BTNS } from '../game/inputRouter';
import { padFamily } from '../game/pad';
import { PadGlyph } from './glyphs';
import { u } from './theme';
import { useGame } from './useGame';

/** The button for letter `i`; past the first three the left trigger comes first (and the right one too, past six). Dim while
 *  another three are on. */
export function Letter({ i, size = 20 }: { i: number; size?: number }) {
  const st = useGame((x) => (x.lettersOn ? { page: x.letterPage, name: x.padName } : null));
  if (!st || i >= 3 * LETTER_BTNS.length) return null;
  const fam = padFamily(st.name ?? 'controller'), page = Math.floor(i / LETTER_BTNS.length), on = page === st.page;
  return (
    <View pointerEvents="none" style={{ flexDirection: 'row', alignItems: 'center', gap: u(1), opacity: on ? 1 : 0.55 }}>
      {page > st.page ? <PadGlyph btn="lt" size={size * 0.8} family={fam} /> : null}
      {page > 1 && st.page < 2 ? <PadGlyph btn="run" size={size * 0.8} family={fam} /> : null}
      <PadGlyph btn={LETTER_BTNS[i % LETTER_BTNS.length]} size={size} family={fam} />
    </View>
  );
}
