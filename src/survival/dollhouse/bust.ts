// Portraits in the dollhouse look: the street model itself, posed by actors.ts and baked into plain vertices, under a studio light
// (warm key, violet fill, pink and cyan from behind, the comic finish of comic.ts). Lineup, contacts, crew picker, save slots and debrief all use it.
import * as THREE from 'three';
import { modelOf, posed, type Person } from './actors';
import { COMIC } from './comic';
import { DYE_FRAG, DYE_VERT, dyeUniforms } from './folk';
import { B, BONES, SLOT, SLOTS } from './people';
import type { PortraitModel } from '../portrait3d';

/** Figure units to head units, full length and head-and-shoulders, and where the middle of the head sits in the second. */
const FULL = 0.36, HEAD = 0.5, HEAD_AT = -0.3, FACE = 24.3;
/** One line of hatching, in head units. */
const HATCH = 0.085;
export function buildBust(m: PortraitModel, dir: THREE.Vector3): { group: THREE.Group; dispose(): void } {
  const p: Person = { x: 0, y: 0, look: m.look, a: { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, seed: 0.3, o: { app: m.app, hood: m.hood, nemesis: m.nemesis } };
  const { kind, row, unit } = posed(p), made = modelOf(kind, 1.6); if (!made) throw new Error('still on their way');
  const { who, all: { a: k, index, n } } = made, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), glow = new Float32Array(n * 3), plain = new Float32Array(n);
  // Where a vertex or a normal (`w` 0) ends up, following the two bones it hangs on.
  const T = [0, 0, 0], move = (i: number, v: Float32Array, w: number) => { const b = k.aBone[i] * 12, d = k.aAlso[i * 2] * 12, q = k.aAlso[i * 2 + 1], x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2]; for (let r = 0; r < 3; r++) { const g = (o: number) => row[o] * x + row[o + 1] * y + row[o + 2] * z + row[o + 3] * w; T[r] = g(b + r * 4) * (1 - q) + (q ? g(d + r * 4) * q : 0); } return T; };
  // Measure the posed figure: hunters stand a head taller and lean in, and hats and antennas step back so they stay in the picture.
  let tall = 0; for (let i = 0; i < n; i++) { const b = k.aBone[i]; if (b === B.head || b === B.hatA || b === B.hatB) tall = Math.max(tall, move(i, k.position, 1)[1]); }
  const h = B.head * 12 + 4, face = row[h + 1] * FACE + row[h + 3], crown = tall - face;
  const s = m.full ? Math.min(FULL / unit, 9.9 / tall) : Math.min(HEAD * FACE / face, 2.35 / crown), y0 = m.full ? 0 : HEAD_AT - face * s;
  for (let i = 0; i < n; i++) {
    const j = i * 3, sl = k.aSlot[i] > 0 ? (BONES * 3 + k.aSlot[i]) * 4 : -1;
    move(i, k.position, 1); for (let r = 0; r < 3; r++) pos[j + r] = T[r] * s + (r === 1 ? y0 : 0);
    move(i, k.normal, 0); for (let r = 0; r < 3; r++) { nor[j + r] = T[r] / unit; const t = sl < 0 ? 1 : row[sl + r]; col[j + r] = k.color[j + r] * t; glow[j + r] = k.aGlow[j + r] * t; }
    plain[i] = k.aSlot[i];
  }
  const slot = (i: number) => { const o = (BONES * 3 + i) * 4; return new THREE.Vector4(row[o], row[o + 1], row[o + 2], row[o + 3]); };
  const g = new THREE.BufferGeometry(), set = (name: string, a: Float32Array, w: number) => g.setAttribute(name, new THREE.BufferAttribute(a, w));
  set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('aGlow', glow, 3); set('aGloss', k.aMat, 2); set('aUv', k.aUv, 3); set('aSlot', plain, 1); g.setIndex(new THREE.BufferAttribute(index, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uRim: { value: new THREE.Color(m.rim).multiplyScalar(m.rimGain) }, uE: { value: dir.clone() }, uRow: { value: Array.from({ length: SLOTS }, (_, i) => slot(i)) }, ...dyeUniforms(who) }, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 color; attribute vec3 aGlow; attribute vec2 aGloss; attribute float aSlot; uniform vec4 uRow[${SLOTS}]; uniform vec3 uE; varying vec3 vC; varying vec3 vG; varying vec3 vN; varying vec2 vS; varying float vH; ${DYE_VERT}
      void main() { vC = color; vG = aGlow; vN = normalize(normal); vS = aGloss; dyes(uRow[${SLOT.skin}], uRow[${SLOT.hair}], uRow[int(aSlot + 0.5)], aSlot); vec3 side = normalize(vec3(-uE.z, 0.0, uE.x)); vH = dot(position, side * 0.6 + vec3(0.0, 0.8, 0.0)) * ${(1 / HATCH).toFixed(2)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uRim; uniform vec3 uE; varying vec3 vC; varying vec3 vG; varying vec3 vN; varying vec2 vS; varying float vH;
      ${COMIC}
      ${DYE_FRAG}
      void main() {
        vec3 n = normalize(vN), side = normalize(vec3(-uE.z, 0.0, uE.x)), key = normalize(uE * 0.55 + vec3(0.0, 0.62, 0.0) - side * 0.62); if (dot(n, uE) < 0.0) n = -n;
        float mark = vS.y; vec3 own = worn(vC, mark);
        float f = 1.0 - max(dot(n, uE), 0.0), across = dot(n, side), back = smoothstep(0.42, 0.5, f);
        vec3 amb = mix(vec3(0.34, 0.26, 0.42), vec3(0.6, 0.56, 0.68), n.y * 0.5 + 0.5), c = comic(own, n, uE, key, amb, vec3(1.0, 0.92, 0.82), mark, vS.x, vH, 1.0);
        c += (own * 0.7 + 0.12) * back * (vec3(1.0, 0.28, 0.75) * smoothstep(0.35, 0.6, -across) * 0.55 + (vec3(0.15, 0.75, 1.0) * 0.6 + uRim * 0.35) * smoothstep(0.35, 0.6, across)) * (1.0 - smoothstep(0.72, 0.84, f));
        c = c * (1.0 - 0.65 * clamp(max(vG.r, max(vG.g, vG.b)), 0.0, 1.0)) + vG * 0.9;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; const group = new THREE.Group(); group.add(mesh);
  return { group, dispose() { g.dispose(); mat.dispose(); } };
}
