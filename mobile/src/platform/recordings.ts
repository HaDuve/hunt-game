// The game's sound files (scripts/sound). What a file is differs: its address on the web, an asset id on iOS and Android.
import type { Sheet } from '../../../src/survival/audio';

export const RECORDINGS: Record<Sheet, unknown> = {
  foley: require('../../assets/sound/foley.mp3'),
  cues: require('../../assets/sound/cues.mp3'),
  voices: require('../../assets/sound/voices.mp3'),
  'music-menu': require('../../assets/sound/music/menu.mp3'),
  'music-day': require('../../assets/sound/music/day.mp3'),
  'music-dayOpen': require('../../assets/sound/music/dayOpen.mp3'),
  'music-dusk': require('../../assets/sound/music/dusk.mp3'),
  'music-night': require('../../assets/sound/music/night.mp3'),
  'music-nightOpen': require('../../assets/sound/music/nightOpen.mp3'),
  'music-tension': require('../../assets/sound/music/tension.mp3'),
  'music-tensionHigh': require('../../assets/sound/music/tensionHigh.mp3'),
  'music-chase': require('../../assets/sound/music/chase.mp3'),
  'music-chaseTwo': require('../../assets/sound/music/chaseTwo.mp3'),
  'music-chaseHigh': require('../../assets/sound/music/chaseHigh.mp3'),
  'music-hidden': require('../../assets/sound/music/hidden.mp3'),
  'music-hiddenTwo': require('../../assets/sound/music/hiddenTwo.mp3'),
  'music-sleep': require('../../assets/sound/music/sleep.mp3'),
  'music-win': require('../../assets/sound/music/win.mp3'),
};
