// Controller and keyboard routing (architecture review, Dec 2026): one frame of pad input plus what is on screen turns
// into a list of commands; Game only carries them out. Nothing here touches the sim, the UI or sounds, so the routing
// table is tested on its own (test/inputRouter.test.ts).
//
// `frame` is a generator: Game runs each command before the router reads the screen again, so a later read (is a menu
// still open after Ⓐ acted?) sees what the earlier command did, exactly as when this lived inline in Game.
import type { InputNote } from './controlMode';

/** One frame of controller or keyboard input: stick in screen directions (x right, y down, -1..1) and the buttons held. */
export type PadBtn = 'run' | 'lt' | 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'start' | 'select' | 'up' | 'down' | 'left' | 'right' | 'map' | 'log';
export type PadFrame = { x: number; y: number; down: Set<PadBtn>; name: string | null;
  /** The device behind this frame's input (readPad sets it); absent, a named controller is assumed, else the keyboard. */
  from?: 'pad' | 'keys' | null;
  /** A key went down this frame (any key, not only the mapped ones). */
  keyHit?: boolean };
export type Dir = 'up' | 'down' | 'left' | 'right';

/** Joystick and controller feel: dead zone, how far ahead the hero aims, re-aim rate, menu repeat, hold-to-deploy. */
/** `dead`: the thumb stick's dead zone (share of its reach); menu repeat timings for a held direction. */
export const STEER = { dead: 0.15, repeatMs: 380, repeatEveryMs: 150, holdMs: 700 };
/** Holding a direction against a menu's edge this long closes it and walks on that way (decision 136). */
export const EDGE_CLOSE_MS = 500;

/** What is on screen, read live: Game hands in getters, so each read sees the commands already carried out this frame. */
export interface InputCtx {
  readonly padName: string | null;
  readonly padLit: PadBtn | null;
  readonly padUsed: boolean;
  /** A controller plays: Ⓐ Ⓑ Ⓧ Ⓨ press whatever carries their letter (letters.ts). A keyboard keeps its own keys. */
  readonly letters: boolean;
  /** Which four things or choices the letters are on now. */
  readonly letterPage: number;
  /** 'none' on the street; any other value is a cover screen. */
  readonly screen: string;
  readonly settingsOpen: boolean;
  /** The controls card before the first run's GO. */
  readonly controlsOpen: boolean;
  readonly levelUp: boolean;
  readonly jokersOpen: boolean;
  readonly mapOpen: boolean;
  readonly logOpen: boolean;
  readonly overview: boolean;
  readonly tip: boolean;
  /** Started and not yet over. */
  readonly inRun: boolean;
  readonly travel: boolean;
  /** An action menu is open (Game.curMenu()). */
  readonly menuOpen: boolean;
  /** The open menu is a talk with someone (its status cards). */
  readonly talkMenu: boolean;
  readonly edgePush: { dir: Dir; since: number } | null;
  /** The UI's focus ring is there and active. */
  readonly ringActive: boolean;
}

export type Command =
  | { t: 'padName'; name: string | null }
  | { t: 'padLit'; btn: PadBtn | null }
  | { t: 'sprint'; on: boolean }
  /** The letters move on to another four (the left trigger). */
  | { t: 'letterPage'; page: number }
  /** Press the thing, choice or hack that carries letter `i` (0..3 are Ⓐ Ⓑ Ⓧ Ⓨ, 4.. the same with the left trigger held). */
  | { t: 'letter'; i: number }
  | { t: 'mode'; note: InputNote }
  | { t: 'ringShow' }
  | { t: 'ringSync' }
  | { t: 'ringMove'; dir: Dir; closable: boolean }
  | { t: 'ringDown' }
  | { t: 'ringUp' }
  | { t: 'edge'; dir: Dir | null }
  | { t: 'closeAtEdge' }
  | { t: 'back' }
  | { t: 'openSettings' }
  | { t: 'closeSettings' }
  | { t: 'openJokers' }
  | { t: 'closeJokers' }
  | { t: 'closeMapLog' }
  | { t: 'menuMove'; dir: Dir }
  /** Glow the edge if `dir` steps off the open menu (Game reads the highlight after any menuMove this frame). */
  | { t: 'menuEdge'; dir: Dir }
  | { t: 'closeMenu' }
  | { t: 'stop' }
  | { t: 'act' }
  | { t: 'more' }
  | { t: 'toggleMap' }
  | { t: 'toggleLog' }
  | { t: 'pause' }
  | { t: 'speed'; step: -1 | 1 }
  | { t: 'talkCard'; step: -1 | 1 }
  /** Walk with the stick (already dead-zoned) unless a menu is open by now. */
  | { t: 'walk'; x: number; y: number }
  | { t: 'halt' };

/** In a run, the menus and overlays that pushing past their edge closes: not settings, cover screens or the overview. */
export function edgeClosable(c: InputCtx) {
  if (!c.inRun || c.travel || c.screen !== 'none' || c.settingsOpen || c.overview) return false;
  return c.tip || c.jokersOpen || c.logOpen || c.mapOpen || c.menuOpen;
}

/** Where each choice of the action menu sits on screen, as (row, column): the dock's sheet reads left to right, top
 *  down; the thumb menu starts bottom right and fills leftwards, then upwards, eight a page once it pages. */
export function menuCells(n: number, thumbs: boolean) {
  const per = n > 9 ? 8 : 9;
  return Array.from({ length: n }, (_, i) => {
    if (!thumbs) return { r: Math.floor(i / 3), c: i % 3 };
    const k = i % per;
    return { r: -(Math.floor(i / per) * 3 + Math.floor(k / 3)), c: 2 - (k % 3) };
  });
}

/** In a menu of `n` choices with `sel` highlighted, the one next to it in `dir` on screen, or null at the menu's edge.
 *  Left and right stay in the row. */
export function menuStep(n: number, sel: number, thumbs: boolean, dir: Dir): number | null {
  if (!n) return null;
  const cells = menuCells(n, thumbs), from = Math.min(sel, n - 1), a = cells[from];
  const across = dir === 'left' || dir === 'right';
  let best: number | null = null, bestScore = Infinity;
  cells.forEach((b, j) => {
    const dr = b.r - a.r, dc = b.c - a.c;
    const main = dir === 'left' ? -dc : dir === 'right' ? dc : dir === 'up' ? -dr : dr;
    const side = across ? Math.abs(dr) : Math.abs(dc);
    if (j === from || main <= 0 || (across && side)) return;
    const score = main * 10 + side;
    if (score < bestScore) { bestScore = score; best = j; }
  });
  return best;
}

/** The buttons that carry letters, in the order things get them: Ⓐ is always the nearest. */
export const LETTER_BTNS = ['a', 'b', 'x', 'y'] as const;

export class InputRouter {
  private prev = new Set<PadBtn>();
  private stickWas = false;
  private padDir: PadBtn | null = null;
  private padRepeat = 0;
  private steering = false;
  /** The stick came back to rest since the menu opened: the next push walks away from it (letters only). */
  private rested = true;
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
    if (from && (f.down.size || stickOut || f.keyHit)) yield { t: 'mode', note: { kind: from === 'pad' ? 'pad' : 'key', fresh: !!fresh || stickFresh || !!f.keyHit } };
    // A direction for menus: the d-pad, or the stick pushed well over; repeats while held.
    const sdir: PadBtn | null = stick > 0.6 ? (Math.abs(f.x) > Math.abs(f.y) ? (f.x > 0 ? 'right' : 'left') : (f.y > 0 ? 'down' : 'up')) : null;
    const dir = ((['up', 'down', 'left', 'right'] as PadBtn[]).find((b) => f.down.has(b)) ?? sdir) as Dir | null;
    let dirHit: Dir | null = null;
    if (dir !== this.padDir) { this.padDir = dir; this.padRepeat = now + STEER.repeatMs; dirHit = dir; }
    else if (dir && now >= this.padRepeat) { this.padRepeat = now + STEER.repeatEveryMs; dirHit = dir; }
    // Cover screens and overlays: the stick or d-pad moves the gold focus ring between buttons; Ⓐ presses the ringed one
    // (holding it on the hold-to-deploy button); Ⓑ backs out (decision 118).
    if (c.padUsed) yield { t: 'ringShow' };
    const uiUp = c.screen !== 'none' || c.settingsOpen || c.controlsOpen || c.levelUp || c.jokersOpen || c.mapOpen || c.logOpen || c.overview || c.tip;
    const aDown = f.down.has('a') || f.down.has('start'), aWas = prev.has('a') || prev.has('start');
    // Pushing past the edge: a hold, never a tap, closes the menu (decision 136).
    if (!dir || (c.edgePush && c.edgePush.dir !== dir) || !edgeClosable(c)) yield { t: 'edge', dir: null };
    const ep = c.edgePush;
    if (ep && now - ep.since >= EDGE_CLOSE_MS) yield { t: 'closeAtEdge' };
    if (c.letters) {
      // Held with the right trigger it reaches a third four, for the rare menu that long.
      const page = !f.down.has('lt') ? 0 : f.down.has('run') && (c.menuOpen || c.jokersOpen) ? 2 : 1;
      if (page !== c.letterPage) yield { t: 'letterPage', page };
    }
    if (c.letters && c.inRun && c.jokersOpen && !c.settingsOpen && !c.levelUp) yield* this.hacks(c, hit, dirHit);
    else if (c.letters && c.inRun && !uiUp) yield* this.letters(f, stick, c, hit);
    else if (uiUp && c.ringActive) {
      yield { t: 'ringSync' };
      // The ring's move tells whether it hit the layer's edge; Game then checks whether it's at the edge now.
      if (dirHit) yield { t: 'ringMove', dir: dirHit, closable: edgeClosable(c) };
      if (aDown && !aWas) yield { t: 'ringDown' };
      if (!aDown && aWas) yield { t: 'ringUp' };
      if (hit('b') || (c.letters && hit('lb'))) yield { t: 'back' };
      else if (hit('select')) yield { t: c.settingsOpen ? 'closeSettings' : 'openSettings' };
      else if (hit('x') && c.jokersOpen) yield { t: 'closeJokers' };
      else if ((hit('y') || ((hit('up') || hit('map')) && c.mapOpen) || ((hit('down') || hit('log')) && c.logOpen)) && (c.mapOpen || c.logOpen)) yield { t: 'closeMapLog' };
    } else if (c.inRun) {
      const menuOpen = c.menuOpen;
      if (uiUp) { /* an overlay with nothing focusable yet: wait */ }
      else {
        if (menuOpen) {
          if (dirHit) yield { t: 'menuMove', dir: dirHit };
          if (hit('b')) yield { t: 'closeMenu' };
          else if (dir) yield { t: 'menuEdge', dir };
        }
        else if (hit('b')) yield { t: 'stop' };
        // Ⓐ does the one glowing thing; Ⓨ opens everything else in reach; the d-pad opens the map (▲) and the log (▼).
        if (hit('a')) yield { t: 'act' };
        else if (hit('x')) yield { t: 'openJokers' };
        else if (hit('y')) yield { t: 'more' };
        else if (!menuOpen && (hit('up') || hit('map'))) yield { t: 'toggleMap' };
        else if (!menuOpen && (hit('down') || hit('log'))) yield { t: 'toggleLog' };
        else if (hit('start')) yield { t: 'pause' };
        else if (hit('select')) yield { t: 'openSettings' };
        // Talking to someone: the bumpers step through the status cards (stage, ♥, patience, mood) instead of the speed.
        else if (hit('lb')) yield menuOpen && c.talkMenu ? { t: 'talkCard', step: -1 } : { t: 'speed', step: -1 };
        else if (hit('rb')) yield menuOpen && c.talkMenu ? { t: 'talkCard', step: 1 } : { t: 'speed', step: 1 };
      }
      // The stick (and WASD / arrows) walks while no menu is up; the d-pad no longer does (it opens the map and log).
      if (!menuOpen && !c.menuOpen && stick > 0) { this.steering = true; yield { t: 'walk', x: f.x, y: f.y }; }
      else if (this.steering) { this.steering = false; yield { t: 'halt' }; }
    }
    this.prev = new Set(f.down);
  }

  /** The letter pressed this frame, as its place in the list (the left trigger adds four). */
  private *press(c: InputCtx, hit: (b: PadBtn) => boolean): Generator<Command, boolean> {
    const i = LETTER_BTNS.findIndex(hit);
    if (i < 0) return false;
    yield { t: 'letter', i: c.letterPage * 4 + i };
    return true;
  }

  /** The hack sheet with letters: a letter runs its hack, either bumper closes it, left and right read the cards. */
  private *hacks(c: InputCtx, hit: (b: PadBtn) => boolean, dirHit: Dir | null): Generator<Command> {
    if (yield* this.press(c, hit)) return;
    if (hit('lb') || hit('rb')) yield { t: 'closeJokers' };
    else if (hit('select')) yield { t: 'openSettings' };
    else if (dirHit === 'left' || dirHit === 'right') yield { t: 'menuMove', dir: dirHit };
  }

  /** The street with letters (decision 205): every thing in reach and every choice in a menu has its own button, so the
   *  stick only ever walks. */
  private *letters(f: PadFrame, stick: number, c: InputCtx, hit: (b: PadBtn) => boolean): Generator<Command> {
    const menuOpen = c.menuOpen, step = hit('left') ? -1 : hit('right') ? 1 : 0;
    if (yield* this.press(c, hit)) { /* done */ }
    else if (hit('lb')) yield menuOpen ? { t: 'closeMenu' } : { t: 'stop' };
    else if (hit('rb')) yield { t: 'openJokers' };
    else if (!menuOpen && hit('up')) yield { t: 'toggleMap' };
    else if (!menuOpen && hit('down')) yield { t: 'toggleLog' };
    else if (hit('start')) yield { t: 'pause' };
    else if (hit('select')) yield { t: 'openSettings' };
    else if (step) yield menuOpen && c.talkMenu ? { t: 'talkCard', step } : { t: 'speed', step };
    // A menu holds you still while you pick; pushing the stick anew leaves it and walks.
    if (!stick) this.rested = true;
    if (c.menuOpen && stick > 0.5 && this.rested) yield { t: 'closeMenu' };
    if (stick > 0 && !c.menuOpen) { this.steering = true; this.rested = false; yield { t: 'walk', x: f.x, y: f.y }; }
    else if (this.steering) { this.steering = false; yield { t: 'halt' }; }
  }
}
