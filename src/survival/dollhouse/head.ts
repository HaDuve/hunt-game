// Heads: real anatomy under comic ink. `heads.ts` holds eight baked heads; this file unpacks one and draws it: skin, eyes, lids, brows,
// the steel plate with its lines, stubble and cropped hair. Skin is a share of the wearer's own tone, so one head serves anyone.
import * as THREE from 'three';
import { finest, type Paint, type V3 } from './clay';
import { HEADS, type HeadData } from './heads';
import { CHROME, SKINNY, curve, type Sculpt } from './sculpt';

export type HeadKey = keyof typeof HEADS;
type Part = { p: THREE.Vector3[]; n: THREE.Vector3[]; c: V3[]; t: number[] };
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', CODE = Object.fromEntries([...ABC].map((c, i) => [c, i]));
/** Base64 to bytes, without `atob` (not every host has it). Pure. */
export function bytes(s: string): Uint8Array {
  const n = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0, out = new Uint8Array((s.length / 4) * 3 - n);
  for (let i = 0, o = 0; i < s.length; i += 4) { const v = (CODE[s[i]] << 18) | (CODE[s[i + 1]] << 12) | ((CODE[s[i + 2]] ?? 0) << 6) | (CODE[s[i + 3]] ?? 0); out[o++] = v >> 16; if (o < out.length) out[o++] = (v >> 8) & 255; if (o < out.length) out[o++] = v & 255; }
  return out;
}
/** Game axes (forward, up, their right) back to a sculptor's (their left, back, up). */
const turn = (x: number, y: number, z: number) => new THREE.Vector3(-z, -x, y);
const open = new Map<string, Part>();
function part(key: HeadKey, name: string): Part | null {
  const id = `${key} ${name}`, have = open.get(id); if (have) return have;
  const src = (HEADS[key] as HeadData).parts[name]; if (!src) return null;
  const b = bytes(src), n = b[0] | (b[1] << 8), m = b[2] | (b[3] << 8), out: Part = { p: [], n: [], c: [], t: [] }; let o = 4;
  const q = () => { const v = b[o] | (b[o + 1] << 8); o += 2; return (v / 65535) * 0.52 - 0.26; };
  for (let i = 0; i < n; i++) { const x = q(), y = q(), z = q(); out.p.push(turn(x, y, z)); }
  for (let i = 0; i < n; i++) { let x = (b[o++] - 128) / 127, y = (b[o++] - 128) / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (t >= 0 ? 1 : -1); y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1); } out.n.push(turn(x, y, z).normalize()); }
  for (let i = 0; i < n; i++) out.c.push([b[o++] / 100, b[o++] / 100, b[o++] / 100]);
  for (let i = 0, last = 0; i < m * 3; i++) { let u = 0, s = 0, v: number; do { v = b[o++]; u |= (v & 127) << s; s += 7; } while (v & 128); last += (u >>> 1) ^ -(u & 1); out.t.push(last); }
  open.set(id, out); return out;
}

export type HeadOpt = { skin: Paint; hair: Paint; /** Iris colour, and the lit one of a cyborg eye (their left). */ iris?: string; eye?: string; plate?: boolean; glow?: Paint; /** Cropped hair or a beard, where the head has one. */ crop?: Paint | null; beard?: Paint | null; brow?: Paint; lash?: number };
/** Draw a head in the current frame: metres, the eye line at the origin. */
export function head(k: Sculpt, key: HeadKey, o: HeadOpt) {
  const H = HEADS[key] as HeadData, fine = finest() >= 1, put = (name: string, paint: Paint, lift = 0) => { const q = part(key, name); if (!q) return; k.skin(lift ? q.p.map((p, i) => p.clone().addScaledVector(q.n[i], lift)) : q.p, q.t, paint, undefined, undefined, q.n, (i) => q.c[i]); };
  put(fine ? 'hi' : 'lo', { ...o.skin, sway: SKINNY });
  const plate = o.plate !== false; if (plate) put('plate', { c: '#a3abc2', gloss: 0.8, sway: CHROME }, fine ? 0 : 0.002);
  if (o.crop) put('crop', o.crop); if (o.beard) put('beard', o.beard);
  H.eyes.forEach(([x, y, z, rf, ru, rs], i) => {
    const c = turn(x / 1e4, y / 1e4, z / 1e4), R = [rs / 1e4, rf / 1e4, ru / 1e4], lit = i === 0 && o.eye;
    // A cap of the eyeball: `a0` to `a1` radians from the front. The upper white sits in the lid's shade.
    const bowl = (a0: number, a1: number, g: number, paint: Paint, dx = 0, dz = 0, n = fine ? 12 : 6) => {
      const P: THREE.Vector3[] = [], F: number[] = [], rows = a1 > 1 ? 4 : 2;
      for (let r = 0; r <= rows; r++) for (let s = 0; s < n; s++) { const a = a0 + ((a1 - a0) * r) / rows, t = (s / n) * Math.PI * 2, w = Math.sin(a), px = Math.cos(t) * w + dx, pz = Math.sin(t) * w + dz, py = -Math.sqrt(Math.max(0, 1 - px * px - pz * pz)); P.push(new THREE.Vector3(c.x + px * R[0] * g, c.y + py * R[1] * g, c.z + pz * R[2] * g)); }
      for (let r = 0; r < rows; r++) for (let s = 0; s < n; s++) { const a = r * n + s, b = r * n + ((s + 1) % n); F.push(a, b + n, b, a, a + n, b + n); }
      k.skin(P, F, paint, (j) => 1 - 0.5 * Math.max(0, Math.min(1, ((P[j].z - c.z) / R[2] - 0.05) * 2.4)), undefined, undefined, undefined, (j) => new THREE.Vector3().subVectors(P[j], c));
    };
    bowl(0.02, 1.35, 1, { c: '#ece4e2', sway: SKINNY }); if (!fine && !lit) { bowl(0.02, 0.55, 1.03, { c: '#1c1420' }); return; }
    const iris = lit ? { c: '#0c2430', glow: o.eye, power: 0.5 } : { c: o.iris ?? '#5a3a22' };
    bowl(0.02, 0.56, 1.02, { c: '#120c14' }); bowl(0.02, 0.49, 1.035, iris, 0, -0.015); if (lit) bowl(0.33, 0.45, 1.045, { c: o.eye!, glow: o.eye, power: 1.1 }, 0, -0.015); bowl(0.02, 0.23, 1.05, { c: '#0a070c' }); if (fine) bowl(0.01, 0.11, 1.07, { c: '#ffffff', glow: '#ffffff', power: 0.8 }, -0.17, 0.2, 7);
  });
  for (const [kind, w, flat] of H.lines) {
    if (!fine && kind !== 'brow' && kind !== 'mouth' && kind !== 'lash') continue;
    const onPlate = kind === 'ink' && flat.length > 9, pts: V3[] = []; for (let i = 0; i < flat.length; i += 3) pts.push(arr(turn(flat[i] / 1e4, flat[i + 1] / 1e4, flat[i + 2] / 1e4)));
    if ((onPlate || kind === 'glow' || kind === 'rivet') && !plate) continue;
    const r = w / 1e4; if (onPlate || kind === 'glow') for (const p of pts) { const l = Math.hypot(p[0], p[1] - 0.02) || 1, up = kind === 'glow' ? 0.0022 : 0.0012; p[0] += (p[0] / l) * up; p[1] += ((p[1] - 0.02) / l) * up; }
    if (kind === 'rivet') { const [x, y, z] = pts[0]; k.ball(x, y, z, r, r, r, { c: '#c9cede', gloss: 0.8, sway: CHROME }, 6, 4); continue; }
    // Lines swell and taper like a brush: brows thick by the nose, lids thick at the outer corner, the mouth thin at its ends.
    const paint: Paint = kind === 'brow' ? o.brow ?? { ...o.hair, foot: 1 } : kind === 'glow' ? o.glow ?? { c: '#35e6ff', glow: '#35e6ff' } : kind === 'lid' ? { c: '#5a2c2a' } : kind === 'mouth' ? { c: '#4a1a1e' } : { c: '#1c1018' };
    const at = kind === 'brow' ? (t: number) => (0.5 + 0.7 * Math.min(1, t * 4)) * (1 - 0.82 * t ** 1.6) : kind === 'lash' ? (t: number) => (0.45 + 0.85 * t) * (t > 0.9 ? 0.45 : 1) * (o.lash ?? 1) : kind === 'mouth' ? (t: number) => 0.35 + Math.sin(t * Math.PI) * 0.9 : (t: number) => 0.6 + 0.4 * Math.sin(t * Math.PI);
    brush(k, curve(pts, fine ? Math.max(4, Math.min(14, pts.length + 2)) : 4) as V3[], r, at, paint, kind === 'brow' ? 0.45 : 0.7);
  }
}
/** Short hair that fits the skull: the head's own surface, lifted a few millimetres above the hairline and sunk below it, so the line where
 *  hair meets skin is as smooth as the skin. Round the head (`a`: 0 front, pi back) the line runs over the brow, down the sideburn, over the ear. */
export function cap(k: Sculpt, key: HeadKey, o: Paint) {
  const q = part(key, finest() >= 1 ? 'hi' : 'lo'); if (!q) return;
  const LINE: [number, number][] = [[0, 0.07], [0.45, 0.074], [0.8, 0.066], [1.12, 0.05], [1.3, 0.004], [1.48, 0.006], [1.62, 0.052], [2.05, 0.05], [2.3, -0.03], [2.7, -0.075], [3.2, -0.08]];
  const up = q.p.map((p) => { const a = Math.atan2(Math.abs(p.x), 0.02 - p.y); let i = 0; while (i < LINE.length - 2 && LINE[i + 1][0] < a) i++; const [a0, z0] = LINE[i], [a1, z1] = LINE[i + 1], t = Math.min(1, (a - a0) / (a1 - a0)); return Math.max(-0.004, Math.min(0.0065, (p.z - z0 - (z1 - z0) * t) * 0.45)); });
  const t: number[] = []; for (let i = 0; i < q.t.length; i += 3) if (Math.max(up[q.t[i]], up[q.t[i + 1]], up[q.t[i + 2]]) > 0) t.push(q.t[i], q.t[i + 1], q.t[i + 2]);
  const used = [...new Set(t)], at = new Map(used.map((v, i) => [v, i]));
  k.skin(used.map((v) => q.p[v].clone().addScaledVector(q.n[v], up[v])), t.map((v) => at.get(v)!), o, (i) => 0.86 + 0.14 * Math.sin(q.p[used[i]].x * 260 + q.p[used[i]].y * 90), undefined, used.map((v) => q.n[v]));
}
const arr = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];
/** A brush stroke: a flattened tube whose width follows `at`. It stands `flat` as high as it is wide. */
export function brush(k: Sculpt, pts: V3[], r: number, at: (t: number) => number, o: Paint, flat = 0.6, sides = 4) {
  const n = pts.length, P: THREE.Vector3[] = [], F: number[] = [], V = pts.map((p) => new THREE.Vector3(...p));
  V.forEach((p, i) => { const t = new THREE.Vector3().subVectors(V[Math.min(n - 1, i + 1)], V[Math.max(0, i - 1)]).normalize(), out = new THREE.Vector3(p.x, p.y - 0.02, p.z * 0.4), up = out.addScaledVector(t, -out.dot(t)).normalize(), s = new THREE.Vector3().crossVectors(t, up), w = r * at(i / (n - 1)); for (let j = 0; j < sides; j++) { const a = (j / sides) * Math.PI * 2; P.push(p.clone().addScaledVector(s, Math.cos(a) * w).addScaledVector(up, Math.sin(a) * w * flat)); } });
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + ((j + 1) % sides); F.push(a, b, b + sides, a, b + sides, a + sides); }
  k.skin(P, F, o, undefined, undefined, undefined, undefined, (i) => new THREE.Vector3().subVectors(P[i], V[Math.floor(i / sides)]));
}
