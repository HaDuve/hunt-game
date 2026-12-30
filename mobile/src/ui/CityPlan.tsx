// The city map's artwork: each district drawn as a real top-down plan of its own grid (the streets,
// roofs, parks and fountains you actually walk), joined by the roads and metro you can take.
// Decision 92: built from the game's layout rather than a stock map, so what you read here is where you'll be.
// Decision 130: three to nine districts on a street map of up to 3×3 squares; the plans scale to fit, and neighbours
// with no road between them show what's in the way (a canal, a rail cut, an expressway).
import React, { memo } from 'react';
import { Circle, Defs, G, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { BARRIERS, Barrier, CITY, EDGE, ROADS, districtTags } from '../../../src/survival/city';
import { CELL, labelScale, mapCentre, mapScale, metroLegs, metroStations, openGap, planAt, planBox, plateText, roadCurve, roadMid, spotAt } from './mapGeom';
import { HQ_SIZE } from '../../../src/survival/hq';
import { SCALE } from '../../../src/survival/world';

export { CELL, gateAt, labelScale, mapCentre, mapScale, metroStations, planAt, planBox, planSize, spotAt, stationAt } from './mapGeom';
import { IconG } from './Icon';
import { districtPaint, MAP_INK as K, signTint } from './mapInk';
import { DOLL, sans, T } from './theme';
import { YOU_TAG_H, youTagText, youTagWidth } from './youTag';

const ROOF = new Set('#HCOiclyzhoajue');
const hash = (x: number, y: number, k: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return h - Math.floor(h); };

/** The metro line through every station and back to the first, drawn like a transit map: straight runs and 45° bends only. */
export const metroPath = (W: number, H: number) => {
  const legs = metroLegs(W, H), line = (legs.length > 2 ? legs : legs.slice(0, 1)).flat();
  return line.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ') + (legs.length > 2 ? 'Z' : '');
};

/** The dollhouse look's district: a board-game tile seen from above, a little tilted. Pavement with streets cut in, roofs in the
 *  district's plaster colour with a sunlit back edge and a lit front wall, round trees. A few big paths, so it stays cheap. */
const ToyPlan = memo(function ToyPlan({ id, here }: { id: number; here: boolean }) {
  const d = CITY[id], rows = d.grid.rows, W = rows[0].length * CELL, H = rows.length * CELL, roof = (x: number, y: number) => ROOF.has(rows[y]?.[x] ?? '.') || rows[y]?.[x] === 'W';
  const p = { road: '', roofA: '', roofB: '', wall: '', win: '', lip: '', park: '', stall: '' }, dots: React.ReactNode[] = [];
  const sq = (x: number, y: number, h = CELL, dy = 0) => `M${x * CELL} ${(y * CELL + dy).toFixed(1)}h${CELL}v${h}h${-CELL}z`;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x];
      if (roof(x, y)) {
        const front = !roof(x, y + 1);
        // Neighbouring blocks take turns with two shades, so houses part from each other without outlines.
        if (((x >> 2) + (y >> 2)) % 2) p.roofA += sq(x, y, front ? CELL - 1.5 : CELL); else p.roofB += sq(x, y, front ? CELL - 1.5 : CELL);
        if (front) { p.wall += sq(x, y, 1.5, CELL - 1.5); if (hash(x, y, 4) < 0.5) p.win += `M${x * CELL + 1.4} ${y * CELL + CELL - 1.1}h1.3v0.8h-1.3z`; }
        if (!roof(x, y - 1)) p.lip += sq(x, y, 0.7);
      } else if (c === 'P' || c === 'B' || c === 'F') {
        p.park += sq(x, y);
        if (c === 'F') dots.push(<Circle key={`${x},${y}`} cx={x * CELL + 2} cy={y * CELL + 2} r={1.7} fill={K.water} stroke={K.rim} strokeWidth={0.5} />);
        else if (hash(x, y, 5) < 0.45) { const leaf = hash(x, y, 9) < 0.5 ? K.leafDark : K.leafLight; dots.push(<Circle key={`${x},${y}`} cx={x * CELL + 1 + hash(x, y, 6) * 2} cy={y * CELL + 1 + hash(x, y, 8) * 2} r={1.35} fill={leaf} />); }
      } else if (c === '.' || c === 'G') p.road += sq(x, y);
      else if (c === 'V') p.stall += sq(x, y);
    }
  });
  const P = districtPaint(d.color);
  return (
    <G>
      <Rect x={-3} y={-1} width={W + 6} height={H + 7} rx={5} fill={K.shadow} opacity={0.6} />
      <Rect x={-3} y={-3} width={W + 6} height={H + 7} rx={5} fill={P.side} />
      <Rect x={-3} y={-3} width={W + 6} height={H + 6} rx={5} fill={P.edge} />
      <Rect x={-0.8} y={-0.8} width={W + 1.6} height={H + 1.6} rx={2.5} fill={K.street} />
      <Path d={p.road} fill={K.road} /><Path d={p.park} fill={K.park} /><Path d={p.stall} fill={K.stall} />
      <Path d={p.roofA} fill={P.roofA} /><Path d={p.roofB} fill={P.roofB} />
      <Path d={p.lip} fill={P.wall} opacity={0.75} /><Path d={p.wall} fill={P.wall} /><Path d={p.win} fill={K.window} />
      {dots}
      {here ? <Rect x={-5.5} y={-5.5} width={W + 11} height={H + 12} rx={8} fill="none" stroke={K.here} strokeWidth={2.2} /> : null}
    </G>
  );
});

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

/** The middle of a barrier between two neighbours, where its no-crossing mark sits. Side by side: halfway between
 *  them. Above and below: in the open gap between the upper district's name plate and the lower one's plan. */
export function barrierMid(a: number, b: number, W: number, H: number) {
  const pa = mapCentre(a, W, H), pb = mapCentre(b, W, H);
  const across = Math.abs(pa.x - pb.x) > Math.abs(pa.y - pb.y);
  const gap = openGap(a, b, W, H);
  return { x: (pa.x + pb.x) / 2, y: across ? (pa.y + pb.y) / 2 : (gap.from + gap.to) / 2 };
}

/** What keeps two neighbours apart, drawn across the gap between their plans: a canal, a rail cut or an expressway,
 *  with a no-crossing mark in the middle (decision 130). */
function BarrierArt({ a, b, kind, W, H }: { a: number; b: number; kind: Barrier; W: number; H: number }) {
  const pa = mapCentre(a, W, H), pb = mapCentre(b, W, H), box = planBox(a, W, H), k = mapScale(W, H);
  const across = Math.abs(pa.x - pb.x) > Math.abs(pa.y - pb.y); // side by side: the barrier runs north–south
  // Above and below: in the open gap between the upper district's name plate and the lower one's plan.
  const { x: mx, y: my } = barrierMid(a, b, W, H), len = (across ? box.h : box.w) * 0.92, wide = Math.max(6, 11 * k);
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

/** Where each "how it plays" glyph sits, from the plan's centre (the plan's lower right corner, right to left). */
export const tagSpots = (id: number, W: number, H: number) => {
  const box = planBox(id, W, H), k = labelScale(W, H);
  return districtTags(CITY[id]).map((t, i) => ({ ...t, x: box.w / 2 - 7 * k - i * 14 * k, y: box.h / 2 - 7 * k, r: 6.4 * k }));
};
/** Where a district's name plate sits, from the plan's centre, and its size. */
export const plateAt = (id: number, W: number, H: number) => {
  const box = planBox(id, W, H), k = labelScale(W, H);
  return { x: 0, y: box.h / 2 + 10 * k, w: 104 * k, h: 22 * k };
};

/** "You" on a city map (QA, Dec 2026): a drop pin whose tip sits on the exact spot, a hex head with the hacker's visor
 *  in it, and lock-on brackets round the spot. The same mark for where a run starts (the deploy map) and where you are
 *  (the in-run map, and riding between districts); it replaced the glowing dot. Its words come from the card on hover. */
export function YouPin({ x, y, tone = T.amber, s = 1 }: { x: number; y: number; tone?: string; s?: number }) {
  const hex = (r: number, cy: number) => [0, 1, 2, 3, 4, 5].map((i) => { const a = Math.PI / 3 * i; return `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`; }).join('') + 'Z';
  return (
    <G transform={`translate(${x},${y}) scale(${s})`}>
      {/* lock-on brackets on the spot itself */}
      <Path d="M-7,-3.5V-7H-3.5M3.5,-7H7V-3.5M7,3.5V7H3.5M-3.5,7H-7V3.5" fill="none" stroke={tone} strokeWidth={1.4} />
      {/* the point down to the spot, with a dark rim so it reads over any plan */}
      <Path d="M-5.5,-12L0,-1.5L5.5,-12Z" fill={tone} stroke={K.shadow} strokeWidth={1.6} strokeLinejoin="round" />
      {/* the head: a soft halo, a dark rim, the hex, the visor */}
      <Path d={hex(13.5, -19)} fill={tone} opacity={0.22} />
      <Path d={hex(10.5, -19)} fill={tone} stroke={K.shadow} strokeWidth={2} strokeLinejoin="round" />
      <IconG e="hacker" x={0} y={-19} size={14} color={K.shadow} weight={2.2} />
    </G>
  );
}

/** How far your glow reaches on the in-run map, in map pixels. */
export const YOU_GLOW = 46;
/** The light you stand in on the in-run map (owner feedback: hard to find): the plan under it dims and an amber pool with a
 *  hot middle glows on top, so it stands out on an amber district too. Goes under the names and icons, so they stay readable.
 *  `dim` off on a trip, where the light passes over names and the route. */
export function YouGlow({ x, y, tone = T.amber, dim = true }: { x: number; y: number; tone?: string; dim?: boolean }) {
  return (
    <G>
      <Defs>
        <RadialGradient id="youGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={T.ink} stopOpacity={0.85} />
          <Stop offset="0.3" stopColor={tone} stopOpacity={0.75} />
          <Stop offset="0.65" stopColor={tone} stopOpacity={0.25} />
          <Stop offset="1" stopColor={tone} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="youDim" cx="50%" cy="50%" r="50%">
          <Stop offset="0.4" stopColor={K.shadow} stopOpacity={0.5} />
          <Stop offset="1" stopColor={K.shadow} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {dim ? <Circle cx={x} cy={y} r={YOU_GLOW} fill="url(#youDim)" /> : null}
      <Circle cx={x} cy={y} r={YOU_GLOW} fill="url(#youGlow)" />
    </G>
  );
}
/** You on the in-run map: the pin, with "You are here" on a tag in the same colour. `tag` is the tag's centre (`youTagAt`); null: the pin
 *  alone, on a map that shows something else first. */
export function YouHere({ x, y, tag, tone = T.amber }: { x: number; y: number; tag: { x: number; y: number } | null; tone?: string }) {
  const text = youTagText(), w = youTagWidth(text);
  return (
    <G>
      <YouPin x={x} y={y} tone={tone} />
      {tag ? <><Rect x={tag.x - w / 2} y={tag.y - YOU_TAG_H / 2} width={w} height={YOU_TAG_H} rx={YOU_TAG_H / 2} fill={tone} stroke={K.shadow} strokeWidth={1.6} />
      <SvgText fontFamily={sans} x={tag.x} y={tag.y + 3.7} fontSize={10.5} fontWeight="800" fill={K.shadow} textAnchor="middle">{text}</SvgText></> : null}
    </G>
  );
}

/** A district's name plate under its plan, with how it plays as a row of small glyphs (decision 130). `tone` colours
 *  the plate for "you are here" or "you start here". */
export function DistrictLabel({ id, W, H, tone, ink, scale = 1 }: { id: number; W: number; H: number; tone?: string; ink?: string; /** Screen pixels a map unit covers. */ scale?: number }) {
  const c = CITY[id], box = planBox(id, W, H), k = labelScale(W, H), tags = districtTags(c), say = plateText(c.name, k * scale);
  const plate = signTint(tone), iconInk = DOLL ? K.signInk : tone ?? c.color, nameInk = DOLL ? K.signInk : ink ?? T.ink;
  return (
    <G>
    {/* How it plays: small glyphs in the plan's lower right corner, clear of the roads and the plate. */}
    {tags.length ? (
      <G transform={`translate(${box.w / 2 - 7 * k},${box.h / 2 - 7 * k}) scale(${k})`}>
        {tags.map((t, i) => <G key={t.icon} transform={`translate(${-i * 14},0)`}><Circle r={6.4} fill={K.shadow} stroke={c.color} strokeOpacity={0.6} strokeWidth={0.8} /><IconG e={t.icon} x={0} y={0} size={8.5} color={t.icon === 'shield' ? T.danger : T.ink} /></G>)}
      </G>
    ) : null}
    <G transform={`translate(0,${box.h / 2 + 11 * k}) scale(${k})`}>
      {DOLL ? (
        // a little cream street sign
        <><Rect x={-52} y={-10} width={104} height={22} rx={8} fill={K.signInk} /><Rect x={-52} y={-12} width={104} height={22} rx={8} fill={plate} stroke={K.signInk} strokeWidth={1.4} /></>
      ) : (
        <>
          <Rect x={-52} y={-12} width={104} height={22} rx={4} fill={K.shadow} opacity={0.85} />
          <Rect x={-52} y={-12} width={104} height={22} rx={4} fill={tone ?? c.color} opacity={0.14} stroke={tone ?? c.color} strokeWidth={tone ? 1.6 : 1} />
        </>
      )}
      {say.icon ? <IconG e={c.icon} x={-40} y={-1} size={13} color={iconInk} /> : null}
      <SvgText fontFamily={sans} x={say.x} y={say.size * 0.36 - 0.64} fontSize={say.size} fontWeight="800" fill={nameInk} textAnchor="middle">{c.name}</SvgText>
    </G>
    </G>
  );
}

/** A speedhunt on the map: a striped barrier across every road, and a bar over every metro sign. */
export const ShutArt = memo(function ShutArt({ W, H }: { W: number; H: number }) {
  const k = Math.max(1.1, 1.4 * Math.min(1, mapScale(W, H)));
  return (
    <G>
      {ROADS.map(([a, b]) => { const m = roadMid(a, b, W, H); return m ? (
        <G key={`${a}-${b}`} transform={`translate(${m.x},${m.y}) rotate(${m.deg}) scale(${k})`}>
          <Rect x={-3.6} y={-10} width={7.2} height={20} rx={2} fill={K.shadow} />
          <Rect x={-2.4} y={-8.8} width={4.8} height={17.6} rx={1} fill={T.ink} />
          {[-6.6, -2.2, 2.2, 6.6].map((y) => <Path key={y} d={`M-2.4,${y + 1.1}V${y - 1.1}L2.4,${y - 2.2}V${y}Z`} fill={T.danger} />)}
        </G>
      ) : null; })}
      {metroStations(W, H).map((p, i) => <G key={'x' + i}><Path d={`M${p.x - 6},${p.y + 6}L${p.x + 6},${p.y - 6}`} stroke={K.shadow} strokeWidth={5} strokeLinecap="round" /><Path d={`M${p.x - 6},${p.y + 6}L${p.x + 6},${p.y - 6}`} stroke={T.danger} strokeWidth={2.6} strokeLinecap="round" /></G>)}
    </G>
  );
});

/** Where the hunters' HQ stands on a map, or null in a run without one, and how large its sign is. */
export function hqOnMap(id: number, W: number, H: number): { x: number; y: number; r: number } | null {
  const c = CITY[id].hq;
  return c ? { ...spotAt(id, { x: (c.x + HQ_SIZE / 2) * SCALE, y: (c.y + HQ_SIZE / 2) * SCALE }, W, H), r: Math.max(7, 8.5 * Math.min(1, mapScale(W, H))) } : null;
}
/** The hunters' HQ on a city map: its tower in their red. */
export const HqArt = memo(function HqArt({ W, H }: { W: number; H: number }) {
  return (
    <G>
      {CITY.map((c) => { const p = hqOnMap(c.id, W, H); return p ? (
        <G key={c.id} transform={`translate(${p.x},${p.y})`}>
          <Rect x={-p.r - 2} y={-p.r - 2} width={2 * p.r + 4} height={2 * p.r + 4} rx={4} fill={K.shadow} />
          <Rect x={-p.r} y={-p.r} width={2 * p.r} height={2 * p.r} rx={3} fill={K.block} stroke={T.danger} strokeWidth={1.6} />
          <IconG e="🏢" x={0} y={0} size={p.r * 1.5} color={T.ink} weight={2.2} />
        </G>
      ) : null; })}
    </G>
  );
});
/** How strongly the metro line is drawn. */
const METRO_QUIET = 0.45;
/** Everything under the labels: outskirts, river, roads, barriers, metro line and the district plans. */
export const CityArt = memo(function CityArt({ W, H, here, metro, l = 0, t = 0, r = 0, b = 0 }: { W: number; H: number; here: number; metro: string; /** More city past each edge of the map, in map units. */ l?: number; t?: number; r?: number; b?: number }) {
  const all = { x: -l, y: -t, width: W + l + r, height: H + t + b };
  const river = `M${W * 0.96},${-10 - t} L${W * 0.96},-10 C${W * 0.86},${H * 0.25} ${W * 1.02},${H * 0.55} ${W * 0.9},${H * 0.8} S${W * 0.92},${H} ${W * 0.95},${H + 10} L${W * 0.95},${H + 10 + b}`;
  return (
    <G>
      <Defs>
        <Pattern id="blocks" width={18} height={18} patternUnits="userSpaceOnUse">
          <Rect width={18} height={18} fill={K.ground} />
          <Rect x={2} y={2} width={14} height={14} rx={DOLL ? 4 : 1} fill={K.block} />
        </Pattern>
        <LinearGradient id="vignette" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={K.ground} stopOpacity={0.55} />
          <Stop offset="0.25" stopColor={K.ground} stopOpacity={0} />
          <Stop offset="0.8" stopColor={K.ground} stopOpacity={0} />
          <Stop offset="1" stopColor={K.ground} stopOpacity={0.6} />
        </LinearGradient>
      </Defs>
      {/* the rest of the city: dim blocks you never go to */}
      <Rect {...all} fill="url(#blocks)" />
      {/* a river down the far edge */}
      <Path d={river} stroke={K.water} strokeOpacity={0.22} strokeWidth={24} fill="none" />
      <Path d={river} stroke={K.water} strokeOpacity={0.6} strokeWidth={1} fill="none" />
      {/* roads between districts: kerb, asphalt, centre line */}
      {ROADS.map(([a, b], i) => <Path key={'k' + i} d={roadPath(a, b, W, H)} stroke={K.kerb} strokeOpacity={0.6} strokeWidth={13 * Math.min(1, mapScale(W, H))} fill="none" strokeLinecap="round" />)}
      {ROADS.map(([a, b], i) => <Path key={'a' + i} d={roadPath(a, b, W, H)} stroke={K.road} strokeWidth={10 * Math.min(1, mapScale(W, H))} fill="none" strokeLinecap="round" />)}
      {ROADS.map(([a, b], i) => <Path key={'c' + i} d={roadPath(a, b, W, H)} stroke={K.roadLane} strokeOpacity={0.55} strokeWidth={0.9} strokeDasharray="4 4" fill="none" />)}
      {/* the metro line: one pale transit-map stroke with a dark casing, under the plans; quiet, so your own route is the loud line */}
      <Path d={metro} fill="none" stroke={K.metroCasing} strokeOpacity={0.75} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={metro} fill="none" stroke={K.metro} strokeOpacity={METRO_QUIET} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" />
      {BARRIERS.map((x) => <BarrierArt key={`${x.a}-${x.b}`} a={x.a} b={x.b} kind={x.kind} W={W} H={H} />)}
      {CITY.map((c) => { const o = planAt(c.id, W, H), k = mapScale(W, H); return <G key={c.id} transform={`translate(${o.x},${o.y}) scale(${k})`}>{DOLL ? <ToyPlan id={c.id} here={c.id === here} /> : <Plan id={c.id} here={c.id === here} />}</G>; })}
      {/* the line again over the plans, so you can follow it station to station */}
      <Path d={metro} fill="none" stroke={K.metroCasing} strokeOpacity={0.55} strokeWidth={4.6} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={metro} fill="none" stroke={K.metro} strokeOpacity={METRO_QUIET} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      {/* stations on top of the plans: the "M" sign as the metro entrances in the streets, so it reads as the metro */}
      {metroStations(W, H).map((p, i) => (
        <G key={'st' + i}>
          <Circle cx={p.x} cy={p.y} r={6.2} fill={K.metroCasing} stroke={K.metro} strokeWidth={1.6} />
          <Path d={`M${p.x - 2.6},${p.y + 2.4}V${p.y - 2.4}L${p.x},${p.y + 0.6}L${p.x + 2.6},${p.y - 2.4}V${p.y + 2.4}`} stroke={K.metroSign} strokeWidth={1.3} strokeLinejoin="round" strokeLinecap="round" fill="none" />
        </G>
      ))}
      <HqArt W={W} H={H} />
      <Rect {...all} fill="url(#vignette)" />
    </G>
  );
});
