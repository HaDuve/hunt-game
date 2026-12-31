// iOS/Android host for the 3D world (decisions 124–125). On wherever the build has expo-gl; without it, or if it fails, No3D.tsx explains.
// The Three.js renderer from the web build draws into an expo-gl view under the Skia canvas. expo-gl only takes
// raw pixel buffers, so every 2D drawing the renderer uses as a texture (ground, signs, glows, the figure sheet)
// is a recorded Skia picture that is rasterised here and uploaded as bytes.
// Store builds made before expo-gl was added don't have the native module: `has3D` is false there and nothing loads.
import { requireOptionalNativeModule } from 'expo';
import { AlphaType, ColorType, FilterMode, MipmapMode, Skia, type SkSurface } from '@shopify/react-native-skia';
import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';
import { set3D } from '../../../src/survival/render';
import { hostLook } from '../../../src/survival/dollhouse/look';
import { WATER } from '../../../src/survival/water';
import { PHONE_DETAIL } from '../../../src/survival/dollhouse/clay';
import { flipRows, hasVisiblePixels } from '../../../src/survival/portrait3d';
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
 * `cpu`: draw on the CPU. Used for the figure sheet, redrawn many times a second: reading pixels back from a GPU surface
 * stalls the JS thread until Skia's GPU work is done, which costs more than drawing a few dozen small figures.
 */
let gpu = true;
function raster(layer: Surface2D, w: number, h: number, keep?: { surf?: SkSurface | null }, cpu = false): Uint8Array {
  const l = layer as unknown as SkiaLayer;
  const surf = keep?.surf ?? (gpu && !cpu ? Skia.Surface.MakeOffscreen(w, h) : null) ?? Skia.Surface.Make(w, h);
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
  if (gpu && !cpu) { gpu = false; if (keep) keep.surf = null; return raster(layer, w, h, keep); }
  return new Uint8Array(w * h * 4);
}

/**
 * `present` comes after a frame. expo-gl queues GL calls for its own thread without any limit, so when the GPU is slower
 * than the JS loop (always in the iOS Simulator, where GL runs on the CPU) frames pile up, the screen falls further and
 * further behind and the world stays blank. So right before the next frame's first GL call the renderer waits until the
 * previous frame has been drawn: at most one frame is in flight, and all of the frame's JS work before its GL calls
 * (the simulation, the 2D overlays, building the figure sheet) overlaps the GPU work of the last one.
 */
export type Running3D = { stop(): void; present(): void; /** People in the picture who are still on their way (folk.ts). */ late(): number };

/** Phones unpack the pictures on real people (dollhouse/folk.ts) with Skia, at half size: a person is 80 points tall in the street. */
function hostPeople() {
  const { setDecoder } = require('../../../src/survival/dollhouse/folk') as typeof import('../../../src/survival/dollhouse/folk'), THREE = require('three') as typeof import('three');
  setDecoder(async (webp, w, h) => {
    const img = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBase64(webp)), W = w >> 1, H = h >> 1, surf = Skia.Surface.Make(W, H);
    if (!img || !surf) throw new Error('no picture');
    // Straight copy, top row first, averaged down.
    surf.getCanvas().drawImageRectOptions(img, { x: 0, y: 0, width: w, height: h }, { x: 0, y: 0, width: W, height: H }, FilterMode.Linear, MipmapMode.Linear); surf.flush();
    const px = surf.makeImageSnapshot().readPixels(0, 0, info(W, H)); img.dispose(); surf.dispose();
    if (!(px instanceof Uint8Array)) throw new Error('no pixels');
    return new THREE.DataTexture(px as Uint8Array<ArrayBuffer>, W, H, THREE.RGBAFormat);
  });
}

/** The scene is drawn at 2 device pixels per point at most (3x phones are scaled up in the final pass): about 45% fewer pixels at 120 fps. */
const SCENE_DPR = 2;
/** Figure poses are redrawn at most about 30 times a second (each redraw reads ~600 KB back from Skia: garbage the phone has to collect); positions still move every frame. */
const FIG_EVERY_MS = 30;
/** Sun shadow map: 2048² cost a phone GPU 19–29 ms whenever it was redrawn (walls fading, the sun moving). */
const SHADOW_MAP = 1024;

/** expo-gl only knows UNPACK_FLIP_Y_WEBGL and UNPACK_ALIGNMENT and console.logs a warning for every other parameter.
 *  Three.js sets two more on every texture upload, so drop them here: expo-gl ignores them anyway. */
function quiet(gl: GL) {
  const pixelStorei = gl.pixelStorei.bind(gl);
  gl.pixelStorei = (pname: number, param: number | boolean) => {
    if (pname === 0x9240 /* UNPACK_FLIP_Y_WEBGL */ || pname === 0x0cf5 /* UNPACK_ALIGNMENT */) pixelStorei(pname, param as number);
  };
}
/** A plain Three.js renderer that fills a small expo-gl view of its own (the metro ride, Carriage.tsx). */
export function rendererOn(gl: GL): import('three').WebGLRenderer {
  quiet(gl); hostPeople();
  const THREE = require('three') as typeof import('three'), width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
  const canvas = { width, height, clientWidth: width, clientHeight: height, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => gl } as unknown as HTMLCanvasElement;
  const r = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false, stencil: false });
  r.setPixelRatio(1); r.setSize(width, height, false);
  return r;
}

/**
 * Start the 3D world on an expo-gl context. `width` is the view's layout width: the world is drawn at the
 * drawing buffer's own scale, since expo-gl's buffer can't be resized. Throws when the device can't do it.
 */
export function startNative3D(gl: GL, width: number, env: SkiaEnv): Running3D {
  quiet(gl);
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
      (t.image as { data: Uint8Array }).data = raster(s, s.width, s.height, t.userData.cpuKeep ??= {}, true);
      t.needsUpdate = true;
    },
    pixels: (s, w, h) => raster(s, w, h),
  });
  const dpr = gl.drawingBufferWidth / width;
  const canvas = {
    width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, clientWidth: width, clientHeight: gl.drawingBufferHeight / dpr, style: {},
    addEventListener() {}, removeEventListener() {}, getContext: () => gl,
  } as unknown as HTMLCanvasElement;
  let inFlight = false, drew = false;
  // flushEXP blocks until the GL thread has run everything queued so far: here, the previous frame.
  const beforeGL = () => { drew = true; if (inFlight) { gl.flushEXP(); inFlight = false; } };
  // No MSAA (expo-gl has no multisampled render targets) and 8-bit colour.
  const r = new Renderer3D(canvas, { context: gl, antialias: false, ldr: true, dpr: () => dpr, maxSceneDpr: SCENE_DPR, beforeGL, figEveryMs: FIG_EVERY_MS, shadowMap: SHADOW_MAP, detail: PHONE_DETAIL, mirror: { size: WATER.phone, every: 2 } });
  hostLook(() => r.canDollhouse());
  set3D(r);
  // Everybody in the city, one by one while the menus are up.
  const folk = require('../../../src/survival/dollhouse/folk') as typeof import('../../../src/survival/dollhouse/folk');
  hostPeople(); const early = setTimeout(() => void folk.gather(60), 1500);
  return {
    stop() { clearTimeout(early); set3D(null); hostLook(null); try { r.dispose(); r.r.dispose(); } catch { /* the context may already be gone */ } },
    late: () => folk.late(),
    present() { if (!drew) return; drew = false; gl.endFrameEXP(); inFlight = true; },
  };
}

/**
 * A portrait snapshot (#57): the figure's three.js scene drawn once on a headless expo-gl context, read back as RGBA bytes
 * (top row first). Resolves null when this device can't (no expo-gl, no context, any error, or nothing but blank pixels):
 * the caller draws the 2D portrait. One at a time, on ONE lazily created context and renderer that every look reuses
 * (expo-gl contexts are heavy, and a lineup asks for four). On any failure the context is destroyed and the next look starts afresh.
 */
let portraitQueue: Promise<unknown> = Promise.resolve();
/** The faces still to draw; the picked one goes first. */
const portraitJobs: (() => Promise<void>)[] = [];
let headless: { gl: GL; r: import('three').WebGLRenderer } | null = null;
async function headlessGL() {
  if (headless) return headless;
  const { GLView } = require('expo-gl') as { GLView: { createContextAsync(): Promise<GL>; destroyContextAsync(gl: GL): Promise<boolean> } };
  const gl = await GLView.createContextAsync();
  try {
    const THREE = require('three') as typeof import('three');
    const canvas = { width: 1, height: 1, clientWidth: 1, clientHeight: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => gl } as unknown as HTMLCanvasElement;
    headless = { gl, r: new THREE.WebGLRenderer({ canvas, context: gl, antialias: false, alpha: true, stencil: false }) };
    headless.r.setPixelRatio(1);
    return headless;
  } catch (e) { void GLView.destroyContextAsync(gl).catch(() => {}); throw e; }
}
async function dropHeadless() {
  const h = headless; headless = null;
  if (!h) return;
  try { h.r.dispose(); } catch { /* already gone */ }
  try { await (require('expo-gl') as { GLView: { destroyContextAsync(gl: GL): Promise<boolean> } }).GLView.destroyContextAsync(h.gl); } catch { /* already gone */ }
}
export function renderPortraitNative(m: import('../../../src/survival/portrait3d').PortraitModel, w: number, h: number, first = false): Promise<Uint8Array | null> {
  if (!has3D) return Promise.resolve(null);
  const run = async (): Promise<Uint8Array | null> => {
    try {
      const { drawModel, awaited } = require('../../../src/survival/portraitGL') as typeof import('../../../src/survival/portraitGL');
      hostPeople(); await awaited(m);
      // A frame between two portraits: a screen full of faces opens at once, and they come in one after the other.
      await new Promise<void>((f) => requestAnimationFrame(() => f()));
      const { r, gl } = await headlessGL();
      const THREE = require('three') as typeof import('three');
      // The context's own framebuffer reads back as zeros on some devices: draw into an explicit render target.
      const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true });
      try {
        r.setRenderTarget(rt);
        drawModel(r, m, w, h);
        gl.flushEXP();
        const px = new Uint8Array(w * h * 4);
        r.readRenderTargetPixels(rt, 0, 0, w, h, px);
        if (!hasVisiblePixels(px)) { await dropHeadless(); return null; }
        // GL reads bottom row first: flip to top row first for Skia.
        return flipRows(px, w, h);
      } finally { r.setRenderTarget(null); rt.dispose(); }
    } catch { await dropHeadless(); return null; }
  };
  return new Promise((done) => {
    const job = () => run().then(done);
    if (first) portraitJobs.unshift(job); else portraitJobs.push(job);
    portraitQueue = portraitQueue.then(() => portraitJobs.shift()?.());
  });
}
