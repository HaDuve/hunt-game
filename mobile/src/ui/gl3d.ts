// iOS/Android host for the 3D world (decision 124, a spike behind Settings → Graphics).
// The Three.js renderer from the web build draws into an expo-gl view under the Skia canvas. expo-gl only takes
// raw pixel buffers, so every 2D drawing the renderer uses as a texture (ground, signs, glows, the figure sheet)
// is a recorded Skia picture that is rasterised here and uploaded as bytes.
// Store builds made before expo-gl was added don't have the native module: `has3D` is false there and nothing loads.
import { requireOptionalNativeModule } from 'expo';
import { AlphaType, ColorType, Skia, type SkSurface } from '@shopify/react-native-skia';
import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';
import { set3D } from '../../../src/survival/render';
import type { Surface2D } from '../../../src/survival/render3d';
import { SkiaLayer, type SkiaEnv } from '../canvas/skia2d';

export const has3D = !!requireOptionalNativeModule('ExpoGL');

/** The slice of expo-gl's context this file touches; Three.js uses the rest as a WebGL 2 context. */
export type GL = WebGL2RenderingContext & { endFrameEXP(): void; flushEXP(): void; drawingBufferWidth: number; drawingBufferHeight: number };
type GLViewProps = ViewProps & { msaaSamples?: number; onContextCreate(gl: GL): void };
/** Loaded on demand so a build without the native module never evaluates expo-gl. */
export const loadGLView = () => (require('expo-gl') as { GLView: ComponentType<GLViewProps> }).GLView;

const info = (w: number, h: number) => ({ width: w, height: h, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul });
/**
 * Rasterise a layer's picture to w x h RGBA bytes, bottom row first (the order GL wants, so no flip on upload).
 * A GPU surface when the JS thread has one, else CPU.
 */
let gpu = true;
function raster(layer: Surface2D, w: number, h: number, keep?: { surf?: SkSurface | null }): Uint8Array {
  const l = layer as unknown as SkiaLayer;
  const surf = keep?.surf ?? (gpu ? Skia.Surface.MakeOffscreen(w, h) : null) ?? Skia.Surface.Make(w, h);
  if (!surf) return new Uint8Array(w * h * 4);
  if (keep) keep.surf = surf;
  const c = surf.getCanvas(), pic = l.picture();
  c.clear(Skia.Color('transparent'));
  c.save();
  c.translate(0, h); c.scale(w / l.width, -h / l.height);
  if (pic) c.drawPicture(pic);
  c.restore();
  surf.flush();
  const px = surf.makeImageSnapshot().readPixels(0, 0, info(w, h));
  if (px instanceof Uint8Array) return px;
  // No readback from the GPU surface on this device: draw on the CPU from now on.
  if (gpu) { gpu = false; if (keep) keep.surf = null; return raster(layer, w, h, keep); }
  return new Uint8Array(w * h * 4);
}

/**
 * `begin` comes before a frame's GL calls and `present` after them. expo-gl queues GL calls for its own thread without
 * any limit, so when the GPU is slower than the JS loop (always in the iOS Simulator, where GL runs on the CPU) frames
 * pile up behind each other, the screen falls further and further behind and the world stays blank. `begin` waits until
 * the previous frame has been drawn, so at most one frame is in flight; the JS work of this frame still overlaps the
 * GPU work of the last one.
 */
export type Running3D = { stop(): void; begin(): void; present(): void; fps(): number };

/**
 * Start the 3D world on an expo-gl context. `width` is the view's layout width: the world is drawn at the
 * drawing buffer's own scale, since expo-gl's buffer can't be resized. Throws when the device can't do it.
 */
export function startNative3D(gl: GL, width: number, env: SkiaEnv): Running3D {
  // Three.js is only loaded when 3D is switched on.
  const THREE = require('three') as typeof import('three');
  const { Renderer3D, setHost3D } = require('../../../src/survival/render3d') as typeof import('../../../src/survival/render3d');
  const tex = (px: Uint8Array, w: number, h: number) => {
    const t = new THREE.DataTexture(px as Uint8Array<ArrayBuffer>, w, h, THREE.RGBAFormat);
    // Match what a canvas texture gets by default.
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  };
  setHost3D({
    surface: () => new SkiaLayer(env) as unknown as Surface2D,
    texture: (s) => { const keep = {}; const t = tex(raster(s, s.width, s.height, keep), s.width, s.height); t.userData.keep = keep; return t; },
    refresh: (t, s) => {
      (t.image as { data: Uint8Array }).data = raster(s, s.width, s.height, t.userData.keep);
      t.needsUpdate = true;
    },
    pixels: (s, w, h) => raster(s, w, h),
  });
  const dpr = gl.drawingBufferWidth / width;
  const canvas = {
    width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, clientWidth: width, clientHeight: gl.drawingBufferHeight / dpr, style: {},
    addEventListener() {}, removeEventListener() {}, getContext: () => gl,
  } as unknown as HTMLCanvasElement;
  // First pass of the spike: no MSAA (expo-gl has no multisampled render targets) and 8-bit colour.
  const r = new Renderer3D(canvas, { context: gl, antialias: false, ldr: true, dpr: () => dpr });
  let inFlight = false;
  set3D(r);
  return {
    stop() { set3D(null); try { r.r.dispose(); } catch { /* the context may already be gone */ } },
    // flushEXP blocks until the GL thread has run everything queued so far: here, the previous frame.
    begin() { if (inFlight) { gl.flushEXP(); inFlight = false; } },
    present() { gl.endFrameEXP(); inFlight = true; },
    fps: () => r.stats.fps,
  };
}
