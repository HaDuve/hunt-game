// The controller and keyboard routing table (src/game/inputRouter.ts): one frame plus what is on screen → commands.
import { describe, expect, it } from 'vitest';
import { EDGE_CLOSE_MS, InputRouter, STEER, edgeClosable, menuStep, type Command, type InputCtx, type PadBtn, type PadFrame } from '../src/game/inputRouter';

const street: InputCtx = {
  padName: 'Pad', padLit: null, padUsed: true, letters: false, letterPage: 0, screen: 'none', settingsOpen: false, controlsOpen: false, levelUp: false, jokersOpen: false,
  mapOpen: false, logOpen: false, overview: false, tip: false, inRun: true, travel: false, menuOpen: false, talkMenu: false,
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
    ['Ⓨ opens everything in reach', ['y'], {}, [{ t: 'more' }]],
    ['▲ toggles the map', ['up'], {}, [{ t: 'toggleMap' }]],
    ['▼ toggles the log', ['down'], {}, [{ t: 'toggleLog' }]],
    ['Start pauses', ['start'], {}, [{ t: 'pause' }]],
    ['View opens settings', ['select'], {}, [{ t: 'openSettings' }]],
    ['bumpers change speed', ['rb'], {}, [{ t: 'speed', step: 1 }]],
    ['bumpers step talk cards in a talk', ['lb'], { menuOpen: true, talkMenu: true }, [{ t: 'talkCard', step: -1 }]],
    ['Ⓑ in a menu closes it', ['b'], { menuOpen: true }, [{ t: 'closeMenu' }]],
    ['▲ in a menu moves the highlight and checks the edge', ['up'], { menuOpen: true }, [{ t: 'menuMove', dir: 'up' }, { t: 'menuEdge', dir: 'up' }]],
    ['an overlay with no focus ring yet waits', ['a'], { tip: true }, []],
    ['Ⓑ on a cover screen backs out', ['b'], { inRun: false, screen: 'title', ringActive: true }, [{ t: 'ringSync' }, { t: 'back' }]],
    ['View in settings closes them', ['select'], { settingsOpen: true, ringActive: true }, [{ t: 'ringSync' }, { t: 'closeSettings' }]],
    ['Ⓐ on the ring presses it', ['a'], { screen: 'title', inRun: false, ringActive: true }, [{ t: 'ringSync' }, { t: 'ringDown' }]],
    ['Ⓨ closes the map', ['y'], { mapOpen: true, ringActive: true }, [{ t: 'ringSync' }, { t: 'closeMapLog' }]],
    ['nothing outside a run without a ring', ['a'], { inRun: false, screen: 'title' }, []],
  ])('%s', (_, down, c, want) => {
    expect(once(down, c)).toEqual(want);
  });

  it.each<[string, PadBtn[], Partial<InputCtx>, Command[]]>([
    ['Ⓐ uses the nearest', ['a'], {}, [{ t: 'letter', i: 0 }]],
    ['Ⓨ uses the fourth', ['y'], {}, [{ t: 'letter', i: 3 }]],
    ['the left trigger moves on four', ['lt', 'b'], { letterPage: 1 }, [{ t: 'letter', i: 5 }]],
    ['a menu choice has a letter too', ['b'], { menuOpen: true }, [{ t: 'letter', i: 1 }]],
    ['LB stops', ['lb'], {}, [{ t: 'stop' }]],
    ['LB closes a menu', ['lb'], { menuOpen: true }, [{ t: 'closeMenu' }]],
    ['RB opens the hacks', ['rb'], {}, [{ t: 'openJokers' }]],
    ['a letter runs a hack', ['x'], { jokersOpen: true, ringActive: true }, [{ t: 'letter', i: 2 }]],
    ['LB closes the hacks', ['lb'], { jokersOpen: true, ringActive: true }, [{ t: 'closeJokers' }]],
    ['▶ is faster', ['right'], {}, [{ t: 'speed', step: 1 }]],
    ['◀ steps the talk cards', ['left'], { menuOpen: true, talkMenu: true }, [{ t: 'talkCard', step: -1 }]],
    ['Ⓑ still backs out of the map', ['b'], { mapOpen: true, ringActive: true }, [{ t: 'ringSync' }, { t: 'back' }]],
    ['LB backs out of the map', ['lb'], { mapOpen: true, ringActive: true }, [{ t: 'ringSync' }, { t: 'back' }]],
    ['Ⓐ on a cover screen presses the ring', ['a'], { inRun: false, screen: 'title', ringActive: true }, [{ t: 'ringSync' }, { t: 'ringDown' }]],
  ])('controller letters: %s', (_, down, c, want) => {
    expect(once(down, { letters: true, ...c })).toEqual(want);
  });

  it('controller letters: the left trigger tells the game which four, with the right one a third four in a menu', () => {
    const page = (down: PadBtn[], c: Partial<InputCtx> = {}) => once(down, { letters: true, ...c }).filter((x) => x.t === 'letterPage');
    expect(page(['lt'])).toEqual([{ t: 'letterPage', page: 1 }]);
    expect(page(['lt', 'run'])).toEqual([{ t: 'letterPage', page: 1 }]);
    expect(page(['lt', 'run'], { menuOpen: true })).toEqual([{ t: 'letterPage', page: 2 }]);
    expect(page([], { letterPage: 1 })).toEqual([{ t: 'letterPage', page: 0 }]);
  });

  it('controller letters: a menu holds you while the stick stays pushed; a fresh push leaves it', () => {
    const r = new InputRouter(), L = { letters: true };
    expect(route(r, frame([], 0.9, 0), L)).toEqual([{ t: 'walk', x: 0.9, y: 0 }]);
    expect(route(r, frame([], 0.9, 0), { ...L, menuOpen: true })).toEqual([{ t: 'halt' }]);
    expect(route(r, frame([], 0.9, 0), { ...L, menuOpen: true })).toEqual([]);
    expect(route(r, frame(), { ...L, menuOpen: true })).toEqual([]);
    expect(route(r, frame([], 0.9, 0), { ...L, menuOpen: true })).toEqual([{ t: 'closeMenu' }]);
  });

  it('a press counts once: held, it gives nothing more', () => {
    const r = new InputRouter();
    expect(route(r, frame(['a']))).toEqual([{ t: 'act' }]);
    expect(route(r, frame(['a']), {}, 1016)).toEqual([]);
  });

  it('a held direction repeats after repeatMs, then every repeatEveryMs', () => {
    const r = new InputRouter(), c = { menuOpen: true };
    const moves = (now: number) => route(r, frame(['right']), c, now).filter((x) => x.t === 'menuMove').length;
    expect(moves(1000)).toBe(1);
    expect(moves(1000 + STEER.repeatMs - 1)).toBe(0);
    expect(moves(1000 + STEER.repeatMs)).toBe(1);
    expect(moves(1000 + STEER.repeatMs + STEER.repeatEveryMs - 1)).toBe(0);
    expect(moves(1000 + STEER.repeatMs + STEER.repeatEveryMs)).toBe(1);
  });

  it('the stick walks with no menu up, and halts once on release', () => {
    const r = new InputRouter();
    expect(route(r, frame([], 0.3, 0))).toEqual([{ t: 'walk', x: 0.3, y: 0 }]);
    expect(route(r, frame())).toEqual([{ t: 'halt' }]);
    expect(route(r, frame())).toEqual([]);
    expect(route(r, frame([], 0.3, 0), { menuOpen: true })).toEqual([]);
  });

  it('a held edge push closes the menu after EDGE_CLOSE_MS; letting go clears it', () => {
    const r = new InputRouter(), push = { dir: 'left' as const, since: 0 };
    const all = (down: PadBtn[], now: number) => [...r.frame(frame(down), now, { ...street, menuOpen: true, edgePush: push })].map((x) => x.t);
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

  it('edge closing covers in-run menus and overlays, never settings or cover screens', () => {
    expect(edgeClosable({ ...street, menuOpen: true })).toBe(true);
    expect(edgeClosable({ ...street, tip: true })).toBe(true);
    expect(edgeClosable(street)).toBe(false);
    expect(edgeClosable({ ...street, menuOpen: true, settingsOpen: true })).toBe(false);
    expect(edgeClosable({ ...street, menuOpen: true, screen: 'result' })).toBe(false);
  });

  it('menu steps follow the 3-wide grid, and the thumb menu is mirrored', () => {
    expect(menuStep(5, 0, false, 'right')).toBe(1);
    expect(menuStep(5, 2, false, 'right')).toBeNull();
    expect(menuStep(5, 0, false, 'down')).toBe(3);
    expect(menuStep(5, 0, true, 'left')).toBe(1);
    expect(menuStep(5, 0, true, 'up')).toBe(3);
    expect(menuStep(0, 0, false, 'up')).toBeNull();
  });

  it('no pad: the name clears once', () => {
    const r = new InputRouter();
    expect([...r.none({ ...street, padName: 'Pad' })]).toEqual([{ t: 'padName', name: null }]);
    expect([...r.none({ ...street, padName: null })]).toEqual([]);
  });
});
