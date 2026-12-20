// Runs the bench in the real browser of an Android emulator/device (Chrome, via adb) or an iOS simulator
// (Mobile Safari, via simctl). The page POSTs its result to the collector on this machine.
// node runners/device.mjs android|ios [--tiers auto,mid] [--secs 10] [--port 4173] [--device "iPhone 16"] [--out results/<platform>]
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { serve } from './serve.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const platform = process.argv[2];
if (!['android', 'ios'].includes(platform)) throw new Error('usage: device.mjs android|ios');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const tiers = String(arg('tiers', 'auto,mid')).split(',');
// Emulators and simulators run on CI VMs: their GPU is software or virtualized, not a phone's. Timing is reported,
// gated only with --gate-timing (a real device on USB).
const gateTiming = process.argv.includes('--gate-timing');
const secs = +arg('secs', 10);
const port = +arg('port', 4173);
const scene = arg('scene', 'neon-render');
const out = path.resolve(root, arg('out', `results/${platform}`));
const profile = platform === 'android' ? 'android-emulator' : 'ios-simulator';
fs.mkdirSync(out, { recursive: true });
const sh = (cmd, opts = {}) => execSync(cmd, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', ...opts }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const srv = await serve(path.join(root, 'dist'), port);
let label = '';
if (platform === 'android') {
  sh(`adb wait-for-device`);
  // adb root restarts adbd, which drops port reverses: root first, then reverse.
  try { sh(`adb root`); await sleep(3000); sh('adb wait-for-device'); } catch {}
  sh(`adb reverse tcp:${port} tcp:${port}`);
  console.log(`adb reverse: ${sh('adb reverse --list')}`);
  label = `${sh('adb shell getprop ro.product.model')} · Android ${sh('adb shell getprop ro.build.version.release')}`;
  // Skip Chrome's first-run screens (works on debuggable emulator images).
  sh(`adb shell "echo '_ --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line"`);
  try { sh('adb shell am set-debug-app --persistent com.android.chrome'); } catch {}
} else {
  const want = arg('device', '');
  let booted = sh(`xcrun simctl list devices booted -j`);
  let dev = Object.values(JSON.parse(booted).devices).flat()[0];
  if (!dev) {
    const all = Object.entries(JSON.parse(sh('xcrun simctl list devices available -j')).devices).filter(([rt]) => /iOS/.test(rt)).flatMap(([, d]) => d);
    dev = all.find((d) => (want ? d.name === want : /^iPhone \d+$/.test(d.name))) ?? all.find((d) => /iPhone/.test(d.name));
    if (!dev) throw new Error('no iPhone simulator available');
    sh(`xcrun simctl boot ${dev.udid}`); sh(`xcrun simctl bootstatus ${dev.udid} -b`);
  }
  label = `${dev.name} simulator`;
}

const hasChrome = platform === 'android' && sh('adb shell pm list packages com.android.chrome').includes('com.android.chrome');
let failed = false;
// A browser that hands out a broken or lost WebGL context on a cold start (seen on the iOS simulator: shaderSource got
// a null shader on the first Safari load, and the re-run passed) is the device, not the scene. Such runs are retried
// once with a fresh browser; a second failure, any other error and every budget result stand as measured.
const FLAKY = /context lost|webgl|shader|program|timed out/i;
const MAX_ATTEMPTS = 2;
const shoot = (file) => { try { if (platform === 'android') fs.writeFileSync(file, execFileSync('adb', ['exec-out', 'screencap', '-p'])); else sh(`xcrun simctl io booted screenshot "${file}"`); } catch {} };
const fresh = () => { try { sh(platform === 'android' ? 'adb shell am force-stop com.android.chrome' : 'xcrun simctl terminate booted com.apple.mobilesafari'); } catch {} };

async function runOnce(tier) {
  const n = srv.results.length;
  const url = `http://localhost:${port}/?scene=${scene}&tier=${tier}&secs=${secs}&report=/__perf${gateTiming ? '' : '&timing=0'}&label=${encodeURIComponent(label)}&t=${Date.now()}`;
  fresh();
  if (platform === 'android') {
    const target = hasChrome ? '-n com.android.chrome/com.google.android.apps.chrome.Main' : '';
    console.log(sh(`adb shell am start ${target} -a android.intent.action.VIEW -d "'${url}'"`));
  } else {
    sh(`xcrun simctl openurl booted "${url}"`);
  }
  try { const [r] = (await srv.waitFor(n + 1, (secs + 180) * 1000)).slice(n); return r; }
  catch (e) { return { error: e.message, timeout: true }; }
}

for (const tier of tiers) {
  let r, attempt = 0;
  while (++attempt <= MAX_ATTEMPTS) {
    r = await runOnce(tier);
    if (!r.error || /webgl2 unavailable/.test(r.error) || !FLAKY.test(r.error) || attempt === MAX_ATTEMPTS) break;
    shoot(path.join(out, `${profile}-${tier}-attempt${attempt}.png`));
    console.warn(`${profile}/${tier}: attempt ${attempt} failed (${r.error.split('\n')[0]}); retrying once with a fresh browser`);
    await sleep(3000);
  }
  if (r.timeout) { console.error(`${profile}/${tier}: ${r.error}`); failed = true; shoot(path.join(out, `${profile}-${tier}-timeout.png`)); continue; }
  shoot(path.join(out, `${profile}-${tier}.png`));
  if (r.error && /webgl2 unavailable/.test(r.error)) { console.warn(`${profile}/${tier}: skipped, this browser/GPU has no WebGL2 (emulator software GPU blocklisted)`); continue; }
  if (r.error) { console.error(`${profile}/${tier}: ${r.error} (after ${attempt} attempt(s))`); failed = true; continue; }
  r.profile = profile; r.runner = platform === 'android' ? (hasChrome ? 'android-chrome' : 'android-browser') : 'ios-safari'; r.timingGated = gateTiming; r.attempts = attempt;
  fs.writeFileSync(path.join(out, `${profile}-${tier}.json`), JSON.stringify(r, null, 2));
  const m = r.metrics, bad = r.checks.filter((c) => c.status === 'fail').map((c) => c.key);
  console.log(`${profile}-${tier} tier=${r.tierFinal} fps=${m.fps} p95=${m.frameMsP95}ms cpu95=${m.cpuMsP95}ms draws=${m.drawCalls} gpu=${m.gpuMB}MB load=${m.firstLoadMB}MB ${bad.length ? 'FAIL ' + bad.join(',') : 'ok'}${attempt > 1 ? ` (attempt ${attempt})` : ''} [${r.gpu}]`);
  await sleep(1500);
}
srv.close();
process.exit(failed ? 2 : 0);
