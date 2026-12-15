// iOS/Android host: the same renderer draws through the Skia 2D bridge into a recorded picture each
// frame; Skia replays it on the UI thread. Frame pacing is the game's own (decision 74).
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { Canvas, Picture, Skia, createPicture } from '@shopify/react-native-skia';
import { useSharedValue } from 'react-native-reanimated';
import { useGameObj } from './useGame';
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
  useEffect(() => {
    setLayerFactory(() => new SkiaLayer(skiaEnv, ctx) as never);
    let raf = 0, f = NONE, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!g.frame(now)) return;
      const ft = filterTarget(g.flags);
      f = stepFilter(f, ft.to, ft.secs, now - last); last = now;
      pic.value = recordFrame(skiaEnv, ctx, width, height, (c) => {
        if (isNone(f)) { g.draw(c, now); return; }
        // Desaturate, darken and blur the world the way the browser build's CSS filter does.
        const p = Skia.Paint();
        let filt = Skia.ImageFilter.MakeColorFilter(Skia.ColorFilter.MakeMatrix(colorMatrix(f)), null);
        if (f.blur > 0.05) filt = Skia.ImageFilter.MakeBlur(f.blur, f.blur, 0 as never, filt);
        p.setImageFilter(filt);
        ctx.canvas.saveLayer(p);
        g.draw(c, now);
        ctx.canvas.restore();
      });
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [g, ctx, width, height, pic]);
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height }} {...handlers}>
      <Canvas style={{ width, height }} opaque>
        <Picture picture={pic} />
      </Canvas>
    </View>
  );
}
