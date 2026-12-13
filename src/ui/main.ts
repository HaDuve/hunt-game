// Ugly pass-and-play UI for the grid mission. All rules live in ../core.
// Everything happens on the map: tap a tile to get its options.
import './style.css';
import { H, MAP_ROWS, W, Pos, cablePath, dist, eq, key } from '../core/map';
import {
  AP, BEAMS_TO_WIN, BEAM_TURNS, MAX_TURNS,
  CorpPlan, GameEvent, GameState, HackerAction,
  agentPlanPos, apUsedAgent, apUsedHacker, canAgentMoveIn, canCopy, canGrab, canHackerMove, canJack, canScan,
  corpView, figureAt, ghostStep, hacker, hackerPlanPos, hackerView, newGame, resolve, terminalIndex,
} from '../core/game';

type Phase = 'title' | 'pass-hacker' | 'hacker' | 'pass-corp' | 'corp' | 'replay' | 'end';
type Opt = { label: string; run: () => void; cls?: string };

let s: GameState = newGame();
let phase: Phase = 'title';
let hplan: HackerAction[] = [];
let cplan: CorpPlan = { 0: [], 1: [] };
let corpUndo: number[] = []; // agent ids in the order actions were added
let lastEvents: GameEvent[] = [];
let menuAt: Pos | null = null;
/** During the reveal, a character's in-between tile so 2-tile moves animate step by step (never through walls). */
let animPos = new Map<string, Pos>();

const app = document.getElementById('app')!;
const ROLE_ICON = { worker: '💼', cleaner: '🧹', tech: '🔧', visitor: '📷', hacker: '🕶️' } as const;

app.innerHTML = `
  <div class="board" id="board">
    <svg class="cables" id="cables" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"></svg>
    <div class="strip top" id="top"></div>
    <div class="strip bottom" id="bottom"></div>
    <div class="ghostring" id="ghost"></div>
    <div class="menu" id="menu"></div>
  </div>
  <div class="cover" id="cover" style="display:none"></div>`;
const $ = (id: string) => document.getElementById(id)!;
const board = $('board'), cables = $('cables'), top = $('top'), bottom = $('bottom'), ghostEl = $('ghost'), menu = $('menu'), cover = $('cover');

const pct = (n: number, of: number) => `${(n / of) * 100}%`;
const place = (el: HTMLElement, p: Pos, pad = 0) => {
  el.style.left = `calc(${pct(p.x, W)} + ${pad}px)`;
  el.style.top = `calc(${pct(p.y, H)} + ${pad}px)`;
  el.style.width = `calc(${pct(1, W)} - ${pad * 2}px)`;
  el.style.height = `calc(${pct(1, H)} - ${pad * 2}px)`;
};

const tiles: HTMLElement[][] = MAP_ROWS.map((row, y) =>
  [...row].map((c, x) => {
    const el = document.createElement('div');
    el.className = `tile ${c === '#' ? 'wall' : 'floor'} ${'UDK'.includes(c) ? c : ''}`;
    place(el, { x, y });
    el.onclick = (e) => { e.stopPropagation(); onTile({ x, y }); };
    board.insertBefore(el, cables);
    return el;
  }),
);
board.onclick = () => closeMenu();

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

// ---------- fog of war ----------
/** Tiles the person holding the phone may see right now. null = everything. */
function view(): Set<string> | null {
  if (phase === 'hacker') return hackerView(s);
  if (phase === 'corp' || phase === 'replay') return corpView(s);
  return null;
}
const seen = (p: Pos) => { const v = view(); return !v || v.has(key(p)); };
/** Figure on a tile, only if the viewer can see it. */
const visibleFigure = (p: Pos) => (seen(p) ? figureAt(s, p) : undefined);

// ---------- options per tile ----------
function hackerOptions(p: Pos): { title: string; opts: Opt[] } {
  const h = hacker(s);
  const opts: Opt[] = [];
  const me = eq(hackerPlanPos(s, hplan), p);
  if (canHackerMove(s, hplan, p)) opts.push({ label: 'Move here', run: () => hplan.push({ type: 'move', to: p }) });
  const f = visibleFigure(p);
  if (f && canCopy(s, hplan, f.id)) opts.push({ label: `Copy look (${f.role}, 2 AP)`, run: () => hplan.push({ type: 'copy', target: f.id }) });
  if (me && canJack(s, hplan)) opts.push({ label: 'Jack in (2 AP)', run: () => (hplan = [{ type: 'jack' }]), cls: 'hot' });
  if (me && hplan.length) opts.push({ label: 'Undo', run: () => hplan.pop() });
  const planned = hplan.find((x) => x.type === 'copy');
  const look = planned && planned.type === 'copy' ? s.figures.find((x) => x.id === planned.target)!.role : h.role;
  const title = me ? `You · ${look} · AP ${AP - apUsedHacker(hplan)}/${AP}` : f ? f.role : seen(p) ? 'Tile' : 'Out of sight';
  return { title, opts };
}

function corpOptions(p: Pos): { title: string; opts: Opt[] } {
  const opts: Opt[] = [];
  const f = visibleFigure(p);
  for (const ag of s.agents) {
    const n = `A${ag.id + 1}`;
    const pl = cplan[ag.id];
    if (canAgentMoveIn(s, cplan, ag.id, p)) opts.push({ label: `Move ${n} here`, run: () => { pl.push({ type: 'move', to: p }); corpUndo.push(ag.id); } });
    if (f && canScan(s, ag.id, pl, f.id)) opts.push({ label: `Scan with ${n}`, run: () => { pl.push({ type: 'scan', target: f.id }); corpUndo.push(ag.id); } });
    if (f && canGrab(s, ag.id, pl, f.id)) opts.push({ label: `Grab with ${n} (2 AP)`, run: () => { pl.push({ type: 'grab', target: f.id }); corpUndo.push(ag.id); }, cls: 'hot' });
  }
  const ag = s.agents.find((a) => eq(agentPlanPos(s, a.id, cplan[a.id]), p));
  if (ag && cplan[ag.id].length) opts.push({ label: `Undo A${ag.id + 1}`, run: () => { cplan[ag.id].pop(); corpUndo = corpUndo.filter((_, i, a) => i !== a.lastIndexOf(ag.id)); } });
  const title = ag
    ? `A${ag.id + 1} · AP ${ag.stunned ? 0 : AP - apUsedAgent(cplan[ag.id])}/${AP}${ag.stunned ? ' · stuck' : ''}${ag.scanCooldown ? ` · scan in ${ag.scanCooldown}` : ''}`
    : f ? (s.knownClean.includes(f.id) ? `${f.role} · scanned clean` : f.role) : seen(p) ? 'Tile' : 'Out of sight';
  return { title, opts };
}

function onTile(p: Pos) {
  if (phase !== 'hacker' && phase !== 'corp') return;
  menuAt = menuAt && eq(menuAt, p) ? null : p;
  render();
}
function closeMenu() {
  if (menuAt) { menuAt = null; render(); }
}

function renderMenu() {
  if (!menuAt || (phase !== 'hacker' && phase !== 'corp')) { menu.style.display = 'none'; return; }
  const at = menuAt;
  const { title, opts } = phase === 'hacker' ? hackerOptions(at) : corpOptions(at);
  if (!opts.length) { menuAt = null; menu.style.display = 'none'; tiles[at.y][at.x].classList.remove('open'); return; }
  menu.innerHTML = `<div class="mt">${title}</div>`;
  for (const o of opts) {
    const b = document.createElement('button');
    b.textContent = o.label;
    if (o.cls) b.className = o.cls;
    b.onclick = (e) => { e.stopPropagation(); o.run(); menuAt = null; render(); };
    menu.appendChild(b);
  }
  menu.style.display = 'flex';
  // Open beside the tile, flipped to stay inside the board.
  menu.style.left = at.x < W / 2 ? pct(at.x + 1, W) : `calc(${pct(at.x, W)} - ${menu.offsetWidth}px)`;
  menu.style.top = at.y < H / 2 ? pct(at.y, H) : `calc(${pct(at.y + 1, H)} - ${menu.offsetHeight}px)`;
}

// ---------- rendering ----------
function renderCables() {
  const line = (pts: Pos[], color: string, width: number, opacity: number) =>
    `<polyline points="${pts.map((p) => `${p.x + 0.5},${p.y + 0.5}`).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round" />`;
  let svg = '';
  s.terminals.forEach((t, i) => {
    svg += s.completed.includes(i) ? line(cablePath(t), '#f3f', 0.22, 0.95) : line(cablePath(t), '#3ff', 0.08, 0.25);
  });
  if (s.beam) {
    const path = cablePath(s.terminals[s.beam.terminal]);
    const lit = path.slice(0, Math.max(2, Math.round((path.length - 1) * (s.beam.progress / BEAM_TURNS)) + 1));
    svg += line(lit, '#3ff', 0.35, 0.25) + line(lit, '#bff', 0.14, 1);
  }
  cables.innerHTML = svg;
}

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
    hint.innerHTML = hacker(s).role === 'hacker' ? '⚠ You look like a hacker! Copy someone fast' : s.alerts[0] ? `⚠ ${s.alerts[0]}` : apUsedHacker(hplan) >= AP ? 'Out of AP' : 'Tap a tile. Ring = your role’s next step';
    bottom.append(hint, btn('End turn ✓', () => (phase = 'pass-corp')));
  } else if (phase === 'corp') {
    hint.textContent = 'Tap a tile for agent options';
    bottom.append(hint, btn('End turn ✓', lockCorp));
  } else if (phase === 'replay') {
    hint.textContent = lastEvents.some((e) => e.kind !== 'copy') ? 'Everyone moved at once' : 'Everyone moved. Nothing obvious';
    bottom.append(hint, btn(s.result ? 'Result' : 'Next turn', () => (phase = s.result ? 'end' : 'pass-hacker')));
  } else if (phase === 'end') {
    hint.innerHTML = s.result === 'hacker' ? '<b>HACKERS WIN</b>' : `<b>CORP WINS</b> · ${s.turn >= MAX_TURNS ? 'time up' : 'caught'}`;
    bottom.append(hint, btn('New game', () => { s = newGame(); phase = 'pass-hacker'; }));
  }
}

function render() {
  const asHacker = phase === 'hacker';
  const asCorp = phase === 'corp';
  renderCables();
  strips();

  MAP_ROWS.forEach((row, y) =>
    [...row].forEach((_, x) => {
      const p = { x, y };
      const el = tiles[y][x];
      const f = visibleFigure(p);
      const t = terminalIndex(s, p);
      el.classList.toggle('T', t >= 0);
      if (t >= 0) el.dataset.label = `T${t + 1}`;
      el.classList.toggle('fog', !seen(p));
      const reach = (asHacker && canHackerMove(s, hplan, p)) || (asCorp && s.agents.some((a) => canAgentMoveIn(s, cplan, a.id, p)));
      const target =
        (asHacker && !!f && canCopy(s, hplan, f.id)) ||
        (asCorp && !!f && s.agents.some((a) => canGrab(s, a.id, cplan[a.id], f.id) || canScan(s, a.id, cplan[a.id], f.id)));
      el.classList.toggle('reach', reach);
      el.classList.toggle('target', target);
      el.classList.toggle('open', !!menuAt && eq(menuAt, p));
      el.classList.toggle('planned',
        (asHacker && hplan.some((a) => a.type === 'move' && eq(a.to, p))) ||
        (asCorp && Object.values(cplan).some((pl) => pl.some((a) => a.type === 'move' && eq(a.to, p)))));
    }),
  );

  const h = hacker(s);
  const g = ghostStep(s);
  ghostEl.style.display = asHacker && !eq(g, h.pos) ? 'block' : 'none';
  place(ghostEl, g, 3);

  for (const f of s.figures) {
    const el = ensure(figEls, f.id, 'fig');
    place(el, animPos.get(`f${f.id}`) ?? (asHacker && f.isHacker ? hackerPlanPos(s, hplan) : f.pos), 5);
    // While planning, a Copy changes the hacker's look right away.
    const copy = asHacker && f.isHacker ? hplan.find((x) => x.type === 'copy') : undefined;
    const role = copy && copy.type === 'copy' ? s.figures.find((x) => x.id === copy.target)!.role : f.role;
    el.className = `fig ${role}`;
    el.textContent = ROLE_ICON[role];
    el.classList.toggle('hidden', !(asHacker && f.isHacker) && !seen(f.pos));
    if ((asHacker || phase === 'end') && f.isHacker) el.classList.add('me');
    if (!asHacker && s.knownClean.includes(f.id)) el.classList.add('clean');
    if (!asHacker && s.knownHacker === f.id) el.classList.add('busted');
  }
  for (const ag of s.agents) {
    const el = ensure(agentEls, ag.id, 'agent');
    place(el, animPos.get(`a${ag.id}`) ?? (asCorp ? agentPlanPos(s, ag.id, cplan[ag.id]) : ag.pos), 4);
    el.innerHTML = `🛡️<small>A${ag.id + 1}</small>`;
    el.classList.toggle('stunned', ag.stunned > 0);
    el.classList.toggle('hidden', !asCorp && !seen(ag.pos));
  }

  board.querySelectorAll('.float').forEach((n) => n.remove());
  if (phase === 'replay') {
    for (const e of lastEvents) {
      const l = eventLabel(e);
      if (!l) continue;
      const d = document.createElement('div');
      d.className = `float${l.bad ? ' bad' : ''}`;
      d.textContent = l.text;
      place(d, l.at);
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
       <p><b>Hacker:</b> you start as 🕶️, plainly a hacker, out of the agents' sight. <b>Copy</b> someone next to you fast, then hide among the NPCs (one per tile). Stand on a terminal and <b>Jack in</b> ${BEAM_TURNS} turns in a row to beam data to the uplink. Uplink ${BEAMS_TO_WIN} terminals to win.</p>
       <p><b>Corp:</b> agents A1 and A2 <b>Scan</b> and <b>Grab</b>. Catch the hacker within ${MAX_TURNS} turns.</p>
       <p><b>Tap any tile</b> to see what you can do there. Each turn: hacker plans → corp plans → everyone moves at once.</p>`,
      'Start', () => (phase = 'pass-hacker'));
  if (phase === 'pass-hacker') return show(`<h1>HACKER'S TURN</h1><p>Corp player: look away.</p>`, "I'm the hacker", () => { phase = 'hacker'; hplan = []; });
  if (phase === 'pass-corp') return show(`<h1>CORP'S TURN</h1><p>Hand the phone over.</p>`, "I'm the corp", () => { phase = 'corp'; cplan = { 0: [], 1: [] }; corpUndo = []; });
  cover.style.display = 'none';
}

function lockCorp() {
  const before = s;
  const r = resolve(before, hplan, cplan);
  lastEvents = r.events;
  phase = 'replay';
  menuAt = null;
  s = before;
  render();
  // Old positions first, then step 1 (2-tile movers stop at their first tile), then step 2.
  // Moving one tile at a time means nobody ever slides diagonally through a wall.
  const mid = new Map<string, Pos>();
  const firstMove = (plan: { type: string; to?: Pos }[]) => plan.find((a) => a.type === 'move')?.to;
  const h0 = hacker(before), h1 = hacker(r.state), hm = firstMove(hplan);
  if (hm && dist(h0.pos, h1.pos) === 2) mid.set(`f${h0.id}`, hm);
  for (const ag of r.state.agents) {
    const m = firstMove(cplan[ag.id]);
    if (m && dist(before.agents[ag.id].pos, ag.pos) === 2) mid.set(`a${ag.id}`, m);
  }
  requestAnimationFrame(() => setTimeout(() => {
    s = r.state;
    animPos = mid;
    render();
    setTimeout(() => { animPos = new Map(); render(); }, mid.size ? 500 : 0);
  }, 60));
}

render();
