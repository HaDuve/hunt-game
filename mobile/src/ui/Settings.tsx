// Settings (decision 116): controls (tap to move, or thumb sticks), controller status and button map, sound, tips.
// Opens from the title, the 📜 log during a run, or the controller's View/Select button; the run pauses while it is open.
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { FocusLevel, Press } from './focus';
import { C, TOUCH, font, grad, panel } from './theme';
import { fadeIn, rise } from './anim';
import * as sfx from '../../../src/survival/audio';
import type { Controls } from '../game/game';
import { has3D } from './gl3d';

const CONTROLS: { k: Controls; icon: string; name: string; text: string }[] = [
  { k: 'tap', icon: '👆', name: 'Tap to move', text: 'Tap where to go. Tap people and places to deal with them.' },
  { k: 'thumbs', icon: '🕹️', name: 'Thumb sticks', text: 'Left thumb steers, right thumb acts on whatever is closest.' },
];
const PAD_MAP: [string, string][] = [
  ['L stick', 'Move · menus'], ['Ⓐ', 'Act · confirm'], ['Ⓑ', 'Back · stop'], ['Ⓧ', 'Jokers'],
  ['Ⓨ', 'City map'], ['LB · RB', 'Slower · faster'], ['Start', 'Pause'], ['View', 'Settings'],
];

export function SettingsSheet({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const { width, height } = useWindowDimensions();
  const st = useGame((x) => (x.settingsOpen ? { controls: x.settings.controls, gfx: x.settings.gfx, gfxNote: x.gfxNote, pad: x.padName, mus: sfx.musicOn, snd: sfx.soundOn, tips: x.tipsSeen.size, run: x.started && !x.s.result } : null));
  if (!st) return null;
  const web = Platform.OS === 'web';
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(6,6,16,.78)', alignItems: 'center', justifyContent: 'center', paddingTop: insets.top + 10, paddingBottom: insets.bottom + 10, paddingHorizontal: 10 }, fadeIn(180)]}>
      <Press noFocus accessibilityLabel="Close settings" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeSettings()} />
      <FocusLevel.Provider value={3}>
      <Animated.View style={[panel, rise(220), { width: Math.min(width - 20, 460), maxHeight: height - insets.top - insets.bottom - 20, overflow: 'hidden' }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 14, paddingHorizontal: 16, paddingBottom: 4 }}>
          <View style={{ flex: 1 }}>
            <Text style={font(19, '900')}>⚙️ Settings</Text>
            {st.run ? <Text style={font(11, '700', { color: C.gold, letterSpacing: 0.5 })}>⏸ Game paused</Text> : null}
          </View>
          <Press accessibilityRole="button" accessibilityLabel="Close" onPress={() => g.closeSettings()} hitSlop={8}
            style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.14)', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={font(14)}>✕</Text>
          </Press>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 10 }}>
          <H>Controls</H>
          {CONTROLS.map((c) => {
            const on = st.controls === c.k;
            return (
              <Press key={c.k} autoFocus={on} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={c.name} onPress={() => g.setControls(c.k)}
                style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1.5, borderColor: on ? C.green : 'rgba(255,255,255,.1)' },
                  on ? grad('linear-gradient(135deg, #133d2a, #10261c)') : { backgroundColor: 'rgba(255,255,255,.05)' }, pressed && { transform: [{ scale: 0.98 }] }]}>
                <Text style={{ fontSize: 28, width: 38, textAlign: 'center' }}>{c.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={font(15, '800')}>{c.name}</Text>
                  <Text style={font(12, '400', { color: '#c7cbe0', lineHeight: 16 })}>{c.text}</Text>
                </View>
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? C.green : '#ffffff55', alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: C.green }} /> : null}
                </View>
              </Press>
            );
          })}

          <H>Controller</H>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: st.pad ? '#3ddc8418' : 'rgba(255,255,255,.05)', borderWidth: 1, borderColor: st.pad ? '#3ddc8455' : 'rgba(255,255,255,.08)' }}>
            <Text style={{ fontSize: 24 }}>🎮</Text>
            <Text style={font(12.5, st.pad ? '700' : '400', { flex: 1, color: st.pad ? '#c9ffe0' : '#c7cbe0', lineHeight: 17 })}>
              {st.pad ? `${st.pad} connected` : web ? 'Connect an Xbox, PlayStation or other controller and press any button.' : 'Controllers arrive in the app with the next store update. They already work in the browser version.'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
            {PAD_MAP.map(([b, what]) => (
              <View key={b} style={{ width: '50%', flexDirection: 'row', gap: 8, alignItems: 'center', paddingRight: 6 }}>
                <Text style={font(11, '800', { color: C.gold, width: 52 })}>{b}</Text>
                <Text style={font(11.5, '400', { color: '#c7cbe0', flex: 1 })}>{what}</Text>
              </View>
            ))}
          </View>
          {web ? <Text style={font(11.5, '400', { color: C.muted, lineHeight: 16 })}>⌨️ Keyboard: WASD or arrows move, E act, Esc back, J jokers, M map, P pause, Tab settings.</Text> : null}

          {has3D ? (<>
            <H>Graphics</H>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Toggle on={st.gfx === '2d'} onPress={() => g.setGfx('2d')}>🗺️ Classic 2D</Toggle>
              <Toggle on={st.gfx === '3d'} onPress={() => g.setGfx('3d')}>🏙️ 3D (test)</Toggle>
            </View>
            {st.gfx === '3d' ? <Text style={font(11.5, '400', { color: C.muted, lineHeight: 16 })}>{st.gfxNote || 'The 3D world starts when you are in the city.'}</Text> : null}
          </>) : null}

          <H>Sound</H>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Toggle on={st.mus} onPress={() => g.toggleMusic()}>{st.mus ? '🎵 Music on' : '🎵 Music off'}</Toggle>
            <Toggle on={st.snd} onPress={() => g.toggleSound()}>{st.snd ? '🔊 Sound on' : '🔇 Sound off'}</Toggle>
          </View>
          {st.tips ? (<>
            <H>Tips</H>
            <Toggle on onPress={() => g.replayTips()}>💡 Show first-time tips again</Toggle>
          </>) : null}
        </ScrollView>
      </Animated.View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}

const H = ({ children }: { children: string }) => <Text style={font(10.5, '800', { letterSpacing: 1.2, textTransform: 'uppercase', color: C.muted, marginTop: 6 })}>{children}</Text>;
const Toggle = ({ children, on, onPress }: { children: string; on: boolean; onPress: () => void }) => (
  <Press accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ flex: 1, minHeight: TOUCH, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, backgroundColor: on ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.04)', opacity: on ? 1 : 0.6 }, pressed && { transform: [{ scale: 0.97 }] }]}>
    <Text style={font(13, '700')}>{children}</Text>
  </Press>
);
