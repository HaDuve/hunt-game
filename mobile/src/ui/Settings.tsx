// Settings (decision 116): controls (tap to move, or thumb sticks), interface size with a live preview, controller status and
// button map, sound, tips.
// Opens from the title, the 📜 log during a run, or the controller's View/Select button; the run pauses while it is open.
import { CAT } from '../../../src/survival/names';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { FocusLevel, Press } from './focus';
import { A, fitScale, font, glass, panel, r, T, TOUCH, monoFace, type, u, uiScale, UI_SIZES, ut, useViewport, type UiSize } from './theme';
import { Icon } from './Icon';
import { Badge, Btn, CloseBtn, Meter, MicroGrid } from './kit';
import { blink, fadeIn, rise } from './anim';
import * as sfx from '../../../src/survival/audio';
import type { Controls, PadBtn } from '../game/game';
import type { ControlMode } from '../game/controlMode';

// Each control scheme is its picture plus one line on how it plays, and each button or key sits beside the icon and the name
// of what it does (decision 153 brings back the words decision 141 cut: the icons alone were guesses).
const CONTROLS: { k: Controls; icons: string[]; name: string; text: string }[] = [
  { k: 'tap', icons: ['tap'], name: 'Tap to move', text: '1 finger · tap to go, tap to use' },
  { k: 'thumbs', icons: ['stick', 'stick'], name: 'Thumb sticks', text: '2 thumbs · left steers, right acts' },
];
/** The four control modes (controlMode.ts): the one in use is lit. Not buttons: the last control you touch picks the mode. */
const MODES: { k: ControlMode; icon: string; name: string }[] = [
  { k: 'mouse', icon: 'mouse', name: 'Mouse · tap' }, { k: 'keyboard', icon: 'keys', name: 'Keyboard' },
  { k: 'controller', icon: 'pad', name: 'Controller' }, { k: 'twinstick', icon: 'stick', name: 'Twin stick' },
];
type Bind = [string, string[], string, PadBtn?];
// Interactability pass (Dec 2026): Ⓐ does the one glowing thing, Ⓨ opens everything else nearby; the map and log moved to the d-pad.
const PAD_MAP: Bind[] = [
  ['L stick', ['walk'], 'Move'], ['Ⓐ', ['hand'], 'Act', 'a'], ['Ⓨ', ['more'], 'More nearby', 'y'], ['Ⓑ', ['chevL'], 'Back', 'b'], ['Ⓧ', [CAT.joker.glyph], CAT.joker.Many, 'x'],
  ['D-pad ▲', ['map'], 'City map', 'up'], ['D-pad ▼', ['log'], 'Log', 'down'], ['LB · RB', ['fast'], 'Speed', 'rb'], ['Start', ['pause'], 'Pause', 'start'], ['View', ['gear'], 'Settings', 'select'],
];
const KEY_MAP: Bind[] = [
  ['WASD · ←↑↓→', ['walk'], 'Move'], ['E', ['hand'], 'Act', 'a'], ['F', ['more'], 'More nearby', 'y'], ['Esc', ['chevL'], 'Back', 'b'], ['J', [CAT.joker.glyph], CAT.joker.Many, 'x'], ['M', ['map'], 'City map', 'map'], ['L', ['log'], 'Log', 'log'], ['P', ['pause'], 'Pause', 'start'], ['Tab', ['gear'], 'Settings', 'select'],
];

export function SettingsSheet({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const { width, height } = useViewport();
  const st = useGame((x) => (x.settingsOpen ? { controls: x.settings.controls, ui: x.settings.ui, pad: x.padName, mus: sfx.musicOn, snd: sfx.soundOn, vib: sfx.vibrateOn, lit: x.padLit, mode: x.controlMode, tips: x.tipsSeen.size, run: x.started && !x.s.result } : null));
  if (!st) return null;
  const web = Platform.OS === 'web';
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.8), alignItems: 'center', justifyContent: 'center', paddingTop: u(insets.top + 10), paddingBottom: u(insets.bottom + 10), paddingHorizontal: u(10) }, fadeIn(180)]}>
      <Press noFocus accessibilityLabel="Close settings" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeSettings()} />
      <FocusLevel.Provider value={3}>
      <Animated.View style={[panel, rise(220), { width: u(Math.min(width - 20, 460)), maxHeight: u(height - insets.top - insets.bottom - 20), overflow: 'hidden' }]}>
        <MicroGrid opacity={0.3} />
        <View style={{ paddingTop: u(16), paddingHorizontal: u(16), paddingBottom: u(6) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }} accessible accessibilityLabel={st.run ? 'Settings, game paused' : 'Settings'}>
            <Icon e="gear" size="xl" color={T.cyan} />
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
                style={(ps) => [{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: u(8), paddingVertical: u(14), borderRadius: u(r.sm), borderWidth: 1, borderColor: on ? `${T.cyan}99` : (ps as { hovered?: boolean }).hovered ? T.lineHi : T.line, backgroundColor: on ? `${T.cyan}12` : T.well },
                  { transform: [{ translateY: u(ps.pressed ? 1 : 0) }] }]}>
                <View style={{ flexDirection: 'row', gap: u(14), height: u(48), alignItems: 'center', justifyContent: 'center' }}>
                  {c.icons.map((e, i) => <Icon key={i} e={e} size="xxl" color={on ? T.cyan : T.ink2} />)}
                </View>
                <Text style={[type.body('sm'), { textAlign: 'center', paddingHorizontal: u(6) }]}>{c.text}</Text>
                <View style={{ width: u(22), height: u(22), borderRadius: u(11), borderWidth: 2, borderColor: on ? T.cyan : T.lineHi, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <View style={{ width: u(10), height: u(10), borderRadius: u(5), backgroundColor: T.cyan }} /> : null}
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
            <View accessible accessibilityLabel={st.pad ? `${st.pad} connected` : 'No controller: connect one and press any button'} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: st.pad ? 'flex-start' : 'center', gap: u(11), minHeight: u(TOUCH + 8), paddingHorizontal: u(12), borderRadius: u(r.sm), backgroundColor: st.pad ? `${T.mint}14` : 'transparent', borderWidth: 1, borderStyle: st.pad ? 'solid' : 'dashed', borderColor: st.pad ? `${T.mint}55` : T.lineHi }}>
              {st.pad ? <Icon e="pad" size="xl" color={T.mint} /> : <Animated.View style={blink(1400, 0.45)}><Icon e="pad" size="xl" color={T.ink2} /></Animated.View>}
              {st.pad ? <Text style={font('md', '700', { flex: 1, color: T.mint })} numberOfLines={1}>{st.pad}</Text>
                : <Text style={[type.body('md'), { flexShrink: 1 }]}>Connect a controller and press any button.</Text>}
              {st.pad ? <Icon e="check" size="md" color={T.mint} weight={3} /> : null}
            </View>
            <Keys map={PAD_MAP} lit={st.lit} />
          </>) : null}
          {web ? (<>
            <Rule />
            <Keys map={KEY_MAP} lit={st.lit} />
          </>) : null}

          <Rule />
          <View style={{ flexDirection: 'row', gap: u(8) }}>
            <Toggle icon="music" label="Music" on={st.mus} onPress={() => g.toggleMusic()} />
            <Toggle icon={st.snd ? 'sound' : 'mute'} label="Sound" on={st.snd} onPress={() => g.toggleSound()} />
            <Toggle icon="vibrate" label="Vibration" on={st.vib} onPress={() => g.toggleVibrate()} />
          </View>
          {st.tips ? (<>
            <Rule />
            <Btn tier="secondary" icon="bulb" onPress={() => g.replayTips()}>Show first-time tips again</Btn>
          </>) : null}
        </ScrollView>
      </Animated.View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}

/** Which control mode is on: the last control used wins, so this only shows it (use a control to switch). */
const ModeRow = ({ mode }: { mode: ControlMode }) => (
  <View accessible accessibilityLabel={`Control mode: ${MODES.find((m) => m.k === mode)?.name}. The last control you use wins.`} style={{ flexDirection: 'row', gap: u(6) }}>
    {MODES.map((m) => {
      const on = m.k === mode;
      return (
        <View key={m.k} style={{ flex: 1, alignItems: 'center', gap: u(4), paddingVertical: u(8), borderRadius: u(r.sm), borderWidth: 1, borderColor: on ? `${T.amber}99` : T.line, backgroundColor: on ? `${T.amber}14` : 'transparent' }}>
          <Icon e={m.icon} size="lg" color={on ? T.amber : T.muted} />
          <Text style={font('xs', '700', { color: on ? T.amber : T.muted, textAlign: 'center' })} numberOfLines={1}>{m.name}</Text>
        </View>
      );
    })}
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
        <View style={{ minWidth: u(60), alignItems: 'flex-start' }}><Text style={font('xs', '800', { color: btn && (lit === btn || (btn === 'rb' && lit === 'lb')) ? T.amberInk : T.ink, ...monoFace('800'), paddingHorizontal: u(5), paddingVertical: u(2), borderRadius: u(r.xs), borderWidth: 1, borderColor: T.lineHi, backgroundColor: btn && (lit === btn || (btn === 'rb' && lit === 'lb')) ? T.amber : T.wellHi, overflow: 'hidden' })}>{b}</Text></View>
        <View style={{ flexDirection: 'row', gap: u(4) }}>{icons.map((e, i) => <Icon key={i} e={e} size="md" color={T.ink} />)}</View>
        <Text style={[type.body('sm'), { flexShrink: 1 }]} numberOfLines={2}>{what}</Text>
      </View>
    ))}
  </View>
);
/** An on/off switch row: cyan when on, quiet when off. */
const Toggle = ({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon: string }) => (
  <Press accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={(ps) => [{ flex: 1, minHeight: u(TOUCH), borderRadius: u(r.sm), flexDirection: 'row', alignItems: 'center', gap: u(9), paddingHorizontal: u(12), borderWidth: 1,
    backgroundColor: on ? `${T.cyan}12` : T.well, borderColor: on ? `${T.cyan}77` : (ps as { hovered?: boolean }).hovered ? T.lineHi : T.line }, { transform: [{ translateY: u(ps.pressed ? 1 : 0) }] }]}>
    <Icon e={icon} size="md" color={on ? T.cyan : T.muted} />
    <View style={{ flex: 1 }} />
    <View style={{ width: u(30), height: u(18), borderRadius: u(9), padding: u(2), backgroundColor: on ? T.cyan : A.white(0.14), alignItems: on ? 'flex-end' : 'flex-start' }}>
      <View style={{ width: u(14), height: u(14), borderRadius: u(7), backgroundColor: on ? T.bg : T.ink2 }} />
    </View>
  </Press>
);

/** Interface size (UI sizing pass): four steps that scale every font, icon and touch target, menus and in-game. The whole
 *  sheet re-lays out at the new size the moment one is picked, and the sample below is the HUD, a choice and a button as
 *  they will look in a run. On a screen too small for the size asked for, it stops where everything still fits, and says so. */
function UiSizePicker({ size, onPick }: { size: UiSize; onPick: (k: UiSize) => void }) {
  const { width, height } = useViewport();
  const k = uiScale(), W = width * k, H = height * k;
  const want = UI_SIZES.find((x) => x.k === size)!;
  const capped = fitScale(size, W, H) < want.scale - 0.001;
  return (
    <View style={{ gap: u(10) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8) }}>
        <Icon e="eye" size="md" color={T.ink2} />
        <Text style={type.label('base')}>Interface size</Text>
        <View style={{ flex: 1 }} />
        <Text style={type.tele('xs', capped ? T.amber : T.muted)}>{`${Math.round(k * 100)}%${capped ? ' · max here' : ''}`}</Text>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Interface size" style={{ flexDirection: 'row', gap: u(4), padding: u(3), borderRadius: u(r.sm), backgroundColor: T.well, borderWidth: 1, borderColor: T.line }}>
        {UI_SIZES.map((x) => {
          const on = x.k === size;
          return (
            <Press key={x.k} accessibilityRole="radio" accessibilityLabel={`Interface size ${x.name}`} accessibilityState={{ checked: on }} onPress={() => onPick(x.k)}
              style={(ps) => [{ flex: 1, minHeight: ut(TOUCH), borderRadius: u(r.xs), alignItems: 'center', justifyContent: 'center', gap: u(1), borderWidth: 1,
                backgroundColor: on ? `${T.cyan}22` : (ps as { hovered?: boolean }).hovered ? A.white(0.08) : 'transparent', borderColor: on ? `${T.cyan}88` : 'transparent' }, { transform: [{ translateY: ps.pressed ? 1 : 0 }] }]}>
              {/* "Aa" drawn at the step's own proportion, so the four read as a ramp */}
              <Text style={font(Math.round(13 * x.scale), '800', { color: on ? T.cyan : T.ink2, lineHeight: u(Math.round(15 * x.scale)) })}>Aa</Text>
              <Text style={type.tele('micro', on ? T.cyan : T.muted)}>{x.name}</Text>
            </Press>
          );
        })}
      </View>
      <UiSizeSample />
    </View>
  );
}

/** The preview: a slice of the in-game HUD, a choice tile and a body line, built from the same tokens as the real thing. */
function UiSizeSample() {
  return (
    <View accessible accessibilityLabel="Preview of the interface at this size" style={{ gap: u(8), padding: u(10), borderRadius: u(r.md), borderWidth: 1, borderColor: T.edge, borderStyle: 'dashed', backgroundColor: A.black(0.25) }}>
      <View style={[glass, { flexDirection: 'row', alignItems: 'center', gap: u(6), paddingHorizontal: u(8), height: u(40) }]}>
        <Icon e="sun" size="sm" color={T.amber} />
        <Text style={type.num('lg', '800')}>13:40</Text>
        <Text style={[type.tele('micro', T.muted), { letterSpacing: u(0.2) }]}>D1/3</Text>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: u(5), minWidth: 0, paddingLeft: u(6), borderLeftWidth: 1, borderLeftColor: T.line }}>
          <Icon e="oldtown" size="sm" color={T.cyan} />
          <Text numberOfLines={1} style={font('md', '700', { flexShrink: 1 })}>Old Town</Text>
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
          <Text numberOfLines={1} style={font('sm', '600', { textAlign: 'center' })}>Search bin</Text>
        </View>
        <View style={{ flex: 1, gap: u(6), minWidth: 0 }}>
          <Text numberOfLines={2} style={type.body('md')}>Stay ordinary and you're just another face.</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
            <Icon e="water" size="sm" color={T.mint} /><Meter value={70} height={10} />
            <Badge tone="amber" icon="pause">Paused</Badge>
          </View>
        </View>
      </View>
    </View>
  );
}
