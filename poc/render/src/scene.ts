// Procedural stand-in for thread 3's street block: a night crossroads with wet road and pavements, a ring of
// buildings with lit windows, neon blade signs and shop fronts, lamps, props and a hooded figure. Everything of one
// material is merged into one mesh, so the whole block is about 10 draw calls. `loadBlock()` swaps in a GLB later.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE, WET } from './glsl';

export type Block = {
  root: THREE.Group;
  /** Things the reflection probe should not see (rain, cones, the ground itself). */
  noProbe: THREE.Object3D[];
  ground: THREE.Mesh;
  /** Uniforms shared by every material that animates (time, wet, rain, ssr on). */
  U: { uTime: THREE.IUniform<number>; uWet: THREE.IUniform<number>; uRain: THREE.IUniform<number>; uSSR: THREE.IUniform<number> };
  lights: THREE.PointLight[];
  moon: THREE.DirectionalLight;
  /** Light cone placements for the volumetric cones: position of the light, colour, cone length. */
  cones: { x: number; y: number; z: number; color: THREE.Color; len: number; r: number }[];
  /** Where the hero figure stands. */
  hero: THREE.Vector3;
  probePos: THREE.Vector3;
  boxMin: THREE.Vector3; boxMax: THREE.Vector3;
  setEnv(tex: THREE.Texture | null): void;
};

/** Deterministic PRNG (mulberry32) so screenshots are reproducible. */
export function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const NEON = {
  magenta: new THREE.Color(1.0, 0.08, 0.55),
  cyan: new THREE.Color(0.05, 0.85, 1.0),
  amber: new THREE.Color(1.0, 0.55, 0.08),
  violet: new THREE.Color(0.55, 0.15, 1.0),
  red: new THREE.Color(1.0, 0.06, 0.08),
  white: new THREE.Color(0.85, 0.9, 1.0),
};
const PALETTE = [NEON.magenta, NEON.cyan, NEON.cyan, NEON.magenta, NEON.violet, NEON.amber, NEON.red];

/** A box with a vertex colour and a per-vertex scalar (flicker seed / emissive strength). */
function box(w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.Color, k = 1, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  const n = g.attributes.position.count, col = new Float32Array(n * 3), kk = new Float32Array(n);
  for (let i = 0; i < n; i++) { col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b; kk[i] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aK', new THREE.BufferAttribute(kk, 1));
  return g;
}
function cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, color: THREE.Color, seg = 8) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  const n = g.attributes.position.count, col = new Float32Array(n * 3), kk = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i++) { col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b; }
  g.deleteAttribute('uv');
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aK', new THREE.BufferAttribute(kk, 1));
  return g;
}
function sphere(r: number, x: number, y: number, z: number, color: THREE.Color, sy = 1) {
  const g = new THREE.SphereGeometry(r, 12, 8);
  g.scale(1, sy, 1); g.translate(x, y, z);
  const n = g.attributes.position.count, col = new Float32Array(n * 3), kk = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i++) { col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aK', new THREE.BufferAttribute(kk, 1));
  return g;
}
const merge = (gs: THREE.BufferGeometry[]) => { const g = mergeGeometries(gs.map((x) => x.index ? x.toNonIndexed() : x), false)!; gs.forEach((x) => x.dispose()); return g; };

const ROAD = 4; // half width of each road
const WALK = 3; // pavement width
const EDGE = ROAD + WALK; // building line
const EXTENT = 34;

export function buildBlock(seed = 7): Block {
  const R = rng(seed), root = new THREE.Group(), noProbe: THREE.Object3D[] = [];
  const U = { uTime: { value: 0 }, uWet: { value: 1 }, uRain: { value: 1 }, uSSR: { value: 0 } };
  const boxMin = new THREE.Vector3(-EXTENT, -0.5, -EXTENT), boxMax = new THREE.Vector3(EXTENT, 40, EXTENT), probePos = new THREE.Vector3(0, 1.6, 0);

  // ---------- Ground: road plane + four pavement slabs with curbs, one mesh, one wet material.
  const gparts: THREE.BufferGeometry[] = [];
  const road = new THREE.PlaneGeometry(EXTENT * 2, EXTENT * 2, 1, 1); road.rotateX(-Math.PI / 2);
  gparts.push(road);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const a = ROAD, b = EXTENT, w = b - a;
    const slab = new THREE.BoxGeometry(w, 0.15, w); slab.translate(sx * (a + w / 2), 0.075, sz * (a + w / 2));
    gparts.push(slab);
  }
  const groundGeo = mergeGeometries(gparts.map((g) => g.toNonIndexed()), false)!;
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.9, metalness: 0 });
  const gU = { ...U, uBoxMin: { value: boxMin }, uBoxMax: { value: boxMax }, uProbePos: { value: probePos } };
  groundMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, gU);
    sh.defines = { ...sh.defines, BOX_PROJECT: 1 };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos; uniform float uTime, uWet, uRain, uSSR; uniform vec3 uBoxMin, uBoxMax, uProbePos;
        ${NOISE}
        ${WET}
        float gPud; float gWetK;`)
      // Albedo: asphalt with aggregate noise, lane markings and a zebra crossing; paving slabs on the pavements. Wet darkens.
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 p = vWPos.xz; float onWalk = step(0.1, vWPos.y);
          float agg = 0.75 + 0.5 * fbm3(p * 3.0) + 0.25 * (h12(floor(p * 40.0)) - 0.5);
          vec3 asphalt = vec3(0.045, 0.047, 0.052) * agg;
          // Markings: dashed centre lines (outside the junction), stop lines and a zebra on each arm.
          float ax = abs(p.x), az = abs(p.y), mark = 0.0;
          if (ax > ${EDGE.toFixed(1)} && az < 0.08) mark = step(0.5, fract(p.x / 3.0));
          if (az > ${EDGE.toFixed(1)} && ax < 0.08) mark = step(0.5, fract(p.y / 3.0));
          if (ax > ${(ROAD + 0.5).toFixed(1)} && ax < ${(EDGE - 0.5).toFixed(1)} && az < ${ROAD - 0.3}) mark = max(mark, step(0.5, fract(p.y / 1.0)));
          if (az > ${(ROAD + 0.5).toFixed(1)} && az < ${(EDGE - 0.5).toFixed(1)} && ax < ${ROAD - 0.3}) mark = max(mark, step(0.5, fract(p.x / 1.0)));
          mark *= 0.75 + 0.25 * vnoise(p * 6.0); // worn paint
          vec2 tile = fract(p / 0.6); float joint = step(0.04, tile.x) * step(0.04, tile.y);
          vec3 slab = vec3(0.09, 0.09, 0.1) * (0.8 + 0.4 * h12(floor(p / 0.6))) * mix(0.45, 1.0, joint);
          diffuseColor.rgb = mix(mix(asphalt, vec3(0.3, 0.3, 0.28), mark * (1.0 - onWalk)), slab, onWalk);
          gPud = puddle(p + onWalk * 13.0, uWet) * (1.0 - 0.6 * onWalk);
          gWetK = uWet * (0.35 + 0.65 * gPud);
          diffuseColor.rgb *= 1.0 - 0.45 * gWetK; // water darkens porous surfaces
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.85, mix(0.35, 0.04, gPud), min(1.0, gWetK * 1.4));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 t = ripples(vWPos.xz, uTime, uRain) * gPud + (vec2(vnoise(vWPos.xz * 9.0), vnoise(vWPos.xz * 9.0 + 5.0)) - 0.5) * (1.0 - gPud) * 0.12;
          vec3 wn = normalize(vec3(t.x, 1.0, t.y));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`)
      // Box-projected probe: reflections line up with the street canyon instead of floating at infinity.
      .replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
        #ifdef BOX_PROJECT
        { vec3 rmax = (uBoxMax - vWPos) / reflectVec, rmin = (uBoxMin - vWPos) / reflectVec, rb = max(rmax, rmin);
          float fa = min(min(rb.x, rb.y), rb.z); reflectVec = normalize(vWPos + reflectVec * fa - uProbePos); }
        #endif`)
      // With SSR on, the probe only fills what the screen cannot see.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectSpecular *= mix(1.0, 0.55, uSSR) * (0.4 + 1.2 * gWetK);`);
  };
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true; ground.name = 'ground';
  root.add(ground); noProbe.push(ground);

  // ---------- Buildings: lots along each pavement; facades with a window grid lit at random, all in one mesh.
  const bparts: THREE.BufferGeometry[] = [];
  const neon: THREE.BufferGeometry[] = [];
  const props: THREE.BufferGeometry[] = [];
  const cones: Block['cones'] = [];
  const lights: THREE.PointLight[] = [];
  const lightSpots: { x: number; y: number; z: number; c: THREE.Color; i: number }[] = [];
  const concrete = new THREE.Color(0.11, 0.11, 0.12);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    // Two rows of lots per quadrant: along x and along z, facing the roads.
    for (const along of ['x', 'z'] as const) {
      let s = EDGE + 0.2;
      while (s < EXTENT - 2) {
        const w = 5 + R() * 6, d = 7 + R() * 4, h = 9 + Math.floor(R() * 7) * 3.2 + (R() < 0.15 ? 18 : 0);
        const ww = Math.min(w, EXTENT - s);
        const cxA = s + ww / 2;
        let x: number, z: number, bw: number, bd: number;
        if (along === 'x') { x = sx * cxA; z = sz * (EDGE + d / 2); bw = ww; bd = d; } else { z = sz * cxA; x = sx * (EDGE + d / 2); bw = d; bd = ww; }
        if (along === 'z' && s < EDGE + d) { s += d; continue; } // corner already filled by the x row
        const tone = concrete.clone().multiplyScalar(0.7 + 0.6 * R());
        bparts.push(box(bw, h, bd, x, h / 2, z, tone, R()));
        // Roof units.
        if (R() < 0.6) props.push(box(1.2 + R(), 0.8, 1 + R(), x + (R() - 0.5) * bw * 0.5, h + 0.4, z + (R() - 0.5) * bd * 0.5, new THREE.Color(0.08, 0.08, 0.09)));
        // Face toward the road this lot fronts.
        const fx = along === 'z' ? -sx : 0, fz = along === 'x' ? -sz : 0;
        const faceX = x + fx * (bw / 2), faceZ = z + fz * (bd / 2);
        const tangX = along === 'x' ? 1 : 0, tangZ = along === 'z' ? 1 : 0;
        const ry = along === 'x' ? 0 : Math.PI / 2;
        // Shop front: lit glass at ground floor plus a neon strip above it.
        const c = PALETTE[Math.floor(R() * PALETTE.length)];
        const shopW = ww * 0.8;
        neon.push(box(shopW, 2.2, 0.05, faceX + fx * 0.03, 1.4, faceZ + fz * 0.03, c.clone().lerp(new THREE.Color(1, 0.8, 0.6), 0.35), 0.35 + R() * 0.25, ry));
        neon.push(box(shopW, 0.09, 0.09, faceX + fx * 0.12, 2.75, faceZ + fz * 0.12, c, 6 + R() * 4, ry));
        props.push(box(shopW + 0.4, 0.12, 1.4, faceX + fx * 0.7, 2.95, faceZ + fz * 0.7, new THREE.Color(0.05, 0.05, 0.06), 1, ry)); // awning
        lightSpots.push({ x: faceX + fx * 1.2, y: 2.4, z: faceZ + fz * 1.2, c, i: 6 });
        // Vertical blade sign on some lots: a box with glyph bars, sticking out of the facade.
        if (R() < 0.55) {
          const bc = PALETTE[Math.floor(R() * PALETTE.length)], bh = 3 + R() * 5, by = 4 + R() * Math.max(1, h - bh - 5);
          const ox = faceX + tangX * (R() - 0.5) * ww * 0.6 + fx * 0.9, oz = faceZ + tangZ * (R() - 0.5) * ww * 0.6 + fz * 0.9;
          props.push(box(fx ? 1.4 : 0.3, bh, fz ? 1.4 : 0.3, ox, by + bh / 2, oz, new THREE.Color(0.03, 0.03, 0.035)));
          // Outline tube on both faces + glyphs.
          const k = 9 + R() * 6, seedK = R();
          for (const side of [-1, 1]) {
            const px = ox + (fx ? 0 : side * 0.16), pz = oz + (fz ? 0 : side * 0.16);
            const along2 = fx ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
            const ww2 = 1.2;
            const t = 0.06;
            const add = (u: number, v: number, wu: number, hv: number, kk: number) => neon.push(box(along2.x ? wu : t, hv, along2.z ? wu : t, px + along2.x * u, by + v, pz + along2.z * u, bc, kk + seedK * 0.001));
            add(0, 0.05, ww2, t, k); add(0, bh - 0.05, ww2, t, k); add(-ww2 / 2, bh / 2, t, bh, k); add(ww2 / 2, bh / 2, t, bh, k);
            const glyphs = Math.floor(bh / 1.1);
            for (let gI = 0; gI < glyphs; gI++) {
              const gy = 0.6 + gI * 1.05; const g2 = rng(seed * 100 + gI + Math.floor(ox * 7));
              for (let s2 = 0; s2 < 3; s2++) add((g2() - 0.5) * 0.6, gy + (g2() - 0.5) * 0.5, 0.15 + g2() * 0.5, 0.07, k * 0.8);
            }
          }
          lightSpots.push({ x: ox + fx * 1.5, y: by + bh / 2, z: oz + fz * 1.5, c: bc, i: 10 });
          cones.push({ x: ox + fx * 0.5, y: by + 0.2, z: oz + fz * 0.5, color: bc, len: by + 0.2, r: 1.4 });
        }
        // Billboard on a few tall ones.
        if (h > 20 && R() < 0.5) {
          const bc = R() < 0.5 ? NEON.cyan : NEON.magenta;
          neon.push(box(Math.min(ww * 0.8, 6), 3.4, 0.06, faceX + fx * 0.06, h - 4, faceZ + fz * 0.06, bc.clone().lerp(NEON.white, 0.3), 2.2, ry));
        }
        s += ww + 0.15;
      }
    }
  }
  const bGeo = merge(bparts);
  const bMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.0 });
  bMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aK; varying vec3 vWPos; varying vec3 vWN; varying float vK;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal); vK = aK;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos; varying vec3 vWN; varying float vK; uniform float uTime, uWet;
        ${NOISE}
        vec3 winEmit;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          winEmit = vec3(0.0);
          float side = 1.0 - abs(vWN.y);
          // Facade coordinate along the wall and up; window bays 2.4 m wide, storeys 3.2 m, above the shop floor.
          float u = abs(vWN.x) > 0.5 ? vWPos.z : vWPos.x;
          vec2 cell = vec2(u / 2.4, (vWPos.y - 3.4) / 3.2), f = fract(cell), id = floor(cell);
          float isWin = side * step(0.0, cell.y) * step(0.24, f.x) * step(f.x, 0.76) * step(0.28, f.y) * step(f.y, 0.74);
          float r = h12(id + vK * 17.0), lit = step(0.7, r);
          vec3 warm = vec3(1.0, 0.62, 0.3), cool = vec3(0.45, 0.7, 1.0), tv = vec3(0.3, 0.5, 1.0) * (0.7 + 0.3 * sin(uTime * 7.0 + r * 40.0));
          vec3 wc = r > 0.93 ? tv : (r > 0.8 ? cool : warm);
          // Blinds: some lit windows have horizontal slats.
          float blinds = mix(1.0, 0.55 + 0.45 * step(0.5, fract(f.y * 9.0)), step(0.75, h12(id + 3.3)));
          winEmit = isWin * lit * wc * 0.7 * blinds * (0.6 + 0.4 * h12(id + 9.1));
          diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 0.4 * fbm3(vWPos.xy * 0.7 + vWPos.zy * 0.7)), vec3(0.02, 0.025, 0.03), isWin);
          // Rain streaks down the walls darken and the wet facade gets glossier.
          diffuseColor.rgb *= 1.0 - 0.25 * uWet * side * smoothstep(0.4, 0.8, vnoise(vec2(u * 3.0, vWPos.y * 0.15)));
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.3, uWet * 0.5);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += winEmit;');
  };
  const buildings = new THREE.Mesh(bGeo, bMat); buildings.castShadow = true; buildings.receiveShadow = true;
  root.add(buildings);

  // ---------- Street lamps (cool LED heads) at the corners and along the roads.
  const metal = new THREE.Color(0.05, 0.05, 0.055);
  const lampAt = (x: number, z: number, dx: number, dz: number) => {
    props.push(cyl(0.07, 0.09, 6, x, 3, z, metal));
    props.push(box(dx ? 1.6 : 0.12, 0.08, dz ? 1.6 : 0.12, x + dx * 0.8, 6, z + dz * 0.8, metal));
    neon.push(box(dx ? 0.7 : 0.22, 0.06, dz ? 0.7 : 0.22, x + dx * 1.3, 5.94, z + dz * 1.3, NEON.white, 7));
    cones.push({ x: x + dx * 1.3, y: 5.9, z: z + dz * 1.3, color: new THREE.Color(0.7, 0.8, 1.0), len: 5.9, r: 2.2 });
  };
  lampAt(-ROAD - 0.6, -ROAD - 0.6, 1, 0); lampAt(ROAD + 0.6, ROAD + 0.6, -1, 0);
  lampAt(-ROAD - 0.6, 16, 1, 0); lampAt(ROAD + 0.6, -16, -1, 0); lampAt(16, ROAD + 0.6, 0, -1); lampAt(-16, -ROAD - 0.6, 0, 1);

  // ---------- Props: dumpster, vending machine, bollards, a parked car, cables between buildings.
  const dark = new THREE.Color(0.06, 0.07, 0.065);
  props.push(box(1.8, 1.2, 1.0, 9, 0.75, -EDGE + 0.7, new THREE.Color(0.05, 0.12, 0.08)));
  props.push(box(1.9, 0.08, 1.1, 9, 1.38, -EDGE + 0.7, dark));
  props.push(box(1.0, 1.9, 0.8, -9.5, 1.1, EDGE - 0.55, new THREE.Color(0.08, 0.08, 0.1)));
  neon.push(box(0.8, 1.3, 0.04, -9.5, 1.25, EDGE - 0.97, NEON.cyan.clone().lerp(NEON.white, 0.5), 2.5));
  lightSpots.push({ x: -9.5, y: 1.3, z: EDGE - 2, c: NEON.cyan, i: 3 });
  for (let i = 0; i < 6; i++) props.push(cyl(0.09, 0.09, 0.9, ROAD + 0.4, 0.6, -6 - i * 1.5, metal));
  // Car: body, cabin, tail lights, head lights.
  const carC = new THREE.Color(0.05, 0.05, 0.07);
  props.push(box(1.9, 0.7, 4.4, -2.2, 0.6, 14, carC));
  props.push(box(1.7, 0.6, 2.4, -2.2, 1.2, 14.3, new THREE.Color(0.02, 0.02, 0.03)));
  for (const w of [-1, 1]) for (const l of [-1, 1]) props.push(cyl(0.34, 0.34, 0.25, -2.2 + w * 0.92, 0.34, 14 + l * 1.4, new THREE.Color(0.02, 0.02, 0.02), 10).rotateZ(0));
  neon.push(box(1.6, 0.06, 0.04, -2.2, 0.75, 16.22, NEON.red, 6));
  neon.push(box(0.4, 0.1, 0.04, -2.85, 0.7, 11.79, NEON.white, 5)); neon.push(box(0.4, 0.1, 0.04, -1.55, 0.7, 11.79, NEON.white, 5));
  // Overhead cables.
  for (let i = 0; i < 7; i++) {
    const z = -20 + i * 6.5 + R() * 2, y = 8 + R() * 6;
    const g = new THREE.CylinderGeometry(0.015, 0.015, EDGE * 2, 4); g.rotateZ(Math.PI / 2); g.translate(0, y, z);
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.02), 3)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
    props.push(g);
  }

  // ---------- Hero figure: hooded, long coat, cyan earpiece. Placeholder until thread 3's character lands.
  const hero = new THREE.Vector3(2.2, 0, 3.2);
  const coat = new THREE.Color(0.035, 0.035, 0.045), skin = new THREE.Color(0.35, 0.24, 0.2);
  const fig: THREE.BufferGeometry[] = [];
  fig.push(cyl(0.2, 0.34, 1.05, 0, 0.98, 0, coat, 12));
  fig.push(cyl(0.24, 0.2, 0.45, 0, 1.6, 0, coat, 12));
  fig.push(cyl(0.08, 0.08, 0.5, -0.11, 0.25, 0, new THREE.Color(0.02, 0.02, 0.025)));
  fig.push(cyl(0.08, 0.08, 0.5, 0.11, 0.25, 0, new THREE.Color(0.02, 0.02, 0.025)));
  fig.push(sphere(0.12, 0, 1.92, 0.02, skin, 1.15));
  fig.push(sphere(0.165, 0, 1.95, -0.025, coat, 1.15)); // hood
  fig.push(cyl(0.07, 0.07, 0.62, -0.29, 1.4, 0, coat)); fig.push(cyl(0.07, 0.07, 0.62, 0.29, 1.4, 0, coat));
  for (const g of fig) g.translate(hero.x, 0, hero.z);
  props.push(...fig);
  neon.push(box(0.03, 0.05, 0.03, hero.x + 0.13, 1.9, hero.z + 0.04, NEON.cyan, 14));

  const pGeo = merge(props);
  const pMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 });
  const propsMesh = new THREE.Mesh(pGeo, pMat); propsMesh.castShadow = true; propsMesh.receiveShadow = true;
  root.add(propsMesh);

  // ---------- Neon: one mesh, unlit HDR colour x strength, with per-sign flicker and a few dead tubes buzzing.
  const nGeo = merge(neon);
  const nMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `attribute float aK; varying vec3 vC; varying float vK; varying vec3 vW;
      void main() { vC = color; vK = aK; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; varying vec3 vC; varying float vK; varying vec3 vW;
      float h(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        float id = floor(vK * 997.0 + vW.y * 0.1);
        float fl = 1.0;
        // 1 in 8 signs flickers: off for short random bursts.
        if (h(id) > 0.875) { float t = floor(uTime * 14.0 + h(id + 1.0) * 50.0); fl = step(0.18, h(t + id)) * (0.85 + 0.15 * h(t * 1.7)); }
        // Tubes: brighter core along the view-facing middle.
        gl_FragColor = vec4(vC * max(vK, 0.5) * fl, 1.0);
      }`,
    vertexColors: true,
  });
  const neonMesh = new THREE.Mesh(nGeo, nMat);
  root.add(neonMesh);

  // ---------- Lights: dim moon (shadows on mid/high), dim sky fill, and 6 coloured point lights at the brightest signs.
  const hemi = new THREE.HemisphereLight(0x2a3050, 0x0a0a10, 0.25);
  root.add(hemi);
  const moon = new THREE.DirectionalLight(0x8090c0, 0.35);
  moon.position.set(-20, 40, 15); moon.target.position.set(0, 0, 0);
  moon.shadow.camera.left = -30; moon.shadow.camera.right = 30; moon.shadow.camera.top = 30; moon.shadow.camera.bottom = -30;
  moon.shadow.camera.near = 1; moon.shadow.camera.far = 90; moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.04;
  root.add(moon, moon.target);
  // Pick lights spread out: nearest to the centre first, at least 6 m apart.
  lightSpots.sort((a, b) => (a.x * a.x + a.z * a.z) - (b.x * b.x + b.z * b.z));
  const chosen: typeof lightSpots = [];
  for (const s of lightSpots) { if (chosen.length >= 6) break; if (chosen.every((c) => (c.x - s.x) ** 2 + (c.z - s.z) ** 2 > 36)) chosen.push(s); }
  for (const s of chosen) {
    const l = new THREE.PointLight(s.c, s.i * 2.2, 16, 1.6);
    l.position.set(s.x, s.y, s.z);
    lights.push(l); root.add(l);
  }
  // A cool key light on the junction from the lamps.
  const key = new THREE.PointLight(0xb8c8ff, 22, 18, 1.5); key.position.set(0, 5.6, 0); lights.push(key); root.add(key);

  return {
    root, noProbe, ground, U, lights, moon, cones, hero, probePos, boxMin, boxMax,
    setEnv(tex) { groundMat.envMap = tex; groundMat.envMapIntensity = 1.0; groundMat.needsUpdate = true; bMat.envMap = tex; bMat.envMapIntensity = 0.5; bMat.needsUpdate = true; pMat.envMap = tex; pMat.envMapIntensity = 0.8; pMat.needsUpdate = true; },
  };
}

/** Bytes of geometry and textures under `root` (GPU copies), for the memory budget. */
export function assetBytes(root: THREE.Object3D): number {
  let b = 0; const seenG = new Set<THREE.BufferGeometry>(), seenT = new Set<THREE.Texture>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !seenG.has(m.geometry)) {
      seenG.add(m.geometry);
      for (const a of Object.values(m.geometry.attributes)) b += (a as THREE.BufferAttribute).array.byteLength;
      if (m.geometry.index) b += m.geometry.index.array.byteLength;
    }
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mat of mats) for (const v of Object.values(mat)) {
      const t = v as THREE.Texture;
      if (t && t.isTexture && !t.isRenderTargetTexture && !seenT.has(t) && t.image) {
        seenT.add(t); const img = t.image as { width?: number; height?: number };
        b += (img.width ?? 0) * (img.height ?? 0) * 4 * (t.generateMipmaps ? 4 / 3 : 1);
      }
    }
  });
  return b;
}
