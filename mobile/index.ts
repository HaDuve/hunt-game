import { createElement, Fragment, useEffect, useState, type ComponentType } from 'react';
import { registerRootComponent } from 'expo';
import { observed } from './src/platform/observe';
import { loadStorage } from './src/platform/storage';
import { Loading } from './src/brand/Loading';
import { holdSplash } from './src/brand/splash';

holdSplash();

// The app reads saves and settings while its files load, so the store is read first. The loading screen lies over
// everything until the city is drawn (src/brand/ready.ts); it reads no settings, so it can be there before them.
function Boot() {
  const [App, setApp] = useState<ComponentType | null>(null);
  useEffect(() => {
    void loadStorage().then(() => {
      setApp(() => (require('./App') as { default: ComponentType }).default);
    });
  }, []);
  return createElement(Fragment, null, App ? createElement(App) : null, createElement(Loading));
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => Boot);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(observed(Boot));
