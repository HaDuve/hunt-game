// The one headline (#51): the poster's letters, coloured by meaning. It stands still; what brings it in moves it (anim.ts `slam`).
import { Platform, Text, View } from 'react-native';
import { displayFace, font, T, u } from './theme';
import { dollhouseUI } from '../../../src/survival/dollhouse/look';
import { stickerText } from './dollhouseFx';
import { MEANING_TOKEN, type Meaning } from './slamPlan';

export function Slam({ text, meaning, size = 34, spacing = 1, maxWidthFit, color }: { text: string; meaning: Meaning; size?: number; spacing?: number; maxWidthFit?: boolean; /** Instead of the meaning's own colour (a headline printed on paper). */ color?: string }) {
  const colour = color ?? T[MEANING_TOKEN[meaning]];
  const pad = Platform.OS === 'ios' ? size * 0.1 : 0;
  const st = font(size, '700', { ...displayFace('700'), color: colour, letterSpacing: u(spacing), lineHeight: u(size * 1.05 + pad * 2), marginVertical: u(-pad), textTransform: 'uppercase', textAlign: 'center' });
  // A headline in ink on the paper needs no ink rim: it would only close the letters up.
  if (dollhouseUI() && !color) Object.assign(st, stickerText(size, colour));
  const fit = maxWidthFit ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.6 } : {};
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={text}>
      <Text {...fit} style={st}>{text}</Text>
    </View>
  );
}
