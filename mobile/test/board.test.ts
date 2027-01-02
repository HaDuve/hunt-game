// The leaderboard (decision 170): shared boards only, no board kept on the device, and never a crash offline.
import { describe, expect, it } from 'vitest';
import { Game, Store, type Clock } from '../src/game/game';
import { BOARD_V, Board, FOUR_DAYS_V, THREE_SHARDS_V, type Net } from '../src/game/board';
import { LIMITS, parseEntry } from '../../backend/leaderboard/src/board';
import { badName } from '../../src/survival/badNames';
import { ALIASES } from '../../src/survival/meta';
import { setAudioPlatform } from '../../src/survival/audio';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });

const memStore = (): Store & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
const e = (score: number) => ({ name: 'Rook', score, level: 3, days: 2, shards: 1, won: false, close: 2, grade: 'A', seed: 1 });
const flush = () => new Promise((r) => setTimeout(r, 0));
const answer = (ok: boolean, body: unknown): Net => async () => ({ ok, json: async () => body });
const clock: Clock = { now: () => 1000, seed: () => 424242, setTimeout: () => 0 };

describe('the shared leaderboard', () => {
  it('offline: nothing is kept on the device, nothing is posted, nothing throws', async () => {
    const st = memStore(), b = new Board(st, '', null);
    expect(b.online).toBe(false);
    const s = b.record(e(500));
    expect(s).toMatchObject({ best: false, online: 'off' });
    expect([...st.m.keys()]).toEqual([]);
    expect(await b.top('day')).toBeNull();
    expect('localRows' in b).toBe(false);
  });
  it('posts a run and takes its ranks and best from the backend', async () => {
    let posted: string | undefined;
    const net: Net = async (_u, i) => { posted = i?.body; return { ok: true, json: async () => ({ rank: { day: 2, all: 7 }, best: 500 }) }; };
    let changed = 0;
    const s = new Board(memStore(), 'https://b.test', net).record(e(500), () => changed++);
    expect(s.online).toBe('sending');
    await flush(); await flush();
    expect(s.online).toEqual({ day: 2, all: 7 });
    expect(s.best).toBe(true);
    expect(changed).toBe(1);
    expect(JSON.parse(posted!)).toMatchObject({ score: 500, v: BOARD_V });
  });
  it('a run under the player\'s best is not a new best', async () => {
    const s = new Board(memStore(), 'https://b.test', answer(true, { rank: { day: 4, all: 9 }, best: 900 })).record(e(500));
    await flush(); await flush();
    expect(s.best).toBe(false);
  });
  it('a score of 0 is never a new best, even as the first run', async () => {
    const s = new Board(memStore(), 'https://b.test', answer(true, { rank: { day: 1, all: 1 }, best: 0 })).record(e(0));
    await flush(); await flush();
    expect(s.best).toBe(false);
  });
  it('a backend that fails, throws or answers junk marks the run unposted, never crashes', async () => {
    for (const net of [answer(false, {}), answer(true, 'junk'), (async () => { throw new Error('offline'); }) as Net, (() => { throw new TypeError('Illegal invocation'); }) as Net]) {
      const b = new Board(memStore(), 'https://b.test', net);
      const s = b.record(e(500));
      await flush(); await flush();
      expect(s.online).toBe('failed');
      expect(await b.top('all')).toBeNull();
    }
  });
  it('the default network call keeps fetch bound (web throws "Illegal invocation" otherwise)', async () => {
    const real = globalThis.fetch;
    globalThis.fetch = function (this: unknown) { if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation'); return Promise.resolve({ ok: true, json: async () => ({ rows: [{ rank: 1, name: 'Vex', score: 9, level: 2, days: 1, won: false, close: 0, grade: null }] }) }); } as never;
    try { expect(await new Board(memStore(), 'https://b.test').top('day')).toHaveLength(1); } finally { globalThis.fetch = real; }
  });
});

describe('a run that could not be posted', () => {
  // A backend that remembers what was posted, behind a switch for "no network".
  const backend = () => {
    const b = { up: true, posts: [] as { score: number }[], status: 0, net: null as unknown as Net };
    b.net = async (_u, i) => {
      if (!b.up) throw new Error('offline');
      if (b.status) return { ok: false, status: b.status, json: async () => ({ error: 'x' }) };
      b.posts.push(JSON.parse(i!.body!));
      return { ok: true, status: 200, json: async () => ({ rank: { day: 1, all: 1 }, best: Math.max(...b.posts.map((p) => p.score)) }) };
    };
    return b;
  };
  const settle = async () => { for (let i = 0; i < 6; i++) await flush(); };

  it('is kept, and the next start posts it once', async () => {
    const st = memStore(), b = backend();
    b.up = false;
    const s = new Board(st, 'https://b.test', b.net).record(e(500));
    await settle();
    expect(s.online).toBe('failed');
    await new Board(st, 'https://b.test', b.net).resend(); // still offline: it stays
    b.up = true;
    await new Board(st, 'https://b.test', b.net).resend();
    expect(b.posts).toHaveLength(1);
    expect(b.posts[0]).toMatchObject({ score: 500, name: 'Rook', v: BOARD_V, player: st.m.get('survive.pid') });
    await new Board(st, 'https://b.test', b.net).resend();
    expect(b.posts).toHaveLength(1);
  });
  it('is on the device before the answer comes, so closing the app mid-send does not lose it', async () => {
    const st = memStore(), b = backend();
    new Board(st, 'https://b.test', () => new Promise(() => {})).record(e(500));
    await new Board(st, 'https://b.test', b.net).resend();
    expect(b.posts.map((p) => p.score)).toEqual([500]);
  });
  it('follows the next run after the backend\'s pause, and that run is not called a new best', async () => {
    const st = memStore(), b = backend(), timers: { f: () => void; ms: number }[] = [];
    const board = new Board(st, 'https://b.test', b.net, (f, ms) => timers.push({ f, ms }));
    b.up = false; board.record(e(900)); await settle();
    b.up = true; const s = board.record(e(500)); await settle();
    expect(s.online).toEqual({ day: 1, all: 1 });
    expect(s.best).toBe(false);
    expect(b.posts.map((p) => p.score)).toEqual([500]);
    expect(timers).toHaveLength(1);
    expect(timers[0].ms).toBeGreaterThan(LIMITS.gap * 1000);
    timers[0].f(); await settle();
    expect(b.posts.map((p) => p.score)).toEqual([500, 900]);
    await board.resend();
    expect(b.posts).toHaveLength(2);
  });
  it('is dropped once a better run is on the board; of several, the best one waits', async () => {
    const st = memStore(), b = backend(), timers: unknown[] = [];
    const board = new Board(st, 'https://b.test', b.net, (f) => timers.push(f));
    b.up = false;
    for (const n of [300, 700, 400]) { board.record(e(n)); await settle(); }
    expect(JSON.parse(st.m.get('survive.unsent')!).score).toBe(700);
    b.up = true; const s = board.record(e(800)); await settle();
    expect(s.best).toBe(true);
    await board.resend();
    expect(b.posts.map((p) => p.score)).toEqual([800]);
    expect(timers).toHaveLength(0);
  });
  it('is tried again when the backend is busy or down, and let go when it refuses the run for good', async () => {
    const st = memStore(), b = backend(), board = new Board(st, 'https://b.test', b.net);
    for (const code of [429, 500]) { b.status = code; const s = board.record(e(500)); await settle(); expect(s.online).toBe('failed'); expect(st.m.get('survive.unsent')).toBeTruthy(); }
    b.status = 400; const s = board.record(e(500)); await settle();
    expect(s.online).toBe('refused');
    expect(st.m.get('survive.unsent')).toBe('');
  });
  it('broken saved data is ignored', async () => {
    const st = memStore(), b = backend();
    for (const junk of ['{', '7', '"x"', '{}']) { st.m.set('survive.unsent', junk); await new Board(st, 'https://b.test', b.net).resend(); }
    expect(b.posts).toHaveLength(0);
  });
});

describe('the board sheet', () => {
  it('opens on the last 24 hours; offline it shows an empty state, and there is no device tab', async () => {
    const g = new Game(memStore(), clock);
    g.board = new Board(memStore(), '', null);
    g.openBoard();
    expect(g.boardOpen!.kind).toBe('day');
    await flush();
    expect(g.boardOpen).toMatchObject({ kind: 'day', rows: null, loading: false });
    g.closeBoard();
    expect(g.boardOpen).toBeNull();
  });
  it('online: shows the shared rows once they load', async () => {
    const g = new Game(memStore(), clock);
    g.board = new Board(memStore(), 'https://b.test', answer(true, { rows: [{ rank: 1, name: 'Vex', score: 9, level: 2, days: 1, won: false, close: 0, grade: null }] }));
    g.openBoard('all');
    expect(g.boardOpen!.loading).toBe(true);
    await flush(); await flush();
    expect(g.boardOpen).toMatchObject({ kind: 'all', loading: false });
    expect(g.boardOpen!.rows!.map((r) => r.name)).toEqual(['Vex']);
  });
  it('the backend takes an escape with one shard after two days; a run begun with three shards or four days goes to the board from before', async () => {
    for (const [days, shards, v] of [[2, 1, BOARD_V], [2, 3, THREE_SHARDS_V], [4, 3, FOUR_DAYS_V]] as const) {
      const g = new Game(memStore(), clock), sent: string[] = [];
      g.board = new Board(memStore(), 'https://b.test', async (_u, i) => { if (i?.body) sent.push(i.body); return { ok: true, json: async () => ({}) }; });
      g.startAs(false); Object.assign(g.s.setup, { days, shards });
      g.s.runner.clues = shards; g.s.result = { kind: 'win' } as never; g.settleRun(); await flush();
      expect(parseEntry(JSON.parse(sent[0]))).toMatchObject({ won: true, days, shards, v });
    }
  });
  it('a Custom Mode run is never posted, whatever its settings', async () => {
    for (const c of [{}, { story: true, hacks: true, mods: true, xp: true, days: 4 }]) {
      const g = new Game(memStore(), clock), sent: string[] = [];
      g.board = new Board(memStore(), 'https://b.test', async (_u, i) => { sent.push(i?.method ?? 'GET'); return { ok: true, json: async () => ({}) }; });
      g.setCustom(c); g.startAs(true); g.s.result = { kind: 'caught', by: 0 } as never; g.settleRun(); await flush();
      expect([g.custom, sent, g.standing]).toEqual([true, [], null]); expect(g.spoils).not.toBeNull();
    }
  });
  it('opened before the run is posted, it loads again once it is, past the browser\'s cache', async () => {
    const g = new Game(memStore(), clock), asked: (string | undefined)[] = [];
    let posted = () => {}, on = false;
    g.board = new Board(memStore(), 'https://b.test', async (_u, i) => {
      if (i?.method === 'POST') { await new Promise<void>((r) => { posted = r; }); on = true; return { ok: true, json: async () => ({ rank: { day: 1, all: 1 }, best: 5 }) }; }
      asked.push(i?.cache);
      return { ok: true, json: async () => ({ rows: on ? [{ rank: 1, name: 'You', score: 5, level: 1, days: 0, won: false, close: 0, grade: null }] : [] }) };
    });
    g.startAs(false); g.s.result = { kind: 'caught', by: 0 } as never; g.settleRun();
    g.openBoard(); await flush(); await flush();
    expect(g.boardOpen!.rows).toEqual([]);
    posted(); for (let i = 0; i < 6; i++) await flush();
    expect(g.boardOpen!.rows!.map((r) => r.name)).toEqual(['You']);
    expect(asked).toEqual(['no-store', 'no-store']);
  });
  it('knows bad names in disguise and leaves harmless ones alone', () => {
    for (const x of ['fuck', 'FuuuCK', 'f.u_c-k', 'Sh1t', 'h1tl3r', 'Hurensohn', 'Wichser 99', 'Nazi', '1488', 'Scheisse']) expect(badName(x), x).toBe(true);
    for (const x of [...ALIASES, 'Scunthorpe', 'Dickens', 'Essex', 'Nigeria', 'therapist', 'Cockpit', 'Jude', 'Rook 88', 'Kassiererin', 'Hacker 1001', 'Zoë', 'Übermut']) expect(badName(x), x).toBe(false);
  });
  it('the flag asks once, then the name is gone here at once and stays gone, whatever the backend answers', async () => {
    const posts: [string, unknown][] = [], st = memStore();
    const row = (id: number, name: string) => ({ id, rank: id, name, score: 9, level: 2, days: 1, won: false, close: 0, grade: null });
    const net: Net = async (u, i) => { if (i?.method === 'POST') { posts.push([u, JSON.parse(i.body!)]); return { ok: false, json: async () => ({}) }; } return { ok: true, json: async () => ({ rows: [row(1, 'Vex'), row(2, 'Mean One')] }) }; };
    const g = new Game(st, clock); g.board = new Board(st, 'https://b.test', net);
    const names = () => g.boardOpen!.rows!.map((r) => r.name);
    g.openBoard(); await flush(); await flush();
    g.reportName(2); expect([names(), posts.length, g.reportAsk]).toEqual([['Vex', 'Mean One'], 0, 2]);
    g.reportName(2); expect([names(), g.reportAsk]).toEqual([['Vex', 'Hacker 1002'], null]);
    expect(posts).toEqual([['https://b.test/reports', { id: 2 }]]);
    g.openBoard('all'); await flush(); await flush();
    expect(names()).toEqual(['Vex', 'Hacker 1002']);
  });
  it('a bad word can\'t be kept as your handle', () => {
    const g = new Game(memStore(), clock), was = g.meta.you.alias;
    g.screen = 'brief'; g.editAlias(); g.typeAlias('fuck');
    expect([g.doneAlias(), g.aliasDraft, g.meta.you.alias]).toEqual([false, 'fuck', was]);
    g.doneAlias(true);
    expect([g.aliasDraft, g.meta.you.alias]).toEqual([null, was]);
  });
});
