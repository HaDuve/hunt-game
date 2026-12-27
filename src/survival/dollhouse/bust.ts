// Portraits in the dollhouse look: the street model itself, posed by actors.ts and baked into plain vertices, under a studio light
// (warm key, violet fill, neon or lamplight from behind, the comic finish of comic.ts). Lineup, contacts, crew picker, save slots and debrief all use it.
import * as THREE from 'three';
import type { Appearance } from '../meta';
import { modelOf, posed, type Person } from './actors';
import { CAST, cut, faceOf, unmasked } from './casting';
import { withDetail } from './clay';
import { COMIC } from './comic';
import { DYE_FRAG, DYE_VERT, dressed, dyeUniforms, scan, type Scan } from './folk';
import { B, BONES, SLOT, SLOTS } from './people';
import type { PortraitModel } from '../portrait3d';

/** Figure units to head units, full length and head-and-shoulders, and where the middle of the head sits in the second. */
const FULL = 0.36, HEAD = 0.5, HEAD_AT = -0.3, FACE = 24.3;
/** One line of hatching, in head units. */
const HATCH = 0.085;
export function buildBust(m: PortraitModel, dir: THREE.Vector3): { group: THREE.Group; dispose(): void } {
  const p: Person = { x: 0, y: 0, look: m.look, a: { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, seed: 0.3, o: { app: m.app, hood: m.hood, nemesis: m.nemesis } };
  const { kind, row, unit, own } = posed(p), face = m.unmasked && m.app ? faceOf(m.app) : null, made = face ? null : modelOf(kind, 1.6), body = face ? scan(CAST[kind].who) : null, head = face ? scan(face) : null, mine = own && modelOf(own.kind, 1.6);
  if ((!made && !(body && head)) || (own && !mine)) throw new Error('still on their way');
  // One model; you in an outfit, with your own head on it; or an officer with the helmet off: their body, and their own head on it in the colours of their skin and hair.
  const half = (m: NonNullable<typeof made>, part: 'head' | 'body') => ({ who: m.who, all: { ...m.all, index: cut(m.all, part) } });
  const parts: Part[] = made && own && mine ? [{ ...half(made, 'body'), row }, { ...half(mine, 'head'), row: own.row }] : made ? [{ ...made, row }] : withDetail(1.6, () => { const u = unmasked(body!, head!); return [{ who: body, all: u.body, row }, { who: head, all: u.head, row: ownColours(row, m.app!) }]; });
  // Measure the posed figure: hunters stand a head taller and lean in, and hats and antennas step back so they stay in the picture.
  let tall = 0; { const { all: { a: k, n }, row } = parts[parts.length - 1], move = mover(k, row); for (let i = 0; i < n; i++) { const b = k.aBone[i]; if (b === B.head || b === B.hatA || b === B.hatB) tall = Math.max(tall, move(i, k.position, 1)[1]); } }
  const h = B.head * 12 + 4, eyes = row[h + 1] * FACE + row[h + 3], crown = tall - eyes;
  const s = m.full ? Math.min(FULL / unit, 9.9 / tall) : Math.min(HEAD * FACE / eyes, 2.35 / crown), y0 = m.full ? 0 : HEAD_AT - eyes * s;
  const group = new THREE.Group(), done: (() => void)[] = [];
  for (const part of parts) { const mesh = layer(part, m, dir, unit, s, y0); mesh.frustumCulled = false; group.add(mesh); done.push(() => { mesh.geometry.dispose(); mesh.material.dispose(); }); }
  return { group, dispose() { for (const f of done) f(); } };
}
/** The light from behind. Hunters stand in the city's neon, pink and cyan; everyone else in a room, between a lamp and the violet evening. */
const NIGHT = () => ({ uLeft: { value: new THREE.Vector3(1, 0.28, 0.75) }, uRight: { value: new THREE.Vector3(0.09, 0.45, 0.6) } });
const LAMPS = () => ({ uLeft: { value: new THREE.Vector3(0.62, 0.45, 0.9) }, uRight: { value: new THREE.Vector3(0.6, 0.36, 0.14) } });
type Part = { who: Scan | null; all: ReturnType<typeof dressed>; row: Float32Array };
/** The same pose with the skin and the hair a civilian of this look would have. */
function ownColours(row: Float32Array, app: Appearance): Float32Array {
  const out = row.slice(), own = posed({ x: 0, y: 0, look: 'local', a: { x: 0, y: 0, phase: 0, face: 1, moving: 0 }, seed: 0.3, o: { app } }).row;
  for (const i of [SLOT.skin, SLOT.hair]) { const o = (BONES * 3 + i) * 4; out.set(own.subarray(o, o + 4), o); }
  return out;
}
/** Where a vertex or a normal (`w` 0) of a model ends up, following the two bones it hangs on. */
function mover(k: Part['all']['a'], row: Float32Array) {
  const T = [0, 0, 0], move = (i: number, v: Float32Array, w: number) => { const b = k.aBone[i] * 12, d = k.aAlso[i * 2] * 12, q = k.aAlso[i * 2 + 1], x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2]; for (let r = 0; r < 3; r++) { const g = (o: number) => row[o] * x + row[o + 1] * y + row[o + 2] * z + row[o + 3] * w; T[r] = g(b + r * 4) * (1 - q) + (q ? g(d + r * 4) * q : 0); } return T; };
  return move;
}
/** One model posed and baked into plain vertices, under the studio light. */
function layer({ who, all: { a: k, index, n }, row }: Part, m: PortraitModel, dir: THREE.Vector3, unit: number, s: number, y0: number) {
  const move = mover(k, row), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), glow = new Float32Array(n * 3), plain = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const j = i * 3, sl = k.aSlot[i] > 0 ? (BONES * 3 + k.aSlot[i]) * 4 : -1;
    let T = move(i, k.position, 1); for (let r = 0; r < 3; r++) pos[j + r] = T[r] * s + (r === 1 ? y0 : 0);
    T = move(i, k.normal, 0); for (let r = 0; r < 3; r++) { nor[j + r] = T[r] / unit; const t = sl < 0 ? 1 : row[sl + r]; col[j + r] = k.color[j + r] * t; glow[j + r] = k.aGlow[j + r] * t; }
    plain[i] = k.aSlot[i];
    // Head and shoulders: the lit seams on a hunter's chest would be cut in half by the frame, so they fold away.
    if (!m.full && m.look === 'hunter' && k.aBone[i] === B.chest && k.aSlot[i] === SLOT.glow) pos.set([0, -99, 0], j);
  }
  const slot = (i: number) => { const o = (BONES * 3 + i) * 4; return new THREE.Vector4(row[o], row[o + 1], row[o + 2], row[o + 3]); };
  const g = new THREE.BufferGeometry(), set = (name: string, a: Float32Array, w: number) => g.setAttribute(name, new THREE.BufferAttribute(a, w));
  set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('aGlow', glow, 3); set('aGloss', k.aMat, 2); set('aUv', k.aUv, 3); set('aSlot', plain, 1); g.setIndex(new THREE.BufferAttribute(index, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...(m.look === 'hunter' ? NIGHT : LAMPS)(), uRim: { value: new THREE.Color(m.rim).multiplyScalar(m.rimGain) }, uE: { value: dir.clone() }, uRow: { value: Array.from({ length: SLOTS }, (_, i) => slot(i)) }, ...dyeUniforms(who) }, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 color; attribute vec3 aGlow; attribute vec2 aGloss; attribute float aSlot; uniform vec4 uRow[${SLOTS}]; uniform vec3 uE; varying vec3 vC; varying vec3 vG; varying vec3 vN; varying vec2 vS; varying float vH; ${DYE_VERT}
      void main() { vC = color; vG = aGlow; vN = normalize(normal); vS = aGloss; dyes(uRow[${SLOT.skin}], uRow[${SLOT.hair}], uRow[int(aSlot + 0.5)], aSlot); vec3 side = normalize(vec3(-uE.z, 0.0, uE.x)); vH = dot(position, side * 0.6 + vec3(0.0, 0.8, 0.0)) * ${(1 / HATCH).toFixed(2)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uRim; uniform vec3 uLeft; uniform vec3 uRight; uniform vec3 uE; varying vec3 vC; varying vec3 vG; varying vec3 vN; varying vec2 vS; varying float vH;
      ${COMIC}
      ${DYE_FRAG}
      void main() {
        vec3 n = normalize(vN), side = normalize(vec3(-uE.z, 0.0, uE.x)), key = normalize(uE * 0.55 + vec3(0.0, 0.62, 0.0) - side * 0.62); if (dot(n, uE) < 0.0) n = -n;
        float mark = vS.y; vec3 own = worn(vC, mark);
        float f = 1.0 - max(dot(n, uE), 0.0), across = dot(n, side), back = smoothstep(0.42, 0.5, f);
        vec3 amb = mix(vec3(0.34, 0.26, 0.42), vec3(0.6, 0.56, 0.68), n.y * 0.5 + 0.5), c = comic(own, n, uE, key, amb, vec3(1.0, 0.92, 0.82), mark, vS.x, vH, 1.0);
        c += (own * 0.7 + 0.12) * back * (uLeft * smoothstep(0.35, 0.6, -across) * 0.55 + (uRight + uRim * 0.35) * smoothstep(0.35, 0.6, across)) * (1.0 - smoothstep(0.72, 0.84, f));
        c = c * (1.0 - 0.65 * clamp(max(vG.r, max(vG.g, vG.b)), 0.0, 1.0)) + vG * 0.9;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(g, mat);
}
