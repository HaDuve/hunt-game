// Press and hold to confirm (decision 87): a bar fills over 750 ms with a charging sound; let go early to cancel.
// Built on the responder system rather than Pressable so a scroll view around it can't steal a slightly moving
// finger mid-hold, and with text selection, the long-press callout and the context menu off in browsers.
import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import * as sfx from '../../../src/survival/audio';
import { font, grad } from './theme';
import { shake } from './anim';

const HOLD_MS = 750;
const noSelect = Platform.OS === 'web' ? ({ userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'none', cursor: 'pointer' } as never) : null;

export function HoldButton({ onDone, label }: { onDone: () => void; label: string }) {
  const [p, setP] = useState(0);
  const [state, setState] = useState<'idle' | 'down' | 'done'>('idle');
  const t0 = useRef(0), raf = useRef(0), stop = useRef<() => void>(() => {}), done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    cancelAnimationFrame(raf.current); stop.current();
    setState('done'); setP(1); sfx.buzz(50); onDone();
  };
  const down = () => {
    if (t0.current || done.current) return;
    sfx.unlock(); sfx.buzz(15);
    t0.current = Date.now(); stop.current = sfx.holdCharge(HOLD_MS / 1000); setState('down');
    const frame = () => { const k = Math.min(1, (Date.now() - t0.current) / HOLD_MS); setP(k); if (k >= 1) { finish(); return; } raf.current = requestAnimationFrame(frame); };
    raf.current = requestAnimationFrame(frame);
  };
  const up = () => { if (!t0.current || done.current) return; cancelAnimationFrame(raf.current); stop.current(); t0.current = 0; setState('idle'); setP(0); };
  useEffect(() => () => { cancelAnimationFrame(raf.current); stop.current(); }, []);
  // Keyboard in the browser: Enter or Space deploys at once.
  const ref = useRef<unknown>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const k = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && !done.current) { e.preventDefault(); finish(); } };
    window.addEventListener('keydown', k);
    // No right-click / long-press menu on the button.
    const el = ref.current as unknown as HTMLElement | null;
    const menu = (e: Event) => e.preventDefault();
    el?.addEventListener?.('contextmenu', menu);
    return () => { window.removeEventListener('keydown', k); el?.removeEventListener?.('contextmenu', menu); };
  });
  const lit = state !== 'idle';
  return (
    <View ref={ref as never} accessible accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Press and hold"
      accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => finish()}
      onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={down} onResponderRelease={up} onResponderTerminate={up}
      style={noSelect}>
      <Animated.View pointerEvents="none" style={[{ borderRadius: 14, padding: 15, overflow: 'hidden', alignItems: 'center', backgroundColor: '#0f2a1c', boxShadow: state === 'done' ? '0 0 0 4px #3ddc8466, 0 0 40px #3ddc84' : 'inset 0 0 0 2px #3ddc84, 0 10px 30px #000000aa' } as never, state === 'down' ? shake : null]}>
        <View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${p * 100}%` }, grad('linear-gradient(90deg, #23c26e, #5cf0a0)')]} />
        <Text selectable={false} style={[font(15, '800', { color: lit ? '#04301a' : '#c9ffe0', letterSpacing: 3, textTransform: 'uppercase' }), noSelect]}>{label}</Text>
      </Animated.View>
    </View>
  );
}
