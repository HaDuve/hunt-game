// Plays bot runs on every core and remembers them: a run is decided by the sim's code, the knobs and the seed, so one
// that was played before is read back from node_modules/.cache/balance instead of played again.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { build } from 'esbuild';
import type { RunStats } from '../src/survival/bot';
import type { Pair } from '../src/survival/padHand';
import type { StreetRun } from '../src/survival/streetBot';
import { KNOBS, type ChaseTask, type DaysTask, type Levels, type LevelsTask, type RunTask, type StreetTask, type Task } from './simTasks';

const ROOT = resolve(import.meta.dirname, '..'), CACHE = join(ROOT, 'node_modules/.cache/balance');
export type Run = Omit<RunStats, 'log'>;
export type DayPlay = { alive: boolean; used: boolean };
type Job = { task: Task; done: (result: unknown) => void; fail: (e: unknown) => void };

const knobsFromEnv = () => Object.fromEntries(Object.keys(KNOBS).filter((k) => process.env[k]).map((k) => [k, JSON.parse(process.env[k]!)]));

/** The source tree of a commit, unpacked beside the cache, with today's worker so both sides are measured alike. */
function checkout(ref: string): string {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 1 << 30 });
  const sha = git('rev-parse', '--verify', `${ref}^{commit}`).toString().trim(), dir = join(CACHE, 'src', sha);
  if (!existsSync(join(dir, 'src'))) {
    mkdirSync(dir, { recursive: true });
    execFileSync('tar', ['-x', '-C', dir], { input: git('archive', sha, 'src') });
  }
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  for (const f of ['simWorker.ts', 'simTasks.ts']) copyFileSync(join(ROOT, 'scripts', f), join(dir, 'scripts', f));
  return dir;
}

/** One version of the sim, ready to play. */
export class SimPool {
  private readonly idle: Worker[] = [];
  private readonly workers: Worker[] = [];
  private readonly jobs: Job[] = [];
  private closed = false;
  played = 0;
  reused = 0;
  private constructor(private readonly bundle: string, private readonly store: string, private readonly known: Map<string, unknown>, private readonly knobs: object, private readonly size: number) {}

  /** `ref`: a commit to measure instead of the files as they are now. Knobs only ever change the files as they are now. */
  static async open({ ref, size = availableParallelism(), worker = 'simWorker.ts' }: { ref?: string; size?: number; worker?: 'simWorker.ts' | 'streetWorker.ts' | 'chaseWorker.ts' } = {}): Promise<SimPool> {
    const dir = ref ? checkout(ref) : ROOT, knobs = ref ? {} : knobsFromEnv();
    const out = await build({
      absWorkingDir: dir, entryPoints: [`scripts/${worker}`], bundle: true, write: false, format: 'esm', platform: 'node', target: 'node20', legalComments: 'none', logLevel: 'error',
    });
    const code = out.outputFiles[0].text, key = createHash('sha256').update(code).update(JSON.stringify(knobs)).digest('hex').slice(0, 20);
    mkdirSync(CACHE, { recursive: true });
    const bundle = join(CACHE, `${key}.mjs`), store = join(CACHE, `${key}.jsonl`), known = new Map<string, unknown>();
    if (process.env.FRESH) rmSync(store, { force: true });
    writeFileSync(bundle, code);
    // A line cut short by a stopped measurement is played again.
    if (existsSync(store)) for (const line of readFileSync(store, 'utf8').split('\n')) try { const [task, result] = JSON.parse(line); known.set(task, result); } catch { /* cut short */ }
    if (known.size) appendFileSync(store, '\n');
    return new SimPool(bundle, store, known, knobs, size);
  }

  run(task: RunTask): Promise<Run>;
  run(task: DaysTask): Promise<(DayPlay[] | null)[]>;
  run(task: LevelsTask): Promise<Levels>;
  run(task: StreetTask): Promise<StreetRun>;
  run(task: ChaseTask): Promise<Pair>;
  run(task: Task): Promise<unknown> {
    const key = JSON.stringify(task);
    if (this.known.has(key)) { this.reused++; return Promise.resolve(this.known.get(key)); }
    const p = new Promise<unknown>((done, fail) => this.jobs.push({ task, done, fail })).then((result) => {
      this.played++;
      this.known.set(key, result);
      appendFileSync(this.store, JSON.stringify([key, result]) + '\n');
      return result;
    });
    this.feed();
    return p;
  }
  /** Stop, dropping whatever is still being played. */
  close() { this.closed = true; this.jobs.length = 0; for (const w of this.workers) void w.terminate(); }

  private feed() {
    while (!this.closed && this.jobs.length) {
      const w = this.idle.pop() ?? (this.workers.length < this.size ? this.start() : null);
      if (!w) return;
      const job = this.jobs.shift()!;
      const settle = () => { w.off('message', onResult); w.off('error', onError); };
      const onResult = (result: unknown) => { settle(); this.idle.push(w); job.done(result); this.feed(); };
      const onError = (e: unknown) => { settle(); job.fail(e); };
      w.on('message', onResult);
      w.on('error', onError);
      w.postMessage(job.task);
    }
  }
  private start(): Worker {
    const w = new Worker(this.bundle, { workerData: { knobs: this.knobs } });
    this.workers.push(w);
    return w;
  }
}

/** Results in the order of `tasks`, playing a few ahead. The order matters when you stop early: taking runs as they finish
 *  would favour the short ones, which are the ones the bot lost. */
export async function* inOrder<T extends Task, R>(tasks: T[], play: (task: T) => Promise<R>, ahead = 4 * availableParallelism()): AsyncGenerator<R> {
  const going: Promise<R>[] = [];
  let next = 0;
  for (let i = 0; i < tasks.length; i++) {
    while (next < tasks.length && next < i + ahead) { const p = play(tasks[next++]); p.catch(() => {}); going.push(p); }
    yield await going[i];
  }
}
