// Survive the City, React Native edition. Rules, rendering, story and sound are the browser game's own
// code (../src/survival); this app hosts them on iOS, Android and the web.
import { useEffect, useState } from 'react';
import { Dimensions, Platform, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Game } from './src/game/game';
import { CITY } from '../src/survival/city';
import { GameContext } from './src/ui/useGame';
import { GameScreen } from './src/ui/GameScreen';
import { loadStorage, storage } from './src/platform/storage';
import { setupSound } from './src/platform/sound';

export default function App() {
  const [game, setGame] = useState<Game | null>(null);
  useEffect(() => {
    void (async () => {
      await loadStorage();
      setupSound();
      const g = new Game(storage);
      // Test hook for headless checks (same shape as the browser build's window.__game).
      if (Platform.OS === 'web') Object.assign(window, { __game: g, __city: CITY });
      setGame(g);
    })();
    // Phones play in portrait (one-handed); tablets turn freely.
    const { width, height } = Dimensions.get('screen');
    if (Platform.OS !== 'web' && Math.min(width, height) < 600) void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);
  return (
    <SafeAreaProvider>
      <StatusBar style="light" hidden />
      <View style={{ flex: 1, backgroundColor: '#0b0e15' }}>
        {game ? <GameContext.Provider value={game}><GameScreen /></GameContext.Provider> : null}
      </View>
    </SafeAreaProvider>
  );
}
