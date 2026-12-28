// iOS/Android sound: the game's own synth (src/survival/audio.ts) runs unchanged on react-native-audio-api,
// which implements the Web Audio API natively. Haptics replace navigator.vibrate.
import { Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';
import { AudioContext, AudioManager } from 'react-native-audio-api';
import { setAudioPlatform, softTop } from '../../../src/survival/audio';
import { storage } from './storage';
import { onAway } from './away';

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

/** The game's recordings (scripts/sound): the audio library reads bundled files by their asset id, on both systems. */
const RECORDINGS = { foley: require('../../assets/sound/foley.mp3') as number, day: require('../../assets/sound/day.mp3') as number, night: require('../../assets/sound/night.mp3') as number };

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
    onHidden: onAway,
    // No compressor in react-native-audio-api: louder by as much as the browser's would make it, and the big hits rounded off sooner.
    makeMaster: (c) => softTop(c, 1.25, 0.5),
    recording: (c, name) => (c as unknown as AudioContext).decodeAudioData(RECORDINGS[name]) as unknown as Promise<AudioBuffer>,
  });
}
