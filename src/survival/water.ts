// Water that mirrors the city (decision 334): puddles, wet ground and fountains.
// The world is drawn a second time, small, by a camera under the street that looks up along the mirrored view. The camera is
// orthographic, so whatever lies at (x, y, z) in a level sheet of water shows exactly what that second camera sees at the same
// point: one texture read, right for puddles (y 0) and fountain basins (y > 0) alike. Shared by the street's shader and the basins'.
import * as THREE from 'three';

/** What the water mirrors is on this layer; the street itself, rings, rain and shadows are not. */
export const MIRRORED = 1;
export const WATER = {
  /** Size of the mirror picture next to the scene's own: web, and phones (Opts3D.mirror). */
  web: 0.75, phone: 0.5,
  /** World units drawn past the edge of the view, so ripples and a picture one frame old never read past it. */
  margin: 0.35,
  /** How far rough wet paving smears its picture, up and down (world units). */
  smear: 0.11,
  /** Slower than this many ms a frame and the mirror is only redrawn every other frame. */
  slowMs: 21,
  /** Water in a fountain: how high it stands and how wide it is, the basin and the bowl (props.ts fountain). */
  basin: [0.1155, 0.322], bowl: [0.3205, 0.132],
} as const;

/** Needs `uMirM * vec4(p, 1.0)` as `vMir` from the vertex shader. */
export const WATER_VERT = 'uniform mat4 uMirM; varying vec2 vMir;';
export const WATER_GLSL = `
  uniform sampler2D uMirT; uniform sampler2D uMirS; uniform vec2 uMirPx; uniform float uTime; uniform float uRain; varying vec2 vMir;
  float dropHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // One ring a cell runs out from where a drop fell: the slope of the water there.
  vec2 dropRing(vec2 p, float t) {
    vec2 c = floor(p); float h = dropHash(c), n = t + h, k = fract(n), s = dropHash(c + floor(n) * 7.13);
    vec2 d = p - c - 0.3 - 0.4 * vec2(s, fract(s * 57.0)); float r = length(d), w = (r - k * 0.62) * 26.0;
    return d / max(r, 1e-3) * (sin(w) * exp(-w * w * 0.12) * (1.0 - k) * (1.0 - smoothstep(0.24, 0.3, max(abs(d.x), abs(d.y)) * 0.42)));
  }
  // Slope of the water at p (cells): a slow swell, a finer shiver, and the rain.
  vec2 ripple(vec2 p) {
    vec2 a = vec2(sin(p.x * 9.0 + p.y * 5.0 + uTime * 1.3), sin(p.y * 10.0 - p.x * 4.0 - uTime * 1.1)) * 0.5;
    a += vec2(sin(p.y * 23.0 + p.x * 11.0 - uTime * 2.3), sin(p.x * 21.0 - p.y * 13.0 + uTime * 2.0)) * 0.25;
    if (uRain > 0.01) a += (dropRing(p * 2.6, uTime * 1.1) + dropRing(p * 3.7 + 5.3, uTime * 1.35)) * (1.3 * uRain);
    return a;
  }
  // The open sky in the water, with clouds drifting through it.
  vec3 mirrorSky(vec2 p, vec3 sky) {
    vec2 q = p * 0.55 + vec2(uTime * 0.035, uTime * 0.02);
    float c = sin(q.x * 2.1 + sin(q.y * 1.7) * 1.4) * sin(q.y * 2.6 + sin(q.x * 1.3 + 2.0) * 1.2) * 0.5 + 0.5;
    return sky * (0.85 + 0.6 * smoothstep(0.35, 0.95, c));
  }
  vec3 mirrorAt(vec2 off, vec3 sky) { vec4 t = texture2D(uMirT, vMir + off * uMirPx); return t.rgb + sky * (1.0 - min(t.a, 1.0)); }
  // Wet paving is rough: the same picture, smeared up and down (Mirror.smear).
  vec3 mirrorRough(vec3 sky) { vec4 t = texture2D(uMirS, vMir); return t.rgb + sky * (1.0 - min(t.a, 1.0)); }`;

/** The second picture of the world, and the uniforms that let water read it. */
export class Mirror {
  readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  readonly U = { uMirT: { value: null as THREE.Texture | null }, /** The same, smeared. */ uMirS: { value: null as THREE.Texture | null }, uMirM: { value: new THREE.Matrix4() }, uMirPx: { value: new THREE.Vector2(1, 1) }, uRain: { value: 0 }, /** 1 while the mirror picture is being drawn. */ uMirOn: { value: 0 } };
  private rt: THREE.WebGLRenderTarget | null = null; private soft: THREE.WebGLRenderTarget | null = null;
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private smears = new THREE.Scene();
  private smear = new THREE.ShaderMaterial({
    uniforms: { tSrc: { value: null as THREE.Texture | null }, uUp: { value: 0 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    // Nine reads up and down, the middle ones counting most. Very bright neon is held back, or a sign one pixel wide would sparkle.
    fragmentShader: `uniform sampler2D tSrc; uniform float uUp; varying vec2 vUv;
      void main() {
        vec4 s = vec4(0.0); float w = 0.0;
        for (int i = -4; i <= 4; i++) { float k = 1.0 - abs(float(i)) * 0.19; vec4 t = texture2D(tSrc, vUv + vec2(0.0, float(i) * 0.25 * uUp)); s += vec4(min(t.rgb, vec3(2.0)), min(t.a, 1.0)) * k; w += k; }
        gl_FragColor = s / w;
      }`,
  });
  private none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  private turn = 0;
  constructor(private hdr: boolean, private samples: number, private size: number, private every: number) { this.cam.layers.set(MIRRORED); this.none.needsUpdate = true; this.off(); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.smear); q.frustumCulled = false; this.smears.add(q); }

  /** The camera under the street for the view `c`, whose middle on the ground is (x, z). */
  aim(c: THREE.OrthographicCamera, x: number, z: number) {
    const m = this.cam, k = WATER.margin;
    m.left = c.left - k; m.right = c.right + k; m.top = c.top + k; m.bottom = c.bottom - k;
    m.position.set(c.position.x, -c.position.y, c.position.z); m.up.set(0, -1, 0); m.lookAt(x, 0, z); m.updateProjectionMatrix(); m.updateMatrixWorld();
    // World to picture, 0..1. Its left and right are swapped (a real camera, not a flipped one, so no face turns inside out); the matrix takes care of it.
    this.U.uMirM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    this.U.uMirPx.value.set(1 / (m.right - m.left), 1 / (m.top - m.bottom));
  }
  /** Is it this frame's turn? Always when there is no picture yet. On slow devices every other frame has one: the matrix keeps an older picture in its place while the view moves. */
  due(ms: number) { return this.U.uMirT.value === this.none || this.turn++ % (ms > WATER.slowMs ? this.every + 1 : this.every) === 0; }
  /** Draw it: `w`, `h` are the scene's own size in pixels. */
  draw(r: THREE.WebGLRenderer, scene: THREE.Scene, w: number, h: number) {
    const W = Math.max(1, Math.round(w * this.size)), H = Math.max(1, Math.round(h * this.size)), U = this.U;
    const w2 = Math.max(1, W >> 1), h2 = Math.max(1, H >> 1);
    if (!this.rt || !this.soft) {
      const o = { type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, colorSpace: this.hdr ? THREE.NoColorSpace : THREE.SRGBColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false } as const;
      this.rt = new THREE.WebGLRenderTarget(W, H, { ...o, samples: this.samples, resolveDepthBuffer: false }); this.soft = new THREE.WebGLRenderTarget(w2, h2, { ...o, depthBuffer: false });
    } else if (this.rt.width !== W || this.rt.height !== H) { this.rt.setSize(W, H); this.soft.setSize(w2, h2); }
    // The shadow map is the main picture's to redraw, and a picture can't be read while it is being drawn. Clear means open sky.
    const sm = r.shadowMap, shadows = sm.needsUpdate, a = r.getClearAlpha();
    sm.needsUpdate = false; this.off(); U.uMirOn.value = 1; r.setClearAlpha(0);
    r.setRenderTarget(this.rt); r.render(scene, this.cam);
    // As for the scene's own picture (post3d.ts): nothing reads this depth again.
    if (!this.samples && r.capabilities.isWebGL2) { const gl = r.getContext() as WebGL2RenderingContext; gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); }
    this.smear.uniforms.tSrc.value = this.rt.texture; this.smear.uniforms.uUp.value = WATER.smear * U.uMirPx.value.y;
    r.setRenderTarget(this.soft); r.render(this.smears, this.flat);
    r.setRenderTarget(null); r.setClearAlpha(a);
    sm.needsUpdate = shadows; U.uMirOn.value = 0; U.uMirT.value = this.rt.texture; U.uMirS.value = this.soft.texture;
  }
  /** Nothing to mirror (no water in view): water, if any, shows the sky. */
  off() { this.U.uMirT.value = this.U.uMirS.value = this.none; }
  /** Give the picture's memory back. */
  free() { this.off(); this.rt?.dispose(); this.soft?.dispose(); this.rt = this.soft = null; }
  dispose() { this.free(); this.none.dispose(); this.smear.dispose(); }
}

/** One mesh with the water of every fountain: discs at the height of the basin and the bowl. */
export function basinGeometry(at: readonly { x: number; y: number }[], sides = 24) {
  const P: number[] = [], I: number[] = [];
  for (const f of at) for (const [h, r] of [WATER.basin, WATER.bowl]) {
    const o = P.length / 3; P.push(f.x, h, f.y);
    for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; P.push(f.x + Math.cos(a) * r, h, f.y + Math.sin(a) * r); I.push(o, o + 1 + ((i + 1) % sides), o + 1 + i); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
}
