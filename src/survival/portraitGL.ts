// The three.js side of the 3D portraits (#57): a tiny off-screen scene of one figure (a plain body plus the detailed head parts of
// figure.ts headParts), lit with a cool key and a neon rim light, drawn once into a transparent image. Hosts give it a GL context:
// the browser a throw-away canvas (renderPortraitCanvas), the native build an expo-gl headless context (gl3d.ts).
import * as THREE from 'three';
import type { PortraitModel } from './portrait3d';

/** The scene and camera for a model, `w`×`h` px. Everything is in head units (skull radius 1); +x is where the face looks. */
export function buildPortraitScene(m: PortraitModel, w: number, h: number) {
  const scene = new THREE.Scene();
  const sphere = new THREE.SphereGeometry(1, 24, 16), box = new THREE.BoxGeometry(1, 1, 1);
  const hy = m.full ? 21.5 / 3.3 : 0; // head centre height: feet are at y = 0 in the full figure
  const add = (g: THREE.BufferGeometry, color: string, at: [number, number, number], size: [number, number, number], glow = false) => {
    const mat = glow ? new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.4) }) : new THREE.MeshLambertMaterial({ color });
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(at[0], at[1], at[2]); mesh.scale.set(size[0], size[1], size[2]);
    scene.add(mesh);
  };
  // Head: exactly the parts the street figure's 3D head wears.
  for (const p of m.parts) add(p.shape === 'sphere' ? sphere : box, p.color, [p.at[0], hy + p.at[1], p.at[2]], p.size, p.glow);
  // Body: neck, shoulders, torso, arms and (full) legs, in the body colour; hands in skin.
  add(box, m.skin, [0, hy - 1.15, 0], [0.55, 0.5, 0.55]);
  add(sphere, m.body, [0, hy - 1.75, 0], [0.95, 0.85, 1.95]);
  add(box, m.body, [0, hy - 2.5, 0], [1.4, 2.6, 2.9]);
  for (const z of [-1.95, 1.95]) {
    add(box, m.body, [0, hy - 2.55, z], [0.85, 2.5, 0.85]);
    add(sphere, m.skin, [0, hy - 3.95, z], [0.42, 0.42, 0.42]);
  }
  if (m.full) for (const z of [-0.6, 0.6]) {
    add(box, look2(m.body), [0, 1.35, z], [1.0, 2.7, 1.1]);
    add(box, '#14161b', [0.3, 0.2, z], [1.5, 0.4, 1.1]);
  }
  scene.add(new THREE.AmbientLight(0xb8c6ff, 1.9));
  const key = new THREE.DirectionalLight(0xdbe8ff, 2.4); key.position.set(3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(new THREE.Color(m.rim), 3.2 * m.rimGain); rim.position.set(-4, 2, -5); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(new THREE.Color(m.rim), 1.6 * m.rimGain); rim2.position.set(5, 1, -3); scene.add(rim2);
  // A three-quarter view: from the front and a little to the side the face looks to.
  const H = m.top - m.bottom, W = H * (w / h), mid = (m.top + m.bottom) / 2;
  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0.1, 100);
  const dir = new THREE.Vector3(0.75, 0.12, 1).normalize();
  cam.position.set(dir.x * 20, mid + dir.y * 20, dir.z * 20); cam.lookAt(0, mid, 0);
  return { scene, cam, dispose() { sphere.dispose(); box.dispose(); scene.traverse((o) => { const m2 = (o as THREE.Mesh).material as THREE.Material | undefined; m2?.dispose(); }); } };
}
const look2 = (hex: string) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.55).toString(16).padStart(2, '0')).join('');

/** Draw a model with `renderer` (any host's) and leave the pixels on its target. */
export function drawModel(renderer: THREE.WebGLRenderer, m: PortraitModel, w: number, h: number) {
  const s = buildPortraitScene(m, w, h);
  try { renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(s.scene, s.cam); } finally { s.dispose(); }
}

/** Browser: one transparent snapshot canvas (`w`×`h` device px). The GL context is released at once, so the page keeps its two contexts for the world. */
export function renderPortraitCanvas(m: PortraitModel, w: number, h: number): HTMLCanvasElement {
  const gl = document.createElement('canvas'); gl.width = w; gl.height = h;
  const r = new THREE.WebGLRenderer({ canvas: gl, alpha: true, antialias: true, preserveDrawingBuffer: true, premultipliedAlpha: true });
  try {
    r.setPixelRatio(1); r.setSize(w, h, false);
    drawModel(r, m, w, h);
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.drawImage(gl, 0, 0);
    return out;
  } finally { r.dispose(); r.forceContextLoss(); }
}
