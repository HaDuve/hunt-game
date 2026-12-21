import { describe, expect, it } from 'vitest';
import { BusyQueue } from '../src/game/busy';

/** A tiny world: flags for live states and screens that the queue opens. */
function world() {
  const f = { chase: false, chat: false, menu: false, lvl: false, day: false, lvlWant: false, dayWant: false };
  const opened: string[] = [];
  const b = new BusyQueue();
  b.register({ kind: 'chase', active: () => f.chase, calmMs: 1000 });
  b.register({ kind: 'chat', active: () => f.chat, calmMs: 1000, yieldsTo: ['chase'] });
  b.register({ kind: 'menu', active: () => f.menu, calmMs: 300 });
  b.register({ kind: 'levelup', active: () => f.lvl, want: () => f.lvlWant, open: () => { f.lvl = true; f.lvlWant = false; opened.push('levelup'); }, priority: 10 });
  b.register({ kind: 'newday', active: () => f.day, want: () => f.dayWant, open: () => { f.day = true; f.dayWant = false; opened.push('newday'); }, priority: 0 });
  return { f, b, opened };
}

describe('busy states take turns', () => {
  it('a waiting screen holds through a chat and its calm beat, then opens', () => {
    const { f, b, opened } = world();
    f.chat = true; f.lvlWant = true;
    expect(b.pump(0, true)).toBeNull();
    expect(b.current()).toBe('chat');
    f.chat = false;
    expect(b.pump(500, true)).toBeNull();
    expect(b.pump(1100, true)).toBe('levelup');
    expect(opened).toEqual(['levelup']);
  });

  it('screens never stack: the second waits for the first to close', () => {
    const { f, b, opened } = world();
    f.lvlWant = true; f.dayWant = true;
    expect(b.waiting()).toEqual([]);
    b.pump(0, true);
    expect(opened).toEqual(['newday']); // lower priority goes first
    b.pump(100, true);
    expect(opened).toEqual(['newday']);
    f.day = false;
    expect(b.pump(200, true)).toBe('levelup');
  });

  it('a pause menu holds a screen until it closes, plus a short beat', () => {
    const { f, b } = world();
    f.menu = true; f.lvlWant = true;
    expect(b.pump(0, true)).toBeNull();
    f.menu = false;
    expect(b.pump(100, true)).toBeNull();
    expect(b.pump(400, true)).toBe('levelup');
  });

  it('nothing opens while the stage is taken (a tip, a cut-scene)', () => {
    const { f, b } = world();
    f.lvlWant = true;
    expect(b.pump(0, false)).toBeNull();
    expect(b.pump(10, true)).toBe('levelup');
  });

  it('ties go to whoever waited longest', () => {
    const b = new BusyQueue(), w = { a: false, b: false }, opened: string[] = [];
    b.register({ kind: 'a', active: () => false, want: () => w.a, open: () => { w.a = false; opened.push('a'); } });
    b.register({ kind: 'b', active: () => false, want: () => w.b, open: () => { w.b = false; opened.push('b'); } });
    w.b = true; b.track(0);
    w.a = true; b.track(10);
    expect(b.waiting()).toEqual(['b', 'a']);
  });

  it('a chat cannot start mid-chase', () => {
    const { f, b } = world();
    expect(b.blocker('chat')).toBeNull();
    f.chase = true;
    expect(b.blocker('chat')).toBe('chase');
  });

  it('register replaces a kind and returns an unregister', () => {
    const b = new BusyQueue();
    const off = b.register({ kind: 'x', active: () => true });
    b.register({ kind: 'x', active: () => false });
    expect(b.current()).toBeNull();
    off();
    expect(b.activeKinds()).toEqual([]);
  });
});
