// A portrait of the figure (decisions 80, 82; #57): a cached off-screen snapshot of the real 3D figure on the spotlight backdrop.
// There is no 2D figure any more: if a snapshot fails, the backdrop and frame show on their own.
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

/** Draw the portrait on `ctx` (W×H css px): the 3D snapshot on its backdrop and frame; without one, backdrop and frame only. Never throws.
 *  `again`: called once the person in it has arrived, to draw it then. */
export function paintPortrait(ctx: CanvasRenderingContext2D, W: number, H: number, look: Look, app: Appearance | undefined, o: { nemesis?: boolean; bare?: boolean; full?: boolean; hood?: string; rim?: string; cctv?: boolean; unmasked?: boolean }, again?: () => void) {
  try {
    const req = portraitRequest(look, app, o, can3D(), snaps.failed);
    if (req.source === '3d') {
      const px = o.full ? PORTRAIT_PX.full : PORTRAIT_PX.head;
      // Imported on first use: the three.js scene is only loaded once a portrait asks for it.
      const { awaited, renderPortraitCanvas } = require('../../../src/survival/portraitGL') as typeof import('../../../src/survival/portraitGL');
      const wait = snaps.has(req.key) ? null : awaited(req.model);
      if (wait) wait.then(again, () => {});
      const snap = wait ? null : snaps.get(req.key, () => renderPortraitCanvas(req.model, px.w * 2, px.h * 2));
      if (snap) {
        portraitBackdrop(ctx, W, H, o, look);
        const sh = H, sw = H * (snap.width / snap.height);
        ctx.drawImage(snap, (W - sw) / 2, 0, sw, sh);
        portraitFrame(ctx, W, H, look, o);
        return;
      }
    }
  } catch { /* any 3D failure: the empty frame below */ }
  ctx.clearRect(0, 0, W, H);
  try { portraitBackdrop(ctx, W, H, o, look); portraitFrame(ctx, W, H, look, o); } catch { /* nothing to show */ }
}

/** `w` × `h` in design points: drawn at the Interface size's screen size, so it stays sharp. */
export default function Portrait({ look, app, nemesis, w: dw, h: dh, radius = 12, ring, bare, full, fade, hood, rim, cctv, unmasked }: { /** An officer with the helmet off. */ unmasked?: boolean; rim?: string; cctv?: boolean; look: Look; app?: Appearance; nemesis?: boolean; w: number; h: number; radius?: number; ring?: string; bare?: boolean; full?: boolean; fade?: boolean; hood?: string }) {
  const w = Math.round(u(dw)), h = Math.round(u(dh));
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    let live = true;
    const paint = () => { if (!live) return; ctx.clearRect(0, 0, w, h); paintPortrait(ctx, w, h, look, app, { nemesis, bare, full, hood, rim, cctv, unmasked }, paint); };
    paint();
    return () => { live = false; };
  }, [look, app, nemesis, w, h, bare, full, hood, rim, cctv, unmasked]);
  return <canvas ref={ref} style={{ width: w, height: h, borderRadius: u(radius), display: 'block', boxShadow: ring, flex: 'none', ...(fade ? FADE : null) }} />;
}
/** Fades out to the left and bottom (the end screen's art, decision 92). */
const FADE = {
  maskImage: `linear-gradient(90deg, transparent 5%, ${RAW.black} 55%), linear-gradient(0deg, transparent 0%, ${RAW.black} 40%)`, maskComposite: 'intersect',
  WebkitMaskImage: `linear-gradient(90deg, transparent 5%, ${RAW.black} 55%), linear-gradient(0deg, transparent 0%, ${RAW.black} 40%)`, WebkitMaskComposite: 'source-in',
} as const;
