// Design tokens (UI pass, Cyberpunk × life-sim): one palette, one type scale, one set of surfaces.
// Dark slate surfaces carry everything; amber is the only "do it" colour (primary actions, the focus ring),
// cyan is telemetry and the active state, mint and coral speak for good and bad. Nothing else glows.
import { Platform, TextStyle, ViewStyle } from 'react-native';

/** The palette. Every colour in the UI comes from here (or is one of these with an alpha suffix). */
export const T = {
  // surfaces, darkest to lightest
  void: '#05070a', bg: '#0a0d12', base: 'rgba(10,13,18,0.88)', raised: 'rgba(19,24,32,0.9)', sheet: '#0e1218', well: 'rgba(255,255,255,0.045)', wellHi: 'rgba(255,255,255,0.08)',
  // hairlines
  line: 'rgba(196,216,240,0.11)', lineHi: 'rgba(196,216,240,0.22)', edge: 'rgba(255,255,255,0.07)',
  // text
  ink: '#eef2f6', ink2: '#c3cbd6', muted: '#8893a4', faint: '#5d6878',
  // accents (used sparingly)
  amber: '#ffc847', amberDeep: '#e8a317', amberInk: '#241800',
  cyan: '#5ce1ff', cyanDeep: '#1aa9cc',
  mint: '#4fe3a0', mintInk: '#03261a',
  coral: '#ff5468', coralDeep: '#c8203a',
  warn: '#ffa23a',
} as const;

/** Legacy names the screens already use, pointed at the new palette. */
export const C = {
  glass: T.base, glassBorder: T.line, ink: T.ink, muted: T.muted, green: T.mint, amber: T.warn,
  red: T.coral, blue: T.cyan, gold: T.amber, violet: T.cyan, bg: T.bg, board: '#14181f',
};

export const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, "SF Mono", Menlo, monospace' });
export const sans = Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' });
/** System text at a CSS weight. */
export const font = (size: number, weight: TextStyle['fontWeight'] = '400', extra: TextStyle = {}): TextStyle => ({ fontSize: size, fontWeight: weight, color: T.ink, ...extra });
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

/** The type scale. Display: heavy, tight. Telemetry: mono caps, wide. Body: plain. Numbers: always tabular. */
export const type = {
  display: (size = 30): TextStyle => font(size, '900', { letterSpacing: -0.4, lineHeight: Math.round(size * 1.06) }),
  title: (size = 18): TextStyle => font(size, '800', { letterSpacing: -0.1, lineHeight: Math.round(size * 1.2) }),
  label: (size = 13): TextStyle => font(size, '700', { lineHeight: Math.round(size * 1.25) }),
  body: (size = 13): TextStyle => font(size, '400', { color: T.ink2, lineHeight: Math.round(size * 1.38) }),
  meta: (size = 11.5): TextStyle => font(size, '500', { color: T.muted, lineHeight: Math.round(size * 1.35) }),
  /** Mono caps for kickers, tags and readouts: the "telemetry" voice. */
  tele: (size = 10.5, color: string = T.cyan): TextStyle => font(size, '700', { color, fontFamily: mono, letterSpacing: size * 0.16, textTransform: 'uppercase' }),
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
export const needTone = (v: number) => (v > 55 ? T.mint : v > 25 ? T.warn : T.coral);
