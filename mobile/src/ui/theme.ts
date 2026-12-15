// Colours, type and surfaces of the browser build's stylesheet (src/survival/survival.css), as RN styles.
import { Platform, TextStyle, ViewStyle } from 'react-native';

export const C = {
  glass: 'rgba(14, 18, 30, 0.9)', glassBorder: 'rgba(255,255,255,0.09)', ink: '#eef2ff', muted: '#a9b3cc', green: '#3ddc84', amber: '#ffb02e',
  red: '#ff4d4d', blue: '#3a7bff', gold: '#ffcf33', violet: '#a77bff', bg: '#0b0e15', board: '#1b1f27',
};
export const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' });
export const sans = Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' });
/** system-ui text at a CSS weight. */
export const font = (size: number, weight: TextStyle['fontWeight'] = '400', extra: TextStyle = {}): TextStyle => ({ fontSize: size, fontWeight: weight, color: C.ink, ...extra });
/** linear-gradient / radial-gradient backgrounds (RN 0.77+ and the browser both take CSS syntax). */
export const grad = (css: string): ViewStyle => ({ backgroundImage: css } as ViewStyle);
export const glass: ViewStyle = {
  backgroundColor: C.glass, borderWidth: 1, borderColor: C.glassBorder, borderRadius: 16,
  boxShadow: '0 8px 28px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.06)',
};
/** The violet panel family of the joker, map and log sheets (decision 72). */
export const panel: ViewStyle = {
  ...grad('linear-gradient(180deg, #1c1630, #120f20)'), borderWidth: 1, borderColor: '#ffffff14', borderRadius: 22,
  boxShadow: '0 -10px 50px #000000aa',
};
export const cta: ViewStyle = { borderRadius: 14, padding: 15, alignItems: 'center', justifyContent: 'center', ...grad('linear-gradient(180deg, #5cf0a0, #23c26e)'), boxShadow: '0 8px 24px #3ddc8455' };
export const ctaText: TextStyle = { fontSize: 17, fontWeight: '800', color: '#04301a' };
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };
/** Thumb targets never go below 44 pt (Apple HIG) / 48 dp (Material) where there is room. */
export const TOUCH = 44;
