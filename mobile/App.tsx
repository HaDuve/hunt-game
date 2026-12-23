// Survive the City, React Native edition. Rules, rendering, story and sound are the browser game's own
// code (../src/survival); this app hosts them on iOS, Android and the web.
import { useEffect, useState } from 'react';
import { Dimensions, Platform, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Game } from './src/game/game';
import { CITY } from '../src/survival/city';
import { roofs } from '../src/survival/sim';
import { GameContext } from './src/ui/useGame';
import { GameScreen } from './src/ui/GameScreen';
import { loadFonts } from './src/ui/fonts';
import { T } from './src/ui/theme';
import { storage } from './src/platform/storage';
import { setupSound } from './src/platform/sound';
import { onAway } from './src/platform/away';
import { finePointerNow } from './src/ui/pointerMode';
import { No3D } from './src/ui/No3D';

export default function App() {
  const [game, setGame] = useState<Game | null>(null);
  useEffect(() => {
    void (async () => {
      // Chakra Petch + IBM Plex Mono; never rejects: on failure or timeout the system fonts stay (decision 155).
      await loadFonts(); // (the store is loaded already: index.ts)
      setupSound();
      // Test versions (decision 207) have their own web links: `?test=street`, and `?test=whole`, the normal game with acting
      // in it, or `?test=core`, the same with much of the rest cut, whose saves are kept apart. A page that can't carry a query says it on <html data-test>.
      const test = Platform.OS === 'web' ? new URLSearchParams(window.location.search).get('test') ?? document.documentElement.dataset.test : undefined;
      const acting = test === 'whole' || test === 'core' ? test : undefined;
      const store = acting ? { get: (k: string) => storage.get(`${acting}.${k}`), set: (k: string, v: string) => storage.set(`${acting}.${k}`, v) } : storage;
      const g = new Game(store, undefined, finePointerNow(), acting);
      // Window lost focus or the app went to the background: pause the run (its sound stops in setupSound).
      onAway((away) => { if (away) g.away(); });
      // Test hook for headless checks (same shape as the browser build's window.__game).
      if (Platform.OS === 'web') Object.assign(window, { __game: g, __city: CITY, __roofs: roofs });
      if (test === 'street') g.startStreet();
      setGame(g);
    })();
    // Phones play in portrait (one-handed); tablets turn freely.
    const { width, height } = Dimensions.get('screen');
    if (Platform.OS !== 'web' && Math.min(width, height) < 600) void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);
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
