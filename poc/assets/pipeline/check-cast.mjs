// Budget check + screenshots for the characters (cast viewer).
//
//   node pipeline/check-cast.mjs [--shots]
//
// Runtime budgets are taken on the worst shot (`crowd`: the street block + 25 citizens and cast walking,
// LODs by distance) at low/mid/high, plus every lineup shot at high. First load = the block slice's
// first load + the character material library + the player (nova) + one hunter (agent); the rest of
// the cast and the citizens stream in per district. Writes report/characters.{json,md}; exit 1 on fail.
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright'; // devDependency pinned to the preinstalled browser build
import { serve } from './serve.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'report');
const SHOTS = process.argv.includes('--shots');
// GPU memory is gated in the perf harness (`perf`, scene cast-crowd) on the shipping renderer (poc/render, PR 73).
// This viewer still runs the block viewer's older post stack, so its GPU column is informational only.
const BUDGET = { drawCalls: 150, firstLoadMB: 10 };
const MB = 1048576;
const size = async (p) => (await fs.stat(path.join(ROOT, p))).size;

const firstLoad = {
  'street_block.glb': await size('dist/street_block.glb'), 'street_block_lm.ktx2': await size('dist/street_block_lm.ktx2'),
  'probe.hdr': await size('dist/probe.hdr'), 'runner.glb': await size('dist/runner.glb'),
  'characters/materials.glb': await size('dist/characters/materials.glb'),
  'characters/nova.glb (player)': await size('dist/characters/nova.glb'),
  'characters/agent.glb (hunter)': await size('dist/characters/agent.glb'),
  'basis_transcoder (js+wasm)': (await size('node_modules/three/examples/jsm/libs/basis/basis_transcoder.js')) +
    (await size('node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm')),
  'meshopt_decoder': await size('node_modules/three/examples/jsm/libs/meshopt_decoder.module.js'),
};
const firstLoadTotal = Object.values(firstLoad).reduce((a, b) => a + b, 0);
const files = {};
for (const f of (await fs.readdir(path.join(ROOT, 'dist/characters'))).sort()) files[f] = await size(`dist/characters/${f}`);

const server = await serve(0);
const port = server.address().port;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await fs.mkdir(path.join(OUT, 'screenshots'), { recursive: true });
// desktop 1280x720 DPR 1 and a mid-range phone (412x915 CSS px, DPR 2.625), like pipeline/check.mjs
const runs = [...['low', 'mid', 'high'].map((q) => ['crowd', q]), ...['mid', 'high'].map((q) => ['crowd', q, true]),
  ...['hackers', 'hunters', 'citizens', 'hero'].map((s) => [s, 'high'])];
const rows = [];
for (const [shot, q, phone] of runs) {
  const page = await browser.newPage(phone
    ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://localhost:${port}/viewer/cast.html?shot=${shot}&q=${q}&still&clean`);
  await page.waitForFunction(() => window.__stats?.ready, null, { timeout: 240000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const s = await page.evaluate(() => window.__stats);
  if (!s?.ready) throw new Error(`cast viewer did not start (${shot}/${q}): ${errors.join(' | ')}`);
  if (SHOTS && q === 'high' && !phone) await page.screenshot({ path: path.join(OUT, 'screenshots', `cast-${shot}.png`) });
  rows.push({ shot, tier: phone ? `phone-${q}` : q, actors: s.actors, lods: s.lods, drawCalls: s.drawCalls, triangles: s.triangles,
    gpuMB: +(s.gpu.total / MB).toFixed(1), texMB: +(s.gpu.textures / MB).toFixed(1), geoMB: +(s.gpu.geometry / MB).toFixed(1),
    rtMB: +(s.gpu.renderTargets / MB).toFixed(1), swiftshaderMs: s.cpuMsPerFrame, errors: errors.length });
  await page.close();
}
await browser.close();
server.close();

const checks = [
  { budget: 'Draw calls < 150', value: Math.max(...rows.map((r) => r.drawCalls)), pass: rows.every((r) => r.drawCalls < BUDGET.drawCalls) },
  { budget: 'First load < 10 MB', value: +(firstLoadTotal / MB).toFixed(2), pass: firstLoadTotal < BUDGET.firstLoadMB * MB },
  { budget: 'No load or runtime errors', value: rows.reduce((a, r) => a + r.errors, 0), pass: rows.every((r) => r.errors === 0) },
];
await fs.writeFile(path.join(OUT, 'characters.json'), JSON.stringify({ date: new Date().toISOString(), budget: BUDGET, firstLoad, firstLoadTotal, files, rows, checks }, null, 2));
const md = [
  '| Budget | Worst value | Result |', '|---|---|---|', ...checks.map((c) => `| ${c.budget} | ${c.value} | ${c.pass ? 'PASS' : 'FAIL'} |`), '',
  'GPU memory < 50 MB is gated in the perf harness (`perf`: `node runners/chrome.mjs --scene cast-crowd`) on the shipping renderer; the GPU column below uses this viewer\'s older post stack and is for reference only.', '',
  '| Shot | Tier | Actors (LOD0/1/2/culled) | Draw calls | Triangles | GPU MB (tex / geo / RT) | SwiftShader ms* |', '|---|---|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.shot} | ${r.tier} | ${r.actors} (${r.lods.lod0}/${r.lods.lod1}/${r.lods.lod2}/${r.lods.culled}) | ${r.drawCalls} | ${r.triangles.toLocaleString('en')} | ${r.gpuMB} (${r.texMB} / ${r.geoMB} / ${r.rtMB}) | ${r.swiftshaderMs} |`), '',
  '| First-load file | KB |', '|---|---|', ...Object.entries(firstLoad).map(([k, v]) => `| ${k} | ${(v / 1024).toFixed(0)} |`),
  `| **total** | **${(firstLoadTotal / 1024).toFixed(0)}** |`, '',
  '| Character file (streamed) | KB |', '|---|---|', ...Object.entries(files).map(([k, v]) => `| ${k} | ${(v / 1024).toFixed(0)} |`), '',
  '\\* software rendering in headless Chromium; not a device frame time. KTX2 stays compressed (SwiftShader exposes ASTC/ETC2/BC), so texture bytes match a phone. Composer targets are half float, as in the block check.',
].join('\n');
await fs.writeFile(path.join(OUT, 'characters.md'), md + '\n');
console.log(md);
const failed = checks.filter((c) => !c.pass);
if (failed.length) { console.error('BUDGET FAIL:', failed.map((c) => c.budget).join(', ')); process.exit(1); }
