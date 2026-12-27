// The city map's geometry, without any drawing: where each district plan, gate, road and metro station sits on a
// W×H map, and the exact route a trip takes from where you set off to where you step out.
import { CITY, CITY_SHAPE, GATE_CELL, Side, metroRing } from '../../../src/survival/city';
import type { TravelMode } from '../../../src/survival/sim';
import type { Pos } from '../../../src/survival/world';

type Pt = { x: number; y: number };
/** Pixels per grid cell on the map. */
export const CELL = 4;
/** A plan's size at scale 1 (every district grid is the same size). */
const PLAN_W = () => CITY[0].grid.rows[0].length * CELL, PLAN_H = () => CITY[0].grid.rows.length * CELL;
/** How far a plan's outline reaches past it at scale 1, with the "you are here" ring. */
const PLAN_EDGE = 6;
/** Room around each plan: road gaps beside it, its name label (and tag row) under it. */
const GAP_X = 24, GAP_Y = 46;
/** How much the plans are scaled to fit this run's street map into W×H (larger cities draw smaller). */
export const mapScale = (W: number, H: number) => {
  const { cols, rows } = CITY_SHAPE;
  return Math.min(1.3, (W - 12) / (cols * (PLAN_W() + GAP_X)), (H - 28) / (rows * (PLAN_H() + GAP_Y)));
};
/** Labels shrink with the plans but stay readable. */
export const labelScale = (W: number, H: number) => Math.max(0.78, Math.min(1, mapScale(W, H)));
/** A name plate's writing (label units, the plate is 104 wide): the icon stays only while name and icon both fit; without
 *  it the name has the plate to itself, and shrinks only if it is still too long. `px`: pixels a label unit covers on
 *  screen; where the map is drawn small, names grow within their plates toward 10 px. */
export function plateText(name: string, px = 1): { icon: boolean; x: number; size: number } {
  const w = nameWidth(name), least = Math.min(18, 10 / px), size = Math.max(name.length > 13 ? 10.5 : 11.5, least);
  if (w * size <= 72) return { icon: true, x: 6, size };
  return { icon: false, x: 0, size: Math.min(Math.max(11.5, least), Math.floor((94 / w) * 10) / 10) };
}
/** About how wide a name is in the plates' extra bold type, at size 1; on the wide side, so real text always fits. */
const nameWidth = (name: string) => [...name].reduce((n, c) => n + (/[iljtfrI.,' ]/.test(c) ? 0.42 : /[mwMW]/.test(c) ? 0.98 : /[A-ZÄÖÜ]/.test(c) ? 0.76 : 0.64), 0);
/** Size of a district plan in map pixels. */
export const planSize = (id: number) => ({ w: CITY[id].grid.rows[0].length * CELL, h: CITY[id].grid.rows.length * CELL });
/** Size of a district plan as drawn on a W×H map. */
export const planBox = (id: number, W: number, H: number) => { const s = planSize(id), k = mapScale(W, H); return { w: s.w * k, h: s.h * k }; };
/** Where a district's plan sits (top-left), centred on its map spot. */
export const planAt = (id: number, W: number, H: number) => { const s = planBox(id, W, H), c = mapCentre(id, W, H); return { x: c.x - s.w / 2, y: c.y - s.h / 2 }; };
/** A district's centre on the map: its square on the street map, the whole city centred (labels hang below). */
export const mapCentre = (id: number, W: number, H: number) => {
  const m = CITY[id].map, k = mapScale(W, H), { cols, rows } = CITY_SHAPE;
  return { x: W / 2 + (m.x - 0.5) * cols * (PLAN_W() + GAP_X) * k, y: H / 2 - 12 + (m.y - 0.5) * rows * (PLAN_H() + GAP_Y) * k };
};
/** A gate's position on the map. */
export const gateAt = (id: number, side: Side, W: number, H: number) => {
  const o = planAt(id, W, H), c = GATE_CELL[side], k = mapScale(W, H);
  return { x: o.x + (c.x + 0.5) * CELL * k, y: o.y + (c.y + 0.5) * CELL * k };
};
/** A district's metro station on the map (its centre if it has none). */
export const stationAt = (id: number, W: number, H: number) => {
  const s = CITY[id].grid.cells('S')[0], o = planAt(id, W, H), k = mapScale(W, H);
  return s ? { x: o.x + (s.x + 0.5) * CELL * k, y: o.y + (s.y + 0.5) * CELL * k } : mapCentre(id, W, H);
};

/** Every metro station on the map, in line order. */
export const metroStations = (W: number, H: number) => metroRing().map((id) => ({ id, ...stationAt(id, W, H) }));
export const sideTo = (from: number, to: number) => (Object.entries(CITY[from].gates).find(([, v]) => v === to)?.[0] as Side | undefined);

/** The curvy road from one district's gate to its neighbour's, as a cubic Bézier (null if no road joins them). */
export function roadCurve(a: number, b: number, W: number, H: number) {
  const sa = sideTo(a, b), sb = sideTo(b, a);
  if (!sa || !sb) return null;
  const p = gateAt(a, sa, W, H), q = gateAt(b, sb, W, H);
  const out = (s: Side, len: number) => ({ N: { x: 0, y: -len }, S: { x: 0, y: len }, E: { x: len, y: 0 }, W: { x: -len, y: 0 } })[s];
  const L = Math.max(12, Math.hypot(q.x - p.x, q.y - p.y) * 0.45), oa = out(sa, L), ob = out(sb, L);
  return { p, c1: { x: p.x + oa.x, y: p.y + oa.y }, c2: { x: q.x + ob.x, y: q.y + ob.y }, q };
}

/** The open strip between two neighbours, one above the other: from under the upper one's name plate to the lower one's plan. */
export function openGap(a: number, b: number, W: number, H: number) {
  const pa = mapCentre(a, W, H), pb = mapCentre(b, W, H), half = planBox(a, W, H).h / 2;
  return { from: Math.min(pa.y, pb.y) + half + 22 * labelScale(W, H), to: Math.max(pa.y, pb.y) - half };
}

/** Where a speedhunt shuts the road between two neighbours, and which way the road runs there (degrees): the middle of the
 *  road you can see. One straight down starts behind the upper name plate, and the lower plan's outline takes the last of it. */
export function roadMid(a: number, b: number, W: number, H: number): Pt & { deg: number } | null {
  const c = roadCurve(a, b, W, H), s = sideTo(a, b);
  if (!c) return null;
  if ((s === 'N' || s === 'S') && Math.abs(c.p.x - c.q.x) < 1) {
    const g = openGap(a, b, W, H);
    return { x: c.p.x, y: (g.from + g.to - PLAN_EDGE * mapScale(W, H)) / 2, deg: 90 };
  }
  return { x: (c.p.x + 3 * c.c1.x + 3 * c.c2.x + c.q.x) / 8, y: (c.p.y + 3 * c.c1.y + 3 * c.c2.y + c.q.y) / 8, deg: Math.atan2(c.c2.y + c.q.y - c.p.y - c.c1.y, c.c2.x + c.q.x - c.p.x - c.c1.x) * 180 / Math.PI };
}

/** A spot in a district (in its grid's tile units) on the map. */
export const spotAt = (id: number, at: Pos, W: number, H: number): Pt => {
  const o = planAt(id, W, H), b = planBox(id, W, H), g = CITY[id].grid;
  return { x: o.x + (at.x / g.W) * b.w, y: o.y + (at.y / g.H) * b.h };
};

/** Where the backdoor's sign goes on a district's plan, from the plan's centre: on the backdoor's own tile (its centre, as
 *  the street draws it), not a fixed corner. `at` is the exit's tile in the district's grid. */
export const exitOnPlan = (id: number, at: Pos, W: number, H: number): Pt => {
  const b = planBox(id, W, H), g = CITY[id].grid;
  return { x: ((at.x + 0.5) / g.W - 0.5) * b.w, y: ((at.y + 0.5) / g.H - 0.5) * b.h };
};

/** How near a leg may pass a station it doesn't stop at (map pixels: the "M" sign and a little air). */
const LEG_CLEAR = 14;
const offLeg = (p: Pt, a: Pt, b: Pt) => {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
};
const side = (a: Pt, b: Pt, p: Pt) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
const cross = (a: Pt, b: Pt, c: Pt, d: Pt) => side(a, b, c) * side(a, b, d) < -1e-6 && side(c, d, a) * side(c, d, b) < -1e-6;
const some2 = (p: Pt[], q: Pt[], f: (a: Pt, b: Pt, c: Pt, d: Pt) => boolean) => p.some((_, i) => i > 0 && q.some((_, j) => j > 0 && f(p[i - 1], p[i], q[j - 1], q[j])));
/** The ways to draw a leg like a transit map, straight runs and 45° bends only: the bend at the end, at the start, or a
 *  slant between two straight runs. */
function bends(p: Pt, q: Pt): Pt[][] {
  const dx = q.x - p.x, dy = q.y - p.y, d = Math.min(Math.abs(dx), Math.abs(dy)), sx = Math.sign(dx) * d, sy = Math.sign(dy) * d, ex = (dx - sx) / 2, ey = (dy - sy) / 2;
  return [[{ x: q.x - sx, y: q.y - sy }], [{ x: p.x + sx, y: p.y + sy }], [{ x: p.x + ex, y: p.y + ey }, { x: q.x - ex, y: q.y - ey }]]
    .map((mid) => [p, ...mid, q].filter((c, i, l) => !i || Math.hypot(c.x - l[i - 1].x, c.y - l[i - 1].y) > 0.01));
}
let drawn: { key: string; legs: Pt[][] } = { key: '', legs: [] };
/** The metro line as drawn, a leg from each station to the next and from the last back to the first. The bends are the
 *  ones with which no leg passes another station, crosses another leg or leaves a station on the track it came in on. */
export function metroLegs(W: number, H: number): Pt[][] {
  const st = metroStations(W, H).map(({ x, y }) => ({ x, y })), n = st.length;
  if (n < 2) return [];
  const key = st.map((p) => `${p.x},${p.y}`).join(' ');
  if (key === drawn.key) return drawn.legs;
  const ways = st.map((p, i) => bends(p, st[(i + 1) % n]));
  let legs: Pt[][];
  if (n === 2) legs = [ways[0][0], [...ways[0][0]].reverse()];
  else {
    const own = ways.map((w, i) => w.map((leg, k) => k * 0.01 + st.filter((p, j) => j !== i && j !== (i + 1) % n && leg.some((q, m) => m > 0 && offLeg(p, leg[m - 1], q) < LEG_CLEAR)).length));
    /** What legs i and j cost together: a crossing, or the same track out of a station they share. */
    const pair = (i: number, a: Pt[], j: number, b: Pt[]) => {
      const back = (p: Pt[], q: Pt[]) => { const u = p[p.length - 2], s = q[0], v = q[1]; return Math.abs(side(s, u, v)) < 1e-6 && (u.x - s.x) * (v.x - s.x) + (u.y - s.y) * (v.y - s.y) > 0; };
      return (some2(a, b, cross) ? 1 : 0) + ((i + 1) % n === j && back(a, b) ? 1 : 0) + ((j + 1) % n === i && back(b, a) ? 1 : 0);
    };
    const cost = ways.map((w, i) => ways.map((v, j) => (j < i ? w.map((a) => v.map((b) => pair(i, a, j, b))) : [])));
    let best = Infinity, pick: number[] = [];
    const at: number[] = [];
    // Leg by leg, giving up on a line as soon as it is no better than the best so far.
    const go = (i: number, sum: number) => {
      if (sum >= best) return;
      if (i === n) { best = sum; pick = [...at]; return; }
      for (let k = 0; k < ways[i].length; k++) { at[i] = k; go(i + 1, at.slice(0, i).reduce((c, m, j) => c + cost[i][j][k][m], sum + own[i][k])); }
    };
    go(0, 0);
    legs = ways.map((w, i) => w[pick[i]]);
  }
  drawn = { key, legs };
  return legs;
}
/** The metro line between two stations, the way the trains run. */
function metroLeg(W: number, H: number, from: number, to: number): Pt[] {
  const ids = metroRing(), legs = metroLegs(W, H), i = ids.indexOf(from), j = ids.indexOf(to), n = ids.length;
  if (i < 0 || j < 0) return [stationAt(from, W, H), stationAt(to, W, H)];
  return Array.from({ length: (j - i + n) % n }, (_, k) => legs[(i + k) % n]).flat();
}

/** The districts a van passes, by road (fewest legs); just the two ends if no road joins them. */
export function roadHops(from: number, to: number): number[] {
  const prev = new Map<number, number>([[from, -1]]), q = [from];
  while (q.length) {
    const d = q.shift()!;
    if (d === to) break;
    for (const n of CITY.map((c) => c.id)) if (!prev.has(n) && sideTo(d, n) && sideTo(n, d)) { prev.set(n, d); q.push(n); }
  }
  if (!prev.has(to)) return [from, to].filter((x, i, a) => a.indexOf(x) === i);
  const out = [to];
  while (out[0] !== from) out.unshift(prev.get(out[0])!);
  return out;
}

/**
 * The exact route of a trip on the map: from where you set off (`start`, in the old district) to where you step
 * out (`at`, in the new one). On foot (a road sign) or by lift it goes straight across, the direct way; the metro
 * follows the line station to station; a van keeps to the big roads, gate to gate (owner feedback).
 */
export function transferRoute(tr: { mode: TravelMode; from: number; to: number; at: Pos }, start: Pos, W: number, H: number): Pt[] {
  const a = spotAt(tr.from, start, W, H), b = spotAt(tr.to, tr.at, W, H);
  let mid: Pt[] = [];
  if (tr.mode === 'van') {
    // The van keeps to the big roads: the fewest road legs between the two districts, gate to gate.
    const hops = roadHops(tr.from, tr.to);
    for (let i = 1; i < hops.length; i++) {
      const c = roadCurve(hops[i - 1], hops[i], W, H)!;
      const n = 16, bz = (t: number, k: 'x' | 'y') => (1 - t) ** 3 * c.p[k] + 3 * (1 - t) ** 2 * t * c.c1[k] + 3 * (1 - t) * t * t * c.c2[k] + t ** 3 * c.q[k];
      for (let j = 0; j <= n; j++) mid.push({ x: bz(j / n, 'x'), y: bz(j / n, 'y') });
    }
  } else if (tr.mode === 'subway') mid = metroLeg(W, H, tr.from, tr.to);
  const pts = [a, ...mid, b];
  // Drop repeats (you set off standing on the gate or the station).
  return pts.filter((p, i) => !i || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 0.01);
}

/** Total length of a route. */
export const routeLength = (pts: Pt[]) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);

/** The point a fraction `f` of the way along a route, by distance. */
export function pointAlong(pts: Pt[], f: number): Pt {
  if (pts.length < 2) return pts[0] ?? { x: 0, y: 0 };
  let left = Math.max(0, Math.min(1, f)) * routeLength(pts);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], l = Math.hypot(q.x - p.x, q.y - p.y);
    if (left <= l || i === pts.length - 1) { const t = l ? Math.min(1, left / l) : 1; return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }; }
    left -= l;
  }
  return pts[pts.length - 1];
}

/** How far along the route the marker is, `f` (0..1) of the way through the trip: it sits on your start spot,
 *  glides the route, then rests on your arrival spot, so both ends read. */
export const TRANSIT_HOLD = 0.16;
export const routeProgress = (f: number) => {
  const t = Math.max(0, Math.min(1, (f - TRANSIT_HOLD) / (1 - 2 * TRANSIT_HOLD)));
  return t * t * (3 - 2 * t);
};

/** How an SVG with viewBox W×H sits in a box of boxW×boxH (preserveAspectRatio meet: scaled to fit, centred). */
export const mapFit = (W: number, H: number, boxW: number, boxH: number) => {
  const k = Math.min(boxW / W, boxH / H);
  return { k, ox: (boxW - W * k) / 2, oy: (boxH - H * k) / 2 };
};
/** A district plan's rectangle in a boxW×boxH box showing the W×H map. */
export const planRect = (id: number, W: number, H: number, boxW: number, boxH: number) => {
  const { k, ox, oy } = mapFit(W, H, boxW, boxH), at = planAt(id, W, H), sz = planBox(id, W, H);
  return { left: ox + at.x * k, top: oy + at.y * k, width: sz.w * k, height: sz.h * k };
};
/** A press at (x, y) inside a plan's rectangle (both in the same pixels) as 0..1 across the plan. */
export const pressOnPlan = (x: number, y: number, w: number, h: number) =>
  ({ x: w > 0 ? Math.max(0, Math.min(1, x / w)) : 0.5, y: h > 0 ? Math.max(0, Math.min(1, y / h)) : 0.5 });
/** A 0..1 spot on a district's plan back to pixels in a boxW×boxH box showing the W×H map. */
export const planToBox = (id: number, fx: number, fy: number, W: number, H: number, boxW: number, boxH: number) => {
  const r = planRect(id, W, H, boxW, boxH);
  return { x: r.left + fx * r.width, y: r.top + fy * r.height };
};

type Rect = { left: number; top: number; width: number; height: number };
/** Where in a district a press landed, 0..1 across its plan: the exact spot (owner feedback: the GPS goes where you
 *  pressed, not near it). On the web a press is a DOM click, whose event has no `locationX` (that read as "no spot" and
 *  every waypoint fell on the district's centre): there the click and the district are measured against the same
 *  on-screen rectangle, so any CSS scaling of the page cancels out. A controller press (no event) takes the centre. */
export function pressFraction(e: unknown, rect: Rect, web: boolean): { x: number; y: number } {
  const ev = e as { nativeEvent?: { locationX?: number; locationY?: number; clientX?: number; clientY?: number }; currentTarget?: { getBoundingClientRect?: () => Rect } } | undefined;
  const ne = ev?.nativeEvent, el = ev?.currentTarget;
  if (web && ne && typeof ne.clientX === 'number' && typeof ne.clientY === 'number' && el?.getBoundingClientRect) {
    const br = el.getBoundingClientRect();
    return pressOnPlan(ne.clientX - br.left, ne.clientY - br.top, br.width, br.height);
  }
  if (ne && typeof ne.locationX === 'number' && typeof ne.locationY === 'number') return pressOnPlan(ne.locationX, ne.locationY, rect.width, rect.height);
  return { x: 0.5, y: 0.5 };
}

/** The in-run map's drawing (overlay audit, 7): cropped to the rows and columns this run has, as large as a boxW×boxH box
 *  allows (design points). `W`×`H` is the plan's viewBox, `w`×`h` its size on screen. Past 1.2 the plans grow within the
 *  drawing and the labels stay as they are. */
export function cityFrame(boxW: number, boxH: number): { W: number; H: number; w: number; h: number } {
  const cw = CITY_SHAPE.cols * (PLAN_W() + GAP_X), ch = CITY_SHAPE.rows * (PLAN_H() + GAP_Y);
  const z = Math.max(0.1, Math.min(boxW / (cw + 12), boxH / (ch + 28))), m = Math.max(1, Math.min(1.3, z / 1.2)), k = Math.min(boxW / (cw * m + 12), boxH / (ch * m + 28));
  const W = cw * m + 12, H = ch * m + 28;
  return { W, H, w: Math.floor(W * k), h: Math.floor(H * k) };
}

/** What the controls cover on the map before the drop, in screen pixels: the bar on top, the button below and, when they
 *  stand at the sides instead (a wide window), the back button on the left and the button on the right. */
export type DropRoom = { top: number; bottom: number; left: number; right: number; edge: { top: number; bottom: number } };
/** How the city sits on a full-screen map (decision 229). The plan is W×H, `k` pixels a unit, `pad` pixels in from the
 *  edges of the canvas; the rest of the canvas is more city, so the map reaches every edge. */
export type DropFrame = { W: number; H: number; k: number; pad: { l: number; t: number; r: number; b: number }; canvas: number; side: boolean };
/** `whole`: all districts at once, as large as the space the controls leave allows, whether they stand above and below the
 *  city or beside it. `close`: as tall as the screen, wider than it, to slide sideways; null when that gains too little. */
export function dropFrame(w: number, h: number, room: DropRoom): { whole: DropFrame; close: DropFrame | null } {
  const cw = CITY_SHAPE.cols * (PLAN_W() + GAP_X), ch = CITY_SHAPE.rows * (PLAN_H() + GAP_Y);
  // Pixels per plan pixel; past 1.2 the plans grow within the map and the labels stay put.
  const frame = (z: number, bw: number, bh: number, pad: DropFrame['pad'], canvas: number, side: boolean): DropFrame => {
    const k = z / Math.max(1, Math.min(1.3, z / 1.2));
    return { W: bw / k, H: bh / k, k, pad, canvas, side };
  };
  const fit = (bw: number, bh: number) => Math.max(0.1, Math.min(bw / (cw + 12), bh / (ch + 28)));
  const box = (l: number, t: number, r: number, b: number) => ({ pad: { l, t, r, b }, w: Math.max(40, w - l - r), h: Math.max(40, h - t - b) });
  const stack = box(0, room.top, 0, room.bottom), beside = box(room.left, room.edge.top, room.right, room.edge.bottom);
  const zs = fit(stack.w, stack.h), zb = fit(beside.w, beside.h);
  if (zb > zs) return { whole: frame(zb, beside.w, beside.h, beside.pad, w, true), close: null };
  const tall = stack.h / (ch + 28), wide = (cw + 12) * tall;
  return { whole: frame(zs, stack.w, stack.h, stack.pad, w, false), close: tall > zs * 1.2 ? frame(tall, wide, stack.h, stack.pad, wide, false) : null };
}
