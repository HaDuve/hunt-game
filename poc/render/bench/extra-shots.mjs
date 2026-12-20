// Hero shots for the PR: street level wet vs dry, and the iso game camera. Needs `vite preview` on :4173.
import { chromium } from 'playwright';
const BASE = process.env.BASE ?? 'http://localhost:4173/';
const shots = [['street-high', 'q=high&t=4&cam=street'], ['street-dry-high', 'q=high&t=4&cam=street&wet=0&rain=0'], ['iso-mid', 'q=mid&t=12&cam=iso'], ['hero-high-hud', 'q=high&t=12&cam=hero']];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
for (const [name, q] of shots) {
  await page.goto(`${BASE}?${q}${name.endsWith('hud') ? '' : '&hud=0'}`);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `bench/shots/${name}.jpg`, type: 'jpeg', quality: 80 });
}
await browser.close();
