// Top HUD (decision 71): glance-only status in two slim rows. Row 1: time and day, district, wanted ★,
// clues, ping countdown. Row 2: your look and the three needs as bars (an empty need shows its collapse timer).
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { CITY } from '../../../src/survival/city';
import { CLUES, LETHAL, LIGHT_LABEL, LightLevel, Need, SURVIVE_DAYS, clock, exitOpen, hour, lightLevel, nightK, outfitKnown } from '../../../src/survival/sim';
import { LOOK } from '../game/game';
import { useGame } from './useGame';
import { C, font, glass, grad, tabular } from './theme';
import { blink } from './anim';

const mmss = (m: number) => `${Math.floor(m)}:${String(Math.floor((m % 1) * 60)).padStart(2, '0')}`;

export function Hud() {
  const h = useGame((g) => {
    const s = g.s, hr = hour(s.t), [day, time] = clock(s.t).split(' · ');
    const tail = !s.travel && s.leads.filter((l) => l.d === s.d).sort((x, y) => x.knownAt - y.knownAt)[0];
    const left = s.ping.next - s.t, fresh = !!s.ping.last && s.t - s.ping.last.t < 20;
    const ping = tail ? { cls: 'fired', icon: '👣', text: mmss(Math.max(0, tail.knownAt - s.t)) }
      : { cls: fresh ? 'fired' : s.ping.warned ? 'soon' : '', icon: '📡', text: fresh ? 'PING' : `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` };
    const d = CITY[s.d];
    return {
      sun: hr >= 21 || hr < 6 ? '🌙' : hr >= 18 ? '🌆' : hr < 8 ? '🌅' : '☀️', time,
      day: `${day.replace('Day ', 'D')}/${SURVIVE_DAYS}${exitOpen(s) ? ' 🚪' : ''}`,
      place: s.travel ? { icon: { walk: '🚶', lift: '🚗', subway: '🚇', van: '🚚' }[s.travel.mode], name: CITY[s.travel.to].name } : { icon: d.icon, name: d.name },
      wanted: s.wanted, clues: s.runner.clues, ping,
    };
  });
  return (
    <View style={[glass, { flexDirection: 'row', alignItems: 'center', gap: 3, paddingLeft: 8, paddingRight: 6, height: 38 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
        <Text style={{ fontSize: 15, alignSelf: 'center' }}>{h.sun}</Text>
        <Text style={font(16, '800', { ...tabular, letterSpacing: 0.2 })}>{h.time}</Text>
        <Text style={font(10, '700', { color: C.muted, letterSpacing: 0.4 })}>{h.day}</Text>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0, paddingHorizontal: 4, marginLeft: 2, borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,.08)' }}>
        <Text style={{ fontSize: 15 }}>{h.place.icon}</Text>
        <Text numberOfLines={1} style={font(12, '700', { flexShrink: 1 })}>{h.place.name}</Text>
      </View>
      <Pill hot={h.wanted > 0}>
        {[0, 1, 2].map((i) => <Text key={i} style={{ fontSize: 11, color: i < h.wanted ? '#ffcf33' : '#ffffff30', textShadowColor: i < h.wanted ? '#ffcf33aa' : 'transparent', textShadowRadius: 8 }}>★</Text>)}
      </Pill>
      <Pill><Text style={{ fontSize: 12 }}>💾</Text><Text style={font(12, '800', tabular)}>{h.clues}/{CLUES}</Text></Pill>
      <Pill kind={h.ping.cls}><Text style={{ fontSize: 12 }}>{h.ping.icon}</Text><Text style={font(12, '800', { ...tabular, color: h.ping.cls === 'soon' ? '#2a1a00' : '#fff' })}>{h.ping.text}</Text></Pill>
    </View>
  );
}

function Pill({ children, hot, kind }: { children: React.ReactNode; hot?: boolean; kind?: string }) {
  const bg = kind === 'fired' ? 'rgba(255,59,59,.95)' : kind === 'soon' ? 'rgba(255,176,46,.9)' : hot ? 'rgba(255,77,77,.22)' : 'rgba(255,255,255,.07)';
  return (
    <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 2, height: 26, paddingHorizontal: 6, borderRadius: 13, backgroundColor: bg }, hot && !kind ? { boxShadow: 'inset 0 0 0 1px #ff4d4d66' } : null, kind === 'soon' ? blink(1000) : null]}>
      {children}
    </Animated.View>
  );
}

export function Needs() {
  const n = useGame((g) => {
    const s = g.s, r = s.runner;
    const one = (k: Need) => {
      const v = Math.round(Math.max(0, r.needs[k])), since = r.emptySince[k];
      const left = since !== null ? Math.max(0, LETHAL[k] - (s.t - since)) : 0;
      return { v, empty: since !== null, timer: since !== null ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : '' };
    };
    // How lit you are, at night only (decision 99): what a hunter's eyes have to work with.
    const light: LightLevel | null = nightK(s.t) > 0.25 && !s.travel && !r.hiding && !s.stay ? lightLevel(s) : null;
    return { look: r.look, known: outfitKnown(s), light, needs: [['💧', one('thirst')], ['🍔', one('hunger')], ['😴', one('energy')]] as const };
  });
  // Green ring: nobody has your outfit. Red: every hunter does (they saw it, a local described it, or it's your hacker gear).
  const hot = n.known;
  return (
    <View style={[glass, { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4, paddingRight: 10, height: 32 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingRight: 6, borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,.08)' }}>
        <Animated.View accessibilityLabel={hot ? 'Hunters know this outfit' : "Hunters don't know this outfit"} style={[{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', ...grad('linear-gradient(145deg, #2b3550, #1a2133)'), boxShadow: hot ? 'inset 0 0 0 1.5px #ff3b4f, 0 0 10px #ff3b4faa' : 'inset 0 0 0 1.5px #3ddc84' }]}>
          <Text style={{ fontSize: 13 }}>{LOOK[n.look][0]}</Text>
        </Animated.View>
        <Text style={font(10.5, '700', { color: hot ? '#ff7a85' : C.ink })} numberOfLines={1}>{LOOK[n.look][1].replace(' (stands out!)', '')}</Text>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', gap: 10, minWidth: 0 }}>
        {n.needs.map(([icon, x]) => (
          <Animated.View key={icon} style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0 }, x.empty ? blink(900, 0.35) : null]}>
            <Text style={{ fontSize: 12, width: 16, textAlign: 'center' }}>{icon}</Text>
            <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,.09)', overflow: 'hidden', boxShadow: 'inset 0 1px 2px #0006' }}>
              <Animated.View style={{ height: '100%', borderRadius: 5, width: `${x.empty ? 100 : x.v}%`, backgroundColor: x.empty ? '#ff3b3b' : `hsl(${Math.round((x.v / 100) * 120)}, 72%, 52%)`, transitionProperty: ['width', 'backgroundColor'], transitionDuration: 400 }} />
              {x.empty ? <Text style={font(8.5, '800', { position: 'absolute', right: 4, top: -1, textShadowColor: '#000', textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 } })}>{x.timer}</Text> : null}
            </View>
          </Animated.View>
        ))}
      </View>
      {n.light ? <LightChip level={n.light} /> : null}
    </View>
  );
}

const LIGHT_LOOK: Record<LightLevel, { icon: string; bg: string; ink: string }> = {
  dark: { icon: '🌑', bg: 'rgba(40,60,140,.35)', ink: '#aebcff' },
  shadow: { icon: '🌘', bg: 'rgba(255,255,255,.07)', ink: C.ink },
  lit: { icon: '💡', bg: 'rgba(255,190,80,.22)', ink: '#ffd88a' },
  spotlit: { icon: '🔦', bg: 'rgba(255,240,200,.9)', ink: '#1d1600' },
};
/** Night only: how lit you are, so you can read the dark at a glance. */
function LightChip({ level }: { level: LightLevel }) {
  const k = LIGHT_LOOK[level];
  return (
    <Animated.View accessibilityLabel={LIGHT_LABEL[level]} style={[{ flexDirection: 'row', alignItems: 'center', gap: 3, height: 22, paddingHorizontal: 6, marginLeft: -2, borderRadius: 11, backgroundColor: k.bg }, level === 'spotlit' ? blink(500, 0.6) : null]}>
      <Text style={{ fontSize: 10 }}>{k.icon}</Text>
      <Text numberOfLines={1} style={font(10, '800', { color: k.ink })}>{LIGHT_LABEL[level]}</Text>
    </Animated.View>
  );
}
