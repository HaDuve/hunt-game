// Debrief, choose-your-edge, dossier, wanted stars and radio flashes: the decisions behind them, pure (no React, no theme)
// so they unit-test on their own (#61). Colours are theme token names, resolved in the components.
import { RANKS, TRAITS, type Trait } from '../../../src/survival/meta';
import type { Meaning } from './slamPlan';
import { sayParts } from '../../../src/survival/icons';
import { localize, t } from '../../../src/survival/i18n';

export type DebriefKind = 'win' | 'caught' | 'collapsed' | 'late';
export type DebriefTone = {
  /** The slam headline's meaning. */
  meaning: Meaning;
  /** The CCTV freeze's light, a theme token. */
  light: 'danger' | 'mint' | 'muted';
  /** Drained of colour (the collapsed figure). */
  grey: boolean;
  /** Escaped: the camera shows the open backdoor and nobody there. */
  gone: boolean;
  /** The feed's corner tag. */
  mark: string;
};

/** The corp's CAM 07 has you, or it lost you (decision 238): what the feed shows for each ending. */
export const DEBRIEF_TONE: Record<DebriefKind, DebriefTone> = localize({
  caught: { meaning: 'danger', light: 'danger', grey: false, gone: false, mark: 'ARRESTED' },
  win: { meaning: 'good', light: 'mint', grey: false, gone: true, mark: 'NO TARGET' },
  collapsed: { meaning: 'neutral', light: 'muted', grey: true, gone: false, mark: 'DOWN' },
  // Street test only (decision 207): the day ran out.
  late: { meaning: 'neutral', light: 'muted', grey: false, gone: false, mark: 'TIMEOUT' },
});
export const debriefTone = (kind: DebriefKind): DebriefTone => DEBRIEF_TONE[kind];

// ---------- choose your edge ----------
export const FLIP_MS = 420;
export const FLIP_STAGGER = 110;
export type CardFlip = { flip: boolean; delay: number; ms: number };
/** How each of the `n` cards comes in: a staggered flip, or (reduced motion) no flip, they just show. */
export function flipPlan(reducedMotion: boolean, n: number, base = 0): CardFlip[] {
  return Array.from({ length: n }, (_, i) => reducedMotion ? { flip: false, delay: 0, ms: 0 } : { flip: true, delay: base + i * FLIP_STAGGER, ms: FLIP_MS });
}
/** The glow on a picked card lasts this long, and is a still ring under reduced motion. */
export const GLOW_MS = 900;
export const glowMs = (reducedMotion: boolean) => (reducedMotion ? 0 : GLOW_MS);

// ---------- nemesis dossier ----------
export type DossierData = { file: string; rank: string; rankN: number; of: number; caught: number; traits: { key: Trait; name: string; icon: string }[] };
/** The dossier's lines: a file number from the name, the rank, how often they got you, and every trait by name. */
export function dossierData(n: { name: string; rank: number; traits: Trait[]; caught: number }): DossierData {
  let h = 0; for (const c of n.name) h = (h * 31 + c.charCodeAt(0)) % 9000;
  return { file: t('FILE {0}', String(1000 + h)), rank: RANKS[n.rank], rankN: n.rank + 1, of: RANKS.length, caught: n.caught, traits: n.traits.map((key) => ({ key, name: TRAITS[key].name, icon: TRAITS[key].icon })) };
}

// ---------- wanted stars ----------
export const STARS = 3;
export type StarView = { lit: boolean; glow: boolean };
/** Three red neon stars; the first `wanted` are lit. */
export const starViews = (wanted: number): StarView[] => Array.from({ length: STARS }, (_, i) => ({ lit: i < wanted, glow: i < wanted }));
/** A five-point star as an SVG polygon `points` string in a size×size box. */
export function starPoints(size: number, inner = 0.42): string {
  const c = size / 2, R = size / 2, rr = R * inner, pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? rr : R;
    pts.push(`${+(c + d * Math.cos(a)).toFixed(2)},${+(c + d * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

// ---------- radio ----------
export const RADIO_MS = 2400;
/** A hunter's radio line is a spoken line whose lead icon is the radio (a structured flag from `sayParts`, not a text prefix check). */
export const isRadio = (say: string) => sayParts(say).radio;
/** `call`: the speaker's callsign ("VEX-03"); `look`: a RADIO_LOOKS key, so the hunter's rank can change the flash later. */
export type RadioFlash = { id: number; text: string; call?: string; look?: string };
/** A hunter this close (world units, 12 tiles) is in earshot: their radio squelches and the phone ticks. */
export const RADIO_EARSHOT = 96;
