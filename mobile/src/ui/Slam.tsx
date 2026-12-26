// The one headline (#51): condensed Chakra Petch caps that glitch in for ~200 ms, coloured by meaning.
// Reduced motion shows it without the glitch.
import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { displayFace, font, T, u } from './theme';
import { dollhouseUI } from '../../../src/survival/dollhouse/look';
import { stickerText } from './dollhouseFx';
import { glitchPlan, MEANING_TOKEN, splitTokens, type GlitchStep, type Meaning } from './slamPlan';

export function Slam({ text, meaning, size = 34, spacing = 1, maxWidthFit, color, still }: { text: string; meaning: Meaning; size?: number; spacing?: number; maxWidthFit?: boolean; /** Instead of the meaning's own colour (a headline printed on paper). */ color?: string; /** No glitch: the word already landed somewhere else. */ still?: boolean }) {
  const reduced = useReducedMotion();
  const [gl, setGl] = useState<GlitchStep | null>(null);
  useEffect(() => {
    const plan = glitchPlan(reduced || !!still);
    if (!plan) { setGl(null); return; }
    const timers = plan.steps.map((s) => setTimeout(() => setGl(s), s.at));
    timers.push(setTimeout(() => setGl(null), plan.ms));
    return () => timers.forEach(clearTimeout);
  }, [reduced, still, text]);
  const colour = color ?? T[MEANING_TOKEN[meaning]];
  const split = splitTokens(meaning);
  const pad = Platform.OS === 'ios' ? size * 0.1 : 0;
  const st = font(size, '700', { ...displayFace('700'), color: colour, letterSpacing: u(spacing), lineHeight: u(size * 1.05 + pad * 2), marginVertical: u(-pad), textTransform: 'uppercase', textAlign: 'center' });
  // A headline in ink on the paper needs no ink rim: it would only close the letters up.
  if (dollhouseUI() && !color) Object.assign(st, stickerText(size, colour));
  const fit = maxWidthFit ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.6 } : {};
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={text}>
      <Text {...fit} style={st}>{text}</Text>
      {gl ? (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', left: u(gl.dx), top: 0, right: 0, height: u(gl.top ? size * 0.5 : size * 1.1), overflow: 'hidden', opacity: 0.85 }}><Text style={[st, { color: T[split.top] }]}>{text}</Text></View>
          <View pointerEvents="none" style={{ position: 'absolute', left: u(-gl.dx), top: u(size * 0.55), right: 0, height: u(size * 0.55), overflow: 'hidden', opacity: 0.85 }}><Text style={[st, { color: T[split.bottom], marginTop: u(-size * 0.55 - pad) }]}>{text}</Text></View>
        </>
      ) : null}
    </View>
  );
}
