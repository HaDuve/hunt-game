// The soundtrack (decisions 89, 199, 326): recorded pieces, all in D minor and at one tempo, on one clock of bars. What happens to
// you picks the piece; the next one always comes in on a beat of the last, so the music turns without ever tripping.
import type { Bed } from './soundSheet';

export type MusicState = 'off' | 'menu' | 'day' | 'dusk' | 'night' | 'tension' | 'chase' | 'hidden' | 'sleep' | 'victory';
/** A chase counts double time (170) on the same beat. */
export const BPM = 85, BEAT = 60 / BPM, BAR = 4 * BEAT, BARS = 8, LOOP = BARS * BAR;
/** What plays in each state, one after the other, a round (eight bars) each. A second piece is the first one played differently, never
 *  another tune: that confused (owner, Dec 2026). */
const PIECES: Record<Exclude<MusicState, 'off'>, Bed[]> = {
  menu: ['menu'], day: ['day', 'dayTwo'], dusk: ['dusk'], night: ['night', 'nightTwo'], tension: ['tension'], chase: ['chase'], hidden: ['hidden'], sleep: ['sleep'], victory: ['win'],
};
/** The same moment by your stars: one piece, and every star brings more players into it. */
const BY_STARS: Partial<Record<MusicState, Bed[]>> = { tension: ['tension', 'tension', 'tension', 'tensionHigh'], chase: ['chase', 'chase1', 'chase2', 'chase3'] };
/** The piece for a state. `wanted`: your stars; `round`: how often eight bars have gone by. */
export function bedFor(state: MusicState, wanted = 0, round = 0): Bed | null {
  if (state === 'off') return null;
  const stars = BY_STARS[state], all = PIECES[state];
  return stars ? stars[Math.max(0, Math.min(stars.length - 1, Math.floor(wanted)))] : all[round % all.length];
}
/** How loud each state plays: you hide and sleep softly, and a chase is allowed to push. */
const LEVEL: Record<MusicState, number> = { off: 0, menu: 0.9, day: 0.74, dusk: 0.74, night: 0.62, tension: 0.76, chase: 1.05, hidden: 0.7, sleep: 0.6, victory: 0.72 };
/** Pieces kept ready at most (each is 8 MB of memory): the one that plays, the two a hunter would bring, the chase with a star more, and the last one. */
const KEPT = 5;
/** A change is made this long before its beat (seconds); `tick` has to come round at least that often. */
const AHEAD = 0.15;
type Playing = { bed: Bed; state: MusicState; src: AudioBufferSourceNode; gain: GainNode };
/** How one piece turns into the next (seconds): the beat or bar it may begin on, how long it rises, how long the old one takes to go.
 *  Both stand at the same place in the eight bars and share a key, so they float through each other; only a hunter is quick. */
function turn(was: Playing, state: MusicState): { grid: number; rise: number; fall: number } {
  if (state === 'chase') return was.state === 'chase' ? { grid: BEAT, rise: 2 * BEAT, fall: 2 * BEAT } : { grid: BEAT, rise: BEAT, fall: BAR };
  if (state === 'tension') return was.state === 'chase' ? { grid: BAR, rise: BAR, fall: 1.5 * BAR } : { grid: BEAT, rise: BAR, fall: BAR };
  return { grid: BAR, rise: 1.5 * BAR, fall: was.state === state ? 1.5 * BAR : 2 * BAR };
}

export class Score {
  private have = new Map<Bed, AudioBuffer>();
  private asked = new Set<Bed>();
  private on: Playing | null = null;
  /** When the first bar began. */
  private t0 = 0;
  constructor(private c: AudioContext, private out: AudioNode, private echo: AudioNode, private load: (bed: Bed) => Promise<AudioBuffer> | undefined) {}
  get playing(): Bed | null { return this.on?.bed ?? null; }
  /** Call often. Brings in the piece that fits now, on the next beat when it is urgent and on the next bar when it is not. */
  tick(state: MusicState, wanted: number) {
    const now = this.c.currentTime, was = this.on, round = was ? Math.floor((now + AHEAD - this.t0) / LOOP) : 0, bed = bedFor(state, wanted, round);
    if (!bed) { this.stop(); return; }
    // In the street the next thing may be a hunter, and in a chase one more star: those pieces are fetched before they are needed.
    if (state !== 'menu' && state !== 'victory' && was) for (const next of [bedFor('tension', wanted), bedFor('chase', wanted), ...(state === 'chase' ? [bedFor('chase', wanted + 1)] : [])]) this.fetch(next!);
    if (was?.bed === bed) { was.state = state; return; }
    const piece = this.fetch(bed);
    if (!piece) return; // the last one plays on until it is here
    // The title and the way out begin at their own beginning; everything else carries on where the last piece had got to.
    const fresh = !was || state === 'victory' || state === 'menu', { grid, rise, fall } = was ? turn(was, state) : { grid: BAR, rise: 0.6, fall: 0 };
    const at = was ? this.t0 + Math.ceil((now + 0.02 - this.t0) / grid) * grid : now + 0.05;
    if (at - now > AHEAD) return;
    if (fresh) this.t0 = at;
    this.leave(at, fall);
    const src = this.c.createBufferSource(), gain = this.c.createGain(), send = this.c.createGain();
    src.buffer = piece; src.loop = true; send.gain.value = 0.08;
    gain.gain.setValueAtTime(0.0001, at); gain.gain.setTargetAtTime(LEVEL[state], at, rise / 3);
    src.connect(gain).connect(this.out); gain.connect(send).connect(this.echo);
    src.start(at, (at - this.t0) % LOOP);
    this.on = { bed, state, src, gain };
  }
  /** Fades out what plays. */
  stop(fade = 1.5) { this.leave(this.c.currentTime, fade); this.on = null; }
  private leave(at: number, fade: number) {
    if (!this.on) return;
    this.on.gain.gain.setTargetAtTime(0.0001, at, fade / 3);
    try { this.on.src.stop(at + fade * 2.5); } catch { /* already stopped */ }
  }
  private fetch(bed: Bed): AudioBuffer | undefined {
    const b = this.have.get(bed);
    if (b) { this.have.delete(bed); this.have.set(bed, b); return b; }
    if (this.asked.has(bed)) return undefined;
    this.asked.add(bed);
    void this.load(bed)?.then((got) => {
      this.have.set(bed, got); this.asked.delete(bed);
      for (const k of this.have.keys()) { if (this.have.size <= KEPT) break; if (k !== this.on?.bed && k !== bed) this.have.delete(k); }
    }).catch(() => { /* asked once: without it the last piece goes on */ });
    return undefined;
  }
}
