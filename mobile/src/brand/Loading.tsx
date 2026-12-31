// The app's loading screen: the poster, the logo, a light that sweeps under it, and one line from the guide. It takes over from the
// system's splash as soon as its picture is there, and fades when the city is drawn. The browser has its own (Loading.web.tsx).
import { useEffect, useState } from 'react';
import { Image, Text, View, useWindowDimensions } from 'react-native';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';
import { BRAND } from './colors';
import { Logo, logoHeight } from './Logo';
import { GIVE_UP_MS, isReady, loadingTip, onLoading, setReady } from './ready';
import { hideSplash } from './splash';

/** The shape of the two pictures. The tall one has a phone's screen in its middle and city on both sides for a tablet; the wide one is a
 *  phone's screen, and loses its left where a screen is less wide. */
const ART = { wide: [1955, 900], tall: [1500, 1955] } as const;
/** How much of the wide picture's height is dark roofs, where the bar and the line stand. */
const ROOFS = 0.2;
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
  const [pw, ph] = ART[wide ? 'wide' : 'tall'], k = Math.max(w / pw, h / ph), aw = pw * k, ah = ph * k;
  const art = { position: 'absolute', width: aw, height: ah, left: (w - aw) * (wide ? 1 : 0.5), top: wide ? (h - ah) * 0.3 : 0 } as const;
  const lines: 1 | 2 = h < 300 ? 1 : 2, tipW = Math.min(w * (wide ? 0.4 : 0.8), 360), barW = Math.min(tipW, 300);
  const lw = wide ? Math.max(w * 0.24, Math.min(w * 0.36, h * 0.86, w * 0.95 - h * 0.84)) : Math.min(w * 0.76, h * 0.36, 480); // beside the helmet, below the chin
  const logo = <View style={{ height: logoHeight(lw, lines) }}><Logo width={lw} lines={lines} ground={wide ? 'red' : 'ink'} /></View>;
  return (
    <Animated.View accessibilityRole="progressbar" accessibilityLabel="Survive the City" accessibilityLiveRegion="polite" pointerEvents={done ? 'none' : 'auto'}
      style={[fill, { zIndex: 200, backgroundColor: BRAND.red, overflow: 'hidden', opacity: done ? 0 : 1 }, css({ transitionProperty: 'opacity', transitionDuration: `${FADE_MS}ms` })]}>
      <Animated.View style={[fill, { transformOrigin: 'bottom' }, still ? null : css({ animationName: { from: { transform: [{ scale: 1 }] }, to: { transform: [{ scale: 1.04 }] } }, animationDuration: '9s', animationTimingFunction: 'ease-out', animationFillMode: 'both' })]}>
        <Image source={wide ? require('../../assets/loading-wide.png') : require('../../assets/loading-tall.png')} onLoad={hideSplash} resizeMode="cover" fadeDuration={0} style={art} />
      </Animated.View>
      {wide ? <View style={{ position: 'absolute', left: w * 0.05, top: 0, bottom: h * ROOFS, justifyContent: 'center' }}>{logo}</View> : null}
      <View style={{ position: 'absolute', left: wide ? w * 0.05 : 0, right: wide ? undefined : 0, bottom: wide ? Math.max(10, h * 0.035) : Math.max(28, h * 0.07), alignItems: wide ? 'flex-start' : 'center' }}>
        {wide ? null : logo}
        <View style={{ width: barW, height: 4, borderRadius: 2, marginTop: wide ? 0 : 22, overflow: 'hidden', backgroundColor: `${BRAND.bone}2e` }}>
          <Animated.View style={[{ width: still ? '100%' : '40%', height: 4, borderRadius: 2, backgroundColor: BRAND.red }, still ? null
            : css({ animationName: { from: { transform: [{ translateX: -barW * 0.4 }] }, to: { transform: [{ translateX: barW }] } }, animationDuration: '1300ms', animationTimingFunction: cubicBezier(0.45, 0, 0.55, 1), animationIterationCount: 'infinite' })]} />
        </View>
        <Text style={{ minHeight: 40, marginTop: wide ? 10 : 14, width: tipW, textAlign: wide ? 'left' : 'center', color: BRAND.bone, fontSize: 15, lineHeight: 20, fontWeight: '600' }}>{loadingTip()}</Text>
      </View>
    </Animated.View>
  );
}
