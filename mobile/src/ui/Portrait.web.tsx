// A portrait drawn by the game's own figure code (decisions 80, 82), on a canvas.
import { useEffect, useRef } from 'react';
import { drawPortrait, Look } from '../../../src/survival/render';
import type { Appearance } from '../../../src/survival/meta';
import { RAW } from './theme';

export default function Portrait({ look, app, nemesis, w, h, radius = 12, ring, bare, full, fade, hood }: { look: Look; app?: Appearance; nemesis?: boolean; w: number; h: number; radius?: number; ring?: string; bare?: boolean; full?: boolean; fade?: boolean; hood?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    drawPortrait(ctx, w, h, look, app, { nemesis, bare, full, hood });
  }, [look, app, nemesis, w, h, bare, full, hood]);
  return <canvas ref={ref} style={{ width: w, height: h, borderRadius: radius, display: 'block', boxShadow: ring, flex: 'none', ...(fade ? FADE : null) }} />;
}
/** Fades out to the left and bottom (the end screen's art, decision 92). */
const FADE = {
  maskImage: `linear-gradient(90deg, transparent 5%, ${RAW.black} 55%), linear-gradient(0deg, transparent 0%, ${RAW.black} 40%)`, maskComposite: 'intersect',
  WebkitMaskImage: `linear-gradient(90deg, transparent 5%, ${RAW.black} 55%), linear-gradient(0deg, transparent 0%, ${RAW.black} 40%)`, WebkitMaskComposite: 'source-in',
} as const;
