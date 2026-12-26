// The leaderboard as the game sees it (decision 170): every finished run goes to the shared boards (today and all time)
// when a backend address is configured (EXPO_PUBLIC_BOARD_URL, see backend/leaderboard). There is no board kept on the
// device: offline, the run simply is not posted. No React Native here; the network call is passed in, so this runs
// under the unit tests.
import type { Store } from './game';

/** The rules version the boards are for: raise it after a balance change and they start fresh. */
export const BOARD_V = 1;
export const BOARD_URL: string = process.env.EXPO_PUBLIC_BOARD_URL ?? '';
const PID = 'survive.pid';

export type BoardEntry = { name: string; score: number; level: number; days: number; shards: number; won: boolean; close: number; grade: string | null; seed: number };
export type BoardRow = { rank: number; name: string; score: number; level: number; days: number; won: boolean; close: number; grade: string | null; you?: boolean };
export type BoardKind = 'day' | 'all';
export type Net = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
/** How the last run stands on the shared boards; `best` once the backend says it is the player's best run yet. */
export type Standing = { entry: BoardEntry; best: boolean; online: 'off' | 'sending' | 'failed' | { day: number; all: number } };

const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); });

export class Board {
  constructor(private store: Store, private url = BOARD_URL, private net: Net | null = typeof fetch === 'function' ? (((u, i) => fetch(u, i)) as Net) : null) {}
  get online() { return !!this.url && !!this.net; }
  /** A random id for this install: lets the shared board show a player once. Never an account. */
  player(): string {
    let id = this.store.get(PID);
    if (!id) { id = uuid(); this.store.set(PID, id); }
    return id;
  }
  /** Post a finished run to the shared boards; `onChange` fires when the backend has answered. Never throws. */
  record(entry: BoardEntry, onChange: () => void = () => {}): Standing {
    const st: Standing = { entry, best: false, online: this.online ? 'sending' : 'off' };
    if (!this.online) return st;
    Promise.resolve()
      .then(() => this.net!(`${this.url}/scores`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...entry, player: this.player(), v: BOARD_V }) }))
      .then(async (r) => {
        const j = (await r.json()) as { rank?: { day: number; all: number }; best?: number };
        st.online = r.ok && j.rank ? j.rank : 'failed';
        st.best = r.ok && !!j.rank && typeof j.best === 'number' && entry.score > 0 && entry.score >= j.best;
      })
      .catch(() => { st.online = 'failed'; })
      .then(onChange);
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
