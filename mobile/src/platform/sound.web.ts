// Browser: the synth runs on the real Web Audio API with its default platform hooks.
import { setAudioPlatform } from '../../../src/survival/audio';
import { storage } from './storage';
import { onAway } from './away';

/** The game's recordings (scripts/sound): on the web a bundled file is its address. */
type File = string | { uri: string };
const RECORDINGS = { foley: require('../../assets/sound/foley.mp3') as File, day: require('../../assets/sound/day.mp3') as File, night: require('../../assets/sound/night.mp3') as File };

export function setupSound() {
  setAudioPlatform({
    makeContext: () => { const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; return AC ? new AC() : null; },
    load: (k) => storage.get(k),
    save: (k, v) => storage.set(k, v),
    vibrate: (ms) => { try { navigator.vibrate?.(ms); } catch { /* no haptics */ } },
    onHidden: onAway,
    recording: async (c, name) => { const f = RECORDINGS[name], r = await fetch(typeof f === 'string' ? f : f.uri); if (!r.ok) throw new Error(`${name}: ${r.status}`); return c.decodeAudioData(await r.arrayBuffer()); },
  });
}
