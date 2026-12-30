import { Linking } from 'react-native';

/** iOS/Android: the system's browser. */
export function openLink(url: string) { void Linking.openURL(url).catch(() => {}); }
