// Real people: scanned bodies (Microsoft Rocketbox, MIT; `folk/`, baked by scripts/folk) standing in the game's rest pose, painted, with a
// mask that says what is skin, hair and cloth so each wearer brings their own colours. Every person is a file of its own, fetched when
// first needed (web) or bundled (phones). Gear from wear.ts is drawn on top of them as before.
import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import type { Clay } from './clay';
import { B, JOINT, SLOT, SLOTS } from './people';
import { Sculpt } from './sculpt';
import { FOLK, type FolkKey } from './folk/index';

export type { FolkKey } from './folk/index';
/** What bake.py writes. `mean`: the average colour (linear) of skin, hair and each cloth slot, and how much brighter it is stored. */
export type Baked = { v: number; t: number; w: number; h: number; mean: Record<string, number[]>; mesh: string; art: string; mask: string };
export type Scan = {
  n: number; pos: Float32Array; nor: Float32Array; /** u, v, and 1 painted, 2 a card of loose hair cut out by the mask. */ uv: Float32Array;
  bone: Uint8Array; /** The second bone and its share. */ also: Float32Array; slot: Uint8Array; idx: Uint32Array;
  /** Average colour of each slot as worn (linear), and what one share of dye must be divided by. */ mean: [number, number, number][]; lum: number[]; gain: number[];
  /** The middle of the right hand, hanging down (the left mirrors it): women's arms hang closer. */ palm: [number, number, number];
  /** How far the mouth is in front of the neck: men's heads were scanned further forward. */ mouth: number;
  art: THREE.Texture; mask: THREE.Texture;
};

const CODE = new Uint8Array(128); [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].forEach((c, i) => { CODE[c.charCodeAt(0)] = i; });
/** Base64 to bytes, without `atob` (not every host has it). Pure. */
export function bytes(s: string): Uint8Array {
  const n = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0, out = new Uint8Array((s.length / 4) * 3 - n), at = (i: number) => CODE[s.charCodeAt(i)];
  for (let i = 0, o = 0; i < s.length; i += 4, o += 3) { const v = (at(i) << 18) | (at(i + 1) << 12) | (at(i + 2) << 6) | at(i + 3); out[o] = v >> 16; out[o + 1] = v >> 8; out[o + 2] = v; } // past the end nothing is written
  return out;
}
/** Turns a WebP picture (base64) into a texture, top row first. Browsers do it themselves; the phone build brings its own (gl3d.ts). */
type Decode = (webp: string, w: number, h: number) => Promise<THREE.Texture>;
const inBrowser: Decode = async (webp) => {
  const t = new THREE.Texture(await createImageBitmap(new Blob([bytes(webp) as Uint8Array<ArrayBuffer>], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }));
  t.flipY = false; return t;
};
let decode: Decode = inBrowser;
export const setDecoder = (d: Decode | null) => { decode = d ?? inBrowser; };
const flat = () => { const t = new THREE.DataTexture(new Uint8Array([160, 160, 160, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; };

/** The mesh of a baked person. Pure. */
export function unpack(b: Baked, d = unzlibSync(bytes(b.mesh))): Scan {
  const n = b.v, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 3), bone = new Uint8Array(n), also = new Float32Array(n * 2), slot = new Uint8Array(n), idx = new Uint32Array(b.t * 3);
  let o = 0;
  /** One run of differences (bake.py `planes`): low bytes, then high ones if there are any. */
  const run = (wide: boolean, put: (i: number, v: number) => void) => { for (let i = 0, v = 0; i < n; i++) { const u = d[o + i] | (wide ? d[o + n + i] << 8 : 0); v += u & 1 ? -((u + 1) >> 1) : u >> 1; put(i, v); } o += wide ? n * 2 : n; };
  for (let c = 0; c < 3; c++) run(true, (i, v) => { pos[i * 3 + c] = v / 64 - 32; });
  for (let c = 0; c < 2; c++) run(false, (i, v) => { nor[i * 3 + c] = (v - 64) / 63; });
  for (let i = 0; i < n * 3; i += 3) {
    let x = nor[i], y = nor[i + 1]; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (t >= 0 ? 1 : -1); y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1); }
    const l = Math.hypot(x, y, z) || 1; nor[i] = x / l; nor[i + 1] = y / l; nor[i + 2] = z / l;
  }
  for (let c = 0; c < 2; c++) run(true, (i, v) => { uv[i * 3 + c] = v / 4095; });
  for (let i = 0; i < n; i++) { bone[i] = d[o + i] & 15; also[i * 2] = d[o + i] >> 4; also[i * 2 + 1] = d[o + n + i] / 31; const t = d[o + 2 * n + i]; slot[i] = t & 8 ? SLOT.skin : t & 7; uv[i * 3 + 2] = t & 16 ? 2 : 1; }
  o += n * 3;
  for (let i = 0, top = 0, m = idx.length; i < m; i++) { const v = top - (d[o + i] | (d[o + m + i] << 8)); idx[i] = v; if (v === top) top++; }
  const mean = Array.from({ length: SLOTS }, () => [0.2, 0.2, 0.2] as [number, number, number]), gain = Array.from({ length: SLOTS }, () => 1);
  for (const [k, v] of Object.entries(b.mean)) { const s = k === 'skin' ? SLOT.skin : k === 'hair' ? SLOT.hair : Number(k); mean[s] = [v[0], v[1], v[2]]; gain[s] = v[3] ?? 1; }
  const hand: number[] = []; for (let i = 0; i < n; i++) if (bone[i] === B.foreR && pos[i * 3 + 1] < JOINT.handY) hand.push(i);
  const palm = [0, 1, 2].map((c) => hand.reduce((a, i) => a + pos[i * 3 + c], 0) / (hand.length || 1)) as [number, number, number];
  let mouth = 0; for (let i = 0; i < n; i++) if (bone[i] === B.head && Math.abs(pos[i * 3 + 1] - 23.3) < 0.3 && Math.abs(pos[i * 3 + 2]) < 0.6) mouth = Math.max(mouth, pos[i * 3]);
  return { n, pos, nor, uv, bone, also, slot, idx, palm, mouth, mean, gain, lum: mean.map(([r, g, l], i) => (0.21 * r + 0.72 * g + 0.07 * l) * gain[i]), art: flat(), mask: flat() };
}
const here = new Map<FolkKey, Scan>(), coming = new Map<FolkKey, Promise<Scan>>();
/** The person if they have arrived; asking sends for them. */
export function scan(k: FolkKey): Scan | null { const s = here.get(k); if (!s) { wanted.add(k); void load(k).catch(() => {}); } return s ?? null; }
const wanted = new Set<FolkKey>();
/** How many people that were asked for by name are still on their way. */
export const late = () => { for (const k of wanted) if (here.has(k)) wanted.delete(k); return wanted.size; };
/** Has this person arrived? Asking sends for nobody. */
export const arrived = (k: FolkKey) => here.has(k);
const breath = () => new Promise<void>((f) => setTimeout(f, 0));
export function load(k: FolkKey): Promise<Scan> {
  let p = coming.get(k); if (p) return p;
  p = FOLK[k]().then(async ({ default: b }) => {
    // Unpacked in three goes with a frame between them: a phone takes a frame for each.
    const packed = bytes(b.mesh); await breath(); const d = unzlibSync(packed); await breath(); const s = unpack(b, d); await breath();
    // Without its picture a person still shows, in plain dyed cloth.
    try { const [art, mask] = await Promise.all([decode(b.art, b.w, b.h), decode(b.mask, b.w >> 1, b.h >> 1)]); for (const t of [art, mask]) { t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; } s.art = art; s.mask = mask; } catch { /* plain */ }
    here.set(k, s); return s;
  });
  // Offline, or a chunk that a new release took away: try again, but not every frame.
  coming.set(k, p); p.catch(() => setTimeout(() => coming.delete(k), 4000)); return p;
}
/** Everyone, a few at a time: called while the menus are up, so nobody is missing when a run starts. `rest`: ms to leave between two of them, for
 *  phones, where unpacking one takes a frame or three (then they come one by one). */
export async function gather(rest = 0) { const q = Object.keys(FOLK) as FolkKey[]; await Promise.all(Array.from({ length: rest ? 1 : 4 }, async () => { for (let k = q.shift(); k; k = q.shift()) { if (here.has(k)) continue; await load(k).catch(() => {}); if (rest) await new Promise((r) => setTimeout(r, rest)); } })); }

/** A person and the gear drawn on them as one set of vertices. */
export function dressed(s: Scan | null, gear: Clay) {
  const n = s?.n ?? 0, m = gear.pos.length / 3, all = n + m, f = (w: number) => new Float32Array(all * w), a = { position: f(3), normal: f(3), color: f(3), aGlow: f(3), aMat: f(2), aBone: f(1), aSlot: f(1), aAlso: f(2), aUv: f(3) }, index = new Uint32Array((s?.idx.length ?? 0) + gear.idx.length);
  if (s) { a.position.set(s.pos); a.normal.set(s.nor); a.color.fill(1, 0, n * 3); a.aBone.set(s.bone); a.aSlot.set(s.slot); a.aAlso.set(s.also); a.aUv.set(s.uv); index.set(s.idx); }
  a.position.set(gear.pos, n * 3); a.normal.set(gear.nor, n * 3); a.color.set(gear.col, n * 3); a.aGlow.set(gear.glow, n * 3); a.aMat.set(gear.mat, n * 2); a.aBone.set(gear.bone, n); a.aSlot.set(gear.slot, n);
  // Things that lie on cloth bend with it.
  if (gear instanceof Sculpt) for (const [v, [b, q]] of gear.also) { a.aAlso[(n + v) * 2] = b; a.aAlso[(n + v) * 2 + 1] = q; }
  for (let i = 0; i < gear.idx.length; i++) index[(s?.idx.length ?? 0) + i] = gear.idx[i] + n;
  return { a, index, n: all };
}
const none = flat();
/** What the shaders need to know about the person they draw. */
export const dyeUniforms = (s: Scan | null): Record<string, THREE.IUniform> => ({ uArt: { value: s?.art ?? none }, uPart: { value: s?.mask ?? none }, uLum: { value: s?.lum ?? new Array(SLOTS).fill(1) }, uGain: { value: s?.gain ?? new Array(SLOTS).fill(1) }, uFlesh: { value: new THREE.Vector3(...(s?.mean[SLOT.skin] ?? [1, 1, 1])) } });

/** Vertex side: hands on the colours of skin, hair and this piece of cloth. `row(i)`: the wearer's colour for slot i; its alpha says how much of it to use. */
export const DYE_VERT = `
  attribute vec3 aUv; uniform float uLum[${SLOTS}]; uniform float uGain[${SLOTS}];
  varying vec3 vUv; varying vec4 vSkin; varying vec4 vHair; varying vec4 vCloth; varying vec4 vLums;
  void dyes(vec4 skin, vec4 hair, vec4 cloth, float slot) { int s = int(slot + 0.5); vUv = aUv; vSkin = skin; vHair = hair; vCloth = cloth; vLums = vec4(uLum[${SLOT.hair}], uGain[${SLOT.hair}], uLum[s], uGain[s]); }`;
/** Fragment side: the painted cloth, hair or skin at this spot in the wearer's colours; gear keeps its own. Loose strands are cut out. */
export const DYE_FRAG = `
  uniform sampler2D uArt; uniform sampler2D uPart; uniform vec3 uFlesh; varying vec3 vUv; varying vec4 vSkin; varying vec4 vHair; varying vec4 vCloth; varying vec4 vLums;
  vec3 worn(vec3 plain, inout float mark) {
    if (vUv.z < 0.5) return plain;
    vec3 c = texture2D(uArt, vUv.xy).rgb, m = texture2D(uPart, vUv.xy).rgb; c = c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878);
    if (vUv.z > 1.5) { if (m.g < 0.42) discard; m = vec3(0.0, m.r, 0.0); }
    float l = dot(c, vec3(0.21, 0.72, 0.07)); vec3 o = c;
    o = mix(o, mix(c / vLums.w, vCloth.rgb * min(l / vLums.z, 2.6), vCloth.a), m.b);
    o = mix(o, mix(c / vLums.y, vHair.rgb * min(l / vLums.x, 2.6), vHair.a), m.g);
    // Another tone on the same face: a little less contrast, or a dark one turned light would glare.
    o = mix(o, mix(c, vSkin.rgb * pow(c / uFlesh, vec3(0.8)), vSkin.a), m.r);
    if (m.r > 0.5) mark = 0.5;
    return o;
  }`;
