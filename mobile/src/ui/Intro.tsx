// The opening's overlays (decisions 159, 162): the intro and a run's opening play in the 3D world renderer, so all that sits
// on top here is the narrator's, the newsreader's and the corp's lines (the crew's are bubbles in the world, render.ts `drawStage`), the letterbox, the plan card, camera 7's lens and the buttons.
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { SURVIVE_DAYS } from '../../../src/survival/sim';
import * as sfx from '../../../src/survival/audio';
import { A, DOLL, keycap, font, grad, r, RAW, sans, T, monoFace, u, fsz, useViewport, word } from './theme';
import { Icon } from './Icon';
import { fadeIn } from './anim';
import { Btn } from './kit';
import { Press } from './focus';
import { t } from '../../../src/survival/i18n';




const CAP = 96; // room under the art for the caption

/** The plan over the morning city (the intro's last beat): three key shards light one by one, then the backdoor, then a
 *  sun for every day to survive, as a card on top of the world. */
function PlanCard({ ms, op, top, big }: { ms: number; op: number; top: number; /** How much larger than drawn: a fifth on phones, more where there's room. */ big: number }) {
  const on = (at: number) => Math.max(0, Math.min(1, (ms - at) / 350));
  const tile = (k: number, e: 'shard' | 'door', at: number, c: string) => (
    <View key={k} style={{ width: u(46), height: u(46), borderRadius: u(12), borderWidth: 2, borderColor: c, backgroundColor: A.black(0.55), alignItems: 'center', justifyContent: 'center', opacity: 0.25 + 0.75 * on(at), transform: [{ scale: 0.85 + 0.15 * on(at) }] }}>
      <Icon e={e} size="xl" color={c} />
    </View>
  );
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: u(top), left: 0, right: 0, alignItems: 'center', opacity: op, zIndex: 2, transformOrigin: 'top', transform: [{ scale: big }] }}>
      <View style={{ alignItems: 'center', gap: u(10), paddingVertical: u(14), paddingHorizontal: u(18), borderRadius: u(16), backgroundColor: A.black(0.5), borderWidth: 1, borderColor: T.lineHi }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
          {[0, 1, 2].map((k) => tile(k, 'shard', 500 + k * 450, T.cyan))}
          <Icon e="chevR" size="lg" color={on(1900) > 0 ? T.ink : A.white(0.25)} />
          {tile(3, 'door', 1900, RAW.mintScene)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6), opacity: 0.3 + 0.7 * on(2500) }}>
          {Array.from({ length: SURVIVE_DAYS }, (_, k) => <Icon key={k} e="sun" size="md" color={ms > 2600 + k * 260 ? T.amber : RAW.x5a5f75} />)}
        </View>
        <Text style={word('lg', '800', { color: RAW.white, opacity: on(2500) })}>{t('Survive {0} days', SURVIVE_DAYS)}</Text>
      </View>
    </View>
  );
}



type Said = { who: 'sub' | 'corp' | 'tv' | number; text: string; op: number };
/** The line nobody in the picture says (the crew's are bubbles, render.ts `drawStage`): the corp's radio and the newsreader on
 *  a red-edged plate with their name, the narrator on a plain one. */
function LinePlate({ line, tv, bottom }: { line: Said | null; tv: string; bottom: number }) {
  if (!line || typeof line.who === 'number') return null;
  return (
    <Animated.View key={line.text} pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, bottom: u(64 + bottom), height: u(CAP), alignItems: 'center', justifyContent: 'center', paddingHorizontal: u(22), zIndex: 2 }, fadeIn(200)]}>
      {line.who !== 'sub' ? (
        <View style={{ borderLeftWidth: 3, borderLeftColor: T.danger, backgroundColor: A.black(0.7), paddingVertical: u(8), paddingHorizontal: u(14), borderRadius: u(4) }}>
          <Text style={{ color: T.dangerSoft, ...monoFace('700'), fontSize: fsz('xs') }}>{line.who === 'tv' ? tv : t('CORP RADIO')}</Text>
          <Text style={{ color: RAW.white, ...monoFace('700'), fontSize: fsz('lg') }}>{line.text}</Text>
        </View>
      ) : (
        <View style={{ backgroundColor: A.black(0.55), paddingVertical: u(8), paddingHorizontal: u(14), borderRadius: u(8) }}>
          <Text style={font('lg', '500', { color: RAW.white, lineHeight: u(24), textAlign: 'center', maxWidth: u(480) })}>{line.text}</Text>
        </View>
      )}
    </Animated.View>
  );
}

/** A run's opening in the world renderer (decisions 159, 213): the picture and what the crew say are the world, so what is left
 *  on top is the corp's radio or the newsreader, a tap for the street and ⏭ to skip the whole opening. The game drives it. */
export function OpeningCaptions({ now, next, skip, insets }: { now: () => (Said & { forecast: boolean }) | null; next: () => void; skip: () => void; insets: { top: number; bottom: number } }) {
  const [line, setLine] = useState<ReturnType<typeof now>>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => { setLine((p) => { const n = now(); return p?.text === n?.text ? p : n; }); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {/* Tap anywhere for the street, as before; the skip button sits above it. */}
      <Press noFocus accessibilityLabel={t('Next')} onPress={next} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
      <LinePlate line={line} tv={line?.forecast ? t('CRIME FORECAST') : t('CORP NEWS')} bottom={insets.bottom} />
      <SkipBtn top={14 + insets.top} onSkip={skip} autoFocus />
    </View>
  );
}

/** The intro in the world renderer (decision 162): the six beats are the picture (the game drives them), so what is left on top is
 *  the subtitle, the news or the corp's radio, the letterbox bars, the progress ticks, camera 7's lens (CAM 07, REC, scan lines; the lock box is drawn with the world, render.ts `drawStage`) and the two buttons.
 *  Tap or ▸ for the next shot, ⏭ to leave. */
export function IntroShots({ now, next, skip, insets }: {
  now: () => { id: string; shot: number; ms: number; count: number; line: Said | null; alarm: boolean; plan: number } | null;
  next: () => void; skip: () => void; insets: { top: number; bottom: number };
}) {
  const [f, setF] = useState<ReturnType<typeof now>>(null);
  const { width, height } = useViewport();
  const reduced = useReducedMotion();
  useEffect(() => {
    let raf = 0;
    const tick = () => { setF((p) => { const n = now(); return p && n && p.shot === n.shot && n.id !== 'cam7' && n.id !== 'plan' && p.line?.text === n.line?.text && Math.abs(p.ms - n.ms) < 100 ? p : n; }); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null;
  const last = f.shot === f.count - 1, cam = f.id === 'cam7';
  return (
    <Press noFocus accessibilityLabel={t('Next')} onPress={next} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: u(height * 0.07), backgroundColor: RAW.black }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: u(height * 0.07), backgroundColor: RAW.black }} />
      {f.alarm ? <View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, { boxShadow: `inset 0 0 120px 30px ${A.danger(0.55)}` }]} /> : null}
      {cam ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
          <Text style={{ position: 'absolute', left: u(16), top: u(height * 0.07 + 12 + insets.top), color: RAW.xccffee, ...monoFace('700'), fontSize: fsz('md') }}>{t('CAM 07')}</Text>
          <View style={{ position: 'absolute', right: u(16), top: u(height * 0.07 + 70 + insets.top), flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
            <View style={{ width: u(10), height: u(10), borderRadius: u(5), backgroundColor: T.danger, opacity: !reduced && Math.floor(f.ms / 500) % 2 ? 0 : 1 }} />
            <Text style={{ color: T.dangerSoft, ...monoFace('700'), fontSize: fsz('md') }}>{t('REC')}</Text>
          </View>
          <Text style={{ position: 'absolute', right: u(16), bottom: u(height * 0.07 + CAP + 70 + insets.bottom), color: RAW.xccffee, ...monoFace('700'), fontSize: fsz('md') }}>03-12 23:58:14</Text>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: 0.1, ...grad(`repeating-linear-gradient(0deg, ${RAW.black} 0px, ${RAW.black} 2px, transparent 2px, transparent 5px)`) }} />
        </View>
      ) : null}
      {f.id === 'plan' ? <PlanCard ms={f.ms} op={f.plan} top={height * 0.07 + 24 + insets.top} big={height < 480 ? 1 : width >= 700 ? 1.45 : 1.2} /> : null}
      {/* The last beat says the goal once, on its card. */}
      <LinePlate line={f.id === 'plan' ? null : f.line} tv={t('CRIME FORECAST')} bottom={insets.bottom} />
      <View pointerEvents="none" style={{ position: 'absolute', bottom: u(26 + insets.bottom), left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: u(6), zIndex: 2 }}>
        {Array.from({ length: f.count }, (_, k) => <View key={k} style={{ width: u(22), height: u(3), borderRadius: u(1), backgroundColor: k < f.shot ? T.ink : k === f.shot ? T.amber : A.white(0.22) }} />)}
      </View>
      {last ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: u(18), right: u(18), bottom: u(44 + insets.bottom), alignItems: 'center', zIndex: 3 }}>
          <Btn tier="primary" size="lg" autoFocus icon="play" label={t('Run')} onPress={skip} style={{ width: '100%', maxWidth: u(400) }} />
        </View>
      ) : <Press accessibilityRole="button" accessibilityLabel={t('Next')} onPress={next} autoFocus style={{ position: 'absolute', bottom: u(16 + insets.bottom), right: u(16), borderRadius: u(r.sm), paddingVertical: u(8), paddingHorizontal: u(14), backgroundColor: A.white(0.08), borderWidth: 1, borderColor: T.lineHi, ...(DOLL ? keycap() : null), zIndex: 3, minHeight: u(44), minWidth: u(44), justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
        <Icon e="chevR" size="md" color={T.ink} />
      </Press>}
      {last ? null : <SkipBtn top={14 + insets.top} onSkip={skip} />}
    </Press>
  );
}

/** Skip the opening (I1): hold for half a second, so a stray tap never throws the story away; a quick tap says how.
 *  The controller's Ⓐ skips at once (a deliberate press). What to do stands under the key. The last card has no ⏭: its one key runs. */
const HOLD_SKIP = 500;
function SkipBtn({ top, onSkip, autoFocus }: { top: number; onSkip: () => void; autoFocus?: boolean }) {
  const [held, setHeld] = useState(false);
  const tm = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = useRef(false);
  const stop = () => { if (tm.current) clearTimeout(tm.current); tm.current = null; setHeld(false); };
  useEffect(() => () => stop(), []);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: u(top), right: u(14), alignItems: 'flex-end', gap: u(4), zIndex: 3 }}>
    <Press accessibilityRole="button" accessibilityLabel={t('Hold to skip')} autoFocus={autoFocus} tip={t('Hold to skip')} sound="none"
      padPress={onSkip}
      onPressIn={() => { done.current = false; setHeld(true); tm.current = setTimeout(() => { done.current = true; setHeld(false); sfx.sfx('open'); sfx.buzz(20); onSkip(); }, HOLD_SKIP); }}
      onPressOut={() => { if (!done.current) stop(); }}
      onPress={() => {}}
      style={(st) => ({ borderRadius: u(r.sm), paddingVertical: u(8), paddingHorizontal: u(14), backgroundColor: (st as { hovered?: boolean }).hovered ? A.white(0.16) : A.white(0.08), borderWidth: 1, borderColor: (st as { hovered?: boolean }).hovered ? T.ink2 : T.lineHi, ...(DOLL ? keycap({ hovered: (st as { hovered?: boolean }).hovered, pressed: st.pressed }) : null), minHeight: u(44), minWidth: u(44), justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: u(6), overflow: 'hidden', cursor: 'pointer' }) as never}>
      {held ? <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: A.amber(0.35) }, fillBar]} /> : null}
      <Icon e="skip" size="md" color={T.ink} />
    </Press>
    <Text aria-hidden style={font('micro', '600', { color: RAW.white, textShadowColor: RAW.black, textShadowRadius: u(3), textShadowOffset: { width: 0, height: 1 } })}>{t('Hold to skip')}</Text>
    </View>
  );
}
const fillBar = { width: '100%', animationName: { from: { width: '0%' }, to: { width: '100%' } }, animationDuration: `${HOLD_SKIP}ms`, animationTimingFunction: 'linear' } as never;
