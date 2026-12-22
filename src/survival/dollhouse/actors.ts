// Everything that moves in the dollhouse look: people and vans. Each kind is one instanced mesh whose vertices know their bone
// and palette slot; a small float texture holds every actor's bone matrices and colours for the frame. So a kind costs one draw
// call however many are in view, and posing one actor is ~15 matrices of arithmetic on the CPU (no canvas, no sprite upload).
import * as THREE from 'three';
import { Clay } from './clay';
import { B, BONES, JOINT, SLOT, SLOTS, citizenMesh, jacketMesh, hackerMesh, skirtMesh, hunterMesh } from './people';
import { VAN_BONES, vanMesh } from './van';
import { PAL } from './look';
import { NEON, blend } from '../neon';
import { HAIR, SKIN } from '../paint';
import { HACKERS, HUNTER_KITS, citizenOf, hackerOf, hunterKitOf } from '../cast';
import { BX, BY, DROP, FF, FX, FY, HIPX, HX, HY, LEAN, LIE, LIFT, PROPK, SQ, WL, WU } from '../pose';
import type { Anim, Look } from '../figure';
import type { Appearance } from '../meta';

/** One person this frame, as render.ts places them (the same options the 2D figure takes). */
export type Person = { x: number; y: number; z?: number; look: Look; a: Anim; seed: number; o: { app?: Appearance; hood?: string; nemesis?: boolean; alpha?: number; big?: boolean; /** You: what stands in front of you shows you through it. */ me?: boolean; lying?: boolean; pose?: Float32Array | null; rim?: number;
  /** A projection of them in this colour, not the person: scan lines, no shadow (the decoy, the ping's suspect, tapped radios). `x`: shows through walls. */ holo?: { c: string; x?: boolean };
  /** A lit contour in this colour: whatever the action button would talk to, or who counts as your crowd. */ pick?: { c: string; k: number } } };
/** One van: centre and heading in cells, its paint, how solid it is, how far it has rolled, and its lamps. */
export type Van = { x: number; y: number; dir: number; body: string; stripe: string; alpha: number; lamp: number; hazard: boolean; seed: number };

/** Ordinary clothes: today's colours with the shout taken out, so you and the hunters stay the brightest people in the street. */
const quiet = new Map<string, string>();
const calm = (h: string) => { let q = quiet.get(h); if (!q) { const c = new THREE.Color(h), o = { h: 0, s: 0, l: 0 }; c.getHSL(o, THREE.SRGBColorSpace); const cool = o.h > 0.42 && o.h < 0.86; q = `#${c.setHSL(o.h > 0.15 && o.h < 0.3 ? 0.22 : o.h, o.s * (cool ? 0.36 : 0.46), Math.min(0.72, Math.max(0.3, o.l)), THREE.SRGBColorSpace).getHexString()}`; quiet.set(h, q); } return q; };
/** World size of one figure unit (render3d.ts heads(): 0.0135 / KY), and of one storey. */
const U = 0.0135 / 0.61237, SH = 0.2 / 0.61237;
export const KINDS = ['hacker', 'hunter', 'citizen', 'jacket', 'skirt', 'van'] as const;
/** Scarves, caps and bags of ordinary people: warm colours only, so violet and cyan stay yours. */
const WARM = ['#b96a42', '#c39248', '#a8584a', '#e8d9c0', '#86a070', '#c4929c'];
/** Hair: black keeps a plum sheen so its shape shows, and loud reds settle down. */
const tress = (h: string) => (h === '#111111' ? '#3b3046' : h === '#c2452b' ? '#a34f37' : h);
type Kind = (typeof KINDS)[number];
/** People whose outline shows through whatever covers them: you, and any hunter you can already see. */
const SEEN = ['hacker', 'hunter'] as const;
const ROWS = 96, TEX_W = BONES * 3 + SLOTS + 2;

type Mem = { x: number; y: number; yaw: number; at: number; still: number };
const mem = new WeakMap<Anim, Mem>();
const turn = (from: number, to: number, k: number) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + d * k; };

const V = `
  attribute vec3 color; attribute vec3 aGlow; attribute vec2 aMat; attribute float aBone; attribute float aSlot; attribute float aRow;
  uniform sampler2D uBones; uniform vec3 uSky; uniform vec3 uGnd; uniform vec3 uSun; uniform vec3 uBounce; uniform vec3 uSunDir; uniform sampler2D uMask;
  varying vec3 vCol; varying vec3 vEmis; varying vec3 vN; varying vec3 vAmb; varying vec3 vRim; varying vec3 vSun; varying float vGloss; varying float vFade; varying float vClip; varying float vHolo; varying vec3 vTone;`;

export class Actors {
  readonly group = new THREE.Group();
  private data = new Float32Array(ROWS * TEX_W * 4);
  private tex = new THREE.DataTexture(this.data, TEX_W, ROWS, THREE.RGBAFormat, THREE.FloatType);
  private meshes: Record<Kind, THREE.Mesh>;
  private rows: Record<Kind, THREE.InstancedBufferAttribute>;
  private lines: THREE.Mesh[] = [];
  /** The lit contour of whoever is picked out, per kind. */
  private picks = {} as Record<Exclude<Kind, 'van'>, { mesh: THREE.Mesh; rows: THREE.InstancedBufferAttribute; n: number }>;
  private xray: { mesh: THREE.Mesh; rows: THREE.InstancedBufferAttribute }[] = [];
  /** Soft discs on the ground: red light at each hunter's feet, plum shade under each van (negative strength). x, y, z, strength; cos, sin, half length, half width. */
  private pool: THREE.Mesh; private pools = new THREE.InstancedBufferAttribute(new Float32Array(48 * 4), 4); private dims = new THREE.InstancedBufferAttribute(new Float32Array(48 * 4), 4);
  /** Triangles in each model (for the manifest). */
  readonly tris: Record<Kind, number>;
  private M = Array.from({ length: BONES }, () => new THREE.Matrix4()); private root = new THREE.Matrix4(); private t = new THREE.Matrix4(); private c = new THREE.Color();
  private J = { jx: 0, jy: 0, x: 0, y: 0, a1: 0, a2: 0 };

  /** `U`: the renderer's shared light uniforms; `city`: its GLSL for lamp and neon light. */
  constructor(uniforms: Record<string, THREE.IUniform>, city: string) {
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true;
    // `uGrow` pushes the body out along its normals: 0 for the body itself, a little for the contour.
    const vert = `${V} ${city} uniform float uGrow; ${city.includes('uTime') ? '' : 'uniform float uTime;'}
        vec4 row(float i) { return texelFetch(uBones, ivec2(int(i + 0.5), int(aRow + 0.5)), 0); }
        void main() {
          float b = aBone * 3.0; vec4 r0 = row(b), r1 = row(b + 1.0), r2 = row(b + 2.0), p = vec4(position, 1.0);
          vec3 wp = vec3(dot(r0, p), dot(r1, p), dot(r2, p));
          // Bones only turn and scale evenly, so the same rows turn the normal.
          vN = normalize(vec3(dot(r0.xyz, normal), dot(r1.xyz, normal), dot(r2.xyz, normal)));
          float P0 = ${(BONES * 3).toFixed(1)};
          vec4 misc = row(P0 + ${SLOTS.toFixed(1)}), foot = row(P0 + ${(SLOTS + 1).toFixed(1)});
          vec3 tint = aSlot > 0.5 ? row(P0 + aSlot).rgb : vec3(1.0);
          vCol = color * tint;
          vec3 rimC = row(P0 + ${SLOT.rim.toFixed(1)}).rgb;
          float sh = texture2D(uMask, foot.xz / uGrid).r;
          vec3 city = min(cityLight(wp, vN), vec3(0.9)) * (1.0 - 0.6 * min(misc.w, 1.0));
          vAmb = mix(uGnd, uSky, vN.y * 0.5 + 0.5) + uBounce * ((1.0 - abs(vN.y)) / (1.0 + (wp.y - foot.y) * 1.4)) + city + vec3(0.36, 0.33, 0.42) * (uNight * (1.0 + 0.7 * misc.w));
          vSun = uSun * (0.35 + 0.65 * sh);
          wp += vN * uGrow * (0.7 + 0.5 * uNight); vHolo = foot.w; vTone = rimC;
          // A projection slips sideways in bands, like a bad signal.
          if (foot.w > 0.5) { float b2 = floor(wp.y * 14.0), t2 = floor(uTime * 9.0), h2 = fract(sin(b2 * 12.99 + t2 * 78.23) * 43758.5); wp += vec3(0.70711, 0.0, -0.70711) * (h2 > 0.88 ? (h2 - 0.94) * 0.9 : 0.0); }
          vRim = rimC * (0.12 + 0.5 * uNight) + uSky * 0.22 + city * 0.4;
          vEmis = aGlow * tint * (0.6 + 0.75 * uNight) * misc.y;
          vGloss = aMat.x; vFade = misc.x; vClip = wp.y - misc.z;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`;
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uBones: { value: this.tex }, uGrow: { value: 0 } },
      vertexShader: vert,
      // Soft clay: wrapped key light, sky and ground fill, a coloured rim on the edges turned from the camera, one broad highlight.
      fragmentShader: `uniform vec3 uSunDir; uniform float uTime; varying float vHolo; varying vec3 vTone; varying vec3 vCol; varying vec3 vEmis; varying vec3 vN; varying vec3 vAmb; varying vec3 vRim; varying vec3 vSun; varying float vGloss; varying float vFade; varying float vClip;
        float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
        float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
        void main() {
          if (vClip < 0.0 || vFade <= bayer4(gl_FragCoord.xy)) discard;
          vec3 n = normalize(vN); const vec3 E = vec3(0.61237, 0.5, 0.61237);
          float nl = dot(n, uSunDir), key = smoothstep(-0.5, 0.95, nl);
          float f = 1.0 - max(dot(n, E), 0.0), rim = smoothstep(0.55, 0.95, f) * (0.45 + 0.55 * smoothstep(-0.2, 0.6, n.y));
          float spec = pow(max(dot(reflect(-E, n), uSunDir), 0.0), 12.0) * (0.12 + vGloss);
          vec3 c = vCol * (vAmb + vSun * key) + vRim * rim + vSun * spec + vec3(0.12, 0.14, 0.2) * (vGloss * f * 0.5) + vEmis;
          if (vHolo > 0.5) { float l = fract(vClip * 9.0 - uTime * 0.7), lum = dot(vCol, vec3(0.3, 0.55, 0.15)); c = vTone * (0.1 + 0.75 * lum * (0.6 + key) + 1.25 * smoothstep(0.45, 0.95, f)) * (0.82 + 0.4 * smoothstep(0.75, 1.0, l)) + vTone * vEmis.g; }
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const src: Record<Kind, Clay> = { hacker: hackerMesh(), hunter: hunterMesh(), citizen: citizenMesh(), jacket: jacketMesh(), skirt: skirtMesh(), van: vanMesh() };
    this.meshes = {} as Record<Kind, THREE.Mesh>; this.rows = {} as Record<Kind, THREE.InstancedBufferAttribute>; this.tris = {} as Record<Kind, number>;
    for (const k of KINDS) {
      const s = src[k], g = new THREE.InstancedBufferGeometry(), f = (n: string, a: number[], w: number) => g.setAttribute(n, new THREE.BufferAttribute(Float32Array.from(a), w));
      f('position', s.pos, 3); f('normal', s.nor, 3); f('color', s.col, 3); f('aGlow', s.glow, 3); f('aMat', s.mat, 2); f('aBone', s.bone, 1); f('aSlot', s.slot, 1); g.setIndex(s.idx);
      const r = new THREE.InstancedBufferAttribute(new Float32Array(ROWS), 1); r.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', r); g.instanceCount = 0;
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; this.group.add(m);
      this.meshes[k] = m; this.rows[k] = r; this.tris[k] = s.tris; m.renderOrder = 6;
    }
    // The same bodies again, only where something stands in front of them: solid, a little dimmed, with a lit contour.
    const ghost = new THREE.ShaderMaterial({
      uniforms: mat.uniforms, vertexShader: mat.vertexShader, depthWrite: false, depthFunc: THREE.GreaterDepth, side: THREE.FrontSide,
      fragmentShader: `varying vec3 vCol; varying vec3 vEmis; varying vec3 vN; varying vec3 vAmb; varying vec3 vRim; varying vec3 vSun; varying float vGloss; varying float vFade; varying float vClip; uniform float uNight;
        void main() {
          if (vClip < 0.0 || vFade < 0.5) discard;
          float f = 1.0 - max(dot(normalize(vN), vec3(0.61237, 0.5, 0.61237)), 0.0);
          gl_FragColor = vec4(vCol * (0.35 + 0.5 * vAmb) + vRim * (0.1 + 2.2 * smoothstep(0.72, 0.9, f)) + vEmis * 0.8, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    for (const k of SEEN) {
      const g = new THREE.InstancedBufferGeometry(), from = this.meshes[k].geometry; g.setIndex(from.index);
      for (const n of Object.keys(from.attributes)) if (n !== 'aRow') g.setAttribute(n, from.attributes[n]);
      const rows = new THREE.InstancedBufferAttribute(new Float32Array(ROWS), 1); rows.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', rows); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, ghost); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 5; this.group.add(mesh); this.xray.push({ mesh, rows });
    }
    // One clean contour round you and the hunters: the body grown along its normals, drawn first and never into the depth buffer, so
    // the body covers everything but the edge.
    const rimMat = new THREE.ShaderMaterial({
      uniforms: { ...mat.uniforms, uGrow: { value: 0.0085 } }, side: THREE.BackSide, depthWrite: false,
      vertexShader: vert,
      fragmentShader: `varying vec3 vCol; varying vec3 vEmis; varying vec3 vN; varying vec3 vAmb; varying vec3 vRim; varying vec3 vSun; varying float vGloss; varying float vFade; varying float vClip; uniform vec3 uTone; uniform float uNight;
        void main() { if (vClip < 0.0 || vFade < 0.5) discard; gl_FragColor = vec4(uTone * (0.55 + 0.45 * uNight), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    for (const [i, k] of SEEN.entries()) {
      const m = rimMat.clone(); m.uniforms = { ...rimMat.uniforms, uTone: { value: new THREE.Color(i ? NEON.danger : '#2ee6ff') } };
      const mesh = new THREE.Mesh(this.xray[i].mesh.geometry, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 4; this.group.add(mesh); this.lines.push(mesh);
    }
    const pickMat = new THREE.ShaderMaterial({
      uniforms: { ...mat.uniforms, uGrow: { value: 0.017 } }, side: THREE.BackSide, depthWrite: false, vertexShader: vert,
      fragmentShader: `varying float vClip; varying vec3 vTone; void main() { if (vClip < 0.0) discard; gl_FragColor = vec4(vTone, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    for (const k of KINDS) if (k !== 'van') {
      const g = new THREE.InstancedBufferGeometry(), from = this.meshes[k].geometry; g.setIndex(from.index);
      for (const n of Object.keys(from.attributes)) if (n !== 'aRow') g.setAttribute(n, from.attributes[n]);
      const rows = new THREE.InstancedBufferAttribute(new Float32Array(ROWS), 1); rows.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', rows); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, pickMat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 4; this.group.add(mesh); this.picks[k] = { mesh, rows, n: 0 };
    }
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.setAttribute('aAt', this.pools); q.setAttribute('aDim', this.dims); q.instanceCount = 0;
    this.pool = new THREE.Mesh(q, new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uC: { value: new THREE.Color(NEON.danger) } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 aAt; attribute vec4 aDim; varying vec2 vP; varying float vK; void main() { vP = position.xz; vK = aAt.w; vec2 q = vP * aDim.zw; gl_Position = projectionMatrix * viewMatrix * vec4(aAt.xyz + vec3(q.x * aDim.x - q.y * aDim.y, 0.018, q.x * aDim.y + q.y * aDim.x), 1.0); }',
      fragmentShader: `uniform vec3 uC; uniform float uNight; varying vec2 vP; varying float vK;
        void main() {
          if (vK < 0.0) { vec2 b = 1.0 - smoothstep(vec2(0.6), vec2(1.0), abs(vP)); gl_FragColor = vec4(vec3(0.0), -vK * 0.5 * b.x * b.y); return; }
          float r = length(vP), ring = 1.0 - smoothstep(0.0, 0.07, abs(r - 0.62)), soft = 1.0 - smoothstep(0.1, 1.0, r);
          // The ring covers the ground by day and glows by night; the soft pool only ever adds light.
          float a = ring * 0.85 * vK, s = soft * 0.55 * uNight * vK; if (a + s < 0.004) discard;
          gl_FragColor = vec4(uC * (a + s), a);
        }`,
    }));
    this.pool.frustumCulled = false; this.pool.renderOrder = 2; this.pool.visible = false; this.group.add(this.pool);
  }
  dispose() { for (const k of KINDS) this.meshes[k].geometry.dispose(); for (const x of [...this.xray.map((g) => g.mesh), ...Object.values(this.picks).map((g) => g.mesh), ...this.lines, this.pool]) { x.geometry.dispose(); (x.material as THREE.Material).dispose(); } (this.meshes.hacker.material as THREE.Material).dispose(); this.tex.dispose(); }
  hide() { for (const m of this.group.children) m.visible = false; }

  /** Pose and upload everyone for this frame. `now` in ms drives breathing, blinking light and turning. */
  update(people: readonly Person[], vans: readonly Van[], now: number, calm = false) {
    const n: Record<Kind, number> = { hacker: 0, hunter: 0, citizen: 0, jacket: 0, skirt: 0, van: 0 };
    let row = 0, reds = 0; const ghosts = [0, 0]; for (const p of Object.values(this.picks)) p.n = 0;
    const put = (k: Kind) => { this.rows[k].setX(n[k]++, row); row++; };
    for (const p of people) {
      if (row >= ROWS) break;
      if ((p.o.alpha ?? 1) <= 0.02) continue;
      const k: Kind = p.look === 'hacker' ? 'hacker' : p.look === 'hunter' ? 'hunter' : (['citizen', 'jacket', 'skirt'] as const)[Math.floor(p.seed * 91.7) % 3];
      this.pose(p, now, calm); this.write(row, BONES); this.dress(row, p, k);
      if (p.o.pick) { const w = this.picks[k as Exclude<Kind, 'van'>]; w.rows.setX(w.n++, row); }
      if (p.o.holo) { if (p.o.holo.x && k === 'hunter') ghosts[1] = this.shine(1, ghosts[1], row); } else if (k === 'hunter') { ghosts[1] = this.shine(1, ghosts[1], row); if (reds < 32) { this.dims.setXYZW(reds, 1, 0, 0.42, 0.42); this.pools.setXYZW(reds++, p.x, (p.z ?? 0) * SH, p.y, p.o.alpha ?? 1); } } else if (p.o.me) ghosts[0] = this.shine(0, ghosts[0], row);
      put(k);
    }
    for (const v of vans) { if (row >= ROWS) break; if (v.alpha <= 0.02) continue; this.van(row, v, now); if (reds < 48) { this.dims.setXYZW(reds, Math.cos(v.dir), Math.sin(v.dir), 0.56, 0.36); this.pools.setXYZW(reds++, v.x + 0.02, 0, v.y + 0.02, -v.alpha); } put('van'); }
    this.tex.needsUpdate = true;
    for (const p of Object.values(this.picks)) { (p.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = p.n; p.mesh.visible = p.n > 0; p.rows.needsUpdate = p.n > 0; }
    this.xray.forEach((x, i) => { (x.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = ghosts[i]; x.mesh.visible = this.lines[i].visible = ghosts[i] > 0; x.rows.needsUpdate = true; });
    (this.pool.geometry as THREE.InstancedBufferGeometry).instanceCount = reds; this.pool.visible = reds > 0; this.pools.needsUpdate = this.dims.needsUpdate = true;
    for (const k of KINDS) { const m = this.meshes[k], g = m.geometry as THREE.InstancedBufferGeometry; g.instanceCount = n[k]; m.visible = n[k] > 0; this.rows[k].needsUpdate = true; }
  }

  private shine(i: number, n: number, row: number) { this.xray[i].rows.setX(n, row); return n + 1; }
  private write(row: number, bones: number) {
    for (let b = 0; b < bones; b++) {
      const e = this.M[b].elements, o = (row * TEX_W + b * 3) * 4;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) this.data[o + r * 4 + c] = e[c * 4 + r];
    }
  }
  private slot(row: number, i: number, hex: string, k = 1) { const c = this.c.set(hex), o = (row * TEX_W + BONES * 3 + i) * 4; this.data[o] = c.r * k; this.data[o + 1] = c.g * k; this.data[o + 2] = c.b * k; }
  private misc(row: number, alpha: number, glow: number, clip: number, x: number, y: number, z: number, lift = 0, holo = 0) {
    const o = (row * TEX_W + BONES * 3 + SLOTS) * 4; this.data.set([alpha >= 0.98 ? 2 : alpha, glow, clip, lift, x, y, z, holo], o);
  }
  private dress(row: number, p: Person, k: Kind) {
    const app = p.o.app, s = (i: number, h: string, m = 1) => this.slot(row, i, h, m);
    s(SLOT.skin, SKIN[app ? app.skin % SKIN.length : Math.floor(p.seed * SKIN.length)]); s(SLOT.hair, tress(HAIR[app ? app.hair % HAIR.length : Math.floor(p.seed * 43.8) % 6]), 1.25);
    if (k === 'hacker') {
      const h = HACKERS[hackerOf(p.o.hood)];
      s(SLOT.skin, h.skin); s(SLOT.hair, h.hair, 1.5); s(SLOT.top, h.top, 2.2); s(SLOT.legs, h.legs, 2.6); s(SLOT.trim, h.trim); s(SLOT.glow, h.glow); s(SLOT.boots, h.boots, 2); s(SLOT.rim, h.c, p.o.me ? 0.7 : 1);
    } else if (k === 'hunter') {
      const h = HUNTER_KITS[hunterKitOf(app)];
      s(SLOT.top, blend(h.armor, '#5d5a78', 0.35), 3); s(SLOT.legs, blend(h.legs, '#4b4862', 0.35), 2.2); s(SLOT.trim, h.plate); s(SLOT.glow, NEON.danger); s(SLOT.boots, '#2c2438'); s(SLOT.rim, NEON.danger, 1.7);
    } else {
      const c = citizenOf(p.look, app);
      s(SLOT.top, calm(c?.top ?? PAL.teal), 1.15); s(SLOT.legs, calm(c?.legs ?? PAL.plumMid), 1.3); s(SLOT.trim, c?.key === 'office' ? WARM[0] : WARM[Math.floor(p.seed * 57.3) % WARM.length]); s(SLOT.glow, c?.glow ?? PAL.cyan); s(SLOT.boots, c?.boots ?? PAL.woodDark, 1.4); s(SLOT.rim, '#ffd08a', 1.5);
    }
    if (p.o.holo) { for (const i of [SLOT.skin, SLOT.hair, SLOT.top, SLOT.legs, SLOT.trim, SLOT.glow, SLOT.boots]) s(i, i === SLOT.skin ? PAL.cream : i === SLOT.top || i === SLOT.trim ? '#a99fc4' : PAL.plum); s(SLOT.rim, p.o.holo.c, 1.2); }
    else if (p.o.pick) s(SLOT.rim, p.o.pick.c, 0.35 + 0.85 * p.o.pick.k);
    const P = p.o.pose, y = (p.z ?? 0) * SH;
    this.misc(row, p.o.alpha ?? 1, k === 'hunter' ? 0.62 : 1, P && p.o.rim ? y + p.o.rim * U : y - 0.004, p.x, y, p.y, p.o.me ? 1 : k === 'hunter' ? 0.5 : 0.65, p.o.holo ? 1 : 0);
  }

  /** Two-bone reach from a root to a target in the body's side plane (x forward, y up); `bend` 1 for knees, -1 for elbows. */
  private reach(x0: number, y0: number, tx: number, ty: number, l1: number, l2: number, bend: number) {
    let dx = tx - x0, dy = y0 - ty, d = Math.hypot(dx, dy); const max = (l1 + l2) * 0.999, J = this.J;
    if (d > max) { dx *= max / d; dy *= max / d; d = max; } if (d < 1e-3) d = 1e-3;
    const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), a = Math.atan2(dx, dy) + bend * Math.acos(Math.max(-1, Math.min(1, c)));
    J.a1 = a; J.jx = x0 + Math.sin(a) * l1; J.jy = y0 - Math.cos(a) * l1; J.x = x0 + dx; J.y = y0 - dy; J.a2 = Math.atan2(J.x - J.jx, J.jy - J.y);
  }
  /** Bone matrix: the rest-pose joint (0, ry, z) goes to (x, y) in the parent and turns by `a` in the side plane. */
  private joint(i: number, parent: THREE.Matrix4, x: number, y: number, z: number, ry: number, a: number, splay = 0) {
    const m = this.M[i].copy(parent).multiply(this.t.makeTranslation(x, y, z));
    if (splay) m.multiply(this.t.makeRotationX(splay));
    m.multiply(this.t.makeRotationZ(a)).multiply(this.t.makeTranslation(0, -ry, -z));
    return m;
  }

  /** The same gait, poses and offsets as figure.ts, solved for a body with depth. */
  private pose(p: Person, now: number, calm: boolean) {
    const a = p.a, o = p.o, J = this.J, P = o.pose && (o.pose[WU] > 0.01 || o.pose[WL] > 0.01) ? o.pose : null, wu = P ? P[WU] : 0, wl = P ? P[WL] : 0;
    const mv = a.moving > 0.3 ? Math.min(1, a.moving * 1.4) : 0, run = (a.run ?? 0) * mv, lie = P ? P[LIE] : o.lying ? 1 : 0;
    // Heading: the way they walk; standing they settle to a three-quarter view, so you see faces.
    let m = mem.get(a); const rest = a.face > 0 ? 0 : Math.PI / 2;
    if (!m) { m = { x: a.x, y: a.y, yaw: rest, at: now, still: 0 }; mem.set(a, m); }
    const dt = Math.min(100, Math.max(0, now - m.at)), dx = a.x - m.x, dy = a.y - m.y;
    if (dt > 0) {
      const moved = Math.hypot(dx, dy);
      m.still = moved > 0.004 && mv > 0 ? 0 : m.still + dt;
      const want = lie > 0.05 ? (a.face > 0 ? -Math.PI / 4 : Math.PI * 0.75) : moved > 0.004 && mv > 0 && moved < 8 ? Math.atan2(dy, dx) : P || m.still > 900 ? rest : m.yaw;
      m.yaw = turn(m.yaw, want, calm ? 1 : 1 - Math.exp(-dt / (m.still ? 160 : 70))); m.x = a.x; m.y = a.y; m.at = now;
    }
    const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw), s = U * (o.big ? 1.15 : 1), sq = P ? P[SQ] : 0;
    // Builds: hunters stand a head over everyone; citizens come short, tall, slight and broad.
    const cit = p.look !== 'hunter' && p.look !== 'hacker', q = (p.seed * 7.13) % 1, r = (p.seed * 23.7) % 1, tall = p.look === 'hunter' ? 1.13 : cit ? 0.9 + 0.17 * q : 1, wide = p.look === 'hunter' ? 1.2 : cit ? 0.9 + 0.24 * r : 1, u = s * wide, h = s * tall;
    // Forward (cos, 0, sin), up, right (-sin, 0, cos).
    this.root.set(cy * u, 0, -sy * u, p.x, 0, h, 0, (p.z ?? 0) * SH, sy * u, 0, cy * u, p.y, 0, 0, 0, 1);
    if (P && P[LIFT]) this.root.multiply(this.t.makeTranslation(0, P[LIFT], 0));
    if (lie > 0) this.root.multiply(this.t.makeTranslation(9 * lie, 2.4 * lie, 0)).multiply(this.t.makeRotationZ((Math.PI / 2) * lie));
    if (sq) this.root.multiply(this.t.makeScale(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5));
    const ph = a.phase, sw = Math.sin(ph) * mv, breath = calm ? 0 : Math.sin(now / 620 + p.seed * 40) * (1 - mv) * (1 - lie), sway = calm ? 0 : Math.sin(now / 1700 + p.seed * 17) * (1 - mv) * (1 - lie);
    const bob = mv * (Math.abs(Math.cos(ph)) * 0.75 * (1 - run) + (0.3 + Math.abs(Math.cos(ph)) * 1.7) * run) * (1 - wl);
    const hipX = (P ? P[HIPX] : 0) * wl + sway * 0.12, hipY = JOINT.hipY + bob - (P ? P[DROP] : 0) * wl;
    const hips = this.M[B.hips].copy(this.root).multiply(this.t.makeTranslation(hipX, hipY, 0)).multiply(this.t.makeRotationY(sw * 0.16)).multiply(this.t.makeTranslation(0, -JOINT.hipY, 0));
    void hips;
    // Legs: the walk and run cycle, blended with the pose's planted feet.
    for (const side of [-1, 1] as const) {
      const L = side < 0, q = ph + (L ? Math.PI : 0), z = side * JOINT.legZ, l1 = JOINT.hipY - JOINT.kneeY, l2 = JOINT.kneeY - JOINT.ankleY;
      const th = Math.sin(q) * (0.5 * (1 - run) + 0.82 * run) * mv, kn = mv * ((0.06 + Math.max(0, Math.cos(q)) * 0.85) * (1 - run) + (0.12 + Math.max(0, Math.cos(q)) * 1.6 + Math.max(0, -Math.sin(q)) * 0.35) * run);
      let fx = Math.sin(th) * l1 + Math.sin(th - kn) * l2, fy = hipY - Math.cos(th) * l1 - Math.cos(th - kn) * l2;
      fx += hipX; if (mv === 0) { fx = side * 0.35; fy = JOINT.ankleY; }
      if (P && wl > 0) { const px = side * 0.7 + P[FF] * (L ? 0.85 : 1); fx += (px - fx) * wl; fy += (JOINT.ankleY - fy) * wl; }
      this.reach(hipX, hipY, fx, fy, l1, l2, 1);
      this.joint(L ? B.legL : B.legR, this.root, hipX, hipY, z, JOINT.hipY, J.a1); this.joint(L ? B.shinL : B.shinR, this.root, J.jx, J.jy, z, JOINT.kneeY, J.a2);
      // The foot stays flat when planted and rolls with the shin in the air.
      const air = Math.min(1, Math.max(0, (J.y - JOINT.ankleY) / 1.6)), toe = this.joint(L ? B.footL : B.footR, this.root, J.x, J.y, z, JOINT.ankleY, J.a2 * (0.12 + 0.75 * air));
      if (side) toe.multiply(this.t.makeRotationY(-side * 0.14 * (1 - mv)));
    }
    // Upper body: leans over the hips, turns against them.
    const lean = -(0.05 * mv * (1 - run) + 0.24 * run + (p.look === 'hunter' ? 0.13 : p.look === 'hacker' ? 0.05 : 0)) * (1 - wu) * (1 - lie) - (P ? P[LEAN] : 0) * wu;
    const chest = this.M[B.chest].copy(this.root).multiply(this.t.makeTranslation(hipX, hipY, 0)).multiply(this.t.makeRotationZ(lean)).multiply(this.t.makeRotationY(-sw * 0.2 * (1 - wu))).multiply(this.t.makeScale(1, 1 + breath * 0.008, 1)).multiply(this.t.makeTranslation(0, -JOINT.hipY, 0));
    // The head looks around when idle and stays level when running.
    this.M[B.head].copy(chest).multiply(this.t.makeTranslation((P ? P[HX] : 0) * wu, JOINT.neckY - (P ? P[HY] : 0) * wu + breath * 0.06, 0)).multiply(this.t.makeRotationY(sw * 0.12 + (P ? 0 : sway * 0.22))).multiply(this.t.makeRotationZ(-lean * 0.6 + breath * 0.012)).multiply(this.t.makeTranslation(0, -JOINT.neckY, 0));
    for (const side of [-1, 1] as const) {
      const L = side < 0, q = ph + (L ? 0 : Math.PI), l1 = JOINT.shY - JOINT.elbowY, l2 = JOINT.elbowY - JOINT.handY, z = side * JOINT.shZ;
      const hold = p.look === 'hunter' && !L ? 1 : p.look === 'hacker' && L ? 0.45 : 0; // rifle arm; the hacker's deck arm
      const up = (Math.sin(q) * (0.5 * (1 - run) + 1.0 * run) * mv) * (1 - hold * 0.7) + hold * 0.12, el = up + 0.16 + 0.2 * mv * (1 - run) + 1.45 * run * (1 - hold * 0.4) + hold * 0.95;
      let tx = Math.sin(up) * l1 + Math.sin(el) * l2, ty = JOINT.shY - Math.cos(up) * l1 - Math.cos(el) * l2 + breath * 0.08;
      if (P && wu > 0) { const k = 6.2 / 6.4; tx += ((L ? P[BX] : P[FX]) * k - tx) * wu; ty += (JOINT.shY - (L ? P[BY] : P[FY]) * k - ty) * wu; }
      this.reach(0, JOINT.shY, tx, ty, l1, l2, -1);
      const splay = -side * (0.13 + 0.05 * run) * (1 - 0.6 * wu);
      this.joint(L ? B.armL : B.armR, chest, 0, JOINT.shY, z, JOINT.shY, J.a1, splay);
      // The forearm hangs from the splayed elbow.
      const fore = this.M[L ? B.foreL : B.foreR].copy(chest).multiply(this.t.makeTranslation(0, JOINT.shY, z)).multiply(this.t.makeRotationX(splay)).multiply(this.t.makeTranslation(J.jx, J.jy - JOINT.shY, 0)).multiply(this.t.makeRotationZ(J.a2)).multiply(this.t.makeTranslation(0, -JOINT.elbowY, -z));
      if (!L) this.M[B.held].copy(fore).multiply(this.t.makeTranslation(1.1, JOINT.handY - 0.2, z)).multiply(this.t.makeRotationZ(-J.a2)).multiply(this.t.makeScale(1, 1, 1));
      if (L) {
        const spin = calm ? 0.6 : now / 900, k = p.look === 'hacker' ? (1 - 0.35 * mv) * (1 - lie) : 0;
        this.M[B.charm].copy(fore).multiply(this.t.makeTranslation(1.5, JOINT.handY - 0.9, z)).multiply(this.t.makeRotationZ(-J.a2)).multiply(this.t.makeTranslation(0.4, 2.3 + (calm ? 0 : Math.sin(now / 480) * 0.25), 0)).multiply(this.t.makeRotationY(spin)).multiply(this.t.makeRotationZ(0.6)).multiply(this.t.makeScale(k, k, k));
      }
    }
    const g = P ? Math.min(1, P[PROPK]) : 0; this.M[B.held].multiply(this.t.makeScale(g, g, g));
  }

  private van(row: number, v: Van, now: number) {
    const c = Math.cos(v.dir), n = Math.sin(v.dir);
    // The van is modelled in tiles (an eighth of a cell).
    const s = 1 / 8, hum = Math.sin(now / 70 + v.seed) * 0.006;
    this.M[0].set(c * s, 0, -n * s, v.x, 0, s * 1.28, 0, hum * s, n * s, 0, c * s, v.y, 0, 0, 0, 1);
    this.write(row, VAN_BONES);
    const blink = v.hazard && Math.floor(now / 400) % 2 === 0;
    this.slot(row, SLOT.top, v.body); this.slot(row, SLOT.trim, v.stripe); this.slot(row, SLOT.glow, v.stripe); this.slot(row, SLOT.skin, v.hazard ? (blink ? '#ffb020' : '#5a4020') : '#fff0c8', 0.25 + 0.75 * v.lamp); this.slot(row, SLOT.hair, v.hazard ? (blink ? '#ffb020' : '#5a2020') : '#ff3b4a', 0.25 + 0.75 * v.lamp);
    this.slot(row, SLOT.rim, '#8fb8ff', 0.6); this.misc(row, v.alpha, 1, -9, v.x, 0, v.y);
  }
}
