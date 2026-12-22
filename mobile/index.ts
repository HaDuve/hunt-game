import { createElement, useEffect, useState, type ComponentType } from 'react';
import { registerRootComponent } from 'expo';
import { chooseLook } from '../src/survival/dollhouse/look';
import { parseSettings, SETTINGS_KEY } from './src/game/profile';
import { loadStorage, storage } from './src/platform/storage';

// Menus take their colours, shapes and fonts from the look when their files load (src/ui/theme.ts), so the saved choice has
// to be known first: read the store, then load the app.
function Boot() {
  const [App, setApp] = useState<ComponentType | null>(null);
  useEffect(() => {
    void loadStorage().then(() => {
      chooseLook(parseSettings(storage.get(SETTINGS_KEY)).look);
      setApp(() => (require('./App') as { default: ComponentType }).default);
    });
  }, []);
  return App ? createElement(App) : null;
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => Boot);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(Boot);
