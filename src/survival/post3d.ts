// Post pipeline for the 3D world renderer: the scene is drawn into a linear HDR target that keeps MSAA, a small
// quarter-resolution bloom chain and a 1x1 eye-adaptation target are built from it, and ONE full-resolution pass
// puts it on the screen (exposure, tone map, grade, bloom, vignette, grain, dither, edge fringe, danger pulse).
// With `enabled: false` (A/B only) the scene goes straight to the canvas, without anti-aliasing, and every target is released.
//
// Cost with post on, per frame (W x H = canvas device pixels):
//   scene            1 pass, W x H, 4x MSAA, RGBA16F  (the same draw calls as before, plus one MSAA resolve)
//   bloom prefilter  1 pass, W/4 x H/4, 4 reads
//   bloom down       4 passes, W/8 .. W/64, 5 reads each
//   eye adaptation   1 pass, 1 x 1 pixel, 17 reads (only while `tune.autoExposure` > 0; it is off)
//   bloom up         4 passes, W/32 .. W/4, 9 reads each
//   composite        1 pass, W x H, 2 reads per pixel (+2 in the outer part of the screen for the colour fringe,
//                    +4 only if `tune.sharpen` > 0)
// All bloom passes together read about 1.1 texels per screen pixel; the composite pass reads 2 to 4.
import * as THREE from 'three';
import { DAY_GRADE, duskGrade, type DuskGrade } from './grade';

export type PostParams = {
  /** 0 = day, 1 = night (the same value the world shader gets). */
  nightK: number;
  blackout: boolean;
  /** 0..1: pulses red at the screen edges. */
  danger: number;
  /** Reduced motion: the red holds still. */
  calm?: boolean;
  /** Game hour 0..24 (drives the dusk grade, golden to violet; missing: no dusk grade). */
  hour?: number;
  /** 0..1: the catch's cold grey grade (decision 163): drained colour, cold cast, a little more contrast. */
  caught?: number;
  /** Game clock in milliseconds (drives grain and the danger pulse). */
  now: number;
  /** Frame time in milliseconds (drives eye adaptation). */
  dt: number;
  /** Comic ink on the city's edges, 0 or 1. The scene's alpha then says what each pixel is (render3d.ts vInk). */
  ink?: number;
  /** false: draw the scene straight to the canvas, as if this class did not exist. */
  enabled: boolean;
};

export type ToneMap = 'flat' | 'aces' | 'agx' | 'none';

/** Everything here can be changed at any time; `toneMap`, `sharpen` 0 <-> >0 and `aberration` 0 <-> >0 recompile one shader. */
export type PostTune = {
  /**
   * 'flat' (default): untouched up to 0.76, then a hue-keeping shoulder (the Khronos PBR Neutral curve without its toe),
   * so flat pastel colours come out exactly as without post. 'aces' and 'agx' are there to compare.
   */
  toneMap: ToneMap;
  /** Manual exposure in stops, added to the automatic one. */
  exposureEV: number;
  /** 0 = no eye adaptation, 1 = full compensation toward the key. */
  autoExposure: number;
  /** Limits of the automatic exposure, in stops. */
  minEV: number; maxEV: number;
  /** Scene average (log2 of linear luminance) that needs no compensation, by day and by night. */
  keyDay: number; keyNight: number;
  /** Seconds to adapt to a brighter and to a darker scene. */
  adaptUp: number; adaptDown: number;
  /** Bloom amount by day and by night, and one multiplier for both. */
  bloom: number; bloomDay: number; bloomNight: number;
  /** Only light above this (linear, largest colour channel) blooms. */
  thresholdDay: number; thresholdNight: number; knee: number;
  /** 0 = tight glow, 1 = very wide glow. */
  bloomRadius: number;
  /** 0..1 strength of the day/night colour grade. */
  grade: number;
  /** White balance added on top of the built-in day/night one: + is warmer / more magenta. */
  temperature: number; tint: number;
  vignette: number;
  /** Film grain amplitude in display units (0.02 = 2% of full white). */
  grain: number;
  /** Colour fringe at the screen corners, in CSS pixels. 0 compiles it out. */
  aberration: number;
  /** Sharpening strength. 0 (default) compiles it out; above 0 it costs 4 more reads per pixel. */
  sharpen: number;
};

const LEVELS = 5;
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (o: THREE.Vector3, a: readonly number[], b: readonly number[], t: number) => o.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
const NIGHT_LIFT = [0, 0.016, 0.03], NIGHT_GAIN = [1.03, 0.975, 1.045];

/** The shader's colour-grade vectors (lift, gain, look) for one frame, written into `lift`, `gain`, `look` (no allocation).
 *  k = night 0..1, bk = blackout 0..1, g = tune.grade, dg = the dusk grade, caught 0..1 = the catch's cold drain, danger 0..1 pulses look.z. */
export function gradeVectors(p: { k: number; bk: number; g: number; dg: DuskGrade; caught: number; danger: number; now: number; /** Reduced motion: the red holds still. */ calm?: boolean }, lift: THREE.Vector3, gain: THREE.Vector3, look: THREE.Vector3) {
  const { k, bk, g, dg } = p;
  lerp3(lift, DAY_GRADE.lift, NIGHT_LIFT, k);
  lift.set(lift.x + dg.lift[0], lift.y + dg.lift[1], lift.z + dg.lift[2]).multiplyScalar(g);
  lerp3(gain, DAY_GRADE.gain, NIGHT_GAIN, k);
  gain.set(gain.x + dg.gain[0], gain.y + dg.gain[1], gain.z + dg.gain[2]);
  gain.set(lerp(1, gain.x, g), lerp(1, gain.y, g), lerp(1, gain.z, g));
  look.set(lerp(1, lerp(1.06, 1.1, k) * (1 - 0.35 * bk), g), lerp(1, lerp(1.02, 1.05, k), g), Math.min(1, Math.max(0, p.danger)) * (p.calm ? 0.8 : 0.6 + 0.4 * Math.sin(p.now * 0.0063)));
  // The catch (decision 163): colour drains to a cold grey.
  const cg = Math.min(1, Math.max(0, p.caught));
  if (cg > 0) {
    look.x *= 1 - 0.8 * cg; look.y *= 1 + 0.12 * cg;
    gain.set(gain.x * (1 - 0.1 * cg), gain.y * (1 - 0.02 * cg), gain.z * (1 + 0.04 * cg));
  }
}

export class Post3D {
  readonly tune: PostTune = {
    toneMap: 'flat', exposureEV: 0.12, autoExposure: 0, minEV: -0.5, maxEV: 0.5, keyDay: -3.6, keyNight: -4.3, adaptUp: 0.5, adaptDown: 1.6,
    bloom: 1, bloomDay: 0.25, bloomNight: 0.5, thresholdDay: 1.5, thresholdNight: 1.0, knee: 0.3, bloomRadius: 0.6,
    grade: 1, temperature: 0, tint: 0, vignette: 0.14, grain: 0.015, aberration: 0.6, sharpen: 0,
  };
  /** Draw calls and triangles of the scene itself (renderer.info is reset by every later pass, so read it here). */
  readonly stats = { calls: 0, tris: 0 };
  /** true: half-float HDR targets. false: the device cannot render to them, so an 8-bit sRGB target is used (no values above 1, no eye adaptation). */
  readonly hdr: boolean;
  readonly samples: number;

  private r: THREE.WebGLRenderer;
  private pw = 0; private ph = 0; private dpr = 1;
  private sceneRT: THREE.WebGLRenderTarget | null = null;
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private expo: THREE.WebGLRenderTarget[] = [];
  private first = true;
  private dusk: DuskGrade = duskGrade(0);
  private black = 0;
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private fs = new THREE.Scene();
  private tri: THREE.Mesh;
  private mPre: THREE.ShaderMaterial; private mDown: THREE.ShaderMaterial; private mUp: THREE.ShaderMaterial; private mExpo: THREE.ShaderMaterial; private mOut: THREE.ShaderMaterial;

  /** `forceLDR` is only for testing the 8-bit fallback on a device that has HDR targets. */
  constructor(renderer: THREE.WebGLRenderer, forceLDR = false, samples?: number) {
    this.r = renderer;
    const ext = renderer.extensions;
    this.hdr = !forceLDR && renderer.capabilities.isWebGL2 && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
    // MSAA stays the anti-aliasing method: the scene target is multisampled like the canvas was.
    // The canvas itself has none: it only ever gets one full-screen triangle.
    this.samples = samples ?? Math.min(4, renderer.capabilities.maxSamples);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.tri = new THREE.Mesh(g);
    this.tri.frustumCulled = false;
    this.fs.add(this.tri);
    const mat = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, vertexShader = VERT) =>
      new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });

    // Bloom prefilter, 1/4 resolution: four bilinear reads cover the 4x4 block of screen pixels exactly. Each read is
    // thresholded on its own so a thin neon line is not averaged away. Alpha carries log2 luminance for eye adaptation.
    this.mPre = mat({ tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uThresh: { value: new THREE.Vector2(1, 0.3) } }, `
      uniform sampler2D tSrc; uniform vec2 uPx; uniform vec2 uThresh; varying vec2 vUv;
      vec3 bright(vec3 c) {
        c = min(c, vec3(24.0));
        float m = max(c.r, max(c.g, c.b));
        float s = clamp(m - uThresh.x + uThresh.y, 0.0, 2.0 * uThresh.y); s = s * s / (4.0 * uThresh.y + 1e-4);
        return c * (max(s, m - uThresh.x) / max(m, 1e-4));
      }
      void main() {
        vec3 a = texture2D(tSrc, vUv + uPx * vec2(-1.0, -1.0)).rgb, b = texture2D(tSrc, vUv + uPx * vec2(1.0, -1.0)).rgb;
        vec3 c = texture2D(tSrc, vUv + uPx * vec2(-1.0, 1.0)).rgb, d = texture2D(tSrc, vUv + uPx).rgb;
        float lum = dot(a + b + c + d, vec3(0.2126, 0.7152, 0.0722)) * 0.25;
        gl_FragColor = vec4((bright(a) + bright(b) + bright(c) + bright(d)) * 0.25, log2(clamp(lum, 0.02, 16.0)));
      }`);
    // Dual-filter (Kawase) downsample: 5 reads.
    this.mDown = mat({ tSrc: { value: null }, uPx: { value: new THREE.Vector2() } }, `
      uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;
      void main() {
        vec4 s = texture2D(tSrc, vUv) * 4.0;
        s += texture2D(tSrc, vUv + uPx) + texture2D(tSrc, vUv - uPx) + texture2D(tSrc, vUv + vec2(uPx.x, -uPx.y)) + texture2D(tSrc, vUv + vec2(-uPx.x, uPx.y));
        gl_FragColor = s * 0.125;
      }`);
    // Dual-filter upsample of the wider level (8 reads), blended with this level's own downsample (1 read).
    this.mUp = mat({ tSrc: { value: null }, tOwn: { value: null }, uPx: { value: new THREE.Vector2() }, uRadius: { value: 0.6 } }, `
      uniform sampler2D tSrc; uniform sampler2D tOwn; uniform vec2 uPx; uniform float uRadius; varying vec2 vUv;
      void main() {
        vec3 s = texture2D(tSrc, vUv + vec2(uPx.x * 2.0, 0.0)).rgb + texture2D(tSrc, vUv - vec2(uPx.x * 2.0, 0.0)).rgb
          + texture2D(tSrc, vUv + vec2(0.0, uPx.y * 2.0)).rgb + texture2D(tSrc, vUv - vec2(0.0, uPx.y * 2.0)).rgb;
        s += 2.0 * (texture2D(tSrc, vUv + uPx).rgb + texture2D(tSrc, vUv - uPx).rgb + texture2D(tSrc, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(tSrc, vUv + vec2(-uPx.x, uPx.y)).rgb);
        gl_FragColor = vec4(mix(texture2D(tOwn, vUv).rgb, s / 12.0, uRadius), 1.0);
      }`);
    // Eye adaptation: one pixel. Reads the smallest bloom level (centre-weighted average of log luminance) and moves
    // last frame's value toward it, faster toward bright than toward dark. Nothing is read back to the CPU.
    this.mExpo = mat({ tSrc: { value: null }, tPrev: { value: null }, uRate: { value: new THREE.Vector3(1, 1, 1) } }, `
      uniform sampler2D tSrc; uniform sampler2D tPrev; uniform vec3 uRate;
      void main() {
        float s = 0.0, w = 0.0;
        for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
          vec2 p = (vec2(float(i), float(j)) + 0.5) * 0.25, d = p - 0.5;
          float k = 1.0 - 1.6 * dot(d, d);
          s += texture2D(tSrc, p).a * k; w += k;
        }
        float cur = clamp(s / w, -6.0, 4.0), prev = texture2D(tPrev, vec2(0.5)).r;
        if (uRate.z > 0.5 || !(prev > -9.0 && prev < 5.0)) prev = cur;
        gl_FragColor = vec4(vec3(mix(prev, cur, cur > prev ? uRate.x : uRate.y)), 1.0);
      }`);
    // The one full-resolution pass.
    this.mOut = mat({
      tScene: { value: null }, tBloom: { value: null }, tExpo: { value: null },
      uAE: { value: new THREE.Vector4(0, 0, 0, 0) }, uPre: { value: new THREE.Vector3(1, 1, 1) },
      uPx: { value: new THREE.Vector2() }, uBloom: { value: 0 }, uLens: { value: new THREE.Vector4() }, uSeed: { value: new THREE.Vector2() },
      uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uLook: { value: new THREE.Vector3(1, 1, 0) }, uSharp: { value: 0 },
    }, `
      uniform sampler2D tScene; uniform sampler2D tBloom; uniform vec2 uPx; uniform float uBloom; uniform vec4 uLens; uniform vec2 uSeed;
      uniform vec3 uLift; uniform vec3 uGain; uniform vec3 uLook; uniform float uSharp;
      varying vec2 vUv; varying vec3 vExp;
      #if TONEMAP == 1
      // Identity below 0.76, then the peak rolls off to 1 while the hue is kept (Khronos PBR Neutral without its toe offset).
      vec3 tone(vec3 c) {
        float peak = max(c.r, max(c.g, c.b));
        if (peak < 0.76) return c;
        float np = 1.0 - 0.0576 / (peak - 0.52);
        c *= np / peak;
        return mix(c, vec3(np), 1.0 - 1.0 / (0.15 * (peak - np) + 1.0));
      }
      #elif TONEMAP == 2
      // ACES filmic (Stephen Hill's RRT + ODT fit), with the same 1/0.6 pre-scale three.js uses.
      vec3 tone(vec3 c) {
        const mat3 A = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
        const mat3 B = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
        c = A * (c / 0.6);
        c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
        return clamp(B * c, 0.0, 1.0);
      }
      #elif TONEMAP == 3
      // AgX (Blender / Filament, as in three.js).
      vec3 tone(vec3 c) {
        const mat3 R2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
        const mat3 R709 = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
        const mat3 IN = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
        const mat3 OUT = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
        c = IN * (R2020 * c);
        c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
        vec3 x2 = c * c, x4 = x2 * x2;
        c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
        c = pow(max(vec3(0.0), OUT * c), vec3(2.2));
        return clamp(R709 * c, 0.0, 1.0);
      }
      #else
      vec3 tone(vec3 c) { return c; }
      #endif
      #ifdef INK
      // Ink: a thin line where the surface turns or the thing behind lies deeper; a deeper step gets a darker line. People draw their own
      // (their alpha is 1), so a pixel next to them gets none, and neither does the far too big step of a lamp that is fading out.
      float ink(vec2 o, vec2 v) {
        float m = texture2D(tScene, v).a, a = texture2D(tScene, v + vec2(o.x, 0.0)).a, b = texture2D(tScene, v - vec2(o.x, 0.0)).a, c = texture2D(tScene, v + vec2(0.0, o.y)).a, d = texture2D(tScene, v - vec2(0.0, o.y)).a;
        // Most of the screen is flat, or a person: no line there, so the four corner reads are skipped.
        float e = max(abs(a - b), abs(c - d));
        if (e <= 0.05 || e >= 2.6 || min(m, min(min(a, b), min(c, d))) < 7.0) return 0.0;
        vec2 q = o + uPx; float w = min(min(texture2D(tScene, v + q).a, texture2D(tScene, v - q).a), min(texture2D(tScene, v + vec2(q.x, -q.y)).a, texture2D(tScene, v + vec2(-q.x, q.y)).a));
        return step(7.0, w) * (1.0 - smoothstep(2.2, 2.6, e)) * (0.5 * smoothstep(0.05, 0.16, e) + 0.5 * smoothstep(0.2, 0.6, e));
      }
      #endif
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        vec2 d = vUv - 0.5;
        float r2 = dot(d, d) * 2.0; // 0 in the middle, 1 in the corners, following the shape of the screen
        vec3 c = texture2D(tScene, vUv).rgb;
        #ifdef SHARP
        // Contrast against a 3x3 tent blur (four bilinear reads at the pixel corners); the step is limited so lamps get no dark ring.
        vec3 blur = 0.25 * (texture2D(tScene, vUv + uPx * 0.5).rgb + texture2D(tScene, vUv - uPx * 0.5).rgb + texture2D(tScene, vUv + vec2(uPx.x, -uPx.y) * 0.5).rgb + texture2D(tScene, vUv + vec2(-uPx.x, uPx.y) * 0.5).rgb);
        c = max(c + clamp((c - blur) * uSharp, -0.08, 0.08), 0.0);
        #endif
        #ifdef FRINGE
        // Colour fringe: red and blue are read a fraction of a pixel apart, only in the outer part of the screen.
        if (r2 > 0.3) {
          vec2 o = d * (uLens.y * (r2 - 0.3));
          c.r = mix(c.r, texture2D(tScene, vUv + o).r, 0.85); c.b = mix(c.b, texture2D(tScene, vUv - o).b, 0.85);
        }
        #endif
        #ifdef INK
        #ifdef INK_SOFT
        // Big pixels: a line one pixel wide breaks into beads on a slope, so it is the mean of four, half a pixel off, and paler.
        vec2 h = uPx * 0.5;
        float k = 0.15 * (ink(uPx * INK, vUv + h) + ink(uPx * INK, vUv - h) + ink(uPx * INK, vUv + vec2(h.x, -h.y)) + ink(uPx * INK, vUv + vec2(-h.x, h.y)));
        #else
        float k = 0.85 * ink(uPx * INK, vUv);
        #endif
        c = mix(c, c * vec3(0.2, 0.14, 0.26), k);
        #endif
        c += texture2D(tBloom, vUv).rgb * uBloom;
        c *= vExp * (1.0 - uLens.x * smoothstep(0.2, 1.15, r2));
        c = tone(max(c, 0.0));
        c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(0.41666)) - 0.055, step(0.0031308, c));
        // Grade on display values: saturation, contrast round mid grey, then lift (tints the shadows) and gain (tints the lights).
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uLook.x);
        c = (c - 0.5) * uLook.y + 0.5;
        c = c * uGain + uLift * (1.0 - c);
        // Danger: the edges go red by losing their green and blue, so they darken and never wash out.
        float e = smoothstep(0.3, 1.0, r2) * uLook.z;
        c = mix(c, c * vec3(1.0, 0.3, 0.3), e);
        // One noise value does film grain and the dither that hides banding in the dark gradients.
        float n = hash(gl_FragCoord.xy + uSeed) - 0.5;
        c += n * (uLens.z * (1.0 - 0.6 * l) + 1.0 / 255.0);
        gl_FragColor = vec4(c, 1.0);
      }`, `
      uniform sampler2D tExpo; uniform vec4 uAE; uniform vec3 uPre; varying vec2 vUv; varying vec3 vExp;
      void main() {
        vUv = uv;
        // Exposure is worked out once per vertex from the 1x1 adaptation target, so it costs nothing per pixel.
        float ev = uAE.y > 0.0 ? clamp((uAE.x - texture2D(tExpo, vec2(0.5)).r) * uAE.y, uAE.z, uAE.w) : 0.0;
        vExp = uPre * exp2(ev);
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`);
    this.mOut.defines = { TONEMAP: 1 };
  }

  /**
   * Canvas size in CSS pixels and the pixel ratio, the same values given to renderer.setPixelRatio / setSize.
   * `sceneDpr` (at most `dpr`): the scene and bloom are drawn at that ratio and the final pass scales them up to the canvas.
   */
  setSize(w: number, h: number, dpr: number, sceneDpr = dpr) {
    const sd = Math.min(dpr, sceneDpr), pw = Math.max(1, Math.floor(w * sd)), ph = Math.max(1, Math.floor(h * sd));
    this.dpr = sd;
    if (pw === this.pw && ph === this.ph) return;
    this.pw = pw; this.ph = ph;
    if (this.sceneRT) this.resize();
  }

  private level(i: number): [number, number] {
    return [Math.max(1, Math.round(this.pw / (4 << i))), Math.max(1, Math.round(this.ph / (4 << i)))];
  }
  private resize() {
    this.sceneRT!.setSize(this.pw, this.ph);
    for (let i = 0; i < LEVELS; i++) { const [w, h] = this.level(i); this.down[i].setSize(w, h); if (i < LEVELS - 1) this.up[i].setSize(w, h); }
  }
  private alloc() {
    const type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    // The 8-bit fallback stores sRGB (the GPU converts on write and read), so dark tones keep their precision.
    const colorSpace = this.hdr ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    const small = { type, colorSpace, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.sceneRT = new THREE.WebGLRenderTarget(this.pw, this.ph, { ...small, depthBuffer: true, samples: this.samples, resolveDepthBuffer: false, resolveStencilBuffer: false });
    for (let i = 0; i < LEVELS; i++) {
      const [w, h] = this.level(i);
      this.down.push(new THREE.WebGLRenderTarget(w, h, small));
      if (i < LEVELS - 1) this.up.push(new THREE.WebGLRenderTarget(w, h, small));
    }
    if (this.hdr) for (let i = 0; i < 2; i++) this.expo.push(new THREE.WebGLRenderTarget(1, 1, { ...small, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    this.first = true;
  }
  private free() {
    this.sceneRT?.dispose(); this.sceneRT = null;
    for (const t of [...this.down, ...this.up, ...this.expo]) t.dispose();
    this.down = []; this.up = []; this.expo = [];
  }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.tri.material = m;
    this.r.setRenderTarget(to);
    this.r.render(this.fs, this.cam);
  }

  render(scene: THREE.Scene, camera: THREE.Camera, p: PostParams) {
    const r = this.r, T = this.tune;
    if (!p.enabled || !this.pw) {
      // Off: exactly the old path, and no memory held.
      if (this.sceneRT) this.free();
      r.setRenderTarget(null);
      r.render(scene, camera);
      this.stats.calls = r.info.render.calls; this.stats.tris = r.info.render.triangles;
      return;
    }
    if (!this.sceneRT) this.alloc();
    const sceneRT = this.sceneRT!, k = Math.min(1, Math.max(0, p.nightK)), dt = Math.min(0.25, Math.max(0, p.dt) / 1000);
    this.black += ((p.blackout ? 1 : 0) - this.black) * (this.first ? 1 : 1 - Math.exp(-dt / 0.4));
    const bk = this.black;

    // 1. The scene, linear, into the multisampled target (three.js resolves it when the target changes).
    r.setRenderTarget(sceneRT);
    r.render(scene, camera);
    this.stats.calls = r.info.render.calls; this.stats.tris = r.info.render.triangles;
    // Nothing reads the scene's depth: without this a phone GPU writes it out to memory every frame (three.js does it for multisampled targets only).
    if (!this.samples && r.capabilities.isWebGL2) { const gl = r.getContext() as WebGL2RenderingContext; gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); }

    // 2. Bloom: threshold at 1/4 resolution, four more halvings, then back up.
    let u = this.mPre.uniforms;
    u.tSrc.value = sceneRT.texture; u.uPx.value.set(1 / this.pw, 1 / this.ph);
    // Without HDR nothing is above 1, so the threshold has to sit below it.
    const th = lerp(T.thresholdDay, T.thresholdNight, k);
    u.uThresh.value.set(this.hdr ? th : Math.min(th, 0.86), T.knee);
    this.pass(this.mPre, this.down[0]);
    for (let i = 1; i < LEVELS; i++) {
      u = this.mDown.uniforms;
      u.tSrc.value = this.down[i - 1].texture; u.uPx.value.set(1 / this.down[i - 1].width, 1 / this.down[i - 1].height);
      this.pass(this.mDown, this.down[i]);
    }
    // 3. Eye adaptation, one pixel.
    if (this.hdr && T.autoExposure > 0) {
      u = this.mExpo.uniforms;
      u.tSrc.value = this.down[LEVELS - 1].texture; u.tPrev.value = this.expo[0].texture;
      u.uRate.value.set(1 - Math.exp(-dt / Math.max(0.01, T.adaptUp)), 1 - Math.exp(-dt / Math.max(0.01, T.adaptDown)), this.first ? 1 : 0);
      this.pass(this.mExpo, this.expo[1]);
      this.expo.reverse();
    }
    for (let i = LEVELS - 2; i >= 0; i--) {
      u = this.mUp.uniforms;
      const src = i === LEVELS - 2 ? this.down[i + 1] : this.up[i + 1];
      u.tSrc.value = src.texture; u.tOwn.value = this.down[i].texture; u.uPx.value.set(0.5 / src.width, 0.5 / src.height); u.uRadius.value = T.bloomRadius;
      this.pass(this.mUp, this.up[i]);
    }

    // 4. Composite to the canvas.
    const m = this.mOut, tm = T.toneMap === 'flat' ? 1 : T.toneMap === 'aces' ? 2 : T.toneMap === 'agx' ? 3 : 0;
    const sharp = T.sharpen > 0, fringe = T.aberration > 0, ink = p.ink ? Math.max(0.75, this.dpr * 0.75).toFixed(2) : undefined;
    if (m.defines!.TONEMAP !== tm || m.defines!.INK !== ink || ('SHARP' in m.defines!) !== sharp || ('FRINGE' in m.defines!) !== fringe) {
      m.defines = { TONEMAP: tm, ...(sharp ? { SHARP: 1 } : {}), ...(fringe ? { FRINGE: 1 } : {}), ...(ink ? { INK: ink, ...(this.dpr < 1.5 ? { INK_SOFT: 1 } : {}) } : {}) };
      m.needsUpdate = true;
    }
    u = m.uniforms;
    u.tScene.value = sceneRT.texture; u.tBloom.value = this.up[0].texture; u.tExpo.value = this.hdr ? this.expo[0].texture : null;
    u.uPx.value.set(1 / this.pw, 1 / this.ph); u.uSharp.value = T.sharpen;
    // Eye adaptation: a blackout is meant to feel dark, so the eye may open up less there.
    u.uAE.value.set(lerp(T.keyDay, T.keyNight, k), this.hdr ? T.autoExposure : 0, T.minEV, lerp(T.maxEV, Math.min(T.maxEV, 0.3), bk));
    // White balance (a little warm by day, a little cool at night) and manual exposure, folded into one multiplier.
    const dg = duskGrade(p.hour ?? 0, this.dusk);
    const g = T.grade, temp = T.temperature + g * (lerp(DAY_GRADE.temperature, -0.015, k) + dg.temperature), tint = T.tint + g * (lerp(0, 0.012, k) + dg.tint);
    const wr = 1 + temp, wg = 1 - tint, wb = 1 - temp, wn = Math.pow(2, T.exposureEV) / (0.2126 * wr + 0.7152 * wg + 0.0722 * wb);
    u.uPre.value.set(wr * wn, wg * wn, wb * wn);
    u.uBloom.value = T.bloom * lerp(T.bloomDay, T.bloomNight, k) * (1 - 0.5 * bk);
    const seed = Math.floor(p.now / 33) % 1024;
    u.uSeed.value.set((seed * 37.17) % 251, (seed * 91.73) % 239);
    // Fringe length in texture units: `aberration` CSS pixels at the corner along the long side of the screen.
    u.uLens.value.set(T.vignette * (1 + 0.35 * k), (T.aberration * this.dpr) / (0.35 * Math.max(this.pw, this.ph)), T.grain, 0);
    // Grade. Day: cool and overcast (grade.ts). Night: teal shadows, magenta lights, a touch more contrast and colour. Blackout: drained.
    gradeVectors({ k, bk, g, dg, caught: p.caught ?? 0, danger: p.danger, now: p.now, calm: p.calm }, u.uLift.value, u.uGain.value, u.uLook.value);
    this.pass(m, null);
    this.first = false;
  }

  /** Debug only (reads one pixel back, so never call it every frame): the adapted scene average as log2 luminance. Tune keyDay / keyNight with it. Needs `tune.autoExposure` > 0. */
  readExposure(): number {
    if (!this.hdr || !this.expo.length || !(this.tune.autoExposure > 0)) return NaN;
    const b = new Uint16Array(4);
    this.r.readRenderTargetPixels(this.expo[0], 0, 0, 1, 1, b);
    return THREE.DataUtils.fromHalfFloat(b[0]);
  }

  dispose() {
    this.free();
    this.tri.geometry.dispose();
    for (const m of [this.mPre, this.mDown, this.mUp, this.mExpo, this.mOut]) m.dispose();
  }
}
