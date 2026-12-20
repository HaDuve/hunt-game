// Static server for dist/ (gzip like a CDN, so first-load bytes are what a phone downloads) plus a collector:
// pages POST their result JSON to /__perf. Used by every runner, and by hand for a phone on the same network.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream' };
const ZIP = new Set(['.html', '.js', '.css', '.json', '.bin', '.glb']);

export function serve(dir, port = 0, host = '0.0.0.0') {
  const results = [];
  const waiters = [];
  const srv = http.createServer((q, r) => {
    if (q.method === 'POST' && q.url.startsWith('/__perf')) {
      let body = '';
      q.on('data', (c) => (body += c));
      q.on('end', () => {
        let j; try { j = JSON.parse(body); } catch { j = { error: 'bad json', body }; }
        results.push(j); waiters.splice(0).forEach((w) => w());
        r.writeHead(204, { 'access-control-allow-origin': '*' }); r.end();
      });
      return;
    }
    if (q.method === 'OPTIONS') { r.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }); r.end(); return; }
    let f = path.join(dir, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(path.resolve(dir))) { r.writeHead(403); r.end(); return; }
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html');
    const ext = path.extname(f);
    const headers = { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': 'no-store', 'timing-allow-origin': '*' };
    if (ZIP.has(ext) && /gzip/.test(q.headers['accept-encoding'] ?? '')) {
      r.writeHead(200, { ...headers, 'content-encoding': 'gzip' });
      fs.createReadStream(f).pipe(zlib.createGzip({ level: 9 })).pipe(r);
    } else { r.writeHead(200, headers); fs.createReadStream(f).pipe(r); }
  });
  return new Promise((res) => srv.listen(port, host, () => {
    const p = srv.address().port;
    res({
      port: p, url: `http://localhost:${p}/`, results,
      /** Resolves when `n` results have arrived, rejects after `ms`. */
      waitFor: (n, ms) => new Promise((ok, no) => {
        const t = setTimeout(() => no(new Error(`timed out waiting for ${n} result(s), have ${results.length}`)), ms);
        const check = () => { if (results.length >= n) { clearTimeout(t); ok(results.slice()); } else waiters.push(check); };
        check();
      }),
      close: () => srv.close(),
    });
  }));
}

// `node runners/serve.mjs [port]` serves dist/ for a phone on the LAN: open http://<this-ip>:<port>/?tier=auto
if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await serve(path.resolve(path.dirname(new URL(import.meta.url).pathname), '../dist'), +(process.argv[2] ?? 4173));
  console.log(`bench on ${s.url}  (results POSTed to /__perf are printed here)`);
  setInterval(() => { while (s.results.length) console.log(JSON.stringify(s.results.shift())); }, 500);
}
