// Night: how dark it is, where light falls, and the hunters' flashlights (decisions 99–102, 130, 137).
// Pure reads of the sim state: the sim ticks the flashlights (runNight in sim.ts), the renderer and the bot read the light.
import { CITY, type District } from './city';
import { kindOf, stateAt } from './places';
import { lampAt } from './props';
import { Cell, INDOOR, Pos, SCALE, doorFacing } from './world';
import type { Hunter, SimState } from './sim';
import { localize } from './i18n';

/** The hunters in the district you're in (the same filter as sim's huntersHere, without importing it back). */
const hereNow = (s: SimState) => s.hunters.filter((h) => h.district === s.d);
/** How night it is, 0 (day) to 1 (21:00–05:00), fading 19–21 and 05–07. The renderer uses the same curve. */
export const nightK = (tm: number) => { const hr = (tm / 60) % 24; return hr >= 21 || hr < 5 ? 1 : hr >= 19 ? (hr - 19) / 2 : hr < 7 ? (7 - hr) / 2 : 0; };
export const NIGHT = {
  /** Notice range in full darkness at full night, as a share of the normal range. */
  darkRange: 0.85,
  /** Light sources: radius in tiles and strength at the centre. */
  lamp: { r: 9, k: 1 }, door: { r: 6, k: 0.7 }, phone: { r: 4, k: 0.55 },
  /** Flashlight beam: half-angle (radians), reach in tiles (normal sight is 40). */
  beam: { half: 0.28, reach: 56 },
  /** Share of hunters carrying a flashlight on a given night. */
  torchShare: 0.6,
  /** Minutes a flashlight stays on after each trigger: lost you, checking a hiding spot, sweeping a search area. */
  torchOn: { lost: 15, check: 4, search: 6 },
  /** Chance to shine it at a hiding spot they pass within `checkNear` tiles. */
  checkChance: 0.4, checkNear: 7,
  /** Look-around: amplitude (radians) searching/standing vs patrolling, and the period in game minutes (≈8 s at 1×). */
  sweep: { wide: 0.87, narrow: 0.17, period: 32 },
  /** Turning: look `ahead` path tiles ahead, ease time (game minutes), top speed (radians per game minute),
   *  how fast the sweep widens or narrows, and how long a look at a hiding spot lasts. */
  turn: { ahead: 3, ease: 1.2, max: 0.6, sweepEase: 3, peek: 2.5 },
};
/** Where light comes from in a district: street lamps on block corners, lit doorways of indoor places, phone booths. */
export type LightSource = { x: number; y: number; r: number; k: number; kind: 'lamp' | 'door' | 'phone' };
// Keyed by the district's grid: the city is rebuilt every run, so an index alone would go stale.
type Light = { sources: LightSource[]; map: Float32Array };
const lightCache = new WeakMap<object, Map<string, Light>>();
/** Lamp cells: the same corners the renderer puts a lamp post on. */
export const isLampCell = (rows: string[], x: number, y: number, lamps = 1) => rows[y]?.[x] === '.' && lampAt(x, y, lamps);
/** Street lamps stand on every other street crossing (counted from inside the ring of edge buildings); a bright
 *  district (`lamps` 2) lights every crossing, a dark one (0.5) every fourth (decision 130). */
/** Street lamps on block corners: placed in props.ts, which the walkable grid reads too (lamp posts are solid). */
export { lampAt };
/** The light a room's door throws on the street: none from a closed place (decision 223). */
const doorLit = (d: District, x: number, y: number, h: number) => {
  const f = doorFacing(d.grid.rows, x, y);
  if (!f) return false;
  const c = { x: x - f[0], y: y - f[1] }, cell = d.grid.rows[c.y]?.[c.x] as Cell;
  return !INDOOR.has(cell) || stateAt(d.places?.get(c.y * d.grid.CW + c.x) ?? kindOf(cell), h) !== 'closed';
};
/** The district's light at minute `tm`: per tile, 0 (dark) to 1 (under a lamp). Lamps never move and doors go dark on the
 *  hour, so it is worked out once for each set of lit doors. */
export function districtLight(d: number, tm: number): Light {
  const h = Math.floor((((tm / 60) % 24) + 24) % 24), key = `h${h}`;
  let hits = lightCache.get(CITY[d].grid);
  if (!hits) lightCache.set(CITY[d].grid, (hits = new Map()));
  const hit = hits.get(key);
  if (hit) return hit;
  const out = makeLight(CITY[d], h), sig = out.sources.map((l) => `${l.x},${l.y}`).join(';'), same = hits.get(sig) ?? out;
  hits.set(sig, same); hits.set(key, same);
  return same;
}
function makeLight(D: District, h: number): Light {
  const g = D.grid, rows = g.rows, src: LightSource[] = [];
  for (let y = 0; y < g.CH; y++)
    for (let x = 0; x < g.CW; x++) {
      const c = rows[y][x] as Cell;
      if (isLampCell(rows, x, y, D.lamps)) src.push({ x: (x + 0.15) * SCALE, y: (y + 0.15) * SCALE, ...NIGHT.lamp, kind: 'lamp' });
      if (c === 'T') src.push({ x: (x + 0.5) * SCALE, y: (y + 0.5) * SCALE, ...NIGHT.phone, kind: 'phone' });
      // A doorway: light spills out of a room's door, on the side it faces (decision 137).
      const f = c === 'd' ? doorFacing(rows, x, y) : null;
      if (f && doorLit(D, x, y, h)) src.push({ x: (x + 0.5 + f[0] * 0.5) * SCALE, y: (y + 0.5 + f[1] * 0.5) * SCALE, ...NIGHT.door, kind: 'door' });
    }
  const map = new Float32Array(g.W * g.H);
  for (const l of src) {
    const x0 = Math.max(0, Math.floor(l.x - l.r)), x1 = Math.min(g.W - 1, Math.ceil(l.x + l.r));
    const y0 = Math.max(0, Math.floor(l.y - l.r)), y1 = Math.min(g.H - 1, Math.ceil(l.y + l.r));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const q = ((x + 0.5 - l.x) ** 2 + (y + 0.5 - l.y) ** 2) / (l.r * l.r);
        if (q >= 1) continue;
        const v = l.k * (1 - q) * (1 - q * 0.35);
        const i = y * g.W + x;
        map[i] = Math.min(1, 1 - (1 - map[i]) * (1 - v));
      }
  }
  return { sources: src, map };
}
/** A hunter's eyes (decision 320): they see `half` radians either side of where they look, and all round them within `round` tiles. */
export const VISION = { half: Math.PI / 3, round: 5 };
/** Is `p` where this hunter is looking? Someone who has not taken a step yet looks every way. */
export function looksAt(s: SimState, h: Hunter, p: Pos): boolean {
  const dx = p.x - h.pos.x, dy = p.y - h.pos.y;
  if (h.heading === undefined || Math.hypot(dx, dy) <= VISION.round) return true;
  const a = Math.atan2(dy, dx) - faceOf(s, h);
  return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) <= VISION.half;
}
/** Where a hunter is looking right now: their heading plus a look-around sweep, wide while searching or standing still, none
 *  while they keep their eyes on you. */
export const sweepWant = (h: Hunter) => h.eyes || h.still ? 0 : (h.mode !== 'patrol' || !h.path.length ? NIGHT.sweep.wide : NIGHT.sweep.narrow);
export function faceOf(s: SimState, h: Hunter) {
  const amp = h.sweepAmp ?? sweepWant(h);
  return (h.heading ?? 0) + amp * Math.sin((2 * Math.PI * s.t) / NIGHT.sweep.period + h.id * 1.7);
}
export const torchOn = (s: SimState, h: Hunter) => !!h.torch && nightK(s.t) > 0.15 && s.t < (h.torchUntil ?? 0);
/** Is p inside this hunter's beam (cone, reach, and nothing in the way)? */
export function inBeam(s: SimState, h: Hunter, p: Pos) {
  if (!torchOn(s, h)) return false;
  const dx = p.x - h.pos.x, dy = p.y - h.pos.y, d = Math.hypot(dx, dy);
  if (d > NIGHT.beam.reach || d < 0.5) return d < 0.5;
  let a = Math.atan2(dy, dx) - faceOf(s, h);
  a = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.abs(a) <= NIGHT.beam.half && CITY[s.d].grid.lineOfSight(h.pos, p);
}
/** Light from lamps, doorways and booths at a tile (0..1), ignoring flashlights. 1 by day; 0 at night in a blackout. */
export function ambientLight(s: SimState, p: Pos) {
  const k = nightK(s.t);
  if (k <= 0) return 1;
  const g = CITY[s.d].grid, x = Math.max(0, Math.min(g.W - 1, Math.floor(p.x))), y = Math.max(0, Math.min(g.H - 1, Math.floor(p.y)));
  const base = s.t < s.blackoutUntil ? 0 : districtLight(s.d, s.t).map[y * g.W + x];
  // Fading in at dusk: the dark only matters as much as it is night.
  return 1 - k * (1 - base);
}
/** How lit a spot is for hunters: ambient light, or full in any flashlight beam. */
export function lightAt(s: SimState, p: Pos) {
  const a = ambientLight(s, p);
  if (a >= 1) return 1;
  return hereNow(s).some((h) => inBeam(s, h, p)) ? 1 : a;
}
export type LightLevel = 'dark' | 'shadow' | 'lit' | 'spotlit';
export const lightLevel = (s: SimState, p: Pos = s.runner.pos): LightLevel => {
  if (hereNow(s).some((h) => inBeam(s, h, p))) return 'spotlit';
  const a = ambientLight(s, p);
  return a < 0.3 ? 'dark' : a < 0.6 ? 'shadow' : a < 0.9 ? 'lit' : 'spotlit';
};
export const LIGHT_LABEL: Record<LightLevel, string> = localize({ dark: 'In the dark', shadow: 'In shadow', lit: 'Lit', spotlit: 'Spotlit' });
/** Darkness shrinks a hunter's notice range: full range lit, NIGHT.darkRange in full darkness at full night. */
export const lightRange = (light: number) => NIGHT.darkRange + (1 - NIGHT.darkRange) * light;
