// Settings, what is changed most first (menu audit, 8): music and sound, interface size with a live preview, language, then the
// controls (tap to move or thumb sticks, the legend of each control, controller status) and the tips.
// Opens from the title, the 📜 log during a run, or the controller's View/Select button; the run pauses while it is open.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View, type GestureResponderEvent } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { FocusLevel, measure, Press } from './focus';
import { A, DOLL, DP, font, glass, keycap, maxFit, mix, panel, r, T, TOUCH, type, u, uiScale, UI_MAX, UI_MIN, ut, useViewport, wellBox, word } from './theme';
import { Icon } from './Icon';
import { Badge, Btn, CloseBtn, Meter, MicroGrid, SheetHead } from './kit';
import { blink, fadeIn, rise } from './anim';
import * as sfx from '../../../src/survival/audio';
import { SURVIVE_DAYS } from '../../../src/survival/sim';
import { snapUi, type Controls } from '../game/game';
import { ControlsLegend } from './Controls';
import { touchMode, type ControlMode } from '../game/controlMode';
import { LANGS, LANG_NAME, t, localize, type Lang } from '../../../src/survival/i18n';

// Each control scheme is its picture plus one line on how it plays, and each button or key sits beside the icon and the name
// of what it does (decision 153 brings back the words decision 141 cut: the icons alone were guesses).
const CONTROLS: { k: Controls; icons: string[]; name: string; text: string }[] = localize([
  { k: 'tap', icons: ['tap'], name: 'Tap to move', text: '1 finger · tap to go, tap to use' },
  { k: 'thumbs', icons: ['stick', 'stick'], name: 'Thumb sticks', text: '2 thumbs · left steers, right swipes' },
]);
/** The four control modes (controlMode.ts), one tab each: pressing one shows its controls, the one in use glows. */
const MODES: { k: ControlMode; icon: string; name: string }[] = localize([
  { k: 'mouse', icon: 'mouse', name: 'Mouse · tap' }, { k: 'keyboard', icon: 'keys', name: 'Keyboard' },
  { k: 'controller', icon: 'pad', name: 'Controller' }, { k: 'twinstick', icon: 'stick', name: 'Twin stick' },
]);
/** The colour of what is switched on: neon cyan in the noir look, lamp amber in the dollhouse. */
const ON = DOLL ? T.amber : T.cyan;
export function SettingsSheet({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const { width, height } = useViewport();
  const st = useGame((x) => (x.settingsOpen ? { controls: x.settings.controls, ui: x.settings.ui, pad: x.padName, mus: sfx.musicOn ? sfx.musicLevel : 0, snd: sfx.soundOn ? sfx.soundLevel : 0, vib: sfx.vibrateOn, touch: x.touchLayouts, mode: x.controlMode, pointer: x.lastPointer, tips: x.tipsSeen.size, run: x.started && !x.s.result, lang: x.settings.lang } : null));
  // The tab whose controls show: the control in use when the sheet opened, then only a press on a tab changes it (decision 212).
  const [picked, setPicked] = useState<ControlMode | null>(null);
  const open = !!st;
  useEffect(() => { setPicked(open ? g.controlMode : null); }, [open, g]);
  if (!st) return null;
  const tab = picked ?? st.mode;
  const web = Platform.OS === 'web';
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.8), alignItems: 'center', justifyContent: 'center', paddingTop: u(insets.top + 10), paddingBottom: u(insets.bottom + 10), paddingHorizontal: u(10) }, fadeIn(180)]}>
      <Press noFocus accessibilityLabel={t('Close settings')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeSettings()} />
      <FocusLevel.Provider value={3}>
      <Animated.View style={[panel, rise(220), { width: u(Math.min(width - 20, 460)), maxHeight: u(height - insets.top - insets.bottom - 20), overflow: 'hidden' }]}>
        {DOLL ? null : <MicroGrid opacity={0.3} />}
        <View style={{ paddingTop: u(16), paddingHorizontal: u(16), paddingBottom: u(6) }}>
          <SheetHead title={t('Settings')} icon="gear" paused={st.run} right={<CloseBtn onPress={() => g.closeSettings()} />} />
        </View>
        <ScrollView contentContainerStyle={{ padding: u(16), paddingTop: u(8), gap: u(10) }}>
          <Volume icon="music" label={t('Music')} level={st.mus} onSet={(v) => g.setMusicLevel(v)} autoFocus />
          <Volume icon={st.snd ? 'sound' : 'mute'} label={t('Sound')} level={st.snd} onSet={(v, settled) => g.setSoundLevel(v, settled)} />
          {canVibrate(st.touch) ? <Toggle icon="vibrate" label={t('Vibration')} on={st.vib} onPress={() => g.toggleVibrate()} /> : null}
          <Rule />
          <UiSizePicker size={st.ui} onPick={(k) => g.setUiSize(k)} />
          <Rule />
          <LangPicker lang={st.lang} onPick={(l) => g.setLanguage(l)} />
          <Rule />
          <ModeRow shown={tab} used={st.mode} onPick={setPicked} />
          {/* On a computer the tap / thumb sticks choice stays out of the way until Twin stick is pressed (owner, Dec 2026). */}
          {st.touch || tab === 'twinstick' ? <View style={{ flexDirection: 'row', gap: u(8) }} accessibilityRole="radiogroup">
          {CONTROLS.map((c) => {
            const on = st.controls === c.k;
            return (
              <Press key={c.k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={c.name} onPress={() => { g.setControls(c.k); if (st.touch) setPicked(touchMode(c.k)); }}
                style={(ps) => [{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: u(8), paddingVertical: u(14), borderRadius: u(r.sm), borderWidth: 1, borderColor: on ? `${T.cyan}99` : (ps as { hovered?: boolean }).hovered ? T.lineHi : T.line, backgroundColor: on ? `${T.cyan}12` : T.well }, DOLL ? keycap({ hovered: (ps as { hovered?: boolean }).hovered, pressed: ps.pressed, on }) : null,
                  { transform: [{ translateY: u(ps.pressed ? 1 : 0) }] }]}>
                <View style={{ flexDirection: 'row', gap: u(14), height: u(48), alignItems: 'center', justifyContent: 'center' }}>
                  {c.icons.map((e, i) => <Icon key={i} e={e} size="xxl" color={on ? ON : T.ink2} />)}
                </View>
                <Text style={[type.body('sm'), { textAlign: 'center', paddingHorizontal: u(6) }]}>{c.text}</Text>
                <View style={{ width: u(22), height: u(22), borderRadius: u(11), borderWidth: 2, borderColor: on ? ON : T.lineHi, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <View style={{ width: u(10), height: u(10), borderRadius: u(5), backgroundColor: ON }} /> : null}
                </View>
              </Press>
            );
          })}
          </View> : null}
          <ControlsLegend scheme={g.schemeFor(tab)} />

          {/* Controllers work on the web only for now: the app shows no controller section until they do. */}
          {web || st.pad ? (<>
            <Rule />
            <View accessible accessibilityLabel={st.pad ? t('{0} connected', st.pad) : t('No controller: connect one and press any button')} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: st.pad ? 'flex-start' : 'center', gap: u(11), minHeight: u(TOUCH + 8), paddingHorizontal: u(12), borderRadius: u(r.sm), backgroundColor: st.pad ? `${T.mint}14` : 'transparent', borderWidth: 1, borderStyle: st.pad ? 'solid' : 'dashed', borderColor: st.pad ? `${T.mint}55` : T.lineHi }}>
              {st.pad ? <Icon e="pad" size="xl" color={T.mint} /> : <Animated.View style={blink(1400, 0.45)}><Icon e="pad" size="xl" color={T.ink2} /></Animated.View>}
              {st.pad ? <Text style={font('md', '700', { flex: 1, color: T.mint })} numberOfLines={1}>{st.pad}</Text>
                : <Text style={[type.body('md'), { flexShrink: 1 }]}>{t('Connect a controller and press any button.')}</Text>}
              {st.pad ? <Icon e="check" size="md" color={T.mint} weight={3} /> : null}
            </View>
          </>) : null}
          {st.tips ? (<>
            <Rule />
            <Btn tier="secondary" icon="bulb" onPress={() => g.replayTips()}>{t('Show first-time tips again')}</Btn>
          </>) : null}
        </ScrollView>
      </Animated.View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}

/** One tab per control mode. `shown`: the filled one, whose controls are listed below. `used`: the last control used, which
 *  only wears a glowing border. */
const ModeRow = ({ shown, used, onPick }: { shown: ControlMode; used: ControlMode; onPick: (m: ControlMode) => void }) => (
  <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: u(6) }}>
    {MODES.map((m) => {
      const on = m.k === shown, live = m.k === used, col = on ? T.amber : T.muted;
      return (
        <Press key={m.k} accessibilityRole="tab" aria-selected={on} accessibilityLabel={live ? t('{0}, in use', m.name) : m.name} onPress={() => onPick(m.k)}
          style={(ps) => [{ flex: 1, alignItems: 'center', gap: u(4), paddingVertical: u(8), cursor: 'pointer', outlineStyle: 'none' } as never, DOLL ? wellBox : null,
            { borderRadius: u(r.sm), borderWidth: 1.5, borderColor: live ? T.cyan : DOLL ? 'transparent' : T.line, backgroundColor: on ? (DOLL ? mix(DP.plum, T.amber, 0.2) : `${T.amber}22`) : (ps as { hovered?: boolean }).hovered ? A.white(0.08) : DOLL ? T.well : 'transparent' },
            live ? { boxShadow: `0 0 ${u(10)}px ${A.cyan(0.65)}, inset 0 0 ${u(8)}px ${A.cyan(0.25)}` } : null]}>
          <Icon e={m.icon} size="lg" color={col} />
          <Text style={font('xs', '700', { color: col, textAlign: 'center' })} numberOfLines={2}>{m.name}</Text>
        </Press>
      );
    })}
  </View>
);
/** German or English: each language named in itself, so a player who can't read the current one still finds theirs. */
const LangPicker = ({ lang, onPick }: { lang: Lang; onPick: (l: Lang) => void }) => (
  <View accessibilityRole="radiogroup" accessibilityLabel={t('Language')} style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
    <Icon e="chat" size="md" color={T.ink2} />
    <Text style={[type.label('base'), { flexShrink: 1 }]} numberOfLines={1}>{t('Language')}</Text>
    <View style={{ flex: 1 }} />
    <View style={{ flexDirection: 'row', gap: u(4), padding: u(3), borderRadius: u(r.sm), backgroundColor: T.well, borderWidth: 1, borderColor: T.line }}>
      {LANGS.map((l) => {
        const on = l === lang;
        return (
          <Press key={l} accessibilityRole="radio" accessibilityLabel={LANG_NAME[l]} accessibilityState={{ checked: on }} onPress={() => onPick(l)}
            style={(ps) => [{ minHeight: ut(TOUCH), paddingHorizontal: u(12), borderRadius: u(r.xs), alignItems: 'center', justifyContent: 'center', borderWidth: 1,
              backgroundColor: on ? `${T.cyan}22` : (ps as { hovered?: boolean }).hovered ? A.white(0.08) : 'transparent', borderColor: on ? `${T.cyan}88` : 'transparent' }, DOLL && on ? keycap({ on }) : null, { transform: [{ translateY: ps.pressed ? 1 : 0 }] }]}>
            <Text style={word('sm', '800', { color: on ? (DOLL ? T.ink : T.cyan) : T.ink2 })}>{LANG_NAME[l]}</Text>
          </Press>
        );
      })}
    </View>
  </View>
);
/** A hairline between groups: the groups are their contents, no headings. */
const Rule = () => <View style={{ height: u(1), backgroundColor: T.line, marginVertical: u(4) }} />;
/** Whether this device has a motor to buzz: phones do; tablets from Apple, computers and iOS browsers don't. */
const canVibrate = (touch: boolean) => Platform.OS === 'web' ? touch && typeof navigator !== 'undefined' && 'vibrate' in navigator : !(Platform.OS === 'ios' && Platform.isPad);
/** An on/off switch row: cyan when on, quiet when off. */
const Toggle = ({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon: string }) => (
  <Press accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={(ps) => [{ minHeight: ut(TOUCH), borderRadius: u(r.sm), flexDirection: 'row', alignItems: 'center', gap: u(9), paddingHorizontal: u(12), borderWidth: 1,
    backgroundColor: on ? `${T.cyan}12` : T.well, borderColor: on ? `${T.cyan}77` : (ps as { hovered?: boolean }).hovered ? T.lineHi : T.line }, DOLL ? keycap({ hovered: (ps as { hovered?: boolean }).hovered, pressed: ps.pressed }) : null, { transform: [{ translateY: u(ps.pressed ? 1 : 0) }] }]}>
    <Icon e={icon} size="md" color={on ? ON : T.muted} />
    <Text style={[type.label('base'), { flex: 1 }]}>{label}</Text>
    <View style={{ width: u(30), height: u(18), borderRadius: u(9), padding: u(2), backgroundColor: on ? (DOLL ? T.mint : T.cyan) : DOLL ? A.black(0.4) : A.white(0.14), alignItems: on ? 'flex-end' : 'flex-start' }}>
      <View style={{ width: u(14), height: u(14), borderRadius: u(7), backgroundColor: on ? T.bg : T.ink2 }} />
    </View>
  </Press>
);

/** Interface size (UI sizing pass; slider, decision 191): one scale for every font, icon and touch target, menus and in-game,
 *  from 90% to 200% (decision 192; no preset buttons). Drag or tap the track, or step with − and + (a controller or keyboard reaches those).
 *  The value follows the finger while dragging and applies on release, so the track doesn't grow under the finger; the steps
 *  apply at once. The part of the track this screen can't hold is dimmed: past it the size stops where everything still fits. */
function UiSizePicker({ size, onPick }: { size: number; onPick: (v: number) => void }) {
  const { width, height } = useViewport();
  const k = uiScale(), cap = Math.min(UI_MAX, maxFit(width * k, height * k));
  const [drag, setDrag] = useState<number | null>(null);
  const v = drag ?? size;
  const capped = v > cap + 0.001;
  // the − and + buttons move to the next tenth, so they land on round sizes
  const step = (dir: 1 | -1) => onPick(dir > 0 ? Math.floor(size * 10 + 1e-6) / 10 + 0.1 : Math.ceil(size * 10 - 1e-6) / 10 - 0.1);
  const label = `${Math.round(v * 100)}%`;
  return (
    <View style={{ gap: u(10) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
        <Icon e="resize" size="md" color={T.ink2} />
        <Text style={[type.label('base'), { flexShrink: 1 }]} numberOfLines={1}>{t('Interface size')}</Text>
        <View style={{ flex: 1 }} />
        <Text style={type.tele('xs', capped ? T.amber : T.muted)} numberOfLines={1}>{capped ? t('{0} · max {1}%', label, Math.round(k * 100)) : label}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
        <SizeStep e="minus" label={t('Smaller interface')} disabled={size <= UI_MIN + 0.001} onPress={() => step(-1)} />
        <Track label={t('Interface size')} text={label} v={v} min={UI_MIN} max={UI_MAX} cap={cap} ticks={[1, 1.5]} snap={snapUi} onDrag={setDrag} onSet={onPick} onStep={step} />
        <SizeStep e="plus" label={t('Larger interface')} disabled={size >= UI_MAX - 0.001} onPress={() => step(1)} />
      </View>
      <UiSizeSample />
    </View>
  );
}
/** The one slider of this sheet: drag or tap the rail. `cap`: past it the screen can't follow, so that stretch is dimmed.
 *  `onDrag` hears the value under the finger, null once it lifts; `onSet` the one it lifts on. */
function Track({ label, text, v, min, max, cap = max, ticks = [], snap, onDrag, onSet, onStep }: {
  label: string; text: string; v: number; min: number; max: number; cap?: number; ticks?: number[]; snap: (v: number) => number;
  onDrag: (v: number | null) => void; onSet: (v: number) => void; onStep: (dir: 1 | -1) => void;
}) {
  const [held, setHeld] = useState(false);
  const pct = (x: number) => `${((x - min) / (max - min)) * 100}%` as const;
  // The track is measured once on touch-down; the finger's last x is kept so a quick tap still lands if it lifts first.
  const track = useRef<unknown>(null), box = useRef<{ x: number; w: number } | null>(null), finger = useRef({ x: 0, up: false });
  const at = (px: number, b: { x: number; w: number }) => snap(min + ((px - b.x) / b.w) * (max - min));
  const drag = (x: number) => { setHeld(true); onDrag(x); }, drop = () => { setHeld(false); onDrag(null); };
  const grant = (e: GestureResponderEvent) => {
    finger.current = { x: e.nativeEvent.pageX, up: false };
    box.current = null;
    void measure(track.current).then((m) => {
      if (!m) return;
      box.current = { x: m.x, w: Math.max(1, m.w) };
      if (finger.current.up) onSet(at(finger.current.x, box.current)); else drag(at(finger.current.x, box.current));
    });
  };
  const move = (e: GestureResponderEvent) => { finger.current.x = e.nativeEvent.pageX; if (box.current) drag(at(finger.current.x, box.current)); };
  const release = () => { finger.current.up = true; drop(); if (box.current) onSet(at(finger.current.x, box.current)); };
  const range = { min: Math.round(min * 100), max: Math.round(max * 100), now: Math.round(v * 100) };
  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ ...range, text }}
      {...(Platform.OS === 'web' ? { 'aria-valuemin': range.min, 'aria-valuemax': range.max, 'aria-valuenow': range.now, 'aria-valuetext': text } : null)}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
      onResponderGrant={grant} onResponderMove={move} onResponderRelease={release} onResponderTerminate={release}
      style={{ flex: 1, height: ut(TOUCH), justifyContent: 'center', paddingHorizontal: u(11), cursor: 'pointer' } as never}>
      <View ref={track as never} collapsable={false} style={{ height: u(22), justifyContent: 'center' }}>
        <View style={{ height: u(8), borderRadius: u(4), backgroundColor: T.well, borderWidth: 1, borderColor: T.line, overflow: 'hidden' }}>
          {cap < max ? <View style={{ position: 'absolute', top: 0, bottom: 0, left: pct(cap), right: 0, backgroundColor: A.amber(0.12) }} /> : null}
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: pct(Math.min(v, cap)), backgroundColor: ON }} />
        </View>
        {ticks.map((x) => <View key={x} pointerEvents="none" style={{ position: 'absolute', left: pct(x), top: '50%', width: 1, height: u(14), marginTop: -u(7), backgroundColor: T.lineHi }} />)}
        <View pointerEvents="none" style={{ position: 'absolute', left: pct(v), top: '50%', width: u(22), height: u(22), marginLeft: -u(11), marginTop: -u(11), borderRadius: u(11),
          backgroundColor: DOLL ? DP.cream : held ? T.ink : T.cyan, borderWidth: 2, borderColor: v > cap + 0.001 ? T.amber : T.bg, ...(DOLL ? { boxShadow: `0 2px 5px ${A.black(0.5)}, inset 0 -3px 0 ${DP.creamShade}` } : null) }} />
      </View>
    </View>
  );
}
/** Music or sound (menu audit, 8): one row, 0 to 100%, where 0 is off. You hear it change under your finger. */
function Volume({ icon, label, level, onSet, autoFocus }: { icon: string; label: string; level: number; onSet: (v: number, settled: boolean) => void; autoFocus?: boolean }) {
  const [drag, setDrag] = useState<number | null>(null);
  const v = drag ?? level, step = (dir: 1 | -1) => onSet(level + dir * 0.1, true);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
      <Icon e={icon} size="md" color={v ? ON : T.muted} />
      <View style={{ width: u(54) }}>
        <Text style={type.label('base')} numberOfLines={1}>{label}</Text>
        <Text style={type.tele('micro', T.ink2)}>{v ? `${Math.round(v * 100)}%` : t('Off')}</Text>
      </View>
      <SizeStep e="minus" label={t('{0} quieter', label)} disabled={level <= 0} autoFocus={autoFocus && level > 0} onPress={() => step(-1)} />
      <Track label={label} text={v ? `${Math.round(v * 100)}%` : t('Off')} v={v} min={0} max={1} snap={(x) => Math.round(Math.min(1, Math.max(0, x)) * 10) / 10}
        onDrag={(x) => { if (x !== null && x !== drag) onSet(x, false); setDrag(x); }} onSet={(x) => onSet(x, true)} onStep={step} />
      <SizeStep e="plus" label={t('{0} louder', label)} disabled={level >= 1} autoFocus={autoFocus && level <= 0} onPress={() => step(1)} />
    </View>
  );
}
const SizeStep = ({ e, label, disabled, onPress, autoFocus }: { e: string; label: string; disabled: boolean; onPress: () => void; autoFocus?: boolean }) => (
  <Press autoFocus={autoFocus} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} tip={label}
    style={(ps) => [{ width: ut(TOUCH), height: ut(TOUCH), borderRadius: u(r.sm), alignItems: 'center', justifyContent: 'center', borderWidth: 1, opacity: disabled ? 0.4 : 1,
      backgroundColor: (ps as { hovered?: boolean }).hovered ? T.wellHi : T.well, borderColor: T.line }, DOLL ? keycap({ hovered: (ps as { hovered?: boolean }).hovered, pressed: ps.pressed }) : null, { transform: [{ translateY: ps.pressed ? 1 : 0 }] }]}>
    <Icon e={e} size="md" color={T.ink} weight={2.4} />
  </Press>
);

/** The preview: a slice of the in-game HUD, a choice tile and a body line, built from the same tokens as the real thing. */
function UiSizeSample() {
  return (
    <View accessible accessibilityLabel={t('Preview of the interface at this size')} style={{ gap: u(8), padding: u(10), borderRadius: u(r.md), borderWidth: 1, borderColor: T.edge, borderStyle: 'dashed', backgroundColor: A.black(0.25) }}>
      <View style={[glass, { flexDirection: 'row', alignItems: 'center', gap: u(6), paddingHorizontal: u(8), height: u(40) }]}>
        <Icon e="sun" size="sm" color={T.amber} />
        <Text style={type.num('lg', '800')}>13:40</Text>
        <Text style={[type.tele('micro', T.muted), { letterSpacing: u(0.2) }]}>{`${t('D{0}', 1)}/${SURVIVE_DAYS}`}</Text>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: u(5), minWidth: 0, paddingLeft: u(6), borderLeftWidth: 1, borderLeftColor: T.line }}>
          <Icon e="oldtown" size="sm" color={T.cyan} />
          <Text numberOfLines={1} style={font('md', '700', { flexShrink: 1 })}>{t('Old Town')}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(2), height: u(27), paddingHorizontal: u(6), borderRadius: r.pill, backgroundColor: T.well, borderWidth: 1, borderColor: T.edge }}>
          <Icon e="shard" size="xs" color={T.cyan} /><Text style={type.num('md')}>1<Text style={{ color: T.muted }}>/3</Text></Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: u(8), alignItems: 'center' }}>
        <View style={{ width: u(86), alignItems: 'center', gap: u(5), borderRadius: u(r.sm), paddingVertical: u(8), paddingHorizontal: u(4), borderWidth: 1, borderColor: T.lineHi, backgroundColor: T.wellHi }}>
          <View style={{ width: u(30), height: u(30), borderRadius: r.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: `${T.cyan}1a`, borderWidth: 1, borderColor: `${T.cyan}44` }}>
            <Icon e="bin" size="md" color={T.cyan} />
          </View>
          <Text numberOfLines={2} style={font('sm', '600', { textAlign: 'center' })}>{t('Search bin')}</Text>
        </View>
        <View style={{ flex: 1, gap: u(6), minWidth: 0 }}>
          <Text numberOfLines={2} style={type.body('md')}>{t('Stay ordinary and you\'re just another face.')}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
            <Icon e="water" size="sm" color={T.mint} /><Meter value={70} height={10} />
            <Badge tone="amber" icon="pause">{t('Paused')}</Badge>
          </View>
        </View>
      </View>
    </View>
  );
}
