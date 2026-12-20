// One input layer for keyboard, mouse, touch and gamepad. It produces two things:
//  - a steer vector in screen space (x right, y up, length 0..1), turned into a tile-space push by the camera;
//  - discrete buttons (act, back, joker, speed, pause, menu navigation) and taps on the world.
// Pure mapping functions are exported for tests; the DOM and Gamepad API wiring lives in `Input`.

export type Button = 'act' | 'back' | 'joker' | 'faster' | 'slower' | 'pause' | 'up' | 'down' | 'left' | 'right' | 'map';
export type Vec = { x: number; y: number };

/** Radial dead zone with rescale, so a resting stick reads 0 and full tilt reads 1 (gamepads drift by ~0.1). */
export function deadzone(x: number, y: number, dz = 0.18): Vec {
  const m = Math.hypot(x, y);
  if (m < dz) return { x: 0, y: 0 };
  const k = Math.min(1, (m - dz) / (1 - dz)) / m;
  return { x: x * k, y: y * k };
}

/** Screen push -> tile push. The camera looks from the south-east at `yaw` (radians, 0 = from due south):
 *  screen up is "away from the camera" on the ground. Tile y grows southward. */
export function screenToTiles(v: Vec, yaw: number): Vec {
  // Forward (screen up) on the ground, in tile axes: away from the camera.
  const fx = -Math.sin(yaw), fy = -Math.cos(yaw);
  // Right on screen: forward turned 90 degrees clockwise seen from above.
  const rx = -fy, ry = fx;
  return { x: rx * v.x + fx * v.y, y: ry * v.x + fy * v.y };
}

/** Standard gamepad mapping (https://w3c.github.io/gamepad/#remapping). */
export const PAD: Record<number, Button> = { 0: 'act', 1: 'back', 2: 'joker', 3: 'map', 4: 'slower', 5: 'faster', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
export const KEYS: Record<string, Button> = {
  KeyE: 'act', Space: 'act', Enter: 'act', Escape: 'back', Backspace: 'back', KeyQ: 'joker', KeyM: 'map', KeyP: 'pause',
  Equal: 'faster', NumpadAdd: 'faster', BracketRight: 'faster', Minus: 'slower', NumpadSubtract: 'slower', BracketLeft: 'slower',
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
};
const MOVE: Record<string, Vec> = { KeyW: { x: 0, y: 1 }, KeyS: { x: 0, y: -1 }, KeyA: { x: -1, y: 0 }, KeyD: { x: 1, y: 0 }, ArrowUp: { x: 0, y: 1 }, ArrowDown: { x: 0, y: -1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 } };

/** Which source was used last: the UI shows matching button hints (A / E / tap). */
export type Source = 'keys' | 'pad' | 'touch';

export class Input {
  source: Source = 'keys';
  /** Called for each button press (edge, not hold) and each tap on the world (CSS px). */
  onButton: (b: Button) => void = () => {};
  onTap: (x: number, y: number) => void = () => {};
  onZoom: (d: number) => void = () => {};
  /** While true, arrows navigate menus instead of steering. */
  menuMode = false;
  private held = new Set<string>();
  private padPrev: boolean[] = [];
  private padAxes: Vec = { x: 0, y: 0 };
  private touch: { id: number; ox: number; oy: number; x: number; y: number; t0: number; moved: boolean } | null = null;
  private stickEl: HTMLElement | null = null;
  private knobEl: HTMLElement | null = null;
  private lastNav = 0;

  constructor(private surface: HTMLElement) {
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      this.source = 'keys';
      if (!e.repeat && KEYS[e.code]) {
        const b = KEYS[e.code];
        if (!(MOVE[e.code] && !this.menuMode)) this.onButton(b);
        if (b === 'act' || b === 'back' || e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      }
      this.held.add(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
    surface.addEventListener('wheel', (e) => { this.onZoom(Math.sign(e.deltaY)); e.preventDefault(); }, { passive: false });
    // Touch and mouse: a drag on the world is a floating stick; a quick tap walks there (the original game's control).
    surface.addEventListener('pointerdown', (e) => {
      if (this.touch) return;
      this.source = e.pointerType === 'touch' ? 'touch' : this.source;
      surface.setPointerCapture(e.pointerId);
      this.touch = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: false };
    });
    surface.addEventListener('pointermove', (e) => {
      const t = this.touch;
      if (!t || t.id !== e.pointerId) return;
      t.x = e.clientX; t.y = e.clientY;
      if (Math.hypot(t.x - t.ox, t.y - t.oy) > 12) { t.moved = true; this.showStick(t.ox, t.oy, t.x, t.y); }
    });
    const end = (e: PointerEvent) => {
      const t = this.touch;
      if (!t || t.id !== e.pointerId) return;
      if (!t.moved && performance.now() - t.t0 < 400) this.onTap(t.x, t.y);
      this.touch = null; this.hideStick();
    };
    surface.addEventListener('pointerup', end);
    surface.addEventListener('pointercancel', end);
  }

  /** Bind the on-screen stick graphic (shown under the thumb while dragging). */
  bindStick(base: HTMLElement, knob: HTMLElement) { this.stickEl = base; this.knobEl = knob; }
  private showStick(ox: number, oy: number, x: number, y: number) {
    if (!this.stickEl || !this.knobEl) return;
    const v = this.touchVec();
    this.stickEl.style.display = 'block';
    this.stickEl.style.transform = `translate(${ox - 56}px, ${oy - 56}px)`;
    this.knobEl.style.transform = `translate(${v.x * 40}px, ${-v.y * 40}px)`;
    void x; void y;
  }
  private hideStick() { if (this.stickEl) this.stickEl.style.display = 'none'; }
  private touchVec(): Vec {
    const t = this.touch;
    if (!t || !t.moved) return { x: 0, y: 0 };
    const dx = (t.x - t.ox) / 48, dy = -(t.y - t.oy) / 48, m = Math.hypot(dx, dy);
    return m > 1 ? { x: dx / m, y: dy / m } : { x: dx, y: dy };
  }

  /** Poll the gamepad (call once per frame): fires button edges, stores the stick. Also repeats menu navigation. */
  poll(now: number) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = [...pads].find((x) => x && x.connected);
    if (!p) { this.padAxes = { x: 0, y: 0 }; return; }
    p.buttons.forEach((b, i) => {
      const on = b.pressed || b.value > 0.5;
      if (on && !this.padPrev[i]) { this.source = 'pad'; const m = PAD[i]; if (m) this.onButton(m); }
      this.padPrev[i] = on;
    });
    this.padAxes = deadzone(p.axes[0] ?? 0, -(p.axes[1] ?? 0));
    if (this.padAxes.x || this.padAxes.y) this.source = 'pad';
    // Stick navigates menus too, with a repeat delay.
    if (this.menuMode && (Math.abs(this.padAxes.x) > 0.6 || Math.abs(this.padAxes.y) > 0.6) && now - this.lastNav > 220) {
      this.lastNav = now;
      this.onButton(Math.abs(this.padAxes.y) > Math.abs(this.padAxes.x) ? (this.padAxes.y > 0 ? 'up' : 'down') : this.padAxes.x > 0 ? 'right' : 'left');
    }
    const zoom = (p.buttons[7]?.value ?? 0) - (p.buttons[6]?.value ?? 0);
    if (Math.abs(zoom) > 0.2) this.onZoom(zoom * 0.25);
  }

  /** Current steer in screen space (keys, pad and touch combined, clamped to length 1). */
  steer(): Vec {
    if (this.menuMode) return { x: 0, y: 0 };
    let x = 0, y = 0;
    for (const k of this.held) { const m = MOVE[k]; if (m) { x += m.x; y += m.y; } }
    const km = Math.hypot(x, y); if (km > 1) { x /= km; y /= km; }
    x += this.padAxes.x; y += this.padAxes.y;
    const t = this.touchVec(); x += t.x; y += t.y;
    const m = Math.hypot(x, y);
    return m > 1 ? { x: x / m, y: y / m } : { x, y };
  }

  /** Rumble (gamepad) or vibrate (phone) on a big moment. */
  buzz(ms: number, strong = 0.8) {
    const p = [...(navigator.getGamepads?.() ?? [])].find((x) => x && x.connected) as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | undefined;
    p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 }).catch(() => {});
    if (this.source === 'touch') navigator.vibrate?.(ms);
  }
}
