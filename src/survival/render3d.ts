// Three.js renderer for the survival PoC: the same district the 2D renderer draws, as real geometry.
// It only draws the world (ground, buildings, props, people, light). Badges, bubbles, rings and arrows
// stay on the 2D canvas above it. The camera is an orthographic one that matches render.ts `toScreen`
// exactly, so taps, overlays and the HUD line up without any change.
import * as THREE from 'three';
import { STAIR } from './stairs';
import { PUDDLES, puddleDepth } from './puddles';
import { MIRRORED, Mirror, WATER, WATER_GLSL, WATER_VERT, basinGeometry } from './water';
import { Post3D } from './post3d';
import { DAY_LIGHT } from './grade';
import { NIGHT_LOOK, dressDistrict, dressLights, nearestNeons, pickNeons, signGlow, type DressLight, type NeonCand } from './dressing';
import { Fx3D, fxSceneFrom } from './fx3d';
import type { SmokeFx } from './smoke';
import { drawGlyph } from './icons';
import { HeadPart, MAX_HEAD_PARTS } from './figure';
import { Stage3D, StageFrame } from './stage3d';
import { NOIR } from './neon';
import { type PlaceKind, stateAt } from './places';
import { ROOM_GLOW, signLevel } from './dollhouse/glow';
import { LADDER, LADDER_BAR, LADDER_NIGHT_GLOW, ladderPieces } from './ladder';
import { DEN, cableAt, type Roofs } from './roofs';
import { SCALE } from './world';
import { BOOTH } from './props';
import { COVER, GLASS, GLASS_GLSL, type Glass } from './glass';
import { SIGHT, SIGHT_GLSL, overRoom, type RoomBox } from './sight';
import { TownBuilder, type Town } from './dollhouse/town';
import { HOLE } from './dollhouse/frontDoor';
import { outlineDetail, outlineRooms } from './dollhouse/outline';
import { drain, inside, type Steps } from './work';
import { PAL } from './dollhouse/look';
import { withDetail } from './dollhouse/clay';
import { Actors, probe, type Extras, type Person, type Van } from './dollhouse/actors';
import { Marks3D, type FxList } from './dollhouse/marks';
export type { StageFrame } from './stage3d';

/** A box a 2D prop function drew, recorded: cell units on the ground, heights in stories. */
export type RecBox = { x0: number; y0: number; x1: number; y1: number; b: number; h: number; top: string; left: string; glow?: string; o?: number;
  /** A dumpster's lid (decision 173): its cell. Lids are their own small mesh so the one you're in can lift. */ lid?: [number, number] };
export type Bld = {
  x: number; y: number; st: number; wall: string; roof: string; cut: string; shop: boolean; glass: boolean;
  per: number; seedL: number; seedR: number; doorL: boolean; doorR: boolean; stripe: string; sign: string; /** What the room behind its door is. */ place?: PlaceKind;
  roofBox: 0 | 1 | 2; neon: string;
  /** Wall finish (decision 137, render.ts `Facade`): 0 plain, 1 brick, 2 corrugated, 3 siding, 4 panels, 5 stone,
   *  6 half-timber, 7 pilasters, 8 bands. Baked into the static mesh: nothing per frame. `noWin`: a blank wall
   *  (containers, tents, pillars). */
  face?: number; noWin?: boolean;
  /** The block's own character (city.ts LOOKS), '' for the district's usual houses. */
  look?: string;
};
/** `sway`: how much the wind moves it (foliage); `lo`: a 20-triangle ball for small things. */
export type Ball = { x: number; y: number; z: number; rx: number; ry: number; color: string; glow?: string; sway?: number; lo?: boolean };
export type Sign = { x: number; y: number; z: number; text: string; size: number; disc?: string; cell?: [number, number]; /** A room's sign: it is lit while the place is open. */ place?: PlaceKind };
/** A 2D drawing surface: a canvas in the browser, a recorded Skia picture on iOS and Android. */
export type Surface2D = { width: number; height: number; getContext(kind: '2d', o?: unknown): CanvasRenderingContext2D | null };
/**
 * How 2D drawings become GPU textures (decision 124). The browser uploads canvases directly; the native host
 * swaps these for Skia: it rasterises the recorded picture and uploads the pixels, because expo-gl only takes raw buffers.
 */
export const host3D = {
  surface: (): Surface2D => document.createElement('canvas'),
  texture: (s: Surface2D): THREE.Texture => new THREE.CanvasTexture(s as HTMLCanvasElement),
  /** Upload again after the surface was redrawn. */
  refresh: (t: THREE.Texture, _s: Surface2D): void => { t.needsUpdate = true; },
  /** The surface scaled down to w x h, as RGBA bytes. */
  pixels: (s: Surface2D, w: number, h: number): ArrayLike<number> => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(s as HTMLCanvasElement, 0, 0, w, h);
    return x.getImageData(0, 0, w, h).data;
  },
};
/** Give back the graphics memory of one part of a district. The picture on it goes too where it is its own (`userData.ownMap`): a
 *  phone never collects a texture nobody uses any more (expo-gl), and the ground's alone is about 35 MB. */
export function freePart(o: THREE.Mesh | THREE.Points | THREE.Sprite) {
  const mat = o.material as THREE.Material & { map?: THREE.Texture | null; uniforms?: Record<string, THREE.IUniform> };
  // Sprites share one geometry, and their pictures are kept (`texCache`).
  if (!(o instanceof THREE.Sprite)) o.geometry.dispose();
  // The ground's shader has its picture in a uniform, not in `map`.
  if (o.userData.ownMap) (mat.map ?? mat.uniforms?.map?.value as THREE.Texture | null | undefined)?.dispose();
  // Materials every district wears stay: dropping the last one drops its shaders, and the next district would compile them all again.
  if (!mat.userData.kept) mat.dispose();
}
type SignAt = { s: THREE.Sprite; cell?: [number, number]; size: number; place?: PlaceKind; /** 0 there, 1 stepped back (`inFront`), in between see-through (`signCovers`). */ away: number };
type Tile = { m: THREE.Mesh; u0: number; u1: number; v0: number; v1: number; /** Mirrored in the street: from `m0`, hanging down, up to `g1`. */ m0: number; g1: number };
type Booths = { mesh: THREE.Mesh; at: ReturnType<TownBuilder['booths']>; pos: Float32Array; nor: Float32Array; moved: ReturnType<TownBuilder['booths']>[number] | null; key: string };
type Lids = { mesh: THREE.Mesh; at: Map<number, { v0: number; n: number; x0: number; z0: number; x1: number; z1: number }>; base: Float32Array; lifted: number; key: string };
/** A district built off stage: all that `put` needs to swap it in within one frame. */
type Built = {
  sc: Scene3D; group: THREE.Group; map: THREE.Texture; avg: THREE.Color; facData: Uint8Array<ArrayBuffer>;
  fac: THREE.DataTexture; fog: THREE.DataTexture; sight: THREE.DataTexture; glass: THREE.DataTexture; detail: THREE.DataTexture; refl: THREE.Texture;
  signs: SignAt[]; tiles: Tile[];
  lids: Lids | null; booths: Booths | null; tapes: THREE.Mesh | null; halos: THREE.Points; dressL: DressLight[]; fountains: { x: number; y: number }[];
};
export function setHost3D(h: Partial<typeof host3D>) { Object.assign(host3D, h); }
/** What a host can change about the renderer. The native host passes its own GL context and turns MSAA and HDR off for a start. */
export type Opts3D = {
  context?: WebGLRenderingContext | WebGL2RenderingContext; antialias?: boolean; ldr?: boolean; dpr?: () => number; groundRes?: number;
  /** The world is drawn at this many device pixels per layout pixel at most and scaled up in the final pass (phones with 3x screens). */
  maxSceneDpr?: number;
  /** Called right before the frame's first GL call (the native host waits for the previous frame there). */
  beforeGL?: () => void;
  /** Redraw the figure sheet at most this often, in ms (sprites still move every frame; only their poses update less often). */
  figEveryMs?: number;
  /** Sun shadow map size (default 2048). Phones use less: every redraw is a full extra pass over the district. */
  shadowMap?: number;
  /** Dollhouse look: how finely its models are cut (1; phones use clay.ts PHONE_DETAIL). */
  detail?: number;
  /** What water mirrors (water.ts): the size of that picture next to the scene's, and how many frames one lasts. */
  mirror?: { size: number; every: number };
};
export type Scene3D = {
  key: string; CW: number; CH: number; ground: Surface2D; glassy: boolean;
  boxes: RecBox[]; blds: Bld[]; balls: Ball[]; signs: Sign[];
  trees: { x: number; y: number; seed: number }[]; lamps: { x: number; y: number }[];
  neon: { x: number; y: number; color: string; place?: PlaceKind }[];
  /** One byte per cell: 0 street, 1 paved, 2 grass, 3 solid building, 4 room you can look into. Drives baked AO and puddles. */
  surf?: Uint8Array;
  /** Dollhouse look only: what its builder needs on top (dollhouse/town.ts). */
  town?: Town;
  /** Roof gear (decision 174): what the roofs.ts rules use, drawn as they are. */
  gear?: Pick<Roofs, 'ladders' | 'cables' | 'dens'> & { /** Can anyone ever stand on this cell's roof? */ walk?: (x: number, y: number) => boolean; /** The house walls with the backdoor or somebody's front door in them: nothing else is built there. */ bare?: { x: number; y: number; face: 'S' | 'E'; /** A front door, with a hallway behind it. */ home?: true }[]; /** The house walls with a washing line (washline.ts). */ lines?: readonly { x: number; y: number; face: 'S' | 'E' }[] };
};
/** `fresh: false`: the sheet was not redrawn this frame (same people, poses kept), so it needn't be uploaded again. */
export type Figs = { canvas: Surface2D; cols: number; rows: number; /** The sheet holds nothing to show: `at` only places the shadows (dollhouse look). */ hidden?: boolean; at: { x: number; y: number; /** Storeys up (roofs, decision 174). */ z?: number }[]; fresh?: boolean;
  /** Per figure (same order as `at`): the detailed 3D head parts (figure.ts headParts) and which way it faces. */
  heads?: { parts: HeadPart[]; face: 1 | -1;
    /** Pose from figure.ts headPlacement: offset from the resting head spot (model units, right/up), size factor, clockwise tilt (rad), alpha; `show` false: the sprite keeps its own head. */
    dx?: number; dy?: number; scale?: number; tilt?: number; alpha?: number; show?: boolean }[] };
/** One part of a vehicle (decision 188), ready to draw: its footprint (four corners, cell units), base and height
 *  (stories), colours, and the colour it glows at night. The first part of a vehicle is its shadow (`h` 0). */
export type VehBox = { q: { x: number; y: number }[]; b: number; h: number; top: string; side: string; glow?: string };
export type VehFrame = { parts: VehBox[]; alpha: number };
export type Frame3D = {
  w: number; h: number; tw: number; camX: number; camY: number; cy: number; nightK: number; blackout: boolean;
  /** 0..1: the catch's cold grey grade (decision 163). */ caught?: number;
  now: number; dt: number; walls: Map<number, number>; kind: number; fog: Uint8Array | null; fogKey: string; figs: Figs;
  /** 0..1: how wet the ground is (puddles, reflections, overcast light). `rain`: 0..1, is it raining right now. `hour`: clock 0..24 for the sun's path. */
  wet?: number; rain?: number; hour?: number;
  /** The crew's hideout set (decision 159): shown instead of the district until it has sunk into the street. */
  stage?: StageFrame;
  /** The dumpster you peek out of (decision 173): its cell, how far its lid is up (0..1, `lift` stories at the edge) and the edge (0 +x, 1 +y, 2 -x, 3 -y). */
  /** The camera tapes are still on their shelf (hunters' HQ). */
  tapes?: boolean;
  binLid?: { x: number; y: number; k: number; side: number; lift: number; over?: number } | null;
  /** The phone booth you use (booth.ts): its cell, how far its door is open (0..1), and where you hold its receiver (cells, world height), if you do. */
  booth?: { x: number; y: number; door: number; held: { x: number; y: number; h: number } | null } | null;
  /** The close camera's dark (sight.ts): the light map (a new `rev` = it changed), you in cells, how dark out of sight, and the room lit alone. */
  sight?: { map: Uint8Array; rev: number; x: number; y: number; /** Cells at which the last light goes. */ far: number; dark: number; room: RoomBox | null; roomK: number; /** The room is a model of its own (a friend's flat): nothing of the city that stands on its floor is drawn. */ own?: boolean } | null;
  /** You are behind a building that turns to glass (glass.ts). */
  glass?: Glass | null;
  /** Smoke bomb clouds (decision 175, smoke.ts smokeFx) and whether reduced motion is on. */
  smoke?: SmokeFx[]; calm?: boolean;
  /** Traffic (decision 188): rebuilt every frame, a few hundred quads at most. */
  vehicles?: VehFrame[];
  /** The room you are in: which of its pieces still work for you (decision 223). */
  room?: { x: number; y: number; /** Its front area's cell. */ dx: number; dy: number; lit: number[] } | null;
  /** The dollhouse look (dollhouse/look.ts): people and vans as models instead of `figs` sprites and boxes. */
  people?: Person[]; vans?: Van[]; more?: Extras;
};

/** How far a booth's door swings open (radians). */
const BOOTH_SWING = 1.8;
/** World height of one 2D "story" (0.2 tile widths of screen height at a 30° camera). */
const KY = 0.61237, KX = 0.70711;
const SH = 0.2 / KY;
const MAXP = 60;

const colCache = new Map<string, THREE.Color>();
function col(c: string) {
  let k = colCache.get(c);
  if (!k) { k = new THREE.Color(c); colCache.set(c, k); }
  return k;
}
const BLACK = new THREE.Color(0, 0, 0);
/** The district's solid parts, nearest things first (three.js draws by `renderOrder`); effects start at 2. */
const DRAW = { booths: 0.05, lids: 0.1, thin: 0.2, town: 0.3, ground: 0.4, glass: 50 };

/** `k4`: brightness of the four corners (baked ambient occlusion); `gloss`: sky sheen and highlight; `sway`: wind; `n`: a normal to use instead of the face's. */
type QOpt = { alt?: THREE.Color; glow?: THREE.Color; cell?: [number, number, number]; dark?: number; k4?: [number, number, number, number]; gloss?: number; sway?: number; n?: V3; on?: number };
type V3 = [number, number, number];
/** Collects quads and balls into one vertex-coloured mesh. */
class Geo {
  pos: number[] = []; nor: number[] = []; col: number[] = []; alt: number[] = []; glow: number[] = []; cell: number[] = []; mat: number[] = []; on: number[] = []; idx: number[] = [];
  private v(p: V3, n: V3, c: THREE.Color, o: QOpt, k = 1) {
    const a = o.alt ?? c, g = o.glow ?? BLACK, ce = o.cell ?? [-1, -1, 0];
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]);
    this.col.push(c.r * k, c.g * k, c.b * k); this.alt.push(a.r * k, a.g * k, a.b * k);
    this.glow.push(g.r, g.g, g.b); this.cell.push(ce[0], ce[1], ce[2]); this.mat.push(o.gloss ?? 0, o.sway ?? 0); this.on.push(o.on ?? 0);
  }
  /** a, b along the bottom; c, d along the top (counter-clockwise from outside). `dark` shades the bottom edge. */
  quad(a: V3, b: V3, c: V3, d: V3, color: THREE.Color, o: QOpt = {}) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = this.pos.length / 3, n: V3 = o.n ?? [nx, ny, nz], k = o.dark ?? 1, q = o.k4;
    this.v(a, n, color, o, q ? q[0] : k); this.v(b, n, color, o, q ? q[1] : k); this.v(c, n, color, o, q ? q[2] : 1); this.v(d, n, color, o, q ? q[3] : 1);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, top: THREE.Color, side: THREE.Color, o: QOpt = {}, oTop: QOpt = o) {
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top, oTop === o && o.dark !== undefined ? { ...o, dark: 1 } : oTop);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], side, o);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], side, o);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], side, o);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], side, o);
  }
  ball(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: THREE.Color, o: QOpt = {}, lo = false) {
    const i0 = this.pos.length / 3, P = (lo ? BALL0 : BALL).pos, I = (lo ? BALL0 : BALL).idx;
    for (let i = 0; i < P.length; i += 3) {
      // Normals of an ellipsoid: the unit direction scaled by the inverse radii.
      const nx = P[i] / rx, ny = P[i + 1] / ry, nz = P[i + 2] / rz, l = Math.hypot(nx, ny, nz) || 1;
      this.v([cx + P[i] * rx, cy + P[i + 1] * ry, cz + P[i + 2] * rz], [nx / l, ny / l, nz / l], color, o, 0.82 + 0.18 * (P[i + 1] * 0.5 + 0.5));
    }
    for (const k of I) this.idx.push(i0 + k);
  }
  build() { return drain(this.steps()); }
  *steps(): Steps<THREE.BufferGeometry> {
    const g = new THREE.BufferGeometry();
    for (const [n, a, k] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['aAlt', this.alt, 3], ['aGlow', this.glow, 3], ['aCell', this.cell, 3], ['aMat', this.mat, 2], ['aOn', this.on, 1]] as const) { g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); yield; }
    g.setIndex(this.idx);
    return g;
  }
}
const ballGeo = (detail: number) => {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.getAttribute('position').array as Float32Array;
  // Weld the vertices so the ball shades smoothly.
  const map = new Map<string, number>(), pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < p.length; i += 3) {
    const k = `${p[i].toFixed(4)},${p[i + 1].toFixed(4)},${p[i + 2].toFixed(4)}`;
    let j = map.get(k);
    if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(p[i], p[i + 1], p[i + 2]); }
    idx.push(j);
  }
  return { pos, idx };
};
const BALL = ballGeo(1), BALL0 = ballGeo(0);

// ---------- shaders ----------
const NEONS = NIGHT_LOOK.shaderLights;
/** Walls down: every building vertex is scaled by its cell's height factor; a factor of 0 hides the cell. */
/** How many people thin props make way for. */
const WHO = 16;
/** A block that stands, with its front door ajar: the height factor its texel says it with. */
const AJAR = 254;
const VERT_FAC = `
  float fK = aCell.x < 0.0 ? 1.0 : texture2D(uFac, aCell.xy).r;
  // 3 and up (dollhouse look): the trim of a lowered block, sitting on it at (z - 3) times its height; gone while the block stands. From 10 up: the same, but only while enough wall is left to carry it.
  if (aCell.z > 2.9) { bool tall = aCell.z > 9.9; float H = aCell.z - (tall ? 10.0 : 3.0); transformed.y = fK < 0.02 || fK >= 0.97 || (tall && H * fK < 0.42) ? -500.0 : transformed.y + H * fK; }
  // 2.4 to 2.8: a piece of wall where somebody's front door is (homes.ts), and of the trim on it (2.6). Gone while the door is ajar (AJAR).
  else if (aCell.z > 2.3) { if (fK < 0.02 || (fK > 0.994 && fK < 0.998) || (aCell.z > 2.55 && fK < 0.97)) transformed.y -= 500.0; else transformed.y *= fK; }
  else if (aCell.z < -0.5) { if (fK >= 0.02 && fK < 0.97) transformed.y = -500.0; } // the inside of a place: not while its roof is on its way down, or lies low on it
  else if (fK < 0.02 || (aCell.z > 0.5 && fK < 0.97 && aCell.z < 1.5) || (aCell.z > 1.5 && fK < 0.45)) transformed.y -= 500.0; else transformed.y *= fK;`;
/**
 * Lamp and neon light at a point. Street lamps stand on a regular lattice, so the nearest one is found with arithmetic.
 * It runs per vertex for walls, props and people, and once per district into a light map for the ground: never per pixel.
 */
const cityFn = (n: number, P: string, C: string, lamp: string, guard: string) => `
  vec3 cityLight(vec3 p, vec3 n) {
    vec3 acc = vec3(0.0);
    ${guard}
    {
      vec2 q = p.xz - 0.15;
      vec2 c = floor(vec2(q.x + q.y, q.x - q.y) / 8.0 + 0.5);
      vec2 lp = vec2(c.x + c.y, c.x - c.y) * 4.0 + 0.15;
      vec3 L = vec3(lp.x, 0.95, lp.y) - p; float d = length(L);
      float att = 1.0 - smoothstep(0.2, 2.8, d); att *= att;
      if (lp.x < 0.0 || lp.y < 0.0 || lp.x > uGrid.x || lp.y > uGrid.y) att = 0.0;
      acc += vec3(1.0, 0.62, 0.28) * (att * (max(dot(n, L / d), 0.0) * 0.75 + 0.25) * ${lamp});
    }
    for (int i = 0; i < ${n}; i++) {
      vec3 L = ${P}[i] - p; float d = length(L);
      float att = 1.0 - smoothstep(0.1, 2.4, d); att *= att;
      acc += ${C}[i] * (att * (max(dot(n, L / d), 0.0) * 0.7 + 0.3));
    }
    return acc;
  }`;
/** GLSL twin of dressing.ts neonLevel(): a sign (`on` = its switch-on hour, 19..21) is dark until then, flickers for
 *  `flickerHours`, then burns steady until the morning. */
export const NEON_ON = `
  float neonOn(float on, float hr) {
    if (hr < on) return hr < ${NIGHT_LOOK.offHour.toFixed(1)} ? 1.0 : 0.0;
    float t = (hr - on) / ${NIGHT_LOOK.flickerHours.toFixed(3)};
    if (t >= 1.0) return 1.0;
    float v = sin((floor(hr * 120.0) + on * 97.0) * 12.9898) * 43758.5453;
    return fract(v) < 0.2 + 0.8 * t * t ? 1.0 : ${NIGHT_LOOK.dim.toFixed(2)};
  }`;
const CITY = `uniform float uLamp; uniform float uNight; uniform vec2 uGrid; uniform vec3 uNeonP[${NEONS}]; uniform vec3 uNeonC[${NEONS}];
  ${cityFn(NEONS, 'uNeonP', 'uNeonC', 'uLamp', 'if (uNight < 0.01) return acc;')}`;
/** Cloud shadows: two sines drifting over the district, evaluated per vertex (the ground has a vertex per cell). */
const CLOUD = `uniform float uCloud; uniform float uTime;
  float cloud(vec2 p) { return 1.0 - uCloud * smoothstep(0.5, 0.95, sin(p.x * 0.19 + uTime * 0.06) * sin(p.y * 0.23 - uTime * 0.045 + p.x * 0.07) * 0.5 + 0.5); }`;
const BAKE_N = 24;
/** Detail map texels per cell (ambient occlusion, sky occlusion, puddles) and reflection map texels per cell. */
const DS = 8, RS = 12;
const LAMP_H = 0.55 / KY;

const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Colour of a black body at T kelvin (Tanner Helland's fit), linear, peak 1. Used for the sun through the day. */
function kelvin(T: number, out: THREE.Color) {
  const t = T / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (v: number) => Math.min(1, Math.max(0, v / 255));
  return out.setRGB(c(r), c(g), c(b), THREE.SRGBColorSpace);
}
/** Two passes of a box blur: a cheap, wide, smooth falloff. */
function blur(a: Float32Array, W: number, H: number, r: number) {
  const t = new Float32Array(a.length), n = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++) {
      const o = y * W; let s = 0;
      for (let x = -r; x <= r; x++) s += a[o + Math.min(W - 1, Math.max(0, x))];
      for (let x = 0; x < W; x++) { t[o + x] = s / n; s += a[o + Math.min(W - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
    }
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += t[Math.min(H - 1, Math.max(0, y)) * W + x];
      for (let y = 0; y < H; y++) { a[y * W + x] = s / n; s += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x]; }
    }
  }
}

/** How far a sign's sprite is pulled toward the camera, so its own wall never clips it. */
const SIGN_PULL = 0.35;
/** Does somebody at `p` cover the sign at `at` on screen, or stand so close under it that their head reaches into it?
 *  Whoever is behind its house doesn't count. A person is 0.55 tall and about 0.24 wide. */
export function inFront(p: { x: number; y: number; z?: number }, at: { x: number; y: number; z: number }, size: number): boolean {
  return nearer(p, at) && meetsSign(p, at, size);
}
/** Does the sign at `at` hang between the camera and somebody at `p`, over their body? */
export const signCovers = (p: { x: number; y: number; z?: number }, at: { x: number; y: number; z: number }, size: number): boolean => !nearer(p, at) && meetsSign(p, at, size);
/** Closer to the camera than the wall or pole the sign hangs on. */
const nearer = (p: { x: number; y: number }, at: { x: number; z: number }) => p.x + p.y >= at.x + at.z - 2 * KY * SIGN_PULL - 0.1;
/** Their body and the sign overlap on screen. */
function meetsSign(p: { x: number; y: number; z?: number }, at: { x: number; y: number; z: number }, size: number): boolean {
  const half = (size * 1.35) / KX / 2, foot = (p.z ?? 0) * SH;
  const up = (x: number, y: number, z: number) => y * 0.866 - (x + z) * 0.35355, sy = up(at.x, at.y, at.z);
  return Math.abs((p.x - p.y - at.x + at.z) * KX) < half + 0.12 && sy > up(p.x, foot, p.y) - half && sy < up(p.x, foot + 0.55, p.y) + half + 0.04;
}
/** Cut a hole from (x0, z0) to (x1, z1) into the flat ground, which has one quad a cell: the one it lies in becomes a ring of four
 *  round it. The outer corners stay the grid's own, so no seam opens. A hole across two cells is left out: the ground stays whole. */
export function openGround(g: THREE.BufferGeometry, CW: number, CH: number, x0: number, z0: number, x1: number, z1: number): boolean {
  const nx = CW, i = Math.floor(x0), j = Math.floor(z0);
  if (Math.floor(x1) !== i || Math.floor(z1) !== j) return false;
  const P = [...g.getAttribute('position').array], N = [...g.getAttribute('normal').array], T = [...g.getAttribute('uv').array], n = P.length / 3, at = (a: number, b: number) => b * (nx + 1) + a;
  const outer = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], own = new Set(outer), I = [...g.index!.array], idx: number[] = [];
  for (let q = 0; q < I.length; q += 3) if (!(own.has(I[q]) && own.has(I[q + 1]) && own.has(I[q + 2]))) idx.push(I[q], I[q + 1], I[q + 2]);
  if (I.length - idx.length !== 6) return false;
  for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) { P.push(x, 0, z); N.push(0, 1, 0); T.push(x / CW, 1 - z / CH); }
  for (let q = 0; q < 4; q++) { const r = (q + 1) % 4; idx.push(outer[q], n + q, outer[r], outer[r], n + q, n + r); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(idx);
  return true;
}
export class Renderer3D {
  /** Public so post-processing and effect modules can attach to them. */
  readonly r: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  /** Effects layer (HDR post, bloom, grade, weather and atmosphere particles). Off = the plain renderer, for A/B and frame-rate comparison. */
  fxOn = true; danger = 0;
  private post!: Post3D; private fx!: Fx3D; private mirror!: Mirror; private fountains: { x: number; y: number }[] = [];
  private sun = new THREE.DirectionalLight(0xffffff, 1);
  private U = {
    uNight: { value: 0 }, uLamp: { value: 0 }, uFac: { value: null as THREE.DataTexture | null }, uFog: { value: null as THREE.DataTexture | null },
    uGrid: { value: new THREE.Vector2(1, 1) }, uShadowM: { value: this.sun.shadow.matrix }, uShadowMap: { value: null as THREE.Texture | null }, uSMSize: { value: 2048 }, uMask: { value: null as THREE.Texture | null }, uLightMap: { value: null as THREE.Texture | null }, uCity: { value: 0 }, uSunDir: { value: new THREE.Vector3(-0.3, 0.72, 0.62).normalize() }, uSun: { value: new THREE.Color() },
    // Hemisphere ambient (sky above, ground below), light bounced off the ground, what glass and puddles mirror.
    uSky: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uBounce: { value: new THREE.Color() }, uSkyRefl: { value: new THREE.Color() },
    /** The comic ink (dollhouse look): the middle of the view, and 1 when post3d.ts draws the lines. */ uInk: { value: new THREE.Vector3(0, 0, 0) },
    /** The close camera's dark (sight.ts): the light map; you (cells) and how dark; the room and how much it is lit alone. */
    uSight: { value: null as THREE.DataTexture | null }, uEye: { value: new THREE.Vector4() }, uRoom: { value: new THREE.Vector4() }, uRoomK: { value: 0 }, uOwn: { value: 0 },
    uGlass: { value: null as THREE.DataTexture | null }, uGlassAt: { value: new THREE.Vector4() }, uGlassK: { value: 0 },
    uTime: { value: 0 }, uRoomGlow: { value: 0 }, uRoomAt: { value: new THREE.Vector4(-9, -9, -9, -9) }, uPieces: { value: new THREE.Vector4(1, 1, 1, 0) }, uGlow: { value: 0 }, uHour: { value: 12 }, uSignGlow: { value: 0 }, uWet: { value: 0 }, uCloud: { value: 0 }, uWind: { value: 1 },
    uDetail: { value: null as THREE.DataTexture | null }, uRefl: { value: null as THREE.Texture | null },
    uNeonP: { value: Array.from({ length: NEONS }, () => new THREE.Vector3(0, -99, 0)) },
    uNeonC: { value: Array.from({ length: NEONS }, () => new THREE.Color(0, 0, 0)) },
  };
  private district = new THREE.Group();
  private stage = new Stage3D(host3D);
  private cur: Scene3D | null = null;
  private facData = new Uint8Array(1);
  private fogKey = ''; private sightRev = -1;
  private signs: SignAt[] = [];
  private halos: THREE.Points | null = null;
  /** The camera tapes in the hunters' HQ (town.ts `tapes`): off the shelf once you have them. */
  private tapes: THREE.Mesh | null = null;
  /** The phone booths' doors and receivers in one mesh (town.ts `booths`), as they rest, and which booth is not at rest. */
  private booths: Booths | null = null;
  /** Every dumpster lid in one mesh; per lid its first vertex, vertex count and footprint, and its resting positions. */
  private lids: Lids | null = null;
  private figMesh: THREE.Mesh; private figTex: THREE.Texture | null = null; private figPos = new Float32Array(MAXP * 3); private figUV = new Float32Array(MAXP * 2);
  private figShadow: THREE.Mesh;
  /** Detailed heads (#53): every part of every head shares one unit sphere and one unit box, drawn as two instanced meshes. */
  private headSph: THREE.InstancedMesh; private headBox: THREE.InstancedMesh;
  private hM = new THREE.Matrix4(); private hC = new THREE.Color(); private hAxis = new THREE.Vector3(KY * 0.70711, Math.sqrt(1 - KY * KY), KY * 0.70711); private hS = new THREE.Vector3();
  private shU = { uShDir: { value: new THREE.Vector3(1, 0, 0.5) }, uShK: { value: 0 }, uContact: { value: 0.4 } };
  private size = { w: 0, h: 0, dpr: 0 };
  private texCache = new Map<string, THREE.Texture>();
  /** Frame cost of the last WebGL draw (main thread only) and what was drawn. */
  stats = { calls: 0, tris: 0, fps: 60 };
  private ema = 16; private last = 0;
  private facSet = new Set<number>(); private facTmp = new Set<number>();
  private shadowDirty = false; private shadowAt = 0; private neonAt = 0; private near: NeonCand[] = []; private pickedNeons: NeonCand[] = []; private pickedLevels: number[] = []; private dressL: DressLight[] = [];
  private bg = new THREE.Color();
  // Scratch values for light(): nothing is allocated per frame.
  private cA = new THREE.Color(); private cB = new THREE.Color(); private gAvg = new THREE.Color(0.3, 0.3, 0.28);
  private wantDir = new THREE.Vector3(); private dirSet = false;
  // Ground mask: R the shadow map resolved top-down with a soft 3x3 filter, G baked ambient occlusion, B puddles. Redrawn only when shadows change.
  private mask = new THREE.WebGLRenderTarget(672, 928, { depthBuffer: false });
  private maskCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private maskScene = new THREE.Scene();
  private maskDirty = true;
  // Ground light map: every lamp and neon sign of the district, drawn once when you enter it.
  private lightRT = new THREE.WebGLRenderTarget(672, 928, { depthBuffer: false });
  private lightScene = new THREE.Scene();
  private lightDirty = true;
  private bakeU = { uGrid: this.U.uGrid, uBakeP: { value: Array.from({ length: BAKE_N }, () => new THREE.Vector3(0, -99, 0)) }, uBakeC: { value: Array.from({ length: BAKE_N }, () => new THREE.Color(0, 0, 0)) } };

  /** Device pixels per layout pixel the world is drawn at; the figure sheet is drawn at the same scale. */
  readonly dpr: () => number;
  /** Ground texture pixels per cell. */
  readonly groundRes: number;
  /** Device pixels per layout pixel the scene itself is drawn at (sharper canvases are filled by upscaling). */
  sceneDpr() { return Math.min(this.dpr(), this.maxSceneDpr); }
  readonly figEveryMs: number;
  private readonly maxSceneDpr: number; private readonly beforeGL?: () => void; private readonly shadowMap: number;
  private detail: number;
  constructor(canvas: HTMLCanvasElement, o: Opts3D = {}) {
    this.detail = o.detail ?? 1; if (this.detail < 1) this.stage.detail = this.detail;
    // MSAA and shadows are always on; the shader is kept slim enough to afford both.
    const aa = o.antialias !== false;
    this.dpr = o.dpr ?? (() => Math.min(2, window.devicePixelRatio || 1)); // full sharpness, never scaled down
    this.groundRes = o.groundRes ?? 64;
    this.shadowMap = o.shadowMap ?? 2048;
    this.maxSceneDpr = o.maxSceneDpr ?? Infinity; this.beforeGL = o.beforeGL; this.figEveryMs = o.figEveryMs ?? 0;
    // The canvas gets no multisampling of its own: the scene has it in its own target (post3d.ts), and the canvas only takes the finished
    // picture. 'default': a laptop with two graphics chips may stay on the economical one.
    this.r = new THREE.WebGLRenderer({ canvas, context: o.context, antialias: false, alpha: false, stencil: false, powerPreference: 'default' });
    this.post = new Post3D(this.r, !!o.ldr, aa ? undefined : 0); this.fx = new Fx3D(this.scene, { uSight: this.U.uSight, uEye: this.U.uEye, uRoom: this.U.uRoom, uRoomK: this.U.uRoomK });
    this.mirror = new Mirror(this.post.hdr, this.post.samples, o.mirror?.size ?? WATER.web, o.mirror?.every ?? 1); Object.assign(this.U, this.mirror.U);
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.BasicShadowMap;
    this.r.shadowMap.autoUpdate = false;
    this.maskScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.U, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        #include <packing>
        uniform sampler2D uShadowMap; uniform sampler2D uDetail; uniform mat4 uShadowM; uniform vec2 uGrid; uniform float uSMSize; varying vec2 vUv;
        void main() {
          vec4 sc = uShadowM * vec4(vUv.x * uGrid.x, 0.06, vUv.y * uGrid.y, 1.0); vec3 c = sc.xyz / sc.w; c.z -= 0.0015; float a = 0.0, t = 1.5 / uSMSize;
          for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) a += step(c.z - 0.0012, unpackRGBAToDepth(texture2D(uShadowMap, c.xy + vec2(float(i), float(j)) * t)));
          vec4 d = texture2D(uDetail, vUv);
          gl_FragColor = vec4(a / 9.0, d.r, d.g, 1.0);
        }`,
    })));
    this.U.uMask.value = this.mask.texture;
    this.lightScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.bakeU, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform vec2 uGrid; uniform vec3 uBakeP[${BAKE_N}]; uniform vec3 uBakeC[${BAKE_N}]; varying vec2 vUv;
        ${cityFn(BAKE_N, 'uBakeP', 'uBakeC', '2.2', '')}
        void main() { gl_FragColor = vec4(sqrt(min(cityLight(vec3(vUv.x * uGrid.x, 0.0, vUv.y * uGrid.y), vec3(0.0, 1.0, 0.0)) * 0.25, 1.0)), 1.0); }`,
    })));
    this.U.uLightMap.value = this.lightRT.texture;
    this.scene.add(this.sun, this.sun.target, this.district, this.stage.group, this.stage.drone);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.shadowMap, this.shadowMap);
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
    // People: the original 2D figures as upright sprites that face the camera, lit by the same lamps and neon as the street.
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.1, 0, 0.5, -0.1, 0, 0.5, 0.9, 0, -0.5, 0.9, 0], 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    const iPos = new THREE.InstancedBufferAttribute(this.figPos, 3);
    q.setAttribute('iPos', iPos);
    q.setAttribute('iUV', new THREE.InstancedBufferAttribute(this.figUV, 2));
    q.instanceCount = 0;
    this.figMesh = new THREE.Mesh(q, new THREE.ShaderMaterial({
      uniforms: { ...this.U, map: { value: null }, uCells: { value: new THREE.Vector2(6, 2) }, uRimOff: { value: new THREE.Vector2() } },
      transparent: true, depthWrite: false,
      // Three-point lighting for a sprite: key (sun or moon, dimmed in building shadow), fill (sky and ground), rim (see the fragment shader).
      vertexShader: `attribute vec3 iPos; attribute vec2 iUV; uniform vec2 uCells; uniform vec3 uSky; uniform vec3 uGnd; uniform vec3 uSun; uniform sampler2D uMask; varying vec2 vUv; varying vec3 vLight; varying vec3 vRim; ${CITY}
        void main() {
          vUv = (iUV + uv) / uCells;
          // 0.8 x 0.55 tile widths on screen, upright, facing the camera; nudged toward it so feet and shadow clear the ground.
          vec3 wp = iPos + vec3(0.70711, 0.0, -0.70711) * (position.x * ${(0.8 / KX).toFixed(5)}) + vec3(0.0, position.y * ${(0.55 / KY).toFixed(5)}, 0.0) + vec3(${KY}, 0.5, ${KY}) * 0.22;
          float sh = texture2D(uMask, iPos.xz / uGrid).r;
          vec3 city = cityLight(iPos + vec3(0.0, 0.3, 0.0), normalize(vec3(0.5, 0.7, 0.5)));
          vLight = mix(uGnd, uSky, 0.75) + uSun * (0.25 + 0.4 * sh) + city + vec3(0.22, 0.2, 0.26) * uNight;
          vRim = uSun * (0.25 + 0.6 * sh) + uSky * 0.3 + city * 0.7;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      // Rim light: where the sprite ends toward the light (one more read of its own alpha), it catches a bright edge.
      fragmentShader: `uniform sampler2D map; uniform vec2 uRimOff; varying vec2 vUv; varying vec3 vLight; varying vec3 vRim;
        void main() {
          vec4 t = texture2D(map, vUv);
          if (t.a < 0.02) discard;
          float rim = t.a * (1.0 - texture2D(map, vUv + uRimOff).a);
          gl_FragColor = vec4(t.rgb * vLight + vRim * (rim * 0.6), t.a);
          #include <colorspace_fragment>
        }`,
    }));
    this.figMesh.frustumCulled = false; this.figMesh.renderOrder = 3;
    this.scene.add(this.figMesh);
    // Under every person: a soft contact blob and a capsule-shaped shadow pointing away from the sun or moon. One instanced draw, no texture.
    const sq = new THREE.InstancedBufferGeometry();
    sq.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    sq.setIndex([0, 1, 2, 0, 2, 3]);
    sq.setAttribute('iPos', iPos);
    sq.instanceCount = 0;
    this.figShadow = new THREE.Mesh(sq, new THREE.ShaderMaterial({
      uniforms: { uMask: this.U.uMask, uGrid: this.U.uGrid, ...this.shU },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      // The scene's alpha is left alone: it carries the comic ink's surface numbers (post3d.ts INK). Written over, the ink drew outlines round the shadow.
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec3 iPos; uniform sampler2D uMask; uniform vec2 uGrid; uniform vec3 uShDir; uniform float uShK; varying vec2 vP; varying vec2 vK;
        void main() {
          float L = uShDir.z, a = mix(-0.24, L + 0.2, position.x * 0.5 + 0.5), b = position.y * 0.24;
          vec2 d = uShDir.xy, p = iPos.xz + d * a + vec2(-d.y, d.x) * b;
          vP = vec2(a, b); vK = vec2(L, uShK * texture2D(uMask, iPos.xz / uGrid).r);
          gl_Position = projectionMatrix * viewMatrix * vec4(p.x, 0.012, p.y, 1.0);
        }`,
      fragmentShader: `uniform float uContact; varying vec2 vP; varying vec2 vK;
        void main() {
          float contact = uContact * (1.0 - smoothstep(0.25, 1.0, length(vP) / 0.22));
          float ax = clamp(vP.x, 0.0, vK.x);
          float cap = vK.y * (1.0 - smoothstep(0.35, 1.0, length(vP - vec2(ax, 0.0)) / 0.13)) * (1.0 - 0.55 * ax / max(vK.x, 0.01));
          float al = contact + cap - contact * cap;
          if (al < 0.004) discard;
          gl_FragColor = vec4(0.004, 0.005, 0.014, al);
        }`,
    }));
    this.figShadow.frustumCulled = false; this.figShadow.renderOrder = 2;
    this.scene.add(this.figShadow);
    // Heads take the same light as the figure sprites (key, fill, bounce, city and neon light, building shadow); only glow parts (the nemesis earpiece, colour > 1) skip it.
    const headMat = new THREE.ShaderMaterial({
      uniforms: { ...this.U },
      vertexShader: `uniform vec3 uSky; uniform vec3 uGnd; uniform vec3 uSun; uniform sampler2D uMask; varying vec3 vCol; ${CITY}
        void main() {
          vec3 org = vec3(instanceMatrix[3].x - ${(KY * 0.22).toFixed(5)}, 0.0, instanceMatrix[3].z - ${(KY * 0.22).toFixed(5)});
          float sh = texture2D(uMask, org.xz / uGrid).r;
          vec3 city = cityLight(org + vec3(0.0, 0.3, 0.0), normalize(vec3(0.5, 0.7, 0.5)));
          vec3 light = mix(uGnd, uSky, 0.75) + uSun * (0.25 + 0.4 * sh) + city + vec3(0.22, 0.2, 0.26) * uNight;
          float glow = step(1.05, max(instanceColor.r, max(instanceColor.g, instanceColor.b)));
          vCol = mix(instanceColor * light, instanceColor, glow);
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `varying vec3 vCol; void main() { gl_FragColor = vec4(vCol, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.headSph = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), headMat, MAXP * MAX_HEAD_PARTS);
    this.headBox = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), headMat, MAXP * MAX_HEAD_PARTS);
    for (const h of [this.headSph, this.headBox]) { h.setColorAt(0, this.hC.set(0)); h.frustumCulled = false; h.renderOrder = 4; h.count = 0; h.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(h); }
  }

  /**
   * The one material of the world. Per vertex: sun or moon, hemisphere sky/ground ambient with ground bounce, lamp and neon light,
   * wind on foliage, cloud shadows, glass sheen. Per pixel: a 4-tap soft shadow on walls; on the ground three texture reads
   * (colour, mask, fog) plus the light map at night and the reflection map when wet at night. No loops per pixel.
   * `cut`: what stands between the camera and the room you are in is not drawn (overRoom), nor what turns to glass in front of you
   * (glassAt). A shader that can drop pixels loses the early depth test, so the town only wears it when it has to (townCut).
   * `pane`: only what the glass took out, faintly, laid over the finished street.
   */
  private world(kind: 'static' | 'ground', map?: THREE.Texture, fade = false, thin = false, cut = fade, pane = false) {
    // With multisampling a lamp or tree in the way turns to clear glass (alpha to coverage: no sorting, no dots); without, it dithers.
    const S = kind === 'static', cover = thin && this.fxOn && this.post.samples > 0;
    return new THREE.ShaderMaterial({
      alphaToCoverage: cover,
      // The picture's alpha is the ink's (post3d.ts): the glass leaves it as it is.
      ...(pane ? { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } : null),
      uniforms: { ...this.U, map: { value: map ?? null }, uWho: { value: this.who } },
      vertexShader: `
        ${S ? 'attribute vec3 color; attribute vec3 aAlt; attribute vec3 aGlow; attribute vec3 aCell; attribute vec2 aMat; attribute float aOn; uniform float uHour; uniform float uSignGlow; uniform sampler2D uFac; uniform vec3 uSky; uniform vec3 uGnd; uniform vec3 uBounce; uniform vec3 uSkyRefl; uniform float uGlow; uniform float uWet; uniform float uWind; uniform float uMirOn; varying vec3 vColor; varying vec3 vEmis; varying vec3 vAmb; varying float vSpec;' : `varying vec2 vUv; ${WATER_VERT}`}
        uniform mat4 uShadowM; uniform vec3 uSunDir;
        varying vec4 vSC; varying float vNL; varying float vInk; varying vec3 vAt; uniform vec3 uInk; ${S ? CITY + NEON_ON + ROOM_GLOW : ''} ${CLOUD}
        ${fade && !thin ? 'attribute float aFade;' : ''} ${fade ? 'varying float vFade;' : ''} ${thin ? `uniform vec2 uWho[${WHO}];` : ''}
        void main() {
          vec3 transformed = position;${fade && !thin ? ' vFade = aFade;' : ''}
          ${thin ? `// Lamps and parasols (dollhouse look; their centre is packed in aCell as -2 - x, -2 - z) thin out while anyone stands behind them.
          vFade = 1.0; vec2 mid = -2.0 - aCell.xy;
          for (int i = 0; i < ${WHO}; i++) { vec2 q = uWho[i] - mid; float back = -(q.x + q.y), side = abs(q.x - q.y); vFade = min(vFade, 1.0 - 0.68 * smoothstep(0.02, 0.2, back) * (1.0 - smoothstep(1.9, 2.3, back)) * (1.0 - smoothstep(0.38, 0.55, side))); }` : ''}
          ${S ? `${VERT_FAC}
          // Wind: foliage leans and shivers; the weight is baked per vertex (0 for everything that is not a leaf).
          float sw = aMat.y;
          if (sw > 0.0) { float ph = uTime * 1.6 + position.x * 1.9 + position.z * 1.3; transformed.xz += (vec2(sin(ph), cos(ph * 0.8 + 1.0)) * 0.03 + sin(uTime * 4.3 + position.x * 7.0 + position.y * 5.0) * 0.007) * (sw * uWind); }
          // A fountain's basin would stand between its own water and what that mirrors (water.ts).
          if (uMirOn > 0.5 && sw < -0.5) transformed.y -= 500.0;
          vColor = mix(aAlt, color, step(0.97, fK)) * (1.0 - 0.2 * uWet);
          float nl = dot(normal, uSunDir), lit = max(nl, 0.0);
          // Leaves: light wraps round them and some comes through from behind.
          vNL = mix(lit, lit * 0.75 + max(-nl, 0.0) * 0.35 + 0.12, step(0.0001, sw)) * cloud(transformed.xz);
          // Sky from above, ground from below, plus sunlight bounced off the ground onto the lower walls (colour bleeding).
          vAmb = mix(uGnd, uSky, normal.y * 0.5 + 0.5) + uBounce * ((1.0 - abs(normal.y)) / (1.0 + max(transformed.y, 0.0) * 1.4)) + min(cityLight(transformed, normal), vec3(0.85));
          // Glass and wet tops mirror the sky; a broad highlight where the mirrored view meets the sun. The camera is orthographic, so the view direction is a constant.
          vec3 R = reflect(vec3(-0.61237, -0.5, -0.61237), normal);
          float g = aMat.x + uWet * max(normal.y, 0.0) * 0.35;
          vSpec = g * pow(max(dot(R, uSunDir), 0.0), 3.0) * 1.2;
          if (aOn < 0.0) {
            // A room or its front (decision 223): lit while it works, dark and dull while it doesn't.
            glowRead(aOn, uHour, uTime, floor(position.xz));
            float e = max(aGlow.r, max(aGlow.g, aGlow.b));
            if (gFront < 0.5 || e > 0.2) vColor *= mix(0.4, 1.0, gPiece > 0.5 ? step(0.01, gL) : gL);
            vEmis = aGlow * (gFront > 0.5 || gPiece > 0.5 ? uRoomGlow : uGlow) * gL + uSkyRefl * (g * 0.32);
            if (gGone > 0.5) transformed.y -= 500.0;
          } else vEmis = aGlow * (aOn > 0.0 ? uSignGlow * neonOn(aOn, uHour) : uGlow) + uSkyRefl * (g * 0.32);` : 'vUv = uv; vMir = (uMirM * vec4(transformed, 1.0)).xy; vNL = max(uSunDir.y, 0.0) * cloud(position.xz);'}
          vAt = transformed;
          vSC = uShadowM * vec4(transformed + normal * 0.03, 1.0);
          ${S ? '// The tray under the dollhouse (outside the grid) takes no shadow: the map is too coarse for a grazing one there.\n          if (transformed.y < 0.08 && any(greaterThan(max(-transformed.xz, transformed.xz - uGrid), vec2(0.005)))) vSC.z = -vSC.w;' : ''}
          // What this surface is, as one number for the ink lines (post3d.ts INK): which way it faces and how deep it lies. About 12; 1 means "no ink here".
          vInk = 12.0 + dot(normal, vec3(0.32, 0.9, -0.4)) * 0.5 + clamp(dot(transformed - vec3(uInk.x, 0.0, uInk.y), vec3(0.61237, 0.5, 0.61237)) * 0.4, -4.0, 4.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(transformed, 1.0);
        }`,
      fragmentShader: `
        #include <packing>
        varying float vInk; uniform vec3 uInk; varying vec3 vAt; uniform vec2 uGrid; uniform float uOwn; ${SIGHT_GLSL} ${cut || pane ? GLASS_GLSL : ''}
        ${S ? 'varying vec3 vColor; varying vec3 vEmis; varying vec3 vAmb; varying float vSpec;' : `uniform sampler2D map; uniform sampler2D uFog; uniform sampler2D uLightMap; uniform sampler2D uRefl; uniform sampler2D uMask; uniform vec3 uSky; uniform vec3 uSkyRefl; uniform float uCity; uniform float uWet; varying vec2 vUv; ${WATER_GLSL}`}
        uniform sampler2D uShadowMap; uniform float uSMSize; uniform vec3 uSun;
        varying vec4 vSC; varying float vNL;
        ${fade ? `varying float vFade;
        // A 4x4 ordered dither: a fading model drops whole pixels instead of blending, so its boxes need no sorting.
        float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
        float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }` : ''}
        ${S ? `float lit1(vec2 uv, float z) { return step(z, unpackRGBAToDepth(texture2D(uShadowMap, uv))); }
        // Walls and props: four reads of the shadow map, blended, so shadow edges on them are smooth too.
        float soft(vec3 c) {
          vec2 p = c.xy * uSMSize - 0.5, f = fract(p), b = (floor(p) + 0.5) / uSMSize; float t = 1.0 / uSMSize, z = c.z - 0.0012;
          return mix(mix(lit1(b, z), lit1(b + vec2(t, 0.0), z), f.x), mix(lit1(b + vec2(0.0, t), z), lit1(b + vec2(t, t), z), f.x), f.y);
        }
        void main() {
          ${cut ? `if (overRoom(vAt) > 0.5 || (uOwn > 0.5 && uRoomK > 0.5 && vAt.y > 0.003 && all(greaterThan(vAt.xz, uRoom.xy - 0.012)) && all(lessThan(vAt.xz, uRoom.zw + 0.012)))) discard; vec2 glass = glassAt(vAt); if (glass.x > ${GLASS.edge.toFixed(2)}) discard;` : ''}
          ${pane ? `vec2 glass = glassAt(vAt); if (glass.x <= ${GLASS.edge.toFixed(2)}) discard;` : ''}
          ${fade && !cover ? 'if (vFade <= bayer4(gl_FragCoord.xy)) discard;' : ''}
          // A face turned from the sun takes none of it, shadow or not: no reads.
          float sh = vNL != 0.0 || vSpec != 0.0 ? soft(vSC.xyz / vSC.w) : 0.0;
          // A touch of the comic light the people have (dollhouse/comic.ts): sunlight falls half in steps.
          float nl = vNL, st = 0.16 + 0.3 * smoothstep(0.16, 0.22, nl) + 0.3 * smoothstep(0.46, 0.52, nl) + 0.24 * smoothstep(0.78, 0.84, nl); nl = mix(nl, st, 0.45 * uInk.z * step(0.001, nl));
          vec3 c = vColor * (vAmb + uSun * (nl * sh)) + vEmis + uSun * (vSpec * sh);` : `
        void main() {
          vec3 base = texture2D(map, vUv).rgb;
          vec2 vG = vec2(vUv.x, 1.0 - vUv.y);
          // One read: R sun shadow (pre-blurred), G baked ambient and sky occlusion, B puddle depth (0 where water does not stand).
          vec4 m = texture2D(uMask, vG);
          vec3 city = vec3(0.0), streak = vec3(0.0);
          if (uCity > 0.01) {
            city = texture2D(uLightMap, vG).rgb; city *= city * (4.0 * uCity);
            // Wet nights: lamps, neon and lit windows stretched toward the camera, baked once per district.
            if (uWet > 0.01) streak = texture2D(uRefl, vUv).rgb * (2.6 * uCity);
          }
          float wetK = uWet * min(m.b * 8.0, 1.0), pud = wetK * clamp((m.b - 1.0 + uWet * ${PUDDLES}) * 40.0, 0.0, 1.0);
          base *= 1.0 - wetK * 0.3 - pud * 0.35;
          vec3 c = base * (uSky * m.g + uSun * (vNL * m.r * (0.45 + 0.55 * m.g)) + city) + streak * (wetK * 0.22 + pud * 0.12);
          if (wetK > 0.01) {
            // Wet paving is rough: the mirror picture, smeared up and down. Standing water is smooth and shows it sharp, bent by its ripples.
            vec2 rip = pud > 0.0 ? ripple(vAt.xz) : vec2(0.0);
            vec3 sky = mirrorSky(vAt.xz + rip * 0.12, uSkyRefl);
            // The lower the ground, the thicker the film of water on it: from a dull shine to nearly a puddle.
            if (pud < 1.0) c = mix(c, mirrorRough(sky), wetK * mix(0.3, 0.72, smoothstep(0.3, 0.68, m.b)) * (1.0 - pud));
            if (pud > 0.0) {
              // Shallow at the edge, where the street still shows through; the crests of the ripples catch the sky and the sun.
              float deep = clamp((m.b - 1.0 + uWet * ${PUDDLES}) * 9.0, 0.0, 1.0);
              vec3 mir = mirrorAt(rip * vec2(0.012, 0.02), sky);
              c = mix(c, mir * 1.08 + (uSkyRefl * 0.6 + uSun * (0.35 * m.r)) * (smoothstep(0.55, 1.0, rip.x + rip.y) * (1.0 - 0.7 * uRain)), pud * mix(0.7, 0.94, deep));
            }
          }
          float fogK = 0.5 * (1.0 - texture2D(uFog, vG).r); c = mix(c, vec3(0.004, 0.006, 0.016), fogK) + base * city * fogK * 0.7;`}
          c *= sightLight(vAt);
          gl_FragColor = vec4(c, ${pane ? 'pane(glass)' : cover ? 'vFade' : cut && S ? 'uInk.z > 0.5 && glass.x <= 0.0 ? vInk : 1.0' : 'uInk.z > 0.5 ? vInk : 1.0'});
          #include <colorspace_fragment>
        }`,
    });
  }

  /** Materials that every district wears. They are made once and stay, so a new district finds its shaders ready. */
  private keep = new Map<string, THREE.Material>();
  private kept<M extends THREE.Material>(k: string, make: () => M): M {
    let m = this.keep.get(k) as M | undefined;
    if (!m) { m = make(); m.userData.kept = true; m.userData.as = k; this.keep.set(k, m); }
    return m;
  }
  /** `as`: the town's own mesh is drawn after what stands before it (`chunks`), the small parts are not. */
  private townMat(as: 'town' | 'part') { return this.kept(as, () => { const m = this.world('static'); m.userData.town = true; return m; }); }

  private radial() {
    const c = host3D.surface(); c.width = c.height = 64;
    const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return host3D.texture(c);
  }
  private glyph(text: string, disc: string | undefined, doll: boolean) {
    const k = `${text}|${disc ?? ''}|${doll ? 1 : 0}`;
    let t = this.texCache.get(k);
    if (t) return t;
    const c = host3D.surface(); c.width = c.height = 96;
    const x = c.getContext('2d')!;
    if (doll) {
      // The dollhouse look: an enamel badge with a lit rim, so it belongs to the signs around it.
      const c0 = disc ?? '#4a3a72'; x.fillStyle = '#1f1830'; x.beginPath(); x.arc(48, 50, 43, 0, 7); x.fill();
      x.fillStyle = c0; x.beginPath(); x.arc(48, 46, 38, 0, 7); x.fill(); x.fillStyle = 'rgba(255,244,226,0.16)'; x.beginPath(); x.arc(48, 46, 38, Math.PI, 0); x.fill();
      x.strokeStyle = disc ? '#f4e3c8' : '#2ee6ff'; x.lineWidth = 4; x.beginPath(); x.arc(48, 46, 38, 0, 7); x.stroke();
    } else if (disc) { x.fillStyle = disc; x.beginPath(); x.arc(48, 48, 44, 0, 7); x.fill(); }
    // A drawn game icon when `text` names one (never a system emoji, #63); plain letters ('M' on the metro disc) stay text.
    if (!drawGlyph(x, text, 48, doll ? 46 : 48, doll ? 48 : disc ? 56 : 76, doll ? '#fff4e2' : '#fff', disc ? 2.4 : 2.6)) {
      x.font = disc ? `700 ${doll ? 48 : 58}px system-ui` : '70px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
      x.fillText(text, 48, doll ? 49 : 52);
    }
    t = host3D.texture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.texCache.set(k, t);
    return t;
  }

  /**
   * Baked once per district on the CPU, 8 texels per cell: ambient occlusion (building feet, corners, under props and trees),
   * sky occlusion (streets between tall buildings are darker) and where puddles form. Returns the sky-occlusion lookup for wall vertices.
   */
  private *bakeDetail(sc: Scene3D, stAt: Map<number, number>): Steps<{ detail: THREE.DataTexture; skyAt: (x: number, z: number) => number }> {
    const { CW, CH } = sc, W = CW * DS, H = CH * DS, occ = new Float32Array(W * H), hgt = new Float32Array(W * H), surf = sc.surf;
    const fill = (a: Float32Array, x0: number, y0: number, x1: number, y1: number, v: number) => {
      const i0 = Math.max(0, Math.round(x0 * DS)), i1 = Math.min(W, Math.max(Math.round(x1 * DS), Math.round(x0 * DS) + 1)), j0 = Math.max(0, Math.round(y0 * DS)), j1 = Math.min(H, Math.max(Math.round(y1 * DS), Math.round(y0 * DS) + 1));
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) a[j * W + i] = Math.max(a[j * W + i], v);
    };
    for (const b of sc.blds) {
      const room = surf ? surf[b.y * CW + b.x] === 4 : b.shop;
      fill(occ, b.x, b.y, b.x + 1, b.y + 1, room ? 0.22 : 1);
      fill(hgt, b.x, b.y, b.x + 1, b.y + 1, Math.min(b.st, 6) / 6);
    }
    for (const b of sc.boxes) if (b.b < 0.3 && b.h > 0.08) fill(occ, b.x0, b.y0, b.x1, b.y1, 0.75);
    for (const b of sc.balls) if (b.z < 0.6) fill(occ, b.x - b.rx * 0.8, b.y - b.rx * 0.8, b.x + b.rx * 0.8, b.y + b.rx * 0.8, 0.7);
    for (const t of sc.trees) fill(occ, t.x - 0.13, t.y - 0.13, t.x + 0.13, t.y + 0.13, 1);
    for (const l of sc.lamps) fill(occ, l.x - 0.06, l.y - 0.06, l.x + 0.06, l.y + 0.06, 0.8);
    yield; blur(occ, W, H, 2); yield; blur(hgt, W, H, 9); yield;
    const data = new Uint8Array(W * H * 4);
    for (let j = 0; j < H; j++) {
      if (j % 32 === 31) yield;
      for (let i = 0; i < W; i++) {
        const k = j * W + i, x = (i + 0.5) / DS, y = (j + 0.5) / DS, s = surf ? surf[Math.floor(y) * CW + Math.floor(x)] : stAt.has(Math.floor(y) * CW + Math.floor(x)) ? 3 : 1;
        data[k * 4] = Math.round(255 * (1 - 0.45 * sstep(0, 0.8, occ[k])) * (1 - 0.22 * hgt[k]));
        data[k * 4 + 1] = Math.round(255 * puddleDepth(x, y, s));
        data[k * 4 + 3] = 255;
      }
    }
    const tx = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.needsUpdate = true;
    return { detail: tx, skyAt: (x: number, z: number) => 1 - 0.22 * hgt[Math.min(H - 1, Math.max(0, Math.round(z * DS))) * W + Math.min(W - 1, Math.max(0, Math.round(x * DS)))] };
  }

  /**
   * What a wet street mirrors at night, drawn once per district top-down: every lamp, neon sign and lit window as a streak
   * stretched toward the camera (where its mirror image lands for this fixed camera). The ground reads it once per pixel when wet.
   */
  private bakeRefl(sc: Scene3D, wins: { x: number; z: number; h: number; c: string }[], dressL: readonly DressLight[]): THREE.Texture {
    const c = host3D.surface(); c.width = sc.CW * RS; c.height = sc.CH * RS;
    const x = c.getContext('2d')!;
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'lighter';
    const blobs = new Map<string, Surface2D>();
    const blob = (color: string) => {
      let b = blobs.get(color);
      if (!b) {
        b = host3D.surface(); b.width = b.height = 32;
        const bx = b.getContext('2d')!, g = bx.createRadialGradient(16, 16, 0, 16, 16, 16);
        g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
        bx.fillStyle = g; bx.globalAlpha = 1; bx.fillRect(0, 0, 32, 32);
        // A radial gradient to transparent black, composited 'lighter', fades the colour to nothing.
        blobs.set(color, b);
      }
      return b;
    };
    // A light h above the ground mirrors 1.73 h toward the camera (along +x +z), smeared along that line by the rough wet surface.
    const streak = (wx: number, wz: number, h: number, color: string, wid: number, len: number, a: number) => {
      x.save(); x.translate(wx * RS, wz * RS); x.rotate(-Math.PI / 4); x.translate(0, 1.732 * h * RS); x.scale(wid * RS / 16, len * RS / 16);
      x.globalAlpha = a; x.drawImage(blob(color) as HTMLCanvasElement, -16, -16); x.restore();
    };
    for (const l of sc.lamps) streak(l.x, l.y, LAMP_H * 0.75, '#ffb45a', sc.town ? 0.4 : 0.3, 1.25, sc.town ? 0.5 : 1);
    for (const n of sc.neon) streak(n.x, n.y, 0.4, n.color, 0.34, 0.8, 0.9);
    for (const w of wins) streak(w.x, w.z, w.h, w.c, 0.12, 0.5 + w.h * 0.5, 0.36);
    // Dressing signs and billboards (capped by NIGHT_LOOK.dressStreaks) smear down the wet street too.
    for (const l of dressL) streak(l.x, l.z, l.y, l.color, 0.3, 0.9, 0.7);
    const t = host3D.texture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    return t;
  }

  /** The water in the fountains: a thin mirror over the basins the town's mesh already holds. */
  private basins(fountains: Built['fountains']) {
    const m = new THREE.Mesh(basinGeometry(fountains), this.kept('basin', () => new THREE.ShaderMaterial({
      uniforms: this.U, transparent: true, depthWrite: false,
      // The picture's alpha is the ink's (post3d.ts): left as it is.
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `${WATER_VERT} varying vec3 vAt; void main() { vAt = position; vMir = (uMirM * vec4(position, 1.0)).xy; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec2 uGrid; uniform vec3 uSkyRefl; uniform vec3 uSun; varying vec3 vAt; ${SIGHT_GLSL} ${WATER_GLSL}
        void main() {
          vec2 rip = ripple(vAt.xz * 1.6);
          vec3 c = mirrorAt(rip * vec2(0.012, 0.018), mirrorSky(vAt.xz + rip * 0.12, uSkyRefl * vec3(0.7, 1.1, 1.35)));
          c = (c * vec3(0.86, 1.02, 1.1) + (uSkyRefl * 0.7 + uSun * 0.5) * smoothstep(0.5, 0.95, rip.x + rip.y)) * sightLight(vAt);
          gl_FragColor = vec4(c, 0.6);
          #include <colorspace_fragment>
        }`,
    })));
    m.frustumCulled = false; m.renderOrder = 1.5; return m;
  }
  /** What the water in view mirrors (water.ts), drawn before the street that shows it. */
  private reflect(f: Frame3D) {
    const c = this.cam, M = this.mirror, u = (f.camX - f.camY) * KX, v = -(f.camX + f.camY) * 0.35355;
    M.U.uRain.value = f.calm ? 0 : Math.min(1, f.rain ?? 0);
    const water = this.fxOn && !f.stage && this.U.uRoomK.value < 0.5 && (this.U.uWet.value > 0.05 || this.fountains.some((q) => Math.abs((q.x - q.y) * KX - u) < c.right + 0.5 && -(q.x + q.y) * 0.35355 < v + c.top + 0.5 && -(q.x + q.y) * 0.35355 > v + c.bottom - 0.5));
    if (!water) { M.off(); return; }
    if (!M.due(this.ema)) return;
    this.U.uInk.value.z = 0; // no ink in the mirror: its alpha says where anything stands at all
    M.aim(c, f.camX, f.camY); this.cullTiles(f, false, true);
    // Signs are sprites, which turn to face a camera: hung upside down and pushed off their wall the other way, they are their own mirror image.
    for (const s of this.signs) { s.s.material.rotation = Math.PI; s.s.position.y -= SIGN_PULL; s.s.updateMatrixWorld(); }
    const d = this.sceneDpr(); M.draw(this.r, this.scene, f.w * d, f.h * d);
    for (const s of this.signs) { s.s.material.rotation = 0; s.s.position.y += SIGN_PULL; s.s.updateMatrixWorld(); }
  }

  /** Free what the renderer built that three.js doesn't own: the hideout set (geometry, materials, trace texture). */
  dispose() { this.stage.dispose(); this.mirror.dispose(); this.actors?.dispose(); this.marks3?.dispose(); }
  /** The dollhouse look's people and vans, made the first time they are asked for. */
  private actors: Actors | null = null;
  /** Where people stand this frame (cells): thin props fade in front of them. */
  private who = Array.from({ length: WHO }, () => new THREE.Vector2(-99, -99));
  private able: boolean | null = null;
  /** Can this device draw the dollhouse look? Checked once, on the real context, the first time anyone asks (dollhouse/actors.ts `probe`). */
  canDollhouse() { return (this.able ??= probe(this.r)); }
  private makeActors() { const a = new Actors(this.U, CITY, this.detail); this.scene.add(a.group); return a; }
  /** The dollhouse look's effects (dollhouse/marks.ts): this frame's list, emptied. Null while effects are off. */
  marks(): FxList | null {
    if (!this.fxOn) return null;
    if (!this.marks3) { this.marks3 = new Marks3D(this.U); this.scene.add(this.marks3.group); }
    this.marked = true; this.marks3.list.clear(); return this.marks3.list;
  }
  /** One thing that will be needed soon, made while nobody is steering: the hideout's set, then the people who have arrived. False when there is nothing left. */
  warm(): boolean { return this.stage.warm() || (!!this.cur?.town && (this.actors ??= this.makeActors()).warm()); }
  private marks3: Marks3D | null = null; private marked = false;

  /** Roof gear (decision 174), merged into the static mesh: ladders up the walls, masts with cables slung downhill between
   *  them (a smooth sagging line, never flat). Roof pieces hide with the
   *  roof lift like the rest of the roof. */
  private roofGear(g: Geo, gear: NonNullable<Scene3D['gear']>, CW: number, CH: number, st: (x: number, y: number) => number, doll: TownBuilder | null = null) {
    const T = SCALE, mast = col('#2a2633'), line = col(doll ? '#e3a94a' : NOIR.cable), hot = col('#ff3bd4');
    // Ladders (decision 177): safety-yellow rails and rungs on a near-black backing a little wider (the outline), and a
    // glow of their own at night (reflective paint), so they stand out on every wall in every light.
    const fill = col(LADDER.fill), edge = col(LADDER.edge), lit: QOpt = { glow: col(LADDER.glow).clone().multiplyScalar(LADDER_NIGHT_GLOW) };
    const roofOf = (c: { x: number; y: number }): QOpt => ({ cell: [(c.x + 0.5) / CW, (c.y + 0.5) / CH, 1] });
    const wallOf = (c: { x: number; y: number }): QOpt => ({ cell: [(c.x + 0.5) / CW, (c.y + 0.5) / CH, 0] });
    for (const l of gear.ladders) {
      const h = st(l.cell.x, l.cell.y) * SH, o = wallOf(l.cell), u = (l.face === 'S' ? l.foot.x : l.foot.y) / T, { b, d } = LADDER_BAR;
      // Two rails and the rungs, standing just off the wall: the backing at the wall, the yellow in front.
      const at = (a: number, b2: number, y0: number, y1: number, z0: number, z1: number, c: THREE.Color, q: QOpt) => l.face === 'S'
        ? g.box(a, y0, l.cell.y + 1 + z0, b2, y1, l.cell.y + 1 + z1, c, c, q)
        : g.box(l.cell.x + 1 + z0, y0, a, l.cell.x + 1 + z1, y1, b2, c, c, q);
      const piece = (a: number, b2: number, y0: number, y1: number) => {
        const rail = doll && y1 - y0 > 0.1;
        at(a - b, b2 + b, Math.max(0, y0 - b), y1 + b, 0.005, d - 0.008, rail ? col(PAL.plum) : edge, o);
        at(a, b2, y0, y1, d - 0.008, d, rail ? col(PAL.plumLight) : fill, rail ? o : { ...o, ...lit });
      };
      for (const [a, b2, y0, y1] of ladderPieces(h)) piece(u + a, u + b2, y0, y1);
    }
    // Dens: a tin roof on posts over a mattress (the dollhouse builds its own, town.ts).
    if (!doll) for (const n of gear.dens) {
      const { x, y } = n.cell, h = st(x, y) * SH, o = roofOf(n.cell), tin = col('#7d8a94'), [bx0, by0, bx1, by1] = DEN.bed;
      g.box(x + DEN.x0, h, y + DEN.y0, x + DEN.hut, h + 0.3, y + DEN.y1, col('#c9bfae'), col('#c9bfae'), o);
      g.box(x + bx0, h, y + by0, x + bx1, h + DEN.h, y + by1, col('#d98c3f'), col('#6b4a34'), o);
      g.box(x + DEN.x0, h + 0.3, y + DEN.y0, x + DEN.x1, h + 0.33, y + DEN.y1, tin, tin, o);
      g.box(x + DEN.x1 - 0.03, h, y + DEN.y1 - 0.03, x + DEN.x1, h + 0.3, y + DEN.y1, mast, mast, o);
    }
    for (const c of gear.cables) {
      const a = cableAt(c, 0), b = cableAt(c, 1);
      // Masts at both ends (on the roof, or a pole in the street), then the line as a thin ribbon of short straight runs.
      if (doll) { doll.mast(a.x, c.fromH * SH, a.y, a.h * SH, c.fromCell); doll.mast(b.x, c.toH * SH, b.y, b.h * SH, c.toIsland >= 0 ? c.toCell : null); }
      else {
      g.box(a.x - 0.018, c.fromH * SH, a.y - 0.018, a.x + 0.018, a.h * SH + 0.02, a.y + 0.018, mast, mast, roofOf(c.fromCell));
      g.box(b.x - 0.018, c.toH * SH, b.y - 0.018, b.x + 0.018, b.h * SH + 0.02, b.y + 0.018, mast, mast, c.toIsland >= 0 ? roofOf(c.toCell) : {});
      g.ball(a.x, a.h * SH + 0.02, a.y, 0.018, 0.018, 0.018, hot, { ...roofOf(c.fromCell), glow: hot });
      }
      if (doll) doll.bunting((k) => { const q = cableAt(c, k); return { x: q.x, y: q.h * SH, z: q.y }; }, Math.hypot(b.x - a.x, b.y - a.y));
      // The line itself never hides with a sinking roof: you ride it in front of the building you left.
      const n = 16, o: QOpt = doll ? { glow: col('#b8741f') } : {};
      for (let i = 0; i < n; i++) {
        const p = cableAt(c, i / n), q = cableAt(c, (i + 1) / n), y0 = p.h * SH, y1 = q.h * SH, t = doll ? 0.0085 : 0.014;
        // A ribbon facing the camera (up and toward +x+z) and one lying flat, so it reads from any angle.
        // Both windings: the static mesh culls back faces, and a cable can run any way.
        g.quad([p.x, y0 - t, p.y], [q.x, y1 - t, q.y], [q.x, y1 + t, q.y], [p.x, y0 + t, p.y], line, o);
        g.quad([q.x, y1 - t, q.y], [p.x, y0 - t, p.y], [p.x, y0 + t, p.y], [q.x, y1 + t, q.y], line, o);
        g.quad([p.x - t, y0, p.y + t], [q.x - t, y1, q.y + t], [q.x + t, y1, q.y - t], [p.x + t, y0, p.y - t], line, o);
        g.quad([q.x - t, y1, q.y + t], [p.x - t, y0, p.y + t], [p.x + t, y0, p.y - t], [q.x + t, y1, q.y - t], line, o);
      }
    }
  }
  /** The next district, built off stage and waiting (`prepare`). */
  private staged: Built | null = null;
  /** Is this scene on stage, or ready to go on? */
  ready(key: string) { return this.cur?.key === key || this.staged?.sc.key === key; }
  /** Build a district off stage in slices, down to its pictures on the graphics chip: showing it then costs no more than a frame. */
  *prepare(sc: Scene3D): Steps {
    if (this.ready(sc.key)) return;
    this.dropStaged();
    const b = yield* inside((f) => withDetail(this.detail, f), this.make(sc));
    // The big pictures travel one by one instead of all in the first frame.
    for (const t of [b.map, b.refl, b.detail]) { yield; this.r.initTexture(t); }
    this.dropStaged(); this.staged = b;
  }
  private dropStaged() {
    const b = this.staged; if (!b) return; this.staged = null;
    for (const o of b.group.children) freePart(o as THREE.Mesh);
    for (const t of [b.fac, b.fog, b.sight, b.glass, b.detail, b.refl]) t.dispose();
  }
  /** Put a district on stage: the one that waits there, or built on the spot. */
  private show(sc: Scene3D) {
    if (this.staged?.sc.key !== sc.key) drain(this.prepare(sc));
    const b = this.staged!, U = this.U; this.staged = null;
    this.cur = sc; outlineDetail(this.detail); outlineRooms(sc.town?.rooms ?? []);
    this.fx.build(fxSceneFrom(sc));
    this.panes = []; this.cutters = [];
    for (const o of [...this.district.children]) { this.district.remove(o); freePart(o as THREE.Mesh); }
    for (const t of [U.uFac, U.uFog, U.uSight, U.uGlass, U.uDetail, U.uRefl]) t.value?.dispose();
    for (const o of [...b.group.children]) this.district.add(o);
    U.uFac.value = b.fac; U.uFog.value = b.fog; U.uSight.value = b.sight; U.uGlass.value = b.glass; U.uDetail.value = b.detail; U.uRefl.value = b.refl;
    U.uGlassK.value = 0; U.uGrid.value.set(sc.CW, sc.CH);
    this.facData = b.facData; this.gAvg.copy(b.avg); this.signs = b.signs; this.tiles = b.tiles; this.lids = b.lids; this.booths = b.booths; this.tapes = b.tapes; this.halos = b.halos; this.dressL = b.dressL; this.fountains = b.fountains;
    this.fogKey = ''; this.facSet.clear(); this.neonAt = 0; this.near = []; this.sightRev = -1;
    // Wear the cutting material for the first frame, so its shader is ready before you first walk into a room.
    this.cutOn = true;
    // The shadow camera hugs the district, so depth precision goes where the geometry is.
    const R = Math.hypot(sc.CW, sc.CH) / 2 + 2;
    this.sun.target.position.set(sc.CW / 2, 0, sc.CH / 2);
    const sc2 = this.sun.shadow.camera;
    sc2.left = -R; sc2.right = R; sc2.top = R; sc2.bottom = -R; sc2.near = 80 - R - 3; sc2.far = 80 + R + 3; sc2.updateProjectionMatrix();
    this.dirSet = false; this.maskDirty = true; this.lightDirty = true;
    sc.neon.slice(0, BAKE_N).forEach((n, i) => { this.bakeU.uBakeP.value[i].set(n.x, 0.45, n.y); this.bakeU.uBakeC.value[i].copy(col(n.color)).multiplyScalar(1.5); });
    for (let i = sc.neon.length; i < BAKE_N; i++) this.bakeU.uBakeC.value[i].setRGB(0, 0, 0);
  }
  /** Build one district as a handful of meshes, off stage: nothing here may touch what is on screen. It yields between pieces, with how far it is. */
  private *make(sc: Scene3D): Steps<Built> {
    const group = new THREE.Group(), tiles: Tile[] = [];
    const { CW, CH } = sc, signs = [...sc.signs];
    // Ground: the 2D renderer's own ground tiles, painted top-down into a texture. One vertex per cell, so cloud shadows cost nothing per pixel.
    const gt = host3D.texture(sc.ground);
    gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy());
    const plane = new THREE.PlaneGeometry(CW, CH, CW, CH); plane.rotateX(-Math.PI / 2); plane.translate(CW / 2, 0, CH / 2);
    // The metro's steps go down through it (dollhouse/kerbside.ts).
    sc.town?.rows.forEach((row, y) => { for (let x = row.indexOf('S'); x >= 0; x = row.indexOf('S', x + 1)) openGround(plane, CW, CH, x + STAIR.x0, y + STAIR.back + 0.01, x + STAIR.x1, y + STAIR.top); });
    const ground = new THREE.Mesh(plane, this.world('ground', gt));
    ground.receiveShadow = true; ground.userData.ownMap = true; ground.frustumCulled = false;
    // Drawn after everything that stands on it, so what is hidden is never shaded (DRAW). `Less`: where a floor lies exactly on it, the floor stays.
    ground.renderOrder = DRAW.ground; (ground.material as THREE.Material).depthFunc = THREE.LessDepth;
    group.add(ground); yield 0.03;
    // The ground's average colour tints the light it bounces onto the walls.
    const ad = host3D.pixels(sc.ground, 4, 4); let ar = 0, ag = 0, ab = 0;
    for (let i = 0; i < 64; i += 4) { ar += ad[i]; ag += ad[i + 1]; ab += ad[i + 2]; }
    const avg = new THREE.Color().setRGB(ar / 4080, ag / 4080, ab / 4080, THREE.SRGBColorSpace);
    // Height factors (walls down) and fog of war, one texel per cell and per half cell.
    const facData = new Uint8Array(CW * CH).fill(255);
    const fac = new THREE.DataTexture(facData, CW, CH, THREE.RedFormat); fac.needsUpdate = true;
    const soft = () => { const t = new THREE.DataTexture(new Uint8Array(CW * CH * 4).fill(255), CW * 2, CH * 2, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    const fog = soft(), sight = soft(), glass = new THREE.DataTexture(new Uint8Array(CW * CH), CW, CH, THREE.RedFormat); glass.needsUpdate = true;

    const g = new Geo();
    const stAt = new Map<number, number>();
    for (const b of sc.blds) stAt.set(b.y * CW + b.x, b.st);
    const st = (cx: number, cy: number) => (sc.town && (cx < 0 || cx >= CW) ? 0 : stAt.get(cy * CW + cx) ?? 0);
    const { detail, skyAt } = yield* this.bakeDetail(sc, stAt);
    const wins: { x: number; z: number; h: number; c: string }[] = [];
    const WARM = col('#ffd774'), CYAN = col('#5fe9ff'), PINK = col('#ff5fd2'), TINT = ['#ffd774', '#5fe9ff', '#ff5fd2'];
    const mul = (c: THREE.Color, k: number) => c.clone().multiplyScalar(k);
    const doll = sc.town ? new TownBuilder(sc, sc.town, st, dressDistrict(sc)) : null;
    let nth = 0;
    for (const b of sc.blds) {
      yield 0.06 + 0.4 * (nth++ / sc.blds.length);
      const { x, y } = b, h = b.st * SH, cell: [number, number, number] = [(x + 0.5) / CW, (y + 0.5) / CH, 0], hide: [number, number, number] = [cell[0], cell[1], 1];
      // Weathering: every block and every cell is a touch lighter or darker than its neighbours.
      const tone = 0.94 + 0.09 * rnd(x >> 2, y >> 2, 91) + 0.04 * rnd(x, y, 92);
      const wall = mul(col(doll ? doll.wallColour(b) : b.wall), tone), roof = mul(col(doll ? doll.roofColour(b) : b.roof), 0.93 + 0.12 * rnd(x >> 2, y >> 2, 93)), cut = col(doll ? doll.cutColour(b) : b.cut);
      // p(face, u, v, out): a point on a wall, `out` cells in front of it. Faces: 0 toward +z, 1 toward +x (the two you can see), 2 toward -z, 3 toward -x.
      const p = (f: number, u: number, v: number, out = 0): V3 => f === 0 ? [x + u, v, y + 1 + out] : f === 1 ? [x + 1 + out, v, y + 1 - u] : f === 2 ? [x + 1 - u, v, y - out] : [x - out, v, y + u];
      const fq = (f: number, u0: number, u1: number, v0: number, v1: number, out: number, c: THREE.Color, o: QOpt) => g.quad(p(f, u0, v0, out), p(f, u1, v0, out), p(f, u1, v1, out), p(f, u0, v1, out), c, o);
      /** A box standing `d` cells out of a wall. */
      const fbox = (f: number, u0: number, u1: number, v0: number, v1: number, d: number, c: THREE.Color, o: QOpt) => {
        const a = p(f, u0, v0, 0), e = p(f, u1, v1, d), side = mul(c, 0.8);
        g.box(Math.min(a[0], e[0]), v0, Math.min(a[2], e[2]), Math.max(a[0], e[0]), v1, Math.max(a[2], e[2]), mul(c, 1.1), side, o);
      };
      // In front of the two visible faces: the neighbour's height decides what shows, and whether a corner is in ambient shadow.
      const front = [st(x, y + 1), st(x + 1, y)];
      // Corner neighbours of the visible faces: [face][u end] -> the cell whose wall meets this one at a right angle.
      const corner = [[st(x - 1, y + 1), st(x + 1, y + 1)], [st(x + 1, y + 1), st(x + 1, y - 1)]];
      // Roof: darker toward taller neighbours (baked occlusion); walls: a dark foot, darker in narrow streets and inner corners.
      const tall = (dx: number, dy: number) => st(x + dx, y + dy) > b.st;
      const rk = (dx: number, dy: number) => (tall(dx, 0) || tall(0, dy) || tall(dx, dy) ? 0.74 : 1);
      g.quad([x, h, y + 1], [x + 1, h, y + 1], [x + 1, h, y], [x, h, y], roof, { cell, alt: cut, k4: [rk(-1, 1), rk(1, 1), rk(1, -1), rk(-1, -1)] });
      for (let f = 0; f < 4; f++) {
        const q0 = p(f, 0, 0, 0.4), q1 = p(f, 1, 0, 0.4), s0 = skyAt(q0[0], q0[2]), s1 = skyAt(q1[0], q1[2]);
        const c0 = f < 2 ? corner[f][0] : 0, c1 = f < 2 ? corner[f][1] : 0, face = 1 - 0.035 * rnd(x, y, 94 + f);
        // A wall hidden behind a neighbour at least as tall stops a hair under the roof, so it can never show through the seam between roofs.
        const nb = st(x + (f === 1 ? 1 : f === 3 ? -1 : 0), y + (f === 0 ? 1 : f === 2 ? -1 : 0));
        const top = nb >= b.st ? h - 0.004 : h, k4: [number, number, number, number] = [0.76 * s0 * (c0 ? 0.84 : 1), 0.76 * s1 * (c1 ? 0.84 : 1), face * (c1 >= b.st ? 0.86 : 1.03), face * (c0 >= b.st ? 0.86 : 1.03)];
        if (!doll?.home(b, f)) { fq(f, 0, 1, 0, top, 0, wall, { cell, k4 }); continue; }
        // A front door here: the wall in six pieces, and the one behind the door goes when it opens.
        const U = [0, 0.5 - HOLE.half, 0.5 + HOLE.half, 1], V = [0, HOLE.h, top], kAt = (u: number, v: number) => (k4[0] * (1 - u) + k4[1] * u) * (1 - v / top) + (k4[3] * (1 - u) + k4[2] * u) * (v / top);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) fq(f, U[i], U[i + 1], V[j], V[j + 1], 0, wall, { cell: i === 1 && !j ? [cell[0], cell[1], 2.45] : cell, k4: [kAt(U[i], V[j]), kAt(U[i + 1], V[j]), kAt(U[i + 1], V[j + 1]), kAt(U[i], V[j + 1])] });
      }
      if (doll) {
        doll.building(b);
        if ((b.doorL || b.doorR) && !doll.isCafe(b)) { const q = p(b.doorL ? 0 : 1, 0.5, 1.6 * SH, 0.02); signs.push({ x: q[0], y: q[2], z: q[1], text: b.sign, size: 0.16, cell: [x, y], place: b.place }); }
        continue;
      }
      // Parapet: a lighter, sun-bleached lip round the roof (edge wear), tall enough to give the roofline a silhouette.
      const rim = mul(wall, 1.1), e = 0.05, rh = 0.05, lower = (dx: number, dy: number) => st(x + dx, y + dy) < b.st;
      if (lower(0, 1)) g.box(x, h, y + 1 - e, x + 1, h + rh, y + 1, rim, rim, { cell: hide });
      if (lower(1, 0)) g.box(x + 1 - e, h, y, x + 1, h + rh, y + 1, rim, rim, { cell: hide });
      if (lower(0, -1)) g.box(x, h, y, x + 1, h + rh, y + e, rim, rim, { cell: hide });
      if (lower(-1, 0)) g.box(x, h, y, x + e, h + rh, y + 1, rim, rim, { cell: hide });
      const glassDay = b.glass ? wall.clone().lerp(col('#dcf0ff'), 0.55) : wall.clone().lerp(col('#28374b'), 0.55);
      const frame = b.glass ? mul(wall, 0.72) : wall.clone().lerp(col('#fff6e6'), 0.45), ledge = mul(wall, 0.84);
      const win = (face: 0 | 1, seed: number) => {
        for (let s = 0; s < (b.noWin ? 0 : b.st); s++) {
          const open = s >= front[face];
          for (let i = 0; i < b.per; i++) {
            const u0 = (i + 0.25) / b.per, u1 = (i + 0.75) / b.per, v0 = (s + 0.3) * SH, v1 = (s + (b.glass ? 0.85 : 0.75)) * SH;
            const r1 = rnd(seed, s, i), r2 = rnd(seed + 7, i, s);
            const lit = r1 < 0.45, ti = r2 < (b.glass ? 0.3 : 0.12) ? 1 : r2 < (b.glass ? 0.55 : 0.22) ? 2 : 0, tint = ti === 1 ? CYAN : ti === 2 ? PINK : WARM;
            // Each pane sits a hair off true, so the sky sheen differs from window to window; darker toward the sill.
            const jx = (rnd(seed + 3, s, i) - 0.5) * 0.3, jy = (rnd(seed + 5, s, i) - 0.5) * 0.2, nl = Math.hypot(1, jx, jy);
            const o: QOpt = { cell: [cell[0], cell[1], 2], glow: lit ? tint : undefined, gloss: 0.35 + 0.65 * rnd(seed + 9, s, i), k4: [0.8, 0.8, 1.08, 1.08], n: face === 0 ? [jx / nl, jy / nl, 1 / nl] : [1 / nl, jy / nl, jx / nl] };
            fq(face, u0, u1, v0, v1, 0.008, glassDay, o);
            if (open) {
              // Frame and sill: one quad behind the glass, a little wider and lower.
              fq(face, u0 - 0.022, u1 + 0.022, v0 - (b.glass ? 0.02 : 0.045), v1 + 0.02, 0.004, frame, { cell: [cell[0], cell[1], 2] });
              if (lit) { const q = p(face, (u0 + u1) / 2, 0, 0); wins.push({ x: q[0], z: q[2], h: (v0 + v1) / 2, c: TINT[ti] }); }
            }
          }
          if (open && s > 0) fq(face, 0, 1, s * SH - 0.014, s * SH + 0.014, 0.003, ledge, { cell: hide });
        }
        if (front[face] >= b.st) return;
        const lo = front[face] * SH;
        // Wall finish: a few thin quads a hair off the wall, darker or lighter than it (decision 137).
        const fc = b.face ?? 0, s0 = front[face];
        const hl = (v: number, k: number, t = 0.008) => fq(face, 0, 1, v - t, v + t, 0.002, mul(wall, k), { cell: hide });
        const vl = (u: number, k: number, t = 0.012, v0 = lo, v1 = h - 0.02) => fq(face, u - t, u + t, v0, v1, 0.002, mul(wall, k), { cell: hide, dark: 0.75 });
        if (fc === 1) for (let s = s0; s < b.st; s++) for (const v of [0.14, 0.5, 0.9]) hl((s + v) * SH, 0.86);
        else if (fc === 2) for (let i = 1; i < 6; i++) vl(i / 6, 0.88);
        else if (fc === 3) for (let s = s0; s < b.st; s++) for (const v of [0.2, 0.4, 0.6, 0.8, 0.98]) hl((s + v) * SH, 0.9, 0.006);
        else if (fc === 4) { for (let s = Math.max(1, s0); s < b.st; s++) hl(s * SH, 0.8, 0.01); vl(1 / 3, 0.84, 0.008); vl(2 / 3, 0.84, 0.008); }
        else if (fc === 5) for (let s = s0; s < b.st; s++) for (const v of [0.33, 0.66, 0.99]) { hl((s + v) * SH, 0.88); const o = Math.round(v * 3) % 2 ? 0.25 : 0.5; for (let u = o; u < 1; u += 0.5) vl(u, 0.88, 0.006, (s + v - 0.33) * SH, (s + v) * SH); }
        else if (fc === 6) {
          const beam = col('#5a3d26');
          for (let s = s0; s < b.st; s++) { fq(face, 0, 1, (s + 1) * SH - 0.02, (s + 1) * SH + 0.005, 0.004, beam, { cell: hide }); fq(face, 0.48, 0.52, s * SH, (s + 1) * SH, 0.004, beam, { cell: hide }); }
          fq(face, 0, 0.035, lo, h, 0.004, beam, { cell: hide }); fq(face, 0.965, 1, lo, h, 0.004, beam, { cell: hide });
        } else if (fc === 7) for (const u of [0.065, 0.5, 0.935]) fq(face, u - 0.03, u + 0.03, lo, h - 0.01, 0.012, mul(wall, 1.12), { cell: hide });
        else if (fc === 8) { fq(face, 0, 1, h - 0.1 * SH, h, 0.004, mul(wall, 0.8), { cell: hide }); if (!s0) fq(face, 0, 1, 0.11 * SH, 0.2 * SH, 0.004, mul(wall, 0.72), { cell: hide }); }
        if (front[face] > 0) return;
        // A grimy plinth at street level.
        fq(face, 0, 1, 0, 0.11 * SH, 0.005, mul(wall, 0.7), { cell, dark: 0.8 });
        if (b.shop) return;
        const r = rnd(x, y, 60 + face), pc = ['#d9483b', '#2f8fce', '#f0b429', '#3aa76d', '#e9e2d0', '#b04bd0'];
        if (r < 0.13) {
          // Poster pasted on the wall.
          const u = b.per === 2 ? 0.39 : 0.265, w = b.per === 2 ? 0.22 : 0.14, c1 = col(pc[Math.floor(rnd(x, y, 63) * 6)]), c2 = col(pc[Math.floor(rnd(x, y, 64) * 6)]);
          fq(face, u, u + w, 0.3 * SH, 0.86 * SH, 0.006, c1, { cell: hide });
          fq(face, u + 0.03, u + w - 0.03, 0.5 * SH, 0.8 * SH, 0.009, c2, { cell: hide });
        } else if (r < 0.22 && b.st >= 2) {
          // Air conditioner hung on the wall.
          const u = b.per === 2 ? 0.4 : 0.265, w = b.per === 2 ? 0.2 : 0.14;
          fbox(face, u, u + w, 1.3 * SH, 1.58 * SH, 0.09, col('#cfd4da'), { cell: hide });
          fq(face, u + 0.025, u + w - 0.025, 1.35 * SH, 1.53 * SH, 0.094, col('#7c848e'), { cell: hide });
        } else if (r < 0.3) {
          // Vent grille low on the wall.
          const u = 0.2 + rnd(x, y, 66) * 0.4;
          fq(face, u, u + 0.2, 0.13 * SH, 0.26 * SH, 0.007, col('#4a4f58'), { cell: hide });
        }
        // Downpipe near one end of the wall.
        if (rnd(x, y, 67 + face) < 0.22) fbox(face, 0.045, 0.075, 0, h - 0.03, 0.022, mul(wall, 0.62), { cell: hide, dark: 0.8 });
      };
      win(0, b.seedL); win(1, b.seedR);
      // Roof clutter, different on every roof: air conditioner, vent, antenna, water tank, skylight, hatch, solar panels.
      const top: QOpt = { cell: hide }, rr = rnd(x, y, 70), rx = 0.18 + rnd(x, y, 71) * 0.4, ry = 0.18 + rnd(x, y, 72) * 0.4;
      if (b.roofBox === 1) {
        g.box(x + 0.5, h, y + 0.25, x + 0.75, h + 0.3 * SH, y + 0.45, col('#cfd4da'), col('#a9afb6'), { cell: hide, dark: 0.8 });
        g.quad([x + 0.54, h + 0.3 * SH + 0.002, y + 0.42], [x + 0.71, h + 0.3 * SH + 0.002, y + 0.42], [x + 0.71, h + 0.3 * SH + 0.002, y + 0.28], [x + 0.54, h + 0.3 * SH + 0.002, y + 0.28], col('#5c636d'), top);
      }
      if (b.roofBox === 2) g.box(x + 0.2, h, y + 0.6, x + 0.32, h + 0.5 * SH, y + 0.72, mul(roof, 0.8), mul(wall, 0.7), { cell: hide, dark: 0.8 });
      if (b.roofBox === 0) {
        if (rr < 0.07 && b.st >= 2) {
          // Antenna mast with a cross bar.
          g.box(x + rx, h, y + ry, x + rx + 0.016, h + 0.62, y + ry + 0.016, col('#8a9099'), col('#6d737c'), top);
          g.box(x + rx - 0.07, h + 0.5, y + ry, x + rx + 0.086, h + 0.512, y + ry + 0.016, col('#8a9099'), col('#6d737c'), top);
          if (b.st >= 4) g.ball(x + rx + 0.008, h + 0.64, y + ry + 0.008, 0.018, 0.018, 0.018, col('#7a1f1f'), { cell: hide, glow: col('#ff3b30') }, true);
        } else if (rr < 0.12 && !b.glass) {
          // Water tank on legs.
          for (const [dx, dy] of [[0, 0], [0.2, 0], [0, 0.2], [0.2, 0.2]]) g.box(x + rx + dx - 0.012, h, y + ry + dy - 0.012, x + rx + dx + 0.012, h + 0.1, y + ry + dy + 0.012, col('#5b4a3c'), col('#4a3c30'), top);
          g.box(x + rx - 0.03, h + 0.1, y + ry - 0.03, x + rx + 0.23, h + 0.32, y + ry + 0.23, col('#9a7350'), col('#7f5d40'), { cell: hide, dark: 0.82 });
          g.ball(x + rx + 0.1, h + 0.32, y + ry + 0.1, 0.13, 0.06, 0.13, col('#6f7780'), top, true);
        } else if (rr < 0.2) {
          // Skylight: glass that mirrors the sky by day and glows at night.
          const lit = rnd(x, y, 73) < 0.5;
          g.box(x + rx, h, y + ry, x + rx + 0.34, h + 0.035, y + ry + 0.26, col('#9fc4dc'), col('#737b86'), { cell: hide }, { cell: hide, gloss: 1, glow: lit ? mul(WARM, 0.7) : undefined });
        } else if (rr < 0.26) {
          // Roof hatch / stair head with a door.
          g.box(x + rx, h, y + ry, x + rx + 0.3, h + 0.26, y + ry + 0.3, mul(roof, 0.85), mul(wall, 0.86), { cell: hide, dark: 0.78 });
          g.quad([x + rx + 0.09, h, y + ry + 0.303], [x + rx + 0.21, h, y + ry + 0.303], [x + rx + 0.21, h + 0.2, y + ry + 0.303], [x + rx + 0.09, h + 0.2, y + ry + 0.303], col('#4a4f58'), top);
        } else if (rr < 0.31 && b.glass) {
          // Solar panels: two tilted, glossy slabs.
          for (const d of [0, 0.2]) g.quad([x + rx, h + 0.02, y + ry + d + 0.16], [x + rx + 0.4, h + 0.02, y + ry + d + 0.16], [x + rx + 0.4, h + 0.1, y + ry + d], [x + rx, h + 0.1, y + ry + d], col('#1c3050'), { cell: hide, gloss: 1.2 });
        } else if (rr < 0.36) {
          // Small vent caps.
          for (const d of [0, 0.14]) g.box(x + rx + d, h, y + ry, x + rx + d + 0.06, h + 0.07, y + ry + 0.06, col('#aab0b8'), col('#858b94'), { cell: hide, dark: 0.8 });
        }
      }
      if (b.neon) {
        // Night trim: a neon line under the roof edge on the two faces you can see.
        const nc = col(b.neon), day = col('#3a3f48'), o: QOpt = { cell: hide, glow: nc }, t0 = h - 0.07, t1 = h - 0.035;
        g.quad([x, t0, y + 1.012], [x + 1, t0, y + 1.012], [x + 1, t1, y + 1.012], [x, t1, y + 1.012], day, o);
        g.quad([x + 1.012, t0, y + 1], [x + 1.012, t0, y], [x + 1.012, t1, y], [x + 1.012, t1, y + 1], day, o);
      }
      const door = (face: 0 | 1) => {
        const dframe = col('#5a3d26'), glass = col('#c8e6ff'), stripe = col(b.stripe), white = col('#ffffff');
        fq(face, 0.3, 0.7, 0, 0.85 * SH, 0.008, dframe, { cell });
        fq(face, 0.36, 0.64, 0.1 * SH, 0.75 * SH, 0.014, glass, { cell, glow: WARM, gloss: 0.8, k4: [0.82, 0.82, 1.05, 1.05] });
        // Shop windows either side of the door, glowing at night.
        for (const u of [0.05, 0.74]) {
          fq(face, u, u + 0.21, 0.24 * SH, 0.8 * SH, 0.008, dframe, { cell });
          fq(face, u + 0.025, u + 0.185, 0.3 * SH, 0.74 * SH, 0.014, glass, { cell, glow: mul(WARM, 0.85), gloss: 0.8, k4: [0.82, 0.82, 1.05, 1.05] });
        }
        for (let i = 0; i < 6; i++) {
          const u0 = 0.05 + i * 0.15, u1 = 0.2 + i * 0.15, c = i % 2 ? white : stripe, o: QOpt = { cell, glow: i % 2 ? undefined : mul(stripe, 0.7) };
          // A real awning: it slopes out from the wall and has a front lip.
          g.quad(p(face, u0, 1.0 * SH, 0.16), p(face, u1, 1.0 * SH, 0.16), p(face, u1, 1.22 * SH, 0.004), p(face, u0, 1.22 * SH, 0.004), c, o);
          g.quad(p(face, u0, 0.9 * SH, 0.16), p(face, u1, 0.9 * SH, 0.16), p(face, u1, 1.0 * SH, 0.16), p(face, u0, 1.0 * SH, 0.16), mul(c, 0.85), o);
        }
        const q = p(face, 0.5, 1.6 * SH, 0.02);
        signs.push({ x: q[0], y: q[2], z: q[1], text: b.sign, size: 0.16, cell: [x, y], place: b.place });
      };
      if (b.doorL) door(0);
      if (b.doorR) door(1);
    }
    // Props: every box the 2D prop functions draw, at the same place, size and colour; those standing on the ground get a darker foot.
    const lg = new Geo(), lidAt = new Map<number, { v0: number; n: number; x0: number; z0: number; x1: number; z1: number }>();
    if (doll) {
      yield* doll.interior(); yield* doll.hqRooms(); yield 0.52; yield* doll.street(); yield 0.6; doll.leftovers(sc.boxes); wins.push(...doll.wins);
      for (const l of doll.lids(lg)) lidAt.set(l.y * 4096 + l.x, { v0: l.v0, n: l.n, x0: l.x + 0.23, z0: l.y + 0.36, x1: l.x + 0.9, z1: l.y + 0.84 });
    } else for (const b of sc.boxes) {
      if (b.lid) {
        const v0 = lg.pos.length / 3;
        lg.box(b.x0, b.b * SH, b.y0, b.x1, (b.b + b.h) * SH, b.y1, col(b.top), col(b.left));
        lidAt.set(b.lid[1] * 4096 + b.lid[0], { v0, n: lg.pos.length / 3 - v0, x0: b.x0, z0: b.y0, x1: b.x1, z1: b.y1 });
        continue;
      }
      // Boxes drawn later in the same cell sit a hair outside earlier ones, so shared faces never flicker.
      const e = (b.o ?? 0) * 0.0015, o: QOpt = { dark: b.b < 0.05 && b.h > 0.12 ? 0.82 : 1 };
      if (b.glow) o.glow = col(b.glow);
      g.box(b.x0 - e, b.b * SH, b.y0 - e, b.x1 + e, (b.b + b.h) * SH + e * 0.5, b.y1 + e, col(b.top), col(b.left), o);
    }
    for (const b of sc.balls) g.ball(b.x, b.z, b.y, b.rx, b.ry, b.rx, col(b.color), { glow: b.glow ? col(b.glow) : undefined, sway: b.sway }, b.lo);
    if (!doll) for (const t of sc.trees) {
      const s = 0.16 + t.seed * 0.06, w = s / KX, hh = s / KY, v = 0.9 + 0.2 * rnd(Math.round(t.x * 97), Math.round(t.y * 89), 5);
      const c = t.seed < 0.5 ? ['#3f8a46', '#4fa155', '#62b866'] : ['#3b7f5a', '#4a9a6b', '#5fb37e'];
      g.box(t.x - 0.06 * w, 0, t.y - 0.06 * w, t.x + 0.06 * w, 1.3 * hh, t.y + 0.06 * w, col('#7a5434'), col('#7a5434'), { dark: 0.7 });
      // Crowns move in the wind, more toward the top.
      g.ball(t.x, 1.6 * hh, t.y, 0.85 * w, 0.8 * hh, 0.85 * w, mul(col(c[0]), v), { sway: 0.55 });
      g.ball(t.x - 0.2 * w, 1.9 * hh, t.y + 0.2 * w, 0.6 * w, 0.58 * hh, 0.6 * w, mul(col(c[1]), v), { sway: 0.8 });
      g.ball(t.x + 0.18 * w, 2.15 * hh, t.y - 0.05 * w, 0.4 * w, 0.4 * hh, 0.4 * w, mul(col(c[2]), v), { sway: 1 });
    }
    if (!doll) for (const l of sc.lamps) {
      g.box(l.x - 0.035, 0, l.y - 0.035, l.x + 0.035, 0.07, l.y + 0.035, col('#2c3038'), col('#2c3038'));
      g.box(l.x - 0.018, 0, l.y - 0.018, l.x + 0.018, LAMP_H, l.y + 0.018, col('#3a3f48'), col('#3a3f48'), { dark: 0.8 });
      g.ball(l.x, LAMP_H, l.y, 0.05, 0.05, 0.05, col('#d9dde3'), { glow: col('#ffe2a0') });
    }
    // Neon noir dressing (dressing.ts): decorative boxes merged into this same mesh, so no extra draw call.
    const dressed = dressDistrict(sc);
    if (doll) doll.billboards(); else for (const d of dressed) {
      const o: QOpt = { cell: d.roof ? [(d.cell[0] + 0.5) / CW, (d.cell[1] + 0.5) / CH, 1] : [(d.cell[0] + 0.5) / CW, (d.cell[1] + 0.5) / CH, 0] };
      if (d.glow) { o.glow = col(d.glow); o.on = d.on; }
      const c = col(d.color);
      g.box(d.x0, d.y0, d.z0, d.x1, d.y1, d.z1, c, c, o);
    }
    const dressL = dressLights(dressed), fountains = doll ? fxSceneFrom(sc).fountains : [];
    if (fountains.length) group.add(this.basins(fountains));
    yield;
    if (sc.gear) this.roofGear(g, sc.gear, CW, CH, st, doll);
    yield 0.64;
    if (doll) yield* doll.k.pour(g);
    yield 0.74;
    const refl = this.bakeRefl(sc, wins, dressL); yield 0.78;
    const geo = yield* g.steps(); yield 0.83;
    const mesh = new THREE.Mesh(geo, this.townMat('town'));
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    // Dollhouse casters are the faces you see (chunks), so they are pulled a hair inside the surface they
    // would otherwise shade; the tops of lowered blocks cast nothing (the map can lag a moving wall by a few frames).
    const depth = this.kept(doll ? 'depth doll' : 'depth', () => {
      const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), inset = doll ? 'transformed -= normal * 0.015; if (aCell.x >= 0.0 && aCell.z > -0.5 && fK < 0.97 ) transformed.y -= normal.y > 0.9 ? 500.0 : 0.22;' : '';
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uFac = this.U.uFac;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCell; uniform sampler2D uFac;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_FAC}${inset}`);
      };
      return m;
    });
    mesh.customDepthMaterial = depth;
    if (doll) yield* this.chunks(mesh, CW, CH, 7, DRAW.town, group, tiles); else { mesh.layers.enable(MIRRORED); group.add(mesh); }
    yield 0.93;
    if (doll) {
      const tg = new Geo(); yield* doll.thin.pour(tg); yield;
      const tm = new THREE.Mesh(tg.build(), this.kept(`thin ${this.fxOn}`, () => this.world('static', undefined, true, true))); tm.customDepthMaterial = depth; yield* this.chunks(tm, CW, CH, 3, DRAW.thin, group, tiles);
    }
    yield 0.96;
    let lids: Lids | null = null, booths: Booths | null = null, tapes: THREE.Mesh | null = null;
    if (lidAt.size) {
      const lm = new THREE.Mesh(lg.build(), this.townMat('part'));
      lm.castShadow = lm.receiveShadow = true; lm.frustumCulled = false;
      lm.customDepthMaterial = depth; if (doll) lm.renderOrder = DRAW.lids;
      lm.layers.enable(MIRRORED); group.add(lm);
      lids = { mesh: lm, at: lidAt, base: Float32Array.from(lg.pos), lifted: -1, key: '' };
    }
    if (doll) {
      const bg = new Geo(), at = doll.booths(bg);
      if (at.length) {
        const bm = new THREE.Mesh(bg.build(), this.townMat('part'));
        bm.castShadow = bm.receiveShadow = true; bm.frustumCulled = false; bm.customDepthMaterial = depth; bm.renderOrder = DRAW.booths;
        bm.layers.enable(MIRRORED); group.add(bm);
        booths = { mesh: bm, at, pos: Float32Array.from(bg.pos), nor: Float32Array.from(bg.nor), moved: null, key: '' };
      }
    }
    yield;
    if (doll) {
      const tg = new Geo();
      if (doll.tapes(tg)) { const m = (tapes = new THREE.Mesh(tg.build(), this.townMat('part'))); m.frustumCulled = false; m.customDepthMaterial = depth; m.renderOrder = DRAW.booths; group.add(m); }
    }
    // Signs: icon billboards, pulled a little toward the camera so their own wall never clips them.
    const signAt: SignAt[] = [];
    for (const s of signs) {
      yield;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glyph(s.text, s.disc, !!sc.town), transparent: true }));
      const k = SIGN_PULL;
      sp.position.set(s.x + KY * k, s.z + 0.5 * k, s.y + KY * k);
      const w = (s.size * 1.35) / KX; sp.scale.set(w, w, 1); sp.layers.enable(MIRRORED);
      group.add(sp);
      signAt.push({ s: sp, cell: s.cell, size: s.size, place: s.place, away: 0 });
    }
    // Halos: one point sprite per lamp head and neon sign, drawn additively at night.
    const hp: number[] = [], hc: number[] = [];
    for (const l of sc.lamps) { hp.push(l.x + 0.1, LAMP_H + 0.08, l.y + 0.1); hc.push(1, 0.78, 0.42); }
    for (const n of sc.neon) { if (n.place && stateAt(n.place, 23) === 'closed') continue; const c = col(n.color); hp.push(n.x + 0.1, 1.3 * SH, n.y + 0.1); hc.push(c.r, c.g, c.b); }
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
    hg.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3));
    const halos = new THREE.Points(hg, this.kept('halo', () => new THREE.PointsMaterial({ map: this.radial(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false, size: 40 })));
    halos.frustumCulled = false; group.add(halos);
    return { sc, group, map: gt, avg, facData, fac, fog, sight, glass, detail, refl, signs: signAt, tiles, lids, booths, tapes, halos, dressL, fountains };
  }

  /** The town's meshes with their two materials: the plain one, and the one that keeps clear of the room you are in and of the glass. */
  private cutters: { m: THREE.Mesh; plain: THREE.Material; cut: THREE.Material }[] = [];
  private cutOn = false;
  /** The glass: the same tiles once more over everything else, nearest first, so only the front of a building is in it. */
  private panes: { m: THREE.Mesh; of: THREE.Mesh }[] = [];
  private glass(f: Frame3D, sc: Scene3D) {
    const U = this.U, q = f.stage ? null : f.glass ?? null, to = q ? 1 : 0, k = U.uGlassK.value + (to - U.uGlassK.value) * (f.calm ? 1 : 1 - Math.exp(-f.dt / GLASS.ms));
    U.uGlassK.value = Math.abs(to - k) < 0.01 ? to : k;
    if (q && q.map.length === sc.CW * sc.CH) {
      U.uGlassAt.value.set(q.x, q.h * SH, q.y, q.h > 0 ? 1 : GLASS.street);
      const d = U.uGlass.value!.image.data as Uint8Array;
      if (d.some((v, i) => v !== q.map[i])) { d.set(q.map); U.uGlass.value!.needsUpdate = true; }
    }
    const on = U.uGlassK.value > 0;
    if (on && !this.panes.length) {
      // The first pass only finds the nearest surface: two layers of glass would let you see into the building.
      const pane = () => this.world('static', undefined, false, false, false, true), mat = this.kept('pane', pane), depth = this.kept('pane depth', pane); depth.colorWrite = false; mat.depthWrite = false;
      this.tiles.forEach((t, i) => {
        if (!(t.m.material as THREE.Material).userData.town && !this.cutters.some((c) => c.m === t.m)) return;
        [depth, mat].forEach((q, n) => { const m = new THREE.Mesh(t.m.geometry, q); m.renderOrder = DRAW.glass + n + i * 0.001; m.matrixAutoUpdate = false; this.district.add(m); this.panes.push({ m, of: t.m }); });
      });
    }
    for (const p of this.panes) p.m.visible = on && p.of.visible;
  }
  private townCut() {
    const on = this.U.uRoomK.value > 0.5 || this.U.uGlassK.value > 0;
    if (!this.cutters.length) {
      const cuts = new Map<THREE.Material, THREE.Material>();
      this.district.traverse((o) => {
        const m = o as THREE.Mesh, plain = m.material as THREE.Material;
        if (!m.isMesh || !plain.userData.town) return;
        let cut = cuts.get(plain);
        if (!cut) { cut = this.kept(`cut ${plain.userData.as}`, () => this.world('static', undefined, false, false, true)); cut.depthFunc = plain.depthFunc; cut.shadowSide = plain.shadowSide; cut.side = plain.side; cuts.set(plain, cut); }
        this.cutters.push({ m, plain, cut }); m.material = cut;
      });
      return;
    }
    if (on === this.cutOn) return;
    this.cutOn = on;
    for (const c of this.cutters) c.m.material = on ? c.cut : c.plain;
  }
  /** This frame's dark (sight.ts) for every shader that draws the street. */
  private sight(f: Frame3D, sc: Scene3D) {
    const q = f.sight, U = this.U, tx = U.uSight.value!, k = f.stage ? 0 : 1;
    U.uEye.value.set(q?.x ?? 0, q?.y ?? 0, (q?.dark ?? 0) * k, q?.far ?? SIGHT.far); U.uRoomK.value = q?.room ? q.roomK * k : 0; U.uOwn.value = q?.own ? 1 : 0;
    if (q?.room) U.uRoom.value.set(q.room.x0, q.room.y0, q.room.x1, q.room.y1);
    if (q && q.rev !== this.sightRev && q.map.length === sc.CW * sc.CH * 4) { this.sightRev = q.rev; (tx.image.data as Uint8Array).set(q.map); tx.needsUpdate = true; }
  }
  /** SIGHT_GLSL `sightLight` on the CPU, for the few sprites that have no shader of their own. */
  private lightAt(x: number, z: number, sc: Scene3D) {
    const e = this.U.uEye.value, rk = this.U.uRoomK.value; if (e.z <= 0 && rk <= 0) return 1;
    const i = Math.floor(x * 2), j = Math.floor(z * 2), W = sc.CW * 2, d = this.U.uSight.value!.image.data as Uint8Array;
    const seen = i >= 0 && j >= 0 && i < W && j < sc.CH * 2 && d[j * W + i] > 127 ? 1 - sstep(e.w * 0.6, e.w, Math.hypot(x - e.x, z - e.y)) : 0;
    const out = 1 - e.z * (1 - SIGHT.street) * (1 - seen);
    return out + (SIGHT.room - out) * rk;
  }

  frame(sc: Scene3D, f: Frame3D) {
    this.beforeGL?.();
    if (this.cur?.key !== sc.key) this.show(sc);
    const t = performance.now(), gap = t - this.last;
    this.last = t;
    if (gap < 250) {
      this.ema += (gap - this.ema) * 0.05;
    }
    this.stats.fps = Math.round(1000 / this.ema);
    const dpr = this.dpr();
    if (this.size.w !== f.w || this.size.h !== f.h || this.size.dpr !== dpr) { this.size = { w: f.w, h: f.h, dpr }; this.r.setPixelRatio(dpr); this.r.setSize(f.w, f.h, false); this.post.setSize(f.w, f.h, dpr, this.sceneDpr()); }
    // Camera: the exact 2:1 isometric projection of the 2D renderer.
    const s = f.tw / Math.SQRT2, c = this.cam, D = 120;
    c.left = -(f.w / 2) / s; c.right = (f.w / 2) / s; c.top = f.cy / s; c.bottom = -(f.h - f.cy) / s;
    c.position.set(f.camX + D * KY, D * 0.5, f.camY + D * KY); c.lookAt(f.camX, 0, f.camY); c.updateProjectionMatrix();
    // Walls down.
    let changed = false;
    const seen = this.facTmp, CW = sc.CW;
    seen.clear();
    for (const [k, val] of f.walls) {
      if (k >> 12 !== f.kind) continue;
      const i = ((k >> 6) & 63) * CW + (k & 63), v = Math.round(255 * val);
      if (v >= AJAR) continue; // it stands, like every block that isn't listed
      seen.add(i);
      if (this.facData[i] !== v) { this.facData[i] = v; changed = true; }
    }
    // Somebody's front door is open: their wall has a hole in it. No shadow changes with that.
    let ajar = false;
    if (sc.town) for (const q of f.more?.fronts ?? []) if (q.open > 0.01) { const i = q.cell.y * CW + q.cell.x; if (seen.has(i)) continue; seen.add(i); if (this.facData[i] !== AJAR) { this.facData[i] = AJAR; ajar = true; } }
    for (const i of this.facSet) if (!seen.has(i)) { if (this.facData[i] === AJAR) ajar = true; else changed = true; this.facData[i] = 255; }
    this.facTmp = this.facSet; this.facSet = seen;
    if (changed || ajar) this.U.uFac.value!.needsUpdate = true;
    if (changed) this.shadowDirty = true;
    this.stage.update(f.stage);
    this.liftLid(f.binLid ?? null); this.openBooth(f.booth ?? null); if (this.tapes) this.tapes.visible = f.tapes !== false;
    this.drawVehicles(f.vehicles ?? []);
    this.district.visible = !f.stage || f.stage.sink > 0.12;
    this.light(f, t);
    // Shadows are redrawn only when walls moved or the sun did, and at most about 8 times a second.
    if (this.shadowDirty && t - this.shadowAt > 120) { this.r.shadowMap.needsUpdate = true; this.shadowDirty = false; this.shadowAt = t; this.maskDirty = true; }
    if (f.fog && f.fogKey !== this.fogKey) { this.fogKey = f.fogKey; const tx = this.U.uFog.value!; (tx.image.data as Uint8Array).set(f.fog); tx.needsUpdate = true; }
    this.sight(f, sc); this.glass(f, sc); this.townCut();
    const inRoom = this.U.uRoomK.value > 0.5 ? f.sight!.room : null;
    for (const sg of this.signs) {
      sg.s.visible = !sg.cell || this.facData[sg.cell[1] * CW + sg.cell[0]] > 153;
      if (inRoom && overRoom(inRoom, sg.s.position.x, sg.s.position.y, sg.s.position.z, sg.size)) { sg.s.visible = false; continue; }
      // A place's icon steps back while somebody stands in front of it: a head would stick out of it.
      // One on a pole (the metro's M) turns to glass while it hangs over you or a hunter: you find yourself coming up the stairs, and whoever waits there.
      let hid = !sg.s.visible ? 0 : sg.place ? ((f.people ?? []).some((p) => inFront(p, sg.s.position, sg.size)) ? 1 : 0) : (f.people ?? []).some((p) => (p.o.me || p.look === 'hunter') && signCovers(p, sg.s.position, sg.size)) ? 0.75 : 0;
      const glass = sg.cell && f.glass?.map[sg.cell[1] * CW + sg.cell[0]] === COVER && Math.hypot((sg.s.position.x - sg.s.position.z - f.glass.x + f.glass.y) * KX, (sg.s.position.y - f.glass.h * SH) * 0.86603 - (sg.s.position.x + sg.s.position.z - f.glass.x - f.glass.y) * 0.35355 - 0.4) < 0.9;
      if (glass) hid = Math.max(hid, 1 - GLASS.solid);
      sg.away += (hid - sg.away) * Math.min(1, f.dt / 90); if (Math.abs(hid - sg.away) < 0.02) sg.away = hid;
      (sg.s.material as THREE.SpriteMaterial).opacity = 1 - sg.away; if (sg.away === 1) sg.s.visible = false;
      (sg.s.material as THREE.SpriteMaterial).color.setScalar(this.lightAt(sg.s.position.x, sg.s.position.z, sc) * (sg.place ? signLevel(sg.place, this.U.uHour.value, f.now) * (f.blackout ? 0.45 : 1) : 1));
    }
    // uShadowM is the light's own matrix object, so it is always the one the shadow map was drawn with.
    this.U.uShadowMap.value = this.sun.shadow.map?.texture ?? null;
    if (this.lightDirty) { this.lightDirty = false; this.r.setRenderTarget(this.lightRT); this.r.render(this.lightScene, this.maskCam); this.r.setRenderTarget(null); }
    this.figures(f.figs); this.figMesh.visible = !f.figs.hidden;
    if (this.cur?.town) { const near: { x: number; y: number }[] = f.stage?.thin ?? (f.people ?? []).filter((p) => !p.o.lying).sort((a, b) => Math.hypot(a.x - f.camX, a.y - f.camY) - Math.hypot(b.x - f.camX, b.y - f.camY)); this.who.forEach((w, i) => { const p = near[i]; if (p) w.set(p.x, p.y); else w.set(-99, -99); }); }
    if (f.people) { this.actors ??= this.makeActors(); this.actors.update(f.people, f.vans ?? [], f.now, f.calm, f.more); } else this.actors?.hide();
    if (this.marked) { this.marks3!.update(); this.marked = false; } else this.marks3?.hide();
    this.fx.setEnabled(this.fxOn && !(f.stage && f.stage.sink <= 0.12));
    if (this.fxOn) { this.fx.setWallsTexture(this.U.uFac.value); this.fx.update({ now: f.now, dt: f.dt, nightK: f.nightK, blackout: f.blackout, wet: f.rain ?? 0, camX: f.camX, camY: f.camY, tw: f.tw, w: f.w, h: f.h, dpr: this.sceneDpr(), cy: f.cy, smoke: f.smoke, calm: f.calm, clear: !!this.cur?.town }); }
    if (this.halos && this.fxOn) (this.halos.material as THREE.PointsMaterial).opacity *= 0.25;
    this.reflect(f); this.cullTiles(f, this.r.shadowMap.needsUpdate);
    this.U.uInk.value.set(f.camX, f.camY, this.cur?.town && this.fxOn && this.post.hdr ? 1 : 0);
    this.post.render(this.scene, c, { ink: this.U.uInk.value.z, nightK: f.nightK, blackout: f.blackout, danger: this.danger, calm: f.calm, hour: f.hour, caught: f.caught, now: f.now, dt: f.dt, enabled: this.fxOn });
    this.stats.calls = this.fxOn ? this.post.stats.calls : this.r.info.render.calls; this.stats.tris = this.fxOn ? this.post.stats.tris : this.r.info.render.triangles;
    if (this.maskDirty && this.sun.shadow.map) {
      // The shadow map was just redrawn: resolve it into the ground mask (the ground shows it from the next frame on).
      this.maskDirty = false;
      this.U.uShadowMap.value = this.sun.shadow.map.texture;
      this.r.setRenderTarget(this.mask); this.r.render(this.maskScene, this.maskCam); this.r.setRenderTarget(null);
    }
  }

  /**
   * Time of day. The sun climbs and swings through the day and its colour follows its height as a black-body temperature
   * (about 2000 K at the horizon, 5400 K at noon); the sky and ground ambient are art-directed: warm and clear by day,
   * pink at dusk, violet at night. After dusk the moon takes over as the directional light, so night has shadows too.
   * Wet weather is overcast: weaker sun, greyer sky, no cloud patches.
   */
  private light(f: Frame3D, t: number) {
    const k = f.nightK, dusk = 4 * k * (1 - k), dark = f.blackout ? 0.55 : 1, wet = Math.min(1, Math.max(0, f.wet ?? 0));
    const sunW = 1 - sstep(0.45, 0.72, k), moonW = sstep(0.72, 0.95, k), isMoon = k >= 0.72;
    const hour = f.hour ?? 13 + 7.4 * Math.min(1, k / 0.72);
    // Sun path: low in the morning from the far left, high at one o'clock, low again in the evening; always from the left so shadows fall away from you.
    const el = (isMoon ? 52 : 17 + 33 * Math.sin(Math.PI * Math.min(1, Math.max(0, (hour - 5.5) / 15)))) * Math.PI / 180;
    const az = (isMoon ? -38 : -52 + 47 * Math.min(1, Math.max(0, (hour - 6) / 14))) * Math.PI / 180;
    this.wantDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    if (!this.dirSet || (this.wantDir.angleTo(this.U.uSunDir.value) > 0.012 && t - this.shadowAt > 300)) {
      this.dirSet = true;
      this.U.uSunDir.value.copy(this.wantDir);
      const tg = this.sun.target.position;
      this.sun.position.set(tg.x + this.wantDir.x * 80, this.wantDir.y * 80, tg.z + this.wantDir.z * 80);
      this.shadowDirty = true; this.shadowAt = 0;
    }
    // Directional light: the sun's black-body colour by height, or cool moonlight.
    const sun = kelvin(2000 + 3400 * sstep(0.26, 0.8, el), this.cA).multiplyScalar(1.02 * sunW * (1 - 0.5 * wet));
    sun.r += 0.09 * moonW; sun.g += 0.14 * moonW; sun.b += 0.3 * moonW;
    this.U.uSun.value.copy(sun).multiplyScalar(dark);
    // Sky light from above.
    const sky = this.cB.setRGB(0.58 + (0.14 - 0.58) * k, 0.64 + (0.17 - 0.64) * k, 0.78 + (0.38 - 0.78) * k);
    sky.r += (0.52 - sky.r) * dusk * 0.5; sky.g += (0.36 - sky.g) * dusk * 0.5; sky.b += (0.44 - sky.b) * dusk * 0.5;
    const grey = (sky.r + sky.g + sky.b) / 3, ov = Math.max(DAY_LIGHT.overcast, wet * 0.55) * (1 - k);
    sky.r += (grey * 0.95 - sky.r) * ov; sky.g += (grey * 0.97 - sky.g) * ov; sky.b += (grey - sky.b) * ov;
    this.U.uSky.value.copy(sky).multiplyScalar(dark * (1 - (1 - DAY_LIGHT.skyScale) * (1 - k)));
    // The dollhouse night: less blue wash over everything, stronger pools of light.
    if (this.cur?.town) { const s = this.U.uSky.value; s.r *= 1 + 0.22 * k; s.g *= 1 - 0.08 * k; s.b *= 1 - 0.34 * k; }
    this.U.uSkyRefl.value.copy(sky).multiplyScalar(dark * (0.5 - 0.2 * k));
    // Ground light from below, and the bounce of the sun off the ground (it carries the ground's colour).
    this.U.uGnd.value.setRGB(0.55 + (0.12 - 0.55) * k, 0.55 + (0.13 - 0.55) * k, 0.58 + (0.29 - 0.58) * k).multiplyScalar(dark);
    // ... and a warm breath from below, so walls keep their own colour in the dark and stand off the roofs above them.
    if (this.cur?.town) { const s = this.U.uGnd.value; s.r += 0.11 * k * dark; s.g += 0.035 * k * dark; s.b -= 0.03 * k * dark; }
    this.U.uBounce.value.copy(this.gAvg).multiply(this.U.uSun.value).multiplyScalar(0.55);
    this.U.uNight.value = k * (f.blackout ? 0.12 : 1);
    // Lit windows, neon and lamp heads are brighter than white, so a bloom pass can pick them up; they still read right when clamped.
    this.U.uGlow.value = this.U.uNight.value * 1.35 + (this.cur?.town ? 0.2 * (1 - k) : 0);
    // An open place shows by day as well, so its front and its furniture never drop to the windows' daytime level.
    this.U.uRoomGlow.value = f.blackout ? 0.1 : 0.5 + 0.85 * k;
    if (f.room) { this.U.uRoomAt.value.set(f.room.x, f.room.y, f.room.dx, f.room.dy); this.U.uPieces.value.set(f.room.lit[0] ?? 0, f.room.lit[1] ?? 0, f.room.lit[2] ?? 0, 0); } else this.U.uRoomAt.value.set(-9, -9, -9, -9);
    this.U.uLamp.value = k * (f.blackout ? 0 : 2.2); this.U.uCity.value = k * (f.blackout ? 0 : this.cur?.town ? 1.35 : 1);
    this.U.uWet.value = wet; this.U.uWind.value = 1 + 1.3 * Math.max(wet, f.rain ?? 0); this.U.uTime.value = (f.now % 1e7) / 1000;
    this.U.uCloud.value = 0.3 * (1 - k) * sunW * (1 - wet);
    // People's shadows: a capsule along the light's ground direction, longer when the light is low.
    const hl = Math.hypot(this.U.uSunDir.value.x, this.U.uSunDir.value.z) || 1;
    this.shU.uShDir.value.set(-this.U.uSunDir.value.x / hl, -this.U.uSunDir.value.z / hl, Math.min(1.1, 0.42 * hl / Math.max(0.2, this.U.uSunDir.value.y)));
    this.shU.uShK.value = (DAY_LIGHT.personShadow * sunW * (1 - 0.6 * wet) + 0.3 * moonW) * dark;
    this.shU.uContact.value = 0.5 + 0.1 * wet;
    this.r.setClearColor(this.bg.setRGB(0.012 + (0.004 - 0.012) * k, 0.014 + (0.005 - 0.014) * k, 0.02 + (0.014 - 0.02) * k));
    if (this.halos) { const m = this.halos.material as THREE.PointsMaterial; m.opacity = 0.4 * k * (f.blackout ? 0 : 1) * (1 - 0.85 * Math.max(0, ((f.sight?.dark ?? 0) - SIGHT.roof) / (1 - SIGHT.roof), f.sight?.roomK ?? 0)); m.size = f.tw * 0.55 * this.sceneDpr(); this.halos.visible = m.opacity > 0.01; }
    // The neon signs nearest the camera light the street in front of them, the dressing signs once they have switched on
    // (their light is a shader light too, never a three.js light: NIGHT_LOOK.shaderLights is the cap).
    const nHour = f.hour ?? (k >= 1 ? 0 : 12);
    this.U.uHour.value = nHour; this.U.uSignGlow.value = signGlow(nHour, k, f.blackout);
    if (f.now - this.neonAt > 400 || this.neonAt > f.now) {
      this.neonAt = f.now;
      this.near = nearestNeons<NeonCand>([...this.cur!.neon.filter((n) => !n.place || stateAt(n.place, nHour) !== 'closed').map((n) => ({ x: n.x, y: n.y, z: 0.45, color: n.color })), ...this.dressL.map((l) => ({ x: l.x, y: l.z, z: l.y, color: l.color, on: l.on }))], f.camX, f.camY, NEONS * 4);
    }
    const on = k * (f.blackout ? 0 : 1.5);
    const picked = this.pickedNeons, levels = this.pickedLevels, n = pickNeons(this.near, nHour, on, picked, levels);
    let li = 0;
    for (; li < n; li++) {
      const e = picked[li];
      this.U.uNeonP.value[li].set(e.x, e.z, e.y); this.U.uNeonC.value[li].copy(col(e.color)).multiplyScalar(on * levels[li] * (e.on === undefined ? 1 : 0.6));
    }
    for (; li < NEONS; li++) { this.U.uNeonP.value[li].set(0, -99, 0); this.U.uNeonC.value[li].setRGB(0, 0, 0); }
  }

  /** Traffic (decision 188): one dynamic mesh, in world coordinates (the static shader ignores the model matrix). It takes
   *  the shadow map but casts none (that map is redrawn only when walls or the sun move); a dark footprint stands in. */
  private vehMesh: THREE.Mesh | null = null;
  private drawVehicles(vs: VehFrame[]) {
    const old = this.vehMesh;
    if (!vs.length) { if (old) old.visible = false; return; }
    // Each vehicle fades as a whole (dithered in the shader), so one driving in and out of sight never pops (owner QA, Dec 2026).
    const g = new Geo(), fade: number[] = [];
    for (const v of vs) {
      if (v.alpha <= 0.01) continue;
      const n0 = g.pos.length / 3;
      for (const p of v.parts) {
        const y0 = p.b * SH, y1 = (p.b + p.h) * SH, top = col(p.top), side = col(p.side), o: QOpt = p.glow ? { glow: col(p.glow) } : {};
        const at = (i: number, y: number): V3 => [p.q[i].x, y, p.q[i].y];
        // Corners are rear-left, front-left, front-right, rear-right: flip the winding if the top would face down.
        const ccw = (p.q[1].x - p.q[0].x) * (p.q[3].y - p.q[0].y) - (p.q[1].y - p.q[0].y) * (p.q[3].x - p.q[0].x) < 0;
        const ord = ccw ? [0, 1, 2, 3] : [0, 3, 2, 1];
        if (p.h <= 0) { g.quad(at(ord[0], y0), at(ord[1], y0), at(ord[2], y0), at(ord[3], y0), top, { n: [0, 1, 0] }); continue; }
        g.quad(at(ord[0], y1), at(ord[1], y1), at(ord[2], y1), at(ord[3], y1), top, { ...o, n: [0, 1, 0] });
        for (let k = 0; k < 4; k++) { const i = ord[k], j = ord[(k + 1) % 4]; g.quad(at(i, y0), at(j, y0), at(j, y1), at(i, y1), side, { ...o, dark: 0.8 }); }
      }
      for (let k = g.pos.length / 3 - n0; k > 0; k--) fade.push(Math.min(1, v.alpha));
    }
    const geo = g.build();
    geo.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
    if (!old) {
      const m = new THREE.Mesh(geo, this.world('static', undefined, true));
      m.receiveShadow = true; m.castShadow = false; m.frustumCulled = false; m.layers.enable(MIRRORED);
      this.scene.add(m); this.vehMesh = m;
    } else { old.geometry.dispose(); old.geometry = geo; old.visible = true; }
  }

  /** The town's tiles and the box each can fill on screen (world units across and up, from the world's origin). */
  private tiles: Tile[] = [];
  /** Only tiles in view are drawn; a frame that redraws the shadow map needs them all, for the shadows that fall into view. */
  private cullTiles(f: Frame3D, all: boolean, mirror = false) {
    const c: THREE.OrthographicCamera = mirror ? this.mirror.cam : this.cam, u = (f.camX - f.camY) * KX, v = -(f.camX + f.camY) * 0.35355;
    for (const t of this.tiles) t.m.visible = all || (t.u1 > u + c.left && t.u0 < u + c.right && (mirror ? t.g1 : t.v1) > v + c.bottom && (mirror ? t.m0 : t.v0) < v + c.top);
  }
  /** Dollhouse look: the same static mesh drawn as up to N x N tiles, so the ones off screen cost nothing. They share one set of buffers.
   *  Tiles, and the faces in them, run from near to far, so the GPU shades little that ends up hidden. That is the building order
   *  backwards; with `Less` for `LessEqual`, faces that touch still come out in the order they were built, to the pixel. */
  private *chunks(whole: THREE.Mesh, CW: number, CH: number, N: number, order: number, group: THREE.Group, out: Tile[]): Steps {
    const src = whole.geometry, P = src.getAttribute('position').array, cell = src.getAttribute('aCell').array, I = src.index!.array, tiles: number[][] = Array.from({ length: N * N }, () => []);
    for (let i = I.length - 3; i >= 0; i -= 3) {
      if (i % 24576 === 0) yield;
      // Faces turned from the camera are never seen; without them the double-sided shadow pass leaves no fringe on lowered walls.
      const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      if ((uy * vz - uz * vy) * KY + (uz * vx - ux * vz) * 0.5 + (ux * vy - uy * vx) * KY <= 0) continue;
      const at = (o: number, size: number) => Math.max(0, Math.min(N - 1, Math.floor((((P[I[i] * 3 + o] + P[I[i + 1] * 3 + o] + P[I[i + 2] * 3 + o]) / 3) / size) * N)));
      tiles[at(2, CH) * N + at(0, CW)].push(I[i], I[i + 1], I[i + 2]);
    }
    const mat = whole.material as THREE.Material; mat.shadowSide = THREE.DoubleSide; mat.depthFunc = THREE.LessDepth;
    for (const t of tiles.reverse()) {
      if (!t.length) continue;
      yield;
      const g = new THREE.BufferGeometry();
      for (const n of Object.keys(src.attributes)) g.setAttribute(n, src.getAttribute(n));
      g.setIndex(t);
      // Everywhere its vertices can go (VERT_FAC): down to the street with their block, up on top of it (trim), and a little with the wind.
      const lo = [1e9, 0, 1e9], hi = [-1e9, 0, -1e9], box = { u0: 1e9, u1: -1e9, v0: 1e9, v1: -1e9, m0: 1e9, g1: -1e9 }, pad = 0.1;
      for (const i of t) {
        const x = P[i * 3], z = P[i * 3 + 2], raw = P[i * 3 + 1], h = cell[i * 3 + 2], y0 = Math.min(0, raw), y1 = Math.max(0, raw) + (h > 2.9 ? h - (h > 9.9 ? 10 : 3) : 0);
        lo[0] = Math.min(lo[0], x); hi[0] = Math.max(hi[0], x); lo[1] = Math.min(lo[1], y0); hi[1] = Math.max(hi[1], y1); lo[2] = Math.min(lo[2], z); hi[2] = Math.max(hi[2], z);
        const u = (x - z) * KX, v = -(x + z) * 0.35355;
        box.u0 = Math.min(box.u0, u - pad); box.u1 = Math.max(box.u1, u + pad); box.v0 = Math.min(box.v0, v + y0 * 0.86603 - pad); box.v1 = Math.max(box.v1, v + y1 * 0.86603 + pad); box.m0 = Math.min(box.m0, v - y1 * 0.86603 - pad); box.g1 = Math.max(box.g1, v - y0 * 0.86603 + pad);
      }
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2), Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 0.1);
      const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = whole.customDepthMaterial; m.renderOrder = order; m.layers.enable(MIRRORED);
      group.add(m); out.push({ m, ...box });
    }
  }
  /** Swing the door of the booth you use, on its left post out over the pavement, and take the receiver off its hook. */
  private openBooth(b: Frame3D['booth'] | null) {
    const L = this.booths; if (!L) return;
    const key = b && (b.door > 0.001 || b.held) ? `${b.x},${b.y},${b.door.toFixed(3)},${b.held ? [b.held.x, b.held.y, b.held.h].map((q) => q.toFixed(3)) : ''}` : '';
    if (key === L.key) return;
    L.key = key;
    const P = L.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, N = L.mesh.geometry.getAttribute('normal') as THREE.BufferAttribute, p = P.array as Float32Array, n = N.array as Float32Array;
    if (L.moved) for (const [to, from] of [[p, L.pos], [n, L.nor]]) to.set(from.subarray(L.moved.door * 3, L.moved.end * 3), L.moved.door * 3);
    const e = (L.moved = (key && b && L.at.find((q) => q.x === b.x && q.y === b.y)) || null);
    if (e && b) {
      const a = b.door * BOOTH_SWING, c = Math.cos(a), s = Math.sin(a), hx = e.x + BOOTH.a + 0.02, hz = e.y + BOOTH.b;
      for (let i = e.door * 3; i < e.hook * 3; i += 3) {
        const dx = L.pos[i] - hx, dz = L.pos[i + 2] - hz;
        p[i] = hx + dx * c - dz * s; p[i + 2] = hz + dx * s + dz * c;
        n[i] = L.nor[i] * c - L.nor[i + 2] * s; n[i + 2] = L.nor[i] * s + L.nor[i + 2] * c;
      }
      if (b.held) {
        const dx = b.held.x - e.x - BOOTH.hook[0], dy = b.held.h - BOOTH.hook[1], dz = b.held.y - e.y - BOOTH.hook[2];
        for (let i = e.hook * 3; i < e.end * 3; i += 3) { p[i] += dx; p[i + 1] += dy; p[i + 2] += dz; }
      }
    }
    P.needsUpdate = N.needsUpdate = true; this.shadowDirty = true;
  }
  /** Lift the lid of the dumpster you peek out of (decision 173): hinged on the far edge, the peek edge rises. */
  private liftLid(b: Frame3D['binLid'] | null) {
    const L = this.lids;
    if (!L) return;
    const key = b && b.k > 0.001 ? `${b.x},${b.y},${b.side},${b.k.toFixed(3)}` : '';
    if (key === L.key) return;
    L.key = key;
    const pos = L.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, arr = pos.array as Float32Array;
    const reset = (i: number) => { const e = L.at.get(i); if (e) arr.set(L.base.subarray(e.v0 * 3, (e.v0 + e.n) * 3), e.v0 * 3); };
    if (L.lifted >= 0) reset(L.lifted);
    L.lifted = -1;
    const e = b && b.k > 0.001 ? L.at.get(b.y * 4096 + b.x) : undefined;
    if (b && e) {
      const up = b.lift * SH * b.k, w = e.x1 - e.x0, d = e.z1 - e.z0;
      // Thrown over (`over`, radians): a true turn round the hinge, not the slant of a lid held up.
      const a = (b.over ?? 0) * b.k, cos = Math.cos(a), sin = Math.sin(a), len = b.side % 2 ? d : w;
      let y0 = Infinity; if (a) for (let i = e.v0; i < e.v0 + e.n; i++) y0 = Math.min(y0, L.base[i * 3 + 1]);
      for (let i = e.v0; i < e.v0 + e.n; i++) {
        const x = L.base[i * 3], z = L.base[i * 3 + 2];
        const t = b.side === 0 ? (x - e.x0) / w : b.side === 2 ? (e.x1 - x) / w : b.side === 1 ? (z - e.z0) / d : (e.z1 - z) / d;
        if (a) {
          const r = t * len, y = L.base[i * 3 + 1] - y0, to = r * cos - y * sin, j = i * 3 + (b.side % 2 ? 2 : 0);
          arr[j] = b.side === 0 ? e.x0 + to : b.side === 2 ? e.x1 - to : b.side === 1 ? e.z0 + to : e.z1 - to;
          arr[i * 3 + 1] = y0 + r * sin + y * cos;
        } else arr[i * 3 + 1] = L.base[i * 3 + 1] + up * Math.max(0, Math.min(1, t));
      }
      L.lifted = b.y * 4096 + b.x;
    }
    pos.needsUpdate = true;
    L.mesh.geometry.computeVertexNormals();
    this.shadowDirty = true;
  }

  private figures(f: Figs) {
    const m = this.figMesh.material as THREE.ShaderMaterial, g = this.figMesh.geometry as THREE.InstancedBufferGeometry;
    // A resized sheet needs a fresh texture; otherwise the same one is re-uploaded each frame.
    if (!this.figTex || this.figTex.userData.src !== f.canvas || this.figTex.userData.w !== f.canvas.width || this.figTex.userData.h !== f.canvas.height) {
      this.figTex?.dispose();
      this.figTex = host3D.texture(f.canvas);
      this.figTex.colorSpace = THREE.SRGBColorSpace; this.figTex.generateMipmaps = false; this.figTex.minFilter = THREE.LinearFilter;
      this.figTex.userData = { ...this.figTex.userData, src: f.canvas, w: f.canvas.width, h: f.canvas.height };
      m.uniforms.map.value = this.figTex;
    }
    else if (f.fresh !== false) host3D.refresh(this.figTex, f.canvas);
    m.uniforms.uCells.value.set(f.cols, f.rows);
    // The rim light looks up and to the left of each texel, where the key light comes from.
    m.uniforms.uRimOff.value.set(-0.011 / f.cols, 0.016 / f.rows);
    const n = Math.min(MAXP, f.at.length);
    for (let i = 0; i < n; i++) {
      this.figPos[i * 3] = f.at[i].x; this.figPos[i * 3 + 1] = (f.at[i].z ?? 0) * SH; this.figPos[i * 3 + 2] = f.at[i].y;
      this.figUV[i * 2] = i % f.cols; this.figUV[i * 2 + 1] = f.rows - 1 - Math.floor(i / f.cols);
    }
    g.instanceCount = n; (this.figShadow.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    g.getAttribute('iPos').needsUpdate = true; g.getAttribute('iUV').needsUpdate = true;
    this.heads(f, n);
  }

  /** Detailed heads over the sprites: the head sits where the sprite's head is (sprite nudge 0.22 across and 0.11 up, feet on the quad's y = 0, head 21.5 model units above them),
   *  moved, scaled and tilted with the body (figure.ts headPlacement). */
  private heads(f: Figs, n: number) {
    const U = 0.0135 / KY, R = 3.3 * U, UP = 0.11 + 21.5 * U, M = this.hM, C = this.hC;
    let ns = 0, nb = 0;
    for (let i = 0; i < n && f.heads; i++) {
      const h = f.heads[i]; if (!h || h.show === false) continue;
      const sc = h.scale ?? 1, tilt = h.tilt ?? 0, ct = Math.cos(tilt), st = Math.sin(tilt);
      for (const p of h.parts) {
        const sph = p.shape === 'sphere', k = sph ? ns++ : nb++, m = sph ? this.headSph : this.headBox;
        // Part offset in screen metrics (a world unit is 1 across, KY up), turned by the tilt (screen clockwise), then the head's own offset.
        const ox = p.at[0] * h.face * R * sc, oy = p.at[1] * R * sc * KY;
        const fx = ox * ct + oy * st + (h.dx ?? 0) * 0.0135, up = (-ox * st + oy * ct) / KY + (h.dy ?? 0) * U, fz = p.at[2] * R * sc;
        // Forward (+x) is screen-right, depth (+z) toward the camera.
        M.makeRotationAxis(this.hAxis, -tilt).scale(this.hS.set(p.size[0] * R * sc, p.size[1] * R * sc, p.size[2] * R * sc));
        M.setPosition(f.at[i].x + KY * 0.22 + 0.70711 * (fx + fz), UP + up + (f.at[i].z ?? 0) * SH, f.at[i].y + KY * 0.22 + 0.70711 * (fz - fx));
        m.setMatrixAt(k, M); m.setColorAt(k, C.set(p.color).multiplyScalar(p.glow ? 2.6 : 1));
      }
    }
    this.headSph.count = ns; this.headBox.count = nb;
    for (const m of [this.headSph, this.headBox]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}

function rnd(a: number, b: number, c = 0) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
