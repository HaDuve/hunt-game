// Manhunt, React Native edition. Rules, rendering, story and sound are the browser game's own
// code (../src/survival); this app hosts them on iOS, Android and the web.
import { useEffect, useState } from 'react';
import { Dimensions, Platform, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Game, startUi } from './src/game/game';
import { CITY } from '../src/survival/city';
import { roofs } from '../src/survival/sim';
import { washLines } from '../src/survival/washline';
import { setWeather } from '../src/survival/render';
import { GameContext } from './src/ui/useGame';
import { GameScreen } from './src/ui/GameScreen';
import { loadFonts } from './src/ui/fonts';
import { T } from './src/ui/theme';
import { setSystemLanguages } from '../src/survival/i18n';
import { systemLanguages } from './src/platform/languages';
import { storage } from './src/platform/storage';
import { setupSound } from './src/platform/sound';
import { holdLoops, onAway } from './src/platform/away';
import { onBrowserBack } from './src/platform/browserBack';
import { markInteractive, reportError } from './src/platform/observe';
import { finePointerNow } from './src/ui/pointerMode';
import { No3D } from './src/ui/No3D';
import { loadingLine } from './src/game/guide';
import { setLoadingTip } from './src/brand/ready';

export default function App() {
  const [game, setGame] = useState<Game | null>(null);
  useEffect(() => {
    void (async () => {
      // Chakra Petch + IBM Plex Mono; never rejects: on failure or timeout the system fonts stay (decision 155).
      const f = await loadFonts(); // (the store is loaded already: index.ts)
      if (!f.loaded) reportError(new Error(`fonts: ${f.reason}`), 'fonts');
      setupSound();
      setSystemLanguages(systemLanguages()); // before the game: a first start opens in the device's language
      const g = new Game(storage, undefined, finePointerNow(), startUi(Dimensions.get('window').width, Dimensions.get('window').height));
      // One rule from the guide on the loading screen, in the player's language: the game has just set it.
      setLoadingTip(loadingLine(Math.random()));
      // Window lost focus or the app went to the background: save and pause the run, and let the picture rest (its sound stops in setupSound).
      onAway((away) => { if (away) g.away(); else g.awake(); holdLoops(away); });
      onBrowserBack(() => g.back());
      // Test hook for headless checks (same shape as the browser build's window.__game).
      if (Platform.OS === 'web') Object.assign(window, { __weather: setWeather, __game: g, __city: CITY, __roofs: roofs, __lines: washLines });
      // The street test (decision 207) has its own web link and nothing else: `?test=street`.
      if (Platform.OS === 'web' && new URLSearchParams(window.location.search).get('test') === 'street') g.startStreet();
      setGame(g);
    })();
    // Phones play in portrait (one-handed); tablets turn freely.
    const { width, height } = Dimensions.get('screen');
    if (Platform.OS !== 'web' && Math.min(width, height) < 600) void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);
  // The title is on screen and takes presses.
  useEffect(() => { if (game) markInteractive(); }, [game]);
  return (
    <SafeAreaProvider>
      <StatusBar style="light" hidden />
      <View style={{ flex: 1, backgroundColor: T.bg }}>
        {game ? <GameContext.Provider value={game}><GameScreen /></GameContext.Provider> : null}
        {game ? <No3D /> : null}
      </View>
    </SafeAreaProvider>
  );
}
