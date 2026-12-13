// Ugly pass-and-play UI for the grid mission. All rules live in ../core.
import './style.css';
import { H, MAP_ROWS, TERMINALS, UPLINK, W, Pos, cablePath, eq } from '../core/map';
import {
  AP, BEAMS_TO_WIN, BEAM_TURNS, MAX_TURNS, SCAN_RANGE,
  CorpAction, CorpPlan, GameEvent, GameState, HackerAction,
  agentPlanPos, apUsedAgent, apUsedHacker, canAgentMove, canCopy, canGrab, canHackerMove, canJack, canScan,
  ghostStep, hacker, hackerPlanPos, newGame, resolve, routineStep,
} from '../core/game';

type Phase = 'title' | 'pass-hacker' | 'hacker' | 'pass-corp' | 'corp' | 'replay' | 'end';
type Mode = 'move' | 'copy' | 'scan' | 'grab';

let s: GameState = newGame();
let phase: Phase = 'title';
let mode: Mode = 'move';
let hplan: HackerAction[] = [];
let cplan: CorpPlan = { 0: [], 1: [] };
let selAgent = 0;
let lastEvents: GameEvent[] = [];

const app = document.getElementById('app')!;
const ROLE_LETTER = { worker: 'W', cleaner: 'C', tech: 'T', visitor: 'V' } as const;

// ---------- static layout ----------
app.innerHTML = `
  <div class="hud" id="hud"></div>
  <div class="board" id="board"><svg class="cables" id="cables" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"></svg></div>
  <div class="panel" id="panel"></div>
  <div class="cover" id="cover" style="display:none"></div>`;
const board = document.getElementById('board')!;
const cables = document.getElementById('cables')!;
const panel = document.getElementById('panel')!;
const hud = document.getElementById('hud')!;
const cover = document.getElementById('cover')!;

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
    el.className = `tile ${c === '#' ? 'wall' : 'floor'} ${'TUDK'.includes(c) ? c : ''}`;
    if (c === 'T') el.dataset.label = `T${TERMINALS.findIndex((t) => t.x === x && t.y === y) + 1}`;
    place(el, { x, y });
    el.onclick = () => onTile({ x, y });
    board.appendChild(el);
    return el;
  }),
);

const figEls = new Map<number, HTMLElement>();
const agentEls = new Map<number, HTMLElement>();
function ensure(map: Map<number, HTMLElement>, id: number, cls: string) {
  let el = map.get(id);
  if (!el) {
    el = document.createElement('div');
    el.className = cls;
    board.appendChild(el);
    map.set(id, el);
  }
  return el;
}

// ---------- rendering ----------
function renderCables() {
  const line = (pts: Pos[], color: string, width: number, opacity: number) =>
    `<polyline points="${pts.map((p) => `${p.x + 0.5},${p.y + 0.5}`).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round" />`;
  let svg = '';
  TERMINALS.forEach((t, i) => {
    const path = cablePath(t);
    if (s.completed.includes(i)) svg += line(path, '#f3f', 0.22, 0.95);
    else svg += line(path, '#3ff', 0.08, 0.25);
  });
  if (s.beam) {
    const path = cablePath(TERMINALS[s.beam.terminal]);
    const n = Math.max(2, Math.round((path.length - 1) * (s.beam.progress / BEAM_TURNS)) + 1);
    const lit = path.slice(0, n);
    svg += line(lit, '#3ff', 0.35, 0.25) + line(lit, '#bff', 0.14, 1);
  }
  cables.innerHTML = svg;
  cables.style.zIndex = '1';
}

function render() {
  const asHacker = phase === 'hacker';
  const asCorp = phase === 'corp';
  hud.innerHTML = `<span>Turn <b>${s.turn}</b>/${MAX_TURNS}</span><span>Uplinks <b>${s.completed.length}</b>/${BEAMS_TO_WIN}</span><span>${
    s.beam ? `Beam T${s.beam.terminal + 1}: <b>${s.beam.progress}/${BEAM_TURNS}</b>` : 'No beam'
  }</span>`;
  renderCables();

  // tiles: highlights
  const h = hacker(s);
  const planPos = hackerPlanPos(s, hplan);
  const ghost = ghostStep(s);
  MAP_ROWS.forEach((row, y) =>
    [...row].forEach((_, x) => {
      const p = { x, y };
      const el = tiles[y][x];
      const figHere = s.figures.find((f) => eq(f.pos, p));
      let reach = false;
      let target = false;
      if (asHacker) {
        if (mode === 'move') reach = canHackerMove(s, hplan, p);
        if (mode === 'copy') target = s.figures.some((f) => eq(f.pos, p) && canCopy(s, hplan, f.id));
      }
      if (asCorp) {
        const pl = cplan[selAgent];
        if (mode === 'move') reach = canAgentMove(s, selAgent, pl, p);
        if (mode === 'scan') target = s.figures.some((f) => eq(f.pos, p) && canScan(s, selAgent, pl, f.id));
        if (mode === 'grab') target = s.figures.some((f) => eq(f.pos, p) && canGrab(s, selAgent, pl, f.id));
      }
      el.classList.toggle('reach', reach);
      el.classList.toggle('target', target);
      const planned =
        (asHacker && hplan.some((a) => a.type === 'move' && eq(a.to, p))) ||
        (asCorp && Object.values(cplan).some((pl) => pl.some((a) => a.type === 'move' && eq(a.to, p))));
      el.classList.toggle('planned', planned);
      el.classList.toggle('ghost', asHacker && eq(ghost, p) && !eq(ghost, h.pos));
      void figHere;
    }),
  );

  // figures (stacked figures get a small offset)
  const stack = new Map<string, number>();
  for (const f of s.figures) {
    const el = ensure(figEls, f.id, 'fig');
    const k = `${f.pos.x},${f.pos.y}`;
    const i = stack.get(k) ?? 0;
    stack.set(k, i + 1);
    place(el, f.pos, 5);
    el.style.transform = `translate(${i * 5}px, ${i * -4}px)`;
    el.className = `fig ${f.role}`;
    el.textContent = ROLE_LETTER[f.role];
    el.style.zIndex = '2';
    if (asHacker && f.isHacker) el.classList.add('me');
    if (!asHacker && s.knownClean.includes(f.id)) el.classList.add('clean');
    if (!asHacker && s.knownHacker === f.id) el.classList.add('busted');
    if (phase === 'end' && f.isHacker) el.classList.add('me');
  }
  for (const ag of s.agents) {
    const el = ensure(agentEls, ag.id, 'agent');
    const p = asCorp ? agentPlanPos(s, ag.id, cplan[ag.id]) : ag.pos;
    place(el, p, 4);
    el.textContent = `A${ag.id + 1}`;
    el.style.zIndex = '3';
    el.classList.toggle('sel', asCorp && ag.id === selAgent);
    el.classList.toggle('stunned', ag.stunned > 0);
  }
  void planPos;
  renderPanel();
  renderCover();
}

const btn = (label: string, on: () => void, opts: { cls?: string; disabled?: boolean } = {}) => {
  const b = document.createElement('button');
  b.textContent = label;
  if (opts.cls) b.className = opts.cls;
  b.disabled = !!opts.disabled;
  b.onclick = () => {
    on();
    render();
  };
  return b;
};
const row = (...els: HTMLElement[]) => {
  const d = document.createElement('div');
  d.className = 'row';
  els.forEach((e) => d.appendChild(e));
  return d;
};
const text = (html: string, cls = 'msg') => {
  const d = document.createElement('div');
  d.className = cls;
  d.innerHTML = html;
  return d;
};

function describeGhost(): string {
  const h = hacker(s);
  const g = routineStep(h.routine, h.pos);
  if (eq(g.pos, h.pos)) return `A ${h.role} here would <b>wait</b>.`;
  const d = g.pos.x > h.pos.x ? '→' : g.pos.x < h.pos.x ? '←' : g.pos.y > h.pos.y ? '↓' : '↑';
  return `A ${h.role} here would <b>move ${d}</b> (dashed ring).`;
}

function eventText(e: GameEvent): string | null {
  switch (e.kind) {
    case 'beam': return `⚡ Beam from T${e.terminal + 1}: ${e.progress}/${BEAM_TURNS}`;
    case 'beam-done': return `🟣 T${e.terminal + 1} uplinked!`;
    case 'beam-lost': return `💨 Beam from T${e.terminal + 1} died`;
    case 'scan': return `🔍 A${e.agent + 1} scan: ${e.isHacker === null ? 'target out of range' : e.isHacker ? '<b class="alert">HACKER FOUND</b>' : 'clean civilian'}`;
    case 'grab': return `✋ A${e.agent + 1} grab: ${e.outcome === 'caught' ? '<b>CAUGHT THE HACKER</b>' : e.outcome === 'wrong' ? '<span class="alert">wrong person, agent stuck</span>' : 'target slipped away'}`;
    case 'copy': return null; // hidden from corp
  }
}

function renderPanel() {
  panel.innerHTML = '';
  if (phase === 'hacker') {
    const used = apUsedHacker(hplan);
    const h = hacker(s);
    s.alerts.forEach((a) => panel.appendChild(text(`⚠ ${a}`, 'msg alert')));
    panel.appendChild(text(`STEP 1 of 3 · HACKER PLANS`, 'step'));
    panel.appendChild(text(used >= AP || hplan.some((a) => a.type === 'jack') ? '👉 Done planning. Tap <b>End turn</b>.' : mode === 'copy' ? '👉 Tap a yellow-outlined dot next to you to copy its look.' : '👉 Tap a glowing tile to move, or use a button below. Then tap <b>End turn</b>.', 'hint'));
    panel.appendChild(row(btn('Undo', () => hplan.pop(), { disabled: !hplan.length }), btn('End turn ✓', () => { phase = 'pass-corp'; mode = 'move'; }, { cls: 'go' })));
    panel.appendChild(text(`You: yellow ring · disguised as <b>${h.role}</b> · AP left <b>${AP - used}</b>/${AP}`));
    panel.appendChild(text(describeGhost()));
    panel.appendChild(
      row(
        btn('Move', () => (mode = 'move'), { cls: mode === 'move' ? 'on' : '' }),
        btn('Copy', () => (mode = 'copy'), { cls: mode === 'copy' ? 'on' : '', disabled: used >= AP }),
        btn('Jack in (2)', () => { hplan = [{ type: 'jack' }]; mode = 'move'; }, { disabled: !canJack(s, hplan) }),
      ),
    );
    panel.appendChild(text(hplan.map((a) => (a.type === 'move' ? 'move' : a.type === 'copy' ? 'copy' : 'JACK IN')).join(' → ') || 'No actions planned (wait).'));
    panel.appendChild(text('Tip: techs stand on terminals for 2 turns. Copy one to jack in without looking odd. NPCs never move 2 tiles in a turn.'));
  }
  if (phase === 'corp') {
    const ag = s.agents[selAgent];
    const pl = cplan[selAgent];
    const corpDone = s.agents.every((a) => a.stunned || apUsedAgent(cplan[a.id]) >= AP);
    panel.appendChild(text(`STEP 2 of 3 · CORP PLANS`, 'step'));
    panel.appendChild(text(corpDone ? '👉 Done planning. Tap <b>End turn</b>.' : mode === 'move' ? `👉 Tap a glowing tile to move A${selAgent + 1}. Switch agent with the A1/A2 buttons. Then tap <b>End turn</b>.` : `👉 Tap a yellow-outlined dot to ${mode}.`, 'hint'));
    panel.appendChild(row(btn('Undo', () => pl.pop(), { disabled: !pl.length }), btn('End turn ✓', lockCorp, { cls: 'go' })));
    panel.appendChild(text(`<b>CORP</b> · Agent A${selAgent + 1} · AP ${ag.stunned ? 0 : AP - apUsedAgent(pl)}/${AP}${ag.stunned ? ' · <span class="alert">stuck this turn</span>' : ''}${ag.scanCooldown ? ` · scan cooldown ${ag.scanCooldown}` : ''}`));
    panel.appendChild(row(...s.agents.map((a) => btn(`A${a.id + 1}${a.stunned ? ' (stuck)' : ''}`, () => { selAgent = a.id; mode = 'move'; }, { cls: a.id === selAgent ? 'on' : '' }))));
    panel.appendChild(
      row(
        btn('Move', () => (mode = 'move'), { cls: mode === 'move' ? 'on' : '' }),
        btn(`Scan (${SCAN_RANGE})`, () => (mode = 'scan'), { cls: mode === 'scan' ? 'on' : '', disabled: ag.scanCooldown > 0 || !!ag.stunned }),
        btn('Grab (2)', () => (mode = 'grab'), { cls: mode === 'grab' ? 'on' : '', disabled: pl.length > 0 || !!ag.stunned }),
      ),
    );
    panel.appendChild(text(s.agents.map((a) => `A${a.id + 1}: ${cplan[a.id].map((x) => x.type).join(' → ') || 'wait'}`).join(' · ')));
    panel.appendChild(text('Scan and grab hit whoever stands there <i>after</i> everyone moves. A wrong grab sticks the agent for a turn and warns the hacker.'));
  }
  if (phase === 'replay') {
    const lines = lastEvents.map(eventText).filter(Boolean);
    panel.appendChild(text('STEP 3 of 3 · REVEAL', 'step'));
    panel.appendChild(text('👀 Everyone just moved at once. Watch the dots, read the log, then start the next turn.', 'hint'));
    panel.appendChild(text(lines.join('<br>') || 'Nothing obvious happened…', 'log'));
    panel.appendChild(row(btn(s.result ? 'See result' : 'Next turn → pass to hacker', () => (phase = s.result ? 'end' : 'pass-hacker'), { cls: 'go' })));
  }
  if (phase === 'end') {
    panel.appendChild(text(s.result === 'hacker' ? '<b>HACKERS WIN</b> · data uplinked' : '<b>CORP WINS</b> · ' + (s.turn >= MAX_TURNS ? 'time ran out' : 'hacker caught'), 'log'));
    panel.appendChild(text('The hacker is highlighted in yellow.'));
    panel.appendChild(row(btn('New game', () => { s = newGame(); phase = 'pass-hacker'; }, { cls: 'go' })));
  }
}

function renderCover() {
  const show = (html: string, label: string, next: () => void) => {
    cover.style.display = 'flex';
    cover.innerHTML = `<div>${html}</div>`;
    cover.appendChild(btn(label, () => { next(); cover.style.display = 'none'; }, { cls: 'go' }));
  };
  if (phase === 'title')
    return show(
      `<h1>GRID MISSION</h1><p>Ugly PoC · 1v1 pass-and-play</p>
       <p><b>Hacker:</b> hide among the NPCs. Stand on a terminal and <b>Jack in</b> to push a light beam to the uplink (${BEAM_TURNS} turns in a row). Uplink ${BEAMS_TO_WIN} terminals to win.</p>
       <p><b>Corp:</b> two agents. <b>Scan</b> to unmask, <b>Grab</b> to arrest. Catch the hacker within ${MAX_TURNS} turns.</p>
       <p><b>Each turn:</b> 1. hacker plans and taps End turn, passes the phone · 2. corp plans and taps End turn · 3. everyone moves at once and you both watch.</p>
       <p class="legend"><span style="background:#6aa8ff"></span>worker <span style="background:#5fe08a"></span>cleaner <span style="background:#ffad42"></span>tech <span style="background:#c58cff"></span>visitor</p>`,
      'Start',
      () => (phase = 'pass-hacker'),
    );
  if (phase === 'pass-hacker') return show(`<h1>HACKER'S TURN</h1><p>Corp player: look away.</p>`, "I'm the hacker", () => { phase = 'hacker'; hplan = []; mode = 'move'; });
  if (phase === 'pass-corp') return show(`<h1>CORP'S TURN</h1><p>Hacker: hand the phone over and look away.</p>`, "I'm the corp", () => {
    phase = 'corp';
    cplan = { 0: [], 1: [] };
    selAgent = s.agents.find((a) => !a.stunned)?.id ?? 0;
    mode = 'move';
  });
  cover.style.display = 'none';
}

// ---------- input ----------
function onTile(p: Pos) {
  if (phase === 'hacker') {
    if (mode === 'move' && canHackerMove(s, hplan, p)) hplan.push({ type: 'move', to: p });
    if (mode === 'copy') {
      const f = s.figures.find((x) => eq(x.pos, p) && canCopy(s, hplan, x.id));
      if (f) { hplan.push({ type: 'copy', target: f.id }); mode = 'move'; }
    }
  }
  if (phase === 'corp') {
    const agHere = s.agents.find((a) => eq(agentPlanPos(s, a.id, cplan[a.id]), p));
    const pl = cplan[selAgent];
    if (mode === 'move') {
      if (canAgentMove(s, selAgent, pl, p)) pl.push({ type: 'move', to: p });
      else if (agHere) selAgent = agHere.id;
    } else {
      const f = s.figures.find((x) => eq(x.pos, p) && (mode === 'scan' ? canScan(s, selAgent, pl, x.id) : canGrab(s, selAgent, pl, x.id)));
      if (f) { pl.push({ type: mode as 'scan' | 'grab', target: f.id } as CorpAction); mode = 'move'; }
    }
  }
  render();
}

function lockCorp() {
  const before = s;
  const r = resolve(before, hplan, cplan);
  lastEvents = r.events;
  phase = 'replay';
  // Show the old positions first, then let CSS transitions animate to the new ones.
  s = before;
  render();
  requestAnimationFrame(() => setTimeout(() => { s = r.state; render(); }, 60));
}

void UPLINK;
render();
