// Neon noir cast viewer: the street block slice plus the 12 cast characters, 12 citizens and companions,
// loaded the way the game would (GLTFLoader + KTX2 + meshopt), with the shared character material
// library, distance LODs and clips. Reports the same window.__stats as the block viewer.
//
// URL params: ?shot=hackers|hunters|citizens|crowd|hero  ?q=low|mid|high  ?clip=idle|walk|run  ?clean  ?still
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
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const P = new URLSearchParams(location.search);
const Q = P.get('q') ?? 'mid';
const STILL = P.has('still');
const SHOT = P.get('shot') ?? 'hackers';
if (P.has('clean')) document.body.classList.add('clean');
const DIST = '/dist/';

export const HACKERS = ['nova', 'relic', 'vector', 'static', 'patch', 'cipher', 'breaker'];
export const HUNTERS = ['trooper', 'bulwark', 'interceptor', 'agent', 'handler', 'grenadier', 'marksman', 'blade'];
export const CITIZENS = ['reporter', 'monk', 'fighter', 'aristocrat', 'fixer', 'ripperdoc', 'medic', 'scavenger',
  'cook', 'office', 'courier', 'busker'];
const COMPANION = { handler: 'k9', breaker: 'spider' };

// who stands where (three coords: street along x, road |z| < 4, sidewalks 4-7, figures face +z)
function layout() {
  const row = (ids, z, x0, dx, clip = P.get('clip') ?? 'idle') => ids.map((id, i) => ({ id, x: x0 + i * dx, z, ry: 0, clip }));
  switch (SHOT) {
    case 'hunters': return { cam: [0.2, 1.35, 5.4], at: [0.2, 1.0, 0], fov: 60, who: row(HUNTERS, 0, -4.35, 1.3) };
    case 'citizens': return { cam: [0.0, 1.3, 5.9], at: [0.0, 0.95, 0], fov: 68, who: row(CITIZENS, 0, -5.775, 1.05) };
    case 'hero': return { cam: [-0.2, 1.45, 3.1], at: [-0.2, 1.1, 0], fov: 38,
      who: [{ id: 'cipher', x: -0.85, z: 0, ry: 0.25, clip: 'idle' }, { id: 'agent', x: 0.55, z: -0.3, ry: -0.35, clip: 'idle' }] };
    case 'crowd': { // a busy night street: everyone walking both ways on the sidewalks, two chases on the road
      const who = [];
      [...CITIZENS, ...CITIZENS].forEach((id, i) => {
        const side = i % 2 ? 1 : -1;
        who.push({ id, x: -18 + (i * 37) % 36, z: side * (5 + (i % 3) * 0.6), ry: side > 0 ? Math.PI / 2 : -Math.PI / 2, clip: 'walk', walk: 1.25 * -side });
      });
      who.push({ id: 'nova', x: -2, z: 1.2, ry: Math.PI / 2, clip: 'run', walk: 3.4 });
      who.push({ id: 'interceptor', x: -6, z: 1.0, ry: Math.PI / 2, clip: 'run', walk: 3.4 });
      who.push({ id: 'cipher', x: 6, z: -1.5, ry: -Math.PI / 2, clip: 'run', walk: -3.4 });
      who.push({ id: 'agent', x: 10, z: -1.3, ry: -Math.PI / 2, clip: 'run', walk: -3.4 });
      who.push({ id: 'handler', x: -10, z: -2.6, ry: 0.3, clip: 'idle' });
      // portrait phones look straight down the street so both sidewalks stay in frame
      return innerWidth < innerHeight ? { cam: [-21, 3.0, 0], at: [4, 1.2, 0], fov: 50, who } : { cam: [-15, 3.6, 2.2], at: [2, 1.1, -0.4], fov: 50, who };
    }
    default: return { cam: [0.3, 1.35, 5.0], at: [0.3, 1.0, 0], fov: 52, who: row(HACKERS, 0, -3.9, 1.3) };
  }
}
const L = layout();

const renderer = new THREE.WebGLRenderer({ antialias: Q !== 'low', powerPreference: 'high-performance' });
// same render scale as the block viewer: a pixel budget per tier (megapixels of drawing buffer)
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
const camera = new THREE.PerspectiveCamera(L.fov, innerWidth / innerHeight, 0.1, 160);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
camera.position.set(...L.cam); controls.target.set(...L.at); camera.updateProjectionMatrix();

let bytes = 0;
const manager = new THREE.LoadingManager();
const ktx2 = new KTX2Loader(manager).setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(renderer);
const gltf = new GLTFLoader(manager).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
const ids = [...new Set(L.who.flatMap((w) => [w.id, COMPANION[w.id]].filter(Boolean)))];
const t0 = performance.now();
const [block, lm, probe, lib, ...chars] = await Promise.all([
  gltf.loadAsync(DIST + 'street_block.glb'), ktx2.loadAsync(DIST + 'street_block_lm.ktx2'),
  new RGBELoader(manager).loadAsync(DIST + 'probe.hdr'), gltf.loadAsync(DIST + 'characters/materials.glb'),
  ...ids.map((id) => gltf.loadAsync(`${DIST}characters/${id}.glb`)),
]);
const loadMs = performance.now() - t0;
for (const e of performance.getEntriesByType('resource')) {
  if (e.name.includes('/dist/') || e.name.includes('/basis/') || e.name.includes('meshopt')) bytes += e.encodedBodySize || e.transferSize || 0;
}
const CH = Object.fromEntries(ids.map((id, i) => [id, chars[i]]));

// ---------- block, baked lighting, probe (same as the block viewer)
const pmrem = new THREE.PMREMGenerator(renderer);
probe.mapping = THREE.EquirectangularReflectionMapping;
const envRT = pmrem.fromEquirectangular(probe);
scene.environment = envRT.texture;
lm.channel = 1; lm.colorSpace = THREE.SRGBColorSpace;
block.scene.traverse((o) => {
  if (!o.isMesh) return;
  o.matrixAutoUpdate = false; o.updateMatrix();
  const m = o.material, x = m.userData ?? {};
  if (x.lightmap) { m.lightMap = lm; m.lightMapIntensity = (x.lightmapScale ?? 1) * Math.PI; }
  m.envMapIntensity = /asphalt|pavers/.test(m.name) ? 1.4 : 0.6;
  if (/signs|shop|windows|neon/.test(m.name)) m.side = THREE.DoubleSide;
});
scene.add(block.scene);

// ---------- shared character materials: one instance per name for the whole cast
const LIB = {};
lib.scene.traverse((o) => { if (o.isMesh) LIB[o.material.name] = o.material; });
for (const m of Object.values(LIB)) { m.vertexColors = true; m.envMapIntensity = m.name === 'ch_armor' ? 0.9 : 0.45; m.needsUpdate = true; }
if (LIB.ch_glow) LIB.ch_glow.emissiveIntensity *= 0.45; // small accents: bright enough to bloom, not to wash the figure

const mixers = [], actors = [];
function spawn(id, x, z, ry, clip, walk = 0) {
  const src = CH[id];
  const root = SkeletonUtils.clone(src.scene);
  root.position.set(x, 0, z); root.rotation.y = ry;
  const lods = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = LIB[o.material.name] ?? o.material;
    o.frustumCulled = false; // skinned bounds follow the rest pose; cull per actor below
    let n = o, m = null;
    while (n && !(m = /_LOD(\d)/.exec(n.name))) n = n.parent; // multi-material LODs are groups of primitives
    if (m) (lods[+m[1]] ??= []).push(o);
  });
  scene.add(root);
  const mixer = new THREE.AnimationMixer(root);
  const a = src.animations.find((c) => c.name === clip) ?? src.animations[0];
  if (a) { const act = mixer.clipAction(a); act.play(); act.time = (x * 0.37 + z) % a.duration; if (act.time < 0) act.time += a.duration; }
  mixers.push(mixer);
  actors.push({ root, lods, walk, x0: x });
  return root;
}
for (const w of L.who) {
  spawn(w.id, w.x, w.z, w.ry, w.clip, w.walk);
  const c = COMPANION[w.id];
  if (c) spawn(c, w.x + 0.55, w.z + 0.25, w.ry, w.clip === 'run' ? 'run' : w.clip, w.walk);
}

// character lights: not baked (they move); a cool key from the sky glow and two neon rims
const key = new THREE.DirectionalLight(0x9fb4ff, 1.1); key.position.set(-3, 6, 6); scene.add(key);
const rimA = new THREE.PointLight(0xff2e88, 14, 9, 2); rimA.position.set(L.at[0] - 3.5, 2.4, L.at[2] - 1.5); scene.add(rimA);
const rimB = new THREE.PointLight(0x00e5ff, 12, 9, 2); rimB.position.set(L.at[0] + 3.5, 2.0, L.at[2] - 1.2); scene.add(rimB);
const fill = new THREE.PointLight(0xffd8b0, 9, 8, 2); fill.position.set(L.cam[0], 2.6, L.cam[2] - 1); scene.add(fill);

const RAIN = Q === 'low' ? 1200 : Q === 'mid' ? 2500 : 4000;
const rp = new Float32Array(RAIN * 6);
const drop = (i, y = Math.random() * 18) => { const x = -22 + Math.random() * 44, z = -7 + Math.random() * 14; rp.set([x, y, z, x + 0.02, y + 0.45, z], i * 6); };
for (let i = 0; i < RAIN; i++) drop(i);
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3).setUsage(THREE.DynamicDrawUsage));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9fb8d8, transparent: true, opacity: 0.22 }));
rain.frustumCulled = false; scene.add(rain);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
if (Q !== 'low') composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), Q === 'high' ? 0.9 : 0.75, 0.55, 0.82));
composer.addPass(new OutputPass());
addEventListener('resize', () => { renderer.setPixelRatio(pixelRatio()); composer.setPixelRatio(pixelRatio()); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); });

const drawn = new Set();
function gpuBytes() {
  const seen = new Set(); let tex = 0, geo = 0;
  const addTex = (t) => {
    if (!t || seen.has(t)) return; seen.add(t);
    if (t.mipmaps?.length) tex += t.mipmaps.reduce((s, m) => s + m.data.byteLength, 0); // KTX2: as transcoded (ASTC/BC/ETC)
    else if (t.image?.data) tex += t.image.data.byteLength * (t.generateMipmaps ? 4 / 3 : 1);
    else if (t.image?.width) tex += t.image.width * t.image.height * 4 * 4 / 3;
  };
  scene.traverse((o) => {
    // three uploads a geometry on its first draw and keeps it: count every geometry drawn so far
    if (o.geometry && o.visible && o.parent?.visible !== false) drawn.add(o.geometry);
    if (o.geometry && drawn.has(o.geometry) && !seen.has(o.geometry)) {
      seen.add(o.geometry);
      for (const a of Object.values(o.geometry.attributes)) geo += a.array.byteLength;
      if (o.geometry.index) geo += o.geometry.index.array.byteLength;
    }
    if (o.isSkinnedMesh && !seen.has(o.skeleton)) { seen.add(o.skeleton); geo += o.skeleton.bones.length * 64 * 2; }
    for (const m of o.material ? [].concat(o.material) : []) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'lightMap']) addTex(m[k]);
  });
  const env = envRT.width * envRT.height * 8;
  const w = renderer.domElement.width, h = renderer.domElement.height;
  const rts = w * h * 8 * 2 /* composer ping-pong (half float) */ + w * h * 4 + w * h * 4 + (Q !== 'low' ? w * h * 8 * 0.66 : 0);
  return { textures: tex, geometry: geo, env, renderTargets: rts, total: tex + geo + env + rts };
}

const clock = new THREE.Clock();
const ft = []; let frames = 0;
const hud = document.getElementById('hud');
const fmt = (b) => (b / 1048576).toFixed(1) + ' MB';
const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere();
window.__stats = { ready: false };
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), step = STILL ? 0 : dt;
  controls.update();
  for (const m of mixers) m.update(step || (frames === 0 ? 0.001 : 0));
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const lodCount = [0, 0, 0, 0];
  for (const a of actors) {
    if (a.walk && step) { a.root.position.x += a.walk * step; if (a.root.position.x > 22) a.root.position.x -= 44; if (a.root.position.x < -22) a.root.position.x += 44; }
    sphere.center.copy(a.root.position).setY(1); sphere.radius = 1.3;
    const d = camera.position.distanceTo(sphere.center);
    const lod = !frustum.intersectsSphere(sphere) ? -1 : d < 9 ? 0 : d < 20 ? 1 : 2;
    lodCount[lod < 0 ? 3 : lod]++;
    a.lods.forEach((ms, i) => ms.forEach((m) => (m.visible = i === lod)));
  }
  if (!STILL || frames === 0) {
    for (let i = 0; i < RAIN; i++) { const k = i * 6 + 1; rp[k] -= 22 * (step || 0.0001); rp[k + 3] -= 22 * (step || 0.0001); if (rp[k] < 0) drop(i, 18); }
    rainGeo.attributes.position.needsUpdate = true;
  }
  renderer.info.reset();
  const t = performance.now(); composer.render(); ft.push(performance.now() - t); if (ft.length > 120) ft.shift();
  frames++;
  if (frames % 15 === 1) {
    const mem = gpuBytes();
    const s = { ready: frames > 3, shot: SHOT, quality: Q, loadMs: Math.round(loadMs), downloadBytes: bytes, actors: actors.length,
      lods: { lod0: lodCount[0], lod1: lodCount[1], lod2: lodCount[2], culled: lodCount[3] },
      drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures,
      gpu: mem, cpuMsPerFrame: +(ft.reduce((x, y) => x + y, 0) / ft.length).toFixed(2), size: [renderer.domElement.width, renderer.domElement.height] };
    window.__stats = s;
    hud.textContent = `neon noir cast · ${SHOT} · ${Q}\nactors ${s.actors} (LOD0 ${lodCount[0]} / LOD1 ${lodCount[1]} / LOD2 ${lodCount[2]} / culled ${lodCount[3]})\n` +
      `draws ${s.drawCalls}  tris ${(s.triangles / 1000).toFixed(1)}k\ngpu ~${fmt(mem.total)} (tex ${fmt(mem.textures)}, geo ${fmt(mem.geometry)})\n` +
      `download ${fmt(bytes)}  load ${s.loadMs} ms\ncpu ${s.cpuMsPerFrame} ms/frame`;
  }
  requestAnimationFrame(frame);
}
frame();
