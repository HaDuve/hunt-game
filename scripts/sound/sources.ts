// Every recording the game plays, where it comes from and what is cut out of it. All of them are CC0 (public domain): checked
// on each sound's own page. To add a sound: one line here, then `npm run sound`. The credits and the index are written from it.
export type Source = { id: number; by: string; title: string; file: string };
/** Freesound previews (320 kbit/s-class MP3): `file` is the path under cdn.freesound.org/previews. */
export const SOURCES = {
  boots: { id: 521590, by: 'Fission9', title: 'Hiking Boot Footsteps on Stone', file: '521/521590_9395330-hq.mp3' },
  grass: { id: 521587, by: 'Fission9', title: 'Hiking Boot Footsteps on Grass', file: '521/521587_9395330-hq.mp3' },
  shoes: { id: 459964, by: 'florianreichelt', title: 'Footsteps on concrete', file: '459/459964_6253486-hq.mp3' },
  tile: { id: 834027, by: 'IENBA', title: 'Footsteps On Tile', file: '834/834027_9616576-hq.mp3' },
  keys: { id: 138043, by: 'daboy291', title: 'Keys_Jingling_from_beltloop.wav', file: '138/138043_1839281-hq.mp3' },
  lid: { id: 637510, by: 'kyles', title: 'dumpster garbage bin lid heavy open thud2.flac', file: '637/637510_612689-hq.mp3' },
  radio: { id: 524205, by: 'JovianSounds', title: 'Radio Sign Off / Squelch', file: '524/524205_9561949-hq.mp3' },
  breath: { id: 554907, by: 'Nox_Sound', title: 'Male_Breath_Fast_Loop_Stereo.wav', file: '554/554907_9250976-hq.mp3' },
  cloth: { id: 493505, by: 'Joao_Janz', title: 'Clothes Rustling Movement 13_22', file: '493/493505_9961300-hq.mp3' },
  noon: { id: 261473, by: 'ivolipa', title: 'street_ambience_day_2.wav', file: '261/261473_3474310-hq.mp3' },
  late: { id: 237329, by: 'Soundkrampf', title: 'Night city atmosphere', file: '237/237329_3435865-hq.mp3' },
} satisfies Record<string, Source>;

/** The short sounds, all on one sheet. `at`: where each take starts in its source and how long it is (seconds). `peak`: how loud
 *  its loudest take is made (dBFS); the others keep some of their own difference, so no two steps are the same. `low`: rumble
 *  below this many Hz is cut. */
export const CUTS: Record<string, { from: keyof typeof SOURCES; at: [number, number][]; peak: number; low: number }> = {
  boots: { from: 'boots', at: [[0.085, 0.34], [0.685, 0.34], [1.245, 0.34], [1.795, 0.34], [2.385, 0.34], [3.005, 0.34]], peak: -3, low: 45 },
  grass: { from: 'grass', at: [[0.085, 0.42], [0.795, 0.42], [1.475, 0.42], [2.265, 0.42], [3.045, 0.42], [3.785, 0.42]], peak: -5, low: 60 },
  shoes: { from: 'shoes', at: [[0.325, 0.24], [1.205, 0.24], [2.565, 0.24], [3.295, 0.26], [5.095, 0.28], [5.645, 0.24], [7.865, 0.24], [8.335, 0.24], [11.765, 0.26], [15.565, 0.24]], peak: -5, low: 60 },
  tile: { from: 'tile', at: [[0.005, 0.3], [0.895, 0.32], [1.815, 0.32], [2.735, 0.32], [3.655, 0.3], [4.575, 0.3], [5.495, 0.32]], peak: -5, low: 60 },
  keys: { from: 'keys', at: [[1.18, 0.5], [3.0, 0.42], [5.1, 0.36], [7.03, 0.42], [9.16, 0.36], [11.23, 0.36]], peak: -8, low: 900 },
  lidUp: { from: 'lid', at: [[0.07, 0.75]], peak: -4, low: 40 },
  lidDown: { from: 'lid', at: [[1.96, 1.0]], peak: -3, low: 40 },
  radio: { from: 'radio', at: [[0, 0.24]], peak: -5, low: 200 },
  breathIn: { from: 'breath', at: [[0.05, 0.42], [1.06, 0.42], [2.05, 0.44], [3.06, 0.44]], peak: -9, low: 120 },
  breathOut: { from: 'breath', at: [[0.52, 0.5], [1.52, 0.5], [2.53, 0.5], [3.57, 0.5]], peak: -6, low: 120 },
  cloth: { from: 'cloth', at: [[0.07, 0.55]], peak: -8, low: 100 },
};
/** The long ones, each a loop `loop` seconds round: a file holds one round and a bit more on either side, so it may be looped
 *  from anywhere in it and a decoder's padding does no harm. */
export const BEDS: Record<string, { from: keyof typeof SOURCES; loop: number; low: number }> = {
  day: { from: 'noon', loop: 24, low: 70 },
  night: { from: 'late', loop: 24, low: 40 },
};
export const BED_MARGIN = 1;
/** Where the click stands that opens the sheet (seconds): decoders shift an MP3 by a few hundredths, the click says by how much. */
export const SYNC_AT = 0.2;
