// Every menu and full screen, in either look: title, slots, settings, board, loadout, threat, intro, and in a run the map, log,
// hacks, level-up, debriefs, spoils and the finale. The three journeys run side by side.
// node menus.cjs <webDir> <outDir> [w] [h] [look=dollhouse|today] [lang=en|de] [only=a,b,c] [scale=1] [hour]
const { chromium } = require('playwright');
const fs = require('fs');
const serve = require('./serve.cjs');
const [dir, out, W = 390, H = 844, look = 'dollhouse', lang = 'en', only = 'a,b,c', scale = 1, hour] = process.argv.slice(2);
const app = { skin: 1, hair: 3, len: 1, beard: false };
const meta = (o) => JSON.stringify({
  v: 1, runs: 9, wins: 2, unlocked: ['oldtown', 'downtown', 'harbor', 'riverside', 'market', 'campus'], perks: ['bottle', 'burner', 'safehouse', 'jammer'], slots: 3, loadout: ['bottle', 'jammer'],
  starts: [], fresh: null, nemesis: { name: 'Vex', app, rank: 2, traits: ['eagle', 'bloodhound'], caught: 3, since: 2 },
  contacts: [{ name: 'Rosa', role: 'local', app, key: 'harbor', since: 4 }, { name: 'Theo', role: 'worker', app: { ...app, skin: 3, hair: 1 }, key: 'oldtown', since: 5 }], offer: null, you: { alias: 'Moth', hood: 7 }, best: { days: 4, shards: 3 },
  crew: [{ alias: 'Wren', hood: 4, run: 4 }, { alias: 'Moth', hood: 2, run: 7 }], lastCrew: [], ng: 0, ...o,
});
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(dir), errs = [];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (intro = '1') => {
    const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +scale, hasTouch: +W < 600, isMobile: +W < 600 });
    // The city behind the menus is drawn in software here: a few frames a second are plenty for stills, and leave the CPU to the menus.
    await ctx.addInitScript(() => { window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 150); window.cancelAnimationFrame = clearTimeout; });
    await ctx.addInitScript(([m1, m2, look, lang, intro]) => {
      if (localStorage.getItem('seeded')) return;
      const s = (k, v) => localStorage.setItem(k, v);
      s('seeded', '1'); s('survive.intro', intro); s('stc-tips-v1', '["you","hunter"]'); s('survive.meta', m1); s('survive.meta.2', m2);
      s('survive.settings', JSON.stringify({ controls: 'tap', lang })); s('stc_look', look === 'dollhouse' ? look : 'classic');
    }, [meta({}), meta({ runs: 31, wins: 7, crew: [{ alias: 'Nyx', hood: 1, run: 30 }], ng: 2, you: { alias: 'Nyx', hood: 1 }, nemesis: null }), look, lang, intro]);
    // Second lock on top of serve.cjs: nothing here may leave this machine.
    await ctx.route((x) => x.protocol.startsWith('http') && x.hostname !== 'localhost', (r) => { errs.push(`blocked ${r.request().url()}`); return r.abort(); });
    const p = await ctx.newPage();
    p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(srv.url); await p.waitForFunction(() => window.__game && !document.getElementById('boot')); // the loading screen is gone
    const G = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
    return { p, G, wait, shot: async (n, ms = 900) => { await wait(ms); await p.screenshot({ path: `${out}/${n}.png` }); } };
  };
  const run = async ({ p, G, wait }) => {
    await G(() => { const g = window.__game; g.enter(); g.deploy(); g.skipLineup(); }); await wait(600);
    await G(() => window.__game.breakoutSkip?.());
    await p.waitForFunction(() => { const g = window.__game; return g.screen === 'none' && !g.breakout && g.started; }); await wait(500);
    if (hour) await G((h) => { const s = window.__game.s; s.t = Math.floor(s.t / 1440) * 1440 + h * 60; }, +hour);
    await G(() => { const g = window.__game, s = g.s; g.skipTips(); g.tip = null; s.ping.next = 1e9; for (const h of s.hunters) { h.blindUntil = 1e9; h.path = []; h.mode = 'patrol'; h.target = null; } });
  };
  const journeys = {
    a: async () => {
      const x = await open(), { p, G, shot } = x;
      await shot('01-title', 2200);
      await G(() => window.__game.openSlots()); await shot('02-slots', 3500);
      await G(() => { window.__game.closeSlots(); window.__game.openSettings(); }); await shot('03-settings');
      await G(() => { window.__game.closeSettings(); window.__game.openBoard(); }); await shot('04-board');
      await G(() => { window.__game.closeBoard?.(); window.__game.boardOpen = null; window.__game.enter(); }); await shot('05-loadout', 6000);
      await G(() => window.__game.editAlias()); await shot('05b-alias', 500);
      await G(() => { window.__game.cancelAlias(); window.__game.deploy(); }); await shot('06-threat', 3600);
      await p.context().close();
      const y = await open('0');
      await y.G(() => window.__game.enter()); await y.shot('07-intro', 1500);
      await y.p.context().close();
    },
    b: async () => {
      const x = await open(), { p, G, shot, wait } = x;
      await run(x);
      await G(() => window.__game.toggleMap()); await shot('10-map');
      await G(() => { window.__game.closeMap(); window.__game.toggleLog(); }); await shot('11-log');
      await G(() => { const g = window.__game; g.closeLog(); g.s.jokers = ['blackout', 'decoy']; }).catch(() => {});
      await G(() => window.__game.openJokers()); await shot('12-hacks');
      await G(() => {
        const g = window.__game, rp = g.s.rpg; g.closeJokers();
        rp.skills = { lungs: 0.06, wind: 0.5, slip: 0.5, face: 0.06, luck: 2, charm: 0.08 }; rp.level = 6; rp.picks = 1;
        rp.offer = [{ key: 'camel', rarity: 0 }, { key: 'cool', rarity: 1 }, { key: 'lungs', rarity: 2 }];
      });
      await p.waitForFunction(() => window.__game.lvl); await shot('13-burst', 350);
      await G(() => window.__game.skipLevelBurst()); await wait(300); await G(() => window.__game.lvl?.phase === 'spin' && window.__game.skipLevelBurst()); await wait(200);
      await G(() => window.__game.selectSkill(1)); await shot('14-levelup', 700);
      await G(() => window.__game.takeSkill(1)); await wait(300);
      await G(() => { const g = window.__game; g.s.result = { kind: 'caught', by: g.s.hunters.find((h) => h.district === g.s.d)?.id ?? 0 }; });
      await p.waitForFunction(() => window.__game.screen === 'result'); await shot('15-caught', 2600);
      await G(() => window.__game.afterResult()); await shot('16-spoils', 2200);
      await G(() => { const g = window.__game; while (g.meta.offer) g.claimCard(g.spoils.cards.findIndex((c) => g.meta.offer.cards.includes(c))); });
      await p.getByRole('button', { name: lang === 'de' ? 'Nochmal' : 'Run again' }).click(); await p.waitForFunction(() => window.__game.screen === 'brief'); await shot('16b-again', 1500);
      await p.context().close();
    },
    c: async () => {
      const x = await open(), { p, G, shot } = x;
      await run(x);
      await G(() => { window.__game.s.result = { kind: 'win' }; });
      await p.waitForFunction(() => window.__game.screen === 'result'); await shot('17-escaped', 2600);
      await G(() => window.__game.afterResult()); await shot('18-finale', 3500);
      await p.context().close();
    },
  };
  await Promise.all(only.split(',').map((k) => journeys[k]().catch((e) => errs.push(`${k}: ${e.message.slice(0, 300)}`))));
  console.log('errors', JSON.stringify(errs.slice(0, 10)));
  await b.close(); srv.close();
})();
