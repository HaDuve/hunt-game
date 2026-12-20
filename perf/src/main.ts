// Bench page. Query params:
//   scene=neon-render  tier=low|mid|high|auto  secs=10  warm=2  label=<device name>
//   report=<url>  POST the result JSON there (runners pass their collector), overlay=0 hides the on-page table.
// Open it on any phone to measure that phone: the result table shows at the end with a "Copy JSON" button.
import { GLTrack } from './gltrack';
const track = new GLTrack(); // must patch WebGL2 before three.js creates its context
import { SCENES } from './scenes';
import type { Tier } from './tiers';
import { evaluate, type Budgets, type Result } from './budget';
import budgetsJson from '../budgets.json';

const q = new URLSearchParams(location.search);
const sceneName = q.get('scene') ?? 'neon-render';
const tierArg = (q.get('tier') ?? 'auto') as Tier | 'auto';
const secs = +(q.get('secs') ?? 10);
const warm = +(q.get('warm') ?? (tierArg === 'auto' ? 4 : 2));
const report = q.get('report');
const overlay = q.get('overlay') !== '0';
const label = q.get('label') ?? '';
/** timing=0: report fps/frame interval but do not gate them (emulators, simulators, CI VMs). */
const timingOff = q.get('timing') === '0';
const hud = document.getElementById('hud')!;
let contextLost = false;

const pct = (a: number[], p: number) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const r1 = (x: number) => Math.round(x * 10) / 10;
const mb = (b: number) => Math.round((b / 1048576) * 10) / 10;

function loadBytes(): { bytes: number; requests: number } {
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  let bytes = 0, requests = 0;
  for (const e of [nav, ...res]) { if (!e) continue; requests++; bytes += e.transferSize || e.encodedBodySize || 0; }
  return { bytes, requests };
}

async function main() {
  const canvas = document.createElement('canvas');
  document.body.prepend(canvas);
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('webgl2 unavailable');
  const make = SCENES[sceneName];
  if (!make) throw new Error(`unknown scene ${sceneName}; have ${Object.keys(SCENES).join(', ')}`);
  // The scene owns its renderer and its auto-scaler (poc/render), so the harness measures what ships.
  const scene = await make(canvas, tierArg);
  const renderer = scene.renderer;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  // Context loss (cold-start Safari on the iOS simulator, a GPU reset) must surface as such, not as a confusing
  // shaderSource TypeError: runners retry it once, and the error says what happened.
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); contextLost = true; });
  if (gl.isContextLost()) throw new Error('webgl context lost before the first frame');
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  const software = /swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(gpu);
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as any;

  const auto = tierArg === 'auto';
  let tier: Tier = scene.tier;
  const fit = () => scene.resize(window.innerWidth, window.innerHeight);
  fit(); window.addEventListener('resize', fit);

  const intervals: number[] = [], work: number[] = [], gpuMs: number[] = [];
  let maxDraws = 0, maxInstances = 0, triangles = 0, frames = 0, firstFrameMs = 0;
  let load = { bytes: 0, requests: 0 };
  const pending: WebGLQuery[] = [];
  const start = performance.now();
  let last = start, measuring = false, measureStart = 0;

  const pollGpu = () => {
    while (pending.length) {
      const qy = pending[0];
      if (!gl.getQueryParameter(qy, gl.QUERY_RESULT_AVAILABLE)) break;
      pending.shift();
      const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
      const ns = gl.getQueryParameter(qy, gl.QUERY_RESULT) as number;
      gl.deleteQuery(qy);
      if (measuring && !disjoint) gpuMs.push(ns / 1e6);
    }
  };

  const done = new Promise<void>((resolve) => {
    const tick = (now: number) => {
      const t = now - start;
      track.frameReset();
      renderer.info.reset();
      renderer.info.autoReset = false;
      let qy: WebGLQuery | null = null;
      if (timer && pending.length < 8) { qy = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, qy!); }
      const c0 = performance.now();
      scene.frame(t, now - last);
      const cpu = performance.now() - c0;
      if (qy) { gl.endQuery(timer.TIME_ELAPSED_EXT); pending.push(qy); }
      if (timer) pollGpu();
      const st = track.update();
      if (!frames++) { firstFrameMs = performance.now(); load = loadBytes(); }
      const dt = now - last; last = now;
      if (auto) {
        // Frame-time scaling happens inside the scene (poc/render AutoScaler). The harness only guards measured memory.
        const memBudget = (budgetsJson as any).budgets.gpuMB.value * 1048576;
        if (st.totalBytes >= memBudget && scene.tier !== 'low') scene.forceDown(t, `GPU memory ${mb(st.totalBytes)} MB over budget`);
        tier = scene.tier;
      }
      if (!measuring && t >= warm * 1000) { measuring = true; measureStart = now; }
      if (measuring) {
        intervals.push(dt); work.push(cpu);
        maxDraws = Math.max(maxDraws, st.draws); maxInstances = Math.max(maxInstances, st.instances);
        triangles = Math.max(triangles, renderer.info.render.triangles);
      }
      if (frames % 15 === 0) hud.textContent = `${sceneName} · ${tier}${auto ? ' (auto)' : ''}\n${r1(1000 / (dt || 1))} fps · ${r1(cpu)} ms cpu · ${st.draws} draws · ${mb(st.totalBytes)} MB gpu`;
      if (measuring && now - measureStart >= secs * 1000) { resolve(); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await done;

  const st = track.update();
  const measured = intervals.reduce((a, b) => a + b, 0);
  const cpuP95 = pct(work, 0.95), gpuP95 = gpuMs.length ? pct(gpuMs, 0.95) : null;
  const heap = (performance as any).memory?.usedJSHeapSize as number | undefined;
  const result: Result = {
    scene: sceneName, tierRequested: tierArg, tierFinal: tier, tierChanges: auto ? scene.changes : [],
    label, ua: navigator.userAgent, gpu, softwareGpu: software, gpuTimer: !!timer,
    viewport: `${window.innerWidth}x${window.innerHeight}@${r1(window.devicePixelRatio)}`, pixelRatio: renderer.getPixelRatio(),
    drawingBuffer: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`,
    frames: intervals.length, seconds: r1(measured / 1000),
    metrics: {
      fps: r1(intervals.length / (measured / 1000)),
      frameMsP50: r1(pct(intervals, 0.5)), frameMsP95: r1(pct(intervals, 0.95)), frameMsP99: r1(pct(intervals, 0.99)),
      jankPct: r1((100 * intervals.filter((x) => x > 1000 / 60 * 1.5).length) / Math.max(1, intervals.length)),
      cpuMsP50: r1(pct(work, 0.5)), cpuMsP95: r1(cpuP95),
      gpuMsP95: gpuP95 === null ? null : r1(gpuP95),
      // A software GPU's timer queries time the CPU rasterizer, not a GPU: gate CPU cost only there.
      workMsP95: r1(software ? cpuP95 : Math.max(cpuP95, gpuP95 ?? 0)),
      drawCalls: maxDraws, instances: maxInstances, triangles,
      gpuMB: mb(st.peakBytes), gpuTexMB: mb(st.textureBytes), gpuBufMB: mb(st.bufferBytes), gpuRbMB: mb(st.renderbufferBytes), gpuBackbufferMB: mb(st.backbufferBytes),
      jsHeapMB: heap ? mb(heap) : null,
      firstLoadMB: Math.round((load.bytes / 1048576) * 100) / 100, firstLoadRequests: load.requests,
      firstFrameMs: Math.round(firstFrameMs),
    },
    checks: [],
    gpuTop: track.top(),
  };
  result.checks = evaluate(result, budgetsJson as unknown as Budgets, timingOff);
  (window as any).__perf = result;
  if (report) await fetch(report, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(result) }).catch(() => {});
  if (overlay) show(result);
}

function show(r: Result) {
  const out = document.getElementById('out')!;
  const rows = r.checks.map((c) => `<tr><td>${c.label}</td><td>${c.actual ?? 'n/a'} ${c.unit}</td><td>${c.op} ${c.limit} ${c.unit}</td><td class="${c.status === 'pass' ? 'ok' : c.status === 'fail' ? 'bad' : 'info'}">${c.status}</td></tr>`).join('');
  out.innerHTML = `<b>${r.scene} · ${r.tierFinal}${r.tierRequested === 'auto' ? ' (auto)' : ''}</b> · ${r.gpu}${r.softwareGpu || timingOff ? ' (timing not gated here)' : ''}<table><tr><th>Budget</th><th>Measured</th><th>Limit</th><th></th></tr>${rows}</table><button id="cp">Copy JSON</button>`;
  out.style.display = 'block';
  document.getElementById('cp')!.onclick = () => navigator.clipboard?.writeText(JSON.stringify(r, null, 2));
}

main().catch((e) => {
  // The loss can happen inside three's constructor, before any listener exists: ask the context itself too.
  let lost = contextLost;
  try { lost ||= !!(document.querySelector('canvas')?.getContext('webgl2') as WebGL2RenderingContext | null)?.isContextLost(); } catch {}
  const msg = lost && !/context lost/.test(String(e)) ? `webgl context lost: ${e}` : String(e);
  (window as any).__perf = { error: msg, stack: String(e?.stack ?? '') };
  hud.textContent = `error: ${msg}`;
  if (report) fetch(report, { method: 'POST', body: JSON.stringify({ error: msg }) }).catch(() => {});
});
