// Press and hold to confirm (decision 87): a bar fills over 750 ms under a charge-up sound that starts on
// the press itself; let go early to cancel. The press is held with the raw responder so a scroll view or
// a browser text selection can never take it away mid-hold.
import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import * as sfx from '../../../src/survival/audio';
import { A, DOLL, font, grad, r, RAW, T, u, word } from './theme';
import { Icon } from './Icon';
import { Brackets } from './kit';
import { hudKey } from './hudLook';
import { shake } from './anim';
import { RING, useFocusable } from './focus';
import { t } from '../../../src/survival/i18n';

const HOLD_MS = 750;
/** No selection, no iOS callout, no browser gesture handling on the button (web only). */
const NO_SELECT = Platform.OS === 'web' ? ({ userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'none', cursor: 'pointer' } as object) : {};

/** `danger`: coral, for a step that can't be undone (erasing a save, decision 151): a longer hold, the trash can, and
 *  Enter or Space never shortcut it. `ms`: hold length. `autoFocus`: whether a controller lands on it first. */
export function HoldButton({ onDone, label, danger, ms = danger ? 2000 : HOLD_MS, autoFocus = !danger }: { onDone: () => void; label: string; danger?: boolean; ms?: number; autoFocus?: boolean }) {
  const tone = danger ? T.coral : T.amber, deep = danger ? T.coralDeep : T.amberDeep, ink = danger ? RAW.white : T.amberInk;
  const [p, setP] = useState(0);
  const [state, setState] = useState<'idle' | 'down' | 'done'>('idle');
  const t0 = useRef(0), raf = useRef(0), stop = useRef<(done: boolean) => void>(() => {}), doneRef = useRef(false);
  const finish = () => {
    cancelAnimationFrame(raf.current); stop.current(true); stop.current = () => {};
    doneRef.current = true; setState('done'); setP(1); sfx.buzz(50); onDone();
  };
  const down = () => {
    if (t0.current || doneRef.current) return;
    sfx.unlock(); sfx.buzz(12);
    t0.current = Date.now(); stop.current = sfx.charge(ms / 1000); setState('down');
    const frame = () => { const k = Math.min(1, (Date.now() - t0.current) / ms); setP(k); if (k >= 1) { finish(); return; } raf.current = requestAnimationFrame(frame); };
    raf.current = requestAnimationFrame(frame);
  };
  const up = () => {
    if (!t0.current || doneRef.current) return;
    cancelAnimationFrame(raf.current); stop.current(false); stop.current = () => {};
    t0.current = 0; setState('idle'); setP(0);
  };
  useEffect(() => () => { cancelAnimationFrame(raf.current); stop.current(false); }, []);
  // Browser: native pointer events with pointer capture. The responder system ends a touch as soon as the
  // browser's long-press starts a selection; this way nothing but lifting the finger ends the hold.
  const host = useRef<unknown>(null);
  const downRef = useRef(down), upRef = useRef(up);
  downRef.current = down; upRef.current = up;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = host.current as unknown as HTMLElement | null;
    if (!el) return;
    const pd = (e: PointerEvent) => { if (e.button > 0) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* old browser */ } downRef.current(); };
    const pu = () => upRef.current();
    const block = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', pd);
    el.addEventListener('pointerup', pu); el.addEventListener('pointercancel', pu); el.addEventListener('lostpointercapture', pu);
    el.addEventListener('touchstart', block, { passive: false }); el.addEventListener('contextmenu', block); el.addEventListener('selectstart', block);
    return () => {
      el.removeEventListener('pointerdown', pd);
      el.removeEventListener('pointerup', pu); el.removeEventListener('pointercancel', pu); el.removeEventListener('lostpointercapture', pu);
      el.removeEventListener('touchstart', block); el.removeEventListener('contextmenu', block); el.removeEventListener('selectstart', block);
    };
  }, []);
  // Browser: Enter or Space deploys at once; a long press never opens the context menu.
  useEffect(() => {
    if (Platform.OS !== 'web' || danger) return;
    const k = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && !doneRef.current) { e.preventDefault(); doneRef.current = true; setState('done'); onDone(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onDone, danger]);
  // Deploying is a screen's main button: solid amber like every other, darker amber filling it. Erasing stays an outline.
  const solid = DOLL && !danger, lit = solid || state !== 'idle';
  // A controller holds Ⓐ on it the same way (decision 118).
  const pad = useFocusable({ press: () => {}, hold: { down: () => downRef.current(), up: () => upRef.current() }, autoFocus });
  const setHost = (el: unknown) => { host.current = el; pad.ref.current = el; };
  return (
    <View
      accessible accessibilityRole="button" accessibilityLabel={label} accessibilityHint={t('Press and hold')}
      accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => { if (!doneRef.current) { doneRef.current = true; setState('done'); onDone(); } }}
      ref={setHost as never}
      {...(Platform.OS === 'web' ? {} : {
        onStartShouldSetResponder: () => true, onMoveShouldSetResponder: () => true, onResponderTerminationRequest: () => false,
        onResponderGrant: down, onResponderRelease: up, onResponderTerminate: up,
      })}
      style={NO_SELECT}>
      <Animated.View style={[{ borderRadius: u(r.xs), minHeight: u(60), paddingHorizontal: u(16), overflow: 'hidden', alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: u(8), backgroundColor: `${tone}24`, borderWidth: 1.5, borderColor: tone, boxShadow: state === 'done' ? `0 0 0 4px ${tone}55, 0 0 40px ${tone}88` : `0 10px 30px ${A.black(0.6)}, 0 0 24px ${tone}22, inset 0 1px 0 ${A.white(0.12)}` }, DOLL ? { ...hudKey({ tone, lit: solid, down: state === 'down' }, 18), ...(state === 'done' ? { boxShadow: `0 0 0 4px ${tone}55, 0 0 32px ${tone}88` } : null) } : null, state === 'down' ? shake : null, pad.focused && state !== 'done' && RING]}>
        <View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${p * 100}%` }, solid ? { backgroundColor: deep } : grad(`linear-gradient(90deg, ${deep}, ${tone} 85%, ${danger ? T.dangerPale : RAW.xffe08a})`)]} />
        {solid ? null : <Brackets color={tone} len={9} weight={2} />}
        {/* No words (decision 141): a finger pressing, and the bar filling under it is the "hold". */}
        <Icon e="tap" size="xl" color={lit ? ink : tone} />
        <Icon e={danger ? 'trash' : 'play'} size={danger ? 'md' : 'sm'} color={lit ? ink : tone} />
        {/* Decision 147: the one word a tap-first player needs; a tap alone does nothing here. */}
        <Text selectable={false} style={[word('base', '900', { color: lit ? ink : tone, letterSpacing: u(3), textTransform: 'uppercase' }), NO_SELECT]}>{label}</Text>
        {/* the empty track the hold fills: you can see there is a bar to fill before you touch it */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: u(3), backgroundColor: solid ? `${deep}88` : `${tone}33` }} />
      </Animated.View>
    </View>
  );
}
