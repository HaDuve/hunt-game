// Intro slideshow and the end-of-run debrief (decision 66).
import { CITY } from './city';
import * as sfx from './audio';
import { CLUES, CatchScene, EXIT_AT, LogEntry, SURVIVE_DAYS, SimState, clock, dayOf, hour } from './sim';

export const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const HACKER = '#d42bb8';

// ---------- intro: five illustrated panels with typed captions ----------
export type Slide = { tag: string; text: string; art: string };
const shade = (hex: string, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
/** A person drawn like the in-game figure (render.ts), so the intro's hacker is the one you play: hood up, visor, dark legs. */
const person = (x: number, y: number, s = 1, col = HACKER, back = false) => {
  const hacker = col === HACKER, hood = shade(HACKER, 0.8);
  const head = back && hacker ? `<circle cx="0" cy="-21.8" r="3.9" fill="${hood}"/>`
    : `<circle cx="0" cy="-21.5" r="3.3" fill="#e9b48f"/>` + (hacker
      ? `<path d="M-3.71 -20.6 A3.9 3.9 0 1 1 3.71 -20.6 Z" fill="${hood}"/><rect x="-0.5" y="-22.6" width="3.6" height="1.4" rx=".6" fill="#111"/>`
      : `<path d="M-3.78 -22.07 A3.4 3.4 0 1 1 2.98 -22.07 Z" fill="#3a2a20"/>`);
  return `
  <g transform="translate(${x} ${y + 40}) scale(${s * 2.35})">
    <ellipse cx="0" cy="0" rx="5.6" ry="1.6" fill="#000" opacity=".35"/>
    <path d="M-1.2 -9 L-1.2 -1 M1.2 -9 L1.2 -1" stroke="#394050" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M-2.6 -16 L-3 -10 M2.6 -16 L3 -10" stroke="${shade(col, 0.75)}" stroke-width="1.8" stroke-linecap="round"/>
    <rect x="-3.2" y="-18" width="6.4" height="9.5" rx="2.4" fill="${col}"/>
    ${back ? '' : `<path d="M2.6 -16 L3 -10" stroke="${shade(col, 0.9)}" stroke-width="1.8" stroke-linecap="round"/>`}
    ${head}
  </g>`;
};
export const SLIDES: Slide[] = [
  {
    tag: '23:47 · Corp tower, floor 31',
    text: 'Everyone has gone home. You haven\'t.',
    art: `
      <rect width="360" height="220" fill="#0a0f1c"/>
      <g opacity=".5">${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${12 + i * 58}" y="14" width="44" height="64" fill="#13203a"/><rect x="${12 + i * 58}" y="14" width="44" height="64" fill="url(#skyglow)"/>`).join('')}</g>
      <rect x="0" y="150" width="360" height="70" fill="#0d1424"/>
      <rect x="70" y="128" width="220" height="10" rx="2" fill="#24314f"/>
      <g class="glow">
        <rect x="110" y="70" width="70" height="52" rx="3" fill="#06170f" stroke="#1f6" stroke-width="1.5"/>
        <rect x="186" y="70" width="70" height="52" rx="3" fill="#06170f" stroke="#1f6" stroke-width="1.5"/>
        <g class="code" fill="#3ddc84">${Array.from({ length: 14 }, (_, i) => `<rect x="${116 + (i % 2) * 76}" y="${76 + Math.floor(i / 2) * 6}" width="${18 + ((i * 37) % 40)}" height="2.5" rx="1"/>`).join('')}</g>
      </g>
      <ellipse cx="183" cy="100" rx="120" ry="60" fill="#3ddc84" opacity=".08"/>
      ${person(183, 112, 1.25, HACKER, true)}
      <defs><linearGradient id="skyglow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b4a8a" stop-opacity=".6"/><stop offset="1" stop-color="#0a0f1c" stop-opacity="0"/></linearGradient></defs>`,
  },
  {
    tag: 'Download complete',
    text: 'Proof of what the corp has been hiding. All of it, on one stick.',
    art: `
      <rect width="360" height="220" fill="#06170f"/>
      <g fill="#3ddc84" opacity=".18">${Array.from({ length: 22 }, (_, i) => `<text x="${(i * 53) % 360}" y="${12 + ((i * 29) % 210)}" font-family="monospace" font-size="10">${['0x7f', 'SELECT *', 'ssh root', '█▓▒░', 'decrypt', '/vault/'][i % 6]}</text>`).join('')}</g>
      <rect x="60" y="62" width="240" height="96" rx="10" fill="#0b2418" stroke="#3ddc84" stroke-width="1.5"/>
      <text x="80" y="92" fill="#bfffd9" font-family="monospace" font-size="13">▸ vault/evidence.tar</text>
      <rect x="80" y="108" width="200" height="12" rx="6" fill="#123824"/>
      <rect class="bar" x="80" y="108" width="200" height="12" rx="6" fill="#3ddc84"/>
      <text class="done" x="80" y="144" fill="#3ddc84" font-family="monospace" font-size="12">100% · 4.2 GB · COPIED</text>
      <g transform="translate(276 150) rotate(-18)"><rect width="34" height="14" rx="3" fill="${HACKER}"/><rect x="34" y="3" width="10" height="8" fill="#ccc"/></g>`,
  },
  {
    tag: 'CAM 07 · Lobby',
    text: 'But camera 7 saw you leave. By morning, your face is on every screen they own.',
    art: `
      <rect width="360" height="220" fill="#1c2420"/>
      <g filter="url(#grain)" opacity=".9">
        <path d="M0 220 L120 120 L240 120 L360 220 Z" fill="#2a332e"/>
        <rect x="120" y="40" width="120" height="80" fill="#222b27"/>
        <rect x="160" y="62" width="40" height="58" fill="#33403a"/>
        ${person(178, 128, 1.1, '#6c7a72')}
      </g>
      <rect class="lock" x="150" y="96" width="56" height="84" fill="none" stroke="#ff4d4d" stroke-width="2"/>
      <text class="lock" x="150" y="92" fill="#ff4d4d" font-family="monospace" font-size="10">MATCH 97%</text>
      <g fill="#cfe" font-family="monospace" font-size="11"><text x="14" y="22">CAM 07</text><text x="250" y="210">03-12 23:58:14</text></g>
      <circle class="rec" cx="330" cy="18" r="6" fill="#ff3b3b"/><text x="292" y="22" fill="#ff8080" font-family="monospace" font-size="11">REC</text>
      <g opacity=".12">${Array.from({ length: 55 }, (_, i) => `<rect y="${i * 4}" width="360" height="1.5" fill="#000"/>`).join('')}</g>
      <defs><filter id="grain"><feTurbulence baseFrequency=".9" numOctaves="1" result="n"/><feColorMatrix type="saturate" values="0"/><feBlend in="SourceGraphic" mode="multiply"/></filter></defs>`,
  },
  {
    tag: 'Day 1 · 08:00',
    text: 'Their hunters are out on every street. Four districts. Nowhere you can go home to.',
    art: `
      <rect width="360" height="220" fill="#0f1626"/>
      <g stroke="#2d3d63" stroke-width="5" stroke-linecap="round"><path d="M115 110 L209 40 L281 121 L151 185 Z M115 110 L281 121"/></g>
      ${CITY.map((c) => `<g transform="translate(${c.map.x * 360} ${c.map.y * 220})"><circle r="26" fill="#1c2742" stroke="#3a4f80" stroke-width="2"/><text y="7" text-anchor="middle" font-size="20">${c.icon}</text><text y="42" text-anchor="middle" fill="#a9b3cc" font-size="10" font-family="system-ui">${c.name}</text></g>`).join('')}
      ${[[100, 90], [135, 125], [200, 30], [225, 52], [270, 105], [300, 132], [140, 175], [168, 196]].map(([x, y], i) => `<g class="hunt" style="animation-delay:${i * 0.18}s" transform="translate(${x} ${y})"><circle r="9" fill="#ff4d4d" opacity=".25"/><circle r="4" fill="#ff4d4d"/></g>`).join('')}`,
  },
  {
    tag: 'The plan',
    text: `Your crew built you a backdoor out of the city, locked behind one key. It's split into ${CLUES} shards, stashed at dead drops across town. Recover them, survive ${SURVIVE_DAYS} days, and the backdoor opens at ${EXIT_AT}.`,
    art: `
      <rect width="360" height="220" fill="#101a2c"/>
      ${[0, 1, 2].map((i) => `<g class="pop" style="animation-delay:${0.2 + i * 0.35}s" transform="translate(${70 + i * 60} 90)"><rect x="-24" y="-24" width="48" height="48" rx="12" fill="#0f2430" stroke="#2ee6ff" stroke-width="2"/><text y="9" text-anchor="middle" font-size="24">💾</text></g>`).join('')}
      <g class="pop" style="animation-delay:1.3s" transform="translate(268 90)"><rect x="-30" y="-24" width="60" height="48" rx="12" fill="#1f2c4a" stroke="#3ddc84" stroke-width="2"/><text y="9" text-anchor="middle" font-size="24">🚪</text></g>
      <text x="230" y="96" fill="#a9b3cc" font-size="22" text-anchor="middle">→</text>
      <g class="pop" style="animation-delay:1.7s"><rect x="90" y="150" width="180" height="34" rx="17" fill="#2a1630" stroke="${HACKER}"/><text x="180" y="172" text-anchor="middle" fill="#fff" font-size="13" font-family="system-ui" font-weight="700">🗓️ Survive ${SURVIVE_DAYS} days</text></g>`,
  },
];

/** Plays the intro over `root`; tap to advance, Skip to leave. Calls `done` once. */
export function playIntro(root: HTMLElement, done: () => void) {
  let i = -1, timer = 0, typing = 0, finished = false;
  root.className = 'intro';
  root.style.display = 'flex';
  root.innerHTML = `<i class="ibar t"></i><i class="ibar b"></i><div class="ipanel"><svg viewBox="0 0 360 220" preserveAspectRatio="xMidYMid meet"></svg></div>
    <div class="icap"><small></small><p></p></div>
    <div class="idots">${SLIDES.map(() => '<i></i>').join('')}</div>
    <button class="iskip">Skip ⏭</button>`;
  const svg = root.querySelector('svg')!, tag = root.querySelector('.icap small')!, p = root.querySelector('.icap p')!;
  const dots = Array.from(root.querySelectorAll('.idots i'));
  const end = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer); clearInterval(typing);
    root.style.display = 'none'; root.className = 'cover'; root.innerHTML = '';
    done();
  };
  const show = (k: number) => {
    i = k;
    if (i >= SLIDES.length) return end();
    const sl = SLIDES[i];
    svg.innerHTML = sl.art;
    // Hard cut with a glitch, and a sound cue per beat (decision 87).
    const panel = svg.parentElement as HTMLElement;
    panel.classList.remove('kb', 'glitch'); root.classList.remove('alarm'); void panel.offsetWidth; panel.classList.add('kb', 'glitch');
    sfx.glitch();
    if (i === 1) [0, 1, 2, 3, 4, 5, 6, 7].forEach((k) => setTimeout(() => !finished && sfx.tick(1.4), 300 + k * 260));
    if (i === 2) { setTimeout(() => { if (finished) return; root.classList.add('alarm'); sfx.alarm(); sfx.buzz([60, 60, 60]); }, 1000); }
    if (i === 3) { sfx.boom(1); sfx.buzz(60); }
    if (i === 4) setTimeout(() => !finished && sfx.boom(0.5), 1300);
    tag.textContent = sl.tag;
    dots.forEach((d, j) => d.classList.toggle('on', j <= i));
    let n = 0;
    p.textContent = '';
    clearInterval(typing); clearTimeout(timer);
    typing = window.setInterval(() => {
      n += 1;
      p.textContent = sl.text.slice(0, n);
      if (n % 3 === 0 && sl.text[n - 1] !== ' ') sfx.tick();
      if (n >= sl.text.length) { clearInterval(typing); typing = 0; timer = window.setTimeout(() => show(i + 1), 2600); }
    }, 28);
    const last = i === SLIDES.length - 1;
    (root.querySelector('.iskip') as HTMLElement).textContent = last ? 'Run ▶' : 'Skip ⏭';
  };
  root.onclick = (e) => {
    if ((e.target as HTMLElement).classList.contains('iskip')) return end();
    const sl = SLIDES[i];
    if (typing) { clearInterval(typing); typing = 0; p.textContent = sl.text; timer = window.setTimeout(() => show(i + 1), 2600); return; }
    show(i + 1);
  };
  show(0);
}

// ---------- outro: the case file ----------
const ICON: Record<LogEntry['kind'], string> = {
  spotted: '🚨', escaped: '😮‍💨', ping: '📡', called: '📞', questioned: '💬', tracked: '🛡️', clue: '💾', joker: '🃏', move: '📍', couch: '🛋️', empty: '⚠️', end: '🏁',
};
const time = (t: number) => `${String(hour(t)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const where = (e: LogEntry) => CITY[e.d]?.name ?? '';
const steps = (n: number) => `${n} step${n === 1 ? '' : 's'}`;

export type Factor = { key: string; icon: string; title: string; text: string; tip: string; avoidable: boolean };
/** Every way this catch can be read, most telling first (decision 76). */
export function factors(s: SimState, end: LogEntry | undefined): Factor[] {
  const last = [...s.log].reverse().find((e) => e.kind === 'spotted');
  const sc: CatchScene = end?.scene ?? { hunters: 0, sides: 0, doing: last?.doing, chaseMin: 0, asleep: false, hiding: false, indoors: false, empty: [], wanted: s.wanted, look: s.runner.look, lead: last?.lead, why: last?.why ?? [] };
  const out: Factor[] = [];
  const doing = sc.doing ?? '';
  const odd = doing && !['walking', 'standing around', 'walking to a couch', 'asleep indoors'].includes(doing);
  if (end?.text.includes('dumpster')) out.push({ key: 'dumpster', icon: '🗑️', title: 'Trapped in a dumpster', text: 'A hunter watched you climb in, then simply opened the lid.', tip: 'Hide only once you have broken line of sight. In view, a dumpster is a cage.', avoidable: true });
  if (sc.look === 'hacker' || end?.why?.[0]?.includes('hacker look')) out.push({ key: 'hacker', icon: '🕶️', title: 'Recognised on sight', text: 'You were still in your hacker clothes: every hunter has your photo.', tip: 'Copy a local\'s look in the first minutes. Disguised, hunters only notice you up close.', avoidable: true });
  if (sc.hunters >= 2 && sc.sides >= 2) out.push({ key: 'surrounded', icon: '🎯', title: 'Surrounded', text: `${sc.hunters} hunters closed in from ${sc.sides} sides. Every way out was covered.`, tip: 'When a second hunter shows up, break off at once: turn a corner, go indoors, or play 💨 smoke or 🌑 blackout before they pinch you.', avoidable: false });
  if (doing.startsWith('asleep out') || (sc.asleep && !sc.indoors)) out.push({ key: 'asleep', icon: '💤', title: 'Caught napping', text: 'They found you asleep out in the open.', tip: 'Sleep where eyes can\'t reach: a shelter bed, a couch, or a bench behind a garden fence.', avoidable: true });
  else if (odd) out.push({ key: 'redhanded', icon: '🫢', title: 'Caught red-handed', text: `They surprised you ${doing}. Odd behaviour is noticed from much further away.`, tip: 'Before you do something odd, make sure no hunter is around. Afterwards, browse a shop to look normal again.', avoidable: true });
  if (sc.lead === 'a ping') out.push({ key: 'ping', icon: '📡', title: 'The ping found you', text: 'A ping sent them straight to your area while you were out in the open.', tip: 'When a ping is minutes away, get under a roof: the trace blurs and they search the wrong streets.', avoidable: true });
  if (sc.lead && /local|someone you|shopkeeper/.test(sc.lead)) out.push({ key: 'ratted', icon: '📞', title: 'Ratted out', text: `They came because of ${sc.lead}.`, tip: 'Unfriendly people talk. Keep away from grumpy, suspicious locals while wanted, and don\'t push people until they snap.', avoidable: true });
  if (sc.lead?.startsWith('a trace')) out.push({ key: 'traced', icon: '🛡️', title: 'Followed', text: `They tracked you here: ${sc.lead.replace('a trace (', '').replace(')', '')}.`, tip: 'Leave districts when no hunter sees you, and avoid the metro at ★★ or more.', avoidable: true });
  if (sc.empty.length) out.push({ key: 'slow', icon: '🐢', title: 'Too weak to run', text: `Running on empty (${sc.empty.map((k) => ({ thirst: 'water', hunger: 'food', energy: 'sleep' } as Record<string, string>)[k]).join(', ')}) slowed you down.`, tip: 'Top up before you go clue hunting. A couch night refills everything.', avoidable: true });
  if (sc.wanted >= 2) out.push({ key: 'wanted', icon: '★', title: `Wanted ${'★'.repeat(sc.wanted)}`, text: 'Each star makes hunters see further and run faster.', tip: 'After a chase, lie low for 2 calm hours and the star drops.', avoidable: true });
  if (sc.chaseMin >= 15 && !out.some((f) => f.key === 'surrounded')) out.push({ key: 'outrun', icon: '🏃', title: 'Run down', text: `They stayed on your heels for ${sc.chaseMin} min.`, tip: 'Long chases are lost on open streets. Break line of sight around corners, through doors, or over a fence.', avoidable: false });
  if (!out.length) out.push({ key: 'luck', icon: '🎲', title: 'Wrong corner', text: `A patrol turned the corner right onto you while you were ${doing || 'walking'}.`, tip: 'Keep moving with the crowd and keep an eye out: patrols turn corners when you least expect.', avoidable: false });
  return out;
}

/** The main reason for a catch (factor key), for the nemesis trait and the perk it teaches. */
export function mainCause(s: SimState): string {
  const end = [...s.log].reverse().find((e) => e.kind === 'end');
  return factors(s, end)[0].key;
}

/** One line in a list: icon, title, optional small text. */
export type Row = { icon: string; title: string; sub?: string };
/** A debrief section (decision 76), as data so the browser and the React Native port render the same thing. */
export type DebriefSection =
  | { kind: 'scene'; icon: string; title: string; text: string; verdict?: { tone: 'fair' | 'luck'; text: string } }
  | { kind: 'facts'; heading: string; rows: Row[] }
  | { kind: 'tips'; heading: string; tips: string[] };
export type DebriefDay = { day: number; spotted: number; clues: number; entries: { time: string; icon: string; text: string; where: string }[] };
export type Debrief = {
  kind: 'win' | 'caught' | 'collapsed'; heading: string; hint: string; sections: DebriefSection[];
  stats: { value: string; label: string }[]; days: DebriefDay[];
};

/** The end screen as data: one scene, whether it was fair, and what to try next run. */
export function debriefData(s: SimState): Debrief {
  const res = s.result!, log = s.log, end = [...log].reverse().find((e) => e.kind === 'end');
  const spots = log.filter((e) => e.kind === 'spotted');
  const escapes = log.filter((e) => e.kind === 'escaped');
  const chaseMin = escapes.reduce((a, e) => a + (e.mins ?? 0), 0) + (end?.scene?.chaseMin ?? 0);
  const heading = { win: 'ESCAPED', caught: 'CAUGHT', collapsed: 'COLLAPSED' }[res.kind];
  const sections: DebriefSection[] = [];

  if (res.kind === 'caught') {
    const fs = factors(s, end), main = fs[0], also = fs.slice(1, 3);
    const mistakes = fs.filter((f) => f.avoidable);
    const verdict = mistakes.length
      ? { tone: 'fair' as const, text: `⚖️ Fair catch · ${mistakes.length} avoidable mistake${mistakes.length > 1 ? 's' : ''}` }
      : { tone: 'luck' as const, text: '🎲 Tough luck · you played it clean' };
    sections.push({ kind: 'scene', icon: main.icon, title: main.title, text: main.text, verdict });
    if (also.length) sections.push({ kind: 'facts', heading: 'Also against you', rows: also.map((f) => ({ icon: f.icon, title: f.title, sub: f.text })) });
    const first = [...spots].reverse()[0];
    if (first) sections.push({ kind: 'facts', heading: 'The turning point', rows: [{ icon: '⏱️', title: `${clock(first.t)} · ${where(first)}`, sub: `A hunter${first.lead ? ` sent by ${first.lead}` : ' on patrol'} spotted you ${first.doing ?? ''}${extra(first)}.` }] });
    sections.push({ kind: 'tips', heading: 'Next run, try this', tips: [main, ...also].map((f) => f.tip) });
  } else if (res.kind === 'collapsed') {
    const need = end?.why?.[0] ?? 'a need ran empty';
    sections.push({ kind: 'scene', icon: '🥀', title: 'Ran dry', text: `${need[0].toUpperCase()}${need.slice(1)}. The hunters didn't even need to catch you.`, verdict: { tone: 'fair', text: '⚖️ Avoidable' } });
    sections.push({ kind: 'tips', heading: 'Next run, try this', tips: ['Keep a fountain, tap or friendly face in reach, and drink before you set off.', 'Ask a friendly local for a couch at night: one night refills every need.'] });
  } else {
    const close = [...spots, ...escapes].filter((e) => e.near !== undefined).sort((a, b) => a.near! - b.near!)[0];
    sections.push(spots.length <= 1
      ? { kind: 'scene', icon: '😎', title: 'Clean getaway', text: spots.length ? 'They saw you once and never got close again.' : 'Not a single hunter ever got onto you.' }
      : { kind: 'scene', icon: '😰', title: 'Close shave', text: close ? `${clock(close.t)} in ${where(close)}: a hunter got within ${steps(close.near!)} of you.` : `Spotted ${spots.length} times and still out.` });
    const best = [...spots].sort((a, b) => (a.near ?? 99) - (b.near ?? 99))[0];
    if (best?.lead) sections.push({ kind: 'facts', heading: 'Their best move', rows: [{ icon: '🎯', title: `They found you through ${best.lead}`, sub: leadAdvice(best.lead) }] });
  }
  // A habit worth knowing about: the same thing behind most spottings.
  const habits = tally(spots.map((e) => e.doing ?? '').filter((d) => d && !['walking', 'standing around'].includes(d)));
  if (habits[0] && habits[0][1] >= 3) sections.push({ kind: 'facts', heading: 'Your habit', rows: [{ icon: '🔁', title: `${habits[0][1]} of your ${spots.length} spottings came while ${habits[0][0]}` }] });

  const days = [...new Set(log.map((e) => dayOf(e.t)))].map((d) => {
    const es = log.filter((e) => dayOf(e.t) === d && e.kind !== 'ping');
    return { day: d, spotted: es.filter((e) => e.kind === 'spotted').length, clues: es.filter((e) => e.kind === 'clue').length, entries: es.map((e) => ({ time: time(e.t), icon: ICON[e.kind], text: e.text, where: where(e) })) };
  });
  const stats = [
    { value: String(res.kind === 'win' || dayOf(s.t) - 1 >= SURVIVE_DAYS ? Math.max(SURVIVE_DAYS, dayOf(s.t) - 1) : `${dayOf(s.t) - 1}/${SURVIVE_DAYS}`), label: 'days' },
    { value: `${s.runner.clues}/${CLUES}`, label: 'shards' },
    { value: String(spots.length), label: 'spotted' },
    { value: `${(chaseMin / 60).toFixed(1)}h`, label: 'on the run' },
  ];
  return { kind: res.kind, heading, hint: `${clock(s.t)} · ${end ? where(end) : ''}`, sections, stats, days };
}

/** The end screen as HTML (browser build). */
export function debrief(s: SimState): string {
  const d = debriefData(s);
  const scene = (icon: string, title: string, text: string, badge?: string) =>
    `<div class="scene"><div class="sicon">${icon}</div><div><b>${esc(title)}</b><p>${esc(text)}</p>${badge ?? ''}</div></div>`;
  const tip = (t: string) => `<li><b>💡</b><span>${esc(t)}</span></li>`;
  const sections = d.sections.map((x) => x.kind === 'scene'
    ? scene(x.icon, x.title, x.text, x.verdict ? `<span class="verdict ${x.verdict.tone}">${x.verdict.text}</span>` : undefined)
    : x.kind === 'facts'
      ? `<h3>${x.heading}</h3><ul class="facts">${x.rows.map((r) => row(r.icon, r.title, r.sub)).join('')}</ul>`
      : `<h3>${x.heading}</h3><ul class="tips">${x.tips.map(tip).join('')}</ul>`);
  const tl = d.days.map((day) => `<details><summary>Day ${day.day} <span>${day.spotted}🚨 · ${day.clues}💾</span></summary><ol class="story">${day.entries.map((e) => `<li><time>${e.time}</time><b>${e.icon}</b><span>${esc(e.text)} <small>${esc(e.where)}</small></span></li>`).join('')}</ol></details>`).join('');
  return `<div class="dossier ${d.kind}">
    <div class="stamp">${d.heading}</div>
    <p class="hint">${d.hint}</p>
    ${sections.join('')}
    <div class="stats">
      ${d.stats.map((x) => `<div><b>${x.value}</b><small>${x.label}</small></div>`).join('\n      ')}
    </div>
    ${s.log.length ? `<details class="casefile"><summary>📁 Full case file</summary><div class="timeline">${tl}</div></details>` : ''}
  </div>`;
}
/** The reasons behind a spotting that the "doing" text doesn't already say. */
const extra = (e: LogEntry) => { const w = (e.why ?? []).filter((x) => !x.startsWith('just unlucky') && !(e.doing ?? '').includes(x)); return w.length ? `, ${w.join(', ')}` : ''; };
const leadAdvice = (lead: string): string =>
  lead === 'a ping' ? 'Get under a roof before a ping.' : /local|someone you|shopkeeper/.test(lead) ? 'Unfriendly people talk to hunters.' : 'Leave districts unseen.';
const tally = (xs: string[]) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const row = (icon: string, title: string, sub?: string) =>
  `<li><b>${icon}</b><div><span>${esc(title)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div></li>`;
