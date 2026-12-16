// OSM JSON -> stylised dark city map SVG (data © OpenStreetMap contributors, ODbL).
const fs = require('fs');
const [S, N, Wl, E] = [53.532, 53.5688, 9.965, 10.015];
const W = 1360, H = 1680;
const X = (lon) => ((lon - Wl) / (E - Wl)) * W, Y = (lat) => ((N - lat) / (N - S)) * H;
const d = JSON.parse(fs.readFileSync('hh.json', 'utf8')).elements;
const pts = (g) => g.map((p) => `${X(p.lon).toFixed(1)},${Y(p.lat).toFixed(1)}`);
const line = (g) => 'M' + pts(g).join('L');
const poly = (g) => line(g) + 'Z';
// Join a relation's member ways into closed rings.
function rings(members, role) {
  let segs = members.filter((m) => m.type === 'way' && m.geometry && (m.role || 'outer') === role).map((m) => m.geometry.slice());
  const out = [], k = (p) => p.lat.toFixed(7) + ',' + p.lon.toFixed(7);
  while (segs.length) {
    let r = segs.shift();
    let guard = 0;
    while (k(r[0]) !== k(r[r.length - 1]) && guard++ < 5000) {
      const end = k(r[r.length - 1]);
      const i = segs.findIndex((s) => k(s[0]) === end || k(s[s.length - 1]) === end);
      if (i < 0) break;
      let s = segs.splice(i, 1)[0];
      if (k(s[0]) !== end) s = s.slice().reverse();
      r = r.concat(s.slice(1));
    }
    out.push(r);
  }
  return out;
}
const L = { water: [], green: [], greenDeep: [], ind: [], bld: [], bldHi: [], pier: [], rail: [], sub: [], roads: { foot: [], minor: [], mid: [], major: [] } };
for (const e of d) {
  const t = e.tags || {};
  if (e.type === 'relation') {
    const p = [...rings(e.members, 'outer'), ...rings(e.members, 'inner')].map(poly).join('');
    if (t.natural === 'water') L.water.push(p);
    else if (t.leisure === 'park') L.green.push(p);
    continue;
  }
  const g = e.geometry; if (!g || g.length < 2) continue;
  const closed = g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon;
  if (t.building) { (t.building === 'yes' || g.length < 8 ? L.bld : L.bldHi).push(poly(g)); continue; }
  if (t.natural === 'water' || (t.waterway && closed) || t.waterway === 'dock') { L.water.push(poly(g)); continue; }
  if (t.man_made === 'pier') { (closed ? L.pier : L.roads.minor).push(closed ? poly(g) : line(g)); continue; }
  if (/park|garden|cemetery|forest/.test(t.leisure || t.landuse || '') || t.natural === 'scrub') { if (closed) L.greenDeep.push(poly(g)); continue; }
  if (/grass|pitch|dog_park|grassland/.test(t.landuse || t.leisure || '')) { if (closed) L.green.push(poly(g)); continue; }
  if (/industrial|harbour|railway/.test(t.landuse || '')) { if (closed) L.ind.push(poly(g)); continue; }
  if (t.railway === 'rail' || t.railway === 'light_rail') { if (!t.tunnel) L.rail.push(line(g)); continue; }
  if (t.railway === 'subway') { if (!t.tunnel) L.sub.push(line(g)); continue; }
  const h = t.highway; if (!h || /proposed|construction|elevator|corridor|bus_stop/.test(h) || t.tunnel === 'yes' || t.indoor) continue;
  if (t.area === 'yes' && closed) { L.pier.push(poly(g)); continue; }
  const c = /primary|trunk|motorway/.test(h) ? 'major' : /secondary|tertiary/.test(h) ? 'mid' : /residential|unclassified|living|service|pedestrian|track/.test(h) ? 'minor' : 'foot';
  L.roads[c].push(line(g));
}
const P = (arr, attrs) => `<path d="${arr.join('')}" ${attrs}/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <radialGradient id="land" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#211943"/><stop offset="1" stop-color="#130d26"/></radialGradient>
  <linearGradient id="water" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#0c2a4a"/><stop offset="1" stop-color="#081a33"/></linearGradient>
  <radialGradient id="vig" cx="50%" cy="48%" r="72%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#05030c" stop-opacity="0.85"/></radialGradient>
  <filter id="glow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="soft"><feGaussianBlur stdDeviation="1.4"/></filter>
  <pattern id="grid" width="68" height="68" patternUnits="userSpaceOnUse"><path d="M68 0H0V68" fill="none" stroke="#a77bff" stroke-opacity="0.05" stroke-width="1"/></pattern>
</defs>
<rect width="${W}" height="${H}" fill="url(#land)"/>
${P(L.ind, 'fill="#1b1534"')}
${P(L.green, 'fill="#173228" fill-opacity="0.9"')}
${P(L.greenDeep, 'fill="#1a3a2c"')}
<g>${P(L.water, 'fill="#3d8bff" fill-opacity="0.35" fill-rule="evenodd" filter="url(#glow)"')}</g>
${P(L.water, 'fill="url(#water)" fill-rule="evenodd" stroke="#3c7dd8" stroke-opacity="0.55" stroke-width="1.6"')}
${P(L.pier, 'fill="#251d45" stroke="#3a2f66" stroke-width="1"')}
${P(L.roads.foot, 'fill="none" stroke="#3a2f63" stroke-opacity="0.55" stroke-width="1.1" stroke-linecap="round"')}
${P(L.bld, 'fill="#2b2250" stroke="#140e28" stroke-width="1"')}
${P(L.bldHi, 'fill="#34295f" stroke="#140e28" stroke-width="1"')}
${P(L.roads.minor, 'fill="none" stroke="#4a3d82" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"')}
${P(L.rail, 'fill="none" stroke="#7d6fb0" stroke-opacity="0.7" stroke-width="2.2" stroke-dasharray="10 6"')}
${P(L.sub, 'fill="none" stroke="#6f8cff" stroke-opacity="0.8" stroke-width="2.4" stroke-dasharray="4 6"')}
<g filter="url(#glow)" opacity="0.7">${P(L.roads.major, 'fill="none" stroke="#c158ff" stroke-width="12" stroke-linecap="round"')}${P(L.roads.mid, 'fill="none" stroke="#8a5cff" stroke-width="7" stroke-linecap="round"')}</g>
${P(L.roads.mid, 'fill="none" stroke="#7b66d6" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"')}
${P(L.roads.major, 'fill="none" stroke="#d9a6ff" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round"')}
<rect width="${W}" height="${H}" fill="url(#grid)"/>
<rect width="${W}" height="${H}" fill="url(#vig)"/>
</svg>`;
fs.writeFileSync('city.svg', svg);
console.log('svg bytes', svg.length);
