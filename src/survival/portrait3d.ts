// Portraits from the real 3D figure (#57). Every portrait use (threat lineup, nemesis card, contacts, beat card hunter, save slots,
// finale, debrief art, loadout figure) is an off-screen snapshot of a small three.js scene: the body plus the detailed head parts
// (figure.ts headParts, #53). This file is the pure part: which source to use, the per-look cache key, the model the scene is built from,
// the cache, and the neon rim. The three.js scene itself lives in portraitGL.ts; the hosts (web, native gl3d) supply the GL.
import type { Appearance } from './meta';
import { HeadPart, Look, headParts } from './figure';
import { HAIR, ROLE_COLOR, shade } from './paint';
import { Citizen, citizenOf, hunterKitOf, ownHead } from './cast';
import { NEON } from './neon';
import { PAL, dollhouse } from './dollhouse/look';

export type PortraitOpts = {
  /** A named officer without the helmet and the mask: their own face over their kit (the hunters screen). */ unmasked?: boolean;
  nemesis?: boolean; tint?: string; bare?: boolean; full?: boolean; hood?: string;
  /** The rim light's colour, overriding the look's own (the debrief sets it from its tone: danger, mint or muted). */
  rim?: string;
  /** A security-camera view: from above and the side, looking down at the figure (the debrief's freeze frame). */
  cctv?: boolean;
};
export type PortraitSource = '3d' | 'none';

/** Most distinct looks kept as snapshots at once (a lineup is 4, a debrief 1, contacts and save slots a handful). */
export const PORTRAIT_CACHE_MAX = 48;
/** Snapshots are rendered at this size (css-like px, doubled for sharpness by the host) whatever size they are shown at; `full` is the tall one. */
export const PORTRAIT_PX = { head: { w: 192, h: 232 }, full: { w: 192, h: 400 } } as const;

/**
 * Whether a portrait gets its 3D snapshot: when the host can render one and hasn't failed; else just the backdrop and frame.
 * `failed`: a 3D attempt for this look threw or returned nothing. Pure.
 */
export function portraitSource(available3D: boolean, failed = false): PortraitSource {
  return available3D && !failed ? '3d' : 'none';
}

/**
 * The cache key of a snapshot: everything that changes how the figure looks, nothing about where it is shown (size, ring, fade),
 * so the same look is rendered once however many screens and sizes use it. Pure.
 */
export function portraitKey(look: Look, app: Appearance | undefined, o: PortraitOpts = {}): string {
  const a = app ? `${app.skin}.${app.hair}.${app.len}.${app.beard ? 1 : 0}${app.fem === undefined ? '' : app.fem ? 'w' : 'm'}${app.work ?? ''}${look === 'hunter' ? `.k${hunterKitOf(app)}` : ''}` : '-';
  return [look, a, o.nemesis ? 'n' : '', o.full ? 'f' : '', o.bare ? 'b' : '', look === 'hacker' || ownHead(look, { app, hood: o.hood }) ? (o.hood ?? '') : '', o.rim ?? '', o.cctv ? 'c' : '', o.unmasked && !o.nemesis ? 'u' : '', ...(dollhouse() ? ['doll'] : [])].join('|');
}

/** The colour of the body (hoodie, jacket) as the 2D figure paints it. */
export function bodyColor(look: Look, hood?: string): string {
  return look === 'hunter' ? '#23262d' : look === 'hacker' && hood ? hood : ROLE_COLOR[look];
}

/** How strong the rim light is: hunters glow in the same red as the nemesis, but dimmer. */
export const portraitRimGain = (look: Look, nemesis?: boolean): number => (look === 'hunter' && !nemesis ? 0.6 : 1);

/** What the neon rim is: the nemesis and hunters glow in the one danger red, your own crew in cyan, everyone else magenta. In the dollhouse look only
 *  hunters are neon: friendly faces have a cream trim, for warm means people live here (STYLE.md §1). */
export function portraitRim(look: Look, nemesis?: boolean): string {
  return nemesis || look === 'hunter' ? NEON.danger : dollhouse() ? PAL.cream : look === 'hacker' ? NEON.cyan : NEON.magenta;
}

/** The scene's data, in head units (skull radius 1, +x forward, +y up): the head parts and a plain body. Pure. */
export type PortraitModel = {
  cctv: boolean;
  parts: HeadPart[]; body: string; skin: string; full: boolean; rim: string; rimGain: number; look: Look;
  /** The cast model to build (castGL.ts): a hacker by colour (in an outfit: whose head goes on it), a hunter by kit. Bystanders have none and keep the plain body. */
  hood?: string; kit?: number; hair?: string; nemesis?: boolean; citizen?: Citizen; len?: number;
  /** The dollhouse look: the street model instead (dollhouse/bust.ts), which needs the whole appearance. */
  doll?: boolean; app?: Appearance; unmasked?: boolean;
  /** World-space frame the camera looks at: the top and bottom of the picture on the y axis, in head units. */
  top: number; bottom: number;
};
/** The full-length body, in head units (skull radius 1; feet at y = 0): long legs, a slim torso, arms hanging a little away
 *  from it. portraitGL.ts builds the body from these numbers; `frameTop`/`frameBottom` frame the picture around it. */
export const BODY = {
  legs: { size: [0.8, 3.2, 0.85], z: 0.5 }, torso: { size: [1.2, 2.8, 2.2] }, arm: { size: [0.5, 2.6, 0.5], z: 1.35, splay: (8 * Math.PI) / 180 },
  neck: 0.4, headY: 7.3, frameTop: 8.7, frameBottom: -0.3,
} as const;
export function portraitModel(look: Look, app: Appearance | undefined, o: PortraitOpts = {}): PortraitModel {
  const parts = headParts(app, !!o.nemesis, look, o.hood);
  // Head and shoulders: 17 model units (a head is 3.3 of them) with the head a third down. Full length: the whole BODY, feet at the bottom edge.
  const top = o.full ? BODY.frameTop : 1.7, bottom = o.full ? BODY.frameBottom : top - 17 / 3.3;
  return {
    parts, body: bodyColor(look, o.hood), skin: parts[0].color, full: !!o.full, cctv: !!o.cctv, rim: o.rim ?? portraitRim(look, o.nemesis), rimGain: portraitRimGain(look, o.nemesis), look, top, bottom, ...(dollhouse() ? { doll: true, app, unmasked: look === 'hunter' && !!o.unmasked && !o.nemesis } : {}),
    ...(look === 'hacker' ? { hood: o.hood } : look === 'hunter' ? { kit: hunterKitOf(app), hair: HAIR[(app?.hair ?? 0) % HAIR.length], nemesis: !!o.nemesis }
      : { hood: ownHead(look, { app, hood: o.hood })?.c, citizen: citizenOf(look, app) ?? undefined, hair: HAIR[(app?.hair ?? 0) % HAIR.length], len: app?.len ?? 1 }),
  };
}

/** One request for a portrait: the source it will come from, its cache key and (for 3D) the model. */
export type PortraitRequest = { source: PortraitSource; key: string; model: PortraitModel };
export function portraitRequest(look: Look, app: Appearance | undefined, o: PortraitOpts, available3D: boolean, failedKeys?: ReadonlySet<string>): PortraitRequest {
  const key = portraitKey(look, app, o);
  return { source: portraitSource(available3D, failedKeys?.has(key)), key, model: portraitModel(look, app, o) };
}

/**
 * A bounded cache of snapshots by look key. `make` runs once per key; if it throws or returns null the look is remembered as failed
 * (so it's not retried every render) and `get` returns null, which means "draw the 2D fallback". A 3D failure never reaches the caller.
 */
export class PortraitCache<T> {
  private m = new Map<string, T>();
  readonly failed = new Set<string>();
  /** How many snapshots were actually rendered (for tests and the frame-cost note). */
  renders = 0;
  constructor(private max = PORTRAIT_CACHE_MAX) {}
  has(key: string) { return this.m.has(key); }
  peek(key: string): T | undefined { return this.m.get(key); }
  get(key: string, make: () => T | null): T | null {
    const hit = this.m.get(key);
    if (hit !== undefined) { this.m.delete(key); this.m.set(key, hit); return hit; }
    if (this.failed.has(key)) return null;
    let v: T | null = null;
    try { v = make(); this.renders++; } catch { v = null; }
    if (v == null) { this.failed.add(key); return null; }
    this.put(key, v);
    return v;
  }
  put(key: string, v: T) {
    this.m.set(key, v);
    if (this.m.size > this.max) this.m.delete(this.m.keys().next().value as string);
  }
  fail(key: string) { this.failed.add(key); }
  clear() { this.m.clear(); this.failed.clear(); this.renders = 0; }
  get size() { return this.m.size; }
}

/** A colour for the 2D fallback's rim as a darker edge of the same hue (the inner line of the double rim). */
export const rimInner = (rim: string) => shade(rim, 0.55);

/** True when any pixel of an RGBA buffer has alpha > 0. A snapshot with none is blank (a failed read-back), not a portrait. Pure. */
export function hasVisiblePixels(px: ArrayLike<number>): boolean {
  for (let i = 3; i < px.length; i += 4) if (px[i] > 0) return true;
  return false;
}

/** Flip an RGBA buffer's rows (GL reads bottom row first, Skia wants top row first). Pure. */
export function flipRows(px: Uint8Array, w: number, h: number): Uint8Array {
  const row = w * 4, out = new Uint8Array(px.length);
  for (let y = 0; y < h; y++) out.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row);
  return out;
}

