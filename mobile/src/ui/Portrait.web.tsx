// A portrait of the figure (decisions 80, 82; #57): a cached off-screen snapshot of the real 3D figure on the spotlight backdrop.
// Until it is there the lit backdrop breathes slowly; if it fails, the backdrop and frame show on their own.
import { useEffect, useRef } from 'react';
import { Look, portraitBackdrop, portraitFrame } from '../../../src/survival/render';
import { PORTRAIT_PX, PortraitCache, portraitRequest } from '../../../src/survival/portrait3d';
import type { Appearance } from '../../../src/survival/meta';
import { RAW, u } from './theme';

/** One snapshot per look, however many screens show it. */
const snaps = new PortraitCache<HTMLCanvasElement>();
let webgl: boolean | undefined;
/** The browser can draw 3D portraits when it has WebGL 2. */
function can3D(): boolean {
  if (webgl === undefined) {
    try {
      // Probe, then release the context at once so the page keeps its contexts for the world.
      const gl = document.createElement('canvas').getContext('webgl2');
      webgl = !!gl;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch { webgl = false; }
  }
  return webgl;
}

type Opts = { nemesis?: boolean; bare?: boolean; full?: boolean; hood?: string; rim?: string; cctv?: boolean; unmasked?: boolean };
const FADE_MS = 240;
/** Portraits are drawn one per frame, so a screen full of faces opens at once and they come in one after the other. */
const queue: (() => void)[] = [];
let busy = false;
function next() {
  const job = queue.shift(); if (!job) { busy = false; return; }
  try { job(); } finally { requestAnimationFrame(next); }
}
function enqueue(job: () => void, first: boolean) { if (first) queue.unshift(job); else queue.push(job); if (!busy) { busy = true; requestAnimationFrame(next); } }

/** The snapshot of this look: at once if it is there, else once the people in it have arrived and its turn has come. Null: no picture on this device. */
function snapshot(req: ReturnType<typeof portraitRequest>, full: boolean, first: boolean): HTMLCanvasElement | null | Promise<HTMLCanvasElement | null> {
  if (req.source !== '3d') return null;
  const hit = snaps.peek(req.key); if (hit) return hit;
  // Imported on first use: the three.js scene is only loaded once a portrait asks for it.
  const { awaited, renderPortraitCanvas } = require('../../../src/survival/portraitGL') as typeof import('../../../src/survival/portraitGL');
  const px = full ? PORTRAIT_PX.full : PORTRAIT_PX.head;
  const draw = () => new Promise<HTMLCanvasElement | null>((done) => enqueue(() => {
    let c: HTMLCanvasElement | null = null;
    try { c = snaps.get(req.key, () => renderPortraitCanvas(req.model, px.w * 2, px.h * 2)); } finally { done(c); }
  }, first));
  // The people did not arrive (offline): the backdrop rests, and the next screen with this face tries again.
  return (awaited(req.model) ?? Promise.resolve()).then(draw, () => null);
}

/** Backdrop, person and frame. `k`: how much of the person is there. Never throws. */
function paint(ctx: CanvasRenderingContext2D, W: number, H: number, look: Look, o: Opts, snap: HTMLCanvasElement | null, k: number) {
  ctx.clearRect(0, 0, W, H);
  try {
    portraitBackdrop(ctx, W, H, o, look);
    if (snap) { const sw = H * (snap.width / snap.height); ctx.globalAlpha = k; ctx.drawImage(snap, (W - sw) / 2, 0, sw, H); ctx.globalAlpha = 1; }
    portraitFrame(ctx, W, H, look, o);
  } catch { /* nothing to show */ }
}

/** `w` × `h` in design points: drawn at the Interface size's screen size, so it stays sharp. */
export default function Portrait({ look, app, nemesis, w: dw, h: dh, radius = 12, ring, bare, full, fade, hood, rim, cctv, unmasked, first }: { /** Drawn before the other faces on the screen: the picked one. */ first?: boolean; /** An officer with the helmet off. */ unmasked?: boolean; rim?: string; cctv?: boolean; look: Look; app?: Appearance; nemesis?: boolean; w: number; h: number; radius?: number; ring?: string; bare?: boolean; full?: boolean; fade?: boolean; hood?: string }) {
  const w = Math.round(u(dw)), h = Math.round(u(dh));
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d')!, o: Opts = { nemesis, bare, full, hood, rim, cctv, unmasked };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let raf = 0, live = true;
    const got = snapshot(portraitRequest(look, app, o, can3D(), snaps.failed), !!full, !!first);
    if (!(got instanceof Promise)) { paint(ctx, w, h, look, o, got, 1); return; }
    paint(ctx, w, h, look, o, null, 0);
    const wait = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? null : c.animate?.([{ opacity: 1 }, { opacity: 0.55 }], { duration: 900, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    void got.then((snap) => {
      wait?.cancel();
      let t0 = 0;
      const step = (now: number) => { t0 ||= now; const k = Math.min(1, (now - t0) / FADE_MS); paint(ctx, w, h, look, o, snap, k); if (k < 1) raf = requestAnimationFrame(step); };
      if (live) raf = requestAnimationFrame(step);
    });
    return () => { live = false; wait?.cancel(); cancelAnimationFrame(raf); };
  }, [look, app, nemesis, w, h, bare, full, hood, rim, cctv, unmasked]);
  return <canvas ref={ref} style={{ width: w, height: h, borderRadius: u(radius), display: 'block', boxShadow: ring, flex: 'none', ...(fade ? FADE : null) }} />;
}
/** Fades out to the left and bottom (the end screen's art, decision 92). */
const FADE = {
  maskImage: `linear-gradient(90deg, transparent 5%, ${RAW.black} 55%), linear-gradient(0deg, transparent 0%, ${RAW.black} 40%)`, maskComposite: 'intersect',
  WebkitMaskImage: `linear-gradient(90deg, transparent 5%, ${RAW.black} 55%), linear-gradient(0deg, transparent 0%, ${RAW.black} 40%)`, WebkitMaskComposite: 'source-in',
} as const;
