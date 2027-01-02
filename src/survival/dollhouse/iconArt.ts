// The dollhouse look's icons (STYLE.md section 16): small clay models, drawn as flat layers on the same 24-unit grid as the
// line glyphs in ../icons.ts. Pure data, so the UI (react-native-svg) and the world (2D canvas, 3D sign sprites) draw the
// same picture. `artOf` finds the art for a glyph name or an emoji; icons.ts draws it whenever the look is on.
import { blend } from '../neon';
import { DUSK, RAIN, UI as P } from '../brand';

/** A layer's colour: a hex, or `tone` for the simple signs that take the caller's colour. */
export type Paint = string;
/**
 * clay: a filled body with rounded corners, an ink edge, a sun-worn top and a shaded foot.
 * tube: a thick round line with an ink edge. flat / line: a detail on a body, no edge.
 */
export type Layer = { k: 'clay' | 'tube' | 'flat' | 'line'; d: string; c: Paint; w?: number };
export const TONE = 'tone';
/** Ink edge outside a body, and the round-over that softens a body's corners (grid units). */
export const EDGE = 2, ROUND = 1.2;

const clay = (d: string, c: Paint): Layer => ({ k: 'clay', d, c });
const tube = (d: string, c: Paint, w = 2.2): Layer => ({ k: 'tube', d, c, w });
const flat = (d: string, c: Paint): Layer => ({ k: 'flat', d, c });
const line = (d: string, c: Paint, w = 1.4): Layer => ({ k: 'line', d, c, w });
/** The one glossy streak a shiny body gets. */
const gloss = (d: string, w = 1.2): Layer => ({ k: 'line', d, c: GLOSS, w });
const GLOSS = 'rgba(255,255,255,0.6)';

const n2 = (n: number) => Math.round(n * 100) / 100;
/** Ellipse, circle, rounded box. */
const E = (x: number, y: number, a: number, b: number) => `M${n2(x - a)} ${y}a${a} ${b} 0 1 0 ${n2(a * 2)} 0a${a} ${b} 0 1 0 ${n2(-a * 2)} 0z`;
const O = (x: number, y: number, r: number) => E(x, y, r, r);
const B = (x: number, y: number, w: number, h: number, r = 0.8) => `M${n2(x + r)} ${y}h${n2(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n2(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${n2(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${n2(2 * r - h)}a${r} ${r} 0 0 1 ${r} ${-r}z`;

// Colours beyond the palette's roles are blends of it, so the icons stay in the family.
const ROSE = '#ff7a63'; // hearts, cheeks, the theatre mask
const SKIN = blend(P.woodLight, P.cream, 0.45), PINK = blend(ROSE, P.cream, 0.38), VIOLET = DUSK, DENIM = blend(RAIN, P.steel, 0.35), WATER = RAIN, BLUSH = blend(PINK, P.clay, 0.3);
/** The violet metal of the city, lifted so it stands off a dark panel. */
const MAUVE = blend(P.plumLight, P.steelLight, 0.42);
const HEART = 'M12 20C6 16 3.5 12.8 3.5 9.3A4.4 4.4 0 0 1 12 7.4a4.4 4.4 0 0 1 8.5 1.9C20.5 12.8 18 16 12 20z';
const STAR = 'M12 3l2.6 5.7l6.2.7l-4.6 4.2l1.3 6.1L12 16.6l-5.5 3.1l1.3-6.1L3.2 9.4l6.2-.7z';
const BOLT = 'M13.5 2.5L5 13.5h5.5L9 21.5l9.5-12h-6z';
const CLOUD = 'M6.5 18.5a4 4 0 0 1-.6-7.9a5.4 5.4 0 0 1 10.3-1.8a4.9 4.9 0 0 1 1.4 9.7z';
const SHIRT = 'M8.5 3.5L3 7l2.2 4.3L7.5 10.2V20.5h9V10.2l2.3 1.1L21 7l-5.5-3.5a3.5 3.5 0 0 1-7 0z';
const DROP = 'M12 2.8C9.5 6.6 5.8 10.6 5.8 14.6a6.2 6.2 0 0 0 12.4 0C18.2 10.6 14.5 6.6 12 2.8z';
const HOUSE = 'M5 11v9.5h14V11L12 5z', ROOF = 'M2.8 11.5L12 3.5l9.2 8l-1.6 1.7L12 6.8l-7.6 6.4z';
const GHOST = 'M5 20V10.5a7 7 0 0 1 14 0V20l-2.4-1.8L14.3 20L12 18.2L9.7 20l-2.3-1.8z';

// ---------- faces ----------
const eyes = (y = 10.6, dx = 3.4, a = 1.25, b = 1.7): Layer[] => [flat(E(12 - dx, y, a, b) + E(12 + dx, y, a, b), P.ink), flat(O(12 - dx + 0.45, y - 0.6, 0.45) + O(12 + dx + 0.45, y - 0.6, 0.45), '#ffffff')];
const shut = (y = 11): Layer => line(`M7.2 ${y}c.8 1.1 2.2 1.1 3 0M13.8 ${y}c.8 1.1 2.2 1.1 3 0`, P.ink, 1.5);
const face = (c: string, ...on: Layer[]): Layer[] => [clay(O(12, 12, 9), c), gloss('M6.3 8.2c.9-1.6 2-2.5 3.6-3'), ...on];
const mouth = (d: string) => line(d, P.ink, 1.6);
const cheeks = flat(E(6.6, 14, 1.4, 0.9) + E(17.4, 14, 1.4, 0.9), BLUSH);
const open = (y = 16, a = 2.2, b = 2): Layer => flat(E(12, y, a, b), P.ink);
const brows = (d: string) => line(d, P.ink, 1.9);

const person = (coat: string, legs: string, arms: string, lean = 0): Layer[] => [tube(legs, P.plumLight, 2.6), tube(arms, coat, 2.1), clay(`M${10 + lean} 8.8h4.2l${-lean} 5.6H${9.8}z`, coat), clay(O(12.4 + lean, 5, 2.3), SKIN), flat(`M${10 + lean} 4.7a2.4 2.4 0 0 1 4.8-.3z`, P.woodDark)];
const wheel = (x: number, y = 17.6): Layer[] => [clay(O(x, y, 1.9), P.plum), flat(O(x, y, 0.9), P.steelLight)];
const disc = (c: string): Layer[] => [clay(O(12, 12, 9), c)];

/** Glyph name → layers. Names shared with GLYPHS mean the same thing in both looks; the rest are new to this one. */
export const ICON_ART: Record<string, Layer[]> = {
  // ---------- time of day ----------
  sun: [tube('M12 2.4v1.8M12 19.8v1.8M2.4 12h1.8M19.8 12h1.8M5.2 5.2l1.2 1.2M17.6 17.6l1.2 1.2M5.2 18.8l1.2-1.2M17.6 6.4l1.2-1.2', P.room, 2), clay(O(12, 12, 4.9), P.bulb), gloss('M9.2 10.6c.5-1 1.2-1.5 2.2-1.8')],
  moon: [clay('M19.5 14.8A8.3 8.3 0 1 1 9.6 3.6a6.8 6.8 0 0 0 9.9 11.2z', P.steelLight), flat(O(8, 13.6, 1.2) + O(11.4, 17.2, 0.9), P.steel), clay('M17.6 3.4l.9 2l2 .9l-2 .9l-.9 2l-.9-2l-2-.9l2-.9z', P.bulb)],
  dusk: [tube('M12 3.4v1.6M5.2 6.6l1.2 1.2M18.8 6.6l-1.2 1.2', P.clay, 2), clay('M5.8 15a6.2 6.2 0 0 1 12.4 0z', P.room), clay(B(2.6, 15, 18.8, 5.4, 2), P.plumLight), line('M6 17.7h5M13.5 17.7h4', P.room, 1.4)],
  dawn: [tube('M12 2.6v4M9.8 4.6L12 2.6l2.2 2M4.6 8l1.2 1.2M19.4 8l-1.2 1.2', P.amber, 1.9), clay('M5.8 15.4a6.2 6.2 0 0 1 12.4 0z', P.bulb), clay(B(2.6, 15.4, 18.8, 5, 2), P.tealLight), line('M6 18h5M13.5 18h4', P.bulb, 1.4)],
  // ---------- places and travel ----------
  door: [clay(B(4, 2.4, 16, 19.2, 1.6), P.amber), clay(B(7.2, 5.4, 9.6, 16.2, 0.8), P.clay), flat(B(9.2, 7.6, 5.6, 4.6, 0.8), P.bulb), flat(O(14.6, 15.4, 1.1), P.cream)],
  walk: person(VIOLET, 'M11 14.6L8.6 20.6M12.2 14.6l3.2 2.6v3.4', 'M10.4 10l-3 3.6M14 10l3.4 2.6'),
  run: [line('M2.4 8.4h4M1.8 12h3.4M2.8 15.6h3', P.cyan, 1.7), tube('M11.6 14.4l-3 2.6l-3.4 1.6M12.8 14.4l3.6 1.8l-.8 4.4', P.plumLight, 2.6), tube('M12.2 9.6L9 12M15.4 9.8l3.8 1.8', VIOLET, 2.1), clay('M12.2 8.6l4.2.6l-2.6 5.6l-3-.6z', VIOLET), clay(O(16, 5, 2.3), SKIN), flat('M13.6 4.7a2.4 2.4 0 0 1 4.8-.3z', P.woodDark)],
  car: [clay('M6.2 11.4L8.2 6.4h7.2l3 5z', P.glass), clay(B(2.4, 10.8, 19.2, 6.4, 2.2), P.tealLight), flat(B(19, 12.4, 2.4, 1.8, 0.6), P.bulb), flat(B(2.6, 12.4, 1.7, 1.8, 0.6), P.clay), line('M12 7v4M12 12v4', P.tealDark, 1), ...wheel(7), ...wheel(17)],
  // The hunters' HQ: a dark slab with their red band and a mast; and their black car.
  hq: [tube('M12 5V2.2', P.steel, 1.6), clay(B(4.6, 4.6, 14.8, 16.6, 1), P.plum), flat(B(4.6, 7.8, 14.8, 1.9, 0), P.danger), flat('M7 12h2.4v1.9H7zM10.8 12h2.4v1.9h-2.4zM14.6 12h2.4v1.9h-2.4z', P.steelLight), flat(B(9.4, 16, 5.2, 5.2, 0.6), P.bulb), flat(O(12, 2.4, 1), P.danger)],
  corpcar: [clay('M5.4 11.2L7.4 5.8h8.8l3 5.4z', P.glassDark), clay(B(2.4, 10.4, 19.2, 7, 1.4), P.ink), flat(B(9, 4.2, 5.4, 1.7, 0.5), P.danger), flat(B(2.6, 13.6, 18.8, 1.1, 0), P.danger), flat(B(18.8, 11.6, 2.6, 1.5, 0.4), P.bulb), ...wheel(7, 17.9), ...wheel(17, 17.9)],
  pickup: [clay('M12.6 11V6.6h4.2l3 4.4z', P.glass), clay('M2.4 10.8h10.2V10h7.2a1.8 1.8 0 0 1 1.8 1.8v5.4H2.4z', P.clay), clay(B(4, 7.2, 6.4, 3.8, 0.6), P.woodLight), flat(B(19.4, 12.4, 2.2, 1.8, 0.6), P.bulb), ...wheel(7), ...wheel(17)],
  metro: [tube('M7.6 18l-2 3.4M16.4 18l2 3.4', P.plumLight, 2), clay(B(4.8, 2.6, 14.4, 15.2, 4), P.steelLight), flat(B(6.8, 6, 10.4, 5.4, 1.2), P.glassDark), gloss('M8.4 10l2.4-2.8'), line('M9.6 4.3h4.8', P.cyan, 1.5), flat(O(8, 14.6, 1.2) + O(16, 14.6, 1.2), P.bulb)],
  van: [clay('M2.4 6.6a1.6 1.6 0 0 1 1.6-1.6h10.6l5.4 4.6a3 3 0 0 1 1.4 2.4v5.2H2.4z', P.cream), flat('M15 6.8l4 3.6v1.4h-4z', P.glassDark), flat('M2.6 13.2h18.6v2.2H2.6z', P.amber), line('M12.8 6v7', P.creamShade, 1), ...wheel(7), ...wheel(17)],
  oldtown: [clay('M13 11.8v8.8h7.4v-8.8L16.8 9z', P.creamShade), clay('M11.6 12.4l5.2-4.6l5 4.6', P.teal), clay('M3.6 9.6v11h9.4v-11L8.3 5.4z', P.cream), clay('M2 10.2l6.3-5.8l6.3 5.8l-1 1.1L8.3 6.8L3 11.3z', P.clay), flat(B(6.8, 15, 3.2, 5.6, 0.5) + B(15.6, 14.4, 2.6, 2.6, 0.4), P.room)],
  downtown: [clay(B(3, 10.4, 7, 10.6, 0.8), MAUVE), clay(B(14.6, 8.4, 6.6, 12.6, 0.8), P.tealLight), clay(B(8, 3.4, 8, 17.6, 0.8), P.steelLight), flat('M10 6h1.7v2.2H10zM12.9 9.8h1.7V12h-1.7zM10 13.6h1.7v2.2H10z', P.room), flat('M12.9 6h1.7v2.2h-1.7zM10 9.8h1.7V12H10z', P.teal), flat('M4.6 13.2h1.9v2H4.6zM17.4 11.4h1.9v2h-1.9zM17.4 15.4h1.9v2h-1.9z', P.bulb)],
  harbor: [tube('M12 7.4v12.4M8 10.2h8', P.steelLight, 2.6), tube('M4 13.4c.4 4 3.6 6.8 8 6.8s7.6-2.8 8-6.8', P.steelLight, 2.6), clay('M2.4 14.6l1.8-3.4l2.6 2.8zM21.6 14.6l-1.8-3.4l-2.6 2.8z', P.steelLight), tube(O(12, 4.8, 2.1), P.amber, 1.9)],
  tree: [tube('M12 21v-6.4', P.wood, 3), clay('M12 16.8c-5 .6-8.6-1.6-8.4-5a4.6 4.6 0 0 1 3.2-4.4a5.4 5.4 0 0 1 10.4 0a4.6 4.6 0 0 1 3.2 4.4c.2 3.4-3.4 5.6-8.4 5z', P.leaf), flat(E(9.2, 7.6, 2.6, 1.8), P.leafLight), flat(O(15.6, 12.4, 1.1) + O(9.4, 13, 1), P.leafLight)],
  market: [tube('M12 1.8v2.6', P.woodDark, 1.8), clay(E(12, 11.4, 8, 6.6), P.clay), line('M8.6 5.6c-1.6 3.6-1.6 8 0 11.6M15.4 5.6c1.6 3.6 1.6 8 0 11.6M12 5v12.8', P.room, 1.2), clay(B(8, 3.6, 8, 2, 0.8), P.amber), clay(B(8, 17, 8, 2, 0.8), P.amber), tube('M12 19.6v2.4', P.amber, 1.8)],
  campus: [clay('M6 11v5.4c1.6 2.6 10.4 2.6 12 0V11z', P.teal), clay('M12 4L1.8 9.2L12 14.4l10.2-5.2z', P.tealLight), gloss('M6.4 8.6L12 5.8'), tube('M12 9.2l7.8 1.6v5', P.amber, 1.4), clay(O(19.8, 17.4, 1.2), P.amber)],
  station: [clay(B(2.6, 10.6, 18.8, 10, 1), P.creamShade), clay('M1.8 11L12 4.2L22.2 11z', P.teal), flat('M5 14.6a2 2 0 0 1 4 0v6H5zM15 14.6a2 2 0 0 1 4 0v6h-4z', P.room), clay(O(12, 12.4, 3.4), P.cream), line('M12 10.6v2l1.4 1', P.ink, 1.3)],
  yards: [line('M2 21h20', P.steelLight, 1.8), clay(B(3, 5, 7, 12, 1), P.clay), flat(B(4.8, 7, 3.6, 3.8, 0.6), P.glassDark), clay(B(9, 10, 12, 7, 2.4), MAUVE), clay('M15.6 10V6h3.4v4z', MAUVE), flat('M9.6 13.2h11.4v1.4H9.6z', P.amber), clay(O(6.4, 17.8, 2.1), P.plum), clay(O(12.4, 18.2, 1.7), P.plum), clay(O(17.6, 18.2, 1.7), P.plum)],
  suburbs: [tube('M18.6 20.4v-6', P.wood, 2.2), clay(O(18.4, 11.4, 3.2), P.leaf), clay('M3.8 11.4v9.2h11v-9.2L9.3 6.6z', P.cream), clay('M1.8 12l7.5-7l7.5 7l-1.2 1.3L9.3 7.6L3 13.3z', P.teal), flat(B(7.6, 14.6, 3.4, 6, 0.5), P.room), line('M15.6 20.6h6', P.leafLight, 1.8)],
  strip: [tube('M19.6 13V7.4', P.steelLight, 1.8), clay(O(19.8, 6, 1.7), PINK), clay(B(3, 3, 14.4, 18, 3), ROSE), clay(B(5.2, 8, 10, 6, 1), P.cream), flat(O(7.6, 11, 1.2), P.amber), flat('M10.2 9.2v3.6M10.2 9.2z' + B(9.4, 9.8, 1.7, 2.4, 0.4), P.clay), flat(O(13, 11, 1.2), P.amber), line('M7 5.6h6.4', P.amber, 1.6), flat(B(6.4, 16.6, 7.6, 2, 0.8), P.ink)],
  civic: [clay(B(4.2, 10, 3, 8), P.cream), clay(B(10.5, 10, 3, 8), P.cream), clay(B(16.8, 10, 3, 8), P.cream), clay('M12 3L2.4 9.6h19.2z', P.creamShade), flat(O(12, 7.4, 1.2), P.teal), clay(B(2.4, 18, 19.2, 3, 0.8), P.creamShade)],
  underpass: [clay('M2.2 7h19.6v13.4H2.2z', MAUVE), flat('M4.6 20.4v-4.4a7.4 6.8 0 0 1 14.8 0v4.4z', P.ink), flat('M10.2 12h3.6l3.6 8.4H6.6z', P.plumLight), line('M12 13.4v1.2M12 16v1.5M12 18.8v1.6', P.bulb, 1.3), clay(B(1.8, 4.4, 20.4, 4, 1), P.steelLight), flat('M4.4 5.8h3v1.3h-3zM10.5 5.8h3v1.3h-3zM16.6 5.8h3v1.3h-3z', P.amber)],
  road: [clay('M8.6 3h6.8L20.4 21H3.6z', MAUVE), flat('M11.2 4.6h1.6l.2 3h-2zM10.9 10h2.2l.3 3.6h-2.8zM10.5 16h3l.3 3.6h-3.6z', P.bulb), line('M7.6 5L4.2 19.6M16.4 5l3.4 14.6', P.cream, 1)],
  fence: [tube('M6 13v8M18 13v8', P.steel, 2.4), clay(B(2.2, 5.6, 19.6, 8.4, 1.2), P.cream), flat('M5.4 5.6h3.6l-3 8.4H2.6zM12.4 5.6H16l-3 8.4H9.4zM19.2 5.6h2.4v3l-2 5.4h-3.4z', P.room), clay(O(6, 4, 1.4), P.amber), clay(O(18, 4, 1.4), P.amber)],
  shop: [clay(B(4, 9, 16, 12, 0.8), P.cream), flat(B(6, 13.2, 5, 4.4, 0.6), P.glass), flat(B(13, 13.2, 4.6, 7.8, 0.5), P.wood), clay('M4.4 3.4h15.2l2 6.2a2.4 2.4 0 0 1-4.8.4a2.4 2.4 0 0 1-4.8 0a2.4 2.4 0 0 1-4.8 0a2.4 2.4 0 0 1-4.8-.4z', P.teal), flat('M8.4 3.6h2.6l-.6 6.4a2.4 2.4 0 0 1-3.2 1.6zM15.2 3.6H13l.6 6.4a2.4 2.4 0 0 0 3.2 1.6z', P.cream)],
  library: [clay(B(3, 5.4, 5.2, 15.6), P.teal), clay(B(8.4, 3, 4.6, 18), P.clay), clay('M14 6.2l3.8-1.2l4 14.8l-3.8 1.2z', P.amber), line('M4.8 9h1.8M4.8 17.4h1.8M10 7h1.6M10 17h1.6', P.cream, 1.4), line('M16 9.4l1.4-.4M18 17l1.4-.4', P.woodDark, 1.4)],
  book: [clay('M12 6.4C9 4.2 5.6 4 2.6 4.8v13.6c3-.8 6.4-.6 9.4 1.6c3-2.2 6.4-2.4 9.4-1.6V4.8c-3-.8-6.4-.6-9.4 1.6z', P.cream), line('M12 6.8v12.4', P.creamShade, 1.6), line('M5.2 8.6c1.6-.2 3 0 4.4.6M5.2 12c1.6-.2 3 0 4.4.6M18.8 8.6c-1.6-.2-3 0-4.4.6M18.8 12c-1.6-.2-3 0-4.4.6', P.plumLight, 1.2), clay('M15.6 4.4h2.8v7L17 10.2l-1.4 1.2z', P.clay)],
  house: [clay(B(15.6, 3.6, 2.8, 5, 0.4), P.creamShade), clay(HOUSE, P.cream), clay(ROOF, P.clay), flat(B(9.6, 14, 4.8, 6.6, 0.6), P.teal), flat(O(13.2, 17.4, 0.6), P.bulb), flat(O(12, 10.4, 1.5), P.room)],
  pin: [clay('M12 21.4C8 17.4 4.8 13.6 4.8 9.6a7.2 7.2 0 0 1 14.4 0c0 4-3.2 7.8-7.2 11.8z', P.amber), clay(O(12, 9.6, 2.5), P.cream), gloss('M7 8.4c.4-1.6 1.2-2.6 2.4-3.2')],
  spikes: [clay(B(1.8, 16.2, 20.4, 4.4, 1.4), MAUVE), clay('M3.6 16.6L6 7l2.4 9.6z', P.steelLight), clay('M9.6 16.6L12 4.4l2.4 12.2z', P.steelLight), clay('M15.6 16.6L18 7l2.4 9.6z', P.steelLight), flat('M4.4 17.6h3l-1 1.6h-3zM10.4 17.6h3l-1 1.6h-3zM16.4 17.6h3l-1 1.6h-3z', P.amber)],
  target: [clay(O(12, 12, 9.2), P.cream), flat(O(12, 12, 7), P.clay), flat(O(12, 12, 4.6), P.cream), flat(O(12, 12, 2.4), P.clay)],
  report: [tube('M5.4 21.4V3', P.steelLight, 2), clay('M6.4 4h13.2l-3.4 4.6 3.4 4.6H6.4z', P.cream)],
  flag: [tube('M5.4 21.4V3', P.steelLight, 2), clay('M6.4 4h13.8v10H6.4z', P.cream), flat('M6.4 4h3.4v3.4H6.4zM13.2 4h3.6v3.4h-3.6zM9.8 7.4h3.4v3.2H9.8zM16.8 7.4h3.4v3.2h-3.4zM6.4 10.6h3.4V14H6.4zM13.2 10.6h3.6V14h-3.6z', P.plum)],
  traffic: [tube('M12 18v3.6', P.steel, 2.4), clay(B(6.6, 2.4, 10.8, 16.4, 2.6), P.plumLight), flat(O(12, 5.9, 1.9), P.clay), flat(O(12, 10.6, 1.9), P.amber), flat(O(12, 15.3, 1.9), P.mint)],
  // ---------- signs that take the caller's colour ----------
  star: [clay(STAR, TONE), gloss('M9.4 10.4l1.4-.3l.8-1.8', 1.1)],
  bang: [clay('M10 3.4h4l-.7 10.2h-2.6z', TONE), clay(O(12, 18.8, 1.7), TONE)],
  ask: [tube('M8 8.2a4 4 0 1 1 6 3.5c-1.4.8-2 1.6-2 3', TONE, 3.4), clay(O(12, 19.2, 1.5), TONE)],
  ping: [tube('M6.2 5.4a9.2 9.2 0 0 0 0 13.2M17.8 5.4a9.2 9.2 0 0 1 0 13.2M9 8.4a5 5 0 0 0 0 7.2M15 8.4a5 5 0 0 1 0 7.2', TONE, 2), clay(O(12, 12, 1.8), TONE)],
  close: [tube('M6.4 6.4l11.2 11.2M17.6 6.4L6.4 17.6', TONE, 3.2)],
  pause: [clay(B(6, 4.4, 4, 15.2, 1.2), TONE), clay(B(14, 4.4, 4, 15.2, 1.2), TONE)],
  play: [clay('M7.6 4.8L18.8 12L7.6 19.2z', TONE)],
  fast: [clay('M3.4 6l8 6l-8 6z', TONE), clay('M12.4 6l8 6l-8 6z', TONE)],
  skip: [clay('M3.6 6l7 6l-7 6z', TONE), clay('M11 6l7 6l-7 6z', TONE), tube('M20.6 5.8v12.4', TONE, 2.4)],
  chevL: [tube('M14.8 5.4L8.2 12l6.6 6.6', TONE, 3.2)],
  chevR: [tube('M9.2 5.4l6.6 6.6l-6.6 6.6', TONE, 3.2)],
  chevD: [tube('M5.4 9.2l6.6 6.6l6.6-6.6', TONE, 3.2)],
  check: [tube('M5 12.8l4.8 4.8L19.4 7', TONE, 3.4)],
  plus: [tube('M12 5v14M5 12h14', TONE, 3.4)],
  minus: [tube('M5 12h14', TONE, 3.4)],
  more: [clay(O(5, 12, 1.7), TONE), clay(O(12, 12, 1.7), TONE), clay(O(19, 12, 1.7), TONE)],
  rank: [tube('M5 11.4l7-5l7 5M5 18.4l7-5l7 5', TONE, 3)],
  erase: [clay('M8.8 5.4H20a1 1 0 0 1 1 1v11.2a1 1 0 0 1-1 1H8.8L2.8 12z', MAUVE), line('M12 9.4l5.2 5.2M17.2 9.4L12 14.6', P.cream, 2)],
  // ---------- status ----------
  shard: [clay('M12 2.2l7.8 5.4l-2 8.8L12 21.8l-5.8-5.4l-2-8.8z', P.cyan), flat('M12 3.4l6.2 4.4L12 10.6L5.8 7.8z', blend(P.cyan, '#ffffff', 0.55)), flat('M12 11.8v8.4l-4.6-4.4l-1.6-6.8z', blend(P.cyan, P.ink, 0.16)), line('M12 11.2v9', blend(P.cyan, '#ffffff', 0.4), 1)],
  steps: [clay(E(7.4, 7.4, 3, 4.2), P.steelLight), clay(B(5, 13.2, 4.8, 3.6, 1.7), P.steelLight), clay(E(16.6, 10.8, 3, 4.2), P.steelLight), clay(B(14.2, 16.6, 4.8, 3.6, 1.7), P.steelLight), line('M5.8 6.2h3.2M5.8 8.8h3.2M15 9.6h3.2M15 12.2h3.2', P.teal, 1.2)],
  alert: [tube('M12 2.2v1.4M4.2 5.4l1.1 1.1M19.8 5.4l-1.1 1.1', P.bulb, 1.9), clay('M6 17.4v-4.6a6 6 0 0 1 12 0v4.6z', P.danger), gloss('M8.6 12.6c.2-1.6 1-2.6 2.2-3'), clay(B(3.2, 17, 17.6, 3.8, 1.2), P.plumLight)],
  skull: [clay('M12 2.8a8.4 8.4 0 0 0-8.4 8.4c0 2.8 1.4 4.8 3.2 6v3.4h10.4v-3.4c1.8-1.2 3.2-3.2 3.2-6A8.4 8.4 0 0 0 12 2.8z', P.cream), flat(E(8.6, 11.4, 2.1, 2.5) + E(15.4, 11.4, 2.1, 2.5), P.ink), flat(O(8.8, 11.6, 0.95) + O(15.2, 11.6, 0.95), P.danger), flat('M12 14l1.2 2.2h-2.4z', P.ink), line('M10.2 18.4v2.2M13.8 18.4v2.2', P.ink, 1.2)],
  shield: [clay('M12 2.6l8 2.8v6.4c0 4.8-3.4 8-8 9.6c-4.6-1.6-8-4.8-8-9.6V5.4z', P.steel), flat('M12 4.4v15c-3.6-1.4-6.2-4-6.2-7.8V6.6z', P.steelLight), clay('M6.6 9h10.8l-1 3.6h-3l-1.4-1.2l-1.4 1.2h-3z', P.danger)],
  eye: [clay('M1.8 12S5.6 5.6 12 5.6S22.2 12 22.2 12S18.4 18.4 12 18.4S1.8 12 1.8 12z', P.cream), flat(O(12, 12, 4.4), P.teal), flat(O(12, 12, 2.3), P.ink), flat(O(13.4, 10.4, 1.1), '#ffffff')],
  hide: [clay('M1.8 12S5.6 5.6 12 5.6S22.2 12 22.2 12S18.4 18.4 12 18.4S1.8 12 1.8 12z', P.steelLight), flat(O(12, 12, 4.3), P.plumLight), flat(O(12, 12, 2.2), P.ink), tube('M4.6 20L19.4 4', P.mint, 2.5)],
  lock: [tube('M7.8 11V8a4.2 4.2 0 0 1 8.4 0v3', P.steelLight, 2.6), clay(B(4.4, 10.4, 15.2, 10.8, 2), P.amber), flat(O(12, 14.6, 1.7) + 'M11.1 15h1.8l.6 3.6h-3z', P.ink)],
  battery: [clay(B(18.4, 9.2, 3.2, 5.6, 0.8), P.steel), clay(B(2.4, 6.2, 17, 11.6, 2), MAUVE), flat(B(4.6, 8.4, 3.4, 7.2, 0.7) + B(9.1, 8.4, 3.4, 7.2, 0.7) + B(13.6, 8.4, 3.4, 7.2, 0.7), P.mint)],
  hourglass: [clay('M6.4 4.4h11.2c0 4-2.4 5.6-4 7.6c1.6 2 4 3.6 4 7.6H6.4c0-4 2.4-5.6 4-7.6c-1.6-2-4-3.6-4-7.6z', P.glass), flat('M8.6 7.6h6.8c-.6 1.6-2 2.6-3.4 4.4c-1.4-1.8-2.8-2.8-3.4-4.4zM12 14.4c1.8 1 3.2 2 3.6 4.4H8.4c.4-2.4 1.8-3.4 3.6-4.4z', P.room), clay(B(4.4, 2.4, 15.2, 3, 1), P.wood), clay(B(4.4, 18.6, 15.2, 3, 1), P.wood)],
  calendar: [clay(B(3, 4.6, 18, 16.4, 2), P.cream), flat('M3 9.4V6.6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2.8z', P.clay), tube('M7.8 3v3.4M16.2 3v3.4', P.steelLight, 2), flat(B(6, 12, 3, 2.4, 0.4) + B(10.6, 12, 3, 2.4, 0.4) + B(6, 16, 3, 2.4, 0.4), P.creamShade), flat(B(14.6, 15.2, 3.8, 3.6, 0.6), P.tealLight)],
  folder: [clay('M3 6.2A1.4 1.4 0 0 1 4.4 4.8h5l2 2.4h8.2A1.4 1.4 0 0 1 21 8.6v2H3z', P.wood), clay(B(6, 6.4, 12, 8, 0.6), P.cream), clay(B(2.6, 9.6, 18.8, 10.6, 1.6), P.woodLight), line('M6 13h5', P.woodDark, 1.4)],
  // ---------- needs ----------
  water: [clay(DROP, WATER), gloss('M8.4 14.8c.1 1.7 1 2.8 2.6 3.2', 1.6), flat(E(9.6, 11.4, 0.9, 1.6), blend(WATER, '#ffffff', 0.6))],
  food: [clay('M3.4 11a8.6 6.6 0 0 1 17.2 0z', P.woodLight), flat(E(9, 7.4, 0.8, 0.5) + E(12.6, 6.4, 0.8, 0.5) + E(15.8, 8, 0.8, 0.5), P.cream), clay(B(3, 14.6, 18, 2.4, 1), P.woodDark), clay('M2.6 12.4c1.6-1.6 3 1 4.8 0s3-1 4.6 0s3 1 4.8 0s3-.8 4.6 0v2H2.6z', P.leafLight), clay('M3.6 17h16.8v.8a3 3 0 0 1-3 3H6.6a3 3 0 0 1-3-3z', P.woodLight)],
  zzz: [tube('M3.6 10.4h7.8l-7.8 9.2h7.8', blend(VIOLET, P.steelLight, 0.45), 2.8), tube('M14 4h6l-6 6.8h6', P.steelLight, 2.4)],
  // ---------- looks ----------
  worker: [tube('M8.6 7.6V5.4a1.2 1.2 0 0 1 1.2-1.2h4.4a1.2 1.2 0 0 1 1.2 1.2v2.2', P.woodDark, 2), clay(B(2.6, 7.4, 18.8, 13, 2), P.wood), line('M3 13.2h18', P.woodDark, 1.6), clay(B(10, 11.6, 4, 3.6, 0.7), P.amber)],
  cleaner: [tube('M17.6 2.8l-4.4 9', P.woodLight, 2.4), clay('M8.4 11.4l7.4 1.8l1 8H4.6c1.8-2.6 3-6 3.8-9.8z', P.amber), clay('M8.2 10.4l8.2 2l-.5 2.4L7.6 12.8z', P.clay), line('M9 16.4l-1 4M12.4 16.6v4', P.wood, 1.3)],
  tourist: [clay(B(8, 4, 8, 5, 1.2), P.plumLight), clay(B(2.4, 7, 19.2, 13, 2.4), P.steelLight), flat('M2.6 10.6h18.8v5.8H2.6z', P.teal), clay(O(12, 13.4, 4.2), P.plumMid), flat(O(12, 13.4, 2.6), P.glass), flat(O(11, 12.4, 0.9), '#ffffff'), flat(B(17.4, 8.4, 2.4, 1.4, 0.4), P.bulb)],
  local: [tube('M8.6 9V7a3.4 3.4 0 0 1 6.8 0v2', P.woodDark, 2), clay('M4.6 8.4h14.8l1 11.2a1.6 1.6 0 0 1-1.6 1.6H5.2a1.6 1.6 0 0 1-1.6-1.6z', P.cream), flat('M12 18.4c-2.6-1.6-3.8-3-3.8-4.4a2 2 0 0 1 3.8-.8a2 2 0 0 1 3.8.8c0 1.4-1.2 2.8-3.8 4.4z', P.clay)],
  hacker: [clay('M3.6 21v-8.6a8.4 9.4 0 0 1 16.8 0V21z', VIOLET), clay('M6.6 13.6a5.4 6 0 0 1 10.8 0c0 3.4-2.4 5.6-5.4 5.6s-5.4-2.2-5.4-5.6z', SKIN), clay('M5.8 11.2h12.4l-.8 3.4a1.6 1.6 0 0 1-1.6 1.2h-1.4a1.6 1.6 0 0 1-1.5-1.1l-.9-1.4l-.9 1.4a1.6 1.6 0 0 1-1.5 1.1H8.2a1.6 1.6 0 0 1-1.6-1.2z', P.plum), line('M8 13h2M14.2 13h2', P.cyan, 1.4)],
  // ---------- dock and chrome ----------
  log: [clay(B(4.4, 3, 15.2, 18.4, 1.8), P.cream), line('M7.8 9h8.4M7.8 12.6h8.4M7.8 16.2h5', P.plumLight, 1.5), clay(B(8.4, 1.8, 7.2, 3.6, 1.2), P.wood)],
  map: [clay('M3 6.4l6-2.6v14.4l-6 2.6z', P.leafLight), clay('M9 3.8l6 2.6v14.4l-6-2.6z', P.cream), clay('M15 6.4l6-2.6v14.4l-6 2.6z', P.tealLight), line('M4.6 15.4c2.4-3 4-1 6-3s1.6-3.4 4.4-3.4', P.clay, 1.6), clay('M17.6 14.2c-1.4-1.6-2.2-2.8-2.2-4a2.2 2.2 0 0 1 4.4 0c0 1.2-.8 2.4-2.2 4z', P.amber)],
  joker: [clay('M4.4 7.4l2.4-.8v14.2h9.4l-.6 1.2H4.4z', P.plumLight), clay(B(7, 2.6, 12.4, 17, 1.8), P.cream), clay('M13.2 6l3 5.1l-3 5.1l-3-5.1z', ROSE)],
  hack: [clay(B(1.8, 3, 20.4, 18, 2.6), VIOLET), clay(B(4.2, 5.4, 15.6, 13.2, 1.4), P.ink), line('M6.8 8.2l4 3.8l-4 3.8M12.6 16h4.8', P.amber, 2.3)],
  mod: [clay('M4.2 5.2a2 2 0 0 1 2-2h11.6a2 2 0 0 1 2 2v11.4h-2.2v4H6.4v-4H4.2z', P.tealLight), flat('M7.8 17.2h1.6v3H7.8zM11.2 17.2h1.6v3h-1.6zM14.6 17.2h1.6v3h-1.6z', P.amber), clay(B(7, 6.8, 10, 6.6, 1), P.cream), flat('M12.8 7.4l-3 3h2l-.8 2.6l3.2-3.2h-2z', P.clay), line('M9 5h6', P.tealDark, 1.2)],
  implant: [tube('M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3', P.amber, 2), clay(O(12, 12, 7.8), P.steelLight), clay(O(12, 12, 4.7), P.plum), flat(O(12, 12, 3.4), P.cyan), flat(O(12, 12, 1.6), P.ink), flat(O(13.3, 10.6, 0.8), '#ffffff'), line('M6.6 9.6l1.2.6M17.4 14.4l-1.2-.6M9.6 17.4l.6-1.2M14.4 6.6l-.6 1.2', P.plumLight, 1.2)],
  ram: [tube('M5 16.2v3M9.7 16.2v3M14.3 16.2v3M19 16.2v3', P.amber, 2.2), clay(B(2, 5.4, 20, 10.6, 1.3), P.leafLight), clay(B(4.4, 8, 4.4, 5.4, 0.7), P.steelLight), clay(B(10.4, 8, 4.4, 5.4, 0.7), P.steelLight), flat(O(18.6, 9.4, 1.3), P.cyan), line('M17.4 12.8h2.4', P.leafDark, 1.3)],
  gear: [clay('M10.3 1.8h3.4l.6 2.4l1.7.7l2.1-1.3l2.4 2.4l-1.3 2.1l.7 1.7l2.4.6v3.4l-2.4.6l-.7 1.7l1.3 2.1l-2.4 2.4l-2.1-1.3l-1.7.7l-.6 2.4h-3.4l-.6-2.4l-1.7-.7l-2.1 1.3l-2.4-2.4l1.3-2.1l-.7-1.7l-2.4-.6v-3.4l2.4-.6l.7-1.7l-1.3-2.1l2.4-2.4l2.1 1.3l1.7-.7z', P.steel), clay(O(12, 12.2, 3), P.plum), flat(O(12, 12.2, 1.3), P.cyan)],
  sliders: [tube('M4 7h16M4 17h16', P.steel, 2.4), clay(O(16, 7, 3), P.amber), clay(O(8, 17, 3), P.cyan)],
  sound: [clay('M3 9h3.8l5.4-4.6v15.2L6.8 15H3z', P.steelLight), tube('M15.4 9.2a4 4 0 0 1 0 5.6M18.2 6.4a8 8 0 0 1 0 11.2', P.cyan, 2)],
  mute: [clay('M3 9h3.8l5.4-4.6v15.2L6.8 15H3z', P.steel), tube('M15.8 9.4l5 5.2M20.8 9.4l-5 5.2', P.clay, 2.4)],
  music: [tube('M8.6 17.6V5.6l11-2.2v12', VIOLET, 2.6), line('M8.8 8.6l10.6-2.1', VIOLET, 2.4), clay(E(6.2, 17.8, 2.9, 2.3), P.cyan), clay(E(17.2, 15.8, 2.9, 2.3), P.cyan)],
  bulb: [clay('M12 2.4a7 7 0 0 0-4.2 12.6c.6.5 1 1.2 1 2h6.4c0-.8.4-1.5 1-2A7 7 0 0 0 12 2.4z', P.bulb), gloss('M7.8 9.4c.2-2 1.2-3.2 2.8-3.8'), line('M10.4 11.4l1.6 1.4l1.6-1.4M12 12.8V16', P.room, 1.3), clay(B(8.8, 17.4, 6.4, 4, 1), P.steel)],
  pad: [clay('M7.2 6.4h9.6a5 5 0 0 1 4.9 4.2l.9 5.4a2.9 2.9 0 0 1-5 2.3L15.2 16H8.8l-2.4 2.3a2.9 2.9 0 0 1-5-2.3l.9-5.4a5 5 0 0 1 4.9-4.2z', MAUVE), line('M7.4 8.8v4M5.4 10.8h4', P.cream, 1.7), flat(O(15.2, 11.8, 1.2), P.cyan), flat(O(17.8, 9.6, 1.2), ROSE)],
  mouse: [clay('M12 2.8a6.2 6.2 0 0 1 6.2 6.2v6a6.2 6.2 0 0 1-12.4 0V9A6.2 6.2 0 0 1 12 2.8z', P.steelLight), line('M6 10.4h12M12 3v7', P.steel, 1.3), clay(B(10.9, 5.4, 2.2, 3.8, 1.1), P.cyan)],
  keys: [clay(B(1.8, 6, 20.4, 12.4, 2), MAUVE), flat(B(4.2, 8.2, 2.8, 2.6, 0.5) + B(8.3, 8.2, 2.8, 2.6, 0.5) + B(12.4, 8.2, 2.8, 2.6, 0.5) + B(16.5, 8.2, 3.3, 2.6, 0.5) + B(4.2, 12.8, 2.8, 2.6, 0.5) + B(17, 12.8, 2.8, 2.6, 0.5), P.cream), flat(B(8.3, 12.8, 7.4, 2.6, 0.5), P.cyan)],
  tap: [tube('M5 5.6a5.6 5.6 0 0 1 9.6-.6', P.cyan, 1.7), clay('M8.6 13V6.8a1.7 1.7 0 0 1 3.4 0v4.6l5.4 1.2a2.6 2.6 0 0 1 2 2.8l-.8 5.8h-8.2l-4.8-5.4a1.7 1.7 0 0 1 2.4-2.4z', SKIN), line('M12.2 11.8v2.4M15 12.6v2', P.wood, 1)],
  stick: [clay(B(3.6, 15.4, 16.8, 5.8, 2), MAUVE), tube('M12 15.4V9.6', P.steelLight, 2.6), clay(O(12, 6.2, 3.7), P.cyan), gloss('M10 5.8c.3-.9.9-1.3 1.6-1.5'), flat(O(17.2, 18.2, 1), ROSE)],
  hand: [clay('M7.6 13.4V6a1.5 1.5 0 0 1 3 0V4.3a1.5 1.5 0 0 1 3 0V5.6a1.5 1.5 0 0 1 3 0V9a1.5 1.5 0 0 1 2.8.4v5.4c0 4-2.6 6.6-6 6.6c-2.8 0-4.4-1.2-5.6-3.2L3.6 13a1.6 1.6 0 0 1 2.6-1.8z', SKIN), line('M10.6 6.2v5M13.6 6v5.2M16.6 8.6v3', P.wood, 1)],
  bye: [tube('M3 8a7 7 0 0 1 2.6-3.8M21.4 15.6a7 7 0 0 1-2.2 4', P.cyan, 1.6), clay('M8.4 14.2L5.2 8.4a1.5 1.5 0 0 1 2.6-1.5L7 5.3a1.5 1.5 0 0 1 2.6-1.5l.6 1.1a1.5 1.5 0 0 1 2.6-1.4l1.6 2.9a1.5 1.5 0 0 1 2.6-1.1l2.4 4.4c1.9 3.5 1 7-2 8.7c-2.5 1.4-4.5 1-6.6-.2l-5.8-3.3a1.6 1.6 0 0 1 1.4-2.8z', SKIN), line('M9.8 5.2l2.4 4.4M12.8 4.4l2.3 4.4', P.wood, 1)],
  // ---------- verbs ----------
  chat: [clay('M5 3.8h14a2.4 2.4 0 0 1 2.4 2.4v7.6a2.4 2.4 0 0 1-2.4 2.4h-7.6L6 20.8v-4.6H5a2.4 2.4 0 0 1-2.4-2.4V6.2A2.4 2.4 0 0 1 5 3.8z', P.cream), flat(O(7.8, 10, 1.3) + O(12, 10, 1.3) + O(16.2, 10, 1.3), P.teal)],
  couch: [tube('M5.6 19v2M18.4 19v2', P.woodDark, 2.2), clay(B(4.6, 5, 14.8, 9, 2.8), P.clay), line('M12 6v6', P.clayDark, 1.2), clay(B(5.4, 12, 13.2, 6, 1.2), blend(P.clay, P.cream, 0.18)), clay(B(1.8, 9.8, 4.8, 9, 2), P.clay), clay(B(17.4, 9.8, 4.8, 9, 2), P.clay)],
  mirror: [tube('M12 18v2.4M8 21.2h8', P.woodDark, 2.4), clay(E(12, 10, 7, 7.8), P.woodLight), clay(E(12, 10, 4.7, 5.5), P.glass), gloss('M9.6 9.8l3-3.6M10.6 12.8l4-4.8', 1.3)],
  fountain: [tube('M12 13V6', WATER, 2.2), tube('M12 5.4c-3-2-6-.6-6.4 3M12 5.4c3-2 6-.6 6.4 3', WATER, 2), clay('M3 12.4h18l-1.4 4a2 2 0 0 1-1.9 1.4H6.3a2 2 0 0 1-1.9-1.4z', P.steelLight), flat('M4.6 12.8h14.8v1.4H4.8z', P.glass), clay(B(7.6, 17.6, 8.8, 3.6, 0.8), P.steel)],
  bin: [clay('M4 9h16l-1.2 11.2a1.2 1.2 0 0 1-1.2 1H6.4a1.2 1.2 0 0 1-1.2-1z', P.leaf), line('M8.6 12l.4 6M12 12v6M15.4 12l-.4 6', P.leafDark, 1.5), clay('M2.4 8.4l1.4-3.2a1.2 1.2 0 0 1 1.1-.8h14.2a1.2 1.2 0 0 1 1.1.8l1.4 3.2z', P.leafLight), clay(B(9.4, 2.2, 5.2, 2.2, 0.8), P.steel)],
  compass: [clay(O(12, 12, 9), P.amber), clay(O(12, 12, 6.2), P.cream), flat('M16 8l-2.6 5.4L10.6 10.6z', P.clay), flat('M8 16l2.6-5.4L13.4 13.4z', P.plumLight)],
  hop: [clay(B(9, 17.6, 8, 4, 1), P.steelLight), tube('M9.6 12.6L4 15.4M10.4 13.4l5 1.2', P.plumLight, 3), tube('M14.6 9l5.4 1.8', VIOLET, 2.4), clay('M8.8 12L12 6.6l3.6 2L12 14z', VIOLET), clay(O(16.6, 4.8, 3), SKIN), flat('M13.6 4.4a3 3 0 0 1 6-.4z', P.woodDark)],
  phone: [clay('M4.4 3.6h3.4a1.2 1.2 0 0 1 1.1.8l1.3 3.6a1.2 1.2 0 0 1-.4 1.3L8 10.6a12 12 0 0 0 5.4 5.4l1.3-1.8a1.2 1.2 0 0 1 1.3-.4l3.6 1.3a1.2 1.2 0 0 1 .8 1.1v3.4a1.4 1.4 0 0 1-1.4 1.4C10.4 21 3 13.6 3 5a1.4 1.4 0 0 1 1.4-1.4z', P.clay), tube('M14 3.8a6.6 6.6 0 0 1 6.2 6.2M14 7.4a3 3 0 0 1 2.6 2.6', P.cyan, 1.7)],
  board: [clay(B(2.6, 4, 18.8, 15.4, 1.6), P.wood), flat(B(4.6, 6, 14.8, 11.4, 0.6), P.woodLight), clay('M6.2 7.8h5.2v6.6H6.2z', P.cream), clay('M13.4 9.2l4.4-.6l.6 5.4l-4.4.6z', P.tealLight), flat(O(8.8, 8.2, 1.1), P.clay), flat(O(15.8, 9.2, 1.1), P.amber)],
  shirt: [clay(SHIRT, P.tealLight), line('M8.6 14h6.8', P.cream, 1.8), line('M8.2 10v2M15.8 10v2', P.teal, 1.1)],
  jacket: [clay('M8 3.4L3.2 6L2.4 17.4h3.4V21h12.4v-3.6h3.4L20.8 6L16 3.4l-4 3z', VIOLET), flat('M8.4 3.8L12 7.2l3.6-3.4l-1.2 4L12 10l-2.4-2.2z', ROSE), line('M12 10v10.4M6 9.6v7M18 9.6v7', P.ink, 1.1), line('M3 15.6h2.4M18.6 15.6H21M7 18.6h3M14 18.6h3', P.cyan, 1.3)],
  box: [clay('M3.6 8.6h16.8v10.8a1.4 1.4 0 0 1-1.4 1.4H5a1.4 1.4 0 0 1-1.4-1.4z', P.woodLight), clay(B(2.4, 4.2, 19.2, 5, 1), P.wood), flat('M10.2 4.2h3.6v9.4l-1.8-1.2l-1.8 1.2z', P.cream), line('M15.6 17.4h2.6', P.woodDark, 1.4)],
  croissant: [clay('M2.6 17.4c-.8-3 .6-6.6 3.2-8.6l3.4 5.4c-1.2.6-1.8 1.6-2 3c-.8 1.9-3.9 2-4.6.2z', P.wood), clay('M21.4 17.4c.8-3-.6-6.6-3.2-8.6l-3.4 5.4c1.2.6 1.8 1.6 2 3c.8 1.9 3.9 2 4.6.2z', P.wood), clay('M5.6 9C7 7 9 6 11 5.8l-.6 7.6c-.8 0-1.4.2-2 .6z', P.woodLight), clay('M18.4 9C17 7 15 6 13 5.8l.6 7.6c.8 0 1.4.2 2 .6z', P.woodLight), clay('M9.8 5.2c1.4-.5 3-.5 4.4 0l-.8 8.6h-2.8z', blend(P.woodLight, P.bulb, 0.45))],
  tapwater: [clay('M3.4 8.6h9.8a5 5 0 0 1 5 5v1.2h-4.6v-.8a1 1 0 0 0-1-1H3.4z', P.steelLight), tube('M8.6 8V5', P.steel, 2.4), tube('M5.8 4.4h5.6', P.clay, 2.4), clay('M15.9 17c1.2 1.5 1.8 2.3 1.8 3a1.8 1.8 0 0 1-3.6 0c0-.7.6-1.5 1.8-3z', WATER)],
  cart: [tube('M2.4 4h2.8l2.6 11.4h10.4', P.steelLight, 2.2), clay('M6.6 6.8h14.8l-1.8 7H8.2z', P.amber), line('M11 7.6l.4 5.4M14.2 7.6v5.4M17.4 7.6l-.4 5.4', P.wood, 1.2), clay(O(9.4, 19.2, 1.7), P.plumLight), clay(O(17, 19.2, 1.7), P.plumLight)],
  restroom: [line('M12 3v18', P.steel, 1.6), clay(O(6.4, 5.4, 2), P.cyan), clay(B(4, 8.6, 4.8, 7, 1.2), P.cyan), tube('M5.4 16v4.4M7.4 16v4.4', P.cyan, 1.6), clay(O(17.6, 5.4, 2), P.amber), clay('M16 8.6h3.2l2 7.4h-7.2z', P.amber), tube('M16.6 16.6v3.8M18.6 16.6v3.8', P.amber, 1.6)],
  laundry: [clay('M8.8 8.6C5 10.8 3 14 3.2 17.2c.2 2.8 1.8 4.2 4.4 4.2h8.8c2.6 0 4.2-1.4 4.4-4.2c.2-3.2-1.8-6.4-5.6-8.6z', P.clay), clay('M6.4 3.2c1.4 1.2 2.6 1.2 3.8.2c1.2 1 2.4 1 3.6 0c1.2 1 2.4 1 3.8-.2L15 7.8H9z', blend(P.clay, P.cream, 0.18)), clay(B(7.8, 6.8, 8.4, 2.6, 1.3), P.cream), line('M13.2 9.6l1.6 4.4', P.cream, 1.5), flat(O(15, 14.6, 1.3), P.amber), clay(B(6.2, 13.4, 4.6, 4.6, 0.8), P.cream)],
  washer: [clay(B(3.4, 2.6, 17.2, 18.8, 2.2), P.cream), line('M4 7.4h16', P.creamShade, 1.3), flat(O(6.6, 5, 0.9) + O(9.4, 5, 0.9), P.clay), flat(B(13, 4.2, 5, 1.7, 0.5), P.teal), clay(O(12, 14.2, 4.7), P.steel), flat(O(12, 14.2, 3.3), WATER), line('M9.4 14.4c1-.9 1.8-.9 2.6 0s1.6.9 2.6 0', '#ffffff', 1.2)],
  news: [clay('M17 8.6h4.6v9.4a2.4 2.4 0 0 1-2.4 2.4H17z', P.creamShade), clay('M2.4 4h15.2v16.4H4.8a2.4 2.4 0 0 1-2.4-2.4z', P.cream), flat(B(5, 6.4, 10, 2.6, 0.4), P.plum), flat(B(5, 11, 4.4, 4.6, 0.4), P.tealLight), line('M11.2 11.8H15M11.2 14.8H15M5.4 17.8H15', P.plumLight, 1.2)],
  slots: [clay(B(3.4, 3, 17.2, 5.2, 1.4), P.steelLight), clay(B(3.4, 9.4, 17.2, 5.2, 1.4), P.steel), clay(B(3.4, 15.8, 17.2, 5.2, 1.4), MAUVE), flat(O(6.8, 5.6, 1.1), P.mint), flat(O(6.8, 12, 1.1), P.amber), flat(O(6.8, 18.4, 1.1), P.cyan), line('M12 5.6h5.6M12 12h5.6M12 18.4h5.6', P.ink, 1.3)],
  trash: [clay('M5 7.6h14l-1 12.6a1.2 1.2 0 0 1-1.2 1.1H7.2A1.2 1.2 0 0 1 6 20.2z', P.steel), line('M9.2 11v7M12 11v7M14.8 11v7', P.plum, 1.4), tube('M9.2 5V3.6h5.6V5', P.steelLight, 1.8), clay(B(3, 5, 18, 3.2, 1), P.steelLight)],
  crown: [clay('M4.4 18L2.6 7.6l5.2 4L12 4.6l4.2 7l5.2-4L19.6 18z', P.amber), clay(B(4, 17.2, 16, 3.6, 0.9), P.room), flat(O(12, 14, 1.5), ROSE), flat(O(7.6, 14.6, 1) + O(16.4, 14.6, 1), P.cyan), clay(O(12, 4, 1.2), P.bulb)],
  soup: [line('M9 2.6c-1.2 1.5 1.2 2.5 0 4.2M14 2.6c-1.2 1.5 1.2 2.5 0 4.2', P.steelLight, 1.8), clay('M2.8 11h18.4c0 5-4 8.2-9.2 8.2S2.8 16 2.8 11z', P.clay), clay(E(12, 10.8, 9.2, 2.5), P.room), flat(O(8.6, 10.6, 0.9) + O(14.6, 11.2, 0.9), P.leafLight), clay(B(8.2, 18.8, 7.6, 2.4, 0.8), P.clayDark)],
  bed: [tube('M3.2 5v15.4M20.8 13v7.4', P.woodDark, 2.4), clay(B(3.4, 14.6, 17.2, 4, 0.8), P.wood), clay(B(4.8, 9.4, 6, 4.4, 1.6), P.cream), clay('M10 10.4h8.4a2.8 2.8 0 0 1 2.8 2.8v3H10z', DENIM)],
  coffee: [line('M8.2 2.4c-1.1 1.3 1.1 2.2 0 3.8M12.6 2.4c-1.1 1.3 1.1 2.2 0 3.8', P.steelLight, 1.7), tube('M16.4 11h1.8a2.7 2.7 0 0 1 0 5.4H16', P.cream, 2.2), clay('M3.6 8.6h13.2v6.4a5 5 0 0 1-5 5H8.6a5 5 0 0 1-5-5z', P.cream), flat('M4.2 9h12v1.8h-12z', P.woodDark), flat('M10.2 17c-1.7-1.1-2.5-2-2.5-3a1.3 1.3 0 0 1 2.5-.5a1.3 1.3 0 0 1 2.5.5c0 1-.8 1.9-2.5 3z', P.tealLight)],
  bench: [tube('M5 15.6v5M19 15.6v5M5.4 12V8.6M18.6 12V8.6', P.plumLight, 2.2), clay(B(2.4, 3.4, 19.2, 4.8, 1.3), P.woodLight), line('M3.4 5.8h17.2', P.wood, 1), clay(B(1.6, 12.4, 20.8, 3.8, 1.3), P.woodLight), tube('M2.8 12.2V10M21.2 12.2V10', P.plumLight, 2)],
  torch: [tube('M19.4 6.8l2.4-1.6M20 12h2.2M19.4 17.2l2.4 1.6', P.bulb, 2), clay(B(1.6, 8.8, 9, 6.4, 1.6), P.tealLight), clay(B(9.8, 6.4, 5.6, 11.2, 1.6), P.steelLight), clay(E(15.4, 12, 1.8, 5), P.bulb), flat(B(4.2, 10, 3, 1.8, 0.9), P.clay), line('M3.4 13.4h5', P.teal, 1)],
  gift: [clay(B(4, 11, 16, 10, 1.2), P.tealLight), clay(B(2.6, 7.2, 18.8, 4.6, 1), P.teal), flat('M10.4 7.2h3.2V21h-3.2z', P.amber), tube('M12 7c-1.8-4.2-6.4-4.6-6.4-2.2C5.6 6.6 9 7 12 7zM12 7c1.8-4.2 6.4-4.6 6.4-2.2C18.4 6.6 15 7 12 7z', P.amber, 1.9)],
  // ---------- faces ----------
  smile: face(P.leafLight, ...eyes(), cheeks, flat('M7.6 13.8h8.8a4.4 4.4 0 0 1-8.8 0z', P.ink)),
  neutral: face(P.bulb, ...eyes(10.4, 3.4, 1.4, 1.9), line('M8.4 15.8h7.2', P.ink, 1.9)),
  love: face(PINK, flat('M8.4 13c-1.9-1.3-2.7-2.3-2.7-3.5a1.5 1.5 0 0 1 2.7-.7a1.5 1.5 0 0 1 2.7.7c0 1.2-.8 2.2-2.7 3.5zM15.6 13c-1.9-1.3-2.7-2.3-2.7-3.5a1.5 1.5 0 0 1 2.7-.7a1.5 1.5 0 0 1 2.7.7c0 1.2-.8 2.2-2.7 3.5z', ROSE), flat('M8.2 15h7.6a3.8 3.4 0 0 1-7.6 0z', P.ink)),
  suspect: face(P.amber, ...eyes(11.4, 3.4, 1.250, 1.2), brows('M6.6 9.4l4-.4M13.4 7.4c1-1 2.6-1.2 4-.4'), mouth('M9 16.4l5.6-1.2')),
  angry: face(P.danger, ...eyes(11.8, 3.4, 1.2, 1.3), brows('M6.4 8.4l4 2M17.6 8.4l-4 2'), mouth('M8.6 17c1.8-1.9 5-1.9 6.8 0')),
  sleepy: [...face(blend(VIOLET, P.steelLight, 0.5), shut(12), open(16.4, 1.5, 1.4)), tube('M16 2.8h4.6L16 7.8h4.6', P.steelLight, 1.8)],
  upset: face(P.room, ...eyes(11.6, 3.4, 1.2, 1.4), brows('M6.6 9l3.8.8M17.4 9l-3.8.8'), mouth('M9 16.2c1-1 2-1 3 0s2 1 3 0')),
  sick: face(blend(P.leaf, P.amber, 0.25), shut(10.6), mouth('M7.6 16c.9-1.2 1.9-1.2 2.9 0s2 1.2 3 0s2-1.2 2.9 0'), flat(E(6.4, 13.6, 1.3, 0.9) + E(17.6, 13.6, 1.3, 0.9), P.leafDark)),
  gasp: face(P.bulb, ...eyes(10, 3.4, 1.4, 1.9), open(16, 1.9, 2.3), brows('M6.6 6.8c.8-.8 1.9-.9 2.9-.4M17.4 6.8c-.8-.8-1.9-.9-2.9-.4')),
  blush: face(P.bulb, ...eyes(10, 3.4, 1.6, 2), flat(E(6.4, 13.8, 2, 1.3) + E(17.6, 13.8, 2, 1.3), PINK), mouth('M10.6 16.2h2.8')),
  bored: face(P.creamShade, flat('M6.8 10.4h3.6a1.8 1.9 0 0 1-3.6 0zM13.6 10.4h3.6a1.8 1.9 0 0 1-3.6 0z', P.ink), brows('M6.2 9.8h4.8M13 9.8h4.8'), mouth('M8.6 16.8l6.8-1.4')),
  worried: face(blend(P.glass, P.cream, 0.3), ...eyes(11), brows('M6.6 8.8l3.4-1.8M17.4 8.8L14 7'), mouth('M9 16.6c1.6-1.6 4.4-1.6 6 0')),
  scared: face(blend(P.glass, VIOLET, 0.18), ...eyes(10.2, 3.4, 1.5, 2), flat('M8.6 18a3.4 3.6 0 0 1 6.8 0z', P.ink), brows('M6.2 7.2l3-1.6M17.8 7.2l-3-1.6')),
  sweat: [...face(P.bulb, ...eyes(10.4), clay(B(7.8, 14.2, 8.4, 3.2, 1.4), P.cream), line('M10.4 14v3.6M13.6 14v3.6', P.ink, 0.9)), clay('M19 2.4c1.6 2 2.4 3.2 2.4 4.3a2.4 2.4 0 0 1-4.8 0c0-1.1.8-2.3 2.4-4.3z', WATER)],
  cool: face(P.amber, flat('M4.4 8.8h15.2l-.9 3.9a1.8 1.8 0 0 1-1.7 1.3h-2a1.8 1.8 0 0 1-1.7-1.3L12.7 11h-1.4l-.6 1.7A1.8 1.8 0 0 1 9 14H7a1.8 1.8 0 0 1-1.7-1.3z', P.ink), line('M6.6 10.2l1.8 2M14.4 10.2l1.8 2', P.cyan, 1.2), mouth('M9.2 16.8c1.9 1.3 4 1 5.6-.5')),
  oops: [...face(P.bulb, ...eyes(8.8, 3.4, 1.5, 2), brows('M6.6 5.4c.8-.8 1.9-.9 2.9-.4M17.4 5.4c-.8-.8-1.9-.9-2.9-.4')), clay('M7 14.6a1.4 1.4 0 0 1 1.4-1.4h7.6a1.7 1.7 0 0 1 1.7 1.7v3.5a3.6 3.6 0 0 1-3.6 3.6h-2.7a4.4 4.4 0 0 1-4.4-4.4z', P.woodLight), line('M10.6 13.8v3.6M13.2 13.8v3.6M15.6 13.8v3', P.woodDark, 1.1)],
  eyeroll: face(P.creamShade, clay(O(8.4, 10.6, 1.9), P.cream), clay(O(15.6, 10.6, 1.9), P.cream), flat(O(8.9, 9.5, 1) + O(16.1, 9.5, 1), P.ink), mouth('M9 16.8h6')),
  deaf: [...face(P.bulb, shut(10.8), open(16.2, 1.7, 1.5)), clay('M1.6 21V11.6a1.3 1.3 0 0 1 2.2-.9V9a1.2 1.2 0 0 1 2.3 0v6.2c0 2.4-.8 3.8-1.5 5.8z', P.woodLight), clay('M22.4 21V11.6a1.3 1.3 0 0 0-2.2-.9V9a1.2 1.2 0 0 0-2.3 0v6.2c0 2.4.8 3.8 1.5 5.8z', P.woodLight)],
  noface: [...face(P.steelLight, flat(E(8.6, 10.6, 1.2, 1.6) + E(15.4, 10.6, 1.2, 1.6), P.steel), line('M9.4 15.6h5.2', P.steel, 1.6)), line('M4.4 13.6h6.6M12.8 7.4h6.4M9 18.2h7', P.cyan, 1.5)],
  // ---------- hacks, mods, implants, finds ----------
  pen: [clay('M4 16.4L15.8 4.6l3.6 3.6L7.6 20l-4.6 1z', P.amber), clay('M14.2 6.2l2.2-2.2a1.4 1.4 0 0 1 2 0l1.6 1.6a1.4 1.4 0 0 1 0 2l-2.2 2.2z', P.clay), flat('M4 16.6L7.4 20L3 21z', P.cream)],
  mask: [clay('M2.6 5.4c6 1.6 12.8 1.6 18.8 0v6.2c0 5.2-4 9-9.4 9s-9.4-3.8-9.4-9z', ROSE), flat('M12 6.6v14c-4.8-.2-8-3.8-8-9V6.2c2.6.4 5.2.5 8 .4z', PINK), flat('M5.8 10.2c1.5-1.2 3.2-1 4.4.6c-1.5 1.2-3.2 1-4.4-.6zM18.2 10.2c-1.5-1.2-3.2-1-4.4.6c1.5 1.2 3.2 1 4.4-.6z', P.ink), mouth('M8.4 15c1.9 2.2 5.3 2.2 7.2 0')],
  blackout: [clay('M12 2.6a7 7 0 0 0-4.2 12.6c.6.5 1 1.2 1 2h6.4c0-.8.4-1.5 1-2A7 7 0 0 0 12 2.6z', P.steelLight), flat('M12 3.6v13h2.6c.1-.9.6-1.6 1.2-2.1A6.2 6.2 0 0 0 12 3.6z', P.steel), clay(B(8.8, 17.6, 6.4, 4, 1), P.woodLight), tube('M4.6 18.6L19.4 4', P.clay, 1.9)],
  dark: [...disc(blend(VIOLET, P.plumLight, 0.35)), flat('M12 3.2a8.8 8.8 0 0 1 0 17.6a11.5 11.5 0 0 0 0-17.6z', P.steelLight), flat(O(8, 9, 0.8) + O(6.8, 13.6, 0.7), P.bulb)],
  smoke: [clay(O(17.6, 14.6, 3.8), P.steel), clay(CLOUD, P.steelLight), gloss('M7.6 10c.8-2 2-3 3.8-3.2', 1.5), line('M8 15.6c1.2.8 2.6.8 3.8 0', P.steel, 1.4)],
  wind: [tube('M2.8 9h10.6a2.9 2.9 0 1 0-2.8-3.6M2.8 13.2h15.4a2.9 2.9 0 1 1-2.8 3.6M4.8 17.4h6', blend(P.cyan, P.cream, 0.4), 2.3)],
  signal: [clay(B(2.4, 15.6, 3.4, 5.4), P.tealLight), clay(B(7.7, 12, 3.4, 9), P.tealLight), clay(B(13, 7.8, 3.4, 13.2), P.cyan), clay(B(18.3, 3.4, 3.4, 17.6), P.cyan)],
  jammer: [tube('M5.6 3.6a6 6 0 0 0 0 7.6M18.4 3.6a6 6 0 0 1 0 7.6', P.cyan, 1.8), tube('M12 11V5.4', P.steelLight, 2), clay(O(12, 5, 1.8), P.clay), clay(B(4.6, 11.4, 14.8, 9.8, 1.8), MAUVE), flat(O(8.6, 16.4, 1.7), P.cream), line('M12.8 14.8h4M12.8 18h4', P.amber, 1.4)],
  lunch: [clay(B(8.6, 2.4, 6.8, 4, 1), P.clay), clay('M7 8.6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z', P.cream), flat('M7 11h10v6.4H7z', P.leaf), line('M12 12.2v4M10 14.2h4', P.cream, 1.5)],
  burner: [clay(B(6, 2.4, 12, 19.2, 2.6), MAUVE), clay(B(8, 5.2, 8, 10.6, 0.8), P.cyan), flat(B(9.6, 7, 4.8, 1.6, 0.4) + B(9.6, 10, 3.2, 1.6, 0.4), P.ink), flat(O(12, 18.6, 1.2), P.cream), gloss('M13.4 13.8l1.6-2')],
  bag: [tube('M8.8 5.6L9.4 3.2h5.2L15.2 5.6', P.wood, 2), clay('M5 11a7 6.4 0 0 1 14 0v8.4a1.8 1.8 0 0 1-1.8 1.8H6.8A1.8 1.8 0 0 1 5 19.4z', P.tealLight), line('M12 5.4v5', P.teal, 1.3), clay(B(7.4, 12.8, 9.2, 6, 1.2), P.cream), line('M7.8 15h8.4', P.creamShade, 1.3), clay(B(10.8, 14, 2.4, 2.6, 0.5), P.clay)],
  jeans: [clay('M5.4 3.2h13.2l1.4 17.6h-5.8L12 10.6l-2.2 10.2H4z', DENIM), flat('M5.2 3.2h13.6l.2 2.8H5z', blend(DENIM, P.ink, 0.35)), flat(B(10.9, 3.6, 2.2, 2, 0.4), P.amber)],
  chip: [tube('M9 2.6v3M15 2.6v3M9 18.4v3M15 18.4v3M2.6 9h3M2.6 15h3M18.4 9h3M18.4 15h3', P.amber, 1.7), clay(B(5.4, 5.4, 13.2, 13.2, 1.8), P.tealLight), clay(B(8.8, 8.8, 6.4, 6.4, 0.9), P.cream), flat(O(12, 12, 1.4), ROSE)],
  brain: [clay('M11.6 4.4a3.4 3.4 0 0 0-5.8 1.8a3.6 3.6 0 0 0-2.6 5.4a3.8 3.8 0 0 0 2 6.2a3.6 3.6 0 0 0 6.4 1.6z', PINK), clay('M12.4 4.4a3.4 3.4 0 0 1 5.8 1.8a3.6 3.6 0 0 1 2.6 5.4a3.8 3.8 0 0 1-2 6.2a3.6 3.6 0 0 1-6.4 1.6z', PINK), line('M6.4 9.6c1.4-.6 2.6 0 3 1.2M6.6 14.6c1.2.6 2.4.2 3-.8M17.6 9.6c-1.4-.6-2.6 0-3 1.2M17.4 14.6c-1.2.6-2.4.2-3-.8', blend(ROSE, P.ink, 0.35), 1.4)],
  shoe: [clay('M2.8 7.4c1.6.8 3 .6 4.2-.8l5.2 4.6l5.6 1.4a4 4 0 0 1 3.4 4v.8H2.8z', P.cyan), line('M9.6 11.4l1.4-1.6M12 13l1.2-1.6', P.cream, 1.5), flat('M2.8 9.4c1.4 1 2.2 3 2 6.4h-2z', ROSE), clay(B(2.2, 16.4, 19.8, 3.4, 1.5), P.cream)],
  ticket: [clay('M2.6 6.6h18.8v3.6a2 2 0 0 0 0 3.8v3.6H2.6V14a2 2 0 0 0 0-3.8z', P.amber), line('M15.6 7.4v1.6M15.6 11.2v1.6M15.6 15v1.6', P.wood, 1.5), flat('M9 8.4l1.1 2.3l2.5.3l-1.8 1.7l.5 2.5L9 14l-2.3 1.2l.5-2.5L5.4 11l2.5-.3z', P.clay)],
  card: [clay(B(2.4, 5, 19.2, 14.4, 2), P.steelLight), flat('M2.6 7.4h18.8v2.4H2.6z', P.clay), clay(B(5, 11.6, 5, 5.6, 0.7), P.cream), flat(O(7.5, 13.4, 1.1) + 'M5.6 17c0-2.6 3.8-2.6 3.8 0z', P.plum), line('M12.6 12.8h6M12.6 15.8h4', P.plumLight, 1.4)],
  terminal: [clay(B(3.4, 2.6, 17.2, 18.8, 2), P.tealLight), clay(B(6, 5.2, 12, 7, 0.9), P.ink), line('M8 7.2l1.7 1.5L8 10.2M11.6 10.2h3.6', P.mint, 1.4), flat(O(7.6, 15.6, 1) + O(10.8, 15.6, 1) + O(7.6, 18.6, 1) + O(10.8, 18.6, 1), P.cream), tube('M15.8 15.2v3.4', P.amber, 2)],
  eagle: [clay('M4 9.6C4.4 5.4 8 3 12.2 3.2C17 3.4 20 6.8 20 11c0 4-2.4 8.4-6.4 10H5.6c1.6-2 2.4-4 2-6z', P.cream), clay('M8.2 10.4c-2.8-.6-5 .6-6 3.4c.6 1 1.4 1.4 2.4 1.2c1.2-.2 2.8-.4 4.2.2z', P.amber), flat(O(11.4, 9.4, 1.5), P.ink), brows('M8.6 6.8l4.8 1'), flat('M13.6 21c2-2.6 2.6-5.4 1.6-8.4c2.6 1.4 3.4 4 2 6.6z', P.wood)],
  owl: [clay('M4.6 3.2l3.8 2.4h7.2l3.8-2.4v10.6a7.4 7.4 0 0 1-14.8 0z', P.wood), clay(O(8.6, 10.6, 2.9), P.cream), clay(O(15.4, 10.6, 2.9), P.cream), flat(O(8.9, 10.6, 1.5) + O(15.1, 10.6, 1.5), P.ink), flat('M12 12.2l1.5 2.2L12 16.2l-1.5-1.8z', P.amber), line('M8.8 18c.7.6 1.5.6 2.2 0M13 18c.7.6 1.5.6 2.2 0', P.creamShade, 1.2)],
  trail: [clay('M6 5.4L3 8.6l.6 6.4l3.2.4z', P.woodDark), clay('M18 5.4l3 3.2l-.6 6.4l-3.2.4z', P.woodDark), clay('M12 3.2c4 0 6.2 2.6 6.2 6.4c0 2-.4 3.4-1.2 4.8c-.2 4-2 6.6-5 6.6s-4.8-2.6-5-6.6c-.8-1.4-1.2-2.8-1.2-4.8c0-3.8 2.2-6.4 6.2-6.4z', P.woodLight), clay(E(12, 16.4, 3.7, 3.4), P.cream), flat(E(12, 14.8, 1.9, 1.4), P.ink), ...eyes(9.8, 2.9, 1, 1.3)],
  radio: [tube('M7.6 8V2.8', P.steelLight, 1.8), clay(B(4.6, 6.6, 14.8, 14.8, 2), MAUVE), clay(B(7, 9, 10, 4.2, 0.7), P.mint), line('M8.6 11.2h1.2l.8-1l1.2 2l1-1h2.4', P.ink, 1.1), line('M7.6 15.8h6M7.6 18.4h6', P.steelLight, 1.4), flat(O(16.4, 17, 1.3), P.amber)],
  bolt: [clay(BOLT, P.amber), gloss('M12 5.6l-4 5.4')],
  burst: [clay('M12 1.8l2.4 5l5-2.4l-1.8 5.2l4.8 2.4l-4.8 2.4l1.8 5.2l-5-2.4l-2.4 5l-2.4-5l-5 2.4l1.8-5.2L1.6 12l4.8-2.4L4.6 4.4l5 2.4z', P.room), clay('M12 7.4l1.4 3.2l3.2 1.4l-3.2 1.4L12 16.6l-1.4-3.2L7.4 12l3.2-1.4z', P.bulb)],
  vibrate: [tube('M4 7.4l-1.6 2.3l1.6 2.3l-1.6 2.3l1.6 2.3M20 7.4l1.6 2.3l-1.6 2.3l1.6 2.3l-1.6 2.3', P.amber, 1.7), clay(B(7, 3, 10, 18, 2), MAUVE), clay(B(8.8, 5.4, 6.4, 10.6, 0.7), P.glass), flat(O(12, 18.7, 1), P.cream)],
  syringe: [tube('M3 21l3.4-3.4', P.steelLight, 1.5), clay('M5.8 15.4L14 7.2l2.8 2.8l-8.2 8.2H5.8z', P.glass), flat('M6.4 15.8l4.2-4.2l2.8 2.8l-3.2 3.2H6.4z', P.mint), tube('M12.8 5.8l5.4 5.4', P.steelLight, 2.2), tube('M16.6 7.4l2.6-2.6M17.2 2.8l4 4', P.cream, 2.2)],
  can: [clay('M6.4 5.4h11.2v13.2H6.4z', P.clay), flat('M6 9h12v6H6z', P.cream), flat(E(12, 12, 2.2, 1.7), P.leaf), clay(B(5.6, 3, 12.8, 3.2, 1.2), P.steelLight), clay(B(5.6, 17.8, 12.8, 3.2, 1.2), P.steelLight)],
  drink: [tube('M12.6 7l1.4-4.6h3.4', P.clay, 1.8), clay('M6 8.6h12l-1.4 11.2a1.6 1.6 0 0 1-1.6 1.4H9a1.6 1.6 0 0 1-1.6-1.4z', P.amber), flat('M6.7 12h10.6l-.5 4H7.2z', P.cream), clay(B(4.6, 6.2, 14.8, 3, 1.1), P.cream)],
  pill: [clay('M4.8 12.8l8-8a4.5 4.5 0 0 1 6.4 6.4l-8 8a4.5 4.5 0 0 1-6.4-6.4z', P.cream), flat('M8.8 8.8l4-4a4.5 4.5 0 0 1 6.4 6.4l-4 4z', ROSE), gloss('M13.8 6.6c.8-.6 1.8-.6 2.6-.2', 1.3), gloss('M6.4 14.6l3-3', 1.3)],
  ice: [clay('M12 2.6l8.4 4.6v9.6L12 21.4l-8.4-4.6V7.2z', blend(P.glass, '#ffffff', 0.25)), flat('M12 3.8l6.8 3.8L12 11.4L5.2 7.6z', '#e8f8ff'), flat('M12 12.6v7.6l-7.2-4V8.6z', P.glass), gloss('M14.4 14.8l3.6-2'), gloss('M14.4 17.6l2-1.1')],
  tape: [clay(B(2.2, 4.8, 19.6, 14.4, 2), MAUVE), clay(B(4.6, 7, 14.8, 6.6, 1), P.amber), flat(O(8.2, 10.3, 1.9) + O(15.8, 10.3, 1.9), P.ink), flat(O(8.2, 10.3, 0.8) + O(15.8, 10.3, 0.8), P.cream), flat('M7.4 19l1.2-3.2h6.8l1.2 3.2z', P.steel)],
  clover: [tube('M12.4 12.4c.4 3.4 1.8 6 4.2 8.6', P.leafDark, 2.2), clay(O(8.2, 7.4, 3.7), P.leaf), clay(O(15.8, 7.4, 3.7), P.leaf), clay(O(8.2, 14.4, 3.7), P.leaf), clay(O(15.8, 14.4, 3.7), P.leaf), flat(O(12, 10.9, 2.7), P.leaf), line('M8.4 7.6l7.2 6.6M15.6 7.6l-7.2 6.6', P.leafLight, 1.4)],
  gem: [clay('M12 2.2L20.6 12L12 21.8L3.4 12z', ROSE), flat('M12 3.4V12H4.6z', blend(ROSE, '#ffffff', 0.55)), flat('M12 3.4V12h7.4z', PINK), flat('M12 12h7.4L12 20.6z', blend(ROSE, P.ink, 0.28))],
  diamond: [clay('M6.4 4h11.2l4 5.6L12 20.8L2.4 9.6z', P.cyan), flat('M6.4 4L8.4 9.6H2.4zM17.6 4l-2 5.6h6z', blend(P.cyan, '#ffffff', 0.35)), flat('M8.4 9.6L12 4l3.6 5.6z', blend(P.cyan, '#ffffff', 0.7)), line('M8.4 9.6L12 20l3.6-10.4', blend(P.cyan, P.ink, 0.25), 1)],
  ghost: [clay(GHOST, P.cream), flat(E(9.2, 10.6, 1.3, 1.8) + E(14.8, 10.6, 1.3, 1.8), P.ink), flat(E(12, 14.8, 1.3, 1.1), P.ink), cheeks],
  hug: [clay(O(7.8, 6.8, 2.9), SKIN), clay(O(16.2, 6.8, 2.9), blend(P.wood, P.woodLight, 0.4)), clay('M2.8 20.6v-4.8a5 5 0 0 1 10 0v4.8z', P.tealLight), clay('M11.2 20.6v-4.8a5 5 0 0 1 10 0v4.8z', P.clay), tube('M6 15.8c2.8 2 6 2 9 .4', P.tealLight, 2.3)],
  thermo: [clay('M9.4 5.4a2.6 2.6 0 0 1 5.2 0v8a4.7 4.7 0 1 1-5.2 0z', P.cream), flat(O(12, 17, 2.9), P.clay), line('M12 15.6V7.4', P.clay, 2), line('M17.6 6h2.6M17.6 9h1.8M17.6 12h2.6', P.steelLight, 1.5)],
  lungs: [tube('M12 2.8v7.4M12 9.4l-3 3M12 9.4l3 3', P.steelLight, 2.2), clay('M9.6 7.6c-3.4.4-6.8 6.4-6.6 11.4c.2 2.2 2 2.4 3.8 1.4c1.8-.9 3.2-1.8 3.2-4z', PINK), clay('M14.4 7.6c3.4.4 6.8 6.4 6.6 11.4c-.2 2.2-2 2.4-3.8 1.4c-1.8-.9-3.2-1.8-3.2-4z', PINK), line('M7.6 12.4l-1.8 4M16.4 12.4l1.8 4', P.cyan, 1.5)],
  camel: [tube('M7.6 15v5.6M15 15v5.6', P.wood, 2.3), clay('M3.6 16.2c-.4-4.2.8-6 2.6-6.2c1-4.4 3.8-4.4 5-.6c1.4-3.8 4-3.4 4.6.8l1.2.8c1-.6 1.2-2.4 1-5.2c.4-2 3.4-2.2 4.4-.2v1.8h-2c.4 5-1.4 8.8-4.8 8.8z', P.woodLight), flat(O(19.4, 6, 0.7), P.ink), clay(B(7.8, 9.6, 6, 3, 1), P.clay)],
  butter: [clay('M2.6 12.6L8 8h13.4v6L16 18.6H2.6z', P.amber), flat('M3.6 12.4L8.4 8.6h12L16 12.4z', P.bulb), line('M16 13v5', P.room, 1.2), clay(B(1.6, 18, 20.8, 2.8, 1.2), P.cream)],
  blood: [clay(DROP, P.clay), gloss('M8.4 14.8c.1 1.7 1 2.8 2.6 3.2', 1.5), line('M12.6 10.8v5M10.1 13.3h5', P.cream, 1.7)],
  ear: [clay('M6 10.4A6.6 6.6 0 0 1 19 9.6c.2 3-1.4 4.4-2.8 6c-1 1.3-.6 5.6-4.4 5.6c-2.4 0-3.6-1.6-3.6-3.4', SKIN), line('M9.2 10.4c0-4 6.6-4.2 6.6-.4c0 2.8-3 2.6-3 5', P.wood, 1.7), tube('M2.4 7.6c-.5 1.9-.5 3.9 0 5.8', P.cyan, 1.7)],
  care: [clay('M12 11.4C8.4 9 6.8 7.2 6.8 5.2a2.7 2.7 0 0 1 5.2-1a2.7 2.7 0 0 1 5.2 1c0 2-1.6 3.8-5.2 6.2z', ROSE), clay('M2.6 11.6a1.5 1.5 0 0 1 2.8-.4l2 3.4l3.4 1.6v5H7.6C4.4 19.4 2.8 16 2.6 11.6zM21.4 11.6a1.5 1.5 0 0 0-2.8-.4l-2 3.4l-3.4 1.6v5h3.2c3.2-1.8 4.8-5.2 5-9.6z', SKIN)],
  // A second heart: a small one beating beside yours, its wires plugged in.
  heart2: [tube('M7.6 7.6V3.4M11.6 7V2.8', P.steelLight, 1.8), clay('M9.6 20.4C5 17 2.8 14.3 2.8 11.4A3.7 3.7 0 0 1 9.6 9.6a3.7 3.7 0 0 1 6.8 1.8C16.4 14.3 14.2 17 9.6 20.4z', P.clay), gloss('M5.4 11.6c.1-1 .6-1.7 1.5-1.9', 1.4), clay('M17.2 13.4c-2.5-1.9-3.7-3.3-3.7-4.9a2 2 0 0 1 3.7-1a2 2 0 0 1 3.7 1c0 1.6-1.2 3-3.7 4.9z', PINK)],
  headset: [tube('M4.8 13.4V12a7.2 7.2 0 0 1 14.4 0v1.4', P.steelLight, 2.4), tube('M18.8 18.6c-.4 1.8-2.2 2.4-4.6 2.4', P.steel, 1.7), clay(B(2.6, 12.2, 5, 7.6, 1.8), P.tealLight), clay(B(16.4, 12.2, 5, 7.6, 1.8), P.tealLight), clay(O(13, 20.8, 1.5), P.amber)],
  // A raised barrier: the way is open (gatecrash.exe).
  opengate: [tube('M3.4 21h17.2', P.plumLight, 2), tube('M8 13.4L20.2 4', P.cream, 5), line('M11.2 8.4l2.6 3.4M15.4 5.2l2.6 3.4', P.teal, 2.6), clay(B(3, 10, 7.6, 10.6, 1.8), P.steel), clay(O(6.8, 14, 2.3), P.mint)],
  mesh: [clay(SHIRT, P.steelLight), line('M8 12.6h8M8 15.4h8M8 18.2h8M10.4 9.6v10M13.6 9.6v10', P.tealDark, 1.1), line('M5.2 7.6l1.6 2.6M18.8 7.6l-1.6 2.6', P.cyan, 1.3)],
  heart: [clay(HEART, PINK), gloss('M6.2 9.6c.1-1.2.8-2 1.9-2.2', 1.5)],
  magnet: [clay('M3.4 4h5.2v8.4a3.4 3.4 0 0 0 6.8 0V4h5.2v8.4a8.6 8.6 0 0 1-17.2 0z', P.clay), flat('M3.2 3.8h5.6v4.2H3.2zM15.2 3.8h5.6v4.2h-5.6z', P.steelLight), gloss('M5.4 12.6c.2 2 1.2 3.4 2.8 4.4', 1.4)],
  fire: [clay('M12.4 1.8c.6 3.6 6.8 6 6.8 12a7.2 7.2 0 0 1-14.4 0c0-3 1.6-4.8 3-6.6c.6 1.2 1.2 1.8 2.2 2.2c-.2-3 .6-5.6 2.4-7.6z', P.room), clay('M12.2 11c.4 1.8 3 2.8 3 5.4a3.2 3.2 0 0 1-6.4 0c0-2.2 2.2-3 3.4-5.4z', P.bulb)],
  coin: [clay(O(12, 12, 9), P.amber), line(O(12, 12, 6.3), P.room, 1.3), clay('M12 7.6L15.6 12L12 16.4L8.4 12z', P.bulb)],
  swirl: [clay(O(12, 12, 9.2), VIOLET), line('M12.2 12.2c.2-1.4 2.4-1 2.4.8c0 2.2-2.6 3.2-4.6 2.2c-2.6-1.4-2.6-5-.6-7c2.6-2.4 6.8-1.6 8.2 1.2c1.6 3.4-.2 7.4-3.6 8.8', P.cyan, 1.8)],
  shake: [clay('M1.8 7.6l4.6-1.8l3.2 1.4l-2.2 8.6l-5.6-2z', P.tealLight), clay('M22.2 7.6l-4.6-1.8l-4 1.4l3.4 8.4l5.2-1.8z', P.clay), clay('M7.2 7.8l4-.8l6.2 1.6l.6 5.8l-5 4.2a1.8 1.8 0 0 1-2.2.2l-4.6-4z', SKIN), line('M11.2 8l-1.8 3.6c1.4 1 2.8.4 3.8-1l4 3.8M10.8 15.2l1.6 1.4M12.8 13.6l2 1.7', P.wood, 1.2)],
  locate: [tube('M16.2 16.2l4.4 4.4', P.woodLight, 3.2), clay(O(10.4, 10.4, 7.6), MAUVE), flat(O(10.4, 10.4, 5.8), P.ink), clay('M10.4 5.8l3.4 2.6l-.8 4.2l-2.6 2.6l-2.6-2.6l-.8-4.2z', P.cyan), flat('M10.4 6.8l2.6 2l-2.6 1.4l-2.6-1.4z', '#ffffff')],
  jaws: [clay('M2 8.8h2.6V5.6L9 12l-4.4 6.4v-3.2H2z', P.danger), clay('M22 8.8h-2.6V5.6L15 12l4.4 6.4v-3.2H22z', P.danger), clay(O(12, 9.6, 1.9), P.cream), clay('M9.9 17.6v-2.4a2.1 2.1 0 0 1 4.2 0v2.4z', P.cream)],
  resize: [clay(B(2.6, 4, 18.8, 16, 2), P.cream), tube('M7 12h10M9 9.2L6.2 12L9 14.8M15 9.2l2.8 2.8l-2.8 2.8', P.tealLight, 1.9)],
  // ---------- roofs, street, crew ----------
  ladder: [tube('M8 7.4h8M8 11.6h8M8 15.8h8', P.woodLight, 2), tube('M7 2.8v18.4M17 2.8v18.4', P.amber, 2.4)],
  drone: [tube('M5 7.4v2.2l3.6 2M19 7.4v2.2l-3.6 2', P.steel, 2), clay(B(1.8, 4.6, 6.6, 2.2, 1.1), P.cyan), clay(B(15.6, 4.6, 6.6, 2.2, 1.1), P.cyan), tube('M8.6 17l-1.6 3.4M15.4 17l1.6 3.4', P.steel, 1.8), clay(E(12, 12.8, 5.6, 4.6), P.steelLight), clay(O(12, 13, 2.5), P.plum), flat(O(12, 13, 1.4), P.danger)],
  scout: [tube('M6 6l12 12M18 6L6 18', P.steel, 2.4), clay(O(5.2, 5.2, 3.7), P.tealLight), clay(O(18.8, 5.2, 3.7), P.tealLight), clay(O(5.2, 18.8, 3.7), P.tealLight), clay(O(18.8, 18.8, 3.7), P.tealLight), flat(O(5.2, 5.2, 1.2) + O(18.8, 5.2, 1.2) + O(5.2, 18.8, 1.2) + O(18.8, 18.8, 1.2), P.ink), clay(B(7.6, 7.6, 8.8, 8.8, 2.8), P.cream), clay(O(12, 12, 2.7), P.plum), flat(O(12, 12, 1.5), P.cyan)],
  zip: [tube('M1.8 3l20.4 5', P.steelLight, 2), clay(O(8, 4.6, 2), P.amber), tube('M8.4 6.8l2.6 5.4', VIOLET, 2.4), tube('M12.4 17l3 1.6l3.4-.6M11.4 17.4l1.8 3.4l3.4.4', P.plumLight, 2.6), clay('M9.4 11.8l3.8-.8l1.4 5.6l-4 1z', VIOLET), clay(O(15.4, 10.4, 2.7), SKIN), flat('M12.7 10a2.7 2.7 0 0 1 5.4-.4z', P.woodDark)],
  skylight: [clay(B(2.8, 5, 18.4, 16, 1.6), P.cream), clay(B(5.6, 7.8, 12.8, 10.4, 0.6), P.room), clay('M5.6 7.8h5.8v10.4H5.6z', P.glass), clay('M13.6 6.2l7.2-3.6v11l-7.2 4.2z', P.glass), gloss('M7.4 12.2l2.2-2.4M15.6 11l3-3.2')],
  barrel: [clay('M6 3.8h12c1.4 5.4 1.4 11 0 16.4H6c-1.4-5.4-1.4-11 0-16.4z', DENIM), line('M5.4 8.6h13.2M5.4 15.4h13.2', P.steelLight, 1.7), clay(E(12, 4.2, 6, 1.7), WATER), gloss('M8.2 10.4v3', 1.3)],
  leaf: [clay('M4 20C3.4 10.6 9.4 4.4 20.4 3.6C20.4 14 14 20.6 4 20z', P.leafLight), line('M4.6 19.4L14.8 9.2M8.8 15.2v-3.6M12 12h3.8', P.leaf, 1.5)],
  lettuce: [clay('M12 21.4c-4.8 0-9.4-2.8-9.4-7.2c0-2.2.8-3.4 1.8-4c-.2-2.6 1.6-4.6 3.8-4.6c1-2 2.4-2.8 3.8-2.8s2.8.8 3.8 2.8c2.2 0 4 2 3.8 4.6c1 .6 1.8 1.8 1.8 4c0 4.4-4.6 7.2-9.4 7.2z', P.leaf), clay('M6.2 11.6c2.2-.6 4.6.8 5.8 3.2c1.2-2.4 3.6-3.8 5.8-3.2c1 4.6-1.8 8.4-5.8 8.4s-6.8-3.8-5.8-8.4z', P.leafLight), line('M12 15v3.6M8.6 13.8c.4 1.8 1.2 3 2.2 3.8M15.4 13.8c-.4 1.8-1.2 3-2.2 3.8', P.leaf, 1.2), line('M8.6 8.2c1 .2 1.8.8 2.2 1.8M15.4 8.2c-1 .2-1.8.8-2.2 1.8', P.leafLight, 1.4)],
  lizard: [tube('M8 8.4L4.6 6.6M15.8 8.4l3.6-1.8M8.2 13.4l-3.6 1.8M15.6 13.4l3.6 1.8', P.leaf, 2), tube('M12 14c.4 3 .4 5.4-1.4 6.6c-1.4.9-3 .5-3.6-.6', P.leaf, 2.4), clay('M12 2.6c2.2 0 3.6 1.6 3.2 3.4c.8 3 .6 6.6-1.2 9.2h-4C8.2 12.6 8 9 8.8 6C8.4 4.2 9.8 2.6 12 2.6z', P.leafLight), flat(O(10.3, 5.3, 0.8) + O(13.7, 5.3, 0.8), P.ink), line('M12 8.6v4.6', P.leaf, 1.6)],
  glove: [clay('M6.6 12V6a1.5 1.5 0 0 1 3 0V4a1.5 1.5 0 0 1 3 0V4.6a1.5 1.5 0 0 1 3 0v2a1.4 1.4 0 0 1 2.9 0V14l-1.7 4.2H8.6L3 12.6a1.5 1.5 0 0 1 2.3-1.9z', P.steelLight), line('M9.6 7v4.6M12.6 5v6.4M15.6 7v4.4', P.ink, 1.1), line('M8.1 6.2v1.2M11.1 4.2v1.2M14.1 4.8V6M17 7v1.2', P.cyan, 1.7), clay(B(7.8, 17.4, 9.8, 3.8, 1.2), P.teal)],
  bird: [tube('M10.4 18v3M13.4 18v3', P.room, 1.5), clay('M2.4 15.8l4.2-3.4c.4-3.4 2.6-4.8 5.2-5a3.8 3.8 0 0 1 7.2-.4c.6 1.4.4 2.8.2 4.2c-.6 4.4-3.4 7.4-7.6 7.4c-3 0-5-1-6-2.6z', P.steelLight), clay('M7 12.8c2.6-1.4 5.4-1 7 .8c-1.4 2.4-4.6 3.2-7.6 1.8z', P.steel), flat('M13.6 10.4c1.6 1 3.8 1 5.6.2v1.6c-1.8.8-4.2.7-5.8-.2z', P.tealLight), flat(O(16.4, 7.2, 0.9), P.ink), clay('M19.6 7l2.4 1l-2.2.8z', P.amber)],
  bubbles: [clay(O(9, 13.8, 6), blend(P.glass, P.cyan, 0.3)), clay(O(17.4, 7.4, 3.7), blend(P.glass, PINK, 0.4)), clay(O(18.4, 17.6, 2.2), P.glass), gloss('M5.6 12.8c.4-1.4 1.2-2.3 2.5-2.7', 1.5), gloss('M15.6 6.9c.3-.7.8-1.1 1.5-1.3', 1.2)],
  search: [tube('M15.4 15.4l5 5', P.woodLight, 3.2), clay(O(10, 10, 7), P.plumLight), clay(O(10, 10, 4.6), P.glass), gloss('M7.6 9.4c.3-1.2 1-1.9 2.1-2.1', 1.4)],
  puzzle: [clay('M4 8h4.4c-1-3.6 5-3.6 4 0H17v4.2c3.6-1 3.6 5 0 4V21H4z', P.leafLight), gloss('M6 10h2.6')],
  scales: [tube('M12 4v15M4.6 7h14.8', P.woodLight, 2.2), line('M5.4 8L3 14M5.4 8l2.4 6M18.6 8l-2.4 6M18.6 8l2.4 6', P.steelLight, 1.1), clay('M2 13.6h6.8a3.4 3 0 0 1-6.8 0z', P.amber), clay('M15.2 13.6H22a3.4 3 0 0 1-6.8 0z', P.amber), clay(B(7.4, 18.6, 9.2, 2.8, 1), P.wood), clay(O(12, 4, 1.6), P.amber)],
  dice: [clay(B(3.4, 3.4, 17.2, 17.2, 3.6), P.cream), flat(O(8, 8, 1.6) + O(16, 8, 1.6) + O(12, 12, 1.6) + O(8, 16, 1.6) + O(16, 16, 1.6), P.clay)],
  nogo: [clay(O(12, 12, 9.2), P.clay), flat(B(6, 9.9, 12, 4.2, 1.2), P.cream), gloss('M6.3 8.2c.9-1.6 2-2.5 3.6-3')],
  horn: [clay('M8.8 9.4L16.4 5v13l-7.6-4.4z', P.amber), clay(E(16.4, 11.5, 2, 6.5), P.bulb), clay(B(2.4, 8.8, 6.8, 5.6, 2.4), P.clay), line('M5.6 14.6v4.2h2.8', P.steelLight, 2), tube('M20.6 8.4c.9 2 .9 4.2 0 6.2', P.cyan, 1.7)],
  calm: [clay('M2.6 19.4c1-2.8 4.4-3.4 6.8-3.4h5.2c2.4 0 5.8.6 6.8 3.4c-3 2-15.8 2-18.8 0z', P.tealLight), tube('M8.4 11.8l-3.6 4.6M15.6 11.8l3.6 4.6', SKIN, 2), clay('M8.2 10.6h7.6l-1 6.6H9.2z', P.cream), clay(O(12, 6, 3.2), SKIN), flat('M8.7 5.8a3.3 3.3 0 0 1 6.6 0c-2 .6-4.6.6-6.6 0z', P.woodDark), clay(O(12, 2.5, 1), P.woodDark)],
  bar: [clay('M7 3h7.4a1.8 1.8 0 0 0 3 1.8V13H7z', P.woodDark), line('M12 3.6v9M7.6 8h9.2', P.wood, 1.5), clay('M5.6 11.2l2.2 1.6l2.1-1.6l2.1 1.6l2.1-1.6l2.1 1.6l2.2-1.6v8.6a1.4 1.4 0 0 1-1.4 1.4H7a1.4 1.4 0 0 1-1.4-1.4z', ROSE), flat(B(8, 15, 8, 3, 0.8), P.cream)],
  turtle: [tube('M7 17.4v2.2M14.6 17.4v2.2', P.leafLight, 2.8), clay('M16.4 13.4c.4-2.6 5.2-2.8 5.4 0c0 2-1.8 2.8-5 2.8z', P.leafLight), clay('M2.4 16.2a7.6 8 0 0 1 15.2 0z', P.leaf), line('M10 9.2v6.6M6 11.6l1.2 4M14 11.6l-1.2 4', P.leafDark, 1.3), flat(O(19.8, 13, 0.7), P.ink)],
  wilt: [tube('M8.4 17c-.8-6-.4-12.6 4-13c2.6-.2 3.8 1.4 4 3.6', P.leaf, 2.4), clay(E(13.2, 12.4, 2, 3.4), PINK), clay(E(19.2, 12.4, 2, 3.4), PINK), clay(E(16.2, 13.4, 2.2, 3.8), PINK), clay(E(16.2, 9.2, 3.3, 2), P.leaf), clay('M3.4 16.2h10l-1.4 5H4.8z', P.clay)],
  repeat: [tube('M4 11.4a7.4 7.4 0 0 1 13-3.8M20 12.6a7.4 7.4 0 0 1-13 3.8', P.cyan, 2.6), clay('M18.8 3.6v5.8H13zM5.2 20.4v-5.8H11z', P.cyan)],
  uplink: [tube('M10 15l-3 5.8M10 15l3 5.8M6 21h8', MAUVE, 2.2), clay('M3 5.2c-1.6 6.6 4.6 13 11.8 11.6z', P.steelLight), tube('M9 11l4-4', P.cream, 2), clay(O(13.8, 6.4, 1.9), P.amber), tube('M16.4 2.4a7 7 0 0 1 5.2 5.2', P.cyan, 2.2)],
};

/** Emoji → art, where the art is more exact than the line glyph the classic look uses (or where that look shows the emoji itself). */
const EMOJI_ART: Record<string, string> = {
  '🧺': 'laundry', '🏃': 'run', '🛻': 'pickup', '📖': 'book', '🎯': 'target', '🏁': 'flag', '🚦': 'traffic', '🧠': 'brain', '🥐': 'croissant', '🧥': 'jacket', '🪪': 'card', '📟': 'terminal',
  '😴': 'sleepy', '😤': 'upset', '🤢': 'sick', '😮': 'gasp', '😱': 'scared', '😨': 'scared', '😳': 'blush', '😒': 'bored', '😟': 'worried', '😰': 'sweat', '😎': 'cool', '🫢': 'oops', '🙄': 'eyeroll', '🙉': 'deaf', '🫥': 'noface',
  '🦅': 'eagle', '🦎': 'lizard', '🧤': 'glove', '💥': 'burst', '🕊': 'bird', '🫧': 'bubbles', '🔍': 'search', '🧩': 'puzzle', '✅': 'check', '⚖': 'scales', '🎲': 'dice', '🙅': 'nogo', '📯': 'horn', '🧘': 'calm', '🥤': 'drink', '🍫': 'bar',
  '👻': 'ghost', '🫂': 'hug', '🌡': 'thermo', '🫁': 'lungs', '🐪': 'camel', '🧈': 'butter', '🩸': 'blood', '👂': 'ear', '🫶': 'care', '♥': 'heart', '🧲': 'magnet', '👑': 'crown', '🔥': 'fire', '🪙': 'coin', '🌀': 'swirl', '🤝': 'shake',
  '💎': 'diamond', '🐢': 'turtle', '🥀': 'wilt', '🔁': 'repeat', '📡': 'uplink', '🥬': 'lettuce', '🌑': 'dark',
};
/** Emoji the classic look has no glyph for: with this look on they are icons too, so text that leads with one is split. */
export const ART_LEADS = Object.keys(EMOJI_ART);
/** The art name for an emoji (no variation selector), before the shared emoji table is asked. */
export const artNameOf = (e: string): string | undefined => EMOJI_ART[e];

/** A body is two flat colours with a hard edge between them, as on the poster: itself, and its foot in shade. */
export const CLAY_STOPS = [0, 0.66, 0.66, 1] as const;
const ramps = new Map<string, readonly string[]>();
export function clayRamp(c: string): readonly string[] {
  let r = ramps.get(c);
  if (!r) ramps.set(c, (r = [c, c, blend(c, P.ink, 0.24), blend(c, P.ink, 0.24)]));
  return r;
}
