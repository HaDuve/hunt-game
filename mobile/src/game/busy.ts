/**
 * Busy states take turns (owner QA, Dec 2026: "sleep, chase, chat, level-up and any menu that pauses the game are busy
 * and make each other wait for them to be finished, so the UX isn't cluttered").
 *
 * Two kinds of busy state register here:
 * - **Live** states the street or the player puts you in: a chase, a chat, sleep, a menu that pauses the game. They
 *   start when they start; the queue only knows whether they're on (`active`) and holds everything else until they end.
 *   One may refuse to start while another is on (`yieldsTo`: no chat or sleep mid-chase).
 * - **Turn-takers** the game puts on screen: the level-up, the joker draft, the new-day card. They have something to
 *   show (`want`) and wait for their turn: nothing busy, the calm beat after the last state passed, and nothing waiting
 *   ahead of them (lower `priority` first, then whoever waited longest). Then `open` puts them up.
 *
 * Adding one: `busy.register({ kind: 'newday', active: () => !!card, want: () => pending, open: (now) => show(now), priority: 0 })`.
 * The controller calls `pump(now, stageFree)` once a frame.
 */
export type BusyKind = 'chase' | 'chat' | 'sleep' | 'menu' | 'levelup' | 'draft' | (string & {});

export type BusyState = {
  kind: BusyKind;
  /** On screen or under way right now: every turn-taker waits for it to end. */
  active: () => boolean;
  /** After it ends, turn-takers hold this much longer (ms), so the next one doesn't slam in on its last beat. */
  calmMs?: number;
  /** Turn-takers: something is waiting to be shown. */
  want?: () => boolean;
  /** Turn-takers: show it (it should be `active` from now on). */
  open?: (now: number) => void;
  /** Turn-takers: lower goes first when several wait. Default 50. */
  priority?: number;
  /** Live states the player starts: these must not be on for this one to start. */
  yieldsTo?: BusyKind[];
};

type Entry = BusyState & { order: number; lastActive: number; waitSince: number | null };

export class BusyQueue {
  private states: Entry[] = [];
  private seq = 0;

  /** Adds a busy state (a second one of the same kind replaces the first). Returns a function that removes it. */
  register(st: BusyState): () => void {
    this.states = this.states.filter((e) => e.kind !== st.kind);
    const e: Entry = { ...st, order: this.seq++, lastActive: -1e9, waitSince: null };
    this.states.push(e);
    return () => { this.states = this.states.filter((x) => x !== e); };
  }

  /** Every busy state on right now, in the order they registered. */
  activeKinds(): BusyKind[] { return this.states.filter((e) => e.active()).map((e) => e.kind); }
  /** The busy state on right now (the first registered when several are), or null. */
  current(): BusyKind | null { return this.states.find((e) => e.active())?.kind ?? null; }
  is(kind: BusyKind): boolean { return !!this.states.find((e) => e.kind === kind)?.active(); }

  /** What stops `kind` from starting now: the first of its `yieldsTo` that is on, or null. */
  blocker(kind: BusyKind): BusyKind | null {
    const st = this.states.find((e) => e.kind === kind);
    return st?.yieldsTo?.find((k) => this.is(k)) ?? null;
  }

  /** Notes which states are on and which turn-takers wait. Call once a frame (pump does). */
  track(now: number) {
    for (const e of this.states) {
      if (e.active()) e.lastActive = now;
      const w = !!e.want?.() && !e.active();
      e.waitSince = w ? e.waitSince ?? now : null;
    }
  }

  /** Nothing busy and every calm beat has passed. */
  free(now: number): boolean {
    return this.states.every((e) => !e.active() && now - e.lastActive >= (e.calmMs ?? 0));
  }

  /** The turn-takers waiting, in the order they'll go. */
  waiting(): BusyKind[] {
    return this.states.filter((e) => e.waitSince !== null && e.open)
      .sort((a, b) => (a.priority ?? 50) - (b.priority ?? 50) || a.waitSince! - b.waitSince! || a.order - b.order)
      .map((e) => e.kind);
  }

  /** Whose turn it is now: the first waiting turn-taker once the street is free, else null. */
  next(now: number): BusyKind | null { return this.free(now) ? this.waiting()[0] ?? null : null; }

  /** Once a frame: tracks, then opens the next turn-taker if `stageFree` (the screen has room: in a run, no cut-scene,
   *  no tip). Returns what it opened, or null. */
  pump(now: number, stageFree: boolean): BusyKind | null {
    this.track(now);
    if (!stageFree) return null;
    const k = this.next(now);
    if (!k) return null;
    const e = this.states.find((x) => x.kind === k)!;
    e.waitSince = null;
    e.open!(now);
    e.lastActive = now;
    return k;
  }
}
