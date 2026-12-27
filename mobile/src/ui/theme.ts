// Design tokens (neon noir, decision 155): one palette, one type scale, one set of surfaces.
// Dark slate surfaces carry everything; amber is the only "do it" colour (primary actions, the focus ring),
// neon magenta and cyan are world, telemetry and crew, mint is good, and ONE red (T.danger) is danger.
// The neon colours come from the shared palette (src/survival/neon.ts), which the world renderer imports too.
// No other file under src/ui may contain a hex colour literal: scene art colours live in `RAW` below.
import { createContext, useContext } from 'react';
import { Platform, TextStyle, ViewStyle, useWindowDimensions } from 'react-native';
import { NEON } from '../../../src/survival/neon';
import { dollhouseUI, PAL } from '../../../src/survival/dollhouse/look';
import { fonts, SYSTEM_FONTS } from './fonts';
import { UI_MAX, UI_MIN, UI_STEP } from '../game/game';

export { fonts };

/** `#rrggbb` (or `#rrggbbaa`) to its channels. */
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** A colour at an alpha, as an rgba() string: every translucent colour in the UI is a token with this applied. */
export const tint = (hex: string, a: number): string => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; };
/** `hex` pulled `k` (0..1) of the way towards `to`: tints of a token keep its hue. */
export const mix = (hex: string, to: string, k: number): string => {
  const a = rgb(hex), b = rgb(to);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
};
/** A ping's colour on the city map by how new it is: more and more gray with age. Yours are yellow, a colder one than your
 *  own marker's; another hacker's have their own colour (`hue`). */
export const pingTone = (k: number, hue = '#f4e04d') => mix(hue, '#8d8a99', 1 - Math.max(0, Math.min(1, k)));

/** The dollhouse look (src/survival/dollhouse/STYLE.md, "Menus"): warm plum plastic, cream trims, round chunky keys. Tokens,
 *  radii and shadows below switch by themselves; ask this only where a layout differs. Fixed for the session. */
export const DOLL = dollhouseUI();

/** The palette. Every colour in the UI comes from here (or is one of these with an alpha suffix). */
const NOIR = {
  // surfaces, darkest to lightest
  void: '#05070a', bg: '#0a0d12', base: 'rgba(10,13,18,0.88)', raised: 'rgba(19,24,32,0.9)', sheet: '#0e1218', well: 'rgba(255,255,255,0.045)', wellHi: 'rgba(255,255,255,0.08)',
  // hairlines
  line: 'rgba(196,216,240,0.11)', lineHi: 'rgba(196,216,240,0.22)', edge: 'rgba(255,255,255,0.07)',
  // text
  ink: '#eef2f6', ink2: '#c3cbd6', muted: '#8893a4', faint: '#5d6878',
  // accents (used sparingly)
  amber: NEON.amber, amberDeep: NEON.amberDeep, amberInk: '#241800',
  cyan: NEON.cyan, cyanDeep: NEON.cyanDeep,
  magenta: NEON.magenta, magentaDeep: NEON.magentaDeep,
  mint: NEON.mint, mintInk: '#03261a',
  /** The one danger red. */
  danger: NEON.danger, dangerDeep: NEON.dangerDeep,
  /** Legacy names for the danger red (same value). */
  coral: NEON.danger, coralDeep: NEON.dangerDeep,
  warn: '#ffa23a',
  /** Tints of the one danger red (text on dark, a wash, a well): the only reds besides danger itself. */
  dangerSoft: mix(NEON.danger, '#ffffff', 0.4), dangerPale: mix(NEON.danger, '#ffffff', 0.72), dangerWell: mix(NEON.danger, '#000000', 0.86),
} as const;
export type Tokens = { readonly [K in keyof typeof NOIR]: string };
/** What the dollhouse look changes: surfaces from ink to plum, text and hairlines in cream. Neon and danger stay. */
const PLUM: Partial<Tokens> = {
  void: '#130e20', bg: PAL.ink, base: tint(PAL.plum, 0.97), raised: PAL.plumMid, sheet: '#2a2142', well: tint('#120c22', 0.42), wellHi: tint(PAL.plumLight, 0.38),
  line: tint(PAL.cream, 0.16), lineHi: tint(PAL.cream, 0.34), edge: tint(PAL.cream, 0.1),
  ink: '#fff7e8', ink2: '#e9dccb', muted: '#cdc1d4', faint: '#a396b8',
  amberInk: '#3b210c', mintInk: '#0c3527', dangerWell: mix(NEON.danger, PAL.ink, 0.8),
};
export const T: Tokens = DOLL ? { ...NOIR, ...PLUM } : NOIR;
/** The dollhouse materials, for trims and scenery (warm = people live here). */
export const DP = PAL;

/** Raw scene and illustration colours (intro art, city plan, effects). Screens reference these by name, never as literals. */
const RAW_NOIR = {
  // Controller face buttons (glyphs.tsx): Xbox greens/reds/blues/yellows, PlayStation shapes, Nintendo greys.
  padGreen: '#6fd26f', padBlue: '#5aa8ff', padYellow: '#ffd23a', psBlue: '#7aa7ff', psPink: '#ff8adf', psTeal: '#5ee0c0', padGrey: '#e8e8e8',
  black: '#000000',
  white: '#ffffff',
  clear: '#00000000',
  shadowHalf: '#00000088',
  solidBlack: '#000000ff',
  x06170f: '#06170f',
  x07090d: '#07090d',
  x070b14: '#070b14',
  x0a0f1c: '#0a0f1c',
  x0b0f1a: '#0b0f1a',
  x0b1120: '#0b1120',
  x0b2418: '#0b2418',
  x0c1016: '#0c1016',
  x0d1424: '#0d1424',
  x0e1628: '#0e1628',
  x0f141b: '#0f141b',
  x0f1626: '#0f1626',
  x0f2430: '#0f2430',
  x0f3a28: '#0f3a28',
  x10151c: '#10151c',
  x101a2c: '#101a2c',
  x111111: '#111111',
  x111a2e: '#111a2e',
  terminalGreen: '#11ff66',
  x123824: '#123824',
  x13203a: '#13203a',
  x14181f: '#14181f',
  x151b24: '#151b24',
  x16203a: '#16203a',
  x173d5e: '#173d5e',
  x18202b: '#18202b',
  x18202c: '#18202c',
  x18223a: '#18223a',
  x1a2230: '#1a2230',
  x1a2440: '#1a2440',
  x1b222d: '#1b222d',
  x1c2420: '#1c2420',
  x1c2742: '#1c2742',
  x1d2a48: '#1d2a48',
  x1f2c4a: '#1f2c4a',
  x1f5a80: '#1f5a80',
  x222b27: '#222b27',
  x232b37: '#232b37',
  x24314f: '#24314f',
  x2563eb: '#2563eb',
  hackerWell: '#2a1630',
  x2a332e: '#2a332e',
  x2a3440: '#2a3440',
  x2b4a8a: '#2b4a8a',
  crewTeal: '#2bb3d4',
  x2d3542: '#2d3542',
  x2d3d63: '#2d3d63',
  x2f3f66: '#2f3f66',
  x2f6a35: '#2f6a35',
  x2fb07b: '#2fb07b',
  mintHalf: '#2fb07baa',
  x333333: '#333333',
  x33403a: '#33403a',
  x394050: '#394050',
  x3a2a20: '#3a2a20',
  x3a4f80: '#3a4f80',
  x3b3631: '#3b3631',
  x3b82f6: '#3b82f6',
  mintScene: '#3ddc84',
  x4a5260: '#4a5260',
  x4f8f4c: '#4f8f4c',
  windowBlue: '#58b6ff',
  x5a5f75: '#5a5f75',
  x5b4a3a: '#5b4a3a',
  x5d6a63: '#5d6a63',
  x6b5640: '#6b5640',
  x6c7a72: '#6c7a72',
  crewLime: '#7fcf2b',
  violetHalf: '#8a3fd1aa',
  x8a93b8: '#8a93b8',
  x8fd0ff: '#8fd0ff',
  x9aa7b8: '#9aa7b8',
  xa9b3cc: '#a9b3cc',
  xb8bcc9: '#b8bcc9',
  xbfffd9: '#bfffd9',
  xc98a0e: '#c98a0e',
  xc9ced6: '#c9ced6',
  xc9d0ea: '#c9d0ea',
  xcccccc: '#cccccc',
  xcceeee: '#cceeee',
  xccffee: '#ccffee',
  hacker: '#d42bb8',
  crewGold: '#d4a12b',
  xd6aaff: '#d6aaff',
  xd8f0ff: '#d8f0ff',
  xdffbee: '#dffbee',
  xe3e8ff: '#e3e8ff',
  xe9b48f: '#e9b48f',
  xf1f1f1: '#f1f1f1',
  xf4f7fa: '#f4f7fa',
  traceAmber: '#ffb02e',
  amberFocus: '#ffc84766',
  jokerGlowClear: '#ffcf3300',
  jokerGlow: '#ffcf33aa',
  jokerGlowHot: '#ffcf33ee',
  xffd15a: '#ffd15a',
  xffd66e: '#ffd66e',
  xffd9a0: '#ffd9a0',
  xffe08a: '#ffe08a',
  frostHalf: '#ffffff88',
} as const;
/** Dollhouse: the scenes' cold navies and slates turn plum at the same brightness; everything with a colour of its own stays. */
const plummed = (hex: string): string => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const [cr, cg, cb] = rgb(hex), hi = Math.max(cr, cg, cb), lo = Math.min(cr, cg, cb), l = (hi + lo) / 510;
  if (l > 0.42 || l < 0.02 || cb < cr || cb < cg - 4 || (hi - lo) / hi > 0.72) return hex;
  return l < 0.2 ? mix(PAL.ink, PAL.plumMid, l / 0.2) : mix(PAL.plumMid, PAL.plumLight, (l - 0.2) / 0.22);
};
export const RAW = (DOLL ? Object.fromEntries(Object.entries(RAW_NOIR).map(([k, v]) => [k, plummed(v)])) : RAW_NOIR) as { readonly [K in keyof typeof RAW_NOIR]: string };

/** Translucent tints by name, each derived from a token (`A.danger(0.4)`): scrims, veils, glows and hairlines. */
export const A = {
  white: (a: number) => tint(RAW.white, a), black: (a: number) => tint(RAW.black, a),
  void: (a: number) => tint(T.void, a), bg: (a: number) => tint(T.bg, a), sheet: (a: number) => tint(T.sheet, a), ink: (a: number) => tint(T.ink, a),
  danger: (a: number) => tint(T.danger, a), dangerDeep: (a: number) => tint(T.dangerDeep, a),
  amber: (a: number) => tint(T.amber, a), mint: (a: number) => tint(T.mint, a), cyan: (a: number) => tint(T.cyan, a),
  /** The joker card's violet. */
  joker: (a: number) => tint('#a77bff', a),
  /** The pale blue of hairlines. */
  rime: (a: number) => tint(DOLL ? PAL.cream : '#c4d8f0', a),
  /** The deep red-black of the starving vignette. */
  starve: (a: number) => tint('#0a0000', a),
  /** Raised surfaces: the top of a pressed key, a card, a panel; the deep well. */
  raisedTop: (a: number) => tint(DOLL ? PAL.plumLight : '#1e2836', a), cardTop: (a: number) => tint(DOLL ? PAL.plumMid : '#1c232e', a), panelTop: (a: number) => tint(DOLL ? PAL.plumMid : '#181e28', a), wellDeep: (a: number) => tint(DOLL ? '#120c22' : RAW_NOIR.x0c1016, a),
  /** Cream trim light. */
  cream: (a: number) => tint(PAL.cream, a),
};

/** Legacy names the screens already use, pointed at the new palette. */
export const C = {
  glass: T.base, glassBorder: T.line, ink: T.ink, muted: T.muted, green: T.mint, amber: T.warn,
  red: T.danger, blue: T.cyan, gold: T.amber, violet: T.magenta, bg: T.bg, board: DOLL ? PAL.ink : '#14181f',
};

export const sans = Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' });
// ---------- Interface size (one setting scales every font, icon, target and gap, menus and in-game alike) ----------
// Every length in src/ui is written in design points: what it measures at the Default size. The Interface size setting
// picks a scale; `u()` turns design points into screen points at that scale. Components take design points in their props
// (`<Icon size="md">`, `<IconBtn size={TOUCH}>`) and convert once, where the style is made.

/** The slider's range and step (game.ts owns them, the save parses with them). 1 is Default; UI_MAX is 200%. */
export { UI_MAX, UI_MIN, UI_STEP };
/** The smallest layout the UI is built for, in design points (iPhone SE, first generation). A larger size never makes the
 *  layout narrower or shorter than this, so nothing can overflow or clip: on a small screen a big size stops where it fits. */
export const MIN_W = 320, MIN_H = 560;
/** A landscape screen lays out wide (HUD in one row, sheets centred), which needs less height. Every screen fits at 600 ×
 *  480 (test/e2e/uisize.cjs, decision 191); at about 450 tall the map's header is the first thing to clip. */
export const LAND_W = 600, LAND_H = 480;
/** The largest scale a `w` × `h` screen can take: the one where it still holds the floor above, never below 1. */
export const maxFit = (w: number, h: number): number =>
  Math.max(1, Math.min(w / MIN_W, h / MIN_H), w > h ? Math.min(w / LAND_W, h / LAND_H) : 0);
/** The scale a setting gets on a `w` × `h` screen: as asked, capped at `maxFit`. Below 1 always applies (it only makes room). */
export const fitScale = (want: number, w: number, h: number): number => (want <= 1 ? want : Math.min(want, maxFit(w, h)));

let K = 1;
/** The current scale (screen points per design point). */
export const uiScale = () => K;
/** Set by the game screen before it renders anything else. */
export const setUiScale = (k: number) => { K = k; };
/** The scale as React context, for memoised components (Icon) that must redraw when it changes. */
export const ScaleContext = createContext(1);
export const useUiScale = () => useContext(ScaleContext);

/** Design points to screen points, on a half-point grid. Hairlines (1 pt or less) stay hairlines; strings ('50%', 'auto')
 *  and undefined pass through. */
export function u<V extends number | string | undefined>(v: V): V {
  return (typeof v === 'number' && Math.abs(v) > 1 ? Math.round(v * K * 2) / 2 : v) as V;
}
/** A touch target: scales up with the setting, never below its design size (Small shrinks text, not thumbs). */
export const ut = (n: number) => Math.max(n, u(n));
/** The screen in design points: breakpoints and column widths are decided in these, then `u()`'d into styles. */
export function useViewport() {
  const { width, height } = useWindowDimensions();
  return { width: width / K, height: height / K };
}

/** The type scale, in design points: a short ladder and nothing in between.
 *  micro: counts on badges and meters. xs: keycaps, mono kickers. sm: meta lines, small labels. md: HUD text, card body.
 *  base: buttons, body. lg: card titles, CTAs, the clock. xl: sheet titles. xxl: headlines. d1, d2: screen titles.
 *  big, giant: the level-up spectacle only. */
export const FS = { micro: DOLL ? 10 : 9, xs: DOLL ? 11 : 10, sm: DOLL ? 11.5 : 11, md: 12.5, base: 14, lg: 16, xl: 19, xxl: 24, d1: 30, d2: 36, big: 64, giant: 120 } as const;
export type Fs = keyof typeof FS;
/** The icon scale, in design points. Beside text an icon is about 1.25× the text (md text → sm/md icon). */
export const IC = { xxs: 8, xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 32, hero: 44 } as const;
export type Ic = keyof typeof IC;
/** A type token (or a size derived in design points, e.g. from the screen) to screen points. */
export const fsz = (size: Fs | number): number => u(typeof size === 'number' ? size : FS[size]);
/** An icon token (or a derived design size) to design points. */
export const icz = (size: Ic | number): number => (typeof size === 'number' ? size : IC[size]);

/** System text at a CSS weight. `size` is a type token (or a derived design size). */
export const font = (size: Fs | number, weight: TextStyle['fontWeight'] = '400', extra: TextStyle = {}): TextStyle => ({ fontSize: fsz(size), fontWeight: weight, color: T.ink, ...extra });
/** Names and button words: the round face in the dollhouse look, system bold otherwise. */
export const word = (size: Fs | number, weight: TextStyle['fontWeight'] = '700', extra: TextStyle = {}): TextStyle => (DOLL ? face(size, weight, fonts.displaySemi, SYSTEM_FONTS.displaySemi, extra) : font(size, weight, extra));
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

/** A custom family has its weight baked into the file: ask for 'normal' and pick the weight through the family (a CSS or native
 *  bold on top would synthesise a second, fatter face). System fonts keep the CSS weight. */
const loaded = (family: string, system: string) => family !== system;
const face = (size: Fs | number, weight: TextStyle['fontWeight'], family: string, system: string, extra: TextStyle): TextStyle =>
  font(size, loaded(family, system) ? 'normal' : weight, { fontFamily: family, ...extra });

/** Family and weight for text set outside the scale below (SVG text, one-offs): custom families get weight 'normal' and the weight comes from the family. */
export const monoFace = (weight: TextStyle['fontWeight'] = '700'): Pick<TextStyle, 'fontFamily' | 'fontWeight'> =>
  loaded(fonts.monoMedium, SYSTEM_FONTS.monoMedium) ? { fontFamily: fonts.monoMedium, fontWeight: 'normal' } : { fontFamily: fonts.mono, fontWeight: weight };
export const displayFace = (weight: TextStyle['fontWeight'] = '900'): Pick<TextStyle, 'fontFamily' | 'fontWeight'> =>
  loaded(fonts.display, SYSTEM_FONTS.display) ? { fontFamily: fonts.display, fontWeight: 'normal' } : { fontFamily: fonts.display, fontWeight: weight };

/** The type styles. Display: heavy, tight. Telemetry: mono caps, wide. Body: plain. Numbers: always tabular.
 *  Sizes are FS tokens; line height and tracking follow the size, so they scale with it. */
export const type = {
  display: (size: Fs | number = 'd1'): TextStyle => face(size, '900', fonts.display, SYSTEM_FONTS.display, { letterSpacing: u(-0.4), lineHeight: Math.round(fsz(size) * 1.06) }),
  title: (size: Fs | number = 'lg'): TextStyle => face(size, '800', fonts.displaySemi, SYSTEM_FONTS.displaySemi, { letterSpacing: u(-0.1), lineHeight: Math.round(fsz(size) * 1.2) }),
  label: (size: Fs | number = 'md'): TextStyle => word(size, '700', { lineHeight: Math.round(fsz(size) * 1.25) }),
  body: (size: Fs | number = 'md'): TextStyle => font(size, '400', { color: T.ink2, lineHeight: Math.round(fsz(size) * 1.38) }),
  meta: (size: Fs | number = 'sm'): TextStyle => font(size, '500', { color: T.muted, lineHeight: Math.round(fsz(size) * 1.35) }),
  /** Mono caps for kickers, tags and readouts: the "telemetry" voice. */
  tele: (size: Fs | number = 'xs', color: string = T.cyan): TextStyle => face(size, '700', fonts.monoMedium, SYSTEM_FONTS.monoMedium, { color, letterSpacing: fsz(size) * (DOLL ? 0.07 : 0.16), textTransform: 'uppercase' }),
  num: (size: Fs | number = 'base', weight: TextStyle['fontWeight'] = '800'): TextStyle => font(size, weight, { fontVariant: ['tabular-nums'], letterSpacing: 0 }),
};

/** Spacing and radii, in design points (read through `u()` like every length). Containers are crisp (r.sm / r.md);
 *  status badges are friendly pills (r.pill). */
export const sp = { xs: 4, sm: 6, md: 10, lg: 14, xl: 18, xxl: 24 } as const;
export const r = DOLL ? { xs: 7, sm: 13, md: 17, lg: 24, pill: 999 } : { xs: 3, sm: 5, md: 8, lg: 12, pill: 999 };

/** linear-gradient / radial-gradient backgrounds (RN 0.77+ and the browser both take CSS syntax). */
export const grad = (css: string): ViewStyle => ({ backgroundImage: css } as ViewStyle);
/** Frosted backdrop where the platform has it (browsers); native gets the denser fill alone. */
export const frost: ViewStyle = Platform.OS === 'web' ? ({ backdropFilter: 'blur(14px) saturate(1.25)', WebkitBackdropFilter: 'blur(14px) saturate(1.25)' } as ViewStyle) : {};

/** Elevation recipes: an inner top-edge highlight, a hairline, an ambient shadow. */
const BEVEL = `inset 0 2px 0 ${A.cream(0.2)}, inset 0 -3px 0 ${tint('#120c22', 0.45)}`;
export const shadow = DOLL ? {
  hud: `0 5px 14px ${tint('#120c22', 0.5)}, ${BEVEL}`,
  sheet: `0 14px 44px ${tint('#120c22', 0.7)}, inset 0 3px 0 ${A.cream(0.2)}, inset 0 -5px 0 ${tint('#120c22', 0.45)}`,
  card: `0 5px 12px ${tint('#120c22', 0.35)}, ${BEVEL}`,
  lift: `0 9px 20px ${tint('#120c22', 0.45)}, ${BEVEL}`,
} : {
  hud: '0 6px 22px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06)',
  sheet: '0 -12px 48px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.07)',
  card: '0 8px 24px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.05)',
  lift: '0 10px 26px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08)',
};

/** HUD glass: sits over the moving city. In the dollhouse look: a solid slab of plum plastic with a soft bevel. */
export const glass: ViewStyle = DOLL
  ? { ...grad(`linear-gradient(180deg, ${mix(PAL.plumMid, PAL.plum, 0.35)}, ${PAL.plum})`), borderWidth: 2, borderColor: PAL.ink, borderRadius: r.md, boxShadow: shadow.hud }
  : { backgroundColor: T.base, borderWidth: 1, borderColor: T.line, borderRadius: r.md, boxShadow: shadow.hud, ...frost };
/** Sheets and modals (jokers, map, log, settings, overview). */
export const panel: ViewStyle = DOLL
  ? { ...grad(`linear-gradient(180deg, ${mix(PAL.plumMid, PAL.plum, 0.4)} 0%, ${PAL.plum} 30%, ${mix(PAL.plum, PAL.ink, 0.35)} 100%)`), borderWidth: 2, borderColor: PAL.ink, borderRadius: r.lg, boxShadow: shadow.sheet }
  : {
    ...grad('linear-gradient(180deg, rgba(24,30,40,0.97) 0%, rgba(13,17,23,0.98) 100%)'), borderWidth: 1, borderColor: T.line, borderRadius: r.lg,
    boxShadow: shadow.sheet, ...frost,
  };
/** A card inside a sheet or cover. */
export const card: ViewStyle = { backgroundColor: T.well, borderWidth: 1, borderColor: T.edge, borderRadius: r.md };

/** An inset well (dollhouse): tracks, readouts, fields. Pressed into the plastic around it. */
export const wellBox: ViewStyle = { backgroundColor: T.well, borderRadius: r.sm, boxShadow: `inset 0 2px 4px ${tint('#120c22', 0.55)}, inset 0 -1px 0 ${A.cream(0.1)}` };
/** A note's coloured left edge. Round dollhouse corners would bend it, so there the whole border carries the colour. */
export const leftEdge = (c: string, w = 2): ViewStyle => (DOLL ? {} : { borderLeftWidth: w, borderLeftColor: c });
/** A raised key (dollhouse): anything you can press. Selected keys light up in `tone`; pressed ones sink; locked ones lie flat. */
export function keycap(st: { hovered?: boolean; pressed?: boolean; on?: boolean; locked?: boolean } = {}, tone: string = T.amber): ViewStyle {
  const { hovered, pressed, on, locked } = st, lo = tint('#120c22', 0.5);
  if (locked) return { backgroundColor: mix(PAL.plum, PAL.ink, 0.5), borderWidth: 2, borderColor: PAL.ink, borderRadius: u(r.sm) };
  const top = on ? mix(PAL.plumMid, tone, 0.42) : mix(PAL.plumMid, PAL.plumLight, hovered ? 0.75 : 0.35), foot = on ? mix(PAL.plum, tone, 0.24) : hovered ? PAL.plumMid : mix(PAL.plumMid, PAL.plum, 0.45);
  return {
    ...grad(`linear-gradient(180deg, ${top}, ${foot})`), borderWidth: 2, borderColor: on ? tone : PAL.ink, borderRadius: u(r.sm),
    boxShadow: pressed ? `inset 0 3px 5px ${lo}` : `${on ? `0 0 14px ${tint(tone, 0.4)}, ` : ''}0 ${hovered ? 6 : 3}px ${hovered ? 12 : 6}px ${tint('#120c22', 0.4)}, inset 0 2px 0 ${A.cream(on ? 0.4 : 0.26)}, inset 0 -4px 0 ${lo}`,
  };
}

/** Thumb targets never go below 44 pt (Apple HIG) / 48 dp (Material) where there is room, at any interface size (`ut`). */
export const TOUCH = 44;
/** The compact target for dense rows (close buttons, segmented controls); pair it with hitSlop to reach 44. */
export const TOUCH_SM = 36;

/** Need meters: the colour says how urgent, never which need (the icon says that). */
export const needTone = (v: number) => (v > 55 ? T.mint : v > 25 ? T.warn : T.danger);
