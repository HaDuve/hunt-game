// Main-thread cost of a running game, browser build vs port's web target (decision 74 measures the same).
// node perf.cjs <webDir> <orig|port> [w] [h] [seconds] [cpuThrottle]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const [dir, kind, W = 390, H = 844, SECS = 10, THROTTLE = 4] = process.argv.slice(2);
(async () => {
  const srv = await serve(dir);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: true, isMobile: +W < 600 });
  const p = await ctx.newPage();
  await p.goto(srv.url);
  await p.waitForTimeout(1500);
  await p.mouse.click(+W / 2, +H * 0.5);
  await p.waitForTimeout(800);
  if (kind === 'orig') {
    await p.click('.iskip');
    await p.waitForTimeout(1200);
    const bb = await p.locator('.cta.hold').boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up();
  } else {
    await p.getByRole('button', { name: 'Skip' }).click();
    await p.waitForTimeout(1200);
    await p.keyboard.press('Enter');
  }
  await p.waitForTimeout(7000);
  await p.evaluate(() => window.__game.skipTips());
  await p.waitForTimeout(1000);
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: +THROTTLE });
  const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  const a = await m();
  await p.waitForTimeout(+SECS * 1000);
  const z = await m();
  if (process.env.PROFILE) {
    const { profile } = await cdp.send('Profiler.stop');
    const self = new Map(), dt = profile.timeDeltas, byId = new Map(profile.nodes.map((n) => [n.id, n]));
    const cnt = new Map(); profile.samples.forEach((id, i) => cnt.set(id, (cnt.get(id) ?? 0) + (dt[i] ?? 0)));
    for (const [id, us] of cnt) { const n = byId.get(id); const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k) ?? 0) + us); }
    console.log([...self].sort((x, y) => y[1] - x[1]).slice(0, 30).map(([k, us]) => `${(us / 1000 / SECS).toFixed(1).padStart(6)} ms/s  ${k}`).join('\n'));
  }
  const t = await p.evaluate(() => window.__game.s.t);
  const d = (k) => z[k] - a[k];
  const res = { kind, size: `${W}x${H}`, throttle: +THROTTLE, mainMsPerSec: +(1000 * d('TaskDuration') / SECS).toFixed(1), scriptMsPerSec: +(1000 * d('ScriptDuration') / SECS).toFixed(1), layoutMsPerSec: +(1000 * (d('LayoutDuration') + d('RecalcStyleDuration')) / SECS).toFixed(1), layouts: d('LayoutCount'), recalcs: d('RecalcStyleCount'), layoutMs: +(1000 * d('LayoutDuration') / SECS).toFixed(1), heapMB: +(z.JSHeapUsedSize / 1048576).toFixed(1), nodes: z.Nodes, gameMin: +t.toFixed(0) };
  console.log(JSON.stringify(res));
  await b.close(); srv.close();
})();
