// The browser build's CSS keyframes, as Reanimated 4 CSS animations (same timings and curves).
import type { ViewStyle } from 'react-native';
import { cubicBezier, steps } from 'react-native-reanimated';
import { RAW } from './theme';

type A = Record<string, unknown>;
const run = (name: A, ms: number, opts: { delay?: number; ease?: unknown; count?: number | 'infinite'; dir?: string; fill?: string } = {}) => ({
  animationName: name, animationDuration: `${ms}ms`, animationDelay: `${opts.delay ?? 0}ms`, animationTimingFunction: opts.ease ?? 'ease',
  animationIterationCount: opts.count ?? 1, animationDirection: opts.dir ?? 'normal', animationFillMode: opts.fill ?? 'both',
}) as unknown as ViewStyle;

/** Reduced motion (GameScreen sets it from the phone's setting): a loop holds its first frame. What moves once, because
 *  something happened, still plays. */
export const motion = { still: false };
const loop = (...a: Parameters<typeof run>): ViewStyle | null => (motion.still ? null : run(...a));

export const EASE_OUT_BACK = cubicBezier(0.2, 1.4, 0.4, 1);
export const EASE_SNAP = cubicBezier(0.2, 0.8, 0.2, 1);
/** blink: dims to `to` halfway, forever. */
export const blink = (ms: number, to = 0.35) => loop({ '0%': { opacity: 1 }, '50%': { opacity: to }, '100%': { opacity: 1 } }, ms, { ease: 'ease-in-out', count: 'infinite', fill: 'none' });
/** blink with a start offset, for a row of dots that pulse one after another. */
export const blinkAt = (ms: number, delay: number, to = 0.2) => loop({ '0%': { opacity: to }, '30%': { opacity: 1 }, '60%': { opacity: to }, '100%': { opacity: to } }, ms, { delay, ease: 'ease-in-out', count: 'infinite', fill: 'both' });
export const blinkSteps = (ms: number, to = 0) => loop({ '0%': { opacity: 1 }, '50%': { opacity: to }, '100%': { opacity: to } }, ms, { ease: steps(1), count: 'infinite', fill: 'none' });
export const fadeIn = (ms = 200, delay = 0) => run({ from: { opacity: 0 }, to: { opacity: 1 } }, ms, { delay });
export const slideIn = run({ from: { opacity: 0, transform: [{ translateY: -8 }, { scale: 0.97 }] }, to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] } }, 250, { ease: 'ease-out' });
export const rise = (ms = 200) => run({ from: { opacity: 0, transform: [{ translateY: 8 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, ms, { ease: 'ease-out' });
export const pop = (delay = 0) => run({ from: { opacity: 0, transform: [{ scale: 0.6 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } }, 220, { delay, ease: EASE_OUT_BACK });
/** The chat pill closing into its circle: from wide to round. */
export const shrinkIn = run({ from: { opacity: 0.4, transform: [{ scaleX: 2.6 }, { scaleY: 1.2 }] }, to: { opacity: 1, transform: [{ scaleX: 1 }, { scaleY: 1 }] } }, 260, { ease: EASE_SNAP });
export const popChip = run({ '0%': { transform: [{ scale: 0.6 }] }, '70%': { transform: [{ scale: 1.12 }] }, '100%': { transform: [{ scale: 1 }] } }, 500);
export const bin = (delay = 0) => run({ from: { opacity: 0, transform: [{ translateY: 16 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, 550, { delay, ease: EASE_SNAP });
export const binShort = (delay = 0) => run({ from: { opacity: 0, transform: [{ translateY: 16 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, 500, { delay, ease: EASE_SNAP });
export const tin = (delay = 0, ms = 800) => run({ from: { opacity: 0, transform: [{ translateY: 18 }, { scale: 1.08 }] }, to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] } }, ms, { delay, ease: cubicBezier(0.2, 0.9, 0.2, 1.2) });
export const breathe = () => loop({ '0%': { opacity: 1 }, '50%': { opacity: 0.45 }, '100%': { opacity: 1 } }, 2000, { ease: 'ease-in-out', count: 'infinite', fill: 'none' });
export const nemin = (delay = 900) => run({
  '0%': { opacity: 0, transform: [{ translateX: 0 }, { scale: 1.06 }] }, '20%': { opacity: 1, transform: [{ translateX: -6 }, { scale: 1.02 }] },
  '30%': { transform: [{ translateX: 5 }, { scale: 1 }] }, '40%': { transform: [{ translateX: -3 }, { scale: 1 }] }, '100%': { opacity: 1, transform: [{ translateX: 0 }, { scale: 1 }] },
}, 700, { delay });
export const slam = (delay = 0) => run({ '0%': { opacity: 0, transform: [{ scale: 1.6 }, { translateY: -10 }] }, '60%': { opacity: 1, transform: [{ scale: 0.96 }, { translateY: 0 }] }, '100%': { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] } }, 380, { delay, ease: cubicBezier(0.2, 1.4, 0.3, 1) });
export const dealIn = (delay = 0) => run({ from: { opacity: 0, transform: [{ translateY: 14 }, { scale: 0.96 }] }, to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] } }, 350, { delay });
export const claim = run({ '0%': { transform: [{ scale: 0.96 }] }, '40%': { transform: [{ scale: 1.04 }] }, '100%': { transform: [{ scale: 1 }] } }, 600, { ease: cubicBezier(0.2, 1.4, 0.3, 1) });
export const shake = run({ '0%': { transform: [{ translateX: 0 }] }, '25%': { transform: [{ translateX: -1 }] }, '75%': { transform: [{ translateX: 1 }] }, '100%': { transform: [{ translateX: 0 }] } }, 120, { ease: 'linear', count: 'infinite', fill: 'none' });
export const loc = run({ '0%': { opacity: 0, transform: [{ translateX: -14 }] }, '15%': { opacity: 1, transform: [{ translateX: 0 }] }, '80%': { opacity: 1, transform: [{ translateX: 0 }] }, '100%': { opacity: 0, transform: [{ translateX: 0 }] } }, 2800);
export const beat = run({ '0%': { opacity: 0, transform: [{ scale: 1.35 }] }, '10%': { opacity: 1, transform: [{ scale: 1 }] }, '80%': { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] }, '100%': { opacity: 0, transform: [{ scale: 1 }, { translateY: -10 }] } }, 2500, { ease: EASE_SNAP });
export const beatStay = run({ '0%': { opacity: 0, transform: [{ scale: 1.5 }] }, '12%': { opacity: 1, transform: [{ scale: 1 }] }, '100%': { opacity: 1, transform: [{ scale: 1 }] } }, 3400, { ease: EASE_SNAP });
/** The new-day headline (DAY_HEAD_MS long): slams in, holds, then lifts away. */
export const dayIn = (ms: number) => run({ '0%': { opacity: 0, transform: [{ scale: 1.35 }, { translateY: 0 }] }, '16%': { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] }, '82%': { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] }, '100%': { opacity: 0, transform: [{ scale: 1 }, { translateY: -12 }] } }, ms, { ease: EASE_SNAP });
/** A one-line headline (HEAD_MS long): drops into its slot, holds, fades. */
export const headIn = (ms: number) => run({ '0%': { opacity: 0, transform: [{ translateY: -10 }, { scale: 1.08 }] }, '10%': { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] }, '88%': { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] }, '100%': { opacity: 0, transform: [{ translateY: 0 }, { scale: 1 }] } }, ms);
/** The day's goals, after the headline has gone: rise in, hold while you read them, fade. */
export const goalsIn = (ms: number, delay: number) => run({ '0%': { opacity: 0, transform: [{ translateY: 12 }] }, '8%': { opacity: 1, transform: [{ translateY: 0 }] }, '90%': { opacity: 1, transform: [{ translateY: 0 }] }, '100%': { opacity: 0, transform: [{ translateY: -12 }] } }, ms, { delay, ease: EASE_SNAP });
export const fxPulse = (ms: number) => run({ '0%': { opacity: 1 }, '100%': { opacity: 0 } }, ms, { ease: 'ease-out' });
export const fxRing = run({ '0%': { opacity: 1, transform: [{ scale: 0.3 }] }, '100%': { opacity: 0, transform: [{ scale: 2.2 }] } }, 1000, { ease: 'ease-out' });
export const pulseAlt = (ms: number, from = 0.45) => loop({ from: { opacity: from }, to: { opacity: 1 } }, ms, { ease: 'ease-in-out', count: 'infinite', dir: 'alternate', fill: 'none' });
export const spotted = run({
  '0%': { opacity: 0, transform: [{ scale: 0.6 }, { translateY: 0 }] }, '12%': { opacity: 1, transform: [{ scale: 1.12 }, { translateY: 0 }] },
  '22%': { transform: [{ scale: 1 }, { translateY: 0 }] }, '75%': { opacity: 1 }, '100%': { opacity: 0, transform: [{ scale: 1 }, { translateY: -8 }] },
}, 1600, { ease: 'ease-out' });
/** The same sign with reduced motion: it is there, then it fades. */
export const spottedStill = run({ '0%': { opacity: 1 }, '80%': { opacity: 1 }, '100%': { opacity: 0 } }, 1600, { ease: 'ease-out' });
/** A reward pop: snaps in, floats up, fades (decision 170). */
export const popFloat = (ms = 1100) => run({ '0%': { opacity: 0, transform: [{ translateY: 8 }, { scale: 0.6 }] }, '14%': { opacity: 1, transform: [{ translateY: 0 }, { scale: 1.15 }] }, '26%': { transform: [{ translateY: -4 }, { scale: 1 }] }, '75%': { opacity: 1 }, '100%': { opacity: 0, transform: [{ translateY: -34 }, { scale: 1 }] } }, ms, { ease: 'ease-out' });
export const flash = run({ '0%': { opacity: 0.95 }, '100%': { opacity: 0 } }, 700, { ease: 'ease-out' });
export const jglow = () => loop({ '0%': { boxShadow: `0 0 0 0 ${RAW.jokerGlow}` }, '100%': { boxShadow: `0 0 0 14px ${RAW.jokerGlowClear}` } }, 1200, { ease: 'ease-out', count: 'infinite', fill: 'none' });
/** One glow after you take a joker (it closes the menu and lands here). */
export const jtook = run({ '0%': { boxShadow: `0 0 0 0 ${RAW.jokerGlowHot}`, transform: [{ scale: 1.12 }] }, '40%': { transform: [{ scale: 1 }] }, '100%': { boxShadow: `0 0 0 18px ${RAW.jokerGlowClear}`, transform: [{ scale: 1 }] } }, 1000, { ease: 'ease-out', fill: 'none' });
export const kb = run({ '0%': { opacity: 0, transform: [{ scale: 1.12 }, { translateY: 4 }] }, '12%': { opacity: 1 }, '100%': { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] } }, 7000, { ease: 'ease-out' });
export const glitchCut = run({ '0%': { transform: [{ translateX: -8 }], opacity: 0.6 }, '25%': { transform: [{ translateX: 6 }] }, '50%': { transform: [{ translateX: 0 }], opacity: 1 }, '100%': { transform: [{ translateX: 0 }] } }, 350, { ease: steps(1) });
export const alarmShake = run({ '0%': { transform: [{ translateX: 0 }, { translateY: 0 }] }, '25%': { transform: [{ translateX: -3 }, { translateY: 2 }] }, '75%': { transform: [{ translateX: 3 }, { translateY: -2 }] }, '100%': { transform: [{ translateX: 0 }, { translateY: 0 }] } }, 80, { ease: 'linear', count: 10, fill: 'none' });
export const sweep = run({ '0%': { transform: [{ translateX: '-100%' }] }, '60%': { transform: [{ translateX: '100%' }] }, '100%': { transform: [{ translateX: '100%' }] } }, 2600, { delay: 1500, ease: 'ease-in-out', count: 'infinite', fill: 'none' });
export const flicker = run({ '0%': { opacity: 1 }, '47%': { opacity: 1 }, '48%': { opacity: 0.4 }, '49%': { opacity: 1 }, '72%': { opacity: 0.7 }, '73%': { opacity: 1 }, '100%': { opacity: 1 } }, 6000, { ease: 'linear', count: 'infinite', fill: 'none' });
/** The end screen's art drifts in from the right and settles (decision 92). */
/** A slow float for the end screen's figure, forever. */
export const drift = run({ '0%': { transform: [{ translateY: 0 }] }, '100%': { transform: [{ translateY: -10 }] } }, 5200, { ease: 'ease-in-out', count: 'infinite', dir: 'alternate', fill: 'none' });
/** The target box around the figure's head: locks in from a wider frame. */
export const lockOn = run({ '0%': { opacity: 0, transform: [{ scale: 1.6 }] }, '60%': { opacity: 1, transform: [{ scale: 0.96 }] }, '100%': { opacity: 1, transform: [{ scale: 1 }] } }, 700, { delay: 1300, ease: EASE_SNAP });
export const artIn = run({ from: { opacity: 0, transform: [{ translateX: 40 }, { scale: 1.06 }] }, to: { opacity: 1, transform: [{ translateX: 0 }, { scale: 1 }] } }, 1600, { delay: 350, ease: EASE_SNAP });
/** A steady spin (the action ring while you walk to it). */
export const spin = run({ from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } }, 900, { ease: 'linear', count: 'infinite', fill: 'none' });
/** edgeRamp: fades in over the hold that closes a menu by pushing past its edge (decision 136). */
export const edgeRamp = (ms: number) => run({ from: { opacity: 0 }, to: { opacity: 1 } }, ms, { ease: 'ease-in' });
/** Choose-your-edge cards flip in around their vertical axis (#61); reduced motion never uses it (see `flipPlan`). */
export const flipIn = (delay: number, ms: number) => run({ '0%': { opacity: 0, transform: [{ perspective: 700 }, { rotateY: '90deg' }] }, '60%': { opacity: 1, transform: [{ perspective: 700 }, { rotateY: '-8deg' }] }, '100%': { opacity: 1, transform: [{ perspective: 700 }, { rotateY: '0deg' }] } }, ms, { delay, ease: EASE_SNAP });
/** The glow that blooms once around a card you pick. */
export const pickGlow = (ms: number, color: string) => run({ '0%': { boxShadow: `0 0 0 0 ${color}, 0 0 0 0 ${color}` }, '40%': { boxShadow: `0 0 0 4px ${color}, 0 0 36px 6px ${color}` }, '100%': { boxShadow: `0 0 0 2px ${color}, 0 0 22px 2px ${color}` } }, ms, { ease: 'ease-out' });
/** A radio line flickers in like a bad signal, holds, and clears. */
export const radioBlink = run({ '0%': { opacity: 0 }, '6%': { opacity: 1 }, '12%': { opacity: 0.35 }, '18%': { opacity: 1 }, '24%': { opacity: 0.6 }, '30%': { opacity: 1 }, '88%': { opacity: 1 }, '100%': { opacity: 0 } }, 2400, { ease: 'linear' });
/** Escaped: the figure walks out of the frame to the right and fades into the city. */

// ---------- the level-up burst (decision 171) ----------
/** The light rays behind the level number: open out, turn slowly, settle dim. */
export const lvlRays = (ms: number) => run({ '0%': { opacity: 0, transform: [{ scale: 0.3 }, { rotate: '0deg' }] }, '25%': { opacity: 1, transform: [{ scale: 1.05 }, { rotate: '12deg' }] }, '100%': { opacity: 0.55, transform: [{ scale: 1 }, { rotate: '40deg' }] } }, ms, { ease: EASE_SNAP });
/** The level number drops in big, overshoots and lands. */
export const lvlNum = (delay = 0) => run({ '0%': { opacity: 0, transform: [{ scale: 2.8 }] }, '55%': { opacity: 1, transform: [{ scale: 0.88 }] }, '78%': { transform: [{ scale: 1.07 }] }, '100%': { opacity: 1, transform: [{ scale: 1 }] } }, 520, { delay, ease: 'ease-out' });
/** A shock ring out from the number. */
export const lvlRing = (delay = 0, ms = 900) => run({ '0%': { opacity: 0.95, transform: [{ scale: 0.2 }] }, '100%': { opacity: 0, transform: [{ scale: 3.2 }] } }, ms, { delay, ease: cubicBezier(0.1, 0.7, 0.3, 1) });
/** One spark flung out from the centre. */
export const spark = (dx: number, dy: number, delay: number, ms = 850) => run({ '0%': { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1.2 }, { rotate: '45deg' }] }, '100%': { opacity: 0, transform: [{ translateX: dx }, { translateY: dy }, { scale: 0.2 }, { rotate: '45deg' }] } }, ms, { delay, ease: cubicBezier(0.05, 0.8, 0.3, 1) });
/** One piece of clay confetti (dollhouse look): thrown out, it hangs, tumbles and drops. */
export const confetti = (dx: number, dy: number, spin: number, delay: number, ms = 1050) => run({ '0%': { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.4 }, { rotate: '0deg' }] }, '35%': { opacity: 1, transform: [{ translateX: dx * 0.85 }, { translateY: dy * 0.9 - 12 }, { scale: 1.15 }, { rotate: `${spin * 0.6}deg` }] }, '78%': { opacity: 1, transform: [{ translateX: dx }, { translateY: dy + 26 }, { scale: 1 }, { rotate: `${spin}deg` }] }, '100%': { opacity: 0, transform: [{ translateX: dx * 1.03 }, { translateY: dy + 62 }, { scale: 0.8 }, { rotate: `${spin * 1.2}deg` }] } }, ms, { delay, ease: 'ease-out' });
/** The XP bar runs from where it stood to full. */
export const xpFill = (from: number, delay = 0, ms = 420) => run({ from: { width: `${Math.round(from * 100)}%` }, to: { width: '100%' } }, ms, { delay, ease: 'ease-in' });
/** A slot-machine reel (level-up spin): the strip rolls up `dist` and lands with a small kick past its stop and back. */
export const reelSpin = (dist: number, ms: number) => run({ '0%': { transform: [{ translateY: 0 }] }, '90%': { transform: [{ translateY: -dist - 7 }] }, '100%': { transform: [{ translateY: -dist }] } }, ms, { ease: cubicBezier(0.3, 0.1, 0.25, 1) });
/** A white flash that lands once (on the full XP bar, the screen on impact). */
export const flashAt = (delay: number, ms = 380, peak = 1) => run({ '0%': { opacity: 0 }, '18%': { opacity: peak }, '100%': { opacity: 0 } }, ms, { delay, ease: 'ease-out' });
/** A reel's icon the moment it lands: it jumps at you and settles, never smaller than it rolled in. */
export const landPop = run({ '0%': { transform: [{ scale: 1 }] }, '30%': { transform: [{ scale: 1.3 }] }, '65%': { transform: [{ scale: 0.95 }] }, '100%': { transform: [{ scale: 1 }] } }, 460, { ease: 'ease-out' });
/** The impact's kick: two quick jolts. */
export const kick = (delay = 0) => run({ '0%': { transform: [{ translateX: 0 }, { translateY: 0 }] }, '20%': { transform: [{ translateX: -5 }, { translateY: 3 }] }, '45%': { transform: [{ translateX: 4 }, { translateY: -2 }] }, '70%': { transform: [{ translateX: -2 }, { translateY: 1 }] }, '100%': { transform: [{ translateX: 0 }, { translateY: 0 }] } }, 260, { delay, ease: 'linear' });
/** An epic drop's neon tube (owner QA): the glow breathes between a hot inner rim and a wide halo, forever. */
export const neonPulse = (color: string, ms = 1100) => run({
  from: { boxShadow: `0 0 4px 1px ${color}, 0 0 14px 2px ${color}cc, 0 0 30px 4px ${color}66, inset 0 0 10px ${color}aa` },
  to: { boxShadow: `0 0 6px 2px ${color}, 0 0 26px 6px ${color}ee, 0 0 60px 14px ${color}88, inset 0 0 18px ${color}cc` },
}, ms, { ease: 'ease-in-out', count: 'infinite', dir: 'alternate', fill: 'none' });
/** The neon switches on when the epic reel lands: two quick flickers, then lit for good. */
export const neonOn = (delay: number) => run({ '0%': { opacity: 0 }, '12%': { opacity: 1 }, '20%': { opacity: 0.2 }, '30%': { opacity: 1 }, '40%': { opacity: 0.45 }, '100%': { opacity: 1 } }, 420, { delay, ease: 'linear' });
/** A search area a note just gave you: its circle closes in from `from` times its size. */
export const closeIn = (from: number) => run({ '0%': { opacity: 0, transform: [{ scale: from }] }, '35%': { opacity: 1, transform: [{ scale: from }] }, '100%': { opacity: 1, transform: [{ scale: 1 }] } }, 900, { delay: 200, ease: EASE_SNAP });
/** The note itself: it drops onto the map once the circle has closed in. */
export const pinDown = run({ '0%': { opacity: 0, transform: [{ translateY: -14 }, { scale: 1.7 }] }, '65%': { opacity: 1, transform: [{ translateY: 0 }, { scale: 0.94 }] }, '100%': { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] } }, 420, { delay: 950, ease: 'ease-out' });
/** You on the city map: a ring that spreads from your spot and fades, over and over. */
export const youRing = (delay = 0) => run({ '0%': { opacity: 0.95, transform: [{ scale: 0.15 }] }, '100%': { opacity: 0, transform: [{ scale: 1.15 }] } }, 2000, { delay, ease: 'ease-out', count: 'infinite' });
