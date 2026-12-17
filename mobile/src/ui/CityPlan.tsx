// The city map's artwork: each district drawn as a real top-down plan of its own grid (the streets,
// roofs, parks and fountains you actually walk), joined by the roads and metro you can take.
// Decision 92: built from the game's layout rather than a stock map, so what you read here is where you'll be.
import React, { memo } from 'react';
import { Circle, Defs, G, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';
import { CITY, EDGE, GATE_CELL, ROADS, Side } from '../../../src/survival/city';
import { THEMES } from '../../../src/survival/render';

/** Pixels per grid cell on the map. */
export const CELL = 4;
const ROOF = new Set('#HCOiclyz');
const hash = (x: number, y: number, k: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return h - Math.floor(h); };
const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16), c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${((c(n >> 16) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).padStart(6, '0')}`;
};

/** Size of a district plan in map pixels. */
export const planSize = (id: number) => ({ w: CITY[id].grid.rows[0].length * CELL, h: CITY[id].grid.rows.length * CELL });
/** Where a district's plan sits (top-left), centred on its map spot. */
export const planAt = (id: number, W: number, H: number) => { const s = planSize(id), c = mapCentre(id, W, H); return { x: c.x - s.w / 2, y: c.y - s.h / 2 }; };
/** A district's centre on the map: its slot, kept clear of the edges so plan and label always fit. */
export const mapCentre = (id: number, W: number, H: number) => {
  // Spread the slots out so every plan and its label has air around it.
  const m = CITY[id].map;
  return { x: W / 2 + (m.x - 0.5) * W * 1.18, y: 64 + ((m.y - 0.18) / 0.66) * (H - 154) };
};
/** A gate's position on the map. */
export const gateAt = (id: number, side: Side, W: number, H: number) => {
  const o = planAt(id, W, H), c = GATE_CELL[side];
  return { x: o.x + (c.x + 0.5) * CELL, y: o.y + (c.y + 0.5) * CELL };
};
const sideTo = (from: number, to: number) => (Object.entries(CITY[from].gates).find(([, v]) => v === to)?.[0] as Side | undefined);

/** One district, drawn from its rows: blocks paved, roofs with a little drop shadow, parks, water, metro and van bays. */
const Plan = memo(function Plan({ id, here }: { id: number; here: boolean }) {
  const d = CITY[id], th = THEMES[d.kind % THEMES.length], rows = d.grid.rows;
  const W = rows[0].length * CELL, H = rows.length * CELL;
  const shadows: React.ReactNode[] = [], tiles: React.ReactNode[] = [], marks: React.ReactNode[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const t = row[x], X = x * CELL, Y = y * CELL, k = `${x},${y}`;
      if (t === '.' || t === 'G') continue; // street: the asphalt underneath
      if (ROOF.has(t)) {
        const roof = th.roofs[Math.floor(hash(x, y, 3) * th.roofs.length)];
        shadows.push(<Rect key={k} x={X + 0.9} y={Y + 1.1} width={CELL} height={CELL} fill="#000" opacity={0.35} />);
        tiles.push(<Rect key={k} x={X + 0.25} y={Y + 0.25} width={CELL - 0.5} height={CELL - 0.5} rx={0.5} fill={roof} />);
        tiles.push(<Rect key={k + 'h'} x={X + 0.25} y={Y + 0.25} width={CELL - 0.5} height={0.9} fill="#fff" opacity={0.18} />);
      } else if (t === 'P' || t === 'B') {
        tiles.push(<Rect key={k} x={X} y={Y} width={CELL} height={CELL} fill="#4f8f4c" />);
        if (hash(x, y, 5) < 0.55) tiles.push(<Circle key={k + 't'} cx={X + 1 + hash(x, y, 6) * 2} cy={Y + 1 + hash(x, y, 8) * 2} r={1.1} fill="#2f6a35" />);
      } else if (t === 'F') {
        tiles.push(<Rect key={k} x={X} y={Y} width={CELL} height={CELL} fill="#4f8f4c" />);
        tiles.push(<Circle key={k + 'w'} cx={X + CELL / 2} cy={Y + CELL / 2} r={1.6} fill="#58b6ff" stroke="#d8f0ff" strokeWidth={0.4} />);
      } else if (t === 'W') {
        shadows.push(<Rect key={k} x={X + 0.9} y={Y + 1.1} width={CELL} height={CELL} fill="#000" opacity={0.35} />);
        tiles.push(<Rect key={k} x={X + 0.25} y={Y + 0.25} width={CELL - 0.5} height={CELL - 0.5} fill={shade(th.roofs[0], 0.9)} />);
        tiles.push(<Path key={k + 'c'} d={`M${X + 0.5},${Y + 1.4}H${X + CELL - 0.5}M${X + 0.5},${Y + 2.6}H${X + CELL - 0.5}`} stroke="#000" strokeOpacity={0.18} strokeWidth={0.4} />);
      } else if (t === 'f') {
        tiles.push(<Rect key={k} x={X} y={Y} width={CELL} height={CELL} fill={th.walk} />);
        tiles.push(<Rect key={k + 'f'} x={X} y={Y + CELL / 2 - 0.3} width={CELL} height={0.6} fill="#5b4a3a" />);
      } else {
        tiles.push(<Rect key={k} x={X} y={Y} width={CELL} height={CELL} fill={th.walk} />);
        if (t === 'S') marks.push(<G key={k}><Circle cx={X + CELL / 2} cy={Y + CELL / 2} r={2.6} fill="#2563eb" stroke="#fff" strokeWidth={0.6} /><Path d={`M${X + 0.9},${Y + 3}V${Y + 1}l1.1,1.3l1.1,-1.3V${Y + 3}`} stroke="#fff" strokeWidth={0.55} fill="none" /></G>);
        if (t === 'V') marks.push(<Rect key={k} x={X + 0.6} y={Y + 1.1} width={2.8} height={1.8} rx={0.4} fill="#f1f1f1" stroke="#333" strokeWidth={0.3} />);
      }
    }
  });
  return (
    <G opacity={1}>
      {/* the district's own ground and road network */}
      <Rect x={-3} y={-3} width={W + 6} height={H + 6} rx={6} fill="#000" opacity={0.35} />
      <Rect x={-2} y={-2} width={W + 4} height={H + 4} rx={5} fill={shade(th.ground, 0.42)} />
      {/* lane markings down the middle of each street */}
      {rows.map((_, y) => ((y - EDGE) % 4 === 0 && y > 0 && y < rows.length - 1 ? <Rect key={'r' + y} x={0} y={y * CELL + CELL / 2 - 0.15} width={W} height={0.3} fill="#fff" opacity={0.16} /> : null))}
      {rows[0].split('').map((_, x) => ((x - EDGE) % 4 === 0 && x > 0 && x < rows[0].length - 1 ? <Rect key={'c' + x} x={x * CELL + CELL / 2 - 0.15} y={0} width={0.3} height={H} fill="#fff" opacity={0.16} /> : null))}
      {shadows}
      {tiles}
      {marks}
      <Rect x={-2} y={-2} width={W + 4} height={H + 4} rx={5} fill="none" stroke={here ? '#4fe3a0' : 'rgba(196,216,240,0.28)'} strokeWidth={here ? 2.2 : 1.2} />
    </G>
  );
});

/** A curvy two-lane road from one district's gate to its neighbour's. */
export function roadPath(a: number, b: number, W: number, H: number) {
  const sa = sideTo(a, b), sb = sideTo(b, a);
  if (!sa || !sb) return '';
  const p = gateAt(a, sa, W, H), q = gateAt(b, sb, W, H);
  const out = (s: Side, len: number) => ({ N: { x: 0, y: -len }, S: { x: 0, y: len }, E: { x: len, y: 0 }, W: { x: -len, y: 0 } })[s];
  const L = Math.max(24, Math.hypot(q.x - p.x, q.y - p.y) * 0.45), oa = out(sa, L), ob = out(sb, L);
  return `M${p.x},${p.y} C${p.x + oa.x},${p.y + oa.y} ${q.x + ob.x},${q.y + ob.y} ${q.x},${q.y}`;
}

/** Everything under the labels: outskirts, river, roads, metro line and the four district plans. */
export const CityArt = memo(function CityArt({ W, H, here, metro }: { W: number; H: number; here: number; metro: string }) {
  return (
    <G>
      <Defs>
        <Pattern id="blocks" width={18} height={18} patternUnits="userSpaceOnUse">
          <Rect width={18} height={18} fill="#0f141b" />
          <Rect x={2} y={2} width={14} height={14} rx={1} fill="#151b24" />
          <Rect x={4} y={4} width={4} height={4} fill="#1b222d" />
          <Rect x={10} y={9} width={5} height={5} fill="#1b222d" />
        </Pattern>
        <LinearGradient id="river" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#173d5e" />
          <Stop offset="1" stopColor="#1f5a80" />
        </LinearGradient>
        <LinearGradient id="vignette" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#07090d" stopOpacity={0.55} />
          <Stop offset="0.25" stopColor="#07090d" stopOpacity={0} />
          <Stop offset="0.8" stopColor="#07090d" stopOpacity={0} />
          <Stop offset="1" stopColor="#07090d" stopOpacity={0.6} />
        </LinearGradient>
      </Defs>
      {/* the rest of the city: dim blocks you never go to */}
      <Rect width={W} height={H} fill="url(#blocks)" />
      {/* a river down the far edge, with an embankment */}
      <Path d={`M${W * 0.96},-10 C${W * 0.86},${H * 0.25} ${W * 1.02},${H * 0.55} ${W * 0.9},${H * 0.8} S${W * 0.92},${H} ${W * 0.95},${H + 10}`} stroke="#232b37" strokeWidth={30} fill="none" />
      <Path d={`M${W * 0.96},-10 C${W * 0.86},${H * 0.25} ${W * 1.02},${H * 0.55} ${W * 0.9},${H * 0.8} S${W * 0.92},${H} ${W * 0.95},${H + 10}`} stroke="url(#river)" strokeWidth={24} fill="none" />
      {/* roads between districts: kerb, asphalt, centre line */}
      {ROADS.map(([a, b], i) => <Path key={'k' + i} d={roadPath(a, b, W, H)} stroke="#000" strokeOpacity={0.45} strokeWidth={13} fill="none" strokeLinecap="round" />)}
      {ROADS.map(([a, b], i) => <Path key={'a' + i} d={roadPath(a, b, W, H)} stroke="#2d3542" strokeWidth={10} fill="none" strokeLinecap="round" />)}
      {ROADS.map(([a, b], i) => <Path key={'c' + i} d={roadPath(a, b, W, H)} stroke="#ffc847" strokeOpacity={0.55} strokeWidth={0.9} strokeDasharray="4 4" fill="none" />)}
      {/* the metro line, underground: drawn faint under the plans and bright between them */}
      <Path d={metro} fill="none" stroke="#0b1a3d" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={metro} fill="none" stroke="#6f8cff" strokeWidth={3} strokeDasharray="1 5" strokeLinecap="round" strokeLinejoin="round" />
      {CITY.map((c) => { const o = planAt(c.id, W, H); return <G key={c.id} transform={`translate(${o.x},${o.y})`}><Plan id={c.id} here={c.id === here} /></G>; })}
      <Rect width={W} height={H} fill="url(#vignette)" />
    </G>
  );
});
