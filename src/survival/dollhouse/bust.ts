// Portraits in the dollhouse look: the street model itself, posed by actors.ts and baked into plain vertices, under a studio light
// (warm key, violet fill, the look's own neon at the edges). Lineup, contacts, crew picker, save slots and debrief all use it.
import * as THREE from 'three';
import { BUILD, posed, type Person } from './actors';
import { withDetail } from './clay';
import { B, BONES } from './people';
import type { PortraitModel } from '../portrait3d';

/** Figure units to head units, full length and head-and-shoulders, and where the middle of the head sits in the second. */
const FULL = 0.36, HEAD = 0.35, HEAD_AT = -0.42;
export function buildBust(m: PortraitModel, dir: THREE.Vector3): { group: THREE.Group; dispose(): void } {
  const p: Person = { x: 0, y: 0, look: m.look, a: { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, seed: 0.3, o: { app: m.app, hood: m.hood, nemesis: m.nemesis } };
  const { kind, row, unit } = posed(p), k = withDetail(1.6, BUILD[kind]), n = k.bone.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), glow = new Float32Array(n * 3), gloss = new Float32Array(n);
  // Measure the posed figure: hunters stand a head taller and lean in, and hats and antennas step back so they stay in the picture.
  let tall = 0; const up = (i: number) => { const o = k.bone[i] * 12 + 4; return row[o] * k.pos[i * 3] + row[o + 1] * k.pos[i * 3 + 1] + row[o + 2] * k.pos[i * 3 + 2] + row[o + 3]; };
  for (let i = 0; i < n; i++) if (k.bone[i] === B.head || k.bone[i] === B.hatA || k.bone[i] === B.hatB) tall = Math.max(tall, up(i));
  const h = B.head * 12 + 4, face = row[h + 1] * 21.7 + row[h + 3], crown = tall - face;
  const s = m.full ? Math.min(FULL / unit, 9.9 / tall) : Math.min(HEAD * 21.7 / face, 2.35 / crown), y0 = m.full ? 0 : HEAD_AT - face * s;
  for (let i = 0; i < n; i++) {
    const b = k.bone[i] * 12, j = i * 3, x = k.pos[j], y = k.pos[j + 1], z = k.pos[j + 2], nx = k.nor[j], ny = k.nor[j + 1], nz = k.nor[j + 2], sl = k.slot[i] > 0 ? (BONES * 3 + k.slot[i]) * 4 : -1;
    for (let r = 0; r < 3; r++) {
      const o = b + r * 4; pos[j + r] = (row[o] * x + row[o + 1] * y + row[o + 2] * z + row[o + 3]) * s + (r === 1 ? y0 : 0); nor[j + r] = (row[o] * nx + row[o + 1] * ny + row[o + 2] * nz) / unit;
      const t = sl < 0 ? 1 : row[sl + r]; col[j + r] = k.col[j + r] * t; glow[j + r] = k.glow[j + r] * t;
    }
    gloss[i] = k.mat[i * 2];
  }
  const g = new THREE.BufferGeometry(), set = (name: string, a: Float32Array, w: number) => g.setAttribute(name, new THREE.BufferAttribute(a, w));
  set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('aGlow', glow, 3); set('aGloss', gloss, 1); g.setIndex(k.idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uRim: { value: new THREE.Color(m.rim).multiplyScalar(m.rimGain) }, uE: { value: dir.clone() } }, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 color; attribute vec3 aGlow; attribute float aGloss; varying vec3 vC; varying vec3 vG; varying vec3 vN; varying float vS; void main() { vC = color; vG = aGlow; vN = normalize(normal); vS = aGloss; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uRim; uniform vec3 uE; varying vec3 vC; varying vec3 vG; varying vec3 vN; varying float vS;
      void main() {
        vec3 n = normalize(vN), key = normalize(vec3(0.75, 0.8, -0.35)); if (dot(n, uE) < 0.0) n = -n;
        float d = smoothstep(-0.55, 0.95, dot(n, key)), f = 1.0 - max(dot(n, uE), 0.0), side = smoothstep(-0.1, 0.8, dot(n, normalize(vec3(-0.5, 0.35, 0.8))));
        float edge = smoothstep(0.45, 0.95, f), spec = pow(max(dot(reflect(-uE, n), key), 0.0), 14.0) * (0.12 + vS);
        vec3 c = vC * (1.0 - 0.65 * clamp(max(vG.r, max(vG.g, vG.b)), 0.0, 1.0)) * (mix(vec3(0.3, 0.25, 0.42), vec3(0.62, 0.6, 0.72), n.y * 0.5 + 0.5) + vec3(1.05, 0.94, 0.8) * d) + uRim * edge * (0.25 + 0.75 * side) * 0.8 + vec3(1.0, 0.93, 0.82) * spec + vG * 0.85; c *= 1.0 / (1.0 + 0.35 * dot(vG, vec3(0.333)));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; const group = new THREE.Group(); group.add(mesh);
  return { group, dispose() { g.dispose(); mat.dispose(); } };
}
