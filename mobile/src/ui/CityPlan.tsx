// The city map's artwork: each district drawn as a real top-down plan of its own grid (the streets,
// roofs, parks and fountains you actually walk), joined by the roads and metro you can take.
// Decision 92: built from the game's layout rather than a stock map, so what you read here is where you'll be.
// Decision 130: three to nine districts on a street map of up to 3×3 squares; the plans scale to fit, and neighbours
// with no road between them show what's in the way (a canal, a rail cut, an expressway).
import React, { memo } from 'react';
import { Circle, Defs, G, LinearGradient, Path, Pattern, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { BARRIERS, Barrier, CITY, EDGE, ROADS, districtTags } from '../../../src/survival/city';
import { CELL, labelScale, mapCentre, mapScale, metroStations, planAt, planBox, roadCurve } from './mapGeom';

export { CELL, gateAt, labelScale, mapCentre, mapScale, metroStations, planAt, planBox, planSize, stationAt } from './mapGeom';
import { IconG } from './Icon';
import { MAP_INK as K } from './mapInk';
import { sans, T } from './theme';

const ROOF = new Set('#HCOiclyz');
const hash = (x: number, y: number, k: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return h - Math.floor(h); };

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


/** One district, drawn from its rows as a dark plan: roofs, parks, water, metro and van bays in its neon colour. */
const Plan = memo(function Plan({ id, here }: { id: number; here: boolean }) {
  const d = CITY[id], rows = d.grid.rows, col = d.color;
  const W = rows[0].length * CELL, H = rows.length * CELL;
  const tiles: React.ReactNode[] = [], marks: React.ReactNode[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const t = row[x], X = x * CELL, Y = y * CELL, k = `${x},${y}`;
      if (t === '.' || t === 'G') continue; // street: the dark ground underneath
      if (ROOF.has(t) || t === 'W') {
        tiles.push(<Rect key={k} x={X + 0.3} y={Y + 0.3} width={CELL - 0.6} height={CELL - 0.6} rx={0.5} fill={K.roof} />);
        tiles.push(<Rect key={k + 'o'} x={X + 0.3} y={Y + 0.3} width={CELL - 0.6} height={CELL - 0.6} rx={0.5} fill={col} opacity={0.16 + hash(x, y, 3) * 0.12} />);
      } else if (t === 'P' || t === 'B') {
        tiles.push(<Rect key={k} x={X} y={Y} width={CELL} height={CELL} fill={K.park} opacity={0.12} />);
        if (hash(x, y, 5) < 0.4) tiles.push(<Circle key={k + 't'} cx={X + 1 + hash(x, y, 6) * 2} cy={Y + 1 + hash(x, y, 8) * 2} r={0.8} fill={K.park} opacity={0.5} />);
      } else if (t === 'F') {
        tiles.push(<Rect key={k} x={X} y={Y} width={CELL} height={CELL} fill={K.park} opacity={0.12} />);
        tiles.push(<Circle key={k + 'w'} cx={X + CELL / 2} cy={Y + CELL / 2} r={1.5} fill="none" stroke={K.fountain} strokeWidth={0.5} />);
      } else if (t === 'f') {
        tiles.push(<Rect key={k} x={X} y={Y + CELL / 2 - 0.3} width={CELL} height={0.6} fill={K.detail} opacity={0.7} />);
      } else {
        tiles.push(<Rect key={k} x={X} y={Y} width={CELL} height={CELL} fill={K.street} />);
        if (t === 'S') marks.push(<G key={k}><Circle cx={X + CELL / 2} cy={Y + CELL / 2} r={2.2} fill={K.metroCasing} stroke={K.metro} strokeWidth={0.7} /></G>);
        if (t === 'V') marks.push(<Rect key={k} x={X + 0.6} y={Y + 1.1} width={2.8} height={1.8} rx={0.4} fill="none" stroke={K.detail} strokeWidth={0.4} />);
      }
    }
  });
  return (
    <G>
      {/* the district's own ground and road network, dark */}
      <Rect x={-2} y={-2} width={W + 4} height={H + 4} rx={5} fill={K.block} />
      {/* lane markings down the middle of each street */}
      {rows.map((_, y) => ((y - EDGE) % 4 === 0 && y > 0 && y < rows.length - 1 ? <Rect key={'r' + y} x={0} y={y * CELL + CELL / 2 - 0.15} width={W} height={0.3} fill={K.detail} opacity={0.35} /> : null))}
      {rows[0].split('').map((_, x) => ((x - EDGE) % 4 === 0 && x > 0 && x < rows[0].length - 1 ? <Rect key={'c' + x} x={x * CELL + CELL / 2 - 0.15} y={0} width={0.3} height={H} fill={K.detail} opacity={0.35} /> : null))}
      {tiles}
      {marks}
      {/* the neon outline: a soft glow under a bright line; "you are here" adds a mint ring outside it */}
      <Rect x={-2} y={-2} width={W + 4} height={H + 4} rx={5} fill="none" stroke={col} strokeWidth={5} opacity={0.18} />
      <Rect x={-2} y={-2} width={W + 4} height={H + 4} rx={5} fill="none" stroke={col} strokeWidth={1.4} />
      {here ? <Rect x={-5} y={-5} width={W + 10} height={H + 10} rx={8} fill="none" stroke={K.here} strokeWidth={1.8} /> : null}
    </G>
  );
});

/** A curvy two-lane road from one district's gate to its neighbour's. */
export function roadPath(a: number, b: number, W: number, H: number) {
  const c = roadCurve(a, b, W, H);
  return c ? `M${c.p.x},${c.p.y} C${c.c1.x},${c.c1.y} ${c.c2.x},${c.c2.y} ${c.q.x},${c.q.y}` : '';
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
    parts.push(<Rect key="b" {...r(0, 0, len, wide + 3)} rx={1.5} fill={K.barrierBody} />, <Rect key="w" {...r(0, 0, len, wide)} rx={1} fill={K.water} opacity={0.45} />, <Rect key="s" {...r(0, -wide * 0.18, len * 0.94, wide * 0.12)} fill={K.fountain} opacity={0.35} />);
  } else if (kind === 'rail') {
    parts.push(<Rect key="b" {...r(0, 0, len, wide + 2)} rx={1} fill={K.barrierBody} />);
    for (let t = -len / 2 + 2; t < len / 2 - 1; t += 3.2) parts.push(<Rect key={'t' + t} {...r(t, 0, 1.1, wide)} fill={K.barrierLine} opacity={0.6} />);
    parts.push(<Rect key="r1" {...r(0, -wide * 0.24, len, 0.8)} fill={K.barrierLine} />, <Rect key="r2" {...r(0, wide * 0.24, len, 0.8)} fill={K.barrierLine} />);
  } else {
    parts.push(<Rect key="b" {...r(0, 0, len, wide + 2)} rx={1.5} fill={K.barrierBody} />, <Rect key="a" {...r(0, 0, len, wide - 1)} fill={K.shadow} opacity={0.8} />);
    for (let t = -len / 2 + 2; t < len / 2 - 2; t += 5) parts.push(<Rect key={'c' + t} {...r(t + 1.2, 0, 2.4, 0.6)} fill={K.roadLane} opacity={0.7} />);
  }
  return (
    <G>
      {parts}
      <Circle cx={mx} cy={my} r={5.2} fill={K.shadow} stroke={K.barrier} strokeWidth={1.3} />
      <Path d={`M${mx - 3},${my + 3}L${mx + 3},${my - 3}`} stroke={K.barrier} strokeWidth={1.3} strokeLinecap="round" />
    </G>
  );
}

/** Tags that get a glyph on the plan. "Crowded" (an eye) read as nothing on the map (owner, Dec 2026): it says so in words
 *  on the district's card instead. */
const MAP_TAGS = new Set(['blackout', 'bulb', 'shield', 'hide']);

/** A district's name plate under its plan, with how it plays as a row of small glyphs (decision 130). `tone` colours
 *  the plate for "you are here" or "you start here". */
export function DistrictLabel({ id, W, H, tone, ink }: { id: number; W: number; H: number; tone?: string; ink?: string }) {
  const c = CITY[id], box = planBox(id, W, H), k = labelScale(W, H), tags = districtTags(c).filter((t) => MAP_TAGS.has(t.icon));
  return (
    <G>
    {/* How it plays: small glyphs in the plan's lower right corner, clear of the roads and the plate. */}
    {tags.length ? (
      <G transform={`translate(${box.w / 2 - 7 * k},${box.h / 2 - 7 * k}) scale(${k})`}>
        {tags.map((t, i) => <G key={t.icon} transform={`translate(${-i * 14},0)`}><Circle r={6.4} fill={K.shadow} stroke={c.color} strokeOpacity={0.6} strokeWidth={0.8} /><IconG e={t.icon} x={0} y={0} size={8.5} color={t.icon === 'shield' ? T.danger : T.ink} /></G>)}
      </G>
    ) : null}
    <G transform={`translate(0,${box.h / 2 + 11 * k}) scale(${k})`}>
      <Rect x={-52} y={-12} width={104} height={22} rx={4} fill={K.shadow} opacity={0.85} />
      <Rect x={-52} y={-12} width={104} height={22} rx={4} fill={tone ?? c.color} opacity={0.14} stroke={tone ?? c.color} strokeWidth={tone ? 1.6 : 1} />
      <IconG e={c.icon} x={-40} y={-1} size={13} color={tone ?? c.color} />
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
          <Rect width={18} height={18} fill={K.ground} />
          <Rect x={2} y={2} width={14} height={14} rx={1} fill={K.block} />
        </Pattern>
        <LinearGradient id="vignette" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={K.ground} stopOpacity={0.55} />
          <Stop offset="0.25" stopColor={K.ground} stopOpacity={0} />
          <Stop offset="0.8" stopColor={K.ground} stopOpacity={0} />
          <Stop offset="1" stopColor={K.ground} stopOpacity={0.6} />
        </LinearGradient>
      </Defs>
      {/* the rest of the city: dim blocks you never go to */}
      <Rect width={W} height={H} fill="url(#blocks)" />
      {/* a river down the far edge */}
      <Path d={`M${W * 0.96},-10 C${W * 0.86},${H * 0.25} ${W * 1.02},${H * 0.55} ${W * 0.9},${H * 0.8} S${W * 0.92},${H} ${W * 0.95},${H + 10}`} stroke={K.water} strokeOpacity={0.22} strokeWidth={24} fill="none" />
      <Path d={`M${W * 0.96},-10 C${W * 0.86},${H * 0.25} ${W * 1.02},${H * 0.55} ${W * 0.9},${H * 0.8} S${W * 0.92},${H} ${W * 0.95},${H + 10}`} stroke={K.water} strokeOpacity={0.6} strokeWidth={1} fill="none" />
      {/* roads between districts: kerb, asphalt, centre line */}
      {ROADS.map(([a, b], i) => <Path key={'k' + i} d={roadPath(a, b, W, H)} stroke={K.kerb} strokeOpacity={0.6} strokeWidth={13 * Math.min(1, mapScale(W, H))} fill="none" strokeLinecap="round" />)}
      {ROADS.map(([a, b], i) => <Path key={'a' + i} d={roadPath(a, b, W, H)} stroke={K.road} strokeWidth={10 * Math.min(1, mapScale(W, H))} fill="none" strokeLinecap="round" />)}
      {ROADS.map(([a, b], i) => <Path key={'c' + i} d={roadPath(a, b, W, H)} stroke={K.roadLane} strokeOpacity={0.55} strokeWidth={0.9} strokeDasharray="4 4" fill="none" />)}
      {/* the metro line: one cyan transit-map stroke with a dark casing, under the plans */}
      <Path d={metro} fill="none" stroke={K.metroCasing} strokeOpacity={0.75} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={metro} fill="none" stroke={K.metro} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" />
      {BARRIERS.map((x) => <BarrierArt key={`${x.a}-${x.b}`} a={x.a} b={x.b} kind={x.kind} W={W} H={H} />)}
      {CITY.map((c) => { const o = planAt(c.id, W, H), k = mapScale(W, H); return <G key={c.id} transform={`translate(${o.x},${o.y}) scale(${k})`}><Plan id={c.id} here={c.id === here} /></G>; })}
      {/* the line again over the plans, so you can follow it station to station */}
      <Path d={metro} fill="none" stroke={K.metroCasing} strokeOpacity={0.55} strokeWidth={4.6} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={metro} fill="none" stroke={K.metro} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      {/* stations on top of the plans: the cyan "M" sign as the metro entrances in the streets, so it reads as the metro */}
      {metroStations(W, H).map((p, i) => (
        <G key={'st' + i}>
          <Circle cx={p.x} cy={p.y} r={6.2} fill={K.metroCasing} stroke={K.metro} strokeWidth={1.6} />
          <Path d={`M${p.x - 2.6},${p.y + 2.4}V${p.y - 2.4}L${p.x},${p.y + 0.6}L${p.x + 2.6},${p.y - 2.4}V${p.y + 2.4}`} stroke={K.metroSign} strokeWidth={1.3} strokeLinejoin="round" strokeLinecap="round" fill="none" />
        </G>
      ))}
      <Rect width={W} height={H} fill="url(#vignette)" />
    </G>
  );
});
