// Browser hosts (the single-file build and the Expo web app) start the 3D world here.
// The Three.js renderer draws the world on its own canvas under the 2D one; the 2D canvas keeps
// everything the rules put on screen (badges, bubbles, beams, darkness, rings, arrows).
// There is no 2D world any more: without WebGL 2 the host shows why instead (mobile/src/ui/No3D.tsx).
import { set3D } from './render';
import { Renderer3D } from './render3d';
import { hostLook } from './dollhouse/look';
import { PHONE_DETAIL } from './dollhouse/clay';
import { WATER } from './water';
import { gather } from './dollhouse/folk';
export { late as peopleLate } from './dollhouse/folk';

/**
 * Start the 3D world on `canvas` (which must sit directly under the 2D canvas, same size).
 * Returns a stop function, or null when WebGL 2 is not there (or the renderer would not start).
 * `onLost`: the GPU context went away (tab in the background on a low-memory phone); the world stops drawing.
 */
export function start3D(canvas: HTMLCanvasElement, onLost?: () => void): (() => void) | null {
  let r: Renderer3D;
  try {
    if (!document.createElement('canvas').getContext('webgl2')) return null;
    // A small touch screen gets the phone set of the dollhouse models (half the triangles, same outlines), and what water mirrors is drawn every other frame.
    const phone = navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 700;
    r = new Renderer3D(canvas, phone ? { detail: PHONE_DETAIL, mirror: { size: WATER.phone, every: 2 } } : {});
  } catch { return null; }
  // The "dollhouse" look is off unless asked for (settings, or ?look=dollhouse).
  hostLook(() => r.canDollhouse());
  set3D(r);
  // Everybody in the city, once the page itself has loaded (whoever is needed sooner comes at once).
  const early = setTimeout(() => void gather(30), 1200);
  const lost = (e: Event) => { e.preventDefault(); set3D(null); hostLook(null); onLost?.(); };
  canvas.addEventListener('webglcontextlost', lost);
  return () => { clearTimeout(early); canvas.removeEventListener('webglcontextlost', lost); set3D(null); hostLook(null); r.dispose(); r.r.dispose(); };
}
