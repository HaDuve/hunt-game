// Settings (decision 116): controls (tap to move, or thumb sticks), controller status and button map, sound, tips.
// Opens from the title, the 📜 log during a run, or the controller's View/Select button; the run pauses while it is open.
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { FocusLevel, Press } from './focus';
import { A, font, panel, r, T, TOUCH, monoFace, type } from './theme';
import { Icon } from './Icon';
import { Btn, CloseBtn, MicroGrid } from './kit';
import { blink, fadeIn, rise } from './anim';
import * as sfx from '../../../src/survival/audio';
import type { Controls, PadBtn } from '../game/game';

// Each control scheme is its picture plus one line on how it plays, and each button or key sits beside the icon and the name
// of what it does (decision 153 brings back the words decision 141 cut: the icons alone were guesses).
const CONTROLS: { k: Controls; icons: string[]; name: string; text: string }[] = [
  { k: 'tap', icons: ['tap'], name: 'Tap to move', text: '1 finger · tap to go, tap to use' },
  { k: 'thumbs', icons: ['stick', 'stick'], name: 'Thumb sticks', text: '2 thumbs · left steers, right acts' },
];
type Bind = [string, string[], string, PadBtn?];
// Interactability pass (Dec 2026): Ⓐ does the one glowing thing, Ⓨ opens everything else nearby; the map and log moved to the d-pad.
const PAD_MAP: Bind[] = [
  ['L stick', ['walk'], 'Move'], ['Ⓐ', ['hand'], 'Act', 'a'], ['Ⓨ', ['more'], 'More nearby', 'y'], ['Ⓑ', ['chevL'], 'Back', 'b'], ['Ⓧ', ['joker'], 'Jokers', 'x'],
  ['D-pad ▲', ['map'], 'City map', 'up'], ['D-pad ▼', ['log'], 'Log', 'down'], ['LB · RB', ['fast'], 'Speed', 'rb'], ['Start', ['pause'], 'Pause', 'start'], ['View', ['gear'], 'Settings', 'select'],
];
const KEY_MAP: Bind[] = [
  ['WASD · ←↑↓→', ['walk'], 'Move'], ['E', ['hand'], 'Act', 'a'], ['F', ['more'], 'More nearby', 'y'], ['Esc', ['chevL'], 'Back', 'b'], ['J', ['joker'], 'Jokers', 'x'], ['M', ['map'], 'City map', 'map'], ['L', ['log'], 'Log', 'log'], ['P', ['pause'], 'Pause', 'start'], ['Tab', ['gear'], 'Settings', 'select'],
];

export function SettingsSheet({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const { width, height } = useWindowDimensions();
  const st = useGame((x) => (x.settingsOpen ? { controls: x.settings.controls, pad: x.padName, mus: sfx.musicOn, snd: sfx.soundOn, vib: sfx.vibrateOn, lit: x.padLit, tips: x.tipsSeen.size, run: x.started && !x.s.result } : null));
  if (!st) return null;
  const web = Platform.OS === 'web';
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.8), alignItems: 'center', justifyContent: 'center', paddingTop: insets.top + 10, paddingBottom: insets.bottom + 10, paddingHorizontal: 10 }, fadeIn(180)]}>
      <Press noFocus accessibilityLabel="Close settings" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeSettings()} />
      <FocusLevel.Provider value={3}>
      <Animated.View style={[panel, rise(220), { width: Math.min(width - 20, 460), maxHeight: height - insets.top - insets.bottom - 20, overflow: 'hidden' }]}>
        <MicroGrid opacity={0.3} />
        <View style={{ paddingTop: 16, paddingHorizontal: 16, paddingBottom: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessible accessibilityLabel={st.run ? 'Settings, game paused' : 'Settings'}>
            <Icon e="gear" size={22} color={T.cyan} />
            {st.run ? <Icon e="pause" size={16} color={T.amber} /> : null}
            <View style={{ flex: 1 }} />
            <CloseBtn onPress={() => g.closeSettings()} />
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="radiogroup">
          {CONTROLS.map((c) => {
            const on = st.controls === c.k;
            return (
              <Press key={c.k} autoFocus={on} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={c.name} onPress={() => g.setControls(c.k)}
                style={(ps) => [{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: r.sm, borderWidth: 1, borderColor: on ? `${T.cyan}99` : (ps as { hovered?: boolean }).hovered ? T.lineHi : T.line, backgroundColor: on ? `${T.cyan}12` : T.well },
                  { transform: [{ translateY: ps.pressed ? 1 : 0 }] }]}>
                <View style={{ flexDirection: 'row', gap: 14, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                  {c.icons.map((e, i) => <Icon key={i} e={e} size={30} color={on ? T.cyan : T.ink2} />)}
                </View>
                <Text style={[type.body(11.5), { textAlign: 'center', paddingHorizontal: 6 }]}>{c.text}</Text>
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? T.cyan : T.lineHi, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: T.cyan }} /> : null}
                </View>
              </Press>
            );
          })}
          </View>

          {/* Controllers work on the web only for now: the app shows no controller section until they do. */}
          {web || st.pad ? (<>
            <Rule />
            <View accessible accessibilityLabel={st.pad ? `${st.pad} connected` : 'No controller: connect one and press any button'} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: st.pad ? 'flex-start' : 'center', gap: 11, minHeight: TOUCH + 8, paddingHorizontal: 12, borderRadius: r.sm, backgroundColor: st.pad ? `${T.mint}14` : 'transparent', borderWidth: 1, borderStyle: st.pad ? 'solid' : 'dashed', borderColor: st.pad ? `${T.mint}55` : T.lineHi }}>
              {st.pad ? <Icon e="pad" size={24} color={T.mint} /> : <Animated.View style={blink(1400, 0.45)}><Icon e="pad" size={26} color={T.ink2} /></Animated.View>}
              {st.pad ? <Text style={font(12.5, '700', { flex: 1, color: T.mint })} numberOfLines={1}>{st.pad}</Text>
                : <Text style={[type.body(12), { flexShrink: 1 }]}>Connect a controller and press any button.</Text>}
              {st.pad ? <Icon e="check" size={16} color={T.mint} weight={3} /> : null}
            </View>
            <Keys map={PAD_MAP} lit={st.lit} />
          </>) : null}
          {web ? (<>
            <Rule />
            <Keys map={KEY_MAP} lit={st.lit} />
          </>) : null}

          <Rule />
          <View style={{ flexDirection: 'row', gap: 8 }}>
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

/** A hairline between groups: the groups are their contents, no headings. */
const Rule = () => <View style={{ height: 1, backgroundColor: T.line, marginVertical: 4 }} />;
/** Buttons or keys as keycaps beside the icon of what they do, two to a row. */
/** Live: the row of the button being pressed lights up, so a player can try each one. */
const Keys = ({ map, lit }: { map: Bind[]; lit?: PadBtn | null }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 }}>
    {map.map(([b, icons, what, btn]) => (
      <View key={b} accessible accessibilityLabel={`${b}: ${what}`} style={{ width: '50%', flexDirection: 'row', gap: 8, alignItems: 'center', paddingRight: 6 }}>
        <View style={{ minWidth: 60, alignItems: 'flex-start' }}><Text style={font(10.5, '800', { color: btn && (lit === btn || (btn === 'rb' && lit === 'lb')) ? T.amberInk : T.ink, ...monoFace('800'), paddingHorizontal: 5, paddingVertical: 2, borderRadius: r.xs, borderWidth: 1, borderColor: T.lineHi, backgroundColor: btn && (lit === btn || (btn === 'rb' && lit === 'lb')) ? T.amber : T.wellHi, overflow: 'hidden' })}>{b}</Text></View>
        <View style={{ flexDirection: 'row', gap: 4 }}>{icons.map((e, i) => <Icon key={i} e={e} size={17} color={T.ink} />)}</View>
        <Text style={[type.body(11.5), { flexShrink: 1 }]} numberOfLines={1}>{what}</Text>
      </View>
    ))}
  </View>
);
/** An on/off switch row: cyan when on, quiet when off. */
const Toggle = ({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon: string }) => (
  <Press accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={(ps) => [{ flex: 1, minHeight: TOUCH, borderRadius: r.sm, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, borderWidth: 1,
    backgroundColor: on ? `${T.cyan}12` : T.well, borderColor: on ? `${T.cyan}77` : (ps as { hovered?: boolean }).hovered ? T.lineHi : T.line }, { transform: [{ translateY: ps.pressed ? 1 : 0 }] }]}>
    <Icon e={icon} size={17} color={on ? T.cyan : T.muted} />
    <View style={{ flex: 1 }} />
    <View style={{ width: 30, height: 18, borderRadius: 9, padding: 2, backgroundColor: on ? T.cyan : A.white(0.14), alignItems: on ? 'flex-end' : 'flex-start' }}>
      <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: on ? T.bg : T.ink2 }} />
    </View>
  </Press>
);
