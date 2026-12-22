// Browser hosts (the single-file build and the Expo web app) start the 3D world here.
// The Three.js renderer draws the world on its own canvas under the 2D one; the 2D canvas keeps
// everything the rules put on screen (badges, bubbles, beams, darkness, rings, arrows).
// There is no 2D world any more: without WebGL 2 the host shows why instead (mobile/src/ui/No3D.tsx).
import { set3D } from './render';
import { Renderer3D } from './render3d';
import { setDollhouse, wantsDollhouse } from './dollhouse/look';

/**
 * Start the 3D world on `canvas` (which must sit directly under the 2D canvas, same size).
 * Returns a stop function, or null when WebGL 2 is not there (or the renderer would not start).
 * `onLost`: the GPU context went away (tab in the background on a low-memory phone); the world stops drawing.
 */
export function start3D(canvas: HTMLCanvasElement, onLost?: () => void): (() => void) | null {
  let r: Renderer3D;
  try {
    if (!document.createElement('canvas').getContext('webgl2')) return null;
    r = new Renderer3D(canvas);
  } catch { return null; }
  // The "dollhouse" art trial is off unless asked for (?look=dollhouse).
  setDollhouse(wantsDollhouse());
  set3D(r);
  const lost = (e: Event) => { e.preventDefault(); set3D(null); onLost?.(); };
  canvas.addEventListener('webglcontextlost', lost);
  return () => { canvas.removeEventListener('webglcontextlost', lost); set3D(null); r.dispose(); r.r.dispose(); };
}
