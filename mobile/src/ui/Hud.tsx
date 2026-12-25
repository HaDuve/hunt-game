// Top HUD (decision 71): glance-only status in two slim rows. Row 1: time and day, district, wanted ★,
// clues, ping countdown. Row 2: your look and the three needs as bars (an empty need shows its collapse timer).
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { CITY } from '../../../src/survival/city';
import { CLUES, Need, lethalFor, SURVIVE_DAYS, clock, exitOpen, hour, outfitKnown, checksOn } from '../../../src/survival/sim';
import { LOOK } from '../game/game';
import { partState } from '../../../src/survival/street';
import { useGame } from './useGame';
import { A, DOLL, font, glass, needTone, r, RAW, T, tabular, type, u, useViewport, word } from './theme';
import { Icon } from './Icon';
import { WantedStars } from './WantedStars';
import { Brackets, Meter } from './kit';
import { blink } from './anim';
import { Info, type HintBody } from './hint';
import { districtCard } from './MapHotspots';
import { Cell, NeedTube, StarLamps, token, well } from './hudLook';
import { N_, t, localize } from '../../../src/survival/i18n';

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
      day: `${t('D{0}', day.replace(/\D+/g, ''))}/${SURVIVE_DAYS}`,
      place: s.travel ? { icon: { walk: '🚶', lift: '🚗', subway: '🚇', van: '🚚' }[s.travel.mode], name: CITY[s.travel.to].name } : { icon: d.icon, name: d.name },
      starNext: !!g.shown()?.step.preview?.star, wanted: s.wanted, clues: s.runner.clues, ping,
      card: districtCard(s.travel ? s.travel.to : s.d, { here: !s.travel, signal: s.clues.some((c) => c.known && c.d === s.d), exit: s.runner.clues >= CLUES && s.exit.d === s.d }),
    };
  });
  const pingInk = h.ping.cls === 'soon' ? T.amberInk : h.ping.cls === 'fired' ? RAW.white : h.ping.cls === 'calm' ? T.mint : T.ink;
  const wantedHint: HintBody = { title: t('Wanted'), sub: t('{0} of 3 stars', h.wanted), icon: 'star', tone: T.coral, text: t('How hard the corp is looking. Stars rise when hunters see you do something odd or chase you, and fade while nobody does.') };
  const shardHint: HintBody = { title: t('Shards'), sub: t('{0} of {1} recovered', h.clues, CLUES), icon: 'shard', tone: T.cyan, text: t('Find all {0} to open the backdoor out. Leads come from boards, chats and café gossip; a signal circle on the map narrows one down.', CLUES) };
  const pingHint: HintBody = h.ping.cls === 'calm' ? { title: t('Off the grid'), icon: 'battery', tone: T.mint, text: t('No pings can find you until this runs out.') } : { title: t('Next ping'), sub: h.ping.text, icon: 'ping', tone: T.amber, text: t('Every so often the corp pings your phone. Hunters rush to where you were. Move before it lands.') };
  const wantedLabel = t('Wanted level {0} of 3', h.wanted), shardLabel = t('{0} of {1} shards', h.clues, CLUES), pingLabel = h.ping.cls === 'calm' ? t('Off the grid') : t('Next ping');
  const slim = useViewport().width < 350;
  // Dollhouse: the clock and the place sit on the console, what the corp is up to on a dark sign board beside them.
  if (DOLL) return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(slim ? 5 : 7), minHeight: u(32) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}>
        {slim ? null : <Icon e={h.sun} size="lg" color={T.amber} />}
        <Text style={type.num(slim ? 'lg' : 'xl', '900')}>{h.time}</Text>
        {h.exit ? <Icon e="door" size="md" color={T.mint} /> : null}
      </View>
      <Info hint={h.card} label={h.place.name} style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={word(h.place.name.length > 13 || (slim && h.place.name.length > 9) ? 'xs' : slim || h.place.name.length > 11 ? 'sm' : 'md', '800', { letterSpacing: 0 })}>{h.place.name}</Text>
        <Text numberOfLines={1} style={[font('xs', '700', { color: T.ink2 }), tabular]}>{h.day}</Text>
      </Info>
      <View style={[well(), { flexDirection: 'row', alignItems: 'center' }]}>
        <Info hint={wantedHint} label={wantedLabel}><Cell slim={slim}><StarLamps wanted={h.wanted} size={slim ? 12 : 14} next={h.starNext} /></Cell></Info>
        <Info hint={shardHint} label={shardLabel}><Cell slim={slim}><Icon e="shard" size="sm" color={T.cyan} /><Text style={type.num('md')}>{h.clues}<Text style={{ color: T.muted }}>/{CLUES}</Text></Text></Cell></Info>
        <Info hint={pingHint} label={pingLabel}><Animated.View style={h.ping.cls === 'soon' ? blink(1000) : null}><Cell last slim={slim} glow={h.ping.cls === 'fired' ? T.danger : h.ping.cls === 'soon' ? T.amber : undefined}>
          <Icon e={h.ping.icon} size="sm" color={pingInk} /><Text style={[type.num('md'), { color: pingInk, minWidth: u(26), textAlign: 'center' }]}>{h.ping.text}</Text>
        </Cell></Animated.View></Info>
      </View>
    </View>
  );
  return (
    <View style={[glass, { flexDirection: 'row', alignItems: 'center', gap: u(3), paddingLeft: u(8), paddingRight: u(4), height: u(40) }]}>
      <Brackets color={T.lineHi} len={6} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}>
        <Icon e={h.sun} size="sm" color={T.amber} />
        <Text style={type.num('lg', '800')}>{h.time}</Text>
        <Text style={[type.tele('micro', T.muted), tabular, { letterSpacing: u(0.2) }]}>{h.day}</Text>
        {h.exit ? <Icon e="door" size="sm" color={T.mint} /> : null}
      </View>
      <Info hint={h.card} label={h.place.name} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: u(5), minWidth: 0, paddingHorizontal: u(6), marginLeft: u(2), borderLeftWidth: 1, borderLeftColor: T.line }}>
        <Icon e={h.place.icon} size="sm" color={T.cyan} />
        <Text numberOfLines={1} style={font('md', '700', { flexShrink: 1, letterSpacing: u(0.1) })}>{h.place.name}</Text>
      </Info>
      <Pill hot={h.wanted > 0} label={wantedLabel} hint={wantedHint}>
        <WantedStars wanted={h.wanted} next={h.starNext} />
      </Pill>
      <Pill label={shardLabel} hint={shardHint}><Icon e="shard" size="xs" color={T.cyan} /><Text style={type.num('md')}>{h.clues}<Text style={{ color: T.muted }}>/{CLUES}</Text></Text></Pill>
      <Pill kind={h.ping.cls} label={pingLabel} hint={pingHint}><Icon e={h.ping.icon} size="xs" color={h.ping.cls === 'soon' ? T.amberInk : h.ping.cls === 'fired' ? RAW.white : h.ping.cls === 'calm' ? T.mint : T.ink2} /><Text style={[type.num('md'), { color: h.ping.cls === 'soon' ? T.amberInk : h.ping.cls === 'fired' ? RAW.white : T.ink }]}>{h.ping.text}</Text></Pill>
    </View>
  );
}

function Pill({ children, hot, kind, label, hint }: { children: React.ReactNode; hot?: boolean; kind?: string; label?: string; hint: HintBody }) {
  const bg = kind === 'fired' ? T.coral : kind === 'soon' ? T.amber : kind === 'calm' ? `${T.mint}22` : hot ? `${T.coral}22` : T.well;
  const bd = kind === 'fired' ? T.coral : kind === 'soon' ? T.amber : kind === 'calm' ? `${T.mint}88` : hot ? `${T.coral}66` : T.edge;
  return (
    <Info hint={hint} label={label}><Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: u(2), height: u(27), paddingHorizontal: u(5), borderRadius: r.pill, backgroundColor: bg, borderWidth: 1, borderColor: bd }, kind === 'fired' ? { boxShadow: `0 0 14px ${T.coral}88` } : null, kind === 'soon' ? blink(1000) : null]}>
      {children}
    </Animated.View></Info>
  );
}

const NEED_HINT: Record<string, string> = localize({
  water: 'Drink at a fountain, a tap or a café, or ask a friendly local. Empty too long and you collapse.',
  food: 'Search a bin, ask a local, get soup at a shelter or leftovers at a café. Empty too long and you collapse.',
  zzz: 'Sleep on a bench, in a shelter or on a friend\'s couch. Night is the time; sleeping rough is a risk.',
});
/** Acting in the normal game (street.ts): in part, at a stale place, out of part, or no checks now (a moon). */
const PART_CHIP = {
  in: { tone: T.mint, icon: 'hide', title: N_('In part'), text: N_('Hold still. A hunter who checks you now walks on, and stops watching for a moment.') },
  stale: { tone: T.amber, icon: 'hourglass', title: N_('In part, but this place is stale'), text: N_('You passed a check here. Do your part somewhere else.') },
  out: { tone: T.muted, icon: 'eye', title: N_('Out of part'), text: N_('A hunter who checks you now gets suspicious. Do what people dressed like you do.') },
  off: { tone: T.muted, icon: 'moon', title: N_('No part to play'), text: N_('Your outfit has nothing to do now, or they know it. Hunters notice you by how close you are.') },
} as const;
export function PartChip({ part, size = 28 }: { part: keyof typeof PART_CHIP; size?: number }) {
  const p = PART_CHIP[part], lit = part === 'in' || part === 'stale';
  return (
    <Info hint={{ title: t(p.title), icon: p.icon, tone: p.tone, text: t(p.text) }} label={t(p.title)}>
      <View style={[token(size, p.tone), lit ? { boxShadow: `0 0 ${u(10)}px ${p.tone}` } : null]}><Icon e={p.icon} size="md" color={p.tone} /></View>
    </Info>
  );
}
export function Needs() {
  const n = useGame((g) => {
    const s = g.s, r = s.runner;
    const one = (k: Need) => {
      const v = Math.round(Math.max(0, r.needs[k])), since = r.emptySince[k];
      const left = since !== null ? Math.max(0, lethalFor(s, k) - (s.t - since)) : 0;
      return { v, empty: since !== null, timer: since !== null ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : '' };
    };
    // What the step on the mark would fill (decision 209).
    const mk = g.shown(), pv = mk && mk.progress === null ? mk.step.preview : undefined;
    const to = { water: pv?.need === 'thirst' ? pv.to : undefined, food: pv?.need === 'hunger' || pv?.also ? pv.to : undefined, zzz: pv?.need === 'energy' ? pv.to : undefined } as Record<string, number | undefined>;
    return { to, look: r.look, known: outfitKnown(s), part: s.street ? (checksOn(s) ? partState(s) : 'off' as const) : null, needs: [['water', t('Thirst'), one('thirst')], ['food', t('Hunger'), one('hunger')], ['zzz', t('Energy'), one('energy')]] as const };
  });
  // Mint ring: nobody has your outfit. Coral: every hunter does (they saw it, a local described it, or it's your hacker gear).
  const hot = n.known;
  const lookHint: HintBody = hot ? { title: t('Outfit known'), icon: LOOK[n.look][0], tone: T.coral, text: t('Every hunter knows this look. Swap clothes (a clothes bin, a laundromat, or someone with a laundry bag) to go unseen.') } : { title: t('Outfit unknown'), icon: LOOK[n.look][0], tone: T.mint, text: t('No hunter knows this look yet. Stay ordinary and you\'re just another face.') };
  const lookLabel = hot ? t('Hunters know this outfit') : t('Hunters don\'t know this outfit'), lookName = LOOK[n.look][1].replace(/ \(.*\)/, '');
  const needHint = (icon: string, name: string, x: { v: number; empty: boolean; timer: string }): HintBody => ({ title: name, sub: x.empty ? t('Empty · {0} left', x.timer) : `${x.v}%`, icon, tone: x.empty ? T.coral : needTone(x.v), text: NEED_HINT[icon] });
  const needLabel = (name: string, x: { v: number; empty: boolean; timer: string }) => `${name} ${x.empty ? t('empty, {0} left', x.timer) : t('{0} percent', x.v)}`;
  if (DOLL) return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), height: u(28) }}>
      <Info hint={lookHint} label={lookLabel} style={{ flexDirection: 'row', alignItems: 'center', gap: u(5), maxWidth: '30%' }}>
        <View style={[token(28, hot ? T.danger : T.mint), hot ? { boxShadow: `0 0 ${u(8)}px ${A.danger(0.6)}` } : null]}><Icon e={LOOK[n.look][0]} size="md" color={hot ? T.danger : T.mint} /></View>
        <Text style={word('sm', '800', { color: hot ? T.dangerSoft : T.ink, flexShrink: 1 })} numberOfLines={1}>{lookName}</Text>
      </Info>
      {n.part ? <PartChip part={n.part} /> : null}
      {n.needs.map(([icon, name, x]) => (
        <Info key={icon} hint={needHint(icon, name, x)} label={needLabel(name, x)} style={{ flex: 1, minWidth: 0 }}>
          <Animated.View style={x.empty ? blink(900, 0.35) : null}><NeedTube icon={icon} value={x.v} empty={x.empty} timer={x.timer} to={n.to[icon]} /></Animated.View>
        </Info>
      ))}
    </View>
  );
  return (
    <View style={[glass, { flexDirection: 'row', alignItems: 'center', gap: u(10), paddingLeft: u(5), paddingRight: u(10), height: u(34) }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6), paddingRight: u(8), borderRightWidth: 1, borderRightColor: T.line, maxWidth: '36%' }}>
        <Info hint={lookHint} label={lookLabel}>
        <Animated.View style={[{ width: u(24), height: u(24), borderRadius: u(12), alignItems: 'center', justifyContent: 'center', backgroundColor: hot ? `${T.coral}26` : `${T.mint}1f`, borderWidth: 1.5, borderColor: hot ? T.coral : T.mint }, hot ? { boxShadow: `0 0 10px ${T.coral}99` } : null]}>
          <Icon e={LOOK[n.look][0]} size="sm" color={hot ? T.coral : T.mint} />
        </Animated.View>
        </Info>
        <Text style={font('sm', '700', { color: hot ? T.dangerSoft : T.ink, flexShrink: 1 })} numberOfLines={1}>{lookName}</Text>
      </View>
      {n.part ? <PartChip part={n.part} size={24} /> : null}
      <View style={{ flex: 1, flexDirection: 'row', gap: u(10), minWidth: 0 }}>
        {n.needs.map(([icon, name, x]) => (
          <Info key={icon} hint={needHint(icon, name, x)} label={needLabel(name, x)} style={{ flex: 1, minWidth: 0 }}>
          <Animated.View style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: u(5), minWidth: 0 }, x.empty ? blink(900, 0.35) : null]}>
            <Icon e={icon} size="sm" color={x.empty ? T.coral : needTone(x.v)} />
            <Meter value={x.v} empty={x.empty} timer={x.timer} height={10} />
          </Animated.View>
          </Info>
        ))}
      </View>
    </View>
  );
}
