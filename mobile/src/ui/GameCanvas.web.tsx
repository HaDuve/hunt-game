// Browser host: the world is drawn in 3D (Three.js, decision 122) on a WebGL 2 canvas, and the see-through 2D canvas on top
// keeps the overlays (1.5× resolution cap, CSS filters, frame pacing in the game loop). Without WebGL 2 there is no world:
// No3D.tsx says why.
import { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';
import { useGameObj } from './useGame';
import { setLayerFactory } from '../../../src/survival/render';
import { peopleLate, start3D } from '../../../src/survival/host3d';
import { NONE, cssFilter, filterTarget, stepFilter } from './canvasFilter';
import { useTapAndPinch } from './gestures';
import { MOUSE_HOLD } from '../game/game';
import { PINCH_STEP, WheelReader } from '../game/zoom';
import { set3DProblem } from './No3D';
import { worldDrawn } from '../brand/ready';

export default function GameCanvas({ width, height }: { width: number; height: number }) {
  const g = useGameObj();
  const ref = useRef<HTMLCanvasElement | null>(null);
  const ref3 = useRef<HTMLCanvasElement | null>(null);
  // Mouse controls (QA round 7): left click walks there, holding the left button picks the spot under the
  // cursor again and again, right click does what the mark on screen says, and so does a double left click on a person or an object. A finger (and a pen) keeps the tap: one press moves or uses.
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
      if (!g.frame(now) || !g.worldDue(now)) return;
      const ft = filterTarget(g.flags);
      f = stepFilter(f, ft.to, ft.secs, now - last); last = now;
      const want = cssFilter(f);
      if (want !== css) { c.style.filter = want; c3.style.filter = want; css = want; }
      g.draw(ctx, now);
      worldDrawn(peopleLate());
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); stop3D?.(); };
  }, [g, width, height]);
  // The wheel, two fingers sliding on a trackpad, or pinching it: one zoom level at a time (decision 346). On the window, so it
  // works over the console too; with a menu open the game says no and the wheel scrolls that menu.
  useEffect(() => {
    const wheel = new WheelReader();
    const onWheel = (e: WheelEvent) => {
      if (!g.canZoom()) return;
      e.preventDefault(); // else a trackpad pinch zooms the whole page
      const n = wheel.move(e.deltaY, e.timeStamp, e.deltaMode, e.ctrlKey);
      if (n) g.zoomBy(n);
    };
    // Safari reports a trackpad pinch in events of its own. On an iPhone they come on top of the touches gestures.ts reads.
    let from = 1;
    const onGesture = (e: Event) => {
      if (!g.canZoom() || navigator.maxTouchPoints > 0) return;
      e.preventDefault();
      const k = (e as Event & { scale: number }).scale;
      if (e.type === 'gesturestart') { from = 1; return; }
      const n = k >= from * PINCH_STEP ? 1 : k <= from / PINCH_STEP ? -1 : 0;
      if (n) { from = k; g.zoomBy(n); }
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('gesturestart', onGesture); window.addEventListener('gesturechange', onGesture);
    return () => { window.removeEventListener('wheel', onWheel); window.removeEventListener('gesturestart', onGesture); window.removeEventListener('gesturechange', onGesture); };
  }, [g]);
  // A mouse over the city: what's under it glows and carries the mark (Mark.tsx), with a pointer over anything usable.
  // Only a real mouse: the mouse moves a browser makes up after a finger's tap don't count.
  const onHover = (ev: PointerEvent) => {
    const c = ref.current;
    if (!c || g.controlMode !== 'mouse' || ev.pointerType === 'touch') return;
    c.style.cursor = g.hover(local(ev)).pointer ? 'pointer' : '';
  };
  const local = (e: MouseEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const endHold = () => {
    const m = mouse.current;
    if (m.timer) clearInterval(m.timer);
    if (m.held) g.holdWalk(null);
    m.on = false; m.held = false; m.timer = null;
  };
  useEffect(() => endHold, []);
  const onDown = (e: { nativeEvent: PointerEvent } | PointerEvent) => {
    const ev = ('nativeEvent' in e ? e.nativeEvent : e) as PointerEvent;
    lastKind.current = ev.pointerType;
    if (ev.pointerType !== 'mouse' || !ref.current) return;
    const p = local(ev);
    if (ev.button !== 0) return;
    endHold();
    ref.current.setPointerCapture?.(ev.pointerId);
    g.tap(p.x, p.y, 'move', ev.timeStamp);
    const m = mouse.current;
    Object.assign(m, { on: true, ...p, at: performance.now(), held: false });
    // Still down after MOUSE_HOLD.holdMs: walk to whatever spot the cursor is on, until the button comes up.
    m.timer = setInterval(() => {
      if (!m.on) return;
      if (!m.held && performance.now() - m.at < MOUSE_HOLD.holdMs) return;
      m.held = true;
      g.holdWalk({ x: m.x, y: m.y });
    }, MOUSE_HOLD.everyMs);
  };
  // The right button comes as a mouse event: while the left one is held, a browser sends no second pointerdown.
  const onRight = (e: { nativeEvent: MouseEvent }) => {
    if (e.nativeEvent.button !== 2 || !ref.current) return;
    endHold();
    const p = local(e.nativeEvent);
    g.tap(p.x, p.y, 'interact');
  };
  const onPMove = (e: { nativeEvent: PointerEvent } | PointerEvent) => {
    const ev = ('nativeEvent' in e ? e.nativeEvent : e) as PointerEvent, m = mouse.current;
    onHover(ev);
    if (!m.on || ev.pointerType !== 'mouse' || !ref.current) return;
    if (!(ev.buttons & 1)) { endHold(); return; }
    Object.assign(m, local(ev));
  };
  const onUp = (e: { nativeEvent: PointerEvent } | PointerEvent) => {
    const ev = ('nativeEvent' in e ? e.nativeEvent : e) as PointerEvent;
    if (ev.pointerType === 'mouse' && ev.button === 0) endHold();
  };
  const onLeave = (e: { nativeEvent: MouseEvent }) => {
    // Onto the pill of what the mouse chose: it stays, so it can be pressed.
    const p = local(e.nativeEvent), b = g.view.pill;
    g.hover(g.shown()?.near && b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h ? p : null); if (ref.current) ref.current.style.cursor = '';
  };
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height }} {...handlers}>
      <canvas ref={ref3} style={{ position: 'absolute', left: 0, top: 0, width, height, display: 'block', touchAction: 'none' }} />
      <canvas ref={ref} onMouseLeave={onLeave} onMouseDown={onRight}
        onPointerDown={onDown as never} onPointerMove={onPMove as never} onPointerUp={onUp as never} onPointerCancel={endHold} onLostPointerCapture={endHold}
        onContextMenu={(e) => e.preventDefault()} style={{ position: 'absolute', left: 0, top: 0, width, height, display: 'block', touchAction: 'none' }} />
    </View>
  );
}
