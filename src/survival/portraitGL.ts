// The three.js side of the 3D portraits (#57): a tiny off-screen scene of one figure (a plain body plus the detailed head parts of
// figure.ts headParts), lit with a cool key and a neon rim light, drawn once into a transparent image. Hosts give it a GL context:
// the browser a canvas of its own (renderPortraitCanvas), the native build an expo-gl headless context (gl3d.ts).
import * as THREE from 'three';
import { BODY, type PortraitModel } from './portrait3d';
import { buildCast } from './castGL';
import { hackerOf, ownHead } from './cast';
import { buildBust } from './dollhouse/bust';
import { CAST, castOf, faceOf } from './dollhouse/casting';
import { load, scan } from './dollhouse/folk';

/** Where the camera stands: near-frontal, and the security camera's view from above. */
const FRONT = new THREE.Vector3(1, 0.1, 0.42).normalize(), CCTV = new THREE.Vector3(0.9, 0.55, 0.6).normalize();
/** Top of the cast's full-length frame, head units. */
export const CAST_TOP = 10.6;
/** The scene and camera for a model, `w`×`h` px. Everything is in head units (skull radius 1); +x is where the face looks. */
export function buildPortraitScene(m: PortraitModel, w: number, h: number) {
  const scene = new THREE.Scene();
  const sphere = new THREE.SphereGeometry(1, 24, 16), box = new THREE.BoxGeometry(1, 1, 1);
  const hy = m.full ? BODY.headY : 0; // head centre height: feet are at y = 0 in the full figure
  const add = (g: THREE.BufferGeometry, color: string, at: [number, number, number], size: readonly [number, number, number], glow = false, rotX = 0) => {
    const mat = glow ? new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.4) }) : new THREE.MeshLambertMaterial({ color });
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(at[0], at[1], at[2]); mesh.scale.set(size[0], size[1], size[2]); mesh.rotation.x = rotX;
    scene.add(mesh);
  };
  // The cast (hackers and hunters): the detailed model, the head-and-shoulders view the same model moved down to the head.
  let cast: ReturnType<typeof buildCast> | null = null;
  const doll = m.doll ? buildBust(m, m.cctv ? CCTV : FRONT) : null;
  if (doll) scene.add(doll.group);
  else if (m.look === 'hacker' || m.look === 'hunter' || m.citizen) {
    cast = buildCast(m.look === 'hacker' ? { look: 'hacker', hood: m.hood } : m.look === 'hunter' ? { look: 'hunter', kit: m.kit ?? 0, skin: m.skin, hair: m.hair ?? '#222', nemesis: !!m.nemesis }
      : { look: 'citizen', c: m.citizen!, skin: m.skin, hair: m.hair ?? '#222', len: m.len ?? 1, hood: m.hood }, hackerOf);
    // Head and shoulders: the same model, scaled up so the (six-heads-tall) figure's head fills the frame like the old head did.
    if (!m.full) { cast.group.scale.setScalar(1.3); cast.group.position.y = -cast.headY * 1.3; }
    scene.add(cast.group);
  }
  // Head: exactly the parts the street figure's 3D head wears.
  if (!cast && !doll) for (const p of m.parts) add(p.shape === 'sphere' ? sphere : box, p.color, [p.at[0], hy + p.at[1], p.at[2]], p.size, p.glow);
  if (cast || doll) { /* these models have their own body */ } else if (m.full) {
    // A slim, tall body: legs, torso, a neck, arms hanging a few degrees away from it, hands in skin.
    const L = BODY.legs, T = BODY.torso, A = BODY.arm, torsoY = L.size[1] + T.size[1] / 2, shoulderY = L.size[1] + T.size[1] - 0.15;
    for (const z of [-L.z, L.z]) {
      add(box, look2(m.body), [0, L.size[1] / 2, z], L.size);
      add(box, '#14161b', [0.3, 0.2, z], [1.5, 0.4, 0.95]);
    }
    add(box, m.body, [0, torsoY, 0], T.size);
    const torsoTop = L.size[1] + T.size[1], neckLen = hy - 1 - torsoTop + 0.3;
    add(box, m.skin, [0, torsoTop + (neckLen - 0.3) / 2 + 0.05, 0], [0.5, neckLen, 0.5]);
    for (const sz of [-1, 1]) {
      // Hung from the shoulder, the hand swung a few degrees out (away from the torso): rotating about x by -sz*splay moves the end outward.
      const th = -sz * A.splay, len = A.size[1], z0 = sz * A.z, sin = Math.sin(th), cos = Math.cos(th);
      add(box, m.body, [0, shoulderY - (len / 2) * cos, z0 - (len / 2) * sin], A.size, false, th);
      add(sphere, m.skin, [0, shoulderY - (len + 0.1) * cos, z0 - (len + 0.1) * sin], [0.3, 0.3, 0.3]);
    }
  } else {
    // Head and shoulders: neck, shoulders, torso and arms, in the body colour; hands in skin.
    add(box, m.skin, [0, hy - 1.15, 0], [0.55, 0.5, 0.55]);
    add(sphere, m.body, [0, hy - 1.75, 0], [0.95, 0.85, 1.95]);
    add(box, m.body, [0, hy - 2.5, 0], [1.4, 2.6, 2.9]);
    for (const z of [-1.95, 1.95]) {
      add(box, m.body, [0, hy - 2.55, z], [0.85, 2.5, 0.85]);
      add(sphere, m.skin, [0, hy - 3.95, z], [0.42, 0.42, 0.42]);
    }
  }
  // Light: a cool hemisphere fill (bluish sky, near-black ground) instead of flat ambient, so forms keep their shading;
  // a key from the camera's side and above, a strong rim from behind on the camera's side in the look's neon.
  if (cast) {
    // The cast is toon-shaded: a softer fill and key so the three bands read, the neon rim from behind so it only edges the silhouette.
    scene.add(new THREE.HemisphereLight(0xfff4ee, 0x3a3440, 1.7));
    const key = new THREE.DirectionalLight(0xfff0e0, 1.45); key.position.set(4, 6, 3); scene.add(key);
    const rim = new THREE.DirectionalLight(new THREE.Color(m.rim), 2.2 * m.rimGain); rim.position.set(-4, 2.5, -2.5); scene.add(rim);
  } else {
  scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x0a0c12, 0.5));
  const key = new THREE.DirectionalLight(0xdbe8ff, 2.2); key.position.set(3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(new THREE.Color(m.rim), 4.0 * m.rimGain); rim.position.set(-3, 3, 4); scene.add(rim);
  }
  // A three-quarter view from the front and a little to the side the face looks to; the security camera looks down from higher up.
  // The cast stands taller (hair, helmets, antennas): its full-length frame reaches higher.
  const top = (cast || doll) && m.full ? CAST_TOP : m.top;
  const H = top - m.bottom, W = H * (w / h), mid = (top + m.bottom) / 2;
  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0.1, 100);
  // The cast faces the camera more (the moodboards are near-frontal), turned a little to show depth.
  const dir = (m.cctv ? CCTV.clone() : cast || doll ? FRONT.clone() : new THREE.Vector3(0.75, 0.12, 1)).normalize();
  cam.position.set(dir.x * 20, mid + dir.y * 20, dir.z * 20); cam.lookAt(0, mid, 0);
  // A soft ground ellipse under the feet (full figure): a flat disc, dark and see-through.
  if (m.full) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(0.1, 0.02, 0); disc.scale.set(2.4, 1.8, 1); scene.add(disc);
  }
  return { scene, cam, dispose() { cast?.dispose(); doll?.dispose(); sphere.dispose(); box.dispose(); scene.traverse((o) => { const m2 = (o as THREE.Mesh).material as THREE.Material | undefined; m2?.dispose(); }); } };
}
const look2 = (hex: string) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.55).toString(16).padStart(2, '0')).join('');

/** The person in this portrait may still be on their way (folk.ts): wait for them, then draw. Null once they are here. */
export function awaited(m: PortraitModel): Promise<unknown> | null {
  if (!m.doll) return null;
  const own = ownHead(m.look, m), who = [CAST[castOf(m.look, m)].who, ...(own ? [CAST[own.key].who] : []), ...(m.unmasked && m.app ? [faceOf(m.app)] : [])].filter((k) => !scan(k));
  return who.length ? Promise.all(who.map(load)) : null;
}

/** The last portrait's scene per renderer. It is let go once the next one is drawn: its shaders are then still there for the next. */
const last = new WeakMap<THREE.WebGLRenderer, () => void>();
/** Draw a model with `renderer` (any host's) and leave the pixels on its target. */
export function drawModel(renderer: THREE.WebGLRenderer, m: PortraitModel, w: number, h: number) {
  const s = buildPortraitScene(m, w, h), was = last.get(renderer);
  last.set(renderer, () => s.dispose());
  try { renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(s.scene, s.cam); } finally { was?.(); }
}

/** Browser: one renderer for all portraits, let go once none was asked for in a while, so the page keeps its contexts for the world. */
let studio: { gl: HTMLCanvasElement; r: THREE.WebGLRenderer; close: ReturnType<typeof setTimeout> | undefined } | null = null;
const STUDIO_MS = 12000;
function closeStudio() { const s = studio; studio = null; if (!s) return; clearTimeout(s.close); last.get(s.r)?.(); s.r.dispose(); s.r.forceContextLoss(); }
/** Browser: one transparent snapshot canvas (`w`×`h` device px). */
export function renderPortraitCanvas(m: PortraitModel, w: number, h: number): HTMLCanvasElement {
  if (!studio) { const gl = document.createElement('canvas'); studio = { gl, r: new THREE.WebGLRenderer({ canvas: gl, alpha: true, antialias: true, preserveDrawingBuffer: true, premultipliedAlpha: true }), close: undefined }; }
  const { gl, r } = studio; clearTimeout(studio.close); studio.close = setTimeout(closeStudio, STUDIO_MS);
  try {
    r.setPixelRatio(1); if (gl.width !== w || gl.height !== h) r.setSize(w, h, false);
    drawModel(r, m, w, h);
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx || r.getContext().isContextLost()) throw new Error('no context');
    ctx.drawImage(gl, 0, 0);
    return out;
  } catch (e) { closeStudio(); throw e; }
}
