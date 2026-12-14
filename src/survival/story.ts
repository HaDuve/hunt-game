// Intro slideshow and the end-of-run debrief (decision 66).
import { CITY } from './city';
import { CLUES, LogEntry, SURVIVE_DAYS, SimState, clock, dayOf, hour } from './sim';

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const HACKER = '#d42bb8';

// ---------- intro: five illustrated panels with typed captions ----------
type Slide = { tag: string; text: string; art: string };
const person = (x: number, y: number, s = 1, col = HACKER, back = false) => `
  <g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0" cy="40" rx="16" ry="4" fill="#000" opacity=".35"/>
    <path d="M-13 38 L-11 8 Q0 -2 11 8 L13 38 Z" fill="${col}"/>
    <circle cx="0" cy="-4" r="9" fill="${back ? '#9a1f86' : '#e9b48f'}"/>
    <path d="M-11 -2 Q-12 -17 0 -17 Q12 -17 11 -2 Q8 -11 0 -11 Q-8 -11 -11 -2 Z" fill="${col}" opacity=".9"/>
  </g>`;
const SLIDES: Slide[] = [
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
    text: `To find you, they'd need the key. You split it into ${CLUES} pieces and hid them across the city. Collect them, survive ${SURVIVE_DAYS} days, and get out.`,
    art: `
      <rect width="360" height="220" fill="#101a2c"/>
      ${[0, 1, 2].map((i) => `<g class="pop" style="animation-delay:${0.2 + i * 0.35}s" transform="translate(${70 + i * 60} 90)"><rect x="-24" y="-24" width="48" height="48" rx="12" fill="#1f2c4a" stroke="#ffd24a" stroke-width="2"/><text y="9" text-anchor="middle" font-size="24">🧩</text></g>`).join('')}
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
  root.innerHTML = `<div class="ipanel"><svg viewBox="0 0 360 220" preserveAspectRatio="xMidYMid meet"></svg></div>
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
    svg.parentElement!.classList.remove('kb'); void (svg.parentElement as HTMLElement).offsetWidth; svg.parentElement!.classList.add('kb');
    tag.textContent = sl.tag;
    dots.forEach((d, j) => d.classList.toggle('on', j <= i));
    let n = 0;
    p.textContent = '';
    clearInterval(typing); clearTimeout(timer);
    typing = window.setInterval(() => {
      n += 1;
      p.textContent = sl.text.slice(0, n);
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
  spotted: '🚨', escaped: '😮‍💨', ping: '📡', called: '📞', questioned: '💬', tracked: '🛡️', clue: '🧩', joker: '🃏', move: '📍', couch: '🛋️', empty: '⚠️', end: '🏁',
};
const time = (t: number) => `${String(hour(t)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const where = (e: LogEntry) => CITY[e.d]?.name ?? '';
const steps = (n: number) => `${n} step${n === 1 ? '' : 's'}`;

/** Advice for each way you gave yourself away. */
function advice(why: string): string {
  if (why.startsWith('still in your hacker')) return 'Copy someone\'s look early. In hacker clothes every hunter knows you on sight.';
  if (why.startsWith('asleep')) return 'Sleep indoors: a shelter bed, a couch, or a bench behind a garden fence.';
  if (why.startsWith('already wanted')) return 'Lie low after a chase. Each ★ makes hunters sharper and pings come sooner.';
  if (why.startsWith('running on empty')) return 'Empty needs slow you down and make your disguise easier to see through.';
  if (why.startsWith('walking to a couch')) return 'Walk to a couch on quiet streets, away from the hunters\' arrows.';
  if (why.startsWith('just unlucky')) return 'Watch the edge arrows and break line of sight before they get close.';
  return 'Odd things are noticed from much further. Do them out of sight, or browse in a shop afterwards.';
}
function leadAdvice(lead: string): string {
  if (lead === 'a ping') return 'Get under a roof before a ping: the circle doubles and they search the wrong streets.';
  if (lead.startsWith('a local')) return 'Hostile locals call the corp. Keep away from 😠 faces while wanted.';
  if (lead.startsWith('someone you')) return 'People who aren\'t friendly tell hunters where they met you.';
  return 'Leave districts unseen, and skip the metro at ★★ or more.';
}
const tally = (xs: string[]) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const row = (icon: string, title: string, sub?: string, n?: number) =>
  `<li><b>${icon}</b><div><span>${esc(title)}${n && n > 1 ? ` <em>×${n}</em>` : ''}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div></li>`;

/** The end screen: what happened, why, and what to try next time. */
export function debrief(s: SimState): string {
  const res = s.result!, log = s.log, end = log[log.length - 1];
  const spots = log.filter((e) => e.kind === 'spotted');
  const escapes = log.filter((e) => e.kind === 'escaped');
  const chaseMin = escapes.reduce((a, e) => a + (e.mins ?? 0), 0);
  const heading = { win: 'ESCAPED', caught: 'CAUGHT', collapsed: 'COLLAPSED' }[res.kind];
  const sections: string[] = [];

  // The last stretch: what led to the end (or out).
  const last = log.filter((e) => e.t >= (end?.t ?? s.t) - 120 && e.kind !== 'joker').slice(-5);
  if (res.kind !== 'win' && last.length)
    sections.push(`<h3>How it ended</h3><ol class="story">${last.map((e) => `<li><time>${time(e.t)}</time><b>${ICON[e.kind]}</b><span>${esc(e.text)}${e.why?.length ? `<small>${esc(e.why.join(' · '))}</small>` : ''}</span></li>`).join('')}</ol>`);

  const whys = tally(spots.flatMap((e) => (e.why ?? []).map((w) => w.replace(/ ★+$/, '').replace(/^running on empty.*/, 'running on empty'))).concat(res.kind === 'caught' && end?.kind === 'end' && end.why?.[0] === 'walked right up to them in your hacker look' ? ['still in your hacker look'] : []));
  const leads = tally(spots.map((e) => e.lead).filter((x): x is string => !!x));
  const pings = log.filter((e) => e.kind === 'ping').length, calls = log.filter((e) => e.kind === 'called').length;
  const asked = log.filter((e) => e.kind === 'questioned').length, traced = log.filter((e) => e.kind === 'tracked').length;
  const edge = [
    ...leads.map(([l, n]) => row('🎯', `They found you through ${l}`, leadAdvice(l), n)),
    ...(pings ? [row('📡', `${pings} ping${pings > 1 ? 's' : ''} told them roughly where you were`)] : []),
    ...(calls ? [row('📞', `Locals called you in ${calls}×`)] : []),
    ...(asked ? [row('💬', `They questioned people you met ${asked}×`)] : []),
    ...(traced ? [row('🛡️', `They followed your trail to a new district ${traced}×`)] : []),
  ];

  if (res.kind === 'win') {
    const close = [...spots, ...escapes].filter((e) => e.near !== undefined).sort((a, b) => a.near! - b.near!)[0];
    const closeSpot = close && (close.kind === 'spotted' ? close : [...spots].reverse().find((e) => e.t <= close.t));
    sections.push(`<h3>Closest call</h3><ul class="facts">${close
      ? row('😰', `${clock(close.t)} in ${where(close)}: a hunter got within ${steps(close.near!)}`, closeSpot?.why?.length ? `You were ${closeSpot.why.join(', ')}.` : undefined)
      : row('😎', 'No hunter ever got onto you.')}</ul>`);
    if (edge.length) sections.push(`<h3>What the hunters did well</h3><ul class="facts">${edge.join('')}</ul>`);
  } else {
    if (whys.length) sections.push(`<h3>Your mistakes</h3><ul class="facts">${whys.slice(0, 4).map(([w, n]) => row('❌', w[0].toUpperCase() + w.slice(1), advice(w), n)).join('')}</ul>`);
    if (res.kind === 'collapsed' && end?.why) sections.push(`<h3>What got you</h3><ul class="facts">${row('🥀', end.why[0][0].toUpperCase() + end.why[0].slice(1), 'Keep a fountain, tap or friendly face in reach. A couch night refills everything.')}</ul>`);
    if (edge.length) sections.push(`<h3>What helped the hunters</h3><ul class="facts">${edge.join('')}</ul>`);
    const best = escapes.filter((e) => e.near !== undefined).sort((a, b) => a.near! - b.near!)[0];
    if (best) sections.push(`<h3>Your best escape</h3><ul class="facts">${row('🏃', `${clock(best.t)} in ${where(best)}: lost them with a hunter ${steps(best.near!)} away`, best.mins ? `after a ${best.mins} min chase` : undefined)}</ul>`);
  }

  // Day-by-day timeline, the moments that mattered.
  const days = [...new Set(log.map((e) => dayOf(e.t)))];
  const tl = days.map((d) => {
    const es = log.filter((e) => dayOf(e.t) === d && e.kind !== 'ping');
    return `<details${d === dayOf(s.t) ? ' open' : ''}><summary>Day ${d} <span>${es.filter((e) => e.kind === 'spotted').length}🚨 · ${es.filter((e) => e.kind === 'clue').length}🧩</span></summary><ol class="story">${es.map((e) => `<li><time>${time(e.t)}</time><b>${ICON[e.kind]}</b><span>${esc(e.text)} <small>${esc(where(e))}</small></span></li>`).join('')}</ol></details>`;
  }).join('');

  return `<div class="dossier ${res.kind}">
    <div class="stamp">${heading}</div>
    <p class="lead">${esc(res.text)}</p>
    <p class="hint">${clock(s.t)} · ${end ? where(end) : ''}</p>
    <div class="stats">
      <div><b>${res.kind === 'win' || dayOf(s.t) - 1 >= SURVIVE_DAYS ? Math.max(SURVIVE_DAYS, dayOf(s.t) - 1) : `${dayOf(s.t) - 1}/${SURVIVE_DAYS}`}</b><small>days survived</small></div>
      <div><b>${s.runner.clues}/${CLUES}</b><small>clues</small></div>
      <div><b>${spots.length}</b><small>times spotted</small></div>
      <div><b>${(chaseMin / 60).toFixed(1)}h</b><small>on the run</small></div>
    </div>
    ${sections.join('')}
    ${log.length ? `<h3>Case file</h3><div class="timeline">${tl}</div>` : ''}
  </div>`;
}
