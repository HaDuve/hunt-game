// The metro ride, live (metro audit, problem 5): a carriage cut open, on its own WebGL 2 canvas. One canvas for the whole session:
// a browser only lends a page a few GPU contexts, and the second ride starts at once.
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import type { WebGLRenderer } from 'three';
import { PHONE_DETAIL } from '../../../src/survival/dollhouse/clay';
import type { CarriageScene } from '../../../src/survival/dollhouse/carriage';
import { RIDE_EVERY, type CarriageProps, rideClock, rideFailed, rideScene, rideShown, stage } from './ridePicture';
import { u } from './theme';
import { useGameObj } from './useGame';

type Host = { canvas: HTMLCanvasElement; r: WebGLRenderer; sc: CarriageScene };
let host: Host | null = null;
function open(): Host {
  if (host) return host;
  const THREE = require('three') as typeof import('three'), canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const phone = navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 700;
  return (host = { canvas, r, sc: rideScene(phone ? PHONE_DETAIL : 1) });
}
/** Get it ready while you walk down the stairs, so the ride opens on the picture. */
export function warmCarriage() {
  if (host || !rideShown()) return;
  try { const o = open(); o.r.setSize(8, 8, false); void o.r.compileAsync(o.sc.scene, o.sc.cam).catch(() => {}); } catch (e) { rideFailed(e); }
}

export default function Carriage({ w: dw, h: dh, label, onFail }: CarriageProps) {
  const g = useGameObj(), calm = useReducedMotion(), box = useRef<HTMLDivElement | null>(null), [seen, setSeen] = useState(false);
  const w = Math.round(u(dw)), h = Math.round(u(dh));
  useEffect(() => {
    const fail = (e: unknown) => { rideFailed(e); onFail(); };
    let o: Host;
    try { o = open(); } catch (e) { fail(e); return; }
    const { canvas, r, sc } = o, clock = rideClock();
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(w, h, false);
    Object.assign(canvas.style, { width: '100%', height: '100%', display: 'block' });
    box.current!.appendChild(canvas);
    let raf = 0, last = -1e9, shown = false, still = false;
    const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); host = null; fail('lost'); };
    canvas.addEventListener('webglcontextlost', lost);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < RIDE_EVERY) return;
      last = now;
      // Paused: the picture stands still, so one frame of it is enough.
      const held = g.onHold();
      if (held && still) return;
      try { if (stage(sc, g, clock(now, held), w, h, calm)) { sc.draw(r); still = held; if (!shown) { shown = true; setSeen(true); } } } catch (e) { cancelAnimationFrame(raf); fail(e); }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); canvas.removeEventListener('webglcontextlost', lost); canvas.remove(); };
  }, [g, w, h, calm, onFail]);
  return <div ref={box} role="img" aria-label={label} style={{ width: '100%', height: '100%', opacity: seen ? 1 : 0, transitionProperty: 'opacity', transitionDuration: calm ? '0ms' : '200ms' }} />;
}
