// Browser host: the world is drawn in 3D (Three.js, decision 122) on a WebGL 2 canvas, and the see-through 2D canvas on top
// keeps the overlays (1.5× resolution cap, CSS filters, frame pacing in the game loop). Without WebGL 2 there is no world:
// No3D.tsx says why.
import { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';
import { useGameObj } from './useGame';
import { setLayerFactory } from '../../../src/survival/render';
import { start3D } from '../../../src/survival/host3d';
import { NONE, cssFilter, filterTarget, stepFilter } from './canvasFilter';
import { useTapAndPinch } from './gestures';
import { MOUSE_HOLD } from '../game/game';
import { hints } from './hint';
import { set3DProblem } from './No3D';

export default function GameCanvas({ width, height }: { width: number; height: number }) {
  const g = useGameObj();
  const ref = useRef<HTMLCanvasElement | null>(null);
  const ref3 = useRef<HTMLCanvasElement | null>(null);
  // Mouse controls (QA round 7): left click walks there, holding the left button walks toward the cursor for as long as it
  // is held, right click uses what's under the cursor. A finger (and a pen) keeps the tap: one press moves or uses.
  const mouse = useRef<{ on: boolean; x: number; y: number; at: number; held: boolean; timer: ReturnType<typeof setInterval> | null }>({ on: false, x: 0, y: 0, at: 0, held: false, timer: null });
  const lastKind = useRef<string>('');
  const skip = useCallback(() => lastKind.current === 'mouse', []);
  const handlers = useTapAndPinch(g, skip);
  useEffect(() => {
    setLayerFactory(() => document.createElement('canvas'));
    const c = ref.current!, c3 = ref3.current!;
    const stop3D = start3D(c3, () => set3DProblem('failed'));
    if (!stop3D) set3DProblem('browser');
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    c.width = Math.round(width * dpr); c.height = Math.round(height * dpr);
    const ctx = c.getContext('2d', { alpha: true })!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let raf = 0, f = NONE, last = performance.now(), css = '';
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!g.frame(now)) return;
      const ft = filterTarget(g.flags);
      f = stepFilter(f, ft.to, ft.secs, now - last); last = now;
      const want = cssFilter(f);
      if (want !== css) { c.style.filter = want; c3.style.filter = want; css = want; }
      g.draw(ctx, now);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); stop3D?.(); };
  }, [g, width, height]);
  // A mouse over the city (interactability pass, Dec 2026): what's under it glows, a pointer over anything usable, and a
  // tooltip naming what a click would do. Hunters glow red and the crew in their colour, with no tooltip.
  const lastTip = useRef<{ tip: string | null; x: number; y: number }>({ tip: null, x: 0, y: 0 });
  const onMove = (e: { nativeEvent: MouseEvent } | MouseEvent) => {
    const ev = ('nativeEvent' in e ? e.nativeEvent : e) as MouseEvent, c = ref.current;
    if (!c || g.controlMode !== 'mouse') return;
    const r = c.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    const h = g.hover({ x, y });
    c.style.cursor = h.pointer ? 'pointer' : '';
    const l = lastTip.current;
    if (h.tip !== l.tip || (h.tip && Math.hypot(x - l.x, y - l.y) > 28)) {
      lastTip.current = { tip: h.tip, x, y };
      if (h.tip) hints.show('city', h.tip, { x: ev.clientX - 1, y: ev.clientY - 18, w: 2, h: 2 }); else hints.hide('city');
    }
  };
  const local = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const endHold = () => {
    const m = mouse.current;
    if (m.timer) clearInterval(m.timer);
    if (m.held) g.holdSteer(null);
    m.on = false; m.held = false; m.timer = null;
  };
  useEffect(() => endHold, []);
  const onDown = (e: { nativeEvent: PointerEvent } | PointerEvent) => {
    const ev = ('nativeEvent' in e ? e.nativeEvent : e) as PointerEvent;
    lastKind.current = ev.pointerType;
    if (ev.pointerType !== 'mouse' || !ref.current) return;
    const p = local(ev);
    if (ev.button === 2) { g.tap(p.x, p.y, 'interact'); return; }
    if (ev.button !== 0) return;
    endHold();
    ref.current.setPointerCapture?.(ev.pointerId);
    g.tap(p.x, p.y, 'move');
    const m = mouse.current;
    Object.assign(m, { on: true, ...p, at: performance.now(), held: false });
    // Still down after MOUSE_HOLD.holdMs: steer at the cursor until the button comes up.
    m.timer = setInterval(() => {
      if (!m.on) return;
      if (!m.held && performance.now() - m.at < MOUSE_HOLD.holdMs) return;
      m.held = true;
      g.holdSteer({ x: m.x, y: m.y });
    }, 50);
  };
  const onPMove = (e: { nativeEvent: PointerEvent } | PointerEvent) => {
    const ev = ('nativeEvent' in e ? e.nativeEvent : e) as PointerEvent, m = mouse.current;
    if (!m.on || ev.pointerType !== 'mouse' || !ref.current) return;
    if (!(ev.buttons & 1)) { endHold(); return; }
    Object.assign(m, local(ev));
  };
  const onUp = (e: { nativeEvent: PointerEvent } | PointerEvent) => {
    const ev = ('nativeEvent' in e ? e.nativeEvent : e) as PointerEvent;
    if (ev.pointerType === 'mouse' && ev.button === 0) endHold();
  };
  const onLeave = () => { g.hover(null); lastTip.current = { tip: null, x: 0, y: 0 }; hints.hide('city'); if (ref.current) ref.current.style.cursor = ''; };
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height }} {...handlers}>
      <canvas ref={ref3} style={{ position: 'absolute', left: 0, top: 0, width, height, display: 'block', touchAction: 'none' }} />
      <canvas ref={ref} onMouseMove={onMove as never} onMouseLeave={onLeave} onMouseDown={() => hints.hide('city')}
        onPointerDown={onDown as never} onPointerMove={onPMove as never} onPointerUp={onUp as never} onPointerCancel={endHold} onLostPointerCapture={endHold}
        onContextMenu={(e) => e.preventDefault()} style={{ position: 'absolute', left: 0, top: 0, width, height, display: 'block', touchAction: 'none' }} />
    </View>
  );
}
