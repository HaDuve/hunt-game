// Screenshot helper: node bench/shot.mjs <url-query> <out.png> [w h]
import { chromium } from 'playwright';
const [, , q, out, w = '1280', h = '720'] = process.argv;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(`http://localhost:4173/?${q}`);
await page.waitForTimeout(+(process.env.WAIT ?? 6000));
await page.screenshot({ path: out });
console.log(await page.evaluate(() => document.getElementById('hud').textContent));
if (errs.length) console.log('ERRORS:\n' + errs.slice(0, 8).join('\n'));
await browser.close();
