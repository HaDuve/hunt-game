// Sims-inspired UI for the survival PoC. Rules live in ./sim.
import './survival.css';
import { CH, CW, DISTRICT, H, SCALE, W, Pos, cellAt, dist, fov, fromKey, key, walkable } from './world';
import {
  CLUES, MIN_PER_SEC, MOOD_ICON, VERB_LABEL, Action, Need, SimState, SURVIVE_DAYS, START, DAY,
  LETHAL, clock, exitOpen, mood, newSim, npcVerbs, queue, cancel, runnerHidden, spotsNear, tick,
} from './sim';

const LOOK_ICON = { worker: '💼', cleaner: '🧹', visitor: '📷', local: '🛍️', hacker: '🕶️' } as const;
let s: SimState = newSim();
let speed = 0; // 0 = paused until Start
let menu: { at: Pos; items: { label: string; run: () => void }[]; title: string } | null = null;

const app = document.getElementById('app')!;
app.innerHTML = `
<div class="board" id="board">
  <canvas id="map"></canvas>
  <div class="hud top"><span id="clock"></span><span id="wanted"></span><span id="clues"></span>
    <span class="speeds" id="speeds"></span></div>
  <div class="hud bottom"><div id="queue" class="queue"></div><div id="needs" class="needs"></div></div>
  <div id="toasts" class="toasts"></div>
  <div id="pie" class="pie"></div>
</div>
<div id="cover" class="cover"></div>`;
const $ = (id: string) => document.getElementById(id)!;
const board = $('board'), canvas = $('map') as HTMLCanvasElement, ctx = canvas.getContext('2d')!;
let px = 1;
function fit() {
  const r = board.getBoundingClientRect();
  px = r.width / W;
  const dpr = devicePixelRatio || 1;
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', fit);

// ---------- characters ----------
const els = new Map<string, HTMLElement>();
function el(id: string, cls: string) {
  let e = els.get(id);
  if (!e) {
    e = document.createElement('div');
    e.className = cls;
    board.insertBefore(e, $('toasts'));
    els.set(id, e);
  }
  return e;
}
const place = (e: HTMLElement, p: Pos) => { e.style.left = `${(p.x + 0.5) * px}px`; e.style.top = `${(p.y + 0.5) * px}px`; };

// ---------- drawing ----------
// Buildings are dark roofs; walkable ground is light so the fog reads clearly.
const CELL_COLOR: Record<string, string> = { '#': '#10121c', '.': '#4a5070', P: '#3f7d4a', F: '#3f7d4a', B: '#3f7d4a', b: '#4a5070', H: '#6a5378', C: '#7a5a3a', O: '#45607d' };
const CELL_LABEL: Record<string, string> = { H: 'home', C: 'café', O: 'office' };
const fogImg = Object.assign(document.createElement('canvas'), { width: W, height: H });
const fogCtx = fogImg.getContext('2d')!;
let fogKey = -1;

function draw() {
  const c = SCALE * px;
  ctx.clearRect(0, 0, W * px, H * px);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) {
      const t = DISTRICT[y][x];
      ctx.fillStyle = CELL_COLOR[t];
      ctx.fillRect(x * c, y * c, c + 0.5, c + 0.5);
      const cx = (x + 0.5) * c, cy = (y + 0.5) * c;
      if (t === 'F') { ctx.fillStyle = '#3aa7ff'; ctx.beginPath(); ctx.arc(cx, cy, c * 0.3, 0, 7); ctx.fill(); }
      if (t === 'B') { ctx.fillStyle = '#8a5a2b'; ctx.fillRect(cx - c * 0.3, cy - c * 0.08, c * 0.6, c * 0.16); }
      if (t === 'b') { ctx.fillStyle = '#6b7280'; ctx.fillRect(cx - c * 0.1, cy - c * 0.12, c * 0.2, c * 0.24); }
      if (CELL_LABEL[t]) { ctx.fillStyle = '#ffffffaa'; ctx.font = `${Math.max(8, c * 0.22)}px ui-monospace, monospace`; ctx.fillText(CELL_LABEL[t], cx, cy); }
    }
  // Fog: everything the runner can't see is darkened (buildings stay readable).
  const v = fov(s.runner.pos);
  const k = key({ x: Math.round(s.runner.pos.x), y: Math.round(s.runner.pos.y) });
  if (k !== fogKey) {
    fogKey = k;
    const img = fogCtx.createImageData(W, H);
    for (let i = 0; i < W * H; i++) if (!v.has(i) && walkable(fromKey(i))) img.data[i * 4 + 3] = 200;
    fogCtx.putImageData(img, 0, 0);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(fogImg, 0, 0, W * px, H * px);
  // Night tint
  const hr = (s.t / 60) % 24;
  const night = hr >= 21 || hr < 6 ? 0.35 : hr >= 19 ? 0.18 : hr < 7 ? 0.18 : 0;
  if (night) { ctx.fillStyle = `rgba(10,10,40,${night})`; ctx.fillRect(0, 0, W * px, H * px); }
  // Clues and exit
  ctx.font = `${Math.max(12, c * 0.5)}px serif`;
  for (const cl of s.clues) if (v.has(key(cl))) ctx.fillText('🧩', (cl.x + 0.5) * px, (cl.y + 0.5) * px);
  if (s.runner.clues >= CLUES) ctx.fillText(exitOpen(s) ? '🚪' : '🔒', (s.exit.x + 0.5) * px, (s.exit.y + 0.5) * px);
  // Planned walk
  const r = s.runner;
  if (r.path.length) {
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo((r.pos.x + 0.5) * px, (r.pos.y + 0.5) * px);
    for (const p of r.path) ctx.lineTo((p.x + 0.5) * px, (p.y + 0.5) * px);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function renderChars() {
  const v = fov(s.runner.pos);
  const r = s.runner;
  const runner = el('r', 'who runner');
  place(runner, r.pos);
  const susp = Math.max(0, ...s.hunters.map((h) => h.suspicion));
  runner.innerHTML = `<i class="plumbob" style="--c:${susp >= 100 ? '#ff3b3b' : susp >= 50 ? '#ffb02e' : '#3ddc84'}"></i>${r.sleep ? '💤' : LOOK_ICON[r.look]}`;
  runner.classList.toggle('hacker', r.look === 'hacker');
  runner.classList.toggle('inside', runnerHidden(s));
  for (const n of s.npcs) {
    const e = el(`n${n.id}`, 'who npc');
    place(e, n.pos);
    e.innerHTML = `<b class="mood">${MOOD_ICON[mood(s, n)]}</b>${LOOK_ICON[n.role]}`;
    e.classList.toggle('hidden', !v.has(key(n.pos)));
  }
  for (const h of s.hunters) {
    const e = el(`h${h.id}`, 'who hunter');
    place(e, h.pos);
    e.innerHTML = `${h.mode === 'chase' ? '<b class="alert">‼️</b>' : h.mode === 'investigate' ? '<b class="alert">❓</b>' : ''}🛡️`;
    e.classList.toggle('hidden', !v.has(key(h.pos)));
  }
}

function renderHud() {
  $('clock').textContent = clock(s.t);
  $('wanted').textContent = s.wanted ? '★'.repeat(s.wanted) : '☆';
  $('clues').textContent = `🧩 ${s.runner.clues}/${CLUES}`;
  const sp = $('speeds');
  if (!sp.childElementCount)
    ['⏸', '▶', '▶▶', '▶▶▶'].forEach((label, i) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = (e) => { e.stopPropagation(); speed = i; };
      sp.appendChild(b);
    });
  Array.from(sp.children).forEach((b, i) => b.classList.toggle('on', speed === i || (i === 0 && speed === 0)));
  const needs = $('needs');
  const bar = (n: Need, icon: string) => {
    const v = Math.max(0, s.runner.needs[n]);
    const col = v > 50 ? '#3ddc84' : v > 25 ? '#ffb02e' : '#ff3b3b';
    const since = s.runner.emptySince[n];
    if (since !== null) {
      // Empty: blink, and show the time left before you collapse.
      const left = Math.max(0, LETHAL[n] - (s.t - since));
      return `<div class="need empty"><span>${icon}</span><div class="bar"><div style="width:100%;background:#ff3b3b"></div></div><b>${Math.floor(left / 60)}h${String(Math.floor(left % 60)).padStart(2, '0')}</b></div>`;
    }
    return `<div class="need"><span>${icon}</span><div class="bar"><div style="width:${v}%;background:${col}"></div></div></div>`;
  };
  needs.innerHTML = bar('thirst', '💧') + bar('hunger', '🍔') + bar('energy', '😴');
  const q = $('queue');
  const r = s.runner;
  const sig = JSON.stringify([r.queue, r.sleep, Math.round((r.current?.left ?? 0))]);
  if (q.dataset.sig !== sig) {
    q.dataset.sig = sig;
    q.innerHTML = '';
    r.queue.forEach((a, i) => {
      const b = document.createElement('button');
      b.className = i === 0 ? 'chip now' : 'chip';
      b.textContent = a.kind === 'walk' ? '🚶 Walk' : VERB_LABEL[a.verb] + (a.kind === 'npc' ? ` ${LOOK_ICON[s.npcs[a.npc].role]}` : '');
      b.title = 'Tap to cancel';
      b.onclick = (e) => { e.stopPropagation(); cancel(s, i); };
      q.appendChild(b);
    });
    if (!r.queue.length) q.innerHTML = '<span class="idle">Tap the map to walk · tap people or things to act</span>';
  }
}

let toastSeen = 0;
function renderToasts() {
  const box = $('toasts');
  const fresh = s.toasts.filter((t) => s.t - t.t < 90).slice(-3);
  const sig = fresh.map((t) => t.t + t.text).join('|');
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  box.innerHTML = fresh.map((t) => `<div>${t.text}</div>`).join('');
  toastSeen = s.toasts.length;
}
void toastSeen;

let pieFor: unknown = null;
function renderPie() {
  const pie = $('pie');
  if (!menu) { pie.style.display = 'none'; pieFor = null; return; }
  pie.style.display = 'block';
  // Build the buttons once per menu: rebuilding every frame swallowed taps.
  if (pieFor !== menu) { pieFor = menu; buildPie(pie); }
  const bw = board.clientWidth, bh = board.clientHeight;
  const x = Math.min(Math.max((menu.at.x + 0.5) * px, 95), bw - 95);
  const y = Math.min(Math.max((menu.at.y + 0.5) * px, 110), bh - 150);
  pie.style.left = `${x}px`;
  pie.style.top = `${y}px`;
}

function buildPie(pie: HTMLElement) {
  if (!menu) return;
  pie.innerHTML = `<div class="pt">${menu.title}</div>`;
  const n = menu.items.length;
  const R = 70;
  menu.items.forEach((it, i) => {
    // Sims-style ring of options, starting at the top.
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const b = document.createElement('button');
    b.textContent = it.label;
    b.style.transform = `translate(-50%, -50%) translate(${Math.cos(a) * R}px, ${Math.sin(a) * R}px)`;
    b.onclick = (e) => { e.stopPropagation(); it.run(); menu = null; if (speed === 0) speed = 1; render(); };
    pie.appendChild(b);
  });
}

function render() {
  draw();
  renderChars();
  renderHud();
  renderToasts();
  renderPie();
  renderCover();
}

// ---------- input ----------
board.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('button, .pie')) return;
  if (s.result) return;
  const r = board.getBoundingClientRect();
  const p = { x: Math.floor((e.clientX - r.left) / px), y: Math.floor((e.clientY - r.top) / px) };
  if (menu) { menu = null; render(); return; }
  const v = fov(s.runner.pos);
  const npc = s.npcs.filter((n) => v.has(key(n.pos)) && dist(n.pos, p) < 5).sort((a, b) => dist(a.pos, p) - dist(b.pos, p))[0];
  if (npc) {
    const m = mood(s, npc);
    menu = {
      at: npc.pos,
      title: `${MOOD_ICON[m]} ${npc.role} · ${m}`,
      items: npcVerbs(s, npc).map((verb) => ({ label: VERB_LABEL[verb], run: () => queue(s, { kind: 'npc', npc: npc.id, verb }) })),
    };
  } else {
    const sp = spotsNear(s, p);
    if (sp.length) {
      menu = {
        at: p,
        title: { fountain: '⛲ Fountain', bin: '🗑️ Bin', bench: '🪑 Bench', park: '🌳 Park', clue: '🧩 Clue', exit: '🚪 Exit' }[sp[0].spot],
        items: [
          ...sp.map((x) => ({ label: VERB_LABEL[x.verb], run: () => queue(s, { kind: 'spot', ...x } as Action) })),
          ...(walkable(p) ? [{ label: 'Walk here', run: () => queue(s, { kind: 'walk', to: p }) }] : []),
        ],
      };
    } else if (walkable(p)) {
      queue(s, { kind: 'walk', to: p });
      if (speed === 0) speed = 1;
    } else if (cellAt(p) === '#') return;
  }
  render();
});

// ---------- cover screens ----------
let started = false;
let coverKey = '';
function renderCover() {
  const c = $('cover');
  // Rebuild only when the screen changes: recreating the button every frame swallowed taps.
  const want = !started ? 'title' : s.result ? 'result' : 'none';
  if (want === coverKey) return;
  coverKey = want;
  const show = (html: string, label: string, go: () => void) => {
    c.style.display = 'flex';
    c.innerHTML = `<div>${html}</div>`;
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => { go(); c.style.display = 'none'; render(); };
    c.appendChild(b);
  };
  if (!started)
    return show(`<h1>SURVIVE THE CITY</h1><p>Ugly PoC · single player · real time</p>
      <p>You're a hacker on the run. <b>Survive ${SURVIVE_DAYS} days</b>, find ${CLUES} 🧩 clues to locate the exit, then escape.</p>
      <p>Keep 💧 thirst, 🍔 hunger and 😴 energy up. Use fountains ⛲, bins 🗑️, benches 🪑 and parks 🌳, or ask people. Their mood shows above them.</p>
      <p>🛡️ Hunters fill your suspicion diamond when they see you. You start as 🕶️: <b>copy someone's look</b> fast so they only notice you up close.</p>
      <p>Tap the map to walk. Tap people or things for options. ⏸ ▶ ▶▶ ▶▶▶ control time; sleep skips ahead.</p>`,
      'Start', () => { started = true; speed = 1; });
  if (s.result)
    return show(`<h1>${s.result.kind === 'win' ? 'ESCAPED' : 'GAME OVER'}</h1><p>${s.result.text}</p><p>${clock(s.t)}</p>`,
      'New run', () => { s = newSim(); speed = 1; fogKey = -1; });
  c.style.display = 'none';
}

// ---------- loop ----------
let last = performance.now();
function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (started && !s.result) {
    const mult = s.runner.sleep ? 14 : [0, 1, 2, 4][speed];
    let minutes = dt * MIN_PER_SEC * mult;
    while (minutes > 0 && !s.result) {
      const slice = Math.min(0.25, minutes);
      tick(s, slice);
      minutes -= slice;
    }
  }
  render();
  requestAnimationFrame(loop);
}
fit();
render();
requestAnimationFrame(loop);
void START; void DAY;
