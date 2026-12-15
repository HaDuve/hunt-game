// Browser: the synth runs on the real Web Audio API with its default platform hooks.
import { setAudioPlatform } from '../../../src/survival/audio';
import { storage } from './storage';

export function setupSound() {
  setAudioPlatform({
    makeContext: () => { const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; return AC ? new AC() : null; },
    load: (k) => storage.get(k),
    save: (k, v) => storage.set(k, v),
    vibrate: (ms) => { try { navigator.vibrate?.(ms); } catch { /* no haptics */ } },
    onHidden: (cb) => document.addEventListener('visibilitychange', () => cb(document.hidden)),
  });
}
