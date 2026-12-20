// Engine-agnostic WebGL2 accounting: patches WebGL2RenderingContext.prototype before any context exists, so it
// counts what the driver is actually asked to allocate and draw, whatever engine sits on top (Three.js today,
// anything else tomorrow). Install once, before the renderer is created.

type Alloc = Map<string, number>; // per-object sub-allocations (face/level for textures), bytes

export type GLStats = {
  /** Draw calls since the last frameReset(). */
  draws: number;
  /** Instances drawn since the last frameReset() (1 per non-instanced draw). */
  instances: number;
  bufferBytes: number;
  textureBytes: number;
  renderbufferBytes: number;
  /** Default framebuffer (canvas backbuffer + depth/stencil + MSAA), from the context attributes. */
  backbufferBytes: number;
  totalBytes: number;
  peakBytes: number;
  textures: number;
  buffers: number;
};

const GL = WebGL2RenderingContext;
const CUBE_FACES = new Set<number>([
  GL.TEXTURE_CUBE_MAP_POSITIVE_X, GL.TEXTURE_CUBE_MAP_NEGATIVE_X, GL.TEXTURE_CUBE_MAP_POSITIVE_Y,
  GL.TEXTURE_CUBE_MAP_NEGATIVE_Y, GL.TEXTURE_CUBE_MAP_POSITIVE_Z, GL.TEXTURE_CUBE_MAP_NEGATIVE_Z,
]);

/** Bytes per texel of a sized internal format; unsized formats are resolved from the upload type. */
function bpp(internal: number, type?: number): number {
  switch (internal) {
    case GL.R8: case GL.R8I: case GL.R8UI: case GL.ALPHA: case GL.LUMINANCE: return 1;
    case GL.RG8: case GL.R16F: case GL.R16I: case GL.R16UI: case GL.DEPTH_COMPONENT16: case GL.LUMINANCE_ALPHA: case GL.RGB565: case GL.RGBA4: case GL.RGB5_A1: return 2;
    case GL.RGB8: case GL.SRGB8: // padded to 4 by every driver we care about
    case GL.RGBA8: case GL.SRGB8_ALPHA8: case GL.RG16F: case GL.R32F: case GL.R32I: case GL.R32UI: case GL.R11F_G11F_B10F:
    case GL.RGB10_A2: case GL.RGB9_E5: case GL.DEPTH_COMPONENT24: case GL.DEPTH24_STENCIL8: case GL.DEPTH_COMPONENT32F: case GL.RG16I: case GL.RG16UI: return 4;
    case GL.RGB16F: case GL.RGBA16F: case GL.RG32F: case GL.DEPTH32F_STENCIL8: case GL.RGBA16I: case GL.RGBA16UI: return 8;
    case GL.RGB32F: case GL.RGBA32F: case GL.RGBA32I: case GL.RGBA32UI: return 16;
    case GL.STENCIL_INDEX8: return 1;
    case GL.RGB: case GL.RGBA: case GL.DEPTH_COMPONENT: case GL.DEPTH_STENCIL:
      if (type === GL.FLOAT) return 16;
      if (type === GL.HALF_FLOAT) return 8;
      return 4;
    default: return 4;
  }
}

/** Compressed formats: bytes per 4x4 block (BC1/ETC2 RGB = 8, BC3/BC7/ETC2 RGBA/ASTC 4x4 = 16). */
function compressedBytes(internal: number, w: number, h: number): number {
  const b8 = [0x83f0, 0x83f1, 0x9274, 0x9275, 0x9276, 0x9277, 0x8d64]; // S3TC DXT1, ETC2 RGB/SRGB, punch-through, ETC1
  const per = b8.includes(internal) ? 8 : 16;
  return Math.ceil(w / 4) * Math.ceil(h / 4) * per;
}

function srcSize(src: any): [number, number] {
  if (!src) return [0, 0];
  return [src.videoWidth || src.naturalWidth || src.displayWidth || src.width || 0, src.videoHeight || src.naturalHeight || src.displayHeight || src.height || 0];
}

export class GLTrack {
  stats: GLStats = { draws: 0, instances: 0, bufferBytes: 0, textureBytes: 0, renderbufferBytes: 0, backbufferBytes: 0, totalBytes: 0, peakBytes: 0, textures: 0, buffers: 0 };
  private tex = new Map<WebGLTexture, Alloc>();
  private buf = new Map<WebGLBuffer, number>();
  private rb = new Map<WebGLRenderbuffer, number>();
  private boundBuf = new Map<WebGL2RenderingContext, Map<number, WebGLBuffer | null>>();
  private boundTex = new Map<WebGL2RenderingContext, { unit: number; units: Map<string, WebGLTexture | null> }>();
  private boundRb = new Map<WebGL2RenderingContext, WebGLRenderbuffer | null>();
  private ctx: WebGL2RenderingContext | null = null;

  constructor() { this.install(); }

  /** The context being measured (the first one that draws). Others (PMREM scratch etc. share it in three.js). */
  get gl() { return this.ctx; }

  /** Largest live allocations, for "where did the memory go" breakdowns in the result. */
  top(n = 12): { kind: string; mb: number }[] {
    const all: { kind: string; mb: number }[] = [];
    for (const a of this.tex.values()) { let b = 0; for (const v of a.values()) b += v; all.push({ kind: `texture ${[...a.keys()].length} level(s)`, mb: b / 1048576 }); }
    for (const v of this.rb.values()) all.push({ kind: 'renderbuffer', mb: v / 1048576 });
    for (const v of this.buf.values()) if (v > 262144) all.push({ kind: 'buffer', mb: v / 1048576 });
    return all.sort((x, y) => y.mb - x.mb).slice(0, n).map((x) => ({ ...x, mb: Math.round(x.mb * 100) / 100 }));
  }

  frameReset() { this.stats.draws = 0; this.stats.instances = 0; }

  private sum() {
    const s = this.stats;
    s.textureBytes = 0; for (const a of this.tex.values()) for (const v of a.values()) s.textureBytes += v;
    s.bufferBytes = 0; for (const v of this.buf.values()) s.bufferBytes += v;
    s.renderbufferBytes = 0; for (const v of this.rb.values()) s.renderbufferBytes += v;
    s.backbufferBytes = this.backbuffer();
    s.textures = this.tex.size; s.buffers = this.buf.size;
    s.totalBytes = s.textureBytes + s.bufferBytes + s.renderbufferBytes + s.backbufferBytes;
    if (s.totalBytes > s.peakBytes) s.peakBytes = s.totalBytes;
  }

  /** Recompute totals (cheap: a few hundred map entries). Call once per frame. */
  update() { this.sum(); return this.stats; }

  private backbuffer(): number {
    const gl = this.ctx; if (!gl) return 0;
    const a = gl.getContextAttributes(); if (!a) return 0;
    const px = gl.drawingBufferWidth * gl.drawingBufferHeight;
    const samples = a.antialias ? 4 : 1;
    const swap = px * 4 * 2; // front + back colour surfaces of the swap chain
    const msaa = a.antialias ? px * 4 * samples : 0; // multisampled colour surface resolved into the back buffer
    const ds = (a.depth || a.stencil) ? px * 4 * samples : 0;
    return swap + msaa + ds;
  }

  private texKey(gl: WebGL2RenderingContext, target: number): WebGLTexture | null {
    const b = this.boundTex.get(gl); if (!b) return null;
    const t = CUBE_FACES.has(target) ? GL.TEXTURE_CUBE_MAP : target;
    return b.units.get(`${b.unit}:${t}`) ?? null;
  }

  private setTex(t: WebGLTexture | null, key: string, bytes: number) {
    if (!t) return;
    let a = this.tex.get(t); if (!a) { a = new Map(); this.tex.set(t, a); }
    a.set(key, bytes);
  }

  private install() {
    const P = GL.prototype as any;
    if (P.__stcTracked) throw new Error('GLTrack installed twice');
    P.__stcTracked = true;
    const self = this;
    const wrap = (name: string, after: (gl: WebGL2RenderingContext, args: any[], ret: any) => void) => {
      const orig = P[name];
      P[name] = function (this: WebGL2RenderingContext, ...args: any[]) {
        const ret = orig.apply(this, args);
        after(this, args, ret);
        return ret;
      };
    };
    const draw = (inst: (a: any[]) => number) => (gl: WebGL2RenderingContext, a: any[]) => {
      if (!self.ctx) self.ctx = gl;
      self.stats.draws++; self.stats.instances += inst(a);
    };
    wrap('drawArrays', draw(() => 1));
    wrap('drawElements', draw(() => 1));
    wrap('drawRangeElements', draw(() => 1));
    wrap('drawArraysInstanced', draw((a) => a[3]));
    wrap('drawElementsInstanced', draw((a) => a[4]));

    // Buffers
    wrap('bindBuffer', (gl, [target, b]) => {
      let m = self.boundBuf.get(gl); if (!m) { m = new Map(); self.boundBuf.set(gl, m); }
      m.set(target, b);
    });
    wrap('bufferData', (gl, a) => {
      const b = self.boundBuf.get(gl)?.get(a[0]); if (!b) return;
      let bytes = typeof a[1] === 'number' ? a[1] : (a[1]?.byteLength ?? 0);
      if (a.length >= 5 && a[4] > 0 && a[1]?.BYTES_PER_ELEMENT) bytes = a[4] * a[1].BYTES_PER_ELEMENT;
      self.buf.set(b, bytes);
    });
    wrap('deleteBuffer', (_gl, [b]) => { self.buf.delete(b); });

    // Textures
    const tb = (gl: WebGL2RenderingContext) => {
      let b = self.boundTex.get(gl); if (!b) { b = { unit: GL.TEXTURE0, units: new Map() }; self.boundTex.set(gl, b); }
      return b;
    };
    wrap('activeTexture', (gl, [u]) => { tb(gl).unit = u; });
    wrap('bindTexture', (gl, [target, t]) => { const b = tb(gl); b.units.set(`${b.unit}:${target}`, t); });
    wrap('texImage2D', (gl, a) => {
      const [target, level, internal] = a;
      let w: number, h: number, type: number | undefined;
      if (a.length === 6) { [w, h] = srcSize(a[5]); type = a[4]; } else { w = a[3]; h = a[4]; type = a[7]; }
      self.setTex(self.texKey(gl, target), `${target}:${level}`, w * h * bpp(internal, type));
    });
    wrap('texImage3D', (gl, a) => {
      const [target, level, internal, w, h, d, , , type] = a;
      self.setTex(self.texKey(gl, target), `${target}:${level}`, w * h * d * bpp(internal, type));
    });
    wrap('texStorage2D', (gl, [target, levels, internal, w, h]) => {
      let bytes = 0;
      for (let l = 0; l < levels; l++) bytes += Math.max(1, w >> l) * Math.max(1, h >> l) * bpp(internal);
      if (target === GL.TEXTURE_CUBE_MAP) bytes *= 6;
      self.setTex(self.texKey(gl, target), 'storage', bytes);
    });
    wrap('texStorage3D', (gl, [target, levels, internal, w, h, d]) => {
      let bytes = 0;
      for (let l = 0; l < levels; l++) bytes += Math.max(1, w >> l) * Math.max(1, h >> l) * (target === GL.TEXTURE_3D ? Math.max(1, d >> l) : d) * bpp(internal);
      self.setTex(self.texKey(gl, target), 'storage', bytes);
    });
    wrap('compressedTexImage2D', (gl, a) => {
      const [target, level, internal, w, h] = a;
      self.setTex(self.texKey(gl, target), `${target}:${level}`, compressedBytes(internal, w, h));
    });
    wrap('generateMipmap', (gl, [target]) => {
      const t = self.texKey(gl, target); const al = t && self.tex.get(t);
      if (!al || al.has('storage')) return; // immutable storage already counted its levels
      let base = 0; for (const [k, v] of al) if (k.endsWith(':0')) base += v;
      al.set('mips', Math.round(base / 3));
    });
    wrap('deleteTexture', (_gl, [t]) => { self.tex.delete(t); });

    // Renderbuffers
    wrap('bindRenderbuffer', (gl, [, r]) => { self.boundRb.set(gl, r); });
    wrap('renderbufferStorage', (gl, [, internal, w, h]) => { const r = self.boundRb.get(gl); if (r) self.rb.set(r, w * h * bpp(internal)); });
    wrap('renderbufferStorageMultisample', (gl, [, samples, internal, w, h]) => { const r = self.boundRb.get(gl); if (r) self.rb.set(r, w * h * bpp(internal) * Math.max(1, samples)); });
    wrap('deleteRenderbuffer', (_gl, [r]) => { self.rb.delete(r); });
  }
}
