// Frame strips of the action animations: node run.cjs <out dir> [look] [hood]
// Bundles entry.ts with esbuild, draws every clip with the game's own figure, and saves PNG strips.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
// esbuild comes with the root's vite.
const esbuild = require(require.resolve('esbuild', { paths: [path.join(__dirname, '../../node_modules'), path.join(__dirname, '../../../node_modules')] }));
const [out = '.', look = 'hacker', hood = '#d42bb8'] = process.argv.slice(2);
const S = (label, want, ms, then, thenMs) => ({ label, want, ms, then, thenMs });
const sheets = {
  // Timed actions: the action, then 700 ms of recovery back to the walk.
  'actions-talk': [S('chat', 'chat', 1250, null, 500), S('ask (couch, lift)', 'ask', 1250, null, 500), S('ask for food', 'askFood', 1250, null, 600), S('ask for water', 'askBottle', 1250, null, 600), S('order at café', 'askCup', 1250, null, 600), S('copy a look', 'copy', 1300, null, 500), S('listen (partner)', 'listen', 1600, null, 400)],
  'actions-street': [S('drink / tap / sink', 'drink', 1300, null, 500), S('search bin / dryer', 'search', 1500, null, 600), S('recover shard', 'pickup', 1100, null, 600), S('backdoor', 'leave', 400, null, 400), S('board (go)', 'go', 500, null, 400), S('fence hop', 'hop', 125, null, 800), S('hide in bin', 'hide', 450, 'hidden', 700)],
  'actions-misc': [S('fake tip (phone)', 'tip', 1250, null, 500), S('read notices', 'read', 1250, null, 500), S('read papers', 'news', 1100, null, 500), S('swap clothes', 'swap', 1200, null, 500), S('restroom (wait)', 'wait', 700, null, 400), S('soup', 'soup', 1300, null, 500)],
  'idle': [S('sit (bench)', 'sit', 2400, null, 800), S('sit at café', 'sit:cafe', 4600, null, 800), S('sit, library', 'sit:library', 3600, null, 800), S('relax (grass)', 'relax', 2400, null, 1100), S('browse', 'browse', 2800, null, 400), S('pigeons', 'pigeons', 2600, null, 400), S('wash (wait)', 'wash', 2600, null, 400), S('sleep → wake', 'sleep', 2000, null, 1300), S('pop out of bin', 'hidden', 200, null, 700)],
};
(async () => {
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'poses-'));
  await esbuild.build({ entryPoints: [path.join(__dirname, 'entry.ts')], bundle: true, outfile: path.join(tmp, 'b.js'), format: 'iife', logLevel: 'error' });
  fs.writeFileSync(path.join(tmp, 'index.html'), '<!doctype html><body style="margin:0;background:#000"><script src="b.js"></script>');
  const b = await chromium.launch();
  const p = await b.newPage();
  p.on('pageerror', (e) => console.log('[err]', e.message));
  await p.goto('file://' + path.join(tmp, 'index.html'));
  for (const [name, rows] of Object.entries(sheets)) {
    const url = await p.evaluate(([r, lk, hd]) => window.strips(r, 9, 150, lk, hd), [rows, look, hood]);
    fs.writeFileSync(path.join(out, `strip-${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
    console.log('strip', name);
  }
  await b.close();
})();
