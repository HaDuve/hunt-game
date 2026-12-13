// Survival PoC UI: isometric city view, Sims-inspired HUD, radial menu and city map.
// Rules live in ./sim, drawing in ./render.
import './survival.css';
import { CITY, ROADS } from './city';
import { Pos, SCALE, dist } from './world';
import {
  CLUES, LETHAL, MIN_PER_SEC, MOOD_ICON, SURVIVE_DAYS, TRAVEL_MIN, VERB_LABEL,
  Action, Need, NpcVerb, SimState, SpotOption,
  cancel, clock, cluesIn, exitOpen, grid, hour, mood, newSim, npcVerbs, queue, spotsNear, tick,
} from './sim';
import { Bubble, View, drawWorld, resetAnims, tileToCell, toCell, toScreen } from './render';

const LOOK = { worker: ['💼', 'Office worker'], cleaner: ['🧹', 'Street cleaner'], visitor: ['📷', 'Tourist'], local: ['🛍️', 'Local'], hacker: ['🕶️', 'Hacker (stands out!)'] } as const;
const VERB_ICON: Record<string, string> = {
  chat: '💬', food: '🍔', water: '💧', couch: '🛋️', copy: '🪞', lift: '🚗',
  drink: '⛲', search: '🗑️', sleep: '💤', pickup: '🧩', leave: '🚪', go: '🧭', walk: '👣',
};
const SPOT_TITLE: Record<string, string> = { fountain: '⛲ Fountain', bin: '🗑️ Bin', bench: '🪑 Bench', park: '🌳 Park', clue: '🧩 Clue', exit: '🚪 Exit', gate: '🛣️ Road out', subway: '🚇 Subway', van: '🚚 Delivery van' };

let s: SimState = newSim();
let speed = 0;
let started = false;
let zoom = 0;
let mapOpen = false;
type MenuItem = { icon: string; label: string; run: () => void; keepOpen?: boolean };
let menu: { at: () => Pos; title: string; sub?: string; items: MenuItem[] } | null = null;
/** Start heading to what you tapped while you pick an option. */
function approach(to: Pos) { queue(s, { kind: 'walk', to: grid(s).nearestWalkable(to) }); if (speed === 0) speed = 1; }

const app = document.getElementById('app')!;
app.innerHTML = `
<div class="game" id="board">
  <canvas id="view"></canvas>
  <header class="top">
    <div class="glass clock"><span id="sun">☀️</span><div><b id="clock"></b><small id="day"></small></div></div>
    <div class="glass place" id="place"></div>
    <div class="glass speeds" id="speeds"></div>
  </header>
  <div class="status">
    <div class="glass chip" id="wanted"></div>
    <div class="glass chip" id="clues"></div>
  </div>
  <div id="toasts" class="toasts"></div>
  <footer class="dock glass" id="dock">
    <div class="sheet" id="sheet"></div>
    <div class="doing" id="doing"></div>
    <div class="dockrow">
      <div class="me" id="me"></div>
      <div class="needs" id="needs"></div>
      <div class="tools">
        <button class="tool" id="mapbtn" title="City map">🗺️</button>
        <button class="tool" id="logbtn" title="What happened">📜<i id="unread"></i></button>
        <button class="tool" id="zoombtn" title="Zoom">🔍</button>
      </div>
    </div>
  </footer>
  <div id="citymap" class="citymap"></div>
  <div id="log" class="log"></div>
</div>
<div id="cover" class="cover"></div>`;
const $ = (id: string) => document.getElementById(id)!;
const board = $('board'), canvas = $('view') as HTMLCanvasElement, ctx = canvas.getContext('2d')!;

const view: View = { w: 1, h: 1, tw: 64, cam: { x: 0, y: 0 }, cy: 0, top: 0, bottom: 1 };
function fit() {
  const r = board.getBoundingClientRect();
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view.w = r.width;
  view.h = r.height;
}
addEventListener('resize', fit);
const ZOOMS = [1.4, 0.85, 1.8];
const tw = () => Math.max(46, Math.min(96, view.w / 6.2)) * ZOOMS[zoom % ZOOMS.length];

// ---------- HUD ----------
function renderHud() {
  const h = hour(s.t);
  $('sun').textContent = h >= 21 || h < 6 ? '🌙' : h >= 18 ? '🌆' : h < 8 ? '🌅' : '☀️';
  const [day, time] = clock(s.t).split(' · ');
  $('clock').textContent = time;
  $('day').textContent = `${day} of ${SURVIVE_DAYS}${exitOpen(s) ? ' · exit open' : ''}`;
  const d = CITY[s.d];
  $('place').innerHTML = s.travel
    ? `<span>${{ walk: '🚶', lift: '🚗', subway: '🚇', van: '🚚' }[s.travel.mode]}</span><div><b>On the move</b><small>to ${CITY[s.travel.to].name}</small></div>`
    : `<span>${d.icon}</span><div><b>${d.name}</b><small>${d.blurb}</small></div>`;
  $('wanted').innerHTML = `<span class="stars">${[0, 1, 2].map((i) => `<i class="${i < s.wanted ? 'on' : ''}">★</i>`).join('')}</span>${s.wanted ? 'Wanted' : 'Unknown'}`;
  $('clues').innerHTML = `🧩 <b>${s.runner.clues}</b>/${CLUES}${s.runner.clues >= CLUES ? ` · exit in ${CITY[s.exit.d].name}` : ''}`;
  const sp = $('speeds');
  if (!sp.childElementCount)
    ['❚❚', '▶', '▶▶', '▶▶▶'].forEach((label, i) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = (e) => { e.stopPropagation(); speed = i; };
      sp.appendChild(b);
    });
  Array.from(sp.children).forEach((b, i) => b.classList.toggle('on', speed === i));

  const r = s.runner;
  const bar = (n: Need, icon: string, name: string) => {
    const v = Math.max(0, r.needs[n]);
    const since = r.emptySince[n];
    const hue = Math.round((v / 100) * 120);
    const left = since !== null ? Math.max(0, LETHAL[n] - (s.t - since)) : 0;
    return `<div class="need${since !== null ? ' empty' : ''}"><span class="ni">${icon}</span><div class="nb"><div class="nl">${name}<em>${since !== null ? `${Math.floor(left / 60)}h${String(Math.floor(left % 60)).padStart(2, '0')} left` : ''}</em></div><div class="bar"><div style="width:${since !== null ? 100 : v}%;background:${since !== null ? '#ff3b3b' : `hsl(${hue} 70% 50%)`}"></div></div></div></div>`;
  };
  $('needs').innerHTML = bar('thirst', '💧', 'Thirst') + bar('hunger', '🍔', 'Hunger') + bar('energy', '😴', 'Energy');
  $('me').innerHTML = `<div class="avatar ${r.look}">${LOOK[r.look][0]}</div><small>${LOOK[r.look][1]}</small>`;

  // What you're doing right now (tap ✕ to stop).
  const a = r.queue[0];
  const doing = $('doing');
  const sig = JSON.stringify([a, !!r.sleep, !!s.travel, a ? '' : hint()]);
  if (doing.dataset.sig !== sig) {
    doing.dataset.sig = sig;
    doing.innerHTML = '';
    const label = s.travel ? `Travelling to ${CITY[s.travel.to].name}`
      : r.sleep ? (r.sleep.quality === 'couch' ? 'Sleeping on a couch' : 'Sleeping rough')
      : !a ? hint()
      : a.kind === 'walk' ? 'Walking' : a.kind === 'npc' ? `${VERB_LABEL[a.verb]} (${s.npcs[a.npc]?.role ?? ''})` : (a as SpotOption).label ?? VERB_LABEL[a.verb];
    const icon = s.travel ? '🧭' : r.sleep ? '💤' : !a ? '👆' : a.kind === 'walk' ? '👣' : VERB_ICON[a.verb];
    doing.innerHTML = `<span class="di">${icon}</span><span class="dl">${label}</span>`;
    doing.classList.toggle('idle', !a && !r.sleep && !s.travel);
    if ((a || r.sleep) && !s.travel) {
      const b = document.createElement('button');
      b.textContent = '✕';
      b.title = 'Stop';
      b.onclick = (e) => { e.stopPropagation(); cancel(s, 0); };
      doing.appendChild(b);
    }
  }
}

/** One short tip for what matters most right now. */
function hint(): string {
  const r = s.runner;
  if (r.look === 'hacker') return 'You stand out! Tap a person → 🪞 Copy look';
  if (r.needs.thirst < 30) return 'Thirsty: find a ⛲ fountain or ask someone for water';
  if (r.needs.hunger < 30) return 'Hungry: ask someone for food or search a 🗑️ bin';
  const h = hour(s.t);
  if ((h >= 21 || h < 6) && r.needs.energy < 60) return 'Late: sleep on a 🪑 bench or ask a 🙂 person for a couch';
  if (r.clues < CLUES && cluesIn(s, s.d)) return 'A 🧩 clue is rumoured inside the yellow circle';
  if (r.clues < CLUES) return 'No clues here. Open 🗺️ to see where they are rumoured';
  if (s.exit.d !== s.d) return `Head to ${CITY[s.exit.d].name}: the exit is there`;
  return exitOpen(s) ? 'The 🚪 exit is open. Go!' : `Hold out until day ${SURVIVE_DAYS + 1}, then take the 🚪 exit`;
}

// ---------- toasts and bubbles ----------
const seenToast = new WeakSet<object>();
let bubbles: Bubble[] = [];
function renderToasts(now: number) {
  const box = $('toasts');
  for (const t of s.toasts) {
    if (seenToast.has(t)) continue;
    seenToast.add(t);
    if (t.who && t.say) bubbles.push({ who: t.who, say: t.say, until: now + 3200 });
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = t.text;
    box.prepend(el);
    setTimeout(() => el.classList.add('out'), 3600);
    setTimeout(() => el.remove(), 4000);
    while (box.childElementCount > 2) box.lastElementChild!.remove();
    if (!logOpen) unread++;
  }
  bubbles = bubbles.filter((b) => b.until > now);
}

// ---------- choice sheet (docked above your needs, never over the map) ----------
let sheetFor: unknown = null;
function renderSheet() {
  const sh = $('sheet');
  $('dock').classList.toggle('choosing', !!menu);
  if (!menu) { sheetFor = null; return; }
  if (sheetFor === menu) return;
  sheetFor = menu;
  const m = menu;
  sh.innerHTML = `<div class="sh"><div><b>${m.title}</b>${m.sub ? `<small>${m.sub}</small>` : ''}</div><button class="x" title="Close">✕</button></div><div class="opts"></div>`;
  (sh.querySelector('.x') as HTMLElement).onclick = (e) => { e.stopPropagation(); menu = null; };
  const opts = sh.querySelector('.opts')!;
  m.items.forEach((it, i) => {
    const b = document.createElement('button');
    b.innerHTML = `<span>${it.icon}</span><em>${it.label}</em>`;
    b.style.animationDelay = `${i * 30}ms`;
    b.onclick = (e) => {
      e.stopPropagation();
      it.run();
      if (!it.keepOpen) { menu = null; if (speed === 0) speed = 1; }
    };
    opts.appendChild(b);
  });
}

// ---------- event log ----------
let logOpen = false;
let unread = 0;
function renderLog() {
  const l = $('log');
  l.classList.toggle('open', logOpen);
  const u = $('unread');
  u.textContent = unread ? String(Math.min(9, unread)) : '';
  u.style.display = unread ? 'grid' : 'none';
  if (!logOpen) { l.dataset.sig = ''; return; }
  const sig = String(s.toasts.length) + (s.toasts[s.toasts.length - 1]?.t ?? '');
  if (l.dataset.sig === sig) return;
  l.dataset.sig = sig;
  l.innerHTML = `<div class="logcard"><div class="maphead"><b>📜 What happened</b><button id="logclose">✕</button></div><ol>${s.toasts.slice().reverse()
    .map((t) => `<li><time>${clock(t.t).split(' · ')[1]}</time>${t.text}</li>`).join('') || '<li>Nothing yet.</li>'}</ol></div>`;
  (l.querySelector('#logclose') as HTMLElement).onclick = (e) => { e.stopPropagation(); logOpen = false; };
}
$('logbtn').onclick = (e) => { e.stopPropagation(); logOpen = !logOpen; unread = 0; mapOpen = false; };
$('log').onclick = (e) => { e.stopPropagation(); logOpen = false; };

// ---------- city map ----------
function renderMap() {
  const m = $('citymap');
  m.classList.toggle('open', mapOpen || !!s.travel);
  if (!(mapOpen || s.travel)) { m.dataset.sig = ''; return; }
  const tr = s.travel;
  const sig = JSON.stringify([s.d, tr?.to, s.runner.clues, s.clues.length, mapOpen, Math.floor(s.t)]);
  if (m.dataset.sig === sig) return;
  m.dataset.sig = sig;
  const W = 340, H = 420;
  const P = (id: number) => ({ x: CITY[id].map.x * W, y: CITY[id].map.y * H });
  const roads = ROADS.map(([a, b]) => `<line x1="${P(a).x}" y1="${P(a).y}" x2="${P(b).x}" y2="${P(b).y}" class="road"/>`).join('');
  const subwayIds = CITY.filter((c) => c.hasSubway).map((c) => c.id);
  const metro = subwayIds.map((id, i) => (i ? `L${P(id).x + 8},${P(id).y + 8}` : `M${P(id).x + 8},${P(id).y + 8}`)).join(' ');
  let dot = '';
  if (tr) {
    const f = Math.min(1, (s.t - tr.depart) / (tr.arrive - tr.depart));
    const a = P(tr.from), b = P(tr.to);
    dot = `<circle class="me" cx="${a.x + (b.x - a.x) * f}" cy="${a.y + (b.y - a.y) * f}" r="9"/>`;
  }
  const nodes = CITY.map((c) => {
    const p = P(c.id);
    const here = !tr && c.id === s.d;
    const rum = cluesIn(s, c.id);
    const isExit = s.runner.clues >= CLUES && s.exit.d === c.id;
    return `<g class="node${here ? ' here' : ''}" transform="translate(${p.x},${p.y})">
      <rect x="-58" y="-34" width="116" height="68" rx="18"/>
      <text class="ic" y="-6">${c.icon}</text>
      <text class="nm" y="20">${c.name}</text>
      ${rum ? `<g transform="translate(50,-30)"><circle r="12" class="rum"/><text class="rt" y="1">🧩</text></g>` : ''}
      ${isExit ? `<g transform="translate(-50,-30)"><circle r="12" class="ex"/><text class="rt" y="1">🚪</text></g>` : ''}
      ${c.hasSubway ? `<g transform="translate(46,26)"><circle r="9" class="mt"/><text class="mtt" y="1">M</text></g>` : ''}
      ${c.hasVans ? `<text class="vn" x="-46" y="30">🚚</text>` : ''}
      ${here ? '<circle class="me" r="7" cx="0" cy="40"/>' : ''}
    </g>`;
  }).join('');
  m.innerHTML = `<div class="mapcard">
    <div class="maphead"><b>${tr ? `${{ walk: '🚶 Walking', lift: '🚗 Riding', subway: '🚇 Riding the metro', van: '🚚 Hiding in a van' }[tr.mode]} to ${CITY[tr.to].name}` : '🗺️ City map'}</b>
      ${tr ? `<small>Arriving in ${Math.max(0, Math.ceil(tr.arrive - s.t))} min</small>` : '<button id="mapclose">✕</button>'}</div>
    <svg viewBox="0 0 ${W} ${H}">${roads}<path d="${metro}" class="metro"/>${nodes}${dot}</svg>
    <div class="legend"><span><i class="lr"></i>Road: walk ${TRAVEL_MIN.walk} min</span><span><i class="lm"></i>Metro: fare-dodge ${TRAVEL_MIN.subway} min</span><span>🚗 Ask locals for a lift · 🚚 vans go anywhere</span><span>🧩 rumoured clue · 🚪 exit</span></div>
  </div>`;
  const close = m.querySelector('#mapclose') as HTMLElement | null;
  if (close) close.onclick = (e) => { e.stopPropagation(); mapOpen = false; renderMap(); };
}
$('mapbtn').onclick = (e) => { e.stopPropagation(); mapOpen = !mapOpen; logOpen = false; renderMap(); };
$('zoombtn').onclick = (e) => { e.stopPropagation(); zoom = (zoom + 1) % ZOOMS.length; };
$('citymap').onclick = (e) => { e.stopPropagation(); if (!s.travel) { mapOpen = false; renderMap(); } };

// ---------- input ----------
function npcMenu(id: number) {
  const n = s.npcs[id];
  const m = mood(s, n);
  const verbs = npcVerbs(s, n);
  approach(n.pos);
  menu = {
    at: () => s.npcs[id].pos,
    title: `${MOOD_ICON[m]} ${LOOK[n.role][1]}`,
    sub: `${m[0].toUpperCase()}${m.slice(1)}${n.affinity ? ` · ${'♥'.repeat(Math.min(3, n.affinity))}` : ''}`,
    items: verbs.map((verb: NpcVerb) => verb === 'lift'
      ? { icon: VERB_ICON.lift, label: VERB_LABEL.lift, keepOpen: true, run: () => liftMenu(id) }
      : { icon: VERB_ICON[verb], label: VERB_LABEL[verb], run: () => queue(s, { kind: 'npc', npc: id, verb }) }),
  };
}
function liftMenu(id: number) {
  const n = s.npcs[id];
  menu = {
    at: () => s.npcs[id].pos, title: '🚗 Where to?', sub: `${TRAVEL_MIN.lift} min ride`,
    items: CITY.filter((c) => c.id !== s.d).map((c) => ({ icon: c.icon, label: c.name, run: () => queue(s, { kind: 'npc', npc: id, verb: 'lift', dest: c.id }) })),
  };
}
board.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('button, header, footer, .status, .citymap, .log')) return;
  if (s.result || s.travel || !started) return;
  menu = null;
  const r = board.getBoundingClientRect();
  const sx = e.clientX - r.left, sy = e.clientY - r.top;
  const g = grid(s);
  const vis = g.fov(s.runner.pos);
  // People first: tap near their body on screen.
  const scale = view.tw / 64;
  const hit = s.npcs
    .filter((n) => vis.has(g.key(n.pos)))
    .map((n) => { const c = tileToCell(n.pos), p = toScreen(view, c.x, c.y); return { n, d: Math.hypot(p.x - sx, p.y - 14 * scale - sy) }; })
    .filter((x) => x.d < 22 * scale)
    .sort((a, b) => a.d - b.d)[0];
  if (hit) { npcMenu(hit.n.id); return; }
  const c = toCell(view, sx, sy);
  const p = { x: Math.floor(c.x * SCALE), y: Math.floor(c.y * SCALE) };
  if (!g.inBounds(p)) return;
  const sp = spotsNear(s, p);
  if (sp.length) {
    const at = sp[0].at;
    approach(at);
    menu = {
      at: () => at,
      title: SPOT_TITLE[sp[0].spot],
      items: [
        ...sp.map((x) => ({ icon: x.label ? x.label.split(' ')[0] : VERB_ICON[x.verb], label: x.label ? x.label.split(' ').slice(1).join(' ') : VERB_LABEL[x.verb], run: () => queue(s, { kind: 'spot', ...x } as Action) })),
        ...(g.walkable(p) ? [{ icon: '👣', label: 'Walk here', run: () => queue(s, { kind: 'walk', to: p }) }] : []),
      ],
    };
    return;
  }
  if (g.walkable(p)) {
    queue(s, { kind: 'walk', to: p });
    if (speed === 0) speed = 1;
  }
});

// ---------- cover screens ----------
let coverKey = '';
function renderCover() {
  const c = $('cover');
  const want = !started ? 'title' : s.result ? 'result' : 'none';
  if (want === coverKey) return;
  coverKey = want;
  const show = (html: string, label: string, go: () => void) => {
    c.style.display = 'flex';
    c.innerHTML = `<div class="card">${html}</div>`;
    const b = document.createElement('button');
    b.className = 'cta';
    b.textContent = label;
    b.onclick = () => { go(); c.style.display = 'none'; };
    c.querySelector('.card')!.appendChild(b);
  };
  if (!started)
    return show(`<div class="logo">SURVIVE<br><span>THE CITY</span></div>
      <p class="lead">You hacked the corp. Now their hunters are on every street.</p>
      <ul class="rules">
        <li><b>🗓️ Survive ${SURVIVE_DAYS} days</b>, collect ${CLUES} 🧩 clues across the city, then reach the 🚪 exit.</li>
        <li><b>💧🍔😴 Keep your needs up</b> with fountains, bins, benches and kind strangers.</li>
        <li><b>🪞 Blend in.</b> Copy someone's look so hunters only notice you up close. Odd behaviour gives you away.</li>
        <li><b>🗺️ Move between districts</b> on foot, by metro, by lift or hidden in a van. Hunters follow if they see you go.</li>
      </ul>
      <p class="hint">Tap the street to walk. Tap people and things for options.</p>`,
      'Start', () => { started = true; speed = 1; });
  if (s.result)
    return show(`<div class="logo ${s.result.kind}">${s.result.kind === 'win' ? 'ESCAPED' : 'GAME OVER'}</div>
      <p class="lead">${s.result.text}</p><p class="hint">${clock(s.t)} · ${s.runner.clues}/${CLUES} clues</p>`,
      'New run', () => { s = newSim(); speed = 1; resetAnims(); bubbles = []; menu = null; mapOpen = false; });
  c.style.display = 'none';
}

// ---------- loop ----------
function render(now: number, dtMs: number) {
  view.tw = tw();
  // Keep you centred in the band between the top HUD and the dock.
  const br = board.getBoundingClientRect();
  view.top = $('toasts').getBoundingClientRect().top - br.top;
  view.bottom = $('dock').getBoundingClientRect().top - br.top;
  const want = (view.top + view.bottom) / 2 + view.tw * 0.18;
  view.cy = view.cy ? view.cy + (want - view.cy) * Math.min(1, dtMs / 200) : want;
  // Camera follows you smoothly.
  const target = tileToCell(s.travel ? s.travel.at : s.runner.pos);
  const k = Math.min(1, dtMs / 250);
  if (Math.hypot(target.x - view.cam.x, target.y - view.cam.y) > 6) view.cam = { ...target };
  view.cam = { x: view.cam.x + (target.x - view.cam.x) * k, y: view.cam.y + (target.y - view.cam.y) * k + 0 };
  drawWorld(ctx, view, s, now, dtMs, bubbles, menu ? menu.at() : null);
  renderHud();
  renderToasts(now);
  renderSheet();
  renderLog();
  renderMap();
  renderCover();
}

let last = performance.now();
function loop(now: number) {
  const dtMs = Math.min(100, now - last);
  last = now;
  if (started && !s.result) {
    const mult = s.runner.sleep ? 14 : [0, 1, 2, 4][speed];
    // A trip always plays out over ~3 seconds on the city map.
    let minutes = s.travel ? ((s.travel.arrive - s.travel.depart) / 3) * (dtMs / 1000) : (dtMs / 1000) * MIN_PER_SEC * mult;
    while (minutes > 0 && !s.result) {
      const slice = Math.min(0.25, minutes);
      tick(s, slice);
      minutes -= slice;
    }
  }
  render(now, dtMs);
  requestAnimationFrame(loop);
}
fit();
view.cam = tileToCell(s.runner.pos);
// Test hook (headless checks and the balance bot's screenshots).
(window as unknown as { __game: unknown }).__game = { get s() { return s; }, view, toScreen, tileToCell, grid: () => grid(s) };
requestAnimationFrame(loop);
void dist;
