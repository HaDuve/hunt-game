// A first start opens in the device's language (decision 374); a language the player picked stays.
import { afterEach, describe, expect, it, vi } from 'vitest';
const phone = vi.hoisted(() => ({ OS: 'ios', langs: undefined as unknown }));
vi.mock('react-native', () => ({
  Platform: { get OS() { return phone.OS; } },
  Settings: { get: (k: string) => (k === 'AppleLanguages' ? phone.langs : undefined) },
}));
import { deviceLang, setSystemLanguages } from '../../src/survival/i18n';
import { parseSettings } from '../src/game/profile';
import { systemLanguages } from '../src/platform/languages';

const browser = (languages?: string[], language = languages?.[0]) => vi.stubGlobal('navigator', { languages, language });
const intl = (locale: string) => vi.spyOn(Intl, 'DateTimeFormat').mockImplementation((() => ({ resolvedOptions: () => ({ locale }) })) as never);
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); setSystemLanguages([]); phone.OS = 'ios'; });

describe('the language of a first start', () => {
  it('on an iPhone follows the phone, not the languages of the app bundle', () => {
    browser(); intl('en-DE'); // what iOS answers on a German iPhone
    phone.langs = ['de-DE', 'en-DE'];
    setSystemLanguages(systemLanguages());
    expect(parseSettings(null).lang).toBe('de');
    phone.langs = ['en-GB', 'de-DE'];
    setSystemLanguages(systemLanguages());
    expect(parseSettings(null).lang).toBe('en');
  });
  it('on Android follows Intl; an iPhone that says nothing does too', () => {
    browser(); intl('de-AT');
    phone.OS = 'android'; phone.langs = ['en-US'];
    expect(systemLanguages()).toEqual([]);
    expect(deviceLang()).toBe('de');
    phone.OS = 'ios'; phone.langs = undefined;
    expect(systemLanguages()).toEqual([]);
  });
  it('in a browser takes the first language on the list that the game speaks', () => {
    browser(['de-CH', 'en']); expect(deviceLang()).toBe('de');
    browser(['en-US', 'de']); expect(deviceLang()).toBe('en');
    browser(['fr-FR', 'de', 'en']); expect(deviceLang()).toBe('de');
    browser(['fr-FR', 'it']); expect(deviceLang()).toBe('en');
  });
  it('never overrides the language the player has', () => {
    browser(['de-DE']);
    expect(parseSettings(JSON.stringify({ lang: 'en' })).lang).toBe('en');
  });
});
