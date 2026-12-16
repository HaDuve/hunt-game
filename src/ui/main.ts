// Ugly pass-and-play UI for the grid mission. All rules live in ../core.
// Everything happens on the map: tap a spot to get its options. The map is a canvas;
// characters are DOM elements on top so they can animate.
import './style.css';
import { CH, CW, H, ROOMS, SCALE, W, Pos, cablePath, cell, cheb, fromKey, key, walkable } from '../core/map';
import {
  AP, BEAMS_TO_WIN, BEAM_TURNS, MAX_TURNS, MOVE_PER_AP,
  CorpPlan, GameEvent, GameState, HackerAction, Trails,
  agentPlanPos, agentReach, apUsedAgent, apUsedHacker, canCopy, canGrab, canJack, canScan, corpView,
  figureNear, ghostStep, hacker, hackerPlanPos, hackerReach, hackerView, newGame, planAgentMove, planHackerMove, resolve,
} from '../core/game';

type Phase = 'title' | 'pass-hacker' | 'hacker' | 'pass-corp' | 'corp' | 'replay' | 'end';
type Opt = { label: string; run: () => void; cls?: string };

let s: GameState = newGame();
let phase: Phase = 'title';
let hplan: HackerAction[] = [];
let cplan: CorpPlan = { 0: [], 1: [] };
let lastEvents: GameEvent[] = [];
let menuAt: Pos | null = null;
/** Reveal animation: walked tiles per character and progress 0..1. */
let anim: { trails: Trails; t: number } | null = null;

const app = document.getElementById('app')!;
const ROLE_ICON = { worker: '💼', cleaner: '🧹', tech: '🔧', visitor: '📷', hacker: '🕶️' } as const;

app.innerHTML = `
  <div class="board" id="board">
    <canvas id="map"></canvas>
    <div class="strip top" id="top"></div>
    <div class="strip bottom" id="bottom"></div>
    <div class="menu" id="menu"></div>
  </div>
  <div class="cover" id="cover" style="display:none"></div>`;
const $ = (id: string) => document.getElementById(id)!;
const board = $('board'), top = $('top'), bottom = $('bottom'), menu = $('menu'), cover = $('cover');
const canvas = $('map') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

// ---------- geometry ----------
let px = 1; // CSS pixels per fine tile
const fitCanvas = () => {
  const r = board.getBoundingClientRect();
  px = r.width / W;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
};
const placeAt = (el: HTMLElement, p: { x: number; y: number }) => {
  el.style.left = `${(p.x + 0.5) * px}px`;
  el.style.top = `${(p.y + 0.5) * px}px`;
};
window.addEventListener('resize', () => { fitCanvas(); render(); });

// ---------- fog of war ----------
/** Tiles the person holding the phone may see right now. null = everything. */
function view(): Set<number> | null {
  if (phase === 'hacker') return hackerView(s);
  if (phase === 'corp' || phase === 'replay') return corpView(s);
  return null;
}
const seen = (p: Pos) => { const v = view(); return !v || v.has(key(p)); };

// ---------- characters ----------
const figEls = new Map<number, HTMLElement>();
const agentEls = new Map<number, HTMLElement>();
function ensure(map: Map<number, HTMLElement>, id: number, cls: string) {
  let el = map.get(id);
  if (!el) {
    el = document.createElement('div');
    el.className = cls;
    board.insertBefore(el, menu);
    map.set(id, el);
  }
  return el;
}
const ghostEl = document.createElement('div');
ghostEl.className = 'ghostring';
board.insertBefore(ghostEl, menu);

/** Position along a trail during the reveal animation. */
function animPos(id: string, fallback: Pos): { x: number; y: number } {
  const t = anim?.trails[id];
  if (!anim || !t || t.length < 2) return fallback;
  const f = anim.t * (t.length - 1);
  const i = Math.min(Math.floor(f), t.length - 2);
  const k = f - i;
  return { x: t[i].x + (t[i + 1].x - t[i].x) * k, y: t[i].y + (t[i + 1].y - t[i].y) * k };
}

// ---------- options per spot ----------
const near = (p: Pos) => figureNear(s, p, 4, seen);

function hackerOptions(p: Pos): { title: string; opts: Opt[] } {
  const h = hacker(s);
  const opts: Opt[] = [];
  const me = cheb(hackerPlanPos(s, hplan), p) <= 4;
  const f = me ? undefined : near(p);
  if (f && canCopy(s, hplan, f.id)) opts.push({ label: `Copy look (${f.role}, 2 AP)`, run: () => hplan.push({ type: 'copy', target: f.id }) });
  if (!me && !f) {
    const m = planHackerMove(s, hplan, p);
    if (m) opts.push({ label: `Move here (${Math.ceil(m.path.length / MOVE_PER_AP)} AP)`, run: () => hplan.push(m) });
  }
  if (me && canJack(s, hplan)) opts.push({ label: 'Jack in (2 AP)', run: () => (hplan = [{ type: 'jack' }]), cls: 'hot' });
  if (me && hplan.length) opts.push({ label: 'Undo', run: () => hplan.pop() });
  const planned = hplan.find((x) => x.type === 'copy');
  const look = planned && planned.type === 'copy' ? s.figures.find((x) => x.id === planned.target)!.role : h.role;
  const title = me ? `You · ${look} · AP ${AP - apUsedHacker(hplan)}/${AP}` : f ? f.role : 'Spot';
  return { title, opts };
}

function corpOptions(p: Pos): { title: string; opts: Opt[] } {
  const opts: Opt[] = [];
  const ag = s.agents.find((a) => cheb(agentPlanPos(s, a.id, cplan[a.id]), p) <= 4);
  const f = ag ? undefined : near(p);
  for (const a of s.agents) {
    const n = `A${a.id + 1}`;
    const pl = cplan[a.id];
    if (f && canScan(s, a.id, pl, f.id)) opts.push({ label: `Scan with ${n}`, run: () => pl.push({ type: 'scan', target: f.id }) });
    if (f && canGrab(s, a.id, pl, f.id)) opts.push({ label: `Grab with ${n} (2 AP)`, run: () => pl.push({ type: 'grab', target: f.id }), cls: 'hot' });
    if (!f && !ag) {
      const m = planAgentMove(s, cplan, a.id, p);
      if (m) opts.push({ label: `Move ${n} here (${Math.ceil(m.path.length / MOVE_PER_AP)} AP)`, run: () => pl.push(m) });
    }
  }
  if (ag && cplan[ag.id].length) opts.push({ label: `Undo A${ag.id + 1}`, run: () => cplan[ag.id].pop() });
  const title = ag
    ? `A${ag.id + 1} · AP ${ag.stunned ? 0 : AP - apUsedAgent(cplan[ag.id])}/${AP}${ag.stunned ? ' · stuck' : ''}${ag.scanCooldown ? ` · scan in ${ag.scanCooldown}` : ''}`
    : f ? (s.knownClean.includes(f.id) ? `${f.role} · scanned clean` : f.role) : 'Spot';
  return { title, opts };
}

board.addEventListener('click', (e) => {
  if (phase !== 'hacker' && phase !== 'corp') return;
  if ((e.target as HTMLElement).closest('button, .menu')) return;
  const r = board.getBoundingClientRect();
  const p = { x: Math.floor((e.clientX - r.left) / px), y: Math.floor((e.clientY - r.top) / px) };
  menuAt = menuAt && cheb(menuAt, p) <= 2 ? null : p;
  render();
});

function renderMenu() {
  if (!menuAt || (phase !== 'hacker' && phase !== 'corp')) { menu.style.display = 'none'; return; }
  const at = menuAt;
  const { title, opts } = phase === 'hacker' ? hackerOptions(at) : corpOptions(at);
  if (!opts.length) { menuAt = null; menu.style.display = 'none'; return; }
  menu.innerHTML = '';
  const t = document.createElement('div');
  t.className = 'mt';
  t.textContent = title;
  menu.appendChild(t);
  for (const o of opts) {
    const b = document.createElement('button');
    b.textContent = o.label;
    if (o.cls) b.className = o.cls;
    b.onclick = (e) => { e.stopPropagation(); o.run(); menuAt = null; render(); };
    menu.appendChild(b);
  }
  menu.style.display = 'flex';
  const bw = board.clientWidth, bh = board.clientHeight;
  const x = (at.x + 0.5) * px, y = (at.y + 0.5) * px;
  menu.style.left = `${x < bw / 2 ? x + 14 : x - 14 - menu.offsetWidth}px`;
  menu.style.top = `${Math.min(Math.max(y - menu.offsetHeight / 2, bh / 17), bh - bh / 17 - menu.offsetHeight)}px`;
}

// ---------- canvas drawing ----------
const fogImg = document.createElement('canvas');
fogImg.width = W;
fogImg.height = H;
const fogCtx = fogImg.getContext('2d')!;

function drawMap() {
  const bw = W * px, bh = H * px, c = SCALE * px;
  ctx.clearRect(0, 0, bw, bh);
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) {
      const t = ROOMS[y][x];
      ctx.fillStyle = t === '#' ? '#2a2f55' : t === 'U' ? '#2a0d2e' : '#0d1020';
      ctx.fillRect(x * c, y * c, c + 0.5, c + 0.5);
    }
  ctx.font = `${Math.max(9, c * 0.28)}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) {
      const t = ROOMS[y][x];
      const label = t === 'D' ? ['desk', '#567'] : t === 'K' ? ['cafe', '#a86'] : t === 'U' ? ['UPLINK', '#f3f'] : null;
      if (label) { ctx.fillStyle = label[1]; ctx.fillText(label[0], (x + 0.5) * c, (y + 0.5) * c); }
    }
  // Terminals: their whole room cell glows
  s.terminals.forEach((t, i) => {
    const tc = cell(t);
    ctx.fillStyle = s.completed.includes(i) ? '#3a1040' : '#0d2a2e';
    ctx.fillRect(tc.x * c + 1, tc.y * c + 1, c - 2, c - 2);
    ctx.fillStyle = '#3ff';
    ctx.fillText(`T${i + 1}`, (tc.x + 0.5) * c, (tc.y + 0.2) * c);
  });
  const line = (pts: Pos[], color: string, width: number, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(( p.x + 0.5) * px, (p.y + 0.5) * px) : ctx.moveTo((p.x + 0.5) * px, (p.y + 0.5) * px)));
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  s.terminals.forEach((t, i) => {
    const done = s.completed.includes(i);
    line(cablePath(t), done ? '#f3f' : '#3ff', done ? 4 : 2, done ? 0.95 : 0.25);
  });
  if (s.beam) {
    const p = cablePath(s.terminals[s.beam.terminal]);
    const lit = p.slice(0, Math.max(2, Math.round((p.length - 1) * (s.beam.progress / BEAM_TURNS)) + 1));
    line(lit, '#3ff', 10, 0.25);
    line(lit, '#bff', 3, 1);
  }
  // Fog: one pixel per tile, scaled up
  const v = view();
  if (v) {
    const img = fogCtx.createImageData(W, H);
    for (let i = 0; i < W * H; i++) if (!v.has(i) && walkable(fromKey(i))) img.data[i * 4 + 3] = 190; // walls stay visible
    fogCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(fogImg, 0, 0, bw, bh);
  }
  // Move-range dots and planned paths
  const dots = (reach: Map<number, number>, color: string) => {
    ctx.fillStyle = color;
    for (const k of reach.keys()) {
      const x = k % W, y = Math.floor(k / W);
      if (x % 4 || y % 4) continue;
      ctx.beginPath();
      ctx.arc((x + 0.5) * px, (y + 0.5) * px, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  const planned = (pts: Pos[]) => {
    ctx.setLineDash([2, 4]);
    line(pts, '#ff0', 2, 0.9);
    ctx.setLineDash([]);
  };
  if (phase === 'hacker') {
    dots(hackerReach(s, hplan), '#ffffffcc');
    let from = hacker(s).pos;
    for (const a of hplan) if (a.type === 'move') { planned([from, ...a.path]); from = a.to; }
  }
  if (phase === 'corp') {
    for (const a of s.agents) {
      dots(agentReach(s, cplan, a.id), '#ff9a9acc');
      let from = a.pos;
      for (const x of cplan[a.id]) if (x.type === 'move') { planned([from, ...x.path]); from = x.to; }
    }
  }
  if (menuAt) {
    ctx.strokeStyle = '#3ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc((menuAt.x + 0.5) * px, (menuAt.y + 0.5) * px, 6, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// ---------- status strips ----------
function eventLabel(e: GameEvent): { at: Pos; text: string; bad?: boolean } | null {
  const fig = (id: number) => s.figures.find((f) => f.id === id)!.pos;
  switch (e.kind) {
    case 'beam': return { at: s.terminals[e.terminal], text: `⚡ ${e.progress}/${BEAM_TURNS}` };
    case 'beam-done': return { at: s.terminals[e.terminal], text: 'UPLINKED' };
    case 'beam-lost': return { at: s.terminals[e.terminal], text: 'beam died' };
    case 'scan': return { at: fig(e.target), text: e.isHacker === null ? 'out of range' : e.isHacker ? 'HACKER!' : 'clean', bad: !!e.isHacker };
    case 'grab': return { at: fig(e.target), text: e.outcome === 'caught' ? 'CAUGHT' : e.outcome === 'wrong' ? 'wrong person' : 'slipped away', bad: e.outcome === 'caught' };
    case 'copy': return null; // hidden from the corp
  }
}

function strips() {
  const status = `turn ${s.turn}/${MAX_TURNS} · uplinks ${s.completed.length}/${BEAMS_TO_WIN}`;
  const step = ({ hacker: '1/3 HACKER', corp: '2/3 CORP', replay: '3/3 REVEAL', end: 'GAME OVER' } as Record<string, string>)[phase] ?? '';
  top.innerHTML = `<b>${step}</b><span>${status}</span>`;
  bottom.innerHTML = '';
  const hint = document.createElement('span');
  const btn = (label: string, run: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.className = 'go';
    b.onclick = (e) => { e.stopPropagation(); run(); menuAt = null; render(); };
    return b;
  };
  if (phase === 'hacker') {
    hint.textContent = hacker(s).role === 'hacker' ? '⚠ You look like a hacker! Copy someone fast'
      : s.alerts[0] ? `⚠ ${s.alerts[0]}` : apUsedHacker(hplan) >= AP ? 'Out of AP' : 'Tap where to go. Ring = your role’s next stop';
    bottom.append(hint, btn('End turn ✓', () => (phase = 'pass-corp')));
  } else if (phase === 'corp') {
    hint.textContent = 'Tap where an agent should go, or tap someone';
    bottom.append(hint, btn('End turn ✓', lockCorp));
  } else if (phase === 'replay') {
    hint.textContent = lastEvents.some((e) => e.kind !== 'copy') ? 'Everyone moved at once' : 'Everyone moved. Nothing obvious';
    bottom.append(hint, btn(s.result ? 'Result' : 'Next turn', () => { anim = null; phase = s.result ? 'end' : 'pass-hacker'; }));
  } else if (phase === 'end') {
    hint.innerHTML = s.result === 'hacker' ? '<b>HACKERS WIN</b>' : `<b>CORP WINS</b> · ${s.turn >= MAX_TURNS ? 'time up' : 'caught'}`;
    bottom.append(hint, btn('New game', () => { s = newGame(); phase = 'pass-hacker'; }));
  }
}

// ---------- render ----------
function render() {
  const asHacker = phase === 'hacker';
  const asCorp = phase === 'corp';
  drawMap();
  strips();

  const h = hacker(s);
  const g = ghostStep(s);
  ghostEl.style.display = asHacker && cheb(g, h.pos) > 2 ? 'block' : 'none';
  placeAt(ghostEl, g);

  for (const f of s.figures) {
    const el = ensure(figEls, f.id, 'fig');
    placeAt(el, animPos(`f${f.id}`, asHacker && f.isHacker ? hackerPlanPos(s, hplan) : f.pos));
    // While planning, a Copy changes the hacker's look right away.
    const copy = asHacker && f.isHacker ? hplan.find((x) => x.type === 'copy') : undefined;
    const role = copy && copy.type === 'copy' ? s.figures.find((x) => x.id === copy.target)!.role : f.role;
    el.className = `fig ${role}`;
    el.textContent = ROLE_ICON[role];
    if ((asHacker || phase === 'end') && f.isHacker) el.classList.add('me');
    if (!asHacker && s.knownClean.includes(f.id)) el.classList.add('clean');
    if (!asHacker && s.knownHacker === f.id) el.classList.add('busted');
    const actionable = (asHacker && canCopy(s, hplan, f.id)) ||
      (asCorp && s.agents.some((a) => canGrab(s, a.id, cplan[a.id], f.id) || canScan(s, a.id, cplan[a.id], f.id)));
    el.classList.toggle('target', actionable);
    el.classList.toggle('hidden', !(asHacker && f.isHacker) && phase !== 'end' && !seen(f.pos));
  }
  for (const ag of s.agents) {
    const el = ensure(agentEls, ag.id, 'agent');
    placeAt(el, animPos(`a${ag.id}`, asCorp ? agentPlanPos(s, ag.id, cplan[ag.id]) : ag.pos));
    el.innerHTML = `🛡️<small>A${ag.id + 1}</small>`;
    el.classList.toggle('stunned', ag.stunned > 0);
    el.classList.toggle('hidden', !asCorp && phase !== 'replay' && phase !== 'end' && !seen(ag.pos));
  }

  board.querySelectorAll('.float').forEach((n) => n.remove());
  if (phase === 'replay' && !anim) {
    for (const e of lastEvents) {
      const l = eventLabel(e);
      if (!l) continue;
      const d = document.createElement('div');
      d.className = `float${l.bad ? ' bad' : ''}`;
      d.textContent = l.text;
      placeAt(d, l.at);
      board.insertBefore(d, menu);
    }
  }
  renderMenu();
  renderCover();
}

function renderCover() {
  const show = (html: string, label: string, next: () => void) => {
    cover.style.display = 'flex';
    cover.innerHTML = `<div>${html}</div>`;
    const b = document.createElement('button');
    b.textContent = label;
    b.className = 'go';
    b.onclick = () => { next(); cover.style.display = 'none'; render(); };
    cover.appendChild(b);
  };
  if (phase === 'title')
    return show(
      `<h1>GRID MISSION</h1><p>Ugly PoC · 1v1 pass-and-play</p>
       <p>💼 worker · 🧹 cleaner · 🔧 tech · 📷 visitor · 🛡️ corp agent. You only see what your characters can see.</p>
       <p><b>Hacker:</b> you start as 🕶️, plainly a hacker, out of the agents' sight. <b>Copy</b> someone next to you fast (2 AP), then blend in. Stand in a terminal room and <b>Jack in</b> ${BEAM_TURNS} turns in a row to beam data to the uplink. Uplink ${BEAMS_TO_WIN} terminals to win.</p>
       <p><b>Corp:</b> agents A1 and A2 <b>Scan</b> and <b>Grab</b>. Catch the hacker within ${MAX_TURNS} turns.</p>
       <p><b>Tap where you want to go</b>: dots show your range, 1 AP = ${MOVE_PER_AP} tiles. Tap someone to act on them. Each turn: hacker plans → corp plans → everyone moves at once.</p>`,
      'Start', () => (phase = 'pass-hacker'));
  if (phase === 'pass-hacker') return show(`<h1>HACKER'S TURN</h1><p>Corp player: look away.</p>`, "I'm the hacker", () => { phase = 'hacker'; hplan = []; });
  if (phase === 'pass-corp') return show(`<h1>CORP'S TURN</h1><p>Hand the phone over.</p>`, "I'm the corp", () => { phase = 'corp'; cplan = { 0: [], 1: [] }; });
  cover.style.display = 'none';
}

function lockCorp() {
  const r = resolve(s, hplan, cplan);
  lastEvents = r.events;
  phase = 'replay';
  menuAt = null;
  s = r.state;
  // Walk everyone along their trails, tile by tile, so nobody cuts through walls.
  const start = performance.now();
  const dur = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1200;
  anim = { trails: r.trails, t: 0 };
  const frame = (now: number) => {
    if (!anim) return;
    anim.t = dur ? Math.min(1, Math.max(0, (now - start) / dur)) : 1;
    if (anim.t >= 1) anim = null;
    render();
    if (anim) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

fitCanvas();
render();
