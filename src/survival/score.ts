// The soundtrack (decisions 89, 199, 326): recorded pieces, all in D minor and at one tempo, on one clock of bars. What happens to
// you picks the piece; the next one always comes in on a beat of the last, so the music turns without ever tripping.
import type { Bed } from './soundSheet';

/** What you need most, and how badly: 0 just now, 1 nothing left. It has a player of its own in the calm pieces. */
export type Lack = { need: 'hunger' | 'thirst' | 'energy'; much: number };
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
/** Who plays when you need something (scripts/sound/orchestra/body.py): cellos growl like a stomach, a marimba drips without any echo, an
 *  electric piano nods off. They know the chords of these pieces; with a hunter about there are more urgent things to hear. */
const PLAYERS: Record<Lack['need'], Bed> = { hunger: 'hungry', thirst: 'thirsty', energy: 'tired' };
const SOLO = new Set<Bed>(Object.values(PLAYERS)), CALM = new Set<MusicState>(['day', 'dusk', 'night', 'hidden']);
/** How loud a player is against its piece: when your sign turns red, and when nothing is left. */
const SOLO_LEVEL = [0.4, 0.95];
/** Until it is this bad a player rests every other round: it reminds you, it doesn't nag. */
const NAGS = 0.6;
/** A change is made this long before its beat (seconds); `tick` has to come round at least that often. */
const AHEAD = 0.15;
type Playing = { bed: Bed; state: MusicState; src: AudioBufferSourceNode; gain: GainNode; /** A player's: how loud it was last told to be. */ loud?: number };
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
  /** The player who stands for what you need, on top of the piece. */
  private solo: Playing | null = null;
  /** What you have needed most, and since when. */
  private lacks: { need: Lack['need']; since: number } | null = null;
  /** When the first bar began. */
  private t0 = 0;
  constructor(private c: AudioContext, private out: AudioNode, private echo: AudioNode, private load: (bed: Bed) => Promise<AudioBuffer> | undefined) {}
  get playing(): Bed | null { return this.on?.bed ?? null; }
  get player(): Bed | null { return this.solo?.bed ?? null; }
  /** Call often. Brings in the piece that fits now, on the next beat when it is urgent and on the next bar when it is not. */
  tick(state: MusicState, wanted: number, lack: Lack | null = null) { this.turnTo(state, wanted); this.join(state, lack); }
  private turnTo(state: MusicState, wanted: number) {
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
    this.leave(this.on, at, fall);
    this.on = this.enter(bed, state, piece, at, rise, LEVEL[state], 0.08);
  }
  /** What you need most joins the piece on its next bar, louder the worse it gets, and is gone within a bar once you have had it. */
  private join(state: MusicState, lack: Lack | null) {
    const now = this.c.currentTime, was = this.solo;
    if (lack?.need !== this.lacks?.need) this.lacks = lack && { need: lack.need, since: now };
    const rests = lack && lack.much < NAGS && Math.floor((now - this.lacks!.since) / LOOP) % 2 === 1;
    const bed = lack && !rests && this.on && CALM.has(state) ? PLAYERS[lack.need] : null;
    if (!bed && !was) return;
    const loud = bed ? LEVEL[state] * (SOLO_LEVEL[0] + (SOLO_LEVEL[1] - SOLO_LEVEL[0]) * lack!.much) : 0;
    if (was && was.bed === bed) { if (Math.abs(loud - was.loud!) > 0.03) { was.loud = loud; was.gain.gain.setTargetAtTime(loud, now, BAR / 2); } return; }
    const part = bed && this.fetch(bed), grid = bed ? BAR : BEAT, at = this.t0 + Math.ceil((now + 0.02 - this.t0) / grid) * grid;
    if (at - now > AHEAD) return;
    if (was) { this.leave(was, at, BAR); this.solo = null; }
    // The drips are dry: no echo on them.
    if (part) this.solo = { ...this.enter(bed!, state, part, at, 2 * BAR, loud, bed === 'thirsty' ? 0 : 0.08), loud };
  }
  private enter(bed: Bed, state: MusicState, piece: AudioBuffer, at: number, rise: number, loud: number, echo: number): Playing {
    const src = this.c.createBufferSource(), gain = this.c.createGain(), send = this.c.createGain();
    src.buffer = piece; src.loop = true; send.gain.value = echo;
    gain.gain.setValueAtTime(0.0001, at); gain.gain.setTargetAtTime(loud, at, rise / 3);
    src.connect(gain).connect(this.out); gain.connect(send).connect(this.echo);
    src.start(at, (at - this.t0) % LOOP);
    return { bed, state, src, gain };
  }
  /** Fades out what plays. */
  stop(fade = 1.5) { for (const p of [this.on, this.solo]) this.leave(p, this.c.currentTime, fade); this.on = this.solo = null; }
  private leave(p: Playing | null, at: number, fade: number) {
    if (!p) return;
    p.gain.gain.setTargetAtTime(0.0001, at, fade / 3);
    try { p.src.stop(at + fade * 2.5); } catch { /* already stopped */ }
  }
  private fetch(bed: Bed): AudioBuffer | undefined {
    const b = this.have.get(bed);
    if (b) { this.have.delete(bed); this.have.set(bed, b); return b; }
    if (this.asked.has(bed)) return undefined;
    this.asked.add(bed);
    void this.load(bed)?.then((got) => {
      this.have.set(bed, got); this.asked.delete(bed);
      // Of the players only the one you hear; they are half as big, and no piece has to go for them.
      const alone = SOLO.has(bed), alike = [...this.have.keys()].filter((k) => SOLO.has(k) === alone);
      for (const k of alike.filter((k) => k !== bed && k !== this.on?.bed).slice(0, Math.max(0, alike.length - (alone ? 1 : KEPT)))) this.have.delete(k);
    }).catch(() => { /* asked once: without it the last piece goes on */ });
    return undefined;
  }
}
