// Neon noir post pipeline (WebGL2, three.js WebGLRenderer). Per frame:
//
//   scene      1 pass  W x H      HDR RGBA16F (+ MSAA if the memory plan allows), depth texture
//   ssr        1 pass  W/2 x H/2  high tier only: ray-marches wet flat ground against the depth buffer
//   bloom      2N-1    W/4 .. W/4^N  threshold (each tap on its own, so thin neon tubes are kept), dual-filter down / up
//   composite  1 pass  W x H      sky, ssr, height fog lit by the bloom (neon haze), bloom, exposure, AgX-ish
//                                 filmic tone map, grade, vignette, fringe, grain + dither
//
// Every target is sized by tiers.ts plan(), which keeps the total under the GPU memory budget.
import * as THREE from 'three';
import { NOISE, WET } from './glsl';
import { TIER, type ColorFormat, type Tier, type TierName } from './tiers';

export type Look = {
  exposure: number;
  bloom: number; bloomThreshold: number; bloomKnee: number; bloomRadius: number;
  fogColor: THREE.Color; fogDensity: number; fogHeight: number; fogStart: number;
  /** How much the blurred neon light tints the fog (fake in-scattering). */
  fogScatter: number;
  skyTop: THREE.Color; skyHorizon: THREE.Color;
  /** Shadows tint (lift) and highlights tint (gain), applied on display values. */
  lift: THREE.Color; gain: THREE.Color; saturation: number; contrast: number;
  vignette: number; grain: number; fringe: number;
  /** 0..1 wetness of the ground and 0..1 rain intensity, shared with the ground material. */
  wet: number; rain: number;
  /** SSR reflection strength on wet ground. */
  ssrStrength: number;
};

export const defaultLook = (): Look => ({
  exposure: 1.0,
  // Bloom is a tight glow on the neon, not a haze over the frame: only light well above white blooms, at 0.4 strength,
  // and the upsample keeps more of each level's own (sharper) blur than the wide ones.
  bloom: 0.4, bloomThreshold: 1.5, bloomKnee: 0.4, bloomRadius: 0.55,
  fogColor: new THREE.Color(0.018, 0.02, 0.045), fogDensity: 0.022, fogHeight: 7, fogStart: 4, fogScatter: 0.15,
  skyTop: new THREE.Color(0.006, 0.006, 0.018), skyHorizon: new THREE.Color(0.06, 0.03, 0.09),
  lift: new THREE.Color(0.0, 0.012, 0.03), gain: new THREE.Color(1.04, 0.98, 1.05), saturation: 1.1, contrast: 1.06,
  vignette: 0.28, grain: 0.02, fringe: 0.8,
  wet: 1, rain: 1, ssrStrength: 1,
});

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const DEPTH_FNS = /* glsl */ `
uniform mat4 uInvViewProj; uniform vec3 uCamPos; uniform vec3 uCamDir; uniform float uOrtho; uniform vec2 uNearFar;
vec3 worldAt(vec2 uv, float d) { vec4 p = uInvViewProj * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float linDepth(float d) {
  float n = uNearFar.x, f = uNearFar.y;
  return uOrtho > 0.5 ? n + d * (f - n) : n * f / (f - d * (f - n));
}
vec3 viewDirTo(vec3 p) { return uOrtho > 0.5 ? uCamDir : normalize(p - uCamPos); }
`;

export class NeonPipeline {
  readonly look = defaultLook();
  readonly hdr: boolean;
  /** Scene and bloom colour format: R11G11B10F where the GPU can render to it, else RGBA16F, else RGBA8. */
  readonly fmt: ColorFormat;
  tier: Tier = TIER.mid;
  samples = 0;
  width = 0; height = 0;
  /** Draw calls and triangles of the last frame, every pass included. */
  readonly stats = { calls: 0, tris: 0, sceneCalls: 0 };

  private r: THREE.WebGLRenderer;
  private sceneRT: THREE.WebGLRenderTarget | null = null;
  private ssrRT: THREE.WebGLRenderTarget | null = null;
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private fs = new THREE.Scene();
  private tri: THREE.Mesh;
  private mPre: THREE.ShaderMaterial; private mDown: THREE.ShaderMaterial; private mUp: THREE.ShaderMaterial;
  private mSSR: THREE.ShaderMaterial; private mOut: THREE.ShaderMaterial;
  private vp = new THREE.Matrix4(); private ivp = new THREE.Matrix4();

  constructor(renderer: THREE.WebGLRenderer) {
    this.r = renderer;
    const ext = renderer.extensions;
    this.hdr = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
    this.fmt = ext.has('EXT_color_buffer_float') && probePacked(renderer) ? 'packed' : this.hdr ? 'half' : 'ldr';
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.fs.add(this.tri);
    const mat = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) =>
      new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });

    // Prefilter at 1/4: four bilinear taps cover the 4x4 block; each is thresholded on its own so a 1 px neon tube survives.
    // The taps are Karis-averaged (weighted by 1 / (1 + luma)), so a lone bright pixel (a rain glint, an SSR sparkle)
    // cannot blow up into a blotchy square halo that crawls from frame to frame.
    this.mPre = mat({ tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uTh: { value: new THREE.Vector2(1, 0.5) } }, `
      uniform sampler2D tSrc; uniform vec2 uPx; uniform vec2 uTh; varying vec2 vUv;
      vec3 bright(vec3 c) {
        c = min(c, vec3(16.0));
        float m = max(c.r, max(c.g, c.b));
        float s = clamp(m - uTh.x + uTh.y, 0.0, 2.0 * uTh.y); s = s * s / (4.0 * uTh.y + 1e-4);
        return c * (max(s, m - uTh.x) / max(m, 1e-4));
      }
      void main() {
        vec3 a = texture2D(tSrc, vUv + uPx * vec2(-1.0, -1.0)).rgb, b = texture2D(tSrc, vUv + uPx * vec2(1.0, -1.0)).rgb;
        vec3 c = texture2D(tSrc, vUv + uPx * vec2(-1.0, 1.0)).rgb, d = texture2D(tSrc, vUv + uPx).rgb;
        a = bright(a); b = bright(b); c = bright(c); d = bright(d);
        vec4 w = 1.0 / (1.0 + vec4(max(a.r, max(a.g, a.b)), max(b.r, max(b.g, b.b)), max(c.r, max(c.g, c.b)), max(d.r, max(d.g, d.b))));
        gl_FragColor = vec4((a * w.x + b * w.y + c * w.z + d * w.w) / (w.x + w.y + w.z + w.w), 1.0);
      }`);
    this.mDown = mat({ tSrc: { value: null }, uPx: { value: new THREE.Vector2() } }, `
      uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;
      void main() {
        vec4 s = texture2D(tSrc, vUv) * 4.0;
        s += texture2D(tSrc, vUv + uPx) + texture2D(tSrc, vUv - uPx) + texture2D(tSrc, vUv + vec2(uPx.x, -uPx.y)) + texture2D(tSrc, vUv + vec2(-uPx.x, uPx.y));
        gl_FragColor = s * 0.125;
      }`);
    this.mUp = mat({ tSrc: { value: null }, tOwn: { value: null }, uPx: { value: new THREE.Vector2() }, uRadius: { value: 0.7 } }, `
      uniform sampler2D tSrc; uniform sampler2D tOwn; uniform vec2 uPx; uniform float uRadius; varying vec2 vUv;
      void main() {
        vec3 s = texture2D(tSrc, vUv + vec2(uPx.x * 2.0, 0.0)).rgb + texture2D(tSrc, vUv - vec2(uPx.x * 2.0, 0.0)).rgb
          + texture2D(tSrc, vUv + vec2(0.0, uPx.y * 2.0)).rgb + texture2D(tSrc, vUv - vec2(0.0, uPx.y * 2.0)).rgb;
        s += 2.0 * (texture2D(tSrc, vUv + uPx).rgb + texture2D(tSrc, vUv - uPx).rgb + texture2D(tSrc, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(tSrc, vUv + vec2(-uPx.x, uPx.y)).rgb);
        gl_FragColor = vec4(mix(texture2D(tOwn, vUv).rgb, s / 12.0, uRadius), 1.0);
      }`);

    const camU = () => ({
      uInvViewProj: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() }, uCamDir: { value: new THREE.Vector3() },
      uOrtho: { value: 0 }, uNearFar: { value: new THREE.Vector2(0.1, 100) },
    });

    // SSR on wet flat ground (half resolution). Rays march in world space, are projected each step and tested against
    // the depth buffer with a thickness; 4 bisection steps refine a hit. Alpha = how much the reflection replaces the probe.
    this.mSSR = mat({
      tScene: { value: null }, tDepth: { value: null }, uViewProj: { value: new THREE.Matrix4() }, ...camU(),
      uTime: { value: 0 }, uWet: { value: 1 }, uRain: { value: 1 }, uSteps: { value: 24 }, uMax: { value: 40 },
    }, `
      #define MAX_STEPS 32
      uniform sampler2D tScene; uniform sampler2D tDepth; uniform mat4 uViewProj; uniform float uTime, uWet, uRain, uSteps, uMax; varying vec2 vUv;
      ${DEPTH_FNS}
      ${NOISE}
      ${WET}
      vec3 proj(vec3 p) { vec4 c = uViewProj * vec4(p, 1.0); return vec3(c.xy / c.w * 0.5 + 0.5, c.z / c.w * 0.5 + 0.5); }
      void main() {
        float d = texture2D(tDepth, vUv).r;
        if (d >= 0.9999) { gl_FragColor = vec4(0.0); return; }
        vec3 P = worldAt(vUv, d);
        // Only the road (y 0) and pavements (y 0.15) are flat wet ground in this scene.
        float isFlat = step(abs(P.y), 0.02) + step(abs(P.y - 0.15), 0.02);
        if (isFlat < 0.5) { gl_FragColor = vec4(0.0); return; }
        float onWalk = step(0.1, P.y), pud = puddle(P.xz + onWalk * 13.0, uWet) * (1.0 - 0.6 * onWalk), wetK = uWet * (0.35 + 0.65 * pud);
        if (wetK < 0.02) { gl_FragColor = vec4(0.0); return; }
        // Fade normal detail finer than a pixel (ripple rings ~0.12 m, asphalt grain ~0.1 m): from a high camera it
        // aliased into scattered reflection samples, i.e. speckle. fp = ground metres per SSR pixel.
        float fp = length(fwidth(P.xz));
        vec2 tilt = ripples(P.xz, uTime, uRain) * pud * (1.0 - smoothstep(0.03, 0.09, fp))
          + (vec2(vnoise(P.xz * 9.0), vnoise(P.xz * 9.0 + 5.0)) - 0.5) * (1.0 - pud) * 0.05 * (1.0 - smoothstep(0.04, 0.12, fp));
        vec3 N = normalize(vec3(tilt.x, 1.0, tilt.y));
        vec3 V = viewDirTo(P), R = reflect(V, N);
        if (R.y <= 0.0) { gl_FragColor = vec4(0.0); return; }
        // No per-pixel jitter: without a temporal filter it showed as noise. The bisection below hides the step banding.
        const float jit = 0.5;
        float tPrev = 0.0, tHit = -1.0;
        for (int i = 0; i < MAX_STEPS; i++) {
          if (float(i) >= uSteps) break;
          float f = (float(i) + jit) / uSteps, t = uMax * f * f + 0.05;
          vec3 q = proj(P + R * t);
          if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) break;
          float sd = linDepth(texture2D(tDepth, q.xy).r), rd = linDepth(q.z);
          if (rd > sd && rd - sd < 0.4 + t * 0.06) { tHit = t; break; }
          tPrev = t;
        }
        if (tHit < 0.0) { gl_FragColor = vec4(0.0); return; }
        float a = tPrev, b = tHit;
        for (int i = 0; i < 4; i++) {
          float m = 0.5 * (a + b); vec3 q = proj(P + R * m);
          if (linDepth(q.z) > linDepth(texture2D(tDepth, q.xy).r)) b = m; else a = m;
        }
        vec3 q = proj(P + R * b);
        vec2 e = smoothstep(vec2(0.0), vec2(0.08), q.xy) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - q.xy);
        float cosT = max(dot(-V, N), 0.0), F = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);
        float w = e.x * e.y * (1.0 - smoothstep(0.6, 1.0, b / uMax)) * wetK * mix(0.45, 1.0, F);
        gl_FragColor = vec4(min(texture2D(tScene, q.xy).rgb, vec3(12.0)), w);
      }`);

    // Composite to the canvas.
    this.mOut = mat({
      tScene: { value: null }, tDepth: { value: null }, tBloom: { value: null }, tSSR: { value: null }, ...camU(),
      uExposure: { value: 1 }, uBloom: { value: 1 }, uFogCol: { value: new THREE.Color() }, uFog: { value: new THREE.Vector4() },
      uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() },
      uLift: { value: new THREE.Color() }, uGain: { value: new THREE.Color() }, uLook: { value: new THREE.Vector4() },
      uSeed: { value: new THREE.Vector2() }, uSSR: { value: 0 }, uFringe: { value: 0 }, uPxS: { value: new THREE.Vector2() },
    }, `
      uniform sampler2D tScene; uniform sampler2D tDepth; uniform sampler2D tBloom; uniform sampler2D tSSR;
      uniform float uExposure, uBloom, uSSR, uFringe; uniform vec2 uPxS; uniform vec3 uFogCol; uniform vec4 uFog; uniform vec3 uSkyTop, uSkyHor;
      uniform vec3 uLift, uGain; uniform vec4 uLook; uniform vec2 uSeed; varying vec2 vUv;
      ${DEPTH_FNS}
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      // Filmic curve with a gentle toe and a hue-keeping shoulder: saturated neon stays saturated, whites roll off.
      vec3 tone(vec3 c) {
        c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); // ACES fit (Narkowicz)
        return clamp(c, 0.0, 1.0);
      }
      void main() {
        vec2 dd = vUv - 0.5; float r2 = dot(dd, dd) * 2.0;
        vec3 c = texture2D(tScene, vUv).rgb;
        #ifdef FRINGE
        if (r2 > 0.25) { vec2 o = dd * uFringe * (r2 - 0.25); c.r = texture2D(tScene, vUv + o).r; c.b = texture2D(tScene, vUv - o).b; }
        #endif
        vec3 bloom = texture2D(tBloom, vUv).rgb;
        float d = texture2D(tDepth, vUv).r;
        vec3 P = worldAt(vUv, d);
        if (d >= 0.9999) {
          // Sky: dark violet, glowing toward the horizon from the city below.
          vec3 V = viewDirTo(P);
          c = mix(uSkyHor, uSkyTop, smoothstep(-0.05, 0.45, V.y)) * (1.0 + 0.3 * hash(floor(vUv * 300.0)) * step(0.997, hash(floor(vUv * 300.0) + 3.0)));
        } else {
          #ifdef SSR
          // Wet asphalt smears reflections vertically: a 5-tap streak along screen y, plus 2 sideways taps to kill speckle.
          vec2 px = uPxS;
          vec4 s = texture2D(tSSR, vUv) * 0.24 + (texture2D(tSSR, vUv + vec2(0.0, px.y * 2.0)) + texture2D(tSSR, vUv - vec2(0.0, px.y * 2.0))) * 0.16
            + (texture2D(tSSR, vUv + vec2(0.0, px.y * 5.0)) + texture2D(tSSR, vUv - vec2(0.0, px.y * 5.0))) * 0.1
            + (texture2D(tSSR, vUv + vec2(px.x * 1.5, 0.0)) + texture2D(tSSR, vUv - vec2(px.x * 1.5, 0.0))) * 0.12;
          c = mix(c, s.rgb, min(1.0, s.a * uSSR));
          #endif
          // Height fog: denser near the ground, fading in after fogStart. The blurred neon (bloom) lights it.
          float dist = max(0.0, (uOrtho > 0.5 ? linDepth(d) - uNearFar.x : length(P - uCamPos)) - uFog.z);
          float fogK = (1.0 - exp(-dist * uFog.x)) * exp(-max(P.y, 0.0) / uFog.y);
          c = mix(c, uFogCol + bloom * uFog.w, fogK);
        }
        c += bloom * uBloom;
        c *= uExposure * (1.0 - uLook.z * smoothstep(0.15, 1.2, r2));
        c = tone(max(c, 0.0));
        c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(0.41666)) - 0.055, step(0.0031308, c));
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uLook.x);
        c = (c - 0.5) * uLook.y + 0.5;
        c = c * uGain + uLift * (1.0 - c);
        float n = hash(gl_FragCoord.xy + uSeed) - 0.5;
        c += n * (uLook.w * (1.0 - 0.6 * l) + 1.0 / 255.0);
        gl_FragColor = vec4(c, 1.0);
      }`);
  }

  /** Apply a tier and drawing-buffer size (from tiers.ts plan()). Reallocates targets only when something changed. */
  configure(name: TierName, width: number, height: number, samples: number) {
    const t = TIER[name];
    if (t === this.tier && width === this.width && height === this.height && samples === this.samples && this.sceneRT) return;
    this.free();
    this.tier = t; this.width = width; this.height = height; this.samples = samples;
    const type = this.fmt === 'packed' ? THREE.UnsignedInt101111Type : this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const format = this.fmt === 'packed' ? THREE.RGBFormat : THREE.RGBAFormat;
    const small = { type, format, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
    depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    this.sceneRT = new THREE.WebGLRenderTarget(width, height, { ...small, depthBuffer: true, samples, depthTexture });
    if (t.ssr) this.ssrRT = new THREE.WebGLRenderTarget(Math.max(1, width >> 1), Math.max(1, height >> 1), { ...small, type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat }); // needs alpha
    for (let i = 0; i < t.bloomLevels; i++) {
      const w = Math.max(1, Math.round(width / (4 << i))), h = Math.max(1, Math.round(height / (4 << i)));
      this.down.push(new THREE.WebGLRenderTarget(w, h, small));
      if (i < t.bloomLevels - 1) this.up.push(new THREE.WebGLRenderTarget(w, h, small));
    }
    const defs: Record<string, number> = {};
    if (t.ssr) defs.SSR = 1;
    if (t.lens) defs.FRINGE = 1;
    this.mOut.defines = defs; this.mOut.needsUpdate = true;
  }

  private free() {
    this.sceneRT?.depthTexture?.dispose(); this.sceneRT?.dispose(); this.sceneRT = null;
    this.ssrRT?.dispose(); this.ssrRT = null;
    for (const t of [...this.down, ...this.up]) t.dispose();
    this.down = []; this.up = [];
  }

  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.tri.material = m;
    this.r.setRenderTarget(to);
    this.r.render(this.fs, this.cam);
  }

  private camUniforms(u: Record<string, THREE.IUniform>, camera: THREE.PerspectiveCamera | THREE.OrthographicCamera) {
    u.uInvViewProj.value.copy(this.ivp);
    u.uCamPos.value.copy(camera.position);
    camera.getWorldDirection(u.uCamDir.value);
    u.uOrtho.value = (camera as THREE.OrthographicCamera).isOrthographicCamera ? 1 : 0;
    u.uNearFar.value.set(camera.near, camera.far);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, timeS: number) {
    const r = this.r, L = this.look, t = this.tier;
    if (!this.sceneRT) return;
    r.info.autoReset = false; // count every pass of the frame (the caller resets once per frame)
    const before = r.info.render.calls;
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.ivp.copy(this.vp).invert();

    // 1. Scene into HDR.
    r.setRenderTarget(this.sceneRT);
    r.render(scene, camera);
    this.stats.sceneCalls = r.info.render.calls - before;
    const depth = this.sceneRT.depthTexture!;

    // 2. SSR (high).
    if (this.ssrRT) {
      const u = this.mSSR.uniforms;
      u.tScene.value = this.sceneRT.texture; u.tDepth.value = depth; u.uViewProj.value.copy(this.vp);
      this.camUniforms(u, camera);
      u.uTime.value = timeS; u.uWet.value = L.wet; u.uRain.value = L.rain; u.uSteps.value = t.ssrSteps;
      this.pass(this.mSSR, this.ssrRT);
    }

    // 3. Bloom.
    let u = this.mPre.uniforms;
    u.tSrc.value = this.sceneRT.texture; u.uPx.value.set(1 / this.width, 1 / this.height);
    u.uTh.value.set(this.hdr ? L.bloomThreshold : Math.min(L.bloomThreshold, 0.85), L.bloomKnee);
    this.pass(this.mPre, this.down[0]);
    for (let i = 1; i < this.down.length; i++) {
      u = this.mDown.uniforms; const s = this.down[i - 1];
      u.tSrc.value = s.texture; u.uPx.value.set(1 / s.width, 1 / s.height);
      this.pass(this.mDown, this.down[i]);
    }
    const n = this.down.length;
    for (let i = n - 2; i >= 0; i--) {
      u = this.mUp.uniforms; const src = i === n - 2 ? this.down[i + 1] : this.up[i + 1];
      u.tSrc.value = src.texture; u.tOwn.value = this.down[i].texture; u.uPx.value.set(0.5 / src.width, 0.5 / src.height); u.uRadius.value = L.bloomRadius;
      this.pass(this.mUp, this.up[i]);
    }

    // 4. Composite.
    u = this.mOut.uniforms;
    u.tScene.value = this.sceneRT.texture; u.tDepth.value = depth; u.tBloom.value = (this.up[0] ?? this.down[0]).texture; u.tSSR.value = this.ssrRT?.texture ?? null;
    this.camUniforms(u, camera);
    u.uExposure.value = L.exposure; u.uBloom.value = L.bloom; u.uSSR.value = L.ssrStrength;
    u.uFogCol.value.copy(L.fogColor);
    u.uFog.value.set(L.fogDensity * (1 + 0.6 * L.rain), L.fogHeight, L.fogStart, L.fogScatter);
    u.uSkyTop.value.copy(L.skyTop); u.uSkyHor.value.copy(L.skyHorizon);
    u.uLift.value.copy(L.lift); u.uGain.value.copy(L.gain);
    u.uLook.value.set(L.saturation, L.contrast, L.vignette, t.lens ? L.grain : 0);
    const seed = Math.floor(timeS * 30) % 1024; u.uSeed.value.set((seed * 37.17) % 251, (seed * 91.73) % 239);
    u.uFringe.value = L.fringe * 0.004;
    u.uPxS.value.set(2 / this.width, 2 / this.height);
    this.pass(this.mOut, null);
    this.stats.calls = r.info.render.calls; this.stats.tris = r.info.render.triangles;
  }

  dispose() {
    this.free(); this.tri.geometry.dispose();
    for (const m of [this.mPre, this.mDown, this.mUp, this.mSSR, this.mOut]) m.dispose();
  }
}

/** true if this GPU can render to and sample an R11F_G11F_B10F target (checked once with a 4x4 framebuffer). */
function probePacked(r: THREE.WebGLRenderer): boolean {
  const gl = r.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) return false;
  const tex = gl.createTexture(), fb = gl.createFramebuffer();
  const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D), prevFb = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R11F_G11F_B10F, 4, 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, prevFb); gl.bindTexture(gl.TEXTURE_2D, prevTex);
  gl.deleteFramebuffer(fb); gl.deleteTexture(tex);
  return ok;
}
