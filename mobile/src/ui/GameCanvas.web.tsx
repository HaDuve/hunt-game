// Browser host: the world is drawn in 3D (Three.js, decision 122) on a WebGL 2 canvas, and the see-through 2D canvas on top
// keeps the overlays (1.5× resolution cap, CSS filters, frame pacing in the game loop). Without WebGL 2 there is no world:
// No3D.tsx says why.
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { useGameObj } from './useGame';
import { setLayerFactory } from '../../../src/survival/render';
import { start3D } from '../../../src/survival/host3d';
import { NONE, cssFilter, filterTarget, stepFilter } from './canvasFilter';
import { useTapAndPinch } from './gestures';
import { hints } from './hint';
import { set3DProblem } from './No3D';

export default function GameCanvas({ width, height }: { width: number; height: number }) {
  const g = useGameObj();
  const ref = useRef<HTMLCanvasElement | null>(null);
  const ref3 = useRef<HTMLCanvasElement | null>(null);
  const handlers = useTapAndPinch(g);
  useEffect(() => {
    setLayerFactory(() => document.createElement('canvas'));
    const c = ref.current!, c3 = ref3.current!;
    const stop3D = start3D(c3, () => set3DProblem('failed'));
    if (!stop3D) set3DProblem('browser');
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    c.width = Math.round(width * dpr); c.height = Math.round(height * dpr);
    const ctx = c.getContext('2d', { alpha: true })!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let raf = 0, f = NONE, last = performance.now(), css = '';
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!g.frame(now)) return;
      const ft = filterTarget(g.flags);
      f = stepFilter(f, ft.to, ft.secs, now - last); last = now;
      const want = cssFilter(f);
      if (want !== css) { c.style.filter = want; c3.style.filter = want; css = want; }
      g.draw(ctx, now);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); stop3D?.(); };
  }, [g, width, height]);
  // A mouse over the city (interactability pass, Dec 2026): what's under it glows, a pointer over anything usable, and a
  // tooltip naming what a click would do. Hunters glow red and the crew in their colour, with no tooltip.
  const lastTip = useRef<{ tip: string | null; x: number; y: number }>({ tip: null, x: 0, y: 0 });
  const onMove = (e: { nativeEvent: MouseEvent } | MouseEvent) => {
    const ev = ('nativeEvent' in e ? e.nativeEvent : e) as MouseEvent, c = ref.current;
    if (!c || g.controlMode !== 'mouse') return;
    const r = c.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    const h = g.hover({ x, y });
    c.style.cursor = h.pointer ? 'pointer' : '';
    const l = lastTip.current;
    if (h.tip !== l.tip || (h.tip && Math.hypot(x - l.x, y - l.y) > 28)) {
      lastTip.current = { tip: h.tip, x, y };
      if (h.tip) hints.show('city', h.tip, { x: ev.clientX - 1, y: ev.clientY - 18, w: 2, h: 2 }); else hints.hide('city');
    }
  };
  const onLeave = () => { g.hover(null); lastTip.current = { tip: null, x: 0, y: 0 }; hints.hide('city'); if (ref.current) ref.current.style.cursor = ''; };
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height }} {...handlers}>
      <canvas ref={ref3} style={{ position: 'absolute', left: 0, top: 0, width, height, display: 'block', touchAction: 'none' }} />
      <canvas ref={ref} onMouseMove={onMove as never} onMouseLeave={onLeave} onMouseDown={() => hints.hide('city')} style={{ position: 'absolute', left: 0, top: 0, width, height, display: 'block', touchAction: 'none' }} />
    </View>
  );
}
