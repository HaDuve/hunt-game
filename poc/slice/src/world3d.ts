// A district of the rules (core/src/city.ts) built as a neon noir street scene, in the `Block` shape that thread 4's
// NeonRenderer draws (poc/render/src/scene.ts). Everything of one material is merged into one mesh, so a whole
// district is 4 draw calls (ground, buildings, props, neon) however many cells it has.
//
// Mapping: 1 fine tile of the rules = 0.5 m, so a cell (8 tiles) is 4 m, a 3x3 block 12 m, a district 92 x 124 m.
// Tile (x, y) -> world (x * T, 0, y * T): north is -z, east is +x. The camera looks from the south-east, so south and
// east walls face it, which is where decision 137 puts every door.
//
// Heights are placed so the SSR pass of the pipeline (which treats y 0 and y 0.15 as flat wet ground) sees roads and
// paving and skips grass (0.12) and indoor floors (0.18).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE, WET } from '../../render/src/glsl';
import type { Block } from '../../render/src/scene';
import { LOOKS, type District } from '../../../core/src/city';
import { cellFootprint, fenceLinks, FENCE_HALF, hash, isHedge, lampAt, parkClutter, treesAt } from '../../../core/src/props';
import { INDOOR, SCALE, openSides, roomAt, type Cell } from '../../../core/src/world';
import type { DeepReadonly } from '../../../core/src/api';

/** Metres per fine tile. */
export const T = 0.5;
/** Metres per cell. */
export const C = SCALE * T;
export const toWorld = (x: number, y: number, out = new THREE.Vector3()) => out.set(x * T, 0, y * T);

export const NEON = {
  magenta: new THREE.Color(1.0, 0.08, 0.55),
  cyan: new THREE.Color(0.05, 0.85, 1.0),
  amber: new THREE.Color(1.0, 0.55, 0.08),
  violet: new THREE.Color(0.55, 0.15, 1.0),
  red: new THREE.Color(1.0, 0.06, 0.08),
  white: new THREE.Color(0.85, 0.9, 1.0),
  green: new THREE.Color(0.1, 1.0, 0.45),
};
const PALETTE = [NEON.magenta, NEON.cyan, NEON.cyan, NEON.magenta, NEON.violet, NEON.amber, NEON.red, NEON.green];
/** Neon colour per indoor room kind: corner shop, café, laundromat, library, night shelter. */
const ROOM_NEON: Record<string, THREE.Color> = { i: NEON.magenta, c: NEON.amber, l: NEON.violet, y: NEON.cyan, z: NEON.red };

/** Storeys by district kind (the city reads tall downtown, low at the harbour). */
const STOREYS: Record<string, [number, number]> = {
  downtown: [5, 11], station: [3, 7], campus: [3, 6], market: [2, 5], oldtown: [2, 4], harbor: [1, 3], riverside: [2, 4],
};

// ---------- geometry helpers: every part carries a colour and a scalar (window seed / emissive strength).
function tag(g: THREE.BufferGeometry, color: THREE.Color, k: number) {
  const n = g.attributes.position.count, col = new Float32Array(n * 3), kk = new Float32Array(n).fill(k);
  for (let i = 0; i < n; i++) { col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aK', new THREE.BufferAttribute(kk, 1));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
/** An axis-aligned box from (x0, y0, z0) to (x1, y1, z1), metres. */
export function aabb(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: THREE.Color, k = 1) {
  const g = new THREE.BoxGeometry(Math.max(1e-3, x1 - x0), Math.max(1e-3, y1 - y0), Math.max(1e-3, z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return tag(g, color, k);
}
function cyl(r: number, h: number, x: number, y: number, z: number, color: THREE.Color, seg = 6, k = 1) {
  const g = new THREE.CylinderGeometry(r, r, h, seg); g.deleteAttribute('uv'); g.translate(x, y + h / 2, z); return tag(g, color, k);
}
function ball(r: number, x: number, y: number, z: number, color: THREE.Color, sy = 1) {
  const g = new THREE.IcosahedronGeometry(r, 1); g.scale(1, sy, 1); g.translate(x, y, z); g.deleteAttribute('uv'); return tag(g, color, 1);
}
function merge(gs: THREE.BufferGeometry[]) {
  const g = mergeGeometries(gs.map((x) => (x.index ? x.toNonIndexed() : x)), false)!;
  gs.forEach((x) => x.dispose());
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

/** Shared uniforms, plus the cut-away: buildings between the camera and the runner dissolve so you always see yourself. */
export type WorldUniforms = Block['U'] & { uFocus: THREE.IUniform<THREE.Vector3>; uCam: THREE.IUniform<THREE.Vector3>; uCut: THREE.IUniform<number>; uDay: THREE.IUniform<number> };

const CUT = /* glsl */ `
uniform vec3 uFocus, uCam; uniform float uCut;
// Cut-away: fragments nearer the camera than the runner and close to the camera-runner line are discarded with a
// clean edge, and a thin cyan scan line marks the cut (no blending, no sorting, no extra pass). Returns the rim
// strength (0..1) for the caller to add as emissive. A screen-door dither here read as cheap stippling from above.
float cutAway(vec3 p) {
  if (uCut < 0.5) return 0.0;
  vec3 a = uCam, b = uFocus + vec3(0.0, 1.0, 0.0), ab = b - a;
  float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
  if (t > 0.94 || p.y < 0.6) return 0.0;
  float d = length(p - (a + ab * t));
  float r = 5.5 + 3.0 * t;
  if (d < r) discard;
  return 1.0 - smoothstep(0.0, 0.06, d - r);
}`;

/** Build one district. `seed` only varies signs and window lights (looks), never anything the rules read. */
export function buildDistrict(d: DeepReadonly<District>, seed = 7): Block & {
  U: WorldUniforms; size: THREE.Vector3; lightSpots: { x: number; y: number; z: number; c: THREE.Color; i: number }[];
  counts: { buildings: number; rooms: number; props: number; neon: number; lamps: number };
} {
  const rows = d.grid.rows as string[], CW = d.grid.CW, CH = d.grid.CH;
  const at = (x: number, y: number) => (rows[y]?.[x] ?? '#') as Cell;
  const W = CW * C, H = CH * C;
  const root = new THREE.Group(); root.name = `district:${d.key}`;
  const noProbe: THREE.Object3D[] = [];
  const U: WorldUniforms = {
    uTime: { value: 0 }, uWet: { value: 1 }, uRain: { value: 1 }, uSSR: { value: 0 },
    uFocus: { value: new THREE.Vector3(W / 2, 0, H / 2) }, uCam: { value: new THREE.Vector3(W / 2 + 20, 30, H / 2 + 20) }, uCut: { value: 1 }, uDay: { value: 0 },
  };
  const boxMin = new THREE.Vector3(-2, -0.5, -2), boxMax = new THREE.Vector3(W + 2, 36, H + 2), probePos = new THREE.Vector3(W / 2, 1.6, H / 2);
  const counts = { buildings: 0, rooms: 0, props: 0, neon: 0, lamps: 0 };
  const [sMin, sMax] = STOREYS[d.key] ?? [2, 5];
  const street = (c: Cell) => c !== '#';

  // ---------- Ground: one quad (or slab) per cell, carrying its surface kind and street direction.
  const gparts: THREE.BufferGeometry[] = [];
  for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) {
    const c = at(cx, cy);
    if (c === '#') continue;
    const indoor = INDOOR.has(c) || roomAt(rows, cx, cy) !== '' && c === 'd';
    const surf = c === '.' || c === 'G' ? 0 : c === 'P' || c === 'F' || c === 'B' || c === 'f' || c === 'd' && !indoor ? 2 : indoor ? 3 : 1;
    const y = [0, 0.15, 0.12, 0.18][surf];
    // Street direction for the lane markings: 1 runs east-west, 2 north-south, 3 a crossing.
    let dir = 0;
    if (surf === 0) {
      // The street grid runs every 4th row and column (city.ts); plazas and alleys get no paint.
      const row = (cy - 1) % 4 === 0, col = (cx - 1) % 4 === 0;
      const ew = row && street(at(cx - 1, cy)) && street(at(cx + 1, cy)), ns = col && street(at(cx, cy - 1)) && street(at(cx, cy + 1));
      dir = row && col ? 3 : ew ? 1 : ns ? 2 : 0;
    }
    const g = y === 0 ? new THREE.PlaneGeometry(C, C).rotateX(-Math.PI / 2) : new THREE.BoxGeometry(C, y, C).translate(0, -y / 2, 0);
    g.translate(cx * C + C / 2, y, cy * C + C / 2);
    const n = g.attributes.position.count;
    g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(n).fill(surf + dir * 4), 1));
    gparts.push(g);
  }
  // Under everything, a dark base so the gaps under buildings never show sky.
  gparts.push(new THREE.PlaneGeometry(W + 40, H + 40).rotateX(-Math.PI / 2).translate(W / 2, -0.02, H / 2));
  gparts[gparts.length - 1].setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(4).fill(1), 1));
  const groundGeo = mergeGeometries(gparts.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  gparts.forEach((g) => g.dispose());
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.9, metalness: 0 });
  const gU = { ...U, uBoxMin: { value: boxMin }, uBoxMax: { value: boxMax }, uProbePos: { value: probePos } };
  groundMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, gU);
    sh.defines = { ...sh.defines, BOX_PROJECT: 1 };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSurf; varying vec3 vWPos; varying float vSurf;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vSurf = aSurf;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos; varying float vSurf; uniform float uTime, uWet, uRain, uSSR, uDay; uniform vec3 uBoxMin, uBoxMax, uProbePos;
        ${NOISE}
        ${WET}
        float gPud; float gWetK;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 p = vWPos.xz; float s = mod(vSurf + 0.5, 4.0) - 0.5, dir = floor((vSurf + 0.5) / 4.0);
          vec2 cl = fract(p / ${C.toFixed(1)}); // position inside the cell, 0..1
          float agg = 0.75 + 0.5 * fbm3(p * 3.0) + 0.25 * (h12(floor(p * 40.0)) - 0.5);
          vec3 asphalt = vec3(0.045, 0.047, 0.052) * agg;
          float mark = 0.0;
          if (dir == 1.0 && abs(cl.y - 0.5) < 0.02) mark = step(0.5, fract(p.x / 3.0));
          if (dir == 2.0 && abs(cl.x - 0.5) < 0.02) mark = step(0.5, fract(p.y / 3.0));
          if (dir == 3.0) { // zebra crossings on the four sides of a junction: stripes run across the way you walk
            float ez = min(cl.y, 1.0 - cl.y), ex = min(cl.x, 1.0 - cl.x);
            if (ez < 0.14 && ez > 0.03 && ex > 0.12) mark = step(0.5, fract(p.x / 0.7));
            if (ex < 0.14 && ex > 0.03 && ez > 0.12) mark = step(0.5, fract(p.y / 0.7)); }
          mark *= 0.75 + 0.25 * vnoise(p * 6.0);
          vec2 tile = fract(p / 0.6); float joint = step(0.04, tile.x) * step(0.04, tile.y);
          vec3 slab = vec3(0.09, 0.09, 0.1) * (0.8 + 0.4 * h12(floor(p / 0.6))) * mix(0.45, 1.0, joint);
          vec3 grass = vec3(0.025, 0.05, 0.03) * (0.7 + 0.6 * fbm3(p * 2.0));
          vec2 ft = fract(p / 1.0); vec3 floorT = mix(vec3(0.05, 0.05, 0.06), vec3(0.11, 0.1, 0.1), step(0.5, mod(floor(p.x) + floor(p.y), 2.0))) * mix(0.6, 1.0, step(0.03, ft.x) * step(0.03, ft.y));
          vec3 col = s < 0.5 ? mix(asphalt, vec3(0.3, 0.3, 0.28), mark) : s < 1.5 ? slab : s < 2.5 ? grass : floorT;
          float porous = s < 2.5 ? 1.0 : 0.0;
          diffuseColor.rgb = col * (1.0 + uDay * 1.6);
          gPud = s < 0.5 ? puddle(p, uWet) : s < 1.5 ? puddle(p + 13.0, uWet) * 0.4 : 0.0;
          gWetK = uWet * (0.35 + 0.65 * gPud) * porous * (s > 1.5 ? 0.3 : 1.0);
          diffuseColor.rgb *= 1.0 - 0.45 * gWetK;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.85, mix(0.35, 0.04, gPud), min(1.0, gWetK * 1.4));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 t = ripples(vWPos.xz, uTime, uRain) * gPud + (vec2(vnoise(vWPos.xz * 9.0), vnoise(vWPos.xz * 9.0 + 5.0)) - 0.5) * (1.0 - gPud) * 0.12;
          vec3 wn = normalize(vec3(t.x, 1.0, t.y));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`)
      .replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
        #ifdef BOX_PROJECT
        { vec3 rmax = (uBoxMax - vWPos) / reflectVec, rmin = (uBoxMin - vWPos) / reflectVec, rb = max(rmax, rmin);
          float fa = min(min(rb.x, rb.y), rb.z); reflectVec = normalize(vWPos + reflectVec * fa - uProbePos); }
        #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectSpecular *= mix(1.0, 0.55, uSSR) * (0.4 + 1.2 * gWetK);`);
  };
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true; ground.name = 'ground';
  root.add(ground); noProbe.push(ground);

  // ---------- Buildings ('#' cells) and room walls. Heights per city block, a little variation per cell.
  const bparts: THREE.BufferGeometry[] = [];
  const neon: THREE.BufferGeometry[] = [];
  const props: THREE.BufferGeometry[] = [];
  const cones: Block['cones'] = [];
  const lightSpots: { x: number; y: number; z: number; c: THREE.Color; i: number }[] = [];
  const concrete = new THREE.Color(0.11, 0.11, 0.12);
  const lookAt = (cx: number, cy: number) => LOOKS[d.looks[cy * CW + cx] ?? 0] ?? '';
  for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) {
    if (at(cx, cy) !== '#') continue;
    counts.buildings++;
    const look = lookAt(cx, cy);
    const bx = Math.floor((cx - 1) / 4), by = Math.floor((cy - 1) / 4);
    const edgeRing = cx === 0 || cy === 0 || cx === CW - 1 || cy === CH - 1;
    let storeys = sMin + Math.floor(hash(bx, by, seed) * (sMax - sMin + 1)) + (hash(cx, cy, seed + 1) < 0.25 ? 1 : 0);
    if (look === 'tower') storeys += 4;
    if (look === 'shed' || look === 'container' || look === 'timber') storeys = Math.min(storeys, 2);
    if (look === 'tent') storeys = 0;
    if (edgeRing) storeys += 2; // the ring reads as a wall of towers around the playable streets
    const x0 = cx * C, z0 = cy * C, x1 = x0 + C, z1 = z0 + C;
    const tone = concrete.clone().multiplyScalar(0.7 + 0.6 * hash(cx, cy, 3));
    if (look === 'tent') {
      props.push(aabb(x0 + 0.4, 0, z0 + 0.4, x1 - 0.4, 1.6, z1 - 0.4, new THREE.Color(0.08, 0.1, 0.07)));
      continue;
    }
    if (look === 'pillar') {
      for (const [u, v] of [[0.25, 0.25], [0.75, 0.75]]) props.push(cyl(0.45, 7, x0 + u * C, 0, z0 + v * C, tone, 10));
      bparts.push(aabb(x0 - 0.01, 7, z0 - 0.01, x1 + 0.01, 8.2, z1 + 0.01, tone, hash(cx, cy, 5)));
      continue;
    }
    const h = Math.max(3.4, storeys * 3.2 + 1.2);
    if (look === 'container') {
      const cc = PALETTE[Math.floor(hash(cx, cy, 9) * PALETTE.length)].clone().multiplyScalar(0.18);
      for (let i = 0; i < 2; i++) props.push(aabb(x0 + 0.2, i * 2.6, z0 + 0.3, x1 - 0.2, i * 2.6 + 2.5, z1 - 0.3, cc.clone().multiplyScalar(0.7 + i * 0.4)));
      continue;
    }
    bparts.push(aabb(x0, 0, z0, x1, h, z1, tone, hash(cx, cy, 7)));
    // Roof clutter.
    if (hash(cx, cy, 11) < 0.35) props.push(aabb(x0 + 1, h, z0 + 1, x0 + 2.4, h + 0.9, z0 + 2.2, new THREE.Color(0.07, 0.07, 0.08)));
    // Signs on faces that front a street: shop strip at street level and, now and then, a blade sign.
    const faces: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    for (const [fx, fz] of faces) {
      const n = at(cx + fx, cy + fz);
      if (n === '#' || n === undefined || cx + fx < 0 || cy + fz < 0 || cx + fx >= CW || cy + fz >= CH) continue;
      const r = hash(cx * 7 + fx, cy * 7 + fz, seed + 21);
      const neonish = look === 'neon' ? 0.85 : d.key === 'downtown' || d.key === 'market' || d.key === 'station' ? 0.5 : 0.35;
      if (r > neonish) continue;
      const c = PALETTE[Math.floor(hash(cx, cy, seed + fx * 3 + fz) * PALETTE.length)];
      const along = fz !== 0; // the face runs along x
      const fxw = fx > 0 ? x1 : fx < 0 ? x0 : (x0 + x1) / 2, fzw = fz > 0 ? z1 : fz < 0 ? z0 : (z0 + z1) / 2;
      const half = C * 0.38;
      const ox = fx * 0.06, oz = fz * 0.06;
      // Lit shop glass and its neon strip.
      if (along) {
        neon.push(aabb(fxw - half, 0.4, fzw + oz - 0.03, fxw + half, 2.4, fzw + oz + 0.03, c.clone().lerp(new THREE.Color(1, 0.8, 0.6), 0.4), 0.35 + r * 0.3));
        neon.push(aabb(fxw - half, 2.7, fzw + oz * 2 - 0.05, fxw + half, 2.8, fzw + oz * 2 + 0.05, c, 6 + r * 5));
        props.push(aabb(fxw - half - 0.2, 2.9, Math.min(fzw, fzw + fz * 1.2), fxw + half + 0.2, 3.0, Math.max(fzw, fzw + fz * 1.2), new THREE.Color(0.05, 0.05, 0.06)));
      } else {
        neon.push(aabb(fxw + ox - 0.03, 0.4, fzw - half, fxw + ox + 0.03, 2.4, fzw + half, c.clone().lerp(new THREE.Color(1, 0.8, 0.6), 0.4), 0.35 + r * 0.3));
        neon.push(aabb(fxw + ox * 2 - 0.05, 2.7, fzw - half, fxw + ox * 2 + 0.05, 2.8, fzw + half, c, 6 + r * 5));
        props.push(aabb(Math.min(fxw, fxw + fx * 1.2), 2.9, fzw - half - 0.2, Math.max(fxw, fxw + fx * 1.2), 3.0, fzw + half + 0.2, new THREE.Color(0.05, 0.05, 0.06)));
      }
      counts.neon++;
      lightSpots.push({ x: fxw + fx * 1.5, y: 2.4, z: fzw + fz * 1.5, c, i: 5 });
      // Blade sign: a dark box sticking out of the facade, outlined and lettered in neon.
      if (h > 7 && r < neonish * 0.45) {
        const bh = Math.min(h - 4.5, 3 + r * 10), by0 = 3.6, bc = PALETTE[Math.floor(hash(cx, cy, 77) * PALETTE.length)];
        const px = fxw + fx * 0.75, pz = fzw + fz * 0.75, tw = 0.16, len = 1.2;
        const [ax, az] = along ? [tw, len] : [len, tw];
        props.push(aabb(px - ax, by0, pz - az, px + ax, by0 + bh, pz + az, new THREE.Color(0.03, 0.03, 0.035)));
        const k = 9 + r * 8;
        for (const side of [-1, 1]) {
          const sx = along ? px + side * (tw + 0.02) : px, sz = along ? pz : pz + side * (tw + 0.02);
          const e = 0.04;
          const bar = (u0: number, v0: number, u1: number, v1: number, kk: number) => {
            if (along) neon.push(aabb(sx - e, by0 + v0, pz + u0, sx + e, by0 + v1, pz + u1, bc, kk));
            else neon.push(aabb(px + u0, by0 + v0, sz - e, px + u1, by0 + v1, sz + e, bc, kk));
          };
          bar(-len, 0.02, len, 0.08, k); bar(-len, bh - 0.08, len, bh - 0.02, k); bar(-len, 0, -len + 0.06, bh, k); bar(len - 0.06, 0, len, bh, k);
          for (let gI = 0; gI < Math.floor(bh / 1.0); gI++) {
            const gy = 0.5 + gI * 0.95;
            for (let s2 = 0; s2 < 3; s2++) { const u = (hash(gI, s2, cx * 31 + cy) - 0.5) * 1.4, w = 0.15 + hash(s2, gI, cy * 17 + cx) * 0.5; bar(u - w / 2, gy, u + w / 2, gy + 0.07, k * 0.8); }
          }
        }
        lightSpots.push({ x: px + fx * 1.5, y: by0 + bh / 2, z: pz + fz * 1.5, c: bc, i: 9 });
        cones.push({ x: px + fx * 0.4, y: by0 + 0.1, z: pz + fz * 0.4, color: bc, len: by0 + 0.1, r: 1.3 });
      }
    }
    // Rooftop billboard on tall towers.
    if (h > 22 && hash(cx, cy, 99) < 0.3) {
      const bc = hash(cx, cy, 98) < 0.5 ? NEON.cyan : NEON.magenta;
      neon.push(aabb(x0 + 0.3, h + 0.6, z1 - 0.1, x1 - 0.3, h + 3.4, z1 - 0.02, bc.clone().lerp(NEON.white, 0.3), 2.2));
      props.push(aabb(x0 + 0.5, h, z1 - 0.3, x0 + 0.7, h + 0.6, z1 - 0.1, new THREE.Color(0.04, 0.04, 0.05)));
    }
  }
  // Rooms: a floor (in the ground) and walls on every closed side, 3 m high; a neon sign over the door.
  const wallC = new THREE.Color(0.13, 0.12, 0.13);
  for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) {
    const open = openSides(rows, cx, cy);
    if (open === 15) continue;
    const c = at(cx, cy);
    const x0 = cx * C, z0 = cy * C, x1 = x0 + C, z1 = z0 + C, t = T, h = 3.0;
    if (!(open & 1)) bparts.push(aabb(x0, 0, z0, x1, h, z0 + t, wallC, 0.0));
    if (!(open & 2)) bparts.push(aabb(x1 - t, 0, z0, x1, h, z1, wallC, 0.0));
    if (!(open & 4)) bparts.push(aabb(x0, 0, z1 - t, x1, h, z1, wallC, 0.0));
    if (!(open & 8)) bparts.push(aabb(x0, 0, z0, x0 + t, h, z1, wallC, 0.0));
    if (INDOOR.has(c)) counts.rooms++;
    if (c === 'd') {
      const room = roomAt(rows, cx, cy), col = ROOM_NEON[room] ?? NEON.cyan;
      // The door's outward face: the open side that is not the room.
      for (const [bit, fx, fz] of [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]] as const) {
        if (!(open & bit) || INDOOR.has(at(cx + fx, cy + fz))) continue;
        const ex = fx > 0 ? x1 : fx < 0 ? x0 : (x0 + x1) / 2, ez = fz > 0 ? z1 : fz < 0 ? z0 : (z0 + z1) / 2;
        if (fz !== 0) { neon.push(aabb(ex - 1.6, h + 0.1, ez - 0.06, ex + 1.6, h + 0.75, ez + 0.06, col, 4)); neon.push(aabb(ex - 1.2, 0.2, ez - 0.03, ex - 1.1, 2.6, ez + 0.03, col, 7)); neon.push(aabb(ex + 1.1, 0.2, ez - 0.03, ex + 1.2, 2.6, ez + 0.03, col, 7)); }
        else { neon.push(aabb(ex - 0.06, h + 0.1, ez - 1.6, ex + 0.06, h + 0.75, ez + 1.6, col, 4)); neon.push(aabb(ex - 0.03, 0.2, ez - 1.2, ex + 0.03, 2.6, ez - 1.1, col, 7)); neon.push(aabb(ex - 0.03, 0.2, ez + 1.1, ex + 0.03, 2.6, ez + 1.2, col, 7)); }
        lightSpots.push({ x: ex + fx * 1.4, y: 2.6, z: ez + fz * 1.4, c: col, i: 7 });
        counts.neon++;
      }
    }
  }

  // ---------- Props: the same footprints the rules stamp solid (core/src/props.ts), extruded to a height per kind.
  const dark = new THREE.Color(0.06, 0.065, 0.07), metal = new THREE.Color(0.05, 0.05, 0.055);
  const HEIGHT: Partial<Record<Cell, number>> = { B: 0.45, b: 1.3, F: 0.6, T: 2.3, N: 1.8, K: 1.6, C: 0.75, V: 2.3, S: 1.0, W: 1.0, H: 0.6, O: 0.6 };
  const COLOR: Partial<Record<Cell, THREE.Color>> = {
    B: new THREE.Color(0.09, 0.06, 0.04), b: new THREE.Color(0.04, 0.1, 0.07), F: new THREE.Color(0.14, 0.14, 0.15), T: dark, N: new THREE.Color(0.1, 0.08, 0.06),
    K: new THREE.Color(0.08, 0.1, 0.14), C: new THREE.Color(0.1, 0.1, 0.1), V: new THREE.Color(0.16, 0.16, 0.17), S: metal, W: new THREE.Color(0.12, 0.09, 0.06), H: new THREE.Color(0.05, 0.08, 0.05), O: new THREE.Color(0.05, 0.08, 0.05),
  };
  for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) {
    const c = at(cx, cy);
    if (c === '#') continue;
    const ox = cx * C, oz = cy * C, base = c === '.' || c === 'G' ? 0 : c === 'P' || c === 'f' || c === 'B' || c === 'F' ? 0.12 : 0.15;
    const put = (u0: number, v0: number, u1: number, v1: number, h: number, col: THREE.Color, k = 1) => { props.push(aabb(ox + u0 * C, base, oz + v0 * C, ox + u1 * C, base + h, oz + v1 * C, col, k)); counts.props++; };
    if (c === 'P') {
      for (const tr of treesAt(cx, cy)) {
        const x = ox + tr.u * C, z = oz + tr.w * C;
        props.push(cyl(0.12, 2.2, x, base, z, new THREE.Color(0.06, 0.04, 0.03)));
        props.push(ball(1.2 + hash(cx, cy, tr.seed) * 0.6, x, base + 3.0, z, new THREE.Color(0.02, 0.05 + 0.03 * hash(tr.seed, 1), 0.035), 0.85));
        counts.props++;
      }
      const k = parkClutter(cx, cy);
      if (k.rock) props.push(ball(k.rock.r * C, ox + k.rock.u * C, base, oz + k.rock.w * C, new THREE.Color(0.1, 0.1, 0.1), 0.5));
      if (k.bush) props.push(ball(k.bush.r * C, ox + k.bush.u * C, base + 0.2, oz + k.bush.w * C, new THREE.Color(0.02, 0.06, 0.03), 0.7));
    } else if (c === 'f') {
      const hedge = isHedge(rows, cx, cy), half = hedge ? FENCE_HALF.hedge : FENCE_HALF.picket;
      for (const [a, b, e, f] of fenceLinks(rows, cx, cy)) {
        const u0 = Math.min(a, e) - (a === e ? half : 0), v0 = Math.min(b, f) - (b === f ? half : 0), u1 = Math.max(a, e) + (a === e ? half : 0), v1 = Math.max(b, f) + (b === f ? half : 0);
        put(u0, v0, u1, v1, hedge ? 1.2 : 1.0, hedge ? new THREE.Color(0.02, 0.06, 0.03) : new THREE.Color(0.12, 0.12, 0.12));
      }
    } else if (c === '.' && lampAt(cx, cy, d.lamps ?? 1)) {
      // Street lamp: pole on the block corner, arm over the road, cold LED head with a light cone.
      const x = ox + 0.15 * C, z = oz + 0.15 * C;
      props.push(cyl(0.07, 6, x, 0, z, metal));
      props.push(aabb(x, 5.95, z - 0.05, x + 1.6, 6.05, z + 0.05, metal));
      neon.push(aabb(x + 1.0, 5.88, z - 0.11, x + 1.7, 5.94, z + 0.11, NEON.white, 7));
      cones.push({ x: x + 1.35, y: 5.85, z, color: new THREE.Color(0.7, 0.8, 1.0), len: 5.85, r: 2.0 });
      lightSpots.push({ x: x + 1.35, y: 5.6, z, c: new THREE.Color(0.72, 0.8, 1.0), i: 8 });
      counts.lamps++;
    } else {
      const col = COLOR[c] ?? dark, hh = HEIGHT[c] ?? 0.9;
      cellFootprint(rows, cx, cy, d.lamps ?? 1, (u0, v0, u1, v1) => put(u0, v0, u1, v1, hh, col));
      const mx = ox + C / 2, mz = oz + C / 2;
      // Neon details on the props people use.
      if (c === 'T') { neon.push(aabb(ox + 0.36 * C, 1.0, oz + 0.62 * C, ox + 0.64 * C, 2.1, oz + 0.63 * C, NEON.cyan, 2.5)); lightSpots.push({ x: mx, y: 1.5, z: mz + 1.5, c: NEON.cyan, i: 3 }); }
      if (c === 'F') neon.push(aabb(ox + 0.22 * C, base + 0.62, oz + 0.22 * C, ox + 0.78 * C, base + 0.64, oz + 0.78 * C, NEON.cyan.clone().multiplyScalar(0.4), 1.2));
      if (c === 'S') { neon.push(cyl(0.55, 0.12, ox + 0.5 * C, 3.2, oz + 0.5 * C, NEON.cyan, 16, 5)); lightSpots.push({ x: mx, y: 3, z: mz + 1, c: NEON.cyan, i: 6 }); }
      if (c === 'V') { neon.push(aabb(ox + 0.12 * C, 0.9, oz + 0.86 * C, ox + 0.2 * C, 1.1, oz + 0.87 * C, NEON.red, 6)); neon.push(aabb(ox + 0.8 * C, 0.9, oz + 0.86 * C, ox + 0.88 * C, 1.1, oz + 0.87 * C, NEON.red, 6)); }
      if (c === 'K') neon.push(aabb(ox + 0.3 * C, 1.2, oz + 0.75 * C, ox + 0.7 * C, 1.28, oz + 0.76 * C, NEON.green, 4));
      if (c === 'C') { // café umbrella: pole, dark canopy, a warm bulb under it
        props.push(cyl(0.04, 2.1, mx, base, mz, metal)); props.push(ball(1.1, mx, base + 2.2, mz, new THREE.Color(0.12, 0.04, 0.05), 0.25));
        neon.push(ball(0.07, mx, base + 1.95, mz, NEON.amber, 1)); lightSpots.push({ x: mx, y: 1.9, z: mz, c: NEON.amber, i: 2.5 }); }
      if (c === 'G') {
        // District gate: a neon arch over the road out.
        neon.push(aabb(ox + 0.05 * C, 0, oz + 0.45 * C, ox + 0.1 * C, 4.6, oz + 0.55 * C, NEON.magenta, 6));
        neon.push(aabb(ox + 0.9 * C, 0, oz + 0.45 * C, ox + 0.95 * C, 4.6, oz + 0.55 * C, NEON.magenta, 6));
        neon.push(aabb(ox + 0.05 * C, 4.5, oz + 0.45 * C, ox + 0.95 * C, 4.6, oz + 0.55 * C, NEON.magenta, 6));
        lightSpots.push({ x: mx, y: 3.5, z: mz, c: NEON.magenta, i: 8 });
      }
    }
  }

  // ---------- Materials.
  const bGeo = merge(bparts);
  const bMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.0 });
  bMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aK; varying vec3 vWPos; varying vec3 vWN; varying float vK;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal); vK = aK;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos; varying vec3 vWN; varying float vK; uniform float uTime, uWet, uDay;
        ${NOISE}
        ${CUT}
        vec3 winEmit; float cutRim;`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\ncutRim = cutAway(vWPos);')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          winEmit = vec3(0.0);
          float side = 1.0 - abs(vWN.y);
          float u = abs(vWN.x) > 0.5 ? vWPos.z : vWPos.x;
          vec2 cell = vec2(u / 2.0, (vWPos.y - 3.4) / 3.2), f = fract(cell), id = floor(cell);
          float isWin = side * step(0.0, cell.y) * step(0.24, f.x) * step(f.x, 0.76) * step(0.28, f.y) * step(f.y, 0.74) * step(0.001, vK);
          float r = h12(id + vK * 17.0), lit = step(0.68, r) * (1.0 - 0.7 * uDay);
          vec3 warm = vec3(1.0, 0.62, 0.3), cool = vec3(0.45, 0.7, 1.0), tv = vec3(0.3, 0.5, 1.0) * (0.7 + 0.3 * sin(uTime * 7.0 + r * 40.0));
          vec3 wc = r > 0.93 ? tv : (r > 0.8 ? cool : warm);
          float blinds = mix(1.0, 0.55 + 0.45 * step(0.5, fract(f.y * 9.0)), step(0.75, h12(id + 3.3)));
          winEmit = isWin * lit * wc * 0.7 * blinds * (0.6 + 0.4 * h12(id + 9.1));
          diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 0.4 * fbm3(vWPos.xy * 0.7 + vWPos.zy * 0.7)), vec3(0.02, 0.025, 0.03), isWin) * (1.0 + uDay * 1.4);
          diffuseColor.rgb *= 1.0 - 0.25 * uWet * side * smoothstep(0.4, 0.8, vnoise(vec2(u * 3.0, vWPos.y * 0.15)));
          // Roofs (what a high camera sees most): tar with gravel speckle, lit a little by the city glow.
          if (vWN.y > 0.5) diffuseColor.rgb = vec3(0.07, 0.065, 0.08) * (0.8 + 0.4 * h12(floor(vWPos.xz * 3.0))) * (1.0 + uDay * 1.4);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.3, uWet * 0.5);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += winEmit + cutRim * vec3(0.1, 0.55, 0.7) * 0.6;');
  };
  const buildings = new THREE.Mesh(bGeo, bMat); buildings.castShadow = true; buildings.receiveShadow = true; buildings.name = 'buildings';
  root.add(buildings);

  const pGeo = merge(props);
  const pMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 });
  pMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos; uniform float uDay;\n${CUT}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vWPos.y > 2.6) cutAway(vWPos);')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 + uDay * 1.4;');
  };
  const propsMesh = new THREE.Mesh(pGeo, pMat); propsMesh.castShadow = true; propsMesh.receiveShadow = true; propsMesh.name = 'props';
  root.add(propsMesh);

  const nGeo = merge(neon);
  const nMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `attribute float aK; varying vec3 vC; varying float vK; varying vec3 vW;
      void main() { vC = color; vK = aK; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; varying vec3 vC; varying float vK; varying vec3 vW;
      ${CUT}
      float h(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        cutAway(vW);
        float id = floor(vK * 997.0 + floor(vW.x / 4.0) * 7.0 + floor(vW.z / 4.0) * 13.0);
        float fl = 1.0;
        if (h(id) > 0.875) { float t = floor(uTime * 14.0 + h(id + 1.0) * 50.0); fl = step(0.18, h(t + id)) * (0.85 + 0.15 * h(t * 1.7)); }
        gl_FragColor = vec4(vC * max(vK, 0.5) * fl, 1.0);
      }`,
    vertexColors: true,
  });
  const neonMesh = new THREE.Mesh(nGeo, nMat); neonMesh.name = 'neon';
  root.add(neonMesh);

  // ---------- Lights: dim moon (follows the runner, see Stage), sky fill, and a fixed pool of point lights that the
  // stage moves to the light spots nearest the camera focus (same shader every frame: no recompiles).
  const hemi = new THREE.HemisphereLight(0x2a3050, 0x0a0a10, 0.25); hemi.name = 'hemi';
  root.add(hemi);
  const moon = new THREE.DirectionalLight(0x8090c0, 0.35);
  moon.position.set(W / 2 - 20, 40, H / 2 + 15); moon.target.position.set(W / 2, 0, H / 2);
  moon.shadow.camera.left = -26; moon.shadow.camera.right = 26; moon.shadow.camera.top = 26; moon.shadow.camera.bottom = -26;
  moon.shadow.camera.near = 1; moon.shadow.camera.far = 90; moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.04;
  root.add(moon, moon.target);
  const lights: THREE.PointLight[] = [];
  for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffffff, 0, 15, 1.6); lights.push(l); root.add(l); }

  return {
    root, noProbe, ground, U, lights, moon, cones, hero: new THREE.Vector3(W / 2, 0, H / 2), probePos, boxMin, boxMax,
    size: new THREE.Vector3(W, 0, H), lightSpots, counts,
    setEnv(tex) {
      groundMat.envMap = tex; groundMat.envMapIntensity = 1.0; groundMat.needsUpdate = true;
      bMat.envMap = tex; bMat.envMapIntensity = 0.5; bMat.needsUpdate = true;
      pMat.envMap = tex; pMat.envMapIntensity = 0.8; pMat.needsUpdate = true;
    },
  };
}

/** Point the fixed pool of lights at the light spots nearest `focus` (cheap: a partial sort of a few hundred spots). */
export function placeLights(b: ReturnType<typeof buildDistrict>, focus: THREE.Vector3) {
  const spots = b.lightSpots;
  const near = spots.map((s, i) => ({ i, d: (s.x - focus.x) ** 2 + (s.z - focus.z) ** 2 })).sort((a, z) => a.d - z.d);
  const chosen: typeof spots = [];
  for (const { i } of near) {
    if (chosen.length >= b.lights.length) break;
    const s = spots[i];
    if (chosen.every((c) => (c.x - s.x) ** 2 + (c.z - s.z) ** 2 > 20)) chosen.push(s);
  }
  b.lights.forEach((l, i) => {
    const s = chosen[i];
    if (!s) { l.intensity = 0; return; }
    l.position.set(s.x, s.y, s.z); l.color.copy(s.c); l.intensity = s.i * 2.2;
  });
}

/** Free the GPU copies of a district (on trips between districts). */
export function disposeDistrict(b: Block) {
  b.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const x of mats) x.dispose();
  });
}
