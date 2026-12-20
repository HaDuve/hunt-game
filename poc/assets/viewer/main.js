// Neon noir street block viewer: loads the shipping assets exactly as the game would
// (GLTFLoader + KTX2Loader + MeshoptDecoder), applies the baked lightmap and probe,
// and reports draw calls, triangles, GPU memory and bytes downloaded on window.__stats.
//
// URL params: ?shot=street|hero|wide  ?q=low|mid|high  ?clean (hide HUD)  ?still (freeze rain/anim)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const P = new URLSearchParams(location.search);
const Q = P.get('q') ?? 'mid';
const STILL = P.has('still');
if (P.has('clean')) document.body.classList.add('clean');
const DIST = '/dist/';

const renderer = new THREE.WebGLRenderer({ antialias: Q !== 'low', powerPreference: 'high-performance' });
// render scale: a pixel budget per tier (megapixels of drawing buffer), so a 3x phone screen cannot
// blow the 50 MB GPU budget through render targets alone
const MEGAPIXELS = { low: 0.5, mid: 0.8, high: 1.0 }[Q] ?? 0.8;
const pixelRatio = () => Math.min(devicePixelRatio, Math.sqrt((MEGAPIXELS * 1e6) / (innerWidth * innerHeight)));
renderer.setPixelRatio(pixelRatio());
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.info.autoReset = false;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070a14);
scene.fog = new THREE.FogExp2(0x0b1020, Q === 'low' ? 0.018 : 0.024);

const camera = new THREE.PerspectiveCamera(45.7, innerWidth / innerHeight, 0.1, 160);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const SHOTS = { // Blender coords (x, y, z) -> three (x, z, -y)
  street: { pos: [-12, 1.25, -1.8], at: [-2.31, 0.9, 0.62] },
  hero: { pos: [-9.6, 1.15, -1.6], at: [-6.5, 1.05, -3.2] },
  wide: { pos: [-20, 7, 4.5], at: [4, 4, -1] },
};
const shot = SHOTS[P.get('shot') ?? 'street'] ?? SHOTS.street;
camera.position.set(...shot.pos);
controls.target.set(...shot.at);
if (P.get('shot') === 'hero') camera.fov = 38;
camera.updateProjectionMatrix();

// ---------- loaders + byte accounting
let bytes = 0;
const manager = new THREE.LoadingManager();
const ktx2 = new KTX2Loader(manager).setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(renderer);
const gltf = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
const hdr = new RGBELoader(manager);

const t0 = performance.now();
const [block, runner, lm, probe] = await Promise.all([
  gltf.loadAsync(DIST + 'street_block.glb'),
  gltf.loadAsync(DIST + 'runner.glb'),
  ktx2.loadAsync(DIST + 'street_block_lm.ktx2'),
  hdr.loadAsync(DIST + 'probe.hdr'),
]);
const loadMs = performance.now() - t0;
for (const e of performance.getEntriesByType('resource')) {
  if (e.name.includes('/dist/') || e.name.includes('/basis/') || e.name.includes('meshopt')) bytes += e.encodedBodySize || e.transferSize || 0;
}

// ---------- baked lighting: lightmap on UV2 + probe for wet reflections
const pmrem = new THREE.PMREMGenerator(renderer);
probe.mapping = THREE.EquirectangularReflectionMapping;
const envRT = pmrem.fromEquirectangular(probe);
scene.environment = envRT.texture;
lm.channel = 1;
lm.colorSpace = THREE.SRGBColorSpace;
block.scene.traverse((o) => {
  if (!o.isMesh) return;
  o.matrixAutoUpdate = false; o.updateMatrix();
  const m = o.material;
  const x = m.userData ?? {};
  if (x.lightmap) {
    m.lightMap = lm;
    m.lightMapIntensity = (x.lightmapScale ?? 1) * Math.PI;
  }
  // the probe already carries the baked diffuse; keep env for specular (wet asphalt, glass, metal)
  m.envMapIntensity = /asphalt|pavers/.test(m.name) ? 1.4 : 0.6;
  if (/signs|shop|windows|neon/.test(m.name)) m.side = THREE.DoubleSide;
});
scene.add(block.scene);

// ---------- runner: LOD by distance, walk clip, two rim lights (not baked; it moves)
const rig = runner.scene;
rig.position.set(-6.5, 0, -3.2);
rig.rotation.y = -Math.PI / 2; // walks down the street towards the default camera
scene.add(rig);
const lods = [0, 1, 2].map((i) => rig.getObjectByName(`runner_LOD${i}`)).filter(Boolean);
const mixer = new THREE.AnimationMixer(rig);
const walk = runner.animations.find((a) => a.name === 'walk') ?? runner.animations[0];
if (walk) mixer.clipAction(walk).play();
const rimA = new THREE.PointLight(0xff2e88, 6, 6, 2); rimA.position.set(-6.0, 2.2, -5.0); scene.add(rimA);
const rimB = new THREE.PointLight(0x00e5ff, 5, 6, 2); rimB.position.set(-8.2, 1.8, -1.9); scene.add(rimB);

// ---------- rain: one LineSegments draw, recycled on the CPU
const RAIN = Q === 'low' ? 1200 : Q === 'mid' ? 2500 : 4000;
const rp = new Float32Array(RAIN * 6);
const spawn = (i, y = Math.random() * 18) => {
  const x = -22 + Math.random() * 44, z = -7 + Math.random() * 14;
  rp.set([x, y, z, x + 0.02, y + 0.45, z], i * 6);
};
for (let i = 0; i < RAIN; i++) spawn(i);
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3).setUsage(THREE.DynamicDrawUsage));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9fb8d8, transparent: true, opacity: 0.22, fog: true }));
rain.frustumCulled = false;
scene.add(rain);

// ---------- post: bloom for emissive neon (skipped on low)
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
if (Q !== 'low') composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), Q === 'high' ? 0.9 : 0.75, 0.55, 0.82));
composer.addPass(new OutputPass());

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio()); composer.setPixelRatio(pixelRatio());
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});

// ---------- GPU memory estimate (textures as transcoded + geometry buffers + render targets)
function gpuBytes() {
  const seen = new Set(); let tex = 0, geo = 0;
  const addTex = (t) => {
    if (!t || seen.has(t)) return; seen.add(t);
    let b = 0;
    if (t.mipmaps?.length) b = t.mipmaps.reduce((s, m) => s + m.data.byteLength, 0); // KTX2: as transcoded (ASTC/BC/ETC)
    else if (t.image?.data) b = t.image.data.byteLength * (t.generateMipmaps ? 4 / 3 : 1);
    else b = (t.image?.width ?? 0) * (t.image?.height ?? 0) * 4 * 4 / 3;
    tex += b;
  };
  scene.traverse((o) => {
    if (o.geometry && !seen.has(o.geometry)) {
      seen.add(o.geometry);
      for (const a of Object.values(o.geometry.attributes)) geo += a.array.byteLength;
      if (o.geometry.index) geo += o.geometry.index.array.byteLength;
    }
    const ms = o.material ? [].concat(o.material) : [];
    for (const m of ms) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'lightMap']) addTex(m[k]);
  });
  const env = envRT.width * envRT.height * 8; // half-float RGBA PMREM atlas
  const w = renderer.domElement.width, h = renderer.domElement.height;
  const rts = w * h * 8 * 2 /* composer ping-pong (half float) */ + w * h * 4 /* default fb */ + w * h * 4 /* depth */ + (Q !== 'low' ? w * h * 8 * 0.66 : 0) /* bloom mips */;
  return { textures: tex, geometry: geo, env, renderTargets: rts, total: tex + geo + env + rts, transcodedTo: ktx2.workerConfig ? Object.entries(ktx2.workerConfig).filter(([, v]) => v === true).map(([k]) => k) : [] };
}

// ---------- loop + stats
const clock = new THREE.Clock();
const ft = []; let frames = 0;
const hud = document.getElementById('hud');
const fmt = (b) => (b / 1048576).toFixed(1) + ' MB';
window.__stats = { ready: false };

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const step = STILL ? 0 : dt;
  controls.update();
  mixer.update(step || (frames === 0 ? 0.35 : 0));
  const d = camera.position.distanceTo(rig.position);
  lods.forEach((m, i) => (m.visible = i === (d < 12 ? 0 : d < 30 ? 1 : 2)));
  if (!STILL || frames === 0) {
    for (let i = 0; i < RAIN; i++) {
      const k = i * 6 + 1;
      rp[k] -= 22 * (step || 0.0001); rp[k + 3] -= 22 * (step || 0.0001);
      if (rp[k] < 0) spawn(i, 18);
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
  renderer.info.reset();
  const a = performance.now();
  composer.render();
  ft.push(performance.now() - a);
  if (ft.length > 120) ft.shift();
  frames++;
  if (frames % 15 === 1) {
    const mem = gpuBytes();
    const s = {
      ready: frames > 3, quality: Q, loadMs: Math.round(loadMs), downloadBytes: bytes,
      drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries,
      gpu: mem, cpuMsPerFrame: +(ft.reduce((x, y) => x + y, 0) / ft.length).toFixed(2),
      runnerLod: lods.findIndex((m) => m.visible), size: [renderer.domElement.width, renderer.domElement.height],
    };
    window.__stats = s;
    hud.textContent = `neon noir slice · ${Q}\n` +
      `draws ${s.drawCalls}  tris ${(s.triangles / 1000).toFixed(1)}k\n` +
      `gpu ~${fmt(mem.total)} (tex ${fmt(mem.textures)}, geo ${fmt(mem.geometry)})\n` +
      `download ${fmt(bytes)}  load ${s.loadMs} ms\n` +
      `cpu ${s.cpuMsPerFrame} ms/frame  runner LOD${s.runnerLod}`;
  }
  requestAnimationFrame(frame);
}
frame();
