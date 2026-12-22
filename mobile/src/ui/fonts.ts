// Dollhouse look: Fredoka, a round face, takes the headlines.
// Fonts (decision 155): Chakra Petch for headlines, IBM Plex Mono for telemetry, the system font for body.
// The files ship in assets/fonts and load through expo-font. If loading fails or takes too long the game
// carries on with the system fonts: `loadFonts` never rejects.
import { Platform } from 'react-native';
import { dollhouseUI } from '../../../src/survival/dollhouse/look';

/** `display`: headline family (bold); `displaySemi`: lighter headline; `mono`: telemetry; `monoMedium`: heavier telemetry. */
export type FontFamilies = { display: string; displaySemi: string; mono: string; monoMedium: string };

/** The system fonts we fall back to. */
export const SYSTEM_FONTS: FontFamilies = {
  display: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }) as string,
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, "SF Mono", Menlo, monospace' }) as string,
  displaySemi: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }) as string,
  monoMedium: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, "SF Mono", Menlo, monospace' }) as string,
};

/** Family names as registered with expo-font, and how the families are stacked on top of the system fallback. */
export const FONT_NAMES = { displaySemi: dollhouseUI() ? 'Fredoka-SemiBold' : 'ChakraPetch-SemiBold', displayBold: dollhouseUI() ? 'Fredoka-Bold' : 'ChakraPetch-Bold', mono: 'IBMPlexMono-Regular', monoMedium: 'IBMPlexMono-Medium' } as const;
export const LOADED_FONTS: FontFamilies = {
  display: Platform.OS === 'web' ? `${FONT_NAMES.displayBold}, ${SYSTEM_FONTS.display}` : FONT_NAMES.displayBold,
  mono: Platform.OS === 'web' ? `${FONT_NAMES.mono}, ${SYSTEM_FONTS.mono}` : FONT_NAMES.mono,
  displaySemi: Platform.OS === 'web' ? `${FONT_NAMES.displaySemi}, ${SYSTEM_FONTS.displaySemi}` : FONT_NAMES.displaySemi,
  monoMedium: Platform.OS === 'web' ? `${FONT_NAMES.monoMedium}, ${SYSTEM_FONTS.monoMedium}` : FONT_NAMES.monoMedium,
};

/** Give up on the fonts after this long and start with the system fonts. */
export const FONT_TIMEOUT_MS = 4000;

export type FontLoader = () => Promise<unknown>;
export type FontResult = { loaded: boolean; families: FontFamilies; reason?: string };

/** The families the UI reads. Starts as the system fonts; `loadFonts` swaps in the shipped ones on success. */
export const fonts: FontFamilies = { ...SYSTEM_FONTS };

/** The real loader: expo-font with the bundled files. Required lazily so a missing module is a failed load, not a crash. */
export const expoFontLoader: FontLoader = () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Font = require('expo-font') as { loadAsync: (map: Record<string, unknown>) => Promise<void> };
  return Font.loadAsync({
    [FONT_NAMES.displaySemi]: dollhouseUI() ? require('../../assets/fonts/Fredoka-SemiBold.ttf') : require('../../assets/fonts/ChakraPetch-SemiBold.ttf'),
    [FONT_NAMES.displayBold]: dollhouseUI() ? require('../../assets/fonts/Fredoka-Bold.ttf') : require('../../assets/fonts/ChakraPetch-Bold.ttf'),
    [FONT_NAMES.mono]: require('../../assets/fonts/IBMPlexMono-Regular.ttf'),
    [FONT_NAMES.monoMedium]: require('../../assets/fonts/IBMPlexMono-Medium.ttf'),
  });
};

/** Load the fonts with `load`; on rejection, a throw or a timeout resolve to the system fallback instead. */
export async function loadFonts(load: FontLoader = expoFontLoader, timeoutMs = FONT_TIMEOUT_MS): Promise<FontResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((res) => { timer = setTimeout(() => res('timeout'), timeoutMs); });
  try {
    const r = await Promise.race([Promise.resolve().then(load).then(() => 'ok' as const), timeout]);
    if (r === 'timeout') return fallback('timeout');
    Object.assign(fonts, LOADED_FONTS);
    return { loaded: true, families: { ...LOADED_FONTS } };
  } catch (e) {
    return fallback(e instanceof Error ? e.message : String(e));
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function fallback(reason: string): FontResult {
  Object.assign(fonts, SYSTEM_FONTS);
  return { loaded: false, families: { ...SYSTEM_FONTS }, reason };
}
