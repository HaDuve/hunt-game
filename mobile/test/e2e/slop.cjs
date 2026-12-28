// The slop check: load it in front of any script here and every screenshot is also read for faults a picture hides: words cut
// with "…", English left in the German game, buttons without a name, words under 10.5 px or under 4.5:1 contrast.
// PROBE=<out.jsonl> node -r ./slop.cjs menus.cjs <webDir> <outDir> 360 640 dollhouse de     then     node slop.cjs <out.jsonl>
// Contrast is measured against the lightest colour of a gradient, so read 3.5 to 4.5 as "look at it", not as a fault.
const fs = require('fs'), path = require('path');

/** In the page: what is wrong with the words and buttons on screen. */
const scan = () => {
  const out = { cut: [], unnamed: [], small: [], low: [], texts: [] };
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const rgba = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).map(Number); return { c: [r, g, b], a }; };
  const onTop = (e) => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!r.width && !!h && (e.contains(h) || h.contains(e)); };
  for (const e of document.querySelectorAll('div, span, a, button, input')) {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest('[aria-hidden="true"]')) continue;
    const cs = getComputedStyle(e), t = e.textContent.trim(), words = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
    if (words) out.texts.push(t);
    if (!onTop(e)) continue;
    if (/^(button|link|tab|switch)$/.test(e.getAttribute('role') ?? '') && !(e.getAttribute('aria-label') || t)) { const r = e.getBoundingClientRect(); out.unnamed.push(`at ${Math.round(r.left)}, ${Math.round(r.top)}`); }
    if (!words) continue;
    if ((cs.display !== 'inline' && e.scrollWidth > e.clientWidth + 1) || (cs.webkitLineClamp !== 'none' && e.scrollHeight > e.clientHeight + 3)) out.cut.push(t);
    if (parseFloat(cs.fontSize) < 10.5) out.small.push(t);
    let bg = null, seen = 1;
    for (let q = e; q; q = q.parentElement) {
      const s = getComputedStyle(q), c = rgba(s.backgroundImage.includes('gradient') ? s.backgroundImage : s.backgroundColor);
      if (!bg && c && c.a > 0.75) bg = c.c;
      seen *= +s.opacity;
    }
    const fg = rgba(cs.color);
    if (!bg || !fg) continue;
    const a = fg.a * seen, [hi, lo] = [lum(fg.c.map((v, i) => v * a + bg[i] * (1 - a))), lum(bg)].sort((x, y) => y - x), k = (hi + 0.05) / (lo + 0.05);
    if (k < 4.5) out.low.push(`${t} (${k.toFixed(1)})`);
  }
  return out;
};

if (require.main === module) {
  const de = fs.readFileSync(path.join(__dirname, '../../../src/survival/i18n.de.ts'), 'utf8');
  const DE = new Map([...de.matchAll(/^ {2}("(?:[^"\\]|\\.)*"): ("(?:[^"\\]|\\.)*")/gm)].map((m) => [JSON.parse(m[1]).toLowerCase(), JSON.parse(m[2]).toLowerCase()]));
  for (const l of fs.readFileSync(process.argv[2], 'utf8').trim().split('\n')) {
    const { shot, lang, texts, ...bad } = JSON.parse(l);
    if (lang === 'de') bad.english = texts.filter((x) => { const g = DE.get(x.toLowerCase()); return g !== undefined && g !== x.toLowerCase(); });
    for (const [k, v] of Object.entries(bad)) if (v.length) console.log(`${shot}  ${k}: ${[...new Set(v)].join(' | ')}`);
  }
} else {
  const { chromium } = require('playwright'), out = process.env.PROBE;
  if (!out) throw new Error('PROBE=<out.jsonl> says where the findings go');
  fs.writeFileSync(out, '');
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async (...o) => {
    const b = await launch(...o), context = b.newContext.bind(b);
    b.newContext = async (...o) => {
      const c = await context(...o);
      c.on('page', (p) => {
        const shoot = p.screenshot.bind(p);
        p.screenshot = async (o) => {
          const r = await shoot(o), lang = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('survive.settings')).lang; } catch { return null; } });
          fs.appendFileSync(out, `${JSON.stringify({ shot: path.basename(o?.path ?? '?'), lang, ...await p.evaluate(scan) })}\n`);
          return r;
        };
      });
      return c;
    };
    return b;
  };
}
