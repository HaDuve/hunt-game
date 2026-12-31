// The app's loading screen: the key art, the logo, a light that sweeps under it, and one line from the guide. It takes over from the
// system's splash as soon as its picture is there, and fades when the city is drawn. The browser has its own (Loading.web.tsx).
import { useEffect, useState } from 'react';
import { Image, Text, View, useWindowDimensions } from 'react-native';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { BRAND } from './colors';
import { Logo, logoHeight } from './Logo';
import { GIVE_UP_MS, isReady, loadingTip, onLoading, setReady } from './ready';
import { hideSplash } from './splash';

/** The size of the two pictures. */
const ART = { wide: [1600, 900], tall: [900, 1955] } as const;
const FADE_MS = 500;
const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;
const css = (s: Record<string, unknown>) => s as never;

export function Loading() {
  const [, redraw] = useState(0), [gone, setGone] = useState(false), still = useReducedMotion();
  const { width: w, height: h } = useWindowDimensions();
  useEffect(() => {
    const off = onLoading(() => redraw((n) => n + 1));
    const late = setTimeout(setReady, GIVE_UP_MS), splash = setTimeout(hideSplash, 1500); // the picture's onLoad comes first
    return () => { off(); clearTimeout(late); clearTimeout(splash); };
  }, []);
  const done = isReady();
  useEffect(() => { if (!done) return; hideSplash(); const id = setTimeout(() => setGone(true), FADE_MS + 60); return () => clearTimeout(id); }, [done]);
  if (gone) return null;
  const wide = w > h;
  // The picture fills the screen. What doesn't fit goes off the empty street and the sky, not off the two faces.
  const k = Math.max(w / ART[wide ? 'wide' : 'tall'][0], h / ART[wide ? 'wide' : 'tall'][1]), aw = ART[wide ? 'wide' : 'tall'][0] * k, ah = ART[wide ? 'wide' : 'tall'][1] * k;
  const art = { position: 'absolute', width: aw, height: ah, left: (w - aw) * (wide ? 0.85 : 0.5), top: (h - ah) * (wide || w > h * 0.6 ? 0.42 : 0.2) } as const;
  const lines: 1 | 2 = h < 480 ? 1 : 2, lw = Math.min(wide ? w * 0.36 : w * 0.76, lines === 1 ? 380 : 420), barW = Math.min(lw, 300);
  return (
    <Animated.View accessibilityRole="progressbar" accessibilityLabel="Survive the City" accessibilityLiveRegion="polite" pointerEvents={done ? 'none' : 'auto'}
      style={[fill, { zIndex: 200, backgroundColor: BRAND.night, overflow: 'hidden', opacity: done ? 0 : 1 }, css({ transitionProperty: 'opacity', transitionDuration: `${FADE_MS}ms` })]}>
      <Animated.View style={[fill, still ? null : css({ animationName: { from: { transform: [{ scale: 1 }] }, to: { transform: [{ scale: 1.07 }] } }, animationDuration: '9s', animationTimingFunction: 'ease-out', animationFillMode: 'both' })]}>
        <Image source={wide ? require('../../assets/loading-wide.jpg') : require('../../assets/loading-tall.jpg')} onLoad={hideSplash} resizeMode="cover" fadeDuration={0} style={art} />
      </Animated.View>
      <Svg style={fill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 1 1">
        <Defs>{wide
          ? <LinearGradient id="loadShade" x1="0" y1="1" x2="0.62" y2="0.35"><Stop offset="0.08" stopColor={BRAND.night} stopOpacity={0.97} /><Stop offset="1" stopColor={BRAND.night} stopOpacity={0} /></LinearGradient>
          : <LinearGradient id="loadShade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0.46" stopColor={BRAND.night} stopOpacity={0} /><Stop offset="0.78" stopColor={BRAND.night} stopOpacity={0.92} /><Stop offset="1" stopColor={BRAND.night} /></LinearGradient>}</Defs>
        <Rect x="0" y="0" width="1" height="1" fill="url(#loadShade)" />
      </Svg>
      <View style={{ position: 'absolute', left: wide ? w * 0.05 : (w - lw) / 2, width: lw, bottom: Math.max(28, h * 0.07), alignItems: wide ? 'flex-start' : 'center' }}>
        <View style={{ height: logoHeight(lw, lines) }}><Logo width={lw} lines={lines} /></View>
        <View style={{ width: barW, height: 4, borderRadius: 2, marginTop: 22, overflow: 'hidden', backgroundColor: `${BRAND.cream}2e` }}>
          <Animated.View style={[{ width: still ? '100%' : '40%', height: 4, borderRadius: 2, backgroundColor: BRAND.amber }, still ? null
            : css({ animationName: { from: { transform: [{ translateX: -barW * 0.4 }] }, to: { transform: [{ translateX: barW }] } }, animationDuration: '1300ms', animationTimingFunction: cubicBezier(0.45, 0, 0.55, 1), animationIterationCount: 'infinite' })]} />
        </View>
        <Text style={{ minHeight: 40, marginTop: 14, maxWidth: 360, textAlign: wide ? 'left' : 'center', color: BRAND.cream, opacity: 0.86, fontSize: 15, lineHeight: 20, fontWeight: '600' }}>{loadingTip()}</Text>
      </View>
    </Animated.View>
  );
}
