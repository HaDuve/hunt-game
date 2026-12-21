// A portrait of the figure (decisions 80, 82; #57): a cached off-screen snapshot of the real 3D figure on the spotlight backdrop,
// or, when 3D is not available (or anything about it failed), the 2D drawing with its neon rim.
import { useEffect, useRef } from 'react';
import { Look, drawPortrait, portraitBackdrop, portraitFrame } from '../../../src/survival/render';
import { PORTRAIT_PX, PortraitCache, portraitRequest } from '../../../src/survival/portrait3d';
import type { Appearance } from '../../../src/survival/meta';
import { RAW, u } from './theme';

/** One snapshot per look, however many screens show it. */
const snaps = new PortraitCache<HTMLCanvasElement>();
let webgl: boolean | undefined;
/** The browser can draw 3D portraits when it has WebGL 2 and the player hasn't forced the classic look (localStorage `stc_gfx` = `2d`). */
function can3D(): boolean {
  if (webgl === undefined) {
    try {
      let ok = false;
      if (localStorage.getItem('stc_gfx') !== '2d') {
        // Probe, then release the context at once so the page keeps its contexts for the world.
        const gl = document.createElement('canvas').getContext('webgl2');
        ok = !!gl;
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
      }
      webgl = ok;
    } catch { webgl = false; }
  }
  return webgl;
}

/** Draw the portrait on `ctx` (W×H css px): the 3D snapshot if it can be had, else the 2D drawing. Never throws. */
export function paintPortrait(ctx: CanvasRenderingContext2D, W: number, H: number, look: Look, app: Appearance | undefined, o: { nemesis?: boolean; bare?: boolean; full?: boolean; hood?: string; rim?: string; cctv?: boolean }) {
  try {
    const req = portraitRequest(look, app, o, can3D(), snaps.failed);
    if (req.source === '3d') {
      const px = o.full ? PORTRAIT_PX.full : PORTRAIT_PX.head;
      const snap = snaps.get(req.key, () => {
        // Imported on first use: the three.js scene is only loaded once a portrait asks for it.
        const { renderPortraitCanvas } = require('../../../src/survival/portraitGL') as typeof import('../../../src/survival/portraitGL');
        return renderPortraitCanvas(req.model, px.w * 2, px.h * 2);
      });
      if (snap) {
        portraitBackdrop(ctx, W, H, o);
        const sh = H, sw = H * (snap.width / snap.height);
        ctx.drawImage(snap, (W - sw) / 2, 0, sw, sh);
        portraitFrame(ctx, W, H, look, o);
        return;
      }
    }
  } catch { /* any 3D failure: the 2D drawing below */ }
  ctx.clearRect(0, 0, W, H);
  drawPortrait(ctx, W, H, look, app, o);
}

/** `w` × `h` in design points: drawn at the Interface size's screen size, so it stays sharp. */
export default function Portrait({ look, app, nemesis, w: dw, h: dh, radius = 12, ring, bare, full, fade, hood, rim, cctv }: { rim?: string; cctv?: boolean; look: Look; app?: Appearance; nemesis?: boolean; w: number; h: number; radius?: number; ring?: string; bare?: boolean; full?: boolean; fade?: boolean; hood?: string }) {
  const w = Math.round(u(dw)), h = Math.round(u(dh));
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    paintPortrait(ctx, w, h, look, app, { nemesis, bare, full, hood, rim, cctv });
  }, [look, app, nemesis, w, h, bare, full, hood, rim, cctv]);
  return <canvas ref={ref} style={{ width: w, height: h, borderRadius: u(radius), display: 'block', boxShadow: ring, flex: 'none', ...(fade ? FADE : null) }} />;
}
/** Fades out to the left and bottom (the end screen's art, decision 92). */
const FADE = {
  maskImage: `linear-gradient(90deg, transparent 5%, ${RAW.black} 55%), linear-gradient(0deg, transparent 0%, ${RAW.black} 40%)`, maskComposite: 'intersect',
  WebkitMaskImage: `linear-gradient(90deg, transparent 5%, ${RAW.black} 55%), linear-gradient(0deg, transparent 0%, ${RAW.black} 40%)`, WebkitMaskComposite: 'source-in',
} as const;
