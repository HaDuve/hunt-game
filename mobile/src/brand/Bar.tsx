// The loading bar: how far it really is. A flat stripe keeps running through it, so it is alive even where one step takes longer.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';
import { BRAND } from './colors';

const css = (s: Record<string, unknown>) => s as never;
/** How far the bar creeps by itself before the first real number is there, and how long that takes. */
export const CREEP = { to: 0.22, ms: 5000 } as const;
/** `k`: 0 to 1; 0 is "no number yet". `still`: reduced motion, no stripe. */
export function Bar({ k, width, still = false, height = 4 }: { k: number; width: number; still?: boolean; height?: number }) {
  // It starts empty, and what comes after is a move from there.
  const [on, setOn] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(id); }, []);
  const at = !on ? 0 : k || CREEP.to, stripe = Math.max(24, width * 0.16);
  return (
    <View style={{ width, height, borderRadius: height / 2, overflow: 'hidden', backgroundColor: `${BRAND.bone}2e` }}>
      <Animated.View style={[{ width, height, borderRadius: height / 2, overflow: 'hidden', backgroundColor: BRAND.red, transform: [{ translateX: (at - 1) * width }] },
        css({ transitionProperty: 'transform', transitionDuration: `${k ? 420 : CREEP.ms}ms`, transitionTimingFunction: k ? 'ease-out' : cubicBezier(0.1, 0.6, 0.3, 1) })]}>
        {still ? null : <Animated.View style={[{ width: stripe, height, backgroundColor: BRAND.bone, opacity: 0.55 },
          css({ animationName: { from: { transform: [{ translateX: -stripe }] }, to: { transform: [{ translateX: width }] } }, animationDuration: '1500ms', animationTimingFunction: 'linear', animationIterationCount: 'infinite' })]} />}
      </Animated.View>
    </View>
  );
}
