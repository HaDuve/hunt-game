// Top HUD (decision 71): glance-only status in two slim rows. Row 1: time and day, district, wanted ★,
// clues, ping countdown. Row 2: your look and the three needs as bars (an empty need shows its collapse timer).
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { CITY } from '../../../src/survival/city';
import { CLUES, LETHAL, Need, SURVIVE_DAYS, clock, exitOpen, hour, outfitKnown } from '../../../src/survival/sim';
import { LOOK } from '../game/game';
import { useGame } from './useGame';
import { font, glass, needTone, r, RAW, T, tabular, type } from './theme';
import { Icon } from './Icon';
import { Brackets, Meter } from './kit';
import { blink } from './anim';

const mmss = (m: number) => `${Math.floor(m)}:${String(Math.floor((m % 1) * 60)).padStart(2, '0')}`;

export function Hud() {
  const h = useGame((g) => {
    const s = g.s, hr = hour(s.t), [day, time] = clock(s.t).split(' · ');
    const tail = !s.travel && s.leads.filter((l) => l.d === s.d).sort((x, y) => x.knownAt - y.knownAt)[0];
    const left = s.ping.next - s.t, fresh = !!s.ping.last && s.t - s.ping.last.t < 20;
    // Regeneration joker: the chip counts down your time off the grid instead (a calm green, no alarm).
    const off = (s.offGridUntil ?? 0) - s.t;
    const ping = tail ? { cls: 'fired', icon: '👣', text: mmss(Math.max(0, tail.knownAt - s.t)) }
      : off > 0 && !fresh ? { cls: 'calm', icon: '🔋', text: `${Math.floor(off / 60)}:${String(Math.floor(off % 60)).padStart(2, '0')}` }
      : { cls: fresh ? 'fired' : s.ping.warned ? 'soon' : '', icon: '📡', text: fresh ? 'PING' : `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` };
    const d = CITY[s.d];
    return {
      sun: hr >= 21 || hr < 6 ? 'moon' : hr >= 18 ? 'dusk' : hr < 8 ? 'dawn' : 'sun', time, exit: exitOpen(s),
      day: `${day.replace('Day ', 'D')}/${SURVIVE_DAYS}`,
      place: s.travel ? { icon: { walk: '🚶', lift: '🚗', subway: '🚇', van: '🚚' }[s.travel.mode], name: CITY[s.travel.to].name } : { icon: d.icon, name: d.name },
      wanted: s.wanted, clues: s.runner.clues, ping,
    };
  });
  return (
    <View style={[glass, { flexDirection: 'row', alignItems: 'center', gap: 3, paddingLeft: 8, paddingRight: 4, height: 40 }]}>
      <Brackets color={T.lineHi} len={6} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Icon e={h.sun} size={14} color={T.amber} />
        <Text style={type.num(16, '800')}>{h.time}</Text>
        <Text style={[type.tele(9, T.muted), tabular, { letterSpacing: 0.2 }]}>{h.day}</Text>
        {h.exit ? <Icon e="door" size={13} color={T.mint} /> : null}
      </View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0, paddingHorizontal: 6, marginLeft: 2, borderLeftWidth: 1, borderLeftColor: T.line }}>
        <Icon e={h.place.icon} size={15} color={T.cyan} />
        <Text numberOfLines={1} style={font(12.5, '700', { flexShrink: 1, letterSpacing: 0.1 })}>{h.place.name}</Text>
      </View>
      <Pill hot={h.wanted > 0} label={`Wanted level ${h.wanted} of 3`}>
        {[0, 1, 2].map((i) => <Icon key={i} e="star" size={10} color={i < h.wanted ? T.amber : 'rgba(255,255,255,0.18)'} />)}
      </Pill>
      <Pill label={`${h.clues} of ${CLUES} shards`}><Icon e="shard" size={12} color={T.cyan} /><Text style={type.num(12)}>{h.clues}<Text style={{ color: T.muted }}>/{CLUES}</Text></Text></Pill>
      <Pill kind={h.ping.cls} label={h.ping.cls === 'calm' ? 'Off the grid' : 'Next ping'}><Icon e={h.ping.icon} size={12} color={h.ping.cls === 'soon' ? T.amberInk : h.ping.cls === 'fired' ? RAW.white : h.ping.cls === 'calm' ? T.mint : T.ink2} /><Text style={[type.num(12), { color: h.ping.cls === 'soon' ? T.amberInk : h.ping.cls === 'fired' ? RAW.white : T.ink }]}>{h.ping.text}</Text></Pill>
    </View>
  );
}

function Pill({ children, hot, kind, label }: { children: React.ReactNode; hot?: boolean; kind?: string; label?: string }) {
  const bg = kind === 'fired' ? T.coral : kind === 'soon' ? T.amber : kind === 'calm' ? `${T.mint}22` : hot ? `${T.coral}22` : T.well;
  const bd = kind === 'fired' ? T.coral : kind === 'soon' ? T.amber : kind === 'calm' ? `${T.mint}88` : hot ? `${T.coral}66` : T.edge;
  return (
    <Animated.View accessible accessibilityLabel={label} style={[{ flexDirection: 'row', alignItems: 'center', gap: 2, height: 27, paddingHorizontal: 5, borderRadius: r.pill, backgroundColor: bg, borderWidth: 1, borderColor: bd }, kind === 'fired' ? { boxShadow: `0 0 14px ${T.coral}88` } : null, kind === 'soon' ? blink(1000) : null]}>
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
    return { look: r.look, known: outfitKnown(s), needs: [['water', 'Thirst', one('thirst')], ['food', 'Hunger', one('hunger')], ['zzz', 'Energy', one('energy')]] as const };
  });
  // Mint ring: nobody has your outfit. Coral: every hunter does (they saw it, a local described it, or it's your hacker gear).
  const hot = n.known;
  return (
    <View style={[glass, { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 5, paddingRight: 10, height: 34 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8, borderRightWidth: 1, borderRightColor: T.line, maxWidth: '36%' }}>
        <Animated.View accessibilityLabel={hot ? 'Hunters know this outfit' : "Hunters don't know this outfit"} style={[{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: hot ? `${T.coral}26` : `${T.mint}1f`, borderWidth: 1.5, borderColor: hot ? T.coral : T.mint }, hot ? { boxShadow: `0 0 10px ${T.coral}99` } : null]}>
          <Icon e={LOOK[n.look][0]} size={13} color={hot ? T.coral : T.mint} />
        </Animated.View>
        <Text style={font(11, '700', { color: hot ? RAW.xff8f9c : T.ink, flexShrink: 1 })} numberOfLines={1}>{LOOK[n.look][1].replace(' (stands out!)', '')}</Text>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', gap: 10, minWidth: 0 }}>
        {n.needs.map(([icon, name, x]) => (
          <Animated.View key={icon} accessible accessibilityLabel={`${name} ${x.empty ? `empty, ${x.timer} left` : `${x.v} percent`}`} style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0 }, x.empty ? blink(900, 0.35) : null]}>
            <Icon e={icon} size={13} color={x.empty ? T.coral : needTone(x.v)} />
            <Meter value={x.v} empty={x.empty} timer={x.timer} height={10} />
          </Animated.View>
        ))}
      </View>
    </View>
  );
}
