// The game's icon set (UI pass): one 24-unit grid, one 1.8 stroke, square caps and mitred joins, so
// every icon reads as the same hand. Game data still names things with emoji (sim, city, meta stay
// untouched); `Icon` turns a known emoji into its drawn glyph and falls back to the emoji for anything
// not drawn yet. `IconG` draws the same glyph inside an existing <Svg> (the city maps).
import { memo } from 'react';
import { Text, TextStyle, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { T } from './theme';

/** d: stroked outline; f: filled detail. */
type Glyph = { d?: string; f?: string };
const circ = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;
const sq = (x: number, y: number, s: number) => `M${x} ${y}h${s}v${s}h${-s}z`;

const STAR = 'M12 2.8l2.7 6l6.5.6l-4.9 4.3l1.5 6.4L12 16.8l-5.8 3.3l1.5-6.4L2.8 9.4l6.5-.6z';
const EYE = 'M2 12s3.5-6 10-6s10 6 10 6s-3.5 6-10 6S2 12 2 12z';
const PHONE = 'M5 3h4l1.5 5l-2.5 1.5a11 11 0 0 0 6.5 6.5L16 13.5l5 1.5v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z';
const ZZZ = 'M4 7h6l-6 7h6M13 11h5l-5 6h5M17 3h3l-3 3.5h3';
const TREE = 'M12 21v-6M12 3l6 8h-3l4 5H5l4-5H6z';
const HOUSE = 'M3 11L12 3.5l9 7.5M5.5 9v12h13V9M10 21v-6h4v6';
const WALK = { d: 'M12 8.5l-1.5 6l3 3V21M10.5 14.5L8 21M12 8.5l3 3h3M12 8.5l-3 2.5l-1 3', f: circ(12.6, 5, 1.9) };

export const GLYPHS: Record<string, Glyph> = {
  // time of day
  sun: { d: `${circ(12, 12, 4)}M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1` },
  moon: { d: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z' },
  dusk: { d: 'M3 17h18M7 17a5 5 0 0 1 10 0M12 6v3M5.6 9.6l1.8 1.8M18.4 9.6l-1.8 1.8M6 21h12' },
  dawn: { d: 'M3 17h18M7 17a5 5 0 0 1 10 0M12 4v5M9.5 6.5L12 4l2.5 2.5M6 21h12' },
  // places and travel
  door: { d: 'M6 21V3h12v18M3 21h18', f: sq(13.8, 11, 1.8) },
  walk: WALK,
  car: { d: 'M3 17v-5l2.2-5h13.6L21 12v5zM3 12h18M6.5 20v-3M17.5 20v-3', f: 'M5.5 13.8h2.5v1.6H5.5zM16 13.8h2.5v1.6H16z' },
  metro: { d: 'M6 3h12v13H6zM6 10h12M8 21l2-5M16 21l-2-5', f: 'M8 12.3h2v1.6H8zM14 12.3h2v1.6h-2z' },
  van: { d: `M2 6h12v11H2zM14 9h4.5L22 12.5V17h-8${circ(6, 18, 2)}${circ(18, 18, 2)}` },
  oldtown: { d: 'M3 21V11l5-4.5l5 4.5v10M13 21v-7l4-3.5l4 3.5v7M2 21h20M7 21v-4h2v4' },
  downtown: { d: 'M4 21V8h6v13M10 21V3h6v18M16 21v-9h4v9M2 21h20M6.5 11.5h1.5M6.5 15h1.5M12.5 7h1.5M12.5 10.5h1.5M12.5 14h1.5' },
  harbor: { d: `M12 6.5V21M8 10h8M4.5 13.5a7.5 7.5 0 0 0 15 0M4.5 13.5H7M17 13.5h2.5${circ(12, 4.5, 2)}` },
  tree: { d: TREE },
  market: { d: 'M12 2v2.5M8.5 4.5h7M7 7.5C7 5.5 17 5.5 17 7.5v7c0 2-10 2-10 0zM7 11h10M8.5 19.5h7M12 17.5V22' },
  campus: { d: 'M2 9l10-5l10 5l-10 5zM6 11v5c0 2 12 2 12 0v-5M22 9v6' },
  station: { d: 'M4 3h16v12H4zM4 9h16M7 15l-2 6M17 15l2 6M6 18.5h12', f: 'M6.5 11h2v1.6h-2zM15.5 11h2v1.6h-2z' },
  road: { d: 'M8 3L4 21M16 3l4 18M12 4v3M12 10v4M12 17v3' },
  // Decision 130's districts.
  yards: { d: `M3 15V8h9v7M12 15V5h7l2 4v6M2 15h20M5 8V5M15 5v4h6M2 21h20M4 18.5h16${circ(6.5, 17, 1.6)}${circ(17.5, 17, 1.6)}` },
  suburbs: { d: `M2 12l6-5l6 5M4 10.5V20h8v-9.5M7 20v-4h2v4M14 20h8M15 20v-5M18 20v-5M21 20v-5M14 16.5h8${circ(18, 8, 2.5)}M18 10.5V14` },
  strip: { d: 'M4 21V7l3-4h10l3 4v14M4 7h16M8 11h8v5H8zM2 21h20M8 3.5V2M16 3.5V2', f: sq(10.8, 12.6, 2.4) },
  civic: { d: 'M3 9l9-5l9 5zM4.5 9v9M8.5 9v9M15.5 9v9M19.5 9v9M3 18h18M2 21h20M12 9v9' },
  underpass: { d: 'M2 7h20M2 10h20M5 10v11M19 10v11M5 15a7 6 0 0 1 14 0M9 21l3-4l3 4' },
  fence: { d: 'M3 8h18v6H3zM6 8l-3 6M12 8l-3 6M18 8l-3 6M5 14v6M19 14v6' },
  shop: { d: 'M3 9l1.5-5h15L21 9zM3 9a3 3 0 0 0 6 0a3 3 0 0 0 6 0a3 3 0 0 0 6 0M5 12v9h14v-9M10 21v-5h4v5' },
  library: { d: 'M4 4h4v17H4zM8 6h4v15H8zM13 5l3.8-1l4 16.5l-3.8 1zM4 8h4M8 10h4' },
  house: { d: HOUSE },
  pin: { d: 'M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z', f: sq(10.5, 7.5, 3) },
  // status
  star: { f: STAR },
  shard: { d: 'M12 2.5l7.5 4.5v10L12 21.5L4.5 17V7zM12 11.5v10M4.5 7L12 11.5L19.5 7' },
  ping: { d: 'M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7', f: sq(10.5, 10.5, 3) },
  steps: { f: 'M7 4c1.7 0 2.5 1.8 2.5 4S8.6 12 7 12S4.5 10.2 4.5 8S5.3 4 7 4zM5 13.5h4V16a2 2 0 0 1-4 0zM17 8c1.7 0 2.5 1.8 2.5 4s-.9 4-2.5 4s-2.5-1.8-2.5-4s.8-4 2.5-4zM15 17.5h4V20a2 2 0 0 1-4 0z' },
  alert: { d: 'M6 20v-7a6 6 0 0 1 12 0v7M3.5 20h17M12 3v2M4 6l1.5 1.5M20 6l-1.5 1.5M12 11v5' },
  skull: { d: 'M12 3a8 8 0 0 0-8 8c0 3 1.5 5 3.5 6v3.5h9V17c2-1 3.5-3 3.5-6a8 8 0 0 0-8-8zM10.5 20.5v-2.5M13.5 20.5v-2.5', f: 'M7.5 10.5h3.5v3.2H7.5zM13 10.5h3.5v3.2H13z' },
  shield: { d: 'M12 3l8 3v6c0 4.5-3.5 7.8-8 9c-4.5-1.2-8-4.5-8-9V6z' },
  eye: { d: EYE, f: circ(12, 12, 3) },
  hide: { d: `${EYE}${circ(12, 12, 3)}M4 20L20 4` },
  lock: { d: 'M5 11h14v10H5zM8 11V7.5a4 4 0 0 1 8 0V11M12 15v2.5' },
  battery: { d: 'M3 7h16v10H3zM19 10h2v4h-2', f: 'M5 9h5v6H5z' },
  hourglass: { d: 'M6 3h12M6 21h12M7 3c0 5 10 6 10 9s-10 4-10 9M17 3c0 5-10 6-10 9s10 4 10 9' },
  calendar: { d: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4', f: sq(14.5, 14, 3) },
  folder: { d: 'M3 5h6l2 2.5h10V20H3zM3 10.5h18' },
  bang: { f: 'M10.5 3h3l-.5 12h-2zM10.5 18h3v3h-3z' },
  // needs
  water: { d: 'M12 3L6.5 11.5A6 6 0 1 0 17.5 11.5zM9.5 14.5a2.6 2.6 0 0 0 2 2.5' },
  food: { d: 'M4 10a8 5 0 0 1 16 0zM3.5 13.5h17M4 17h16v1.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z' },
  zzz: { d: ZZZ },
  // looks
  worker: { d: 'M3 8h18v12H3zM8.5 8V5h7v3M3 13h18' },
  cleaner: { d: 'M16 3l-4.5 9M7 12h8.5l2 9H4.5zM8.5 16l-.5 5M12 16v5M15.5 16l.5 5' },
  tourist: { d: `M3 8h4l2-3h6l2 3h4v12H3z${circ(12, 13.5, 3.5)}` },
  local: { d: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2' },
  hacker: { d: 'M2 9h20M3.5 9l1 6h5.5l1.5-4h1l1.5 4H19.5l1-6' },
  // dock and chrome
  log: { d: 'M5 3h11l3 3v15H5zM8 9h8M8 13h8M8 17h5' },
  map: { d: 'M3 6l6-2.5l6 2.5l6-2.5v15l-6 2.5l-6-2.5l-6 2.5zM9 3.5v15M15 6v15' },
  joker: { d: 'M8 3h11v15H8zM5 6v15h11', f: 'M13.5 6.8l2 3.7l-2 3.7l-2-3.7z' },
  close: { d: 'M6 6l12 12M18 6L6 18' },
  pause: { f: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' },
  play: { f: 'M7 4.5l12 7.5l-12 7.5z' },
  fast: { f: 'M3 5l9 7l-9 7zM12 5l9 7l-9 7z' },
  skip: { d: 'M20 5v14', f: 'M4 5l8 7l-8 7zM11 5l8 7l-8 7z' },
  chevL: { d: 'M15 5l-7 7l7 7' },
  chevR: { d: 'M9 5l7 7l-7 7' },
  chevD: { d: 'M5 9l7 7l7-7' },
  check: { d: 'M4.5 12.5l5 5L20 7' },
  plus: { d: 'M12 4v16M4 12h16' },
  gear: { d: `${circ(12, 12, 3)}M10.5 2.5h3l.6 2.6l2.3 1l2.3-1.4l2.1 2.1l-1.4 2.3l1 2.3l2.6.6v3l-2.6.6l-1 2.3l1.4 2.3l-2.1 2.1l-2.3-1.4l-2.3 1l-.6 2.6h-3l-.6-2.6l-2.3-1l-2.3 1.4l-2.1-2.1l1.4-2.3l-1-2.3l-2.6-.6v-3l2.6-.6l1-2.3l-1.4-2.3l2.1-2.1l2.3 1.4l2.3-1z` },
  sound: { d: 'M3 9h4l5-4.5v15L7 15H3zM15.5 9a4 4 0 0 1 0 6M18.5 6a8 8 0 0 1 0 12' },
  mute: { d: 'M3 9h4l5-4.5v15L7 15H3zM16 9l5 6M21 9l-5 6' },
  music: { d: `M9 18V5l11-2v13M9 9l11-2${circ(6, 18, 3)}${circ(17, 16, 3)}` },
  bulb: { d: 'M9 17h6M10 20.5h4M12 2.5a6.5 6.5 0 0 0-4 11.6V17h8v-2.9a6.5 6.5 0 0 0-4-11.6z' },
  pad: { d: 'M7 7h10a5 5 0 0 1 4.8 6.4l-1 3.6a2.5 2.5 0 0 1-4.3.9L14 15h-4l-2.5 2.9a2.5 2.5 0 0 1-4.3-.9l-1-3.6A5 5 0 0 1 7 7zM7.5 10v4M5.5 12h4', f: 'M15.3 10.2h1.7v1.7h-1.7zM17.6 12.4h1.7v1.7h-1.7z' },
  tap: { d: 'M9 12V4.5a1.5 1.5 0 0 1 3 0V11l5.5 1a2.5 2.5 0 0 1 2 2.7L19 21H10l-4.5-5.8a1.6 1.6 0 0 1 2.4-2z' },
  stick: { d: `M5 16h14v5H5zM12 16V9${circ(12, 6, 3)}` },
  hand: { d: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 4.5a1.5 1.5 0 0 1 3 0V11M14 6a1.5 1.5 0 0 1 3 0v6M8 11.5L6.5 9.8a1.6 1.6 0 0 0-2.5 2L8 18c1.3 2 2.8 3 5 3h1a4 4 0 0 0 4-4v-5' },
  bye: { d: 'M14 4h6v16h-6M3 12h12M7 8l-4 4l4 4' },
  // verbs
  chat: { d: 'M3 4h18v12H10l-5 4v-4H3z', f: 'M7.3 9h2v2h-2zM11 9h2v2h-2zM14.7 9h2v2h-2z' },
  couch: { d: 'M5 11V7h14v4M3 11h4v4h10v-4h4v7H3zM5 18v2.5M19 18v2.5' },
  mirror: { d: 'M12 3a6 7.5 0 1 0 0 15a6 7.5 0 0 0 0-15zM12 18v3M8 21h8M10 7.5l-2 2.5M13 7.5l-4.5 5.5' },
  fountain: { d: 'M12 4v8M12 4c-3 0-5 2-5.5 5M12 4c3 0 5 2 5.5 5M3 15h18M5 15v3h14v-3M8 21h8M12 18v3' },
  bin: { d: 'M4 7h16M6 7l1.2 14h9.6L18 7M9.5 7V3.5h5V7M10 11v6M14 11v6' },
  compass: { d: circ(12, 12, 9), f: 'M15.5 8.5l-2 5l-5 2l2-5z' },
  hop: { d: 'M2 21v-8M8 21v-8M2 15.5h6M14 21l2.5-6l3.5 1.5M16.5 15l.8-4.5l-3.8-1.5l-2.5 2.5M17.3 10.5l3.2-2', f: sq(17.5, 3.5, 3) },
  phone: { d: PHONE },
  board: { d: 'M9 3h6l-1 6l3 3v2H7v-2l3-3zM12 14v7' },
  shirt: { d: 'M8 3L3 6.5l2.5 4L7 9.5V21h10V9.5l1.5 1l2.5-4L16 3a4 4 0 0 1-8 0z' },
  box: { d: 'M4 8h16v12H4zM3 5h18v3H3zM9.5 12h5' },
  tapwater: { d: 'M4 9h9a3 3 0 0 1 3 3v2M4 6v6M3 21h18M8 9V5h3v4', f: 'M16 16.5l1.2 2a1.2 1.2 0 0 1-2.4 0z' },
  cart: { d: `M2 4h3l2.5 11h11l2-8H6${circ(9, 19.5, 1.4)}${circ(17, 19.5, 1.4)}` },
  restroom: { d: 'M7 9.5V21M5 10h4v6H5zM17 9.5l-3 7h6zM16 16.5V21M18 16.5V21', f: `${circ(7, 6, 1.8)}${circ(17, 6, 1.8)}` },
  washer: { d: `M4 3h16v18H4zM4 7h16${circ(12, 13.5, 4.5)}`, f: 'M6.5 4.4h2v1.4h-2z' },
  news: { d: 'M3 5h15v15H5a2 2 0 0 1-2-2zM18 9h3v9a2 2 0 0 1-2 2M6 9h9M6 13h9M6 16h6' },
  // saves and the ending (decision 151)
  slots: { d: 'M4 3.5h16v4.5H4zM4 10h16v4.5H4zM4 16.5h16V21H4z', f: 'M6.5 5h2v1.5h-2zM6.5 11.5h2V13h-2zM6.5 18h2v1.5h-2z' },
  trash: { d: 'M3.5 6h17M9 6V3.5h6V6M6 6l1 15h10l1-15M10 10v7M14 10v7' },
  crown: { d: 'M3 17.5L2 7l5.5 4L12 4l4.5 7L22 7l-1 10.5zM3 21h18' },
  soup: { d: 'M3 11h18a9 7 0 0 1-18 0zM8 20.5h8M9 3.5c-1 1.5 1 2.5 0 4M13 3.5c-1 1.5 1 2.5 0 4' },
  bed: { d: 'M3 6v15M3 16h18v5M3 12h18v4M7 12V9.5h5V12' },
  coffee: { d: 'M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 11h2.5a2.5 2.5 0 0 1 0 5H16M8 3.5c-.8 1.2.8 2 0 3.2M12 3.5c-.8 1.2.8 2 0 3.2' },
  bench: { d: 'M3 10h18M3 14h18M5 14v6M19 14v6M5 10V7M19 10V7' },
  torch: { d: 'M3 10h8l3-3v10l-3-3H3zM17 9l4-2M17 12h4.5M17 15l4 2' },
  smile: { d: `${circ(12, 12, 9)}M8.5 14.5c2 1.8 5 1.8 7 0`, f: 'M8.5 9h2v2h-2zM13.5 9h2v2h-2z' },
  gift: { d: 'M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9c-2-4-6-4-6-1.5S10 9 12 9zM12 9c2-4 6-4 6-1.5S14 9 12 9z' },
  // jokers
  mask: { d: 'M4 5h16v6a8 8 0 0 1-16 0zM7.5 10l2.5 1M16.5 10l-2.5 1M9 15.5c1.8 1.2 4.2 1.2 6 0' },
  blackout: { d: circ(12, 12, 9), f: 'M12 3a9 9 0 0 1 0 18z' },
  smoke: { d: 'M3 9h11a3 3 0 1 0-3-3M3 13h16a3 3 0 1 1-3 3M3 17h7' },
  signal: { f: 'M2.5 17h3v4h-3zM8 13h3v8H8zM13.5 9h3v12h-3zM19 4.5h3V21h-3z' },
  // perks and traits
  lunch: { d: 'M3 9h18v11H3zM8 9V6h8v3M3 13h18' },
  burner: { d: 'M7 2.5h10v19H7zM7 6h10M7 17.5h10M11 19.5h2' },
  bag: { d: 'M6 8a6 6 0 0 1 12 0v13H6zM9.5 4.5V3h5v1.5M6 13h12M9.5 13v3h5v-3' },
  jeans: { d: 'M5 3h14l1 18h-5.5L12 10l-2.5 11H4zM5 7h14M12 3v4' },
  chip: { d: 'M7 7h10v10H7zM10 10h4v4h-4zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4' },
  shoe: { d: 'M3 16V8h4l2 3l5 1.5l5.5 1.5A2.5 2.5 0 0 1 21 16.5V18H3zM3 15h18M10 11.5l-1 2M13 12.5l-1 2' },
  ticket: { d: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14.5 7v2M14.5 11v2M14.5 15v2' },
  owl: { d: `M5 4l3 3h8l3-3v11a7 7 0 0 1-14 0z${circ(9.5, 12, 2)}${circ(14.5, 12, 2)}M12 15v1.5` },
  trail: { d: 'M3 18l4-4l3 2l4-5l3 2l4-5M17 3h4v4' },
  bolt: { f: 'M13 2L4 14h6.5L9 22l11-13h-6.5z' },
};

/** Emoji (and a few symbols) the game data uses → glyph names. Keys have no variation selector. */
const EMOJI: Record<string, string> = {
  '☀': 'sun', '🌙': 'moon', '🌆': 'dusk', '🌅': 'dawn', '🚪': 'door', '🚶': 'walk', '🏃': 'walk', '🚗': 'car', '🚕': 'car', '🚇': 'metro', '🚚': 'van',
  '🏘': 'oldtown', '🏙': 'downtown', '⚓': 'harbor', '🌳': 'tree', '🏮': 'market', '🎓': 'campus', '🚉': 'station', '🚂': 'yards', '🏡': 'suburbs', '🎰': 'strip', '🏛': 'civic', '🌉': 'underpass', '🛣': 'road', '🚧': 'fence', '🏪': 'shop',
  '📚': 'library', '📖': 'library', '🏠': 'house', '📍': 'pin', '★': 'star', '⭐': 'star', '💾': 'shard', '📡': 'ping', '👣': 'steps', '🚨': 'alert', '☠': 'skull',
  '🛡': 'shield', '👁': 'eye', '👀': 'eye', '🫣': 'hide', '🔒': 'lock', '🔋': 'battery', '⏳': 'hourglass', '⏱': 'hourglass', '🗓': 'calendar', '📁': 'folder', '❗': 'bang', '⚠': 'bang',
  '💧': 'water', '🍔': 'food', '😴': 'zzz', '💤': 'zzz', '💼': 'worker', '🧹': 'cleaner', '📷': 'tourist', '🛍': 'local', '🕶': 'hacker',
  '📜': 'log', '🗺': 'map', '🃏': 'joker', '✕': 'close', '❚❚': 'pause', '⏸': 'pause', '▶': 'play', '▶▶': 'fast', '⏭': 'skip', '◀': 'chevL', '▸': 'chevR', '▾': 'chevD',
  '✓': 'check', '➕': 'plus', '＋': 'plus', '⚙': 'gear', '🔊': 'sound', '🔇': 'mute', '🎵': 'music', '💡': 'bulb', '🎮': 'pad', '👆': 'tap', '🕹': 'stick', '✋': 'hand', '👋': 'bye',
  '💬': 'chat', '🛋': 'couch', '🪞': 'mirror', '⛲': 'fountain', '🗑': 'bin', '🧭': 'compass', '🤸': 'hop', '☎': 'phone', '📞': 'phone', '📌': 'board', '👕': 'shirt', '🧥': 'shirt',
  '🥐': 'box', '📦': 'box', '🚰': 'tapwater', '🛒': 'cart', '🚻': 'restroom', '🧺': 'washer', '📰': 'news', '🍲': 'soup', '🛏': 'bed', '☕': 'coffee', '🪑': 'bench', '🔦': 'torch',
  '🙂': 'smile', '🎁': 'gift', '🎭': 'mask', '🌑': 'blackout', '💨': 'smoke', '📶': 'signal', '🧴': 'lunch', '📱': 'burner', '🎒': 'bag', '👖': 'jeans', '🧠': 'chip',
  '👟': 'shoe', '🎫': 'ticket', '🦅': 'eye', '🦉': 'owl', '🐕': 'trail', '⚡': 'bolt', '🎯': 'pin',
};
const norm = (e: string) => e.replace(/\uFE0F/g, '').trim();
/** The glyph for an emoji or glyph name, if one is drawn. */
export const glyphOf = (e: string | undefined | null): Glyph | null => {
  if (!e) return null;
  const k = norm(e);
  return GLYPHS[k] ?? GLYPHS[EMOJI[k] ?? ''] ?? null;
};
const LEADS = Object.keys(EMOJI).sort((a, b) => b.length - a.length);
/** Splits "🚪 Backdoor" into its icon and the rest; no icon if the text doesn't start with a drawn one. */
export const splitLead = (s: string): { icon: string | null; text: string } => {
  const k = s.replace(/^\uFE0F/, '');
  for (const e of LEADS) {
    if (!k.startsWith(e)) continue;
    let rest = k.slice(e.length);
    if (rest.startsWith('\uFE0F')) rest = rest.slice(1);
    return { icon: e, text: rest.replace(/^\s+/, '') };
  }
  return { icon: null, text: s };
};

/** One icon. `e` is an emoji the game uses or a glyph name. */
export const Icon = memo(function Icon({ e, size = 18, color = T.ink, weight = 1.8, style }: { e: string; size?: number; color?: string; weight?: number; style?: TextStyle }) {
  const g = glyphOf(e);
  if (!g) return <Text style={[{ fontSize: size * 0.86, lineHeight: size, width: size, textAlign: 'center' }, style]}>{e}</Text>;
  return (
    <View style={[{ width: size, height: size }, style as never]} pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 24 24">
        {g.d ? <Path d={g.d} fill="none" stroke={color} strokeWidth={weight} strokeLinecap="square" strokeLinejoin="miter" /> : null}
        {g.f ? <Path d={g.f} fill={color} /> : null}
      </Svg>
    </View>
  );
});

/** The same glyph inside an <Svg>, centred on (x, y). */
export function IconG({ e, x, y, size, color = T.ink, weight = 1.8 }: { e: string; x: number; y: number; size: number; color?: string; weight?: number }) {
  const g = glyphOf(e);
  if (!g) return null;
  const k = size / 24;
  return (
    <G transform={`translate(${x - size / 2} ${y - size / 2}) scale(${k})`}>
      {g.d ? <Path d={g.d} fill="none" stroke={color} strokeWidth={weight} strokeLinecap="square" strokeLinejoin="miter" /> : null}
      {g.f ? <Path d={g.f} fill={color} /> : null}
    </G>
  );
}

/** Text that may start with an icon ("🚪 Backdoor"): draws the icon, then the words. */
export function IconText({ children, style, size, color, gap = 6 }: { children: string; style?: TextStyle; size?: number; color?: string; gap?: number }) {
  const { icon, text } = splitLead(children);
  const fs = (style?.fontSize as number | undefined) ?? 13;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap, flexShrink: 1, minWidth: 0 }}>
      {icon ? <Icon e={icon} size={size ?? Math.round(fs * 1.25)} color={color ?? (style?.color as string | undefined) ?? T.ink} /> : null}
      <Text style={[style, { flexShrink: 1 }]}>{text}</Text>
    </View>
  );
}
