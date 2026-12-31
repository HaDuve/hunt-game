// iOS/Android host: the 3D world on an expo-gl view (decision 124), and the overlays through the Skia 2D bridge into a recorded
// picture each frame, which Skia replays on the UI thread on top. Frame pacing is the game's own (decision 74). There is no 2D
// world: a build without expo-gl, or a GPU that won't start, gets No3D.tsx's message instead.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { Canvas, Picture, Skia, createPicture } from '@shopify/react-native-skia';
import { useSharedValue } from 'react-native-reanimated';
import { useGameObj } from './useGame';
import { set3DProblem, useNo3D } from './No3D';
import { worldDrawn } from '../brand/ready';
import { has3D, loadGLView, startNative3D, type GL, type Running3D } from './gl3d';
import { setLayerFactory } from '../../../src/survival/render';
import { Skia2D, SkiaLayer, SkiaEnv, recordFrame } from '../canvas/skia2d';
import { NONE, colorMatrix, filterTarget, isNone, stepFilter } from './canvasFilter';
import { useTapAndPinch } from './gestures';
import { reportError } from '../platform/observe';

export const skiaEnv: SkiaEnv = { Skia, families: { sans: ['System', 'sans-serif', 'Roboto'], mono: ['Menlo', 'monospace'] } };
const empty = createPicture(() => {});

export default function GameCanvas({ width, height }: { width: number; height: number }) {
  const g = useGameObj();
  const pic = useSharedValue(empty);
  const handlers = useTapAndPinch(g);
  const ctx = useMemo(() => new Skia2D(skiaEnv), []);
  // The 3D world (decision 124): an expo-gl view under this canvas, which only keeps the overlays and is see-through.
  const problem = useNo3D();
  const run3 = useRef<Running3D | null>(null);
  const on3 = has3D && !problem;
  const GLView = useMemo(() => (on3 ? loadGLView() : null), [on3]);
  useEffect(() => { if (!has3D) set3DProblem('update'); }, []);
  const fail = useCallback((e: unknown) => {
    console.warn('3D world failed:', e);
    reportError(e, '3d-world');
    run3.current?.stop(); run3.current = null;
    set3DProblem('failed');
  }, []);
  const onGL = useCallback((gl: GL) => {
    try { run3.current?.stop(); run3.current = startNative3D(gl, width, skiaEnv); } catch (e) { fail(e); }
  }, [width, fail]);
  useEffect(() => { if (!on3) { run3.current?.stop(); run3.current = null; } }, [on3]);
  useEffect(() => () => { run3.current?.stop(); run3.current = null; }, []);
  useEffect(() => {
    setLayerFactory(() => new SkiaLayer(skiaEnv, ctx) as never);
    let raf = 0, f = NONE, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!g.frame(now) || !g.worldDue(now)) return;
      const ft = filterTarget(g.flags);
      f = stepFilter(f, ft.to, ft.secs, now - last); last = now;
      const draw = (c: CanvasRenderingContext2D) => {
        if (!run3.current) { g.draw(c, now); return; }
        try { g.draw(c, now); run3.current.present(); worldDrawn(run3.current.late()); } catch (e) { fail(e); }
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
      <Canvas style={{ position: 'absolute', left: 0, top: 0, width, height }}>
        <Picture picture={pic} />
      </Canvas>
    </View>
  );
}
