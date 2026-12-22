// Portraits in the dollhouse look: the street model itself, posed by actors.ts and baked into plain vertices, under a studio light
// (warm key, violet fill, pink and cyan from behind, the comic finish of comic.ts). Lineup, contacts, crew picker, save slots and debrief all use it.
import * as THREE from 'three';
import { BUILD, posed, type Person } from './actors';
import { withDetail } from './clay';
import { COMIC } from './comic';
import { B, BONES } from './people';
import type { PortraitModel } from '../portrait3d';

/** Figure units to head units, full length and head-and-shoulders, and where the middle of the head sits in the second. */
const FULL = 0.36, HEAD = 0.5, HEAD_AT = -0.3, FACE = 24.3;
/** One line of hatching, in head units. */
const HATCH = 0.085;
export function buildBust(m: PortraitModel, dir: THREE.Vector3): { group: THREE.Group; dispose(): void } {
  const p: Person = { x: 0, y: 0, look: m.look, a: { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, seed: 0.3, o: { app: m.app, hood: m.hood, nemesis: m.nemesis } };
  const { kind, row, unit } = posed(p), k = withDetail(1.6, BUILD[kind]), n = k.bone.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), glow = new Float32Array(n * 3), gloss = new Float32Array(n * 2);
  // Measure the posed figure: hunters stand a head taller and lean in, and hats and antennas step back so they stay in the picture.
  let tall = 0; const up = (i: number) => { const o = k.bone[i] * 12 + 4; return row[o] * k.pos[i * 3] + row[o + 1] * k.pos[i * 3 + 1] + row[o + 2] * k.pos[i * 3 + 2] + row[o + 3]; };
  for (let i = 0; i < n; i++) if (k.bone[i] === B.head || k.bone[i] === B.hatA || k.bone[i] === B.hatB) tall = Math.max(tall, up(i));
  const h = B.head * 12 + 4, face = row[h + 1] * FACE + row[h + 3], crown = tall - face;
  const s = m.full ? Math.min(FULL / unit, 9.9 / tall) : Math.min(HEAD * FACE / face, 2.35 / crown), y0 = m.full ? 0 : HEAD_AT - face * s;
  for (let i = 0; i < n; i++) {
    const b = k.bone[i] * 12, j = i * 3, x = k.pos[j], y = k.pos[j + 1], z = k.pos[j + 2], nx = k.nor[j], ny = k.nor[j + 1], nz = k.nor[j + 2], sl = k.slot[i] > 0 ? (BONES * 3 + k.slot[i]) * 4 : -1;
    for (let r = 0; r < 3; r++) {
      const o = b + r * 4; pos[j + r] = (row[o] * x + row[o + 1] * y + row[o + 2] * z + row[o + 3]) * s + (r === 1 ? y0 : 0); nor[j + r] = (row[o] * nx + row[o + 1] * ny + row[o + 2] * nz) / unit;
      const t = sl < 0 ? 1 : row[sl + r]; col[j + r] = k.col[j + r] * t; glow[j + r] = k.glow[j + r] * t;
    }
    gloss[i * 2] = k.mat[i * 2]; gloss[i * 2 + 1] = k.mat[i * 2 + 1];
  }
  const g = new THREE.BufferGeometry(), set = (name: string, a: Float32Array, w: number) => g.setAttribute(name, new THREE.BufferAttribute(a, w));
  set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('aGlow', glow, 3); set('aGloss', gloss, 2); g.setIndex(k.idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uRim: { value: new THREE.Color(m.rim).multiplyScalar(m.rimGain) }, uE: { value: dir.clone() } }, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 color; attribute vec3 aGlow; attribute vec2 aGloss; uniform vec3 uE; varying vec3 vC; varying vec3 vG; varying vec3 vN; varying vec2 vS; varying float vH;
      void main() { vC = color; vG = aGlow; vN = normalize(normal); vS = aGloss; vec3 side = normalize(vec3(-uE.z, 0.0, uE.x)); vH = dot(position, side * 0.6 + vec3(0.0, 0.8, 0.0)) * ${(1 / HATCH).toFixed(2)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uRim; uniform vec3 uE; varying vec3 vC; varying vec3 vG; varying vec3 vN; varying vec2 vS; varying float vH;
      ${COMIC}
      void main() {
        vec3 n = normalize(vN), side = normalize(vec3(-uE.z, 0.0, uE.x)), key = normalize(uE * 0.55 + vec3(0.0, 0.62, 0.0) - side * 0.62); if (dot(n, uE) < 0.0) n = -n;
        float f = 1.0 - max(dot(n, uE), 0.0), across = dot(n, side), back = smoothstep(0.42, 0.5, f);
        vec3 amb = mix(vec3(0.34, 0.26, 0.42), vec3(0.6, 0.56, 0.68), n.y * 0.5 + 0.5), c = comic(vC, n, uE, key, amb, vec3(1.0, 0.92, 0.82), vS.y, vS.x, vH, 1.0);
        c += (vC * 0.7 + 0.12) * back * (vec3(1.0, 0.28, 0.75) * smoothstep(0.35, 0.6, -across) * 0.55 + (vec3(0.15, 0.75, 1.0) * 0.6 + uRim * 0.35) * smoothstep(0.35, 0.6, across)) * (1.0 - smoothstep(0.72, 0.84, f));
        c = c * (1.0 - 0.65 * clamp(max(vG.r, max(vG.g, vG.b)), 0.0, 1.0)) + vG * 0.9;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; const group = new THREE.Group(); group.add(mesh);
  return { group, dispose() { g.dispose(); mat.dispose(); } };
}
