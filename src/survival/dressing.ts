// Dressing the world (decision 157, neon noir): neon blade signs, lit shop fronts, rooftop billboards and cables slung
// between buildings, laid over the districts WITHOUT touching a block's shape or material. Purely decorative: the renderer
// reads this and nothing else does. The sim, the walkable grid (world.ts, props.ts footprints), sight, pathing and the bot
// never import this file (asserted in dressing.test.ts), so a prop has no collision and blocks no line of sight.
//
// Cost: every piece is a box merged into the district's one static mesh, so dressing adds NO draw calls and no
// instances, only vertices, and each block (4x4 cells) is capped at `DRESS_CAPS.maxPiecesPerBlock` boxes.
import { NOIR, SIGN_NEONS } from './neon';
import { hash } from './props';

/** World height of one building story (render3d.ts SH = 0.2 / 0.61237). */
export const STORY = 0.2 / 0.61237;
/** A block is 4x4 cells (city.ts). */
export const BLOCK = 4;

/** Documented caps, asserted in dressing.test.ts. */
export const DRESS_CAPS = {
  /** Every district layout gets at least this many neon signs (blade signs; billboards and shop fronts come on top). */
  minNeonSigns: 60,
  /** Box pieces a single block may carry (each piece is 5 quads in the merged mesh). */
  maxPiecesPerBlock: 24,
  /** Extra draw calls dressing adds to a district: none, it is merged into the static mesh. */
  drawCalls: 0,
  /** Extra instances dressing adds: none (merged geometry, not instanced). */
  instances: 0,
  /** Per block: at most this many blade signs, billboards and cables (shop fronts: one per shop door). */
  perBlock: { signs: 3, billboards: 1, cables: 2 },
} as const;

export type DressKind = 'sign' | 'shopfront' | 'billboard' | 'cable';
/** One box in world units (x east, y up, z south, as the renderer's Geo.box). `glow`: emissive neon colour. `roof`: sits above
 *  a building's roof (hidden with the roof lift); otherwise it hangs on a wall or between walls. */
export type Piece = {
  /** `on`: game hour the sign switches on (SIGN_WINDOW), set on every glowing piece. */
  kind: DressKind; block: number; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number;
  color: string; glow?: string; cell: [number, number]; roof: boolean; on?: number;
};
/** What dressing reads of a district: its size and its buildings (render.ts Bld, trimmed). */
export type DressBld = { x: number; y: number; st: number; shop: boolean; doorL: boolean; doorR: boolean };
export type DressInput = { CW: number; CH: number; blds: readonly DressBld[] };

const blockOf = (x: number, y: number, CW: number) => Math.floor(y / BLOCK) * Math.ceil(CW / BLOCK) + Math.floor(x / BLOCK);
const pick = (a: readonly string[], h: number) => a[Math.floor(h * a.length) % a.length];

/** All dressing of one district, deterministic from its layout. */
export function dressDistrict(sc: DressInput, salt = 0): Piece[] {
  const at = new Map<number, DressBld>();
  for (const b of sc.blds) at.set(b.y * sc.CW + b.x, b);
  const get = (x: number, y: number) => at.get(y * sc.CW + x);
  const out: Piece[] = [];
  const cands = new Map<number, { signs: DressBld[]; boards: DressBld[]; cables: { b: DressBld; ew: boolean; gap: number }[] }>();
  const slot = (k: number) => cands.get(k) ?? (cands.set(k, { signs: [], boards: [], cables: [] }), cands.get(k)!);
  for (const b of sc.blds) {
    const k = blockOf(b.x, b.y, sc.CW), c = slot(k);
    if (b.shop) { shopfront(out, b, k); continue; }
    if (!get(b.x, b.y + 1) || !get(b.x + 1, b.y)) c.signs.push(b);
    if (b.st >= 3) c.boards.push(b);
    for (const ew of [true, false]) {
      let gap = 0;
      for (let d = 1; d <= 3; d++) {
        const o = ew ? get(b.x + d, b.y) : get(b.x, b.y + d);
        if (o) { if (gap > 0 && !o.shop) c.cables.push({ b, ew, gap }); break; }
        gap++;
      }
    }
  }
  for (const [k, c] of [...cands].sort((a, b) => a[0] - b[0])) {
    const h = (b: DressBld, n: number) => hash(b.x + salt, b.y, 700 + n);
    // Signs: the best-hashed candidates, never two on the same cell, at most `perBlock.signs`.
    const used = new Set<number>();
    for (const b of [...c.signs].sort((a, b) => h(a, 0) - h(b, 0) || a.x - b.x || a.y - b.y)) {
      if (used.size >= DRESS_CAPS.perBlock.signs) break;
      const south = !get(b.x, b.y + 1), east = !get(b.x + 1, b.y);
      if (used.has(b.y * sc.CW + b.x)) continue;
      used.add(b.y * sc.CW + b.x);
      sign(out, b, k, south && (!east || h(b, 1) < 0.5) ? 0 : 1, pick(SIGN_NEONS, h(b, 2)), h(b, 3));
    }
    for (const b of [...c.boards].sort((a, b) => h(b, 4) - h(a, 4) || a.x - b.x || a.y - b.y).slice(0, DRESS_CAPS.perBlock.billboards))
      if (h(b, 5) < 0.7) billboard(out, b, k, pick(SIGN_NEONS, h(b, 6)));
    for (const cb of [...c.cables].sort((a, b) => h(a.b, 7) - h(b.b, 7) || a.b.x - b.b.x || a.b.y - b.b.y).slice(0, DRESS_CAPS.perBlock.cables))
      if (h(cb.b, 8) < 0.8) cable(out, cb.b, k, cb.ew, cb.gap);
  }
  // Every glowing piece switches on at its cell's own time inside the 19:00-21:00 window (render-only, decision 161).
  for (const p of out) if (p.glow) p.on = signOnHour(p.cell[0], p.cell[1], salt);
  return out;
}

const piece = (kind: DressKind, block: number, b: DressBld, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string, roof: boolean, glow?: string): Piece =>
  ({ kind, block, x0, y0, z0, x1, y1, z1, color, glow, cell: [b.x, b.y], roof });

/** A flat neon panel on a wall, with a dark housing behind it. `face` 0 faces south, 1 faces east. */
function wallPanel(out: Piece[], kind: DressKind, k: number, b: DressBld, face: 0 | 1, u0: number, u1: number, y0: number, y1: number, neon: string) {
  const { x, y } = b;
  if (face === 0) {
    out.push(piece(kind, k, b, x + u0 - 0.012, y0 - 0.012, y + 1.002, x + u1 + 0.012, y1 + 0.012, y + 1.03, NOIR.housing, false));
    out.push(piece(kind, k, b, x + u0, y0, y + 1.03, x + u1, y1, y + 1.05, neon, false, neon));
  } else {
    out.push(piece(kind, k, b, x + 1.002, y0 - 0.012, y + u0 - 0.012, x + 1.03, y1 + 0.012, y + u1 + 0.012, NOIR.housing, false));
    out.push(piece(kind, k, b, x + 1.03, y0, y + u0, x + 1.05, y1, y + u1, neon, false, neon));
  }
}
function sign(out: Piece[], b: DressBld, k: number, face: 0 | 1, neon: string, r: number) {
  const u = 0.2 + 0.4 * r, top = Math.min(b.st - 0.3, 2.4) * STORY;
  wallPanel(out, 'sign', k, b, face, u, u + 0.3, top - 0.55 * STORY, top, neon);
}
function shopfront(out: Piece[], b: DressBld, k: number) {
  if (!b.doorL && !b.doorR) return;
  const neon = pick(SIGN_NEONS, hash(b.x, b.y, 710));
  // A lit fascia above the awning (the door's own sign sprite sits above it).
  wallPanel(out, 'shopfront', k, b, b.doorL ? 0 : 1, 0.04, 0.96, 1.27 * STORY, 1.34 * STORY, neon);
}
function billboard(out: Piece[], b: DressBld, k: number, neon: string) {
  const { x, y } = b, h = b.st * STORY, w = 0.5, ph = 0.42 * STORY;
  for (const px of [0.2, 0.2 + w - 0.03]) out.push(piece('billboard', k, b, x + px, h, y + 0.55, x + px + 0.03, h + 0.5 * STORY, y + 0.58, NOIR.housing, true));
  out.push(piece('billboard', k, b, x + 0.18, h + 0.5 * STORY, y + 0.53, x + 0.2 + w, h + 0.5 * STORY + ph + 0.02, y + 0.62, NOIR.housing, true));
  out.push(piece('billboard', k, b, x + 0.2, h + 0.5 * STORY + 0.01, y + 0.62, x + 0.18 + w, h + 0.5 * STORY + ph + 0.01, y + 0.64, neon, true, neon));
}
/** A cable slung across the street gap east (`ew`) or south of the building: four steps sagging towards the middle. */
function cable(out: Piece[], b: DressBld, k: number, ew: boolean, gap: number) {
  const hh = Math.min(b.st, 3) * STORY * 0.8, len = gap + 0.0, n = 4, t = 0.008;
  const a = ew ? b.x + 1 : b.y + 1, fixed = (ew ? b.y : b.x) + 0.3 + 0.4 * hash(b.x, b.y, 720);
  for (let i = 0; i < n; i++) {
    const s0 = a + (len * i) / n, s1 = a + (len * (i + 1)) / n, m = (i + 0.5) / n, y = hh - 0.07 * 4 * m * (1 - m);
    out.push(ew
      ? piece('cable', k, b, s0, y, fixed, s1, y + t, fixed + t, NOIR.cable, false)
      : piece('cable', k, b, fixed, y, s0, fixed + t, y + t, s1, NOIR.cable, false));
  }
}

/** Counts for tests: the busiest block's pieces, and how many glowing signs, shop fronts and billboards there are. */
export const dressStats = (pieces: readonly Piece[]) => {
  const perBlock = new Map<number, number>();
  let signs = 0, shopfronts = 0, billboards = 0, cablePieces = 0;
  for (const p of pieces) {
    perBlock.set(p.block, (perBlock.get(p.block) ?? 0) + 1);
    if (p.kind === 'cable') cablePieces++;
    else if (p.glow) { if (p.kind === 'sign') signs++; else if (p.kind === 'shopfront') shopfronts++; else billboards++; }
  }
  return { maxPerBlock: Math.max(0, ...perBlock.values()), signs, shopfronts, billboards, cablePieces };
};

// ---- Neon at dusk and night (decision 161): switch-on times, flicker, caps. Pure and render-only. ----

/** Signs switch on one by one inside this window (game hours). */
export const SIGN_WINDOW = { from: 19, to: 21 } as const;
/** Caps of the night look, asserted in nightlook.test.ts. Neon light on the street is shader lights (the nearest few) and
 *  baked streaks on wet ground: no real three.js lights, no extra draw calls, no extra instances. */
export const NIGHT_LOOK = {
  /** Neon lights the street shader evaluates per pixel (the nearest to the camera). */
  shaderLights: 4,
  /** Real three.js point/spot lights added for neon. */
  pointLights: 0,
  /** Wet-street reflection streaks baked for dressing signs per district (one per sign or billboard). */
  dressStreaks: 96,
  drawCalls: 0, instances: 0,
  /** A sign flickers for this long (game hours, about 2 s at 1x) after it switches on. */
  flickerHours: 0.25,
  /** Game hour the signs go dark again in the morning. */
  offHour: 7,
  /** Brightness of a sign at its dim flicker beats. */
  dim: 0.12,
} as const;

/** The game hour (19..21) the sign on this cell switches on: staggered by a hash of the cell. */
export const signOnHour = (x: number, y: number, salt = 0) => SIGN_WINDOW.from + (SIGN_WINDOW.to - SIGN_WINDOW.from) * hash(x + salt, y, 730);
/** The flicker's coin: the same formula the street shader uses (fract(sin) hash of a 1/120 h step). */
export const flickerCoin = (hour: number, on: number) => { const v = Math.sin((Math.floor(hour * 120) + on * 97) * 12.9898) * 43758.5453; return v - Math.floor(v); };
/** How lit a sign is at `hour` (0..24): 0 before its time, flickering for `flickerHours` after, steady 1 till `offHour`.
 *  No `on` (sprite neon, lamps): always 1. The street shader mirrors this. */
export function neonLevel(hour: number, on: number | undefined): number {
  if (on === undefined || on <= 0) return 1;
  if (hour < on) return hour < NIGHT_LOOK.offHour ? 1 : 0;
  const t = (hour - on) / NIGHT_LOOK.flickerHours;
  if (t >= 1) return 1;
  return flickerCoin(hour, on) < 0.2 + 0.8 * t * t ? 1 : NIGHT_LOOK.dim;
}
/** Emissive strength of dressing signs: full at night, already glowing at dusk once the evening has begun. */
export function signGlow(hour: number, nightK: number, blackout: boolean) {
  const evening = hour >= SIGN_WINDOW.from || hour < NIGHT_LOOK.offHour;
  return 1.35 * (evening ? Math.max(nightK, 0.6) : nightK) * (blackout ? 0.12 : 1);
}
export type DressLight = { x: number; y: number; z: number; color: string; on: number; kind: DressKind };
/** One light per sign or billboard (its glowing panel's centre), capped at `NIGHT_LOOK.dressStreaks`: what the wet street
 *  mirrors and what the nearest-neon shader lights pick from. */
export function dressLights(pieces: readonly Piece[]): DressLight[] {
  const all: DressLight[] = [];
  for (const p of pieces) {
    if (!p.glow || p.on === undefined || (p.kind !== 'sign' && p.kind !== 'billboard')) continue;
    all.push({ x: (p.x0 + p.x1) / 2, y: (p.y0 + p.y1) / 2, z: (p.z0 + p.z1) / 2, color: p.glow, on: p.on, kind: p.kind });
  }
  // Over the cap: take every n-th (the pieces come in map order), so no part of the district loses all its lights.
  const cap = NIGHT_LOOK.dressStreaks;
  if (all.length <= cap) return all;
  return Array.from({ length: cap }, (_, i) => all[Math.floor((i * all.length) / cap)]);
}

export type NeonCand = { x: number; y: number; z: number; color: string; on?: number };
/** The `keep` candidates nearest to the camera (x, y on the ground plane): what the renderer re-picks a few times a second. */
export function nearestNeons<T extends { x: number; y: number }>(all: readonly T[], camX: number, camY: number, keep: number): T[] {
  return [...all].sort((a, b) => Math.hypot(a.x - camX, a.y - camY) - Math.hypot(b.x - camX, b.y - camY)).slice(0, keep);
}
/** Which of the (nearest-first) candidates light the street this frame: at most `NIGHT_LOOK.shaderLights`, none before its
 *  own switch-on hour, none by day (`night` 0) or in a blackout. Writes the picked ones and their levels into `picked` /
 *  `levels` (no allocation) and returns how many. */
export function pickNeons<T extends { on?: number }>(near: readonly T[], hour: number, night: number, picked: T[], levels: number[]): number {
  let n = 0;
  if (night <= 0.01) return 0;
  for (const e of near) {
    if (n >= NIGHT_LOOK.shaderLights) break;
    const lv = neonLevel(hour, e.on);
    if (lv <= 0.01) continue;
    picked[n] = e; levels[n] = lv; n++;
  }
  return n;
}
