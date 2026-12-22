// Renders the same game frames twice in one browser page: once on a real HTML canvas, once through the Skia 2D bridge
// (CanvasKit, the same Skia that ships on iOS/Android), and reports how many pixels differ. The world itself is 3D (a
// stand-in renderer here draws nothing), so what is compared is everything the 2D layer puts on top of it: rings,
// markers, plates, badges, beams, the night veil, and the portrait backdrop and frame.
import CanvasKitInit from 'canvaskit-wasm/bin/full/canvaskit.js';
import { JsiSkApi } from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';
import { Skia2D, SkiaLayer, recordFrame } from '../../src/canvas/skia2d';
import { drawWorld, portraitBackdrop, portraitFrame, resetAnims, set3D, setLayerFactory, tileToCell, View } from '../../../src/survival/render';
import { newSim, tick } from '../../../src/survival/sim';
import { newMeta, planRun } from '../../../src/survival/meta';

declare const window: any;
window.runParity = async (wasmUrl: string, fontUrls: string[], cases: { seed: number; minutes: number; w: number; h: number; tw: number }[]) => {
  const CK = await CanvasKitInit({ locateFile: () => wasmUrl });
  const Skia = JsiSkApi(CK) as any;
  const provider = Skia.TypefaceFontProvider.Make();
  for (const u of fontUrls) {
    const buf = await (await fetch(u)).arrayBuffer();
    const tf = Skia.Typeface.MakeFreeTypeFaceFromData(Skia.Data.fromBytes(new Uint8Array(buf)));
    provider.registerFont(tf, 'DejaVu Sans');
  }
  const env = { Skia, provider, families: { sans: ['DejaVu Sans'], mono: ['DejaVu Sans'] } };
  const out: any[] = [];
  set3D({ frame: () => undefined, sceneDpr: () => 1, figEveryMs: 0, groundRes: 8, fxOn: true } as any);
  for (const c of cases) {
    const meta = newMeta();
    const s = newSim(c.seed, planRun(meta, c.seed));
    for (let m = 0; m < c.minutes; m += 0.25) tick(s, 0.25);
    const view: View = { w: c.w, h: c.h, tw: c.tw, cam: tileToCell(s.runner.pos), cy: c.h * 0.5, top: 80, bottom: c.h - 120 };
    const now = 12345;
    // Wall fades and walking animations ease over frames: settle them first, so both renders see the same state.
    const warm = document.createElement('canvas'); warm.width = c.w; warm.height = c.h;
    setLayerFactory(() => document.createElement('canvas'));
    for (let k = 0; k < 120; k++) drawWorld(warm.getContext('2d')!, view, s, now, 33, [], null, null);
    // 1) the browser canvas, the original path
    const cv = document.createElement('canvas'); cv.width = c.w; cv.height = c.h;
    const g = cv.getContext('2d', { alpha: false })!;
    setLayerFactory(() => document.createElement('canvas'));
    drawWorld(g, view, s, now, 33, [], null, null);
    const a = g.getImageData(0, 0, c.w, c.h).data;
    // 2) the Skia bridge
    const ctx = new Skia2D(env as any);
    setLayerFactory(() => new SkiaLayer(env as any, ctx) as any);
    const pic = recordFrame(env as any, ctx, c.w, c.h, (x) => drawWorld(x, view, s, now, 33, [], null, null));
    const surf = Skia.Surface.Make(c.w, c.h)!;
    surf.getCanvas().drawPicture(pic); surf.flush();
    const img = surf.makeImageSnapshot();
    const b = img.readPixels(0, 0, { width: c.w, height: c.h, colorType: 4, alphaType: 1 }) as Uint8Array;
    let diff = 0, big = 0;
    const dimg = new Uint8ClampedArray(a.length);
    for (let i = 0; i < a.length; i += 4) {
      const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
      if (d > 16) diff++;
      if (d > 64) big++;
      dimg[i] = d > 16 ? 255 : a[i] * 0.3; dimg[i + 1] = a[i + 1] * 0.3; dimg[i + 2] = a[i + 2] * 0.3; dimg[i + 3] = 255;
    }
    const toUrl = (px: Uint8ClampedArray | Uint8Array) => { const k = document.createElement('canvas'); k.width = c.w; k.height = c.h; k.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px), c.w, c.h), 0, 0); return k.toDataURL(); };
    out.push({ ...c, px: c.w * c.h, diff, big, canvas: cv.toDataURL(), skia: toUrl(b), diffImg: toUrl(dimg) });
  }
  // Portraits.
  const P = { w: 96, h: 118 };
  const pc = document.createElement('canvas'); pc.width = P.w; pc.height = P.h;
  const both = (x: CanvasRenderingContext2D) => { portraitBackdrop(x, P.w, P.h, { nemesis: true }); portraitFrame(x, P.w, P.h, 'hunter', { nemesis: true }); };
  both(pc.getContext('2d')!);
  const ctx = new Skia2D(env as any);
  const pic = recordFrame(env as any, ctx, P.w, P.h, both);
  const surf = Skia.Surface.Make(P.w, P.h)!; surf.getCanvas().drawPicture(pic); surf.flush();
  const pb = surf.makeImageSnapshot().readPixels(0, 0, { width: P.w, height: P.h, colorType: 4, alphaType: 1 }) as Uint8Array;
  const pa = pc.getContext('2d')!.getImageData(0, 0, P.w, P.h).data;
  let pd = 0; for (let i = 0; i < pa.length; i += 4) if (Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2])) > 16) pd++;
  out.push({ portrait: true, px: P.w * P.h, diff: pd });
  return out;
};
