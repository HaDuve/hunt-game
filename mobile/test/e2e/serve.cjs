// Tiny static server for the web export (SPA fallback to index.html), with a stand-in leaderboard.
// An export carries the live leaderboard's address (mobile/.env), and every finished run posts there. The scripts finish
// runs all the time, so the address is swapped for this server's own while the bundle is served: test scores never go online.
const http = require('http'), fs = require('fs'), path = require('path');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
const LIVE = /https:\/\/survive-board\.[\w.-]+\.workers\.dev/g;
const ROWS = ['Moth', 'Echo', 'Static', 'Pixel', 'Sable', 'Kestrel', 'Jinx', 'Wren', 'Onyx', 'Juno'].map((name, i) => ({ id: i + 1, rank: i + 1, name, score: 4200 - i * 370, level: 11 - i, days: 4, won: i < 3, close: 2, grade: null }));
module.exports = (dir) => new Promise((res) => {
  const s = http.createServer((q, r) => {
    const url = decodeURIComponent(q.url.split('?')[0]), own = `http://localhost:${s.address().port}`;
    if (url === '/scores') {
      q.resume();
      r.writeHead(200, { 'content-type': 'application/json' });
      return r.end(JSON.stringify(q.method === 'POST' ? { rank: { day: 1, all: 2 }, best: 0 } : { rows: ROWS }));
    }
    if (url === '/reports') { q.resume(); r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{"ok":true}'); }
    let f = path.join(dir, url);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html');
    r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
    if (path.extname(f) === '.js') return r.end(fs.readFileSync(f, 'utf8').replace(LIVE, own));
    fs.createReadStream(f).pipe(r);
  });
  s.listen(0, () => res({ url: `http://localhost:${s.address().port}`, close: () => s.close() }));
});
