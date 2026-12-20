// Design tokens (neon noir, decision 155): one palette, one type scale, one set of surfaces.
// Dark slate surfaces carry everything; amber is the only "do it" colour (primary actions, the focus ring),
// neon magenta and cyan are world, telemetry and crew, mint is good, and ONE red (T.danger) is danger.
// The neon colours come from the shared palette (src/survival/neon.ts), which the world renderer imports too.
// No other file under src/ui may contain a hex colour literal: scene art colours live in `RAW` below.
import { Platform, TextStyle, ViewStyle } from 'react-native';
import { NEON } from '../../../src/survival/neon';
import { fonts } from './fonts';

export { fonts };

/** The palette. Every colour in the UI comes from here (or is one of these with an alpha suffix). */
export const T = {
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
} as const;

/** Raw scene and illustration colours (intro art, city plan, effects). Screens reference these by name, never as literals. */
export const RAW = {
  black: '#000000',
  white: '#ffffff',
  x00000000: '#00000000',
  x00000088: '#00000088',
  x000000ff: '#000000ff',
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
  x11ff66: '#11ff66',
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
  x2a0a10: '#2a0a10',
  x2a1630: '#2a1630',
  x2a332e: '#2a332e',
  x2a3440: '#2a3440',
  x2b4a8a: '#2b4a8a',
  x2bb3d4: '#2bb3d4',
  x2d3542: '#2d3542',
  x2d3d63: '#2d3d63',
  x2f3f66: '#2f3f66',
  x2f6a35: '#2f6a35',
  x2fb07b: '#2fb07b',
  x2fb07baa: '#2fb07baa',
  x333333: '#333333',
  x33403a: '#33403a',
  x394050: '#394050',
  x3a2a20: '#3a2a20',
  x3a4f80: '#3a4f80',
  x3b3631: '#3b3631',
  x3b82f6: '#3b82f6',
  x3ddc84: '#3ddc84',
  x4a5260: '#4a5260',
  x4f8f4c: '#4f8f4c',
  x58b6ff: '#58b6ff',
  x5a5f75: '#5a5f75',
  x5b4a3a: '#5b4a3a',
  x5d6a63: '#5d6a63',
  x6b5640: '#6b5640',
  x6c7a72: '#6c7a72',
  x7fcf2b: '#7fcf2b',
  x8a3fd1aa: '#8a3fd1aa',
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
  xd42bb8: '#d42bb8',
  xd4a12b: '#d4a12b',
  xd6aaff: '#d6aaff',
  xd8f0ff: '#d8f0ff',
  xdffbee: '#dffbee',
  xe3e8ff: '#e3e8ff',
  xe9b48f: '#e9b48f',
  xf1f1f1: '#f1f1f1',
  xf4f7fa: '#f4f7fa',
  xff8080: '#ff8080',
  xff8a98: '#ff8a98',
  xff8f9c: '#ff8f9c',
  xffb02e: '#ffb02e',
  xffb3bd: '#ffb3bd',
  xffc2c9: '#ffc2c9',
  xffc84766: '#ffc84766',
  xffcf3300: '#ffcf3300',
  xffcf33aa: '#ffcf33aa',
  xffcf33ee: '#ffcf33ee',
  xffd15a: '#ffd15a',
  xffd66e: '#ffd66e',
  xffd9a0: '#ffd9a0',
  xffe08a: '#ffe08a',
  xffffff88: '#ffffff88',
} as const;

/** Legacy names the screens already use, pointed at the new palette. */
export const C = {
  glass: T.base, glassBorder: T.line, ink: T.ink, muted: T.muted, green: T.mint, amber: T.warn,
  red: T.danger, blue: T.cyan, gold: T.amber, violet: T.magenta, bg: T.bg, board: '#14181f',
};

export const sans = Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' });
/** System text at a CSS weight. */
export const font = (size: number, weight: TextStyle['fontWeight'] = '400', extra: TextStyle = {}): TextStyle => ({ fontSize: size, fontWeight: weight, color: T.ink, ...extra });
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

/** The type scale. Display: heavy, tight. Telemetry: mono caps, wide. Body: plain. Numbers: always tabular. */
export const type = {
  display: (size = 30): TextStyle => font(size, '900', { fontFamily: fonts.display, letterSpacing: -0.4, lineHeight: Math.round(size * 1.06) }),
  title: (size = 18): TextStyle => font(size, '800', { fontFamily: fonts.display, letterSpacing: -0.1, lineHeight: Math.round(size * 1.2) }),
  label: (size = 13): TextStyle => font(size, '700', { lineHeight: Math.round(size * 1.25) }),
  body: (size = 13): TextStyle => font(size, '400', { color: T.ink2, lineHeight: Math.round(size * 1.38) }),
  meta: (size = 11.5): TextStyle => font(size, '500', { color: T.muted, lineHeight: Math.round(size * 1.35) }),
  /** Mono caps for kickers, tags and readouts: the "telemetry" voice. */
  tele: (size = 10.5, color: string = T.cyan): TextStyle => font(size, '700', { color, fontFamily: fonts.mono, letterSpacing: size * 0.16, textTransform: 'uppercase' }),
  num: (size = 14, weight: TextStyle['fontWeight'] = '800'): TextStyle => font(size, weight, { fontVariant: ['tabular-nums'], letterSpacing: 0 }),
};

/** Spacing and radii. Containers are crisp (r.sm / r.md); status badges are friendly pills (r.pill). */
export const sp = { xs: 4, sm: 6, md: 10, lg: 14, xl: 18, xxl: 24 } as const;
export const r = { xs: 3, sm: 5, md: 8, lg: 12, pill: 999 } as const;

/** linear-gradient / radial-gradient backgrounds (RN 0.77+ and the browser both take CSS syntax). */
export const grad = (css: string): ViewStyle => ({ backgroundImage: css } as ViewStyle);
/** Frosted backdrop where the platform has it (browsers); native gets the denser fill alone. */
export const frost: ViewStyle = Platform.OS === 'web' ? ({ backdropFilter: 'blur(14px) saturate(1.25)', WebkitBackdropFilter: 'blur(14px) saturate(1.25)' } as ViewStyle) : {};

/** Elevation recipes: an inner top-edge highlight, a hairline, an ambient shadow. */
export const shadow = {
  hud: '0 6px 22px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06)',
  sheet: '0 -12px 48px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.07)',
  card: '0 8px 24px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.05)',
  lift: '0 10px 26px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08)',
};

/** HUD glass: sits over the moving city. */
export const glass: ViewStyle = {
  backgroundColor: T.base, borderWidth: 1, borderColor: T.line, borderRadius: r.md, boxShadow: shadow.hud, ...frost,
};
/** Sheets and modals (jokers, map, log, settings, overview). */
export const panel: ViewStyle = {
  ...grad('linear-gradient(180deg, rgba(24,30,40,0.97) 0%, rgba(13,17,23,0.98) 100%)'), borderWidth: 1, borderColor: T.line, borderRadius: r.lg,
  boxShadow: shadow.sheet, ...frost,
};
/** A card inside a sheet or cover. */
export const card: ViewStyle = { backgroundColor: T.well, borderWidth: 1, borderColor: T.edge, borderRadius: r.md };

/** Primary call to action: amber, dark ink, a hard top highlight. */
export const cta: ViewStyle = {
  borderRadius: r.sm, padding: 15, alignItems: 'center', justifyContent: 'center',
  ...grad(`linear-gradient(180deg, #ffd66e 0%, ${T.amber} 45%, ${T.amberDeep} 100%)`),
  boxShadow: `0 8px 22px rgba(255,190,50,0.22), inset 0 1px 0 rgba(255,255,255,0.55), inset 0 -2px 0 rgba(0,0,0,0.18)`,
};
export const ctaText: TextStyle = { fontSize: 16, fontWeight: '900', color: T.amberInk, letterSpacing: 1.4, textTransform: 'uppercase' };
/** Thumb targets never go below 44 pt (Apple HIG) / 48 dp (Material) where there is room. */
export const TOUCH = 44;

/** Need meters: the colour says how urgent, never which need (the icon says that). */
export const needTone = (v: number) => (v > 55 ? T.mint : v > 25 ? T.warn : T.danger);
