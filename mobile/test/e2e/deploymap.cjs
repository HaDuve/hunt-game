// The two threat screens before a run: the hunters, then the full-screen map with hold-to-deploy.
// node deploymap.cjs <webDir> <outDir> [prefix] [size]
// Saves <prefix><size>-<city>-hunters.png and -map.png for a small, a large and a wide city (3 across, 2 down), and walks Next, back and Enter with real input.
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, out, pre = '', only] = process.argv.slice(2);
const SIZES = { phone: [390, 844], small: [360, 640], tablet: [820, 1180], desktop: [1440, 900], low: [844, 390] };
(async () => {
  const srv = await serve(dir), b = await chromium.launch();
  const one = async (name, [width, height]) => {
    const touch = name !== 'desktop';
    const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
    await ctx.addInitScript((c) => { try { localStorage.setItem('survive.settings', JSON.stringify({ controls: c })); } catch {} }, touch ? 'tap' : 'mouse');
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), at = () => G(() => { const g = window.__game; return g.screen + (g.dropMap ? '/map' : ''); });
    await p.goto(srv.url);
    await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
    await wait(1200);
    await G(() => { const g = window.__game; g.enter(); g.introDone(); });
    for (const city of ['few', 'many', 'wide']) {
      // Look for a run whose city has the wanted number of districts.
      const n = await G(([few, wide]) => {
        const g = window.__game;
        g.meta.runs = few || wide ? 1 : 12; g.meta.perks = ['bottle'];
        if (!few) g.meta.nemesis = { name: 'Bloodhound', app: g.s.hunters[0].app, traits: ['eagle'], rank: wide ? 0 : 1, caught: 1, since: 1 };
        g.meta.unlocked = ['oldtown', 'downtown', 'harbor', 'riverside', 'market', 'campus', 'station', 'yards', 'suburbs'].slice(0, few ? 4 : 9);
        for (let i = 0; i < 25; i++) { g.nextRun(); const k = g.setup.keys.length; const c = g.setup.layout.cells, three = Math.max(...c.map((q) => q.x)) === 2 && Math.max(...c.map((q) => q.y)) === 1;
          if (wide ? three : few ? k <= 4 : k >= 6) { g.screen = 'brief'; g.deploy(); return k; } }
        return -1;
      }, [city === 'few', city === 'wide']);
      await wait(4200);
      await p.screenshot({ path: `${out}/${pre}${name}-${city}-hunters.png` });
      if (await G(() => !window.__game.showDropMap)) { console.log(name, city, n); continue; }
      const log = [n, await at()];
      if (touch) await p.getByLabel('See the map').tap(); else await p.keyboard.press('Enter');
      await wait(900); log.push(await at());
      await p.screenshot({ path: `${out}/${pre}${name}-${city}-map.png` });
      const zoom = p.getByLabel('Show the whole city');
      if (await zoom.count()) { await zoom.click(); await wait(500); await p.screenshot({ path: `${out}/${pre}${name}-${city}-map-whole.png` }); log.push('zoom'); await p.getByLabel('Zoom in').click(); await wait(200); }
      await p.getByLabel('Back to the hunters').click(); await wait(500); log.push(await at());
      await p.getByLabel('See the map').click(); await wait(400); log.push(await at());
      console.log(name, city, ...log);
    }
    console.log(name, 'errors', JSON.stringify(errs.slice(0, 3)));
    await ctx.close();
  };
  for (const [n, s] of Object.entries(SIZES)) if (!only || n === only) await one(n, s);
  await b.close(); srv.close();
})();
