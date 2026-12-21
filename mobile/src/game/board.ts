// The leaderboard as the game sees it (decision 169): every finished run goes on a board kept on the device, and, when a
// backend address is configured (EXPO_PUBLIC_BOARD_URL, see backend/leaderboard), to the shared boards too. No React
// Native here; the network call is passed in, so this runs under the unit tests.
import type { Store } from './game';

/** The rules version the boards are for: raise it after a balance change and they start fresh. */
export const BOARD_V = 1;
export const BOARD_URL: string = process.env.EXPO_PUBLIC_BOARD_URL ?? '';
export const LOCAL_ROWS = 20;
const KEY = 'survive.board', PID = 'survive.pid';

export type BoardEntry = { name: string; score: number; level: number; days: number; shards: number; won: boolean; close: number; grade: string | null; seed: number };
export type BoardRow = { rank: number; name: string; score: number; level: number; days: number; won: boolean; close: number; grade: string | null; you?: boolean };
export type BoardKind = 'local' | 'day' | 'all';
export type Net = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
/** How the last run stands: on this device at once, on the shared boards once the backend answers. */
export type Standing = { entry: BoardEntry; local: number; best: boolean; online: 'off' | 'sending' | 'failed' | { day: number; all: number } };

const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); });

export class Board {
  constructor(private store: Store, private url = BOARD_URL, private net: Net | null = typeof fetch === 'function' ? (fetch as unknown as Net) : null) {}
  get online() { return !!this.url && !!this.net; }
  /** A random id for this install: lets the shared board show a player once. Never an account. */
  player(): string {
    let id = this.store.get(PID);
    if (!id) { id = uuid(); this.store.set(PID, id); }
    return id;
  }
  local(): BoardEntry[] {
    try { const xs = JSON.parse(this.store.get(KEY) ?? '[]'); return Array.isArray(xs) ? xs.filter((x) => x && typeof x.score === 'number') : []; } catch { return []; }
  }
  localRows(): BoardRow[] {
    return this.local().map((e, i) => ({ rank: i + 1, name: e.name, score: e.score, level: e.level, days: e.days, won: e.won, close: e.close, grade: e.grade }));
  }
  /** Put a finished run on the device's board; `onChange` fires again when the shared board has answered. */
  record(entry: BoardEntry, onChange: () => void = () => {}): Standing {
    const before = this.local(), best = !before.length || entry.score > before[0].score;
    const xs = [...before, entry].sort((a, b) => b.score - a.score).slice(0, LOCAL_ROWS);
    this.store.set(KEY, JSON.stringify(xs));
    const st: Standing = { entry, local: xs.indexOf(entry) + 1 || LOCAL_ROWS + 1, best, online: this.online ? 'sending' : 'off' };
    if (this.online) {
      this.net!(`${this.url}/scores`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...entry, player: this.player(), v: BOARD_V }) })
        .then(async (r) => { const j = (await r.json()) as { rank?: { day: number; all: number } }; st.online = r.ok && j.rank ? j.rank : 'failed'; })
        .catch(() => { st.online = 'failed'; })
        .then(onChange);
    }
    return st;
  }
  /** A shared board's top rows; null when there is no backend or it did not answer. */
  async top(kind: 'day' | 'all'): Promise<BoardRow[] | null> {
    if (!this.online) return null;
    try {
      const r = await this.net!(`${this.url}/scores?board=${kind}&v=${BOARD_V}&player=${this.player()}`);
      const j = (await r.json()) as { rows?: BoardRow[] };
      return r.ok && Array.isArray(j.rows) ? j.rows : null;
    } catch { return null; }
  }
}
