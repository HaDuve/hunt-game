// How every press feels (interactability pass, Dec 2026): one place for the sounds, haptics and controller rumble
// that answer a hover, a focus move, a press, a back-out and a locked button. Buttons call these through `Press`.
import * as sfx from '../../../src/survival/audio';
import { rumble } from '../game/pad';

export type PressFeel = 'tap' | 'confirm' | 'back' | 'big' | 'none';
let lastTick = 0;
/** A pad or keyboard is in use (set by the focus ring): presses rumble the controller instead of only buzzing. */
export const feelState = { pad: false };
const tick = (pitch: number, vol: number) => {
  const t = Date.now();
  if (t - lastTick < 70) return;
  lastTick = t;
  sfx.tick(pitch, vol);
};
export const feel = {
  /** The pointer came onto something you can press. */
  hover: () => tick(1.7, 0.02),
  /** The controller ring moved to another button. */
  focus: () => tick(1.35, 0.03),
  press(kind: PressFeel = 'tap') {
    if (kind === 'none') return;
    sfx.sfx(kind === 'back' ? 'close' : kind === 'tap' ? 'tap' : 'open');
    sfx.buzz(kind === 'big' ? 30 : kind === 'confirm' ? 14 : 8);
    if (feelState.pad && kind !== 'tap') rumble(kind === 'big' ? 160 : 70, kind === 'big' ? 0.7 : 0.35);
  },
  /** Only the haptic (the action plays its own sound). */
  haptic(ms = 14) { sfx.buzz(ms); if (feelState.pad) rumble(ms * 4, 0.35); },
  /** A press on something you can't use yet: the two-note "no", an error buzz, a short rumble. */
  locked() {
    sfx.sfx('locked');
    sfx.buzz([18, 40, 18]);
    if (feelState.pad) rumble(90, 0.5);
  },
};
