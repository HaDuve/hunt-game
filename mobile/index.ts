import { createElement, useEffect, useState, type ComponentType } from 'react';
import { registerRootComponent } from 'expo';
import { observed } from './src/platform/observe';
import { loadStorage } from './src/platform/storage';

// The app reads saves and settings while its files load, so the store is read first.
function Boot() {
  const [App, setApp] = useState<ComponentType | null>(null);
  useEffect(() => {
    void loadStorage().then(() => {
      setApp(() => (require('./App') as { default: ComponentType }).default);
    });
  }, []);
  return App ? createElement(App) : null;
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => Boot);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(observed(Boot));
