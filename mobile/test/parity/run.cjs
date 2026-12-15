// node run.cjs <dir with index.html, bundle.js, canvaskit.wasm, fonts> <out dir>
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const dir = process.argv[2], out = process.argv[3] ?? dir;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.ttf': 'font/ttf' };
const srv = http.createServer((q, r) => { const f = path.join(dir, q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
srv.listen(0, async () => {
  const port = srv.address().port;
  const b = await chromium.launch();
  const p = await b.newPage();
  p.on('console', (m) => console.log('[page]', m.text()));
  p.on('pageerror', (e) => console.log('[err]', e.message));
  await p.goto(`http://localhost:${port}/index.html`);
  const cases = [
    { seed: 11, minutes: 5, w: 390, h: 700, tw: 63 },
    { seed: 2024, minutes: 300, w: 390, h: 700, tw: 82 },
    { seed: 77, minutes: 840, w: 820, h: 1000, tw: 96 },   // night, tablet
    { seed: 5, minutes: 60, w: 390, h: 700, tw: 115 },
  ];
  const res = await p.evaluate(([c]) => window.runParity('canvaskit.wasm', ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'], c), [cases]);
  for (const [i, r] of res.entries()) {
    if (r.portrait) { console.log(`portrait: ${(100 * r.diff / r.px).toFixed(2)}% pixels differ`); continue; }
    console.log(`case ${i} seed ${r.seed} t+${r.minutes}m ${r.w}x${r.h}: ${(100 * r.diff / r.px).toFixed(2)}% differ (>16), ${(100 * r.big / r.px).toFixed(2)}% strongly (>64)`);
    for (const k of ['canvas', 'skia', 'diffImg']) fs.writeFileSync(path.join(out, `case${i}-${k}.png`), Buffer.from(r[k].split(',')[1], 'base64'));
  }
  fs.writeFileSync(path.join(out, 'parity.json'), JSON.stringify(res.map(({ canvas, skia, diffImg, ...x }) => x), null, 1));
  await b.close(); srv.close();
});
