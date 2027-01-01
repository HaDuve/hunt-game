// The game's sound files (scripts/sound). What a file is differs: its address on the web, an asset id on iOS and Android.
import type { Sheet } from '../../../src/survival/audio';

export const RECORDINGS: Record<Sheet, unknown> = {
  foley: require('../../assets/sound/foley.mp3'),
  cues: require('../../assets/sound/cues.mp3'),
  voices: require('../../assets/sound/voices.mp3'),
  'music-menu': require('../../assets/sound/music/menu.mp3'),
  'music-day': require('../../assets/sound/music/day.mp3'),
  'music-dayTwo': require('../../assets/sound/music/dayTwo.mp3'),
  'music-dusk': require('../../assets/sound/music/dusk.mp3'),
  'music-night': require('../../assets/sound/music/night.mp3'),
  'music-nightTwo': require('../../assets/sound/music/nightTwo.mp3'),
  'music-tension': require('../../assets/sound/music/tension.mp3'),
  'music-tensionHigh': require('../../assets/sound/music/tensionHigh.mp3'),
  'music-chase': require('../../assets/sound/music/chase.mp3'),
  'music-chase1': require('../../assets/sound/music/chase1.mp3'),
  'music-chase2': require('../../assets/sound/music/chase2.mp3'),
  'music-chase3': require('../../assets/sound/music/chase3.mp3'),
  'music-hidden': require('../../assets/sound/music/hidden.mp3'),
  'music-sleep': require('../../assets/sound/music/sleep.mp3'),
  'music-hungry': require('../../assets/sound/music/hungry.mp3'),
  'music-thirsty': require('../../assets/sound/music/thirsty.mp3'),
  'music-tired': require('../../assets/sound/music/tired.mp3'),
  'music-win': require('../../assets/sound/music/win.mp3'),
};
