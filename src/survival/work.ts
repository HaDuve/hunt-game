// Long work in small slices, so the picture never stands still while something is being made (decision 358).
// A builder is a generator that yields whenever it can be interrupted; whoever runs it gives it a few milliseconds a frame.

/** A builder: it yields how far it is (0 to 1), or nothing when it only offers a break. */
export type Steps<T = void> = Generator<number | void, T, void>;
/** Run a builder to its end in one go. */
export function drain<T>(steps: Steps<T>): T { for (;;) { const r = steps.next(); if (r.done) return r.value; } }
/** Run every slice of a builder inside `wrap` (a setting it needs that others change in between). */
export function* inside<T>(wrap: <R>(f: () => R) => R, steps: Steps<T>): Steps<T> {
  for (;;) { const r = wrap(() => steps.next()); if (r.done) return r.value; yield r.value; }
}
/** A builder that is one part of a longer one: its 0 to 1 becomes `from` to `to`. */
export function* part<T>(from: number, to: number, steps: Steps<T>): Steps<T> {
  for (;;) { const r = steps.next(); if (r.done) return r.value; yield r.value === undefined ? undefined : from + (to - from) * (r.value as number); }
}

/** One piece of work under way. */
export class Job<T = void> {
  /** How far it is, 0 to 1. It never goes back. */
  k = 0;
  value: T | undefined;
  done = false;
  constructor(readonly key: string, private steps: Steps<T>) {}
  /** Work for about `ms`; at least one slice. True once it is done. */
  run(ms: number): boolean {
    for (const end = performance.now() + ms; !this.done;) {
      const r = this.steps.next();
      if (r.done) { this.done = true; this.k = 1; this.value = r.value; } else if (r.value !== undefined) this.k = Math.max(this.k, Math.min(0.999, r.value as number));
      if (performance.now() >= end) break;
    }
    return this.done;
  }
  finish(): T { while (!this.run(1e9)); return this.value as T; }
}
