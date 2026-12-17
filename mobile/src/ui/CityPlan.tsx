// The city map's artwork: each district drawn as a real top-down plan of its own grid (the streets,
// roofs, parks and fountains you actually walk), joined by the roads and metro you can take.
// Decision 92: built from the game's layout rather than a stock map, so what you read here is where you'll be.
// Decision 130: three to nine districts on a street map of up to 3×3 squares; the plans scale to fit, and neighbours
// with no road between them show what's in the way (a canal, a rail cut, an expressway).
import React, { memo } from 'react';
import { Circle, Defs, G, LinearGradient, Path, Pattern, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { BARRIERS, Barrier, CITY, CITY_SHAPE, EDGE, GATE_CELL, ROADS, Side, districtTags } from '../../../src/survival/city';
import { THEMES } from '../../../src/survival/render';
import { IconG } from './Icon';
import { T, sans } from './theme';

/** Pixels per grid cell on the map. */
export const CELL = 4;
/** The metro line's colour, the same blue as the station signs in the streets. */
const METRO = '#3b82f6';
const ROOF = new Set('#HCOiclyz');
const hash = (x: number, y: number, k: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return h - Math.floor(h); };
const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16), c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${((c(n >> 16) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).padStart(6, '0')}`;
};

/** A plan's size at scale 1 (every district grid is the same size). */
const PLAN_W = () => CITY[0].grid.rows[0].length * CELL, PLAN_H = () => CITY[0].grid.rows.length * CELL;
/** Room around each plan: road gaps beside it, its name label (and tag row) under it. */
const GAP_X = 24, GAP_Y = 46;
/** How much the plans are scaled to fit this run's street map into W×H (larger cities draw smaller). */
export const mapScale = (W: number, H: number) => {
  const { cols, rows } = CITY_SHAPE;
  return Math.min(1.3, (W - 12) / (cols * (PLAN_W() + GAP_X)), (H - 28) / (rows * (PLAN_H() + GAP_Y)));
};
/** Labels shrink with the plans but stay readable. */
export const labelScale = (W: number, H: number) => Math.max(0.78, Math.min(1, mapScale(W, H)));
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
/** The metro line through every station, in district order, drawn like a transit map: straight runs and 45° bends only. */
export const metroPath = (W: number, H: number) => {
  const st = metroStations(W, H);
  return st.map((q, i) => {
    if (!i) return `M${q.x},${q.y}`;
    const p = st[i - 1], dx = q.x - p.x, dy = q.y - p.y, d = Math.min(Math.abs(dx), Math.abs(dy));
    // Bend once: the straight run first, then the diagonal into the station.
    const bx = q.x - Math.sign(dx) * d, by = q.y - Math.sign(dy) * d;
    return `L${bx},${by} L${q.x},${q.y}`;
  }).join(' ');
};
/** Every metro station on the map, in line order. */
export const metroStations = (W: number, H: number) => CITY.filter((c) => c.hasSubway).map((c) => stationAt(c.id, W, H));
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
  const L = Math.max(12, Math.hypot(q.x - p.x, q.y - p.y) * 0.45), oa = out(sa, L), ob = out(sb, L);
  return `M${p.x},${p.y} C${p.x + oa.x},${p.y + oa.y} ${q.x + ob.x},${q.y + ob.y} ${q.x},${q.y}`;
}

/** What keeps two neighbours apart, drawn across the gap between their plans: a canal, a rail cut or an expressway,
 *  with a no-crossing mark in the middle (decision 130). */
function BarrierArt({ a, b, kind, W, H }: { a: number; b: number; kind: Barrier; W: number; H: number }) {
  const pa = mapCentre(a, W, H), pb = mapCentre(b, W, H), box = planBox(a, W, H), k = mapScale(W, H);
  const across = Math.abs(pa.x - pb.x) > Math.abs(pa.y - pb.y); // side by side: the barrier runs north–south
  // Above and below: in the open gap between the upper district's name plate and the lower one's plan.
  const lk = labelScale(W, H), top = pa.y < pb.y ? pa : pb, bot = pa.y < pb.y ? pb : pa;
  const mx = (pa.x + pb.x) / 2, my = across ? (pa.y + pb.y) / 2 : (top.y + box.h / 2 + 22 * lk + bot.y - box.h / 2) / 2, len = (across ? box.h : box.w) * 0.92, wide = Math.max(6, 11 * k);
  const r = (x0: number, y0: number, w: number, h: number) => (across ? { x: mx + y0 - h / 2, y: my + x0 - w / 2, width: h, height: w } : { x: mx + x0 - w / 2, y: my + y0 - h / 2, width: w, height: h });
  const parts: React.ReactNode[] = [];
  if (kind === 'canal') {
    parts.push(<Rect key="b" {...r(0, 0, len, wide + 3)} rx={1.5} fill="#2a3440" />, <Rect key="w" {...r(0, 0, len, wide)} rx={1} fill="#1f5a80" />, <Rect key="s" {...r(0, -wide * 0.18, len * 0.94, wide * 0.12)} fill="#8fd0ff" opacity={0.35} />);
  } else if (kind === 'rail') {
    parts.push(<Rect key="b" {...r(0, 0, len, wide + 2)} rx={1} fill="#3b3631" />);
    for (let t = -len / 2 + 2; t < len / 2 - 1; t += 3.2) parts.push(<Rect key={'t' + t} {...r(t, 0, 1.1, wide)} fill="#6b5640" />);
    parts.push(<Rect key="r1" {...r(0, -wide * 0.24, len, 0.8)} fill="#c9ced6" />, <Rect key="r2" {...r(0, wide * 0.24, len, 0.8)} fill="#c9ced6" />);
  } else {
    parts.push(<Rect key="s" {...r(1.2, 1.6, len, wide + 2)} rx={1.5} fill="#000" opacity={0.45} />, <Rect key="b" {...r(0, 0, len, wide + 2)} rx={1.5} fill="#4a5260" />, <Rect key="a" {...r(0, 0, len, wide - 1)} fill="#2d3542" />);
    for (let t = -len / 2 + 2; t < len / 2 - 2; t += 5) parts.push(<Rect key={'c' + t} {...r(t + 1.2, 0, 2.4, 0.6)} fill="#ffc847" opacity={0.7} />);
  }
  return (
    <G>
      {parts}
      <Circle cx={mx} cy={my} r={5.2} fill="#10151c" stroke={T.coral} strokeWidth={1.3} />
      <Path d={`M${mx - 3},${my + 3}L${mx + 3},${my - 3}`} stroke={T.coral} strokeWidth={1.3} strokeLinecap="round" />
    </G>
  );
}

/** A district's name plate under its plan, with how it plays as a row of small glyphs (decision 130). `tone` colours
 *  the plate for "you are here" or "you start here". */
export function DistrictLabel({ id, W, H, tone, ink }: { id: number; W: number; H: number; tone?: string; ink?: string }) {
  const c = CITY[id], box = planBox(id, W, H), k = labelScale(W, H), tags = districtTags(c);
  return (
    <G>
    {/* How it plays: small glyphs in the plan's lower right corner, clear of the roads and the plate. */}
    {tags.length ? (
      <G transform={`translate(${box.w / 2 - 7 * k},${box.h / 2 - 7 * k}) scale(${k})`}>
        {tags.map((t, i) => <G key={t.icon} transform={`translate(${-i * 14},0)`}><Circle r={6.4} fill="#10151c" stroke="rgba(196,216,240,0.35)" strokeWidth={0.8} /><IconG e={t.icon} x={0} y={0} size={8.5} color={t.icon === 'shield' ? T.coral : T.ink} /></G>)}
      </G>
    ) : null}
    <G transform={`translate(0,${box.h / 2 + 11 * k}) scale(${k})`}>
      <Rect x={-52} y={-10} width={104} height={22} rx={11} fill="#000" opacity={0.3} />
      <Rect x={-52} y={-12} width={104} height={22} rx={4} fill={tone ? `${tone}26` : '#10151c'} stroke={tone ?? 'rgba(196,216,240,0.3)'} strokeWidth={tone ? 1.6 : 1} />
      <IconG e={c.icon} x={-40} y={-1} size={13} color={tone ?? T.cyan} />
      <SvgText fontFamily={sans} x={6} y={3.5} fontSize={c.name.length > 13 ? 10.5 : 11.5} fontWeight="800" fill={ink ?? T.ink} textAnchor="middle">{c.name}</SvgText>
    </G>
    </G>
  );
}

/** Everything under the labels: outskirts, river, roads, barriers, metro line and the district plans. */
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
      {ROADS.map(([a, b], i) => <Path key={'k' + i} d={roadPath(a, b, W, H)} stroke="#000" strokeOpacity={0.45} strokeWidth={13 * Math.min(1, mapScale(W, H))} fill="none" strokeLinecap="round" />)}
      {ROADS.map(([a, b], i) => <Path key={'a' + i} d={roadPath(a, b, W, H)} stroke="#2d3542" strokeWidth={10 * Math.min(1, mapScale(W, H))} fill="none" strokeLinecap="round" />)}
      {ROADS.map(([a, b], i) => <Path key={'c' + i} d={roadPath(a, b, W, H)} stroke="#ffc847" strokeOpacity={0.55} strokeWidth={0.9} strokeDasharray="4 4" fill="none" />)}
      {/* the metro line: one solid transit-map stroke with a dark casing, under the plans */}
      <Path d={metro} fill="none" stroke="#05070a" strokeOpacity={0.75} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={metro} fill="none" stroke={METRO} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" />
      {BARRIERS.map((x) => <BarrierArt key={`${x.a}-${x.b}`} a={x.a} b={x.b} kind={x.kind} W={W} H={H} />)}
      {CITY.map((c) => { const o = planAt(c.id, W, H), k = mapScale(W, H); return <G key={c.id} transform={`translate(${o.x},${o.y}) scale(${k})`}><Plan id={c.id} here={c.id === here} /></G>; })}
      {/* the line again over the plans, so you can follow it station to station */}
      <Path d={metro} fill="none" stroke="#05070a" strokeOpacity={0.55} strokeWidth={4.6} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={metro} fill="none" stroke={METRO} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      {/* stations on top of the plans: the same blue "M" sign as the metro entrances in the streets, so it reads as the metro */}
      {metroStations(W, H).map((p, i) => (
        <G key={'st' + i}>
          <Circle cx={p.x} cy={p.y} r={6.2} fill={METRO} stroke="#fff" strokeWidth={1.4} />
          <Path d={`M${p.x - 2.6},${p.y + 2.4}V${p.y - 2.4}L${p.x},${p.y + 0.6}L${p.x + 2.6},${p.y - 2.4}V${p.y + 2.4}`} stroke="#fff" strokeWidth={1.3} strokeLinejoin="round" strokeLinecap="round" fill="none" />
        </G>
      ))}
      <Rect width={W} height={H} fill="url(#vignette)" />
    </G>
  );
});
