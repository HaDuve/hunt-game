// Safe-area insets in design points (Interface size, theme.ts): kept out of theme.ts so the tokens load without the native module.
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { uiScale } from './theme';

/** The device's safe-area insets in design points (they `u()` back to the device inset). */
export function useInsets() {
  const i = useSafeAreaInsets(), k = uiScale();
  return { top: i.top / k, bottom: i.bottom / k, left: i.left / k, right: i.right / k };
}
