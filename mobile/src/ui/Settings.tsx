// Settings (decision 116): controls (tap to move, or thumb sticks), interface size with a live preview, controller status and
// button map, sound, tips.
// Opens from the title, the 📜 log during a run, or the controller's View/Select button; the run pauses while it is open.
import { CAT } from '../../../src/survival/names';
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View, type GestureResponderEvent } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { FocusLevel, measure, Press } from './focus';
import { A, DOLL, DP, font, glass, keycap, maxFit, mix, panel, r, T, TOUCH, monoFace, type, u, uiScale, UI_MAX, UI_MIN, ut, useViewport, wellBox, word } from './theme';
import { Icon } from './Icon';
import { Badge, Btn, CloseBtn, Meter, MicroGrid } from './kit';
import { blink, fadeIn, rise } from './anim';
import * as sfx from '../../../src/survival/audio';
import { snapUi, type Controls, type PadBtn } from '../game/game';
import type { ControlMode } from '../game/controlMode';
import { dollhouse, lookOffered } from '../../../src/survival/dollhouse/look';
import { LANGS, LANG_NAME, t, localize, type Lang } from '../../../src/survival/i18n';

// Each control scheme is its picture plus one line on how it plays, and each button or key sits beside the icon and the name
// of what it does (decision 153 brings back the words decision 141 cut: the icons alone were guesses).
const CONTROLS: { k: Controls; icons: string[]; name: string; text: string }[] = localize([
  { k: 'tap', icons: ['tap'], name: 'Tap to move', text: '1 finger · tap to go, tap to use' },
  { k: 'thumbs', icons: ['stick', 'stick'], name: 'Thumb sticks', text: '2 thumbs · left steers, right acts' },
]);
/** The four control modes (controlMode.ts): the one in use is lit. Not buttons: the last control you touch picks the mode. */
const MODES: { k: ControlMode; icon: string; name: string }[] = localize([
  { k: 'mouse', icon: 'mouse', name: 'Mouse · tap' }, { k: 'keyboard', icon: 'keys', name: 'Keyboard' },
  { k: 'controller', icon: 'pad', name: 'Controller' }, { k: 'twinstick', icon: 'stick', name: 'Twin stick' },
]);
/** The colour of what is switched on: neon cyan in the noir look, lamp amber in the dollhouse. */
const ON = DOLL ? T.amber : T.cyan;
type Bind = [string, string[], string, PadBtn?];
// Interactability pass (Dec 2026): Ⓐ does the one glowing thing, Ⓨ opens everything else nearby; the map and log moved to the d-pad.
const PAD_MAP: Bind[] = localize([
  ['L stick', ['walk'], 'Move'], ['Ⓐ', ['hand'], 'Act', 'a'], ['Ⓨ', ['more'], 'More nearby', 'y'], ['Ⓑ', ['chevL'], 'Back', 'b'], ['Ⓧ', [CAT.joker.glyph], CAT.joker.Many, 'x'],
  ['D-pad ▲', ['map'], 'City map', 'up'], ['D-pad ▼', ['log'], 'Log', 'down'], ['LB · RB', ['fast'], 'Speed', 'rb'], ['Start', ['pause'], 'Pause', 'start'], ['View', ['gear'], 'Settings', 'select'],
]);
const KEY_MAP: Bind[] = localize([
  ['WASD · ←↑↓→', ['walk'], 'Move'], ['E', ['hand'], 'Act', 'a'], ['F', ['more'], 'More nearby', 'y'], ['Esc', ['chevL'], 'Back', 'b'], ['J', [CAT.joker.glyph], CAT.joker.Many, 'x'], ['M', ['map'], 'City map', 'map'], ['L', ['log'], 'Log', 'log'], ['P', ['pause'], 'Pause', 'start'], ['Tab', ['gear'], 'Settings', 'select'],
]);

export function SettingsSheet({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const { width, height } = useViewport();
  const st = useGame((x) => (x.settingsOpen ? { controls: x.settings.controls, ui: x.settings.ui, look: lookOffered() ? dollhouse() : null, pad: x.padName, mus: sfx.musicOn, snd: sfx.soundOn, vib: sfx.vibrateOn, lit: x.padLit, mode: x.controlMode, tips: x.tipsSeen.size, run: x.started && !x.s.result, lang: x.settings.lang } : null));
  if (!st) return null;
  const web = Platform.OS === 'web';
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.8), alignItems: 'center', justifyContent: 'center', paddingTop: u(insets.top + 10), paddingBottom: u(insets.bottom + 10), paddingHorizontal: u(10) }, fadeIn(180)]}>
      <Press noFocus accessibilityLabel={t('Close settings')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeSettings()} />
      <FocusLevel.Provider value={3}>
      <Animated.View style={[panel, rise(220), { width: u(Math.min(width - 20, 460)), maxHeight: u(height - insets.top - insets.bottom - 20), overflow: 'hidden' }]}>
        {DOLL ? null : <MicroGrid opacity={0.3} />}
        <View style={{ paddingTop: u(16), paddingHorizontal: u(16), paddingBottom: u(6) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }} accessible accessibilityLabel={st.run ? t('Settings, game paused') : t('Settings')}>
            <Icon e="gear" size="xl" color={ON} />
            {st.run ? <Icon e="pause" size="md" color={T.amber} /> : null}
            <View style={{ flex: 1 }} />
            <CloseBtn onPress={() => g.closeSettings()} />
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: u(16), paddingTop: u(8), gap: u(10) }}>
          <ModeRow mode={st.mode} />
          <View style={{ flexDirection: 'row', gap: u(8) }} accessibilityRole="radiogroup">
          {CONTROLS.map((c) => {
            const on = st.controls === c.k;
            return (
              <Press key={c.k} autoFocus={on} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={c.name} onPress={() => g.setControls(c.k)}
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
          </View>

          <Rule />
          <UiSizePicker size={st.ui} onPick={(k) => g.setUiSize(k)} />

          {/* Controllers work on the web only for now: the app shows no controller section until they do. */}
          {web || st.pad ? (<>
            <Rule />
            <View accessible accessibilityLabel={st.pad ? t('{0} connected', st.pad) : t('No controller: connect one and press any button')} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: st.pad ? 'flex-start' : 'center', gap: u(11), minHeight: u(TOUCH + 8), paddingHorizontal: u(12), borderRadius: u(r.sm), backgroundColor: st.pad ? `${T.mint}14` : 'transparent', borderWidth: 1, borderStyle: st.pad ? 'solid' : 'dashed', borderColor: st.pad ? `${T.mint}55` : T.lineHi }}>
              {st.pad ? <Icon e="pad" size="xl" color={T.mint} /> : <Animated.View style={blink(1400, 0.45)}><Icon e="pad" size="xl" color={T.ink2} /></Animated.View>}
              {st.pad ? <Text style={font('md', '700', { flex: 1, color: T.mint })} numberOfLines={1}>{st.pad}</Text>
                : <Text style={[type.body('md'), { flexShrink: 1 }]}>{t('Connect a controller and press any button.')}</Text>}
              {st.pad ? <Icon e="check" size="md" color={T.mint} weight={3} /> : null}
            </View>
            <Keys map={PAD_MAP} lit={st.lit} />
          </>) : null}
          {web ? (<>
            <Rule />
            <Keys map={KEY_MAP} lit={st.lit} />
          </>) : null}

          {st.look !== null ? (<>
            <Rule />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
              <Icon e="house" size="md" color={T.ink2} />
              <Text style={[type.label('base'), { flex: 1 }]} numberOfLines={1}>{t('New look')}</Text>
              <View style={{ width: u(104) }}><Toggle icon="star" label={t('New look')} on={st.look} onPress={() => g.setLook(!st.look)} /></View>
            </View>
            {st.look !== DOLL ? <Text style={type.body('sm')}>{t('The city changes now, the menus at the next start.')}</Text> : null}
          </>) : null}

          <Rule />
          <LangPicker lang={st.lang} onPick={(l) => g.setLanguage(l)} />
          <Rule />
          <View style={{ flexDirection: 'row', gap: u(8) }}>
            <Toggle icon="music" label={t('Music')} on={st.mus} onPress={() => g.toggleMusic()} />
            <Toggle icon={st.snd ? 'sound' : 'mute'} label={t('Sound')} on={st.snd} onPress={() => g.toggleSound()} />
            <Toggle icon="vibrate" label={t('Vibration')} on={st.vib} onPress={() => g.toggleVibrate()} />
          </View>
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

/** Which control mode is on: the last control used wins, so this only shows it (use a control to switch). */
const ModeRow = ({ mode }: { mode: ControlMode }) => (
  <View accessible accessibilityLabel={t('Control mode: {0}. The last control you use wins.', MODES.find((m) => m.k === mode)?.name)} style={{ flexDirection: 'row', gap: u(6) }}>
    {MODES.map((m) => {
      const on = m.k === mode;
      return (
        <View key={m.k} style={{ flex: 1, alignItems: 'center', gap: u(4), paddingVertical: u(8), borderRadius: u(r.sm), borderWidth: 1, borderColor: on ? `${T.amber}99` : T.line, backgroundColor: on ? `${T.amber}14` : 'transparent', ...(DOLL ? { ...wellBox, borderWidth: 1.5, ...(on ? { backgroundColor: mix(DP.plum, T.amber, 0.2) } : { opacity: 0.75, borderColor: 'transparent' }) } : null) }}>
          <Icon e={m.icon} size="lg" color={on ? T.amber : T.muted} />
          <Text style={font('xs', '700', { color: on ? T.amber : T.muted, textAlign: 'center' })} numberOfLines={1}>{m.name}</Text>
        </View>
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
/** Buttons or keys as keycaps beside the icon of what they do, two to a row. */
/** Live: the row of the button being pressed lights up, so a player can try each one. */
const Keys = ({ map, lit }: { map: Bind[]; lit?: PadBtn | null }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: u(8) }}>
    {map.map(([b, icons, what, btn]) => (
      <View key={b} accessible accessibilityLabel={`${b}: ${what}`} style={{ width: '50%', flexDirection: 'row', gap: u(8), alignItems: 'center', paddingRight: u(6) }}>
        <View style={{ minWidth: u(60), alignItems: 'flex-start' }}><Text style={font('xs', '800', { color: btn && (lit === btn || (btn === 'rb' && lit === 'lb')) ? T.amberInk : T.ink, ...monoFace('800'), paddingHorizontal: u(5), paddingVertical: u(2), borderRadius: u(r.xs), borderWidth: 1, borderColor: DOLL ? DP.ink : T.lineHi, ...(DOLL ? { boxShadow: `inset 0 1px 0 ${A.cream(0.3)}, 0 2px 0 ${DP.ink}` } as object : null), backgroundColor: btn && (lit === btn || (btn === 'rb' && lit === 'lb')) ? T.amber : T.wellHi, overflow: 'hidden' })}>{b}</Text></View>
        <View style={{ flexDirection: 'row', gap: u(4) }}>{icons.map((e, i) => <Icon key={i} e={e} size="md" color={T.ink} />)}</View>
        <Text style={[type.body('sm'), { flexShrink: 1 }]} numberOfLines={2}>{what}</Text>
      </View>
    ))}
  </View>
);
/** An on/off switch row: cyan when on, quiet when off. */
const Toggle = ({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon: string }) => (
  <Press accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={(ps) => [{ flex: 1, minHeight: u(TOUCH), borderRadius: u(r.sm), flexDirection: 'row', alignItems: 'center', gap: u(9), paddingHorizontal: u(12), borderWidth: 1,
    backgroundColor: on ? `${T.cyan}12` : T.well, borderColor: on ? `${T.cyan}77` : (ps as { hovered?: boolean }).hovered ? T.lineHi : T.line }, DOLL ? keycap({ hovered: (ps as { hovered?: boolean }).hovered, pressed: ps.pressed }) : null, { transform: [{ translateY: u(ps.pressed ? 1 : 0) }] }]}>
    <Icon e={icon} size="md" color={on ? ON : T.muted} />
    <View style={{ flex: 1 }} />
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
  const pct = (x: number) => `${((x - UI_MIN) / (UI_MAX - UI_MIN)) * 100}%` as const;
  // the − and + buttons move to the next tenth, so they land on round sizes
  const step = (dir: 1 | -1) => onPick(dir > 0 ? Math.floor(size * 10 + 1e-6) / 10 + 0.1 : Math.ceil(size * 10 - 1e-6) / 10 - 0.1);
  // a drag: the track is measured once on touch-down; the finger's last x is kept so a quick tap still lands if it lifts first
  const track = useRef<unknown>(null), box = useRef<{ x: number; w: number } | null>(null), finger = useRef({ x: 0, up: false });
  const at = (px: number, b: { x: number; w: number }) => snapUi(UI_MIN + ((px - b.x) / b.w) * (UI_MAX - UI_MIN));
  const grant = (e: GestureResponderEvent) => {
    finger.current = { x: e.nativeEvent.pageX, up: false };
    box.current = null;
    void measure(track.current).then((m) => {
      if (!m) return;
      box.current = { x: m.x, w: Math.max(1, m.w) };
      if (finger.current.up) onPick(at(finger.current.x, box.current)); else setDrag(at(finger.current.x, box.current));
    });
  };
  const move = (e: GestureResponderEvent) => { finger.current.x = e.nativeEvent.pageX; if (box.current) setDrag(at(finger.current.x, box.current)); };
  const release = () => { finger.current.up = true; setDrag(null); if (box.current) onPick(at(finger.current.x, box.current)); };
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
        <View accessible accessibilityRole="adjustable" accessibilityLabel={t('Interface size')}
          accessibilityValue={{ min: Math.round(UI_MIN * 100), max: Math.round(UI_MAX * 100), now: Math.round(v * 100), text: label }}
          {...(Platform.OS === 'web' ? { 'aria-valuemin': Math.round(UI_MIN * 100), 'aria-valuemax': Math.round(UI_MAX * 100), 'aria-valuenow': Math.round(v * 100), 'aria-valuetext': label } : null)}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
          onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
          onResponderGrant={grant} onResponderMove={move} onResponderRelease={release} onResponderTerminate={release}
          style={{ flex: 1, height: ut(TOUCH), justifyContent: 'center', paddingHorizontal: u(11), cursor: 'pointer' } as never}>
          <View ref={track as never} collapsable={false} style={{ height: u(22), justifyContent: 'center' }}>
          {/* the rail: filled to the value, the stretch past what fits here dimmed and hatched amber */}
          <View style={{ height: u(8), borderRadius: u(4), backgroundColor: T.well, borderWidth: 1, borderColor: T.line, overflow: 'hidden' }}>
            {cap < UI_MAX ? <View style={{ position: 'absolute', top: 0, bottom: 0, left: pct(cap), right: 0, backgroundColor: A.amber(0.12) }} /> : null}
            <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: pct(Math.min(v, cap)), backgroundColor: ON }} />
          </View>
          {/* 100% and 150% ticks */}
          {[1, 1.5].map((x) => <View key={x} pointerEvents="none" style={{ position: 'absolute', left: pct(x), top: '50%', width: 1, height: u(14), marginTop: -u(7), backgroundColor: T.lineHi }} />)}
          <View pointerEvents="none" style={{ position: 'absolute', left: pct(v), top: '50%', width: u(22), height: u(22), marginLeft: -u(11), marginTop: -u(11), borderRadius: u(11),
            backgroundColor: DOLL ? DP.cream : drag !== null ? T.ink : T.cyan, borderWidth: 2, borderColor: capped ? T.amber : T.bg, ...(DOLL ? { boxShadow: `0 2px 5px ${A.black(0.5)}, inset 0 -3px 0 ${DP.creamShade}` } : null) }} />
          </View>
        </View>
        <SizeStep e="plus" label={t('Larger interface')} disabled={size >= UI_MAX - 0.001} onPress={() => step(1)} />
      </View>
      <UiSizeSample />
    </View>
  );
}
const SizeStep = ({ e, label, disabled, onPress }: { e: string; label: string; disabled: boolean; onPress: () => void }) => (
  <Press accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} tip={label}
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
        <Text style={[type.tele('micro', T.muted), { letterSpacing: u(0.2) }]}>D1/3</Text>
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
          <Text numberOfLines={1} style={font('sm', '600', { textAlign: 'center' })}>{t('Search bin')}</Text>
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
