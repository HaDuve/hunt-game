// Budget check + screenshots for the street block slice.
//
//   node pipeline/check.mjs [--shots] [--out report]
//
// 1. Static: sums the shipping files (dist/ + KTX2 transcoder + meshopt decoder) -> first-load bytes.
// 2. Runtime: opens the viewer in headless Chromium (Playwright), per quality tier reads draw calls,
//    triangles and the GPU memory estimate from window.__stats.
// 3. Writes report/budget.json + report/budget.md and exits 1 if any budget fails (CI gate).
// Frame time in headless Chromium is software-rendered (SwiftShader) and is NOT a device fps number;
// fps on devices is the perf-harness thread's job. It is reported for trend only.
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { chromium } from 'playwright'; // devDependency pinned to the preinstalled browser build
import { serve } from './serve.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'report');
const SHOTS = process.argv.includes('--shots');
const BUDGET = { drawCalls: 150, gpuMB: 50, firstLoadMB: 10 };
const MB = 1048576;

async function gz(files) {
  let n = 0;
  for (const f of files) n += zlib.gzipSync(await fs.readFile(path.join(ROOT, f)), { level: 9 }).length;
  return n;
}

async function sizeOf(p) {
  const st = await fs.stat(p);
  if (!st.isDirectory()) return st.size;
  let s = 0;
  for (const f of await fs.readdir(p)) s += await sizeOf(path.join(p, f));
  return s;
}

// first load = everything the slice downloads: block, runner, lightmap, probe, decoders (props library is lazy)
const firstLoad = {
  'street_block.glb': await sizeOf(path.join(ROOT, 'dist/street_block.glb')),
  'runner.glb': await sizeOf(path.join(ROOT, 'dist/runner.glb')),
  'street_block_lm.ktx2': await sizeOf(path.join(ROOT, 'dist/street_block_lm.ktx2')),
  'probe.hdr': await sizeOf(path.join(ROOT, 'dist/probe.hdr')),
  'basis_transcoder (js+wasm)': (await sizeOf(path.join(ROOT, 'node_modules/three/examples/jsm/libs/basis/basis_transcoder.js'))) +
    (await sizeOf(path.join(ROOT, 'node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm'))),
  'meshopt_decoder': await sizeOf(path.join(ROOT, 'node_modules/three/examples/jsm/libs/meshopt_decoder.module.js')),
  // runtime JS as a bundler would ship it: three (minified) + used addons + viewer, gzip level 9
  'three.js runtime + addons + viewer (gzip)': await gz([
    'node_modules/three/build/three.module.min.js',
    ...['loaders/GLTFLoader', 'loaders/KTX2Loader', 'loaders/RGBELoader', 'controls/OrbitControls', 'postprocessing/EffectComposer',
      'postprocessing/RenderPass', 'postprocessing/UnrealBloomPass', 'postprocessing/OutputPass', 'postprocessing/Pass',
      'postprocessing/ShaderPass', 'postprocessing/MaskPass', 'shaders/CopyShader', 'shaders/LuminosityHighPassShader',
      'shaders/OutputShader', 'utils/WorkerPool', 'libs/ktx-parse.module', 'libs/zstddec.module'].map((f) => `node_modules/three/examples/jsm/${f}.js`),
    'viewer/main.js', 'viewer/index.html',
  ]),
};
const firstLoadTotal = Object.values(firstLoad).reduce((a, b) => a + b, 0);
const props = {};
for (const f of (await fs.readdir(path.join(ROOT, 'dist/props'))).sort()) props[f] = await sizeOf(path.join(ROOT, 'dist/props', f));

const server = await serve(0);
const port = server.address().port;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const tiers = {};
await fs.mkdir(path.join(OUT, 'screenshots'), { recursive: true });
// desktop tiers at 1280x720 DPR 1, plus phone tiers at a mid-range phone viewport (412x915 CSS px, DPR 2.625).
// SwiftShader exposes ASTC, ETC2 and BC, so KTX2 stays compressed and texture bytes match a phone's.
const TIERS = [
  { name: 'low', q: 'low' }, { name: 'mid', q: 'mid' }, { name: 'high', q: 'high' },
  { name: 'phone-mid', q: 'mid', phone: true }, { name: 'phone-high', q: 'high', phone: true },
];
for (const { name, q, phone } of TIERS) {
  const page = await browser.newPage(phone
    ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://localhost:${port}/viewer/index.html?shot=street&q=${q}&still&clean`);
  await page.waitForFunction(() => window.__stats?.ready, null, { timeout: 180000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const s = await page.evaluate(() => window.__stats);
  if (!s?.ready) throw new Error(`viewer did not start (${name}): ${errors.join(' | ')}`);
  tiers[name] = { ...s, phone: !!phone, errors };
  if (SHOTS && name === 'high') {
    for (const shot of ['street', 'hero', 'wide']) {
      await page.goto(`http://localhost:${port}/viewer/index.html?shot=${shot}&q=high&still&clean`);
      await page.waitForFunction(() => window.__stats?.ready, null, { timeout: 180000 });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(OUT, 'screenshots', `threejs-${shot}.png`) });
    }
    await page.goto(`http://localhost:${port}/viewer/index.html?shot=street&q=high&still`);
    await page.waitForFunction(() => window.__stats?.ready, null, { timeout: 180000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT, 'screenshots', 'threejs-street-hud.png') });
  }
  await page.close();
}
await browser.close();
server.close();

const rows = Object.entries(tiers).map(([q, s]) => ({
  tier: q, size: s.size.join('x'), drawCalls: s.drawCalls, triangles: s.triangles,
  gpuMB: +(s.gpu.total / MB).toFixed(1), texMB: +(s.gpu.textures / MB).toFixed(1), geoMB: +(s.gpu.geometry / MB).toFixed(1), rtMB: +(s.gpu.renderTargets / MB).toFixed(1),
  swiftshaderMs: s.cpuMsPerFrame, errors: s.errors.length,
}));
const checks = [
  { budget: 'Draw calls < 150', value: Math.max(...rows.map((r) => r.drawCalls)), pass: rows.every((r) => r.drawCalls < BUDGET.drawCalls) },
  { budget: 'GPU memory < 50 MB (desktop 1280x720 and phone 412x915 @2.625)', value: Math.max(...rows.map((r) => r.gpuMB)), pass: rows.every((r) => r.gpuMB < BUDGET.gpuMB) },
  { budget: 'First load < 10 MB (assets + decoders + runtime JS gzip)', value: +(firstLoadTotal / MB).toFixed(2), pass: firstLoadTotal < BUDGET.firstLoadMB * MB },
  { budget: 'No load or runtime errors', value: rows.reduce((a, r) => a + r.errors, 0), pass: rows.every((r) => r.errors === 0) },
];
const report = { date: new Date().toISOString(), transcodedTo: Object.values(tiers)[0]?.gpu.transcodedTo, budget: BUDGET, firstLoad, firstLoadTotal, props, tiers: rows, checks };
await fs.writeFile(path.join(OUT, 'budget.json'), JSON.stringify(report, null, 2));
const md = [
  '| Budget | Value | Result |', '|---|---|---|',
  ...checks.map((c) => `| ${c.budget} | ${c.value} | ${c.pass ? 'PASS' : 'FAIL'} |`), '',
  '| Tier | Drawing buffer | Draw calls | Triangles | GPU MB (tex / geo / RT) | SwiftShader ms* |', '|---|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.tier} | ${r.size} | ${r.drawCalls} | ${r.triangles.toLocaleString('en')} | ${r.gpuMB} (${r.texMB} / ${r.geoMB} / ${r.rtMB}) | ${r.swiftshaderMs} |`), '',
  '| First-load file | KB |', '|---|---|',
  ...Object.entries(firstLoad).map(([k, v]) => `| ${k} | ${(v / 1024).toFixed(0)} |`),
  `| **total** | **${(firstLoadTotal / 1024).toFixed(0)}** |`, '',
  '| Prop library (lazy, LOD0-2 each) | KB |', '|---|---|',
  ...Object.entries(props).map(([k, v]) => `| ${k} | ${(v / 1024).toFixed(0)} |`), '',
  '\\* software rendering in headless Chromium; not a device frame time. Textures are counted as transcoded (KTX2 -> ASTC/BC/ETC2, compressed in GPU memory). The viewer caps the drawing buffer at 0.5 / 0.8 / 1.0 megapixels for low / mid / high.',
].join('\n');
await fs.writeFile(path.join(OUT, 'budget.md'), md + '\n');
console.log(md);
const failed = checks.filter((c) => !c.pass);
if (failed.length) { console.error('BUDGET FAIL:', failed.map((c) => c.budget).join(', ')); process.exit(1); }
