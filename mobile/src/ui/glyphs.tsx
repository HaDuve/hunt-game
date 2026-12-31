// Controller and keyboard prompts (interactability pass, Dec 2026): the button to press, drawn the way the player's
// own controller labels it (Xbox letters, PlayStation shapes, Nintendo letters, or keycaps). They show only in the keyboard
// and controller control modes (controlMode.ts), so mouse, tap and thumb-stick players never see them.
import { useSyncExternalStore } from 'react';
import { Text, View, ViewStyle } from 'react-native';
import type { PadBtn } from '../game/game';
import type { PadFamily } from '../game/pad';
import { nav } from './focus';
import { useGame } from './useGame';
import { A, FS, font, mix, RAW, T, u } from './theme';
import { UI as PAL } from '../../../src/survival/brand';
import { dollhouseUI } from '../../../src/survival/dollhouse/look';

const FACE: Record<'a' | 'b' | 'x' | 'y', Record<Exclude<PadFamily, 'keys'>, [string, string]>> = {
  // [label, colour]
  a: { xbox: ['A', RAW.padGreen], ps: ['✕', RAW.psBlue], nintendo: ['B', RAW.padGrey] },
  b: { xbox: ['B', T.coral], ps: ['○', T.coral], nintendo: ['A', RAW.padGrey] },
  x: { xbox: ['X', RAW.padBlue], ps: ['□', RAW.psPink], nintendo: ['Y', RAW.padGrey] },
  y: { xbox: ['Y', RAW.padYellow], ps: ['△', RAW.psTeal], nintendo: ['X', RAW.padGrey] },
};
/** The keyboard key each button sits on (pad.ts KEYS). */
export const KEYCAP: Partial<Record<PadBtn, string>> = { a: 'E', b: 'Esc', x: 'J', y: 'F', start: 'P', select: 'Tab', lb: ',', rb: '.', up: 'M', down: 'L', map: 'M', log: 'L', one: '1', two: '2', three: '3' };
const SHOULDER: Partial<Record<PadBtn, Record<Exclude<PadFamily, 'keys'>, string>>> = {
  lb: { xbox: 'LB', ps: 'L1', nintendo: 'L' }, rb: { xbox: 'RB', ps: 'R1', nintendo: 'R' },
  run: { xbox: 'RT', ps: 'R2', nintendo: 'ZR' },
  left: { xbox: '◀', ps: '◀', nintendo: '◀' }, right: { xbox: '▶', ps: '▶', nintendo: '▶' },
  start: { xbox: '≡', ps: 'OPT', nintendo: '+' }, select: { xbox: '⧉', ps: 'SHR', nintendo: '−' },
  up: { xbox: '▲', ps: '▲', nintendo: '▲' }, down: { xbox: '▼', ps: '▼', nintendo: '▼' },
  map: { xbox: '▲', ps: '▲', nintendo: '▲' }, log: { xbox: '▼', ps: '▼', nintendo: '▼' },
};

/** Dollhouse look: a chunky key you could press, cream with a shaded lip. A face button takes its own colour instead. */
const DOLL_CAP: ViewStyle = { backgroundColor: PAL.cream, borderWidth: 1.5, borderColor: PAL.ink, borderBottomWidth: 3, borderBottomColor: PAL.creamShade };

/** Whether the prompts show (a controller or keyboard drove the last input) and for which family. */
export function usePadPrompts(): PadFamily | null {
  return useSyncExternalStore(nav.subscribe, () => (nav.visible ? nav.device : null), () => null);
}

/** One button prompt. `family` defaults to the live one; nothing renders while prompts are hidden. */
export function PadGlyph({ btn, size = 18, family, style }: { btn: PadBtn; size?: number; family?: PadFamily; style?: ViewStyle }) {
  const live = usePadPrompts();
  const fam = family ?? live;
  if (!fam) return null;
  const doll = dollhouseUI();
  const face = (FACE as Record<string, Record<string, [string, string]>>)[btn];
  if (fam === 'keys' || !face) {
    const t = fam === 'keys' ? KEYCAP[btn] ?? btn : SHOULDER[btn]?.[fam] ?? btn.toUpperCase();
    return (
      <View pointerEvents="none" style={[{ minWidth: u(size), height: u(size), paddingHorizontal: u(4), borderRadius: u(4), borderWidth: 1, borderBottomWidth: 2, borderColor: T.lineHi, backgroundColor: A.bg(0.92), alignItems: 'center', justifyContent: 'center' }, doll && DOLL_CAP, style]}>
        <Text style={font(Math.max(FS.xs, size * 0.56), '800', { color: doll ? PAL.ink : T.ink, lineHeight: u(size * 0.7) })}>{t}</Text>
      </View>
    );
  }
  const [t, c] = face[fam];
  return (
    <View pointerEvents="none" style={[{ width: u(size), height: u(size), borderRadius: u(size / 2), backgroundColor: A.bg(0.95), borderWidth: 1.5, borderColor: c, alignItems: 'center', justifyContent: 'center' }, doll && { ...DOLL_CAP, backgroundColor: c, borderBottomColor: mix(c, PAL.ink, 0.45) }, style]}>
      <Text style={font(Math.max(FS.xs, size * 0.6), '900', { color: doll ? PAL.ink : c, lineHeight: u(size * 0.75) })}>{t}</Text>
    </View>
  );
}

/** A tool's prompt where the keyboard and a controller differ (decision 205: the letters are for things and choices, so a
 *  controller keeps its tools on the bumpers and the d-pad). */
export function ToolGlyph({ keys, pad, size = 16, style }: { keys: PadBtn; pad: PadBtn; size?: number; style?: ViewStyle }) {
  return <PadGlyph btn={usePadPrompts() === 'keys' ? keys : pad} size={size} style={style} />;
}

/** Ⓐ on the corner of whatever the gold ring is on: what pressing will press. Not where it does nothing. */
export function RingPrompt() {
  const rect = useSyncExternalStore(nav.subscribe, () => (nav.visible && nav.canPress() ? nav.rect : null), () => null);
  // While you place a waypoint, Ⓐ belongs to the map's cursor.
  const aiming = useGame((x) => !!x.mapAim && !x.settingsOpen);
  if (!rect || aiming) return null;
  return <PadGlyph btn="a" size={18} style={{ position: 'absolute', left: rect.x + rect.w - u(11), top: rect.y - u(9), zIndex: 49 }} />;
}
