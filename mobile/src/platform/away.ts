// iOS/Android: the app counts as away whenever it isn't the active app (backgrounded, app switcher, a call,
// Control Center pulled down). The game pauses and its sound stops while away (QA round 7).
import { AppState } from 'react-native';

/** Calls back with true when the app leaves the foreground, false when it comes back (only on a change). */
export function onAway(cb: (away: boolean) => void) {
  let away = AppState.currentState !== 'active';
  AppState.addEventListener('change', (st) => { const now = st !== 'active'; if (now !== away) { away = now; cb(now); } });
}
/** Nothing to do here: a phone doesn't draw an app that isn't in front. */
export function holdLoops(_away: boolean) {}
