// What the live picture of a metro ride needs from the game, the same on the web and on phones (Carriage.web.tsx, Carriage.tsx).
import { CITY } from '../../../src/survival/city';
import { rideNow } from '../../../src/survival/carriage';
import type { CarriageScene } from '../../../src/survival/dollhouse/carriage';
import { lookOffered } from '../../../src/survival/dollhouse/look';
import { t } from '../../../src/survival/i18n';
import { HOODS } from '../../../src/survival/meta';
import type { Game } from '../game/game';

/** `w`, `h` in design points. `onFail`: this device can't draw it, show something else. */
export type CarriageProps = { w: number; h: number; label: string; onFail: () => void };
/** At most this often (ms): the ride is calm, and the phone draws the city too. */
export const RIDE_EVERY = 1000 / 30 - 3;
let broken = false;
/** Can this device show the ride in 3D? Not once it has failed here. */
export const rideShown = () => !broken && lookOffered();
export const rideFailed = (e: unknown) => { broken = true; console.warn('metro ride picture failed:', e); };

/** The scene is built once and kept: its people and its train are the same on every ride. */
let kept: CarriageScene | null = null;
export function rideScene(detail: number): CarriageScene {
  return (kept ??= new (require('../../../src/survival/dollhouse/carriage') as typeof import('../../../src/survival/dollhouse/carriage')).CarriageScene(detail));
}
/** A clock for the picture that stands still while the game is held. */
export function rideClock() {
  let at = 0, last = 0;
  return (now: number, held: boolean) => { if (last && !held) at += Math.min(100, now - last); last = now; return at; };
}
/** Move the scene to this moment of the game. False when you are not on the metro. */
export function stage(sc: CarriageScene, g: Game, clock: number, w: number, h: number, calm: boolean): boolean {
  const r = rideNow(g.s);
  if (!r) return false;
  sc.update(r, { look: g.s.runner.look, hood: HOODS[g.meta.you.hood]?.c }, [CITY[r.from].color, CITY[r.to].color], clock, w, h, calm);
  return true;
}
/** The picture in words, for a screen reader. */
export function rideLabel(g: Game): string {
  const r = rideNow(g.s);
  if (!r) return '';
  const i = r.inspector;
  if (i.hunter) return i.caught ? t('On the metro. The hunter has caught you.') : i.stage >= 4 ? t('On the metro. A hunter with a flashlight is in your carriage.') : t('On the metro. A hunter with a flashlight searches the train.');
  return i.caught ? t('On the metro. The inspector has caught you.') : i.stage >= 4 ? t('On the metro. The inspector is in your carriage.')
    : i.stage >= 2 ? t('On the metro. The inspector is in the next carriage.') : t('On the metro. The inspector is far away.');
}
