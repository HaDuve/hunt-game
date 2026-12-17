// Settings (decision 116): controls (tap to move, or thumb sticks), controller status and button map, sound, tips.
// Opens from the title, the 📜 log during a run, or the controller's View/Select button; the run pauses while it is open.
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { FocusLevel, Press } from './focus';
import { T, TOUCH, font, mono, panel, r, type } from './theme';
import { Icon } from './Icon';
import { Btn, CloseBtn, MicroGrid, Section, SheetHead } from './kit';
import { fadeIn, rise } from './anim';
import * as sfx from '../../../src/survival/audio';
import type { Controls } from '../game/game';

const CONTROLS: { k: Controls; icon: string; name: string; text: string }[] = [
  { k: 'tap', icon: 'tap', name: 'Tap to move', text: '1 finger · tap to go, tap to use' },
  { k: 'thumbs', icon: 'stick', name: 'Thumb sticks', text: '2 thumbs · left steers, right acts' },
];
const PAD_MAP: [string, string][] = [
  ['L stick', 'Move · menus'], ['Ⓐ', 'Act · confirm'], ['Ⓑ', 'Back · stop'], ['Ⓧ', 'Jokers'],
  ['Ⓨ', 'City map'], ['LB · RB', 'Slower · faster'], ['Start', 'Pause'], ['View', 'Settings'],
];
const KEY_MAP: [string, string][] = [
  ['WASD · ←↑↓→', 'Move'], ['E', 'Act'], ['Esc', 'Back'], ['J', 'Jokers'], ['M', 'City map'], ['P', 'Pause'], ['Tab', 'Settings'],
];

export function SettingsSheet({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const { width, height } = useWindowDimensions();
  const st = useGame((x) => (x.settingsOpen ? { controls: x.settings.controls, pad: x.padName, mus: sfx.musicOn, snd: sfx.soundOn, tips: x.tipsSeen.size, run: x.started && !x.s.result } : null));
  if (!st) return null;
  const web = Platform.OS === 'web';
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(3,5,8,.8)', alignItems: 'center', justifyContent: 'center', paddingTop: insets.top + 10, paddingBottom: insets.bottom + 10, paddingHorizontal: 10 }, fadeIn(180)]}>
      <Press noFocus accessibilityLabel="Close settings" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeSettings()} />
      <FocusLevel.Provider value={3}>
      <Animated.View style={[panel, rise(220), { width: Math.min(width - 20, 460), maxHeight: height - insets.top - insets.bottom - 20, overflow: 'hidden' }]}>
        <MicroGrid opacity={0.3} />
        <View style={{ paddingTop: 16, paddingHorizontal: 16, paddingBottom: 6 }}>
          <SheetHead title="Settings" icon="gear" kicker="System" paused={st.run} right={<CloseBtn onPress={() => g.closeSettings()} />} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 10 }}>
          <H>Controls</H>
          {CONTROLS.map((c) => {
            const on = st.controls === c.k;
            return (
              <Press key={c.k} autoFocus={on} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={c.name} onPress={() => g.setControls(c.k)}
                style={(ps) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: r.sm, borderWidth: 1, borderColor: on ? `${T.cyan}99` : (ps as { hovered?: boolean }).hovered ? T.lineHi : T.line, backgroundColor: on ? `${T.cyan}12` : T.well },
                  { transform: [{ translateY: ps.pressed ? 1 : 0 }] }]}>
                <View style={{ width: 42, height: 42, borderRadius: r.md, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? `${T.cyan}1f` : T.wellHi }}>
                  <Icon e={c.icon} size={22} color={on ? T.cyan : T.ink2} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={type.label(15)}>{c.name}</Text>
                  <Text style={type.body(12)}>{c.text}</Text>
                </View>
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? T.cyan : T.lineHi, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: T.cyan }} /> : null}
                </View>
              </Press>
            );
          })}

          <H>Controller</H>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, padding: 12, borderRadius: r.sm, backgroundColor: st.pad ? `${T.mint}14` : T.well, borderWidth: 1, borderColor: st.pad ? `${T.mint}55` : T.line }}>
            <Icon e="pad" size={24} color={st.pad ? T.mint : T.ink2} />
            <Text style={font(12.5, st.pad ? '700' : '400', { flex: 1, color: st.pad ? T.mint : T.ink2, lineHeight: 17 })}>
              {st.pad ? `${st.pad} connected` : web ? 'Connect a controller and press any button.' : 'Coming to the app in the next store update. Works on the web now.'}
            </Text>
          </View>
          <Keys map={PAD_MAP} />
          {web ? (<>
            <H>Keyboard</H>
            <Keys map={KEY_MAP} />
          </>) : null}

          <H>Sound</H>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Toggle icon="music" on={st.mus} onPress={() => g.toggleMusic()}>{st.mus ? 'Music on' : 'Music off'}</Toggle>
            <Toggle icon={st.snd ? 'sound' : 'mute'} on={st.snd} onPress={() => g.toggleSound()}>{st.snd ? 'Sound on' : 'Sound off'}</Toggle>
          </View>
          {st.tips ? (<>
            <H>Tips</H>
            <Btn tier="secondary" icon="bulb" onPress={() => g.replayTips()}>Show first-time tips again</Btn>
          </>) : null}
        </ScrollView>
      </Animated.View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}

const H = ({ children }: { children: string }) => <Section>{children}</Section>;
/** Buttons or keys as keycaps beside what they do, two to a row. */
const Keys = ({ map }: { map: [string, string][] }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
    {map.map(([b, what]) => (
      <View key={b} style={{ width: '50%', flexDirection: 'row', gap: 8, alignItems: 'center', paddingRight: 6 }}>
        <View style={{ minWidth: 52, alignItems: 'flex-start' }}><Text style={font(10.5, '800', { color: T.ink, fontFamily: mono, paddingHorizontal: 5, paddingVertical: 2, borderRadius: r.xs, borderWidth: 1, borderColor: T.lineHi, backgroundColor: T.wellHi, overflow: 'hidden' })}>{b}</Text></View>
        <Text style={type.body(11.5)}>{what}</Text>
      </View>
    ))}
  </View>
);
/** An on/off switch row: cyan when on, quiet when off. */
const Toggle = ({ children, on, onPress, icon }: { children: string; on: boolean; onPress: () => void; icon: string }) => (
  <Press accessibilityRole="switch" accessibilityState={{ checked: on }} onPress={onPress} style={(ps) => [{ flex: 1, minHeight: TOUCH, borderRadius: r.sm, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, borderWidth: 1,
    backgroundColor: on ? `${T.cyan}12` : T.well, borderColor: on ? `${T.cyan}77` : (ps as { hovered?: boolean }).hovered ? T.lineHi : T.line }, { transform: [{ translateY: ps.pressed ? 1 : 0 }] }]}>
    <Icon e={icon} size={17} color={on ? T.cyan : T.muted} />
    <Text style={font(13, '700', { flex: 1, color: on ? T.ink : T.muted })}>{children}</Text>
    <View style={{ width: 30, height: 18, borderRadius: 9, padding: 2, backgroundColor: on ? T.cyan : 'rgba(255,255,255,0.14)', alignItems: on ? 'flex-end' : 'flex-start' }}>
      <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: on ? T.bg : T.ink2 }} />
    </View>
  </Press>
);
