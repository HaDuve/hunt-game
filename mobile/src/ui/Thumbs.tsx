// Thumb controls (decisions 116, 205): a floating joystick under the left thumb (it appears wherever you put your thumb down
// in the lower left) and an empty area under the right thumb that reads swipes (game/swipe.ts): a tap does what
// the mark on the city says, up and held sprints, left opens the hacks, right the map, down goes back. Taps elsewhere on the map
// still work as usual. Both zones sit at a fixed place: in the clear row the dock keeps above its tool row, or in the
// screen margins beside the dock on wide screens.
// What a tap does stands on the thing itself (Mark.tsx), so nothing here ever changes under your thumb.
// Both thumbs work at once: one parent reads every raw touch by its id. React Native's responder only ever follows one
// finger, and Android sends a second finger's touches to whatever the first one pressed, so neither zone listens itself.
import { useEffect, useRef, useState } from 'react';
import { GestureResponderEvent, Platform, Text, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { A, DOLL, grad, RAW, T, type, u, uiScale, useViewport } from './theme';
import { PILL_BESIDE } from '../game/pill';
import { Icon } from './Icon';
import { stickBase, stickCap, token } from './hudLook';
import { fadeIn, spin } from './anim';
import { feel } from './feel';
import { SEEN_TONE } from './Mark';
import type { Seen } from '../../../src/survival/flow';
import { SwipeReader, SWIPE, type Swipe } from '../game/swipe';
import { JOKER_DEFS } from '../../../src/survival/jokers';
import { CAT } from '../../../src/survival/names';
import { t } from '../../../src/survival/i18n';

const R = 52;
/** The clear row the dock keeps for the stick and the right-thumb area . */
export const THUMB_ROW = 222;
/** The right-thumb area's width: what a thumb reaches without stretching. */
export const THUMB_AREA = 228;
/** Margin beside the dock wide enough to hold the stick zone and right-thumb area instead. */
export const THUMB_SIDE = THUMB_AREA + 16;

/** The four ways a right-thumb swipe goes, each drawn until you have used it twice (profile.ts), and again while the thumb rests. */
const WAYS: readonly Swipe[] = ['sprint', 'hacks', 'map', 'back'];
const RECALL_MS = 300;

/** `width`: the screen, or the margin beside the dock when `side`. `bottom`: the top of the dock's tool row. */
export function Thumbs({ width, bottom, side }: { width: number; bottom: number; side: boolean }) {
  // On a low screen a first-time tip stands where the thumbs do: they step aside, so its buttons take the tap.
  const g = useGameObj(), low = useViewport().height < PILL_BESIDE;
  const ui = useGame((x) => {
    const on = x.thumbsOn && !(low && x.tip) && x.started && x.screen === 'none' && !x.s.result && !x.s.travel && !x.overview && !x.departFx && !x.arriveFx && !x.flags.deploying && !x.paused();
    if (!on) return null;
    // The scout drone is up: the thumb lands it, and only the ways that still do something else are drawn.
    if (x.s.scout) return { flying: true, known: WAYS.filter((w) => w === 'sprint' || w === 'back' || x.profile.knowsSwipe(w)), step: { icon: JOKER_DEFS.scout.icon, word: t('Land'), seen: 'cover' as Seen, going: false, says: true } };
    const m = x.mark();
    return { flying: false, known: WAYS.filter((w) => x.plain || x.profile.knowsSwipe(w)), step: m && !m.step.tells && (m.progress === null || m.going || m.step.id === 'up' || m.step.id === 'flee') ? { icon: m.step.icon, word: m.step.word, seen: m.step.seen, going: !!m.going } : null };
  });
  const noHacks = useGame((x) => !x.rules.hacks);
  const [stick, setStick] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);
  /** What the right thumb is doing, for the picture: down, or the swipe it became. */
  const [thumb, setThumb] = useState<Swipe | 'down' | null>(null);
  /** The thumb has rested a moment: every way shows again, learned or not. */
  const [recall, setRecall] = useState(false);
  const rest = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unrest = () => { if (rest.current) clearTimeout(rest.current); rest.current = null; };
  const left = useRef<{ id: number; x: number; y: number; px: number; py: number } | null>(null);
  const right = useRef<{ id: number } | null>(null);
  const reader = useRef(new SwipeReader()).current;
  /** Where this layer's top sits on screen, in screen points. */
  const top = useRef(0);
  const dropRight = () => {
    right.current = null; reader.cancel(); g.thumbSprint(false); setThumb(null); unrest(); setRecall(false);
  };
  const dropLeft = () => { left.current = null; setStick(null); g.steer(0, 0); };
  // Gone mid-push (a cover took the screen): let go, so the hero never walks or sprints on by itself.
  const on = !!ui;
  useEffect(() => { if (!on) { dropLeft(); dropRight(); } }, [on, g]);
  useEffect(() => () => { unrest(); g.steer(0, 0); g.thumbSprint(false); }, [g]);
  if (!ui) return null;
  const zoneH = THUMB_ROW, zoneW = side ? width : Math.max(120, Math.min(width - THUMB_AREA - 16, 300));

  const did = (s: Swipe | null) => {
    if (!s || (s === 'sprint' && g.s.scout)) return;
    setThumb(s === 'act' ? null : s);
    unrest();
    if (s === 'act') { g.act(); return; }
    g.profile.usedSwipe(s);
    feel.haptic(10);
    if (s === 'sprint') g.thumbSprint(true);
    else if (s === 'hacks') g.openJokers();
    else if (s === 'map') g.toggleMap();
    else g.stop();
  };
  const touches = (e: GestureResponderEvent) => Array.from(e.nativeEvent.changedTouches as unknown as ArrayLike<{ identifier: number | string; pageX: number; pageY: number }>)
    // Touches come in screen points; the zones work in design points.
    .map((c) => ({ id: Number(c.identifier), x: c.pageX / uiScale(), y: c.pageY / uiScale() }));
  const start = (e: GestureResponderEvent) => {
    for (const c of touches(e)) {
      if (c.x < zoneW) {
        if (left.current) continue;
        const y = c.y - top.current / uiScale();
        left.current = { id: c.id, x: c.x, y, px: c.x, py: c.y };
        setStick({ ox: c.x, oy: y, dx: 0, dy: 0 });
      } else if (!right.current) {
        right.current = { id: c.id };
        reader.start(c.x, c.y, Date.now()); setThumb('down');
        unrest(); rest.current = setTimeout(() => setRecall(true), RECALL_MS);
      }
    }
  };
  const move = (e: GestureResponderEvent) => {
    for (const c of touches(e)) {
      const o = left.current, r = right.current;
      if (o && c.id === o.id) {
        let dx = c.x - o.px, dy = c.y - o.py;
        const m = Math.hypot(dx, dy);
        // Past the rim the stick's base follows your thumb (owner, Dec 2026: direct movement), so turning round is instant
        // instead of dragging the thumb all the way back across a fixed base.
        if (m > R) {
          const k = (m - R) / m;
          o.px += dx * k; o.py += dy * k; o.x += dx * k; o.y += dy * k;
          dx -= dx * k; dy -= dy * k;
        }
        setStick({ ox: o.x, oy: o.y, dx, dy });
        g.steer(dx / R, dy / R);
      } else if (r && c.id === r.id) {
        did(reader.move(c.x, c.y));
      }
    }
  };
  const end = (e: GestureResponderEvent, lost = false) => {
    for (const c of touches(e)) {
      if (left.current?.id === c.id) dropLeft();
      else if (right.current?.id === c.id) {
        const s = lost ? null : reader.end(Date.now());
        dropRight(); did(s);
      }
    }
  };
  const area = { position: 'absolute', right: u(side ? Math.max(8, (width - THUMB_AREA) / 2) : 8), bottom: u(4), width: u(THUMB_AREA), height: u(THUMB_ROW - 8) } as const;
  return (
    <View pointerEvents="box-none" onLayout={(e) => { top.current = e.nativeEvent.layout.y; }}
      style={{ position: 'absolute', left: 0, right: 0, bottom: u(bottom), height: u(zoneH) }}
      onTouchStart={start} onTouchMove={move} onTouchEnd={(e) => end(e)} onTouchCancel={(e) => end(e, true)}>
      {/* Not collapsable: with only a place and a size, the apps would leave this view out and the thumb would land on the city behind. */}
      <View testID="stick-zone" collapsable={false} style={[{ position: 'absolute', left: 0, bottom: 0, width: u(zoneW), height: u(zoneH) }, NO_SCROLL]}>
        {stick ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: u(stick.ox - R), top: u(stick.oy - R), width: u(R * 2), height: u(R * 2), borderRadius: u(R), backgroundColor: A.bg(0.35), borderWidth: 2, borderColor: A.white(0.35), ...(DOLL ? stickBase(true) : null) }}>
            <View style={[{ position: 'absolute', left: u(R - 24 + stick.dx - 2), top: u(R - 24 + stick.dy - 2), width: u(48), height: u(48), borderRadius: u(24), boxShadow: `0 4px 14px ${RAW.shadowHalf}` }, DOLL ? stickCap() : grad(`radial-gradient(circle at 40% 35%, ${RAW.xf4f7fa}, ${RAW.x9aa7b8})`)]} />
          </View>
        ) : (
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: u(Math.max(8, Math.min(34, zoneW / 2 - R))), bottom: u((Math.min(zoneH, THUMB_ROW) - R * 2) / 2), width: u(R * 2), height: u(R * 2), borderRadius: u(R), borderWidth: 2, borderColor: A.white(0.18), alignItems: 'center', justifyContent: 'center' }, DOLL ? stickBase(false) : null, fadeIn(300)]}>
            <View style={[{ width: u(40), height: u(40), borderRadius: u(20), backgroundColor: A.white(0.16) }, DOLL ? { ...stickCap(), opacity: 0.8 } : null]} />
          </Animated.View>
        )}
      </View>
      <SwipeArea style={area} step={ui.step} thumb={thumb} known={recall ? ui.flying ? ['sprint', 'back'] : [] : ui.known} noHacks={noHacks} onAct={() => g.act()} />
    </View>
  );
}
/** The browser must not scroll, zoom or select while a thumb is on a zone. */
const NO_SCROLL = (Platform.OS === 'web' ? { touchAction: 'none', userSelect: 'none', WebkitTouchCallout: 'none' } : {}) as ViewStyle;

/** The right thumb's area: what a tap does in the middle, and faintly, what lies each way you don't know yet. The way you
 *  swiped lights up. With every way `known` only the circle is left, with no frame round it. */
export function SwipeArea({ style, step, thumb, known, noHacks, onAct }: { style: object; step: { icon: string; word: string; seen: Seen; /** Taken: you are walking up to it. */ going: boolean; /** Its word stands under the icon. */ says?: boolean } | null; thumb: Swipe | 'down' | null; known: readonly Swipe[]; /** Quick play has none: that way is never drawn. */ noHacks?: boolean; onAct: () => void }) {
  const way = (s: Swipe, icon: string, arrow: string, at: ViewStyle, row: boolean) => {
    const lit = thumb === s;
    if ((!lit && known.includes(s)) || (noHacks && s === 'hacks')) return null;
    return (
      <View key={s} style={[{ position: 'absolute', flexDirection: row ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', gap: u(3), opacity: lit ? 1 : 0.6 }, at]}>
        <View style={arrow === 'up' ? { transform: [{ rotate: '180deg' }] } : null}><Icon e={arrow === 'up' ? 'chevD' : arrow} size="sm" color={lit ? T.pick : T.ink} /></View>
        <Icon e={icon} size="lg" color={lit ? T.pick : T.ink} />
      </View>
    );
  };
  const mid = (THUMB_ROW - 8) / 2, all = WAYS.every((w) => known.includes(w));
  return (
    <View accessible accessibilityRole="button" accessibilityLabel={step ? step.word : t('Nothing in reach')} accessibilityHint={noHacks ? t('Swipe up and hold to sprint, right for the map, down to go back.') : t('Swipe up and hold to sprint, left for hacks, right for the map, down to go back.')} onAccessibilityTap={onAct}
      style={[style, all ? null : { borderRadius: u(24), backgroundColor: A.bg(thumb ? 0.42 : 0.26) }, NO_SCROLL]}>
      <View pointerEvents="none" style={{ flex: 1 }}>
        {way('sprint', 'shoe', 'up', { left: 0, right: 0, top: u(8) }, false)}
        {way('hacks', CAT.joker.glyph, 'chevL', { left: u(10), top: u(mid - 32), height: u(40) }, true)}
        <View style={{ position: 'absolute', right: u(10), top: u(mid - 32), height: u(40), flexDirection: 'row-reverse' }}>{way('map', 'map', 'chevR', { position: 'relative', flexDirection: 'row-reverse' }, true)}</View>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: u(5), alignItems: 'center' }}>{way('back', 'close', 'chevD', { position: 'relative' }, true)}</View>
        <View style={{ position: 'absolute', left: 0, right: 0, top: u(mid - 32), alignItems: 'center' }}>
          <View style={[{ width: u(64), height: u(64), borderRadius: u(32), alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: step ? SEEN_TONE[step.seen] : A.white(0.2), backgroundColor: A.bg(0.5) }, DOLL ? token(64, step ? SEEN_TONE[step.seen] : undefined) : null]}>
            <Icon e={step?.icon ?? 'hand'} size={step?.says ? 'lg' : 'xl'} color={step ? T.ink : A.ink(0.5)} />
            {step?.says ? <Text style={type.label('xs')}>{step.word}</Text> : null}
            {step?.going ? <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: u(-7), top: u(-7), width: u(74), height: u(74), borderRadius: u(37), borderWidth: u(4), borderColor: 'transparent', borderTopColor: SEEN_TONE[step.seen], borderRightColor: SEEN_TONE[step.seen] }, spin]} /> : null}
          </View>
        </View>
      </View>
    </View>
  );
}
