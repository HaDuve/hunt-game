// The controller and keyboard routing table (src/game/inputRouter.ts): one frame plus what is on screen → commands.
import { describe, expect, it } from 'vitest';
import { AIM_DPAD, EDGE_CLOSE_MS, InputRouter, STEER, edgeClosable, type Command, type InputCtx, type PadBtn, type PadFrame } from '../src/game/inputRouter';

const street: InputCtx = {
  padName: 'Pad', padLit: null, padUsed: true, pad: false, screen: 'none', settingsOpen: false, controlsOpen: false, leaving: false, levelUp: false, jokersOpen: false,
  mapOpen: false, logOpen: false, aiming: false, overview: false, opening: false, tip: false, inRun: true, travel: false,
  edgePush: null, ringActive: false,
};
const frame = (down: PadBtn[] = [], x = 0, y = 0): PadFrame => ({ x, y, down: new Set(down), name: 'Pad' });
/** The commands a fresh router gives for one press, without the bookkeeping ones every frame carries. */
const BOOK = new Set(['padName', 'padLit', 'sprint', 'mode', 'ringShow', 'edge']);
const route = (r: InputRouter, f: PadFrame, c: Partial<InputCtx> = {}, now = 1000) =>
  [...r.frame(f, now, { ...street, ...c })].filter((x) => !BOOK.has(x.t));
const once = (down: PadBtn[], c: Partial<InputCtx> = {}) => route(new InputRouter(), frame(down), c);

describe('input router', () => {
  it.each<[string, PadBtn[], Partial<InputCtx>, Command[]]>([
    ['Ⓐ on the street acts', ['a'], {}, [{ t: 'act' }]],
    ['Ⓑ on the street stops', ['b'], {}, [{ t: 'stop' }]],
    ['Ⓧ opens jokers', ['x'], {}, [{ t: 'openJokers' }]],
    ['Ⓨ moves the mark to the next thing', ['y'], {}, [{ t: 'next' }]],
    ['▲ toggles the map', ['up'], {}, [{ t: 'toggleMap' }]],
    ['▼ toggles the log', ['down'], {}, [{ t: 'toggleLog' }]],
    ['Start pauses', ['start'], {}, [{ t: 'pause' }]],
    ['View opens settings', ['select'], {}, [{ t: 'openSettings' }]],
    ['bumpers change speed', ['rb'], {}, [{ t: 'speed', step: 1 }]],
    ['an overlay with no focus ring yet waits', ['a'], { tip: true }, []],
    ['Ⓑ leaves an overlay with no focus ring', ['b'], { tip: true }, [{ t: 'back' }]],
    ['Ⓑ on a cover screen backs out', ['b'], { inRun: false, screen: 'title', ringActive: true }, [{ t: 'ringSync' }, { t: 'back' }]],
    ['View in settings closes them', ['select'], { settingsOpen: true, ringActive: true }, [{ t: 'ringSync' }, { t: 'closeSettings' }]],
    ['Ⓐ on the ring presses it', ['a'], { screen: 'title', inRun: false, ringActive: true }, [{ t: 'ringSync' }, { t: 'ringDown' }]],
    ['Ⓨ closes the map', ['y'], { mapOpen: true, ringActive: true }, [{ t: 'ringSync' }, { t: 'closeMapLog' }]],
    ['nothing outside a run without a ring', ['a'], { inRun: false, screen: 'title' }, []],
  ])('%s', (_, down, c, want) => {
    expect(once(down, c)).toEqual(want);
  });

  it.each<[string, PadBtn[], Partial<InputCtx>, Command[]]>([
    ['Ⓐ does what the mark says', ['a'], {}, [{ t: 'act' }]],
    ['Ⓨ moves the mark on', ['y'], {}, [{ t: 'next' }]],
    ['Ⓑ leaves', ['b'], {}, [{ t: 'stop' }]],
    ['Ⓧ opens the hacks', ['x'], {}, [{ t: 'openJokers' }]],
    ['LB stops', ['lb'], {}, [{ t: 'stop' }]],
    ['RB opens the hacks', ['rb'], {}, [{ t: 'openJokers' }]],
    ['the hacks: a direction selects', ['right'], { jokersOpen: true, ringActive: true }, [{ t: 'ringSync' }, { t: 'ringMove', dir: 'right', closable: false }]],
    ['the hacks: Ⓐ activates', ['a'], { jokersOpen: true, ringActive: true }, [{ t: 'ringSync' }, { t: 'ringDown' }]],
    ['the hacks: Ⓑ goes back', ['b'], { jokersOpen: true, ringActive: true }, [{ t: 'ringSync' }, { t: 'back' }]],
    ['▶ is faster', ['right'], {}, [{ t: 'speed', step: 1 }]],
    ['◀ is slower', ['left'], {}, [{ t: 'speed', step: -1 }]],
    ['Ⓑ still backs out of the map', ['b'], { mapOpen: true, ringActive: true }, [{ t: 'ringSync' }, { t: 'back' }]],
    ['LB backs out of the map', ['lb'], { mapOpen: true, ringActive: true }, [{ t: 'ringSync' }, { t: 'back' }]],
    ['Ⓐ on a cover screen presses the ring', ['a'], { inRun: false, screen: 'title', ringActive: true }, [{ t: 'ringSync' }, { t: 'ringDown' }]],
  ])('on a controller: %s', (_, down, c, want) => {
    expect(once(down, { pad: true, ...c })).toEqual(want);
  });

  it('on a controller the hacks answer to nothing else (owner, Dec 2026)', () => {
    const c = { pad: true, jokersOpen: true, ringActive: true };
    for (const b of ['x', 'y', 'lb', 'rb', 'start', 'select', 'run'] as PadBtn[]) expect(once([b], c), b).toEqual([{ t: 'ringSync' }]);
    expect(edgeClosable({ ...street, ...c })).toBe(false);
    expect(edgeClosable({ ...street, jokersOpen: true })).toBe(true);
  });

  it('a stick still held from running moves nothing in a menu until it is let go', () => {
    const r = new InputRouter(), c = { pad: true, jokersOpen: true, ringActive: true };
    const moves = (f: PadFrame, now: number) => route(r, f, c, now).filter((x) => x.t === 'ringMove').length;
    route(r, frame([], 1, 0), { pad: true }, 0);
    expect(moves(frame([], 1, 0), 16)).toBe(0);
    expect(moves(frame([], 1, 0), 2000)).toBe(0);
    expect(moves(frame([], 0, 1), 2016)).toBe(0);
    expect(moves(frame(), 2032)).toBe(0);
    expect(moves(frame([], 1, 0), 2048)).toBe(1);
  });

  it('on the street the right stick zooms: one level a push, up is closer', () => {
    const r = new InputRouter(), zooms = (scroll: number, c: Partial<InputCtx> = {}) => route(r, { ...frame(), scroll }, c).filter((x) => x.t === 'zoom');
    expect(zooms(-0.8, { pad: true })).toEqual([{ t: 'zoom', step: 1 }]);
    expect(zooms(-1, { pad: true })).toEqual([]);
    zooms(0); expect(zooms(1)).toEqual([{ t: 'zoom', step: -1 }]);
    // Held from a menu into the street: nothing.
    zooms(0); expect(zooms(1, { logOpen: true })).toEqual([]); expect(zooms(1)).toEqual([]);
    zooms(0); expect(zooms(1, { inRun: false, screen: 'title' })).toEqual([]);
  });

  it('the right stick scrolls whatever menu is open, and not on the street', () => {
    const push = (c: Partial<InputCtx>) => route(new InputRouter(), { ...frame(), scroll: 0.8 }, c).filter((x) => x.t === 'scroll');
    const want = [{ t: 'scroll', y: 0.8 }];
    expect(push({})).toEqual([]);
    expect(push({ logOpen: true, ringActive: true })).toEqual(want);
    expect(push({ settingsOpen: true, ringActive: true })).toEqual(want);
    expect(push({ inRun: false, screen: 'slots', ringActive: true })).toEqual(want);
    expect(push({ pad: true, jokersOpen: true, ringActive: true })).toEqual(want);
    // It is the controller too: its glyphs come up, and the mouse doesn't take over while it's held.
    expect([...new InputRouter().frame({ ...frame(), scroll: -1 }, 0, street)]).toContainEqual({ t: 'mode', note: { kind: 'pad', fresh: true } });
  });

  it('a press counts once: held, it gives nothing more', () => {
    const r = new InputRouter();
    expect(route(r, frame(['a']))).toEqual([{ t: 'act' }]);
    expect(route(r, frame(['a']), {}, 1016)).toEqual([]);
  });

  it('a held direction repeats after repeatMs, then every repeatEveryMs', () => {
    const r = new InputRouter(), c = { mapOpen: true, ringActive: true };
    const moves = (now: number) => route(r, frame(['right']), c, now).filter((x) => x.t === 'ringMove').length;
    expect(moves(1000)).toBe(1);
    expect(moves(1000 + STEER.repeatMs - 1)).toBe(0);
    expect(moves(1000 + STEER.repeatMs)).toBe(1);
    expect(moves(1000 + STEER.repeatMs + STEER.repeatEveryMs - 1)).toBe(0);
    expect(moves(1000 + STEER.repeatMs + STEER.repeatEveryMs)).toBe(1);
  });

  it('the stick walks with nothing open, and halts once on release', () => {
    const r = new InputRouter();
    expect(route(r, frame([], 0.3, 0))).toEqual([{ t: 'walk', x: 0.3, y: 0 }]);
    expect(route(r, frame())).toEqual([{ t: 'halt' }]);
    expect(route(r, frame())).toEqual([]);
    expect(route(r, frame([], 0.3, 0), { mapOpen: true, ringActive: true }).filter((x) => x.t === 'walk')).toEqual([]);
  });

  it('a held edge push closes the overlay after EDGE_CLOSE_MS; letting go clears it', () => {
    const r = new InputRouter(), push = { dir: 'left' as const, since: 0 };
    const all = (down: PadBtn[], now: number) => [...r.frame(frame(down), now, { ...street, logOpen: true, edgePush: push })].map((x) => x.t);
    expect(all(['left'], EDGE_CLOSE_MS - 1)).not.toContain('closeAtEdge');
    expect(all(['left'], EDGE_CLOSE_MS)).toContain('closeAtEdge');
    expect(all([], EDGE_CLOSE_MS + 20)).toContain('edge');
  });

  it('the control mode hears fresh presses and the stick pushed out', () => {
    const r = new InputRouter(), modes = (f: PadFrame) => [...r.frame(f, 0, street)].filter((x) => x.t === 'mode');
    expect(modes(frame(['a']))).toEqual([{ t: 'mode', note: { kind: 'pad', fresh: true } }]);
    expect(modes(frame(['a']))).toEqual([{ t: 'mode', note: { kind: 'pad', fresh: false } }]);
    expect(modes(frame())).toEqual([]);
    expect(modes({ ...frame([], 0.9, 0), from: 'keys' })).toEqual([{ t: 'mode', note: { kind: 'key', fresh: true } }]);
  });

  it('edge closing covers in-run overlays, never settings or cover screens', () => {
    expect(edgeClosable({ ...street, mapOpen: true })).toBe(true);
    expect(edgeClosable({ ...street, tip: true })).toBe(true);
    expect(edgeClosable(street)).toBe(false);
    expect(edgeClosable({ ...street, mapOpen: true, settingsOpen: true })).toBe(false);
    expect(edgeClosable({ ...street, mapOpen: true, screen: 'result' })).toBe(false);
  });

  it('no pad: the name clears once', () => {
    const r = new InputRouter();
    expect([...r.none({ ...street, padName: 'Pad' })]).toEqual([{ t: 'padName', name: null }]);
    expect([...r.none({ ...street, padName: null })]).toEqual([]);
  });

  describe('the cursor on the map', () => {
    const aim = { pad: true, mapOpen: true, ringActive: true, aiming: true };
    it('the stick moves it and nothing else: not the ring, not the map', () => {
      expect(route(new InputRouter(), frame([], 0.9, -0.3), aim)).toEqual([{ t: 'aimMove', x: 0.9, y: -0.3 }]);
      expect(edgeClosable({ ...street, ...aim })).toBe(false);
    });
    it('the d-pad moves it slower', () => {
      expect(once(['up'], aim)).toEqual([{ t: 'aimMove', x: 0, y: -AIM_DPAD }]);
      expect(once(['right', 'down'], aim)).toEqual([{ t: 'aimMove', x: AIM_DPAD, y: AIM_DPAD }]);
    });
    it('Ⓐ sets the waypoint, Ⓑ goes back', () => {
      expect(once(['a'], aim)).toEqual([{ t: 'aimSet' }]);
      expect(once(['b'], aim)).toEqual([{ t: 'back' }]);
      expect(once(['lb'], aim)).toEqual([{ t: 'back' }]);
    });
    it('the Ⓐ that opened it, still held, does not set it', () => {
      const r = new InputRouter();
      expect(route(r, frame(['a']), { ...aim, aiming: false }, 1000)).toEqual([{ t: 'ringSync' }, { t: 'ringDown' }]);
      expect(route(r, frame(['a']), aim, 1016)).toEqual([]);
    });
    it('a stick still pushed when it goes leaves the ring where it is until let go', () => {
      const r = new InputRouter(), off = { ...aim, aiming: false };
      route(r, frame([], 1, 0), aim, 1000);
      for (let ms = 1016; ms < 3000; ms += 100) expect(route(r, frame([], 1, 0), off, ms)).toEqual([{ t: 'ringSync' }]);
      route(r, frame(), off, 3000);
      expect(route(r, frame([], 1, 0), off, 3016)).toContainEqual(expect.objectContaining({ t: 'ringMove', dir: 'right' }));
    });
  });
});
