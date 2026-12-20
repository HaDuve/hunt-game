// "cast-crowd": the shipping renderer (poc/render NeonRenderer, its street block, tiers and memory plan) with the
// character cast from poc/assets/dist/characters on it: 24 citizens walking the pavements, two hackers running from
// two hunters, a K-9 handler. Characters share one material library (one texture set), switch LOD by distance and
// are culled per actor. ?chars=0 runs the same thing without characters as a baseline.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { NeonRenderer } from '../../../poc/render/src/neon';
import { buildBlock } from '../../../poc/render/src/scene';
import type { BenchScene, SceneFactory } from './types';

const CITIZENS = ['reporter', 'monk', 'fighter', 'aristocrat', 'fixer', 'ripperdoc', 'medic', 'scavenger', 'cook', 'office', 'courier', 'busker'];
type Actor = { root: THREE.Object3D; lods: THREE.Object3D[][]; mixer: THREE.AnimationMixer; x0: number; speed: number };

export const createCastCrowd: SceneFactory = async (canvas, tier) => {
  const neon = new NeonRenderer({ canvas, quality: tier, start: 'mid' });
  const block = buildBlock(7);
  neon.setBlock(block);
  const base = './slice/characters/';
  const ktx2 = new KTX2Loader().setTranscoderPath('./slice/basis/').detectSupport(neon.renderer);
  const gltf = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);

  // the street along x: road |z| < 4, pavements 4-7 (0.15 m high)
  const who: { id: string; x: number; y: number; z: number; ry: number; clip: string; speed: number }[] = [];
  [...CITIZENS, ...CITIZENS].forEach((id, i) => {
    const side = i % 2 ? 1 : -1;
    who.push({ id, x: -18 + (i * 37) % 36, y: 0.15, z: side * (4.8 + (i % 3) * 0.7), ry: side > 0 ? Math.PI / 2 : -Math.PI / 2, clip: 'walk', speed: 1.25 * -side });
  });
  who.push({ id: 'nova', x: -2, y: 0, z: 1.2, ry: Math.PI / 2, clip: 'run', speed: 3.4 }, { id: 'interceptor', x: -6, y: 0, z: 1.0, ry: Math.PI / 2, clip: 'run', speed: 3.4 },
    { id: 'cipher', x: 6, y: 0, z: -1.5, ry: -Math.PI / 2, clip: 'run', speed: -3.4 }, { id: 'agent', x: 10, y: 0, z: -1.3, ry: -Math.PI / 2, clip: 'run', speed: -3.4 },
    { id: 'handler', x: -10, y: 0, z: -2.6, ry: 0.3, clip: 'idle', speed: 0 }, { id: 'k9', x: -9.45, y: 0, z: -2.35, ry: 0.3, clip: 'idle', speed: 0 });
  if (new URLSearchParams(location.search).get('chars') === '0') who.length = 0;
  const ids = [...new Set(who.map((w) => w.id))];
  const actors: Actor[] = [];
  if (ids.length) {
    const [lib, ...chars] = await Promise.all([gltf.loadAsync(base + 'materials.glb'), ...ids.map((id) => gltf.loadAsync(`${base}${id}.glb`))]);
    const CH: Record<string, GLTF> = Object.fromEntries(ids.map((id, i) => [id, chars[i]]));
    const LIB: Record<string, THREE.MeshStandardMaterial> = {};
    lib.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m) LIB[m.name] = m; });
    for (const m of Object.values(LIB)) m.vertexColors = true;
    if (LIB.ch_glow) LIB.ch_glow.emissiveIntensity *= 0.45;
    for (const w of who) {
      const src = CH[w.id], root = SkeletonUtils.clone(src.scene);
      root.position.set(w.x, w.y, w.z); root.rotation.y = w.ry;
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
      // moving figures stay out of the static reflection probe (NeonRenderer skips layer-1 objects when it captures)
      root.traverse((o) => o.layers.enable(1));
      neon.scene.add(root);
      actors.push({ root, lods, mixer, x0: w.x, speed: w.speed });
    }
  }

  const cam = new THREE.PerspectiveCamera(50, 1, 0.3, 160);
  const focus = new THREE.Vector3();
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere(new THREE.Vector3(), 1.3);
  const scene: BenchScene = {
    name: 'cast-crowd',
    renderer: neon.renderer,
    get tier() { return neon.scaler.tier; },
    get changes() { return neon.scaler.changes; },
    forceDown: (t, why) => neon.forceDown(t / 1000, why),
    resize(w, h) { cam.aspect = w / h; cam.updateProjectionMatrix(); neon.resize(w, h); },
    frame(t, dt) {
      const s = t / 1000, k = s % 20;
      // a slow dolly down the street from above the road; portrait phones look straight along it
      if (cam.aspect < 1) { cam.position.set(-21 + k * 0.5, 3.0, 0); focus.set(cam.position.x + 25, 1.2, 0); }
      else { cam.position.set(-15 + k * 0.6, 3.6, 2.2); focus.set(cam.position.x + 17, 1.1, -0.4); }
      cam.lookAt(focus); cam.updateMatrixWorld();
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      for (const a of actors) {
        const x = (((a.x0 + a.speed * s + 22) % 44) + 44) % 44 - 22;
        a.root.position.x = x;
        sphere.center.set(x, 1, a.root.position.z);
        const d = cam.position.distanceTo(sphere.center);
        const lod = !frustum.intersectsSphere(sphere) ? -1 : d < 9 ? 0 : d < 20 ? 1 : 2;
        a.lods.forEach((ms, i) => ms.forEach((m) => (m.visible = i === lod)));
        if (lod >= 0) a.mixer.setTime(s); // culled actors skip skinning updates
      }
      neon.frame(cam, s, dt, focus);
    },
    dispose() { neon.pipe.dispose(); neon.renderer.dispose(); },
  };
  return scene;
};
