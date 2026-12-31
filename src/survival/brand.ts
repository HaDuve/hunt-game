// The brand's colours (docs/brand/README.md), and what each one means in the interface. Everything that is not the city itself takes
// its colours from here: menus, HUD, dialogs, icons, and the rings, tags and bubbles over the street. The city and the people in it
// keep their own (dollhouse/look.ts, neon.ts). Pure data: the loading screen reads it before the settings are there.
import { blend } from './neon';

export const BRAND = {
  /** Behind the game itself: the app's root and the page. Same as in app.json and public/index.html. */
  night: '#0b0e15',
  /** The ground of the poster, the hunters' light on a face, and the one main button. Also in app.json and index.html. */
  red: '#ee3a30',
  /** The city, the rain and the searchlights on that red. */
  deep: '#c92a25',
  /** The hunters, coats, every shadow, every panel. */
  ink: '#15101c',
  /** Letters, skin, lit windows, the hunters' eyes. */
  bone: '#f8ead2',
  /** Moth: her hair and the lining of her coat. In the game: you, and whatever is on your side. */
  teal: '#17a99f',
  /** Her boots where her coat is red. */
  boots: '#a8221f',
  /** A lamp in a window. Not on the poster: the game needs a third state between safe and hunted, and a prize. */
  lamp: '#f6b23c',
} as const;

/** What a colour says, under the names the neon palette has for the same jobs. */
export const SIGN = {
  rim: '#fff3dc',
  /** Watched, running out, a prize. */
  amber: BRAND.lamp, amberDeep: '#d08c1c',
  /** Epic, the fixer, a hack at work: the ink's own violet with the light on. Not a second red: red is the hunters'. */
  magenta: '#b99ce4', magentaDeep: '#6a4f9c',
  /** Shards, screens, technology: teal with the light on. */
  cyan: '#86dcd3', cyanDeep: '#3f9f98',
  /** You, safe, done. */
  mint: '#1fb8ad',
  /** Hunters. The one danger red, and the brand's. */
  danger: BRAND.red, dangerDeep: BRAND.deep,
} as const;

/** The interface's materials, with the same roles as the city's palette (`PAL`), so drawings can take either. */
export const UI = {
  // Ink and what is lifted out of it.
  ink: BRAND.ink, plum: '#221b27', plumMid: '#382e3a', plumLight: '#77687a',
  steel: '#a1949c', steelLight: '#d6cac4',
  cream: BRAND.bone, creamShade: '#d9c5a5', wood: '#b98352', woodLight: '#e0b27c', woodDark: '#5f3426',
  clay: '#d9523c', clayDark: BRAND.boots, teal: BRAND.teal, tealLight: '#4cc4b9', tealDark: '#0f5f5d',
  leaf: '#2f9279', leafLight: '#7cc7a0', leafDark: '#1d5b4e',
  rubber: '#1b1521', glass: '#a5cfcb', glassDark: '#2c2630',
  ping: '#fff8ea', bulb: '#ffe3ab', room: '#f6b23c',
  magenta: SIGN.magenta, cyan: SIGN.cyan, amber: SIGN.amber, mint: SIGN.mint, danger: SIGN.danger,
  asphalt: '#2f2833', asphaltDark: '#28222c', paver: '#8b7d84', paverWarm: '#b3a090', joint: '#5d5159', kerb: '#bdb0b3', paint: '#ecdfd0',
} as const;
/** The two accents icons need beside the palette: a dusk violet and a rain blue, both dulled until they sit on ink. */
export const DUSK = '#8a6f96', RAIN = blend(SIGN.cyan, '#2f8fb0', 0.5);