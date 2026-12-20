// "neon-render": the shipping renderer (poc/render, thread 4) drawing its night street block, measured as is:
// same pipeline, tiers, memory plan and auto-scaler. The camera does the demo's slow hero orbit, deterministic in t.
import * as THREE from 'three';
import { NeonRenderer } from '../../../poc/render/src/neon';
import { buildBlock } from '../../../poc/render/src/scene';
import type { BenchScene, SceneFactory } from './types';

export const createNeonRender: SceneFactory = (canvas, tier) => {
  const neon = new NeonRenderer({ canvas, quality: tier, start: 'mid' });
  const block = buildBlock(7);
  neon.setBlock(block);
  const cam = new THREE.PerspectiveCamera(42, 1, 0.3, 160);
  const focus = new THREE.Vector3(), off = new THREE.Vector3(-1, 1.3, -1);
  const scene: BenchScene = {
    name: 'neon-render',
    renderer: neon.renderer,
    get tier() { return neon.scaler.tier; },
    get changes() { return neon.scaler.changes; },
    forceDown: (t, why) => neon.forceDown(t / 1000, why),
    resize(w, h) { cam.aspect = w / h; cam.fov = w < h ? 62 : 42; cam.updateProjectionMatrix(); neon.resize(w, h); },
    frame(t, dt) {
      const s = t / 1000, a = 0.75 + Math.sin(s * 0.08) * 0.55, r = 10.5;
      focus.copy(block.hero).add(off);
      cam.position.set(focus.x + Math.cos(a) * r, 3.4 + Math.sin(s * 0.11) * 0.6, focus.z + Math.sin(a) * r);
      cam.lookAt(focus);
      neon.frame(cam, s, dt, focus);
    },
    dispose() { neon.pipe.dispose(); neon.renderer.dispose(); },
  };
  return scene;
};
