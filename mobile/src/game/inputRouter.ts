// Controller and keyboard routing (architecture review, Dec 2026): one frame of pad input plus what is on screen turns
// into a list of commands; Game only carries them out. Nothing here touches the sim, the UI or sounds, so the routing
// table is tested on its own (test/inputRouter.test.ts).
//
// `frame` is a generator: Game runs each command before the router reads the screen again, so a later read (is a menu
// still open after Ⓐ acted?) sees what the earlier command did, exactly as when this lived inline in Game.
import type { InputNote } from './controlMode';

/** One frame of controller or keyboard input: stick in screen directions (x right, y down, -1..1) and the buttons held. */
export type PadBtn = 'run' | 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'start' | 'select' | 'up' | 'down' | 'left' | 'right' | 'map' | 'log' | 'one' | 'two' | 'three';
export type PadFrame = { x: number; y: number; down: Set<PadBtn>; name: string | null;
  /** The device behind this frame's input (readPad sets it); absent, a named controller is assumed, else the keyboard. */
  from?: 'pad' | 'keys' | null;
  /** The right stick, up (-1) to down (1): scrolls the open menu; on the street it zooms. */
  scroll?: number;
  /** A key went down this frame (any key, not only the mapped ones). */
  keyHit?: boolean };
export type Dir = 'up' | 'down' | 'left' | 'right';

/** Joystick and controller feel: dead zone, how far ahead the hero aims, re-aim rate, menu repeat, hold-to-deploy. */
/** `dead`: the thumb stick's dead zone (share of its reach); menu repeat timings for a held direction. */
export const STEER = { dead: 0.15, repeatMs: 380, repeatEveryMs: 150, holdMs: 700 };
/** Holding a direction against a menu's edge this long closes it and walks on that way (decision 136). */
export const EDGE_CLOSE_MS = 500;
/** How hard the d-pad pushes the map's cursor: slower than the stick, for the last bit. */
export const AIM_DPAD = 0.5;

/** What is on screen, read live: Game hands in getters, so each read sees the commands already carried out this frame. */
export interface InputCtx {
  readonly padName: string | null;
  readonly padLit: PadBtn | null;
  readonly padUsed: boolean;
  /** A controller plays; a keyboard keeps its own keys. */
  readonly pad: boolean;
  /** 'none' on the street; any other value is a cover screen. */
  readonly screen: string;
  readonly settingsOpen: boolean;
  /** The controls card before the first run's GO. */
  readonly controlsOpen: boolean;
  readonly levelUp: boolean;
  /** "Leave this run?" is up. */
  readonly leaving: boolean;
  readonly jokersOpen: boolean;
  readonly mapOpen: boolean;
  /** The map's cursor is out: you picked a district and now place the waypoint in it. */
  readonly aiming: boolean;
  readonly logOpen: boolean;
  readonly overview: boolean;
  /** The opening's street scene, before GO: only its Skip button answers. */
  readonly opening: boolean;
  readonly tip: boolean;
  /** Started and not yet over. */
  readonly inRun: boolean;
  readonly travel: boolean;
  readonly edgePush: { dir: Dir; since: number } | null;
  /** The UI's focus ring is there and active. */
  readonly ringActive: boolean;
}

export type Command =
  | { t: 'padName'; name: string | null }
  | { t: 'padLit'; btn: PadBtn | null }
  | { t: 'sprint'; on: boolean }
  | { t: 'mode'; note: InputNote }
  | { t: 'ringShow' }
  | { t: 'ringSync' }
  | { t: 'ringMove'; dir: Dir; closable: boolean }
  | { t: 'ringDown' }
  | { t: 'edge'; dir: Dir | null }
  | { t: 'closeAtEdge' }
  | { t: 'back' }
  /** Scroll the open menu: how far the right stick is pushed, down positive. */
  | { t: 'scroll'; y: number }
  /** One zoom level closer (1) or further away (-1). */
  | { t: 'zoom'; step: -1 | 1 }
  | { t: 'openSettings' }
  | { t: 'closeSettings' }
  | { t: 'openJokers' }
  | { t: 'closeJokers' }
  | { t: 'closeMapLog' }
  | { t: 'stop' }
  | { t: 'act' }
  /** The mark moves on to the next thing in reach. */
  | { t: 'next' }
  /** 1, 2 or 3: that answer. */
  | { t: 'answer'; i: number }
  | { t: 'toggleMap' }
  /** Push the map's cursor, -1..1 each way. */
  | { t: 'aimMove'; x: number; y: number }
  /** The waypoint goes where the map's cursor is. */
  | { t: 'aimSet' }
  | { t: 'toggleLog' }
  | { t: 'pause' }
  | { t: 'speed'; step: -1 | 1 }
  /** Walk with the stick (already dead-zoned). */
  | { t: 'walk'; x: number; y: number }
  | { t: 'halt' };

/** In a run, the overlays that pushing past their edge closes: not settings, cover screens or the overview, nor the hacks with
 *  a controller, where only Ⓑ leaves. */
export function edgeClosable(c: InputCtx) {
  if (!c.inRun || c.travel || c.aiming || c.screen !== 'none' || c.settingsOpen || c.overview || (c.pad && c.jokersOpen)) return false;
  return c.tip || c.jokersOpen || c.logOpen || c.mapOpen;
}

export class InputRouter {
  private prev = new Set<PadBtn>();
  private stickWas = false;
  private scrollWas = false;
  private padDir: PadBtn | null = null;
  private padRepeat = 0;
  private uiWas = false;
  private aimWas = false;
  /** A direction held since before the menu opened (you were running): it moves nothing there until let go once. */
  private carried = false;
  private steering = false;
  /** The direction held right now (d-pad, or the stick pushed well over), for the focus ring's late edge check. */
  get dir(): PadBtn | null { return this.padDir; }

  /** No pad and no keyboard this frame. */
  *none(c: InputCtx): Generator<Command> {
    if (c.padName) yield { t: 'padName', name: null };
  }

  /** One frame of controller and keyboard input, routed by what is on screen. */
  *frame(f: PadFrame, now: number, c: InputCtx): Generator<Command> {
    if (f.name !== c.padName) yield { t: 'padName', name: f.name };
    const prev = this.prev;
    const hit = (b: PadBtn) => f.down.has(b) && !prev.has(b);
    const fresh = [...f.down].find((b) => !prev.has(b)) ?? null;
    if (fresh !== c.padLit && (fresh || !f.down.size)) yield { t: 'padLit', btn: fresh ?? null };
    yield { t: 'sprint', on: f.down.has('run') };
    const stick = Math.hypot(f.x, f.y);
    // The control mode: a new press (or the stick pushed out) from the keyboard or a controller takes over; held input only
    // keeps the mouse from taking it back (controlMode.ts).
    const stickOut = stick > 0.5, stickFresh = stickOut && !this.stickWas;
    this.stickWas = stickOut;
    const from = f.from !== undefined ? f.from : f.name ? 'pad' : 'keys';
    const scroll = f.scroll ?? 0, scrollOut = Math.abs(scroll) > 0.5, scrollFresh = scrollOut && !this.scrollWas;
    this.scrollWas = scrollOut;
    if (from && (f.down.size || stickOut || scrollOut || f.keyHit)) yield { t: 'mode', note: { kind: from === 'pad' ? 'pad' : 'key', fresh: !!fresh || stickFresh || scrollFresh || !!f.keyHit } };
    // A direction for menus: the d-pad, or the stick pushed well over; repeats while held.
    const sdir: PadBtn | null = stick > 0.6 ? (Math.abs(f.x) > Math.abs(f.y) ? (f.x > 0 ? 'right' : 'left') : (f.y > 0 ? 'down' : 'up')) : null;
    const dir = ((['up', 'down', 'left', 'right'] as PadBtn[]).find((b) => f.down.has(b)) ?? sdir) as Dir | null;
    const dirWas = this.padDir;
    let dirHit: Dir | null = null;
    if (dir !== this.padDir) { this.padDir = dir; this.padRepeat = now + STEER.repeatMs; dirHit = dir; }
    else if (dir && now >= this.padRepeat) { this.padRepeat = now + STEER.repeatEveryMs; dirHit = dir; }
    // Cover screens and overlays: the stick or d-pad moves the gold focus ring between buttons; Ⓐ presses the ringed one;
    // Ⓑ backs out (decision 118).
    if (c.padUsed) yield { t: 'ringShow' };
    const uiUp = c.screen !== 'none' || c.settingsOpen || c.controlsOpen || c.leaving || c.levelUp || c.jokersOpen || c.mapOpen || c.logOpen || c.overview || c.tip || c.opening;
    // So does one still held when the map's cursor goes: it doesn't move the ring on to the next district.
    if ((uiUp && !this.uiWas && dirWas) || (this.aimWas && !c.aiming && dir)) this.carried = true;
    this.aimWas = c.aiming;
    if (!uiUp || !dir) this.carried = false;
    this.uiWas = uiUp;
    if (this.carried) dirHit = null;
    // The hacks with a controller: a direction selects, Ⓐ activates, Ⓑ goes back, nothing else (owner, Dec 2026).
    const hacks = c.pad && c.inRun && c.jokersOpen && !c.settingsOpen && !c.levelUp;
    const aDown = f.down.has('a') || (!hacks && f.down.has('start')), aWas = prev.has('a') || (!hacks && prev.has('start'));
    // Pushing past the edge: a hold, never a tap, closes the overlay (decision 136).
    if (!dir || this.carried || (c.edgePush && c.edgePush.dir !== dir) || !edgeClosable(c)) yield { t: 'edge', dir: null };
    const ep = c.edgePush;
    if (ep && now - ep.since >= EDGE_CLOSE_MS) yield { t: 'closeAtEdge' };
    if (c.aiming) {
      // The map's cursor: the stick or the d-pad moves it, Ⓐ sets the waypoint, Ⓑ goes back to the districts.
      const d = (neg: PadBtn, pos: PadBtn) => (f.down.has(pos) ? AIM_DPAD : 0) - (f.down.has(neg) ? AIM_DPAD : 0);
      const x = d('left', 'right') || f.x, y = d('up', 'down') || f.y;
      if (x || y) yield { t: 'aimMove', x, y };
      if (aDown && !aWas) yield { t: 'aimSet' };
      else if (hit('b') || (c.pad && hit('lb'))) yield { t: 'back' };
      else if (hit('y') || hit('map')) yield { t: 'closeMapLog' };
      this.prev = new Set(f.down);
      return;
    }
    if (uiUp && scroll) yield { t: 'scroll', y: scroll };
    // One push, one level: up is closer. Still held from a menu that closed, it does nothing.
    if (!uiUp && c.inRun && scrollFresh) yield { t: 'zoom', step: scroll < 0 ? 1 : -1 };
    if (c.pad && c.inRun && !uiUp) yield* this.street(f, stick, hit);
    else if (uiUp && c.ringActive) {
      yield { t: 'ringSync' };
      // The ring's move tells whether it hit the layer's edge; Game then checks whether it's at the edge now.
      if (dirHit) yield { t: 'ringMove', dir: dirHit, closable: edgeClosable(c) };
      if (aDown && !aWas) yield { t: 'ringDown' };
      if (hit('b') || (c.pad && !hacks && hit('lb'))) yield { t: 'back' };
      else if (hacks) { /* nothing else */ }
      else if (hit('select')) yield { t: c.settingsOpen ? 'closeSettings' : 'openSettings' };
      else if (hit('x') && c.jokersOpen) yield { t: 'closeJokers' };
      else if ((hit('y') || ((hit('up') || hit('map')) && c.mapOpen) || ((hit('down') || hit('log')) && c.logOpen)) && (c.mapOpen || c.logOpen)) yield { t: 'closeMapLog' };
    } else if (c.inRun) {
      // An overlay with nothing to focus yet waits, but Ⓑ leaves it all the same.
      if (uiUp) { if (hit('b')) yield { t: 'back' }; else if (c.tip && hit('start')) yield { t: 'pause' }; }
      // E does what the mark says, F moves the mark to the next thing; M and L open the map and the log.
      else if (hit('b')) yield { t: 'stop' };
      else if (hit('one') || hit('two') || hit('three')) yield { t: 'answer', i: hit('one') ? 0 : hit('two') ? 1 : 2 };
      else if (hit('a')) yield { t: 'act' };
      else if (hit('x')) yield { t: 'openJokers' };
      else if (hit('y')) yield { t: 'next' };
      else if (hit('up') || hit('map')) yield { t: 'toggleMap' };
      else if (hit('down') || hit('log')) yield { t: 'toggleLog' };
      else if (hit('start')) yield { t: 'pause' };
      else if (hit('select')) yield { t: 'openSettings' };
      else if (hit('lb')) yield { t: 'speed', step: -1 };
      else if (hit('rb')) yield { t: 'speed', step: 1 };
      yield* this.walk(f, stick);
    }
    this.prev = new Set(f.down);
  }

  /** The street with a controller (decision 209): Ⓐ takes the step the mark shows, Ⓨ moves the mark to the next thing,
   *  Ⓑ or the left bumper leaves, and the stick only ever walks. */
  private *street(f: PadFrame, stick: number, hit: (b: PadBtn) => boolean): Generator<Command> {
    const step = hit('left') ? -1 : hit('right') ? 1 : 0;
    if (hit('a')) yield { t: 'act' };
    else if (hit('y')) yield { t: 'next' };
    else if (hit('b') || hit('lb')) yield { t: 'stop' };
    else if (hit('x') || hit('rb')) yield { t: 'openJokers' };
    else if (hit('up')) yield { t: 'toggleMap' };
    else if (hit('down')) yield { t: 'toggleLog' };
    else if (hit('start')) yield { t: 'pause' };
    else if (hit('select')) yield { t: 'openSettings' };
    else if (step) yield { t: 'speed', step };
    yield* this.walk(f, stick);
  }
  private *walk(f: PadFrame, stick: number): Generator<Command> {
    if (stick > 0) { this.steering = true; yield { t: 'walk', x: f.x, y: f.y }; }
    else if (this.steering) { this.steering = false; yield { t: 'halt' }; }
  }
}
