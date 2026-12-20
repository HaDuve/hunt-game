// "neon-block": a budget-representative stand-in for the PoC vertical slice (one street block at night).
// Built from procedural geometry and textures so the harness has a load to measure before thread 3's GLB/KTX2
// assets land; swap in the real slice by adding a scene next to this one (see scenes/index.ts).
// Load on purpose matches the target: ~20 building meshes, instanced props, merged neon signage, a character,
// N dynamic lights, rain, fake light shafts, fog, emissive bloom, wet asphalt with an env probe.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { TierCfg } from '../tiers';
import type { BenchScene } from './types';

const NEON = ['#ff2bd6', '#19f0ff', '#ffb000', '#7a5cff', '#ff3355', '#39ff88'];
const WORDS = ['NOODLE', 'HOTEL', 'BAR 24H', 'PACHINKO', 'DATA', 'CLINIC', 'SURVIVE', 'ラーメン'];

// Deterministic randomness so every run (and every device) draws the same city.
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

function canvasTex(size: number, paint: (g: CanvasRenderingContext2D, s: number, h: number) => void, srgb = true, height = size) {
  const c = document.createElement('canvas'); c.width = size; c.height = height;
  const g = c.getContext('2d')!; paint(g, size, height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

function facadeTextures(size: number) {
  const R = rng(7);
  const lit: [number, number, number, number, string][] = [];
  const map = canvasTex(size, (g, s) => {
    g.fillStyle = '#16151c'; g.fillRect(0, 0, s, s);
    const cols = 8, rows = 16, cw = s / cols, rh = s / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      g.fillStyle = `rgb(${20 + R() * 14},${20 + R() * 12},${28 + R() * 16})`; g.fillRect(x * cw, y * rh, cw, rh);
      const wx = x * cw + cw * 0.18, wy = y * rh + rh * 0.22, ww = cw * 0.64, wh = rh * 0.56;
      g.fillStyle = '#0a0b10'; g.fillRect(wx, wy, ww, wh);
      if (R() < 0.33) lit.push([wx, wy, ww, wh, R() < 0.7 ? '#ffc98a' : NEON[(R() * NEON.length) | 0]]);
    }
  });
  const emissive = canvasTex(size, (g, s) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
    for (const [x, y, w, h, c] of lit) { g.globalAlpha = 0.5 + R() * 0.5; g.fillStyle = c; g.fillRect(x, y, w, h); }
  });
  return { map, emissive };
}

/** Copy a canvas texture's red channel into an R8 texture: 1 byte/texel instead of 4. */
function toR8(t: THREE.CanvasTexture) {
  const c = t.image as HTMLCanvasElement, px = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  const r = new Uint8Array(c.width * c.height); for (let i = 0; i < r.length; i++) r[i] = px[i * 4];
  const d = new THREE.DataTexture(r, c.width, c.height, THREE.RedFormat, THREE.UnsignedByteType);
  d.wrapS = d.wrapT = THREE.RepeatWrapping; d.generateMipmaps = true; d.minFilter = THREE.LinearMipmapLinearFilter; d.magFilter = THREE.LinearFilter; d.anisotropy = 4; d.needsUpdate = true;
  t.dispose(); return d;
}

function asphaltTextures(size: number) {
  const R = rng(11);
  const rough = canvasTex(size, (g, s) => {
    g.fillStyle = 'rgb(90,90,90)'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) { const v = 40 + R() * 140; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(R() * s, R() * s, 1 + R() * 3, 1 + R() * 3); }
    // Puddles: very smooth patches (the "wet" look comes from these plus the env probe and the point lights).
    for (let i = 0; i < 22; i++) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, 'rgb(8,8,8)'); gr.addColorStop(1, 'rgba(8,8,8,0)');
      g.save(); g.translate(R() * s, R() * s); g.scale(20 + R() * s * 0.12, 10 + R() * s * 0.05); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); }
  }, false);
  const map = canvasTex(size / 2, (g, s) => {
    g.fillStyle = '#1a1a1f'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 4000; i++) { const v = 18 + R() * 22; g.fillStyle = `rgb(${v},${v},${v + 3})`; g.fillRect(R() * s, R() * s, 2, 2); }
    g.fillStyle = '#c9b25a'; for (let y = 0; y < s; y += s / 8) g.fillRect(s * 0.495, y, s * 0.01, s / 16); // lane dashes
  });
  return { map, rough: toR8(rough) };
}

function signAtlas() {
  return canvasTex(1024, (g, s, H) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, s, H);
    const cell = H / 4;
    WORDS.forEach((w, i) => {
      const cx = (i % 2) * (s / 2) + s / 4, cy = Math.floor(i / 2) * cell + cell / 2, c = NEON[i % NEON.length];
      g.font = `bold ${cell * 0.5}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = c; g.shadowBlur = 24; g.fillStyle = c; g.fillText(w, cx, cy);
      g.shadowBlur = 0; g.fillStyle = '#fff'; g.globalAlpha = 0.65; g.fillText(w, cx, cy); g.globalAlpha = 1;
      g.strokeStyle = c; g.lineWidth = 5; g.strokeRect(cx - s / 4 + 10, cy - cell / 2 + 10, s / 2 - 20, cell - 20);
    });
  }, true, 512);
}

const RAIN_VS = /* glsl */`
uniform float uTime; uniform vec3 uCam; attribute float aEnd; varying float vA;
#include <fog_pars_vertex>
void main() {
  vec3 p = position;
  float h = 24.0;
  p.y = mod(p.y - uTime * 22.0, h) - 2.0;
  p.x += uCam.x; p.z += uCam.z;
  p.y -= aEnd * 0.55; p.x -= aEnd * 0.06;
  vA = 0.35 + 0.65 * aEnd;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const RAIN_FS = /* glsl */`
varying float vA;
#include <fog_pars_fragment>
void main() { gl_FragColor = vec4(0.62, 0.72, 0.95, 0.28 * vA);
  #include <fog_fragment>
}`;

export function createNeonBlock(renderer: THREE.WebGLRenderer, cfg0: TierCfg): BenchScene {
  let cfg = cfg0;
  const R = rng(1);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#06040c');
  scene.fog = new THREE.FogExp2('#0b0716', 0.028);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 160);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  // Environment probe: a tiny neon room baked once through PMREM (stand-in for thread 4's cube probes).
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#05030a');
  const panel = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(panel, new THREE.MeshBasicMaterial({ color: new THREE.Color(NEON[i % NEON.length]).multiplyScalar(4) }));
    const a = (i / 14) * Math.PI * 2; m.position.set(Math.cos(a) * 6, -1 + R() * 5, Math.sin(a) * 6); m.lookAt(0, 0, 0); m.scale.set(1 + R() * 2, 0.3 + R() * 0.6, 1);
    envScene.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(envScene, 0.02, 0.1, 100, { size: 128 }).texture;
  pmrem.dispose(); envScene.traverse((o) => { if ((o as THREE.Mesh).material) ((o as THREE.Mesh).material as THREE.Material).dispose(); }); panel.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.35;

  scene.add(new THREE.HemisphereLight('#3a2a66', '#05040a', 0.35));
  const moon = new THREE.DirectionalLight('#8aa0ff', 0.25); moon.position.set(-10, 30, 10); scene.add(moon);

  // Street: road + two sidewalks, wet.
  const asphalt = asphaltTextures(cfg.texSize);
  asphalt.map.repeat.set(2, 18); asphalt.rough.repeat.set(3, 24);
  const roadMat = new THREE.MeshStandardMaterial({ map: asphalt.map, roughnessMap: asphalt.rough, roughness: 0.55, metalness: 0.0, envMapIntensity: 1.6 });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(10, 120), roadMat); road.rotation.x = -Math.PI / 2; road.position.z = -50; scene.add(road);
  const walkMat = new THREE.MeshStandardMaterial({ color: '#25252c', roughnessMap: asphalt.rough, roughness: 0.7, envMapIntensity: 1.2 });
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, 120), walkMat); w.position.set(s * 7, 0.1, -50); scene.add(w); }

  // Buildings: separate meshes on purpose (assets arrive as separate GLBs), shared facade material.
  const fac = facadeTextures(cfg.texSize);
  const bldMat = new THREE.MeshStandardMaterial({ map: fac.map, emissiveMap: fac.emissive, emissive: '#ffffff', emissiveIntensity: 1.4, roughness: 0.8, metalness: 0.1 });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const blds: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    let z = 6;
    while (z > -110) {
      const d = 7 + R() * 6, w = 8 + R() * 5, h = 12 + R() * 34;
      const g = box.clone(); g.scale(w, h, d);
      const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 12, uv.getY(i) * h / 12);
      const m = new THREE.Mesh(g, bldMat); m.position.set(side * (9 + w / 2), h / 2, z - d / 2); scene.add(m); blds.push(m);
      z -= d + 0.4;
    }
  }

  // Neon signage: all signs merged into one geometry and one draw call, UVs into the atlas.
  const atlas = signAtlas();
  const signGeos: THREE.BufferGeometry[] = [];
  const signSpots: THREE.Vector3[] = [];
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1, word = (R() * WORDS.length) | 0, vertical = R() < 0.4;
    const g = new THREE.PlaneGeometry(vertical ? 1.1 : 3.2, vertical ? 3.2 : 1.1);
    const u0 = (word % 2) * 0.5, v0 = 1 - (Math.floor(word / 2) + 1) * 0.25;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) { const u = uv.getX(k), v = uv.getY(k); vertical ? uv.setXY(k, u0 + v * 0.5, v0 + (1 - u) * 0.25) : uv.setXY(k, u0 + u * 0.5, v0 + v * 0.25); }
    g.rotateY(side < 0 ? Math.PI / 2 : -Math.PI / 2);
    const p = new THREE.Vector3(side * (8.85 - (vertical ? 0.9 : 0)), 3 + R() * 11, -2 - R() * 104);
    if (vertical) g.rotateY(side < 0 ? -Math.PI / 2 : Math.PI / 2);
    g.translate(p.x, p.y, p.z); signGeos.push(g); signSpots.push(p);
  }
  const signMat = new THREE.MeshBasicMaterial({ map: atlas, color: new THREE.Color(3.2, 3.2, 3.2), side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const signs = new THREE.Mesh(mergeGeometries(signGeos), signMat); scene.add(signs);
  signGeos.forEach((g) => g.dispose());

  // Street lamps: instanced poles + emissive heads.
  const lampN = 14;
  const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 5.5, 8), new THREE.MeshStandardMaterial({ color: '#1b1c22', roughness: 0.4, metalness: 0.8 }), lampN);
  const head = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.12, 0.35), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.2, 2.2) }), lampN);
  const M = new THREE.Matrix4(); const lampPos: THREE.Vector3[] = [];
  for (let i = 0; i < lampN; i++) {
    const side = i % 2 ? 1 : -1, z = -4 - i * 7.5; lampPos.push(new THREE.Vector3(side * 5.4, 5.5, z));
    pole.setMatrixAt(i, M.makeTranslation(side * 5.6, 2.75, z)); head.setMatrixAt(i, M.makeTranslation(side * 5.3, 5.5, z));
  }
  scene.add(pole, head);

  // Fake volumetric light: additive cones under lamps (one instanced draw).
  const coneGeo = new THREE.ConeGeometry(2.2, 5.4, 24, 1, true); coneGeo.translate(0, -2.7, 0);
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = position.y; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position,1.); vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(abs(dot(vN, vV)), 1.6); float a = 0.05 * f * smoothstep(-5.4, 0., vY); gl_FragColor = vec4(vec3(1.,.82,.6) * a, a); }',
  });
  const shafts = new THREE.InstancedMesh(coneGeo, shaftMat, lampN);
  lampPos.forEach((p, i) => shafts.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)));
  scene.add(shafts);

  // Cars: instanced bodies + emissive lights.
  const carBody = mergeGeometries([new THREE.BoxGeometry(1.9, 0.7, 4.4).translate(0, 0.55, 0), new THREE.BoxGeometry(1.6, 0.55, 2.2).translate(0, 1.15, -0.2)]);
  const cars = new THREE.InstancedMesh(carBody, new THREE.MeshStandardMaterial({ color: '#12131a', roughness: 0.15, metalness: 0.9, envMapIntensity: 2 }), 7);
  const carLights = new THREE.InstancedMesh(mergeGeometries([new THREE.BoxGeometry(0.4, 0.12, 0.05).translate(-0.65, 0.65, 2.2), new THREE.BoxGeometry(0.4, 0.12, 0.05).translate(0.65, 0.65, 2.2), new THREE.BoxGeometry(1.7, 0.1, 0.05).translate(0, 0.7, -2.2)]), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.2, 1.4) }), 7);
  for (let i = 0; i < 7; i++) { const side = i % 2 ? 1 : -1; M.makeRotationY(side > 0 ? Math.PI : 0).setPosition(side * 2.6, 0, -8 - i * 13 - R() * 4); cars.setMatrixAt(i, M); carLights.setMatrixAt(i, M); }
  scene.add(cars, carLights);

  // Clutter: bins, vending machines, barriers (one instanced draw each).
  const clutter: [THREE.BufferGeometry, THREE.Material, number][] = [
    [new THREE.CylinderGeometry(0.35, 0.3, 0.9, 10).translate(0, 0.45, 0), new THREE.MeshStandardMaterial({ color: '#2b3a33', roughness: 0.5, metalness: 0.6 }), 24],
    [new THREE.BoxGeometry(0.9, 1.9, 0.7).translate(0, 0.95, 0), new THREE.MeshStandardMaterial({ color: '#1d2240', emissive: '#19f0ff', emissiveIntensity: 0.12, roughness: 0.3 }), 10],
    [new THREE.BoxGeometry(1.6, 0.8, 0.25).translate(0, 0.4, 0), new THREE.MeshStandardMaterial({ color: '#4a3b10', roughness: 0.6 }), 16],
  ];
  for (const [g, m, n] of clutter) {
    const im = new THREE.InstancedMesh(g, m, n);
    for (let i = 0; i < n; i++) { const side = R() < 0.5 ? -1 : 1; M.makeRotationY(R() * 6.28).setPosition(side * (5.6 + R() * 2.6), 0.2, -2 - R() * 104); im.setMatrixAt(i, M); }
    scene.add(im);
  }

  // Character: one merged mesh (stand-in for thread 3's skinned GLB), with a neon jacket stripe.
  const body = mergeGeometries([
    new THREE.CapsuleGeometry(0.24, 0.6, 6, 12).translate(0, 1.15, 0),
    new THREE.SphereGeometry(0.15, 16, 12).translate(0, 1.72, 0),
    new THREE.CapsuleGeometry(0.09, 0.7, 4, 8).translate(-0.12, 0.45, 0),
    new THREE.CapsuleGeometry(0.09, 0.7, 4, 8).translate(0.12, 0.45, 0),
  ]);
  const runner = new THREE.Mesh(body, new THREE.MeshStandardMaterial({ color: '#202030', roughness: 0.35, metalness: 0.2, emissive: '#ff2bd6', emissiveIntensity: 0.06 }));
  scene.add(runner);

  // Dynamic lights: neon spill on the wet road. Count set by tier.
  const lights: THREE.PointLight[] = [];
  for (let i = 0; i < 8; i++) {
    const l = new THREE.PointLight(NEON[i % NEON.length], 18, 16, 1.6);
    const s = signSpots[i * 5 % signSpots.length]; l.position.set(s.x * 0.8, Math.max(2, s.y * 0.4), -6 - i * 12);
    scene.add(l); lights.push(l);
  }

  // Rain: line streaks, positions animated on the GPU.
  const rainMat = new THREE.ShaderMaterial({ vertexShader: RAIN_VS, fragmentShader: RAIN_FS, transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() } }]) });
  let rain: THREE.LineSegments | null = null;
  const makeRain = (n: number) => {
    if (rain) { scene.remove(rain); rain.geometry.dispose(); }
    const pos = new Float32Array(n * 6), end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const x = (R() - 0.5) * 30, y = R() * 24, z = (R() - 0.5) * 40 - 10; pos.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    rain = new THREE.LineSegments(g, rainMat); rain.frustumCulled = false; scene.add(rain);
  };

  // Post: bloom for the neon (thread 4 owns the final stack; this is the expected cost).
  let composer: EffectComposer | null = null;
  let size = { w: 1, h: 1 };
  const makePost = () => {
    composer?.dispose(); composer = null;
    if (cfg.post === 'none') return;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: cfg.antialias ? 4 : 0 });
    composer = new EffectComposer(renderer, rt);
    composer.renderTarget2.depthBuffer = false; // only the scene pass needs depth
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.85, 0.55, 0.82);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    (composer as any).__bloom = bloom;
  };

  const applyTier = (c: TierCfg) => {
    cfg = c;
    lights.forEach((l, i) => (l.visible = i < c.lights));
    shafts.visible = c.shafts;
    makeRain(c.rain);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, c.dprCap));
    makePost();
    resize(size.w, size.h);
  };
  const resize = (w: number, h: number) => {
    size = { w, h };
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
      const b = (composer as any).__bloom as UnrealBloomPass;
      const pr = renderer.getPixelRatio() * cfg.bloomScale;
      b.setSize(Math.round(w * pr), Math.round(h * pr));
    }
  };
  applyTier(cfg);

  const look = new THREE.Vector3();
  return {
    name: 'neon-block',
    setTier: applyTier,
    resize,
    frame(t: number) {
      const s = t / 1000;
      const z = -((s * 2.2) % 90);
      camera.position.set(Math.sin(s * 0.3) * 1.6, 1.7 + Math.sin(s * 1.7) * 0.04, z + 4);
      look.set(Math.sin(s * 0.21) * 2.5, 2.4, z - 12); camera.lookAt(look);
      runner.position.set(-1.2 + Math.sin(s * 0.5), Math.abs(Math.sin(s * 6)) * 0.06, z - 5); runner.rotation.y = Math.PI + Math.sin(s * 0.5) * 0.3;
      rainMat.uniforms.uTime.value = s; (rainMat.uniforms.uCam.value as THREE.Vector3).set(camera.position.x, 0, camera.position.z);
      lights.forEach((l, i) => (l.intensity = 14 + 6 * Math.sin(s * (3 + i) + i) * (i % 3 === 0 ? 1 : 0.2)));
      if (composer) composer.render(); else renderer.render(scene, camera);
    },
    dispose() {
      composer?.dispose();
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose()); });
      [asphalt.map, asphalt.rough, fac.map, fac.emissive, atlas, env].forEach((t) => t.dispose());
      blds.length = 0;
    },
  };
}
