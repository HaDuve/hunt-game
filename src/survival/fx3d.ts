// Ambient effects for the Three.js world renderer: weather, night atmosphere, water and small VFX.
// Everything here is GPU-animated (the vertex shader moves it), instanced or THREE.Points, one draw call per
// effect, depthWrite off, and nothing allocates per frame. The module only adds objects to the scene it is
// given; it never touches the renderer, the camera or any other module's materials.
//
// World: X = cell x, Z = cell y, Y up. The camera is the game's fixed orthographic isometric camera
// (looking from +x,+y,+z at 30 degrees), which is why the billboards use constant axes.
import * as THREE from 'three';
import { SMOKE, type SmokeFx, smokePuffs } from './smoke';
import { SIGHT_GLSL } from './sight';
import { strideAt } from './gait';
import { SCALE } from './world';

/** World height of one building storey (same constant as render3d.ts). */
export const FX_STOREY = 0.2 / 0.61237;
const LAMP_H = 0.55 / 0.61237;

export type FxScene = {
  /** Dollhouse look: around the district lies the model maker's cutting mat. */ table?: boolean;
  key: string; CW: number; CH: number;
  lamps: { x: number; y: number }[];
  neon: { x: number; y: number; color: string }[];
  /** Fountain centres (cell x + 0.5, cell y + 0.5). */
  fountains: { x: number; y: number }[];
  /** Chimney tops: x, y on the ground, z = world height of the top. */
  chimneys: { x: number; y: number; z: number }[];
  /** Steam vents: z = world height (0 or undefined = a street grate, drawn as a small dark grate). */
  vents?: { x: number; y: number; z?: number }[];
  /** Building height per cell in storeys, CW*CH, 0 = open ground. Rain stops at roofs and splashes only land on open ground. */
  heights?: ArrayLike<number>;
};
export type FxFrame = {
  now: number; dt: number; nightK: number; blackout: boolean;
  /** Rain, 0..1. */
  wet: number;
  camX: number; camY: number; tw: number; w: number; h: number; dpr: number;
  /** Screen y (CSS px) of the camera focus point; the game's Frame3D.cy. Defaults to h / 2. */
  cy?: number;
  /** Optional wind strength override (about 0..1.5). Leave out to use the built-in slowly changing wind. */
  wind?: number;
  /** People near the camera, for footstep puffs. x, y in cells; speed in cells per second. Keep the order stable between frames. */
  movers?: { x: number; y: number; speed: number }[];
  /** Smoke bomb clouds (decision 175): cells, density, spread. Up to SMOKE.max; leave out when there are none. */
  smoke?: SmokeFx[];
  /** Reduced motion: the cloud fades in and out but does not roll. */
  calm?: boolean;
  /** Dollhouse look: thinner haze and smaller rain rings, so night keeps its darks and people stand clear. */
  clear?: boolean;
};
/** The parts of render3d's Scene3D that fxSceneFrom() reads (declared here so this file does not import render3d.ts). */
export type FxSceneSource = {
  key: string; CW: number; CH: number;
  lamps: { x: number; y: number }[];
  neon: { x: number; y: number; color: string }[];
  balls: { x: number; y: number; color: string }[];
  blds: { x: number; y: number; st: number; roofBox: number }[];
  /** Set in the dollhouse look: the district stands on a table instead of in a city that goes on. */
  town?: unknown;
};

/** Build an FxScene from render3d's Scene3D (fountain jets, chimneys, roof units and street grates are derived from it). */
export function fxSceneFrom(sc: FxSceneSource): FxScene {
  const { CW, CH } = sc, heights = new Uint8Array(CW * CH);
  const chimneys: FxScene['chimneys'] = [], vents: NonNullable<FxScene['vents']> = [];
  for (const b of sc.blds) {
    if (b.x < 0 || b.y < 0 || b.x >= CW || b.y >= CH) continue;
    heights[b.y * CW + b.x] = Math.min(255, Math.max(1, Math.round(b.st)));
    if (b.roofBox === 2) chimneys.push({ x: b.x + 0.26, y: b.y + 0.66, z: (b.st + 0.5) * FX_STOREY });
    else if (b.roofBox === 1 && rnd2(b.x, b.y) < 0.5) vents.push({ x: b.x + 0.62, y: b.y + 0.35, z: (b.st + 0.3) * FX_STOREY });
  }
  // Street grates: beside roughly every third lamp, where the next cell is open ground.
  for (const l of sc.lamps) {
    const cx = Math.floor(l.x), cy = Math.floor(l.y);
    if (rnd2(cx + 3, cy + 7) > 0.34) continue;
    const side = rnd2(cx, cy) < 0.5, gx = cx + (side ? 1 : 0), gy = cy + (side ? 0 : 1);
    if (gx >= CW || gy >= CH || heights[gy * CW + gx]) continue;
    vents.push({ x: gx + 0.5, y: gy + 0.5, z: 0 });
  }
  const fountains = sc.balls.filter((b) => b.color === '#bee6ff').map((b) => ({ x: b.x, y: b.y }));
  return { key: sc.key, CW, CH, table: !!sc.town, lamps: sc.lamps, neon: sc.neon, fountains, chimneys, vents, heights };
}

export type Wind = { /** World x and z of the wind velocity (cells per second, roughly). */ x: number; z: number; /** Its length, about 0.1..1.5. */ strength: number };
/** The wind at a time: a slow change of direction plus gusts. Pure function of the clock, so other modules (foliage sway) can call it too. */
export function windAt(nowMs: number, wet = 0, out: Wind = { x: 0, z: 0, strength: 0 }): Wind {
  const t = nowMs / 1000;
  const ang = 0.6 + 0.55 * Math.sin(t * 0.013) + 0.3 * Math.sin(t * 0.031 + 1.3);
  const s = (0.34 + 0.2 * Math.sin(t * 0.05) + 0.12 * Math.sin(t * 0.17 + 2) + 0.07 * Math.sin(t * 0.71 + 0.5)) * (1 + 0.9 * wet);
  out.x = Math.cos(ang) * s; out.z = -Math.sin(ang) * s; out.strength = s;
  return out;
}

function rnd2(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function lcg(seed: number) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// ---------------------------------------------------------------- shaders
const COMMON = /* glsl */ `
  uniform float uTime; uniform vec2 uCam; uniform vec4 uBox; uniform vec2 uPx; uniform float uPt;
  uniform float uNight; uniform float uWet; uniform float uLampK; uniform float uHaze; uniform float uDay;
  uniform vec2 uWind; uniform vec2 uDrift; uniform vec2 uGrid; uniform float uGain; uniform float uTable; uniform float uDoll;
  uniform sampler2D uLit; uniform sampler2D uHgt; uniform sampler2D uNoise;
  const vec2 RT = vec2(0.70711, -0.70711);
  const vec2 FW = vec2(0.70711, 0.70711);
  const vec3 RT3 = vec3(0.70711, 0.0, -0.70711);
  const vec3 UP3 = vec3(-0.35355, 0.86603, -0.35355);
  const float SH = ${FX_STOREY.toFixed(5)};
  float inGrid(vec2 xz) { return step(0.0, xz.x) * step(0.0, xz.y) * step(xz.x, uGrid.x) * step(xz.y, uGrid.y); }
  /* Lamp + neon light at a ground position (baked once per district). */
  vec3 litAt(vec2 xz) { return texture2D(uLit, xz / uGrid).rgb * (2.0 * uLampK * inGrid(xz)); }
  /* Roof height of the cell under a ground position. */
  /* 0 at a wall, 1 in the open. */
  float openAt(vec2 xz) { return mix(1.0, texture2D(uLit, xz / uGrid).a, inGrid(xz)); }
  float roofAt(vec2 xz) { return texture2D(uHgt, (floor(xz) + 0.5) / uGrid).r * 255.0 * SH * inGrid(xz); }
  /* A point of a camera-following box on the ground: seed in 0..1, wrapped so the box is always full where you look. */
  vec2 wrapAB(vec2 seed, vec2 half2, float b0) {
    vec2 camAB = vec2(dot(uCam, RT), dot(uCam, FW) + b0);
    vec2 ab = mod(seed * 97.0 - camAB + half2, 2.0 * half2) - half2 + camAB;
    return RT * ab.x + FW * ab.y;
  }
`;
const FCOMMON = /* glsl */ `
  uniform float uTime; uniform float uNight; uniform float uWet; uniform float uLampK; uniform float uHaze; uniform float uDay;
  uniform vec2 uDrift; uniform vec2 uGrid; uniform float uGain; uniform float uTable; uniform float uDoll; uniform sampler2D uNoise;
  /* Dollhouse look: a billow of clay. Returns how lit this point of a ball is, from the upper left, in soft steps. */
  float clay(vec2 q) { vec3 n = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q)))); float l = dot(n, normalize(vec3(-0.45, 0.75, 0.5))); return 0.62 + 0.24 * smoothstep(-0.35, 0.1, l) + 0.24 * smoothstep(0.25, 0.75, l); }
  /* Colours are authored linear; this writes them for whatever the target is (linear HDR target or the sRGB screen). */
  vec3 outc(vec3 c) { return linearToOutputTexel(vec4(c, 1.0)).rgb; }
  /* A glow: hue converted for the target, strength kept linear so faint light stays faint on both paths. */
  vec3 glow(vec3 c) { float m = max(max(c.r, c.g), max(c.b, 1e-4)); return outc(c / m) * m * uGain; }
`;
const OFF = 'gl_Position = vec4(3.0, 3.0, 3.0, 1.0);';

const RAIN_V = /* glsl */ `
  attribute vec4 aSeed; varying float vV; varying vec3 vLit; varying float vA; varying float vX;
  ${COMMON}
  void main() {
    const float H = 7.0;
    float spd = 7.5 + aSeed.w * 3.5;
    float t = uTime * spd / H + aSeed.z * 31.0;
    float cyc = floor(t), ph = fract(t);
    vec2 rs = fract(aSeed.xy + cyc * vec2(0.6180, 0.7548));
    vec2 g = wrapAB(rs, vec2(uBox.x, uBox.y + 0.87 * H), uBox.z + 0.87 * H);
    float y = H * (1.0 - ph);
    vec3 vel = vec3(uWind.x * 2.4, -spd, uWind.y * 2.4);
    vec3 p0 = vec3(g.x, 0.0, g.y) - vel * (y / spd);
    vec3 p1 = p0 - normalize(vel) * mix(0.3 + 0.45 * aSeed.w, 0.17 + 0.13 * aSeed.w, uDoll);
    vec4 c0 = projectionMatrix * viewMatrix * vec4(p0, 1.0);
    vec4 c1 = projectionMatrix * viewMatrix * vec4(p1, 1.0);
    vec2 d = normalize((c1.xy - c0.xy) / uPx);
    vec4 c = mix(c0, c1, uv.y);
    c.xy += vec2(-d.y, d.x) * position.x * mix(1.1 + 0.6 * aSeed.z, 3.0 + 1.6 * aSeed.z, uDoll) * uPx;
    gl_Position = c;
    vV = uv.y;
    vLit = litAt(p0.xz) * smoothstep(3.2, 0.4, y);
    vA = step(roofAt(g), y) * (0.5 + 0.5 * aSeed.x) * smoothstep(0.0, 0.15, uWet) * mix(1.0, step(aSeed.x, 0.72) * 1.35, uDoll);
    vX = position.x * 2.0;
    if (vA < 0.004) { ${OFF} }
  }`;
const RAIN_F = /* glsl */ `
  varying float vV; varying vec3 vLit; varying float vA; varying float vX;
  ${FCOMMON}
  void main() {
    if (uDoll > 0.5) {
      /* A fat drop: round at the bottom, a tapering tail, brighter down its left side. */
      float w = vV < 0.22 ? sqrt(max(0.0, 1.0 - pow(1.0 - vV / 0.22, 2.0))) : 1.0 - 0.85 * (vV - 0.22) / 0.78;
      float s = smoothstep(w, w * 0.55, abs(vX)) * (1.0 - 0.7 * vV) * vA;
      vec3 c = mix(vec3(0.42, 0.66, 0.86), vec3(0.5, 0.68, 1.0), uNight) * (1.0 + 0.6 * step(vX, 0.0));
      float a2 = s * mix(0.7, 0.8, uNight); gl_FragColor = vec4(outc(c) * a2 + glow(vLit) * (s * 0.35), a2); return;
    }
    float a = vA * (1.0 - vV) * mix(0.34, 0.26, uNight);
    vec3 base = mix(vec3(0.62, 0.68, 0.78), vec3(0.20, 0.25, 0.42), uNight);
    gl_FragColor = vec4(outc(base) * a + glow(vLit) * (vA * (1.0 - vV) * 0.3), a);
  }`;

// Rings on the ground: rain splashes (small, quick) and puddle ripples (every fourth: wide, slow, double ring).
const RING_V = /* glsl */ `
  attribute vec4 aSeed; varying vec2 vUv; varying vec4 vP; varying vec3 vLit; uniform float uRing;
  ${COMMON}
  void main() {
    float big = step(aSeed.w, 0.25);
    float T = mix(0.45 + 0.3 * aSeed.z, 1.5 + aSeed.z, big);
    float t = uTime / T + aSeed.z * 13.0 + aSeed.w * 7.0;
    float cyc = floor(t), ph = fract(t);
    vec2 rs = fract(aSeed.xy + cyc * vec2(0.7548, 0.5698));
    vec2 g = wrapAB(rs, uBox.xy, uBox.z);
    float size = mix(0.07 + 0.17 * ph, 0.22 + 0.3 * ph, big) * uRing;
    vec3 p = vec3(g.x + position.x * size * 2.0, 0.012, g.y + position.y * size * 2.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    float a = (1.0 - ph) * (1.0 - ph) * smoothstep(0.0, 0.2, uWet) * mix(1.0, 0.6, big) * uRing;
    if (roofAt(g) > 0.01 || inGrid(g) < 0.5) { a = 0.0; ${OFF} }
    vUv = position.xy * 2.0; vP = vec4(ph, big, a, aSeed.x);
    vLit = litAt(g);
  }`;
const RING_F = /* glsl */ `
  varying vec2 vUv; varying vec4 vP; varying vec3 vLit;
  ${FCOMMON}
  void main() {
    float r = length(vUv);
    float w = mix(0.16, 0.09, vP.y) * (1.0 + 0.9 * uDoll);
    float ring = smoothstep(w, 0.0, abs(r - 0.82));
    ring += vP.y * 0.6 * smoothstep(w, 0.0, abs(r - 0.45));
    ring += (1.0 - vP.y) * smoothstep(0.35, 0.0, r) * smoothstep(0.35, 0.0, vP.x) * 1.5;
    float a = clamp(ring, 0.0, 1.0) * vP.z * mix(0.42, 0.2, uNight) * (1.0 + 0.5 * uDoll);
    vec3 base = mix(vec3(0.9, 0.94, 1.0), vec3(0.4, 0.48, 0.7), uNight);
    gl_FragColor = vec4(outc(base) * a + glow(vLit) * (ring * vP.z * 0.5), a);
  }`;

// Low haze: two soft layers just above the street. Light is sampled per vertex, the drifting noise per pixel.
const HAZE_V = /* glsl */ `
  attribute float aLayer; varying vec2 vXZ; varying vec3 vLit; varying float vK;
  ${COMMON}
  void main() {
    vec2 camAB = vec2(dot(uCam, RT), dot(uCam, FW) + uBox.z);
    vec2 ab = camAB + position.xy * 2.0 * (uBox.xy + 1.5);
    ab = floor(ab / vec2(0.35355) + 0.5) * vec2(0.35355);
    vec2 xz = RT * ab.x + FW * ab.y;
    float y = 0.1 + aLayer * 0.24;
    gl_Position = projectionMatrix * viewMatrix * vec4(xz.x, y, xz.y, 1.0);
    vXZ = xz + aLayer * 7.3; vK = (1.0 - aLayer * 0.35) * openAt(xz);
    vLit = litAt(xz);
  }`;
const HAZE_F = /* glsl */ `
  varying vec2 vXZ; varying vec3 vLit; varying float vK; uniform vec3 uFogCol;
  ${FCOMMON}
  void main() {
    float n1 = texture2D(uNoise, (vXZ + uDrift) * 0.0703125).r;
    float n2 = texture2D(uNoise, (vXZ.yx - uDrift * 0.6) * 0.1875).g;
    float d = smoothstep(0.28, 0.78, n1 * 0.65 + n2 * 0.35);
    float a = uHaze * vK * (0.05 + 0.26 * d);
    gl_FragColor = vec4(outc(uFogCol) * a + glow(vLit) * (uHaze * vK * (0.05 + 0.2 * d)), a);
  }`;

// Cloud shadows: one multiply layer projected along the view onto the ground plane (so roofs get it too).
const CLOUD_V = /* glsl */ `
  varying vec2 vXZ;
  ${COMMON}
  void main() {
    vec2 camAB = vec2(dot(uCam, RT), dot(uCam, FW) + uBox.z);
    vec2 ab = camAB + position.xy * 2.0 * (uBox.xy + 0.5);
    vec2 xz = RT * ab.x + FW * ab.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(xz.x, 0.0, xz.y, 1.0);
    vXZ = xz;
  }`;
const CLOUD_F = /* glsl */ `
  varying vec2 vXZ; uniform float uCloud;
  ${FCOMMON}
  void main() {
    float n1 = texture2D(uNoise, (vXZ + uDrift * 1.6) * 0.01953125).r;
    float n2 = texture2D(uNoise, (vXZ + uDrift * 2.3 + 11.0) * 0.02734375).g;
    float c = smoothstep(0.42, 0.78, n1 * 0.75 + n2 * 0.25);
    vec3 shade = mix(vec3(1.0), vec3(0.66, 0.69, 0.78), c * uCloud);
    gl_FragColor = vec4(outc(shade), 1.0);
  }`;

// Beyond the district edge: the city carries on as dim blocks and streets that fade into haze; at night with lights.
const BACK_V = /* glsl */ `
  varying vec2 vXZ;
  ${COMMON}
  void main() {
    vec2 camAB = vec2(dot(uCam, RT), dot(uCam, FW) + uBox.z);
    vec2 ab = camAB + position.xy * 2.0 * (uBox.xy + 0.5);
    vec2 xz = RT * ab.x + FW * ab.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(xz.x, mix(-0.04, -0.7, uTable), xz.y, 1.0);
    vXZ = xz;
  }`;
const BACK_F = /* glsl */ `
  varying vec2 vXZ;
  ${FCOMMON}
  void main() {
    vec2 p = vXZ;
    vec2 q = max(max(-p, p - uGrid), 0.0);
    float dist = length(q);
    if (uTable > 0.5) {
      /* The dollhouse stands on a cutting mat: a fine grid, a bold line every four cells, the tray's soft shadow, and at night the glow of its windows. */
      vec2 w = fwidth(p) * 1.2, g1 = abs(fract(p + 0.5) - 0.5), g4 = abs(fract(p / 4.0 + 0.5) - 0.5) * 4.0;
      float thin = max(smoothstep(w.x + 0.012, 0.0, g1.x), smoothstep(w.y + 0.012, 0.0, g1.y)), bold = max(smoothstep(w.x + 0.03, 0.0, g4.x), smoothstep(w.y + 0.03, 0.0, g4.y));
      float n = texture2D(uNoise, p / 24.0).r, far4 = exp(-dist * 0.16), near = exp(-max(dist - 0.5, 0.0) * 1.5);
      vec3 mat = mix(vec3(0.075, 0.052, 0.13), vec3(0.012, 0.009, 0.028), uNight) * (0.85 + 0.3 * n);
      mat += mix(vec3(0.17, 0.13, 0.24), vec3(0.03, 0.02, 0.06), uNight) * (thin * 0.16 + bold * 0.4);
      mat *= (0.35 + 0.65 * far4) * (1.0 - 0.6 * near);
      gl_FragColor = vec4(outc(mat) + glow(vec3(0.5, 0.2, 0.12) * exp(-dist * 0.6) * 0.1 * uLampK), 1.0);
      return;
    }
    vec2 bc = p / 4.0, cell = floor(bc), f = fract(bc);
    float road = max(step(f.x, 0.25), step(f.y, 0.25));
    vec4 h = texture2D(uNoise, (cell + 0.5) / 64.0);
    vec4 h1 = texture2D(uNoise, (floor(p) + 0.5) / 64.0 + 0.37);
    float park = step(0.86, h.a);
    vec3 roof = mix(vec3(0.20, 0.19, 0.20), vec3(0.30, 0.24, 0.21), h.b) * (0.72 + 0.5 * h1.b);
    roof = mix(roof, vec3(0.10, 0.19, 0.11), park);
    vec3 day = mix(roof, vec3(0.115, 0.12, 0.135), road);
    vec3 col = day * mix(vec3(0.62), vec3(0.05, 0.06, 0.12), uNight) * (1.0 - 0.3 * uWet * uDay);
    /* Night: street lamps on the same lattice as the district, and scattered lit skylights. */
    vec2 lq = p - 0.15;
    vec2 lc = floor(vec2(lq.x + lq.y, lq.x - lq.y) / 8.0 + 0.5);
    vec2 lp = vec2(lc.x + lc.y, lc.x - lc.y) * 4.0 + 0.15;
    float la = 1.0 - smoothstep(0.05, 2.3, length(p - lp)); la *= la;
    vec2 sp = p * 2.0;
    vec4 h2 = texture2D(uNoise, (floor(sp) + 0.5) / 64.0 + 0.11);
    float dot2 = smoothstep(0.34, 0.06, length(fract(sp) - 0.5)) * step(0.9, h2.b) * (1.0 - road) * (1.0 - park);
    dot2 *= 0.7 + 0.3 * sin(uTime * (0.6 + h2.a) + h2.a * 40.0);
    vec3 wc = h2.a < 0.2 ? vec3(0.35, 0.9, 1.0) : h2.a < 0.36 ? vec3(1.0, 0.35, 0.75) : vec3(1.0, 0.72, 0.4);
    vec3 em = (vec3(1.0, 0.62, 0.28) * la * 0.3 * road + wc * dot2 * 0.55) * uLampK;
    float fade = 1.0 - smoothstep(0.0, 13.0, dist);
    fade *= fade;
    vec3 far = mix(vec3(0.060, 0.072, 0.098), vec3(0.004, 0.005, 0.014), uNight);
    gl_FragColor = vec4(outc(mix(far, col, fade * 0.85)) + glow(em) * fade, 1.0);
  }`;

// Light shafts under the street lamps: one camera-facing quad per lamp, shaped into a cone in the pixel shader.
const CONE_V = /* glsl */ `
  attribute vec3 aPos; varying vec2 vUv; varying float vS;
  ${COMMON}
  void main() {
    float h = ${LAMP_H.toFixed(4)};
    vec3 p = vec3(aPos.x, 0.0, aPos.y) + RT3 * (position.x * 1.25) + vec3(0.0, (position.y + 0.5) * h, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    vUv = vec2(position.x * 2.0, position.y + 0.5); vS = aPos.z;
  }`;
const CONE_F = /* glsl */ `
  varying vec2 vUv; varying float vS; uniform float uCone;
  ${FCOMMON}
  void main() {
    float v = vUv.y;
    float half1 = mix(1.0, 0.07, v);
    float u = vUv.x / half1;
    float side = clamp(1.0 - u * u, 0.0, 1.0); side *= side;
    float n = texture2D(uNoise, vec2(vUv.x * 0.11 + vS, v * 0.16 - uTime * 0.012 + vS * 3.0)).r;
    float k = side * (0.18 + 0.82 * v * v) * smoothstep(0.0, 0.16, v) * (0.75 + 0.5 * n);
    float fl = 0.94 + 0.06 * sin(uTime * 9.0 + vS * 50.0);
    gl_FragColor = vec4(glow(vec3(1.0, 0.70, 0.36)) * (k * uCone * fl), 0.0);
  }`;

// Points: day motes / pollen (kind 0, camera-following), moths round lamp heads (1), glints on neon signs (2).
const PTS_V = /* glsl */ `
  attribute vec4 aSeed; attribute vec4 aAnchor; attribute vec3 aCol; varying vec4 vCol; varying float vKind;
  ${COMMON}
  void main() {
    float kind = aAnchor.w; vec3 p; float a; float size; vec3 c;
    if (kind < 0.5) {
      vec2 g = wrapAB(aSeed.xy + uDrift * 0.004, uBox.xy + vec2(0.0, 2.0), uBox.z + 2.0);
      float y = 0.25 + aSeed.z * 2.3 + 0.12 * sin(uTime * (0.4 + aSeed.w) + aSeed.x * 40.0);
      p = vec3(g.x + 0.15 * sin(uTime * 0.5 + aSeed.w * 30.0), y, g.y + 0.15 * cos(uTime * 0.37 + aSeed.z * 30.0));
      float tw = 0.5 + 0.5 * sin(uTime * (0.8 + aSeed.w * 1.4) + aSeed.z * 60.0);
      a = uDay * (1.0 - uWet) * (0.12 + 0.42 * tw * tw) * step(roofAt(g), y);
      size = 1.7 + 1.6 * aSeed.w; c = vec3(1.0, 0.96, 0.78);
    } else if (kind < 1.5) {
      float w = uTime * (1.6 + aSeed.x * 1.8) + aSeed.y * 6.283;
      float r = 0.1 + 0.09 * sin(w * 1.7 + aSeed.z * 9.0);
      p = aAnchor.xyz + vec3(cos(w) * r, 0.05 * sin(w * 2.3 + aSeed.w * 7.0) - 0.02, sin(w * 1.3) * r);
      a = uLampK * (0.55 + 0.45 * sin(uTime * 23.0 + aSeed.w * 90.0)) * (1.0 - 0.8 * uWet);
      size = 2.6; c = vec3(1.0, 0.9, 0.62) * 1.3;
    } else {
      float T = 1.6 + aSeed.x * 3.2;
      float t = uTime / T + aSeed.y * 9.0, cyc = floor(t), ph = fract(t);
      vec2 o = fract(aSeed.zw + cyc * vec2(0.618, 0.755)) - 0.5;
      p = aAnchor.xyz + vec3(o.x * 0.5, o.y * 0.3, -o.x * 0.5);
      a = uLampK * smoothstep(0.0, 0.03, ph) * smoothstep(0.2, 0.05, ph);
      size = 9.0 + 5.0 * aSeed.x; c = aCol * 1.4 + 0.25;
    }
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    gl_PointSize = max(1.0, size * uPt);
    if (a < 0.004) { ${OFF} }
    vCol = vec4(c, a); vKind = kind;
  }`;
const PTS_F = /* glsl */ `
  varying vec4 vCol; varying float vKind;
  ${FCOMMON}
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float r = length(q);
    float s = clamp(1.0 - r, 0.0, 1.0); s *= s;
    if (vKind > 1.5) { vec2 aq = abs(q); s = s * 0.5 + clamp(1.0 - r, 0.0, 1.0) * (smoothstep(0.16, 0.0, aq.x) + smoothstep(0.16, 0.0, aq.y)); }
    float add = step(0.5, vKind);
    float a = s * vCol.a;
    gl_FragColor = vec4(mix(outc(vCol.rgb) * a, glow(vCol.rgb) * a, add), a * (1.0 - add) * 0.6);
  }`;

// Puffs: steam from vents and street grates (kind 0), chimney smoke (1), and the grate itself (2).
const PUFF_V = /* glsl */ `
  attribute vec4 aSeed; attribute vec4 aPos; varying vec2 vUv; varying vec4 vCol; varying vec3 vP;
  uniform sampler2D uFac; uniform float uSteam;
  ${COMMON}
  void main() {
    float kind = aPos.w; vec3 c = aPos.xyz;
    vUv = position.xy * 2.0;
    float up = c.y > 0.05 ? texture2D(uFac, (floor(c.xz) + 0.5) / uGrid).r : 1.0;
    if (kind > 1.5) {
      vec3 p = c + vec3(position.x * 0.3, 0.008, position.y * 0.3);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      vCol = vec4(vec3(0.0), 0.55); vP = vec3(0.0, 2.0, 0.0);
      return;
    }
    float smoke = step(0.5, kind);
    float T = mix(3.2, 5.0, smoke) * (0.8 + 0.4 * aSeed.y);
    float ph = fract(uTime / T + aSeed.x);
    float rise = mix(0.95, 1.5, smoke) * (0.8 + 0.4 * aSeed.z);
    vec3 p = c + vec3(0.0, ph * rise, 0.0);
    p.xz += (uWind * (ph * ph * mix(1.3, 2.2, smoke)) + (aSeed.zw - 0.5) * 0.3 * ph) * mix(1.0, 0.35, uDoll); p.y -= ph * rise * 0.4 * uDoll;
    p.x += 0.06 * sin(uTime * 1.3 + aSeed.w * 20.0 + ph * 5.0);
    float size = (0.06 + 0.3 * ph) * mix(1.0, 0.9, smoke);
    /* Dollhouse look: little solid balls of steam that swell, then shrink away instead of thinning out. */
    if (uDoll > 0.5) size = 0.1 * smoothstep(0.0, 0.25, ph) * (1.0 - smoothstep(0.5, 1.0, ph)) * (0.7 + 0.5 * aSeed.z) * mix(uSteam, 1.0, smoke);
    p += RT3 * (position.x * size * 2.0) + UP3 * (position.y * size * 2.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    float a = smoothstep(0.0, 0.12, ph) * pow(1.0 - ph, 1.4);
    a = mix(a * mix(uSteam * 0.34, 0.15, smoke), 0.86 * step(0.012, size), uDoll);
    if (up < 0.97 || a < 0.004 || overRoom(p) > 0.5) { ${OFF} } // nor over the room you are in
    vec3 lit = litAt(c.xz) * (c.y < 0.05 ? 1.0 : 0.25);
    vec3 base = mix(vec3(0.82, 0.86, 0.92), vec3(0.5, 0.49, 0.49), smoke) * mix(1.0, 0.3, uNight) * mix(vec3(1.0), vec3(0.8, 0.86, 1.25), uNight);
    vCol = vec4(base + lit * 0.5 * (1.0 - ph), a);
    vP = vec3(aSeed.x * 7.0 + ph * 0.25, smoke, aSeed.y * 5.0);
  }`;
const PUFF_F = /* glsl */ `
  varying vec2 vUv; varying vec4 vCol; varying vec3 vP;
  ${FCOMMON}
  void main() {
    if (vP.y > 1.5) {
      vec2 q = abs(vUv);
      float a = step(max(q.x, q.y), 0.92) * (0.35 + 0.65 * step(0.5, fract(vUv.x * 3.0 + 0.25)));
      gl_FragColor = vec4(outc(vec3(0.02, 0.022, 0.028)) * a * vCol.a, a * vCol.a);
      return;
    }
    float r = length(vUv);
    if (uDoll > 0.5) { float d2 = 1.0 - smoothstep(0.9, 1.0, r), a2 = d2 * vCol.a; if (a2 < 0.01) discard; gl_FragColor = vec4(outc(vCol.rgb * mix(1.0, 0.8, uNight) * clay(vUv)) * a2, a2); return; }
    float n = texture2D(uNoise, vUv * 0.16 + vec2(vP.x, vP.z)).r;
    float s = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.7);
    float a = s * vCol.a;
    gl_FragColor = vec4(outc(vCol.rgb) * a, a);
  }`;

// Smoke bomb cloud (decision 175): billowing puffs in up to three clouds. Per instance: aPuff = offset in the
// cloud (x, z in cloud radii), height (storeys-ish), size (cloud radii); aRoll = spin, phase, tone, slot.
// Each cloud is drawn twice, the half away from the camera before the people (renderOrder 2.5) and the near half
// after them (3.5), so someone standing in the smoke is wrapped in it rather than painted over.
const SMOKE_V = /* glsl */ `
  attribute vec4 aPuff; attribute vec4 aRoll; varying vec2 vUv; varying vec4 vCol; varying vec3 vP; varying vec3 vRim;
  uniform vec4 uSmk[${SMOKE.max}]; uniform vec4 uSmkB[${SMOKE.max}]; uniform float uHalf; uniform float uCalm;
  ${COMMON}
  void main() {
    int slot = int(aRoll.w + 0.5);
    vec4 C = uSmk[0], B = uSmkB[0];
    ${Array.from({ length: SMOKE.max - 1 }, (_, i) => `if (slot == ${i + 1}) { C = uSmk[${i + 1}]; B = uSmkB[${i + 1}]; }`).join(' ')}
    vUv = position.xy * 2.0; vRim = vec3(0.0); vP = vec3(0.0);
    float k = C.w, spread = B.x, age = B.y, thin = 1.0 - min(1.0, k * 1.25);
    if (k < 0.003) { ${OFF} vCol = vec4(0.0); return; }
    float move = 1.0 - uCalm;
    // Turn the whole layout by the cloud's own angle so no two throws look alike.
    float ca = cos(B.z), sa = sin(B.z);
    vec2 off = mat2(ca, sa, -sa, ca) * aPuff.xy;
    float late = step(${(SMOKE.minutes / 2).toFixed(1)}, age) * thin;
    float expand = 1.0 + 0.35 * late;
    float ang = aRoll.y + uTime * aRoll.x * 1.6 * move;
    vec2 xz = C.xy + off * C.z * spread * expand + vec2(cos(ang), sin(ang)) * 0.1 * C.z * move;
    // Back half or front half of the cloud, as seen from the camera.
    float near = dot(xz - C.xy, FW);
    if ((near > 0.0) != (uHalf > 0.5)) { ${OFF} vCol = vec4(0.0); return; }
    float bob = sin(uTime * 0.9 + aRoll.y) * 0.035 * move;
    float y = (aPuff.z * 0.42 + 0.3 * thin) + bob;
    float size = aPuff.w * C.z * spread * (1.0 + 0.25 * thin) * 1.05;
    if (uDoll > 0.5) size *= (0.3 + 0.5 * aRoll.z) * smoothstep(0.0, 0.5, k);
    vec3 p = vec3(xz.x, y + size * 0.55, xz.y) + RT3 * (position.x * size * 2.0) + UP3 * (position.y * size * 2.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    // Neon noir: cool grey by day, blue-violet by night, lit from below by the lamps and signs it sits on.
    vec3 base = mix(vec3(0.5, 0.52, 0.58), vec3(0.2, 0.21, 0.32), uNight);
    vec3 lit = litAt(xz) * (0.9 - 0.4 * clamp(aPuff.z, 0.0, 1.0));
    vCol = vec4(base + lit * 0.55, k * (0.62 + 0.25 * aRoll.z));
    vRim = mix(vec3(0.0, 0.9, 1.0), vec3(1.0, 0.24, 0.94), step(0.5, aRoll.z)) * (0.1 + 0.35 * uNight);
    if (uDoll > 0.5) {
      /* Clay billows: solid behind you, see-through in front, so you always find yourself in there. */
      vCol = vec4(mix(vec3(0.56, 0.53, 0.62), vec3(0.4, 0.36, 0.56), uNight) * (0.62 + 0.5 * clamp(aPuff.z, 0.0, 1.0)) + lit * 0.4, k * mix(0.97, mix(0.8, 0.12, smoothstep(0.2, 0.6, aPuff.z)), uHalf));
    }
    vP = vec3(aRoll.z * 7.0 + uTime * 0.03 * move, aRoll.y, sign(aRoll.z - 0.5));
  }`;
const SMOKE_F = /* glsl */ `
  varying vec2 vUv; varying vec4 vCol; varying vec3 vP; varying vec3 vRim;
  ${FCOMMON}
  void main() {
    float r = length(vUv);
    if (uDoll > 0.5) {
      float d2 = 1.0 - smoothstep(0.93, 1.0, r), a2 = d2 * vCol.a; if (a2 < 0.01) discard;
      float cl = clay(vUv); vec3 c2 = vCol.rgb * mix(cl, cl * cl * cl * 1.05, 0.7 + 0.3 * uNight) * (1.0 - 0.42 * smoothstep(0.62, 1.0, r) * smoothstep(0.75, -0.4, vUv.y)) + vRim * 0.22 * smoothstep(0.72, 0.98, r) * smoothstep(0.0, 0.7, vUv.x * vP.z);
      gl_FragColor = vec4(outc(c2) * a2, a2); return;
    }
    float n = texture2D(uNoise, vUv * 0.22 + vP.xy).r, n2 = texture2D(uNoise, vUv * 0.5 - vP.yx).g;
    float edge = r + (n - 0.5) * 0.6 + (n2 - 0.5) * 0.25;
    float s = smoothstep(1.0, 0.2, edge);
    if (s < 0.004) discard;
    // Volume: lit from above, darker underneath, a coloured rim on one flank.
    float top = clamp(0.5 - vUv.y * 0.5, 0.0, 1.0);
    vec3 c = vCol.rgb * (0.58 + 0.7 * (1.0 - top)) + vCol.rgb * 0.4 * (n2 - 0.5);
    float rimK = smoothstep(0.35, 0.95, r) * smoothstep(0.0, 0.6, vUv.x * vP.z);
    float a = s * vCol.a;
    gl_FragColor = vec4(outc(c) * a + glow(vRim) * rimK * a, a);
  }`;

// Fountain: jet droplets (kind 0), ripples (1), foam ring where the water lands (2), shimmer on the basin (3).
const FOUNT_V = /* glsl */ `
  attribute vec4 aSeed; attribute vec3 aPos; varying vec2 vUv; varying vec4 vP; varying vec3 vTint;
  ${COMMON}
  void main() {
    float kind = aPos.z; vec2 c = aPos.xy;
    const float WY = ${(0.35 * FX_STOREY + 0.004).toFixed(4)}, JY = ${(0.9 * FX_STOREY).toFixed(4)};
    vec3 p; float a = 1.0; float ph = 0.0;
    vUv = position.xy * 2.0;
    if (kind < 0.5) {
      const float T = 0.86;
      float t0 = uTime / T + aSeed.x; ph = fract(t0);
      float t = ph * T;
      float ang = (aSeed.y + floor(t0) * 0.618) * 6.2832;
      float vr = 0.05 + 0.3 * aSeed.z * aSeed.z;
      float vy = 1.55 - 0.9 * aSeed.z * aSeed.z + 0.05 * sin(uTime * 5.0);
      float y = JY + vy * t - 2.1 * t * t;
      p = vec3(c.x + cos(ang) * vr * t, y, c.y + sin(ang) * vr * t);
      float size = 0.016 + 0.014 * aSeed.w;
      p += RT3 * (position.x * size * 2.0) + UP3 * (position.y * size * 2.6);
      a = step(WY, y) * 0.85;
    } else if (kind < 1.5) {
      ph = fract(uTime / 1.5 + aSeed.x);
      float size = 0.07 + 0.25 * ph;
      p = vec3(c.x + position.x * size * 2.0, WY, c.y + position.y * size * 2.0);
      a = (1.0 - ph) * 0.75;
    } else {
      p = vec3(c.x + position.x * 0.68, WY + (kind > 2.5 ? -0.001 : 0.001), c.y + position.y * 0.68);
      a = kind > 2.5 ? 0.6 : 0.8;
    }
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    vP = vec4(ph, kind, a, aSeed.y);
    vTint = mix(vec3(1.0), vec3(0.28, 0.33, 0.5), uNight) + litAt(c) * 0.6;
  }`;
const FOUNT_F = /* glsl */ `
  varying vec2 vUv; varying vec4 vP; varying vec3 vTint;
  ${FCOMMON}
  void main() {
    float r = length(vUv), kind = vP.y, s;
    vec3 col = vec3(0.9, 0.96, 1.0);
    if (kind < 0.5) { s = smoothstep(1.0, 0.2, r); }
    else if (kind < 1.5) { s = smoothstep(0.14, 0.0, abs(r - 0.85)); }
    else if (kind < 2.5) {
      float ang = atan(vUv.y, vUv.x);
      float n = texture2D(uNoise, vec2(ang * 0.16 + uTime * 0.02, uTime * 0.05)).r;
      float n2 = texture2D(uNoise, vUv * 0.3 + uTime * 0.03).g;
      s = smoothstep(0.2, 0.0, abs(r - 0.52 - (n - 0.5) * 0.2)) * (0.45 + 0.9 * n2);
      s += smoothstep(0.3, 0.1, r) * 0.7 * n2;
    } else {
      vec2 q = vUv * 5.0;
      float w = sin(q.x + sin(q.y * 1.3 + uTime * 1.3) * 1.2 + uTime * 0.6) * sin(q.y * 1.1 + sin(q.x * 1.2 - uTime) * 1.2);
      s = smoothstep(0.55, 1.0, abs(w)) * 0.7 * step(max(abs(vUv.x), abs(vUv.y)), 0.96);
      s += (1.0 - smoothstep(0.2, 1.0, r)) * 0.0;
      col = vec3(0.86, 0.97, 1.0);
    }
    // Foam and shimmer stay thin, so the water under them can mirror what stands behind it (water.ts).
    float a = clamp(s, 0.0, 1.0) * vP.z * (kind > 1.5 ? 0.45 : 1.0);
    gl_FragColor = vec4(outc(col * vTint) * a, a);
  }`;

// Footsteps: a small pool written from JS when someone takes a step. Dust puff when dry, splash ring when wet.
const STEP_V = /* glsl */ `
  attribute vec4 aStep; varying vec2 vUv; varying vec3 vP; varying vec3 vLit;
  ${COMMON}
  void main() {
    float wet = step(1.5, aStep.w), seed = fract(aStep.w);
    float age = (uTime - aStep.z) / mix(0.55, 0.5, wet);
    vUv = position.xy * 2.0;
    if (age < 0.0 || age > 1.0) { ${OFF} vP = vec3(0.0); vLit = vec3(0.0); return; }
    vec3 p;
    if (wet > 0.5) {
      float size = 0.05 + 0.15 * age;
      p = vec3(aStep.x + position.x * size * 2.0, 0.014, aStep.y + position.y * size * 2.0);
    } else {
      float size = 0.045 + 0.1 * age; if (uDoll > 0.5) size = 0.075 * sin(sqrt(age) * 3.1416);
      p = vec3(aStep.x + (seed - 0.5) * 0.08, 0.04 + 0.12 * age, aStep.y) + RT3 * (position.x * size * 2.0) + UP3 * (position.y * size * 2.0);
    }
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    vP = vec3(age, wet, seed);
    vLit = litAt(aStep.xy);
  }`;
const STEP_F = /* glsl */ `
  varying vec2 vUv; varying vec3 vP; varying vec3 vLit;
  ${FCOMMON}
  void main() {
    float r = length(vUv), k = 1.0 - vP.x;
    vec3 amb = mix(vec3(1.0), vec3(0.3, 0.34, 0.5), uNight) + vLit * 0.6;
    if (vP.y > 0.5) {
      float s = smoothstep(0.2, 0.0, abs(r - 0.8)) + smoothstep(0.4, 0.0, r) * smoothstep(0.4, 0.0, vP.x);
      float a = clamp(s, 0.0, 1.0) * k * 0.6;
      gl_FragColor = vec4(outc(vec3(0.9, 0.95, 1.0) * amb) * a, a);
    } else {
      if (uDoll > 0.5) { float a2 = (1.0 - smoothstep(0.88, 1.0, r)) * 0.9; if (a2 < 0.01) discard; gl_FragColor = vec4(outc(vec3(0.72, 0.64, 0.6) * amb * clay(vUv)) * a2, a2); return; }
      float s = smoothstep(1.0, 0.1, r);
      float a = s * k * k * 0.42;
      gl_FragColor = vec4(outc(vec3(0.74, 0.68, 0.56) * amb) * a, a);
    }
  }`;

// ---------------------------------------------------------------- module
const RAIN_N = 1300, RING_N = 260, MOTE_N = 90, STEP_N = 64, MAX_MOVERS = 96;
const PUFFS_PER = 5, DROPS_PER = 26;
/** Smoke bomb puffs per cloud (SMOKE.puffs at quality 1), never fewer than this on a slow phone. */
const SMOKE_MIN = 12;

type U = { [k: string]: THREE.IUniform };

function quad(instances: number, segX = 1, segY = 1) {
  const p = new THREE.PlaneGeometry(1, 1, segX, segY), g = new THREE.InstancedBufferGeometry();
  g.setIndex(p.getIndex()); g.setAttribute('position', p.getAttribute('position')); g.setAttribute('uv', p.getAttribute('uv'));
  g.instanceCount = instances;
  p.dispose();
  return g;
}
function seeds(n: number, rand: () => number) { const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = rand(); return a; }

export class Fx3D {
  /** Everything this module draws hangs under this group. */
  readonly group = new THREE.Group();
  /** The current wind (updated in update()); read it for foliage sway. */
  readonly wind: Wind = { x: 0.3, z: -0.2, strength: 0.36 };
  /** Overall brightness of the additive glows (shafts, glints, lit rain). Lower it if bloom makes them too strong. */
  gain = 1;
  /** Draw calls and instance counts of the last update(), for the debug overlay. */
  readonly stats = { calls: 0, particles: 0 };

  private scene: THREE.Scene;
  private u: U;
  private own: { [k: string]: THREE.IUniform } = {};
  private noise: THREE.DataTexture;
  private white: THREE.DataTexture;
  private lit: THREE.DataTexture | null = null;
  private hgt: THREE.DataTexture | null = null;
  private heights: Uint8Array = new Uint8Array(0);
  private CW = 1; private CH = 1; private key = '';
  private quality = 1;
  private drift = { x: 0, z: 0 };
  private fog = new THREE.Color();

  private rain: THREE.Mesh; private rings: THREE.Mesh; private haze: THREE.Mesh; private cloud: THREE.Mesh; private back: THREE.Mesh;
  private steps: THREE.Mesh; private stepAttr: THREE.InstancedBufferAttribute; private stepAt = 0; private stepI = 0;
  private acc = new Float32Array(MAX_MOVERS); private rand = lcg(7);
  private cones: THREE.Mesh | null = null; private pts: THREE.Points | null = null; private puffs: THREE.Mesh | null = null; private fount: THREE.Mesh | null = null;
  private nMotes = 0; private nPts = 0;
  private mats: THREE.ShaderMaterial[] = [];
  private mCone: THREE.ShaderMaterial; private mPts: THREE.ShaderMaterial; private mPuff: THREE.ShaderMaterial; private mFount: THREE.ShaderMaterial;
  private smokeBack: THREE.Mesh; private smokeFront: THREE.Mesh;
  private smk = Array.from({ length: SMOKE.max }, () => new THREE.Vector4()); private smkB = Array.from({ length: SMOKE.max }, () => new THREE.Vector4());

  /** `sight`: the renderer's uniforms for the close camera's dark (sight.ts), shared with the street. */
  constructor(scene: THREE.Scene, private sight: Record<string, THREE.IUniform> = {}) {
    this.scene = scene;
    this.group.name = 'fx3d';
    scene.add(this.group);
    const rand = lcg(12345);
    this.noise = this.makeNoise(rand);
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
    const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
    this.u = {
      uTime: { value: 0 }, uCam: { value: new THREE.Vector2() }, uBox: { value: new THREE.Vector4(8, 16, 0, 0) }, uPx: { value: new THREE.Vector2(0.005, 0.0025) }, uPt: { value: 1 },
      uNight: { value: 0 }, uWet: { value: 0 }, uLampK: { value: 0 }, uHaze: { value: 0 }, uDay: { value: 1 }, uGain: { value: 1 }, uRing: { value: 1 }, uDoll: { value: 0 },
      uWind: { value: new THREE.Vector2() }, uDrift: { value: new THREE.Vector2() }, uGrid: { value: new THREE.Vector2(1, 1) }, uTable: { value: 0 },
      uLit: { value: black }, uHgt: { value: black }, uNoise: { value: this.noise },
    };
    this.own = { uFogCol: { value: new THREE.Vector3() }, uCloud: { value: 0 }, uCone: { value: 0 }, uFac: { value: this.white }, uSteam: { value: 0 } };

    // Rain streaks.
    const rg = quad(RAIN_N); rg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(RAIN_N, rand), 4));
    this.rain = this.mesh(rg, this.mat(RAIN_V, RAIN_F), 7);
    // Splash rings and puddle ripples.
    const ng = quad(RING_N); ng.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(RING_N, rand), 4));
    this.rings = this.mesh(ng, this.mat(RING_V, RING_F), 2);
    // Haze layers.
    const hg = quad(2, 28, 56); hg.setAttribute('aLayer', new THREE.InstancedBufferAttribute(new Float32Array([0, 1]), 1));
    this.haze = this.mesh(hg, this.mat(HAZE_V, HAZE_F), 2);
    // Cloud shadows (multiply).
    const cm = this.mat(CLOUD_V, CLOUD_F);
    cm.depthTest = false; cm.premultipliedAlpha = false; cm.blending = THREE.CustomBlending;
    cm.blendSrc = THREE.ZeroFactor; cm.blendDst = THREE.SrcColorFactor; cm.blendSrcAlpha = THREE.ZeroFactor; cm.blendDstAlpha = THREE.OneFactor;
    this.cloud = this.mesh(quad(1), cm, 1);
    // Backdrop (opaque, drawn last of the opaque things so the district hides most of it before it is shaded).
    const bm = this.mat(BACK_V, BACK_F, 'vec3(-99.0)');
    bm.transparent = false; bm.depthWrite = true; bm.blending = THREE.NoBlending;
    this.back = this.mesh(quad(1), bm, 50);
    // Footsteps.
    const sg = quad(STEP_N);
    this.stepAttr = new THREE.InstancedBufferAttribute(new Float32Array(STEP_N * 4).fill(-1e6), 4); this.stepAttr.setUsage(THREE.DynamicDrawUsage);
    sg.setAttribute('aStep', this.stepAttr);
    this.steps = this.mesh(sg, this.mat(STEP_V, STEP_F), 2);
    this.steps.visible = false;
    // Smoke bomb clouds: puffs interleaved by slot (i % max) and scattered in the layout, so a lower instance
    // count thins every cloud evenly instead of dropping one.
    {
      const per = SMOKE.puffs, n = per * SMOKE.max, puff = new Float32Array(n * 4), roll = new Float32Array(n * 4);
      for (let slot = 0; slot < SMOKE.max; slot++) {
        const ps = smokePuffs(101 + slot * 37, per);
        for (let j = 0; j < per; j++) {
          const p = ps[(j * 11) % per], i = (j * SMOKE.max + slot) * 4;
          puff[i] = p.dx / SMOKE.r; puff[i + 1] = p.dy / SMOKE.r; puff[i + 2] = p.h; puff[i + 3] = p.size / SMOKE.r;
          roll[i] = p.spin; roll[i + 1] = p.phase; roll[i + 2] = p.tone; roll[i + 3] = slot;
        }
      }
      const g = quad(n);
      g.setAttribute('aPuff', new THREE.InstancedBufferAttribute(puff, 4));
      g.setAttribute('aRoll', new THREE.InstancedBufferAttribute(roll, 4));
      const own = { uSmk: { value: this.smk }, uSmkB: { value: this.smkB }, uCalm: { value: 0 } };
      const mk = (half: number) => { const m = this.mat(SMOKE_V, SMOKE_F); m.uniforms = { ...m.uniforms, ...own, uHalf: { value: half } }; return m; };
      this.smokeBack = this.mesh(g, mk(0), 2.5); this.smokeFront = this.mesh(g, mk(1), 3.5);
      this.smokeBack.visible = this.smokeFront.visible = false;
    }
    this.mCone = this.mat(CONE_V, CONE_F, 'vec3(aPos.x, 0.0, aPos.y)'); this.mPts = this.mat(PTS_V, PTS_F, 'aAnchor.w < 0.5 ? vec3(uEye.x, 0.0, uEye.y) : vec3(aAnchor.x, 0.0, aAnchor.z)'); this.mPuff = this.mat(PUFF_V, PUFF_F, 'vec3(aPos.x, 0.0, aPos.z)'); this.mFount = this.mat(FOUNT_V, FOUNT_F);
  }

  /** The renderer's "walls down" texture (one texel per cell, r = 1 when the building stands): smoke and roof steam hide with their building. Optional. */
  setWallsTexture(tex: THREE.Texture | null) { this.own.uFac.value = tex ?? this.white; }
  /** 0..1: scales particle counts (1 = the phone-sized default). */
  setQuality(q: number) { this.quality = Math.max(0, Math.min(1, q)); }
  setEnabled(on: boolean) { this.group.visible = on; }

  /** `at`: the ground point (GLSL, vertex) this thing stands at, so it goes dark with the street round it (sight.ts). */
  private mat(vertexShader: string, fragmentShader: string, at?: string) {
    if (at) {
      vertexShader = vertexShader.replace('void main() {', `${SIGHT_GLSL} varying float vDark;\n  void main() { vDark = sightLight(${at});`);
      fragmentShader = `varying float vDark;${fragmentShader.replace('void main() {', 'void body() {')}\n  void main() { body(); gl_FragColor.rgb *= vDark; }`;
    }
    const m = new THREE.ShaderMaterial({
      uniforms: { ...this.u, ...this.own, ...(at ? this.sight : {}) }, vertexShader, fragmentShader,
      transparent: true, depthWrite: false, depthTest: true, premultipliedAlpha: true,
      // Colour over colour, and the scene's alpha left alone: it carries the comic ink's surface numbers (post3d.ts INK).
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide,
    });
    this.mats.push(m);
    return m;
  }
  private mesh(g: THREE.BufferGeometry, m: THREE.ShaderMaterial, order: number) {
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false; o.renderOrder = order; o.matrixAutoUpdate = false; o.castShadow = o.receiveShadow = false;
    this.group.add(o);
    return o;
  }

  /** r, g: smooth tileable noise at two scales; b, a: white noise. 64 x 64. */
  private makeNoise(rand: () => number) {
    const N = 64, d = new Uint8Array(N * N * 4);
    const lat = (n: number) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rand(); return a; };
    const smooth = (a: Float32Array, n: number, x: number, y: number) => {
      const fx = (x / N) * n, fy = (y / N) * n, x0 = Math.floor(fx), y0 = Math.floor(fy);
      let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const v = (i: number, j: number) => a[(j % n) * n + (i % n)];
      return (v(x0, y0) * (1 - tx) + v(x0 + 1, y0) * tx) * (1 - ty) + (v(x0, y0 + 1) * (1 - tx) + v(x0 + 1, y0 + 1) * tx) * ty;
    };
    const a4 = lat(4), a8 = lat(8), a16 = lat(16), b8 = lat(8), b16 = lat(16);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = (y * N + x) * 4;
        d[i] = 255 * (smooth(a4, 4, x, y) * 0.5 + smooth(a8, 8, x, y) * 0.32 + smooth(a16, 16, x, y) * 0.18);
        d[i + 1] = 255 * (smooth(b8, 8, x, y) * 0.6 + smooth(b16, 16, x, y) * 0.4);
        d[i + 2] = 255 * rand(); d[i + 3] = 255 * rand();
      }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    return t;
  }

  private drop(o: THREE.Object3D | null) {
    if (!o) return;
    this.group.remove(o);
    (o as THREE.Mesh).geometry.dispose();
  }

  /** Call when the district changes (cheap to call again with the same key: it returns at once). */
  build(s: FxScene) {
    if (s.key === this.key) return;
    this.key = s.key;
    const CW = (this.CW = s.CW), CH = (this.CH = s.CH), rand = lcg(CW * 131 + CH * 17 + s.lamps.length);
    (this.u.uGrid.value as THREE.Vector2).set(CW, CH);
    this.u.uTable.value = s.table ? 1 : 0;
    this.lit?.dispose(); this.hgt?.dispose();
    this.drop(this.cones); this.drop(this.pts); this.drop(this.puffs); this.drop(this.fount);
    this.cones = this.pts = this.puffs = this.fount = null;
    this.stepAttr.array.fill(-1e6); this.stepAttr.needsUpdate = true; this.acc.fill(0);

    // Heights (one texel per cell).
    this.heights = new Uint8Array(CW * CH);
    if (s.heights) for (let i = 0; i < CW * CH; i++) this.heights[i] = Math.min(255, s.heights[i] || 0);
    this.hgt = new THREE.DataTexture(this.heights as unknown as BufferSource, CW, CH, THREE.RedFormat);
    this.hgt.magFilter = this.hgt.minFilter = THREE.NearestFilter; this.hgt.needsUpdate = true;
    this.u.uHgt.value = this.hgt;

    // Light map of lamps and neon on the ground, 3 texels per cell, stored at half strength.
    const R = 3, LW = CW * R, LH = CH * R, acc = new Float32Array(LW * LH * 3);
    const splat = (x: number, y: number, r: number, g: number, b: number, d0: number, d1: number, h: number) => {
      const x0 = Math.max(0, Math.floor((x - d1) * R)), x1 = Math.min(LW - 1, Math.ceil((x + d1) * R));
      const y0 = Math.max(0, Math.floor((y - d1) * R)), y1 = Math.min(LH - 1, Math.ceil((y + d1) * R));
      for (let j = y0; j <= y1; j++)
        for (let i = x0; i <= x1; i++) {
          const dx = (i + 0.5) / R - x, dy = (j + 0.5) / R - y, d = Math.sqrt(dx * dx + dy * dy + h * h);
          let t = (d - d0) / (d1 - d0); t = t < 0 ? 0 : t > 1 ? 1 : t; t = 1 - t * t * (3 - 2 * t);
          const k = t * t, o = (j * LW + i) * 3;
          acc[o] += r * k; acc[o + 1] += g * k; acc[o + 2] += b * k;
        }
    };
    for (const l of s.lamps) splat(l.x, l.y, 1, 0.62, 0.28, 0.2, 2.8, 0.5);
    const c = new THREE.Color();
    for (const n of s.neon) { c.set(n.color); splat(n.x, n.y, c.r * 0.8, c.g * 0.8, c.b * 0.8, 0.1, 2.2, 0.3); }
    const ld = new Uint8Array(LW * LH * 4);
    for (let i = 0; i < LW * LH; i++) { ld[i * 4] = Math.min(255, acc[i * 3] * 127.5); ld[i * 4 + 1] = Math.min(255, acc[i * 3 + 1] * 127.5); ld[i * 4 + 2] = Math.min(255, acc[i * 3 + 2] * 127.5); ld[i * 4 + 3] = 255; }
    // Alpha: how far a ground point is from the nearest wall (0 at a wall, 1 from 0.45 cells out), so haze thins out before it touches one.
    const hs = this.heights;
    for (let j = 0; j < LH; j++)
      for (let i = 0; i < LW; i++) {
        const px = (i + 0.5) / R, py = (j + 0.5) / R, cx = Math.floor(px), cy = Math.floor(py);
        let d = 1;
        for (let b = cy - 1; b <= cy + 1; b++)
          for (let a = cx - 1; a <= cx + 1; a++) {
            if (a < 0 || b < 0 || a >= CW || b >= CH || !hs[b * CW + a]) continue;
            const dx = Math.max(a - px, 0, px - a - 1), dy = Math.max(b - py, 0, py - b - 1);
            d = Math.min(d, Math.sqrt(dx * dx + dy * dy));
          }
        let t = Math.min(1, d / 0.45); t = t * t * (3 - 2 * t);
        ld[(j * LW + i) * 4 + 3] = 255 * t;
      }
    this.lit = new THREE.DataTexture(ld, LW, LH, THREE.RGBAFormat);
    this.lit.magFilter = this.lit.minFilter = THREE.LinearFilter; this.lit.generateMipmaps = false; this.lit.needsUpdate = true;
    this.u.uLit.value = this.lit;

    // Lamp shafts.
    if (s.lamps.length) {
      const g = quad(s.lamps.length), a = new Float32Array(s.lamps.length * 3);
      s.lamps.forEach((l, i) => { a[i * 3] = l.x; a[i * 3 + 1] = l.y; a[i * 3 + 2] = rand(); });
      g.setAttribute('aPos', new THREE.InstancedBufferAttribute(a, 3));
      this.cones = this.mesh(g, this.mCone, 5);
    }

    // Points: motes, moths, neon glints.
    {
      const moths = Math.min(120, s.lamps.length * 3), glints = Math.min(128, s.neon.length * 2), n = MOTE_N + moths + glints;
      const seed = seeds(n, rand), anchor = new Float32Array(n * 4), colr = new Float32Array(n * 3);
      for (let i = 0; i < moths; i++) { const l = s.lamps[i % s.lamps.length], o = (MOTE_N + i) * 4; anchor[o] = l.x; anchor[o + 1] = LAMP_H + 0.02; anchor[o + 2] = l.y; anchor[o + 3] = 1; }
      for (let i = 0; i < glints; i++) {
        const e = s.neon[i % s.neon.length], k = MOTE_N + moths + i, o = k * 4;
        c.set(e.color);
        anchor[o] = e.x; anchor[o + 1] = 0.5; anchor[o + 2] = e.y; anchor[o + 3] = 2;
        colr[k * 3] = c.r; colr[k * 3 + 1] = c.g; colr[k * 3 + 2] = c.b;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
      g.setAttribute('aAnchor', new THREE.BufferAttribute(anchor, 4));
      g.setAttribute('aCol', new THREE.BufferAttribute(colr, 3));
      const p = new THREE.Points(g, this.mPts);
      p.frustumCulled = false; p.renderOrder = 6; p.matrixAutoUpdate = false;
      this.group.add(p);
      this.pts = p; this.nMotes = MOTE_N; this.nPts = n;
    }

    // Steam and smoke.
    {
      const vents = (s.vents ?? []).slice(0, 48), chim = s.chimneys.slice(0, 48), grates = vents.filter((v) => !v.z);
      const n = (vents.length + chim.length) * PUFFS_PER + grates.length;
      if (n) {
        const g = quad(n), pos = new Float32Array(n * 4);
        let k = 0;
        for (const gr of grates) { pos[k * 4] = gr.x; pos[k * 4 + 1] = 0; pos[k * 4 + 2] = gr.y; pos[k * 4 + 3] = 2; k++; }
        for (const v of vents) for (let i = 0; i < PUFFS_PER; i++, k++) { pos[k * 4] = v.x; pos[k * 4 + 1] = v.z ?? 0; pos[k * 4 + 2] = v.y; pos[k * 4 + 3] = 0; }
        for (const v of chim) for (let i = 0; i < PUFFS_PER; i++, k++) { pos[k * 4] = v.x; pos[k * 4 + 1] = v.z; pos[k * 4 + 2] = v.y; pos[k * 4 + 3] = 1; }
        g.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 4));
        g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(n, rand), 4));
        this.puffs = this.mesh(g, this.mPuff, 4);
      }
    }

    // Fountains.
    if (s.fountains.length) {
      const per = DROPS_PER + 5, n = s.fountains.length * per, g = quad(n), pos = new Float32Array(n * 3), sd = seeds(n, rand);
      let k = 0;
      for (const f of s.fountains) {
        const put = (kind: number, ph?: number) => { pos[k * 3] = f.x; pos[k * 3 + 1] = f.y; pos[k * 3 + 2] = kind; if (ph !== undefined) sd[k * 4] = ph; k++; };
        put(3); put(2); put(1, 0); put(1, 1 / 3); put(1, 2 / 3);
        for (let i = 0; i < DROPS_PER; i++) put(0, (i + rand() * 0.6) / DROPS_PER);
      }
      g.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 3));
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd, 4));
      this.fount = this.mesh(g, this.mFount, 4);
    }
  }

  /** Call once per frame before the scene is rendered. Allocates nothing. */
  update(f: FxFrame) {
    if (!this.group.visible) { this.stats.calls = this.stats.particles = 0; return; }
    const u = this.u, o = this.own, dt = Math.min(0.1, Math.max(0, f.dt / 1000));
    const k = Math.max(0, Math.min(1, f.nightK)), wet = Math.max(0, Math.min(1, f.wet)), q = this.quality;
    const day = 1 - k, dusk = 4 * k * (1 - k), lampK = f.blackout ? 0 : k;
    const time = (f.now / 1000) % 3600;
    u.uTime.value = time;
    // Wind.
    windAt(f.now, wet, this.wind);
    if (f.wind !== undefined && this.wind.strength > 1e-4) { const sc = f.wind / this.wind.strength; this.wind.x *= sc; this.wind.z *= sc; this.wind.strength = f.wind; }
    (u.uWind.value as THREE.Vector2).set(this.wind.x, this.wind.z);
    this.drift.x = (this.drift.x + this.wind.x * dt) % 256; this.drift.z = (this.drift.z + this.wind.z * dt) % 256;
    (u.uDrift.value as THREE.Vector2).set(this.drift.x, this.drift.z);
    // The part of the ground the camera sees, in screen-right / toward-camera axes.
    const s = f.tw / Math.SQRT2, cy = f.cy ?? f.h / 2;
    const A = Math.ceil(f.w / 2 / s + 1), B = Math.ceil(f.h / s + 1), b0 = (f.h - 2 * cy) / s;
    (u.uBox.value as THREE.Vector4).set(A, B, b0, 0);
    (u.uCam.value as THREE.Vector2).set(f.camX, f.camY);
    (u.uPx.value as THREE.Vector2).set(2 / f.w, 2 / f.h);
    u.uPt.value = Math.min(1.5, Math.max(0.6, f.tw / 64)) * f.dpr;
    u.uNight.value = k; u.uWet.value = wet; u.uLampK.value = lampK; u.uDay.value = day; u.uGain.value = this.gain;
    // Haze: thin at night and dusk, thicker in rain, none on a clear day.
    const haze = Math.min(1, 0.5 * k + 0.3 * dusk + 0.75 * wet);
    u.uHaze.value = f.clear ? haze * 0.12 : haze; u.uRing.value = f.clear ? 0.8 : 1; u.uDoll.value = f.clear ? 1 : 0;
    const fc = this.fog.setRGB(0.5, 0.54, 0.6).lerp(TMP.setRGB(0.1, 0.12, 0.3), k).lerp(TMP.setRGB(0.5, 0.3, 0.3), dusk * 0.5);
    (o.uFogCol.value as THREE.Vector3).set(fc.r, fc.g, fc.b);
    o.uCloud.value = 0.0 * day * (1 - wet); // the world shader already draws cloud shadows; this layer stays off to avoid doubling
    o.uCone.value = lampK * (0.2 + 0.3 * haze + 0.25 * wet);
    o.uSteam.value = 0.1 + 0.9 * k;

    let calls = 1, parts = 0;
    const show = (m: THREE.Object3D | null, on: boolean) => { if (m) { m.visible = on; if (on) calls++; } return on; };
    if (show(this.rain, wet > 0.02)) { const n = Math.max(1, Math.round(RAIN_N * q * (0.25 + 0.75 * wet))); (this.rain.geometry as THREE.InstancedBufferGeometry).instanceCount = n; parts += n; }
    if (show(this.rings, wet > 0.02)) { const n = Math.max(1, Math.round(RING_N * q * (0.3 + 0.7 * wet))); (this.rings.geometry as THREE.InstancedBufferGeometry).instanceCount = n; parts += n; }
    if (show(this.haze, haze > 0.03)) (this.haze.geometry as THREE.InstancedBufferGeometry).instanceCount = q < 0.5 ? 1 : 2;
    show(this.cloud, (o.uCloud.value as number) > 0.03);
    show(this.cones, (o.uCone.value as number) > 0.01);
    if (this.pts) {
      // Motes come first in the buffer, so by night the draw range skips them and by day it stops after them.
      const motes = day * (1 - wet) > 0.03, others = lampK > 0.03 && this.nPts > this.nMotes;
      const start = motes ? 0 : this.nMotes, end = others ? this.nPts : Math.round(this.nMotes * Math.max(0.3, q));
      this.pts.geometry.setDrawRange(start, Math.max(0, end - start));
      if (show(this.pts, (motes || others) && end > start)) parts += end - start;
    }
    if (show(this.puffs, true) && this.puffs) parts += (this.puffs.geometry as THREE.InstancedBufferGeometry).instanceCount;
    if (show(this.fount, true) && this.fount) parts += (this.fount.geometry as THREE.InstancedBufferGeometry).instanceCount;

    // Footsteps: every step (half a stride, gait.ts) leaves a puff (dry) or a splash ring (wet, outdoors).
    const mv = f.movers;
    let live = time - this.stepAt < 0.7 && time >= this.stepAt;
    if (mv) {
      const n = Math.min(mv.length, MAX_MOVERS), arr = this.stepAttr.array as Float32Array;
      let wrote = false;
      for (let i = 0; i < n; i++) {
        const m = mv[i];
        if (m.speed < 0.15) { this.acc[i] = 0.3; continue; }
        this.acc[i] += m.speed * dt;
        if (this.acc[i] < strideAt(m.speed * SCALE, 1) / 2 / SCALE) continue;
        this.acc[i] = 0;
        const dx = m.x - f.camX, dz = m.y - f.camY, a = (dx - dz) * 0.70711, b = (dx + dz) * 0.70711 - b0;
        if (a < -A || a > A || b < -B || b > B) continue;
        const cx = Math.floor(m.x), cz = Math.floor(m.y), inside = cx < 0 || cz < 0 || cx >= this.CW || cz >= this.CH || this.heights[cz * this.CW + cx] > 0;
        const isWet = wet > 0.25 && !inside;
        if (inside && wet <= 0.25 && k > 0.5) continue; // no dust clouds indoors at night: keep rooms clean
        const j = (this.stepI = (this.stepI + 1) % STEP_N) * 4;
        arr[j] = m.x + (this.rand() - 0.5) * 0.08; arr[j + 1] = m.y + (this.rand() - 0.5) * 0.08; arr[j + 2] = time; arr[j + 3] = (isWet ? 2 : 0) + this.rand() * 0.98;
        wrote = true;
      }
      if (wrote) { this.stepAttr.needsUpdate = true; this.stepAt = time; live = true; }
    }
    if (show(this.steps, live)) parts += STEP_N;
    // Smoke bomb clouds.
    const sm = f.smoke ?? [];
    for (let i = 0; i < SMOKE.max; i++) { this.smk[i].set(0, 0, 0, 0); this.smkB[i].set(1, 0, 0, 0); }
    for (const c of sm) { this.smk[c.slot].set(c.x, c.y, c.r, c.k); this.smkB[c.slot].set(c.spread, c.age, (c.seed % 628) / 100, 0); }
    const smokeOn = sm.length > 0;
    for (const m of [this.smokeBack, this.smokeFront]) (m.material as THREE.ShaderMaterial).uniforms.uCalm.value = f.calm ? 1 : 0;
    if (smokeOn) {
      const per = Math.max(SMOKE_MIN, Math.round(SMOKE.puffs * q));
      (this.smokeBack.geometry as THREE.InstancedBufferGeometry).instanceCount = per * SMOKE.max;
      parts += per * sm.length;
    }
    show(this.smokeBack, smokeOn); show(this.smokeFront, smokeOn);
    this.stats.calls = calls; this.stats.particles = parts;
  }

  dispose() {
    this.scene.remove(this.group);
    for (const c of [...this.group.children]) (c as THREE.Mesh).geometry.dispose();
    this.group.clear();
    for (const m of this.mats) m.dispose();
    this.mats.length = 0;
    this.noise.dispose(); this.white.dispose(); this.lit?.dispose(); this.hgt?.dispose();
    this.cones = this.pts = this.puffs = this.fount = null;
    this.key = '';
  }
}
const TMP = new THREE.Color();
