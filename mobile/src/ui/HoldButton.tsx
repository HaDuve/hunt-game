// Press and hold to confirm (decision 87): a bar fills over 750 ms with a rising tone; let go early to cancel.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import * as sfx from '../../../src/survival/audio';
import { font, grad } from './theme';
import { shake } from './anim';

const HOLD_MS = 750;
export function HoldButton({ onDone, label }: { onDone: () => void; label: string }) {
  const [p, setP] = useState(0);
  const [state, setState] = useState<'idle' | 'down' | 'done'>('idle');
  const t0 = useRef(0), raf = useRef(0), stop = useRef<() => void>(() => {});
  const finish = () => { cancelAnimationFrame(raf.current); stop.current(); setState('done'); setP(1); sfx.buzz(50); onDone(); };
  const down = () => {
    if (t0.current || state === 'done') return;
    sfx.unlock(); t0.current = Date.now(); stop.current = sfx.riser(HOLD_MS / 1000); setState('down');
    const frame = () => { const k = Math.min(1, (Date.now() - t0.current) / HOLD_MS); setP(k); if (k >= 1) { finish(); return; } raf.current = requestAnimationFrame(frame); };
    raf.current = requestAnimationFrame(frame);
  };
  const up = () => { if (!t0.current || state === 'done') return; cancelAnimationFrame(raf.current); stop.current(); t0.current = 0; setState('idle'); setP(0); };
  useEffect(() => () => { cancelAnimationFrame(raf.current); stop.current(); }, []);
  // Keyboard in the browser: Enter or Space deploys at once.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const k = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && state !== 'done') { e.preventDefault(); setState('done'); onDone(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [state, onDone]);
  const lit = state !== 'idle';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Press and hold" onPressIn={down} onPressOut={up} onAccessibilityAction={() => onDone()} accessibilityActions={[{ name: 'activate' }]}>
      <Animated.View style={[{ borderRadius: 14, padding: 15, overflow: 'hidden', alignItems: 'center', backgroundColor: '#0f2a1c', boxShadow: state === 'done' ? '0 0 0 4px #3ddc8466, 0 0 40px #3ddc84' : 'inset 0 0 0 2px #3ddc84, 0 10px 30px #000000aa' }, state === 'down' ? shake : null]}>
        <View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${p * 100}%` }, grad('linear-gradient(90deg, #23c26e, #5cf0a0)')]} />
        <Text style={font(15, '800', { color: lit ? '#04301a' : '#c9ffe0', letterSpacing: 3, textTransform: 'uppercase' })}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}
