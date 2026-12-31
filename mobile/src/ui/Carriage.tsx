// The metro ride, live (metro audit, problem 5), on iOS and Android: a carriage cut open, on its own expo-gl view.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { PHONE_DETAIL } from '../../../src/survival/dollhouse/clay';
import { type GL, has3D, loadGLView, rendererOn } from './gl3d';
import { RIDE_EVERY, type CarriageProps, rideClock, rideFailed, rideScene, rideShown, stage } from './ridePicture';
import { useGameObj } from './useGame';
import { reportError } from '../platform/observe';

const failed = (e: unknown) => { rideFailed(e); reportError(e, 'metro ride'); };

/** Build the scene while you walk down the stairs, so the ride opens on the picture. */
export function warmCarriage() {
  if (!has3D || !rideShown()) return;
  try { rideScene(PHONE_DETAIL); } catch (e) { failed(e); }
}

export default function Carriage({ w, h, label, onFail }: CarriageProps) {
  const g = useGameObj(), calm = useReducedMotion(), still = useRef(calm), [seen, setSeen] = useState(false), stop = useRef<(() => void) | null>(null);
  still.current = calm;
  const GLView = useMemo(() => (has3D ? loadGLView() : null), []);
  const fail = useCallback((e: unknown) => { stop.current?.(); stop.current = null; failed(e); onFail(); }, [onFail]);
  useEffect(() => { if (!GLView) fail('gl'); return () => { stop.current?.(); stop.current = null; }; }, [GLView, fail]);
  const onGL = useCallback((gl: GL) => {
    stop.current?.();
    try {
      const r = rendererOn(gl), sc = rideScene(PHONE_DETAIL), clock = rideClock(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      let raf = 0, last = -1e9, shown = false, busy = false, pic = false;
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        if (now - last < RIDE_EVERY) return;
        last = now;
        // Paused: the picture stands still, so one frame of it is enough.
        const held = g.onHold();
        if (held && pic) return;
        try {
          if (!stage(sc, g, clock(now, held), W, H, still.current)) return;
          // Never more than one frame waiting for the GPU (gl3d.ts, `present`).
          if (busy) gl.flushEXP();
          sc.draw(r); gl.endFrameEXP(); busy = true; pic = held;
          if (!shown) { shown = true; setSeen(true); }
        } catch (e) { fail(e); }
      };
      raf = requestAnimationFrame(loop);
      // The scene stays for the next ride; what it holds on this view's GPU context goes with the view.
      stop.current = () => { cancelAnimationFrame(raf); try { sc.dispose(); r.dispose(); } catch { /* the context may already be gone */ } };
    } catch (e) { fail(e); }
  }, [g, fail]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flex: 1, opacity: seen ? 1 : 0 }}>
      {GLView ? <GLView key={`${w}x${h}`} style={{ flex: 1 }} msaaSamples={4} onContextCreate={onGL} /> : null}
    </View>
  );
}
