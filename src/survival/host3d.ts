// Browser hosts (the single-file build and the Expo web app) turn the 3D world on here.
// The Three.js renderer draws the world on its own canvas under the 2D one; the 2D canvas keeps
// everything the rules put on screen (badges, bubbles, beams, darkness, rings, arrows).
// Native builds never import this file: they stay on the 2D renderer through Skia.
import { set3D } from './render';
import { Renderer3D } from './render3d';
import { hostLook } from './dollhouse/look';
import { PHONE_DETAIL } from './dollhouse/clay';

/** Players (or support) can force the classic 2D look: localStorage `stc_gfx` = `2d`. */
const wants2D = () => { try { return localStorage.getItem('stc_gfx') === '2d'; } catch { return false; } };

/**
 * Start the 3D world on `canvas` (which must sit directly under the 2D canvas, same size).
 * Returns a stop function, or null when WebGL 2 is not there or the player asked for 2D: the caller then
 * hides `canvas` and the game draws in 2D exactly as before.
 */
export function start3D(canvas: HTMLCanvasElement): (() => void) | null {
  if (wants2D()) return null;
  let r: Renderer3D;
  try {
    if (!document.createElement('canvas').getContext('webgl2')) return null;
    // A small touch screen gets the phone set of the dollhouse models (half the triangles, same outlines).
    const phone = navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 700;
    r = new Renderer3D(canvas, phone ? { detail: PHONE_DETAIL } : {});
  } catch { return null; }
  // The "dollhouse" look is off unless asked for (settings, or ?look=dollhouse).
  hostLook(() => r.canDollhouse());
  set3D(r);
  // A lost GPU context (tab in the background on a low-memory phone) falls back to 2D for the rest of the session.
  const lost = (e: Event) => { e.preventDefault(); set3D(null); hostLook(null); canvas.style.display = 'none'; };
  canvas.addEventListener('webglcontextlost', lost);
  return () => { canvas.removeEventListener('webglcontextlost', lost); set3D(null); hostLook(null); r.dispose(); r.r.dispose(); };
}
