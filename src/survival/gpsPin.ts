// A waypoint you set by pressing the city map (owner feedback, Dec 2026: "the GPS should point to the precise point I
// clicked"). The press is kept exactly, as a point in the district's tile space (continuous: tile i spans [i, i+1)), and
// that is where the pin is drawn, on the map and in the street. Only the walk ends on the nearest street tile to it,
// because you can't stand inside a building.
import { CITY } from './city';
import { Pos, SCALE } from './world';

export type MapPin = {
  d: number;
  /** The exact spot pressed, in tile units (not rounded, not snapped). */
  at: Pos;
  /** Where the walk there ends: the walkable tile nearest the spot (the spot itself when it is on a street). */
  walk: Pos;
};

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5);

/** A pin from a press at (fx, fy), each 0..1 across the district's plan. */
export function pinFromMap(d: number, fx: number, fy: number): MapPin {
  const g = CITY[d].grid;
  const at = { x: clamp01(fx) * g.W, y: clamp01(fy) * g.H };
  // The tile the spot is in (floor, not round: rounding pushed every pin half a tile right and down).
  const tile = { x: Math.min(g.W - 1, Math.floor(at.x)), y: Math.min(g.H - 1, Math.floor(at.y)) };
  return { d, at, walk: g.nearestWalkable(tile) };
}

/** The pin back on the map: 0..1 across its district's plan. Exactly the fractions that were pressed. */
export function pinOnPlan(p: { d: number; at: Pos }): { x: number; y: number } {
  const g = CITY[p.d].grid;
  return { x: p.at.x / g.W, y: p.at.y / g.H };
}

/** An exact spot (continuous tile units) in screen cells. A whole tile's centre is `tileToCell`; this is its corner-based twin. */
export const spotToCell = (p: Pos) => ({ x: p.x / SCALE, y: p.y / SCALE });
/** The tile that holds an exact spot, as a tile position (for things keyed by tile). */
export const spotTile = (p: Pos): Pos => ({ x: Math.floor(p.x), y: Math.floor(p.y) });
