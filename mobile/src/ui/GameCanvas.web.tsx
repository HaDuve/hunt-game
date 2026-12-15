// Browser host: the original renderer on a real <canvas>, exactly like the single-file build
// (1.5× resolution cap, opaque context, CSS filters, frame pacing in the game loop).
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { useGameObj } from './useGame';
import { setLayerFactory } from '../../../src/survival/render';
import { NONE, cssFilter, filterTarget, stepFilter } from './canvasFilter';
import { useTapAndPinch } from './gestures';

export default function GameCanvas({ width, height }: { width: number; height: number }) {
  const g = useGameObj();
  const ref = useRef<HTMLCanvasElement | null>(null);
  const handlers = useTapAndPinch(g);
  useEffect(() => {
    setLayerFactory(() => document.createElement('canvas'));
    const c = ref.current!;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    c.width = Math.round(width * dpr); c.height = Math.round(height * dpr);
    const ctx = c.getContext('2d', { alpha: false })!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let raf = 0, f = NONE, last = performance.now(), css = '';
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!g.frame(now)) return;
      const ft = filterTarget(g.flags);
      f = stepFilter(f, ft.to, ft.secs, now - last); last = now;
      const want = cssFilter(f);
      if (want !== css) { c.style.filter = want; css = want; }
      g.draw(ctx, now);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [g, width, height]);
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height }} {...handlers}>
      <canvas ref={ref} style={{ width, height, display: 'block', touchAction: 'none' }} />
    </View>
  );
}
