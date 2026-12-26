// The leaderboard (decision 170): shared boards only, no board kept on the device, and never a crash offline.
import { describe, expect, it } from 'vitest';
import { Game, Store, type Clock } from '../src/game/game';
import { Board, type Net } from '../src/game/board';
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
    expect(JSON.parse(posted!)).toMatchObject({ score: 500, v: 1 });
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

describe('the board sheet', () => {
  it('opens on Today; offline it shows an empty state, and there is no device tab', async () => {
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
});
