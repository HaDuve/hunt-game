// Saved settings and progress. The game reads them synchronously (like localStorage in the browser
// build), so on iOS/Android every key is loaded once at start-up and writes go through to AsyncStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';

const mem = new Map<string, string>();
const PREFIX = 'stc:';
export async function loadStorage() {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    for (const [k, v] of await AsyncStorage.multiGet(keys)) if (v !== null) mem.set(k.slice(PREFIX.length), v);
  } catch { /* first run or storage unavailable: start fresh */ }
}
export const storage = {
  get: (k: string): string | null => mem.get(k) ?? null,
  set: (k: string, v: string) => { mem.set(k, v); void AsyncStorage.setItem(PREFIX + k, v).catch(() => {}); },
};
