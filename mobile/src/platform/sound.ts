// iOS/Android sound: the game's own synth (src/survival/audio.ts) runs unchanged on react-native-audio-api,
// which implements the Web Audio API natively. Haptics replace navigator.vibrate.
import { AppState, Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';
import { AudioContext, AudioManager } from 'react-native-audio-api';
import { setAudioPlatform } from '../../../src/survival/audio';
import { storage } from './storage';

/** iOS has no vibration durations: each "on" step of a pattern becomes an impact, stronger for longer pulses. */
function haptic(ms: number | number[]) {
  const pat = typeof ms === 'number' ? [ms] : ms;
  if (Platform.OS === 'android') { Vibration.vibrate([0, ...pat]); return; }
  let t = 0;
  pat.forEach((d, i) => {
    if (i % 2 === 0) {
      const style = d <= 25 ? Haptics.ImpactFeedbackStyle.Light : d <= 60 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Heavy;
      setTimeout(() => { void Haptics.impactAsync(style).catch(() => {}); }, t);
    }
    t += d;
  });
}

/** A soft limiter in place of the browser's DynamicsCompressor (not in react-native-audio-api): tanh saturation. */
function limiter(c: globalThis.AudioContext): AudioNode {
  const ws = c.createWaveShaper();
  const n = 2048, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.tanh(x * 1.4) / Math.tanh(1.4); }
  ws.curve = curve;
  ws.oversample = '2x';
  ws.connect(c.destination);
  return ws;
}

export function setupSound() {
  try {
    // Plays with the mute switch respected like a game, and mixes with the user's own music.
    AudioManager.setSystemOptions({ ios: { category: 'ambient', options: ['mixWithOthers'], allowHaptics: true } } as never);
  } catch { /* older native module */ }
  setAudioPlatform({
    makeContext: () => { try { return new AudioContext() as unknown as globalThis.AudioContext; } catch { return null; } },
    load: (k) => storage.get(k),
    save: (k, v) => storage.set(k, v),
    vibrate: haptic,
    onHidden: (cb) => { AppState.addEventListener('change', (st) => cb(st !== 'active')); },
    makeMaster: limiter,
  });
}
