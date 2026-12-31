// The system's splash (expo-splash-screen) stays until the loading screen's picture can be seen. It may be missing or already gone:
// neither may ever stop the game.
import * as SplashScreen from 'expo-splash-screen';

let hidden = false;
export function holdSplash() {
  try { SplashScreen.setOptions({ duration: 300, fade: true }); void SplashScreen.preventAutoHideAsync().catch(() => {}); } catch { /* no splash to hold */ }
}
export function hideSplash() {
  if (hidden) return;
  hidden = true;
  try { SplashScreen.hide(); } catch { /* gone already */ }
}
