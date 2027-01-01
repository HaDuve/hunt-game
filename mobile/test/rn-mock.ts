// A tiny stand-in for react-native, reanimated, svg and the portrait, so the app's screens render to static markup in vitest
// (react-dom/server: react-test-renderer is deprecated for React 19 and is not installed). Every host component becomes an
// element whose resolved style is kept in `data-style`, so a test can read what a screen draws (colours, text, ids).
import { createElement as h, type ReactNode } from 'react';

const flat = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : s && typeof s === 'object' ? (s as Record<string, unknown>) : {});
const host = (tag: string) => (p: Record<string, unknown> & { children?: ReactNode; style?: unknown }) => {
  const { children, style, ...rest } = p;
  const state = { pressed: false, hovered: false, focused: false };
  const attrs: Record<string, string> = { 'data-style': JSON.stringify(flat(typeof style === 'function' ? (style as (s: typeof state) => unknown)(state) : style)) };
  for (const [k, v] of Object.entries(rest)) if (typeof v === 'string' || typeof v === 'number') attrs[k === 'accessibilityLabel' ? 'aria-label' : `data-${k.toLowerCase()}`] = String(v);
  if (rest.collapsable === false) attrs['data-collapsable'] = 'false';
  return h(tag, attrs, (typeof children === 'function' ? (children as (s: typeof state) => ReactNode)(state) : children) as ReactNode);
};
const proxy = <T extends object>(base: T, make: (k: string) => unknown) => new Proxy(base, { has: (t, k) => k in t || (typeof k === 'string' && k !== 'then' && /^[A-Z]/.test(k)), get: (t, k) => (k in t ? (t as never)[k] : typeof k === 'string' && k !== 'then' && /^[A-Z]/.test(k) ? make(k) : undefined) });

export const rn = () => {
  const cache = new Map<string, unknown>();
  const comp = (k: string) => { if (!cache.has(k)) cache.set(k, host(k === 'Text' ? 'span' : 'div')); return cache.get(k); };
  return proxy({
    Platform: { OS: 'web', select: (o: Record<string, unknown>) => o.web ?? o.default },
    StyleSheet: { create: <T,>(x: T) => x, flatten: flat, hairlineWidth: 1, absoluteFill: {}, absoluteFillObject: {} },
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
    Dimensions: { get: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }), addEventListener: () => ({ remove() {} }) },
    BackHandler: { addEventListener: () => ({ remove() {} }) },
    PixelRatio: { get: () => 2 },
  }, comp);
};

/** Flip `motion.reduced` to see a screen under reduced motion. */
export const motion = { reduced: false };
export const reanimated = () => {
  const cache = new Map<string, unknown>();
  const A = proxy({ createAnimatedComponent: (C: unknown) => C }, (k) => { if (!cache.has(k)) cache.set(k, host('div')); return cache.get(k); });
  const id = (...a: unknown[]) => a[0];
  return { default: A, useReducedMotion: () => motion.reduced, cubicBezier: (...a: number[]) => ({ cubic: a }), steps: (...a: number[]) => ({ steps: a }), Easing: {}, useAnimatedProps: () => ({}), useSharedValue: (v: unknown) => ({ value: v }), useAnimatedStyle: () => ({}), withTiming: id, withRepeat: id, withSequence: id, withDelay: id };
};

export const svg = () => {
  const cache = new Map<string, unknown>();
  const comp = (k: string) => { if (!cache.has(k)) { const tag = k.toLowerCase(); cache.set(k, (p: Record<string, unknown> & { children?: ReactNode }) => { const { children, ...rest } = p; const attrs: Record<string, string> = {}; for (const [a, v] of Object.entries(rest)) if (typeof v === 'string' || typeof v === 'number') attrs[a.toLowerCase()] = String(v); return h(`svg-${tag}`, attrs, children); }); } return cache.get(k); };
  return proxy({ default: comp('Svg') }, comp);
};

/** Portrait: its props, as an element a test can find. */
export const portrait = () => ({ default: (p: Record<string, unknown>) => h('portrait', Object.fromEntries(Object.entries(p).filter(([, v]) => typeof v !== 'object' && typeof v !== 'function').map(([k, v]) => [k.toLowerCase(), String(v)]))) });
/** The metro ride's live 3D picture: only its words. */
export const carriage = () => ({ default: (p: { label: string }) => h('carriage', { 'aria-label': p.label }), warmCarriage() {} });

/** Every export is a no-op: the audio module, expo bits. */
export const quiet = () => new Proxy({ default: {} }, { get: (t, k) => (k in t ? (t as never)[k] : typeof k === 'string' && k !== 'then' && k !== '__esModule' ? () => undefined : undefined) });
