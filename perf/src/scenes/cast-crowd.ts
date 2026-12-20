// "cast-crowd": the real neon noir slice from poc/assets/dist (street block GLB, baked lightmap, probe) with the
// character cast on it: 24 citizens walking the sidewalks, two hackers running from two hunters, a K-9 handler.
// Characters share one material library (one texture set), switch LOD by distance and are culled per actor.
// Assets are copied into public/slice by runners/copy-slice.mjs (npm run build does it).
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { TierCfg } from '../tiers';
import type { BenchScene } from './types';

const CITIZENS = ['reporter', 'monk', 'fighter', 'aristocrat', 'fixer', 'ripperdoc', 'medic', 'scavenger', 'cook', 'office', 'courier', 'busker'];
type Actor = { root: THREE.Object3D; lods: THREE.Object3D[][]; mixer: THREE.AnimationMixer; x0: number; speed: number };

export async function createCastCrowd(renderer: THREE.WebGLRenderer, cfg0: TierCfg): Promise<BenchScene> {
  let cfg = cfg0;
  const base = './slice/';
  const ktx2 = new KTX2Loader().setTranscoderPath(base + 'basis/').detectSupport(renderer);
  const gltf = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const who: { id: string; x: number; z: number; ry: number; clip: string; speed: number }[] = [];
  [...CITIZENS, ...CITIZENS].forEach((id, i) => {
    const side = i % 2 ? 1 : -1;
    who.push({ id, x: -18 + (i * 37) % 36, z: side * (5 + (i % 3) * 0.6), ry: side > 0 ? Math.PI / 2 : -Math.PI / 2, clip: 'walk', speed: 1.25 * -side });
  });
  who.push({ id: 'prism', x: -2, z: 1.2, ry: Math.PI / 2, clip: 'run', speed: 3.4 }, { id: 'interceptor', x: -6, z: 1.0, ry: Math.PI / 2, clip: 'run', speed: 3.4 },
    { id: 'cipher', x: 6, z: -1.5, ry: -Math.PI / 2, clip: 'run', speed: -3.4 }, { id: 'agent', x: 10, z: -1.3, ry: -Math.PI / 2, clip: 'run', speed: -3.4 },
    { id: 'handler', x: -10, z: -2.6, ry: 0.3, clip: 'idle', speed: 0 }, { id: 'k9', x: -9.45, z: -2.35, ry: 0.3, clip: 'idle', speed: 0 });
  // ?chars=0 measures the bare slice (block + lightmap + probe) for a baseline
  if (new URLSearchParams(location.search).get('chars') === '0') who.length = 0;
  const ids = [...new Set(who.map((w) => w.id))];
  const [block, lm, probe, lib, ...chars] = await Promise.all([
    gltf.loadAsync(base + 'street_block.glb'), ktx2.loadAsync(base + 'street_block_lm.ktx2'), new HDRLoader().loadAsync(base + 'probe.hdr'),
    gltf.loadAsync(base + 'characters/materials.glb'), ...ids.map((id) => gltf.loadAsync(`${base}characters/${id}.glb`)),
  ]);
  const CH: Record<string, GLTF> = Object.fromEntries(ids.map((id, i) => [id, chars[i]]));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a14);
  scene.fog = new THREE.FogExp2(0x0b1020, 0.022);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 160);
  const pmrem = new THREE.PMREMGenerator(renderer);
  probe.mapping = THREE.EquirectangularReflectionMapping;
  const envRT = pmrem.fromEquirectangular(probe); probe.dispose(); pmrem.dispose();
  scene.environment = envRT.texture;
  lm.channel = 1; lm.colorSpace = THREE.SRGBColorSpace;
  block.scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!m) return;
    o.matrixAutoUpdate = false; o.updateMatrix();
    if (m.userData?.lightmap) { m.lightMap = lm; m.lightMapIntensity = (m.userData.lightmapScale ?? 1) * Math.PI; }
    m.envMapIntensity = /asphalt|pavers/.test(m.name) ? 1.4 : 0.6;
    if (/signs|shop|windows|neon/.test(m.name)) m.side = THREE.DoubleSide;
  });
  scene.add(block.scene);

  const LIB: Record<string, THREE.MeshStandardMaterial> = {};
  lib.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m) LIB[m.name] = m; });
  for (const m of Object.values(LIB)) { m.vertexColors = true; m.envMapIntensity = m.name === 'ch_armor' ? 0.9 : 0.45; }
  if (LIB.ch_glow) LIB.ch_glow.emissiveIntensity *= 0.45;
  const actors: Actor[] = [];
  for (const w of who) {
    const src = CH[w.id], root = SkeletonUtils.clone(src.scene);
    root.position.set(w.x, 0, w.z); root.rotation.y = w.ry;
    const lods: THREE.Object3D[][] = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = LIB[(mesh.material as THREE.Material).name] ?? mesh.material;
      mesh.frustumCulled = false;
      let n: THREE.Object3D | null = o, m: RegExpExecArray | null = null;
      while (n && !(m = /_LOD(\d)/.exec(n.name))) n = n.parent;
      if (m) (lods[+m[1]] ??= []).push(o);
    });
    const mixer = new THREE.AnimationMixer(root);
    const clip = src.animations.find((c) => c.name === w.clip) ?? src.animations[0];
    if (clip) mixer.clipAction(clip).play();
    scene.add(root);
    actors.push({ root, lods, mixer, x0: w.x, speed: w.speed });
  }
  const key = new THREE.DirectionalLight(0x9fb4ff, 1.1); key.position.set(-3, 6, 6); scene.add(key);
  const lights = [0xff2e88, 0x00e5ff, 0xffd8b0, 0x9b5cff].map((c, i) => {
    const l = new THREE.PointLight(c, 12, 10, 2); l.position.set(-9 + i * 6, 2.4, i % 2 ? -2 : 2); scene.add(l); return l;
  });

  let composer: EffectComposer | null = null;
  let size = { w: 1, h: 1 };
  const makePost = () => {
    composer?.dispose(); composer = null;
    if (cfg.post === 'none') return;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: cfg.antialias ? 4 : 0 });
    composer = new EffectComposer(renderer, rt);
    composer.renderTarget2.depthBuffer = false;
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.8, 0.55, 0.82);
    composer.addPass(bloom); composer.addPass(new OutputPass());
    (composer as any).__bloom = bloom;
  };
  const resize = (w: number, h: number) => {
    size = { w, h };
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
      const pr = renderer.getPixelRatio() * cfg.bloomScale;
      ((composer as any).__bloom as UnrealBloomPass).setSize(Math.round(w * pr), Math.round(h * pr));
    }
  };
  const applyTier = (c: TierCfg) => {
    cfg = c;
    lights.forEach((l, i) => (l.visible = i < c.lights));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, c.dprCap));
    makePost(); resize(size.w, size.h);
  };
  applyTier(cfg);

  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere(new THREE.Vector3(), 1.3);
  const look = new THREE.Vector3(2, 1.1, -0.4);
  return {
    name: 'cast-crowd',
    setTier: applyTier,
    resize,
    frame(t: number) {
      const s = t / 1000;
      // a slow dolly down the street from above the road (portrait phones see more of the sidewalks)
      if (camera.aspect < 1) { camera.position.set(-21 + (s % 20) * 0.5, 3.0, 0); look.set(camera.position.x + 25, 1.2, 0); }
      else { camera.position.set(-15 + (s % 20) * 0.6, 3.6, 2.2); look.set(camera.position.x + 17, 1.1, -0.4); }
      camera.lookAt(look);
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const a of actors) {
        a.mixer.setTime(s);
        let x = a.x0 + a.speed * s; x = ((x + 22) % 44 + 44) % 44 - 22;
        a.root.position.x = x;
        sphere.center.set(x, 1, a.root.position.z);
        const d = camera.position.distanceTo(sphere.center);
        const lod = !frustum.intersectsSphere(sphere) ? -1 : d < 9 ? 0 : d < 20 ? 1 : 2;
        a.lods.forEach((ms, i) => ms.forEach((m) => (m.visible = i === lod)));
      }
      if (composer) composer.render(); else renderer.render(scene, camera);
    },
    dispose() {
      composer?.dispose(); envRT.dispose(); lm.dispose();
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); });
      Object.values(LIB).forEach((m) => m.dispose());
    },
  };
}
