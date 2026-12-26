// The one mark (decision 209): a pill on the thing you face that says what the next tap does. Icon, word, what you gain
// (mint), what it may cost (red), and a dot for each step still to come. With a mouse it sits on what you point at, near or far. The edge says how the step looks to somebody who
// sees you: green cover, white neutral, amber odd, red a crime. The ring round the icon fills while a step is under way and breathes on one
// that runs on. Nothing to do here: no mark.
import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import type { GameMark } from '../game/game';
import type { Seen } from '../../../src/survival/flow';
import { PAL } from '../../../src/survival/dollhouse/look';
import { t } from '../../../src/survival/i18n';
import { breathe, pop } from './anim';
import { PadGlyph, usePadPrompts } from './glyphs';
import { Icon } from './Icon';
import { A, FS, IC, RAW, T, font, r, u, ut } from './theme';
import { useGame, useGameObj } from './useGame';

export const SEEN_TONE: Record<Seen, string> = { cover: T.mint, neutral: PAL.cream, odd: T.warn, crime: T.danger };
const SIZE = 44, R = 20, L = 2 * Math.PI * R;

export type MarkView = Pick<GameMark, 'left' | 'progress'> & { id: string; icon: string; word: string; gain: string; loss: string; seen: Seen; runs: boolean };
export const viewOf = (m: GameMark): MarkView => ({ id: m.step.id, icon: m.step.icon, word: m.step.word, gain: m.step.gain, loss: m.step.loss, seen: m.step.seen, runs: !!m.step.runs, left: m.left, progress: m.progress });

/** The pill itself. */
export function MarkPill({ m, onPress }: { m: MarkView; onPress: () => void }) {
  const tone = SEEN_TONE[m.seen], pad = usePadPrompts();
  const p = m.progress, says = [m.word, m.gain && `+ ${m.gain}`, m.loss && `− ${m.loss}`].filter(Boolean).join('. ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={says} onPress={onPress} hitSlop={6} focusable={false}
      style={({ pressed }) => [{ cursor: 'pointer' } as never, { flexDirection: 'row', alignItems: 'center', gap: u(8), padding: u(4), paddingRight: u(14), borderRadius: r.pill, borderWidth: 2.5, borderColor: tone, backgroundColor: A.bg(0.93), boxShadow: `0 ${u(4)}px ${u(14)}px ${A.black(0.45)}`, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
      <View style={{ width: u(SIZE), height: u(SIZE), alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: u(SIZE), height: u(SIZE) }, m.runs && p === null ? breathe : null]}>
          <Svg width={u(SIZE)} height={u(SIZE)} viewBox={`0 0 ${SIZE} ${SIZE}`}>
            <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill={PAL.ink} stroke={tone} strokeOpacity={p === null ? 1 : 0.25} strokeWidth={3} />
            {p === null ? null : <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke={tone} strokeWidth={3.5} strokeLinecap="round" strokeDasharray={`${L} ${L}`} strokeDashoffset={L * (1 - p)} transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`} />}
          </Svg>
        </Animated.View>
        <Icon e={m.icon} size={IC.xl} color={T.ink} />
        {pad ? <PadGlyph btn="a" size={18} style={{ position: 'absolute', left: u(-7), top: u(-7) }} /> : null}
      </View>
      <View style={{ flexShrink: 1 }}>
        <Text numberOfLines={1} style={font('lg', '800', { color: RAW.white })}>{m.word}</Text>
        {m.gain ? <Text numberOfLines={2} style={font('sm', '700', { color: T.mint })}>{`+ ${m.gain}`}</Text> : null}
        {m.loss ? <Text numberOfLines={2} style={font('sm', '700', { color: T.dangerSoft })}>{`− ${m.loss}`}</Text> : null}
        {m.left ? <View accessibilityLabel={t('{0} more after this', m.left)} style={{ flexDirection: 'row', gap: u(4), marginTop: u(3) }}>{Array.from({ length: Math.min(5, m.left) }, (_, i) => <View key={i} style={{ width: u(5), height: u(5), borderRadius: u(3), backgroundColor: A.white(0.6) }} />)}</View> : null}
      </View>
    </Pressable>
  );
}

const useShown = () => useGame((x) => x.started && x.screen === 'none' && !x.s.result && !x.s.travel && !x.overview && !x.tip && !x.departFx && !x.arriveFx && !x.paused());
/** A right click on the pill is one on the city: it does what the pill says, with no browser menu. */
const rightClick = (act: () => void) => (Platform.OS === 'web' ? { onContextMenu: (e: Event) => e.preventDefault(), onMouseDown: (e: MouseEvent) => { if (e.button === 2) act(); } } : null) as object | null;
/** Pinned to its thing over the moving city. */
export function CityMark({ width }: { width: number }) { return useShown() ? <Pinned width={width} /> : null; }
function Pinned({ width }: { width: number }) {
  const g = useGameObj();
  const m = useGame((x) => { const k = x.shown(); return k ? { ...viewOf(k), hover: !!k.hover } : null; });
  const [at, setAt] = useState<{ x: number; y: number; below?: boolean } | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  // The city moves under it every frame; nothing re-renders while it stands still.
  useEffect(() => {
    let raf = 0, was = '';
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const k = g.shown(), p = k && g.markAt(k), key = p ? `${Math.round(p.x)},${Math.round(p.y)},${p.below ? 1 : 0}` : '';
      if (key !== was) { was = key; setAt(p); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [g]);
  if (!m || !at) return null;
  // Screen points from here on: always whole on the city, between the top bar and the dock.
  const tail = u(12), edge = u(8), v = g.view;
  const x = Math.max(edge + box.w / 2, Math.min(width - edge - box.w / 2, at.x));
  // `y`: the pill's tip. Below a room the pill hangs from it, elsewhere it stands on its thing.
  const y = at.below ? Math.max(v.top + edge, Math.min(v.bottom - edge - tail - box.h, at.y)) : Math.max(v.top + box.h + tail + edge, Math.min(v.bottom - edge, at.y));
  const tx = Math.max(x - box.w / 2 + u(24), Math.min(x + box.w / 2 - u(24), at.x));
  // Over what the mouse points at it only tells: the mouse goes on to the city under it (or the mark would vanish under it).
  const touch = m.hover ? 'none' : 'box-none';
  return (
    <View pointerEvents={touch} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: tx - u(1.5), top: at.below ? y : y - tail, width: u(3), height: tail, borderRadius: u(2), backgroundColor: SEEN_TONE[m.seen], opacity: box.w ? 1 : 0 }} />
      <View pointerEvents={touch} {...rightClick(() => g.tap(at.x, at.y, 'interact'))} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (Math.abs(w - box.w) > 0.5 || Math.abs(h - box.h) > 0.5) setBox({ w, h }); }}
        style={[{ position: 'absolute', left: x - box.w / 2, top: at.below ? y + tail : y - tail - box.h, maxWidth: Math.min(width - edge * 2, u(290)), opacity: box.w ? 1 : 0 }, Platform.OS === 'web' ? ({ width: 'max-content' } as never) : null]}>
        <Animated.View key={m.id} style={pop()}><MarkPill m={m} onPress={() => g.act()} /></Animated.View>
      </View>
    </View>
  );
}
