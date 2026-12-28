// The soundtrack (decisions 89, 199, 326): recorded pieces, all in D minor and at one tempo, on one clock of bars. What happens to
// you picks the piece; the next one always comes in on a beat of the last, so the music turns without ever tripping.
import type { Bed } from './soundSheet';

export type MusicState = 'off' | 'menu' | 'day' | 'dusk' | 'night' | 'tension' | 'chase' | 'hidden' | 'sleep' | 'victory';
/** A chase counts double time (170) on the same beat. */
export const BPM = 85, BEAT = 60 / BPM, BAR = 4 * BEAT, BARS = 8, LOOP = BARS * BAR;
/** What plays in each state, one after the other, a round (eight bars) each: the day opens without drums, then finds its beat. */
const PIECES: Record<Exclude<MusicState, 'off'>, Bed[]> = {
  menu: ['menu'], day: ['dayOpen', 'day', 'day'], dusk: ['dusk'], night: ['nightOpen', 'night', 'night'], tension: ['tension'], chase: ['chase', 'chaseTwo'],
  hidden: ['hidden', 'hiddenTwo'], sleep: ['sleep'], victory: ['win'],
};
/** The same moment with this many stars or more: the harder piece. */
const HARDER: Partial<Record<MusicState, { from: number; bed: Bed }>> = { tension: { from: 3, bed: 'tensionHigh' }, chase: { from: 3, bed: 'chaseHigh' } };
/** The piece for a state. `wanted`: your stars; `round`: how often eight bars have gone by. */
export function bedFor(state: MusicState, wanted = 0, round = 0): Bed | null {
  if (state === 'off') return null;
  const hard = HARDER[state], all = PIECES[state];
  return hard && wanted >= hard.from ? hard.bed : all[round % all.length];
}
/** How loud each state plays: you hide and sleep softly, and a chase is allowed to push. */
const LEVEL: Record<MusicState, number> = { off: 0, menu: 0.9, day: 0.62, dusk: 0.66, night: 0.66, tension: 0.72, chase: 0.85, hidden: 0.85, sleep: 0.6, victory: 0.9 };
/** Pieces kept ready at most (each is 8 MB of memory): the one that plays, the two a hunter would bring, and the last one. */
const KEPT = 4;
/** A change is made this long before its beat (seconds); `tick` has to come round at least that often. */
const AHEAD = 0.15;
type Playing = { bed: Bed; state: MusicState; src: AudioBufferSourceNode; gain: GainNode };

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
    const now = this.c.currentTime, round = this.on ? Math.floor((now + AHEAD - this.t0) / LOOP) : 0, bed = bedFor(state, wanted, round);
    if (!bed) { this.stop(); return; }
    // In the street the next thing may be a hunter: those two pieces are fetched before they are needed.
    if (state !== 'menu' && state !== 'victory' && this.on) for (const next of ['chase', 'tension'] as const) this.fetch(bedFor(next, wanted, round)!);
    if (this.on?.bed === bed) { this.on.state = state; return; }
    const piece = this.fetch(bed);
    if (!piece) return; // the last one plays on until it is here
    const urgent = state === 'chase' || state === 'tension', fresh = !this.on || state === 'victory' || state === 'menu', grid = urgent ? BEAT : BAR;
    const at = this.on ? this.t0 + Math.ceil((now + 0.02 - this.t0) / grid) * grid : now + 0.05;
    if (at - now > AHEAD) return;
    if (fresh) this.t0 = at;
    const was = this.on?.state, fade = fresh && !this.on ? 0.6 : state === 'chase' ? 0.15 : was === 'chase' ? 2.5 : was === state ? 1 : 1.6;
    this.leave(at, fade);
    const src = this.c.createBufferSource(), gain = this.c.createGain(), send = this.c.createGain();
    src.buffer = piece; src.loop = true; send.gain.value = 0.08;
    gain.gain.setValueAtTime(0.0001, at); gain.gain.setTargetAtTime(LEVEL[state], at, fade / 3);
    src.connect(gain).connect(this.out); gain.connect(send).connect(this.echo);
    // A chase starts from its own first bar; everything else carries on at the bar the last piece had reached.
    src.start(at, (at - this.t0) % (urgent ? BAR : LOOP));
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
