// A portrait drawn by the game's own figure code (decisions 80, 82), on a canvas.
import { useEffect, useRef } from 'react';
import { drawPortrait, Look } from '../../../src/survival/render';
import type { Appearance } from '../../../src/survival/meta';

export default function Portrait({ look, app, nemesis, w, h, radius = 12, ring }: { look: Look; app?: Appearance; nemesis?: boolean; w: number; h: number; radius?: number; ring?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPortrait(ctx, w, h, look, app, { nemesis });
  }, [look, app, nemesis, w, h]);
  return <canvas ref={ref} style={{ width: w, height: h, borderRadius: radius, display: 'block', boxShadow: ring, flex: 'none' }} />;
}
