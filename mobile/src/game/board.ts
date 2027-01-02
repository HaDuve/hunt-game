// The leaderboard as the game sees it (decision 170): every finished Story-Mode run goes to the shared boards (the last 24 hours and all time)
// when a backend address is configured (EXPO_PUBLIC_BOARD_URL, see backend/leaderboard). There is no board kept on the
// device, only the best run that could not be posted yet: it goes out with the next start or run. No React Native here;
// the network call is passed in, so this runs under the unit tests.
import { badName, neutralName } from '../../../src/survival/badNames';
import type { Store } from './game';

/** The rules version the boards are for: raise it after a balance change and they start fresh. */
export const BOARD_V = 3;
/** Runs of four days, from before Dec 2026: one still under way when the game got shorter goes to its own board. */
export const FOUR_DAYS_V = 1;
/** Runs that asked for three shards, until Jan 2027: one still under way goes to its own board too. */
export const THREE_SHARDS_V = 2;
export const BOARD_URL: string = process.env.EXPO_PUBLIC_BOARD_URL ?? '';
const PID = 'survive.pid', UNSENT = 'survive.unsent', HIDDEN = 'survive.hidden';
/** The backend takes one score per address every 20 seconds (LIMITS.gap there): a waiting run follows a fresh one after this. */
const RESEND_GAP = 25000;

export type BoardEntry = { name: string; score: number; level: number; days: number; shards: number; won: boolean; close: number; grade: string | null; seed: number };
/** `id`: what a name is reported by; a backend from before Jan 2027 sends none. */
export type BoardRow = { id?: number; rank: number; name: string; score: number; level: number; days: number; won: boolean; close: number; grade: string | null; you?: boolean };
export type BoardKind = 'day' | 'all';
export type Net = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string; cache?: 'no-store' }) => Promise<{ ok: boolean; status?: number; json: () => Promise<unknown> }>;
/** How the last run stands on the shared boards; `best` once the backend says it is the player's best run yet. */
export type Standing = { entry: BoardEntry; best: boolean; online: 'off' | 'sending' | 'failed' | 'refused' | { day: number; all: number } };

/** A run as it is posted, with the rules version it was played under. */
type Unsent = BoardEntry & { v: number };
type Answer = 'failed' | 'refused' | { rank: { day: number; all: number }; best?: number };
/** With `a` on the boards, posting `b` would change nothing. */
const covers = (a: Unsent, b: Unsent) => a.v > b.v || (a.v === b.v && a.score >= b.score);

const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); });

export class Board {
  constructor(private store: Store, private url = BOARD_URL, private net: Net | null = typeof fetch === 'function' ? (((u, i) => fetch(u, i)) as Net) : null,
    private wait: (f: () => void, ms: number) => unknown = (f, ms) => setTimeout(f, ms)) {}
  get online() { return !!this.url && !!this.net; }
  /** A random id for this install: lets the shared board show a player once. Never an account. */
  player(): string {
    let id = this.store.get(PID);
    if (!id) { id = uuid(); this.store.set(PID, id); }
    return id;
  }
  /** Post a finished run to the shared boards; `onChange` fires when the backend has answered. Never throws. The run is
   *  kept on the device until the backend has it, so one that can't be posted goes out with the next start or run. */
  record(entry: BoardEntry, onChange: () => void = () => {}, v = BOARD_V): Standing {
    const st: Standing = { entry, best: false, online: this.online ? 'sending' : 'off' };
    if (!this.online) return st;
    const mine: Unsent = { ...entry, v }, was = this.unsent();
    if (!was || !covers(was, mine)) this.keep(mine);
    void this.post(mine).then((a) => {
      st.online = typeof a === 'string' ? a : a.rank;
      // A better run still waiting on the device means this one is not the best, whatever the backend knows so far.
      const left = this.unsent();
      st.best = typeof a !== 'string' && typeof a.best === 'number' && entry.score > 0 && entry.score >= a.best && !(left && left.score > entry.score);
      if (typeof a !== 'string' && left) this.wait(() => { void this.resend(); }, RESEND_GAP);
    }).then(onChange);
    return st;
  }
  /** Send the run that is still waiting on the device. Called at every start. Never throws. */
  async resend(): Promise<void> {
    const e = this.online ? this.unsent() : null;
    if (e) await this.post(e);
  }
  /** The run waiting on the device. Only the best one is kept: the boards show each player's best run and nothing else. */
  private unsent(): Unsent | null {
    try {
      const e = JSON.parse(this.store.get(UNSENT) || 'null') as Unsent | null;
      return e && typeof e.score === 'number' && typeof e.v === 'number' ? e : null;
    } catch { return null; }
  }
  private keep(e: Unsent | null) { this.store.set(UNSENT, e ? JSON.stringify(e) : ''); }
  /** One POST. Once the backend has taken the run, or refused it for good, the device lets go of it. */
  private async post(e: Unsent): Promise<Answer> {
    let a: Answer = 'failed';
    try {
      const r = await this.net!(`${this.url}/scores`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...e, player: this.player() }) });
      // Bad fields or too large: the same run would be refused every time. Anything else (busy, down) is worth another try.
      if (r.status === 400 || r.status === 413) a = 'refused';
      else {
        const j = (await r.json()) as { rank?: { day: number; all: number }; best?: number };
        if (r.ok && j.rank) a = { rank: j.rank, best: j.best };
      }
    } catch { /* offline: it stays on the device */ }
    const left = this.unsent();
    if (left && (a === 'refused' ? JSON.stringify(left) === JSON.stringify(e) : a !== 'failed' && covers(e, left))) this.keep(null);
    return a;
  }
  /** A shared board's top rows, never from the browser's cache (a run posted seconds ago would be missing); null when there is no
   *  backend or it did not answer. */
  async top(kind: 'day' | 'all'): Promise<BoardRow[] | null> {
    if (!this.online) return null;
    try {
      const r = await this.net!(`${this.url}/scores?board=${kind}&v=${BOARD_V}&player=${this.player()}`, { cache: 'no-store' });
      const j = (await r.json()) as { rows?: BoardRow[] };
      return r.ok && Array.isArray(j.rows) ? this.seen(j.rows) : null;
    } catch { return null; }
  }
  // ---------- reported names (decision 378) ----------
  private hidden(): number[] { try { const x = JSON.parse(this.store.get(HIDDEN) || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } }
  /** The rows as this player sees them: a name they reported stays gone here, whatever the backend did with the report. */
  seen(rows: BoardRow[]): BoardRow[] {
    const off = new Set(this.hidden());
    return rows.map((x) => (x.id !== undefined && (off.has(x.id) || badName(x.name)) ? { ...x, name: neutralName(x.id) } : x));
  }
  /** Report the name on a row. It is gone on this device at once, and for everybody as soon as the backend has it. Never throws. */
  async report(id: number): Promise<boolean> {
    this.store.set(HIDDEN, JSON.stringify([...this.hidden().filter((x) => x !== id), id].slice(-200)));
    if (!this.online) return false;
    try { return (await this.net!(`${this.url}/reports`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) })).ok; } catch { return false; }
  }
}
