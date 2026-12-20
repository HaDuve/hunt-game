// Demo and benchmark page. URL parameters:
//   q=auto|low|mid|high   quality (default auto)       cam=hero|street|iso   camera (default hero)
//   t=<seconds>           freeze the clock (screenshots) wet=0..1 rain=0..1  dry / no rain comparisons
//   bench=<seconds>       run the fly-through and publish results on window.__bench
//   hud=0                 hide the overlay               dpr=<n>              override devicePixelRatio
import * as THREE from 'three';
import { NeonRenderer } from './neon';
import { buildBlock } from './scene';
import { BUDGET, TIERS, type TierName } from './tiers';

const qs = new URLSearchParams(location.search);
const num = (k: string, d: number) => (qs.has(k) ? Number(qs.get(k)) : d);
const quality = (qs.get('q') ?? 'auto') as TierName | 'auto';
const camMode = qs.get('cam') ?? 'hero';
const frozen = qs.has('t') ? num('t', 0) : null;
const benchS = num('bench', 0);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const hud = document.getElementById('hud')!;
if (qs.get('hud') === '0') hud.classList.add('hide');

const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const neon = new NeonRenderer({ canvas, quality, start: mobile ? 'low' : 'mid', dpr: qs.has('dpr') ? num('dpr', 1) : undefined });
const block = buildBlock(7);
neon.setBlock(block);
neon.pipe.look.wet = num('wet', 1);
neon.pipe.look.rain = num('rain', 1);
const log: string[] = [];
neon.onChange = (p, why) => { log.unshift(`${why}: ${p.tier} ${p.width}x${p.height} msaa${p.samples}`); log.length = Math.min(log.length, 4); };

// Cameras.
const persp = new THREE.PerspectiveCamera(42, 1, 0.3, 160);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
const focus = new THREE.Vector3();
function placeCamera(t: number) {
  const w = innerWidth, h = innerHeight, aspect = w / h;
  if (camMode === 'iso') {
    const s = 9; ortho.left = -s * aspect; ortho.right = s * aspect; ortho.top = s; ortho.bottom = -s; ortho.updateProjectionMatrix();
    const a = Math.PI / 4 + Math.sin(t * 0.05) * 0.2;
    focus.copy(block.hero);
    ortho.position.set(focus.x + Math.cos(a) * 45, focus.y + 62, focus.z + Math.sin(a) * 45); ortho.lookAt(focus);
    return ortho;
  }
  persp.aspect = aspect; persp.fov = aspect < 1 ? 62 : 42; persp.updateProjectionMatrix();
  if (camMode === 'street') {
    const z = 20 - ((t * 1.2) % 26);
    persp.position.set(-1.4 + Math.sin(t * 0.3) * 0.3, 1.25, z); focus.set(0.5, 2.6, z - 14); persp.lookAt(focus);
    focus.set(0, 0, z - 6);
    return persp;
  }
  // hero: a slow orbit over the hero figure at the junction.
  const a = 0.75 + Math.sin(t * 0.08) * 0.55, r = 10.5;
  focus.copy(block.hero).add(new THREE.Vector3(-1, 1.3, -1));
  persp.position.set(focus.x + Math.cos(a) * r, 3.4 + Math.sin(t * 0.11) * 0.6, focus.z + Math.sin(a) * r); persp.lookAt(focus);
  return persp;
}

// Quality buttons.
const bar = document.getElementById('bar')!;
if (qs.get('hud') !== '0') for (const q of ['auto', ...TIERS]) {
  const b = document.createElement('button'); b.textContent = q; if (q === quality) b.className = 'on';
  b.onclick = () => { qs.set('q', q); location.search = qs.toString(); };
  bar.appendChild(b);
}

function resize() { neon.resize(innerWidth, innerHeight); }
addEventListener('resize', resize); resize();

// Benchmark bookkeeping.
type Bench = { done: boolean; frames: number[]; cpu: number[]; stats: unknown[]; budget: typeof BUDGET; ua: string; gl: string };
const glr = neon.renderer.getContext();
const dbg = glr.getExtension('WEBGL_debug_renderer_info');
const bench: Bench = { done: false, frames: [], cpu: [], stats: [], budget: BUDGET, ua: navigator.userAgent, gl: dbg ? String(glr.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'unknown' };
(window as unknown as { __bench: Bench }).__bench = bench;

let last = performance.now(), start = last, hudAt = 0;
function loop(now: number) {
  const dt = now - last; last = now;
  const t = frozen ?? (now - start) / 1000;
  const cam = placeCamera(t);
  neon.frame(cam, t, frozen === null ? dt : 16.7, focus);
  const s = neon.stats;
  if (benchS > 0 && !bench.done) {
    const el = (now - start) / 1000;
    if (el > 1) { bench.frames.push(dt); bench.cpu.push(s.cpuMs); if (bench.frames.length % 30 === 0) bench.stats.push({ ...s }); }
    if (el > benchS + 1) { bench.done = true; bench.stats.push({ ...s }); }
  }
  if (now - hudAt > 250) {
    hudAt = now; const B = neon.budget();
    const ok = (b: boolean) => (b ? 'ok ' : 'OVER');
    hud.textContent =
      `NEON NOIR PoC · ${neon.pipe.fmt} · ${quality === 'auto' ? 'auto' : 'pinned'}\n` +
      `tier ${s.tier}  res ${s.resScale.toFixed(1)}  ${s.width}x${s.height}  msaa ${s.samples}  shadow ${s.shadow || 'off'}\n` +
      `frame ${s.frameMs.toFixed(1)} ms ${ok(B.frame)}  cpu ${s.cpuMs.toFixed(2)} ms\n` +
      `draws ${s.calls} (scene ${s.sceneCalls}) ${ok(B.calls)}  tris ${(s.tris / 1000).toFixed(0)}k\n` +
      `gpu ~${s.gpuMB.toFixed(1)} MB ${ok(B.gpu)}  (targets ${s.targetsMB.toFixed(1)}, assets ${s.assetsMB.toFixed(1)})\n` +
      log.join('\n');
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
