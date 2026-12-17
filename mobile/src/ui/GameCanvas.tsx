// iOS/Android host: the same renderer draws through the Skia 2D bridge into a recorded picture each
// frame; Skia replays it on the UI thread. Frame pacing is the game's own (decision 74).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Canvas, Picture, Skia, createPicture } from '@shopify/react-native-skia';
import { useSharedValue } from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { has3D, loadGLView, startNative3D, type GL, type Running3D } from './gl3d';
import { setLayerFactory } from '../../../src/survival/render';
import { Skia2D, SkiaLayer, SkiaEnv, recordFrame } from '../canvas/skia2d';
import { NONE, colorMatrix, filterTarget, isNone, stepFilter } from './canvasFilter';
import { useTapAndPinch } from './gestures';

export const skiaEnv: SkiaEnv = { Skia, families: { sans: ['System', 'sans-serif', 'Roboto'], mono: ['Menlo', 'monospace'] } };
const empty = createPicture(() => {});

export default function GameCanvas({ width, height }: { width: number; height: number }) {
  const g = useGameObj();
  const pic = useSharedValue(empty);
  const handlers = useTapAndPinch(g);
  const ctx = useMemo(() => new Skia2D(skiaEnv), []);
  // The 3D world (decision 124): an expo-gl view under this canvas, which then only keeps the overlays and is see-through.
  const want3 = useGame((x) => has3D && x.settings.gfx === '3d');
  const [failed, setFailed] = useState(false);
  const run3 = useRef<Running3D | null>(null);
  const on3 = want3 && !failed;
  const GLView = useMemo(() => (on3 ? loadGLView() : null), [on3]);
  const fail = useCallback((e: unknown) => {
    console.warn('3D world failed, back to 2D:', e);
    run3.current?.stop(); run3.current = null;
    g.setGfxNote(`3D could not start on this device: ${String((e as Error)?.message ?? e).slice(0, 140)}`);
    setFailed(true);
  }, [g]);
  const onGL = useCallback((gl: GL) => {
    try { run3.current?.stop(); run3.current = startNative3D(gl, width, skiaEnv); } catch (e) { fail(e); }
  }, [width, fail]);
  useEffect(() => { if (!want3) setFailed(false); }, [want3]);
  useEffect(() => { if (!on3) { run3.current?.stop(); run3.current = null; } }, [on3]);
  useEffect(() => () => { run3.current?.stop(); run3.current = null; }, []);
  useEffect(() => {
    setLayerFactory(() => new SkiaLayer(skiaEnv, ctx) as never);
    let raf = 0, f = NONE, last = performance.now(), noteAt = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!g.frame(now)) return;
      const ft = filterTarget(g.flags);
      f = stepFilter(f, ft.to, ft.secs, now - last); last = now;
      const draw = (c: CanvasRenderingContext2D) => {
        if (!run3.current) { g.draw(c, now); return; }
        try { run3.current.begin(); g.draw(c, now); run3.current.present(); } catch (e) { fail(e); }
        if (now - noteAt > 1000 && run3.current) { noteAt = now; g.setGfxNote(`3D is running at ${run3.current.fps()} frames per second.`); }
      };
      pic.value = recordFrame(skiaEnv, ctx, width, height, (c) => {
        if (isNone(f)) { draw(c); return; }
        // Desaturate, darken and blur the world the way the browser build's CSS filter does.
        const p = Skia.Paint();
        let filt = Skia.ImageFilter.MakeColorFilter(Skia.ColorFilter.MakeMatrix(colorMatrix(f)), null);
        if (f.blur > 0.05) filt = Skia.ImageFilter.MakeBlur(f.blur, f.blur, 0 as never, filt);
        p.setImageFilter(filt);
        ctx.canvas.saveLayer(p);
        draw(c);
        ctx.canvas.restore();
      });
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [g, ctx, width, height, pic, fail]);
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height }} {...handlers}>
      {GLView ? <GLView key={`${width}x${height}`} style={{ position: 'absolute', left: 0, top: 0, width, height }} msaaSamples={0} onContextCreate={onGL} /> : null}
      <Canvas style={{ position: 'absolute', left: 0, top: 0, width, height }} opaque={!on3}>
        <Picture picture={pic} />
      </Canvas>
    </View>
  );
}
