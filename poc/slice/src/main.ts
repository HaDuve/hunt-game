// Survive the City, neon noir vertical slice: title -> loadout -> run -> caught / escaped, on Three.js.
// Rules: core/ (PR #70). Look: poc/render NeonRenderer (PR #73). Runner model: poc/assets (PR #74).
// Measurement: perf/ GLTrack + budgets (PR #72).
//
// URL parameters (demo, screenshots and the perf harness):
//   seed=<n>         fixed run seed                 hour=<0-23>    start the run at this hour (a run plan option)
//   go=run           skip title and loadout          auto=1         autopilot walks the runner around
//   q=auto|low|mid|high  quality                     end=win|caught play a whole run with the balance bot, show its end
//   bench=<secs>     measure for the perf harness (implies go=run, auto=1); publishes window.__perf
//   still=1          freeze shader time (stable screenshots)
import { GLTrack } from '../../../perf/src/gltrack';
import { evaluate, type Budgets, type Result } from '../../../perf/src/budget';
import budgetsJson from '../../../perf/budgets.json';
import * as THREE from 'three';
import { createCore, type CoreEvent, type GameCore } from '../../../core/src/api';
import { CITY } from '../../../core/src/city';
import { HOODS, PERKS, planRun, rngOf, type PerkKey } from '../../../core/src/meta';
import {
  CLUES, JOKER_INFO, SURVIVE_DAYS, VERB_LABEL, clock, exitOpen, huntersHere, inChase, outOfCharacter, type Action, type Joker, type SimState,
} from '../../../core/src/sim';
import { debriefData, esc, runTally } from '../../../core/src/story';
import { playRun } from '../../../core/src/bot';
import { guessTier, type TierName } from '../../render/src/tiers';
import { Input, screenToTiles, type Button } from './input';
import { Session, SPEEDS } from './session';
import { Stage } from './stage';

const qs = new URLSearchParams(location.search);
const benchSecs = Number(qs.get('bench') ?? 0);
const track = benchSecs > 0 || qs.has('stats') ? new GLTrack() : null; // before the WebGL context exists
const auto = benchSecs > 0 || qs.get('auto') === '1';
const still = qs.get('still') === '1';
const fixedSeed = qs.has('seed') ? Number(qs.get('seed')) >>> 0 : null;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------- quality
const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const savedQ = localStorage.getItem('stc-slice-q') as TierName | 'auto' | null;
let quality: TierName | 'auto' = (qs.get('q') ?? qs.get('tier') ?? savedQ ?? 'auto') as TierName | 'auto';
const startTier: TierName = guessTier({ mobile, cores: navigator.hardwareConcurrency || 4, memoryGB: (navigator as { deviceMemory?: number }).deviceMemory });

const canvas = $<HTMLCanvasElement>('c');
const stage = new Stage(canvas, quality, startTier, mobile);
const session = new Session();
const input = new Input(canvas);
input.bindStick($('stick'), $('stick').firstElementChild as HTMLElement);
addEventListener('resize', () => stage.resize(innerWidth, innerHeight));

// ---------- layers and menu navigation (keyboard / gamepad focus walk over [data-nav] in the active layer)
const LAYERS = ['title', 'loadout', 'hud', 'menu', 'draft', 'pause', 'end'] as const;
type Layer = (typeof LAYERS)[number];
let modal: 'menu' | 'draft' | 'pause' | null = null;
function show(...on: Layer[]) { for (const l of LAYERS) $(l).classList.toggle('on', on.includes(l)); }
function activeLayer(): HTMLElement | null {
  if (modal) return $(modal);
  const sc = session.screen;
  return sc === 'title' ? $('title') : sc === 'loadout' ? $('loadout') : sc === 'end' ? $('end') : null;
}
let focusIdx = 0;
function navItems(): HTMLElement[] { const l = activeLayer(); return l ? [...l.querySelectorAll<HTMLElement>('[data-nav]')].filter((e) => !(e as HTMLButtonElement).disabled && e.offsetParent !== null) : []; }
function focusAt(i: number) {
  const it = navItems(); if (!it.length) return;
  focusIdx = (i + it.length) % it.length;
  it.forEach((e, k) => e.classList.toggle('focus', k === focusIdx));
  it[focusIdx].focus({ preventScroll: false });
}
function refocus() { focusIdx = 0; requestAnimationFrame(() => focusAt(0)); }

// ---------- title
let preview: GameCore | null = null;
function newPreview() {
  const seed = 7 + session.meta.runs;
  const setup = planRun(session.meta, seed);
  setup.startAt = 23 * 60;
  preview = createCore(seed, setup);
  stage.resetBeat();
}
function toTitle() {
  session.toTitle(); modal = null; stage.orbit = true; newPreview(); show('title'); refocus(); input.menuMode = true;
  $('b-quality').textContent = `Quality: ${quality}`;
}
$('b-play').onclick = () => toLoadout();
$('b-quality').onclick = () => {
  const order: (TierName | 'auto')[] = ['auto', 'low', 'mid', 'high'];
  quality = order[(order.indexOf(quality) + 1) % order.length];
  localStorage.setItem('stc-slice-q', quality);
  // NeonRenderer picks auto/pinned at construction: reload keeps it simple and honest.
  location.reload();
};

// ---------- loadout
const pick = { alias: session.meta.you.alias, hood: session.meta.you.hood, perks: [...session.meta.loadout] as PerkKey[] };
let planSeed = fixedSeed ?? ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
function toLoadout() {
  session.toLoadout(); modal = null; show('loadout'); input.menuMode = true;
  const alias = $<HTMLInputElement>('alias'); alias.value = pick.alias;
  alias.oninput = () => { pick.alias = alias.value.toUpperCase(); };
  const hoods = $('hoods'); hoods.innerHTML = '';
  HOODS.forEach((h, i) => {
    const b = document.createElement('button'); b.className = `swatch${i === pick.hood ? ' on' : ''}`; b.dataset.nav = ''; b.title = h.name;
    b.style.background = h.c; b.setAttribute('aria-label', `${h.name} hoodie`);
    b.onclick = () => { pick.hood = i; toLoadout(); focusAt(1 + i); };
    hoods.appendChild(b);
  });
  const slots = session.meta.slots;
  $('perk-label').textContent = `Perks · pick ${slots}`;
  const perks = $('perks'); perks.innerHTML = '';
  for (const k of session.ownedPerks()) {
    const p = PERKS[k], on = pick.perks.includes(k);
    const b = document.createElement('button'); b.className = `perk${on ? ' on' : ''}`; b.dataset.nav = '';
    b.innerHTML = `<b>${p.icon} ${esc(p.name)}</b>${esc(p.text)}`;
    b.onclick = () => {
      const i = pick.perks.indexOf(k);
      if (i >= 0) pick.perks.splice(i, 1); else { pick.perks.push(k); if (pick.perks.length > slots) pick.perks.shift(); }
      const at = focusIdx; toLoadout(); focusAt(at);
    };
    perks.appendChild(b);
  }
  const { names } = session.preview(planSeed);
  $('plan').innerHTML = names.map((n) => `<span class="${n.start ? 'start' : ''}">${n.icon} ${esc(n.name)}${n.start ? ' · start' : ''}</span>`).join('');
  stage.hood = HOODS[pick.hood].c;
  if (!navItems().some((e) => e.classList.contains('focus'))) refocus();
}
$('b-start').onclick = () => startRun();
$('b-back').onclick = () => toTitle();

// ---------- run
let toastSeq = 0;
function startRun() {
  preview = null;
  const core = session.start({ alias: pick.alias, hood: pick.hood, perks: pick.perks }, planSeed);
  // A run plan option: start at a given hour (screenshots at night). The app does the same for runs after the first.
  if (qs.has('hour')) { session.setup!.startAt = Number(qs.get('hour')) * 60; session.core = createCore(session.seed, session.setup!); }
  planSeed = fixedSeed ?? ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
  void core;
  stage.orbit = false; stage.resetBeat(); stage.hood = HOODS[pick.hood].c;
  stage.focus.set(0, 0, 0);
  modal = null; show('hud'); input.menuMode = false;
  $('toasts').innerHTML = '';
  renderSpeed();
}
function renderSpeed() {
  const el = $('speed'); el.innerHTML = '';
  const mk = (label: string, on: boolean, f: () => void) => { const b = document.createElement('button'); b.textContent = label; if (on) b.className = 'on'; b.onclick = f; el.appendChild(b); };
  mk('❚❚', session.paused, () => togglePause());
  for (let i = 1; i < SPEEDS.length; i++) mk(`${SPEEDS[i]}×`, !session.paused && session.speed === i, () => { session.setSpeed(i); renderSpeed(); });
}
function togglePause() {
  if (modal === 'pause') { modal = null; session.paused = false; show('hud'); input.menuMode = false; }
  else { closeMenu(); session.releaseSteer(); modal = 'pause'; session.paused = true; show('hud', 'pause'); input.menuMode = true; refocus(); }
  renderSpeed();
}
$('b-resume').onclick = () => togglePause();
$('b-quit').onclick = () => { modal = null; toTitle(); };

function toast(text: string, hot = false) {
  const box = $('toasts');
  const el = document.createElement('div'); el.className = 'toast panel'; el.textContent = text; el.dataset.id = String(++toastSeq);
  if (hot) el.style.borderColor = 'var(--mag)';
  box.prepend(el);
  while (box.children.length > 3) box.lastElementChild!.remove();
  setTimeout(() => el.classList.add('out'), 3200);
  setTimeout(() => el.remove(), 3800);
}

// The act menu: what you can do here (spots) and with the nearest person (verbs), like the app's long-press menu.
type Opt = { label: string; sub?: string; action?: Action; disabled?: boolean };
function options(s: SimState, at = s.runner.pos, npcId?: number): Opt[] {
  const core = session.core!;
  const out: Opt[] = [];
  // What's here, then what's in the cells around you (nearest first): picking one walks there and uses it.
  const seen = new Set<string>(), spots: ReturnType<GameCore['spotsNear']>[number][] = [];
  const cx = Math.floor(at.x / 8), cy = Math.floor(at.y / 8);
  const cells = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  for (const [dx, dy] of npcId === undefined ? cells : [[0, 0]]) {
    const p = dx || dy ? { x: (cx + dx) * 8 + 4, y: (cy + dy) * 8 + 4 } : at;
    for (const o of core.spotsNear(p)) { const k = `${o.spot}:${o.verb}:${o.dest ?? ''}`; if (!seen.has(k) && spots.length < 7) { seen.add(k); spots.push(o); } }
  }
  for (const o of spots) {
    const wait = o.wait ?? 0;
    out.push({ label: o.label ?? VERB_LABEL[o.verb], sub: o.why ?? (wait > 0 ? `in ${Math.ceil(wait)} min` : undefined), disabled: !!o.why || wait > 0,
      action: { kind: 'spot', at: o.at, spot: o.spot, verb: o.verb, dest: o.dest, land: o.land } });
  }
  const near = npcId !== undefined ? s.npcs.find((n) => n.id === npcId) : [...s.npcs].sort((a, b) => Math.hypot(a.pos.x - at.x, a.pos.y - at.y) - Math.hypot(b.pos.x - at.x, b.pos.y - at.y))[0];
  if (near && (npcId !== undefined || Math.hypot(near.pos.x - at.x, near.pos.y - at.y) < 7)) {
    for (const v of core.npcVerbs(near.id)) out.push({ label: `${VERB_LABEL[v]}`, sub: near.name, action: { kind: 'npc', npc: near.id, verb: v } });
  }
  return out;
}
function openMenu(opts: Opt[], title?: string) {
  const list = $('menu-list'); list.innerHTML = title ? `<div class="label">${esc(title)}</div>` : '';
  if (!opts.length) { toast('Nothing to do right here.'); return; }
  for (const o of opts) {
    const b = document.createElement('button'); b.className = 'opt'; b.dataset.nav = ''; b.disabled = !!o.disabled;
    b.innerHTML = `<span>${esc(o.label)}</span>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}`;
    b.onclick = () => { if (o.action) session.core!.send({ kind: 'act', action: o.action }); closeMenu(); };
    list.appendChild(b);
  }
  const x = document.createElement('button'); x.className = 'opt'; x.dataset.nav = ''; x.innerHTML = '<span>Never mind</span><small>B / Esc</small>'; x.onclick = () => closeMenu();
  list.appendChild(x);
  session.releaseSteer(); modal = 'menu'; show('hud', 'menu'); input.menuMode = true; refocus();
}
function closeMenu() { if (modal !== 'menu') return; modal = null; show('hud'); input.menuMode = false; }
$('act').onclick = () => act();
function act() {
  const s = session.state; if (!s || s.result) return;
  if (modal === 'menu') return closeMenu();
  openMenu(options(s));
}
function useJoker(i: number) { const s = session.state; if (!s?.jokers[i]) return; session.joker(i); }
function openDraft(jokers: readonly Joker[]) {
  const list = $('draft-list'); list.innerHTML = '';
  for (const j of jokers) {
    const info = JOKER_INFO[j];
    const b = document.createElement('button'); b.className = 'opt'; b.dataset.nav = '';
    b.innerHTML = `<span>${info.icon} ${esc(info.name)}</span><small>${esc(info.text)}</small>`;
    b.onclick = () => { session.pick(j); modal = null; session.paused = false; show('hud'); input.menuMode = false; renderSpeed(); };
    list.appendChild(b);
  }
  closeMenu(); session.releaseSteer(); modal = 'draft'; session.paused = true; show('hud', 'draft'); input.menuMode = true; refocus();
}

input.onTap = (x, y) => {
  const s = session.state;
  if (session.screen !== 'run' || !s || s.result || modal) return;
  const t = stage.pick(x, y); if (!t) return;
  // Tapped someone: their verbs. Tapped a spot: walk there and use it. Otherwise: walk there (the app's control).
  const who = s.npcs.find((n) => Math.hypot(n.pos.x - t.x, n.pos.y - t.y) < 3);
  if (who) return openMenu(options(s, s.runner.pos, who.id), who.name);
  const g = CITY[s.d].grid, to = g.nearestWalkable(t);
  session.core!.send({ kind: 'act', action: { kind: 'walk', to } });
};
input.onZoom = (d) => stage.zoom(d);
input.onButton = (b: Button) => {
  if (input.menuMode) {
    const it = navItems();
    if (b === 'up' || b === 'left') return focusAt(focusIdx - 1);
    if (b === 'down' || b === 'right') return focusAt(focusIdx + 1);
    if (b === 'act') { const el = it[focusIdx] ?? (document.activeElement as HTMLElement); if (el && document.activeElement?.tagName !== 'INPUT') el.click(); return; }
    if (b === 'back') { if (modal === 'menu') return closeMenu(); if (modal === 'pause') return togglePause(); if (session.screen === 'loadout') return toTitle(); }
    if (b === 'pause' && modal === 'pause') return togglePause();
    if (session.screen === 'title' && b === 'pause') return toLoadout();
    return;
  }
  if (session.screen !== 'run') return;
  if (b === 'act') act();
  else if (b === 'joker') useJoker(0);
  else if (b === 'faster') { session.setSpeed(session.speed + 1); renderSpeed(); }
  else if (b === 'slower') { session.setSpeed(session.speed - 1); renderSpeed(); }
  else if (b === 'pause' || b === 'back') togglePause();
};

// ---------- HUD (10 Hz)
let hudAt = 0;
function renderHud(s: SimState, now: number) {
  if (now - hudAt < 100) return; hudAt = now;
  const d = CITY[s.d];
  $('clock').innerHTML = `${clock(s.t)}<small>${d.icon} ${esc(d.name)} · ${s.runner.clues}/${CLUES} shards${exitOpen(s) ? ' · EXIT OPEN' : ` · out after day ${SURVIVE_DAYS}`}</small>`;
  const n = s.runner.needs;
  $('needs').innerHTML = (['thirst', 'hunger', 'energy'] as const).map((k) => `<span>${{ thirst: '💧', hunger: '🍞', energy: '⚡' }[k]} ${k}</span><div class="bar${n[k] < 25 ? ' low' : ''}"><i style="width:${Math.max(0, Math.min(100, n[k]))}%"></i></div>`).join('');
  const chips: string[] = [];
  if (inChase(s)) chips.push('<span class="chip hot">HUNTED</span>');
  else if (huntersHere(s).some((h) => h.mode === 'investigate')) chips.push('<span class="chip">SEARCHING</span>');
  if (s.ping.warned) chips.push('<span class="chip hot">PING SOON</span>');
  if (outOfCharacter(s)) chips.push(`<span class="chip">${s.runner.look === 'hacker' ? '🧥 HACKER CLOTHES' : '👀 ODD'}</span>`);
  else chips.push(`<span class="chip ok">BLENDING IN</span>`);
  if (s.runner.hiding) chips.push('<span class="chip ok">HIDDEN</span>');
  if (s.runner.sleep) chips.push('<span class="chip">ASLEEP</span>');
  if (s.travel) chips.push(`<span class="chip">→ ${esc(CITY[s.travel.to].name)}</span>`);
  $('chips').innerHTML = chips.join('');
  const jk = $('jokers');
  const sig = s.jokers.join() + '|' + Math.floor(s.t / 5);
  if (jk.dataset.sig !== sig) {
    jk.dataset.sig = sig; jk.innerHTML = '';
    s.jokers.forEach((j, i) => {
      const ready = (s.jokerReady[j] ?? 0) <= s.t;
      const b = document.createElement('button'); b.disabled = !ready; b.title = JOKER_INFO[j].text;
      b.innerHTML = `${JOKER_INFO[j].icon}<small>${i === 0 ? (input.source === 'pad' ? 'Ⓧ' : 'Q') : ''}</small>`;
      b.onclick = () => useJoker(i);
      jk.appendChild(b);
    });
  }
  $('act-hint').textContent = input.source === 'pad' ? 'Ⓐ' : input.source === 'touch' ? 'tap' : 'E';
  const st = stage.neon.stats;
  if (st) $('perf').textContent = `${(1000 / Math.max(1, st.frameMs)).toFixed(0)} fps · ${st.calls} draws · ${st.tier}${quality === 'auto' ? ' auto' : ''}\n${st.gpuMB.toFixed(0)} MB gpu · ${(st.tris / 1000).toFixed(0)}k tris`;
}

function onEvents(evs: readonly CoreEvent[], s: SimState) {
  for (const e of evs) {
    if (e.type === 'toast') toast(e.say ? `${e.text} “${e.say}”` : e.text);
    else if (e.type === 'spotted') { $('flash').classList.add('on'); setTimeout(() => $('flash').classList.remove('on'), 700); input.buzz(250, 1); }
    else if (e.type === 'chase' && !e.on) toast('You lost them.');
    else if (e.type === 'ping') { toast('📡 Ping: they know roughly where you are.', true); input.buzz(120, 0.5); }
    else if (e.type === 'call-warn') toast('☎️ Someone is about to call the corp. Get out of sight!', true);
    else if (e.type === 'depart') toast(`On the way to ${CITY[e.to].name}…`);
    else if (e.type === 'draft') openDraft(e.jokers);
    else if (e.type === 'end') { input.buzz(e.kind === 'win' ? 150 : 600, 1); closeMenu(); }
  }
  void s;
}

// ---------- end
function renderEnd(s: SimState) {
  const d = debriefData(s), rt = runTally(s);
  const parts: string[] = [`<h1 class="${d.kind}">${d.heading}</h1>`, `<div class="hint" style="text-align:center">${esc(d.hint)}</div>`];
  for (const x of d.sections) {
    if (x.kind === 'scene') parts.push(`<div class="scene"><div class="sicon">${x.icon}</div><div><b>${esc(x.title)}</b><p>${esc(x.text)}</p>${x.verdict ? `<div class="hint">${esc(x.verdict.text)}</div>` : ''}</div></div>`);
    if (x.kind === 'tips') parts.push(`<div><div class="label">${esc(x.heading ?? '')}</div><ul class="tips">${x.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`);
    if (x.kind === 'facts') parts.push(`<div><div class="label">${esc(x.heading ?? '')}</div>${x.rows.map((r) => `<div>${r.icon} <b>${esc(r.title)}</b>${r.sub ? `<div class="hint">${esc(r.sub)}</div>` : ''}</div>`).join('')}</div>`);
  }
  parts.push(`<div class="stats">${d.stats.map((x) => `<div><b>${esc(x.value)}</b><span>${esc(x.label)}</span></div>`).join('')}</div>`);
  if (session.reward) parts.push(`<div style="padding:10px;border:1px solid var(--line);border-radius:3px"><div class="label">Unlocked · ${esc(session.reward.tag)}</div>${session.reward.icon} <b>${esc(session.reward.name)}</b><div class="hint">${esc(session.reward.text)}</div></div>`);
  parts.push(`<div class="row"><button class="primary" data-nav id="b-again" style="flex:1">Run again</button><button data-nav id="b-title">Title</button></div>`);
  $('end-body').innerHTML = parts.join('');
  $('b-again').onclick = () => toLoadout();
  $('b-title').onclick = () => toTitle();
  show('end'); input.menuMode = true; refocus();
  void rt;
}

// ---------- autopilot (bench, demos): walk to a random street spot every few seconds, stay off the act menus
const autoRng = rngOf(fixedSeed ?? 1234);
let autoAt = 0;
function autopilot(s: SimState, now: number) {
  if (now < autoAt || s.travel || s.result) return;
  autoAt = now + 2500 + autoRng() * 2000;
  const streets = CITY[s.d].streets;
  const near = streets.filter((p) => Math.hypot(p.x - s.runner.pos.x, p.y - s.runner.pos.y) < 48);
  const to = (near.length ? near : streets)[Math.floor(autoRng() * (near.length || streets.length))];
  session.core!.send({ kind: 'act', action: { kind: 'walk', to } });
}

// ---------- bench (perf harness contract: window.__perf with budgets.json checks)
const bench = { t0: 0, measuring: false, intervals: [] as number[], work: [] as number[], draws: 0, inst: 0, tris: 0, frames: 0, firstFrameMs: 0, load: { bytes: 0, requests: 0 }, done: false };
function loadBytes() {
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  let bytes = 0, requests = 0;
  for (const e of [nav, ...res]) { if (!e) continue; requests++; bytes += e.transferSize || e.encodedBodySize || 0; }
  return { bytes, requests };
}
function benchFrame(now: number, dt: number, cpu: number) {
  if (!track || bench.done) return;
  const st = track.update();
  if (!bench.frames++) { bench.firstFrameMs = now; bench.load = loadBytes(); bench.t0 = now; }
  const warm = 3000;
  if (!bench.measuring && now - bench.t0 > warm) bench.measuring = true;
  if (bench.measuring) {
    bench.intervals.push(dt); bench.work.push(cpu);
    bench.draws = Math.max(bench.draws, st.draws); bench.inst = Math.max(bench.inst, st.instances);
    bench.tris = Math.max(bench.tris, stage.neon.renderer.info.render.triangles);
  }
  if (bench.measuring && now - bench.t0 > warm + benchSecs * 1000) finishBench();
}
function finishBench() {
  bench.done = true;
  const st = track!.update();
  const pct = (a: number[], p: number) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
  const r1 = (x: number) => Math.round(x * 10) / 10, mb = (b: number) => Math.round((b / 1048576) * 10) / 10;
  const gl = stage.neon.renderer.getContext() as WebGL2RenderingContext;
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  const software = /swiftshader|llvmpipe|software|basic render/i.test(gpu);
  const measured = bench.intervals.reduce((a, b) => a + b, 0);
  const s = session.state;
  const result: Result & { slice?: unknown } = {
    scene: 'slice', tierRequested: quality, tierFinal: stage.neon.stats.tier, tierChanges: [], label: qs.get('label') ?? '', ua: navigator.userAgent, gpu, softwareGpu: software, gpuTimer: false,
    viewport: `${innerWidth}x${innerHeight}@${r1(devicePixelRatio)}`, pixelRatio: stage.neon.plan.dpr, drawingBuffer: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`,
    frames: bench.intervals.length, seconds: r1(measured / 1000),
    metrics: {
      fps: r1(bench.intervals.length / (measured / 1000)), frameMsP50: r1(pct(bench.intervals, 0.5)), frameMsP95: r1(pct(bench.intervals, 0.95)), frameMsP99: r1(pct(bench.intervals, 0.99)),
      cpuMsP50: r1(pct(bench.work, 0.5)), cpuMsP95: r1(pct(bench.work, 0.95)), gpuMsP95: null, workMsP95: r1(pct(bench.work, 0.95)),
      drawCalls: bench.draws, instances: bench.inst, triangles: bench.tris,
      gpuMB: mb(st.peakBytes), gpuTexMB: mb(st.textureBytes), gpuBufMB: mb(st.bufferBytes), gpuRbMB: mb(st.renderbufferBytes), gpuBackbufferMB: mb(st.backbufferBytes),
      firstLoadMB: Math.round((bench.load.bytes / 1048576) * 100) / 100, firstLoadRequests: bench.load.requests, firstFrameMs: Math.round(bench.firstFrameMs),
    },
    checks: [], gpuTop: track!.top(),
    slice: s ? { district: CITY[s.d].key, people: stage.crowd.count, clock: clock(s.t), result: s.result?.kind ?? null } : null,
  };
  result.checks = evaluate(result, budgetsJson as unknown as Budgets, qs.get('timing') === '0');
  (window as unknown as { __perf: unknown }).__perf = result;
}

// ---------- the bot's whole run (end screen demo): the same rules, played by core/src/bot.ts
function demoEnd(kind: 'win' | 'caught') {
  let seed = fixedSeed ?? (kind === 'win' ? 2 : 5), last: SimState | null = null;
  for (let tries = 0; tries < 40; tries++, seed++) {
    const box: { s: SimState | null } = { s: null };
    playRun(seed, SURVIVE_DAYS + 1, (x) => { box.s = x; });
    if (box.s?.result?.kind === kind) { last = box.s; break; }
  }
  if (!last) return false;
  session.adopt(last, seed);
  stage.orbit = false; stage.hood = HOODS[session.meta.you.hood].c;
  stage.draw(last, [{ type: 'end', t: last.t, kind, text: '' }], 0, 0, 0);
  session.finish();
  renderEnd(last);
  return true;
}

// ---------- main loop
let last = performance.now(), t0 = last;
function frame(now: number) {
  const dtMs = Math.min(100, now - last); last = now;
  const timeS = still ? 3.0 : (now - t0) / 1000;
  input.poll(now);
  track?.frameReset();
  const c0 = performance.now();
  if (session.screen === 'run' && session.state) {
    const s = session.state;
    if (!modal) {
      const v = input.steer();
      if (Math.hypot(v.x, v.y) > 0.08) session.steer(screenToTiles(v, stage.yaw));
      else session.releaseSteer();
      if (auto) autopilot(s, now);
    } else session.releaseSteer(); // a menu is open: the stick drives the menu, not the runner
    const evs = session.frame(dtMs);
    onEvents(evs, s);
    stage.draw(s, evs, session.core?.alpha ?? 0, dtMs / 1000, timeS);
    if ((session.screen as string) === 'end') renderEnd(s); // finish() flipped it (after the close-up beat)
    else renderHud(s, now);
  } else if (session.screen === 'end' && session.state) {
    stage.draw(session.state, [], 0, dtMs / 1000, timeS);
  } else if (preview) {
    preview.advance((dtMs / 1000) * 4);
    if (preview.state.result) newPreview();
    stage.draw(preview.state, [], 0, dtMs / 1000, timeS);
  }
  benchFrame(now, dtMs, performance.now() - c0);
  requestAnimationFrame(frame);
}

async function boot() {
  stage.resize(innerWidth, innerHeight);
  await stage.loadAssets(new URL('basis/', document.baseURI).href);
  $('loading').remove();
  const go = qs.get('go') ?? (benchSecs > 0 ? 'run' : null);
  const end = qs.get('end') as 'win' | 'caught' | null;
  if (end) { if (!demoEnd(end)) toTitle(); }
  else if (go === 'run') { startRun(); }
  else if (go === 'loadout') { toTitle(); toLoadout(); }
  else toTitle();
  requestAnimationFrame(frame);
}
boot().catch((e) => { $('loading').textContent = `Could not start: ${e?.message ?? e}`; (window as unknown as { __perf: unknown }).__perf = { error: String(e?.stack ?? e) }; console.error(e); });
(window as unknown as { __slice: unknown }).__slice = { session, stage, THREE };
