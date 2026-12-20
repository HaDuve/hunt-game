// Rain streaks, splash rings and fake volumetric light cones. Each is one instanced draw call, animated entirely in the
// vertex shader (no per-frame CPU work besides a few uniforms), additive, depthWrite off.
import * as THREE from 'three';

const MAX_RAIN = 8000, MAX_SPLASH = 512;

export class Weather {
  readonly group = new THREE.Group();
  readonly rain: THREE.Mesh; readonly splash: THREE.Mesh; cones: THREE.Mesh | null = null;
  private U = {
    uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(36, 22, 36) },
    uWind: { value: new THREE.Vector2(0.9, 0.3) }, uIntensity: { value: 1 }, uLight: { value: new THREE.Color(0.55, 0.6, 0.8) },
    uCamPos: { value: new THREE.Vector3() },
  };

  constructor() {
    // Rain: a thin quad per drop, stretched along its velocity, billboarded around that axis toward the camera.
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    const seeds = new Float32Array(MAX_RAIN * 4);
    for (let i = 0; i < MAX_RAIN; i++) { seeds[i * 4] = Math.random(); seeds[i * 4 + 1] = Math.random(); seeds[i * 4 + 2] = Math.random(); seeds[i * 4 + 3] = Math.random(); }
    q.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    q.instanceCount = 3000;
    const rainMat = new THREE.ShaderMaterial({
      uniforms: this.U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uTime; uniform vec3 uCenter, uBox, uCamPos; uniform vec2 uWind; attribute vec4 aSeed; varying float vA; varying float vU;
        void main() {
          float speed = 11.0 + 4.0 * aSeed.w, len = 0.45 + 0.35 * aSeed.w;
          vec3 vel = vec3(uWind.x, -speed, uWind.y);
          // Position wraps inside a box that follows the camera target, so drops never run out.
          vec3 p = vec3(aSeed.x, fract(aSeed.y - uTime * speed / uBox.y), aSeed.z) * uBox;
          p = p - vec3(uBox.x * 0.5, 0.0, uBox.z * 0.5);
          p.xz = mod(p.xz - uCenter.xz + uBox.xz * 0.5, uBox.xz) + uCenter.xz - uBox.xz * 0.5;
          vec3 axis = normalize(vel), toCam = normalize(uCamPos - p), side = normalize(cross(axis, toCam));
          vec3 w = p + side * position.x * 0.012 + (-axis) * position.y * len;
          vA = (1.0 - position.y) * 0.85 + 0.15; vU = position.x;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: `uniform vec3 uLight; uniform float uIntensity; varying float vA; varying float vU;
        void main() { float e = 1.0 - abs(vU) * 2.0; gl_FragColor = vec4(uLight * (0.22 * vA * e * uIntensity), 1.0); }`,
    });
    this.rain = new THREE.Mesh(q, rainMat); this.rain.frustumCulled = false; this.rain.renderOrder = 10;

    // Splashes: rings on the ground at random spots near the camera target, each living 0.35 s.
    const sq = new THREE.InstancedBufferGeometry();
    sq.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    sq.setIndex([0, 2, 1, 0, 3, 2]);
    const ss = new Float32Array(MAX_SPLASH * 3);
    for (let i = 0; i < MAX_SPLASH; i++) { ss[i * 3] = Math.random(); ss[i * 3 + 1] = Math.random(); ss[i * 3 + 2] = Math.random(); }
    sq.setAttribute('aSeed', new THREE.InstancedBufferAttribute(ss, 3));
    sq.instanceCount = 200;
    const splMat = new THREE.ShaderMaterial({
      uniforms: this.U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uTime; uniform vec3 uCenter; attribute vec3 aSeed; varying vec2 vP; varying float vAge;
        float h(float n) { return fract(sin(n) * 43758.5453); }
        void main() {
          float cyc = uTime / 0.35 + aSeed.z * 10.0, n = floor(cyc); vAge = fract(cyc);
          vec2 xz = (vec2(h(n + aSeed.x * 91.0), h(n * 1.3 + aSeed.y * 57.0)) - 0.5) * 30.0 + uCenter.xz;
          // Pavements are 0.15 m up.
          float y = (abs(xz.x) > 4.0 && abs(xz.y) > 4.0) ? 0.16 : 0.01;
          vP = position.xz;
          float r = 0.02 + 0.09 * vAge;
          gl_Position = projectionMatrix * viewMatrix * vec4(xz.x + position.x * r, y, xz.y + position.z * r, 1.0);
        }`,
      fragmentShader: `uniform vec3 uLight; uniform float uIntensity; varying vec2 vP; varying float vAge;
        void main() { float d = length(vP); float ring = smoothstep(0.65, 0.85, d) * smoothstep(1.0, 0.85, d); gl_FragColor = vec4(uLight * ring * (1.0 - vAge) * 0.25 * uIntensity, 1.0); }`,
    });
    this.splash = new THREE.Mesh(sq, splMat); this.splash.frustumCulled = false; this.splash.renderOrder = 9;
    this.group.add(this.rain, this.splash);
  }

  /** Volumetric light cones under lamps and signs: open cones, brighter at the core and toward the light, soft at the rim. */
  setCones(list: { x: number; y: number; z: number; color: THREE.Color; len: number; r: number }[]) {
    if (this.cones) { this.group.remove(this.cones); this.cones.geometry.dispose(); }
    const base = new THREE.CylinderGeometry(0.06, 1, 1, 20, 1, true); base.translate(0, -0.5, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal);
    const inst = new Float32Array(list.length * 8);
    list.forEach((c, i) => inst.set([c.x, c.y, c.z, c.len, c.color.r, c.color.g, c.color.b, c.r], i * 8));
    const ib = new THREE.InstancedInterleavedBuffer(inst, 8);
    g.setAttribute('aPos', new THREE.InterleavedBufferAttribute(ib, 4, 0));
    g.setAttribute('aCol', new THREE.InterleavedBufferAttribute(ib, 4, 4));
    g.instanceCount = list.length;
    const m = new THREE.ShaderMaterial({
      uniforms: this.U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `
        uniform vec3 uCamPos; attribute vec4 aPos; attribute vec4 aCol; varying vec3 vC; varying float vT; varying float vRim;
        void main() {
          vec3 p = position; float t = -p.y; // 0 at the light, 1 at the ground
          p.xz *= aCol.w; p.y *= aPos.w;
          vec3 w = p + aPos.xyz; vC = aCol.rgb; vT = t;
          vec3 n = normalize(vec3(normal.x, 0.0, normal.z)), v = normalize(uCamPos - w);
          vRim = abs(dot(n, normalize(vec3(v.x, 0.0, v.z))));
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: `uniform float uIntensity; varying vec3 vC; varying float vT; varying float vRim;
        void main() { float k = pow(vRim, 2.0) * (1.0 - vT) * (1.0 - vT) * 0.07 * (0.6 + 0.4 * uIntensity); gl_FragColor = vec4(vC * k, 1.0); }`,
    });
    this.cones = new THREE.Mesh(g, m); this.cones.frustumCulled = false; this.cones.renderOrder = 8;
    this.group.add(this.cones);
  }

  setTier(rain: number, splashes: number, cones: boolean) {
    (this.rain.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.min(MAX_RAIN, rain);
    (this.splash.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.min(MAX_SPLASH, splashes);
    if (this.cones) this.cones.visible = cones;
  }

  update(timeS: number, center: THREE.Vector3, cam: THREE.Camera, intensity: number) {
    this.U.uTime.value = timeS; this.U.uCenter.value.copy(center); this.U.uIntensity.value = intensity;
    this.U.uCamPos.value.copy(cam.position);
    this.rain.visible = this.splash.visible = intensity > 0.01;
  }
}
