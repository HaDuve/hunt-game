// Thumb-stick controls (decision 116): a floating joystick under the left thumb (it appears wherever you put your thumb
// down in the lower left) and an Act button under the right thumb that names what it will act on. Taps elsewhere on the
// map still work as usual. The zone and the button sit at a fixed place (QA notes: they used to ride up and down with the
// dock): in the clear row the dock keeps above its tool row, or in the screen margins beside the dock on wide screens.
import { useRef, useState } from 'react';
import { GestureResponderEvent, Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { C, T, font, grad } from './theme';
import { Icon } from './Icon';
import { fadeIn } from './anim';

const R = 52;
/** The clear row the dock keeps for the stick and Act button. */
export const THUMB_ROW = 150;
/** Margin beside the dock wide enough to hold the stick zone and Act button instead. */
export const THUMB_SIDE = 150;

/** `width`: the screen, or the margin beside the dock when `side`. `bottom`: the top of the dock's tool row. */
export function Thumbs({ width, bottom, side }: { width: number; bottom: number; side: boolean }) {
  const g = useGameObj();
  const ui = useGame((x) => {
    const on = x.settings.controls === 'thumbs' && x.started && x.screen === 'none' && !x.s.result && !x.s.travel && !x.overview && !x.departFx && !x.flags.deploying && !x.paused();
    if (!on) return null;
    const m = x.curMenu(), it = m?.items[Math.min(x.menuSel, m.items.length - 1)];
    const t = m ? null : x.actTarget();
    return { pick: it ? { icon: it.icon, label: it.label.split(' · ')[0], locked: !!it.locked } : null, t: t ? { icon: t.icon, label: t.label } : null, busy: !!(x.s.runner.sleep || x.s.runner.hiding || x.s.runner.idle) };
  });
  const [stick, setStick] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);
  const origin = useRef({ x: 0, y: 0, px: 0, py: 0 });
  if (!ui) return null;
  const zoneH = side ? 230 : THUMB_ROW, zoneW = side ? width : Math.min(width * 0.55, 300);
  const move = (e: GestureResponderEvent) => {
    let dx = e.nativeEvent.pageX - origin.current.px, dy = e.nativeEvent.pageY - origin.current.py;
    const m = Math.hypot(dx, dy);
    if (m > R) { dx = (dx / m) * R; dy = (dy / m) * R; }
    setStick({ ox: origin.current.x, oy: origin.current.y, dx, dy });
    g.steer(dx / R, dy / R);
  };
  const end = () => { setStick(null); g.steer(0, 0); };
  // With a menu up, Act confirms the highlighted choice (the sheet's own buttons still take taps).
  const act = ui.pick && !ui.pick.locked ? ui.pick : ui.pick ? null : ui.t ?? (ui.busy ? { icon: '✋', label: 'Get up' } : null);
  return (
    <>
      <View
        style={{ position: 'absolute', left: 0, bottom, width: zoneW, height: zoneH }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => { origin.current = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, px: e.nativeEvent.pageX, py: e.nativeEvent.pageY }; setStick({ ox: origin.current.x, oy: origin.current.y, dx: 0, dy: 0 }); }}
        onResponderMove={move}
        onResponderRelease={end}
        onResponderTerminate={end}>
        {stick ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: stick.ox - R, top: stick.oy - R, width: R * 2, height: R * 2, borderRadius: R, backgroundColor: 'rgba(10,13,18,.35)', borderWidth: 2, borderColor: 'rgba(255,255,255,.35)' }}>
            <View style={[{ position: 'absolute', left: R - 24 + stick.dx - 2, top: R - 24 + stick.dy - 2, width: 48, height: 48, borderRadius: 24, boxShadow: '0 4px 14px #0008' }, grad('radial-gradient(circle at 40% 35%, #f4f7fa, #9aa7b8)')]} />
          </View>
        ) : (
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: Math.max(8, Math.min(34, zoneW / 2 - R)), bottom: (Math.min(zoneH, THUMB_ROW) - R * 2) / 2, width: R * 2, height: R * 2, borderRadius: R, borderWidth: 2, borderColor: 'rgba(255,255,255,.18)', alignItems: 'center', justifyContent: 'center' }, fadeIn(300)]}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,.16)' }} />
          </Animated.View>
        )}
      </View>
      <View pointerEvents="box-none" style={{ position: 'absolute', right: side ? Math.max(8, width / 2 - 60) : 22, bottom: bottom + 14, width: 120, alignItems: 'center', gap: 6 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={act ? act.label : 'Nothing to act on'} onPress={() => g.act()}
          style={({ pressed }) => [{ width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', boxShadow: act ? `0 8px 22px rgba(0,0,0,.5), 0 0 0 1px ${T.cyan}55, inset 0 1px 0 rgba(255,255,255,.12)` : undefined, borderWidth: act ? 1.5 : 2, borderColor: act ? T.cyan : 'rgba(255,255,255,.2)', outlineStyle: 'none' } as never,
            act ? grad('linear-gradient(180deg, rgba(30,40,54,.92), rgba(12,16,22,.94))') : { backgroundColor: 'rgba(10,13,18,.4)' }, pressed && { transform: [{ scale: 0.93 }] }]}>
          <Icon e={act?.icon ?? 'hand'} size={32} color={act ? T.cyan : 'rgba(238,242,246,.5)'} />
        </Pressable>
        <Text numberOfLines={1} style={font(11.5, '700', { color: act ? C.ink : C.muted, maxWidth: 120, textShadowColor: '#000', textShadowRadius: 4 })}>{act?.label ?? 'Act'}</Text>
      </View>
    </>
  );
}
