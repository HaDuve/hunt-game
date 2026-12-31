// Everything that moves in the dollhouse look: people and vans. Each kind is one instanced mesh whose vertices know their bone
// and palette slot; a small float texture holds every actor's bone matrices and colours for the frame. So a kind costs one draw
// call however many are in view, and posing one actor is ~15 matrices of arithmetic on the CPU (no canvas, no sprite upload).
import * as THREE from 'three';
import { MIRRORED } from '../water';
import { Clay, withDetail } from './clay';
import { ARM, B, BONES, ITEM, JOINT, REACH, SLOT, SLOTS } from './people';
import { COMIC } from './comic';
import { AT_WORK, CAST, FOLKS, build, castOf, cut, type Folk } from './casting';
import type { Dye } from './crew';
import { DYE_FRAG, DYE_VERT, dressed, dyeUniforms, arrived, scan, type Scan } from './folk';
import { blanket, flat, home } from './rooms';
import { SIGHT_GLSL } from '../sight';
import { VAN, vanMesh } from './van';
import { backdoorMesh } from './backdoor';
import { FRONT, FRONT_PAINT, HALL_PAINT, frontDoorMesh } from './frontDoor';
import type { FrontDoor } from '../homes';
import { DOOR, type Backdoor } from '../endfilm';
import { BIRD, CAR, bikeMesh, birdMesh, carMesh } from './vehicles';
import { CORP, corpCarMesh } from './corpCar';
import { PAL } from './look';
import { NEON, blend } from '../neon';
import { HAIR, SKIN } from '../paint';
import { HACKERS, HUNTER_KITS, citizenOf, hackerOf, hunterKitOf, ownHead, type Hacker } from '../cast';
import { BX, BY, DROP, FF, FX, FY, HIPX, HX, HY, LEAN, LIE, LIFT, PROP, PROPK, Prop, SQ, WL, WU } from '../pose';
import { type Foot, dutyAt, footAt, hipsAt, strideAt } from '../gait';
import { SCALE } from '../world';
import type { Anim, Look } from '../figure';
import type { Appearance } from '../meta';
import type { Perch } from '../seat';
import { climbPose, climbing, type OnLadder } from '../climb';
import type { BodyAt } from '../bodyTrack';
import { VAN_BODY } from '../stowaway';
import { RUNG } from '../ladder';

/** One person this frame, as render.ts places them (the same options the 2D figure takes). */
export type Person = { x: number; y: number; z?: number; look: Look; a: Anim; seed: number; o: { app?: Appearance; hood?: string; nemesis?: boolean; alpha?: number; big?: boolean; /** Drawn this much of their size: the room is roomier while you walk about in it. */ size?: number; /** You: what stands in front of you shows you through it. */ me?: boolean; /** Stays solid in front of where you stand (only you do otherwise). */ solid?: boolean; lying?: boolean; /** Sitting or lying on something (seat.ts): `x`, `y` are where the hips go. */ climb?: OnLadder | null; /** Climbing in or out of a van: every hand, knee and foot where it holds on (stowaway.ts), and the van it is about (cells). */ hold?: { body: BodyAt; x: number; y: number; dir: number } | null; perch?: Perch; /** Tucked in: only the head shows, the blanket (`Extras.blanket`) stands for the rest. */ abed?: boolean; /** Lying: which way the body points. */ yaw?: number; pose?: Float32Array | null; rim?: number;
  /** A projection of them in this colour, not the person: scan lines, no shadow (the decoy, the ping's suspect, tapped radios). `x`: shows through walls. */ holo?: { c: string; x?: boolean };
  /** A lit contour in this colour: whatever the action button would talk to, or who counts as your crowd. */ pick?: { c: string; k: number } } };
/** One vehicle: centre and heading in cells, its paint, how solid it is and its lamps. A bike's rider brings a coat and a skin tone. */
export type Van = { kind?: 'van' | 'car' | 'taxi' | 'bike' | 'corp'; rider?: { jacket: string; skin: string }; x: number; y: number; dir: number; body: string; stripe: string; alpha: number; lamp: number; hazard: boolean; seed: number; /** The corp's car: how far its back door on the camera's side is open, 0..1. */ open?: number; /** A van: how far its back doors and the driver's door stand open, 0..1. */ rear?: number; cab?: number; /** Which side that door is on: -1 the driver's. */ side?: 1 | -1; /** How it leans on its springs (radians). */ rock?: { pitch: number; roll: number } };

/** One pigeon: where it stands or flies (cells; `z` up, in tile widths of screen height), its heading, wings beating, head down. */
export type Fowl = { x: number; y: number; z: number; dir: number; flap: boolean; peck: number; alpha: number };
/** Everything else that moves this frame. `home`: the cell of the room you sleep in. */
export type Extras = { birds?: readonly Fowl[]; home?: { x: number; y: number; /** All of it: two cells each way. */ flat?: boolean } | null; /** The blanket over whoever sleeps in a shelter bed: the head end of the bed, in cells, and how high it stands (1: as it lies). */ blanket?: { x: number; y: number; rise?: number } | null; /** No red ring under the hunters (the run is over). */ plain?: boolean; /** The way out of the city: how far it is open (0..1), and whether it would let you through yet. */ door?: Backdoor & { open: number; way: boolean }; /** The front doors in view (homes.ts): how far each is open, and how solid its wall stands. */ fronts?: (FrontDoor & { open: number; alpha: number })[] };

/** From the surface somebody sits or lies on up to their hip joints, figure units. */
const SEAT_PAD = 1.9;
/** World size of one figure unit (render3d.ts heads(): 0.0135 / KY), and of one storey. */
const U = 0.0135 / 0.61237, SH = 0.2 / 0.61237;
const THINGS = ['van', 'car', 'taxi', 'bike', 'corp', 'bird', 'home', 'flat', 'blanket', 'backdoor', 'front'] as const;
type Thing = (typeof THINGS)[number];
type Kind = Folk | Thing;
export const KINDS: readonly Kind[] = [...FOLKS, ...THINGS];
/** You in an outfit are two halves of two people: the outfit from the neck down, and your own head on it. */
type Half = `body:${Folk}` | `head:${Hacker['key']}`;
/** How much to lift a colour so its shading still shows: the moodboards' near-blacks come up to `floor` luminance, the rest stay. */
const lum = new THREE.Color(), raise = (h: string, floor: number) => { lum.set(h); return Math.min(2.8, Math.max(1, floor / (0.21 * lum.r + 0.72 * lum.g + 0.07 * lum.b))); };
/** Hair: loud reds settle down. */
const tress = (h: string) => (h === '#c2452b' ? '#a34f37' : h);
/** Real skin and hair in full sun: the palest tones come down to `roof` luminance, or a face would burn out. */
const sober = (h: string, roof: number) => { lum.set(h); return Math.min(1, roof / (0.21 * lum.r + 0.72 * lum.g + 0.07 * lum.b)); };
/** Half length and width (cells) of the shade under each vehicle. */
const PAD = { van: [0.56, 0.36], car: [0.48, 0.34], taxi: [0.48, 0.34], bike: [0.28, 0.13], corp: [0.52, 0.37] } as const;
/** People whose outline shows through whatever covers them: you, and any hunter you can already see. */
const SEEN = (k: Kind | Half) => HUNT(k) || k.includes(':') || HACKERS.some((h) => h.key === k);
/** Hunters, whichever armour they wear. */
const HUNT = (k: Kind | Half) => k === 'hunter' || k === 'marshal';
/** How the things are built. Nothing is modelled until it is in view; people come from casting.ts. */
export const BUILD: Record<Thing, () => Clay> = { van: vanMesh, car: carMesh, taxi: () => carMesh(true), bike: bikeMesh, corp: corpCarMesh, bird: birdMesh, backdoor: backdoorMesh, front: frontDoorMesh, home: () => { const k = new Clay(); home(k); return k; }, flat: () => { const k = new Clay(); flat(k); return k; }, blanket: () => { const k = new Clay(); blanket(k); return k; } };
const person = (k: Kind): k is Folk => k in CAST;
const ROWS = 160, TEX_W = BONES * 3 + SLOTS + 2;

type Model = { who: Scan | null; mats: THREE.ShaderMaterial[]; body: THREE.Mesh; rows: THREE.InstancedBufferAttribute; n: number; seen: number; xray?: THREE.Mesh; line?: THREE.Mesh; xrows?: THREE.InstancedBufferAttribute; /** Who shows behind cover: fewer than have a contour. */ through: number; trows?: THREE.InstancedBufferAttribute; pick?: THREE.Mesh; prows?: THREE.InstancedBufferAttribute; picked: number };

type Mem = { x: number; y: number; yaw: number; at: number; still: number };
const mem = new WeakMap<Anim, Mem>();
/** Reduced motion: no springs. */
const NO_LEAN = { pitch: 0, roll: 0 };
const turn = (from: number, to: number, k: number) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + d * k; };

/** Which way a knee points so that it rests on the floor (`y`): of the two spots it could, the one ahead and outward. `down` 0: as when standing. */
function kneel(hip: THREE.Vector3, to: THREE.Vector3, l1: number, l2: number, y: number, side: number, down: number, out: THREE.Vector3) {
  const d = [to.x - hip.x, to.y - hip.y, to.z - hip.z], n = Math.max(1e-3, Math.hypot(d[0], d[1], d[2])); d[0] /= n; d[1] /= n; d[2] /= n;
  const x = Math.min(l1, (l1 * l1 + n * n - l2 * l2) / (2 * n)), r = Math.sqrt(Math.max(1e-3, l1 * l1 - x * x)), g = Math.max(1e-3, Math.sqrt(1 - d[1] * d[1]));
  const e = [(d[1] * d[0]) / g, (d[1] * d[1] - 1) / g, (d[1] * d[2]) / g], f = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]];
  const c = Math.max(-1, Math.min(1, (hip.y + d[1] * x - y) / (r * g))), q = Math.sqrt(1 - c * c) * (f[0] + f[2] * side * 0.6 < 0 ? -1 : 1);
  return out.set(1 + (e[0] * c + f[0] * q - 1) * down, (e[1] * c + f[1] * q) * down, side * 0.3 * (1 - down) + (e[2] * c + f[2] * q) * down);
}

/** What citizens do with their hands while they stand about: hand targets (x forward, y up) for left and right, and how far the
 *  elbows go out. None of it looks like calling anyone, reaching for you or eating: those are game states with poses of their own. */
const GESTURE = [
  { l: [0.4, 9.6], r: [0.4, 9.6], out: 0 },
  { l: [0.6, 9.7], r: [3.1, 12.4], out: 0.05, sip: true },   // a coffee, now and then a sip
  { l: [2.6, 12.9], r: [2.7, 12.5], out: -0.42 },            // arms folded
  { l: [-0.4, 10.6], r: [-0.4, 10.6], out: 0.42 },           // hands on hips
  { l: [0.6, 9.8], r: [3.4, 13.2], out: 0.12, wave: true },  // telling a story
  { l: [-2.0, 10.4], r: [-2.0, 10.4], out: -0.18 },          // hands behind the back
] as { l: [number, number]; r: [number, number]; out: number; sip?: boolean; wave?: boolean }[];
/** Where a hand is on somebody who hasn't arrived yet. */
const PALM = [-0.43, 11.1, 2.75] as const;
/** Which model stands in for what a pose holds. A shirt goes over the head and a hand at the chin holds nothing. */
const HOLDS: Partial<Record<Prop, 'cup' | keyof typeof ITEM>> = { [Prop.Cup]: 'cup', [Prop.Bottle]: 'cup', [Prop.Bowl]: 'cup', [Prop.Phone]: 'phone', [Prop.Handset]: 'phone', [Prop.Chip]: 'phone', [Prop.Book]: 'book', [Prop.Paper]: 'book', [Prop.Food]: 'bag', [Prop.Crumbs]: 'bag', [Prop.Camera]: 'camera', [Prop.Broom]: 'broom' };
const ITEMS = Object.keys(ITEM) as (keyof typeof ITEM)[];
/** The bones of a body, which climbing moves. */
const LIMBS = [B.hips, B.chest, B.head, B.armL, B.armR, B.foreL, B.foreR, B.legL, B.legR, B.shinL, B.shinR, B.footL, B.footR] as const;
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const part = (x: number, a: number, b: number) => ease((x - a) / (b - a));
/** An angle, the short way round. */
const turnOf = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** The gesture for this moment: each person changes theirs every nine seconds or so, eased in and out. */
export function gesture(seed: number, now: number) {
  const t = now / 9000 + seed * 31, i = Math.floor(t), f = t - i, g = Math.floor((Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453 % 1 + 1) * GESTURE.length) % GESTURE.length;
  return { g, k: ease(f * 14) * ease((1 - f) * 14), sip: ease(1 - Math.abs(f - 0.55) * 9) };
}

const V = `
  attribute vec3 color; attribute vec3 aGlow; attribute vec2 aMat; attribute float aBone; attribute float aSlot; attribute float aRow; attribute vec2 aAlso;
  uniform sampler2D uBones; uniform vec3 uSky; uniform vec3 uGnd; uniform vec3 uSun; uniform vec3 uBounce; uniform vec3 uSunDir; uniform sampler2D uMask;
  varying vec3 vCol; varying vec3 vEmis; varying vec3 vN; varying vec3 vAmb; varying vec3 vRim; varying vec3 vSun; varying float vGloss; varying float vFade; varying float vClip; varying float vHolo; varying vec3 vTone; varying float vMark; varying float vHatch; varying float vLight;`;

/** How tall and broad each trade stands: a wall of a Heavy, a lanky Sniper, a stocky Flamer. */
const BUILDS: Record<(typeof HUNTER_KITS)[number]['key'], [number, number]> = { rifle: [1.12, 1.18], heavy: [1.17, 1.46], runner: [1.08, 1.02], trench: [1.2, 1.16], handler: [1.05, 1.14], flamer: [1.04, 1.36], sniper: [1.24, 1.04], blade: [1.16, 1.08], desk: [1.02, 1] };
/** Armour by trade, so a line of hunters tells apart by colour as well as outline. The red rim says hunter on all of them. */
const TINT: Record<(typeof HUNTER_KITS)[number]['key'], string> = { rifle: '#56536e', heavy: '#3b3a42', runner: '#dcdde4', trench: '#5a2b3c', handler: '#34507c', flamer: '#86492c', sniper: '#5c6342', blade: '#2b2738', desk: '#3d3a4d' };
/** Which extras of the hunter model each kit wears (`charm`: fuel tanks). A nemesis always has the crest and the cape: rank shows. */
const KIT: Record<(typeof HUNTER_KITS)[number]['key'], readonly string[]> = { rifle: ['hatA'], heavy: ['hatD'], runner: [], trench: ['hatB', 'prop'], handler: ['hatC'], flamer: ['charm', 'hatA'], sniper: ['hatB'], blade: ['hatA', 'prop'], desk: ['hatC'] };
/** What a blanket covers: all but the head. */
const TUCKED = Object.values(B).filter((b) => b !== B.head);
/** What makes a citizen themselves, 0..1: from how they look, so the same person wears the same clothes on the street and in a portrait. */
const selfOf = (p: Person) => { const a = p.o.app; return a ? (a.skin * 0.37 + a.hair * 0.61 + a.len * 0.23 + (a.beard ? 0.11 : 0)) % 1 : p.seed; };
const kindOf = (p: Person): Folk => castOf(p.look, p.o, p.seed);
/** Models read their bones from a float texture in the vertex shader. WebGL 2 promises that, but some phone drivers and wrappers get it
 *  wrong, so draw one triangle whose colour comes from such a texture and read it back. Anything but the right answer means no. */
export function probe(r: THREE.WebGLRenderer): boolean {
  const tex = new THREE.DataTexture(new Float32Array([0, 0, 0, 0, 1.5, -2.25, 0.125, 1]), 2, 1, THREE.RGBAFormat, THREE.FloatType), rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), was = r.getRenderTarget();
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new THREE.ShaderMaterial({ uniforms: { t: { value: tex } }, depthTest: false, vertexShader: 'uniform sampler2D t; varying vec3 v; void main() { v = texelFetch(t, ivec2(1, 0), 0).rgb; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec3 v; void main() { gl_FragColor = vec4(v.x - 1.0, v.y + 2.75, v.z * 4.0, 1.0); }' });
  const mesh = new THREE.Mesh(g, m), scene = new THREE.Scene(), px = new Uint8Array(4); mesh.frustumCulled = false; scene.add(mesh);
  try {
    r.setRenderTarget(rt); r.render(scene, new THREE.Camera()); r.readRenderTargetPixels(rt, 1, 1, 1, 1, px);
    return [0, 1, 2].every((i) => Math.abs(px[i] - 128) < 6);
  } catch { return false; } finally { r.setRenderTarget(was); g.dispose(); m.dispose(); tex.dispose(); rt.dispose(); }
}
/** Everything one kind of model is made of; null while the person in it is still on their way. */
export function modelOf(k: Kind, detail: number) { if (!person(k)) return { who: null, all: dressed(null, withDetail(detail, BUILD[k])) }; const who = scan(CAST[k].who); return who ? { who, all: withDetail(detail, () => build(k, who)) } : null; }
let studio: Actors | null = null;
/** One standing person for a portrait (bust.ts): which model, its row of bone matrices and colours, and the size of a figure unit. `own`: the
 *  head they brought, if it isn't the one that comes with their clothes. */
export function posed(p: Person): { kind: Folk; row: Float32Array; unit: number; own: { kind: Hacker['key']; row: Float32Array } | null } {
  studio ??= new Actors({}, 'vec3 cityLight(vec3 p, vec3 n) { return vec3(0.0); }');
  const own = ownHead(p.look, p.o)?.key;
  return { kind: kindOf(p), row: studio.still(p), unit: U, own: own ? { kind: own, row: studio.still(p, own) } : null };
}

export class Actors {
  readonly group = new THREE.Group();
  private data = new Float32Array(ROWS * TEX_W * 4);
  private tex = new THREE.DataTexture(this.data, TEX_W, ROWS, THREE.RGBAFormat, THREE.FloatType);
  private meshes: Partial<Record<Kind | Half, Model>> = {};
  private mat: THREE.ShaderMaterial; private ghost: THREE.ShaderMaterial; private pickMat: THREE.ShaderMaterial; private rims: [THREE.ShaderMaterial, THREE.ShaderMaterial];
  /** Soft discs on the ground: red light at each hunter's feet, plum shade under each van (negative strength). x, y, z, strength; cos, sin, half length, half width. */
  private pool: THREE.Mesh; private pools = new THREE.InstancedBufferAttribute(new Float32Array(48 * 4), 4); private dims = new THREE.InstancedBufferAttribute(new Float32Array(48 * 4), 4);
  private M = Array.from({ length: BONES }, () => new THREE.Matrix4()); private root = new THREE.Matrix4(); private t = new THREE.Matrix4(); private c = new THREE.Color();
  /** For `climb`: what holds what, the pose it takes over from, the chest in body units, and room to reckon in. */
  private C = climbing(); private old = LIMBS.map(() => new THREE.Matrix4()); private b = new THREE.Matrix4(); private v = Array.from({ length: 9 }, () => new THREE.Vector3());
  /** How free the right hand is, 0..1, as last posed. */
  private busy = 1;
  private J = { jx: 0, jy: 0, x: 0, y: 0, a1: 0, a2: 0 };
  private fl: Foot = { x: 0, y: 0, p: 0, air: 0 };
  private fr: Foot = { x: 0, y: 0, p: 0, air: 0 };
  /** Where `aim` wants a palm, in the chest's frame: x, y, how far in from the shoulder, and how much it counts. `bx`, `by`: the foot of a broom. */
  private A = { x: 0, y: 0, in: 0, k: 0, bx: 0, by: 0 };

  /** `U`: the renderer's shared light uniforms; `city`: its GLSL for lamp and neon light. */
  constructor(uniforms: Record<string, THREE.IUniform>, city: string, private detail = 1) {
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true;
    // `uGrow` pushes the body out along its normals: 0 for the body itself, a little for the contour.
    const vert = `${V} ${DYE_VERT} uniform float uPlain; ${city} ${city.includes('uGrid') ? '' : 'uniform vec2 uGrid;'} ${SIGHT_GLSL} uniform float uGrow; ${city.includes('uTime') ? '' : 'uniform float uTime;'}
        vec4 row(float i) { return texelFetch(uBones, ivec2(int(i + 0.5), int(aRow + 0.5)), 0); }
        void main() {
          float b = aBone * 3.0; vec4 r0 = row(b), r1 = row(b + 1.0), r2 = row(b + 2.0), p = vec4(position, 1.0);
          // Real bodies bend smoothly: near a joint a vertex follows two bones.
          if (aAlso.y > 0.004) { float d = aAlso.x * 3.0; r0 = mix(r0, row(d), aAlso.y); r1 = mix(r1, row(d + 1.0), aAlso.y); r2 = mix(r2, row(d + 2.0), aAlso.y); }
          vec3 wp = vec3(dot(r0, p), dot(r1, p), dot(r2, p));
          // Bones only turn and scale evenly, so the same rows turn the normal.
          vN = normalize(vec3(dot(r0.xyz, normal), dot(r1.xyz, normal), dot(r2.xyz, normal)));
          float P0 = ${(BONES * 3).toFixed(1)};
          vec4 misc = row(P0 + ${SLOTS.toFixed(1)}), foot = row(P0 + ${(SLOTS + 1).toFixed(1)});
          vec4 own = row(P0 + aSlot); vec3 tint = aSlot > 0.5 ? own.rgb : vec3(1.0);
          dyes(row(P0 + ${SLOT.skin.toFixed(1)}), row(P0 + ${SLOT.hair.toFixed(1)}), own, aSlot);
          vCol = color * tint; vLight = sightLight(vec3(foot.x, 0.0, foot.z));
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
          vGloss = aMat.x; vMark = aMat.y; vHatch = dot(wp - foot.xyz, vec3(0.42426, 0.8, -0.42426)) * ${(1 / (U * 0.62)).toFixed(2)}; vFade = misc.x; vClip = wp.y - misc.z;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          // Loose strands of hair are cut out of a picture: passes that draw plain shapes leave them out.
          if (aUv.z > 1.5 && uPlain > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`;
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uBones: { value: this.tex }, uGrow: { value: 0 }, uPlain: { value: 0 }, uHatch: { value: 1 }, ...dyeUniforms(null) },
      vertexShader: vert,
      // Comic chrome (comic.ts): stepped light over the city's own, a coloured rim on the upper edges, a thin ink line.
      fragmentShader: `varying float vLight; uniform float uHatch; uniform vec3 uSunDir; uniform float uTime; varying float vHolo; varying vec3 vTone; varying vec3 vCol; varying vec3 vEmis; varying vec3 vN; varying vec3 vAmb; varying vec3 vRim; varying vec3 vSun; varying float vGloss; varying float vFade; varying float vClip; varying float vMark; varying float vHatch;
        ${COMIC}
        ${DYE_FRAG}
        float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
        float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
        void main() {
          if (vClip < 0.0 || vFade <= bayer4(gl_FragCoord.xy)) discard;
          vec3 n = normalize(vN); const vec3 E = vec3(0.61237, 0.5, 0.61237);
          float key = smoothstep(-0.5, 0.95, dot(n, uSunDir));
          float f = 1.0 - max(dot(n, E), 0.0), rim = smoothstep(0.5, 0.6, f) * smoothstep(-0.1, 0.35, n.y + n.x * 0.35 - n.z * 0.35);
          float mark = vMark; vec3 cloth = worn(vCol, mark);
          vec3 c = comic(cloth + vRim * rim * 0.35, n, E, uSunDir, vAmb, vSun, mark, vGloss, mix(0.5, vHatch, uHatch), 0.85) + vRim * rim * 0.45 + vEmis;
          if (vHolo > 0.5) { float l = fract(vClip * 9.0 - uTime * 0.7), lum = dot(cloth, vec3(0.3, 0.55, 0.15)); c = vTone * (0.1 + 0.75 * lum * (0.6 + key) + 1.25 * smoothstep(0.45, 0.95, f)) * (0.82 + 0.4 * smoothstep(0.75, 1.0, l)) + vTone * vEmis.g; }
          gl_FragColor = vec4(c * vLight, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.mat = mat;
    // You again, only where something stands in front of you: solid, a little dimmed, with a lit contour. A hunter shows through nothing
    // (decision 355), unless a hack projects them (`holo.x`).
    const ghost = new THREE.ShaderMaterial({
      uniforms: { ...mat.uniforms, uPlain: { value: 1 } }, vertexShader: mat.vertexShader, depthWrite: false, depthFunc: THREE.GreaterDepth, side: THREE.FrontSide,
      fragmentShader: `varying float vLight; varying vec3 vCol; varying vec3 vEmis; varying vec3 vN; varying vec3 vAmb; varying vec3 vRim; varying vec3 vSun; varying float vGloss; varying float vFade; varying float vClip; uniform float uNight;
        void main() {
          if (vClip < 0.0 || vFade < 0.5) discard;
          float f = 1.0 - max(dot(normalize(vN), vec3(0.61237, 0.5, 0.61237)), 0.0);
          gl_FragColor = vec4(vCol * (0.35 + 0.5 * vAmb) + vRim * (0.1 + 2.2 * smoothstep(0.72, 0.9, f)) + vEmis * 0.8, 1.0); gl_FragColor.rgb *= vLight;
          #include <colorspace_fragment>
        }`,
    });
    this.ghost = ghost;
    // One clean contour round you and the hunters: the body grown along its normals, drawn first and never into the depth buffer, so
    // the body covers everything but the edge.
    const rimMat = new THREE.ShaderMaterial({
      uniforms: { ...mat.uniforms, uGrow: { value: 0.0045 }, uPlain: { value: 1 } }, side: THREE.BackSide, depthWrite: false,
      vertexShader: vert,
      fragmentShader: `varying float vLight; varying vec3 vCol; varying vec3 vEmis; varying vec3 vN; varying vec3 vAmb; varying vec3 vRim; varying vec3 vSun; varying float vGloss; varying float vFade; varying float vClip; uniform vec3 uTone; uniform float uNight;
        void main() { if (vClip < 0.0 || vFade < 0.5) discard; gl_FragColor = vec4(uTone * (0.55 + 0.45 * uNight) * vLight, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.rims = ['#2ee6ff', NEON.danger].map((c) => { const m = rimMat.clone(); m.uniforms = { ...rimMat.uniforms, uTone: { value: new THREE.Color(c) } }; return m; }) as [THREE.ShaderMaterial, THREE.ShaderMaterial];
    this.pickMat = new THREE.ShaderMaterial({
      uniforms: { ...mat.uniforms, uGrow: { value: 0.012 }, uPlain: { value: 1 } }, side: THREE.BackSide, depthWrite: false, vertexShader: vert,
      fragmentShader: `varying float vClip; varying vec3 vTone; void main() { if (vClip < 0.0) discard; gl_FragColor = vec4(vTone, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.setAttribute('aAt', this.pools); q.setAttribute('aDim', this.dims); q.instanceCount = 0;
    this.pool = new THREE.Mesh(q, new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uC: { value: new THREE.Color(NEON.danger) } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, // the scene's alpha is the comic ink's (post3d.ts INK)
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
  dispose() { for (const m of Object.values(this.meshes)) { for (const w of m.mats) w.dispose(); m.body.geometry.dispose(); m.xray?.geometry.dispose(); m.line?.geometry.dispose(); m.pick?.geometry.dispose(); } for (const m of [this.mat, this.ghost, ...this.rims, this.pickMat, this.pool.material as THREE.Material]) m.dispose(); this.pool.geometry.dispose(); this.tex.dispose(); }
  /** The model of one kind, built the first time it is needed. You and the hunters get two more passes: the contour, and seen through cover (you, and hunters a hack shows). */
  private model(k: Kind | Half): Model | null {
    const have = this.meshes[k]; if (have) return have;
    let who: Scan | null, base: (readonly [string, THREE.BufferAttribute])[], index: THREE.BufferAttribute;
    if (k.includes(':')) {
      // Half of a whole model: the same vertices, fewer triangles.
      const [half, of] = k.split(':') as ['body' | 'head', Folk], m = this.model(of); if (!m) return null;
      const g = m.body.geometry, a = Object.fromEntries(['aBone', 'aSlot', 'aUv', 'position'].map((n) => [n, g.getAttribute(n).array])) as unknown as Parameters<typeof cut>[0]['a'];
      who = m.who; base = Object.entries(g.attributes).filter(([n]) => n !== 'aRow').map(([n, v]) => [n, v as THREE.BufferAttribute] as const); index = new THREE.BufferAttribute(cut({ a, index: g.index!.array as Uint32Array }, half), 1);
    } else {
      const made = modelOf(k as Kind, this.detail); if (!made) return null;
      const { all } = made; who = made.who; base = Object.entries(all.a).map(([n, a]) => [n, new THREE.BufferAttribute(a, a.length / all.n)] as const); index = new THREE.BufferAttribute(all.index, 1);
    }
    // One material per person: the same program with their own picture.
    const mats: THREE.ShaderMaterial[] = [], worn = (m: THREE.ShaderMaterial) => { const c = new THREE.ShaderMaterial({ uniforms: { ...m.uniforms, ...dyeUniforms(who) }, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, side: m.side, depthWrite: m.depthWrite, depthFunc: m.depthFunc }); mats.push(c); return c; };
    const set = () => { const g = new THREE.InstancedBufferGeometry(), rows = new THREE.InstancedBufferAttribute(new Float32Array(ROWS), 1); for (const [n, a] of base) g.setAttribute(n, a); g.setIndex(index); rows.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', rows); g.instanceCount = 0; return { g, rows }; };
    const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = order; this.group.add(o); return o; };
    const own = set(), room = k === 'home' || k === 'flat', skin = worn(this.mat); if (room) skin.uniforms.uHatch = { value: 0 }; // hatching is for people: across a whole wall it is only stripes
    const out: Model = { who, mats, body: add(own.g, skin, room ? 1 : 6), rows: own.rows, n: 0, seen: 0, through: 0, picked: 0 };
    out.body.layers.enable(MIRRORED);
    if (SEEN(k)) { const x = set(), y = set(); out.xray = add(y.g, worn(this.ghost), 5); out.line = add(x.g, worn(this.rims[HUNT(k) ? 1 : 0]), 4); out.xrows = x.rows; out.trows = y.rows; }
    return (this.meshes[k] = out);
  }
  /** Make one model ahead of time, of someone who has arrived: false when there is none left to make. */
  warm(): boolean { const k = FOLKS.find((q) => !this.meshes[q] && arrived(CAST[q].who)); return !!k && !!this.model(k); }
  /** The lit contour of whoever is picked out: made for a model the first time someone wearing it is. */
  private pick(m: Model) {
    if (m.pick) return m;
    const g = new THREE.InstancedBufferGeometry(), from = m.body.geometry; g.setIndex(from.index); for (const n of Object.keys(from.attributes)) if (n !== 'aRow') g.setAttribute(n, from.attributes[n]);
    m.prows = new THREE.InstancedBufferAttribute(new Float32Array(ROWS), 1); m.prows.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', m.prows); g.instanceCount = 0;
    m.pick = new THREE.Mesh(g, this.pickMat);  m.pick.frustumCulled = false; m.pick.visible = false; m.pick.renderOrder = 4; this.group.add(m.pick); return m;
  }
  /** Whoever stands in while a person is still on their way: anyone at all who has arrived. */
  private anyone() { for (const k of FOLKS) if (this.meshes[k]) return this.meshes[k]!; for (const k of FOLKS) { const m = this.model(k); if (m) return m; } return null; }
  hide() { for (const m of this.group.children) m.visible = false; }

  /** Pose and upload everyone for this frame. `now` in ms drives breathing, blinking light and turning. */
  update(people: readonly Person[], vans: readonly Van[], now: number, calm = false, more: Extras = {}) {
    for (const m of Object.values(this.meshes)) m.n = m.seen = m.through = m.picked = 0;
    let row = 0, reds = 0;
    const put = (m: Model, seen = false, through = false) => { m.rows.setX(m.n++, row); if (seen) m.xrows?.setX(m.seen++, row); if (through) m.trows?.setX(m.through++, row); row++; };
    for (const p of people) {
      if (row >= ROWS) break;
      if ((p.o.alpha ?? 1) <= 0.02) continue;
      const k = kindOf(p), own = ownHead(p.look, p.o)?.key, head = own ? this.model(`head:${own}`) : null, body = head ? this.model(`body:${k}`) : null, m = body ?? this.model(k) ?? this.anyone(); if (!m) continue;
      this.pose(p, k, now, calm); this.wear(k, p);
      // Shrunk to the neck, not to the corner of the map: what hangs on both the head and the chest would stretch all the way there.
      if (p.o.abed) { const e = this.M[B.head].elements, y = JOINT.neckY; for (const b of TUCKED) this.M[b].makeScale(0, 0, 0).setPosition(e[4] * y + e[12], e[5] * y + e[13], e[6] * y + e[14]); }
      this.write(row, BONES); this.dress(row, p, k);
      if (p.o.pick) { this.pick(m); m.prows!.setX(m.picked++, row); }
      const holo = p.o.holo;
      if (HUNT(k) && !holo && !more.plain && !p.o.climb) { if (reds < 32) { this.dims.setXYZW(reds, 1, 0, 0.42, 0.42); this.pools.setXYZW(reds++, p.x, (p.z ?? 0) * SH, p.y, p.o.alpha ?? 1); } }
      const seen = holo ? !!holo.x && HUNT(k) : HUNT(k) || !!p.o.me, through = holo ? seen : !!p.o.me; put(m, seen, through);
      if (own && head && body && row < ROWS) { this.write(row, BONES); this.dress(row, p, own); put(head, seen, through); }
    }
    for (const v of vans) { if (row >= ROWS) break; if (v.alpha <= 0.02) continue; const k = v.kind ?? 'van', [l, w] = PAD[k]; this.van(row, v, now, calm); if (reds < 48) { this.dims.setXYZW(reds, Math.cos(v.dir), Math.sin(v.dir), l, w); this.pools.setXYZW(reds++, v.x + 0.02, 0, v.y + 0.02, -v.alpha); } put(this.model(k)!); }
    for (const b of more.birds ?? []) { if (row >= ROWS) break; if (b.alpha <= 0.02) continue; this.bird(row, b, now); put(this.model('bird')!); }
    if (more.home && row < ROWS) { this.M[0].makeTranslation(more.home.x, 0.004, more.home.y); this.write(row, 1); this.misc(row, 1, 0.8, -9, more.home.x + 0.5, 0, more.home.y + 0.5); this.slot(row, SLOT.rim, '#000000'); put(this.model(more.home.flat ? 'flat' : 'home')!); }
    if (more.door && row < ROWS) { this.backdoor(row, more.door); put(this.model('backdoor')!); }
    if (more.blanket && row < ROWS) { this.M[0].makeTranslation(more.blanket.x, 0.004, more.blanket.y).multiply(this.t.makeScale(1, more.blanket.rise ?? 1, 1)); this.write(row, 1); this.misc(row, 1, 0.8, -9, more.blanket.x + 0.4, 0, more.blanket.y); this.slot(row, SLOT.rim, '#000000'); put(this.model('blanket')!); }
    for (const q of more.fronts ?? []) { if (row >= ROWS) break; this.front(row, q); put(this.model('front')!); }
    this.tex.needsUpdate = true;
    (this.pool.geometry as THREE.InstancedBufferGeometry).instanceCount = reds; this.pool.visible = reds > 0; this.pools.needsUpdate = this.dims.needsUpdate = true;
    for (const m of Object.values(this.meshes)) {
      (m.body.geometry as THREE.InstancedBufferGeometry).instanceCount = m.n; m.body.visible = m.n > 0; m.rows.needsUpdate = true;
      if (m.xray && m.line) { (m.xray.geometry as THREE.InstancedBufferGeometry).instanceCount = m.through; m.xray.visible = m.through > 0; m.trows!.needsUpdate = m.through > 0; (m.line.geometry as THREE.InstancedBufferGeometry).instanceCount = m.seen; m.line.visible = m.seen > 0; m.xrows!.needsUpdate = m.seen > 0; }
      if (m.pick) { (m.pick.geometry as THREE.InstancedBufferGeometry).instanceCount = m.picked; m.pick.visible = m.picked > 0; m.prows!.needsUpdate = m.picked > 0; }
    }
  }

  /** Pose one person outside any frame and hand back their row of the texture (studio use, `posed`). `own`: in the colours of the head they brought. */
  still(p: Person, own?: Hacker['key']) { const k = kindOf(p); this.pose(p, k, 0, true); this.wear(k, p); this.write(0, BONES); this.dress(0, p, own ?? k); return this.data.slice(0, TEX_W * 4); }
  private write(row: number, bones: number) {
    for (let b = 0; b < bones; b++) {
      const e = this.M[b].elements, o = (row * TEX_W + b * 3) * 4;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) this.data[o + r * 4 + c] = e[c * 4 + r];
    }
  }
  /** The colour of a palette slot. `dye`: how much of it real cloth, hair and skin take on (0 keeps what the scan wore). */
  private slot(row: number, i: number, hex: string, k = 1, dye = 1) { const c = this.c.set(hex), o = (row * TEX_W + BONES * 3 + i) * 4; this.data[o] = c.r * k; this.data[o + 1] = c.g * k; this.data[o + 2] = c.b * k; this.data[o + 3] = dye; }
  private misc(row: number, alpha: number, glow: number, clip: number, x: number, y: number, z: number, lift = 0, holo = 0) {
    const o = (row * TEX_W + BONES * 3 + SLOTS) * 4; this.data.set([alpha >= 0.98 ? 2 : alpha, glow, clip, lift, x, y, z, holo], o);
  }
  private dress(row: number, p: Person, k: Folk) {
    const app = p.o.app, c = CAST[k], own = ownHead(p.look, p.o), s = (i: number, h: string, m = 1, dye = 1) => this.slot(row, i, h, m, dye);
    /** A piece of real cloth: the colour the part asks for, else the one it was scanned in (gear in this slot gets `h`). */
    const cloth = (i: number, d: Dye | undefined, h: string, m = 1, own = 0) => { if (!d) { s(i, h, m, own); return; } const [q, much = 1] = d, x = typeof q === 'string' ? q : q[Math.floor(selfOf(p) * 57.3) % q.length]; s(i, x, raise(x, 0.03), much); };
    if (p.look === 'hacker' || own?.key === k) {
      const h = HACKERS[hackerOf(p.o.hood)];
      s(SLOT.skin, h.skin, sober(h.skin, 0.46)); s(SLOT.hair, h.hair, raise(h.hair, 0.022)); cloth(SLOT.top, c.top, h.top, raise(h.top, 0.022), 0.95); cloth(SLOT.legs, c.legs, h.legs, raise(h.legs, 0.035), 0.9); s(SLOT.trim, h.trim); s(SLOT.glow, h.glow); s(SLOT.boots, h.boots, raise(h.boots, 0.03), 0.9); s(SLOT.rim, h.c, p.o.me ? 0.7 : 1);
    } else if (HUNT(k)) {
      const h = HUNTER_KITS[hunterKitOf(app)], boss = k === 'marshal', pale = boss || h.key === 'runner', a = boss ? '#dcdde4' : TINT[h.key], l = blend(a, '#241f30', pale ? 0.9 : 0.72);
      s(SLOT.skin, SKIN[app ? app.skin % SKIN.length : 1]); s(SLOT.hair, boss ? '#a8a4ae' : '#2a2430');
      s(SLOT.top, a, Math.max(0.8, Math.min(3, raise(a, 0.1) * (pale ? 0.8 : 1))), 0.92); s(SLOT.legs, l, Math.min(1.8, raise(l, 0.055)), 0.92); s(SLOT.trim, h.plate); s(SLOT.glow, NEON.danger); s(SLOT.boots, '#2c2438', 1, 0.9); s(SLOT.rim, NEON.danger, 1.7);
    } else {
      const z = citizenOf(p.look, app);
      { const flesh = own?.skin ?? SKIN[app ? app.skin % SKIN.length : Math.floor(p.seed * SKIN.length)], h = c.hair ?? tress(HAIR[app ? app.hair % HAIR.length : Math.floor(p.seed * 43.8) % 6]); s(SLOT.skin, flesh, sober(flesh, own ? 0.46 : 0.44)); s(SLOT.hair, h, raise(h, 0.022) * sober(h, 0.4)); }
      cloth(SLOT.top, c.top, z?.top ?? PAL.teal); cloth(SLOT.legs, c.legs, z?.legs ?? PAL.plumMid); cloth(SLOT.trim, c.trim, z?.trim ?? PAL.cream); cloth(SLOT.boots, c.boots, z?.boots ?? PAL.woodDark); s(SLOT.glow, c.glow ?? z?.glow ?? PAL.cyan); s(SLOT.rim, '#ffd08a', 1.5);
    }
    if (p.o.holo) { for (const i of [SLOT.skin, SLOT.hair, SLOT.top, SLOT.legs, SLOT.trim, SLOT.glow, SLOT.boots]) s(i, i === SLOT.skin ? PAL.cream : i === SLOT.top || i === SLOT.trim ? '#a99fc4' : PAL.plum); s(SLOT.rim, p.o.holo.c, 1.2); }
    else if (p.o.pick) s(SLOT.rim, p.o.pick.c, 0.35 + 0.85 * p.o.pick.k);
    const P = p.o.pose, y = (p.z ?? 0) * SH;
    this.misc(row, p.o.alpha ?? 1, HUNT(k) ? 0.75 : 1, P && p.o.rim ? y + p.o.rim * U : y - 0.004, p.x, y, p.y, p.o.me || p.o.solid ? 1 : HUNT(k) ? 0.5 : 0.65, p.o.holo ? 1 : 0);
  }

  /** Two-bone reach from a root to a target in the body's side plane (x forward, y up); `bend` 1 for knees, -1 for elbows. */
  private reach(x0: number, y0: number, tx: number, ty: number, l1: number, l2: number, bend: number) {
    let dx = tx - x0, dy = y0 - ty, d = Math.hypot(dx, dy); const max = (l1 + l2) * 0.999, J = this.J;
    if (d > max) { dx *= max / d; dy *= max / d; d = max; } if (d < 1e-3) d = 1e-3;
    const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), a = Math.atan2(dx, dy) + bend * Math.acos(Math.max(-1, Math.min(1, c)));
    J.a1 = a; J.jx = x0 + Math.sin(a) * l1; J.jy = y0 - Math.cos(a) * l1; J.x = x0 + dx; J.y = y0 - dy; J.a2 = Math.atan2(J.x - J.jx, J.jy - J.y);
  }
  /** Bone matrix: the rest-pose joint (0, ry, z) goes to (x, y) in the parent and turns by `a` in the side plane. */
  private joint(i: number, parent: THREE.Matrix4, x: number, y: number, z: number, ry: number, a: number, splay = 0, inward = 0) {
    const m = this.M[i].copy(parent).multiply(this.t.makeTranslation(x, y, z));
    if (splay) m.multiply(this.t.makeRotationX(splay));
    this.swing(m, a, inward).multiply(this.t.makeTranslation(0, -ry, -z));
    return m;
  }
  /** Turn by `a` in the side plane, itself turned `inward` about the upright, without twisting the limb. */
  private swing(m: THREE.Matrix4, a: number, inward: number) {
    if (inward) m.multiply(this.t.makeRotationY(inward));
    m.multiply(this.t.makeRotationZ(a));
    return inward ? m.multiply(this.t.makeRotationY(-inward)) : m;
  }
  /** The clips only know a side view, so a raised hand ends up beside the head. This says where it belongs on a whole body: a cup at
   *  the mouth, a phone at the ear, both hands on a book. Sets `A`. */
  private aim(P: Float32Array, L: boolean, mouth: number) {
    const A = this.A, prop = P[PROP] as Prop, fx = L ? P[BX] : P[FX], fy = L ? P[BY] : P[FY], up = ease((1.6 - fy) / 4), y = JOINT.shY - fy * REACH.arm * 0.97, k = Math.min(1, P[PROPK]);
    const to = (x: number, y: number, z: number, w: number) => { A.x = x; A.y = y; A.in = JOINT.shZ - z; A.k = w; };
    A.k = 0;
    if (P[LIE] > 0 && fx < 0) { to(-1.6, 24.4, 1.2, ease(-fx / 1.8) * P[LIE]); return; } // hands behind the head
    switch (prop) {
      case Prop.Cup: case Prop.Bottle: case Prop.Bowl: if (!L) to(mouth + 1.5, 22, 0.2, up); break;
      case Prop.Phone: case Prop.Handset: if (!L) to(3.7 - 2.5 * up, y + (22.6 - y) * up, 1.3 + 1.2 * up, k); break;
      case Prop.Receiver: if (!L) to(1.2, 22.6, 2.5, up); break;
      case Prop.Chip: if (!L) to(3.6, 22, 1.2, up); break;
      case Prop.Book: case Prop.Paper: to(4.3 + (L ? 0 : (fx - 2.3) * 0.4), 17.6, 1.7, k); break;
      case Prop.Camera: to(mouth + 1.6, y, 1.5, k); break;
      case Prop.Broom: { const q = (P[FX] - 3.4) / 1.3, x = 4.2 + 0.5 * q, d = L ? 0 : 0.27; to(x + (A.bx - x) * d, 18.4 + (A.by - 18.4) * d, 0.3, k); break; }
      case Prop.Chin: if (!L) to(mouth + 0.5, 21.6, 0.9, up); break;
      case Prop.Temple: if (!L) to(0.9, 23.8, 2.5, up); break;
      case Prop.Cupped: to(mouth + 1.1, 22.4, 0.8, up); break;
    }
  }

  /** The same gait, poses and offsets as figure.ts, solved for a body with depth. */
  private pose(p: Person, k: Folk, now: number, calm: boolean) {
    const a = p.a, o = p.o, J = this.J, P = o.pose && (o.pose[WU] > 0.01 || o.pose[WL] > 0.01) ? o.pose : null, wu = P ? P[WU] : 0, wl = P ? P[WL] : 0;
    const mv = a.moving > 0.3 ? Math.min(1, a.moving * 1.4) : 0, run = (a.run ?? 0) * mv, lie = P ? P[LIE] : o.lying ? 1 : 0;
    // Heading: the way they walk; standing they settle to a three-quarter view, so you see faces.
    let m = mem.get(a); const rest = a.face > 0 ? 0 : Math.PI / 2;
    if (!m) { m = { x: a.x, y: a.y, yaw: o.hold && o.yaw !== undefined ? o.yaw : rest, at: now, still: 0 }; mem.set(a, m); }
    const dt = Math.min(100, Math.max(0, now - m.at)), dx = a.x - m.x, dy = a.y - m.y;
    if (dt > 0) {
      const moved = Math.hypot(dx, dy);
      m.still = moved > 0.004 && mv > 0 ? 0 : m.still + dt;
      const want = o.yaw !== undefined ? o.yaw : lie > 0.05 ? (a.face > 0 ? -Math.PI / 4 : Math.PI * 0.75) : moved > 0.004 && mv > 0 && moved < 8 ? Math.atan2(dy, dx) : P || m.still > 900 ? rest : m.yaw;
      // Out of sight for a moment (in the back of a van, behind a door): they come out facing the way they go.
      m.yaw = turn(m.yaw, want, calm || o.hold || now - m.at > 400 ? 1 : 1 - Math.exp(-dt / (m.still ? 160 : 70))); m.x = a.x; m.y = a.y; m.at = now;
    }
    const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw), s = U * (o.size ?? (o.big ? 1.15 : 1)) * (o.hold?.body.size ?? 1), sq = P ? P[SQ] : 0;
    // Builds: hunters stand a head over everyone; citizens come short, tall, slight and broad.
    const cit = p.look !== 'hunter' && p.look !== 'hacker', q = (p.seed * 7.13) % 1, r = (p.seed * 23.7) % 1, kitB = p.look === 'hunter' ? BUILDS[HUNTER_KITS[hunterKitOf(o.app)].key] : null, tall = kitB ? kitB[0] : cit && !ownHead(p.look, o) ? 0.93 + 0.12 * q : 1, wide = kitB ? kitB[1] : tall === 1 ? 1 : cit ? tall * (0.95 + 0.12 * r) : 1, u = s * wide, h = s * tall;
    // Forward (cos, 0, sin), up, right (-sin, 0, cos).
    this.root.set(cy * u, 0, -sy * u, p.x, 0, h, 0, (p.z ?? 0) * SH, sy * u, 0, cy * u, p.y, 0, 0, 0, 1);
    if (P && P[LIFT]) this.root.multiply(this.t.makeTranslation(0, P[LIFT], 0));
    // On a bench the body turns about its hips instead, which rest on it (seat.ts, below).
    const on = o.perch ?? null;
    if (lie > 0 && !on) this.root.multiply(this.t.makeTranslation(11 * lie, 2.4 * lie, 0)).multiply(this.t.makeRotationZ((Math.PI / 2) * lie));
    if (sq) this.root.multiply(this.t.makeScale(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5));
    const ph = a.phase, sw = Math.sin(ph) * mv, breath = calm ? 0 : Math.sin(now / 620 + p.seed * 40) * (1 - mv) * (1 - lie), sway = calm ? 0 : Math.sin(now / 1700 + p.seed * 17) * (1 - mv) * (1 - lie);
    // The walk and run cycle (gait.ts), its strides measured on the ground: a broad body's units are bigger, so its reach is fewer.
    const stride = a.stride ?? strideAt(5, run), duty = dutyAt(stride, run), under = (stride * duty) / (SCALE * u), l1 = JOINT.hipY - JOINT.kneeY, l2 = JOINT.kneeY - JOINT.ankleY;
    const hipX = (P ? P[HIPX] * REACH.leg : 0) * wl + sway * 0.12; let hipY = JOINT.hipY + hipsAt(ph, run) * mv * (1 - wl) - (P ? P[DROP] * REACH.leg : 0) * wl;
    if (on) { hipY += (on.h / h + SEAT_PAD - hipY) * on.k; this.root.multiply(this.t.makeTranslation(-hipX * on.k, 0, 0)); if (lie > 0) this.root.multiply(this.t.makeTranslation(hipX, hipY, 0)).multiply(this.t.makeRotationZ((Math.PI / 2) * lie)).multiply(this.t.makeTranslation(-hipX, -hipY, 0)); }
    for (const side of [-1, 1] as const) {
      const L = side < 0, f = footAt(ph + (L ? Math.PI : 0), under, duty, run, L ? this.fl : this.fr), sx = side * 0.35;
      f.x = sx + (f.x - sx) * mv; f.y = JOINT.ankleY + (f.y - JOINT.ankleY) * mv; f.p *= mv;
      // The hips come down as far as the leg on the ground needs.
      if (mv > 0 && !f.air && wl < 1) { const r = (l1 + l2) * 0.998, x = f.x * (1 - wl); if (Math.abs(x) < r) hipY = Math.min(hipY, f.y + Math.sqrt(r * r - x * x)); }
    }
    const hips = this.M[B.hips].copy(this.root).multiply(this.t.makeTranslation(hipX, hipY, 0)).multiply(this.t.makeRotationY(sw * 0.16)).multiply(this.t.makeTranslation(0, -JOINT.hipY, 0));
    void hips;
    // Hands full: a tray, a stack of books. Set down to walk off, or for whatever a pose needs the hands for.
    const palm = scan(CAST[k].who)?.palm ?? PALM, full = CAST[k].carry ? (1 - mv) * (1 - wu) * (1 - lie) : 0;
    const own = cit && !P && mv === 0 && lie === 0 && !o.lying ? gesture(p.seed, calm ? p.seed * 1e5 : now) : null;
    // At work, with a tool in hand: no coffee, no folded arms, only a word with the guests.
    const idle = own && (!AT_WORK.has(k) || GESTURE[own.g].wave) ? own : null;
    // Legs: the walk and run cycle, blended with the pose's planted feet.
    for (const side of [-1, 1] as const) {
      const L = side < 0, z = side * JOINT.legZ, f = L ? this.fl : this.fr;
      let fx = f.x + hipX * mv, fy = f.y;
      if (mv === 0 && idle && side === (p.seed < 0.5 ? -1 : 1)) fx += 1.1;
      if (P && wl > 0) { const px = side * 0.7 + P[FF] * REACH.leg * (L ? 0.85 : 1); fx += (px - fx) * wl; fy += (JOINT.ankleY - fy) * wl; }
      // On the ground the feet go out in front; along a bench the knees hook over its armrest and the shins hang.
      if (on) { if (!on.h) fx += 2.6 * on.k; fx += (hipX - 1 - fx) * lie; fy += (hipY - 5.6 - fy) * lie; }
      this.reach(hipX, hipY, fx, fy, l1, l2, 1);
      this.joint(L ? B.legL : B.legR, this.root, hipX, hipY, z, JOINT.hipY, J.a1); this.joint(L ? B.shinL : B.shinR, this.root, J.jx, J.jy, z, JOINT.kneeY, J.a2);
      // The foot rolls from heel to ball while it is down (or stays flat in a pose), and hangs from the shin in the air.
      const air = Math.sin(f.air * Math.PI) * mv, up = P ? Math.min(1, Math.max(0, (J.y - JOINT.ankleY) / 1.6)) * wl : 0;
      const toe = this.joint(L ? B.footL : B.footR, this.root, J.x, J.y, z, JOINT.ankleY, (f.p + (J.a2 * 0.85 - f.p) * air) * (1 - wl) + J.a2 * (0.12 + 0.75 * up) * wl);
      if (side) toe.multiply(this.t.makeRotationY(-side * 0.14 * (1 - mv)));
    }
    // Upper body: leans over the hips, turns against them.
    const lean = -(0.05 * mv * (1 - run) + 0.24 * run + (p.look === 'hunter' ? 0.13 : p.look === 'hacker' ? 0.05 : 0)) * (1 - wu) * (1 - lie) - (P ? P[LEAN] : 0) * wu;
    const chest = this.M[B.chest].copy(this.root).multiply(this.t.makeTranslation(hipX, hipY, 0)).multiply(this.t.makeRotationZ(lean)).multiply(this.t.makeRotationY(-sw * 0.2 * (1 - wu))).multiply(this.t.makeScale(1, 1 + breath * 0.008, 1)).multiply(this.t.makeTranslation(0, -JOINT.hipY, 0));
    // The head looks around when idle and stays level when running.
    this.M[B.head].copy(chest).multiply(this.t.makeTranslation((P ? P[HX] * 0.7 : 0) * wu, JOINT.neckY - (P ? P[HY] * 0.7 : 0) * wu + breath * 0.06, 0)).multiply(this.t.makeRotationY(sw * 0.12 + (P ? 0 : sway * 0.22))).multiply(this.t.makeRotationZ(-lean * 0.6 + breath * 0.012)).multiply(this.t.makeTranslation(0, -JOINT.neckY, 0));
    const mouth = scan(CAST[ownHead(p.look, o)?.key ?? k].who)?.mouth ?? 1.6, A = this.A, tool = P ? HOLDS[P[PROP] as Prop] : undefined, shown = P ? Math.min(1, P[PROPK]) : 0;
    for (const h of ITEMS) this.M[ITEM[h]].makeScale(0, 0, 0);
    // The broom's head keeps to the ground in front, in time with the arms, however far the chest leans.
    if (P && tool === 'broom') { const x = 11 + (P[FX] - 3.4) * 1.5 - hipX, c = Math.cos(lean), n = Math.sin(lean); A.bx = x * c - hipY * n; A.by = JOINT.hipY - x * n - hipY * c; }
    for (const side of [-1, 1] as const) {
      const L = side < 0, q = ph + (L ? 0 : Math.PI), l1 = JOINT.shY - JOINT.elbowY, l2 = JOINT.elbowY - JOINT.handY, z = side * JOINT.shZ;
      const hold = p.look === 'hunter' && !L ? 1 : p.look === 'hacker' && L ? 0.45 : L ? full : 0; // rifle arm; the hacker's deck arm; a waiter's tray
      const up = (Math.sin(q) * (0.5 * (1 - run) + 1.0 * run) * mv) * (1 - hold * 0.7) + hold * 0.12, el = up + 0.16 + 0.2 * mv * (1 - run) + 1.45 * run * (1 - hold * 0.4) + hold * 0.95;
      let tx = Math.sin(up) * l1 + Math.sin(el) * l2, ty = JOINT.shY - Math.cos(up) * l1 - Math.cos(el) * l2 + breath * 0.08;
      if (P && wu > 0) { const k = REACH.arm * 0.97; tx += ((L ? P[BX] : P[FX]) * k - tx) * wu; ty += (JOINT.shY - (L ? P[BY] : P[FY]) * k - ty) * wu; }
      if (idle && !(L && full)) { const g = GESTURE[idle.g], [gx, gy] = L ? g.l : g.r; tx += (gx * REACH.arm + (g.wave && !L ? Math.sin(now / 330 + p.seed * 9) * 1.1 : 0) - tx) * idle.k; ty += (JOINT.shY - (15.5 - gy) * REACH.arm + (g.wave && !L ? Math.cos(now / 410) * 0.8 : 0) + (g.sip && !L ? idle.sip * 5.4 : 0) - ty) * idle.k; }
      A.k = 0; if (P && wu > 0) this.aim(P, L, mouth); else if (idle && GESTURE[idle.g].sip && !L) { A.x = mouth + 1.5; A.y = 22; A.in = JOINT.shZ - 0.2; A.k = idle.sip * idle.k; }
      const w = A.k * (P ? wu : 1), way = tx + (A.x - tx) * w < 0 ? -1 : 1; let inward = 0;
      if (w > 0) { tx += (A.x - tx) * w; ty += (A.y - ty) * w; const d = A.in * w; inward = side * Math.atan2(d * way, tx * way); tx = way * Math.hypot(tx, d); }
      // Hands thrown up (dancing, a fright) go out to the sides, not across the face. A long reach still goes where it points.
      if (P && w < 1) inward -= side * 0.5 * wu * (1 - w) * ease((1.2 - (L ? P[BY] : P[FY])) / 3) * (1 - ease(((L ? P[BX] : P[FX]) - 3.2) / 2));
      this.reach(0, JOINT.shY, tx, ty, l1, l2 + (JOINT.handY - palm[1]) * w, -1);
      const splay = -side * ((0.13 + 0.05 * run) * (1 - 0.6 * wu) + (idle && !(L && full) ? GESTURE[idle.g].out * idle.k : 0));
      this.joint(L ? B.armL : B.armR, chest, 0, JOINT.shY, z, JOINT.shY, J.a1, splay, inward);
      // The forearm hangs from the splayed elbow.
      const fore = this.M[L ? B.foreL : B.foreR].copy(chest).multiply(this.t.makeTranslation(0, JOINT.shY, z)).multiply(this.t.makeRotationX(splay)).multiply(this.t.makeTranslation(J.jx * Math.cos(inward), J.jy - JOINT.shY, -J.jx * Math.sin(inward)));
      this.swing(fore, J.a2, inward).multiply(this.t.makeTranslation(0, -JOINT.elbowY, -z));
      if (!L) {
        // In the palm and upright whatever the arm does; a cup at the mouth tips.
        const m = this.M[B.held].copy(fore).multiply(this.t.makeTranslation(palm[0], palm[1], palm[2])); if (inward) m.multiply(this.t.makeRotationY(inward));
        m.multiply(this.t.makeTranslation(0.75, 0.5, 0)).multiply(this.t.makeRotationZ(-J.a2)); if (inward) m.multiply(this.t.makeRotationY(-inward));
        if (tool === 'phone') { const up = P && P[PROP] !== Prop.Chip ? ease((1.6 - P[FY]) / 4) : 0; this.M[ITEM.phone].copy(m).multiply(this.t.makeTranslation(-0.5 * up, 0.9, -0.7 * up)).multiply(this.t.makeRotationZ(0.3 * up - 0.6 * (1 - up))).multiply(this.t.makeRotationY(-1.4 * up)); }
        else if (tool === 'bag') this.M[ITEM.bag].copy(m).multiply(this.t.makeTranslation(0.3, 0.2, -0.3));
        else m.multiply(this.t.makeRotationZ(0.7 * w));
      }
      if (L) {
        const spin = calm ? 0.6 : now / 900, k = p.look === 'hacker' ? (1 - 0.35 * mv) * (1 - lie) : 0;
        if (cit) this.M[B.charm].copy(fore).multiply(this.t.makeTranslation(0.5, JOINT.handY - 0.7, -palm[2] - 0.2)).multiply(this.t.makeRotationZ(-J.a2 - lean)).multiply(this.t.makeTranslation(0.7, 0.5, 0)).multiply(this.t.makeScale(full, full, full));
        else this.M[B.charm].copy(fore).multiply(this.t.makeTranslation(1.5, JOINT.handY - 0.9, z)).multiply(this.t.makeRotationZ(-J.a2)).multiply(this.t.makeTranslation(0.4, 2.3 + (calm ? 0 : Math.sin(now / 480) * 0.25), 0)).multiply(this.t.makeRotationY(spin)).multiply(this.t.makeRotationZ(0.6)).multiply(this.t.makeScale(k, k, k));
      }
    }
    // Held in both hands: between them, in front of the chest.
    if (tool === 'book') this.M[ITEM.book].copy(chest).multiply(this.t.makeTranslation(4.9, 18.7, 0)).multiply(this.t.makeRotationZ(-0.7));
    else if (tool === 'camera') this.M[ITEM.camera].copy(chest).multiply(this.t.makeTranslation(mouth + 1.7, JOINT.shY - P![FY] * REACH.arm * 0.97 + 0.3, 0));
    else if (tool === 'broom') this.M[ITEM.broom].copy(chest).multiply(this.t.makeTranslation(A.bx, A.by, 0.3)).multiply(this.t.makeRotationZ(Math.atan2(A.bx - 4.2 - 0.5 * (P![FX] - 3.4) / 1.3, 18.4 - A.by)));
    if (tool && tool !== 'cup') this.M[ITEM[tool]].multiply(this.t.makeScale(shown, shown, shown));
    const g = P ? (tool === 'cup' ? shown : 0) : idle && GESTURE[idle.g].sip ? idle.k : 0; this.M[B.held].multiply(this.t.makeScale(g, g, g)); this.busy = (1 - g) * (1 - wu * (P && P[PROP] ? 1 : 0)) * (1 - lie);
    if (o.climb) this.climb(p, o.climb, m.yaw, u, h);
    if (o.hold) this.hold(p, o.hold, m.yaw, u, h);
  }

  /** On a ladder: arms and legs go to the rungs climb.ts says, whatever the walk or a pose had them do. Blends in as they take hold
   *  and out again on the roof. */
  private climb(p: Person, on: OnLadder, yaw: number, u: number, h: number) {
    const z0 = (p.z ?? 0) * SH, C = climbPose(on, z0, this.C); if (C.k <= 0) return;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), was = LIMBS.map((b, i) => this.old[i].copy(this.M[b])), k = C.k, t = this.t, v = this.v;
    /** A hold on the ladder, in figure units of the body (x forward, y up, z right). */
    const local = (q: { a: number; y: number; o: number }, dy: number, to: THREE.Vector3) => { const x = on.x - on.dx * q.o - on.dy * q.a - p.x, y = on.y - on.dy * q.o + on.dx * q.a - p.y; return to.set((x * cy + y * sy) / u, (q.y + dy - z0) / h, (-x * sy + y * cy) / u); };
    // The body goes up in pushes, its weight over the foot that pushes, and turns a little into every reach.
    const s = C.reach, grip = Math.min(part(on.on, 0.3, 1), 1 - part(on.over, 0.5, 1)), hipY = JOINT.hipY + (C.heave * RUNG.gap) / h - 2.6 * C.crouch, hipZ = -0.45 * s, lean = -0.07 * grip - 0.5 * C.crouch;
    this.M[B.hips].copy(this.root).multiply(t.makeTranslation(0, hipY, hipZ)).multiply(t.makeRotationY(-0.07 * s)).multiply(t.makeRotationX(0.06 * s)).multiply(t.makeRotationZ(lean * 0.35)).multiply(t.makeTranslation(0, -JOINT.hipY, 0));
    const body = this.b.makeTranslation(0, hipY, hipZ).multiply(t.makeRotationZ(lean)).multiply(t.makeRotationY(0.13 * s)).multiply(t.makeRotationX(-0.08 * s)).multiply(t.makeTranslation(0, -JOINT.hipY, 0));
    this.M[B.chest].copy(this.root).multiply(body);
    // Eyes on the next rung: up on the way up, down past the shoulder on the way down.
    this.M[B.head].copy(this.M[B.chest]).multiply(t.makeTranslation(0, JOINT.neckY, 0)).multiply(t.makeRotationY((on.up ? -0.1 : -0.55) * grip - 0.1 * s)).multiply(t.makeRotationZ((on.up ? 0.26 : -0.34) * grip - lean * 0.6)).multiply(t.makeTranslation(0, -JOINT.neckY, 0));
    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1, f = C.feet[i], a = C.hands[i], l1 = JOINT.hipY - JOINT.kneeY, l2 = JOINT.kneeY - JOINT.ankleY;
      // A foot stands on the ball, so the ankle is behind the rung; standing free it is under the hip.
      const flat = part(f.hold.y < 0.02 || f.hold.o < -0.04 ? 1 : 0, 0, 1), to = local(f.hold, 0, v[0]); to.x -= 1.5 * (1 - flat); to.y += JOINT.ankleY;
      to.lerp(v[1].set(side * 0.35, JOINT.ankleY, side * JOINT.legZ), f.free); to.y += f.lift / h;
      const hip = v[1].set(0, hipY, hipZ + side * JOINT.legZ);
      // Knees go out to the sides, clear of the rungs.
      this.bend(i ? B.legR : B.legL, i ? B.shinR : B.shinL, hip, to, l1, l2, v[2].set(1, 0.25, side * 0.62 * (1 - f.free)), 1, JOINT.hipY, JOINT.kneeY, side * JOINT.legZ);
      const air = Math.sin(Math.PI * f.hold.air) * (1 - f.free);
      this.M[i ? B.footR : B.footL].copy(this.root).multiply(t.makeTranslation(to.x, to.y, to.z)).multiply(t.makeRotationY(-side * 0.16)).multiply(t.makeRotationZ(0.12 * (1 - flat) * (1 - f.free) - 0.5 * air)).multiply(t.makeTranslation(0, -JOINT.ankleY, -side * JOINT.legZ));
      // The palm, not the wrist, is what goes to the rung.
      const palm = 1.5 * (1 - a.free), hand = local(a.hold, 0, v[0]).lerp(v[1].set(0.5, JOINT.handY + 0.1, side * (JOINT.shZ + 0.5)), a.free), sh = v[1].set(0, JOINT.shY, side * JOINT.shZ).applyMatrix4(body);
      this.bend(i ? B.armR : B.armL, i ? B.foreR : B.foreL, sh, hand, JOINT.shY - JOINT.elbowY, JOINT.elbowY - JOINT.handY + palm, v[2].set(-0.5, -1, side * 0.55), -1, JOINT.shY, JOINT.elbowY, side * JOINT.shZ);
    }
    if (k < 1) LIMBS.forEach((b, i) => { const e = this.M[b].elements, w = was[i].elements; for (let j = 0; j < 16; j++) e[j] = w[j] + (e[j] - w[j]) * k; });
    // Nothing in the hands.
    for (const b of [B.held, B.charm, ...ITEMS.map((n) => ITEM[n])]) this.M[b].multiply(t.makeScale(1 - k, 1 - k, 1 - k));
    this.busy *= 1 - k;
  }
  /** Climbing in or out of a van: the hips, hands, knees and feet go where bodyTrack.ts says, whatever the walk had them do. */
  private hold(p: Person, on: NonNullable<Person['o']['hold']>, yaw: number, u: number, h: number) {
    const B0 = on.body, k = B0.k; if (k <= 0) return;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cd = Math.cos(on.dir), sd = Math.sin(on.dir), was = LIMBS.map((b, i) => this.old[i].copy(this.M[b])), t = this.t, v = this.v;
    /** A point of the van, in figure units of the body (x forward, y up, z right). */
    const local = (q: readonly [number, number, number], to: THREE.Vector3) => { const x = on.x + (cd * q[0] - sd * q[1]) / 8 - p.x, y = on.y + (sd * q[0] + cd * q[1]) / 8 - p.y; return to.set((x * cy + y * sy) / u, (q[2] * VAN_BODY.high) / h, (-x * sy + y * cy) / u); };
    const hips = local(B0.hip, new THREE.Vector3()), curl = Math.max(0, B0.pitch - 0.5);
    this.M[B.hips].copy(this.root).multiply(t.makeTranslation(hips.x, hips.y, hips.z)).multiply(t.makeRotationZ(-B0.pitch * 0.55)).multiply(t.makeTranslation(0, -JOINT.hipY, 0));
    // The back rounds a little over the hips as it bends.
    const body = this.b.makeTranslation(hips.x + 0.5 * curl, hips.y + 0.3 * curl, hips.z).multiply(t.makeRotationZ(-B0.pitch)).multiply(t.makeRotationY(-B0.turn * 0.22)).multiply(t.makeTranslation(0, -JOINT.hipY, 0));
    this.M[B.chest].copy(this.root).multiply(body);
    this.M[B.head].copy(this.M[B.chest]).multiply(t.makeTranslation(0, JOINT.neckY, 0)).multiply(t.makeRotationZ(B0.nod)).multiply(t.makeRotationY(-B0.turn * 0.9)).multiply(t.makeTranslation(0, -JOINT.neckY, 0));
    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1, f = B0.feet[i], a = B0.hands[i], l1 = JOINT.hipY - JOINT.kneeY, l2 = JOINT.kneeY - JOINT.ankleY, down = Math.min(1, f.flex / 1.2);
      const to = local(f.at, v[0]); to.y += JOINT.ankleY * (1 - down);
      const hip = v[1].set(hips.x, hips.y, hips.z + side * JOINT.legZ);
      this.bend(i ? B.legR : B.legL, i ? B.shinR : B.shinL, hip, to, l1, l2, down > 0 ? kneel(hip, to, l1, l2, to.y + 1, side, down, v[2]) : v[2].set(1, 0, side * 0.3), 1, JOINT.hipY, JOINT.kneeY, side * JOINT.legZ);
      this.M[i ? B.footR : B.footL].copy(this.root).multiply(t.makeTranslation(to.x, to.y, to.z)).multiply(t.makeRotationY(-side * 0.16)).multiply(t.makeRotationZ(-f.flex)).multiply(t.makeTranslation(0, -JOINT.ankleY, -side * JOINT.legZ));
      // A free arm hangs from the shoulder whichever way the chest leans, a little bent and ahead.
      const sh = v[1].set(0, JOINT.shY, side * JOINT.shZ).applyMatrix4(body), rest = v[8].set(sh.x + 1.6, sh.y - (JOINT.shY - JOINT.handY) * 0.94, sh.z + side * 0.7), hand = a.free >= 1 ? v[0].copy(rest) : local(a.at, v[0]).lerp(rest, a.free);
      this.bend(i ? B.armR : B.armL, i ? B.foreR : B.foreL, sh, hand, JOINT.shY - JOINT.elbowY, JOINT.elbowY - JOINT.handY + 1.2 * (1 - a.free), v[2].set(-0.7, -0.5, side * 0.8), -1, JOINT.shY, JOINT.elbowY, side * JOINT.shZ);
    }
    if (k < 1) LIMBS.forEach((b, i) => { const e = this.M[b].elements, w = was[i].elements; for (let j = 0; j < 16; j++) e[j] = w[j] + (e[j] - w[j]) * k; });
    for (const b of [B.held, B.charm, ...ITEMS.map((n) => ITEM[n])]) this.M[b].multiply(t.makeScale(1 - k, 1 - k, 1 - k));
    this.busy *= 1 - k;
  }
  /** Two bones from `from` to `to` (body units) with the joint between them out towards `pole`. `front`: which side of the limb faces
   *  that way, 1 a knee, -1 an elbow. `y1`, `y2`, `z`: where the two joints are in the rest pose. */
  private bend(up: number, low: number, from: THREE.Vector3, to: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, front: number, y1: number, y2: number, z: number) {
    const [, , , d, mid, out] = this.v, max = (l1 + l2) * 0.998; d.subVectors(to, from); let n = d.length(); if (n > max) { to.copy(from).addScaledVector(d, max / n); n = max; } d.normalize();
    out.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
    const x = (l1 * l1 + n * n - l2 * l2) / (2 * n); mid.copy(from).addScaledVector(d, x).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - x * x)));
    this.bone(up, from, mid, out, front, y1, z); this.bone(low, mid, to, out, front, y2, z);
  }
  /** The bone whose rest joint is at (0, `y`, `z`) with its limb straight down, from `a` towards `b`, its front turned to `out`. */
  private bone(i: number, a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3, front: number, y: number, z: number) {
    const X = this.v[6], Y = this.v[7].subVectors(a, b).normalize(), Z = this.v[8]; X.copy(out).multiplyScalar(front).addScaledVector(Y, -front * out.dot(Y)).normalize(); Z.crossVectors(X, Y);
    this.M[i].copy(this.root).multiply(this.t.makeBasis(X, Y, Z).setPosition(a)).multiply(this.t.makeTranslation(0, -y, -z));
  }

  /** What comes and goes: a hunter kit's extras, and whatever the right hand holds. */
  private wear(k: Folk, p: Person) {
    const kit = p.look === 'hunter' ? KIT[HUNTER_KITS[hunterKitOf(p.o.app)].key] : null, has = (b: string) => !!kit && (k === 'marshal' ? b === 'hatA' || b === 'prop' : kit.includes(b));
    if (kit) for (const h of ['hatA', 'hatB', 'hatC', 'hatD'] as const) { if (has(h)) this.M[B[h]].copy(this.M[B.head]); else this.M[B[h]].makeScale(0, 0, 0); }
    const m = this.M[B.prop];
    if (kit) {
      const gun = this.M[ARM].copy(this.M[B.foreR]), k1 = p.o.climb ? this.C.k : 0;
      if (k1 > 0) {
        // Both hands are on the ladder: it hangs across the back, over the power pack.
        const back = this.b.copy(this.M[B.chest]).multiply(this.t.makeTranslation(-4.6, 16.2, 0)).multiply(this.t.makeRotationX(0.55)); if (k !== 'marshal') back.multiply(this.t.makeRotationZ(Math.PI / 2 + 0.5));
        const e = gun.elements, w = back.multiply(this.t.makeTranslation(-0.5, -12.1, -3.05)).elements; for (let j = 0; j < 16; j++) e[j] += (w[j] - e[j]) * k1;
      }
    }
    if (kit) { if (has('charm')) this.M[B.charm].copy(this.M[B.chest]); if (has('prop')) m.copy(this.M[B.chest]); else m.makeScale(0, 0, 0); return; }
    // A cane or a tool goes where the right hand is: a cane stays upright, a tool turns with the arm. A cup, or a pose that needs the hand, takes its place.
    m.copy(this.M[B.foreR]).multiply(this.t.makeTranslation(0.3, JOINT.handY, (scan(CAST[k].who)?.palm ?? PALM)[2] + 0.2)); if (k === 'nobleF' || k === 'nobleM') { const e = m.elements, r = this.root.elements; for (let i = 0; i < 12; i++) if (i % 4 < 3) e[i] = r[i]; }
    const g = this.busy * (AT_WORK.has(k) ? 1 - Math.min(1, p.a.moving * 2) : 1); if (g < 1) m.multiply(this.t.makeScale(g, g, g));
  }
  private bird(row: number, b: Fowl, now: number) {
    const c = Math.cos(b.dir), n = Math.sin(b.dir), s = 1 / 75, fly = b.flap || b.z > 0.95, beat = b.flap ? Math.sin(now / 55 + b.x * 9) * 0.9 : fly ? 0.12 : 0;
    this.root.set(c * s, 0, -n * s, b.x, 0, s, 0, b.z / 0.61237, n * s, 0, c * s, b.y, 0, 0, 0, 1);
    this.M[BIRD.body].copy(this.root);
    // Heads dip to peck; wings fold against the body on the ground.
    this.M[BIRD.head].copy(this.root).multiply(this.t.makeTranslation(1.1 + b.peck * 0.6, 3 - b.peck * 1.2, 0)).multiply(this.t.makeRotationZ(-b.peck * 0.9)).multiply(this.t.makeTranslation(-1.1, -3, 0));
    for (const w of [-1, 1]) {
      const m = this.M[w < 0 ? BIRD.wingL : BIRD.wingR].copy(this.root).multiply(this.t.makeTranslation(-0.3, 2.8, w));
      if (fly) m.multiply(this.t.makeRotationX(-w * beat)).multiply(this.t.makeScale(1, 1, 1.5)); else m.multiply(this.t.makeRotationY(w * 1.25)).multiply(this.t.makeRotationX(w * 1.1)).multiply(this.t.makeScale(1, 1, 0.8));
      m.multiply(this.t.makeTranslation(0.3, -2.8, -w));
    }
    this.write(row, 4);
    this.slot(row, SLOT.top, '#a9a6bd'); this.slot(row, SLOT.trim, '#5f5b78'); this.slot(row, SLOT.rim, '#c8c0ff', 0.5); this.misc(row, b.alpha, 1, -9, b.x, 0, b.y);
  }

  /** The backdoor in its wall. The leaf hangs on the post away from the camera, so open it never hides who goes through. */
  private backdoor(row: number, d: NonNullable<Extras['door']>) {
    const m = this.M[0].set(d.nx, 0, -d.ny, d.x, 0, 1, 0, 0, d.ny, 0, d.nx, d.y, 0, 0, 0, 1), hinge = (d.nx ? -1 : 1) * DOOR.half;
    this.M[1].copy(m).multiply(this.t.makeTranslation(0.08, 0, hinge)).multiply(this.t.makeRotationY(-Math.sign(hinge) * d.open * 1.75)).multiply(this.t.makeTranslation(-0.08, 0, -hinge));
    if (d.shed) this.M[2].copy(m); else this.M[2].makeScale(0, 0, 0);
    this.write(row, 3);
    this.slot(row, SLOT.glow, '#fff0c4', 0.06 + 1.1 * d.open); this.slot(row, SLOT.trim, d.way ? PAL.mint : PAL.amber); this.slot(row, SLOT.rim, '#8fb8ff', 0.4);
    this.misc(row, 1, 1, -9, d.x + d.nx * 0.3, 0, d.y + d.ny * 0.3);
  }
  /** Somebody's front door, and the lit hallway behind it while it is open. */
  private front(row: number, d: FrontDoor & { open: number; alpha: number }) {
    // Hinged on the side you don't look towards, so it swings out of the way of the hallway.
    const m = this.M[0].set(d.nx, 0, -d.ny, d.x, 0, 1, 0, 0, d.ny, 0, d.nx, d.y, 0, 0, 0, 1), side = d.nx ? 1 : -1, hinge = side * FRONT.half;
    this.M[1].copy(m).multiply(this.t.makeTranslation(0.018, 0, hinge)).multiply(this.t.makeRotationY(side * d.open * 1.5)).multiply(this.t.makeTranslation(-0.018, 0, -hinge));
    // Nothing is behind a shut door.
    for (const i of [2, 3]) if (d.open > 0.01 && (i === 3) === (d.nx > 0)) this.M[i].copy(m); else this.M[i].makeScale(0, 0, 0);
    this.write(row, 4);
    const [leaf, frame] = FRONT_PAINT[d.id % FRONT_PAINT.length];
    this.slot(row, SLOT.top, leaf); this.slot(row, SLOT.trim, frame); this.slot(row, SLOT.rim, '#8fb8ff', 0.25);
    const [paper, coat] = HALL_PAINT[(d.id * 5 + 1) % HALL_PAINT.length]; this.slot(row, SLOT.legs, paper); this.slot(row, SLOT.boots, coat);
    this.misc(row, d.alpha, 1, -9, d.x + d.nx * 0.3, 0, d.y + d.ny * 0.3);
  }
  /** How a vehicle leans on its springs: nose up as it pulls away, down as it brakes, out of a bend, and what somebody climbing in does to it. */
  private ride = new Map<string, { x: number; y: number; dir: number; at: number; v: number; p: number; pv: number; r: number; rv: number }>();
  private lean = { pitch: 0, roll: 0 };
  private springs(v: Van, now: number) {
    const out = this.lean, key = `${v.kind ?? 'van'}${v.seed}`; out.pitch = v.rock?.pitch ?? 0; out.roll = v.rock?.roll ?? 0;
    let m = this.ride.get(key); if (!m || now - m.at > 500 || now < m.at) { if (this.ride.size > 60) this.ride.clear(); m = { x: v.x, y: v.y, dir: v.dir, at: now, v: 0, p: 0, pv: 0, r: 0, rv: 0 }; this.ride.set(key, m); return out; }
    const dt = (now - m.at) / 1000;
    if (dt > 0.004) {
      const speed = Math.min(6, Math.hypot(v.x - m.x, v.y - m.y) / dt), was = m.v, spin = turnOf(v.dir - m.dir) / dt; m.v += (speed - m.v) * Math.min(1, dt * 9);
      const push = Math.max(-0.035, Math.min(0.035, ((m.v - was) / dt) * 0.009)), out2 = Math.max(-0.03, Math.min(0.03, -spin * m.v * 0.006));
      for (let left = dt; left > 0; left -= 0.016) { const q = Math.min(0.016, left); m.pv += ((push - m.p) * 130 - m.pv * 9) * q; m.p += m.pv * q; m.rv += ((out2 - m.r) * 130 - m.rv * 9) * q; m.r += m.rv * q; }
      m.x = v.x; m.y = v.y; m.dir = v.dir; m.at = now;
    }
    out.pitch += m.p; out.roll += m.r; return out;
  }
  private van(row: number, v: Van, now: number, calm: boolean) {
    const c = Math.cos(v.dir), n = Math.sin(v.dir), kind = v.kind ?? 'van';
    // Vehicles are modelled in tiles (an eighth of a cell), and drawn a little tall like the people beside them.
    const s = 1 / 8, hum = Math.sin(now / 70 + v.seed) * 0.006, up = kind === 'bike' ? 1.5 : 1.28, w = kind === 'bike' ? 1.3 : 1;
    this.M[0].set(c * s * w, 0, -n * s * w, v.x, 0, s * up, 0, hum * s, n * s * w, 0, c * s * w, v.y, 0, 0, 0, 1);
    const lean = calm ? NO_LEAN : this.springs(v, now); if (lean.pitch || lean.roll) this.M[0].multiply(this.t.makeTranslation(0, 0.5, 0)).multiply(this.t.makeRotationZ(lean.pitch)).multiply(this.t.makeRotationX(lean.roll)).multiply(this.t.makeTranslation(0, -0.5, 0));
    // Cars differ: some carry a loaded rack, some grew fins, most are plain.
    const extra = kind === 'car' ? v.seed % 4 : 9; for (const [b, on] of [[CAR.rack, extra === 1], [CAR.fins, extra === 2]] as const) { if (on) this.M[b].copy(this.M[0]); else this.M[b].makeScale(0, 0, 0); }
    if (kind === 'corp') {
      // The back door on the side you see, hinged at its front edge, and the dark behind it.
      const o = v.open ?? 0, side = c - n >= 0 ? 1 : -1;
      if (o > 0.01) { this.M[CORP.door].copy(this.M[0]).multiply(this.t.makeTranslation(CORP.hinge, 0, side * 1.09)).multiply(this.t.makeRotationY(side * o * 1.3)); this.M[CORP.hole].copy(this.M[0]).multiply(this.t.makeTranslation(CORP.hinge - 0.61, 0, 0)).multiply(this.t.makeRotationY(side > 0 ? 0 : Math.PI)); }
      else { this.M[CORP.door].makeScale(0, 0, 0); this.M[CORP.hole].makeScale(0, 0, 0); }
    }
    if (kind === 'van') {
      // The back doors swing round to the sides, the driver's forward; what is behind them shows only then.
      const rear = v.rear ?? 0, cab = v.cab ?? 0, hide = (...b: number[]) => { for (const i of b) this.M[i].makeScale(0, 0, 0); };
      if (rear > 0.01) { this.M[VAN.hull].makeScale(0, 0, 0); for (const [b, s] of [[VAN.rearL, -1], [VAN.rearR, 1]] as const) this.M[b].copy(this.M[0]).multiply(this.t.makeTranslation(VAN.rear.x, 0, s * VAN.rear.z)).multiply(this.t.makeRotationY(-s * rear * 1.9)); this.M[VAN.bed].copy(this.M[0]); } else { hide(VAN.rearL, VAN.rearR, VAN.bed); this.M[VAN.hull].copy(this.M[0]); }
      if (cab > 0.01) { const q = v.side ?? -1; this.M[VAN.cab].copy(this.M[0]).multiply(this.t.makeTranslation(VAN.door.x, 0, -q * VAN.door.z)).multiply(this.t.makeRotationY(q * cab * 1.15)); this.M[VAN.seat].copy(this.M[0]); if (q > 0) this.M[VAN.seat].multiply(this.t.makeTranslation(0, 0, 1.2 - VAN.door.z)); } else hide(VAN.cab, VAN.seat);
    }
    this.write(row, kind === 'van' ? VAN.bones : 3);
    const blink = v.hazard && Math.floor(now / 400) % 2 === 0;
    this.slot(row, SLOT.top, v.body); this.slot(row, SLOT.trim, v.stripe); this.slot(row, SLOT.glow, kind === 'taxi' ? '#ffb52e' : kind === 'car' ? [PAL.cyan, PAL.magenta, PAL.mint][v.seed % 3] : kind === 'bike' ? v.body : v.stripe); this.slot(row, SLOT.skin, v.hazard ? (blink ? '#ffb020' : '#5a4020') : '#fff0c8', 0.25 + 0.75 * v.lamp); this.slot(row, SLOT.hair, v.hazard ? (blink ? '#ffb020' : '#5a2020') : '#ff3b4a', 0.25 + 0.75 * v.lamp);
    if (v.rider) { this.slot(row, SLOT.legs, blend(v.rider.jacket, PAL.creamShade, 0.3)); this.slot(row, SLOT.boots, v.rider.skin); }
    this.slot(row, SLOT.rim, '#8fb8ff', 0.6); this.misc(row, v.alpha, 1, -9, v.x, 0, v.y);
  }
}
