// Survival PoC UI: isometric city view, Sims-inspired HUD, radial menu and city map.
// Rules live in ./sim, drawing in ./render.
import './survival.css';
import { CITY, ROADS, kindOf, KINDS } from './city';
import { Appearance, HAIR_LEN, HAIR_NAME, Meta, PERKS, PerkKey, RANKS, Reward, RunSetup, Settled, TRAITS, Trait, claim, parseMeta, planRun, offerTitle, rewardInfo, settle } from './meta';
import { Cell, Pos, SCALE, centre, dist, roomAt } from './world';
import {
  CLUES, SLEEP_FF, IDLE_FF, LETHAL, MIN_PER_SEC, MOOD_ICON, SURVIVE_DAYS, EXIT_AT, TRAVEL_MIN, VERB_LABEL,
  Action, Need, NpcVerb, SimState, SpotOption,
  dayOf, handSize, JOKER_INFO, Joker, PING, TIERS,  nightK, torchOn, pickJoker, useJoker, cancel, clock, cluesIn, district, endTalk, tier, exitOpen, grid, hour, huntersHere, mood, newSim, npcVerbs, queue, spotsNear, tick,
  inChase, outfitKnown,
} from './sim';
import { debrief, esc, mainCause, playIntro } from './story';
import * as sfx from './audio';
import { start3D } from './host3d';
import { SPEED_MULT, baseTw, Bubble, View, drawnNpcs, drawWorld, isShop, portrait, resetAnims, tileToCell, toCell, toScreen } from './render';

const LOOK = { worker: ['💼', 'Office worker'], cleaner: ['🧹', 'Street cleaner'], visitor: ['📷', 'Tourist'], local: ['🛍️', 'Local'], hacker: ['🕶️', 'Hacker (stands out!)'] } as const;
const VERB_ICON: Record<string, string> = {
  chat: '💬', food: '🍔', water: '💧', couch: '🛋️', copy: '🪞', lift: '🚗',
  drink: '⛲', search: '🗑️', sleep: '💤', pickup: '💾', leave: '🚪', go: '🧭', walk: '👣',
  hop: '🤸', hide: '🫣', tip: '☎️', read: '📌', swap: '👕', leftovers: '🥐', tap: '🚰',
  browse: '🛒', restroom: '🚻', dryer: '🧺', nap: '💤', news: '📰', soup: '🍲', bed: '🛏️', sink: '🚰', order: '☕', sit: '🪑', relax: '🌳',
};
const SPOT_TITLE: Record<string, string> = {
  fountain: '⛲ Fountain', bin: '🗑️ Dumpster', bench: '🪑 Bench', park: '🌳 Park', clue: '💾 Dead drop', exit: '🚪 Backdoor', gate: '🛣️ Road out', subway: '🚇 Subway', van: '🚚 Delivery van',
  fence: '🚧 Fence', phone: '☎️ Phone booth', board: '📌 Notice board', clothes: '👕 Clothes bin', cafe: '☕ Café', shop: '🏪 Corner shop',
  cafeIn: '☕ Café (inside)', laundry: '🧺 Laundromat', library: '📚 Library', shelter: '🛏️ Night shelter',
};

// ---------- meta-progression (decisions 79–84) ----------
const META_KEY = 'survive.meta';
let meta: Meta = parseMeta((() => { try { return localStorage.getItem(META_KEY); } catch { return null; } })());
const saveMeta = () => { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* private mode */ } };
let runSeed = Date.now() % 1e9;
let setup: RunSetup = planRun(meta, runSeed);
let s: SimState = newSim(runSeed, setup);
/** Screens outside a run: title, briefing, debrief, spoils. */
let screen: 'title' | 'brief' | 'result' | 'spoils' | 'none' = 'title';
let spoils: { settled: Settled; cards: Reward[]; got: Reward[]; result: string } | null = null;
let speed = 0;
let started = false;
let zoom = 0;
let mapOpen = false;
type MenuItem = { icon: string; label: string; run: () => void; keepOpen?: boolean; locked?: boolean };
type Menu = { at: () => Pos; title: string; sub?: string; items: MenuItem[] };
/** A menu, or a live one that's rebuilt as things change (a conversation unlocking options). */
let menu: Menu | (() => Menu | null) | null = null;
const curMenu = (): Menu | null => (typeof menu === 'function' ? menu() : menu);
/** Start heading to what you tapped while you pick an option. */
function approach(to: Pos) { queue(s, { kind: 'walk', to: grid(s).nearestWalkable(to) }); if (speed === 0) speed = 1; }

const app = document.getElementById('app')!;
app.innerHTML = `
<div class="game" id="board">
  <canvas id="view3d"></canvas>
  <canvas id="view"></canvas>
  <header class="hud" id="hud">
    <div class="glass bar1">
      <div class="time"><span id="sun">☀️</span><b id="clock"></b><small id="day"></small></div>
      <div class="place" id="place"></div>
      <div class="pill" id="wanted"></div>
      <div class="pill" id="clues"></div>
      <div class="pill ping" id="ping"></div>
    </div>
    <div class="glass bar2">
      <div class="me" id="me"></div>
      <div class="needs" id="needs"></div>
    </div>
  </header>
  <div id="toasts" class="toasts"></div>
  <footer class="dock glass" id="dock">
    <div class="tipcard" id="tipcard"></div>
    <div class="sheet" id="sheet"></div>
    <div class="doing" id="doing"></div>
    <div class="dockrow">
      <div class="tools">
        <button class="tool" id="logbtn" title="What happened">📜<i id="unread"></i></button>
        <button class="tool" id="mapbtn" title="City map">🗺️</button>
      </div>
      <div class="speeds" id="speeds"></div>
      <button class="jbtn" id="jokerbtn" title="Jokers">🃏<i id="jcount"></i></button>
    </div>
  </footer>
  <div id="jlay" class="jlay"></div>
  <div id="citymap" class="citymap"></div>
  <div id="log" class="log"></div>
  <div class="lb t"></div><div class="lb b"></div>
  <div id="loccard" class="loccard"></div>
  <div id="beat" class="beat"></div>
  <div id="fx" class="fx"></div>
</div>
<div id="cover" class="cover"></div>
<div id="flash" class="flash"></div>
<div id="alertbar" class="alertbar">🚨 SPOTTED! RUN!</div>`;
const $ = (id: string) => document.getElementById(id)!;
const board = $('board'), canvas = $('view') as HTMLCanvasElement;
// The 3D world draws under the 2D canvas, which then has to be see-through; without WebGL 2 the game stays 2D and opaque (decision 74).
const view3d = $('view3d') as HTMLCanvasElement, is3D = !!start3D(view3d);
if (!is3D) view3d.style.display = 'none';
const ctx = canvas.getContext('2d', { alpha: is3D })!;

const view: View = { w: 1, h: 1, tw: 64, cam: { x: 0, y: 0 }, cy: 0, top: 0, bottom: 1 };
function fit() {
  const r = board.getBoundingClientRect();
  const dpr = Math.min(1.5, devicePixelRatio || 1); // 1.5× is crisp on phones at ~45% fewer pixels than 2× (decision 74)
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view.w = r.width;
  view.h = r.height;
}
addEventListener('resize', fit);
/** Zoom steps: each one 1.3× closer, then back out (decision 72). */
const ZOOMS = [1.4, 1.4 * 1.3, 1.4 * 1.3 * 1.3];
/**
 * Cinematic zoom (decision 78): a run opens from far out and glides in; when it ends the camera
 * pushes in close on you before the end screen. Both take ~2.6 s with a smooth ease.
 */
const CINE = { start: 0.2, end: 2.4, ms: 2600 };
let cine: { from: number; to: number; t0: number } | null = null, cineVal = 1, endAt = 0;
const ease = (t: number) => t * t * (3 - 2 * t);
function cineZoom(now: number) {
  if (!cine) return cineVal;
  const k = Math.min(1, (now - cine.t0) / CINE.ms);
  cineVal = cine.from + (cine.to - cine.from) * ease(k);
  if (k >= 1) cine = null;
  return cineVal;
}
const cineIn = () => { cineVal = CINE.start; cine = { from: CINE.start, to: 1, t0: performance.now() }; };
/** Chase zoom: 25% closer while you're chased (playtest feedback). */
let chaseZ = 1, chaseAt = 0;
function chaseZoom(now: number) {
  const dt = Math.min(100, Math.max(0, now - chaseAt)); chaseAt = now;
  const want = inChase(s) && !s.result && !s.travel ? 1.25 : 1;
  chaseZ += (want - chaseZ) * Math.min(1, dt / (want > chaseZ ? 200 : 500));
  if (Math.abs(want - chaseZ) < 0.002) chaseZ = want; // settle exactly, so cached sprites are used again
  return chaseZ;
}
const tw = () => { const now = performance.now(); return baseTw(view.w, view.h) * ZOOMS[zoom % ZOOMS.length] * cineZoom(now) * chaseZoom(now); };

// ---------- HUD ----------
/** Write to the DOM only when the value changed: no style or layout work on quiet frames (decision 74). */
function put(el: HTMLElement, k: 'innerHTML' | 'textContent' | 'className', v: string) { if (el.dataset[k] !== v) { el[k] = v; el.dataset[k] = v; } }
function renderHud() {
  const h = hour(s.t);
  put($('sun'), 'textContent', h >= 21 || h < 6 ? '🌙' : h >= 18 ? '🌆' : h < 8 ? '🌅' : '☀️');
  const [day, time] = clock(s.t).split(' · ');
  put($('clock'), 'textContent', time);
  put($('day'), 'textContent', `${day.replace('Day ', 'D')}/${SURVIVE_DAYS}${exitOpen(s) ? ' 🚪' : ''}`);
  const d = CITY[s.d];
  put($('place'), 'innerHTML', s.travel
    ? `<span>${{ walk: '🚶', lift: '🚗', subway: '🚇', van: '🚚' }[s.travel.mode]}</span><b>${CITY[s.travel.to].name}</b>`
    : `<span>${d.icon}</span><b>${d.name}</b>`);
  put($('wanted'), 'innerHTML', `<span class="stars">${[0, 1, 2].map((i) => `<i class="${i < s.wanted ? 'on' : ''}">★</i>`).join('')}</span>`);
  $('wanted').classList.toggle('hot', s.wanted > 0);
  put($('clues'), 'innerHTML', `💾<b>${s.runner.clues}/${CLUES}</b>`);
  // Ping countdown: amber when it's close, red when it just fired.
  const left = s.ping.next - s.t;
  const fresh = s.ping.last && s.t - s.ping.last.t < 20;
  const pc = $('ping');
  // A hunter following you here (decision 85) takes over the chip with a red countdown.
  const tail = !s.travel && s.leads.filter((l) => l.d === s.d).sort((x, y) => x.knownAt - y.knownAt)[0];
  if (tail) {
    const m = Math.max(0, tail.knownAt - s.t);
    put(pc, 'className', 'pill ping fired');
    put(pc, 'innerHTML', `👣<b>${Math.floor(m)}:${String(Math.floor((m % 1) * 60)).padStart(2, '0')}</b>`);
  } else {
    put(pc, 'className', `pill ping${fresh ? ' fired' : s.ping.warned ? ' soon' : ''}`);
    put(pc, 'innerHTML', fresh ? '📡<b>PING</b>' : `📡<b>${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}</b>`);
  }
  renderJokers();
  // A fresh draft opens the joker overlay once.
  if (s.draft && draftShown !== s.draft && !tip && !jOpen) { draftShown = s.draft; openJokers(); }
  const sp = $('speeds');
  if (!sp.childElementCount)
    ['❚❚', '▶', '▶▶'].forEach((label, i) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.title = ['Pause', 'Normal speed', 'Fast forward'][i];
      b.onclick = (e) => { e.stopPropagation(); speed = i; sfx.sfx('speed'); };
      sp.appendChild(b);
    });
  // Tips pause the game: show it.
  Array.from(sp.children).forEach((b, i) => b.classList.toggle('on', (tip || (!s.travel && (mapOpen || logOpen || jOpen)) ? 0 : speed) === i));

  const r = s.runner;
  const bar = (n: Need, icon: string, name: string) => {
    const v = Math.round(Math.max(0, r.needs[n]));
    const since = r.emptySince[n];
    const hue = Math.round((v / 100) * 120);
    const left = since !== null ? Math.max(0, LETHAL[n] - (s.t - since)) : 0;
    return `<div class="need${since !== null ? ' empty' : ''}" title="${name}"><span class="ni">${icon}</span><div class="bar"><div style="width:${since !== null ? 100 : v}%;background:${since !== null ? '#ff3b3b' : `hsl(${hue} 72% 52%)`}"></div>${since !== null ? `<em>${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}</em>` : ''}</div></div>`;
  };
  put($('needs'), 'innerHTML', bar('thirst', '💧', 'Thirst') + bar('hunger', '🍔', 'Hunger') + bar('energy', '😴', 'Energy'));
  put($('me'), 'innerHTML', `<div class="avatar ${r.look}">${LOOK[r.look][0]}</div><small>${LOOK[r.look][1].replace(' (stands out!)', '')}</small>`);
  $('me').classList.toggle('hot', outfitKnown(s));
  $('me').title = outfitKnown(s) ? 'Hunters know this outfit' : 'Hunters don\'t know this outfit';
  // Night only: how lit you are (decision 99).

  // What you're doing right now (tap ✕ to stop).
  const a = r.queue[0];
  const doing = $('doing');
  const sig = JSON.stringify([a, !!r.sleep, r.hiding, !!s.travel, !!s.escort, a ? '' : hint()]);
  if (doing.dataset.sig !== sig) {
    doing.dataset.sig = sig;
    doing.innerHTML = '';
    const label = s.travel ? `Travelling to ${CITY[s.travel.to].name}`
      : s.escort && !a ? (s.escort.lift !== undefined ? 'Walking to their car (keep up!)' : s.escort.npc === null ? 'Heading to the safehouse (stay unseen)' : 'Walking to their place (keep up!)')
      : r.hiding && !a ? 'Hiding in a dumpster'
      : r.sleep ? (r.sleep.quality === 'couch' ? 'Sleeping on a couch' : 'Sleeping rough')
      : !a ? hint()
      : a.kind === 'walk' ? 'Walking' : a.kind === 'npc' ? `${VERB_LABEL[a.verb]} (${s.npcs[a.npc]?.role ?? ''})` : (a as SpotOption).label ?? VERB_LABEL[a.verb];
    const icon = s.travel ? '🧭' : s.escort && !a ? (s.escort.lift !== undefined ? '🚗' : s.escort.npc === null ? '🏠' : '🛋️') : r.hiding && !a ? '🫣' : r.sleep ? '💤' : !a ? '👆' : a.kind === 'walk' ? '👣' : VERB_ICON[a.verb];
    doing.innerHTML = `<span class="di">${icon}</span><span class="dl">${label}</span>`;
    doing.classList.toggle('idle', !a && !r.sleep && !r.hiding && !s.travel);
    if ((a || r.sleep || r.hiding) && !s.travel) {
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
  if (r.look === 'hacker') return "Every hunter has your photo. Borrow a local's look 🪞";
  if (r.needs.thirst < 30) return 'Thirsty: find a ⛲ fountain or ask someone for water';
  if (r.needs.hunger < 30) return 'Hungry: ask someone for food or search a 🗑️ bin';
  const h = hour(s.t);
  if ((h >= 21 || h < 6) && r.needs.energy < 60) return 'Late: a 🛏️ shelter bed, a 🪑 bench, or ask a 🙂 person for a couch';
  if (r.clues < CLUES && cluesIn(s, s.d)) return 'A 📶 shard signal is close by. Sweep the area';
  if (r.clues < CLUES) return 'No signal here. The 🗺️ map shows where shards broadcast';
  if (s.exit.d !== s.d) return `Head to ${CITY[s.exit.d].name}: the backdoor opens there at ${EXIT_AT}`;
  return exitOpen(s) ? 'The 🚪 backdoor is open. Go!' : `Hold out: the 🚪 backdoor opens at ${EXIT_AT}`;
}

// ---------- jokers ----------
const JOKER_SHORT: Record<Joker, string> = { reveal: 'See every hunter 90 min+', decoy: 'Next ping hits a decoy', blackout: 'Hunters ⅓ sight 45 min', smoke: 'Ends every chase', safehouse: 'A bed for the night', scan: 'Pinpoint a shard' };
let draftShown: unknown = null;
/** Joker overlay (decision 71): one button pauses the game and lays out your hand; tap a card to read it, confirm to play. */
let jOpen = false, jSel: { kind: 'hand' | 'draft'; i: number } | null = null, jSig = '';
function openJokers() {
  sfx.sfx('cards');
  if (jOpen || s.travel || s.result) return;
  jOpen = true; menu = null;
  jSel = s.draft ? { kind: 'draft', i: 0 } : s.jokers.length ? { kind: 'hand', i: 0 } : null;
}
function closeJokers() { if (!jOpen) return; jOpen = false; jSel = null; if (speed === 0) speed = 1; }
function renderJokers() {
  const n = s.jokers.length;
  const b = $('jokerbtn');
  put($('jcount'), 'textContent', s.draft ? '!' : String(n));
  b.classList.toggle('new', !!s.draft);
  b.classList.toggle('none', !n && !s.draft);
  const el = $('jlay');
  el.classList.toggle('open', jOpen);
  if (!jOpen) { jSig = ''; return; }
  const sig = JSON.stringify([s.jokers, s.draft, jSel]);
  if (sig === jSig) return;
  jSig = sig;
  const card = (j: Joker, kind: 'hand' | 'draft', i: number) => {
    const on = jSel?.kind === kind && jSel.i === i, info = JOKER_INFO[j];
    return `<button class="jcard${on ? ' on' : ''}" data-k="${kind}" data-i="${i}"><span class="ji">${info.icon}</span><b>${info.name}</b><small>${JOKER_SHORT[j]}</small></button>`;
  };
  const empty = Array.from({ length: Math.max(0, handSize(s) - n) }, () => '<div class="jcard empty"><span class="ji">＋</span><small>Recover a 💾 shard to draft one</small></div>').join('');
  const sel = jSel && (jSel.kind === 'draft' ? s.draft?.[jSel.i] : s.jokers[jSel.i]);
  const info = sel ? JOKER_INFO[sel] : null;
  el.innerHTML = `<div class="jpanel">
    <div class="jhead"><div><b>🃏 Jokers</b><small>⏸ Game paused</small></div><button class="jx" id="jx">✕</button></div>
    ${s.draft ? `<h4>New joker: pick one</h4><div class="jrow">${s.draft.map((j, i) => card(j, 'draft', i)).join('')}</div>` : ''}
    <h4>Your hand · ${n}/${handSize(s)}</h4><div class="jrow">${s.jokers.map((j, i) => card(j, 'hand', i)).join('')}${empty}</div>
    ${info && sel ? `<div class="jdetail"><span class="ji big">${info.icon}</span><div><b>${info.name}</b><p>${info.text} One use.</p></div></div>
      <button class="cta" id="jgo">${jSel!.kind === 'draft' ? `Take ${info.name}` : `Play ${info.name}`}</button>` : '<p class="jhint">Tap a card to read what it does.</p>'}
  </div>`;
  el.querySelectorAll<HTMLElement>('.jcard[data-k]').forEach((c) => {
    c.onclick = (e) => { e.stopPropagation(); jSel = { kind: c.dataset.k as 'hand' | 'draft', i: Number(c.dataset.i) }; };
  });
  ($('jx')).onclick = (e) => { e.stopPropagation(); closeJokers(); };
  const go = el.querySelector('#jgo') as HTMLElement | null;
  if (go) go.onclick = (e) => {
    e.stopPropagation();
    if (!jSel) return;
    // Taking a new joker closes the menu; the joker button glows a moment to show where it went (playtest feedback).
    if (jSel.kind === 'draft' && s.draft) {
      pickJoker(s, s.draft[jSel.i]); closeJokers();
      const b = $('jokerbtn'); b.classList.remove('took'); void b.offsetWidth; b.classList.add('took');
      setTimeout(() => b.classList.remove('took'), 1000);
      return;
    }
    useJoker(s, jSel.i);
    closeJokers();
  };
}
$('jokerbtn').onclick = (e) => { e.stopPropagation(); if (jOpen) closeJokers(); else openJokers(); };
$('jlay').onclick = (e) => { e.stopPropagation(); if (e.target === $('jlay')) closeJokers(); };

// ---------- sound for what happens (decision 89) ----------
/** Outcome sounds keyed by the toast's leading emoji; speech gets a Simlish voice. */
const TOAST_FX: Record<string, string> = {
  '💧': 'drink', '🚰': 'tap_water', '🚻': 'tap_water', '🗑️': 'rummage', '🍲': 'slurp', '🥐': 'eat', '☕': 'eat', '🍔': 'eat', '🛏️': 'sleep', '💤': 'sleep',
  '🃏': 'joker', '🎭': 'joker', '🌑': 'joker', '💨': 'joker', '☎️': 'phone', '🧺': 'dryer', '🫣': 'hide', '🪞': 'mirror', '🤸': 'hop', '🤢': 'bad',
  '🛒': 'shop', '🏪': 'shop', '🛋️': 'love', '😍': 'love', '🚪': 'door', '🚕': 'lift', '🙂': 'gift', '🎁': 'gift', '😤': 'no', '🙅': 'no', '🔍': 'paper', '📚': 'paper',
  '📰': 'paper', '📌': 'paper', '👕': 'cloth', '👋': 'wake', '⏳': 'locked', '🧩': 'pickup', '💾': 'pickup',
};
function toastSound(t: { text: string; who?: { kind: 'npc' | 'hunter'; id: number }; say?: string }) {
  const key = Object.keys(TOAST_FX).find((k) => t.text.startsWith(k));
  if (key) sfx.sfx(TOAST_FX[key]); else if (!t.who) sfx.sfx('toast');
  if (t.who && t.say) {
    const words = t.say.split(/\s+/).length, syl = Math.max(2, Math.min(7, Math.round(words * 0.9)));
    const grumpy = /😤|🙅|😠|no\b|leave me|go away|not/i.test(t.text + t.say), happy = /!|😍|🙂|♥|sure|of course|take/i.test(t.say);
    if (t.who.kind === 'hunter') sfx.voice(92, syl, 'grumpy');
    else { const n = s.npcs[t.who.id]; const pitch = 150 + ((n?.id ?? 0) * 37 % 9) * 14 + (n?.role === 'worker' ? -20 : 0); setTimeout(() => sfx.voice(pitch, syl, grumpy ? 'grumpy' : happy ? 'happy' : 'flat'), 60); }
  }
}
/** Footsteps, doors and trips, from how you move. */
let stepAcc = 0, lastStepAt = 0, lastPos: Pos | null = null, lastCell = '', lastTravel: unknown = null;
function movementSound(now: number) {
  const r = s.runner;
  if (s.travel !== lastTravel) {
    if (s.travel) sfx.sfx(({ walk: 'gate', subway: 'subway', lift: 'lift', van: 'van' } as const)[s.travel.mode]);
    lastTravel = s.travel;
  }
  if (s.travel || s.result || !started) { lastPos = null; return; }
  if (lastPos) stepAcc += dist(lastPos, r.pos);
  lastPos = { ...r.pos };
  const cell = grid(s).cellAt(r.pos) as string;
  if (cell === 'd' && lastCell !== 'd') sfx.sfx('door', 0.15);
  lastCell = cell;
  if (stepAcc >= 3 && now - lastStepAt > 240 && !r.sleep && !r.hiding) {
    stepAcc = 0; lastStepAt = now;
    sfx.step(['P', 'B', 'f'].includes(cell) ? 'grass' : ['i', 'c', 'l', 'y', 'z', 'd'].includes(cell) ? 'floor' : 'street');
  }
  if (stepAcc > 6) stepAcc = 3;
}
/** The score follows the situation (decision 89). */
function musicFor(): sfx.MusicState {
  const r = s.runner, here = huntersHere(s);
  if (s.result) return 'off';
  if (here.some((h) => h.mode === 'chase')) return 'chase';
  if (r.sleep) return 'sleep';
  if (here.some((h) => h.mode === 'investigate' || h.suspicion >= 40) || s.ping.warned) return 'tension';
  if (r.hiding || ['i', 'c', 'l', 'y', 'z'].includes(grid(s).cellAt(r.pos) as string)) return 'hidden';
  const h = hour(s.t);
  return h >= 21 || h < 6 ? 'night' : 'day';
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
    toastSound(t);
    if (!t.text) continue; // a reaction: bubble only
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
  placeToasts();
}
/** Toasts sit in the top or bottom slot of the map band, whichever covers none of you, people, hunters or your tap target. */
let toastSlot: 'top' | 'bottom' = 'top';
function placeToasts() {
  const box = $('toasts');
  if (!box.childElementCount) return;
  const br = board.getBoundingClientRect();
  const hudB = $('hud').getBoundingClientRect().bottom - br.top, dockT = $('dock').getBoundingClientRect().top - br.top;
  const h = box.getBoundingClientRect().height + 8;
  const cm = curMenu();
  const pts = [s.runner.pos, ...s.npcs.map((n) => n.pos), ...huntersHere(s).map((x) => x.pos), ...(cm ? [cm.at()] : []), ...(s.runner.path.length ? [s.runner.path[s.runner.path.length - 1]] : [])]
    .map((p) => { const c = tileToCell(p); return toScreen(view, c.x, c.y); });
  const hits = (y0: number, y1: number) => pts.filter((p) => p.y - 46 < y1 && p.y + 6 > y0 && p.x > 0 && p.x < view.w).length;
  const top = hits(hudB + 6, hudB + 6 + h) * 3 + (toastSlot === 'top' ? 0 : 1), bottom = hits(dockT - 6 - h, dockT - 6) * 3 + (toastSlot === 'bottom' ? 0 : 1);
  toastSlot = bottom < top ? 'bottom' : 'top';
  box.classList.toggle('low', toastSlot === 'bottom');
  box.style.top = toastSlot === 'top' ? `${hudB + 6}px` : `${dockT - 6 - h + 8}px`;
}

// ---------- choice sheet (docked above your needs, never over the map) ----------
let sheetFor: unknown = null;
function renderSheet() {
  const sh = $('sheet');
  const m = curMenu();
  if (typeof menu === 'function' && !m) menu = null;
  $('dock').classList.toggle('choosing', !!m && !tip);
  if (!m) { sheetFor = null; sh.dataset.shape = ''; sh.dataset.title = ''; return; }
  const sig = JSON.stringify([m.title, m.sub, m.items.map((i) => i.label + i.locked)]);
  if (sheetFor === sig) return;
  // Same menu, only labels or locks changed (a cooldown ticking, a new look): update the buttons in place,
  // so nothing flashes or re-animates.
  const shape = JSON.stringify([m.title, m.sub, m.items.map((i) => i.icon)]);
  const wire = (b: HTMLButtonElement, it: MenuItem) => {
    b.classList.toggle('locked', !!it.locked); b.disabled = !!it.locked;
    b.onclick = (e) => {
      e.stopPropagation();
      if (it.locked) { sfx.sfx('locked'); return; }
      sfx.sfx('tap');
      it.run();
      if (!it.keepOpen) { menu = null; if (speed === 0) speed = 1; }
    };
  };
  sheetFor = sig;
  if (sh.dataset.shape === shape) {
    sh.querySelectorAll<HTMLButtonElement>('.opts button').forEach((b, i) => {
      const it = m.items[i], em = b.querySelector('em')!;
      if (em.textContent !== it.label) em.textContent = it.label;
      wire(b, it);
    });
    return;
  }
  const grow = sh.dataset.title === m.title;
  sh.dataset.shape = shape; sh.dataset.title = m.title;
  if (!grow) sfx.sfx('open');
  sh.innerHTML = `<div class="sh"><div><b>${m.title}</b>${m.sub ? `<small>${m.sub}</small>` : ''}</div><button class="x" title="Close">✕</button></div><div class="opts"></div>`;
  (sh.querySelector('.x') as HTMLElement).onclick = (e) => { e.stopPropagation(); menu = null; sfx.sfx('close'); };
  const opts = sh.querySelector('.opts')!;
  m.items.forEach((it, i) => {
    const b = document.createElement('button');
    b.innerHTML = `<span>${it.icon}</span><em></em>`;
    b.querySelector('em')!.textContent = it.label;
    b.style.animation = grow ? 'none' : '';
    b.style.animationDelay = `${i * 30}ms`;
    wire(b, it);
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
  l.innerHTML = `<div class="logcard"><div class="maphead"><div><b>📜 What happened</b><small>⏸ Game paused</small></div><div class="sndrow"><button id="logmus">${sfx.musicOn ? '🎵' : '🎵̸'}</button><button id="logsnd">${sfx.soundOn ? '🔊' : '🔇'}</button><button id="logclose">✕</button></div></div><ol>${s.toasts.slice().reverse()
    .map((t) => `<li><time>${clock(t.t).split(' · ')[1]}</time>${t.text || `💬 “${t.say}”`}</li>`).join('') || '<li>Nothing yet.</li>'}</ol></div>`;
  (l.querySelector('#logclose') as HTMLElement).onclick = (e) => { e.stopPropagation(); logOpen = false; };
  // Music and sound toggles live here during a run (decision 89).
  const lm = l.querySelector('#logmus') as HTMLElement, ls = l.querySelector('#logsnd') as HTMLElement;
  lm.onclick = (e) => { e.stopPropagation(); lm.textContent = sfx.toggleMusic() ? '🎵' : '🎵̸'; lm.classList.toggle('off', !sfx.musicOn); };
  ls.onclick = (e) => { e.stopPropagation(); ls.textContent = sfx.toggleSound() ? '🔊' : '🔇'; };
  lm.classList.toggle('off', !sfx.musicOn);
}
$('logbtn').onclick = (e) => { e.stopPropagation(); sfx.sfx('paper'); logOpen = !logOpen; unread = 0; mapOpen = false; };
$('log').onclick = (e) => { e.stopPropagation(); logOpen = false; };

// ---------- city map ----------
function renderMap() {
  const m = $('citymap');
  m.classList.toggle('open', mapOpen || !!s.travel);
  if (!(mapOpen || s.travel)) { m.dataset.sig = ''; return; }
  const tr = s.travel;
  const W = 340, H = 420;
  const P = (id: number) => ({ x: CITY[id].map.x * W, y: CITY[id].map.y * H });
  // Built once per trip or change; the moving marker and the countdown update in place every frame,
  // so nothing re-animates (decision 73: the old map rebuilt every game minute and the marker jumped).
  const sig = JSON.stringify([s.d, tr?.to, tr?.depart, s.runner.clues, s.clues.length, mapOpen]);
  if (m.dataset.sig === sig) {
    if (tr) {
      const f = Math.min(1, Math.max(0, (s.t - tr.depart) / (tr.arrive - tr.depart)));
      const a = P(tr.from), b = P(tr.to), dot = m.querySelector('#trdot');
      dot?.setAttribute('cx', String(a.x + (b.x - a.x) * f));
      dot?.setAttribute('cy', String(a.y + (b.y - a.y) * f));
      const eta = m.querySelector('#eta');
      if (eta) eta.textContent = `Arriving in ${Math.max(0, Math.ceil(tr.arrive - s.t))} min`;
    }
    return;
  }
  m.dataset.sig = sig;
  const roads = ROADS.map(([a, b]) => `<line x1="${P(a).x}" y1="${P(a).y}" x2="${P(b).x}" y2="${P(b).y}" class="road"/>`).join('');
  const subwayIds = CITY.filter((c) => c.hasSubway).map((c) => c.id);
  const metro = subwayIds.map((id, i) => (i ? `L${P(id).x + 8},${P(id).y + 8}` : `M${P(id).x + 8},${P(id).y + 8}`)).join(' ');
  let dot = '';
  if (tr) {
    const f = Math.min(1, (s.t - tr.depart) / (tr.arrive - tr.depart));
    const a = P(tr.from), b = P(tr.to);
    dot = `<circle class="me" id="trdot" cx="${a.x + (b.x - a.x) * f}" cy="${a.y + (b.y - a.y) * f}" r="9"/>`;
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
      ${rum ? `<g transform="translate(50,-30)"><circle r="12" class="rum"/><text class="rt" y="1">💾</text></g>` : ''}
      ${isExit ? `<g transform="translate(-50,-30)"><circle r="12" class="ex"/><text class="rt" y="1">🚪</text></g>` : ''}
      ${c.hasSubway ? `<g transform="translate(46,26)"><circle r="9" class="mt"/><text class="mtt" y="1">M</text></g>` : ''}
      ${c.hasVans ? `<text class="vn" x="-46" y="30">🚚</text>` : ''}
      ${here ? '<circle class="me" r="7" cx="0" cy="40"/>' : ''}
    </g>`;
  }).join('');
  m.innerHTML = `<div class="mapcard">
    <div class="maphead"><div><b>${tr ? `${{ walk: '🚶 Walking', lift: '🚗 Riding', subway: '🚇 Riding the metro', van: '🚚 Hiding in a van' }[tr.mode]} to ${CITY[tr.to].name}` : '🗺️ City map'}</b>${tr ? '' : '<small>⏸ Game paused</small>'}</div>
      ${tr ? `<small id="eta">Arriving in ${Math.max(0, Math.ceil(tr.arrive - s.t))} min</small>` : '<button id="mapclose">✕</button>'}</div>
    <svg viewBox="0 0 ${W} ${H}">${roads}<path d="${metro}" class="metro"/>${nodes}${dot}</svg>
    <div class="legend"><span><i class="lr"></i>Road: walk ${TRAVEL_MIN.walk} min</span><span><i class="lm"></i>Metro: fare-dodge ${TRAVEL_MIN.subway} min</span><span>🚗 Ask locals for a lift · 🚚 vans go anywhere</span><span>💾 shard signal · 🚪 backdoor</span></div>
  </div>`;
  const close = m.querySelector('#mapclose') as HTMLElement | null;
  if (close) close.onclick = (e) => { e.stopPropagation(); mapOpen = false; renderMap(); };
}
$('mapbtn').onclick = (e) => { e.stopPropagation(); sfx.sfx('paper'); mapOpen = !mapOpen; logOpen = false; renderMap(); };

$('citymap').onclick = (e) => { e.stopPropagation(); if (!s.travel) { mapOpen = false; renderMap(); } };

// ---------- input ----------
function npcMenu(id: number) {
  approach(s.npcs[id].pos);
  // Chat first; each tier of the conversation unlocks more (decision 52).
  menu = () => {
    const n = s.npcs[id];
    if (!n) return null;
    const m = mood(s, n);
    const t = tier(s, n);
    const verbs = npcVerbs(s, n);
    const can = (verb: NpcVerb) => !(verb === 'copy' && s.runner.look === n.role) && !((verb === 'food' || verb === 'water' || verb === 'couch') && n.stock[verb] <= 0);
    const items: MenuItem[] = verbs.filter(can).map((verb: NpcVerb) => verb === 'lift'
      ? { icon: VERB_ICON.lift, label: VERB_LABEL.lift, keepOpen: true, run: () => liftMenu(id) }
      : { icon: VERB_ICON[verb], label: verb === 'chat' && t > 0 ? 'Keep chatting' : `${VERB_LABEL[verb]}${verb === 'food' || verb === 'water' ? ` (${n.stock[verb]})` : ''}`, keepOpen: verb !== 'couch', run: () => queue(s, { kind: 'npc', npc: id, verb }) });
    // Strangers: hint that chatting opens up more.
    const next = TIERS[t + 1];
    if (t === 0 && next && next.verbs.length) items.push({ icon: '🔒', label: 'Chat to unlock more', locked: true, run: () => {} });
    if (t > 0) items.push({ icon: '👋', label: 'Say bye', run: () => endTalk(s) });
    const pat = s.talk?.npc === id ? s.talk.patience : 0;
    return {
      at: () => s.npcs[id].pos,
      title: `${MOOD_ICON[m]} ${n.staff ? (n.staff.job === 'barista' ? '☕ Barista' : '☕ Server') : LOOK[n.role][1]}`,
      sub: `${TIERS[t].name}${n.affinity ? ` · ${'♥'.repeat(Math.min(3, n.affinity))}` : ''}${t > 0 && pat < 50 ? ` · patience ${'●'.repeat(pat)}` : ''} · ${m}`,
      items,
    };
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
  if ((e.target as HTMLElement).closest('button, header, footer, .jlay, .citymap, .log')) return;
  if (s.result || s.travel || !started) return;
  if (tip) { dismissTip(); return; }
  menu = null;
  const r = board.getBoundingClientRect();
  const sx = e.clientX - r.left, sy = e.clientY - r.top;
  const g = grid(s);
  // People first: tap near their body on screen.
  const scale = view.tw / 64;
  const hit = drawnNpcs
    .map((x) => ({ n: s.npcs[x.id], d: Math.hypot(x.x - sx, x.y - 14 * scale - sy) }))
    .filter((x) => x.n)
    .filter((x) => x.d < 22 * scale)
    .sort((a, b) => a.d - b.d)[0];
  if (hit) { npcMenu(hit.n.id); return; }
  const c = toCell(view, sx, sy);
  const p = { x: Math.floor(c.x * SCALE), y: Math.floor(c.y * SCALE) };
  if (!g.inBounds(p)) return;
  const sp = spotsNear(s, p);
  if (sp.length) {
    const at = sp[0].at, title = SPOT_TITLE[sp[0].spot], d0 = s.d;
    approach(at);
    // A live menu (decision 77): it stays open after an action while anything here is still worth doing,
    // and closes by itself once every option is used up, on cooldown or pointless.
    menu = () => {
      if (s.d !== d0 || s.travel) return null;
      const items: MenuItem[] = spotsNear(s, p).map((x) => {
        const useless = uselessNow(x.verb);
        return {
          icon: x.label ? x.label.split(' ')[0] : VERB_ICON[x.verb],
          label: (x.label ? x.label.split(' ').slice(1).join(' ') : VERB_LABEL[x.verb]) + (x.wait ? ` · ${x.why ?? `⏳ ${x.wait >= 60 ? `${Math.ceil(x.wait / 60)}h` : `${Math.ceil(x.wait)}m`}`}` : useless ? ` · ${useless}` : ''),
          locked: !!x.wait || !!useless,
          keepOpen: !['go', 'leave', 'pickup'].includes(x.verb),
          run: () => queue(s, { kind: 'spot', ...x } as Action),
        };
      });
      const busyHere = s.runner.queue.some((q) => q.kind === 'spot' && dist(q.at, at) < 6);
      if (!items.some((i) => !i.locked) && !busyHere) return null;
      return { at: () => at, title, items };
    };
    return;
  }
  if (g.walkable(p)) {
    queue(s, { kind: 'walk', to: p });
    if (speed === 0) speed = 1;
  }
});

/** Why an option makes no sense right now (full already, asleep, hiding), or null. */
function uselessNow(verb: string): string | null {
  const r = s.runner;
  if (['drink', 'tap', 'restroom', 'sink', 'order'].includes(verb) && r.needs.thirst >= 99) return 'Not thirsty';
  if (['sit', 'relax', 'browse'].includes(verb) && r.idle) return 'Already resting';
  if (['search', 'leftovers', 'soup'].includes(verb) && r.needs.hunger >= 99) return 'Not hungry';
  if (['sleep', 'nap', 'bed'].includes(verb) && r.sleep) return 'Asleep';
  if (verb === 'hide' && r.hiding) return 'Hiding';
  return null;
}

// ---------- cover screens ----------
let coverKey = '';
let introSeen = localStorage.getItem('survive.intro') === '1';
/** Fresh state for a new or rebuilt run: same seed, same city. */
function loadRun(seed: number, plan: RunSetup) {
  s = newSim(seed, plan); speed = 0; resetAnims(); bubbles = []; menu = null; mapOpen = false; endAt = 0;
  prev = null; sfx.chase(false);
  board.classList.remove('ending', 'end-caught', 'end-win', 'end-collapsed', 'cinebars', 'chased', 'starving');
  beatEl().className = 'beat'; $('fx').className = 'fx';
  view.cam = tileToCell(s.runner.pos);
}
/** Briefing → run: rebuild with the chosen perks and glide in. */
/**
 * Deploy (decision 87): the briefing's hold button leads into a threat lineup (the hunters waiting where
 * you start, and your nemesis), a white flash, then a letterboxed drop from orbit onto you with a target
 * lock and a location card. Bars and HUD slide away when you land. Tap the lineup to skip it.
 */
let deployAt = 0;
const DEPLOY = { lineup: 2100, step: 380 };
function deploy() {
  setup = { ...setup, perks: meta.loadout.filter((p) => meta.perks.includes(p)).slice(0, meta.slots) };
  loadRun(runSeed, setup);
  sfx.stopDrone();
  const c = $('cover');
  const here = s.hunters.filter((h) => h.district === s.d);
  const nem = s.hunters.find((h) => h.nemesis);
  const cast = [...here.filter((h) => !h.nemesis), ...(nem ? [nem] : [])].slice(0, 4);
  screen = 'none'; coverKey = 'deploy';
  c.className = 'cover deploy'; c.style.display = 'flex';
  c.innerHTML = `<div class="lineup">
    <small class="lkick">Corp manhunt · Target: you</small>
    <h2 class="lhead">${s.hunters.length} hunters in the city</h2>
    <div class="lrow">${cast.map((h, i) => `<div class="lh${h.nemesis ? ' nem' : ''}" style="animation-delay:${200 + i * DEPLOY.step}ms">
      <canvas ${ptAttr('hunter', h.app, !!h.nemesis)}></canvas>
      <b>${h.nemesis ? '☠ ' : ''}${esc(h.name)}</b>
      <small>${h.nemesis ? `Nemesis · ${esc(CITY[h.district].name)}` : `Waiting in ${esc(CITY[s.d].name)}`}</small></div>`).join('')}</div>
    <p class="ltap">Tap to skip</p></div>`;
  paintPortraits(c);
  cast.forEach((h, i) => setTimeout(() => { if (coverKey === 'deploy') { sfx.boom(h.nemesis ? 1 : 0.55); if (h.nemesis) sfx.glitch(); sfx.buzz(h.nemesis ? [30, 40, 60] : 25); } }, 200 + i * DEPLOY.step));
  const go = () => {
    if (coverKey !== 'deploy') return;
    coverKey = '';
    c.className = 'cover'; c.style.display = 'none'; c.innerHTML = ''; c.onclick = null;
    const fl = $('flash'); fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on');
    sfx.whoosh(2.4); sfx.boom(0.8);
    land();
  };
  c.onclick = (e) => { e.stopPropagation(); go(); };
  setTimeout(go, 200 + cast.length * DEPLOY.step + 900);
}
/** The drop onto the city: letterbox, target lock, location card; control when it lands. */
function land() {
  started = true; speed = 1;
  cineVal = 0.12; cine = { from: 0.12, to: 1, t0: performance.now() };
  deployAt = performance.now();
  board.classList.add('deploying');
  const d = district(s);
  const lc = $('loccard');
  lc.innerHTML = `<small>${clock(s.t)}</small><b>${d.icon} ${esc(d.name.toUpperCase())}</b><span>${huntersHere(s).length} hunters here · ${esc(d.edge)}</span>`;
  lc.classList.remove('on'); void lc.offsetWidth; lc.classList.add('on');
  setTimeout(() => { sfx.heartbeat(); sfx.buzz([20, 120, 20]); }, CINE.ms - 500);
  setTimeout(() => { board.classList.remove('deploying'); lc.classList.remove('on'); }, CINE.ms + 200);
}
const begin = deploy;
const toBrief = () => { screen = meta.offer ? 'spoils' : 'brief'; coverKey = ''; };
/** The intro slideshow, then the briefing (decision 66). */
function intro() {
  introSeen = true;
  localStorage.setItem('survive.intro', '1');
  sfx.stopDrone();
  playIntro($('cover'), () => { toBrief(); sfx.startDrone(); sfx.boom(0.7); renderCover(); });
}
/** The first tap anywhere on the title: sound on, then the intro (first time) or the briefing. */
function enter() {
  sfx.unlock();
  sfx.boom(1); sfx.glitch(); sfx.buzz(40);
  if (!introSeen) return intro();
  sfx.startDrone();
  toBrief(); renderCover();
}
/** Close a run once: nemesis, contacts and the unlock cards (decision 83). */
function settleRun() {
  if (spoils || !s.result) return;
  const res = s.result;
  const h = res.by !== undefined ? s.hunters.find((x) => x.id === res.by) : undefined;
  const settled = settle(meta, {
    kind: res.kind, cause: res.kind === 'caught' ? mainCause(s) : null, start: CITY[setup.start].key,
    catcher: h ? { name: h.name, app: h.app, nemesis: !!h.nemesis } : null,
    nemesisInPlay: !!setup.nemesis,
    loyal: s.people.flat().filter((n) => n.loyal && !n.contact).map((n) => ({ name: n.name, role: n.role, app: n.app, key: CITY[n.district].key, since: meta.runs + 1 })),
  }, runSeed);
  saveMeta();
  spoils = { settled, cards: [...(meta.offer?.cards ?? [])], got: [], result: res.kind };
}
const nextRun = () => {
  spoils = null; started = false;
  runSeed = (Date.now() + Math.floor(Math.random() * 1e6)) % 1e9;
  setup = planRun(meta, runSeed);
  loadRun(runSeed, setup);
  screen = 'brief'; coverKey = '';
  sfx.startDrone();
};

// ---------- portraits and cards ----------
const ptAttr = (look: string, app?: Appearance, nem = false) => `data-pt="${look}" data-app="${app ? encodeURIComponent(JSON.stringify(app)) : ''}"${nem ? ' data-nem="1"' : ''}`;
function paintPortraits(root: HTMLElement) {
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-pt]').forEach((c) => {
    const a = c.dataset.app ? (JSON.parse(decodeURIComponent(c.dataset.app)) as Appearance) : undefined;
    portrait(c, c.dataset.pt as never, a, { nemesis: !!c.dataset.nem });
  });
}
const lookLine = (a: Appearance) => `${HAIR_LEN[a.len] === 'shaved' ? 'Shaved head' : `${HAIR_LEN[a.len][0].toUpperCase()}${HAIR_LEN[a.len].slice(1)} ${HAIR_NAME[a.hair % HAIR_NAME.length]} hair`}${a.beard ? ', beard' : ''}`;
const QUOTE: Record<Trait, string> = {
  eagle: 'I never forget a face.', nightowl: 'Sleep tight. I won\'t.', bloodhound: 'Every ping is a breadcrumb.', sprinter: 'Run. It\'s more fun for me.',
};
const traitChips = (ts: Trait[], fresh?: Trait) => ts.map((t) => `<span class="chip${t === fresh ? ' new' : ''}" title="${esc(TRAITS[t].text)}">${TRAITS[t].icon} ${TRAITS[t].name}</span>`).join('');
function nemesisCard(n: { name: string; app: Appearance; rank: number; traits: Trait[]; caught: number }, headline: string, sub: string, fresh?: Trait, big = false) {
  const last = n.traits[n.traits.length - 1];
  return `<div class="nem${big ? ' big' : ''}">
    <canvas ${ptAttr('hunter', n.app, true)}></canvas>
    <div class="nbody">
      <small class="kick">☠ Nemesis · ${RANKS[n.rank]}</small>
      <b class="nname">${esc(n.name)}</b>
      <p class="nsub">${esc(headline)}</p>
      <div class="chips">${traitChips(n.traits, fresh)}</div>
      <p class="quote">“${esc(QUOTE[last])}”</p>
      <small class="nfoot">${esc(sub)}</small>
    </div>
  </div>`;
}
const contactTile = (c: { name: string; role: string; app: Appearance; key: string }, away = false) =>
  `<div class="ct${away ? ' away' : ''}"><canvas ${ptAttr(c.role, c.app)}></canvas><b>${esc(c.name)}</b><small>${kindOf(c.key as never).icon} ${away ? 'Away this run' : esc(kindOf(c.key as never).name)}</small></div>`;

/** The city for this run, drawn small: roads, metro, where you start, where your nemesis waits. */
function briefMap(): string {
  const W = 320, H = 214, P = (id: number) => ({ x: 30 + CITY[id].map.x * (W - 60), y: 14 + CITY[id].map.y * (H - 40) });
  const roads = ROADS.map(([a, b]) => `<line x1="${P(a).x}" y1="${P(a).y}" x2="${P(b).x}" y2="${P(b).y}" class="road"/>`).join('');
  const sub = CITY.filter((c) => c.hasSubway).map((c) => c.id);
  const metro = sub.slice(1).map((id, i) => `<line x1="${P(sub[i]).x}" y1="${P(sub[i]).y}" x2="${P(id).x}" y2="${P(id).y}" class="metro"/>`).join('');
  const nodes = CITY.map((c) => {
    const p = P(c.id), start = c.id === setup.start, nem = setup.nemesis && c.id === setup.nemesisAt, fresh = meta.fresh === c.key;
    const friends = setup.contacts.filter((x) => x.key === c.key).length;
    return `<g transform="translate(${p.x} ${p.y})" class="node${start ? ' start' : ''}">
      ${start ? '<circle r="27" class="pulse"/>' : ''}<circle r="21" class="disc"/>
      <text y="7" text-anchor="middle" font-size="19">${c.icon}</text>
      <text y="36" text-anchor="middle" class="lbl${start ? ' go' : ''}">${start ? '▶ ' : ''}${esc(c.name)}</text>
      ${fresh ? `<g transform="translate(0 -27)"><rect x="-14" y="-8" width="28" height="14" rx="7" class="tag new"/><text y="2.5" text-anchor="middle" class="tagt">NEW</text></g>` : ''}
      ${nem ? '<g transform="translate(-19 -16)"><circle r="9" class="tag nem"/><text y="4" text-anchor="middle" font-size="10">☠</text></g>' : ''}
      ${friends ? `<g transform="translate(19 14)"><circle r="8" class="tag ct"/><text y="3.5" text-anchor="middle" font-size="9">⭐</text></g>` : ''}
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="bmap">${roads}${metro}${nodes}</svg>`;
}
function briefHtml(): string {
  const st = CITY[setup.start];
  const n = setup.nemesis;
  const away = meta.contacts.filter((c) => !setup.contacts.includes(c));
  const pool = KINDS.map((k) => `<span class="pk${meta.unlocked.includes(k.key) ? '' : ' locked'}${CITY.some((c) => c.key === k.key) ? ' on' : ''}" title="${esc(k.name)}">${meta.unlocked.includes(k.key) ? k.icon : '🔒'}</span>`).join('');
  const owned = (Object.keys(PERKS) as PerkKey[]).filter((k) => meta.perks.includes(k));
  const lockedN = Object.keys(PERKS).length - owned.length;
  const perks = owned.map((k) => { const on = meta.loadout.includes(k); return `<button class="perk${on ? ' on' : ''}" data-perk="${k}"><span class="pi">${PERKS[k].icon}</span><b>${PERKS[k].name}</b><small>${esc(PERKS[k].text)}</small>${on ? '<i>✓</i>' : ''}</button>`; }).join('');
  return `<div class="brief">
    <div class="bhead"><small>Run ${setup.run}${meta.runs ? ` · ${meta.wins} escape${meta.wins === 1 ? '' : 's'}` : ''}</small><h2>Briefing</h2></div>
    <section class="bcity">${briefMap()}
      <p class="bstart">📍 You start in <b>${st.icon} ${esc(st.name)}</b><small>${esc(st.edge)}</small></p>
      <div class="pool" title="District pool">${pool}<small>${meta.unlocked.length}/${KINDS.length} districts</small></div>
    </section>
    ${n ? nemesisCard(n, `${lookLine(n.app)} · caught you ${n.caught}×`, `Patrols ${CITY[setup.nemesisAt].icon} ${CITY[setup.nemesisAt].name} this run. Escape the city to take them off the case.`) : ''}
    ${meta.contacts.length ? `<section><h3>Contacts <small>loyal from the start</small></h3><div class="cts">${setup.contacts.map((c) => contactTile(c)).join('')}${away.map((c) => contactTile(c, true)).join('')}</div></section>` : ''}
    <section><h3>Perks <small><span class="perkn">${meta.loadout.filter((p) => meta.perks.includes(p)).length}/${meta.slots} equipped</span>${lockedN ? ` · ${lockedN} to unlock` : ''}</small></h3><div class="perks">${perks}</div></section>
  </div>`;
}
function spoilsHtml(): string {
  const sp = spoils, nem = sp?.settled.nemesis;
  const cards = sp ? sp.cards : meta.offer?.cards ?? [];
  const picks = meta.offer?.picks ?? 0;
  let nemHtml = '';
  if (nem) {
    const r = nem.rec;
    const head = nem.kind === 'new' ? `${r.name} caught you. Now it's personal.`
      : nem.kind === 'replaced' ? `${r.name} caught you, and takes over from ${nem.old!.name}.`
        : nem.kind === 'promoted' ? `${r.name} caught you again. Promoted to ${RANKS[r.rank]}.`
          : `You slipped past ${r.name}. They're off the case.`;
    const sub = nem.kind === 'beaten' ? 'Revenge: pick two unlocks.' : nem.learned ? `Learned ${TRAITS[nem.learned].icon} ${TRAITS[nem.learned].name}: ${TRAITS[nem.learned].text}` : '';
    nemHtml = `<div class="${nem.kind === 'beaten' ? 'beaten' : ''}">${nemesisCard(r, head, sub, nem.learned, true)}</div>`;
  }
  const fresh = sp?.settled.contacts ?? [];
  const cardHtml = cards.map((c, i) => {
    const info = rewardInfo(c), got = sp?.got.includes(c), gone = !got && (!meta.offer || !meta.offer.cards.includes(c));
    return `<button class="reward${got ? ' got' : ''}${gone ? ' gone' : ''}" data-card="${i}" ${got || gone ? 'disabled' : ''}>
      <small class="rtag">${esc(c.why ?? info.tag)}</small><span class="ri">${info.icon}</span><b>${esc(info.name)}</b><small>${esc(info.text)}</small><em>${info.tag}${got ? ' · ✓ Unlocked' : ''}</em></button>`;
  }).join('');
  return `<div class="spoils">
    <div class="bhead"><small>Run ${meta.runs} · ${{ win: 'Escaped', caught: 'Caught', collapsed: 'Collapsed' }[sp?.result ?? 'caught'] ?? ''}</small><h2>${offerTitle(cards, picks).title}</h2></div>
    ${nemHtml}
    ${fresh.length ? `<section><h3>New contacts <small>they'll remember you next run</small></h3><div class="cts">${fresh.map((c) => contactTile(c)).join('')}</div></section>` : ''}
    ${cards.length ? `<div class="rewards">${cardHtml}</div>` : '<p class="hint">Everything is unlocked. Go get them.</p>'}
  </div>`;
}

/** Debrief stats tick up from zero. */
function countUp(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('.stats b').forEach((el, i) => {
    const txt = el.textContent ?? '', m = txt.match(/^([\d.]+)(.*)$/);
    if (!m) return;
    const to = parseFloat(m[1]), dec = m[1].includes('.') ? 1 : 0, rest = m[2];
    const t0 = performance.now() + 500 + i * 160, dur = 700;
    el.textContent = `${(0).toFixed(dec)}${rest}`;
    const step = () => {
      const k = Math.min(1, Math.max(0, (performance.now() - t0) / dur));
      el.textContent = `${(to * (1 - Math.pow(1 - k, 3))).toFixed(dec)}${rest}`;
      if (k > 0 && k < 1 && Math.random() < 0.3) sfx.tick(1.2);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
/** Press and hold to confirm (decision 87): a ring fills over HOLD_MS with a rising tone; let go early to cancel. */
const HOLD_MS = 750;
function holdButton(b: HTMLButtonElement, done: () => void) {
  b.classList.add('hold');
  b.innerHTML = '<i class="fill"></i><span>Hold to deploy</span>';
  let t0 = 0, raf = 0, stop: () => void = () => {};
  const frame = () => {
    const k = Math.min(1, (performance.now() - t0) / HOLD_MS);
    b.style.setProperty('--p', String(k));
    if (k >= 1) { cancelAnimationFrame(raf); stop(); b.classList.add('done'); sfx.buzz(50); done(); return; }
    raf = requestAnimationFrame(frame);
  };
  const down = (e: Event) => { e.preventDefault(); e.stopPropagation(); if (t0) return; sfx.unlock(); t0 = performance.now(); stop = sfx.riser(HOLD_MS / 1000); b.classList.add('down'); raf = requestAnimationFrame(frame); };
  const up = (e: Event) => { e.stopPropagation(); if (!t0 || b.classList.contains('done')) return; cancelAnimationFrame(raf); stop(); t0 = 0; b.classList.remove('down'); b.style.setProperty('--p', '0'); };
  b.addEventListener('pointerdown', down);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, up));
  b.onclick = (e) => e.stopPropagation();
  // Keyboard: Enter/Space deploys at once.
  b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done(); } };
}

function renderCover() {
  const c = $('cover');
  if (screen === 'none' && s.result && endAt && performance.now() >= endAt) { settleRun(); screen = 'result'; }
  if (coverKey === 'deploy') return;
  const want = `${screen}|${screen === 'spoils' ? `${meta.offer?.picks ?? 0}` : ''}`;
  if (want === coverKey) return;
  coverKey = want;
  c.className = `cover is-${screen}`;
  const show = (html: string, label: string, go: () => void, disabled = false) => {
    c.style.display = 'flex';
    const keep = c.scrollTop;
    c.innerHTML = `<div class="card">${html}</div>`;
    const b = document.createElement('button');
    b.className = 'cta sticky';
    b.textContent = label;
    b.disabled = disabled;
    b.onclick = (e) => { e.stopPropagation(); go(); renderCover(); };
    c.querySelector('.card')!.appendChild(b);
    paintPortraits(c);
    c.scrollTop = keep;
    const ir = c.querySelector('#intro') as HTMLElement | null;
    if (ir) ir.onclick = (e) => { e.stopPropagation(); intro(); };
    const rp = c.querySelector('#replay') as HTMLElement | null;
    if (rp) rp.onclick = (e) => { e.stopPropagation(); tipsSeen.clear(); tipsOff = false; saveTips(); rp.textContent = 'Tips on ✓'; };
  };
  if (screen === 'title') {
    // Cold open over the live city (decision 87): glitch logo, one tap to enter.
    c.style.display = 'flex';
    const n = meta.nemesis;
    c.innerHTML = `<div class="title">
      <div class="tlogo" data-t="SURVIVE"><span>SURVIVE</span></div>
      <div class="tlogo sub" data-t="THE CITY"><span>THE CITY</span></div>
      <p class="ttag">You stole the corp's secrets. Now the whole city hunts you.</p>
      ${meta.runs ? `<div class="tstats"><span>Run <b>${meta.runs + 1}</b></span><span><b>${meta.wins}</b> escaped</span><span><b>${meta.unlocked.length}/${KINDS.length}</b> districts</span>${n ? `<span class="tn">☠ <b>${esc(n.name)}</b> is hunting you</span>` : ''}</div>` : ''}
      <button class="tenter"><span>Tap to start</span></button>
      <div class="ttools">
        ${introSeen ? '<button id="intro">▶ Intro</button>' : ''}
        ${tipsSeen.size ? '<button id="replay">💡 Replay tips</button>' : ''}
        <button id="mus">${sfx.musicOn ? '🎵 Music on' : '🎵 Music off'}</button>
        <button id="snd">${sfx.soundOn ? '🔊 Sound on' : '🔇 Sound off'}</button>
      </div></div>`;
    c.onclick = (e) => { e.stopPropagation(); c.onclick = null; enter(); };
    const ir = c.querySelector('#intro') as HTMLElement | null;
    if (ir) ir.onclick = (e) => { e.stopPropagation(); c.onclick = null; sfx.unlock(); intro(); };
    const rp = c.querySelector('#replay') as HTMLElement | null;
    if (rp) rp.onclick = (e) => { e.stopPropagation(); tipsSeen.clear(); tipsOff = false; saveTips(); rp.textContent = '💡 Tips on ✓'; };
    const sn = c.querySelector('#snd') as HTMLElement;
    sn.onclick = (e) => { e.stopPropagation(); sfx.unlock(); sn.textContent = sfx.toggleSound() ? '🔊 Sound on' : '🔇 Sound off'; };
    const mu = c.querySelector('#mus') as HTMLElement;
    mu.onclick = (e) => { e.stopPropagation(); sfx.unlock(); mu.textContent = sfx.toggleMusic() ? '🎵 Music on' : '🎵 Music off'; };
    return;
  }
  if (screen === 'brief') {
    show(briefHtml(), 'Hold to deploy', () => {});
    if (setup.nemesis) setTimeout(() => { if (screen === 'brief') { sfx.glitch(); sfx.boom(0.5); } }, 900);
    holdButton(c.querySelector('.cta.sticky') as HTMLButtonElement, deploy);
    // Perk toggles update in place: no re-render, so the entrance animations don't replay.
    const paint = () => {
      c.querySelectorAll<HTMLElement>('[data-perk]').forEach((el) => {
        const on = meta.loadout.includes(el.dataset.perk as PerkKey);
        el.classList.toggle('on', on);
        const i = el.querySelector('i');
        if (on && !i) el.insertAdjacentHTML('beforeend', '<i>✓</i>'); else if (!on && i) i.remove();
      });
      const h = c.querySelector('.perkn');
      if (h) h.textContent = `${meta.loadout.filter((p) => meta.perks.includes(p)).length}/${meta.slots} equipped`;
    };
    c.querySelectorAll<HTMLElement>('[data-perk]').forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        const k = el.dataset.perk as PerkKey;
        meta.loadout = meta.loadout.filter((p) => meta.perks.includes(p));
        if (meta.loadout.includes(k)) meta.loadout = meta.loadout.filter((p) => p !== k);
        else { meta.loadout.push(k); if (meta.loadout.length > meta.slots) meta.loadout.shift(); }
        saveMeta(); sfx.tick(0.8); paint();
      };
    });
    return;
  }
  if (screen === 'result') {
    show(debrief(s), 'Continue ▶', () => { screen = 'spoils'; });
    // The stamp lands with a thud, then the numbers count up (decision 88).
    const kind = s.result?.kind;
    setTimeout(() => { sfx.slam(); sfx.buzz(60); }, 150);
    if (kind === 'win') setTimeout(() => sfx.chime(), 400);
    countUp(c);
    return;
  }
  if (screen === 'spoils') {
    const first = !c.querySelector('.spoils');
    show(spoilsHtml(), meta.offer ? `Choose ${meta.offer.picks > 1 ? 'two' : 'one'} to continue` : 'Next run ▶', nextRun, !!meta.offer);
    if (first) {
      const nk = spoils?.settled.nemesis?.kind;
      if (nk === 'beaten') sfx.triumph(); else if (nk) setTimeout(() => { sfx.glitch(); sfx.boom(0.8); sfx.buzz([40, 40, 80]); }, 250);
      c.querySelectorAll('.reward').forEach((_, i) => setTimeout(() => sfx.tick(0.7), 350 + i * 80));
    }
    c.querySelectorAll<HTMLElement>('[data-card]').forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        const cards = spoils ? spoils.cards : meta.offer?.cards ?? [];
        const card = cards[Number(el.dataset.card)];
        if (!meta.offer || !meta.offer.cards.includes(card)) return;
        claim(meta, card); saveMeta();
        sfx.chime(); sfx.boom(0.4); sfx.buzz(60);
        if (!spoils) spoils = { settled: { nemesis: null, contacts: [] }, cards, got: [], result: 'caught' };
        spoils.got.push(card);
        renderCover();
      };
    });
    return;
  }
  c.style.display = 'none';
}

// ---------- first-time tips: time eases to a stop, the thing gets a spotlight and a short card ----------
type Tip = { icon: string; title: string; text: string };
const TIPS: Record<string, Tip> = {
  you: { icon: '🕶️', title: 'This is you', text: 'You cracked the wrong corp, and now the whole city is their search grid. Tap where to go, tap people and places to deal with them.' },
  hunter: { icon: '🛡️', title: 'Corp hunter', text: 'Hired to bring you in. The longer one watches you, the surer they get. Break their line of sight, or dress like a local so they only clock you up close.' },
  npc: { icon: '🙂', title: 'Locals', text: 'Your only allies here. Chat first: someone who likes you will share food, water, a couch or a ride, and you can copy their look.' },
  park: { icon: '🌳', title: 'Park', text: 'Grass to sleep on when nothing else is left. Nobody sleeps rough by choice: it draws looks, and you wake at every sound.' },
  bench: { icon: '🪑', title: 'Bench', text: 'A hard bed for the night. Behind a garden fence, nobody on the street sees who is lying there.' },
  bin: { icon: '🗑️', title: 'Dumpster', text: 'Scraps when you are starving, or a place to vanish. Both look odd to anyone watching, and a hunter hot on your trail will check inside.' },
  fountain: { icon: '⛲', title: 'Fountain', text: 'Free water. Thirst gets you first, so remember where these are.' },
  cafe: { icon: '☕', title: 'Café', text: 'Locals eat here. Ask for leftovers any time: from 19:00 they nearly always have some, before that only now and then.' },
  cafeIn: { icon: '☕', title: 'Café', text: 'Locals at the tables, a restroom tap (7–23), and leftovers (best from 19:00).' },
  laundry: { icon: '🧺', title: 'Laundromat', text: 'Forgotten clothes in the dryers make a free new look, and the back bench is out of sight for a nap.' },
  library: { icon: '📚', title: 'Library', text: 'The papers can narrow down a shard signal, and a quiet corner makes a bed (9–20).' },
  shelter: { icon: '🛏️', title: 'Night shelter', text: "Soup 11–14:45 and 18–20:30 (ask any time, but off-hours the cook rarely has some), and from 20:00 a bed hunters can't reach." },
  shop: { icon: '🏪', title: 'Corner shop', text: 'Walls keep eyes out. Use the tap in the back (7–21), or browse like a customer to shake off a suspicious look.' },
  door: { icon: '🚪', title: 'Doors and gates', text: 'Nobody sees through a closed door. Only someone standing in the doorway can see in.' },
  fence: { icon: '🚧', title: 'Fence', text: 'Hop it for a shortcut or an escape. Anyone who sees you climb will remember your face.' },
  phone: { icon: '☎️', title: 'Phone booth', text: 'Call in a fake sighting and the nearest hunter heads off across town. The line goes cold for a few hours after.' },
  board: { icon: '📌', title: 'Notice board', text: 'Gossip pinned up for anyone to read. Your crew hides tags in it: it narrows down a shard signal here, or which districts to search.' },
  clothes: { icon: '👕', title: 'Clothes bin', text: 'A new outfit without asking anyone. Rummaging looks odd for a while.' },
  gate: { icon: '🛣️', title: 'Road out', text: 'The next district is a walk away. Nobody follows unless a hunter sees you leave.' },
  subway: { icon: '🚇', title: 'Subway', text: 'Jump the barrier for a fast ride. Once you are wanted, the transit logs can give you away.' },
  van: { icon: '🚚', title: 'Delivery van', text: 'Hide between the parcels and get off wherever it stops.' },
  rumour: { icon: '📶', title: 'Shard signal', text: 'One of your key shards is broadcasting from somewhere in here. Sweep the area on foot until you find the dead drop.' },
  ping: { icon: '📡', title: 'Ping incoming', text: `Every ${PING.every / 60}h, sooner when you're wanted, the corp traces your signal and the nearest two hunters come to search. Get clear, get under a roof where the trace is vaguer, or plant a 🎭 decoy.` },
  joker: { icon: '🃏', title: 'Jokers', text: 'One-shot tricks from your old crew. Play one when it counts: a new one comes with every shard you recover.' },
  clue: { icon: '💾', title: 'Dead drop', text: `A key shard your crew stashed. Recover all ${CLUES} and the key decrypts: you'll know where the backdoor is.` },
  exit: { icon: '🚪', title: 'The backdoor', text: `Your way out of the city. It opens at ${EXIT_AT}. Be here then.` },
  dark: { icon: '🌑', title: 'The dark', text: 'Out of the streetlights a hunter has to come closer to make you out. Keep to the dark; cross the light quickly.' },
  torch: { icon: '🔦', title: 'Flashlight', text: 'Some hunters carry one tonight. In the beam the dark hides nothing. They shine it where they lost you, into dumpsters and across a pinged block.' },
  lid: { icon: '🗑️', title: 'Under the lid', text: 'You see a slit of street, nothing more. Footsteps nearby show as red ripples at its edge. Tap anywhere to climb out.' },};
const CELL_TIP: Partial<Record<Cell, string>> = { P: 'park', B: 'bench', b: 'bin', F: 'fountain', C: 'cafe', i: 'shop', c: 'cafeIn', l: 'laundry', y: 'library', z: 'shelter', f: 'fence', T: 'phone', N: 'board', K: 'clothes', G: 'gate', S: 'subway', V: 'van' };
/** Tip priority: 1 what can end your run, 2 what keeps you alive, 3 tricks and shortcuts. */
const TIP_TIER: Record<string, 1 | 2 | 3> = {
  you: 1, hunter: 1, npc: 1, ping: 1, joker: 2, rumour: 1, clue: 1, exit: 1, dark: 1, torch: 1, lid: 1,
  fountain: 2, bin: 2, bench: 2, park: 2, shop: 2, cafe: 2, cafeIn: 2, laundry: 2, library: 2, shelter: 2,
  door: 3, fence: 3, gate: 3, subway: 3, van: 3, phone: 3, board: 3, clothes: 3,
};
/** Seconds since the last tip before a tip of each tier may stop the game again. */
const TIP_COOLDOWN = { 1: 15, 2: 40, 3: 90 } as const;
let lastTipAt = -1e9;
const TIP_KEY = 'stc-tips-v1';
const tipsSeen = new Set<string>((() => { try { return JSON.parse(localStorage.getItem(TIP_KEY) ?? '[]') as string[]; } catch { return []; } })());
let tipsOff = false;
let tip: { key: string; at: () => Pos } | null = null;
let tipFor: unknown = null;
let timeScale = 1;
/** Spotted alert: time runs at half speed for a second and the hunter gets a red spotlight. */
let alert: { hunter: number; until: number; seen: unknown } | null = null;
let alertFor: unknown = null;
let nextTipCheck = 0;
const saveTips = () => { try { localStorage.setItem(TIP_KEY, JSON.stringify([...tipsSeen])); } catch { /* private mode */ } };
/** Find something worth a first-time tip that's on screen and in sight. */
function findTip(): { key: string; at: () => Pos } | null {
  const r = s.runner, g = grid(s);
  const now = performance.now();
  const want = (k: string) => !tipsSeen.has(k) && (k === 'you' || now - lastTipAt >= TIP_COOLDOWN[TIP_TIER[k]] * 1000);
  if (want('you')) return { key: 'you', at: () => s.runner.pos };
  const vis = g.fov(r.pos);
  const onScreen = (p: Pos) => {
    const c = tileToCell(p), q = toScreen(view, c.x, c.y);
    return q.x > 30 && q.x < view.w - 30 && q.y > view.top + 30 && q.y < view.bottom - 20;
  };
  const visible = (p: Pos) => vis.has(g.key({ x: Math.round(p.x), y: Math.round(p.y) })) && onScreen(p);
  if (want('ping') && s.ping.warned) return { key: 'ping', at: () => s.runner.pos };
  if (want('lid') && r.hiding && !s.travel) return { key: 'lid', at: () => s.runner.pos };
  if (want('torch')) { const h = huntersHere(s).find((x) => torchOn(s, x) && visible(x.pos)); if (h) return { key: 'torch', at: () => h.pos }; }
  if (want('dark') && nightK(s.t) > 0.6 && !r.hiding && !r.sleep && !s.travel && !s.stay) return { key: 'dark', at: () => s.runner.pos };
  if (want('joker') && s.jokers.length && s.t > s.ping.next - 200) return { key: 'joker', at: () => s.runner.pos };
  if (want('hunter')) { const h = huntersHere(s).find((x) => visible(x.pos)); if (h) return { key: 'hunter', at: () => h.pos }; }
  if (want('clue')) { const c = s.clues.find((x) => x.d === s.d && visible(x.at)); if (c) return { key: 'clue', at: () => c.at }; }
  if (want('exit') && r.clues >= CLUES && s.exit.d === s.d && visible(s.exit.at)) return { key: 'exit', at: () => s.exit.at };
  if (want('rumour')) { const c = s.clues.find((x) => x.d === s.d && onScreen(x.hint)); if (c) return { key: 'rumour', at: () => c.hint }; }
  if (want('npc')) { const n = s.npcs.find((x) => visible(x.pos) && dist(x.pos, r.pos) < 30); if (n) return { key: 'npc', at: () => n.pos }; }
  // Cells: nearest first, seen if any of five sample points is in sight.
  const rc = { x: Math.floor(r.pos.x / SCALE), y: Math.floor(r.pos.y / SCALE) };
  let best: { key: string; at: Pos; d: number; tier: number } | null = null;
  for (let y = rc.y - 4; y <= rc.y + 4; y++)
    for (let x = rc.x - 4; x <= rc.x + 4; x++) {
      const t = g.rows[y]?.[x] as Cell | undefined;
      if (!t) continue;
      let key = CELL_TIP[t];
      if (t === 'd') { const rm = roomAt(g.rows, x, y); key = rm ? CELL_TIP[rm] : 'door'; }
      if (!key || !want(key)) continue;
      const c = centre({ x, y });
      const pts = [c, { x: x * SCALE + 1, y: c.y }, { x: x * SCALE + SCALE - 2, y: c.y }, { x: c.x, y: y * SCALE + 1 }, { x: c.x, y: y * SCALE + SCALE - 2 }];
      if (!pts.some(visible)) continue;
      const d = dist(c, r.pos), tier = TIP_TIER[key];
      if (!best || tier < best.tier || (tier === best.tier && d < best.d)) best = { key, at: c, d, tier };
    }
  if (best) { const at = best.at; return { key: best.key, at: () => at }; }
  return null;
}
let talkEndAt = -1e9;
function checkTips(now: number) {
  // No tips while you chat, nor for 3 s after.
  if (s.talk) { talkEndAt = now; return; }
  if (now - talkEndAt < 3000) return;
  if (!started || s.result || s.travel || tipsOff || tip || now < nextTipCheck) return;
  nextTipCheck = now + 300;
  tip = findTip();
}
function dismissTip(all = false) {
  if (!tip) return;
  tipsSeen.add(tip.key);
  if (all) { tipsOff = true; for (const k of Object.keys(TIPS)) tipsSeen.add(k); }
  saveTips();
  tip = null;
  lastTipAt = performance.now();
  nextTipCheck = lastTipAt + 1200;
  if (speed === 0) speed = 1;
}
function renderTip() {
  const el = $('tipcard');
  $('dock').classList.toggle('tipping', !!tip);
  if (!tip) { tipFor = null; return; }
  if (tipFor === tip) return;
  tipFor = tip;
  const t = TIPS[tip.key];
  el.innerHTML = `<div class="tiphead"><span class="tipicon">${t.icon}</span><div><small>New</small><b>${t.title}</b></div></div><p>${t.text}</p><div class="tipbtns"><button class="tipskip">Skip all tips</button><button class="tipok">Got it</button></div>`;
  (el.querySelector('.tipok') as HTMLElement).onclick = (e) => { e.stopPropagation(); dismissTip(); };
  (el.querySelector('.tipskip') as HTMLElement).onclick = (e) => { e.stopPropagation(); dismissTip(true); };
}
/** Dim everything but the spotlit thing. */
/** Target lock during the drop (decision 87): brackets close in on you, with a readout. */
function reticle(now: number) {
  const k = (now - deployAt) / CINE.ms;
  if (!deployAt || k > 1.15) return;
  const c = tileToCell(s.runner.pos), p = toScreen(view, c.x, c.y);
  const e = 1 - Math.pow(1 - Math.min(1, k), 3);
  const R = 30 + (1 - e) * Math.max(view.w, view.h) * 0.6, y = p.y - 14;
  const a = k > 1 ? Math.max(0, 1 - (k - 1) / 0.15) : Math.min(1, k * 4);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = k > 0.92 ? '#ff3b4f' : '#3ddc84'; ctx.lineWidth = 2;
  const L = R * 0.35;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    ctx.beginPath(); ctx.moveTo(p.x + sx * R, y + sy * (R - L)); ctx.lineTo(p.x + sx * R, y + sy * R); ctx.lineTo(p.x + sx * (R - L), y + sy * R); ctx.stroke();
  }
  ctx.globalAlpha = a * 0.35;
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(p.x - R - 6, y); ctx.moveTo(p.x + R + 6, y); ctx.lineTo(view.w, y);
  ctx.moveTo(p.x, view.top); ctx.lineTo(p.x, y - R - 6); ctx.moveTo(p.x, y + R + 6); ctx.lineTo(p.x, view.h); ctx.stroke();
  ctx.globalAlpha = a;
  ctx.fillStyle = ctx.strokeStyle; ctx.font = '700 10px ui-monospace, monospace';
  ctx.fillText(k > 0.92 ? 'TARGET LOCKED' : `ACQUIRING ${Math.round(e * 100)}%`, p.x + R + 8, y - R + 10);
  ctx.fillText(`${(c.x * 7.31).toFixed(2)}N ${(c.y * 3.17).toFixed(2)}E`, p.x + R + 8, y - R + 23);
  ctx.restore();
}
function spotlight(now: number) {
  if (alert && now < alert.until) {
    const h = s.hunters.find((x) => x.id === alert!.hunter && x.district === s.d);
    if (h) {
      const c = tileToCell(h.pos), p = toScreen(view, c.x, c.y);
      const k = (alert.until - now) / 1000;
      const R = Math.max(54, view.tw * 0.9) * (1.3 - k * 0.3);
      ctx.save();
      const grd = ctx.createRadialGradient(p.x, p.y - 12, R * 0.6, p.x, p.y - 12, R * 1.8);
      grd.addColorStop(0, 'rgba(60,0,0,0)');
      grd.addColorStop(1, `rgba(60,0,0,${0.55 * k})`);
      ctx.fillStyle = grd; ctx.fillRect(0, 0, view.w, view.h);
      ctx.strokeStyle = `rgba(255,60,60,${k})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(p.x, p.y - 6, R * 0.55, R * 0.32, 0, 0, 7); ctx.stroke();
      ctx.restore();
    }
  }
  if (!tip) return;
  const c = tileToCell(tip.at()), p = toScreen(view, c.x, c.y);
  const k = 1 - timeScale;
  const R = Math.max(54, view.tw * 0.9) * (1 + Math.sin(now / 400) * 0.04);
  ctx.save();
  const grd = ctx.createRadialGradient(p.x, p.y - 12, R * 0.7, p.x, p.y - 12, R * 1.6);
  grd.addColorStop(0, 'rgba(6,10,22,0)');
  grd.addColorStop(1, `rgba(6,10,22,${0.62 * k})`);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.strokeStyle = `rgba(255,214,70,${0.9 * k})`;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 6]);
  ctx.lineDashOffset = -now / 50;
  ctx.beginPath(); ctx.ellipse(p.x, p.y - 6, R * 0.62, R * 0.36, 0, 0, 7); ctx.stroke();
  ctx.restore();
}

// ---------- loop ----------
function render(now: number, dtMs: number) {
  view.tw = tw();
  // Keep you centred in the band between the top HUD and the dock.
  const br = board.getBoundingClientRect();
  view.top = $('hud').getBoundingClientRect().bottom - br.top;
  view.bottom = $('dock').getBoundingClientRect().top - br.top;
  const want = (view.top + view.bottom) / 2 + view.tw * 0.18;
  view.cy = view.cy ? view.cy + (want - view.cy) * Math.min(1, dtMs / 200) : want;
  // Camera follows you smoothly.
  const target = tileToCell(s.travel ? s.travel.at : s.runner.pos);
  // Title and briefing: a slow drone drift over the run's start district, pulled back (decision 87).
  board.classList.toggle('menu', !started);
  if (!started) {
    target.x += Math.sin(now / 9000) * 4.5; target.y += Math.cos(now / 11000) * 3.5;
    if (!cine) cineVal += (0.5 - cineVal) * Math.min(1, dtMs / 900);
  }
  const k = Math.min(1, dtMs / 250);
  if (Math.hypot(target.x - view.cam.x, target.y - view.cam.y) > 6) view.cam = { ...target };
  view.cam = { x: view.cam.x + (target.x - view.cam.x) * k, y: view.cam.y + (target.y - view.cam.y) * k + 0 };
  const cm = curMenu();
  drawWorld(ctx, view, s, now, dtMs, bubbles, cm ? cm.at() : null, tip ? tip.at() : null);
  spotlight(now);
  reticle(now);
  checkTips(now);
  renderTip();
  renderHud();
  renderToasts(now);
  renderSheet();
  renderLog();
  renderMap();
  renderCover();
}

// ---------- the director (decision 88): every big moment in a run gets a sound, a beat card or a screen effect ----------
type Prev = { d: number; day: number; clues: number; wanted: number; ping: number; log: number; chase: boolean; tick: number; heart: number };
let prev: Prev | null = null;
const beatEl = () => $('beat');
/** A beat card: short kicker, a big word, a line under it. Non-blocking, ~2.4 s. */
function beat(kind: string, kicker: string, title: string, sub = '') {
  const b = beatEl();
  b.className = `beat ${kind}`;
  b.innerHTML = `<small>${esc(kicker)}</small><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`;
  void b.offsetWidth; b.classList.add('on');
}
/** A full-screen flash or vignette pulse. */
function pulseFx(kind: string) {
  const f = $('fx');
  f.className = 'fx'; void f.offsetWidth; f.className = `fx ${kind}`;
}
function director(now: number) {
  const day = dayOf(s.t), chasing = huntersHere(s).some((h) => h.mode === 'chase') && !s.result;
  const p: Prev = { d: s.travel ? -1 : s.d, day, clues: s.runner.clues, wanted: s.wanted, ping: s.ping.last?.t ?? 0, log: s.log.length, chase: chasing, tick: prev?.tick ?? 0, heart: prev?.heart ?? 0 };
  movementSound(now);
  if (!cine && !s.result) sfx.music(musicFor(), s.wanted);
  nightCues();
  if (!prev) { prev = p; return; }
  const o = prev;
  // Chase music: a driving bass while anyone chases you, faster per wanted star.
  if (chasing !== o.chase) sfx.chase(chasing, 132 + s.wanted * 14);
  board.classList.toggle('chased', chasing);
  // New district: big name card bottom left.
  if (p.d >= 0 && o.d >= 0 && p.d !== o.d || (p.d >= 0 && o.d === -1)) {
    const d = district(s), lc = $('loccard');
    lc.innerHTML = `<small>${clock(s.t)}</small><b>${d.icon} ${esc(d.name.toUpperCase())}</b><span>${huntersHere(s).length} hunter${huntersHere(s).length === 1 ? '' : 's'} here${s.hunters.some((h) => h.nemesis && h.district === s.d) ? ' · ☠ your nemesis is here' : ''}</span>`;
    lc.classList.remove('on'); void lc.offsetWidth; lc.classList.add('on');
    sfx.whoosh(1); sfx.boom(0.35);
  }
  // A new day: letterbox, heartbeat, the day count.
  if (day > o.day) {
    const left = SURVIVE_DAYS + 1 - day;
    beat('day', `Survived day ${day - 1}`, `DAY ${day}`, left > 0 ? left === 1 ? `The backdoor opens tomorrow at 08:00` : `The backdoor opens at ${EXIT_AT}` : 'The backdoor is open. Get out.');
    sfx.heartbeat(); sfx.boom(0.5);
  }
  if (p.clues > o.clues) {
    beat('clue', `Key shard ${p.clues} of ${CLUES}`, p.clues >= CLUES ? 'KEY DECRYPTED' : 'SHARD RECOVERED', p.clues >= CLUES ? `Backdoor: ${CITY[s.exit.d].icon} ${CITY[s.exit.d].name}` : `${CLUES - p.clues} more to unlock the backdoor`);
    pulseFx('data'); sfx.chime(p.clues >= CLUES ? [523, 659, 784, 1047, 1319] : undefined); sfx.buzz(50);
  }
  if (p.wanted > o.wanted) { beat('wanted', 'Heat rising', `WANTED ${'★'.repeat(p.wanted)}`, 'They see further and run faster'); sfx.slam(); pulseFx('spot'); sfx.buzz([60, 40, 60]); }
  if (p.ping !== o.ping && p.ping) { pulseFx('ping'); sfx.radar(); sfx.buzz(30); }
  for (const e of s.log.slice(o.log)) {
    if (e.kind === 'escaped') { beat('lost', 'Out of sight', 'LOST THEM', e.mins ? `${e.mins} min on the run` : ''); sfx.chase(false); sfx.relief(); }
    if (e.kind === 'joker') { sfx.glitch(); sfx.whoosh(0.7); pulseFx('joker'); }
  }
  // Ping about to hit: a ticking clock, once a second.
  if (s.ping.warned && !s.travel && speed > 0 && now - p.tick > 1000) { sfx.clock(); p.tick = now; }
  // Running on empty: the world drains of colour and your heart thumps.
  const empty = (Object.keys(s.runner.needs) as Need[]).some((k) => s.runner.needs[k] <= 0);
  board.classList.toggle('starving', empty && !s.result);
  if (empty && speed > 0 && now - p.heart > 1700) { sfx.heartbeat(); p.heart = now; }
  prev = p;
}
/** How a run ends (decision 88): caught freezes on your catcher, escape pulls out to orbit, collapse fades out. */
function ending(now: number) {
  sfx.music('off');
  board.classList.remove('chased', 'starving');
  const res = s.result!;
  board.classList.add('ending', `end-${res.kind}`);
  if (res.kind === 'caught') {
    cine = { from: cineVal, to: CINE.end, t0: now };
    const h = res.by !== undefined ? s.hunters.find((x) => x.id === res.by) : undefined;
    const b = beatEl();
    b.className = 'beat caughtby';
    b.innerHTML = `${h ? `<canvas ${ptAttr('hunter', h.app, !!h.nemesis)}></canvas>` : ''}<div><small>${h?.nemesis ? '☠ Your nemesis' : 'Corp hunter'}</small><b>CAUGHT</b><span>${h ? `by ${esc(h.name)}` : ''}</span></div>`;
    paintPortraits(b);
    void b.offsetWidth; b.classList.add('on');
    sfx.sting(); setTimeout(() => { sfx.slam(); sfx.buzz([80, 50, 200]); }, 450);
  } else if (res.kind === 'win') {
    cine = { from: cineVal, to: 0.3, t0: now };
    board.classList.add('cinebars');
    pulseFx('white');
    beat('win', `${SURVIVE_DAYS} days · ${CLUES} shards`, 'ESCAPED', 'You slipped out of the city');
    sfx.fanfare(); sfx.whoosh(2.4); sfx.buzz([30, 60, 30, 60, 120, 60, 200]); setTimeout(() => { if (s.result?.kind === 'win') sfx.music('victory'); }, 4200);
  } else {
    beat('collapse', 'Your body gave out', 'COLLAPSED', '');
    sfx.flatline(); sfx.buzz([100, 800, 100, 1200, 100]);
  }
}

let last = performance.now();
/**
 * Frame pacing (playtest feedback, replaces decision 74's 30 fps play): never below 60 fps, up to 120 on
 * high-refresh screens whenever anything moves; a still screen (paused, overlay, title, end card) runs at 60.
 */
function targetFps(now: number) {
  if (cine || (s.result && now < endAt)) return 120;
  if (!started || s.result) return 60;
  const still = !s.travel && !tip && (speed === 0 || mapOpen || logOpen || jOpen);
  return still ? 60 : 120;
}
function loop(now: number) {
  requestAnimationFrame(loop);
  if (now - last < 1000 / targetFps(now) - 2) return;
  const dtMs = Math.min(100, now - last);
  last = now;
  // Time eases to a stop while a tip is up, and back when you dismiss it.
  // A hunter just spotted you: half speed for a second, red spotlight, banner.
  if (s.spotted && s.spotted !== alertFor) {
    alertFor = s.spotted;
    alert = { hunter: s.spotted.hunter, until: now + 1000, seen: s.spotted };
    if (curMenu() && typeof menu === 'function') menu = null;
    const b = $('alertbar');
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    sfx.sting(); sfx.buzz([40, 30, 80]);
    pulseFx('spot');
  }
  if (started) director(now);
  const slow = alert && now < alert.until ? 0.5 : 1;
  timeScale += ((tip ? 0 : slow) - timeScale) * Math.min(1, dtMs / 120);
  if (timeScale < 0.01) timeScale = 0;
  // The run just ended: close the menus and push the camera in on you before the end screen.
  if (s.result && !endAt) {
    menu = null; mapOpen = logOpen = false; jOpen = false;
    endAt = now + (s.result.kind === 'collapsed' ? 4800 : CINE.ms + 900);
    ending(now);
  }
  if (started && !s.result && !cine) {
    // Overlays from the dock (map, log, jokers) pause the game while open; a trip on the map keeps playing.
    const overlay = !s.travel && (mapOpen || logOpen || jOpen);
    const mult = overlay ? 0 : s.runner.sleep ? SLEEP_FF : s.runner.idle && !s.runner.queue.length ? Math.max(IDLE_FF, SPEED_MULT[speed]) : SPEED_MULT[speed];
    // A trip always plays out over ~3 seconds on the city map.
    let minutes = (s.travel ? ((s.travel.arrive - s.travel.depart) / 3) * (dtMs / 1000) : (dtMs / 1000) * MIN_PER_SEC * mult) * timeScale;
    while (minutes > 0 && !s.result) {
      const slice = Math.min(0.25, minutes);
      tick(s, slice);
      minutes -= slice;
    }
  }
  render(now, dtMs);
}
fit();
view.cam = tileToCell(s.runner.pos);
// Test hook (headless checks and the balance bot's screenshots).
(window as unknown as { __game: unknown }).__game = {
  get s() { return s; }, view, toScreen, tileToCell, grid: () => grid(s),
  get music() { return sfx.musicState(); }, get tip() { return tip?.key ?? null; }, skipTips: () => { tipsOff = true; tip = null; },
  deploy, set speed(v: number) { speed = v; },
};
requestAnimationFrame(loop);
void dist;

// Night sounds (decisions 100, 103): a click when a hunter you can see switches a flashlight on, a sting when a local is about to call.
let torchesOn = new Set<number>(), warned: unknown = null;
function nightCues() {
  const r = s.runner;
  if (s.callWarn && s.callWarn !== warned) { warned = s.callWarn; sfx.warnSting(); sfx.buzz([30, 40, 30]); }
  if (!s.callWarn) warned = null;
  const g = grid(s), on = new Set<number>();
  for (const h of huntersHere(s)) if (torchOn(s, h)) {
    on.add(h.id);
    if (!torchesOn.has(h.id) && !s.travel && g.lineOfSight(r.pos, h.pos) && dist(h.pos, r.pos) < 40) sfx.torchClick(1 - dist(h.pos, r.pos) / 60);
  }
  torchesOn = on;
}
