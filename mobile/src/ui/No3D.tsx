// The city is always drawn in 3D (owner, Dec 2026: the 2D fallback is gone). Where 3D can't run, the game says so plainly,
// in the player's language, instead of showing a blank street. The hosts (GameCanvas, GameCanvas.web) report why.
import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { t } from '../../../src/survival/i18n';
import { Btn } from './kit';
import { T, font, u } from './theme';
import { setReady } from '../brand/ready';

/** Why there is no 3D: `browser` (no WebGL 2 here), `update` (a store build made before 3D: no expo-gl), `failed` (the GPU
 *  would not start, or the context was lost). */
export type No3DReason = 'browser' | 'update' | 'failed';

let reason: No3DReason | null = null;
const subs = new Set<(r: No3DReason | null) => void>();
/** Report that the world can't be drawn (or, with null, that a retry may try again). */
export function set3DProblem(r: No3DReason | null) {
  if (r === reason) return;
  reason = r;
  if (r) setReady(); // no picture will come: show the message, not the loading screen
  for (const f of subs) f(r);
}
export const no3DReason = () => reason;
export function useNo3D(): No3DReason | null {
  const [r, setR] = useState(reason);
  useEffect(() => { subs.add(setR); setR(reason); return () => { subs.delete(setR); }; }, []);
  return r;
}

/** What the screen says for each reason: a title, one line on what to do, and whether a retry can help. */
export function no3DText(r: No3DReason): { title: string; body: string; retry: boolean } {
  const title = t('This game needs 3D graphics');
  if (r === 'browser') return { title, body: t('This browser can\'t draw 3D (WebGL 2 is missing or turned off). Open the game in a current Chrome, Safari, Firefox or Edge, or turn on hardware acceleration.'), retry: true };
  if (r === 'update') return { title, body: t('This version of the app can\'t draw 3D. Update Survive the City from the App Store or Google Play.'), retry: false };
  return { title, body: t('Your device couldn\'t start the 3D graphics. Close other apps and try again.'), retry: true };
}

/** Covers the whole game while 3D is missing. Retry reloads the page on the web; in the app it starts the 3D view again. */
export function No3D() {
  const r = useNo3D();
  if (!r) return null;
  const m = no3DText(r);
  const retry = () => {
    if (Platform.OS === 'web') { try { window.location.reload(); } catch { /* nothing to reload */ } return; }
    set3DProblem(null);
  };
  return (
    <View accessibilityRole="alert" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: T.bg, alignItems: 'center', justifyContent: 'center', padding: u(28), zIndex: 100 }}>
      <View style={{ maxWidth: u(420), alignItems: 'center', gap: u(14) }}>
        <Text style={{ ...font('xl', '800'), textAlign: 'center' }}>{m.title}</Text>
        <Text style={{ ...font('base', '400', { color: T.ink2 }), textAlign: 'center', lineHeight: u(21) }}>{m.body}</Text>
        {m.retry ? <Btn tier="primary" onPress={retry} autoFocus>{t('Try again')}</Btn> : null}
      </View>
    </View>
  );
}
