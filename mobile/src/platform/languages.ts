import { Platform, Settings } from 'react-native';

/** iOS: the languages set for the phone (or for this app), best first. Intl can't say: iOS gives it only a language the app's
 *  bundle names, and ours names English, so a German iPhone would read as English. Android's Intl is right: nothing to add. */
export function systemLanguages(): string[] {
  if (Platform.OS !== 'ios') return [];
  try {
    const list: unknown = Settings.get('AppleLanguages');
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
}
